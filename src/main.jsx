import "./visits";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import CosmicLoginApp from "./CosmicLoginApp";

const Activity = React.lazy(() => import("./activity/Activity"));

function App() {
  const [view, setView] = useState(location.hash);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const route = () => setView(location.hash);
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  function leave(prompt) {
    setSignedIn(false);
    history.replaceState(null, "", location.pathname + location.search);
    setView(prompt ? "#login" : "");
  }
  if (view === "#activity")
    return (
      <React.Suspense fallback={<div role="status">Loading activity…</div>}>
        <Activity signedIn={setSignedIn} leave={leave} />
      </React.Suspense>
    );
  return <CosmicLoginApp signedIn={signedIn} login={view === "#login"} />;
}

createRoot(document.getElementById("root")).render(<App />);
