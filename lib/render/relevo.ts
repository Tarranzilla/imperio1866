// Relevo fino: onde a terra foi mexida (crateras e valas), troca o chão de um ponto por metro por uma malha quatro vezes mais fina,
// de curva suave e torrões. Só existe em volta de onde se olha; o resto do campo continua na malha comum.
import * as THREE from "three";
import { D, GD, GW, W, type Terrain } from "../sim/terrain";
import { clamp, fbm, smooth } from "../sim/rng";
import { LOD } from "./detail";
import { REFLEXO } from "./agua";

const T = 8, NX = W / T, NZ = D / T, S = 4, N = T * S + 1; // ladrilho de 8 m, 4 pontos por metro
interface Fonte { spl: THREE.BufferAttribute; cav: THREE.BufferAttribute; idx: THREE.BufferAttribute; group: THREE.Group; mat: THREE.Material }
export class Relevo {
  private on = new Map<number, THREE.Mesh>(); private livre: THREE.Mesh[] = []; private pede = new Set<number>(); private eleito = new Uint8Array(NX * NZ); private olha = new Set<number>(); private clock = 0; private ter: Terrain; private f: Fonte; private ix: THREE.BufferAttribute; private h = new Float32Array((N + 2) * (N + 2));
  constructor(ter: Terrain, f: Fonte) {
    this.ter = ter; this.f = f; const a: number[] = []; for (let z = 0; z < N - 1; z++) for (let x = 0; x < N - 1; x++) { const i = z * N + x; a.push(i, i + N, i + 1, i + 1, i + N, i + N + 1); } this.ix = new THREE.BufferAttribute(new Uint16Array(a), 1);
    for (let k = 0; k < NX * NZ; k++) this.avalia(k);
  }
  get count() { return this.on.size; }
  /** Altura do chão que se vê: a malha fina do ladrilho ligado, triângulo a triângulo; senão, a da simulação. */
  altura(x: number, z: number) {
    x = clamp(x, 0, W - 0.001); z = clamp(z, 0, D - 0.001); const m = this.on.get(((z / T) | 0) * NX + ((x / T) | 0)); if (!m) return this.ter.at(x, z);
    const P = m.geometry.attributes.position.array, X = (x % T) * S, Z = (z % T) * S, i = X | 0, j = Z | 0, u = X - i, v = Z - j, o = (j * N + i) * 3 + 1, b = P[o + 3], c = P[o + N * 3];
    if (u + v <= 1) { const a = P[o]; return a + (b - a) * u + (c - a) * v; } const d = P[o + N * 3 + 3]; return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  /** O ladrilho tem terra mexida? */
  private avalia(k: number) { const X = (k % NX) * T, Z = ((k / NX) | 0) * T, q = this.ter; let e = 0; for (let z = Z; z <= Z + T && !e; z++) for (let x = X; x <= X + T; x++) { const i = z * GW + x; if (q.scar[i] > 0.06 || Math.abs(q.dig[i]) > 0.08) { e = 1; break; } } if (e !== this.eleito[k]) { this.eleito[k] = e; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = (k % NX) + a, z = ((k / NX) | 0) + b; if (x >= 0 && z >= 0 && x < NX && z < NZ) this.pede.add(z * NX + x); } } }
  /** O ponto `i` da grade mudou de altura. */
  mudou(i: number) { const x = i % GW, z = (i / GW) | 0; for (const a of [-2, 2]) for (const b of [-2, 2]) this.olha.add(clamp(((z + b) / T) | 0, 0, NZ - 1) * NX + clamp(((x + a) / T) | 0, 0, NX - 1)); }
  private alt(x: number, z: number) { // Catmull-Rom nos dois eixos: a cratera fica redonda, e não facetada
    const H = this.ter.H, xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, w = (t: number) => [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, ((t - 1) * t * t) / 2], A = w(fx), B = w(fz); let s = 0;
    for (let b = 0; b < 4; b++) { const r = clamp(zi + b - 1, 0, GD - 1) * GW; let q = 0; for (let a = 0; a < 4; a++) q += A[a] * H[r + clamp(xi + a - 1, 0, GW - 1)]; s += B[b] * q; } return s;
  }
  private bi(A: ArrayLike<number>, x: number, z: number, n = 1, o = 0) { const xi = Math.min(W - 1, x | 0), zi = Math.min(D - 1, z | 0), fx = x - xi, fz = z - zi, i = zi * GW + xi; return (A[i * n + o] * (1 - fx) + A[(i + 1) * n + o] * fx) * (1 - fz) + (A[(i + GW) * n + o] * (1 - fx) + A[(i + GW + 1) * n + o] * fx) * fz; }
  private faz(k: number) {
    const X = (k % NX) * T, Z = ((k / NX) | 0) * T, q = this.ter, tem = (a: number, b: number) => { const x = (k % NX) + a, z = ((k / NX) | 0) + b; return x >= 0 && z >= 0 && x < NX && z < NZ && this.eleito[z * NX + x] === 1; };
    const viz = [-1, 0, 1].map((b) => [-1, 0, 1].map((a) => tem(a, b))), h = this.h, M = N + 2;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const lx = (i - 1) / S, lz = (j - 1) / S, x = clamp(X + lx, 0, W), z = clamp(Z + lz, 0, D), l = lx, r = T - lx, u = lz, d = T - lz; let e = 1; // junto de ladrilho comum, volta à malha de um metro
      if (!viz[1][0]) e = Math.min(e, l); if (!viz[1][2]) e = Math.min(e, r); if (!viz[0][1]) e = Math.min(e, u); if (!viz[2][1]) e = Math.min(e, d); if (!viz[0][0]) e = Math.min(e, Math.max(l, u)); if (!viz[0][2]) e = Math.min(e, Math.max(r, u)); if (!viz[2][0]) e = Math.min(e, Math.max(l, d)); if (!viz[2][2]) e = Math.min(e, Math.max(r, d));
      e = clamp(e, 0, 1); const lin = this.bi(q.H, x, z); if (e <= 0) { h[j * M + i] = lin; continue; }
      const sc = this.bi(q.scar, x, z), dg = Math.min(1, Math.abs(this.bi(q.dig, x, z)) * 2), a = Math.max(sc, dg * 0.42), t = a > 0.02 ? (fbm(x * 0.95 + 3, z * 0.95 + 8, 2) - 0.5) * 0.24 * sc + (fbm(x * 2.9 + 40, z * 2.9 + 11, 2) - 0.42) * 0.17 * a : 0;
      h[j * M + i] = lin + (this.alt(x, z) + t - lin) * smooth(0, 1, e);
    }
    const mesh = this.on.get(k) ?? this.livre.pop() ?? this.nova(), g = mesh.geometry, P = g.attributes.position.array as Float32Array, R = g.attributes.normal.array as Float32Array, V = g.attributes.splat.array as Float32Array, C = g.attributes.cav.array as Float32Array, sp = this.f.spl.array, cv = this.f.cav.array; let lo = 1e9, hi = -1e9;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = j * N + i, m = (j + 1) * M + i + 1, x = X + i / S, z = Z + j / S, y = h[m], nx = (h[m - 1] - h[m + 1]) * (S / 2), nz = (h[m - M] - h[m + M]) * (S / 2), L = Math.hypot(nx, 1, nz); P[o * 3] = x; P[o * 3 + 1] = y; P[o * 3 + 2] = z; R[o * 3] = nx / L; R[o * 3 + 1] = 1 / L; R[o * 3 + 2] = nz / L; lo = Math.min(lo, y); hi = Math.max(hi, y);
      for (let c = 0; c < 4; c++) V[o * 4 + c] = this.bi(sp, x, z, 4, c); C[o] = this.bi(cv, x, z) + ((h[m - 1] + h[m + 1] + h[m - M] + h[m + M]) / 4 - y) * 5;
    }
    for (const a of ["position", "normal", "splat", "cav"]) g.attributes[a].needsUpdate = true; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(X + T / 2, (lo + hi) / 2, Z + T / 2), 6 + (hi - lo)); mesh.visible = true; if (!this.on.has(k)) { this.on.set(k, mesh); this.fura(k, true); }
  }
  private nova() { const g = new THREE.BufferGeometry(), n = N * N; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("splat", new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute("cav", new THREE.BufferAttribute(new Float32Array(n), 1)); g.setIndex(this.ix); const m = new THREE.Mesh(g, this.f.mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.layers.enable(REFLEXO); this.f.group.add(m); return m; }
  /** Tira (ou devolve) o pedaço da malha comum que o ladrilho fino substitui. */
  private fura(k: number, sai: boolean) {
    const X = (k % NX) * T, Z = ((k / NX) | 0) * T, A = this.f.idx.array as Uint32Array; for (let z = Z; z < Z + T; z++) { let o = (z * W + X) * 6; this.f.idx.addUpdateRange(o, T * 6); for (let x = X; x < X + T; x++) { const i = z * GW + x; if (sai) A.fill(0, o, o + 6); else { A[o] = i; A[o + 1] = i + GW; A[o + 2] = i + 1; A[o + 3] = i + 1; A[o + 4] = i + GW; A[o + 5] = i + GW + 1; } o += 6; } } this.f.idx.needsUpdate = true;
  }
  private tira(k: number) { const m = this.on.get(k); if (!m) return; m.visible = false; this.livre.push(m); this.on.delete(k); this.fura(k, false); }
  update(dt: number, x: number, z: number) {
    if (this.olha.size) { for (const k of this.olha) { this.avalia(k); this.pede.add(k); } this.olha.clear(); }
    const reach = LOD.top ? 85 : LOD.hi ? 52 : 0; let n = 0;
    for (const k of this.pede) { if (!this.on.has(k)) { this.pede.delete(k); continue; } if (n++ >= 6) break; this.pede.delete(k); if (this.eleito[k]) this.faz(k); else this.tira(k); }
    if ((this.clock -= dt) > 0) return; this.clock = 0.12; const d = (k: number) => Math.hypot((k % NX) * T + T / 2 - x, ((k / NX) | 0) * T + T / 2 - z);
    for (const k of [...this.on.keys()]) if (d(k) > reach + 12 || !reach) this.tira(k); if (!reach) return; let q = 0; const L: [number, number][] = [];
    for (let j = Math.max(0, ((z - reach) / T) | 0); j <= Math.min(NZ - 1, (z + reach) / T); j++) for (let i = Math.max(0, ((x - reach) / T) | 0); i <= Math.min(NX - 1, (x + reach) / T); i++) { const k = j * NX + i; if (this.eleito[k] && !this.on.has(k)) { const v = d(k); if (v < reach) L.push([v, k]); } }
    L.sort((a, b) => a[0] - b[0]); for (const [, k] of L) { if (q++ >= 6 || this.on.size >= (LOD.top ? 150 : 70)) break; this.faz(k); }
  }
}
