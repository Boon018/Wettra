import { updateNowcastCard } from "./ui/nowcastView.js";
import { loadNowcast } from "./api/nowcast.js";
import { state, DEFAULT, settings } from "./app/state.js";
import { render } from "./app/navigation.js";
import { selectLocation, gps } from "./app/location.js";
import { Store } from "./storage/storage.js";
import { $, key, dateKey, esc } from "./ui/format.js";
import { cacheReport, cacheDiagnostics, validCache } from "./storage/cache.js";
import { compareHistory, cachedHistory } from "./weather/history.js";
import { radar, radarImages } from "./ui/radarView.js";
import { normalizeRadar } from "./api/rainViewer.js";
import { score, saveSnapshots } from "./weather/modelScoring.js";
import { exportData } from "./ui/settingsView.js";
import { status, updated } from "./ui/status.js";
import { loadWeather } from "./weather/forecast.js";
import { normalize } from "./weather/normalize.js";
import { consensus, weightedMedian, daily } from "./weather/consensus.js";
import { Provider } from "./api/openMeteo.js";
import { hourstrip } from "./ui/components.js";
import { showLocationHelp, closeLocationHelp } from "./ui/locationHelp.js";
import { linkedLocation } from "./app/deepLink.js";
import { copyWidgetConfig } from "./ui/widgetSettings.js";
import { localizeDOM, watchLocalization, t } from "./ui/i18n.js";
localizeDOM(document.body);
watchLocalization();
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.view) {
    state.view = b.dataset.view;
    render();
    window.scrollTo(0, 0);
  }
  if (b.dataset.search !== undefined)
    selectLocation(state.search[+b.dataset.search]);
  if (b.dataset.fav !== undefined)
    selectLocation(Store.get("favorites", [])[+b.dataset.fav]);
  if (b.dataset.delete !== undefined) {
    const fav = Store.get("favorites", []);
    fav.splice(+b.dataset.delete, 1);
    Store.set("favorites", fav);
    render();
  }
  if (b.dataset.quick !== undefined)
    selectLocation(
      [
        { ...DEFAULT },
        {
          name: "Vienna",
          latitude: 48.2082,
          longitude: 16.3738,
          country: "Austria",
        },
      ][+b.dataset.quick],
    );
  const a = b.dataset.action;
  if (a === "copyWidget") copyWidgetConfig();
  if (a === "gps") gps();
  if (a === "locationHelp") showLocationHelp(state.gpsMessage || undefined);
  if (a === "retryGPS") gps();
  if (a === "closeLocationHelp") {
    closeLocationHelp();
    $("searchInput")?.focus();
  }
  if (a === "cacheTest") $("cacheReport").innerHTML = cacheReport();
  if (a === "favorite") {
    const fav = Store.get("favorites", []);
    if (!fav.some((l) => key(l) === key(state.location)))
      fav.push(state.location);
    Store.set("favorites", fav);
    render();
  }
  if (a === "compare") compareHistory();
  if (a === "radar" || a === "radarRefresh") radar();
  if (a === "closeRadar") {
    state.radarRequest++;
    state.radarBusy = false;
    state.view = "weather";
    render();
    window.scrollTo(0, 0);
  }
  if (a === "score") {
    b.disabled = true;
    score()
      .catch(() => {
        if ($("scoreMessage"))
          $("scoreMessage").textContent = "Evaluation unavailable. Try later.";
      })
      .finally(() => (b.disabled = false));
  }
  if (a === "default" || a === "lastLocation") {
    settings.defaultLocation = a === "default" ? state.location : null;
    Store.set("settings", settings);
    render();
  }
  if (a === "export") exportData();
  if (a === "clearCache") {
    Store.keys()
      .filter(
        (k) =>
          k.startsWith("forecast:") ||
          k.startsWith("history:") ||
          k.startsWith("warnings:") ||
          k.startsWith("nowcast:"),
      )
      .forEach((k) => Store.remove(k));
    state.nowcast = null;
    state.history = null;
    state.compare = null;
    status("Weather cache cleared. Current screen stays available.");
  }
  if (a === "clear" && confirm(t("dialog.eraseAll"))) {
    Store.clear();
    location.reload();
  }
});
$("gps").onclick = gps;
$("refresh").onclick = () => loadWeather(true);
window.addEventListener("offline", () => { updated(); updateNowcastCard(); });
window.addEventListener("online", () => {
  if (!state.busy) loadWeather();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !state.busy) loadWeather();
});
setInterval(() => {
  if (!document.hidden && state.view === "weather") loadNowcast({ ...state.location });
  if (
    !document.hidden &&
    !state.busy &&
    (!state.data || Date.now() - state.data.savedAt > settings.refresh * 60000)
  )
    loadWeather();
}, 60000);
if (
  new URLSearchParams(location.search).get("pwa") === "1" &&
  (location.protocol === "https:" ||
    (window.isSecureContext &&
      ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname))) &&
  "serviceWorker" in navigator
) {
  const link = document.createElement("link");
  link.rel = "manifest";
  link.href = "./manifest.webmanifest";
  document.head.append(link);
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() =>
      status("Offline installation unavailable; core app still works.", true),
    );
}
window.Alpen = {
  render,
  esc,
  normalize,
  consensus,
  weightedMedian,
  daily,
  Store,
  Provider,
  state,
  settings,
  loadWeather,
  cachedHistory,
  dateKey,
  saveSnapshots,
  cacheDiagnostics,
  validCache,
  radar,
  gps,
  selectLocation,
  hourstrip,
  radarImages,
  normalizeRadar,
};
if (!window.__ALPEN_TEST__) {
  const linked = linkedLocation(location.search);
  // An explicit widget link overrides this view, not persisted choices.
  if (linked) {
    state.location = linked;
    const clean = new URL(location.href);
    for (const key of ["lat", "lon", "name", "tz"])
      clean.searchParams.delete(key);
    try {
      history.replaceState(null, "", clean);
    } catch {}
  }
  loadWeather();
}
if (
  !window.__ALPEN_TEST__ &&
  new URLSearchParams(location.search).get("location-help") === "1"
)
  showLocationHelp();
