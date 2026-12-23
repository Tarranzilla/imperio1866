// Planos combinados: um capitão propõe, um mensageiro leva, a corneta dá a hora. E os pedidos de uma companhia às outras.
// Entre companhias do jogador nada disso vira ordem sozinho: aparece como sugestão, com um botão. O comandante do computador decide por conta própria.
import { sorte } from "./gente.ts";
import type { Mente } from "./mente.ts";
import { arm } from "./sim.ts";
import { planBox } from "./plan.ts";
import { clamp } from "./rng.ts";
import type { Company, Order, Side, Soldier } from "./types.ts";

/** `sugestao`: espera o jogador; `recado`: o mensageiro corre; `espera`: as duas se preparam; `sinal`: a corneta tocou. */
export interface Plano { id: number; lado: Side; /** `fogo`: em vez de carregar, as duas atiram no mesmo alvo. */ k: "juntas" | "flanco" | "fogo"; a: Company; b: Company; tc: Company | null; x: number; z: number; est: "sugestao" | "recado" | "espera" | "sinal" | "fim"; t: number; fim: number; correio: Soldier | null; tentativas: number; oa: Order | null; ob: Order | null; pa: boolean; pb: boolean; saiu: [number, number]; insiste: boolean; /** Sem resposta do jogador, a companhia volta a agir por conta própria a partir daqui. */ solta?: number }
export type Resposta = "juntas" | "deixa" | "sozinha" | "desiste" | "reserva" | "caixa";
/** O que aparece para o jogador responder. Some sozinho quando passa a hora. */
export interface Pedido { id: number; lado: Side; k: "plano" | "espera" | "reserva" | "municao"; c: Company; texto: string; botoes: { r: Resposta; rotulo: string }[]; t: number; fim: number; x: number; z: number; plano?: Plano; quem?: Company; /** A ordem de quem iria ajudar, na hora do pedido: se mudou, o pedido já não vale. */ ordem?: Order }

/** Até onde se ouve a corneta do inimigo, por quanto tempo a defesa se firma, quanto ela ganha de moral e quanto apressa a mira. */
export const OUVE = 110, FIRMA = { s: 28, mor: 18, mira: 0.35, recarga: 0.5 };
/** Fogo cruzado: quanto dura, quanto descansa antes de combinar outro e quanto apressa a mira. */
export const CRUZADO = { s: 30, folga: 8, mira: 0.45 };
/** Segundos entre duas sugestões de fogo cruzado ao jogador, e depois de um "agora não". */
const SUGERE = [45, 120], SUGESTAO = -9;
const FOGO = 1000; // somado ao número da companhia, separa as pausas do fogo cruzado das da carga
/** Segundos que o mensageiro fica diante do capitão. */
const ENTREGA = 2.6;
/** Segundos entre duas cargas combinadas do mesmo exército. */
export const INTERVALO = 150;
/** Descanso, em segundos, entre uma carga combinada e outra. */
export const FOLEGO = 80;
/** Artigo da companhia ou do esquadrão. */
export const art = (c: Company) => (c.cav ? "o" : "a");
/** Quem comanda agora: o capitão, ou o sargento que assumiu. */
export const chefe = (c: Company) => (c.cap && c.cap !== c.men[0] ? "sargento" : "capitão");
const nome = (c: Company) => `${c.name} do ${c.b.short}`, com = (o: Company, c: Company) => `${art(o)} ${o.name}${o.b === c.b ? "" : ` do ${o.b.short}`}`, a = (c: Company) => `${art(c)} ${nome(c)}`, da = (c: Company) => `d${a(c)}`, A = (c: Company) => `${art(c).toUpperCase()} ${nome(c)}`;
export class Planos {
  todos: Plano[] = []; pedidos: Pedido[] = []; /** Até quando os padioleiros e os entregadores atendem primeiro a esta companhia. */ medico = new Map<number, number>(); cartucho = new Map<number, number>(); /** Até quando a companhia cobre o recuo da vizinha. */ cobre = new Map<number, { c: Company; ate: number }>();
  /** Quem ouviu a corneta do inimigo e se firma para receber a carga, e até quando. */ firmes = new Map<number, number>();
  /** Alvo combinado de cada companhia em fogo cruzado. */ private fogo = new Map<number, { tc: Company; ate: number; ordem: Order }>();
  /** Quanto tempo separou as saídas das duas companhias, em cada plano que chegou à carga. */ saidas: number[] = [];
  private M: Mente; private ids = 1; private cartoes = 1; private pausa = new Map<number, number>(); private pediu = new Map<string, number>();
  constructor(M: Mente) { this.M = M; }
  /** Velocidade do jogo na tela: o jogador tem o mesmo tempo real para responder em 1× e em 4×. */ velocidade = 1;
  private prazo(s: number) { return s * Math.max(1, this.velocidade); }
  de(c: Company) { return this.todos.find((p) => p.est !== "fim" && p.est !== "sugestao" && (p.a === c || p.b === c)) ?? null; }
  /** Já combinou a hora: não sai antes do sinal. */
  segura(c: Company) { const p = this.de(c); return !!p && p.k !== "fogo" && this.M.sim.t < (p.solta ?? 1e9) && (p.est !== "recado" || p.a === c); } // a vizinha só espera depois de avisada
  private msg(c: Company, texto: string) { this.M.sim.msg(c.side, texto, c.cx, c.cz); }
  private jogador(lado: Side) { return this.M.sim.player === lado; }

  // ---------- plano ----------
  /** Uma companhia em combate, com fôlego, vê se a vizinha pode ir junto. Uma vez por segundo. */
  pensa(c: Company, nd: number) {
    const S = this.M.sim, t = S.t, K = arm(c); if (c.cav || c.band || c.eng || c.id < 0 || !c.cap || c.cap.rank !== 1 || c.active < 8 || c.stage !== "fight" || c.order.k !== "attack" || nd > K.assault + 34 || nd < 12 || c.sup > 0.55 || !S.fresh(c) || (this.pausa.get(c.id) ?? -1) > t || (this.pausa.get(-1 - c.side) ?? -1) > t || this.todos.some((p) => p.est !== "fim" && ((p.k !== "fogo" && p.lado === c.side) || p.a === c || p.b === c))) return; // uma carga combinada por vez em cada exército
    let q: Company | null = null, bs = 0; for (const o of S.cos) { if (o === c || o.side !== c.side || o.cav || o.band || o.eng || this.nega(o) || this.todos.some((p) => p.est !== "fim" && (p.a === o || p.b === o))) continue; const d = Math.hypot(o.cx - c.cx, o.cz - c.cz); if (d > 95) continue; const v = (o.b === c.b ? 1.5 : 1) * (o.stage === "fight" ? 1.6 : 1) * o.active / (40 + d); if (v > bs) { bs = v; q = o; } } if (!q) return;
    const o = q as Company, tc = S.nearestFoe(c), x = tc?.cx ?? c.tx, z = tc?.cz ?? c.tz, r = Math.atan2(x - c.cx, z - c.cz), lado = (o.cx - c.cx) * Math.cos(r) - (o.cz - c.cz) * Math.sin(r), p: Plano = { id: this.ids++, lado: c.side, k: Math.abs(lado) > 24 || o.role === "flanco" ? "flanco" : "juntas", a: c, b: o, tc, x, z, est: "sugestao", t, fim: t + this.prazo(20), correio: null, tentativas: 0, oa: c.order, ob: null, pa: false, pb: false, saiu: [0, 0], insiste: false };
    this.todos.push(p); if (this.todos.length > 60) this.todos = this.todos.filter((g) => g.est !== "fim"); this.M.conta.propostos++;
    if (this.jogador(c.side)) this.pede({ k: "plano", c, texto: `O ${chefe(c)} ${da(c)} propõe: carregar junto com ${a(o)}, ao toque da corneta.`, botoes: [{ r: "juntas", rotulo: "Combinar" }, { r: "deixa", rotulo: "Agora não" }], fim: t + this.prazo(20), x, z, plano: p }); else this.recado(p);
  }
  /** Fogo cruzado: parada e com o inimigo ao alcance, a companhia combina com a vizinha atirar no mesmo alvo. É o plano de quem tem arma de longo alcance. */
  cruza(c: Company, nd: number) {
    const S = this.M.sim, t = S.t, K = arm(c), livre = (o: Company) => !o.cav && !o.band && !o.eng && o.id >= 0 && !!o.cap && o.active >= 8 && !o.moving && !o.shaky && (o.order.k === "hold" || o.order.k === "attack") && o.sup < 0.6 && o.fire !== "salva"; if (this.jogador(c.side) && (this.pausa.get(SUGESTAO) ?? -1) > t) return; if (nd < K.assault + 14 || nd > K.range * 0.72 || (c.order.k === "attack" && nd < K.assault + 34 && S.fresh(c)) || (this.pausa.get(c.id + FOGO) ?? -1) > t || c.cap?.rank !== 1 || !livre(c) || this.todos.some((p) => p.est !== "fim" && (p.a === c || p.b === c))) return;
    const tc = S.nearestFoe(c); if (!tc || tc.active < 6) return; let q: Company | null = null, bd = 95; for (const o of S.cos) { if (o === c || o.side !== c.side || !livre(o) || o.cd > K.range * 0.75 || this.todos.some((p) => p.est !== "fim" && (p.a === o || p.b === o)) || Math.hypot(o.cx - tc.cx, o.cz - tc.cz) > K.range * 0.7) continue; const d = Math.hypot(o.cx - c.cx, o.cz - c.cz); if (d < bd) { bd = d; q = o; } } if (!q) return;
    const o = q as Company, p: Plano = { id: this.ids++, lado: c.side, k: "fogo", a: c, b: o, tc, x: tc.cx, z: tc.cz, est: "sugestao", t, fim: t + this.prazo(20), correio: null, tentativas: 0, oa: c.order, ob: null, pa: false, pb: false, saiu: [0, 0], insiste: false }; this.todos.push(p); if (this.todos.length > 60) this.todos = this.todos.filter((g) => g.est !== "fim"); this.M.conta.propostos++;
    if (this.jogador(c.side)) this.pausa.set(SUGESTAO, t + this.prazo(SUGERE[0]));
    if (this.jogador(c.side)) this.pede({ k: "plano", c, texto: `O ${chefe(c)} ${da(c)} propõe: fogo cruzado com ${a(o)}, as duas no mesmo alvo.`, botoes: [{ r: "juntas", rotulo: "Combinar" }, { r: "deixa", rotulo: "Agora não" }], fim: t + this.prazo(20), x: tc.cx, z: tc.cz, plano: p }); else this.recado(p);
  }
  /** Em quem esta companhia combinou atirar agora. Ordem nova desfaz o acordo; inimigo bem mais perto que o alvo o suspende. */
  alvo(c: Company): Company | null { const q = this.fogo.get(c.id); return q && q.ate > this.M.sim.t && q.tc.active && q.ordem === c.order && !(c.cd < 45 && Math.hypot(q.tc.cx - c.cx, q.tc.cz - c.cz) > c.cd + 15) ? q.tc : null; }
  /** Número próprio de cada acordo para os sorteios. Não depende de quantos cartões a tela mostrou. */
  private acordo(p: Plano) { return p.a.id * 4096 + p.b.id * 64 + (this.M.sim.t | 0); }
  /** As duas abrem fogo ao mesmo tempo no alvo combinado. */
  private abre(p: Plano) {
    const S = this.M.sim, t = S.t; p.est = "fim"; for (const c of [p.a, p.b]) { this.fogo.set(c.id, { tc: p.tc!, ate: t + CRUZADO.s, ordem: c.order }); this.pausa.set(c.id + FOGO, t + CRUZADO.s + CRUZADO.folga); for (const s of c.men) if (s.st === "ok" && s.act === "aim") s.aimT = Math.min(s.aimT, 0.4 + 0.5 * sorte(s.name, this.acordo(p), 6)); }
    this.pedidos = this.pedidos.filter((q) => q.plano !== p); this.M.conta.cruzados++; S.msg(p.lado, `Fogo cruzado: ${a(p.a)} e ${art(p.b)} ${p.b.name}${p.b.b === p.a.b ? "" : ` do ${p.b.b.short}`} atiram no mesmo alvo`, p.x, p.z);
  }
  /** Por que o vizinho não pode, ou nada se pode. */
  nega(c: Company, fogo = false): string { return this.jogador(c.side) && (c.trench?.want || c.trench?.raze || c.works.length) ? "está na obra que você mandou fazer" : c.active < 8 ? "tem gente de menos" : !c.cap ? "está sem comando" : c.shaky ? "está vacilando" : c.sup > 0.55 ? "está debaixo de fogo" : c.order.k === "charge" ? "já está em carga" : c.order.k === "retreat" ? "está recuando" : c.order.k === "entrench" && c.trench && this.M.sim.ter.done(c.trench) < 0.95 ? "está cavando" : !fogo && !this.M.sim.fresh(c) ? "está sem fôlego" : ""; }
  private recado(p: Plano): boolean {
    const S = this.M.sim, k = p.a.cap; p.est = "recado"; p.t = S.t; p.fim = S.t + 30; p.tentativas++; p.oa = p.a.order; p.ob = p.b.order; let m: Soldier | null = null, bs = -1e9;
    if (k) for (const s of p.a.men) { if (s.st !== "ok" || s.rank || s.off || s.foe || s.help || s.box || s.away || s.gun || s.fin) continue; const v = s.brave * 12 - Math.hypot(s.x - k.x, s.z - k.z) - s.fat * 20 - s.sup * 15; if (v > bs) { bs = v; m = s; } }
    if (!m) { this.acaba(p, 25); return false; } p.correio = m; m.off = { k: "recado", st: "go", x: p.b.cx, z: p.b.cz, bed: -2, t: 0 }; m.act = "idle"; m.rest = 0; this.M.conta.recadosPlano++; return true;
  }
  /** O mensageiro corre até o capitão vizinho, curvado sob fogo. Verdadeiro enquanto está a serviço. */
  corre(s: Soldier, dt: number): boolean {
    const o = s.off!; if (o.st === "on") { s.v = 0; s.act = "idle"; s.pose = 0; s.low = false; if (!s.foe && s.st === "ok" && s.sup < 0.6 && (o.t += dt) < ENTREGA) return true; this.M.sim.camp[s.side].back(s); s.away = true; return false; } // entregou: continência, aponta o alvo e volta
    const S = this.M.sim, p = this.todos.find((q) => q.correio === s && q.est === "recado"), larga = () => { S.camp[s.side].back(s); s.away = true; return false; }; if (!p || s.foe) { if (p) p.correio = null; return larga(); }
    const k = p.b.cap?.st === "ok" ? p.b.cap : null, x = k?.x ?? p.b.cx, z = k?.z ?? p.b.cz; if (Math.hypot(x - s.x, z - s.z) < 3.4) { this.chegou(p, s); if (!s.off) return false; o.st = "on"; o.t = 0; s.v = 0; if (k) s.face = Math.atan2(k.x - s.x, k.z - s.z); return true; }
    s.thinkT -= dt; if (s.thinkT <= 0) { s.thinkT = 0.4; S.via(s, x, z); s.low = S.ter.dig[S.ter.idx(s.x, s.z)] < -0.4; s.pose = s.low ? 1 : 0; s.pace = 4.1 * (0.92 + 0.16 * s.brave); } s.act = "idle"; S.walk(s, dt); return true;
  }
  private chegou(p: Plano, s: Soldier) {
    this.M.gente.anota(s, "recado"); if (p.a.order !== p.oa || p.b.order !== p.ob) { this.acaba(p, 30); return; } // alguém recebeu ordem nova enquanto ele corria
    const S = this.M.sim, nao = this.nega(p.b, p.k === "fogo"); p.correio = null; this.M.gente.gesto(s, "aponta", { x: p.x, z: p.z }, 2.5); if (nao) { this.msg(p.b, `${A(p.b)} não pode ${p.k === "fogo" ? "atirar junto" : "ir"} com ${com(p.a, p.b)}: ${nao}`); this.acaba(p, 35); return; }
    p.est = "espera"; p.t = S.t; const paz = p.a.cap ? this.M.gente.de(p.a.cap).jeito.paciente : 0.5; p.fim = S.t + 22 + 24 * paz; if (p.k === "fogo") { p.fim = S.t + 10; p.oa = p.a.order; p.ob = p.b.order; return; } this.msg(p.b, `${A(p.b)} vai com ${com(p.a, p.b)}: espera o toque`);
    if (p.b.stage !== "fight" || p.b.order.k !== "attack" || p.b.cd > 130) { const a = Math.atan2(p.x - p.a.cx, p.z - p.a.cz), l = Math.sign((p.b.cx - p.a.cx) * Math.cos(a) - (p.b.cz - p.a.cz) * Math.sin(a)) || 1, e = p.k === "flanco" ? 34 : 16, vx = p.x + Math.cos(a) * l * e - Math.sin(a) * 26, vz = p.z - Math.sin(a) * l * e - Math.cos(a) * 26; S.order(p.b, "attack", p.x, p.z, { tc: p.tc, form: "atiradores", role: p.k === "flanco" ? "flanco" : "fixar", via: Math.hypot(vx - p.b.cx, vz - p.b.cz) > 25 ? { x: clamp(vx, 8, 504), z: clamp(vz, 8, 376) } : null }); }
    p.oa = p.a.order; p.ob = p.b.order;
  }
  private pronta(c: Company, p: Plano) { const d = Math.min(c.cd, Math.hypot(c.cx - p.x, c.cz - p.z)); return d < Math.min(arm(c).assault + 22, 50) && c.sup < 0.62; }
  private acaba(p: Plano, pausa: number, outra = pausa * 0.5) { const t = this.M.sim.t; if (p.correio?.off?.k === "recado") { this.M.sim.camp[p.lado].back(p.correio); p.correio.away = true; } p.correio = null; p.est = "fim"; const k = p.k === "fogo" ? FOGO : 0; for (const [i, s] of [[p.a.id + k, pausa], [p.b.id + k, outra]]) this.pausa.set(i, Math.max(this.pausa.get(i) ?? 0, t + s)); this.pedidos = this.pedidos.filter((q) => q.plano !== p); }
  /** Uma vez a cada quarto de segundo. */
  tick() {
    const S = this.M.sim, t = S.t; if (this.pedidos.length) this.pedidos = this.pedidos.filter((q) => t < q.fim && q.c.active > 0 && (!q.quem || (q.quem.order === q.ordem && !q.quem.queue.length && !this.nega(q.quem, true))));
    for (const p of this.todos) {
      if (p.est === "fim") continue; if (p.k !== "fogo" && p.tc && !p.tc.active) { const n = S.nearestFoe(p.a); if (n && Math.hypot(n.cx - p.x, n.cz - p.z) < 45) p.tc = n; else { if (p.est !== "sugestao" && p.est !== "recado") this.msg(p.a, `Carga combinada desfeita: o alvo já caiu`); this.acaba(p, 20); continue; } }
      const vivas = p.a.active >= 5 && p.b.active >= 5; if (p.est === "sugestao") { if (t > p.fim || !vivas || p.a.order !== p.oa) this.acaba(p, 45, 45); continue; }
      if (p.est === "sinal" && vivas && p.a.order === p.oa && p.b.order === p.ob) { if (t < p.t + 0.7) continue; const x = p.tc?.active ? p.tc.cx : p.x, z = p.tc?.active ? p.tc.cz : p.z, tc = p.tc?.active ? p.tc : null; for (const c of [p.a, p.b]) if (c.active > 4) { S.order(c, "charge", x, z, { tc, role: c.role }); for (const s of c.men) if (s.st === "ok" && !s.off) s.thinkT = 1.1 * (1 - s.brave) + 0.4 * sorte(s.name, this.acordo(p), 5); } p.saiu = [t, t]; p.est = "fim"; this.pausa.set(-1 - p.lado, t + INTERVALO); this.pausa.set(p.a.id, t + FOLEGO); this.pausa.set(p.b.id, t + FOLEGO); this.M.conta.cargasJuntas++; this.conferir.push({ p, t }); continue; }
      if (!vivas) { this.acaba(p, 30); continue; } if (p.a.order !== p.oa || p.b.order !== p.ob) { if (p.est !== "recado") { const c = p.a.order !== p.oa ? p.a : p.b, k = c.order.k; this.msg(p.a, `Plano desfeito: ${a(c)} ${k === "retreat" ? "recuou" : k === "hold" ? "parou" : "recebeu outra ordem"}`); } this.acaba(p, 30); continue; } // a ordem de quem comanda vale mais que o combinado
      if (p.est === "recado") {
        const m = p.correio; if (m && m.st === "ok" && t < p.fim) continue; if (m && m.st !== "ok") { this.M.conta.recadosPerdidos++; this.msg(p.a, `Caiu o mensageiro ${da(p.a)}: o recado não chegou`); } else if (m) { S.camp[p.lado].back(m); m.away = true; } p.correio = null;
        if (p.tentativas < 2 && p.a.sup < 0.5) this.recado(p); else this.acaba(p, 30); continue;
      }
      if (p.k === "fogo") { if (!p.tc?.active || t > p.fim + 6) this.acaba(p, 20); else if ((p.a.loaded > 0.6 && p.b.loaded > 0.6) || t > p.fim) this.abre(p); continue; }
      if (p.tc && p.tc.active && S.seen(p.tc, p.lado, 10)) { p.x = p.tc.cx; p.z = p.tc.cz; } p.pa = this.pronta(p.a, p); p.pb = this.pronta(p.b, p);
      if (p.pa && p.pb && t < (p.solta ?? 1e9)) { p.est = "sinal"; p.t = t; this.ouvem(p); this.pedidos = this.pedidos.filter((q) => q.plano !== p); S.events.push({ k: "horn", side: p.lado, x: p.a.cap?.x ?? p.a.cx, z: p.a.cap?.z ?? p.a.cz }); S.msg(p.lado, `Toque de carga: ${a(p.a)} e ${art(p.b)} ${p.b.name}${p.b.b === p.a.b ? "" : ` do ${p.b.b.short}`} saem juntas`, p.x, p.z); continue; }
      if (t < p.fim) continue; const pronta = p.pa ? p.a : p.pb ? p.b : null, falta = p.pa ? p.b : p.a;
      if (this.jogador(p.lado) && !p.insiste && pronta) { p.insiste = true; p.solta = t + 20; p.fim = t + this.prazo(20); this.pede({ k: "espera", c: pronta, texto: `${A(falta)} ainda não está em posição. ${A(pronta)} espera ou vai sozinha?`, botoes: [{ r: "sozinha", rotulo: "Carregar já" }, { r: "desiste", rotulo: "Desistir" }], fim: t + this.prazo(20), x: p.x, z: p.z, plano: p }); continue; }
      if (p.est === "espera") this.msg(pronta ?? p.a, pronta ? `${A(pronta)} cansou de esperar ${da(falta)}` : `Carga combinada desfeita: nem ${a(p.a)} nem ${art(p.b)} ${p.b.name} chegaram à posição`); this.acaba(p, 40);
    }
    if (this.conferir.length) this.conferir = this.conferir.filter((q) => { const L = [q.p.a, q.p.b]; L.forEach((c, i) => { if (q.p.saiu[i] === q.t && c.men.filter((s) => s.st === "ok" && s.v > 1.5).length > c.active * 0.4) q.p.saiu[i] = t; }); if (q.p.saiu[0] > q.t && q.p.saiu[1] > q.t) { this.saidas.push(Math.abs(q.p.saiu[0] - q.p.saiu[1])); return false; } return t - q.t < 12; });
  }
  private conferir: { p: Plano; t: number }[] = [];

  // ---------- pedidos de companhia ----------
  private pede(o: Omit<Pedido, "id" | "lado" | "t">) { this.pedidos.push({ ...o, texto: o.texto.replace(/\.\.$/, "."), id: this.cartoes++, lado: o.c.side, t: this.M.sim.t }); if (this.pedidos.length > 6) this.pedidos.shift(); }
  private vez(c: Company, k: string, s: number) { const q = `${c.id}${k}`, t = this.M.sim.t; if ((this.pediu.get(q) ?? -999) > t - s) return false; this.pediu.set(q, t); return true; }
  /** O que falta a esta companhia agora. O pedido muda a prioridade de quem já trabalha; nunca cria ninguém. Uma vez por segundo. */
  precisa(c: Company) {
    const S = this.M.sim, t = S.t, eu = this.jogador(c.side); if (c.id < 0 || c.active < 3) return;
    let caidos = 0; for (const s of c.men) if (s.st === "down" && !s.carrier && !s.crawl) caidos++; if (caidos >= 3 && c.cd > 40 && this.vez(c, "med", 60)) { this.medico.set(c.id, t + 45); this.M.conta.pedidos++; if (eu) this.msg(c, `${A(c)} pede padioleiros: ${caidos} caídos`); }
    if (c.band) return; let n = 0; for (const s of c.men) if (s.st === "ok") n += s.ammo; if (n / c.active < 6 && this.vez(c, "tiro", 60)) {
      this.cartucho.set(c.id, t + 50); this.M.conta.pedidos++; const sp = S.supply[c.side], caixa = sp.boxes.some((b) => Math.hypot(b.x - c.cx, b.z - c.cz) < 55); if (eu && !caixa && c.cd > 25) this.pede({ k: "municao", c, texto: `${A(c)} está quase sem cartuchos e não há caixa por perto.`, botoes: [{ r: "caixa", rotulo: "Mandar uma caixa" }], fim: t + this.prazo(40), x: c.cx, z: c.cz }); else if (eu) this.msg(c, `${A(c)} pede cartuchos`);
    }
    if (c.cd < 110 && !c.up && c.order.k !== "charge" && c.order.k !== "retreat" && (c.shaky || (c.ratio < 0.65 && c.active < c.n0 * 0.7)) && (this.pediu.get(`${c.b.id}b`) ?? -999) < t - 45 && this.vez(c, "res", 90)) {
      let q: Company | null = null, bd = 190; for (const o of S.cos) { if (o === c || o.side !== c.side || o.band || o.eng || o.up || o.active < 8 || o.cd < 130 || o.sup > 0.15 || o.shaky || o.cav || (this.pediu.get(`${o.id}ajuda`) ?? -999) > t - 150 || o.trench?.want || (o.order.k !== "hold" && o.role !== "reserva") || o.moving || this.de(o) || (o.trench && S.objs.some((g) => g.owner === o.side && Math.hypot(g.x - o.cx, g.z - o.cz) < 30))) continue; const d = Math.hypot(o.cx - c.cx, o.cz - c.cz) - (o.role === "reserva" ? 60 : 0); if (d < bd) { bd = d; q = o; } } if (!q) return; this.pediu.set(`${c.b.id}b`, t); this.pediu.set(`${(q as Company).id}ajuda`, t); // um pedido por batalhão de cada vez, e sem repetir a mesma companhia
      this.M.conta.pedidos++; if (eu) this.pede({ k: "reserva", c, quem: q, ordem: (q as Company).order, texto: `${A(c)} não aguenta e pede ajuda: ${a(q)} está livre.`, botoes: [{ r: "reserva", rotulo: `Mandar ${art(q)} ${(q as Company).name}` }], fim: t + this.prazo(30), x: c.cx, z: c.cz }); else this.reforca(q, c);
    }
  }
  private reforca(q: Company, c: Company) { this.M.conta.reservas++; const S = this.M.sim; S.dropWorks(q); q.queue = []; S.order(q, "attack", c.cd < 400 ? c.tx : c.cx, c.cd < 400 ? c.tz : c.cz, { tc: S.nearestFoe(c), form: "atiradores", role: "fixar" }); this.msg(q, `${A(q)} vai em socorro ${da(c)}`); }
  /** A companhia que recua chama a vizinha para cobri-la: por alguns segundos, ela atira mais depressa e em quem persegue. */
  recuo(c: Company) { const S = this.M.sim; if (c.id < 0 || c.band || c.up || c.cd > 150) return; for (const q of this.cobre.values()) if (q.c === c && q.ate > S.t) return; let q: Company | null = null, bd = 100; for (const o of S.cos) { if (o === c || o.side !== c.side || o.band || o.active < 5 || o.cd > 190 || o.order.k === "charge" || o.order.k === "retreat") continue; const d = Math.hypot(o.cx - c.cx, o.cz - c.cz); if (d < bd) { bd = d; q = o; } } if (!q) return; this.cobre.set((q as Company).id, { c, ate: S.t + 18 }); this.M.conta.coberturas++; this.msg(q, `${A(q)} cobre o recuo ${da(c)}`); }
  /** A corneta não é segredo: do outro lado, quem está diante da carga e quem pode ajudá-lo ouvem também. Firmam-se, apressam o fogo e atiram em quem vem. */
  private ouvem(p: Plano) {
    const S = this.M.sim; let n = 0; for (const c of S.cos) { if (c.side === p.lado || c.band || c.active < 4 || c.order.k === "charge" || c.order.k === "retreat" || c.shaky || Math.hypot(c.cx - p.x, c.cz - p.z) > OUVE) continue; this.firmes.set(c.id, S.t + FIRMA.s); n++; for (const s of c.men) if (s.st === "ok") { s.mor = Math.min(100, s.mor + FIRMA.mor); s.sup *= 0.6; if (s.rest > 0) { s.rest = 0; if (s.act === "rest") s.act = "idle"; } } }
    if (n) { this.M.conta.firmes += n; S.msg((1 - p.lado) as Side, `Corneta inimiga: ${n > 1 ? `${n} companhias se firmam` : "a companhia se firma"} para receber a carga`, p.x, p.z); }
  }
  /** Quanto a mira encurta para quem cobre um recuo ou espera uma carga. */
  pressa(c: Company) { const t = this.M.sim.t, q = this.cobre.get(c.id); return (this.firmes.get(c.id) ?? -1) > t ? FIRMA.mira : (q && q.ate > t) ? 0.6 : this.alvo(c) ? CRUZADO.mira : 1; }
  /** Quanto carrega mais depressa quem se firmou. */
  ritmo(c: Company) { return (this.firmes.get(c.id) ?? -1) > this.M.sim.t ? 1 / FIRMA.recarga : 1; }
  /** O jogador apertou um botão. */
  responde(id: number, r: Resposta): string {
    const S = this.M.sim, q = this.pedidos.find((p) => p.id === id); if (!q) return ""; this.pedidos = this.pedidos.filter((p) => p !== q); const p = q.plano;
    if (r === "juntas" && p?.est === "sugestao") { if (p.a.order !== p.oa) { this.acaba(p, 45); return `${A(p.a)} já tem outra ordem`; } const nao = this.nega(p.b, p.k === "fogo"); if (nao) { this.acaba(p, 20); return `${A(p.b)} não pode: ${nao}`; } return this.recado(p) ? "" : `${A(p.a)} não tem quem leve o recado agora`; }
    if (r === "deixa" && p) { this.acaba(p, 90, 90); if (p.k === "fogo") this.pausa.set(SUGESTAO, S.t + this.prazo(SUGERE[1])); } else if (r === "desiste" && p) this.acaba(p, 60);
    else if (r === "sozinha" && p && p.est === "espera") { const { tc, x, z } = p, vai = q.c; this.acaba(p, 60); S.order(vai, "charge", tc?.active ? tc.cx : x, tc?.active ? tc.cz : z, { tc, role: vai.role }); }
    else if (r === "reserva" && q.quem) { const nao = this.nega(q.quem, true); if (q.quem.order !== q.ordem || q.quem.queue.length) return `${A(q.quem)} já tem outra ordem`; if (nao) return `${A(q.quem)} não pode: ${nao}`; this.reforca(q.quem, q.c); }
    else if (r === "caixa") { const c = q.c, a = c.cd < 400 ? Math.atan2(c.cx - c.tx, c.cz - c.tz) : c.h + Math.PI; for (const d of [10, 16, 7, 22]) for (const e of [0, 0.6, -0.6]) if (S.supply[c.side].place(planBox(S, c.side, c.cx + Math.sin(a + e) * d, c.cz + Math.cos(a + e) * d))) return ""; return "Não há lugar para a caixa ali perto"; }
    return "";
  }
}
