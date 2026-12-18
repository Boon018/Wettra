// Display policy only: preserve raw provider codes and forecast quantities.
// 0.05 mm is the boundary at which the default one-decimal display becomes 0.1.
const ordinaryRain = new Set([51, 53, 55, 61, 63, 65, 80, 81, 82]);
// All icons above fog in conditionLabel depict precipitation, including
// thunderstorms (95) and thunderstorms with hail (96, 99).
const forecastPrecipitation = (code) =>
  Number.isFinite(code) && code > 48;
export function displayWeatherCode(row = {}) {
  const {
    weather_code: code,
    precipitation: amount,
    precipitation_probability: probability,
    cloud_cover: cloud,
  } = row;
  if (!Number.isFinite(probability) || probability < 0 || probability > 100)
    return code;
  if (row.isCurrentEstimate) {
    // Current estimates describe their own observation interval.
    if (!ordinaryRain.has(code) || !Number.isFinite(amount) ||
        amount < 0 || amount >= 0.05 || probability >= 40)
      return code;
  } else if (Math.round(probability) > 50) {
    // The consensus amount can disagree with the provider's sky code.
    // Keep explicit precipitation types. Infer only from this hour.
    if (forecastPrecipitation(code) || !Number.isFinite(amount) || amount < 0.05)
      return code;
    if (row.snowfall > 0) return 71;
    if (row.rain > 0) return 61;
    return Number.isFinite(row.temperature_2m) && row.temperature_2m <= 0 ? 71 : 61;
  } else if (!forecastPrecipitation(code)) {
    return code;
  }
  // Missing cloud cover must not be interpreted as a clear sky.
  if (!Number.isFinite(cloud) || cloud < 0 || cloud > 100) return 3;
  return cloud < 10 ? 0 : cloud < 30 ? 1 : cloud < 80 ? 2 : 3;
}
export function currentDisplayRow(current, rows) {
  if (!Number.isFinite(current?.time)) return current;
  const hour = rows
    .filter(
      (r) =>
        Number.isFinite(r.time) &&
        r.time <= current.time &&
        current.time - r.time < 3600,
    )
    .reduce((a, b) => (!a || b.time > a.time ? b : a), null);
  // Use the current interval's own amount, never replace it with a dry hourly
  // consensus. Use the current hour, matching the displayed probability; a
  // wetter following hour must not leak into the current condition late in an hour.
  return {
    ...current,
    isCurrentEstimate: true,
    precipitation_probability: hour?.precipitation_probability,
  };
}
export function dailyDisplayRow(day) {
  // Rank only symbols that each hour can show on its own. The daily
  // probability maximum belongs to the detail text, never to the icon.
  let selected;
  let bestCode = -Infinity;
  for (const row of day.rows) {
    const code = displayWeatherCode(row);
    if (!Number.isFinite(code)) continue;
    if (
      code > bestCode ||
      (code === bestCode &&
        (row.precipitation_probability ?? -1) >
          (selected.precipitation_probability ?? -1))
    ) {
      selected = row;
      bestCode = code;
    }
  }
  // Day summaries should not use the night icon if a night hour wins.
  return { ...selected, is_day: 1 };
}
