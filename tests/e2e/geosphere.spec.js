import { test, expect } from "@playwright/test";
import { providers, nowcastResponse } from "./fixtures.js";

test.beforeEach(async ({ page }) => providers(page));

test("INCA intervals, missing data, cache reuse, language and C-LAEF comparison", async ({
  page,
}) => {
  let requests = 0;
  await page.route("https://dataset.api.hub.geosphere.at/**", (route) => {
    requests++;
    return route.fulfill({ json: nowcastResponse() });
  });
  await page.goto("./");
  await expect(page.locator("#nowcastCard [data-nowcast-rows]")).toBeVisible();
  await expect(page.locator("#nowcastCard")).toContainText("0.2 mm");
  await expect(page.locator("#nowcastCard")).toContainText("—");
  await expect(page.locator(".temperature")).toHaveText("12°");
  await page.reload();
  await expect(page.locator("#nowcastCard [data-nowcast-rows]")).toBeVisible();
  expect(requests).toBe(1);
  await page.locator('#nav [data-view="models"]').click();
  const card = page
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: "GeoSphere C-LAEF", exact: true }),
    });
  await expect(card).toContainText("Comparison model");
  await expect(card).toContainText("12°");
  const journal = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("alpen.v1.snapshots:47.071,15.440")),
  );
  expect(journal[0].models.map((model) => model.id)).toContain(
    "geosphere_claef_austria",
  );
  await page.locator('#nav [data-view="settings"]').click();
  await page.locator("#language").selectOption("de");
  await page.locator('#nav [data-view="weather"]').click();
  await expect(page.locator("#nowcastCard")).toContainText(
    "Niederschlag in den nächsten Stunden",
  );
  await expect(page.locator("#nowcastCard")).toContainText("0,2 mm");
  await expect(page.locator('[data-metric="model-spread"]')).toContainText(
    "3 Modelle",
  );
});

test("C-LAEF extremes remain a comparison and optional provider failures preserve weather", async ({
  page,
}) => {
  await providers(page, (data, url) => {
    if (url.searchParams.get("models") === "geosphere_claef_austria") {
      data.hourly.temperature_2m.fill(60);
      data.hourly.precipitation.fill(100);
    }
    return data;
  });
  await page.goto("./");
  await expect(page.locator(".temperature")).toHaveText("12°");
  await expect(page.locator(".hourstrip").first()).toContainText("2.5 mm/h");
  await expect(page.locator('[data-metric="model-spread"]')).toContainText(
    "3 models",
  );
  await page.route("https://dataset.api.hub.geosphere.at/**", (route) =>
    route.abort(),
  );
  await page.route("https://api.open-meteo.com/**", (route) => {
    if (
      new URL(route.request().url()).searchParams.get("models") ===
      "geosphere_claef_austria"
    )
      return route.abort();
    return route.fallback();
  });
  await page.locator("#refresh").click();
  await expect(page.locator("#refresh")).toBeEnabled();
  await expect(page.locator(".temperature")).toHaveText("12°");
  await expect(page.locator("#nowcastCard")).toContainText("Saved forecast");
  await expect(page.locator("#status")).not.toContainText("unavailable");
});

test("late INCA response cannot replace a newly selected location or a newer forecast", async ({
  page,
}) => {
  let release;
  let started;
  const requested = new Promise((resolve) => {
    started = resolve;
  });
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("https://dataset.api.hub.geosphere.at/**", async (route) => {
    const [lat, lon] = new URL(route.request().url()).searchParams
      .get("lat_lon")
      .split(",")
      .map(Number);
    if (lat < 48) {
      started();
      await held;
    }
    await route.fulfill({ json: nowcastResponse([lat, lon]) });
  });
  await page.goto("./");
  await requested;
  await page.locator('#nav [data-view="locations"]').click();
  await page.locator('[data-quick="1"]').click();
  await expect(page.locator("#locationTitle")).toHaveText("Vienna");
  await expect(page.locator("#nowcastCard [data-nowcast-rows]")).toBeVisible();
  release();
  await expect
    .poll(() =>
      page.evaluate(() => window.Alpen.state.nowcast.location.latitude),
    )
    .toBe(48.2082);
  await page.route("https://dataset.api.hub.geosphere.at/**", (route) =>
    route.fulfill({
      json: nowcastResponse(
        [48.2082, 16.3738],
        Date.now() - 4 * 3600000 - (Date.now() % 900000),
      ),
    }),
  );
  await page.locator("#refresh").click();
  await expect(page.locator("#nowcastCard [role=status]")).toHaveText(
    "Saved forecast – may be outdated.",
  );
  await expect(page.locator("#nowcastCard [data-nowcast-rows]")).toBeVisible();
});

test("expired INCA forecasts hide their intervals and other regions skip regional requests", async ({
  page,
}) => {
  let requests = 0;
  await page.route("https://dataset.api.hub.geosphere.at/**", (route) => {
    requests++;
    return route.fulfill({
      json: nowcastResponse(
        undefined,
        Math.floor(Date.now() / 900000) * 900000 - 4 * 3600000,
      ),
    });
  });
  await page.goto("./");
  await expect(page.locator("#nowcastCard [role=status]")).toHaveText(
    "No valid short-term data currently available.",
  );
  await expect(page.locator("#nowcastCard [data-nowcast-rows]")).toHaveCount(0);
  await expect(page.locator(".temperature")).toHaveText("12°");
  await page.evaluate(() =>
    window.Alpen.selectLocation({
      name: "London",
      latitude: 51.5,
      longitude: -0.1,
    }),
  );
  await expect(page.locator("#locationTitle")).toHaveText("London");
  await expect(page.locator(".temperature")).toHaveText("12°");
  await expect(page.locator("#refresh")).toBeEnabled();
  await expect(page.locator("#nowcastCard")).toHaveCount(0);
  expect(requests).toBe(1);
  expect(
    await page.evaluate(() =>
      window.Alpen.state.data.models.map((model) => model.id),
    ),
  ).not.toContain("geosphere_claef_austria");
});
