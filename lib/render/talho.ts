// O cômodo cavado, com paredes a prumo: um remendo de chão alinhado à planta, que entra no lugar do pedaço da malha fina que o cobre.
// `relevo.ts` abre o buraco e refaz o terreno natural em volta; aqui ficam o piso, a rampa do corredor e as paredes.
import * as THREE from "three";
import { PORTA, V0, V1, local, modulos, mundo, type Comodo } from "../sim/comodo";
import { clamp, fbm, smooth } from "../sim/rng";
import type { Terrain } from "../sim/terrain";
import { REFLEXO } from "./agua";

/** Folga do piso para fora das escoras, espessura da parede de terra, e borda de terreno natural que o remendo leva junto. */
const F = 0.08, E = 0.12, M = 0.75, VI = 0.7, PASSO = 0.3;
type Alt = (x: number, z: number) => number;
/** Linhas da grade: as marcas exatas e, entre elas, passos iguais. */
const linhas = (m: number[]) => { const q = [...new Set(m.map((v) => +v.toFixed(4)))].sort((a, b) => a - b), L: number[] = []; for (let i = 0; i < q.length - 1; i++) { const n = Math.max(1, Math.round((q[i + 1] - q[i]) / PASSO)); for (let k = 0; k < n; k++) L.push(q[i] + ((q[i + 1] - q[i]) * k) / n); } L.push(q[q.length - 1]); return L; };
const acha = (L: number[], v: number) => { let a = 0, b = L.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (L[m] <= v) a = m; else b = m - 1; } return a; };

export class Talho {
  readonly c: Comodo; /** O remendo está à vista e a malha fina, furada. */ on = false; velho = true; mesh: THREE.Mesh | null = null; private A: number[]; private B: number[]; private Y: Float32Array; private M: number[]; private p: number[]; private ramal = 0; private alt = 0; private ter: Terrain;
  constructor(ter: Terrain, c: Comodo) {
    this.ter = ter; this.c = c; this.M = modulos(c); this.p = this.M.map(() => 0); const a = c.a0 - F, b = c.a1 + F;
    this.A = linhas([a - M, a - E, a, -PORTA - M, -PORTA - E, -PORTA, PORTA, PORTA + E, PORTA + M, b, b + E, b + M]); this.B = linhas([VI, V0 - M, V0 - F - E, V0 - F, V1 + F, V1 + F + E, V1 + M]); this.Y = new Float32Array(this.A.length * this.B.length); this.mede();
  }
  /** Quanto já se cavou, lido do próprio chão: vale para a obra, para o aterro e para quem a desfez. Verdadeiro se mudou. */
  mede() {
    const T = this.ter, de = (k: number) => { const q = this.c.pecas[k]?.cells; if (!q?.length) return 0; let s = 0; for (const { i, d } of q) s += d < 0 ? clamp(T.dig[i] / d, 0, 1) : 0; const n = q.reduce((v, e) => v + (e.d < 0 ? 1 : 0), 0); return n ? s / n : 0; };
    let r = 0; const p = this.M.map(() => 0); let m = 0; this.c.pecas.forEach((q, k) => { if (q.k === "ramal") r = de(k); else if (q.k === "cova") p[m++] = de(k); });
    const soma = r * 7 + p.reduce((v, e, k) => v + e * (k + 11), 0); if (Math.abs(soma - this.alt) < 1e-4) return false; this.alt = soma; this.ramal = r; this.p = p; this.velho = true; return true;
  }
  get cavado() { return this.ramal > 0.04 || this.p.some((v) => v > 0.04); }
  /** O remendo cobre este ponto? (`m`: folga para dentro) */
  cobre(x: number, z: number, m = 0) { const [a, v] = local(this.c, x, z); return this.tem(a, v, m); }
  private tem(a: number, v: number, m = 0) { const A = this.A, B = this.B; return v > VI + m && v < B[B.length - 1] - m && a > A[0] + m && a < A[A.length - 1] - m && (v > V0 - M + m || Math.abs(a) < PORTA + M - m); }
  private feito(a: number) { const b = Math.abs(a) - PORTA; let k = 0, d = 1e9; this.M.forEach((m, i) => { const e = Math.abs(m - a); if (e < d) { d = e; k = i; } }); const u = smooth(0, 0.25, b); return this.ramal * (1 - u) + this.p[k] * u; }
  private conta(a: number, v: number, nat: number, x: number, z: number) {
    const c = this.c, T = this.ter, sala = Math.max(c.a0 - F - a, a - c.a1 - F, V0 - F - v, v - V1 - F), rua = v <= V0 ? Math.abs(a) - PORTA : 9, t = clamp(Math.min(sala, rua) / E, 0, 1); if (t >= 1) return nat;
    let fundo = c.chao, p = this.feito(a); if (sala > 1e-4 && v < V0) { const k = clamp((v - 1.8) / (V0 - F - 1.8), 0, 1), xi = Math.floor(x), zi = Math.floor(z), u = x - xi, w = z - zi, B = T.base, i = T.idx(xi, zi), j = T.idx(xi, zi + 1), b = (B[i] * (1 - u) + B[i + 1] * u) * (1 - w) + (B[j] * (1 - u) + B[j + 1] * u) * w; if (rua < sala + E) { p = this.ramal * smooth(VI, 1.4, v); } fundo = (b - 0.92) * (1 - k) + c.chao * k; }
    let h = Math.min(nat, nat + (fundo - nat) * p); const mundoH = T.at(x, z); if (mundoH < c.chao - 0.15 && p > 0.9) h = Math.min(h, mundoH + 0.1); // cratera dentro do cômodo
    return h + (nat - h) * t;
  }
  /** Altura do remendo, triângulo a triângulo. */
  altura(x: number, z: number) {
    const [a, v] = local(this.c, x, z), { A, B, Y } = this, i = acha(A, a), j = acha(B, v), n = A.length, u = clamp((a - A[i]) / (A[i + 1] - A[i]), 0, 1), w = clamp((v - B[j]) / (B[j + 1] - B[j]), 0, 1), o = j * n + i, b = Y[o + 1], c = Y[o + n];
    if (u + w <= 1) return Y[o] + (b - Y[o]) * u + (c - Y[o]) * w; const d = Y[o + n + 1]; return d + (c - d) * (1 - u) + (b - d) * (1 - w);
  }
  /** Refaz a malha. `nat`: terreno em volta, sem o cômodo; `tinta`: as quatro misturas do solo neste ponto. */
  faz(nat: Alt, tinta: (x: number, z: number, o: number[]) => void, mat: THREE.Material, group: THREE.Group) {
    this.velho = false; const { A, B, Y, c } = this, na = A.length, nb = B.length, X = new Float32Array(na * nb), Z = new Float32Array(na * nb), N = new Float32Array(na * nb);
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const o = j * na + i, p = mundo(c, A[i], B[j]); X[o] = p.x; Z[o] = p.z; const g = nat(p.x, p.z); N[o] = g; Y[o] = this.conta(A[i], B[j], g, p.x, p.z) - 0.004; if (g - Y[o] > 0.05) Y[o] += (fbm(p.x * 2.3 + 9, p.z * 2.3 + 4, 2) - 0.5) * 0.025; }
    const P: number[] = [], R: number[] = [], S: number[] = [], C: number[] = [], I: number[] = [], cell = (i: number, j: number) => { const o = j * na + i, da = A[i + 1] - A[i], dv = B[j + 1] - B[j]; return [(Y[o + 1] - Y[o] + Y[o + na + 1] - Y[o + na]) / 2 / da, (Y[o + na] - Y[o] + Y[o + na + 1] - Y[o + 1]) / 2 / dv]; }, G = Array.from({ length: (na - 1) * (nb - 1) }, (_, k) => cell(k % (na - 1), (k / (na - 1)) | 0)), ing = (i: number, j: number) => (i < 0 || j < 0 || i >= na - 1 || j >= nb - 1 ? null : G[j * (na - 1) + i]);
    const s = Math.sin(c.f), k = Math.cos(c.f), cor = [0, 0, 0, 0];
    for (let j = 0; j < nb - 1; j++) for (let i = 0; i < na - 1; i++) {
      if (!this.tem((A[i] + A[i + 1]) / 2, (B[j] + B[j + 1]) / 2)) continue; const g = ing(i, j)!, prumo = Math.hypot(g[0], g[1]) > 1.4, q0 = P.length / 3;
      for (const [e, w] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const o = (j + w) * na + i + e; let ga = g[0], gv = g[1]; if (!prumo) { let n = 0; ga = gv = 0; for (const dj of [-1, 0]) for (const di of [-1, 0]) { const h = ing(i + e + di, j + w + dj); if (h && Math.hypot(h[0], h[1]) <= 1.4) { ga += h[0]; gv += h[1]; n++; } } ga /= n || 1; gv /= n || 1; } // a quina fica viva: parede e piso não misturam a luz
        const nx = -(ga * k - gv * s), nz = -(-ga * s - gv * k), L = Math.hypot(nx, 1, nz); P.push(X[o], Y[o], Z[o]); R.push(nx / L, 1 / L, nz / L); tinta(X[o], Z[o], cor); const f = N[o] - Y[o]; S.push(cor[0], cor[1], Math.max(cor[2], Math.min(1, f * 3)), cor[3]); C.push(prumo ? (f > 0.2 ? 0.45 : -0.1) : 0);
      }
      I.push(q0, q0 + 1, q0 + 2, q0 + 1, q0 + 3, q0 + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(R, 3)); g.setAttribute("splat", new THREE.Float32BufferAttribute(S, 4)); g.setAttribute("cav", new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); g.computeBoundingSphere();
    if (!this.mesh) { this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false; this.mesh.layers.enable(REFLEXO); group.add(this.mesh); } else { this.mesh.geometry.dispose(); this.mesh.geometry = g; } this.mesh.visible = true;
  }
  fim() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; } this.on = false; }
}
