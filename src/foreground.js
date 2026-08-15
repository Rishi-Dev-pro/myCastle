/* foreground.js — the near-plane silhouettes that stand between the scene
   and the reading. Each chapter's stage (a .fg in index.html) gets its <img>
   filled from one of these generators at boot. All of it is drawn at runtime
   — dark forms, a faint warm rim where the core's light would reach, and
   enough tooth that they read as material rather than flat cut-outs. */

import { cvs, hex, TAU, clamp, mulberry32, noise2D, fbm, fbmCanvas } from './core.js';

/* helpers ---------------------------------------------------------------- */
function bodyFill(x, W, H, r, g, b, extra) {
  const grad = x.createLinearGradient(0, H * .2, 0, H);
  grad.addColorStop(0, hex(r, g, b));
  grad.addColorStop(.5, hex(r * .72, g * .72, b * .72));
  grad.addColorStop(1, hex(r * .34, g * .34, b * .34));
  x.fillStyle = grad; x.fill();
  if (extra) extra();
}

function overlayNoise(x, W, H, seed) {
  x.save(); x.clip();
  x.globalCompositeOperation = 'overlay'; x.globalAlpha = .5;
  x.drawImage(fbmCanvas(W >> 1, H >> 1, seed, 5, 3, 1), 0, 0, W, H);
  x.restore();
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
}

/* a bank of tapered blades, dense on the silhouette, thinning below */
export function makeGrass(seed, opt) {
  opt = opt || {};
  const W = opt.w || 1280, H = opt.h || 640;
  const c = cvs(W, H), x = c.getContext('2d');
  const rnd = mulberry32(seed), n = noise2D(seed * 13 + 5);
  const crest = opt.crest !== undefined ? opt.crest : .46;
  const peak = opt.peak !== undefined ? opt.peak : .58;
  const wide = opt.wide !== undefined ? opt.wide : .42;
  /* crest profile */
  const prof = new Float32Array(W);
  for (let i = 0; i < W; i++) {
    const t = i / W;
    let m = Math.exp(-Math.pow((t - crest) / wide, 2) * 2.1);
    m += .42 * Math.exp(-Math.pow((t - crest - .42) / (wide * .62), 2) * 3.1);
    m += .28 * Math.exp(-Math.pow((t - crest + .5) / (wide * .7), 2) * 3.4);
    m *= .80 + .38 * (fbm(n, t * 4.2, .5, 4, 2.05, .52) * .5 + .5);
    prof[i] = Math.max(.02, m);
  }
  let pk = 0; for (let i = 0; i < W; i++) pk = Math.max(pk, prof[i]);
  for (let i = 0; i < W; i++) prof[i] *= H * peak / pk;
  const surf = i => H - prof[clamp(i | 0, 0, W - 1)];
  /* body */
  x.beginPath(); x.moveTo(0, H);
  for (let i = 0; i < W; i += 2) x.lineTo(i, surf(i));
  x.lineTo(W, surf(W - 1)); x.lineTo(W, H); x.closePath();
  x.fillStyle = '#050807'; x.fill();
  /* blades, biased toward the crest so the edge stays ragged */
  const LIGHT = opt.light || [-.5, -.86];
  const N = opt.blades || 2400;
  const LEN = (opt.len || 52) * (W / 1280);
  for (let k = 0; k < N; k++) {
    const i = (rnd() * W) | 0;
    const s = surf(i);
    const depth = Math.pow(rnd(), 2.2);
    const by = s + depth * (H - s) + (rnd() - .5) * 6;
    if (by > H + 16) continue;
    const bx = i + (rnd() - .5) * 5;
    const grow = 1 - .5 * depth;
    const len = LEN * (.34 + 1.05 * rnd() * rnd()) * grow;
    const lean = (rnd() - .5) * 1.5 + (opt.wind || .14);
    const tipx = bx + lean * len * .95, tipy = by - len;
    const cx = bx + lean * len * .3, cy = by - len * .6;
    const w = (.9 + 1.8 * rnd()) * grow * (W / 1280);
    const dx = tipx - bx, dy = tipy - by, il = 1 / Math.hypot(dx, dy);
    const ndl = clamp((-(dx * il) * LIGHT[0] - (dy * il) * LIGHT[1]) * .5 + .5, 0, 1);
    const open = Math.pow(1 - depth, 1.35);
    let l = .10 + .46 * open + .32 * ndl * open;
    const warm = clamp(open * 1.25 - .42, 0, 1) * (opt.warm !== undefined ? opt.warm : .85);
    /* every blade leans to its own hue — green, grey-blue, or dry tan */
    const hue = rnd();
    let cr, cg, cb;
    if (hue < .12) {          /* dead / dry blade */
      const d = .28 + .5 * l;
      cr = 92 * d + 40 * warm; cg = 78 * d + 20 * warm; cb = 52 * d + 10 * warm;
    } else if (hue < .5) {    /* green-leaning */
      const g = .06 + .9 * l;
      cr = 8 + 52 * g + 46 * warm; cg = 16 + 74 * g + 26 * warm; cb = 10 + 54 * g + 16 * warm;
    } else {                  /* cold grey-blue */
      const b = .10 + .55 * l;
      cr = 10 + 50 * b + 46 * warm; cg = 13 + 58 * b + 26 * warm; cb = 16 + 66 * b + 16 * warm;
    }
    x.fillStyle = hex(cr, cg, cb);
    x.beginPath();
    x.moveTo(bx - w, by);
    x.quadraticCurveTo(cx - w * .35, cy, tipx, tipy);
    x.quadraticCurveTo(cx + w * .35, cy, bx + w, by);
    x.closePath(); x.fill();
  }
  /* debris — fallen needles, twigs, small stones scattered in the grass */
  for (let i = 0; i < (opt.debris || 900); i++) {
    const dx = rnd() * W, dy = H * (.94 + rnd() * .06);
    const r = 1 + rnd() * 2.4;
    const dn = rnd();
    x.fillStyle = dn < .55 ? 'rgba(38,46,40,.5)' : dn < .8 ? 'rgba(70,74,64,.4)' : 'rgba(26,30,34,.55)';
    x.beginPath(); x.arc(dx, dy, r, 0, TAU); x.fill();
    if (rnd() > .7) { x.fillRect(dx, dy, 4 + rnd() * 9, 1.2); }
  }
  /* a wet sheen along the base of the grass — moisture catching light */
  const sheen = x.createLinearGradient(0, H - H * .10, 0, H);
  sheen.addColorStop(0, 'rgba(120,150,160,.05)');
  sheen.addColorStop(1, 'rgba(90,120,132,.16)');
  x.globalCompositeOperation = 'overlay';
  x.fillStyle = sheen; x.fillRect(0, H - H * .10, W, H * .10);
  x.globalCompositeOperation = 'source-over';
  overlayNoise(x, W, H, seed + 3);
  /* cold sky sheen on the crest, warm bounce from the core side */
  x.save(); x.clip();
  x.globalCompositeOperation = 'source-atop';
  const sk = x.createLinearGradient(0, H - H * peak * 1.05, 0, H);
  sk.addColorStop(0, 'rgba(130,168,176,.12)'); sk.addColorStop(.5, 'rgba(0,0,0,0)'); sk.addColorStop(1, 'rgba(0,0,0,.66)');
  x.fillStyle = sk; x.fillRect(0, 0, W, H);
  const rb = x.createLinearGradient(W, 0, W * .3, 0);
  rb.addColorStop(0, 'rgba(255,140,74,.13)'); rb.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = rb; x.fillRect(0, 0, W, H);
  x.restore(); x.globalCompositeOperation = 'source-over';
  return c;
}

/* angular rock slabs — a few faceted monolith fragments */
export function makeSlab(seed, opt) {
  opt = opt || {};
  const W = opt.w || 1024, H = opt.h || 640;
  const c = cvs(W, H), x = c.getContext('2d');
  const rnd = mulberry32(seed), n = noise2D(seed * 7 + 11);
  const blobs = opt.blobs || [[.30, .66, .34, .30], [.66, .80, .30, .24], [.48, .94, .44, .30]];
  blobs.forEach((b, bi) => {
    const cx = b[0] * W, cy = b[1] * H, rx = b[2] * W * .5, ry = b[3] * H * .8;
    x.beginPath();
    for (let a = 0; a <= 64; a++) {
      const t = a / 64 * TAU;
      const k = 1 + .14 * fbm(n, Math.cos(t) * 1.7 + bi * 9, Math.sin(t) * 1.7, 3, 2.1, .55);
      const px = cx + Math.cos(t) * rx * k, py = cy + Math.sin(t) * ry * k;
      a === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
    }
    x.closePath();
    const s = 1 - bi * .14;
    bodyFill(x, W, H, 26 * s, 32 * s, 33 * s);
    overlayNoise(x, W, H, seed + bi * 31);
    /* facets */
    for (let f = 0; f < 18; f++) {
      x.beginPath();
      const fx = cx + (rnd() - .5) * rx * 2, fy = cy + (rnd() - .5) * ry * 1.5;
      x.moveTo(fx, fy);
      for (let v = 0; v < 3; v++) x.lineTo(fx + (rnd() - .5) * rx * .8, fy + (rnd() - .5) * ry * .55);
      x.closePath();
      x.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.028)' : 'rgba(0,0,0,.13)';
      x.fill();
    }
    /* wet rim on the upper right — where the core's light lands */
    x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,158,96,.16)';
    x.beginPath();
    for (let a = 0; a <= 40; a++) {
      const t = a / 40 * Math.PI * .5;
      const k = 1 + .14 * fbm(n, Math.cos(t) * 1.7 + bi * 9, Math.sin(t) * 1.7, 3, 2.1, .55);
      const px = cx + Math.cos(t) * rx * k * .97, py = cy + Math.sin(t) * ry * k * .97;
      a === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
    }
    x.stroke();
  });
  return c;
}

/* an angular "data branch" leaning in from the corner — shard leaves and
   a few amber node dots along the limbs */
export function makeBough(seed) {
  const W = 1024, H = 768;
  const c = cvs(W, H), x = c.getContext('2d');
  const rnd = mulberry32(seed);
  const shard = texShardLocal();
  const tint = cvs(96, 96), tx = tint.getContext('2d');
  const leaves = [];
  function limb(px, py, ang, len, wid, depth) {
    const steps = 6;
    let cx = px, cy = py, a = ang;
    x.beginPath(); x.moveTo(cx, cy);
    for (let s = 0; s < steps; s++) {
      a += (rnd() - .5) * .34;
      cx += Math.cos(a) * len / steps; cy += Math.sin(a) * len / steps;
      x.lineTo(cx, cy);
    }
    x.lineCap = 'round'; x.lineWidth = wid;
    x.strokeStyle = 'rgba(' + (24 + depth * 4 | 0) + ',' + (21 + depth * 3 | 0) + ',' + (22 + depth * 3 | 0) + ',1)';
    x.stroke();
    /* a node dot where a limb bends — the branch carries data */
    x.fillStyle = 'rgba(255,138,74,.22)';
    x.beginPath(); x.arc(cx, cy, 2.6 + depth, 0, TAU); x.fill();
    if (depth < 3 && len > 40) {
      const k = depth === 0 ? 2 : 2;
      for (let i = 0; i < k; i++) limb(cx, cy, a + (rnd() - .5) * 1.3, len * (.6 + rnd() * .18), wid * .6, depth + 1);
    } else {
      for (let i = 0; i < 8; i++)
        leaves.push([cx + (rnd() - .5) * 70, cy + (rnd() - .5) * 70, rnd() * TAU, 14 + rnd() * 22, rnd()]);
    }
  }
  limb(W * 1.05, H * .04, Math.PI * .72, 420, 22, 0);
  limb(W * .82, -H * .02, Math.PI * .6, 300, 14, 1);
  leaves.forEach(l => {
    tx.clearRect(0, 0, 96, 96);
    tx.drawImage(shard, 0, 0, 96, 96);
    tx.globalCompositeOperation = 'source-in';
    const v = l[4];
    tx.fillStyle = hex(52 + v * 60, 16 + v * 20, 12 + v * 14);
    tx.fillRect(0, 0, 96, 96);
    tx.globalCompositeOperation = 'source-over';
    x.save(); x.translate(l[0], l[1]); x.rotate(l[2]);
    x.globalAlpha = .7 + v * .3;
    x.drawImage(tint, -l[3], -l[3], l[3] * 2, l[3] * 2);
    x.restore();
  });
  x.globalAlpha = 1;
  return c;
}
function texShardLocal() {
  const S = 96, c = cvs(S, S), x = c.getContext('2d');
  x.translate(S / 2, S * .92); x.scale(S / 2.2, -S / 2.2);
  x.beginPath();
  x.moveTo(0, .02);
  x.lineTo(-.34, .62); x.lineTo(-.08, .30); x.lineTo(.34, .74);
  x.lineTo(.10, .30); x.lineTo(.30, -.30); x.lineTo(-.12, .06);
  x.closePath();
  x.fillStyle = '#fff'; x.fill();
  return c;
}

/* a broken obelisk — the experiments chapter's ruin */
export function makeRuins(seed) {
  const W = 720, H = 900;
  const c = cvs(W, H), x = c.getContext('2d');
  const rnd = mulberry32(seed), n = noise2D(seed * 3 + 7);
  const cx = W * .42, topY = H * .06, botY = H * .96;
  const wTop = W * .16, wBot = W * .34;
  /* jagged top profile */
  x.beginPath();
  x.moveTo(cx - wTop, topY);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const yy = topY - (rnd() - .5) * H * .09;
    const xx = cx - wTop + t * wTop * 2;
    x.lineTo(xx, yy);
  }
  x.lineTo(cx + wBot, botY); x.lineTo(cx - wBot, botY); x.closePath();
  bodyFill(x, W, H, 22, 26, 27);
  overlayNoise(x, W, H, seed + 1);
  /* a broken seam down the middle */
  x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 2;
  let px = cx, py = topY;
  for (let i = 0; i < 30; i++) {
    py += H * .03; px += (rnd() - .5) * 8;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + 6, py + 6); x.stroke();
  }
  /* warm rim on the right flank */
  x.save(); x.clip();
  const rb = x.createLinearGradient(W, 0, W * .55, 0);
  rb.addColorStop(0, 'rgba(255,150,84,.14)'); rb.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = rb; x.fillRect(0, 0, W, H);
  x.restore(); x.globalCompositeOperation = 'source-over';
  return c;
}

/* a wide closing hill — the contact chapter's horizon */
export function makeHill(seed) {
  const W = 1600, H = 560;
  const c = cvs(W, H), x = c.getContext('2d');
  const n = noise2D(seed || 404);
  x.beginPath(); x.moveTo(0, H);
  for (let i = 0; i <= W; i += 3) {
    const t = i / W;
    const h = .38 + .20 * (fbm(n, t * 2.0, .5, 4, 2.1, .55) * .5 + .5)
                + .12 * (fbm(n, t * 6.5, 3.1, 3, 2.2, .5) * .5 + .5);
    x.lineTo(i, H - h * H * .9);
  }
  x.lineTo(W, H); x.closePath();
  bodyFill(x, W, H, 15, 19, 20);
  overlayNoise(x, W, H, 17);
  x.save(); x.clip();
  x.globalCompositeOperation = 'source-atop';
  const rb = x.createLinearGradient(W, 0, W * .45, 0);
  rb.addColorStop(0, 'rgba(255,148,80,.15)'); rb.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = rb; x.fillRect(0, 0, W, H);
  const sk = x.createLinearGradient(0, 0, 0, H);
  sk.addColorStop(0, 'rgba(120,160,172,.08)'); sk.addColorStop(1, 'rgba(0,0,0,.5)');
  x.fillStyle = sk; x.fillRect(0, 0, W, H);
  x.restore(); x.globalCompositeOperation = 'source-over';
  return c;
}

/* build the <img> for one .fg-el — called by the wiring in main.js */
export function fgImage(canvas) {
  const img = document.createElement('img');
  img.src = canvas.toDataURL('image/png');
  img.alt = '';
  img.width = canvas.width;
  img.height = canvas.height;
  img.loading = 'lazy';
  img.decoding = 'async';
  return img;
}
