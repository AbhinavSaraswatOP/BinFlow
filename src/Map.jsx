import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import {
  Plus,
  Minus,
  LocateFixed,
  Maximize2,
  Minimize2,
  Map as MapIcon,
} from "lucide-react";
import { bins, paths, bounds, loop, critical, status, label } from "./logic";
const points = () => bins.map((b) => b.coord);
function fit(m) {
  let box = L.latLngBounds(m.linePoints || points());
  m.invalidateSize({ animate: false });
  m.fitBounds(box, {
    paddingTopLeft: [24, 25],
    paddingBottomRight: [44, 25],
    animate: false,
  });
}
export function CityMap({ s, plan, open, trip = -1, mode, setMode, ride }) {
  const ref = useRef(),
    map = useRef(),
    [wide, setWide] = useState(false);
  useEffect(() => {
    let m = (map.current = L.map(ref.current, {
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0.05,
      maxZoom: 18,
      minZoom: 12,
      scrollWheelZoom: false,
      maxBounds: L.latLngBounds(bounds).pad(0.18),
    }));
    L.imageOverlay("map.svg", bounds, { interactive: false }).addTo(m);
    fit(m);
    let observer = new ResizeObserver(() => fit(m));
    observer.observe(ref.current);
    function esc(e) {
      if (e.key === "Escape") setWide(false);
    }
    window.addEventListener("keydown", esc);
    return () => {
      observer.disconnect();
      m.remove();
      window.removeEventListener("keydown", esc);
    };
  }, []);
  useEffect(() => {
    let m = map.current,
      layer = L.layerGroup().addTo(m),
      all = [...points()];
    function draw(trips, fixed) {
      trips.forEach((t, k) => {
        if (!fixed && trip >= 0 && k !== trip) return;
        let line = loop(t)
          .slice(1)
          .flatMap((id, i) => paths[i ? t[i - 1] : 0][id]);
        all.push(...line);
        L.polyline(line, {
          color: "white",
          weight: 8,
          opacity: 0.91,
          interactive: false,
        }).addTo(layer);
        L.polyline(line, {
          color: fixed ? "#913fe2" : ["#2365ec", "#1179a3", "#4544c5"][k % 3],
          weight: fixed ? 4 : 4.8,
          dashArray: fixed ? "7 7" : null,
          interactive: false,
        }).addTo(layer);
      });
    }
    if (mode !== "Optimized") draw(plan.fixed, true);
    if (mode !== "Fixed") draw(plan.smart, false);
    if (m.currentMode !== mode || m.currentPlan !== plan || m.trip !== trip) {
      m.linePoints = all;
      m.currentMode = mode;
      m.currentPlan = plan;
      m.trip = trip;
      fit(m);
    }
    let list =
      mode === "Fixed"
        ? plan.fixed.flat()
        : trip < 0
          ? plan.smart.flat()
          : plan.smart[trip] || [];
    for (let b of bins) {
      let i = b.id,
        r = s.records[i],
        n = list.indexOf(i) + 1,
        alert = r?.issue,
        done = ride?.done?.includes(i);
      let col = !i
        ? "#192c4b"
        : done
          ? "#05777a"
          : alert
            ? "#ef9214"
            : n
              ? "#2463ec"
              : "#16a777";
      let icon = L.divIcon({
        className: "pinBox",
        iconSize: [30, 30],
        html:
          '<div style="background:' +
          col +
          '" class="pin ' +
          (!i ? "depot" : n ? "" : "smallpin") +
          '">' +
          (!i
            ? '<svg width="19" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><path d="M2 21V8l10-5 10 5v13H2ZM7 21V11h10v10M7 15h10M7 18h10"/></svg>'
            : done
              ? "✓"
              : alert
                ? "!"
                : n ||
                  '<svg width="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.1"><path d="M3 6h18M9 3h6M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>') +
          "</div>" +
          (critical(i) ? '<b class="star">★</b>' : ""),
      });
      let marker = L.marker(b.coord, {
        icon,
        title: b.name,
        zIndexOffset: n ? 300 : 0,
      }).addTo(layer);
      marker.bindTooltip(
        "<b>" +
          b.name +
          "</b>" +
          (i
            ? "<br>" +
              label(i) +
              " · " +
              (r.fill ?? "—") +
              "% · " +
              status(r, s.config)
            : "<br>Start and end of each trip"),
        { direction: "top", offset: [0, -14] },
      );
      if (i) marker.on("click", () => open(i));
      else marker.on("click", () => marker.openTooltip());
    }
    return () => layer.remove();
  }, [s, plan, mode, trip, ride?.index, ride?.end]);
  useEffect(() => {
    if (ride) {
      let layer = L.layerGroup().addTo(map.current);
      let marker = L.marker(points()[0], {
        icon: L.divIcon({
          className: "vehicle",
          html: '<svg viewBox="0 0 24 24" width="21" fill="none" stroke="white" stroke-width="2"><path d="M2 17V5h12v12H2ZM14 9h5l3 4v4h-8"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></svg>',
          iconSize: [36, 36],
        }),
        zIndexOffset: 900,
      }).addTo(layer);
      let t = plan.smart.flatMap((z) =>
        loop(z)
          .slice(1)
          .map((i, j) => [i, paths[j ? z[j - 1] : 0][i]]),
      );
      let [id, line] = t[Math.min(ride.index, t.length - 1)];
      let k = ride.p * (line.length - 1),
        a = line[Math.floor(k)],
        b = line[Math.ceil(k)];
      marker.setLatLng(a.map((x, j) => x + (b[j] - x) * (k % 1)));
      return () => layer.remove();
    }
  }, [plan, ride]);
  return (
    <section className={"card mapCard " + (wide ? "wide" : "")}>
      <div className="row cardHead">
        <h2>Collection map</h2>
        <div className="seg">
          {["Optimized", "Fixed", "Both"].map((t) => (
            <button
              key={t}
              disabled={!!ride}
              className={mode === t ? "sel" : ""}
              onClick={() => setMode(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="mapPane">
        <div ref={ref} className="map" />
        <div className="mapTools">
          {[
            [Plus, () => map.current.zoomIn(), "Zoom in"],
            [Minus, () => map.current.zoomOut(), "Zoom out"],
            [LocateFixed, () => fit(map.current), "Recenter"],
            [
              wide ? Minimize2 : Maximize2,
              () => setWide(!wide),
              "Toggle full map",
            ],
          ].map(([I, f, l]) => (
            <button onClick={f} key={l} aria-label={l} title={l}>
              <I size={18} />
            </button>
          ))}
        </div>
        <a
          className="osm"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors
        </a>
      </div>
      <div className="legend">
        {[
          ["#2463ec", "On route"],
          ["#16a777", "Monitoring"],
          ["#ef9214", "Check bin"],
          ["#192c4b", "Depot"],
        ].map(([c, t]) => (
          <span key={c}>
            <i style={{ background: c }} />
            {t}
          </span>
        ))}
        <span>
          <b>★</b> Critical
        </span>
        {mode !== "Optimized" && (
          <span style={{ color: "#913fe2" }}>┄ Fixed</span>
        )}
      </div>
    </section>
  );
}
