// Os recantos da turma: numa vala sossegada, os homens de um trecho juntam as suas coisas em volta de uma mala, de um barril, de uma manta no chão.
// São poucos por vala, cada um de um tipo, e quase tudo fica pelo chão. O que cada homem traz vem de quem é e do que viveu. Como o resto da mente, não gasta o sorteio do jogo.
import { sorte, type Quem } from "./gente.ts";
import type { Mente } from "./mente.ts";
import { antesDe } from "./oficios.ts";
import { clamp, hypot } from "./rng.ts";
import type { Trench } from "./terrain.ts";
import type { Company, Side, Soldier } from "./types.ts";

export const COISAS = ["vela", "caneca", "cuia", "garrafa", "moringa", "panela", "flor", "santo", "carta", "retrato", "livro", "baralho", "cachimbo", "talha", "plaina", "navalha", "cruz", "rosario", "ferradura", "fita", "pandeiro", "flauta", "cantil", "botas", "trouxa", "viola"] as const;
export type Coisa = (typeof COISAS)[number];
/** As desenhadas de pé, penduradas na mão: no chão, ficam deitadas. */
export const PENDE: ReadonlySet<Coisa> = new Set<Coisa>(["rosario", "ferradura", "fita", "pandeiro", "flauta"]);
/** Artigo e nome: "um cachimbo", "o cachimbo". */
const NOMES: Record<Coisa, ["o" | "a", string]> = { vela: ["a", "vela"], caneca: ["a", "caneca"], cuia: ["a", "cuia de mate"], garrafa: ["a", "garrafa"], moringa: ["a", "moringa"], panela: ["a", "panela"], flor: ["a", "flor do campo"], santo: ["o", "santo de madeira"], carta: ["a", "carta de casa"], retrato: ["o", "retrato"], livro: ["o", "livro"], baralho: ["o", "baralho"], cachimbo: ["o", "cachimbo"], talha: ["o", "cavalinho de madeira"], plaina: ["a", "plaina"], navalha: ["a", "navalha"], cruz: ["a", "cruz"], rosario: ["o", "rosário"], ferradura: ["a", "ferradura"], fita: ["a", "fita"], pandeiro: ["o", "pandeiro"], flauta: ["a", "flauta"], cantil: ["o", "cantil"], botas: ["o", "par de botas"], trouxa: ["a", "trouxa de roupa"], viola: ["a", "viola"] };
export const umaCoisa = (k: Coisa) => `${NOMES[k][0] === "o" ? "um" : "uma"} ${NOMES[k][1]}`, aCoisa = (k: Coisa) => NOMES[k].join(" ");
const DE_ANTES: Record<string, Coisa> = { carpinteiro: "plaina", poceiro: "moringa", cozinheiro: "panela", "barbeiro e tratava feridas": "navalha", "tocador de pandeiro": "pandeiro", "tocador de flauta": "flauta", lavrador: "flor", vaqueiro: "ferradura", tropeiro: "viola", "peão de estância": "ferradura", pescador: "talha", canoeiro: "talha", seringueiro: "garrafa", alfaiate: "trouxa", caixeiro: "livro", oleiro: "moringa", ervateiro: "cuia", sapateiro: "botas", "carregador do porto": "baralho" };
/** Quantas iguais cabem num recanto e na vala inteira; as que não estão aqui, uma e duas. */
const IGUAIS: Partial<Record<Coisa, [number, number]>> = { caneca: [2, 4], garrafa: [2, 3], vela: [2, 4], cantil: [1, 3], trouxa: [2, 3], cruz: [5, 9] };
/** Metros que cada uma toma no chão, do centro à beira. */
const TAM: Partial<Record<Coisa, number>> = { moringa: 0.08, panela: 0.12, pandeiro: 0.13, viola: 0.26, flauta: 0.15, trouxa: 0.17, botas: 0.13, livro: 0.1, carta: 0.09, plaina: 0.11, navalha: 0.11, cantil: 0.1, baralho: 0.08 };
const tam = (k: Coisa) => TAM[k] ?? 0.06;
/** As que só ficam no chão, nunca em cima de outra coisa. */
const SO_CHAO: ReadonlySet<Coisa> = new Set<Coisa>(["trouxa", "botas", "viola", "panela", "pandeiro", "cruz"]);

/** `a`, `b`: metros para o lado e para a frente do centro do recanto; `h`: altura acima do chão dele (0: no chão); `g`: giro; `cai`: garrafa tombada. `de`, `s`: de quem é; `veio`: de quem era ou, na cruz, por quem é. */
export interface Trem { k: Coisa; veio?: Quem; de: Quem; s: number; a: number; b: number; h: number; g: number; cai?: boolean; /** Desde quando o dono está morto. */ orfa?: number }
export type Base = "mala" | "cesto" | "trouxas" | "prateleira" | "oratorio" | "barril" | "caixote" | "manta" | "toco";
/** Os que ficam dentro da vala, no pé do barranco; os outros, no terreiro atrás dela. */
export const DENTRO: ReadonlySet<Base> = new Set<Base>(["mala", "cesto", "trouxas", "prateleira", "oratorio"]);
/** Os que se fazem a martelo; os outros se trazem e se ajeitam. */
export const OBRADA: ReadonlySet<Base> = new Set<Base>(["prateleira", "oratorio"]);
/** Lugares em cima ou dentro de cada um: lado, frente e altura. */
const TAMPO: Record<Base, [number, number, number][]> = { mala: [[-0.17, -0.02, 0.17], [0.16, -0.04, 0.17], [0.01, 0.05, 0.17]], cesto: [[-0.06, 0, 0.15], [0.07, 0.03, 0.15]], trouxas: [[-0.2, 0, 0.27]], prateleira: [[-0.4, -0.07, 0.002], [0.13, -0.06, 0.002], [0.42, -0.08, 0.002]], oratorio: [[-0.08, 0, 0.13], [0.08, -0.02, 0.13]], barril: [[-0.1, 0.05, 0.607], [0.1, -0.07, 0.607]], caixote: [[-0.16, 0.03, 0.33], [0.05, -0.07, 0.33], [0.18, 0.07, 0.33]], manta: [[-0.42, 0.12, 0.015], [-0.12, -0.2, 0.015], [0.2, 0.16, 0.015], [0.45, -0.12, 0.015]], toco: [[0.02, 0, 0.37]] };
const RAIO: Record<Base, number> = { mala: 0.4, cesto: 0.24, trouxas: 0.42, prateleira: 0, oratorio: 0.24, barril: 0.29, caixote: 0.35, manta: 0.72, toco: 0.24 }, OBRA: Record<Base, number> = { mala: 5, cesto: 4, trouxas: 5, prateleira: 14, oratorio: 18, barril: 6, caixote: 5, manta: 6, toco: 6 };
/** `u`: metros da ponta da vala; `f`: para onde está virado; `quando`: última vez em que se trabalhou nele; `acesa`: até quando arde a vela. */
export interface Canto { id: number; t: Trench; u: number; x: number; z: number; f: number; side: Side; base: Base; p: number; L: Trem[]; quando: number; acesa: number }
/** O que ele faz ali: de joelhos (`monta`, `poe`, `lembra`, `acende`, `reza`) ou sentado em volta. */
export type Faz = "monta" | "poe" | "lembra" | "acende" | "reza" | "le" | "talha" | "mate" | "joga";
export const SENTADO: ReadonlySet<Faz> = new Set<Faz>(["le", "talha", "mate", "joga"]);
/** Segundos de cada coisa, e quando, no gesto de pôr, ela deixa a mão. */
const DURA: Record<Faz, number> = { monta: 40, poe: 5, lembra: 6, acende: 5, reza: 14, le: 22, talha: 26, mate: 20, joga: 40 }, POUSA = 2.8, CABEM = 9, BRACO = 0.55;
const chave = (q: Quem) => `${q.side}:${q.name}`, mesmo = (a: Quem, b: Quem) => a.side === b.side && a.name === b.name;
/** Do recanto para o campo. */
export const lugarDe = (k: Canto, a: number, b: number) => { const c = Math.cos(k.f), s = Math.sin(k.f); return { x: k.x + a * c + b * s, z: k.z - a * s + b * c }; };
const ONDE: Record<Base, string> = { mala: "Numa mala aberta que a turma divide", cesto: "Junto do cesto da turma", trouxas: "Junto das trouxas da turma", prateleira: "Na prateleira que a turma fincou no barranco", oratorio: "No oratório da companhia", barril: "Em volta do barril que serve de mesa", caixote: "Em volta do caixote da turma", manta: "Na manta estendida atrás da vala", toco: "Em volta de um toco, atrás da vala" };

export class Cantos {
  L: Canto[] = []; version = 0; private M: Mente; private ids = 1; private de = new Map<number, { k: Canto; name: number }>(); /** O que cada um leva consigo até pôr de novo. */ private bolsa = new Map<string, { k: Coisa; veio?: Quem }[]>(); private volta: Float32Array; private longe: Float32Array; private quebrou = new Map<Trench, number>();
  constructor(M: Mente) { this.M = M; this.volta = new Float32Array(M.sim.men.length); this.longe = new Float32Array(M.sim.men.length); }
  get on() { return this.M.on.canto; }
  /** Um recanto no terreiro toma este lugar? */
  ocupa(x: number, z: number, r: number) { return this.L.some((k) => !DENTRO.has(k.base) && hypot(k.x - x, k.z - z) < r + 0.9); }
  private seu(q: Trem, s: Soldier) { return q.s === s.id && q.de.name === s.name; }
  /** As coisas deste homem, e onde estão. */
  coisas(s: Soldier) { return this.L.flatMap((k) => k.L.filter((q) => this.seu(q, s)).map((q) => ({ k, q }))); }

  /** O que ele quer ter, na ordem em que vai pondo. */
  gosta(s: Soldier): Coisa[] {
    const p = this.M.gente.de(s), n = p.name, u = sorte(n, 121), j = p.jeito, t = (Object.keys(j) as (keyof typeof j)[]).reduce((a, b) => (j[b] > j[a] ? b : a)), mix = (L: Coisa[], c: number) => L.sort((a, b) => sorte(n, COISAS.indexOf(a), c) - sorte(n, COISAS.indexOf(b), c));
    const fe: Coisa = u < 0.28 ? "carta" : u < 0.48 ? "retrato" : u < 0.7 ? "santo" : u < 0.86 ? "rosario" : "cachimbo", jeito: Coisa = t === "paciente" ? "talha" : t === "curioso" ? "livro" : t === "camarada" ? "baralho" : p.side || u < 0.3 ? "cuia" : "caneca", resto: Coisa[] = ["vela", "caneca", "garrafa", "trouxa", "cantil", "flor"]; if (!p.side) resto.push("botas"); // o paraguaio lutava descalço
    return [...new Set([...mix([DE_ANTES[antesDe(p.side, n)] ?? "vela", fe, jeito], 123), ...mix(resto, 124)])];
  }

  // ---------- lugar ----------
  private ponto(t: Trench, u: number, v: number) { const L = hypot(t.b.x - t.a.x, t.b.z - t.a.z); return { x: t.a.x + ((t.b.x - t.a.x) * u) / L + Math.sin(t.face) * v, z: t.a.z + ((t.b.z - t.a.z) * u) / L + Math.cos(t.face) * v }; }
  /** Pé do barranco da frente, onde o fundo ainda é plano; para a prateleira, a altura em que ela se finca. */
  private frente(t: Trench, u: number, alto: boolean, lado = 1) {
    const T = this.M.sim.ter, D = t.dois ? 0.75 : 0, em = (v: number) => { const p = this.ponto(t, u, (v + D) * lado); return T.at(p.x, p.z); }; let v = 0;
    if (alto) { for (v = 0.75; v < 2 && em(v) - em(v - 0.62) < 0.42; ) v += 0.05; if (v >= 2 || em(v + 0.3) - em(v) < 0.12) return null; } else { for (v = 1.4; v > 0.7 && Math.abs(em(v) - em(0.3)) > 0.14; ) v -= 0.05; if (v <= 0.7) return null; v -= 0.17; }
    const p = this.ponto(t, u, (v + D) * lado); return T.cov[T.idx(p.x, p.z)] < 0.3 ? p : null;
  }
  private vaga(t: Trench, u: number) { return t.st[clamp(Math.floor((u / hypot(t.b.x - t.a.x, t.b.z - t.a.z)) * t.st.length), 0, t.st.length - 1)]; }
  /** Os recantos que esta vala terá: poucos, nunca dois iguais, ora dentro, ora no terreiro. Só uma vala em três ganha prateleira. */
  private plano(t: Trench): Base[] {
    const q = t.id * 31 + this.M.sal, mix = (L: Base[], c: number) => L.map((b, i) => [sorte(q, i, c), b] as const).sort((a, b) => a[0] - b[0]).map((e) => e[1]), D = mix(["mala", "cesto", "trouxas"], 140), F = t.dois ? [] : mix(["barril", "caixote", "manta", "toco"], 141); if (sorte(q, 1, 142) < 0.33) D[0] = "prateleira";
    const n = clamp(Math.round(hypot(t.b.x - t.a.x, t.b.z - t.a.z) / 6.5), 2, 5), L: Base[] = []; if (t.dois) return D.slice(0, n); for (let i = 0; L.length < n; i++) { const b = (i % 2 ? F : D)[i >> 1]; if (b) L.push(b); } return L;
  }
  /** O próximo recanto a fazer nesta vala, e onde. O oratório só aparece depois que a companhia perde alguém. */
  private novo(c: Company): Canto | null {
    const S = this.M.sim, T = S.ter, t = c.trench!, h = S.homes.all.get(t), q = t.id * 31 + this.M.sal; if (!h || S.t < (this.quebrou.get(t) ?? 0)) return null; const tem = this.L.filter((k) => k.t === t); if (tem.some((k) => k.p < 1) || h.age < 25 + 70 * tem.length) return null;
    const luto = c.men.some((m) => m.st === "ok" && this.porQuem(m)), terreiro = h.age > 420 || h.salas.every((e) => e.com || e.vez >= 3), falta = [...(luto ? (["oratorio"] as Base[]) : []), ...this.plano(t)].filter((b) => !tem.some((k) => k.base === b) && (DENTRO.has(b) || terreiro)); if (!falta.length) return null;
    const L = hypot(t.b.x - t.a.x, t.b.z - t.a.z);
    for (const base of falta) for (let i = 0; i < 14; i++) {
      const r = (n: number) => sorte(q + tem.length * 17 + (S.t | 0), i, n), u = 1.2 + (L - 2.4) * r(143), dentro = DENTRO.has(base), lado = t.dois && r(146) < 0.5 ? -1 : 1; if (tem.some((k) => Math.abs(k.u - u) < (DENTRO.has(k.base) === dentro ? 3 : 1.4)) || this.vaga(t, u).p < 0.95) continue;
      const p = dentro ? this.frente(t, u, base === "prateleira", lado) : this.ponto(t, u, -2.8 - 1.7 * r(144)); if (!p || S.art.guns.some((g) => hypot(g.x - p.x, g.z - p.z) < 2.8) || (dentro ? h.L.some((o) => o.k !== "toldo" && !o.com && hypot(o.x - p.x, o.z - p.z) < o.r * 0.6 + 0.5) : !S.homes.cabe(t, p.x, p.z, 0.8) || T.dig[T.idx(p.x, p.z)] < -0.3)) continue;
      return { id: this.ids++, t, u, ...p, f: t.face + (lado < 0 ? Math.PI : 0) + (r(145) - 0.5) * (dentro ? 0.25 : base === "manta" ? 0.8 : 5), side: c.side, base, p: 0, L: [], quando: S.t, acesa: 0 };
    }
    this.quebrou.set(t, S.t + 40); return null;
  }
  /** O recanto da turma deste homem: o mais perto do posto dele, puxado para onde os amigos já têm coisas. */
  private lar(s: Soldier): Canto | null {
    const g = this.de.get(s.id); if (g && g.name === s.name && g.k.t === s.c.trench && this.L.includes(g.k) && (g.k.L.length < CABEM || g.k.L.some((q) => this.seu(q, s)))) return g.k; const A = this.M.gente.todos[s.id].amigos; let b: Canto | null = null, bd = 24; // no que está cheio não cabe mais nada, mas ainda dá para se sentar
    for (const k of this.L) { if (k.t !== s.c.trench || k.p < 1 || k.side !== s.side || k.base === "oratorio") continue; const d = (k.L.length >= CABEM ? 7 : 0) + Math.abs(k.u - s.at) - 3 * new Set(k.L.filter((q) => A.includes(q.s)).map((q) => q.s)).size + k.L.length * 0.6; if (d < bd) { bd = d; b = k; } } return b;
  }
  /** Um lugar para a coisa: às vezes em cima, quase sempre no chão em volta. */
  private lugar(k: Canto, c: Coisa, s: Soldier): Omit<Trem, "k" | "de" | "s"> | null {
    const T = this.M.sim.ter, n = k.L.length * 7 + s.name, livre = TAMPO[k.base].filter((e) => !k.L.some((q) => q.h > 0 && hypot(q.a - e[0], q.b - e[1]) < 0.05)), g = (sorte(n, 150) - 0.5) * 2.4, no = T.at(k.x, k.z);
    if (livre.length && !SO_CHAO.has(c) && sorte(n, 151) < (k.base === "manta" || k.base === "oratorio" ? 0.8 : 0.45)) { const e = livre[(sorte(n, 152) * livre.length) | 0]; return { a: e[0], b: e[1], h: e[2], g: g * 0.5 }; }
    for (let i = 0; i < 18; i++) {
      const r = (m: number) => sorte(n + i * 101, k.id, m), m = tam(c), R = RAIO[k.base] + m + 0.03; let a: number, b: number;
      if (k.base === "prateleira") { a = (r(153) - 0.5) * 1.5; b = -0.68 + 0.2 * r(154); } else if (DENTRO.has(k.base)) { a = (r(153) < 0.5 ? -1 : 1) * (R + 0.5 * r(155)); b = -0.17 + 0.2 * r(154); } else { const w = r(153) * Math.PI * 2, d = R + 0.3 * r(154); a = Math.sin(w) * d; b = Math.cos(w) * d * (k.base === "manta" ? 0.78 : 1); }
      const p = lugarDe(k, a, b); if (k.L.some((q) => !q.h && hypot(q.a - a, q.b - b) < tam(q.k) + m + 0.02) || T.cov[T.idx(p.x, p.z)] > 0.3 || (k.base !== "prateleira" && Math.abs(T.at(p.x, p.z) - no) > 0.2)) continue; return { a, b, h: 0, g, cai: c === "garrafa" && r(156) < 0.4 };
    }
    return null;
  }

  // ---------- o que falta ----------
  /** O amigo morto por quem ele ainda não viu uma cruz. */
  private porQuem(s: Soldier): Quem | null { const p = this.M.gente.de(s); if (!this.M.on.gente || !p.perdas) return null; for (const f of [...p.diario].reverse()) if (f.k === "perdeu" && f.o && !this.temCruz(f.o) && !this.M.sim.men.some((m) => m.off?.faz === "poe" && m.off.trem?.k === "cruz" && !!m.off.trem.veio && mesmo(m.off.trem.veio, f.o!))) return f.o; return null; }
  private temCruz(o: Quem) { return this.L.some((k) => k.L.some((q) => q.k === "cruz" && q.veio && mesmo(q.veio, o))); }
  /** A próxima coisa que ele põe: a cruz por um amigo, o que traz consigo, a fita de quem ganhou nome, e só então uma sua. */
  private proxima(s: Soldier, k: Canto): { k: Canto; q: Trem } | null {
    const faz = (k: Canto, c: Coisa, veio?: Quem) => { const p = k.L.length < CABEM ? this.lugar(k, c, s) : null; return p && { k, q: { k: c, veio, de: { side: s.side, name: s.name }, s: s.id, ...p } }; }, cruz = this.porQuem(s); if (cruz) { const o = this.L.find((e) => e.t === k.t && e.base === "oratorio" && e.p >= 1 && e.side === s.side) ?? k; if (o.L.filter((q) => q.k === "cruz").length < 5) { const r = faz(o, "cruz", cruz); if (r) return r; } }
    const m = this.bolsa.get(chave(s))?.[0]; if (m) { for (const e of [k, ...this.L.filter((e) => e !== k && e.t === k.t && e.side === s.side && e.p >= 1 && e.base !== "oratorio")]) { const r = faz(e, m.k, m.veio); if (r) return r; } return null; } const meus = this.coisas(s).filter((e) => e.q.k !== "cruz"); if (this.M.gente.de(s).apelido && !meus.some((e) => e.q.k === "fita")) { const r = faz(k, "fita"); if (r) return r; }
    if (meus.length >= (sorte(s.name, 125) < 0.35 ? 2 : 1)) return null; const V = this.L.filter((e) => e.t === k.t).flatMap((e) => e.L), c = this.gosta(s).find((c) => { const [a, b] = IGUAIS[c] ?? [1, 2]; return !meus.some((e) => e.q.k === c) && k.L.filter((q) => q.k === c).length < a && V.filter((q) => q.k === c).length < b; }); return c ? faz(k, c) : null;
  }
  private morreu(q: Trem) { const m = this.M.sim.men[q.s]; return m.name !== q.de.name || m.st === "dead" || m.st === "gone"; }
  /** Alguma coisa de um amigo que morreu e que ninguém guardou: uma lembrança para cada um. */
  private morto(s: Soldier, k: Canto): { k: Canto; q: Trem } | null {
    const p = this.M.gente.de(s); if (!p.perdas || this.bolsa.has(chave(s)) || this.coisas(s).some((e) => e.q.veio && e.q.k !== "cruz")) return null;
    for (const e of this.L) if (e.t === k.t && e.side === s.side) for (const q of e.L) if (q.k !== "cruz" && !q.veio && this.morreu(q) && p.diario.some((f) => f.k === "perdeu" && !!f.o && mesmo(f.o, q.de))) return { k: e, q }; return null;
  }
  /** O que há para fazer ali a esta hora: a carta e o retrato são de cada um; a cuia, o baralho e o santo, de todos. */
  private uso(s: Soldier, k: Canto, r: number): { faz: Faz; q: Trem } | null {
    const S = this.M.sim, claro = S.light > 0.4 || k.acesa > 0, ja = S.men.filter((m) => m.off?.k === "canto" && m.off.canto === k), solto = (q: Trem) => !ja.some((m) => m.off!.trem === q), acha = (...L: Coisa[]) => k.L.find((q) => L.includes(q.k) && solto(q)), v = k.L.find((q) => q.k === "vela"); if (v && S.light < 0.4 && !k.acesa && solto(v)) return { faz: "acende", q: v };
    const Q: { faz: Faz; q: Trem }[] = [], bota = (faz: Faz, q?: Trem) => { if (q) Q.push({ faz, q }); }, b = k.L.find((q) => q.k === "baralho"); if (b && claro) { const n = ja.filter((m) => m.off!.faz === "joga").length; if (n && n < 4) return { faz: "joga", q: b }; bota("joga", b); }
    if (claro) { bota("le", k.L.find((q) => this.seu(q, s) && (q.k === "carta" || q.k === "retrato") && solto(q)) ?? acha("livro")); bota("talha", k.L.find((q) => q.k === "talha" && this.seu(q, s) && solto(q))); } bota("reza", k.L.find((q) => q.k === "cruz" || q.k === "santo") ?? acha("rosario")); bota("mate", acha("cuia", "caneca")); return Q.length ? Q[(r * 97 * Q.length) % Q.length | 0] : null;
  }

  // ---------- a cada segundo ----------
  tick() {
    if (!this.on) { if (this.L.length) { this.L = []; this.version++; } this.de.clear(); this.bolsa.clear(); this.quebrou.clear(); return; } const S = this.M.sim, t = S.t;
    for (const k of [...this.L]) this.cuida(k); this.mudam();
    for (const c of S.cos) { if (!this.calma(c) || sorte(c.id + this.M.sal, t | 0, 120) > 0.45) continue; if (c.men.filter((m) => m.off?.k === "canto").length < Math.max(1, Math.round(c.active * 0.17))) this.manda(c); }
  }
  /** Hora de cuidar das suas coisas: companhia firme na vala pronta, inimigo longe e nada por fazer. */
  private calma(c: Company) { const S = this.M.sim, t = c.trench; return !!t && !t.kind && !t.raze && !t.want && c.dug && c.active > 0 && c.id >= 0 && !c.band && !c.cav && !c.moving && c.cd > 170 && c.sup < 0.05 && (c.order.k === "hold" || c.order.k === "entrench") && c.watch !== "vigilia" && !c.works.length && S.t - c.orderT > 25; }
  private pode(s: Soldier) { return s.act === "idle" && s.rank === 0 && !s.gunner && !s.porter && !s.off && !s.away && !s.box && !s.fin && s.rest <= 0 && s.load >= 1 && s.sleep > 0.25 && s.food > 0.2 && this.volta[s.id] < this.M.sim.t && this.M.gente.livre(s) && !this.M.gente.com(s); }
  /** O recanto acompanha a sorte da vala; quem se muda leva o que é seu, e o que é dos mortos fica. */
  private cuida(k: Canto) {
    const S = this.M.sim, T = S.ter, t = S.t; if (!T.trenches.includes(k.t) || k.t.raze || (DENTRO.has(k.base) && this.vaga(k.t, k.u).p < 0.9) || S.wild.warmth(k.x, k.z) > 0.25) { for (const q of k.L) this.guarda(q); return this.perde(k, 0, 0, 0.05); }
    if (k.p < 1) { if (t - k.quando > 60) this.tira(k); return; } if (!DENTRO.has(k.base) && T.dig[T.idx(k.x, k.z)] < -0.3) { for (const q of k.L) this.guarda(q); k.L = []; return this.tira(k); } // cavaram ali
    if (k.acesa && (t > k.acesa || S.light > 0.5 || S.cos.some((c) => c.trench === k.t && c.cd < 100))) { k.acesa = 0; this.version++; }
    for (const q of k.L) if (q.k !== "cruz" && this.morreu(q)) q.orfa ??= t; const velha = k.L.find((q) => q.orfa !== undefined && t - q.orfa > (k.L.length >= CABEM ? 120 : 400) && (t - q.orfa > 900 || !this.querem(q, k))); if (velha) { k.L = k.L.filter((q) => q !== velha); this.version++; } // o que é dos mortos e ninguém guardou, a turma recolhe com o tempo
  }
  /** Ainda há na vala um amigo do morto que pode guardar esta coisa? Ele pode estar de vigia ou dormindo: a turma espera. */
  private querem(q: Trem, k: Canto) { return !q.veio && this.M.sim.men.some((m) => m.side === k.side && m.c.trench === k.t && m.st === "ok" && m.rank === 0 && !this.bolsa.has(chave(m)) && this.M.gente.de(m).diario.some((f) => f.k === "perdeu" && !!f.o && mesmo(f.o, q.de)) && !this.coisas(m).some((e) => e.q.veio && e.q.k !== "cruz")); }
  /** Quem se muda de vala leva o que é seu, passado um tempo. */
  private mudam() {
    const S = this.M.sim, F = new Map<number, Canto[]>(), donos = new Set<number>(); for (const k of this.L) for (const q of k.L) { const m = S.men[q.s]; if (q.k === "cruz" || !this.seu(q, m)) continue; donos.add(m.id); if (m.st !== "ok" || m.c.trench === k.t) continue; const l = F.get(m.id); if (!l) F.set(m.id, [k]); else if (!l.includes(k)) l.push(k); }
    for (const id of donos) { const K = F.get(id), m = S.men[id]; if (!K) { this.longe[id] = 0; continue; } if ((this.longe[id] += 1) < 40) continue; this.longe[id] = 0; for (const k of K) { const L = k.L.filter((q) => this.seu(q, m) && q.k !== "cruz"); for (const q of L) this.guarda(q); k.L = k.L.filter((q) => !L.includes(q)); } this.version++; }
    if ((S.t | 0) % 60 === 0 && this.bolsa.size) { const V = new Set(S.men.filter((m) => m.st !== "dead" && m.st !== "gone").map(chave)); for (const c of this.bolsa.keys()) if (!V.has(c)) this.bolsa.delete(c); }
  }
  private guarda(q: Trem) { if (this.morreu(q) || q.k === "cruz") return; const c = chave(q.de), L = this.bolsa.get(c); if (L) L.push({ k: q.k, veio: q.veio }); else this.bolsa.set(c, [{ k: q.k, veio: q.veio }]); }
  private tira(k: Canto) { this.L = this.L.filter((q) => q !== k); this.version++; }
  /** Escolhe um homem da companhia e o que ele vai fazer. */
  private manda(c: Company) {
    const S = this.M.sim, t = S.t, h = S.homes.all.get(c.trench!); if (!h || h.age < 20) return; for (const k of this.L) if (k.t === c.trench && k.side !== c.side) { k.side = c.side; k.L = []; this.version++; } // tomada a vala, o que era do inimigo se vai
    const livres = c.men.filter((s) => this.pode(s)); if (!livres.length) return; const n = this.novo(c); if (n) { const s = livres.reduce((a, b) => (hypot(b.x - n.x, b.z - n.z) < hypot(a.x - n.x, a.z - n.z) ? b : a)); this.L.push(n); if (this.vai(s, "monta", n)) return; this.tira(n); this.quebrou.set(c.trench!, t + 6); } // não deu: tenta outro lugar daqui a pouco, e a turma segue com o resto
    const Q: { s: Soldier; faz: Faz; k: Canto; q: Trem; v: number }[] = [];
    for (const s of livres) {
      const k = this.lar(s); if (!k) continue; const r = sorte(s.name, t | 0, 127); let e: { k: Canto; q: Trem } | null, faz: Faz, v: number;
      if ((e = this.morto(s, k))) { Q.push({ s, faz: "lembra", ...e, v: 3 + r * 0.6 }); } if ((e = this.proxima(s, k))) { faz = "poe"; v = e.q.veio ? 2.5 : 1.1; } else { const u = this.uso(s, k, r); if (!u) continue; e = { k, q: u.q }; faz = u.faz; v = faz === "acende" ? 1.4 : faz === "joga" ? 1 : 0.75; }
      Q.push({ s, faz, ...e, v: v + r * 0.6 });
    }
    Q.sort((a, b) => b.v - a.v); for (const b of Q.slice(0, 3)) if (this.vai(b.s, b.faz, b.k, b.q)) return; // sem lugar para um, vai o seguinte
  }
  private vai(s: Soldier, faz: Faz, k: Canto, q?: Trem): boolean {
    const S = this.M.sim, T = S.ter, dentro = DENTRO.has(k.base), P: [number, number, number][] = [], r = sorte(s.name, S.t | 0, 128); // lugares possíveis: lado, frente e rumo
    if (SENTADO.has(faz)) { if (dentro) { const e = k.base === "prateleira" ? 0.35 : 0; for (const a of [0.3, -0.3, 0.95, -0.95]) P.push([a, -1.3 - e, Math.atan2(-a * 0.7, 1.3)]); } else for (let i = 0; i < 8; i++) { const w = ((i + r) / 8) * Math.PI * 2, d = RAIO[k.base] * (k.base === "manta" ? 0.85 : 1) + 0.8; P.push([Math.sin(w) * d, Math.cos(w) * d, w + Math.PI]); } }
    else if (dentro) P.push([q?.a ?? 0, (q?.b ?? (k.base === "prateleira" ? -0.07 : 0)) - BRACO, 0], ...(faz === "reza" ? [0.65, -0.65] : [0.3, -0.3, 0.42, -0.42]).map((e): [number, number, number] => { const d = faz === "reza" ? 0.7 : Math.sqrt(BRACO * BRACO - e * e), b = q?.b ?? (k.base === "prateleira" ? -0.07 : 0); return [(q?.a ?? 0) + e, b - d, Math.atan2(-e, d)]; })); else { const c = Math.cos(k.f), n = Math.sin(k.f), dx = s.x - k.x, dz = s.z - k.z, w = q && !(hypot(q.a, q.b) < 0.2) ? Math.atan2(q.a, q.b) : Math.atan2(dx * c - dz * n, dx * n + dz * c); for (const e of faz === "reza" ? [0, 0.9, -0.9, 1.8, -1.8] : [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, Math.PI]) { const a = (q?.a ?? 0) + Math.sin(w + e) * BRACO, b = (q?.b ?? 0) + Math.cos(w + e) * BRACO; if (Math.abs(e) > 0.5 && faz !== "reza" && ((k.base !== "manta" && hypot(a, b) < RAIO[k.base] + 0.2) || k.L.some((o) => o !== q && hypot(o.a - a, o.b - b) < tam(o.k) + 0.2))) continue; /* nem em cima do barril, nem das coisas dos outros */ P.push([a, b, w + e + Math.PI]); } }
    let o: { x: number; z: number; f: number } | null = null, bd = 1e9; for (const [a, b, f] of P) { const p = lugarDe(k, a, b); if (T.cov[T.idx(p.x, p.z)] > 0.3 || Math.abs(T.at(p.x, p.z) - T.at(k.x, k.z)) > 0.6 || (SENTADO.has(faz) && k.L.some((e) => !e.h && hypot(e.a - a, e.b - b) < tam(e.k) + 0.22))) continue; let cheio = S.men.some((m) => m !== s && m.off?.k === "canto" && hypot(m.off.x - p.x, m.off.z - p.z) < 0.6) || (dentro && s.c.men.some((m) => { if (m === s || m.st !== "ok" || m.station < 0 || m.back) return false; const e = this.ponto(k.t, m.at, 0); return hypot(e.x - p.x, e.z - p.z) < 0.42; })); S.near(p.x, p.z, 2, (m) => { if (m !== s && m.st === "ok" && hypot((m.off ? m.off.x : m.x) - p.x, (m.off ? m.off.z : m.z) - p.z) < 0.55) cheio = true; }); const d = hypot(p.x - s.x, p.z - s.z); if (!cheio && d < bd) { bd = d; o = { ...p, f: k.f + f }; } }
    if (!o) { this.volta[s.id] = S.t + 12; return false; } if (faz === "poe" && q?.k !== "cruz") this.de.set(s.id, { k, name: s.name });
    s.rest = 0; s.cvx = NaN; s.target = null; s.off = { k: "canto", st: "go", x: o.x, z: o.z, bed: -2, t: 0, f: o.f, h: 0, end: DURA[faz] * (faz === "poe" || faz === "monta" ? 1 : 0.8 + 0.5 * r), faz, canto: k, trem: q }; return true;
  }

  // ---------- quem está ali ----------
  passo(s: Soldier, dt: number): boolean {
    const o = s.off!, k = o.canto!, faz = o.faz!, c = s.c, S = this.M.sim, q = o.trem, C = S.camp[s.side], G = this.M.gente, sai = () => { this.volta[s.id] = S.t + (this.bolsa.has(chave(s)) ? 6 : 35 + 60 * sorte(s.name, S.t | 0, 129)); C.back(s); return false; };
    if (!this.on || !this.L.includes(k) || c.cd < 130 || c.sup > 0.08 || c.moving || c.watch === "vigilia" || s.gun) return sai();
    s.v = 0; s.pose = 1; s.low = S.ter.dig[S.ter.idx(s.x, s.z)] < -0.4; s.face = o.f!; s.act = SENTADO.has(faz) ? "sit" : "build";
    if (faz === "monta") { const was = k.p; k.quando = S.t; k.p = Math.min(1, k.p + (dt * (antesDe(s.side, s.name) === "carpinteiro" ? 1.6 : 1)) / OBRA[k.base]); if ((was * 8 | 0) !== (k.p * 8 | 0)) this.version++; if (k.p < 1) return o.t < o.end! || sai(); this.M.conta.cantos++; G.anota(s, "canto"); return sai(); }
    if (faz === "poe" && q && o.t >= POUSA && !o.aluno) { o.aluno = true; const toma = k.L.some((e) => !!e.h === !!q.h && hypot(e.a - q.a, e.b - q.b) < (q.h ? 0.05 : tam(e.k) + tam(q.k))) ? this.lugar(k, q.k, s) : q; /* outro pôs ali antes */ if (toma && k.L.length < CABEM && !(q.k === "cruz" && q.veio && this.temCruz(q.veio))) { Object.assign(q, toma); k.L.push(q); const b = this.bolsa.get(chave(s)); if (b?.[0]?.k === q.k) { b.shift(); if (!b.length) this.bolsa.delete(chave(s)); } this.version++; this.M.conta.coisas++; } }
    if (faz === "acende" && o.t >= POUSA && !k.acesa) { k.acesa = S.t + 240; this.version++; }
    if (faz === "lembra" && q && o.t >= POUSA && !o.aluno) { if (!k.L.includes(q)) return sai(); /* outro amigo já guardou */ o.aluno = true; { k.L = k.L.filter((e) => e !== q); this.bolsa.set(chave(s), [{ k: q.k, veio: q.de }]); this.version++; this.M.conta.lembrancas++; G.anota(s, "lembrou", q.de, 1, q.k); } }
    if (o.t > 2 && (SENTADO.has(faz) || faz === "reza")) s.mor = Math.min(Math.max(s.mor, 85), s.mor + dt * 0.12);
    if (o.t < o.end! && (faz !== "joga" || o.t < 16 || this.parceiros(s) > 0)) return true; if (SENTADO.has(faz) || faz === "reza") this.M.conta.momentos++; return sai();
  }
  /** Quantos jogam com ele. */
  parceiros(s: Soldier) { const k = s.off?.canto; return s.c.men.filter((m) => m !== s && m.off?.faz === "joga" && m.off.canto === k).length; }
  /** O que ele tem nas mãos agora: a coisa que vai pôr, a que pegou ou a que usa. */
  segura(s: Soldier): Coisa | null {
    const o = s.off; if (!o || o.k !== "canto" || o.st !== "on" || s.st !== "ok" || !o.trem) return null;
    switch (o.faz) { case "poe": return o.aluno ? null : o.trem.k; case "lembra": return o.aluno ? o.trem.k : null; case "le": case "talha": case "mate": case "joga": return o.trem.k; case "reza": return o.trem.k === "rosario" ? "rosario" : null; default: return null; }
  }

  // ---------- fim ----------
  /** Estouro: o que está ao alcance vai pelos ares. */
  estouro(x: number, z: number, R: number) { for (const k of [...this.L]) { const dx = k.x - x, dz = k.z - z, d = hypot(dx, dz); if (d < R + 0.5) this.perde(k, dx / (d || 1), dz / (d || 1), 1 - d / (R * 2 + 1)); } }
  private perde(k: Canto, dx: number, dz: number, f: number) {
    const S = this.M.sim; if (k.p > 0) S.events.push({ k: "canto", canto: k, dx, dz, f }); this.quebrou.set(k.t, S.t + 120);
    if (k.p >= 1 && f > 0.05) { this.M.conta.cantosPerdidos++; for (const id of new Set(k.L.map((q) => q.s))) { const m = S.men[id]; if (m.st !== "ok" || !k.L.some((q) => this.seu(q, m))) continue; m.mor -= 2; this.volta[id] = S.t + 60; this.M.gente.anota(m, "semcanto"); } } this.tira(k);
  }
  /** Em palavras, para a ficha: "Junto do cesto da turma: uma vela e o cachimbo que era de Fulano". */
  descreve(s: Soldier, nome: (q: Quem) => string): string {
    const diz = ({ q }: { q: Trem }) => (q.k === "cruz" && q.veio ? `uma cruz por ${nome(q.veio)}` : q.veio ? `${aCoisa(q.k)} que era de ${nome(q.veio)}` : umaCoisa(q.k)), C = this.coisas(s), K = [...new Set(C.map((e) => e.k))]; return K.map((k) => { const P = C.filter((e) => e.k === k).map(diz); return `${ONDE[k.base]}: ${P.length > 1 ? `${P.slice(0, -1).join(", ")} e ${P[P.length - 1]}` : P[0]}`; }).join(". ");
  }
}
