/* main.js — the machine. Boots the world through a job queue, wires every
   interaction (preloader, nav, rail, reveals, foreground stages, card
   viewports, cursor, hero exit), and runs the frame loop that turns scroll
   progress into a moving camera. */

import '@fontsource-variable/archivo';
import '@fontsource-variable/jetbrains-mono';
import 'lenis/dist/lenis.css';
import './styles.css';

import * as THREE from 'three';
import Lenis from 'lenis';

import { clamp, sat, smooth, easeOut, damp, mulberry32, cvs } from './core.js';
import { detectProfile, effectiveDpr, governorStep, GOV } from './quality.js';
import {
  initGL, setupFinalLayers, layoutWord, buildShell, buildMonolith, buildCore,
  placeCore, buildRocks, buildForeground, buildWordmark, buildTechFloats,
  buildAtmosphere, buildShardFall, buildLights, buildPines, setAspectFix,
  prepareWorld, renderer, scene, camera, vpW, vpH, WORLD, WORD, CORE
} from './world.js';
import { buildRig, stepRig, CAM, RIG, aspectFix } from './camera.js';
import { initPost, resizePost, renderPost, POST } from './post.js';
import { updateShards, updateWisps, buildWisps } from './world.js';
import { PROJECTS, EXPERIMENTS, TOOLS, LINKS } from './projects.js';
import { makeGrass, makeSlab, makeBough, makeRuins, makeHill, fgImage } from './foreground.js';

const PROFILE = detectProfile();
const REDUCE = PROFILE.reduce;
const COARSE = PROFILE.coarse;
const LOW = PROFILE.low;
const WANT_POST = PROFILE.post;
const WANT_SHADOW = PROFILE.shadow;

const $ = s => document.querySelector(s);
const $$ = s => [].slice.call(document.querySelectorAll(s));

/* --------------------------------------------------------- helpers */
function progressFor(y) {
  const anchors = measure();
  if (y <= anchors[0]) return 0;
  for (let i = 0; i < anchors.length - 1; i++)
    if (y <= anchors[i + 1]) return i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
  return anchors.length - 1;
}
const SECS = $$('[data-cam]');
let anchorsCache = null, maxScroll = 1, activeSec = 0;
function measure() {
  if (anchorsCache) return anchorsCache;
  maxScroll = Math.max(1, document.documentElement.scrollHeight - vpH());
  const anchors = SECS.map((el, i) => {
    if (i === 0) return 0;
    if (i === SECS.length - 1) return maxScroll;
    return clamp(el.offsetTop + el.offsetHeight * .5 - vpH() * .5, 0, maxScroll);
  });
  for (let i = 1; i < anchors.length; i++) anchors[i] = Math.max(anchors[i], anchors[i - 1] + 1);
  anchorsCache = anchors;
  return anchorsCache;
}

/* --------------------------------------------------------- content */
function injectContent() {
  /* project cards */
  const cards = $('#cards');
  PROJECTS.forEach((p, i) => {
    const card = document.createElement('article');
    card.className = 'card';
    card.dataset.rv = 'up';
    card.dataset.view = String(p.view);
    card.dataset.cursor = '';
    card.setAttribute('aria-label', p.title + ' — ' + p.tagline);
    const fr = document.createElement('div');
    fr.className = 'card-fr';
    fr.dataset.frame = '';
    const open = document.createElement('a');
    open.className = 'card-open';
    open.href = p.github;
    open.target = '_blank';
    open.rel = 'noopener';
    open.setAttribute('aria-label', 'Open ' + p.title + ' on GitHub');
    open.innerHTML = '<span class="card-ar"><svg viewBox="0 0 14 14" fill="none"><path d="M3 11 11 3M5 3h6v6" stroke="#dfe7e0" stroke-width="1.3"/></svg></span>';
    const lab = document.createElement('div');
    lab.className = 'card-lab';
    lab.innerHTML = '<b></b><span class="cat"></span>';
    lab.querySelector('b').textContent = p.title;
    lab.querySelector('.cat').textContent = p.category;
    fr.appendChild(open);
    fr.appendChild(lab);
    card.appendChild(fr);
    const ct = document.createElement('div');
    ct.className = 'card-ct';
    p.technologies.forEach(t => {
      const s = document.createElement('span');
      s.textContent = t;
      ct.appendChild(s);
    });
    card.appendChild(ct);
    const meta = document.createElement('div');
    meta.className = 'card-meta';
    meta.innerHTML = '<span></span><span>' + String(i + 1).padStart(2, '0') + ' / ' +
      String(PROJECTS.length).padStart(2, '0') + '</span>';
    meta.querySelector('span').textContent = p.tagline;
    card.appendChild(meta);
    const links = document.createElement('div');
    links.className = 'card-links';
    const gh = document.createElement('a');
    gh.href = p.github; gh.target = '_blank'; gh.rel = 'noopener'; gh.textContent = 'GitHub';
    gh.setAttribute('data-cursor', '');
    links.appendChild(gh);
    if (p.live) {
      const lv = document.createElement('a');
      lv.href = p.live; lv.target = '_blank'; lv.rel = 'noopener'; lv.textContent = 'Live';
      lv.setAttribute('data-cursor', '');
      links.appendChild(lv);
    }
    card.appendChild(links);
    cards.appendChild(card);
  });

  /* experiment rows */
  const lab = $('#lab');
  EXPERIMENTS.forEach((e, i) => {
    const row = document.createElement('div');
    row.className = 'lx';
    row.dataset.les = String(i);
    row.dataset.cursor = '';
    row.innerHTML = '<span class="k">' + String(i + 1).padStart(2, '0') + '</span>' +
      '<h3>' + e.title + '</h3>' +
      '<p>' + e.text + '</p>' +
      '<span class="t mono">' + e.tag + '</span><i class="bar"></i>';
    lab.appendChild(row);
  });

  /* stack tags, revealed progressively */
  const tags = $('#stack-tags');
  TOOLS.forEach((t, i) => {
    const s = document.createElement('span');
    s.textContent = t;
    tags.appendChild(s);
    setTimeout(() => s.classList.add('s-in'), 300 + i * 140);
  });

  /* sync contact links from the single source of truth */
  const syncLink = (sel, href) => { const el = $(sel); if (el && href) el.href = href; };
  syncLink('.door a[href*="github"]', LINKS.github);
  syncLink('.door a[href*="linkedin"]', LINKS.linkedin);
  syncLink('.door a[href*="mailto"]', LINKS.email);
  syncLink('.foot a[href*="github"]', LINKS.github);
  syncLink('.foot a[href*="linkedin"]', LINKS.linkedin);
  syncLink('.foot a[href*="mailto"]', LINKS.email);
}

/* --------------------------------------------------------- reveals */
function splitHeadingWords() {
  if (REDUCE) return;
  $$('h1.display, h2.display').forEach(heading => {
    const lines = heading.querySelectorAll('.mask-line');
    const targets = lines.length ? [].slice.call(lines) : [heading];
    targets.forEach(target => {
      if (target.dataset.wordReady === 'true') return;
      const phrase = target.textContent.replace(/\s+/g, ' ').trim();
      if (!phrase) return;
      target.dataset.wordReady = 'true';
      target.classList.add('word-reveal');
      target.setAttribute('aria-label', phrase);
      target.textContent = '';
      phrase.split(' ').forEach((word, i) => {
        if (i) target.appendChild(document.createTextNode(' '));
        const mask = document.createElement('span');
        const inner = document.createElement('span');
        mask.className = 'word-mask';
        mask.setAttribute('aria-hidden', 'true');
        inner.className = 'word';
        inner.textContent = word;
        inner.style.setProperty('--word-delay', (i * 72) + 'ms');
        mask.appendChild(inner);
        target.appendChild(mask);
      });
    });
  });
}

function wireReveals() {
  splitHeadingWords();
  const groups = new Map();
  const items = $$('[data-rv], .mask-line');
  items.forEach(el => {
    const key = el.parentElement;
    const arr = groups.get(key) || [];
    arr.push(el);
    groups.set(key, arr);
  });
  groups.forEach(arr => arr.forEach((el, i) => (el.dataset.rvd = i * 85)));
  const io = new IntersectionObserver(es => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const d = parseFloat(e.target.dataset.rvd || 0);
      setTimeout(() => e.target.classList.add('rv-in'), REDUCE ? 0 : d);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: .04 });
  items.forEach(el => { if (!el.closest('#hero')) io.observe(el); });
}

/* --------------------------------------------------------- fg stages */
const FG_ART = {
  developer: [['fg-slab', () => makeSlab(404)], ['fg-grass', () => makeGrass(101)]],
  work: [['fg-bough', () => makeBough(505)],
    ['fg-slab', () => makeSlab(606, { blobs: [[.3, .7, .4, .34], [.62, .88, .36, .28], [.5, 1.0, .42, .3]] })]],
  experiments: [['fg-ruins', () => makeRuins(707)], ['fg-grass', () => makeGrass(202, { crest: .6, peak: .55 })]],
  contact: [['fg-hill', () => makeHill(909)], ['fg-grass', () => makeGrass(303)]],
  foot: [['fg-grass', () => makeGrass(111, { crest: .64, peak: .5 })],
    ['fg-slab', () => makeSlab(222, { blobs: [[.35, .72, .42, .34], [.6, .94, .3, .26]] })]]
};

function wireForegroundStages() {
  $$('[data-fg]').forEach(stage => {
    const cfg = FG_ART[stage.dataset.fg];
    if (!cfg) return;
    const els = stage.querySelectorAll('.fg-el');
    cfg.forEach(([cls, make], i) => {
      const el = els[i];
      if (!el) return;
      el.classList.add(cls);
      el.appendChild(fgImage(make()));
    });
  });
  const pairs = $$('.sec .fg, .foot .fg').map(stage => ({
    section: stage.closest('.sec, .foot'), stage
  })).filter(pair => pair.section);
  if (!pairs.length) return;

  const sky = $('#fg-sky');
  const ratios = new Map(pairs.map(pair => [pair.section, 0]));
  const homes = new WeakMap(pairs.map(pair => [pair.stage, pair.section]));
  const timers = new WeakMap();
  let activeStage = null;

  const lift = stage => {
    if (!sky || stage.parentNode === sky) return;
    sky.appendChild(stage);
    void stage.offsetWidth;
  };
  const park = stage => {
    const home = homes.get(stage);
    if (home && stage.parentNode !== home) home.insertBefore(stage, home.firstChild);
  };
  const retire = stage => {
    if (!stage || stage === activeStage) return;
    const pending = timers.get(stage);
    if (pending) clearTimeout(pending);
    stage.classList.remove('fg-active');
    if (REDUCE) { park(stage); return; }
    stage.classList.add('fg-retiring');
    timers.set(stage, setTimeout(() => {
      stage.classList.remove('fg-retiring');
      timers.delete(stage);
      park(stage);
    }, 820));
  };
  const activate = stage => {
    if (!stage || stage === activeStage) return;
    const pending = timers.get(stage);
    if (pending) clearTimeout(pending);
    stage.classList.remove('fg-retiring');
    lift(stage);
    stage.classList.add('fg-active');
    const prior = activeStage;
    activeStage = stage;
    retire(prior);
  };

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => ratios.set(entry.target, entry.isIntersecting ? entry.intersectionRatio : 0));
    const next = pairs.reduce((best, pair) =>
      (ratios.get(pair.section) || 0) > (ratios.get(best.section) || 0) ? pair : best);
    const nextRatio = ratios.get(next.section) || 0;
    if (nextRatio > 0) activate(next.stage);
    else if (activeStage) {
      const prior = activeStage;
      activeStage = null;
      retire(prior);
    }
  }, { rootMargin: '-12% 0px -12% 0px', threshold: [0, .12, .32, .55] });
  pairs.forEach(pair => observer.observe(pair.section));
}

/* --------------------------------------------------------- hero exit */
function wireHeroExit() {
  const hero = $('#hero');
  if (!hero) return;
  const seq = [
    { el: $('.hero-cue'), at: .10, span: .30, shift: true },
    ...$$('.chip').map((el, i) => ({ el, at: .20 + i * .10, span: .30, shift: true })),
    { el: $('.chapters'), at: .60, span: .30 },
    { el: $('.hero-side'), at: .70, span: .30 }
  ].filter(o => o.el);
  let on = false;
  const apply = () => {
    const t = clamp(scrollY / Math.max(1, vpH() * .58), 0, 1);
    if (t <= 0) {
      if (!on) return;
      seq.forEach(o => {
        o.el.style.opacity = ''; o.el.style.transform = ''; o.el.style.filter = '';
        o.el.style.pointerEvents = ''; o.el.style.transition = '';
      });
      on = false;
      return;
    }
    on = true;
    seq.forEach(o => {
      o.el.style.transition = 'none';
      const a = 1 - smooth(o.at, o.at + o.span, t);
      o.el.style.opacity = a.toFixed(3);
      if (o.shift) o.el.style.transform = 'translate3d(0,' + ((1 - a) * 15).toFixed(1) + 'px,0)';
      if (o.blur) o.el.style.filter = a > .999 ? '' : 'blur(' + ((1 - a) * o.blur).toFixed(1) + 'px)';
      o.el.style.pointerEvents = a < .05 ? 'none' : '';
    });
  };
  addEventListener('scroll', apply, { passive: true });
  addEventListener('resize', apply, { passive: true });
  apply();
}

/* --------------------------------------------------------- nav */
function wireNav() {
  let last = 0;
  const rail = $('#rail');
  const names = ['Arrival', 'The Developer', 'The Work', 'Experiments', 'The Exit', 'Colophon'];
  SECS.forEach((s, i) => {
    const b = document.createElement('button');
    b.innerHTML = '<i></i>';
    b.title = names[i] || '';
    b.setAttribute('aria-label', names[i] || 'section');
    b.addEventListener('click', () => {
      if (window.__lenis && !REDUCE) window.__lenis.scrollTo(measure()[i], { duration: 1.6 });
      else scrollTo({ top: measure()[i], behavior: REDUCE ? 'auto' : 'smooth' });
    });
    rail.appendChild(b);
  });
  const dots = $$('#rail button');
  const links = $$('.nav-link');
  const burger = $('.nav-burger');
  const closeMenu = () => {
    nav.classList.remove('menu-open');
    burger.classList.remove('active');
    burger.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('nav-open');
  };
  const setMenu = open => {
    if (open) nav.classList.remove('hide');
    nav.classList.toggle('menu-open', open);
    burger.classList.toggle('active', open);
    burger.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('nav-open', open);
  };
  burger.addEventListener('click', () => {
    if (vpW() > 820) return;
    setMenu(!nav.classList.contains('menu-open'));
  });
  links.forEach(link => link.addEventListener('click', closeMenu));
  addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  addEventListener('resize', () => { if (vpW() > 820) closeMenu(); }, { passive: true });
  const linkSec = links.map(l => SECS.indexOf(document.querySelector(l.getAttribute('href'))));
  window.addEventListener('scroll', () => {
    const y = scrollY;
    nav.classList.toggle('stuck', y > 40);
    nav.classList.toggle('hide',
      !nav.classList.contains('menu-open') && y > last + 4 && y > vpH() * .8);
    last = y;
    const a = Math.round(progressFor(y));
    if (a !== activeSec) {
      activeSec = a;
      dots.forEach((d, i) => d.classList.toggle('on', i === a));
      links.forEach((l, i) => l.classList.toggle('on', linkSec[i] === a));
    }
  }, { passive: true });
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const t = document.querySelector(a.getAttribute('href'));
    if (!t) return;
    e.preventDefault();
    const dest = a.getAttribute('href') === '#top' ? 0 : t.offsetTop - 40;
    if (window.__lenis && !REDUCE) window.__lenis.scrollTo(dest, { duration: 1.6 });
    else scrollTo({ top: dest, behavior: REDUCE ? 'auto' : 'smooth' });
  }));
  /* chips are focusable — Enter should take you there */
  $$('.chip').forEach(chip => chip.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const i = +chip.dataset.chip;
    if (window.__lenis && !REDUCE) window.__lenis.scrollTo(measure()[i], { duration: 1.6 });
    else scrollTo({ top: measure()[i], behavior: REDUCE ? 'auto' : 'smooth' });
  }));
}

/* --------------------------------------------------------- focus + cursor */
function wireFocus() {
  const set = i => { RIG.focus = i; };
  $$('[data-chip]').forEach(el => {
    el.addEventListener('mouseenter', () => {
      set(+el.dataset.chip);
      $$('[data-chip]').forEach(o => o.classList.toggle('on', o === el));
    });
    el.addEventListener('mouseleave', () => { set(-1); el.classList.remove('on'); });
  });
  $$('[data-les]').forEach(el => {
    el.addEventListener('mouseenter', () => set(+el.dataset.les % 4));
    el.addEventListener('mouseleave', () => set(-1));
  });
}

function wireCursor() {
  const dot = $('#cursor');
  if (COARSE) { dot.style.display = 'none'; return; }
  let x = vpW() / 2, y = vpH() / 2, tx = x, ty = y;
  addEventListener('pointermove', e => {
    tx = e.clientX; ty = e.clientY;
    RIG.tmx = (e.clientX / vpW()) * 2 - 1;
    RIG.tmy = -((e.clientY / vpH()) * 2 - 1);
  }, { passive: true });
  $$('[data-cursor]').forEach(el => {
    el.addEventListener('mouseenter', () => dot.classList.add('act'));
    el.addEventListener('mouseleave', () => dot.classList.remove('act'));
  });
  (function tick() {
    x = damp(x, tx, 14, 1 / 60); y = damp(y, ty, 14, 1 / 60);
    dot.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    requestAnimationFrame(tick);
  })();
}

function makeGrain() {
  const S = 180, c = cvs(S, S), x = c.getContext('2d');
  const im = x.createImageData(S, S), d = im.data, r = mulberry32(9);
  for (let i = 0; i < S * S; i++) {
    const v = 110 + r() * 90;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  $('#grain').style.backgroundImage = 'url(' + c.toDataURL('image/png') + ')';
}

/* --------------------------------------------------------- the card viewports */
const CARD_VIEWS = [
  { p: [-3.4, 6.0, -19.0], t: [0.8, 10.5, -33], fov: 34 },   /* AETHER OS — the mind    */
  { p: [7.0, 2.6, -5.5], t: [5.2, 2.8, -12.0], fov: 38 },    /* CallBuddy — the pylon path */
  { p: [2.8, 2.2, 3.0], t: [-0.8, 1.2, -5.0], fov: 38 }      /* VN Media — the ascent     */
];
const CARDS = [];
function buildCards() {
  $$('[data-view]').forEach(el => {
    const d = CARD_VIEWS[+el.dataset.view];
    if (!d) return;
    const c = new THREE.PerspectiveCamera(d.fov, 4 / 5, .3, 200);
    c.position.set(d.p[0], d.p[1], d.p[2]);
    c.lookAt(d.t[0], d.t[1], d.t[2]);
    c.layers.set(0);
    c.userData = { home: c.position.clone(), look: new THREE.Vector3(d.t[0], d.t[1], d.t[2]), push: 0, want: 0 };
    CARDS.push({ cam: c, el: el.querySelector('[data-frame]') || el, rect: null });
    el.addEventListener('mouseenter', () => (c.userData.want = 1));
    el.addEventListener('mouseleave', () => (c.userData.want = 0));
  });
}

const _push = new THREE.Vector3();
function setRegion(rt, x, y, w, h) {
  if (rt) {
    const pr = renderer.getPixelRatio();
    rt.viewport.set(x * pr, y * pr, w * pr, h * pr);
    rt.scissor.set(x * pr, y * pr, w * pr, h * pr);
    rt.scissorTest = true;
    renderer.setRenderTarget(rt);
  } else {
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.setScissorTest(true);
  }
}
function clearRegion(rt) {
  if (rt) {
    rt.viewport.set(0, 0, rt.width, rt.height);
    rt.scissor.set(0, 0, rt.width, rt.height);
    rt.scissorTest = false;
    renderer.setRenderTarget(rt);
  } else {
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, vpW(), vpH());
    renderer.setScissor(0, 0, vpW(), vpH());
  }
}
function cardBuffer(C, w, h) {
  const pr = Math.min(renderer.getPixelRatio(), 2);
  const W = Math.max(8, Math.round(w * pr)), H = Math.max(8, Math.round(h * pr));
  if (C.rt && C.rt.width === W && C.rt.height === H) return C.rt;
  if (C.rt) C.rt.dispose();
  C.rt = new THREE.WebGLRenderTarget(W, H, {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false
  });
  C.dirty = true;
  return C.rt;
}
function aimCard(C, aspect) {
  const c = C.cam, u = c.userData;
  c.aspect = aspect;
  c.updateProjectionMatrix();
  _push.subVectors(u.look, u.home).normalize();
  c.position.copy(u.home).addScaledVector(_push, u.push * .55);
  c.lookAt(u.look);
}
function cardAlpha(el) {
  let a = 1;
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.display === 'none' || s.visibility === 'hidden') return 0;
    a *= +s.opacity;
    if (a < .001) return 0;
  }
  return a;
}
let FRAME = 0;
function renderCards(rt) {
  if (!CARDS.length) return;
  let drew = false;
  for (let i = 0; i < CARDS.length; i++) {
    const C = CARDS[i], r = C.el.getBoundingClientRect();
    if (r.bottom < -40 || r.top > vpH() + 40 || r.width < 4) continue;
    if (cardAlpha(C.el) < .995) continue;
    if (!WANT_POST) {
      setRegion(rt, r.left, vpH() - r.bottom, r.width, r.height);
      renderer.clear(true, true, false);
      aimCard(C, r.width / r.height);
      renderer.render(scene, C.cam);
      drew = true;
      continue;
    }
    const buf = cardBuffer(C, r.width, r.height);
    const u = C.cam.userData;
    if (C.dirty || Math.abs(u.push - u.want) > .002 || (FRAME + i * 7) % 24 === 0) {
      aimCard(C, r.width / r.height);
      renderer.setRenderTarget(buf);
      renderer.clear(true, true, false);
      renderer.render(scene, C.cam);
      C.dirty = false;
    }
    setRegion(rt, r.left, vpH() - r.bottom, r.width, r.height);
    POST.up.blending = THREE.NoBlending;
    POST.up.uniforms.uAmt.value = 1;
    POST.up.uniforms.tS.value = buf.texture;
    passQuad(POST.up, rt);
    drew = true;
  }
  if (drew) clearRegion(rt);
}
function passQuad(mat, target) {
  POST.quad.material = mat;
  renderer.setRenderTarget(target || null);
  renderer.render(POST.qScene, POST.cam);
}

/* --------------------------------------------------------- the machine */
let running = false, tPrev = 0, clock = 0, fadeIn = 0;
const INTRO = { t0: 0 };

function resize() {
  const w = vpW(), h = vpH();
  document.documentElement.style.setProperty('--vw', w + 'px');
  renderer.setPixelRatio(effectiveDpr());
  renderer.setSize(w, h, true);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (WANT_POST) resizePost();
  if (POST.scene) {
    const want = (!LOW && GOV.scale > .78) ? 2 : 0;
    if (POST.scene.samples !== want) { POST.scene.samples = want; POST.scene.dispose(); }
  }
  CARDS.forEach(C => { C.dirty = true; });
  if (WANT_SHADOW && WORLD.key) WORLD.key.shadow.needsUpdate = true;
  if (WORLD.embers) WORLD.embers.material.uniforms.uSize.value = h * renderer.getPixelRatio() * .5;
  layoutWord(() => CAM[0]);
  anchorsCache = null;
  measure();
}

function updateWorld(dt) {
  WORLD.uT.value = clock;

  /* focused chapters warm the heart and swell the core */
  RIG.focusAmt = damp(RIG.focusAmt, RIG.focus >= 0 ? 1 : 0, 5, dt);
  const pulse = Math.sin(clock * 1.9) * .5 + .5;
  const f = RIG.focusAmt;
  if (WORLD.hallHalo) WORLD.hallHalo.material.opacity = .30 + f * .14 + Math.sin(clock * .6) * .035;
  if (WORLD.heartLight) WORLD.heartLight.intensity = 3.2 * (1 + f * .30) * (1 + Math.sin(clock * .43) * .045);
  if (WORLD.spine) WORLD.spine.material.opacity = .82 + f * .12 + Math.sin(clock * 1.1) * .12;
  if (WORLD.coreHalo) WORLD.coreHalo.material.opacity = .5 + f * .10 + Math.sin(clock * .34) * .05;
  if (WORLD.coreLight) WORLD.coreLight.intensity = 3.4 * (1 + f * .2) * (1 + Math.sin(clock * .27) * .04);
  if (WORLD.pylonLights) WORLD.pylonLights.forEach((l, i) => {
    l.intensity = 1.15 * (1 + f * .55) * (.86 + .22 * Math.sin(clock * (2.3 + i * .7) + i * 2.1) + .1 * pulse);
  });
  if (WORLD.pylonGlows) WORLD.pylonGlows.forEach(g => { g.quaternion.copy(camera.quaternion); });

  /* haze slides across the court */
  if (WORLD.haze) WORLD.haze.forEach(h => {
    h.position.x = h.userData.x0 + Math.sin(clock * h.userData.sp + h.userData.ph) * 5.5;
    h.quaternion.copy(camera.quaternion);
  });

  /* clouds drift slowly overhead */
  if (WORLD.clouds) WORLD.clouds.forEach(c => {
    c.position.x = c.userData.x0 + Math.sin(clock * c.userData.sp + c.userData.ph) * c.userData.amp;
  });

  /* ripples on the standing water */
  if (WORLD.ripples) WORLD.ripples.forEach(r => {
    const u = r.userData;
    u.t += dt * u.sp;
    if (u.t > 4) { u.t = 0; u.x = (Math.random() - .5) * 22; u.z = -8 + Math.random() * 22; }
    const k = u.t / 4;
    const s = .3 + k * 4.2;
    r.scale.set(s, s, 1);
    r.position.set(u.x, .02, u.z);
    r.material.opacity = Math.sin(k * Math.PI) * .16;
  });

  /* the type rises from behind the grass, then dissolves as you close on it */
  if (WORD.group) {
    const near = smooth(0.02, 0.92, RIG.smooth);
    WORD.glyphs.forEach((g, i) => {
      const st = clamp((WORD.reveal - i * .075) / .62, 0, 1);
      const e = easeOut(st);
      g.position.y = g.userData.baseY - (1 - e) * WORD.rise;
      g.material.opacity = e * (1 - near * .96);
      g.visible = g.material.opacity > .004;
    });
  }

  /* floating tech labels — billboard, bob, and fade through chapter 02 */
  if (WORLD.techFloats) {
    const ta = smooth(0.7, 1.4, RIG.smooth);
    const tb = 1 - smooth(2.0, 2.6, RIG.smooth);
    const amt = clamp(ta * tb, 0, 1);
    WORLD.techFloats.forEach(m => {
      m.position.y = m.userData.baseY + Math.sin(clock * .4 + m.userData.ph) * .22;
      m.quaternion.copy(camera.quaternion);
      m.material.opacity = amt * .85;
      m.visible = m.material.opacity > .004;
    });
  }

  /* pines breathe */
  if (WORLD.pineNodes) WORLD.pineNodes.forEach(n => {
    n.quaternion.copy(camera.quaternion);
    n.material.opacity = n.userData.bright * (.5 + .5 * Math.sin(clock * 1.4 + n.userData.ph));
  });

  /* the cut-out layers dissolve as the camera reaches them */
  if (WORLD.fg) WORLD.fg.forEach(m => {
    const a = smooth(.9, 4.6, camera.position.z - m.position.z);
    m.material.opacity = a;
    m.visible = a > .006;
  });

  updateShards(dt, clock, camera);
  updateWisps(dt, clock, RIG);
  if (CARDS.length) CARDS.forEach(C => {
    const u = C.cam.userData;
    u.push = damp(u.push, u.want, 3.4, dt);
  });
}

function render() {
  FRAME++;
  renderer.setRenderTarget(WANT_POST ? POST.scene : null);
  renderer.clear(true, true, false);
  renderer.render(scene, camera);
  renderCards(WANT_POST ? POST.scene : null);
  renderer.setRenderTarget(null);
  if (WANT_POST) {
    POST.comp.uniforms.uT.value = clock;
    POST.comp.uniforms.uFade.value = fadeIn;
    renderPost();
  }
}

function frame(now) {
  if (!running) return;
  const raw = (now - tPrev) / 1000 || 0;
  const dt = Math.min(raw, .05);
  tPrev = now;
  clock += dt;
  fadeIn = INTRO.t0 ? sat((now - INTRO.t0) / 700) : 1;

  governorStep(raw, resize);

  RIG.prog = progressFor(scrollY);
  stepRig(dt, REDUCE);
  if (INTRO.t0) {
    const el = (now - INTRO.t0) / 1000;
    RIG.intro = sat(el / 2.4);
    WORD.reveal = Math.min(1.2, el / 1.5);
  }

  updateWorld(dt);
  render();
  queue();
}
function queue() { requestAnimationFrame(frame); }

/* --------------------------------------------------------- boot */
const preEl = $('#pre'), preFill = $('#pre-fill'), prePct = $('#pre-pct'), preJob = $('#pre-job');
const nav = $('#nav');

const JOBS = [
  ['Loading the type', () => Promise.all([
    document.fonts && document.fonts.load('600 320px "Archivo Variable"'),
    document.fonts && document.fonts.load('500 42px "JetBrains Mono Variable"')
  ])],
  ['Waking the renderer', () => {
    initGL({ post: WANT_POST, shadow: WANT_SHADOW, dprCap: PROFILE.dprCap });
    buildRig();
    prepareWorld();
    setAspectFix(aspectFix);
  }],
  ['Pouring the ground', () => { buildShell(); buildRocks(); }],
  ['Raising the monolith', () => { buildMonolith(); buildPines(); }],
  ['Hanging the core', () => { buildCore(); placeCore(); }],
  ['Planting the near ground', () => { buildForeground(); buildWordmark(); buildTechFloats(); }],
  ['Raising the atmosphere', () => { buildAtmosphere(); buildShardFall(); }],
  ['Setting the lights', () => { buildLights(); }],
  ['Polishing the light', () => {
    initPost({ post: WANT_POST, low: LOW });
    buildCards();
    buildWisps(COARSE);
    setupFinalLayers();
    layoutWord(() => CAM[0]);
    anchorsCache = null;
    measure();
    /* compile every shader now so the first visible frame is clean */
    renderer.render(scene, camera);
    if (WANT_POST) renderPost();
  }]
];

function boot() {
  makeGrain();
  injectContent();
  wireReveals();
  wireForegroundStages();
  wireNav();
  wireHeroExit();
  wireFocus();
  wireCursor();

  /* Lenis smooth scroll, running on its own RAF before the scene is up */
  if (typeof Lenis !== 'undefined' && !REDUCE) {
    const lenis = new Lenis({
      duration: 1.2,
      easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 2
    });
    window.__lenis = lenis;
    (function raf(time) { lenis.raf(time); requestAnimationFrame(raf); })(performance.now());
  }

  document.body.classList.add('is-locked');
  let i = 0;
  const step = () => {
    const j = JOBS[i];
    const done = () => {
      i++;
      const p = i / JOBS.length;
      preFill.style.right = ((1 - p) * 100).toFixed(1) + '%';
      prePct.textContent = Math.round(p * 100);
      if (i < JOBS.length) setTimeout(step, 16);
      else setTimeout(start, 220);
    };
    let r;
    if (j) {
      preJob.textContent = j[0];
      try { r = j[1](); }
      catch (err) {
        console.error('[rishi-os] job "' + j[0] + '" failed', err);
        if (i <= 1) return fallback(err);
      }
    }
    (r && r.then) ? r.then(done, done) : done();
  };
  setTimeout(step, 60);
}

function fallback(err) {
  document.documentElement.classList.add('no-webgl');
  document.body.classList.add('no-webgl');
  document.body.classList.remove('is-locked');
  preEl.classList.add('done');
  $$('[data-rv], .mask-line').forEach(e => e.classList.add('rv-in'));
  console.warn('[rishi-os] WebGL unavailable — showing static fallback.', err);
}

function start() {
  addEventListener('resize', () => { resize(); }, { passive: true });
  addEventListener('orientationchange', () => setTimeout(resize, 250));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) running = false;
    else if (!running) { running = true; tPrev = performance.now(); queue(); }
  });
  resize();
  preEl.classList.add('done');
  setTimeout(() => {
    document.body.classList.remove('is-locked');
    $('#hero').querySelectorAll('[data-rv], .mask-line').forEach((e, i) =>
      setTimeout(() => e.classList.add('rv-in'), REDUCE ? 0 : 120 + i * 95));
  }, REDUCE ? 0 : 340);
  running = true;
  tPrev = performance.now();
  INTRO.t0 = REDUCE ? performance.now() - 4000 : performance.now();
  queue();
  window.__rishi = window.__os = { RIG, WORLD, WORD, CAM, POST, renderer, scene, camera, anchors: measure };
}

if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(boot, 0);
else addEventListener('DOMContentLoaded', boot);
