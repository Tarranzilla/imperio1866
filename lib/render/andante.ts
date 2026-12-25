// Ferido que volta de pé, sozinho ou apoiado noutro: a conta das poses. Sem three e sem simulação. Metros do mundo; 18 juntas na ordem de `ragdoll.ts`.
// Cada pé tem lugar no mundo e só sai dele no balanço; mão, cotovelo, joelho e arma guardam onde estavam e andam a velocidade de gente. Por isso uma forma passa
// a outra sem salto, com o mesmo `Corpo`. Rumo f: a frente é (sen f, cos f); o lado +x do homem, a esquerda dele, é (cos f, -sen f). Lado 0: -x; lado 1: +x.
import { J } from "./ragdoll.ts";

export type Altura = (x: number, z: number) => number;
/** Módulo de um vetor: `Math.hypot` custa oito vezes mais. */
const hyp = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
type V = Float64Array; const { sin, cos, sqrt, min, max, abs, exp, atan2, } = Math, nv = () => new Float64Array(3);
const TH = 0.45, SH = 0.46, UA = 0.29, FA = 0.28, PE = 0.055, CANO = 1.3;
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), sua = (u: number) => { u = cl(u, 0, 1); return u * u * (3 - 2 * u); }; export const rampa = (u: number, a: number, b: number) => sua((u - a) / (b - a));
const def = (o: V, x: number, y: number, z: number) => { o[0] = x; o[1] = y; o[2] = z; return o; }, soma = (o: V, a: V, b: V, k: number) => { const x = a[0] + b[0] * k, y = a[1] + b[1] * k, z = a[2] + b[2] * k; o[0] = x; o[1] = y; o[2] = z; return o; };
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: V) => sqrt(dot(a, a)), uni = (a: V) => { const l = len(a) || 1e-6; a[0] /= l; a[1] /= l; a[2] /= l; return a; }, cruz = (o: V, a: V, b: V) => def(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
const ler = (p: Float32Array, j: number, o: V) => def(o, p[j * 3], p[j * 3 + 1], p[j * 3 + 2]), por = (p: Float32Array, j: number, v: V) => { p[j * 3] = v[0]; p[j * 3 + 1] = v[1]; p[j * 3 + 2] = v[2]; };

/** Os pés. `u`: fase do ciclo, 0 a 1; `x`: onde está cada um; `de`: de onde saiu; `ar`: no balanço; `sob`: quanto já fez dele. */
export interface Passada { u: number; x: V; de: V; ar: [boolean, boolean]; sob: [number, number]; ok: boolean; /** Lugar de antes e velocidade medida. */ px: number; pz: number; vx: number; vz: number; anda: boolean; /** Está só ajeitando os pés, parado. */ ajeita: boolean }
/** Eixos do tronco (`rt` para +x, `up`, `fr` para a frente do peito) e do chão (`R`, `F`), e a bacia `q`. */
export interface Base { q: V; up: V; rt: V; fr: V; F: V; R: V; k: number }
/** Memória de um homem entre dois quadros. */
export interface Corpo {
  y: number; inc: number; tomba: number; baixo: number; torce: number; /** Peso do corpo na perna ruim. */ pisa: number; P: Passada; b: Base;
  /** Mãos no referencial do tronco, velocidade delas, se já pegaram o alvo e se existem. */ h: V; hv: V; pr: [boolean, boolean]; hok: [boolean, boolean];
  /** Para onde dobram cotovelos e joelhos, no mundo. */ ed: V; eok: [boolean, boolean]; jd: V; jok: [boolean, boolean];
  /** Coronha da muleta: onde está, de onde saiu. */ c: V; cd: V; cok: boolean; car: boolean;
  /** Arma no referencial do tronco: coronha e direção; `ex`: para onde fica o lado de cima dela, no mundo. */ a: V; ad: V; aok: boolean; apr: boolean; /** Há quantos segundos ela está a caminho. */ via: number; ex: V;
  /** Cabeça: caída à frente e de lado. */ cf: number; cl: number;
}
/** `mau`: perna ferida, ou -1. Os opcionais são a variação de cada um. */
export interface Anda { x: number; z: number; f: number; v: number; k: number; mau: -1 | 0 | 1; /** Mão que vai à ferida. */ m?: 0 | 1; /** Inclinação própria, em radianos. */ di?: number; /** Medida do passo, da comum. */ pas?: number; /** Força do manco. */ manco?: number; /** Mão da ferida mais alta ou mais baixa, em medidas do corpo. */ alt?: number; /** Cabeça caída, em radianos. */ cab?: number; /** Tronco torcido, para olhar para trás. */ torce?: number; /** Quanto mais se abaixa. */ baixo?: number; /** Peso da mão que procura o chão ou a borda, na travessia. */ borda?: number; /** Tem fuzil. */ arma?: boolean }

export const novaPassada = (): Passada => ({ u: 0, x: new Float64Array(6), de: new Float64Array(6), ar: [false, false], sob: [0, 0], ok: false, px: 0, pz: 0, vx: 0, vz: 0, anda: false, ajeita: false });
const novaBase = (): Base => ({ q: nv(), up: nv(), rt: nv(), fr: nv(), F: nv(), R: nv(), k: 1 });
export const novoCorpo = (): Corpo => ({ y: NaN, inc: 0, tomba: 0, baixo: NaN, torce: 0, pisa: 0, P: novaPassada(), b: novaBase(), h: new Float64Array(6), hv: new Float64Array(2), pr: [false, false], hok: [false, false], ed: new Float64Array(6), eok: [false, false], jd: new Float64Array(6), jok: [false, false], c: nv(), cd: nv(), cok: false, car: false, a: nv(), ad: nv(), aok: false, apr: false, via: 0, ex: nv(), cf: 0.2, cl: 0 });
/** Esquece tudo, sem alocar. */
export function zera(E: Corpo) { E.y = E.baixo = NaN; E.inc = E.tomba = E.torce = E.pisa = 0; E.P.ok = E.P.anda = E.P.ajeita = false; E.P.ar[0] = E.P.ar[1] = false; E.P.u = 0; for (const L of [E.pr, E.hok, E.eok, E.jok]) L[0] = L[1] = false; E.hv.fill(0); E.cok = E.car = E.aok = E.apr = false; E.via = 0; E.ex.fill(0); E.cf = 0.2; E.cl = 0; }

// ---------- passada ----------
/** Começo e duração do apoio de cada perna, em partes do ciclo: a ruim pisa pouco. As duas pernas começam na mesma hora com qualquer lado ferido, para os dois do par andarem juntos. */
const INI = (mau: number, e: number) => (mau < 0 ? e * 0.5 : mau === 1 ? e * 0.53 : e ? 0.5 : 0.03), DUR = (mau: number, e: number, w: number) => 0.62 + (mau < 0 ? 0 : e === mau ? -0.1 * w : 0.08 * w);
export const ciclo = (v: number) => (v > 0.05 ? cl(1.5 - 0.42 * v, 0.8, 1.5) : 1.3);
/** `T`: duração do ciclo; `juntos`: fase a acompanhar, ou -1; `av`: quanto os pés ficam à frente da bacia, para o peso do tronco curvado cair entre eles. */
export function passada(P: Passada, x: number, z: number, f: number, v: number, dt: number, mau: number, manco: number, H: Altura, k: number, larg: number, T: number, juntos = -1, av = 0) {
  const fx = sin(f), fz = cos(f), X = P.x; if (!P.ok) { P.ok = true; P.px = x; P.pz = z; P.vx = fx * v; P.vz = fz * v; for (let e = 0; e < 2; e++) { const s = (e ? 1 : -1) * larg * k; X[e * 3] = x + fz * s + fx * av; X[e * 3 + 2] = z - fx * s + fz * av; X[e * 3 + 1] = H(X[e * 3], X[e * 3 + 2]); } }
  if (dt <= 0) return; { const w = 1 - exp(-dt * 12); let vx = (x - P.px) / dt, vz = (z - P.pz) / dt; const l = hyp(vx, vz); if (l > 3.2) { vx *= 3.2 / l; vz *= 3.2 / l; } P.vx += (vx - P.vx) * w; P.vz += (vz - P.vz) * w; P.px = x; P.pz = z; }
  const V = hyp(P.vx, P.vz), foi = P.anda; P.anda = V > (foi ? 0.07 : 0.14); if (P.anda) { P.u = (P.u + dt / T) % 1; if (juntos >= 0) { let d = juntos - P.u; d -= Math.round(d); P.u = (P.u + cl(d, -0.3 * dt, 0.3 * dt) + 1) % 1; } }
  for (let e = 0; e < 2; e++) {
    const o = e * 3, d = DUR(mau, e, manco), lado = (e ? 1 : -1) * larg * k, lx = x + fz * lado + fx * av, lz = z - fx * lado + fz * av;
    if (!P.ar[e]) {
      const r = (((P.u - INI(mau, e)) % 1) + 1) % 1, dx = X[o] - lx, dz = X[o + 2] - lz, longe = hyp(dx, dz); if (P.ar[1 - e]) continue;
      const tras = V > 0.05 ? -(dx * P.vx + dz * P.vz) / V : 0; if (P.anda ? (r >= d && tras > -0.05) || tras > 0.5 * k || longe > 0.62 * k : longe > 0.1 * k && longe >= hyp(X[3 - o] - (x - fz * lado + fx * av), X[5 - o] - (z + fx * lado + fz * av))) { P.ar[e] = true; P.ajeita = !P.anda; P.sob[e] = 0; for (let n = 0; n < 3; n++) P.de[o + n] = X[o + n]; } else continue;
    }
    if (P.anda) P.ajeita = false; const ts = P.ajeita ? 0.36 : (1 - d) * T, w = (P.sob[e] = min(1, P.sob[e] + dt / ts)), fal = P.ajeita ? 0 : (1 - w) * ts + d * T * 0.5, tx = lx + P.vx * fal, tz = lz + P.vz * fal, ty = H(tx, tz), D = P.de, dy = ty - D[o + 1], m = cl((abs(dy) - 0.32) / 0.3, 0, 1);
    const ma = 0.8 * sua(w) + 0.2 * w, sobe = dy > 0, q = ma * (1 - m) + (sobe ? sua((w - 0.15) / 0.85) : sua(w * 1.35)) * m, qy = ma * (1 - m) + (sobe ? sua(w * 1.5) : sua((w - 0.3) / 0.7)) * m, a0 = X[o], a1 = X[o + 1], a2 = X[o + 2]; let nx = D[o] + (tx - D[o]) * q, nz = D[o + 2] + (tz - D[o + 2]) * q; const h0 = H(nx, nz);
    const alto = min(0.3, max(0.05, h0 - min(D[o + 1], ty) + 0.03)) * (e === mau ? 1.15 - 0.35 * manco : 1.15) * (P.ajeita ? 0.7 : 1) * (1 - 0.75 * m) /* no barranco o pé já sobe primeiro */; let ny = max(D[o + 1] + dy * qy + 4 * w * (1 - w) * alto, h0); const l = hyp(nx - a0, ny - a1, nz - a2), M = (4.5 + 1.6 * V) * dt;
    if (l > M) { nx = a0 + ((nx - a0) * M) / l; ny = a1 + ((ny - a1) * M) / l; nz = a2 + ((nz - a2) * M) / l; ny = max(ny, H(nx, nz)); } else if (w >= 1) { ny = ty; P.ar[e] = false; P.sob[e] = 0; } X[o] = nx; X[o + 1] = ny; X[o + 2] = nz;
  }
}

// ---------- ossos ----------
const U = nv(), Q = nv(), T1 = nv(), T2 = nv(), M = nv(), T = nv(), A = nv(), B = nv(), C = nv(), D = nv(), G = nv(), K = nv(), O = nv(), S = nv(), Y = nv(), Z = nv();
/** Leva a direção guardada em `m[i..]` à direção `Q`, em volta do eixo `U`, no máximo `W` radianos; `m` fica perpendicular a `U`. */
function gira(m: V, i: number, W: number, ok: boolean) {
  let x = m[i], y = m[i + 1], z = m[i + 2]; const d = x * U[0] + y * U[1] + z * U[2]; x -= U[0] * d; y -= U[1] * d; z -= U[2] * d; const l = sqrt(x * x + y * y + z * z); if (!ok || l < 1e-3) { m[i] = Q[0]; m[i + 1] = Q[1]; m[i + 2] = Q[2]; return; } x /= l; y /= l; z /= l;
  const cx = y * Q[2] - z * Q[1], cy = z * Q[0] - x * Q[2], cz = x * Q[1] - y * Q[0], a = cl(atan2(cx * U[0] + cy * U[1] + cz * U[2], x * Q[0] + y * Q[1] + z * Q[2]), -W, W), c = cos(a), s = sin(a);
  m[i] = x * c + (U[1] * z - U[2] * y) * s; m[i + 1] = y * c + (U[2] * x - U[0] * z) * s; m[i + 2] = z * c + (U[0] * y - U[1] * x) * s;
}
/** `Q` perpendicular a `U`, com medida 1. */
const plana = () => { soma(Q, Q, U, -dot(Q, U)); if (len(Q) < 1e-3) { def(Q, 0.3, 0.2, 1); soma(Q, Q, U, -dot(Q, U)); } uni(Q); };
/** Dois ossos `a` e `b` de `A` até `B`; `tr`: quanto do primeiro fica no eixo. Devolve quanto faltou. */
let tr = 0, hr = 0, vai = 0; const estica = (a: number, b: number) => { soma(U, B, A, -1); const L = len(U), m = (a + b) * 0.998; if (L > 1e-4) uni(U); else def(U, 0, -1, 0); vai = cl(L, abs(a - b) + 0.03, m); tr = (a * a - b * b + vai * vai) / (2 * vai); hr = sqrt(max(0, a * a - tr * tr)); return max(0, L - m); };

/** Bacia, tronco, cabeça e pernas. `inc`: tronco à frente; `baixo`: quadril mais baixo; `tomba`: para +x. */
function corpo(E: Corpo, p: Float32Array, a: Anda, inc: number, baixo: number, tomba: number, larg: number, H: Altura, dt: number, T0 = 0, juntos = -1): Base {
  const { x, z, f, k, mau } = a, b = E.b, mn = a.manco ?? 1, novo = !(E.y === E.y), P = E.P; b.k = k; def(b.R, cos(f), 0, -sin(f)); def(b.F, sin(f), 0, cos(f)); passada(P, x, z, f, a.v, dt, mau, mn, H, k, larg, T0 || ciclo(hyp(P.vx, P.vz)) * (a.pas ?? 1), juntos, 0.17 * sin(cl(E.inc, 0, 1)) * k);
  const { R, F } = b, L = (TH + SH) * k * 0.992; let y = 1e9; for (let e = 0; e < 2; e++) { const s = (e ? 1 : -1) * 0.095 * k, d = hyp(P.x[e * 3] - x - R[0] * s, P.x[e * 3 + 2] - z - R[2] * s); y = min(y, P.x[e * 3 + 1] + (PE + 0.02) * k + sqrt(max(0.04, L * L - d * d))); }
  const pisa = (E.pisa += ((mau >= 0 && !P.ar[mau as 0 | 1] && P.ar[mau ? 0 : 1] ? mn : 0) - E.pisa) * (1 - exp(-dt * 8))), w = novo ? 1 : 1 - exp(-dt * 7); baixo += a.baixo ?? 0; E.baixo = novo ? baixo : E.baixo + cl((baixo - E.baixo) * (1 - exp(-dt * 6)), -0.6 * dt, 0.6 * dt); const quer = H(x, z) + (0.9 - E.baixo - pisa * 0.045 - 0.012 * min(1, hyp(P.vx, P.vz)) * cos(4 * Math.PI * (P.u - 0.06))) * k; if (novo) E.y = min(y, quer); else { E.y += cl((quer - E.y) * (1 - exp(-dt * 12)), -2.4 * dt, 1.8 * dt); if (E.y > y) E.y = max(y, E.y - 2.4 * dt); } // se a perna não alcança, o pé sai do chão antes da hora
  E.inc += cl((inc + (a.di ?? 0) + pisa * 0.05 - E.inc) * w, novo ? -9 : -1.6 * dt, novo ? 9 : 1.6 * dt); E.tomba += cl((tomba + pisa * (mau ? 0.06 : -0.06) - E.tomba) * w, novo ? -9 : -dt, novo ? 9 : dt); E.torce += ((a.torce ?? 0) - E.torce) * (novo ? 1 : 1 - exp(-dt * 3));
  const { q, up, rt, fr } = b, si = sin(E.inc) * cos(E.tomba), st = sin(E.tomba); def(q, x, E.y, z); uni(def(up, F[0] * si + R[0] * st, cos(E.inc) * cos(E.tomba), F[2] * si + R[2] * st)); uni(soma(rt, R, up, -dot(R, up))); cruz(fr, rt, up); if (E.torce) { const c = cos(E.torce), s = sin(E.torce); for (let e = 0; e < 3; e++) { const r = rt[e], g = fr[e]; rt[e] = r * c - g * s; fr[e] = g * c + r * s; } }
  tronco(E, p); for (let e = 0; e < 2; e++) {
    const s = e ? 1 : -1; def(A, q[0], q[1] - 0.02 * k, q[2]); soma(A, A, R, 0.095 * s * k); por(p, J.hL + e, A); def(B, P.x[e * 3], P.x[e * 3 + 1] + PE * k, P.x[e * 3 + 2]); estica(TH * k, SH * k); def(Q, F[0] + R[0] * s * 0.12, 0.6, F[2] + R[2] * s * 0.12); plana(); { const mx = A[0] + U[0] * tr + Q[0] * hr, mz = A[2] + U[2] * tr + Q[2] * hr, c = cl((H(mx, mz) + 0.1 * k - A[1] - U[1] * tr - Q[1] * hr) / 0.12, 0, 1); if (c > 0) { soma(Q, Q, R, 0.9 * s * c); Q[1] += 2.5 * c; Q[0] -= F[0] * c; Q[2] -= F[2] * c; plana(); } } gira(E.jd, e * 3, 7 * dt, E.jok[e]); E.jok[e] = true;
    soma(M, A, U, tr); for (let n = 0; n < 3; n++) M[n] += E.jd[e * 3 + n] * hr; soma(T, A, U, vai); por(p, J.knL + e, M); por(p, J.ftL + e, T);
  } return b;
}
/** Nuca, ombros e cabeça, dos eixos de `E.b`. */
function tronco(E: Corpo, p: Float32Array) {
  const { q, up, rt, F, R, k } = E.b; por(p, J.hip, q); soma(A, q, up, 0.56 * k); por(p, J.neck, A); for (let e = 0; e < 2; e++) { soma(B, q, up, 0.47 * k); soma(B, B, rt, (e ? 0.205 : -0.205) * k); por(p, J.shL + e, B); }
  def(C, up[0] * (1 - 0.45 * abs(up[1])), up[1] + 0.55, up[2] * (1 - 0.45 * abs(up[1]))); uni(C); soma(C, C, F, E.cf); soma(C, C, R, E.cl); uni(C); soma(B, A, C, 0.17 * k); por(p, J.head, B); soma(B, A, C, 0.24 * k); por(p, J.hat, B);
}
const cabeca = (E: Corpo, cf: number, lado: number, dt: number) => { const w = 1 - exp(-dt * 3); E.cf += (cf - E.cf) * w; E.cl += (lado - E.cl) * w; };
/** Ponto do referencial do tronco, em medidas do corpo, no mundo. */
const pt = (o: V, b: Base, x: number, y: number, z: number) => { const { q, up, rt, fr, k } = b; for (let e = 0; e < 3; e++) o[e] = q[e] + (rt[e] * x + up[e] * y + fr[e] * z) * k; return o; };
/** Quanto o ponto `v`, de raio `r`, entra no tronco, nos ombros ou na cabeça de `b`; `r` já em metros. */
function dentro(b: Base, v: V, r: number) {
  const k = b.k, dx = v[0] - b.q[0], dy = v[1] - b.q[1], dz = v[2] - b.q[2], x = abs(dx * b.rt[0] + dy * b.rt[1] + dz * b.rt[2]) / k, y = (dx * b.up[0] + dy * b.up[1] + dz * b.up[2]) / k, z = (dx * b.fr[0] + dy * b.fr[1] + dz * b.fr[2]) / k;
  return max(0.12 - hyp(max(0, x - 0.075), y - cl(y, -0.02, 0.36), z), 0.075 - hyp(max(0, x - 0.19), y - 0.47, z), 0.1 - hyp(x, y - cl(y, 0.62, 0.74), z)) * k + r;
}
/** Empurra `v` para fora do tronco de `b`, na horizontal dele: a mão que muda de lado dá a volta no corpo. */
function fora(b: Base, v: V, r: number) {
  const { q, rt, up, fr, k } = b; soma(Z, v, q, -1); const x = dot(Z, rt), y = dot(Z, up) / k, z = dot(Z, fr); if (y < -0.12 || y > 0.55) return; const c = cl(x, -0.075 * k, 0.075 * k), d = hyp(x - c, z), m = 0.12 * k + r; if (d >= m) return; const g = m - d, nx = d > 1e-4 ? (x - c) / d : 0, nz = d > 1e-4 ? z / d : -1; soma(v, v, rt, nx * g); soma(v, v, fr, nz * g);
}
/** Cotovelos que se tentam em volta do pedido, em radianos. */ const GIROS = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.35, -1.35];
/** Braço `e` com a mão em `alvo` e o cotovelo para `polo`, desviado do tronco dele e do de `ou`. A mão corre no máximo `teto` m/s em relação ao corpo, e parte e chega devagar. `giros`: quantos cotovelos pode tentar. Devolve quanto falta. */
function braco(E: Corpo, p: Float32Array, e: number, alvo: V, polo: V, dt: number, teto: number, ou: Base | null = null, giros = GIROS.length): number {
  const { b, h, hv } = E, k = b.k, o = e * 3; soma(Z, alvo, b.q, -1); const x = dot(Z, b.rt), y = dot(Z, b.up), z = dot(Z, b.fr);
  if (!E.hok[e]) { h[o] = x; h[o + 1] = y; h[o + 2] = z; E.hok[e] = E.pr[e] = true; } else if (dt > 0) { const dx = x - h[o], dy = y - h[o + 1], dz = z - h[o + 2], l = hyp(dx, dy, dz); if (E.pr[e] && l <= teto * dt) { h[o] = x; h[o + 1] = y; h[o + 2] = z; hv[e] = teto; } else { E.pr[e] = false; const s = (hv[e] = min(teto, sqrt(18 * l) + 0.3, hv[e] + 9 * dt)); if (l <= s * dt) { h[o] = x; h[o + 1] = y; h[o + 2] = z; E.pr[e] = true; hv[e] = teto; } else for (let n = 0; n < 3; n++) h[o + n] += ((n === 0 ? dx : n === 1 ? dy : dz) * s * dt) / l; } }
  for (let n = 0; n < 3; n++) B[n] = b.q[n] + b.rt[n] * h[o] + b.up[n] * h[o + 1] + b.fr[n] * h[o + 2]; if (!E.pr[e]) { fora(b, B, 0.045 * k); if (ou) fora(ou, B, 0.045 * k); }
  ler(p, J.shL + e, A); estica(UA * k, FA * k); soma(T, A, U, vai); soma(Q, polo, A, -1); plana(); def(S, Q[0], Q[1], Q[2]); cruz(K, U, S); let mg = 0, mc = 1e9; const era = E.eok[e] ? E.ed[o] * S[0] + E.ed[o + 1] * S[1] + E.ed[o + 2] * S[2] : 1, erz = E.eok[e] ? E.ed[o] * K[0] + E.ed[o + 1] * K[1] + E.ed[o + 2] * K[2] : 0;
  for (let n = 0; n < giros; n++) { const g = GIROS[n], c = cos(g), s = sin(g); for (let r = 0; r < 3; r++) M[r] = A[r] + U[r] * tr + (S[r] * c + K[r] * s) * hr; let cu = g * g * 0.25 + (1 - (c * era + s * erz)) * 0.12; const re = 0.05 * k; for (let q = 0; q < 3; q++) { const w = q * 0.42; def(Y, M[0] + (T[0] - M[0]) * w, M[1] + (T[1] - M[1]) * w, M[2] + (T[2] - M[2]) * w); const d = max(0, dentro(b, Y, re)); cu += d * d * 900; if (ou) { const d2 = max(0, dentro(ou, Y, re) - 0.01); cu += d2 * d2 * 900; } } def(Y, (A[0] + M[0] * 2) / 3, (A[1] + M[1] * 2) / 3, (A[2] + M[2] * 2) / 3); if (ou) { const d = max(0, dentro(ou, Y, re) - 0.01); cu += d * d * 900; } if (cu < mc) { mc = cu; mg = g; } if (!n && cu < 0.02) break; }
  { const c = cos(mg), s = sin(mg); for (let r = 0; r < 3; r++) Q[r] = S[r] * c + K[r] * s; } gira(E.ed, o, 6 * dt, E.eok[e]); E.eok[e] = true; soma(M, A, U, tr); for (let n = 0; n < 3; n++) M[n] += E.ed[o + n] * hr; por(p, J.elL + e, M); por(p, J.haL + e, T); return hyp(T[0] - alvo[0], T[1] - alvo[1], T[2] - alvo[2]);
}
/** A arma: coronha em `A`, direção `B` (unitária), lado de cima `C`. Vai até lá por fora do tronco, a velocidade de gente; já na mão, segue-a à risca. */
function arma(E: Corpo, p: Float32Array, dt: number, teto = 2.6) {
  const { b, a, ad } = E, k = b.k; soma(Z, A, b.q, -1); def(D, dot(Z, b.rt), dot(Z, b.up), dot(Z, b.fr)); def(G, dot(B, b.rt), dot(B, b.up), dot(B, b.fr)); if (!E.aok) { a.set(D); ad.set(G); E.aok = E.apr = true; }
  else if (dt > 0) {
    soma(Z, D, a, -1); const l = len(Z), an = atan2(len(cruz(O, ad, G)), dot(ad, G)), m = teto * dt, W = 4 * dt; if (E.apr && l <= 7 * dt && an <= 7 * dt) { a.set(D); ad.set(G); } else { E.apr = l <= m && an <= W; if (l > m) soma(a, a, Z, m / l); else a.set(D); if (an > W) { if (len(O) < 1e-4) def(O, 1, 0, 0); uni(O); cruz(Z, O, ad); for (let n = 0; n < 3; n++) ad[n] = ad[n] * cos(W) + Z[n] * sin(W); uni(ad); } else ad.set(G); }
    if (E.apr) E.via = 0; else { E.via += dt; const R = 0.15 * k * (1 - rampa(E.via, 0.7, 1.3)), S1 = D[0] + G[0] * 0.65 * k < 0 ? -1 : 1; let w = 0, t = 0; for (let n = 0; n <= 8; n++) { const u = (n / 8) * CANO * k, y = a[1] + ad[1] * u; if (y < -0.05 * k || y > 0.75 * k) continue; const x = a[0] + ad[0] * u, z = a[2] + ad[2] * u, d = R - hyp(x - cl(x, -0.075 * k, 0.075 * k), z); if (d > w) { w = d; t = x; } } if (w) { if (t * S1 > 0) a[0] += S1 * w; else { a[2] -= w; a[0] += S1 * w * 0.4; } } } // muda de lado por trás das costas, não pelo meio delas; se demora, vai direto
  }
  for (let n = 0; n < 3; n++) { A[n] = b.q[n] + b.rt[n] * a[0] + b.up[n] * a[1] + b.fr[n] * a[2]; U[n] = b.rt[n] * ad[0] + b.up[n] * ad[1] + b.fr[n] * ad[2]; } por(p, J.butt, A); soma(B, A, U, CANO * k); por(p, J.muz, B); Q.set(C); plana(); gira(E.ex, 0, 5 * dt, len(E.ex) > 0.1);
}
/** Fuzil às costas, no ombro `e`, boca para cima. */
const bandoleira = (E: Corpo, p: Float32Array, e: number, dt: number) => { const s = e ? 1 : -1, b = E.b; pt(A, b, 0.24 * s, 0.03, -0.14); pt(B, b, 0.2 * s, 0.85, -0.14); soma(B, B, A, -1); uni(B); soma(C, C.fill(0), b.fr, -1); arma(E, p, dt); };
/** Continua do corpo desenhado em `p`: tronco, mãos, pés, dobras e arma. */
export function assume(E: Corpo, p: Float32Array, f: number, k: number, H: Altura) {
  zera(E); const b = E.b; b.k = k; def(b.F, sin(f), 0, cos(f)); def(b.R, cos(f), 0, -sin(f)); ler(p, J.hip, b.q); ler(p, J.neck, b.up); soma(b.up, b.up, b.q, -1); uni(b.up); E.y = b.q[1]; E.inc = atan2(dot(b.up, b.F), b.up[1]); E.tomba = Math.asin(cl(dot(b.up, b.R), -1, 1)); uni(soma(b.rt, b.R, b.up, -dot(b.R, b.up))); cruz(b.fr, b.rt, b.up); E.baixo = cl(0.9 - (E.y - H(b.q[0], b.q[2])) / k, 0, 0.6);
  ler(p, J.neck, A); ler(p, J.head, B); soma(C, B, A, -1); uni(C); E.cf = cl(dot(C, b.F) - dot(b.up, b.F) * 0.6, 0, 0.8); E.cl = cl(dot(C, b.R), -0.5, 0.5);
  for (let e = 0; e < 2; e++) {
    ler(p, J.haL + e, A); soma(Z, A, b.q, -1); E.h[e * 3] = dot(Z, b.rt); E.h[e * 3 + 1] = dot(Z, b.up); E.h[e * 3 + 2] = dot(Z, b.fr); E.hok[e] = true; const dobra = (a: number, m: number, t: number, o: V) => { ler(p, a, A); ler(p, t, B); ler(p, m, M); soma(U, B, A, -1); uni(U); soma(Q, M, A, -1); soma(Q, Q, U, -dot(Q, U)); if (len(Q) < 0.01) return false; uni(Q); for (let n = 0; n < 3; n++) o[e * 3 + n] = Q[n]; return true; };
    E.eok[e] = dobra(J.shL + e, J.elL + e, J.haL + e, E.ed); E.jok[e] = dobra(J.hL + e, J.knL + e, J.ftL + e, E.jd); const o = e * 3, X = E.P.x; ler(p, J.ftL + e, A); X[o] = A[0]; X[o + 2] = A[2]; const g = H(A[0], A[2]); X[o + 1] = max(g, A[1] - PE * k); if (X[o + 1] > g + 0.02) { E.P.ar[e] = !E.P.ar[0]; if (E.P.ar[e]) { E.P.sob[e] = 0.5; E.P.ajeita = true; for (let n = 0; n < 3; n++) E.P.de[o + n] = X[o + n]; } else X[o + 1] = g; }
  }
  E.P.ok = true; E.P.px = b.q[0]; E.P.pz = b.q[2]; E.P.vx = E.P.vz = 0; ler(p, J.butt, A); ler(p, J.muz, B); soma(B, B, A, -1); uni(B); soma(Z, A, b.q, -1); def(E.a, dot(Z, b.rt), dot(Z, b.up), dot(Z, b.fr)); def(E.ad, dot(B, b.rt), dot(B, b.up), dot(B, b.fr)); E.aok = true; def(E.ex, 0, 1, 0); if (abs(B[1]) > 0.9) E.ex.set(b.fr);
}

// ---------- as formas ----------
/** Medidas do par, em unidades do corpo; x cresce para o lado do ferido. `hg`, `hw`: quanto cada um se abaixa; `ig`, `iw`: tronco à frente; `d`, `r`: lugar do ferido, ao lado e atrás; `tg`, `tw`: tombo para dentro; `c`, `w`: cotovelo e pulso do ferido, vistos de quem ampara; `ci`: mão na cintura do ferido; `ec`: cotovelo dela; `so`: cotovelo de fora. */
export const PAR = { hg: 0.125, hw: 0.121, ig: 0.199, iw: 0.159, d: 0.467, r: 0.054, tg: 0.17, tw: 0, c: [-0.133, 0.794, -0.058], w: [-0.188, 0.472, 0.057], ci: [-0.18, 0.05, -0.1], ec: [0.594, -0.237, -0.929], so: [-0.297, -0.541, -0.396] };
/** Às costas: `y`, `z`: bacia do ferido vista de quem leva; `a`, `b`: coxas para os lados e para baixo; `ma`, `ca`: mãos e cotovelos dele; `u`, `g`: onde o antebraço apoia a coxa; `cg`: cotovelo de quem leva; `fr`: quanto o ferido se afasta do tronco. */
export const CST = { y: 0.176, z: -0.267, a: 0.615, b: -0.19, ma: [0.154, 0.449, 0.145], ca: [0.256, 0.712, 0.037], u: 0.7, g: -0.139, cg: [0.895, 0.284, -0.482], fr: -0.011 };
/** Fila: distância entre os dois, em metros por medida 1. */
export const FILA = { d: 0.7 };
const EST = { curvado: [0.62, 0.08], muleta: [0.3, 0.045], guia: [0.16, 0.035], ferido: [0.27, 0.05], carga: [0.62, 0.07] } as const, N4 = new Float64Array(4), X1 = nv(), X2 = nv(), P0 = nv(), P1 = nv(), LEVE = 1.6;
/** Mão na ferida, do lado `s`. */
const ferida = (o: V, b: Base, s: number, a: Anda) => pt(o, b, 0.1 * s, 0.17 + (a.alt ?? 0), 0.158);
/** Braço solto do lado `e`: a mão balança com o passo. */
const solto = (o: V, E: Corpo, e: number) => { const s = e ? 1 : -1, v = min(1, hyp(E.P.vx, E.P.vz)); return pt(o, E.b, 0.3 * s, 0.02, 0.1 + 0.09 * v * sin((E.P.u + (e ? 0 : 0.5)) * 2 * Math.PI)); };
/** O fuzil baixo, na mão `e`, ao longo do corpo. */
const naMao = (E: Corpo, p: Float32Array, e: number, dt: number) => { const b = E.b; ler(p, J.haL + e, A); def(B, b.F[0], -0.12, b.F[2]); uni(B); soma(A, A, B, -0.55 * b.k); def(C, 0, 1, 0); arma(E, p, dt); };
/** Mão que procura o chão ou a borda da vala, à frente; `w`: quanto. */
function borda(o: V, b: Base, s: number, w: number, H: Altura) { if (w <= 0) return; const { q, F, R, k } = b, x = q[0] + F[0] * 0.42 * k + R[0] * 0.3 * s * k, z = q[2] + F[2] * 0.42 * k + R[2] * 0.3 * s * k; def(X2, x, min(H(x, z) + 0.05, q[1] + 0.5 * k), z); pt(P1, b, 0.205 * s, 0.47, 0); soma(X2, X2, P1, -1); const l = len(X2), m = 0.52 * k; if (l > m) soma(X2, P1, X2, m / l); else soma(X2, P1, X2, 1); w = sua(w); for (let e = 0; e < 3; e++) o[e] += (X2[e] - o[e]) * w; }

/** Sozinho e curvado: uma mão na ferida, a outra leva o fuzil baixo, ao longo do corpo. Devolve quanto falta à mão. */
export function curvado(E: Corpo, p: Float32Array, a: Anda, H: Altura, dt: number): number {
  const m = a.m ?? 1, s = m ? 1 : -1, b = corpo(E, p, a, EST.curvado[0] + 0.12 * (a.borda ?? 0), EST.curvado[1], 0, 0.1, H, dt); cabeca(E, a.cab ?? 0.22, 0, dt); ferida(X1, b, s, a); borda(X1, b, s, a.borda ?? 0, H); const f1 = braco(E, p, m, X1, pt(P0, b, 0.55 * s, 0.08, -0.12), dt, LEVE);
  if (a.arma === false) solto(X1, E, 1 - m); else pt(X1, b, -0.3 * s, 0.02, 0.1); const f2 = braco(E, p, 1 - m, X1, pt(P0, b, -0.45 * s, 0.2, -0.3), dt, LEVE); naMao(E, p, 1 - m, dt); return max(f1, f2);
}
/** Fuzil de muleta, do lado da perna ruim: a coronha fincada no chão enquanto ela pisa, a mão no cano; a outra, na ferida. */
export function muleta(E: Corpo, p: Float32Array, a: Anda, H: Altura, dt: number): number {
  const c = a.mau === 0 ? 0 : 1, s = c ? 1 : -1, bo = a.borda ?? 0, b = corpo(E, p, a, EST.muleta[0] + 0.3 * bo, EST.muleta[1] + 0.05 * bo, 0, 0.1, H, dt), P = E.P, k = b.k, v = hyp(P.vx, P.vz), Tc = ciclo(v) * (a.pas ?? 1), d = DUR(c, c, a.manco ?? 1); cabeca(E, a.cab ?? 0.2, 0, dt);
  const onde = (o: V, fr: number) => { const x = b.q[0] + b.R[0] * 0.33 * s * k + b.F[0] * fr, z = b.q[2] + b.R[2] * 0.33 * s * k + b.F[2] * fr, y = H(b.q[0], b.q[2]); return def(o, x, cl(H(x, z), y - 0.3, y + 0.3), z); };
  if (!E.cok) { onde(E.c, 0.1); if (E.aok) pt(E.c, b, E.a[0] / k, E.a[1] / k, E.a[2] / k); E.cd.set(E.c); E.cok = true; E.car = E.aok; if (E.aok) E.cd.set(E.c); }
  const longe = hyp(E.c[0] - b.q[0], E.c[2] - b.q[2]) > 0.62 * k; if (P.ar[c] || E.car || longe) { if (!E.car) { E.car = true; E.cd.set(E.c); } const w = P.ar[c] && !P.ajeita ? P.sob[c] : 1; onde(X1, P.anda ? 0.12 + v * ((1 - w) * (1 - d) * Tc + d * Tc * 0.5) : 0.14); X2.set(E.c); const q = sua(w); for (let e = 0; e < 3; e++) E.c[e] = E.cd[e] + (X1[e] - E.cd[e]) * q; E.c[1] += 4 * w * (1 - w) * 0.09; soma(Z, E.c, X2, -1); const l = len(Z), m = 3.4 * dt; if (l > m) soma(E.c, X2, Z, m / l); else if (!P.ar[c]) E.car = false; } E.c[1] = cl(E.c[1], b.q[1] - 1.12 * k, b.q[1] - 0.5 * k); // na vala a coronha não alcança o fundo: vai suspensa
  if (bo > 0.02) { pt(X1, b, 0.36 * s, -0.3, -0.25); soma(X2, X1, E.c, -1); soma(X2, E.c, X2, sua(bo)); } else X2.set(E.c); pt(P0, b, 0.3 * s, 0.24, 0.17); soma(P0, P0, X2, -1); uni(P0); soma(X1, X2, P0, k); const f1 = braco(E, p, c, X1, pt(P1, b, 0.7 * s, 0.1, -0.35), dt, 3); ler(p, J.haL + c, X1); soma(B, X1, X2, -1); uni(B); soma(A, X1, B, -k); C.set(b.fr); soma(C, C.fill(0), b.fr, -1); arma(E, p, dt, 3.6);
  pt(X1, b, -0.12 * s, 0.12 + (a.alt ?? 0), 0.16); borda(X1, b, -s, bo, H); return max(f1, braco(E, p, 1 - c, X1, pt(P0, b, -0.55 * s, 0.08, -0.12), dt, LEVE));
}
/** Caminho da mão que passa por trás do pescoço de `b`, de `X1` até o pulso no lugar; `u` de 0 a 1. */
function pescoco(o: V, b: Base, l: number, w: readonly number[], u: number) { pt(P0, b, 0.2 * l, 0.78, -0.27); pt(P1, b, -0.13 * l, 0.68, -0.26); pt(X2, b, w[0] * l, w[1], w[2]); if (u < 0.45) { const q = u / 0.45; for (let e = 0; e < 3; e++) o[e] += (P0[e] - o[e]) * q; } else if (u < 0.75) { const q = (u - 0.45) / 0.3; for (let e = 0; e < 3; e++) o[e] = P0[e] + (P1[e] - P0[e]) * q; } else { const q = (u - 0.75) / 0.25; for (let e = 0; e < 3; e++) o[e] = P1[e] + (X2[e] - P1[e]) * q; } }
const P2 = nv(), F2 = nv();
/** Ciclo e fase do segundo homem: os do primeiro; enquanto corre atrás dele, os seus, para não dar passadas compridas demais. */
const atras = (g: Corpo, w: Corpo) => hyp(w.P.vx, w.P.vz) > hyp(g.P.vx, g.P.vz) + 0.3, cicloDe = (g: Corpo, w: Corpo, a: Anda, T0: number) => (atras(g, w) ? ciclo(hyp(w.P.vx, w.P.vz)) * (a.pas ?? 1) : T0), faseDe = (g: Corpo, w: Corpo) => (atras(g, w) ? -1 : g.P.u);
/** `g` ampara, `w` se apoia, `lado` 1 ou -1: em que lado de `g` ele vai. Os dois são resolvidos juntos. `dois`: o guia também está ferido. `ab`: quanto do abraço já foi feito. */
export function par(g: Corpo, pg: Float32Array, ag: Anda, w: Corpo, pw: Float32Array, aw: Anda, lado: 1 | -1, H: Altura, dt: number, dois: boolean, ab = 1): Float64Array {
  const l = lado, e = l > 0 ? 1 : 0, s = rampa(ab, 0, 0.4) /* endireitam-se antes, para o braço não cruzar a garganta */, mis = (a: number, b: number) => a + (b - a) * s, dif = H(ag.x, ag.z) - H(aw.x, aw.z), T0 = ciclo(hyp(g.P.vx, g.P.vz)) * (ag.pas ?? 1), solo = dois ? EST.curvado : EST.guia, muda = aw.mau >= 0 ? EST.ferido : EST.curvado;
  const bg = corpo(g, pg, ag, mis(solo[0], PAR.ig), mis(solo[1], cl(PAR.hg + (ag.k - aw.k) * 0.9 + dif * 0.65, 0.03, 0.36)), PAR.tg * l * s, 0.085, H, dt, T0), bw = corpo(w, pw, aw, mis(muda[0], PAR.iw), mis(muda[1], cl(PAR.hw + (aw.k - ag.k) * 0.5 - dif * 0.45, 0.03, 0.26)), -PAR.tw * l * s, 0.085, H, dt, cicloDe(g, w, aw, T0), faseDe(g, w)); cabeca(g, ag.cab ?? 0.2, -0.1 * l * s, dt); cabeca(w, (aw.cab ?? 0.3) + 0.22 * s, -0.27 * l * s, dt);
  const s1 = rampa(ab, 0.12, 0.62), s2 = rampa(ab, 0.48, 0.86), s3 = rampa(ab, 0.6, 1), fora = 1 - e, sw = l, pre = s > 0.3 ? bw : null;
  if (aw.arma === false) solto(X1, w, fora); else pt(X1, bw, -0.3 * sw, 0.02, 0.12); pescoco(X1, bg, l, PAR.w, s1); pt(P2, bg, PAR.c[0] * l, PAR.c[1], PAR.c[2]); pt(F2, bw, -0.45 * sw, 0.2, -0.3); for (let n = 0; n < 3; n++) P2[n] = F2[n] + (P2[n] - F2[n]) * rampa(s1, 0.1, 0.6); N4[0] = braco(w, pw, fora, X1, P2, dt, 2.2, s1 > 0.5 ? bg : null, s1 > 0.3 ? 3 : GIROS.length); // braço de dentro do ferido, por trás do pescoço; o pulso cai à frente do ombro de fora
  if (dois && ab < 1) pt(X1, bg, 0.3 * l, 0.02, 0.1); else solto(X1, g, e); if (s2 > 0) { pt(P0, bw, -0.24 * l, 0.22, -0.24); pt(P1, bw, PAR.ci[0] * l, PAR.ci[1], PAR.ci[2]); const q = min(1, s2 * 1.8), r = max(0, s2 * 1.8 - 0.8); for (let n = 0; n < 3; n++) { X1[n] += (P0[n] - X1[n]) * q; X1[n] += (P1[n] - X1[n]) * r; } } pt(P2, bg, PAR.ec[0] * l, PAR.ec[1], PAR.ec[2]); N4[1] = braco(g, pg, e, X1, P2, dt, 2.2, pre); // mão de dentro na cintura do ferido, pelas costas dele
  if (dois) ferida(X1, bg, -l, ag); else solto(X1, g, fora); if (s3 > 0) { ler(pw, J.haL + fora, P0); ler(pw, J.elL + fora, P1); soma(P1, P1, P0, -1); uni(P1); soma(P0, P0, P1, 0.03 * bw.k); soma(P0, P0, bg.fr, 0.062 * bg.k); for (let n = 0; n < 3; n++) X1[n] += (P0[n] - X1[n]) * s3; } pt(P2, bg, PAR.so[0] * l, PAR.so[1], PAR.so[2]); N4[2] = braco(g, pg, fora, X1, P2, dt, 2.2); // a de fora segura o pulso dele
  ferida(X1, bw, l, aw); N4[3] = braco(w, pw, e, X1, pt(P0, bw, 0.55 * l, 0.08, -0.12), dt, LEVE); bandoleira(g, pg, fora, dt); bandoleira(w, pw, e, dt); return N4;
}
/** Um atrás do outro, onde não cabem dois: a mão no ombro de quem vai à frente. Na ladeira ela escorrega para as costas dele. */
export function fila(g: Corpo, pg: Float32Array, ag: Anda, w: Corpo, pw: Float32Array, aw: Anda, lado: 1 | -1, H: Altura, dt: number, dois = true, ab = 1): Float64Array {
  const l = lado, e = l > 0 ? 1 : 0, T0 = ciclo(hyp(g.P.vx, g.P.vz)) * (ag.pas ?? 1), bg = corpo(g, pg, ag, dois ? 0.3 : EST.guia[0], dois ? 0.06 : EST.guia[1], 0, 0.085, H, dt, T0), bw = corpo(w, pw, aw, EST.ferido[0] + 0.17, EST.ferido[1], 0, 0.085, H, dt, cicloDe(g, w, aw, T0), faseDe(g, w)); cabeca(g, ag.cab ?? 0.2, 0, dt); cabeca(w, aw.cab ?? 0.3, 0, dt);
  ler(pw, J.shL + e, P2); let t = 0; for (; t < 1; t += 0.05) { pt(X1, bg, (0.15 - 0.03 * t) * l, 0.595 - 0.24 * t, -0.03 - 0.15 * t); if (hyp(X1[0] - P2[0], X1[1] - P2[1], X1[2] - P2[2]) < (UA + FA) * 0.985 * bw.k) break; } const s = sua(ab); if (s < 1) { if (aw.arma === false) solto(P0, w, e); else pt(P0, bw, 0.28 * l, 0.05, 0.16); for (let n = 0; n < 3; n++) X1[n] = P0[n] + (X1[n] - P0[n]) * s; }
  N4[0] = braco(w, pw, e, X1, pt(P0, bw, 0.5 * l, -0.1, 0), dt, 2.2); ferida(X1, bw, -l, aw); N4[1] = braco(w, pw, 1 - e, X1, pt(P0, bw, -0.55 * l, 0.08, -0.12), dt, LEVE);
  if (dois) ferida(X1, bg, l, ag); else solto(X1, g, e); N4[2] = braco(g, pg, e, X1, pt(P0, bg, 0.55 * l, 0.08, -0.15), dt, LEVE); solto(X1, g, 1 - e); N4[3] = braco(g, pg, 1 - e, X1, pt(P0, bg, -0.5 * l, 0.1, -0.3), dt, LEVE); bandoleira(g, pg, 1 - e, dt); bandoleira(w, pw, 1 - e, dt); return N4;
}
/** Às costas: o peito do ferido nas costas do outro, as coxas presas pelos braços dele, os braços por cima dos ombros. `ab`: quanto quem leva já está erguido. */
export function costas(g: Corpo, pg: Float32Array, ag: Anda, w: Corpo, pw: Float32Array, kw: number, H: Altura, dt: number, ab = 1): Float64Array {
  const b = corpo(g, pg, ag, EST.carga[0], EST.carga[1] + 0.3 * (1 - ab), 0, 0.11, H, dt), k = b.k, L = w.b; L.k = kw; pt(L.q, b, 0, CST.y, CST.z); soma(L.up, b.up, b.fr, CST.fr); uni(L.up); L.rt.set(b.rt); soma(L.fr, b.fr, L.up, -dot(b.fr, L.up)); uni(L.fr); L.F.set(b.F); L.R.set(b.R); cabeca(g, 0.3, 0, dt); cabeca(w, 0.12, 0.42, dt); tronco(w, pw); const ba = 0.05 * min(1, hyp(g.P.vx, g.P.vz)) * sin(g.P.u * 4 * Math.PI);
  for (let e = 0; e < 2; e++) {
    const s = e ? 1 : -1; soma(P0, L.q, L.up, -0.02 * kw); soma(P0, P0, L.rt, 0.095 * s * kw); por(pw, J.hL + e, P0); soma(P1, b.F, b.R, CST.a * s); P1[1] += CST.b; uni(P1); soma(X2, P0, P1, TH * kw); por(pw, J.knL + e, X2); def(P2, b.F[0] * (0.28 + ba * s) + b.R[0] * 0.2 * s, -1, b.F[2] * (0.28 + ba * s) + b.R[2] * 0.2 * s); uni(P2); soma(P2, X2, P2, SH * kw); por(pw, J.ftL + e, P2); soma(F2, X2, P0, -1);
    soma(X1, P0, F2, CST.u); X1[1] += CST.g * kw; N4[2 + e] = braco(g, pg, e, X1, pt(P1, b, CST.cg[0] * s, CST.cg[1], CST.cg[2]), dt, 2.2); pt(X1, b, CST.ma[0] * s, CST.ma[1], CST.ma[2]); N4[e] = braco(w, pw, e, X1, pt(P1, b, CST.ca[0] * s, CST.ca[1], CST.ca[2]), dt, 2.2);
  }
  pt(A, b, 0.33, -0.25, 0.08); B.set(b.up); soma(C, C.fill(0), b.F, -1); arma(g, pg, dt); for (const j of [J.butt, J.muz]) for (let n = j * 3; n < j * 3 + 3; n++) pw[n] = pg[n]; w.ex.set(g.ex); w.aok = false; return N4;
}
/** O amigo são, enquanto não tem o outro no braço: anda quase direito, o fuzil às costas; `borda` como nos feridos. */
export function livre(E: Corpo, p: Float32Array, a: Anda, H: Altura, dt: number): number { const o = a.borda ?? 0, b = corpo(E, p, a, EST.guia[0] + 0.3 * o, EST.guia[1] + 0.06 * o, 0, 0.1, H, dt); cabeca(E, 0.15, 0, dt); let f = 0; for (let e = 0; e < 2; e++) { const s = e ? 1 : -1; solto(X1, E, e); if (e) borda(X1, b, s, o, H); f = max(f, braco(E, p, e, X1, pt(P0, b, 0.5 * s, 0.1, -0.35), dt, LEVE)); } bandoleira(E, p, 0, dt); return f; }
/** Quem perdeu o que levava: curva-se sobre ele, os braços caídos. */
export function vela(E: Corpo, p: Float32Array, a: Anda, H: Altura, dt: number) { const b = corpo(E, p, a, 0.5, 0.36, 0, 0.12, H, dt); cabeca(E, 0.6, 0, dt); for (let e = 0; e < 2; e++) braco(E, p, e, pt(X1, b, e ? 0.2 : -0.2, 0.06, 0.34), pt(P0, b, e ? 0.6 : -0.6, 0.1, -0.2), dt, LEVE); bandoleira(E, p, 0, dt); }
/** Quem se abaixa junto do caído: as mãos em `M0` e `M1` (3 números cada). `u`: 1, de todo abaixado. */
export function acode(E: Corpo, p: Float32Array, a: Anda, u: number, maos: Float64Array, H: Altura, dt: number) { const b = corpo(E, p, a, 0.3 + 0.55 * u, 0.06 + 0.4 * u, 0, 0.13, H, dt); cabeca(E, 0.45, 0, dt); let f = 0; for (let e = 0; e < 2; e++) { def(X1, maos[e * 3], maos[e * 3 + 1], maos[e * 3 + 2]); f = max(f, braco(E, p, e, X1, pt(P0, b, e ? 0.6 : -0.6, 0.05, -0.15), dt, 2)); } bandoleira(E, p, 0, dt); return f; }
