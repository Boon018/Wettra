import { json } from "./http.js";
import { regionalLocation } from "./forecastSpec.js";
import { state } from "../app/state.js";
import { Store } from "../storage/storage.js";
import { key } from "../ui/format.js";
import { prune } from "../storage/cache.js";
import {
  normalizeNowcast,
  validNowcast,
  visibleNowcastRows,
} from "../weather/nowcast.js";
import { updateNowcastCard } from "../ui/nowcastView.js";

export async function loadNowcast(location, force = false) {
  const cacheKey = "nowcast:" + key(location);
  const cached = Store.get(cacheKey);
  const data = validNowcast(cached, location) ? cached : null;
  const previous = state.nowcast;
  const sameLocation =
    previous?.location?.latitude === location.latitude &&
    previous?.location?.longitude === location.longitude;
  state.nowcast = {
    location,
    data,
    busy: false,
    failed: sameLocation && previous.failed,
  };
  if (!regionalLocation(location) || !navigator.onLine) {
    updateNowcastCard();
    return;
  }
  if (
    sameLocation &&
    (previous.busy || (!force && Date.now() - previous.attemptedAt < 5 * 60000))
  ) {
    state.nowcast = previous;
    updateNowcastCard();
    return;
  }
  if (
    !force &&
    !state.nowcast.failed &&
    data &&
    Date.now() - data.savedAt < 15 * 60000 &&
    Date.now() / 1000 - data.referenceTime < 30 * 60 &&
    visibleNowcastRows(data).length
  ) {
    updateNowcastCard();
    return;
  }
  const entry = state.nowcast;
  entry.busy = true;
  entry.attemptedAt = Date.now();
  updateNowcastCard();
  try {
    const raw = await json(
      "https://dataset.api.hub.geosphere.at/v1/timeseries/forecast/nowcast-v1-15min-1km",
      {
        parameters: "rr",
        lat_lon: location.latitude + "," + location.longitude,
      },
    );
    const result = normalizeNowcast(raw, location);
    if (data && result.referenceTime < data.referenceTime)
      throw Error("Older INCA run received");
    if (state.nowcast !== entry) return;
    entry.data = result;
    Store.set(cacheKey, result);
    prune("nowcast:", 8);
  } catch {
    if (state.nowcast === entry) entry.failed = true;
  } finally {
    entry.busy = false;
    if (state.nowcast === entry) updateNowcastCard();
  }
}
