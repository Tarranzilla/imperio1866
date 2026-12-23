// Escola da peça: o que cada servente faz a cada segundo da recarga, e onde estão a carga e o soquete.
// Só tempos e lugares. A simulação leva os homens até lá; o desenho usa os mesmos tempos para pôr as mãos nas coisas.
// Ordem dos manuais de peças de carregar pela boca: limpar com o ouvido tapado, cartucho, socar, projétil, socar, furar o cartucho, escorvar, apontar.
import { clamp } from "./rng.ts";
import type { Act } from "./types.ts";

/** Funções, na ordem da guarnição: quem soca, quem carrega na boca, quem cuida do ouvido, quem busca na caixa e quem aponta. */
export const SOCA = 0, BOCA = 1, OUVIDO = 2, BUSCA = 3, MIRA = 4;
/** Segundos da recarga com a guarnição inteira. Os marcos abaixo foram escritos para 24 s; `RITMO` os estica sem mexer na ordem. */
export const RECARGA = 34, RITMO = RECARGA / 24;
/** O sinal de fogo: o chefe ergue o braço, espera ao menos `ERGUE` s e até `ESPIA` s pelo bom momento, e o abaixa; `FOGO` s depois vem o tiro. Os ouvidos já estão tapados há `COBERTO` s quando o braço desce. */
export const ERGUE = 2.2, ESPIA = 4.5, COBERTO = 0.9, FOGO = 0.7;
/** Onde a caixa de granadas fica, a partir do reparo (direita, frente). Atrás e à direita, longe do recuo. */
export const CAIXA: [number, number] = [2.05, -1.7];
/** Marcos da recarga, em segundos com a guarnição inteira. */
const B = { limpa: 3.2, fim1: 6.8, pega1: 3, leva1: 4.6, da1: 7, boca1: 7.6, soca1: 9, fim2: 11.8, pega2: 9.6, leva2: 11.2, da2: 13.4, boca2: 14, soca2: 15.6, fim3: 18.8, fura: 19.3, escorva: 21.6 } as const;
export const T = Object.fromEntries(Object.entries(B).map(([k, v]) => [k, v * RITMO])) as { [k in keyof typeof B]: number };
/** Quando quem busca se vira para a caixa e abre a tampa, e os segundos que ela leva para abrir ou fechar. */
export const ABRE = 1.25, TAMPA = 1.15;
export interface Duty { act: Act; at: [number, number]; turn: number; pace: number }
const L = Math.PI / 2, d = (act: Act, a: number, b: number, turn: number, pace = 1.35): Duty => ({ act, at: [a, b], turn, pace });
/** Fora do reparo e longe das rodas: é onde esperam e de onde veem o tiro. */
export const ESPERA: Duty[] = [d("idle", -1.5, 0.5, 0), d("idle", 1.5, 0.55, 0), d("idle", -1.5, -1.5, 0.3), d("idle", CAIXA[0], CAIXA[1] + 0.72, 0.06), d("idle", 1.1, -2.75, -0.1)];
/** O dever de uma função no segundo `t` da recarga; nulo quando ela só espera. */
export function duty(k: number, seg: number): Duty | null {
  const t = seg / RITMO;
  if (k === SOCA) return t < 1.2 || t > B.fim3 + 0.8 ? null : d(t < B.fim1 || (t > B.soca1 && t < B.fim2) || (t > B.soca2 && t < B.fim3) ? "ram" : "hold", -0.46, 1.62, L);
  if (k === BOCA) { if (t < 5 || t > B.soca2) return null; const poe = (t > B.boca1 && t < B.soca1 - 0.45) || (t > B.boca2 && t < B.soca2 - 0.45); return poe ? d("insert", 0.52, 1.5, -L) : d("hold", 0.62, 1.62, 1.95); }
  if (k === OUVIDO) return t < B.limpa - 0.6 || t > B.escorva ? null : t < B.fim3 ? d("vent", -0.4, -0.86, 0.72) : d(t < B.fura ? "hold" : "prick", -0.4, -0.86, 0.72);
  if (k === BUSCA) {
    if (t < ABRE || t > B.boca2) return null; if (t < B.pega1) return d("lid", CAIXA[0], CAIXA[1] + 0.66, Math.PI); if (t > B.boca1 && t < B.pega2 - 0.4) return ESPERA[BUSCA];
    return (t > B.leva1 && t <= B.boca1) || t > B.leva2 ? d("cradle", 1.3, 1.38, -1.25, 1.15) : d("take", CAIXA[0], CAIXA[1] + 0.66, Math.PI);
  }
  return t < B.fim3 ? null : d("lay", 0.33, -0.98, -0.12);
}
/** Para que lado cada um se vira ao tapar os ouvidos. */
export const COSTAS = [-0.7, 0.7, 0.55, 0.65, 0.5];
/** Segundos para tirar o soquete dos ganchos da flecha, ou pendurá-lo, e o lugar de onde se faz isso. */
export const GANCHO = 1.7, PENDURA: Duty = d("staff", -0.66, -1.3, L);
/** Lugares de quem empurra: dois atrás das rodas, dois atrás das falcas, um na alavanca da conteira. */
export const EMPURRA: Duty[] = [d("push", -0.8, -1.06, 0, 1.5), d("push", 0.8, -1.06, 0, 1.5), d("push", -0.38, -1.5, 0, 1.5), d("push", 0.38, -1.5, 0, 1.5), d("push", 0, -3.2, 0, 1.5)];

const s = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** O alcance dos braços de quem soca, no eixo do tubo (a boca fica em 1,03): com o corpo para trás e com o corpo sobre a peça. */
export const ATRAS = 2.0, SOBRE = 1.26, FORA = 1.2;
export interface Haste { deita: number; esponja: boolean; z: number; esq: number; dir: number }
/** O trabalho do soquete. A haste só se move presa às mãos: agarra e empurra com o corpo, corre as mãos para trás com ela parada, agarra e empurra de novo; para tirar, o contrário.
 *  `deita`: 0 em pé na mão dele, 1 no eixo do tubo; `z`: a ponta que está na alma; `esq`, `dir`: o meio da pega visto por cada mão, que largam e agarram uma de cada vez. */
export function haste(seg: number): Haste {
  const t = seg / RITMO, e = t < (B.fim1 + B.soca1) / 2, [a, b, fundo] = e ? [B.limpa, B.fim1, -0.35] : t < (B.fim2 + B.soca2) / 2 ? [B.soca1, B.fim2, -0.12] : [B.soca2, B.fim3, 0.02];
  const p = (FORA - fundo) / 2, A = SOBRE + p, u = t - a, v = b - t; // p: metros por empurrão
  let z = FORA, esq = A, dir = A;
  const par = (x: number, y: number) => { z = x; esq = dir = y; };
  if (u > 0 && v > 0) {
    if (u < 1.36) { // para dentro, em dois empurrões
      if (u < 0.42) { const k = p * s(0, 0.42, u); par(FORA - k, A - k); } else if (u < 0.92) { z = FORA - p; esq = SOBRE + p * s(0.42, 0.76, u); dir = SOBRE + p * s(0.58, 0.92, u); } else { const k = p * s(0.92, 1.36, u); par(FORA - p - k, A - k); }
    } else if (v < 1.24) { // para fora, em dois puxões
      if (v > 0.84) { const k = p * s(1.24, 0.84, v); par(fundo + k, SOBRE + k); } else if (v > 0.38) { z = fundo + p; dir = A - p * s(0.84, 0.52, v); esq = A - p * s(0.7, 0.38, v); } else { const k = p * s(0.38, 0, v); par(fundo + p + k, SOBRE + k); }
    } else { const k = (e ? 0.42 : 0.2) * Math.sin(((u - 1.36) / (b - a - 2.6)) * Math.PI * (e ? 2 : 1)) ** 2; par(fundo + k, SOBRE + k); } // esfrega a alma, ou assenta a carga
  }
  return { esponja: e, deita: s(a - 0.75, a - 0.05, t) * (1 - s(b + 0.05, b + 0.8, t)), z, esq, dir };
}
/** O apoio das pernas de quem soca: 0 de pés juntos, 1 com o pé do lado da peça adiantado para ela. Pisa antes de empurrar e só recolhe depois que a haste saiu. */
export function apoio(seg: number): number {
  const t = seg / RITMO; let m = 0;
  for (const [a, b] of [[B.limpa, B.fim1], [B.soca1, B.fim2], [B.soca2, B.fim3]]) m = Math.max(m, s(a - 0.85, a - 0.15, t) * (1 - s(b + 0.1, b + 0.8, t)));
  return m;
}
/** A carga em trânsito: qual é, com quem está e quanto já entrou na boca (0 a 1). `passa`: 0 na mão de quem busca, 1 na do carregador. */
export function carga(seg: number): { k: "saco" | "tiro"; passa: number; entra: number } | null {
  const t = seg / RITMO;
  if (t > B.leva1 - 0.35 && t < B.soca1) return { k: "saco", passa: s(B.da1, B.boca1, t), entra: s(B.boca1 + 0.2, B.soca1 - 0.55, t) };
  if (t > B.leva2 - 0.35 && t < B.soca2) return { k: "tiro", passa: s(B.da2, B.boca2, t), entra: s(B.boca2 + 0.3, B.soca2 - 0.55, t) };
  return null;
}
