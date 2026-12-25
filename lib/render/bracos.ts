// Braços de quem está vivo, com as medidas do estudo dos ragdolls: as cápsulas do tronco e da cabeça, o cone do ombro e a postura neutra.
// Cada mão vai de um gesto a outro numa curva só, que parte e chega devagar, passa por fora do corpo e só então segue o alvo à risca.
// O cotovelo escolhe, no círculo que a mão lhe deixa, o ponto mais natural: perto da direção pedida, dentro do cone do ombro e fora do tronco e da cabeça.
import { OMBRO } from "./ragdoll";

type V = [number, number, number];
/** O tronco deste homem neste quadro, nas medidas dele: bacia, eixos do peito, nuca e o alto da cabeça. */
export interface Tronco { hip: V; X: V; Y: V; Z: V; nuca: V; topo: V }
const N = 28, MAO = 0.046, BR = 0.05, PEITO = 0.12, CABECA = 0.1, LADOS = 20;
const lim = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), macio = (a: number, b: number, x: number) => { const u = lim((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

/** Módulo de um vetor: `Math.hypot` custa oito vezes mais. */
const mod = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
export class Bracos {
  /** Por braço: 0 mão, 3 velocidade, 6 partida, 9 velocidade na partida, 12 alvo anterior, 15 cotovelo, 18 tempo, 19 duração, 20 vivo, 21 altura da curva, 22 velocidade do alvo. */
  private a = new Float32Array(0);
  /** Quanto a mão do último `mover` já chegou ao alvo (0 a 1). */
  chegou = 1;
  tamanho(homens: number) { this.a = new Float32Array(homens * 2 * N); }
  esquece(i: number) { this.a[i * 2 * N + 20] = this.a[(i * 2 + 1) * N + 20] = 0; }
  /** As três cápsulas do homem de agora, as metades do tronco e a cabeça: começo, eixo, comprimento ao quadrado e raio. */
  private C = new Float64Array(24); private n: V = [0, 0, 0];
  private capsulas(T: Tronco) {
    const C = this.C; for (let k = 0; k < 3; k++) { const o = k * 8, l = k ? 0.08 : -0.08; let m = 0; for (let e = 0; e < 3; e++) { const a = k === 2 ? T.nuca[e] + T.topo[e] * 0.068 : T.hip[e] + T.X[e] * l, d = (k === 2 ? T.nuca[e] + T.topo[e] * 0.153 : a + T.Y[e] * 0.47) - a; C[o + e] = a; C[o + 3 + e] = d; m += d * d; } C[o + 6] = m; C[o + 7] = k === 2 ? CABECA : PEITO; }
  }
  /** Distância de um ponto à superfície da cápsula `k`. Com `fora`, escreve em `this.n` a direção para fora. */
  private folga(k: number, px: number, py: number, pz: number, fora = false) {
    const C = this.C, o = k * 8, x = C[o + 3], y = C[o + 4], z = C[o + 5], ax = px - C[o], ay = py - C[o + 1], az = pz - C[o + 2], t = lim((ax * x + ay * y + az * z) / C[o + 6], 0, 1), dx = ax - x * t, dy = ay - y * t, dz = az - z * t, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
    if (fora) { const n = this.n; n[0] = dx / d; n[1] = dy / d; n[2] = dz / d; } return d - C[o + 7];
  }

  /** Leva a mão `k` (0 ou 1) do homem `i` ao alvo `g`. `novo`: começou outro gesto; `preso`: o alvo é contínuo (a haste, o cabo do tiro) e a mão não o larga; `ritmo`: 1 é o passo normal, mais é mais lento. `P`: para onde o cotovelo aponta de preferência. Devolve a mão e a direção do cotovelo. */
  mover(i: number, k: number, dt: number, g: V, novo: boolean, preso: boolean, ritmo: number, S: V, T: Tronco, P: V): [V, V] {
    const a = this.a, o = (i * 2 + k) * N, sd = k ? 1 : -1; let p: V; this.capsulas(T);
    // o alvo que o braço não alcança vira o ponto mais perto que ele alcança
    { const x = g[0] - S[0], y = g[1] - S[1], z = g[2] - S[2], d = mod(x, y, z); if (d > 0.566) { const q = 0.566 / d; g = [S[0] + x * q, S[1] + y * q, S[2] + z * q]; } }
    if (!a[o + 20]) { a.fill(0, o, o + N); a[o + 20] = a[o + 18] = a[o + 19] = 1; for (let e = 0; e < 3; e++) { a[o + e] = a[o + 12 + e] = g[e]; a[o + 15 + e] = P[e]; } }
    const pulo = preso ? 0 : mod(g[0] - a[o + 12] - a[o + 22] * dt, g[1] - a[o + 13] - a[o + 23] * dt, g[2] - a[o + 14] - a[o + 24] * dt), falta = mod(g[0] - a[o], g[1] - a[o + 1], g[2] - a[o + 2]);
    if (dt > 0 && ((novo && falta > 0.04) || pulo > 0.035)) { for (let e = 0; e < 3; e++) { a[o + 6 + e] = a[o + e]; a[o + 9 + e] = lim(a[o + 3 + e], e === 2 ? -0.25 : -1.5, 1.5); } /* sem embalo para trás: o braço não passa por trás do ombro */ a[o + 18] = 0; a[o + 19] = lim(0.42 + falta * 0.95, 0.45, 1.3) * ritmo; a[o + 21] = macio(0.1, 0.5, Math.abs(g[1] - a[o + 1])); }
    if (dt > 0) for (let e = 0; e < 3; e++) a[o + 22 + e] = lim((g[e] - a[o + 12 + e]) / dt, -2, 2);
    a[o + 12] = g[0]; a[o + 13] = g[1]; a[o + 14] = g[2]; const D = a[o + 19], t = (a[o + 18] = Math.min(D, a[o + 18] + dt)), u = t / D;
    if (u >= 1) { p = [g[0], g[1], g[2]]; this.chegou = 1; }
    else {
      const e = u * u * u * (10 - 15 * u + 6 * u * u), f = (1 - u) ** 3 * t, arco = 16 * u * u * (1 - u) * (1 - u) * a[o + 21]; p = [0, 0, 0]; this.chegou = e;
      for (let q = 0; q < 3; q++) { const b = a[o + 6 + q] + a[o + 9 + q] * f; p[q] = b + (g[q] - b) * e; } p[0] += sd * 0.11 * arco; p[2] += 0.17 * arco; // por fora e pela frente, nunca através do peito
      const de: V = [a[o + 6], a[o + 7], a[o + 8]]; for (let q = 0; q < 3; q++) { // sai e chega com a folga que o gesto pede; no meio, não encosta
        const f0 = lim(this.folga(q, de[0], de[1], de[2]), 0, MAO), f1 = Math.min(MAO, this.folga(q, g[0], g[1], g[2])), min = Math.min(f0 + (MAO - f0) * macio(0, 0.35, u), f1 + (MAO - f1) * macio(1, 0.7, u)), d = this.folga(q, p[0], p[1], p[2], true); if (d < min) for (let c = 0; c < 3; c++) p[c] += this.n[c] * (min - d);
      }
    }
    if (dt > 0) for (let e = 0; e < 3; e++) { a[o + 3 + e] += ((p[e] - a[o + e]) / dt - a[o + 3 + e]) * Math.min(1, dt * 20); a[o + e] = p[e]; }
    return [p, this.cotovelo(o, dt, sd, S, p, T, P)];
  }

  private cotovelo(o: number, dt: number, sd: number, S: V, H: V, T: Tronco, P: V): V {
    const a = this.a, v: V = [H[0] - S[0], H[1] - S[1], H[2] - S[2]], D = mod(v[0], v[1], v[2]) || 1e-5, d = lim(D, 0.03, 0.566), x = (0.0057 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, 0.0841 - x * x)); v[0] /= D; v[1] /= D; v[2] /= D;
    const plano = (q: V): V => { const c = q[0] * v[0] + q[1] * v[1] + q[2] * v[2], r: V = [q[0] - v[0] * c, q[1] - v[1] * c, q[2] - v[2] * c], l = mod(r[0], r[1], r[2]); return l > 1e-3 ? [r[0] / l, r[1] / l, r[2] / l] : [0, 0, 0]; };
    const A = plano(P), B: V = [v[1] * A[2] - v[2] * A[1], v[2] * A[0] - v[0] * A[2], v[0] * A[1] - v[1] * A[0]], was = plano([a[o + 15], a[o + 16], a[o + 17]]), w0 = Math.atan2(was[0] * B[0] + was[1] * B[1] + was[2] * B[2], was[0] * A[0] + was[1] * A[1] + was[2] * A[2]);
    const m = OMBRO.mid, C: V = [0, 0, 0]; for (let e = 0; e < 3; e++) C[e] = T.X[e] * m[0] * sd + T.Y[e] * m[1] + T.Z[e] * m[2];
    const E: V = [0, 0, 0], custo = (w: number, teto: number) => { // só soma: passou do melhor, para
      const c = Math.cos(w), s = Math.sin(w); let z = w * w * 0.8; const dw = Math.atan2(Math.sin(w - w0), Math.cos(w - w0)); z += dw * dw * 0.12;
      for (let e = 0; e < 3; e++) E[e] = v[e] * x + (A[e] * c + B[e] * s) * h; const th = Math.acos(lim((E[0] * C[0] + E[1] * C[1] + E[2] * C[2]) / 0.29, -1, 1)), f = (th - OMBRO.max + OMBRO.soft) / OMBRO.soft; if (f > 0) z += f * f * 3;
      const ex = S[0] + E[0], ey = S[1] + E[1], ez = S[2] + E[2]; for (let k = 0; k < 3 && z < teto; k++) for (let j = 0; j < 4; j++) { const b = j === 2 ? 0.35 : 0.7, g = ((j === 0 ? this.folga(k, S[0] + E[0] * 0.65, S[1] + E[1] * 0.65, S[2] + E[2] * 0.65) : j === 1 ? this.folga(k, ex, ey, ez) : this.folga(k, ex + (H[0] - ex) * b, ey + (H[1] - ey) * b, ez + (H[2] - ez) * b)) - BR) / 0.03; if (g < 0) z += Math.min(9, g * g) * 1.5; }
      return z;
    };
    let best = 0, cb = 1e9; const passo = (2 * Math.PI) / LADOS; for (let j = 0; j < LADOS; j++) { const w = (j - LADOS / 2) * passo, z = custo(w, cb); if (z < cb) { cb = z; best = w; } }
    { const l = custo(best - passo, 1e9), r = custo(best + passo, 1e9), k = l - 2 * cb + r; if (k > 1e-6) best += lim((0.5 * (l - r)) / k, -0.5, 0.5) * passo; }
    const dif = Math.atan2(Math.sin(best - w0), Math.cos(best - w0)), w = dt > 0 ? w0 + lim(dif * (1 - Math.exp(-dt * 9)), -3.2 * dt, 3.2 * dt) : w0, c = Math.cos(w), s = Math.sin(w), r: V = [A[0] * c + B[0] * s, A[1] * c + B[1] * s, A[2] * c + B[2] * s];
    a[o + 15] = r[0]; a[o + 16] = r[1]; a[o + 17] = r[2]; return r;
  }
}
