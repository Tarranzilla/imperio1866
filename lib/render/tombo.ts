// O cavalo caindo: os 32 pontos do acordo (`cavalo.ts`) entregues à física (`fisica.ts`), e o impulso do cavaleiro que ele derruba.
// O tronco é rígido e pesado; as pernas são correntes de dobradiças que dobram todas no mesmo plano, com o eixo herdado da junta de cima, porque o cavalo quase não abre nem torce as pernas.
// Cada modo de cair é só a ordem em que as pernas perdem a força, mais o tombo que o corpo ganha quando elas travam no chão. O resto é peso.
import { NP, P, REPOUSO, FIXOS, LORO, quieto, type Gestos } from "./cavalo.ts";
import { Articulado, PASSO, RADS, type Cap, type Esqueleto, type Estorvo, type Link, type Pile, type Toco, type V } from "./fisica.ts";
import { J, NJ, type Rag } from "./ragdoll.ts";

export type Modo = "desaba" | "ajoelha" | "senta" | "mergulha" | "capota" | "estouro";
const hyp = Math.hypot, lim = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), sobe = (a: number, b: number, v: number) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Sorteio próprio, para a queda depender só da semente. */
const sorteio = (s: number) => () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- o corpo ----------
const D2 = (a: number, b: number) => hyp(...REPOUSO[a].map((v, e) => v - REPOUSO[b][e]));
const { GAR, LOM, CER, EST, VEN, QUA, OMB, COT, CAR, BOD, CAD, SOL, JAR, BOT, CAT, PE1, PE2, NUC, FOC, RA0, RA1, RA2 } = P;
const pe = <T>(f: (e: 0 | 1) => T[]) => [...f(0), ...f(1)];
/** Raio de contato com o chão. */
const RAIO = (() => { const r = new Array<number>(NP).fill(0.05), poe = (j: number, v: number) => { r[j] = v; if (j >= QUA && j < PE1) r[j + 1] = v; }; for (const [j, v] of [[GAR, 0.11], [LOM, 0.11], [CER, 0.14], [EST, 0.065], [VEN, 0.06], [QUA, 0.115], [OMB, 0.06], [COT, 0.065], [CAR, 0.05], [BOD, 0.042], [CAD, 0.063], [SOL, 0.085], [JAR, 0.055], [BOT, 0.042], [CAT, 0.063], [PE1, 0.1], [PE2, 0.085], [NUC, 0.085], [FOC, 0.055], [RA0, 0.05], [RA1, 0.055], [RA2, 0.055]]) poe(j, v); return r; })();
/** Leveza de cada ponto: o inverso da massa dele, com as pontas das pernas engordadas para a conta não tremer. */
const CEDE = (() => { const r = new Array<number>(NP).fill(1), poe = (j: number, v: number) => { r[j] = v; if (j >= QUA && j < PE1) r[j + 1] = v; }; for (const [j, v] of [[GAR, 0.28], [LOM, 0.28], [CER, 0.28], [EST, 0.33], [VEN, 0.36], [QUA, 0.4], [OMB, 0.42], [COT, 1], [CAR, 2.2], [BOD, 3.4], [CAD, 4], [SOL, 0.75], [JAR, 1.9], [BOT, 3], [CAT, 3.8], [PE1, 0.6], [PE2, 0.7], [NUC, 0.8], [FOC, 1.3], [RA0, 1.5], [RA1, 5], [RA2, 6]]) poe(j, v); return r; })();
const ATRITO = 0.8;
const PEITO = [LOM, CER, EST, VEN, OMB, OMB + 1, PE1], BACIA = [GAR, QUA, QUA + 1, RA0, LOM];
const ELOS: Link[] = (() => {
  const L: Link[] = []; for (const g of [PEITO, BACIA]) for (let i = 0; i < g.length; i++) for (let k = i + 1; k < g.length; k++) L.push([g[i], g[k], D2(g[i], g[k]), 0]);
  // a garupa dobra um pouco no lombo, e só um pouco
  const folga = (a: number, b: number, f: number) => { const d = D2(a, b); L.push([a, b, d * (1 - f), 1], [a, b, d * (1 + f), 2]); }; folga(VEN, GAR, 0.035); folga(EST, GAR, 0.03); for (const e of [0, 1]) { folga(VEN, QUA + e, 0.05); folga(OMB + e, QUA + e, 0.018); folga(OMB + e, QUA + 1 - e, 0.018); }
  for (const c of [[OMB, COT, CAR, BOD, CAD], [QUA, SOL, JAR, BOT, CAT]]) for (let i = 0; i < 4; i++) for (const e of [0, 1]) L.push([c[i] + e, c[i + 1] + e, D2(c[i], c[i + 1]), 0]);
  for (const [a, b] of [[PE1, PE2], [PE2, NUC], [NUC, FOC], [RA0, RA1], [RA1, RA2]]) L.push([a, b, D2(a, b), 0]);
  L.push([COT, COT + 1, 0.2, 1], [COT, COT + 1, 0.46, 2], [SOL, SOL + 1, 0.2, 1], [SOL, SOL + 1, 0.62, 2]); return L;
})();
/** Costelas e ancas, onde o corpo tem largura e o esqueleto não tem ponto. */
const COSTELA: Toco[] = [-1, 1].flatMap((l) => { const lugar = (x: number, y: number, z: number, r: number): Toco => { // mistura de lombo, ventre e cernelha no plano do meio, e dos ombros para o lado
  const A = REPOUSO[LOM], B = REPOUSO[VEN], C = REPOUSO[CER], c = (z - A[2]) / (C[2] - A[2]), b = (y - A[1] - c * (C[1] - A[1])) / (B[1] - A[1]), s = x / 0.31; return { q: [[LOM, 1 - b - c], [VEN, b], [CER, c], [OMB + 1, s], [OMB, -s]], r }; }; return [...(l > 0 ? [lugar(0, 0.955, 0.56, 0.11)] : []), lugar(0.1 * l, 1.08, 0.3, 0.115), lugar(0.105 * l, 1.08, 0, 0.12), lugar(0.11 * l, 1.12, -0.3, 0.115), lugar(0.1 * l, 0.93, 0.28, 0.075), lugar(0.105 * l, 0.94, -0.1, 0.075)]; });
/** A crina da cauda passa da ponta do sabugo. */
const CRINA: Toco = { q: [[RA1, -0.65], [RA2, 1.65]], r: 0.03 };

// ---------- as juntas ----------
/** Uma junta dobra no plano da perna (`lo` a `hi`, para a frente é positivo) e cede para o lado (`fora`, `dentro`). Tudo em graus, a partir do cavalo em pé. `a` -1: presa ao tronco. `pai`: de quem herda o eixo. */
interface Junta { a: number; m: number; b: number; base: 0 | 1; pai: number; lo: number; hi: number; mole: number; solta: number; fora: number; dentro: number; tom: number }
const JUNTAS: Junta[] = (() => {
  const L: Junta[] = [], par = (a: number, m: number, b: number, base: 0 | 1, pai: number, lo: number, hi: number, mole: number, solta: number, fora: number, dentro: number, tom = 1) => { for (const e of [0, 1]) L.push({ a: a < 0 ? -1 : a + e, m: m + e, b: b + e, base, pai: pai < 0 ? -1 : pai + e, lo, hi, mole, solta, fora, dentro, tom }); };
  par(-1, OMB, COT, 0, -1, -36, 52, 16, 4, 20, 20); par(OMB, COT, CAR, 0, 0, -26, 88, 18, 10, 7, 7); par(COT, CAR, BOD, 0, 2, -136, 4, 20, -34, 5, 5); par(CAR, BOD, CAD, 0, 4, -110, 34, 22, -28, 7, 7);
  par(-1, QUA, SOL, 1, -1, -46, 34, 16, 0, 30, 28); par(QUA, SOL, JAR, 1, 8, -70, 38, 18, 6, 7, 7); par(SOL, JAR, BOT, 1, 10, -20, 100, 18, 4, 4, 4); par(JAR, BOT, CAT, 1, 12, -108, 34, 22, -26, 7, 7);
  L.push({ a: -1, m: PE1, b: PE2, base: 0, pai: -1, lo: -72, hi: 34, mole: 24, solta: -12, fora: 38, dentro: 38, tom: 1.2 }, { a: PE1, m: PE2, b: NUC, base: 0, pai: 16, lo: -44, hi: 36, mole: 22, solta: -4, fora: 36, dentro: 36, tom: 1.2 }, { a: PE2, m: NUC, b: FOC, base: 0, pai: 17, lo: -34, hi: 52, mole: 18, solta: 8, fora: 30, dentro: 30, tom: 1 });
  L.push({ a: -1, m: RA0, b: RA1, base: 1, pai: -1, lo: -95, hi: 14, mole: 40, solta: -6, fora: 60, dentro: 60, tom: 0.6 }, { a: RA0, m: RA1, b: RA2, base: 1, pai: 19, lo: -50, hi: 40, mole: 20, solta: 0, fora: 50, dentro: 50, tom: 0.6 }); return L;
})();
const NT = JUNTAS.length, CAUDA = 19, [OM, CO, CP, BF, QD, SD, JR, BP, P1, P2, CB] = [0, 2, 4, 6, 8, 10, 12, 14, 16, 17, 18];
/** Ângulos do cavalo em pé, direção e eixo de cada osso; e os números das juntas já em radianos. */
const F0 = new Float64Array(NT), S0 = new Float64Array(NT), fi = new Float64Array(NT), si = new Float64Array(NT), D = new Float64Array(NT * 3), A = new Float64Array(NT * 3), B = new Float64Array(18), C = new Float64Array(NT), lg = new Float64Array(NT), /** Quanto o plano de cada junta está definido: some quando o osso de cima aponta para o lado, ao longo do eixo. */ certo = new Float64Array(NT), U = new Float64Array(NT * 3);
const LIMITE = 140, FREIO = 20, NEUTRA = 13, AMORTE = 3, SEGURA = 300;
/** Eixos do peito (0) e da bacia (1): X, Y, Z. */
function bases(p: ArrayLike<number>) {
  for (const [b, i, j, l, r] of [[0, LOM, CER, OMB, OMB + 1], [9, GAR, LOM, QUA, QUA + 1]]) {
    let zx = p[j * 3] - p[i * 3], zy = p[j * 3 + 1] - p[i * 3 + 1], zz = p[j * 3 + 2] - p[i * 3 + 2], d = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1e-6; zx /= d; zy /= d; zz /= d; let xx = p[r * 3] - p[l * 3], xy = p[r * 3 + 1] - p[l * 3 + 1], xz = p[r * 3 + 2] - p[l * 3 + 2]; d = xx * zx + xy * zy + xz * zz; xx -= zx * d; xy -= zy * d; xz -= zz * d; d = Math.sqrt(xx * xx + xy * xy + xz * xz) || 1e-6; xx /= d; xy /= d; xz /= d;
    B[b] = xx; B[b + 1] = xy; B[b + 2] = xz; B[b + 3] = zy * xz - zz * xy; B[b + 4] = zz * xx - zx * xz; B[b + 5] = zx * xy - zy * xx; B[b + 6] = zx; B[b + 7] = zy; B[b + 8] = zz;
  }
}
/** Mede as juntas: `fi` no plano da perna, `si` para o lado do eixo, `D` a direção do osso de baixo, `U` a do de cima, `A` o eixo da dobra. */
function mede(p: ArrayLike<number>) {
  bases(p); for (let j = 0; j < NT; j++) {
    const { m, b, base, pai } = JUNTAS[j], q = j * 3, o = base * 9; let hx: number, hy: number, hz: number, ux: number, uy: number, uz: number, ce = 1;
    if (pai < 0) { hx = -B[o]; hy = -B[o + 1]; hz = -B[o + 2]; ux = -B[o + 3]; uy = -B[o + 4]; uz = -B[o + 5]; }
    else { const t = pai * 3; ux = D[t]; uy = D[t + 1]; uz = D[t + 2]; hx = A[t]; hy = A[t + 1]; hz = A[t + 2]; const d = hx * ux + hy * uy + hz * uz; hx -= ux * d; hy -= uy * d; hz -= uz * d; const l = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1e-6; hx /= l; hy /= l; hz /= l; ce = Math.min(certo[pai], sobe(0.2, 0.55, l)); }
    let vx = p[b * 3] - p[m * 3], vy = p[b * 3 + 1] - p[m * 3 + 1], vz = p[b * 3 + 2] - p[m * 3 + 2]; const l = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6; vx /= l; vy /= l; vz /= l; lg[j] = l;
    U[q] = ux; U[q + 1] = uy; U[q + 2] = uz; A[q] = hx; A[q + 1] = hy; A[q + 2] = hz; D[q] = vx; D[q + 1] = vy; D[q + 2] = vz;
    fi[j] = Math.atan2((hy * uz - hz * uy) * vx + (hz * ux - hx * uz) * vy + (hx * uy - hy * ux) * vz, ux * vx + uy * vy + uz * vz); const s = lim(vx * hx + vy * hy + vz * hz, -1, 1); si[j] = Math.asin(s); certo[j] = Math.min(ce, sobe(0.2, 0.55, Math.sqrt(1 - s * s)), j < CAUDA ? 1 : 0.3);
  }
}
{ const p = REPOUSO.flat(); mede(p); F0.set(fi); S0.set(si); }
const LO = JUNTAS.map((j, n) => F0[n] + j.lo * RADS), HI = JUNTAS.map((j, n) => F0[n] + j.hi * RADS), SOLTA = JUNTAS.map((j, n) => F0[n] + j.solta * RADS), MOLE = JUNTAS.map((j) => j.mole * RADS);
/** Limites para o lado: o eixo aponta para a esquerda, então "fora" é positivo na perna E e negativo na D. */
const SL = JUNTAS.map((j, n) => S0[n] - (j.b >= QUA && j.b < PE1 && (j.b - QUA) % 2 === 0 ? j.dentro : j.fora) * RADS), SH = JUNTAS.map((j, n) => S0[n] + (j.b >= QUA && j.b < PE1 && (j.b - QUA) % 2 === 0 ? j.fora : j.dentro) * RADS);

// ---------- o que não se atravessa ----------
const CAPAS: Cap[] = [
  [LOM, VEN, 0.46, CER, EST, 0.46, 0.215, 0.215], [LOM, VEN, 0.44, QUA, QUA + 1, 0.5, 0.215, 0.18], [CER, EST, 0.46, OMB, OMB + 1, 0.5, 0.2, 0.14], // 0 a 2: barriga, garupa e peito
  [PE1, PE2, 0.35, PE2, PE2, 0, 0.1, 0.09], [PE2, PE2, 0, NUC, NUC, 0, 0.09, 0.08], [NUC, FOC, 0.1, FOC, FOC, 0, 0.1, 0.055], // 3 a 5: pescoço e cabeça
  ...pe((e): Cap[] => [[COT + e, CAR + e, 0.25, CAR + e, CAR + e, 0, 0.055, 0.045], [CAR + e, CAR + e, 0, BOD + e, BOD + e, 0, 0.045, 0.038], [BOD + e, BOD + e, 0, CAD + e, CAD + e, 0, 0.036, 0.052], // 6 a 8 e 13 a 15: antebraço, canela e casco
    [QUA + e, SOL + e, 0.6, SOL + e, SOL + e, 0, 0.09, 0.085], [SOL + e, JAR + e, 0.1, JAR + e, JAR + e, 0, 0.075, 0.05], [JAR + e, JAR + e, 0, BOT + e, BOT + e, 0, 0.05, 0.038], [BOT + e, BOT + e, 0, CAT + e, CAT + e, 0, 0.036, 0.052]]), // 9 a 12 e 16 a 19: coxa, perna, canela e casco
];
const PARES: [number, number][] = (() => {
  const L: [number, number][] = [], E = 6, Dd = 13; for (const i of [0, 1, 2]) for (const k of [0, 1, 2]) if (Math.abs(i - k) < 2 || i + k > 1) L.push([E + i, Dd + k]); for (const i of [3, 4, 5, 6]) for (const k of [3, 4, 5, 6]) if (Math.abs(i - k) < 3) L.push([E + i, Dd + k]);
  for (const f of [E, Dd]) { for (const t of [E, Dd]) for (const i of [1, 2]) for (const k of [4, 5, 6]) L.push([f + i, t + k]); for (const i of [0, 1, 2]) L.push([f + i, 0]); for (const i of [1, 2]) L.push([f + i, 2], [f + i, 1]); for (const i of [4, 5, 6]) L.push([f + i, 0], [f + i, 1]); for (const i of [0, 1, 2]) L.push([f + i, 5]); L.push([f + 1, 4], [f + 2, 4], [f, 4]); }
  L.push([5, 0], [5, 2], [4, 0], [4, 2]); return L;
})();

export const CAVALO: Esqueleto = {
  n: NP, raio: RAIO, cede: CEDE, elos: ELOS, bases: [], bolas: [], dobras: [], capas: CAPAS, pares: PARES, giro: () => 0.5, leves: [RA1, RA2], apoiados: RAIO.map((_, j) => j < COT), pes: [CAD, CAD + 1, CAT, CAT + 1], quedas: [...COSTELA.map((_, i) => NP + i), EST, VEN, QUA, QUA + 1],
  limite: LIMITE, freio: FREIO, neutra: NEUTRA, amorte: AMORTE, segura: SEGURA, partes: 4, voltas: 3, teto: 0.1, tocos: [...COSTELA, CRINA], atrito: ATRITO, sono: 0.0022, sai: 0.0015, prazo: 9,
  relevo: [[LOM, VEN, 0.46, 0.225], [CER, EST, 0.46, 0.225], [GAR, LOM, 0.5, 0.2], [QUA, QUA + 1, 0.5, 0.21], [OMB, OMB + 1, 0.5, 0.2], [PE1, PE2, 0.4, 0.13], [PE2, NUC, 0, 0.1], [PE2, NUC, 0.6, 0.09], [NUC, FOC, 0.3, 0.1], [NUC, FOC, 0.8, 0.07], ...pe((e): [number, number, number, number][] => [[COT + e, CAR + e, 0.4, 0.06], [CAR + e, BOD + e, 0, 0.05], [BOD + e, CAD + e, 0.5, 0.05], [QUA + e, SOL + e, 0.8, 0.1], [SOL + e, JAR + e, 0.5, 0.07], [JAR + e, BOT + e, 0, 0.055], [JAR + e, BOT + e, 0.7, 0.045]])],
};
/** Partes do tronco que, no chão ou quase nele, com as pernas dobradas por baixo, dizem que ele caiu. */
const TOCAM = [...CAVALO.quedas, CER, GAR, LOM, OMB, OMB + 1];
/** Giro do tronco quando deitado: quase chapado, com o ventre um pouco para baixo. */
const ALVO = 78 * RADS;
const TRONCO = [GAR, LOM, CER, EST, VEN, QUA, QUA + 1, OMB, OMB + 1, PE1], TUDO = CEDE.map((_, j) => j);
const MASSA = CEDE.map((v) => 1 / v), TOTAL = MASSA.reduce((a, b) => a + b, 0);
/** Centro do tronco e quanto ele resiste a girar em volta de cada eixo do peito. */
const INERCIA = (() => { bases(REPOUSO.flat()); const s = TRONCO.reduce((a, j) => a + MASSA[j], 0), c = [0, 1, 2].map((e) => TRONCO.reduce((a, j) => a + MASSA[j] * REPOUSO[j][e], 0) / s); return [0, 3, 6].map((b) => TRONCO.reduce((a, j) => { const d = REPOUSO[j].map((v, e) => v - c[e]), u = d[0] * B[b] + d[1] * B[b + 1] + d[2] * B[b + 2]; return a + MASSA[j] * (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - u * u); }, 0)); })();
/** O que as pernas, o pescoço e a cauda devolvem ao tronco quando giram nele: com velocidade (0 a 2) e sem (3 a 5). */
const volta = new Float64Array(6);
/** Onde os loros se prendem, nos eixos do peito a partir da cernelha. */
const LOROS = (() => { bases(REPOUSO.flat()); return [-1, 1].map((l): V => { const d = [FIXOS.loro[0] * l, FIXOS.loro[1] - REPOUSO[CER][1], FIXOS.loro[2] - REPOUSO[CER][2]]; return [0, 3, 6].map((o) => d[0] * B[o] + d[1] * B[o + 1] + d[2] * B[o + 2]) as V; }); })();

/** Quando cada par de pernas cede, em segundos: até quando segura e quanto demora a afrouxar. E por quanto tempo o pescoço ainda manda na cabeça. */
const CEDER: Record<Modo, { mao: [number, number]; pe: [number, number]; nuca: [number, number] }> = {
  desaba: { mao: [0.03, 0.16], pe: [0.1, 0.24], nuca: [0.1, 0.3] }, ajoelha: { mao: [0.02, 0.18], pe: [0.75, 0.35], nuca: [0.5, 0.45] }, senta: { mao: [0.95, 0.35], pe: [0.02, 0.2], nuca: [0.8, 0.5] },
  mergulha: { mao: [0, 0.1], pe: [0.2, 0.22], nuca: [0.2, 0.3] }, capota: { mao: [0.14, 0.06], pe: [0.2, 0.2], nuca: [0.12, 0.2] }, estouro: { mao: [0, 0.06], pe: [0, 0.08], nuca: [0.02, 0.15] },
};
/** Como as pernas se recolhem ao ceder, em graus a partir do cavalo em pé: ombro, cotovelo, carpo e boleto; quadril, soldra, jarrete e boleto. */
const DOBRADA = { mao: [-6, 48, -118, -60], ajoelhada: [6, 34, -112, -50], pe: [24, -52, 74, -40], sentada: [30, -58, 88, -30] };

/** Um cavalo caindo. */
export class Tombo extends Articulado {
  readonly g: Gestos = quieto(); modo: Modo = "desaba"; /** Para que lado ele deita: 1, o direito dele (+x), por baixo. */ lado: 1 | -1 = 1;
  private r: () => number; private t = 0; private jaCaiu = false; private pose = new Float64Array(NT); private alvo = new Float64Array(NT); private firme = new Float64Array(NT); private lados = new Float64Array(NT); /** Quanto cada junta andou na última conta. */ private anda = new Float64Array(NT * 2); private abre = new Float64Array(NT * 2); private desvio = new Float32Array(ELOS.length); private desfaz = 1;
  private mao: number[] = [0, 0, 0, 0]; private pes: number[] = [0, 0, 0, 0]; private nuca = [0, 0]; /** Quanto cada perna ainda segura: mãos E e D, pés E e D. */ private apoio = new Float64Array(4); private arfa = 0; private rola = 6; /** Folga a mais de ombros e quadris para o lado, enquanto o corpo rola por cima das pernas. */ private frouxo = 0; private toca = -1; private deita = -1; private coices: { t: number; q: number; f: number }[] = []; private arfadas: number[] = []; private fim = 0; /** Quanto o corpo se debate agora: solta o freio de quem já se deitou. */ private bate = 0; private loros = new Float32Array(12);
  constructor(k: number, seed: number) { super(CAVALO, k); this.r = sorteio((seed * 2654435761) >>> 0); this.was = new Float32Array(NT * 2); this.peso = new Float32Array(NP).fill(1); this.agarra = new Float32Array(NP).fill(ATRITO); this.sobra = new Float32Array(ELOS.length); this.span = 1e-3; }

  cai(p: ArrayLike<number>, vel: ArrayLike<number>, o: { v: number; f: number; dx: number; dz: number; forca: number }) {
    const { r, k, h } = this, q = this.p, sn = Math.sin(o.f), cs = Math.cos(o.f), de = this.jaCaiu; for (let i = 0; i < NP * 3; i++) this.o[i] = (q[i] = p[i]) - vel[i] * h;
    this.wake(); this.age = this.t = 0; this.toca = this.deita = -1; this.desfaz = 1; this.fim = this.frouxo = this.bate = 0; this.coices = []; this.arfadas = []; this.jaCaiu = true;
    ELOS.forEach(([a, b, l, tipo], n) => { const d = hyp(q[a * 3] - q[b * 3], q[a * 3 + 1] - q[b * 3 + 1], q[a * 3 + 2] - q[b * 3 + 2]) - l * k; this.desvio[n] = tipo === 1 ? Math.min(0, d) : tipo === 2 ? Math.max(0, d) : d; }); this.sobra!.set(this.desvio);
    this.joints(0); for (let j = 0; j < NT; j++) { this.pose[j] = fi[j]; this.abre[j * 2] = Math.min(0, fi[j] - LO[j]); this.abre[j * 2 + 1] = Math.max(0, fi[j] - HI[j]); }
    const v = o.v, u = r(), golpe = o.dx * cs - o.dz * sn; // golpe > 0: empurra para a direita dele
    this.modo = de || o.forca > 0.22 ? "estouro" : v < 1.6 ? (u < 0.44 ? "desaba" : u < 0.82 ? "ajoelha" : "senta") : v < 5 ? (u < 0.72 ? "mergulha" : u < 0.88 ? "ajoelha" : "desaba") : u < 0.62 ? "mergulha" : u < 0.88 ? "capota" : "desaba";
    this.lado = r() < 0.25 + lim(golpe, -1, 1) * 0.2 ? 1 : -1; // quase sempre para o lado contrário ao do cavaleiro
    const M = CEDER[this.modo], q0 = () => 0.8 + r() * 0.5, prim = (r() < 0.82) === (this.lado > 0) ? 1 : 0; // a perna do lado para onde ele cai cede antes
    const a = q0(), b = q0(); for (const e of [0, 1]) { const s = e === prim ? 0 : 0.05 + r() * 0.09; this.mao[e] = M.mao[0] * a + s; this.mao[2 + e] = M.mao[1] * q0(); this.pes[e] = M.pe[0] * b + (e === prim ? 0 : 0.06 + r() * 0.12); this.pes[2 + e] = M.pe[1] * q0(); } this.nuca = [M.nuca[0] * q0(), M.nuca[1] * q0()];
    this.rola = (9 + r() * 5); this.arfa = this.modo === "capota" ? 2.9 + r() * 0.9 : this.modo === "mergulha" ? 0.16 * v * (0.7 + r() * 0.5) : 0;
    if (this.modo === "estouro") { const f = Math.max(0.12, o.forca), w = this.lado = golpe > 0 ? 1 : -1; // o sopro levanta e faz rodar; as pernas ficam para trás
      this.corpo(o.dx * (0.8 + f * 2.6) * q0(), (0.9 + f * 2.5) * q0(), o.dz * (0.8 + f * 2.6) * q0(), (r() - 0.5) * (1 + f * 2.4), (r() - 0.5) * (1 + f * 2.4), -w * (0.5 + f * 2.2) * (0.6 + r() * 0.8)); for (let j = COT; j < PE1; j++) this.push(j, -o.dx * f * 1.5 * r(), 0, -o.dz * f * 1.5 * r()); }
    else { const s = this.lado * (0.12 + r() * 0.22); this.corpo(cs * s, 0, -sn * s, 0, (r() - 0.5) * (0.4 + v * 0.07), -this.lado * (0.15 + r() * 0.3)); if (o.forca > 0) this.corpo(o.dx * o.forca * 2, 0, o.dz * o.forca * 2, 0, 0, 0); }
    if (!de && r() < (this.modo === "estouro" ? 0.15 : 0.42)) { const n = 2 + Math.floor(r() * 4), c = r() < 0.5 ? 0 : 1, passo = 0.62 + r() * 0.35; let t = 0.5 + r() * 0.8; for (let i = 0; i < n; i++) { this.coices.push({ t, q: r() < 0.7 ? c : 1 - c, f: (1 - i / (n + 1)) * (0.7 + r() * 0.5) }); t += passo * (0.85 + r() * 0.4) * (1 + i * 0.08); } }
    if (!de && r() < 0.5) { let t = 0.7 + r() * 0.8; for (let i = 0, n = 1 + Math.floor(r() * 2.5); i < n; i++) { this.arfadas.push(t); t += 1 + r() * 0.5; } }
    this.g.pes ??= [[0, 0, 0], [0, 0, 0]]; if (!de) { this.estribos(0); const w = [0, 1, 2].map((e) => vel[CER * 3 + e]); for (const e of [3, 9]) this.loros.set(w, e); }
  }

  /** O chão mudou sob o corpo morto: ele volta a cair, sem o freio de quem já tinha assentado. */
  wake() { super.wake(); this.toca = this.deita = -1; this.fim = this.bate = 0; this.coices = []; this.arfadas = []; }
  /** Soma ao corpo inteiro uma velocidade e um giro (rad/s) em volta dos eixos do peito: X arfa (positivo mergulha), Y guina, Z rola. */
  private corpo(x: number, y: number, z: number, gx: number, gy: number, gz: number) {
    bases(this.p); const p = this.p; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < NP; j++) { cx += p[j * 3] * MASSA[j]; cy += p[j * 3 + 1] * MASSA[j]; cz += p[j * 3 + 2] * MASSA[j]; } cx /= TOTAL; cy /= TOTAL; cz /= TOTAL;
    const wx = B[0] * gx + B[3] * gy + B[6] * gz, wy = B[1] * gx + B[4] * gy + B[7] * gz, wz = B[2] * gx + B[5] * gy + B[8] * gz; for (let j = 0; j < NP; j++) { const a = p[j * 3] - cx, b = p[j * 3 + 1] - cy, c = p[j * 3 + 2] - cz; this.push(j, x + wy * c - wz * b, y + wz * a - wx * c, z + wx * b - wy * a); }
  }
  /** Giro do tronco agora, nos eixos do peito: arfa, guina e rola. */
  private giros(): [number, number, number] {
    const { p, o, h } = this, v = (j: number, e: number) => (p[j * 3 + e] - o[j * 3 + e]) / h, d = (a: number, b: number, e: number) => v(a, e) - v(b, e), L = hyp(p[GAR * 3] - p[CER * 3], p[GAR * 3 + 1] - p[CER * 3 + 1], p[GAR * 3 + 2] - p[CER * 3 + 2]) || 1, H = 0.41 * this.k;
    let y = 0, x = 0, r = 0; for (let e = 0; e < 3; e++) { y += d(GAR, CER, e) * B[3 + e]; x += d(CER, GAR, e) * B[e]; r += d(EST, CER, e) * B[e]; } return [y / L, x / L, r / H];
  }
  private pisa(j: number) { return this.c[j * 7 + 4] > 0; }

  protected ritmo(n: number) {
    this.contem(); if (n) return; const { p, k } = this, dt = PASSO, t = (this.t += dt), M = this.modo, { firme, alvo, pose } = this, peso = this.peso!; if (this.desfaz > 0) { this.desfaz = Math.max(0, this.desfaz - dt / 0.2); const u = this.desfaz * this.desfaz; for (let i = 0; i < ELOS.length; i++) this.sobra![i] = this.desvio[i] * u; if (!this.desfaz) this.abre.fill(0); }
    bases(p); const [arf, gui, rol] = this.giros(), alto = B[1], up = B[4]; let tronco = false; for (const j of TOCAM) { const b = j * 7; if (this.c[b] > -1e8 && (this.c[b + 4] > 0 || (j < NP && p[j * 3 + 1] - this.c[b] < 0.14 * k))) tronco = true; } if (tronco && this.toca < 0) this.toca = t;
    if (this.deita < 0) { if (this.toca >= 0 && Math.abs(alto) > 0.8 && Math.abs(rol) < 1.2) this.deita = t; } else if (Math.abs(alto) < 0.6) this.deita = -1;
    // pernas: primeiro seguram a pose, depois se recolhem, depois são só peso
    let frente = 0, tras = 0; const ap = this.apoio.fill(0); const dobra = (j: number, q: number[], tom: number, puxa: number) => { for (let i = 0; i < 4; i++) { const n = j + i * 2; firme[n] = Math.max(tom, puxa); alvo[n] = tom > puxa ? pose[n] : F0[n] + q[i] * RADS; } };
    for (const e of [0, 1]) {
      const a = 1 - sobe(this.mao[e], this.mao[e] + this.mao[2 + e], t), b = 1 - sobe(this.pes[e], this.pes[e] + this.pes[2 + e], t), ga = t - this.mao[e], gb = t - this.pes[e];
      dobra(OM + e, M === "ajoelha" ? DOBRADA.ajoelhada : DOBRADA.mao, a, M === "estouro" ? 0 : (M === "ajoelha" ? 0.5 : 0.3) * (1 - sobe(0.25, M === "ajoelha" ? 1.1 : 0.6, ga)) * sobe(-0.02, 0.05, ga)); dobra(QD + e, M === "senta" ? DOBRADA.sentada : DOBRADA.pe, b, M === "estouro" ? 0 : (M === "senta" ? 0.4 : 0.16) * (1 - sobe(0.3, M === "senta" ? 1.2 : 0.7, gb)) * sobe(-0.02, 0.05, gb));
      if (this.pisa(CAD + e) || this.pisa(BOD + e)) ap[e] = a; if (this.pisa(CAT + e) || this.pisa(BOT + e)) ap[2 + e] = b;
      if (M === "ajoelha" && this.pisa(CAR + e)) ap[e] = Math.max(ap[e], 0.62 * (1 - sobe(0.35, 0.95, ga))); if (M === "senta" && this.pisa(JAR + e)) ap[2 + e] = Math.max(ap[2 + e], 0.3 * (1 - sobe(0.3, 0.9, gb)));
    }
    frente = Math.max(ap[0], ap[1]); tras = Math.max(ap[2], ap[3]);
    const nu = 1 - sobe(this.nuca[0], this.nuca[0] + this.nuca[1], t); for (const j of [P1, P2, CB]) { firme[j] = nu * 0.8; alvo[j] = pose[j]; } if (M === "senta") alvo[P1] = F0[P1] + 12 * RADS;
    for (let j = 0; j < NP; j++) { const z = j === CER || j === EST || j >= PE1 && j < RA0 ? 1 : j === GAR || j >= RA0 ? 0 : j === LOM || j === VEN ? 0.5 : -1; peso[j] = z < 0 ? 1 : 1 - 0.97 * (frente * z + tras * (1 - z)); } for (const e of [0, 1]) { peso[OMB + e] = 1 - 0.97 * ap[e]; peso[QUA + e] = 1 - 0.97 * ap[2 + e]; }
    for (const e of [0, 1]) for (const [q, a, w] of [[COT, 6, ap[e]], [SOL, 6, ap[2 + e]]]) for (let i = 0; i < a; i += 2) this.agarra![q + e + i] = this.agarra![(q === COT ? CAD : CAT) + e] = this.toca < 0 ? ATRITO : 0.12 + 0.48 * Math.max(w, sobe(0.4, 1.6, this.deita < 0 ? 0 : t - this.deita)); // perna mole por baixo do corpo escorrega de lado, e não o escora
    // mão que falha esticada à frente: o joelho dobra e recolhe o casco, que escorrega; presa ao chão, ela dobraria ao contrário
    for (const e of [0, 1]) { const n = CP + e, solta = t - this.mao[e], reta = solta < 0 ? 0 : sobe(-60 * RADS, -25 * RADS, this.was[n] - F0[n]); if (!reta) continue; for (const j of [CAD, BOD]) this.agarra![j + e] *= 1 - 0.92 * reta; if (this.toca < 0 || t - this.toca < 0.5) { firme[n] = Math.max(firme[n], 1.1 * reta); alvo[n] = F0[n] - 70 * RADS; } }
    // as mãos que falham aram o chão e freiam o corpo
    if (this.toca < 0 && M !== "estouro" && M !== "senta") { let ara = false; for (const j of [CAR, CAR + 1, BOD, BOD + 1, CAD, CAD + 1]) if (this.pisa(j)) ara = true; const v = (e: number) => (p[CER * 3 + e] - this.o[CER * 3 + e]) / this.h, vx = v(0), vz = v(2), s = hyp(vx, vz); if (ara && s > 1.5) this.corpo((-vx / s) * 7 * dt, 0, (-vz / s) * 7 * dt, 0, 0, 0); }
    this.agarra![RA1] = this.agarra![RA2] = 0.15; for (const j of [RA0, RA1, RA2]) for (let e = 0; e < 3; e++) { const a = j * 3 + e, b = RA0 * 3 + e; this.o[a] += (p[a] - this.o[a] - p[b] + this.o[b]) * 0.09; } // as crinas seguram a cauda no ar
    // no chão, ninguém gira como pião
    const alta = (M === "capota" || M === "estouro") && t < 1.5;
    const piao = gui * B[4] + rol * B[7] + arf * B[1]; if (Math.abs(piao) > 1.5) { const d = (Math.sign(piao) * 1.5 - piao) * 0.3; this.corpo(0, 0, 0, B[1] * d, B[4] * d, B[7] * d); }
    // o corpo passa por cima das mãos que travaram; e, no chão, tomba para um lado
    if (this.arfa > 0) { const cabe = M === "capota" ? (up > -0.75 ? 1 : 0) : up > 0.6 && this.toca < 0 ? 1 : 0; if (M === "capota" && t < this.mao[0] + 0.05) for (const j of [CAD, CAD + 1, BOD, BOD + 1]) if (this.pisa(j)) for (const e of [0, 2]) this.o[j * 3 + e] = p[j * 3 + e]; const falta = this.arfa - arf; if (cabe && falta > 0 && t < 1.6) this.corpo(0, 0, 0, Math.min(falta, (M === "capota" ? 26 : 12) * dt), 0, 0); if (t > 1.6) this.arfa = 0; }
    if (Math.abs(arf) > 3.9) this.corpo(0, 0, 0, (Math.sign(arf) * 3.9 - arf) * 0.5, 0, 0); if (Math.abs(rol) > 5.2) this.corpo(0, 0, 0, 0, 0, (Math.sign(rol) * 5.2 - rol) * 0.5);
    const cair = this.toca >= 0 ? 1 + Math.min(4, Math.max(0, t - this.toca - 0.25) * 3) : M === "capota" || M === "estouro" ? 0 : sobe(0.06, 0.4, t) * (1 - 0.7 * Math.max(frente, tras));
    if (this.toca >= 0 && !alta) { let v = 0; for (const j of TRONCO) v += (p[j * 3 + 1] - this.o[j * 3 + 1]) / this.h / TRONCO.length; if (v > 0.15) this.corpo(0, (0.15 - v) * 0.6, 0, 0, 0, 0); } // carne não quica
    let gira = Math.atan2(-this.lado * alto, up); if (gira < -2.5) gira += 2 * Math.PI; /* de costas: segue para o lado em que já ia */ else if (this.toca >= 0 && gira < -1.1) { this.lado = -this.lado as 1 | -1; gira = -gira; } // foi para o outro lado: acaba de cair por ali
    const w = -rol * this.lado, falta = ALVO - gira, sossego = this.deita < 0 ? 0 : sobe(0.4, 1.1, t - this.deita) * sobe(-0.4, -0.12, falta); if (cair > 0 && sossego < 1) this.tomba(-this.lado * dt * cair * (1 - sossego) * (falta > 0 ? (w < 2.6 ? this.rola * lim(falta * 3, 0, 1) : 0) - (falta < 0.7 ? 3 * w : 0) - (this.toca >= 0 && w < 0 ? 14 * w : 0) : 16 * (lim(falta * 5 + 0.5, -2.8, 0) - w)), gira < 0.9 || gira > 1.9);
    this.frouxo += ((this.toca >= 0 && this.deita < 0 ? 0.26 : 0) - this.frouxo) * (this.deita < 0 ? 0.3 : 0.06);
    if (this.deita >= 0) this.ultimos(t - this.deita);
  }
  /** Nenhuma ponta chicoteia mais depressa, em relação ao tronco, do que um cavalo consegue: pernas a 15 m/s, cabeça e cauda a 8. */
  private contem() {
    const { p, o, h } = this, c = CER * 3, vx = p[c] - o[c], vy = p[c + 1] - o[c + 1], vz = p[c + 2] - o[c + 2]; for (let j: number = COT; j < NP; j++) { if (j === PE1 || j === RA0) continue; const a = j * 3, x = p[a] - o[a] - vx, y = p[a + 1] - o[a + 1] - vy, z = p[a + 2] - o[a + 2] - vz, m = (j < PE1 ? 15 : 8) * h, d = x * x + y * y + z * z; if (d <= m * m) continue; const f = 1 - m / Math.sqrt(d); o[a] += x * f; o[a + 1] += y * f; o[a + 2] += z * f; }
  }
  /** Rola o tronco para o lado, em volta do rumo dele no chão; `tudo`: e as pernas com ele. */
  private tomba(w: number, tudo: boolean) { const p = this.p; let cx = 0, cy = 0, cz = 0; const T = tudo ? TUDO : TRONCO; let s = 0; for (const j of T) { const m = MASSA[j]; s += m; cx += p[j * 3] * m; cy += p[j * 3 + 1] * m; cz += p[j * 3 + 2] * m; } cx /= s; cy /= s; cz /= s; const wx = B[6] * w, wy = 0, wz = B[8] * w; for (const j of T) { const a = p[j * 3] - cx, b = p[j * 3 + 1] - cy, c = p[j * 3 + 2] - cz; this.push(j, wy * c - wz * b, wz * a - wx * c, wx * b - wy * a); } }
  /** Coices e arfadas de quem já está deitado; `t` conta desde que deitou. */
  private ultimos(t: number) {
    const { firme, alvo } = this; let vivo = false; this.bate = 0; for (const c of this.coices) { const u = t - c.t; if (u < 0.6) vivo = true; if (u < 0 || u > 0.5) continue; const puxa = u < 0.25, f = c.f * (puxa ? 1.5 * sobe(0, 0.08, u) : 1 - sobe(0.32, 0.5, u)), q = puxa ? [28, -46, 62, -34] : [-16, 14, -6, 6]; this.bate = Math.max(this.bate, f); for (const j of [SOL, JAR, BOT, CAT]) this.agarra![j + c.q] = 0.12; for (let i = 0; i < 4; i++) { const n = QD + c.q + i * 2; firme[n] = f; alvo[n] = F0[n] + q[i] * RADS; } for (let i = 0; i < 3; i++) { const n = OM + c.q + i * 2; firme[n] = f * 0.35; alvo[n] = F0[n] + (puxa ? [-10, 30, -50] : [14, 4, -12])[i] * RADS; } }
    for (const a of this.arfadas) { const u = t - a; if (u < 0.9) vivo = true; if (u < 0 || u > 0.8) continue; const f = Math.sin((u / 0.8) * Math.PI); firme[P1] = firme[P2] = 0.05 * f; alvo[P1] = F0[P1] + 14 * RADS; alvo[P2] = F0[P2] + 10 * RADS; firme[CB] = 0.08 * f; alvo[CB] = F0[CB] + 26 * RADS; }
    if (vivo) this.calm = 0; else this.fim += PASSO;
  }
  protected solta() { return 1 - sobe(5.8, 8.6, this.age); }
  protected arrasto() { const a = this.deita < 0 ? 0 : 0.05 * (1 - 0.8 * Math.min(1, this.bate)) * sobe(0, 1, this.t - this.deita); return a + 0.05 * sobe(0.3, 1.5, this.fim); }

  protected joints(mode: 0 | 1 | 2) {
    const p = this.p; mede(p); if (mode === 0) { for (let j = 0; j < NT; j++) { this.was[j] = fi[j]; this.was[NT + j] = si[j]; } return; }
    const { was, h, abre } = this, hh = h * h; for (let j = 0; j < NT; j++) { const d = fi[j] - was[j]; if (certo[j] > 0.6) { if (d > Math.PI) fi[j] -= 2 * Math.PI; else if (d < -Math.PI) fi[j] += 2 * Math.PI; } const z = fi[j] > HI[j] + 2.6 ? -2 * Math.PI : fi[j] < LO[j] - 2.6 ? 2 * Math.PI : 0; fi[j] += z; was[j] += z; } // volta por onde passou, a menos que já esteja mais perto pelo outro lado
    if (mode === 1) {
      const tom = NEUTRA * Math.max(0.5, 1 - this.age * 0.3); for (let j = 0; j < NT; j++) {
        const f = fi[j], w = this.firme[j], v = lim((f - was[j]) / h, -30, 30), a = lim((f - HI[j] - abre[j * 2 + 1] + MOLE[j]) / MOLE[j], 0, 1.6), b = lim((LO[j] + abre[j * 2] + MOLE[j] - f) / MOLE[j], 0, 1.6); let q = tom * JUNTAS[j].tom * (SOLTA[j] - f) - AMORTE * v + w * (SEGURA * (this.alvo[j] - f) - 16 * v); q -= LIMITE * a * a * a + FREIO * a * Math.max(0, v); q += LIMITE * b * b * b + FREIO * b * Math.max(0, -v); C[j] = q * hh * certo[j];
        const x = j < CO || (j >= QD && j < SD) ? this.frouxo : 0, s = si[j], vs = lim((s - was[NT + j]) / h, -30, 30), m = (SL[j] + SH[j]) / 2, e = (s - m) / ((SH[j] - SL[j]) / 2 + x); this.lados[j] = (tom * (S0[j] - s) - (AMORTE + 4 * Math.min(1, e * e)) * vs - LIMITE * Math.sign(e) * lim((Math.abs(e) - 0.65) * 2.86, 0, 1.6) ** 3 - w * 60 * (s - S0[j])) * hh; this.anda[j] = f - was[j]; this.anda[NT + j] = s - was[NT + j]; was[j] = f; was[NT + j] = s; }
      this.espinha(0, hh);
      // soldra e jarrete dobram juntos, puxados pelos mesmos tendões
      for (const e of [0, 1]) { const x = fi[JR + e] - F0[JR + e] + (fi[SD + e] - F0[SD + e]), z = x > 0.44 ? x - 0.44 : x < -0.35 ? x + 0.35 : 0; if (z) { C[JR + e] -= z * 120 * hh; C[SD + e] -= z * 60 * hh; } }
      volta.fill(0); for (let j = 0; j < NT; j++) { this.dobra(j, C[j], 0); this.verga(j, this.lados[j], 0); } this.reage(); return;
    }
    volta.fill(0); this.espinha(1, hh); for (let j = 0; j < NT; j++) { const f = fi[j], hi = HI[j] + abre[j * 2 + 1], lo = LO[j] + abre[j * 2], z = (f > hi ? hi - f : f < lo ? lo - f : 0) * certo[j]; if (z) this.freada(j, z, this.anda[j], true); const x = j < CO || (j >= QD && j < SD) ? this.frouxo : 0, s = si[j], y = s > SH[j] + x ? SH[j] + x - s : s < SL[j] - x ? SL[j] - x - s : 0; if (y) this.freada(j, y, this.anda[NT + j], false); } this.reage();
  }
  /** O tronco gira ao contrário do que gira nele: sem isso o corpo deitado rodaria sozinho no chão. */
  private reage() {
    const { p, o, k } = this; let cx = 0, cy = 0, cz = 0, s = 0; for (const j of TRONCO) { const m = MASSA[j]; s += m; cx += p[j * 3] * m; cy += p[j * 3 + 1] * m; cz += p[j * 3 + 2] * m; } cx /= s; cy /= s; cz /= s;
    for (const q of [0, 3]) { const x = volta[q], y = volta[q + 1], z = volta[q + 2]; if (!x && !y && !z) continue; let gx = 0, gy = 0, gz = 0; for (let b = 0; b < 3; b++) { const i = b * 3, f = -(x * B[i] + y * B[i + 1] + z * B[i + 2]) / (INERCIA[b] * k * k); gx += B[i] * f; gy += B[i + 1] * f; gz += B[i + 2] * f; }
      for (const j of TRONCO) { const i = j * 3, a = p[i] - cx, b = p[i + 1] - cy, c = p[i + 2] - cz, dx = gy * c - gz * b, dy = gz * a - gx * c, dz = gx * b - gy * a; p[i] += dx; p[i + 1] += dy; p[i + 2] += dz; if (q) { o[i] += dx; o[i + 1] += dy; o[i + 2] += dz; } } }
  }
  /** O lombo quase não torce nem dobra para o lado: mola e freio (`trava` 0) e o limite de uns graus. */
  private espinha(trava: number, hh: number) {
    const { p, o, k } = this; for (const e of [0, 1]) { // 0: torce, em volta do comprimento; 1: dobra para o lado
      const a = 3 + e * 3, u = B[9] * B[a] + B[10] * B[a + 1] + B[11] * B[a + 2]; let d: number; if (trava) { d = u > 0.12 ? 0.12 - u : u < -0.12 ? -0.12 - u : 0; if (!d) continue; d *= 0.6; }
      else { let v = 0; for (let i = 0; i < 3; i++) v += ((p[QUA * 3 + 3 + i] - o[QUA * 3 + 3 + i] - p[QUA * 3 + i] + o[QUA * 3 + i]) / (0.22 * k) - (p[OMB * 3 + 3 + i] - o[OMB * 3 + 3 + i] - p[OMB * 3 + i] + o[OMB * 3 + i]) / (0.31 * k)) * B[a + i]; d = -u * 500 * hh - v * 0.12; }
      const q = d * 0.11 * k * 0.5, m = d * 0.155 * k * 0.5; for (let i = 0; i < 3; i++) { const x = B[a + i] * q, y = B[a + i] * m; for (const [j, z] of [[QUA + 1, x], [QUA, -x], [OMB + 1, -y], [OMB, y]]) { p[j * 3 + i] += z; if (trava) o[j * 3 + i] += z; } }
    }
  }
  /** Traz de volta `z` radianos além do limite: o que a junta vinha andando vira parada; o resto só muda de lugar, sem quicar. */
  private freada(j: number, z: number, anda: number, plano: boolean) { const s = z < 0 ? -1 : 1, para = Math.min(Math.abs(z), Math.max(0, -anda * s) + 0.002) * 0.5, resto = (Math.min(Math.abs(z), 0.3) * 0.5 - para) * 0.6; if (plano) { this.dobra(j, para * s, 0); if (resto > 0) this.dobra(j, resto * s, 1); } else { this.verga(j, para * s, 0); if (resto > 0) this.verga(j, resto * s, 1); } }
  /** Muda o ângulo de uma junta em `d`, com a força e a reação dela nos dois ossos: o conjunto não ganha impulso nem giro. `mudo`: parte da correção que não vira velocidade. */
  private dobra(j: number, d: number, mudo: number) {
    const { p, o } = this, { a, m, b } = JUNTAS[j], q = j * 3, hx = A[q], hy = A[q + 1], hz = A[q + 2], l = 1 / lg[j], bx = (hy * D[q + 2] - hz * D[q + 1]) * l, by = (hz * D[q] - hx * D[q + 2]) * l, bz = (hx * D[q + 1] - hy * D[q]) * l; let ax = 0, ay = 0, az = 0;
    if (a >= 0) { const i = 1 / lg[JUNTAS[j].pai]; ax = (hy * U[q + 2] - hz * U[q + 1]) * i; ay = (hz * U[q] - hx * U[q + 2]) * i; az = (hx * U[q + 1] - hy * U[q]) * i; } const mx = -ax - bx, my = -ay - by, mz = -az - bz, wa = a < 0 ? 0 : CEDE[a], wm = CEDE[m], wb = CEDE[b], s = d / (wa * (ax * ax + ay * ay + az * az) + wm * (mx * mx + my * my + mz * mz) + wb * (bx * bx + by * by + bz * bz));
    if (a < 0) { const v = s * (1 - mudo), w = s * mudo; volta[0] += hx * v; volta[1] += hy * v; volta[2] += hz * v; volta[3] += hx * w; volta[4] += hy * w; volta[5] += hz * w; }
    const pe = (i: number, w: number, x: number, y: number, z: number) => { i *= 3; w *= s; p[i] += x * w; p[i + 1] += y * w; p[i + 2] += z * w; if (mudo) { w *= mudo; o[i] += x * w; o[i + 1] += y * w; o[i + 2] += z * w; } }; if (a >= 0) pe(a, wa, ax, ay, az); pe(m, wm, mx, my, mz); pe(b, wb, bx, by, bz);
  }
  /** O mesmo, para o lado. */
  private verga(j: number, d: number, mudo: number) {
    const { p, o } = this, { m, b } = JUNTAS[j], q = j * 3, wm = CEDE[m], wb = CEDE[b], s = (d * lg[j]) / (wm + wb); if (JUNTAS[j].a < 0) { const f = lg[j] * s, x = (D[q + 1] * A[q + 2] - D[q + 2] * A[q + 1]) * f, y = (D[q + 2] * A[q] - D[q] * A[q + 2]) * f, z = (D[q] * A[q + 1] - D[q + 1] * A[q]) * f, i = mudo ? 3 : 0; volta[i] += x; volta[i + 1] += y; volta[i + 2] += z; }
    for (let e = 0; e < 3; e++) { const x = A[q + e] * s; p[b * 3 + e] += x * wb; p[m * 3 + e] -= x * wm; if (mudo) { o[b * 3 + e] += x * wb * mudo; o[m * 3 + e] -= x * wm * mudo; } }
  }

  /** Avança a queda e os gestos. Parado, não custa nada. */
  atualiza(dt: number, at: (x: number, z: number) => number, pile: Pile) { if (this.still) { if (!pile.has(this.tag)) this.update(0, at, pile); return; } this.update(dt, at, pile); this.ouvir(dt); this.estribos(dt, at); }
  /** Cai de uma vez, com os gestos e os estribos já no lugar. */
  settle(at: (x: number, z: number) => number, pile: Pile) { super.settle(at, pile); this.ouvir(1); this.estribos(0); for (let n = 0; n < 45; n++) this.estribos(1 / 30, at); }
  private ouvir(dt: number) { const g = this.g, u = this.deita < 0 ? -1 : this.t - this.deita; let b = 0.05 + 0.1 * sobe(0.1, 0.8, this.t); for (const a of this.arfadas) if (u > a && u < a + 0.8) b += 0.26 * Math.sin(((u - a) / 0.8) * Math.PI); g.boca += (b - g.boca) * Math.min(1, dt * 12); for (const e of [0, 1]) g.orelha[e] += ((e ? 0.62 : 0.74) - g.orelha[e]) * Math.min(1, dt * 5); }
  /** Os estribos vazios: um peso em cada loro, que não entra na barriga nem no chão. */
  private estribos(dt: number, at?: (x: number, z: number) => number) {
    const { p, k, loros: L } = this, pes = this.g.pes!; bases(p); const cx = p[CER * 3], cy = p[CER * 3 + 1], cz = p[CER * 3 + 2], l = LORO * k;
    for (const e of [0, 1]) { const q = LOROS[e], i = e * 6, m = pes[e], sx = e ? 1 : -1, pega = (n: number) => (B[n] * q[0] + B[n + 3] * q[1] + B[n + 6] * q[2]) * k, ax = cx + pega(0), ay = cy + pega(1), az = cz + pega(2); let x = L[i], y = L[i + 1], z = L[i + 2];
      if (!dt) { x = ax + B[0] * sx * 0.12 * l; y = ay - l; z = az + B[2] * sx * 0.12 * l; L[i + 3] = L[i + 4] = L[i + 5] = 0; } else { const f = Math.pow(0.4, dt); x += L[i + 3] * dt; y += (L[i + 4] -= 9.81 * dt) * dt; z += L[i + 5] * dt;
        for (let n = 0; n < 3; n++) { // preso ao loro, fora da barriga e do chão
          let dx = x - ax, dy = y - ay, dz = z - az, d = l / (hyp(dx, dy, dz) || 1e-6); x = ax + dx * d; y = ay + dy * d; z = az + dz * d; dx = x - cx; dy = y - cy; dz = z - cz; let u = dx * B[0] + dy * B[1] + dz * B[2], v = dx * B[3] + dy * B[4] + dz * B[5] + 0.17 * k; const r = hyp(u / 0.27, v / 0.33) / k; if (r < 1 && dx * B[6] + dy * B[7] + dz * B[8] < 0.26 * k) { d = 1 / Math.max(r, 0.05) - 1; u *= d; v *= d; x += B[0] * u + B[3] * v; y += B[1] * u + B[4] * v; z += B[2] * u + B[5] * v; } const g = at!(x, z) + 0.03; if (y < g) y = g; }
        L[i + 3] = ((x - L[i]) / dt) * f; L[i + 4] = ((y - L[i + 1]) / dt) * f; L[i + 5] = ((z - L[i + 2]) / dt) * f; if (y < at!(x, z) + 0.05) { L[i + 3] *= 0.5; L[i + 5] *= 0.5; } }
      m[0] = L[i] = x; m[1] = L[i + 1] = y; m[2] = L[i + 2] = z; }
  }

  /** Cápsulas do corpo com a velocidade delas, para o cavaleiro que cai esbarrar nele. */
  capas(): Estorvo[] {
    const { p, o, h, k } = this, L: Estorvo[] = [], poe = (a: number, b: number, u: number, c: number, d: number, w: number, r: number) => { const q: Estorvo = { a: [0, 0, 0], b: [0, 0, 0], r: r * k, v: [0, 0, 0] }; for (let e = 0; e < 3; e++) { const l = (j: number, s: Float32Array) => s[j * 3 + e]; q.a[e] = l(a, p) * (1 - u) + l(b, p) * u; q.b[e] = l(c, p) * (1 - w) + l(d, p) * w; q.v[e] = (q.a[e] + q.b[e] - l(a, o) * (1 - u) - l(b, o) * u - l(c, o) * (1 - w) - l(d, o) * w) / 2 / h; } L.push(q); };
    poe(LOM, VEN, 0.4, CER, EST, 0.42, 0.235); poe(LOM, VEN, 0.4, QUA, QUA + 1, 0.5, 0.225); poe(PE1, PE2, 0, PE2, NUC, 0.5, 0.13); poe(PE2, NUC, 0.6, NUC, FOC, 0.8, 0.095); for (const e of [0, 1]) { poe(QUA + e, SOL + e, 0.5, SOL + e, JAR + e, 0.6, 0.085); poe(OMB + e, COT + e, 0.6, CAR + e, CAR + e, 0, 0.07); } return L;
  }
  /** Quanto cada junta passou do limite, em graus. Para os testes. */
  get passou() { mede(this.p); return JUNTAS.map((_, j) => Math.max(0, fi[j] - HI[j], LO[j] - fi[j], si[j] - SH[j], SL[j] - si[j]) / RADS); }
  /** Quanto o tronco está de lado (1: chapado), e para cima (1: em pé, -1: de costas). Para os testes. */
  get rumo() { bases(this.p); return { lado: Math.abs(B[1]), cima: B[4], tToca: this.toca, tDeita: this.deita, coices: this.coices.length, arfadas: this.arfadas.length }; }
}

// ---------- o cavaleiro ----------
/** Entre que tempos, depois de o cavalo falhar, o cavaleiro perde a sela. */
const SELA: Record<Modo, [number, number]> = { desaba: [0.28, 0.55], ajoelha: [0.32, 0.6], senta: [0.45, 0.85], mergulha: [0.15, 0.3], capota: [0.12, 0.24], estouro: [0, 0.05] };
/** Segundos, desde a queda do cavalo, em que o cavaleiro se separa da sela. */
export const atrasoSela = (modo: Modo, seed: number) => { const [a, b] = SELA[modo]; return a + (b - a) * sorteio((seed * 40503 + 977) >>> 0)(); };
/** A que velocidade a sela costuma descer quando o cavaleiro a deixa, em m/s. */
const DESCE: Record<Modo, number> = { desaba: -2.4, ajoelha: -1.6, senta: -0.7, mergulha: -1.8, capota: -1.5, estouro: 0 };
/** Solta da sela o corpo do cavaleiro, com toda a velocidade que ele leva (o corpo chega aqui sem nenhuma). `v` e `f`: velocidade e rumo do cavalo quando falhou; `t`: segundos desde então; `lado`: para onde o cavalo tomba (`Tombo.lado`); `q`: o cavalo, para o homem sair da sela com a queda que ela já levava, sem tranco. */
export function arremessa(r: Rag, o: { modo: Modo; v: number; f: number; lado: 1 | -1; seed: number; t: number; forca: number; vivo: boolean; q?: Tombo }) {
  const u = sorteio((o.seed * 69069 + 13) >>> 0), x = (a: number, b: number) => a + (b - a) * u(), { modo: M, lado, forca: q } = o, sn = Math.sin(o.f), cs = Math.cos(o.f), v = o.v * Math.max(0.55, 1 - 0.35 * o.t), galope = lim(o.v / 9, 0, 1.3); let fr: number, la: number, al: number, arfa: number, rola: number, guina = x(-1, 1); const cai = o.q ? lim(o.q.capas()[0].v[1], -3, 1) : DESCE[M];
  if (M === "mergulha") { fr = v * x(0.96, 1.06) + 0.6; la = lado * x(-0.3, 1.1); al = cai + x(1.2, 1.8) + galope * x(0.4, 1); arfa = x(1.5, 2.6) + galope * x(0.6, 2.4); rola = x(-0.4, 1.4); } // por cima da espádua ou do pescoço
  else if (M === "capota") { fr = v * x(0.8, 0.95) + 0.5; la = lado * x(-0.7, 0.9); al = cai + x(2.4, 3.3); arfa = x(3.2, 5.4); rola = x(-0.8, 1); }
  else if (M === "senta") { fr = v * 0.7 - x(0.7, 1.3); la = lado * x(0.5, 1.2) * (u() < 0.35 ? 1 : -1); al = cai + x(0.2, 0.7); arfa = -x(0.8, 1.6); rola = x(0.3, 1.2) * Math.sign(la * lado); } // para o lado de baixo o cavalo deitaria nele
  else if (M === "ajoelha") { fr = v * 0.85 + x(0.8, 1.6); la = lado * x(0.3, 1); al = cai + x(1, 1.6); arfa = x(1.1, 2.2); rola = x(0.2, 1.2); }
  else if (M === "estouro") { fr = v * 0.8 + x(-1, 1) * (0.6 + q * 1.6); la = lado * (1 + q * 3.2) * x(0.75, 1.2); al = 1.8 + q * 3.4 * x(0.8, 1.15); arfa = x(-1, 1) * (1.5 + q * 4); rola = (1 + q * 4) * x(0.3, 1); guina *= 2 + q * 2; }
  else { fr = v * 0.85 + x(-0.2, 0.4); la = lado * x(1, 1.7); al = cai + x(1, 1.6); arfa = x(-0.3, 0.6) + galope * 1.5; rola = x(1.2, 2.2); }
  r.wake(); r.estica = [28, 0, 28, 0]; r.span = M === "estouro" ? (o.vivo ? 0.7 : 0.1) : o.vivo ? 0.95 : 0.75; const p = r.p, cx = (p[J.hip * 3] + p[J.neck * 3]) / 2, cy = (p[J.hip * 3 + 1] + p[J.neck * 3 + 1]) / 2, cz = (p[J.hip * 3 + 2] + p[J.neck * 3 + 2]) / 2, gx = cs * arfa - sn * rola * lado, gz = -sn * arfa - cs * rola * lado, mole = o.vivo ? 0.5 : 1;
  for (let j = 0; j < NJ; j++) { const pe = j >= J.knL && j <= J.ftR, g = pe ? 0.7 : 1, a = p[j * 3] - cx, b = p[j * 3 + 1] - cy, c = p[j * 3 + 2] - cz; r.push(j, sn * fr + cs * la + (guina * c - gz * b) * g, al * (pe ? 0.8 : 1) + (gz * a - gx * c) * g, cs * fr - sn * la + (gx * b - guina * a) * g); }
  // braços: o vivo os lança à frente para se aparar; o morto os deixa ir. Os pés demoram a sair dos estribos
  for (const e of [0, 1]) { const s = e ? 1 : -1, a = o.vivo ? x(1, 2) : x(-0.8, 0.8), b = s * x(0.2, 1.4); r.push(J.haL + e, sn * a + cs * b, x(-0.4, 1) * mole, cs * a - sn * b); r.push(J.elL + e, (sn * a + cs * b) * 0.5, 0, (cs * a - sn * b) * 0.5); const z = -x(0, 0.8); r.push(J.ftL + e, sn * z, 0, cs * z); } if (r.hatOff) r.push(J.hat, x(-0.6, 0.6) - sn * 0.8, x(0.5, 1.5), x(-0.6, 0.6) - cs * 0.8);
  // deixa a postura de montado: as pernas se estendem no ar, cada uma ao seu jeito, e os braços do vivo vão à frente
  const q0 = p.slice(), eixo = (a: number, b: number) => { const v = [0, 1, 2].map((e) => p[b * 3 + e] - p[a * 3 + e]), l = hyp(v[0], v[1], v[2]) || 1; return v.map((e) => e / l); }, Y = eixo(J.hip, J.neck), X = eixo(J.shL, J.shR), Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  const osso = (de: number, ate: number, l: number, a: number, f: number) => { for (let e = 0; e < 3; e++) q0[ate * 3 + e] = q0[de * 3 + e] + (X[e] * l - Y[e] * Math.cos(a) + Z[e] * Math.sin(a)) * f; }; // `a`: 0 pende, 90 à frente
  const [ca, cb] = M === "senta" ? [45, 85] : M === "desaba" ? [15, 50] : M === "ajoelha" ? [10, 40] : [-5, 30]; for (const e of [0, 1]) { const s = e ? 1 : -1, a = x(ca, cb) * RADS, b = (M === "senta" ? x(25, 60) : x(12, 38)) * RADS, c = (o.vivo ? x(95, 140) : x(20, 60)) * RADS, d = c + (o.vivo ? x(10, 40) : x(20, 60)) * RADS; osso(J.hL + e, J.knL + e, s * x(0.08, 0.35), a, 0.45); osso(J.knL + e, J.ftL + e, 0, a - b, 0.46); osso(J.shL + e, J.elL + e, s * x(0.1, 0.6), c, 0.29); osso(J.elL + e, J.haL + e, 0, d, 0.28); }
  r.mira(q0);
}
