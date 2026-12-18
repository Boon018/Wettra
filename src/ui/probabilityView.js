import { MODELS, PROBABILITY_MODELS } from "../api/forecastSpec.js";
import { validChance } from "../weather/probability.js";
import { PROBABILITY_BANDS } from "../weather/probabilityJournal.js";
import { fmt, time, esc } from "./format.js";
import { t } from "./i18n.js";

export function chanceText(p) {
  return validChance(p) ? fmt(p) + "%" : "—";
}

export function chanceSource(row) {
  if (!validChance(row?.precipitation_probability)) return t("prob.missing");
  const count = row.probabilitySources;
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > PROBABILITY_MODELS.length
  )
    return t("prob.fallback");
  return t(count === 1 ? "prob.one" : "prob.many", { count });
}

const models = MODELS.filter((m) => PROBABILITY_MODELS.includes(m.id));
export function chanceTable(data, rows) {
  if (!rows.length) return "";
  const maps = models.map(
    (m) =>
      new Map(
        data.models
          .find((model) => model.id === m.id)
          ?.rows.map((r) => [r.time, r.precipitation_probability]) || [],
      ),
  );
  return (
    '<section class="card" data-probabilities><h2>' +
    t("prob.title") +
    '</h2><p class="footnote">' +
    t("prob.method") +
    '</p><div class="scroll"><table><thead><tr><th>Hour</th>' +
    models.map((m) => "<th>" + m.name + "</th>").join("") +
    "<th>" +
    t("prob.blend") +
    "</th></tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr><td>" +
          time(row.time) +
          "</td>" +
          maps
            .map((map) => "<td>" + chanceText(map.get(row.time)) + "</td>")
            .join("") +
          "<td>" +
          chanceText(row.precipitation_probability) +
          (validChance(row.precipitation_probability) && !row.probabilitySources
            ? " *"
            : "") +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div></section>"
  );
}

export function brierHTML(bands) {
  let html = "";
  for (const band of PROBABILITY_BANDS) {
    const group = bands?.[band];
    if (!group) continue;
    let rows = "";
    for (const { id, name } of [
      ...models,
      { id: "best_match", name: "Best Match" },
      { id: "blend", name: t("prob.blend") },
    ]) {
      const s = group[id];
      if (
        !Number.isSafeInteger(s?.n) ||
        s.n <= 0 ||
        ![s.squared, s.paired].every(
          (x) => Number.isFinite(x) && x >= 0 && x <= s.n,
        )
      )
        continue;
      rows +=
        "<tr><td>" +
        esc(name) +
        "</td><td>" +
        s.n +
        "</td><td>" +
        fmt(s.squared / s.n, 3) +
        "</td><td>" +
        (id === "blend" ? "—" : fmt(s.paired / s.n, 3)) +
        "</td></tr>";
    }
    if (rows)
      html +=
        "<h4>" +
        band +
        ' h</h4><div class="scroll"><table><thead><tr>' +
        ["prob.model", "verification.hours", "prob.score", "prob.paired"]
          .map((k) => "<th>" + t(k) + "</th>")
          .join("") +
        "</tr></thead><tbody>" +
        rows +
        "</tbody></table></div>";
  }
  return html
    ? "<section data-brier><h3>" +
        t("prob.score") +
        '</h3><p class="footnote">' +
        t("prob.explain") +
        "</p>" +
        html +
        "</section>"
    : "";
}
