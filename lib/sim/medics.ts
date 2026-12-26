import { D, NC, ND, NW, HOSPITAL, W } from "./terrain.ts";
import { clamp, hypot } from "./rng.ts";
import type { Mapa } from "./terrain.ts";
import { BAIXA, LEITO } from "./feridas.ts";
import { Postos } from "./postos.ts";
import type { Posto } from "./postos.ts";
import { VOLTA } from "./retirada.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier, Team } from "./types.ts";

/** Duplas no começo e no máximo, por lado. */
export const TEAMS = 12, MAX_DUPLAS = 24; const COLS = 11;

/** Metros de vantagem na fila, por gravidade: primeiro quem corre mais risco e ainda dá tempo de salvar. */
const PRIMEIRO = [0, -25, 10, 35] as const;
/** Homens de reserva por lado para repor padioleiros mortos. */
export const RESERVE = 10;
/** Corpo de Saúde: duplas de padioleiros que buscam os caídos e os levam ao hospital. Não combatem, mas são atingidos como qualquer um.
 *  Cada dupla mede o perigo (inimigos que enxergam o lugar, balas e estouros por perto) antes de sair e a cada meio segundo no caminho:
 *  com perigo demais nem vai; surpreendida, corre para um abrigo, deita e espera; se não acalma, desiste e deixa aquele ferido para depois. */
export class MedCorps {
  side: Side; c: Company; teams: Team[] = []; beds: (Soldier | null)[] = []; readonly postos: Postos; /** Homens que ainda não foram chamados: padioleiros a mais e enfermeiros. */ vagas: Soldier[] = []; /** Muito graves salvos que não voltam a combater. */ baixas = 0; returned = 0; lost = 0; refused = 0; hid = 0; reserve = RESERVE; private later = new Map<Soldier, number>(); private fillT = 40; private wailT = -99;
  private sim: Sim; casa: Mapa; private clock = 0; private back = 0; private backT = 0;

  constructor(sim: Sim, side: Side, c: Company) {
    this.sim = sim; this.side = side; this.c = c; this.postos = new Postos(sim, side, this); const h = HOSPITAL[side]; this.casa = sim.ter.mapa(h.x, h.z, this.side);
    for (let i = 0; i < TEAMS; i++) this.dupla(c.men[i * 2], c.men[i * 2 + 1]);
    for (const t of this.teams) { const p = this.base(t); t.a.x = t.a.px = p.x; t.a.z = t.a.pz = p.z; t.b.x = t.b.px = p.x; t.b.z = t.b.pz = p.z + (side ? -2 : 2); }
  }
  private dupla(a: Soldier, b: Soldier) { const i = this.teams.length; this.teams.push({ id: i, a, b, st: "wait", hideT: 0, look: (i % 12) * 0.04, risk: 0, nerve: 0.75 + ((i * 0.618) % 1) * 0.6, w: null, flow: null, t: 0, still: false, fx: 0, fz: 0 }); }
  /** Duplas inteiras em serviço. */
  get vivas() { return this.teams.reduce((n, t) => n + +(t.a.st === "ok" && t.b.st === "ok"), 0); }
  /** Mais uma dupla, que sai do hospital: refaz a que se perdeu ou, se estão todas de pé, cria outra. Falso no limite. */
  cria(): boolean {
    const fora = (m: Soldier) => m.st === "dead" || m.st === "gone", t = this.teams.find((q) => fora(q.a) && fora(q.b)) ?? this.teams.find((q) => fora(q.a) || fora(q.b)), h = HOSPITAL[this.side], f = this.side ? 1 : -1;
    if (t) { for (const m of [t.a, t.b]) if (fora(m)) this.apronta(m, h.x + (t.id % 5) - 2, h.z + f * 3); t.still = false; return true; }
    if (this.teams.length >= MAX_DUPLAS) return false; const a = this.vagas.shift(), b = this.vagas.shift(); if (!a || !b) return false; const n = this.teams.length; for (const m of [a, b]) this.apronta(m, h.x + (n % 5) - 2, h.z + f * (m === a ? 4 : 2)); this.dupla(a, b); return true;
  }
  /** Um enfermeiro para um posto; os que já serviram e morreram dão lugar a outros. */
  enfermeiro(): Soldier | null { const h = HOSPITAL[this.side], f = this.side ? 1 : -1; let m = this.vagas.pop(); if (!m) { const nas = new Set([...this.teams.flatMap((t) => [t.a, t.b]), ...this.postos.L.flatMap((p) => p.enf)]); m = this.c.men.find((q) => (q.st === "dead" || q.st === "gone") && !nas.has(q)); } if (!m) return null; this.apronta(m, h.x + (m.id % 5) - 2, h.z + f * 3); return m; }
  /** Outro homem, pronto para o serviço, em (x, z). */
  private apronta(m: Soldier, x: number, z: number) {
    const S = this.sim; if (m.st === "dead") S.bury(m); else if (m.st === "gone" && (m.gib || m.grav)) S.recruta(m); for (const o of S.men) { if (o.target === m) o.target = null; if (o.foe === m) o.foe = null; if (o.help === m) o.help = null; if (o.fin === m) o.fin = null; }
    Object.assign(m, { x, z, px: x, pz: z, gx: x, gz: z, bleed: 0, lift: 0, carrier: null, helper: null, help: null, target: null, fin: null, hitT: -99, spotT: -99, fireT: -99, run: 0, v: 0, face: this.side ? 0 : Math.PI, pface: this.side ? 0 : Math.PI, low: false }); S.discharge(m); m.hp = 1; m.scar = m.hurt = m.tours = 0;
  }
  get waiting() { let n = 0; for (const s of this.sim.men) if (s.side === this.side && s.st === "down" && !s.carrier && !s.anda) n++; return n; }
  /** Feridos que voltam por suas pernas ou com um amigo. */
  get walking() { let n = 0; for (const s of this.sim.men) if (s.side === this.side && s.st === "down" && s.anda) n++; return n; }
  get onWay() { return this.teams.filter((t) => t.w).length; }
  get inBed() { return this.beds.filter(Boolean).length; }
  /** Todos os que estão em esteiras, no hospital e nos postos. */
  *deitados(): Iterable<Soldier> { for (const w of this.beds) if (w) yield w; for (const p of this.postos.L) for (const w of p.camas) if (w) yield w; }

  // ---------- para onde vai cada ferido ----------
  /** O posto que lhe cabe, ou nulo: hospital. O muito grave já estancado só serve ao hospital. */
  destino(w: Soldier): Posto | null {
    if (w.posto) { if (this.postos.aceita(w.posto) && this.postos.vaga(w.posto, w) >= 0) return w.posto; w.posto = null; /* fechou ou lotou */ } if (w.trat === 2 || !this.postos.L.length) return null;
    const p = this.perto(w); if (p) { w.posto = p; if (this.postos.guarda(p, w)) p.vem++; } return p;
  }
  /** O posto com lugar mais à mão, se poupa caminho em vez do hospital. Não guarda esteira. */
  perto(w: Soldier): Posto | null { const h = HOSPITAL[this.side]; let b: Posto | null = null, bd = hypot(h.x - w.x, h.z - w.z) - 20; if (w.trat === 2) return null; for (const p of this.postos.L) { if (p.perigo || !this.postos.aceita(p) || this.postos.livres(p) <= 0) continue; const d = hypot(p.x - w.x, p.z - w.z); if (d < bd) { bd = d; b = p; } } return b; }
  /** A esteira de `w`, onde quer que ele vá. */
  leito(w: Soldier) { const p = w.posto; if (p) { const i = this.postos.vaga(p, w); if (i >= 0) return this.postos.cama(p, i); } return this.bed(this.free(w)); }
  /** O caminho de `w` até o seu leito, para o desenho. */
  rota(w: Soldier | null) { return (w?.posto?.flow ?? this.casa).todo(); }

  /** Onde a dupla espera: atrás dos postos, repartida por eles, ou diante do hospital. */
  private base(t: Team): { x: number; z: number; flow: Mapa } {
    const P = this.postos.prontos, f = this.side ? 1 : -1, n = P.length || 1, q = P.length ? P[t.id % n] : null, p = q && !q.perigo && !(t.foge! > this.sim.t) ? q : null, b = p ?? HOSPITAL[this.side], k = Math.floor(t.id / n), l = Math.ceil(this.teams.length / n), cols = Math.min(p ? 4 : 12, l), row = Math.floor(k / cols);
    return { x: clamp(b.x + ((k % cols) - (cols - 1) / 2) * 2.8, 3, W - 3), z: clamp(b.z + f * (p ? -7 - row * 3.4 : 10 + row * 3.4), 3, D - 3), flow: p?.flow ?? this.casa };
  }
  bed(i: number) { const h = HOSPITAL[this.side]; return { x: h.x + ((i % COLS) - (COLS - 1) / 2) * 1.7, z: clamp(h.z + (this.side ? -1 : 1) * (Math.floor(i / COLS) * 2.7 - 4), 4, D - 4) }; }

  /** O caminho do hospital por inteiro, para o desenho. */
  get home() { return this.casa.todo(); }
  refresh() { const h = HOSPITAL[this.side]; this.casa = this.sim.ter.mapa(h.x, h.z, this.side); this.postos.refaz(); }
  private drop(t: Team) { t.still = false; if (t.w) { t.w.carrier = null; t.w.lift = 0; } t.w = null; t.flow = null; t.st = "wait"; t.t = 0; t.hideT = 0; t.a.low = t.b.low = false; t.a.act = t.b.act = "idle"; }
  private lead(t: Team, x: number, z: number, flow: Mapa | null, pace: number, dt: number, far = 9) {
    const a = t.a, b = t.b, d = hypot(x - a.x, z - a.z); let gx = x, gz = z;
    if (flow && d > far) {
      let i = clamp((a.z / NC) | 0, 0, ND - 1) * NW + clamp((a.x / NC) | 0, 0, NW - 1);
      let k = 0; for (; k < 2; k++) { const n = flow.de(i); if (n < 0) break; i = n; }
      if (k) { const p = this.sim.ter.pull((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2); gx = p.x; gz = p.z; } // fim da rota: vai direto, o ferido pode ter se arrastado
    }
    a.gx = gx; a.gz = gz; a.pace = b.pace = pace; const low = t.st !== "carry" && (t.risk > 0.35 || a.sup > 0.12); a.low = b.low = low; a.pose = b.pose = low ? 1 : 0;
    const gap = hypot(a.x - b.x, a.z - b.z), leva = t.st === "carry" || t.st === "go"; if (gap > 3.2) a.pace *= 0.45; // não deixa o de trás
    if (leva && gap > 4) { a.gx = a.x; a.gz = a.z; } // separados a caminho do ferido ou com ele: espera o outro
    t.longe = leva && gap > 3.2 ? (t.longe ?? 0) + dt : 0;
    const S = this.sim, w = t.w, junto = t.st === "go" && w && S.wild.alight && hypot(w.x - a.x, w.z - a.z) < 8 && a.burn < 0.2 && S.wild.warmth(w.x, w.z) <= 0.2; this.sim.walk(a, dt, !!junto); // chega ao ferido mesmo perto das chamas, se dá para ficar ali
    b.gx = a.x - Math.sin(a.face) * 2.1; b.gz = a.z - Math.cos(a.face) * 2.1; if (leva && gap > 4) { b.gx = a.x; b.gz = a.z; } b.pace = pace * (gap > 2.4 ? 1.35 : 1); this.sim.walk(b, dt, leva); // em serviço, quem escolhe o caminho em volta do fogo é só o da frente
    return d;
  }

  tick(dt: number) {
    const S = this.sim; this.clock -= dt; this.backT -= dt;
    if (this.clock <= 0) { this.clock = 0.5; this.assign(); }
    this.postos.tick(dt);
    for (const t of this.teams) {
      const { a, b, w } = t;
      for (const m of [a, b]) if (m.st === "ok") { m.sup = Math.max(0, m.sup - dt * (m.pose === 2 ? 0.13 : 0.09)); m.hp = Math.min(1, m.hp + dt * 0.004); }
      if (a.st !== "ok" || b.st !== "ok") { if (w) this.drop(t); for (const m of [a, b]) if (m.st === "ok") this.alone(t, m, dt); continue; } // dupla desfeita não carrega ninguém
      if ((t.look -= dt) <= 0) { t.look = 0.5; t.risk = this.risk(a.x, a.z); if (t.st !== "wait") this.wary(t); else if (this.danger(a.x, a.z, 32)) { t.foge = S.t + 20; t.t = 0; t.still = false; } } // à espera, com o inimigo a chegar: recuam para o hospital
      if (w && w.st !== "down" && !(t.st !== "carry" && this.espera(w))) { this.drop(t); continue; }
      if (t.st === "wait" && t.t > 0) { t.t -= dt; for (const m of [a, b]) { m.v = 0; m.act = "idle"; } continue; } // pousam a padiola e tomam fôlego
      if (t.st === "wait" && hypot(a.x - b.x, a.z - b.z) > 12) { t.still = false; this.alone(t, a, dt); this.alone(t, b, dt); continue; } // par recém-refeito: cada um vai por si até onde a dupla espera
      if (t.st === "wait") { // chegou perto, fica: só volta a andar se a vaga mudar de lugar
        const p = this.base(t), d = hypot(p.x - a.x, p.z - a.z); if (t.still ? d < 4 : d < 0.7 || (d < 3 && a.v < 0.3)) { t.still = true; a.v = b.v = 0; const duck = Math.max(a.sup, b.sup) > 0.25; a.act = b.act = duck ? "cower" : "idle"; a.pose = b.pose = duck ? 2 : 0; } else { t.still = false; this.lead(t, p.x, p.z, p.flow, t.foge! > S.t ? 4.4 : 2.3, dt, 24); } }
      else if (t.st === "go" && w) {
        if (hypot(w.x - t.fx, w.z - t.fz) > 8) this.aim(t, w); // o ferido se arrastou: refaz o caminho
        if (this.danger(a.x, a.z, 8)) { this.drop(t); continue; }
        if (t.longe! > 25 || (t.t = a.v < 0.2 ? t.t + dt : 0) > 5) { this.quit(t); continue; } // o outro não vem, ou o fogo no capim fecha a passagem
        if (this.lead(t, w.x, w.z, t.flow, 3.9, dt) < 1.5) { if (w.st === "evac") this.postos.entrega(w); t.st = "load"; t.t = w.helper?.act === "drag" ? 6.5 : 3; } // das mãos de quem o arrasta: espera que o pouse
      } else if (t.st === "hide") {
        t.hideT += dt; const d = hypot(t.fx - a.x, t.fz - a.z); if (d > 0.8 && t.hideT < 7 && !t.still) { this.lead(t, t.fx, t.fz, null, 4.3, dt); }
        else { t.still = true; for (const m of [a, b]) { m.v = 0; m.act = "cower"; m.pose = S.ter.dig[S.ter.idx(m.x, m.z)] < -0.5 ? 1 : 2; } }
      } else if (t.st === "load" && w) {
        for (const m of [a, b]) { m.v = 0; m.pose = 1; m.act = "treat"; m.face = Math.atan2(w.x - m.x, w.z - m.z); }
        if (w.helper?.act === "drag") { w.helper.help = null; w.helper.act = "idle"; w.helper = null; } // chegou a padiola: o camarada o solta
        if (hypot(w.x - a.x, w.z - a.z) > 3) { t.st = "go"; t.t = 0; this.aim(t, w); continue; } // afastou-se: vão até ele
        S.retirada.derruba(w); t.t -= dt; w.stab = true; if (t.t <= 0) { if (w.helper) { w.helper.help = null; w.helper.act = "idle"; w.helper = null; } t.st = "carry"; }
      } else if (t.st === "carry" && w) {
        const P = this.destino(w), p = this.leito(w), d = this.lead(t, p.x, p.z, P?.flow ?? this.casa, t.risk > 0.4 || a.sup > 0.2 ? 3.5 : 2.9, dt, 20); /* sob fogo, aperta o passo */ a.act = b.act = "carry";
        if (t.longe! > 8) { this.quit(t); continue; } // o outro ficou preso: pousam o ferido, e outra dupla o busca
        w.x = (a.x + b.x) / 2; w.z = (a.z + b.z) / 2; w.face = Math.atan2(b.x - a.x, b.z - a.z); w.lift = Math.min(0.66, w.lift + dt * 1.5);
        if (d < 1.2 && this.admit(w)) { t.w = null; this.drop(t); t.t = 4.5; }
      }
    }
    for (let i = 0; i < this.beds.length; i++) {
      const w = this.beds[i]; if (!w) continue; w.recT -= dt; if (w.recT > 0) continue;
      this.beds[i] = null; if (w.gib || (w.grav === 3 && S.rng.next() < BAIXA)) { w.st = "gone"; w.trat = 0; this.baixas++; continue; } // vive, mas não volta a combater
      S.discharge(w); this.returned++; this.back++;
    }
    if (this.back && this.backT <= 0) { const h = HOSPITAL[this.side]; S.msg(this.side, this.back > 1 ? `${this.back} recuperados deixam o hospital` : "Um recuperado deixa o hospital", h.x, h.z); this.back = 0; this.backT = 20; }
  }
  /** Perigo em (x, z): soma dos inimigos conhecidos que enxergam o lugar, pesados pela distância. Perto de 1, dois ou três atiradores a meio alcance. */
  private risk(x: number, z: number, height = 1.15): number {
    const S = this.sim, T = S.ter, L: { e: Soldier; d: number }[] = []; for (const e of S.known[this.side]) { if (e.st !== "ok") continue; const d = hypot(e.x - x, e.z - z); if (d < 130) L.push({ e, d }); }
    if (!L.length) return S.wild.alight ? S.wild.warmth(x, z) * 3 : 0; L.sort((a, b) => a.d - b.d); let v = 0; const n = Math.min(6, L.length), y = T.at(x, z); for (let i = 0; i < n; i++) { const { e, d } = L[i]; v += (d < 18 ? 1.2 : 1 - d / 140) * T.vis(e.x, e.z, T.at(e.x, e.z) + 1.4, x, z, y, height); }
    return v * (0.5 + 0.5 * Math.min(2, L.length / 6)) * (0.55 + 0.45 * S.light) + (S.wild.alight ? S.wild.warmth(x, z) * 3 : 0); // de noite atira-se pior
  }
  /** Reavalia no caminho: esconder-se, seguir ou desistir. */
  private wary(t: Team) {
    const { a, b, w } = t, sup = Math.max(a.sup, b.sup), T = this.sim.t, hurt = Math.min(T - a.hitT, T - b.hitT) < 3;
    if (t.st === "carry") return; // com o ferido na padiola, a saída é chegar
    if (t.st === "hide") {
      const calm = sup < 0.12 && !hurt && w && (w.st === "down" || this.espera(w)) && this.risk(w.x, w.z, 0.6) < t.nerve; if (t.hideT > 4 && calm) { t.st = "go"; t.hideT = 0; t.still = false; a.act = b.act = "idle"; this.aim(t, w!); } else if (t.hideT > 18 || !w) this.quit(t); return;
    }
    if (t.risk > t.nerve * 1.5 || sup > 0.42 || hurt) this.cover(t);
    else if (t.st === "go" && w && hypot(w.x - a.x, w.z - a.z) > 10 && this.risk(w.x, w.z, 0.6) > t.nerve * 1.5) this.quit(t); // o lugar piorou enquanto vinham
  }
  /** Desiste deste ferido por um tempo e recua. */
  private quit(t: Team) { if (t.w) this.later.set(t.w, this.sim.t + 25); this.refused++; this.drop(t); }
  /** Abrigo mais à mão: vala, dobra do terreno ou o que tape a vista do inimigo. */
  private cover(t: Team) {
    const S = this.sim, T = S.ter, a = t.a, h = HOSPITAL[this.side]; let b = 1e9, bx = a.x, bz = a.z; const hd = hypot(h.x - a.x, h.z - a.z);
    for (let k = 0; k < 28; k++) { const g = (k / 14) * Math.PI * 2, r = k < 14 ? 5 : 11, x = k ? clamp(a.x + Math.sin(g) * r, 3, W - 3) : a.x, z = k ? clamp(a.z + Math.cos(g) * r, 3, D - 3) : a.z; if (T.at(x, z) < -0.2 && T.dig[T.idx(x, z)] > -0.3) continue; if (T.cov[T.idx(x, z)] > 0.7) continue;
      const v = this.risk(x, z, 0.45) * 3 + (T.dig[T.idx(x, z)] < -0.5 ? -0.6 : 0) + (k ? r * 0.05 : 0) + (hypot(h.x - x, h.z - z) - hd) * 0.02; if (v < b) { b = v; bx = x; bz = z; } }
    t.st = "hide"; t.hideT = 0; t.still = false; t.fx = bx; t.fz = bz; this.hid++;
  }
  /** Quem perdeu o par volta sozinho ao posto e espera outro. */
  private alone(t: Team, m: Soldier, dt: number) {
    const p = this.base(t), d = hypot(p.x - m.x, p.z - m.z); if (d < 2) { m.v = 0; m.act = "idle"; m.pose = 0; m.low = false; return; } m.gx = p.x; m.gz = p.z; if (d > 24) { let i = clamp((m.z / NC) | 0, 0, ND - 1) * NW + clamp((m.x / NC) | 0, 0, NW - 1), k = 0; for (; k < 2; k++) { const n = p.flow.de(i); if (n < 0) break; i = n; } if (k) { const q = this.sim.ter.pull((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2); m.gx = q.x; m.gz = q.z; } }
    m.pace = 3.6; m.act = "idle"; m.low = m.sup > 0.12; m.pose = m.low ? 1 : 0; this.sim.walk(m, dt);
  }
  /** Um padioleiro foi atingido. */
  struck() { const S = this.sim; if (S.t - this.wailT > 30) { this.wailT = S.t; const m = this.c.men.find((q) => q.hitT === S.t); if (m) S.msg(this.side, "Padioleiros sob fogo", m.x, m.z); } }
  /** Junta sobreviventes de duplas desfeitas; depois completa com homens da reserva. */
  private refill() {
    const S = this.sim, out = (m: Soldier) => m.st === "dead" || m.st === "gone", half = this.teams.filter((t) => (t.a.st === "ok") !== (t.b.st === "ok") && (out(t.a) || out(t.b)));
    while (half.length > 1) { const p = half.pop()!, q = half.pop()!, x = p.a.st === "ok" ? "b" : "a", y = q.a.st === "ok" ? "a" : "b", dead = p[x]; p[x] = q[y]; q[y] = dead; p.still = q.still = false; }
    if ((this.fillT -= 0.5) > 0 || !this.reserve) return; this.fillT = 40; const t = this.teams.find((q) => out(q.a) || out(q.b)); if (!t) return; const h = HOSPITAL[this.side]; this.reserve--; this.lost++; this.apronta(out(t.a) ? t.a : t.b, h.x, h.z);
  }
  free(w: Soldier) { let i = this.beds.indexOf(w); if (i < 0) i = this.beds.indexOf(null); if (i < 0) { i = this.beds.length; this.beds[i] = null; } return i; }
  /** Deita o ferido numa esteira, venha ele na padiola ou arrastando-se: no posto que lhe cabe ou no hospital. Falso se o posto não o recebe mais: segue viagem. */
  admit(w: Soldier): boolean {
    if (w.posto) return this.postos.recebe(w.posto, w); const i = this.free(w), p = this.bed(i); this.beds[i] = w; w.st = "evac"; w.x = p.x; w.z = p.z; w.face = this.side ? 0 : Math.PI; w.lift = 0; w.carrier = null; w.crawl = false; w.recT = this.sim.rng.range(...LEITO[w.grav]) * (w.anda ? VOLTA.leito : 1); this.sim.retirada.limpa(w); w.pose = 2;
    if (w.helper) { w.helper.help = null; w.helper = null; } return true;
  }
  private aim(t: Team, w: Soldier) { t.flow = this.sim.ter.mapa(w.x, w.z, this.side); t.fx = w.x; t.fz = w.z; }
  private danger(x: number, z: number, r: number) { for (const e of this.sim.known[this.side]) if (e.st === "ok" && hypot(e.x - x, e.z - z) < r) return true; return false; }
  /** Muito grave estancado num posto, à espera da viagem para o hospital. */
  private espera(w: Soldier) { return w.st === "evac" && w.grav === 3 && w.trat === 2 && !!w.posto; }
  /** Manda uma dupla livre buscar, num posto, quem precisa do hospital. `cheio`: só onde faltam esteiras. */
  private leva(free: Team[], cheio: boolean): boolean {
    for (const p of this.postos.L) { if (cheio && this.postos.livres(p) > 0) continue; const w = p.camas.find((q) => q && !q.carrier && this.espera(q)); if (!w) continue; let t = free[0], d = 1e9; for (const q of free) { const e = hypot(q.a.x - w.x, q.a.z - w.z); if (e < d) { d = e; t = q; } } this.manda(t, w); return true; } return false;
  }
  private manda(t: Team, w: Soldier) { t.w = w; t.st = "go"; w.carrier = t; t.t = 0; t.still = false; this.aim(t, w); }
  private assign() {
    this.refill(); const now = this.sim.t; for (const [w, u] of this.later) if (u < now || w.st !== "down") this.later.delete(w);
    for (let k = 0; k < 4 && this.escolhe(now); k++); // um lugar perigoso não prende as outras duplas
  }
  /** Manda uma dupla. Falso quando não há mais quem mandar ou a quem buscar. */
  private escolhe(now: number): boolean {
    const free = this.teams.filter((t) => t.st === "wait" && t.t <= 0 && t.a.st === "ok" && t.b.st === "ok" && hypot(t.a.x - t.b.x, t.a.z - t.b.z) < 7); if (!free.length) return false; // só sai quem está com o seu par
    if (this.leva(free, true)) return true; let h: { x: number; z: number } = HOSPITAL[this.side]; const H = h; let best: Soldier | null = null, bt: Team | null = null, bd = 1e9;
    for (const w of this.sim.lados[this.side]) {
      if (w.st !== "down" || w.carrier || this.later.has(w) || this.danger(w.x, w.z, 13)) continue;
      h = this.perto(w) ?? H; const life = w.bleed / (w.stab ? 0.4 : 1), hd = hypot(h.x - w.x, h.z - w.z); if (w.anda === 2 || (w.anda && hd / 0.8 < life)) continue; if (w.crawl && hd < 16) continue; // este chega sozinho
      for (const t of free) { if (hypot(t.a.x - w.x, t.a.z - w.z) / 3.2 > life) continue; // não chegariam a tempo
        const d = hypot(t.a.x - w.x, t.a.z - w.z) + hypot(h.x - w.x, h.z - w.z) * 0.3 + (w.stab ? 25 : 0) + (w.crawl ? 20 : 0) - PRIMEIRO[w.grav] - ((this.sim.mente.planos.medico.get(w.c.id) ?? -1) > now ? 60 : 0); if (d < bd) { bd = d; best = w; bt = t; } }
    }
    if (!best || !bt) return this.leva(free, false); h = this.perto(best) ?? H; // antes de sair: o lugar e a chegada estão ao alcance de quantos?
    const v = Math.max(this.risk(best.x, best.z, 0.6), this.risk(best.x + (h.x - best.x) * 0.12, best.z + (h.z - best.z) * 0.12) * 0.8); if (v > bt.nerve) { this.later.set(best, now + 8 + this.sim.rng.next() * 6); this.refused++; return true; }
    this.manda(bt, best); return true;
  }
}
