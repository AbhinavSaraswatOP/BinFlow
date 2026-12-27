import React, { useState, useEffect } from "react";
import {
  ClipboardCheck,
  Cpu,
  Wifi,
  WifiOff,
  Power,
  Send,
  Scale,
  ChevronDown,
  Activity,
  RotateCcw,
  Play,
  Pause,
} from "lucide-react";
import { read, uniform, status, times, label, bins } from "./logic";
const examples = {
  "Half full": [50, "Clear", 7],
  Empty: [0, "Clear", 0],
  Cardboard: [83, "Clear", 1.2],
  "Wet waste": [74, "Clear", 24],
  Stick: [35, "Stick in ultrasonic path", 3],
  "Blocked lid": [35, "Both blocked", 4],
  "Sensor fault": [55, "ToF disconnected", 6],
  "Open lid": [83, "Lid open", 1.2],
  "Delayed packet": [83, "90 s delay", 1.2],
};
import { faults, selectBin, savedControls } from "./labState";
function Bin({ p, level, fault, on, unknown }) {
  let y = 332 - (220 * level) / 100,
    us = faults.indexOf(fault),
    block = us === 1 || us === 2;
  let l = block ? 121 : y,
    r = us === 2 ? 121 : y;
  return (
    <svg
      className="cutaway"
      viewBox="0 0 560 405"
      role="img"
      aria-label="Animated cutaway of an ESP32 bin with two distance sensors and a load cell"
    >
      <defs>
        <clipPath id="shell">
          <path d="M166 112h228l-20 220H186Z" />
        </clipPath>
        <linearGradient id="body">
          <stop stopColor="#aed4df" />
          <stop offset=".22" stopColor="#e9f6f9" />
          <stop offset=".85" stopColor="#deedf2" />
          <stop offset="1" stopColor="#8fb7c7" />
        </linearGradient>
        <linearGradient id="waste" x2=".1" y2="1">
          <stop stopColor="#7cd5ac" />
          <stop offset="1" stopColor="#188970" />
        </linearGradient>
      </defs>
      <ellipse cx="282" cy="370" rx="149" ry="12" fill="#d7e3ec" />
      <path
        d="M155 100h250l-21 243H176Z"
        fill="url(#body)"
        stroke="#38617a"
        strokeWidth="3"
      />
      <g clipPath="url(#shell)">
        <rect x="155" y="102" width="250" height="240" fill="#f8fbfc" />
        {!unknown && level > 0 && (
          <g>
            <path
              d={"M157 " + y + " q20 -6 40 0t40 0 40 0 40 0 40 0 50 0V348H157Z"}
              fill="url(#waste)"
            />
            {Array.from({ length: 50 }, (_, i) => (
              <rect
                key={i}
                x={178 + ((i * 43) % 200)}
                y={y + 9 + ((i * 17) % 211)}
                rx={i % 5}
                width={8 + (i % 13)}
                height={5 + (i % 7)}
                fill={["#1d766a", "#ebffcd", "#facb80", "#1b5a70"][i % 4]}
                opacity=".47"
                transform={
                  "rotate(" +
                  (((i * 29) % 100) - 50) +
                  " " +
                  (178 + ((i * 43) % 200)) +
                  " " +
                  (y + 9 + ((i * 17) % 211)) +
                  ")"
                }
              />
            ))}
          </g>
        )}
        {block && (
          <rect
            x="221"
            y="121"
            width={us === 2 ? 125 : 10}
            height={us === 2 ? 10 : 212}
            rx="3"
            fill="#9c633f"
          />
        )}
        {on && p.u.length > 0 && (
          <g>
            <path
              d={
                "M227 111L" +
                (227 - (l - 111) * 0.16) +
                " " +
                l +
                "H" +
                (227 + (l - 111) * 0.16) +
                "Z"
              }
              fill="#297df9"
              fillOpacity=".17"
            />
            <path
              d={"M227 110V" + l}
              stroke="#3075f6"
              strokeWidth="3"
              className="pulse"
            />
          </g>
        )}
        {on && p.v.length > 0 && (
          <path
            d={"M335 110V" + r}
            stroke="#ea605b"
            strokeWidth="3"
            className="pulse"
          />
        )}
        <text
          x="280"
          y={!unknown && level > 26 ? y + (332 - y) / 2 + 10 : 245}
          fontSize="29"
          fill={!unknown && level > 26 ? "white" : "#274764"}
          textAnchor="middle"
          fontWeight="750"
        >
          {unknown ? "—" : level + "%"}
        </text>
      </g>
      <g
        transform={p.lidOpen ? "rotate(-15 142 97) translate(0 21)" : undefined}
      >
        <path
          d="M142 86h274v16H142ZM160 86l16-16h209l14 16"
          fill="#254963"
          stroke="#18334c"
          strokeWidth="3"
        />
        <rect x="194" y="91" width="65" height="15" rx="3" fill="#2563be" />
        {[210, 242].map((x) => (
          <circle
            key={x}
            cx={x}
            cy="106"
            r="10"
            fill="#bdcbd9"
            stroke="#254463"
            strokeWidth="3"
          />
        ))}
        <rect x="317" y="92" width="36" height="18" rx="4" fill="#395178" />
        <circle
          cx="335"
          cy="105"
          r="5"
          fill={on && p.v.length ? "#ff8373" : "#8396a3"}
        />
        <path
          d="M228 91V61H274M338 92V60H300"
          fill="none"
          stroke="#1c9e88"
          strokeWidth="3"
        />
        <rect x="238" y="21" width="85" height="48" rx="5" fill="#193043" />
        <rect x="253" y="28" width="39" height="34" rx="3" fill="#d1d9de" />
        <circle cx="307" cy="35" r="4" fill={on ? "#4befa4" : "#838d98"} />
        {[25, 64].map((y) => (
          <path
            key={y}
            d={"M242 " + y + "h78"}
            stroke="#efa536"
            strokeDasharray="3 5"
            strokeWidth="3"
          />
        ))}
      </g>
      {p.lidOpen && (
        <text
          x="280"
          y="162"
          textAnchor="middle"
          fontWeight="700"
          fontSize="17"
          fill="#92400e"
        >
          Lid open
        </text>
      )}
      <rect x="162" y="345" width="236" height="10" rx="4" fill="#415d73" />
      <rect x="226" y="355" width="108" height="12" fill="#95aeb7" />
      <rect x="175" y="367" width="210" height="8" rx="3" fill="#18334c" />
      {[
        [17, 157, "HC-SR04", "Ultrasonic", 202, 109],
        [543, 156, "VL53L0X", "Infrared ToF", 348, 106],
        [19, 47, "ESP32", "Controller", 237, 43],
        [540, 342, "HX711", "Load cell", 333, 360],
      ].map(([x, y, t, m, a, b]) => (
        <g key={t} textAnchor={x < 200 ? "start" : "end"}>
          <path
            d={
              "M" +
              (x < 200 ? x + 98 : x - 98) +
              " " +
              (y - 6) +
              "H" +
              (x < 200 ? a - 35 : a + 35) +
              "L" +
              a +
              " " +
              b
            }
            stroke="#8297b2"
            fill="none"
            strokeWidth="1.4"
          />
          <text x={x} y={y} fontWeight="700" fontSize="16" fill="#19334d">
            {t}
          </text>
          <text x={x} y={y + 19} fontSize="14" fill="#5f748d">
            {m}
          </text>
        </g>
      ))}
    </svg>
  );
}
function Results({ s, lab }) {
  const all = s.history.filter((r) => r.source === "Lab" && r.actual != null),
    valid = all.filter((r) => r.fill != null && !r.archived);
  const hi = all.filter((r) => r.actual >= s.config.threshold),
    lo = all.filter((r) => r.actual < s.config.threshold);
  const rate = (n, d) => (d ? ((100 * n) / d).toFixed(1) + "%" : "—");
  const isFull = (r) => status(r, s.config) === "Full";
  const entries = [
    [
      "Packets delivered",
      lab.delivered + " / " + lab.sent,
      rate(lab.delivered, lab.sent) + " this session",
    ],
    [
      "Mean absolute error",
      valid.length
        ? (
            valid.reduce((t, r) => t + Math.abs(r.fill - r.actual), 0) /
            valid.length
          ).toFixed(1) + " pp"
        : "—",
      valid.length + " valid estimates",
    ],
    [
      "Sensor agreement",
      rate(
        valid.filter((r) => Math.abs(r.us - r.tof) <= 15).length,
        valid.length,
      ),
      "Within 15 points",
    ],
    [
      "False full rate",
      rate(lo.filter(isFull).length, lo.length),
      lo.length + " below threshold",
    ],
    [
      "Missed full rate",
      rate(hi.filter((r) => !isFull(r)).length, hi.length),
      hi.length + " at or above threshold",
    ],
  ];
  return (
    <section className="card pad">
      <h2>Lab test results</h2>
      <p>
        Send test cases to compare the estimate with the actual waste level.
        Rates use the current {s.config.threshold}% threshold.
      </p>
      <div className="sensors results">
        {entries.map(([name, val, desc]) => (
          <div key={name}>
            <small>{name}</small>
            <strong>{val}</strong>
            <small>{desc}</small>
          </div>
        ))}
      </div>
      <p>
        {all.length} simulated readings in history · Error is in percentage
        points (pp). Missed full counts include flagged bins awaiting a worker
        check. Dashes indicate insufficient data.
      </p>
    </section>
  );
}
export default function Lab({ s, send, notify, open, lab, setLab, test }) {
  const { id, wifi, on, queue, auto } = lab;
  const prev = s.records[id];
  const draft =
    lab.draft?.id === id && lab.draft.time === prev.t ? lab.draft : null;
  const controls = draft?.values ?? savedControls(prev);
  const { level, fault, weight, scale, h, a, b, manual, du, dv } = controls;
  const unknown = !draft && prev.actual == null && prev.fill == null;
  const patch = (update) => setLab((old) => ({ ...old, ...update }));
  function edit(changes) {
    setLab((old) => {
      if (old.id !== id) return old;
      const current = old.draft?.time === prev.t ? old.draft.values : controls;
      return {
        ...old,
        draft: { id, time: prev.t, values: { ...current, ...changes } },
      };
    });
  }
  let k = faults.indexOf(fault),
    u = manual ? du : k === 1 || k === 2 ? 4 : a - (h * level) / 100,
    v = manual ? dv : k === 2 ? 4 : b - (h * level) / 100;
  let p = {
    id,
    t: Date.now(),
    u: k === 4 || k === 5 || k === 6 ? [] : uniform(u),
    lidOpen: k === 6,
    ageMs: k === 7 ? 90000 : 0,
    v: k === 3 || k === 5 || k === 6 ? [] : uniform(v),
    weight: scale ? weight : null,
    h,
    a,
    b,
    source: "Lab",
    ...(unknown ? {} : { actual: level }),
  };
  const simulated = read(p, prev.trusted);
  const r = draft ? simulated : { ...simulated, ...prev };
  function drained() {
    return queue.map((q) => ({
      ...q,
      ageMs: Math.max(0, Date.now() - q.t) + (q.ageMs || 0),
    }));
  }
  async function transmit() {
    if (!on) return;
    p.t = Date.now();
    if (!wifi) {
      if (queue.length >= 60) {
        patch({ auto: false });
        notify("Queue full · reconnect Wi-Fi first");
        return;
      }
      patch({ sent: lab.sent + 1, queue: [...queue, p] });
      notify("Offline · packet buffered on ESP32");
      return;
    }
    if (
      await send(
        { type: "sample", packets: [...drained(), p] },
        "Reading saved · route recalculated",
      )
    )
      patch({
        queue: [],
        sent: lab.sent + 1,
        delivered: lab.delivered + queue.length + 1,
      });
  }
  async function connect() {
    if (!wifi && queue.length) {
      if (
        await send(
          { type: "sample", packets: drained() },
          queue.length + " queued readings delivered",
        )
      )
        patch({
          queue: [],
          wifi: true,
          delivered: lab.delivered + queue.length,
        });
    } else patch({ wifi: !wifi });
  }
  useEffect(() => {
    if (auto && on) {
      let t = setTimeout(transmit, 4500);
      return () => clearTimeout(t);
    }
  }, [lab, s]);
  function field(key, title, min, max) {
    return (
      <label>
        {title}
        <input
          type="number"
          min={min}
          max={max}
          key={id + "-" + prev.t + "-" + key + "-" + controls[key]}
          defaultValue={controls[key]}
          onBlur={(e) => {
            let val = Math.max(min, Math.min(max, +e.target.value));
            e.target.value = val;
            if (val !== controls[key]) edit({ [key]: val });
          }}
        />
      </label>
    );
  }
  return (
    <>
      <div className="heading">
        <div>
          <h1>Hardware lab</h1>
          <p>
            Simulate the smart dustbin and send readings to the collection map.
          </p>
        </div>
        <div className="actions labActions">
          <button
            className="primary"
            onClick={() => {
              patch({ auto: false });
              test();
            }}
          >
            <ClipboardCheck />
            Run self-test
          </button>
          <select
            aria-label="Select simulated bin"
            value={id}
            onChange={(e) => {
              const next = Number(e.target.value);
              setLab((session) => selectBin(session, next));
            }}
          >
            {bins.slice(1).map((b) => (
              <option value={b.id} key={b.id}>
                {label(b.id)} · {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="labgrid">
        <section className="card">
          <div className="cardHead row">
            <h2>Smart dustbin · {label(id)}</h2>
            <div className="actions">
              <button
                className={on ? "tint" : "soft"}
                onClick={() => patch({ on: !on, auto: false })}
              >
                <Power />
                {on ? "On" : "Off"}
              </button>
              <button disabled={!on} onClick={connect}>
                {wifi ? <Wifi /> : <WifiOff />}
                {wifi ? "Wi-Fi on" : "Offline · " + queue.length}
              </button>
            </div>
          </div>
          <div className="graph">
            <Bin {...{ p, level, fault, on, unknown }} />
          </div>
          <div className="sensors">
            {[
              ["Ultrasonic", p.u.length ? u.toFixed(1) + " cm" : "Fault", r.us],
              [
                "Infrared ToF",
                p.v.length ? v.toFixed(1) + " cm" : "Fault",
                r.tof,
              ],
              ["Load cell", scale ? weight + " kg" : "Off", null],
            ].map(([t, x, y]) => (
              <div key={t}>
                <small>{t}</small>
                <strong>
                  {!on ? "—" : p.lidOpen && t !== "Load cell" ? "Paused" : x}
                </strong>
                <small>
                  {on && y != null
                    ? y + "% fill"
                    : t === "Load cell"
                      ? "Optional"
                      : "No data"}
                </small>
              </div>
            ))}
          </div>
          <div className="pad">
            <div className={"notice " + (r.issue ? "warn" : "")}>
              <b>
                {on
                  ? status(r, s.config) +
                    " · " +
                    (r.fill == null ? "No estimate" : r.fill + "% estimated")
                  : "Controller off"}
              </b>
              <p>
                {on
                  ? r.why || "Both sensor estimates agree within tolerance."
                  : "Power on to resume sampling."}
              </p>
            </div>
            <div className="row last">
              <span>
                Saved · {prev.fill == null ? "No estimate" : prev.fill + "%"} ·{" "}
                {times(prev.t)}
              </span>
              <button className="text" onClick={() => open(id)}>
                Inspect bin
              </button>
            </div>
          </div>
        </section>
        <section className="card pad control">
          <h2>Simulation controls</h2>
          <div className="lab-summary" aria-live="polite">
            <b>
              {label(id)} · {bins[id].name}
            </b>
            <p>
              {draft ? "Unsent preview · " : ""}
              {prev.fill == null
                ? "No saved estimate"
                : "Saved fill " + prev.fill + "%"}
              {prev.issue ? " · " + prev.issue : ""}
            </p>
            {draft && (
              <button
                className="text"
                onClick={() => patch({ draft: null, auto: false })}
              >
                Restore saved reading
              </button>
            )}
          </div>
          <div className="cases">
            {Object.entries(examples).map(([key, [l, f, w]]) => (
              <button
                key={key}
                className={
                  (draft || prev.source === "Lab") &&
                  l === level &&
                  f === fault &&
                  !manual
                    ? "tint"
                    : ""
                }
                onClick={() =>
                  edit({
                    level: l,
                    fault: f,
                    weight: w,
                    manual: false,
                    scale:
                      draft?.values.scale ??
                      (prev.weight != null || prev.source === "Simulation"),
                  })
                }
              >
                {key}
              </button>
            ))}
          </div>
          <div className="row">
            <b>
              {unknown
                ? "Test reference only"
                : prev.actual == null && !draft
                  ? "Simulated waste level"
                  : "Actual waste level"}
            </b>
            <strong className="blue">{level}%</strong>
          </div>
          <input
            type="range"
            aria-label="Waste level"
            min="0"
            max="100"
            step="1"
            value={level}
            onChange={(e) => edit({ level: +e.target.value, manual: false })}
          />
          <label>
            Sensor condition
            <select
              value={fault}
              onChange={(e) => edit({ fault: e.target.value, manual: false })}
            >
              {faults.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={scale}
              onChange={() => edit({ scale: !scale })}
            />{" "}
            Enable load cell & HX711 <b>{scale ? weight + " kg" : ""}</b>
          </label>
          {scale && (
            <input
              type="range"
              aria-label="Weight"
              min="0"
              max={Math.max(50, weight)}
              step=".1"
              value={weight}
              onChange={(e) => edit({ weight: +e.target.value })}
            />
          )}
          <details>
            <summary>Calibration & distance override</summary>
            <div className="fields">
              {field("h", "Height (cm)", 10, 200)}
              {field("a", "Empty US (cm)", 10, 250)}
              {field("b", "Empty ToF (cm)", 10, 250)}
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={manual}
                onChange={() => edit({ manual: !manual })}
              />{" "}
              Override distances
            </label>
            {manual && (
              <div className="fields">
                {field("du", "HC-SR04 (cm)", 0, 400)}
                {field("dv", "VL53L0X (cm)", 0, 400)}
              </div>
            )}
            <p>
              Fill = 100 × (empty distance − median distance) / height. Leave at
              least 2 cm of clearance.
            </p>
          </details>
          <details>
            <summary>ESP32 packet & sample values</summary>
            <pre>
              {JSON.stringify(
                { ...p, estimate: r.fill, status: status(r, s.config) },
                null,
                2,
              )}
            </pre>
          </details>
          <div className="actions">
            <button disabled={!on} onClick={() => patch({ auto: !auto })}>
              {auto ? <Pause /> : <Play />}
              {auto ? "Stop auto" : "Auto send"}
            </button>
            <button className="primary grow" onClick={transmit} disabled={!on}>
              <Send />
              {wifi ? "Send reading" : "Queue reading"}
            </button>
          </div>
          <p>
            {queue.length} queued ·{" "}
            {auto
              ? "Sending every 4.5 seconds while this tab is open."
              : "Reconnect Wi-Fi to resend up to 60 stored packets."}
          </p>
        </section>
      </div>
      <Results s={s} lab={lab} />
    </>
  );
}
