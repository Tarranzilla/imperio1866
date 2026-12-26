// Acampamento: cozinhas, rancheiros, barracas e o sono de cada soldado.
// Energia = metade sono + metade comida. Comer não substitui dormir: sem sono, o homem cai onde estiver.
import type { Mapa } from "./terrain.ts";
import { comPa } from "./oficios.ts";
import { angDiff, clamp, smooth, hypot } from "./rng.ts";
import { Supply } from "./supply.ts";
import { D, KITCHEN, W } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Movel } from "./wild.ts";
import type { Box, Company, Side, Soldier } from "./types.ts";

/** Gasto e ganho por hora do jogo. */
export const LIFE = { awake: 1 / 20, hunger: 1 / 14, tent: 1 / 5, ground: 1 / 6.5, trench: 1 / 8, meal: 0.7, drop: 0.04 } as const;
export const POT = 160, TRAY = 24, COOKS = 8, BEARERS = 16;
/** Segundos entre ser acordado e estar de pé. */
export const DESPERTA = 1.3;
export type Watch = "turnos" | "todos" | "vigilia";
/** Luz do dia, de 0 (noite) a 1. Em maio, no Paraguai, o sol nasce pelas 6h30 e se põe pelas 17h15. */
export const daylight = (h: number) => smooth(5.6, 7.2, h) * smooth(18.2, 16.7, h);
export const energy = (s: Soldier) => (s.sleep + s.food) / 2;
/** Quanto do vigor resta: pleno até 40% de energia, caindo a 65% quando ela acaba. */
export const vigor = (s: Soldier) => 0.65 + 0.35 * clamp(energy(s) / 0.4, 0, 1);

export interface Kitchen { x: number; z: number; pot: number; flow: Mapa }
export interface Bearer { s: Soldier; k: number; st: "wait" | "fill" | "go" | "give"; n: number; c: Company | null; w: Soldier | null; t: number }

export class Camp {
  side: Side; c: Company; kitchens: Kitchen[] = []; cooks: Soldier[] = []; bearers: Bearer[] = []; tents: { x: number; z: number; r: number; m: Movel }[]; served = 0; slept = 0; dropped = 0;
  private sim: Sim; private clock = 0; private beds: (Soldier | null)[] = [];
  constructor(sim: Sim, side: Side, c: Company) {
    this.sim = sim; this.side = side; this.c = c; const T = sim.ter; this.kitchens = KITCHEN.filter((k) => k.side === side).map((k) => ({ x: k.x, z: k.z, pot: 70, flow: T.mapa(k.x, k.z, side) }));
    this.tents = sim.wild.moveis.filter((m) => m.t === "tent" && (side ? m.z < 60 : m.z > 300)).map((m) => ({ x: m.x, z: m.z, r: m.r, m }));
    for (let i = 0; i < 4; i++) this.cook(); this.bear(); this.bear();
  }
  refresh(k: Kitchen) { k.flow = this.sim.ter.mapa(k.x, k.z, this.side); }
  get cooking() { return this.cooks.filter((s) => s.st === "ok").length; }
  get bearing() { return this.bearers.filter((b) => b.s.st === "ok").length; }
  get rations() { return Math.floor(this.kitchens.reduce((a, k) => a + k.pot, 0)); }
  /** Camas livres nas barracas. */
  get free() { let n = 0; for (let i = 0; i < this.tents.length * 4; i++) if (!this.taken(i)) n++; return n; }
  get sleeping() { return this.sim.men.filter((s) => s.side === this.side && s.st === "ok" && s.off?.k === "dormir" && s.off.st === "on").length; }

  private enlist(p: { x: number; z: number }, cook: boolean) {
    const s = this.c.men.find((m) => m.cook === cook && m.st === "gone") ?? this.c.men.find((m) => m.cook === cook && m.st === "dead"); if (!s) return null; if (s.st === "gone" && (s.gib || s.grav)) this.sim.recruta(s); this.sim.bury(s); this.sim.retirada.limpa(s);
    Object.assign(s, { st: "ok", act: "idle", pose: 0, hp: 1, hits: 0, v: 0, crawl: false, stab: false, lift: 0, carrier: null, helper: null, foe: null, gib: 0, burn: 0, char: 0, hurt: 0, hitT: -99, spotT: -99, x: p.x, z: p.z, px: p.x, pz: p.z, gx: p.x, gz: p.z }); return s;
  }
  /** Mais um cozinheiro, na cozinha que tem menos. */
  cook() { const n = this.kitchens.map((_, i) => this.cooks.filter((s) => s.st === "ok" && s.kit === i).length), i = n[1] < n[0] ? 1 : 0, k = this.kitchens[i], s = this.enlist({ x: k.x + (n[i] % 2 ? 1.1 : -1.1), z: k.z + (n[i] > 1 ? -1 : 0.9) }, true); if (!s) return false; s.kit = i; s.face = Math.atan2(k.x - s.x, k.z - s.z); this.cooks = this.cooks.filter((q) => q !== s); this.cooks.push(s); return true; }
  /** Mais um rancheiro: leva a comida da cozinha até a linha. */
  bear() { const i = this.bearers.filter((b) => b.k === 1).length < this.bearers.filter((b) => b.k === 0).length ? 1 : 0, k = this.kitchens[i], s = this.enlist({ x: k.x + 2.5, z: k.z + (this.bearers.length % 4) - 1.5 }, false); if (!s) return false; this.bearers = this.bearers.filter((b) => b.s !== s); this.bearers.push({ s, k: i, st: "wait", n: 0, c: null, w: null, t: 0 }); return true; }

  // ---------- camas ----------
  /** Barraca queimada, em chamas ou já fumegando: ninguém dorme nela nem ao lado. */
  private perdida(i: number) { const m = this.tents[(i % (this.tents.length * 4)) >> 2].m; return m.char > 0 || m.soma > m.lim * 0.4; }
  private taken(i: number) { if (this.perdida(i)) return true; const s = this.beds[i]; return !!s && s.st === "ok" && s.off?.k === "dormir" && s.off.bed === i; }
  /** Quatro por barraca; as vagas seguintes são no chão, em três fileiras de cada lado dela. */
  private spot(i: number) { const n = this.tents.length * 4, t = this.tents[(i % n) >> 2], k = i % 4, row = Math.floor(i / n), a = (k & 1 ? 1 : -1) * (row ? 1.55 + row : 0.62), b = k > 1 ? 0.95 : -0.95, s = Math.sin(t.r), c = Math.cos(t.r); return { x: clamp(t.x + c * a + s * b, 1.5, W - 1.5), z: clamp(t.z - s * a + c * b, 1.5, D - 1.5), f: t.r }; }
  /** `serve`: quem foge do perigo recusa a barraca que também está nele. */
  bed(s: Soldier, serve?: (x: number, z: number) => boolean) {
    const T = this.sim.ter, n = this.tents.length * 4; for (const base of [0, n, n * 2, n * 3]) { let bi = -1, bd = 1e9; for (let i = base; i < base + n; i++) { if (this.taken(i)) continue; const p = this.spot(i), d = hypot(p.x - s.x, p.z - s.z); if (d < bd && T.at(p.x, p.z) > 0.2 && (i < n || T.cov[T.idx(p.x, p.z)] < 0.3) && (!serve || serve(p.x, p.z))) { bd = d; bi = i; } } if (bi >= 0) { this.beds[bi] = s; return { i: bi, ...this.spot(bi), d: bd }; } }
    return null;
  }

  // ---------- quem sai do posto, e quando ----------
  private calm(c: Company) { return c.cd > 130 && c.sup < 0.12 && !c.moving && c.order.k === "hold" && !c.works.length && !c.trench?.want; }
  /** Dorme por ali: na cama que a tropa fez, na vala ou, em último caso, onde está. */
  deita(s: Soldier) { const H = this.sim.homes, cama = H.bed(s, this.calm(s.c)), b = cama ?? H.nook(s) ?? H.level(s), it = cama && H.dono(s.c.trench, cama); s.off = { k: "dormir", st: hypot(b.x - s.x, b.z - s.z) > 0.3 ? "go" : "on", x: b.x, z: b.z, bed: -2, t: 0, f: b.f, h: b.h }; if (it?.com) { s.off.item = it; if (s.seed < 0.35) s.off.f = b.f + Math.PI; } /* na tarimba, a cabeça fica sempre do lado do inimigo: quem dorme de bruços se vira */ this.sim.mente.noticia.acorda[s.id] = 1e9; this.larga(s); }
  larga(s: Soldier) { s.box = null; s.rest = 0; s.target = null; s.fin = null; s.cvx = NaN; if (s.help) { s.help.helper = null; s.help = null; } }
  /** Chama de volta quem está fora do posto. */
  recall(c: Company) { for (const s of c.men) if (s.off && s.off.k !== "recado" && (s.off.k !== "dormir" || s.sleep > 0.12)) this.back(s); if (c.nap) { c.nap = false; this.sim.cav.ride(c, true); } }
  back(s: Soldier) { if (!s.off) return; if (s.off.k === "dormir") { this.sim.mente.noticia.acorda[s.id] = 1e9; this.sim.repouso.marca(s); } s.off = null; s.act = "idle"; s.pose = 0; s.low = false; s.v = 0; s.gx = s.x; s.gz = s.z; const [x, z] = this.sim.slot(s); s.away = hypot(x - s.x, z - s.z) > 9; }
  private shifts(c: Company) {
    const S = this.sim, L = c.men.filter((s) => s.st === "ok" && !s.gun); c.sleep = c.food = 0; c.asleep = c.eating = 0; if (!L.length) return;
    for (const s of L) { c.sleep += s.sleep / L.length; c.food += s.food / L.length; if (s.off) { if (s.off.k === "dormir") c.asleep++; else if (s.off.k === "comer") c.eating++; } }
    const P = S.repouso, p = P.da(c), calm = this.calm(c) && !P.tensa(c), night = S.light < 0.35, n = L.length; P.fila(c, L.filter((s) => !s.off && s.sleep < 0.1).length);
    if (c.watch === "vigilia") for (const s of L) if (s.off?.k === "licao" || s.off?.k === "rancho" || s.off?.k === "canto" || (S.mente.on.amigos && s.off?.k === "espia")) this.back(s); // em vigília ninguém passeia
    if (c.watch === "vigilia" && c.asleep) for (const s of L) if (s.off?.k === "dormir" && s.sleep > 0.15) this.back(s);
    if (c.cd < 90 || c.sup > 0.25) for (const s of L) if (s.off && s.off.k !== "recado" && s.off.k !== "dormir" && s.sleep > 0.12) this.back(s); // inimigo perto da companhia: quem passeia volta
    if (!calm && c.asleep) { const max = P.teto(c, n); if (c.asleep > max) for (const s of L.filter((m) => m.off?.k === "dormir" && P.volte(m)).sort((a, b) => b.sleep - a.sleep).slice(0, c.asleep - max)) { if (S.mente.on.noticia && s.off!.st === "on") S.mente.noticia.chama(s, 5); else if (s.off!.st !== "up") this.back(s); } } // e, dos que dormem, os mais descansados: a linha não fica vazia
    // o esquadrão apeia para dormir e monta quando a maioria descansou
    if (c.cav && calm && c.up && !c.nap && c.watch !== "vigilia" && c.sleep < (c.watch === "todos" ? 0.9 : night ? 0.65 : 0.3)) { S.cav.ride(c, false); c.nap = true; return; }
    if (c.nap && c.sleep > 0.9 && c.asleep < n * 0.2) { c.nap = false; S.cav.ride(c, true); return; }
    const want = c.watch === "todos" ? 0.95 : night ? 0.72 : 0.36; let beds = c.watch === "vigilia" ? 0 : c.watch === "todos" ? (calm ? n : Math.ceil(n / 2)) : Math.ceil(n * (night ? 0.5 : 0.3)); if (!calm) beds = Math.min(beds, P.cota(c, n, p)); if (S.mente.on.noticia) beds = Math.min(beds, Math.max(1, n - (n > 12 ? 2 : 1))); /* alguém vigia */ beds -= c.asleep; if (!calm) for (const s of L) if (!s.off && s.away) beds--; /* quem ainda volta da cama também falta na linha */
    const N = S.mente.on.noticia ? S.mente.noticia : null, at = (s: Soldier) => !s.off && !s.foe && !s.up && !s.help && (!s.away || Math.min(s.sleep, s.food) < 0.25) && s.sup < 0.25;
    if (beds > 0 && !calm) { if (P.vez(c)) for (const s of L.filter((m) => at(m) && m.sleep < (c.order.k === "attack" ? 0.3 : want) && P.pode(m)).sort((a, b) => P.ordem(a, b)).slice(0, 3)) if (P.retira(s)) break; beds = 0; } // com perigo, um de cada vez, e para longe da linha
    if (beds > 0) for (const s of L.filter((m) => at(m) && m.sleep < want && P.pode(m) && !(N && m.sleep > 0.06 && N.barulho(m.x, m.z) > 2)).sort((a, b) => a.sleep - b.sleep).slice(0, Math.min(beds, 4))) {
      if (!P.calmo(s)) { if (P.vez(c)) P.retira(s); continue; } const p = calm && s.rank !== 1 && !(c.trench && s.seed < 0.6) && !S.homes.camaLivre(s, calm) ? this.bed(s) : null; if (p && p.d < 260) { this.larga(s); s.off = { k: "dormir", st: "go", x: p.x, z: p.z, bed: p.i, t: 0 }; s.away = true; } else this.deita(s); // o capitão dorme junto da tropa; quem mora na vala costuma dormir ali mesmo, se há calma
    }
    const due = this.bearers.some((b) => b.c === c && b.s.st === "ok"), eat = c.watch === "vigilia" ? 0 : Math.ceil(n * 0.25) - c.eating;
    if (calm && eat > 0) for (const s of L.filter((m) => at(m) && m.food < (due ? 0.2 : 0.42)).sort((a, b) => a.food - b.food).slice(0, Math.min(eat, 3))) {
      const k = this.near(s.x, s.z); if (!k || hypot(k.x - s.x, k.z - s.z) > 230) break; const a = s.seed * 6.28, r = 2.7 + ((s.seed * 37) % 1) * 3.2; this.larga(s); s.off = { k: "comer", st: "go", x: k.x + Math.cos(a) * r, z: k.z + Math.sin(a) * r, bed: this.kitchens.indexOf(k), t: 0 }; s.away = true; // ninguém serve a companhia: um turno vai buscar
    }
  }
  private near(x: number, z: number) { return this.kitchens.filter((k) => k.pot >= 4).sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z))[0] ?? null; }
  /** Vai até um ponto do acampamento: de longe, pelo caminho já calculado; de perto, direto. */
  private go(s: Soldier, x: number, z: number) {
    const p = s.off?.pouso; if (p) { const d = hypot(x - s.x, z - s.z); if (!s.off!.perto && d > 14) { if (Supply.follow(this.sim, s, p as unknown as Box, 12) < 12) s.off!.perto = true; } else this.sim.via(s, x, z); return d; }
    const k = [...this.kitchens].sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z))[0], d = hypot(x - s.x, z - s.z);
    if (s.off?.k !== "espia" && d > 45 && hypot(k.x - s.x, k.z - s.z) > 30) Supply.follow(this.sim, s, k as unknown as Box); else this.sim.via(s, x, z); return d;
  }
  /** O passo de quem está dormindo, comendo ou a caminho. Falso: volta às ordens da companhia. */
  duty(s: Soldier, dt: number): boolean {
    const o = s.off!, S = this.sim, c = s.c, P = S.repouso; if (s.st !== "ok" || s.foe || s.up) { s.off = null; return false; }
    if ((s.thinkT -= dt) <= 0) { s.thinkT = 0.5; const foge = !!o.pouso && o.st === "go"; if (foge) { o.baixo = P.em(s.side, s.x, s.z) > 0.5; if (P.perdido(s) && !P.muda(s)) { this.back(s); return false; } } /* a caminho da cama: curvado enquanto o inimigo pode vê-lo, e sem voltar por qualquer tiro */ let hot = (!foge && s.sup > 0.3) || S.t - s.hitT < 4 || (!foge && S.medo.teme(s)) || (c.order.k === "charge" && s.sleep > 0.1); const N = S.mente.on.noticia ? S.mente.noticia : null, dorme = !!N && o.k === "dormir" && o.st === "on"; if (dorme && (S.t > N!.acorda[s.id] || (N!.barulho(s.x, s.z) > 2.5 && s.sleep > 0.06))) { N!.acorda[s.id] = 1e9; if (s.sleep > 0.06) hot = true; } if (o.k === "dormir" && o.st === "on" && P.alarma(s)) { if (dorme) N!.chama(s, 4); else hot = true; } if (!hot) for (const e of S.known[s.side]) if (hypot(e.x - s.x, e.z - s.z) < (dorme ? 9 : foge ? 14 : 42)) { hot = true; break; } if (hot && !(N && o.k === "dormir" && o.st !== "go" && S.t - s.hitT >= 4)) { this.back(s); return false; } if (hot && o.st === "on") { o.st = "up"; o.t = 0; } }
    if (o.k === "dormir" && o.bed >= 0 && o.st !== "up" && this.perdida(o.bed)) { if (o.st === "go") { this.back(s); return false; } o.st = "up"; o.t = 0; }
    if (o.st === "up") { s.v = 0; s.act = "idle"; s.pose = 1; s.low = true; if ((o.t += dt) < DESPERTA) return true; if (o.k === "dormir" && P.muda(s)) return true; this.back(s); return false; } // acordado: senta, olha em volta e só então se levanta
    if (o.st === "go") { const d = this.go(s, o.x, o.z); s.low = !!o.baixo; s.pose = s.low ? 1 : 0; s.pace = s.low ? 2.6 : 2.1; s.act = "idle"; const near = o.bed < 0 && !o.pouso, com = !!o.item?.com || o.k === "canto", R = com ? 0.3 : o.bed < 0 ? 0.6 : 1.7; if (d > R && (o.t += dt) < (o.pouso ? 240 : o.k === "espia" || o.k === "licao" || com ? 45 : near ? 14 : 240)) { if (near && d < 9) { s.gx = o.x; s.gz = o.z; s.low = S.ter.dig[S.ter.idx(s.x, s.z)] < -0.4 && c.cd < 200; s.pose = s.low ? 1 : 0; s.pace = 1.4; } if (com && d <= 0.55) s.v = Math.max(s.v, 0.2); /* parado, ele só arranca para mais de 55 cm: dá o passo que falta */ S.walk(s, dt); return true; }
      o.st = "on"; o.t = 0; if (o.k === "dormir") S.mente.noticia.acorda[s.id] = 1e9; if (d <= R) { s.x = o.x; s.z = o.z; } else if (o.k === "dormir") { if (!P.calmo(s)) { this.back(s); return false; } o.item = undefined; o.pouso = undefined; const b = S.homes.level(s); o.bed = -2; o.f = b.f; o.h = b.h; } else if (o.k === "roda" || o.k === "obra" || o.k === "espia" || o.k === "licao" || o.k === "rancho" || o.k === "canto") { this.back(s); return false; } } // caminho fechado: deita onde está
    s.v = 0; o.t += dt;
    if (o.k === "dormir") {
      const sit = o.h !== undefined && o.h >= 0; s.act = "sleep"; s.pose = sit ? 1 : 2; s.low = true; if (o.bed >= 0) s.face = this.spot(o.bed).f; else if (o.f !== undefined) s.face = o.f; const h = dt / S.hourLen; s.sleep = Math.min(1, s.sleep + h * (o.item?.k === "tarimba" ? LIFE.tent : o.bed < 0 ? LIFE.trench : o.bed < this.tents.length * 4 ? LIFE.tent : LIFE.ground) + h * LIFE.awake);
      if (s.sleep >= 0.98 || (s.sleep > 0.85 && S.light > 0.6 && c.watch !== "todos") || P.basta(s)) { this.slept++; this.back(s); return false; } return true;
    }
    if (o.k === "obra") { // ajeitando a vala: cava, finca, amarra
      const it = o.item!, sound = S.homes.good(it); if (!sound) { this.back(s); return false; } s.pose = 0; s.act = comPa(it) ? "dig" : "build"; s.face = Math.atan2(it.x - s.x, it.z - s.z);
      if (S.homes.labor(it, dt * (it.com && c.eng ? 3 : 1) * S.mente.oficios.obra(s, it))) { it.by = null; s.mor = Math.min(100, s.mor + 3); this.back(s); return false; } return true;
    }
    if (o.k === "roda") { const bom = (o.item?.com?.tipo === "descanso" ? 2 : 1) * S.mente.oficios.ouve(s); s.act = "sit"; s.pose = 1; s.face = o.f ?? s.face; s.mor = Math.min(Math.max(s.mor, 90), s.mor + dt * 0.12 * bom); s.fat = Math.max(0, s.fat - dt * 0.012 * bom); if (o.t < (o.end ?? 30) && S.homes.good(o.item!)) return true; this.back(s); return false; }
    if (o.k === "rancho") return S.mente.oficios.rancha(s, dt);
    if (o.k === "canto") return S.mente.canto.passo(s, dt);
    if (o.k === "licao") return S.mente.licao.passo(s, dt);
    if (o.k === "espia") { s.act = "idle"; s.pose = 0; s.face += clamp(angDiff(s.face, o.f ?? s.face), -2 * dt, 2 * dt); if (o.t < (o.end ?? 15)) return true; this.back(s); return false; }
    s.act = "eat"; s.pose = 1; if (o.t < 8) return true; const k = this.kitchens[o.bed]; if (o.bed >= 0 && k) { if (k.pot < 1) { this.back(s); return false; } k.pot--; s.food = Math.min(1, s.food + LIFE.meal); this.served++; } this.back(s); return false;
  }
  /** Gasto de todos os combatentes, medido a cada passo lento. */
  private drain(dt: number) {
    const S = this.sim, h = dt / S.hourLen; for (const s of S.men) {
      if (s.side !== this.side || s.medic || (s.st !== "ok" && s.st !== "rout")) continue; const run = s.v > 2.8 ? 1.6 : 1; s.sleep = Math.max(0, s.sleep - h * LIFE.awake * run); s.food = Math.max(0, s.food - h * LIFE.hunger * run * (s.act === "sleep" ? 0.5 : 1));
      if (s.sleep <= LIFE.drop && !s.off && !s.foe && !s.up && !s.gun && s.st === "ok" && s.c.order.k !== "charge") if (S.repouso.desaba(s)) { this.deita(s); this.dropped++; } // cai de sono onde está, se ali não há perigo
    }
  }

  // ---------- passo ----------
  tick(dt: number) {
    const S = this.sim; this.clock -= dt; const ai = this.side !== S.player;
    if (this.clock <= 0) {
      this.clock = 1; S.repouso.mede(this.side); if (S.living) this.drain(1); for (const c of S.cos) if (c.side === this.side && c.active) this.shifts(c);
      for (let i = 0; i < this.kitchens.length; i++) { const k = this.kitchens[i], n = this.cooks.filter((s) => s.st === "ok" && s.kit === i).length; k.pot = Math.min(POT / 2, k.pot + (n * 15) / S.hourLen); }
      if (ai && S.mode !== "ate-o-fim" && S.mode !== "treino" && S.rng.next() < 0.02) { if (this.bearing < 5) this.bear(); else if (this.cooking < 4) this.cook(); }
    }
    for (const s of this.cooks) { if (s.st !== "ok") continue; const k = this.kitchens[s.kit], i = this.cooks.indexOf(s); s.gx = k.x + (i % 4 > 1 ? 1.2 : -1.2); s.gz = k.z + (i % 8 > 3 ? -0.9 : 0.7); s.pace = 1.4; s.pose = 0; if (!S.walk(s, dt)) { s.act = "cook"; s.face = Math.atan2(k.x - s.x, k.z - s.z); } }
    this.bearers.forEach((b, i) => this.carry(b, i, dt));
  }
  private danger(x: number, z: number, r: number) { return this.sim.known[this.side].some((e) => e.st === "ok" && hypot(e.x - x, e.z - z) < r); }
  private carry(b: Bearer, i: number, dt: number) {
    const s = b.s, S = this.sim, k = this.kitchens[b.k]; if (s.st !== "ok") { b.st = "wait"; b.c = null; b.w = null; b.n = 0; return; } s.low = S.ter.dig[S.ter.idx(s.x, s.z)] < -0.4; s.pose = s.low ? 1 : 0;
    const need = (c: Company) => c.men.reduce((a, m) => a + (m.st === "ok" && m.food < 0.62 && !m.gun ? 1 - m.food : 0), 0);
    if (b.st === "fill") { s.v = 0; s.act = "take"; if ((b.t -= dt) <= 0) { const n = Math.min(TRAY, Math.floor(k.pot)); k.pot -= n; b.n = n; b.st = n ? "go" : "wait"; } return; }
    if (b.st === "give") { s.v = 0; s.act = "take"; if ((b.t -= dt) <= 0) { const w = b.w; if (w?.st === "ok" && b.n > 0) { b.n--; this.served++; w.food = Math.min(1, w.food + LIFE.meal); if (!w.off && !w.foe && w.c.cd > 60 && !w.c.moving && !w.up && !w.help) w.off = { k: "comer", st: "on", x: w.x, z: w.z, bed: -2, t: 0 }; } b.w = null; b.st = "go"; s.act = "idle"; } return; }
    if (b.st === "wait" || (b.st === "go" && b.n <= 0)) {
      b.n = 0; b.w = null; b.st = "wait"; b.c = null; const x = k.x + 2.6 + ((i >> 2) % 2) * 1.2, z = k.z + (i % 4) * 1.1 - 1.6, d = hypot(x - s.x, z - s.z);
      if (d > 2) { if (d > 30) Supply.follow(S, s, k as unknown as Box); else { s.gx = x; s.gz = z; } s.pace = 2.6; S.walk(s, dt); return; } s.v = 0; s.act = "idle"; if (k.pot < 12) return;
      let bs = 0; for (const c of S.cos) { if (c.side !== this.side || !c.active || c.moving || c.cd < 30 || c.order.k === "charge") continue; const v = need(c) / (1 + 3 * this.bearers.filter((q) => q.c === c).length) / (120 + hypot(c.cx - s.x, c.cz - s.z)); if (need(c) > 2.5 && v > bs) { bs = v; b.c = c; } }
      if (b.c) { b.st = "fill"; b.t = 4; } return;
    }
    const c = b.c!; if (!c.active || need(c) < 0.4 || this.danger(s.x, s.z, 16)) { if (this.danger(s.x, s.z, 16)) { b.n = 0; } else { b.c = S.cos.filter((q) => q.side === this.side && q.active && !q.moving && q.cd > 30 && need(q) > 1.5).sort((p, q) => hypot(p.cx - s.x, p.cz - s.z) - hypot(q.cx - s.x, q.cz - s.z))[0] ?? null; if (!b.c) b.n = 0; } b.w = null; return; }
    if (!b.w || b.w.st !== "ok" || b.w.food >= 0.62) { b.w = null; let bd = 1e9; for (const m of c.men) if (m.st === "ok" && !m.gun && m.food < 0.62 && m.off?.st !== "go" && hypot(m.x - c.cx, m.z - c.cz) < 45 && !this.bearers.some((q) => q !== b && q.w === m)) { const d = hypot(m.x - s.x, m.z - s.z) + m.food * 12; if (d < bd) { bd = d; b.w = m; } } if (!b.w) { b.c = null; b.n = 0; return; } }
    if (hypot(b.w.x - s.x, b.w.z - s.z) < 1.5) { b.st = "give"; b.t = 0.8; s.face = Math.atan2(b.w.x - s.x, b.w.z - s.z); return; }
    S.via(s, b.w.x, b.w.z); s.pace = 2.7; S.walk(s, dt); s.act = "haul";
  }
}
