// Gente com nome: o jeito de cada soldado, os três camaradas dele, o diário do que viveu e a conversa nas horas calmas.
// Nada aqui gasta o sorteio do jogo: tudo sai de `sorte`, tirada do nome do homem, para a mesma semente dar sempre a mesma batalha.
import type { Coisa } from "./canto.ts";
import type { Mente } from "./mente.ts";
import { praca, type Feito } from "./vida.ts";
import { clamp, hypot } from "./rng.ts";
import { W, D } from "./terrain.ts";
import type { Company, Side, Soldier, State } from "./types.ts";

/** Número de 0 a 1 tirado de até três inteiros. */
export const sorte = (a: number, b: number, c = 0) => { let v = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 3, 1274126177); v = Math.imul(v ^ (v >>> 13), 1103515245); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
/** Coragem, perícia e aparência de quem não veio na primeira leva. */
export const feitio = (name: number, side: Side) => ({ brave: clamp(0.2 + 0.75 * sorte(name, 1) + (side ? 0.12 : 0), 0, 1), skill: 0.75 + 0.5 * sorte(name, 2), seed: sorte(name, 3) });

export type Traco = "paciente" | "curioso" | "camarada" | "falador";
/** Quem é, mesmo depois que a vaga dele passou a outro. */
export interface Quem { side: Side; name: number }
export type Caso = "chegou" | "ferido" | "raspao" | "socorrido" | "hospital" | "voltou" | "posto" | "sarou" | "socorreu" | "perdeu" | "abateu" | "fugiu" | "firmou" | "comando" | "canhao" | "partilhou" | "recebeu" | "recado" | "avisou" | "espiou" | "vingar" | "rendeu" | "morreu" | "vulto" | "cortou" | "baioneta" | "feito" | "veterano" | "apelido" | "aprendeu" | "ensinou" | "cozinhou" | "tocou" | "canto" | "lembrou" | "semcanto";
/** Fatos do dia a dia: contam-se, em vez de encher o diário. */
export const ROTINA: ReadonlySet<Caso> = new Set<Caso>(["aprendeu", "ensinou", "cozinhou", "tocou"]);
/** Um fato do diário: hora do dia, o que houve, com quem e quantas vezes. */
export interface Fato { h: number; t: number; k: Caso; o?: Quem; n: number; /** A coisa que guardou. */ que?: Coisa }
export interface Pessoa extends Quem { id: number; de: string; diario: Fato[]; jeito: Record<Traco, number>; amigos: number[]; laco: number[]; perdas: number; brave: number; /** Experiência, de 0 a 1. */ xp: number; feitos: Partial<Record<Feito, number>>; /** Nome dos que já socorreu. */ salvos: number[]; apelido: string; /** O feito que lhe deu o apelido. */ por?: Feito; /** O veterano que o ensina. */ mestre?: Quem }
/** Conversa de dois, só de se ver e ouvir. `falas`: quem fala, que frase do repertório e quando. */
export interface Conversa { a: Soldier; b: Soldier; t: number; fim: number; falas: { a: boolean; n: number; t: number }[]; /** É uma lição: quem a encerra é ela. */ aula?: boolean }
/** Gesto de um homem para outro, ou para um ponto do campo. */
export interface Gesto { k: "ombro" | "passa" | "aponta"; t: number; fim: number; x: number; z: number; /** O que passa de mão em mão. */ que?: "cartucho" | "fumo" }

/** As mesmas frases gravadas para o jogo, na mesma ordem da gravação. */
export const FALAS: [string[], string[]] = [
  ["Tá frio hoje, hein?", "Cadê a água?", "Olha lá, do outro lado.", "Me dá fogo aí, companheiro.", "Será que eles vêm?", "Que saudade de casa...", "Veio carta pra mim?", "Essa lama não acaba nunca.", "Tô com uma fome danada.", "Que Deus nos ajude.", "Não dormi nada essa noite.", "Guarda esse cartucho, homem.", "Ele disse que sai carne seca.", "Firme, rapaz. Firme.", "Meu pé tá em carne viva.", "Lá na Bahia faz calor de verdade.", "Quando acabar, eu volto pro Ceará.", "Você ouviu isso?", "Tá quieto demais.", "Minha mãe nem sabe que eu tô aqui.", "Esse brejo fede.", "Empresta a tua faca.", "Dizem que o general passou cedo.", "Limpa essa arma direito.", "Acabou o fumo?", "Eu conto um, dois, três... e nada de chuva.", "O cabo tá de mau humor hoje.", "Ontem levaram o Antônio.", "Reza comigo.", "Hoje não morre ninguém, tá certo?"],
  ["Qué calor, compadre.", "¿Dónde está el agua?", "Mirá allá, el otro lado.", "Ya vienen los cambá.", "Mba'éichapa, che irũ.", "Iporã, iporã.", "Tengo hambre, hermano.", "¿Cuánto falta para la noche?", "No te duermas.", "Qué barro maldito.", "Ñandejára nos cuide.", "Mi madre reza por mí.", "Aguantá un poco más.", "¿Escuchaste eso?", "Dame un poco de yerba.", "El mariscal nos mira.", "Guardá la pólvora seca.", "Che róga mombyry ete."],
];
type Hora = "noite" | "dia" | "fome" | "sono" | "luto" | "quieto" | "";
/** Conversas inteiras: frases do repertório que respondem umas às outras, e quando cabem. */
const PAPOS: [[Hora, ...number[]][], [Hora, ...number[]][]] = [
  [["noite", 0, 3], ["noite", 10, 18], ["noite", 17, 18, 13], ["dia", 1, 20], ["dia", 7, 14], ["dia", 25, 15], ["fome", 8, 12], ["fome", 8, 24], ["sono", 10, 13], ["luto", 27, 9, 28], ["luto", 28, 29], ["quieto", 4, 18], ["quieto", 2, 4], ["quieto", 17, 2], ["", 5, 16], ["", 19, 5], ["", 6, 19], ["", 26, 23], ["", 22, 26], ["", 24, 3], ["", 21, 23], ["", 16, 15], ["", 11, 29], ["", 20, 7]],
  [["dia", 0, 1], ["dia", 9, 12], ["noite", 8, 13], ["noite", 7, 12], ["fome", 6, 14], ["fome", 14, 5], ["sono", 8, 12], ["luto", 10, 11], ["luto", 11, 12], ["quieto", 3, 16], ["quieto", 13, 2], ["quieto", 2, 3], ["", 4, 5], ["", 17, 11], ["", 15, 16], ["", 11, 17], ["", 4, 14], ["", 9, 5]],
];
/** Segundos que uma fala dura no ar, com a pausa. */
const RITMO = 3.1;
const vivo = (s: Soldier) => s.st === "ok" || s.st === "rout";

export class Gente {
  readonly todos: Pessoa[] = []; /** Quem já deu lugar a outro. */ readonly passados: Pessoa[] = [];
  conversas: Conversa[] = []; gestos = new Map<number, Gesto>();
  private M: Mente; private st: State[] = []; private kills: number[] = []; private rank: number[] = []; /** Na última baixa, foi para um posto? */ private noPosto: number[] = []; private peca: boolean[] = []; private ate: Float32Array; private volta: Float32Array;
  constructor(M: Mente) {
    this.M = M; const L = M.sim.men; this.ate = new Float32Array(L.length).fill(-99); this.volta = new Float32Array(L.length).fill(-99);
    for (const s of L) { this.todos.push(this.novo(s)); this.st.push(s.st); this.kills.push(s.kills); this.rank.push(s.rank); this.peca.push(!!s.gun); }
    for (const c of M.sim.cos) this.enturma(c);
  }
  de(s: Soldier) { return this.todos[s.id]; }
  private novo(s: Soldier, chega = false): Pessoa { const n = s.name, c = s.c; return { side: s.side, name: n, id: s.id, de: s.gunner ? "Artilharia" : c.id < 0 ? c.name : c.b.short + (c.band ? "" : `, ${c.name}`), diario: [], jeito: { paciente: sorte(n, 37), curioso: sorte(n, 23), camarada: sorte(n, 51), falador: sorte(n, 11) }, amigos: [], laco: [], perdas: 0, brave: s.brave, xp: s.rank === 1 ? 0.6 + 0.3 * sorte(n, 42) : praca(n, chega), feitos: {}, salvos: [], apelido: "" }; }
  /** Camaradas de rancho: grupos de seis vizinhos, numa roda sorteada. Cada um é amigo dos dois ao lado e do que está em frente, e a amizade vale para os dois. */
  private enturma(c: Company) {
    for (let g = 0; g < c.men.length; g += 6) {
      const R = c.men.slice(g, g + 6).sort((a, b) => sorte(a.name, 5, c.id) - sorte(b.name, 5, c.id)), n = R.length; if (n < 2) continue;
      R.forEach((m, i) => { const p = this.todos[m.id]; for (const k of new Set([1, n - 1, n >> 1])) { const o = R[(i + k) % n]; if (o === m || p.amigos.includes(o.id)) continue; const q = this.todos[o.id], v = 0.35 + 0.35 * sorte(Math.min(m.name, o.name), Math.max(m.name, o.name), 5) + 0.3 * Math.min(p.jeito.camarada, q.jeito.camarada); this.une(p, q, v); } });
    }
  }
  private une(p: Pessoa, q: Pessoa, v: number) { p.amigos.push(q.id); p.laco.push(v); q.amigos.push(p.id); q.laco.push(v); }
  laco(a: Soldier, b: Soldier) { const p = this.todos[a.id], k = p.amigos.indexOf(b.id); return k < 0 ? 0 : p.laco[k]; }
  /** O que passaram juntos aproxima os dois. */
  aproxima(a: Soldier, b: Soldier, v: number) { const p = this.todos[a.id], q = this.todos[b.id], i = p.amigos.indexOf(b.id), j = q.amigos.indexOf(a.id); if (i >= 0 && j >= 0) p.laco[i] = q.laco[j] = Math.min(1, p.laco[i] + v); }

  /** Aproxima os dois, ou faz deles amigos novos; quem já tem muitos fica com os que tem. */
  amiga(a: Soldier, b: Soldier, novo: number, v: number) { const p = this.todos[a.id], q = this.todos[b.id]; if (p.amigos.includes(b.id)) this.aproxima(a, b, v); else if (p.amigos.length < 6 && q.amigos.length < 6) this.une(p, q, novo); }

  // ---------- diário ----------
  /** Anota um fato, e a experiência e a fama tomam conhecimento. */
  anota(s: Soldier, k: Caso, o?: Quem | Soldier | null, n = 1, que?: Coisa) { if (this.M.on.gente) this.escreve(s, k, o, n, que); this.M.vida.fato(s, k, o); }
  /** Repetido logo depois, só aumenta a conta. */
  private escreve(s: Soldier, k: Caso, o: Quem | Soldier | null | undefined, n: number, que?: Coisa) {
    const p = this.todos[s.id], u = p.diario[p.diario.length - 1], q = o ? { side: o.side, name: o.name } : undefined; if (k === "abateu") { const a = p.diario.find((f) => f.k === k); if (a) { a.n += n; a.t = this.M.sim.t; a.h = this.M.sim.hour; return; } }
    if (ROTINA.has(k)) { const a = p.diario.find((f) => f.k === k && f.o?.name === q?.name && f.o?.side === q?.side); if (a) { a.n += n; a.t = this.M.sim.t; a.h = this.M.sim.hour; return; } } // o que se repete todo dia ocupa uma linha só
    if (u && u.k === k && u.o?.name === q?.name && this.M.sim.t - u.t < 60) { u.n += n; u.t = this.M.sim.t; return; }
    p.diario.push({ h: this.M.sim.hour, t: this.M.sim.t, k, o: q, n, que }); if (p.diario.length > 24) p.diario.splice(1, 1);
  }
  /** Outro homem ocupou a vaga: começa sem amigos firmes e sem passado. */
  private troca(s: Soldier) {
    const v = this.todos[s.id], p = this.novo(s, true); this.M.vida.tira(s); p.amigos = v.amigos; p.laco = v.amigos.map(() => 0.12); for (const i of v.amigos) { const q = this.todos[i], k = q.amigos.indexOf(s.id); if (k >= 0) q.laco[k] = 0.12; }
    if (v.diario.length) { this.passados.push(v); if (this.passados.length > 400) this.passados.splice(0, 100); } this.todos[s.id] = p; this.st[s.id] = s.st; this.kills[s.id] = s.kills; this.rank[s.id] = s.rank; this.anota(s, "chegou"); this.gestos.delete(s.id);
  }
  /** Confere um homem: o que mudou desde a última vez vira fato no diário. */
  confere(s: Soldier) {
    const i = s.id; if (this.todos[i].name !== s.name) return this.troca(s); const a = this.st[i], b = s.st;
    if (s.kills > this.kills[i]) this.anota(s, "abateu", null, s.kills - this.kills[i]); this.kills[i] = s.kills;
    if (s.rank === 1 && this.rank[i] !== 1 && s.c.id >= 0) this.anota(s, "comando"); this.rank[i] = s.rank; const g = !!s.gun; if (g && !this.peca[i] && !s.gunner) this.anota(s, "canhao"); this.peca[i] = g;
    if (a === b) return; this.st[i] = b; this.M.vida.muda(s); if (b === "evac" && this.M.on.noticia) this.M.noticia.relata(s);
    if (b === "rout") this.anota(s, "fugiu"); else if (b === "ok" && a === "rout") this.anota(s, "firmou"); else if (b === "evac") { this.noPosto[i] = +!!s.posto; this.anota(s, s.posto ? "posto" : "hospital"); } else if (b === "ok" && a === "evac") this.anota(s, this.noPosto[i] ? "sarou" : "voltou"); else if (b === "sur") this.anota(s, "rendeu");
    else if (b === "dead") { this.anota(s, "morreu"); for (const k of this.todos[i].amigos) { const o = this.M.sim.men[k]; if (vivo(o) || o.st === "down" || o.st === "evac") { this.todos[k].perdas++; this.anota(o, "perdeu", s); } } }
  }

  // ---------- conversa ----------
  /** De folga e sossegado, com as mãos livres para conversar. */
  livre(s: Soldier) { const c = s.c; return s.st === "ok" && !s.foe && !s.help && !s.up && !s.gun && !s.medic && s.v < 0.2 && s.sup < 0.05 && s.sleep > 0.08 && c.cd > 150 && c.sup < 0.05 && !c.moving && !c.band && !this.M.noticia.vigias.has(s.id) && !this.M.oficios.tocando(s) && (s.act === "idle" || s.act === "sit" || (s.act === "rest" && s.mood === 0)) && (!s.off || (s.off.st === "on" && s.off.k === "roda")); }
  /** Uma vez por segundo: começa e termina as conversas. */
  papos() {
    const S = this.M.sim, t = S.t; this.conversas = this.conversas.filter((q) => { const ok = t < q.fim && (q.aula || (this.livre(q.a) && this.livre(q.b))) && hypot(q.a.x - q.b.x, q.a.z - q.b.z) < 4.5; if (!ok) { this.volta[q.a.id] = this.volta[q.b.id] = t + 6 + 20 * sorte(q.a.name, t | 0); this.ate[q.a.id] = this.ate[q.b.id] = -99; } return ok; });
    for (const [i, g] of this.gestos) if (t > g.fim) this.gestos.delete(i);
    for (const c of S.cos) {
      if (!c.active || c.cd < 150 || c.sup > 0.05 || c.moving || c.band || sorte(c.id + this.M.sal, t | 0, 61) > 0.35) continue; let n = 0; for (const q of this.conversas) if (q.a.c === c) n++; if (n >= Math.ceil(c.active / 9)) continue;
      const a = c.men[(sorte(c.id + this.M.sal, t | 0, 62) * c.men.length) | 0]; if (!this.livre(a) || this.ate[a.id] > t || this.volta[a.id] > t || sorte(a.name, t | 0, 63) > 0.25 + 0.75 * this.todos[a.id].jeito.falador) continue;
      let b: Soldier | null = null, bs = 0; S.near(a.x, a.z, 3.6, (o, d) => { if (o === a || o.c !== c || d < 0.4 || this.ate[o.id] > t || !this.livre(o)) return; const v = (0.4 + this.laco(a, o)) / (0.5 + d * d); if (v > bs) { bs = v; b = o; } }); if (b) this.fala(a, b);
    }
  }
  private fala(a: Soldier, b: Soldier) {
    const S = this.M.sim, t = S.t, L = PAPOS[a.side], p = this.todos[a.id], hora = (k: Hora) => !k ? 1 : k === "noite" ? (S.light < 0.4 ? 2 : 0) : k === "dia" ? (S.light > 0.7 ? 1.4 : 0) : k === "fome" ? (a.food < 0.45 ? 3 : 0) : k === "sono" ? (a.sleep < 0.35 ? 3 : 0) : k === "luto" ? (p.perdas ? 3 : 0) : a.c.cd < 600 ? 1.5 : 0.7;
    let x = sorte(a.name, t | 0, 71) * L.reduce((s, q) => s + hora(q[0]), 0), papo = L[L.length - 1]; for (const q of L) if ((x -= hora(q[0])) < 0) { papo = q; break; }
    const F = papo.slice(1) as number[], falas = F.map((n, i) => ({ a: i % 2 === 0, n, t: t + 0.8 + i * RITMO })), fim = t + 1.6 + F.length * RITMO + 4 * sorte(b.name, t | 0, 72); this.conversas.push({ a, b, t, fim, falas }); this.ate[a.id] = this.ate[b.id] = fim; this.M.conta.conversas++; this.aproxima(a, b, 0.02);
    if (papo[0] === "luto" || (b.mor < 60 && this.laco(a, b) > 0.5)) this.gesto(a, "ombro", b, 2.6); else if (papo[0] === "quieto") this.gesto(a, "aponta", { x: a.c.cd < 900 ? a.c.tx : a.x + Math.sin(a.c.h) * 60, z: a.c.cd < 900 ? a.c.tz : a.z + Math.cos(a.c.h) * 60 }, 2.4); else if (sorte(a.name, t | 0, 73) < 0.2) this.gesto(a, "passa", b, 2.2);
  }
  gesto(s: Soldier, k: Gesto["k"], p: { x: number; z: number }, d: number, que?: Gesto["que"]) { this.gestos.set(s.id, { que, k, t: this.M.sim.t, fim: this.M.sim.t + d, x: p.x, z: p.z }); }
  /** Com quem este homem conversa agora. */
  com(s: Soldier): Soldier | null { if (this.ate[s.id] < this.M.sim.t) return null; for (const q of this.conversas) if (q.a === s) return q.b; else if (q.b === s) return q.a; return null; }

  // ---------- curiosidade ----------
  /** De folga, o curioso vai olhar de perto o que há em volta: um canhão, a beira da água, a companhia vizinha. Fica ao alcance da corneta. */
  espia(s: Soldier) {
    const S = this.M.sim, c = s.c, t = S.t, p = this.todos[s.id]; if (p.jeito.curioso < 0.6 || s.rank || s.off || s.away || s.rest > 0 || c.cd < 190 || c.order.k !== "hold" || c.watch === "vigilia" || c.works.length || c.trench?.want || s.load < 1 || this.ate[s.id] > t || !this.livre(s) || S.t - c.orderT < 30 || sorte(s.name, t | 0, 81) > 0.012 * p.jeito.curioso) return;
    if (c.men.some((m) => m.off?.k === "espia")) return; const L: { x: number; z: number }[] = [], perto = (q: { x: number; z: number }) => { const d = hypot(q.x - c.cx, q.z - c.cz); return d > 9 && d < 55; };
    for (const g of S.art.guns) if (perto(g)) L.push(g); for (const q of S.cos) if (q !== c && q.side === c.side && q.active && !q.moving && perto({ x: q.cx, z: q.cz })) L.push({ x: q.cx, z: q.cz }); for (const q of S.camp[s.side].kitchens) if (perto(q)) L.push(q); for (const q of S.wild.hearths) if (perto(q)) L.push(q); for (const q of S.objs) if (perto(q)) L.push(q);
    if (!L.length) return; const q = L[(sorte(s.name, t | 0, 82) * L.length) | 0], dx = s.x - q.x, dz = s.z - q.z, d = hypot(dx, dz) || 1, r = Math.min(d, 3.4), x = clamp(q.x + (dx / d) * r, 3, W - 3), z = clamp(q.z + (dz / d) * r, 3, D - 3); if (S.ter.at(x, z) < 0.1 || S.ter.cov[S.ter.idx(x, z)] > 0.3) return;
    s.rest = 0; s.cvx = NaN; s.off = { k: "espia", st: "go", x, z, bed: -2, t: 0, f: Math.atan2(q.x - x, q.z - z), end: 10 + 16 * sorte(s.name, t | 0, 83) }; this.anota(s, "espiou"); this.M.conta.espias++;
  }
}
