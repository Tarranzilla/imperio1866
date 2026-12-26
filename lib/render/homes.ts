// O que a tropa fez na trincheira: uma malha por tipo de peça, repetida por instância. Só refaz a lista quando algo muda.
import * as THREE from "three";
import type { Flame } from "./firelight";
import { PIECES, STUFF, type Item, type Piece } from "../sim/homes";
import { V0, afasta, meia, modulos, mundo, rumo, type Comodo } from "../sim/comodo";
import { clamp } from "../sim/rng";
import type { Sim } from "../sim/sim";
import type { Terrain } from "../sim/terrain";
import { mergeGeometries, paint } from "./ground";
import type { Particles } from "./fx";
import type { Foco, Fumaca } from "./fumaca";
import { FC, FD, FW, WIND } from "../sim/wild";
import { Shards, type Burst, type Part } from "./shards";

const WOOD = 0x7a5c3a, DARK = 0x54402a, CLOTH = 0xcdc2a2, ROPE = 0x9a865c, IRON = 0x2b2926;
type G = THREE.BufferGeometry;
/** Cada parte guarda a sua forma, para poder se quebrar depois. */
const INERT = new Set([IRON, 0x77716a, 0x8a8c8a, 0x8b8f90, 0xb08d3c, 0x2f4a33]), LINEN = new Set([0xe3dcc8, 0xb8b09a, 0x7f5a4a, 0x6d5f55]);
const mark = (g: G, s: Part["s"], w: number, h: number, d: number, at: THREE.Matrix4, c: number): G => {
  const L = [[w, 0], [h, 1], [d, 2]].sort((a, b) => b[0] - a[0]), e = [0, 1, 2].map((k) => new THREE.Vector3().setFromMatrixColumn(at, k)), x = e[L[0][1]], y = e[L[2][1]], z = new THREE.Vector3().crossVectors(x, y), m = INERT.has(c) ? 2 : LINEN.has(c) || s === 2 ? 1 : 0;
  g.userData.part = { s: m === 1 ? 2 : s, m, c: new THREE.Color(c), p: new THREE.Vector3().setFromMatrixPosition(at), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), d: new THREE.Vector3(L[0][0], L[2][0], L[1][0]) } satisfies Part; return g;
};
const place = (x: number, y: number, z: number, rx: number, rz: number, ry = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(new THREE.Matrix4().makeRotationZ(rz)).multiply(new THREE.Matrix4().makeRotationX(rx));
const spin = (g: G, a: number): G => { const p = g.userData.part as Part, r = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a); p.p.applyQuaternion(r); p.q.premultiply(r); return g.rotateY(a); };
/** Parte de forma livre: vale a caixa que a envolve. */
export const partOf = (g: G): Part => {
  if (g.userData.part) return g.userData.part as Part; g.computeBoundingBox(); const b = g.boundingBox!, d = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), col = g.attributes.color, hi = Math.max(d.x, d.y, d.z), lo = Math.min(d.x, d.y, d.z);
  mark(g, hi / lo < 2.4 ? 3 : 0, d.x, d.y, d.z, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z), 0); const p = g.userData.part as Part; p.c.setRGB(col.getX(0), col.getY(0), col.getZ(0)); if (p.s === 3) p.m = 2; return p;
};
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, ry = 0, rz = 0, rx = 0) => mark(paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z), c, 0.15), 0, w, h, d, place(x, y, z, rx, rz, ry), c);
export const cyl = (a: number, b: number, h: number, x: number, y: number, z: number, c: number, rx = 0, rz = 0, n = 7) => mark(paint(new THREE.CylinderGeometry(a, b, h, n).rotateX(rx).rotateZ(rz).translate(x, y, z), c, 0.15), h > (a + b) * 1.2 ? 1 : 3, a + b, h, a + b, place(x, y, z, rx, rz), c);
export const join = (L: G[]) => mergeGeometries(L.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute("uv"); return q; }))!;
/** Pano esticado entre quatro pontos, com barriga no meio. */
export function sheet(a: number[], b: number[], c: number[], d: number[], sag: number, col: number): G {
  const n = 6, P: number[] = [], I: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / n; for (let e = 0; e < 3; e++) P.push((a[e] * (1 - u) + b[e] * u) * (1 - v) + (d[e] * (1 - u) + c[e] * u) * v - (e === 1 ? sag * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) : 0)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
  const V = P.length / 3, N = I.length; for (let k = 0; k < N; k += 3) I.push(I[k] + V, I[k + 2] + V, I[k + 1] + V); P.push(...P.slice()); // verso com malha própria: a oclusão de ambiente só enxerga a face da frente
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  const V3 = (q: number[]) => new THREE.Vector3(q[0], q[1], q[2]), A = V3(a), B = V3(b), C = V3(c), Dd = V3(d), ex = B.clone().sub(A).add(C).sub(Dd).multiplyScalar(0.5), ez = Dd.clone().sub(A).add(C).sub(B).multiplyScalar(0.5), x = ex.clone().normalize(), y = ez.clone().cross(ex).normalize(), z = x.clone().cross(y);
  return mark(paint(g, col, 0.12), 2, ex.length(), 0.03, ez.length(), new THREE.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).add(C).add(Dd).multiplyScalar(0.25)), col);
}
const stool = (x: number, z: number) => [cyl(0.17, 0.16, 0.06, x, 0.42, z, WOOD, 0, 0, 9), ...[0, 1, 2].map((k) => cyl(0.022, 0.028, 0.44, x + Math.cos(k * 2.1) * 0.11, 0.2, z + Math.sin(k * 2.1) * 0.11, DARK, 0, 0, 5))];
const post = (x: number, z: number, h: number) => cyl(0.045, 0.055, h + 0.5, x, h / 2 - 0.25, z, DARK, 0, 0, 6);

/** Frente (+z) voltada para o inimigo. */
const MAKE: Record<Piece, () => G[]> = {
  fogueira: () => ([...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => paint(new THREE.DodecahedronGeometry(0.11, 0).translate(Math.cos(k * 0.785) * 0.4, 0.05, Math.sin(k * 0.785) * 0.4), 0x77716a, 0.2)), ...[0, 1, 2].map((k) => cyl(0.045, 0.055, 0.7, 0, 0.1, 0, 0x2a1f18, Math.PI / 2 - 0.25, 0, 6)).map((g, k) => spin(g, k * 1.05)), ...[-0.62, 0.62].map((x) => cyl(0.025, 0.03, 1.1, x, 0.42, 0, DARK, 0, 0, 5)), cyl(0.018, 0.018, 1.34, 0, 0.94, 0, DARK, 0, Math.PI / 2, 5), cyl(0.15, 0.12, 0.2, 0, 0.6, 0, IRON, 0, 0, 10), cyl(0.006, 0.006, 0.26, 0, 0.82, 0, IRON, 0, 0, 4), ...[0.2, 3.3].map((a) => cyl(0.13, 0.14, 0.9, 0, 0.1, 1.62, 0x6b5238, 0, Math.PI / 2, 8)).map((g, k) => spin(g, k ? 3.3 : 0.2))]),
  esteira: () => ([box(1.85, 0.03, 0.62, 0, 0.03, 0, 0xa99263), ...[-0.6, -0.2, 0.2, 0.6].map((x) => box(0.03, 0.012, 0.62, x, 0.05, 0, 0x7f6c44)), paint(new THREE.SphereGeometry(0.17, 8, 6).scale(0.8, 0.45, 1.3).translate(-0.78, 0.1, 0), 0x8f8a78, 0.1), box(0.55, 0.05, 0.6, 0.55, 0.065, 0, 0x6d5f55, 0.06)]),
  bau: () => ([box(0.72, 0.36, 0.44, 0, 0.19, 0, 0x6d4a2a), paint(new THREE.CylinderGeometry(0.22, 0.22, 0.72, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.6, 1).translate(0, 0.37, 0), 0x7d5733, 0.15), ...[-0.25, 0.25].map((x) => box(0.05, 0.38, 0.46, x, 0.2, 0, IRON)), box(0.09, 0.1, 0.03, 0, 0.33, -0.23, 0xb08d3c)]),
  lenha: () => ([...[0, 1, 2, 3].map((k) => cyl(0.085, 0.09, 1, 0, 0.09, -0.29 + k * 0.19, k % 2 ? 0x6b5238 : 0x5d452e, 0, Math.PI / 2)), ...[0, 1, 2].map((k) => cyl(0.08, 0.085, 0.95, 0.03, 0.25, -0.2 + k * 0.19, 0x73583b, 0, Math.PI / 2)), ...[0, 1].map((k) => cyl(0.075, 0.08, 0.98, -0.02, 0.4, -0.1 + k * 0.18, 0x644c33, 0, Math.PI / 2)), cyl(0.018, 0.02, 0.7, 0.62, 0.32, 0.1, WOOD, 0.35), box(0.03, 0.09, 0.2, 0.62, 0.62, 0.22, 0x8a8c8a)]),
  banco: () => ([paint(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 9, 1, false, 0, Math.PI).rotateZ(-Math.PI / 2).translate(0, 0.42, 0), 0x73583b, 0.15), box(1.5, 0.05, 0.32, 0, 0.42, 0, 0x9a7a4e), ...[-0.55, 0.55].flatMap((x) => [-0.1, 0.1].map((z) => cyl(0.03, 0.035, 0.5, x, 0.18, z, DARK, 0, 0, 5)))]),
  poste: () => ([post(0, 0, 2.15), box(0.5, 0.05, 0.05, 0.2, 2.05, 0, DARK), cyl(0.006, 0.006, 0.14, 0.4, 1.96, 0, IRON, 0, 0, 4), cyl(0.03, 0.08, 0.06, 0.4, 1.89, 0, IRON), cyl(0.075, 0.075, 0.03, 0.4, 1.66, 0, IRON), ...[0, 1, 2, 3].map((k) => cyl(0.006, 0.006, 0.2, 0.4 + Math.cos(k * 1.571) * 0.065, 1.76, Math.sin(k * 1.571) * 0.065, IRON, 0, 0, 4)), box(0.05, 0.16, 0.02, 0, 1.45, -0.06, 0x5d4526), box(0.32, 0.12, 0.02, 0, 1.5, -0.07, 0xa58a5c, 0, 0.05)]),
  toldo: () => ([post(-1.35, -1.25, 1.75), post(1.35, -1.25, 1.75), post(-1.35, 0.7, 2.25), post(1.35, 0.7, 2.25), sheet([-1.5, 1.72, -1.4], [1.5, 1.72, -1.4], [1.45, 2.2, 0.85], [-1.45, 2.2, 0.85], 0.16, CLOTH), sheet([-1.5, 1.45, -1.48], [1.5, 1.45, -1.48], [1.5, 1.72, -1.4], [-1.5, 1.72, -1.4], 0, 0xb9ad8c), ...[-1.4, 1.4].map((x) => cyl(0.008, 0.008, 1.95, x, 0.86, -1.85, ROPE, 0.62, 0, 4))]),
  alcova: () => ([...[-1.45, 1.45].flatMap((x) => [post(x, -1.35, 0.75), post(x, 0.9, 1.25)]), ...[-1.45, 0, 1.45].map((x) => cyl(0.05, 0.05, 2.6, x, 1, -0.22, DARK, Math.PI / 2 - 0.22, 0, 6)), sheet([-1.62, 0.78, -1.5], [1.62, 0.78, -1.5], [1.62, 1.3, 1.02], [-1.62, 1.3, 1.02], 0.05, 0x7b6a48), ...[-1.1, -0.35, 0.4, 1.15].map((x) => box(0.68, 0.05, 2.4, x, 1.09, -0.24, 0x6f5f3e, 0, 0, -0.205))]),
  cadeira: () => ([box(0.42, 0.04, 0.4, 0, 0.44, 0, 0x8c6a42), ...[-0.18, 0.18].flatMap((x) => [cyl(0.02, 0.025, 0.55, x, 0.17, -0.17, DARK, 0, 0, 5), cyl(0.02, 0.025, 1.05, x, 0.42, 0.18, DARK, 0.06, 0, 5)]), box(0.4, 0.09, 0.03, 0, 0.86, 0.21, WOOD), box(0.4, 0.07, 0.03, 0, 0.68, 0.2, WOOD)]),
  mesa: () => ([box(1.15, 0.05, 0.72, 0, 0.72, 0, 0x8f6f47), ...[-0.3, 0, 0.3].map((z) => box(1.15, 0.008, 0.012, 0, 0.748, z * 0.8, DARK)), ...[-0.48, 0.48].flatMap((x) => [-0.26, 0.26].map((z) => cyl(0.03, 0.035, 0.95, x, 0.24, z, DARK, 0, 0, 5))), ...[1.5708, -1.5708, 0].flatMap((a) => stool(Math.sin(a) * 0.95, Math.cos(a) * 0.85)), cyl(0.045, 0.045, 0.22, 0.32, 0.86, -0.18, 0x2f4a33, 0, 0, 8), cyl(0.016, 0.02, 0.09, 0.32, 1.01, -0.18, 0x2f4a33, 0, 0, 6), ...[[-0.3, 0.12], [0.2, 0.2]].map(([x, z]) => cyl(0.04, 0.035, 0.08, x, 0.785, z, 0x8b8f90, 0, 0, 8)), ...[0, 1, 2, 3, 4].map((k) => box(0.06, 0.004, 0.09, -0.05 + (k % 3) * 0.08, 0.75 + k * 0.001, -0.05 + (k >> 1) * 0.06, k % 2 ? 0xe9e2cf : 0xb23a2c, k * 0.9))]),
  varal: () => ([post(-1.5, 0, 1.75), post(1.5, 0, 1.75), cyl(0.008, 0.008, 3, 0, 1.68, 0, ROPE, 0, Math.PI / 2, 4), box(0.42, 0.5, 0.02, -0.85, 1.42, 0, 0xe3dcc8, 0, 0.03), box(0.14, 0.34, 0.02, -1.13, 1.48, 0, 0xe3dcc8, 0, -0.25), box(0.14, 0.34, 0.02, -0.57, 1.48, 0, 0xe3dcc8, 0, 0.25), box(0.18, 0.62, 0.02, 0, 1.36, 0, 0xb8b09a, 0, 0.03), box(0.18, 0.62, 0.02, 0.2, 1.36, 0, 0xb8b09a, 0, -0.03), box(0.6, 0.45, 0.02, 0.92, 1.45, 0, 0x7f5a4a, 0, 0.02)]),
  barraca: () => ([post(0, -1.2, 1.55), post(0, 1.2, 1.55), cyl(0.03, 0.03, 2.6, 0, 1.53, 0, DARK, Math.PI / 2, 0, 5), sheet([0, 1.57, -1.3], [0, 1.57, 1.3], [1.25, 0.05, 1.3], [1.25, 0.05, -1.3], 0.06, CLOTH), sheet([0, 1.57, 1.3], [0, 1.57, -1.3], [-1.25, 0.05, -1.3], [-1.25, 0.05, 1.3], 0.06, 0xc2b693), sheet([-1.22, 0.05, 1.28], [1.22, 0.05, 1.28], [0, 1.55, 1.28], [0, 1.55, 1.28], 0, 0xb3a783), ...[[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]].map(([x, z]) => cyl(0.02, 0.025, 0.3, x, 0.08, z, DARK, 0, x > 0 ? -0.4 : 0.4, 5)), box(1.9, 0.03, 2.1, 0, 0.03, 0, 0x8a7a55)]),
  ramal: () => [], cova: () => [], // só terra: quem as desenha é `talho.ts`
  escora: () => ([box(1.8, 1.03, 0.03, 0, 0.5, 0.155, 0x3d2e1f, 0, 0, 0.09), ...Array.from({ length: 8 }, (_, k) => { const y = 0.055 + k * 0.132, g = (k * 0.37) % 1; return cyl(0.058 + g * 0.012, 0.072 - g * 0.01, 1.78, 0, y, 0.045 + y * 0.09, [0x6b5238, 0x7a6040, 0x5d4a33, 0x73583b][(k * 3) % 4], 0, Math.PI / 2 + (g - 0.5) * 0.03, 7); }), ...[-0.6, 0.02, 0.61].flatMap((x, k) => { const h = 1.24 + ((k * 0.61) % 1) * 0.16; return [cyl(0.036, 0.042, h + 0.3, x, h / 2 - 0.15, -0.025 + 0.05, DARK, 0.09, 0, 6), cyl(0.008, 0.036, 0.11, x, h + 0.05, 0.085, 0xa08258, 0.09, 0, 6)]; })]),
  tarimba: () => ([...[-0.36, 0.36].flatMap((x) => [cyl(0.034, 0.04, 1.8, x, 0.155, -0.03, WOOD, Math.PI / 2, 0, 6), ...[-0.8, 0.74].map((z) => cyl(0.035, 0.03, 0.42, x, 0, z, DARK, 0, 0, 5))]), ...[-0.72, 0, 0.68].map((z) => cyl(0.026, 0.03, 0.78, 0, 0.15, z, 0x6b5238, 0, Math.PI / 2, 5)),
    box(0.7, 0.075, 1.7, 0, 0.2, -0.03, 0xb59b5c), ...Array.from({ length: 22 }, (_, k) => { const a = (k * 0.618) % 1, s = k & 1 ? 1 : -1; return box(0.3, 0.008, 0.02, s * (0.2 + 0.13 * ((k * 0.37) % 1)), 0.236 + (k % 3) * 0.003, -0.84 + a * 1.62, [0xc9b06c, 0xa58a4c, 0xd6c07e][k % 3], (a - 0.5) * 2.2, -s * 0.12); }),
    box(0.62, 0.045, 0.3, 0.02, 0.255, -0.72, 0x6d5f55, 0.05), box(0.6, 0.03, 0.27, 0.02, 0.29, -0.72, 0x7f5a4a, 0.03), paint(new THREE.SphereGeometry(0.17, 9, 7).scale(1.45, 0.55, 0.9).translate(0, 0.27, 0.66), 0x8f8a78, 0.12), cyl(0.05, 0.05, 0.5, 0, 0.29, 0.82, 0x6d5f55, 0, Math.PI / 2, 8)]),
  telhado: () => ([...armacao(), ...lanco(-1.02, 1.28, 0.05, 0x6f5f3e, 0), ...lanco(-0.98, 1.24, 0.17, 0x6a6238, -0.03).map(relva), ...beira(0, -1.02, 0.05, -0.98, 0.17, 0x5a4630), ...beira(1, 1.28, 0.05, 1.24, 0.17, 0x5a4630), ...[0, 5].map((k) => { const x = k ? 0.85 : -0.85, a = DENTE[0][k], b = DENTE[1][k]; return sheet([x, queda(a - 1.02) + 0.05, a - 1.02], [x, queda(b + 1.28) + 0.05, b + 1.28], [x, queda(b + 1.24) + 0.17, b + 1.24], [x, queda(a - 0.98) + 0.17, a - 0.98], 0, 0x54422c); }),
    ...Array.from({ length: 170 }, (_, k) => { const m = (k / 5) | 0, x = (((m * 0.618) % 1) - 0.5) * 1.56 + (((k * 0.37) % 1) - 0.5) * 0.12, z = -0.9 + ((m * 0.367) % 1) * 2.08 + (((k * 0.71) % 1) - 0.5) * 0.12, h = 0.1 + ((k * 0.77) % 1) * 0.14; return folha(x, queda(z) + 0.17, z, h, k); }), cyl(0.055, 0.06, 0.62, -0.31, queda(1.2) + 0.2, 1.2, 0x6b5238, 0, Math.PI / 2 + 0.03, 7), cyl(0.045, 0.052, 0.74, 0.4, queda(1.16) + 0.2, 1.16, 0x5d4a33, 0, Math.PI / 2 - 0.04, 7), cyl(0.05, 0.055, 0.88, -0.22, queda(-0.98) + 0.2, -0.98, 0x5d4a33, 0, Math.PI / 2 - 0.03, 7), cyl(0.042, 0.05, 0.5, 0.45, queda(-0.88) + 0.2, -0.88, 0x6b5238, 0, Math.PI / 2 + 0.04, 7)]),
};
/** Caimento do telhado do cômodo: alto na passagem dos fundos, baixo do lado do inimigo. */
const queda = (z: number) => 1.88 - (z + 1.02) * 0.27, armacao = () => [...[-0.79, 0.79].flatMap((x) => [-0.985, 0.915].map((z) => { const h = queda(z) - 0.06; return cyl(0.043, 0.052, h + 0.9, x, h / 2 - 0.45, z, DARK, 0, 0, 6); })), ...[-0.985, 0.915].map((z) => cyl(0.045, 0.05, 1.7, 0, queda(z) - 0.09, z, DARK, 0, Math.PI / 2, 6)), ...[-0.62, -0.21, 0.21, 0.62].map((x, k) => cyl(0.032, 0.036, 2.42, x, queda(0.13) - 0.012, 0.13, k & 1 ? 0x6b5238 : 0x5d4a33, Math.PI / 2 + 0.264, 0, 6))];
/** Beiradas desencontradas do telhado, na frente e atrás: as pontas recuam, e nenhum telhado termina em linha reta. */
const DENTE = [[0.2, -0.05, 0.04, -0.08, 0.03, 0.15], [-0.17, 0.05, -0.07, 0.06, -0.02, -0.22]], TIRAS = [0, 1, 2, 3, 4], xDe = (k: number) => -0.85 + 0.34 * k;
const lanco = (z0: number, z1: number, y: number, c: number, sag: number) => TIRAS.map((k) => { const P = ([k, k + 1] as const).flatMap((e) => [[xDe(e), z0 + DENTE[0][e]], [xDe(e), z1 + DENTE[1][e]]]).map(([x, z]) => [x, queda(z) + y, z]); return sheet(P[0], P[2], P[3], P[1], sag, c); });
const beira = (fim: 0 | 1, z0: number, y0: number, z1: number, y1: number, c: number) => TIRAS.map((k) => { const a = DENTE[fim][k], b = DENTE[fim][k + 1]; return sheet([xDe(k), queda(z0 + a) + y0, z0 + a], [xDe(k + 1), queda(z0 + b) + y0, z0 + b], [xDe(k + 1), queda(z1 + b) + y1, z1 + b], [xDe(k), queda(z1 + a) + y1, z1 + a], 0, c); });
const folha = (x: number, y: number, z: number, h: number, k: number) => mark(paint(new THREE.ConeGeometry(0.011, h, 3, 1, true).translate(0, h * 0.42, 0).rotateX((((k * 0.31) % 1) - 0.5) * 1.3).rotateZ((((k * 0.53) % 1) - 0.5) * 1.3).translate(x, y, z), [0x8d8a4a, 0xa89c5a, 0x6f7a3c][k % 3], 0.2), 2, 0.02, h, 0.02, place(x, y, z, 0, 0), 0x7d7a42);
/** Leiva desigual: terra à mostra entre manchas de capim. */
const relva = (g: G): G => { const p = g.attributes.position, c = g.attributes.color, a = new THREE.Color(0x5f4a30), b = new THREE.Color(0x747a3e), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { const v = Math.sin(p.getX(i) * 7.1 + p.getZ(i) * 3.3) * Math.cos(p.getZ(i) * 5.7 - p.getX(i) * 2.9); q.copy(a).lerp(b, clamp(0.5 + v * 0.7, 0, 1)); c.setXYZ(i, q.r, q.g, q.b); } return g; };
/** Cobertura paraguaia: palha em cinco fiadas, cada uma por cima da de baixo, com a franja solta. */
const palha = () => [...armacao(), ...lanco(-1.02, 1.24, 0.035, 0x8a7645, 0), ...[0, 1, 2, 3, 4].flatMap((j) => { const z0 = 0.86 - j * 0.47, z1 = Math.min(1.36, z0 + 0.6), y = 0.075, a = Math.max(-1.04, z0), c = [0xb39c5e, 0xa68f52, 0xbda769][j % 3], e0 = -[0.8, 0.9, 0.83, 0.92, 0.79][j], e1 = [0.86, 0.79, 0.91, 0.82, 0.88][j]; return [sheet([e0, queda(a) + y, a], [e1, queda(a) + y, a], [e1, queda(z1) + y + 0.085, z1], [e0, queda(z1) + y + 0.085, z1], 0, c), sheet([e0, queda(z1) + y + 0.085, z1], [e1, queda(z1) + y + 0.085, z1], [e1, queda(z1 - 0.02) + y - 0.02, z1 - 0.02], [e0, queda(z1 - 0.02) + y - 0.02, z1 - 0.02], 0, 0x7d6839), ...Array.from({ length: 34 }, (_, k) => { const g = ((k * 0.618 + j * 0.31) % 1), l = 0.13 + g * 0.17 + 0.07 * Math.sin(k * 0.55 + j * 2.1), x = e0 + 0.022 + (k * (e1 - e0 - 0.044)) / 33, z = z1 + l * 0.22; return mark(paint(new THREE.BoxGeometry(0.036 + g * 0.022, 0.014, l).rotateX(0.3).rotateY((g - 0.5) * 0.22).translate(x, queda(z) + y + 0.078, z), g > 0.6 ? 0xc2ac6c : g > 0.3 ? 0xb39c5e : 0xa99355, 0.15), 2, 0.1, 0.02, l, place(x, queda(z) + y + 0.078, z, 0.3, 0), 0xb39c5e); })]; }), ...beira(0, -1.04, 0.165, -1.02, 0.03, 0x7d6839), cyl(0.05, 0.055, 1.7, 0, queda(-1.02) + 0.16, -1.02, 0xa68f52, 0, Math.PI / 2, 7)];
/** Forma desenhada: quase sempre a própria peça; o telhado muda conforme o lado. */
type Forma = Piece | "palha" | "fogo"; // fogo: a fogueira da área de descanso, sem os troncos de sentar
const FORMAS: Forma[] = [...PIECES, "palha", "fogo"], forma = (o: Item): Forma => (o.k === "telhado" && o.side === 1 ? "palha" : o.k === "fogueira" && o.com ? "fogo" : o.k), faz = (k: Forma) => (k === "palha" ? palha() : k === "fogo" ? MAKE.fogueira().slice(0, -2) : MAKE[k]());

/** Peça que pega fogo por um ponto e é tomada a partir dele: depressa para cima, devagar para baixo. `aQ`: o ponto, no espaço da peça, e a quantos metros dele a queima já chegou. `aB`: quanta brasa resta. */
const ARDE_V = "attribute vec4 aQ; attribute float aB; varying vec4 vQ; varying vec3 vP0; varying float vB;", ARDE_V2 = "vP0=position; vQ=vec4(0.); vB=0.;\n#ifdef USE_INSTANCING\nvQ=aQ; vB=aB;\n#endif\n";
const RUIDO = /* glsl */ `varying vec4 vQ; varying vec3 vP0; varying float vB; float h3(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float longe(vec3 p){ vec3 d=p-vQ.xyz; d.y*=d.y>0.?.45:2.2; return length(d); }`;
/** A mesma distância do shader: subir custa menos da metade, descer custa o dobro. */
const longe = (x: number, y: number, z: number) => Math.hypot(x, y * (y > 0 ? 0.45 : 2.2), z);
/** Madeira: tosta, passa uma linha de brasa e fica carvão, com gretas acesas enquanto está quente. */
const lenhoso = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }); m.customProgramCacheKey = () => "lenha";
  m.onBeforeCompile = (h) => {
    h.vertexShader = h.vertexShader.replace("#include <common>", "#include <common>\n" + ARDE_V).replace("#include <begin_vertex>", "#include <begin_vertex>\n" + ARDE_V2);
    h.fragmentShader = h.fragmentShader.replace("#include <common>", "#include <common>\n" + RUIDO + " float linha=0., greta=0.;").replace("#include <color_fragment>", `#include <color_fragment>
      if(vQ.w>0.){ float r=n3(vP0*vec3(5.,5.,5.)+vQ.xyz)*.6+n3(vP0*17.)*.4, e=vQ.w-longe(vP0)+(r-.5)*.5, c=smoothstep(0.,.16,e); diffuseColor.rgb*=mix(vec3(1.),vec3(.55,.38,.25),smoothstep(-.35,0.,e)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.026,.024)*(.6+r),c); linha=smoothstep(-.04,.02,e)*smoothstep(.16,.05,e); greta=c*smoothstep(.6,.85,n3(vP0*31.)*.55+r*.45); }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=(vec3(3.,.68,.07)*linha+vec3(1.1,.17,.018)*greta)*vB;");
  }; return m;
};
/** Pano que queima: abre buracos irregulares a partir do ponto onde pegou, com a beira em brasa. */
const burning = (vaza = false) => { // `vaza`: vista de cima e de perto, a cobertura se pontilha e deixa ver quem dorme; a sombra continua inteira
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }); m.customProgramCacheKey = () => "pano" + vaza;
  m.onBeforeCompile = (h) => {
    h.vertexShader = h.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vL;\n" + ARDE_V).replace("#include <begin_vertex>", "#include <begin_vertex>\n" + ARDE_V2 + "vL=position+fract(instanceMatrix[3].xyz*.37)*9.;" + (vaza ? "vP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;" : "")); if (vaza) { h.vertexShader = "varying vec3 vP;\n" + h.vertexShader; h.fragmentShader = "varying vec3 vP;\n" + h.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      { vec3 d=cameraPosition-vP; float L=length(d), k=smoothstep(45.,32.,L)*smoothstep(.22,.5,d.y/L)*.74; vec2 g=mod(floor(gl_FragCoord.xy),4.), a=mod(g,2.), b=floor(g*.5); float x=a.x+a.y-2.*a.x*a.y, y=b.x+b.y-2.*b.x*b.y; if((x*2.+a.y)*.25+(y*2.+b.y)*.0625+.03<k) discard; }`); }
    h.fragmentShader = h.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vL; ${RUIDO}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      if(vQ.w>0.){ float r=n3(vL*2.1)*.62+n3(vL*6.3)*.28+n3(vL*17.)*.1, e=longe(vP0)-vQ.w+(r-.5)*.9; if(e<0.) discard; diffuseColor.rgb*=mix(vec3(.1,.08,.07),vec3(1.),smoothstep(.02,.38,e)); totalEmissiveRadiance+=vec3(3.2,.75,.08)*(1.-smoothstep(0.,.05,e))*vB; }`);
  }; return m;
};
const CLOTH_END = 0.5;

/** A planta riscada no chão enquanto se cava: estaquinhas e corda ao longo do contorno, da boca do corredor até ela mesma. */
class Marcacao {
  group = new THREE.Group(); private mesh: THREE.Mesh | null = null; private mat: THREE.Material; private feita = "";
  constructor(mat: THREE.Material) { this.mat = mat; }
  faz(L: Comodo[], T: Terrain) {
    const G = 0.42, ch = L.map((c) => `${c.t.id}:${c.x.toFixed(1)}`).join(); if (ch === this.feita) return; this.feita = ch; if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; } if (!L.length) return; const P: G[] = [], up = new THREE.Vector3(0, 1, 0);
    for (const c of L) {
      const lado = (s: number) => [2.4, 3].map((v): [number, number] => [rumo(c, v) + s * (meia(c, v) + G), v]), N = [...lado(1), ...afasta(c, G).filter((_, k, B) => k > 0 && k < B.length - 1 && k & 1), ...lado(-1).reverse()];
      const E = N.map(([q, r]) => { const p = mundo(c, q, r), x = Math.floor(p.x), z = Math.floor(p.z), i = T.idx(x, z), j = T.idx(x, z + 1), s = p.x - x, t = p.z - z; return new THREE.Vector3(p.x, (T.base[i] * (1 - s) + T.base[i + 1] * s) * (1 - t) + (T.base[j] * (1 - s) + T.base[j + 1] * s) * t, p.z); }); // fincadas no terreno de antes da obra, fora da parede
      E.forEach((p, k) => { P.push(cyl(0.022, 0.026, 0.75, p.x, p.y + 0.12, p.z, k & 1 ? 0x8a6a42 : WOOD, 0, 0, 5)); if (!k) return; const o = E[k - 1], y = 0.4; let q = o.clone(); q.y += y; for (let n = 1; n <= 4; n++) { const u = n / 4, e = o.clone().lerp(p, u); e.y += y - 0.07 * Math.sin(u * Math.PI); const g = e.clone().sub(q), l = g.length(); P.push(paint(new THREE.CylinderGeometry(0.009, 0.009, l + 0.01, 4).applyMatrix4(new THREE.Matrix4().compose(q.clone().add(e).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, g.divideScalar(l)), new THREE.Vector3(1, 1, 1))), 0xcbb98a)); q = e; } });
    }
    this.mesh = new THREE.Mesh(join(P), this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.group.add(this.mesh);
  }
}

interface Brasa { o: Item; x: number; y: number; z: number; /** Distância até a ponta mais longe. */ fim: number; /** Quanto já queimou, sem degraus. */ v: number; em: { im: THREE.InstancedMesh; i: number; pano: boolean }[] }
const COM_PANO = new Set<Piece>(["toldo", "barraca", "varal", "esteira", "tarimba"]);

export class HomesView {
  group = new THREE.Group(); private pools = new Map<string, THREE.InstancedMesh>(); private mat = lenhoso(); private fabric = burning(); private teto = burning(true); private marca: Marcacao; private glow: THREE.InstancedMesh; private lampC = new THREE.MeshBasicMaterial({ color: 0xffb35c }); private raw = new Map<Forma, G[]>(); private bare = new Set<number>(); shards: Shards; private seen = -1; private dug = -1; private spark = 0; private yaw = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private v = new THREE.Vector3(); private list: Item[] = [];
  private sim: Sim;
  constructor(sim: Sim) { this.sim = sim; this.shards = new Shards(sim.ter); this.group.add(this.shards.group); this.glow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), this.lampC, 256); this.glow.count = 0; this.glow.frustumCulled = false; this.group.add(this.glow); this.marca = new Marcacao(this.mat); this.group.add(this.marca.group); }
  private y(o: Item) { const T = this.sim.ter; if (o.com) return o.com.chao + (o.k === "telhado" ? this.beira(o.com, true) + (o.com.tipo === "descanso" ? 0.3 : 0) + o.look * 0.07 : 0); return o.k === "toldo" || o.k === "alcova" ? T.base[T.idx(o.x, o.z)] : T.at(o.x, o.z); } // o teto se apoia na borda, não no fundo
  /** Quanto o terreno natural passa da altura de projeto na frente do cômodo: o telhado sobe junto, e as escoras se esticam. */
  private beira(c: Comodo, alto = false, x = 0, z = 0) { const T = this.sim.ter; if (!alto) { const h = T.base[T.idx(x, z)] - c.chao; return clamp(h / 1.05, 0.7, 1.5); } let h = 0; for (const a of modulos(c)) { const p = mundo(c, a, V0 - 0.4); h = Math.max(h, T.base[T.idx(p.x, p.z)] - c.chao); } return clamp(h - 1.1, 0, 0.5); }
  private camas: Item[] = [];
  /** Altura do estrado, da manta ou da trouxa sobre o piso, para quem se deita ou pisa ali; zero fora das camas. */
  cama(x: number, z: number) {
    let m = 0; for (const o of this.camas) { const X = x - o.x, Z = z - o.z; if (X * X + Z * Z > 1.1) continue; const c = Math.cos(o.f), s = Math.sin(o.f), a = Math.abs(X * c - Z * s), b = X * s + Z * c; if (a > 0.4 || b > 0.93 || b < -0.95) continue; const q = a / 0.25, t = (b - 0.7) / 0.2, e = 1 - q * q * 0.5 - t * t; m = Math.max(m, b < -0.56 && b > -0.88 && a < 0.32 ? 0.3 : 0.235 + (e > 0 ? 0.11 * Math.sqrt(e) : 0)); } return m;
  }
  /** Rumo da cabeceira da cama debaixo deste ponto. */
  cabeceira(x: number, z: number) { let f: number | null = null, d = 0.6; for (const o of this.camas) { const e = Math.hypot(x - o.x, z - o.z); if (e < d) { d = e; f = o.f; } } return f; }
  private parts(k: Forma): G[] { let P = this.raw.get(k); if (!P) this.raw.set(k, (P = faz(k))); return P; }
  private cut = new Map<Forma, Part[]>(); private pieces(k: Forma): Part[] { let P = this.cut.get(k); if (!P) this.cut.set(k, (P = this.parts(k).map(partOf))); return P; }
  private aim(o: Item, force: number, dx = 0, dz = 0, y = this.y(o)): Burst { return { x: o.x, y, z: o.z, f: o.f, k: 0.6 + 0.4 * o.p, look: o.look, dx, dz, force, char: o.char, fire: o.fire > 0 }; }
  /** Os materiais das peças, que só nascem quando a tropa faz a primeira. */ get amostras() { return [this.mat, this.fabric, this.teto]; }
  /** O golpe que a simulação avisou: pedaços da peça inteira, ou só lascas. */
  smash(o: Item, y: number, dx: number, dz: number, f: number, all: boolean) { const b = this.aim(o, f, dx, dz, y); if (all) this.shards.burst(this.pieces(forma(o)), b, this.bare.has(o.id) ? "resto" : undefined); else this.shards.chips(b, STUFF[o.k].hi); }
  /** `chao`: versão do terreno a acompanhar; a batalha a segura um pouco enquanto se cava. */
  update(chao = this.sim.ter.digVersion) {
    const S = this.sim, H = S.homes; if (this.seen !== H.version || this.dug !== chao) {
      this.seen = H.version; this.dug = chao; this.list = H.items; this.camas = this.list.filter((o) => o.k === "tarimba" && o.p >= 1 && o.char < CLOTH_END); this.marca.faz(H.comodos().map((q) => q.com).filter((c) => !this.list.some((o) => o.com === c && o.e! > 1)), S.ter); const by = new Map<Forma, Item[]>(); for (const o of this.list) if (o.p > 0) { const k = forma(o), l = by.get(k); if (l) l.push(o); else by.set(k, [o]); }
      for (const [id, b] of this.brasas) { b.em.length = 0; if (!this.list.includes(b.o)) this.brasas.delete(id); } const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), v = new THREE.Vector3(), s = new THREE.Vector3(), tip = new THREE.Quaternion(), ax = new THREE.Vector3();
      for (const k of FORMAS) for (const cloth of [false, true]) { // pano à parte: queima antes da armação
        const L = (by.get(k) ?? []).filter((o) => !cloth || o.char < CLOTH_END), key = k + (cloth ? "~" : ""); let im = this.pools.get(key); if (!L.length) { if (im) im.count = 0; continue; }
        if (!im || im.instanceMatrix.count < L.length) { const P = this.parts(k).filter((g) => (partOf(g).m === 1) === cloth); if (!P.length) continue; const g = im?.geometry ?? join(P); if (im) { this.group.remove(im); im.dispose(); } im = new THREE.InstancedMesh(g, cloth ? (L[0].com && (k === "telhado" || k === "palha") ? this.teto : this.fabric) : this.mat, Math.max(16, L.length * 2)); g.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count), 1)); g.setAttribute("aQ", new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 4), 4)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.setColorAt(0, c); this.pools.set(key, im); this.group.add(im); }
        L.forEach((o, i) => { // avariada ou queimada, a peça entorta e cede
          const e = (0.15 + 0.85 * o.p) * (1 - 0.14 * o.rot), a = o.look * 40, l = (1 - o.hp) * 0.24 + o.char * 0.05 + o.rot * 0.2; im!.setMatrixAt(i, m.compose(v.set(o.x, this.y(o), o.z), q.setFromAxisAngle(up, o.f).premultiply(tip.setFromAxisAngle(ax.set(Math.cos(a), 0, Math.sin(a)), l)), s.set((0.6 + 0.4 * o.p) * (o.w ?? 1), o.com && o.k === "escora" ? e * this.beira(o.com, false, o.x + Math.sin(o.f) * 0.9, o.z + Math.cos(o.f) * 0.9) : e, 0.6 + 0.4 * o.p)));
          const w = 0.78 + o.look * 0.3; if (o.side) c.setRGB(w * 1.05, w * 0.93, w * 0.8); else c.setRGB(w, w * 0.99, w * 0.95); im!.setColorAt(i, c); if (o.char) { const b = this.brasa(o); b.em.push({ im: im!, i, pano: cloth }); this.tinge(b, b.em[b.em.length - 1]); } else im!.geometry.attributes.aQ.setW(i, 0); });
        im.geometry.attributes.aB.needsUpdate = im.geometry.attributes.aQ.needsUpdate = true;
        im.count = L.length; im.instanceMatrix.needsUpdate = true; im.instanceColor!.needsUpdate = true;
      }
      for (const o of this.list) if (o.char >= CLOTH_END && !this.bare.has(o.id)) { this.bare.add(o.id); this.shards.burst(this.pieces(forma(o)), { ...this.aim(o, 0.05), char: 0.8 }, "pano"); } // o pano se solta em trapos
    }
    this.avanca(S.t); const dark = 1 - S.light, lamps = this.lamps(), m = new THREE.Matrix4(); this.glow.visible = dark > 0.25; this.glow.count = Math.min(256, lamps.length); const at = (o: Item) => this.wick(o);
    if (this.glow.visible) { lamps.slice(0, 256).forEach((o, i) => this.glow.setMatrixAt(i, m.makeTranslation(...at(o)))); this.glow.instanceMatrix.needsUpdate = true; this.lampC.color.setRGB(5 * dark, 2.7 * dark, 0.9 * dark); }
  }
  /** Onde cada peça queimada pegou fogo, até onde a queima já chegou e em que malhas ela está agora. */
  private brasas = new Map<number, Brasa>(); private agora = 0;
  private brasa(o: Item): Brasa {
    let b = this.brasas.get(o.id); if (b) return b; const S = this.sim, F = S.wild, B = new THREE.Box3(); for (const g of this.parts(forma(o))) { if (!g.boundingBox) g.computeBoundingBox(); B.union(g.boundingBox!); }
    // de onde veio: da peça vizinha que já ardia, do capim aceso ou de uma árvore; se foi granada, um lado qualquer
    let dx = 0, dz = 0, alto = 0.35, d = 1e9; const de = (x: number, z: number, lim: number, h: number) => { const e = Math.hypot(x - o.x, z - o.z); if (e < d && e < lim && e > 0.05) { d = e; dx = x - o.x; dz = z - o.z; alto = h; } };
    for (const q of this.list) if (q !== o && q.fire > 0 && q.char > o.char) de(q.x, q.z, (q.r + o.r) * 0.8 + 2, 0.45);
    const X = (o.x / FC) | 0, Z = (o.z / FC) | 0; for (let b2 = -2; b2 <= 2; b2++) for (let a = -2; a <= 2; a++) { const i = X + a, j = Z + b2; if (i >= 0 && j >= 0 && i < FW && j < FD && F.heat[j * FW + i] > 0) de(i * FC + 1, j * FC + 1, 4, 0.05); } for (const t of F.blazing) de(t.x, t.z, 5, 0.8);
    if (d > 1e8) { const a = o.look * 6.28 + 1; dx = Math.sin(a) - WIND.x * 0.5; dz = Math.cos(a); } const L = Math.hypot(dx, dz) || 1, c = Math.cos(o.f), s = Math.sin(o.f), lx = (dx * c - dz * s) / L, lz = (dx * s + dz * c) / L;
    const x = clamp(lx * 9, B.min.x, B.max.x) * 0.92, z = clamp(lz * 9, B.min.z, B.max.z) * 0.92, y = B.min.y + (B.max.y - B.min.y) * alto; let fim = 0; for (const a of [B.min.x, B.max.x]) for (const e of [B.min.y, B.max.y]) for (const g of [B.min.z, B.max.z]) fim = Math.max(fim, longe(a - x, e - y, g - z));
    this.brasas.set(o.id, (b = { o, x, y, z, fim: fim + 0.5, v: o.char > 0.06 ? o.char : 0, em: [] })); return b;
  }
  /** Até onde a queima chegou, em metros a partir do ponto. O pano tem de sumir todo quando os trapos caem. */
  private raio(b: Brasa, pano: boolean) { return b.v <= 0 ? 0 : b.fim * Math.min(1, b.v / (pano ? CLOTH_END * 0.94 : 0.62)); }
  private tinge(b: Brasa, e: Brasa["em"][0]) { const A = e.im.geometry.attributes; A.aQ.setXYZW(e.i, b.x, b.y, b.z, this.raio(b, e.pano)); A.aB.setX(e.i, b.o.fire > 0 ? 1 : 0.45 * Math.max(0, 1 - b.o.rot * 4)); }
  /** A simulação queima as peças de segundo em segundo; o desenho anda a cada quadro. */
  private avanca(t: number) {
    const dt = clamp(t - this.agora, 0, 1); this.agora = t; if (dt <= 0) return; for (const b of this.brasas.values()) { if (b.v >= b.o.char) continue; b.v = Math.min(b.o.char, Math.max(b.v + (1.15 / Math.max(1, STUFF[b.o.k].burn)) * dt, b.o.char - 0.08)); for (const e of b.em) { this.tinge(b, e); e.im.geometry.attributes.aQ.needsUpdate = true; } }
  }
  /** Peças em chamas, para a coluna de fumaça. */
  focos(out: Foco[]) { for (const o of this.list) if (o.fire > 0) { const v = Math.min(1, 0.08 + o.char * 4) * Math.min(1, o.fire / 7 + 0.2); out.push({ x: o.x, y: this.y(o) + STUFF[o.k].hi * 0.8, z: o.z, q: (0.35 + 0.7 * o.r) * v, tom: o.char < CLOTH_END && COM_PANO.has(o.k) ? 0.92 : 0.7 }); } }
  private lamps() { return this.list.filter((o) => o.k === "poste" && o.p >= 1 && !o.char && this.sim.homes.all.get(o.t)?.lit); }
  private wick(o: Item): [number, number, number] { return [o.x + Math.cos(o.f) * 0.4, this.y(o) + 1.76, o.z - Math.sin(o.f) * 0.4]; }
  /** Lampiões, fogueiras e peças em chamas, para iluminar em volta. */
  flames(out: Flame[]) {
    for (const o of this.lamps()) { const [x, y, z] = this.wick(o); out.push({ x, y, z, i: 9, dance: 0.2 }); } for (const o of this.fires()) out.push({ x: o.x, y: this.y(o) + 0.6, z: o.z, i: 16, dance: 1 });
    for (const o of this.list) if (o.fire > 0) out.push({ x: o.x, y: this.y(o) + STUFF[o.k].hi + 0.5, z: o.z, i: 34 * Math.min(1, 0.3 + o.char * 4) * Math.min(1, o.fire / 7 + 0.2), dance: 1 });
  }
  private fires() { return this.list.filter((o) => o.k === "fogueira" && o.p >= 1 && this.sim.homes.all.get(o.t)?.lit); }
  /** Chama baixa e fio de fumaça das fogueiras acesas perto da câmera. */
  burn(dt: number, t: number, flames: Particles, fumaca: Fumaca, focus: THREE.Vector3) {
    this.shards.burn(dt, t, flames, fumaca, focus); if ((this.spark -= dt) > 0) return; this.spark = 0.1; const R = Math.random;
    for (const o of this.list) { // peças em chamas, e o fio de fumaça das ruínas
      if (!o.char || Math.hypot(o.x - focus.x, o.z - focus.z) > 160) continue; const y = this.y(o), q = STUFF[o.k], c = Math.cos(o.f), s = Math.sin(o.f), at = () => { const a = (R() - 0.5) * o.r * 1.5, b = (R() - 0.5) * o.r * 0.9; return [o.x + a * c + b * s, o.z - a * s + b * c]; };
      if (o.fire > 0) { // as chamas nascem na madeira e no pano que ainda existem
        const h = Math.min(1, 0.3 + o.char * 4) * Math.min(1, o.fire / 7 + 0.2), P = this.pieces(forma(o)).filter((p) => p.m === 0 || (p.m === 1 && o.char < CLOTH_END)), sum = P.reduce((v, p) => v + p.d.x + p.d.z, 0), b = this.brasa(o), ate = this.raio(b, false), ja = Math.min(1, ate / b.fim), n = (2.5 + o.r * 3.5) * (0.3 + 0.7 * ja), yaw = this.yaw.setFromAxisAngle(this.up, o.f), v = this.v;
        for (let k = 0, erra = 0; k < n; k++) { let w = R() * sum, i = 0; while (i < P.length - 1 && (w -= P[i].d.x + P[i].d.z) > 0) i++; const p = P[i]; if (!p) break; v.set((R() - 0.5) * p.d.x, 0, (R() - 0.5) * p.d.z).applyQuaternion(p.q).add(p.p); if (ja < 1) { const e = ate - longe(v.x - b.x, v.y - b.y, v.z - b.z); if ((e < -0.1 || (e > 0.9 && R() < 0.55)) && ++erra < 40) { k--; continue; } if (erra >= 40) break; } /* mais onde a linha de fogo está passando, nunca onde ela não chegou */ v.applyQuaternion(yaw); const S0 = (0.4 + R() * 0.6) * (p.m ? 1.15 : 0.8) * h; flames.add(t + R() * 0.1, 7, o.x + v.x, y + v.y - 0.04, o.z + v.z, S0, 0.4 + R() * 0.35, (R() - 0.5) * 0.25, 0.4 + R() * 0.7, (R() - 0.5) * 0.25); }
        if (R() < 0.7 * ja + 0.1) { const [x, z] = at(); flames.add(t, 10, x, y + q.hi * R(), z, 0.025 + R() * 0.03, 1.3 + R() * 1.5, R() - 0.5, 1.2 + R() * 2, R() - 0.5); }
      } else if (R() < 0.05 * (1 - o.rot)) { const [x, z] = at(); fumaca.fio(t, x, y + q.hi * 0.5, z, 0.25, 6 + R() * 3, 0.12, q.hi * 0.5, 0.8, 0.3); }
    }
    for (const o of this.fires()) { if (Math.hypot(o.x - focus.x, o.z - focus.z) > 130) continue; const y = this.y(o); if (R() < 0.85) flames.add(t, 7, o.x + (R() - 0.5) * 0.25, y + 0.1, o.z + (R() - 0.5) * 0.25, 0.24 + R() * 0.14, 0.5, 0, 0.3, 0); if (R() < 0.05) flames.add(t, 10, o.x, y + 0.3, o.z, 0.02, 1.2, (R() - 0.5) * 0.4, 0.8 + R(), (R() - 0.5) * 0.4); if (R() < 0.07) fumaca.fio(t, o.x, y + 0.9, o.z, 0.2, 5, 0.25, 0.9, 0.9, 0.34); }
  }
}
