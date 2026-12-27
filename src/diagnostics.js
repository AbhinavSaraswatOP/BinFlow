import { packet, read, status, eligible, load, uniform, cfg } from "./logic";

export function checks() {
  const cases = [
    [
      "Empty bin",
      0,
      0,
      {},
      "Empty",
      "Check the empty distance at both positions.",
    ],
    [
      "Median filter",
      50,
      47,
      { u: [0, 49, 50, 51, 300] },
      "Normal",
      "Two invalid samples leave three valid distances.",
    ],
    [
      "Threshold boundary",
      70,
      65,
      {},
      "Full",
      "An ordinary bin qualifies at exactly 70%.",
    ],
    [
      "Light cardboard",
      83,
      72,
      { weight: 1.2 },
      "Full",
      "Low weight does not cancel a high fill reading.",
    ],
    [
      "Stick",
      35,
      32,
      { u: uniform(4) },
      "Needs verification",
      "A single path is obstructed.",
    ],
    [
      "Both blocked",
      35,
      32,
      { u: uniform(4), v: uniform(4) },
      "Needs verification",
      "Two near-lid returns still require inspection.",
    ],
    [
      "Sudden increase",
      87,
      18,
      {},
      "Needs verification",
      "An unusual change requires a worker check.",
    ],
    [
      "Disconnected ToF",
      55,
      52,
      { v: [] },
      "Sensor error",
      "One sensor cannot confirm the other.",
    ],
    [
      "Open lid",
      83,
      75,
      { lidOpen: true, u: [], v: [] },
      "Lid open",
      "Wait for a closed lid before measuring.",
    ],
    [
      "Delayed packet",
      83,
      75,
      { ageMs: 90000 },
      "Stale reading",
      "A 90-second delay makes this sample unreliable.",
    ],
    [
      "Hospital with a fault",
      55,
      52,
      { v: [] },
      "Sensor error",
      "Keep the hospital on the route and reserve all 120 L.",
      5,
    ],
    [
      "Fresh signal",
      83,
      75,
      { ageMs: 250 },
      "Full",
      "An up-to-date sample can qualify again.",
    ],
  ];
  return cases.map(([name, p, prev, extra, expected, hint, id = 1]) => {
    const result = read({ ...packet(id, p), ...extra }, prev);
    const actual = status(result, cfg),
      scheduled = eligible(id, result, cfg);
    const ok =
      expected === actual &&
      scheduled === (id === 5 || expected === "Full") &&
      (id !== 5 || load(id, result) === 120);
    return { name, expected, actual, hint, scheduled, ok };
  });
}
