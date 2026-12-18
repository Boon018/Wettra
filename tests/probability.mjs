import assert from "node:assert/strict";
import {
  PROBABILITY_MODELS as ids,
  CLAEF,
  forecastParams,
} from "../src/api/forecastSpec.js";
import { combineChance } from "../src/weather/probability.js";
import { normalize } from "../src/weather/normalize.js";
import { consensus, daily } from "../src/weather/consensus.js";
import { snapshot, evaluate } from "../src/weather/verification.js";
import { chanceHours } from "../src/weather/probabilityJournal.js";
import { readValue } from "../src/storage/validate.js";
import { fetchForecast } from "../widget/weather.js";
import { DEFAULT } from "../widget/config.js";
import { forecastCondition } from "../src/weather/conditionLabel.js";
const issued = Date.UTC(2026, 11, 18, 12);
const time = issued / 1000;
const key = "precipitation_probability";
const row = (p, h = 0) => ({
  time: time + h * 3600,
  [key]: p,
  temperature_2m: 6,
  precipitation: 0.4,
  weather_code: 3,
});
const base = {
  id: "best_match",
  rows: [row(98), row(85, 1), row(56, 2), row(null, 3)],
};
const models = [
  { id: ids[0], rows: [row(20), row(null, 1)] },
  { id: ids[1], rows: [row(0, 1), row(50), row(101, 2)] },
  { id: ids[2], rows: [row(80), row(60, 1), row(-1, 2)] },
  {
    id: CLAEF.id,
    rows: base.rows.map((r) => ({ ...r, [key]: 100, precipitation: 4 })),
  },
];
for (const id of [...ids, CLAEF.id, "best_match"]) {
  const params = forecastParams(DEFAULT, id);
  assert.equal(
    params.hourly.split(",").filter((k) => k === key).length,
    id === CLAEF.id ? 0 : 1,
  );
}
const rows = consensus(base, models, time);
assert.deepEqual(
  rows.map((r) => r[key]),
  [50, 30, 56, null],
);
assert.deepEqual(
  rows.map((r) => r.probabilitySources),
  [3, 2, 0, 0],
);
assert.equal(rows[0].precipitation, 4);
assert.equal(base.rows[0][key], 98);
assert.equal(forecastCondition(rows[0])[0], "☁️");
assert.equal(forecastCondition(rows[2])[0], "🌧️");
assert.equal(daily(rows)[0].prob, 56);
assert.equal(
  consensus(null, models, time).find((r) => r.time === time)[key],
  50,
);
for (const p of [null, undefined, NaN, Infinity, -1, 101, "90"]) {
  assert.equal(combineChance({ [ids[0]]: p }, p)[key], null);
  assert.equal(combineChance({ [ids[0]]: 0 }, p)[key], 0);
}
assert.equal(
  combineChance(Object.fromEntries(ids.map((id) => [id, 90])), 70)[key],
  90,
);
assert.equal(combineChance({ [ids[0]]: 50, [ids[1]]: 51 })[key], 50.5);
const raw = (p) => ({
  hourly: { time: [time], temperature_2m: [6], [key]: [p] },
});
assert.equal(
  normalize({ ...raw(1), hourly_units: { [key]: "mm" } })[0][key],
  null,
);
const widget = await fetchForecast(
  DEFAULT,
  async (p) => {
    if (p.models === ids[1]) throw Error("provider offline");
    return {
      ...raw(p.models === "best_match" ? 97 : p.models === ids[0] ? 0 : 42),
      latitude: DEFAULT.latitude,
      longitude: DEFAULT.longitude,
    };
  },
  issued,
);
assert.equal(widget.rows[0][key], 21);
const hours = [0, 23, 24, 47, 48, 119, 120, 239, 240, 383, 384];
const issuedModels = ids.map((id, i) => ({
  id,
  rows: hours.map((h) => row([0, 50, 100][i], h)),
}));
const s = JSON.parse(JSON.stringify(snapshot(issuedModels, issued)));
assert.equal(readValue("journal:test", [s], []).length, 1);
assert.deepEqual(
  Array.from(chanceHours(s), (r) => (r.time - time) / 3600),
  hours.slice(0, -1),
);
const obs = hours.map((h) => ({
  ...row(null, h),
  precipitation: h % 2 ? 0.1 : 0.2,
}));
const result = evaluate([s, s], obs);
assert.equal(Object.keys(result.brier).length, 5);
for (const scores of Object.values(result.brier)) {
  assert.equal(scores.blend.n, 2);
  assert.equal(scores.blend.squared, 0.5);
  assert.equal(scores[ids[0]].squared, 1);
  assert.equal(scores[ids[0]].paired, 0.5);
  assert.equal(scores[ids[2]].squared, 1);
}
const benchmark = snapshot(models, issued, base);
const comparison = evaluate(
  [benchmark],
  [0, 1, 2].map((h) => row(null, h)),
).brier["0–24"];
assert.equal(comparison.best_match.n, 2);
assert.equal(comparison.blend.n, 2);
assert.equal(comparison.best_match.paired, comparison.blend.squared);
assert.equal(comparison.blend.squared, (0.5 - 1) ** 2 + (0.3 - 1) ** 2);
assert.equal(comparison[ids[0]].n, 1);
assert.equal(comparison[ids[0]].paired, 0.25);
const partial = snapshot(models, issued + 60000);
assert.deepEqual(Array.from(chanceHours(partial)), [
  { time: time + 3600, values: { [ids[1]]: 0, [ids[2]]: 60 } },
]);
const fractional = snapshot([{ id: ids[0], rows: [row(15.7)] }], issued);
assert.equal(Array.from(chanceHours(fractional))[0].values[ids[0]], 15.7);
assert.deepEqual(evaluate([s], [{ time, precipitation: null }]).brier, {});
delete s.probabilities;
assert.deepEqual(evaluate([s], obs).brier, {});
console.log(
  "PASS: ensemble requests, source alignment, fallback, widget, journal compatibility, five Brier bands and paired comparisons",
);
