// Pessoa B. O corpo de um homem vivo na física: não congela, tem músculo, pode ser preso por um ponto e levado a uma pose. E as quedas dele.
// Quem desaba ou tropeça segue um caminho de poses (joelhos, mãos, chão) por uma âncora que afrouxa: o peso, o chão e as juntas fazem o resto. Quem é lançado só tem músculo.
import { GUN_A, GUN_B, HEAD, J, NJ, Rag, type Pile } from "./ragdoll.ts"; import { peito, suave } from "./mistura.ts"; import type { Pedido } from "./reacoes-tipos.ts";
const { sin, cos, max, min, abs, hypot: hyp, sqrt } = Math, clamp = (v: number, a: number, b: number) => max(a, min(b, v)), PUNHO = GUN_A / (GUN_A + GUN_B);
type Solo = (x: number, z: number) => number;

/** Uma pose do caminho: hora, lugar e rumo no mundo, e os 14 primeiros números da pose. */
interface Chave { t: number; x: number; z: number; f: number; q: number[] }
/** O caminho de uma queda. `fim`: a última pose é a que a simulação pede, e muda com ela. `vx`, `vz`: velocidade com que ele chega. */
interface Plano { K: Chave[]; vx: number; vz: number; fim: boolean; /** De lado, o tronco precisa de mais ajuda para não rolar de costas. */ lado: boolean }
/** Onde e como o homem estava ao começar: `q`, os 21 números da pose; `vx`, `vz`: a velocidade dele. */
export interface Partida { x: number; z: number; f: number; q: ArrayLike<number>; vx: number; vz: number }

export class Vivo extends Rag {
  vivo = true;
  /** Força da âncora que leva os pontos à pose de `leva`, de 0 a 1, e o peso de cada ponto nela. */ ancora = 0; pesos = new Float32Array(NJ).fill(1);
  /** A mão que não larga a arma, ou -1. */ empunha = -1; queda: Plano | null = null; /** Tronco no chão há tantos segundos. */ deitou = 0;
  private de: Float32Array | null = null; private para: Float32Array | null = null; private pinos = new Map<number, Float64Array>(); private brando = 0; private nP = 1; private iP = 0; private u = 1;
  /** Pose no mundo que a âncora procura neste quadro; entre um quadro e outro, cada conta usa o meio do caminho. */
  leva(q: Float32Array) { if (this.para) { this.de!.set(this.para); this.para.set(q); } else { this.de = q.slice(); this.para = q.slice(); } }
  deixa() { this.de = this.para = null; this.ancora = 0; }
  /** Prende o ponto `j` neste lugar do mundo, dentro da solução: chamar a cada quadro com o lugar novo. */
  prendePonto(j: number, x: number, y: number, z: number) { const e = j * 3, q = this.pinos.get(j); if (q) { q[0] = q[3]; q[1] = q[4]; q[2] = q[5]; q[3] = x; q[4] = y; q[5] = z; } else this.pinos.set(j, new Float64Array([this.p[e], this.p[e + 1], this.p[e + 2], x, y, z])); }
  soltaPontos() { this.pinos.clear(); }
  /** Parte do peso que o corpo sente, de 0 a 1; negativa: segue as pernas, como em qualquer corpo. */
  pesa(v: number) { if (v < 0) this.peso = null; else (this.peso ??= new Float32Array(NJ)).fill(v); }
  /** Morreu no meio: vira um corpo comum, com a velocidade que tinha, e daí em diante segue as contas dos mortos. Os músculos ainda seguram por um instante. */
  morre(): Rag { this.brando = 0.3; this.renasce(); this.mira(this.p); this.vivo = false; this.deixa(); this.queda = null; this.empunha = -1; this.soltaPontos(); this.presos = 0; this.peso = null; this.estica = null; this.forca = -1; this.estorvos = []; this.age = 0; this.still = this.drawn = false; return this; }
  update(dt: number, at: Solo, pile: Pile) { this.nP = max(1, this.passos(dt)); this.iP = 0; this.presos = this.pinos.size + 1; if (!this.vivo) { if (this.brando <= 0) return super.update(dt, at, pile); this.brando -= dt; const { p, o } = this, a = p.slice(), v = p.map((x, e) => x - o[e]); super.update(dt, at, pile); // morto há pouco: a pose de vivo passa dos limites das juntas, e eles a cobram aos poucos
      for (let e = 0; e < p.length; e += 3) { const x = p[e] - a[e], y = p[e + 1] - a[e + 1], z = p[e + 2] - a[e + 2], d = hyp(x, y, z), m = (hyp(v[e], v[e + 1], v[e + 2]) / this.h + 1.2) * dt; if (d > m) { const c = m / d - 1; for (const [r, q] of [[0, x], [1, y], [2, z]]) { p[e + r] += q * c; o[e + r] += q * c; } } } return; }
    super.update(dt, at, pile); for (let e = 0; e < 5; e++) this.ossos(1, true); }
  protected ritmo(n: number) {
    super.ritmo(n); if (!this.vivo) return; this.calm = 0; this.age = min(this.age, 0.9); this.iP++; const u = (this.u = min(1, this.iP / this.nP)), { p, o, h, para: A, de: B, pesos, ancora } = this; if (!A || !B || ancora <= 0) return; const vq = 1 / (this.nP * h);
    for (let j = 0; j < NJ; j++) { const w = pesos[j] * ancora; if (w) for (let e = j * 3; e < j * 3 + 3; e++) o[e] -= (220 * (B[e] + (A[e] - B[e]) * u - p[e]) + 24 * ((A[e] - B[e]) * vq - (p[e] - o[e]) / h)) * w * h * h; }
  }
  /** Os ossos mandam por último: a âncora e o chão puxam muito. `leva` também o passado, para não mudar a velocidade. */
  private ossos(m: number, leva = false) {
    const { p, o, k, S: { elos, cede: W } } = this; for (const [a, b, len, tipo] of elos) if (!tipo) { const i = a * 3, q = b * 3, x = p[q] - p[i], y = p[q + 1] - p[i + 1], z = p[q + 2] - p[i + 2], d = hyp(x, y, z) || 1e-4, f = ((d - len * k) / d / (W[a] + W[b])) * m, v = f * W[a], w = f * W[b]; p[i] += x * v; p[i + 1] += y * v; p[i + 2] += z * v; p[q] -= x * w; p[q + 1] -= y * w; p[q + 2] -= z * w; if (leva) { o[i] += x * v; o[i + 1] += y * v; o[i + 2] += z * v; o[q] -= x * w; o[q + 1] -= y * w; o[q + 2] -= z * w; } }
  }
  protected segura() {
    this.ossos(0.8); const { p, u } = this;
    if (this.empunha >= 0) { const h = (J.haL + this.empunha) * 3, a = J.butt * 3, b = J.muz * 3; for (let e = 0; e < 3; e++) { const d = p[h + e] - p[a + e] - (p[b + e] - p[a + e]) * PUNHO; p[h + e] -= d * 0.15; p[a + e] += d * 0.85; p[b + e] += d * 0.85; } }
    for (const [j, q] of this.pinos) for (let e = 0; e < 3; e++) p[j * 3 + e] = q[e] + (q[e + 3] - q[e]) * u;
  }
}

// ---------- poses escritas em juntas ----------
type P3 = [number, number, number]; const H: P3 = [0, 0, 0], S: P3 = [0, 0, 0], T: P3 = [0, 0, 0], R1: P3 = [0, 0, 0], R2: P3 = [0, 0, 0];
function ik(l1: number, l2: number, px: number, py: number, pz: number, A: P3) {
  const x = T[0] - A[0], y = T[1] - A[1], z = T[2] - A[2], D = hyp(x, y, z) || 1e-3, d = clamp(D, abs(l1 - l2) + 0.02, l1 + l2 - 0.004), a = x / D, b = y / D, c = z / D, m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(max(0, l1 * l1 - m * m)), q = px * a + py * b + pz * c, ox = px - a * q, oy = py - b * q, oz = pz - c * q, l = hyp(ox, oy, oz) || 1;
  R1[0] = A[0] + a * m + (ox / l) * h; R1[1] = A[1] + b * m + (oy / l) * h; R1[2] = A[2] + c * m + (oz / l) * h; R2[0] = A[0] + a * d; R2[1] = A[1] + b * d; R2[2] = A[2] + c * d;
}
/** As juntas de uma pose (14 números, como em `soldiers.ts`) posta no mundo, seguindo o chão. A arma não é escrita. */
export function juntasDe(q: ArrayLike<number>, x: number, z: number, f: number, k: number, solo: Solo, o: Float32Array) {
  const c = cos(f), s = sin(f), g0 = solo(x, z), put = (j: number, v: P3) => { const X = x + (v[0] * c + v[2] * s) * k, Z = z + (v[2] * c - v[0] * s) * k; j *= 3; o[j] = X; o[j + 1] = g0 + clamp(solo(X, Z) - g0, -0.4, 0.4) + v[1] * k; o[j + 2] = Z; };
  const py = q[0], pz = q[1], l = q[2], cl = cos(l), sl = sin(l), ct = cos(q[3]), st = sin(q[3]), at = (a: number, b: number, w: number, v: P3) => { v[0] = ct * a + st * w; v[1] = py + st * sl * a + cl * b - ct * sl * w; v[2] = pz - st * cl * a + sl * b + ct * cl * w; return v; };
  const lw = suave((0.47 - py) / 0.12) * suave((abs(l) - 0.45) / 0.3), hl = clamp(l * 0.35, -1.2, 0.45), u = suave((-l - 0.7) / 0.5), n: P3 = [0, 0, 0]; at(0, 0, 0, H); put(J.hip, H); at(0, 0.56, 0, n); put(J.neck, n); let ay = cos(hl) + (cl - cos(hl)) * u, az = sin(hl) + (sl - sin(hl)) * u; const m = hyp(ay, az) || 1; ay /= m; az /= m; put(J.head, [n[0], n[1] + ay * HEAD, n[2] + az * HEAD]); put(J.hat, [n[0], n[1] + ay * 0.24, n[2] + az * 0.24]);
  for (let e = 0; e < 2; e++) { const d = e ? 1 : -1; at(0.095 * d, -0.02, 0, H); at(0.205 * d, 0.47, 0, S); put(J.hL + e, H); put(J.shL + e, S); T[0] = 0.11 * d + 0.06 * d * lw; T[1] = q[5 + e * 2] + 0.06; T[2] = q[4 + e * 2]; ik(0.45, 0.46, (l < 0 ? 0.3 : 1) * d * lw, 0.15 + ((l < 0 ? 1 : 0.05) - 0.15) * lw, 1 - lw, H); put(J.knL + e, R1); put(J.ftL + e, R2);
    T[0] = q[8 + e * 3]; T[1] = q[9 + e * 3]; T[2] = q[10 + e * 3]; const w = l > 0 ? lw : 0; ik(0.29, 0.28, d * (0.7 + 0.3 * w), -0.8 + 0.9 * w, -0.35 + 0.25 * w, S); put(J.elL + e, R1); put(J.haL + e, R2); }
}
/** A arma da pose, da coronha à boca do cano. */
function armaDe(q: ArrayLike<number>, x: number, z: number, f: number, k: number, solo: Solo, o: Float32Array) {
  const c = cos(f), s = sin(f), cp = cos(q[17]), gx = sin(q[18]) * cp, gy = sin(q[17]), gz = cos(q[18]) * cp; for (const [j, u] of [[J.butt, -GUN_A], [J.muz, GUN_B]] as const) { const a = q[14] + gx * u, b = q[16] + gz * u, X = x + (a * c + b * s) * k, Z = z + (b * c - a * s) * k; o[j * 3] = X; o[j * 3 + 1] = solo(X, Z) + (max(q[15], 0.04) + gy * u) * k; o[j * 3 + 2] = Z; }
}
const Q0 = new Float32Array(NJ * 3), QP = new Float64Array(17);
/** O caminho na hora `t`: passa por cada pose sem parar nela. */
function caminho(P: Plano, t: number, o: Float64Array) {
  const K = P.K, n = K.length, val = (k: number, e: number) => (e < 14 ? K[k].q[e] : e === 14 ? K[k].x : e === 15 ? K[k].z : K[k].f); let i = 0; while (i < n - 2 && t > K[i + 1].t) i++; const h = K[i + 1].t - K[i].t, u = clamp((t - K[i].t) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  for (let e = 0; e < 17; e++) {
    const a = val(i, e), b = val(i + 1, e), d = (b - a) / h, tg = (k: number) => { if (k === 0) return e === 14 ? P.vx : e === 15 ? P.vz : 0; if (k === n - 1) return 0; const p = (val(k, e) - val(k - 1, e)) / (K[k].t - K[k - 1].t), q = (val(k + 1, e) - val(k, e)) / (K[k + 1].t - K[k].t); return p * q <= 0 ? 0 : (2 * p * q) / (p + q); }, m0 = tg(i), m1 = tg(i + 1);
    o[e] = a + (d * (3 * u2 - 2 * u3) + m0 * (u3 - 2 * u2 + u) + m1 * (u3 - u2)) * h;
  }
}
/** Braços e pernas soltos em volta do tronco de agora: `a` ângulo dos braços à frente, `abre` para os lados, `c` das coxas, `j` dos joelhos. Só os ângulos contam. */
function solto(g: Rag, a0: number, a1: number, abre: number, c0: number, c1: number, j: number) {
  const p = g.p; Q0.set(p); let yx = p[3] - p[0], yy = p[4] - p[1], yz = p[5] - p[2], l = hyp(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l; let xx = p[9] - p[6], xy = p[10] - p[7], xz = p[11] - p[8]; l = hyp(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l; const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx;
  const osso = (m: number, b: number, s: number, a: number, len: number) => { const u = -cos(a), v = sin(a), n = len / hyp(s, 1); Q0[b * 3] = Q0[m * 3] + (xx * s + yx * u + zx * v) * n; Q0[b * 3 + 1] = Q0[m * 3 + 1] + (xy * s + yy * u + zy * v) * n; Q0[b * 3 + 2] = Q0[m * 3 + 2] + (xz * s + yz * u + zz * v) * n; };
  for (let e = 0; e < 2; e++) { const d = e ? 1 : -1, a = e ? a1 : a0, c = e ? c1 : c0; osso(J.shL + e, J.elL + e, d * abre, a, 0.29); osso(J.elL + e, J.haL + e, d * abre * 0.5, a + 0.45, 0.28); osso(J.hL + e, J.knL + e, d * 0.15, c, 0.45); osso(J.knL + e, J.ftL + e, 0, c - j, 0.46); } return Q0;
}

// ---------- as quedas ----------
export type Lado = "costas" | "brucos" | "lado";
const TRONCO = [J.hip, J.neck, J.shL, J.shR, J.hL, J.hR];
/** Quanto tempo leva o caminho da queda; 0: não tem caminho. */ export const demora = (g: Vivo) => (g.queda ? g.queda.K[g.queda.K.length - 1].t : 0);
function traca(g: Vivo, a: Partida, L: { t: number; z: number; x?: number; f?: number; q: number[] }[], fim: boolean, lado: boolean, ex = 0, ez = 0) {
  const k = g.k, s = sin(a.f), c = cos(a.f), K: Chave[] = [{ t: 0, x: a.x, z: a.z, f: a.f, q: Array.from({ length: 14 }, (_, e) => a.q[e]) }];
  for (const b of L) { const e = suave(b.t / 0.55), X = (b.x ?? 0) * k, Z = b.z * k; K.push({ t: b.t, x: a.x + X * c + Z * s + ex * e, z: a.z - X * s + Z * c + ez * e, f: a.f + (b.f ?? 0), q: b.q }); } g.queda = { K, vx: a.vx, vz: a.vz, fim, lado }; g.estica = [28, 0, 28, 0]; g.forca = 0.9;
}
/** Os joelhos cedem, ele se apoia e assenta. `lado`: como fica no fim; `alvo`: a pose do fim, em 21 números. */
export function desaba(g: Vivo, p: Pedido, lado: Lado, sorte: () => number, a: Partida, alvo: ArrayLike<number>, destro = true) {
  const r = () => sorte() * 2 - 1, T = 1 + r() * 0.14, F = Array.from({ length: 14 }, (_, e) => alvo[e]), o = p.f > 0 ? 0.34 + 0.22 * p.f : 0.05, m = (q: number[]) => { if (destro) return q; const t = q.slice(); for (let e = 0; e < 3; e++) { t[8 + e] = q[11 + e] * (e ? 1 : -1); t[11 + e] = q[8 + e] * (e ? 1 : -1); } return t; }, tw = r() * 0.16, b = 0.85 + sorte() * 0.3, giro = r() * 0.35, y = r() * 0.03;
  if (lado === "brucos") traca(g, a, [
    { t: 0.42 * T, z: 0.2 * b, f: giro * 0.2, q: m([0.46 + y, 0, 0.3 + tw * 0.5, tw, -0.22, 0.02, -0.28, 0.05, -0.2, 0.44, 0.28, 0.05, 0.66, 0.2]) },
    { t: 0.8 * T, z: 0.36 * b, f: giro * 0.6, q: m([0.4, 0, 0.98, tw * 0.5, -0.46, 0.03, -0.4, 0.03, -0.22, 0.06, 0.6, 0.2, 0.07, 0.54]) }, { t: 1.2 * T, z: 0.56 * b, f: giro, q: F }], true, false, p.dx * o, p.dz * o);
  else if (lado === "costas") traca(g, a, [
    { t: 0.38 * T, z: -0.14 * b, f: giro * 0.2, q: m([0.56 + y, 0, 0.4 + tw * 0.5, tw, 0.17, 0, 0.11, 0, -0.2, 0.6, 0.28, 0.05, 0.74, 0.22]) }, { t: 0.7 * T, z: -0.42 * b, f: giro * 0.5, q: m([0.15, 0, -0.12, tw * 1.5, 0.48, 0, 0.42, 0, -0.32, 0.07, -0.26, 0.05, 0.36, 0.16]) },
    { t: 1.02 * T, z: -0.46 * b, f: giro * 0.8, q: m([0.14, 0, -0.8, tw, 0.56, 0.02, 0.5, 0.01, -0.36, 0.07, -0.42, 0.05, 0.3, -0.06]) }, { t: 1.42 * T, z: -0.48 * b, f: giro, q: F }], true, false, p.dx * o, p.dz * o);
  else { const s = F[3] < 0 ? -1 : 1, v = -s * (0.6 + 0.5 * sorte()) * 1.57; traca(g, a, [
    { t: 0.4 * T, z: 0.14 * b, f: v * 0.08, q: m([0.47 + y, 0, 0.2 + tw * 0.4, 0.1 * s, -0.2, 0.02, -0.25, 0.04, -0.2, 0.48, 0.24, 0.04, 0.64, 0.2]) }, { t: 0.76 * T, z: 0.1, x: 0.06 * s, f: v * 0.55, q: m([0.25, 0, -0.38, 0.5 * s, 0.16, 0.05, 0.22, 0.04, -0.34, 0.09, -0.18, 0.05, 0.4, 0.08]) },
    { t: 1.06 * T, z: 0.08, x: 0.08 * s, f: v * 0.9, q: m([0.16, 0, -0.98, 0.85 * s, 0.32, 0.1, 0.27, 0.13, -0.3, 0.1, -0.4, 0.06, 0.28, -0.08]) }, { t: 1.42 * T, z: 0.08, x: 0.08 * s, f: v, q: F }], true, true, p.dx * o, p.dz * o); }
  const e = p.f > 0 ? 0.9 + 0.5 * p.f : 0.35, t = r() * 0.5 + (r() < 0 ? -0.7 : 0.7); for (const [j, w] of [[J.neck, 1], [J.shL, 1], [J.shR, 1], [J.head, 1], [J.hip, 0.5]] as const) g.push(j, p.dx * e * w, 0, p.dz * e * w); // a pancada: o tronco vai um pouco com ela e torce
  { const x = (g.p[9] - g.p[6]) * t, z = (g.p[11] - g.p[8]) * t; g.push(J.shL, z, 0, -x); g.push(J.shR, -z, 0, x); }
}
/** Lançado pelo estouro. `d`: distância; cai de qualquer lado. */
export function joga(g: Vivo, p: Pedido, sorte: () => number) {
  const f = p.d > 0 ? clamp(1 - p.d / 2.2, 0, 1) : clamp(p.f, 0, 1), v = 1.2 + 2.2 * f, up = 0.45 + 0.75 * f, w = (0.8 + 1.1 * f) * (0.85 + sorte() * 0.3), r = () => sorte() * 2 - 1, cy = g.p[1], tw = r() * (0.6 + 1.6 * f), x0 = g.p[0], z0 = g.p[2];
  for (let j = 0; j < NJ; j++) { const e = j * 3, a = g.p[e + 1] - cy, h = v * 0.9 + a * w, q = j > 9 && j < 14 ? 0.4 + 0.5 * f : 1, X = g.p[e] - x0, Z = g.p[e + 2] - z0; g.push(j, p.dx * h * q + Z * tw + r() * 0.2, up * (j > 9 && j < 14 ? 0.85 : 1), p.dz * h * q - X * tw + r() * 0.2); }
  for (let e = 0; e < 2; e++) { g.push(J.haL + e, r() * 0.7, 0.4 + sorte() * 0.7, r() * 0.7); g.push(J.elL + e, r() * 0.3, 0.3, r() * 0.3); } g.estica = [28, 0, 28, 0]; g.forca = 0.8; g.queda = null;
}
/** Correndo, o pé bate e o corpo passa por cima dele: mãos à frente, peito no chão. Também quem se joga no chão. */
export function tropeca(g: Vivo, _p: Pedido, sorte: () => number, a: Partida) {
  const r = () => sorte() * 2 - 1, v = hyp(a.vx, a.vz), D = clamp(0.26 * v, 0.6, 1) * (0.92 + sorte() * 0.1), T = (1.16 - 0.05 * min(v, 4)) * (1 + r() * 0.08), e = sin(a.q[4] - a.q[6]) < 0 ? 0 : 1, tw = r() * 0.2, giro = r() * 0.25, pe = (a: number, h: number, b: number, i: number) => (e ? [b, i, a, h] : [a, h, b, i]), f = v > 0.6 ? Math.atan2(a.vx, a.vz) - a.f : 0, vira = abs(f) < 1.2 ? f : 0;
  const c = cos(vira), s = sin(vira), q = (t: number, z: number, L: number[]) => ({ t: t * T, x: z * s, z: z * c, f: vira * suave(t * 2) + giro * t, q: L }), h = r() * 0.05;
  traca(g, a, [q(0.2, 0.4 * D, [0.8, 0, 0.5, tw, ...pe(-0.42 * D - 0.12, 0.05, -0.1, 0.03), -0.26, 0.84 + h, 0.46, 0.27, 0.88 - h, 0.46]), q(0.45, 0.78 * D, [0.45, 0, 1.02, tw * 0.6, ...pe(-0.6, 0.1, -0.44, 0.05), -0.23, 0.1, 0.7 + h, 0.21, 0.12, 0.7 - h]), q(0.74, D, [0.145, 0, 1.45, tw * 0.3, ...pe(-0.85, 0.05, -0.82, 0.05), -0.25, 0.06, 0.82 + h, 0.23, 0.06, 0.8 - h])], false, false);
}
/** Cai de onde estava suspenso, já deitado. */
export function larga(g: Vivo, _p: Pedido, _sorte: () => number) { g.queda = null; g.forca = 0.3; }

const W = new Float32Array(NJ * 3);
/** Uma vez por quadro enquanto cai: a força dos músculos, a mira e a âncora ao longo da queda. `t`: segundos desde o começo, já contado este quadro; `alvo`: a pose que a simulação pede, em 21 números; `ferido`: larga a arma onde a pose a quer; `n`: número só deste homem, de 0 a 1. */
export function conduz(g: Vivo, p: Pedido, t: number, dt: number, alvo: ArrayLike<number> | null, ferido: boolean, solo: Solo, n: number) {
  const P = g.queda; if (g.p[J.neck * 3 + 1] - solo(g.p[3], g.p[5]) < 0.32) g.deitou += dt; const no = g.deitou;
  if (P) {
    const F = P.K[P.K.length - 1], u = min(1, t / F.t), z = t > F.t ? max(P.lado ? 0.4 : 0, 1 - (t - F.t) / 0.35) : 1; if (P.fim && alvo) for (let e = 0; e < 14; e++) F.q[e] = alvo[e]; caminho(P, t, QP); juntasDe(QP as unknown as ArrayLike<number>, QP[14], QP[15], QP[16], g.k, solo, W); for (let e = J.butt * 3; e < J.hat * 3; e++) W[e] = g.p[e];
    g.mira(W); const w = g.pesos; w.fill(0.32 - 0.14 * u); for (const j of TRONCO) w[j] = 0.95 - (P.lado ? 0.15 : 0.5) * u; w[J.head] = 0.5; w[J.butt] = w[J.muz] = w[J.hat] = 0; if (ferido && P.fim && alvo && u > 0.3) { g.empunha = -1; armaDe(alvo, F.x, F.z, F.f, g.k, solo, W); w[J.butt] = w[J.muz] = 0.4 * suave((u - 0.3) / 0.25); } g.leva(W); g.ancora = z; g.forca = 0.12 + (0.75 - 0.55 * u) * z; g.pesa(0.3 + 0.5 * u + 0.2 * (1 - z)); return;
  }
  if (p.jeito === "larga") { g.forca = max(0.08, 0.3 - t * 0.4); return; }
  if (no > 0.05) for (let j = J.knL; j <= J.ftR; j++) if (g.p[j * 3 + 1] - solo(g.p[j * 3], g.p[j * 3 + 2]) > 0.22 * g.k) g.push(j, 0, -22 * dt, 0); // ninguém fica de pernas para o ar
  // no ar abre os braços; no chão as pernas se estendem e tudo afrouxa
  const m = suave(no / 0.25), b = peito(g.p), a = 0.9 + n * 0.7, c = b < 0 ? 0.05 : 0.25; g.mira(solto(g, a * (1 - m) + (b < 0 ? 2.2 : 0.4) * m, (1.7 - n * 0.6) * (1 - m) + (b < 0 ? 1.9 : 0.7) * m, 0.8 + 0.2 * m, 0.45 * (1 - m) + c * m, (0.1 + n * 0.3) * (1 - m) + (c + 0.1 * n) * m, 0.5 * (1 - m) + (b < 0 ? 0.05 : 0.35 * n) * m)); g.forca = no ? max(0.14, 0.6 - no * 1.1) : 0.6;
}
