/* world.js — the live environment. Everything the camera walks through is
   generated here at boot: sky, ridge, ground, the central monolith, the core,
   the pylon path, the data pines, rocks, the giant wordmark, floating tech
   labels, and the atmosphere (haze, embers, falling shards, ripples, wisps). */

import * as THREE from 'three';
import { cvs, TAU, clamp, lerp, damp, sat, smooth, easeOut, mulberry32, noise2D, fbm, fbmCanvas, texGlow } from './core.js';
import {
  texSky, texRidge, texGrid, texCore, texMote, texShard, texWisp, texDot,
  texStonePBR, texTrimPBR, texGroundPBR, texPathPBR, texBarkPBR, texMoon, texClouds, envNight
} from './textures.js';
import { TECH_FLOATS } from './projects.js';

export const WORLD = {};
export const swayers = [];
export const PERF = { scale: 1, acc: 0, n: 0, locked: false };

/* --------------------------------------------------------- globals */
export let renderer, scene, camera, maxAniso = 1;

export function setQualityOpts(opts) {
  Object.assign(PERF, opts);
}

/* --------------------------------------------------------- helpers */
export function vpW() { return document.documentElement.clientWidth || innerWidth; }
export function vpH() { return document.documentElement.clientHeight || innerHeight; }

export function hdr(r, g, b) { return new THREE.Color().setRGB(r, g, b); }

export function tx(canvasEl, o) {
  o = o || {};
  const t = new THREE.CanvasTexture(canvasEl);
  t.wrapS = t.wrapT = o.wrap || THREE.ClampToEdgeWrapping;
  if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
  t.anisotropy = Math.min(o.aniso || 8, maxAniso);
  if (o.srgb !== false) t.encoding = THREE.sRGBEncoding;
  t.needsUpdate = true;
  return t;
}

function surface(t, rep, o) {
  o = o || {};
  const wrap = THREE.RepeatWrapping, aniso = o.aniso || 8;
  const m = new THREE.MeshStandardMaterial({
    map: tx(t.map, { wrap, repeat: rep, aniso }),
    normalMap: tx(t.normal, { wrap, repeat: rep, srgb: false, aniso }),
    normalScale: new THREE.Vector2(o.normal === undefined ? .8 : o.normal, o.normal === undefined ? .8 : o.normal),
    color: o.color === undefined ? 0xffffff : o.color,
    roughness: o.roughness === undefined ? 1 : o.roughness,
    metalness: o.metalness === undefined ? .02 : o.metalness,
    envMapIntensity: o.env === undefined ? .55 : o.env
  });
  if (WORLD.env) m.envMap = WORLD.env;
  if (t.rough) m.roughnessMap = tx(t.rough, { wrap, repeat: rep, srgb: false });
  if (t.ao) m.aoMap = tx(t.ao, { wrap, repeat: rep, srgb: false });
  return m;
}

const LIB = {};
const lib = (k, f) => (LIB[k] || (LIB[k] = f()));
const panel = () => lib('panel', () => texStonePBR());
const granite = () => lib('granite', () => texStonePBR());
const trim = () => lib('trim', () => texTrimPBR());

/* shared sanctuary materials — built once, used everywhere */
let SANCT = null;
function sanctMat() {
  if (SANCT) return SANCT;
  const p = panel();
  SANCT = {
    stone: surface(p, [2.2, 1.4], { color: 0x9aa4a6, normal: 1.5, roughness: .86, env: .5 }),
    trim: surface(trim(), [1.6, .9], { color: 0xbcc4c4, normal: 1.05, roughness: .82, env: .55 })
  };
  return SANCT;
}
const warmFace = () => new THREE.MeshBasicMaterial({ color: hdr(2.6, .6, .2), toneMapped: false, fog: false });

function mergeGeos(list) {
  let vN = 0, iN = 0;
  list.forEach(g => { vN += g.attributes.position.count; iN += g.index.count; });
  const pos = new Float32Array(vN * 3), nor = new Float32Array(vN * 3), uv = new Float32Array(vN * 2);
  const idx = vN > 65535 ? new Uint32Array(iN) : new Uint16Array(iN);
  let vo = 0, io = 0;
  list.forEach(g => {
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    uv.set(g.attributes.uv.array, vo * 2);
    const gi = g.index.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
    io += gi.length; vo += g.attributes.position.count;
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/* --------------------------------------------------------- gl */
export function initGL(opts) {
  opts = opts || {};
  renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById('gl'),
    antialias: !opts.post,
    alpha: false,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, opts.dprCap || 1.8));
  renderer.setSize(vpW(), vpH(), true);
  renderer.outputEncoding = opts.post ? THREE.LinearEncoding : THREE.sRGBEncoding;
  renderer.toneMapping = opts.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x05070a, 1);
  if (opts.shadow) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  maxAniso = renderer.capabilities.getMaxAnisotropy();
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070b10, 0.0135);
  scene.background = new THREE.Color(0x05080c);
  camera = new THREE.PerspectiveCamera(36, vpW() / vpH(), .35, 240);
  camera.layers.enable(0); camera.layers.enable(1); camera.layers.enable(2);
  scene.add(camera);
  /* procedural environment for PBR reflections — moon, sky, warm bounce */
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = new THREE.CanvasTexture(envNight());
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    const envRT = pmrem.fromEquirectangular(envTex);
    /* applied per-material below so only wet/stone surfaces pay the env cost */
    WORLD.env = envRT.texture;
    pmrem.dispose(); envTex.dispose();
  } catch (e) { /* env is a luxury; the scene still works without it */ }
}

/* --------------------------------------------------------- the shell */
const PODIUM = 2.2;
const STEPS = 10;
const STAIR_Z0 = -17.0;
const STAIR_RUN = .52;
const STAIR_W = 6.6;
const MONO_Z = -30;

/* an irregular, bevel-edged stone mass — the basic building block of the
   sanctuary. Extrudes a jittered rounded polygon upward with chamfered
   edges, so nothing reads as a perfect box. */
function extrudeMass(w, d, h, opt) {
  opt = opt || {};
  const rnd = mulberry32(opt.seed || 11);
  const jx = opt.jitter || .12, cr = Math.min(w, d) * (opt.corner || .1);
  const pts = [];
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * TAU;
    const ex = Math.pow(Math.abs(Math.cos(a)), .34) * Math.sign(Math.cos(a));
    const ey = Math.pow(Math.abs(Math.sin(a)), .34) * Math.sign(Math.sin(a));
    pts.push(new THREE.Vector2(ex * (w / 2 - cr) * (1 + (rnd() - .5) * jx),
                               ey * (d / 2 - cr) * (1 + (rnd() - .5) * jx)));
  }
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {
    depth: h, bevelEnabled: true,
    bevelThickness: opt.bevelT || .4, bevelSize: opt.bevelS || .3, bevelSegments: 2, steps: 1
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, h / 2, 0);
  return geo;
}

const nTerrain = noise2D(511);
function displaceTerrain(geo) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const wz = -y;
    let h = fbm(nTerrain, x * .05, wz * .05, 4, 2.1, .5) * 1.7;
    h += fbm(nTerrain, x * .16 + 41, wz * .16 + 41, 2, 2, .5) * .4;
    const nearPath = smooth(5.4, 1.4, Math.abs(x));
    const zPath = smooth(-36, 5, wz) * smooth(16, 7, -wz);
    const site = smooth(14, 8, Math.abs(x)) * smooth(-21, -25, wz) * smooth(-45, -38, -wz);
    const flat = Math.max(nearPath * zPath, site);
    h *= 1 - flat * .94;
    p.setZ(i, h);
  }
  geo.computeVertexNormals();
}

function buildShell() {
  const S = sanctMat();

  /* sky */
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(420, 210),
    new THREE.MeshBasicMaterial({ color: hdr(.72, .80, .92), map: tx(texSky()),
      depthWrite: false, fog: false, toneMapped: false }));
  sky.position.set(0, 74, -120); sky.renderOrder = 0;
  scene.add(sky); WORLD.sky = sky;

  /* drifting cloud strata above the ridge */
  WORLD.clouds = [];
  const cloudTex = tx(texClouds(), { wrap: THREE.RepeatWrapping, repeat: [1.6, 1] });
  [[-70, 92, 460, 132, 0, .16, 0x8fa8bd], [-34, 118, 400, 100, 16, .11, 0x5d7a93]].forEach((c, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(c[2], c[3]),
      new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: c[5],
        depthWrite: false, fog: false, toneMapped: false, color: c[6] }));
    m.position.set(c[4], c[1], c[0]); m.renderOrder = 1;
    m.userData = { x0: m.position.x, sp: .05 + i * .02, ph: i * 2.1, amp: 8 + i * 5 };
    scene.add(m); WORLD.clouds.push(m);
  });

  /* treeline — three depth layers of forest silhouette */
  const tl = texRidge();
  [[-112, 7, 460, 46, .60], [-96, 13, 420, 40, .46], [-86, 21, 380, 32, .32]].forEach((r, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r[2], r[3]),
      new THREE.MeshBasicMaterial({ map: tx(tl, { wrap: THREE.RepeatWrapping, repeat: [1.3 + i * .5, 1] }),
        transparent: true, depthWrite: false, fog: false, opacity: r[4], color: 0x03070a }));
    m.position.set(0, r[1], r[0]); m.renderOrder = 1;
    scene.add(m);
  });

  /* terrain — displaced, wet ground */
  const gT = texGroundPBR();
  const groundMat = new THREE.MeshStandardMaterial({
    map: tx(gT.map, { wrap: THREE.RepeatWrapping, repeat: [10, 7], aniso: 8 }),
    normalMap: tx(gT.normal, { wrap: THREE.RepeatWrapping, repeat: [10, 7], srgb: false, aniso: 8 }),
    roughnessMap: tx(gT.rough, { wrap: THREE.RepeatWrapping, repeat: [10, 7], srgb: false }),
    normalScale: new THREE.Vector2(.45, .45), roughness: .94, metalness: 0,
    color: 0x8f9c9e, envMapIntensity: .45
  });
  const segs = PERF.low ? 60 : 108;
  const groundGeo = new THREE.PlaneGeometry(200, 220, segs, Math.round(segs * .68));
  displaceTerrain(groundGeo);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -26);
  ground.receiveShadow = true;
  scene.add(ground); WORLD.floor = ground; WORLD.floorMat = groundMat;

  /* wet flagstone path to the entrance */
  const pT = texPathPBR();
  const pathMat = new THREE.MeshStandardMaterial({
    map: tx(pT.map, { wrap: THREE.RepeatWrapping, repeat: [4.6, 1], aniso: 12 }),
    normalMap: tx(pT.normal, { wrap: THREE.RepeatWrapping, repeat: [4.6, 1], srgb: false, aniso: 12 }),
    roughnessMap: tx(pT.rough, { wrap: THREE.RepeatWrapping, repeat: [4.6, 1], srgb: false }),
    normalScale: new THREE.Vector2(.4, .4), roughness: .55, metalness: .04,
    color: 0x9aa6ab, envMapIntensity: 1.0
  });
  if (WORLD.env) pathMat.envMap = WORLD.env;
  const path = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 22), pathMat);
  path.rotation.x = -Math.PI / 2; path.position.set(0, .10, -6);
  path.receiveShadow = true;
  scene.add(path); WORLD.path = path;

  /* puddles — dark glossy water catching the moon */
  WORLD.puddles = [];
  const pudMat = new THREE.MeshStandardMaterial({ color: 0x05080b, roughness: .05, metalness: 0, envMapIntensity: 1.5 });
  if (WORLD.env) pudMat.envMap = WORLD.env;
  [[-5.6, -3.6, 3.2, 1.8], [7.0, -6.8, 2.4, 1.4], [-9.4, -12.4, 3.8, 1.6]].forEach(p => {
    const pud = new THREE.Mesh(new THREE.PlaneGeometry(p[2], p[3]), pudMat);
    pud.rotation.x = -Math.PI / 2; pud.position.set(p[0], .10, p[1]);
    pud.receiveShadow = true;
    scene.add(pud); WORLD.puddles.push(pud);
  });

  /* the plinth — the sanctuary's stone platform */
  const plinth = new THREE.Mesh(extrudeMass(24, 15, PODIUM, { seed: 19, jitter: .10, corner: .16, bevelT: .5, bevelS: .3 }), S.stone);
  plinth.position.set(0, 0, MONO_Z);
  plinth.castShadow = true; plinth.receiveShadow = true;
  scene.add(plinth);
  const cope = new THREE.Mesh(extrudeMass(25.4, 16.4, .34, { seed: 23, jitter: .06, corner: .14 }), S.trim);
  cope.position.set(0, PODIUM - .17, MONO_Z);
  cope.receiveShadow = true;
  scene.add(cope);

  /* the flight — worn steps up to the plinth */
  const treads = [], cheeks = [];
  for (let i = 0; i < STEPS; i++) {
    const y = (i + 1) * (PODIUM / STEPS), z = STAIR_Z0 - (i + .5) * STAIR_RUN;
    const w = STAIR_W + (STEPS - i) * .07;
    const t = new THREE.BoxGeometry(w, PODIUM / STEPS + .05, STAIR_RUN + .05);
    const tp = t.attributes.position;
    for (let v = 0; v < tp.count; v++) tp.setY(v, tp.getY(v) + fbm(nTerrain, v * .7, i * 3, 2, 2, .5) * .018);
    t.translate(0, y - (PODIUM / STEPS) / 2, z);
    treads.push(t);
    [-1, 1].forEach(s => cheeks.push(new THREE.BoxGeometry(.7, 1.4, STAIR_RUN + .06)
      .translate(s * (w / 2 + .38), y - .28, z)));
  }
  const stair = new THREE.Mesh(mergeGeos(treads), S.stone);
  stair.receiveShadow = true; stair.castShadow = true;
  scene.add(stair);
  const rail = new THREE.Mesh(mergeGeos(cheeks), S.trim);
  rail.receiveShadow = true; rail.castShadow = true;
  scene.add(rail);
}

/* --------------------------------------------------- the sanctuary
   A dark stone fortress-temple rising out of the fog: a foundation tier
   holding an arched entrance, a main tower with window rows, cornices,
   flanking towers and a roof finial. Every mass is an irregular,
   bevel-edged extrusion — carved stone, not stacked boxes. The warm
   vertical spine cuts the night down the tower's front. */
function buildMonolith() {
  const g = new THREE.Group();
  const S = sanctMat();
  const winMat = warmFace();
  const winGlowMat = new THREE.MeshBasicMaterial({
    map: tx(texDot('rgba(255,180,110,.9)', 'rgba(255,120,60,.25)')),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .5
  });
  const seamMat = new THREE.MeshBasicMaterial({ color: hdr(.95, .32, .13), transparent: true, opacity: .5, toneMapped: false });
  const paper = new THREE.MeshBasicMaterial({ color: hdr(1.3, .55, .22), fog: true, toneMapped: false });
  const grid = new THREE.MeshBasicMaterial({ map: tx(texGrid()), transparent: true, depthWrite: false, fog: true });
  WORLD.paper = paper;
  const y0 = PODIUM;

  const slot = (x, y, z, w, h) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), winMat);
    f.position.set(x, y, z); g.add(f);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.0, h * 2.0), winGlowMat);
    gl.position.set(x, y, z + .12); gl.renderOrder = 3; g.add(gl);
  };
  const sideSlot = (sx, y, z, rotY, w, h) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), winMat);
    f.position.set(sx, y, z); f.rotation.y = rotY; g.add(f);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.0, h * 2.0), winGlowMat);
    gl.position.set(sx + Math.sin(rotY) * .12, y, z + Math.cos(rotY) * .12);
    gl.rotation.y = rotY; gl.renderOrder = 3; g.add(gl);
  };

  /* foundation tier */
  const base = new THREE.Mesh(extrudeMass(17, 10.5, 4.6, { seed: 21, jitter: .14, corner: .12 }), S.stone);
  base.position.set(0, y0, MONO_Z); base.castShadow = base.receiveShadow = true;
  g.add(base);

  /* arched entrance — a wall ring with a dark doorway holding the heart */
  const archOuter = new THREE.Shape();
  archOuter.moveTo(-1.85, -.7); archOuter.lineTo(-1.85, 3.25);
  archOuter.lineTo(1.85, 3.25); archOuter.lineTo(1.85, -.7); archOuter.closePath();
  const archHole = new THREE.Path();
  archHole.moveTo(-1.45, -.6); archHole.lineTo(-1.45, 1.85);
  archHole.quadraticCurveTo(-1.45, 2.95, 0, 2.95);
  archHole.quadraticCurveTo(1.45, 2.95, 1.45, 1.85);
  archHole.lineTo(1.45, -.6); archHole.closePath();
  archOuter.holes.push(archHole);
  const archMesh = new THREE.Mesh(new THREE.ShapeGeometry(archOuter, 10), S.stone);
  archMesh.position.set(0, y0 + .1, MONO_Z + 5.26);
  g.add(archMesh);
  const heart = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.0), paper);
  heart.position.set(0, y0 + 1.2, MONO_Z + 5.29); g.add(heart);
  const heartGrid = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.0), grid);
  heartGrid.position.set(0, y0 + 1.2, MONO_Z + 5.30); heartGrid.renderOrder = 3; g.add(heartGrid);
  /* dark recess frame around the doorway */
  const recess = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 4.7),
    new THREE.MeshBasicMaterial({ color: 0x04060a, fog: true }));
  recess.position.set(0, y0 + 1.25, MONO_Z + 5.245); g.add(recess);

  slot(-4.6, y0 + 3.2, MONO_Z + 5.26, .5, 1.5);
  slot(4.6, y0 + 3.2, MONO_Z + 5.26, .5, 1.5);

  /* cornice A — the first lit seam */
  const cornA = new THREE.Mesh(extrudeMass(18.6, 12.2, .9, { seed: 31, jitter: .08, corner: .12 }), S.trim);
  cornA.position.set(0, y0 + 4.6, MONO_Z); cornA.castShadow = true; cornA.receiveShadow = true;
  g.add(cornA);
  const seamA = new THREE.Mesh(new THREE.BoxGeometry(12.4, .08, 9.6), seamMat);
  seamA.position.set(0, y0 + 4.58, MONO_Z); g.add(seamA);

  /* main tower with window rows */
  const tower = new THREE.Mesh(extrudeMass(12, 8.2, 7.4, { seed: 41, jitter: .18, corner: .14 }), S.stone);
  tower.position.set(0, y0 + 5.5, MONO_Z); tower.castShadow = tower.receiveShadow = true;
  g.add(tower);
  [-3.2, 3.2].forEach(x => [y0 + 8.8, y0 + 10.6, y0 + 12.2].forEach(y => slot(x, y, MONO_Z + 4.12, .4, 1.1)));
  [-1, 1].forEach(s => sideSlot(s * 6.1, y0 + 10.4, MONO_Z, s * Math.PI / 2, .34, 1.2));

  /* the warm spine — a strip of light down the tower's front */
  const spine = new THREE.Mesh(new THREE.PlaneGeometry(.4, 14.6),
    new THREE.MeshBasicMaterial({ color: hdr(2.3, .58, .2), toneMapped: false,
      transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }));
  spine.position.set(0, y0 + 8.6, MONO_Z + 4.13);
  g.add(spine); WORLD.spine = spine;

  /* cornice B */
  const cornB = new THREE.Mesh(extrudeMass(13.2, 9.4, .8, { seed: 51, jitter: .07, corner: .14 }), S.trim);
  cornB.position.set(0, y0 + 12.9, MONO_Z); cornB.castShadow = true; cornB.receiveShadow = true;
  g.add(cornB);
  const seamB = new THREE.Mesh(new THREE.BoxGeometry(8.8, .07, 7.0), seamMat);
  seamB.position.set(0, y0 + 12.88, MONO_Z); g.add(seamB);

  /* upper tower */
  const upTower = new THREE.Mesh(extrudeMass(8.6, 6.2, 5.0, { seed: 61, jitter: .2, corner: .16 }), S.stone);
  upTower.position.set(0, y0 + 13.7, MONO_Z); upTower.castShadow = upTower.receiveShadow = true;
  g.add(upTower);
  slot(0, y0 + 15.2, MONO_Z + 3.12, .4, 1.1);
  [-1, 1].forEach(s => sideSlot(s * 4.3, y0 + 15.6, MONO_Z, s * Math.PI / 2, .3, 1.0));

  /* roof plate + finial */
  const roof = new THREE.Mesh(extrudeMass(9.8, 7.2, 1.1, { seed: 71, jitter: .1, corner: .16 }), S.trim);
  roof.position.set(0, y0 + 18.7, MONO_Z); roof.castShadow = true; roof.receiveShadow = true;
  g.add(roof);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.1, 3.6, 3.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x262c30, roughness: .55, metalness: .3, envMapIntensity: .5 }));
  if (WORLD.env) cap.material.envMap = WORLD.env;
  cap.position.set(0, y0 + 20.9, MONO_Z); cap.castShadow = true;
  g.add(cap);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(.05, .5, 1.7, 6), S.trim);
  spire.position.set(0, y0 + 23.4, MONO_Z); g.add(spire);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), warmFace());
  beacon.position.set(0, y0 + 24.3, MONO_Z); g.add(beacon);
  const beaconGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), winGlowMat);
  beaconGlow.position.set(0, y0 + 24.3, MONO_Z); beaconGlow.renderOrder = 4; g.add(beaconGlow);

  /* flanking towers */
  [-1, 1].forEach((s, i) => {
    const ft = new THREE.Mesh(extrudeMass(4.6, 4.0, 8.2, { seed: 81 + i * 10, jitter: .16, corner: .18 }), S.stone);
    ft.position.set(s * 10.4, y0 + 4.1, MONO_Z); ft.castShadow = ft.receiveShadow = true;
    g.add(ft);
    const fc = new THREE.Mesh(extrudeMass(5.6, 5.0, .7, { seed: 95 + i, jitter: .08, corner: .16 }), S.trim);
    fc.position.set(s * 10.4, y0 + 8.2, MONO_Z); fc.castShadow = true;
    g.add(fc);
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(.06, 1.5, 1.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x262c30, roughness: .55, metalness: .3, envMapIntensity: .5 }));
    if (WORLD.env) fp.material.envMap = WORLD.env;
    fp.position.set(s * 10.4, y0 + 9.35, MONO_Z); g.add(fp);
    sideSlot(s * 8.38, y0 + 4.8, MONO_Z, -s * Math.PI / 2, .32, .9);
  });

  /* buttress masses flanking the flight */
  const butt = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 3.6), S.stone);
  butt.position.set(-7.6, 1.15, MONO_Z + 8.4); butt.rotation.z = .34; butt.castShadow = true;
  g.add(butt);
  const butt2 = butt.clone();
  butt2.position.set(7.6, 1.15, MONO_Z + 8.4); butt2.rotation.z = -.34;
  g.add(butt2);

  WORLD.monolithTop = y0 + 25.0;
  scene.add(g); WORLD.monolith = g;

  /* the glow the heart pushes out over the steps */
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(26, 14),
    new THREE.MeshBasicMaterial({ map: tx(texGlow('rgba(255,150,66,.80)', 'rgba(240,96,26,.24)')),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .28 }));
  spill.position.set(0, PODIUM + 2.2, MONO_Z + 7.2); spill.renderOrder = 2;
  scene.add(spill); WORLD.hallHalo = spill;

  /* the band of mist separating the sanctuary from the treeline */
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(70, 22),
    new THREE.MeshBasicMaterial({ map: tx(texGlow('rgba(150,178,190,.62)', 'rgba(104,138,154,.20)')),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .16 }));
  mist.position.set(0, PODIUM - 1.2, MONO_Z + 11); mist.renderOrder = 2;
  scene.add(mist);
}

/* --------------------------------------------------------- the core
   The amber sphere that hangs behind the monolith — the mind of the
   whole landscape. Breathes; the halo in front of it is what moves. */
const CORE = { x: 15.5, y: 26, z: -52, r: 5.4 };
function buildCore() {
  const disc = new THREE.Mesh(new THREE.SphereGeometry(CORE.r, 48, 48),
    new THREE.MeshBasicMaterial({ map: tx(texCore()), color: hdr(3.4, .62, .20),
      toneMapped: false }));
  disc.position.set(CORE.x, CORE.y, CORE.z);
  scene.add(disc); WORLD.core = disc;

  const halo = new THREE.Mesh(new THREE.PlaneGeometry(CORE.r * 6.2, CORE.r * 6.2),
    new THREE.MeshBasicMaterial({ map: tx(texGlow('rgba(255,150,90,.85)', 'rgba(216,90,44,.26)')),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .5 }));
  halo.position.set(CORE.x, CORE.y, CORE.z - .3); halo.renderOrder = 0;
  scene.add(halo); WORLD.coreHalo = halo;
  /* corona — a faint outer glow so the core reads as a light source */
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(CORE.r * 14, CORE.r * 14),
    new THREE.MeshBasicMaterial({ map: tx(texGlow('rgba(255,150,90,.5)', 'rgba(216,90,44,.12)')),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .16 }));
  corona.position.set(CORE.x, CORE.y, CORE.z - .5); corona.renderOrder = 0;
  scene.add(corona); WORLD.coreCorona = corona;

  /* the moon — a real cold disc, high and to the right, source of the key */
  const moon = new THREE.Mesh(new THREE.SphereGeometry(8.5, PERF.low ? 28 : 48, PERF.low ? 28 : 48),
    new THREE.MeshBasicMaterial({ map: tx(texMoon()), color: hdr(1.05, 1.12, 1.22),
      toneMapped: false, fog: false }));
  moon.position.set(26, 51, -104);
  scene.add(moon); WORLD.moon = moon;
  const moonHalo = new THREE.Mesh(new THREE.PlaneGeometry(38, 38),
    new THREE.MeshBasicMaterial({ map: tx(texGlow('rgba(176,202,220,.55)', 'rgba(120,150,175,.16)')),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .45 }));
  moonHalo.position.set(26, 51, -104.8); moonHalo.renderOrder = 0;
  scene.add(moonHalo); WORLD.moonHalo = moonHalo;
}
function placeCore() {
  if (!WORLD.core) return;
  const x = CORE.x * (1 - .35 * aspectFixStatic());
  WORLD.core.position.x = x;
  WORLD.coreHalo.position.x = x;
}
let aspectFixStatic = () => 0;

/* --------------------------------------------------------- the pylons
   Light beacons along the path — thin stone obelisks with a burning cap.
   They are the lanterns of this world: the path is marked by light. */
function buildPylon(x, z, s) {
  const stone = sanctMat().stone;
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.5, .64, .28, 7), stone);
  base.position.y = .14; base.castShadow = true; g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.10, .16, 1.1, 6), stone);
  post.position.y = .83; post.castShadow = true; g.add(post);
  const box = new THREE.Mesh(new THREE.BoxGeometry(.64, .82, .64), stone);
  box.position.y = 1.8; box.castShadow = true; g.add(box);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(.46, .32, 6), stone);
  cap.position.y = 2.37; g.add(cap);
  /* the warm window */
  const win = new THREE.Mesh(new THREE.PlaneGeometry(.36, .5), warmFace());
  win.position.set(0, 1.8, .323); g.add(win);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0),
    new THREE.MeshBasicMaterial({ map: tx(texDot('rgba(255,190,130,.8)', 'rgba(255,120,60,.25)')),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .42 }));
  glow.position.y = 1.9; glow.renderOrder = 2; glow.userData.billboard = true;
  g.add(glow);
  WORLD.pylonGlows = WORLD.pylonGlows || []; WORLD.pylonGlows.push(glow);

  if (WORLD.pylonLights.length < 9) {
    const lt = new THREE.PointLight(0xff7a3d, 1.15, 9, 2);
    lt.position.set(0, 1.95, 0);
    g.add(lt);
    WORLD.pylonLights.push(lt);
  }
  g.position.set(x, 0, z); g.scale.setScalar(s || 1);
  scene.add(g);
}

/* --------------------------------------------------------- the forest
   Distant woods are one instanced draw call of two tree archetypes;
   the near trees are individual pines with bark and foliage materials
   and a few faint amber node dots — the last trace of the old identity. */
function pineArchetype(seed, H) {
  const rnd = mulberry32(seed);
  const parts = [new THREE.CylinderGeometry(.13, .26, H * .34, 8)];
  const tiers = 3 + ((rnd() * 2) | 0);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const w = 1.05 * (1 - t * .55);
    const hh = H * .5 / tiers * 1.6;
    const cone = new THREE.ConeGeometry(w, hh, 10);
    const p = cone.attributes.position;
    for (let k = 0; k < p.count; k++) {
      /* rim vertices droop and bulge — organic silhouette */
      const y = p.getY(k), rim = Math.abs(y) > hh * .42;
      const j = 1 + (rnd() - .5) * .32 + (rim ? (rnd() - .5) * .22 : 0);
      p.setXYZ(k, p.getX(k) * j, y + (rim ? (rnd() - .5) * hh * .06 : 0), p.getZ(k) * j);
    }
    cone.computeVertexNormals();
    cone.translate(0, H * .34 + (i + .5) * hh, 0);
    parts.push(cone);
  }
  return mergeGeos(parts);
}

function buildDataPine(seed, x, z, scale) {
  const rnd = mulberry32(seed);
  const g = new THREE.Group();
  const H = 3.6 + rnd() * 3.2;
  const barkT = texBarkPBR();
  const barkMat = new THREE.MeshStandardMaterial({
    map: tx(barkT.map, { wrap: THREE.RepeatWrapping, repeat: [1, 1.6] }),
    normalMap: tx(barkT.normal, { wrap: THREE.RepeatWrapping, repeat: [1, 1.6], srgb: false }),
    normalScale: new THREE.Vector2(.7, .7), roughness: .95, metalness: 0,
    color: 0x7a6756, envMapIntensity: .35
  });
  if (WORLD.env) barkMat.envMap = WORLD.env;
  const folMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(.37, .15, .10 + rnd() * .04), roughness: 1, metalness: 0, envMapIntensity: .3
  });
  const trunkH = H * .42;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.16 + rnd() * .1, .3 + rnd() * .12, trunkH, 8), barkMat);
  trunk.position.y = trunkH / 2; trunk.castShadow = true;
  g.add(trunk);
  const tiers = 3 + ((rnd() * 2) | 0);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const w = 1.4 * (1 - t * .5) * (1 + (rnd() - .5) * .22);
    const hh = H * .62 / tiers;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(w, hh * 1.6, 12), folMat);
    const p = cone.geometry.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k), rim = Math.abs(y) > hh * .5;
      p.setXYZ(k, p.getX(k) * (1 + (rnd() - .5) * .34 + (rim ? (rnd() - .5) * .22 : 0)),
               y + (rim ? (rnd() - .5) * hh * .07 : 0),
               p.getZ(k) * (1 + (rnd() - .5) * .34 + (rim ? (rnd() - .5) * .22 : 0)));
    }
    cone.geometry.computeVertexNormals();
    cone.position.y = trunkH + (i + .42) * hh * 1.15;
    cone.castShadow = true;
    g.add(cone);
  }
  /* faint amber node dots */
  const nodeMat = new THREE.MeshBasicMaterial({
    map: tx(texDot('rgba(255,190,140,.8)', 'rgba(255,120,60,.35)')),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
  });
  const N = PERF.low ? 2 : 3;
  for (let i = 0; i < N; i++) {
    const node = new THREE.Mesh(new THREE.PlaneGeometry(.32, .32), nodeMat);
    node.position.set((rnd() - .5) * 1.1, H * (.55 + rnd() * .42), (rnd() - .5) * 1.1);
    node.userData.billboard = true;
    node.userData.ph = rnd() * TAU;
    node.userData.bright = .2 + rnd() * .3;
    g.add(node);
    WORLD.pineNodes = WORLD.pineNodes || [];
    WORLD.pineNodes.push(node);
  }
  g.position.set(x, 0, z); g.scale.setScalar(scale || 1);
  g.rotation.y = rnd() * TAU;
  scene.add(g);
  return g;
}

function buildRocks() {
  const stone = sanctMat().stone;
  const rnd = mulberry32(404), n = noise2D(88);
  const spots = [[-6.2, -5.4, .95], [-7.4, -2.1, .7], [6.6, -7.2, .8], [8.0, -4.0, 1.05],
    [-9.0, -8.4, 1.15], [9.6, -9.2, .9], [3.4, -7.8, .55], [-3.2, -8.6, .6],
    [-12.6, -16.0, 1.3], [11.8, -19.0, 1.1], [14.6, -10.0, .85], [-14.4, -11.5, .9]];
  spots.forEach((s, i) => {
    const geo = new THREE.IcosahedronGeometry(s[2], 2);
    const p = geo.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const vx = p.getX(v), vy = p.getY(v), vz = p.getZ(v);
      const d = 1 + .42 * fbm(n, vx * 1.5 + i * 7, vz * 1.5 + vy, 3, 2.2, .5);
      p.setXYZ(v, vx * d, vy * d * .62, vz * d);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, stone);
    m.position.set(s[0], s[2] * .30, s[1]);
    m.rotation.set(rnd() * .5, rnd() * TAU, rnd() * .4);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  });
}

/* --------------------------------------- 3-D foreground cut-outs
   Procedural grass/rock/bough planes standing just off the lens at the
   start of the walk — parallax layers that dissolve as the camera passes. */
import { makeGrass as grassCanvas, makeSlab as slabCanvas, makeBough as boughCanvas } from './foreground.js';

function cutoutMaterial(canvasEl, sway) {
  const mat = new THREE.MeshBasicMaterial({
    map: tx(canvasEl, { aniso: 16 }), transparent: true, depthWrite: true,
    alphaTest: .012, side: THREE.DoubleSide, fog: true, color: 0xffffff
  });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uT = WORLD.uT;
    sh.uniforms.uSway = { value: sway || .06 };
    sh.vertexShader = 'uniform float uT;\nuniform float uSway;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n' +
      'float h = uv.y;\n' +
      'transformed.x += sin(uT*0.85 + position.x*0.30)*uSway*h*h;\n' +
      'transformed.y += cos(uT*0.62 + position.x*0.5)*uSway*0.35*h*h;\n');
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>',
      'float feX = smoothstep(0.0, 0.11, vUv.x) * (1.0 - smoothstep(0.89, 1.0, vUv.x));\n' +
      'float feY = smoothstep(0.0, 0.07, vUv.y);\n' +
      'diffuseColor.a *= feX * feY;\n' +
      '#include <alphatest_fragment>');
  };
  return mat;
}

function buildForeground() {
  const layers = [
    ['grassFar', grassCanvas(101, { crest: .30, peak: .46, wide: .42, blades: 4200, len: 34, warm: .70 }),
      -3.4, 2.85, -0.4, 24, 12, .040],
    ['rockLeft', slabCanvas(404, { blobs: [[.24, .78, .48, .38], [.58, .94, .46, .30], [.84, 1.06, .42, .28]] }),
      -7.2, 2.55, 1.8, 17, 11.3, .010],
    ['grassMid', grassCanvas(202, { crest: .60, peak: .55, wide: .40, blades: 4800, len: 40, warm: .95 }),
      3.9, 2.86, 3.6, 15, 7.5, .062],
    ['grassNear', grassCanvas(303, { crest: .42, peak: .62, wide: .48, blades: 5200, len: 50, warm: .85 }),
      -1.9, 2.92, 5.6, 12, 6, .092],
    ['bough', boughCanvas(505), 4.6, 2.95, 6.4, 13, 8.7, .045],
    ['rockNear', slabCanvas(606, { blobs: [[.18, .86, .54, .44], [.54, 1.02, .50, .36], [.86, .92, .40, .32]] }),
      -6.6, 1.70, 6.0, 9, 6, .008]
  ];
  WORLD.fg = [];
  layers.forEach(L => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L[5], L[6], 12, 12), cutoutMaterial(L[1], L[7]));
    m.position.set(L[2], L[3], L[4]);
    m.renderOrder = 20 + WORLD.fg.length;
    m.name = L[0];
    m.frustumCulled = false;
    scene.add(m);
    WORLD.fg.push(m);
  });
}

/* --------------------------------------------------------- the wordmark */
const WORD = { glyphs: [], group: null, ink: null, reveal: 0, rise: 0 };
const WORD_Z = 3.0;

function buildWordmark() {
  const SZ = 320, TRACK = .34, PAD = 30;
  const m = cvs(4, 4).getContext('2d');
  m.font = '600 ' + SZ + 'px "Archivo Variable", sans-serif';
  m.textBaseline = 'alphabetic'; m.textAlign = 'left';
  const word = 'RISHI', gl = [];
  let pen = 0, ascMax = 0, descMax = 0, xMin = 1e9, xMax = -1e9;
  for (const ch of word) {
    const t = m.measureText(ch);
    const g = { ch, adv: t.width, asc: t.actualBoundingBoxAscent, desc: t.actualBoundingBoxDescent,
      l: t.actualBoundingBoxLeft, r: t.actualBoundingBoxRight, pen };
    gl.push(g);
    ascMax = Math.max(ascMax, g.asc); descMax = Math.max(descMax, g.desc);
    xMin = Math.min(xMin, pen - g.l); xMax = Math.max(xMax, pen + g.r);
    pen += t.width + TRACK * SZ;
  }
  const group = new THREE.Group();
  WORD.glyphs = [];
  gl.forEach(g => {
    const cw = Math.ceil(g.l + g.r) + PAD * 2, chh = Math.ceil(g.asc + g.desc) + PAD * 2;
    const c = cvs(cw, chh), x = c.getContext('2d');
    x.font = '600 ' + SZ + 'px "Archivo Variable", sans-serif';
    x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    const gy0 = PAD + g.asc - ascMax, gy1 = PAD + g.asc + descMax * .4;
    const grad = x.createLinearGradient(0, gy0, 0, gy1);
    grad.addColorStop(0, 'rgb(226,236,229)');
    grad.addColorStop(.52, 'rgb(198,214,203)');
    grad.addColorStop(1, 'rgb(150,170,157)');
    x.fillStyle = grad;
    x.fillText(g.ch, PAD + g.l, PAD + g.asc);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh),
      new THREE.MeshBasicMaterial({ map: tx(c, { aniso: 16 }), transparent: true,
        depthWrite: false, side: THREE.DoubleSide, fog: true, opacity: 1 }));
    mesh.position.set(g.pen + (g.r - g.l) / 2, (g.asc - g.desc) / 2, 0);
    mesh.renderOrder = 12;
    mesh.frustumCulled = false;
    mesh.userData.baseY = mesh.position.y;
    group.add(mesh);
    WORD.glyphs.push(mesh);
  });
  group.position.z = WORD_Z;
  scene.add(group);
  WORD.group = group;
  WORD.ink = { xMin, xMax, cx: (xMin + xMax) / 2, w: xMax - xMin, asc: ascMax };
}

function layoutWord(camTargetFn) {
  if (!WORD.group) return;
  const c = camTargetFn();
  const hp = new THREE.Vector3(c.p[0], c.p[1], c.p[2]);
  const ht = new THREE.Vector3(c.t[0], c.t[1], c.t[2]);
  const tmp = new THREE.PerspectiveCamera(c.fov, vpW() / vpH(), .35, 220);
  tmp.aspect = vpW() / vpH();
  tmp.position.copy(hp);
  tmp.lookAt(ht);
  tmp.updateProjectionMatrix(); tmp.updateMatrixWorld(true);
  const hit = (nx, ny) => {
    const v = new THREE.Vector3(nx, ny, .5).unproject(tmp).sub(tmp.position).normalize();
    return tmp.position.clone().addScaledVector(v, (WORD_Z - tmp.position.z) / v.z);
  };
  const L = hit(-1, 0), R = hit(1, 0);
  const narrow = vpW() / vpH() < 1.05;
  const fill = narrow ? .94 : 1.00;
  const s = (R.x - L.x) * fill / WORD.ink.w;
  const base = hit(0, narrow ? -.14 : -.55);
  WORD.group.scale.setScalar(s);
  WORD.group.position.set(-WORD.ink.cx * s, base.y, WORD_Z);
  WORD.rise = WORD.ink.asc * s * 1.25;
}

/* ------------------------------------------------------- floating labels */
function buildTechFloats() {
  const group = new THREE.Group();
  const mats = {};
  const labelMat = (text) => {
    if (mats[text]) return mats[text];
    const SZ = 42, PAD = 12;
    const m = cvs(4, 4).getContext('2d');
    m.font = '500 ' + SZ + 'px "JetBrains Mono Variable", monospace';
    const t = m.measureText(text);
    const cw = Math.ceil(t.width) + PAD * 2, chh = Math.ceil(t.actualBoundingBoxAscent + t.actualBoundingBoxDescent) + PAD * 2;
    const c = cvs(cw, chh), x = c.getContext('2d');
    x.font = '500 ' + SZ + 'px "JetBrains Mono Variable", monospace';
    x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    x.fillStyle = 'rgba(214,228,224,.85)';
    x.fillText(text, PAD, PAD + t.actualBoundingBoxAscent);
    const mat = new THREE.MeshBasicMaterial({ map: tx(c, { aniso: 16 }), transparent: true,
      depthWrite: false, side: THREE.DoubleSide, fog: true, opacity: 0 });
    mats[text] = mat;
    return mat;
  };
  const planes = [];
  TECH_FLOATS.forEach(f => {
    const mat = labelMat(f.text);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.scale.set(.5, .22, 1);
    mesh.position.set(f.x, f.y, f.z);
    mesh.userData.baseY = f.y;
    mesh.userData.ph = (f.x * 7 + f.z * 13) % TAU;
    mesh.userData.billboard = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = 14;
    group.add(mesh);
    planes.push(mesh);
  });
  scene.add(group);
  WORLD.techFloats = planes;
}

/* --------------------------------------------------------- atmosphere */
function buildAtmosphere() {
  const rnd = mulberry32(66);
  const low = PERF.low;

  /* layered mist — ground-hugging sheets drifting between camera and stone */
  const mistTex = tx(texGlow('rgba(148,180,198,.5)', 'rgba(96,136,156,.16)'));
  WORLD.haze = [];
  const M = low ? 4 : 8;
  for (let i = 0; i < M; i++) {
    const s = 16 + rnd() * 24;
    const h = new THREE.Mesh(new THREE.PlaneGeometry(s, s * .4),
      new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, opacity: .045 + rnd() * .06 }));
    h.position.set((rnd() - .5) * 60, .7 + rnd() * 3.6, -12 + rnd() * 34);
    h.renderOrder = 4;
    h.userData = { sp: .05 + rnd() * .1, ph: rnd() * TAU, x0: h.position.x };
    scene.add(h); WORLD.haze.push(h);
  }
  /* a brighter fog bank pooling at the entrance */
  const bankTex = tx(texGlow('rgba(192,216,226,.55)', 'rgba(120,160,178,.2)'));
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Mesh(new THREE.PlaneGeometry(30 + rnd() * 18, 9 + rnd() * 4),
      new THREE.MeshBasicMaterial({ map: bankTex, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, opacity: .05 + rnd() * .05 }));
    h.position.set((rnd() - .5) * 20, 1.2 + rnd() * 1.8, MONO_Z + 8 + rnd() * 6);
    h.renderOrder = 4;
    h.userData = { sp: .04 + rnd() * .06, ph: rnd() * TAU, x0: h.position.x };
    scene.add(h); WORLD.haze.push(h);
  }

  /* the volumetric beam — the warm vertical light of the heart */
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.55, 2.5, 19, 20, 1, true),
    new THREE.ShaderMaterial({
      uniforms: { uT: WORLD.uT },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
      vertexShader:
        'uniform float uT; varying float vA; varying vec2 vUv;\n' +
        'void main(){ vUv = uv; vA = uv.y;\n' +
        ' vec3 p = position;\n' +
        ' p.x += sin(uT*1.4 + position.y*1.3)*0.07;\n' +
        ' p.z += cos(uT*1.1 + position.y*1.7)*0.06;\n' +
        ' gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }',
      fragmentShader:
        'uniform float uT; varying float vA; varying vec2 vUv;\n' +
        'void main(){ float band = 0.5 + 0.5*sin(uT*2.3 + vA*42.0 + vUv.x*9.0);\n' +
        ' float a = (1.0-vA) * smoothstep(0.06,0.5,vUv.x) * smoothstep(0.94,0.5,vUv.x) * (0.5 + 0.5*band);\n' +
        ' gl_FragColor = vec4(vec3(1.0,0.52,0.20)*0.36, a*0.15); }'
    }));
  beam.position.set(0, PODIUM + 12.8, MONO_Z + 5.4);
  beam.renderOrder = 3;
  scene.add(beam); WORLD.beam = beam;

  /* embers — soft dust motes drifting in the warm air */
  const N = low ? 130 : 260;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rnd() - .5) * 34;
    pos[i * 3 + 1] = rnd() * 12;
    pos[i * 3 + 2] = -26 + rnd() * 40;
    seed[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const emb = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uT: WORLD.uT, uTex: { value: tx(texDot('rgba(255,196,150,1)', 'rgba(255,140,80,.3)')) },
      uSize: { value: vpH() * .5 } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader:
      'attribute float aSeed; uniform float uT; uniform float uSize; varying float vA;\n' +
      'void main(){ vec3 p=position;\n' +
      ' p.y = mod(p.y + uT*(0.12+aSeed*0.22), 12.5);\n' +
      ' p.x += sin(uT*0.32 + aSeed*22.0)*0.7;\n' +
      ' p.z += cos(uT*0.26 + aSeed*17.0)*0.6;\n' +
      ' vec4 mv = modelViewMatrix * vec4(p,1.0);\n' +
      ' vA = (0.2+aSeed*0.8) * smoothstep(12.5,8.0,p.y) * smoothstep(0.0,1.6,p.y);\n' +
      ' gl_PointSize = uSize*(0.008+aSeed*0.016)/max(-mv.z,0.6);\n' +
      ' gl_Position = projectionMatrix * mv; }',
    fragmentShader:
      'uniform sampler2D uTex; varying float vA;\n' +
      'void main(){ vec4 t=texture2D(uTex, gl_PointCoord);\n' +
      ' gl_FragColor = vec4(t.rgb*vec3(1.5,0.9,0.55), t.a*vA*0.55); }'
  }));
  emb.frustumCulled = false; emb.renderOrder = 5;
  scene.add(emb); WORLD.embers = emb;

  /* ripples on the standing water */
  const ringC = cvs(256, 256), rx = ringC.getContext('2d');
  const rg = rx.createRadialGradient(128, 128, 84, 128, 128, 128);
  rg.addColorStop(0, 'rgba(255,255,255,0)'); rg.addColorStop(.62, 'rgba(255,255,255,.55)');
  rg.addColorStop(.86, 'rgba(255,255,255,.22)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  rx.fillStyle = rg; rx.fillRect(0, 0, 256, 256);
  const ringTex = tx(ringC);
  WORLD.ripples = [];
  for (let i = 0; i < (low ? 6 : 12); i++) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: true, opacity: 0 }));
    r.rotation.x = -Math.PI / 2; r.renderOrder = 7;
    r.userData = { t: rnd() * 4, x: (rnd() - .5) * 22, z: -8 + rnd() * 22, sp: .5 + rnd() * .5 };
    scene.add(r); WORLD.ripples.push(r);
  }
}

/* ----------------------------------------- the falling data shards */
const SHARD_AHEAD = 11, SHARD_SPREAD = 12, SHARD_R = 30;
function buildShardFall() {
  const N = PERF.low ? 100 : 220;
  const mat = new THREE.MeshStandardMaterial({
    map: tx(texShard()), alphaTest: .42, side: THREE.DoubleSide,
    color: 0x40080a, roughness: .84, metalness: 0,
    emissive: 0x780200, emissiveIntensity: .72
  });
  const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(.40, .40), mat, N);
  inst.frustumCulled = false; inst.renderOrder = 5;
  inst.castShadow = inst.receiveShadow = false;
  const rnd = mulberry32(404), list = [];
  for (let i = 0; i < N; i++) list.push({
    x: (rnd() - .5) * 2 * SHARD_R, z: (rnd() - .5) * 2 * SHARD_R, y: rnd() * 26,
    fall: .5 + rnd() * .9,
    sway: .45 + rnd() * 1.5, swayPh: rnd() * TAU, swayAmp: .30 + rnd() * .95,
    spin: (rnd() - .5) * 2.6, roll: rnd() * TAU, rollSp: .5 + rnd() * 2.0,
    tilt: rnd() * TAU, s: .55 + rnd() * .9
  });
  scene.add(inst);
  WORLD.shards = { mesh: inst, list };
}
const S_M = new THREE.Matrix4(), S_Q = new THREE.Quaternion();
const S_E = new THREE.Euler(), S_P = new THREE.Vector3(), S_S = new THREE.Vector3();
const S_F = new THREE.Vector3();
export function updateShards(dt, clock, cam) {
  const SV = WORLD.shards; if (!SV) return;
  const cy = cam.position.y, L = SV.list;
  cam.getWorldDirection(S_F);
  S_F.y = 0;
  if (S_F.lengthSq() < 1e-6) S_F.set(0, 0, -1); else S_F.normalize();
  const fx = cam.position.x + S_F.x * SHARD_AHEAD;
  const fz = cam.position.z + S_F.z * SHARD_AHEAD;
  const seed = !SV.seeded; SV.seeded = true;
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    l.y -= l.fall * dt;
    l.roll += l.rollSp * dt;
    l.tilt += l.spin * dt;
    if (seed || l.y < cy - 10) {
      l.y = seed ? cy - 10 + Math.random() * 26 : cy + 16;
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * SHARD_SPREAD;
      l.x = fx + Math.cos(a) * r;
      l.z = fz + Math.sin(a) * r;
    }
    const cx = cam.position.x, cz = cam.position.z;
    if (l.x - cx > SHARD_R) l.x -= 2 * SHARD_R; else if (l.x - cx < -SHARD_R) l.x += 2 * SHARD_R;
    if (l.z - cz > SHARD_R) l.z -= 2 * SHARD_R; else if (l.z - cz < -SHARD_R) l.z += 2 * SHARD_R;
    const sw = Math.sin(clock * l.sway + l.swayPh);
    S_P.set(l.x + sw * l.swayAmp, l.y,
            l.z + Math.cos(clock * l.sway * .7 + l.swayPh) * l.swayAmp * .6);
    S_E.set(l.roll, l.tilt, sw * .55);
    S_Q.setFromEuler(S_E);
    S_S.setScalar(l.s);
    S_M.compose(S_P, S_Q, S_S);
    SV.mesh.setMatrixAt(i, S_M);
  }
  SV.mesh.instanceMatrix.needsUpdate = true;
}

/* ---------------------------------------------------- the cursor wisps */
const WISP_D = 3.4;
const WISP = { list: [], i: 0, acc: 0, ex: 0, ey: 0, lx: 0, ly: 0, idle: 0, seen: false, mesh: null };
export function buildWisps(coarse) {
  if (coarse) return;
  const N = PERF.low ? 80 : 170;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(N), 1));
  g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(N), 1));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tx(texWisp()) }, uPx: { value: vpH() } },
    transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, fog: false,
    vertexShader:
      'attribute float aA; attribute float aS;\n' +
      'uniform float uPx; varying float vA;\n' +
      'void main(){ vA = aA;\n' +
      ' vec4 mv = modelViewMatrix * vec4(position,1.0);\n' +
      ' gl_PointSize = uPx * aS / max(-mv.z, 0.4);\n' +
      ' gl_Position = projectionMatrix * mv; }',
    fragmentShader:
      'uniform sampler2D uTex; varying float vA;\n' +
      'void main(){ if (vA <= 0.0) discard;\n' +
      ' vec4 t = texture2D(uTex, gl_PointCoord);\n' +
      ' gl_FragColor = vec4(t.rgb, t.a * vA); }'
  }));
  pts.frustumCulled = false; pts.renderOrder = 9;
  pts.layers.set(1);
  camera.add(pts);
  WISP.mesh = pts;
  for (let i = 0; i < N; i++) WISP.list.push({ life: 0, max: 1, vx: 0, vy: 0, sz: 0, ph: 0 });
}
function wispPoint(nx, ny) {
  const hh = Math.tan(camera.fov * Math.PI / 360) * WISP_D;
  return [nx * hh * camera.aspect, ny * hh];
}
export function updateWisps(dt, clock, rig) {
  if (!WISP.mesh) return;
  const g = WISP.mesh.geometry;
  const P = g.attributes.position.array, A = g.attributes.aA.array, S = g.attributes.aS.array;
  const L = WISP.list, N = L.length;
  const pt = wispPoint(rig.tmx, rig.tmy);
  if (!WISP.seen) { WISP.ex = WISP.lx = pt[0]; WISP.ey = WISP.ly = pt[1]; WISP.seen = true; }
  WISP.ex = damp(WISP.ex, pt[0], 16, dt);
  WISP.ey = damp(WISP.ey, pt[1], 16, dt);
  const dx = WISP.ex - WISP.lx, dy = WISP.ey - WISP.ly;
  const moved = Math.hypot(dx, dy);
  const ang = moved > 1e-5 ? Math.atan2(dy, dx) : 0;
  const spawn = (x, y, a, weak) => {
    const i = WISP.i; WISP.i = (i + 1) % N;
    const w = L[i], k = i * 3;
    P[k] = x + (Math.random() + Math.random() - 1) * .30;
    P[k + 1] = y + (Math.random() + Math.random() - 1) * .30;
    P[k + 2] = -WISP_D + (Math.random() - .5) * .9;
    w.life = 0; w.max = (weak ? 2.1 : 1.45) + Math.random() * 1.3;
    w.vx = -Math.cos(a) * .09 + (Math.random() - .5) * .38;
    w.vy = -Math.sin(a) * .09 + (Math.random() - .5) * .32 + .02;
    w.sz = (weak ? .018 : .024) + Math.random() * .026;
    w.ph = Math.random() * TAU;
  };
  WISP.acc += moved;
  const STEP = .030;
  let guard = 0;
  while (WISP.acc >= STEP && guard++ < 14) {
    WISP.acc -= STEP;
    const t = moved > 1e-6 ? Math.min(1, guard * STEP / moved) : 0;
    spawn(WISP.lx + dx * t, WISP.ly + dy * t, ang, false);
  }
  WISP.idle += dt;
  if (WISP.idle > .42) { WISP.idle = 0; spawn(WISP.ex, WISP.ey, Math.random() * TAU, true); }
  WISP.lx = WISP.ex; WISP.ly = WISP.ey;
  for (let i = 0; i < N; i++) {
    const w = L[i], k = i * 3;
    if (w.life >= w.max) { A[i] = 0; continue; }
    w.life += dt;
    const u = w.life / w.max;
    P[k] += (w.vx + Math.sin(clock * 1.3 + w.ph) * .17) * dt;
    P[k + 1] += (w.vy + Math.cos(clock * 1.1 + w.ph * 1.7) * .14) * dt;
    w.vx *= 1 - .5 * dt; w.vy = w.vy * (1 - .5 * dt) + .022 * dt;
    A[i] = smooth(0, .12, u) * (1 - smooth(.22, 1, u)) * .9;
    S[i] = w.sz * (1 + u * .55);
  }
  g.attributes.position.needsUpdate = true;
  g.attributes.aA.needsUpdate = true;
  g.attributes.aS.needsUpdate = true;
}

/* --------------------------------------------------------- lights */
function buildLights() {
  scene.add(new THREE.HemisphereLight(0x6d8ea6, 0x07090c, .4));

  /* moonlight — the key, cool, cast from the moon */
  const key = new THREE.DirectionalLight(0xa7c3e4, 1.55);
  key.position.set(-24, 46, -80);
  key.target.position.set(0, 8, -28);
  scene.add(key.target);
  if (PERF.shadow) {
    key.castShadow = true;
    const S = PERF.low ? 1024 : 2048;
    key.shadow.mapSize.set(S, S);
    const c = key.shadow.camera;
    c.left = -36; c.right = 36; c.top = 42; c.bottom = -16; c.near = 10; c.far = 130;
    key.shadow.bias = -0.0009; key.shadow.normalBias = .045; key.shadow.radius = 3;
  }
  scene.add(key); WORLD.key = key;

  /* cool fill from the camera side — shadows never crush to black */
  const fill = new THREE.DirectionalLight(0x7fa3c4, .34);
  fill.position.set(14, 10, 26);
  fill.target.position.set(0, 4, -10);
  scene.add(fill.target); scene.add(fill);

  /* the core's light — warm rim down the right slope of everything */
  const coreKey = new THREE.DirectionalLight(0xff7a3d, .55);
  coreKey.position.set(26, 30, -60);
  coreKey.target.position.set(0, 8, -40);
  scene.add(coreKey.target);
  scene.add(coreKey);

  /* the heart of the sanctuary */
  const heartL = new THREE.PointLight(0xff8a26, 3.2, 26, 2);
  heartL.position.set(0, PODIUM + 1.5, MONO_Z + 8.6);
  scene.add(heartL); WORLD.heartLight = heartL;

  /* the core throws a trace of amber into the scene */
  const coreL = new THREE.PointLight(0xff6a2e, 3.4, 52, 2);
  coreL.position.set(CORE.x * .7, CORE.y * .62, CORE.z + 14);
  scene.add(coreL); WORLD.coreLight = coreL;

  /* the flight is the spine — a lamp of its own keeps it climbable */
  const stairL = new THREE.PointLight(0xffa049, 3.6, 16, 2);
  stairL.position.set(0, 4.4, MONO_Z + 10.2);
  scene.add(stairL);

  /* stone lanterns along the path */
  WORLD.pylonLights = [];
  [[-4.4, -7.0, 1.02], [4.6, -9.4, .98], [-6.6, -14.6, .94], [6.8, -17.6, .9],
   [-5.6, -21.6, .9], [5.8, -24.6, .86]].forEach(p => buildPylon(p[0], p[1], p[2]));
}

/* --------------------------------------------------------- assemble
   The world is assembled in steps so the preloader can report honest
   progress; main.js calls these one per job. */
export function setAspectFix(fn) { aspectFixStatic = fn; }
export function prepareWorld() { WORLD.uT = { value: 0 }; }
export function buildPines() {
  /* near and mid trees — individual, shadow-casting */
  buildDataPine(71, 14.5, -13.5, 1.05);
  buildDataPine(72, -14.2, -11.8, .95);
  buildDataPine(73, 15.8, -19.0, .85);
  buildDataPine(74, -16.0, -17.5, 1.0);
  buildDataPine(75, 12.6, -26.0, 1.0);
  buildDataPine(76, -14.8, -24.0, 1.0);
  buildDataPine(77, 17.2, -31.0, .8);
  buildDataPine(78, -15.8, -32.0, .8);
  buildDataPine(79, 19.2, -7.5, .78);
  buildDataPine(80, -19.0, -6.8, .72);

  /* the distant woods — one instanced draw call, two archetypes */
  const N = PERF.low ? 70 : 170;
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0b1210, roughness: 1, metalness: 0, envMapIntensity: .25
  });
  const inst = new THREE.InstancedMesh(pineArchetype(7, 3.2), mat, N);
  const rnd = mulberry32(777);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const v = new THREE.Vector3(), s = new THREE.Vector3();
  let placed = 0, guard = 0;
  while (placed < N && guard++ < N * 6) {
    const x = (rnd() - .5) * 190;
    const z = -26 - rnd() * 78;
    if (Math.abs(x) < 16 && z > -46 && z < -12) continue;   /* sanctuary site */
    if (Math.abs(x) < 6 && z > -20 && z < 10) continue;     /* path corridor */
    if (Math.hypot(x, z + 22) < 17) continue;               /* clear the plinth apron */
    const sc = .75 + rnd() * 2.1;
    e.set(0, rnd() * TAU, 0); q.setFromEuler(e);
    v.set(x, 0, z); s.setScalar(sc);
    m4.compose(v, q, s);
    inst.setMatrixAt(placed, m4);
    placed++;
  }
  inst.count = placed;
  scene.add(inst); WORLD.forest = inst;
}
export function buildWorld(opts) {
  if (opts) aspectFixStatic = opts.aspectFix;
  WORLD.uT = WORLD.uT || { value: 0 };
  buildLights(); buildShell(); buildMonolith(); buildCore(); placeCore();
  buildPines(); buildRocks(); buildForeground(); buildWordmark();
  buildTechFloats(); buildAtmosphere(); buildShardFall();
  return { WORLD, WORD, CORE };
}

export function setupFinalLayers() {
  WORLD.fg.forEach(m => m.layers.set(1));
  WORD.glyphs.forEach(m => m.layers.set(2));
  if (WORLD.shards) WORLD.shards.mesh.layers.set(1);
  WORLD.ripples.forEach(r => r.layers.set(1));
  if (WORLD.techFloats) WORLD.techFloats.forEach(m => m.layers.set(2));
  if (WORLD.pineNodes) WORLD.pineNodes.forEach(m => m.layers.set(1));
}

export {
  WORD, CORE, PODIUM, MONO_Z, layoutWord,
  buildShell, buildMonolith, buildCore, placeCore, buildRocks,
  buildForeground, buildWordmark, buildTechFloats, buildAtmosphere,
  buildShardFall, buildLights
};
