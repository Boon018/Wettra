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
  await expect(card).toContainText("Provisional 75%");
  await expect(card).toContainText("12°");
  const journal = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("alpen.v1.journal:47.071,15.440")),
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
    "4 Modelle",
  );
});

test("C-LAEF receives the provisional weight and optional provider failures preserve weather", async ({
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
  await expect(page.locator(".hourstrip").first()).toContainText("100.0 mm/h");
  await expect(page.locator('[data-metric="model-spread"]')).toContainText(
    "4 models",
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

test('mature compact journal compares matching hours and survives reload', async ({page}) => {
  await page.addInitScript(() => {
    const issued=Math.floor((Date.now()-12*86400000)/86400000)*86400000;
    const models=['icon_seamless','ecmwf_ifs025','gfs_seamless','geosphere_claef_austria'].map((id,i)=>({id,rows:[0,6,24,47].map(h=>[issued/1000+h*3600,i===3?20:10,i===3?2:0,10,20,1000,30])}));
    localStorage.setItem('alpen.v1.journal:47.071,15.440',JSON.stringify([{schema:2,issued,bucket:Math.floor(issued/21600000),models}]));
  });
  await page.route('https://archive-api.open-meteo.com/**',route=>{
    const date=new URL(route.request().url()).searchParams.get('start_date');
    const start=Date.parse(date+'T00:00:00Z')/1000;
    return route.fulfill({json:{timezone:'UTC',hourly:{time:Array.from({length:24},(_,i)=>start+i*3600),temperature_2m:Array(24).fill(10),precipitation:Array(24).fill(0),wind_speed_10m:Array(24).fill(10)}}});
  });
  await page.goto('./');
  await expect(page.locator('.temperature')).toBeVisible();
  await page.locator('#nav [data-view="models"]').click();
  await page.locator('[data-action="score"]').click();
  await expect(page.locator('#scoreMessage')).toContainText('75 %');
  const result=await page.evaluate(()=>JSON.parse(localStorage.getItem('alpen.v1.verification:47.071,15.440')));
  expect(result.bands['0–6'].temperature_2m.calibration['0.75'].absolute).toBe(7.5);
  expect(result.bands['0–6'].precipitation.calibration['0.75'].falseAlarms).toBe(1);
  expect(result.bands['24–48'].temperature_2m.validation['0'].n).toBe(2);
  await page.reload();
  await page.locator('#nav [data-view="models"]').click();
  await expect(page.locator('#scoreMessage')).toContainText('75 %');
  await page.locator('#nav [data-view="settings"]').click();
  await page.locator('#language').selectOption('de');
  await page.locator('#nav [data-view="models"]').click();
  await expect(page.locator('#scoreMessage')).toContainText('Mittlerer absoluter Fehler');
  await expect(page.locator('#scoreMessage')).toContainText('Späterer Prüfzeitraum');
});
