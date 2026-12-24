// Relevo fino: onde a terra foi mexida (crateras e valas), troca o chão de um ponto por metro por uma malha quatro vezes mais fina,
// de curva suave e torrões. Só existe em volta de onde se olha; o resto do campo continua na malha comum.
import * as THREE from "three";
import { D, GD, GW, W, type Terrain } from "../sim/terrain";
import { clamp, fbm, smooth } from "../sim/rng";
import { LOD } from "./detail";
import { REFLEXO } from "./agua";
import { mundo, type Comodo } from "../sim/comodo";
import { Talho } from "./talho";

const T = 8, NX = W / T, NZ = D / T, S = 4, N = T * S + 1; // ladrilho de 8 m, 4 pontos por metro
interface Fonte { spl: THREE.BufferAttribute; cav: THREE.BufferAttribute; idx: THREE.BufferAttribute; group: THREE.Group; mat: THREE.Material }
/** Pesos de Catmull-Rom nos quartos de metro da malha fina. */
const PESO = Array.from({ length: S }, (_, k) => { const t = k / S; return [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, ((t - 1) * t * t) / 2]; });
/** Milésimos de segundo por quadro para refazer ladrilhos; ao menos um sempre sai. */
const FOLGA = 1.5;
export class Relevo {
  private on = new Map<number, THREE.Mesh>(); private livre: THREE.Mesh[] = []; private pede = new Set<number>(); private eleito = new Uint8Array(NX * NZ); private olha = new Set<number>(); private clock = 0; private ter: Terrain; private f: Fonte; private ix: THREE.BufferAttribute; private h = new Float32Array((N + 2) * (N + 2)); private J = new Float32Array((T + 5) * (T + 5));
  /** Cômodos desta batalha, ligados por fora; sem isto, só há crateras e valas. */ comodos: (() => Comodo[]) | null = null; private salas = new Map<Comodo, { t: Talho; K: number[]; h: number }>(); private daSala = new Set<number>(); private visto = -1; private mapa: Uint8Array | null = null;
  constructor(ter: Terrain, f: Fonte) {
    this.ter = ter; this.f = f; const a: number[] = []; for (let z = 0; z < N - 1; z++) for (let x = 0; x < N - 1; x++) { const i = z * N + x; a.push(i, i + N, i + 1, i + 1, i + N, i + N + 1); } this.ix = new THREE.BufferAttribute(new Uint16Array(a), 1);
    for (let k = 0; k < NX * NZ; k++) this.avalia(k);
  }
  get count() { return this.on.size; }
  /** Sobe quando o chão que se vê muda em algum ladrilho. */ vez = 0; private mexeu = false;
  /** Altura do chão que se vê: a malha fina do ladrilho ligado, triângulo a triângulo; senão, a da simulação. */
  altura(x: number, z: number) {
    x = clamp(x, 0, W - 0.001); z = clamp(z, 0, D - 0.001); const m = this.on.get(((z / T) | 0) * NX + ((x / T) | 0)); if (!m) return this.ter.at(x, z); if (this.mapa?.[(z | 0) * GW + (x | 0)]) for (const { t } of this.salas.values()) if (t.on && t.cobre(x, z)) return t.altura(x, z); return this.fina(m, x, z);
  }
  /** Este ponto fica num cômodo cavado, ou colado nele. */
  sala(x: number, z: number) { return this.mapa !== null && this.mapa[clamp(z | 0, 0, GD - 1) * GW + clamp(x | 0, 0, GW - 1)] === 1; }
  private fina(m: THREE.Mesh, x: number, z: number) {
    const P = m.geometry.attributes.position.array, X = (x % T) * S, Z = (z % T) * S, i = X | 0, j = Z | 0, u = X - i, v = Z - j, o = (j * N + i) * 3 + 1, b = P[o + 3], c = P[o + N * 3];
    if (u + v <= 1) { const a = P[o]; return a + (b - a) * u + (c - a) * v; } const d = P[o + N * 3 + 3]; return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  /** O ladrilho tem terra mexida? */
  private avalia(k: number) { const X = (k % NX) * T, Z = ((k / NX) | 0) * T, q = this.ter; let e = this.daSala.has(k) ? 1 : 0; for (let z = Z; z <= Z + T && !e; z++) for (let x = X; x <= X + T; x++) { const i = z * GW + x; if (q.scar[i] > 0.06 || Math.abs(q.dig[i]) > 0.08) { e = 1; break; } } if (e !== this.eleito[k]) { this.eleito[k] = e; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = (k % NX) + a, z = ((k / NX) | 0) + b; if (x >= 0 && z >= 0 && x < NX && z < NZ) this.pede.add(z * NX + x); } } }
  /** O ponto `i` da grade mudou de altura. */
  mudou(i: number) { const x = i % GW, z = (i / GW) | 0; for (const a of [-2, 2]) for (const b of [-2, 2]) this.olha.add(clamp(((z + b) / T) | 0, 0, NZ - 1) * NX + clamp(((x + a) / T) | 0, 0, NX - 1)); }
  /** Alturas em volta do ladrilho, já sem os cômodos talhados: onde eles cavaram, o terreno de antes. */
  private janela(X: number, Z: number, S: Talho[]) { const q = this.ter, J = this.J, n = T + 5; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) J[j * n + i] = q.H[clamp(Z + j - 2, 0, GD - 1) * GW + clamp(X + i - 2, 0, GW - 1)]; for (const t of S) for (const p of t.c.pecas) for (const { i, d, n: v = 0 } of p.cells) if (d < 0) { const x = (i % GW) - X + 2, z = ((i / GW) | 0) - Z + 2; if (x >= 0 && z >= 0 && x < n && z < n) J[z * n + x] = q.base[i] + v; } }
  private alt(x: number, z: number, X: number, Z: number) { // Catmull-Rom nos dois eixos: a cratera fica redonda, e não facetada
    const H = this.J, L = T + 5, xi = Math.floor(x), zi = Math.floor(z), A = PESO[(x - xi) * S], B = PESO[(z - zi) * S]; let s = 0;
    for (let b = 0; b < 4; b++) { const r = clamp(zi + b + 1 - Z, 0, L - 1) * L; let q = 0; for (let a = 0; a < 4; a++) q += A[a] * H[r + clamp(xi + a + 1 - X, 0, L - 1)]; s += B[b] * q; } return s;
  }
  private bi(A: ArrayLike<number>, x: number, z: number, n = 1, o = 0) { const xi = Math.min(W - 1, x | 0), zi = Math.min(D - 1, z | 0), fx = x - xi, fz = z - zi, i = zi * GW + xi; return (A[i * n + o] * (1 - fx) + A[(i + 1) * n + o] * fx) * (1 - fz) + (A[(i + GW) * n + o] * (1 - fx) + A[(i + GW + 1) * n + o] * fx) * fz; }
  private faz(k: number) {
    this.mexeu = true;
    const X = (k % NX) * T, Z = ((k / NX) | 0) * T, q = this.ter, tem = (a: number, b: number) => { const x = (k % NX) + a, z = ((k / NX) | 0) + b; return x >= 0 && z >= 0 && x < NX && z < NZ && this.eleito[z * NX + x] === 1 && (LOD.hi || this.daSala.has(z * NX + x)); }, salas = [...this.salas.values()].filter((s) => s.t.on && s.K.includes(k)).map((s) => s.t); this.janela(X, Z, salas); for (const t of salas) t.velho = true;
    const viz = [-1, 0, 1].map((b) => [-1, 0, 1].map((a) => tem(a, b))), h = this.h, M = N + 2;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const lx = (i - 1) / S, lz = (j - 1) / S, x = clamp(X + lx, 0, W), z = clamp(Z + lz, 0, D), l = lx, r = T - lx, u = lz, d = T - lz; let e = 1; // junto de ladrilho comum, volta à malha de um metro
      if (!viz[1][0]) e = Math.min(e, l); if (!viz[1][2]) e = Math.min(e, r); if (!viz[0][1]) e = Math.min(e, u); if (!viz[2][1]) e = Math.min(e, d); if (!viz[0][0]) e = Math.min(e, Math.max(l, u)); if (!viz[0][2]) e = Math.min(e, Math.max(r, u)); if (!viz[2][0]) e = Math.min(e, Math.max(l, d)); if (!viz[2][2]) e = Math.min(e, Math.max(r, d));
      e = clamp(e, 0, 1); const lin = this.bi(q.H, x, z); if (e <= 0) { h[j * M + i] = lin; continue; }
      const sc = this.bi(q.scar, x, z), dg = Math.min(1, Math.abs(this.bi(q.dig, x, z)) * 2), a = Math.max(sc, dg * 0.42), t = a > 0.02 ? (fbm(x * 0.95 + 3, z * 0.95 + 8, 2) - 0.5) * 0.24 * sc + (fbm(x * 2.9 + 40, z * 2.9 + 11, 2) - 0.42) * 0.17 * a : 0;
      h[j * M + i] = lin + (this.alt(x, z, X, Z) + t - lin) * smooth(0, 1, e);
    }
    const mesh = this.on.get(k) ?? this.livre.pop() ?? this.nova(), g = mesh.geometry, P = g.attributes.position.array as Float32Array, R = g.attributes.normal.array as Float32Array, V = g.attributes.splat.array as Float32Array, C = g.attributes.cav.array as Float32Array, sp = this.f.spl.array, cv = this.f.cav.array; let lo = 1e9, hi = -1e9;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = j * N + i, m = (j + 1) * M + i + 1, x = X + i / S, z = Z + j / S, y = h[m], nx = (h[m - 1] - h[m + 1]) * (S / 2), nz = (h[m - M] - h[m + M]) * (S / 2), L = Math.hypot(nx, 1, nz); P[o * 3] = x; P[o * 3 + 1] = y; P[o * 3 + 2] = z; R[o * 3] = nx / L; R[o * 3 + 1] = 1 / L; R[o * 3 + 2] = nz / L; lo = Math.min(lo, y); hi = Math.max(hi, y);
      for (let c = 0; c < 4; c++) V[o * 4 + c] = this.bi(sp, x, z, 4, c); C[o] = this.bi(cv, x, z) + ((h[m - 1] + h[m + 1] + h[m - M] + h[m + M]) / 4 - y) * 5;
    }
    if (salas.length) g.setIndex(this.furado(X, Z, salas)); else if (g.index !== this.ix) g.setIndex(this.ix);
    for (const a of ["position", "normal", "splat", "cav"]) g.attributes[a].needsUpdate = true; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(X + T / 2, (lo + hi) / 2, Z + T / 2), 6 + (hi - lo)); mesh.visible = true; if (!this.on.has(k)) { this.on.set(k, mesh); this.fura(k, true); }
  }
  /** Triângulos do ladrilho que nenhum cômodo cobre por inteiro. */
  private furado(X: number, Z: number, salas: Talho[]) {
    const I = this.ix.array, L: number[] = []; for (let q = 0; q < I.length; q += 3) { const p = [0, 1, 2].map((e) => [X + (I[q + e] % N) / S, Z + ((I[q + e] / N) | 0) / S]); let some = false; for (const t of salas) { some = p.every(([x, z], e) => { const n = p[(e + 1) % 3]; return t.cobre(x, z, 0.25) && t.cobre((x + n[0]) / 2, (z + n[1]) / 2, 0.25); }); if (some) break; } if (!some) L.push(I[q], I[q + 1], I[q + 2]); } return new THREE.BufferAttribute(new Uint16Array(L), 1);
  }
  /** Acompanha os cômodos: quem surgiu, quem sumiu e quanto cada um já foi cavado. */
  private planta() {
    if (!this.comodos || this.visto === this.ter.digVersion) return; this.visto = this.ter.digVersion; const L = this.comodos(); let muda = false;
    for (const [c, s] of this.salas) { s.t.mede(); if (!L.includes(c) && !s.t.cavado) { s.t.fim(); this.salas.delete(c); for (const k of s.K) this.pede.add(k); muda = true; } } // abandonado, o buraco continua de paredes a prumo até ser aterrado
    for (const c of L) { if (this.salas.has(c)) continue; const t = new Talho(this.ter, c); if (!t.cavado) continue; const K = new Set<number>(); for (let v = 0; v <= c.caixa[3] + 2.5; v += 1) for (let a = Math.min(c.caixa[0], -2.6) - 1.5; a <= Math.max(c.caixa[1], 2.6) + 2; a += 1) { const p = mundo(c, a, v); if (p.x > 0 && p.z > 0 && p.x < W && p.z < D) K.add(((p.z / T) | 0) * NX + ((p.x / T) | 0)); } this.salas.set(c, { t, K: [...K], h: 0 }); muda = true; }
    if (!muda) return; const antes = [...this.daSala]; this.daSala.clear(); for (const s of this.salas.values()) for (const k of s.K) this.daSala.add(k); for (const k of [...antes, ...this.daSala]) this.avalia(k);
    this.mapa = this.salas.size ? new Uint8Array(GW * GD) : null; for (const { t } of this.salas.values()) { const R = 14; for (let z = Math.max(0, Math.floor(t.c.z - R)); z <= Math.min(GD - 1, t.c.z + R); z++) for (let x = Math.max(0, Math.floor(t.c.x - R)); x <= Math.min(GW - 1, t.c.x + R); x++) if ([0, 1].some((b) => [0, 1].some((a) => t.cobre(x + a, z + b, -0.8)))) this.mapa![z * GW + x] = 1; }
  }
  /** Liga ou desliga o talho de cada cômodo, conforme todos os seus ladrilhos estejam na malha fina. */
  private talha(dt: number) {
    for (const s of this.salas.values()) { const { t, K } = s, quer = t.cavado && K.every((k) => this.on.has(k)); s.h -= dt; if (quer !== t.on) { t.on = quer; s.h = 0; if (t.mesh) t.mesh.visible = quer; for (const k of K) if (this.on.has(k)) this.faz(k); } }
    for (const s of this.salas.values()) if (s.t.on && s.t.velho && s.h <= 0) { const t = s.t; s.h = 0.25; this.mexeu = true; const sp = this.f.spl.array; t.faz((x, z) => { const m = this.on.get(((z / T) | 0) * NX + ((x / T) | 0)); return m ? this.fina(m, x, z) : this.ter.at(x, z); }, (x, z, o) => { for (let c = 0; c < 4; c++) o[c] = this.bi(sp, x, z, 4, c); }, this.f.mat, this.f.group); }
  }
  private nova() { const g = new THREE.BufferGeometry(), n = N * N; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("splat", new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute("cav", new THREE.BufferAttribute(new Float32Array(n), 1)); g.setIndex(this.ix); const m = new THREE.Mesh(g, this.f.mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.layers.enable(REFLEXO); this.f.group.add(m); return m; }
  /** Tira (ou devolve) o pedaço da malha comum que o ladrilho fino substitui. */
  private fura(k: number, sai: boolean) {
    const X = (k % NX) * T, Z = ((k / NX) | 0) * T, A = this.f.idx.array as Uint32Array; for (let z = Z; z < Z + T; z++) { let o = (z * W + X) * 6; this.f.idx.addUpdateRange(o, T * 6); for (let x = X; x < X + T; x++) { const i = z * GW + x; if (sai) A.fill(0, o, o + 6); else { A[o] = i; A[o + 1] = i + GW; A[o + 2] = i + 1; A[o + 3] = i + 1; A[o + 4] = i + GW; A[o + 5] = i + GW + 1; } o += 6; } } this.f.idx.needsUpdate = true;
  }
  private tira(k: number) { const m = this.on.get(k); if (!m) return; this.mexeu = true; m.visible = false; this.livre.push(m); this.on.delete(k); this.fura(k, false); }
  update(dt: number, x: number, z: number, chao = true) { if (chao) this.planta(); this.ronda(dt, x, z); if (this.salas.size) this.talha(dt); if (this.mexeu) { this.mexeu = false; this.vez++; } }
  private ronda(dt: number, x: number, z: number) {
    if (this.olha.size) { for (const k of this.olha) { this.avalia(k); this.pede.add(k); } this.olha.clear(); }
    const fino = LOD.top ? 85 : LOD.hi ? 52 : 0, reach = Math.max(fino, this.salas.size ? 48 : 0), vai = (k: number) => (this.daSala.has(k) ? reach : fino); const t0 = performance.now(), cheio = (n: number) => n > 0 && (n >= 6 || performance.now() - t0 > FOLGA); let n = 0; // no nível baixo, só os cômodos ganham malha fina
    for (const k of this.pede) { if (!this.on.has(k)) { this.pede.delete(k); continue; } if (cheio(n++)) break; this.pede.delete(k); if (this.eleito[k]) this.faz(k); else this.tira(k); }
    if ((this.clock -= dt) > 0) return; this.clock = 0.12; const d = (k: number) => Math.hypot((k % NX) * T + T / 2 - x, ((k / NX) | 0) * T + T / 2 - z);
    for (const k of [...this.on.keys()]) if (d(k) > vai(k) + 12 || !vai(k)) this.tira(k); if (!reach) return; let q = 0; const L: [number, number][] = [];
    for (let j = Math.max(0, ((z - reach) / T) | 0); j <= Math.min(NZ - 1, (z + reach) / T); j++) for (let i = Math.max(0, ((x - reach) / T) | 0); i <= Math.min(NX - 1, (x + reach) / T); i++) { const k = j * NX + i; if (this.eleito[k] && !this.on.has(k)) { const v = d(k); if (v < vai(k)) L.push([v, k]); } }
    L.sort((a, b) => a[0] - b[0]); for (const [, k] of L) { if (this.on.size >= (LOD.top ? 150 : 70)) break; if (cheio(q++)) { this.clock = 0; break; } this.faz(k); } // o que não coube segue no próximo quadro
  }
}
