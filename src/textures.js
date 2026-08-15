/* textures.js — every surface in the world is drawn at runtime on 2-D canvas.
   No photographs, no downloaded assets: sky, ground, monolith panels, the core,
   pylons, ridge silhouettes and particle sprites are all generated here. */

import { cvs, hex, TAU, clamp, lerp, mulberry32, noise2D, fbm, fbmCanvas, normalFromHeight } from './core.js';

/* -------------------------------------------------- the night sky
   Deep navy altitude bleeding to a cold blue-grey horizon so the backdrop
   meets the fog colour without a seam. A pale moonlit glow hangs upper
   right; the core's warm valley glow sits low right. Soft cloud bands and
   a sparse field of stars keep it cinematic rather than flat. */
export function texSky() {
  const W = 1024, H = 768, c = cvs(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgb(3,6,10)');
  g.addColorStop(.30, 'rgb(6,12,19)');
  g.addColorStop(.62, 'rgb(10,18,26)');
  g.addColorStop(.84, 'rgb(16,26,34)');
  g.addColorStop(1, 'rgb(22,32,40)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  /* broad cloud strata — barely-there bands of faint blue */
  const n = noise2D(313), rnd = mulberry32(881);
  x.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 26; i++) {
    const cy = H * (.10 + rnd() * .66), ch = 14 + rnd() * 90, cw = W * (.4 + rnd() * .8);
    const cx = rnd() * W;
    const gr = x.createLinearGradient(cx, cy - ch, cx, cy + ch);
    const a = .03 + rnd() * .05;
    gr.addColorStop(0, 'rgba(96,124,150,0)');
    gr.addColorStop(.5, 'rgba(96,124,150,' + a + ')');
    gr.addColorStop(1, 'rgba(96,124,150,0)');
    x.fillStyle = gr;
    x.beginPath(); x.ellipse(cx, cy, cw, ch, 0, 0, TAU); x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  /* moonlit glow — pale, cool, upper right */
  const mg = x.createRadialGradient(W * .70, H * .16, 6, W * .70, H * .16, W * .34);
  mg.addColorStop(0, 'rgba(168,196,214,.22)');
  mg.addColorStop(.4, 'rgba(120,152,178,.10)');
  mg.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = mg; x.fillRect(0, 0, W, H);
  /* warm bloom where the core hangs, low on the right */
  const wg = x.createRadialGradient(W * .72, H * .96, 4, W * .72, H * .96, W * .38);
  wg.addColorStop(0, 'rgba(255,142,74,.18)');
  wg.addColorStop(.5, 'rgba(180,84,40,.08)');
  wg.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = wg; x.fillRect(0, 0, W, H);
  /* a scatter of faint stars, denser at altitude */
  for (let i = 0; i < 520; i++) {
    const sx = rnd() * W, sy = rnd() * H * .72, r = .4 + rnd() * rnd() * 1.5;
    const alt = 1 - sy / (H * .72);
    x.fillStyle = 'rgba(205,222,235,' + ((.06 + rnd() * .30) * (0.35 + alt * .65)).toFixed(3) + ')';
    x.beginPath(); x.arc(sx, sy, r, 0, TAU); x.fill();
  }
  /* faint high cirrus near the moon */
  x.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 14; i++) {
    const cy = H * (.08 + rnd() * .2), ch = 5 + rnd() * 16;
    const cx = W * (.52 + rnd() * .36), cw = W * (.12 + rnd() * .3);
    x.fillStyle = 'rgba(150,180,205,.05)';
    x.beginPath(); x.ellipse(cx, cy, cw, ch, 0, 0, TAU); x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  /* fine grain so the sky never reads as a gradient */
  x.globalAlpha = .22; x.globalCompositeOperation = 'overlay';
  x.drawImage(fbmCanvas(W >> 2, H >> 2, 91, 4, 3, .8), 0, 0, W, H);
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  return c;
}

/* ------------------------------------------------ the far treeline
   A natural conifer skyline: a low noise crest carrying hundreds of
   irregular pines of varied height and lean, swallowed by fog in the
   distance. Reads as dense forest, not a fence. */
export function texRidge() {
  const W = 2048, H = 640, c = cvs(W, H), x = c.getContext('2d');
  const rnd = mulberry32(1207), n = noise2D(1207);
  /* rolling crest line */
  const crest = new Float32Array(W);
  for (let i = 0; i < W; i++) {
    const t = i / W;
    const roll = .5 + .5 * fbm(n, t * 1.9, .3, 4, 2.1, .55);
    crest[i] = .30 + roll * .26;
  }
  x.fillStyle = '#04070a'; x.fillRect(0, 0, W, H);
  /* two sweeps of trees — far (small, dense) then near (larger) */
  const tree = (px, baseY, hh, ww, lean) => {
    const bx = px + lean * hh, top = baseY - hh;
    x.fillStyle = '#04070a';
    x.beginPath(); x.moveTo(px, baseY);
    x.lineTo(bx, top); x.lineTo(px + ww, baseY); x.closePath(); x.fill();
  };
  for (let pass = 0; pass < 2; pass++) {
    const scale = pass ? 1 : .55, dens = pass ? 340 : 520;
    for (let i = 0; i < dens; i++) {
      const px = rnd() * W;
      const t = px / W;
      const baseY = H - crest[clamp(px | 0, 0, W - 1)] * H;
      const hh = (14 + rnd() * 30) * scale * (pass ? 1 : .62);
      const ww = hh * (.20 + rnd() * .16);
      tree(px, baseY + (rnd() - .5) * 8 * scale, hh, ww, (rnd() - .5) * .5);
    }
  }
  /* ragged underbrush along the crest */
  x.fillStyle = '#04070a';
  for (let i = 0; i < 900; i++) {
    const px = rnd() * W, t = px / W;
    const baseY = H - crest[clamp(px | 0, 0, W - 1)] * H;
    x.fillRect(px, baseY + (rnd() - .5) * 14, 3 + rnd() * 7, 2 + rnd() * 9);
  }
  /* a cool moonlit sheen along the crest line */
  const g = x.createLinearGradient(0, 0, 0, H * .35);
  g.addColorStop(0, 'rgba(96,132,158,.10)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalCompositeOperation = 'overlay';
  x.fillStyle = g; x.fillRect(0, 0, W, H * .35);
  x.globalCompositeOperation = 'source-over';
  return c;
}

/* ------------------------------------------ board-formed monolith
   Dark cast concrete with vertical board seams, tie dimples, and rain
   streaks running the full height — the panels of the central tower. */
export function texPanel() {
  const W = 1024, H = 1024;
  const c = cvs(W, H), x = c.getContext('2d');
  x.fillStyle = '#0d1317'; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'overlay'; x.globalAlpha = .82;
  x.drawImage(fbmCanvas(W, H, 41, 6, 3, 1), 0, 0);
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  /* vertical board-form seams */
  const rnd = mulberry32(7);
  for (let i = 1; i < 6; i++) {
    const sx = (W / 6) * i;
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(sx - 1.5, 0, 3, H);
    x.fillStyle = 'rgba(190,205,205,.05)'; x.fillRect(sx + 2, 0, 2, H);
  }
  /* form-tie dimples */
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const cy = (H / 6) * (i + .5), cx = (W / 4) * (j + .5) + (rnd() - .5) * 14;
    const g = x.createRadialGradient(cx, cy, 1, cx, cy, 11);
    g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(.7, 'rgba(0,0,0,.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 11, 0, TAU); x.fill();
  }
  /* rain streaks */
  for (let i = 0; i < 170; i++) {
    const sx = rnd() * W, w = .6 + rnd() * 3.2, top = rnd() * H * .5, len = H * (.4 + rnd() * .7);
    const g = x.createLinearGradient(0, top, 0, top + len);
    const dark = rnd() > .45;
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(.25, dark ? 'rgba(0,0,0,.20)' : 'rgba(150,180,190,.04)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(sx, top, w, len);
  }
  x.globalAlpha = .14; x.globalCompositeOperation = 'overlay';
  x.drawImage(fbmCanvas(512, 512, 91, 3, 128, 1.4), 0, 0, W, H);
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  /* height for the normal map */
  const h = cvs(W, H), hx = h.getContext('2d');
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, W, H);
  hx.globalAlpha = .5; hx.drawImage(fbmCanvas(W, H, 41, 5, 6, 1), 0, 0); hx.globalAlpha = 1;
  for (let i = 1; i < 6; i++) { hx.fillStyle = '#2a2a2a'; hx.fillRect((W / 6) * i - 2, 0, 4, H); }
  return { map: c, normal: normalFromHeight(h, 2.0) };
}

/* -------------------------------------------- wet slate paving */
export function texFloor() {
  const W = 1024, H = 1024;
  const c = cvs(W, H), x = c.getContext('2d');
  const rnd = mulberry32(23);
  x.fillStyle = '#090e11'; x.fillRect(0, 0, W, H);
  const N = 4, S = W / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const t = .82 + rnd() * .36;
    x.fillStyle = hex(11 * t, 16 * t, 19 * t);
    x.fillRect(i * S + 1.5, j * S + 1.5, S - 3, S - 3);
  }
  x.globalCompositeOperation = 'overlay'; x.globalAlpha = .55;
  x.drawImage(fbmCanvas(W, H, 63, 6, 4, 1), 0, 0);
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  x.strokeStyle = 'rgba(0,0,0,.72)'; x.lineWidth = 3;
  for (let i = 0; i <= N; i++) {
    x.beginPath(); x.moveTo(i * S, 0); x.lineTo(i * S, H); x.stroke();
    x.beginPath(); x.moveTo(0, i * S); x.lineTo(W, i * S); x.stroke();
  }
  const h = cvs(W, H), hx = h.getContext('2d');
  hx.fillStyle = '#8c8c8c'; hx.fillRect(0, 0, W, H);
  hx.globalAlpha = .35; hx.drawImage(fbmCanvas(W, H, 63, 5, 8, 1), 0, 0); hx.globalAlpha = 1;
  hx.strokeStyle = '#303030'; hx.lineWidth = 5;
  for (let i = 0; i <= N; i++) {
    hx.beginPath(); hx.moveTo(i * S, 0); hx.lineTo(i * S, H); hx.stroke();
    hx.beginPath(); hx.moveTo(0, i * S); hx.lineTo(W, i * S); hx.stroke();
  }
  const r = cvs(512, 512), rx = r.getContext('2d');
  rx.fillStyle = '#1c1c1c'; rx.fillRect(0, 0, 512, 512);
  rx.globalAlpha = .95; rx.globalCompositeOperation = 'lighten';
  rx.drawImage(fbmCanvas(512, 512, 77, 4, 3, 1.5), 0, 0);
  rx.globalAlpha = 1; rx.globalCompositeOperation = 'source-over';
  return { map: c, normal: normalFromHeight(h, 1.5), rough: r };
}

/* ------------------------------------------- cut granite, simpler
   Speckle + chisel marks, enough tooth for the pylons at distance. */
export function texStone() {
  const W = 512, H = 512;
  const c = cvs(W, H), x = c.getContext('2d');
  const h = cvs(W, H), hx = h.getContext('2d');
  const rnd = mulberry32(17);
  x.fillStyle = '#262b2d'; x.fillRect(0, 0, W, H);
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, W, H);
  const speck = (n, fill, smin, smax, hgt) => {
    for (let i = 0; i < n; i++) {
      const s = smin + rnd() * (smax - smin), px = rnd() * W, py = rnd() * H;
      x.fillStyle = fill(rnd);
      x.beginPath(); x.ellipse(px, py, s, s * (.55 + rnd() * .85), rnd() * TAU, 0, TAU); x.fill();
      if (hgt) {
        hx.fillStyle = hgt;
        hx.beginPath(); hx.ellipse(px, py, s, s * .8, 0, 0, TAU); hx.fill();
      }
    }
  };
  speck(2200, q => 'rgba(205,210,206,' + (.05 + q() * .18).toFixed(3) + ')', .6, 2.6, 'rgba(255,255,255,.12)');
  speck(1300, q => 'rgba(122,132,130,' + (.06 + q() * .18).toFixed(3) + ')', .8, 3.2, null);
  speck(900, q => 'rgba(8,10,12,' + (.12 + q() * .34).toFixed(3) + ')', .5, 2.2, 'rgba(0,0,0,.14)');
  for (let i = 0; i < 160; i++) {
    const py = rnd() * H, px = rnd() * W, len = 5 + rnd() * 22, ang = -.26 + rnd() * .52;
    [[x, 'rgba(0,0,0,.20)', 'rgba(210,216,212,.08)'], [hx, 'rgba(0,0,0,.32)', 'rgba(255,255,255,.24)']]
      .forEach(([d, dk, lt]) => {
        d.save(); d.translate(px, py); d.rotate(ang);
        d.fillStyle = dk; d.fillRect(0, 0, len, 1.4);
        d.fillStyle = lt; d.fillRect(0, 1.4, len, .9);
        d.restore();
      });
  }
  return { map: c, normal: normalFromHeight(h, 3.0) };
}

/* ------------------------------------------- the lit lattice
   The monolith's base slot burns through a grid of dark mullions — the
   warm heart of the structure, the way a window tells you a machine is on. */
export function texGrid() {
  const W = 1024, H = 768, c = cvs(W, H), x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,168,110,.06)'; x.fillRect(0, 0, W, H);
  const cols = 12, rows = 9;
  x.strokeStyle = 'rgba(8,6,5,.92)'; x.lineWidth = 5;
  for (let i = 1; i < cols; i++) { x.beginPath(); x.moveTo(W / cols * i, 0); x.lineTo(W / cols * i, H); x.stroke(); }
  for (let j = 1; j < rows; j++) { x.beginPath(); x.moveTo(0, H / rows * j); x.lineTo(W, H / rows * j); x.stroke(); }
  x.lineWidth = 13; x.strokeRect(0, 0, W, H);
  x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.stroke();
  return c;
}

/* ----------------------------------------------- the core surface
   Not a plain sphere: a living signal — concentric interference rings,
   bright filaments, and a limb that holds its light. Drained of most
   colour here; the amber grade is applied once on the material. */
export function texCore() {
  const S = 512, c = cvs(S, S), x = c.getContext('2d');
  const R = S / 2 - 1, rnd = mulberry32(91);
  x.beginPath(); x.arc(S / 2, S / 2, R, 0, TAU); x.closePath(); x.save(); x.clip();
  const g = x.createRadialGradient(S * .46, S * .44, S * .05, S / 2, S / 2, R);
  g.addColorStop(0, 'rgb(186,186,186)'); g.addColorStop(.55, 'rgb(170,170,170)');
  g.addColorStop(.86, 'rgb(182,182,182)'); g.addColorStop(1, 'rgb(196,196,196)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.globalCompositeOperation = 'overlay'; x.globalAlpha = .5;
  x.drawImage(fbmCanvas(256, 256, 517, 6, 4, 1.1), 0, 0, S, S);
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  /* interference rings, slightly off-centre */
  for (let k = 1; k < 7; k++) {
    const rr = R * (k / 7.5);
    const lg = x.createLinearGradient(0, 0, S, S);
    lg.addColorStop(0, 'rgba(255,255,255,.10)'); lg.addColorStop(.5, 'rgba(0,0,0,.10)'); lg.addColorStop(1, 'rgba(255,255,255,.10)');
    x.strokeStyle = lg; x.lineWidth = 3 + k * 1.2;
    x.beginPath(); x.arc(S * .48, S * .46, rr, 0, TAU); x.stroke();
  }
  /* bright filaments wandering across the disc */
  for (let i = 0; i < 26; i++) {
    let px = S * .3 + rnd() * S * .4, py = S * .3 + rnd() * S * .4, a = rnd() * TAU;
    x.strokeStyle = 'rgba(255,255,255,' + (.05 + rnd() * .12).toFixed(3) + ')';
    x.lineWidth = .8 + rnd() * 1.6; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 8; k++) {
      a += (rnd() - .5) * 1.1; px += Math.cos(a) * (14 + rnd() * 30); py += Math.sin(a) * (14 + rnd() * 30);
      x.lineTo(px, py);
    }
    x.stroke();
  }
  /* terminator shade, upper-left */
  const sh = x.createRadialGradient(S * .40, S * .38, S * .18, S * .52, S * .56, S * .72);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.34)');
  x.fillStyle = sh; x.fillRect(0, 0, S, S);
  x.restore();
  /* one-pixel feather on the limb */
  const fe = x.createRadialGradient(S / 2, S / 2, R - 2.5, S / 2, S / 2, R);
  fe.addColorStop(0, 'rgba(0,0,0,1)'); fe.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = fe; x.fillRect(0, 0, S, S);
  x.globalCompositeOperation = 'source-over';
  return c;
}

/* -------------------------------------------------- one data mote
   A small lozenge (diamond), white on transparent — tinted per instance. */
export function texMote() {
  const S = 64, c = cvs(S, S), x = c.getContext('2d');
  x.translate(S / 2, S / 2);
  x.beginPath();
  x.moveTo(0, -S * .42); x.lineTo(S * .34, 0); x.lineTo(0, S * .42); x.lineTo(-S * .34, 0);
  x.closePath();
  x.fillStyle = '#fff'; x.fill();
  x.globalCompositeOperation = 'destination-out';
  const rnd = mulberry32(3);
  for (let i = 0; i < 10; i++) { x.beginPath(); x.arc((rnd() - .5) * S, (rnd() - .5) * S, rnd() * 3, 0, TAU); x.fill(); }
  return c;
}

/* -------------------------------------------------- the cursor wisp */
export function texWisp() {
  const S = 128, c = cvs(S, S), x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(.07, 'rgba(255,244,232,.92)');
  g.addColorStop(.16, 'rgba(255,200,150,.38)');
  g.addColorStop(.34, 'rgba(200,140,96,.12)');
  g.addColorStop(.62, 'rgba(140,96,66,.03)');
  g.addColorStop(1, 'rgba(120,84,58,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return c;
}

/* ----------------------------------------------- a hard light point
   Used for embers and pylon tips: bright core, tight falloff. */
export function texDot(inner, mid) {
  const S = 128, c = cvs(S, S), x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner || 'rgba(255,255,255,1)');
  g.addColorStop(.12, mid || 'rgba(255,180,120,.55)');
  g.addColorStop(.4, 'rgba(255,140,80,.10)');
  g.addColorStop(1, 'rgba(255,120,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return c;
}

/* ------------------------------------------- a leaf for data pines
   A pointed shard — the pines shed angular leaves, not maple rounds. */
export function texShard() {
  const S = 128, c = cvs(S, S), x = c.getContext('2d');
  x.translate(S / 2, S * .92); x.scale(S / 2.4, -S / 2.4);
  x.beginPath();
  x.moveTo(0, .02);
  x.lineTo(-.34, .62); x.lineTo(-.08, .30); x.lineTo(.34, .74);
  x.lineTo(.10, .30); x.lineTo(.30, -.30); x.lineTo(-.12, .06);
  x.closePath();
  x.fillStyle = '#fff'; x.fill();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'destination-out';
  const rnd = mulberry32(5);
  for (let i = 0; i < 24; i++) { x.beginPath(); x.arc(rnd() * S, rnd() * S, rnd() * 3, 0, TAU); x.fill(); }
  return c;
}

/* ======================================================= PBR surfaces
   Photoreal stone/ground/path/bark built from layered canvas passes.
   Each returns { map, normal, rough, ao } so the world can drive a
   MeshStandardMaterial with real material identity: colour variation,
   cracks, erosion, moisture, and edge wear — no flat greys. */

/* dark weathered construction stone — the sanctuary's body */
export function texStonePBR() {
  return stoneTex({
    seed: 41, W: 768, base: [64, 71, 76], light: [96, 104, 108], dark: [30, 34, 38],
    moss: .55, wet: .5, strata: .35
  });
}

/* lighter hewn trim — cornices, copings, the roof plates */
export function texTrimPBR() {
  return stoneTex({
    seed: 91, W: 512, base: [96, 103, 107], light: [134, 141, 144], dark: [52, 56, 60],
    moss: .08, wet: .3, strata: .7
  });
}

function stoneTex(o) {
  const W = o.W, H = W, S = W;
  const rnd = mulberry32(o.seed);
  const n = noise2D(o.seed + 7);
  const h = cvs(W, H), hx = h.getContext('2d');
  hx.fillStyle = '#8a8a8a'; hx.fillRect(0, 0, W, H);
  /* large tonal blotches (tile-wrapped so repeats stay subtle) */
  const wrap = (cx, cy, r, fn) => {
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) fn(cx + ox * W, cy + oy * H, r);
  };
  for (let i = 0; i < 11; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = W * (.10 + rnd() * .20);
    const lite = rnd() > .5;
    wrap(cx, cy, r, (px, py, pr) => {
      const g = hx.createRadialGradient(px, py, pr * .1, px, py, pr);
      g.addColorStop(0, lite ? 'rgba(178,178,178,.5)' : 'rgba(66,66,66,.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      hx.fillStyle = g; hx.fillRect(0, 0, W, H);
    });
  }
  /* medium strata and grain */
  hx.globalCompositeOperation = 'overlay';
  hx.globalAlpha = .55; hx.drawImage(fbmCanvas(W, H, o.seed + 3, 5, 7, 1.1), 0, 0);
  if (o.strata) {
    for (let i = 0; i < 60; i++) {
      const y = rnd() * H, wdt = W * (.06 + rnd() * .3), hgt = 1 + rnd() * 5;
      hx.globalAlpha = .08 + rnd() * .10;
      hx.fillStyle = rnd() > .5 ? '#5c5c5c' : '#b0b0b0';
      hx.fillRect(rnd() * W - wdt / 2, y, wdt, hgt);
    }
  }
  hx.globalCompositeOperation = 'source-over';
  /* crack network — meandering polylines that fork */
  const cracks = () => {
    for (let i = 0; i < 30; i++) {
      let px = rnd() * W, py = rnd() * H, a = rnd() * TAU;
      hx.strokeStyle = 'rgba(30,32,34,' + (.35 + rnd() * .35) + ')';
      hx.lineWidth = .6 + rnd() * 1.7;
      hx.beginPath(); hx.moveTo(px, py);
      const segs = 5 + (rnd() * 8 | 0);
      for (let k = 0; k < segs; k++) {
        a += (rnd() - .5) * 1.0;
        px += Math.cos(a) * (10 + rnd() * 26); py += Math.sin(a) * (10 + rnd() * 26);
        hx.lineTo(px, py);
      }
      hx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      hx.strokeStyle = 'rgba(30,32,34,.30)';
      hx.lineWidth = .8 + rnd() * 1.2;
      hx.beginPath();
      let px = rnd() * W, py = rnd() * H;
      hx.moveTo(px, py);
      for (let k = 0; k < 26; k++) { py += 6 + rnd() * 14; px += (rnd() - .5) * 8; hx.lineTo(px, py); }
      hx.stroke();
    }
  };
  cracks();
  /* moisture — dark vertical streaks where water runs */
  if (o.wet) {
    hx.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 46; i++) {
      const sx = rnd() * W, w = 1 + rnd() * 3.4, top = rnd() * H * .7, len = H * (.25 + rnd() * .7);
      const gr = hx.createLinearGradient(0, top, 0, top + len);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(.3, 'rgba(10,14,16,.42)');
      gr.addColorStop(1, 'rgba(10,14,16,0)');
      hx.fillStyle = gr; hx.fillRect(sx, top, w, len);
    }
    hx.globalCompositeOperation = 'source-over';
  }
  /* moss — low-frequency growth, heavier toward the base */
  if (o.moss) {
    for (let i = 0; i < 40; i++) {
      const cx = rnd() * W, cy = H * (.45 + rnd() * .55), r = W * (.02 + rnd() * .08);
      wrap(cx, cy, r, (px, py, pr) => {
        const g = hx.createRadialGradient(px, py, 0, px, py, pr);
        g.addColorStop(0, 'rgba(64,72,58,' + (.16 * o.moss + rnd() * .1) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        hx.fillStyle = g; hx.fillRect(0, 0, W, H);
      });
    }
  }
  /* roughness: mostly bright; wet streaks + moss read smooth (dark) */
  const rC = cvs(W, H), rx = rC.getContext('2d');
  rx.fillStyle = '#c8c8c8'; rx.fillRect(0, 0, W, H);
  rx.globalAlpha = .5; rx.drawImage(h, 0, 0); rx.globalAlpha = 1;
  rx.globalCompositeOperation = 'overlay';
  if (o.wet) for (let i = 0; i < 46; i++) {
    const sx = rnd() * W, top = rnd() * H * .7, len = H * (.25 + rnd() * .7);
    rx.fillStyle = 'rgba(40,40,40,.5)';
    rx.fillRect(sx, top, 1 + rnd() * 3.4, len);
  }
  if (o.moss) for (let i = 0; i < 40; i++) {
    const cx = rnd() * W, cy = H * (.45 + rnd() * .55), r = W * (.02 + rnd() * .08);
    wrap(cx, cy, r, (px, py, pr) => {
      const g = rx.createRadialGradient(px, py, 0, px, py, pr);
      g.addColorStop(0, 'rgba(70,70,70,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      rx.fillStyle = g; rx.fillRect(0, 0, W, H);
    });
  }
  rx.globalCompositeOperation = 'source-over';
  /* AO: crevices and corners hold shadow */
  const aC = cvs(W, H), ax = aC.getContext('2d');
  ax.fillStyle = '#ffffff'; ax.fillRect(0, 0, W, H);
  ax.globalAlpha = .8;
  for (let i = 0; i < 30; i++) {
    let px = rnd() * W, py = rnd() * H, a = rnd() * TAU;
    ax.strokeStyle = 'rgba(96,96,96,.5)'; ax.lineWidth = 1.6 + rnd() * 2.4;
    ax.beginPath(); ax.moveTo(px, py);
    for (let k = 0; k < 6; k++) { a += (rnd() - .5) * 1.0; px += Math.cos(a) * 16; py += Math.sin(a) * 16; ax.lineTo(px, py); }
    ax.stroke();
  }
  ax.globalAlpha = 1;
  /* subtle vignette — corners of each tile sit slightly darker */
  const vg = ax.createRadialGradient(W / 2, H / 2, W * .28, W / 2, H / 2, W * .78);
  vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(1, 'rgba(150,150,150,.35)');
  ax.fillStyle = vg; ax.fillRect(0, 0, W, H);
  /* colourise the height field into the stone palette */
  const im = hx.getImageData(0, 0, W, H).data;
  const map = cvs(W, H), mx = map.getContext('2d');
  const mi = mx.createImageData(W, H), md = mi.data;
  const tone = (v, chan) => {
    const t = v / 255;
    const c = o.light[chan] + (o.dark[chan] - o.light[chan]) * (1 - t);
    return clamp(c + (t - .5) * 26, 0, 255);
  };
  for (let i = 0, k = 0; i < im.length; i += 4, k++) {
    const v = im[i];
    md[i] = tone(v, 0); md[i + 1] = tone(v, 1); md[i + 2] = tone(v, 2);
    md[i + 3] = 255;
  }
  mx.putImageData(mi, 0, 0);
  /* grain + faint blue cast so it reads as night stone */
  mx.globalCompositeOperation = 'overlay'; mx.globalAlpha = .16;
  mx.drawImage(fbmCanvas(W >> 3, H >> 3, o.seed + 21, 4, 5, 1.4), 0, 0, W, H);
  mx.globalAlpha = .07; mx.fillStyle = 'rgb(110,150,180)';
  mx.fillRect(0, 0, W, H);
  mx.globalAlpha = 1; mx.globalCompositeOperation = 'source-over';
  return { map, normal: normalFromHeight(h, 2.4), rough: rC, ao: aC };
}

/* ------------------------------------------------ soil / rock ground
   Dark packed earth with embedded stones, root streaks and wet patches. */
export function texGroundPBR() {
  const W = 512, H = 512;
  const rnd = mulberry32(601);
  const n = noise2D(601);
  const h = cvs(W, H), hx = h.getContext('2d');
  hx.fillStyle = '#6e6e6e'; hx.fillRect(0, 0, W, H);
  hx.globalCompositeOperation = 'overlay';
  hx.globalAlpha = .6; hx.drawImage(fbmCanvas(W, H, 601, 5, 5, 1), 0, 0);
  hx.globalAlpha = 1; hx.globalCompositeOperation = 'source-over';
  /* embedded stones — irregular polygons, some light some dark */
  for (let i = 0; i < 60; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 4 + rnd() * 15;
    const lite = rnd() > .42;
    hx.beginPath();
    for (let a = 0; a <= 9; a++) {
      const t = a / 9 * TAU;
      const k = 1 + .4 * fbm(n, Math.cos(t) * 2 + i * 3, Math.sin(t) * 2, 2, 2.1, .5);
      const px = cx + Math.cos(t) * r * k, py = cy + Math.sin(t) * r * k;
      a ? hx.lineTo(px, py) : hx.moveTo(px, py);
    }
    hx.closePath();
    hx.fillStyle = lite ? 'rgba(150,150,150,.85)' : 'rgba(52,52,52,.85)';
    hx.fill();
    hx.strokeStyle = 'rgba(20,22,24,.5)'; hx.lineWidth = 1.4; hx.stroke();
  }
  /* root / debris streaks */
  for (let i = 0; i < 34; i++) {
    let px = rnd() * W, py = rnd() * H, a = rnd() * TAU;
    hx.strokeStyle = 'rgba(30,32,30,.4)'; hx.lineWidth = 1 + rnd() * 2;
    hx.beginPath(); hx.moveTo(px, py);
    for (let k = 0; k < 6; k++) { a += (rnd() - .5) * .8; px += Math.cos(a) * 12; py += Math.sin(a) * 12; hx.lineTo(px, py); }
    hx.stroke();
  }
  /* wet patches — dark, smooth */
  for (let i = 0; i < 16; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 8 + rnd() * 26;
    const g = hx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(24,28,30,.5)'); g.addColorStop(1, 'rgba(24,28,30,0)');
    hx.fillStyle = g; hx.fillRect(0, 0, W, H);
  }
  const im = hx.getImageData(0, 0, W, H).data;
  const map = cvs(W, H), mx = map.getContext('2d');
  const mi = mx.createImageData(W, H), md = mi.data;
  for (let i = 0; i < im.length; i += 4) {
    const v = im[i];
    const t = v / 255;
    const e = Math.pow(t, 1.5);
    md[i] = clamp(34 + e * 66 + (t - .5) * 20, 0, 255);
    md[i + 1] = clamp(38 + e * 66 + (t - .5) * 20, 0, 255);
    md[i + 2] = clamp(36 + e * 58 + (t - .5) * 16, 0, 255);
    md[i + 3] = 255;
  }
  mx.putImageData(mi, 0, 0);
  const rC = cvs(W, H), rx = rC.getContext('2d');
  rx.fillStyle = '#b8b8b8'; rx.fillRect(0, 0, W, H);
  rx.globalAlpha = .6; rx.drawImage(h, 0, 0); rx.globalAlpha = 1;
  /* wet patches read smooth (dark roughness) */
  rx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 16; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 8 + rnd() * 26;
    const g = rx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(52,52,52,.7)'); g.addColorStop(1, 'rgba(52,52,52,0)');
    rx.fillStyle = g; rx.fillRect(0, 0, W, H);
  }
  rx.globalCompositeOperation = 'source-over';
  return { map, normal: normalFromHeight(h, 3.0), rough: rC, ao: null };
}

/* ------------------------------------------ wet flagstone pathway
   Irregular slabs with dark gaps, cracks and a sheen where water stands. */
export function texPathPBR() {
  const W = 1024, H = 512;
  const rnd = mulberry32(777);
  const n = noise2D(777);
  const h = cvs(W, H), hx = h.getContext('2d');
  hx.fillStyle = '#101214'; hx.fillRect(0, 0, W, H);
  const rows = 4;
  for (let row = 0; row < rows; row++) {
    const y0 = (H / rows) * row + 6;
    let cx = -20;
    while (cx < W + 20) {
      const sw = 34 + rnd() * 64, sh = (H / rows) * .72;
      /* slab polygon */
      hx.beginPath();
      for (let a = 0; a <= 12; a++) {
        const t = a / 12 * TAU;
        const k = 1 + .16 * fbm(n, Math.cos(t) * 2 + cx * .02, Math.sin(t) * 2 + row * 5, 2, 2.1, .5);
        const px = cx + Math.cos(t) * sw / 2 * k, py = y0 + sh / 2 + Math.sin(t) * sh / 2 * k;
        a ? hx.lineTo(px, py) : hx.moveTo(px, py);
      }
      hx.closePath();
      const shade = .82 + rnd() * .4;
      hx.fillStyle = hex(96 * shade, 104 * shade, 108 * shade);
      hx.fill();
      hx.strokeStyle = 'rgba(16,18,20,.9)'; hx.lineWidth = 3; hx.stroke();
      /* internal tone variation + cracks */
      hx.save(); hx.clip();
      hx.globalCompositeOperation = 'overlay'; hx.globalAlpha = .5;
      hx.drawImage(fbmCanvas(128, 128, (cx * 13 + row * 7) | 0, 4, 4, 1.2), cx - sw, y0, sw * 2, sh);
      hx.globalAlpha = 1; hx.globalCompositeOperation = 'source-over';
      if (rnd() > .55) {
        hx.strokeStyle = 'rgba(40,44,46,.6)'; hx.lineWidth = 1.4;
        hx.beginPath();
        let px = cx - sw * .4, py = y0 + rnd() * sh;
        hx.moveTo(px, py);
        for (let k = 0; k < 4; k++) { px += sw * .22; py += (rnd() - .5) * 10; hx.lineTo(px, py); }
        hx.stroke();
      }
      /* wet sheen along the top edge */
      const sg = hx.createLinearGradient(0, y0, 0, y0 + sh * .4);
      sg.addColorStop(0, 'rgba(190,214,224,.14)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      hx.fillStyle = sg; hx.fillRect(cx - sw, y0, sw * 2, sh * .4);
      hx.restore();
      cx += sw + 5 + rnd() * 14;
    }
  }
  /* the height canvas for normals: slabs raised, gaps sunk */
  const hh = cvs(W, H), h2 = hh.getContext('2d');
  h2.fillStyle = '#222222'; h2.fillRect(0, 0, W, H);
  h2.globalAlpha = .9; h2.drawImage(h, 0, 0); h2.globalAlpha = 1;
  const rC = cvs(W, H), rx = rC.getContext('2d');
  rx.fillStyle = '#aaaaaa'; rx.fillRect(0, 0, W, H);
  rx.globalAlpha = .6; rx.drawImage(hh, 0, 0); rx.globalAlpha = 1;
  /* wet sheen streaks are smooth (dark roughness) */
  rx.globalCompositeOperation = 'overlay';
  for (let row = 0; row < rows; row++) {
    const y0 = (H / rows) * row + 6;
    for (let i = 0; i < 26; i++) {
      const sx = rnd() * W, len = 26 + rnd() * 90;
      rx.fillStyle = 'rgba(64,64,64,.5)';
      rx.fillRect(sx, y0 + 3, len, 2.4);
    }
  }
  rx.globalCompositeOperation = 'source-over';
  return { map: h, normal: normalFromHeight(hh, 2.2), rough: rC, ao: null };
}

/* -------------------------------------------------------- pine bark */
export function texBarkPBR() {
  const W = 256, H = 512;
  const rnd = mulberry32(333);
  const h = cvs(W, H), hx = h.getContext('2d');
  hx.fillStyle = '#6a6a6a'; hx.fillRect(0, 0, W, H);
  hx.globalCompositeOperation = 'overlay'; hx.globalAlpha = .55;
  hx.drawImage(fbmCanvas(W, H, 333, 5, 4, 1), 0, 0);
  hx.globalAlpha = 1; hx.globalCompositeOperation = 'source-over';
  /* vertical grooves */
  for (let i = 0; i < 130; i++) {
    const sx = rnd() * W;
    hx.strokeStyle = 'rgba(30,26,22,' + (.3 + rnd() * .4) + ')';
    hx.lineWidth = .8 + rnd() * 1.8;
    hx.beginPath(); hx.moveTo(sx, -10);
    for (let y = 0; y < H + 20; y += 14) hx.lineTo(sx + (rnd() - .5) * 4, y);
    hx.stroke();
    hx.strokeStyle = 'rgba(150,128,110,.10)';
    hx.lineWidth = .7;
    hx.beginPath(); hx.moveTo(sx + 1.6, -10);
    for (let y = 0; y < H + 20; y += 16) hx.lineTo(sx + 1.6 + (rnd() - .5) * 3, y);
    hx.stroke();
  }
  /* knots */
  for (let i = 0; i < 8; i++) {
    const cx = rnd() * W, cy = rnd() * H;
    hx.strokeStyle = 'rgba(24,20,16,.55)'; hx.lineWidth = 1.4;
    hx.beginPath(); hx.ellipse(cx, cy, 5 + rnd() * 8, 8 + rnd() * 12, rnd(), 0, TAU); hx.stroke();
  }
  const im = hx.getImageData(0, 0, W, H).data;
  const map = cvs(W, H), mx = map.getContext('2d');
  const mi = mx.createImageData(W, H), md = mi.data;
  for (let i = 0; i < im.length; i += 4) {
    const v = im[i] / 255;
    md[i] = clamp(56 + v * 46, 0, 255); md[i + 1] = clamp(46 + v * 38, 0, 255);
    md[i + 2] = clamp(40 + v * 32, 0, 255); md[i + 3] = 255;
  }
  mx.putImageData(mi, 0, 0);
  return { map, normal: normalFromHeight(h, 2.6), rough: null, ao: null };
}

/* -------------------------------------------------------- the moon
   A real disc: maria blotches, crater field, limb darkening. The mesh
   material tints it; this supplies the surface variation. */
export function texMoon() {
  const S = 512, c = cvs(S, S), x = c.getContext('2d');
  const rnd = mulberry32(905);
  x.fillStyle = '#c2c9cf'; x.fillRect(0, 0, S, S);
  /* maria — large darker basins */
  for (let i = 0; i < 14; i++) {
    const cx = rnd() * S, cy = rnd() * S, r = 30 + rnd() * 70;
    const g = x.createRadialGradient(cx, cy, r * .2, cx, cy, r);
    g.addColorStop(0, 'rgba(120,132,142,' + (.14 + rnd() * .16) + ')');
    g.addColorStop(1, 'rgba(120,132,142,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  }
  /* highland texture */
  x.globalCompositeOperation = 'overlay'; x.globalAlpha = .5;
  x.drawImage(fbmCanvas(S, S, 905, 6, 6, 1.3), 0, 0);
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  /* craters — dark floor, bright rim, small and large */
  for (let i = 0; i < 220; i++) {
    const cx = rnd() * S, cy = rnd() * S, r = 1.2 + rnd() * rnd() * 17;
    const g = x.createRadialGradient(cx, cy, r * .2, cx, cy, r * 1.15);
    g.addColorStop(0, 'rgba(88,98,106,' + (.3 + rnd() * .25) + ')');
    g.addColorStop(.72, 'rgba(88,98,106,0)');
    g.addColorStop(.78, 'rgba(206,212,218,.22)');
    g.addColorStop(1, 'rgba(206,212,218,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * 1.15, 0, TAU); x.fill();
  }
  /* limb darkening — edges fall into night */
  const ld = x.createRadialGradient(S / 2, S / 2, S * .30, S / 2, S / 2, S * .55);
  ld.addColorStop(0, 'rgba(0,0,0,0)');
  ld.addColorStop(.75, 'rgba(16,22,30,.16)');
  ld.addColorStop(1, 'rgba(6,10,16,.62)');
  x.fillStyle = ld; x.fillRect(0, 0, S, S);
  return c;
}

/* ------------------------------------------- stratified night cloud
   A wide band of soft cloud with moonlit edges, for the drifting layer. */
export function texClouds() {
  const W = 1024, H = 512, c = cvs(W, H), x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0)'; x.fillRect(0, 0, W, H);
  const rnd = mulberry32(442), n = noise2D(442);
  for (let i = 0; i < 42; i++) {
    const cy = H * (.2 + rnd() * .62), ch = 18 + rnd() * 70, cw = W * (.5 + rnd() * .9);
    const cx = rnd() * W;
    const gr = x.createLinearGradient(cx - cw, cy - ch, cx + cw, cy + ch);
    const a = .05 + rnd() * .09;
    gr.addColorStop(0, 'rgba(70,96,122,0)');
    gr.addColorStop(.5, 'rgba(70,96,122,' + a + ')');
    gr.addColorStop(1, 'rgba(70,96,122,0)');
    x.fillStyle = gr;
    x.beginPath(); x.ellipse(cx, cy, cw, ch, 0, 0, TAU); x.fill();
    /* ragged lower edge */
    const l = x.createLinearGradient(0, cy, 0, cy + ch);
    l.addColorStop(0, 'rgba(0,0,0,0)');
    l.addColorStop(1, 'rgba(0,0,0,' + (.10 + rnd() * .12) + ')');
    x.fillStyle = l;
    x.beginPath(); x.ellipse(cx, cy + ch * .4, cw * .85, ch * .7, 0, 0, TAU); x.fill();
  }
  /* moonlit silver on the band edges near the moon (right) */
  const mg = x.createLinearGradient(W * .6, 0, W, H);
  mg.addColorStop(0, 'rgba(0,0,0,0)');
  mg.addColorStop(1, 'rgba(150,182,208,.16)');
  x.globalCompositeOperation = 'overlay';
  x.fillStyle = mg; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'source-over';
  return c;
}

/* ------------------------------------- procedural sky for PBR env
   A low-res equirect of the night: deep sky, moon glow, warm ground
   bounce. PMREM-filtered and used as scene.environment so every
   material picks up believable reflections and rim light. */
export function envNight() {
  const W = 512, H = 256, c = cvs(W, H), x = c.getContext('2d');
  /* sky half */
  const g = x.createLinearGradient(0, 0, 0, H / 2);
  g.addColorStop(0, 'rgb(8,14,22)');
  g.addColorStop(.6, 'rgb(14,24,34)');
  g.addColorStop(1, 'rgb(20,30,40)');
  x.fillStyle = g; x.fillRect(0, 0, W, H / 2);
  /* ground half — almost black, with warm bounce low right */
  const gr = x.createLinearGradient(0, H / 2, 0, H);
  gr.addColorStop(0, 'rgb(14,17,20)');
  gr.addColorStop(1, 'rgb(6,8,10)');
  x.fillStyle = gr; x.fillRect(0, H / 2, W, H / 2);
  /* moon glow top right */
  const mg = x.createRadialGradient(W * .68, H * .14, 4, W * .68, H * .14, W * .22);
  mg.addColorStop(0, 'rgba(196,220,238,.9)');
  mg.addColorStop(.12, 'rgba(150,180,206,.5)');
  mg.addColorStop(.4, 'rgba(90,120,150,.12)');
  mg.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = mg; x.fillRect(0, 0, W, H);
  /* warm core glow, low right on the horizon */
  const wg = x.createRadialGradient(W * .74, H * .52, 4, W * .74, H * .52, W * .26);
  wg.addColorStop(0, 'rgba(255,150,80,.55)');
  wg.addColorStop(.3, 'rgba(190,100,50,.2)');
  wg.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = wg; x.fillRect(0, 0, W, H);
  /* a few bright points for specular sparkle */
  const rnd = mulberry32(19);
  for (let i = 0; i < 60; i++) {
    x.fillStyle = 'rgba(200,220,235,' + (.2 + rnd() * .5) + ')';
    x.fillRect(rnd() * W, rnd() * H * .45, 1.4, 1.4);
  }
  return c;
}

export { clamp, lerp };
