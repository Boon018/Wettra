const point = {
  name: "Graz",
  latitude: 47.0707,
  longitude: 15.4395,
  timezone: "Europe/Vienna",
};
const time = Math.floor(Date.now() / 3600000) * 3600;
function forecast() {
  return {
    timezone: "Europe/Vienna",
    current: { time, temperature_2m: 12, weather_code: 61 },
    hourly: {
      time: Array.from({ length: 384 }, (_, i) => time + i * 3600),
      temperature_2m: Array(384).fill(12),
      precipitation: Array(384).fill(2.5),
      precipitation_probability: Array(384).fill(70),
      weather_code: Array(384).fill(61),
    },
  };
}
function history() {
  return {
    timezone: "Europe/Vienna",
    hourly: {
      time: Array.from({ length: 24 }, (_, i) => time + i * 3600),
      temperature_2m: Array(24).fill(12),
      precipitation: Array(24).fill(2.5),
      precipitation_probability: Array(24).fill(70),
      weather_code: Array(24).fill(61),
    },
  };
}
export async function providers(page, adjustForecast = (data) => data) {
  // Existing functional UI tests use their original English assertions. A
  // dedicated locale suite separately verifies Wettra's German first-run UI.
  await page.addInitScript(() => {
    const key = "alpen.v1.settings";
    const settings = JSON.parse(localStorage.getItem(key) || "{}");
    if (!settings.language) {
      settings.language = "en";
      localStorage.setItem(key, JSON.stringify(settings));
    }
  });
  await mockProviderResponses(page, adjustForecast);
}

export async function mockProviderResponses(page, adjustForecast = (data) => data) {
  await page.route("https://**/*", async (route) => {
    const u = new URL(route.request().url());
    let body;
    if (u.hostname === "archive-api.open-meteo.com") body = history();
    else if (u.hostname === "dataset.api.hub.geosphere.at") body = nowcastResponse(u.searchParams.get("lat_lon").split(",").map(Number));
    else if (u.hostname.includes("open-meteo"))
      body = u.hostname.includes("geocoding")
        ? {
            results: [
              { name: "Vienna", latitude: 48.2082, longitude: 16.3738 },
            ],
          }
        : { latitude: Number(u.searchParams.get("latitude")), longitude: Number(u.searchParams.get("longitude")), ...adjustForecast(forecast(), u) };
    else if (u.hostname.includes("warnungen"))
      body = {
        properties: {
          warnings: [],
          location: { properties: { name: "Graz" } },
        },
      };
    else if (u.hostname === "api.rainviewer.com")
      body = {
        host: "https://tilecache.rainviewer.com",
        radar: {
          past: [0, 1, 2].map((i) => ({
            time: time - 1200 + i * 600,
            path: "/v2/radar/frame" + i,
          })),
        },
      };
    else if (u.pathname.endsWith(".png"))
      return route.fulfill({
        contentType: "image/svg+xml",
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#a2c9c8"/></svg>`,
      });
    else return route.abort();
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}


export function nowcastResponse([latitude, longitude] = [47.0707, 15.4395], referenceTime = Math.floor(Date.now() / 900000) * 900000) {
  return {
    reference_time: new Date(referenceTime).toISOString(),
    timestamps: Array.from({ length: 13 }, (_, i) => new Date(referenceTime + i * 900000).toISOString()),
    features: [{
      geometry: { type: "Point", coordinates: [longitude, latitude] },
      properties: { parameters: { rr: { unit: "kg m-2", data: [0, 0, 0.2, null, 0.4, ...Array(8).fill(0)] } } },
    }],
  };
}
