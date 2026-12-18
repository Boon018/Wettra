import {test,expect} from '@playwright/test';
import {providers} from './fixtures.js';
for(const [name,amount,probability,current,expected,code=61] of [
  ['thunderstorm at zero percent',0,0,'⛈️','☁️',95],
  ['hail at 16 percent',0,16,'⛈️','☁️',96],
  ['heavy hail at 50 percent',1,50,'⛈️','☁️',99],
  ['heavy hail at 51 percent',1,51,'⛈️','⛈️',99],
  ['freezing rain at midnight',0,0,'🌧️','☁️',66],
  ['freezing rain at 16 percent',0,16,'🌧️','☁️',67],
  ['freezing drizzle at 50 percent',0,50,'🌦️','☁️',56],
  ['freezing rain at 51 percent',1,51,'🌧️','🌧️',66],
  ['snow at 22 percent',1,22,'🌨️','☁️',71],
  ['snow showers at 51 percent',1,51,'🌨️','🌨️',85],
  ['dry with low probability',0,30,'☁️','☁️'],
  ['wet with 11 percent',1,11,'🌧️','☁️'],
  ['previous threshold',0,40,'🌧️','☁️'],
  ['even odds',1,50,'🌧️','☁️'],
  ['more likely than not',1,51,'🌧️','🌧️']
]) test(`consistent icons: ${name}`,async({page})=>{
 await providers(page,(data,url)=>{
   data.current.weather_code=code;
   data.hourly.weather_code.fill(code);
   data.current.precipitation=amount;
   data.current.cloud_cover=90;
   // Best Match can disagree with the explicit-model consensus: reproduce it.
   data.hourly.precipitation.fill(url.searchParams.get('models')==='best_match' ? 2 : amount);
   data.hourly.precipitation_probability.fill(probability);
   data.hourly.cloud_cover=Array(384).fill(90);
   return data;
 });
 await page.goto('./');
 await expect(page.locator('.temperature')).toBeVisible();
 await expect(page.locator('.condition-icon')).toHaveText(current);
 await expect(page.locator('.hourstrip .wi').first()).toHaveText(expected);
 const summaries=await page.locator('.dayrow').allTextContents();
 expect(summaries.length).toBeGreaterThanOrEqual(16);
 expect(summaries.every(s=>s.includes(expected))).toBe(true);
 if(expected==='☁️') expect(summaries.every(s=>!s.includes('🌧️')&&!s.includes('🌦️'))).toBe(true);
 await page.locator('.dayrow').first().click();
 await expect(page.locator('.dayextra p').first()).toContainText('Precipitation chance '+probability+'%');
 await expect(page.locator('.dayextra .wi').first()).toHaveText(expected);
 await page.locator('#nav [data-view="hourly"]').click();
 await expect(page.locator('tbody tr').first().locator('td').nth(1)).toHaveText(expected);
});

test('daily hail cannot borrow a cloudy hour’s probability', async ({page}) => {
  await providers(page, data => {
    const h = data.hourly;
    h.weather_code.fill(3);
    h.precipitation_probability.fill(70);
    h.precipitation.fill(0);
    h.cloud_cover = h.time.map(() => 90);
    // Every complete day contains both types of hours, regardless of timezone.
    for (let i = 0; i < h.time.length; i += 2) {
      h.weather_code[i] = 99;
      h.precipitation_probability[i] = 16;
    }
    return data;
  });
  await page.goto('./');
  const summary = page.locator('.dayrow').nth(1);
  await expect(summary).toContainText('☁️');
  await summary.click();
  const details = page.locator('.dayextra').nth(1);
  await expect(details.locator('p').first()).toContainText('Precipitation chance 70%');
  await expect(details).toContainText('16% chance');
  await expect(details).toContainText('70% chance');
  await expect(details).not.toContainText('⛈️');
});

test('Hinterlainsach: wet consensus overrides a cloudy code only above 50%', async ({page}) => {
  await providers(page, (data, url) => {
    const h = data.hourly;
    h.weather_code.fill(3);
    h.temperature_2m.fill(6);
    h.precipitation.fill(0);
    h.precipitation_probability.fill(0);
    const clock = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Vienna', hour:'2-digit'});
    h.time.forEach((time, i) => {
      const hour = Number(clock.format(time * 1000));
      if (hour < 16 || hour > 20) return;
      h.precipitation_probability[i] = [32,48,52,53,51][hour - 16];
      if (url.searchParams.get('models') !== 'best_match')
        h.precipitation[i] = [0.3,1.9,0.4,0.4,0.2][hour - 16];
    });
    return data;
  });
  await page.goto('./');
  const summary = page.locator('.dayrow').nth(1);
  await expect(summary).toContainText('3.2 mm');
  await summary.click();
  const details = page.locator('.dayextra').nth(1);
  await expect(details).toContainText('Precipitation chance 53%');
  for (const [hour, expected] of [['17:00','☁️'],['18:00','🌧️'],['19:00','🌧️'],['20:00','🌧️']]) {
    await expect(details.locator('.hour').filter({hasText:hour}).locator('.wi')).toHaveText(expected);
  }
  await expect(summary).toContainText('🌧️');
});
