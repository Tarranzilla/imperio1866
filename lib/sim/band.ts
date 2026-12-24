// Banda de música: não combate. Enquanto toca, quem está por perto tem menos medo, se recupera mais depressa e aguenta mais.
import { clamp, hypot } from "./rng.ts";
import { D, W } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier } from "./types.ts";

export type Tune = "samba" | "dobrado" | "tambores";
/** Alcance: inteiro até `full` metros, some em `end`. Abaixo de `min` músicos, silêncio. */
export const SOUND = { full: 45, end: 95, min: 3 } as const;
/**
 * O que cada toque faz, com a banda inteira e a tropa perto:
 * `mor` sobe o nível da moral; `heal` acelera a recuperação; `nerve` corta o susto de ver um camarada cair;
 * `calm` faz passar mais depressa o medo do fogo; `march` poupa fôlego e alarga o passo; `steel` protege do susto de uma carga.
 */
export const TUNES: Record<Tune, { name: string; mor: number; heal: number; nerve: number; calm: number; march: number; steel: number }> = {
  samba: { name: "Batuque de guerra", mor: 15, heal: 1.5, nerve: 0.4, calm: 0.3, march: 0, steel: 0.2 },
  dobrado: { name: "Marcha de guerra", mor: 9, heal: 0.6, nerve: 0.25, calm: 0.2, march: 1, steel: 0.2 },
  tambores: { name: "Tambores de ataque", mor: 9, heal: 0.5, nerve: 0.4, calm: 0.7, march: 0, steel: 0.6 },
};

export class Band {
  c: Company | null; tune: Tune = "samba"; on = true; power = 0; playing = false; private sim: Sim; private clock = 0;
  constructor(sim: Sim) { this.sim = sim; this.c = sim.cos.find((c) => c.band) ?? null; }
  get fx() { return TUNES[this.tune]; }
  /** Músicos de pé, no lugar e sem se abaixar. */
  players() { return this.c ? this.c.men.filter((s) => s.st === "ok" && !s.away && !s.foe && s.act !== "cower") : []; }
  /** Quanto da música chega a um ponto, de 0 a 1. */
  at(x: number, z: number, side: Side) { const c = this.c; if (!c || c.side !== side || this.power < 0.02) return 0; return this.power * clamp((SOUND.end - hypot(x - c.cx, z - c.cz)) / (SOUND.end - SOUND.full), 0, 1); }
  tick(dt: number) {
    const c = this.c; if (!c) return; const n = c.active ? this.players().length : 0; this.playing = this.on && n >= SOUND.min && c.order.k !== "retreat";
    const want = this.playing ? 0.35 + 0.65 * Math.min(1, n / c.n0) : 0; this.power += clamp(want - this.power, -dt / 3, dt / 6); // leva uns segundos para contagiar
    if ((this.clock -= dt) > 0) return; this.clock = 0.5; for (const q of this.sim.cos) q.music = q.active ? this.at(q.cx, q.cz, q.side) : 0;
  }
  /** Quantas companhias estão ouvindo. */
  heard() { return this.sim.cos.filter((q) => q !== this.c && q.music > 0.1).length; }
  think(s: Soldier) { if (s.foe) return; this.sim.cav.sit(s); if (s.sup > 0.6) { s.act = "cower"; s.pose = 1; s.gx = s.x; s.gz = s.z; } }
  status(c: Company, nd: number) {
    c.status = c.moving ? (c.order.k === "retreat" ? "Recuando" : this.playing ? `Marcha tocando ${this.fx.name.toLowerCase()}` : "Em marcha") : this.playing ? `Toca ${this.fx.name.toLowerCase()}` : this.on && c.active >= SOUND.min ? (c.sup > 0.1 ? "Abaixada, sob fogo" : "Descansando") : c.active < SOUND.min ? "Poucos músicos" : "Em silêncio";
    if (!c.moving && c.order.k !== "hold") c.order.k = "hold";
    if (nd < 32 && c.order.k !== "retreat" && this.sim.t - c.orderT > 6) { const a = Math.atan2(c.cx - c.tx, c.cz - c.tz); this.sim.msg(c.side, "A banda está desarmada e recua", c.cx, c.cz); this.sim.order(c, "retreat", clamp(c.cx + Math.sin(a) * 60, 8, W - 8), clamp(c.cz + Math.cos(a) * 60, 8, D - 8)); }
  }
}
/** Instrumento de cada músico, pelo lugar na banda: de 1 a 7 a batucada, daí em diante os sopros. */
export const PLAYS = ["batuta", "surdo", "surdo", "caixa", "caixa", "pandeiro", "pandeiro", "tamborim", "corneta", "corneta", "bombardão", "bombardão", "clarinete", "flauta"] as const;
export const INSTR = ["batuta", "surdo", "caixa", "pandeiro", "tamborim", "corneta", "bombardão", "clarinete", "flauta"] as const;
export const playsOf = (s: Soldier) => PLAYS[s.c.men.indexOf(s) % PLAYS.length];
