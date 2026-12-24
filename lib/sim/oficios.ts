// O que cada um fazia antes da guerra. Cinco ofícios servem à companhia; os outros só contam de onde o homem veio.
// Como o resto da mente, não gasta o sorteio do jogo: tudo sai do nome do homem.
import { sorte } from "./gente.ts";
import type { Item, Piece } from "./homes.ts";
import type { Mente } from "./mente.ts";
import type { Company, Side, Soldier } from "./types.ts";

export type Oficio = "carpinteiro" | "cavador" | "cozinheiro" | "barbeiro" | "tocador";
/** Que parte da tropa tem cada um. */
const PARTE: [Oficio, number][] = [["carpinteiro", 0.08], ["cavador", 0.08], ["cozinheiro", 0.06], ["barbeiro", 0.06], ["tocador", 0.06]];
const NOME: Record<Oficio, [string, string]> = { carpinteiro: ["carpinteiro", "carpinteiro"], cavador: ["poceiro", "poceiro"], cozinheiro: ["cozinheiro", "cozinheiro"], barbeiro: ["barbeiro e tratava feridas", "barbeiro e tratava feridas"], tocador: ["tocador de pandeiro", "tocador de flauta"] };
const OUTROS: [string[], string[]] = [["lavrador", "vaqueiro", "pescador", "tropeiro", "alfaiate", "sapateiro", "caixeiro", "carregador do porto", "seringueiro", "canoeiro"], ["lavrador", "peão de estância", "ervateiro", "canoeiro", "oleiro", "tropeiro", "sapateiro", "pescador"]];
export const oficioDe = (name: number): Oficio | "" => { let u = sorte(name, 44); for (const [k, p] of PARTE) if ((u -= p) < 0) return k; return ""; };
/** A música da roda: batidas por minuto e quantas tem uma frase. */
export const RODA = { bpm: 92, frase: 8 } as const;
/** O que era antes da guerra, em palavras. */
export const antesDe = (side: Side, name: number) => { const k = oficioDe(name), L = OUTROS[side]; return k ? NOME[k][side] : L[(sorte(name, 45) * L.length) | 0]; };
/** Peça que se faz com a pá; as outras são de madeira. */
export const comPa = (it: Item) => it.k === "alcova" || it.k === "ramal" || it.k === "cova" || (["poste", "barraca", "toldo", "varal", "fogueira"] as Piece[]).includes(it.k) && it.p < 0.45;
/** Segundos na panela, entre uma porção e outra e até o próximo rancho; quanto cada porção mata a fome; segundos de música e de descanso; metros em que se ouve. */
const RANCHO = { panela: 50, serve: 5, volta: 120, come: 0.25, perto: 4.2 }, MUSICA = { toca: 45, volta: 50, ouve: 6, longe: 16 };

export class Oficios {
  /** Quem toca agora, e até quando. */
  readonly tocam = new Map<Soldier, number>(); private M: Mente; private rancho = new Map<number, number>(); private volta = new Map<number, number>();
  constructor(M: Mente) { this.M = M; }
  get on() { return this.M.on.oficios; }
  /** O ofício que serve à tropa; vazio para quem já tem outra função. */
  de(s: Soldier): Oficio | "" { return !this.on || s.medic || s.gunner || s.porter || s.rank === 1 || s.c.id < 0 || s.c.band ? "" : oficioDe(s.name); }
  private sabe(s: Soldier, it: Item) { return this.de(s) === (comPa(it) ? "cavador" : "carpinteiro"); }
  /** Quanto rende na obra, e quanto mais longe se vai buscar quem entende dela. */
  obra(s: Soldier, it: Item) { return this.sabe(s, it) ? 1.8 : 1; }
  longe(s: Soldier, it: Item) { return this.sabe(s, it) ? 0.35 : 1; }
  /** Na trincheira e no socorro, a conta é em volta da média: o exército inteiro rende o mesmo que antes. */
  cava(s: Soldier) { return this.on ? 1 + 0.4 * ((this.de(s) === "cavador" ? 1 : 0) - 0.08) : 1; }
  cura(s: Soldier) { return this.on ? 1 + 0.6 * ((this.de(s) === "barbeiro" ? 1 : 0) - 0.06) : 1; }

  /** Uma vez por segundo: o rancho na fogueira e a música na roda. */
  tick() {
    const S = this.M.sim, t = S.t; for (const [s, ate] of this.tocam) if (t > ate || !this.on || !this.sentado(s)) this.para(s); if (!this.on) return;
    for (const c of S.cos) { if (c.id < 0 || c.band || !c.trench || !c.active || c.moving || c.cd < 150 || c.sup > 0.05) continue; if (t > (this.rancho.get(c.id) ?? 0)) this.cozinha(c); this.toca(c); }
  }
  private sentado(s: Soldier) { return s.st === "ok" && s.act === "sit" && s.off?.k === "roda" && s.off.st === "on" && !s.foe && s.c.cd > 130; }

  // ---------- rancho ----------
  /** O cozinheiro vai à fogueira da companhia quando há gente com fome. */
  private cozinha(c: Company) {
    const S = this.M.sim, H = S.homes, h = H.all.get(c.trench!); if (!h || c.watch === "vigilia" || (c.order.k !== "hold" && c.order.k !== "entrench") || c.men.some((m) => m.off?.k === "rancho")) return; const fome = c.men.filter((m) => m.st === "ok" && m.food < 0.7).length; if (fome < 3) return;
    const it = h.L.filter((o) => o.k === "fogueira" && o.p >= 1 && H.good(o)).sort((a, b) => (b.com ? 1 : 0) - (a.com ? 1 : 0))[0]; if (!it || c.men.concat(...S.cos.filter((q) => q !== c && q.trench === c.trench).map((q) => q.men)).some((m) => m.off?.k === "rancho" && m.off.item === it)) return;
    const s = H.idle(c).find((m) => this.de(m) === "cozinheiro"); if (!s) return; let p: [number, number, number] | null = null, bd = 0.5; // de pé ao lado da panela, longe de quem está sentado
    for (let k = 0; k < 12; k++) { const a = it.f + k * 0.5236, x = it.x + Math.sin(a) * 0.8, z = it.z + Math.cos(a) * 0.8; if (Math.abs(S.ter.at(x, z) - S.ter.at(it.x, it.z)) > 0.25) continue; let d = 9; for (const o of h.L) for (const q of o.seats) d = Math.min(d, Math.hypot(q.x - x, q.z - z)); if (d > bd + 0.01) { bd = d; p = [x, z, a + Math.PI]; } }
    this.rancho.set(c.id, S.t + (p ? RANCHO.volta : 30)); if (p) s.off = { k: "rancho", st: "go", x: p[0], z: p[1], bed: -2, t: 0, f: p[2], item: it, end: RANCHO.panela };
  }
  /** Na panela: mexe, serve quem está em volta e chama quem tem fome. Falso: acabou. */
  rancha(s: Soldier, dt: number): boolean {
    const S = this.M.sim, H = S.homes, o = s.off!, it = o.item!, c = s.c, C = S.camp[s.side]; if (!this.on || o.t > o.end! || !H.good(it)) { C.back(s); return false; } s.act = "cook"; s.pose = 0; s.low = false; s.face = o.f!;
    if (((o.t / RANCHO.serve) | 0) === (((o.t - dt) / RANCHO.serve) | 0)) return true; const roda = c.men.filter((m) => m.st === "ok" && m.off?.k === "roda" && Math.hypot(m.off.x - it.x, m.off.z - it.z) < RANCHO.perto), w = roda.filter((m) => m.off!.st === "on" && m.food < 0.9).sort((a, b) => a.food - b.food)[0];
    if (w) { w.food = Math.min(1, w.food + RANCHO.come); w.mor = Math.min(Math.max(w.mor, 90), w.mor + 1); this.M.conta.porcoes++; if (!o.h) { o.h = 1; this.M.gente.anota(s, "cozinhou"); } }
    if (roda.filter((m) => m.food < 0.9).length < 3) { // chama mais um para a roda
      const m = H.idle(c).filter((q) => q !== s && q.food < 0.7).sort((a, b) => a.food - b.food)[0]; if (m) { let b: { it: Item; q: Item["seats"][number] } | null = null, bd = RANCHO.perto; for (const i of H.all.get(it.t)?.L ?? []) if (i.p >= 1 && H.good(i)) for (const q of i.seats) { const d = Math.hypot(q.x - it.x, q.z - it.z); if (q.h >= 0 && d < bd && Math.hypot(q.x - s.x, q.z - s.z) > 0.5 && H.open(q, m)) { bd = d; b = { it: i, q }; } } if (b) { const q = b.q; q.by = m; m.off = { k: "roda", st: "go", x: q.x, z: q.z, bed: -2, t: 0, f: q.f, h: q.h, item: b.it, end: 30 }; } }
    } return true;
  }

  // ---------- música ----------
  /** Entre os que podem ir para a roda, o tocador, se faz falta. */
  musico(L: Soldier[]): Soldier | undefined { if (!this.on) return; const s = L.find((m) => this.de(m) === "tocador" && this.M.sim.t > (this.volta.get(m.name) ?? 0)); return s && !s.c.men.some((m) => m.off?.k === "roda" && this.de(m) === "tocador") ? s : undefined; }
  /** Sentado com pelo menos um companheiro, e sem outra música por perto, o tocador toca. */
  private toca(c: Company) {
    const t = this.M.sim.t; for (const s of c.men) { if (!s.off || s.off.k !== "roda" || this.tocam.has(s) || s.off.item?.k === "mesa" || this.de(s) !== "tocador" || !this.sentado(s) || t < (this.volta.get(s.name) ?? 0) || this.M.gente.com(s)) continue;
      if (!c.men.some((m) => m !== s && this.sentado(m) && Math.hypot(m.x - s.x, m.z - s.z) < MUSICA.ouve) || [...this.tocam.keys()].some((o) => Math.hypot(o.x - s.x, o.z - s.z) < MUSICA.longe)) continue;
      const d = MUSICA.toca * (0.7 + 0.5 * sorte(s.name, t | 0, 111)); this.tocam.set(s, t + d); s.off.end = Math.max(s.off.end ?? 0, s.off.t + d); this.M.conta.musicas++; this.M.gente.gestos.delete(s.id); this.M.gente.anota(s, "tocou");
    }
  }
  private para(s: Soldier) { this.tocam.delete(s); this.volta.set(s.name, this.M.sim.t + MUSICA.volta); }
  /** Está com o instrumento na mão. */
  tocando(s: Soldier) { return this.tocam.size > 0 && this.tocam.has(s) && s.act === "sit" && s.st === "ok"; }
  /** Quanto a música descansa quem está sentado por perto. */
  ouve(s: Soldier) { if (!this.tocam.size) return 1; for (const o of this.tocam.keys()) if (o.side === s.side && o !== s && Math.hypot(o.x - s.x, o.z - s.z) < MUSICA.ouve) return 1.6; return 1; }
}
