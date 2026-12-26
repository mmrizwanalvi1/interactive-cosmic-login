// No cookies, stable identifiers, page queries, or sign-in form data.
// Run once per document, independently of React renders and WebGL support.
export function reportOpen(navigation) {
  let referrer_domain;
  try {
    if (document.referrer)
      referrer_domain = new URL(document.referrer).hostname;
  } catch {
    // An opaque referrer has no useful domain.
  }
  return fetch(import.meta.env.BASE_URL + "api/visit", {
    method: "POST",
    credentials: "omit",
    mode: "same-origin",
    referrerPolicy: "origin",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      navigation,
      referrer_domain,
      width: window.innerWidth,
      height: window.innerHeight,
    }),
  }).catch(() => {
    // Offline browsers must still be able to explore the viewer.
  });
}

if (import.meta.env.PROD && import.meta.env.BASE_URL === "/cosmos/") {
  if (document.prerendering) {
    document.addEventListener(
      "prerenderingchange",
      () => reportOpen("prerender"),
      { once: true },
    );
  } else {
    reportOpen(
      performance.getEntriesByType("navigation")[0]?.type || "navigate",
    );
  }
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) reportOpen("restore");
  });
}
