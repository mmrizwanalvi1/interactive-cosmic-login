import React, { useMemo, useEffect, useState, useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock3,
  Copy,
  Download,
  Eye,
  Globe2,
  LogOut,
  Monitor,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Tablet,
  UserRound,
  X,
  Orbit,
  Server,
  Radio,
  AlertCircle,
} from "lucide-react";
import { api } from "./api";
import outlines from "../geography/outlines.json";
import "./activity.css";

const actions = {
  page_view: "Page view",
  login_success: "Sign-in",
  login_failed: "Failed sign-in",
  logout: "Sign-out",
};
const navigation = {
  navigate: "Navigation",
  reload: "Reload",
  back_forward: "Back / forward",
  restore: "Restored tab",
  prerender: "Prerender",
  noscript: "No JavaScript",
};
const perPage = 20;
const defaults = { q: "", event: "", device: "", country: "", days: "" };
const number = (n) => n.toLocaleString("en-US");
const deviceIcon = (name) =>
  ({ Phone: Smartphone, Tablet: Tablet, Desktop: Monitor })[name] || Server;
const model = (r) =>
  r.model &&
  ![
    "Other",
    "Generic Smartphone",
    "Generic Desktop",
    "Generic Tablet",
    r.device,
  ].includes(r.model)
    ? r.model
    : r.device;
const browser = (r) =>
  [r.browser, r.version?.split(".")[0]].filter(Boolean).join(" ") || "Unknown";
const flag = (code) =>
  /^[A-Z]{2}$/.test(code) ? (
    String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)))
  ) : (
    <Globe2 />
  );
const stamp = (value, utc = false) =>
  new Date(value).toLocaleString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: utc ? "UTC" : undefined,
  });
const country = (r) => r.country || "Unknown";
const options = (rows, key) => [...new Set(rows.map(key))].sort();

function outlinePath(path) {
  return path
    .map((value, index) => {
      const longitude = value / 100;
      const latitude = path[index + 1] / 100;
      const x = ((longitude + 180) / 360) * 1000;
      const y = ((90 - latitude) / 180) * 500;
      return `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .filter((_, index) => index % 2 === 0)
    .join(" ");
}

const worldPaths = outlines.flat().map(outlinePath);

function counts(rows, key) {
  const map = new Map();
  rows
    .filter((row) => row.action === "page_view")
    .forEach((row) => {
      const value = key(row) || "Unknown";
      map.set(value, (map.get(value) || 0) + 1);
    });
  return [...map].sort((a, b) => b[1] - a[1]);
}

function BarList({ items, empty = "No data yet", onSelect }) {
  const max = Math.max(1, ...items.map(([, value]) => value));
  if (!items.length) return <p className="insight-empty">{empty}</p>;
  return (
    <div className="bar-list">
      {items.slice(0, 7).map(([name, value]) => (
        <button
          key={name}
          className="bar-row"
          title={`Filter to ${name}`}
          onClick={() => onSelect?.(name)}
        >
          <span>{name}</span>
          <i>
            <b style={{ width: `${(value / max) * 100}%` }} />
          </i>
          <strong>{number(value)}</strong>
        </button>
      ))}
    </div>
  );
}

function VisitMap({ rows, selectCountry }) {
  const visits = rows.filter(
    (row) =>
      row.action === "page_view" &&
      Number.isFinite(row.latitude) &&
      Number.isFinite(row.longitude),
  );
  const countries = new Map();
  for (const row of visits) {
    const key = row.country || "Unknown";
    const item = countries.get(key) || {
      count: 0,
      latitude: 0,
      longitude: 0,
      code: row.code,
    };
    item.count += 1;
    item.latitude += row.latitude;
    item.longitude += row.longitude;
    countries.set(key, item);
  }
  const points = [...countries].map(([name, item]) => ({
    name,
    ...item,
    latitude: item.latitude / item.count,
    longitude: item.longitude / item.count,
  }));
  const max = Math.max(1, ...points.map((point) => point.count));
  return (
    <section className="geo-panel">
      <div className="insight-heading">
        <div>
          <h2>Visits by country</h2>
          <p>Approximate locations from page-view IP addresses</p>
        </div>
        <span>{number(visits.length)} mapped visits</span>
      </div>
      <div
        className="world-map"
        role="img"
        aria-label="World map showing visits by country"
      >
        <svg viewBox="0 0 1000 500" preserveAspectRatio="none">
          <rect width="1000" height="500" fill="url(#mapGrid)" />
          <defs>
            <pattern
              id="mapGrid"
              width="50"
              height="50"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 50 0 L 0 0 0 50"
                fill="none"
                stroke="#b9e8ff"
                strokeOpacity=".06"
              />
            </pattern>
          </defs>
          <g className="world-outline">
            {worldPaths.map((path, index) => (
              <path key={index} d={path} />
            ))}
          </g>
          <g className="world-visits">
            {points.map((point) => {
              const x = ((point.longitude + 180) / 360) * 1000;
              const y = ((90 - point.latitude) / 180) * 500;
              const radius = 5 + 11 * Math.sqrt(point.count / max);
              return (
                <g
                  key={point.name}
                  className="map-visit"
                  tabIndex="0"
                  onClick={() => selectCountry(point.name)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") selectCountry(point.name);
                  }}
                >
                  <circle cx={x} cy={y} r={radius} />
                  <text x={x} y={y - radius - 4}>
                    {point.count}
                  </text>
                  <title>
                    {point.name} · {point.count} visits
                  </title>
                </g>
              );
            })}
          </g>
        </svg>
        {!points.length && (
          <div className="map-empty">
            Location data will appear after the next mapped visit.
          </div>
        )}
      </div>
      <div className="map-legend">
        {points
          .sort((a, b) => b.count - a.count)
          .slice(0, 5)
          .map((point) => (
            <button key={point.name} onClick={() => selectCountry(point.name)}>
              <span className="legend-dot" />
              {point.name}
              <strong>{point.count}</strong>
            </button>
          ))}
      </div>
    </section>
  );
}

function Insights({ rows, selectCountry }) {
  const devices = counts(rows, (row) => row.device);
  const phones = counts(rows, (row) =>
    row.device === "Phone" ? row.model || "Unknown phone" : null,
  );
  const systems = counts(rows, (row) =>
    row.os ? row.os.split(" ")[0] : "Unknown",
  );
  const hours = Array.from({ length: 24 }, (_, hour) => [
    hour,
    rows.filter(
      (row) =>
        row.action === "page_view" && new Date(row.time).getHours() === hour,
    ).length,
  ]);
  const activeHours = hours.filter(([, value]) => value);
  const timeItems = activeHours.length
    ? activeHours.map(([hour, value]) => [
        `${String(hour).padStart(2, "0")}:00`,
        value,
      ])
    : [];
  return (
    <section className="insights">
      <div className="insight-card">
        <div className="insight-heading">
          <h2>Device mix</h2>
          <span>Page views</span>
        </div>
        <BarList items={devices} />
      </div>
      <div className="insight-card">
        <div className="insight-heading">
          <h2>Phone types</h2>
          <span>Phone views</span>
        </div>
        <BarList items={phones} />
      </div>
      <div className="insight-card">
        <div className="insight-heading">
          <h2>Operating systems</h2>
          <span>Page views</span>
        </div>
        <BarList items={systems} />
      </div>
      <div className="insight-card">
        <div className="insight-heading">
          <h2>Visits by hour</h2>
          <span>Local time</span>
        </div>
        <BarList items={timeItems} empty="No time data yet" />
      </div>
    </section>
  );
}

function exportCsv(rows, appName) {
  const fields = [
    "time",
    "action",
    "country",
    "city",
    "ip",
    "device",
    "model",
    "os",
    "browser",
    "version",
    "language",
    "navigation",
    "referrer",
    "id",
  ];
  function cell(item) {
    const value = String(item ?? "");
    const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  const lines = [
    fields.join(","),
    ...rows.map((r) => fields.map((f) => cell(r[f])).join(",")),
  ];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download =
    appName + "-activity-" + new Date().toISOString().slice(0, 10) + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Summary({ rows }) {
  const visits = rows.filter((r) => r.action === "page_view");
  const failed = rows.filter((r) => r.action === "login_failed").length;
  const phones = rows.filter((r) => r.device === "Phone").length;
  const countries = new Map();
  rows.forEach((r) => {
    if (r.country)
      countries.set(r.country, (countries.get(r.country) || 0) + 1);
  });
  const top = [...countries].sort((a, b) => b[1] - a[1])[0];
  const buckets = Array(28).fill(0);
  const start = Date.parse(visits.at(-1)?.time);
  const end = Date.parse(visits[0]?.time);
  const step = Math.max(1, (end - start + 1) / buckets.length);
  for (const r of visits)
    buckets[Math.floor((Date.parse(r.time) - start) / step)]++;
  const max = Math.max(1, ...buckets);
  const share = rows.length ? Math.round((phones * 100) / rows.length) : 0;
  return (
    <div className="stats">
      <div>
        <span>
          <Eye />
          Page views
        </span>
        <strong>{number(visits.length)}</strong>
        <div
          className="histogram"
          aria-label="Page views over the selected period"
        >
          {buckets.map((n, i) => (
            <i
              key={i}
              title={
                visits.length
                  ? stamp(start + step * i) + " · " + n + " views"
                  : ""
              }
              style={{ height: Math.max(8, (100 * n) / max) + "%" }}
            />
          ))}
        </div>
      </div>
      <div>
        <span>
          <ShieldCheck />
          Successful sign-ins
        </span>
        <strong>
          {number(rows.filter((r) => r.action === "login_success").length)}
        </strong>
        <div className={failed ? "failed" : ""}>
          {number(failed)} failed {failed === 1 ? "attempt" : "attempts"}
        </div>
      </div>
      <div>
        <span>
          <Globe2 />
          Countries
        </span>
        <strong>{number(countries.size)}</strong>
        <div>
          {top ? (
            <>
              {flag(rows.find((r) => r.country === top[0]).code)} {top[0]} ·{" "}
              {number(top[1])}
            </>
          ) : (
            "No known locations"
          )}
        </div>
      </div>
      <div>
        <span>
          <Smartphone />
          Phone traffic
        </span>
        <strong>{share}%</strong>
        <div className="phone-share">
          <span>
            <i style={{ width: share + "%" }} />
          </span>
          {number(phones)} events
        </div>
      </div>
    </div>
  );
}

function Filter({ label, value, change, children, icon: Icon }) {
  return (
    <label className={"log-control " + (value ? "chosen" : "")}>
      {Icon && <Icon />}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {children}
      </select>
      <ChevronDown />
    </label>
  );
}

function Action({ row }) {
  return (
    <span className={"event-type " + row.action}>
      <i />
      {actions[row.action]}
    </span>
  );
}

function Details({ row, close }) {
  const ref = useRef();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  const fields = [
    ["Event ID", row.id],
    ["Local time", stamp(row.time)],
    ["UTC", stamp(row.time, true)],
    ["IP address", row.ip],
    ["Location", [row.city, row.country].filter(Boolean).join(", ")],
    ["Device", row.device],
    ["Model", row.model],
    ["Operating system", row.os],
    ["Browser", [row.browser, row.version].filter(Boolean).join(" ")],
    ["Language", row.language],
    [
      "Viewport",
      row.viewport && row.viewport.width + " × " + row.viewport.height,
    ],
    ["Navigation", navigation[row.navigation]],
    ["Referrer", row.referrer],
  ];
  return (
    <dialog
      className="log-drawer"
      aria-label="Event details"
      ref={ref}
      onClose={close}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close();
      }}
    >
      <div>
        <div className="log-flex">
          <h2>Event details</h2>
          <button
            aria-label="Close details"
            onClick={() => ref.current.close()}
          >
            <X />
          </button>
        </div>
        <Action row={row} />
        {fields.map(
          ([name, value]) =>
            value && (
              <div className="detail-pair" key={name}>
                <span>{name}</span>
                <b>{value}</b>
              </div>
            ),
        )}
        <div className="raw-agent">
          User agent<p>{row.agent || "Unavailable"}</p>
        </div>
        <button
          className="log-control"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(JSON.stringify(row, null, 2));
              setCopied("Copied");
            } catch {
              setCopied("Clipboard unavailable");
            }
          }}
        >
          {copied === "Copied" ? <Check /> : <Copy />}
          {copied || "Copy event JSON"}
        </button>
      </div>
    </dialog>
  );
}

function Record({ row: r, utc, open }) {
  const Device = deviceIcon(r.device);
  const dt = stamp(r.time, utc);
  const time = dt.slice(-8),
    day = dt.slice(0, -10);
  return (
    <tr onClick={() => open(r)}>
      <td>
        <button
          aria-label={"Inspect " + actions[r.action] + " " + dt}
          onClick={(e) => {
            e.stopPropagation();
            open(r);
          }}
        >
          {time}
        </button>
        <small>{day}</small>
      </td>
      <td>
        <Action row={r} />
      </td>
      <td>
        <div className="paired">
          <span className="flag">{flag(r.code)}</span>
          <div>
            {r.city || country(r)}
            <small>{r.city ? country(r) : ""}</small>
          </div>
        </div>
      </td>
      <td>
        <div className="paired">
          <Device />
          <div>
            {model(r)}
            <small>{r.os || "Unknown OS"}</small>
          </div>
        </div>
      </td>
      <td>
        {browser(r)}
        <small>{r.language}</small>
      </td>
      <td>
        <code>{r.ip}</code>
      </td>
      <td>
        <ChevronRight />
      </td>
    </tr>
  );
}

export default function Activity({ signedIn, leave }) {
  const [data, setData] = useState(null);
  const [selectedApp, setSelectedApp] = useState("cosmos");
  const [filters, setFilters] = useState(defaults);
  const [utc, setUtc] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [selected, select] = useState(null);
  const [page, setPage] = useState(0);
  const active = useRef();
  const panel = useRef();
  function goToPage(next) {
    setPage(next);
    panel.current.scrollIntoView({ block: "start" });
  }
  async function load(after, appName = selectedApp) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    try {
      const query = new URLSearchParams({ app: appName });
      if (after) query.set("after", after);
      const next = await api(
        "activity?" + query.toString(),
        null,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      signedIn(true);
      setData((old) => ({
        ...next,
        updated: Date.now(),
        rows: after ? [...old.rows, ...next.rows] : next.rows,
      }));
      setError("");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err.status === 401) return leave(true);
      setError(err.message);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    const title = document.title;
    document.title = "Activity log · Cosmos";
    // The outbox and index may need a few seconds to publish this sign-in.
    let refresh;
    load(undefined, "cosmos").then(() => {
      if (!active.current?.signal.aborted)
        refresh = setTimeout(() => {
          if (!document.hidden && !active.current?.signal.aborted) load();
        }, 4000);
    });
    const restore = () => {
      if (!document.hidden) load();
    };
    const hide = () => {
      if (document.hidden) {
        active.current?.abort();
        select(null);
        setData(null);
      } else restore();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(refresh);
      active.current?.abort();
      document.title = title;
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  useEffect(() => {
    document.title = "Activity log · " + selectedApp;
  }, [selectedApp]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && (live || Date.now() - data?.updated >= 300000))
        load();
    }, 30000);
    return () => clearInterval(timer);
  }, [live, data]);
  async function logout() {
    active.current?.abort();
    try {
      await api("logout", {});
      leave(false);
    } catch (err) {
      setBusy(false);
      setError("Sign-out failed. Please retry.");
    }
  }

  const rows = data?.rows || [];
  const filtered = useMemo(() => {
    const q = filters.q.toLowerCase().trim();
    const cutoff = filters.days
      ? Date.now() - Number(filters.days) * 86400000
      : 0;
    const out = rows.filter(
      (r) =>
        Date.parse(r.time) >= cutoff &&
        (!filters.event || filters.event === r.action) &&
        (!filters.country || filters.country === country(r)) &&
        (!filters.device || filters.device === r.device) &&
        (!q ||
          [
            r.city,
            r.country,
            r.ip,
            r.os,
            r.model,
            r.device,
            r.language,
            r.browser,
            r.referrer,
            r.id,
            r.agent,
            actions[r.action],
          ]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
    return reverse ? out.reverse() : out;
  }, [rows, filters, reverse]);
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / perPage) - 1),
  );
  const offset = current * perPage;
  const change = (key) => (value) => {
    setFilters({ ...filters, [key]: value });
    setPage(0);
  };
  const reset = () => {
    setFilters(defaults);
    setPage(0);
  };
  function changeApp(appName) {
    if (!appName || appName === selectedApp) return;
    active.current?.abort();
    setSelectedApp(appName);
    setFilters(defaults);
    setPage(0);
    setData(null);
    setError("");
    load(undefined, appName);
  }
  return (
    <main className="logs">
      <div className="log-bar">
        <div className="log-wrap log-flex">
          <a className="log-brand" href="#" title="Back to Cosmos">
            <Orbit />
            COSMOS
          </a>
          <div className="log-user">
            <UserRound />
            {data?.username}
            <button onClick={logout}>
              <LogOut />
              Sign out
            </button>
          </div>
        </div>
      </div>
      <div className="log-wrap log-body">
        <div className="log-flex log-heading">
          <div>
            <h1>Activity log</h1>
            <p>
              {data
                ? "Updated " + new Date(data.updated).toLocaleTimeString()
                : "Visitor and account activity"}
            </p>
          </div>
          <div className="log-tools">
            <label className="log-control app-picker">
              <Server />
              <span>Application</span>
              <select
                aria-label="Application"
                value={selectedApp}
                onChange={(event) => changeApp(event.target.value)}
              >
                {[...new Set(["cosmos", ...(data?.apps || [])])].map((app) => (
                  <option key={app} value={app}>
                    {app}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <button
              className="log-control"
              onClick={() => setLive(!live)}
              aria-pressed={live}
              title="Refresh every 30 seconds"
            >
              <Radio />
              {live ? "Live · 30s" : "Live"}
            </button>
            <button
              className="log-control"
              aria-label="Refresh activity"
              onClick={() => load()}
              disabled={busy}
            >
              <RefreshCw />
            </button>
            <button
              className="log-control export"
              onClick={() => exportCsv(filtered, selectedApp)}
              disabled={!filtered.length}
            >
              <Download />
              Export CSV
            </button>
          </div>
        </div>
        {error && (
          <div role="alert" className="log-error">
            <AlertCircle />
            {error}
            <button onClick={() => load()}>Retry</button>
          </div>
        )}
        {!data && !error && <p role="status">Loading activity…</p>}
        {data && (
          <>
            <Summary rows={filtered} />
            <VisitMap
              rows={filtered}
              selectCountry={(value) => change("country")(value)}
            />
            <Insights
              rows={filtered}
              selectCountry={(value) => change("device")(value)}
            />
            <div className="log-panel" ref={panel}>
              <div className="log-filters">
                <label className="log-control query">
                  <Search />
                  <input
                    aria-label="Search activity"
                    type="search"
                    value={filters.q}
                    onChange={(e) => change("q")(e.target.value)}
                    placeholder="Search IP, city, browser…"
                  />
                </label>
                <Filter
                  label="Event"
                  value={filters.event}
                  change={change("event")}
                >
                  <option value="">All events</option>
                  {Object.entries(actions).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Filter>
                <Filter
                  label="Country"
                  value={filters.country}
                  change={change("country")}
                >
                  <option value="">All countries</option>
                  {options(rows, country).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </Filter>
                <Filter
                  label="Device"
                  value={filters.device}
                  change={change("device")}
                >
                  <option value="">All devices</option>
                  {options(rows, (r) => r.device).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </Filter>
                <Filter
                  label="Time range"
                  value={filters.days}
                  change={change("days")}
                  icon={CalendarDays}
                >
                  <option value="">All time</option>
                  <option value="1">Last 24 hours</option>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                </Filter>
              </div>
              <div className="log-flex log-result">
                <span>
                  <b>{number(filtered.length)}</b>{" "}
                  {filtered.length === 1 ? "event" : "events"}{" "}
                  {Object.values(filters).some(Boolean) && (
                    <button onClick={reset}>
                      Clear filters <X />
                    </button>
                  )}
                </span>
                <button
                  onClick={() => setUtc(!utc)}
                  title="Switch between UTC and local time"
                >
                  <Clock3 /> {utc ? "UTC" : "Local time"}
                </button>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>
                      <button
                        onClick={() => {
                          setReverse(!reverse);
                          setPage(0);
                        }}
                      >
                        Time {reverse ? <ArrowUp /> : <ArrowDown />}
                      </button>
                    </th>
                    {[
                      "Event",
                      "Location",
                      "Device",
                      "Browser",
                      "IP address",
                      "",
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(offset, offset + perPage).map((r) => (
                    <Record key={r.id} row={r} utc={utc} open={select} />
                  ))}
                </tbody>
              </table>
              {!filtered.length && (
                <div className="log-empty">
                  <Search /> No matching events
                  <button onClick={reset}>Clear filters</button>
                </div>
              )}
              <div className="log-flex pagination">
                <span>
                  {filtered.length ? offset + 1 : 0}–
                  {Math.min(filtered.length, offset + perPage)} of{" "}
                  {number(filtered.length)}
                </span>
                <div>
                  <button
                    disabled={!current}
                    onClick={() => goToPage(current - 1)}
                    aria-label="Previous page"
                  >
                    <ChevronLeft />
                  </button>
                  {current + 1} /{" "}
                  {Math.max(1, Math.ceil(filtered.length / perPage))}
                  <button
                    disabled={offset + perPage >= filtered.length}
                    onClick={() => goToPage(current + 1)}
                    aria-label="Next page"
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>
            </div>
            {data.after && (
              <div className="log-more">
                Showing {number(rows.length)} recent events. Filters and exports
                cover loaded records.{" "}
                <button
                  onClick={() => {
                    setLive(false);
                    load(data.after);
                  }}
                  disabled={busy}
                >
                  Load older events
                </button>
              </div>
            )}
            <div className="log-note">
              Events count visits and account activity. Locations are
              approximate.{" "}
              <a href="https://db-ip.com" target="_blank" rel="noreferrer">
                IP Geolocation by DB-IP
              </a>
            </div>
            {selected && <Details row={selected} close={() => select(null)} />}
          </>
        )}
      </div>
    </main>
  );
}
