const finite = Number.isFinite;
export const NOWCAST_INTERVAL = 15 * 60;
export function nearGridPoint(coordinates, location) {
  return (
    Array.isArray(coordinates) &&
    finite(coordinates[0]) &&
    finite(coordinates[1]) &&
    Math.abs(coordinates[1] - location.latitude) <= 0.03 &&
    Math.abs(coordinates[0] - location.longitude) <= 0.04
  );
}
export function normalizeNowcast(raw, location, now = Date.now()) {
  const referenceTime = Date.parse(raw?.reference_time) / 1000;
  const feature = raw?.features?.[0];
  const parameter = feature?.properties?.parameters?.rr;
  if (
    !finite(referenceTime) ||
    referenceTime > now / 1000 + 300 ||
    !nearGridPoint(feature?.geometry?.coordinates, location) ||
    !["kg m-2", "mm"].includes(parameter?.unit) ||
    !Array.isArray(raw?.timestamps) ||
    !Array.isArray(parameter?.data) ||
    raw.timestamps.length !== parameter.data.length
  )
    throw Error("Invalid INCA response");
  const values = new Map();
  raw.timestamps.forEach((timestamp, index) => {
    const time = Date.parse(timestamp) / 1000;
    if (
      !finite(time) ||
      time < referenceTime ||
      time > referenceTime + 3 * 3600 ||
      (time - referenceTime) % NOWCAST_INTERVAL !== 0 ||
      values.has(time)
    )
      throw Error("Invalid INCA timestamp");
    const value = parameter.data[index];
    values.set(time, finite(value) && value >= 0 ? value : null);
  });
  // The API can omit intervals already in the past. Preserve gaps explicitly.
  const rows = Array.from({ length: 12 }, (_, i) => {
    const time = referenceTime + (i + 1) * NOWCAST_INTERVAL;
    return { time, precipitation: values.get(time) ?? null };
  });
  if (!rows.some((row) => finite(row.precipitation)))
    throw Error("INCA forecast unavailable");
  return { location, savedAt: now, referenceTime, rows };
}
export function validNowcast(data, location, now = Date.now()) {
  return !!(
    data &&
    data.location &&
    data.location.latitude === location.latitude &&
    data.location.longitude === location.longitude &&
    finite(data.savedAt) &&
    data.savedAt <= now + 60000 &&
    finite(data.referenceTime) &&
    data.referenceTime <= now / 1000 + 300 &&
    Array.isArray(data.rows) &&
    data.rows.length > 0 &&
    data.rows.length <= 12 &&
    data.rows.every(
      (row, i) =>
        row &&
        row.time === data.referenceTime + (i + 1) * NOWCAST_INTERVAL &&
        (row.precipitation === null ||
          (finite(row.precipitation) && row.precipitation >= 0)),
    )
  );
}
export function visibleNowcastRows(data, now = Date.now()) {
  return data.rows.filter((row) => row.time > now / 1000);
}
