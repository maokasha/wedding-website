import * as THREE from '../vendor/three.module.min.js';
import { paper, linen, wax, plate, bentDepth, flapDepth } from './materials.js';
import { lining, flapFront, crease } from './print.js';

// sizes in centimetres
export const EW = 13.4, EH = 19, CW = 12.6, CH = 17.6, T = .03;
const V = new THREE.Vector3(), LAV = '#bda7e6';

const canvasTexture = (cv, aniso) => { const t = new THREE.CanvasTexture(cv); t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
export { canvasTexture };

/** a card with a printed front, optionally a printed back, and gilded edges */
export function card(front, back, opts = {}) {
 const g = new THREE.BoxGeometry(CW, CH, T, 1, 24, 1), edge = new THREE.MeshStandardMaterial({ color: '#efe0bd', roughness: .9 });
 const f = paper({ print: front, size: [CW, CH], ...opts }), b = paper({ print: back, size: [CW, CH] });
 b.u.uBend = f.u.uBend; b.u.uFrom = f.u.uFrom;
 const m = new THREE.Mesh(g, [edge, edge, edge, edge, f, b]); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = bentDepth(f.u.uBend, f.u.uFrom);
 const o = new THREE.Group(); o.add(m); o.front = f.u; o.back = b.u; return o;
}

/** a thick plate with softened edges that can be pressed */
export const PT = .30;
export function plaque(print) {
 const f = paper({ print, size: [1, 1], grain: .8 }), m = new THREE.Mesh(new THREE.BufferGeometry(), f), o = new THREE.Group(); m.castShadow = m.receiveShadow = true; o.add(m); o.front = f.u;
 o.fit = (w, h) => {
  const b = .055, r = .16, x = w / 2 - b, y = h / 2 - b, s = new THREE.Shape(); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: PT - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 6 }); g.translate(0, 0, b);
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5);
  m.geometry.dispose(); m.geometry = g; f.u.uSize.value.set(w, h); o.w = w; o.h = h;
 };
 return o;
}

function panel(points, z, mat, r = 0) {
 const s = new THREE.Shape(); points.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath();
 const g = new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelThickness: .012, bevelSize: .014, bevelSegments: 2, curveSegments: 12 });
 const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / EW + .5, p.getY(i) / EH + .5);
 const m = new THREE.Mesh(g, mat); m.position.z = z; m.castShadow = m.receiveShadow = true; return m;
}

// the pointed flap: straight sides, softly rounded tip
const TIP = 11.2, HALF = EW / 2 - .01, AL = Math.atan(HALF / TIP), RT = 1.5;
export const FL = TIP - RT / Math.sin(AL) + RT;
const half = (y, inset = 0) => {   // half width at distance y from the fold
 const yc = TIP - RT / Math.sin(AL), r = Math.max(RT - inset, .05), yt = yc + r * Math.sin(AL);
 if (y <= yt) return (TIP - y) * Math.tan(AL) - inset / Math.cos(AL);
 return Math.sqrt(Math.max(0, r * r - (y - yc) ** 2));
};
const outline = inset => { const yc = TIP - RT / Math.sin(AL), end = yc + Math.max(RT - inset, .05), a = []; for (let i = 0; i <= 60; i++) { const y = end * (1 - (1 - i / 60) ** 1.6); a.push([half(y, inset), y]); } return a; };

export function envelope(waxMaps, aniso) {
 const g = new THREE.Group(), body = paper({ stock: LAV, size: [EW, EH], puff: .16, grain: 1.5 });
 const w = EW / 2, h = EH / 2;
 g.add(panel([[-w, -h], [w, -h], [w, h], [-w, h]], 0, body));
 const below = 7, size = [EW, below + FL + .3], line = canvasTexture(lining(size, below, outline, 72), aniso), front = canvasTexture(flapFront(size, below, outline, 72), aniso);
 // the lining behind the cards
 const lg = new THREE.PlaneGeometry(EW - .24, below); lg.translate(0, h - below / 2 - .02, .052);
 { const p = lg.attributes.position, uv = lg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / size[0] + .5, (p.getY(i) - h + below) / size[1]); }
 const lm = new THREE.Mesh(lg, paper({ stock: LAV, print: line, size, ink: '#4c2391' })); lm.receiveShadow = true; g.add(lm);
 // pocket: two side flaps with the bottom flap folded over them, each catching the light at its own angle
 const tip = [], al = Math.atan(w / (6.4 + h)), r = 1.35; for (let i = 0; i <= 18; i++) { const t = al + (Math.PI - 2 * al) * i / 18; tip.push([r * Math.cos(t), 6.4 - r / Math.sin(al) + r * Math.sin(t)]); }
 const seam = [[w, -h], ...tip, [-w, -h]], es = [EW, EH], shade = canvasTexture(crease(es, [{ pts: seam.map(([x, y]) => [x + .10, y - .06]), w: 1.0, a: .55 }, { pts: seam, w: .22, a: .5 }], 40), aniso);
 const fold = (tilt, print, ink = '#7d5fb4') => paper({ stock: LAV, size: es, puff: .10, grain: 1.5, tilt, print, ink });
 const edge = canvasTexture(crease(es, [{ pts: [[-w, -h], [w, -h]], w: .5, a: .3 }], 40), aniso);
 g.add(panel([[-w, h], [-w, -h], [.5, 3.3], [.35, 4.05]], .42, fold([-.10, .0], shade)), panel([[w, h], [-.35, 4.05], [-.5, 3.3], [w, -h]], .47, fold([.13, .0], shade)));
 g.add(panel([[-w, -h], [w, -h], ...tip], .57, fold([0, .05], edge)));

 // the flap bends as it opens
 const nv = 44, nu = 16, flat = [], uvs = [], idx = [];
 for (let j = 0; j <= nv; j++) { const y = FL * (1 - (1 - j / nv) ** 1.5); for (let i = 0; i <= nu; i++) { const x = (i / nu * 2 - 1) * half(y); flat.push([x, y]); uvs.push(x / size[0] + .5, (y + below) / size[1]); } }
 for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
 const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(flat.flatMap(([x, y]) => [x, y, 0]), 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(flat.flatMap(() => [0, 0, 1]), 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); fg.setIndex(idx);
 const pose = { value: new THREE.Vector4(0, 0, 0, FL) }, make = o => { const m = new THREE.Mesh(fg, paper({ stock: LAV, size, flap: pose, ...o })); m.receiveShadow = true; m.frustumCulled = false; return m; };
 const outer = make({ print: front, grain: 1.5, skin: .015 }), inner = make({ print: line, ink: '#4c2391', side: THREE.BackSide, skin: -.015 });
 outer.castShadow = true; outer.material.shadowSide = THREE.DoubleSide; outer.customDepthMaterial = flapDepth(pose, .015);
 const flap = new THREE.Group(); flap.position.set(0, h, .73); flap.add(outer, inner); g.add(flap);

 const seal = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 4.3, 72, 72), wax(...waxMaps)); seal.castShadow = seal.receiveShadow = true;
 seal.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: waxMaps[0], alphaTest: .5, displacementMap: waxMaps[1], displacementScale: .46 });
 const holder = new THREE.Group(); holder.add(seal); flap.add(holder);

 const ys = [], zs = [], an = [];
 /** open: 0 closed .. 1 lying open; curl: extra bend along its length */
 g.setFlap = (open, curl) => {
  const N = 60, d = FL / N; let y = 0, z = 0;
  for (let i = 0; i <= N; i++) { const s = i / N, t = open * Math.PI + curl * (s - .35) * (1 - Math.exp(-s * 9)); an[i] = t; ys[i] = y; zs[i] = z; y -= Math.cos(t) * d; z += Math.sin(t) * d; }
  const at = s => { const f = Math.min(N - 1e-4, s / FL * N), i = f | 0, k = f - i; return [ys[i] + (ys[i + 1] - ys[i]) * k, zs[i] + (zs[i + 1] - zs[i]) * k, an[i] + (an[i + 1] - an[i]) * k]; };
  const drop = -.69 * Math.min(1, Math.max(0, open * 2 - 1)); pose.value.set(open, curl, drop, FL);
  const [sy, sz, t] = at(FL - .75); holder.position.set(0, sy + Math.sin(t) * .02, sz + Math.cos(t) * .02 + drop); holder.rotation.x = -t; holder.visible = open < .8;
 };
 g.setFlap(.014, 0); g.seal = seal; return g;
}

export function flower(tex, w) {
 const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w), plate(tex)); m.castShadow = m.receiveShadow = true;
 m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .55 }); return m;
}

export function table(tex) {
 const n = 150, S = 100, g = new THREE.PlaneGeometry(S, S, n, n), p = g.attributes.position, N = g.attributes.normal;
 // gentle folds in the cloth
 const f = (x, y) => { const a = x * .11 + 1.7 * Math.sin(y * .06 + .5), b = x * .05 - y * .13 + 1.3 * Math.sin(x * .07 + 2); return .62 * Math.pow(.5 + .5 * Math.sin(a * 2.1 + 1), 4) + .5 * Math.pow(.5 + .5 * Math.sin(b * 1.7), 5) + .12 * Math.sin(x * .5 + y * .33); };
 for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), e = .25; V.set(-(f(x + e, y) - f(x - e, y)) / (2 * e), -(f(x, y + e) - f(x, y - e)) / (2 * e), 1).normalize(); N.setXYZ(i, V.x, V.y, V.z); }
 const m = new THREE.Mesh(g, linen(tex)); m.receiveShadow = true; return m;
}

/** loose petals that drift down once and stay where they land. */
export function petals(n, tints) {
 const nu = 6, nv = 9, pos = [], col = [], idx = [], a = new THREE.Color('#8f62d2'), b = new THREE.Color('#dcc2f6'), c = new THREE.Color();
 for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = i / nu * 2 - 1, w = .52 * (1 - (1 - v) ** 2.2 * .8) * Math.sqrt(1 - Math.max(0, (v - .5) / .5) ** 2.3 * .97); pos.push(u * w, v * 1.25 - .6, .34 * (u * w) ** 2 + .3 * (v - .45) ** 2 + .03 * Math.sin(u * 5 + v * 4)); c.copy(a).lerp(b, v ** .8); col.push(c.r, c.g, c.b); }
 for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; idx.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); }
 const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
 const uv = new Float32Array(pos.length / 3 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[2 * i] = pos[3 * i] / 4; uv[2 * i + 1] = pos[3 * i + 1] / 4; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
 const mat = paper({ stock: '#ffffff', size: [4, 4], side: THREE.DoubleSide, grain: .4 }); mat.vertexColors = true; mat.roughness = .7;
 const o = new THREE.Group(), mats = tints.map(c => { const t = mat.clone(); t.onBeforeCompile = mat.onBeforeCompile; t.color.set(c); return t; });
 for (let i = 0; i < n; i++) { const p = new THREE.Mesh(g, mats[i % mats.length]); p.matrixAutoUpdate = false; p.castShadow = p.receiveShadow = true; o.add(p); }
 o.count = n; o.visible = false; o.put = (i, m) => { o.children[i].matrix.copy(m); o.children[i].matrixWorldNeedsUpdate = true; }; return o;
}
