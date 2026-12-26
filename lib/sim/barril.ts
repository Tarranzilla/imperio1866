// Barris de água de campanha: cada lado tem oito, postos no chão como a caixa de munição. Retirado, o barril volta à reserva com a água que tinha; a reserva os torna a encher devagar.
import { clamp, hypot } from "./rng.ts";
import { planBox, type BoxPlan } from "./plan.ts";
import { CABE_BARRIL } from "./balde.ts";
import type { Trench } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Side } from "./types.ts";

/** Quantos cada lado tem ao todo, e segundos para a reserva repor um balde de água num barril. */
export const BARRIS = 8; const REPOE = 40;
/** `n`: baldes de água dentro dele; `posto`: está no campo; `was`: a proteção que havia no chão antes dele. */
export interface Barril { barril: true; id: number; side: Side; x: number; z: number; face: number; n: number; trench: Trench | null; was: number; posto: boolean }

export class Barris {
  todos: [Barril[], Barril[]]; version = 0; private S: Sim; private rel = 0;
  constructor(S: Sim) { this.S = S; const L = (side: Side) => Array.from({ length: BARRIS }, (_, id): Barril => ({ barril: true, id, side, x: 0, z: 0, face: 0, n: CABE_BARRIL, trench: null, was: 0, posto: false })); this.todos = [L(0), L(1)]; }
  campo(side: Side) { return this.todos[side].filter((b) => b.posto); }
  resta(side: Side) { return BARRIS - this.campo(side).length; }
  plano(side: Side, x: number, z: number): BoxPlan { return planBox(this.S, side, x, z, true); }
  /** Põe no campo o mais cheio da reserva. */
  poe(side: Side, p: BoxPlan): Barril | null {
    if (!p.ok) return null; let b: Barril | null = null; for (const q of this.todos[side]) if (!q.posto && (!b || q.n > b.n)) b = q; if (!b) return null;
    const T = this.S.ter, i = T.idx(p.x, p.z); Object.assign(b, { x: p.x, z: p.z, face: p.face, trench: p.trench, was: T.cov[i], posto: true }); T.cov[i] = Math.max(T.cov[i], 0.4); this.muda(); return b;
  }
  tira(b: Barril) { if (!b.posto) return; b.n = this.S.balde.aguas.find((a) => a.dono === b)?.cheia ?? b.n; b.posto = false; b.trench = null; this.S.ter.cov[this.S.ter.idx(b.x, b.z)] = b.was; this.muda(); }
  private muda() { this.version++; this.S.balde.fontes(); }
  /** Encosta um barril na vala, o mais perto possível de (x, z). */
  naVala(t: Trench, side: Side, x: number, z: number): Barril | null {
    if (!this.resta(side)) return null; const u = clamp((x - t.a.x) * t.ux + (z - t.a.z) * t.uz, 1, Math.max(1, t.L - 1));
    for (const d of [0, 3, -3, 6, -6, 9, -9, 13, -13]) { const k = u + d; if (k < 0.5 || k > t.L - 0.5) continue; const b = this.poe(side, this.plano(side, t.a.x + t.ux * k - t.fx * 2, t.a.z + t.uz * k - t.fz * 2)); if (b) return b; } return null;
  }
  /** O computador: um barril para cada vala guarnecida que não tem água ao lado. Sem reserva, recolhe os que ficaram para trás. */
  computador(side: Side) {
    const S = this.S, visto = new Set<Trench>(); for (const c of S.cos) {
      const t = c.trench; if (c.side !== side || !t || !c.active || !c.dug || c.moving || t.kind > 1 || visto.has(t) || c.cd < 60) continue; visto.add(t); const x = (t.a.x + t.b.x) / 2, z = (t.a.z + t.b.z) / 2; if (S.balde.aguas.some((a) => a.side === side && hypot(a.x - x, a.z - z) < t.L / 2 + 8)) continue;
      if (!this.resta(side)) { const b = this.campo(side).find((b) => !S.cos.some((q) => q.side === side && q.active && (q.trench === b.trench && !!b.trench || hypot(q.cx - b.x, q.cz - b.z) < 50))); if (!b) return; this.tira(b); }
      const q = t.L * 0.28; if (this.naVala(t, side, t.a.x + t.ux * q, t.a.z + t.uz * q)) return; // um de cada vez
    }
  }
  /** Uma vez por segundo: a reserva se enche, e o inimigo entorna o barril que ninguém guarda. */
  tick(dt: number) {
    if ((this.rel -= dt) > 0) return; this.rel = 1; const S = this.S;
    for (const L of this.todos) for (const b of L) {
      if (!b.posto) { b.n = Math.min(CABE_BARRIL, b.n + 1 / REPOE); continue; }
      let foe = 0, own = 0; S.near(b.x, b.z, 12, (s, d) => { if (s.st !== "ok" || s.medic) return; if (s.side === b.side) own++; else if (d < 5) foe++; }); if (!foe || own) continue;
      const { x, z } = b; this.tira(b); b.n = 0; S.msg(b.side, "O inimigo entorna um barril de água: ele volta vazio à reserva", x, z);
    }
  }
}
