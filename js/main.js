import * as THREE from '../vendor/three.module.min.js';
import { U, installShadows, room } from './materials.js';
import { prepare, print, W, H } from './print.js';
import { EW, EH, CW, CH, T, FL, PT, card, plaque, envelope, flower, table, petals, canvasTexture } from './objects.js';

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
 // the big buttons; they are wider beside the card than below it, so they are cut and printed again when the layout changes
 const CM = CW / W, tabs = $('#tabs'), plates = [...tabs.children].map(el => { const t = canvasTexture(document.createElement('canvas'), aniso), o = plaque(t); o.el = el; o.t = t; return o; });
 const dress = () => plates.forEach(o => { print(o.el, o.t.image, K); o.t.dispose(); o.t.needsUpdate = true; o.fit(o.el.offsetWidth * CM, o.el.offsetHeight * CM); });
 document.addEventListener('reprint', e => { const s = e.target.closest('.sheet'); if (s) { press(s.id.slice(2)); wake(); } });

 const env = envelope([seal, sealH], aniso);
 const f1 = flower(fa, 1), f2 = flower(fb, 1); f1.renderOrder = f2.renderOrder = 1;
 const fall = petals(16, ['#ffffff', '#f4e4ff', '#ffd3e6', '#ffffff']);
 scene.add(env, main, ...cards, ...plates, f1, f2, fall);

 // ---- movement: everything follows its target on a critically damped spring, so any move can be interrupted
 const KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's'], bodies = [];
 const body = (o, w) => { const b = { o, w, p: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 }, t: {}, v: {} }; for (const k of KEYS) { b.t[k] = b.p[k]; b.v[k] = 0; } bodies.push(b); return b; };
 const B = { env: body(env, 4.6), main: body(main, 4.6), f1: body(f1, 3.4), f2: body(f2, 3.4), cam: body(null, 3.6), page: body(null, 5.2) };   // page: 0 the invitation, 1 a card
 B.plates = plates.map(o => body(o, 5)); B.main.lean = 0; for (const b of B.plates) { b.push = 0; b.p.y = b.t.y = -99; }
 const aim = (b, t, w) => { Object.assign(b.t, t); if (w) b.w = w; if (calm) snap(b); wake(); };
 const snap = b => { for (const k of KEYS) { b.p[k] = b.t[k]; b.v[k] = 0; } };
 let clock = 0, rate = 1, last = 0, awake = 0; const waiting = new Set();
 const until = f => calm ? Promise.resolve() : new Promise(r => waiting.add({ f, r })), wait = s => { const e = clock + s; return until(() => clock >= e); };
 const wake = () => { awake = clock + 1.2; };
 const run = (sec, f) => { if (calm) { f(1); return Promise.resolve(); } const a = clock; return until(() => { const k = cl((clock - a) / sec, 0, 1); f(k); wake(); return k === 1; }); };

 // ---- composition
 let L = {}, stage = 'intro', view = null, shown = -1, turned = false, lifted = false;
 function measure() {
  const w = innerWidth, h = innerHeight, a = w / h, wide = a > .72; L = { w, h, a, wide };
  if (root.classList.toggle('wide', wide) !== L0.wide) { L0.wide = wide; dress(); }
  // the closed envelope
  const V0 = Math.max(EH / (wide ? .70 : .655), EW / .80 / a);
  L.intro = { D: V0 / 2 / tanH, Vh: V0, Vw: V0 * a, y: V0 * .025 };
  // the invitation with its four buttons; an open card lies beside it, or takes its place when there is no room
  const Vh = wide ? Math.max(CH + 2, 29.2 / a) : 14.1 / a, Vw = Vh * a, D = Vh / 2 / tanH, S = { D, Vh, Vw }, { w: pw, h: ph } = plates[0];
  if (wide) {
   const gap = (CH - 4 * ph) / 3; S.main = { x: -7, y: 0, s: 1 }; S.plates = [0, 1, 2, 3].map(i => ({ x: 7, y: CH / 2 - ph / 2 - i * (ph + gap) }));
   S.front = { x: 7, y: 0, f: 1.02, z: 1.3 }; S.away = (Vh + CH) / 2 + 2;
  } else {
   const gap = CW - 2 * pw, block = 2 * ph + gap, m = Math.min(1, (Vh - block - 1.9) / CH, (Vw - .9) / CW), g = (Vh - block - CH * m) / 3;
   S.main = { x: 0, y: Vh / 2 - g - CH * m / 2, s: m }; S.plates = [0, 1, 2, 3].map(i => ({ x: (i % 2 ? 1 : -1) * (pw + gap) / 2, y: -Vh / 2 + g + block - ph / 2 - (i >> 1) * (ph + gap) }));
   S.front = { x: 0, y: 0, f: Math.min((Vw - .7) / CW, (Vh - .8) / CH), z: 1.3 }; S.away = Vh + 2;
  }
  const k = (D - S.front.z) / D; S.front = { x: S.front.x * k, y: S.front.y * k, z: S.front.z, s: S.front.f * k };
  L.set = S;
 }
 const L0 = {}, INSIDE = .365, plateAt = i => ({ ...L.set.plates[i], z: .03, s: 1 }), gone = () => ({ x: 0, y: -L.set.Vh / 2 - EH / 2 - FL - 8, z: .02, rx: 0, rz: 0, s: 1 }), mainPose = () => ({ ...L.set.main, z: .46, rx: 0, rz: 0 });
 function flora(S, intro) {
  const m = Math.min(S.Vw, S.Vh), q = intro ? (L.wide ? .52 : .74) * m : (L.wide ? .46 : .62) * m;
  const j = L.wide ? q : q * .84;
  return intro ? [{ x: S.Vw / 2 - q * (L.wide ? .30 : .20), y: S.Vh / 2 - q * .30, z: 1.1, s: q }, { x: -S.Vw / 2 + j * (L.wide ? .30 : .12), y: -S.Vh / 2 + j * (L.wide ? .30 : .20), z: 1.1, s: j }]
   : [{ x: S.Vw / 2 - q * .16, y: S.Vh / 2 - q * .14, z: .065, s: q }, { x: -S.Vw / 2 + q * (L.wide ? .18 : -.02), y: -S.Vh / 2 + q * (L.wide ? .16 : -.12), z: .065, s: q }];
 }
 function arrange(hard) {
  measure();
  gl.setPixelRatio(quality); gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  const S = stage === 'intro' ? L.intro : L.set, [a, b] = flora(S, stage === 'intro');
  aim(B.cam, { x: 0, y: 0, z: S.D, rx: stage === 'intro' ? .19 : 0 }); aim(B.f1, a); aim(B.f2, b);
  if (stage === 'intro') { aim(B.env, { x: 0, y: L.intro.y, z: .02, rz: 0 }); aim(B.main, inside()); }
  else { aim(B.env, gone()); aim(B.main, mainPose()); B.plates.forEach((b, i) => aim(b, plateAt(i))); if (hard) settle(); }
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
 let opening = false, opened = false;
 async function open() {
  opening = true;
  if (calm) { env.setFlap(1, 0); stage = 'set'; main.front.uWrite.value = 3; lifted = true; arrange(true); ready(); return; }
  run(1.35, k => { const e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; env.setFlap(.014 + .986 * e, -1.05 * Math.sin(Math.PI * Math.min(1, k * 1.08)) * (1 - k * .35)); });
  await wait(.62);
  // the camera settles overhead
  const S = L.set, [a, b] = (stage = 'set', flora(S, false)); aim(B.cam, { z: S.D, rx: 0 }, 2.7); aim(B.f1, a, 2.7); aim(B.f2, b, 2.7);
  aim(B.env, { x: 0, y: S.main.y - .25 }, 2.9); aim(B.main, { x: 0, y: S.main.y }, 2.9);
  await wait(.52);   // the flap has to be out of the way first; then the envelope is drawn off the invitation
  aim(B.env, gone(), 2.7); run(1.2, k => { main.front.uBend.value = .7 * Math.sin(Math.PI * k); });
  await until(() => B.main.p.y - B.env.p.y > EH / 2 + CH / 2 + .03);
  lifted = true; aim(B.main, mainPose(), 3.8); await wait(.28);
  // the buttons are laid out one by one
  for (let i = 0; i < 4; i++) { const b = B.plates[i], to = plateAt(i); Object.assign(b.p, { x: to.x, y: -L.set.Vh / 2 - 4 - (i >> 1) * 2, z: 2.4 }); aim(b, { ...to, z: 2.4 }, 6); wait(.46).then(() => aim(b, { z: .03 }, 9)); await wait(.09); }
  await wait(.55);
  rate = 1; ready(); drift();   // the petals come down while the names are being written
 }
 function ready() { opened = true; B.main.w = 5; route(true); }

 // ---- one card at a time
 const at = () => NAMES.indexOf(view);
 function settle() { if (opened) { shown = at(); B.page.t.x = view ? 1 : 0; snap(B.page); } }
 function route(first) {
  if (!opened) return;
  const h = location.hash.slice(1), next = NAMES.includes(h) ? h : null, was = view; view = next;
  if (calm) settle(); wake(); sync();
  if (first && !next) sheet('main').querySelector('h1').focus({ preventScroll: true });
  else if (next) sheet(next).querySelector('[tabindex="-1"]').focus({ preventScroll: true });
  else if (was) tabs.children[NAMES.indexOf(was)].focus({ preventScroll: true });
 }
 function turn() { turned = !turned; aim(B.main, { ry: turned ? Math.PI : 0 }, 5); sync(); }
 // only what can be seen can be read, tabbed to or clicked
 function sync() {
  const live = !opened ? [] : [view && 's-' + view, (L.wide || !view) && (turned ? 's-back' : 's-main')];
  document.querySelectorAll('.sheet').forEach(s => s.classList.toggle('live', live.includes(s.id)));
  for (const a of tabs.children) a.classList.toggle('live', opened && !view);
 }
 addEventListener('hashchange', () => route());
 document.addEventListener('click', e => {
  if (!opened) { if (opening) rate = 2.4; return; }   // a tap hurries the envelope along
  if (e.target.closest('[data-turn]')) return turn();
 });
 addEventListener('keydown', e => { if (e.key === 'Escape' && view) location.hash = ''; });
 for (const k of ['keydown', 'pointerdown']) addEventListener(k, () => root.classList.toggle('keys', k === 'keydown'), true);   // the focus ring is for the keyboard only

 function place(dt) {
  const S = L.set, idle = calm ? 0 : Math.sin(U.uTime.value * .45) * .010, ry = tilt.x * .05 + idle, rx = tilt.y * .04 + idle * .7, D = B.cam.p.z, m = B.main, want = at();
  // one spring moves everything: the invitation leaves exactly as fast as the card comes in, so they can never touch
  if (opened) { if (shown !== want && B.page.p.x < .004) shown = want; B.page.t.x = view && shown === want ? 1 : 0; }
  const p = B.page.p.x, up = L.wide ? 0 : p * S.away; L.up = up;
  env.visible = B.env.p.y + EH / 2 + FL > -S.Vh / 2 - 2;
  // the main card: it is lifted as far as it needs to tilt or turn over, towards you, yet not larger
  m.lean += ((lifted && (L.wide || !view) ? 1 : 0) - m.lean) * (1 - Math.exp(-dt * 5)); if (!lifted) m.p.z = B.env.p.z - .02 + INSIDE;
  const y = m.p.ry + ry * m.lean, x = m.p.rx + rx * m.lean, out = m.p.s * (CW / 2 * Math.abs(Math.sin(y)) + CH / 2 * Math.abs(Math.sin(x))), z = lifted ? Math.max(m.p.z, .14 + out) : m.p.z, k = (D - z) / (D - m.p.z);
  main.position.set(m.p.x * k, (m.p.y + up) * k, z); main.scale.setScalar(m.p.s * k * (1 - .1 * Math.abs(Math.sin(m.p.ry)))); main.rotation.set(x, y, m.p.rz); main.visible = L.wide || p < .998;
  cards.forEach((c, i) => { c.visible = i === shown; });
  if (shown >= 0) { const c = cards[shown], F = S.front, a = ease(p); c.position.set(F.x, F.y - S.away * (1 - p), F.z); c.scale.setScalar(F.s); c.rotation.set(rx * a, ry * a, -.05 * (1 - p)); }
 }
 // the buttons sink when they are pressed
 function lower(dt) { for (const b of B.plates) { b.push += ((b.down ? 1 : 0) - b.push) * (1 - Math.exp(-dt * 24)); b.o.visible = b.p.y > -90 && B.page.p.x < .995; b.o.position.set(b.p.x, b.p.y + (L.up || 0), b.p.z - .17 * b.push); } }

 // the press of a button goes into the paper
 const pressed = e => {
  const plate = e.target.closest?.('.plate'), b = e.target.closest?.('.label,.quiet'), s = b?.closest('.sheet'); if (plate) { plates.find(o => o.el === plate).body.down = true; wake(); } if (!s) return;
  const o = s.getBoundingClientRect(), r = b.getBoundingClientRect(), n = s.id.slice(2), u = n === 'main' ? main.front : n === 'back' ? main.back : cards[NAMES.indexOf(n)].front;
  u.uPress.value.set((r.left - o.left) / o.width, 1 - (r.bottom - o.top) / o.height, r.width / o.width, r.height / o.height); u.uPressed.value = 1; wake(); };
 const released = () => { for (const c of [main, ...cards]) c.front.uPressed.value = c.back.uPressed.value = 0; for (const b of B.plates) b.down = false; wake(); };
 B.plates.forEach(b => { b.o.body = b; });
 addEventListener('pointerdown', pressed); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, released);

 // ---- tilt: move the mouse, tilt the phone or drag, and the foil catches the light
 const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
 const lean = (x, y) => { tilt.tx = cl(x, -1, 1); tilt.ty = cl(y, -1, 1); wake(); };
 if (!calm) {
  addEventListener('pointermove', e => lean(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1));
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') lean(0, 0); });
  let zero = null; addEventListener('deviceorientation', e => { if (e.beta == null) return; zero ||= [e.gamma, e.beta]; zero[0] += (e.gamma - zero[0]) * .01; zero[1] += (e.beta - zero[1]) * .01; lean((e.gamma - zero[0]) / 16, (e.beta - zero[1]) / 16); });
 }

 // ---- petals
 let drops = []; const D3 = new THREE.Object3D();
 function drift() {
  const S = L.set; fall.visible = true; drops = [];
  for (let i = 0; i < fall.count; i++) {
   const a = Math.random() * 6.28, side = i % 2 ? 1 : -1, y = (Math.random() - .5) * S.Vh * .96, edge = L.wide ? Math.abs(y) < CH / 2 + .5 ? 13.3 : 0 : y < S.plates[0].y + 2.2 ? CW / 2 : CW / 2 * S.main.s, x = side * Math.max(S.Vw * (.468 + Math.random() * .05), edge + .45);   // beside the cards, not on them
   drops.push({ x, y, dx: (Math.random() - .5) * 9 - side * 4, dy: 4 + Math.random() * 7, r: [Math.random() * 6, Math.random() * 6, a], w: [2 + Math.random() * 3, 1.5 + Math.random() * 2], t: -Math.random() * 1.5, d: 2.6 + Math.random() * 1.4, s: .62 + Math.random() * .35, z: 14 + Math.random() * 8 });
  }
 }
 function petalStep(dt) {
  let moving = false;
  drops.forEach((p, i) => {
   p.t += dt; const k = cl(p.t / p.d, 0, 1), e = 1 - (1 - k) ** 1.7, air = 1 - ease(cl((k - .55) / .45, 0, 1)); if (k < 1) moving = true;
   if (view && k < 1) p.s *= Math.exp(-dt * 9);
   D3.position.set(p.x + p.dx * (1 - e) ** 2 + 1.1 * Math.sin(p.t * 2.3 + i) * air, p.y + p.dy * (1 - e), .12 + p.z * (1 - e)); D3.rotation.set(p.r[0] * air + Math.sin(p.t * p.w[0]) * .9 * air, p.r[1] * air + Math.cos(p.t * p.w[1]) * .8 * air, p.r[2]); D3.scale.setScalar(p.t < 0 ? 1e-4 : p.s); D3.updateMatrix(); fall.put(i, D3.matrix);
  });
  if (drops.length) { if (!moving) drops = []; else wake(); }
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
  if (!opened) return;
  const m = B.main.p, up = L.up; lay(sheet(turned ? 'back' : 'main'), m.x, m.y + up, m.z, CW * m.s, CH * m.s, W);
  if (shown >= 0) { const c = cards[shown]; lay(sheet(NAMES[shown]), c.position.x, c.position.y, c.position.z + T / 2, CW * c.scale.x, CH * c.scale.x, W); }
  if (!view) B.plates.forEach((b, i) => lay(tabs.children[i], b.p.x, b.p.y + up, b.p.z + PT, b.o.w, b.o.h, b.o.w / CM));
 }

 // ---- every frame
 let slow = 0, frames = 0, sway = 1, vt = 0;
 const manual = /[?&]step\b/.test(location.search);   // tests drive the clock themselves
 // never more than two unfinished pictures at a time: a busy graphics chip otherwise collects them and then freezes
 const G = gl.getContext(), due = [], free = () => { while (due.length && (G.isContextLost() || G.getSyncParameter(due[0], G.SYNC_STATUS) !== G.UNSIGNALED)) G.deleteSync(due.shift()); return manual || due.length < 2; };
 const draw = () => { if (!free()) return; gl.render(scene, cam); const s = manual ? null : G.fenceSync(G.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) { due.push(s); G.flush(); } };
 let hush = false; function frame(now) {
  if (!manual) requestAnimationFrame(frame);
  const raw = Math.min((now - last) / 1000, .1); 
  if (clock > awake && raw < .03) return;   // nothing but the leaves is moving: half the frames, half the battery
  last = now; const dt = Math.min(raw, .05) * rate; clock += dt; if (!calm) U.uTime.value += dt / rate;
  // slower phones get slightly fewer pixels
  if (!manual && clock < awake && frames++ > 20) { slow += raw > .030 ? 1 : -1; slow = Math.max(slow, -20); if (slow > 25 && quality > 1.1) { quality = Math.max(1, quality * .8); slow = -20; gl.setPixelRatio(quality); } }
  for (const w of waiting) if (w.f()) { waiting.delete(w); w.r(); }
  for (const b of bodies) {
   for (const k of KEYS) { const x = b.p[k] - b.t[k], v = b.v[k]; if (Math.abs(x) < 1e-5 && Math.abs(v) < 1e-5) { b.p[k] = b.t[k]; b.v[k] = 0; continue; } const e = Math.exp(-b.w * dt), q = (v + b.w * x) * dt; b.p[k] = b.t[k] + (x + q) * e; b.v[k] = (v - b.w * q) * e; if (Math.abs(x) > 2e-3) awake = Math.max(awake, clock + .1); }
   if (b.o) { b.o.position.set(b.p.x, b.p.y, b.p.z); b.o.rotation.set(b.p.rx, b.p.ry, b.p.rz); b.o.scale.setScalar(b.p.s); }
  }
  tilt.x += (tilt.tx - tilt.x) * (1 - Math.exp(-dt * 5)); tilt.y += (tilt.ty - tilt.y) * (1 - Math.exp(-dt * 5));
  main.front.uFrom.value = cl((B.env.p.y + EH / 2 + .4 - (B.main.p.y - CH / 2)) / CH, .2, 1);
  if (stage === 'intro') {   // until it is opened, the cards travel inside the envelope
   if (opening) sway *= Math.exp(-dt * 8); env.rotation.x += tilt.y * .02 * sway; env.rotation.y += tilt.x * .02 * sway; const e = B.env;
   { const b = B.main, o = b.o; o.position.set(b.t.x - e.t.x, b.t.y - e.t.y, b.t.z - .02).applyQuaternion(env.quaternion).add(env.position); o.quaternion.copy(env.quaternion); Object.assign(b.p, { x: o.position.x, y: o.position.y, z: o.position.z, rz: e.p.rz }); }
  } else place(dt);
  lower(dt);
  for (const f of [1, 2]) { const m = main.children[f], k = Math.max(0, m.position.y / CH + .5 - main.front.uFrom.value); m.position.z = .07 + main.front.uBend.value * k * k; }
  // writing the names
  const wr = main.front.uWrite; if (stage === 'set' && opened && !view && wr.value < 2.5) { wr.value += dt * (wr.value < 1.02 ? .27 : .3); wake(); }
  petalStep(dt);
  const c = B.cam.p, px = tilt.x * .35 * (calm ? 0 : 1), py = -tilt.y * .3 * (calm ? 0 : 1); cam.position.set(px, -Math.sin(c.rx) * c.z + py, Math.cos(c.rx) * c.z); cam.up.set(0, 1, 0); cam.lookAt(px * .4, py * .4, 0); cam.updateMatrixWorld();
  sun.shadow.autoUpdate = false; if (clock < awake) sun.shadow.needsUpdate = true;   // still objects keep their shadow
  if (!hush) draw(); cam.position.set(0, -Math.sin(c.rx) * c.z, Math.cos(c.rx) * c.z); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); overlay();
 }

 // ---- begin
 measure(); arrange(true); wake();
 // draw everything once while the scene is still hidden, from the real viewpoint and petals included, so nothing stutters later
 for (let i = 0; i < fall.count; i++) { D3.position.set(0, 0, 3); D3.updateMatrix(); fall.put(i, D3.matrix); }
 for (const b of bodies) if (b.o) { b.o.position.set(b.p.x, b.p.y, b.p.z); b.o.scale.setScalar(b.p.s); }
 cam.position.set(0, 0, B.cam.p.z); cam.lookAt(0, 0, 0); fall.visible = true;
 for (const t of [...Object.values(prints).map(p => p.t), ...plates.map(o => o.t)]) gl.initTexture(t);
 // the browser prepares the materials in the background meanwhile, so the calligraphy is written without a hitch
 const shades = new THREE.Scene(); scene.traverse(o => { if (o.customDepthMaterial) { shades.add(new THREE.Mesh(o.geometry, o.customDepthMaterial)); } });
 const paper = new THREE.WebGLRenderTarget(4, 4); await gl.compileAsync(scene, cam); gl.setRenderTarget(paper); const made = gl.compileAsync(shades, cam); gl.setRenderTarget(null); await made; paper.dispose();
 // a short unseen rehearsal with falling petals: graphics drivers stall while they tune themselves, better now than on stage.
 // each frame is read back, which waits until it is really drawn: merely queued frames left Intel graphics to freeze for a second or two during the opening
 for (let f = 0, t = performance.now(); f < 30 && (f < 3 || performance.now() - t < 2500); f++) {
  const k = f / 30; for (let i = 0; i < fall.count; i++) { D3.position.set((i / 15 - .5) * 11, ((i * 7 % 16) / 15 - .5) * 20, .12 + 20 * (1 - k)); D3.rotation.set(i + k * 5, i * 2 + k * 4, i); D3.scale.setScalar(.8); D3.updateMatrix(); fall.put(i, D3.matrix); }
  env.setFlap(f < 2 ? 1 : 1 - k, 0); gl.render(scene, cam); const c = gl.getContext(); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, new Uint8Array(4)); await new Promise(r => setTimeout(r, 4));
 }
 env.setFlap(.014, 0);
 fall.visible = false;
 // the bismillah gives way to the bare table; the envelope then comes in once, from outside the picture
 const post = [B.env, B.main]; cards.forEach(c => { c.visible = false; }); lower(0); if (!calm) { Object.assign(B.env.p, { y: L.intro.y - L.intro.Vh * 1.02, z: 7, rz: -.14 }); post.forEach(b => { b.o.visible = false; }); }
 { const c = B.cam.p; cam.position.set(0, -Math.sin(c.rx) * c.z, Math.cos(c.rx) * c.z); cam.lookAt(0, 0, 0); gl.render(scene, cam); post.forEach(b => { b.o.visible = true; }); }
 canvas.addEventListener('webglcontextrestored', () => { scene.environment = room(gl); wake(); });   // phones may drop the picture in the background
 addEventListener('resize', () => { arrange(true); sync(); });
 document.addEventListener('visibilitychange', () => { last = performance.now(); });
 await new Promise(r => setTimeout(r, calm ? 0 : Math.max(0, 2600 - (performance.now() - began))));
 root.classList.add('shown'); $('#begin').classList.add('gone');
 await new Promise(r => setTimeout(r, calm ? 0 : 450)); last = performance.now(); requestAnimationFrame(frame);
 wait(2.1).then(open);   // it lies there closed just long enough to be seen, then opens by itself
 if (manual) window.__inv = { get view() { return view; }, get turned() { return turned; }, prints, step(sec) { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { hush = i < n - 1; last = 0; frame(1000 / 30); } last = 0; return clock; }, tick(sec) { hush = true; vt = Math.max(vt, last) + sec * 1000; frame(vt); }, open, B, plates, L: () => L, get opened() { return opened; }, get shown() { return shown; }, U, scene, gl, cam, sun, main, env, cards, get clock() { return clock; } };
}
