// Prisioneiros: quem se rende larga as armas, marcha até a retaguarda inimiga e senta no cercado.
import type { Mapa } from "./terrain.ts";
import { hypot } from "./rng.ts";
import { Supply } from "./supply.ts";
import { PEN } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Box, Side, Soldier } from "./types.ts";

/** Tamanho do cercado, em metros, e distância entre os presos sentados. */
export const YARD = { w: 18, d: 11, gap: 0.95 } as const;
interface Held { seat: number; st: "go" | "in" | "sat" }

export class Prison {
  /** Lado que prende. */
  side: Side; x: number; z: number; gate: { x: number; z: number; flow: Mapa }; list = new Map<Soldier, Held>(); private sim: Sim;
  constructor(sim: Sim, side: Side) {
    this.sim = sim; this.side = side; const p = PEN[side], z = p.z + (side ? 1 : -1) * (YARD.d / 2 + 1); this.x = p.x; this.z = p.z; // a entrada fica do lado do campo
    this.gate = { x: p.x, z, flow: sim.ter.mapa(p.x, z, side) };
  }
  refresh() { this.gate.flow = this.sim.ter.mapa(this.gate.x, this.gate.z, this.side); }
  get inside() { let n = 0; for (const h of this.list.values()) if (h.st !== "go") n++; return n; }
  get coming() { return this.list.size - this.inside; }
  private spot(i: number) {
    const nx = Math.floor((YARD.w - 1.4) / YARD.gap), nz = Math.floor((YARD.d - 1.4) / YARD.gap), n = nx * nz, k = i % n, o = (Math.floor(i / n) % 2) * 0.45, f = this.side ? -1 : 1; // enche pelo fundo, para não barrar a entrada
    return { x: this.x - ((nx - 1) / 2) * YARD.gap + (k % nx) * YARD.gap + o, z: this.z + f * (((nz - 1) / 2) * YARD.gap - Math.floor(k / nx) * YARD.gap - o) };
  }
  /** Larga tudo: arma, cavalo, canhão e quem estivesse ajudando. */
  private take(s: Soldier) {
    this.sim.retirada.limpa(s); if (s.help) { s.help.helper = null; s.help = null; } if (s.helper) { s.helper.help = null; s.helper = null; }
    if (s.horse) { s.horse.by = null; if (s.horse.st !== "dead" && s.horse.st !== "gone") { s.horse.st = "loose"; s.horse.t = 0; } s.horse = null; }
    Object.assign(s, { up: false, gun: null, foe: null, target: null, fin: null, box: null, off: null, carrier: null, lift: 0, crawl: false, act: "idle", pose: 0, low: false, rest: 0, station: -1, v: 0, sup: 0 });
    const used = new Set([...this.list.values()].map((h) => h.seat)); let i = 0; while (used.has(i)) i++; const h: Held = { seat: i, st: "go" }; this.list.set(s, h); return h;
  }
  tick(dt: number) {
    const S = this.sim; for (const s of this.list.keys()) if (s.st !== "sur") this.list.delete(s);
    for (const s of S.men) {
      if (s.st !== "sur" || s.side === this.side) continue; const h = this.list.get(s) ?? this.take(s), p = this.spot(h.seat); s.pace = 1.9;
      if (h.st === "sat") { s.v = 0; s.act = "rest"; s.pose = 1; continue; }
      if (h.st === "go") { if (Supply.follow(S, s, this.gate as unknown as Box, 12) < 1.6) h.st = "in"; } else { s.gx = p.x; s.gz = p.z; if (hypot(p.x - s.x, p.z - s.z) < 0.5) { h.st = "sat"; s.x = p.x; s.z = p.z; s.face = (this.side ? 0 : Math.PI) + (s.seed - 0.5) * 1.6; continue; } }
      s.pose = 0; S.walk(s, dt); s.act = "idle";
    }
  }
}
