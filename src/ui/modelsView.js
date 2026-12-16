import { CLAEF, regionalLocation } from "../api/forecastSpec.js";
import { t } from "./i18n.js";
import { state } from "../app/state.js";
import { upcoming, metric } from "./components.js";
import { Store } from "../storage/storage.js";
import { key, time, temp, rain, wind } from "./format.js";
import { MODELS } from "../api/openMeteo.js";
import { verificationHTML } from "./verificationView.js";
import { scoresHTML, readSnapshots } from "../weather/modelScoring.js";
export function modelView() {
  const visibleModels = [
    ...MODELS,
    ...(regionalLocation(state.location) ? [CLAEF] : []),
  ];
  const d = state.data,
    h = upcoming()[0],
    snaps = readSnapshots(state.location),
    scores = Store.get("scores:" + key(state.location)),
    verification = Store.get("verification:" + key(state.location));
  return (
    '<h2 class="headline">Behind the forecast</h2><section class="card"><h3>Regional detail. Global perspective.</h3><p class="muted">' +
    t("verification.weights") +
    '</p><p class="footnote">This is an experimental heuristic, not a proven improvement over any provider. Alpine terrain and thunderstorms can differ sharply within one model grid cell.</p></section>' +
    visibleModels
      .map((m) => {
        const model = d?.models.find((x) => x.id === m.id),
          r = model?.rows.find((x) => x.time === h?.time);
        return (
          '<section class="card"><div class="sectionhead"><h2>' +
          m.name +
          '</h2><span class="pill">' +
          (m.regional
            ? t(model ? "geosphere.comparison" : "geosphere.unavailable")
            : model
              ? "Available"
              : "Unavailable") +
          '</span></div><p class="muted">' +
          (m.regional ? t(m.detail) : m.detail) +
          '</p><div class="grid" style="margin-top:16px">' +
          metric("Next hour", temp(r?.temperature_2m)) +
          metric("Precipitation", rain(r?.precipitation)) +
          metric("Wind", wind(r?.wind_speed_10m)) +
          '</div><p class="footnote">Retrieved ' +
          (d ? time(d.savedAt / 1000) : "—") +
          (m.regional
            ? " · " + t("geosphere.shadow") + "</p></section>"
            : " · Only non-null hours contribute.</p></section>")
        );
      })
      .join("") +
    (d
      ? '<section class="card"><h2>Next 24 hours · temperature</h2><div class="scroll"><table><thead><tr><th>Hour</th>' +
        visibleModels.map((m) => "<th>" + m.name + "</th>").join("") +
        "<th>Consensus</th></tr></thead><tbody>" +
        upcoming()
          .slice(0, 24)
          .map(
            (r) =>
              "<tr><td>" +
              time(r.time) +
              "</td>" +
              visibleModels
                .map(
                  (m) =>
                    "<td>" +
                    temp(
                      d.models
                        .find((x) => x.id === m.id)
                        ?.rows.find((x) => x.time === r.time)?.temperature_2m,
                    ) +
                    "</td>",
                )
                .join("") +
              "<td>" +
              temp(r.temperature_2m) +
              "</td></tr>",
          )
          .join("") +
        "</tbody></table></div></section>"
      : "") +
    '<section class="card stack"><h2>How consensus works</h2><p>Temperature, pressure, wind speed and cloud cover use lead-time-weighted means. Hourly precipitation and gusts use weighted medians to limit single-model outliers. This can miss extremes; use official warnings for hazards.</p><p>Precipitation probability, weather icons, feels-like, humidity, direction, rain/snow split, UV and visibility come from Best Match. These fields are not recomputed from the consensus and may differ. Current weather is a model estimate from Best Match, not a weather station.</p><p>Best Match is never an additional consensus vote. When all explicit models lack a variable, Best Match fills the gap. Daily totals and highs/lows are calculated from hourly consensus; daily precipitation chance is the highest hourly probability.</p><p>' +
    t("verification.weightDetails") +
    '</p><p class="footnote">Retrieval time is not model initialization time. The free forecast response does not expose a reliable run timestamp.</p></section><section class="card stack"><h2>Local forecast journal</h2><p>' +
    snaps.length +
    " " +
    t("verification.retention") +
    '</p><button data-action="score">Evaluate mature forecasts</button><div id="scoreMessage">' +
    (verification?.schema === 2
      ? verificationHTML(verification)
      : scores
        ? scoresHTML(scores)
        : '<p class="footnote">' + t("verification.wait") + "</p>") +
    "</div></section>"
  );
}
