import assert from "node:assert/strict";
import {
  normalizeNowcast,
  validNowcast,
  visibleNowcastRows,
} from "../src/weather/nowcast.js";
import {
  forecastParams,
  CLAEF,
  regionalLocation,
} from "../src/api/forecastSpec.js";
import { nowcastResponse } from "./e2e/fixtures.js";

const location = { latitude: 47.0707, longitude: 15.4395 };
const now = Date.UTC(2026, 11, 8, 8, 0);
const raw = nowcastResponse([location.latitude, location.longitude], now);
const data = normalizeNowcast(raw, location, now);
assert.equal(data.rows.length, 12);
assert.equal(data.rows[0].precipitation, 0);
assert.equal(data.rows[1].precipitation, 0.2);
assert.equal(data.rows[2].precipitation, null);
assert.ok(validNowcast(data, location, now));
assert.equal(visibleNowcastRows(data, now + 3 * 3600000).length, 0);
assert.equal(visibleNowcastRows(data, now + 900000).length, 11);
assert.equal(
  validNowcast(data, { ...location, latitude: 48.2082 }, now),
  false,
);
const truncated = structuredClone(raw);
truncated.timestamps.splice(0, 3);
truncated.features[0].properties.parameters.rr.data.splice(0, 3);
const gaps = normalizeNowcast(truncated, location, now);
assert.equal(gaps.rows[0].precipitation, null);
assert.equal(gaps.rows[3].precipitation, 0.4);
for (const mutate of [
  (value) => (value.features[0].geometry.coordinates = [16.3738, 48.2082]),
  (value) => (value.features[0].properties.parameters.rr.unit = "m"),
  (value) => (value.timestamps[2] = value.timestamps[1]),
  (value) => (value.reference_time = "invalid"),
  (value) => value.features[0].properties.parameters.rr.data.fill(null),
]) {
  const invalid = structuredClone(raw);
  mutate(invalid);
  assert.throws(() => normalizeNowcast(invalid, location, now));
}
assert.equal(forecastParams(location, CLAEF.id).forecast_days, 3);
assert.equal(forecastParams(location, CLAEF.id).forecast_hours, 60);
assert.equal(forecastParams(location, "best_match").forecast_days, 16);
assert.ok(regionalLocation(location));
assert.ok(!regionalLocation({ latitude: 51.5, longitude: -0.1 }));
console.log(
  "PASS INCA units, interval gaps, missing values, expiry, location validation and C-LAEF request horizon.",
);
