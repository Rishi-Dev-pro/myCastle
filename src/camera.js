/* camera.js — the rig. Six composed shots strung on two Catmull-Rom curves
   (position and target). Scroll progress slides the rig along them; the frame
   loop damps that progress so the camera eases instead of snapping. */

import * as THREE from 'three';
import { clamp, lerp, smooth, damp } from './core.js';
import { vpW, vpH, camera } from './world.js';

/* waypoints, composed for a wide frame:
   0 arrival (hero)      — the wordmark, the monolith, the core behind
   1 the developer       — the tech labels float down the left
   2 the work            — the heart of the monolith, head-on
   3 experiments         — the dark pines and the open lab ground
   4 the exit (contact)  — lifted, the whole landscape, core centred
   5 colophon (footer)   — turned back down the path */
export const CAM = [
  { p: [ 0.0, 3.35, 14.4 ], t: [ 0.0, 7.60, -19.0 ], fov: 34 },  /* 0 arrival    */
  { p: [ -6.4, 2.20, 11.6 ], t: [ 0.6, 7.00, -13.5 ], fov: 45 },  /* 1 developer  */
  { p: [ 0.8, 3.10,  1.6 ], t: [ 0.0, 8.80, -21.5 ], fov: 38 },  /* 2 work       */
  { p: [ 6.0, 2.00, -4.0 ], t: [ -1.6, 7.80, -19.0 ], fov: 44 },  /* 3 experiments*/
  { p: [ 0.0, 7.60, -13.5 ], t: [ 0.0, 14.5, -40.0 ], fov: 42 },  /* 4 exit       */
  { p: [ 0.0, 10.4, -17.5 ], t: [ 0.0, 3.20, -30.0 ], fov: 46 }   /* 5 colophon   */
];

export const RIG = { prog: 0, smooth: 0, mx: 0, my: 0, tmx: 0, tmy: 0, intro: 0, focus: -1, focusAmt: 0 };

let curveP, curveT, tmpCam;
const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3();

export function aspectFix() { return clamp((1.62 - vpW() / vpH()) / 1.05, 0, 1); }

function fitAspect(p, t, fov) {
  const nf = aspectFix();
  if (nf <= 0) return fov;
  _d.subVectors(p, t).normalize();
  p.addScaledVector(_d, nf * 8.2);
  p.y += nf * 1.1;
  return fov * (1 + nf * .40);
}

export function buildRig() {
  curveP = new THREE.CatmullRomCurve3(CAM.map(c => new THREE.Vector3(c.p[0], c.p[1], c.p[2])), false, 'catmullrom', .42);
  curveT = new THREE.CatmullRomCurve3(CAM.map(c => new THREE.Vector3(c.t[0], c.t[1], c.t[2])), false, 'catmullrom', .42);
  tmpCam = new THREE.PerspectiveCamera(CAM[0].fov, vpW() / vpH(), .35, 220);
}

export function applyCamera() {
  const N = CAM.length - 1;
  const u = clamp(RIG.smooth / N, 0, 1);
  curveP.getPoint(u, _p); curveT.getPoint(u, _t);
  const i = clamp(Math.floor(RIG.smooth), 0, N - 1), f = clamp(RIG.smooth - i, 0, 1);
  let fov = lerp(CAM[i].fov, CAM[i + 1].fov, f);
  fov = fitAspect(_p, _t, fov);

  /* the opening dolly: a long lens easing in from further back */
  const io = 1 - RIG.intro;
  _p.z += io * 5.6; _p.y += io * 0.65; fov += io * 8;

  /* parallax — a hand-held drift, never enough to break the frame */
  const par = 1 - smooth(0, 1.6, RIG.smooth) * .55;
  _p.x += RIG.mx * 0.62 * par; _p.y += RIG.my * 0.34 * par;
  _t.x -= RIG.mx * 0.20 * par; _t.y -= RIG.my * 0.12 * par;

  camera.position.copy(_p);
  camera.lookAt(_t);
  if (Math.abs(camera.fov - fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

export function stepRig(dt, reduce) {
  RIG.smooth = reduce ? RIG.prog : damp(RIG.smooth, RIG.prog, 5.2, dt);
  RIG.mx = damp(RIG.mx, RIG.tmx, 2.6, dt);
  RIG.my = damp(RIG.my, RIG.tmy, 2.6, dt);
  applyCamera();
}
