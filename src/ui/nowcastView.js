import { state } from "../app/state.js";
import { regionalLocation } from "../api/forecastSpec.js";
import { key, esc, rain, time } from "./format.js";
import { t } from "./i18n.js";
import {
  validNowcast,
  visibleNowcastRows,
  NOWCAST_INTERVAL,
} from "../weather/nowcast.js";

function content() {
  const entry = state.nowcast;
  const data =
    entry?.location &&
    key(entry.location) === key(state.location) &&
    validNowcast(entry.data, state.location)
      ? entry.data
      : null;
  const rows = data ? visibleNowcastRows(data) : [];
  const stale =
    data &&
    (Date.now() / 1000 - data.referenceTime > 30 * 60 ||
      entry.failed ||
      !navigator.onLine);
  return (
    '<div class="sectionhead"><h2>' +
    t("nowcast.title") +
    '</h2><span class="tag">INCA</span></div><p class="muted">' +
    t("nowcast.description") +
    "</p>" +
    (data
      ? '<p class="footnote">' +
        esc(
          t("nowcast.issued", {
            time: time(data.referenceTime, {
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            }),
          }),
        ) +
        "</p>"
      : "") +
    '<p role="status">' +
    t(
      entry?.busy
        ? "nowcast.loading"
        : !rows.some((row) => Number.isFinite(row.precipitation))
          ? "nowcast.unavailable"
          : stale
            ? "nowcast.stale"
            : "nowcast.ready",
    ) +
    "</p>" +
    (rows.length
      ? '<div class="hourstrip" data-nowcast-rows>' +
        rows
          .map(
            (row) =>
              '<div class="hour"><small>' +
              esc(time(row.time - NOWCAST_INTERVAL)) +
              "–" +
              esc(time(row.time)) +
              '</small><strong class="blue">' +
              esc(rain(row.precipitation)) +
              "</strong></div>",
          )
          .join("") +
        "</div>"
      : "") +
    '<p class="footnote">' +
    t("nowcast.interval") +
    ' <a href="https://data.hub.geosphere.at/dataset/nowcast-v1-15min-1km" target="_blank" rel="noreferrer">GeoSphere Austria · CC BY 4.0</a></p>'
  );
}
export function nowcastCard() {
  return regionalLocation(state.location)
    ? '<section class="card" id="nowcastCard">' + content() + "</section>"
    : "";
}
export function updateNowcastCard() {
  const target = document.getElementById("nowcastCard");
  if (target && regionalLocation(state.location)) target.innerHTML = content();
}
