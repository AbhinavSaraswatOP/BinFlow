// The queue and radio are shared by the simulator. Only a preview belongs to a bin.
export const initialLab = {
  id: 1,
  on: true,
  wifi: true,
  auto: false,
  sent: 0,
  delivered: 0,
  queue: [],
  draft: null,
};
export function selectBin(session, id) {
  return { ...session, id, auto: false, draft: null };
}
export const faults = [
  "Clear",
  "Stick in ultrasonic path",
  "Both blocked",
  "ToF disconnected",
  "Ultrasonic disconnected",
  "Both disconnected",
  "Lid open",
  "90 s delay",
];
function median(samples, empty) {
  const list = (samples ?? [])
    .filter((x) => Number.isFinite(x) && x >= 2 && x <= empty)
    .sort((a, b) => a - b);
  if (list.length < 3) return null;
  return (list[(list.length - 1) >> 1] + list[list.length >> 1]) / 2;
}
export function savedControls(record) {
  const { h = 100, a = 100, b = 100 } = record;
  // A known lab reference can differ from the estimate, e.g. with an obstruction.
  const level =
    record.actual ??
    record.fill ??
    record.us ??
    record.tof ??
    record.trusted ??
    0;
  const u = median(record.u, a),
    v = median(record.v, b);
  const normalU = a - (h * level) / 100,
    normalV = b - (h * level) / 100;
  let fault = faults[0];
  if (record.lidOpen || record.issue === "Lid open") fault = faults[6];
  else if (record.issue === "Stale reading") fault = faults[7];
  else if (record.u || record.v) {
    if (u == null && v == null) fault = faults[5];
    else if (u == null) fault = faults[4];
    else if (v == null) fault = faults[3];
    else if (u === 4 && v === 4) fault = faults[2];
    else if (
      u === 4 &&
      Math.abs(v - normalV) < 0.01 &&
      Math.abs(normalU - 4) > 0.01
    )
      fault = faults[1];
  }
  const manual =
    ((u != null && Math.abs(u - normalU) > 0.01) ||
      (v != null && Math.abs(v - normalV) > 0.01)) &&
    fault !== faults[1] &&
    fault !== faults[2];
  return {
    level,
    h,
    a,
    b,
    du: u ?? normalU,
    dv: v ?? normalV,
    manual,
    fault,
    weight: record.weight ?? 0,
    scale: record.weight != null,
  };
}
