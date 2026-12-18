import { test, expect } from "@playwright/test";
import { providers } from "./fixtures.js";

test("probabilities agree across forecast, model table, cache and journal", async ({
  page,
}) => {
  const sources = { icon_seamless: 20, ecmwf_ifs025: 50, gfs_seamless: 80 };
  await providers(page, (data, url) => {
    const id = url.searchParams.get("models");
    const hourly = data.hourly;
    const chance = hourly.precipitation_probability;
    chance.fill(id === "best_match" ? 98 : (sources[id] ?? 99));
    for (let i = 0; i < chance.length; i++) {
      if (i % 2 === 1 && id !== "best_match") chance[i] = null;
    }
    return data;
  });
  await page.goto("./");
  await expect(page.locator(".hourstrip .hour").first()).toContainText(
    "50% chance",
  );
  await expect(page.locator(".hourstrip .wi").first()).toHaveText("☁️");
  await expect(page.locator(".hourstrip .wi").nth(1)).toHaveText("🌧️");
  await expect(page.getByText("This hour · 3 ensembles")).toBeVisible();
  await page.locator('#nav [data-view="models"]').click();
  const rows = page.locator("[data-probabilities] tbody tr");
  await expect(rows).toHaveCount(24);
  await expect(rows.first().locator("td").nth(4)).toHaveText("50%");
  await expect(rows.nth(1).locator("td").nth(4)).toHaveText("98% *");
  for (const [i, p] of Object.values(sources).entries())
    await expect(
      rows
        .first()
        .locator("td")
        .nth(i + 1),
    ).toHaveText(p + "%");
  const keys = await page.evaluate(() =>
    Object.keys(
      JSON.parse(localStorage.getItem("alpen.v1.journal:47.071,15.440"))[0]
        .probabilities,
    ),
  );
  expect(keys.sort()).toEqual([...Object.keys(sources), "best_match"].sort());
  await page.reload();
  await page.locator('#nav [data-view="settings"]').click();
  await page.locator("#language").selectOption("de");
  await page.locator('#nav [data-view="models"]').click();
  await page.setViewportSize({width:320,height:680});
  await expect(page.locator("[data-probabilities] h2")).toContainText(
    "Chance auf Niederschlag",
  );
  await expect(rows.first().locator("td").nth(4)).toHaveText("50%");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("Brier scores work without C-LAEF, exclude missing hours and persist", async ({
  page,
}) => {
  await providers(page);
  await page.addInitScript(() => {
    const issued =
      Math.floor((Date.now() - 26 * 86400000) / 86400000) * 86400000;
    const probabilities = {
      icon_seamless: [0],
      ecmwf_ifs025: [50],
      gfs_seamless: [100],
    };
    probabilities.gfs_seamless[240] = 80;
    const k = "alpen.v1.journal:47.071,15.440";
    if (!localStorage.getItem(k))
      localStorage.setItem(
        k,
        JSON.stringify([{ schema: 2, issued, models: [], probabilities }]),
      );
  });
  await page.route("https://archive-api.open-meteo.com/**", (route) => {
    const date = new URL(route.request().url()).searchParams.get("start_date");
    const time = Date.parse(date + "T00:00:00Z") / 1000;
    return route.fulfill({
      json: {
        hourly: { time: [time], temperature_2m: [4], precipitation: [0.3] },
      },
    });
  });
  await page.goto("./");
  await expect(page.locator(".temperature")).toBeVisible();
  await page.locator('#nav [data-view="models"]').click();
  await page.locator('[data-action="score"]').click();
  const table = page.locator("[data-brier]");
  await expect(table).toContainText("0.250");
  await expect(table).toContainText("240–384 h");
  await page.reload();
  await page.locator('#nav [data-view="models"]').click();
  await expect(table).toContainText("0.040");
});
