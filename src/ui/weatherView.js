import { nowcastCard } from "./nowcastView.js";
import { state, settings } from "../app/state.js";
import { t } from "./i18n.js";
import { locationControls } from "./locationsView.js";
import { empty, upcoming, hourstrip, metric } from "./components.js";
import { daily } from "../weather/consensus.js";
import { currentDisplayRow, dailyDisplayRow } from '../weather/conditions.js';
import {
  dateKey,
  forecastCondition,
  time,
  temp,
  esc,
  rain,
  fmt,
  wind,
  direction,
  finite,
} from "./format.js";
import { warningsCard } from "../api/geoSphere.js";
import { radarContent } from "../ui/radarView.js";
export function weatherView() {
  if (!state.data)
    return (
      locationControls() +
      empty() +
      nowcastCard() +
      '<section class="card radar-entry"><h2>Weather radar</h2>' +
      radarContent() +
      "</section>"
    );
  const data = state.data,
    rs = upcoming(),
    h = rs[0] || {},
    c = data.current || h,
    days = daily(data.rows),
    today = days.find((d) => d.date === dateKey(Date.now() / 1000)) || days[0],
    co = forecastCondition(data.current ? currentDisplayRow(c, data.rows) : c);
  const ai =
    data.astro?.time?.findIndex((t) => dateKey(t) === today?.date) ?? -1;
  return (
    locationControls() +
    '<div class="weather-columns"><div><section class="hero"><div class="condition-icon">' +
    co[0] +
    '</div><div class="temperature">' +
    temp(c.temperature_2m) +
    '</div><div class="condition">' +
    co[1] +
    '</div><p class="muted">Feels like ' +
    temp(c.apparent_temperature) +
    " · H " +
    temp(today?.high) +
    " / L " +
    temp(today?.low) +
    '</p><div class="pill">' +
    (data.current
      ? "Current model estimate · " + time(c.time)
      : "Hourly consensus estimate") +
    '</div></section><section class="card"><div class="sectionhead"><h2>Next 24 hours</h2><button data-view="hourly">Details</button></div>' +
    hourstrip(rs.slice(0, 24)) +
    "<small>Temperature & precipitation amount: consensus. Probability: Open-Meteo Best Match. At 50% or less, hourly and daily forecasts show cloud cover instead of rain, drizzle, snow or showers.</small></section>" +
    nowcastCard() +
    warningsCard() +
    '<section class="card radar-entry"><div class="sectionhead"><h2>Weather radar</h2></div>' +
    radarContent() +
    '</section></div><div><section class="card days"><div class="sectionhead"><h2>' +
    days.length +
    '-day outlook</h2><span class="tag">Tap a day</span></div>' +
    days
      .map(
        (d, i) =>
          '<details><summary class="dayrow"><span>' +
          esc(
            d.date === dateKey(Date.now() / 1000)
              ? "Today"
              : time(d.time, { weekday: "short", day: "numeric" }),
          ) +
          "</span><span>" +
          forecastCondition(dailyDisplayRow(d))[0] +
          '</span><div><div class="bar"></div><small class="blue">' +
          rain(d.precip) +
          '</small></div><span class="daytemp"><span class="muted">' +
          temp(d.low) +
          "</span> " +
          temp(d.high) +
          '</span></summary><div class="dayextra"><p>Precipitation chance ' +
          fmt(d.prob) +
          "% · Wind " +
          wind(d.wind) +
          " · Gusts " +
          wind(d.gust) +
          '</p><p class="footnote">' +
          (i >= 7 ? "Long-range trend: lower confidence. " : "") +
          (d.complete ? "" : "Partial day. ") +
          "Daily precipitation chance is the maximum hourly probability.</p>" +
          hourstrip(d.rows) +
          "</div></details>",
      )
      .join("") +
    '</section></div></div><section class="card"><div class="sectionhead"><h2>At a glance</h2><small>Current model / nearest hour</small></div><div class="grid">' +
    metric(
      "Precipitation chance",
      fmt(h.precipitation_probability) + "%",
      "This hour · Best Match",
    ) +
    metric(
      "Hourly precipitation",
      rain(h.precipitation) + "/h",
      "Hour ending " + time(h.time),
    ) +
    metric(
      "Precipitation",
      rain(c.precipitation),
      data.current
        ? "Previous " + fmt((c.interval || 900) / 60) + " minutes"
        : "Hourly accumulation",
    ) +
    metric("Humidity", fmt(c.relative_humidity_2m) + "%") +
    metric("Wind", wind(c.wind_speed_10m), direction(c.wind_direction_10m)) +
    metric("Gusts", wind(c.wind_gusts_10m)) +
    metric("Pressure", fmt(c.pressure_msl) + " hPa", "Sea level") +
    metric("Cloud cover", fmt(c.cloud_cover) + "%") +
    metric(
      "Visibility",
      finite(h.visibility) ? fmt(h.visibility / 1000, 1) + " km" : "—",
      "Nearest hour",
    ) +
    metric("UV index", fmt(h.uv_index, 1), "Nearest hour") +
    metric("Sunrise", time(data.astro?.sunrise?.[ai])) +
    metric("Sunset", time(data.astro?.sunset?.[ai])) +
    metric(
      t("weather.modelSpread"),
      finite(h.tempSpread)
        ? fmt(
            h.tempSpread * (settings.temperature === "fahrenheit" ? 1.8 : 1),
            1,
          ) + "°"
        : "—",
      finite(h.contributors)
        ? t(h.contributors === 1 ? "weather.modelRange.one" : "weather.modelRange.other", {
            count: fmt(h.contributors),
          })
        : "",
      "model-spread",
    ) +
    '</div></section><p class="footnote">Weather data: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · DWD / ECMWF / NOAA · CC BY 4.0. All times: ' +
    esc(data.timezone) +
    ".</p>"
  );
}
