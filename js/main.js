import * as THREE from '../vendor/three.module.min.js';
import { U, installShadows, room } from './materials.js';
import { prepare, print, W, H } from './print.js';
import { EW, EH, CW, CH, T, card, envelope, flower, table, petals, canvasTexture } from './objects.js';

const $ = s => document.querySelector(s), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const NAMES = ['ceremony', 'livestream', 'dinner', 'gifts'];
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), ease = x => x * x * (3 - 2 * x);
const flat = () => { root.classList.remove('gl'); root.classList.add('flat'); };

start().catch(e => { console.error(e); flat(); });

async function start() {
 const canvas = $('#scene'), began = performance.now();
 const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
 installShadows(14);
 gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1;
 gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.BasicShadowMap;
 const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());

 // ---- pictures and fonts
 const loader = new THREE.TextureLoader(), tex = async (n, o = {}) => {
  const load = () => loader.loadAsync(`assets/${n}.webp`), t = await load().catch(() => new Promise(r => setTimeout(r, 900)).then(load));   // weak signal: try twice
  t.anisotropy = aniso; if (o.tile) t.wrapS = t.wrapT = o.mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
 };
 const [, names, seal, sealH, cloth, grain, light, fa, fb, fc, fd] = await Promise.all([prepare(), tex('names'), tex('seal'), tex('seal-height'), tex('linen', { tile: 1 }), tex('paper', { tile: 1 }), tex('light', { tile: 1, mirror: 1 }), ...['a', 'b', 'c', 'd'].map(n => tex('flora-' + n, { srgb: 1 }))]);
 U.tPaper.value = grain; U.tLight.value = light;
 root.classList.remove('flat'); root.classList.add('gl');

 // ---- scene
 const scene = new THREE.Scene(); scene.background = new THREE.Color('#ddd5ef');
 scene.environment = room(gl); scene.environmentIntensity = .60;
 const FOV = 24, cam = new THREE.PerspectiveCamera(FOV, 1, 5, 200), tanH = Math.tan(FOV * Math.PI / 360);
 const sun = new THREE.DirectionalLight('#fff9f1', 4.2), dir = new THREE.Vector3(-.50, .58, .70).normalize();
 sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; scene.add(sun, sun.target);
 scene.add(table(cloth));

 // ---- print the cards
 const dpr = Math.min(devicePixelRatio || 1, 2), K = cl(Math.max(innerWidth, 700) * dpr / 440, 2.4, 3.4);
 const sheet = n => $('#s-' + n), prints = {};
 const press = n => { const p = prints[n] ||= { cv: document.createElement('canvas') }; p.names = print(sheet(n), p.cv, K); if (p.t) p.t.needsUpdate = true; else p.t = canvasTexture(p.cv, aniso); return p; };
 const main = card(press('main').t, press('back').t, { names, size: [CW, CH] }); main.front.uNames.value.set(...prints.main.names);
 const cards = NAMES.map(n => card(press(n).t, null));
 for (const [t, x, y] of [[fc, -3.15, 3.35], [fd, 3.2, -3.5]]) { const f = flower(t, 5.5); f.position.set(x, y, .07); f.renderOrder = 3; main.add(f); }
 // place the two sprays on the foil hoops
 { const o = sheet('main').getBoundingClientRect(), h = $('.hoops').getBoundingClientRect(), k = CW / W, cx = (h.left - o.left + h.width / 2) * k - CW / 2, cy = CH / 2 - (h.top - o.top + h.height / 2) * k, r = h.width / 2 * k * .74;
   main.children[1].position.set(cx - r * .955 + .10, cy + r * .955 - .10, .07); main.children[2].position.set(cx + r * .955 - .10, cy - r * .955 + .10, .07); }
 document.addEventListener('reprint', e => { const s = e.target.closest('.sheet'); if (s) { press(s.id.slice(2)); wake(); } });

 const env = envelope([seal, sealH], aniso);
 const f1 = flower(fa, 1), f2 = flower(fb, 1); f1.renderOrder = f2.renderOrder = 1;
 const fall = petals(16);
 scene.add(env, main, ...cards, f1, f2, fall);

 // ---- movement: everything follows its target on a critically damped spring, so any move can be interrupted
 const KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's'], bodies = [];
 const body = (o, w) => { const b = { o, w, p: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 }, t: {}, v: {} }; for (const k of KEYS) { b.t[k] = b.p[k]; b.v[k] = 0; } bodies.push(b); return b; };
 const B = { env: body(env, 4.6), main: body(main, 4.6), f1: body(f1, 3.4), f2: body(f2, 3.4), cam: body(null, 3.6) };
 B.cards = cards.map(c => body(c, 4.6)); for (const b of [B.main, ...B.cards]) { b.home = true; b.lean = 0; }
 const aim = (b, t, w) => { Object.assign(b.t, t); if (w) b.w = w; if (calm) snap(b); wake(); };
 const snap = b => { for (const k of KEYS) { b.p[k] = b.t[k]; b.v[k] = 0; } };
 let clock = 0, rate = 1, last = 0, awake = 0; const waiting = new Set();
 const until = f => calm ? Promise.resolve() : new Promise(r => waiting.add({ f, r })), wait = s => { const e = clock + s; return until(() => clock >= e); };
 const wake = () => { awake = clock + 1.2; };
 const run = (sec, f) => { if (calm) { f(1); return Promise.resolve(); } const a = clock; return until(() => { const k = cl((clock - a) / sec, 0, 1); f(k); wake(); return k === 1; }); };

 // ---- composition
 let L = {}, stage = 'intro', view = null, turned = false, lifted = false, risen = calm;
 function measure() {
  const w = innerWidth, h = innerHeight, a = w / h, wide = a > .72; L = { w, h, a, wide };
  // closed envelope
  const V0 = Math.max(EH / (wide ? .70 : .655), EW / .80 / a);
  L.intro = { D: V0 / 2 / tanH, Vh: V0, Vw: V0 * a, y: V0 * .025 };
  // the open set
  const Vh = wide ? Math.max(CH + 2, 29.2 / a) : 14.1 / a, Vw = Vh * a, px = w / Vw, s = Math.max(1.66, 45 / px), D = Vh / 2 / tanH, S = { D, Vh, Vw, s };
  if (wide) {
   S.main = { x: -7.5, y: 0, s: 1 }; S.env = { x: 7.1, top: CH / 2 - 4 * s };
   const f = Math.min((Vh - .9) / CH, 1.12), z = 5; S.front = { x: Math.max(-7.5, -Vw / 2 + CW * f / 2 + .5), y: 0, f, z };
  } else {
   const p = cl(Vh - 4 * s - CH - 1.5, 1.1, 4.6), top = -Vh / 2 + p, stack = top + 4 * s, room = Vh / 2 - stack, m = Math.min(1, (room - .8) / CH, (Vw - .9) / CW);
   S.env = { x: 0, top }; S.main = { x: 0, y: stack + room / 2 + .05, s: m };
   const f = Math.min((Vw - .7) / CW, (Vh - .8) / CH); S.front = { x: 0, y: cl((Vh - CH * f) / 2 - .5, 0, 1.2), f, z: 5 };
  }
  const k = (D - S.front.z) / D; S.front = { ...S.front, x: S.front.x * k, y: S.front.y * k, s: S.front.f * k };
  L.set = S;
 }
 const LAYER = i => .085 + .07 * i, INSIDE = .365;   // each card has its own layer in the pocket
 const slot = i => ({ x: B.env.t.x + [.05, -.06, .04, -.03][i], y: B.env.t.y + EH / 2 - CH / 2 + (risen ? L.set.s * (4 - i) : -.55 - i * .1), z: LAYER(i), rx: 0, ry: 0, rz: [.004, -.005, .003, -.002][i], s: 1 });
 const cleared = i => B.env.t.y + EH / 2 + CH / 2 + L.set.s * (3 - i) + 2.2;
 function flora(S, intro) {
  const m = Math.min(S.Vw, S.Vh), q = intro ? (L.wide ? .52 : .74) * m : (L.wide ? .46 : .62) * m;
  const j = L.wide ? q : q * .84;
  return intro ? [{ x: S.Vw / 2 - q * (L.wide ? .30 : .20), y: S.Vh / 2 - q * .30, z: 1.1, s: q }, { x: -S.Vw / 2 + j * (L.wide ? .30 : .12), y: -S.Vh / 2 + j * (L.wide ? .30 : .20), z: 1.1, s: j }]
   : [{ x: S.Vw / 2 - q * .16, y: S.Vh / 2 - q * .14, z: .065, s: q }, { x: -S.Vw / 2 + q * (L.wide ? .18 : -.02), y: -S.Vh / 2 + q * (L.wide ? .16 : -.12), z: L.wide ? .065 : .7, s: q }];
 }
 const seat = () => { const S = L.set; return { x: S.env.x, y: S.env.top - EH / 2, z: .02, rx: 0, rz: 0, s: 1 }; };
 const front = extra => ({ ...L.set.front, f: undefined, rx: 0, ry: 0, rz: 0, ...extra });
 function mainPose() { const m = L.set.main; return view && !L.wide ? { x: -1.5, y: L.set.Vh / 2 + CH * .75, z: 6.5, rz: .10, s: m.s } : { x: m.x, y: m.y, z: .46, rx: 0, rz: 0, s: m.s }; }
 function arrange(hard) {
  measure();
  gl.setPixelRatio(quality); gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  const S = stage === 'intro' ? L.intro : L.set, [a, b] = flora(S, stage === 'intro');
  aim(B.cam, { x: 0, y: 0, z: S.D, rx: stage === 'intro' ? .19 : 0 }); aim(B.f1, a); aim(B.f2, b);
  if (stage === 'intro') { aim(B.env, { x: 0, y: L.intro.y, z: .02, rz: 0 }); aim(B.main, inside()); NAMES.forEach((_, i) => aim(B.cards[i], slot(i))); }
  else { aim(B.env, seat()); aim(B.main, mainPose()); if (hard) settle(); }
  if (hard) bodies.forEach(snap);
  const R = Math.max(L.intro.Vw, L.intro.Vh, L.set.Vw, L.set.Vh) * .5 + 4, c = sun.shadow.camera;
  sun.position.copy(dir).multiplyScalar(45); c.left = c.bottom = -R; c.right = c.top = R; c.near = 45 - R * .72 - 9; c.far = 45 + R * .72 + 2; c.updateProjectionMatrix();
  const range = c.far - c.near; U.uSpan.value = 2 * R / (Math.sqrt(S.Vw * S.Vh) * 1.25); sun.shadow.radius = range * .15 / (2 * R); sun.shadow.bias = -.014 / range;
  // how depth changes across the table as the light sees it, so wide shadows stay clean
  sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); c.position.copy(sun.position); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld();
  const M = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), P = (x, y) => new THREE.Vector3(x, y, 0).applyMatrix4(M).multiplyScalar(.5), o = P(0, 0), e = P(1, 0).sub(o), g = P(0, 1).sub(o), det = e.x * g.y - e.y * g.x;
  U.uSlope.value.set((e.z * g.y - g.z * e.y) / det, (g.z * e.x - e.z * g.x) / det); wake();
 }
 const inside = () => ({ x: B.env.t.x, y: B.env.t.y + EH / 2 - CH / 2 - .45, z: INSIDE, rx: 0, ry: 0, rz: 0, s: 1 });
 let quality = dpr;

 // ---- the opening
 let opening = false; const openBtn = $('#open'), hint = $('#hint'), tabs = $('#tabs');
 async function open() {
  if (opening) { rate = 2.4; return; } opening = true; hint.classList.remove('on'); openBtn.hidden = true; navigator.vibrate?.(14);
  if (calm) { env.setFlap(1, 0); risen = true; stage = 'set'; main.front.uWrite.value = 3; arrange(true); lifted = true; ready(); return; }
  await run(.16, k => { env.seal.position.z = -.05 * ease(k); env.seal.scale.setScalar(1 - .025 * k); });
  run(.3, k => { env.seal.position.z = -.05 * (1 - k); env.seal.scale.setScalar(.975 + .025 * k); });
  const flap = run(1.35, k => { const e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; env.setFlap(.014 + .986 * e, -1.05 * Math.sin(Math.PI * Math.min(1, k * 1.08)) * (1 - k * .35)); });
  await wait(.62);
  // the camera settles overhead while the invitation slides out
  const S = L.set, [a, b] = (stage = 'set', flora(S, false)); aim(B.cam, { z: S.D, rx: 0 }, 2.7); aim(B.f1, a, 2.7); aim(B.f2, b, 2.7);
  B.env.w = 2.9; B.main.w = 2.9; B.cards.forEach(c => c.w = 2.9);
  const top = L.wide ? L.set.env.top - 3 : L.set.env.top;
  aim(B.env, { x: 0, y: top - EH / 2 }); NAMES.forEach((_, i) => aim(B.cards[i], slot(i))); aim(B.main, { x: 0, y: top - CH / 2 - .45 });
  await wait(.52); aim(B.main, { x: 0, y: top + CH / 2 + 1.6, z: INSIDE }, 3.4);   // the flap has to be out of the way first
  run(1.4, k => { main.front.uBend.value = .9 * Math.sin(Math.PI * k); });
  await flap; await until(() => B.main.p.y - B.env.p.y > EH / 2 + CH / 2 + .03);
  // then the set is laid out on the table
  aim(B.env, seat(), 3.6); aim(B.main, { ...mainPose(), z: 3.2, rx: -.10 }, 3.6); lifted = true; B.cards.forEach((c, i) => aim(c, slot(i), 3.6));
  await wait(.42); aim(B.main, mainPose(), 4.2); await wait(.25);
  risen = true; for (let i = 0; i < 4; i++) { aim(B.cards[i], slot(i), 6.5); await wait(.09); }
  rate = 1; ready(); drift();   // the petals come down while the names are being written
 }
 function ready() { opened = true; tabs.hidden = false; B.env.w = 5; B.main.w = 5; route(true); }
 let opened = false;

 // ---- one card at a time
 // Paper is solid: a card slides in its own layer until its lower edge is clear of the cards in front, only then may it
 // move freely. Cards in the air keep the order in which they lie on each other, so none ever passes through another.
 const pile = [], here = i => view === NAMES[i], bottom = b => b.p.y - CH / 2;
 const rim = i => B.cards.reduce((m, c, j) => j > i && c.home ? Math.max(m, c.p.y + CH / 2) : m, B.env.p.y + EH / 2) + .14;
 // where an open card covers the pocket, the last card goes home before the next one comes out
 const goal = i => { const b = B.cards[i], up = { ...slot(i), y: cleared(i) }; return b.home ? here(i) && (L.wide || !pile.length) ? [up, 8.5] : [slot(i), 7] : here(i) ? busy && !meets(b, B.main) ? [{ ...up, z: 3 }, 6.2] : [front(), 6.2] : [{ ...up, z: 0 }, 9]; };
 const meets = (a, b) => Math.abs(a.X - b.X) < a.hw + b.hw + .3 && Math.abs(a.Y - b.Y) < a.hh + b.hh + .3; let busy = false;
 function steer() {
  // side by side, the main card needs free air to turn over, and other cards wait until it has
  const m = B.main, to = turned ? Math.PI : 0, flat = Math.abs(Math.sin(m.p.ry)) < .04, wait = L.wide && flat && Math.abs(m.p.ry - to) > 1 && pile.some(b => meets(b, m));
  m.t.ry = wait ? Math.PI - to : to; busy = L.wide && !wait && Math.abs(m.p.ry - to) > .15;
  for (let k = 1; k < pile.length; k++) { const a = pile[k - 1], b = pile[k]; if (b.z < a.z - .3 && !meets(a, b)) { pile[k - 1] = b; pile[k] = a; } }   // cards that do not touch are ordered by height
  B.cards.forEach((b, i) => {
   const z = LAYER(i), clear = bottom(b) > rim(i);
   if (b.home && here(i) && clear && (L.wide || !pile.length)) { b.home = false; b.sup = z; b.far = 0; pile.unshift(b); }
   else if (!b.home && !here(i) && clear && Math.abs(b.p.x - slot(i).x) < .3 && b.z < z + .012 && !pile.slice(0, pile.indexOf(b)).some(c => meets(b, c))) { b.home = true; b.p.z = z; b.v.z = b.lean = 0; pile.splice(pile.indexOf(b), 1); }
   const [t, w] = goal(i); Object.assign(b.t, t); b.w = w;
  });
 }
 function settle() { pile.length = 0; B.cards.forEach((b, i) => { b.home = !here(i); b.lean = b.bend = b.sup = 0; if (!b.home) pile.push(b); Object.assign(b.t, b.home ? slot(i) : front()); snap(b); }); }

 // the lowest height at which b lies on top of everything beneath it; margin: how far ahead it starts to rise
 const GAP = .035, box = (b, s) => { const c = Math.cos(b.p.rz), n = Math.abs(Math.sin(b.p.rz)), o = b.o.position; b.X = o.x; b.Y = o.y; b.hw = s * (CW / 2 * c + CH / 2 * n); b.hh = s * (CH / 2 * c + CW / 2 * n); };
 function hold(b, below, margin, dt, near = 2.5) {
  let need = .05; const e = B.env.p, P = B.f2.p, under = (q, m) => { const g = Math.max(Math.abs(b.X - q.X) - b.hw - q.hw, Math.abs(b.Y - q.Y) - b.hh - q.hh); if (g < m || g <= 0) need = Math.max(need, (q.top + GAP) * (g <= 0 ? 1 : 1 - ease(g / m))); };
  under({ X: e.x, Y: e.y, hw: EW / 2, hh: EH / 2, top: .64 }, margin); if (P.z > .1) under({ X: P.x, Y: P.y - P.s * .135, hw: P.s / 2, hh: P.s * .365, top: P.z + .03 }, margin);   // the leaves, without the clear edge of their picture
  for (const c of B.cards) if (c.home && c !== b) under(c, margin); for (const c of below) under(c, near);
  return b.sup = Math.max(need, (b.sup || 0) - 12 * dt);
 }
 function place(dt) {
  const idle = calm ? 0 : Math.sin(U.uTime.value * .45) * .010, ry = tilt.x * .055 + idle, rx = tilt.y * .045 + idle * .7, D = B.cam.p.z, k5 = 1 - Math.exp(-dt * 5), m = B.main, lie = B.env.p.z - .02;
  const sag = b => b.o.front.uBend.value * (1 - b.o.front.uFrom.value) ** 2, reach = (b, x, y) => b.p.s * (CW / 2 * Math.abs(Math.sin(y)) + CH / 2 * Math.abs(Math.sin(x)));
  B.cards.forEach((b, i) => {
   // only the part of a card that stands above the others can bend
   b.bend = calm ? 0 : (b.bend || 0) + (cl(b.home ? b.v.y * .022 : 0, 0, .7) - (b.bend || 0)) * (1 - Math.exp(-dt * 12)); b.o.front.uBend.value = b.bend; b.o.front.uFrom.value = cl((rim(i) + .1 - bottom(b)) / CH, .2, 1);
   if (b.home) { b.p.x = cl(b.p.x, B.env.p.x - .35, B.env.p.x + .35); b.z = lie + LAYER(i); b.o.position.set(b.p.x, b.p.y, b.z); b.top = b.z + T / 2 + sag(b); }
   box(b, b.p.s);
  });
  const lead = () => {
   const free = lifted && stage === 'set'; m.lean += ((free && !view ? 1 : 0) - m.lean) * k5; const y = m.p.ry + ry * m.lean, x = m.p.rx + rx * m.lean, out = reach(m, x, y); box(m, m.p.s);
   m.z = free ? Math.max(m.p.z, hold(m, L.wide ? [] : pile, 2.5, dt) + .08 + out) : m.p.z = lie + INSIDE; m.top = m.z + out + T / 2 + .1 + sag(m);
   const k = (D - m.z) / (D - m.p.z); m.o.position.set(m.p.x * k, m.p.y * k, m.z); m.o.scale.setScalar(m.p.s * k * (1 - .1 * Math.abs(Math.sin(m.p.ry)))); m.o.rotation.set(x, y, m.p.rz);   // lifted towards you, yet not larger
  };
  if (L.wide) lead();
  pile.forEach((b, i) => {
   const n = B.cards.indexOf(b), on = here(n), far = on ? 2.5 : 2.5 * cl(Math.abs(b.p.x - slot(n).x) / 2 - .15, 0, 1); b.far = Math.min(far, (b.far || 0) + 14 * dt);
   const sup = Math.max(hold(b, L.wide ? [m, ...pile.slice(0, i)] : pile.slice(0, i), b.far, dt, b.far), on ? 0 : LAYER(n)); b.z = Math.max(b.p.z, sup);
   b.lean += ((on ? 1 : 0) - b.lean) * k5; const out = reach(b, rx, ry), a = Math.min(b.lean, (b.z - sup) / Math.max(out, 1e-4));   // the nearer it lies, the flatter
   b.o.position.z = b.z; b.o.rotation.set(rx * a, ry * a, b.p.rz); b.top = b.z + out * a + T / 2 + sag(b);
  });
  if (!L.wide) lead();
 }
 function route(first) {
  if (!opened) return;
  const h = location.hash.slice(1), next = NAMES.includes(h) ? h : null, was = view; view = next;
  aim(B.main, mainPose(), next ? 7 : 4.6); if (calm) settle();
  sync();
  if (first && !next) sheet('main').querySelector('h1').focus({ preventScroll: true });
  else if (next) sheet(next).querySelector('[tabindex="-1"]').focus({ preventScroll: true });
  else if (was) tabs.children[NAMES.indexOf(was)].focus({ preventScroll: true });
 }
 function turn() { turned = !turned; aim(B.main, calm ? { ry: turned ? Math.PI : 0 } : {}, 5); sync(); }
 // only the card that is on top can be read, tabbed to or clicked
 function sync() {
  const live = !opened ? null : view || (turned ? 'back' : 'main'), also = opened && L.wide && view ? (turned ? 'back' : 'main') : null;
  document.querySelectorAll('.sheet').forEach(s => s.classList.toggle('live', s.id === 's-' + live)); void also;
  [...tabs.children].forEach((a, i) => { a.hidden = NAMES[i] === view; });
 }
 addEventListener('hashchange', () => route());
 document.addEventListener('click', e => {
  if (!opened) { if (stage !== 'loading') open(); return; }
  if (e.target.closest('[data-turn]')) return turn();
  if (view && !e.target.closest('.sheet,#tabs')) location.hash = '';
 });
 addEventListener('keydown', e => { if (e.key === 'Escape' && view) location.hash = ''; });

 // the press of a button goes into the paper
 const pressBtn = (e, on) => { const b = e.target.closest?.('.label'), s = b?.closest('.sheet'); if (!s) { if (!on) cards.forEach(c => c.front.uPressed.value = 0); return; }
  const o = s.getBoundingClientRect(), r = b.getBoundingClientRect(), u = cards[NAMES.indexOf(s.id.slice(2))]?.front; if (!u) return;
  u.uPress.value.set((r.left - o.left) / o.width, 1 - (r.bottom - o.top) / o.height, r.width / o.width, r.height / o.height); u.uPressed.value = on ? 1 : 0; wake(); };
 addEventListener('pointerdown', e => pressBtn(e, true)); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { cards.forEach(c => c.front.uPressed.value = 0); wake(); });

 // ---- tilt: move the mouse, tilt the phone or drag, and the foil catches the light
 const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
 const lean = (x, y) => { tilt.tx = cl(x, -1, 1); tilt.ty = cl(y, -1, 1); wake(); };
 if (!calm) {
  addEventListener('pointermove', e => lean(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1));
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') lean(0, 0); });
  let zero = null; addEventListener('deviceorientation', e => { if (e.beta == null) return; zero ||= [e.gamma, e.beta]; zero[0] += (e.gamma - zero[0]) * .01; zero[1] += (e.beta - zero[1]) * .01; lean((e.gamma - zero[0]) / 16, (e.beta - zero[1]) / 16); });
 }

 // ---- petals
 let drops = []; const D3 = new THREE.Object3D(), COL = ['#ffffff', '#f4e4ff', '#ffd3e6', '#ffffff'];
 function drift() {
  const S = L.set; fall.visible = true; drops = [];
  for (let i = 0; i < fall.count; i++) {
   const a = Math.random() * 6.28, side = i % 2 ? 1 : -1, y = (Math.random() - .5) * S.Vh * .96, edge = L.wide ? Math.abs(y) < CH / 2 + .5 || side > 0 && y < 0 ? 13.8 : 0 : y < S.env.top + .4 ? EW / 2 : CW / 2 * S.main.s, x = side * Math.max(S.Vw * (.468 + Math.random() * .05), edge + .45);   // beside the cards, not on them
   drops.push({ x, y, dx: (Math.random() - .5) * 9 - side * 4, dy: 4 + Math.random() * 7, r: [Math.random() * 6, Math.random() * 6, a], w: [2 + Math.random() * 3, 1.5 + Math.random() * 2], t: -Math.random() * 1.5, d: 2.6 + Math.random() * 1.4, s: .62 + Math.random() * .35, z: 14 + Math.random() * 8 });
   fall.setColorAt(i, new THREE.Color(COL[i % 4]));
  }
 }
 function petalStep(dt) {
  let moving = false;
  drops.forEach((p, i) => {
   p.t += dt; const k = cl(p.t / p.d, 0, 1), e = 1 - (1 - k) ** 1.7, air = 1 - ease(cl((k - .55) / .45, 0, 1)); if (k < 1) moving = true;
   if (view && k < 1) p.s *= Math.exp(-dt * 9);
   D3.position.set(p.x + p.dx * (1 - e) ** 2 + 1.1 * Math.sin(p.t * 2.3 + i) * air, p.y + p.dy * (1 - e), .12 + p.z * (1 - e)); D3.rotation.set(p.r[0] * air + Math.sin(p.t * p.w[0]) * .9 * air, p.r[1] * air + Math.cos(p.t * p.w[1]) * .8 * air, p.r[2]); D3.scale.setScalar(p.t < 0 ? 1e-4 : p.s); D3.updateMatrix(); fall.setMatrixAt(i, D3.matrix);
  });
  if (drops.length) { fall.instanceMatrix.needsUpdate = true; if (!moving) drops = []; else wake(); }
 }

 // ---- keep the invisible text exactly over the printed cards
 const P = new THREE.Vector3(), seen = new Map();
 const lay = (el, x, y, z, w, h, base) => {
  P.set(x - w / 2, y + h / 2, z).project(cam); const l = (P.x + 1) / 2 * L.w, t = (1 - P.y) / 2 * L.h; P.set(x + w / 2, y - h / 2, z).project(cam); const r = (P.x + 1) / 2 * L.w, b = (1 - P.y) / 2 * L.h;
  const v = base ? `translate(${l.toFixed(1)}px,${t.toFixed(1)}px) scale(${((r - l) / base).toFixed(4)})` : `${l | 0},${t | 0},${r | 0},${b | 0}`;
  if (seen.get(el) === v) return; seen.set(el, v);
  if (base) el.style.transform = v; else { el.style.transform = `translate(${l.toFixed(1)}px,${t.toFixed(1)}px)`; el.style.width = (r - l).toFixed(1) + 'px'; el.style.height = (b - t).toFixed(1) + 'px'; }
 };
 function overlay() {
  if (stage === 'intro') { const e = B.env.p; lay(openBtn, e.x, e.y, .3, EW, EH); P.set(0, e.y - EH / 2, 0).project(cam); hint.style.transform = `translateY(${((1 - P.y) / 2 * L.h + (L.h - (1 - P.y) / 2 * L.h) * .36).toFixed(1)}px)`; return; }
  if (!opened) return;
  const m = B.main.p; if (!view) lay(sheet(turned ? 'back' : 'main'), m.x, m.y, m.z, CW * m.s, CH * m.s, W);
  NAMES.forEach((n, i) => { const c = B.cards[i].p; if (view === n) lay(sheet(n), c.x, c.y, c.z + T / 2, CW * c.s, CH * c.s, W); else { const s = L.set.s; lay(tabs.children[i], c.x, c.y + CH / 2 - s / 2, c.z, CW, s * .97); } });
 }

 // ---- every frame
 let slow = 0, frames = 0, sway = 1, vt = 0;
 const manual = /[?&]step\b/.test(location.search);   // tests drive the clock themselves
 let hush = false; function frame(now) {
  if (!manual) requestAnimationFrame(frame);
  const raw = Math.min((now - last) / 1000, .1); 
  if (clock > awake && raw < .03) return;   // nothing but the leaves is moving: half the frames, half the battery
  last = now; const dt = Math.min(raw, .05) * rate; clock += dt; if (!calm) U.uTime.value += dt / rate;
  // slower phones get slightly fewer pixels
  if (!manual && clock < awake && frames++ > 20) { slow += raw > .030 ? 1 : -1; slow = Math.max(slow, -20); if (slow > 25 && quality > 1.1) { quality = Math.max(1, quality * .8); slow = -20; gl.setPixelRatio(quality); } }
  for (const w of waiting) if (w.f()) { waiting.delete(w); w.r(); }
  if (opened) steer();
  for (const b of bodies) {
   for (const k of KEYS) { const x = b.p[k] - b.t[k], v = b.v[k]; if (Math.abs(x) < 1e-5 && Math.abs(v) < 1e-5) { b.p[k] = b.t[k]; b.v[k] = 0; continue; } const e = Math.exp(-b.w * dt), q = (v + b.w * x) * dt; b.p[k] = b.t[k] + (x + q) * e; b.v[k] = (v - b.w * q) * e; if (Math.abs(x) > 2e-3) awake = Math.max(awake, clock + .1); }
   if (b.o) { b.o.position.set(b.p.x, b.p.y, b.p.z); b.o.rotation.set(b.p.rx, b.p.ry, b.p.rz); b.o.scale.setScalar(b.p.s); }
  }
  tilt.x += (tilt.tx - tilt.x) * (1 - Math.exp(-dt * 5)); tilt.y += (tilt.ty - tilt.y) * (1 - Math.exp(-dt * 5));
  main.front.uFrom.value = cl((B.env.p.y + EH / 2 + .4 - (B.main.p.y - CH / 2)) / CH, .2, 1);
  if (stage === 'intro') {   // until it is opened, the cards travel inside the envelope
   if (opening) sway *= Math.exp(-dt * 8); env.rotation.x += tilt.y * .02 * sway; env.rotation.y += tilt.x * .02 * sway; const e = B.env;
   for (const b of [B.main, ...B.cards]) { const o = b.o; o.position.set(b.t.x - e.t.x, b.t.y - e.t.y, b.t.z - .02).applyQuaternion(env.quaternion).add(env.position); o.quaternion.copy(env.quaternion); Object.assign(b.p, { x: o.position.x, y: o.position.y, z: o.position.z, rz: e.p.rz }); }
  } else place(dt);
  for (const f of [1, 2]) { const m = main.children[f], k = Math.max(0, m.position.y / CH + .5 - main.front.uFrom.value); m.position.z = .07 + main.front.uBend.value * k * k; }
  // writing the names
  const wr = main.front.uWrite; if (stage === 'set' && opened && !view && wr.value < 2.5) { wr.value += dt * (wr.value < 1.02 ? .27 : .3); wake(); }
  petalStep(dt);
  const c = B.cam.p, px = tilt.x * .35 * (calm ? 0 : 1), py = -tilt.y * .3 * (calm ? 0 : 1); cam.position.set(px, -Math.sin(c.rx) * c.z + py, Math.cos(c.rx) * c.z); cam.up.set(0, 1, 0); cam.lookAt(px * .4, py * .4, 0); cam.updateMatrixWorld();
  sun.shadow.autoUpdate = false; if (clock < awake) sun.shadow.needsUpdate = true;   // still objects keep their shadow
  if (!hush) gl.render(scene, cam); cam.position.set(0, -Math.sin(c.rx) * c.z, Math.cos(c.rx) * c.z); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); overlay();
 }

 // ---- begin
 measure(); arrange(true); wake();
 // draw everything once while the scene is still hidden, from the real viewpoint and petals included, so nothing stutters later
 for (let i = 0; i < fall.count; i++) { fall.setColorAt(i, new THREE.Color(COL[i % 4])); D3.position.set(0, 0, 3); D3.updateMatrix(); fall.setMatrixAt(i, D3.matrix); }
 for (const b of bodies) if (b.o) { b.o.position.set(b.p.x, b.p.y, b.p.z); b.o.scale.setScalar(b.p.s); }
 cam.position.set(0, 0, B.cam.p.z); cam.lookAt(0, 0, 0); fall.visible = true;
 // the browser prepares the materials in the background meanwhile, so the calligraphy is written without a hitch
 const shades = new THREE.Scene(); scene.traverse(o => { if (o.customDepthMaterial) { const m = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, o.customDepthMaterial, 1) : new THREE.Mesh(o.geometry, o.customDepthMaterial); shades.add(m); } });
 const paper = new THREE.WebGLRenderTarget(4, 4); await gl.compileAsync(scene, cam); gl.setRenderTarget(paper); const made = gl.compileAsync(shades, cam); gl.setRenderTarget(null); await made; paper.dispose();
 // a short unseen rehearsal with falling petals: graphics drivers stall while they tune themselves, better now than on stage
 for (let f = 0, t = performance.now(); f < 40 && (f < 3 || performance.now() - t < 900); f++) {
  const k = f / 40; for (let i = 0; i < fall.count; i++) { D3.position.set((i / 15 - .5) * 11, ((i * 7 % 16) / 15 - .5) * 20, .12 + 20 * (1 - k)); D3.rotation.set(i + k * 5, i * 2 + k * 4, i); D3.scale.setScalar(.8); D3.updateMatrix(); fall.setMatrixAt(i, D3.matrix); }
  fall.instanceMatrix.needsUpdate = true; env.setFlap(f < 2 ? 1 : 1 - k, 0); gl.render(scene, cam); await new Promise(r => setTimeout(r, 4));
 }
 env.setFlap(.014, 0);
 fall.visible = false;
 // the bismillah gives way to the bare table; the envelope then comes in once, from outside the picture
 const post = [B.env, B.main, ...B.cards]; if (!calm) { Object.assign(B.env.p, { y: L.intro.y - L.intro.Vh * 1.02, z: 7, rz: -.14 }); post.forEach(b => { b.o.visible = false; }); }
 { const c = B.cam.p; cam.position.set(0, -Math.sin(c.rx) * c.z, Math.cos(c.rx) * c.z); cam.lookAt(0, 0, 0); gl.render(scene, cam); post.forEach(b => { b.o.visible = true; }); }
 canvas.addEventListener('webglcontextrestored', () => { scene.environment = room(gl); wake(); });   // phones may drop the picture in the background
 addEventListener('resize', () => { arrange(true); sync(); });
 document.addEventListener('visibilitychange', () => { last = performance.now(); });
 await new Promise(r => setTimeout(r, calm ? 0 : Math.max(0, 2600 - (performance.now() - began))));
 root.classList.add('shown'); $('#begin').classList.add('gone'); openBtn.hidden = false; hint.hidden = false;
 await new Promise(r => setTimeout(r, calm ? 0 : 450)); last = performance.now(); requestAnimationFrame(frame); setTimeout(() => { if (!opening) hint.classList.add('on'); }, calm ? 0 : 1500);
 if (manual) window.__inv = { get view() { return view; }, get turned() { return turned; }, prints, step(sec) { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { hush = i < n - 1; last = 0; frame(1000 / 30); } last = 0; return clock; }, tick(sec) { hush = true; vt = Math.max(vt, last) + sec * 1000; frame(vt); }, open, B, L: () => L, U, scene, gl, cam, sun, main, env, cards, get clock() { return clock; } };
}
