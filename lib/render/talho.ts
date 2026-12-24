// O cômodo cavado, com paredes a prumo: um remendo de chão alinhado à planta, que entra no lugar do pedaço da malha fina que o cobre.
// `relevo.ts` abre o buraco e refaz o terreno natural em volta; aqui ficam o piso, a rampa do corredor e as paredes.
// A grade é reta, mas cada triângulo é cortado na linha do contorno: a parede acompanha a curva, sem degraus.
import * as THREE from "three";
import { PORTA, margem, meia, modulos, mundo, local, rumo, type Comodo } from "../sim/comodo";
import { clamp, fbm, smooth } from "../sim/rng";
import type { Terrain } from "../sim/terrain";
import { REFLEXO } from "./agua";

/** Folga do piso para fora das escoras, espessura da parede de terra, borda de terreno natural que o remendo leva junto, onde ele começa na vala e o lado da grade. */
const F = 0.08, E = 0.12, M = 0.75, VI = 0.7, PASSO = 0.3;
type Alt = (x: number, z: number) => number;
/** Ponto da grade: a, v, x, z, terreno, piso, distância até a parede (negativa dentro), inclinações do terreno e do piso, para onde a parede olha, as quatro misturas do solo. */
const AA = 0, VV = 1, XX = 2, ZZ = 3, NAT = 4, PIS = 5, DIS = 6, NA = 7, NV = 8, PA = 9, PV = 10, SA = 11, SV = 12, COR = 13, TAM = 17;

export class Talho {
  readonly c: Comodo; /** O remendo está à vista e a malha fina, furada. */ on = false; velho = true; mesh: THREE.Mesh | null = null; private na: number; private nb: number; private a0: number; private Q: Float64Array; private M: number[]; private p: number[]; private ramal = 0; private alt = 0; private ter: Terrain;
  constructor(ter: Terrain, c: Comodo) {
    this.ter = ter; this.c = c; this.M = modulos(c); this.p = this.M.map(() => 0); const K = c.caixa, f = c.boca, a = Math.min(K[0], f - 1.8) - M - PASSO, b = Math.max(K[1], f + 1.8) + M + PASSO; this.a0 = a; this.na = Math.ceil((b - a) / PASSO) + 1; this.nb = Math.ceil((K[3] + M + PASSO - VI) / PASSO) + 1; this.Q = new Float64Array(this.na * this.nb * TAM);
    for (let j = 0; j < this.nb; j++) for (let i = 0; i < this.na; i++) { const o = (j * this.na + i) * TAM, A = a + i * PASSO, V = VI + j * PASSO, p = mundo(c, A, V); this.Q[o] = A; this.Q[o + VV] = V; this.Q[o + XX] = p.x; this.Q[o + ZZ] = p.z; this.Q[o + DIS] = this.dist(A, V); } this.ladeira(DIS, SA); this.mede();
  }
  /** Até a parede mais perto: a da câmara ou a do corredor. */
  private dist(a: number, v: number) { const c = this.c, s = margem(c, a, v) - F; return v < c.porta + 0.3 ? Math.min(s, Math.max(Math.abs(a - rumo(c, v)) - meia(c, v) - F, v - c.porta - 0.3)) : s; }
  /** Inclinação de uma das alturas da grade, em a e em v. */
  private ladeira(de: number, em: number) { const { Q, na, nb } = this, h = (i: number, j: number) => Q[(clamp(j, 0, nb - 1) * na + clamp(i, 0, na - 1)) * TAM + de]; for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const o = (j * na + i) * TAM + em; Q[o] = (h(i + 1, j) - h(i - 1, j)) / (2 * PASSO); Q[o + 1] = (h(i, j + 1) - h(i, j - 1)) / (2 * PASSO); } }
  /** Quanto já se cavou, lido do próprio chão: vale para a obra, para o aterro e para quem a desfez. Verdadeiro se mudou. */
  mede() {
    const T = this.ter, de = (k: number) => { const q = this.c.pecas[k]?.cells; if (!q?.length) return 0; let s = 0; for (const { i, d } of q) s += d < 0 ? clamp(T.dig[i] / d, 0, 1) : 0; const n = q.reduce((v, e) => v + (e.d < 0 ? 1 : 0), 0); return n ? s / n : 0; };
    let r = 0; const p = this.M.map(() => 0); let m = 0; this.c.pecas.forEach((q, k) => { if (q.k === "ramal") r = de(k); else if (q.k === "cova") p[m++] = de(k); });
    const soma = r * 7 + p.reduce((v, e, k) => v + e * (k + 11), 0); if (Math.abs(soma - this.alt) < 1e-4) return false; this.alt = soma; this.ramal = r; this.p = p; this.velho = true; return true;
  }
  get cavado() { return this.ramal > 0.04 || this.p.some((v) => v > 0.04); }
  /** O remendo cobre este ponto? (`m`: folga para dentro) */
  cobre(x: number, z: number, m = 0) { const [a, v] = local(this.c, x, z); return this.tem(a, v, m); }
  private tem(a: number, v: number, m = 0) { const { na, nb, a0, Q } = this, x = (a - a0) / PASSO, y = (v - VI) / PASSO; if (v < VI + m || x < 0 || y < 0 || x >= na - 1 || y >= nb - 1) return false; const i = x | 0, j = y | 0, u = x - i, w = y - j, o = (j * na + i) * TAM + DIS, q = o + na * TAM; return (Q[o] * (1 - u) + Q[o + TAM] * u) * (1 - w) + (Q[q] * (1 - u) + Q[q + TAM] * u) * w < M - m; }
  /** Quanto daquele trecho já foi cavado: cada módulo no seu passo. */
  private feito(a: number) { const b = Math.abs(a) - PORTA; let k = 0, d = 1e9; this.M.forEach((m, i) => { const e = Math.abs(m - a); if (e < d) { d = e; k = i; } }); const u = smooth(0, 0.25, b); return this.ramal * (1 - u) + this.p[k] * u; }
  /** Altura do piso neste ponto, como se não houvesse parede: na câmara, plano; no corredor, a rampa que sai do fundo da vala. */
  private piso(a: number, v: number, nat: number, x: number, z: number) {
    const c = this.c, T = this.ter, V = c.porta; let fundo = c.chao, p = this.feito(a);
    if (v < V + 0.3 && Math.abs(a - rumo(c, v)) - meia(c, v) < margem(c, a, v)) { const k = clamp((v - 1.8) / (V - 1.8), 0, 1), xi = Math.floor(x), zi = Math.floor(z), u = x - xi, w = z - zi, B = T.base, i = T.idx(xi, zi), j = T.idx(xi, zi + 1), b = (B[i] * (1 - u) + B[i + 1] * u) * (1 - w) + (B[j] * (1 - u) + B[j + 1] * u) * w; p = this.ramal * smooth(VI, 1.4, v); fundo = (b - 0.92) * (1 - k) + c.chao * k; }
    let h = Math.min(nat, nat + (fundo - nat) * p); const m = T.at(x, z); if (m < c.chao - 0.15 && p > 0.9) h = Math.min(h, m + 0.1); // cratera dentro do cômodo
    if (nat - h > 0.05) h += (fbm(x * 2.3 + 9, z * 2.3 + 4, 2) - 0.5) * 0.025; return h - 0.004;
  }
  /** Altura do remendo, triângulo a triângulo. */
  altura(x: number, z: number) {
    const [a, v] = local(this.c, x, z), { na, nb, Q } = this, X = clamp((a - this.a0) / PASSO, 0, na - 1.001), Y = clamp((v - VI) / PASSO, 0, nb - 1.001), i = X | 0, j = Y | 0, u = X - i, w = Y - j, o = (j * na + i) * TAM, e = u + w <= 1, q = e ? o : o + (na + 1) * TAM, k = (n: number) => (e ? Q[q + n] + (Q[o + TAM + n] - Q[q + n]) * u + (Q[o + na * TAM + n] - Q[q + n]) * w : Q[q + n] + (Q[o + na * TAM + n] - Q[q + n]) * (1 - u) + (Q[o + TAM + n] - Q[q + n]) * (1 - w)), s = k(DIS);
    return s <= 0 ? k(PIS) : s >= E ? k(NAT) : k(PIS) + (k(NAT) - k(PIS)) * (s / E);
  }
  /** Refaz a malha. `nat`: terreno em volta, sem o cômodo; `tinta`: as quatro misturas do solo neste ponto. */
  faz(nat: Alt, tinta: (x: number, z: number, o: number[]) => void, mat: THREE.Material, group: THREE.Group) {
    this.velho = false; const { Q, na, nb, c } = this, cor = [0, 0, 0, 0], sn = Math.sin(c.f), cs = Math.cos(c.f);
    for (let o = 0; o < Q.length; o += TAM) { const x = Q[o + XX], z = Q[o + ZZ], g = nat(x, z); Q[o + NAT] = g - 0.004; Q[o + PIS] = Q[o + DIS] < 0.6 ? this.piso(Q[o], Q[o + VV], g, x, z) : g - 0.004; if (Q[o + DIS] < M + 0.6) { tinta(x, z, cor); for (let k = 0; k < 4; k++) Q[o + COR + k] = cor[k]; } } this.ladeira(NAT, NA); this.ladeira(PIS, PA);
    const P: number[] = [], R: number[] = [], S: number[] = [], C: number[] = []; type Pt = ArrayLike<number>;
    const meio = (p: Pt, q: Pt, s: number) => { const u = (s - p[DIS]) / (q[DIS] - p[DIS]), r = new Array<number>(TAM); for (let k = 0; k < TAM; k++) r[k] = p[k] + (q[k] - p[k]) * u; r[DIS] = s; return r; };
    /** Parte do polígono de um lado da linha `s`. */
    const corta = (L: Pt[], s: number, menor: boolean) => { const O: Pt[] = []; L.forEach((p, k) => { const q = L[(k + 1) % L.length], a = menor ? p[DIS] <= s : p[DIS] >= s, b = menor ? q[DIS] <= s : q[DIS] >= s; if (a) O.push(p); if (a !== b && p[DIS] !== s && q[DIS] !== s) O.push(meio(p, q, s)); }); return O; };
    const poe = (L: Pt[], parte: 0 | 1 | 2) => { // piso, parede, terreno em volta
      if (L.length < 3) return; const V = L.map((q) => { const f = q[NAT] - q[PIS], u = parte === 1 ? clamp(q[DIS] / E, 0, 1) : parte / 2, y = q[PIS] + f * u; let ga = parte ? q[NA] : q[PA], gv = parte ? q[NV] : q[PV]; if (parte === 1) { const l = Math.hypot(q[SA], q[SV]) || 1, d = f / E; ga = (q[SA] / l) * d; gv = (q[SV] / l) * d; } const nx = -(ga * cs - gv * sn), nz = ga * sn + gv * cs, l = Math.hypot(nx, 1, nz), t = f * (1 - u), prumo = parte === 1 && f > 0.17; return [q[XX], y, q[ZZ], nx / l, 1 / l, nz / l, q[COR], q[COR + 1], Math.max(q[COR + 2], Math.min(1, t * 3)), q[COR + 3], prumo ? (t > 0.2 ? 0.45 : -0.1) : 0]; });
      for (let k = 1; k + 1 < V.length; k++) for (const w of [V[0], V[k], V[k + 1]]) { P.push(w[0], w[1], w[2]); R.push(w[3], w[4], w[5]); S.push(w[6], w[7], w[8], w[9]); C.push(w[10]); }
    };
    for (let j = 0; j < nb - 1; j++) for (let i = 0; i < na - 1; i++) {
      const o = (j * na + i) * TAM; if (Math.min(Q[o + DIS], Q[o + TAM + DIS], Q[o + na * TAM + DIS], Q[o + (na + 1) * TAM + DIS]) > M) continue; const [a, b, d, e] = [o, o + TAM, o + na * TAM, o + (na + 1) * TAM].map((q) => Q.subarray(q, q + TAM));
      for (const L of [[a, b, d], [b, e, d]]) { const lo = Math.min(L[0][DIS], L[1][DIS], L[2][DIS]), hi = Math.max(L[0][DIS], L[1][DIS], L[2][DIS]); if (hi <= 0) poe(L, 0); else if (lo >= E) poe(L, 2); else { poe(corta(L, 0, true), 0); poe(corta(corta(L, 0, false), E, true), 1); poe(corta(L, E, false), 2); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(R, 3)); g.setAttribute("splat", new THREE.Float32BufferAttribute(S, 4)); g.setAttribute("cav", new THREE.Float32BufferAttribute(C, 1)); g.computeBoundingSphere();
    if (!this.mesh) { this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false; this.mesh.layers.enable(REFLEXO); group.add(this.mesh); } else { this.mesh.geometry.dispose(); this.mesh.geometry = g; } this.mesh.visible = true;
  }
  fim() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; } this.on = false; }
}
