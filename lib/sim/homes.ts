// A vida na trincheira: quem fica muito tempo no mesmo lugar vai se ajeitando.
// Cada vala guarda a sua história (`age`: segundos de sossego com gente dentro) e, de tempos em tempos, um soldado de folga faz mais uma peça.
// O plano de cada vala é só dela: sorteado do número da vala, com as peças simples antes das trabalhosas.
import { Rng, angDiff, clamp } from "./rng.ts";
import { D, HOSPITAL, W, type Trench } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier } from "./types.ts";

export const PIECES = ["fogueira", "esteira", "bau", "lenha", "banco", "poste", "toldo", "alcova", "cadeira", "mesa", "varal", "barraca"] as const;
export type Piece = (typeof PIECES)[number];
const NAMES: Record<Piece, string> = { fogueira: "uma fogueira", esteira: "uma esteira", bau: "um baú", lenha: "uma pilha de lenha", banco: "um banco", poste: "um poste com lampião", toldo: "um toldo", alcova: "uma alcova coberta", cadeira: "uma cadeira", mesa: "uma mesa", varal: "um varal", barraca: "uma barraca" };
/** `r`: espaço que ocupa; `solid`: raio que não se atravessa; `v`: metros atrás da linha da vala; `work`: segundos de um homem. */
export const SPEC: Record<Piece, { r: number; solid: number; v: number; work: number }> = {
  fogueira: { r: 1.7, solid: 0.45, v: 5.2, work: 14 }, esteira: { r: 1, solid: 0, v: 1.25, work: 8 }, bau: { r: 0.6, solid: 0.42, v: 3, work: 10 }, lenha: { r: 0.8, solid: 0.55, v: 3.7, work: 12 }, banco: { r: 1, solid: 0.35, v: 3.7, work: 14 }, poste: { r: 0.4, solid: 0.14, v: 2.7, work: 14 },
  toldo: { r: 1.5, solid: 0, v: 1.7, work: 24 }, alcova: { r: 1.7, solid: 0, v: 2.9, work: 40 }, cadeira: { r: 0.7, solid: 0.3, v: 3.4, work: 16 }, mesa: { r: 1.6, solid: 0.55, v: 5.2, work: 26 }, varal: { r: 1.7, solid: 0, v: 6.6, work: 14 }, barraca: { r: 1.8, solid: 0, v: 6.6, work: 34 },
};
/** `burn`: segundos que leva para arder (0: não pega fogo); `catch`: facilidade de pegar; `lo` e `hi`: altura da parte que um tiro encontra; `hard`: chance de armar a espoleta da granada. */
export const STUFF: Record<Piece, { burn: number; catch: number; lo: number; hi: number; hard: number }> = {
  fogueira: { burn: 0, catch: 0, lo: 0, hi: 0.5, hard: 0.2 }, esteira: { burn: 18, catch: 0.7, lo: 0, hi: 0.12, hard: 0 }, bau: { burn: 45, catch: 0.35, lo: 0, hi: 0.5, hard: 0.5 }, lenha: { burn: 75, catch: 0.8, lo: 0, hi: 0.5, hard: 0.7 }, banco: { burn: 40, catch: 0.35, lo: 0, hi: 0.45, hard: 0.4 }, poste: { burn: 38, catch: 0.3, lo: 0, hi: 2.1, hard: 0.4 },
  toldo: { burn: 30, catch: 0.9, lo: 1.3, hi: 2.3, hard: 0.1 }, alcova: { burn: 60, catch: 0.4, lo: 0.6, hi: 1.4, hard: 0.7 }, cadeira: { burn: 26, catch: 0.4, lo: 0, hi: 0.9, hard: 0.2 }, mesa: { burn: 45, catch: 0.4, lo: 0, hi: 0.8, hard: 0.4 }, varal: { burn: 20, catch: 0.8, lo: 1, hi: 1.75, hard: 0 }, barraca: { burn: 32, catch: 0.9, lo: 0, hi: 1.5, hard: 0.15 },
};
/** Lugar para sentar (`h`: altura do assento) ou para deitar (`h` = -1). */
export interface Seat { x: number; z: number; f: number; h: number; by: Soldier | null }
export interface Item { id: number; k: Piece; t: Trench; x: number; z: number; f: number; u: number; p: number; r: number; solid: number; look: number; side: Side; seats: Seat[]; by: Soldier | null; cells: { i: number; d: number }[]; hp: number; fire: number; char: number; rot: number }
// `hp`: 1 inteira, 0 em pedaços. `fire`: segundos de fogo que restam. `char`: quanto já virou carvão. `rot`: ruína queimada, de 0 (de pé) a 1 (desaba)
export interface Home { t: Trench; age: number; plan: Piece[]; n: number; L: Item[]; lit: boolean; wait: number }
/** Segundos de sossego até a peça de número `n`: as primeiras logo, as outras cada vez mais espaçadas. */
export const due = (n: number) => 15 + 28 * n + 6 * n * n;

export class Homes {
  all = new Map<Trench, Home>(); version = 0; built = 0; lost = 0; burned = 0; private every = new Map<number, Item[]>(); private sim: Sim; private clock = 0; private ids = 1; private grid = new Map<number, Item[]>(); private rng: Rng;
  constructor(sim: Sim, seed: number) { this.sim = sim; this.rng = new Rng(seed * 31 + 7); }
  get items() { return [...this.all.values()].flatMap((h) => h.L); }
  home(t: Trench): Home {
    let h = this.all.get(t); if (h) return h; const r = new Rng(t.id * 977 + 13), mix = (L: Piece[]) => { for (let i = L.length - 1; i > 0; i--) { const j = r.int(i + 1); [L[i], L[j]] = [L[j], L[i]]; } return L; };
    const len = Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z), max = clamp(Math.round(len / 2.6), 3, 10); // o tamanho da vala limita: ajeitada, não atulhada
    const plan = [...mix(["fogueira", "esteira", r.next() < 0.5 ? "bau" : "lenha"]), ...mix(["banco", "poste", "toldo", "alcova"]), ...mix(["mesa", "cadeira", "varal", "barraca", "poste", "esteira"])] as Piece[];
    h = { t, age: 0, plan: plan.slice(0, max), n: 0, L: [], lit: false, wait: 0 }; this.all.set(t, h); return h;
  }

  // ---------- lugares ----------
  /** Ponto do fundo da vala, na altura `u`, onde cabe um homem deitado ao comprido sem encostar no barranco. */
  private flat(t: Trench, u: number) { const F = this.frame(t), f = Math.atan2(F.ux, F.uz); let b: { x: number; z: number } | null = null, br = 0.2; for (const v of [1.3, 1.1, 0.9]) { const p = F.at(u, v), r = this.rough(p.x, p.z, f); if (r < br - 0.02) { br = r; b = p; } } return b; }
  private frame(t: Trench) { const L = Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z) || 1, ux = (t.b.x - t.a.x) / L, uz = (t.b.z - t.a.z) / L, bx = -Math.sin(t.face), bz = -Math.cos(t.face); return { L, ux, uz, at: (u: number, v: number) => ({ x: t.a.x + ux * u + bx * v, z: t.a.z + uz * u + bz * v }) }; }
  private free(t: Trench, k: Piece, x: number, z: number, r: number): boolean {
    const S = this.sim, T = S.ter, inside = k === "esteira" || k === "toldo" || k === "alcova"; if (x < 5 || z < 5 || x > W - 5 || z > D - 5) return false;
    for (const h of this.all.values()) for (const o of h.L) if (Math.hypot(o.x - x, o.z - z) < o.r + r + 0.25 && !((k === "toldo" && o.k === "esteira") || (k === "esteira" && o.k === "toldo"))) return false;
    for (const o of T.trenches) if (o !== t && T.onTrench(o, x, z, r + 2.4)) return false;
    if (HOSPITAL.some((q) => Math.hypot(q.x - x, q.z - z) < 14) || S.art.guns.some((g) => Math.hypot(g.x - x, g.z - z) < 4) || S.supply.some((q) => q.boxes.some((b) => Math.hypot(b.x - x, b.z - z) < r + 1.2))) return false;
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
    const was = it.p; it.p = Math.min(1, it.p + dt / SPEC[it.k].work); if ((was * 10 | 0) !== (it.p * 10 | 0) || it.p >= 1) { this.version++; if (it.cells.length) this.dig(it); }
    if (it.p < 1) return false; if (was < 1) { this.built++; this.tell(it); if (it.cells.length) { let bs = it.t.st[0], bd = 1e9; for (const s of it.t.st) { const d = Math.hypot(s.x - it.x, s.z - it.z); if (d < bd) { bd = d; bs = s; } } bs.cells.push(...it.cells); this.sim.ter.navDirty = true; } } return true; // a alcova vira parte da vala: cratera, aterro e desmanche valem para ela também
  }
  private told = [-99, -99];
  /** Conta ao comandante o que a tropa fez, sem repetir a toda hora. */
  private tell(it: Item) { const S = this.sim, c = it.by?.c ?? S.cos.find((q) => q.trench === it.t); if (!c || S.t - this.told[it.side] < 25) return; this.told[it.side] = S.t; S.msg(it.side, `${c.name} do ${c.b.short} fez ${NAMES[it.k]} na trincheira`, it.x, it.z); }
  private dig(it: Item) { const T = this.sim.ter; for (const c of it.cells) { const v = c.d * it.p; if (v < T.dig[c.i]) { T.dig[c.i] = v; T.H[c.i] = T.base[c.i] + v; T.dirty.push(c.i); } } T.digVersion++; }
  private index() { this.grid.clear(); this.every.clear(); for (const o of this.items) { const k = ((o.z / 4) | 0) * 200 + ((o.x / 4) | 0), l = this.every.get(k); if (l) l.push(o); else this.every.set(k, [o]); } for (const o of this.items) if (o.solid) { const k = ((o.z / 4) | 0) * 200 + ((o.x / 4) | 0), l = this.grid.get(k); if (l) l.push(o); else this.grid.set(k, [o]); } this.version++; }
  private drop(h: Home, o: Item) { if (!h.L.includes(o)) return; h.L = h.L.filter((q) => q !== o); for (const q of o.seats) q.by = null; this.lost++; this.index(); }
  /** Peça que ainda serve: de pé e sem fogo. */
  good(o: Item) { return !o.fire && !o.char && !!this.all.get(o.t)?.L.includes(o); }
  private base(o: Item) { const T = this.sim.ter; return o.k === "toldo" || o.k === "alcova" ? T.base[T.idx(o.x, o.z)] : T.at(o.x, o.z); }
  /** Quem estava sentado, deitado ou trabalhando ali larga tudo. */
  private rouse(o: Item) { for (const q of o.seats) { const s = q.by; if (s?.off && Math.hypot(s.off.x - q.x, s.off.z - q.z) < 0.1) s.sup = Math.max(s.sup, 0.4); q.by = null; } o.by = null; }
  /** A peça se despedaça: `f` é a força do golpe, na direção (dx, dz); com 0 ela só desaba. A tropa recomeça mais tarde. */
  smash(o: Item, dx: number, dz: number, f: number) {
    const h = this.all.get(o.t); if (!h?.L.includes(o)) return; this.sim.events.push({ k: "smash", item: o, y: this.base(o), dx, dz, f, all: true }); this.rouse(o); this.drop(h, o);
    const i = h.plan.lastIndexOf(o.k, h.n - 1); if (h.n > 0 && i >= 0) { h.plan.splice(i, 1); h.n--; h.plan.splice(h.n, 0, o.k); } h.age = Math.min(h.age, due(h.n) - 30);
  }
  /** Tira `v` da resistência. Perto do fim, a peça entorta; sem nenhuma, se despedaça. */
  hurt(o: Item, v: number, dx: number, dz: number, f: number) {
    if ((o.hp -= v / (0.4 + 0.6 * o.p)) <= (o.char > 0.5 ? 0.45 : 0)) return this.smash(o, dx, dz, f); this.version++; this.sim.events.push({ k: "smash", item: o, y: this.base(o), dx, dz, f: f * 0.6, all: false });
  }
  /** Pega fogo. Verdadeiro quando acendeu agora. */
  light(o: Item): boolean { const q = STUFF[o.k]; if (!q.burn || o.fire || o.char || o.p < 0.2) return false; o.fire = q.burn * this.rng.range(0.8, 1.25); o.char = 0.01; this.burned++; this.rouse(o); this.version++; return true; }
  /** A peça que um tiro encontra neste ponto do voo. Pela própria peça amiga ele passa por cima. */
  struck(x: number, y: number, z: number, side: Side, r = 0): Item | null {
    if (!this.every.size) return null; const a = (x / 4) | 0, b = (z / 4) | 0;
    for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) for (const o of this.every.get(j * 200 + i) ?? []) { if (o.side === side || o.p < 0.2) continue; const q = STUFF[o.k], u = y - this.base(o); if (u > -0.1 && u >= q.lo * o.p - 0.1 && u <= q.hi * o.p + 0.05 && Math.hypot(o.x - x, o.z - z) < Math.max(0.3, o.r * 0.75) + r) return o; } return null;
  }
  hard(o: Item) { return STUFF[o.k].hard; }
  /** Estouro: em pedaços o que está perto, avariado o que está em volta. Brasas e lampiões quebrados põem fogo no resto. */
  blast(x: number, z: number, R: number) {
    const near = this.items.map((o) => ({ o, d: Math.hypot(o.x - x, o.z - z) - o.r * 0.4 })).filter((q) => q.d < R + 3.2); if (!near.length) return; const spill = near.some(({ o, d }) => d < R && o.p >= 1 && (o.k === "fogueira" || (o.k === "poste" && this.sim.light < 0.6)) && !!this.all.get(o.t)?.lit);
    for (const { o, d } of near) { const L = Math.hypot(o.x - x, o.z - z) || 1, dx = (o.x - x) / L, dz = (o.z - z) / L, k = 1 - Math.max(0, d - R) / 3.2; if (this.rng.next() < STUFF[o.k].catch * (spill ? 0.8 : 0.35) * k) this.light(o); if (d < R) this.smash(o, dx, dz, 1 - Math.max(0, d) / (R * 1.6)); else this.hurt(o, 0.75 * k * this.rng.range(0.6, 1.2), dx, dz, 0.45 * k); }
  }
  /** Um segundo de fogo: consome, passa para o que está perto e para o capim. Depois de queimada, a ruína fica de pé por um tempo e desaba. */
  private blaze(o: Item) {
    const S = this.sim, r = this.rng;
    if (o.fire > 0) {
      const life = STUFF[o.k].burn; o.fire = Math.max(0, o.fire - 1); o.char = Math.min(1, o.char + 1.15 / life); this.version++; S.ter.puff(o.x, o.z, 0.12);
      for (const q of this.items) if (q !== o && !q.fire && !q.char && r.next() < 0.05 * STUFF[q.k].catch * clamp(1.6 - (Math.hypot(q.x - o.x, q.z - o.z) - (q.r + o.r) * 0.6), 0, 1)) this.light(q);
      if (r.next() < 0.02) S.wild.ignite(o.x + r.range(-2, 2), o.z + r.range(-2, 2)); if (o.fire <= 0) { o.char = 1; o.rot = 0.01; }
    } else { const was = o.rot; o.rot += 1 / (45 + o.look * 90); if ((was * 20 | 0) !== (o.rot * 20 | 0)) this.version++; if (o.rot >= 1) this.smash(o, 0, 0, 0); }
  }
  /** Desvia quem anda das peças sólidas. */
  dodge(x: number, z: number): [number, number] {
    if (!this.grid.size) return [x, z]; const a = (x / 4) | 0, b = (z / 4) | 0;
    for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) for (const o of this.grid.get(j * 200 + i) ?? []) { if (o.p < 0.3) continue; const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), r = o.solid + 0.22; if (d < r && d > 1e-3) { x = o.x + (dx / d) * r; z = o.z + (dz / d) * r; } } return [x, z];
  }

  // ---------- quem usa ----------
  private open(q: Seat, me: Soldier) { const s = q.by; if (s && s !== me && s.st === "ok" && s.off && Math.hypot(s.off.x - q.x, s.off.z - q.z) < 0.1) return false; return true; }
  /** Cama feita pela tropa, livre e perto: esteira, alcova ou barraca. */
  bed(s: Soldier, calm: boolean): Seat | null {
    const t = s.c.trench, h = t && this.all.get(t); if (!h) return null; let b: Seat | null = null, bd = 30;
    for (const o of h.L) if (o.p >= 1 && !o.char && (calm || o.k !== "barraca")) for (const q of o.seats) if (q.h < 0 && this.open(q, s)) { const d = Math.hypot(q.x - s.x, q.z - s.z); if (d < bd) { bd = d; b = q; } } if (b) b.by = s; return b;
  }
  private idle(c: Company) { return c.men.filter((s) => s.st === "ok" && !s.off && !s.foe && !s.up && !s.gun && !s.help && !s.away && s.rank === 0 && s.rest <= 0 && s.station >= 0 && s.act === "idle" && s.sup < 0.05 && s.load >= 1 && s.ammo >= 10); }
  tick(dt: number) {
    if ((this.clock -= dt) > 0) return; this.clock = 1; const S = this.sim, T = S.ter; if (!S.living) return;
    for (const h of [...this.all.values()]) {
      if (!T.trenches.includes(h.t)) { for (const o of [...h.L]) this.drop(h, o); this.all.delete(h.t); continue; }
      h.lit = false; for (const o of [...h.L]) {
        if (o.char) this.blaze(o); else if (S.wild.alight && this.rng.next() < STUFF[o.k].catch * 0.3 * S.wild.glowAt(o.x, o.z)) this.light(o);
        if (SPEC[o.k].v > 3 && T.dig[T.idx(o.x, o.z)] < -0.4) this.drop(h, o); // cavaram por cima
      }
    }
    S.wild.hearths = this.items.filter((o) => o.fire > 0);
    for (const c of S.cos) {
      const t = c.trench; if (!t || t.kind || t.raze || c.moving || c.band || !c.active || (c.order.k !== "hold" && c.order.k !== "entrench") || T.done(t) < 0.9 || !T.onTrench(t, c.cx, c.cz, 12)) continue;
      const h = this.home(t), calm = c.cd > 60 && c.sup < 0.15 && !t.want && !c.works.length, close = c.cd < 130; h.lit = true; // `close`: com o inimigo à vista, só o que fica dentro da vala ou colado nela
      if (!calm) { h.wait = 0; continue; } h.age++; h.wait++; if (h.wait < 6) continue;
      const open = h.L.filter((q) => q.p < 1 && !q.char); let o: Item | null = null;
      if (open.length < (c.active >= 14 ? 2 : 1) && h.n < h.plan.length && h.age >= due(h.n)) { const near = close ? h.plan.findIndex((k, i) => i >= h.n && SPEC[k].v < 4) : h.n; if (near < 0) { if (!open.length) continue; } else { h.plan.splice(h.n, 0, ...h.plan.splice(near, 1)); const k = h.plan[h.n++]; o = this.place(h, k, c.side); if (o) { h.L.push(o); this.index(); open.push(o); } } }
      for (const o of open) for (let k = c.men.filter((s) => s.st === "ok" && s.off?.item === o && s.off.k === "obra").length; k < (SPEC[o.k].work > 12 ? 2 : 1); k++) { // dois homens por peça, um de cada lado
        let w: Soldier | null = null, bd = 60; for (const s of this.idle(c)) { const d = Math.hypot(s.x - o.x, s.z - o.z); if (d < bd) { bd = d; w = s; } } if (!w) break; { const a = Math.atan2(w.x - o.x, w.z - o.z) + (k ? 1.9 : 0), r = Math.max(0.75, o.solid + 0.45); o.by = w; w.off = { k: "obra", st: "go", x: o.x + Math.sin(a) * r, z: o.z + Math.cos(a) * r, bed: -2, t: 0, item: o }; } }
      if (c.cd > 180 && this.rng.next() < 0.3) this.meet(c, h);
    }
  }
  /** Convívio: quem está de folga senta com os outros em volta do fogo, da mesa ou no banco. Prefere onde já há gente. */
  private meet(c: Company, h: Home) {
    let out = 0; for (const s of c.men) if (s.off?.k === "roda") out++; if (out >= Math.max(2, c.active * 0.25)) return;
    let best: { o: Item; q: Seat } | null = null, bs = -1; for (const o of h.L) { if (o.p < 1 || o.char) continue; const used = o.seats.filter((q) => q.by && !this.open(q, c.men[0]) ).length; for (const q of o.seats) if (q.h >= 0 && this.open(q, c.men[0])) { const v = used * 1.5 + this.rng.next() * 2 + (o.k === "fogueira" ? 1 - this.sim.light : 0); if (v > bs) { bs = v; best = { o, q }; } } } if (!best) return;
    const { o, q } = best, L = this.idle(c); if (!L.length) return; const s = L[this.rng.int(L.length)]; q.by = s; s.off = { k: "roda", st: "go", x: q.x, z: q.z, bed: -2, t: 0, f: q.f, h: q.h, item: o, end: this.rng.range(25, 70) };
  }

  // ---------- dormir sem cama ----------
  /** Onde este homem dorme na vala: deitado ao comprido, se houver chão livre; senão, sentado contra a parede. */
  nook(s: Soldier): { x: number; z: number; f: number; h: number } | null {
    const t = s.c.trench, T = this.sim.ter; if (!t || t.kind || T.done(t) < 0.8 || !T.onTrench(t, s.x, s.z, 3.2)) return null; const F = this.frame(t), u = clamp((s.x - t.a.x) * F.ux + (s.z - t.a.z) * F.uz, 0.6, F.L - 0.6);
    if ((s.seed * 17) % 1 < 0.45) for (const k of [0, 1, -1]) {
      const w = clamp((Math.floor(u / 2.2) + k + 0.5) * 2.2, 1.1, F.L - 1.1), p = this.flat(t, w), f = Math.atan2(F.ux, F.uz) + (s.seed < 0.5 ? 0 : Math.PI);
      if (p && !s.c.men.some((o) => { if (o === s || o.st !== "ok") return false; const X = o.off ? o.off.x : o.x, Z = o.off ? o.off.z : o.z, a = Math.abs((X - p.x) * F.ux + (Z - p.z) * F.uz), b = Math.abs((X - p.x) * F.uz - (Z - p.z) * F.ux); return b < 0.55 && a < (o.off?.k === "dormir" && o.off.h === -1 ? 2 : 1.25); })) return { ...p, f, h: -1 };
    }
    const back = s.back > 0.7, w = back ? 1.45 : -0.72; let p = F.at(u, w); // senta-se no lugar livre mais perto, ombro a ombro mas não por cima
    for (let k = 0; k < 24; k++) { const v = clamp(u + ((k + 1) >> 1) * (k & 1 ? 0.65 : -0.65), 0.6, F.L - 0.6), q = F.at(v, w); if (!s.c.men.some((o) => o !== s && o.st === "ok" && o.off?.k === "dormir" && Math.hypot(o.off.x - q.x, o.off.z - q.z) < 0.6)) { p = q; break; } }
    return { ...p, f: back ? t.face : t.face + Math.PI, h: 0 };
  }
  /** Desnível debaixo de um corpo estendido na direção `f`. */
  rough(x: number, z: number, f: number) { const T = this.sim.ter, s = Math.sin(f), c = Math.cos(f); let lo = 1e9, hi = -1e9; for (let q = -0.95; q <= 0.95; q += 0.38) for (const e of [-0.2, 0.2]) { const y = T.at(x + s * q + c * e, z + c * q - s * e); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; }
  /** No chão aberto: vira-se para onde o terreno é mais plano; se não há lugar plano, dorme sentado, de costas para a subida. */
  level(s: Soldier): { x: number; z: number; f: number; h: number } {
    let bf = s.face, b = 1e9; for (let k = 0; k < 8; k++) { const f = s.face + (k * Math.PI) / 8, r = this.rough(s.x, s.z, f) + Math.abs(angDiff(s.face, f)) * 0.004; if (r < b) { b = r; bf = f; } } if (b < 0.3) return { x: s.x, z: s.z, f: bf, h: -1 };
    const T = this.sim.ter, gx = T.at(s.x + 0.7, s.z) - T.at(s.x - 0.7, s.z), gz = T.at(s.x, s.z + 0.7) - T.at(s.x, s.z - 0.7); return { x: s.x, z: s.z, f: Math.atan2(-gx, -gz), h: 0 };
  }
}
