import { checks } from "./src/diagnostics";
import { installNetwork, km, metrics } from "./src/logic";
import assert from "node:assert/strict";
const bins = Array.from({ length: 16 }, (_, id) => ({
  id,
  kind: id === 5 ? "Hospital" : "Standard",
  volume: 120,
}));
const dist = bins.map((_, i) =>
  bins.map((_, j) => (i === j ? 0 : i > j ? 2000 : 1000)),
);
installNetwork({ bins, dist, paths: [], bounds: [] });
for (const c of checks()) assert(c.ok, c.name);
assert.equal(checks().length, 12);
assert.equal(km([1, 2]), 4);
assert.deepEqual(
  metrics([[1, 2]], { speed: 20, stop: 4, mileage: 4 }),
  [4, 20, 1, 2.68],
);
console.log(
  "12 sensor scenarios, directed distance, time, fuel and CO2 checks passed",
);

import { initialLab, savedControls, selectBin } from "./src/labState";
const queue = [{ id: 1, actual: 83 }];
const selected = selectBin(
  {
    ...initialLab,
    draft: { id: 1, values: { level: 83 } },
    queue,
    auto: true,
    wifi: false,
  },
  2,
);
assert.equal(selected.id, 2);
assert.equal(selected.draft, null);
assert.equal(selected.auto, false);
assert.equal(selected.wifi, false);
assert.deepEqual(selected.queue, queue);
for (const fill of [0, 43, 92, 46, 23]) {
  const saved = savedControls({ fill });
  assert.equal(saved.level, fill);
  assert.equal(saved.du, 100 - fill);
  assert.equal(saved.scale, false);
}
const mismatch = savedControls({ fill: 72, u: [6, 6, 6], v: [50, 50, 50] });
assert.equal(mismatch.manual, true);
assert.equal(mismatch.level, 72);
assert.equal(mismatch.du, 6);
assert.equal(mismatch.dv, 50);
const failed = savedControls({
  fill: null,
  us: 60,
  u: [40, 40, 40],
  v: [],
  issue: "Sensor error",
});
assert.equal(failed.fault, "ToF disconnected");
const stick = savedControls({
  actual: 35,
  fill: 66,
  u: [4, 4, 4],
  v: [65, 65, 65],
  weight: 3,
});
assert.equal(stick.level, 35);
assert.equal(stick.fault, "Stick in ultrasonic path");
assert.equal(stick.weight, 3);
assert.equal(savedControls({ actual: 0, fill: 48 }).level, 0);
console.log(
  "Bin selection, fault recovery, saved levels and queue isolation passed",
);
