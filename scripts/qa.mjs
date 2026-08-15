/* qa.mjs — headless visual QA against the dev server.
   Usage: node scripts/qa.mjs [url]
   Captures chapter screenshots at desktop/tablet/mobile, reports console
   errors, samples FPS, and checks reduced-motion behaviour. */

import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const URL = process.argv[2] || 'http://127.0.0.1:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'qa-shots';
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu-sandbox', '--disable-dev-shm-usage']
});

const SHOTS = [
  { name: 'desktop', w: 1440, h: 900 },
  { name: 'laptop', w: 1024, h: 700 },
  { name: 'tablet', w: 768, h: 1024 },
  { name: 'mobile', w: 390, h: 844 }
];

const CHAPTERS = [
  { name: 'hero', y: 0 },
  { name: 'developer', y: 0.24 },
  { name: 'work', y: 0.46 },
  { name: 'experiments', y: 0.68 },
  { name: 'contact', y: 0.86 },
  { name: 'footer', y: 0.995 }
];

for (const shot of SHOTS) {
  const page = await browser.newPage();
  await page.setViewport({ width: shot.w, height: shot.h, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));

  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.waitForFunction(() => window.__os && document.querySelector('#pre').classList.contains('done'), { timeout: 30000 });
  await new Promise(r => setTimeout(r, 1200));

  /* let the intro settle before the first shot */
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise(r => setTimeout(r, 900));
  await page.screenshot({ path: `${OUT}/${shot.name}-01-hero.png` });

  for (let i = 1; i < CHAPTERS.length; i++) {
    const c = CHAPTERS[i];
    await page.evaluate(f => {
      const max = document.documentElement.scrollHeight - innerHeight;
      window.scrollTo(0, max * f);
    }, c.y);
    await new Promise(r => setTimeout(r, 1400));
    await page.screenshot({ path: `${OUT}/${shot.name}-0${i + 1}-${c.name}.png` });
  }

  /* fps sample after scrolling to the work chapter (cards render there) */
  await page.evaluate(() => {
    const max = document.documentElement.scrollHeight - innerHeight;
    window.scrollTo(0, max * .46);
  });
  await new Promise(r => setTimeout(r, 1200));
  const fps = await page.evaluate(() => new Promise(res => {
    let n = 0; const t0 = performance.now();
    (function tick() {
      n++;
      if (performance.now() - t0 < 2000) requestAnimationFrame(tick);
      else res((n / 2).toFixed(1));
    })();
  }));

  /* scrollbar overflow check */
  const overflow = await page.evaluate(() => ({
    docW: document.documentElement.scrollWidth,
    winW: innerWidth,
    bodyScrollW: document.body.scrollWidth
  }));

  console.log(`\n=== ${shot.name} (${shot.w}×${shot.h}) ===`);
  console.log('errors:', errors.length ? errors : 'none');
  console.log('fps (work chapter):', fps);
  console.log('horizontal overflow:', overflow);
  await page.close();
}

/* reduced-motion pass on desktop */
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.waitForFunction(() => window.__os, { timeout: 30000 });
  await new Promise(r => setTimeout(r, 1500));
  await page.screenshot({ path: `${OUT}/reduced-motion.png` });
  const state = await page.evaluate(() => {
    const max = document.documentElement.scrollHeight - innerHeight;
    window.scrollTo(0, max * .86);
    return {
      reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
      os: !!window.__os,
      lenis: !!window.__lenis,
      rigSmooth: window.__os ? __os.RIG.smooth.toFixed(2) : null
    };
  });
  await new Promise(r => setTimeout(r, 1200));
  console.log('\n=== reduced-motion ===');
  console.log('errors:', errors.length ? errors : 'none');
  console.log('state:', state);
  await page.screenshot({ path: `${OUT}/reduced-motion-contact.png` });
  await page.close();
}

await browser.close();
console.log('\nQA complete →', OUT);
