// A vida na trincheira: quem fica muito tempo no mesmo lugar vai se ajeitando.
// Cada vala guarda a sua história (`age`: segundos de sossego com gente dentro) e, de tempos em tempos, um soldado de folga faz mais uma peça.
// O plano de cada vala é só dela: sorteado do número da vala, com as peças simples antes das trabalhosas.
import { Rng, angDiff, clamp, hypot } from "./rng.ts";
import { D, HOSPITAL, W, type Station, type Trench } from "./terrain.ts";
import { ETAPAS, V0, VB, V1, fora, local, mundo, naCamara, noCorredor, ocupa, parede, passagem, planta, terra, type Comodo, type Peca, type Tipo } from "./comodo.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier } from "./types.ts";

export const PIECES = ["fogueira", "esteira", "bau", "lenha", "banco", "poste", "toldo", "alcova", "cadeira", "mesa", "varal", "barraca", "ramal", "cova", "escora", "tarimba", "telhado"] as const;
export type Piece = (typeof PIECES)[number];
const NAMES: Record<Piece, string> = { fogueira: "uma fogueira", esteira: "uma esteira", bau: "um baú", lenha: "uma pilha de lenha", banco: "um banco", poste: "um poste com lampião", toldo: "um toldo", alcova: "uma alcova coberta", cadeira: "uma cadeira", mesa: "uma mesa", varal: "um varal", barraca: "uma barraca", ramal: "um corredor", cova: "uma cova", escora: "uma escora", tarimba: "uma cama", telhado: "um telhado" };
/** `r`: espaço que ocupa; `solid`: raio que não se atravessa; `v`: metros atrás da linha da vala; `work`: segundos de um homem. */
export const SPEC: Record<Piece, { r: number; solid: number; v: number; work: number }> = {
  fogueira: { r: 1.7, solid: 0.45, v: 5.2, work: 14 }, esteira: { r: 1, solid: 0, v: 1.25, work: 8 }, bau: { r: 0.6, solid: 0.42, v: 3, work: 10 }, lenha: { r: 0.8, solid: 0.55, v: 3.7, work: 12 }, banco: { r: 1, solid: 0.35, v: 3.7, work: 14 }, poste: { r: 0.4, solid: 0.14, v: 2.7, work: 14 },
  toldo: { r: 1.5, solid: 0, v: 1.7, work: 24 }, alcova: { r: 1.7, solid: 0, v: 2.9, work: 40 }, cadeira: { r: 0.7, solid: 0.3, v: 3.4, work: 16 }, mesa: { r: 1.6, solid: 0.55, v: 5.2, work: 26 }, varal: { r: 1.7, solid: 0, v: 6.6, work: 14 }, barraca: { r: 1.8, solid: 0, v: 6.6, work: 34 },
  // peças do dormitório: o lugar vem da planta (`comodo.ts`), não de `v`
  ramal: { r: 1.2, solid: 0, v: 3.2, work: 24 }, cova: { r: 1.6, solid: 0, v: 5.6, work: 44 }, escora: { r: 0.9, solid: 0, v: 3.9, work: 11 }, tarimba: { r: 1, solid: 0, v: 4.9, work: 9 }, telhado: { r: 1.4, solid: 0, v: 4.9, work: 20 },
};
/** `burn`: segundos que leva para arder (0: não pega fogo); `catch`: facilidade de pegar; `lo` e `hi`: altura da parte que um tiro encontra; `hard`: chance de armar a espoleta da granada. */
export const STUFF: Record<Piece, { burn: number; catch: number; lo: number; hi: number; hard: number }> = {
  fogueira: { burn: 0, catch: 0, lo: 0, hi: 0.5, hard: 0.2 }, esteira: { burn: 18, catch: 0.7, lo: 0, hi: 0.12, hard: 0 }, bau: { burn: 45, catch: 0.35, lo: 0, hi: 0.5, hard: 0.5 }, lenha: { burn: 75, catch: 0.8, lo: 0, hi: 0.5, hard: 0.7 }, banco: { burn: 40, catch: 0.35, lo: 0, hi: 0.45, hard: 0.4 }, poste: { burn: 38, catch: 0.3, lo: 0, hi: 2.1, hard: 0.4 },
  toldo: { burn: 30, catch: 0.9, lo: 1.3, hi: 2.3, hard: 0.1 }, alcova: { burn: 60, catch: 0.4, lo: 0.6, hi: 1.4, hard: 0.7 }, cadeira: { burn: 26, catch: 0.4, lo: 0, hi: 0.9, hard: 0.2 }, mesa: { burn: 45, catch: 0.4, lo: 0, hi: 0.8, hard: 0.4 }, varal: { burn: 20, catch: 0.8, lo: 1, hi: 1.75, hard: 0 }, barraca: { burn: 32, catch: 0.9, lo: 0, hi: 1.5, hard: 0.15 },
  ramal: { burn: 0, catch: 0, lo: 0, hi: 0, hard: 0 }, cova: { burn: 0, catch: 0, lo: 0, hi: 0, hard: 0 }, escora: { burn: 60, catch: 0.2, lo: 0, hi: 1.1, hard: 0.6 }, tarimba: { burn: 30, catch: 0.6, lo: 0, hi: 0.3, hard: 0.1 }, telhado: { burn: 55, catch: 0.6, lo: 1.1, hi: 2, hard: 0.7 },
};
/** Lugar para sentar (`h`: altura do assento) ou para deitar (`h` = -1). */
export interface Seat { x: number; z: number; f: number; h: number; by: Soldier | null }
/** `com`: cômodo de que faz parte, com `e`, a etapa da obra, e `w`, a largura em vezes a do molde. */
export interface Item { com?: Comodo; e?: number; w?: number; id: number; k: Piece; t: Trench; x: number; z: number; f: number; u: number; p: number; r: number; solid: number; look: number; side: Side; seats: Seat[]; by: Soldier | null; cells: { i: number; d: number }[]; hp: number; fire: number; char: number; rot: number }
// `hp`: 1 inteira, 0 em pedaços. `fire`: segundos de fogo que restam. `char`: quanto já virou carvão. `rot`: ruína queimada, de 0 (de pé) a 1 (desaba)
export interface Home { t: Trench; age: number; plan: Piece[]; n: number; L: Item[]; lit: boolean; wait: number; salas: Sala[] }
/** Um cômodo da vala. `com`: a planta; nulo se o terreno não deixou, ausente enquanto ninguém pensou nele. `vez`: quantas vezes já se tentou traçar; `quando`: hora de tentar de novo ou de refazer o que quebrou; `fez`: já ficou pronto uma vez. */
export interface Sala { tipo: Tipo; com?: Comodo | null; vez: number; quando: number; fez: boolean }
const CHAMA: Record<Tipo, [string, (P: Item[]) => string]> = { dormitorio: ["um dormitório", (P) => `o dormitório: ${P.filter((o) => o.k === "tarimba").length} camas`], descanso: ["uma área de descanso", () => "a área de descanso: fogueira, bancos e mesa"] };
/** Segundos de sossego até a peça de número `n`: as primeiras logo, as outras cada vez mais espaçadas. */
export const due = (n: number) => 15 + 28 * n + 6 * n * n;

export class Homes {
  all = new Map<Trench, Home>(); version = 0; built = 0; lost = 0; burned = 0; private every = new Map<number, Item[]>(); private sim: Sim; private clock = 0; private ids = 1; private grid = new Map<number, Item[]>(); private rng: Rng;
  private obras: { h: Home; com: Comodo; x: number; z: number; r: number; murado: boolean }[] = []; private terra = new Map<Item, { c: { i: number; d: number }; q: { i: number; d: number }; y: number; de?: number }[]>(); // dormitórios de pé; terra que cada peça já tirou ou pôs
  constructor(sim: Sim, seed: number) { this.sim = sim; this.rng = new Rng(seed * 31 + 7); }
  get items() { return [...this.all.values()].flatMap((h) => h.L); }
  home(t: Trench): Home {
    let h = this.all.get(t); if (h) return h; const r = new Rng(t.id * 977 + 13), mix = (L: Piece[]) => { for (let i = L.length - 1; i > 0; i--) { const j = r.int(i + 1); [L[i], L[j]] = [L[j], L[i]]; } return L; };
    const len = hypot(t.b.x - t.a.x, t.b.z - t.a.z), max = clamp(Math.round(len / 2.6), 3, 10); // o tamanho da vala limita: ajeitada, não atulhada
    const plan = [...mix(["fogueira", "esteira", r.next() < 0.5 ? "bau" : "lenha"]), ...mix(["banco", "poste", "toldo", "alcova"]), ...mix(["mesa", "cadeira", "varal", "barraca", "poste", "esteira"])] as Piece[];
    if (t.dois) plan.splice(0, plan.length, ...(["esteira", "esteira", "esteira"] as Piece[]).slice(0, Math.max(1, Math.round(len / 9)))); // com barreira nas costas, não há terreiro: só o que cabe no fundo da vala
    h = { t, age: 0, plan: plan.slice(0, max), n: 0, L: [], lit: false, wait: 0, salas: (["dormitorio", "descanso"] as Tipo[]).map((tipo) => ({ tipo, vez: 0, quando: 0, fez: false })) }; this.all.set(t, h); return h;
  }

  // ---------- lugares ----------
  /** Ponto do fundo da vala, na altura `u`, onde cabe um homem deitado ao comprido sem encostar no barranco. */
  private flat(t: Trench, u: number) { const F = this.frame(t), f = Math.atan2(F.ux, F.uz); let b: { x: number; z: number } | null = null, br = 0.2; for (const v of t.dois ? [0, 0.2, -0.2] : [1.3, 1.1, 0.9]) { const p = F.at(u, v), r = this.rough(p.x, p.z, f); if (r < br - 0.02) { br = r; b = p; } } return b; }
  private frame(t: Trench) { const L = hypot(t.b.x - t.a.x, t.b.z - t.a.z) || 1, ux = (t.b.x - t.a.x) / L, uz = (t.b.z - t.a.z) / L, bx = -Math.sin(t.face), bz = -Math.cos(t.face); return { L, ux, uz, at: (u: number, v: number) => ({ x: t.a.x + ux * u + bx * v, z: t.a.z + uz * u + bz * v }) }; }
  /** Cabe ali, atrás da vala, um recanto da turma? */
  cabe(t: Trench, x: number, z: number, r: number) { return this.free(t, "bau", x, z, r); }
  private free(t: Trench, k: Piece, x: number, z: number, r: number): boolean {
    const S = this.sim, T = S.ter, inside = k === "esteira" || k === "toldo" || k === "alcova"; if (x < 5 || z < 5 || x > W - 5 || z > D - 5) return false;
    for (const H of this.all.values()) for (const { com: o } of H.salas) if (o) { const [a, v] = local(o, x, z); if (ocupa(o, x, z, inside ? r + 0.3 : 2.1 + r * 0.4) || noCorredor(o, a, v, r + 0.2, -0.5)) return false; }
    for (const h of this.all.values()) for (const o of h.L) if (hypot(o.x - x, o.z - z) < o.r + r + 0.25 && !((k === "toldo" && o.k === "esteira") || (k === "esteira" && o.k === "toldo"))) return false;
    if (S.mente.canto.ocupa(x, z, r)) return false; for (const o of T.trenches) if (o !== t && T.onTrench(o, x, z, r + 2.4)) return false;
    if (HOSPITAL.some((q) => hypot(q.x - x, q.z - z) < 14) || S.art.guns.some((g) => hypot(g.x - x, g.z - z) < 4) || S.supply.some((q) => q.boxes.some((b) => hypot(b.x - x, b.z - z) < r + 1.2)) || S.barris?.todos.some((L) => L.some((b) => b.posto && hypot(b.x - x, b.z - z) < r + 1))) return false;
    let lo = 1e9, hi = -1e9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a * r * 0.8, Z = z + b * r * 0.8, i = T.idx(X, Z); if (T.cov[i] > 0.25 || T.base[i] < 0.55) return false; if (!inside && T.dig[i] < -0.2) return false; lo = Math.min(lo, T.base[i]); hi = Math.max(hi, T.base[i]); } return hi - lo < 0.55 + r * 0.25;
  }
  private place(h: Home, k: Piece, side: Side): Item | null {
    const t = h.t, F = this.frame(t), q = SPEC[k], R = this.rng, T = this.sim.ter; if (k === "alcova" && T.fixed(t)) return null; const m = Math.min(q.r + 0.3, F.L / 2);
    for (let n = 0; n < 14; n++) {
      const u = R.range(m, F.L - m), p = k === "esteira" ? this.flat(t, u) : F.at(u, q.v + (q.v > 3 ? R.range(-0.4, 0.8) : 0)); if (!p || !this.free(t, k, p.x, p.z, q.r)) continue;
      const it: Item = { id: this.ids++, k, t, x: p.x, z: p.z, f: t.face + (q.v > 3 ? R.range(-0.25, 0.25) : 0), u, p: 0, r: q.r, solid: q.solid, look: R.next(), side, seats: [], by: null, cells: [], hp: 1, fire: 0, char: 0, rot: 0 }, sit = (a: number, b: number, f: number, y: number) => { const c = Math.cos(it.f), s = Math.sin(it.f); it.seats.push({ x: it.x + a * c + b * s, z: it.z - a * s + b * c, f: it.f + f, h: y, by: null }); };
      const along = Math.PI / 2;
      if (k === "fogueira") for (const a of [0.2, 1.7, 3.3, 4.9]) sit(Math.sin(a) * 1.35, Math.cos(a) * 1.35, a + Math.PI, 0);
      else if (k === "mesa") for (const a of [along, -along, 0]) sit(Math.sin(a) * 0.95, Math.cos(a) * 0.85, a + Math.PI, 0.44);
      else if (k === "banco") { sit(-0.4, 0, Math.PI, 0.42); sit(0.4, 0, Math.PI, 0.42); } else if (k === "cadeira") sit(0, 0, Math.PI, 0.44);
      else if (k === "toldo") { sit(-0.6, -0.05, 0, 0); sit(0.5, -0.05, 0, 0); } else if (k === "esteira") sit(0, 0, along, -1);
      else if (k === "alcova") { sit(0, 0.55, along, -1); sit(0, -0.2, along, -1); } else if (k === "barraca") { sit(-0.5, 0, 0, -1); sit(0.5, 0, 0, -1); }
      if (k === "alcova") { const c = Math.cos(t.face), s = Math.sin(t.face); for (let z = Math.floor(p.z - 3); z <= p.z + 3; z++) for (let x = Math.floor(p.x - 3); x <= p.x + 3; x++) { const a = (x - p.x) * c - (z - p.z) * s, b = (x - p.x) * s + (z - p.z) * c; if (Math.abs(a) <= 1.9 && b > -1.5 && b < 1.7) { const i = T.idx(x, z); if (T.dig[i] > -0.5) it.cells.push({ i, d: -0.85 }); } } }
      return it;
    }
    return null;
  }

  // ---------- trabalho ----------
  /** Um homem trabalhou `dt` segundos nesta peça. Verdadeiro quando ela fica pronta. */
  labor(it: Item, dt: number): boolean {
    const was = it.p; const q = it.com && it.cells.length ? 20 : 10; it.p = Math.min(1, it.p + dt / SPEC[it.k].work / (it.w ?? 1)); if ((was * q | 0) !== (it.p * q | 0) || it.p >= 1) { this.version++; if (it.cells.length) this.dig(it); }
    if (it.com && !was && it.k === "cova") this.index(); if (it.p < 1) return false; if (it.com) { if (was < 1) { this.built++; if (it.cells.length) this.sim.ter.navDirty = true; } return true; } if (was < 1) { this.built++; this.tell(it); if (it.cells.length) { let bs = it.t.st[0], bd = 1e9; for (const s of it.t.st) { const d = hypot(s.x - it.x, s.z - it.z); if (d < bd) { bd = d; bs = s; } } bs.cells.push(...it.cells); this.sim.ter.navDirty = true; } } return true; // a alcova vira parte da vala: cratera, aterro e desmanche valem para ela também
  }
  private told = [-99, -99];
  /** Conta ao comandante o que a tropa fez, sem repetir a toda hora. */
  private tell(it: Item) { const S = this.sim, c = it.by?.c ?? S.cos.find((q) => q.trench === it.t); if (!c || S.t - this.told[it.side] < 25) return; this.told[it.side] = S.t; S.msg(it.side, `${c.name} do ${c.b.short} fez ${NAMES[it.k]} na trincheira`, it.x, it.z); }
  private dig(it: Item) { const T = this.sim.ter; if (it.com) return this.cava(it); for (const c of it.cells) { const v = c.d * it.p; if (v < T.dig[c.i]) { T.dig[c.i] = v; T.H[c.i] = T.base[c.i] + v; T.dirty.push(c.i); } } T.digVersion++; }
  private index() { this.grid.clear(); this.every.clear(); for (const o of this.items) { const k = ((o.z / 4) | 0) * 200 + ((o.x / 4) | 0), l = this.every.get(k); if (l) l.push(o); else this.every.set(k, [o]); } for (const o of this.items) if (o.solid) { const k = ((o.z / 4) | 0) * 200 + ((o.x / 4) | 0), l = this.grid.get(k); if (l) l.push(o); else this.grid.set(k, [o]); } this.version++;
    this.obras = []; for (const h of this.all.values()) for (const { com: c } of h.salas) if (c && h.L.some((o) => o.com === c)) { const K = c.caixa, m = mundo(c, (K[0] + K[1]) / 2, (V0 + V1) / 2); this.obras.push({ h, com: c, ...m, r: hypot((K[1] - K[0]) / 2, V1 / 2) + 1.6, murado: h.L.some((o) => o.com === c && o.k === "cova" && o.p > 0) }); } }
  private drop(h: Home, o: Item) { if (!h.L.includes(o)) return; h.L = h.L.filter((q) => q !== o); for (const q of o.seats) q.by = null; this.terra.delete(o); this.lost++; this.index(); }
  /** Peça que ainda serve: de pé, sem fogo e com a sua vala no lugar. */
  good(o: Item) { return !o.fire && !o.char && !!this.all.get(o.t)?.L.includes(o) && this.sim.ter.trenches.includes(o.t); }
  private base(o: Item) { const T = this.sim.ter; return o.k === "toldo" || o.k === "alcova" ? T.base[T.idx(o.x, o.z)] : T.at(o.x, o.z); }
  /** Quem estava sentado, deitado ou trabalhando ali larga tudo. */
  private rouse(o: Item) { for (const q of o.seats) { const s = q.by; if (s?.off && hypot(s.off.x - q.x, s.off.z - q.z) < 0.1) s.sup = Math.max(s.sup, 0.4); q.by = null; } o.by = null; }
  /** A peça se despedaça: `f` é a força do golpe, na direção (dx, dz); com 0 ela só desaba. A tropa recomeça mais tarde. */
  smash(o: Item, dx: number, dz: number, f: number) {
    const h = this.all.get(o.t); if (!h?.L.includes(o) || (o.com && (o.cells.length || o.p <= 0 || o.k === "ramal" || o.k === "cova"))) return; this.sim.events.push({ k: "smash", item: o, y: this.base(o), dx, dz, f, all: true }); this.rouse(o); this.drop(h, o);
    if (o.com) { h.L.push(this.novo(h, o.com, o.com.pecas.find((q) => q.k === o.k && q.e === o.e && hypot(mundo(o.com!, q.a, q.v).x - o.x, mundo(o.com!, q.a, q.v).z - o.z) < 0.01)!, o.side)); const q = h.salas.find((q) => q.com === o.com); if (q) q.quando = this.sim.t + 25; this.index(); return; } // volta para a fila do cômodo, no mesmo lugar
    const i = h.plan.lastIndexOf(o.k, h.n - 1); if (h.n > 0 && i >= 0) { h.plan.splice(i, 1); h.n--; h.plan.splice(h.n, 0, o.k); } h.age = Math.min(h.age, due(h.n) - 30);
  }
  /** Tira `v` da resistência. Perto do fim, a peça entorta; sem nenhuma, se despedaça. */
  hurt(o: Item, v: number, dx: number, dz: number, f: number) {
    if (o.com && (o.p <= 0 || o.k === "ramal" || o.k === "cova")) return;
    if ((o.hp -= v / (0.4 + 0.6 * o.p)) <= (o.char > 0.5 ? 0.45 : 0)) return this.smash(o, dx, dz, f); this.version++; this.sim.events.push({ k: "smash", item: o, y: this.base(o), dx, dz, f: f * 0.6, all: false });
  }
  /** Pega fogo. Verdadeiro quando acendeu agora. */
  light(o: Item): boolean { const q = STUFF[o.k]; if (!q.burn || o.fire || o.char || o.p < 0.2) return false; o.fire = q.burn * this.rng.range(0.8, 1.25); o.char = 0.01; this.burned++; this.rouse(o); this.version++; return true; }
  /** A peça que um tiro encontra neste ponto do voo. Pela própria peça amiga ele passa por cima. */
  struck(x: number, y: number, z: number, side: Side, r = 0): Item | null {
    if (!this.every.size) return null; const a = (x / 4) | 0, b = (z / 4) | 0;
    for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) for (const o of this.every.get(j * 200 + i) ?? []) { if (o.side === side || o.p < 0.2 || o.k === "ramal" || o.k === "cova") continue; const q = STUFF[o.k], u = y - this.base(o); if (u > -0.1 && u >= q.lo * o.p - 0.1 && u <= q.hi * o.p + 0.05 && hypot(o.x - x, o.z - z) < Math.max(0.3, o.r * 0.75) + r) return o; } return null;
  }
  hard(o: Item) { return STUFF[o.k].hard; }
  /** Estouro: em pedaços o que está perto, avariado o que está em volta. Brasas e lampiões quebrados põem fogo no resto. */
  blast(x: number, z: number, R: number) {
    this.sim.mente.canto.estouro(x, z, R);
    const near = this.items.map((o) => ({ o, d: hypot(o.x - x, o.z - z) - o.r * 0.4 })).filter((q) => q.d < R + 3.2); if (!near.length) return; const spill = near.some(({ o, d }) => d < R && o.p >= 1 && (o.k === "fogueira" || (o.k === "poste" && this.sim.light < 0.6)) && !!this.all.get(o.t)?.lit);
    for (const { o, d } of near) { const L = hypot(o.x - x, o.z - z) || 1, dx = (o.x - x) / L, dz = (o.z - z) / L, k = 1 - Math.max(0, d - R) / 3.2; if (this.rng.next() < STUFF[o.k].catch * (spill ? 0.8 : 0.35) * k) this.light(o); if (d < R) this.smash(o, dx, dz, 1 - Math.max(0, d) / (R * 1.6)); else this.hurt(o, 0.75 * k * this.rng.range(0.6, 1.2), dx, dz, 0.45 * k); }
  }
  /** Um segundo de fogo: consome, passa para o que está perto e para o capim. Depois de queimada, a ruína fica de pé por um tempo e desaba. */
  /** Um balde de água sobre as peças em chamas perto de (x, z). A que mal começou a arder se salva; devolve quantas se apagam. */
  apaga(x: number, z: number) { let n = 0; for (const o of this.items) if (o.fire > 0 && hypot(o.x - x, o.z - z) < o.r + 0.6) { if ((o.fire -= 13) <= 0 || o.char < 0.3) { n++; o.fire = 0; if (o.char < 0.6) { o.char = 0; o.rot = 0; } else { o.char = 1; o.rot = 0.01; } } this.version++; } return n; }
  private blaze(o: Item) {
    const S = this.sim, r = this.rng;
    if (o.fire > 0) {
      const life = STUFF[o.k].burn; o.fire = Math.max(0, o.fire - 1); o.char = Math.min(1, o.char + 1.15 / life); this.version++; S.ter.puff(o.x, o.z, 0.12);
      for (const q of this.items) if (q !== o && !q.fire && !q.char && r.next() < 0.05 * STUFF[q.k].catch * clamp(1.6 - (hypot(q.x - o.x, q.z - o.z) - (q.r + o.r) * 0.6), 0, 1)) this.light(q);
      if (r.next() < 0.02) S.wild.ignite(o.x + r.range(-2, 2), o.z + r.range(-2, 2)); if (o.fire <= 0) { o.char = 1; o.rot = 0.01; }
    } else { const was = o.rot; o.rot += 1 / (45 + o.look * 90); if ((was * 20 | 0) !== (o.rot * 20 | 0)) this.version++; if (o.rot >= 1) this.smash(o, 0, 0, 0); }
  }
  /** Desvia quem anda das peças sólidas. */
  dodge(x: number, z: number): [number, number] {
    if (!this.grid.size) return [x, z]; const a = (x / 4) | 0, b = (z / 4) | 0;
    for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) for (const o of this.grid.get(j * 200 + i) ?? []) { if (o.p < 0.3) continue; const dx = x - o.x, dz = z - o.z, d = hypot(dx, dz), r = o.solid + 0.22; if (d < r && d > 1e-3) { x = o.x + (dx / d) * r; z = o.z + (dz / d) * r; } } return [x, z];
  }

  // ---------- quem usa ----------
  open(q: Seat, me: Soldier) { const s = q.by; if (s && s !== me && s.st === "ok" && s.off && hypot(s.off.x - q.x, s.off.z - q.z) < 0.1) return false; return true; }
  /** Cama feita pela tropa, livre e perto: esteira, alcova ou barraca. */
  bed(s: Soldier, calm: boolean): Seat | null {
    const t = s.c.trench, h = t && this.all.get(t); if (!h) return null; let b: Seat | null = null, bd = 30;
    const cama = this.camaLivre(s, calm); if (cama) { cama.by = s; return cama; }
    for (const o of h.L) if (o.p >= 1 && !o.char && o.k !== "tarimba" && (calm || o.k !== "barraca")) for (const q of o.seats) if (q.h < 0 && this.open(q, s)) { const d = hypot(q.x - s.x, q.z - s.z); if (d < bd) { bd = d; b = q; } } if (b) b.by = s; return b;
  }
  /** A tarimba livre mais perto, no dormitório da vala deste homem. */
  camaLivre(s: Soldier, calm: boolean): Seat | null { return calm || s.c.cd > 90 ? this.tarimba(s.c.trench, s, 40) : null; }
  /** A mesma coisa, numa vala qualquer. */
  tarimba(t: Trench | null, s: Soldier, bd = 210): Seat | null {
    const h = t && this.all.get(t); if (!h?.salas[0].com) return null; let b: Seat | null = null;
    for (const o of h.L) if (o.k === "tarimba" && o.p >= 1 && !o.char) for (const q of o.seats) if (this.open(q, s)) { const d = hypot(q.x - s.x, q.z - s.z); if (d < bd) { bd = d; b = q; } } return b;
  }
  /** A peça a que pertence este lugar. */
  dono(t: Trench | null, q: Seat) { return (t && this.all.get(t)?.L.find((o) => o.seats.includes(q))) || null; }
  /** De folga no posto, à disposição para uma obra ou para a roda. */
  idle(c: Company) { if (c.em && this.sim.t < c.em.d + 30) return []; /* acabou de mudar de lugar na vala */ return c.men.filter((s) => s.st === "ok" && !s.off && !s.foe && !s.up && !s.gun && !s.help && !s.away && s.rank === 0 && s.rest <= 0 && s.station >= 0 && s.act === "idle" && s.sup < 0.05 && s.load >= 1 && s.ammo >= 10); }
  tick(dt: number) {
    if ((this.clock -= dt) > 0) return; this.clock = 1; const S = this.sim, T = S.ter; if (!S.living) return;
    for (const h of [...this.all.values()]) {
      if (!T.trenches.includes(h.t)) { for (const o of [...h.L]) this.drop(h, o); this.all.delete(h.t); continue; }
      h.lit = false; for (const o of [...h.L]) {
        if (o.char) this.blaze(o); else if (S.wild.alight && this.rng.next() < STUFF[o.k].catch * (S.wild.umida(o.x, o.z) ? 0.08 : 0.3) * S.wild.glowAt(o.x, o.z)) this.light(o);
        if (!o.com && SPEC[o.k].v > 3 && T.dig[T.idx(o.x, o.z)] < -0.4) this.drop(h, o); // cavaram por cima
      }
      for (const q of h.salas) if (q.com && (h.t.raze || T.trenches.some((o) => o !== h.t && T.done(o) > 0.05 && o.st.some((p) => o.id > h.t.id && p.p > 0 && ocupa(q.com!, p.x, p.z, 0.4))))) this.abandona(h, q); // a vala vai ser tapada, ou outra obra passa por cima
    }
    S.wild.hearths = this.items.filter((o) => o.fire > 0);
    for (const c of S.cos) {
      const t = c.trench; if (!t || t.kind || t.raze || c.moving || c.band || !c.active || (c.order.k !== "hold" && c.order.k !== "entrench") || T.done(t) < 0.9 || !T.onTrench(t, c.cx, c.cz, 12)) continue;
      const h = this.home(t), calm = c.cd > 60 && c.sup < 0.15 && !t.want && !c.works.length, close = c.cd < 130; h.lit = true; // `close`: com o inimigo à vista, só o que fica dentro da vala ou colado nela
      if (!calm) { h.wait = 0; continue; } h.age++; h.wait++; if (h.wait < 6) continue; if (!close && this.comodo(c, h)) continue;
      const open = h.L.filter((q) => q.p < 1 && !q.char && !q.com); let o: Item | null = null;
      if (open.length < (c.active >= 14 ? 2 : 1) && h.n < h.plan.length && h.age >= due(h.n)) { const near = close ? h.plan.findIndex((k, i) => i >= h.n && SPEC[k].v < 4) : h.n; if (near < 0) { if (!open.length) continue; } else { h.plan.splice(h.n, 0, ...h.plan.splice(near, 1)); const k = h.plan[h.n++]; o = this.place(h, k, c.side); if (o) { h.L.push(o); this.index(); open.push(o); } } }
      for (const o of open) for (let k = c.men.filter((s) => s.st === "ok" && s.off?.item === o && s.off.k === "obra").length; k < (SPEC[o.k].work > 12 ? 2 : 1); k++) { // dois homens por peça, um de cada lado
        let w: Soldier | null = null, bd = 60; for (const s of this.idle(c)) { const d = hypot(s.x - o.x, s.z - o.z) * S.mente.oficios.longe(s, o); if (d < bd) { bd = d; w = s; } } if (!w) break; { const r = Math.max(0.75, o.solid + 0.45), eu = w, cheio = (a: number) => { let v = false; S.near(o.x + Math.sin(a) * r, o.z + Math.cos(a) * r, 0.5, (m) => { if (m !== eu && m.st === "ok" && m.off?.k === "licao") v = true; }); return v; }; let a = Math.atan2(w.x - o.x, w.z - o.z) + (k ? 1.9 : 0); for (const g of [0.8, -0.8, 1.6, -1.6]) if (cheio(a)) a += g; /* não em cima de quem ensina ou aprende */ o.by = w; w.off = { k: "obra", st: "go", x: o.x + Math.sin(a) * r, z: o.z + Math.cos(a) * r, bed: -2, t: 0, item: o }; } }
      if (c.cd > 180 && this.rng.next() < 0.3) this.meet(c, h);
    }
  }

  // ---------- os cômodos ----------
  /** Um segundo de obra nos cômodos desta vala, um de cada vez. Verdadeiro enquanto há o que fazer neles: os móveis soltos esperam. */
  private comodo(c: Company, h: Home): boolean {
    if (h.t.dois) return false; const S = this.sim, t = h.t; if (h.age < 40 || c.active < 10) { if (!h.salas.some((q) => q.com)) return false; } else h.salas.forEach((q, n) => { // os dois são traçados logo, para um deixar lugar ao outro
      if (q.com || q.vez >= 3 || S.t < q.quando) return; const r = new Rng(t.id * 613 + q.vez * 71 + 5 + n * 3001); q.vez++; q.com = planta(S.ter, t, r, (x, z, d) => this.free(t, "cova", x, z, d), q.tipo); if (!q.com) q.quando = S.t + 150;
    }); for (const q of h.salas) if (q.com && this.sala(c, h, q, q.com)) return true; return false;
  }
  private sala(c: Company, h: Home, q: Sala, com: Comodo): boolean {
    const S = this.sim, t = h.t; if (!h.L.some((o) => o.com === com)) {
      if (c.active < 10) { q.com = undefined; q.vez--; return false; } // pouca gente: solta o lugar, sem gastar a tentativa
      if (q.tipo === "descanso") h.plan = h.plan.filter((k, i) => i < h.n || (k !== "fogueira" && k !== "mesa" && k !== "banco" && k !== "cadeira")); // já vai haver tudo isso lá
      terra(S.ter, com); this.etapa(h, com, 0, c.side); for (const q of S.cos) if (q.trench === t && q.men.some((s) => s.back > 2)) q.layoutN = -1; // a reserva abre espaço
      S.msg(c.side, `${c.name} do ${c.b.short} começou ${CHAMA[q.tipo][0]} atrás da trincheira`, com.x, com.z);
    }
    if (S.t >= q.quando) this.estrago(h, com); const P = h.L.filter((o) => o.com === com); let e = P.reduce((a, o) => (o.p < 1 ? Math.min(a, o.e!) : a), 99);
    if (e === 99) { e = P.reduce((a, o) => Math.max(a, o.e!), -1) + 1; if (e >= ETAPAS.length) { if (!q.fez) { q.fez = true; S.msg(c.side, `${c.name} do ${c.b.short} terminou ${CHAMA[q.tipo][1](P)}`, com.x, com.z); } return false; } this.etapa(h, com, e, c.side); return true; }
    if (S.t < q.quando) return false; // há pouco caiu uma granada aqui
    const gente = S.cos.filter((q) => q.trench === t).flatMap((q) => q.men).filter((s) => s.st === "ok" && s.off?.k === "obra" && s.off.item?.com === com), max = Math.min(6, Math.max(1, Math.floor(c.active * 0.35))); let n = gente.length;
    for (let volta = 0; volta < 3 && n < max; volta++) for (const o of h.L) { // um homem em cada peça, depois o segundo, depois o terceiro
      if (o.com !== com || o.e !== e || o.p >= 1 || o.char || n >= max || gente.filter((s) => s.off!.item === o).length !== volta) continue; const l = this.postos(o).find(([a, v]) => { const p = mundo(com, a, v); return !gente.some((s) => hypot(s.off!.x - p.x, s.off!.z - p.z) < 0.7); }); if (!l) continue;
      const p = mundo(com, l[0], l[1]); let w: Soldier | null = null, bd = 60; for (const s of this.idle(c)) { const d = hypot(s.x - p.x, s.z - p.z) * S.mente.oficios.longe(s, o); if (d < bd) { bd = d; w = s; } } if (!w) return true; o.by = w; w.off = { k: "obra", st: "go", x: p.x, z: p.z, bed: -2, t: 0, item: o }; gente.push(w); n++;
    }
    return true;
  }
  /** Lugares de onde se trabalha numa peça do cômodo, em (a, v): sempre do lado de dentro. */
  private postos(o: Item): [number, number][] {
    const c = o.com!, [a, v] = local(c, o.x, o.z), M = 0.425; switch (o.k) {
      case "ramal": return [[0, 3.5], [0, 2.3]]; case "cova": return [[a - M, 5], [a + M, 5.3], [a, 6.6]]; case "telhado": return [[a - M, VB + 0.35], [a + M, VB + 0.35]]; case "tarimba": return [[a, VB + 0.35]];
      case "escora": { const g = o.f - c.f, x = Math.cos(g), y = Math.sin(g); return [[a - y * 0.6 - x * 0.38, v + x * 0.6 - y * 0.38], [a - y * 0.6 + x * 0.38, v + x * 0.6 + y * 0.38]]; } // de frente para a parede
      case "poste": return [[a, V1 - 0.65]]; case "bau": return [[a + (a < 0 ? 0.85 : -0.85), v - 0.1]]; case "fogueira": return [[a, v + 0.8], [a, v - 0.8]]; case "mesa": return [[a, v + 0.95], [a, v - 0.75]]; // sem pisar nos bancos
      default: { const g = o.f - c.f, x = Math.sin(g), y = -Math.cos(g); return [[a + x * 0.75, v + y * 0.75], [a + x * 0.75 - y * 0.7, v + y * 0.75 + x * 0.7]]; } // de frente para o assento
    }
  }
  private novo(h: Home, com: Comodo, q: Peca, side: Side): Item {
    const S = SPEC[q.k], it: Item = { com, e: q.e, id: this.ids++, k: q.k, t: h.t, ...mundo(com, q.a, q.v), f: com.f + q.f, u: com.u + q.a, p: 0, r: S.r, solid: S.solid, look: this.rng.next(), side, seats: [], by: null, w: q.w, cells: q.cells, hp: 1, fire: 0, char: 0, rot: 0 };
    if (q.k === "tarimba") it.seats.push({ x: it.x, z: it.z, f: it.f + Math.PI, h: -1, by: null }); // quem dorme de costas tem a cabeça para trás de `f`
    if (q.k === "banco") for (const a of [-0.4, 0.4]) it.seats.push({ x: it.x + a * Math.cos(it.f), z: it.z - a * Math.sin(it.f), f: it.f, h: 0.42, by: null });
    if (q.k === "mesa") for (const g of [Math.PI / 2, -Math.PI / 2, 0]) { const a = Math.sin(g) * 0.95, b = Math.cos(g) * 0.85, k = Math.cos(it.f), s = Math.sin(it.f); it.seats.push({ x: it.x + a * k + b * s, z: it.z - a * s + b * k, f: it.f + g + Math.PI, h: 0.44, by: null }); } return it;
  }
  private etapa(h: Home, com: Comodo, e: number, side: Side) { for (const q of com.pecas) if (q.e === e) h.L.push(this.novo(h, com, q, side)); this.index(); }
  /** A terra da peça entra na conta da vala (`sala`) com o que já foi cavado, e não com o que falta: aterro e desmanche acertam o chão a qualquer hora. `y`: altura do piso pronto; `de`: fundo do estrago, quando é conserto. */
  private cava(it: Item) {
    const T = this.sim.ter, A = (it.t.sala ??= { x: it.x, z: it.z, p: 1, cells: [] }); let L = this.terra.get(it); if (!L) { L = it.cells.map((q) => { const c = { i: q.i, d: 0 }; A.cells.push(c); return { c, q, y: T.base[q.i] + q.d }; }); this.terra.set(it, L); }
    for (const e of L) { const { c, q } = e, o = T.dig[c.i]; if (e.de !== undefined) { c.d = e.de + (q.d - e.de) * clamp(it.p * 2 - 1, 0, 1); T.dig[c.i] = c.d; if (it.p >= 1) e.de = undefined; } else { c.d = q.d * it.p; if (q.d < 0 ? c.d >= o : o < 0 || c.d <= o) continue; T.dig[c.i] = c.d; } T.H[c.i] = T.base[c.i] + T.dig[c.i]; T.dirty.push(c.i); } T.digVersion++;
  }
  /** Granada no piso: a cova volta à obra, para a tropa tapar o buraco antes de refazer o que estava em cima. */
  private estrago(h: Home, com: Comodo) {
    const T = this.sim.ter; for (const it of h.L) if (it.com === com) { const L = it.p >= 1 && this.terra.get(it); if (!L || !L.some((e) => e.q.d < 0 && Math.abs(T.dig[e.c.i] - e.c.d) < 0.02 && Math.abs(T.H[e.c.i] - e.y) > 0.08)) continue;
      it.p = 0.5; for (const e of L) if (e.q.d < 0 && Math.abs(T.dig[e.c.i] - e.c.d) < 0.02) { e.de = T.dig[e.c.i]; e.q.d = e.y - T.base[e.c.i]; } this.version++; }
  }
  /** Desfaz o que está de pé; o buraco fica na conta da vala. */
  private abandona(h: Home, q: Sala) { for (const o of h.L) if (o.com === q.com) { this.rouse(o); this.terra.delete(o); this.lost++; } if (q.tipo === "descanso" && h.L.some((o) => o.com === q.com)) h.plan.splice(h.n, 0, ...(["fogueira", "mesa"] as Piece[]).filter((k) => !h.plan.includes(k))); h.L = h.L.filter((o) => o.com !== q.com); q.com = null; q.vez = 3; this.index(); }
  /** Os cômodos que existem. `etapa`: a que está em obra, ou 6 com tudo pronto; `parte`: quanto dela já está feito. */
  comodos(): { com: Comodo; etapa: number; parte: number }[] {
    return this.obras.map(({ h, com }) => { const P = h.L.filter((o) => o.com === com), e = P.reduce((a, o) => (o.p < 1 ? Math.min(a, o.e!) : a), 99), etapa = e < 99 ? e : P.reduce((a, o) => Math.max(a, o.e!), -1) + 1, N = P.filter((o) => o.e === etapa); return { com, etapa, parte: etapa >= ETAPAS.length ? 1 : N.length ? N.reduce((a, o) => a + o.p, 0) / N.length : 0 }; });
  }
  /** Este ponto está dentro de um dormitório, ou a menos de `m` dele? */
  ocupado(x: number, z: number, m = 0) { return this.obras.some((o) => hypot(x - o.x, z - o.z) < o.r + m + 2 && ocupa(o.com, x, z, m)); }
  /** O próximo ponto de quem anda perto de um dormitório: pela porta, ou em volta. Nulo quando o caminho direto serve. Quem não tem o que fazer lá dentro para do lado de fora. */
  passa(s: Soldier, gx: number, gz: number): { x: number; z: number } | null {
    for (const o of this.obras) {
      if (!o.murado) continue; const dx = s.x - o.x, dz = s.z - o.z, r = o.r + 4; if (dx * dx + dz * dz > r * r) continue; let alvo: { x: number; z: number } | null = null;
      if (!s.off && !s.help && !s.medic && !s.gun) { const [a, v] = local(o.com, gx, gz); if (naCamara(o.com, a, v, 0.15)) alvo = fora(o.com, gx, gz); } const p = passagem(o.com, s.x, s.z, alvo?.x ?? gx, alvo?.z ?? gz) ?? alvo; if (!p) continue;
      for (const q of this.obras) if (q !== o && q.murado && hypot(s.x - q.x, s.z - q.z) < q.r + 4) { const e = passagem(q.com, s.x, s.z, p.x, p.z); if (e) return e; } return p; // a porta de uma sala pode estar atrás da parede da outra
    } return null;
  }
  /** O passo de (x, z) até onde o homem está agora atravessou uma parede de terra? */
  barra(s: Soldier, x: number, z: number) { for (const o of this.obras) { if (!o.murado) continue; const dx = s.x - o.x, dz = s.z - o.z; if (dx * dx + dz * dz < o.r * o.r && parede(o.com, x, z, s.x, s.z)) return true; } return false; }

  /** Convívio: quem está de folga senta com os outros em volta do fogo, da mesa ou no banco. Prefere onde já há gente. */
  private meet(c: Company, h: Home) {
    let out = 0; for (const s of c.men) if (s.off?.k === "roda") out++; if (out >= Math.max(2, c.active * (h.salas[1].fez ? 0.34 : 0.25))) return;
    let best: { o: Item; q: Seat } | null = null, bs = -1; for (const o of h.L) { if (o.p < 1 || o.char) continue; const used = o.seats.filter((q) => q.by && !this.open(q, c.men[0]) ).length; for (const q of o.seats) if (q.h >= 0 && this.open(q, c.men[0])) { const v = used * 1.5 + this.rng.next() * 2 + (o.com?.tipo === "descanso" ? 1.5 : 0) + (o.k === "fogueira" ? 1 - this.sim.light : 0); if (v > bs) { bs = v; best = { o, q }; } } } if (!best) return;
    const { o, q } = best, L = this.idle(c); if (!L.length) return; const um = L[this.rng.int(L.length)], s = this.sim.mente.oficios.musico(L) ?? um; q.by = s; s.off = { k: "roda", st: "go", x: q.x, z: q.z, bed: -2, t: 0, f: q.f, h: q.h, item: o, end: this.rng.range(25, 70) };
  }

  // ---------- dormir sem cama ----------
  /** Onde este homem dorme na vala: deitado ao comprido, se houver chão livre; senão, sentado contra a parede. */
  nook(s: Soldier): { x: number; z: number; f: number; h: number } | null {
    const bocas = this.obras.filter((o) => o.h.t === s.c.trench).map((o) => o.com.u + o.com.boca);
    const t = s.c.trench, T = this.sim.ter; if (!t || t.kind || T.done(t) < 0.8 || !T.onTrench(t, s.x, s.z, 3.2)) return null; const F = this.frame(t), u = clamp((s.x - t.a.x) * F.ux + (s.z - t.a.z) * F.uz, 0.6, F.L - 0.6);
    if ((s.seed * 17) % 1 < 0.45) for (const k of [0, 1, -1]) {
      const w = clamp((Math.floor(u / 2.2) + k + 0.5) * 2.2, 1.1, F.L - 1.1), p = this.flat(t, w), f = Math.atan2(F.ux, F.uz) + (s.seed < 0.5 ? 0 : Math.PI);
      if (p && !bocas.some((u) => Math.abs(w - u) <= 2.4) && !s.c.men.some((o) => { if (o === s || o.st !== "ok") return false; const X = o.off ? o.off.x : o.x, Z = o.off ? o.off.z : o.z, a = Math.abs((X - p.x) * F.ux + (Z - p.z) * F.uz), b = Math.abs((X - p.x) * F.uz - (Z - p.z) * F.ux); return b < 0.55 && a < (o.off?.k === "dormir" && o.off.h === -1 ? 2 : 1.25); })) return { ...p, f, h: -1 };
    }
    const back = t.dois ? !!s.tras : s.back > 0.7, w = t.dois ? (back ? 1.45 : -1.45) : back ? 1.45 : -0.72; let p = F.at(u, w); // senta-se no lugar livre mais perto, ombro a ombro mas não por cima
    for (let k = 0; k < 24; k++) { const v = clamp(u + ((k + 1) >> 1) * (k & 1 ? 0.65 : -0.65), 0.6, F.L - 0.6), q = F.at(v, w); if (!(back && bocas.some((u) => Math.abs(v - u) < 1.6)) && !s.c.men.some((o) => o !== s && o.st === "ok" && o.off?.k === "dormir" && hypot(o.off.x - q.x, o.off.z - q.z) < 0.6)) { p = q; break; } }
    return { ...p, f: back ? t.face : t.face + Math.PI, h: 0 };
  }
  /** Desnível debaixo de um corpo estendido na direção `f`. */
  rough(x: number, z: number, f: number) { const T = this.sim.ter, s = Math.sin(f), c = Math.cos(f); let lo = 1e9, hi = -1e9; for (let q = -0.95; q <= 0.95; q += 0.38) for (const e of [-0.2, 0.2]) { const y = T.at(x + s * q + c * e, z + c * q - s * e); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; }
  /** No chão aberto: vira-se para onde o terreno é mais plano; se não há lugar plano, dorme sentado, de costas para a subida. */
  level(s: { x: number; z: number; face: number }): { x: number; z: number; f: number; h: number } {
    let bf = s.face, b = 1e9; for (let k = 0; k < 8; k++) { const f = s.face + (k * Math.PI) / 8, r = this.rough(s.x, s.z, f) + Math.abs(angDiff(s.face, f)) * 0.004; if (r < b) { b = r; bf = f; } } if (b < 0.3) return { x: s.x, z: s.z, f: bf, h: -1 };
    const T = this.sim.ter, gx = T.at(s.x + 0.7, s.z) - T.at(s.x - 0.7, s.z), gz = T.at(s.x, s.z + 0.7) - T.at(s.x, s.z - 0.7); return { x: s.x, z: s.z, f: Math.atan2(-gx, -gz), h: 0 };
  }
}
