// Postos avançados: enfermarias de campanha perto da linha. Dois enfermeiros levam o toldo, montam o posto e tratam quem chega.
// Leves e graves saem dali para a companhia. O muito grave é só estancado: espera a padiola que o leva ao hospital.
import { sara } from "./feridas.ts";
import type { MedCorps } from "./medics.ts";
import { clamp, hypot } from "./rng.ts";
import type { Sim } from "./sim.ts";
import { D, DEPOT, HOSPITAL, KITCHEN, NC, ND, NW, W } from "./terrain.ts";
import type { Mapa } from "./terrain.ts";
import type { Side, Soldier } from "./types.ts";

export const POSTOS = 3, CAMAS = 6, ENFERMEIROS = 2;
/** Segundos de cuidados de um enfermeiro e, depois, de repouso, por gravidade. O muito grave não repousa: espera a padiola. */
export const TRATA: readonly number[] = [30, 18, 42, 15], REPOUSO: readonly [number, number][] = [[15, 25], [12, 22], [35, 60], [0, 0]];
/** Metros: do hospital e de outro posto, no mínimo; do inimigo, para montar. */
const LONGE = 40, ENTRE = 30, FOE = 28;
/** `vai`: os enfermeiros a caminho; `monta`; `pronto`; `fecha`: não recebe mais ninguém e, vazio, é desmontado. */
export interface Posto {
  id: number; /** O número que o jogador lê, de 1 a 3: o menor que estiver livre. */ num: number; side: Side; x: number; z: number; flow: Mapa; st: "vai" | "monta" | "pronto" | "fecha"; /** Quanto está de pé, de 0 a 1. */ obra: number;
  camas: (Soldier | null)[]; /** Feridos a caminho, já com esteira guardada. */ vem: number; enf: Soldier[]; /** Estragos de estouros; em 1 o toldo vem abaixo. */ dano: number; alarme: number; /** Inimigos a menos de 40 m: ninguém mais é mandado para lá. */ perigo: boolean; tratados: number; muda: { x: number; z: number } | null; repoe: number; ocioso: number;
}

export class Postos {
  L: Posto[] = []; /** Muda quando um posto nasce, some ou troca de lugar. */ versao = 0; tratados = 0; perdidos = 0;
  private sim: Sim; private side: Side; private M: MedCorps; private n = 0; private clock = 0; private plano = 0; private volta = 0; private voltaT = 0; private livresE: Soldier[] = []; private trata = new Map<Soldier, Soldier>();
  constructor(sim: Sim, side: Side, M: MedCorps) { this.sim = sim; this.side = side; this.M = M; }

  get prontos() { return this.L.filter((p) => p.st === "pronto"); }
  /** Enfermeiros a serviço de um posto. */
  get enfermeiros() { return this.L.reduce((n, p) => n + p.enf.filter((e) => e.st === "ok").length, 0); }
  /** Esteira `i`, sob o toldo: duas fileiras de três. */
  cama(p: Posto, i: number) { return { x: p.x + ((i % 3) - 1) * 1.75, z: p.z + (i < 3 ? -1.35 : 1.35) }; }
  ocupadas(p: Posto) { return p.camas.reduce((n, w) => n + +!!w, 0); }
  livres(p: Posto) { return CAMAS - this.ocupadas(p) - p.vem; }
  aceita(p: Posto) { return p.st === "pronto" && !p.alarme && this.L.includes(p); }
  /** Guarda-se esteira para quem vem na padiola ou já está perto; quem se arrasta de longe não a prende vazia. */
  guarda(p: Posto, w: Soldier) { return w.lift > 0.05 || hypot(p.x - w.x, p.z - w.z) < 18; }
  /** A esteira que cabe a `w`: a que já é dele, ou a primeira livre. -1: não há. */
  vaga(p: Posto, w: Soldier | null) { const i = w ? p.camas.indexOf(w) : -1; return i >= 0 ? i : p.camas.indexOf(null); }

  // ---------- abrir, mudar e fechar ----------
  /** Procura chão que sirva a até 9 m dali. Devolve o lugar, ou por que não dá. */
  lugar(x: number, z: number, menos: Posto | null = null): { x: number; z: number } | string {
    const S = this.sim, T = S.ter; x = clamp(x, 8, W - 8); z = clamp(z, 8, D - 8); if (HOSPITAL.some((h) => hypot(h.x - x, h.z - z) < LONGE)) return "Perto demais do hospital"; if (this.L.some((p) => p !== menos && [p, p.muda].some((o) => o && hypot(o.x - x, o.z - z) < ENTRE))) return "Já há um posto perto dali";
    if (S.known[this.side].some((e) => e.st === "ok" && hypot(e.x - x, e.z - z) < FOE)) return "O inimigo está perto demais";
    for (const r of [0, 3, 6, 9]) for (let k = 0; k < (r ? 8 : 1); k++) {
      const X = clamp(x + Math.sin(k * 0.7854) * r, 6, W - 6), Z = clamp(z + Math.cos(k * 0.7854) * r, 6, D - 6), y = T.at(X, Z); let ok = !DEPOT.some((q) => hypot(q.x - X, q.z - Z) < 11) && !KITCHEN.some((q) => hypot(q.x - X, q.z - Z) < 8);
      for (let a = -3; a <= 3 && ok; a++) for (let b = -3; b <= 3 && ok; b++) { const i = T.idx(X + a * 1.05, Z + b * 1.05), h = T.at(X + a * 1.05, Z + b * 1.05); if (h < 0.35 || Math.abs(h - y) > 0.7 || T.cov[i] > 0.25 || T.bags[i] > 0.1 || Math.abs(T.dig[i]) > 0.3) ok = false; } if (ok) return { x: X, z: Z };
    }
    return "Precisa de chão seco, plano e limpo";
  }
  /** Marca um posto novo. Vazio se deu certo, ou o motivo. */
  abre(x: number, z: number): string {
    if (this.L.length >= POSTOS) return `Limite de ${POSTOS} postos avançados`; const q = this.lugar(x, z); if (typeof q === "string") return q;
    const p: Posto = { id: this.n++, num: [1, 2, 3].find((k) => !this.L.some((q) => q.num === k)) ?? 1, side: this.side, x: q.x, z: q.z, flow: this.sim.ter.mapa(q.x, q.z, this.side), st: "vai", obra: 0, camas: Array<Soldier | null>(CAMAS).fill(null), vem: 0, enf: [], dano: 0, alarme: 0, perigo: false, tratados: 0, muda: null, repoe: 0, ocioso: 0 };
    this.L.push(p); this.versao++; for (let i = 0; i < ENFERMEIROS; i++) this.chama(p); return "";
  }
  /** Muda de lugar: acaba de tratar quem está ali, desmonta e segue. */
  muda(p: Posto, x: number, z: number): string { const q = this.lugar(x, z, p); if (typeof q === "string") return q; p.muda = q; if (p.st === "vai") this.leva(p); else p.st = "fecha"; return ""; }
  fecha(p: Posto) { p.muda = null; if (p.st === "vai" || p.obra <= 0) this.some(p); else p.st = "fecha"; }
  refaz() { for (const p of this.L) p.flow = this.sim.ter.mapa(p.x, p.z, this.side); }
  private leva(p: Posto) { const q = p.muda!; p.x = q.x; p.z = q.z; p.muda = null; p.flow = this.sim.ter.mapa(q.x, q.z, this.side); p.st = "vai"; p.obra = 0; p.dano = 0; p.ocioso = 0; this.versao++; }
  private some(p: Posto) { for (const e of p.enf) this.dispensa(e); p.enf = []; this.L = this.L.filter((q) => q !== p); this.versao++; for (const s of this.sim.lados[this.side]) if (s.posto === p) s.posto = null; }
  /** Quantos inimigos vistos há em volta deste ponto, e quantos dos nossos para segurá-los. */
  private forcas(x: number, z: number): [number, number] { const S = this.sim; let ini = 0, own = 0; for (const e of S.known[this.side]) if (e.st === "ok" && hypot(e.x - x, e.z - z) < 85) ini++; if (ini >= 8) for (const s of S.lados[this.side]) if (s.st === "ok" && !s.medic && hypot(s.x - x, s.z - z) < 55) own++; return [ini, own]; }
  /** A frente cedeu: o computador recolhe o posto antes que o inimigo chegue. Quem está nas esteiras fica para as padiolas, que o levam mais para trás. */
  private recua(p: Posto) { const h = HOSPITAL[this.side], d = hypot(h.x - p.x, h.z - p.z), q = d > 130 ? this.lugar(p.x + ((h.x - p.x) / d) * 70, p.z + ((h.z - p.z) / d) * 70, p) : ""; for (const w of p.camas) if (w) this.larga(w); p.camas.fill(null); if (typeof q === "string") { this.fecha(p); return; } p.muda = q; if (p.st === "vai") this.leva(p); else p.st = "fecha"; }
  /** Volta ao hospital, e lá fica à disposição. */
  private dispensa(e: Soldier) { this.trata.delete(e); if (e.st !== "ok") return; e.act = "idle"; this.livresE.push(e); }
  /** Um enfermeiro sai do hospital para o posto. */
  private chama(p: Posto): boolean { let e = this.livresE.pop(); while (e && e.st !== "ok") e = this.livresE.pop(); if (!e) { e = this.M.enfermeiro() ?? undefined; if (!e) return false; } p.enf.push(e); return true; }

  // ---------- quem chega ----------
  /** Deita o ferido na esteira. Falso: não há lugar. */
  recebe(p: Posto, w: Soldier): boolean {
    const i = this.aceita(p) ? this.vaga(p, w) : -1; if (i < 0) { w.posto = null; return false; } const c = this.cama(p, i); p.camas[i] = w; w.posto = p; w.st = "evac"; w.x = c.x; w.z = c.z; w.face = this.side ? 0 : Math.PI; w.lift = 0; w.carrier = null; w.crawl = false; w.trat = 0; w.recT = 0; this.sim.retirada.limpa(w); w.pose = 2; if (w.helper) { w.helper.help = null; w.helper = null; } return true;
  }
  /** A padiola veio buscar o muito grave já estancado. */
  entrega(w: Soldier) { const p = w.posto; if (p) { const i = p.camas.indexOf(w); if (i >= 0) p.camas[i] = null; } w.posto = null; this.poeNoChao(w, 260); w.trat = 2; }
  private poeNoChao(w: Soldier, sangue: number) { w.st = "down"; w.pose = 2; w.lift = 0; w.crawl = false; w.stab = true; w.act = "idle"; w.v = 0; w.hp = 0.1; w.bleed = Math.max(w.bleed, sangue); w.helper = null; w.posto = null; w.anda = 0; w.par = null; }

  // ---------- perigos ----------
  /** Um estouro em (x, z), rente ao chão. */
  estouro(x: number, z: number, by: Soldier) {
    for (const p of [...this.L]) { const d = hypot(p.x - x, p.z - z); if (d > 7 || p.obra <= 0) continue; for (let i = 0; i < CAMAS; i++) { const w = p.camas[i]; if (!w) continue; const e = hypot(w.x - x, w.z - z); if (e < 3.5 && this.sim.rng.next() < 0.75 * (1 - e / 3.5)) { p.camas[i] = null; w.posto = null; w.st = "dead"; w.hitT = this.sim.t; if (by.side !== w.side) by.kills++; } } p.dano += 0.75 * (1 - d / 8); if (p.dano >= 1) this.cai(p, "O posto avançado foi destruído"); }
  }
  /** Fica sem a esteira. O leve já tratado se levanta; os outros esperam as padiolas, com a faixa que já tinham. */
  private larga(w: Soldier) { const t = w.trat; if (t === 2 && w.grav === 1) { w.posto = null; this.sim.discharge(w); return; } this.poeNoChao(w, 150); w.trat = t === 2 && w.grav === 3 ? 2 : 0; }
  /** O toldo veio abaixo: os feridos ficam no chão, à espera das padiolas. */
  private cai(p: Posto, texto: string) { for (const w of p.camas) if (w) this.larga(w); p.camas.fill(null); this.perdidos++; this.sim.msg(this.side, texto, p.x, p.z); this.some(p); }
  /** O inimigo entrou, sem ninguém para defender: quem anda é feito prisioneiro. */
  private toma(p: Posto) { for (const w of p.camas) if (w) { if (w.grav === 3 || w.medic) this.larga(w); /* padioleiro não se prende: a dupla ficaria sem quem a refizesse */ else { w.st = "sur"; w.pose = 1; w.act = "idle"; w.posto = null; sara(w); } } p.camas.fill(null); this.perdidos++; this.sim.msg(this.side, "O inimigo tomou o posto avançado", p.x, p.z); this.some(p); }

  // ---------- a cada passo ----------
  tick(dt: number) {
    const S = this.sim; this.voltaT -= dt; if ((this.clock -= dt) <= 0) { this.clock = 0.5; this.olha(); }
    for (const p of this.L) this.passo(p, dt);
    for (let k = this.livresE.length - 1; k >= 0; k--) { const e = this.livresE[k], h = HOSPITAL[this.side]; if (e.st !== "ok") { this.livresE.splice(k, 1); continue; } if (hypot(h.x - e.x, h.z - e.z) < 9) { e.v = 0; e.act = "idle"; e.pose = 0; e.low = false; } else this.anda(e, h.x + (e.id % 5) - 2, h.z, this.M.casa, 3.4, dt); }
    if (this.volta && this.voltaT <= 0) { const p = this.L.find((q) => q.tratados) ?? HOSPITAL[this.side]; S.msg(this.side, this.volta > 1 ? `${this.volta} tratados no posto voltam à linha` : "Um tratado no posto volta à linha", p.x, p.z); this.volta = 0; this.voltaT = 25; }
  }
  /** Meio segundo: conta quem vem, vigia o inimigo e o fogo, repõe enfermeiros. */
  private olha() {
    const S = this.sim, serve = new Set([...this.M.teams.flatMap((t) => [t.a, t.b]), ...this.L.flatMap((p) => p.enf), ...this.livresE]); for (const m of this.M.c.men) if (m.st === "ok" && !serve.has(m)) this.livresE.push(m); // enfermeiro que teve alta volta ao hospital, à disposição
    if (!this.L.length) return; this.solta(); for (const p of this.L) p.vem = 0; const L = S.lados[this.side]; for (const s of L) if (s.posto && s.st !== "evac") { if (s.st !== "down" || !this.aceita(s.posto)) s.posto = null; else if (this.guarda(s.posto, s)) s.posto.vem++; }
    for (const s of L) if (s.posto && s.st !== "evac" && this.livres(s.posto) <= 0 && !this.guarda(s.posto, s)) s.posto = null; // encheu antes de ele chegar: procura outro leito
    for (const p of [...this.L]) {
      let ini = 0; for (const e of S.known[this.side]) if (e.st === "ok" && hypot(e.x - p.x, e.z - p.z) < 40) ini++; p.perigo = ini > 2;
      if (p.obra > 0 && p.st !== "fecha" && [-2, 0, 2].some((k) => S.ter.dig[S.ter.idx(p.x + k, p.z)] < -0.3)) { S.msg(this.side, "A trincheira passa pelo posto avançado: ele será desmontado", p.x, p.z); this.fecha(p); }
      let foe = 0, own = 0; S.near(p.x, p.z, 13, (s, d) => { if (s.st !== "ok" || s.medic) return; if (s.side === this.side) own++; else if (d < 8) foe++; }); p.alarme = foe && own < foe * 0.5 ? p.alarme + 0.5 : 0; if (p.alarme > 4) { if (p.obra > 0) this.toma(p); else this.some(p); continue; }
      if (p.obra > 0 && S.wild.alight && S.wild.warmth(p.x, p.z) > 0.25 && (p.dano += 0.12) >= 1) { this.cai(p, "O posto avançado pegou fogo"); continue; } if (p.st === "pronto") p.dano = Math.max(0, p.dano - 0.004);
      const vivos = p.enf.filter((e) => e.st === "ok"); if (vivos.length < ENFERMEIROS && (p.repoe += 0.5) > 25) { p.enf = vivos; p.repoe = 0; this.chama(p); } p.ocioso = p.st === "pronto" && !this.ocupadas(p) && !p.vem ? p.ocioso + 0.5 : 0;
    }
  }
  private anda(e: Soldier, x: number, z: number, flow: Mapa, pace: number, dt: number): number {
    const d = hypot(x - e.x, z - e.z); let gx = x, gz = z; if (d > 14) { let i = clamp((e.z / NC) | 0, 0, ND - 1) * NW + clamp((e.x / NC) | 0, 0, NW - 1), k = 0; for (; k < 2; k++) { const n = flow.de(i); if (n < 0) break; i = n; } if (k) { const q = this.sim.ter.pull((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2); gx = q.x; gz = q.z; } }
    e.gx = gx; e.gz = gz; e.pace = pace; e.low = e.sup > 0.12; e.pose = e.low ? 1 : 0; if (e.act !== "idle") e.act = "idle"; this.sim.walk(e, dt); return d;
  }
  private passo(p: Posto, dt: number) {
    let mao = 0; const f = this.side ? 1 : -1;
    p.enf.forEach((e, k) => {
      if (e.st !== "ok") return; e.sup = Math.max(0, e.sup - dt * (e.pose === 2 ? 0.13 : 0.09)); e.hp = Math.min(1, e.hp + dt * 0.004); const lado = k ? 1 : -1, x = p.x + lado * 3.3, z = p.z + f * 0.4;
      if (e.sup > 0.6) { e.v = 0; e.act = "cower"; e.pose = 2; return; } // fogo em cima dele: larga tudo e se deita
      if (p.st === "vai" || p.st === "monta" || p.st === "fecha") {
        const w = p.st === "fecha" ? this.paciente(p, e) : null; if (w) return this.cuida(p, e, w, dt);
        if (hypot(x - e.x, z - e.z) > 0.7) { this.anda(e, x, z, p.flow, 3.2, dt); return; } if (p.st === "vai") p.st = "monta"; e.v = 0; e.face = Math.atan2(p.x - e.x, p.z - e.z); if (p.st === "fecha" && this.ocupadas(p)) { e.act = "idle"; e.pose = 0; return; } e.act = "build"; e.pose = 0; mao++; return;
      }
      const w = this.paciente(p, e); if (w) return this.cuida(p, e, w, dt);
      if (hypot(x - e.x, z - e.z) > 0.6) this.anda(e, x, z, p.flow, 1.5, dt); else { e.v = 0; const duck = e.sup > 0.25; e.act = duck ? "cower" : "idle"; e.pose = duck ? 1 : 0; e.low = false; e.face = this.side ? 0 : Math.PI; }
    });
    if (p.st === "monta" && (p.obra = Math.min(1, p.obra + mao * dt * 0.028)) >= 1) { p.st = "pronto"; this.sim.msg(this.side, "Posto avançado pronto", p.x, p.z); }
    if (p.st === "fecha" && !this.ocupadas(p)) { p.obra = Math.max(0, p.obra - mao * dt * 0.045); if (p.obra <= 0 || !p.enf.length) { if (p.muda) this.leva(p); else this.some(p); return; } }
    for (let i = 0; i < CAMAS; i++) { const w = p.camas[i]; if (w && w.st !== "evac") { p.camas[i] = null; w.posto = null; continue; } if (!w || w.trat !== 2 || w.grav === 3 || (w.recT -= dt) > 0) continue; p.camas[i] = null; p.tratados++; this.tratados++; this.volta++; this.sim.discharge(w); }
  }
  /** De quem este enfermeiro cuida: do que já está nas mãos dele; senão, do mais grave que ninguém trata. */
  private paciente(p: Posto, e: Soldier): Soldier | null {
    const a = this.trata.get(e); if (a && a.posto === p && a.st === "evac" && a.trat !== 2) return a; if (a) this.trata.delete(e); let b: Soldier | null = null; for (const w of p.camas) if (w && w.trat === 0 && (!b || w.grav > b.grav)) b = w;
    if (b) { b.trat = 1; this.trata.set(e, b); e.workT = TRATA[b.grav] * (1.5 - 0.5 * e.skill); for (const [q, w] of this.trata) if (w === b && q !== e) this.trata.delete(q); } return b;
  }
  private cuida(p: Posto, e: Soldier, w: Soldier, dt: number) {
    const x = w.x + 0.78, z = w.z + 0.1; if (hypot(x - e.x, z - e.z) > 0.45) { this.anda(e, x, z, p.flow, 1.7, dt); return; }
    e.v = 0; e.pose = 1; e.act = "treat"; e.low = false; e.face = Math.atan2(w.x - e.x, w.z - e.z); if ((e.workT -= dt) > 0) return; this.trata.delete(e); e.act = "idle"; w.trat = 2; w.stab = true; w.scar |= w.onde & ~w.gib; w.recT = this.sim.rng.range(...REPOUSO[w.grav]); this.sim.mente.tratou(e, w);
  }
  /** Enfermeiro que tratava alguém e caiu: o ferido volta à fila. */
  private solta() { for (const [e, w] of this.trata) if (e.st !== "ok") { this.trata.delete(e); if (w.trat === 1) w.trat = 0; } }

  // ---------- o comando do computador ----------
  /** Um posto atrás da companhia mais avançada, antes mesmo de ela combater, ou da mais castigada; o que ficou longe da luta muda para lá. */
  planeja() {
    const S = this.sim, h = HOSPITAL[this.side]; for (const p of [...this.L]) if (p.st !== "fecha") { const [ini, own] = this.forcas(p.x, p.z); if (ini >= 8 && ini > own) this.recua(p); } if (S.t < this.plano) return; this.plano = S.t + 10; let b: { x: number; z: number } | null = null, bv = 0;
    for (const c of S.cos) {
      if (c.side !== this.side || c.active < 8 || c.cav || c.band || c.eng || c.routing > c.active) continue; const hd = hypot(h.x - c.cx, h.z - c.cz); if (hd < 115) continue; const luta = c.cd < 170, k = luta ? 65 : 55, x = c.cx + ((h.x - c.cx) / hd) * k, z = c.cz + ((h.z - c.cz) / hd) * k; if (this.L.some((p) => { const q = p.muda ?? p; return (p.st !== "fecha" || p.muda) && hypot(q.x - x, q.z - z) < 80; })) continue;
      let v = luta ? 1.5 : 0.5; for (const s of S.lados[this.side]) if (s.st === "down" && hypot(s.x - c.cx, s.z - c.cz) < 55) v++; v += hd / 200; if (v > bv) { bv = v; b = { x, z }; }
    }
    if (!b) return; const [ini, own] = this.forcas(b.x, b.z); if (ini >= 8 && ini > own * 0.8) return; if (this.L.length < 2 || (this.L.length < POSTOS && bv > 7)) { this.abre(b.x, b.z); return; } const p = this.L.find((q) => q.st === "pronto" && q.ocioso > 40); if (p) this.muda(p, b.x, b.z);
  }
}
