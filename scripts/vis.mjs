/* vis.mjs — full-viewport captures (canvas + DOM + foreground silhouettes). */
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-gpu-sandbox', '--disable-dev-shm-usage']
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForFunction(() => window.__os && document.querySelector('#pre').classList.contains('done'), { timeout: 40000 });
await new Promise(r => setTimeout(r, 2500));

const shots = [
  { name: 'exp-mid', f: 0.64 },
  { name: 'exp-bot', f: 0.68 },
  { name: 'contact-90', f: 0.90 },
  { name: 'foot', f: 0.985 }
];
for (const s of shots) {
  await page.evaluate(f => {
    const max = document.documentElement.scrollHeight - innerHeight;
    window.scrollTo(0, max * f);
  }, s.f);
  await new Promise(r => setTimeout(r, 2300));
  await page.screenshot({ path: `qa-shots/vis-${s.name}.png` });
  console.log('captured', s.name);
}
console.log('pageerrors:', errs.length ? errs : 'none');
await browser.close();
