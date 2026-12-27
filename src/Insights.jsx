import React, { useState } from "react";
import {
  CheckCircle2,
  TriangleAlert,
  ClipboardCheck,
  Download,
  Radio,
  ArrowDownToLine,
} from "lucide-react";
import { checks } from "./diagnostics";
import { fixed, metrics, bins, eligible, load, label, times } from "./logic";
export function TestPanel({ Dialog, close, csv }) {
  const [rows, update] = useState(checks);
  const n = rows.filter((r) => r.ok).length;
  return (
    <Dialog title="Sensor self-test" close={close}>
      <div
        className={"notice " + (n < rows.length ? "warn" : "")}
        aria-live="polite"
      >
        <b>
          {n} of {rows.length} checks passed
        </b>
        <p>
          These simulated cases use the reference 70% threshold. Your bins and
          saved readings stay unchanged.
        </p>
      </div>
      <div className="testlist">
        {rows.map((r, i) => (
          <details key={r.name}>
            <summary>
              <span>
                {r.ok ? (
                  <CheckCircle2 color="#089568" />
                ) : (
                  <TriangleAlert color="#b45309" />
                )}
                {r.name}
              </span>
              <small>{r.actual}</small>
            </summary>
            <p>{r.hint}</p>
            <p>
              Expected <b>{r.expected}</b> ·{" "}
              {r.scheduled ? "Scheduled" : "Skipped"}
            </p>
          </details>
        ))}
      </div>
      <div className="actions last">
        <button onClick={() => update(checks())}>Run again</button>
        <button
          className="primary grow"
          onClick={() =>
            csv("sensor-self-test", [
              [
                "Scenario",
                "Expected",
                "Observed",
                "Scheduled",
                "Result",
                "Explanation",
              ],
              ...rows.map((r) => [
                r.name,
                r.expected,
                r.actual,
                r.scheduled,
                r.ok ? "Pass" : "Fail",
                r.hint,
              ]),
            ])
          }
        >
          <Download />
          Export results
        </button>
      </div>
    </Dialog>
  );
}

export function HistoryPlot({ history, threshold }) {
  const recent = history.slice(0, 12).reverse();
  if (recent.length === 0) return null;
  const y = (v) => 92 - 0.78 * v;
  return (
    <section className="trend">
      <div className="row">
        <h3>Fill history</h3>
        <small>Last {recent.length} readings</small>
      </div>
      <svg
        viewBox="0 0 400 118"
        role="img"
        aria-label="Recent fill levels with collection threshold"
      >
        <line x1="0" x2="399" y1="92" y2="92" stroke="#dbe3ed" />
        {recent.map((r, i) => {
          const x = ((i + 0.5) * 400) / recent.length;
          return (
            <g key={i}>
              <title>
                {times(r.t)} · {r.source} · {r.issue || "Trusted"} ·{" "}
                {r.fill == null ? "No reading" : r.fill + "%"}
              </title>
              <rect
                rx="4"
                x={x - 10}
                width="20"
                y={r.fill ? y(r.fill) : 89}
                height={Math.max(3, (r.fill || 0) * 0.78)}
                fill={
                  r.issue
                    ? "#f6a523"
                    : r.fill >= threshold
                      ? "#3069e9"
                      : "#14a57c"
                }
              />
              <text
                x={x}
                y="109"
                textAnchor="middle"
                fontSize="11"
                fill="#384a67"
              >
                {r.fill != null ? r.fill + "%" : "—"}
              </text>
            </g>
          );
        })}
        <line
          x1="0"
          x2="400"
          y1={y(threshold)}
          y2={y(threshold)}
          stroke="#16386c"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
      </svg>
      <small>
        Oldest first · Dashed line at {threshold}% · Amber needs review
      </small>
    </section>
  );
}

export function Savings({ s, smart, old, stats }) {
  const ids = smart.flat().sort((a, b) => a - b);
  const same = metrics(fixed(ids, s.records, s.config.capacity), s.config)[0];
  const rows = [
    ["All bins in ID order", old[0], "#8d9fba"],
    ["Selected bins in ID order", same, "#6699ec"],
    ["Optimized collection", stats[0], "#0d9e79"],
  ];
  return (
    <section className="card pad breakdown">
      <div className="row">
        <h2>Where the distance changes</h2>
        <small>
          {ids.length} of {bins.length - 1} bins scheduled
        </small>
      </div>
      <p>
        Compare the same stops before and after optimizing their order and trip
        assignments.
      </p>
      {rows.map(([name, km, color]) => (
        <div key={name} className="impact">
          <span>{name}</span>
          <div>
            <i
              style={{
                width: (100 * km) / Math.max(...rows.map((x) => x[1]), 1) + "%",
                background: color,
              }}
            />
          </div>
          <b>{km.toFixed(2)} km</b>
        </div>
      ))}
      <div className="row outcome">
        {[
          ["Stop selection", old[0] - same],
          ["Route optimization", same - stats[0]],
        ].map(([name, x]) => (
          <div key={name}>
            {name}
            <b>
              {Math.abs(x).toFixed(2)} km {x < 0 ? "added" : "saved"}
            </b>
          </div>
        ))}
      </div>
    </section>
  );
}

export function DeviceStatus({ s, online, open }) {
  const device = s.history.find((r) => r.source === "ESP32");
  const latest = s.records[1];

  return (
    <div
      className={
        "instrument " + (!online || latest.issue || !device ? "waiting" : "")
      }
    >
      <Radio size={20} />
      <div>
        <b>
          {!online
            ? "Flask connection unavailable"
            : latest.source === "API test"
              ? "B01 · Simulated API packet"
              : !device
                ? "Waiting for the first ESP32 packet"
                : latest.source !== "ESP32"
                  ? "B01 · " + latest.source + " reading"
                  : latest.issue || "ESP32 connected · B01"}
        </b>
        <p>
          {!online
            ? "Showing the last available data. Reconnect before using the plan."
            : device
              ? "Last ESP32 arrival " +
                times(device.t) +
                " · Wi-Fi " +
                (device.rssi != null ? device.rssi + " dBm" : "unreported") +
                " · " +
                (device.pending ?? 0) +
                " waiting at send time · " +
                Math.round((device.ageMs || 0) / 1000) +
                " s sample delay"
              : "B01 is using demo data. Connect the device through Start_ESP32.bat."}
        </p>
      </div>
      <button onClick={() => open(1)}>Inspect B01</button>
    </div>
  );
}
