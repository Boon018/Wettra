import assert from "node:assert/strict";
import {
  displayWeatherCode,
  currentDisplayRow,
  dailyDisplayRow,
} from "../src/weather/conditions.js";
import { daily } from "../src/weather/consensus.js";
import { state } from "../src/app/state.js";
const dry = {
  weather_code: 61,
  precipitation: 0,
  precipitation_probability: 30,
  cloud_cover: 90,
};
for (const weather_code of [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82])
  assert.equal(displayWeatherCode({ ...dry, weather_code }), 3);
for (const [cloud_cover, expected] of [
  [0, 0],
  [20, 1],
  [50, 2],
  [90, 3],
  [null, 3],
])
  assert.equal(displayWeatherCode({ ...dry, cloud_cover }), expected);
assert.equal(
  displayWeatherCode({
    ...dry,
    precipitation: 0.049,
    precipitation_probability: 39.9,
  }),
  3,
);
for (const patch of [
  { precipitation_probability: 51 },
  { precipitation_probability: null },
  { precipitation_probability: -1 },
])
  assert.equal(displayWeatherCode({ ...dry, ...patch }), 61);
for (const weather_code of [
  0, 3, 45, 48,
])
  assert.equal(displayWeatherCode({ ...dry, weather_code }), weather_code);
const current = { ...dry, time: 10000, precipitation: 0.2 };
assert.equal(
  displayWeatherCode(currentDisplayRow(current, [{ ...dry, time: 10000 }])),
  61,
);
assert.equal(
  displayWeatherCode(
    currentDisplayRow({ ...current, precipitation: 0 }, [
      { ...dry, time: 10000 },
    ]),
  ),
  3,
);
assert.equal(
  displayWeatherCode(
    currentDisplayRow({ ...current, precipitation: 0 }, [{ ...dry, time: 0 }]),
  ),
  61,
);
for (const weather_code of [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 71, 73, 75, 77, 85, 86, 95, 96, 99]) {
  for (const probability of [0, 11, 16, 22, 40, 50, 50.4, 50.5, 51, 90]) {
    for (const precipitation of [0, 0.05, 1, 2, null]) {
      const row = { ...dry, weather_code, precipitation, precipitation_probability: probability };
      const expected = probability >= 50.5 ? weather_code : 3;
      assert.equal(displayWeatherCode(row), expected);
      assert.equal(displayWeatherCode(dailyDisplayRow({
        code: weather_code, precip: precipitation, prob: probability, rows: [row],
      })), expected);
    }
  }
}
for (const weather_code of [71, 73, 75, 77, 85, 86, 95, 96, 99]) {
  assert.equal(displayWeatherCode({ ...dry, weather_code, isCurrentEstimate: true }), weather_code);
  assert.equal(displayWeatherCode({ ...dry, weather_code, precipitation_probability: null }), weather_code);
}
assert.equal(dry.weather_code, 61);
state.location.timezone = "Europe/Vienna";
const dayStart = Date.UTC(2026, 5, 1) / 1000;
const dailyTemps = daily([
  { time: dayStart, temperature_2m: null, precipitation: 0 },
  { time: dayStart + 3600, temperature_2m: 12.5, precipitation: null },
  { time: dayStart + 7200, temperature_2m: null, precipitation: 0.4 },
  { time: dayStart + 86400, temperature_2m: null, precipitation: 0 },
  { time: dayStart + 90000, temperature_2m: null, precipitation: 0 },
]);
assert.equal(dailyTemps[0].low, 12.5, "daily low ignores missing hours");
assert.equal(dailyTemps[0].high, 12.5, "daily high ignores missing hours");
assert.equal(dailyTemps[0].precip, null, "incomplete daily precipitation stays unknown");
assert.equal(dailyTemps[1].low, null, "all-missing daily temperatures stay unknown");
assert.equal(dailyTemps[1].high, null, "no Infinity values escape aggregation");
assert.equal(
  displayWeatherCode(
    currentDisplayRow({ ...current, time: 12700, precipitation: 0 }, [
      { ...dry, time: 10000 },
      { ...dry, time: 13600, precipitation_probability: 80 },
    ]),
  ),
  3,
);
console.log(
  "PASS: dry/low-probability rain icons, thresholds, missing values, hazardous codes and current/daily interval handling.",
);

// A day's maximum probability is a statistic, not evidence for another hour.
const hail = { ...dry, time: dayStart, weather_code: 99, precipitation_probability: 16 };
const cloudy = { ...dry, time: dayStart + 3600, weather_code: 3, precipitation_probability: 70 };
const rain = { ...dry, time: dayStart + 7200, precipitation_probability: 51 };
for (const rows of [[hail, cloudy], [cloudy, hail]]) {
  const [day] = daily(rows);
  assert.equal(day.prob, 70);
  const icon = dailyDisplayRow(day);
  assert.equal(displayWeatherCode(icon), 3);
  assert.equal(icon.precipitation_probability, 70);
  assert.equal(icon.weather_code, 3);
}
for (const probability of [16, 50, 50.4, 50.5, 51]) {
  const storm = { ...hail, precipitation_probability: probability };
  const [day] = daily([storm, cloudy, rain]);
  const icon = dailyDisplayRow(day);
  const expected = probability >= 50.5 ? storm : rain;
  assert.equal(icon.weather_code, expected.weather_code);
  assert.equal(icon.precipitation_probability, expected.precipitation_probability);
  assert.equal(day.prob, 70);
}

const wetCloud = { ...cloudy, precipitation: 0.4, temperature_2m: 6, precipitation_probability: 53 };
const { forecastCondition } = await import('../src/weather/conditionLabel.js');
for (const weather_code of [0, 1, 2, 3, 45, 48, null]) {
  const row = { ...wetCloud, weather_code, cloud_cover: null };
  assert.deepEqual(forecastCondition(row), ['🌧️', 'Rain']);
  assert.equal(displayWeatherCode({...row, precipitation_probability: 50}), weather_code);
}
for (const precipitation of [0, 0.049, null, NaN])
  assert.equal(displayWeatherCode({...wetCloud, precipitation}), 3);
assert.equal(displayWeatherCode({...wetCloud, precipitation: 0.05}), 61);
assert.equal(displayWeatherCode({...wetCloud, snowfall: 0.2}), 71);
assert.equal(displayWeatherCode({...wetCloud, temperature_2m: -2}), 71);
assert.equal(displayWeatherCode({...wetCloud, temperature_2m: -2, rain: 0.1}), 61);
assert.equal(displayWeatherCode({...wetCloud, isCurrentEstimate: true}), 3);
assert.equal(displayWeatherCode({...wetCloud, precipitation_probability: null}), 3);
assert.equal(displayWeatherCode(dailyDisplayRow(daily([
  {...wetCloud, precipitation_probability:48, precipitation:1.9},
  {...cloudy, time:dayStart+7200}
])[0])), 3);
