// Mestre e recruta: nas horas calmas, o veterano procura um recruta da companhia e treina com ele, ali mesmo no posto.
// Só leva até soldado feito: veterano, só no fogo. Como o resto da mente, não gasta o sorteio do jogo.
import { sorte } from "./gente.ts";
import type { Mente } from "./mente.ts";
import { angDiff, clamp, hypot } from "./rng.ts";
import { D, W } from "./terrain.ts";
import type { Company, Soldier } from "./types.ts";
import { nivelDe, TREINADO } from "./vida.ts";

/** Uma lição: o mestre vem (`t` < 0) e os dois passam pelos tempos dela. `x`, `z`: onde o recruta está. */
export interface Aula { m: Soldier; r: Soldier; ini: number; t: number; mira: boolean; ritmo: number; x: number; z: number; f: number; fez: number; deu: boolean }
/** Quando cada parte acaba, em segundos: explica, primeiro exercício, corrige, segundo exercício, despede-se. */
const FIM = [5, 16, 20, 32, 38];
/** O que o mestre diz ao começar, no meio e no fim, e o que o recruta responde: frases do repertório de cada lado. */
const DIZ: [number[], number[], number[], number[]][] = [[[23, 11], [2, 17], [13, 29], [19, 4, 9]], [[16, 8], [2, 13], [12, 15], [11, 10]]];
/** Experiência por segundo de exercício; metros que o mestre anda; segundos entre uma lição e outra; homens por lição ao mesmo tempo. */
const ENSINA = 0.003, LONGE = 24, FOLGA = 25, POR = 14;

export class Licao {
  aulas: Aula[] = []; private M: Mente; private volta: Float32Array;
  constructor(M: Mente) { this.M = M; this.volta = new Float32Array(M.sim.men.length).fill(-99); }
  get on() { return this.M.on.licao && this.M.on.vida; }
  de(s: Soldier) { return this.aulas.find((a) => a.m === s || a.r === s); }
  private xp(s: Soldier) { return this.M.gente.todos[s.id].xp; }
  /** Hora de treinar: posto firme, inimigo longe e nada por fazer. */
  private calma(c: Company) { return c.active > 3 && c.id >= 0 && !c.band && !c.cav && !c.moving && c.cd > 190 && c.sup < 0.05 && (c.order.k === "hold" || (c.order.k === "entrench" && !!c.trench && this.M.sim.ter.done(c.trench) >= 1)) && c.watch !== "vigilia" && !c.works.length && !c.trench?.want && this.M.sim.t - c.orderT > 20; }
  /** Com obra na vala, a companhia não dispensa muita gente. */
  private obra(c: Company) { return !!c.trench && !!this.M.sim.homes.all.get(c.trench)?.L.some((o) => o.p < 1); }
  private pode(s: Soldier) { return s.act === "idle" && s.rank === 0 && !s.gunner && !s.porter && !s.off && !s.away && !s.box && !s.fin && s.rest <= 0 && s.load >= 1 && s.pose !== 2 && s.sleep > 0.3 && s.food > 0.2 && this.volta[s.id] < this.M.sim.t && this.M.gente.livre(s) && !this.M.gente.com(s); }

  /** Uma vez por segundo: encerra o que não dá para continuar e junta mais um par por companhia. */
  tick() {
    const S = this.M.sim, t = S.t; for (const a of [...this.aulas]) if (!this.vale(a)) this.acaba(a);
    if (!this.on) return; for (const c of S.cos) {
      if (sorte(c.id + this.M.sal, t | 0, 101) > 0.07 || !this.calma(c) || this.aulas.filter((a) => a.m.c === c).length >= (this.obra(c) ? 1 : Math.ceil(c.active / POR))) continue;
      const V = c.men.filter((m) => nivelDe(this.xp(m)) === "veterano" && this.pode(m)), R = V.length ? c.men.filter((m) => nivelDe(this.xp(m)) === "recruta" && this.pode(m)) : []; if (!R.length) continue;
      // volta ao mestre de antes, se ele está livre; senão, o mais perto e mais camarada
      let par: { m: Soldier; r: Soldier; p: [number, number] } | null = null, bv = 0; for (const m of V) for (const r of R) { const d = hypot(m.x - r.x, m.z - r.z); if (d > LONGE) continue; const v = (0.5 + this.M.gente.de(m).jeito.camarada + (this.M.gente.de(r).mestre?.name === m.name ? 1.5 : 0)) / (6 + d); if (v <= bv) continue; const p = this.lugar(m, r); if (p) { bv = v; par = { m, r, p }; } }
      if (par) this.abre(par.m, par.r, par.p);
    }
  }
  /** Ao lado do recruta, um pouco à frente: sem ninguém, no mesmo chão e fora do mato. */
  private lugar(m: Soldier, r: Soldier): [number, number] | null {
    const S = this.M.sim, f = this.frente(r), y = S.ter.at(r.x, r.z), l = sorte(m.name, r.name, 102) < 0.5 ? 1 : -1; for (const [a, b] of [[l, 0.25], [-l, 0.25], [l, -0.3], [-l, -0.3]]) {
      const x = r.x + Math.cos(f) * a * 0.92 + Math.sin(f) * b, z = r.z - Math.sin(f) * a * 0.92 + Math.cos(f) * b; if (x < 3 || z < 3 || x > W - 3 || z > D - 3 || S.ter.at(x, z) < 0.1 || Math.abs(S.ter.at(x, z) - y) > 0.3 || S.ter.cov[S.ter.idx(x, z)] > 0.3) continue;
      let cheio = false; S.near(x, z, 0.62, (o) => { if (o !== m && o !== r && o.st !== "dead") cheio = true; }); if (!cheio) return [x, z];
    } return null;
  }
  private frente(r: Soldier) { const c = r.c; return c.trench && r.station >= 0 ? this.M.sim.frente(r) : c.h; }
  private abre(m: Soldier, r: Soldier, [x, z]: [number, number]) {
    const t = this.M.sim.t, q = (k: number) => sorte(m.name, t | 0, k); m.cvx = NaN; m.target = null; m.off = { k: "licao", st: "go", x, z, bed: -2, t: 0, f: Math.atan2(r.x - x, r.z - z) };
    this.aulas.push({ m, r, ini: t, t: -1, mira: q(103) < 0.4, ritmo: 0.85 + 0.35 * q(104), x: r.x, z: r.z, f: this.frente(r), fez: 0, deu: false });
  }
  private vale(a: Aula) {
    const { m, r } = a, c = m.c; if (!this.on || m.st !== "ok" || r.st !== "ok" || m.gun || r.gun || r.c !== c || m.off?.k !== "licao" || c.cd < 150 || c.sup > 0.05 || c.moving || c.watch === "vigilia") return false;
    return a.t < 0 ? hypot(r.x - a.x, r.z - a.z) < 0.6 && this.pode(r) : r.off?.k === "licao";
  }
  private acaba(a: Aula) {
    const i = this.aulas.indexOf(a), S = this.M.sim, t = S.t, G = this.M.gente; if (i < 0) return; this.aulas.splice(i, 1);
    for (const s of [a.m, a.r]) { if (s.off?.k === "licao") { if (s.st === "ok") S.camp[s.side].back(s); else s.off = null; } this.volta[s.id] = t + FOLGA * (0.6 + sorte(s.name, t | 0, 105)); G.gestos.delete(s.id); } const q = G.conversas.find((o) => o.a === a.m && o.aula); if (q) q.fim = t;
  }

  /** Um passo de quem está fora do posto por causa da lição: já chegou ou espera. Falso: acabou. */
  passo(s: Soldier, dt: number): boolean {
    const a = this.de(s), o = s.off!; if (!a || !this.vale(a)) { if (a) this.acaba(a); else this.M.sim.camp[s.side].back(s); return false; }
    s.v = 0; s.low = false; if (s === a.m) { if (a.t < 0) this.chega(a); a.t += dt; this.dirige(a, dt); }
    if (!s.off) return false; const T = a.t / a.ritmo, p = FIM.findIndex((q) => T < q), mestre = s === a.m, treina = p === 1 || p === 3, vala = !!s.c.trench && s.station >= 0 && s.c.trench.st[s.station].p > 0.5;
    s.pose = vala ? 1 : 0; const quer = mestre ? o.f! : a.f; s.face += clamp(angDiff(s.face, quer), -2 * dt, 2 * dt);
    s.act = !mestre && treina ? ((p === 1) === a.mira ? "aim" : "load") : "idle"; return true;
  }
  /** O mestre chegou: o recruta larga o posto e presta atenção. */
  private chega(a: Aula) {
    const { m, r } = a, G = this.M.gente, S = this.M.sim, t = S.t, k = a.ritmo, L = DIZ[m.side], um = (q: number[], n: number) => q[(sorte(m.name, t | 0, n) * q.length) | 0]; a.t = 0; r.cvx = NaN; r.target = null;
    r.off = { k: "licao", st: "on", x: r.x, z: r.z, bed: -2, t: 0, f: a.f, aluno: true }; const falas = [{ a: true, n: um(L[0], 106), t: t + 0.8 * k }, { a: true, n: um(L[1], 107), t: t + 17 * k }, { a: false, n: um(L[3], 108), t: t + 32.4 * k }, { a: true, n: um(L[2], 109), t: t + 35.2 * k }];
    G.conversas = G.conversas.filter((q) => q.a !== m && q.b !== m && q.a !== r && q.b !== r); G.conversas.push({ a: m, b: r, t, fim: t + FIM[4] * k, falas, aula: true }); this.M.conta.licoes++;
  }
  private dirige(a: Aula, dt: number) {
    const { m, r } = a, G = this.M.gente, T = a.t / a.ritmo, p = FIM.findIndex((q) => T < q); if (p < 0) return this.acaba(a);
    const em = (q: number) => T >= q && T - dt / a.ritmo < q; // os gestos do mestre: mostra a arma, pousa a mão no ombro, aponta o campo
    if (em(8)) G.gesto(m, "aponta", r, 3); else if (em(17)) G.gesto(m, "aponta", { x: m.x + Math.sin(a.f) * 60, z: m.z + Math.cos(a.f) * 60 }, 3); else if (em(24)) G.gesto(m, "ombro", r, 4);
    if (p !== 1 && p !== 3) return; const P = G.de(r), v = Math.min(ENSINA * dt, TREINADO - P.xp); if (v > 0) { a.fez += v; this.M.vida.treina(r, v, m); }
    if (!a.deu && p === 3) { a.deu = true; P.mestre = { side: m.side, name: m.name }; G.anota(r, "aprendeu", m); G.anota(m, "ensinou", r); G.amiga(m, r, 0.3, 0.12); }
  }
}
