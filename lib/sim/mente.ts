// A mente dos soldados: junta as partes (gente, notícia, planos, boato), cada uma com a sua chave, e o que uma sente da outra.
// Os sorteios daqui são próprios (`sorte`): com uma parte desligada, a batalha sai como se ela não existisse.
import { hypot } from "./rng.ts";
import { Gente, sorte } from "./gente.ts";
import { Boato } from "./boato.ts";
import { Cantos } from "./canto.ts";
import { Licao } from "./licao.ts";
import { Noticia } from "./noticia.ts";
import { Oficios } from "./oficios.ts";
import { Planos } from "./planos.ts";
import { Vida } from "./vida.ts";
import type { Sim } from "./sim.ts";
import type { Soldier } from "./types.ts";

export type Parte = "gente" | "amigos" | "noticia" | "planos" | "boato" | "retirada" | "vida" | "licao" | "oficios" | "canto";
/** Como o jogo sai de fábrica. O jogador pode desligar cada uma nas opções, menos `gente`, que não muda a batalha. */
export const PARTES: Record<Parte, boolean> = { gente: true, amigos: true, noticia: true, planos: true, boato: true, retirada: true, vida: true, licao: true, oficios: true, canto: true };

export class Mente {
  sim: Sim; /** Muda de partida para partida: sem ele, sorteios por companhia cairiam sempre na mesma hora. */ sal: number; on: Record<Parte, boolean> = { ...PARTES }; gente: Gente; noticia: Noticia; planos: Planos; boato: Boato; vida: Vida; licao: Licao; oficios: Oficios; canto: Cantos;
  /** O que as mentes fizeram na partida, para o relatório e para os testes. */
  conta = { conversas: 0, espias: 0, luto: 0, raiva: 0, cartuchos: 0, socorros: 0, cobertos: 0, avisos: 0, ouvidas: 0, recados: 0, despertos: 0, propostos: 0, recadosPlano: 0, recadosPerdidos: 0, cargasJuntas: 0, cruzados: 0, firmes: 0, pedidos: 0, reservas: 0, coberturas: 0, vultos: 0, exageros: 0, assustados: 0, cortados: 0, veteranos: 0, apelidos: 0, licoes: 0, porcoes: 0, musicas: 0, cantos: 0, coisas: 0, momentos: 0, lembrancas: 0, cantosPerdidos: 0 };
  /** Até quando dura a raiva de quem perdeu um amigo. */
  raiva: Float32Array; private sentiu: Float32Array; private passo = 0; private media: [number, number] = [0.9, 0.9];
  /** Coragem média de cada exército: bravo é quem passa dela. E o que o luto e a raiva tiraram ou deram ao lado inteiro, para devolver: muda quem sente, não quanto se sente. */
  private meio: [number, number]; private caixa: [number, number] = [0, 0];
  constructor(sim: Sim) { this.sim = sim; this.sal = sim.men.reduce((a, m) => (a * 31 + m.name) % 1000003, 7); this.meio = [0, 1].map((d) => { const L = sim.men.filter((m) => m.side === d && !m.medic); return L.reduce((a, m) => a + m.brave, 0) / Math.max(1, L.length); }) as [number, number]; this.gente = new Gente(this); this.vida = new Vida(this); this.licao = new Licao(this); this.oficios = new Oficios(this); this.canto = new Cantos(this); this.noticia = new Noticia(this); this.planos = new Planos(this); this.boato = new Boato(this); this.raiva = new Float32Array(sim.men.length).fill(-99); this.sentiu = new Float32Array(sim.men.length).fill(-99); }
  /** Um décimo dos homens por passo: cada um pensa a cada meio segundo. */
  tick() {
    const S = this.sim, L = S.men, on = this.on, G = this.gente; this.passo++;
    for (let i = this.passo % 10; i < L.length; i += 10) {
      const m = L[i]; if (on.gente || on.amigos || on.vida) G.confere(m); if (on.noticia) this.noticia.pensa(m, this.passo); if (m.st !== "ok" || m.medic) continue;
      if (on.amigos) this.sente(m); if (on.vida) this.vida.vive(m);
    }
    if ((on.gente || on.amigos) && this.passo % 20 === 7) G.papos(); if (this.passo % 20 === 17) this.licao.tick(); if (this.passo % 20 === 3) this.oficios.tick(); if (this.passo % 20 === 11) this.canto.tick(); if (on.noticia) this.noticia.tick(this.passo); if (on.planos && this.passo % 5 === 3) this.planos.tick(); if (on.boato && on.noticia && this.passo % 20 === 13) this.boato.tick();
  }

  // ---------- amigos ----------
  /** Paciência de 0 a 1; no meio, o jogo de antes. */
  paciencia(s: Soldier) { return this.on.amigos ? this.gente.todos[s.id].jeito.paciente : 0.5; }
  /** Quanto o corajoso corre mais que os outros na carga. */
  impeto(s: Soldier) { return this.on.amigos ? 1 + 0.16 * (s.brave - this.meio[s.side]) + (this.raiva[s.id] > this.sim.t ? 0.05 : 0) : 1; }
  /** Caiu alguém: os amigos dele que estão perto sentem mais que os outros. Os mais bravos têm raiva; os outros, luto. Um golpe desses por vez. */
  queda(t: Soldier, by: Soldier | null, steel = false) {
    const S = this.sim, G = this.gente; G.anota(t, "ferido", by); this.vida.caiu(t, by, steel); if (!this.on.amigos || t.medic) return; const p = G.de(t);
    for (let k = 0; k < p.amigos.length; k++) { const o = S.men[p.amigos[k]]; if (o.st !== "ok" || hypot(o.x - t.x, o.z - t.z) > 25 || S.t - this.sentiu[o.id] < 25) continue; this.sentiu[o.id] = S.t; const a = p.laco[k]; if (o.brave > this.meio[o.side] && o.mor > 45) { o.mor += 6 * a; this.caixa[o.side] += 6 * a; this.raiva[o.id] = S.t + 25; this.conta.raiva++; G.anota(o, "vingar", t); } else { o.mor -= 9 * a; this.caixa[o.side] -= 9 * a; this.conta.luto++; } }
  }
  private sente(m: Soldier) {
    const S = this.sim, G = this.gente, p = G.de(m), t = S.t; if (m.off?.k === "dormir") return;
    // ao lado dos amigos, mais firme; longe deles, menos. A conta é em volta da média do lado: ninguém ganha moral de graça
    let v = 0; for (let k = 0; k < p.amigos.length; k++) { const a = S.men[p.amigos[k]]; if (a.st === "ok" && hypot(a.x - m.x, a.z - m.z) < 8) { v += p.laco[k] * (0.7 + 0.5 * a.brave); if (m.c.cd > 170 && m.v < 0.3) G.aproxima(m, a, 0.00015); } }
    const M = this.media; M[m.side] += (v - M[m.side]) * 0.002; const q = this.caixa[m.side] * 0.004; this.caixa[m.side] -= q; m.mor += (v - M[m.side]) * 0.22 - q;
    if (!m.help && !m.foe) { this.partilha(m); if (!this.sim.retirada.chama(m)) this.acode(m); } else if (m.help && m.sup > 0.15) { let n = 0; S.near(m.x, m.z, 12, (o) => { if (o !== m && o.side === m.side && o.st === "ok" && !o.medic && o.act === "aim") n++; }); if (n > 1) { m.sup = Math.max(0, m.sup - 0.05); this.conta.cobertos++; } } // "me cobre": quem atira por ele deixa-o respirar
    if ((t * 2 | 0) % 2 === 0) G.espia(m);
  }
  /** Patrona quase vazia: pede ao vizinho, que divide o que tem. */
  private partilha(m: Soldier) {
    if (m.ammo > 3 || m.act === "take" || m.act === "finish" || m.c.cd > 260 || m.rank === 1) return; const S = this.sim, G = this.gente; let o: Soldier | null = null, b = 0;
    S.near(m.x, m.z, 4, (q) => { if (q === m || q.side !== m.side || q.st !== "ok" || q.medic || q.off || q.foe || q.ammo < 10 || q.sup > 0.6) return; const v = q.ammo * (0.5 + 0.5 * G.de(q).jeito.camarada + G.laco(m, q)); if (v > b) { b = v; o = q; } }); if (!o) return;
    const q = o as Soldier, k = Math.min(4, q.ammo >> 1); q.ammo -= k; m.ammo += k; if (m.box) { m.box = null; if (m.act === "idle") m.away = false; } this.conta.cartuchos += k; G.anota(q, "partilhou", m); G.anota(m, "recebeu", q); G.gesto(q, "passa", m, 1.6, "cartucho"); G.aproxima(m, q, 0.05);
  }
  /** Amigo caído chama: vai buscá-lo mesmo quem não iria por um desconhecido, se o fogo deixa. */
  private acode(m: Soldier) {
    const S = this.sim, c = m.c; if (m.rank || m.up || m.off || m.box || m.fin || m.gun || m.sup > 0.5 || m.brave < 0.22 || c.band || c.moving || c.cd < 18 || c.order.k === "charge") return; const p = this.gente.de(m);
    for (let k = 0; k < p.amigos.length; k++) { const a = S.men[p.amigos[k]]; if (a.st !== "down" || a.helper || a.carrier || a.stab || a.anda || hypot(a.x - m.x, a.z - m.z) > 20 || sorte(m.name, this.passo, 91) > 0.25 + 0.4 * p.laco[k]) continue; if (c.men.filter((q) => q.help).length >= 3) return; m.help = a; a.helper = m; m.act = "idle"; m.rest = 0; this.conta.socorros++; return; }
  }
  /** Ferimento estancado por um companheiro. */
  tratou(m: Soldier, h: Soldier) { this.gente.anota(m, "socorreu", h); this.gente.anota(h, "socorrido", m); this.gente.aproxima(m, h, 0.3); }
}
