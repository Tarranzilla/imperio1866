// O corpo humano como esqueleto da física (`fisica.ts`): 18 pontos, com o fuzil e o chapéu.
// As juntas são ângulos, não batentes: perto do limite um freio cresce aos poucos, como músculo e tendão esticando, e uma tensão leve puxa
// para a postura neutra, de cotovelos e joelhos meio dobrados. Ao morrer, os músculos ainda seguram a pose por um instante e cedem até o corpo perder o equilíbrio.
import { Articulado, RADS, unit, type Ball, type Cap, type Esqueleto, type Hinge, type Link } from "./fisica.ts";
export { Pile } from "./fisica.ts";

export const J = { hip: 0, neck: 1, shL: 2, shR: 3, hL: 4, hR: 5, elL: 6, elR: 7, haL: 8, haR: 9, knL: 10, knR: 11, ftL: 12, ftR: 13, head: 14, butt: 15, muz: 16, hat: 17 } as const;
export const NJ = 18;
export const HEAD = 0.17, GUN_A = 0.3, GUN_B = 1; // da nuca ao meio da cabeça; da mão à coronha e à boca do cano
const RAD = [0.12, 0.09, 0.07, 0.07, 0.09, 0.09, 0.05, 0.05, 0.045, 0.045, 0.065, 0.065, 0.05, 0.05, 0.1, 0.03, 0.03, 0.06];
const hyp = Math.hypot;

/** As mínimas e máximas são os limites das juntas. */
const LINKS: Link[] = (() => {
  const P: [number, number, number][] = [[J.hip, 0, 0], [J.neck, 0, 0.56], [J.shL, -0.205, 0.47], [J.shR, 0.205, 0.47]], L: Link[] = [];
  L.push([J.hip, J.head, 0.62, 1], [J.shL, J.head, 0.2, 1], [J.shR, J.head, 0.2, 1], [J.knL, J.knR, 0.16, 1], [J.ftL, J.ftR, 0.13, 1], [J.knL, J.knR, 0.85, 2], [J.elL, J.elR, 0.32, 1], [J.neck, J.knL, 0.36, 1], [J.neck, J.knR, 0.36, 1], [J.hip, J.haL, 0.2, 1], [J.hip, J.haR, 0.2, 1], [J.elL, J.hip, 0.24, 1], [J.elR, J.hip, 0.24, 1]);
  for (let i = 0; i < P.length; i++) for (let k = i + 1; k < P.length; k++) L.push([P[i][0], P[k][0], hyp(P[i][1] - P[k][1], P[i][2] - P[k][2]), 0]);
  L.push([J.hip, J.hL, hyp(0.095, 0.02), 0], [J.hip, J.hR, hyp(0.095, 0.02), 0], [J.hL, J.hR, 0.19, 0]); // a bacia gira em relação ao peito
  L.push([J.neck, J.head, HEAD, 0], [J.shL, J.elL, 0.29, 0], [J.shR, J.elR, 0.29, 0], [J.hL, J.knL, 0.45, 0], [J.hR, J.knR, 0.45, 0], [J.elL, J.haL, 0.28, 0], [J.elR, J.haR, 0.28, 0], [J.knL, J.ftL, 0.46, 0], [J.knR, J.ftR, 0.46, 0], [J.butt, J.muz, GUN_A + GUN_B, 0]);
  return L;
})();

// Postura neutra: a que o corpo toma sem peso, medida pela NASA: quadril dobrado 52°, joelho 47°, cotovelo 58°, braço 36° à frente e cabeça 24° inclinada.
/** O ombro, para quem também usa estes limites nos vivos (`bracos.ts`): `mid` é do lado x positivo. */
export const OMBRO = { mid: unit([0.6, -0.45, 0.66]), max: 98 * RADS, soft: 32 * RADS };
const BALLS: Ball[] = [
  ...([0, 1] as const).flatMap((e): Ball[] => { const d = e ? 1 : -1; return [
    { m: J.hL + e, b: J.knL + e, base: 1, mid: unit([0.25 * d, -0.76, 0.6]), rest: unit([0.14 * d, -0.616, 0.788]), max: 66 * RADS, soft: 24 * RADS, len: 0.45 },
    { m: J.shL + e, b: J.elL + e, base: 0, mid: unit([0.6 * d, -0.45, 0.66]), rest: unit([0.4 * d, -0.809, 0.588]), max: OMBRO.max, soft: OMBRO.soft, len: 0.29 }]; }),
  { m: J.neck, b: J.head, base: 0, mid: unit([0, 0.98, 0.2]), rest: unit([0, 0.914, 0.407]), max: 52 * RADS, soft: 26 * RADS, len: HEAD },
  { m: J.hL, b: J.hR, base: 0, mid: [1, 0, 0], rest: [1, 0, 0], max: 42 * RADS, soft: 24 * RADS, len: 0.19, tom: 3 },
];
const HINGES: Hinge[] = [0, 1].flatMap((e): Hinge[] => [
  { a: J.hL + e, m: J.knL + e, b: J.ftL + e, base: 1, s: 1, lo: 2 * RADS, hi: 140 * RADS, soft: 22 * RADS, rest: 47 * RADS, side: 16 * RADS, len: 0.46 },
  { a: J.shL + e, m: J.elL + e, b: J.haL + e, base: 0, livre: true, s: -1, lo: 4 * RADS, hi: 146 * RADS, soft: 26 * RADS, rest: 58 * RADS, side: 62 * RADS, len: 0.28 }]);

// O corpo colide consigo mesmo: cada parte é uma cápsula com a grossura do modelo. A ponta de uma cápsula é uma mistura de duas juntas, e a correção volta para elas na mesma proporção.
const CAPS: Cap[] = [
  [J.hL, J.hR, 0.08, J.shL, J.shR, 0.305, 0.12, 0.12], [J.hR, J.hL, 0.08, J.shR, J.shL, 0.305, 0.12, 0.12], // 0, 1: metades do tronco
  [J.neck, J.head, 0.4, J.neck, J.head, 0.9, 0.1, 0.1], // 2: cabeça
  ...[0, 1].flatMap((e): Cap[] => [ // 3 a 7 e 8 a 12: braço (do meio ao cotovelo), antebraço com a mão, coxa inteira, metade de baixo da coxa, canela
    [J.shL + e, J.elL + e, 0.5, J.elL + e, J.elL + e, 0, 0.054, 0.05], [J.elL + e, J.elL + e, 0, J.haL + e, J.haL + e, 0, 0.048, 0.046], [J.hL + e, J.hL + e, 0, J.knL + e, J.knL + e, 0, 0.085, 0.068],
    [J.hL + e, J.knL + e, 0.55, J.knL + e, J.knL + e, 0, 0.075, 0.068], [J.knL + e, J.knL + e, 0, J.ftL + e, J.ftL + e, 0, 0.066, 0.056]]),
];
/** Só os pares que podem se tocar; vizinhos na mesma junta ficam com os limites de ângulo. */
const PAIRS: [number, number][] = [[4, 9], [5, 10], [7, 12], [5, 12], [10, 7], ...[3, 8].flatMap((u): [number, number][] => { const v = 11 - u; return [[u + 1, 0], [u + 1, 1], [u + 1, 2], [u + 1, 5], [u + 1, 10], [u + 1, 7], [u + 1, 12], [u + 1, v], [u, 0], [u, 1], [u, 5], [u, 10], [u + 3, 0], [u + 3, 1], [u + 4, 0], [u + 4, 1], [u + 3, 2], [u + 4, 2]]; })];

export const HOMEM: Esqueleto = {
  n: NJ, raio: RAD, cede: RAD.map((_, j) => (j < 6 ? 0.35 : 1)), elos: LINKS, bases: [{ y: [J.hip, J.neck], x: [J.shL, J.shR], manda: "y" }, { y: [J.hip, J.neck], x: [J.hL, J.hR], manda: "x" }], bolas: BALLS, dobras: HINGES, capas: CAPS, pares: PAIRS,
  giro: (m, b) => (b < 6 ? 0.5 : 1 - (m < 6 ? 0.26 : 0.5)), leves: [J.hat], apoiados: RAD.map((_, j) => j < 6 || j === J.head), pes: [J.ftL, J.ftR], quedas: [J.hip, J.neck], limite: 260, freio: 20, neutra: 16, amorte: 3, segura: 300,
  relevo: [...[0, 0.35, 0.7, 1].map((u): [number, number, number, number] => [J.hip, J.neck, u, 0.17]), [J.head, J.head, 0, 0.11], ...[0, 1].flatMap((o): [number, number, number, number][] => [[J.hL + o, J.knL + o, 0.5, 0.09], [J.knL + o, J.knL + o, 0, 0.07], [J.knL + o, J.ftL + o, 0.6, 0.06], [J.elL + o, J.elL + o, 0, 0.05]])],
};

/** Um homem caindo. */
export class Rag extends Articulado {
  hatOff: boolean;
  constructor(k: number, hatOff: boolean) { super(HOMEM, k); this.hatOff = hatOff; }
  /** Empurrão de fora: bala (`f` = 0) acerta um lado do corpo e o torce; estouro (`f` até 1) levanta e faz rodar no ar. */
  hit(dx: number, dz: number, f: number, rnd: () => number) {
    this.wake(); const p = this.p, blast = f > 0, v = blast ? 1.8 + f * 5 : 1.1 + rnd() * 1.4, r = () => rnd() * 2 - 1, side = rnd() < 0.5 ? -1 : 1; this.span = blast ? 0.05 : 0.18 + rnd() * rnd() * 0.75; // uns desabam na hora, outros cambaleiam
    const cx = p[0], cy = p[1] + 0.2, cz = p[2], tw = side * (blast ? 2 + rnd() * (3 + f * 5) : 1.6 + rnd() * 3.2), tip = blast ? (rnd() < 0.15 ? -0.5 : 1) * (0.5 + rnd()) * (1.5 + f * 4) : 0.3 + rnd() * 0.9, roll = r() * (blast ? 1 + f * 4 : 0.8), leg = blast ? 0.4 + rnd() * 0.5 : -0.25 - rnd() * 0.35; // as pernas atrasam (ou giram ao contrário) em relação aos ombros
    for (let j = 0; j < NJ; j++) {
      const low = (j > 9 && j < 14) || j === J.hL || j === J.hR, up = blast ? 1 : j === J.neck || j === J.head || j === J.shL || j === J.shR ? 1 : j === J.hip ? 0.5 : low ? 0.08 : 0.4, q = 0.8 + rnd() * 0.4, x = p[j * 3] - cx, y = p[j * 3 + 1] - cy, z = p[j * 3 + 2] - cz;
      // rotação: em volta do prumo (torção), do eixo atravessado ao golpe (tomba) e do eixo do golpe (rola)
      const wy = tw * (low ? leg : 1), wx = dz * tip + dx * roll, wz = -dx * tip + dz * roll, g = low && !blast ? 0.15 : 1; this.push(j, dx * v * up * q + (wy * z - wz * y) * g, (blast ? (1.6 + f * 3.6) * q : 0) + (wz * x - wx * z) * g, dz * v * up * q + (wx * y - wy * x) * g);
    }
    for (const j of [J.haL, J.haR, J.elL, J.elR]) this.push(j, r() * 1.2, r() * 0.9, r() * 1.2); const kn = rnd() < 0.5 ? J.knL : J.knR; this.push(kn, r() * 0.5 - dx * 0.5, 0.2, r() * 0.5 - dz * 0.5); // um joelho cede antes
    // estouro: os braços vão com o sopro, e as pernas, presas ao chão, ficam para trás; cada membro com a sua medida
    if (blast) for (const j of [J.haL, J.haR, J.elL, J.elR, J.knL, J.knR, J.ftL, J.ftR]) { const q = (j > 9 ? -0.8 : 1) * (0.8 + f * 2.2) * (0.8 + rnd() * 0.4) * (j === J.elL || j === J.elR || j === J.knL || j === J.knR ? 0.5 : 1); this.push(j, dx * q, 0, dz * q); }
    if (blast) for (const j of [J.ftL, J.ftR]) this.push(j, r() * (1 + f * 2), r() * (1 + f * 2), r() * (1 + f * 2)); if (this.hatOff) this.push(J.hat, dx * 0.8 + r() * 0.5, 1 + rnd() * 1.2, dz * 0.8 + r() * 0.5);
  }
}
