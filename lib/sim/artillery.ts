// Artilharia. Brasil: La Hitte raiados, calibre 4. Paraguai: peças lisas do mesmo peso, menos certeiras.
// Um canhão pode ser quebrado, destruído, abandonado, encravado e guarnecido de novo, por quem chegar primeiro.
import { Rng, angDiff, clamp } from "./rng.ts";
import { D, DEPOT, NC, ND, NW, W } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier } from "./types.ts";

const G = 9.81, DRAG = 0.00045; // resistência do ar por metro, para 86 mm e 4 kg
/** Cargas de pólvora, em velocidade na boca: a plena atira tenso; as reduzidas passam por cima das cristas. */
export const CHARGES = [325, 190, 120, 80] as const;
export const CREW = 5, GUN = { muzzle: 1.02, reach: 1.05, load: 24, canister: 125, range: 440, near: 22, traverse: 0.2, walk: 0.9 } as const;
const EL = [-0.1, 0.42] as const; // limites do parafuso de elevação
/** Lugar de cada servente, em relação ao reparo: lado e frente. */
const POST: [number, number][] = [[-1.05, 0.75], [1.05, 0.75], [-1.15, -0.7], [1.15, -0.9], [0.15, -2.75]];

/** Reparo da roda e do ouvido encravado, em segundos com a guarnição inteira. */
export const FIX = { wheel: 40, spike: 80 } as const;
export type Load = "auto" | "granada" | "metralha";
export interface Gun {
  id: number; no: number; side: Side; smooth: boolean; hp: number; wreck: boolean; fix: number; spiked: boolean; seizeT: number; // número dentro do seu lado; alma lisa; estado do reparo
  x: number; z: number; face: number; el: number; crew: Soldier[]; t: number; ready: boolean; rec: number; roll: number; cov: number; // `roll`: giro das rodas
  zone: { x: number; z: number; r: number } | null; // área onde deve atirar
  auto: boolean; load: Load; aim: { x: number; z: number; c: Company | null } | null; to: { x: number; z: number; flow: Int32Array } | null; bias: number; fired: number; hits: number; status: string; fireT: number; thinkT: number; newT: number; sol: Shot | null; wait: number; newAim: number;
}
export interface Shot { yaw: number; el: number; v: number; x: number; z: number; miss: number; time: number; top: number }
export interface Shell { id: number; x: number; y: number; z: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number; gun: Gun; by: Soldier; t: number; fuse: number; skips: number }

export class Artillery {
  guns: Gun[] = []; shells: Shell[] = []; booms = 0; private sim: Sim; private rng: Rng; private ids = 0; private pool: Soldier[];
  constructor(sim: Sim, pool: Soldier[], at: { x: number; z: number }[][], seed: number) {
    this.sim = sim; this.pool = pool; this.rng = new Rng(seed ^ 0x2b7e);
    at.flatMap((L, side) => L.map((p, no) => ({ p, no, side: side as Side }))).forEach(({ p, no, side }, i) => {
      const face = side ? 0 : Math.PI, crew = pool.filter((s) => s.side === side).slice(no * CREW, (no + 1) * CREW);
      const g: Gun = { id: i, no: no + 1, side, smooth: side === 1, hp: 1, wreck: false, fix: 0, spiked: false, seizeT: 0, x: p.x, z: p.z, face, el: 0.03, crew, t: GUN.load * 0.4 + i * 5, ready: false, rec: 0, roll: 0, cov: 0, zone: null, auto: true, load: "auto", aim: null, to: null, bias: 0, fired: 0, hits: 0, status: "Em posição", fireT: -99, thinkT: i * 0.5, newT: 0, sol: null, wait: 0, newAim: 0 };
      this.guns.push(g); this.block(g, true); crew.forEach((s, k) => { const q = this.post(g, k); Object.assign(s, { st: "ok", gun: g, x: q.x, z: q.z, px: q.x, pz: q.z, gx: q.x, gz: q.z, face, pface: face }); });
    });
  }
  private block(g: Gun, on: boolean) { const T = this.sim.ter, i = T.idx(g.x, g.z); if (on) { g.cov = T.cov[i]; T.cov[i] = Math.max(T.cov[i], 0.9); } else T.cov[i] = g.cov; }
  post(g: Gun, k: number) { const [a, b] = POST[k], s = Math.sin(g.face), c = Math.cos(g.face); return { x: g.x + c * a + s * (b - g.rec), z: g.z - s * a + c * (b - g.rec) }; }
  muzzle(g: Gun) { const T = this.sim.ter, r = GUN.reach * Math.cos(g.el); return { x: g.x + Math.sin(g.face) * r, y: T.at(g.x, g.z) + GUN.muzzle + Math.sin(g.el) * GUN.reach, z: g.z + Math.cos(g.face) * r }; }
  alive(g: Gun) { return g.crew.filter((s) => s.st === "ok" && s.gun === g && Math.hypot(s.x - g.x, s.z - g.z) < 6).length; }
  /** Serventes vivos, contando os que ainda vêm a caminho. */
  hands(g: Gun) { return g.crew.filter((s) => s.st === "ok" && s.gun === g).length; }
  /** Canhão inimigo em serviço num ponto. */
  at(x: number, z: number, side: Side) { return this.guns.find((g) => g.side !== side && !g.wreck && Math.hypot(g.x - x, g.z - z) < 9 && this.alive(g) > 0) ?? null; }

  // ---------- guarnição ----------
  private seat(g: Gun, s: Soldier) { const k = g.crew.findIndex((q) => q.st !== "ok" || q.gun !== g); if (k < 0) return false; const old = g.crew[k]; if (old.gun === g) old.gun = null; g.crew[k] = s; s.gun = g; s.foe = s.fin = s.target = null; s.box = null; s.act = "idle"; s.pose = 0; s.station = -1; s.rest = 0; s.crawl = false; return true; }
  /** Chama serventes de ofício: vêm a pé da retaguarda. Devolve quantos partiram. */
  recruit(g: Gun): number {
    if (g.wreck) return 0; const S = this.sim, d = DEPOT[g.side]; let n = 0;
    for (let k = CREW - this.hands(g); k > 0; k--) {
      const s = this.pool.find((q) => q.side === g.side && !q.gun && q.st === "gone") ?? this.pool.find((q) => q.side === g.side && q.st === "dead"); if (!s) break; S.bury(s);
      Object.assign(s, { st: "ok", hp: 1, hits: 0, v: 0, gib: 0, burn: 0, char: 0, scar: 0, hurt: 0, tours: 0, kills: 0, name: s.name + 1013, stab: false, lift: 0, sup: 0, fat: 0, carrier: null, helper: null, hitT: -99, spotT: -99, x: d.x + 4 + n * 0.9, z: d.z, px: d.x + 4 + n * 0.9, pz: d.z, gun: null }); if (this.seat(g, s)) n++;
    }
    return n;
  }
  /** Infantes que estão à mão assumem o canhão. Se era do inimigo, muda de dono. */
  man(g: Gun, c: Company): number {
    if (g.wreck || c.up || c.band || (g.side !== c.side && this.alive(g))) return 0; const S = this.sim, L = c.men.filter((s) => s.st === "ok" && !s.gun && !s.rank && !s.up && !s.foe && Math.hypot(s.x - g.x, s.z - g.z) < 30).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z)); if (!L.length) return 0;
    const taken = g.side !== c.side; if (taken) { for (const s of g.crew) if (s.gun === g) s.gun = null; g.side = c.side; g.auto = true; g.zone = null; g.aim = null; g.sol = null; g.to = null; g.no = 1 + Math.max(0, ...this.guns.filter((q) => q !== g && q.side === c.side).map((q) => q.no)); }
    let n = 0; for (const s of L) { if (this.hands(g) >= CREW) break; if (s.help) { s.help.helper = null; s.help = null; } if (this.seat(g, s)) n++; } c.layoutN = -1; c.gunT = null; if (n) S.msg(taken ? -1 : g.side, taken ? `${c.name} do ${c.b.short} toma um canhão!` : `${c.name} do ${c.b.short}: ${n} homens assumem o canhão ${g.no}`, g.x, g.z); return n;
  }
  /** Devolve à companhia os infantes que servem no canhão. */
  release(g: Gun) { for (const s of g.crew) if (s.gun === g && !s.gunner) { s.gun = null; s.away = true; s.cvx = NaN; s.c.layoutN = -1; } }
  /** Estouro junto do canhão: racha a roda ou acaba com o reparo. A caixa de munição pode ir junto. */
  hurt(g: Gun, d: number) {
    if (g.wreck || d > 3.8) return; const S = this.sim, r = this.rng; g.hp -= Math.max(0, 1.15 - d / 3.6) * r.range(0.35, 0.95);
    if (g.hp > 0) { if (g.hp < 0.65 && !g.fix) { g.fix = FIX.wheel; g.to = null; S.msg(g.side, `Canhão ${g.no}: roda quebrada`, g.x, g.z); } return; }
    g.wreck = true; g.ready = false; g.sol = null; g.to = null; g.aim = null; g.status = "Destruído"; this.release(g); for (const s of g.crew) if (s.gun === g) s.gun = null; S.events.push({ k: "wreck", id: g.id, x: g.x, z: g.z }); S.msg(-1, `Canhão ${g.side ? "paraguaio" : "brasileiro"} destruído`, g.x, g.z);
    if (r.next() < 0.6) this.blasts.push({ t: S.t + r.range(0.15, 0.5), x: g.x - Math.sin(g.face) * 1.9, z: g.z - Math.cos(g.face) * 1.9, by: g.crew[0] });
  }
  private blasts: { t: number; x: number; z: number; by: Soldier }[] = [];
  /** Peça sem ninguém: a tropa destacada assume; a cavalaria encrava a do inimigo; a IA manda quem está perto. */
  private empty(g: Gun, dt: number) {
    const S = this.sim, ai = (side: Side) => side !== S.player; if ((g.seizeT += dt) < 1) return; g.seizeT = 0;
    for (const c of S.cos) {
      if (c.active < 6 || c.band || c.order.k === "charge" || (c.gunT !== g && !ai(c.side) && !c.up)) continue; const d = Math.hypot(c.cx - g.x, c.cz - g.z); if (d > (c.gunT === g ? 16 : 28)) continue;
      if (c.up) { if (g.side !== c.side && !g.spiked && d < 18) { g.spiked = true; g.fix = FIX.spike; c.gunT = null; S.msg(-1, `${c.name} do ${c.b.short} encrava um canhão`, g.x, g.z); } continue; }
      if (c.gunT !== g && (g.side === c.side ? this.hands(g) > 0 : c.active < 12)) continue; if (this.man(g, c)) return;
    }
  }

  // ---------- balística ----------
  /** Voo da granada passo a passo, com gravidade e ar. Para no chão, num tronco ou quando `each` devolve verdadeiro. */
  fly(x: number, y: number, z: number, yaw: number, el: number, v: number, each?: (x: number, y: number, z: number) => boolean | void) {
    const T = this.sim.ter; let vx = Math.sin(yaw) * Math.cos(el) * v, vy = Math.sin(el) * v, vz = Math.cos(yaw) * Math.cos(el) * v, t = 0, top = y;
    for (let k = 0; k < 2500; k++) {
      const sp = Math.hypot(vx, vy, vz), h = 0.9 / sp; x += vx * h; y += vy * h; z += vz * h; const d = 1 - DRAG * 0.9; vx *= d; vz *= d; vy = vy * d - G * h; t += h; if (y > top) top = y;
      if (x < 0 || z < 0 || x > W || z > D) break; const g = Math.max(0, T.at(x, z)); if (y <= g || (k > 4 && y < g + 3.2 && T.cov[T.idx(x, z)] > 2)) break; if (each?.(x, y, z)) break;
    }
    return { x, y, z, t, top };
  }
  /** Altura da trajetória a `d` metros da boca, sem obstáculos. */
  private height(y: number, d: number, el: number, v: number) { let vh = Math.cos(el) * v, vy = Math.sin(el) * v, q = 0; while (q < d) { const sp = Math.hypot(vh, vy), h = Math.min(2, d - q + 0.001) / vh; q += vh * h; y += vy * h; const k = 1 - DRAG * sp * h; vh *= k; vy = vy * k - G * h; if (vh < 15) return -999; } return y; }
  /** Pontaria: procura a maior carga cuja trajetória chega ao ponto sem bater no terreno antes. */
  solve(g: Gun, x: number, z: number, lift = 0.2): Shot | null {
    const T = this.sim.ter, yaw = Math.atan2(x - g.x, z - g.z), mx = g.x + Math.sin(yaw) * GUN.reach, mz = g.z + Math.cos(yaw) * GUN.reach, my = T.at(g.x, g.z) + GUN.muzzle, d = Math.hypot(x - mx, z - mz), ty = Math.max(0, T.at(x, z)) + lift; let best: Shot | null = null;
    for (const v of CHARGES) {
      let a = EL[0] as number, b = EL[1] as number; if (this.height(my, d, b, v) < ty || this.height(my, d, a, v) > ty) continue;
      for (let k = 0; k < 13; k++) { const m = (a + b) / 2; if (this.height(my, d, m, v) < ty) a = m; else b = m; }
      const el = (a + b) / 2, f = this.fly(mx, my, mz, yaw, el, v), miss = Math.hypot(f.x - x, f.z - z), q: Shot = { yaw, el, v, x: f.x, z: f.z, miss, time: f.t, top: f.top }; if (miss < 5) return q; if (!best || miss < best.miss - 3) best = q;
    }
    return best;
  }
  /** Trajetória prevista, para desenhar. */
  path(g: Gun, x: number, z: number) { const s = this.solve(g, x, z); if (!s) return null; const P: { x: number; y: number; z: number }[] = []; let k = 0; const mx = g.x + Math.sin(s.yaw) * GUN.reach, mz = g.z + Math.cos(s.yaw) * GUN.reach, f = this.fly(mx, this.sim.ter.at(g.x, g.z) + GUN.muzzle, mz, s.yaw, s.el, s.v, (a, b, c) => { if (k++ % 5 === 0) P.push({ x: a, y: b, z: c }); }); return { s, P, end: f }; }
  /** Há gente nossa rente à linha de tiro? */
  private masked(g: Gun, s: Shot, metal: boolean) {
    const T = this.sim.ter; let bad = false; const look = (x: number, y: number, z: number) => { const low = y - T.at(x, z); if (metal ? Math.hypot(x - g.x, z - g.z) < GUN.canister : low < 2.3) this.sim.near(x, z, metal ? 1.2 + Math.hypot(x - g.x, z - g.z) * 0.07 : 1.1, (m) => { if (m.side === g.side && !g.crew.includes(m) && m.st !== "dead" && (!metal || low < 2.6)) bad = true; }); return bad; };
    const f = this.fly(g.x + Math.sin(s.yaw) * 1.6, T.at(g.x, g.z) + GUN.muzzle, g.z + Math.cos(s.yaw) * 1.6, s.yaw, s.el, s.v, look); if (!bad && !metal) this.sim.near(f.x, f.z, 13, (m) => { if (m.side === g.side && m.st !== "dead") bad = true; }); return bad;
  }

  // ---------- ordens ----------
  /** Bate um ponto do terreno até nova ordem. */
  /** Só atira dentro deste círculo: em quem aparecer nele ou, sem ninguém à vista, no próprio chão, ponto a ponto. */
  cover(g: Gun, x: number, z: number, r: number) { this.free(g); g.auto = false; g.zone = { x, z, r }; g.to = null; }
  bombard(g: Gun, x: number, z: number) { g.zone = null; g.aim = { x, z, c: null }; g.auto = false; g.to = null; g.bias = this.rng.range(-1, 1) * 0.05; g.sol = null; g.thinkT = 0; const e = this.at(x, z, g.side); if (e) { g.aim.x = e.x; g.aim.z = e.z; } }
  engage(g: Gun, c: Company) { g.zone = null; g.aim = { x: c.cx, z: c.cz, c }; g.auto = false; g.to = null; g.bias = this.rng.range(-1, 1) * 0.05; g.sol = null; g.thinkT = 0; }
  free(g: Gun) { g.zone = null; g.auto = true; g.aim = null; g.sol = null; g.thinkT = 0; }
  cease(g: Gun) { g.zone = null; g.auto = false; g.aim = null; g.sol = null; g.status = "Fogo suspenso"; }
  move(g: Gun, x: number, z: number): boolean { if (g.wreck || g.fix) return false; const T = this.sim.ter, i = T.idx(x, z); if (T.H[i] < 0.2 || T.cov[i] > 0.6 || T.dig[i] < -0.3) return false; g.to = { x, z, flow: T.flow(x, z) }; g.sol = null; return true; }

  private choose(g: Gun) {
    const S = this.sim; let best: Company | null = null, bs = 0, foe: Gun | null = null; const Z = g.zone, far = Z ? GUN.range : g.smooth ? 270 : 310, out = (x: number, z: number) => !!Z && Math.hypot(x - Z.x, z - Z.z) > Z.r + 6;
    for (const c of S.cos) {
      if (c.side === g.side || c.active < 3 || !S.seen(c, g.side, 8)) continue; const d = Math.hypot(c.cx - g.x, c.cz - g.z); if (d > far || d < 8 || out(c.cx, c.cz)) continue; // sozinhos, não gastam pólvora de muito longe
      let own = false; for (const q of S.cos) if (q.side === g.side && q.active && Math.hypot(q.cx - c.cx, q.cz - c.cz) < 24) own = true; if (own) continue;
      const v = (c.active / (60 + d)) * (c === g.aim?.c ? 1.5 : 1) * (d < GUN.canister ? 2 : 1); if (v > bs) { bs = v; best = c; }
    }
    for (const q of this.guns) { if (q.side === g.side || q.wreck || !this.alive(q) || S.t - q.fireT > 30 || out(q.x, q.z)) continue; const d = Math.hypot(q.x - g.x, q.z - g.z), v = (d < far ? 15 : 0) / (60 + d); if (v > bs) { bs = v; foe = q; } } // duelo com a peça que se denunciou pela fumaça
    if (foe) { const f = foe as Gun; if (!g.aim || g.aim.c || Math.hypot(g.aim.x - f.x, g.aim.z - f.z) > 3) g.bias = this.rng.range(-1, 1) * 0.05; g.aim = { x: f.x, z: f.z, c: null }; return; }
    if (!best && Z) { if (!g.aim || g.aim.c || g.fireT > g.newAim) { const a = this.rng.range(0, 6.283), q = Math.sqrt(this.rng.next()) * Z.r; g.aim = { x: clamp(Z.x + Math.cos(a) * q, 3, W - 3), z: clamp(Z.z + Math.sin(a) * q, 3, D - 3), c: null }; g.newAim = S.t; } return; }
    if (!best) { g.aim = null; g.sol = null; return; } if (g.aim?.c !== best) g.bias = this.rng.range(-1, 1) * 0.05; g.aim = { x: best.cx, z: best.cz, c: best };
  }
  /** Do alto da lombada a guarnição também descobre o inimigo. */
  private watch(g: Gun) {
    const S = this.sim, T = S.ter; for (const c of S.cos) { if (c.side === g.side || !c.active) continue; const e = c.men[this.rng.int(c.men.length)], d = Math.hypot(e.x - g.x, e.z - g.z); if (e.st !== "ok" || d > GUN.range * S.sight) continue;
      if (T.vis(g.x, g.z, T.at(g.x, g.z) + 1.7, e.x, e.z, T.at(e.x, e.z), e.pose ? 1.15 : 1.7) > 0.06 + d * 0.0003) for (const m of c.men) if (Math.hypot(m.x - e.x, m.z - e.z) < 22) m.spotT = S.t; }
  }
  private think(g: Gun) {
    if (g.to) { g.status = "Mudando de posição"; return; } const S = this.sim; this.watch(g); if (g.auto || g.zone) this.choose(g); const a = g.aim; if (!a) { g.sol = null; g.status = g.auto ? "Sem alvo à vista" : "Fogo suspenso"; return; }
    if (a.c) { const c = a.c; if (!c.active || (!g.auto && !S.seen(c, g.side, 14))) { if (!c.active) { this.free(g); } g.status = "Alvo perdido de vista"; g.sol = null; return; }
      let m: Soldier | null = null, n = -1; for (let k = 0; k < 6; k++) { const s = c.men[this.rng.int(c.men.length)]; if (s.st !== "ok") continue; let q = 0; S.near(s.x, s.z, 4, (o) => { if (o.side === c.side) q++; }); if (q > n) { n = q; m = s; } } // o ponto mais cheio da tropa
      if (m) { a.x = m.x; a.z = m.z; } }
    g.sol = this.solve(g, a.x, a.z, a.c ? 0.5 : 0.1);
    if (!g.sol) g.status = "Fora de alcance"; else g.status = a.c ? `${this.metal(g) ? "Metralha" : "Granada"} ${a.c.cav ? "no" : "na"} ${a.c.name} do ${a.c.b.short}` : this.at(a.x, a.z, g.side) ? "Duelo com canhão inimigo" : g.zone ? "Batendo a área marcada" : "Batendo o ponto marcado";
  }
  metal(g: Gun) { const d = g.aim ? Math.hypot(g.aim.x - g.x, g.aim.z - g.z) : 1e9; return g.load === "metralha" ? d < GUN.canister * 1.3 : g.load === "auto" && !!g.aim?.c && d < GUN.canister * 0.8; }

  // ---------- passo ----------
  tick(dt: number) { for (const g of this.guns) this.gun(g, dt); for (const s of [...this.shells]) this.shell(s, dt);
    for (const b of this.blasts) if (b.t <= this.sim.t) this.boom(b.x, this.sim.ter.at(b.x, b.z) + 0.3, b.z, { by: b.by, gun: null }); this.blasts = this.blasts.filter((b) => b.t > this.sim.t);
    for (const s of this.pool) if (s.st === "ok" && !s.gun) { // servente sem peça: procura outra ou volta à retaguarda
      const g = this.guns.find((q) => q.side === s.side && !q.wreck && this.hands(q) > 0 && this.hands(q) < CREW); if (g) { this.seat(g, s); continue; }
      const d = DEPOT[s.side]; this.sim.via(s, d.x + 4, d.z); s.pace = 2.6; s.pose = 0; s.act = "idle"; this.sim.walk(s, dt); if (Math.hypot(d.x + 4 - s.x, d.z - s.z) < 4) s.st = "gone";
    } }
  private gun(g: Gun, dt: number) {
    const S = this.sim, T = S.ter, n = this.alive(g); let sup = 0; for (const s of g.crew) if (s.st === "ok") { s.sup = Math.max(0, s.sup - dt * 0.09); sup += s.sup / CREW; }
    if (g.wreck) return; if (!n) { g.status = g.spiked ? "Abandonado, encravado" : this.hands(g) ? "Serventes a caminho" : "Abandonado"; this.empty(g, dt); }
    if (S.mode !== "ate-o-fim" && S.mode !== "treino" && g.side !== S.player && this.hands(g) < CREW && (g.newT += dt) > 45) { g.newT = 0; if (!S.known[g.side].some((e) => Math.hypot(e.x - g.x, e.z - g.z) < 30)) this.recruit(g); } // a IA repõe a guarnição sozinha
    if (g.fix > 0 && n > 1) { g.fix -= (dt * n) / CREW; g.status = `${g.spiked ? "Desencravando" : "Trocando a roda"}, ${Math.ceil((g.fix * CREW) / n)} s`; if (g.fix <= 0) { g.fix = 0; g.spiked = false; g.hp = Math.max(g.hp, 0.85); } }
    if (g.rec > 0 && S.t - g.fireT > 1.2) g.rec = Math.max(0, g.rec - dt * 0.09 * n);
    if (g.to && n >= 3) this.roll(g, dt, n);
    g.crew.forEach((s, k) => {
      if (s.st !== "ok" || s.gun !== g) return; const q = this.post(g, k), d = Math.hypot(q.x - s.x, q.z - s.z); s.low = false;
      if (d > 14) S.via(s, q.x, q.z); else { s.gx = q.x; s.gz = q.z; } s.pace = g.to ? 1.6 : d > 5 ? 3.4 : 1.8; s.pose = 0;
      if (S.walk(s, dt)) { s.act = "idle"; return; } const busy = !g.ready && !g.to, f = k === 4 ? g.face : k < 2 ? g.face + (k ? -1.9 : 1.9) : g.face + (k === 2 ? 0.5 : -0.5);
      s.face += clamp(angDiff(s.face, f), -4 * dt, 4 * dt); s.act = S.t - g.fireT < 0.9 || (!busy && g.sol && k !== 4) ? "cower" : k === 0 && busy ? "ram" : k === 4 && g.sol ? "lay" : "idle"; s.pose = s.sup > 0.35 || (k === 4 && g.sol) ? 1 : 0;
    });
    if (n < 2) { if (n) g.status = "Um homem só não basta"; return; } if (g.fix > 0) return;
    g.thinkT -= dt; if (g.thinkT <= 0) { g.thinkT = 1; this.think(g); }
    if (!g.ready) { if (!g.to) g.t -= dt * (n / CREW) * (1 - sup * 0.5); if (g.t <= 0) g.ready = true; }
    const s = g.sol; if (!s || g.to) return;
    const da = angDiff(g.face, s.yaw), tr = GUN.traverse * (n / CREW) * dt; if (Math.abs(da) > 0.0015) { g.face += clamp(da, -tr, tr); } g.el += clamp(s.el - g.el, -0.12 * dt, 0.12 * dt);
    if (g.ready && Math.abs(da) < 0.003 && Math.abs(g.el - s.el) < 0.002 && g.rec <= 0.02) {
      const metal = this.metal(g); if (g.wait > S.t) return; if (this.masked(g, s, metal)) { g.wait = S.t + 1; g.status = "Espera: gente nossa na linha de tiro"; return; } this.fire(g, s, metal);
    }
  }
  private roll(g: Gun, dt: number, n: number) {
    const T = this.sim.ter, o = g.to!, d = Math.hypot(o.x - g.x, o.z - g.z); if (d < 0.6) { g.to = null; g.status = "Em posição"; this.block(g, false); this.block(g, true); return; }
    let x = o.x, z = o.z; if (d > 9) { let i = clamp((g.z / NC) | 0, 0, ND - 1) * NW + clamp((g.x / NC) | 0, 0, NW - 1); for (let k = 0; k < 2; k++) if (o.flow[i] >= 0) i = o.flow[i]; x = (i % NW) * NC + 2; z = ((i / NW) | 0) * NC + 2; }
    const f = Math.atan2(x - g.x, z - g.z), da = angDiff(g.face, f); g.face += clamp(da, -0.6 * dt, 0.6 * dt); if (Math.abs(da) > 0.6) return; const v = GUN.walk * (n / CREW) * Math.max(0.35, T.speedAt(g.x, g.z)) * dt, L = Math.hypot(x - g.x, z - g.z) || 1; this.block(g, false); g.x = clamp(g.x + ((x - g.x) / L) * v, 3, W - 3); g.z = clamp(g.z + ((z - g.z) / L) * v, 3, D - 3); this.block(g, true); g.roll += v / 0.72;
  }
  private gauss() { return (this.rng.next() + this.rng.next() + this.rng.next() - 1.5) * 1.15; }
  private fire(g: Gun, s: Shot, metal: boolean) {
    const S = this.sim, T = S.ter, r = this.rng, m = this.muzzle(g), by = g.crew.find((c) => c.st === "ok" && c.gun === g)!, loose = g.smooth ? 2.1 : 1; g.ready = false; g.t = GUN.load; g.rec = metal ? 1.3 : 0.5 + s.v / 400; g.fireT = S.t; g.fired++;
    for (let k = 0; k < 4; k++) T.puff(m.x + Math.sin(g.face) * (2 + k * 2.5), m.z + Math.cos(g.face) * (2 + k * 2.5), 1.1); for (const c of g.crew) c.spotT = S.t;
    S.events.push({ k: "gun", x: m.x, y: m.y, z: m.z, face: g.face, el: g.el, metal });
    if (metal) { for (let k = 0; k < 42; k++) this.ball(m, g.face + this.gauss() * 0.055, g.el + this.gauss() * 0.03 + 0.004, by, g); return; }
    // dispersão: pólvora, desgaste da alma e o enquadramento, que melhora a cada tiro no mesmo alvo
    const v = s.v * (1 + this.gauss() * 0.006 * loose + g.bias), yaw = g.face + this.gauss() * 0.0028 * loose, el = g.el + this.gauss() * 0.0011 * loose; g.bias *= 0.45; if (Math.abs(g.bias) < 0.004) g.bias = r.range(-0.004, 0.004);
    this.shells.push({ id: this.ids++, x: m.x, y: m.y, z: m.z, px: m.x, py: m.y, pz: m.z, vx: Math.sin(yaw) * Math.cos(el) * v, vy: Math.sin(el) * v, vz: Math.cos(yaw) * Math.cos(el) * v, gun: g, by, t: 0, fuse: 99, skips: 0 });
  }
  /** Uma bala da lata de metralha. */
  private ball(m: { x: number; y: number; z: number }, yaw: number, el: number, by: Soldier, g: Gun) {
    const S = this.sim, T = S.ter, dx = Math.sin(yaw), dz = Math.cos(yaw); let hit: Soldier | null = null, q = 1.5, y = m.y;
    for (; q < 170 && !hit; q += 0.8) { const x = m.x + dx * q, z = m.z + dz * q; y = m.y + Math.tan(el) * q - (G * q * q) / (2 * 260 * 260); if (x < 1 || z < 1 || x > W - 1 || z > D - 1) return; const i = T.idx(x, z), h = y - T.at(x, z); if (h <= 0 || (h < T.cov[i] && q > 2) || h < T.bags[i]) break; const home = S.homes.struck(x, y, z, g.side); if (home && this.rng.next() < 0.6) { S.homes.hurt(home, this.rng.range(0.1, 0.22), dx, dz, 0.3); S.events.push({ k: "impact", x, y, z, dx, dz, on: "madeira" }); return; } if (h < 1.8) S.near(x, z, 0.42, (o) => { if (!hit && o.st !== "dead" && !g.crew.includes(o) && h < (o.st === "down" || o.pose === 2 ? 0.4 : o.pose ? 1.15 : 1.7)) hit = o; }); }
    const x = m.x + dx * q, z = m.z + dz * q; S.events.push({ k: "impact", x, y, z, dx, dz, on: hit ? "corpo" : T.at(x, z) < 0 ? "agua" : T.cov[T.idx(x, z)] > 0.3 ? "madeira" : "terra" });
    if (hit) { S.maim(hit, by, 0.35, m); g.hits++; } S.near(x, z, 5, (o, d) => { if (o.side !== g.side) { o.sup = Math.min(1, o.sup + 0.12 * (1 - d / 6)); o.mor -= 0.5; } });
  }
  private shell(s: Shell, dt: number) {
    const S = this.sim, T = S.ter, r = this.rng; s.px = s.x; s.py = s.y; s.pz = s.z; let left = dt; const end = () => { this.shells = this.shells.filter((q) => q !== s); };
    while (left > 1e-6) {
      const sp = Math.hypot(s.vx, s.vy, s.vz), h = Math.min(left, 0.6 / sp); left -= h; s.t += h; s.fuse -= h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; const k = 1 - DRAG * sp * h; s.vx *= k; s.vz *= k; s.vy = s.vy * k - G * h;
      if (s.x < 1 || s.z < 1 || s.x > W - 1 || s.z > D - 1) return end(); if (s.fuse <= 0) { end(); return this.boom(s.x, s.y, s.z, s); }
      const i = T.idx(s.x, s.z), gr = T.at(s.x, s.z), y = s.y - gr;
      if (y < 1.8 && y > 0) S.near(s.x, s.z, 0.45, (o) => { if (o.st !== "dead" && !s.gun.crew.includes(o) && y < (o.st === "down" || o.pose === 2 ? 0.4 : o.pose ? 1.15 : 1.75)) { S.maim(o, s.by, 1, { x: s.x - s.vx, z: s.z - s.vz }); s.gun.hits++; } });
      const home = y < 2.6 && s.t > 0.05 ? S.homes.struck(s.x, s.y, s.z, s.gun.side) : null;
      if (home) { // atravessa a peça e a despedaça; nas mais duras a espoleta pode funcionar
        S.events.push({ k: "impact", x: s.x, y: s.y, z: s.z, dx: s.vx / sp, dz: s.vz / sp, on: "madeira" }); const arm = r.next() < S.homes.hard(home); S.homes.smash(home, s.vx / sp, s.vz / sp, 0.9); if (arm) { end(); return this.boom(s.x, Math.max(gr, s.y), s.z, s); } s.vx *= 0.85; s.vz *= 0.85;
      }
      if (y < 3.4 && y > 0 && T.cov[i] > 2 && s.t > 0.02) { // tronco: parte a árvore; a espoleta quase sempre funciona
        S.wild.treesNear(s.x, s.z, 1.1, (t) => { if (!t.st && t.t !== "bush") S.wild.fell(t, Math.atan2(s.vx, s.vz) + r.range(-0.4, 0.4), S.t, y); }); S.events.push({ k: "impact", x: s.x, y: s.y, z: s.z, dx: s.vx / sp, dz: s.vz / sp, on: "madeira" }); T.setCover(s.x, s.z, Math.min(0.9, Math.max(0.35, y)));
        if (r.next() < 0.75) { end(); return this.boom(s.x, s.y, s.z, s); } s.vx *= 0.6; s.vz *= 0.6;
      }
      if ((y > 0 && y < T.bags[i]) || (y > 0 && y < T.cov[i] && T.cov[i] < 2 && s.t > 0.05)) { end(); return this.boom(s.x, Math.max(gr, s.y), s.z, s); }
      if (s.y > Math.max(0, gr)) continue;
      const wet = gr < 0.05, mud = T.mud[i] > 0.55, graze = Math.asin(clamp(-s.vy / sp, -1, 1)) + (T.at(s.x + (s.vx / sp) * 1.2, s.z + (s.vz / sp) * 1.2) - gr) / 1.2;
      if (!wet && !mud && s.skips < 2 && graze < 0.12 && sp > 110 && r.next() < 0.4) { // rasante em chão firme: ricocheteia e estoura adiante
        s.skips++; s.y = gr + 0.06; s.vy = sp * r.range(0.03, 0.08); s.vx = s.vx * 0.62 + r.range(-4, 4); s.vz = s.vz * 0.62 + r.range(-4, 4); s.fuse = Math.min(s.fuse, r.range(0.25, 0.9)); T.crater(s.x, s.z, 0.9, 0.14); S.events.push({ k: "skip", x: s.x, y: gr, z: s.z, dx: s.vx / sp, dz: s.vz / sp }); continue;
      }
      end(); s.y = Math.max(0, gr);
      if ((wet || mud) && r.next() < 0.35) { if (!wet) T.crater(s.x, s.z, 1, 0.3); S.events.push({ k: "dud", x: s.x, y: s.y, z: s.z, wet }); return; } // afunda no brejo sem explodir
      return this.boom(s.x, s.y, s.z, s);
    }
  }
  /** Explosão: cratera, obras desfeitas, árvores, fogo, estilhaços e susto. */
  boom(x: number, y: number, z: number, s: { by: Soldier; gun: Gun | null }) {
    const S = this.sim, T = S.ter, r = this.rng, gr = T.at(x, z), up = y - Math.max(0, gr), wet = gr < 0.05, hit: { o: Soldier; d: number; p: number }[] = []; this.booms++;
    S.near(x, z, 18, (o, d) => {
      const c = Math.max(0, 1 - d / 18); o.sup = Math.min(1, o.sup + 0.6 * c * c + 0.05 * c); if (!o.medic) o.mor -= (o.side === s.by.side ? 2 : 4) * c * c * (1.3 - o.brave); if (d > 15 || o.st === "dead") return;
      const tall = o.st === "down" || o.pose === 2 ? 0.45 : o.pose ? 1.15 : 1.7, v = d < 1.2 ? 1 : T.vis(x, z, Math.max(y, gr + 0.45), o.x, o.z, T.at(o.x, o.z), tall, true); hit.push({ o, d, p: clamp(1.05 / (1 + (d / 2.1) ** 2.3), 0, 1) * Math.min(1, v * 1.15) * (wet ? 0.6 : 1) }); // a cobertura vale antes de a cratera abrir
    });
    if (up < 1.3) { const R = r.range(1.7, 2.3) * (T.mud[T.idx(x, z)] > 0.5 ? 1.15 : 1); S.homes.blast(x, z, R + 0.6); T.crater(x, z, R, r.range(0.6, 0.95) * (wet ? 0.6 : 1)); } else if (up < 6) S.homes.blast(x, z, 0.4); // no ar, só estilhaços
    if (!wet) S.wild.blast(x, z, S.t); T.puff(x, z, 2.2); T.puff(x - 4, z, 0.8);
    S.events.push({ k: "boom", x, y, z, on: wet ? "agua" : up > 1.3 ? "ar" : "terra" });
    for (const g of this.guns) this.hurt(g, Math.hypot(g.x - x, g.z - z)); for (const h of S.cav.horses) if (h.st === "tied" || h.st === "loose") { const d = Math.hypot(h.x - x, h.z - z); if (d < 5 && r.next() < 0.9 - d / 6) { h.st = "dead"; h.by = null; S.cav.killed++; S.events.push({ k: "horse", x: h.x, z: h.z }); } else if (d < 25 && h.st === "tied" && r.next() < 0.5) { h.st = "loose"; h.t = 0; } }
    for (const { o, d, p } of hit) if (r.next() < p) { if (S.maim(o, s.by, clamp(1.1 - d / 5, 0, 1), { x, z }) && s.gun) s.gun.hits++; if (d < 4 && o.st !== "ok") { const k = (1 - d / 4) * 1.6, L = d || 1; o.x = clamp(o.x + ((o.x - x) / L) * k, 2, W - 2); o.z = clamp(o.z + ((o.z - z) / L) * k, 2, D - 2); } }
  }
}
