// O que cada soldado viveu muda quem ele é: a experiência, que vem do fogo, e a fama, que vem dos feitos.
// Como o resto da mente, não gasta o sorteio do jogo: desligada, a batalha sai como se ela não existisse.
import { sorte, type Caso, type Pessoa, type Quem } from "./gente.ts";
import type { Mente } from "./mente.ts";
import { art } from "./planos.ts";
import { clamp, hypot } from "./rng.ts";
import type { Side, Soldier } from "./types.ts";

export type Feito = "salvou" | "mira" | "ferro" | "vidas" | "vista" | "firme";
/** Quantas vezes é preciso repetir o feito para o nome correr, e os apelidos de cada exército. */
export const FEITOS: Record<Feito, { n: number; nomes: [string[], string[]] }> = {
  salvou: { n: 2, nomes: [["Padrinho", "Mão Santa", "Bom Compadre", "Anjo da Guarda", "Reza Forte"], ["Padrino", "Mano Santa", "Buen Compadre", "Ángel", "Curandero"]] },
  mira: { n: 4, nomes: [["Mira Certa", "Olho Fino", "Chumbo Certo", "Caçador", "Pontaria"], ["Ojo Fino", "Buen Pulso", "Plomo Seguro", "Cazador", "Puntería"]] },
  ferro: { n: 3, nomes: [["Ferro Frio", "Corisco", "Braço Forte", "Facão", "Trovoada"], ["Puro Acero", "Relámpago", "Brazo Fuerte", "Machete", "Trueno"]] },
  vidas: { n: 2, nomes: [["Sete Vidas", "Corpo Fechado", "Couro Duro"], ["Siete Vidas", "Cuero Duro", "Mala Hierba"]] },
  vista: { n: 3, nomes: [["Gavião", "Coruja", "Olho Aberto"], ["Gavilán", "Lechuza", "Ojo Abierto"]] },
  firme: { n: 2, nomes: [["Cabeça Fria", "Pé no Chão", "Aroeira"], ["Cabeza Fría", "Quebracho", "Roble"]] },
};
export type Nivel = "recruta" | "feito" | "veterano";
const RECRUTA = 0.3, VETERANO = 0.72; /** Até onde a lição leva: soldado feito, e mais nada. */ export const TREINADO = 0.34;
export const nivelDe = (xp: number): Nivel => (xp < RECRUTA ? "recruta" : xp < VETERANO ? "feito" : "veterano");
/** De quem já veio à guerra com o batalhão: uns recrutas, uns poucos veteranos. `novo`: chegou agora de reforço, quase sempre cru. */
export const praca = (name: number, novo = false) => { const a = sorte(name, 41), b = sorte(name, 42); return novo ? (a < 0.8 ? 0.02 + 0.2 * b : 0.35 + 0.2 * b) : a < 0.24 ? 0.04 + 0.2 * b : a < 0.86 ? 0.34 + 0.26 * b : 0.74 + 0.18 * b; };
/** Metros em que o homem de nome firma os outros; quantos cabem numa companhia; segundos entre um apelido e outro no mesmo exército. */
const PERTO = 10, POR_CIA = 2, ESPERA = 20;

export class Vida {
  private M: Mente; private briga: Float32Array; private meio: [number, number]; private media: [number, number] = [0, 0]; private caixa: [number, number] = [0, 0]; private ultimo: [number, number] = [-99, -99]; private usados = [new Set<string>(), new Set<string>()];
  /** Os homens de nome de cada exército, vivos ou no hospital. */
  readonly nomes: [Soldier[], Soldier[]] = [[], []];
  constructor(M: Mente) { this.M = M; const L = M.sim.men; this.briga = new Float32Array(L.length).fill(-1); this.meio = [0, 1].map((d) => { const Q = L.filter((m) => m.side === d && !m.medic); return Q.reduce((a, m) => a + M.gente.de(m).xp, 0) / Math.max(1, Q.length); }) as [number, number]; }
  get on() { return this.M.on.vida; }
  /** Quanto o fogo e a morte dos outros abalam este homem: o recruta mais, o veterano menos; o soldado médio do começo da batalha, como antes. */
  susto(s: Soldier) { return this.on ? clamp(1 - 0.45 * (this.M.gente.todos[s.id].xp - this.meio[s.side]), 0.7, 1.25) : 1; }
  /** Pressa de quem já carregou a arma mil vezes. */
  mao(s: Soldier) { return this.on ? 1 + 0.16 * (this.M.gente.todos[s.id].xp - this.meio[s.side]) : 1; }

  /** Uma vez a cada meio segundo, para quem está de pé: aprende com o que passa e se firma perto de quem tem nome. */
  vive(s: Soldier) {
    const t = this.M.sim.t, i = s.id, luta = s.act === "melee"; if (s.sup > 0.05 || luta) this.aprende(s, 0.003 * Math.min(1, s.sup * 1.5 + (luta ? 0.6 : 0)));
    if (luta) this.briga[i] = t; else if (this.briga[i] >= 0 && !s.foe && t - this.briga[i] > 6) { this.briga[i] = -1; this.aprende(s, 0.12); this.M.gente.anota(s, "baioneta"); }
    // a conta é em volta da média do lado, como a dos amigos: ninguém ganha moral de graça
    const d = s.side, L = this.nomes[d]; if (!L.length && !this.caixa[d]) return; let w = 0; for (const o of L) if (o !== s && o.st === "ok" && !o.off && hypot(o.x - s.x, o.z - s.z) < PERTO) { w = 1; break; }
    this.media[d] += (w - this.media[d]) * 0.002; const q = this.caixa[d] * 0.004; this.caixa[d] -= q; s.mor += (w - this.media[d]) * 0.12 - q;
  }
  /** Quanto mais sabe, menos falta aprender. */
  private aprende(s: Soldier, v: number, com?: Soldier) { const p = this.M.gente.de(s), a = nivelDe(p.xp); p.xp += (1 - p.xp) * v; const b = nivelDe(p.xp); if (a !== b) { this.M.gente.anota(s, b === "veterano" ? "veterano" : "feito", com); if (b === "veterano") this.M.conta.veteranos++; } }

  /** Aprendeu `v` com o mestre, sem passar pelo fogo. */
  treina(s: Soldier, v: number, m: Soldier) { this.aprende(s, v / Math.max(0.1, 1 - this.M.gente.de(s).xp), m); }

  /** O diário avisa: alguns fatos ensinam, outros fazem nome. */
  fato(s: Soldier, k: Caso, o?: Quem | null) { if (!this.on || s.medic) return; if (k === "voltou" || k === "sarou") { this.aprende(s, 0.12); this.soma(s, "vidas"); } else if (k === "socorreu") { const L = this.M.gente.de(s).salvos; if (o && !L.includes(o.name)) { L.push(o.name); this.soma(s, "salvou"); } } else if (k === "avisou") this.soma(s, "vista"); else if (k === "cortou") this.soma(s, "firme"); }
  /** Caiu `t`, pela mão de `by`. */
  caiu(t: Soldier, by: Soldier | null, steel: boolean) {
    if (!this.on) return; this.briga[t.id] = -1; if (by && by.side !== t.side && !by.gun && !by.gunner && !by.medic) this.soma(by, steel ? "ferro" : "mira");
    const p = this.M.gente.de(t); if (!this.nomes[t.side].includes(t)) return; const S = this.M.sim, c = t.c; for (const o of c.men) if (o !== t && o.st === "ok" && hypot(o.x - t.x, o.z - t.z) < 30) { const v = 5 * this.susto(o); o.mor -= v; this.caixa[t.side] -= v; }
    if (t.st === "dead") this.muda(t); else S.msg(t.side, `Cai ferido “${p.apelido}”, d${art(c)} ${c.name} do ${c.b.short}`, t.x, t.z);
  }
  /** Mudou de estado: quem morreu, rendeu-se ou deixou o campo sai da lista, seja como for que aconteceu. */
  muda(s: Soldier) { if ((s.st !== "dead" && s.st !== "gone" && s.st !== "sur") || !this.nomes[s.side].includes(s)) return; const c = s.c; this.tira(s); if (s.st === "dead") this.M.sim.msg(s.side, `Morre “${this.M.gente.de(s).apelido}”, d${art(c)} ${c.name} do ${c.b.short}`, s.x, s.z); }
  /** Morreu ou deu a vaga a outro. */
  tira(s: Soldier) { this.briga[s.id] = -1; const L = this.nomes[s.side], i = L.indexOf(s); if (i >= 0) L.splice(i, 1); }
  private soma(s: Soldier, k: Feito) {
    const S = this.M.sim, p = this.M.gente.de(s), n = (p.feitos[k] = (p.feitos[k] ?? 0) + 1), F = FEITOS[k], d: Side = s.side, c = s.c; if (p.apelido || n < F.n || s.st !== "ok" || c.id < 0 || c.band || s.rank === 1 || S.t - this.ultimo[d] < ESPERA || this.nomes[d].filter((o) => o.c === c).length >= POR_CIA) return;
    const livres = () => F.nomes[d].filter((q) => !this.usados[d].has(q)); let L = livres(); if (!L.length) { const vivos = this.nomes[d].map((o) => this.M.gente.de(o).apelido); for (const q of F.nomes[d]) if (!vivos.includes(q)) this.usados[d].delete(q); L = livres(); if (!L.length) return; } // acabaram: volta a correr o nome de quem já se foi
    p.apelido = L[(sorte(s.name, 43) * L.length) | 0]; p.por = k; this.usados[d].add(p.apelido); this.nomes[d].push(s); this.ultimo[d] = S.t; this.M.conta.apelidos++; this.M.gente.anota(s, "apelido");
    S.msg(d, `Um soldado d${art(c)} ${c.name} do ${c.b.short} ${PELO[k](n)}. Agora o chamam de “${p.apelido}”`, s.x, s.z);
  }
}
/** O feito em palavras: "ele…". */
export const PELO: Record<Feito, (n: number) => string> = {
  salvou: (n) => `socorreu ${n} companheiros`, mira: (n) => `derrubou ${n} inimigos a tiro`, ferro: (n) => `venceu ${n} inimigos corpo a corpo`,
  vidas: (n) => `foi ferido e voltou à tropa ${n} vezes`, vista: (n) => `deu o alarme ${n} vezes`, firme: (n) => `desmentiu ${n} boatos`,
};
/** Por que ficou conhecido. */
export const famaDe = (p: Pessoa) => (p.apelido && p.por ? PELO[p.por](p.feitos[p.por] ?? 1) : "");
