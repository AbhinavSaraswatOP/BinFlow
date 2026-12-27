import L from "leaflet";
import { TestPanel, HistoryPlot, Savings, DeviceStatus } from "./Insights";
import React, { useEffect, useState, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Trash2,
  MapPin,
  Route,
  Cpu,
  Settings2,
  Settings,
  RefreshCw,
  Download,
  Search,
  ChevronRight,
  Check,
  Play,
  Pause,
  X,
  Clock3,
  Truck,
  Warehouse,
  Leaf,
  ShieldCheck,
  AlertTriangle,
  SlidersHorizontal,
  RotateCcw,
  Navigation,
  MapPinned,
  Activity,
  CircleHelp,
  Database,
  Square,
  ArrowDownRight,
  ChartNoAxesCombined,
} from "lucide-react";
import {
  bins,
  dist,
  installNetwork,
  critical,
  status,
  eligible,
  reasons,
  load,
  metrics,
  volume,
  km,
  times,
  label,
  loop,
} from "./logic";
import { CityMap as MapView } from "./Map";
import Lab from "./Lab";
import { initialLab, selectBin } from "./labState";
import { Art } from "./art";
const pages = ["Overview", "Bins", "Route planner", "Hardware lab"];
const types = ["Distance", "Collection time", "Diesel", "CO₂ emissions"],
  units = ["km", "min", "L", "kg"];
const fmt = (x, i = 0) => x.toFixed(i === 1 ? 0 : 2);
const diff = (a, b) => (a ? (((a - b) * 100) / a).toFixed(1) : "0");
const kind = (r, c) =>
  r.issue ? "amber" : status(r, c) === "Full" ? "blue" : "green";
function Badge({ r, c }) {
  return <span className={"badge " + kind(r, c)}>{status(r, c)}</span>;
}
function csv(name, rows) {
  let blob = new Blob(
    [
      "\ufeff" +
        rows
          .map((row) =>
            row
              .map(
                (v) =>
                  '"' +
                  String(v ?? "")
                    .replace(/^[=+@-]/, "'$&")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(","),
          )
          .join("\r\n"),
    ],
    { type: "text/csv" },
  );
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function Stats({ s, smart, old, stats, go }) {
  let alerts = s.records.slice(1).filter((r) => r.issue).length;
  let rows = [
    ["Total bins", bins.length - 1, "", "Across Yelahanka", () => go(1)],
    [
      "Scheduled",
      smart.flat().length,
      "bins",
      "Includes 3 critical sites",
      () => go(2),
    ],
    [
      "Needs attention",
      alerts,
      "",
      alerts ? "Review sensor readings" : "No pending inspections",
      () => go(1, "Alerts"),
    ],
    [
      "CO₂ saved",
      fmt(old[3] - stats[3]),
      "kg",
      diff(old[3], stats[3]) + "% vs. fixed route",
      () => go(2),
    ],
  ];
  return (
    <div className="stats">
      {rows.map(([t, v, u, d, f], i) => (
        <button className="card metric" key={t} onClick={f}>
          <div>
            <span>{t}</span>
            <strong>
              {v} <small>{u}</small>
            </strong>
            <p className={i === 3 ? "good" : ""}>{d}</p>
          </div>
          <Art idx={i} />
        </button>
      ))}
    </div>
  );
}
function Comparison({ old, stats }) {
  const rows = types.map((t, i) => [
    t + " (" + units[i] + ")",
    fmt(old[i], i),
    fmt(stats[i], i),
    fmt(old[i] - stats[i], i),
    diff(old[i], stats[i]) + "%",
  ]);
  return (
    <section className="card compare">
      <div className="cardHead row">
        <h2>Route comparison</h2>
        <button
          onClick={() =>
            csv("route-comparison", [
              ["Metric", "Fixed", "Optimized", "Saved", "Saving %"],
              ...rows,
            ])
          }
        >
          <Download />
          Export CSV
        </button>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {["Metric", "Fixed route", "Optimized", "Saved", "Saving %"].map(
                (t) => (
                  <th key={t}>{t}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]}>
                {row.map((x, i) => (
                  <td key={i} className={i > 2 ? "good" : ""}>
                    {x}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="formula">
        <summary>How are these estimates calculated?</summary>
        <p>
          Both plans return to the depot after each trip. Time includes driving
          and service at each bin. Diesel is distance divided by mileage. CO₂
          uses 2.68 kg per litre. Savings use the fixed route as the baseline.
          These are model estimates for simulated sites.
        </p>
      </details>
    </section>
  );
}
function Table({ s, open, filter, setFilter, simulate }) {
  let [q, search] = useState(""),
    c = s.config;
  let rows = bins.slice(1).filter((b) => {
    let i = b.id,
      r = s.records[i];
    return (
      (b.name + " " + label(i) + " " + b.kind)
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      {
        "All bins": true,
        Alerts: r.issue,
        Critical: critical(i),
        Scheduled: eligible(i, r, c),
        Monitoring: !eligible(i, r, c) && !r.issue,
      }[filter]
    );
  });
  return (
    <>
      <div className="heading">
        <div>
          <h1>Bin monitoring</h1>
          <p>
            Select a bin to review its sensor history or record a worker check.
          </p>
        </div>
        <button className="primary" onClick={simulate}>
          <RefreshCw />
          Simulate readings
        </button>
      </div>
      <div className="card">
        <div className="cardHead row filters">
          <div className="search">
            <Search />
            <input
              value={q}
              placeholder="Search bins or locations"
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {["All bins", "Alerts", "Critical", "Scheduled", "Monitoring"].map(
              (f) => (
                <option key={f}>{f}</option>
              ),
            )}
          </select>
          <button
            onClick={() =>
              csv("bin-readings", [
                [
                  "Bin",
                  "Time",
                  "Source",
                  "Estimate %",
                  "US %",
                  "ToF %",
                  "Weight kg",
                  "Flag",
                  "Note",
                  "Actual %",
                  "Lid open",
                  "Delay ms",
                  "Signal dBm",
                  "Queue depth",
                  "Archived",
                ],
                ...s.history.map((r) => [
                  label(r.id),
                  new Date(r.t).toISOString(),
                  r.source,
                  r.fill,
                  r.us,
                  r.tof,
                  r.weight,
                  r.issue,
                  r.note,
                  r.actual,
                  r.lidOpen,
                  r.ageMs,
                  r.rssi,
                  r.pending,
                  !!r.archived,
                ]),
              ])
            }
          >
            <Download />
            History CSV
          </button>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Bin ID",
                  "Location",
                  "Fill level",
                  "Sensor status",
                  "Schedule",
                  "Source",
                  "Updated",
                  "",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => {
                let i = b.id,
                  r = s.records[i];
                return (
                  <tr key={i} onClick={() => open(i)} className="clickable">
                    <td>
                      <button className="text">{label(i)}</button>
                    </td>
                    <td>
                      <b>{b.name}</b>
                      {critical(i) && <small className="sub">★ {b.kind}</small>}
                    </td>
                    <td>
                      <b>{r.fill ?? "—"}%</b>
                      <div className="bar">
                        <div
                          className={kind(r, c)}
                          style={{ width: (r.fill || 0) + "%" }}
                        />
                      </div>
                    </td>
                    <td>
                      <Badge r={r} c={c} />
                    </td>
                    <td>
                      <b>{eligible(i, r, c) ? "Scheduled" : "Skipped"}</b>
                      <small className="sub">{reasons(i, r, c)}</small>
                    </td>
                    <td>{r.source}</td>
                    <td>{times(r.t)}</td>
                    <td>
                      <ChevronRight size={16} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="pad">No bins match this filter.</p>}
      </div>
    </>
  );
}
function Dialog({ title, close, children }) {
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className="dialog card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="row cardHead">
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        <div className="pad">{children}</div>
      </section>
    </div>
  );
}
function Inspect({ i, s, send, close, lab }) {
  let b = bins[i],
    r = s.records[i],
    c = s.config,
    [fill, setFill] = useState(r.issue ? "" : (r.fill ?? 0)),
    [note, setNote] = useState(""),
    hist = s.history.filter((x) => x.id === i);
  const save = async (type) => {
    if (
      await send(
        { type, id: i, fill, note },
        type === "verify" ? "Worker check saved" : "Collection recorded",
      )
    )
      close();
  };
  return (
    <Dialog title={label(i) + " · " + b.name} close={close}>
      <div className="row">
        <Badge r={r} c={c} />
        <small>{b.coord.join(", ")}</small>
      </div>
      <div className="sensors">
        {[
          ["Estimated fill", (r.fill ?? "—") + "%"],
          ["Ultrasonic", (r.us ?? "—") + "%"],
          ["ToF", (r.tof ?? "—") + "%"],
          ["Weight", r.weight != null ? r.weight + " kg" : "—"],
        ].map(([a, x]) => (
          <div key={a}>
            <small>{a}</small>
            <strong>{x}</strong>
          </div>
        ))}
      </div>
      <div className={"notice " + (r.issue ? "warn" : "")}>
        <b>
          {eligible(i, r, c) ? "Scheduled" : "Skipped"} · {reasons(i, r, c)}
        </b>
        <p>
          {r.why || "Last update from " + r.source + " at " + times(r.t) + "."}{" "}
          {r.issue && critical(i)
            ? "Full bin capacity reserved until checked."
            : ""}
        </p>
      </div>
      <div className="row last">
        <b>
          {b.volume} L bin · {load(i, r)} L planned if served
        </b>
        <button className="text" onClick={() => lab(i)}>
          <Cpu />
          Test sensors
        </button>
      </div>
      <form
        className="worker"
        onSubmit={(e) => {
          e.preventDefault();
          save("verify");
        }}
      >
        <h3>Worker inspection</h3>
        <div className="fields">
          <label>
            Actual fill (%)
            <input
              type="number"
              min="0"
              max="100"
              required
              value={fill}
              onChange={(e) =>
                setFill(e.target.value === "" ? "" : +e.target.value)
              }
            />
          </label>
          <label>
            Notes
            <input
              value={note}
              maxLength="160"
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Removed stick"
            />
          </label>
        </div>
        <div className="actions">
          <button className="primary">
            <ShieldCheck />
            Verify fill
          </button>
          <button type="button" onClick={() => save("collect")}>
            <Check />
            Mark emptied
          </button>
        </div>
      </form>
      <HistoryPlot history={hist} threshold={c.threshold} />
      <h3>Reading history</h3>
      <div className="hist">
        {hist.map((h, j) => (
          <details key={j}>
            <summary>
              {new Date(h.t).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              })}{" "}
              · {times(h.t)} · {h.source} · {h.fill ?? "—"}%{" "}
              {h.issue && " · " + h.issue}
              {h.archived && " · History only"}
            </summary>
            <p>
              {h.why || h.note || "Recorded"}{" "}
              {h.rssi != null && " · " + h.rssi + " dBm"}{" "}
              {h.ageMs != null &&
                " · " + (h.ageMs / 1000).toFixed(1) + " s delay"}{" "}
              {h.u &&
                "Ultrasonic [" +
                  h.u.join(", ") +
                  "] cm · ToF [" +
                  h.v.join(", ") +
                  "] cm"}{" "}
              {h.actual != null && " · Ground truth " + h.actual + "%"}
            </p>
          </details>
        ))}
      </div>
    </Dialog>
  );
}
function Config({ s, send, close, reset }) {
  const [v, set] = useState(s.config);
  return (
    <Dialog title="Route settings" close={close}>
      <form
        className="control"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await send({ type: "config", config: v }, "Plan updated"))
            close();
        }}
      >
        {Object.entries({
          threshold: ["Collection threshold (%)", 1, 100, 1],
          capacity: ["Truck capacity (L)", 120, 10000, 1],
          speed: ["Average speed (km/h)", 1, 100, 0.1],
          mileage: ["Diesel mileage (km/L)", 0.5, 40, 0.1],
          stop: ["Service time per bin (min)", 0, 60, 0.5],
        }).map(([k, [name, min, max, step]]) => (
          <label key={k}>
            {name}
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={v[k]}
              required
              onChange={(e) =>
                set({ ...v, [k]: e.target.value === "" ? "" : +e.target.value })
              }
            />
          </label>
        ))}
        <p>
          Each bin holds 120 L. A flagged stop reserves its entire volume. A
          trip ends at the depot for unloading before the next trip.
        </p>
        <button className="primary">
          <Check />
          Apply settings
        </button>
        <button type="button" onClick={reset}>
          <RotateCcw />
          Reset demo data
        </button>
      </form>
    </Dialog>
  );
}
function SystemStatus({ close, rev }) {
  const [info, setInfo] = useState(null),
    [from, A] = useState(0),
    [to, B] = useState(1);
  useEffect(() => {
    let live = true;
    fetch("/api/system", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((x) => live && setInfo(x))
      .catch(() => live && setInfo(false));
    return () => {
      live = false;
    };
  }, [rev]);
  const name = (i) => (i ? label(i) + " · " + bins[i].name : "Depot");
  const opts = bins.map((b, i) => (
    <option value={i} key={i}>
      {name(i)}
    </option>
  ));
  const v = info?.versions;
  return (
    <Dialog title="System status" close={close}>
      <div className="info proof">
        {info === null ? (
          <p>Checking Flask and the database…</p>
        ) : !info ? (
          <p>Cannot reach the backend. Check the BinFlow terminal.</p>
        ) : (
          <>
            <h3>Running on this computer</h3>
            <dl>
              {[
                [
                  "Dashboard",
                  "React " + React.version + " · Leaflet " + L.version,
                ],
                ["Backend", "Python " + info.python + " · Flask " + v.Flask],
                ["Database", info.database + " " + info.dbversion],
                [
                  "Saved readings",
                  info.readingCount + " · Revision " + info.revision,
                ],
                [
                  "Hardware input",
                  info.input +
                    " · " +
                    (info.lan ? "LAN enabled" : "Local only"),
                ],
                ["Road network", "OpenStreetMap · OSMnx " + v.osmnx],
                [
                  "Graph",
                  info.nodes.toLocaleString() +
                    " nodes · " +
                    info.edges.toLocaleString() +
                    " directed edges",
                ],
                [
                  "Shortest paths",
                  "NetworkX " + v.networkx + " · " + info.paths,
                ],
                [
                  "Vehicle routing",
                  info.solver + " " + v.ortools + " · " + info.algorithm,
                ],
                ...(info.geometryCount == null
                  ? []
                  : [["Valid PostGIS lines", info.geometryCount]]),
              ].map(([k, x]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{x}</dd>
                </div>
              ))}
            </dl>
            <h3>Road distance between stops</h3>
            <div className="pair">
              <label>
                From
                <select value={from} onChange={(e) => A(+e.target.value)}>
                  {opts}
                </select>
              </label>
              <label>
                To
                <select value={to} onChange={(e) => B(+e.target.value)}>
                  {opts}
                </select>
              </label>
            </div>
            <p>
              <strong>{dist[from][to].toLocaleString()} m</strong> outbound ·{" "}
              <strong>{dist[to][from].toLocaleString()} m</strong> return
            </p>
            <button
              className="text"
              onClick={() =>
                csv("road-distances-metres", [
                  ["From / to (m)", ...bins.map((_, i) => name(i))],
                  ...dist.map((row, i) => [name(i), ...row]),
                ])
              }
            >
              Download all {info.pairs} directed distances (CSV)
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}
function App({ initial }) {
  const [s, set] = useState(initial);
  const [pendingThreshold, preview] = useState(null);
  const [page, nav] = useState(0),
    [mode, setMode] = useState("Optimized"),
    [filter, setFilter] = useState("All bins"),
    [modal, show] = useState(null),
    [msg, notice] = useState(""),
    [lab, setLab] = useState(initialLab),
    [trip, choose] = useState(-1),
    [ride, play] = useState(null),
    [online, ready] = useState(true);
  let c = s.config,
    rs = s.records,
    P = s.plan,
    smart = P.smart,
    old = metrics(P.fixed, c),
    stats = metrics(smart, c);
  const go = (i, f = "All bins") => {
    nav(i);
    show(null);
    setLab((prev) => ({ ...prev, auto: false }));
    setFilter(f);
    choose(-1);
    play(null);
    setMode("Optimized");
    window.scrollTo(0, 0);
  };
  const notify = (t) => {
    notice(t);
    clearTimeout(window.toast);
    window.toast = setTimeout(() => notice(""), 3000);
  };
  function update(x) {
    set((old) => (old.rev > x.rev ? old : x));
    choose(-1);
    play(null);
  }
  useEffect(() => {
    let busy = false;
    async function poll() {
      if (busy) return;
      busy = true;
      try {
        let r = await fetch("/api/state", { cache: "no-store" });
        if (!r.ok) throw Error();
        let x = await r.json();
        ready(true);
        set((old) => {
          if ((old.rev || 0) >= x.rev) return old;
          choose(-1);
          play(null);
          return x;
        });
      } catch {
        ready(false);
      } finally {
        busy = false;
      }
    }
    poll();
    let t = setInterval(poll, 3500);
    return () => clearInterval(t);
  }, []);
  const send = async (a, t) => {
    try {
      let x;
      let r = await fetch("/api/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(a),
      });
      if (!r.ok) throw Error();
      x = await r.json();
      ready(true);

      update(x);
      notify(t);
      return true;
    } catch {
      notify("Could not save. Check the server and input values.");
      return false;
    }
  };
  const simulate = () =>
    send({ type: "step" }, "Simulated bins updated · route recalculated");
  const stops = smart.flatMap((t) => [...t, 0]);
  useEffect(() => {
    if (!ride || ride.pause || ride.end) return;
    let timer = setTimeout(() => {
      let { index, p, done } = ride;
      p += 0.05;
      if (p >= 1) {
        done = [...done, stops[index]];
        index++;
        p = 0;
      }
      if (index === stops.length) play({ ...ride, p: 1, done, end: true });
      else play({ index, p, done });
    }, 90);
    return () => clearTimeout(timer);
  }, [ride]);
  function exportRoute() {
    csv("collection-plan", [
      [
        "Trip",
        "Stop",
        "Site",
        "Bin",
        "Fill %",
        "Demand L",
        "Leg km",
        "Latitude",
        "Longitude",
        "Reason",
      ],
      ...smart.flatMap((t, k) =>
        loop(t).map((i, j) => [
          k + 1,
          j,
          bins[i].name,
          i ? label(i) : "",
          rs[i]?.fill,
          i ? load(i, rs[i]) : 0,
          j ? dist[loop(t)[j - 1]][i] / 1000 : 0,
          ...bins[i].coord,
          i ? reasons(i, rs[i], c) : "Depot",
        ]),
      ),
    ]);
  }
  const start = () => {
    choose(-1);
    setMode("Optimized");
    play({ index: 0, p: 0, done: [] });
  };
  const close = () => show(null);
  return (
    <>
      <header>
        <div className="wrap row">
          <button className="logo" onClick={() => go(0)}>
            <img src="logo.svg" alt="" />
            BinFlow
          </button>
          <nav>
            {[LayoutDashboard, Trash2, Route, Cpu].map((I, i) => (
              <button
                className={page === i ? "active" : ""}
                key={i}
                onClick={() => go(i)}
              >
                <I />
                {pages[i]}
              </button>
            ))}
          </nav>
          <div className="actions">
            <button className="connection" onClick={() => show("system")}>
              <i style={online ? {} : { background: "#ce4a29" }} />
              {online ? "System status" : "Offline"}
            </button>
            <button
              className="icon"
              aria-label="Settings"
              onClick={() => show("config")}
            >
              <Settings />
            </button>
            <button
              className="avatar"
              aria-label="Project information"
              onClick={() => show("info")}
            >
              B11
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <DeviceStatus s={s} online={online} open={show} />
        {modal === "checks" && (
          <TestPanel Dialog={Dialog} close={close} csv={csv} />
        )}
        {page === 3 ? (
          <Lab
            {...{ s, send, notify, open: show, lab, setLab }}
            test={() => show("checks")}
          />
        ) : page === 1 ? (
          <Table {...{ s, open: show, filter, setFilter, simulate }} />
        ) : (
          <>
            <div className="heading">
              <div>
                <h1>{page ? "Route planner" : "Collection overview"}</h1>
                <p>
                  <MapPin /> Yelahanka, Bengaluru <span className="dot" />{" "}
                  {page ? "Capacity-based routing" : "Smart waste collection"}
                </p>
              </div>
              <div className="actions">
                <button onClick={() => show("config")}>
                  <SlidersHorizontal />
                  Route settings
                </button>
                <button
                  className="primary"
                  onClick={page ? exportRoute : simulate}
                >
                  {page ? <Download /> : <RefreshCw />}
                  {page ? "Export route" : "Simulate readings"}
                </button>
              </div>
            </div>
            {!page ? (
              <Stats {...{ s, smart, old, stats, go }} />
            ) : (
              <section className="card slider">
                <div>
                  <b>
                    Fill threshold{" "}
                    <span className="blue">
                      {pendingThreshold ?? c.threshold}%
                    </span>
                  </b>
                  <p>Critical sites always included</p>
                </div>
                <input
                  aria-label="Fill threshold"
                  type="range"
                  min="1"
                  max="100"
                  value={pendingThreshold ?? c.threshold}
                  onChange={(e) => {
                    let x = +e.target.value;
                    preview(x);
                    clearTimeout(window.debounce);
                    window.debounce = setTimeout(async () => {
                      await send(
                        { type: "config", config: { ...c, threshold: x } },
                        "Threshold applied",
                      );
                      preview((prev) => (prev === x ? null : prev));
                    }, 300);
                  }}
                />
                <div>
                  <b>
                    {smart.flat().length} stops · {smart.length} trip
                    {smart.length !== 1 ? "s" : ""}
                  </b>
                  <p>{c.capacity} L truck capacity</p>
                </div>
                <button onClick={() => show("config")}>
                  <Truck />
                  Edit vehicle
                </button>
              </section>
            )}
            <div className="dashboard">
              <MapView
                {...{ s, plan: P, mode, setMode, trip, ride, open: show }}
              />
              <section className="card itinerary">
                <div className="cardHead row">
                  <h2>Optimized route</h2>
                  {!page ? (
                    <button className="text" onClick={() => go(2)}>
                      View plan
                      <ChevronRight />
                    </button>
                  ) : (
                    <button
                      className="icon"
                      onClick={exportRoute}
                      aria-label="Export trip"
                    >
                      <Download />
                    </button>
                  )}
                </div>
                <div className="summary">
                  {[
                    [Navigation, fmt(stats[0]) + " km"],
                    [Clock3, fmt(stats[1], 1) + " min"],
                    [
                      Truck,
                      smart.length + " trip" + (smart.length > 1 ? "s" : ""),
                    ],
                  ].map(([I, v]) => (
                    <span key={v}>
                      <I />
                      {v}
                    </span>
                  ))}
                </div>
                <div className="stops">
                  {smart.map((t, k) => (
                    <div key={k}>
                      {(page || smart.length > 1) && (
                        <button
                          className={"trip " + (trip === k ? "tint" : "")}
                          disabled={!!ride}
                          onClick={() => {
                            choose(trip === k ? -1 : k);
                            setMode("Optimized");
                          }}
                        >
                          Trip {k + 1} · {volume(t, rs)} / {c.capacity} L ·{" "}
                          {fmt(km(t))} km
                        </button>
                      )}
                      {loop(t).map((i, j) => (
                        <button
                          className={
                            "stop " + (ride?.done.includes(i) ? "done" : "")
                          }
                          disabled={!i}
                          key={j}
                          onClick={() => show(i)}
                        >
                          <span>
                            {i ? (
                              ride?.done.includes(i) ? (
                                <Check />
                              ) : trip < 0 ? (
                                smart.flat().indexOf(i) + 1
                              ) : (
                                j
                              )
                            ) : (
                              <Warehouse />
                            )}
                          </span>
                          <b>
                            {i
                              ? bins[i].name
                              : j
                                ? "Return to depot"
                                : "Municipal depot"}
                            {critical(i) && <em title="Critical site">★</em>}
                          </b>
                          {i ? (
                            <strong className={kind(rs[i], c)}>
                              {rs[i].issue ? "Check" : rs[i].fill + "%"}
                            </strong>
                          ) : (
                            <small>{j ? "End" : "Start"}</small>
                          )}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="routeFoot">
                  {!ride ? (
                    <button className="primary" onClick={start}>
                      <Play />
                      Simulate trip
                    </button>
                  ) : (
                    <>
                      <div className="row">
                        <b>
                          {ride.end
                            ? "Trip complete"
                            : "En route · " + bins[stops[ride.index]].name}
                        </b>
                        <small>
                          {ride.done.filter(Boolean).length} /{" "}
                          {smart.flat().length}
                        </small>
                      </div>
                      <div className="actions">
                        {!ride.end && (
                          <button
                            onClick={() =>
                              play({ ...ride, pause: !ride.pause })
                            }
                          >
                            {ride.pause ? <Play /> : <Pause />}
                            {ride.pause ? "Resume" : "Pause"}
                          </button>
                        )}
                        <button onClick={() => play(null)}>
                          {ride.end ? "Finish preview" : "Stop"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </section>
            </div>
            <Comparison {...{ old, stats }} />
            <Savings {...{ s, smart, old, stats }} />
          </>
        )}
        <footer className="row">
          <button className="text" onClick={() => show("system")}>
            System status
          </button>
          <button className="text" onClick={() => show("info")}>
            <CircleHelp />
            About this prototype
          </button>
        </footer>
      </main>
      {typeof modal === "number" && (
        <Inspect
          i={modal}
          {...{ s, send, close }}
          lab={(id) => {
            setLab((session) => selectBin(session, id));
            go(3);
          }}
        />
      )}
      {modal === "config" && (
        <Config {...{ s, send, close }} reset={() => show("reset")} />
      )}
      {modal === "reset" && (
        <Dialog title="Reset demo data?" close={close}>
          <p>
            This will erase saved readings, including ESP32 data, route history
            and packet records in the active database. The simulator queue and
            settings will also reset. Export any readings you need first.
          </p>
          <div className="actions last">
            <button onClick={close}>Cancel</button>
            <button
              className="primary"
              onClick={async () => {
                if (await send({ type: "reset" }, "Demo restored")) {
                  setLab(initialLab);
                  go(0);
                }
              }}
            >
              Reset demo
            </button>
          </div>
        </Dialog>
      )}
      {modal === "system" && <SystemStatus rev={s.rev} close={close} />}
      {modal === "info" && (
        <Dialog title="About BinFlow" close={close}>
          <div className="info">
            <h3>Smart waste collection in Yelahanka</h3>
            <p>Environmental Science · BCSP508 · BMSIT&M · B11</p>
            <p>
              Pranati Allurkar, Piyush Kumar, Abhinav Saraswat and Alija Gupta ·
              Guide Dr. Mohan B A
            </p>
            <h3>Flask &amp; device input</h3>
            <p>
              B01 accepts ESP32 packets. This page checks the local server every
              3.5 seconds. Initial bin sites and readings are simulated.
              “Simulate readings” adds waste to normal simulated sites. B01 is
              reserved for the lab or ESP32.
            </p>
            <p>
              Hardware lab sends five samples per sensor. Inspect large jumps,
              readings near the lid, sensor faults or differences above 15
              points. A worker check replaces the current estimate. Weight is
              supporting evidence only.
            </p>
            <p>
              Blue numbers indicate the visiting order. ★ marks critical sites.
              Trip playback previews travel without emptying bins. Record
              collection in each bin’s details.
            </p>
            <h3>Road data & planning</h3>
            <p>
              Routes use Dijkstra distances from a local OSMnx road graph and{" "}
              Google OR-Tools. The fixed plan visits all bins in ID order. The
              map covers a limited area and excludes live traffic and turn
              restrictions. For demonstration only.
            </p>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              © OpenStreetMap contributors · ODbL
            </a>
          </div>
        </Dialog>
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  );
}
const root = createRoot(document.getElementById("root"));
async function boot() {
  root.render(
    <div className="startup">
      <h2>BinFlow</h2>
      <p>Loading roads and the latest collection plan…</p>
    </div>,
  );
  try {
    const [graph, state] = await Promise.all(
      ["network", "state"].map(async (endpoint) => {
        const res = await fetch("/api/" + endpoint, { cache: "no-store" });
        if (!res.ok) throw Error();
        return res.json();
      }),
    );
    installNetwork(graph);
    if (!state.plan?.smart || !state.plan?.fixed) throw Error();
    root.render(<App initial={state} />);
  } catch {
    root.render(
      <div className="startup">
        <h2>Start the BinFlow server</h2>
        <p>
          Run Start_BinFlow.bat in the extracted folder and open{" "}
          <a href="http://127.0.0.1:5050/">the local dashboard</a>. Check the
          terminal for setup errors.
        </p>
        <button className="text" onClick={boot}>
          Retry connection
        </button>
      </div>,
    );
  }
}
boot();
