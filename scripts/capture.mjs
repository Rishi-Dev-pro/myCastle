/* capture.mjs — grab full-resolution canvas frames at key scroll positions. */
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.argv[2] || 'http://127.0.0.1:5173/';

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-gpu-sandbox', '--disable-dev-shm-usage']
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForFunction(() => window.__os && document.querySelector('#pre').classList.contains('done'), { timeout: 40000 });
await new Promise(r => setTimeout(r, 2500));

const shots = [
  { name: 'hero', y: 0 },
  { name: 'developer', y: 0.24 },
  { name: 'work', y: 0.46 },
  { name: 'experiments', y: 0.68 },
  { name: 'contact', y: 0.86 }
];
for (const s of shots) {
  await page.evaluate(f => {
    const max = document.documentElement.scrollHeight - innerHeight;
    window.scrollTo(0, max * f);
  }, s.y);
  await new Promise(r => setTimeout(r, 2200));
  const el = await page.$('#gl');
  await el.screenshot({ path: `qa-shots/canvas-${s.name}.png` });
  console.log('captured', s.name);
}
/* mobile hero capture */
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.evaluate(() => window.scrollTo(0, 0));
await new Promise(r => setTimeout(r, 1600));
const m = await page.$('#gl');
await m.screenshot({ path: 'qa-shots/mobile-hero.png' });
console.log('captured mobile-hero');
console.log('pageerrors:', errs.length ? errs : 'none');
await browser.close();
