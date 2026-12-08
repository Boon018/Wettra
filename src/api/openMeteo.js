import { json } from "./http.js";
import { austrianPostcodeSearch } from "./geocoding.js";
import { forecastParams, CLAEF } from "./forecastSpec.js";
import { settings } from "../app/state.js";
export { CORE, EXTRA, MODELS } from "./forecastSpec.js";
export const Provider = {
  async forecast(l, model) {
    const p = forecastParams(l, model);
    const raw = await json("https://api.open-meteo.com/v1/forecast", p);
    if (model === CLAEF.id &&
        (!Number.isFinite(raw.latitude) || !Number.isFinite(raw.longitude) ||
         Math.abs(raw.latitude - l.latitude) > 0.15 ||
         Math.abs(raw.longitude - l.longitude) > 0.2))
      throw Error("Regional forecast outside coverage");
    return raw;
  },
  async search(q) {
    const local = austrianPostcodeSearch(q);
    if (local !== null) return { results: local };
    return json("https://geocoding-api.open-meteo.com/v1/search", {
      name: q,
      count: 12,
      language: settings.language === "de" ? "de" : "en",
      format: "json",
    });
  },
  async history(l, date) {
    return json("https://archive-api.open-meteo.com/v1/archive", {
      latitude: l.latitude,
      longitude: l.longitude,
      start_date: date,
      end_date: date,
      timezone: "auto",
      timeformat: "unixtime",
      models: "era5",
      hourly:
        "temperature_2m,relative_humidity_2m,precipitation,rain,snowfall,pressure_msl,wind_speed_10m,wind_direction_10m,cloud_cover,weather_code",
    });
  },
};
