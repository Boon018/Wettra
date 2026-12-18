import { chanceHours } from "./probabilityJournal.js";
import { key, time, esc, fmt, $, dateKey, finite } from "../ui/format.js";
import { Store } from "../storage/storage.js";
import { CORE } from "../api/openMeteo.js";
import { state } from "../app/state.js";
import { cachedHistory } from "./history.js";
import {
  snapshot,
  JOURNAL_DAYS,
  JOURNAL_LIMIT,
  evaluate,
  unpackRow,
} from "./verification.js";
import { t } from "../ui/i18n.js";
import { verificationHTML } from "../ui/verificationView.js";
export function readSnapshots(l) {
  const combined = [
    ...Store.get("snapshots:" + key(l), []),
    ...Store.get("journal:" + key(l), []),
  ];
  return [
    ...new Map(
      combined.map((s) => [Math.floor(s.issued / 21600000), s]),
    ).values(),
  ];
}
export function saveSnapshots(l, models, issued, base) {
  const k = "journal:" + key(l),
    old = Store.get(k, []);
  if (old.some((x) => x.bucket === Math.floor(issued / 21600000))) return;
  // Compact only new records. Legacy records remain readable without migration.
  const next = [...old, snapshot(models, issued, base)]
    .filter((x) => x.issued > issued - JOURNAL_DAYS * 86400000)
    .slice(-JOURNAL_LIMIT);
  return Store.set(k, next);
}
export function scoresHTML(s) {
  return (
    '<p class="footnote">ERA5 proxy · 24–48h lead · evaluated ' +
    esc(
      time(s.savedAt / 1000, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }),
    ) +
    '. Native metric units.</p><div class="scroll"><table><tr><th>Model</th><th>N temp</th><th>Temp MAE °C</th><th>Rain MAE mm</th><th>Wet/dry %</th><th>Wind MAE km/h</th><th>Pressure MAE hPa</th></tr>' +
    Object.entries(s.models)
      .map(
        ([id, m]) =>
          "<tr><td>" +
          esc(id) +
          "</td><td>" +
          m.temperature_2m.n +
          "</td><td>" +
          fmt(m.temperature_2m.sum / m.temperature_2m.n, 2) +
          "</td><td>" +
          fmt(m.precipitation.sum / m.precipitation.n, 2) +
          "</td><td>" +
          fmt(m.events.n ? (100 * m.events.correct) / m.events.n : null) +
          "</td><td>" +
          fmt(m.wind_speed_10m.sum / m.wind_speed_10m.n, 2) +
          "</td><td>" +
          fmt(m.pressure_msl.sum / m.pressure_msl.n, 2) +
          "</td></tr>",
      )
      .join("") +
    "</table></div>"
  );
}
export async function score() {
  const target = $("scoreMessage"),
    l = { ...state.location },
    seq = state.seq;
  const eligible = readSnapshots(l).filter(
    (s) => s.issued < Date.now() - 9 * 86400000,
  );
  if (!eligible.length) {
    target.textContent = t("verification.wait");
    return;
  }
  target.textContent = t("verification.loading");
  const current = () =>
    seq === state.seq &&
    state.view === "models" &&
    $("scoreMessage") === target;
  // Long-range targets mature later than the original 48-hour journal.
  // Never query future dates or let them displace mature reference days.
  const cutoff = Date.now() / 1000 - 7 * 86400;
  const times = new Set();
  for (const s of eligible) {
    for (const m of s.models)
      for (const row of m.rows) times.add(unpackRow(row).time);
    for (const { time } of chanceHours(s)) times.add(time);
  }
  const dates = [...new Set([...times].filter(time => time <= cutoff)
    .map(time => dateKey(time)))].sort();
  const observations = [];
  // Bounded per invocation; cached dates are reused. The selected window is explicit.
  const selected = dates.slice(-30);
  let failedDays = 0;
  for (const date of selected) {
    if (!current()) return;
    try {
      observations.push(...(await cachedHistory(l, date)).rows);
    } catch {
      failedDays++;
    }
  }
  if (!current()) return;
  const out = evaluate(eligible, observations.filter(row => row.time <= cutoff));
  out.failedDays = failedDays;
  out.requestedDays = selected.length;
  Store.set("verification:" + key(l), out);
  target.innerHTML = verificationHTML(out);
}
