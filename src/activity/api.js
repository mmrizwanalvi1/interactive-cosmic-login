export function apiBase() {
  return import.meta.env.BASE_URL === "/cosmos/" ? "/cosmos" : "";
}

export async function api(path, payload, signal) {
  let response;
  try {
    response = await fetch(apiBase() + "/api/" + path, {
      method: payload ? "POST" : "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: payload
        ? { "X-Cosmos": "activity", "Content-Type": "application/json" }
        : {},
      body: payload ? JSON.stringify(payload) : undefined,
      signal: signal || AbortSignal.timeout(15000),
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new Error("Unable to reach Cosmos. Please try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(
      data?.error || "Activity access is unavailable. Please try again.",
    );
    error.status = response.status;
    throw error;
  }
  return data;
}
