// O cavalo como pontos e ossos: o acordo entre quem o move (`andar.ts`), quem o derruba (`tombo.ts`), quem o desenha (`horses.ts`) e a malha (`lib/prototipo/cavalo.js`).
// Um cavalo é sempre uma lista de 32 pontos no mundo. O andar e a física só escrevem pontos; `quadros` os transforma nas matrizes dos ossos, e por isso passar de um para o outro não dá salto.
// Medidas em metros, de um crioulo de guerra com 1,44 m na cernelha. No repouso ele está de pé, virado para +z, com a origem no chão, sob o meio do tronco. E é o lado -x, D o lado +x.
// Sem three e sem simulação, para servir também aos testes e ao assador de malhas.

export const P = {
  GAR: 0, LOM: 1, CER: 2, EST: 3, VEN: 4, // coluna na garupa, no lombo e na cernelha; esterno e ventre
  QUA: 5, OMB: 7, COT: 9, CAR: 11, BOD: 13, CAD: 15, // aos pares (E, D): quadril; ponta do ombro, cotovelo, joelho da mão (carpo), boleto e casco dianteiros
  SOL: 17, JAR: 19, BOT: 21, CAT: 23, // soldra, jarrete, boleto e casco traseiros
  PE1: 25, PE2: 26, NUC: 27, FOC: 28, // base e meio do pescoço, nuca, focinho
  RA0: 29, RA1: 30, RA2: 31, // cauda: base, meio e ponta do sabugo
} as const;
export const NP = 32;

const par = (x: number, y: number, z: number): [number, number, number][] => [[-x, y, z], [x, y, z]];
/** Onde fica cada ponto no cavalo parado. */
export const REPOUSO: [number, number, number][] = [
  [0, 1.29, -0.52], [0, 1.25, -0.12], [0, 1.27, 0.36], [0, 0.86, 0.36], [0, 0.86, -0.12],
  ...par(0.11, 1.18, -0.66), ...par(0.155, 1.02, 0.62), ...par(0.14, 0.83, 0.405), ...par(0.12, 0.445, 0.41), ...par(0.115, 0.185, 0.405), ...par(0.115, 0.063, 0.488),
  ...par(0.165, 0.873, -0.482), ...par(0.115, 0.555, -0.69), ...par(0.11, 0.2, -0.695), ...par(0.115, 0.063, -0.612),
  [0, 1.2, 0.53], [0, 1.43, 0.8], [0, 1.66, 1.05], [0, 1.26, 1.355],
  [0, 1.26, -0.8], [0, 1.0, -0.9], [0, 0.64, -0.9],
];
/** Altura do ponto do casco acima do chão quando a sola está assentada. */
export const SOLA = 0.063;

/** Ossos que puxam a pele. Os de dois lados vêm aos blocos: tudo do lado E e depois tudo do D. */
export const O = {
  BACIA: 0, LOMBO: 1, PEITO: 2, PESC1: 3, PESC2: 4, CABECA: 5, QUEIXO: 6, ORELHA: 7, RABO1: 9, RABO2: 10, RABO3: 11,
  ESCAPULA: 12, BRACO: 13, ANTEBRACO: 14, CANELA_D: 15, CASCO_D: 16, // mão E; some 5 para a mão D
  COXA: 22, PERNA: 23, CANELA_T: 24, CASCO_T: 25, // pé E; some 4 para o pé D
  ESTRIBO: 30, REDEA: 32, // estribos E e D, e a mão que segura as rédeas
} as const;
export const NO = 33;

/** Pontos presos a um osso: topo da escápula e eixo dos loros no peito, juntas do queixo e das orelhas na cabeça (no repouso, em metros). */
export const FIXOS = { escapula: [0.075, 1.39, 0.4], loro: [0.265, 1.28, 0.1], queixo: [0, 1.545, 1.11], orelha: [0.052, 1.715, 1.03] } as const;
/** Comprimento do loro até a soleira do estribo; ponta das rédeas na malha em repouso; e onde ela fica quando ninguém a segura, sobre o pescoço. */
export const LORO = 0.62, MAO: [number, number, number] = [0, 1.6, 0.46], SOLTA: [number, number, number] = [0, 1.47, 0.5];

/** O que não vem dos pontos. Ângulos em radianos. */
export interface Gestos {
  /** Orelhas E e D: -0,35 atentas para a frente, 0 em pé, 1 coladas na nuca. */ orelha: [number, number]; /** Boca aberta, em radianos. */ boca: number;
  /** Balanço dos estribos vazios, para a frente e para o lado. */ balanco: [number, number]; /** Onde estão os pés do cavaleiro (E, D) e a mão das rédeas, no mundo; `null`: solto. */ pes: [number, number, number][] | null; mao: [number, number, number] | null;
  /** Direita de cada casco no mundo (mãos E e D, pés E e D): plantado, ele não gira com o corpo. Sem isto, segue o tronco. */ cascos?: ArrayLike<number> | null;
}
export const quieto = (): Gestos => ({ orelha: [0, 0], boca: 0, balanco: [0, 0], pes: null, mao: null });

// ---------- dos pontos às matrizes ----------
let X0 = 0, X1 = 0, X2 = 0, Y0 = 0, Y1 = 0, Y2 = 0, Z0 = 0, Z1 = 0, Z2 = 0, L0 = 0, L1 = 0, L2 = 0;
/** Eixos com Y exato e X o mais perto possível do pedido. */
function comY(yx: number, yy: number, yz: number, xx: number, xy: number, xz: number) {
  let l = Math.sqrt(yx * yx + yy * yy + yz * yz) || 1; Y0 = yx / l; Y1 = yy / l; Y2 = yz / l; const d = xx * Y0 + xy * Y1 + xz * Y2; X0 = xx - Y0 * d; X1 = xy - Y1 * d; X2 = xz - Y2 * d; l = Math.sqrt(X0 * X0 + X1 * X1 + X2 * X2); if (l < 1e-5) { X0 = Y1; X1 = -Y0; X2 = 0; l = Math.hypot(X0, X1) || 1; } X0 /= l; X1 /= l; X2 /= l; Z0 = X1 * Y2 - X2 * Y1; Z1 = X2 * Y0 - X0 * Y2; Z2 = X0 * Y1 - X1 * Y0;
}
/** Eixos com Z exato e X o mais perto possível do pedido. */
function comZ(zx: number, zy: number, zz: number, xx: number, xy: number, xz: number) { comY(zx, zy, zz, xx, xy, xz); const a = Y0, b = Y1, c = Y2; Y0 = -Z0; Y1 = -Z1; Y2 = -Z2; Z0 = a; Z1 = b; Z2 = c; }
function grava(F: Float32Array, b: number, x: number, y: number, z: number) { const o = b * 12; F[o] = X0; F[o + 1] = Y0; F[o + 2] = Z0; F[o + 3] = x; F[o + 4] = X1; F[o + 5] = Y1; F[o + 6] = Z1; F[o + 7] = y; F[o + 8] = X2; F[o + 9] = Y2; F[o + 10] = Z2; F[o + 11] = z; }
/** Matriz de cada osso (três linhas de quatro: eixos X, Y, Z nas colunas e a origem) a partir dos pontos `p` no mundo. `k`: tamanho do cavalo. */
export function quadros(p: ArrayLike<number>, F: Float32Array, g: Gestos, k = 1) {
  const c = (a: number, e: number) => p[a * 3 + e], d = (a: number, b: number, e: number) => p[b * 3 + e] - p[a * 3 + e];
  /** Ponto do repouso levado pelo osso `b`: fica em L0, L1, L2, sem criar lista a cada conta. */
  const leva = (b: number, q: readonly number[], lado = 1) => { const o = b * 12, R = REST_, x = (q[0] * lado - R[o + 3]) * k, y = (q[1] - R[o + 7]) * k, z = (q[2] - R[o + 11]) * k, u = R[o] * x + R[o + 4] * y + R[o + 8] * z, v = R[o + 1] * x + R[o + 5] * y + R[o + 9] * z, w = R[o + 2] * x + R[o + 6] * y + R[o + 10] * z; L0 = F[o] * u + F[o + 1] * v + F[o + 2] * w + F[o + 3]; L1 = F[o + 4] * u + F[o + 5] * v + F[o + 6] * w + F[o + 7]; L2 = F[o + 8] * u + F[o + 9] * v + F[o + 10] * w + F[o + 11]; };
  // peito: rígido entre lombo, cernelha e esterno. Bacia: entre os quadris. O lombo fica no meio dos dois, e é ali que o dorso dobra
  { const ax = d(P.EST, P.CER, 0), ay = d(P.EST, P.CER, 1), az = d(P.EST, P.CER, 2), bx = d(P.LOM, P.CER, 0), by = d(P.LOM, P.CER, 1), bz = d(P.LOM, P.CER, 2); comZ(bx, by, bz, ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx); grava(F, O.PEITO, c(P.CER, 0), c(P.CER, 1), c(P.CER, 2)); }
  const tx = X0, ty = X1, tz = X2; comZ(d(P.GAR, P.LOM, 0), d(P.GAR, P.LOM, 1), d(P.GAR, P.LOM, 2), d(P.QUA, P.QUA + 1, 0), d(P.QUA, P.QUA + 1, 1), d(P.QUA, P.QUA + 1, 2)); grava(F, O.BACIA, c(P.GAR, 0), c(P.GAR, 1), c(P.GAR, 2)); const bx = X0, by = X1, bz = X2;
  comZ(d(P.GAR, P.CER, 0), d(P.GAR, P.CER, 1), d(P.GAR, P.CER, 2), tx + bx, ty + by, tz + bz); grava(F, O.LOMBO, c(P.LOM, 0), c(P.LOM, 1), c(P.LOM, 2));
  const osso = (b: number, de: number, ate: number, x: number, y: number, z: number) => { comY(d(ate, de, 0), d(ate, de, 1), d(ate, de, 2), x, y, z); grava(F, b, c(de, 0), c(de, 1), c(de, 2)); };
  osso(O.PESC1, P.PE1, P.PE2, tx, ty, tz); osso(O.PESC2, P.PE2, P.NUC, X0, X1, X2); osso(O.CABECA, P.NUC, P.FOC, X0, X1, X2);
  const gira = (b: number, de: number, q: readonly number[], lado: number, a: number, abre = 0) => { // gira em volta do X do osso `de`, e do Z dele se abrir
    leva(de, q, lado); const o = de * 12, x = L0, y = L1, z = L2, s = Math.sin(a), n = Math.cos(a), t = Math.sin(abre), m = Math.cos(abre); const Xx = F[o], Xy = F[o + 4], Xz = F[o + 8], Yx = F[o + 1] * n + F[o + 2] * s, Yy = F[o + 5] * n + F[o + 6] * s, Yz = F[o + 9] * n + F[o + 10] * s; comY(Yx * m + Xx * t, Yy * m + Xy * t, Yz * m + Xz * t, Xx * m - Yx * t, Xy * m - Yy * t, Xz * m - Yz * t); grava(F, b, x, y, z); };
  gira(O.QUEIXO, O.CABECA, FIXOS.queixo, 1, g.boca); for (const e of [0, 1]) gira(O.ORELHA + e, O.CABECA, FIXOS.orelha, e ? 1 : -1, -g.orelha[e] * 1.25, (e ? 1 : -1) * g.orelha[e] * (0.35 - 0.6 * Math.max(0, g.orelha[e])));
  osso(O.RABO1, P.RA0, P.RA1, bx, by, bz); osso(O.RABO2, P.RA1, P.RA2, X0, X1, X2); grava(F, O.RABO3, c(P.RA2, 0), c(P.RA2, 1), c(P.RA2, 2));
  const h = g.cascos; for (const e of [0, 1]) {
    const m = O.ESCAPULA + e * 5, q = O.COXA + e * 4, lado = e ? 1 : -1; leva(O.PEITO, FIXOS.escapula, lado); const x = L0, y = L1, z = L2; comY(x - c(P.OMB + e, 0), y - c(P.OMB + e, 1), z - c(P.OMB + e, 2), tx, ty, tz); grava(F, m, x, y, z);
    osso(m + 1, P.OMB + e, P.COT + e, tx, ty, tz); osso(m + 2, P.COT + e, P.CAR + e, tx, ty, tz); osso(m + 3, P.CAR + e, P.BOD + e, tx, ty, tz); if (h) osso(m + 4, P.BOD + e, P.CAD + e, h[e * 3], h[e * 3 + 1], h[e * 3 + 2]); else osso(m + 4, P.BOD + e, P.CAD + e, tx, ty, tz);
    osso(q, P.QUA + e, P.SOL + e, bx, by, bz); osso(q + 1, P.SOL + e, P.JAR + e, bx, by, bz); osso(q + 2, P.JAR + e, P.BOT + e, bx, by, bz); if (h) osso(q + 3, P.BOT + e, P.CAT + e, h[6 + e * 3], h[7 + e * 3], h[8 + e * 3]); else osso(q + 3, P.BOT + e, P.CAT + e, bx, by, bz);
    leva(O.PEITO, FIXOS.loro, lado); const lx = L0, ly = L1, lz = L2, pe = g.pes?.[e], o = O.PEITO * 12; // o loro pende para o chão, ou vai até o pé que o calça
    if (pe) { comY(lx - pe[0], ly - pe[1], lz - pe[2], tx, ty, tz); const s = Math.hypot(lx - pe[0], ly - pe[1], lz - pe[2]) / (LORO * k); Y0 *= s; Y1 *= s; Y2 *= s; } else comY(-tx * lado * 0.12 - F[o + 2] * g.balanco[0] - tx * g.balanco[1], 1, -tz * lado * 0.12 - F[o + 10] * g.balanco[0] - tz * g.balanco[1], tx, ty, tz); grava(F, O.ESTRIBO + e, lx, ly, lz);
  }
  { const r = g.mao, o = O.PEITO * 12; if (r) { L0 = r[0]; L1 = r[1]; L2 = r[2]; } else leva(O.PESC1, SOLTA); X0 = F[o]; Y0 = F[o + 1]; Z0 = F[o + 2]; X1 = F[o + 4]; Y1 = F[o + 5]; Z1 = F[o + 6]; X2 = F[o + 8]; Y2 = F[o + 9]; Z2 = F[o + 10]; grava(F, O.REDEA, L0, L1, L2); }
}
const REST_ = new Float32Array(NO * 12);
{ // o repouso sai da mesma conta; `leva` precisa dos ossos de base, então ele se completa em duas passadas
  const p = REPOUSO.flat(), g = { ...quieto(), mao: MAO }; quadros(p, REST_, g); quadros(p, REST_, g); }
/** Matriz de cada osso no repouso, no mesmo formato de `quadros`. */
export const REST: Float32Array = REST_;
