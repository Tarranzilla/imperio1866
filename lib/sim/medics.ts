import { D, NC, ND, NW, HOSPITAL, W } from "./terrain.ts";
import { clamp, hypot } from "./rng.ts";
import type { Mapa } from "./terrain.ts";
import { VOLTA } from "./retirada.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier, Team } from "./types.ts";

export const TEAMS = 12; const COLS = 11;

/** Homens de reserva por lado para repor padioleiros mortos. */
export const RESERVE = 10;
/** Corpo de Saúde: duplas de padioleiros que buscam os caídos e os levam ao hospital. Não combatem, mas são atingidos como qualquer um.
 *  Cada dupla mede o perigo (inimigos que enxergam o lugar, balas e estouros por perto) antes de sair e a cada meio segundo no caminho:
 *  com perigo demais nem vai; surpreendida, corre para um abrigo, deita e espera; se não acalma, desiste e deixa aquele ferido para depois. */
export class MedCorps {
  side: Side; c: Company; teams: Team[] = []; beds: (Soldier | null)[] = []; post: { x: number; z: number } | null = null; returned = 0; lost = 0; refused = 0; hid = 0; reserve = RESERVE; private later = new Map<Soldier, number>(); private fillT = 40; private wailT = -99;
  private sim: Sim; casa: Mapa; private postFlow: Mapa | null = null; private clock = 0; private back = 0; private backT = 0;

  constructor(sim: Sim, side: Side, c: Company) {
    this.sim = sim; this.side = side; this.c = c; const h = HOSPITAL[side]; this.casa = sim.ter.mapa(h.x, h.z, this.side);
    for (let i = 0; i < TEAMS; i++) this.teams.push({ id: i, a: c.men[i * 2], b: c.men[i * 2 + 1], st: "wait", hideT: 0, look: i * 0.04, risk: 0, nerve: 0.75 + ((i * 0.618) % 1) * 0.6, w: null, flow: null, t: 0, still: false, fx: 0, fz: 0 });
    for (const t of this.teams) { const p = this.spot(t); t.a.x = t.a.px = p.x; t.a.z = t.a.pz = p.z; t.b.x = t.b.px = p.x; t.b.z = t.b.pz = p.z + (side ? -2 : 2); }
  }
  setPost(x: number, z: number) { this.post = { x: clamp(x, 8, W - 8), z: clamp(z, 8, D - 8) }; this.postFlow = this.sim.ter.mapa(this.post.x, this.post.z, this.side); }
  clearPost() { this.post = null; this.postFlow = null; }
  get waiting() { let n = 0; for (const s of this.sim.men) if (s.side === this.side && s.st === "down" && !s.carrier && !s.anda) n++; return n; }
  /** Feridos que voltam por suas pernas ou com um amigo. */
  get walking() { let n = 0; for (const s of this.sim.men) if (s.side === this.side && s.st === "down" && s.anda) n++; return n; }
  get onWay() { return this.teams.filter((t) => t.w).length; }
  get inBed() { return this.beds.filter(Boolean).length; }

  private spot(t: Team) { const b = this.post ?? HOSPITAL[this.side], f = this.side ? 1 : -1; return { x: clamp(b.x + (t.id - (TEAMS - 1) / 2) * 2.8, 3, W - 3), z: clamp(b.z + (this.post ? 0 : f * 10), 3, D - 3) }; }
  bed(i: number) { const h = HOSPITAL[this.side]; return { x: h.x + ((i % COLS) - (COLS - 1) / 2) * 1.7, z: clamp(h.z + (this.side ? -1 : 1) * (Math.floor(i / COLS) * 2.7 - 4), 4, D - 4) }; }

  /** O caminho do hospital por inteiro, para o desenho. */
  get home() { return this.casa.todo(); }
  refresh() { const h = HOSPITAL[this.side]; this.casa = this.sim.ter.mapa(h.x, h.z, this.side); if (this.post) this.postFlow = this.sim.ter.mapa(this.post.x, this.post.z, this.side); }
  private drop(t: Team) { t.still = false; if (t.w) { t.w.carrier = null; t.w.lift = 0; } t.w = null; t.flow = null; t.st = "wait"; t.hideT = 0; t.a.low = t.b.low = false; t.a.act = t.b.act = "idle"; }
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
    this.sim.walk(a, dt);
    b.gx = a.x - Math.sin(a.face) * 2.1; b.gz = a.z - Math.cos(a.face) * 2.1; if (leva && gap > 4) { b.gx = a.x; b.gz = a.z; } b.pace = pace * (gap > 2.4 ? 1.35 : 1); this.sim.walk(b, dt, leva); // em serviço, quem escolhe o caminho em volta do fogo é só o da frente
    return d;
  }

  tick(dt: number) {
    const S = this.sim; this.clock -= dt; this.backT -= dt;
    if (this.clock <= 0) { this.clock = 0.5; this.assign(); }
    for (const t of this.teams) {
      const { a, b, w } = t;
      for (const m of [a, b]) if (m.st === "ok") { m.sup = Math.max(0, m.sup - dt * (m.pose === 2 ? 0.13 : 0.09)); m.hp = Math.min(1, m.hp + dt * 0.004); }
      if (a.st !== "ok" || b.st !== "ok") { if (w) this.drop(t); for (const m of [a, b]) if (m.st === "ok") this.alone(t, m, dt); continue; } // dupla desfeita não carrega ninguém
      if ((t.look -= dt) <= 0) { t.look = 0.5; t.risk = this.risk(a.x, a.z); if (t.st !== "wait") this.wary(t); }
      if (w && w.st !== "down") { this.drop(t); continue; }
      if (t.st === "wait") { // chegou perto, fica: só volta a andar se a vaga mudar de lugar
        const p = this.spot(t), d = hypot(p.x - a.x, p.z - a.z); if (t.still ? d < 4 : d < 0.7 || (d < 3 && a.v < 0.3)) { t.still = true; a.v = b.v = 0; const duck = Math.max(a.sup, b.sup) > 0.25; a.act = b.act = duck ? "cower" : "idle"; a.pose = b.pose = duck ? 2 : 0; } else { t.still = false; this.lead(t, p.x, p.z, this.postFlow ?? this.casa, 2.3, dt, 24); } }
      else if (t.st === "go" && w) {
        if (hypot(w.x - t.fx, w.z - t.fz) > 8) this.aim(t, w); // o ferido se arrastou: refaz o caminho
        if (this.danger(a.x, a.z, 8)) { this.drop(t); continue; }
        if (t.longe! > 25) { this.quit(t); continue; } // o outro não vem
        if (this.lead(t, w.x, w.z, t.flow, 3.9, dt) < 1.5) { t.st = "load"; t.t = 2.5; }
      } else if (t.st === "hide") {
        t.hideT += dt; const d = hypot(t.fx - a.x, t.fz - a.z); if (d > 0.8 && t.hideT < 7 && !t.still) { this.lead(t, t.fx, t.fz, null, 4.3, dt); }
        else { t.still = true; for (const m of [a, b]) { m.v = 0; m.act = "cower"; m.pose = S.ter.dig[S.ter.idx(m.x, m.z)] < -0.5 ? 1 : 2; } }
      } else if (t.st === "load" && w) {
        for (const m of [a, b]) { m.v = 0; m.pose = 1; m.act = "treat"; m.face = Math.atan2(w.x - m.x, w.z - m.z); }
        if (w.helper?.act === "drag") continue;
        S.retirada.derruba(w); t.t -= dt; w.stab = true; if (t.t <= 0) { if (w.helper) { w.helper.help = null; w.helper.act = "idle"; w.helper = null; } t.st = "carry"; }
      } else if (t.st === "carry" && w) {
        const i = this.free(w);
        const p = this.bed(i), d = this.lead(t, p.x, p.z, this.casa, t.risk > 0.4 || a.sup > 0.2 ? 3.5 : 2.9, dt, 20); /* sob fogo, aperta o passo */ a.act = b.act = "carry";
        if (t.longe! > 8) { this.quit(t); continue; } // o outro ficou preso: pousam o ferido, e outra dupla o busca
        w.x = (a.x + b.x) / 2; w.z = (a.z + b.z) / 2; w.face = Math.atan2(b.x - a.x, b.z - a.z); w.lift = Math.min(0.66, w.lift + dt * 1.5);
        if (d < 1.2) { this.admit(w); t.w = null; this.drop(t); }
      }
    }
    for (let i = 0; i < this.beds.length; i++) {
      const w = this.beds[i]; if (!w) continue; w.recT -= dt; if (w.recT > 0) continue;
      this.beds[i] = null; if (w.gib) { w.st = "gone"; continue; } // mutilado: vive, mas não volta a combater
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
      const calm = sup < 0.12 && !hurt && w && w.st === "down" && this.risk(w.x, w.z, 0.6) < t.nerve; if (t.hideT > 4 && calm) { t.st = "go"; t.hideT = 0; t.still = false; a.act = b.act = "idle"; this.aim(t, w!); } else if (t.hideT > 18 || !w) this.quit(t); return;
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
    const p = this.spot(t), d = hypot(p.x - m.x, p.z - m.z); if (d < 2) { m.v = 0; m.act = "idle"; m.pose = 0; m.low = false; return; } m.gx = p.x; m.gz = p.z; if (d > 24) { let i = clamp((m.z / NC) | 0, 0, ND - 1) * NW + clamp((m.x / NC) | 0, 0, NW - 1), k = 0; for (; k < 2; k++) { const n = this.casa.de(i); if (n < 0) break; i = n; } if (k) { const q = this.sim.ter.pull((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2); m.gx = q.x; m.gz = q.z; } }
    m.pace = 3.6; m.act = "idle"; m.low = m.sup > 0.12; m.pose = m.low ? 1 : 0; this.sim.walk(m, dt);
  }
  /** Um padioleiro foi atingido. */
  struck() { const S = this.sim; if (S.t - this.wailT > 30) { this.wailT = S.t; const m = this.c.men.find((q) => q.hitT === S.t); if (m) S.msg(this.side, "Padioleiros sob fogo", m.x, m.z); } }
  /** Junta sobreviventes de duplas desfeitas; depois completa com homens da reserva. */
  private refill() {
    const S = this.sim, out = (m: Soldier) => m.st === "dead" || m.st === "gone", half = this.teams.filter((t) => (t.a.st === "ok") !== (t.b.st === "ok") && (out(t.a) || out(t.b)));
    while (half.length > 1) { const p = half.pop()!, q = half.pop()!, x = p.a.st === "ok" ? "b" : "a", y = q.a.st === "ok" ? "a" : "b", dead = p[x]; p[x] = q[y]; q[y] = dead; p.still = q.still = false; }
    if ((this.fillT -= 0.5) > 0 || !this.reserve) return; this.fillT = 40; const m = this.c.men.find((q) => q.st === "dead"); if (!m) return; const h = HOSPITAL[this.side]; this.reserve--; this.lost++; S.bury(m);
    for (const o of S.men) { if (o.target === m) o.target = null; if (o.foe === m) o.foe = null; if (o.help === m) o.help = null; if (o.fin === m) o.fin = null; }
    Object.assign(m, { x: h.x, z: h.z, px: h.x, pz: h.z, gx: h.x, gz: h.z, bleed: 0, lift: 0, carrier: null, helper: null, help: null, target: null, fin: null, hitT: -99, spotT: -99, fireT: -99, run: 0, v: 0 }); S.discharge(m); m.hp = 1; m.scar = m.hurt = m.tours = 0;
  }
  free(w: Soldier) { let i = this.beds.indexOf(w); if (i < 0) i = this.beds.indexOf(null); if (i < 0) { i = this.beds.length; this.beds[i] = null; } return i; }
  /** Deita o ferido numa esteira, venha ele na padiola ou arrastando-se. */
  admit(w: Soldier) {
    const i = this.free(w), p = this.bed(i); this.beds[i] = w; w.st = "evac"; w.x = p.x; w.z = p.z; w.face = this.side ? 0 : Math.PI; w.lift = 0; w.carrier = null; w.crawl = false; w.recT = this.sim.rng.range(40, 80) * (w.anda ? VOLTA.leito : 1); this.sim.retirada.limpa(w); w.pose = 2;
    if (w.helper) { w.helper.help = null; w.helper = null; }
  }
  private aim(t: Team, w: Soldier) { t.flow = this.sim.ter.mapa(w.x, w.z, this.side); t.fx = w.x; t.fz = w.z; }
  private danger(x: number, z: number, r: number) { for (const e of this.sim.known[this.side]) if (e.st === "ok" && hypot(e.x - x, e.z - z) < r) return true; return false; }
  private assign() {
    this.refill(); const now = this.sim.t; for (const [w, u] of this.later) if (u < now || w.st !== "down") this.later.delete(w);
    const free = this.teams.filter((t) => t.st === "wait" && t.a.st === "ok" && t.b.st === "ok"); if (!free.length) return;
    const h = HOSPITAL[this.side]; let best: Soldier | null = null, bt: Team | null = null, bd = 1e9;
    for (const w of this.sim.men) {
      if (w.side !== this.side || w.st !== "down" || w.carrier || this.later.has(w) || this.danger(w.x, w.z, 13)) continue;
      const life = w.bleed / (w.stab ? 0.4 : 1), hd = hypot(h.x - w.x, h.z - w.z); if (w.anda === 2 || (w.anda && hd / 0.8 < life)) continue; if (w.crawl && hd < 16) continue; // este chega sozinho
      for (const t of free) { if (hypot(t.a.x - w.x, t.a.z - w.z) / 3.2 > life) continue; // não chegariam a tempo
        const d = hypot(t.a.x - w.x, t.a.z - w.z) + hypot(h.x - w.x, h.z - w.z) * 0.3 + (w.stab ? 25 : 0) + (w.crawl ? 45 : 0) - ((this.sim.mente.planos.medico.get(w.c.id) ?? -1) > now ? 60 : 0); if (d < bd) { bd = d; best = w; bt = t; } }
    }
    if (best && bt) { // antes de sair: o lugar e a chegada estão ao alcance de quantos?
      const v = Math.max(this.risk(best.x, best.z, 0.6), this.risk(best.x + (h.x - best.x) * 0.12, best.z + (h.z - best.z) * 0.12) * 0.8); if (v > bt.nerve) { this.later.set(best, now + 8 + this.sim.rng.next() * 6); this.refused++; return; }
      bt.w = best; bt.st = "go"; best.carrier = bt; bt.still = false; this.aim(bt, best); }
  }
}
