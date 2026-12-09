import assert from "node:assert/strict";
import {
  candidates,
  evaluate,
  snapshot,
  unpackRow,
  leadBand,
  JOURNAL_LIMIT,
} from "../src/weather/verification.js";
import { consensus } from "../src/weather/core.js";
import { MODELS, CLAEF } from "../src/api/forecastSpec.js";
import { readValue } from "../src/storage/validate.js";
const ids = [...MODELS.map((m) => m.id), CLAEF.id];
const values = Object.fromEntries(ids.map((id, i) => [id, i === 3 ? 20 : 10]));
assert.equal(candidates(values, "temperature_2m", 1)["0.75"], 17.5);
assert.equal(candidates(values, "precipitation", 1)["0.75"], 20);
assert.equal(
  candidates({ ...values, [CLAEF.id]: null }, "temperature_2m", 1),
  null,
);
assert.deepEqual([0, 5.99, 6, 23.99, 24, 47.99, 48, -1].map(leadBand), [
  "0–6",
  "0–6",
  "6–24",
  "6–24",
  "24–48",
  "24–48",
  null,
  null,
]);
const issued = Date.UTC(2026, 10, 1),
  time = issued / 1000;
const models = ids.map((id) => ({
  id,
  rows: [0, 6, 24, 47, 48].map((h) => ({
    time: time + h * 3600,
    temperature_2m: values[id],
    precipitation: values[id],
    wind_speed_10m: values[id],
    wind_gusts_10m: values[id],
  })),
}));
const mixed = consensus(null, models, time);
assert.equal(mixed[0].temperature_2m, 17.5);
assert.equal(mixed[0].precipitation, 20);
assert.ok(Math.abs(mixed.at(-1).temperature_2m - 10) < 1e-10);
assert.equal(mixed.at(-1).contributors, 3);
const fallback = consensus(null, models.slice(0, 3), time);
assert.equal(fallback[0].temperature_2m, 10);
const only = consensus(null, models.slice(3), time);
assert.equal(only.length, 4);
assert.equal(only[0].temperature_2m, 20);
const missing = structuredClone(models);
missing[3].rows[0].temperature_2m = null;
assert.equal(consensus(null, missing, time)[0].temperature_2m, 10);
assert.equal(consensus(null, missing, time)[0].precipitation, 20);
const s = snapshot(models, issued);
assert.equal(s.models[0].rows.length, 4);
assert.equal(unpackRow(s.models[0].rows[0]).temperature_2m, 10);
assert.equal(readValue("journal:test", [s], []).length, 1);
assert.equal(readValue("snapshots:test", [{ issued, models }], []).length, 1);
const observations = models[0].rows.map((r) => ({ ...r, precipitation: 0 }));
const score = evaluate([s, s], observations);
const temp = score.bands["0–6"].temperature_2m.calibration;
assert.equal(temp["0.75"].n, 1);
assert.equal(temp["0.75"].absolute, 7.5);
assert.equal(temp["0.75"].signed, 7.5);
assert.equal(score.bands["0–6"].precipitation.calibration["1"].falseAlarms, 1);
assert.equal(score.bands["24–48"].temperature_2m.validation["0"].n, 2);
assert.equal(
  evaluate([snapshot(missing, issued)], observations).bands["0–6"]
    .temperature_2m,
  undefined,
);
assert.equal(
  evaluate(
    [s],
    observations.map((r) => ({ ...r, temperature_2m: null })),
  ).bands["0–6"].temperature_2m,
  undefined,
);
const longJournal = Array.from({ length: 392 }, (_, i) =>
  snapshot(models, issued + i * 21600000),
);
assert.equal(JOURNAL_LIMIT, 392);
assert.ok(
  longJournal.some((s) => s.issued < longJournal.at(-1).issued - 9 * 86400000),
);
console.log(
  "PASS verification: 75% blend, median semantics, missing-variable fallback, 48h boundary, packed/legacy journals, matched samples, horizons, day split and event errors",
);
