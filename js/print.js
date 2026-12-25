// Prints the HTML cards into textures. Like a real press there are three passes:
// red = plum ink, green = gold foil, blue = pressed into the paper without ink.
export const W = 360, H = 503;   // the cards; buttons bring their own size
const INK = '#f00', FOIL = '#0f0', PRESS = '#00f', BARE = '#0ff';
let bism;

const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export async function prepare() {
 const [i] = await Promise.all([picture('bismillah.png'), document.fonts.load('40px Script', 'Mohammad & Nur'), document.fonts.load('20px Roman', 'Château 23')]);
 bism = document.createElement('canvas'); bism.width = i.width; bism.height = i.height;
 const c = bism.getContext('2d'); c.drawImage(i, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = INK; c.fillRect(0, 0, i.width, i.height);
}

function text(c, node, o, el) {
 const cs = getComputedStyle(el), s = node.data, range = document.createRange();
 c.font = `${cs.fontSize} ${cs.fontFamily}`; c.textBaseline = 'alphabetic';
 const up = c.measureText('x').fontBoundingBoxAscent;
 let run = '', x = 0, y = 0;
 const end = right => {
  const t = run.trimEnd(); run = ''; if (!t) return;
  c.fillText(t, x, y + up);
  if (cs.textDecorationLine === 'underline') { const w = c.measureText(t).width; c.fillRect(x, y + up + 3, w, .8); }
 };
 for (let i = 0; i < s.length; i++) {
  range.setStart(node, i); range.setEnd(node, i + 1);
  const r = range.getClientRects()[0];
  if (!r || (!r.width && /\s/.test(s[i]))) continue;
  const rx = r.left - o.left, ry = r.top - o.top;
  if (run && Math.abs(ry - y) > 3) end();
  if (!run) { if (/\s/.test(s[i])) continue; x = rx; y = ry; }
  run += /\s/.test(s[i]) ? ' ' : s[i];
 }
 end();
}

const line = (c, x, y, w, h) => c.fillRect(x, y, w, h);
const frame = (c, i, w, W, H) => { c.lineWidth = w; c.strokeStyle = FOIL; c.strokeRect(i, i, W - 2 * i, H - 2 * i); };

/** draws one sheet or button; returns where the handwritten names go, as fractions of the card */
export function print(sheet, cv, k) {
 const keep = sheet.style.transform; sheet.style.transform = 'none';
 const o = sheet.getBoundingClientRect(), W = o.width, H = o.height, plate = sheet.classList.contains('plate'), c = cv.getContext('2d', { willReadFrequently: false });
 if (cv.width !== Math.round(W * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
 c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
 c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'lighter';
 if (plate) { c.fillStyle = INK; c.fillRect(0, 0, W, H); frame(c, 6.5, 1.6, W, H); }
 else { frame(c, 10.5, 1.7, W, H); frame(c, 14.6, .7, W, H); }
 let names = null;
 const walk = (el, ink) => {
  const b = el.getBoundingClientRect(), x = b.left - o.left, y = b.top - o.top, w = b.width, h = b.height, kind = el.dataset.print;
  if (kind === 'names') { names = [x / W, 1 - (y + h) / H, w / W, h / H]; return; }
  if (kind === 'bismillah') { c.drawImage(bism, x, y, w, h); return; }
  if (kind === 'press') { c.fillStyle = PRESS; c.fillRect(x, y, w, h); }
  if (kind === 'hoops') {
   c.strokeStyle = FOIL; const r = w / 2, X = x + r, Y = y + r;
   c.lineWidth = 2.5; c.beginPath(); c.arc(X, Y, r - 2, 0, 7); c.stroke();
   c.lineWidth = 1.2; c.beginPath(); c.arc(X + 2.6, Y - 2.2, r - 7.5, 0, 7); c.stroke();
  }
  if (el.classList.contains('side')) { c.fillStyle = FOIL; line(c, x, y, w, 1.5); line(c, x, y + h - 1.5, w, 1.5); }
  if (el.tagName === 'HEADER') { c.fillStyle = FOIL; line(c, 20, y + h + 2, W - 40, 1.3); }
  if (el.classList.contains('quiet')) { c.strokeStyle = FOIL; c.lineWidth = 1.5; c.strokeRect(x + .75, y + .75, w - 1.5, h - 1.5); }
  if (el.classList.contains('label')) {   // a solid plum panel, foil edge, the words left as bare paper
   c.fillStyle = INK; c.fillRect(x, y, w, h);
   const i = el.classList.contains('copy') ? 2.5 : 3.5; c.strokeStyle = FOIL; c.lineWidth = 1.3; c.strokeRect(x + i, y + i, w - 2 * i, h - 2 * i); ink = BARE;
  }
  for (const n of el.childNodes) {
   if (n.nodeType === 1) walk(n, ink);
   else if (n.nodeType === 3 && n.data.trim()) {
    c.fillStyle = ink; c.globalCompositeOperation = ink === BARE ? 'multiply' : 'lighter'; text(c, n, o, el); c.globalCompositeOperation = 'lighter';
   }
  }
 };
 walk(sheet, plate ? BARE : INK); sheet.style.transform = keep;
 return names;
}

/** the envelope lining: plum paper with an eight-pointed star lattice in foil, running unbroken over the fold */
export function lining(size, below, outline, k) {
 const cv = document.createElement('canvas'); cv.width = size[0] * k; cv.height = size[1] * k;
 const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
 c.setTransform(k, 0, 0, -k, size[0] / 2 * k, cv.height - below * k);
 c.save(); c.beginPath(); const e = outline(.5);
 c.moveTo(-size[0] / 2 + .12, -below); c.lineTo(-e[0][0], -.02); for (const [x, y] of e) c.lineTo(-x, y); for (const [x, y] of [...e].reverse()) c.lineTo(x, y); c.lineTo(size[0] / 2 - .12, -below); c.closePath();
 c.fillStyle = INK; c.fill(); c.clip(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = c.fillStyle = FOIL; c.lineWidth = .05; c.lineJoin = 'miter';
 const d = 1.56, R = d / 2;
 for (let i = -6; i <= 6; i++) for (let j = -6; j <= 9; j++) {
  const X = i * d, Y = j * d; c.beginPath();
  for (let a = 0; a <= 16; a++) { const r = a % 2 ? R * .765 : R, t = a * Math.PI / 8; c.lineTo(X + r * Math.cos(t), Y + r * Math.sin(t)); } c.stroke();
  c.beginPath(); for (let a = 0; a <= 16; a++) { const r = a % 2 ? .13 : .25, t = a * Math.PI / 8; c.lineTo(X + r * Math.cos(t), Y + r * Math.sin(t)); } c.fill();
 }
 c.restore(); return cv;
}
/** the outside of the flap: a single foil line that follows the edge */
export function flapFront(size, below, outline, k) {
 const cv = document.createElement('canvas'); cv.width = size[0] * k; cv.height = size[1] * k;
 const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.setTransform(k, 0, 0, -k, size[0] / 2 * k, cv.height - below * k);
 for (const [i, w] of [[.42, .062], [.58, .026]]) { const e = outline(i); c.strokeStyle = FOIL; c.lineWidth = w; c.beginPath(); c.moveTo(-e[0][0] + .15, i * .8); for (const [x, y] of e) if (y > i * .8) c.lineTo(-x, y); for (const [x, y] of [...e].reverse()) if (y > i * .8) c.lineTo(x, y); c.closePath(); c.stroke(); }
 return cv;
}

/** soft shade where one fold of the envelope lies over another */
export function crease(size, lines, k) {
 const cv = document.createElement('canvas'); cv.width = size[0] * k; cv.height = size[1] * k; const c = cv.getContext('2d');
 c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.setTransform(k, 0, 0, -k, cv.width / 2, cv.height / 2); c.globalCompositeOperation = 'lighter'; c.lineJoin = c.lineCap = 'round';
 for (const { pts, w, a } of lines) for (let i = 1; i <= 16; i++) { c.strokeStyle = `rgba(255,0,0,${a / 16})`; c.lineWidth = w * (i / 16) ** 1.7 * 2; c.beginPath(); pts.forEach(([x, y], j) => j ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }
 return cv;
}
