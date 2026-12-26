// Medo do fogo: até onde cada homem se arrisca perto das chamas, para onde recua e por onde dá a volta sem se mostrar ao inimigo.
import { clamp, hypot } from "./rng.ts";
import { D, NC, NW, W } from "./terrain.ts";
import type { Sim } from "./sim";
import type { Company, Soldier } from "./types";
import { FC, FD, FW } from "./wild.ts";

/** Meia janela da procura de caminho, em casas de 2 m; e quantas casas ela pode abrir. */
const J = 22, N = J * 2 + 1, MAX = 1100, R2 = Math.SQRT2;
type P = { x: number; z: number };

export class Medo {
  private S: Sim; private modo: Uint8Array; private px: Float32Array; private pz: Float32Array; private prox: Float32Array; private viu: Float32Array;
  private lx: Float32Array; private lz: Float32Array; private lt: Float32Array; private ox: Float32Array; private oz: Float32Array; // lugar seguro escolhido, até quando vale, e a vaga que ele substitui
  private g = new Float32Array(N * N); private de = new Int32Array(N * N); private vez = new Int32Array(N * N); private nv = 0; private heap: number[] = []; private key: number[] = [];
  private vistas = new Map<Company, { t: number; m: Map<number, number> }>(); private cedeu = new Map<Company, { x: number; z: number; o: number; t: number; livre: number }>(); private refez = new Map<Company, number>();
  /** Para os testes: voltas calculadas, companhias que cederam terreno ao fogo e que voltaram. */
  conta = { voltas: 0, cedem: 0, voltam: 0 };
  constructor(S: Sim) { this.S = S; const n = S.men.length, f = () => new Float32Array(n); this.modo = new Uint8Array(n); this.px = f(); this.pz = f(); this.prox = f(); this.viu = f().fill(-1); this.lx = f(); this.lz = f(); this.lt = f().fill(-1); this.ox = f(); this.oz = f(); }

  /** Quanto calor à vista este homem aguenta: o corajoso chega a 4 m das chamas, o medroso para a 7. Sob tiro, em carga ou salvando alguém, arrisca mais; o cavalo, menos. */
  tol(s: Soldier) { const o = s.c.order.k; return clamp(0.27 + 0.2 * s.brave + (s.seed - 0.5) * 0.08 + (s.st === "rout" || o === "charge" ? 0.08 : 0) + (s.sup > 0.4 ? 0.07 : 0) + (s.help ? 0.22 : 0) + (s.gun ? 0.06 : 0) + (s.off?.k === "balde" ? 0.26 : 0) - (s.up ? 0.1 : 0), 0.18, s.off?.k === "balde" ? 0.78 : 0.72); }
  teme(s: Soldier) { return this.S.wild.alight && this.S.wild.receio(s.x, s.z) > this.tol(s); }
  /** Rumo das chamas, para quem recuou e as vigia. Nulo: não há fogo que o prenda. */
  olha(s: Soldier): number | null {
    const F = this.S.wild; if (!F.alight || !this.modo[s.id]) return null; const a = F.receio(s.x + 2, s.z) - F.receio(s.x - 2, s.z), b = F.receio(s.x, s.z + 2) - F.receio(s.x, s.z - 2); return Math.abs(a) + Math.abs(b) < 0.02 ? null : Math.atan2(a, b);
  }

  /** O que o inimigo vê de cada casa de 4 m, lembrado por três segundos pela companhia inteira. A fumaça conta: atrás dela não se é visto. */
  private vista(c: Company, x: number, z: number) {
    if (!c.threats.length || c.cd > 230) return 0; const S = this.S; let v = this.vistas.get(c); if (!v) this.vistas.set(c, (v = { t: -9, m: new Map() })); if (S.t - v.t > 3) { v.t = S.t; v.m.clear(); }
    const k = ((z / NC) | 0) * NW + ((x / NC) | 0); let e = v.m.get(k); if (e === undefined) v.m.set(k, (e = S.exposed(c.threats, ((k % NW) + 0.5) * NC, (((k / NW) | 0) + 0.5) * NC, 1.5))); return e;
  }

  /** O lugar onde este homem fica quando a sua vaga está perto demais do fogo: o mais próximo dela que ele aguente, de preferência fora das vistas e sem gente em cima. */
  lugar(s: Soldier, x: number, z: number): [number, number] {
    const F = this.S.wild, i = s.id; if (!F.alight) return [x, z]; const tol = this.tol(s), t = this.S.t, tem = this.lt[i] > t && hypot(this.ox[i] - x, this.oz[i] - z) < 3;
    if (F.receio(x, z) <= (tem ? tol * 0.7 : tol)) { this.lt[i] = -1; return [x, z]; }
    if (tem && F.receio(this.lx[i], this.lz[i]) <= tol) { this.lt[i] = t + 6; return [this.lx[i], this.lz[i]]; }
    const S = this.S, T = S.ter, c = s.c, a0 = s.seed * 6.283, e0 = c.threats[0]; let b = 1e9, bx = s.x, bz = s.z;
    for (let r = 2; r <= 30 && r < b; r += r < 14 ? 2 : 4) for (let k = 0; k < 16; k++) {
      const a = a0 + (k / 16) * 6.283, X = clamp(x + Math.sin(a) * r, 2, W - 2), Z = clamp(z + Math.cos(a) * r, 2, D - 2), q = T.idx(X, Z); let v = r + hypot(X - s.x, Z - s.z) * (c.moving ? 0.8 : 0.45); if (v >= b) continue;
      if (F.receio(X, Z) > tol * 0.85 || T.H[q] < -0.2 || T.cov[q] > 0.7) continue; if (e0 && c.cd < 150) v += Math.max(0, hypot(e0.x - x, e0.z - z) - hypot(e0.x - X, e0.z - Z)) * 0.5; // não vai na direção do inimigo
      v += this.vista(c, X, Z) * 7; if (v >= b) continue; S.near(X, Z, 1.1, (o) => { if (o !== s && o.st === "ok" && o.side === s.side) v += 1.6; }); if (v < b) { b = v; bx = X; bz = Z; }
    }
    if (b === 1e9) { const p = S.cool(s); bx = p.x; bz = p.z; } this.ox[i] = x; this.oz[i] = z; this.lx[i] = bx; this.lz[i] = bz; this.lt[i] = t + 6; return [bx, bz];
  }

  /** Aonde pisar agora para chegar a (x, z) sem entrar no calor. Nulo: o caminho está livre. O próprio lugar: esperar aqui. */
  passo(s: Soldier, x: number, z: number): P | null {
    const F = this.S.wild, i = s.id, t = this.S.t; if (!F.alight) { this.modo[i] = 0; return null; }
    if (t < this.prox[i] && (!this.modo[i] || hypot(this.px[i] - s.x, this.pz[i] - s.z) > 0.7)) return this.modo[i] ? { x: this.px[i], z: this.pz[i] } : null;
    this.prox[i] = t + 0.3 + s.seed * 0.25; const tol = this.tol(s), aqui = F.receio(s.x, s.z), d = hypot(x - s.x, z - s.z), lim = this.modo[i] ? tol * 0.9 : tol; let pior = aqui;
    for (let q = Math.min(d, 28); q > 0 && pior <= lim; q -= 1.8) pior = Math.max(pior, F.receio(s.x + ((x - s.x) * q) / d, s.z + ((z - s.z) * q) / d));
    if (pior <= lim) { this.modo[i] = 0; this.viu[i] = -1; return null; }
    if (this.viu[i] < 0) this.viu[i] = t + (0.1 + 1.7 * ((s.seed * 7.31) % 1)) * (s.pose === 2 ? 1.5 : 1); // cada um percebe na sua hora
    if (t < this.viu[i] && F.warmth(s.x, s.z) <= 0.2 && aqui < 0.75) { this.prox[i] = Math.min(this.prox[i], this.viu[i]); return this.modo[i] ? { x: this.px[i], z: this.pz[i] } : null; }
    const [X, Z] = this.lugar(s, x, z); this.modo[i] = 1; if (aqui > tol && s.st !== "down") { /* o ferido foge como pode: de rastos ou curvado */ if (s.act !== "drag") s.pace = Math.max(s.pace, Math.min(4.3, 2.4 + (aqui - tol) * 5)); if (s.pose === 2) s.pose = 0; }
    let q: P = { x: s.x, z: s.z }; if (hypot(X - s.x, Z - s.z) > 0.7) q = this.volta(s, X, Z, tol, aqui) ?? q; this.px[i] = q.x; this.pz[i] = q.z; return q;
  }

  /** A volta: caminho mais barato numa janela de 90 m. Pesam o calor acima do que ele aguenta, o que o inimigo vê, o brejo e os obstáculos. Cercado, atravessa onde a faixa de fogo é mais fina. */
  private volta(s: Soldier, X: number, Z: number, tol: number, aqui: number): P | null {
    const { S, g, de, vez, heap, key } = this, F = S.wild, T = S.ter, c = s.c, ci = clamp((s.x / FC) | 0, 0, FW - 1), cj = clamp((s.z / FC) | 0, 0, FD - 1), v = ++this.nv; this.conta.voltas++; heap.length = key.length = 0;
    const L = hypot(X - s.x, Z - s.z), far = (J - 2) * FC; if (L > far) { let k = far / L; for (let q = far; q > 6; q -= 2) if (F.receio(s.x + ((X - s.x) * q) / L, s.z + ((Z - s.z) * q) / L) <= tol) { k = q / L; break; } X = s.x + (X - s.x) * k; Z = s.z + (Z - s.z) * k; }
    const gi = clamp((X / FC) | 0, 0, FW - 1) - ci + J, gj = clamp((Z / FC) | 0, 0, FD - 1) - cj + J, alvo = gj * N + gi, ini = J * N + J; if (alvo === ini) return { x: X, z: Z };
    const h = (k: number) => { const a = Math.abs((k % N) - gi), b = Math.abs(((k / N) | 0) - gj); return Math.max(a, b) + (R2 - 1) * Math.min(a, b); };
    const custo = (x: number, z: number) => { const q = T.idx(x, z), f = F.receio(x, z); return 1 + (f > tol ? (F.glowAt(x, z) > 0.9 ? 45 : 3 + 22 * (f - tol)) : f * 0.8) + this.vista(c, x, z) * 1.8 + (T.cov[q] > 0.7 ? 8 : 0) + (T.H[q] < -0.4 ? 6 : T.H[q] < 0 ? 1.5 : 0); };
    g[ini] = 0; vez[ini] = v; de[ini] = -1; heap.push(ini); key.push(h(ini)); let n = 0, fim = -1, perto = ini, ph = 1e9;
    while (heap.length && n++ < MAX) {
      const k = heap[0], lk = heap.pop()!, lv = key.pop()!, M = heap.length; if (M) { let c = 0; for (;;) { let m = c * 2 + 1; if (m >= M) break; if (m + 1 < M && key[m + 1] < key[m]) m++; if (key[m] >= lv) break; heap[c] = heap[m]; key[c] = key[m]; c = m; } heap[c] = lk; key[c] = lv; }
      if (k === alvo) { fim = k; break; } const i = k % N, j = (k / N) | 0, G = g[k], H = h(k); if (H < ph && k !== ini && F.receio((ci + i - J) * FC + 1, (cj + j - J) * FC + 1) <= tol) { ph = H; perto = k; }
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue; const I = i + a, K = j + b, wi = ci + I - J, wj = cj + K - J; if (I < 0 || K < 0 || I >= N || K >= N || wi < 1 || wj < 1 || wi >= FW - 1 || wj >= FD - 1) continue;
        const m = K * N + I, nd = G + custo(wi * FC + 1, wj * FC + 1) * (a && b ? R2 : 1); if (vez[m] === v && nd >= g[m] - 1e-6) continue; vez[m] = v; g[m] = nd; de[m] = k; const kk = nd + h(m); let c = heap.length; heap.push(m); key.push(kk);
        while (c > 0) { const p = (c - 1) >> 1; if (key[p] <= kk) break; heap[c] = heap[p]; key[c] = key[p]; c = p; } heap[c] = m; key[c] = kk;
      }
    }
    if (fim < 0) { fim = perto; if (fim === ini) return null; } const C: number[] = []; for (let k = fim; k !== ini && k >= 0; k = de[k]) C.push(k); // do fim para o começo
    const pt = (k: number): P => (k === alvo ? { x: X, z: Z } : { x: (ci + (k % N) - J) * FC + 1, z: (cj + ((k / N) | 0) - J) * FC + 1 }), quente = Math.max(tol, aqui); let r = pt(C[C.length - 1]);
    for (let m = Math.max(0, C.length - 9); m < C.length; m++) { // a casa mais distante que se alcança em linha reta, sem mais calor nem mais vista do que no caminho
      const p = pt(C[m]), l = hypot(p.x - s.x, p.z - s.z); let ok = true, ex = 0, brasa = 0.1; for (let q = m; q < C.length; q++) { const w = pt(C[q]); ex = Math.max(ex, this.vista(c, w.x, w.z)); if (F.receio(w.x, w.z) > tol) brasa += FC; } // `brasa`: metros quentes do caminho; a reta não pode ter mais
      for (let q = 1.4; q < l && ok; q += 1.4) { const x = s.x + ((p.x - s.x) * q) / l, z = s.z + ((p.z - s.z) * q) / l, f = F.receio(x, z); if (f > quente || (f > tol && q > 3 && aqui <= tol) || T.cov[T.idx(x, z)] > 0.7 || this.vista(c, x, z) > ex + 0.15 || (f > tol && (brasa -= 1.4) < 0)) ok = false; } if (ok) { r = p; break; }
    }
    const dx = r.x - s.x, dz = r.z - s.z, l = hypot(dx, dz); if (l > 3) { const k = (s.seed - 0.5) * 1.8, x = r.x - (dz / l) * k, z = r.z + (dx / l) * k; if (F.receio(x, z) <= tol && T.cov[T.idx(x, z)] < 0.7) return { x, z }; } // cada um pisa um pouco ao lado do outro
    return r;
  }

  /** O fogo está no caminho reto da companhia? */
  barra(ax: number, az: number, bx: number, bz: number) { const F = this.S.wild; if (!F.alight) return false; const L = hypot(bx - ax, bz - az) || 1, nx = (bz - az) / L, nz = -(bx - ax) / L; for (let q = 3; q < L; q += 3) for (const l of [-7, 0, 7]) if (F.receio(ax + ((bx - ax) * q) / L + nx * l, az + ((bz - az) * q) / L + nz * l) > 0.42) return true; return false; }
  /** Uma vez por segundo, por companhia: há fogo novo no caminho da marcha? Então refaz a rota. */
  refaz(c: Company): boolean {
    const S = this.S, F = S.wild; if (!F.alight || !c.moving || c.route?.in || c.flowReq || S.t < (this.refez.get(c) ?? 0)) return false; const o = c.order.via ?? c.order; let v = false;
    if (c.direct && this.cedeu.has(c) && hypot(c.gx - o.x, c.gz - o.z) > 3) return false; // está justamente saindo de perto do fogo
    if (c.direct) v = hypot(c.gx - c.cx, c.gz - c.cz) > 14 && this.barra(c.cx, c.cz, c.gx, c.gz);
    else if (c.flow) { let i = clamp((c.gz / NC) | 0, 0, D / NC - 1) * NW + clamp((c.gx / NC) | 0, 0, NW - 1); for (let k = 0; k < 12 && !v; k++) { const n = c.flow.de(i); if (n < 0) break; i = n; if (F.receio((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2) > 0.5) v = true; } }
    if (!v || hypot(o.x - c.cx, o.z - c.cz) < 10) return false; this.refez.set(c, S.t + 6); return true;
  }
  /** Companhia parada com o fogo em cima: o capitão a leva para perto dali, longe das chamas e fora das vistas, e a traz de volta quando elas passam. */
  cede(c: Company): { x: number; z: number; volta: boolean } | null {
    const S = this.S, F = S.wild, T = S.ter, q = this.cedeu.get(c), k = c.order.k; if (q && (q.o !== c.orderT || c.trench)) { this.cedeu.delete(c); return null; } if (c.moving || c.trench || c.up || c.gunT || !c.active || (k !== "hold" && k !== "move" && k !== "attack")) return null;
    const P = c.men.filter((s) => s.st === "ok" && !s.off && !s.away && !s.gun).map((s) => S.slot(s)), n = P.length; if (n < 3) return null; const calor = (x: number, z: number) => { let v = 0; for (const [a, b] of P) if (F.receio(a - c.gx + x, b - c.gz + z) > 0.4) v++; return v / n; };
    if (q) { q.livre = F.alight && calor(q.x, q.z) > 0.02 ? 0 : q.livre + 1; if (q.livre > 5) { this.cedeu.delete(c); if (k === "attack") return null; this.conta.voltam++; return { x: q.x, z: q.z, volta: true }; } }
    if (!F.alight || calor(c.gx, c.gz) < 0.3 || (q && S.t < q.t)) return null; const [fx, fz] = [Math.sin(c.h), Math.cos(c.h)]; let b = 1e9, bx = NaN, bz = 0;
    for (let a = 0; a < 16; a++) for (const r of [9, 15, 22, 30]) {
      const ux = Math.sin((a / 16) * 6.283), uz = Math.cos((a / 16) * 6.283), x = clamp(c.gx + ux * r, 8, W - 8), z = clamp(c.gz + uz * r, 8, D - 8); if (T.H[T.idx(x, z)] < 0.1 || calor(x, z) > 0.05) continue;
      let v = r * 0.05 + (ux * fx + uz * fz > 0.3 && c.cd < 200 ? 1 : 0) + ((F.ash[((z / FC) | 0) * FW + ((x / FC) | 0)] ? -0.3 : 0) + (ux < -0.3 ? 0.35 : 0)); // chão queimado não queima de novo; a favor do vento, o fogo vem atrás
      for (const w of [0.35, 0.7]) v += Math.max(0, F.receio(c.gx + ux * r * w, c.gz + uz * r * w) - F.receio(c.gx, c.gz)) * 1.5; for (const l of [-8, 0, 8]) v += this.vista(c, clamp(x + fz * l, 2, W - 2), clamp(z - fx * l, 2, D - 2)) * 0.5;
      for (const o of S.cos) if (o !== c && o.side === c.side && o.active && hypot(o.cx - x, o.cz - z) < 12) v += 0.8; if (v < b) { b = v; bx = x; bz = z; }
    }
    if (Number.isNaN(bx)) return null; if (q) q.t = S.t + 8; else this.cedeu.set(c, { x: c.gx, z: c.gz, o: c.orderT, t: S.t + 8, livre: 0 }); this.conta.cedem++; return { x: bx, z: bz, volta: false };
  }
}
