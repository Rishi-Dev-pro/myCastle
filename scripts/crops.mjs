/* crops.mjs — zoom into regions of the canvas to judge material quality. */
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-gpu-sandbox', '--disable-dev-shm-usage']
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForFunction(() => window.__os && document.querySelector('#pre').classList.contains('done'), { timeout: 40000 });
await new Promise(r => setTimeout(r, 2500));

/* hero: structure occupies center; moon upper right; ground lower third */
const regions = [
  { name: 'structure', x: 520, y: 120, w: 500, h: 480 },
  { name: 'ground', x: 240, y: 640, w: 960, h: 220 },
  { name: 'moon', x: 1090, y: 120, w: 300, h: 300 }
];
for (const r of regions) {
  await page.screenshot({ path: `qa-shots/crop-${r.name}.png`, clip: { x: r.x, y: r.y, width: r.w, height: r.h } });
  console.log('crop', r.name);
}
/* pixel statistics: color variance in the structure region tells if stone is textured */
const stats = await page.evaluate(() => {
  const gl = document.querySelector('#gl');
  const ctx = gl.getContext('webgl2') || gl.getContext('webgl');
  return { hasGL: !!ctx, dpr: gl.width / gl.clientWidth };
});
console.log('stats', JSON.stringify(stats));
await browser.close();
