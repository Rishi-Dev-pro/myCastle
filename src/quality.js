/* quality.js — decide how much the world is allowed to cost.
   Quality starts from device shape and can degrade at runtime: if frames
   are consistently slow the render scale steps down, and it creeps back up
   when there is headroom. Everything stays above a readable floor. */

import { clamp } from './core.js';
import { vpW, vpH } from './world.js';

export const PROFILE = { low: false, coarse: false, reduce: false, dprCap: 1.8 };

export function detectProfile() {
  const Q = new URLSearchParams(location.search);
  const qs = (k, d) => { const v = Q.get(k); return v === null ? d : v; };
  const qn = (k, d) => { const v = Q.get(k); return v === null ? d : parseFloat(v); };
  const coarse = matchMedia('(hover: none)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const forceLow = qs('q', '') === 'low';
  const isMobile = Math.min(vpW(), vpH()) < 780 || coarse;
  const dpr = devicePixelRatio || 1;
  /* medium: tablets and phones with good panels get effects but lighter counts;
     low: small/coarse screens, or the ?q=low override */
  const low = forceLow || (isMobile && (dpr > 3 || reduce));
  PROFILE.low = low;
  PROFILE.coarse = coarse;
  PROFILE.reduce = reduce;
  PROFILE.dprCap = qn('dpr', low ? 1.4 : isMobile ? 1.6 : 1.8);
  PROFILE.shadow = qs('shadow', low ? '0' : '1') !== '0';
  PROFILE.post = qs('post', '1') !== '0';
  PROFILE.adapt = qs('adapt', '1') !== '0';
  return PROFILE;
}

/* runtime governor — the renderer trades resolution for frame rate */
export const GOV = { scale: 1, acc: 0, n: 0 };

export function governorStep(rawDt, onResize) {
  if (!PROFILE.adapt) return;
  GOV.acc += rawDt; GOV.n++;
  if (GOV.n >= 40 || GOV.acc > .9) {
    const avg = GOV.acc / GOV.n;
    GOV.acc = 0; GOV.n = 0;
    if (avg > .0230 && GOV.scale > .55) {
      GOV.scale = Math.max(.55, GOV.scale * (avg > .05 ? .64 : .85));
      onResize();
    } else if (avg < .0138 && GOV.scale < 1) {
      GOV.scale = Math.min(1, GOV.scale + .08);
      onResize();
    }
  }
}

export function effectiveDpr() {
  return Math.min(devicePixelRatio || 1, PROFILE.dprCap) * GOV.scale;
}
