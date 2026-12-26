import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Atom,
  Sun,
  Rocket,
  Satellite,
  Cloud,
  Smartphone,
  Camera,
  CircleDot,
  Network,
  Radio,
  Eclipse as HoleIcon,
  Mountain,
  Orbit as Galaxy,
  Zap,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Crosshair,
  Diameter,
  Eclipse,
  Expand,
  Eye,
  EyeOff,
  Telescope,
  Globe2,
  Grid2X2,
  Info,
  Layers,
  LogIn,
  Minus,
  Mouse,
  Move,
  Orbit,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Shrink,
  Sparkles,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import "@fontsource-variable/manrope";
import { categories, scaleFor } from "./atlas";
import { catalog, home, objects, address, byId } from "./catalog";
import { mapURL } from "./scene/materials";
import { overview } from "./scene/space";
import { layers as earthLayers } from "./scene/nearEarth";
import { createViewer } from "./scene/viewer";
import { api, apiBase } from "./activity/api";
import "./viewer.css";

import { constellations } from "./sky/astronomy";
import { skyObjects } from "./sky/guideStars";

const MotionView = React.lazy(() => import("./scene/MotionView"));
const Sky = React.lazy(() => import("./sky/Sky"));
const initial = {
  running: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  speed: 1,
  labels: true,
  stars: true,
  constellations: false,
  auto: true,
  atmosphere: true,
  ...Object.fromEntries(earthLayers.map(({ id }) => [id, false])),
  countryBoundary: false,
  countryCapital: false,
  moonLandmarks: false,
  lights: true,
  cloudCover: true,
  sunlight: true,
};

function IconButton({ icon: Icon, label, ...rest }) {
  return (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      {...rest}
    >
      <Icon />
    </button>
  );
}

const icons = [
  Globe2,
  Sun,
  Mountain,
  Orbit,
  Cloud,
  Sparkles,
  HoleIcon,
  Galaxy,
  Radio,
  Network,
  Zap,
  Atom,
  Rocket,
  Satellite,
  CircleDot,
];
function categoryIcon(category) {
  return icons[categories.indexOf(category)] || Sparkles;
}
function Thumb({ item }) {
  const mapped = ["pluto", "titan", "europa", "ceres", "vesta"].includes(
    item.id,
  );
  if (item.model && !item.color && !mapped) {
    const Icon = categoryIcon(item.category);
    return (
      <span className="atlas-thumb" aria-hidden="true">
        <Icon />
      </span>
    );
  }
  const url =
    item.size || mapped || item.color
      ? mapURL(item.color ? "sun" : item.id, true)
      : null;
  return (
    <span
      className={`thumb ${item.color ? "star" : item.blackHole ? "hole" : item.id}`}
      style={{
        backgroundImage: url ? `url(${url})` : undefined,
        "--tint": item.color,
      }}
      aria-hidden="true"
    >
      {item.id === "system" && <Orbit />}
    </span>
  );
}

const skyMatches = constellations.map((f) => ({
  id: "chart-" + f.id,
  name: f.name,
  type: "Constellation · " + f.meaning,
  chart: f.id,
  aliases: [f.id, ...f.keyStars.map((s) => s.name)].join(" "),
}));
function Finder({ onVisit, onClose }) {
  const [value, setValue] = useState("");
  const [index, setIndex] = useState(0);
  const [filter, setFilter] = useState("");
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[’'−–-]/g, "")
      .trim();
  const q = norm(value);
  const matches = (q && !filter ? [...catalog, ...skyMatches] : catalog).filter(
    (item) =>
      (!filter || item.category === filter) &&
      norm(
        [
          item.name,
          item.short,
          item.type,
          item.aliases,
          item.category,
          item.kind,
        ].join(" "),
      ).includes(q),
  );
  if (q) {
    const rank = (item) =>
      norm(item.name) === q
        ? 0
        : norm(item.name).startsWith(q)
          ? 1
          : norm(item.type).startsWith(q)
            ? 2
            : 3;
    matches.sort((a, b) => rank(a) - rank(b));
  }
  function chooseFilter(category) {
    setFilter(category);
    setIndex(0);
    setValue("");
  }
  const list = useRef();
  useEffect(() => {
    list.current.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index, value, filter]);
  return (
    <section
      className="finder glass"
      role="dialog"
      aria-modal="true"
      aria-label="Object catalog"
    >
      <div className="search">
        <Search />
        <input
          autoFocus
          placeholder="Search the universe"
          aria-label="Search the universe"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[index]) onVisit(matches[index]);
            if (["ArrowDown", "ArrowUp"].includes(e.key) && matches.length) {
              e.preventDefault();
              setIndex(
                (index + (e.key === "ArrowDown" ? 1 : -1) + matches.length) %
                  matches.length,
              );
            }
          }}
        />
        <IconButton label="Close search" icon={X} onClick={onClose} />
      </div>
      <div className="browser-body">
        <div className="categories">
          {["", ...categories].map((cat) => {
            const Icon = cat ? categoryIcon(cat) : Grid2X2;
            return (
              <button
                key={cat}
                aria-pressed={filter === cat}
                onClick={() => chooseFilter(cat)}
              >
                <Icon />
                {cat || "All objects"}
                <small>
                  {cat
                    ? catalog.filter((i) => i.category === cat).length
                    : catalog.length}
                </small>
              </button>
            );
          })}
        </div>
        <select
          aria-label="Category"
          value={filter}
          onChange={(e) => chooseFilter(e.target.value)}
        >
          {["", ...categories].map((cat) => (
            <option key={cat} value={cat}>
              {cat || "All objects"}
            </option>
          ))}
        </select>
        <div className="results" ref={list}>
          {matches.map((item, i) => (
            <button
              key={item.id}
              className={i === index ? "current" : ""}
              onClick={() => onVisit(item)}
            >
              {item.chart ? (
                <span className="atlas-thumb">
                  <Sparkles />
                </span>
              ) : (
                <Thumb item={item} />
              )}
              <span>
                {item.name}
                <small>
                  {item.type}
                  {item.kind === "Hypothetical"
                    ? " · Hypothetical"
                    : item.kind === "Simulated event"
                      ? " · Simulation"
                      : ""}
                </small>
              </span>
              <ArrowUpRight />
            </button>
          ))}
          {!matches.length && (
            <p>
              No matches.{" "}
              {filter && (
                <button
                  onClick={() => {
                    setFilter("");
                    setIndex(0);
                  }}
                >
                  Search across all categories
                </button>
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function Login({ close }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [fact, setFact] = useState();
  async function signIn(e) {
    e.preventDefault();
    if (pending) return;
    const fields = new FormData(e.currentTarget);
    setMessage("");
    setPending(true);
    try {
      await api("login", {
        username: fields.get("username"),
        password: fields.get("password"),
        width: window.innerWidth,
        height: window.innerHeight,
      });
      window.location.hash = "activity";
    } catch (error) {
      setMessage(error.message);
      setPending(false);
    }
  }
  async function getFact() {
    setFact({ title: "Loading…" });
    try {
      const result = await fetch(`${apiBase()}/api/cosmic-fact`, {
        signal: AbortSignal.timeout(6000),
      });
      setFact(await result.json());
    } catch {
      const item = objects[Math.floor(Math.random() * objects.length)];
      setFact({ title: item.name, extract: item.description });
    }
  }
  return (
    <section
      className="login glass"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in"
    >
      <IconButton label="Close" icon={X} onClick={close} />
      <Thumb item={home} />
      <h2>Welcome back</h2>
      <p className="login-intro">Sign in to view Cosmos activity.</p>
      <form onSubmit={signIn}>
        <label>
          Username
          <input
            autoFocus
            name="username"
            required
            autoCapitalize="none"
            autoComplete="username"
            placeholder="Enter username"
          />
        </label>
        <label>
          Password
          <span className="password-field">
            <input
              name="password"
              required
              autoComplete="current-password"
              type={reveal ? "text" : "password"}
              placeholder="Enter password"
            />
            <button
              type="button"
              aria-label={reveal ? "Hide password" : "Show password"}
              onClick={() => setReveal(!reveal)}
            >
              {reveal ? <EyeOff /> : <Eye />}
            </button>
          </span>
        </label>
        <button className="primary" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"} <LogIn />
        </button>
      </form>
      {message && <small role="alert">{message}</small>}
      <button className="fact" onClick={getFact}>
        <Sparkles /> Cosmic fact
      </button>
      {fact && (
        <article aria-live="polite">
          <strong>{fact.title}</strong> {fact.extract}
          {fact.image && <img src={fact.image} alt={fact.title} />}
          {fact.url && (
            <a href={fact.url} target="_blank" rel="noopener noreferrer">
              Wikipedia ↗
            </a>
          )}
        </article>
      )}
    </section>
  );
}

function Sound() {
  const audio = useRef();
  const [on, setOn] = useState(false);
  useEffect(
    () => () => {
      audio.current?.close();
    },
    [],
  );
  async function toggle() {
    if (!audio.current) {
      const ctx = new AudioContext();
      audio.current = ctx;
      for (const hz of [110, 164.81, 220.3, 277.18, 329.63]) {
        const tone = ctx.createOscillator(),
          gain = ctx.createGain();
        const swell = ctx.createOscillator(),
          depth = ctx.createGain();
        tone.frequency.value = hz;
        swell.frequency.value = hz / 2200;
        gain.gain.value = 0.017;
        depth.gain.value = 0.013;
        swell.connect(depth).connect(gain.gain);
        tone.connect(gain).connect(ctx.destination);
        swell.start();
        tone.start();
      }
    }
    if (on) await audio.current.suspend();
    else await audio.current.resume();
    setOn(!on);
  }
  return (
    <IconButton
      label={on ? "Mute ambience" : "Play ambience"}
      icon={on ? Volume2 : VolumeX}
      aria-pressed={on}
      onClick={toggle}
    />
  );
}

function Facts({ item, visit }) {
  const icons = item.constellation
    ? [Network, Sparkles, Telescope]
    : [Diameter, Orbit, Clock3];
  const related = catalog.filter(
    (child) =>
      child.host === item.id &&
      child.kind !== "Simulated event" &&
      child.category !== "Artificial Satellites" &&
      child.category !== "Space Missions",
  );
  return (
    <>
      {item.description && <p className="details">{item.description}</p>}
      <dl>
        {item.stats.map(([name, value], i) => {
          const Icon = icons[i];
          return (
            <div key={name}>
              <dt>
                <Icon />
                {name}
              </dt>
              <dd>{value}</dd>
            </div>
          );
        })}
        {item !== home && related.length > 0 && (
          <div>
            <dt>
              <Telescope />
              Explore
            </dt>
            <dd className="related">
              {related.map((child) => (
                <button key={child.id} onClick={() => visit(child)}>
                  {child.name}
                  <ArrowUpRight />
                </button>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </>
  );
}

function Inspector({
  item,
  surface,
  coords,
  fly,
  toggleSurface,
  open,
  visit,
  expanded,
  setExpanded,
}) {
  const context = byId.get(item.host || item.region) || home;
  return (
    <section
      className={`inspector ${expanded ? "expanded" : ""}`}
      key={item.id + surface}
    >
      <div className="kicker">
        {surface
          ? "Earth · Surface view"
          : item.kind === "Hypothetical"
            ? "Hypothetical · " + item.type
            : item.kind === "Simulated event"
              ? "Simulation · " + item.type
              : item.type}
      </div>
      <h1
        className={
          item.name.length > 14
            ? "long extended"
            : item.name.length > 7
              ? "long"
              : ""
        }
      >
        {surface ? "Surface" : item.name}
      </h1>
      {surface ? (
        <>
          <p className="coords" ref={coords} />
          <p className="details">
            Drag to move across the globe or select a point to center it.
          </p>
          <div className="locations">
            {[
              ["Himalayas", 28, 86],
              ["Sahara", 23, 10],
              ["Amazon", -4, -62],
              ["Japan", 36, 138],
            ].map(([name, lat, lon]) => (
              <button key={name} onClick={() => fly(lat, lon)}>
                {name}
              </button>
            ))}
          </div>
          <button className="primary" onClick={toggleSurface}>
            <ArrowLeft />
            Back to orbit
          </button>
        </>
      ) : (
        <>
          <Facts item={item} visit={visit} />
          {item.id === "earth" ? (
            <button className="primary" onClick={toggleSurface}>
              <Globe2 />
              Explore surface
            </button>
          ) : item.blackHole ? (
            <button className="primary" onClick={() => open("horizon")}>
              <Eclipse />
              Event horizon
            </button>
          ) : (
            <button className="primary" onClick={() => visit(context)}>
              <Orbit />
              {context === home ? "Return to Earth" : context.name}
            </button>
          )}
          <button
            className="mobile-info"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <X /> : <Info />}
            {expanded ? "Close" : "Details"}
          </button>
        </>
      )}
    </section>
  );
}

function Dock({ item, visit, options, change, menu, toggle }) {
  const strip = useRef();
  useEffect(() => {
    const node = strip.current.querySelector('[aria-current="true"]');
    if (!node) return;
    const parent = strip.current;
    if (
      node.offsetLeft < parent.scrollLeft ||
      node.offsetLeft + node.offsetWidth >
        parent.scrollLeft + parent.clientWidth
    )
      node.scrollIntoView({
        inline: "center",
        block: "nearest",
        behavior: "instant",
      });
  }, [item]);
  function scroll(dir) {
    const row = strip.current;
    const end = row.scrollWidth - row.clientWidth;
    const wrap = dir === 1 ? row.scrollLeft >= end - 2 : row.scrollLeft <= 2;
    const left = wrap
      ? dir === 1
        ? 0
        : end
      : row.scrollLeft + dir * row.clientWidth * 0.78;
    row.scrollTo({
      left,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <footer>
      <div className="playback glass">
        <IconButton
          icon={options.running ? Pause : Play}
          label={options.running ? "Pause simulation" : "Play simulation"}
          onClick={() => change({ running: !options.running })}
        />
        <button
          aria-label="Simulation speed"
          aria-expanded={menu === "speed"}
          onClick={() => toggle("speed")}
        >
          {options.speed}× <ChevronDown />
        </button>
        {menu === "speed" && (
          <div className="speeds glass">
            {[0.25, 1, 5, 10, 20, 50].map((speed) => (
              <button
                key={speed}
                aria-pressed={speed === options.speed}
                onClick={() => {
                  change({ speed, running: true });
                  toggle(null);
                }}
              >
                {speed}× {speed === options.speed && <Check />}
              </button>
            ))}
          </div>
        )}
      </div>
      <nav aria-label="Destinations">
        <IconButton
          icon={ChevronLeft}
          label="Scroll to earlier objects"
          onClick={() => scroll(-1)}
        />
        <div className="strip" ref={strip}>
          {objects.map((obj) => (
            <button
              key={obj.id}
              aria-current={obj === item}
              aria-label={obj.short || obj.name}
              title={obj.name}
              onClick={() => visit(obj)}
            >
              <span className="frame">
                <Thumb item={obj} />
              </span>
              {options.labels && (obj.short || obj.name)}
            </button>
          ))}
        </div>
        <IconButton
          icon={ChevronRight}
          label="Scroll to more objects"
          onClick={() => scroll(1)}
        />
      </nav>
      <button
        className="catalog glass"
        aria-label="All objects"
        onClick={() => toggle("find")}
      >
        <Grid2X2 />
        <span>All objects</span>
      </button>
    </footer>
  );
}

export default function CosmicLoginApp({ login = false, signedIn = false }) {
  const [item, setItem] = useState(home);
  const [options, setOptions] = useState(initial);
  const [menu, setMenu] = useState(login ? "login" : null);
  const [surface, setSurface] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [full, setFull] = useState(false);
  const coords = useRef();
  const [scale, setScale] = useState("system");
  const inSpace = Boolean(scaleFor(item.id));
  const solar = inSpace ? scale === "system" : item.region === "system";
  const [addressOpen, setAddressOpen] = useState(false);
  const [flight, setFlight] = useState(0);
  const [paused, setPaused] = useState(false);
  const [nearby, setNearby] = useState(null);
  const [motion, setMotion] = useState(null);
  const [selected, inspect] = useState(null);
  const video = useRef(),
    readout = useRef(),
    session = useRef();
  function openMotion(ar) {
    setAddressOpen(false);
    setMotion({ ar });
    session.current = viewer.current?.enterLook(ar, (patch) => {
      setMotion((current) => current && { ...current, ...patch });
    });
    if (!session.current) setMotion(null);
  }
  function closeMotion() {
    session.current = null;
    viewer.current?.exitLook();
    setMotion(null);
    inspect(null);
  }
  useEffect(() => {
    if (!motion?.ar) return;
    const hide = () => {
      if (document.hidden) closeMotion();
    };
    window.addEventListener("pagehide", closeMotion);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", closeMotion);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [motion?.ar]);
  const [sky, setSky] = useState(null);
  const site = useRef(null);
  function openSky(code) {
    const position = item === home ? viewer.current?.observer() : null;
    const fallback = { lat: 0, lon: 0 };
    const initial =
      surface && position
        ? { ...position, time: site.current?.time ?? Date.now() }
        : site.current || { ...(position || fallback), time: Date.now() };
    setSky({ start: code, initial });
    setMenu(null);
  }
  useEffect(() => {
    viewer.current?.suspend(!!sky);
  }, [sky]);
  const modal = !!sky || ["login", "horizon", "find"].includes(menu);
  function startFlight() {
    if (!scaleFor(item.id)) visit(overview);
    setAddressOpen(false);
    setMenu(null);
    setPaused(false);
    setFlight((n) => n + 1);
  }
  const [mapError, setMapError] = useState(null);
  const [failed, setFailed] = useState(false);
  const canvas = useRef(),
    viewer = useRef(),
    mapLabels = useRef(),
    earthLabels = useRef(),
    mapOverlay = useRef(),
    previous = useRef(home),
    moonLabel = useRef(),
    tooltip = useRef();
  const toggle = (name) => setMenu((prev) => (prev === name ? null : name));
  const change = (next) => setOptions((prev) => ({ ...prev, ...next }));
  function visit(next) {
    if (motion) closeMotion();
    setMenu(null);
    setSurface(false);
    setExpanded(false);
    setAddressOpen(false);
    if (item === next) {
      if (scaleFor(next.id)) viewer.current?.spaceView(next.id);
      else viewer.current?.reset();
    }
    setItem(next);
  }
  useEffect(() => {
    try {
      viewer.current = createViewer(canvas.current, {
        select: (next) => setItem(next),
        onScale: setScale,
        onEncounter: setNearby,
        onInspect: inspect,
        video,
        readout,
        onFlightEnd: () => setFlight(0),
        label: moonLabel.current,
        mapLabels,
        earthLabels,
        mapOverlay,
        onMapError: (id) => {
          change(
            id === "moon"
              ? { moonLandmarks: false }
              : { countryBoundary: false, countryCapital: false },
          );
          setMapError(id);
        },
        exitSurface: () => setSurface(false),
        tooltip: tooltip.current,
        location: (value) => {
          if (coords.current) coords.current.textContent = value;
        },
      });
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    const fullscreen = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", fullscreen);
      viewer.current?.dispose();
    };
  }, []);
  useEffect(() => {
    if (!scaleFor(item.id)) previous.current = item;
    viewer.current?.visit(item);
    setExpanded(false);
  }, [item]);
  useEffect(() => {
    viewer.current?.setSurface(surface);
  }, [surface]);
  useEffect(() => {
    viewer.current?.configure({
      ...options,
      daylight: surface || (solar && !options.sunlight),
      cloudCover: surface ? false : options.cloudCover,
    });
  }, [options, surface, solar]);
  useEffect(() => {
    if (flight) viewer.current?.startFlight();
  }, [flight]);
  useEffect(() => {
    viewer.current?.pauseFlight(paused || modal);
  }, [paused, modal, flight]);
  useEffect(() => {
    function keyboard(e) {
      if (sky) return;
      if (motion) {
        if (e.key === "Escape" && !e.target.closest?.("dialog")) {
          if (selected) inspect(null);
          else if (session.current?.guide) session.current.guide.cancel();
          else closeMotion();
        }
        return;
      }
      if (e.key === "Escape") {
        if (menu) setMenu(null);
        else if (flight) visit(previous.current);
        else if (expanded) setExpanded(false);
        else if (surface) setSurface(false);
        else if (addressOpen) setAddressOpen(false);
        else if (scaleFor(item.id)) visit(previous.current);
        return;
      }
      if (
        e.target.matches("input") ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        menu
      )
        return;
      const entries = objects.includes(item)
        ? objects
        : catalog.filter((o) => o.category === item.category);
      const idx = entries.indexOf(item);
      switch (e.key) {
        case "c":
        case "C":
          if (!e.repeat) openSky();
          break;
        case "l":
        case "L":
          if (!e.repeat) change({ labels: !options.labels });
          break;
        case "/":
          e.preventDefault();
          setMenu("find");
          break;
        case "+":
        case "=":
          viewer.current?.zoom(0.72);
          break;
        case "-":
          viewer.current?.zoom(1.4);
          break;
        case "ArrowLeft":
          visit(entries[(idx + entries.length - 1) % entries.length]);
          break;
        case "ArrowRight":
          visit(entries[(idx + 1) % entries.length]);
          break;
        case " ":
          if (!e.target.closest("button")) {
            e.preventDefault();
            if (flight) setPaused(!paused);
            else change({ running: !options.running });
          }
          break;
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });
  const close = () => setMenu(null);
  const settings = [
    ["labels", "Object labels"],
    ["stars", "Star field"],
    ["constellations", "Constellation lines"],
  ];
  if (
    !surface &&
    solar &&
    (inSpace ||
      item.category === "Planets & Moons" ||
      item.category === "Asteroids & Comets")
  )
    settings.push([
      "sunlight",
      "Sun lighting",
      "Turn off for a fully lit view",
    ]);
  if (
    !surface &&
    !inSpace &&
    !item.blackHole &&
    item.category !== "Cosmic Events" &&
    !["vela", "magnetar", "pulsar"].includes(item.id)
  )
    settings.push(["auto", "Auto-rotate"]);
  if (
    [
      "earth",
      "venus",
      "mars",
      "jupiter",
      "saturn",
      "uranus",
      "neptune",
    ].includes(item.id)
  )
    settings.push(["atmosphere", "Atmosphere"]);
  if (item === home)
    settings.push(
      ["countryCapital", "Country Capital"],
      ["countryBoundary", "Country Boundary"],
    );
  if (item.id === "moon")
    settings.push([
      "moonLandmarks",
      "Moon Landmarks",
      "Blue dots mark Apollo sites",
    ]);
  if (item === home && !surface)
    settings.push(["cloudCover", "Clouds"], ["lights", "City lights"]);
  return (
    <main
      className={`${surface ? "surface" : ""} ${inSpace ? "space" : ""} ${options.labels ? "" : "clean"}`}
    >
      <video
        className="camera-feed"
        ref={video}
        hidden={!motion?.ar}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
      />
      <canvas
        ref={canvas}
        aria-label={`Interactive 3D view of ${inSpace ? byId.get(scale).name : item.name}`}
      />
      {failed && (
        <div className="unsupported">Enable WebGL to explore the 3D view.</div>
      )}
      {((item === home &&
        (options.countryBoundary || options.countryCapital)) ||
        (item.id === "moon" && options.moonLandmarks)) && (
        <canvas
          key={item.id}
          className={item === home ? "country-overlay" : "moon-overlay"}
          ref={mapOverlay}
          aria-hidden="true"
        />
      )}
      <div className="shade" />
      <span ref={tooltip} className="tooltip glass" hidden />
      {inSpace && (options.labels || motion) && (
        <div
          className="map-labels"
          key={motion ? "sky" : "map"}
          ref={mapLabels}
          inert={modal ? "" : undefined}
        >
          {(motion ? skyObjects : catalog).map((obj) => (
            <button
              hidden
              key={obj.id}
              onWheel={(e) => viewer.current?.wheel(e, obj)}
              onClick={() =>
                motion ? inspect(obj) : viewer.current?.approach(obj)
              }
            >
              {obj.name}
            </button>
          ))}
        </div>
      )}
      {motion && (
        <>
          <output
            ref={readout}
            className="motion-reading glass"
            aria-live="off"
          />
          <React.Suspense
            fallback={
              <button className="travel glass" onClick={closeMotion}>
                Exit sky view
              </button>
            }
          >
            <MotionView
              state={motion}
              session={session.current}
              previous={site.current}
              close={closeMotion}
              selected={selected}
              inspect={inspect}
              change={change}
              sunlight={options.sunlight}
            >
              {selected && (
                <>
                  <Facts item={selected} visit={visit} />
                  {byId.has(selected.id) && (
                    <button
                      className="primary"
                      onClick={() => visit(byId.get(selected.id))}
                    >
                      Open close-up <ArrowUpRight />
                    </button>
                  )}
                </>
              )}
            </MotionView>
          </React.Suspense>
        </>
      )}
      <div hidden={!!motion} inert={modal ? "" : undefined}>
        <button
          hidden
          ref={moonLabel}
          className="moon-label"
          onWheel={(e) => viewer.current?.wheel(e)}
          onClick={() => visit(objects.find((o) => o.id === "moon"))}
        >
          Moon
        </button>
        {item === home && !surface && options.labels && (
          <div className="map-labels earth-labels" ref={earthLabels}>
            {earthLayers.map(({ id, color, label }) => (
              <button
                key={id}
                hidden
                style={{ color }}
                onWheel={(e) => viewer.current?.wheel(e)}
                onClick={() => visit(byId.get(id))}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <header>
          <div className="brand-group">
            <button
              className="brand"
              onClick={() => visit(home)}
              aria-label="Cosmos home"
            >
              <svg viewBox="0 0 48 44" fill="none" aria-hidden="true">
                <circle
                  cx="24"
                  cy="22"
                  r="15.8"
                  stroke="currentColor"
                  strokeWidth="2.6"
                />
                <path
                  d="M9 24C-7 39 9 37 26 28S54 5 38 11"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
                <circle cx="38" cy="12" r="3.3" fill="#8ddaff" />
              </svg>
              COSMOS
            </button>
            <button
              className="open-sky glass"
              title="Constellations from Earth (C)"
              aria-label="Constellations"
              onClick={() => openSky()}
            >
              <Sparkles />
              <span>Constellations</span>
            </button>
          </div>
          <button
            className="search glass"
            aria-label="Search the universe"
            onClick={() => toggle("find")}
          >
            <Search />
            <span>Search the universe</span>
            <kbd>/</kbd>
          </button>
          <div className="actions">
            {!flight && (
              <button
                className="start-flight"
                aria-label="Start random flight"
                title="Start random flight"
                onClick={startFlight}
              >
                <Play fill="currentColor" />
                <span>Random flight</span>
              </button>
            )}
            <Sound />
            {document.fullscreenEnabled && (
              <IconButton
                label={full ? "Exit fullscreen" : "Fullscreen"}
                icon={full ? Shrink : Expand}
                onClick={() =>
                  full
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                }
              />
            )}
            <button
              className="sign glass"
              aria-label={signedIn ? "Activity log" : "Sign in"}
              onClick={() =>
                signedIn ? (window.location.hash = "activity") : toggle("login")
              }
            >
              <UserRound />
              <span>{signedIn ? "Activity log" : "Sign in"}</span>
            </button>
          </div>
        </header>
        {!inSpace &&
          options.labels &&
          !surface &&
          (item.size || item.region === "system") && (
            <div className="home-path">
              <button onClick={() => visit(byId.get("milky"))}>
                Milky Way
              </button>
              <ChevronRight />
              <button onClick={() => visit(overview)}>Solar System</button>
            </div>
          )}
        {inSpace ? (
          <>
            {flight > 0 ? (
              <>
                <div
                  className="travel glass flight-controls"
                  role="group"
                  aria-label="Random flight"
                >
                  <button
                    className="flight-toggle"
                    aria-label={paused ? "Resume flight" : "Pause flight"}
                    onClick={() => setPaused(!paused)}
                  >
                    {paused ? (
                      <Play fill="currentColor" />
                    ) : (
                      <Pause fill="currentColor" />
                    )}
                    {paused ? "Resume flight" : "Pause flight"}
                  </button>
                  <IconButton
                    label="New random flight"
                    icon={Shuffle}
                    onClick={startFlight}
                  />
                  <IconButton
                    label="End flight"
                    icon={X}
                    onClick={() => visit(previous.current)}
                  />
                </div>
                {options.labels && (
                  <section
                    className="encounter"
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    <div className="kicker">{byId.get(scale).name}</div>
                    {nearby ? (
                      <div key={nearby.id} className="encounter-body">
                        <button
                          onClick={() => visit(nearby)}
                          title={"Explore " + nearby.name}
                        >
                          {nearby.name}
                          <ArrowUpRight />
                        </button>
                        <strong>{nearby.type}</strong>
                        <p>{nearby.description}</p>
                      </div>
                    ) : (
                      <p>In transit</p>
                    )}
                  </section>
                )}
              </>
            ) : (
              <>
                {options.labels && (
                  <section
                    className={`address ${addressOpen ? "open" : ""}`}
                    aria-label="Cosmic address"
                  >
                    <div className="kicker">Cosmic address</div>
                    {address.map((node) => (
                      <button
                        key={node.id}
                        aria-current={scale === node.id}
                        onClick={() => visit(node)}
                      >
                        {node.name}
                      </button>
                    ))}
                    <p>{scaleFor(scale).caption}</p>
                  </section>
                )}
                <div className="travel glass">
                  {options.labels && (
                    <button
                      className="address-toggle"
                      aria-label="Cosmic address"
                      aria-expanded={addressOpen}
                      onClick={() => setAddressOpen(!addressOpen)}
                    >
                      {byId.get(scale).name}
                      <ChevronDown />
                    </button>
                  )}
                  <button
                    className={options.labels ? "wide-travel" : ""}
                    onClick={() => visit(overview)}
                  >
                    <Orbit />
                    Solar system
                  </button>
                  <button
                    className={options.labels ? "wide-travel" : ""}
                    onClick={() => visit(byId.get("milky"))}
                  >
                    <Galaxy />
                    Milky Way
                  </button>
                  {scale === "system" && (
                    <div className="sky-modes">
                      <button
                        className="enter-motion"
                        onClick={() => openMotion(false)}
                      >
                        <Smartphone /> Virtual Mode
                      </button>
                      <button
                        className="enter-motion"
                        onClick={() => openMotion(true)}
                      >
                        <Camera /> Augmented Reality
                      </button>
                    </div>
                  )}
                  <button onClick={() => visit(byId.get("web"))}>
                    <Telescope />
                    Deep space
                  </button>
                  <IconButton
                    icon={X}
                    label={`Return to ${previous.current.name}`}
                    onClick={() => visit(previous.current)}
                  />
                </div>
              </>
            )}
          </>
        ) : (
          options.labels && (
            <Inspector
              {...{ item, surface, coords, visit, expanded, setExpanded }}
              open={setMenu}
              fly={(...args) => viewer.current?.flyTo(...args)}
              toggleSurface={() => {
                setSurface(!surface);
                setExpanded(false);
              }}
            />
          )
        )}
        {surface && options.labels && <Crosshair className="marker" />}
        {surface && !options.labels && (
          <button
            className="travel glass back"
            onClick={() => setSurface(false)}
          >
            <ArrowLeft />
            Back to orbit
          </button>
        )}
        <aside className="tools" aria-label="View controls">
          <div className="glass">
            <IconButton
              icon={Plus}
              label="Zoom in"
              onClick={() => viewer.current?.zoom(0.72)}
            />
            <IconButton
              icon={Minus}
              label="Zoom out"
              onClick={() => viewer.current?.zoom(1.39)}
            />
          </div>
          <div className="glass">
            <IconButton
              icon={RotateCcw}
              label="Reset view"
              onClick={() => viewer.current?.reset()}
            />
          </div>
          {!inSpace && (
            <div className="glass">
              <IconButton
                icon={Telescope}
                label="Explore space"
                onClick={() => visit(byId.get(item.region) || overview)}
              />
            </div>
          )}
          <div className="glass">
            <IconButton
              icon={options.labels ? Eye : EyeOff}
              label={options.labels ? "Hide labels" : "Show labels"}
              aria-pressed={!options.labels}
              onClick={() => change({ labels: !options.labels })}
            />
          </div>
          <div className="glass">
            <IconButton
              icon={Layers}
              label="View settings"
              aria-expanded={menu === "layers"}
              onClick={() => toggle("layers")}
            />
          </div>
          {menu === "layers" && (
            <section className="layers glass">
              <strong>View settings</strong>
              {settings.map(([key, title, hint]) => (
                <label key={key}>
                  <span>
                    {title}
                    {hint && <small>{hint}</small>}
                  </span>
                  <input
                    aria-label={title}
                    type="checkbox"
                    checked={options[key]}
                    onChange={() => {
                      if (key.startsWith("country") || key === "moonLandmarks")
                        setMapError(null);
                      change({ [key]: !options[key] });
                    }}
                  />
                </label>
              ))}
              {item.id === mapError && (
                <small role="alert">
                  Map data failed to load. Toggle the layer to retry.
                </small>
              )}
              {item === home && !surface && (
                <section className="near-earth">
                  <strong>Near Earth</strong>
                  <small>Simulated paths and sizes</small>
                  {earthLayers.map(({ id, label, color }) => (
                    <label key={id}>
                      <span aria-hidden="true" style={{ color }}>
                        ●
                      </span>
                      {id === "starlink" ? "Starlink satellites" : label}
                      <input
                        type="checkbox"
                        checked={options[id]}
                        onChange={() => change({ [id]: !options[id] })}
                      />
                    </label>
                  ))}
                </section>
              )}
              <button className="sky-link" onClick={() => openSky()}>
                <Sparkles />
                Sky from Earth
                <ArrowUpRight />
              </button>
              <small>
                {import.meta.env.BASE_URL === "/cosmos/" && (
                  <>
                    Page opens log your IP address, browser, OS, device type,
                    language, window size and referring domain. No tracking
                    cookies are used.
                    <br />
                    <br />
                  </>
                )}
                Planet maps by{" "}
                <a
                  target="_blank"
                  rel="noreferrer"
                  href="https://www.solarsystemscope.com/textures/"
                >
                  Solar System Scope
                </a>{" "}
                ·{" "}
                <a
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer"
                >
                  CC BY 4.0
                </a>
              </small>
            </section>
          )}
        </aside>
        {inSpace && !flight && (
          <div className="touch-hint">
            Drag to pan · Pinch to zoom · Tap to visit
          </div>
        )}
        {flight > 0 ? (
          <div className="hint">
            Select a name to explore <i /> Drag to take control <i /> Esc to end
            flight
          </div>
        ) : (
          <div className="hint">
            <Move />
            Drag to {surface || inSpace ? "pan" : "rotate"}
            <i />
            <Mouse />
            Scroll to zoom
            {inSpace && (
              <>
                <i />
                Shift + drag to orbit
                <i />
                WASD to fly
              </>
            )}
          </div>
        )}
        <Dock
          {...{
            item: inSpace ? byId.get(scale) : item,
            visit,
            options,
            change,
            menu,
            toggle,
          }}
        />
      </div>
      {menu && (
        <div className={`backdrop ${modal ? "dim" : ""}`} onClick={close} />
      )}
      {menu === "find" && (
        <Finder
          onVisit={(obj) => (obj.chart ? openSky(obj.chart) : visit(obj))}
          onClose={close}
        />
      )}
      {sky && (
        <React.Suspense
          fallback={<span role="status">Loading star chart…</span>}
        >
          <Sky
            {...sky}
            save={(obs) => {
              site.current = obs;
            }}
            close={() => setSky(null)}
          />
        </React.Suspense>
      )}
      {menu === "login" && <Login close={close} />}
      {menu === "horizon" && (
        <section
          className="login glass"
          role="dialog"
          aria-modal="true"
          aria-label="Event horizon"
        >
          <IconButton autoFocus icon={X} label="Close" onClick={close} />
          <Thumb item={item} />
          <h2>Event horizon</h2>
          <p>
            The event horizon is the boundary beyond which light cannot escape.
            It lies inside the dark shadow you see here. The bright ring comes
            from light bent around the black hole.
          </p>
          <p>
            Drag vertically to change your view of the accretion disk. This
            model assumes a non-spinning black hole and a thin disk. Its
            orientation is illustrative.
          </p>
          <a
            target="_blank"
            rel="noreferrer"
            href="https://science.nasa.gov/universe/black-holes/anatomy/"
          >
            Explore the anatomy with NASA ↗
          </a>
        </section>
      )}
    </main>
  );
}
