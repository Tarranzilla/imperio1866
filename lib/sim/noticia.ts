// Notícia: cada homem sabe só o que viu ou ouviu. A companhia age pelo que sabe o capitão, e o comandante pelo que lhe mandam dizer.
// Uma notícia existe uma vez só; cada cabeça aponta para ela e guarda quando soube e por quantas bocas passou.
import { sorte } from "./gente.ts";
import type { Mente } from "./mente.ts";
import { D, W } from "./terrain.ts";
import type { Company, Side, Soldier } from "./types.ts";

/** Segundos: quanto uma notícia serve para atirar; quanto tempo sem ver faz o assunto voltar a ser novidade; quanto o comandante confia nela (tropa que anda e tropa parada). */
export const VIDA = 20, NOVIDADE = 45, CONFIA = 60, PARADA = 240;
/** Alcance da voz, em metros, no silêncio. O tiroteio abafa. */
export const VOZ = { fala: 9, grito: 22, capitao: 40 } as const;
const CAVALO = 6, PASSO = 3.2, RW = 32, RH = 24; // m/s do estafeta a cavalo e do mensageiro a pé; quadro do barulho

export interface Nova { id: number; /** Nome de quem viu: a vaga dele pode já ser de outro homem. */ nome: number; k: "inimigo" | "boato"; lado: Side; /** Companhia inimiga de que fala; em boato, a que deu o alarme. */ de: number; x: number; z: number; n: number; t: number; por: number; visto: number; parada: boolean; morta: boolean }
/** Alguém gritou uma notícia: para o balão e a voz. */
export interface Aviso { s: Soldier; f: Nova; t: number; alto: boolean }
/** O que o mapa mostra de um inimigo que ninguém vê agora. */
export interface Marca { c: Company; x: number; z: number; n: number; idade: number; por: Soldier; nome: number; bocas: number }

export class Noticia {
  /** Uma vaga na cabeça para cada companhia inimiga e três para boatos: ninguém esquece quem está à sua frente. */ private n = 0; private vaga: Int32Array; private acabou = new Map<number, number>();
  avisos: Aviso[] = []; /** Hora em que o homem adormecido vai despertar, chamado por um grito. */ acorda: Float32Array; vigias = new Set<number>();
  private M: Mente; private sabe: (Nova | null)[]; private quando: Float32Array; private bocas: Uint8Array; private dito: Uint8Array; private vez: Float32Array;
  private olhos: Float32Array; private olhosDe: Int32Array; private ruido = new Float32Array(RW * RH); private viva = new Map<number, Nova>(); private nome: Int32Array;
  private correio: { t: number; c: Company | null; lado: Side; f: Nova }[] = []; private geral: [Map<number, Nova>, Map<number, Nova>] = [new Map(), new Map()]; private enviou = new Map<number, number>();
  constructor(M: Mente) {
    this.M = M; const n = M.sim.men.length, q = [0, 0]; this.vaga = Int32Array.from(M.sim.cos, (c) => q[c.side]++); const ASSUNTOS = (this.n = Math.max(...q) + 3); this.sabe = new Array(n * ASSUNTOS).fill(null); this.quando = new Float32Array(n * ASSUNTOS); this.bocas = new Uint8Array(n * ASSUNTOS); this.dito = new Uint8Array(n * ASSUNTOS); this.vez = new Float32Array(n).fill(-99); this.acorda = new Float32Array(n).fill(1e9);
    this.olhos = new Float32Array(n * 4).fill(-99); this.olhosDe = new Int32Array(n * 4).fill(-1); this.nome = Int32Array.from(M.sim.men, (m) => m.name);
    for (const c of M.sim.cos) { const f = this.cria("inimigo", (1 - c.side) as Side, c.id, c.cx, c.cz, c.active, c.men[0].id, true); this.geral[1 - c.side].set(c.id, f); } // os dois exércitos acamparam um diante do outro: o comando sabe onde estava cada um
  }
  private cria(k: Nova["k"], lado: Side, de: number, x: number, z: number, n: number, por: number, parada: boolean): Nova { const t = this.M.sim.t, f: Nova = { id: this.serie++, nome: this.M.sim.men[por].name, k, lado, de, x, z, n, t, por, visto: t, parada, morta: false }; return f; }
  private serie = 0;
  private casa(x: number, z: number) { return Math.min(RH - 1, Math.max(0, (z / 16) | 0)) * RW + Math.min(RW - 1, Math.max(0, (x / 16) | 0)); }
  barulho(x: number, z: number) { return this.ruido[this.casa(x, z)]; }
  estampido(x: number, z: number, v = 1) { const g = this.casa(x, z); this.ruido[g] = Math.min(12, this.ruido[g] + v); }

  // ---------- saber ----------
  private nova(k: number) { return this.sabe[k]; }
  /** Viu aquele homem com os próprios olhos há menos de `max` segundos. */
  viu(m: Soldier, e: Soldier, max: number) { const t = this.M.sim.t; for (let k = m.id * 4; k < m.id * 4 + 4; k++) if (this.olhosDe[k] === e.id && t - this.olhos[k] < max) return true; return false; }
  /** Acredita que há gente daquela companhia por ali. */
  cre(m: Soldier, e: Soldier) { if (e.c.id < 0) return false; const f = this.nova(m.id * this.n + this.vaga[e.c.id]); return !!f && this.M.sim.t - f.visto < VIDA && Math.hypot(f.x - e.x, f.z - e.z) < 60; }
  /** Os inimigos com que a companhia conta: o que sabe o capitão ou, sem ele, o que sabem quatro homens. */
  conhece(c: Company): Soldier[] {
    const S = this.M.sim, K = S.known[c.side], k = c.cap?.st === "ok" && c.cap.off?.k !== "dormir" ? c.cap : null, de = new Map<number, Nova>(), V = c.men.filter((m) => m.st === "ok" && this.vigias.has(m.id)); // capitão que dorme não sabe de nada: valem os vigias e o que sabem quatro homens
    if (k) { for (let j = k.id * this.n, z = j + this.n; j < z; j++) { const f = this.nova(j); if (f && f.k === "inimigo" && S.t - f.visto < VIDA) de.set(f.de, f); } return K.filter((e) => { const f = de.get(e.c.id); return (f && Math.hypot(f.x - e.x, f.z - e.z) < 60) || this.viu(k, e, 6) || V.some((v) => this.viu(v, e, 6)); }); }
    const n = new Map<number, number>(); for (const m of c.men) if (m.st === "ok") for (let j = m.id * this.n, z = j + this.n; j < z; j++) { const f = this.nova(j); if (f && f.k === "inimigo" && S.t - f.visto < VIDA) { n.set(f.de, (n.get(f.de) ?? 0) + 1); const g = de.get(f.de); if (!g || g.t < f.t) de.set(f.de, f); } }
    return K.filter((e) => { const f = de.get(e.c.id); return (!!f && (n.get(e.c.id) ?? 0) >= Math.min(4, c.active) && Math.hypot(f.x - e.x, f.z - e.z) < 60) || V.some((v) => this.viu(v, e, 6)); });
  }
  /** O que o comandante sabe: a última notícia de cada companhia inimiga, enquanto ela merece fé. */
  doComando(lado: Side): Nova[] { const t = this.M.sim.t, L: Nova[] = []; for (const f of this.geral[lado].values()) if (t - (this.acabou.get(f.de) ?? 1e9) < 35 && t - f.visto < (f.parada ? PARADA : CONFIA)) L.push(f); return L; }
  sei(lado: Side, c: Company) { const f = this.geral[lado].get(c.id); const t = this.M.sim.t; return !!f && t - (this.acabou.get(f.de) ?? 1e9) < 35 && t - f.visto < (f.parada ? PARADA : CONFIA); }
  /** Para o mapa: onde estava, segundo a última notícia, cada companhia que ninguém vê agora. */
  marcas(lado: Side): Marca[] { const S = this.M.sim, L: Marca[] = []; for (const c of S.cos) { if (c.side === lado || !c.active) continue; const f = this.viva.get(c.id * 2 + lado); if (!f || S.t - f.visto < 6 || S.t - f.visto > 420 || S.seen(c, lado, 6)) continue; L.push({ c, x: f.x, z: f.z, n: f.n, idade: S.t - f.visto, por: S.men[f.por], nome: f.nome, bocas: 0 }); } return L; }

  private onde(m: Soldier, f: Nova) { return m.id * this.n + (f.k === "boato" ? this.n - 3 + (f.id % 3) : this.vaga[f.de]); }
  /** Vale acordar alguém por isto? Só pelo que ele não sabia, pelo que andou ou pelo que está perto demais. */
  private importa(o: Soldier, f: Nova) { const g = this.nova(this.onde(o, f)); return !f.parada || !g || g.de !== f.de || g.k !== f.k || Math.hypot(g.x - f.x, g.z - f.z) > 30 || Math.hypot(o.x - f.x, o.z - f.z) < 60; }
  /** Guarda a notícia. Falso quando ela não acrescenta nada. */
  aprende(m: Soldier, f: Nova, bocas: number): boolean {
    const cap = m === m.c.cap; if (bocas && !cap && Math.hypot(f.x - m.x, f.z - m.z) > 260) return false; const t = this.M.sim.t; const j = this.onde(m, f), g = this.nova(j); if (g === f) return false; let repete = false; if (g && g.de === f.de) { if (g.t >= f.t) return false; repete = t - g.visto < NOVIDADE && Math.hypot(g.x - f.x, g.z - f.z) < 40; }
    this.sabe[j] = f; this.quando[j] = t; this.bocas[j] = Math.min(255, bocas); const fal = this.M.gente.todos[m.id].jeito.falador;
    this.dito[j] = f.k === "boato" ? (sorte(m.name, f.id, 9) > 0.25 + 0.5 * fal ? 2 : 1) : repete ? (bocas || sorte(m.name, f.id, 4) > 0.08 ? 2 : 1) : bocas && !cap && sorte(m.name, f.id, 9) > 0.1 + 0.4 * fal ? 2 : 0; // do que já se sabia, poucos repetem; do que se ouviu, só o falador passa adiante
    if (cap && f.k === "inimigo") this.despacha(m, f); return true;
  }
  /** Viu com os próprios olhos: guarda o homem e, se o assunto é novo ou andou, faz a notícia. */
  avista(m: Soldier, e: Soldier) {
    const S = this.M.sim, t = S.t; let j = m.id * 4, v = 1e9; for (let k = m.id * 4; k < m.id * 4 + 4; k++) { if (this.olhosDe[k] === e.id) { j = k; break; } if (this.olhos[k] < v) { v = this.olhos[k]; j = k; } } this.olhosDe[j] = e.id; this.olhos[j] = t; if (e.medic || e.c.id < 0) return;
    const c = e.c, key = c.id * 2 + m.side; let f = this.viva.get(key); if (!f || t - f.t > 12 || Math.hypot(f.x - c.cx, f.z - c.cz) > 25) { f = this.cria("inimigo", m.side, c.id, c.cx, c.cz, c.active, m.id, !c.moving && (!!c.trench || c.order.k === "hold" || c.order.k === "entrench")); this.viva.set(key, f); } f.visto = t; this.aprende(m, f, 0);
  }
  /** O capitão avisa os outros do batalhão e o comando, no passo de quem leva o recado. */
  private despacha(cap: Soldier, f: Nova) {
    const S = this.M.sim, c = cap.c, key = c.id * 1000 + f.de; if (c.id < 0 || S.t - (this.enviou.get(key) ?? -99) < 30) return; this.enviou.set(key, S.t); this.M.conta.recados++;
    for (const q of c.b.co) if (q !== c && q.active && q.cap) this.correio.push({ t: S.t + 4 + Math.hypot(q.cx - c.cx, q.cz - c.cz) / PASSO, c: q, lado: c.side, f });
    this.correio.push({ t: S.t + 4 + Math.hypot(270 - c.cx, (c.side ? 24 : D - 24) - c.cz) / CAVALO, c: null, lado: c.side, f });
  }
  private aoComando(lado: Side, f: Nova) { const g = this.geral[lado], v = g.get(f.de); if (!v || v.t < f.t) g.set(f.de, f); }
  /** Ferido que chega ao hospital conta o que viu, e o comando fica sabendo. */
  relata(s: Soldier) { for (let k = s.id * this.n, z = k + this.n; k < z; k++) { const f = this.nova(k); if (f && f.k === "inimigo" && this.M.sim.t - f.visto < 200) this.aoComando(s.side, f); } }

  // ---------- falar ----------
  tick(passo: number) {
    const S = this.M.sim, t = S.t; if (passo % 10 === 0) { for (let i = 0; i < this.ruido.length; i++) this.ruido[i] *= 0.85; while (this.avisos.length && t - this.avisos[0].t > 3) this.avisos.shift(); }
    if (passo % 5 === 0 && this.correio.length) { const L = this.correio; this.correio = []; for (const q of L) if (q.t > t) this.correio.push(q); else if (!q.c) this.aoComando(q.lado, q.f); else if (q.c.cap?.st === "ok") this.aprende(q.c.cap, q.f, 1); }
    if (passo % 40 === 11) this.escala();
  }
  /** Cada homem, a cada meio segundo. */
  pensa(m: Soldier, passo: number) {
    const i = m.id; if (this.nome[i] !== m.name) { this.nome[i] = m.name; this.sabe.fill(null, i * this.n, (i + 1) * this.n); this.olhosDe.fill(-1, i * 4, i * 4 + 4); this.acorda[i] = 1e9; } // homem novo na mesma vaga: cabeça vazia
    if (m.st !== "ok" || m.gunner || m.cook || m.off?.k === "dormir") return; const t = this.M.sim.t; if (t - this.vez[i] < 2.2) return;
    let j = -1, bs = 0; for (let k = i * this.n, z = k + this.n; k < z; k++) { const f = this.nova(k); if (!f || this.dito[k] >= 2 || f.morta || t - f.visto > VIDA || (this.dito[k] === 1 && t - this.quando[k] < 6 && f.k === "inimigo")) continue; const v = (3 - this.dito[k]) / (1 + (t - this.quando[k]) * 0.2); if (v > bs) { bs = v; j = k; } } if (j >= 0) this.fala(m, j, passo);
  }
  private fala(m: Soldier, j: number, passo: number) {
    const S = this.M.sim, t = S.t, f = this.sabe[j]!, cap = m === m.c.cap, urge = Math.hypot(f.x - m.x, f.z - m.z) < 120; if (!cap && !urge && sorte(m.id, passo, 1) > 0.3 + 0.7 * this.M.gente.todos[m.id].jeito.falador) return;
    const R = (cap ? VOZ.capitao : urge && !m.medic ? VOZ.grito : VOZ.fala) / (1 + this.barulho(m.x, m.z) * 0.25); this.vez[m.id] = t; let novos = 0, frescos = 0, sabiam = 0, todos = 0;
    S.near(m.x, m.z, R, (o, d) => {
      if (o === m || o.side !== m.side || o.st !== "ok" || o.gunner || o.cook) return; if (o.off?.k === "dormir") { if (o.off.st === "on" && (cap || urge) && d < R * 0.75 && this.importa(o, f)) this.chama(o, 2.6); return; } // o grito acorda quem dorme perto, um de cada vez
      todos++; if (sorte(o.id, passo, 2) < (d / R) ** 2 * 0.8 + o.sup * 0.3) return; const g = this.nova(this.onde(o, f)), fresco = !g || t - g.visto >= NOVIDADE; if (this.aprende(o, f, this.bocas[j] + 1)) { novos++; if (fresco) frescos++; if (f.k === "boato") this.M.boato.ouve(o, f, this.bocas[j] + 1); } else { sabiam++; this.cala(o, f); }
    });
    if (novos) { this.M.conta.avisos++; this.M.conta.ouvidas += novos; if (this.avisos.length < 60 && !m.medic) this.avisos.push({ s: m, f, t, alto: cap || urge }); if (!this.bocas[j] && frescos > 3 && f.k === "inimigo" && urge) this.M.gente.anota(m, "avisou"); } this.dito[j] = sabiam > todos * 0.7 ? 2 : this.dito[j] + 1; // quando quase todos já sabem, cala-se
  }
  /** Chama quem dorme: cada um desperta no seu tempo, em até `max` segundos. */
  chama(o: Soldier, max: number) { const t = this.M.sim.t, q = t + 0.4 + (max - 0.4) * sorte(o.name, t | 0, 3); if (this.acorda[o.id] < 1e8 && this.acorda[o.id] <= q) return; if (this.acorda[o.id] > 1e8) this.M.conta.despertos++; this.acorda[o.id] = q; }
  /** Já ouviu outro dizer o mesmo: não precisa gritar também. */
  private cala(o: Soldier, f: Nova) { const k = this.onde(o, f), g = this.nova(k); if (g && g.k === f.k && g.de === f.de) this.dito[k] = 2; }
  /** Alarme sem dono certo: um vulto na noite, ou o exagero de quem foge. */
  boato(m: Soldier, x: number, z: number, n: number): Nova { const f = this.cria("boato", m.side, m.c.id, Math.min(W - 4, Math.max(4, x)), Math.min(D - 4, Math.max(4, z)), n, m.id, false); this.aprende(m, f, 0); this.dito[this.onde(m, f)] = 0; return f; }

  // ---------- sentinela ----------
  /** Com a tropa de folga ou dormindo, dois homens por companhia vigiam: os mais atentos entre os acordados. */
  private escala() {
    const S = this.M.sim, G = this.M.gente; for (const c of S.cos) if (c.active) this.acabou.delete(c.id); else if (!this.acabou.has(c.id)) this.acabou.set(c.id, S.t); this.vigias.clear(); for (const c of S.cos) { if (!c.active || c.moving || c.band || c.cd < 60 || c.order.k === "charge") continue; const L = c.men.filter((s) => s.st === "ok" && !s.off && !s.gun && !s.box && !s.help && !s.away && s.rank === 0 && s.sleep > 0.12); if (!L.length) continue;
      const v = (s: Soldier) => { const j = G.todos[s.id].jeito; return j.curioso * 0.6 + j.paciente * 0.6 + s.sleep * 0.8 + (this.antes.has(s.id) ? 0.5 : 0); }; L.sort((a, b) => v(b) - v(a)); for (const s of L.slice(0, c.active > 12 ? 2 : 1)) { this.vigias.add(s.id); if (s.rest > 0) { s.rest = 0; if (s.act === "rest") s.act = "idle"; } } } this.antes = new Set(this.vigias);
  }
  private antes = new Set<number>();
  /** Quanto mais longe, e com menos sinal, o vigia percebe. */
  atento(s: Soldier) { return this.vigias.has(s.id) ? 1.35 : 1; }
}
