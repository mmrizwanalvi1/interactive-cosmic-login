import React, { useCallback, useState } from "react";
import { Compass, LocateFixed, Sun, X } from "lucide-react";
import { SkyFinder, SkyGuide } from "./SkyGuide";
import { canGuide } from "./guidance";
import { compass } from "../sky/astronomy";

function coordinates(p) {
  return `${compass(p.azimuth)} ${p.azimuth.toFixed(1)}° · ${Math.abs(p.altitude).toFixed(1)}° ${p.altitude < 0 ? "below" : "above"} horizon`;
}

function LocationForm({ session, previous }) {
  return (
    <form
      className="motion-location glass"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = e.currentTarget.elements;
        session.location({
          lat: fields.lat.valueAsNumber,
          lon: fields.lon.valueAsNumber,
        });
      }}
    >
      <strong>Set your location</strong>
      <p>
        Location unavailable. Enter your coordinates to position the sky. They
        stay on this device.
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
            placeholder="−90 to 90"
            defaultValue={previous?.lat}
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
            placeholder="−180 to 180"
            defaultValue={previous?.lon}
          />
        </label>
      </div>
      <button className="primary">Show sky</button>
    </form>
  );
}

function guidance(state, detected) {
  const {
    ar,
    site,
    positions,
    sensor,
    cameraError,
    cameraReady,
    count,
    error,
  } = state;
  if (error || cameraError) return error || cameraError;
  if (!site) return "Getting your location…";
  if (ar && !cameraReady) return "Opening rear camera…";
  if (ar && !detected)
    return sensor === "unavailable"
      ? "Orientation unavailable. Use a phone with motion sensors."
      : "Waiting for orientation…";
  if (!positions) return "Calculating sky positions…";
  if (count) return "Tap an object for details";
  return ar
    ? "No marked objects in this direction"
    : "Turn, drag or find an object";
}

function trackingLabel(state, detected) {
  if (!detected) return "Drag to look";
  if (state.offsetView) return "Tap compass to follow phone";
  if (state.sensor === "aligned") return "North set";
  return state.sensor === "compass" ? "Compass" : "Relative heading";
}

export default function MotionView({
  state,
  session,
  previous,
  close,
  selected,
  inspect,
  sunlight,
  change,
  children,
}) {
  const [align, setAlign] = useState(false);
  const { ar, positions, time, needsLocation, sensor, cameraError, error } =
    state;
  const title = ar ? "Augmented Reality" : "Virtual Mode";
  const detected = ["aligned", "compass", "relative", "level"].includes(sensor);
  const needsNorth = ar && (sensor === "relative" || sensor === "level");
  const current = positions?.find((p) => p.id === selected?.id);
  const [searching, setSearching] = useState(false);
  const [guideId, setGuideId] = useState(null);
  const cancelGuide = useCallback(() => setGuideId(null), []);
  const target = positions?.find((p) => p.id === guideId);
  function choose(p) {
    setSearching(false);
    setAlign(false);
    if (canGuide(p, ar)) {
      inspect(null);
      setGuideId(p.id);
    } else {
      cancelGuide();
      inspect(p.item);
    }
  }
  const showAlignment =
    (align || needsNorth) && detected && !error && !cameraError;
  return (
    <section className="motion-view" aria-label={title}>
      <div className="travel glass">
        <button className="icon" aria-label={"Exit " + title} onClick={close}>
          <X />
        </button>
        <strong>{title}</strong>
        <button
          className="icon"
          aria-label="Sun lighting"
          aria-pressed={sunlight}
          onClick={() => change({ sunlight: !sunlight })}
        >
          <Sun />
        </button>
        {positions && !error && !cameraError && (
          <button
            className="find-body"
            aria-label="Find object"
            aria-haspopup="dialog"
            onClick={() => setSearching(true)}
          >
            <LocateFixed /> Find
          </button>
        )}
        {detected && (
          <button
            className="icon"
            aria-pressed={showAlignment}
            aria-label={state.offsetView ? "Follow phone" : "Align compass"}
            onClick={() => {
              inspect(null);
              if (state.offsetView) session.followPhone();
              else setAlign(!align);
            }}
          >
            <Compass />
          </button>
        )}
      </div>
      {searching && !error && !cameraError && (
        <SkyFinder
          positions={positions}
          ar={ar}
          choose={choose}
          close={() => setSearching(false)}
        />
      )}
      {needsLocation && !error && !cameraError ? (
        <LocationForm session={session} previous={previous} />
      ) : showAlignment ? (
        <div className="motion-help controls glass">
          <span>
            Hold the phone upright and point its back toward true north, level
            with the horizon.
          </span>
          <button
            className="primary"
            onClick={() => {
              session.alignNorth();
              setAlign(false);
            }}
          >
            Set north
          </button>
          {ar && (
            <label>
              Camera field of view
              <input
                type="range"
                min="40"
                max="100"
                defaultValue={session.lens}
                onChange={(e) => session.setLens(e.target.valueAsNumber)}
              />
            </label>
          )}
        </div>
      ) : target &&
        !current &&
        !error &&
        !cameraError &&
        canGuide(target, ar) ? (
        <SkyGuide
          key={target.id}
          session={session}
          target={target}
          cancel={cancelGuide}
          details={() => {
            cancelGuide();
            inspect(target.item);
          }}
        />
      ) : target && !current && !error && !cameraError ? (
        <div className="motion-help controls glass" role="status">
          {target.item.name} is below the horizon.
          <button className="primary" onClick={cancelGuide}>
            Dismiss
          </button>
        </div>
      ) : current && !error && !cameraError ? (
        <section
          className="motion-info glass"
          key={selected.id}
          aria-label={selected.name}
        >
          <button
            className="icon"
            aria-label="Close details"
            onClick={() => inspect(null)}
          >
            <X />
          </button>
          <div className="kicker">{selected.type}</div>
          <h2>{selected.name}</h2>
          <p className="object-direction">{coordinates(current)}</p>
          {children}
        </section>
      ) : (
        <div className="motion-help glass" role="status">
          {guidance(state, detected)}
          {positions && !error && !cameraError && (
            <small>
              {ar
                ? "Live · Approximate alignment"
                : "Frozen at " + new Date(time).toLocaleTimeString()}
              {" · "}
              {trackingLabel(state, detected)}
            </small>
          )}
        </div>
      )}
    </section>
  );
}
