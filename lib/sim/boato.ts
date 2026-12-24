// Boato e pânico: o vulto que vira alarme na noite e o exagero de quem foge. Corre pelas mesmas vozes da notícia.
// Oficial, bandeira, banda e homem corajoso cortam a corrente. O abalo tem teto: um boato assusta uma companhia, nunca a desfaz.
import { hypot } from "./rng.ts";
import { sorte } from "./gente.ts";
import type { Mente } from "./mente.ts";
import type { Nova } from "./noticia.ts";
import { art } from "./planos.ts";
import type { Company, Soldier } from "./types.ts";

/** Abaixo desta moral, o boato já não pesa (a debandada começa em 13). Pontos que uma companhia pode perder por boato em um minuto, por homem. */
export const PISO = 28, TETO = 7;
export class Boato {
  /** Companhias em alarme agora: quando começou, onde foi o vulto e se já se sabe que era falso. */ alarmes = new Map<number, { c: Company; f: Nova; t: number; falso: boolean }>();
  private M: Mente; private ouviu: Float32Array; private tirou: Float32Array; private qual: Int32Array; private gasto = new Map<number, { t: number; v: number }>(); private conta = new Map<number, number>(); private ultimo = new Map<number, number>();
  /** Quem vai desmentir cada boato, e quando: leva uns segundos para entender o que houve e se fazer ouvir. */ private cortes = new Map<number, { o: Soldier; f: Nova; t: number }>();
  constructor(M: Mente) { this.M = M; const n = M.sim.men.length; this.ouviu = new Float32Array(n).fill(-999); this.tirou = new Float32Array(n); this.qual = new Int32Array(n).fill(-1); }
  /** Quem não se deixa levar: oficial, porta-bandeira, homem de muita coragem, ou qualquer um com a banda tocando ao lado. */
  firme(o: Soldier) { return o.rank > 0 || o.brave > 0.86 || (o.c.music > 0.35 && o.brave > 0.45); }
  /** Este homem acabou de ouvir. */
  ouve(o: Soldier, f: Nova, bocas: number) {
    if (!this.M.on.boato || o.medic) return; const S = this.M.sim, t = S.t; if (f.morta) return;
    if (this.firme(o) && sorte(o.name, f.id, 21) < 0.55 + (o.rank ? 0.3 : 0)) { if (!this.cortes.has(f.id)) this.cortes.set(f.id, { o, f, t: t + 4 + 9 * sorte(o.name, f.id, 22) }); return; } if (t - this.ouviu[o.id] < 60 || o.mor < PISO) return; this.ouviu[o.id] = t;
    const g = this.gasto.get(o.c.id), q = g && t - g.t < 60 ? g : { t, v: 0 }, teto = TETO * Math.max(1, o.c.active) - q.v; if (teto <= 0) { this.gasto.set(o.c.id, q); return; } let k = 0; S.near(o.x, o.z, 9, (p) => { if (p.side === o.side && p.st === "ok" && p !== o && this.firme(p)) k++; });
    const v = Math.min(teto, o.mor - PISO, (9 * (1.2 - o.brave)) / (1 + k * 0.8) / Math.sqrt(1 + bocas * 0.15)); if (v <= 0) return; o.mor -= v; this.tirou[o.id] = v; this.qual[o.id] = f.id; o.sup = Math.min(1, o.sup + 0.05); q.v += v; this.gasto.set(o.c.id, q); this.M.conta.assustados++;
  }
  /** "É mentira, voltem aos lugares": a notícia morre ali, e quem se assustou recobra boa parte do ânimo. */
  private corta(o: Soldier, f: Nova) { const S = this.M.sim; f.morta = true; this.M.conta.cortados++; this.M.gente.anota(o, "cortou"); S.near(o.x, o.z, 14, (p) => { if (p.side === o.side && p.st === "ok" && this.qual[p.id] === f.id) { p.mor += this.tirou[p.id] * 0.7; this.qual[p.id] = -1; } }); const a = this.alarmes.get(f.de); if (a?.f === f && !a.falso) { a.falso = true; S.msg(o.side, `Alarme falso n${art(a.c)} ${a.c.name} do ${a.c.b.short}: ${o.rank === 1 ? (o === o.c.men[0] ? "o capitão" : "o sargento") : o.rank === 2 ? "o porta-bandeira" : "um soldado"} acalma a tropa`, o.x, o.z); } }
  /** Uma vez por segundo. */
  tick() {
    const S = this.M.sim, N = this.M.noticia, t = S.t; for (const [k, a] of this.alarmes) if (t - a.t > 40) this.alarmes.delete(k);
    for (const [k, q] of this.cortes) if (t >= q.t) { this.cortes.delete(k); if (!q.f.morta && q.o.st === "ok") this.corta(q.o, q.f); }
    // o vulto: de noite, em campo calado, quem vigia vê mais do que há
    if (S.light < 0.35) for (const c of S.cos) { if (!c.active || c.band || c.moving || c.cd < 90 || c.sup > 0.05 || c.active < 6 || S.t - (this.ultimo.get(-9 - c.side) ?? -999) < 70 || sorte(c.id + this.M.sal, t | 0, 31) > 0.0015) continue; const L = c.men.filter((s) => s.st === "ok" && !s.off && s.rank === 0 && !this.firme(s)); if (!L.length) continue; const m = L.sort((a, b) => a.brave - b.brave)[(sorte(c.id + this.M.sal, t | 0, 32) * Math.min(5, L.length)) | 0], a = c.h + (sorte(c.id + this.M.sal, t | 0, 33) - 0.5) * 1.6, d = 45 + 40 * sorte(c.id + this.M.sal, t | 0, 34); this.ultimo.set(-9 - c.side, t); const f = N.boato(m, m.x + Math.sin(a) * d, m.z + Math.cos(a) * d, 20 + ((sorte(c.id + this.M.sal, t | 0, 35) * 6) | 0) * 10); this.alarmes.set(c.id, { c, f, t, falso: false }); this.M.conta.vultos++; this.M.gente.anota(m, "vulto"); S.msg(c.side, `Alarme n${art(c)} ${c.name} do ${c.b.short}: um vulto na noite`, m.x, m.z); }
    // o fugitivo: passa por outra companhia contando mais do que viu
    for (const s of S.men) { if (s.st !== "rout" || s.medic || (this.conta.get(s.id) ?? -999) > t - 45 || sorte(s.name, t | 0, 41) > 0.35) continue; let o: Soldier | null = null; S.near(s.x, s.z, 8, (p) => { if (!o && p.side === s.side && p.st === "ok" && !p.medic && p.c !== s.c && !p.foe && p.off?.k !== "dormir") o = p; }); if (!o) continue; const q = o as Soldier; this.conta.set(s.id, t); if (S.t - (this.ultimo.get(q.c.id + 100) ?? -999) < 40) continue; this.ultimo.set(q.c.id + 100, t); let n = 0; for (const e of S.known[s.side]) if (hypot(e.x - s.x, e.z - s.z) < 120) n++;
      const f = N.boato(q, s.c.tx || s.x, s.c.tz || s.z, Math.max(30, Math.round((n * (1.8 + 1.4 * sorte(s.name, 7))) / 10) * 10)); this.M.conta.exageros++; this.ouve(q, f, 1); }
  }
}
