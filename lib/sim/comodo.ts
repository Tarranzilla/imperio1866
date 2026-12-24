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
import { Rng } from "./rng.ts";
import { D, HOSPITAL, W, type Terrain, type Trench } from "./terrain.ts";

/** Largura do módulo (duas camas), meia largura do corredor, e as três linhas da planta. */
export const MOD = 1.7, PORTA = 0.75, V0 = 3.9, VB = 5.9, V1 = 7.3, FUNDO = 1.05;
/** Etapas da obra, em ordem: só se passa à seguinte com a anterior pronta. */
export type Tipo = "dormitorio" | "descanso";
export const ETAPAS = ["abrindo o corredor", "cavando", "escorando as paredes", "fazendo camas ou bancos", "cobrindo", "arrumando"] as const;
export type PecaDeComodo = "ramal" | "cova" | "escora" | "tarimba" | "telhado" | "poste" | "bau" | "banco" | "fogueira" | "mesa" | "lenha";
/** Peça na planta: lugar (a, v), giro em relação à frente da vala, etapa. `cells`: chão que ela cava (d < 0) ou aterra (d > 0), em altura sobre `base` com a peça pronta. */
export interface Peca { k: PecaDeComodo; a: number; v: number; f: number; e: number; cells: { i: number; d: number }[] }
/** `x`, `z`: eixo da vala no meio do corredor. `f`: frente da vala. `esq`, `dir`: módulos de cada lado. `a0`, `a1`: paredes laterais. `chao`: altura do piso, plano. */
export interface Comodo { tipo: Tipo; t: Trench; u: number; x: number; z: number; f: number; esq: number; dir: number; a0: number; a1: number; chao: number; pecas: Peca[] }

type P = { x: number; z: number };
export const mundo = (c: { x: number; z: number; f: number }, a: number, v: number): P => { const s = Math.sin(c.f), k = Math.cos(c.f); return { x: c.x + a * k - v * s, z: c.z - a * s - v * k }; };
export const local = (c: { x: number; z: number; f: number }, x: number, z: number): [number, number] => { const s = Math.sin(c.f), k = Math.cos(c.f), X = x - c.x, Z = z - c.z; return [X * k - Z * s, -X * s - Z * k]; };
/** Dentro da câmara (`m` de folga para fora). */
export const naCamara = (c: Comodo, a: number, v: number, m = 0) => a > c.a0 - m && a < c.a1 + m && v > V0 - m && v < V1 + m;
/** Dentro do corredor de entrada, entre a vala e a câmara. */
export const noCorredor = (_: Comodo, a: number, v: number, m = 0) => Math.abs(a) < PORTA + m && v > 1.4 && v <= V0 + 0.01;
export const ocupa = (c: Comodo, x: number, z: number, m = 0) => { const [a, v] = local(c, x, z); return naCamara(c, a, v, m) || noCorredor(c, a, v, m); };

/** Quantos módulos cabem de cada lado numa vala deste comprimento, ou nenhum. */
export function tamanho(L: number, r: Rng): [number, number] | null { if (L < 13) return null; if (L < 20) return [1, 1]; if (L < 28) return r.next() < 0.5 ? [2, 1] : [1, 2]; return [2, 2]; }

/** Traça o dormitório desta vala, ou nada se o terreno não deixa. `livre(x, z, r)`: o que a planta não sabe (móveis, canhões, caixas, outras valas). */
export function planta(T: Terrain, t: Trench, r: Rng, livre: (x: number, z: number, r: number) => boolean, tipo: Tipo = "dormitorio"): Comodo | null {
  const L = Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z), q: [number, number] | null = tipo === "dormitorio" ? tamanho(L, r) : L < 18 ? null : r.next() < 0.5 ? [2, 1] : [1, 2]; if (!q || t.kind || T.fixed(t)) return null; const ux = (t.b.x - t.a.x) / L, uz = (t.b.z - t.a.z) / L;
  for (const [esq, dir] of [q, tipo === "dormitorio" ? [1, 1] : [q[1], q[0]]] as [number, number][]) {
    const a0 = -PORTA - 0.15 - esq * MOD, a1 = PORTA + 0.15 + dir * MOD, lo = Math.max(1.5, -a0 * 0.6), hi = L - Math.max(1.5, a1 * 0.6);
    for (let n = 0; n < 16; n++) {
      const u = r.range(lo, hi), c: Comodo = { tipo, t, u, x: t.a.x + ux * u, z: t.a.z + uz * u, f: t.face, esq, dir, a0, a1, chao: 0, pecas: [] }; let sum = 0, m = 0, low = 1e9, top = -1e9, ok = true;
      for (let v = 2.6; v <= V1 + 1.3 && ok; v += 0.8) for (let a = a0 - 1.3; a <= a1 + 1.35; a += 0.8) {
        if (v < V0 - 1 && Math.abs(a) > 1.6) continue; const p = mundo(c, a, v), i = T.idx(p.x, p.z), h = T.base[i]; if (p.x < 6 || p.z < 6 || p.x > W - 6 || p.z > D - 6 || h < 1.3 || T.cov[i] > 0.25 || T.dig[i] < -0.2 || HOSPITAL.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 16)) { ok = false; break; }
        if (naCamara(c, a, v, 0.3)) { sum += h; m++; low = Math.min(low, h); top = Math.max(top, h); }
      }
      if (!ok || top - low > 0.9) continue; for (let v = 2.5; v <= V1 + 0.3 && ok; v += 1.2) for (let a = a0 - 0.3; a <= a1 + 0.9; a += 1.2) { const e = v < V0 ? 0 : Math.min(a, a1 + 0.3), p = mundo(c, e, v); if (!livre(p.x, p.z, 0.75)) { ok = false; break; } } if (!ok) continue;
      c.chao = Math.min(sum / m, low + 0.35) - FUNDO; c.pecas = pecas(T, c, r); return c;
    }
  } return null;
}

/** Quanto cada peça de terra cava ou aterra, no terreno como está agora: refeito quando a obra começa, porque pode ter caído granada ali desde o traçado. */
export function terra(T: Terrain, c: Comodo, L = c.pecas) {
  const ramal = L.find((q) => q.k === "ramal")!, covas = L.filter((q) => q.k === "cova"), R = Math.max(-c.a0, c.a1) + V1 + 3; ramal.cells = []; for (const q of covas) q.cells = [];
  for (let z = Math.floor(c.z - R); z <= c.z + R; z++) for (let x = Math.floor(c.x - R); x <= c.x + R; x++) {
    const [a, v] = local(c, x, z), i = T.idx(x, z), b = T.base[i]; let d = 0, dono: Peca | null = null, bd = 1e9; if (v < 1.3) continue;
    if (naCamara(c, a, v, 0.55)) d = c.chao - b; else if (Math.abs(a) <= PORTA + 0.3 && v < V0) { const k = Math.min(1, Math.max(0, (v - 1.8) / (V0 - 1.8))); d = -0.92 * (1 - k) + (c.chao - b) * k; }
    else if (v > V0 - 0.6 && naCamara(c, a, v, 2.1) && !naCamara(c, a, v, 1.2)) d = 0.26; if (!d || T.dig[i] < d) continue;
    if (Math.abs(a) <= PORTA + 0.3) dono = ramal; else for (const q of covas) if (Math.abs(q.a - a) < bd) { bd = Math.abs(q.a - a); dono = q; } dono!.cells.push({ i, d });
  }
}

/** Meio de cada módulo, da esquerda para a direita. */
export const modulos = (c: Comodo) => [...Array.from({ length: c.esq }, (_, k) => -PORTA - 0.15 - MOD * (c.esq - k - 0.5)), ...Array.from({ length: c.dir }, (_, k) => PORTA + 0.15 + MOD * (k + 0.5))];

function pecas(T: Terrain, c: Comodo, r: Rng): Peca[] {
  const M = modulos(c), L: Peca[] = [], put = (k: PecaDeComodo, a: number, v: number, f: number, e: number) => { const p: Peca = { k, a, v, f, e, cells: [] }; L.push(p); return p; }, s = c.dir > c.esq || (c.dir === c.esq && c.tipo === "descanso") ? 1 : -1; put("ramal", 0, 3.2, 0, 0); for (const a of M) put("cova", a, 5.6, 0, 1); terra(T, c, L);
  for (const a of M) put("escora", a, V0, 0, 2); // parede do lado do inimigo; as laterais têm dois panos cada
  for (const v of [V0 + MOD / 2, V0 + MOD * 1.5]) { put("escora", c.a0, v, -Math.PI / 2, 2); put("escora", c.a1, v, Math.PI / 2, 2); }
  if (c.tipo === "descanso") { // `s`: lado maior, o da fogueira
    const m = s * (PORTA + 0.15 + MOD), w = s * -1.75, giro = (s * Math.PI) / 2, fogo = 5.62; put("banco", s > 0 ? c.a1 - 0.32 : c.a0 + 0.32, fogo, -giro, 3); put("banco", m, V1 - 0.28, 0, 3); put("banco", m, V0 + 0.34, Math.PI, 3);
    put("telhado", w, (V0 + VB) / 2, 0, 4); put("mesa", w, 5.2, giro, 5); put("fogueira", m, fogo, 0.35, 5); put("lenha", w - s * 0.15, V1 - 0.35, 0, 5); put("poste", 0, V1 - 0.12, s > 0 ? 0 : Math.PI, 5); return L;
  }
  for (const a of M) for (const k of [-0.425, 0.425]) put("tarimba", a + k, (V0 + VB) / 2, 0, 3);
  for (const a of M) put("telhado", a, (V0 + VB) / 2, 0, 4);
  const e = r.next() < 0.5 ? -1 : 1; put("poste", e * (PORTA + 0.15), VB + 0.12, 0, 5); put("bau", e < 0 ? c.a0 + 0.35 : c.a1 - 0.35, V1 - 0.5, e * -Math.PI / 2, 5); put("banco", -e * 1.7, V1 - 0.28, 0, 5); return L;
}

// ---------- por onde se anda ----------
// As paredes são riscos retos na planta; entre elas, uns poucos pontos de passagem bem folgados. O caminho é o mais curto por esses pontos, refeito a cada passo: por isso ninguém fica indo e vindo.
/** Fim das paredes do corredor, do lado da vala, e onde elas ficam. */
const BOCA = 1.9, PC = PORTA + 0.05;
/** `R`: riscos [vertical?, posição, de, até, folga no começo, folga no fim]. `N`: pontos de passagem. `D`: distância entre eles, a pé. */
interface Grafo { R: [boolean, number, number, number, number, number][]; N: [number, number][]; D: number[][] }
const grafos = new WeakMap<Comodo, Grafo>();
function grafo(c: Comodo): Grafo {
  let g = grafos.get(c); if (g) return g; const camas = c.tipo === "dormitorio", F = camas ? VB + 0.3 : V0 + 0.7, fim = camas ? VB : V0, k = 0.3, q = 0.55, R: Grafo["R"] = [[true, c.a0, V0, V1, k, k], [true, c.a1, V0, V1, k, k], [false, V1, c.a0, c.a1, k, k], [false, V0, c.a0, -PC, k, 0.02], [false, V0, PC, c.a1, 0.02, k], [true, -PC, BOCA, fim, 0.25, 0.12], [true, PC, BOCA, fim, 0.25, 0.12]];
  const N: Grafo["N"] = [[c.a0 - q, V0 - q], [c.a1 + q, V0 - q], [c.a1 + q, V1 + q], [c.a0 - q, V1 + q], [-PC - 0.4, BOCA - 0.4], [PC + 0.4, BOCA - 0.4], [0, 1.05], [0, F]];
  if (camas) for (const [n, s] of [[c.esq, -1], [c.dir, 1]]) for (let i = 0; i < n * 2; i++) { const a = PORTA + 0.15 + (i * MOD) / 2; if (i) R.push([true, s * a, V0, VB, 0.02, 0.12]); N.push([s * (a + MOD / 4), F]); }
  const D = N.map((p) => N.map((o) => (cruza(R, p, o, true) ? 1e6 : Math.hypot(p[0] - o[0], p[1] - o[1]) + 0.01))); for (let m = 0; m < N.length; m++) for (let i = 0; i < N.length; i++) for (let j = 0; j < N.length; j++) D[i][j] = i === j ? 0 : Math.min(D[i][j], D[i][m] + D[m][j]);
  g = { R, N, D }; grafos.set(c, g); return g;
}
/** O trecho p-q corta alguma parede? `largo`: conta a folga das pontas, para o corpo não raspar na quina. */
function cruza(R: Grafo["R"], p: [number, number], q: [number, number], largo: boolean) {
  for (const [vert, k, lo, hi, e0, e1] of R) { const a = vert ? 0 : 1, s = p[a] - k, d = q[a] - k; if (s * d >= 0) continue; const u = p[1 - a] + ((q[1 - a] - p[1 - a]) * s) / (s - d); if (u > lo - (largo ? e0 : 0.02) && u < hi + (largo ? e1 : 0.02)) return true; } return false;
}
/** Um passo de (x, z) a (gx, gz) atravessa parede? */
export const parede = (c: Comodo, x: number, z: number, gx: number, gz: number) => cruza(grafo(c).R, local(c, x, z), local(c, gx, gz), false);
/** Por onde passar para ir de (x, z) a (gx, gz): quem entra ou sai usa a porta, e quem não tem nada a fazer ali dá a volta. Devolve o próximo ponto, ou nada se o caminho direto serve. */
export function passagem(c: Comodo, x: number, z: number, gx: number, gz: number): P | null {
  const { R, N, D } = grafo(c), A = local(c, x, z), B = local(c, gx, gz); if (!cruza(R, A, B, true)) return null; let bi = -1, bd = 1e5; const fim = N.map((p) => (cruza(R, p, B, true) ? 1e6 : Math.hypot(p[0] - B[0], p[1] - B[1])));
  N.forEach((p, i) => { const d = Math.hypot(p[0] - A[0], p[1] - A[1]); if (d >= bd || cruza(R, A, p, true)) return; for (let j = 0; j < N.length; j++) if (d + D[i][j] + fim[j] < bd) { bd = d + D[i][j] + fim[j]; bi = i; } }); return bi < 0 ? null : mundo(c, N[bi][0], N[bi][1]);
}
/** O ponto fora da câmara mais perto deste, para quem não tem o que fazer lá dentro. */
export function fora(c: Comodo, x: number, z: number): P {
  const [a, v] = local(c, x, z), m = 0.7, L: [number, number, number][] = [[a - c.a0, c.a0 - m, v], [c.a1 - a, c.a1 + m, v], [V1 - v, a, V1 + m]]; L.sort((p, q) => p[0] - q[0]); return mundo(c, L[0][1], L[0][2]);
}
