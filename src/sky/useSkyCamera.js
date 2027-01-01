import { useCallback, useEffect, useRef, useState } from "react";
import { solarLook } from "../scene/solarLook";

// Start permission requests in the user's click handler (required on iOS).
// Orientation events invalidate the canvas without re-rendering the UI.
export function useSkyCamera(video, redraw) {
  const session = useRef(null);
  const [state, setState] = useState(null);
  const dispose = useCallback(() => {
    session.current?.dispose();
    session.current = null;
  }, []);
  const stop = useCallback(() => {
    dispose();
    setState(null);
  }, [dispose]);
  function start() {
    dispose();
    setState({ time: Date.now() });
    session.current = solarLook(window, {
      ar: true,
      video: video.current,
      invalidate: redraw,
      update: (patch) => setState((s) => s && { ...s, ...patch }),
    });
  }
  const error =
    state?.sensor === "denied"
      ? "Motion access was denied. Allow motion to use Camera mode."
      : state?.error ||
        state?.cameraError ||
        (state?.sensor === "unavailable" &&
          "Motion sensors are unavailable. Try a phone with orientation access.");
  const active = !!state;
  useEffect(() => {
    if (!active) return;
    if (error) {
      dispose();
      return;
    }
    const hide = () => {
      if (document.hidden) stop();
    };
    const timer = setInterval(() => {
      setState((s) => s && { ...s, time: Date.now() });
    }, 15000);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
    };
  }, [active, error, dispose, stop]);
  useEffect(() => dispose, [dispose]);
  return { start, stop, state, session, error };
}
