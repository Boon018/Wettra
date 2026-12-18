import { packChances, brierScores } from "./probabilityJournal.js";
import { MODELS, CLAEF, CORE } from "../api/forecastSpec.js";
import { weight, weightedMedian } from "./core.js";
export const METRICS = [
  "temperature_2m",
  "precipitation",
  "wind_speed_10m",
  "wind_gusts_10m",
];
export const SHARES = [0, 0.25, 0.5, 0.75, 1];
export const HORIZONS = ["0–6", "6–24", "24–48"];
export const JOURNAL_DAYS = 98;
export const JOURNAL_LIMIT = JOURNAL_DAYS * 4;
export const unpackRow = (r) =>
  Array.isArray(r)
    ? Object.fromEntries(["time", ...CORE].map((k, i) => [k, r[i] ?? null]))
    : r;
export function snapshot(models, issued, base) {
  return {
    schema: 2,
    bucket: Math.floor(issued / 21600000),
    issued,
    probabilities: packChances(base ? [...models, base] : models, issued),
    models: models.map((m) => ({
      id: m.id,
      rows: m.rows
        .filter(
          (r) => r.time >= issued / 1000 && r.time < issued / 1000 + 172800,
        )
        .map((r) => [
          r.time,
          ...CORE.map((k) => (Number.isFinite(r[k]) ? r[k] : null)),
        ]),
    })),
  };
}
export function leadBand(hours) {
  return hours >= 0 && hours < 48
    ? HORIZONS[hours < 6 ? 0 : hours < 24 ? 1 : 2]
    : null;
}
// All candidates use exactly the same four finite inputs for a variable/hour.
// This avoids rewarding models for missing difficult hours.
export function candidates(values, metric, lead) {
  const ids = [...MODELS.map((m) => m.id), CLAEF.id];
  if (!ids.every((id) => Number.isFinite(values[id]))) return null;
  return Object.fromEntries(
    SHARES.map((share) => {
      const inputs = ids
        .map((id) => ({
          v: values[id],
          w: id === CLAEF.id ? share : (1 - share) * weight(id, lead),
        }))
        .filter((x) => x.w > 0);
      const v = ["precipitation", "wind_gusts_10m"].includes(metric)
        ? weightedMedian(inputs)
        : inputs.reduce((s, x) => s + x.v * x.w, 0) /
          inputs.reduce((s, x) => s + x.w, 0);
      return [String(share), v];
    }),
  );
}
const accumulator = () => ({
  n: 0,
  absolute: 0,
  squared: 0,
  signed: 0,
  hits: 0,
  misses: 0,
  falseAlarms: 0,
  correctDry: 0,
  days: [],
});
function add(s, forecast, observed, day, rain) {
  const e = forecast - observed;
  s.n++;
  s.absolute += Math.abs(e);
  s.squared += e * e;
  s.signed += e;
  if (!s.days.includes(day)) s.days.push(day);
  if (rain) {
    const f = forecast >= 0.1,
      o = observed >= 0.1;
    s[f ? (o ? "hits" : "falseAlarms") : o ? "misses" : "correctDry"]++;
  }
}
// Horizon is measured from retrieval (model initialization is not supplied).
// Each UTC valid hour counts once per horizon, using the earliest saved forecast.
// Split at a UTC date so correlated forecasts of one day never cross partitions.
export function evaluate(
  snapshots,
  observations,
  { source = "era5", splitAt = null } = {},
) {
  const ordered = [...snapshots].sort((a, b) => a.issued - b.issued);
  const validTimes = new Set(
    ordered.flatMap((s) =>
      s.models.flatMap((m) =>
        m.rows
          .map(unpackRow)
          .filter((r) => leadBand((r.time - s.issued / 1000) / 3600))
          .map((r) => r.time),
      ),
    ),
  );
  const days = [
    ...new Set(
      observations
        .filter((r) => validTimes.has(r.time))
        .map((r) => new Date(r.time * 1000).toISOString().slice(0, 10)),
    ),
  ].sort();
  const boundary = splitAt ?? days[Math.floor(days.length * 0.7)] ?? null;
  const result = {
    schema: 2,
    savedAt: Date.now(),
    source,
    splitAt: boundary,
    bands: {},
  };
  const obs = new Map(observations.map((r) => [r.time, r])),
    seen = new Set();
  for (const s of ordered) {
    const maps = new Map(
      s.models.map((m) => [
        m.id,
        new Map(m.rows.map(unpackRow).map((r) => [r.time, r])),
      ]),
    );
    const times = [
      ...new Set(s.models.flatMap((m) => m.rows.map((r) => unpackRow(r).time))),
    ].sort((a, b) => a - b);
    for (const time of times) {
      const lead = (time - s.issued / 1000) / 3600,
        band = leadBand(lead),
        o = obs.get(time);
      if (!band || !o) continue;
      const day = new Date(time * 1000).toISOString().slice(0, 10),
        partition = day < boundary ? "calibration" : "validation";
      for (const metric of METRICS) {
        const unique = `${band}:${time}:${metric}`;
        if (seen.has(unique) || !Number.isFinite(o[metric])) continue;
        const values = Object.fromEntries(
          [...maps].map(([id, m]) => [id, m.get(time)?.[metric]]),
        );
        const c = candidates(values, metric, lead);
        if (!c) continue;
        seen.add(unique);
        const group = ((result.bands[band] ??= {})[metric] ??= {
          calibration: {},
          validation: {},
        })[partition];
        for (const [id, value] of Object.entries({ ...values, ...c })) {
          if (!Number.isFinite(value)) continue;
          add(
            (group[id] ??= accumulator()),
            value,
            o[metric],
            day,
            metric === "precipitation",
          );
        }
      }
    }
  }
  result.brier = brierScores(ordered, obs);
  return result;
}
