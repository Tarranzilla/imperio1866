// Cavalaria: cada cavaleiro tem o seu cavalo, que leva tiro, derruba, foge e pode ser apanhado de novo.
// Lança e sabre no choque a cavalo; a clavina só se usa a pé. Depois da carga, o esquadrão volta e se recompõe.
import { angDiff, clamp } from "./rng.ts";
import { D, W } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Company, Horse, Soldier } from "./types.ts";

/** Clavina Minié: curta, alcança menos que a da infantaria. */
export const CAV = { range: 130, p0: 0.15, fall: 48, reload: 10, pref: 62, assault: 26, melee: 0.95, mor: 84 } as const;
/** Distância em que a carga começa, duração máxima e folga para se recompor. */
export const RIDE = { charge: 120, last: 26, back: 70 } as const;
/** Andadura: a ordem de passo do infante vira trote; a de corrida vira galope. */
export const gait = (p: number) => (p < 2.3 ? p * 1.9 : Math.min(9.2, p * 2.1));

export class Cavalry {
  horses: Horse[] = []; killed = 0; private sim: Sim;
  constructor(sim: Sim) { this.sim = sim; for (const c of sim.cos) if (c.cav) { c.up = true; for (const s of c.men) this.give(s); } }
  private give(s: Soldier) { const h: Horse = { id: this.horses.length, x: s.x, z: s.z, px: s.x, pz: s.z, face: s.face, pface: s.face, v: 0, st: "up", by: s, hp: 1, seed: (this.horses.length * 0.618034 + 0.31) % 1, gx: s.x, gz: s.z, t: 0, hitT: -99 }; this.horses.push(h); this.seat(s, h); }
  private seat(s: Soldier, h: Horse) { h.st = "up"; h.by = s; s.horse = h; s.up = true; s.pose = 0; s.act = "idle"; s.station = -1; }
  /** Homem novo chega montado: usa a vaga de um cavalo que saiu do campo. */
  remonta(s: Soldier) { if (!s.c.cav) return; const h = this.horses.find((q) => q.st === "gone"); if (h) { h.hp = 1; h.hitT = -99; h.x = h.px = s.x; h.z = h.pz = s.z; this.seat(s, h); } else this.give(s); }
  /** Apear: os cavalos ficam onde estão e a tropa combate adiante, com a clavina. Montar: cada um volta ao seu. */
  ride(c: Company, up: boolean) { if (up) c.nap = false;
    if (!c.cav || c.up === up) return; c.up = up; c.layoutN = -1; const S = this.sim;
    for (const s of c.men) { if (!up && s.up) { s.up = false; s.horse!.st = "tied"; s.horse!.v = 0; s.x += Math.sin(s.face) * 1.2; s.z += Math.cos(s.face) * 1.2; } s.station = -1; s.cvx = NaN; s.thinkT = Math.min(s.thinkT, s.seed * 0.4); }
    if (!up) { c.cx += 0; S.order(c, "hold", clamp(c.cx + Math.sin(c.h) * 12, 6, W - 6), clamp(c.cz + Math.cos(c.h) * 12, 6, D - 6), { face: c.h, form: "atiradores" }); } else { c.trench = null; c.form = "linha"; if (!c.moving) { c.gx = c.cx; c.gz = c.cz; } }
  }
  /** Ainda há gente indo buscar o cavalo: o esquadrão espera. */
  waiting(c: Company) { if (!c.up) return false; let a = 0, n = 0; for (const s of c.men) if (s.st === "ok" && !s.gun) { if (s.up) a++; else if (s.horse && s.horse.st === "tied") n++; } return n > (a + n) * 0.35; }
  mounted(c: Company) { return c.men.reduce((a, s) => a + (s.st === "ok" && s.up ? 1 : 0), 0); }
  /** Quem perdeu a montaria vai ao próprio cavalo ou apanha um solto. */
  fetch(s: Soldier): boolean {
    let h = s.horse; if (h && h.st !== "tied" && h.st !== "loose") h = s.horse = null;
    if (!h) { let b = 70; for (const q of this.horses) if ((q.st === "loose" || (q.st === "tied" && (!q.by || q.by.st === "dead" || q.by.st === "gone"))) && !this.sim.men.some((m) => m !== s && m.horse === q && m.st === "ok")) { const d = Math.hypot(q.x - s.x, q.z - s.z); if (d < b) { b = d; h = q; } } if (!h) return false; s.horse = h; }
    s.gx = h.x; s.gz = h.z; s.pace = 3.4; s.pose = 0; s.act = "idle"; if (Math.hypot(h.x - s.x, h.z - s.z) < 1.7) { this.seat(s, h); s.gx = s.x; s.gz = s.z; } return true;
  }
  /** Tiro, baioneta ou estilhaço no cavalo. Morto, joga o cavaleiro no chão. */
  hurt(s: Soldier, v: number) {
    const S = this.sim, h = s.horse!; h.hp -= v; h.hitT = S.t; S.events.push({ k: "hit", x: s.x, y: S.ter.at(s.x, s.z) + 1.1, z: s.z }); s.mor -= 4; if (h.hp > 0) return;
    h.st = "dead"; h.by = null; h.x = s.x; h.z = s.z; h.face = s.face; h.v = 0; this.killed++; S.events.push({ k: "horse", x: s.x, z: s.z }); s.horse = null; s.up = false; s.v = 0; s.foe = null; s.sup = Math.min(1, s.sup + 0.45); s.mor -= 8; s.x = clamp(s.x + Math.cos(s.face) * 1.1, 2, W - 2); s.z = clamp(s.z - Math.sin(s.face) * 1.1, 2, D - 2);
    if (S.rng.next() < 0.22) S.wound(s, null, false);
  }
  /** Lugar do cavaleiro na formação. */
  sit(s: Soldier) {
    const c = s.c, [x, z] = this.sim.slot(s), lag = Math.hypot(x - s.x, z - s.z), rush = c.order.k === "retreat" || c.order.k === "attack" || c.sup > 0.25; s.pose = 0; s.low = false; s.act = "idle"; s.target = null; s.gx = x; s.gz = z; s.cvx = NaN;
    s.pace = c.moving ? (rush ? 3 : 1.8) + Math.min(0.5, lag * 0.05) : lag > 8 ? 2.2 : 1.1;
  }
  /** Quantos, ao redor do alvo, estão de pé e de frente: baioneta cerrada que o cavalo recusa. */
  private wall(f: Soldier, s: Soldier) { const a = Math.atan2(s.x - f.x, s.z - f.z); let n = 0; this.sim.near(f.x, f.z, 3.4, (o) => { if (o.side === f.side && o.st === "ok" && !o.medic && o.pose < 2 && o.sup < 0.6 && !o.up && Math.abs(angDiff(o.face, a)) < 1.1) n++; }); return n; }
  /** Golpe a cavalo. Verdadeiro: parou para lutar; falso: segue galopando. */
  strike(s: Soldier, dt: number): boolean {
    const S = this.sim, f = s.foe!, d = Math.hypot(f.x - s.x, f.z - s.z), r = S.rng; s.meleeT -= dt; if (d > 2.6) return false; const ditch = S.ter.dig[S.ter.idx(f.x, f.z)] < -0.4;
    if (s.v > 4.2) { // de passagem, com todo o peso
      if (s.meleeT > 0) return false; s.meleeT = 0.7; const w = this.wall(f, s), firm = w >= 4, back = Math.abs(angDiff(f.face, Math.atan2(s.x - f.x, s.z - f.z))) > 1.7; S.events.push({ k: "clash", x: s.x, z: s.z });
      let p = (f.up ? 0.3 : firm ? 0.2 : 0.7) * (0.75 + 0.25 * s.skill) * (1 - s.fat * 0.3); if (back || f.st === "rout") p += 0.18; if (ditch) p *= 0.35;
      if (r.next() < p) S.wound(f, s, true, 0.12); else { f.mor -= 9 * (1.35 - f.brave); f.sup = Math.min(1, f.sup + 0.2); }
      if (firm || ditch) { s.v *= 0.3; if (r.next() < 0.07 * w) { if (r.next() < 0.65) this.hurt(s, r.range(0.5, 1.1)); else S.wound(s, f, true); } }
      else { s.foe = null; s.thinkT = 0.45; s.gx = clamp(s.x + Math.sin(s.face) * 14, 3, W - 3); s.gz = clamp(s.z + Math.cos(s.face) * 14, 3, D - 3); } // passa por cima e procura outro
      return false;
    }
    s.act = "melee"; s.pose = 0; s.v = 0; s.face += clamp(angDiff(s.face, Math.atan2(f.x - s.x, f.z - s.z)), -4 * dt, 4 * dt); if (!f.foe && f.st === "ok" && !f.medic) f.foe = s;
    if (s.meleeT <= 0) { s.meleeT = r.range(0.9, 1.5); S.events.push({ k: "clash", x: s.x, z: s.z }); const p = 0.085 * s.skill * (ditch ? 0.4 : 1) * (1 + 0.4 * Math.min(2, f.attackers - 1)) / f.skill; if (r.next() < p) S.wound(f, s, true); else f.mor -= 3 * (1.3 - f.brave); }
    return true;
  }
  tick(dt: number) {
    const S = this.sim, T = S.ter;
    for (const h of this.horses) {
      h.px = h.x; h.pz = h.z; h.pface = h.face; if (h.st === "dead" || h.st === "gone") { h.v = 0; continue; } const s = h.by;
      if (h.st === "up") {
        if (!s || s.horse !== h || !s.up) { h.st = "loose"; h.by = null; h.t = 0; continue; }
        if (s.st === "ok" || s.st === "rout") { h.px = s.px; h.pz = s.pz; h.pface = s.pface; h.x = s.x; h.z = s.z; h.face = s.face; h.v = s.v; continue; }
        s.up = false; s.horse = null; h.by = null; h.st = s.st === "gone" ? "gone" : "loose"; h.t = 0; if (s.st !== "gone") s.v = 0; continue;
      }
      if (h.st === "tied") { h.v = 0; if (s && (s.st === "dead" || s.st === "gone" || s.st === "evac")) h.by = null; if (S.wild.alight && S.wild.warmth(h.x, h.z) > 0.2) { h.st = "loose"; h.t = 0; } continue; }
      // solto: dispara assustado para a retaguarda e lá fica pastando
      h.t += dt; if (S.men.some((m) => m.horse === h && m.st === "ok" && Math.hypot(m.x - h.x, m.z - h.z) < 12)) { h.v *= 1 - dt * 4; continue; }
      const z = D - 34 - h.seed * 22, gx = clamp(h.x + (h.seed - 0.5) * 60, 12, W - 12), dz = z - h.z, L = Math.hypot(gx - h.x, dz); let hot = 0; if (S.wild.alight) hot = S.wild.warmth(h.x, h.z);
      const go = dz > 6 || h.t < 5 || hot > 0.1, sp = go ? (h.t < 12 ? 7.5 : 3.2) * Math.max(0.4, T.speedAt(h.x, h.z)) : 0; h.v += (sp - h.v) * Math.min(1, dt * 1.5); if (h.v < 0.05) { h.v = 0; continue; }
      const a = Math.atan2((gx - h.x) / L + Math.sin(h.t * 0.7 + h.seed * 9) * 0.5, dz / L); h.face += clamp(angDiff(h.face, a), -2 * dt, 2 * dt); const nx = h.x + Math.sin(h.face) * h.v * dt, nz = h.z + Math.cos(h.face) * h.v * dt; if (T.cov[T.idx(nx, nz)] > 0.7) h.face += dt * 3 * (h.seed < 0.5 ? 1 : -1); h.x = clamp(nx, 2, W - 2); h.z = clamp(nz, 2, D - 2);
    }
  }
}
