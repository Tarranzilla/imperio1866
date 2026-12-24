import { DEPOT, NC, ND, NW, W } from "./terrain.ts";
import { angDiff, clamp } from "./rng.ts";
import type { Sim } from "./sim.ts";
import type { BoxPlan } from "./plan.ts";
import type { Box, Chest, Company, Porter, Runner, Side, Soldier } from "./types.ts";

/** Cartuchos: patrona do soldado, carga de um carregador e capacidade da caixa. SLOTS: carregadores vivos por lado. */
export const AMMO = 20, LOAD = 200, CAP = 600, SLOTS = 60, BAG = 160, RUNNERS = 40;
/** Granadas numa caixa de canhão cheia e quantas um carregador traz por viagem. */
export const SHELLS = 24, SHELL_LOT = 8;

/** Suprimentos: carregadores levam cartuchos do paiol, na base, até as caixas de munição. Podem ser atingidos. */
export class Supply {
  side: Side; c: Company; boxes: Box[] = []; crew: Porter[] = []; runners: Runner[] = []; given = 0; depot: Box; version = 0; carried = 0;
  private sim: Sim; private clock = 0; private ids = 1;
  constructor(sim: Sim, side: Side, c: Company) {
    this.sim = sim; this.side = side; this.c = c; const d = DEPOT[side];
    this.depot = { id: 0, side, x: d.x, z: d.z, face: side ? 0 : Math.PI, n: Infinity, trench: null, flow: sim.ter.flow(d.x, d.z, undefined, side), was: 0 };
  }
  get alive() { return this.crew.filter((p) => p.s.st === "ok").length; }
  get busy() { return this.crew.filter((p) => p.s.st === "ok" && p.box).length; }

  /** Um novo carregador sai do paiol. Por ora não custa nada. */
  create(): Porter | null {
    const s = this.slot(false); if (!s) return null;
    this.crew = this.crew.filter((p) => p.s !== s); const p: Porter = { s, st: "wait", box: null, t: 0 }, q = this.spot(this.crew.length); this.crew.push(p); this.enlist(s, q); return p;
  }
  private slot(runner: boolean) { const L = this.c.men.filter((m) => m.runner === runner); return L.find((m) => m.st === "gone") ?? L.find((m) => m.st === "dead"); }
  private enlist(s: Soldier, q: { x: number; z: number }) {
    if (s.st === "gone" && s.gib) this.sim.recruta(s); this.sim.bury(s); this.sim.retirada.limpa(s); Object.assign(s, { st: "ok", act: "idle", pose: 0, hp: 1, hits: 0, v: 0, crawl: false, stab: false, lift: 0, carrier: null, helper: null, foe: null, hitT: -99, spotT: -99, x: q.x, z: q.z, px: q.x, pz: q.z, gx: q.x, gz: q.z, face: this.depot.face, pface: this.depot.face }); this.version++;
  }
  get handing() { return this.runners.filter((r) => r.s.st === "ok").length; }
  /** Um entregador: tira cartuchos das caixas e leva até a mão de cada soldado. */
  hire(): Runner | null {
    const s = this.slot(true); if (!s) return null; this.runners = this.runners.filter((r) => r.s !== s);
    const r: Runner = { s, st: "wait", box: null, c: null, w: null, bag: 0, t: 0 }, q = this.spot(this.runners.length + 16); this.runners.push(r); this.enlist(s, q); return r;
  }
  /** Há entregador a serviço desta companhia? */
  expects(c: Company) { return this.runners.some((r) => r.c === c && r.s.st === "ok"); }
  refresh(b: Box) { b.flow = this.sim.ter.flow(b.x, b.z, undefined, this.side); }
  place(p: BoxPlan): Box | null {
    if (!p.ok) return null; const T = this.sim.ter, i = T.idx(p.x, p.z);
    const b: Box = { id: this.ids++, side: this.side, x: p.x, z: p.z, face: p.face, n: 0, trench: p.trench, flow: T.flow(p.x, p.z, undefined, this.side), was: T.cov[i] }; T.cov[i] = Math.max(T.cov[i], 0.6); this.boxes.push(b); this.version++; return b;
  }
  remove(b: Box) { this.boxes = this.boxes.filter((q) => q !== b); this.sim.ter.cov[this.sim.ter.idx(b.x, b.z)] = b.was; this.forget(b); this.version++; }
  private forget(b: Box) { for (const p of this.crew) if (p.box === b) p.box = null; for (const s of this.sim.men) if (s.box === b) s.box = null; for (const r of this.runners) if (r.box === b) { r.box = null; r.st = "wait"; } }
  /** Fonte de cartuchos mais próxima com o que dar; o paiol sempre tem. */
  source(x: number, z: number, far: boolean): Box | null {
    let best: Box | null = null, bd = far ? 1e9 : 48;
    for (const b of [...this.boxes, this.depot]) if (b.n > 0) { const d = Math.hypot(b.x - x, b.z - z) + (b === this.depot && far ? 25 : 0); if (d < bd) { bd = d; best = b; } }
    return best;
  }

  private spot(i: number) { const d = this.depot, f = this.side ? 1 : -1; return { x: clamp(d.x + ((i % 8) - 3.5) * 1.6, 3, W - 3), z: d.z + f * (3.4 + Math.floor(i / 8) * 1.5) }; }
  private danger(x: number, z: number, r: number) { return this.sim.known[this.side].some((e) => e.st === "ok" && Math.hypot(e.x - x, e.z - z) < r); }
  /** Aponta o homem para a caixa pelo caminho já calculado; devolve a distância que falta. */
  static follow(sim: Sim, s: Soldier, b: Box, far = 10) {
    const d = Math.hypot(b.x - s.x, b.z - s.z); s.gx = b.x; s.gz = b.z;
    if (d > far) { let i = clamp((s.z / NC) | 0, 0, ND - 1) * NW + clamp((s.x / NC) | 0, 0, NW - 1); for (let k = 0; k < 3; k++) if (b.flow[i] >= 0) i = b.flow[i]; const p = sim.ter.pull((i % NW) * NC + 2 + (s.seed - 0.5) * 2, ((i / NW) | 0) * NC + 2 + (((s.seed * 7) % 1) - 0.5) * 2); s.gx = p.x; s.gz = p.z; }
    return d;
  }

  tick(dt: number) {
    this.clock -= dt; if (this.clock <= 0) { this.clock = 1; this.capture(); this.assign(); this.dispatch(); }
    for (const r of this.runners) this.run(r, dt);
    this.crew.forEach((p, i) => {
      const s = p.s; if (s.st !== "ok") { p.st = "back"; p.box = null; return; } s.pose = 0;
      if (p.st === "go" && (!p.box || p.box.side !== this.side || (p.box as Chest).st === "leva" || (p.box as Chest).by?.length || (p.box.cap && !this.sim.art.chests(this.side).includes(p.box as Chest)) || this.danger(s.x, s.z, 14))) { p.st = "back"; p.box = null; }
      if (p.st === "take") { s.v = 0; s.act = "take"; p.t -= dt; if (p.t <= 0) { p.st = p.box ? "go" : "wait"; p.t = 1.6; p.chega = 0; } }
      else if (p.st === "go" && p.box) {
        const longe = Supply.follow(this.sim, s, p.box); if ((p.box as Chest).st === "chao" && longe < 3.5) { // a caixa do canhão: chega pela ponta de fora, abre, põe as granadas e fecha
          const b = p.box as Chest, S = this.sim, x = b.x + Math.cos(b.face) * 0.98, z = b.z - Math.sin(b.face) * 0.98; p.chega = (p.chega ?? 0) + dt; s.gx = x; s.gz = z; s.pace = 1.3; if (Math.hypot(x - s.x, z - s.z) > 0.2 && p.chega < 6 && p.t > 0 && S.walk(s, dt)) { s.act = "haul"; return; }
          s.v = 0; const f = Math.atan2(b.x - s.x, b.z - s.z); s.face += clamp(angDiff(s.face, f) * 3.5, -2.8, 2.8) * dt; s.act = "idle";
          if (p.t > 0) { if (!S.art.tampa(b, s, dt, true)) return; s.act = "take"; if ((p.t -= dt) <= 0) { b.n = Math.min(b.cap!, b.n + b.lot!); this.version++; } return; }
          if (S.art.livre(b) && !S.art.tampa(b, s, dt, false)) return; p.chega = 0; p.st = "back"; p.box = null; return;
        }
        if (longe < 1.5) { const b = p.box; p.t -= dt; s.v = 0; s.act = "take"; s.face = Math.atan2(b.x - s.x, b.z - s.z); if (p.t <= 0) { const cap = b.cap ?? CAP, lot = b.lot ?? LOAD; if (!b.cap) this.carried += Math.min(lot, cap - b.n); b.n = Math.min(cap, b.n + lot); if ((b as Chest).st === "sem") (b as Chest).st = "chao"; p.st = "back"; p.box = null; this.version++; } }
        else { s.pace = 2.1; this.sim.walk(s, dt); s.act = "haul"; }
      } else {
        const q = this.spot(i), d = Math.hypot(q.x - s.x, q.z - s.z); if (d < 1) p.st = "wait";
        if (d > 14) Supply.follow(this.sim, s, this.depot); else { s.gx = q.x; s.gz = q.z; } s.pace = 3.3; if (!this.sim.walk(s, dt)) { s.act = "idle"; s.face = this.depot.face; }
      }
    });
  }
  /** Reparte os entregadores pelas companhias que mais gastaram. */
  private dispatch() {
    for (const r of this.runners) {
      if (r.s.st !== "ok" || r.st === "take" || r.st === "give") continue; const lack = (c: Company) => c.men.reduce((a, m) => a + (m.st === "ok" && m.ammo <= 14 ? AMMO - m.ammo : 0), 0);
      if (r.c && r.c.active && lack(r.c) > 5 && r.c.order.k !== "charge") continue; r.c = null; r.w = null; let bs = 0;
      for (const c of this.sim.cos) {
        if (c.side !== this.side || !c.active || c.order.k === "charge" || c.cd < 18) continue; const n = this.runners.filter((q) => q !== r && q.c === c).length, v = (((this.sim.mente.planos.cartucho.get(c.id) ?? -1) > this.sim.t ? 2.5 : 1) * lack(c) / (1 + n * 2)) / (50 + Math.hypot(c.cx - r.s.x, c.cz - r.s.z)); if (v > bs && lack(c) > 24) { bs = v; r.c = c; }
      }
      if (!r.c && r.st === "go") r.st = "wait";
    }
  }
  private run(r: Runner, dt: number) {
    const s = r.s, S = this.sim; if (s.st !== "ok") { r.st = "wait"; r.c = null; r.w = null; r.box = null; return; }
    const low = () => { s.low = S.ter.dig[S.ter.idx(s.x, s.z)] < -0.4; s.pose = s.low ? 1 : 0; };
    if (r.st === "take") { s.v = 0; s.act = "take"; r.t -= dt; if (r.t <= 0) { const b = r.box; if (b) { const k = Math.min(BAG - r.bag, b.n); r.bag += k; if (b !== this.depot) { b.n -= k; this.version++; } } r.box = null; r.st = "wait"; s.act = "idle"; } return; }
    if (r.st === "give") { s.v = 0; s.act = "take"; r.t -= dt; if (r.t <= 0) { const w = r.w; if (w && w.st === "ok") { const k = Math.min(AMMO - w.ammo, r.bag); w.ammo += k; r.bag -= k; this.given += k; } r.w = null; r.st = "go"; s.act = "idle"; } return; }
    if (r.st === "wait") {
      if (r.bag < 40) { const b = this.source(s.x, s.z, true); if (b && (b !== this.depot || r.c || Math.hypot(b.x - s.x, b.z - s.z) < 25)) { r.box = b; r.st = "fill"; } } else if (r.c) r.st = "go";
    }
    if (r.st === "fill") {
      if (!r.box || r.box.n <= 0) { r.box = null; r.st = "wait"; return; }
      if (Supply.follow(S, s, r.box, 14) < 1.5) { r.st = "take"; r.t = 2; s.face = Math.atan2(r.box.x - s.x, r.box.z - s.z); return; } s.pace = 3.2; low(); S.walk(s, dt); return;
    }
    if (r.st === "go" && r.c) {
      if (r.bag < 5) { r.st = "wait"; return; }
      if (!r.w || r.w.st !== "ok" || r.w.ammo > 16) { r.w = null; let bd = 1e9; for (const m of r.c.men) if (m.st === "ok" && m.ammo <= 14 && !m.box && !this.runners.some((q) => q !== r && q.w === m)) { const d = Math.hypot(m.x - s.x, m.z - s.z) + m.ammo * 0.6; if (d < bd) { bd = d; r.w = m; } } if (!r.w) { r.c = null; r.st = "wait"; return; } }
      if (this.danger(s.x, s.z, 9)) { s.gx = s.x + (this.depot.x - s.x) * 0.1; s.gz = s.z + (this.depot.z - s.z) * 0.1; } // inimigo em cima: recua
      else { if (Math.hypot(r.w.x - s.x, r.w.z - s.z) < 1.5) { r.st = "give"; r.t = 0.9; s.face = Math.atan2(r.w.x - s.x, r.w.z - s.z); return; } S.via(s, r.w.x, r.w.z); }
      s.pace = 3.2; low(); S.walk(s, dt); return;
    }
    // sem serviço: espera junto à caixa mais próxima
    const b = this.source(s.x, s.z, true) ?? this.depot, q = this.runners.indexOf(r), w = b === this.depot ? this.spot(q + 16) : { x: b.x - Math.sin(b.face) * 1.6 + Math.cos(b.face) * ((q % 5) - 2) * 1.2, z: b.z - Math.cos(b.face) * 1.6 - Math.sin(b.face) * ((q % 5) - 2) * 1.2 }, d = Math.hypot(w.x - s.x, w.z - s.z);
    if (d > 1.6) { if (d > 14) Supply.follow(S, s, b); else { s.gx = w.x; s.gz = w.z; } s.pace = 2.4; low(); S.walk(s, dt); } else { s.v = 0; s.act = "idle"; s.pose = 1; s.face = b.face; }
  }
  /** Caixa tomada: passa a servir a quem a tomou. */
  private capture() {
    for (const b of [...this.boxes]) {
      let foe = 0, own = 0; this.sim.near(b.x, b.z, 12, (s, d) => { if (s.st !== "ok" || s.medic) return; if (s.side === this.side) own++; else if (d < 5) foe++; }); if (!foe || own) continue;
      const o = this.sim.supply[1 - this.side]; this.boxes = this.boxes.filter((q) => q !== b); this.forget(b); b.side = o.side; b.id = o.ids++; o.boxes.push(b); this.version++; o.version++;
      this.sim.msg(-1, `${o.side ? "Paraguaios" : "Brasileiros"} tomam uma caixa de munição`, b.x, b.z);
    }
  }
  private assign() {
    for (const p of this.crew) {
      if (p.s.st !== "ok" || p.st !== "wait") continue;
      let best: Box | null = null, bs = 0;
      for (const b of [...this.boxes, ...this.sim.art.chests(this.side)]) {
        const due = this.crew.filter((q) => q.box === b).length * (b.lot ?? LOAD), need = 1 - (b.n + due) / (b.cap ?? CAP); if (need < 0.3 || this.danger(b.x, b.z, 16)) continue;
        const v = need / (60 + Math.hypot(b.x - this.depot.x, b.z - this.depot.z)); if (v > bs) { bs = v; best = b; }
      }
      if (best) { p.box = best; p.st = "take"; p.t = 1.5 + p.s.seed * 2; }
    }
  }
}
