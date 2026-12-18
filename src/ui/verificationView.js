import { brierHTML } from "./probabilityView.js";
import { t } from "./i18n.js";
import { esc, fmt } from "./format.js";
import { HORIZONS, METRICS, SHARES } from "../weather/verification.js";
const units = ["°C", "mm", "km/h", "km/h"];
export function verificationHTML(result) {
  if (!result || result.schema !== 2 || !result.bands) return "";
  let html = '<p class="footnote">' + esc(t("verification.method")) + "</p>";
  html +=
    "<p>" +
    esc(
      t("verification.split", {
        date: result.splitAt || "—",
        failed: result.failedDays || 0,
      }),
    ) +
    "</p>";
  const probability = brierHTML(result.brier);
  html = probability + html;
  let count = 0;
  for (const band of HORIZONS)
    for (const [i, metric] of METRICS.entries()) {
      const group = result.bands[band]?.[metric];
      if (!group) continue;
      count++;
      html +=
        "<h3>" + esc(t("verification." + metric)) + " · " + band + " h</h3>";
      for (const partition of ["calibration", "validation"]) {
        html +=
          "<h4>" +
          esc(t("verification." + partition)) +
          '</h4><div class="scroll"><table><thead><tr>';
        for (const key of [
          "share",
          "hours",
          "days",
          "mae",
          "bias",
          ...(metric === "precipitation"
            ? ["hits", "misses", "falseAlarms"]
            : []),
        ])
          html += "<th>" + esc(t("verification." + key)) + "</th>";
        html += "</tr></thead><tbody>";
        for (const share of SHARES) {
          const s = group[partition]?.[String(share)];
          if (!s?.n) continue;
          html +=
            "<tr><td>" +
            share * 100 +
            " %</td><td>" +
            s.n +
            "</td><td>" +
            s.days.length +
            "</td><td>" +
            fmt(s.absolute / s.n, 2) +
            " " +
            units[i] +
            "</td><td>" +
            fmt(s.signed / s.n, 2) +
            " " +
            units[i] +
            "</td>";
          if (metric === "precipitation")
            html +=
              "<td>" +
              s.hits +
              "</td><td>" +
              s.misses +
              "</td><td>" +
              s.falseAlarms +
              "</td>";
          html += "</tr>";
        }
        html += "</tbody></table></div>";
      }
    }
  return html + (count || probability ? "" : "<p>" + esc(t("verification.noPairs")) + "</p>");
}
