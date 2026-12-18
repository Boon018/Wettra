import { PROBABILITY_MODELS } from "../api/forecastSpec.js";
import { combineChance, validChance } from "./probability.js";

export const PROBABILITY_BANDS = [
  "0–24",
  "24–48",
  "48–120",
  "120–240",
  "240–384",
];
const ends = [24, 48, 120, 240, 384];
// Store the previous forecast as a benchmark, outside the ensemble vote.
const tracked = [...PROBABILITY_MODELS, "best_match"];
const firstHour = (issued) => Math.ceil(issued / 3600000) * 3600;

// Optional extension to the existing journal. A character per whole
// percentage keeps 16 days of data small. Missing hours keep their slot.
// Fractional feeds use a numeric array to retain their full precision.
export function packChances(models, issued) {
  const start = firstHour(issued);
  const series = {};
  for (const { id, rows } of models) {
    if (!tracked.includes(id)) continue;
    const values = Array(384).fill(null);
    for (const { time, precipitation_probability: p } of rows) {
      const i = (time - start) / 3600;
      if (Number.isInteger(i) && i >= 0 && i < values.length && validChance(p))
        values[i] = p;
    }
    while (values.length && values.at(-1) === null) values.pop();
    if (!values.length) continue;
    series[id] = values.every((p) => p === null || Number.isInteger(p))
      ? values
          .map((p) => (p === null ? "-" : String.fromCharCode(65 + p)))
          .join("")
      : values;
  }
  return series;
}

export function* chanceHours(snapshot) {
  const start = firstHour(snapshot.issued);
  const series = snapshot.probabilities;
  if (!series) return;
  const inputs = tracked
    .map((id) => [id, series[id]])
    .filter(([, a]) => typeof a === "string" || Array.isArray(a));
  const length = Math.min(384, Math.max(0, ...inputs.map(([, a]) => a.length)));
  for (let i = 0; i < length; i++) {
    const values = {};
    for (const [id, a] of inputs) {
      const p = typeof a === "string" ? a.charCodeAt(i) - 65 : a[i];
      if (validChance(p)) values[id] = p;
    }
    if (PROBABILITY_MODELS.some((id) => validChance(values[id])))
      yield { time: start + i * 3600, values };
  }
}

// Earliest retrieval per UTC target hour and lead band. Compare each
// ensemble against the blend on the exact hours that ensemble supplied.
export function brierScores(ordered, observations) {
  const bands = {};
  const seen = new Set();
  for (const snapshot of ordered) {
    for (const { time, values } of chanceHours(snapshot)) {
      const mm = observations.get(time)?.precipitation;
      if (!Number.isFinite(mm) || mm < 0) continue;
      const lead = (time - snapshot.issued / 1000) / 3600;
      const band = PROBABILITY_BANDS[ends.findIndex((end) => lead < end)];
      const key = band + ":" + time;
      if (!band || seen.has(key)) continue;
      seen.add(key);
      const event = mm > 0.1 ? 1 : 0;
      const loss = (p) => (p / 100 - event) ** 2;
      const blend = combineChance(values).precipitation_probability;
      const group = (bands[band] ??= {});
      for (const [id, p] of Object.entries({ ...values, blend })) {
        const stats = (group[id] ??= { n: 0, squared: 0, paired: 0 });
        stats.n++;
        stats.squared += loss(p);
        stats.paired += loss(blend);
      }
    }
  }
  return bands;
}
