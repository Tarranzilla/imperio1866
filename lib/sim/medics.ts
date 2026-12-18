import { D, NC, ND, NW, HOSPITAL, W } from "./terrain.ts";
import { clamp } from "./rng.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier, Team } from "./types.ts";

const TEAMS = 12, COLS = 11;

/** Corpo de Saúde: duplas de padioleiros que buscam os caídos e os levam ao hospital. Não combatem. */
export class MedCorps {
  side: Side; c: Company; teams: Team[] = []; beds: (Soldier | null)[] = []; post: { x: number; z: number } | null = null; returned = 0;
  private sim: Sim; home: Int32Array; private postFlow: Int32Array | null = null; private clock = 0; private back = 0; private backT = 0;

  constructor(sim: Sim, side: Side, c: Company) {
    this.sim = sim; this.side = side; this.c = c; const h = HOSPITAL[side]; this.home = sim.ter.flow(h.x, h.z, undefined, 0, this.side);
    for (let i = 0; i < TEAMS; i++) this.teams.push({ id: i, a: c.men[i * 2], b: c.men[i * 2 + 1], st: "wait", w: null, flow: null, t: 0, still: false, fx: 0, fz: 0 });
    for (const t of this.teams) { const p = this.spot(t); t.a.x = t.a.px = p.x; t.a.z = t.a.pz = p.z; t.b.x = t.b.px = p.x; t.b.z = t.b.pz = p.z + (side ? -2 : 2); }
  }
  setPost(x: number, z: number) { this.post = { x: clamp(x, 8, W - 8), z: clamp(z, 8, D - 8) }; this.postFlow = this.sim.ter.flow(this.post.x, this.post.z, undefined, 0, this.side); }
  clearPost() { this.post = null; this.postFlow = null; }
  get waiting() { let n = 0; for (const s of this.sim.men) if (s.side === this.side && s.st === "down" && !s.carrier) n++; return n; }
  get onWay() { return this.teams.filter((t) => t.w).length; }
  get inBed() { return this.beds.filter(Boolean).length; }

  private spot(t: Team) { const b = this.post ?? HOSPITAL[this.side], f = this.side ? 1 : -1; return { x: clamp(b.x + (t.id - (TEAMS - 1) / 2) * 2.8, 3, W - 3), z: clamp(b.z + (this.post ? 0 : f * 10), 3, D - 3) }; }
  bed(i: number) { const h = HOSPITAL[this.side]; return { x: h.x + ((i % COLS) - (COLS - 1) / 2) * 1.7, z: clamp(h.z + (this.side ? -1 : 1) * (Math.floor(i / COLS) * 2.7 - 4), 4, D - 4) }; }

  refresh() { const h = HOSPITAL[this.side]; this.home = this.sim.ter.flow(h.x, h.z, undefined, 0, this.side); if (this.post) this.postFlow = this.sim.ter.flow(this.post.x, this.post.z, undefined, 0, this.side); }
  private drop(t: Team) { t.still = false; if (t.w) { t.w.carrier = null; t.w.lift = 0; } t.w = null; t.flow = null; t.st = "wait"; t.a.act = t.b.act = "idle"; }
  private lead(t: Team, x: number, z: number, flow: Int32Array | null, pace: number, dt: number, far = 9) {
    const a = t.a, b = t.b, d = Math.hypot(x - a.x, z - a.z); let gx = x, gz = z;
    if (flow && d > far) {
      let i = clamp((a.z / NC) | 0, 0, ND - 1) * NW + clamp((a.x / NC) | 0, 0, NW - 1);
      let k = 0; for (; k < 2; k++) { const n = flow[i]; if (n < 0) break; i = n; }
      if (k) { const p = this.sim.ter.pull((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2); gx = p.x; gz = p.z; } // fim da rota: vai direto, o ferido pode ter se arrastado
    }
    a.gx = gx; a.gz = gz; a.pace = b.pace = pace; a.pose = b.pose = 0;
    const gap = Math.hypot(a.x - b.x, a.z - b.z); if (gap > 3.2) a.pace *= 0.45; // não deixa o de trás
    this.sim.walk(a, dt);
    b.gx = a.x - Math.sin(a.face) * 2.1; b.gz = a.z - Math.cos(a.face) * 2.1; b.pace = pace * (gap > 2.4 ? 1.35 : 1); this.sim.walk(b, dt);
    return d;
  }

  tick(dt: number) {
    const S = this.sim; this.clock -= dt; this.backT -= dt;
    if (this.clock <= 0) { this.clock = 0.5; this.assign(); }
    for (const t of this.teams) {
      const { a, b, w } = t;
      if (a.st !== "ok" || b.st !== "ok") { if (w) this.drop(t); continue; } // dupla desfeita não carrega ninguém
      if (w && w.st !== "down") { this.drop(t); continue; }
      if (t.st === "wait") { // chegou perto, fica: só volta a andar se a vaga mudar de lugar
        const p = this.spot(t), d = Math.hypot(p.x - a.x, p.z - a.z); if (t.still ? d < 4 : d < 0.7 || (d < 3 && a.v < 0.3)) { t.still = true; a.v = b.v = 0; a.act = b.act = "idle"; a.pose = b.pose = 0; } else { t.still = false; this.lead(t, p.x, p.z, this.postFlow ?? this.home, 2.3, dt, 24); } }
      else if (t.st === "go" && w) {
        if (Math.hypot(w.x - t.fx, w.z - t.fz) > 8) this.aim(t, w); // o ferido se arrastou: refaz o caminho
        if (this.danger(a.x, a.z, 8)) { this.drop(t); continue; }
        if (this.lead(t, w.x, w.z, t.flow, 3.9, dt) < 1.5) { t.st = "load"; t.t = 2.5; }
      } else if (t.st === "load" && w) {
        for (const m of [a, b]) { m.v = 0; m.pose = 1; m.act = "treat"; m.face = Math.atan2(w.x - m.x, w.z - m.z); }
        if (w.helper?.act === "drag") continue;
        t.t -= dt; w.stab = true; if (t.t <= 0) { if (w.helper) { w.helper.help = null; w.helper.act = "idle"; w.helper = null; } t.st = "carry"; }
      } else if (t.st === "carry" && w) {
        const i = this.free(w);
        const p = this.bed(i), d = this.lead(t, p.x, p.z, this.home, 2.9, dt, 20); a.act = b.act = "carry";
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
  private free(w: Soldier) { let i = this.beds.indexOf(w); if (i < 0) i = this.beds.indexOf(null); if (i < 0) { i = this.beds.length; this.beds[i] = null; } return i; }
  /** Deita o ferido numa esteira, venha ele na padiola ou arrastando-se. */
  admit(w: Soldier) {
    const i = this.free(w), p = this.bed(i); this.beds[i] = w; w.st = "evac"; w.x = p.x; w.z = p.z; w.face = this.side ? 0 : Math.PI; w.lift = 0; w.carrier = null; w.crawl = false; w.recT = this.sim.rng.range(40, 80);
    if (w.helper) { w.helper.help = null; w.helper = null; }
  }
  private aim(t: Team, w: Soldier) { t.flow = this.sim.ter.flow(w.x, w.z, undefined, 0, this.side); t.fx = w.x; t.fz = w.z; }
  private danger(x: number, z: number, r: number) { for (const e of this.sim.known[this.side]) if (e.st === "ok" && Math.hypot(e.x - x, e.z - z) < r) return true; return false; }
  private assign() {
    const free = this.teams.filter((t) => t.st === "wait" && t.a.st === "ok" && t.b.st === "ok"); if (!free.length) return;
    const h = HOSPITAL[this.side]; let best: Soldier | null = null, bt: Team | null = null, bd = 1e9;
    for (const w of this.sim.men) {
      if (w.side !== this.side || w.st !== "down" || w.carrier || this.danger(w.x, w.z, 13)) continue;
      const life = w.bleed / (w.stab ? 0.4 : 1), hd = Math.hypot(h.x - w.x, h.z - w.z); if (w.crawl && hd < 16) continue; // este chega sozinho
      for (const t of free) { if (Math.hypot(t.a.x - w.x, t.a.z - w.z) / 3.2 > life) continue; // não chegariam a tempo
        const d = Math.hypot(t.a.x - w.x, t.a.z - w.z) + Math.hypot(h.x - w.x, h.z - w.z) * 0.3 + (w.stab ? 25 : 0) + (w.crawl ? 45 : 0); if (d < bd) { bd = d; best = w; bt = t; } }
    }
    if (best && bt) { bt.w = best; bt.st = "go"; best.carrier = bt; bt.still = false; this.aim(bt, best); }
  }
}
