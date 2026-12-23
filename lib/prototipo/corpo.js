// Protótipo do novo soldado. O corpo e a roupa são superfícies contínuas tiradas de campos de distância (SDF):
// as partes se fundem em vez de se encostar. Correias são traçadas em volta dessa superfície, por isso assentam no corpo.
// Tudo nasce na pose de repouso, ganha pesos por osso e só depois é dobrado, como será no jogo.
// Medidas do esqueleto iguais às de lib/render/soldiers.ts. Origem no quadril, +y para cima, +z para a frente.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const TH = 0.45, SH = 0.46, UA = 0.29, FA = 0.28, SOLE = 0.945;
const { hypot, max, min, abs, sin, cos, PI, exp, sqrt, pow } = Math;
export const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], len: (a) => hypot(...a), mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- campos de distância ----------
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
let capT = 0; // posição ao longo da última cápsula
const cap = (x, y, z, a, b, r1, r2) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = capT = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return hypot(px - bx * t, py - by * t, pz - bz * t) - (r1 + (r2 - r1) * t);
};
const ell = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = hypot(a, b, d), g = hypot(a / r[0], b / r[1], d / r[2]); return g < 1e-9 ? -min(...r) : k * (k - 1) / g; };
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const noise = (x, y, z) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ss(0, 1, x - i), v = ss(0, 1, y - j), w = ss(0, 1, z - k), l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
};
/** Tronco como pilha de cortes ovais: linhas [y, meia largura, meia profundidade, centro z]. */
const stack = (T) => (x, y, z) => {
  const n = T.length, yy = clamp(y, T[0][0], T[n - 1][0]); let i = 0; while (i < n - 2 && yy > T[i + 1][0]) i++;
  const A = T[i], B = T[i + 1], t = ss(0, 1, (yy - A[0]) / (B[0] - A[0])) * 0.5 + (yy - A[0]) / (B[0] - A[0]) * 0.5, a = A[1] + (B[1] - A[1]) * t, b = A[2] + (B[2] - A[2]) * t, c = A[3] + (B[3] - A[3]) * t;
  const r = pow(pow(abs(x / a), 2.3) + pow(abs((z - c) / b), 2.3), 1 / 2.3); return max((r - 1) * min(a, b), abs(y - yy) > 0 ? abs(y - yy) : -1);
};

// ---------- da função para a malha (surface nets) ----------
export function nets(f, lo, hi, h) {
  const N = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h / 4) * 4 + 1), [nx, ny, nz] = N, val = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k), done = new Uint8Array(nx * ny * nz);
  for (let K = 0; K < nz - 1; K += 4) for (let J = 0; J < ny - 1; J += 4) for (let I = 0; I < nx - 1; I += 4) {
    const c = f(lo[0] + (I + 2) * h, lo[1] + (J + 2) * h, lo[2] + (K + 2) * h), far = abs(c) > h * 9;
    for (let k = K; k <= K + 4; k++) for (let j = J; j <= J + 4; j++) for (let i = I; i <= I + 4; i++) { const q = id(i, j, k); if (done[q] === 2) continue; if (far) { if (!done[q]) { val[q] = c; done[q] = 1; } } else { val[q] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); done[q] = 2; } }
  }
  const vi = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], g = [0, 0, 0], e = h * 0.4;
  const grad = (x, y, z) => { g[0] = f(x + e, y, z) - f(x - e, y, z); g[1] = f(x, y + e, z) - f(x, y - e, z); g[2] = f(x, y, z + e) - f(x, y, z - e); const l = hypot(g[0], g[1], g[2]) || 1; g[0] /= l; g[1] /= l; g[2] /= l; return l / (2 * e); };
  const nor = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) if (val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) m++; if (!m || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0; for (let c = 0; c < 8; c++) for (const b of [1, 2, 4]) if (!(c & b)) { const d = c | b, u = val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))], v = val[id(i + (d & 1), j + ((d >> 1) & 1), k + (d >> 2))]; if ((u < 0) !== (v < 0)) { const t = u / (u - v); sx += (c & 1) + (b === 1 ? t : 0); sy += ((c >> 1) & 1) + (b === 2 ? t : 0); sz += (c >> 2) + (b === 4 ? t : 0); n++; } }
    let x = lo[0] + (i + sx / n) * h, y = lo[1] + (j + sy / n) * h, z = lo[2] + (k + sz / n) * h; // primeira normal tirada dos cantos da célula, que já estão calculados; a definitiva vem depois de assentar o ponto
    const cv = (c) => val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; g[0] = cv(1) + cv(3) + cv(5) + cv(7) - cv(0) - cv(2) - cv(4) - cv(6); g[1] = cv(2) + cv(3) + cv(6) + cv(7) - cv(0) - cv(1) - cv(4) - cv(5); g[2] = cv(4) + cv(5) + cv(6) + cv(7) - cv(0) - cv(1) - cv(2) - cv(3); const gl = hypot(g[0], g[1], g[2]) || 1; g[0] /= gl; g[1] /= gl; g[2] /= gl;
    const s = max(gl / (4 * h), 0.5), d = clamp(f(x, y, z) / s, -h * 0.5, h * 0.5); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; grad(x, y, z);
    vi[id(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(g[0], g[1], g[2]);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[id(i, j, k)] < 0;
    if (s !== val[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], !s);
    if (s !== val[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], !s);
    if (s !== val[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], !s);
  }
  return { pos, nor, idx };
}
/** Caminha de fora para dentro até tocar a superfície. */
export const trace = (f, o, d, L = 0.5) => { let t = 0; for (let i = 0; i < 90; i++) { const q = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (q < 0.0004) break; t += max(q * 0.6, 0.0006); if (t > L) return null; } return V.add(o, d, t); };

// ---------- esqueleto ----------
export const B = { hip: 0, torso: 1, head: 2, uaL: 3, faL: 4, haL: 5, uaR: 6, faR: 7, haR: 8, thL: 9, shL: 10, ftL: 11, thR: 12, shR: 13, ftR: 14 };
const AR = 0.46, ARM = (d) => [sin(AR) * d, -cos(AR), 0];
export const REST = (() => {
  const r = {}; for (const e of [0, 1]) { const d = e ? 1 : -1, n = e ? "R" : "L", s = [0.185 * d, 0.47, -0.005], a = ARM(d), h = [0.095 * d, -0.02, 0]; r["sh" + n] = s; r["el" + n] = V.add(s, a, UA); r["ha" + n] = V.add(s, a, UA + FA); r["hp" + n] = h; r["kn" + n] = [0.1 * d, -0.02 - TH, 0.006]; r["an" + n] = [0.105 * d, -0.02 - TH - SH + 0.075, -0.012]; }
  return r;
})();
/** Referencial de um osso: X é o eixo em que a junta dobra, Y aponta de volta para o corpo. */
const basis = (o, X, Y) => { Y = V.unit(Y); X = V.unit(V.sub(X, V.mul(Y, V.dot(X, Y)))); return { o, X, Y, Z: V.cross(X, Y) }; };
const ID = { o: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, NECK = [0, 0.56, -0.012];
const restB = []; restB[0] = restB[1] = ID; restB[2] = { ...ID, o: NECK };
for (const e of [0, 1]) {
  const n = e ? "R" : "L", d = e ? 1 : -1, a = ARM(d), H = V.cross(a, [0, 0, 1]), q = 3 + e * 3, l = 9 + e * 3;
  restB[q] = basis(REST["sh" + n], H, V.mul(a, -1)); restB[q + 1] = basis(REST["el" + n], H, V.mul(a, -1)); restB[q + 2] = ID;
  restB[l] = basis(REST["hp" + n], [1, 0, 0], V.sub(REST["hp" + n], REST["kn" + n])); restB[l + 1] = basis(REST["kn" + n], [1, 0, 0], V.sub(REST["kn" + n], REST["an" + n])); restB[l + 2] = { ...ID, o: REST["an" + n] };
}
const rotM = (yaw, pitch, roll) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ")).elements; return { X: [m[0], m[1], m[2]], Y: [m[4], m[5], m[6]], Z: [m[8], m[9], m[10]] }; };
const at = (F, p) => [0, 1, 2].map((i) => F.o[i] + F.X[i] * p[0] + F.Y[i] * p[1] + F.Z[i] * p[2]);
function ik(a, t, l1, l2, pole) { // devolve junta do meio, ponta e eixo da dobra
  let d = V.sub(t, a), L = V.len(d); const m = (l1 + l2) * 0.999; if (L > m) { d = V.mul(d, m / L); L = m; } const u = V.unit(d), p = V.unit(V.sub(pole, V.mul(u, V.dot(pole, u)))), c = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = sqrt(max(0, l1 * l1 - c * c));
  return { mid: V.add(V.add(a, u, c), p, h), end: V.add(a, d), H: V.unit(V.cross(u, V.mul(p, -1))) };
}
/** Pose: quadril, tronco, cabeça, pés e mãos → um referencial por osso. */
export function solve(P, livre = [0, 0]) {
  const F = [], hip = { o: [P.x ?? 0, P.y ?? 0.945, P.z ?? 0], ...rotM(P.yaw ?? 0, P.tilt ?? 0, P.sway ?? 0) }; F[0] = hip; F[1] = { o: hip.o, ...rotM((P.yaw ?? 0) + (P.twist ?? 0), P.lean ?? 0, P.roll ?? 0) };
  F[2] = { o: at(F[1], NECK), ...rotM((P.look ?? 0), P.nod ?? 0, P.cant ?? 0) };
  for (const e of [0, 1]) {
    const n = e ? "R" : "L", d = e ? 1 : -1, q = 3 + e * 3, l = 9 + e * 3, S = V.add(at(F[1], REST["sh" + n]), P["shrug" + n] ?? [0, 0, 0]), h = P["hand" + n], pole = h.pole ?? [d * 0.5, -0.8, -0.5]; let A = ik(S, h.p, UA, FA, pole), off = [0, 0, 0];
    if (!livre[e]) { const Y = V.unit(V.sub(A.mid, A.end)), g = V.unit(V.sub(h.g, V.mul(Y, V.dot(h.g, Y)))); off = V.mul(V.cross(Y, g), d * 0.015); A = ik(S, V.add(h.p, off), UA, FA, pole); } // o cabo passa pela palma, e o antebraço mira no pulso, que fica atrás dela
    F[q] = basis(S, A.H, V.sub(S, A.mid)); F[q + 1] = basis(A.mid, A.H, V.sub(A.mid, A.end)); const Y = V.unit(V.sub(A.mid, A.end)), g = V.unit(V.sub(h.g, V.mul(Y, V.dot(h.g, Y) * (h.bend ?? 0.93)))), Yh = V.unit(V.sub(Y, V.mul(g, V.dot(Y, g)))); F[q + 2] = { o: V.sub(A.end, off), X: V.cross(Yh, g), Y: Yh, Z: g };
    const f = P["foot" + n], R = rotM(f.yaw ?? d * 0.25, f.pitch ?? 0, 0), an = V.add([f.x, f.y ?? 0, f.z], R.Y, SOLE - 0.02 - TH - SH + 0.075), hp = at(hip, REST["hp" + n]), K = ik(hp, an, TH, SH - 0.075, f.pole ?? [d * 0.22, 0.05, 1]);
    F[l] = basis(hp, K.H, V.sub(hp, K.mid)); F[l + 1] = basis(K.mid, K.H, V.sub(K.mid, K.end)); F[l + 2] = { o: K.end, ...R };
  }
  return F;
}
export const mats = (F) => F.map((q, i) => { const m = (b) => new THREE.Matrix4().set(b.X[0], b.Y[0], b.Z[0], b.o[0], b.X[1], b.Y[1], b.Z[1], b.o[1], b.X[2], b.Y[2], b.Z[2], b.o[2], 0, 0, 0, 1); return m(q).multiply(m(restB[i] ?? ID).invert()).elements.slice(); });

// ---------- pesos: quanto cada osso puxa cada ponto ----------
const armBone = (e, x, y, z) => { const n = e ? "R" : "L", s = REST["sh" + n], a = ARM(e ? 1 : -1); return [(x - s[0]) * a[0] + (y - s[1]) * a[1], cap(x, y, z, s, REST["ha" + n], 0, 0)]; };
const spine = (y) => ss(-0.02, 0.2, y);
export function wCoat(x, y, z) {
  const e = x > 0 ? 1 : 0, d = e ? 1 : -1, [t, r] = armBone(e, x, y, z), core = hypot(max(abs(x) - 0.095, 0), z * 0.7), m = ss(0.07, 0.17, t), arm = ss(-0.035, 0.085, t) * (ss(-0.06, 0.05, core - r) * (1 - m) + ss(0.1, 0.078, r) * m), fa = ss(UA - 0.05, UA + 0.05, t), q = 3 + e * 3, w = [];
  const s = 1 - arm; if (arm > 0) w.push([q, arm * (1 - fa)], [q + 1, arm * fa]);
  if (s > 0) { const low = ss(0.02, -0.2, y) * 0.72, R = ss(-0.07, 0.07, x), sp = spine(y); w.push([1, s * sp], [0, s * (1 - sp) * (1 - low)], [12, s * (1 - sp) * low * R], [9, s * (1 - sp) * low * (1 - R)]); }
  return w;
}
export function wLeg(x, y) {
  const R = ss(-0.035, 0.035, x), a = ss(0.03, -0.11, y), k = -0.02 - TH, b = ss(k + 0.055, k - 0.055, y), w = [[0, 1 - a]];
  for (const [q, s] of [[9, 1 - R], [12, R]]) if (s > 0) w.push([q, a * s * (1 - b)], [q + 1, a * s * b]); return w;
}
const wFoot = (e) => (x, y) => { const t = ss(-0.83, -0.90, y), l = 9 + e * 3; return [[l + 1, 1 - t], [l + 2, t]]; };
export const wBone = (b) => () => [[b, 1]];

// ---------- montagem ----------
const col = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
/** A redução dobrou esta face: ela ficou de costas para as normais dos próprios pontos e apareceria preta. */
const avesso = ({ pos: p, nor: n }, a, b, c) => { a *= 3; b *= 3; c *= 3; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; return (uy * vz - uz * vy) * (n[a] + n[b] + n[c]) + (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2]) < 0; };
/** Junta peças por material; cada vértice guarda posição de repouso, cor e pesos. */
export class Build {
  parts = {}; tris = 0;
  add(m, g, c, w) {
    const P = this.parts[m] ??= { pos: [], nor: [], col: [], idx: [], w: [] }, o = P.pos.length / 3, n = g.pos.length / 3, k = typeof c === "function" ? null : col(c);
    for (let i = 0; i < n; i++) { const x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2]; P.pos.push(x, y, z); P.nor.push(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]); P.col.push(...(k ?? c(x, y, z, g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]))); P.w.push(w(x, y, z)); }
    for (const i of g.idx) P.idx.push(o + i); if (!m.endsWith("solta")) this.tris += g.idx.length / 3; return this;
  }
  geo(m, g, c, w) { return this.add(m, three(g), c, w); }
  /** Versão mais leve para longe: junta os vértices que caem na mesma célula. `h` no corpo, `hh` em cabeça e mãos.
   *  `cara`: rosto liso do jogo. Pele e pelo da cabeça usam células menores, que não se separam por cor nem direção (é essa separação que abre lascas), e o chapéu, que já tem poucas faces, fica inteiro de perto. */
  lod(h, hh, cara = 0) {
    const B2 = new Build(); for (const [m, P] of Object.entries(this.parts)) {
      if (cara && h < 0.05 && m.endsWith(":chapeu")) { B2.parts[m] = P; B2.tris += P.idx.length / 3; continue; } const rosto = cara && (m === "skin" || m === "hair"), chap = cara && m.endsWith(":chapeu"); // o chapéu encolhe junto com o cabelo, senão este lhe atravessa a copa
      const map = new Map(), at = [], Q = { pos: [], nor: [], col: [], idx: [], w: [], n: [] };
      for (let i = 0; i < P.w.length; i++) { const q = P.w[i].reduce((a, b) => b[1] > a[1] ? b : a)[0], fine = q === 2 || q === 5 || q === 8, um = rosto && q === 2, fio = um && m === "hair" && h >= 0.05 && P.pos[i * 3 + 2] > 0.055 && P.pos[i * 3 + 1] < 0.68 && Math.abs(P.pos[i * 3]) < 0.05, c = fio ? cara * 0.45 : um || chap ? cara : fine ? hh : h, k = (fio ? "f" : "") + [0, 1, 2].map((r) => Math.floor(P.pos[i * 3 + r] / c + 0.37)).join() + (um && Math.abs(P.pos[i * 3]) < 0.06 ? "" : P.nor[i * 3 + 2] > 0.2 ? "a" : P.nor[i * 3 + 2] < -0.2 ? "b" : "c") + q + "," + (um ? "" : [0, 1, 2].map((r) => Math.round(Math.sqrt(P.col[i * 3 + r]) * 5)).join("")); let j = map.get(k); if (j === undefined) { j = Q.n.length; map.set(k, j); Q.n.push(0); Q.pos.push(0, 0, 0); Q.nor.push(0, 0, 0); Q.col.push(0, 0, 0); Q.w.push(P.w[i]); } at.push(j); Q.n[j]++; for (let r = 0; r < 3; r++) { Q.pos[j * 3 + r] += P.pos[i * 3 + r]; Q.nor[j * 3 + r] += P.nor[i * 3 + r]; Q.col[j * 3 + r] += P.col[i * 3 + r]; } }
      Q.n.forEach((n, j) => { const l = hypot(Q.nor[j * 3], Q.nor[j * 3 + 1], Q.nor[j * 3 + 2]) || 1; for (let r = 0; r < 3; r++) { Q.pos[j * 3 + r] /= n; Q.col[j * 3 + r] /= n; Q.nor[j * 3 + r] /= l; } }); const seen = new Set();
      for (let i = 0; i < P.idx.length; i += 3) { const a = at[P.idx[i]], b = at[P.idx[i + 1]], c = at[P.idx[i + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); if (cara && avesso(Q, a, b, c)) Q.idx.push(a, c, b); else Q.idx.push(a, b, c); } B2.parts[m] = Q; if (!m.endsWith("solta")) B2.tris += Q.idx.length / 3;
    } return B2;
  }
  /** Dobra tudo para a pose e devolve malhas comuns. `livre`: que mãos [esquerda, direita] estão vazias e relaxadas. */
  pose(F, M, livre = [0, 0]) {
    const S = mats(F), grp = new THREE.Group();
    for (const [m, P] of Object.entries(this.parts)) {
      const [mat, e, jeito] = m.split(":"); if (jeito && (jeito === "solta") !== !!livre[e]) continue;
      const n = P.w.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const x = P.pos[i * 3], y = P.pos[i * 3 + 1], z = P.pos[i * 3 + 2], a = P.nor[i * 3], b = P.nor[i * 3 + 1], c = P.nor[i * 3 + 2]; let W = 0; for (const [, w] of P.w[i]) W += w; for (const [q, w0] of P.w[i]) { const w = w0 / W, e = S[q]; if (w) for (let r = 0; r < 3; r++) { pos[i * 3 + r] += w * (e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]); nor[i * 3 + r] += w * (e[r] * a + e[4 + r] * b + e[8 + r] * c); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(P.col, 3)); g.setAttribute("rest", new THREE.Float32BufferAttribute(P.pos, 3)); g.setIndex(P.idx); g.normalizeNormals();
      const q = new THREE.Mesh(g, M[mat]); q.castShadow = q.receiveShadow = true; q.name = m; grp.add(q);
    }
    return grp;
  }
}
export const three = (g) => { const p = g.attributes.position, n = g.attributes.normal; return { pos: Array.from(p.array), nor: Array.from(n.array), idx: g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i) }; };
export const mirror = (g) => { const pos = g.pos.slice(), nor = g.nor.slice(), idx = g.idx.slice(); for (let i = 0; i < pos.length; i += 3) { pos[i] *= -1; nor[i] *= -1; } for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; return { pos, nor, idx }; };
export const rbox = (w, h, d, r = 0.01) => new RoundedBoxGeometry(w, h, d, 3, min(r, w / 2.01, h / 2.01, d / 2.01));
/** Fita com espessura ao longo de pontos: cada um tem normal (para fora) e direção da largura. */
export function ribbon(pts, wd, th, closed) {
  const pos = [], nor = [], idx = [], n = pts.length, C = [[-0.5, 0], [-0.46, 1], [0.46, 1], [0.5, 0]], F = [[0, 1], [1, 2], [2, 3]];
  for (const { p, n: N, w } of pts) for (const [a, b] of F) { const s = a === 0 ? V.mul(w, -1) : a === 2 ? w : N; for (const q of [a, b]) { const v = V.add(V.add(p, w, C[q][0] * wd), N, C[q][1] * th); pos.push(...v); nor.push(...s); } }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let f = 0; f < 3; f++) { const a = i * 6 + f * 2, b = ((i + 1) % n) * 6 + f * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  if (n > 1) { const a = pts[0], b = pts[1], t = V.sub(b.p, a.p), g = V.dot(V.cross(t, a.w), a.n); if (g < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; }
  return { pos, nor, idx };
}
/** Correia fechada: corta o corpo por um plano, estica como couro (fecho convexo) e vira fita. `lift` afasta da roupa. */
export function strap(f, c, N, wd, th, { lift = 0.001, seg = 72, R = 0.42 } = {}) {
  N = V.unit(N); const U = V.unit(V.cross(abs(N[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], N)), W = V.cross(N, U), P = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * PI * 2, d = V.add(V.mul(U, cos(a)), W, sin(a)); const h = trace(f, V.add(c, d, R), V.mul(d, -1), R); const r = h ? V.dot(V.sub(h, c), d) : 0.02; P.push([cos(a) * r, sin(a) * r]); }
  const H = hull(P), ring = [], L = []; let tot = 0; for (let i = 0; i < H.length; i++) { const q = H[(i + 1) % H.length], l = hypot(q[0] - H[i][0], q[1] - H[i][1]); L.push(l); tot += l; }
  for (let i = 0, k = 0, acc = 0; i < seg; i++) { const s = i / seg * tot; while (acc + L[k] < s) { acc += L[k]; k++; } const t = (s - acc) / L[k], a = H[k], b = H[(k + 1) % H.length]; ring.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return ribbon(ring.map((q, i) => { const a = ring[(i + seg - 1) % seg], b = ring[(i + 1) % seg], tx = b[0] - a[0], ty = b[1] - a[1], l = hypot(tx, ty) || 1, n = V.add(V.mul(U, ty / l), W, -tx / l), p = V.add(V.add(V.add(c, U, q[0]), W, q[1]), n, lift); const g = sgrad(f, V.sub(p, V.mul(n, lift))), w = V.unit(V.sub(N, V.mul(g, V.dot(N, g) * 0.8))); return { p, n: V.unit(V.cross(V.cross(w, n), w)), w }; }), wd, th, true);
}
const sgrad = (f, p) => { const e = 0.006; return V.unit([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]); };
export const normalAt = sgrad;
function hull(P) { P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (Q) => { const h = []; for (const p of Q) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(P), ...half(P.reverse())]; }
/** Tubo ao longo de uma curva fechada ou aberta (cobertor enrolado, barrete, cordão). */
export function tube(P, r, seg = 14, closed = true, bump = 0) { const c = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p)), closed), g = new THREE.TubeGeometry(c, P.length * 2, r, seg, closed); if (bump) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const k = bump * noise(p.getX(i) * 60, p.getY(i) * 60, p.getZ(i) * 60); p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k); } g.computeVertexNormals(); } return g; }
/** Casca feita de anéis ovais: [y, meia largura, meia profundidade, centro z, inclinação]. */
export function shell(R, seg = 48, capTop = true) {
  const pos = [], idx = []; for (const [y, a, b, z = 0, tl = 0] of R) for (let i = 0; i <= seg; i++) { const t = i / seg * PI * 2, dz = cos(t) * b; pos.push(sin(t) * a, y + dz * tl, z + dz); }
  const s = seg + 1; for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < seg; i++) { const a = k * s + i, b = a + s; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  if (capTop) { const [y, , , z = 0] = R[R.length - 1], o = (R.length - 1) * s, c = pos.length / 3; pos.push(0, y, z); for (let i = 0; i < seg; i++) idx.push(o + i, o + i + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---------- roupa e corpo ----------
/** Dobra de tecido: crista estreita e vale largo, como pano que cede; um seno puro faz gomos. */
const prega = (f) => { const s = 0.5 + 0.5 * sin(f); return s * s * s - 0.2; };
const elbow = (e) => REST[e ? "elR" : "elL"];
export function coatField(o) {
  const L = o.loose ?? 0, y0 = o.hem ?? -0.2, fl = o.flare ?? 0.03, body = stack([[y0, 0.168 + fl, 0.128 + fl, -0.004], [-0.04, 0.172 + fl * 0.35, 0.126 + fl * 0.35, -0.002], [0.055, 0.146 + L * 0.15, 0.106 + L * 0.15, 0.002], [0.13, 0.153 + L, 0.113 + L, 0.006], [0.3, 0.174 + L * 0.7, 0.126 + L * 0.6, 0.006], [0.39, 0.176 + L * 0.3, 0.115 + L * 0.3, -0.003], [0.445, 0.158, 0.1, -0.01], [0.485, 0.126, 0.084, -0.014], [0.52, 0.09, 0.071, -0.014], [0.56, 0.066, 0.064, -0.012]]);
  // Trapézio: a linha do ombro desce do pescoço até a ponta da clavícula, sem degrau.
  const base = (x, y, z) => y < 0.3 ? body(x, y, z) : smin(body(x, y, z), cap(abs(x), y, z, [0.05, 0.482, -0.018], [0.17, 0.458, -0.009], 0.039, 0.037), 0.05), cuff = o.cuff ?? 0.235, S = o.sleeve ?? 0;
  const trunk = (x, y, z) => {
    let d = base(x, y, z); if (y < 0.16) d -= 0.0045 * sin(Math.atan2(x, z) * 11 + 2 * noise(x * 9, 3, z * 9)) * ss(0.05, y0, y) + (y > 0.05 ? 0.004 * sin(Math.atan2(x, z) * 17 + y * 30) * ss(0.17, 0.08, y) : 0);
    d -= 0.0022 * noise(x * 9, y * 6, z * 9) + 0.0032 * prega((y + abs(x) * 0.9) * 52 + 2 * noise(x * 6, y * 6, z * 6)) * ss(0.05, 0.15, abs(x)) * ss(0.2, 0.33, y) * ss(0.46, 0.38, y) * ss(-0.2, 0.4, noise(x * 8 + 3, y * 8, z * 8));
    if (o.pregas) d -= 0.0035 * sin(x * 210) * ss(0.4, 0.37, y) * ss(0.1, 0.16, y) * ss(0.0, 0.05, z); return d;
  };
  const full = (x, y, z) => {
    const d = trunk(x, y, z), e = x > 0 ? 1 : 0, n = e ? "R" : "L", s = REST["sh" + n], w = V.add(elbow(e), ARM(e ? 1 : -1), cuff);
    // O braço nasce abaixo da clavícula; o deltoide é um volume alongado na lateral, não uma esfera sobre a junta.
    const s0 = [s[0] * 0.955, s[1] - 0.02, s[2]], u = cap(x, y, z, s0, elbow(e), 0.0495 + S * 0.5, 0.0475 + S), t1 = capT, v = cap(x, y, z, elbow(e), w, 0.0475 + S, 0.0405 + S * 0.6), t2 = capT, along = t1 < 1 ? (t1 - 1) * UA : t2 * cuff, ang = Math.atan2(z, (x - s[0]) * 0.8 + (y - s[1]) * 0.6), nz = noise(x * 7 + 5, y * 7, z * 7);
    let a = smin(u - 0.0055 * exp(-(((t1 - 0.3) / 0.24) ** 2)), v, 0.03);
    a -= (0.0058 + S * 0.15) * prega(along * 64 + sin(ang) * 1.9 + 3.5 * nz) * exp(-((along / 0.075) ** 2)) * ss(-0.5, 0.5, nz + 0.5 * cos(ang)) + 0.0032 * prega(along * 40 + ang * 1.4 + 3 * nz) * ss(-0.1, 0.45, noise(x * 10, y * 10 + 7, z * 10)) + 0.0014 * noise(x * 15, y * 15, z * 15);
    const q = V.sub([x, y, z], w), c = V.dot(q, ARM(e ? 1 : -1)); a = max(a, c + 0.022 * ss(-0.008, -0.02, a)); return smin(d, a, 0.042);
  };
  const chest = (x, y, z) => smin(trunk(x, y, z), hypot(abs(x) - 0.177, y - 0.45, z + 0.005) - 0.05, 0.042);
  return { full, base: chest, lo: [-0.62, y0 - 0.03, -0.26], hi: [0.62, 0.6, 0.27] };
}
export function legField(o) {
  const L = o.loose ?? 0, end = -SOLE + (o.end ?? 0.075), top = stack([[-0.1, 0.165, 0.118, -0.006], [0.0, 0.16, 0.115, -0.004], [0.08, 0.138, 0.098, 0]]);
  const f = (x, y, z) => {
    let d = top(x, y, z); const n = x > 0 ? "R" : "L", k = REST["kn" + n], h = REST["hp" + n], a = REST["an" + n], u = cap(x, y, z, [h[0] * 0.92, h[1] - 0.02, h[2] - 0.004], k, 0.088 + L * 0.6, 0.063 + L), t1 = capT, v = cap(x, y, z, k, a, 0.063 + L, (o.ankle ?? 0.055) + L), t2 = capT;
    const calf = o.calf ? 0.012 * exp(-(((t2 - 0.3) / 0.22) ** 2)) * ss(0.02, -0.05, z) : 0; let l = smin(u, v - calf, 0.02); const al = y - k[1], g = Math.atan2(x - k[0], z);
    if (!o.skin) { const nz = noise(x * 6, y * 6 + 3, z * 6); l -= (0.0055 + L * 0.12) * prega(al * 56 + sin(g + 1) * 2 + 4 * nz) * exp(-((al / 0.08) ** 2)) * ss(-0.5, 0.4, nz) + 0.0022 * noise(x * 11, y * 5, z * 11) + (o.quebra ?? 0.0055) * prega((y - end) * 70 + cos(g) * 1.7 + 2.5 * nz) * ss(end + 0.12, end + 0.05, y) * ss(end + 0.008, end + 0.03, y) + 0.0022 * sin(g * 5 + y * 12) * ss(-0.1, -0.25, y); }
    l = max(l, abs(x) < 0.004 && y < -0.16 ? 0.004 - abs(x) : -1); let q = smax(smin(d, l, 0.045), end + (o.skin || o.tuck ? 0 : 0.035 * ss(-0.007, -0.021, smin(d, l, 0.045))) - y, 0.005); if (o.tuck) q += 0.022 * ss(-SOLE + 0.42, -SOLE + 0.38, y); return o.under === undefined ? q : q + 0.024 * ss(o.under - 0.01, o.under + 0.05, y);
  };
  return { f, lo: [-0.26, end - 0.02, -0.2], hi: [0.26, 0.1, 0.2] };
}
export function footField(e, kind, topo = 0.2) {
  const n = e ? "R" : "L", a = REST["an" + n], x0 = a[0], g = -SOLE, s = e ? 1 : -1; // s > 0: o lado de fora do pé é +x
  // Pé descalço de 25 cm: calcanhar, peito do pé, arco por dentro, cinco dedos com juntas e unhas.
  const TOE = [[-0.0285, 0.112, -0.0245, 0.172, 0.0128], [-0.0085, 0.116, -0.004, 0.17, 0.0088], [0.0075, 0.111, 0.0125, 0.161, 0.0084], [0.022, 0.102, 0.0275, 0.148, 0.0081], [0.0345, 0.09, 0.039, 0.132, 0.0083]];
  if (kind === "bare") return { lo: [x0 - 0.075, g - 0.01, -0.1], hi: [x0 + 0.075, g + topo + 0.01, 0.2], f: (x, y0, z) => {
    const X = (x - x0) * s, y = y0 - g; let d = cap(X, y, z, [-0.002, 0.42, -0.006], [0, 0.1, -0.02], 0.049, 0.0315); // canela: afina até o tornozelo
    d = smin(d, ell(X, y, z, [0.003, 0.325, -0.031], [0.045, 0.12, 0.041]), 0.045); d = smin(d, cap(X, y, z, [-0.008, 0.4, 0.028], [-0.004, 0.16, 0.0], 0.012, 0.008), 0.03); // panturrilha e tíbia
    d = smin(d, ell(X, y, z, [0, 0.031, -0.046], [0.0295, 0.034, 0.031]), 0.03); d = smin(d, cap(X, y, z, [0, 0.2, -0.05], [0, 0.05, -0.062], 0.0075, 0.0115), 0.035); // calcanhar e tendão
    d = smin(d, cap(X, y, z, [-0.003, 0.074, 0.0], [-0.01, 0.036, 0.085], 0.0335, 0.0215), 0.03); d = smin(d, cap(X, y, z, [0.016, 0.026, -0.03], [0.03, 0.019, 0.085], 0.024, 0.0165), 0.025); // peito e borda de fora
    d = smin(d, cap(X, y, z, [-0.026, 0.0215, 0.108], [0.03, 0.0165, 0.086], 0.0195, 0.0155), 0.018); // bola do pé
    d = smax(d, -ell(X, y, z, [-0.047, 0.0, 0.03], [0.024, 0.021, 0.047]), 0.018); // arco
    d = smin(d, hypot((X + 0.031) * 1.4, y - 0.084, z + 0.012) - 0.0095, 0.014); d = smin(d, hypot((X - 0.032) * 1.4, y - 0.07, z + 0.022) - 0.0095, 0.014); // maléolos
    let t = 1; for (let i = 0; i < 5; i++) { const [bx, bz, tx, tz, r] = TOE[i], m = i ? 0.52 : 0.55, mx = bx + (tx - bx) * m, mz = bz + (tz - bz) * m, k = i ? 0.0205 : 0.0185; let q = cap(X, y, z, [bx, 0.02, bz - 0.012], [mx, k, mz], r * 1.02, r * 0.92); q = smin(q, cap(X, y, z, [mx, k, mz], [tx, r * 0.95 + 0.0005, tz - r], r * 0.92, r), 0.004); t = smin(t, q, 0.0012); }
    d = smin(d, t, 0.007); if (z > 0.02 && z < 0.1 && y > 0.03) for (let i = 0; i < 4; i++) d -= 0.0009 * exp(-(((X + 0.024 - i * 0.0145 - (z - 0.06) * (-0.05 + i * 0.05)) / 0.0032) ** 2)) * ss(0.02, 0.05, z) * ss(0.1, 0.08, z); // tendões
    return max(smax(d, -y, 0.005), y - topo); },
    tint: (c) => (x, y0, z) => { const X = (x - x0) * s, y = y0 - g; let nail = 0; TOE.forEach(([, , tx, tz, r]) => { const u = (X - tx) / (r * 0.72), v = (z - tz + r * 0.85) / (r * 0.8); if (y > r * 1.25) nail = max(nail, ss(1.15, 0.85, hypot(u, v))); }); const so = ss(0.016, 0.004, y) * 0.35, dk = 0.14 * exp(-((z + 0.05) ** 2) / 0.0004) + 0.1 * ss(0.1, 0.14, z) * (1 - nail); return [0, 1, 2].map((i) => { const v = c[i] * (1 - dk); const sole = v + ([0.45, 0.26, 0.17][i] - v) * so; return sole + ([0.5, 0.34, 0.26][i] - sole) * nail * 0.35; }); } };
  const tall = kind === "tall", H = tall ? 0.4 : 0.14;
  const cabedal = (X, y, z, y0) => {
    let d = cap(X, y, z, [-0.004, H, tall ? -0.006 : -0.016], [0, 0.088, -0.022], tall ? 0.07 : 0.047, 0.0385); if (tall) d -= 0.004 * prega(y0 * 80 + X * 20) * ss(0.2, 0.1, y);
    d = smin(d, ell(X, y, z, [0, 0.036, -0.047], [0.0335, 0.048, 0.037]), 0.028); d = smin(d, cap(X, y, z, [0, 0.078, -0.004], [-0.002, 0.041, 0.088], 0.0345, 0.0245), 0.035); d = smin(d, cap(X, y, z, [0.005, 0.033, -0.025], [0.006, 0.03, 0.085], 0.031, 0.031), 0.02);
    return smin(d, ell(X, y, z, [0.001, 0.029, 0.122], [0.0405, 0.0265, 0.056]), 0.022); };
  return { lo: [x0 - 0.1, g - 0.01, -0.13], hi: [x0 + 0.1, g + H + 0.04, 0.21], f: (x, y0, z) => {
    const X = (x - x0) * s, y = y0 - g; let d = cabedal(X, y, z, y0) - 0.0014 * prega(z * 150 + X * 30) * exp(-(((z - 0.07) / 0.022) ** 2)) * ss(0.03, 0.05, y); // vincos onde o pé dobra
    if (y < 0.035) { const salto = z < -0.022, pl = cabedal(X, 0.03, z, y0) - 0.0022 + 0.007 * exp(-(((z - 0.012) / 0.026) ** 2)); d = max(d, -y); if (y < 0.03) d = min(d, smax(pl, y - (salto ? 0.021 : 0.0115), 0.002)); } // a sola é o contorno do próprio cabedal, com 2 mm de vira
    return max(d, -y, y - H, z > -0.022 && z < 0.05 ? 0.008 * ss(-0.022, -0.017, z) * ss(0.05, 0.02, z) - y : -1); } }; // salto e enfranque
}
/** Mão direita, no próprio referencial: Y volta para o cotovelo, Z é o eixo do que ela segura, −X é o dorso. `open`: dedos soltos. */
export function handMesh(h, open = 0) {
  // Quatro dedos (mínimo, anular, médio, indicador): nó, três falanges com comprimentos reais e o ângulo de cada junta.
  const LEN = [[0.034, 0.02, 0.018], [0.041, 0.026, 0.02], [0.044, 0.028, 0.021], [0.04, 0.024, 0.02]], KN = [[-0.018, -0.026, -0.0295], [-0.0215, -0.034, -0.0105], [-0.0225, -0.036, 0.0105], [-0.02, -0.033, 0.0315]], RAD = [0.0084, 0.0096, 0.01, 0.0098];
  const F = KN.map((k, i) => { const u = 1.5 - i, A = open ? [0.3 + u * 0.05, 0.86 + u * 0.09, 1.2 + u * 0.12] : [1.3 + u * 0.05, 2.62 + u * 0.05, 3.4 + u * 0.07], P = [k]; let p = k; A.forEach((t, j) => { const l = LEN[i][j], sp = open ? (i - 1.6) * 0.03 : -(i - 1.5) * 0.045; p = [p[0] + sin(t) * l, p[1] - cos(t) * l, p[2] + sp * l]; P.push(p); }); return P; });
  const T = open ? [[-0.006, 0.042, 0.022], [0.012, 0.012, 0.043], [0.017, -0.016, 0.051], [0.0185, -0.04, 0.05]] : [[-0.006, 0.042, 0.022], [0.016, 0.022, 0.043], [0.036, 0.004, 0.045], [0.0415, -0.018, 0.039]], TR = [0.0135, 0.0112, 0.0098];
  const dx = open ? 0 : 0.01, dy = open ? 0 : 0.016; // fechada, a mão recua para o cabo passar pela origem
  const f = (x, y, z) => {
    x += dx; y -= dy; let d = cap(x, y, z * 0.76, [dx * 1.3 - 0.0055, 0.06 - dy * 0.5, 0], [-0.0085, 0.044 - dy * 0.3, 0], 0.0165, 0.0195); // punho achatado
    let m = 1; for (let i = 0; i < 4; i++) { const k = KN[i]; m = smin(m, cap(x, y, z, [-0.0095, 0.05, k[2] * 0.5], [k[0] + 0.0015, k[1] + 0.004, k[2]], 0.0118, 0.0102), 0.024); } d = smin(d, m, 0.03); // dorso: uma placa só, em leque
    d = smin(d, ell(x, y, z, [0.0005, 0.026, 0.022], [0.0135, 0.031, 0.017]), 0.018); d = smin(d, ell(x, y, z, [-0.001, 0.024, -0.023], [0.0115, 0.034, 0.013]), 0.018); // almofadas do polegar e do mínimo
    d = smin(d, cap(x, y, z, [-0.017, 0.006, 0.026], [-0.002, 0.016, 0.034], 0.006, 0.0075), 0.018); // prega entre polegar e indicador
    // Dedos: mais largos que grossos, encostados um no outro, afinando até a ponta. A junta aparece pelo ângulo e por um leve engrossar.
    let t4 = 1; for (let i = 0; i < 4; i++) { const P = F[i], r = RAD[i] * 0.97, zc = P[1][2]; let q = 1; for (let j = 0; j < 3; j++) { const a = P[j], b = P[j + 1], zz = zc + (z - zc) * 0.86, w = cap(x, y, zz, a, b, r * (1 - j * 0.09), r * (0.95 - j * 0.1)) + 0.0004 * sin(capT * PI); q = smin(q, w, 0.003); } t4 = smin(t4, q, 0.0022); }
    d = smin(d, t4, 0.008);
    let t = 1; for (let j = 0; j < 3; j++) t = smin(t, cap(x, y, z, T[j], T[j + 1], TR[j] * 0.95, (TR[j + 1] ?? 0.0082) * 0.95) + (j ? 0.0004 * sin(capT * PI) : 0), 0.004); d = smin(d, t, 0.009);
    if (x < -0.012 && y > -0.045 && y < 0.05) for (const k of KN) d -= 0.00045 * exp(-(((z - k[2] * (0.55 + 0.45 * ss(0.05, -0.02, y))) / 0.0034) ** 2)) * ss(0.04, 0.01, y) + 0.0005 * exp(-((hypot(z - k[2], y - k[1]) / 0.0075) ** 2)); return d; };
  const g = nets(f, [-0.066, -0.135, -0.065], [0.066, 0.13, 0.068], h);
  /** Unhas, nós dos dedos e palma têm cor própria. */
  g.tint = (c) => (x, y, z) => {
    x += dx; y -= dy; let nail = 0, kn = 0; const tip = (A, Bp, r, out) => { const u = V.unit(V.sub(Bp, A)), v = V.sub([x, y, z], V.add(Bp, u, -r * 0.1)), al = V.dot(v, u), nrm = V.unit(V.sub(out, V.mul(u, V.dot(out, u)))), up = V.dot(v, nrm), sd = V.len(V.sub(V.sub(v, V.mul(u, al)), V.mul(nrm, up))); if (up > r * 0.45) nail = max(nail, ss(1.15, 0.85, hypot(al / (r * 0.95), sd / (r * 0.72)))); };
    F.forEach((P, i) => { const u = V.unit(V.sub(P[3], P[2])); tip(P[2], P[3], RAD[i] * 0.8, [u[1], -u[0], 0]); for (const j of [0, 1]) kn = max(kn, exp(-((hypot(x - P[j][0], y - P[j][1], z - P[j][2]) / 0.0125) ** 4)) * (j ? 1 : x < P[0][0] ? 1 : 0)); }); tip(T[2], T[3], 0.0092, open ? [0.3, 0, 1] : [1, 0.3, 0.6]);
    const palm = open ? ss(-0.004, 0.008, x) * ss(0.07, 0.04, y) * ss(0.044, 0.03, z) : 0, lum = c[0] < 0.2 ? 0.5 : 0.2; return [0, 1, 2].map((i) => { let v = c[i] * (1 - 0.2 * kn); v += ([0.42, 0.24, 0.16][i] - v) * palm * lum; return v + ([0.52, 0.34, 0.27][i] - v) * nail * 0.6; }); };
  return g;
}
/** Cabeça no referencial do pescoço (nuca na origem). `q`: traços de cada homem; `liso`: sem fenda dos olhos nem narinas, que o jogo desenha no shader. Olhos a meia altura; sobrancelha, base do nariz e queixo em terços iguais. */
export function headField(q = {}) {
  const C = 0.128, nw = q.nose ?? 1, jw = q.jaw ?? 1, lp = q.lips ?? 1, ck = 1 + ((q.cheek ?? 1) - 1) * 0.35, ag = q.age ?? 0, nl = q.len ?? 1;
  const skull = (x, y, z) => { const X = abs(x); y -= C;
    let d = ell(X, y, z, [0, 0.036, -0.012], [0.0735, 0.083, 0.096]); d = smin(d, ell(X, y, z, [0, 0.03, 0.03], [0.058, 0.052, 0.056]), 0.03); // crânio e testa
    d = smin(d, ell(X, y, z, [0, -0.032, 0.026], [0.0535 * jw, 0.063, 0.058]), 0.035); d = smin(d, cap(X, y, z, [0.0425 * jw, -0.053, 0.0], [0.0175, -0.0935, 0.059], 0.0125, 0.012), 0.032); // face e mandíbula
    d = smin(d, cap(X, y, z, [0.0425 * jw, -0.053, 0.0], [0.061, -0.008, -0.012], 0.0125, 0.009), 0.03); d = smin(d, ell(x, y, z, [0, -0.0935, 0.069], [0.023 * jw, 0.0155, 0.0155]), 0.028); // ramo e queixo
    d = smin(d, ell(X, y, z, [0.027, -0.045, 0.043], [0.0235 * (0.6 + 0.4 * jw), 0.036, 0.0285]), 0.034); // bochecha: enche o vão entre o osso e a mandíbula
    return smin(d, cap(X, y, z, [0.042, -0.0185, 0.0585], [0.0635, -0.012, 0.016], 0.0075 * ck, 0.006), 0.036); }; // maçã do rosto, só insinuada
  const neck = (x, y, z, d) => { const X = abs(x); d = smin(d, cap(x, y, z, [0, -0.06, -0.014], [0, 0.07, -0.026], 0.057, 0.0485), 0.02); d = smin(d, cap(X, y, z, [0.018, -0.05, 0.036], [0.054, 0.082, -0.028], 0.0085, 0.0095), 0.016); return smin(d, ell(x, y, z, [0, -0.002, 0.044], [0.0085, 0.012, 0.0085]), 0.014); };
  const bare = (x, y0, z) => {
    let d = neck(x, y0, z, skull(x, y0, z)); const X = abs(x), y = y0 - C; if (z < 0.02 || d > 0.03) return d;
    d = smin(d, cap(X, y, z, [0.008, 0.0195, 0.0815], [0.044, 0.0215, 0.064], 0.0075, 0.0065), 0.016); // arcada
    d = smax(d, -ell(X, y, z, [0.0325, 0.0005, 0.0975], [0.0195, 0.0125, 0.0215]), 0.013); // órbita
    // Pálpebras: casca em volta do globo, aberta em amêndoa; canto de fora um pouco mais alto.
    const ex = X - 0.0315, u = ex / 0.0142, w = max(0, 1 - u * u), ax = -0.0002 + ex * 0.05, up = y - ax - 0.0047 * pow(w, 0.62), dn = ax - 0.0041 * pow(w, 0.8) - y, slit = max(up, dn, (abs(u) - 1) * 0.012), eye = hypot(ex, y + 0.0002, z - 0.0672);
    d = smin(d, eye - 0.0152, 0.008); // pálpebras; a dobra é só sombra, na cor da pele
    if (!q.liso) d = smax(d, -max(slit, 0.0132 - eye, 0.066 - z), 0.0009); d = smin(d, max(hypot(X - 0.0178, (y + 0.0006) * 1.3, z - 0.0745) - 0.0026, -1), 0.003); // abertura e carúncula
    // Nariz: raiz estreita, dorso, ponta, asas e narinas.
    const ty = -0.0325 * nl; d = smin(d, cap(X, y, z, [0.0015, 0.012, 0.0805], [0.0015, ty + 0.004, 0.1025], 0.006, 0.0068 + 0.0008 * nw), 0.009); d = smin(d, cap(X, y, z, [0.004, 0.0, 0.077], [0.0085 * nw, ty - 0.001, 0.0885], 0.005, 0.0075), 0.009);
    d = smin(d, ell(x, y, z, [0, ty, 0.1045], [0.0092 * (0.6 + 0.4 * nw), 0.008, 0.0088]), 0.007); d = smin(d, ell(X, y, z, [0.0122 * nw, ty - 0.0035, 0.0925], [0.0058, 0.0066, 0.0098]), 0.0035);
    if (!q.liso) d = smax(d, -ell(X * 0.96 - z * 0.0 , y, z, [0.0064 * nw, ty - 0.0105, 0.0965], [0.0036 * nw, 0.0048, 0.0062]), 0.002);
    // Boca: arcada dos dentes, filtro, lábios que afinam até o canto, sulco e queixo.
    d = smin(d, ell(x, y, z, [0, -0.0585, 0.063], [0.0335, 0.0265, 0.0265]), 0.016); d = smax(d, -cap(x, y, z, [0, -0.0455, 0.0945], [0, -0.0535, 0.0965], 0.0022, 0.0028), 0.004);
    const lz = 0.0905 - X * X * 9; d = smin(d, cap(X, y, z, [0.0045, -0.0583, lz], [0.0225, -0.0622, 0.0805], 0.0038 * (0.4 + 0.6 * lp), 0.0014), 0.0035); d = smin(d, cap(X, y, z, [0.0, -0.0675, lz - 0.0008], [0.02, -0.0638, 0.081], 0.0046 * (0.4 + 0.6 * lp), 0.0016), 0.0035);
    d = smax(d, -cap(X, y, z, [0, -0.0628, 0.0955], [0.0235, -0.0624, 0.0845], 0.0016, 0.0009), 0.0035); d = smax(d, -hypot(X - 0.0255, y + 0.0628, z - 0.084) + 0.0009, 0.004); d = smax(d, -ell(x, y, z, [0, -0.0775, 0.098], [0.016, 0.0036, 0.0085]), 0.012);
    d = smax(d, -cap(X, y, z, [0.0195, -0.036, 0.0895], [0.033, -0.056, 0.0785], 0.0004, 0.0002), 0.0015 + 0.0065 * ag); if (ag) { d += 0.0009 * ag * exp(-(((y - 0.045) / 0.0018) ** 2)) + 0.0009 * ag * exp(-(((y - 0.056) / 0.0018) ** 2)); } return d;
  };
  const face = (x, y0, z) => { // orelha: concha, borda enrolada, trago e lóbulo, inclinada para trás
    const d = bare(x, y0, z), X = abs(x), y = y0 - C + 0.0135, c = 0.94, s = 0.34, z0 = z + 0.0125; if (X < 0.05) return d; const b = z0 + y * 0.16, er = (X - 0.0745) * c + b * s, ef = b * c - (X - 0.0745) * s, w = 0.0165 - 0.0045 * ss(0.005, -0.03, y), r = hypot(ef / w, y / 0.031);
    let k = max(abs(er - 0.0015 * r) - 0.0022, (r - 1) * 0.0165); k = smin(k, hypot((r - 0.9) * 0.0165, er - 0.0032) - 0.0025, 0.002); k = smin(k, hypot((hypot((ef + 0.001) / 0.0095, (y + 0.002) / 0.0185) - 1) * 0.0095, er - 0.0026) - 0.0017 - (ef > 0.004 ? -0.002 : 0), 0.002); k = smin(k, ell(er, y, ef, [0.002, -0.0265, 0.003], [0.0036, 0.0075, 0.0065]), 0.004); k = smin(k, hypot(er - 0.003, y + 0.004, ef - 0.0115) - 0.0034, 0.003); return smin(d, k, 0.0035);
  };
  return { face, bare, skull, C, lo: [-0.115, -0.07, -0.13], hi: [0.115, 0.27, 0.13] };
}
const fio = (x, y, z) => noise(x * 330, y * 85, z * 330) * 0.65 + noise(x * 150, y * 40, z * 150) * 0.35;
/** Quanto pelo nasce em cada ponto do rosto: [cobertura de 0 a 1, comprimento]. A pele usa a mesma conta para escurecer a raiz, por isso não há degrau. */
export function pelos(o, C = 0.128) {
  return (x, y0, z) => {
    const y = y0 - C, X = abs(x); let m = 0, L = 0; const put = (a, l) => { if (a > 0) { L = max(L, a * l); m = max(m, a); } }, j = 0.0022 * noise(x * 260, y * 120, z * 260);
    if (o.hair) { const line = y + j - 0.054 + ss(0.052, 0.0, z) * 0.1 + ss(-0.02, -0.07, z) * 0.018; put(ss(-0.004, 0.009, line) * (1 - ss(0.052, 0.062, X) * ss(1.25, 0.95, hypot((y + 0.0135) / 0.034, (z + 0.0135) / 0.0205))), 0.0075 * o.hair); }
    if (o.side) put(ss(0.0, 0.006, 0.0135 - abs(z - 0.0135 + y * 0.12) + j) * ss(-0.026, -0.014, y) * ss(0.055, 0.045, y) * ss(0.05, 0.056, X), 0.0034);
    if (o.beard) { const line = -0.02 - ss(0.074, 0.034, X) * 0.034 - ss(0.036, 0.026, X) * 0.024 + (X < 0.0085 ? 0.0045 * ss(0.0085, 0.005, X) : 0); let a = ss(-0.002, 0.02, line - y + j * 1.8) * ss(-0.02, 0.004, z + j) * ss(-0.142, -0.122, y); if (X > 0.024 && X < 0.045 && y > -0.075) a *= ss(0.0225, 0.028, X); put(a, (0.3 + 0.7 * ss(0.004, 0.045, line - y)) * (0.0036 + 0.0085 * ss(-0.06, -0.095, y) * ss(0.05, 0.015, X)) * o.beard); }
    if (o.goat) put(ss(0.0, 0.007, 0.0165 - X + j) * ss(-0.0735, -0.081, y + (X < 0.006 ? -0.003 : 0)) * ss(-0.128, -0.112, y) * ss(0.04, 0.055, z), 0.008 * o.goat);
    if (o.mous) { const e = 0.027 + 0.006 * min(o.mous, 1.5), t = X / e, cy = -0.0512 - 0.0135 * t * t, half = (0.0062 - 0.0026 * t) * (0.85 + 0.15 * o.mous); if (z > 0.05) put(ss(0.0, 0.0038, half - abs(y - cy) + j * 0.35) * ss(1.06, 0.9, t) * (0.6 + 0.4 * ss(0.0, 0.004, X)), 0.005 + 0.0018 * o.mous); }
    if (o.brow !== 0 && z > 0.03) { const t = (X - 0.0115) / 0.0365, cy = 0.0186 + 0.0036 * sin(clamp(t * 1.1) * 2.35), half = 0.0046 * (1 - 0.55 * clamp(t)) * (o.brow ?? 1); put(ss(0.0, 0.0028, half - abs(y - cy) + j * 0.3) * ss(-0.05, 0.1, t) * ss(1.05, 0.85, t), 0.0019); }
    return [m, L];
  };
}
/** Cabelo, barba, bigode e sobrancelhas: a superfície do próprio rosto, erguida pelo comprimento do pelo e afundada onde não há pelo. */
export function hairField(H, o) {
  const P = pelos(o, H.C); return (x, y0, z) => {
    const s = H.bare(x, y0, z); if (s > 0.045) return s - 0.03; const [m, l] = P(x, y0, z); let d = s + 0.0022 * (1 - ss(0.12, 0.5, m)) - l * ss(0.12, 0.85, m); if (m > 0.05) d -= fio(x, y0, z) * min(0.0021, l * 0.42) * m;
    if (o.beard > 1) { const y = y0 - H.C, k = o.beard - 1; d = smin(d, ell(x, y, z, [0, -0.1 - 0.018 * k, 0.068], [0.041, 0.028 + 0.03 * k, 0.02]) - fio(x, y0 * 0.5, z) * 0.0022, 0.034); } return d;
  };
}
/** Globo do olho: íris raiada, pupila, borda escura e branco sombreado nos cantos. */
export function eyes(b, iris = 0x2b1a10) { for (const s of [-1, 1]) { const c = [0.0315 * s, NECK[1] + 0.1278, NECK[2] + 0.0672], g = new THREE.SphereGeometry(0.0134, 64, 48).rotateX(PI / 2).translate(...c), I = col(iris), wh = col(0xb3a596); b.geo("eye", g, (x, y, z) => { const dx = x - c[0], dy = y - c[1], r = hypot(dx, dy), a = Math.atan2(dy, dx), sh = 1 - 0.5 * ss(0.007, 0.0135, r) - 0.35 * ss(0.001, 0.0055, dy); if (z < c[2]) return wh; if (r < 0.0023) return [0.004, 0.003, 0.003]; if (r < 0.0062) { const k = (0.75 + 0.35 * sin(a * 23) * sin(a * 7)) * (r > 0.0054 ? 0.35 : 1) * (dy > 0.002 ? 0.6 : 1); return I.map((v) => v * k * 1.5); } return [wh[0] * sh, wh[1] * sh * 0.97, wh[2] * sh * 0.95]; }, wBone(2)); } }
export const inHead = (g) => { for (let i = 0; i < g.pos.length; i += 3) { g.pos[i + 1] += NECK[1]; g.pos[i + 2] += NECK[2]; } return g; };
export { smin, smax, cap, ell, NECK, at, col, ARM, clamp, restB };
