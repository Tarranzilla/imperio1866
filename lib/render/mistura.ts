// Pessoa B. Passagem entre um corpo solto e uma pose, pelo tronco: ele gira pelo caminho curto, e os membros vão no referencial dele.
import { J, NJ, type Rag } from "./ragdoll.ts";

/** Um corpo guardado: giro do tronco (quatérnio), quadril e juntas vistas do tronco. */
export interface Guardado { q: Float64Array; h: Float64Array; l: Float32Array; /** Giro do alvo no último quadro, com o sinal do lado por que se vai: num meio giro os dois lados servem, e o alvo treme. */ s?: Float64Array }
const { sqrt, sin, acos, hypot: hyp, max, min } = Math;
const E = new Float64Array(9), Q = new Float64Array(4), V = new Float64Array(3), A = new Float64Array(3), B = new Float64Array(3), M = new Float64Array(3);

/** Eixos do tronco em `E`: X de ombro a ombro, Y do quadril ao pescoço, Z a frente do peito. */
function eixos(p: Float32Array) {
  let yx = p[3] - p[0], yy = p[4] - p[1], yz = p[5] - p[2], l = hyp(yx, yy, yz) || 1e-6; yx /= l; yy /= l; yz /= l; let xx = p[9] - p[6], xy = p[10] - p[7], xz = p[11] - p[8]; const d = xx * yx + xy * yy + xz * yz; xx -= yx * d; xy -= yy * d; xz -= yz * d; l = hyp(xx, xy, xz) || 1e-6; xx /= l; xy /= l; xz /= l;
  E[0] = xx; E[1] = xy; E[2] = xz; E[3] = yx; E[4] = yy; E[5] = yz; E[6] = xy * yz - xz * yy; E[7] = xz * yx - xx * yz; E[8] = xx * yy - xy * yx;
}
/** Quanto o peito olha para cima: 1 de costas no chão, -1 de bruços. */
export function peito(p: Float32Array) { eixos(p); return E[7]; }
function quat(q: Float64Array) {
  const a = E[0], b = E[4], c = E[8], t = a + b + c; if (t > 0) { const s = sqrt(t + 1) * 2; q[3] = s / 4; q[0] = (E[5] - E[7]) / s; q[1] = (E[6] - E[2]) / s; q[2] = (E[1] - E[3]) / s; } else if (a > b && a > c) { const s = sqrt(1 + a - b - c) * 2; q[3] = (E[5] - E[7]) / s; q[0] = s / 4; q[1] = (E[3] + E[1]) / s; q[2] = (E[6] + E[2]) / s; }
  else if (b > c) { const s = sqrt(1 + b - a - c) * 2; q[3] = (E[6] - E[2]) / s; q[0] = (E[3] + E[1]) / s; q[1] = s / 4; q[2] = (E[7] + E[5]) / s; } else { const s = sqrt(1 + c - a - b) * 2; q[3] = (E[1] - E[3]) / s; q[0] = (E[6] + E[2]) / s; q[1] = (E[7] + E[5]) / s; q[2] = s / 4; }
}
function gira(q: Float64Array, x: number, y: number, z: number, o: Float64Array) { const a = q[0], b = q[1], c = q[2], w = q[3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; }
export function guarda(p: Float32Array, v?: Guardado): Guardado {
  const g = v ?? { q: new Float64Array(4), h: new Float64Array(3), l: new Float32Array(p.length) }; eixos(p); quat(g.q); g.h[0] = p[0]; g.h[1] = p[1]; g.h[2] = p[2];
  for (let e = 0; e < p.length; e += 3) { const x = p[e] - p[0], y = p[e + 1] - p[1], z = p[e + 2] - p[2]; for (let r = 0; r < 3; r++) g.l[e + r] = x * E[r * 3] + y * E[r * 3 + 1] + z * E[r * 3 + 2]; } return g;
}
/** Ângulo entre os dois troncos, em radianos. */
export function entre(a: Guardado, b: Guardado) { return 2 * acos(min(1, Math.abs(a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3]))); }

const arco = (a: Float64Array, b: Float64Array, u: number, o: Float64Array) => { const c = min(1, max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), t = acos(c), n = sin(t), x = n < 1e-4 ? 1 - u : sin((1 - u) * t) / n, y = n < 1e-4 ? u : sin(u * t) / n; for (let e = 0; e < 3; e++) o[e] = a[e] * x + b[e] * y; };
/** Um osso, de `m` a `b`: a direção vai de uma à outra pelo arco; quando são quase opostas, passa por fora (`px`, `pz`), e não por dentro do corpo. */
function osso(a: Guardado, b: Guardado, w: number, m: number, j: number, L: Float32Array, px: number, py: number, pz: number) {
  const i = m * 3, k = j * 3; let la = 0, lb = 0; for (let e = 0; e < 3; e++) { A[e] = a.l[k + e] - a.l[i + e]; B[e] = b.l[k + e] - b.l[i + e]; la += A[e] * A[e]; lb += B[e] * B[e]; } la = sqrt(la) || 1e-6; lb = sqrt(lb) || 1e-6; for (let e = 0; e < 3; e++) { A[e] /= la; B[e] /= lb; }
  const c = A[0] * B[0] + A[1] * B[1] + A[2] * B[2]; if (c < 0) { const f = -c * 1.4; M[0] = A[0] + B[0] + px * f; M[1] = A[1] + B[1] + py * f; M[2] = A[2] + B[2] + pz * f; const l = hyp(M[0], M[1], M[2]) || 1e-6; M[0] /= l; M[1] /= l; M[2] /= l; if (w < 0.5) arco(A, M, w * 2, V); else arco(M, B, w * 2 - 1, V); } else arco(A, B, w, V);
  const l = la + (lb - la) * w; for (let e = 0; e < 3; e++) L[k + e] = L[i + e] + V[e] * l;
}
const L = new Float32Array(NJ * 3);
/** `sai` = de `a` para `b`, na fração `w` (0 a 1). `sobe`: quanto o quadril se ergue no meio do giro, em metros. A arma não gira com o tronco: vai de um lugar ao outro. */
export function mistura(a: Guardado, b: Guardado, w: number, sai: Float32Array, sobe: number) {
  const c = (a.s ??= a.q.slice()), v = c[0] * b.q[0] + c[1] * b.q[1] + c[2] * b.q[2] + c[3] * b.q[3] < 0 ? -1 : 1; let d = 0; for (let e = 0; e < 4; e++) { c[e] = b.q[e] * v; d += a.q[e] * c[e]; } if (d < -0.4) { d = -d; for (let e = 0; e < 4; e++) c[e] = -c[e]; } d = min(1, d); const t = acos(d), n = sin(t), x = n < 1e-4 ? 1 - w : sin((1 - w) * t) / n, y = n < 1e-4 ? w : sin(w * t) / n; for (let e = 0; e < 4; e++) Q[e] = a.q[e] * x + c[e] * y;
  for (let e = 0; e < L.length; e++) L[e] = a.l[e] + (b.l[e] - a.l[e]) * w; osso(a, b, w, J.neck, J.head, L, 0, 0.5, 1); osso(a, b, w, J.neck, J.hat, L, 0, 0.5, 1);
  for (let e = 0; e < 2; e++) { const v = e ? 1 : -1; osso(a, b, w, J.shL + e, J.elL + e, L, v, 0, 0.4); osso(a, b, w, J.elL + e, J.haL + e, L, v * 0.5, 0, 1); osso(a, b, w, J.hL + e, J.knL + e, L, v * 0.3, 0, 1); osso(a, b, w, J.knL + e, J.ftL + e, L, 0, -1, 0); }
  const hx = a.h[0] + (b.h[0] - a.h[0]) * w, hy = a.h[1] + (b.h[1] - a.h[1]) * w + sobe * sin(Math.PI * w), hz = a.h[2] + (b.h[2] - a.h[2]) * w; for (let j = 0; j < J.butt; j++) { const e = j * 3; gira(Q, L[e], L[e + 1], L[e + 2], V); sai[e] = hx + V[0]; sai[e + 1] = hy + V[1]; sai[e + 2] = hz + V[2]; }
  { const e = J.hat * 3; gira(Q, L[e], L[e + 1], L[e + 2], V); sai[e] = hx + V[0]; sai[e + 1] = hy + V[1]; sai[e + 2] = hz + V[2]; }
  for (const j of [J.butt, J.muz]) { const e = j * 3; gira(a.q, a.l[e], a.l[e + 1], a.l[e + 2], V); gira(b.q, b.l[e], b.l[e + 1], b.l[e + 2], M); for (let r = 0; r < 3; r++) { const p = a.h[r] + V[r], q = b.h[r] + M[r]; sai[e + r] = p + (q - p) * w; } }
}
/** Nenhum ponto anda mais que `v` m/s desde `antes`. */
export function freia(p: Float32Array, antes: Float32Array, dt: number, v: number) { const m = v * dt; for (let e = 0; e < p.length; e += 3) { const x = p[e] - antes[e], y = p[e + 1] - antes[e + 1], z = p[e + 2] - antes[e + 2], d = hyp(x, y, z); if (d > m) { const c = m / d; p[e] = antes[e] + x * c; p[e + 1] = antes[e + 1] + y * c; p[e + 2] = antes[e + 2] + z * c; } } }
/** A cabeça vira no máximo `v` graus por segundo desde `antes`. */
export function firma(p: Float32Array, antes: Float32Array, dt: number, v: number) {
  for (const j of [J.head, J.hat]) { const e = j * 3; let la = 0, lb = 0, c = 0; for (let r = 0; r < 3; r++) { A[r] = antes[e + r] - antes[3 + r]; B[r] = p[e + r] - p[3 + r]; la += A[r] * A[r]; lb += B[r] * B[r]; } la = sqrt(la) || 1e-6; lb = sqrt(lb) || 1e-6; for (let r = 0; r < 3; r++) { A[r] /= la; B[r] /= lb; c += A[r] * B[r]; } const t = acos(max(-1, min(1, c))), m = (v * dt * Math.PI) / 180; if (t > m) { arco(A, B, m / t, V); for (let r = 0; r < 3; r++) p[e + r] = p[3 + r] + V[r] * lb; } }
}
const era = new Float32Array(NJ * 3), CIMA = [J.neck, J.shL, J.shR, J.head, J.hat, J.elL, J.elR, J.haL, J.haR], BAIXO = [J.hip, J.hL, J.hR, J.knL, J.knR, J.ftL, J.ftR];
/** Quem rola precisa de altura: ergue cada ponta do tronco inteira, para o chão não achatar os ombros nem o quadril. */
function ergue(g: Rag, chao: (x: number, z: number) => number, w: number) { const { p, k } = g, R = g.S.raio, falta = (L: number[]) => { let m = 0; for (let n = 0; n < 3; n++) { const e = L[n] * 3; m = max(m, chao(p[e], p[e + 2]) + R[L[n]] * k * 0.85 - p[e + 1]); } return m; }; const a = falta(CIMA) * w, b = falta(BAIXO) * w; for (const j of CIMA) p[j * 3 + 1] += a; for (const j of BAIXO) p[j * 3 + 1] += b; }
/** Tira do chão os pontos enterrados e deita o corpo que flutua, guardando os comprimentos; `w`: quanto disso vale. */
export function assenta(g: Rag, chao: (x: number, z: number) => number, w: number) {
  if (w <= 0) return; const { p, k } = g, R = g.S.raio; era.set(p); for (let n = 0; n < 3; n++) {
    ergue(g, chao, 1);
    let sob = 9; for (let j = 0; j < NJ; j++) { const e = j * 3, h = chao(p[e], p[e + 2]) + R[j] * k * 0.85, d = p[e + 1] - h; if (d < 0) p[e + 1] = h; if (j < J.butt) sob = min(sob, d); } if (sob > 0.02) for (let j = 0; j < J.butt; j++) p[j * 3 + 1] -= sob * 0.8; g.arruma(3);
  } if (w < 1) for (let e = 0; e < p.length; e++) p[e] = era[e] + (p[e] - era[e]) * w;
}
/** Subida suave de 0 a 1. */
export function suave(u: number) { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); }
const X = guarda(new Float32Array(NJ * 3)), Y = guarda(new Float32Array(NJ * 3));
/** O tronco gira no máximo `v` graus por segundo desde `antes`: o que passa fica para o quadro seguinte. */
export function amansa(p: Float32Array, antes: Float32Array, dt: number, v: number) { X.s = undefined; const t = (entre(guarda(antes, X), guarda(p, Y)) * 180) / Math.PI; if (t > v * dt) mistura(X, Y, (v * dt) / t, p, 0); }
