// Protótipo do cavalo: crioulo de guerra com 1,44 m na cernelha, na pose de repouso de `lib/render/cavalo.ts`.
// O corpo é uma superfície única tirada de um campo de distância; crina e cauda são mechas fundidas; o arreio é traçado sobre a pele e herda dela os pesos, por isso dobra junto.
// Tudo é medido em metros, +y para cima, +z para a frente, origem no chão sob o meio do tronco. O lado D é o +x.
import { smin, smax, cap, ell, clamp, ss, noise, nets, trace, V } from "./corpo.js";
import { FIXOS, LORO, MAO, NO, O } from "../render/cavalo.ts";

const { hypot, abs, min, max, exp, sin, cos, pow, sqrt, PI, floor } = Math;
export const TIPO = { pelo: 0, crina: 1, couro: 2, ferro: 3, latao: 4, pano: 5, pelego: 6, casco: 7, olho: 8, pele: 9 };

// ---------- ferramentas ----------
/** Linhas [t, a, b, …] viram uma curva suave consultada por t (Hermite sem ultrapassar os nós). A linha devolvida é reaproveitada: copie se for guardar. */
function tabela(L, n = 256) {
  const c = L[0].length, a = L[0][0], z = L[L.length - 1][0], D = [], out = new Float64Array(c), N = L.length;
  const inc = L.map((_, i) => L[0].map((_, e) => { if (i === 0 || i === N - 1) { const p = i ? N - 2 : 0; return (L[p + 1][e] - L[p][e]) / (L[p + 1][0] - L[p][0]); } const u = (L[i][e] - L[i - 1][e]) / (L[i][0] - L[i - 1][0]), v = (L[i + 1][e] - L[i][e]) / (L[i + 1][0] - L[i][0]); return u * v <= 0 ? 0 : 2 * u * v / (u + v); }));
  for (let q = 0; q <= n; q++) { const t = a + (z - a) * q / n; let i = 0; while (i < N - 2 && t > L[i + 1][0]) i++; const h = L[i + 1][0] - L[i][0], s = (t - L[i][0]) / h, s2 = s * s, s3 = s2 * s; for (let e = 0; e < c; e++) D.push(L[i][e] * (2 * s3 - 3 * s2 + 1) + inc[i][e] * h * (s3 - 2 * s2 + s) + L[i + 1][e] * (3 * s2 - 2 * s3) + inc[i + 1][e] * h * (s3 - s2)); }
  const f = (t) => { const q = clamp((t - a) / (z - a)) * n, i = min(n - 1, floor(q)), k = q - i; for (let e = 0; e < c; e++) { const u = D[i * c + e]; out[e] = u + (D[i * c + c + e] - u) * k; } return out; }; f.a = a; f.z = z; return f;
}
/** Ventre muscular entre as pontas `a` e `b`: `rx` é a meia largura para o lado, `r` a do outro sentido. */
function ventre(a, b, rx, r) {
  const c = V.mix(a, b, 0.5), u = V.unit(V.sub(b, a)), L = V.len(V.sub(b, a)) / 2, lx = V.unit(V.sub([1, 0, 0], V.mul(u, u[0]))), w = V.cross(u, lx);
  return (x, y, z) => { const p = x - c[0], q = y - c[1], s = z - c[2], A = (p * u[0] + q * u[1] + s * u[2]) / L, B = (p * lx[0] + q * lx[1] + s * lx[2]) / rx, C = (p * w[0] + q * w[1] + s * w[2]) / r, k = hypot(A, B, C), g = hypot(A / L, B / rx, C / r); return g < 1e-9 ? -min(rx, r) : k * (k - 1) / g; };
}
/** Raio até o ponto menos o raio da seção nessa direção; seção com meias larguras a e b, mais quadrada quanto maior o `n`. */
const secao = (u, v, a, b, n) => { const p = hypot(u, v); if (p < 1e-7) return -min(a, b); const k = n === 2 ? hypot(u / a, v / b) : pow(pow(abs(u / a), n) + pow(abs(v / b), n), 1 / n); return p * (1 - 1 / k); };
/** Fecha um cano: `d` é a distância na seção, `e` quanto passou da ponta (negativo por dentro). */
const tampa = (d, e) => e <= 0 && d <= 0 ? max(d, e) : hypot(max(d, 0), max(e, 0));
const morro = (v, c, w) => exp(-(((v - c) / w) ** 2));

// ---------- corpo ----------
const TRONCO = tabela([ // z, alto, baixo, meia largura
  [-0.88, 1.2, 1.1, 0.04], [-0.86, 1.215, 1.075, 0.08], [-0.8, 1.265, 1.035, 0.125], [-0.7, 1.325, 0.99, 0.165], [-0.55, 1.365, 0.945, 0.19], [-0.4, 1.375, 0.905, 0.2], [-0.3, 1.366, 0.868, 0.207], [-0.15, 1.347, 0.824, 0.222], [0, 1.342, 0.801, 0.223], [0.1, 1.347, 0.795, 0.216], [0.25, 1.362, 0.795, 0.2], [0.42, 1.352, 0.803, 0.178], [0.55, 1.26, 0.85, 0.158], [0.63, 1.17, 0.915, 0.125], [0.665, 1.11, 0.97, 0.07], [0.68, 1.06, 1.02, 0.015]]);
const ESPINHA = tabela([[-0.86, 1.215, 0.03], [-0.8, 1.253, 0.032], [-0.7, 1.318, 0.03], [-0.56, 1.374, 0.026], [-0.42, 1.4, 0.022], [-0.28, 1.372, 0.018], [-0.12, 1.342, 0.017], [0.02, 1.336, 0.018], [0.14, 1.352, 0.022], [0.26, 1.395, 0.025], [0.36, 1.414, 0.027], [0.46, 1.405, 0.03], [0.58, 1.38, 0.035]]);
const EIXO = [[1.2, 0.53], [1.66, 1.05]]; // pescoço (y, z)
const COLO = tabela([[-0.35, 0.09, 0.15, 0.13], [0, 0.112, 0.225, 0.196], [0.2, 0.093, 0.222, 0.192], [0.4, 0.079, 0.206, 0.176], [0.6, 0.071, 0.185, 0.154], [0.8, 0.066, 0.152, 0.125], [1, 0.06, 0.1, 0.095]]); // t, meia largura, para a crista, para a garganta
export const HD = [-0.836, 0.549], HR = [-0.549, -0.836], NUCA = [1.75, 1.04]; // cabeça: s da nuca ao focinho, r da testa para trás
export const daCabeca = (x, s, r) => [x, NUCA[0] + s * HD[0] + r * HR[0], NUCA[1] + s * HD[1] + r * HR[1]];
const CRANIO = tabela([ // s, meia largura, linha da testa, fundo
  [-0.035, 0.03, 0.045, 0.1], [-0.01, 0.046, 0.016, 0.135], [0.05, 0.062, 0.002, 0.165], [0.11, 0.076, -0.002, 0.18], [0.17, 0.08, -0.001, 0.178], [0.24, 0.073, 0.001, 0.165], [0.31, 0.062, 0.001, 0.15], [0.39, 0.053, 0, 0.132], [0.47, 0.0475, 0.001, 0.117], [0.54, 0.048, 0.004, 0.108], [0.59, 0.046, 0.012, 0.104], [0.62, 0.037, 0.027, 0.098], [0.635, 0.018, 0.045, 0.088], [0.64, 0.004, 0.055, 0.075]]);
export const OLHO = { s: 0.205, r: 0.052, x: 0.0625, raio: 0.0255 };
const MAO_T = tabela([ // y, x, z do osso, meia largura, frente, trás
  [0.02, 0.115, 0.5, 0.036, 0.034, 0.034], [0.066, 0.115, 0.482, 0.0445, 0.043, 0.047], [0.09, 0.115, 0.469, 0.036, 0.04, 0.042], [0.125, 0.115, 0.446, 0.0285, 0.034, 0.034], [0.158, 0.115, 0.42, 0.031, 0.036, 0.04], [0.188, 0.115, 0.403, 0.0355, 0.04, 0.05], [0.215, 0.115, 0.4, 0.0315, 0.037, 0.049], [0.26, 0.116, 0.4, 0.0255, 0.033, 0.046], [0.33, 0.1175, 0.402, 0.0255, 0.033, 0.046], [0.385, 0.119, 0.404, 0.032, 0.039, 0.05], [0.415, 0.12, 0.406, 0.038, 0.045, 0.051], [0.455, 0.12, 0.408, 0.0405, 0.049, 0.051], [0.495, 0.121, 0.41, 0.038, 0.045, 0.047], [0.535, 0.122, 0.411, 0.0345, 0.04, 0.045], [0.6, 0.126, 0.412, 0.035, 0.044, 0.048], [0.7, 0.132, 0.41, 0.045, 0.06, 0.063], [0.8, 0.138, 0.406, 0.053, 0.072, 0.074], [0.9, 0.14, 0.4, 0.05, 0.065, 0.07], [0.98, 0.13, 0.4, 0.02, 0.03, 0.03]]);
const PE_T = tabela([
  [0.02, 0.115, -0.6, 0.034, 0.034, 0.034],
  [0.066, 0.115, -0.619, 0.042, 0.042, 0.045], [0.09, 0.114, -0.63, 0.035, 0.039, 0.041], [0.135, 0.112, -0.656, 0.0285, 0.034, 0.035], [0.17, 0.111, -0.678, 0.031, 0.037, 0.042], [0.202, 0.11, -0.695, 0.0355, 0.041, 0.051], [0.232, 0.11, -0.699, 0.031, 0.037, 0.05], [0.28, 0.111, -0.7, 0.0245, 0.033, 0.047], [0.38, 0.113, -0.7, 0.0245, 0.035, 0.05], [0.46, 0.114, -0.699, 0.029, 0.041, 0.056], [0.51, 0.115, -0.696, 0.035, 0.048, 0.064], [0.555, 0.115, -0.69, 0.0375, 0.052, 0.078], [0.6, 0.117, -0.668, 0.033, 0.046, 0.092], [0.64, 0.121, -0.643, 0.0315, 0.045, 0.06], [0.7, 0.13, -0.602, 0.043, 0.057, 0.07], [0.8, 0.144, -0.535, 0.059, 0.073, 0.11], [0.9, 0.145, -0.5, 0.055, 0.075, 0.12], [1.02, 0.125, -0.55, 0.02, 0.03, 0.05]]);
/** Perna lida em cortes horizontais: a inclinação do osso entra como encurtamento do lado de frente e trás. */
function perna(T, X, y, z) {
  const yy = clamp(y, T.a, T.z), a = T(yy + 0.006), za = a[2], b = T(yy - 0.006), m = (za - b[2]) / 0.012, c = 1 / sqrt(1 + m * m), q = T(yy), u = X - q[1], v = (z - q[2]) * c, d = secao(u, v, q[3], (v > 0 ? q[4] : q[5]) * c, 2.15); return tampa(d, max(T.a - y, y - T.z));
}
/** Casco: parede em cone, redonda na pinça e estreita nos talões, assentada no chão. */
function casco(X, y, z, xc, zp, zt, w) { // zp: pinça no chão, zt: talão no chão
  const t = clamp(y / 0.066, -0.2, 1.15), f = zp - t * 0.043, b = zt - 0.0 - t * 0.022, c = f - 0.052, a = w - t * 0.0095, v = z - c, h = v > 0 ? secao(X - xc, v, a, f - c, 2) : secao(X - xc, v, a * (1 - 0.22 * ss(0, -0.075, v)), c - b, 2.6); return smax(smax(h * 0.86, -y, 0.006), y - 0.062 + (zp - 0.043 - z) * 0.3, 0.004);
}
const COROA = (z, zp) => 0.067 - (zp - 0.043 - z) * 0.33; // linha de cima do casco, que desce para o talão
export const noCasco = (x, y, z) => { const zp = z > 0 ? 0.565 : -0.538; return COROA(z, zp) - y; };

const M = { // músculos: pontas em (x, y, z) do lado D
  escap: ventre([0.055, 1.39, 0.42], [0.145, 1.02, 0.63], 0.05, 0.075), infra: ventre([0.075, 1.35, 0.36], [0.15, 1.02, 0.54], 0.043, 0.055), tric: ventre([0.105, 1.27, 0.29], [0.147, 0.845, 0.4], 0.056, 0.1), tric2: ventre([0.15, 1.1, 0.46], [0.155, 0.88, 0.36], 0.047, 0.055),
  braco: ventre([0.15, 1.08, 0.62], [0.15, 0.84, 0.44], 0.058, 0.07), peit: ventre([0.05, 1.12, 0.62], [0.085, 0.9, 0.6], 0.062, 0.085), peitB: ventre([0.07, 0.9, 0.56], [0.06, 0.83, 0.1], 0.07, 0.045),
  ext: ventre([0.14, 0.9, 0.455], [0.127, 0.54, 0.432], 0.036, 0.035), flex: ventre([0.137, 0.9, 0.36], [0.122, 0.53, 0.385], 0.033, 0.032), interno: ventre([0.1, 0.86, 0.42], [0.11, 0.6, 0.41], 0.03, 0.045),
  glut: ventre([0.085, 1.37, -0.3], [0.115, 1.15, -0.76], 0.095, 0.095), tfl: ventre([0.17, 1.3, -0.36], [0.165, 0.89, -0.44], 0.048, 0.07), quad: ventre([0.14, 1.2, -0.46], [0.165, 0.86, -0.47], 0.056, 0.095),
  bic: ventre([0.09, 1.27, -0.74], [0.165, 0.86, -0.55], 0.068, 0.105), semi: ventre([0.07, 1.21, -0.81], [0.13, 0.76, -0.66], 0.056, 0.066), adut: ventre([0.055, 1.12, -0.68], [0.11, 0.8, -0.58], 0.052, 0.11),
  gastro: ventre([0.14, 0.92, -0.61], [0.118, 0.65, -0.715], 0.038, 0.045), tib: ventre([0.155, 0.89, -0.49], [0.124, 0.6, -0.635], 0.036, 0.036),
};
/** Ponto no pescoço: t ao longo do eixo (0 na base, 1 na nuca) e v para a crista. */
export function noPescoco(y, z) {
  const u = EIXO[1][0] - EIXO[0][0], w = EIXO[1][1] - EIXO[0][1], l2 = u * u + w * w, p = y - EIXO[0][0], q = z - EIXO[0][1]; return [(p * u + q * w) / l2, (p * w - q * u) / sqrt(l2)];
}
function pescoco(X, y, z) {
  const [t0, v] = noPescoco(y, z), t = clamp(t0, -0.35, 1), q = COLO(t), h = v > 0 ? q[2] : q[3], k = v / h, a = q[1] * (v > 0 ? 1 - 0.62 * ss(0.05, 1.05, k) : 1 - 0.3 * ss(0.25, 1, -k)); let d = secao(X, v, a, h, 2.2); const ax = max(-0.35 - t0, t0 - 1) * 0.695;
  if (d < 0.06 && ax < 0.06) { d = smin(d, hypot(X * 0.95, v + h - 0.02) - 0.024 * ss(0.08, 0.42, t), 0.03 * ss(0.02, 0.2, t) + 0.001); d = smax(d, 0.0125 - hypot(X - a * 0.86, (v + h * 0.56) * 0.75) - 0.035 * ss(0.42, 0.08, t), 0.035); d -= 0.0055 * morro(k, 0.36, 0.25) * ss(0, 0.05, X) * ss(1, 0.5, t) * ss(0.06, 0.02, d); } // traqueia, sulco da jugular e a massa acima dele
  return tampa(d, ax);
}
/** Linha entre os beiços: r em função de s e X. Desce no meio da boca, para nunca se ver o outro lado por ela. */
const BOCA = (s, X) => 0.0995 + (s - 0.58) * 0.02 + 0.007 * ss(0.03, 0.008, X);
/** Encosta os beiços, que a grade só enxerga separados. Mexe nos pontos prontos, com cor e pesos já dados. */
function fecha(p) { for (let i = 0; i < p.length; i += 3) { if (p[i + 2] < 1.2 || p[i + 1] > 1.45) continue; const [s, r] = daqui(p[i + 1], p[i + 2]), bl = r - BOCA(s, abs(p[i])), a = abs(bl); if (s < 0.53 || a > 0.014) continue; const k = -Math.sign(bl) * min(a * 0.8, 0.003 * ss(0.014, 0.0036, a) * ss(0.53, 0.546, s)); p[i + 1] += HR[0] * k; p[i + 2] += HR[1] * k; } return p; }
export function cabeca(X, s, r) {
  if (hypot(X * 0.6, s - 0.3, r - 0.12) > 0.55) return hypot(X * 0.6, s - 0.3, r - 0.12) - 0.42;
  const q = CRANIO(s), c = (q[2] + q[3]) / 2, h = (q[3] - q[2]) / 2, e = clamp(s, CRANIO.a, CRANIO.z), k = (r - c) / h, larg = q[1] * (1 - 0.16 * ss(-0.35, -1, k) - 0.18 * ss(0.2, 1, k)); let d = tampa(secao(X, r - c, larg, h, 2.5), max(CRANIO.a - s, s - CRANIO.z));
  // mandíbula: ganacha redonda, ramo até o queixo, vão entre os dois lados
  let j = ell(X, s, r, [0.047, 0.205, 0.183], [0.0245, 0.092, 0.092]); j = smin(j, cap(X, s, r, [0.05, 0.08, 0.13], [0.047, 0.2, 0.21], 0.024, 0.03), 0.03); j = smin(j, cap(X, s, r, [0.041, 0.27, 0.215], [0.02, 0.5, 0.115], 0.0215, 0.0165), 0.03); d = smin(d, j, 0.032); d = smin(d, cap(X, s, r, [0.034, 0.32, 0.16], [0.026, 0.52, 0.1], 0.026, 0.018), 0.03);
  d = smax(d, -cap(X, s, r, [0, 0.18, 0.285], [0, 0.4, 0.2], 0.022, 0.01), 0.025);
  d = smin(d, cap(X, s, r, [0.066, 0.225, 0.09], [0.0485, 0.37, 0.079], 0.0068, 0.004), 0.028); // crista facial
  d = smax(d, -cap(X, s, r, [0.092, 0.3, 0.125], [0.075, 0.41, 0.107], 0.011, 0.008), 0.055); // cavado abaixo dela
  d = smin(d, cap(X, s, r, [0.006, 0.2, 0.012], [0.006, 0.55, 0.017], 0.0135, 0.0115), 0.035); // osso do nariz
  // arcada, olho encaixado e a cova em cima dele
  d = smin(d, cap(X, s, r, [0.066, 0.155, 0.035], [0.0725, 0.2, 0.031], 0.012, 0.011), 0.04); d = smin(d, cap(X, s, r, [0.0725, 0.2, 0.031], [0.062, 0.26, 0.043], 0.011, 0.008), 0.04); d = smax(d, -ell(X, s, r, [0.082, 0.115, 0.045], [0.016, 0.03, 0.02]), 0.025);
  const O = OLHO, ex = X - O.x, es = s - O.s, er = r - O.r, g = hypot(ex, es, er); if (g < 0.07) { d = smin(d, g - O.raio - 0.0035, 0.012); const u = es * 0.9 - er * 0.3, v = er * 0.95 + es * 0.28, lim = 0.0132 * pow(max(0, 1 - (u / 0.0215) ** 2), 0.62), fenda = max(abs(v) - lim, abs(u) - 0.0215); d = smax(d, -max(fenda, O.raio - 0.002 - g, 0.004 - ex), 0.0025); d -= 0.0028 * morro(v, -0.0195, 0.0045) * ss(0.028, 0.012, abs(u)) * ss(0.0, 0.01, ex); }
  // focinho: narina em vírgula, beiços, comissura e queixo
  if (s > 0.42) {
    d = smin(d, ell(X, s, r, [0.031, 0.562, 0.036], [0.0215, 0.04, 0.028]), 0.02); d = smin(d, ell(X, s, r, [0.012, 0.604, 0.064], [0.035, 0.033, 0.036]), 0.02); d = smin(d, ell(X, s, r, [0, 0.57, 0.113], [0.034, 0.047, 0.023]), 0.02); d = smin(d, ell(X, s, r, [0, 0.545, 0.126], [0.025, 0.03, 0.018]), 0.024); d = smin(d, ell(X, s, r, [0, 0.57, 0.099], [0.0405, 0.052, 0.018]), 0.012); // asa, beiço de cima, de baixo, queixo, e os beiços encostados
    const cv = (s - 0.572) / 0.026, nr = r - 0.034 + 0.008 * cv * cv - 0.005 * cv; d = smax(d, -max(hypot(cv * 0.0085, nr) - 0.0098 + 0.003 * cv, 0.03 - X) , 0.005); d -= 0.0032 * exp(-(((hypot(cv * 0.0095, nr) - 0.0155) / 0.0042) ** 2)) * ss(0.02, 0.035, X) * ss(1.9, 1.2, abs(cv)); // narina e sua borda
    const bl = r - BOCA(s, X); d -= ss(0.522, 0.545, s) * (0.0016 * morro(bl, -0.0085, 0.005) + 0.0014 * morro(bl, 0.0085, 0.005)); d = smax(d, -max(abs(bl) - 0.0036, 0.546 - s), 0.0025); // boca: uma fenda de verdade, esculpida aberta; `fecha` encosta os beiços
  }
  return d;
}
const ORB = [0.05, 0.004, 0.05]; // base da orelha na cabeça (x, s, r)
export function orelha(X, s, r) { // concha: tubo aberto para a frente e para fora, com ponta
  const o = [ORB[0] + (-(s - ORB[1])) * 0.2, 0, 0], h = -(s - ORB[1]) * 0.97 - (r - ORB[2]) * 0.12, u = X - o[0], v = r - ORB[2] - 0.004 + h * 0.16, L = 0.136, t = clamp(h / L); if (hypot(u, v, h - L / 2) > 0.14) return hypot(u, v, h - L / 2) - 0.09;
  const R = 0.0265 * pow(max(0, sin(PI * (0.17 + 0.83 * t))), 0.8) + 0.0015 + 0.004 * (1 - t), ca = 0.86, sa = 0.5, a = u * ca + -v * -sa, b = v * ca - u * sa; // b < 0: boca da concha
  let d = secao(a, b + 0.004, R, R * 0.92, 2); const oco = secao(a, b + 0.012 + 0.012 * t, R * 0.78, R * 0.95, 2); d = smax(d, -max(oco, 0.012 - h), 0.003); return h < 0 || h > L ? hypot(max(d, 0), h - clamp(h, 0, L)) + min(0, d) : d;
}
/** Tudo menos orelhas e cascos, do lado D (X = |x|). */
function carne(X, y, z) {
  let d = 9;
  if (y > 0.7 && z < 0.95) { // tronco
    const zz = clamp(z, TRONCO.a, TRONCO.z), q = TRONCO(zz), H = q[1] - q[2], c = q[2] + H * 0.46, v = y - c; d = tampa(secao(X, v, q[3], v > 0 ? H * 0.54 : H * 0.46, v > 0 ? 2.05 : 2.2), max(TRONCO.a - z, z - TRONCO.z));
    const e = ESPINHA(z), zs = clamp(z, ESPINHA.a, ESPINHA.z); d = smin(d, hypot(X, y - e[1], z - zs) - e[2], 0.075);
    if (d < 0.05) { d -= 0.0017 * sin((z + (1.1 - y) * 0.36) * 2 * PI / 0.049) * ss(0.2, 0.08, z) * ss(-0.31, -0.18, z) * ss(0.86, 0.95, y) * ss(1.3, 1.15, y); d = smax(d, -ell(X, y, z, [0.265, 1.2, -0.315], [0.062, 0.1, 0.055]), 0.07); } // costelas e cova do flanco
    d = smin(d, ell(X, y, z, [0, 0.86, -0.255], [0.032, 0.026, 0.105]), 0.06);
  }
  if (z > 0.2 && y > 0.85) d = smin(d, pescoco(X, y, z), 0.07);
  if (z > 0 && y > 0.45 && z < 0.85) {
    const k = 0.045; d = smin(d, smin(M.escap(X, y, z), M.infra(X, y, z), 0.04), 0.085); d = smin(d, M.tric(X, y, z), 0.05); d = smin(d, smin(M.braco(X, y, z), M.tric2(X, y, z), 0.022), 0.045);
    d = smin(d, M.peit(X, y, z), 0.045); d = smin(d, ell(X, y, z, [0, 1.08, 0.645], [0.07, 0.11, 0.055]), 0.07); d = smin(d, M.peitB(X, y, z), 0.05); d = smin(d, hypot(X - 0.146, y - 1.015, z - 0.632) - 0.035, 0.07); d = smax(d, -cap(X, y, z, [0, 1.0, 0.752], [0, 0.88, 0.7], 0.003, 0.008), 0.045); // sulco do peito
  }
  if (z > 0.1) {
    let p = perna(MAO_T, X, y, z); if (p < 0.12) {
      p = smin(p, M.ext(X, y, z), 0.022); p = smin(p, M.flex(X, y, z), 0.02); p = smin(p, M.interno(X, y, z), 0.03); p = smin(p, cap(X, y, z, [0.138, 0.873, 0.332], [0.14, 0.84, 0.39], 0.027, 0.03), 0.04);
      p = smin(p, ell(X, y, z, [0.122, 0.468, 0.365], [0.015, 0.024, 0.013]), 0.035); p = smin(p, ell(X, y, z, [0.12, 0.452, 0.445], [0.03, 0.036, 0.012]), 0.03); // acessório atrás do joelho e a frente chata
      p = canela(p, X, y, z, 0.1175, 0.402, 0.235, 0.385); p = smin(p, ell(X, y, z, [0.115, 0.186, 0.363], [0.022, 0.024, 0.013]), 0.035); p = smin(p, ell(X, y, z, [0.115, 0.06, 0.449], [0.034, 0.022, 0.02]), 0.02); p = smin(p, casco(X, y, z, 0.115, 0.565, 0.452, 0.0545) + 0.0015, 0.01);
    } d = smin(d, p, 0.05 * ss(0.62, 0.8, y) + 0.004);
  }
  if (z < -0.1) {
    if (y > 0.6) { let c = M.glut(X, y, z); c = smin(c, M.quad(X, y, z), 0.06); c = smin(c, M.tfl(X, y, z), 0.035); c = smin(c, M.bic(X, y, z), 0.028); c = smin(c, M.semi(X, y, z), 0.02); c = smin(c, M.adut(X, y, z), 0.04); c = smin(c, ell(X, y, z, [0.168, 1.302, -0.365], [0.026, 0.022, 0.034]), 0.08); c = smin(c, hypot(X - 0.075, y - 1.115, z + 0.84) - 0.03, 0.05); d = smin(d, c, 0.06);
      d = smin(d, cap(X, y, z, [0.155, 0.93, -0.4], [0.19, 1.03, -0.28], 0.026, 0.012), 0.07); } // prega do flanco até a soldra
    let p = perna(PE_T, X, y, z); if (p < 0.14) {
      p = smin(p, hypot(X - 0.163, y - 0.878, z + 0.432) - 0.036, 0.04); p = smin(p, M.gastro(X, y, z), 0.03); p = smin(p, M.tib(X, y, z), 0.022);
      p = smin(p, cap(X, y, z, [0.122, 0.79, -0.655], [0.114, 0.608, -0.752], 0.014, 0.0135), 0.018); p = smin(p, cap(X, y, z, [0.114, 0.605, -0.75], [0.113, 0.5, -0.738], 0.0165, 0.013), 0.018); p = smax(p, -cap(X, y, z, [0.196, 0.785, -0.645], [0.15, 0.628, -0.721], 0.01, 0.009), 0.035); // Aquiles, ponta do jarrete e o cavado à frente dele
      p = canela(p, X, y, z, 0.1125, -0.7, 0.255, 0.47); p = smin(p, ell(X, y, z, [0.11, 0.2, -0.738], [0.022, 0.025, 0.013]), 0.035); p = smin(p, ell(X, y, z, [0.115, 0.06, -0.651], [0.032, 0.022, 0.02]), 0.02); p = smin(p, casco(X, y, z, 0.115, -0.538, -0.65, 0.0515) + 0.0015, 0.01);
    } d = smin(d, p, 0.06 * ss(0.68, 0.85, y) + 0.004);
  }
  if (z < -0.6 && y > 0.8) { d = smin(d, cap(X, y, z, [0, 1.245, -0.79], [0, 1.2, -0.87], 0.036, 0.03), 0.04); d = smin(d, cap(X, y, z, [0, 1.2, -0.87], [0, 1.0, -0.905], 0.028, 0.015), 0.01); }
  return d;
}
/** Osso na frente, tendões atrás: um sulco de cada lado da canela. */
function canela(d, X, y, z, xc, zc, y0, y1) { if (d > 0.03) return d; return d + 0.0052 * morro(z, zc - 0.019, 0.0085) * ss(y0 - 0.03, y0 + 0.02, y) * ss(y1 + 0.02, y1 - 0.03, y) * ss(0.006, 0.018, abs(X - xc)); }
export function corpo(x, y, z) {
  const X = abs(x); let d = carne(X, y, z);
  if (z > 0.72 && y > 1) { const a = y - NUCA[0], b = z - NUCA[1], s = a * HD[0] + b * HD[1], r = a * HR[0] + b * HR[1]; d = smin(d, cabeca(X, s, r), 0.028); if (y > 1.6) d = smin(d, orelha(X, s, r), 0.014); }
  return d;
}
/** Eixo com passo variável: `L` são [medida, passo relativo]; devolve a medida em função da coordenada da grade. */
function passo(L, n = 4000) {
  const a = L[0][0], z = L[L.length - 1][0], T = tabela(L.map(([v, p]) => [v, p]), 512), U = [0]; for (let i = 0; i < n; i++) U.push(U[i] + (z - a) / n / T(a + (z - a) * (i + 0.5) / n)[1]);
  return { fim: U[n], de: (u) => { if (u <= 0) return a + u; if (u >= U[n]) return z + u - U[n]; let l = 0, r = n; while (r - l > 1) { const m = (l + r) >> 1; U[m] <= u ? (l = m) : (r = m); } return a + (z - a) * (l + (u - U[l]) / (U[r] - U[l])) / n; } };
}
/** A pele inteira, com a grade mais miúda na cabeça e nos pés. */
export function pele(h = 0.0075) {
  const X = passo([[-0.29, 1], [-0.12, 0.95], [-0.09, 0.5], [0.09, 0.5], [0.12, 0.95], [0.29, 1]]), Y = passo([[-0.0137, 0.8], [0.25, 0.9], [0.5, 1], [1.12, 1], [1.22, 0.52], [1.62, 0.45], [1.95, 0.5]]), Z = passo([[-0.95, 1], [0.85, 1], [0.98, 0.52], [1.46, 0.5]]);
  const m = nets((a, b, c) => corpo(X.de(a), Y.de(b), Z.de(c)), [0, 0, 0], [X.fim, Y.fim, Z.fim], h), p = m.pos, e = 0.0011; for (let i = 0; i < p.length; i += 3) { const x = (p[i] = X.de(p[i])), y = (p[i + 1] = Y.de(p[i + 1])), z = (p[i + 2] = Z.de(p[i + 2])), a = corpo(x + e, y, z) - corpo(x - e, y, z), b = corpo(x, y + e, z) - corpo(x, y - e, z), c = corpo(x, y, z + e) - corpo(x, y, z - e), l = hypot(a, b, c) || 1; m.nor[i] = a / l; m.nor[i + 1] = b / l; m.nor[i + 2] = c / l; }
  return m;
}

// ---------- malha ----------
/** Reparte os triângulos pela linha g = 0, sem abrir a malha. Devolve as faces de dentro (g > 0) em `sim` e as outras em `nao`, sobre os mesmos pontos. */
export function reparte(m, faces, g) {
  const val = new Map(), G = (i) => { let v = val.get(i); if (v === undefined) { v = g(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); if (abs(v) < 1e-7) v = 1e-7; val.set(i, v); } return v; }, meio = new Map(), sim = [], nao = [];
  const corte = (a, b) => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let j = meio.get(k); if (j === undefined) { const u = G(a), v = G(b), t = clamp(u / (u - v), 0.02, 0.98); j = m.pos.length / 3; for (let e = 0; e < 3; e++) { m.pos.push(m.pos[a * 3 + e] + (m.pos[b * 3 + e] - m.pos[a * 3 + e]) * t); m.nor.push(m.nor[a * 3 + e] + (m.nor[b * 3 + e] - m.nor[a * 3 + e]) * t); } const l = hypot(...m.nor.slice(-3)) || 1; for (let e = 0; e < 3; e++) m.nor[j * 3 + e] /= l; meio.set(k, j); } return j; };
  for (let i = 0; i < faces.length; i += 3) { const q = [faces[i], faces[i + 1], faces[i + 2]], s = q.map((v) => G(v) > 0), n = s[0] + s[1] + s[2]; if (n === 3) { sim.push(...q); continue; } if (!n) { nao.push(...q); continue; }
    const k = s.findIndex((v) => v === (n === 1)), a = q[k], b = q[(k + 1) % 3], c = q[(k + 2) % 3], ab = corte(a, b), ac = corte(a, c); (n === 1 ? sim : nao).push(a, ab, ac); (n === 1 ? nao : sim).push(ab, b, c, ab, c, ac); }
  return { sim, nao };
}
const vizinhos = (n, idx) => { const S = new Int32Array(n + 1); for (const i of idx) S[i + 1] += 2; for (let i = 0; i < n; i++) S[i + 1] += S[i]; const A = new Int32Array(S[n]), c = S.slice(); for (let i = 0; i < idx.length; i += 3) for (let e = 0; e < 3; e++) { const v = idx[i + e]; A[c[v]++] = idx[i + (e + 1) % 3]; A[c[v]++] = idx[i + (e + 2) % 3]; } return { S, A }; };

// ---------- pesos ----------
const seg2 = (y, z, a, b) => { const u = b[0] - a[0], w = b[1] - a[1], t = clamp(((y - a[0]) * u + (z - a[1]) * w) / (u * u + w * w)); return hypot(y - a[0] - u * t, z - a[1] - w * t); };
/** Peso do tronco ao longo da coluna. */
export function coluna(W, k, z) { const p = ss(-0.2, 0.24, z), b = ss(-0.1, -0.5, z); W[O.PEITO] += k * p; W[O.BACIA] += k * b; W[O.LOMBO] += k * max(0, 1 - p - b); }
/** Quanto a pele e os fios da raiz da cauda já seguem o sabugo, medido ao longo dele: os dois usam a mesma conta para não se soltarem quando a cauda sobe. */
const saida = (y, z, a = -0.01, b = 0.11) => ss(a, b, (1.26 - y) * 0.933 + (-0.8 - z) * 0.359);
/** Primeira conta dos pesos, ponto a ponto; `amacia` depois espalha as fronteiras largas pela própria pele. Devolve quanto espalhar. */
function pesoBruto(W, x, y, z) {
  const X = abs(x), e = x > 0 ? 1 : 0, mao = O.ESCAPULA + e * 5, pe = O.COXA + e * 4; let solta = 0.6;
  const s = (y - NUCA[0]) * HD[0] + (z - NUCA[1]) * HD[1], r = (y - NUCA[0]) * HR[0] + (z - NUCA[1]) * HR[1];
  if (z > 0.45 && y > 0.98) { // pescoço e cabeça
    const [t, v] = noPescoco(y, z), dn = z > 0.7 && y > 1.15 ? pescoco(X, y, z) : -1, dc = z > 0.7 && y > 1.15 ? cabeca(X, s, r) : 1, c = ss(-0.012, 0.03, dn - dc) * ss(-0.1, 0.02, s), ini = -0.12 + 0.34 * clamp(v / 0.24), a = ss(ini, ini + 0.32, t), b = ss(0.3, 0.72, t), h = -(s - ORB[1]) * 0.97 - (r - ORB[2]) * 0.12;
    if (y > 1.68 && h > -0.004) { const o = ss(-0.004, 0.068, h) * ss(0.012, 0.003, orelha(X, s, r)); if (o > 0) { W[O.ORELHA + e] = o; W[O.CABECA] = 1 - o; return 0.12; } }
    const j = s > 0.53 ? BOCA(s, abs(x)) : 0.0985 + (0.53 - s) * 0.3, f = ss(0.55, 0.5, s) * 0.014, q = ss(j - 0.001 - f - 0.03 * ss(0.5, 0.3, s), j + 0.001 + f + 0.05 * ss(0.5, 0.3, s), r) * ss(0.16, 0.4, s); W[O.QUEIXO] = c * q; W[O.CABECA] = c * (1 - q);
    W[O.PESC2] = (1 - c) * a * b; W[O.PESC1] = (1 - c) * a * (1 - b); if (a < 1) { const m = ombro(W, mao, X, y, z, (1 - c) * (1 - a)); coluna(W, m, z); } return s > 0.12 && c > 0.999 ? 0 : 0.25;
  }
  if (z > 0.08) { // mão
    const el = y - 0.835 - (0.405 - z) * 0.55, f = ss(0.075, -0.075, el) * ss(0.24, 0.32, z), chao = y < 0.62 ? 1 : ss(0.03, 0.08, X); let k = 1; if (f > 0 && y < 1) { const w = f * chao; k -= w; const c = ss(0.485, 0.405, y), b = ss(0.212, 0.158, y - (z - 0.405) * 0.35); W[mao + 2] += w * (1 - c); W[mao + 3] += w * c * (1 - b); W[mao + 4] += w * c * b; solta = 0.7 * ss(0.68, 0.78, y); }
    if (k > 0) { const m = ombro(W, mao, X, y, z, k); coluna(W, m, z); } if (z < 0.31 && z > 0.08) escorrega(W, 1 - 0.75 * ss(0.31, 0.25, z), z); return solta;
  }
  // garupa e pé
  if (z < -0.8 && X < 0.05 && y < 1.26) { const t = seg2(y, z, [1.24, -0.8], [1, -0.9]); if (t < 0.06 && (y < 1.17 || z < -0.86)) { const q = saida(y, z); W[O.RABO1] = q; W[O.BACIA] = 1 - q; return 0.3; } }
  const alto = ss(1.33, 1.06, y - (z + 0.62) * 0.35 + 0.45 * max(0, -0.74 - z)), perto = ss(-0.27, -0.42, z - (1.05 - y) * 0.35), dentro = y < 0.62 ? 1 : ss(0.01, 0.08, X), w = alto * perto * dentro * (1 - 0.03 * ss(0.8, 0.9, y)), g = ss(0.965, 0.785, y - (z + 0.55) * 0.12), ej = (0.555 - y) * 0.956 + (-0.69 - z) * 0.29 + 0.9 * max(0, -0.72 - z), c = ss(-0.045, 0.045, ej), b = ss(0.227, 0.173, y - (z + 0.695) * 0.35);
  W[pe] += w * (1 - g); W[pe + 1] += w * g * (1 - c); W[pe + 2] += w * g * c * (1 - b); W[pe + 3] += w * g * c * b; if (w < 1) coluna(W, 1 - w, z); return y < 0.8 ? 0.7 * ss(0.66, 0.78, y) : 0.7;
}
/** A pele do ombro desliza: a escápula e o braço levam só parte dela. Devolve o que sobra para o tronco. */
function ombro(W, m, X, y, z, k) {
  const l = ss(0.02, 0.1, X) * ss(0.16, 0.31, z), a = 0.72 * ss(0.2, 0.05, seg2(y, z, [1.36, 0.42], [1.04, 0.61])) * l, b = 0.92 * ss(0.16, 0.04, seg2(y, z, [1.02, 0.6], [0.85, 0.42])) * l, t = max(1, a + b); W[m] += k * a / t; W[m + 1] += k * b / t; return k * max(0, 1 - (a + b) / t);
}
/** Quanto a pele deste lugar precisa ceder: 1 no fundo das dobras entre as patas e o tronco. */
const bolha = (X, y, z, c, r) => ss(1, 0.45, hypot((X - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]));
const dobra = (X, y, z) => max(bolha(X, y, z, [0.03, 0.85, 0.4], [0.13, 0.13, 0.26]), bolha(X, y, z, [0.02, 1.0, 0.64], [0.13, 0.15, 0.13]), bolha(X, y, z, [0.05, 0.9, -0.42], [0.15, 0.15, 0.27]), bolha(X, y, z, [0, 1.03, -0.75], [0.13, 0.17, 0.12]));
/** Pesos da pele: conta bruta e difusão ao longo da superfície, que não salta de uma perna para a outra. */
export function pesosPele(m, voltas = 170, dobras = 420) {
  const n = m.pos.length / 3, W = new Float32Array(n * NO), L = new Float32Array(n), w = new Float32Array(NO), { S, A } = vizinhos(n, m.idx);
  for (let i = 0; i < n; i++) { w.fill(0); L[i] = pesoBruto(w, m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); let t = 0; for (const v of w) t += v; for (let q = 0; q < NO; q++) W[i * NO + q] = w[q] / t; }
  const usa = Array.from({ length: n }, (_, i) => i).filter((i) => L[i] > 0.01), canal = Array.from({ length: NO }, (_, q) => q).filter((q) => q < 5 || (q >= O.ESCAPULA && q < O.ESTRIBO && ((q - O.ESCAPULA) % 5 < 3 || q >= O.COXA)) || q === O.CABECA || q === O.RABO1), U = new Float32Array(usa.length);
  for (const q of canal) { const C = new Float32Array(n); let tem = 0; for (let i = 0; i < n; i++) if ((C[i] = W[i * NO + q]) > 0) tem = 1; if (!tem) continue; for (let k = 0; k < voltas; k++) { for (let u = 0; u < usa.length; u++) { const i = usa[u]; let t = 0; for (let a = S[i]; a < S[i + 1]; a++) t += C[A[a]]; U[u] = C[i] + (t / (S[i + 1] - S[i]) - C[i]) * L[i]; } for (let u = 0; u < usa.length; u++) C[usa[u]] = U[u]; } for (let i = 0; i < n; i++) W[i * NO + q] = C[i]; }
  { // onde a pele dobra sobre si mesma, axila, virilha e períneo, a passagem precisa ser mais larga
    const F = new Float32Array(n), Z = []; for (let i = 0; i < n; i++) if ((F[i] = dobra(abs(m.pos[i * 3]), m.pos[i * 3 + 1], m.pos[i * 3 + 2])) > 0.02) Z.push(i); const T = new Float32Array(Z.length);
    for (const q of canal) { const C = new Float32Array(n); for (let i = 0; i < n; i++) C[i] = W[i * NO + q]; for (let k = 0; k < dobras; k++) { for (let u = 0; u < Z.length; u++) { const i = Z[u]; let t = 0; for (let a = S[i]; a < S[i + 1]; a++) t += C[A[a]]; T[u] = C[i] + (t / (S[i + 1] - S[i]) - C[i]) * F[i]; } for (let u = 0; u < Z.length; u++) C[Z[u]] = T[u]; } for (const i of Z) W[i * NO + q] = C[i]; } }
  for (let i = 0; i < n; i++) { const q = Array.from(W.subarray(i * NO, i * NO + NO), (v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, 4), t = q[0][0] + q[1][0] + q[2][0] + q[3][0]; for (let k = 0; k < NO; k++) W[i * NO + k] = 0; for (const [v, k] of q) W[i * NO + k] = v / t; }
  return W;
}

// ---------- crina, topete, cauda e machinhos ----------
const grad = (f, p, e = 0.004) => V.unit([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]);
/** Sorteio com semente: o assado sai sempre igual. */
const sorte = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Mecha que escorre pela pele: sai de `p` rumo a `dir(u, p)`, sempre `alto(u)` acima de `f`. */
function escorre(f, p, dir, L, alto, n = 9, solta = false) { const P = [p]; for (let i = 1; i <= n; i++) { const u = i / n, g = grad(f, p); let d = V.unit(dir(u, p)); const s = V.dot(d, g); if (s < 0) d = V.unit(V.sub(d, V.mul(g, s * 0.95))); p = V.add(p, d, L / n); for (let k = 0; k < 2; k++) { const h = f(...p), a = alto(u); if (h < a || (!solta && h < a + 0.012)) p = V.add(p, grad(f, p), a - h); } P.push(p); } return P; }
/** Campo de muitas mechas: cada uma é uma linha de cápsulas achatadas pela vizinhança. Guarda também qual mecha está mais perto e onde. */
function feixe(M, k) {
  const c = 0.05, H = new Map(), key = (a, b, d) => (a + 200) * 1048576 + (b + 200) * 1024 + d + 200; M.forEach((m, j) => { for (let i = 0; i < m.P.length - 1; i++) { const a = m.P[i], b = m.P[i + 1], n = m.P.length - 1, r1 = m.raio(i / n), r2 = m.raio((i + 1) / n), q = [a, b, r1, r2, j, i / n, 1 / n], lo = [0, 1, 2].map((e) => floor((min(a[e], b[e]) - 0.055) / c)), hi = [0, 1, 2].map((e) => floor((max(a[e], b[e]) + 0.055) / c)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const s = key(x, y, z); let L = H.get(s); if (!L) H.set(s, (L = [])); L.push(q); } } });
  const f = (x, y, z) => { const L = H.get(key(floor(x / c), floor(y / c), floor(z / c))); let d = 0.05; if (L) for (const q of L) { const a = q[0], b = q[1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], t = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)), h = hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (q[2] + (q[3] - q[2]) * t); d = d === 0.05 ? min(d, h) : smin(d, h, k); } return d; };
  f.onde = (x, y, z) => { const L = H.get(key(floor(x / c), floor(y / c), floor(z / c))); let d = 9, u = 0, j = 0; if (L) for (const q of L) { const a = q[0], b = q[1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], t = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)), h = hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (q[2] + (q[3] - q[2]) * t); if (h < d) { d = h; u = q[5] + q[6] * t; j = q[4]; } } return [j, u]; }; return f;
}
const fuso = (r0, r1, a = 0.3, r2 = 0.0022) => (u) => u < a ? r0 + (r1 - r0) * ss(0, a, u) : r1 + (r2 - r1) * pow((u - a) / (1 - a), 1.6);
/** Ponto da crista do pescoço. */
const crista = (t) => { const a = EIXO[0], b = EIXO[1], u = b[0] - a[0], w = b[1] - a[1], l = hypot(u, w); let v = COLO(clamp(t, 0, 1))[2]; const p = (h) => [0, a[0] + u * t + w / l * h, a[1] + w * t - u / l * h]; for (let i = 0; i < 12; i++) v -= corpo(...p(v)); return p(v); };
export function mechas() {
  const R = sorte(7), crina = [], cauda = [], macho = [], N = 84;
  for (let i = 0; i < N; i++) { // crina: cai para a direita, com franja irregular
    const cima = i % 2, q = floor(i / 2) / (N / 2 - 1), t = 0.03 + 0.92 * q + (R() - 0.5) * 0.02, L = (0.17 + 0.15 * pow(sin(PI * clamp(q * 0.86 + 0.1)), 0.8)) * (cima ? 0.6 + 0.45 * R() : 0.86 + 0.26 * R()), c = crista(t), pe = (R() - 0.5) * 0.3 - 0.06, abre = 0.003 + 0.009 * R() + 0.007 * cima, fase = R() * 6;
    crina.push({ P: escorre(corpo, V.add(c, [-0.006, 0.004, 0]), (u) => [0.9 - u * 0.9, 0.32 - u * 2.6, pe + 0.16 * sin(u * 5 + fase)], L, (u) => 0.004 + 0.006 * cima + abre * ss(0.15, 0.9, u) + 0.003 * sin(u * 6 + fase * 2), 11), raio: fuso(0.0095, 0.0098 + 0.0035 * R(), 0.3), solto: 1, tom: 0.32 + 0.32 * R() });
  }
  crina.push({ P: Array.from({ length: 15 }, (_, i) => V.add(crista(0.02 + 0.95 * i / 14), [0, -0.004, 0])), raio: (u) => 0.009 + 0.004 * sin(PI * u), solto: 0, tom: 0.4 });
  for (let i = 0; i < 17; i++) { // topete, entre as orelhas até perto dos olhos
    const a = (i - 8) / 8, p = daCabeca(a * 0.024, -0.028 + 0.01 * abs(a), 0.028), L = 0.19 + 0.07 * R() - 0.05 * abs(a); crina.push({ P: escorre(corpo, p, (u) => { const d = 0.13 * a + 0.1 * sin(i * 2.4) + 0.06; return [d, HD[0] * (1 + u) - HR[0] * 0.1, HD[1] - HR[1] * 0.1]; }, L, (u) => 0.006 + 0.004 * (i % 2) + 0.004 * u, 9), raio: fuso(0.0065, 0.008, 0.3), solto: 0.8, tom: 0.32 + 0.32 * R() });
  }
  const eixo = tabela([[0, 1.238, -0.845], [0.1, 1.15, -0.905], [0.3, 0.97, -0.925], [0.55, 0.74, -0.935], [0.8, 0.52, -0.925], [1, 0.36, -0.915]]), larg = tabela([[0, 0.012], [0.07, 0.026], [0.16, 0.042], [0.35, 0.056], [0.55, 0.066], [0.75, 0.056], [1, 0.014]]);
  for (let i = 0; i < 70; i++) { // cauda: mechas que nascem ao longo do sabugo e se juntam na ponta
    const miolo = i < 14, a = i * 2.39996, u0 = miolo ? 0.04 + 0.2 * R() : 0.015 + 0.28 * pow((i - 14) / 56, 1.4), u1 = 0.7 + 0.26 * R(), fora = miolo ? 0.45 : 0.88 + 0.26 * R(), on = R() * 6, P = []; for (let k = 0; k <= 11; k++) { const u = u0 + (u1 - u0) * k / 11, e = eixo(u), cy = e[1], cz = e[2], w = larg(u)[1] * fora * (0.55 + 0.45 * ss(0, 0.3, k / 11)), g = a + 0.3 * sin(u * 5 + on); P.push([cos(g) * w * 1.05 + 0.008 * sin(u * 9 + on), cy + 0.006 * sin(on), cz + sin(g) * w * 0.8]); } cauda.push({ P, raio: fuso(0.0105, 0.0125 + 0.004 * R(), 0.4), solto: 1, tom: 0.3 + 0.34 * R() });
  }
  for (const [xc, y, z] of [[0.115, 0.192, 0.351], [0.11, 0.205, -0.75]]) for (const l of [-1, 1]) for (let i = 0; i < 7; i++) { const a = (i - 3) / 3, p = [l * xc + a * 0.02, y + 0.016 - 0.008 * abs(a), z + 0.008 + 0.009 * a * a]; macho.push({ P: escorre(corpo, p, (u) => [-a * 0.1, -1, 0.05 + 0.5 * u], 0.058 + 0.014 * R() - 0.012 * abs(a), () => -0.0005, 7, true), raio: fuso(0.0044, 0.0054, 0.4, 0.0012), solto: 0.25, tom: 0.36 + 0.2 * R() }); }
  return { crina, cauda, macho };
}
/** Os pelos compridos viram uma superfície só por região. Devolve peças com tom e soltura por ponto. */
/** Tira os farelos: pontas de mecha que a grade soltou do resto. */
function inteiros(m, minimo = 160) { const n = m.pos.length / 3, pai = Int32Array.from({ length: n }, (_, i) => i), raiz = (i) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }; for (let i = 0; i < m.idx.length; i += 3) { const a = raiz(m.idx[i]); pai[raiz(m.idx[i + 1])] = a; pai[raiz(m.idx[i + 2])] = a; } const c = new Int32Array(n); for (let i = 0; i < m.idx.length; i += 3) c[raiz(m.idx[i])]++; const idx = []; for (let i = 0; i < m.idx.length; i += 3) if (c[raiz(m.idx[i])] >= minimo) idx.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]); return { ...m, idx }; }
export function pelos(h = 0.005) {
  const { crina, cauda, macho } = mechas(), Q = [], faz = (nome, M, k, lo, hi, h, alvo) => { const f0 = feixe(M, k), f = Object.assign((x, y, z) => { const d = f0(x, y, z); return d < 0.02 ? d - 0.0011 * noise(x * 150, y * 16, z * 150) : d; }, { onde: f0.onde }), m = inteiros(nets(f, lo, hi, h)), n = m.pos.length / 3, col = [], solto = [], id = []; for (let i = 0; i < n; i++) { const [j, u] = f.onde(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), t = clamp(M[j].tom * (0.72 + 0.28 * ss(0, 0.3, u) + 0.22 * ss(0.5, 1, u))); col.push(t, t, t); solto.push(M[j].solto * pow(u, 1.5)); id.push(j); } Q.push({ nome, tipo: TIPO.crina, ...m, col, solto, id, alvo }); };
  const caixa = (M, g = 0.03) => [0, 1].map((s) => [0, 1, 2].map((e) => (s ? 1 : -1) * max(...M.flatMap((m) => m.P.map((p) => (s ? 1 : -1) * p[e]))) + (s ? g : -g)));
  faz("crina", crina, 0.005, ...caixa(crina), h, 0); faz("cauda", cauda, 0.006, ...caixa(cauda), h * 1.1, 1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const M = macho.filter((m) => m.P[0][0] * sx > 0 && m.P[0][2] * sz > 0); faz("machinho", M, 0.006, ...caixa(M, 0.02), 0.0034, 2); const q = Q[Q.length - 1]; q.tipo = TIPO.pelo; for (let i = 0; i < q.pos.length; i += 3) { const c = mascara(q.pos[i], q.pos[i + 1], q.pos[i + 2], q.nor[i], q.nor[i + 1], q.nor[i + 2]); for (let e = 0; e < 3; e++) q.col[i + e] = c[e]; } }
  return Q;
}

// ---------- arreio ----------
const COR = { azul: 0x22335a, vivo: 0x8e2420, sola: 0x4a2c1a, solaE: 0x332014, claro: 0x6e4526, ferro: 0x4c4b49, latao: 0xa9813a, la: 0xcfc3a6, capote: 0x46505f };
/** Assento da sela no repouso, ao centro, e a meia largura do pelego ali, um palmo abaixo do assento. */
export const SELA = [0, 1.474, 0.02], SELA_LARGURA = 0.44;
const caixa2 = (z, y, z0, z1, y0, y1, r) => { const a = max(z0 - z, z - z1) + r, b = max(y0 - y, y - y1) + r; return hypot(max(a, 0), max(b, 0)) + min(0, max(a, b)) - r; };
/** Baixo do xairel: reto na frente, em ponta arredondada atrás. */
const doXairel = (z, y) => caixa2(z, y, -0.405, 0.265, 1.005 - 0.02 * ss(0, -0.36, z), 9, 0.075);
const onda = (x, y, z) => 0.0035 * sin(z * 34 + 1.5 * noise(3, y * 4, z * 5) + (x > 0 ? 2 : 0)) * ss(1.18, 1.0, y);
const xairelF = (x, y, z) => corpo(x, y, z) - 0.0125 - onda(x, y, z);
const xairel = (x, y, z) => { const c = corpo(x, y, z); return smax(max(c - 0.0125 - onda(x, y, z), -0.007 - c), doXairel(z, y), 0.004); };
const doCarona = (z, y) => caixa2(z, y, -0.27, 0.19, 1.13, 9, 0.05);
const carona = (x, y, z) => smax(max(xairelF(x, y, z) - 0.006, -xairelF(x, y, z) - 0.009), doCarona(z, y), 0.003);
const arco = (P, r0, r1) => (x, y, z) => { let d = 9; const X = abs(x); for (let i = 0; i < P.length - 1; i++) d = min(d, cap(X, y, z, P[i], P[i + 1], r0 + (r1 - r0) * i / (P.length - 1), r0 + (r1 - r0) * (i + 1) / (P.length - 1))); return d; };
const CAB_F = arco([[0, 1.497, 0.205], [0.035, 1.489, 0.204], [0.075, 1.458, 0.202], [0.115, 1.41, 0.2], [0.155, 1.345, 0.198], [0.18, 1.28, 0.196]], 0.021, 0.014), CAB_T = arco([[0, 1.487, -0.215], [0.05, 1.481, -0.213], [0.1, 1.455, -0.208], [0.145, 1.41, -0.2], [0.175, 1.35, -0.19]], 0.02, 0.013);
const lombilho = (x, y, z) => { const c = corpo(x, y, z), T = 0.02 + 0.06 * ss(1.17, 1.31, y); let d = smax(max(c - T, 0.012 - c), caixa2(z, y, -0.215, 0.2, 1.17, 9, 0.04), 0.012); d = smin(d, CAB_F(x, y, z), 0.028); return smin(d, CAB_T(x, y, z), 0.028); };
const PELEGO = (x, y, z) => corpo(x, y, z) - 0.05 - 0.065 * ss(1.2, 1.34, y); // face de cima do pelego sem os tufos
const doPelego = (x, y, z) => caixa2(z + 0.008 * sin(y * 40 + x * 9), y + 0.01 * sin(z * 45), -0.195, 0.178, 1.1, 9, 0.09);
const pelegoLiso = (x, y, z) => smax(max(PELEGO(x, y, z), 0.012 - corpo(x, y, z)), doPelego(x, y, z), 0.035);
const pelego = (x, y, z) => { const d = pelegoLiso(x, y, z); return d > 0.03 ? d : d - 0.0034 * noise(x * 40, y * 34, z * 40) - 0.0012 * noise(x * 95, y * 60, z * 95) + 0.016 * ss(0.05, 0.033, abs(z - 0.045)); }; // a sobrecincha aperta a lã
const rolo = (x, y, z) => { // capote enrolado: cai um pouco nas pontas e afunda sob as três correias
  const X = abs(x), q = min(X, 0.27), cy = 1.4795 - 0.95 * q * q, cz = -0.345 + 0.12 * q * q, a = Math.atan2(y - cy, z - cz), r = 0.066 - 0.007 * morro(X, 0.165, 0.016) - 0.007 * morro(X, 0, 0.016) + 0.0022 * sin(a * 3 + X * 26) + 0.0015 * noise(x * 40, y * 20, z * 20), p = hypot(y - cy, z - cz), c = 1 / sqrt(1 + (1.9 * q) ** 2); let d = (p - r) * c; d = smax(d, X - 0.275, 0.014); if (X > 0.25) d += 0.003 * morro((p - a * 0.0034 - 0.0107) % 0.0214 - 0.0107, 0, 0.0028); return d; };
/** Tudo o que cobre o pelo: por onde passam as correias de fora. */
const vestido = (x, y, z) => { let d = corpo(x, y, z); if (z < 0.32 && z > -0.5 && y > 0.9) { d = min(d, xairel(x, y, z)); if (z > -0.32) d = min(d, carona(x, y, z)); } return d; };
const selado = (x, y, z) => min(vestido(x, y, z), z > -0.3 && z < 0.3 && y > 1.05 ? min(lombilho(x, y, z), pelegoLiso(x, y, z) + 0.011) : 9);

/** Assenta uma linha de pontos sobre o campo `f`, a `alto` dela, com passo regular; devolve ponto, normal e largura para `fita`. */
function assenta(f, P, n, alto = 0.002, fechado = false) {
  const N = P.length, at = (u) => { const q = fechado ? u * N : u * (N - 1), i = fechado ? floor(q) : min(N - 2, floor(q)), t = q - i, g = (k) => fechado ? P[(k + N) % N] : P[clamp(k, 0, N - 1)], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return [0, 1, 2].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t)); };
  const M = 160, Q = [], S = [0]; for (let i = 0; i <= M; i++) { let p = at(i / M * (fechado ? 0.999999 : 1)); for (let k = 0; k < 5; k++) p = V.add(p, grad(f, p), (alto - f(...p)) * 0.9); Q.push(p); if (i) S.push(S[i - 1] + V.len(V.sub(p, Q[i - 1]))); }
  const m = fechado ? n : n - 1, R = []; for (let k = 0, i = 0; k < n; k++) { const s = S[M] * k / m; while (i < M - 1 && S[i + 1] < s) i++; let p = V.mix(Q[i], Q[i + 1], clamp((s - S[i]) / (S[i + 1] - S[i] || 1))); p = V.add(p, grad(f, p), (alto - f(...p)) * 0.9); R.push(p); }
  return R.map((p, i) => { const a = R[fechado ? (i + n - 1) % n : max(0, i - 1)], b = R[fechado ? (i + 1) % n : min(n - 1, i + 1)], t = V.unit(V.sub(b, a)), g = grad(f, p, 0.007), w = V.unit(V.cross(t, g)); return { p, n: V.unit(V.cross(w, t)), w }; });
}
/** Correia de couro com espessura: face de cima e as duas bordas; de longe, só a face. */
function fita(R, larg, esp, { fechado = false, so = false, cor, tipo = TIPO.couro } = {}) {
  const pos = [], nor = [], col = [], idx = [], n = R.length, c = lin(cor ?? COR.sola), L = typeof larg === "function" ? larg : () => larg, F = so ? [[-0.5, 1, 0.5, 1, 0]] : [[-0.5, 0, -0.45, 1, -1], [-0.45, 1, 0.45, 1, 0], [0.45, 1, 0.5, 0, 1]];
  R.forEach(({ p, n: N, w }, i) => { for (const [a, h, b, g, l] of F) for (const [s, q] of [[a, h], [b, g]]) { const W = L(i / (n - 1)); pos.push(...V.add(V.add(p, w, s * W), N, q * esp)); nor.push(...(l ? V.unit(V.add(V.mul(w, l), N, 0.5)) : N)); const k = l ? 0.62 : 0.92 + 0.16 * noise(i * 0.7, s * 3, W * 900); col.push(c[0] * k, c[1] * k, c[2] * k); } });
  const k = F.length * 2; for (let i = 0; i < (fechado ? n : n - 1); i++) for (let f = 0; f < F.length; f++) { const a = i * k + f * 2, b = ((i + 1) % n) * k + f * 2; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  { const [a, b, d] = [idx[0], idx[1], idx[2]].map((i) => pos.slice(i * 3, i * 3 + 3)); if (V.dot(V.cross(V.sub(b, a), V.sub(d, a)), nor.slice(idx[0] * 3, idx[0] * 3 + 3)) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; }
  return { tipo, pos, nor, col, idx };
}
/** Vergalhão ao longo de uma linha: ferros, argolas, arcos. `r` pode variar. */
function vara(P, r, seg, { fechado = false, cor, tipo = TIPO.ferro, chato = 1, tampas = true } = {}) {
  const n = P.length, pos = [], nor = [], col = [], idx = [], c = lin(cor ?? COR.ferro), rr = typeof r === "function" ? r : () => r; let x = null; P.forEach((p, i) => { const a = P[fechado ? (i + n - 1) % n : max(0, i - 1)], b = P[fechado ? (i + 1) % n : min(n - 1, i + 1)], t = V.unit(V.sub(b, a)); x = V.unit(V.sub(x ?? (abs(t[0]) > 0.8 ? [0, 1, 0] : [1, 0, 0]), V.mul(t, V.dot(x ?? (abs(t[0]) > 0.8 ? [0, 1, 0] : [1, 0, 0]), t)))); const z = V.cross(t, x), R = rr(i / (n - 1)); for (let k = 0; k < seg; k++) { const u = k / seg * 2 * PI, v = V.add(V.mul(x, cos(u) * chato), z, sin(u)); pos.push(...V.add(p, v, R)); nor.push(...V.unit(V.add(V.mul(x, cos(u)), z, sin(u) * chato))); col.push(...c); } });
  for (let i = 0; i < (fechado ? n : n - 1); i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg, d = ((i + 1) % n) * seg + k, e = ((i + 1) % n) * seg + (k + 1) % seg; idx.push(a, b, d, b, e, d); }
  if (!fechado && tampas) for (const s of [0, n - 1]) for (let k = 1; k < seg - 1; k++) s ? idx.push(s * seg, s * seg + k, s * seg + k + 1) : idx.push(0, k + 1, k);
  return { tipo, pos, nor, col, idx };
}
const roda = (c, u, v, r, n) => Array.from({ length: n }, (_, i) => V.add(V.add(c, u, cos(i / n * 2 * PI) * r), v, sin(i / n * 2 * PI) * r));
const lin = (c) => { const f = (v) => v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); return [f(((c >> 16) & 255) / 255), f(((c >> 8) & 255) / 255), f((c & 255) / 255)]; };
const espelha = (g) => { const pos = g.pos.slice(), nor = g.nor.slice(), idx = g.idx.slice(); for (let i = 0; i < pos.length; i += 3) { pos[i] *= -1; nor[i] *= -1; } for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; return { ...g, pos, nor, idx }; };

/** Peças cheias do arreio, em malha fina, para o assador reduzir: xairel, carona, lombilho, pelego e capote. */
export function arreioCheio(h = 0.0085) {
  const Q = [], faz = (nome, tipo, f, lo, hi, h, cor, esconde) => { const m = nets(f, lo, hi, h), I = []; for (let i = 0; i < m.idx.length; i += 3) { const c = [0, 1, 2].map((e) => (m.pos[m.idx[i] * 3 + e] + m.pos[m.idx[i + 1] * 3 + e] + m.pos[m.idx[i + 2] * 3 + e]) / 3), n = [0, 1, 2].map((e) => m.nor[m.idx[i] * 3 + e]); if (!esconde(c, n)) I.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]); } m.idx = I; const n = m.pos.length / 3, P = []; for (let i = 0; i < n; i++) P.push(...cor(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2])); Q.push({ nome, tipo, ...m, col: P }); return Q[Q.length - 1]; };
  const A = lin(COR.azul), Vv = lin(COR.vivo), S = lin(COR.sola), Cl = lin(COR.claro), La = lin(COR.la), Cp = lin(COR.capote), k3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const x = faz("xairel", TIPO.pano, xairel, [-0.27, 0.92, -0.46], [0.27, 1.46, 0.3], h, (x, y, z) => k3(A, (0.95 + 0.2 * noise(x * 30, y * 30, z * 30)) * (1 - 0.5 * exp(-max(0, min(rolo(x, y, z), pelegoLiso(x, y, z), carona(x, y, z) + 0.008)) / 0.02))), (c) => corpo(...c) < -0.004 || (doCarona(c[2], c[1]) < -0.05 && c[1] > 1.15));
  const faixa = (x, y, z) => 0.0105 - abs(doXairel(z, y) + 0.027); const { sim, nao } = reparte(x, x.idx, faixa); while (x.col.length < x.pos.length) { const i = x.col.length / 3; x.col.push(...k3(A, 0.95 + 0.05 * (i % 2))); } x.partes = [{ idx: nao, cor: null }, { idx: sim, cor: Vv }];
  faz("carona", TIPO.couro, carona, [-0.27, 1.08, -0.3], [0.27, 1.44, 0.22], h, (x, y, z) => k3(S, 0.95 + 0.25 * noise(x * 25, y * 25, z * 25) - 0.3 * ss(-0.012, -0.004, doCarona(z, y))), (c) => xairelF(...c) < -0.005 || (doPelego(...c) < -0.05 && c[1] > 1.2));
  faz("lombilho", TIPO.couro, lombilho, [-0.27, 1.12, -0.26], [0.27, 1.54, 0.25], h * 0.9, (x, y, z) => k3(Cl, 0.85 + 0.25 * noise(x * 20, y * 20, z * 20) + 0.25 * ss(1.44, 1.5, y)), (c) => corpo(...c) < 0.018 || (pelegoLiso(...c) < -0.012));
  faz("pelego", TIPO.pelego, pelego, [-0.31, 1.06, -0.24], [0.31, 1.53, 0.23], h * 0.9, (x, y, z) => { const d = pelegoLiso(x, y, z), e = 0.17 * noise(x * 46, y * 40, z * 46); return k3(La, clamp(0.82 + 16 * (d + 0.002) + e, 0.6, 1)); }, (c) => corpo(...c) < 0.0165 || lombilho(...c) < -0.006);
  faz("capote", TIPO.pano, rolo, [-0.3, 1.3, -0.44], [0.3, 1.56, -0.25], h * 0.95, (x, y, z) => k3(Cp, 0.92 + 0.3 * noise(x * 26, y * 26, z * 26)), () => false);
  // de longe: as correias pintadas na própria lã e no próprio capote, e sela e pelego num volume só
  const P = Q.find((q) => q.nome === "pelego"), R = Q.find((q) => q.nome === "capote"), So = lin(COR.sola), pinta = (q, g) => { const n = q.idx, r = reparte(q, n, g); while (q.col.length < q.pos.length) q.col.push(...q.col.slice(-3)); return [{ idx: r.nao, cor: null }, { idx: r.sim, cor: So, tipo: TIPO.couro }]; };
  P.longe = pinta(P, faixaSobre); R.longe = pinta(R, (x) => 0.013 - min(abs(x), abs(abs(x) - 0.165)));
  const sl = faz("sela", TIPO.pelego, (x, y, z) => min(selaCheia(x, y, z), lombilhoCheio(x, y, z)), [-0.31, 1.05, -0.26], [0.31, 1.54, 0.26], h * 1.2, () => k3(La, 0.86), (c) => corpo(...c) < -0.004), a = reparte(sl, sl.idx, (x, y, z) => selaCheia(x, y, z) - lombilhoCheio(x, y, z) - 0.002), b = reparte(sl, a.nao, faixaSobre); while (sl.col.length < sl.pos.length) sl.col.push(...k3(La, 0.86)); sl.longe = [{ idx: b.nao, cor: null }, { idx: a.sim, cor: Cl, tipo: TIPO.couro }, { idx: b.sim, cor: So, tipo: TIPO.couro }];
  return Q;
}
const faixaSobre = (x, y, z) => 0.036 - abs(z - 0.045 - (y - 1.12) * 0.03);
const selaCheia = (x, y, z) => smax(max(PELEGO(x, y, z), -0.012 - corpo(x, y, z)), doPelego(x, y, z), 0.035);
const lombilhoCheio = (x, y, z) => { const c = corpo(x, y, z); let d = smax(max(c - 0.02 - 0.06 * ss(1.17, 1.31, y), -0.012 - c), caixa2(z, y, -0.215, 0.2, 1.17, 9, 0.04), 0.012); d = smin(d, CAB_F(x, y, z), 0.028); return smin(d, CAB_T(x, y, z), 0.028); };
/** Xairel ralo, em poucos quadros assentados sobre o pelo, com o vivo no próprio desenho dos quadros. */
export function xairelRalo() {
  const Lz = [0.265, 0.2485, 0.23, 0.09, -0.07, -0.22, -0.37, -0.3885, -0.405], Lu = [-1, -0.968, -0.93, -0.72, -0.4, 0, 0.4, 0.72, 0.93, 0.968, 1], m = { nome: "xairel", tipo: TIPO.pano, pos: [], nor: [], col: [], idx: [] }, A = lin(COR.azul), Vv = lin(COR.vivo), f = (x, y, z) => xairelF(x, y, z), cy = 1.13;
  const G = Lz.map((z, i) => { const fundo = 1.005 - 0.02 * ss(0, -0.36, z) + (i === 0 || i === Lz.length - 1 ? 0.03 : 0), ponto = (a) => { const d = [sin(a), cos(a), 0], h = trace(f, V.add([0, cy, z], d, 0.5), V.mul(d, -1), 0.5); return h ?? [0, cy, z]; }; let lo = 0.5, hi = 2.6; for (let k = 0; k < 18; k++) { const c = (lo + hi) / 2; ponto(c)[1] > fundo ? (lo = c) : (hi = c); } return Lu.map((u) => { const p = ponto(u * lo); return { p, n: grad(f, p, 0.01) }; }); });
  for (let i = 0; i < Lz.length - 1; i++) for (let j = 0; j < Lu.length - 1; j++) { const bi = min(i, Lz.length - 2 - i), bj = min(j, Lu.length - 2 - j), verm = (bi === 1 && bj >= 1) || (bj === 1 && bi >= 1), k = m.pos.length / 3; for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) { const q = G[a][b]; m.pos.push(...q.p); m.nor.push(...q.n); m.col.push(...(verm ? Vv : A)); } m.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  const n = m.nor.slice(0, 3), P = (i) => m.pos.slice(i * 3, i * 3 + 3); if (V.dot(V.cross(V.sub(P(m.idx[1]), P(m.idx[0])), V.sub(P(m.idx[2]), P(m.idx[0]))), n) < 0) for (let i = 0; i < m.idx.length; i += 3) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]]; return solda(m);
}
/** Junta pontos iguais (mesmo lugar e mesma cor). */
function solda(m) { const M = new Map(), Q = { ...m, pos: [], nor: [], col: [] }, de = []; for (let i = 0; i < m.pos.length / 3; i++) { const k = [...m.pos.slice(i * 3, i * 3 + 3), m.col[i * 3]].map((v) => v.toFixed(5)).join(); let j = M.get(k); if (j === undefined) { M.set(k, (j = Q.pos.length / 3)); for (const e of ["pos", "nor", "col"]) Q[e].push(m[e][i * 3], m[e][i * 3 + 1], m[e][i * 3 + 2]); } de.push(j); } Q.idx = m.idx.map((i) => de[i]); return Q; }
/** Volta fechada em torno do corpo no plano z = c (inclinado `inc` por metro de altura): estica como couro, sem entrar nos vãos. */
function cinta(f, zc, inc, n, alto = 0.002) {
  const cy = 1.12, P = [], m = 72; for (let i = 0; i < m; i++) { const a = i / m * 2 * PI, d = [sin(a), cos(a), 0], o = V.add([0, cy, 0], d, 0.6); o[2] = zc; const g = (x, y, z) => f(x, y, zc + (y - cy) * inc + 0 * z), h = trace(g, o, V.mul(d, -1), 0.6), r = h ? hypot(h[0], h[1] - cy) : 0.2; P.push([d[0] * r, d[1] * r]); }
  const Q = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), meia = (L) => { const h = []; for (const p of L) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, H = [...meia(Q), ...meia(Q.reverse())];
  let tot = 0; const L = H.map((p, i) => { const q = H[(i + 1) % H.length], l = hypot(q[0] - p[0], q[1] - p[1]); tot += l; return l; }), R = []; for (let i = 0, k = 0, s = 0; i < n; i++) { const u = i / n * tot; while (s + L[k] < u) s += L[k++]; const t = (u - s) / L[k], a = H[k], b = H[(k + 1) % H.length]; R.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return R.map((p, i) => { const a = R[(i + n - 1) % n], b = R[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, 0], N = [t[1], -t[0], 0], y = p[1] + cy, q = V.add([p[0], y, zc + (y - cy) * inc], N, alto); return { p: q, n: N, w: V.unit(V.cross(t, N)) }; });
}
const FREIO = { x: 0.0615, s0: 0.462, r0: 0.082, s1: 0.548, r1: 0.226 }; // caiba: do olhal da faceira até a argola da rédea
export const ARGOLA = (l) => daCabeca(l * (FREIO.x + 0.004), FREIO.s1 + 0.006, FREIO.r1 + 0.012);
/** Correias, fivelas, freio, rédeas e estribos. `N`: nível (0 perto … 4 longe); de longe ficam menos gomos e somem as miudezas. Cada peça diz a que se prende: `pele`, um osso, ou pesos próprios. */
export function correias(N = 0) {
  const Q = [], g = (a) => a[N] ?? 0, so = N >= 2, e3 = N < 3, por = (p, o) => { Q.push({ ...p, ...o }); return p; }, dois = (p, o, ob = o) => { por(p, o); por(espelha(p), ob); }, H = (x, s, r) => daCabeca(x, s, r), kL = [1, 1, 1.25, 1.7, 2.2][N], al = so ? 0.004 : 0.0015;
  const corda = (f, P, n, larg, esp, o = {}, alto = al) => fita(assenta(f, P, n, alto, o.fechado), typeof larg === "function" ? (u) => larg(u) * kL : larg * kL, esp, { so, ...o });
  // cincha por cima do xairel e sobrecincha por cima do pelego
  if (e3) por(fita(cinta(vestido, 0.186, -0.05, g([44, 28, 16]), al), 0.095, 0.004, { fechado: true, so, cor: COR.claro }), { nome: "cincha" });
  if (N < 4) por(fita(cinta(N < 2 ? selado : vestido, 0.045, 0.03, g([56, 34, 18, 9]), [0.007, 0.006, 0.002, 0.004][N]), 0.066 * (N === 3 ? 1.3 : 1), 0.0045, { fechado: true, so, cor: COR.sola }), { nome: "sobrecincha" });

  if (N < 2) for (const l of [-1, 1]) { // argola e látego da cincha
    const a = assenta(vestido, [[l * 0.3, 1.075, 0.188], [l * 0.3, 1.0, 0.19]], 2, 0.009), u = V.unit(V.sub(a[1].p, a[0].p)), c = V.mix(a[0].p, a[1].p, 0.35); por(vara(roda(c, u, a[0].w, 0.034, g([16, 9])), 0.0045, g([6, 4]), { fechado: true }), { nome: "argola" }); por(corda(vestido, [[l * 0.3, 1.07, 0.186], [l * 0.3, 1.2, 0.18]], g([5, 3]), 0.036, 0.003, { cor: COR.solaE }, 0.0065), { nome: "latego" }); }
  // peitoral, gamarra e rabicho
  if (N < 4) { const P = []; for (const l of [-1, 1]) { const m = [[l * 0.3, 1.17, 0.2], [l * 0.3, 1.155, 0.34], [l * 0.24, 1.125, 0.5], [l * 0.19, 1.1, 0.62], [l * 0.09, 1.075, 0.73]]; P.push(...(l < 0 ? m : m.reverse())); if (l < 0) P.push([0, 1.068, 0.75]); }
    por(corda(vestido, P, g([46, 30, 17, 11]), 0.034, 0.0035, {}, al + (N === 3 ? 0.014 : 0.004)), { nome: "peitoral" }); if (e3) por(corda(corpo, [[0, 1.055, 0.75], [0, 0.95, 0.7], [0, 0.86, 0.55], [0, 0.8, 0.36], [0, 0.79, 0.215]], g([16, 10, 6]), 0.03, 0.0035), { nome: "gamarra" });
    if (N < 2) { const c = assenta(corpo, [[0, 1.068, 0.75], [0.004, 1.068, 0.75]], 2, 0.0065)[0], u = V.cross(c.n, c.w), f = g([14, 8]), m = { tipo: TIPO.latao, pos: [...V.add(c.p, c.n, 0.006)], nor: [...c.n], col: lin(COR.latao), idx: [] }; for (let i = 0; i < f; i++) { const a = i / f * 2 * PI, d = V.add(V.mul(c.w, cos(a)), u, sin(a)); m.pos.push(...V.add(c.p, d, 0.021)); m.nor.push(...V.unit(V.add(d, c.n, 0.7))); m.col.push(...lin(COR.latao)); m.idx.push(0, 1 + i, 1 + (i + 1) % f); } viraFora(m, c.n); por(m, { nome: "roseta" }); }
    por(corda(vestido, [[0, 1.45, -0.38], [0, 1.45, -0.5], [0, 1.4, -0.64], [0, 1.34, -0.735]], g([12, 8, 5, 3]), 0.026, 0.003), { nome: "rabicho" }); if (e3) for (const l of [-1, 1]) por(corda(corpo, [[0, 1.34, -0.735], [l * 0.035, 1.3, -0.785], [l * 0.05, 1.25, -0.83], [l * 0.047, 1.2, -0.87], [l * 0.022, 1.17, -0.875]], g([9, 6, 4]), 0.02, 0.003), { nome: "rabicho" }); }
  // correias do capote
  for (const x of [-0.165, 0, 0.165]) if (N < 2) { const n = g([18, 11, 6]), q = abs(x), cy = 1.4795 - 0.95 * q * q, cz = -0.345 + 0.12 * q * q, R = Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, d = [0, sin(a), cos(a)]; let r = 0.09; for (let k = 0; k < 14; k++) r -= rolo(x, cy + d[1] * r, cz + d[2] * r) * 0.9; return { p: V.add([x, cy, cz], d, r + al * 0.6), n: d, w: [1, 0, 0] }; }); por(fita(R, 0.02 * kL, 0.003, { fechado: true, so, cor: COR.solaE }), { nome: "correia do capote" }); }
  // cabeçada
  if (N < 4) { const f = (x, y, z) => { const a = y - NUCA[0], b = z - NUCA[1]; return min(corpo(x, y, z), cap(x, a * HD[0] + b * HD[1], a * HR[0] + b * HR[1], [0, 0.16, 0.255], [0, 0.44, 0.147], 0.034, 0.022)); }, w = 0.0205; // o vão da mandíbula conta como cheio: a correia passa esticada
    por(corda(f, [H(-0.09, 0.098, 0.09), H(-0.085, 0.055, 0.03), H(-0.045, 0.062, -0.01), H(0, 0.066, -0.01), H(0.045, 0.062, -0.01), H(0.085, 0.055, 0.03), H(0.09, 0.098, 0.09)], g([20, 13, 7, 3]), w, 0.0028, { cor: COR.sola }), { nome: "testeira", osso: O.CABECA });
    por(corda(f, [H(-0.09, 0.105, 0.095), H(-0.08, 0.05, 0.103), H(-0.06, 0.002, 0.108), H(-0.028, -0.028, 0.1), H(0, -0.036, 0.095), H(0.028, -0.028, 0.1), H(0.06, 0.002, 0.108), H(0.08, 0.05, 0.103), H(0.09, 0.105, 0.095)], g([18, 12, 6, 3]), w, 0.0028, {}), { nome: "cachaceira" });
    for (const l of [-1, 1]) { por(corda(f, [H(l * 0.09, 0.09, 0.094), H(l * 0.09, 0.2, 0.108), H(l * 0.08, 0.31, 0.104), H(l * 0.075, 0.41, 0.09), H(l * 0.07, 0.47, 0.084)], g([16, 10, 6, 3]), w, 0.0028, {}, al + 0.0005), { nome: "faceira", osso: O.CABECA }); }
    { const c = H(0, 0.392, 0.07), P = []; for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; P.push(H(sin(a) * 0.09, 0.392 + 0.012 * cos(a), 0.07 - cos(a) * 0.12)); } void c; por(corda(f, P, g([26, 16, 8, 5]), w * 1.1, 0.0028, { fechado: true }, al + 0.003), { nome: "focinheira", osso: O.CABECA }); }
    if (e3) { const q = corda(f, [H(-0.09, 0.095, 0.11), H(-0.09, 0.12, 0.17), H(-0.08, 0.155, 0.235), H(-0.055, 0.18, 0.285), H(0, 0.19, 0.3), H(0.055, 0.18, 0.285), H(0.08, 0.155, 0.235), H(0.09, 0.12, 0.17), H(0.09, 0.095, 0.11)], g([22, 14, 8]), 0.015, 0.0025, {}, al + 0.002); por(q, { nome: "afogador", osso: O.CABECA, mistura: Array(q.pos.length / 3).fill(0.6) }); }
    if (N < 2) for (const l of [-1, 1]) for (const [s, r] of [[0.135, 0.099], [0.44, 0.087]]) { const a = assenta(f, [H(l * 0.09, s, r), H(l * 0.09, s + 0.02, r)], 2, 0.0062)[0], u = V.cross(a.n, a.w), q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => V.add(V.add(a.p, a.w, i * 0.0145), u, j * 0.011)); por(vara(q, 0.0024, g([5, 4]), { fechado: true, cor: COR.latao, tipo: TIPO.latao }), { nome: "fivela", osso: O.CABECA }); }
    // freio: caibas em S, argolas, bocado e barbela
    const F = FREIO, cb = [[F.s0, F.r0, 0], [0.478, 0.105, 0.001], [0.497, 0.135, 0.004], [0.512, 0.17, 0.006], [0.536, 0.2, 0.004], [F.s1, F.r1, 0.003]].map(([s, r, x]) => H(F.x + x, s, r));
    if (e3) { for (const l of [-1, 1]) por(vara(cb.map((p) => [p[0] * l, p[1], p[2]]), (u) => 0.0052 - 0.0014 * abs(u - 0.35), g([6, 4, 3]), {}), { nome: "caiba", osso: O.CABECA });
      if (N < 2) for (const l of [-1, 1]) { por(vara(roda(ARGOLA(l), [0, HD[0], HD[1]], [0, HR[0], HR[1]], 0.0135, g([12, 7])), 0.0025, g([5, 3]), { fechado: true }), { nome: "argola", osso: O.CABECA }); por(vara(roda(H(l * F.x, F.s0 - 0.004, F.r0 - 0.006), [0, HD[0], HD[1]], [0, HR[0], HR[1]], 0.0105, g([10, 6])), 0.0024, g([5, 3]), { fechado: true }), { nome: "argola", osso: O.CABECA }); }
      if (N < 2) por(vara(assenta(f, [H(-F.x, 0.478, 0.105), H(-0.045, 0.487, 0.14), H(-0.02, 0.492, 0.17), H(0, 0.493, 0.175), H(0.02, 0.492, 0.17), H(0.045, 0.487, 0.14), H(F.x, 0.478, 0.105)], g([26, 12]), 0.0045).map((q) => q.p), (u) => 0.0036 + (N ? 0 : 0.0014 * sin(u * 25 * PI)), g([5, 3])), { nome: "barbela", osso: O.CABECA }); } }
  if (N < 4) for (const l of [-1, 1]) redea(l, g([34, 20, 11, 6]), (g) => por(g, { nome: "redea" }), kL, so); if (N < 2) por(fita(volta(g([9, 5])), 0.0165, 0.0028, { cor: COR.sola }), { nome: "redea", osso: O.REDEA });
  // loros e estribos: presos ao osso ESTRIBO, que gira no eixo do loro
  if (N < 4) for (const e of [0, 1]) { const l = e ? 1 : -1, c = [FIXOS.loro[0] * l, FIXOS.loro[1], FIXOS.loro[2]], Y = V.unit([-0.12 * l, 1, 0]), X = V.unit([1, 0.12 * l, 0]), at = (x, y, z) => V.add(V.add(V.add(c, X, x), Y, y), [0, 0, 1], z), fora = V.mul(X, l), L = LORO, R = [];
    R.push({ p: at(-0.055 * l, 0.045, 0), n: V.unit(V.add(fora, Y, 1)), w: [0, 0, 1] }); for (let i = 0, n = g([8, 6, 3, 1]); i <= n; i++) R.push({ p: at(0.002 * l, 0.005 - (L - 0.14) * i / n, 0), n: fora, w: [0, 0, 1] }); // nasce dentro da lã, no próprio eixo em que gira: o loro vem do lombilho, por baixo do pelego
    por(fita(R, 0.03 * kL, 0.0045, { so, cor: COR.sola }), { nome: "loro", osso: O.ESTRIBO + e });
    if (N < 2) por(fita(R.map((q) => ({ ...q, p: V.add(q.p, fora, -0.007), n: V.mul(fora, -1) })), 0.03, 0.002, { so: true, cor: COR.solaE }), { nome: "loro", osso: O.ESTRIBO + e });
    const w = 0.058, b = -L, A = N === 0 ? [[0, 0.139], [0.02, 0.134], [0.04, 0.115], [0.053, 0.085], [w, 0.05], [w, 0.012]] : N === 1 ? [[0, 0.138], [0.04, 0.113], [w, 0.05], [w, 0.01]] : [[0, 0.138], [w, 0.07], [w, 0.01]], arcoE = [...A.slice(1).reverse().map(([x, y]) => at(-x, b + y, 0)), ...A.map(([x, y]) => at(x, b + y, 0))]; por(vara(arcoE, (u) => 0.0046 + 0.002 * (1 - sin(PI * u)), g([6, 4, 3, 3]), { cor: COR.latao, tipo: TIPO.latao }), { nome: "estribo", osso: O.ESTRIBO + e });
    por(prancha(at, w + 0.004, b + 0.0, 0.0085, g([0.031, 0.031, 0.031, 0.034]), N), { nome: "estribo", osso: O.ESTRIBO + e }); if (N === 0) por(vara([[-0.019, 0], [0.019, 0], [0.019, 0.013], [-0.019, 0.013]].map(([z, y]) => at(0, b + 0.139 + y, z)), 0.0036, 5, { fechado: true, cor: COR.latao, tipo: TIPO.latao }), { nome: "estribo", osso: O.ESTRIBO + e }); }
  return Q;
}
/** Volta que une as duas rédeas na mão. */
const volta = (n) => Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * PI, p = V.add(MAO, [0.012 * -cos(a), -0.004 - 0.01 * sin(a), -0.055 * sin(a)]); return { p, n: [0, cos(0.4), 0.4 * sin(a)], w: V.unit([-cos(a), 0, -sin(a) * 0.9]) }; });
/** Vira as faces cuja frente não aponta para `n`. */
function viraFora(m, n) { const P = (i) => m.pos.slice(i * 3, i * 3 + 3); for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [P(m.idx[i]), P(m.idx[i + 1]), P(m.idx[i + 2])]; if (V.dot(V.cross(V.sub(b, a), V.sub(c, a)), n) < 0) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]]; } }
/** Soleira do estribo: placa oval onde o pé se apoia. */
function prancha(at, w, y, esp, z, N) {
  const n = N === 0 ? 14 : N === 1 ? 8 : 4, m = { tipo: TIPO.latao, pos: [], nor: [], col: [], idx: [] }, c = lin(COR.latao), v = (p, q, k = 1) => { m.pos.push(...p); m.nor.push(...q); m.col.push(c[0] * k, c[1] * k, c[2] * k); }, o = at(0, 0, 0), dir = (x, y, z) => V.unit(V.sub(at(x, y, z), o)), B = Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * 2 * PI, f = pow(pow(abs(cos(a)), 4) + pow(abs(sin(a)), 4), -0.25); return [cos(a) * f * w, sin(a) * f * z]; });
  for (const s of [1, -1]) { const k = m.pos.length / 3; for (const [x, q] of B) v(at(x, y + (s > 0 ? esp : 0), q), dir(0, s, 0), s > 0 ? 0.75 : 0.6); for (let i = 1; i < n - 1; i++) s > 0 ? m.idx.push(k, k + i + 1, k + i) : m.idx.push(k, k + i, k + i + 1); }
  const k = m.pos.length / 3; B.forEach(([x, q]) => { for (const h of [0, esp]) v(at(x, y + h, q), dir(x / w, 0, q / z)); }); for (let i = 0; i < n; i++) { const a = k + i * 2, b = k + (i + 1) % n * 2; m.idx.push(a, a + 1, b, a + 1, b + 1, b); } return m;
}
/** Rédea: da argola do freio à mão, com barriga leve, contornando o pescoço por fora. Os pesos passam da cabeça à mão aos poucos. */
function redea(l, n, por, kL, so) {
  const a = ARGOLA(l), b = [MAO[0] + 0.012 * l, MAO[1] - 0.004, MAO[2]], P = [], M = 60, C = (p) => min(corpo(...p), 9);
  for (let i = 0; i <= M; i++) { const u = i / M, p = V.mix(a, b, u); p[1] -= 0.05 * sin(PI * u) * (1 - 0.5 * u); const larg = 0.09 * sin(PI * min(1, u * 1.15)); p[0] = l * max(abs(p[0]), larg * 0.4 + 0.012); for (let k = 0; k < 40 && C(p) < 0.017; k++) p[0] += l * max(0.002, (0.017 - C(p)) * 0.6); P.push(p); }
  for (let v = 0; v < 14; v++) for (let i = 1; i < M; i++) { const x = l * (abs(P[i - 1][0]) + abs(P[i + 1][0])) / 2, q = [x, P[i][1], P[i][2]]; if (C(q) > 0.0155) P[i][0] = x; }
  const R = []; for (let i = 0; i < n; i++) { const u = i / (n - 1), q = u * M, k = min(M - 1, floor(q)), p = V.mix(P[k], P[k + 1], q - k), t = V.unit(V.sub(P[min(M, k + 2)], P[max(0, k - 1)])), N = V.unit(V.sub([l, 0, 0], V.mul(t, l * t[0]))); R.push({ p, n: N, w: V.unit(V.cross(t, N)), u }); }
  const f = fita(R, 0.0165 * kL, 0.0028, { so, cor: COR.sola }), nk = f.pos.length / 3 / n; f.redea = Array.from({ length: f.pos.length / 3 }, (_, i) => R[floor(i / nk)].u); por(f); if (!so) { const v = fita(R.map((q) => ({ ...q, n: V.mul(q.n, -1) })), 0.0165, 0.0004, { so: true, cor: COR.solaE }), k = v.pos.length / 3 / n; v.redea = Array.from({ length: v.pos.length / 3 }, (_, i) => R[floor(i / k)].u); por(v); }
}

// ---------- cor da pele e montagem ----------
const daqui = (y, z) => [(y - NUCA[0]) * HD[0] + (z - NUCA[1]) * HD[1], (y - NUCA[0]) * HR[0] + (z - NUCA[1]) * HR[1]];
/** Máscara do pelo: tom (0,5 neutro), ponta (preta em zaino e baio) e marca branca graduada, para quem desenha escolher o tamanho pelo limiar. */
export function mascara(x, y, z, nx, ny, nz) {
  const X = abs(x), [s, r] = daqui(y, z), cab = z > 0.8 && y > 1.1; let o = 0; for (const [d, k] of [[0.012, 0.3], [0.03, 0.3], [0.065, 0.25], [0.12, 0.15]]) o += k * clamp((d - corpo(x + nx * d, y + ny * d, z + nz * d)) / d);
  const alto = ss(-0.6, 0.9, ny), tom = 0.5 * (1 - 0.78 * clamp(o * 1.25)) * (0.94 + 0.12 * alto) * (1 + 0.05 * noise(x * 9, y * 9, z * 9) + 0.04 * noise(x * 34, y * 22, z * 34)) + 0.035 * ss(0.95, 0.85, y) * ss(0.4, 0.2, z) * ss(-0.35, -0.2, z) * (1 - o);
  const h = -(s - ORB[1]) * 0.97 - (r - ORB[2]) * 0.12, borda = 0.05 * noise(x * 20, y * 14, z * 20); let g = z > 0 ? ss(0.66, 0.5, y + borda) : ss(0.74, 0.56, y + borda); if (y > 0.8) g = 0; if (cab) g = max(g, ss(0.45, 0.6, s + borda * 0.5), y > 1.68 && X > 0.03 ? ss(0.075, 0.125, h) : 0, 0.7 * ss(0.045, 0.03, hypot(X - OLHO.x, s - OLHO.s, r - OLHO.r)));
  let b = y < 0.36 ? 1 - y / 0.36 : 0; if (cab && r < 0.07) b = max(clamp(1 - 0.5 * hypot(x / 0.021, (s - 0.15) / 0.028)) * (hypot(x / 0.021, (s - 0.15) / 0.028) < 2 ? 1 : 0), 0.5 * ss(0.026, 0.004, X) * ss(0.09, 0.14, s) * ss(0.58, 0.52, s), 0.25 * ss(0.05, 0.02, X) * ss(0.07, 0.12, s) * ss(0.62, 0.56, s)); return [clamp(tom), clamp(g), clamp(b)];
}
/** Onde a pele é nua: dentro da narina, entre os beiços, no vão da orelha, em volta do olho. */
function nua(x, y, z) {
  if (z < 0.8 || y < 1.1) return -1; const X = abs(x), [s, r] = daqui(y, z); let d = -1;
  if (s > 0.5) { const cv = (s - 0.572) / 0.026, nr = r - 0.034 + 0.008 * cv * cv - 0.005 * cv; if (X > 0.022 && r < 0.09) d = max(d, 0.0105 - 0.003 * cv - hypot(cv * 0.0085, nr)); d = max(d, min(0.0042 - abs(r - BOCA(s, X)), s - 0.543)); }
  { const ex = X - OLHO.x, es = s - OLHO.s, er = r - OLHO.r; if (hypot(ex, es, er) < 0.05 && ex > 0) { const u = es * 0.9 - er * 0.3, v = er * 0.95 + es * 0.28; d = max(d, min(0.0165 * sqrt(max(0, 1 - (u / 0.0265) ** 2)) + 0.0005 - abs(v), 0.026 - abs(u))); } }
  if (y > 1.7 && X > 0.03) { const h = -(s - ORB[1]) * 0.97 - (r - ORB[2]) * 0.12, u = X - ORB[0] + (s - ORB[1]) * 0.2, v = r - ORB[2] - 0.004 + h * 0.16, t = clamp(h / 0.136), R = 0.0265 * pow(max(0, sin(PI * (0.17 + 0.83 * t))), 0.8) + 0.0015 + 0.004 * (1 - t), a = u * 0.86 + v * 0.5, b = v * 0.86 - u * 0.5; d = max(d, min(0.0012 - secao(a, b + 0.012 + 0.012 * t, R * 0.78, R * 0.95, 2), h - 0.02, 0.118 - h)); }
  return d;
}
/** Peças sobre os mesmos pontos viram uma malha só, com ponto dobrado na linha entre materiais: a redução respeita essa linha. */
export function costura(m, partes) {
  const Q = { pos: [], nor: [], col: [], tipo: [], idx: [], de: [] }; for (const { idx, tipo, cor } of partes) { const novo = new Map(); for (const i of idx) { let j = novo.get(i); if (j === undefined) { novo.set(i, (j = Q.tipo.length)); const p = m.pos.slice(i * 3, i * 3 + 3), n = m.nor.slice(i * 3, i * 3 + 3); Q.pos.push(...p); Q.nor.push(...n); Q.col.push(...(typeof cor === "function" ? cor(...p, ...n, i) : cor)); Q.tipo.push(tipo); Q.de.push(i); } Q.idx.push(j); } } return Q;
}
/** O corpo pronto: pelo, cascos e pele nua numa superfície só, com pesos densos em `W` (pontos × NO). */
export function corpoPronto(h) {
  const m = pele(h), a = reparte(m, m.idx, noCasco), b = reparte(m, a.nao, nua), c = reparte(m, b.nao, (x, y, z) => y < 0.93 ? -1 : -doXairel(z, y)); b.nao = [...c.nao, ...c.sim]; m.idx = [...a.sim, ...b.sim, ...b.nao]; const W0 = pesosPele(m), Cs = lin(0x2f2a26), Pn = lin(0x3a2a27), Pd = lin(0x170f0e);
  const casca = (x, y, z) => { const k = 0.8 + 0.35 * noise(x * 14, y * 260, z * 14) * 0.5 + 0.5 * ss(0.045, 0.066, y); return [Cs[0] * k, Cs[1] * k, Cs[2] * k]; }, Q = costura(m, [{ idx: b.nao, tipo: TIPO.pelo, cor: mascara }, { idx: a.sim, tipo: TIPO.casco, cor: casca }, { idx: b.sim, tipo: TIPO.pele, cor: (x, y, z, nx, ny, nz) => { const f = clamp(corpo(x + nx * 0.012, y + ny * 0.012, z + nz * 0.012) / 0.012); return [0, 1, 2].map((e) => Pd[e] + (Pn[e] - Pd[e]) * f); } }]), n = Q.tipo.length, W = new Float32Array(n * NO); for (let i = 0; i < n; i++) W.set(W0.subarray(Q.de[i] * NO, Q.de[i] * NO + NO), i * NO);
  // de longe o xairel é cor na própria pele: nada fura o pano, e a linha entre os dois guarda o contorno
  const chapa = (...p) => { const c = mascara(...p); return [0.3 + 0.35 * c[0], c[1], c[2]]; }, pano = { idx: c.sim, tipo: TIPO.pano, cor: lin(COR.azul) }, ralo = (P) => { const U = costura(m, P), w = new Float32Array(U.tipo.length * NO); for (let i = 0; i < U.tipo.length; i++) w.set(W0.subarray(U.de[i] * NO, U.de[i] * NO + NO), i * NO); fecha(U.pos); return { ...U, W: w }; }; fecha(Q.pos);
  return { ...Q, W, longe: [ralo([{ idx: [...b.sim, ...c.nao], tipo: TIPO.pelo, cor: chapa }, { idx: a.sim, tipo: TIPO.casco, cor: casca }, pano]), ralo([{ idx: [...a.sim, ...b.sim, ...c.nao], tipo: TIPO.pelo, cor: chapa }, pano])] };
}
/** Globo do olho: calota que enche a fenda; pupila deitada, íris castanha, canto escuro. */
export function olho(l, n, k) {
  const c = daCabeca(l * OLHO.x, OLHO.s, OLHO.r), a = V.unit([l, 0.12, 0.1]), u = V.unit(V.sub([0, HD[0], HD[1]], V.mul(a, V.dot([0, HD[0], HD[1]], a)))), v = V.cross(a, u), m = { nome: "olho", tipo: TIPO.olho, osso: O.CABECA, pos: [], nor: [], col: [], idx: [] }, P = lin(0x0b0706), I = lin(0x2c1a0f), E = lin(0x1a100c);
  for (let j = 0; j <= k; j++) for (let i = 0; i < (j ? n : 1); i++) { const t = j / k * 1.28, w = i / n * 2 * PI, d = V.add(V.add(V.mul(a, cos(t)), u, sin(t) * cos(w)), v, sin(t) * sin(w)), p = hypot(sin(t) * cos(w) / 0.42, sin(t) * sin(w) / 0.24), q = sin(t) / 0.74, x = p < 1 ? P : q < 1 ? I : E; m.pos.push(...V.add(c, d, OLHO.raio - 0.0008)); m.nor.push(...d); m.col.push(...x); }
  for (let i = 0; i < n; i++) m.idx.push(0, 1 + i, 1 + (i + 1) % n); for (let j = 1; j < k; j++) for (let i = 0; i < n; i++) { const p = 1 + (j - 1) * n + i, q = 1 + (j - 1) * n + (i + 1) % n; m.idx.push(p, p + n, q, q, p + n, q + n); } const g = [m.pos[0] - c[0], m.pos[1] - c[1], m.pos[2] - c[2]], [A, B, D] = [0, 1, 2].map((i) => m.pos.slice(i * 3, i * 3 + 3)); if (V.dot(V.cross(V.sub(B, A), V.sub(D, A)), g) < 0) for (let i = 0; i < m.idx.length; i += 3) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]]; return m;
}
/** Debaixo do xairel o pelo não aparece; o assador tira essas faces para nada furar o pano. */
export const coberto = (y, z, folga) => y > 0.95 && doXairel(z, y) < -folga;
/** Pano e cincha escorregam sobre a pele: seguem as patas só em parte e o resto fica com o tronco. */
export function escorrega(W, k, z) { let s = 0; for (let q = O.ESCAPULA; q < O.ESTRIBO; q++) { s += W[q] * (1 - k); W[q] *= k; } if (s > 0) coluna(W, s, z); }
/** Pesos da cauda ao longo do sabugo; na raiz os fios fazem o que faz a pele de onde nascem (`sob`). */
export function pesoCauda(W, sob, y, z) { const t = saida(y, z, 0.05, 0.19), b = ss(1.09, 0.91, y), c = ss(0.71, 0.57, y); for (let q = 0; q < NO; q++) W[q] = sob[q] * (1 - t); W[O.RABO1] += t * (1 - b); W[O.RABO2] += t * b * (1 - c); W[O.RABO3] += t * b * c; }
/** Pesos da rédea: `u` vai da argola (0) à mão (1); no meio ela pega um pouco do que está embaixo, para não entrar no pescoço. */
export function pesoRedea(W, sob, u, d = 1) { const solta = 1 - 0.8 * ss(0.15, 0.03, d) * ss(0.98, 0.85, u) * ss(0.05, 0.25, u), c = ss(0.72, 0.02, u) * solta, r = ss(0.3, 0.98, u) * solta, t = max(1, c + r), m = max(0, 1 - (c + r)); for (let q = 0; q < NO; q++) W[q] = sob[q] * m; W[O.CABECA] += c / t; W[O.REDEA] += r / t; }
