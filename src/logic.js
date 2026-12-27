export let bins = [],
  dist = [],
  paths = [],
  bounds = [];
export function installNetwork(n) {
  if (
    !n?.bins?.length ||
    n.dist?.length !== n.bins.length ||
    !n.paths ||
    !n.bounds
  )
    throw Error("Invalid road network");
  ({ bins, dist, paths, bounds } = n);
}
export const cfg = {
  threshold: 70,
  capacity: 1000,
  speed: 22,
  mileage: 5,
  stop: 4,
};
export const label = (i) => "B" + String(i).padStart(2, "0");
export const critical = (i) => bins[i].kind !== "Standard" && i !== 0;
export const times = (t) =>
  new Date(t).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
export const status = (r, c) =>
  r.issue || (r.fill >= c.threshold ? "Full" : r.fill < 5 ? "Empty" : "Normal");
export const eligible = (i, r, c) => critical(i) || status(r, c) === "Full";
export const load = (i, r) =>
  Math.ceil((bins[i].volume * (r.issue ? 100 : r.fill)) / 100);
export function reasons(i, r, c) {
  if (critical(i))
    return (
      bins[i].kind + " · mandatory" + (r.issue ? " · inspect on arrival" : "")
    );
  if (r.issue) return r.issue + " · worker check";
  return (
    r.fill +
    "% " +
    (r.fill >= c.threshold ? "≥" : "<") +
    " " +
    c.threshold +
    "% threshold"
  );
}
export const uniform = (d) =>
  [-0.5, 0, 0.5, 0, 0].map((n) => +(d + n).toFixed(2));
export function packet(id, p, source = "Simulation") {
  let d = 100 - p;
  return {
    id,
    u: uniform(d),
    v: uniform(d),
    h: 100,
    a: 100,
    b: 100,
    weight: null,
    source,
    t: Date.now(),
  };
}
export function read(p, prev) {
  const one = (list, empty) => {
    let x = list
      .filter((d) => Number.isFinite(d) && d >= 2 && d <= empty)
      .sort((a, b) => a - b);
    if (x.length < 3) return null;
    let m = (x[(x.length - 1) >> 1] + x[x.length >> 1]) / 2;
    return Math.min(100, Math.round(((empty - m) * 100) / p.h));
  };
  let u = one(p.u, p.a),
    v = one(p.v, p.b),
    fill = u == null || v == null ? null : Math.round((u + v) / 2);
  let why =
    fill == null
      ? "Fewer than three valid samples on one or both sensors."
      : Math.abs(u - v) > 15
        ? "The sensors differ by more than 15 percentage points."
        : fill >= 96
          ? "Both sensors are close to the lid. Inspect for an obstruction."
          : prev != null && Math.abs(prev - fill) > 30
            ? "Fill changed by more than 30 points since the last trusted reading."
            : "";
  if ((p.ageMs || 0) >= 60000)
    return {
      ...p,
      us: u,
      tof: v,
      fill,
      issue: "Stale reading",
      why: "This packet was delayed by at least 60 seconds. Take a fresh reading or verify the bin.",
      trusted: prev,
    };
  if (p.lidOpen)
    return {
      ...p,
      us: null,
      tof: null,
      fill: null,
      issue: "Lid open",
      why: "Close the lid and take a new sample. Tilted sensors cannot measure fill reliably.",
      trusted: prev,
    };
  return {
    ...p,
    us: u,
    tof: v,
    fill,
    why,
    issue: !why ? "" : fill == null ? "Sensor error" : "Needs verification",
    trusted: why ? prev : fill,
  };
}
export function fixed(ids, rs, cap) {
  let trips = [],
    sum = 0;
  for (let i of ids) {
    let d = load(i, rs[i]);
    if (!trips.length || sum + d > cap) {
      trips.push([]);
      sum = 0;
    }
    trips.at(-1).push(i);
    sum += d;
  }
  return trips;
}
export const loop = (trip) => [0, ...trip, 0];
export const km = (t) =>
  loop(t)
    .slice(1)
    .reduce((sum, i, j) => sum + dist[j ? t[j - 1] : 0][i], 0) / 1000;
export const volume = (t, rs) => t.reduce((s, i) => s + load(i, rs[i]), 0);
export function metrics(trips, c) {
  let d = trips.reduce((s, t) => s + km(t), 0),
    count = trips.flat().length;
  return [
    d,
    (d / c.speed) * 60 + c.stop * count,
    d / c.mileage,
    (d / c.mileage) * 2.68,
  ];
}
