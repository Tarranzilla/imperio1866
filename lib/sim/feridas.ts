// Tipos de ferimento e gravidade. O lugar atingido e a arma decidem quanto o homem sangra, se ainda se move e onde pode ser tratado.
import type { Rng } from "./rng.ts";
import type { Soldier } from "./types.ts";

/** Lugares do corpo, os mesmos bits de `hurt` e `scar`. Os cinco primeiros são também os de `gib`. */
export const CABECA = 1, BRACOS = 6, PERNAS = 24, PEITO = 32, BARRIGA = 64;
/** 0 sem ferimento que derrube, 1 leve, 2 grave, 3 muito grave. */
export type Gravidade = 0 | 1 | 2 | 3;
/** O que feriu: bala, lâmina (baioneta, sabre, lança), estilhaço ou metralha, fogo. */
export type Arma = 0 | 1 | 2 | 3;
/** 0 ainda não passou pelas mãos de um enfermeiro; 1 está sendo tratado; 2 tratado (o muito grave, só estancado: falta o hospital). */
export type Trato = 0 | 1 | 2;

/** Chance de ser leve, e de não passar de grave, com bala. Com lâmina é melhor; com estilhaço, pior. */
const CHANCE: Record<number, [number, number]> = { [CABECA]: [0.7, 1], [PEITO]: [0, 0.45], [BARRIGA]: [0, 0.25] }, BRACO: [number, number] = [0.55, 1], PERNA: [number, number] = [0.4, 1];
/** Segundos de sangue de quem cai. O grave que ainda se arrasta sangra menos do que o que ficou no chão. */
const SANGUE = { leve: [300, 480], move: [240, 420], para: [130, 200], muito: [85, 150] } as const;
/** Segundos de leito no hospital, por gravidade; o primeiro serve a quem não foi avaliado. */
export const LEITO: readonly [number, number][] = [[40, 80], [25, 45], [50, 90], [90, 150]];
/** Dos muito graves que o hospital salva, quantos não voltam a combater. */
export const BAIXA = 0.5;

/** Onde pegou, dentro do tronco: de raspão na cabeça, no peito ou na barriga. */
export const tronco = (r: Rng) => { const u = r.next(); return u < 0.15 ? CABECA : u < 0.6 ? PEITO : BARRIGA; };

/** O homem acaba de cair ferido, já com `gib` decidido: quão grave é, quanto sangra e se ainda se move. */
export function avalia(s: Soldier, onde: number, arma: Arma, force: number, r: Rng) {
  const [a, b] = CHANCE[onde] ?? (onde & BRACOS ? BRACO : PERNA), k = arma === 1 ? 0.12 : arma === 2 ? -0.25 - 0.2 * force : 0, u = r.next(); let g: Gravidade = u < a + (a ? k : 0) ? 1 : u < b + k ? 2 : 3;
  if (arma === 3) g = u < 0.4 ? 2 : 3; if (s.gib) { g = 3; onde = s.gib & -s.gib; } // membro arrancado
  s.grav = g; s.causa = arma; s.onde = arma === 3 && !s.gib ? 0 : onde; s.trat = 0; s.posto = null; s.stab = false;
  s.crawl = g === 1 || (g === 2 ? r.next() < 0.45 : s.gib !== 0 && r.next() < 0.25); const [p, q] = g === 1 ? SANGUE.leve : g === 3 ? SANGUE.muito : s.crawl ? SANGUE.move : SANGUE.para; s.bleed = r.range(p, q);
}
/** Outro golpe em quem já estava caído: piora um grau e perde as forças. */
export function piora(s: Soldier) { s.grav = Math.min(3, s.grav + 1) as Gravidade; s.trat = 0; s.posto = null; s.stab = false; s.crawl = false; }
/** Curado, ou outro homem na vaga. */
export function sara(s: Soldier) { s.grav = 0; s.causa = 0; s.onde = 0; s.trat = 0; s.posto = null; }
