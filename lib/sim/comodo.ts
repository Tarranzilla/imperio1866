// Cômodos: partes planejadas da trincheira. O primeiro é o dormitório: um corredor sai da vala para trás e separa dois blocos de camas cobertas;
// atrás delas passa um corredor a céu aberto. Os telhados são baixos do lado do inimigo e abertos para a retaguarda.
// O segundo é a área de descanso: mesmo corredor e mesma cova, a céu aberto. De um lado do corredor, a fogueira entre três bancos; do outro, a mesa debaixo de um telhado.
// Aqui só há a planta (medidas, lugares, passagem). Quem constrói, usa e destrói é `homes.ts`; quem desenha é `render/homes.ts`.
//
//   inimigo ↑            a = metros ao longo da vala, a partir do eixo do corredor; v = metros para trás do eixo da vala
//   ======= vala =======  v 0
//          |  |           corredor de entrada, |a| <= PORTA
//   +------+  +------+    v V0
//   | camas|  | camas|    blocos de 1 ou 2 módulos; cada módulo tem 2 camas, 1 telhado
//   |                |    v VB: passagem dos fundos, a céu aberto
//   +----------------+    v V1
//
// O retângulo é só a régua dos móveis. A cova de verdade é o contorno (`borda`): de cantos redondos, paredes onduladas, um lado mais largo, e outro em cada cômodo.
// O corredor chega torto à vala e se abre nela em funil. Quem pergunta por dentro, parede, terra ou caminho pergunta a esse mesmo contorno.
import { Rng, hypot } from "./rng.ts";
import { D, HOSPITAL, W, type Terrain, type Trench } from "./terrain.ts";

/** Largura do módulo (duas camas), meia largura do corredor, e as três linhas da planta. */
export const MOD = 1.7, PORTA = 0.75, V0 = 3.9, VB = 5.9, V1 = 7.3, FUNDO = 1.05;
/** Etapas da obra, em ordem: só se passa à seguinte com a anterior pronta. */
export type Tipo = "dormitorio" | "descanso";
export const ETAPAS = ["abrindo o corredor", "cavando", "escorando as paredes", "fazendo camas ou bancos", "cobrindo", "arrumando"] as const;
export type PecaDeComodo = "ramal" | "cova" | "escora" | "tarimba" | "telhado" | "poste" | "bau" | "banco" | "fogueira" | "mesa" | "lenha";
/** Um ponto de chão: quanto se cava (d < 0) ou aterra ali, e quanto a vala já tinha cavado (`n`). */
export interface Chao { i: number; d: number; n?: number }
/** Peça na planta: lugar (a, v), giro em relação à frente da vala, etapa. `w`: largura, em vezes a do molde. `cells`: chão que ela cava (d < 0) ou aterra (d > 0), em altura sobre `base` com a peça pronta. */
export interface Peca { k: PecaDeComodo; a: number; v: number; f: number; e: number; w?: number; cells: Chao[] }
/** O contorno. `borda`: de um batente da porta ao outro, dando a volta pelos fundos; o vão entre o último ponto e o primeiro é a porta. `caixa`: os extremos dele em a e em v. `porta`: v do batente. `boca`: quanto o corredor se desvia até chegar à vala. */
export interface Contorno { borda: [number, number][]; caixa: [number, number, number, number]; porta: number; boca: number }
/** `x`, `z`: eixo da vala no meio da porta. `f`: frente da vala. `esq`, `dir`: módulos de cada lado. `a0`, `a1`: limites dos móveis. `chao`: altura do piso, plano. */
export interface Comodo extends Contorno { tipo: Tipo; t: Trench; u: number; x: number; z: number; f: number; esq: number; dir: number; a0: number; a1: number; chao: number; pecas: Peca[] }

type P = { x: number; z: number };
export const mundo = (c: { x: number; z: number; f: number }, a: number, v: number): P => { const s = Math.sin(c.f), k = Math.cos(c.f); return { x: c.x + a * k - v * s, z: c.z - a * s - v * k }; };
export const local = (c: { x: number; z: number; f: number }, x: number, z: number): [number, number] => { const s = Math.sin(c.f), k = Math.cos(c.f), X = x - c.x, Z = z - c.z; return [X * k - Z * s, -X * s - Z * k]; };
/** Meia largura da porta, até a parede. */
const PC = PORTA + 0.05;
/** Um contorno novo. Cada quarto dele é um canto redondo que passa rente ao canto dos móveis; por cima, ondas e um lado que cresceu mais. */
export function contorno(r: Rng, a0: number, a1: number): Contorno {
  const ac = (a0 + a1) / 2, vc = (V0 + V1) / 2, hw = (a1 - a0) / 2, hd = (V1 - V0) / 2, A = [r.range(0.22, 0.55), r.range(0.22, 0.55)].map((d) => hw + d), B = [hd + r.range(0.2, 0.32), hd + r.range(0.3, 0.6)], f1 = r.range(0, 6.3), f2 = r.range(0, 6.3), lobo = r.range(0.02, 0.98) * Math.PI, cresce = r.range(0.35, 0.75), boca = r.range(0.55, 0.95) * (r.next() < 0.5 ? -1 : 1);
  const E = A.map((a) => B.map((b, k) => { const q = k ? 0.95 : 1, x = (hw * q) / a, y = (hd * q) / b; let lo = 1.5, hi = 24; for (let n = 0; n < 30; n++) { const m = (lo + hi) / 2; if (x ** m + y ** m > 1) lo = m; else hi = m; } return hi; }));
  const ponto = (g: number): [number, number] => { const c = Math.cos(g), s = Math.sin(g), i = c < 0 ? 0 : 1, j = s < 0 ? 0 : 1, n = E[i][j], d = Math.atan2(Math.sin(g - lobo), Math.cos(g - lobo)), R = (Math.abs(c / A[i]) ** n + Math.abs(s / B[j]) ** n) ** (-1 / n) + (0.085 * (1 + Math.sin(3 * g + f1)) + 0.05 * (1 + Math.sin(5 * g + f2))) * (0.62 + 0.38 * s) + cresce * Math.exp(-((d / 0.55) ** 2)); return [ac + R * c, vc + R * s]; };
  const batente = (a: number) => { let lo = -Math.PI * 0.97, hi = -0.09; for (let n = 0; n < 30; n++) { const m = (lo + hi) / 2; if (ponto(m)[0] < a) lo = m; else hi = m; } return hi; }, g0 = batente(PC), g1 = batente(-PC) + 2 * Math.PI, N = 240, F = Array.from({ length: N + 1 }, (_, k) => ponto(g0 + ((g1 - g0) * k) / N)), S = [0]; for (let k = 1; k <= N; k++) S.push(S[k - 1] + hypot(F[k][0] - F[k - 1][0], F[k][1] - F[k - 1][1]));
  const n = Math.round(S[N] / 0.72), borda: [number, number][] = []; for (let k = 0, j = 0; k <= n; k++) { const s = (S[N] * k) / n; while (j < N - 1 && S[j + 1] < s) j++; const u = (s - S[j]) / (S[j + 1] - S[j]); borda.push([F[j][0] + (F[j + 1][0] - F[j][0]) * u, F[j][1] + (F[j + 1][1] - F[j][1]) * u]); }
  const X = borda.map((p) => p[0]), Y = borda.map((p) => p[1]); return { borda, caixa: [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)], porta: (Y[0] + Y[n]) / 2, boca };
}
/** Metros até a parede da câmara: negativo lá dentro. */
export function margem(c: Contorno, a: number, v: number) {
  const B = c.borda; let d = 1e9, dentro = false; for (let i = 0, j = B.length - 1; i < B.length; j = i++) { const p = B[j], q = B[i], x = q[0] - p[0], y = q[1] - p[1], X = a - p[0], Y = v - p[1], u = Math.min(1, Math.max(0, (X * x + Y * y) / (x * x + y * y))), e = (X - x * u) ** 2 + (Y - y * u) ** 2; if (e < d) d = e; if (p[1] > v !== q[1] > v && a < p[0] + ((v - p[1]) * x) / y) dentro = !dentro; } return dentro ? -Math.sqrt(d) : Math.sqrt(d);
}
/** Eixo e meia largura do corredor na altura `v`: reto na porta, torto e aberto em funil na vala. */
const descida = (c: Contorno, v: number) => Math.min(1.1, Math.max(0, (c.porta - v) / (c.porta - 1.2)));
export const rumo = (c: Contorno, v: number) => c.boca * descida(c, v) ** 1.7;
export const meia = (c: Contorno, v: number) => PC + 0.95 * Math.max(0, (descida(c, v) - 0.3) / 0.7) ** 1.5;
/** A borda afastada `m` metros para fora. */
export const afasta = (c: Contorno, m: number): [number, number][] => c.borda.map(([a, v], k, B) => { const p = B[Math.max(0, k - 1)], q = B[Math.min(B.length - 1, k + 1)], x = q[0] - p[0], y = q[1] - p[1], l = hypot(x, y); return [a + (y / l) * m, v - (x / l) * m]; });
/** Dentro da câmara (`m` de folga para fora). */
export const naCamara = (c: Contorno, a: number, v: number, m = 0) => { const K = c.caixa; return a > K[0] - m && a < K[1] + m && v > K[2] - m && v < K[3] + m && margem(c, a, v) < m; };
/** Dentro do corredor de entrada, entre a vala (`de`: metros atrás do eixo) e a câmara. */
export const noCorredor = (c: Contorno, a: number, v: number, m = 0, de = 1.4) => v > de && v <= c.porta + 0.05 && Math.abs(a - rumo(c, v)) < meia(c, v) + m;
export const ocupa = (c: Comodo, x: number, z: number, m = 0) => { const [a, v] = local(c, x, z); return naCamara(c, a, v, m) || noCorredor(c, a, v, m); };

/** Quantos módulos cabem de cada lado numa vala deste comprimento, ou nenhum. */
export function tamanho(L: number, r: Rng): [number, number] | null { if (L < 13) return null; if (L < 20) return [1, 1]; if (L < 28) return r.next() < 0.5 ? [2, 1] : [1, 2]; return [2, 2]; }

/** Traça o dormitório desta vala, ou nada se o terreno não deixa. `livre(x, z, r)`: o que a planta não sabe (móveis, canhões, caixas, outras valas). */
export function planta(T: Terrain, t: Trench, r: Rng, livre: (x: number, z: number, r: number) => boolean, tipo: Tipo = "dormitorio"): Comodo | null {
  const L = hypot(t.b.x - t.a.x, t.b.z - t.a.z), q: [number, number] | null = tipo === "dormitorio" ? tamanho(L, r) : L < 18 ? null : r.next() < 0.5 ? [2, 1] : [1, 2]; if (!q || t.kind || T.fixed(t)) return null; const ux = (t.b.x - t.a.x) / L, uz = (t.b.z - t.a.z) / L, molde = new Rng((Math.imul(t.id + 1, 73856093) ^ Math.imul(Math.round(t.a.x * 8), 19349663) ^ Math.imul(Math.round(t.a.z * 8), 83492791) ^ (tipo === "descanso" ? 40503 : 0)) >>> 8); // a forma vem do lugar: cada vala tem as suas
  // perto das pontas da vala primeiro, para caberem os dois; a boca se vira para o meio dela
  for (const [esq, dir] of [q, tipo === "dormitorio" ? [1, 1] : [q[1], q[0]]] as [number, number][]) {
    const a0 = -PORTA - 0.15 - esq * MOD, a1 = PORTA + 0.15 + dir * MOD, forma = contorno(molde, a0, a1), K = forma.caixa, lo = Math.max(1.5, -a0 * 0.6), hi = L - Math.max(1.5, a1 * 0.6);
    for (let n = 0; n < 30; n++) {
      const g = r.next(), u = n < 14 && L < 34 ? (g < 0.5 ? lo + g * 3 : hi - (g - 0.5) * 3) : lo + g * (hi - lo), c: Comodo = { tipo, t, u, x: t.a.x + ux * u, z: t.a.z + uz * u, f: t.face, esq, dir, a0, a1, ...forma, boca: Math.abs(forma.boca) * (u < L / 2 === ux * Math.cos(t.face) - uz * Math.sin(t.face) > 0 ? 1 : -1), chao: 0, pecas: [] }; let sum = 0, m = 0, low = 1e9, top = -1e9, ok = true;
      for (let v = 2.6; v <= K[3] + 0.85 && ok; v += 0.8) for (let a = K[0] - 0.8; a <= K[1] + 0.85; a += 0.8) {
        if (v < V0 - 1 && Math.abs(a - rumo(c, v)) > 1.6) continue; const p = mundo(c, a, v), i = T.idx(p.x, p.z), h = T.base[i]; if (p.x < 6 || p.z < 6 || p.x > W - 6 || p.z > D - 6 || h < 1.3 || T.cov[i] > 0.25 || T.dig[i] < -0.2 || HOSPITAL.some((q) => hypot(q.x - p.x, q.z - p.z) < 16)) { ok = false; break; }
        if (naCamara(c, a, v, 0.3)) { sum += h; m++; low = Math.min(low, h); top = Math.max(top, h); }
      }
      if (!ok || top - low > 0.9) continue; for (let v = 2.5; v < K[3] + 0.9 && ok; v += 1.2) for (let a = K[0]; a <= K[1] + 1.2; a += 1.2) { const e = v < K[2] ? rumo(c, v) : Math.min(a, K[1]), w = Math.min(v, K[3]), p = mundo(c, e, w); if (!livre(p.x, p.z, 0.75)) { ok = false; break; } } if (!ok) continue;
      c.chao = Math.min(sum / m, low + 0.35) - FUNDO; c.pecas = pecas(T, c, r); return c;
    }
  } return null;
}

/** Quanto cada peça de terra cava ou aterra, no terreno como está agora: refeito quando a obra começa, porque pode ter caído granada ali desde o traçado. */
export function terra(T: Terrain, c: Comodo, L = c.pecas) {
  const ramal = L.find((q) => q.k === "ramal")!, covas = L.filter((q) => q.k === "cova"), R = Math.max(-c.a0, c.a1) + V1 + 3; ramal.cells = []; for (const q of covas) q.cells = [];
  for (let z = Math.floor(c.z - R); z <= c.z + R; z++) for (let x = Math.floor(c.x - R); x <= c.x + R; x++) {
    const [a, v] = local(c, x, z), i = T.idx(x, z), b = T.base[i]; let d = 0, dono: Peca | null = null, bd = 1e9; if (v < 1.3) continue;
    const rua = noCorredor(c, a, v, 0.5, 1.29), s = rua ? 0 : margem(c, a, v); if (rua) { const k = Math.min(1, Math.max(0, (v - 1.8) / (c.porta - 1.8))); d = -0.92 * (1 - k) + (c.chao - b) * k; if (naCamara(c, a, v, 0.55)) d = Math.min(d, c.chao - b); }
    else if (s < 0.55) d = c.chao - b; else if (v > c.porta - 0.2 && s < 2.1 && s >= 1.2) d = 0.26; if (!d || T.dig[i] < d) continue; // a sobra da cova faz um cordão em volta
    if (rua || Math.abs(a) <= PORTA + 0.3) dono = ramal; else for (const q of covas) if (Math.abs(q.a - a) < bd) { bd = Math.abs(q.a - a); dono = q; } dono!.cells.push({ i, d, n: Math.min(0, T.dig[i]) });
  }
}

/** Meio de cada módulo, da esquerda para a direita. */
export const modulos = (c: Comodo) => [...Array.from({ length: c.esq }, (_, k) => -PORTA - 0.15 - MOD * (c.esq - k - 0.5)), ...Array.from({ length: c.dir }, (_, k) => PORTA + 0.15 + MOD * (k + 0.5))];

function pecas(T: Terrain, c: Comodo, r: Rng): Peca[] {
  const M = modulos(c), L: Peca[] = [], put = (k: PecaDeComodo, a: number, v: number, f: number, e: number) => { const p: Peca = { k, a, v, f, e, cells: [] }; L.push(p); return p; }, s = c.dir > c.esq || (c.dir === c.esq && c.tipo === "descanso") ? 1 : -1; put("ramal", 0, 3.2, 0, 0); for (const a of M) put("cova", a, 5.6, 0, 1); terra(T, c, L);
  for (let k = 0, B = c.borda; k + 2 < B.length; k += 2) { const p = B[k], m = B[k + 1], q = B[k + 2], x = q[0] - p[0], y = q[1] - p[1], w = hypot(x, y); const e = k === 0 ? 0.14 : k + 4 > B.length ? -0.14 : 0, l = Math.abs(e) / w; if (m[1] < VB + 0.9) put("escora", (p[0] + q[0] + 2 * m[0]) / 4 + x * e / w, (p[1] + q[1] + 2 * m[1]) / 4 + y * e / w, Math.atan2(y, x), 2).w = (w / 1.62) * (1 - 2 * l); } // panos de escora acompanham a curva; a parede dos fundos fica na terra
  if (c.tipo === "descanso") { // `s`: lado maior, o da fogueira
    const m = s * (PORTA + 0.15 + MOD), w = s * -1.75, giro = (s * Math.PI) / 2, fogo = 5.62; put("banco", s > 0 ? c.a1 - 0.32 : c.a0 + 0.32, fogo, -giro, 3); put("banco", m, V1 - 0.28, 0, 3); put("banco", m, V0 + 0.34, Math.PI, 3);
    put("telhado", w, (V0 + VB) / 2 + r.range(-0.06, 0.06), r.range(-0.07, 0.07), 4).w = r.range(1, 1.08); put("mesa", w, 5.2, giro, 5); put("fogueira", m, fogo, 0.35, 5); put("lenha", w + s * 0.2, V1 - 0.4, 0, 5); put("poste", 0, V1 - 0.12, s > 0 ? 0 : Math.PI, 5); return L;
  }
  for (const a of M) for (const k of [-0.425, 0.425]) put("tarimba", a + k, (V0 + VB) / 2 + r.range(-0.05, 0.05), r.range(-0.035, 0.035), 3);
  for (const a of M) put("telhado", a, (V0 + VB) / 2 + r.range(-0.12, 0.1), r.range(-0.055, 0.055), 4).w = r.range(0.99, 1.07);
  const e = r.next() < 0.5 ? -1 : 1; put("poste", e * (PORTA + 0.15), VB + 0.12, 0, 5); put("bau", e < 0 ? c.a0 + 0.45 : c.a1 - 0.45, V1 - 0.6, e * -Math.PI / 2, 5); put("banco", -e * 1.7, V1 - 0.28, 0, 5); return L;
}

// ---------- por onde se anda ----------
// As paredes são os riscos do contorno, do corredor e dos blocos de camas; entre elas, uns poucos pontos de passagem bem folgados. O caminho é o mais curto por esses pontos, refeito a cada passo: por isso ninguém fica indo e vindo.
/** Fim das paredes do corredor, do lado da vala. */
const BOCA = 1.9;
/** `R`: riscos, oito números cada: as pontas com a folga para o corpo não raspar na quina, e as pontas quase nuas. `N`: pontos de passagem. `D`: distância entre eles, a pé. */
interface Grafo { R: Float64Array; N: [number, number][]; D: number[][] }
const grafos = new WeakMap<Comodo, Grafo>();
function grafo(c: Comodo): Grafo {
  let g = grafos.get(c); if (g) return g; const camas = c.tipo === "dormitorio", F = camas ? VB + 0.3 : V0 + 0.7, L: number[] = [], B = c.borda, n = B.length - 1;
  const risco = (p: number[], q: number[], e0 = 0.02, e1 = 0.02) => { const x = q[0] - p[0], y = q[1] - p[1], l = hypot(x, y) || 1, X = x / l, Y = y / l; L.push(p[0] - X * e0, p[1] - Y * e0, q[0] + X * e1, q[1] + Y * e1, p[0] - X * 0.02, p[1] - Y * 0.02, q[0] + X * 0.02, q[1] + Y * 0.02); };
  for (let k = 0; k < n; k++) risco(B[k], B[k + 1]); for (const s of [-1, 1]) { const j = s > 0 ? B[0] : B[n]; let p: number[] = j; for (const v of [2.9, 2.4, BOCA]) { const q = [rumo(c, v) + s * meia(c, v), v]; risco(p, q, 0.02, v === BOCA ? 0.25 : 0.02); p = q; } if (camas) risco(j, [s * PC, VB], 0.02, 0.12); }
  const N: Grafo["N"] = afasta(c, 0.62).filter((_, k) => k % 2 === 1 || k === n - 1); for (const s of [-1, 1]) N.push([rumo(c, BOCA) + s * (meia(c, BOCA) + 0.45), BOCA - 0.4]); N.push([rumo(c, 1.05), 1.05], [rumo(c, 2.5), 2.5], [0, c.porta - 0.1], [0, F]);
  if (camas) for (const [n, s] of [[c.esq, -1], [c.dir, 1]]) for (let i = 0; i < n * 2; i++) { const a = PORTA + 0.15 + (i * MOD) / 2; if (i) risco([s * a, V0 - 0.2], [s * a, VB], 0.02, 0.12); N.push([s * (a + MOD / 4), F]); }
  const R = Float64Array.from(L), D = N.map((p) => N.map((o) => (cruza(R, p, o, true) ? 1e6 : hypot(p[0] - o[0], p[1] - o[1]) + 0.01))); for (let m = 0; m < N.length; m++) for (let i = 0; i < N.length; i++) for (let j = 0; j < N.length; j++) D[i][j] = i === j ? 0 : Math.min(D[i][j], D[i][m] + D[m][j]);
  g = { R, N, D }; grafos.set(c, g); return g;
}
/** O trecho p-q corta alguma parede? `largo`: conta a folga das pontas. */
function cruza(R: Float64Array, p: [number, number], q: [number, number], largo: boolean) {
  const px = p[0], py = p[1], qx = q[0], qy = q[1], dx = qx - px, dy = qy - py; for (let k = largo ? 0 : 4; k < R.length; k += 8) { const a = R[k], b = R[k + 1], c = R[k + 2], d = R[k + 3]; if ((a > px && a > qx && c > px && c > qx) || (a < px && a < qx && c < px && c < qx) || (b > py && b > qy && d > py && d > qy) || (b < py && b < qy && d < py && d < qy)) continue; const x = c - a, y = d - b; if ((x * (py - b) - y * (px - a)) * (x * (qy - b) - y * (qx - a)) < 0 && (dx * (b - py) - dy * (a - px)) * (dx * (d - py) - dy * (c - px)) <= 0) return true; } return false;
}
/** Um passo de (x, z) a (gx, gz) atravessa parede? */
export const parede = (c: Comodo, x: number, z: number, gx: number, gz: number) => cruza(grafo(c).R, local(c, x, z), local(c, gx, gz), false);
/** Por onde passar para ir de (x, z) a (gx, gz): quem entra ou sai usa a porta, e quem não tem nada a fazer ali dá a volta. Devolve o próximo ponto, ou nada se o caminho direto serve. */
export function passagem(c: Comodo, x: number, z: number, gx: number, gz: number): P | null {
  const { R, N, D } = grafo(c), A = local(c, x, z), B = local(c, gx, gz); if (!cruza(R, A, B, true)) return null; let bi = -1, bd = 1e5; const fim: number[] = [], W: number[] = []; N.forEach((p, j) => { if (!cruza(R, p, B, true)) { W.push(j); fim[j] = hypot(p[0] - B[0], p[1] - B[1]); } });
  N.forEach((p, i) => { let e = 1e9; for (const j of W) e = Math.min(e, D[i][j] + fim[j]); e += hypot(p[0] - A[0], p[1] - A[1]); if (e < bd && !cruza(R, A, p, true)) { bd = e; bi = i; } }); return bi < 0 ? null : mundo(c, N[bi][0], N[bi][1]);
}
/** O ponto fora da câmara mais perto deste, para quem não tem o que fazer lá dentro: dos lados ou pelos fundos, nunca entre ela e a vala. */
export function fora(c: Comodo, x: number, z: number): P {
  const [a, v] = local(c, x, z); let b: [number, number] = [0, V1 + 1], bd = 1e9; for (const p of afasta(c, 0.7)) { const d = hypot(p[0] - a, p[1] - v); if (p[1] > V0 + 0.2 && d < bd) { bd = d; b = p; } } return mundo(c, b[0], b[1]);
}
