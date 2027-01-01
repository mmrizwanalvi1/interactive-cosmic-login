import React, {
  useEffect,
  useCallback,
  useLayoutEffect,
  useState,
  useRef,
  useMemo,
} from "react";
import {
  ArrowLeft,
  ArrowUp,
  Move,
  Camera,
  Compass,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  Globe2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Search,
  X,
  Info,
} from "lucide-react";
import {
  aim,
  byCode,
  compass,
  constellations,
  horizontal,
  localFrame,
  stars,
  status,
  wrap,
  transit,
} from "./astronomy";
import { Quaternion } from "three";
import { cameraBearing, cameraProjection } from "./camera";
import { useSkyCamera } from "./useSkyCamera";
import { drawSky, hitTest } from "./chart";
import "./sky.css";

const full = { az: 180, alt: 90, fov: 180, all: true };
const coordinate = (n, pos, neg) =>
  Math.abs(n).toFixed(2) + "°" + (n < 0 ? neg : pos);
const dateText = (t) => new Date(t).toISOString().slice(0, 16);
const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
function chooseStart(frame) {
  const favorites = [
    "Ori",
    "Sco",
    "UMa",
    "Cas",
    "Cyg",
    "Leo",
    "Cru",
    "Tau",
    "Peg",
    "Sgr",
    "Gem",
    "Cen",
    "And",
    "Aql",
  ];
  return favorites
    .map((id) => byCode.get(id))
    .sort((a, b) => b.center.dot(frame.up) - a.center.dot(frame.up))[0];
}

function Observer({
  observer,
  apply,
  close,
  live = false,
  needsLocation = false,
}) {
  const [time, setTime] = useState(() => dateText(observer.time));
  return (
    <form
      className="sky-panel sky-observer"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        apply({
          lat: Number(data.get("lat")),
          lon: Number(data.get("lon")),
          time: live ? Date.now() : Date.parse(time + "Z"),
        });
      }}
    >
      <div>
        <h3>{live ? "Set camera location" : "View from Earth"}</h3>
        <button type="button" aria-label="Close observer" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        {live && "Enter your current location. "}Use decimal degrees. South and
        west are negative.
      </p>
      <div>
        <label>
          Latitude
          <input
            required
            type="number"
            name="lat"
            min="-90"
            max="90"
            step="any"
            defaultValue={needsLocation ? undefined : observer.lat}
          />
        </label>
        <label>
          Longitude
          <input
            required
            type="number"
            name="lon"
            min="-180"
            max="180"
            step="any"
            defaultValue={needsLocation ? undefined : observer.lon}
          />
        </label>
      </div>
      {!live && (
        <label>
          Date and time · UTC
          <input
            required
            type="datetime-local"
            min="1900-01-01T00:00"
            max="2100-12-31T23:59"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </label>
      )}
      <div>
        {!live && (
          <button type="button" onClick={() => setTime(dateText(Date.now()))}>
            Now
          </button>
        )}
        <button className="primary">Update sky</button>
      </div>
      <p>
        {live
          ? "Use your current coordinates. The camera uses live time and your location stays on this device."
          : "Ideal dark sky. Horizon positions are approximate. Daylight, terrain and weather are excluded."}
      </p>
    </form>
  );
}

function Browser({ select, selected, frame, close }) {
  const [filter, setFilter] = useState("");
  const [above, setAbove] = useState(false);
  const options = constellations.filter(
    (f) =>
      (!above || status(f, frame) !== "Below horizon") &&
      norm(
        [
          f.id,
          f.name,
          f.meaning,
          ...f.ids.map((i) => stars[i].name),
          f.id === "UMa"
            ? "Big Dipper"
            : f.id === "UMi"
              ? "Little Dipper North Star"
              : "",
        ].join(" "),
      ).includes(norm(filter)),
  );
  return (
    <section className="sky-panel sky-list">
      <div>
        <h3>Constellations · {options.length}</h3>
        <button aria-label="Close list" onClick={close}>
          <X />
        </button>
      </div>
      <label className="sky-query">
        <Search />
        <input
          autoFocus
          placeholder="Search patterns or stars"
          aria-label="Search constellations"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && options.length) select(options[0]);
          }}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={above}
          onChange={() => setAbove(!above)}
        />
        At least partly above horizon
      </label>
      <div className="sky-results">
        {options.map((f) => (
          <button
            key={f.id}
            onClick={() => select(f)}
            aria-current={f === selected}
          >
            <span>
              {f.name}
              <small>{f.meaning}</small>
            </span>
            <small>{status(f, frame)}</small>
          </button>
        ))}
        {!options.length && <p>No matching constellations.</p>}
      </div>
    </section>
  );
}

function CameraControls({ camera, observer, close, panel }) {
  const { session, state, error, stop, start } = camera;
  if (error)
    return (
      <section className="sky-message glass" role="alert">
        <p>{error}</p>
        <button onClick={stop}>Free look</button>
        <button onClick={start}>Try again</button>
      </section>
    );
  if (state.needsLocation || panel === "location")
    return (
      <Observer
        live
        needsLocation={state.needsLocation}
        observer={observer}
        close={state.needsLocation ? stop : close}
        apply={({ lat, lon }) => {
          session.current.location({ lat, lon });
          close();
        }}
      />
    );
  const needsNorth = ["relative", "level"].includes(state.sensor);
  if (needsNorth || panel === "align")
    return (
      <section className="sky-panel sky-align">
        <div>
          <h3>Align camera</h3>
          <button
            aria-label="Close alignment"
            onClick={needsNorth ? stop : close}
          >
            <X />
          </button>
        </div>
        <p>
          Hold your phone upright. Point the rear camera toward true north,
          level with the horizon.
        </p>
        <button
          className="primary"
          onClick={() => {
            session.current.alignNorth();
            close();
          }}
        >
          Set north
        </button>
        <label>
          Camera field of view
          <input
            aria-label="Camera field of view"
            type="range"
            min="40"
            max="100"
            defaultValue={session.current.lens}
            onChange={(e) => session.current.setLens(e.target.valueAsNumber)}
          />
        </label>
      </section>
    );
  if (!session.current?.ready)
    return (
      <section className="sky-message glass" role="status">
        <p>
          {!state.site
            ? "Waiting for location…"
            : !state.cameraReady
              ? "Opening rear camera…"
              : "Waiting for orientation…"}
        </p>
        <button onClick={stop}>Return to free look</button>
      </section>
    );
  return null;
}

export default function Sky({ start, initial, close, save }) {
  const [freeObserver, setObserver] = useState(initial);
  const video = useRef(null),
    paint = useRef(null),
    pending = useRef(null);
  const direction = useRef(null),
    bearing = useRef(null);
  const [renderError, setRenderError] = useState(false);
  const redraw = useCallback(() => {
    if (pending.current != null) return;
    pending.current = requestAnimationFrame(() => {
      pending.current = null;
      paint.current?.();
    });
  }, []);
  const camera = useSkyCamera(video, redraw);
  const live = !!camera.state;
  const ready = live && !camera.error && camera.session.current?.ready;
  const observer = useMemo(
    () =>
      camera.state?.site
        ? { ...camera.state.site, time: camera.state.time }
        : freeObserver,
    [freeObserver, camera.state?.site, camera.state?.time],
  );
  const frame = useMemo(() => localFrame(observer), [observer]);
  const [selected, setSelected] = useState(
    () => byCode.get(start) || chooseStart(frame),
  );
  const [view, setView] = useState(() => aim(selected, frame));
  const [layers, setLayers] = useState({
    lines: true,
    names: true,
    bounds: false,
    details: true,
  });
  const [panel, setPanel] = useState("");
  const [hover, setHover] = useState(null);
  const canvas = useRef(),
    hits = useRef([]),
    touches = useRef(new Map()),
    moved = useRef(false);
  const position = horizontal(selected.center, frame);
  const peak = transit(selected, observer);
  const visible = layers.lines || layers.names || layers.bounds;
  const previous = useRef(layers);
  function mode(useCamera) {
    if (useCamera === live) return;
    setPanel("");
    setHover(null);
    touches.current.clear();
    if (useCamera) camera.start();
    else camera.stop();
  }
  useEffect(() => {
    if (!live && (panel === "align" || panel === "location")) setPanel("");
  }, [live, panel]);
  const switchPanel = (name) => {
    setHover(null);
    setPanel((p) => (p === name ? "" : name));
  };
  function toggle() {
    setHover(null);
    if (visible) {
      previous.current = layers;
      setLayers({ lines: false, names: false, bounds: false, details: false });
    } else setLayers(previous.current);
  }
  function select(f) {
    setSelected(f);
    setView(aim(f, localFrame(freeObserver)));
    setLayers((old) => ({ ...old, details: true, lines: true }));
    setPanel("");
    setHover(null);
  }
  function next(i) {
    select(
      constellations[
        (constellations.indexOf(selected) + constellations.length + i) %
          constellations.length
      ],
    );
  }
  function zoom(factor) {
    if (live) return;
    setHover(null);
    setView((v) => ({
      ...v,
      all: false,
      fov: Math.min(180, Math.max(8, v.fov * factor)),
    }));
  }
  function pan(dx, dy) {
    if (live) return;
    setView((v) => ({
      ...v,
      all: false,
      // A degree of azimuth covers less sky near the zenith.
      az: wrap(
        v.az -
          (dx * v.fov) /
            (Math.min(innerWidth, innerHeight) *
              Math.max(0.25, Math.cos((v.alt * Math.PI) / 180))),
      ),
      alt: Math.min(
        90,
        Math.max(-90, v.alt + (dy * v.fov) / Math.min(innerWidth, innerHeight)),
      ),
    }));
  }
  useLayoutEffect(() => {
    paint.current = () => {
      const session = camera.session.current;
      try {
        let lens = null;
        const node = canvas.current;
        if (live && !ready) {
          // Keep the video unobstructed while setting north or entering
          // coordinates. Stale free-look positions must not appear on it.
          hits.current = [];
          return;
        }
        if (!node?.clientWidth || !node.clientHeight) return;
        if (ready && session?.ready) {
          const pose = {
            quaternion: new Quaternion(),
            videoSize: session.videoSize,
            lens: session.lens,
          };
          session.aim(pose);
          lens = cameraProjection(
            frame,
            pose,
            node.clientWidth,
            node.clientHeight,
          );
          if (direction.current) {
            const cue = cameraBearing(selected, frame, lens.axes);
            const centered = cue && cue.angle < 3;
            direction.current.style.visibility =
              !cue || centered ? "hidden" : "visible";
            if (cue)
              direction.current.style.transform = "rotate(" + cue.turn + "deg)";
            const message = !cue
              ? "Below horizon"
              : centered
                ? "Centered"
                : Math.round(cue.angle) + "° away";
            if (bearing.current.textContent !== message)
              bearing.current.textContent = message;
          }
        }
        hits.current = drawSky(
          canvas.current,
          frame,
          view,
          selected,
          layers,
          lens,
        );
      } catch (err) {
        console.error("Unable to render the star chart", err);
        hits.current = [];
        paint.current = null;
        setRenderError(true);
      }
    };
    if (!renderError) redraw();
  }, [
    frame,
    view,
    selected,
    layers,
    live,
    ready,
    camera.session,
    redraw,
    renderError,
  ]);
  useEffect(() => {
    const node = canvas.current;
    node.focus({ preventScroll: true });
    const resize =
      typeof ResizeObserver === "function" ? new ResizeObserver(redraw) : null;
    resize?.observe(node);
    window.addEventListener("resize", redraw);
    node.addEventListener("contextrestored", redraw);
    return () => {
      resize?.disconnect();
      window.removeEventListener("resize", redraw);
      node.removeEventListener("contextrestored", redraw);
      cancelAnimationFrame(pending.current);
      pending.current = null;
      paint.current = null;
    };
  }, [redraw]);
  useEffect(() => {
    const wheel = (e) => {
      e.preventDefault();
      zoom(Math.exp(Math.min(0.3, Math.max(-0.3, e.deltaY * 0.0015))));
    };
    const node = canvas.current;
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [live]);
  useEffect(() => {
    function key(e) {
      if (e.key === "Escape") {
        if (panel) setPanel("");
        else if (live) mode(false);
        else close();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input"))
        return;
      if (live && !ready) return;
      if (e.key === "/") {
        e.preventDefault();
        setPanel("browse");
      }
      if (panel) return;
      if (!live) {
        const step = Math.min(innerWidth, innerHeight) * 0.045;
        if (e.key === "w") pan(0, step);
        if (e.key === "s") pan(0, -step);
        if (e.key === "a") pan(step, 0);
        if (e.key === "d") pan(-step, 0);
      }
      if (e.key === "c" || e.key === "C") close();
      if (e.key === "l" || e.key === "L") toggle();
      if (e.key === "ArrowRight") next(1);
      if (e.key === "ArrowLeft") next(-1);
      if (e.key === "+" || e.key === "=") zoom(0.8);
      if (e.key === "-") zoom(1.25);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const points = touches.current;
  const gap = () => {
    const [a, b] = points.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  function move(e) {
    const last = points.get(e.pointerId);
    if (!last) {
      if (e.pointerType === "touch") return;
      const hit = hitTest(hits.current, e.clientX, e.clientY);
      setHover(hit ? { x: e.clientX, y: e.clientY, name: hit.name } : null);
      return;
    }
    const oldGap = points.size === 2 ? gap() : 0;
    const dx = e.clientX - last.clientX,
      dy = e.clientY - last.clientY;
    if (!moved.current && Math.hypot(dx, dy) < 4) return;
    moved.current = true;
    points.set(e.pointerId, e);
    if (live) return;
    if (oldGap && gap()) zoom(oldGap / gap());
    else if (points.size === 1) pan(dx, dy);
  }
  function end(e) {
    if (!points.delete(e.pointerId) || moved.current || e.type !== "pointerup")
      return;
    const hit = hitTest(
      hits.current,
      e.clientX,
      e.clientY,
      e.pointerType === "touch" ? 18 : 10,
    );
    if (hit) select(hit);
  }
  function apply(obs) {
    save(obs);
    setObserver(obs);
    setPanel("");
    if (!view.all) setView(aim(selected, localFrame(obs)));
  }
  return (
    <section
      className={`earth-sky${live ? " sky-live" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Constellations from Earth"
    >
      <video
        ref={video}
        className="camera-feed"
        autoPlay
        muted
        playsInline
        hidden={!live || !!camera.error}
        aria-hidden="true"
      />
      <canvas
        ref={canvas}
        tabIndex={-1}
        aria-label="Interactive star chart"
        hidden={live && !ready}
        style={{ cursor: hover ? "pointer" : undefined }}
        onPointerDown={(e) => {
          points.set(e.pointerId, e);
          moved.current = points.size > 1;
          setHover(null);
          canvas.current.setPointerCapture(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onPointerLeave={() => setHover(null)}
      />
      {hover && (
        <span
          className="sky-tooltip glass"
          style={{
            left: Math.max(88, Math.min(innerWidth - 88, hover.x)),
            top: Math.max(70, hover.y - 40),
          }}
        >
          {hover.name}
        </span>
      )}
      <div className="sky-head">
        <button
          className="glass"
          aria-label="Exit constellations"
          onClick={close}
        >
          <ArrowLeft />
          <span>Back to space</span>
        </button>
        <div
          className="sky-modes-switch glass"
          role="group"
          aria-label="Constellation mode"
        >
          <button aria-pressed={!live} onClick={() => mode(false)}>
            <Move />
            Free look
          </button>
          <button aria-pressed={live} onClick={() => mode(true)}>
            <Camera />
            Camera
          </button>
        </div>
        <button
          className="glass"
          aria-label={visible ? "Hide constellations" : "Show constellations"}
          title="Toggle constellations (L)"
          onClick={toggle}
        >
          {visible ? <Eye /> : <EyeOff />}
          <span>{visible ? "Hide" : "Show"} patterns</span>
        </button>
      </div>
      {(!live || ready) && (
        <button
          className="glass sky-time"
          aria-label="Observer location and time"
          onClick={() => switchPanel(live ? "location" : "observer")}
        >
          <MapPin />
          {coordinate(observer.lat, "N", "S")}{" "}
          {coordinate(observer.lon, "E", "W")}
          {live ? (
            <span className="sky-live-dot">Live</span>
          ) : (
            <>
              <Clock3 />
              <time dateTime={new Date(observer.time).toISOString()}>
                {dateText(observer.time).replace("T", " ")} UTC
              </time>
            </>
          )}
        </button>
      )}
      {ready && visible && (
        <div className="sky-direction glass">
          <ArrowUp ref={direction} />
          <b>{selected.name}</b>
          <span ref={bearing} />
        </div>
      )}
      {!live && !view.all && layers.details && (
        <section className="sky-details" key={selected.id} aria-live="polite">
          <div className="kicker">Sky from Earth · {selected.id}</div>
          <h2>{selected.name}</h2>
          <p>
            {selected.meaning} · {selected.width.toFixed(1)}° span
          </p>
          <div className="sky-position">
            {status(selected, frame)}
            <small>
              Center {position.alt.toFixed(1)}° altitude ·{" "}
              {position.az.toFixed(0)}° {compass(position.az)}
            </small>
          </div>
          {peak.altitude > 0 ? (
            <button
              className="sky-transit"
              onClick={() => apply({ ...observer, time: peak.time })}
              title="Move to the next highest point of the pattern center, including daylight"
            >
              <Clock3 />
              View at peak · {peak.altitude.toFixed(0)}°
            </button>
          ) : (
            <button
              className="sky-transit"
              onClick={() => switchPanel("observer")}
            >
              Center never rises here · Change location
            </button>
          )}
          <div className="sky-keys">
            <b>Guide stars</b>
            <small>Magnitude</small>
            {selected.keyStars.map((s) => (
              <React.Fragment key={s.name}>
                <span>{s.name}</span>
                <span>{s.mag.toFixed(2)}</span>
              </React.Fragment>
            ))}
          </div>
          <p className="sky-equatorial">
            J2000 center · {selected.ra.toFixed(2)}h RA ·{" "}
            {selected.dec.toFixed(1)}° Dec
          </p>
          <div className="sky-step">
            <button
              aria-label="Previous constellation"
              onClick={() => next(-1)}
            >
              <ChevronLeft />
            </button>
            <span>{constellations.indexOf(selected) + 1} / 88</span>
            <button aria-label="Next constellation" onClick={() => next(1)}>
              <ChevronRight />
            </button>
          </div>
        </section>
      )}
      {!live && (
        <div className="sky-tools glass">
          <button aria-label="Zoom in" onClick={() => zoom(0.77)}>
            <Plus />
          </button>
          <button aria-label="Zoom out" onClick={() => zoom(1.3)}>
            <Minus />
          </button>
          <button
            aria-label="Center constellation"
            title="Center constellation"
            onClick={() => select(selected)}
          >
            <RotateCcw />
          </button>
          {!view.all && (
            <button
              aria-label="Constellation details"
              aria-pressed={layers.details}
              onClick={() => setLayers({ ...layers, details: !layers.details })}
            >
              <Info />
            </button>
          )}
        </div>
      )}
      {(!live || ready) && (
        <div className="sky-bottom">
          <button
            className="glass"
            aria-label="Browse 88 constellations"
            onClick={() => switchPanel("browse")}
          >
            <Search />
            Browse 88
          </button>
          <div className="sky-options glass">
            {[
              ["lines", "Lines"],
              ["names", "Names"],
              ["bounds", "Borders"],
            ].map(([key, title]) => (
              <button
                key={key}
                aria-pressed={layers[key]}
                onClick={() => setLayers({ ...layers, [key]: !layers[key] })}
              >
                {title}
              </button>
            ))}
          </div>
          {live ? (
            <button
              className="glass"
              aria-label="Align camera"
              onClick={() => switchPanel("align")}
            >
              <Compass />
              <span>Align</span>
            </button>
          ) : (
            <button
              className="glass"
              aria-label="Full sky"
              aria-pressed={!!view.all}
              onClick={() => (view.all ? select(selected) : setView(full))}
            >
              <Globe2 />
              <span>{view.all ? "Focus" : "Full sky"}</span>
            </button>
          )}
        </div>
      )}
      {!live && (
        <div className="sky-caption">
          {view.all
            ? "Above the horizon · Zenith at center"
            : "Drag to look around · Scroll to zoom · Select a pattern"}
        </div>
      )}
      {live && !renderError && (panel !== "browse" || camera.error) && (
        <CameraControls
          camera={camera}
          observer={observer}
          panel={panel}
          close={() => setPanel("")}
        />
      )}
      {renderError && (
        <div className="sky-message glass" role="alert">
          <p>Unable to draw the sky. Try again or return to space.</p>
          <button onClick={() => setRenderError(false)}>Retry</button>
          <button onClick={close}>Exit</button>
        </div>
      )}
      {!camera.error && (panel === "browse" || panel === "observer") && (
        <>
          <div className="sky-scrim" onClick={() => setPanel("")} />
          {panel === "browse" ? (
            <Browser
              {...{ select, selected, frame }}
              close={() => setPanel("")}
            />
          ) : (
            <Observer
              observer={observer}
              apply={apply}
              close={() => setPanel("")}
            />
          )}
        </>
      )}
    </section>
  );
}
