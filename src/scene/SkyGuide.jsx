import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Crosshair,
  Info,
  Moon,
  Navigation2,
  Orbit,
  Search,
  Star,
  Sun,
  X,
} from "lucide-react";
import { canGuide, searchObjects } from "./guidance";
import "./guidance.css";

function ObjectIcon({ item }) {
  const Icon = item.constellation
    ? Star
    : item.id === "moon"
      ? Moon
      : item.id === "sun"
        ? Sun
        : Orbit;
  return <Icon aria-hidden="true" />;
}

export function SkyFinder({ positions, ar, choose, close }) {
  const dialog = useRef();
  const [query, setQuery] = useState("");
  const matches = searchObjects(positions, query);
  const groups = [
    ["Solar System", matches.filter((p) => !p.item.constellation)],
    [
      "Constellation stars",
      matches
        .filter((p) => p.item.constellation)
        .sort((a, b) => a.item.name.localeCompare(b.item.name)),
    ],
  ];
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="sky-finder"
      aria-label="Find object"
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div>
        <div className="finder-head">
          <Search />
          <input
            type="search"
            aria-label="Search sky objects"
            placeholder="Search Moon, Polaris, Orion…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              const first = groups[0][1][0] ?? groups[1][1][0];
              if (first && e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                choose(first);
              }
            }}
          />
          <button className="icon" aria-label="Close search" onClick={close}>
            <X />
          </button>
        </div>
        <div className="finder-results" key={query}>
          {!matches.length && (
            <p role="status">
              No matching objects. Try a star or constellation name.
            </p>
          )}
          {groups.map(
            ([title, list]) =>
              list.length > 0 && (
                <section key={title}>
                  <h3>{title}</h3>
                  {list.map((p) => {
                    const available = canGuide(p, ar);
                    return (
                      <button key={p.id} onClick={() => choose(p)}>
                        <ObjectIcon item={p.item} />
                        <span>
                          <b>{p.item.name}</b>
                          <small>
                            {p.item.constellation &&
                              p.item.constellation + " · "}
                            {Math.abs(p.altitude).toFixed(1)}°{" "}
                            {p.altitude < 0 ? "below" : "above"} horizon
                          </small>
                        </span>
                        {available ? (
                          <>
                            Guide <Navigation2 />
                          </>
                        ) : (
                          <>
                            Details <Info />
                          </>
                        )}
                      </button>
                    );
                  })}
                </section>
              ),
          )}
        </div>
      </div>
    </dialog>
  );
}

function Arrows({ direction }) {
  if (!direction) return null;
  return (
    <div className={`guide-arrows ${direction}`} aria-hidden="true">
      <ChevronRight />
      <ChevronRight />
      <ChevronRight />
    </div>
  );
}

export function SkyGuide({ session, target, cancel, details }) {
  const [cue, setCue] = useState(null);
  const { item, id } = target;
  useEffect(() => session.track(id, setCue, cancel), [session, id, cancel]);
  if (!cue) return null;
  const { horizontal, vertical, found, degrees, x, y } = cue;
  const turn = [horizontal, vertical].filter(Boolean).join(" and ");
  const instruction = session.manual
    ? "Drag sky " +
      [
        horizontal && (horizontal === "left" ? "right" : "left"),
        vertical && (vertical === "up" ? "down" : "up"),
      ]
        .filter(Boolean)
        .join(" and ")
    : (horizontal ? "Turn " : "Tilt ") + turn;
  return (
    <div
      className={`sky-guide${found ? " found" : ""}`}
      style={
        x == null ? undefined : { "--guide-x": x + "px", "--guide-y": y + "px" }
      }
    >
      <Arrows direction={horizontal} />
      <Arrows direction={vertical} />
      {!found && x != null && Math.hypot(x, y) > 65 && (
        <div className="guide-beacon" />
      )}
      <div className="guide-sight" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" opacity=".32" />
          <circle
            cx="50"
            cy="50"
            r="40"
            pathLength="180"
            strokeDasharray="180"
            strokeDashoffset={found ? 0 : degrees}
            transform="rotate(-90 50 50)"
          />
          <path d="M50 1v14 M50 85v14 M1 50h14 M85 50h14" />
        </svg>
        {found && (
          <>
            <i className="guide-wave" />
            <i className="guide-rays" />
          </>
        )}
      </div>
      {found && (
        <div className="guide-confirmation" aria-hidden="true">
          <Check /> {item.name} found
        </div>
      )}
      <div className="guide-card glass">
        <span className="guide-icon">
          {found ? <Check /> : <ObjectIcon item={item} />}
        </span>
        <div>
          <b role="status">
            {item.name}
            {found && " found"}
          </b>
          <small>
            {found ? "Centered" : instruction + " · " + degrees + "° away"}
          </small>
        </div>
        {found ? (
          <button onClick={details}>
            <Info /> Details
          </button>
        ) : (
          !session.ar && (
            <button
              onClick={() => session.point(target.azimuth, target.altitude)}
            >
              <Crosshair /> Center
            </button>
          )
        )}
        <button className="icon" aria-label="Stop guidance" onClick={cancel}>
          <X />
        </button>
      </div>
    </div>
  );
}
