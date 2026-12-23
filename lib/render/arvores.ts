// Árvores do campo: tronco torto com raízes, galhos que se dividem e folhas presas nas pontas. O mesmo esqueleto gera três níveis de detalhe,
// e por isso a árvore não muda de forma quando a câmera se afasta. Quando a copa queima, o que sobra são os galhos.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Rng, clamp, smooth } from "../sim/rng";

const V = THREE.Vector3;
interface Galho { p: THREE.Vector3[]; r: number[]; n: number }
interface Forma { h: number; k: number; el: number; l: number; torto: number; copa: number }
/** Copa redonda, copa em guarda-chuva, árvore alta e estreita, árvore rala e inclinada. */
const FORMAS: Forma[] = [{ h: 2.5, k: 4, el: 0.75, l: 1.9, torto: 0.07, copa: 1 }, { h: 2.7, k: 5, el: 0.42, l: 2.4, torto: 0.1, copa: 0.92 }, { h: 3.1, k: 4, el: 1.02, l: 2, torto: 0.05, copa: 1.02 }, { h: 2.3, k: 3, el: 0.68, l: 2.3, torto: 0.26, copa: 0.8 }];
export const VARIANTES = FORMAS.length;

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Casca: sulcos compridos e placas, que se repetem sem emenda. */
export const cascaTex = () => { const t = canvasTex(128, 256, (c) => {
  const r = new Rng(77); c.fillStyle = "#7b6b59"; c.fillRect(0, 0, 128, 256); c.lineCap = "round";
  for (let i = 0; i < 520; i++) { const x = r.range(0, 128), y = r.range(0, 256), l = r.range(14, 62), d = r.range(-5, 5), e = r.next() < 0.5, v = e ? r.range(38, 70) : r.range(120, 168); c.strokeStyle = `rgba(${v},${v * 0.88},${v * 0.74},${e ? 0.75 : 0.45})`; c.lineWidth = r.range(0.8, e ? 3.4 : 2.4); for (const a of [-128, 0, 128]) for (const b of [-256, 0, 256]) { c.beginPath(); c.moveTo(x + a, y + b); c.quadraticCurveTo(x + a + d, y + b + l / 2, x + a + d * 0.3, y + b + l); c.stroke(); } }
}); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
/** Ramo com folhas de verdade: talo, nervura e pontas que saem do contorno. */
export const ramoTex = () => canvasTex(512, 512, (c) => {
  const r = new Rng(42);
  for (let q = 0; q < 25; q++) { // raminhos soltos, cada um com seu rumo: não há centro que denuncie o cartão
    const a = r.range(0, 6.283), L = r.range(90, 165), m = Math.sqrt(r.next()) * 150, w0 = r.range(0, 6.283), x0 = 256 + Math.cos(w0) * m - Math.cos(a) * L * 0.5, y0 = 256 + Math.sin(w0) * m - Math.sin(a) * L * 0.5, k = r.range(-0.6, 0.6);
    c.strokeStyle = "#5d5136"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x0, y0); for (let d = 0; d <= L; d += 12) c.lineTo(x0 + Math.cos(a + k * (d / L)) * d, y0 + Math.sin(a + k * (d / L)) * d); c.stroke();
    for (let d = 8; d <= L; d += 13) for (const s of d > L - 13 ? [0] : [-1, 1]) {
      const w = a + k * (d / L), x = x0 + Math.cos(w) * d, y = y0 + Math.sin(w) * d; if (Math.hypot(x - 256, y - 256) > 226) continue; const l = r.range(22, 36), luz = r.range(30, 46) + (q / 25) * 14; c.save(); c.translate(x, y); c.rotate(w + s * r.range(0.6, 1.15)); c.fillStyle = `hsl(${r.range(70, 98)} ${r.range(28, 46)}% ${luz}%)`;
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(l * 0.3, -l * 0.34, l * 0.72, -l * 0.26, l, 0); c.bezierCurveTo(l * 0.72, l * 0.26, l * 0.3, l * 0.34, 0, 0); c.fill(); c.strokeStyle = `hsl(75 30% ${luz + 12}%)`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.9, 0); c.stroke(); c.restore();
    }
  }
});
/** Folha de yataí: uma pena comprida, de folíolos finos dos dois lados do talo. */
export const penaTex = () => canvasTex(256, 512, (c) => {
  const r = new Rng(5); c.lineCap = "round";
  for (let y = 470; y > 14; y -= 11.5) { const t = 1 - y / 512, L = 118 * Math.sin(Math.min(1, t * 1.02 + 0.13) * Math.PI * 0.93) + 8; for (const k of [-1, 1]) { const l = r.range(40, 60), a = L * r.range(0.86, 1), sobe = a * r.range(0.42, 0.6); c.fillStyle = `hsl(${r.range(84, 118)} ${r.range(12, 24)}% ${l}%)`; c.beginPath(); c.moveTo(128, y + 3); c.quadraticCurveTo(128 + k * a * 0.55, y - sobe * 0.55 + 3.4, 128 + k * a, y - sobe); c.quadraticCurveTo(128 + k * a * 0.45, y - sobe * 0.55 - 3.4, 128, y - 3); c.fill(); } }
  c.strokeStyle = "#8f8a5e"; c.lineWidth = 8; c.beginPath(); c.moveTo(128, 512); c.lineTo(128, 250); c.stroke(); c.lineWidth = 4; c.lineTo(128, 12); c.stroke();
});

function esqueleto(v: number) {
  const f = FORMAS[v], r = new Rng(300 + v * 17), G: Galho[] = [], pontas: THREE.Vector3[] = [], rumo = r.range(0, 6.28);
  const cresce = (o: THREE.Vector3, d: THREE.Vector3, L: number, r0: number, r1: number, n: number, q: number, sobe: number) => { const p = [o.clone()], R = [r0], c = o.clone(), u = d.clone(); for (let i = 1; i <= q; i++) { const j = n ? 0.2 : 0.09; u.x += r.range(-j, j); u.z += r.range(-j, j); u.y += sobe + r.range(-0.12, 0.12); u.normalize(); c.addScaledVector(u, L / q); p.push(c.clone()); R.push(r0 + (r1 - r0) * (i / q)); } const g = { p, r: R, n }; G.push(g); return { g, u }; };
  const em = (g: Galho, t: number) => { const k = Math.min(g.p.length - 2, Math.floor(t * (g.p.length - 1))), e = t * (g.p.length - 1) - k; return { o: g.p[k].clone().lerp(g.p[k + 1], e), r: g.r[k] + (g.r[k + 1] - g.r[k]) * e }; };
  const T = cresce(new V(0, -0.25, 0), new V(Math.cos(rumo) * f.torto, 1, Math.sin(rumo) * f.torto), f.h + 0.25, 0.24, 0.17, 0, 8, 0.05).g;
  for (let i = 0; i < f.k; i++) {
    const s = i ? em(T, r.range(0.74, 0.97)) : em(T, 1), a = rumo + i * 2.4 + r.range(-0.3, 0.3), el = f.el * r.range(0.8, 1.25) + (i ? 0 : 0.35), d = new V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), B = cresce(s.o, d, f.l * r.range(0.85, 1.15), s.r * 0.72, 0.05, 1, 6, 0.07);
    pontas.push(B.g.p.at(-1)!);
    for (const t of [0.42, 0.62, 0.8, 1]) {
      const b = em(B.g, t), w = r.range(0, 6.28), e = new V(d.x * 0.8 + Math.cos(w) * 0.8, 0.45 + r.range(-0.2, 0.35), d.z * 0.8 + Math.sin(w) * 0.8).normalize(), S = cresce(b.o, e, r.range(0.75, 1.25), b.r * 0.62, 0.016, 2, 4, 0.06); pontas.push(S.g.p.at(-1)!, S.g.p[3]);
      for (const y of [0.5, 0.8]) { const z = em(S.g, y), w2 = r.range(0, 6.28); cresce(z.o, new V(S.u.x + Math.cos(w2), S.u.y + r.range(-0.2, 0.6), S.u.z + Math.sin(w2)).normalize(), r.range(0.4, 0.75), z.r * 0.6, 0.006, 3, 3, 0.03); }
    }
  }
  return { G, pontas, f };
}
function tubo(g: Galho, lados: number, fino: boolean) {
  const P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], I: number[] = [], t = new V(), a = new V(), b = new V(), n = new V(); let v = 0; const m = g.p.length;
  for (let i = 0; i < m; i++) {
    t.subVectors(g.p[Math.min(m - 1, i + 1)], g.p[Math.max(0, i - 1)]).normalize(); a.set(1, 0, 0).addScaledVector(t, -t.x).normalize(); b.crossVectors(t, a); if (i) v += g.p[i].distanceTo(g.p[i - 1]);
    for (let k = 0; k <= lados; k++) {
      const w = ((k % lados) / lados) * 6.283; let R = g.r[i]; const y = g.p[i].y; if (!g.n) { const pe = Math.exp(-Math.max(0, y + 0.1) * 3.4); R *= 1 + pe * (0.55 + 0.55 * Math.max(0, Math.cos(w * 5 + 1))) + (fino ? 0.07 * Math.sin(w * 3 + y * 2.3) : 0); } // raízes
      n.set(0, 0, 0).addScaledVector(a, Math.cos(w)).addScaledVector(b, Math.sin(w)); P.push(g.p[i].x + n.x * R, g.p[i].y + n.y * R, g.p[i].z + n.z * R); N.push(n.x, n.y, n.z); U.push((k / lados) * (g.n ? 1 : 2), v * 0.55); const s = g.n ? 0.92 : 0.62 + 0.38 * smooth(-0.1, 0.9, y); C.push(s, s, s);
    }
  }
  const q = lados + 1; for (let i = 0; i < m - 1; i++) for (let k = 0; k < lados; k++) { const o = i * q + k; I.push(o, o + 1, o + q, o + 1, o + q + 1, o + q); }
  if (!g.n) { t.subVectors(g.p[0], g.p[1]).normalize(); const e = P.length / 3; for (let k = 0; k <= lados; k++) { P.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); N.push(t.x, t.y, t.z); U.push(k * 0.1, 0); C.push(1.5, 1.25, 0.9); } for (let k = 1; k < lados - 1; k++) I.push(e, e + k, e + k + 1); } // o corte, à vista quando a árvore tomba
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); o.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); o.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); o.setIndex(I); return o;
}
/** Cartões de folha em volta das pontas; a luz lê a copa como um volume. */
export function folhas(pontas: THREE.Vector3[], quantos: number, tam: number, solto: number, seed: number) {
  const r = new Rng(seed), c = new V(), P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], v = new V(), n = new V(), m = new THREE.Matrix4(), e = new THREE.Euler(); for (const p of pontas) c.add(p); c.divideScalar(pontas.length); let R = 0.1; for (const p of pontas) R = Math.max(R, p.distanceTo(c)); c.y -= R * 0.35;
  for (let i = 0; i < quantos; i++) {
    const p = pontas[(i * 7 + ((i / pontas.length) | 0)) % pontas.length], x = p.x + r.range(-solto, solto), y = p.y + r.range(-solto * 0.55, solto * 0.7), z = p.z + r.range(-solto, solto), s = tam * r.range(0.75, 1.25); n.set(x - c.x, y - c.y, z - c.z); const fora = clamp(n.length() / (R * 1.35), 0, 1); n.normalize();
    m.makeRotationFromEuler(e.set(r.range(-1.1, 1.1) - 0.9, r.range(0, 6.28), r.range(0, 6.28), "YXZ")); m.setPosition(x, y, z); const sh = (0.55 + 0.45 * fora) * (0.78 + 0.22 * clamp(n.y + 0.5, 0, 1)), k = r.range(0.88, 1.12);
    for (const [q, w] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set((q * s) / 2, (w * s) / 2, 0).applyMatrix4(m); P.push(v.x, v.y, v.z); N.push(n.x, n.y * 0.8 + 0.6, n.z); U.push((q + 1) / 2, (w + 1) / 2); C.push(sh * k, sh, sh * (2 - k)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.normalizeNormals(); return g;
}
/** Madeira e folhas da variante `v`, de perto (0) a longe (2). */
export function arvore(v: number) {
  const { G, pontas, f } = esqueleto(v), L = [[11, 7, 5, 3], [7, 5, 3, 0], [5, 3, 0, 0]], Q = [170, 74, 26], S = [0.98, 1.4, 2.25];
  return [0, 1, 2].map((d) => ({ pau: mergeGeometries(G.filter((g) => L[d][g.n]).map((g) => tubo(d === 2 ? { ...g, p: g.p.filter((_, i) => i % 2 === 0), r: g.r.filter((_, i) => i % 2 === 0) } : g, L[d][g.n], d === 0)))!, copa: folhas(pontas, Math.round(Q[d] * f.copa), S[d], d ? 0.42 : 0.5, 900 + v) }));
}
export function moita(v: number) {
  const r = new Rng(60 + v), pontas: THREE.Vector3[] = [], G: Galho[] = []; for (let i = 0; i < 7; i++) { const a = i * 2.4 + r.range(-0.3, 0.3), l = r.range(0.45, 1) * (v ? 0.8 : 1), y = r.range(0.5, 1.25) * (v ? 1.15 : 1), p = [new V(Math.cos(a) * 0.08, -0.1, Math.sin(a) * 0.08), new V(Math.cos(a) * l * 0.45, y * 0.55, Math.sin(a) * l * 0.45), new V(Math.cos(a) * l, y, Math.sin(a) * l)]; G.push({ p, r: [0.04, 0.026, 0.01], n: 1 }); pontas.push(p[2], p[1], new V(p[2].x * 0.5, p[2].y * 1.02, p[2].z * 0.5)); }
  return [0, 1, 2].map((d) => ({ pau: d < 2 ? mergeGeometries(G.map((g) => tubo(g, d ? 3 : 5, false)))! : null, copa: folhas(pontas, [62, 30, 11][d], [0.7, 0.95, 1.5][d], 0.28, 40 + v) }));
}
/** Yataí, a palmeira que dá nome ao palmar: estipe grosso e áspero, folhas em pena bem arqueadas e as velhas pendendo secas. */
export function palmeira() {
  const pau = (d: number) => { const p: THREE.Vector3[] = [], R: number[] = [], q = [26, 8, 3][d]; for (let i = 0; i <= q; i++) { const t = i / q; p.push(new V(Math.sin(t * 1.6) * 0.12, -0.2 + t * 4.3, Math.sin(t * 2.3) * 0.07)); R.push((0.25 - 0.06 * smooth(0, 0.5, t) + 0.05 * smooth(0.75, 1, t)) * (d ? 1 : i % 2 ? 1.09 : 0.93)); } return tubo({ p, r: R, n: 1 }, [10, 7, 4][d], false); };
  const copa = (d: number) => {
    const r = new Rng(8), gs: THREE.BufferGeometry[] = [], n = [30, 20, 11][d], q = [7, 4, 2][d], lados = d === 2 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const seca = i > n * 0.82, L = r.range(2.3, 2.9) * (seca ? 0.8 : 1), larg = [0.62, 0.72, 1.05][d], el = seca ? r.range(-0.75, -0.3) : 1.35 - (i / (n * 0.82)) * 1.35 + r.range(-0.12, 0.12), cai = seca ? 0.7 : r.range(1.35, 1.85), g = new THREE.PlaneGeometry(1, 1, lados, q), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), t = p.getY(k) + 0.5; let py = 0, pz = 0; for (let e = 0; e < 12; e++) { const a = el - cai * ((t * e) / 12) ** 1.25; py += (Math.sin(a) * L * t) / 12; pz += (Math.cos(a) * L * t) / 12; } p.setXYZ(k, x * larg * 1.9 * (0.75 + 0.25 * t), py + Math.abs(x) * larg * 0.55, pz); } // a folha sobe, arqueia e dobra em V no talo
      g.rotateY(i * 2.4 + r.range(-0.2, 0.2)); g.translate(0.12, 4.02 - (seca ? 0.12 : 0), 0.05); g.computeVertexNormals(); const N = g.attributes.normal, c = new Float32Array(N.count * 3);
      for (let k = 0; k < N.count; k++) { const nx = p.getX(k), ny = p.getY(k) - 3.3, nz = p.getZ(k), l = Math.hypot(nx, ny, nz) || 1; N.setXYZ(k, nx / l, ny / l + 0.25, nz / l); const m = 0.72 + 0.38 * smooth(0, 1.2, Math.hypot(nx, nz)); c.set(seca ? [1.15 * m, 0.84 * m, 0.52 * m] : [0.86 * m, 0.98 * m, 0.9 * m], k * 3); }
      g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.normalizeNormals(); gs.push(g);
    }
    return mergeGeometries(gs)!;
  };
  return [0, 1, 2].map((d) => ({ pau: pau(d), copa: copa(d) }));
}
/** Toco lascado, da altura de 1 m; o jogo o encolhe até a altura do corte. */
export function toco() { const g = new THREE.CylinderGeometry(0.17, 0.27, 1, 13, 5).translate(0, 0.5, 0), p = g.attributes.position, n = p.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), d = Math.hypot(x, z), top = y > 0.98, h = Math.abs(Math.sin(Math.round(a * 2.07) * 12.9898) * 43758.5) % 1; if (top) p.setY(i, d < 0.02 ? 0.72 : 0.78 + h * 0.75); else p.setXYZ(i, x * (1 + 0.6 * Math.exp(-y * 5) * Math.max(0, Math.cos(a * 5))), y, z * (1 + 0.6 * Math.exp(-y * 5) * Math.max(0, Math.cos(a * 5)))); const k = top ? 2 : 0.9; c.set([k, k * 0.86, k * 0.62], i * 3); } g.computeVertexNormals(); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; }
