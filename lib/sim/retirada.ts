// Retirada dos feridos: quem ainda se aguenta volta de pé ao hospital, curvado, de muleta, apoiado noutro ferido ou levado por um grande amigo.
// O ferido continua `st: "down"`; `anda` diz como vai e `pose` diz se está no chão (2) ou de pé (1). Os sorteios saem de `sorte`: desligada, a batalha é a de antes.
import { sorte } from "./gente.ts";
import { clamp, hypot } from "./rng.ts";
import type { Sim } from "./sim.ts";
import { HOSPITAL, NC, ND, NW } from "./terrain.ts";
import type { Soldier } from "./types.ts";

/** Números que o equilíbrio pode pedir para mudar. */
export const VOLTA = {
  /** De cada dez que rastejariam, quantos se aguentam de pé, por gravidade; o primeiro serve a quem não foi avaliado. */ anda: [0.6, 0.85, 0.35, 0], /** Destes, quantos nem vão ao chão, longe do inimigo: ferido fora da perna, e na perna. */ firme: 0.75, coxo: 0.35,
  /** Metros sem inimigo para se levantar; e com inimigo a menos disto, cai. */ livre: 8, cola: 4, /** Chance de se render ao inimigo colado, sem ninguém seu por perto. */ rende: 0.35,
  passo: 1.9, perna: 0.8, amparo: 1.15, /** Segundos de sangue que restam a quem desaba. */ fraco: 45,
  /** Amizade que faz largar a linha, até que distância, quantos por companhia e por lado. */ laco: 0.7, raio: 14, teto: 1, lado: 4, /** Efetivo abaixo do qual ninguém sai. */ efetivo: 0.4,
  /** Leito mais longo de quem chegou por seu pé. */ leito: 2, /** Chance de acerto em quem volta de pé, no lugar da de quem está deitado (0,4). */ mira: 0.7,
};
/** Como ele volta agora. Vazio: não é caso desta parte. */
export type Forma = "" | "curvado" | "muleta" | "guia" | "apoiado" | "amparado" | "costas";
export const vez = (s: Soldier) => s.hits + s.tours * 8;
/** Está no chão? Vale por `st === "down"` em tudo o que se vê ou se acerta. */
export const caido = (s: Soldier) => s.st === "down" && (!s.anda || s.pose === 2);
/** Teria pernas para ir sozinho. */
const aguenta = (s: Soldier) => s.crawl && !(s.gib & 24) && sorte(s.name, 47, vez(s)) < VOLTA.anda[s.grav];
/** O amigo o leva às costas: as pernas não servem. */
const nasCostas = (s: Soldier) => (s.gib & 24) !== 0 || ((s.hurt & 24) !== 0 && !aguenta(s) && sorte(s.name, 51, vez(s)) < 0.6);
export function formaDe(s: Soldier): Forma {
  if (s.st !== "down" || !s.anda || s.lift > 0.05) return ""; if (s.anda === 2) return nasCostas(s) ? "costas" : "amparado";
  if (s.par && s.par.par === s) return s.lado ? "apoiado" : "guia"; return s.hurt & 24 ? "muleta" : "curvado";
}
const zera = () => [0, 0] as [number, number];

export class Retirada {
  private S: Sim; readonly conta = { dePe: zera(), semCair: zera(), pares: zera(), amparos: zera(), costas: zera(), chegaSo: zera(), chegaPar: zera(), chegaAmigo: zera(), rendidos: zera(), desabou: zera(), cola: 0, deita: 0, fora: zera(), larga: {} as Record<string, number> };
  constructor(S: Sim) { this.S = S; }
  get on() { return this.S.mente.on.retirada; }
  /** Esquece tudo: alta, leito, vaga que muda de dono. */
  limpa(s: Soldier) { if (s.par) { if (s.par.par === s) { s.par.par = null; s.par.lado = 0; } s.par = null; } s.anda = 0; s.lado = 0; s.ergue = 0; }
  /** Volta ao chão. `de`: segundos até tentar de novo; nulo, não tenta mais. */
  private deita(s: Soldier, de: number | null) { s.pose = 2; s.low = false; s.v = 0; if (de === null) this.limpa(s); else s.ergue = this.S.t + de; }
  /** Golpe novo, ou a padiola que chega: vai ao chão e não se levanta mais. */
  derruba(s: Soldier) { if (s.anda) this.deita(s, null); }
  private inimigo(s: Soldier, r: number) { let e = false; this.S.near(s.x, s.z, r, (o) => { if (o.side !== s.side && o.st === "ok" && !o.medic) e = true; }); return e; }

  /** Acabou de cair ferido, com `crawl`, `bleed` e membros já decididos: ele se aguenta? Nem todos chegam a ir ao chão. */
  caiu(t: Soldier, steel: boolean, force: number, cabeca: boolean) {
    this.limpa(t); if (!this.on || t.medic || t.up || cabeca || !aguenta(t)) return; const q = vez(t); t.anda = 1; this.conta.dePe[t.side]++;
    if (!steel && force < 0.3 && t.sup < 0.6 && sorte(t.name, 48, q) < (t.hurt & 24 ? VOLTA.coxo : VOLTA.firme) && !this.inimigo(t, VOLTA.livre)) { t.pose = 1; t.ergue = this.S.t + 1.4 + sorte(t.name, 49, q); this.conta.semCair[t.side]++; } // dobra-se, respira e vai
    else t.ergue = this.S.t + 2.5 + 3 * sorte(t.name, 49, q);
  }
  /** Nas chamas: o fogo já o queima. */
  private arde(s: Soldier) { const F = this.S.wild; return F.alight && F.warmth(s.x, s.z) > 0.2; }
  /** Deitado e com o fogo chegando: sai de rastos, como os outros feridos, sem esperar a hora de se levantar. */
  rasteja(s: Soldier) { const F = this.S.wild; return F.alight && s.anda === 1 && s.pose === 2 && !s.helper && F.warmth(s.x, s.z) > 0; }
  /** Hospital cheio: a esteira livre fica além dos 14 m, e ele já está no pátio, atrás do hospital. */
  private patio(s: Soldier, w: Soldier) { const h = HOSPITAL[s.side], b = (s.z - h.z) * (s.side ? -1 : 1); if (b < 0 || b > 64 || Math.abs(s.x - h.x) > 14) return false; const m = this.S.med[s.side], p = m.bed(m.free(w)); return hypot(p.x - h.x, p.z - h.z) > 13; }
  /** Rumo ao hospital pelo mapa do Corpo de Saúde e, já perto, à esteira que lhe cabe. Devolve quanto falta. */
  private rumo(s: Soldier, w = s): number {
    const S = this.S, m = S.med[s.side], P = m.destino(w), h = P ?? HOSPITAL[s.side], rota = P?.flow ?? m.casa, dh = hypot(h.x - s.x, h.z - s.z); let x: number = h.x, z: number = h.z, d = dh;
    if (dh < (P ? 9 : 14) || (!P && this.patio(s, w))) { const p = m.leito(w); x = p.x; z = p.z; d = hypot(x - s.x, z - s.z); }
    else { let i = clamp((s.z / NC) | 0, 0, ND - 1) * NW + clamp((s.x / NC) | 0, 0, NW - 1); for (let k = 0; k < 2; k++) { const n = rota.de(i); if (n >= 0) i = n; } const p = S.ter.pull((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2); x = p.x; z = p.z; }
    if (S.wild.alight) { const p = S.medo.passo(s, x, z); if (p) { x = p.x; z = p.z; } } s.gx = x; s.gz = z; return d;
  }
  /** Lugar ao lado de quem guia (ou atrás, onde não cabem dois), e que lado é: 1, -1 ou 2, atrás. */
  private vaga(g: Soldier, lado: number): [number, number] { const c = Math.cos(g.face), n = Math.sin(g.face); return lado === 3 ? [g.x - n * 0.2, g.z - c * 0.2] : lado === 2 ? [g.x - n * 0.62, g.z - c * 0.62] : [g.x + c * 0.48 * lado, g.z - n * 0.48 * lado]; }
  private cabe(g: Soldier, lado: number): number { const T = this.S.ter, [x, z] = this.vaga(g, lado), i = T.idx(x, z); return Math.abs(T.at(x, z) - T.at(g.x, g.z)) + (T.cov[i] > 0.5 ? 2 : 0) + (T.at(x, z) < -0.3 ? 1 : 0) + (T.bags[i] > 0.2 ? 0.5 : 0); }
  private escolhe(g: Soldier, agora: number, quer: number): number { const v = (l: number) => this.cabe(g, l) + (l === agora ? -0.2 : l === quer ? 0 : 0.05); let b = 2, bv = 0.5; for (const l of [quer, -quer]) { const q = v(l); if (q < bv) { bv = q; b = l; } } return b; }
  /** Leva `s` para o seu lugar junto de `g`, a passo de gente. */
  private cola(s: Soldier, g: Soldier, lado: number, dt: number) { const [X, Z] = this.vaga(g, lado), d = hypot(X - s.x, Z - s.z), p = Math.min(d, (g.v + 0.9) * dt); if (d > 1e-4) { s.x += ((X - s.x) / d) * p; s.z += ((Z - s.z) / d) * p; } s.face = g.face; s.v = g.v; return d; }

  /** Um passo do ferido que se aguenta. `v0`: a velocidade que trazia. */
  passo(s: Soldier, dt: number, v0: number) {
    const S = this.S, fogo = this.arde(s), n = Math.round(S.t * 20) + s.id; s.sup = Math.max(0, s.sup - dt * 0.11);
    if (s.lift > 0.05) return this.limpa(s); if (s.anda === 2) { if (s.helper?.act === "ampara") return; if (aguenta(s)) s.anda = 1; else return this.deita(s, null); } // quem o levava caiu ou largou
    if (s.helper) { if (s.par) { const e = s.ergue; this.limpa(s); s.anda = 1; s.ergue = e; } return; } // alguém vem buscá-lo: espera
    if (s.bleed / (s.stab ? 0.4 : 1) < VOLTA.fraco) { this.conta.desabou[s.side]++; return this.deita(s, null); }
    if (s.par && (s.par.par !== s || s.par.st !== "down" || s.par.anda !== 1)) { s.par = null; s.lado = 0; }
    if (n % 10 === 0) {
      if (s.pose !== 2 && this.inimigo(s, VOLTA.cola)) { let a = false; S.near(s.x, s.z, 8, (o) => { if (o !== s && o.side === s.side && o.st === "ok") a = true; }); if (!a && sorte(s.name, 50, vez(s)) < VOLTA.rende) { this.limpa(s); s.st = "sur"; s.pose = 1; s.act = "idle"; this.conta.rendidos[s.side]++; return; } this.conta.cola++; return this.deita(s, 3); }
      if (s.pose !== 2 && !s.par && !s.carrier) this.junta(s);
    }
    const p = s.par; if (s.pose !== 2 && s.sup > 0.55 && !fogo) { this.deita(s, 2); this.conta.deita++; } else if (s.pose === 2 && S.t > s.ergue && s.sup < 0.25) { if (this.inimigo(s, VOLTA.livre)) s.ergue = S.t + 1.5; else { s.pose = 1; s.ergue = S.t + 1.6; } } // levantar-se também leva tempo
    if (s.pose === 2) return; s.low = true; if (!fogo && (S.t < s.ergue || (p && p.pose === 2) || (s.carrier && hypot(s.carrier.a.x - s.x, s.carrier.a.z - s.z) < 7))) return;
    if (p && s.lado && !fogo) { // vai ao lado do outro
      if (n % 10 === 5) s.lado = this.escolhe(p, s.lado, s.lado === 2 ? 1 : s.lado); const [X, Z] = this.vaga(p, s.lado); if (hypot(X - s.x, Z - s.z) > 1) { s.v = v0; s.gx = X; s.gz = Z; s.pace = VOLTA.passo; S.walk(s, dt); s.pose = 1; } else this.cola(s, p, s.lado, dt);
    } else {
      if (p && !fogo) { const [X, Z] = this.vaga(s, p.lado); if (hypot(X - p.x, Z - p.z) > 0.6) return; } // espera o companheiro
      s.v = v0; s.pace = VOLTA.passo * (p ? 0.95 : s.hurt & 24 ? VOLTA.perna : 1); const d = this.rumo(s); if (d < 0.7 && S.med[s.side].admit(s)) { this.conta.chegaSo[s.side]++; return; } S.walk(s, dt, true); s.pose = 1; return; // `rumo` já escolheu o passo em volta do fogo
    }
    const h = S.med[s.side].destino(s) ?? HOSPITAL[s.side]; if (hypot(h.x - s.x, h.z - s.z) < 12) { this.conta.chegaPar[s.side] += 2; this.limpa(s); s.anda = 1; s.ergue = 0; } // à porta do hospital ou do posto, cada um para a sua esteira
  }
  /** Outro ferido de pé ali perto: seguem apoiados. Guia quem tem as pernas boas ou mais sangue. */
  private junta(s: Soldier) {
    const S = this.S, h = S.med[s.side].destino(s) ?? HOSPITAL[s.side]; if (hypot(h.x - s.x, h.z - s.z) < 25) return; let b: Soldier | null = null, bd = 9;
    S.near(s.x, s.z, 9, (o, d) => { if (o !== s && o.side === s.side && o.st === "down" && o.anda === 1 && o.pose === 1 && !o.par && !o.helper && !o.carrier && o.lift < 0.05 && d < bd) { bd = d; b = o; } }); if (!b) return;
    const o = b as Soldier, f = (q: Soldier) => (q.hurt & 24 ? 0 : 1e4) + q.bleed + q.id * 1e-4, g = f(o) > f(s) ? o : s, w = g === s ? o : s; g.par = w; w.par = g; g.lado = 0; w.lado = this.escolhe(g, 0, this.sao(w)); this.conta.pares[s.side]++;
  }
  /** Lado de quem ampara em que fica o ferido: aquele em que o braço bom dele passa pelos ombros do outro. */
  private sao(w: Soldier) { const e = (w.hurt | w.gib) & 2, d = (w.hurt | w.gib) & 4; return e && !d ? -1 : d && !e ? 1 : sorte(w.name, 52, vez(w)) < 0.5 ? 1 : -1; }

  // ---------- o amigo são ----------
  /** Muito amigo de um caído ali perto: larga a linha para levá-lo. Chamado a cada meio segundo por homem. */
  chama(m: Soldier): boolean {
    const S = this.S, c = m.c; if (!this.on || m.rank || m.up || m.off || m.box || m.fin || m.gun || m.away || m.help || m.foe || m.sup > 0.5 || m.mor < 30 || c.band || c.cav || c.cd < 18 || c.order.k === "charge" || c.active < Math.max(8, c.n0 * VOLTA.efetivo)) return false; const p = S.mente.gente.de(m);
    for (let k = 0; k < p.amigos.length; k++) {
      const a = S.men[p.amigos[k]]; if (p.laco[k] < VOLTA.laco || a.st !== "down" || a.helper || a.carrier || a.lift > 0 || a.par || S.t - a.hitT < 1.5 || S.t - a.hitT > 40 || hypot(a.x - m.x, a.z - m.z) > VOLTA.raio || this.inimigo(a, VOLTA.livre) || this.arde(a)) continue;
      if (c.men.reduce((n, q) => n + +(q.act === "ampara"), 0) >= VOLTA.teto || S.lados[m.side].reduce((n, q) => n + +(q.act === "ampara"), 0) >= VOLTA.lado) return false;
      m.help = a; a.helper = m; m.act = "ampara"; m.workT = 0; m.ergue = 0; m.rest = 0; m.lado = this.sao(a); return true;
    }
    return false;
  }
  private larga(m: Soldier, q: string) { this.conta.larga[q] = (this.conta.larga[q] ?? 0) + 1; this.S.dropHelp(m); m.away = true; m.lado = 0; return false; }
  /** Um passo de quem leva o amigo. Falso: largou, e o passo dele segue como o dos outros. */
  leva(m: Soldier, dt: number): boolean {
    const S = this.S, w = m.help!, F = this.conta.fora; F[m.side] += dt; if (w.st !== "down") return this.larga(m, "morreu"); if (m.st !== "ok" || m.foe) return this.larga(m, "inimigo"); if (m.mor < 16) return this.larga(m, "medo"); if (w.lift > 0.05 || w.carrier?.st === "load") return this.larga(m, "padiola"); const fogo = this.arde(m); if (fogo && w.anda !== 2) return this.larga(m, "queima"); // ajoelhado nas chamas, morreriam os dois
    m.away = true; m.low = m.sup > 0.15 || S.below(m); m.pose = m.low ? 1 : 0; const d = hypot(w.x - m.x, w.z - m.z);
    if (w.anda !== 2) {
      if (!m.ergue) { if (d > 0.85) { if ((m.workT += dt) > 20) return this.larga(m, "tempo"); S.via(m, w.x, w.z); m.pace = 3.4; S.walk(m, dt); m.act = "ampara"; return true; } m.ergue = S.t + 2.4; } // ajoelha-se junto dele e o ergue
      m.v = 0; m.pose = 1; if (S.t < m.ergue) return true; if (this.inimigo(m, VOLTA.livre) || m.sup > 0.6) { if (S.t > m.ergue + 8) return this.larga(m, "fogo"); return true; }
      w.anda = 2; w.par = null; w.pose = 1; w.stab = true; m.workT = 0; const k = this.conta; k.amparos[m.side]++; if (nasCostas(w)) k.costas[m.side]++; S.mente.tratou(m, w);
    }
    if (m.sup > 0.7 && !fogo) { m.v = 0; m.pose = w.pose = 2; m.ergue = S.t + 1.5; if ((m.workT += dt) > 40) return this.larga(m, "fogo"); return true; } if (S.t < m.ergue && m.workT && !fogo) { m.v = 0; m.pose = 1; return true; } w.pose = 1;
    const h = this.rumo(m, w); if (h < 0.9 && S.med[m.side].admit(w)) { this.conta.chegaAmigo[m.side]++; m.act = "idle"; m.lado = 0; S.mente.gente.aproxima(m, w, 0.2); return true; }
    const nas = nasCostas(w), D0 = Math.round(S.t * 20) + m.id; m.pace = VOLTA.amparo * (nas ? 0.95 : 1); S.walk(m, dt, true); m.act = "ampara"; if (nas) this.cola(w, m, 3, dt); else { if (D0 % 10 === 0) m.lado = this.escolhe(m, m.lado, m.lado === 2 ? this.sao(w) : m.lado); this.cola(w, m, m.lado || 1, dt); } return true;
  }
}
