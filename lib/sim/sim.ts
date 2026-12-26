import { Rng, angDiff, clamp, smooth, hypot } from "./rng.ts";
import { assign } from "./assign.ts";
import { Homes } from "./homes.ts";
import { Prison } from "./prison.ts";
import { BEARERS, COOKS, Camp, daylight, energy, vigor } from "./camp.ts";
import { D, FILA, HOSPITAL, NC, ND, NW, Terrain, W, WORKS, faixa, trabalho } from "./terrain.ts";
import type { Kind, Trench } from "./terrain.ts";
import type { Battalion, Company, Ev, FireMode, Form, Objective, Order, OrderKind, Route, Side, Soldier, Step, Surface } from "./types.ts";
import { Commander } from "./commander.ts";
import { BRACOS, avalia, piora, sara, tronco } from "./feridas.ts";
import { MAX_DUPLAS, MedCorps, TEAMS } from "./medics.ts";
import { ENFERMEIROS, POSTOS } from "./postos.ts";
import { AMMO, RUNNERS, SLOTS, Supply } from "./supply.ts";
import { Artillery } from "./artillery.ts";
import { Band } from "./band.ts";
import { CAV, Cavalry, RIDE, gait } from "./cavalry.ts";
import { Limpeza } from "./limpeza.ts";
import { Wild } from "./wild.ts";
import { feitio } from "./gente.ts";
import { Medo } from "./medo.ts";
import { DEITA, assenta, emLanco, levanta } from "./deita.ts";
import { Balde } from "./balde.ts"; import { Barris } from "./barril.ts";
import { RESERVA, SEGUNDA, conserva, reparte, vagas, type Parte, type Trecho } from "./guarnicao.ts";
import { Mente } from "./mente.ts";
import { REPOUSO, Repouso } from "./repouso.ts";
import { Parede } from "./parede.ts";
import { Retirada, VOLTA } from "./retirada.ts";
import { art } from "./planos.ts";
import { planTrench } from "./plan.ts";
import type { Seg, TrenchPlan } from "./plan.ts";

export const DT = 0.05;
export const EYE = [1.55, 1.0, 0.4], TALL = [1.7, 1.15, 0.45];
/** Minié raiada (Brasil) x mosquete de alma lisa (Paraguai): alcance contra ímpeto. */
export const ARMS = [
  { range: 260, p0: 0.084, fall: 75, reload: 10, pref: 115, assault: 26, melee: 0.9, mor: 80 },
  { range: 125, p0: 0.3, fall: 40, reload: 10.5, pref: 52, assault: 38, melee: 1.3, mor: 93 },
] as const;
/** Arma de cada tropa. */
export const arm = (c: Company) => (c.cav ? CAV : ARMS[c.side]);
const tall = (s: Soldier) => (s.up ? 2.5 : TALL[s.pose]); // homem a cavalo é alvo alto
/** Serve de alvo: de pé, em fuga ou se arrastando; nunca quem está sendo socorrido. */
const aimable = (s: Soldier) => s.st === "ok" || s.st === "rout" || (s.st === "down" && (s.anda && s.pose !== 2 ? true : s.crawl && !s.helper) && s.lift < 0.05);
const BULLET = 240; // m/s
/** Comando: segundos até um sargento assumir, duração da chamada do capitão e intervalo entre chamadas. */
export const LEAD = { wait: 20, call: 18, rest: 45, near: 35 } as const;
export const CRAWL = 3.6;
/** A vaga ainda pede trabalho? Ao desmanchar, é o que falta tapar. */
const todo = (t: Trench, q?: { p: number }) => !!q && (t.raze ? q.p > 0 : q.p < 1);
const HC = 4, HW = Math.ceil(W / HC), HD = Math.ceil(D / HC);
const fwd = (h: number): [number, number] => [Math.sin(h), Math.cos(h)];

/** O motor de JavaScript guarda o tipo de cada campo pelo primeiro valor visto; quando um 0 vira 0,5 no meio da batalha, joga fora o código compilado de tudo o que lê o soldado. Aqui um deles mostra todos os tipos antes de começar. Não muda valor nenhum. */
const molda = (L: object[]) => { const o = L[0] as Record<string, unknown>; if (!o) return; for (const k in o) { const v = o[k]; if (k === "id" || k === "side" || k === "name") continue; if (typeof v === "number") { o[k] = 0.5; o[k] = v; } else if (v === null) { o[k] = {}; o[k] = []; o[k] = null; } else if (typeof v === "boolean") { o[k] = !v; o[k] = v; } else if (typeof v === "string") { o[k] = "ok"; o[k] = v; } } for (const q of L as { x?: number; cx?: number }[]) if (q.x !== undefined) q.x = q.x; else q.cx = q.cx; };
export class Sim {
  t = 0; ter: Terrain; rng: Rng; men: Soldier[] = []; cos: Company[] = []; bats: Battalion[] = [];
  objs: Objective[]; score: [number, number] = [0, 0]; winner: Side | -1 = -1; reason = ""; /** Como a partida acaba: por pontos ou debandada; só quando um lado some; nunca, com reforços; ou é treino. */
  mode: "normal" | "ate-o-fim" | "infinita" | "treino" = "normal"; wiped: Side | -1 = -1; private musterT = 0;
  /** Hora do dia, de 0 a 24, e quantos segundos dura uma hora. Com `dayOn` falso, o sol fica parado. */
  hour = 11 + 55 / 60; hourLen = 60; dayOn = true; living = true; hunting: Side | -1 = -1; private huntT = 0;
  get light() { return daylight(this.hour); }
  /** Alcance da vista: à noite, um terço do normal. O clarão de um tiro se vê de longe. */
  get sight() { return 0.34 + 0.66 * this.light; }
  get endless() { return this.mode === "infinita"; }
  events: Ev[] = []; /** Os homens de cada lado, na ordem de sempre. */ lados: [Soldier[], Soldier[]] = [[], []]; /** Os que ainda servem de alvo neste passo, na mesma ordem. */ private vivos: [Soldier[], Soldier[]] = [[], []]; mente: Mente; known: [Soldier[], Soldier[]] = [[], []];
  player: Side | -1; commanders: Commander[] = [];
  med: [MedCorps, MedCorps]; camp: [Camp, Camp]; homes: Homes; prison: [Prison, Prison]; supply: [Supply, Supply]; wild: Wild; readonly retirada = new Retirada(this); readonly repouso = new Repouso(this); art: Artillery; cav: Cavalry; band: Band;
  private bullets: { t: number; hit: Soldier | null; by: Soldier; x: number; y: number; z: number; nx: number; nz: number; dx: number; dz: number; on: Surface }[] = [];
  medo: Medo; limpeza: Limpeza; balde: Balde; barris: Barris; parede: Parede; readonly goal = 1000;
  private grid: Soldier[][] = Array.from({ length: HW * HD }, () => []); private cheias: Soldier[][] = [];
  private slowT = 0; private jobs: (() => void)[] = []; finished = 0; crawledIn = 0;

  constructor(player: Side | -1 = 0, seed = 1866) {
    this.player = player; this.rng = new Rng(seed * 7 + 13); this.ter = new Terrain(1866);
    this.objs = ([["Fosso de Mallet", 260, 268], ["Elevação central", 250, 174], ["Picada do Potrero Pires", 122, 208], ["Palmar de Yataí", 405, 205], ["Passo do Estero", 280, 82]] as const)
      .map(([name, x, z], id) => ({ id, name, x, z, owner: id === 0 ? 0 : id === 4 ? 1 : -1, prog: 0, taker: -1 }) as Objective);
    this.addBattalion(0, "4º de Infantaria", "4º Inf.", 150, 318, Math.PI);
    this.addBattalion(0, "6º de Infantaria", "6º Inf.", 262, 306, Math.PI);
    this.addBattalion(0, "11º de Voluntários da Pátria", "11º V.P.", 372, 316, Math.PI);
    this.addBattalion(1, "Batalhão 6", "Bat. 6", 92, 26, 0);
    this.addBattalion(1, "Batalhão 40", "Bat. 40", 270, 22, 0);
    this.addBattalion(1, "Batalhão 7", "Bat. 7", 420, 26, 0);
    this.addBattalion(0, "Engenheiros", "Btl. de Eng.", 312, 328, Math.PI, true);
    this.addBattalion(1, "Sapadores", "Btl. de Sap.", 345, 18, 0, true);
    this.addBattalion(0, "Cavalaria", "Rgt. de Cav.", 448, 338, Math.PI, false, true);
    this.addBattalion(0, "Banda de Música", "11º V.P.", 206, 336, Math.PI, false, false, true);
    this.med = [0, 1].map((k) => {
      const side = k as Side, t = this.bats[side * 3].co[0];
      const c: Company = { ...t, id: -1 - side, name: "Corpo de Saúde", b: { ...t.b, id: -1, name: "Corpo de Saúde", short: "Saúde", co: [] }, men: [], trench: null, threats: [], status: "De prontidão" };
      for (let i = 0; i < 24; i++) { const s: Soldier = { ...t.men[2], id: this.men.length, c, medic: true, rank: 0, hp: 1, ...this.proprio(side), seed: this.rng.next() }; c.men.push(s); this.men.push(s); }
      return new MedCorps(this, side, c);
    }) as [MedCorps, MedCorps];
    this.supply = [0, 1].map((k) => {
      const side = k as Side, t = this.bats[side * 3].co[0];
      const c: Company = { ...t, id: -3 - side, name: "carregador", b: { ...t.b, id: -2, name: "Suprimentos", short: "trem de suprimentos", co: [] }, men: [], trench: null, threats: [], status: "" };
      for (let i = 0; i < SLOTS + RUNNERS; i++) { const s: Soldier = { ...t.men[2], id: this.men.length, c, medic: true, porter: true, runner: i >= SLOTS, rank: 0, st: "gone", ...this.proprio(side), seed: this.rng.next() }; c.men.push(s); this.men.push(s); }
      const q = new Supply(this, side, c); for (let i = 0; i < 4; i++) q.create(); q.hire(); q.hire(); return q;
    }) as [Supply, Supply];
    this.wild = new Wild(this.ter, seed);
    { // La Hitte raiados na lombada; do outro lado, peças lisas que cobrem o passo do estero
      const at = [[{ x: 238, z: 289 }, { x: 284, z: 289 }, { x: 330, z: 290 }], [{ x: 150, z: 24 }, { x: 318, z: 22 }, { x: 370, z: 22 }]], pool: Soldier[] = [];
      for (const side of [0, 1] as Side[]) {
        const t = this.bats[side * 3].co[0], c: Company = { ...t, id: -5 - side, name: "Guarnição", b: { ...t.b, id: -3, name: "Artilharia", short: "Artilharia", co: [] }, men: [], trench: null, threats: [], queue: [], works: [], status: "" };
        for (let i = 0; i < 30; i++) { const s: Soldier = { ...t.men[2], id: this.men.length, c, medic: true, porter: true, gunner: true, rank: 0, st: "gone", ...this.proprio(side), seed: (i * 0.381966 + 0.17) % 1 }; c.men.push(s); this.men.push(s); pool.push(s); }
      }
      this.art = new Artillery(this, pool, at, seed);
    }
    this.camp = ([0, 1] as Side[]).map((side) => {
      const t = this.bats[side * 3].co[0], c: Company = { ...t, id: -7 - side, name: "Cozinha", b: { ...t.b, id: -4, name: "Cozinha", short: "Rancho", co: [] }, men: [], trench: null, threats: [], queue: [], works: [], status: "" };
      for (let i = 0; i < COOKS + BEARERS; i++) { const s: Soldier = { ...t.men[2], id: this.men.length, c, medic: true, porter: true, cook: i < COOKS, rank: 0, st: "gone", ...this.proprio(side), seed: (i * 0.381966 + 0.31) % 1 }; c.men.push(s); this.men.push(s); } return new Camp(this, side, c);
    }) as [Camp, Camp];
    for (const M of this.med) { // padioleiros a mais e enfermeiros dos postos, chamados quando se pede: ficam no fim da lista, para não mudar o número de ninguém
      const t = this.bats[M.side * 3].co[0].men[2]; for (let i = 0; i < (MAX_DUPLAS - TEAMS) * 2 + ENFERMEIROS * POSTOS; i++) { const s: Soldier = { ...t, id: this.men.length, c: M.c, medic: true, rank: 0, hp: 1, st: "gone", ...this.proprio(M.side), seed: (i * 0.381966 + 0.53) % 1 }; M.c.men.push(s); this.men.push(s); M.vagas.push(s); }
    }
    this.prison = [new Prison(this, 0), new Prison(this, 1)]; this.homes = new Homes(this, seed);
    this.cav = new Cavalry(this); this.band = new Band(this);
    for (const s of this.men) this.lados[s.side].push(s); this.mente = new Mente(this); this.medo = new Medo(this); this.barris = new Barris(this); this.limpeza = new Limpeza(this); this.balde = new Balde(this); this.parede = new Parede(this);
    for (const s of [0, 1] as Side[]) if (s !== player) this.commanders.push(new Commander(this, s));
    molda(this.men); molda(this.cos); molda(this.cav.horses);
  }

  /** Nome, coragem, perícia, sono e fome de quem serve na retaguarda: cada um os seus. */
  private proprio(side: Side) { const n = this.men.length, f = feitio(n * 7 + side, side); return { name: n * 7 + side, brave: f.brave, skill: f.skill, sleep: 0.68 + 0.27 * ((n * 0.618034) % 1), food: 0.55 + 0.35 * ((n * 0.381966) % 1) }; }
  private addBattalion(side: Side, name: string, short: string, x: number, z: number, face: number, eng = false, cav = false, band = false) {
    const b: Battalion = { id: this.bats.length, side, name, short, co: [], task: "", tx: x, tz: z, taskT: 0, reserveT: 0, n0: 0, eng, cav, band };
    this.bats.push(b);
    const per = band ? 14 : eng ? (side ? 16 : 12) : side === 0 ? 24 : 40, count = band ? 1 : eng || cav ? 2 : 4, r = this.rng, lx = Math.cos(face), lz = -Math.sin(face);
    for (let k = 0; k < count; k++) {
      const o = (k - (count - 1) / 2) * (cav ? 34 : 22), gx = x + lx * o, gz = z + lz * o;
      const c: Company = {
        id: this.cos.length, side, b, name: band ? "Banda" : cav ? `${k + 1}º Esq.` : `${k + 1}ª Cia.`, men: [], n0: per, order: { k: "hold", x: gx, z: gz, face, width: 0, tc: null, via: null }, role: "",
        form: "linha", cur: "linha", fire: "livre", volleyT: 0, gx, gz, h: face, flow: null, moving: false, lag: 0, stage: "", sec: [0, 0], boundT: 0, stageT: 0,
        trench: null, em: null, trecho: null, layoutN: -1, tickT: r.next(), cx: gx, cz: gz, active: per, routing: 0, sup: 0, loaded: 1, cd: 1e9, tx: 0, tz: 0, threats: [], flank: 0, ratio: 1, eSup: 0, officer: true, cap: null, leadT: 0, mor: ARMS[side].mor, fat: 0, shaky: false, warnT: -99, past: [], alarm: -99, rallyT: -99, rallyN: 0, watch: "turnos", sleep: 0.8, food: 0.8, asleep: 0, eating: 0, nap: false, queue: [], works: [], status: "Em posição", orderT: 0, chargeT: -99, noTrench: 0, route: null, used: [], trail: [], tail: 0, dug: false, resume: null, flowReq: null, direct: false, dirT: 0, trav: 0, eng, cav, band, music: 0, up: cav, from: { x: gx, z: gz }, gunT: null, vx: 0, vz: 0, hot: false,
      };
      for (let i = 0; i < per; i++) {
        const s: Soldier = {
          id: this.men.length, side, c, sec: (i % 2) as 0 | 1, rank: i === 0 ? 1 : i === 1 && k === 1 && !eng ? 2 : 0, x: gx + i * 0.1, z: gz, px: gx, pz: gz, face, pface: face, v: 0,
          st: "ok", act: "idle", pose: 0, hp: 1, load: 1, sup: 0, mor: ARMS[side].mor, fat: 0, skill: r.range(0.75, 1.25), brave: clamp(r.range(0.2, 0.95) + (side ? 0.12 : 0), 0, 1),
          ox: 0, oz: 0, home: 0, station: -1, at: 0, back: 0, gx, gz, pace: 1.6, cvx: NaN, cvz: 0, coverT: 0, thinkT: r.next() * 0.5, aimT: 0, meleeT: 0, workT: 0, bleed: 0,
          target: null, foe: null, help: null, helper: null, attackers: 0, poseT: -99, spotT: -99, fireT: -99, hitT: -99, kills: 0, run: 0, seed: r.next(), medic: false, carrier: null, lift: 0, stab: false, recT: 0, away: false, cover: 0, follow: false, crawl: false, anda: 0, par: null, lado: 0, ergue: 0, low: false, fin: null, hits: 0, scar: 0, hurt: 0, tours: 0, grav: 0, causa: 0, onde: 0, trat: 0, posto: null, name: this.men.length * 7 + side, up: false, horse: null, gun: null, gib: 0, burn: 0, char: 0, ammo: AMMO, box: null, rest: 0, mood: 0, hx: 0, hz: 0, porter: false, runner: false, gunner: false, sleep: 0.68 + 0.27 * ((this.men.length * 0.618034) % 1), food: 0.55 + 0.35 * ((this.men.length * 0.381966) % 1), off: null, cook: false, kit: 0, peek: 0, peekT: -9, hide: 1, dry: 0, wx: 0, wz: 0, wT: -1, dx: 0, dz: 0,
        };
        c.men.push(s); this.men.push(s);
      }
      c.cap = c.men[0]; this.layout(c);
      for (const s of c.men) { const [sx, sz] = this.slot(s); s.x = s.px = s.gx = sx; s.z = s.pz = s.gz = sz; }
      b.co.push(c); this.cos.push(c); b.n0 += per;
    }
  }

  msg(side: Side | -1, text: string, x = 0, z = 0) { this.events.push({ k: "msg", side, text, x, z, t: this.t }); }
  near(x: number, z: number, r: number, fn: (s: Soldier, d: number) => void) {
    const a = Math.max(0, ((x - r) / HC) | 0), b = Math.min(HW - 1, ((x + r) / HC) | 0), c = Math.max(0, ((z - r) / HC) | 0), d = Math.min(HD - 1, ((z + r) / HC) | 0), R = r * r * (1 + 1e-9);
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const s of this.grid[j * HW + i]) { const dx = s.x - x, dz = s.z - z; if (dx * dx + dz * dz > R) continue; const q = hypot(dx, dz); if (q <= r) fn(s, q); }
  }
  /** Exposição de um ponto às ameaças conhecidas da companhia (0 = defilada total). */
  exposure(c: Company, x: number, z: number, height: number) {
    let e = 0; const y = this.ter.at(x, z);
    for (const t of c.threats) e = Math.max(e, this.ter.vis(t.x, t.z, this.ter.at(t.x, t.z) + 1.4, x, z, y, height, false, e));
    return e;
  }

  exposed(eyes: { x: number; z: number }[], x: number, z: number, height: number) { let e = 0; const y = this.ter.at(x, z); for (const t of eyes) e = Math.max(e, this.ter.vis(t.x, t.z, this.ter.at(t.x, t.z) + 1.4, x, z, y, height, false, e)); return e; }

  // ---------- ordens ----------
  order(c: Company, k: OrderKind, x: number, z: number, o: { face?: number | null; width?: number; tc?: Company | null; via?: { x: number; z: number } | null; form?: Form; role?: Company["role"]; seg?: Seg; kind?: Kind; dois?: boolean; on?: Trench } = {}) {
    if (this.later !== null && !o.seg && this.busy(c)) { if (c.queue.length < 8) c.queue.push({ k, x: clamp(x, 6, W - 6), z: clamp(z, 6, D - 6), task: this.later, o: { face: o.face, width: o.width, tc: o.tc, via: o.via, form: o.form, role: o.role } }); return; }
    c.gunT = null; if (c.band && (k === "attack" || k === "charge" || k === "entrench")) { const L = hypot(x - c.cx, z - c.cz) || 1, q = k === "entrench" ? 1 : Math.max(0, L - 55) / L; x = c.cx + (x - c.cx) * q; z = c.cz + (z - c.cz) * q; k = "move"; } // sem armas: acompanha de longe
    if (c.cav && c.up && k === "entrench") this.cav.ride(c, false); // a cavalo não se cava
    const left = c.trench, em = c.em;
    x = clamp(x, 6, W - 6); z = clamp(z, 6, D - 6);
    if (c.cav && c.up && (k === "move" || k === "retreat")) for (const t of this.ter.trenches) if (t.kind < 3 && this.ter.onTrench(t, x, z, 13)) { const fx = Math.sin(t.face), fz = Math.cos(t.face), m = t.a, q = (x - m.x) * fx + (z - m.z) * fz, w = (q > 1.5 ? 14 : -14) - q; x = clamp(x + fx * w, 6, W - 6); z = clamp(z + fz * w, 6, D - 6); } // forma ao lado da vala, não em cima dela
    if (k !== "hold" && c.id >= 0) this.camp[c.side].recall(c); else if (c.id >= 0) for (const s of c.men) if (s.off?.k === "espia" || s.off?.k === "licao" || s.off?.k === "rancho" || s.off?.k === "canto" || s.off?.k === "balde") this.camp[c.side].back(s); // ordem de firmar também chama o curioso
    const ord: Order = { k, x, z, face: o.face ?? null, width: o.width ?? 0, tc: o.tc ?? null, via: o.via ?? null };
    c.order = ord; c.role = o.role ?? ""; if (o.form) c.form = o.form;
    c.stage = k === "attack" ? "approach" : ""; c.stageT = 0; c.sec = [0, 0]; c.boundT = 3; c.orderT = this.t; c.trench = null; c.em = c.trecho = null; c.route = null; c.used = []; c.trail = []; c.tail = 0; c.resume = null;
    for (const s of c.men) { s.station = -1; s.cvx = NaN; s.coverT = 0; s.rest = 0; s.box = null; if (s.help && k !== "hold" && k !== "entrench" && !(s.act === "ampara" && hypot(s.x - c.cx, s.z - c.cz) > 25)) this.dropHelp(s); }
    if (k === "charge") {
      c.moving = false; c.direct = false; c.chargeT = this.t; c.from = { x: c.cx, z: c.cz }; this.events.push({ k: "horn", side: c.side, x: c.cx, z: c.cz });
      for (const s of c.men) if (s.st === "ok") { s.mor = Math.min(100, s.mor + 14); s.sup *= 0.4; }
      return;
    }
    c.gx = c.cx; c.gz = c.cz; c.direct = false; // parte de onde a tropa está
    const face = o.face ?? (hypot(x - c.gx, z - c.gz) > 8 ? Math.atan2(x - c.gx, z - c.gz) : c.h);
    ord.face = k === "retreat" ? c.h : face;
    if (k === "entrench" || (k === "hold" && !c.up && !c.band)) {
      const kind = o.kind ?? 0, stay = k === "hold" && left && !left.raze && left.kind < 2 && this.ter.done(left) >= 0.6 && (this.ter.onTrench(left, x, z, 2.5) || hypot(x - c.cx, z - c.cz) < 4) ? left : null, old = o.on ?? stay ?? this.ter.trenches.find((t) => {
        if (k === "entrench" ? t.kind !== kind || !!t.dois !== !!o.dois : t.kind > 1) return false;
        const m = t.st[t.st.length >> 1];
        return hypot(m.x - x, m.z - z) < (o.seg ? 4 : 9) && Math.abs(angDiff(t.face, face)) < 1 && !this.cos.some((q) => q !== c && q.trench === t && q.active > 0);
      });
      if (old) { c.trench = old; if (k === "hold" && em?.t === old) c.em = em; } // firmar não desfaz o lugar que lhe deram na vala
      else if (k === "entrench") {
        const n = clamp(c.active, 8, 28);
        if (o.seg) c.trench = this.ter.addSeg(c.side, o.seg.a, o.seg.b, face, o.seg.n, kind, o.dois); else
        c.trench = this.ter.addTrench(c.side, x, z, face, n, clamp(o.width ? o.width / n : 1.25, 0.9, 1.9));
      }
    }
    if (left && left !== c.trench && this.ter.done(left) < 0.02 && !this.cos.some((q) => q.trench === left)) this.removeTrench(left); // ordem desfeita antes da primeira pá
    const via = ord.via;
    this.march(c, via ? via.x : x, via ? via.z : z, !!via);
    c.layoutN = -1;
  }
  private later: string | null = null;
  private busy(c: Company) { return c.queue.length > 0 || c.moving || (c.order.k !== "hold" && c.order.k !== "move"); }
  /** Dá ordens que só começam quando a companhia cumprir as que já tem. */
  after(task: string, fn: () => void) { this.later = task; fn(); this.later = null; }
  /** Onde a companhia estará quando chegar a vez de uma nova ordem. */
  private spot(c: Company) { if (this.later === null || !this.busy(c)) return { x: c.cx, z: c.cz }; const q = c.queue[c.queue.length - 1] ?? c.order; return { x: q.x, z: q.z }; }
  /** Passa à próxima ordem da fila, quando a atual acabou e não há inimigo em cima. */
  private advance(c: Company): boolean {
    const q: Step | undefined = c.queue[0], o = c.order; if (!q || c.works.length || c.moving || (o.k !== "hold" && o.k !== "move") || c.trench?.want || c.sup > 0.35 || (q.k === "move" && c.cd < 60)) return false;
    if (c.role === "reserva" && c.b.co.some((b) => b !== c && b.active > 0 && (b.order.k === "attack" || b.order.k === "charge"))) return false; // a reserva espera o ataque acabar
    c.queue.shift(); if (c.b.task !== q.task) { c.b.task = q.task; c.b.taskT = this.t; c.b.reserveT = 0; }
    this.order(c, q.k, q.x, q.z, { ...q.o, tc: q.o.tc?.active ? q.o.tc : null }); return true;
  }
  private march(c: Company, x: number, z: number, stealth = false) {
    if (c.direct) { c.direct = false; c.gx = c.cx; c.gz = c.cz; }
    const R = (c.route = this.corridor(c, x, z)); c.trav = 0; for (const s of c.men) { s.hx = s.x - c.gx; s.hz = s.z - c.gz; }
    if (R && this.inside(c, R.t)) { // já está na vala: quem está mais perto da saída puxa a fila, sem recuar ninguém
      const L = hypot(R.b.x - R.a.x, R.b.z - R.a.z) || 1, ux = (R.b.x - R.a.x) / L, uz = (R.b.z - R.a.z) / L, q = c.men.filter((s) => s.st === "ok" && !s.away).map((s) => (s.x - R.a.x) * ux + (s.z - R.a.z) * uz), hi = Math.min(L, Math.max(...q)), lo = Math.min(...q);
      c.trail = []; for (let k = lo; k <= hi; k += 0.5) c.trail.push({ x: R.a.x + ux * k, z: R.a.z + uz * k }); c.gx = R.a.x + ux * hi; c.gz = R.a.z + uz * hi; R.in = true; c.h = Math.atan2(ux, uz); c.flow = null; c.flowReq = null; c.moving = true; c.cur = "fila"; this.layout(c); return;
    }
    if (!R && !c.order.via && c.order.k !== "charge" && this.straight(c, x, z, stealth && c.threats.length ? 40 : 75)) { this.goDirect(c, x, z); return; }
    if (!R && !stealth && c.threats.length && c.cd < 230 && this.medo.barra(c.cx, c.cz, x, z)) stealth = true; // já que tem de dar a volta no fogo, dá pelo lado que o inimigo não vê
    if (this.wild.alight) this.ter.queima();
    c.flow = null; c.flowReq = R ? { x: R.a.x, z: R.a.z, stealth } : { x, z, stealth };
    c.moving = hypot(x - c.gx, z - c.gz) > 2.5;
    if (!c.moving && c.order.face !== null) c.h = c.order.face;
  }
  private inside(c: Company, t: Trench) { let n = 0, k = 0; for (const s of c.men) if (s.st === "ok" && !s.away) { k++; if (this.ter.onTrench(t, s.x, s.z)) n++; } return k > 0 && n > k * 0.6; }
  /** Perto e sem brejo nem mata fechada no meio: não é preciso formar coluna. */
  private straight(c: Company, x: number, z: number, max: number) {
    const L = hypot(x - c.cx, z - c.cz); if (L > max || (L > 12 && this.medo.barra(c.cx, c.cz, x, z))) return false;
    if (c.up && c.order.k !== "attack" && L > 8) { const m = this.shy(c); for (let q = 4; q < L; q += 3) if (m[(((c.cz + ((z - c.cz) * q) / L) / NC) | 0) * NW + (((c.cx + ((x - c.cx) * q) / L) / NC) | 0)] > 1) return false; } // contorna valas e tropa a pé
    for (let q = 4; q < L; q += 4) if (this.ter.speedAt(c.cx + ((x - c.cx) * q) / L, c.cz + ((z - c.cz) * q) / L) < 0.5) return false;
    return c.order.k === "attack" || this.ter.crosses(c.cx, c.cz, x, z, c.side) < 18; // não desfila diante dos canos da própria linha
  }
  /** O que o cavalo evita: valas, estacas, barricadas e a infantaria amiga parada. Um valor por casa do mapa de caminhos. */
  private shy(c: Company): Float32Array {
    const m = new Float32Array(NW * ND), add = (x: number, z: number, r: number, v: number) => { for (let j = Math.max(0, ((z - r) / NC) | 0); j <= Math.min(ND - 1, ((z + r) / NC) | 0); j++) for (let i = Math.max(0, ((x - r) / NC) | 0); i <= Math.min(NW - 1, ((x + r) / NC) | 0); i++) { const k = j * NW + i; if (hypot(i * NC + 2 - x, j * NC + 2 - z) < r) m[k] = Math.max(m[k], v); } };
    for (const t of this.ter.trenches) if (t.kind < 3) { const L = hypot(t.b.x - t.a.x, t.b.z - t.a.z); for (let q = 0; q <= L; q += 2) { const x = t.a.x + ((t.b.x - t.a.x) * q) / L, z = t.a.z + ((t.b.z - t.a.z) * q) / L; add(x, z, 11, 3); add(x, z, 5, 16); } }
    for (const s of this.men) if (s.side === c.side && s.st === "ok" && !s.up && !s.c.moving && s.c !== c) add(s.x, s.z, 5.5, 5); return m;
  }
  /** Cada homem sai de onde está, em linha reta, para a vaga que terá no destino. */
  private goDirect(c: Company, x: number, z: number) {
    const L = hypot(x - c.cx, z - c.cz); c.route = null; c.flow = null; c.flowReq = null; c.tail = 0; c.trail = []; c.gx = x; c.gz = z; c.h = c.order.face ?? c.h; c.moving = c.direct = L > 2.5 || !!c.trench; c.dirT = this.t + L * 0.9 + 20;
    c.cur = c.stage === "fight" ? "atiradores" : c.form; this.layout(c); for (const s of c.men) s.thinkT = Math.min(s.thinkT, s.seed * 0.45);
  }
  private arrive(c: Company) { c.direct = false; c.moving = false; c.h = c.order.face ?? c.h; c.layoutN = -1; c.tickT = Math.min(c.tickT, 0.1); for (const s of c.men) s.coverT = 0; }
  private threatPoints(side: Side, n: number) {
    return this.cos.filter((q) => q.side !== side && q.active > 5 && this.seen(q, side)).sort((a, b) => b.active - a.active).slice(0, n).map((q) => ({ x: q.cx, z: q.cz }));
  }
  seen(q: Company, side: Side, within = 12) { return side !== q.side && q.men.some((s) => s.st === "ok" && this.t - s.spotT < within); }

  /** Ordem de batalhão: o major reparte o esforço em fixação, flanco e reserva. */
  /** Há trincheira no caminho? Andar por dentro dela vale mais que andar a descoberto, sobretudo com inimigo à vista. */
  private corridor(c: Company, x: number, z: number): Route | null {
    const L = hypot(x - c.gx, z - c.gz); if (L < 14 || c.up || c.band) return null;
    const hot = c.threats.length || c.sup > 0.05;
    const P = this.ter.route(c.gx, c.gz, x, z, hot ? 0.2 : 0.3, (t) => {
      if (c.used.includes(t.id)) return 1e6; let foes = 0; for (const e of this.known[c.side]) if (this.ter.onTrench(t, e.x, e.z)) foes++;
      if (this.ter.onTrench(t, c.gx, c.gz, 3)) { const l = hypot(t.b.x - t.a.x, t.b.z - t.a.z); if (Math.abs((t.b.x - t.a.x) * (x - c.gx) + (t.b.z - t.a.z) * (z - c.gz)) / (l * L) < 0.5) return 1e6; } // destino de lado: sai por cima do parapeito, não pela ponta
      return foes * (c.order.k === "attack" ? 0.4 : 4);
    });
    let pr: { x: number; z: number; t: Trench | null } = { x: c.gx, z: c.gz, t: null };
    for (const p of P) { if (p.t && p.t === pr.t && hypot(p.x - pr.x, p.z - pr.z) >= 7) { const k = -faixa(p.t), fx = Math.sin(p.t.face) * k, fz = Math.cos(p.t.face) * k; return { t: p.t, a: { x: pr.x + fx, z: pr.z + fz }, b: { x: p.x + fx, z: p.z + fz }, in: false }; } pr = p; } // por trás de quem já a guarnece
    return null;
  }
  /** Vai a um ponto preferindo as valas; o caminho é revisto a cada segundo. */
  via(s: Soldier, x: number, z: number) {
    if (hypot(x - s.x, z - s.z) < 9) { s.gx = x; s.gz = z; s.wT = -1; return; }
    if (this.t > s.wT || hypot(s.dx - x, s.dz - z) > 3 || hypot(s.wx - s.x, s.wz - s.z) < 1) { const P = this.ter.route(s.x, s.z, x, z, 0.3), p = P.map((q) => (q.t && q.t.kind < 2 ? { x: q.x - Math.sin(q.t.face) * faixa(q.t), z: q.z - Math.cos(q.t.face) * faixa(q.t) } : q)).find((q) => hypot(q.x - s.x, q.z - s.z) > 1.2) ?? { x, z }; s.wx = p.x; s.wz = p.z; s.wT = this.t + 1 + s.seed * 0.5; s.dx = x; s.dz = z; }
    s.gx = s.wx; s.gz = s.wz;
  }
  private takeTrench(c: Company, t: Trench) {
    if (c.up || c.band) return;
    if (this.cos.some((q) => q !== c && q.side === c.side && q.trench === t && q.active > 0)) return;
    c.trench = t; c.layoutN = -1; for (const s of c.men) { s.station = -1; s.cvx = NaN; }
  }
  /** Manda reforçar a trincheira com sacos de areia. Vazia, a companhia indicada (ou a livre mais próxima) vai até ela. */
  improve(t: Trench, side: Side, pick: Company | null = null): Company | null {
    if (t.up >= 1 || t.raze) return null; const m = t.st[t.st.length >> 1];
    let c = this.cos.find((q) => q.side === side && q.active > 0 && q.trench === t) ?? null;
    if (!c) {
      if (this.cos.some((q) => q.side !== side && q.active > 0 && q.trench === t && this.seen(q, side))) return null;
      c = pick?.active ? pick : this.cos.filter((q) => q.eng && q.side === side && q.active > 3 && !q.moving && !q.trench && hypot(q.cx - m.x, q.cz - m.z) < 140)[0] ?? this.cos.filter((q) => q.side === side && !q.band && q.active > 5 && !q.trench && q.order.k !== "charge" && q.stage !== "fight").sort((a, b) => hypot(a.cx - m.x, a.cz - m.z) - hypot(b.cx - m.x, b.cz - m.z))[0] ?? null;
      if (!c) return null; c.queue = []; this.order(c, "hold", m.x, m.z, { face: t.face }); this.takeTrench(c, t);
    }
    t.want = true; return c;
  }
  /** Tropa mais indicada para uma obra: a indicada, senão engenheiros livres, senão a companhia livre mais próxima. */
  private hand(t: Trench, side: Side, pick: Company[], dig: boolean): Company | null {
    const m = t.st[t.st.length >> 1], d = (c: Company) => hypot(c.cx - m.x, c.cz - m.z), by = (L: Company[]) => L.sort((a, b) => d(a) - d(b))[0] as Company | undefined, can = (c: Company) => c.side === side && !c.band && c.active > 0 && (c.eng || t.kind === 0 || (!dig && t.kind === 1));
    const own = pick.filter(can); if (own.length) return by(dig && own.some((c) => c.eng) ? own.filter((c) => c.eng) : own)!;
    const free = this.cos.filter((c) => can(c) && c.active > 3 && !c.moving && c.order.k !== "charge" && c.stage !== "fight" && (!c.trench || c.trench === t));
    return (dig ? by(free.filter((c) => c.eng && d(c) < 160)) : by(free.filter((c) => !c.eng))) ?? by(free) ?? null;
  }
  holder(t: Trench) { return this.cos.find((c) => c.trench === t && c.active > 0) ?? null; }
  /** Entrega uma obra a uma companhia: termina o que falta e, se for abrigo, guarnece. Quem estava lá cede o lugar; com `share`, fica, e as duas se arrumam. `u`: metro da vala em que ela deve ficar. */
  assign(t: Trench, side: Side, pick: Company[] = [], share = false, u: number | null = null): Company | null {
    const was = this.holder(t), dig = !this.parede.pronta(t); if ((was && was.side !== side) || (!dig && t.kind > 1)) return null; const c = this.hand(t, side, pick, dig); if (!c) return null;
    t.raze = false; if (c.trench === t && !c.moving && (was === c || share)) { if (dig) c.order.k = "entrench"; else if (u !== null) this.finca(c, t, u); return c; }
    if (share) { this.post(c, t, dig, u ?? (was && !dig ? this.vao(t, side) : null)); return c; }
    const out = this.cos.filter((q) => q !== c && q.trench === t && q.active > 0); for (const q of out) { q.trench = null; q.noTrench = this.t + 30; } this.post(c, t, dig, u);
    for (const q of out) this.order(q, "hold", q.cx - Math.sin(t.face) * 9, q.cz - Math.cos(t.face) * 9, { face: t.face }); return c;
  }
  /** Valas prontas emendadas nesta, de ponta a ponta: para quem olha, é uma trincheira só. */
  private emenda(t: Trench, side: Side): Trench[] {
    const R = [t], junto = (p: { x: number; z: number }, q: { x: number; z: number }) => hypot(p.x - q.x, p.z - q.z) < 3; if (t.dois) return R;
    for (let i = 0; i < R.length; i++) for (const q of this.ter.trenches) if (!R.includes(q) && q.kind === 0 && !q.dois && !q.raze && this.ter.done(q) >= 1 && Math.cos(q.face - t.face) > 0.9 && (this.holder(q)?.side ?? side) === side && (junto(q.a, R[i].b) || junto(q.b, R[i].a) || junto(q.a, R[i].a) || junto(q.b, R[i].b))) R.push(q); return R;
  }
  /** Onde vai cada companhia mandada para a vala `t`, em volta do metro `u`. Uma só vai aonde se clicou; várias tomam também os pedaços vizinhos antes de dobrar as fileiras. */
  private destinos(t: Trench, side: Side, L: Company[], u: number): { c: Company; t: Trench; u: number }[] {
    const px = t.a.x + t.ux * u, pz = t.a.z + t.uz * u, ao = (x: number, z: number) => x * t.ux + z * t.uz, G = L.filter((c) => c.side === side && !c.band && !(c.cav && c.up) && c.active > 0 && (c.eng || t.kind === 0 || this.ter.done(t) >= 1)).sort((a, b) => ao(a.cx, a.cz) - ao(b.cx, b.cz)), V = G.length > 1 && t.kind === 0 && this.ter.done(t) >= 1 ? this.emenda(t, side) : [t];
    const perto = (q: Trench) => { const k = this.ao(q, px, pz); return q === t ? -1 : hypot(q.a.x + q.ux * k - px, q.a.z + q.uz * k - pz); }, vaga = V.map((q) => ({ q, d: perto(q), n: Math.max(1, Math.floor(this.parede.util(q) / 20)) - this.cos.filter((c) => c.trench === q && c.active > 0 && !G.includes(c)).length })).sort((a, b) => a.d - b.d), R: Trench[] = []; let dobra = 0;
    while (R.length < G.length) { const v = vaga.find((o) => o.n > 0); if (v) { v.n--; R.push(v.q); } else R.push(vaga[dobra++ % vaga.length].q); }
    const meio = (q: Trench) => ao((q.a.x + q.b.x) / 2, (q.a.z + q.b.z) / 2); R.sort((a, b) => meio(a) - meio(b)); return G.map((c, i) => ({ c, t: R[i], u: clamp((R[i] === t ? u : R[i].L / 2) + (R[i].ux * t.ux + R[i].uz * t.uz > 0 ? 1 : -1) * (i - (G.length - 1) / 2) * 0.01, 0, R[i].L) }));
  }
  /** Várias companhias para a mesma vala, lado a lado em volta do metro `u`, na ordem em que já estão no campo. Ninguém sai. */
  guarnece(t: Trench, side: Side, L: Company[], u: number | null = null): Company[] {
    if (u === null) u = this.holder(t) ? this.vao(t, side) : t.L / 2; const R: Company[] = []; for (const d of this.destinos(t, side, L, u)) { const q = this.assign(d.t, side, [d.c], true, d.u); if (q) R.push(q); } return R;
  }
  /** Metro da vala diante do ponto (x, z). */
  ao(t: Trench, x: number, z: number) { return clamp((x - t.a.x) * t.ux + (z - t.a.z) * t.uz, 0, t.L); }
  private finca(c: Company, t: Trench, u: number) { c.em = { t, u: clamp(u, 0, t.L), p: this.peso(c, t), d: this.t }; for (const s of c.men) if (s.off && s.off.k !== "dormir") this.camp[c.side].back(s); /* ordem nova: larga a obra, a conversa e o rancho */ c.layoutN = -1; c.tickT = Math.min(c.tickT, 0.1); }
  /** Quem já estava custa o dobro para tirar do lugar. */
  private peso(c: Company, t: Trench) { return this.cos.some((q) => q !== c && q.trench === t && q.active > 0) ? 1 : 2; }
  /** O meio do maior trecho sem ninguém no parapeito. */
  private vao(t: Trench, side: Side) { const Q = [...this.trechos(t, side), ...this.parede.rombos(t)].sort((a, b) => a.x - a.w / 2 - b.x + b.w / 2); let u = 0, b = 0, m = t.L / 2; for (const q of [...Q, null]) { const fim = q ? q.x - q.w / 2 : t.L; if (fim - u > b) { b = fim - u; m = (u + fim) / 2; } if (q) u = Math.max(u, q.x + q.w / 2); } return m; }
  /** Como a vala se reparte entre as companhias que estão nela, chegam a ela, ou são indicadas em `mais` (com o metro que teriam). */
  trechos(t: Trench, side: Side, mais: { c: Company; u: number }[] = [], fixa = true): Trecho[] {
    const P: Parte[] = []; for (const c of this.cos) {
      const m = mais.find((q) => q.c === c); if (c.side !== side || !c.active || (!m && (c.trench !== t || (c.moving && this.parede.pronta(t) && hypot(c.cx - t.a.x - t.ux * this.ao(t, c.cx, c.cz), c.cz - t.a.z - t.uz * this.ao(t, c.cx, c.cz)) > 35)))) continue;
      const n = Math.max(1, m ? c.active : c.men.reduce((a, s) => a + (s.st === "ok" && !s.gun ? 1 : 0), 0)); const u = m ? m.u : c.em?.t === t ? c.em.u : this.meio(c, t); const p = m ? this.peso(c, t) : c.em?.t === t ? c.em.p : 2; if (fixa && !m && c.em?.t !== t) c.em = { t, u, p, d: -99 };
      P.push({ id: c.id, n: Math.min(Math.ceil(n / 3) * 3, Math.max(n, c.n0)), a: u, peso: p, f: !m && c.dug && !c.moving && c.trecho ? c.trecho.f : undefined });
    }
    return reparte(t.L, P, !!t.dois);
  }
  private meio(c: Company, t: Trench) { let v = 0, n = 0; for (const s of c.men) if (s.st === "ok" && !s.gun && !s.off) { v += s.station >= 0 && s.back < RESERVA && c.dug && !c.moving ? s.at : this.ao(t, s.x, s.z); n++; } return n ? v / n : t.L / 2; }
  /** Lugares que estas companhias teriam na vala, para mostrar antes da ordem: no parapeito (0), na segunda fileira (1) ou na reserva, atrás (2). */
  previa(t: Trench, side: Side, L: Company[], u: number): { x: number; z: number; f: 0 | 1 | 2 }[] {
    const D = this.destinos(t, side, L, u), R: { x: number; z: number; f: 0 | 1 | 2 }[] = [];
    for (const v of new Set(D.map((d) => d.t))) { const G = D.filter((d) => d.t === v), Q = this.trechos(v, side, G, false), at = (q: number, d: number, f: 0 | 1 | 2) => R.push({ x: v.a.x + v.ux * q - v.fx * d, z: v.a.z + v.uz * q - v.fz * d, f });
      for (const { c } of G) { const q = Q.find((o) => o.id === c.id); if (!q) continue; const V = this.parede.sabidos(v) ? this.parede.mostra(v, side, c.active, q) : vagas(q, c.active, v.L); for (const p of V) at(p.u, v.dois ? (p.f ? FILA : -FILA) : p.f ? SEGUNDA : 0, p.f); for (let i = V.length; i < c.active; i++) at(clamp(q.x + ((((i - V.length) % 12) + 0.5) / Math.min(12, c.active - V.length) - 0.5) * q.w, 0, v.L), 3.4 + (((i - V.length) / 12) | 0) * 1.4, 2); } } return R;
  }
  /** Esquece as obras traçadas que ainda não saíram do papel. */
  dropWorks(c: Company, keep?: Trench) { const L = c.works; c.works = []; for (const t of L) if (t !== keep && this.ter.trenches.includes(t) && this.ter.done(t) < 0.02 && !this.holder(t)) this.removeTrench(t); }
  /** Começa a próxima obra traçada. */
  private nextWork(c: Company): boolean {
    for (let t = c.works.shift(); t; t = c.works.shift()) { if (!this.ter.trenches.includes(t) || this.ter.done(t) >= 1 || t.raze || this.holder(t)) continue; const m = t.st[t.st.length >> 1]; c.b.task = "entrench"; this.order(c, "entrench", m.x, m.z, { face: t.face, on: t, kind: t.kind }); return true; }
    return false;
  }
  private post(c: Company, t: Trench, dig: boolean, u: number | null = null) { this.dropWorks(c, t); c.queue = []; const m = u === null || dig ? t.st[t.st.length >> 1] : { x: t.a.x + t.ux * clamp(u, 0, t.L), z: t.a.z + t.uz * clamp(u, 0, t.L) }; this.order(c, dig ? "entrench" : "hold", m.x, m.z, { face: t.face, on: t, kind: t.kind }); if (u !== null && c.trench === t) c.em = { t, u: clamp(u, 0, t.L), p: this.peso(c, t), d: this.t }; }
  /** O Fosso de Mallet já estava lá: não se desmancha. */
  fixed(t: Trench) { return t.st.every((q) => !q.cells.length); }
  /** Manda tapar a vala ou desfazer a obra. O que ainda não saiu do papel some na hora. */
  raze(t: Trench, side: Side, pick: Company[] = []): Company | "gone" | null {
    const was = this.holder(t); if (this.fixed(t) || (was && was.side !== side)) return null;
    if (this.ter.done(t) < 0.03) { this.removeTrench(t); return "gone"; }
    const c = was && !pick.length ? was : this.hand(t, side, pick, true); if (!c) return null; this.ter.stripBags(t); t.raze = true; t.feita = false; this.ter.navDirty = true;
    if (was !== c) { if (was) { was.trench = null; was.layoutN = -1; was.noTrench = this.t + 30; } this.post(c, t, true); } else c.order.k = "entrench"; return c;
  }
  removeTrench(t: Trench) {
    this.ter.remove(t); for (const c of this.cos) if (c.works.includes(t)) c.works = c.works.filter((q) => q !== t); for (const q of this.supply) for (const b of q.boxes) if (b.trench === t) b.trench = null; for (const L of this.barris.todos) for (const b of L) if (b.trench === t) b.trench = null;
    for (const c of this.cos) {
      if (c.trench === t) { c.trench = null; c.layoutN = -1; c.gx = c.cx; c.gz = c.cz; for (const s of c.men) { s.station = -1; s.cvx = NaN; } if (c.active) { c.order.k = "hold"; c.order.x = c.cx; c.order.z = c.cz; c.moving = c.direct = false; } }
      if (c.route?.t === t) { c.route = null; if (c.moving) this.march(c, c.order.x, c.order.z); }
    }
  }
  /** Manda uma companhia guarnecer uma trincheira escolhida. */
  occupy(c: Company, t: Trench) { const m = t.st[t.st.length >> 1]; this.order(c, "hold", m.x, m.z, { face: t.face }); this.takeTrench(c, t); }
  orderBat(b: Battalion, k: OrderKind, x: number, z: number, o: { face?: number; width?: number; tc?: Company | null; form?: Form; only?: Company[] } = {}) {
    const co = (o.only ?? b.co).filter((c) => c.active > 0); if (!co.length) return;
    const at = new Map(co.map((c) => [c, this.spot(c)])), mx = co.reduce((a, c) => a + at.get(c)!.x, 0) / co.length, mz = co.reduce((a, c) => a + at.get(c)!.z, 0) / co.length;
    const L = hypot(x - mx, z - mz), face = o.face ?? (k === "retreat" || L <= 10 ? co[0].h : Math.atan2(x - mx, z - mz));
    if (this.later === null) { b.task = k; b.tx = x; b.tz = z; b.taskT = this.t; b.reserveT = 0; } else if (co.every((c) => !this.busy(c))) { b.task = k; b.taskT = this.t; b.reserveT = 0; }
    const [fx, fz] = fwd(face), lx = fz, lz = -fx;
    const lat = (c: Company) => (at.get(c)!.x - mx) * lx + (at.get(c)!.z - mz) * lz;
    co.sort((a, c) => lat(a) - lat(c));
    if (k === "charge") { for (const c of co) this.order(c, "charge", x, z, { tc: o.tc ?? this.nearestFoe(c) }); return; }
    if (k === "attack" && co.length >= 3) {
      const T = this.ter;
      const score = (s: number) => { // flanco pelo lado mais desenfiado
        const px = x + lx * s * 78 - fx * 8, pz = z + lz * s * 78 - fz * 8;
        if (px < 12 || px > W - 12 || pz < 12 || pz > D - 12) return 99;
        let e = 0;
        for (let q = 0.3; q <= 1; q += 0.1) { const ax = mx + (px - mx) * q, az = mz + (pz - mz) * q; e += T.vis(x, z, T.at(x, z) + 1.5, ax, az, T.at(ax, az), 1.7) + 0.35 / T.speedAt(ax, az); }
        return e;
      };
      const sd = score(-1) < score(1) ? -1 : 1, flank = sd < 0 ? co[0] : co[co.length - 1], rest = co.filter((c) => c !== flank);
      const reserve = co.length > 3 ? rest[sd < 0 ? rest.length - 1 : 0] : null;
      const fix = rest.filter((c) => c !== reserve);
      fix.forEach((c, i) => { const q = (i - (fix.length - 1) / 2) * 36; this.order(c, "attack", x + lx * q, z + lz * q, { tc: o.tc, role: "fixar", form: "atiradores" }); });
      this.order(flank, "attack", x, z, { tc: o.tc, role: "flanco", form: "atiradores", via: { x: clamp(x + lx * sd * 78 - fx * 8, 10, W - 10), z: clamp(z + lz * sd * 78 - fz * 8, 10, D - 10) } });
      if (reserve) { const back = Math.min(L * 0.6, ARMS[b.side].pref + 45); this.order(reserve, "move", x - fx * back, z - fz * back, { face, role: "reserva", form: "linha" }); }
      return;
    }
    if (k === "entrench") { const p = planTrench(this, b.side, co, { x, z }, null, false, { face, len: o.width }); if (p) { this.dig(p); return; } }
    const gap = o.width ? clamp(o.width / co.length, 14, 60) : o.form === "atiradores" ? 38 : o.form === "coluna" ? 12 : k === "entrench" ? 34 : 23;
    co.forEach((c, i) => { const q = (i - (co.length - 1) / 2) * gap; this.order(c, k, x + lx * q, z + lz * q, { face, width: o.width ? gap - 2 : 0, form: o.form, tc: o.tc }); });
  }
  /** Cumpre um traçado: cada companhia cava o seu trecho, emendado no vizinho. */
  /** Cava o que foi traçado. Quem já está cavando deixa a obra nova para depois, na ordem em que foram traçadas. */
  dig(p: TrenchPlan) { for (const s of p.segs) { const c = s.c; if (c.works.length || (c.order.k === "entrench" && c.trench && !c.trench.raze && this.ter.done(c.trench) < 1)) { c.works.push(this.ter.addSeg(c.side, s.a, s.b, p.face, s.n, p.kind, p.dois)); continue; } c.queue = []; s.c.b.task = "entrench"; this.order(s.c, "entrench", (s.a.x + s.b.x) / 2, (s.a.z + s.b.z) / 2, { face: p.face, seg: s, kind: p.kind, dois: p.dois }); } }
  rocket() { this.events.push({ k: "rocket", x: 285, z: 30 }); this.msg(-1, "Um foguete sobe do estero: os paraguaios atacam!", 285, 40); }
  /** De onde se mede a proteção: ameaças conhecidas e, enquanto ninguém está perto, um atirador imaginário a 90 m de frente. */
  eyes(c: Company) {
    if (c.threats.length && c.cd < 110) return c.threats;
    const a = c.threats.length ? Math.atan2(c.tx - c.cx, c.tz - c.cz) : c.h, v = { x: clamp(c.cx + Math.sin(a) * 90, 2, W - 2), z: clamp(c.cz + Math.cos(a) * 90, 2, D - 2) };
    return [...c.threats, v];
  }
  shelter(x: number, z: number, eyes: { x: number; z: number }[]) {
    let e = 0; const y = this.ter.at(x, z); for (const t of eyes) e = Math.max(e, this.ter.vis(t.x, t.z, this.ter.at(t.x, t.z) + 1.4, x, z, y, 1.15, true)); return clamp(1 - (e * 1.7) / 1.15, 0, 1);
  }
  setFire(c: Company, f: FireMode) { c.fire = f; }
  volley(c: Company) { c.volleyT = 2.2; }
  nearestFoe(c: Company): Company | null {
    let best: Company | null = null, bd = 1e9;
    for (const q of this.cos) if (q.side !== c.side && q.active > 0 && this.seen(q, c.side)) { const d = hypot(q.cx - c.cx, q.cz - c.cz); if (d < bd) { bd = d; best = q; } }
    return best;
  }

  // ---------- formação ----------
  /** Vagas de reserva atrás de uma vala: `n` lugares a 1,3 m um do outro, em fileiras a partir de `de` metros, sem cair no dormitório. */
  private atras(t: Trench, n: number, de: number, mates: Soldier[] = []): [number, number][] {
    const L = hypot(t.b.x - t.a.x, t.b.z - t.a.z), per = Math.max(1, Math.floor(L / 1.3)), e = Math.min(1.3, L / per), V: [number, number][] = [], at = (q: number, b: number) => this.homes.ocupado(t.a.x + ((t.b.x - t.a.x) * q) / L - Math.sin(t.face) * b, t.a.z + ((t.b.z - t.a.z) * q) / L - Math.cos(t.face) * b, 0.8);
    if (t.dois) de += 1.4; for (let k = 0; V.length < n && k < 40; k++) for (let i = 0; i < per && V.length < n; i++) { const q = (i + 0.5) * e + Math.max(0, (L - Math.min(per, n) * 1.3) / 2), b = de + k * 1.4; if (!at(q, b) && !mates.some((s) => s.back > RESERVA && Math.abs(s.at - q) < 0.9 && Math.abs(s.back - b) < 0.9)) V.push([q, b]); } return V;
  }
  private layout(c: Company) {
    const ok = c.men.filter((s) => s.st === "ok" && !s.gun && (!c.up || s.up)), m = ok.filter((s) => s.rank !== 1), off = ok.find((s) => s.rank === 1), n = m.length;
    c.layoutN = ok.length; for (const s of c.men) if (s.st !== "ok" || s.gun || (c.up && !s.up)) s.station = -1; // ninguém guarda lugar de uma vala antiga
    if (c.cur === "fila") { const key = new Map(ok.map((s) => [s, this.behind(c, s.x, s.z)])); ok.sort((a, b) => key.get(a)! - key.get(b)!); ok.forEach((s, i) => { s.ox = i * 1.15; s.oz = 0; s.sec = (i % 2) as 0 | 1; }); return; }
    if (c.trench) {
      const lx = c.trench.ux, lz = c.trench.uz, st = c.trench.st;
      ok.sort((a, b) => a.x * lx + a.z * lz - (b.x * lx + b.z * lz));
      const t = c.trench, L = hypot(t.b.x - t.a.x, t.b.z - t.a.z), ux = (t.b.x - t.a.x) / L, uz = (t.b.z - t.a.z) / L, was = c.dug, mates = this.men.filter((q) => q.c !== c && q.c.trench === t && q.side === c.side && q.st === "ok" && !q.gun && q.station >= 0); c.dug = this.parede.pronta(t) && t.kind < 2;
      if (!c.dug) ok.forEach((s, i) => { s.station = ok.length <= st.length ? Math.floor(((i + 0.5) * st.length) / ok.length) : i % st.length; s.back = 0; s.sec = i < ok.length / 2 ? 0 : 1; if (t.dois) s.tras = i % 2 > 0; });
      else if (this.parede.furos(t)) { // com rombos: ninguém é mandado para onde não há parapeito, e quem já tem lugar fica
        c.trecho = mates.length || c.em?.t === t ? this.trechos(t, c.side, c.moving ? [{ c, u: c.em?.t === t ? c.em.u : this.meio(c, t) }] : []).find((q) => q.id === c.id)! : null; if (t.dois) { c.fatia = this.pende(c, t); c.fatiaT = this.t; }
        const R = this.parede.assenta(c, t, ok, !was), V = this.atras(t, R.length, 3.4, mates); R.forEach((s, i) => { s.at = V[i][0]; s.back = V[i][1]; s.station = clamp(Math.floor((s.at / L) * st.length), 0, st.length - 1); }); ok.forEach((s, i) => { s.sec = i < ok.length / 2 ? 0 : 1; });
      } else if (t.dois) this.filas(c, t, ok, mates);
      else if (mates.length || c.em?.t === t) { // vala dividida, ou lugar marcado nela: cada companhia no seu trecho, em uma ou duas fileiras
        const antes = c.trecho, Q = this.trechos(t, c.side, c.moving ? [{ c, u: c.em?.t === t ? c.em.u : this.meio(c, t) }] : []).find((q) => q.id === c.id)!, put = (s: Soldier, q: number, back: number) => { s.at = q; s.back = back; s.station = clamp(Math.floor((q / L) * st.length), 0, st.length - 1); }, limpa = (V: ReturnType<typeof vagas>) => V.filter((v) => !this.known[c.side].some((e) => hypot(e.x - t.a.x - ux * v.u, e.z - t.a.z - uz * v.u) < 4)); c.trecho = Q;
        const senta = was && !c.moving && antes && antes.f === Q.f && antes.e === Q.e && Math.abs(antes.x - Q.x) < 0.6 && ok.filter((s) => s.station >= 0 && s.back < RESERVA).length > ok.length * 0.4;
        if (senta) { const T = vagas(Q, Q.cabem, L), l = limpa(T), W = l.length >= Math.min(ok.length, T.length) * 0.6 ? l : T, H = conserva(W, ok.map((s) => ({ u: s.station >= 0 && s.back < RESERVA ? s.at : -1, f: s.back > 0.5 ? 1 : 0 })), Q.e), fora = ok.filter((_, i) => !H[i]), R = this.atras(t, fora.length, 3.4, mates); ok.forEach((s, i) => { const v = H[i]; if (v) put(s, v.u, v.f ? SEGUNDA : 0); s.sec = i < ok.length / 2 ? 0 : 1; }); fora.forEach((s, i) => put(s, ...R[i])); }
        else {
        const V = vagas(Q, ok.length, L), livre = limpa(V), U = livre.length >= V.length * 0.6 ? livre : V, fora = ok.length - U.length, resto = new Set<Soldier>(); for (let k = 0; k < fora; k++) resto.add(ok[Math.floor(((k + 0.5) * ok.length) / fora)]); // onde há inimigo perto fica para a baioneta
        ok.filter((s) => !resto.has(s)).forEach((s, i) => put(s, U[i].u, U[i].f ? SEGUNDA : 0)); const R = this.atras(t, resto.size, 3.4, mates); [...resto].forEach((s, i) => put(s, ...R[i])); ok.forEach((s, i) => { s.sec = i < ok.length / 2 ? 0 : 1; }); }
      } else { c.trecho = null; // vala pronta: um lugar para cada homem, a pelo menos 85 cm do vizinho; quem não cabe espera em reserva, atrás
        const m = Math.max(1, Math.min(Math.floor(L / 0.85), Math.max(st.length, ok.length))), P = Array.from({ length: m }, (_, k) => { const q = ((k + 0.5) * L) / m; return { k, q, x: t.a.x + ux * q, z: t.a.z + uz * q, e: 0 }; });
        const open = P.filter((p) => !this.known[c.side].some((e) => hypot(e.x - p.x, e.z - p.z) < 4)); let use = open.length >= ok.length ? open : P; // onde há inimigo perto fica para a baioneta, se sobrar lugar
        if (use.length > ok.length && c.threats.length) { for (const p of use) p.e = this.exposure(c, p.x, p.z, 1.15) + Math.abs(p.q / L - 0.5) * 0.1; use = [...use].sort((a, b) => a.e - b.e).slice(0, ok.length).sort((a, b) => a.q - b.q); }
        const extra = ok.length - use.length, rest = new Set<Soldier>(); for (let k = 0; k < extra; k++) rest.add(ok[Math.floor(((k + 0.5) * ok.length) / extra)]);
        const front = ok.filter((s) => !rest.has(s)), put = (s: Soldier, q: number, back: number) => { s.at = q; s.back = back; s.station = clamp(Math.floor((q / L) * st.length), 0, st.length - 1); };
        front.forEach((s, i) => put(s, use[Math.min(use.length - 1, Math.floor(((i + 0.5) * use.length) / front.length))].q, 0));
        const V = this.atras(t, extra, 3.4); [...rest].forEach((s, i) => put(s, ...V[i])); ok.forEach((s, i) => { s.sec = i < ok.length / 2 ? 0 : 1; });
      }
    }
    const [fx, fz] = fwd(c.h), slots = this.places(c, c.cur, n);
    // cada um vai à vaga que deixa a soma das caminhadas menor: ninguém cruza o caminho de ninguém (a coluna se forma no rumo da marcha)
    const [hx, hz] = c.cur === "coluna" && c.moving && !c.direct ? fwd(Math.atan2(c.order.x - c.gx, c.order.z - c.gz)) : [fx, fz], pos = slots.map(([a, b]) => [c.gx + hz * a + hx * b, c.gz - hx * a + hz * b]);
    if (c.up) { const la = (s: Soldier) => (s.x - c.gx) * fz - (s.z - c.gz) * fx, de = (s: Soldier) => (s.x - c.gx) * fx + (s.z - c.gz) * fz; if (c.cur === "coluna") m.sort((a, b) => de(b) - de(a)); else m.sort((a, b) => la(a) - la(b)); } // a cavalo, por ordem de fileira: o esquadrão carrega em bloco
    const A = c.up ? m.map((_, i) => i) : assign(n, (i, j) => hypot(m[i].x - pos[j][0], m[i].z - pos[j][1]));
    m.forEach((s, i) => { const j = A[i]; s.ox = s.home = slots[j][0]; s.oz = slots[j][1]; s.sec = j < n / 2 ? 0 : 1; });
    if (off) { off.ox = off.home = c.cur === "coluna" ? 2.2 : 0; off.oz = c.cur === "coluna" ? 1 : -4; }
  }
  /** Vala de dois lados: duas fileiras de costas uma para a outra. A companhia pende para o lado de onde vem o inimigo, mas nunca deixa o outro sem ninguém. */
  private filas(c: Company, t: Trench, ok: Soldier[], mates: Soldier[]) {
    const { L } = t, n = t.st.length, Q = mates.length || c.em?.t === t ? (c.trecho = this.trechos(t, c.side, c.moving ? [{ c, u: c.em?.t === t ? c.em.u : this.meio(c, t) }] : []).find((q) => q.id === c.id)!) : null, m = Math.max(1, Math.floor(Q ? Q.w / 0.64 + 0.01 : L / 0.85 + 0.01)), vaos = [false, true].map(() => Array.from({ length: m }, (_, k) => (Q ? clamp(Q.x + ((k + 0.5) / m - 0.5) * Q.w, 0.3, L - 0.3) : ((k + 0.5) * L) / m))),
      livre = vaos.map((V) => V.filter((q) => !this.known[c.side].some((e) => hypot(e.x - t.a.x - t.ux * q, e.z - t.a.z - t.uz * q) < 4))), [F, T] = livre[0].length + livre[1].length >= ok.length ? livre : vaos; // onde há inimigo perto fica para a baioneta, se sobrar lugar
    const entre = <X,>(V: X[], k: number) => Array.from({ length: k }, (_, i) => V[Math.floor(((i + 0.5) * V.length) / k)]), sobra = Math.max(0, ok.length - F.length - T.length), fora = new Set(entre(ok, sobra)), gente = ok.filter((s) => !fora.has(s));
    c.fatia = this.pende(c, t); c.fatiaT = this.t; const quer = clamp(Math.round(gente.length * c.fatia), Math.max(0, gente.length - F.length), T.length), tras = new Set(gente.filter((s, i) => (s.station >= 0 && !s.back ? s.tras : i % 2 > 0)));
    if (tras.size > quer) for (const s of entre([...tras], tras.size - quer)) tras.delete(s); else for (const s of entre(gente.filter((s) => !tras.has(s)), quer - tras.size)) tras.add(s); // muda de lado só quem precisa
    const put = (s: Soldier, q: number, back: number) => { s.at = q; s.back = back; s.station = clamp(Math.floor((q / L) * n), 0, n - 1); };
    for (const [V, atras] of [[F, false], [T, true]] as const) { const G = gente.filter((s) => tras.has(s) === atras); entre(V, G.length).forEach((q, i) => { G[i].tras = atras; put(G[i], q, 0); }); }
    const V = this.atras(t, fora.size, 3.4, mates); [...fora].forEach((s, i) => { s.tras = false; put(s, ...V[i]); }); ok.forEach((s, i) => { s.sec = i < ok.length / 2 ? 0 : 1; });
  }
  /** Parte da companhia que deve guardar as costas da vala, pelo que ela sabe do inimigo: metade, se não há ninguém. */
  private pende(c: Company, t: Trench) {
    const N = this.mente.on.noticia ? this.mente.noticia : null; let a = 0, b = 0; for (const e of N ? N.conhece(c) : this.known[c.side]) { const x = e.x - c.cx, z = e.z - c.cz, d = hypot(x, z), v = (e.x - t.a.x) * t.fx + (e.z - t.a.z) * t.fz; if (d > 220 || e.st !== "ok" || Math.abs(v) < 3) continue; if (v > 0) a += 1 / (20 + d); else b += 1 / (20 + d); }
    return a + b ? clamp(b / (a + b), 0.25, 0.75) : 0.5;
  }
  /** Para onde este homem olha no seu posto: numa vala de dois lados, quem guarda as costas olha para trás. */
  frente(s: Soldier) { const t = s.c.trench; return !t ? s.c.h : t.dois && s.tras && !s.back ? t.face + Math.PI : t.face; }
  /** Lugares da formação, em metros a partir do centro: para o lado e para a frente. */
  private places(c: Company, form: Form, n: number): [number, number][] {
    const slots: [number, number][] = [];
    if (form === "coluna") for (let i = 0; i < n; i++) { const w = c.up ? 2 : 4; slots.push([((i % w) - (w - 1) / 2) * (c.up ? 1.9 : 0.95), -(c.up ? 2.5 : 1.2) - Math.floor(i / w) * (c.up ? 3.3 : 1.3)]); } // coluna por quatro (a cavalo, por dois), atrás da guia
    else {
      const f = Math.ceil(n / 2), w = c.order.width, sk = form === "atiradores";
      const gap = (sk ? clamp(w ? w / f : 3, 2.2, 4.5) : clamp(w ? w / f : 1.35, 0.95, 3.4)) * (c.up ? 1.45 : c.band ? 1.25 : 1), dep = c.up ? 4 : c.band ? 1.8 : sk ? 3.2 : 1.25;
      for (let i = 0; i < n; i++) slots.push([((i >> 1) - (f - 1) / 2) * gap + (i % 2 ? gap * 0.5 : 0), i % 2 ? -dep : 0]);
    }
    return slots;
  }
  /** Chegando a um lugar ocupado, a companhia procura o espaço livre mais perto, ao lado ou atrás. Quem já estava não sai. */
  private room(c: Company) {
    const o = c.order; if (!c.moving || (o.k !== "move" && o.k !== "retreat") || c.route?.in || c.gunT || o.via || (!c.direct && hypot(o.x - c.gx, o.z - c.gz) > 32)) return;
    const T = this.ter, face = o.face ?? c.h, [fx, fz] = fwd(face), P = this.places(c, c.form, c.active), folk: { x: number; z: number }[] = [];
    for (const q of this.cos) { if (q === c || q.side !== c.side || !q.active || hypot(q.cx - o.x, q.cz - o.z) > 110 || (q.moving && !(q.direct && q.orderT < c.orderT))) continue; for (const s of q.men) if (s.st === "ok" && !s.gun) { const [x, z] = q.moving || s.off ? this.slot(s) : [s.x, s.z]; if (hypot(x - o.x, z - o.z) < 85) folk.push({ x, z }); } }
    if (!folk.length) return; const hits = (x: number, z: number, all: boolean) => { let n = 0; for (const [a, b] of P) { const px = x + fz * a + fx * b, pz = z - fx * a + fz * b; if (folk.some((s) => Math.abs(s.x - px) < 1.1 && Math.abs(s.z - pz) < 1.1)) n++; else if (all) { const i = T.idx(clamp(px, 1, W - 1), clamp(pz, 1, D - 1)); if (px < 3 || pz < 3 || px > W - 3 || pz > D - 3 || T.H[i] < -0.1 || T.cov[i] > 0.7) n += 0.5; } } return n; };
    const now = hits(o.x, o.z, false); if (now <= P.length * 0.08) return; let bx = NaN, bz = 0, best = now * 4;
    for (let d = 2; d <= 46; d += 2) for (const [a, b, k] of [[1, 0, 1], [-1, 0, 1], [0, -1, 1.1], [0.7, -0.7, 1.1], [-0.7, -0.7, 1.1]]) { if (d * k >= best) continue; const x = o.x + (fz * a + fx * b) * d, z = o.z + (-fx * a + fz * b) * d, v = d * k + hits(x, z, true) * 4; if (v < best) { best = v; bx = x; bz = z; } }
    if (Number.isNaN(bx)) return; o.x = clamp(bx, 6, W - 6); o.z = clamp(bz, 6, D - 6); o.face = face; this.march(c, o.x, o.z);
  }
  /** Vaga do homem na formação. `lead`: metros adiante dela, pelo caminho que a companhia faz (a "cenoura" de quem segue a guia). */
  slot(s: Soldier, lead = 0): [number, number] {
    const c = s.c, fora = c.trench ? this.parede.lugar(s) : null; if (fora) return fora;
    if (c.trench && s.station >= 0 && (!c.moving || c.direct)) { if (c.dug) { const t = c.trench, k = s.at / t.L, j = (s.seed - 0.5) * 0.16 - (t.dois && !s.back ? (s.tras ? -FILA : FILA) : 0); return [t.a.x + (t.b.x - t.a.x) * k - t.fx * (s.back + j), t.a.z + (t.b.z - t.a.z) * k - t.fz * (s.back + j)]; } const q = c.trench.st[s.station]; return [q.x + (s.seed - 0.5) * 0.4, q.z + (s.seed - 0.5) * 0.4]; }
    if (c.cur === "fila") { const [x, z] = this.along(c, s.ox - lead); return [clamp(x, 2, W - 2), clamp(z, 2, D - 2)]; }
    const [fx, fz] = fwd(c.h), o = s.oz + c.sec[s.sec] + lead;
    if (c.cur === "coluna" && c.moving && !c.direct) { // em coluna cada fileira pisa onde a guia pisou: a coluna faz as curvas do caminho, não gira inteira
      const b = -s.oz - lead, [px, pz] = this.along(c, b), [ax, az] = this.along(c, b - 1.5), [bx, bz] = this.along(c, b + 1.5), tl = hypot(ax - bx, az - bz) || 1, tx = (ax - bx) / tl, tz = (az - bz) / tl;
      const x = px + tz * s.ox, z = pz - tx * s.ox, k = smooth(0, 30, c.trav); return [clamp((c.gx + s.hx) * (1 - k) + x * k, 2, W - 2), clamp((c.gz + s.hz) * (1 - k) + z * k, 2, D - 2)];
    }
    if (c.moving && !c.direct && c.trav < 30) { const k = smooth(0, 30, c.trav); return [clamp(c.gx + s.hx * (1 - k) + (fz * s.ox + fx * o) * k, 2, W - 2), clamp(c.gz + s.hz * (1 - k) + (fz * o - fx * s.ox) * k, 2, D - 2)]; }
    return [clamp(c.gx + fz * s.ox + fx * o, 2, W - 2), clamp(c.gz - fx * s.ox + fz * o, 2, D - 2)];
  }

  /** Quanto à frente da vaga mira quem segue a guia: um pouco mais que o passo de meio segundo. */
  private lead(c: Company) { return hypot(c.vx, c.vz) * 0.6 + 0.5; }
  /** Quantos metros, pela trilha, alguém em (x, z) está atrás da guia; quem está longe da trilha conta mais atrás. Ordena a fila como ela anda, e não em linha reta. */
  private behind(c: Company, x: number, z: number) {
    const T = c.trail; let px = c.gx, pz = c.gz, arc = 0, best = hypot(x - px, z - pz) * 1.5;
    for (let i = T.length - 1; i >= 0; i--) { const q = T[i], dx = q.x - px, dz = q.z - pz, l = hypot(dx, dz); if (l < 1e-3) continue; const k = clamp(((x - px) * dx + (z - pz) * dz) / (l * l), 0, 1), d = hypot(px + dx * k - x, pz + dz * k - z); best = Math.min(best, arc + l * k + d * 1.5); arc += l; px = q.x; pz = q.z; if (arc > best) break; }
    return best;
  }
  /** Ponto da trilha da guia `back` metros atrás dela (negativo: à frente, no rumo em que vai). */
  private along(c: Company, back: number): [number, number] {
    const [fx, fz] = fwd(c.h); if (back <= 0) return [c.gx - fx * back, c.gz - fz * back];
    const T = c.trail; let x = c.gx, z = c.gz, r = back;
    for (let i = T.length - 1; i >= 0; i--) { const p = T[i], l = hypot(p.x - x, p.z - z); if (l >= r && l > 0) return [x + ((p.x - x) * r) / l, z + ((p.z - z) * r) / l]; r -= l; x = p.x; z = p.z; }
    let ux = -fx, uz = -fz; if (T.length > 1) { const a = T[0], b = T[Math.min(4, T.length - 1)], l = hypot(a.x - b.x, a.z - b.z); if (l > 0.3) { ux = (a.x - b.x) / l; uz = (a.z - b.z) / l; } } return [x + ux * r, z + uz * r];
  }

  // ---------- laço principal ----------
  step() {
    if (this.winner >= 0) return;
    const dt = DT; this.t += dt; if (this.dayOn) this.hour = (this.hour + dt / this.hourLen) % 24;
    for (const g of this.cheias) g.length = 0; this.cheias.length = 0; // só as casas usadas no passo anterior
    for (const s of this.men) {
      s.px = s.x; s.pz = s.z; s.pface = s.face; s.attackers = 0;
      if (s.st !== "dead" && s.st !== "gone") { const g = this.grid[clamp((s.z / HC) | 0, 0, HD - 1) * HW + clamp((s.x / HC) | 0, 0, HW - 1)]; if (!g.length) this.cheias.push(g); g.push(s); }
    }
    for (const s of this.men) { if (s.foe && s.foe.st !== "ok" && s.foe.st !== "rout") s.foe = null; if (s.foe) s.foe.attackers++; }
    this.slowT -= dt;
    if (this.slowT <= 0) {
      this.slowT = 0.5; this.ter.stepSmoke(0.5); this.limpeza.tick(); this.parede.tick(); this.fire(); this.observe(); this.known = [[], []];
      for (const s of this.men) if (!s.medic && (s.st === "ok" || s.st === "rout") && this.t - s.spotT < 6) this.known[1 - s.side].push(s);
      this.objectives(0.5);
    }
    if (this.ter.navDirty && !this.jobs.length) { // obra pronta muda os caminhos: refaz um mapa por passo, para não engasgar
      this.ter.navDirty = false; this.ter.buildNav(); for (const m of this.med) this.jobs.push(() => m.refresh()); for (const p of this.supply) for (const b of [p.depot, ...p.boxes, ...this.art.chests(p.side)]) this.jobs.push(() => p.refresh(b)); for (const p of this.camp) for (const k of p.kitchens) this.jobs.push(() => p.refresh(k)); for (const p of this.prison) this.jobs.push(() => p.refresh());
    }
    this.jobs.shift()?.();
    const q = this.cos.find((c) => c.flowReq);
    if (q?.flowReq) {
      const R = q.flowReq, { x, z, stealth } = R; if (stealth && !R.falta) { R.falta = this.threatPoints(q.side, 5); R.batido = new Float32Array(NW * ND); }
      const t = R.falta?.shift(); if (t) this.ter.bate(t, R.batido!); if (!R.falta?.length) { q.flowReq = null; q.hot = stealth || q.up; q.flow = this.ter.flow(x, z, R.batido, q.side, q.up ? this.shy(q) : undefined); }
    }
    for (const c of this.cos) { c.tickT -= dt; if (c.tickT <= 0) { c.tickT += 1; this.companyTick(c); } this.guide(c, dt); }
    for (const b of this.bats) this.batTick(b);
    for (const k of this.commanders) k.tick(dt);
    this.impacts();
    for (const l of [0, 1] as const) { const V = this.vivos[l]; V.length = 0; for (const s of this.lados[l]) if (s.st === "ok" || s.st === "rout" || s.st === "down") V.push(s); } // durante o laço, quem está fora não volta
    for (const s of this.men) if ((!s.medic || s.st === "down") && !(s.gun && s.st === "ok")) this.soldier(s, dt);
    for (const m of this.med) m.tick(dt);
    for (const q of this.supply) q.tick(dt); for (const q of this.camp) q.tick(dt); this.homes.tick(dt); for (const q of this.prison) q.tick(dt);
    this.art.tick(dt); this.cav.tick(dt); this.band.tick(dt); this.mente.tick(); this.barris.tick(dt); this.balde.tick(dt);
  }
  /** Fogo no mato: corre, queima quem alcança e mata quem não consegue sair. */
  private fire() {
    const F = this.wild; F.step(0.5, this.t, (x, z) => this.near(x, z, 0.7, (o) => { if (o.st !== "dead" && this.rng.next() < 0.45) this.maim(o, null, 0.2); }));
    for (const s of this.men) {
      if (s.lift > 0.05 || (s.st !== "ok" && s.st !== "rout" && s.st !== "down" && s.st !== "dead")) continue;
      const h = F.warmth(s.x, s.z); if (F.alight && s.st === "ok") { const m = F.receio(s.x, s.z) - this.medo.tol(s); if (m > 0) { s.mor -= 1.4 * m; s.sup = Math.min(1, s.sup + 0.04 * m); } } if (h <= 0.2) { if (s.burn > 0 && s.st !== "dead") s.burn = Math.max(0, s.burn - 0.012); continue; }
      if (s.st === "dead") { s.char = Math.min(1, s.char + h * 0.05); continue; }
      // nas chamas: ferido em 1,5 s, cai em 4 e morre em 5 ou 6; ao lado delas, o dobro do tempo
      const was = s.burn; s.burn = Math.min(1, s.burn + h / 11); s.sup = Math.min(1, s.sup + 0.1 * h); s.mor -= 2 * h; s.fat = Math.min(1, s.fat + 0.02);
      const up = s.st !== "down", past = (v: number) => was < v && s.burn >= v;
      if (past(0.25)) { this.events.push({ k: "burn", id: s.id, x: s.x, z: s.z, dead: false }); if (up) { s.hp = Math.max(0.05, s.hp - 0.35); s.mor -= 10; s.hitT = this.t; } }
      if (past(0.68) && up) { s.hp = 0; this.wound(s, null, false); if ((s.st as string) === "down") s.crawl = true; this.events.push({ k: "burn", id: s.id, x: s.x, z: s.z, dead: false }); }
      if (s.burn >= 1 && (s.st as string) !== "dead") { if (s.st !== "down") { s.hp = 0; this.wound(s, null, false); } s.st = "dead"; s.crawl = false; s.char = 0.75; this.charred[s.side]++; this.events.push({ k: "burn", id: s.id, x: s.x, z: s.z, dead: true }); }
    }
  }
  charred: [number, number] = [0, 0];
  /** Lugar fresco mais à mão para quem está no calor. */
  cool(s: Soldier) {
    const F = this.wild; let b = 1e9, bx = s.x, bz = s.z;
    for (let k = 0; k < 24; k++) { const a = (k / 8) * 6.283 + s.seed, r = k < 8 ? 4 : k < 16 ? 8 : 13, ux = Math.sin(a), uz = Math.cos(a), x = clamp(s.x + ux * r, 2, W - 2), z = clamp(s.z + uz * r, 2, D - 2), v = F.warmth(x, z) * 30 + F.warmth(s.x + ux * r * 0.5, s.z + uz * r * 0.5) * 9 + r * 0.45 + (x < s.x ? 1.5 : 0) + Math.max(0, -this.ter.at(x, z)) * 4 + hypot(x - s.gx, z - s.gz) * 0.06; if (v < b) { b = v; bx = x; bz = z; } }
    return { x: bx, z: bz };
  }
  /** Quem leva alguém e se queima também, larga e se salva; quem dormia ou descansava, levanta. O resto do medo do fogo está em `medo.ts`. */
  private heat(s: Soldier) {
    const F = this.wild; if (s.help && s.act !== "ampara" && s.burn > 0.5 && F.warmth(s.x, s.z) > 0.2) this.dropHelp(s); // queimando também, larga e se salva
    if (s.rest && this.medo.teme(s)) { s.rest = 0; if (s.act === "rest") s.act = "idle"; }
  }

  /** Cada companhia vigia o campo inteiro, não só quem está perto: tropa em terreno aberto é vista de longe e por inteiro. */
  private observe() {
    const T = this.ter, r = this.rng, some = (c: Company) => { for (let k = 0; k < 6; k++) { const s = c.men[r.int(c.men.length)]; if (s.st === "ok") return s; } return null; };
    for (const c of this.cos) if (c.active) for (const q of this.cos) {
      if (q.side === c.side || !q.active || hypot(q.cx - c.cx, q.cz - c.cz) > 480) continue;
      for (let k = 0; k < 2; k++) {
        const o = some(c), e = some(q); if (!o || !e) continue;
        const d = hypot(o.x - e.x, o.z - e.z), min = 0.06 + d * 0.0003, v = T.vis(o.x, o.z, T.at(o.x, o.z) + 1.6, e.x, e.z, T.at(e.x, e.z), tall(e), false, min);
        if (v > min) { if (this.mente.on.noticia) this.mente.noticia.avista(o, e); for (const m of q.men) if (hypot(m.x - e.x, m.z - e.z) < 22) m.spotT = this.t; break; }
      }
    }
  }
  private impacts() {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]; if (b.t > this.t) continue; this.bullets[i] = this.bullets[this.bullets.length - 1]; this.bullets.pop();
      this.near(b.nx, b.nz, 3.2, (o, q) => {
        if (o.side === b.by.side || o.porter) return;
        const cover = o.c.trench && !o.c.moving ? 0.45 - 0.2 * o.c.trench.up : 1; o.sup = Math.min(1, o.sup + 0.22 * (1 - q / 4.5) * (1.2 - o.brave * 0.5) * cover * this.mente.vida.susto(o));
      });
      const h = b.hit; if (h) { b.x = h.x; b.z = h.z; b.y = this.ter.at(h.x, h.z) + tall(h) * 0.62; }
      this.repouso.cai(b.x, b.z, REPOUSO.bala); this.events.push({ k: "impact", x: b.x, y: b.y, z: b.z, dx: b.dx, dz: b.dz, on: b.on });
      if (h?.st === "down") this.again(h, b.by); else if (h) this.wound(h, b.by, false);
    }
  }
  /** Alta do hospital: volta a pé para a companhia. Se ela se desfez, forma-se de novo diante do hospital. */
  discharge(s: Soldier) {
    const c = s.c, h = HOSPITAL[s.side]; s.ammo = AMMO; s.rest = 0; s.box = null; s.st = "ok"; s.hp = 0.9; s.hits = 0; s.scar |= s.hurt || 2; s.hurt = 0; sara(s); s.tours++; s.gib = 0; s.burn = 0; s.char = 0; s.crawl = false; this.retirada.limpa(s); s.pose = 0; s.sup = 0; s.mor = 62; s.load = 0; s.act = "idle"; s.foe = null; s.stab = false; s.fat = 0.2; s.off = null; s.sleep = Math.max(s.sleep, 0.75); s.food = Math.max(s.food, 0.75); s.away = true; s.station = -1; s.cvx = NaN; s.gx = s.x; s.gz = s.z;
    if (s.rank === 1 && c.men.some((m) => m !== s && m.rank === 1 && m.st === "ok")) s.rank = 0;
    if (s.medic) { s.away = false; if (s.gunner && !s.gun) s.st = "gone"; return; }
    if (!c.active) { c.cx = c.gx = s.x; c.cz = c.gz = s.z; c.active = 1; s.away = false; this.order(c, "hold", h.x + ((c.id % 4) - 1.5) * 16, h.z + (s.side ? 24 : -24), { face: s.side ? 0 : Math.PI }); }
    c.layoutN = -1;
  }

  /** Casa do caminho para onde a guia mira: a mais distante que se alcança em linha reta sem pisar em chão pior que o do próprio caminho.
   *  Assim ela corta os degraus da grade de 4 m e anda em retas e curvas suaves. Com custos que o chão não mostra (vista do inimigo, valas), olha mais perto. */
  private ahead(c: Company, flow: NonNullable<Company["flow"]>) {
    const T = this.ter, nc = T.navCost, fr = T.front[c.side], cell = (x: number, z: number) => clamp((z / NC) | 0, 0, ND - 1) * NW + clamp((x / NC) | 0, 0, NW - 1);
    let j = cell(c.gx, c.gz), best = j, worst = nc[j] + fr[j]; const look = c.hot ? 5 : 15;
    for (let k = 0; k < look; k++) {
      const n = flow.de(j); if (n < 0) break; j = n; worst = Math.max(worst, nc[j] + fr[j]); if (k < 2) { best = j; continue; }
      const x = (j % NW) * NC + 2, z = ((j / NW) | 0) * NC + 2, L = hypot(x - c.gx, z - c.gz), lim = worst * 1.12 + 0.06; let ok = true;
      for (let q = 1.5; q < L && ok; q += 1.5) { const m = cell(c.gx + ((x - c.gx) * q) / L, c.gz + ((z - c.gz) * q) / L); if (nc[m] + fr[m] > lim) ok = false; }
      if (ok) best = j; else break;
    }
    return best;
  }
  private guide(c: Company, dt: number) {
    c.vx = c.vz = 0; const R = c.route; if (c.up && this.cav.waiting(c)) return; if (!c.moving || c.direct || (!c.flow && !R?.in) || !c.active) return;
    const via = c.order.via, go = via ?? c.order, to = R ? (R.in ? R.b : R.a) : go, tx = to.x, tz = to.z, d = hypot(tx - c.gx, tz - c.gz);
    let dx = tx - c.gx, dz = tz - c.gz;
    if (d > 7 && c.flow && !R?.in) {
      const i = this.ahead(c, c.flow), p = this.ter.pull((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2, c.up); dx = p.x - c.gx; dz = p.z - c.gz; if (hypot(dx, dz) < 1) { dx = tx - c.gx; dz = tz - c.gz; }
    }
    if (R?.in) { const l = hypot(R.b.x - R.a.x, R.b.z - R.a.z) || 1, ux = (R.b.x - R.a.x) / l, uz = (R.b.z - R.a.z) / l, k = Math.min(l, (c.gx - R.a.x) * ux + (c.gz - R.a.z) * uz + 2.5); dx = R.a.x + ux * k - c.gx; dz = R.a.z + uz * k - c.gz; } // segue o eixo da passagem, sem cortar pela borda
    const L = hypot(dx, dz) || 1;
    c.h += clamp(angDiff(c.h, Math.atan2(dx, dz)), -1.3 * dt, 1.3 * dt);
    const rush = c.order.k === "retreat" || (c.order.k === "attack" && c.cd < 170) || c.sup > 0.25;
    const sp = (rush ? 2.9 : 1.75) * (1 + 0.14 * this.band.fx.march * c.music) * (c.up ? 2 : 1) * this.ter.speedAt(c.gx, c.gz) * clamp(1.35 - c.lag / 7, 0.08, 1);
    c.vx = (dx / L) * sp; c.vz = (dz / L) * sp; c.gx += c.vx * dt; c.gz += c.vz * dt; c.tail = Math.max(0, c.tail - sp * dt); c.trav += sp * dt;
    const l = c.trail[c.trail.length - 1]; if (!l || hypot(l.x - c.gx, l.z - c.gz) > 0.5) { c.trail.push({ x: c.gx, z: c.gz }); if (c.trail.length > 260) c.trail.splice(0, 60); }
    if (R) {
      if (!R.in) { if (d < 1.3) { R.in = true; c.h = Math.atan2(R.b.x - c.gx, R.b.z - c.gz); } return; }
      if (d < 1) { c.used.push(R.t.id); c.tail = c.active * 1.2 + 3; this.march(c, go.x, go.z, !!via); }
      return;
    }
    if (!via && d < 45 && c.trav > 12 && c.tail <= 0 && Math.floor(c.trav) !== Math.floor(c.trav - sp * dt) && this.straight(c, go.x, go.z, 75)) { if (this.corridor(c, go.x, go.z)) this.march(c, go.x, go.z); else this.goDirect(c, go.x, go.z); return; } // desdobra a coluna a caminho da vaga de cada um
    if (d < 2.2) {
      if (via) { c.order.via = null; this.march(c, c.order.x, c.order.z, true); return; }
      if (c.cur === "coluna" || c.cur === "fila") this.goDirect(c, go.x, go.z); else this.arrive(c); // a cabeça chegou: a coluna se desdobra no lugar, cada um para a sua vaga
    }
  }

  private objectives(dt: number) {
    for (const o of this.objs) {
      const n = [0, 0]; this.near(o.x, o.z, 24, (s) => { if (s.st === "ok" && !s.medic) n[s.side]++; });
      const t: Side | -1 = n[0] > 5 && n[0] > n[1] * 3 ? 0 : n[1] > 5 && n[1] > n[0] * 3 ? 1 : -1;
      if (t >= 0 && t !== o.owner) {
        if (o.taker !== t) { o.taker = t; o.prog = 0; }
        o.prog += dt / 12;
        if (o.prog >= 1) { o.owner = t; o.prog = 0; this.msg(-1, `${t ? "Paraguaios" : "Brasileiros"} tomam: ${o.name}`, o.x, o.z); }
      } else o.prog = Math.max(0, o.prog - dt / 12);
      if (o.owner !== -1) this.score[o.owner] += dt * 0.55;
    }
    if (this.mode === "treino") return; if (this.mode === "ate-o-fim") { this.mop(); return; }
    if (this.endless) { this.musterT -= dt; if (this.musterT <= 0) { this.musterT = 20; for (const k of [0, 1] as Side[]) { const q = this.strength(k); for (let n = q < 0.35 ? 3 : q < 0.6 ? 2 : 1; n > 0; n--) this.muster(k); } } return; } // quem está pior recebe mais
    for (const k of [0, 1] as Side[]) {
      if (this.strength(k) < 0.2) { this.winner = (1 - k) as Side; this.reason = k ? "As colunas paraguaias se desfizeram." : "A linha brasileira se desfez."; }
      else if (this.score[k] >= this.goal) { this.winner = k; this.reason = "Domínio das posições do campo."; }
    }
  }
  /** Segue a luta depois do fim: com reforços pela retaguarda dos dois lados, ou só com quem ainda está em campo. */
  goOn(more = true) { this.mode = more ? "infinita" : "ate-o-fim"; this.wiped = -1; this.winner = -1; this.reason = ""; this.musterT = 3; this.hunting = -1; }
  /** Sem reforços: luta até um lado não ter mais ninguém. Os últimos são denunciados, para não se caçar às cegas. */
  private presa = new Map<Company, Soldier>();
  private mop() {
    const n = [0, 0], de = (e: Soldier) => e.st === "ok" || e.st === "rout";
    for (const k of [0, 1] as Side[]) {
      const L = this.men.filter((s) => s.side === k && (!s.medic || s.gunner) && (s.st === "ok" || s.st === "rout")); n[k] = L.length; if (this.wiped < 0 && !L.length) { this.wiped = k; const H = HOSPITAL[k]; this.msg(-1, `${k ? "Os paraguaios" : "Os brasileiros"} foram destruídos: ninguém mais de pé`, H.x, H.z); }
      if (this.wiped === k) { for (const s of this.men) if (s.side === k && (!s.medic || s.gunner) && (s.st === "ok" || s.st === "rout" || s.st === "evac")) { s.st = "sur"; s.foe = null; s.act = "idle"; s.gun = null; } } // quem sai do hospital se entrega
      else if (L.length < 30) for (const s of L) s.spotT = this.t;
    }
    for (const k of [0, 1] as Side[]) if ((n[1 - k] < 30 || (n[0] + n[1] < 120 && n[k] >= n[1 - k])) && k !== this.hunting && this.commanders.some((q) => q.side === k) && (this.hunting < 0 || n[k] > n[1 - k] * 1.5)) { this.hunting = k; this.huntT = Math.min(this.huntT, this.t); } // com um lado quase no fim, ou os dois em restos de companhia que já não formam linha, caça quem tem mais gente; se a caça desgasta o caçador, os papéis se invertem
    const h = this.hunting; if (h < 0 || this.wiped >= 0 || this.t < this.huntT) return; this.huntT = this.t + 12; // o comandante manda as companhias mais próximas atrás de cada sobrevivente
    let free = this.cos.filter((c) => c.side === h && c.active > 1 && !c.eng && !c.band); if (!free.length) free = this.cos.filter((c) => c.side === h && c.active > 0 && !c.band); /* no fim, até um homem só e os engenheiros */
    const ja = new Set<Soldier>(); for (const c of [...free]) { const e = this.presa.get(c), o = c.order; if (e && de(e) && e.side !== h && !ja.has(e) && (o.k === "attack" || o.k === "charge") && this.t - c.orderT < (o.k === "charge" ? 14 : 60) && hypot(o.x - e.x, o.z - e.z) < 15 && !(o.k === "attack" && hypot(c.cx - e.x, c.cz - e.z) < 65)) { ja.add(e); free.splice(free.indexOf(c), 1); } else this.presa.delete(c); } // quem já vai atrás de alguém não recomeça a formar
    for (const e of this.men) { if (ja.has(e)) continue; if (e.side === h || (e.medic && !e.gunner) || (e.st !== "ok" && e.st !== "rout") || !free.length) continue; const c = free.sort((a, b) => hypot(b.cx - e.x, b.cz - e.z) - hypot(a.cx - e.x, a.cz - e.z)).pop()!, d = hypot(c.cx - e.x, c.cz - e.z); this.dropWorks(c); this.presa.set(c, e); if (d < 65) /* antes de parar para o tiroteio */ this.order(c, "charge", e.x, e.z, { tc: e.c.id >= 0 ? e.c : null }); else this.order(c, "attack", e.x, e.z, { tc: e.c.id >= 0 ? e.c : null, form: "atiradores" }); }
  }
  finish() { if (this.wiped >= 0) { this.winner = (1 - this.wiped) as Side; this.reason = this.wiped ? "Não restou um paraguaio de pé." : "Não restou um brasileiro de pé."; return; } this.winner = this.score[0] >= this.score[1] ? 0 : 1; this.reason = "Combate encerrado por ordem sua; leva quem somou mais pontos."; }
  readonly fallen: [number, number] = [0, 0]; // mortos cuja vaga já foi ocupada por um reforço
  /** A vaga de um morto vai ser ocupada por outro homem: o corpo fica no campo e continua na conta. */
  bury(s: Soldier) { if (s.st !== "dead") return; this.retirada.limpa(s); if (!s.medic) this.fallen[s.side]++; this.events.push({ k: "body", id: s.id, seed: s.seed }); if (s.medic) this.recruta(s); }
  /** Outro homem na mesma vaga: outro nome, outro rosto, outro feitio. */
  recruta(s: Soldier) { s.name += 1013; Object.assign(s, feitio(s.name, s.side), { scar: 0, tours: 0, hurt: 0, grav: 0, causa: 0, onde: 0, trat: 0, posto: null, gib: 0, burn: 0, char: 0, kills: 0 }); this.events.push({ k: "novo", id: s.id }); }
  /** Até 30 homens novos para a companhia mais desfalcada, enquanto o lado tiver menos de 95% do efetivo. */
  private muster(side: Side) {
    const W8: Record<string, number> = { gone: 0, dead: 1, sur: 2 }; // quem saiu do campo primeiro; prisioneiros por último
    if (this.strength(side) >= 0.95) return; const out = (c: Company) => c.men.filter((s) => s.st === "dead" || s.st === "gone" || s.st === "sur"), H = HOSPITAL[side];
    const c = this.cos.filter((q) => q.side === side && q.active < q.n0 * 0.8 && out(q).length > 0).sort((a, b) => a.active / a.n0 - b.active / b.n0)[0]; if (!c) return;
    const L = out(c).sort((a, b) => W8[a.st] - W8[b.st] || a.hitT - b.hitT).slice(0, 30).sort((a, b) => b.rank - a.rank);
    L.forEach((s, i) => {
      this.bury(s); s.kills = 0;
      for (const o of this.men) { if (o.fin === s) o.fin = null; if (o.help === s) o.help = null; if (o.target === s) o.target = null; if (o.foe === s) o.foe = null; }
      Object.assign(s, { x: H.x + (i % 9 - 4) * 1.3 + 22, z: side ? 5 + (i / 9 | 0) * 1.4 : D - 8 - (i / 9 | 0) * 1.4, bleed: 0, lift: 0, carrier: null, helper: null, help: null, target: null, fin: null, box: null, hitT: -99, spotT: -99, fireT: -99, run: 0, v: 0, face: side ? 0 : Math.PI }); s.px = s.x; s.pz = s.z; s.pface = s.face; this.discharge(s); s.hp = 1; s.fat = 0; s.mor = ARMS[side].mor; s.scar = s.hurt = s.tours = 0; this.recruta(s); s.gun = null; s.up = false; s.horse = null; this.cav.remonta(s);
    });
    this.msg(side, `Reforço: ${L.length} homens para ${art(c)} ${c.name} do ${c.b.short}`, H.x + 22, L[0].z);
  }
  strength(side: Side) { let a = 0, n = 0; for (const c of this.cos) if (c.side === side) { a += c.active; n += c.n0; } return a / n; }

  /** O fogo e a companhia: no caminho, refaz a rota, encoberta se há inimigo à vista; em cima dela, cede o terreno e volta depois. */
  private incendio(c: Company) {
    const M = this.medo, q = M.cede(c); if (q) { if (!q.volta && this.t - c.warnT > 20) { c.warnT = this.t; this.msg(c.side, `${c.name} do ${c.b.short} se afasta do fogo`, c.cx, c.cz); } this.goDirect(c, q.x, q.z); return; }
    if (!M.refaz(c)) return; const o = c.order, via = o.via, go = via ?? o; this.ter.queima(); this.march(c, go.x, go.z, !!via || (c.threats.length > 0 && c.cd < 220));
  }

  private batTick(b: Battalion) {
    if (b.task !== "attack" || this.t - b.taskT < 4) return;
    const res = b.co.find((c) => c.role === "reserva"); if (!res || res.active < 5) return;
    const fight = b.co.filter((c) => c !== res && (c.stage === "fight" || c.order.k === "charge"));
    if (fight.length) b.reserveT += DT;
    if (b.reserveT > 22 || fight.some((c) => c.active < c.n0 * 0.55 || c.eSup > 0.5)) {
      const f = fight[0] ?? b.co.find((c) => c !== res)!; b.reserveT = 0;
      this.order(res, "attack", f.order.x, f.order.z, { tc: f.order.tc, form: "atiradores", role: "fixar" });
      this.msg(b.side, `${b.short}: reserva entra em linha`, res.cx, res.cz);
    }
  }

  private companyTick(c: Company) {
    const ok = c.men.filter((s) => s.st === "ok" && !s.gun), was = c.active;
    c.active = ok.length; c.routing = c.men.filter((s) => s.st === "rout").length; this.command(c, ok);
    if (!ok.length) { if (c.works.length) this.dropWorks(c); c.queue = []; c.shaky = false; c.mor = 0;
      if (was) this.msg(-1, `${c.name} do ${c.b.short} ${c.routing ? "debandou" : c.cav ? "foi destruído" : "foi destruída"}`, c.cx, c.cz);
      c.status = c.routing ? "Debandada" : "Fora de combate"; c.moving = false; c.cd = 1e9; return;
    }
    const at = (s: Soldier) => !s.away && (!c.up || s.up), here = ok.some(at) ? ok.filter(at) : ok;
    c.cx = here.reduce((a, s) => a + s.x, 0) / here.length; c.cz = here.reduce((a, s) => a + s.z, 0) / here.length;
    c.sup = ok.reduce((a, s) => a + s.sup, 0) / ok.length; c.loaded = ok.filter((s) => s.load >= 1).length / ok.length;
    c.mor = ok.reduce((a, s) => a + s.mor, 0) / ok.length; c.fat = ok.reduce((a, s) => a + s.fat, 0) / ok.length;
    { const [hx, hz] = fwd(c.h); c.lag = 0; for (const s of here) { const [x, z] = this.slot(s), e = (x - s.x) * hx + (z - s.z) * hz; if (c.moving && !c.direct && e < -1) continue; c.lag += Math.min(20, hypot(x - s.x, z - s.z)); } c.lag /= here.length; } // quem espera a coluna passar não está atrasado
    if (c.volleyT > 0) c.volleyT -= 1;
    if (c.moving && c.direct) { let n = 0; for (const s of here) { const [x, z] = this.slot(s); if (hypot(x - s.x, z - s.z) < 2.5) n++; } if (n > here.length * 0.85 || this.t > c.dirT) this.arrive(c); }

    // leitura da ameaça
    const dois = !!c.trench?.dois && c.dug && !c.moving; // guarnecida dos dois lados, não há costas a cercar
    let nx: Soldier | null = null, nd = 1e9, wx = 0, wz = 0, w = 0, n = 0, fl = 0, es = 0, en = 0;
    const N = this.mente.on.noticia ? this.mente.noticia : null, K = N ? N.conhece(c) : this.known[c.side];
    for (const e of K) {
      const dx = e.x - c.cx, dz = e.z - c.cz, d = hypot(dx, dz); if (d > 240 || e.st !== "ok") continue;
      if (d < nd) { nd = d; nx = e; }
      const k = 1 / (12 + d); wx += e.x * k; wz += e.z * k; w += k;
      if (d < 140) { n++; es += e.sup; en += 1 - e.sup * 0.7; if (d < 75 && Math.abs(angDiff(c.h, Math.atan2(dx, dz))) > 1.9 && !dois) fl++; }
    }
    c.cd = nd; c.flank = n > 4 ? fl / n : 0; c.eSup = n ? es / n : 0; c.threats = [];
    if (nx) {
      c.tx = wx / w; c.tz = wz / w; c.threats.push({ x: nx.x, z: nx.z });
      let far: Soldier | null = null, fa = 0.5; // segunda ameaça: a de direção mais diversa
      const a0 = Math.atan2(nx.x - c.cx, nx.z - c.cz);
      for (let i = 0; i < K.length; i += 3) { const e = K[i], d = hypot(e.x - c.cx, e.z - c.cz); if (d < 170) { const a = Math.abs(angDiff(a0, Math.atan2(e.x - c.cx, e.z - c.cz))); if (a > fa) { fa = a; far = e; } } }
      c.threats.push(far ? { x: far.x, z: far.z } : { x: c.tx, z: c.tz });
    }
    // proteção de cada homem: quanto do corpo, agachado, some atrás de algo sólido visto das ameaças (e da frente)
    const eyes = this.eyes(c);
    for (const s of ok) s.cover = this.shelter(s.x, s.z, eyes);
    let mine = 0; for (const q of this.cos) if (q.side === c.side && q.active && hypot(q.cx - c.cx, q.cz - c.cz) < 85) mine += q.active * (1 - q.sup * 0.7);
    c.ratio = en > 0 ? mine / en : 9;
    c.stageT += 1;
    const weak = ok.filter((s) => s.mor < 26 && s.rank !== 1).length / ok.length; c.past.push([c.mor, c.active]); if (c.past.length > 6) c.past.shift();
    const [m0, a0] = c.past[0]; if (weak > 0.22 || (nd < 20 && (c.mor < m0 - 6 || c.active < a0 * 0.85))) c.alarm = this.t; c.shaky = this.t - c.alarm < 5; // quase toda debandada vem do choque: o sinal é a queda, não o nível
    if (c.shaky && this.t - c.warnT > 45) { c.warnT = this.t; this.msg(c.side, `${c.name} do ${c.b.short} vacila: ${this.why(c)}`, c.cx, c.cz); }
    if (this.mode !== "treino" && c.cap && c.cd > 50 && this.t >= c.rallyN && this.strays(c) > 2 && c.order.k !== "charge") this.rally(c); // longe do inimigo, o capitão chama sem esperar ordem
    if (this.mente.on.planos) { this.mente.planos.precisa(c); if (nx) { this.mente.planos.pensa(c, nd); this.mente.planos.cruza(c, nd); } }
    if (this.advance(c)) return; this.incendio(c);
    this.room(c);

    const A = arm(c), o = c.order;
    if (o.tc && o.k === "attack" && o.tc.active > 0 && !o.via && hypot(o.tc.cx - o.x, o.tc.cz - o.z) > 18 && this.seen(o.tc, c.side)) {
      o.x = o.tc.cx; o.z = o.tc.cz; if (c.stage === "approach") this.march(c, o.x, o.z, c.role === "flanco");
    }

    if (c.route?.in && c.moving) for (const e of K) if (e.st === "ok" && this.ter.onTrench(c.route.t, e.x, e.z) && hypot(e.x - c.cx, e.z - c.cz) < 28) { this.trenchFight(c, c.route.t); return; }
    const inside = c.trench && !c.moving ? K.filter((e) => e.st === "ok" && this.ter.onTrench(c.trench!, e.x, e.z)) : [];
    if (inside.length > 3 && o.k !== "charge" && c.ratio > 0.9 && this.fresh(c)) { this.trenchFight(c, c.trench!); return; }

    const G = o.k === "attack" ? this.art.at(o.x, o.z, c.side) : null; // canhão inimigo: de perto, vai à baioneta
    if (G && hypot(G.x - c.cx, G.z - c.cz) < (c.up ? RIDE.charge : 48) && (c.up || this.fresh(c))) { this.msg(c.side, `${c.name} do ${c.b.short}: aos canhões!`, c.cx, c.cz); this.order(c, "charge", G.x, G.z); return; }
    if (c.band) this.band.status(c, nx ? nd : 1e9);
    else if (c.up && o.k !== "charge") {
      c.status = this.cav.waiting(c) ? "Montando" : c.moving ? (o.k === "attack" ? "Ao ataque, a trote" : o.k === "retreat" ? "Recuando" : "A trote") : c.fat > 0.4 || this.t - c.chargeT < 50 ? "Recompondo-se" : "A cavalo";
      const f = o.k === "attack" ? (o.tc?.active && this.seen(o.tc, c.side) ? o.tc : this.nearestFoe(c)) : null, fd = f ? hypot(f.cx - c.cx, f.cz - c.cz) : 1e9;
      if (f && fd < RIDE.charge && (f.cx - o.x) ** 2 + (f.cz - o.z) ** 2 < 90 * 90) { if (c.fat < 0.6 && this.t - c.chargeT > 20) { this.msg(c.side, `${c.name} do ${c.b.short}: carga!`, c.cx, c.cz); this.order(c, "charge", f.cx, f.cz, { tc: f }); return; } c.moving = c.direct = false; c.gx = c.cx; c.gz = c.cz; }
      else if (o.k === "attack" && !c.moving) { if (hypot(o.x - c.cx, o.z - c.cz) > 14) this.march(c, o.x, o.z); else o.k = "hold"; }
      else if ((o.k === "move" || o.k === "retreat") && !c.moving) o.k = "hold";
      if (nx && !c.moving && nd < 200) { const a = Math.atan2(c.tx - c.cx, c.tz - c.cz); if (Math.abs(angDiff(c.h, a)) > 0.6) { c.h = a; c.layoutN = -1; } }
    } else switch (o.k) {
      case "attack": {
        const dT = hypot(c.cx - o.x, c.cz - o.z);
        if (c.stage === "approach") {
          c.status = c.role === "flanco" ? "Flanqueando" : "Avançando";
          const lim = c.role === "flanco" && o.via ? 34 : A.pref;
          if (nx && nd < lim && this.canSee(c)) {
            const tr = c.route?.in ? c.route.t : null; c.route = null; c.tail = 0; if (tr) this.takeTrench(c, tr);
            c.stage = "fight"; c.stageT = 0; c.moving = false; c.boundT = 4; c.gx = c.cx; c.gz = c.cz; c.sec = [0, 0]; c.direct = false; c.layoutN = -1; for (const s of ok) s.coverT = 0;
          } else if (!c.moving) {
            if (dT > 12) this.march(c, o.x, o.z);
            else if (!nx || nd > A.range) { this.order(c, "hold", c.cx, c.cz, { face: c.h }); return; }
            else { c.stage = "fight"; c.stageT = 0; }
          }
        } else {
          c.status = "Fogo e movimento"; c.h += clamp(angDiff(c.h, Math.atan2(c.tx - c.cx, c.tz - c.cz)), -0.5, 0.5);
          if (!nx || nd > A.pref * 1.5) { if (c.stageT > 6) { this.leave(c); c.stage = "approach"; c.gx = c.cx; c.gz = c.cz; c.sec = [0, 0]; this.march(c, o.x, o.z, c.role === "flanco"); } break; }
          if (nd < A.assault && ((c.stageT > 14 && c.ratio > (c.side ? 0.85 : 1.15)) || c.eSup > 0.42 || (c.role === "flanco" && c.stageT > 5)) && c.sup < 0.6 && this.fresh(c) && !(this.mente.on.planos && this.mente.planos.segura(c))) {
            this.msg(c.side, `${c.name} do ${c.b.short}: baioneta!`, c.cx, c.cz); this.order(c, "charge", c.tx, c.tz, { tc: this.nearestFoe(c), role: c.role }); return;
          }
          if (c.ratio < 0.33 && c.active < c.n0 * 0.5) { this.fallBack(c); return; }
          const junta = this.mente.on.planos && this.mente.planos.segura(c); // combinou a carga: encosta até o ponto de partida e espera o toque
          if (!c.trench && c.stageT < 4 && !junta) this.seekTrench(c, true); // trincheira à mão: atira de dentro dela antes de seguir
          if (c.trench) { c.status = "Atirando da trincheira"; if (c.stageT > (junta ? 5 : c.side ? 14 : 32) && c.sup < 0.4) { this.leave(c); c.noTrench = this.t + 40; } else break; }
          // lanços alternados: uma seção avança, a outra cobre
          if (--c.boundT <= 0) {
            c.boundT = c.side ? 4 : (junta ? 4 : 7) + this.rng.int(3);
            if (nd > (junta ? A.assault + 8 : c.side ? 14 : c.eSup > 0.3 ? 16 : 48) && (junta || c.ratio > 0.7 || c.eSup > 0.35 || c.side === 1) && c.sup < 0.55) {
              const k = c.sec[0] <= c.sec[1] ? 0 : 1; c.sec[k] += Math.min(13, nd - 10);
              const m = Math.min(c.sec[0], c.sec[1]);
              if (m > 0) { const [fx, fz] = fwd(c.h); c.gx += fx * m; c.gz += fz * m; c.sec[0] -= m; c.sec[1] -= m; }
              for (const s of ok) if (s.sec === k) { s.coverT = 0; s.cvx = NaN; }
            }
          }
        }
        break;
      }
      case "charge": {
        c.status = c.up ? "Carga" : "Carga de baioneta"; const aim = this.art.at(o.x, o.z, c.side);
        const close = (!!aim && c.stageT < 45) || K.some((e) => e.st === "ok" && hypot(e.x - c.cx, e.z - c.cz) < (c.up ? 70 : 42));
        if (c.up && c.stageT > 4 && !K.some((e) => e.st === "ok" && hypot(e.x - c.cx, e.z - c.cz) < 60) && this.art.guns.some((g) => g.side !== c.side && !g.wreck && !g.spiked && !this.art.alive(g) && hypot(g.x - c.cx, g.z - c.cz) < 20)) { this.order(c, "hold", c.cx, c.cz, { face: c.h }); return; } // fica o bastante para encravar a peça
        if (c.up && c.stageT > 4 && ((!close && c.stageT > 14) || c.stageT > RIDE.last || c.fat > 0.75)) { // passou a carga: volta, recompõe e só então carrega de novo
          const a = Math.atan2(c.from.x - c.cx, c.from.z - c.cz), L = Math.min(RIDE.back, hypot(c.from.x - c.cx, c.from.z - c.cz) + 10); this.msg(c.side, `${c.name} do ${c.b.short} volta para se recompor`, c.cx, c.cz); this.order(c, "retreat", c.cx + Math.sin(a) * L, c.cz + Math.cos(a) * L, { form: "linha" }); return;
        }
        if (c.stageT > 4 && (!close || c.stageT > 50) && c.resume) { const r = c.resume, v = r.vala, volta = r.k === "hold" && v && !v.raze && this.ter.trenches.includes(v) && (this.holder(v)?.side ?? c.side) === c.side ? v : undefined; this.order(c, r.k, r.x, r.z, { face: r.face, width: r.width, tc: r.tc, via: r.via, role: r.role, form: r.form, on: volta }); if (volta && c.trench === volta && r.em) c.em = r.em; return; }
        if (!c.up && c.stageT > 4 && (!close || c.stageT > 50)) { this.order(c, "hold", c.cx, c.cz, { face: nx ? Math.atan2(c.tx - c.cx, c.tz - c.cz) : c.h, form: "atiradores" }); return; }
        break;
      }
      case "move": case "retreat":
        c.status = !c.moving ? (c.role === "reserva" ? "Em reserva" : "Em posição") : o.k === "retreat" ? "Recuando" : "Em marcha";
        if (!c.moving && c.role !== "reserva") { o.k = "hold"; o.x = c.gx; o.z = c.gz; }
        else if (!c.moving) this.seekTrench(c, !!nx);
        else if (o.k === "move" && nd < 32) { this.msg(c.side, `${c.name} do ${c.b.short}: contato na marcha`, c.cx, c.cz); const tr = c.route?.in ? c.route.t : null; this.order(c, "hold", c.cx, c.cz, { face: Math.atan2(c.tx - c.cx, c.tz - c.cz) }); if (tr) this.takeTrench(c, tr); return; }
        break;
      case "entrench": {
        const kind = c.trench?.kind ?? 0, p = c.trench ? c.trench.st.reduce((a, q) => a + q.p, 0) / c.trench.st.length : 1;
        if (c.trench?.raze) { const t = c.trench; c.status = c.moving ? "Indo desmanchar" : `Desmanchando ${Math.round((1 - p) * 100)}%`; if (p <= 0.001) { this.msg(c.side, `${c.name} do ${c.b.short}: obra desmanchada`, c.cx, c.cz); this.removeTrench(t); this.order(c, "hold", c.cx, c.cz, { face: c.h }); } break; }
        c.status = c.moving ? "Indo cavar" : p < 0.99 ? `${["Cavando", "Barricada", "Estacas", "Ponte"][kind]} ${Math.round(p * 100)}%` : "Entrincheirada";
        if (nd < 40 && p < 0.5 && !this.screened(c)) { this.order(c, "hold", c.cx, c.cz, { face: Math.atan2(c.tx - c.cx, c.tz - c.cz) }); return; } // sem tempo de cavar: larga a pá
        if (p >= 0.99 && !c.moving && kind > 1) { const t = c.trench!; for (const q of t.st) if (q.p < 1) this.ter.digStation(q, 1, t.kind); this.msg(c.side, `${c.name} do ${c.b.short}: ${kind === 3 ? "ponte pronta" : "estacas prontas"}`, c.cx, c.cz); c.trench = null; const f = kind === 3 ? Math.PI / 2 : Math.PI, m = t.st[t.st.length >> 1]; if (kind === 2) this.order(c, "hold", m.x + Math.sin(t.face + f) * 9, m.z + Math.cos(t.face + f) * 9, { face: t.face }); else { const e = Math.abs(t.a.z - HOSPITAL[c.side].z) < Math.abs(t.b.z - HOSPITAL[c.side].z) ? t.a : t.b, s = Math.sign(HOSPITAL[c.side].z - e.z); this.order(c, "hold", e.x, e.z + s * 9, { face: c.side ? 0 : Math.PI }); } return; }
        if (p >= 0.99 && !c.moving) { o.k = "hold"; this.msg(c.side, `${c.name} do ${c.b.short}: trincheira pronta`, c.cx, c.cz); }
        break;
      }
      default: {
        c.status = c.trench ? "Entrincheirada" : nx && nd < A.range ? "Defendendo" : "Em posição";
        if (c.moving) { c.status = "Em marcha"; break; }
        if (c.works.length && c.sup < 0.35 && nd > 60 && !c.trench?.want && this.nextWork(c)) return;
        if (c.eng && !c.trench && c.stageT > 10 && nd > 90) { const t = this.ter.trenches.filter((q) => q.side === c.side && this.ter.done(q) < 1 && !this.holder(q) && hypot(q.st[q.st.length >> 1].x - c.cx, q.st[q.st.length >> 1].z - c.cz) < 60)[0]; if (t) { this.post(c, t, true); return; } } // obra largada por perto: o engenheiro termina
        this.seekTrench(c, !!nx);
        if (inside.length) c.status = "Luta na trincheira"; else if (c.trench?.want) c.status = `Sacos de areia ${Math.round(c.trench.up * 100)}%`;
        else if (c.trench && (c.side !== this.player || c.eng) && c.trench.up < 1 && nd > 170 && c.role !== "reserva") c.trench.want = true; // a IA também reforça quando há sossego
        if (nx && !c.trench) {
          const a = Math.atan2(c.tx - c.cx, c.tz - c.cz); // fazer frente à ameaça
          if (nd < 150 && Math.abs(angDiff(c.h, a)) > 0.7) { c.h = a; c.layoutN = -1; }
          if (c.sup > 0.12 && c.stageT > 9 && nd > 35) { c.stageT = 0; this.shiftToCover(c); }
        }
        if (c.trench && c.flank > 0.45 && nd < 45 && (!inside.length || c.ratio < 0.4)) { c.trench = null; c.noTrench = this.t + 25; c.layoutN = -1; c.gx = c.cx; c.gz = c.cz; for (const s of ok) s.station = -1; } // trincheira flanqueada não serve
      }
    }
    if (c.trench && !c.moving && nx && ok.length < c.trench.st.length && c.sup > 0.1 && Math.floor(c.stageT) % 14 === 0) c.layoutN = -1; // reavalia os melhores lugares
    if (c.works.length) c.status += ` · mais ${c.works.length} ${c.works.length > 1 ? "obras" : "obra"}`;
    if (c.flank > 0.35) c.status += " · cercada"; else if (ok.filter((s) => s.ammo <= 0).length > ok.length * 0.4) c.status += " · sem munição";
    if (dois && this.t - (c.fatiaT ?? 0) > 6 && ok.some((s) => s.back > 0) && ok.filter((s) => !s.back).length < Math.min(ok.length, 2 * Math.floor(c.trench!.L / 0.85)) && !this.cos.some((q) => q !== c && q.trench === c.trench && q.active > 0)) c.layoutN = -1; // a outra companhia saiu: a reserva entra na vala
    if (dois && this.t - (c.fatiaT ?? 0) > 6 && Math.abs(this.pende(c, c.trench!) - (c.fatia ?? 0.5)) > 0.15) c.layoutN = -1; // o inimigo mudou de lado: parte da gente vira-se para ele
    if (c.trench && c.dug && !c.moving && c.trecho && (c.em?.t === c.trench || this.cos.some((q) => q !== c && q.side === c.side && q.active > 0 && q.trench === c.trench))) { const q = this.trechos(c.trench, c.side).find((o) => o.id === c.id); if (q && (Math.abs(q.x - c.trecho.x) > 0.6 || q.f !== c.trecho.f || Math.abs(q.e - c.trecho.e) > 0.05)) c.layoutN = -1; } // chegou ou saiu gente: todos se rearrumam
    else if (c.trench && c.dug && !c.moving && !c.trecho && this.cos.some((q) => q !== c && q.side === c.side && q.active > 0 && q.trench === c.trench && (!q.moving || hypot(q.cx - c.cx, q.cz - c.cz) < 35))) c.layoutN = -1;
    if (c.trench && c.trench.kind < 2 && c.dug !== this.parede.pronta(c.trench)) c.layoutN = -1; // obra terminada: cada um toma o seu lugar
    const file = c.moving && (c.tail > 0 || (c.route && (c.route.in || hypot(c.route.a.x - c.gx, c.route.a.z - c.gz) < 15)));
    if (c.route?.in && c.moving) c.status = c.route?.t.kind ? "Pela ponte" : "Pela trincheira";
    const form: Form = c.up ? (c.moving && !c.direct && nd > 175 ? "coluna" : c.form) : file ? "fila" : c.moving && !c.direct && nd > 175 && o.k !== "retreat" ? "coluna" : c.stage === "fight" ? "atiradores" : c.form;
    const ln = c.up ? this.cav.mounted(c) : ok.length; if (form !== c.cur || c.layoutN < 0 || Math.abs(ln - c.layoutN) >= 2) { c.cur = form; this.layout(c); }
  }
  /** Quem comanda: o capitão; se ele cai, o sargento mais firme assume depois de um tempo e devolve o posto quando ele volta. */
  private command(c: Company, ok: Soldier[]) {
    const old = c.men[0], now = ok.find((s) => s.rank === 1 && !s.away) ?? null, set = (s: Soldier, text: string) => { for (const m of ok) if (m.rank === 1) m.rank = 0; s.rank = 1; s.fin = null; s.rest = 0; this.dropHelp(s); c.cap = s; c.leadT = 0; c.layoutN = -1; this.msg(c.side, `${c.name} do ${c.b.short}: ${text}`, s.x, s.z); };
    c.cap = now; c.officer = !!now; if (now) c.leadT = 0;
    if (old?.st === "ok" && !old.away && now !== old) set(old, "o capitão volta ao comando");
    else if (!now && ok.length > 3 && (c.leadT += c.cd < 12 ? 0.3 : 1) >= LEAD.wait) { const s = ok.filter((m) => m.rank === 0 && !m.away).sort((a, b) => b.brave + b.skill * 0.5 - a.brave - a.skill * 0.5)[0]; if (s) set(s, "um sargento assume o comando"); }
    c.officer = !!c.cap;
  }
  /** Homens em fuga ao alcance da voz: os da companhia a até 100 m e os de qualquer outra a até 70 m. */
  strays(c: Company) { const k = c.cap; let n = 0; if (k) for (const s of this.men) if (s.st === "rout" && s.side === c.side && hypot(s.x - k.x, s.z - k.z) < (s.c === c ? 100 : 70)) n++; return n; }
  /** O capitão, de pé, reúne os que fogem. Devolve o motivo quando não dá. */
  rally(c: Company): string {
    if (!c.cap) return "sem capitão para reunir a tropa"; if (c.cd < LEAD.near) return "inimigo perto demais para reagrupar"; if (c.order.k === "charge") return "está em carga";
    if (this.t < c.rallyN) return c.rallyT > this.t ? "já está reagrupando" : `o capitão pode chamar de novo em ${Math.ceil(c.rallyN - this.t)} s`;
    const n = this.strays(c); if (!n && c.mor > 60) return "ninguém em fuga por perto e a tropa está firme";
    c.rallyT = this.t + LEAD.call; c.rallyN = this.t + LEAD.rest; this.events.push({ k: "horn", side: c.side, x: c.cap.x, z: c.cap.z });
    for (const s of c.men) if (s.st === "ok") { s.mor = Math.min(100, s.mor + 8); s.sup *= 0.7; }
    this.msg(c.side, `${c.name} do ${c.b.short}: ${c.cap === c.men[0] ? "o capitão" : "o sargento"} reúne ${n > 1 ? `${n} dispersos` : "a tropa"}`, c.cap.x, c.cap.z); return "";
  }
  /** O que pesa na moral da companhia agora, do pior para o melhor. A mesma conta move cada soldado. */
  mood(c: Company): { k: string; v: number }[] {
    const M = arm(c).mor, f = 0.38 + 0.62 * (c.active / c.n0);
    return [{ k: "baixas", v: M * (f - 1) }, { k: c.cap ? "sargento no comando" : "sem capitão", v: M * f * (this.grip(c) - 1) }, { k: "sob fogo", v: -34 * c.sup }, { k: "cercada", v: -24 * c.flank }, { k: "em carga", v: c.order.k === "charge" ? 14 : 0 }, { k: "na trincheira", v: c.trench ? 8 : 0 }, { k: "música", v: this.band.fx.mor * c.music }, { k: c.sleep < c.food ? "sono" : "fome", v: -55 * Math.max(0, 0.4 - (c.sleep + c.food) / 2) }].filter((q) => Math.abs(q.v) >= 1.5).sort((a, b) => a.v - b.v);
  }
  private why(c: Company) { return [...(c.cd < 20 ? ["inimigo à baioneta"] : []), ...this.mood(c).filter((q) => q.v < 0).map((q) => q.k)].slice(0, 2).join(" e ") || "gente fugindo por perto"; }
  private grip(c: Company) { return c.id < 0 ? 1 : !c.cap ? 0.86 : c.cap === c.men[0] ? 1 : 0.94; }
  private leave(c: Company) { if (!c.trench) return; c.trench = c.em = c.trecho = null; c.layoutN = -1; c.gx = c.cx; c.gz = c.cz; for (const s of c.men) { s.station = -1; s.cvx = NaN; } }
  /** Inimigo dentro da mesma trincheira: quem tem força varre a vala à baioneta; quem não tem segura o seu pedaço a tiro. */
  private trenchFight(c: Company, t: Trench) {
    const o = c.order, keep = { ...o, role: c.role, form: c.form, vala: t, em: c.em };
    const e = this.known[c.side].filter((q) => q.st === "ok" && this.ter.onTrench(t, q.x, q.z)).sort((a, b) => hypot(a.x - c.cx, a.z - c.cz) - hypot(b.x - c.cx, b.z - c.cz))[0]; if (!e) return;
    if (c.ratio > 0.6 && this.fresh(c)) { this.msg(c.side, `${c.name} do ${c.b.short}: luta dentro da trincheira!`, c.cx, c.cz); this.order(c, "charge", e.x, e.z, { tc: e.c, role: c.role }); c.resume = keep; }
    else { this.msg(c.side, `${c.name} do ${c.b.short} disputa a trincheira`, c.cx, c.cz); this.order(c, "hold", c.cx, c.cz, { face: Math.atan2(e.x - c.cx, e.z - c.cz), on: t }); this.takeTrench(c, t); }
  }
  /** Parada perto de uma trincheira livre, a companhia entra nela sem precisar de ordem. */
  private seekTrench(c: Company, threat: boolean) {
    if (c.trench || c.up || c.band || this.t < c.noTrench) return; let best: Trench | null = null, bs = threat ? 58 : 48; const a = threat ? Math.atan2(c.tx - c.cx, c.tz - c.cz) : c.h;
    for (const t of this.ter.trenches) {
      if (t.kind > 1 || t.raze) continue; const m = t.st[t.st.length >> 1]; let d = hypot(m.x - c.cx, m.z - c.cz); if (d > 75 || (!threat && c.used.includes(t.id))) continue; // não volta à que acabou de atravessar
      for (const q of t.st) d = Math.min(d, hypot(q.x - c.cx, q.z - c.cz) + 3);
      const e = Math.abs(angDiff(t.face, a)), v = d + (t.dois ? Math.min(e, Math.PI - e) : e) * 4 - t.up * 6; if (v >= bs || this.parede.util(t) < t.L * 0.5 || this.known[c.side].some((e) => this.ter.onTrench(t, e.x, e.z)) || t.st.reduce((p, q) => p + q.p, 0) / t.st.length < 0.6 || this.cos.some((q) => q !== c && q.trench === t && q.active > 0)) continue; bs = v; best = t;
    }
    if (!best) return; const m = best.st[best.st.length >> 1];
    c.trench = best; c.em = c.trecho = null; c.gx = m.x; c.gz = m.z; c.h = threat ? a : best.face; c.layoutN = -1; for (const s of c.men) { s.station = -1; s.cvx = NaN; }
    this.msg(c.side, `${c.name} do ${c.b.short} ocupa a trincheira`, m.x, m.z);
  }
  /** Tropa com fôlego para carregar: descansada e fora do intervalo da última carga. */
  fresh(c: Company) { let f = 0, n = 0; for (const s of c.men) if (s.st === "ok") { f += s.fat; n++; } return this.t - c.chargeT > 50 && n > 0 && f / n < 0.5; }
  /** Tropa amiga entre a obra e o inimigo: dá para seguir cavando. */
  screened(c: Company) { const a = Math.atan2(c.tx - c.cx, c.tz - c.cz); return this.cos.some((q) => { if (q === c || q.side !== c.side || q.eng || q.band || q.active < 6) return false; const dx = q.cx - c.cx, dz = q.cz - c.cz, d = dx * Math.sin(a) + dz * Math.cos(a); return d > 4 && d < c.cd && Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < 30; }); }
  private canSee(c: Company) { let n = 0; for (const s of c.men) if (s.st === "ok" && s.target) n++; return n >= 3 || c.cd < 40; }
  private fallBack(c: Company) {
    this.dropWorks(c);
    c.queue = [];
    const a = Math.atan2(c.cx - c.tx, c.cz - c.tz); this.msg(c.side, `${c.name} do ${c.b.short} recua`, c.cx, c.cz);
    this.order(c, "retreat", c.cx + Math.sin(a) * 55, c.cz + Math.cos(a) * 55, { form: "atiradores" }); if (this.mente.on.planos) this.mente.planos.recuo(c);
  }
  /** Sob fogo, o capitão procura num raio curto o melhor desenfiamento que ainda permita atirar. */
  private shiftToCover(c: Company) {
    const [fx, fz] = fwd(c.h), r = this.rng;
    const ev = (x: number, z: number) => {
      let e = 0;
      for (const l of [-9, 0, 9]) {
        const px = clamp(x + fz * l, 3, W - 3), pz = clamp(z - fx * l, 3, D - 3), lo = this.exposure(c, px, pz, 1.15), hi = this.exposure(c, px, pz, 1.7);
        e += lo + (hi < 0.04 ? 0.5 : 0) + (this.ter.H[this.ter.idx(px, pz)] < 0.1 ? 1 : 0);
      }
      return e / 3;
    };
    let best = ev(c.gx, c.gz) - 0.1, bx = NaN, bz = 0;
    for (let k = 0; k < 14; k++) {
      const a = r.range(0, 6.28), q = r.range(4, 15), x = c.gx + Math.sin(a) * q, z = c.gz + Math.cos(a) * q;
      if (hypot(x - c.order.x, z - c.order.z) > 20) continue;
      const e = ev(x, z); if (e < best) { best = e; bx = x; bz = z; }
    }
    if (!Number.isNaN(bx)) { c.gx = bx; c.gz = bz; for (const s of c.men) s.coverT = 0; }
  }

  // ---------- soldado ----------
  dropHelp(s: Soldier) { if (s.help) { s.help.helper = null; s.help = null; } if (s.act === "drag" || s.act === "treat" || s.act === "ampara") s.act = "idle"; }

  /** Dentro de uma vala, quem vai longe passa por trás de quem atira, rente à parede de trás. */
  private skirt(s: Soldier, X: number, Z: number): [number, number] {
    if (!s.up) for (const t of this.ter.trenches) if (t.kind < 2) {
      const { fx, fz } = t, rx = s.x - t.a.x, rz = s.z - t.a.z, d = rx * fx + rz * fz; if (d < -1.9 || d > (t.dois ? 1.9 : 1.3)) continue;
      const { L, ux, uz } = t, a = rx * ux + rz * uz; if (a < -0.5 || a > L + 0.5) continue; const gx = X - t.a.x, gz = Z - t.a.z, dg = gx * fx + gz * fz, b = clamp(gx * ux + gz * uz, 0, L), far = Math.abs(b - a); if (far < 1.7 || dg < -1.9 || dg > 1.7) continue;
      const k = a + Math.sign(b - a) * ((t.dois ? Math.abs(d) > 0.45 : d > -0.5) ? 0.7 : Math.min(3, far - 0.6)), f = faixa(t); return [t.a.x + ux * k - fx * f, t.a.z + uz * k - fz * f];
    }
    return [X, Z];
  }
  /** Um passo em direção a (gx, gz). Devolve falso quando já chegou. `segue`: vai aonde o da frente for, com fogo ou sem. */
  walk(s: Soldier, dt: number, segue = false): boolean {
    if (s.medic && this.wild.alight && !segue) this.heat(s);
    let Q = segue || !this.wild.alight || (s.help && s.act !== "drag" && s.act !== "ampara" && hypot(s.help.x - s.x, s.help.z - s.z) < 5 && s.burn < 0.4 && this.wild.warmth(s.help.x, s.help.z) < 0.6) ? null : this.medo.passo(s, s.gx, s.gz); // para alcançar o camarada caído, agüenta o calor da beira do fogo
    if (levanta(s, this.t) && !s.up && s.st === "ok") { s.v = 0; return true; } // só anda depois de se erguer
    if (Q && s.off?.k === "balde") Q = this.balde.porta(s, Q); // com o balde na mão, desvia do fogo pela porta, não contra a parede
    const dx = s.gx - s.x, dz = s.gz - s.z, d = hypot(dx, dz), livre = !s.foe && s.st !== "rout", P = Q ?? (livre ? this.homes.passa(s, s.gx, s.gz) : null), dp = P ? hypot(P.x - s.x, P.z - s.z) : 0; // perto de um dormitório: pela porta ou em volta
    if (P ? dp > 0.02 : d > (s.v > 0.1 ? 0.18 : 0.55)) {
      if (s.act !== "drag") s.act = "idle";
      if (s.pose === 1 && !s.low) s.pose = 0;
      const [wx, wz] = !Q && d > 1.7 && !s.foe && s.act !== "drag" ? this.skirt(s, P?.x ?? s.gx, P?.z ?? s.gz) : [P?.x ?? s.gx, P?.z ?? s.gz], wd = hypot(wx - s.x, wz - s.z) || 1, ux = (wx - s.x) / wd, uz = (wz - s.z) / wd;
      const T = this.ter, up = T.at(s.x + ux * 0.8, s.z + uz * 0.8) - T.at(s.x, s.z);
      let sp = s.pose === 2 ? 0.75 : (s.up ? gait(s.pace) : s.pace) * vigor(s) * (1 - s.fat * 0.35) * (0.7 + 0.3 * s.hp) * (s.low && s.pose === 1 ? 0.85 : 1);
      sp *= T.speedAt(s.x, s.z) * clamp(1 - Math.max(0, up) * 0.8, 0.36, 1);
      if (s.pose === 2 && this.t - s.poseT < DEITA.desce) sp = Math.max(sp, s.v * 0.9); // o embalo de quem se atira ao chão
      if (s.up && T.dig[T.idx(s.x, s.z)] < -0.4) sp *= 0.3; // o cavalo refuga na vala
      if (s.gun) sp = Math.min(sp, 0.35 + d * 1.2); // o servente freia ao chegar
      s.v += (sp - s.v) * Math.min(1, dt * (s.up ? (sp > s.v ? 1.1 : 2.5) : s.gun ? 3 : 5));
      let sx = 0, sz = 0;
      const room = s.up ? 1.7 : 1; this.near(s.x, s.z, room, (o, q) => { if (o !== s && q > 0.01 && o.st === "ok" && o.side === s.side) { const k = (room - q) * 0.9; sx += ((s.x - o.x) / q) * k; sz += ((s.z - o.z) / q) * k; } });
      const x0 = s.x, z0 = s.z, st = Math.min(P ? wd : d, s.v * dt), nx = s.x + ux * st + sx * dt, nz = s.z + uz * st + sz * dt;
      const solid = (x: number, z: number) => T.cov[T.idx(x, z)] > 0.7;
      if (solid(nx, nz) && !solid(s.x, s.z)) {
        const a = s.seed < 0.5 ? 1 : -1, tx = s.x - uz * a * st * 1.2, tz = s.z + ux * a * st * 1.2;
        if (!solid(tx, tz)) { s.x = tx; s.z = tz; } else { s.x = nx; s.z = nz; }
      } else { s.x = nx; s.z = nz; }
      if (!s.off && !(s.gun && d < 1.2)) [s.x, s.z] = this.homes.dodge(s.x, s.z); // o servente, no último passo, chega ao lugar mesmo rente a um móvel
      if (livre && this.homes.barra(s, x0, z0)) { s.x = x0 + ux * st; s.z = z0 + uz * st; if (this.homes.barra(s, x0, z0)) { s.x = x0; s.z = z0; } } // empurrado contra a parede: fica do lado de cá
      s.x = clamp(s.x, 1, W - 1); s.z = clamp(s.z, 1, D - 1);
      { const w = s.up || s.gun ? 3.6 : 7; s.face += clamp(angDiff(s.face, Math.atan2(ux, uz) + (s.act === "drag" ? Math.PI : 0)), -w * dt, w * dt); }
      if (s.act === "drag" && s.help) { s.help.x = s.x - ux * 0.9; s.help.z = s.z - uz * 0.9; s.help.face = s.help.crawl ? s.face + Math.PI : s.face; } // puxado pela gola: a cabeça vai na frente, de bruços ou de costas
      return true;
    }
    s.v = 0; return false;
  }

  private soldier(s: Soldier, dt: number) {
    if (s.st === "sur") return; // quem cuida dele é o cercado
    if (s.st === "dead" || s.st === "gone" || s.st === "evac") { s.v = 0; if (s.anda || s.par) this.retirada.limpa(s); return; }
    if (s.st === "down") {
      const v0 = s.v; s.v = 0; s.bleed -= s.lift > 0.05 ? 0 : s.stab ? dt * 0.4 : dt; if (s.helper && (s.helper.st !== "ok" || s.helper.help !== s)) s.helper = null;
      if (s.bleed <= 0) { s.st = "dead"; this.retirada.limpa(s); return; } if (s.anda && !this.retirada.rasteja(s)) return this.retirada.passo(s, dt, v0);
      if (s.crawl && !s.helper && s.lift < 0.05 && !(s.carrier && hypot(s.carrier.a.x - s.x, s.carrier.a.z - s.z) < 7)) {
        const m = this.med[s.side], P = m.destino(s), h = P ?? HOSPITAL[s.side], dh = hypot(h.x - s.x, h.z - s.z), rota = P?.flow ?? m.casa; if (dh < (P ? 3.4 : 7) && m.admit(s)) { this.crawledIn++; return; }
        let gx: number = h.x, gz: number = h.z; if (dh > 12) { let i = clamp((s.z / NC) | 0, 0, ND - 1) * NW + clamp((s.x / NC) | 0, 0, NW - 1); for (let k = 0; k < 2; k++) { const n = rota.de(i); if (n >= 0) i = n; } const p = this.ter.pull((i % NW) * NC + 2, ((i / NW) | 0) * NC + 2); gx = p.x; gz = p.z; } { const p = this.wild.alight ? this.medo.passo(s, gx, gz) : null; if (p) { if (hypot(p.x - s.x, p.z - s.z) < 0.3) return; gx = p.x; gz = p.z; } }
        const v = (0.3 + 0.7 * Math.abs(Math.sin(this.t * CRAWL + s.seed * 40))) * 0.95 * this.ter.speedAt(s.x, s.z) * dt;
        s.face += clamp(angDiff(s.face, Math.atan2(gx - s.x, gz - s.z)), -0.8 * dt, 0.8 * dt); s.x = clamp(s.x + Math.sin(s.face) * v, 2, W - 2); s.z = clamp(s.z + Math.cos(s.face) * v, 2, D - 2);
      }
      return;
    }
    const c = s.c, A = arm(s.c);
    const mu = c.music, M = this.band.fx; s.sup = Math.max(0, s.sup - dt * (s.pose === 2 ? 0.13 : 0.09) * (1 + M.calm * mu));
    s.fat = clamp(s.fat + (s.up ? (s.v > 5.5 ? dt * 0.016 : s.v > 4 ? dt * 0.003 : -dt * 0.018) : s.v > 3 ? dt * 0.022 * (1 - 0.35 * M.march * mu) : s.v > 2.2 ? dt * 0.006 * (1 - 0.35 * M.march * mu) : -dt * 0.02 * (0.4 + 0.6 * vigor(s)) * (1 + 0.4 * M.march * mu)), 0, 1);
    s.run = s.v > 2.8 ? s.run + dt : Math.max(0, s.run - dt * 2);
    const eq = A.mor * this.grip(c) * (0.38 + 0.62 * (c.active / c.n0)) - 34 * s.sup - 24 * c.flank + (c.order.k === "charge" ? 14 : 0) + (c.trench ? 8 : 0) + M.mor * mu + (s.brave - 0.5) * 22 - 55 * Math.max(0, 0.4 - energy(s));
    s.mor += (eq - s.mor) * dt * (eq < s.mor ? 0.05 : 0.035 * (1 + M.heal * mu));

    if (s.act === "ampara") { if (!s.help) s.act = "idle"; else if (this.retirada.leva(s, dt)) return; }
    if (s.off && (s.off.k === "recado" ? this.mente.planos.corre(s, dt) : s.off.k === "balde" ? this.balde.passo(s, dt) : this.camp[s.side].duty(s, dt))) return;
    s.thinkT -= dt;
    if (s.thinkT <= 0) {
      s.thinkT = 0.35 + this.rng.next() * 0.25; s.follow = false; const era = s.pose;
      if (s.st === "rout") this.thinkRout(s); else this.think(s);
      assenta(s, era, this.t);
      if (this.wild.alight && (!s.foe || this.wild.warmth(s.x, s.z) > 0.2)) { if (s.foe && this.wild.warmth(s.x, s.z) > 0.2) s.foe = null; this.heat(s); }
      const st = s.st as string; if (st === "sur" || st === "gone") return;
    }

    // corpo a corpo
    if (s.up && s.foe && s.st === "ok") { if (this.cav.strike(s, dt)) return; }
    else if (s.foe && s.st === "ok") {
      const f = s.foe, d = hypot(f.x - s.x, f.z - s.z); s.gx = f.x; s.gz = f.z;
      if (d < 1.9) {
        s.act = "melee"; s.pose = 0; s.v = 0; s.face = Math.atan2(f.x - s.x, f.z - s.z); s.meleeT -= dt;
        if (!f.foe && f.st === "ok") { this.dropHelp(f); f.foe = s; }
        if (s.meleeT <= 0) {
          s.meleeT = this.rng.range(0.9, 1.6); this.events.push({ k: "clash", x: s.x, z: s.z });
          const back = Math.abs(angDiff(f.face, Math.atan2(s.x - f.x, s.z - f.z))) > 1.7;
          let p = (0.06 * A.melee * s.skill * (0.6 + 0.4 * s.hp) * (1 - s.fat * 0.4)) / f.skill;
          p += (s.run > 1.2 ? 0.08 : 0) + (back ? 0.14 : 0) + (f.attackers > 1 ? 0.045 * Math.min(3, f.attackers - 1) : 0) + (f.pose ? 0.08 : 0);
          if (f.up) p *= 0.8; const lf = this.dugIn(f) || this.below(f), ls = this.dugIn(s) || this.below(s); if (lf && !ls) p *= 0.42; else if (ls && !lf) p *= 1.35; // quem galga o parapeito luta em desvantagem
          s.run = 0; s.fat = Math.min(1, s.fat + 0.03);
          if (this.rng.next() < p) this.wound(f, s, true); else f.mor -= 2.2 * (1.3 - f.brave);
        }
        return;
      }
    }
    if (s.act === "melee") s.act = "idle";

    if (s.follow) { // o alvo anda com a coluna a cada passo; se ficou para trás (a formação mudou), espera em vez de voltar
      if (c.moving && !c.direct && !s.foe) { const [x, z] = this.slot(s, this.lead(c)), [hx, hz] = fwd(c.h); if ((x - s.x) * hx + (z - s.z) * hz < -1) { s.gx = s.x; s.gz = s.z; s.follow = false; } else { s.gx = x; s.gz = z; } } else s.follow = false;
    }
    if (this.walk(s, dt)) return;
    if (s.act !== "treat" && s.act !== "finish" && s.act !== "take" && ((this.t / DT + s.id) | 0) % 4 === 0) { const x0 = s.x, z0 = s.z; this.near(s.x, s.z, 0.6, (o, q) => { if (o !== s && o.side === s.side && o.st === "ok" && !o.v && (o.c === s.c || o.c.orderT < s.c.orderT)) { const k = 0.03 / (q + 0.05); s.x += (s.x - o.x) * k + (q < 0.02 ? (s.id < o.id ? 0.02 : -0.02) : 0); s.z += (s.z - o.z) * k; } }); if (this.homes.barra(s, x0, z0)) { s.x = x0; s.z = z0; } } // parados, não ocupam o mesmo palmo de chão; entre companhias, cede quem chegou depois
    const brasa = this.wild.alight && s.act === "idle" && c.cd > 120 ? this.medo.olha(s) : null, want = brasa ?? (s.act === "rest" && c.trench ? this.frente(s) + Math.PI : s.act === "take" && s.box ? Math.atan2(s.box.x - s.x, s.box.z - s.z) : s.act === "finish" && s.fin ? Math.atan2(s.fin.x - s.x, s.fin.z - s.z) : s.act === "bag" && c.trench ? this.frente(s) : s.act === "aim" && s.target ? Math.atan2(s.target.x - s.x, s.target.z - s.z) : s.act === "dig" && c.trench ? this.frente(s) : c.trench?.dois && c.dug && s.station >= 0 && !s.back && !c.moving && (c.cd >= 220 || Math.cos(Math.atan2(c.tx - s.x, c.tz - s.z) - this.frente(s)) < 0.2) ? this.frente(s) : c.cd < 220 ? Math.atan2(c.tx - s.x, c.tz - s.z) : c.h); // quem recuou do fogo o vigia
    s.face += clamp(angDiff(s.face, want), -4 * dt, 4 * dt);

    if (s.act === "take") { s.workT -= dt; return; }
    if (s.act === "load") {
      s.load += (dt / A.reload) * (s.pose === 2 ? 0.6 : 1) * (0.75 + 0.25 * s.skill) * (1 - s.sup * 0.45) * (c.eng ? 0.65 : 1) * (this.mente.on.planos ? this.mente.planos.ritmo(c) : 1) * this.mente.vida.mao(s);
      if (s.load >= 1) { s.load = 1; s.act = "idle"; s.thinkT = 0; }
    } else if (s.act === "aim") {
      const t = s.target; if (!t || !aimable(t)) { s.act = "idle"; s.target = null; return; }
      s.aimT -= dt;
      if (s.aimT <= 0 && (c.fire !== "salva" || c.volleyT > 0 || c.cd < 12)) this.shoot(s, t);
    } else if (s.act === "dig" && c.trench && s.station >= 0) {
      const t = c.trench, w = this.parede.obra(s), a = w ?? t.st[s.station], b = w ? undefined : t.st[s.station ^ 1]; const q = b && todo(t, b) && (!todo(t, a) || (t.raze ? b.p > a.p : b.p < a.p)) ? b : a; if (t.raze && q.p > 0) this.ter.undig(t, q, (dt * 2 * (c.eng ? 3 : 1) * this.mente.oficios.cava(s)) / trabalho(t)); else if (!t.raze && q.p < 1) this.ter.digStation(q, (dt * (c.eng ? 3 : 1) * this.mente.oficios.cava(s)) / trabalho(t), c.trench.kind); else if (!t.raze && w?.pede) this.ter.repara(w, (dt * (c.eng ? 3 : 1) * this.mente.oficios.cava(s)) / trabalho(t)); else s.act = "idle";
    }
    else if (s.act === "bag" && c.trench) { // companhia completa: 30 s; metade dos homens: 1 min
      const t = c.trench; if (t.want) { this.ter.bag(t, (c.eng ? (dt * 3) / (30 * 24) : dt / (30 * c.n0)) / (t.dois ? 2 : 1)); if (t.up >= 1) { t.want = false; this.msg(c.side, `${c.name} do ${c.b.short}: sacos de areia prontos`, c.cx, c.cz); } } else s.act = "idle";
    } else if (s.act === "finish" && s.fin) {
      const f = s.fin; s.workT -= dt; if (f.st !== "down") { s.fin = null; s.act = "idle"; }
      else if (s.workT <= 0.45 && s.workT + dt > 0.45) { f.st = "dead"; f.hitT = this.t; s.kills++; this.finished++; this.events.push({ k: "hit", x: f.x, y: this.ter.at(f.x, f.z) + 0.3, z: f.z }, { k: "clash", x: f.x, z: f.z }); s.act = "idle"; s.fin = null; s.thinkT = 0.6; }
    }
    else if (s.act === "treat" && s.help) {
      const h = s.help; s.workT -= dt * this.mente.oficios.cura(s); h.bleed += dt;
      if (s.workT <= 0) {
        h.helper = null; s.help = null; s.act = "idle";
        h.stab = true; this.mente.tratou(s, h); // estancado; quem o tira dali é o padioleiro
      }
    }
  }

  private look(s: Soldier) {
    const A = arm(s.c), t = this.ter, y = t.at(s.x, s.z) + 1.55;
    let b0: Soldier | null = null, b1: Soldier | null = null, d0 = 1e9, d1 = 1e9;
    const N = this.mente.on.noticia ? this.mente.noticia : null, sight = N && this.light < 0.9 ? Math.min(1, this.sight * N.atento(s)) : this.sight, lim = s.c.fire === "perto" ? Math.min(A.range, 55) : A.range, alvo = this.mente.on.planos ? this.mente.planos.alvo(s.c) : null; // fogo cruzado: a companhia combinou em quem atirar
    const R = this.rng, X = s.x, Z = s.z, now = this.t, poupa = s.ammo <= 8, cruza = alvo ? 45 : 0, perto = Math.min(1, sight), dentro = (300 * perto - 0.01) ** 2; let corte = Infinity, pulos = 0; // pulos: sorteios de quem, nem com a melhor sorte, entraria entre os dois; só gastam o número
    for (const e of this.vivos[1 - s.side]) {
      const st = e.st, down = st === "down"; if (down ? poupa || !aimable(e) : st !== "ok" && st !== "rout") continue;
      const dx = e.x - X, dz = e.z - Z, r2 = dx * dx + dz * dz; if (r2 > corte && r2 < dentro && !down) { pulos++; continue; }
      const d = hypot(dx, dz), lim = down ? 110 : 300; if (d > lim * perto && d > lim * (now - e.fireT < 4 ? 1 : sight)) continue;
      const pen = down ? 80 : st === "rout" ? 40 : e.porter ? 30 : e.medic ? 45 : 0, cruz = e.c === alvo ? 45 : 0; if (d + pen - cruz >= d1 + 1e-6) { pulos++; continue; }
      if (pulos) { R.pula(pulos); pulos = 0; }
      const k = d + R.next() * 28 + pen + (now - e.spotT > 5 ? 25 : 0) - cruz;
      if (k < d0) { b1 = b0; d1 = d0; b0 = e; d0 = k; } else if (k < d1) { b1 = e; d1 = k; } else continue; corte = (d1 + cruza + 1e-3) ** 2;
    }
    if (pulos) R.pula(pulos);
    if (s.target && !aimable(s.target)) s.target = null;
    let best: Soldier | null = null, bs = 0.02, v = 0, v0 = 0; const b2 = s.target, meu = s.c.trench?.dois && s.c.dug && !s.c.moving && s.station >= 0 && !s.back ? this.frente(s) : null; // cada fileira cuida primeiro do seu lado
    for (let i = 0; i < 3; i++) {
      const e = i ? (i > 1 ? b2 : b1) : b0; if (!e) continue;
      const d = hypot(e.x - s.x, e.z - s.z); if (i < 2 || e !== b1) v = i > 1 && e === b0 ? v0 : t.vis(s.x, s.z, y, e.x, e.z, t.at(e.x, e.z), tall(e)); if (!i) v0 = v; // o alvo de antes costuma ser um dos dois: a visada já está feita
      if (v * (e.v > 0.3 ? 1.6 : 1.2) > 0.06 + (d / 300) * 0.35 || (this.t - e.fireT < 2 && v > 0.03)) { e.spotT = this.t; N?.avista(s, e); }
      if (v > 0.03 && d < lim && (N ? N.viu(s, e, 5) || N.cre(s, e) : this.t - e.spotT < 5)) { const vira = meu !== null && Math.cos(Math.atan2(e.x - s.x, e.z - s.z) - meu) < 0 ? 0.3 : 1, q = vira * (e.st === "down" ? Math.max(0.021, (v / (30 + d)) * 6) : (v / (30 + d)) * 30 * (e.c === alvo ? 1.6 : 1) + (e === s.target ? 0.05 : 0)); if (q > bs) { bs = q; best = e; } }
    }
    s.target = best;
  }

  private think(s: Soldier) {
    const c = s.c, o = c.order, r = this.rng, A = arm(s.c);
    if (s.mor < 13 && s.rank !== 1) {
      s.st = "rout"; s.act = "idle"; s.pose = 0; s.foe = null; this.dropHelp(s);
      this.near(s.x, s.z, 6, (q) => { if (q.side === s.side && q !== s) q.mor -= 2.5; });
      return this.thinkRout(s);
    }
    if (c.cav && c.up && !s.up && c.cd > 14 && this.cav.fetch(s)) { s.foe = null; return; }
    if (c.band) return this.band.think(s);
    if (!s.up) this.look(s); s.low = false;

    // inimigo ao alcance da baioneta; prefere o que tem menos gente em cima, o que naturalmente o cerca
    const charge = o.k === "charge" && (s.rank !== 1 || c.active < 5), reach = s.rank === 1 || (c.trench && !c.moving) ? 3 : charge ? 16 : 3.5 + s.brave * 5 * (o.k === "retreat" ? 0 : 1);
    const tr = c.trench ?? c.route?.t ?? null, along = tr && s.brave > 0.3 && s.rank !== 1 && this.ter.onTrench(tr, s.x, s.z) ? 11 : 0; // dentro da vala, vai ao encontro de quem a invade
    let foe: Soldier | null = null, fs = 1e9;
    this.near(s.x, s.z, Math.max(reach, along), (q, d) => {
      if (d > reach && (q.side === s.side || !this.ter.onTrench(tr!, q.x, q.z))) return;
      if (q.side === s.side || (q.st !== "ok" && q.st !== "rout")) return;
      const k = d + (q.medic && !q.porter ? 4 : 0) + q.attackers * 2.2 + (q.st === "rout" ? 7 : 0); if (q.st === "rout" && d > 5) return; if (k < fs) { fs = k; foe = q; }
    });
    const gunners = charge ? this.art.at(o.x, o.z, s.side)?.crew.filter((q) => q.st === "ok" && q.gun) : null; if (gunners?.length && (!foe || s.up)) foe = gunners.sort((a, b) => a.attackers - b.attackers || hypot(a.x - s.x, a.z - s.z) - hypot(b.x - s.x, b.z - s.z))[0];
    if (charge && !foe) {
      const tc = o.tc && o.tc.active ? o.tc : null; let bd = 1e9;
      for (const e of this.known[s.side]) { if (e.st === "rout") continue; const d = hypot(e.x - s.x, e.z - s.z) + e.attackers * 5 + (tc && e.c !== tc ? 14 : 0); if (d < bd && d < (s.up ? 190 : 110)) { bd = d; foe = e; } }
    }
    if (foe) {
      const f = foe as Soldier, d = hypot(f.x - s.x, f.z - s.z);
      if (charge && d < (s.up ? 38 : 22)) f.mor -= (1 - f.brave) * 1.6 * this.mente.vida.susto(f) * (1 - this.band.fx.steel * f.c.music) * (f.c.trench ? 0.6 : 1) * (s.up ? (f.c.cur === "linha" ? 0.6 : 1.3) : 1); // o choque pesa antes do contato
      if (charge || s.mor > 30 || d < 2.4) {
        this.dropHelp(s);
        if (!s.up && s.load >= 1 && d < 9 && d > 2 && r.next() < 0.35) this.shoot(s, f);
        s.foe = f.st === "ok" || f.st === "rout" ? f : null; s.pose = 0; s.pace = charge ? 4.3 * this.mente.impeto(s) : 3.2; s.gx = f.x; s.gz = f.z; return;
      }
    }
    s.foe = null; if (s.act === "rest" && s.rest <= 0) s.act = "idle";
    if (s.up && (!charge || s.rank === 1)) return this.cav.sit(s);
    // inimigo caído a seus pés: às vezes a baioneta termina o serviço
    if (s.fin && (s.fin.st !== "down" || s.fin.lift > 0.05 || hypot(s.fin.x - s.x, s.fin.z - s.z) > 3.2)) { s.fin = null; if (s.act === "finish") s.act = "idle"; }
    if (!s.up && !s.fin && !s.help && s.rank !== 1 && s.sup < 0.5 && r.next() < 0.16) this.near(s.x, s.z, 2.4, (q) => { if (!s.fin && q.side !== s.side && q.st === "down" && q.lift < 0.05) s.fin = q; });
    if (s.fin) {
      const f = s.fin, d = hypot(f.x - s.x, f.z - s.z) || 1; s.pose = 0; if (s.act === "finish") return;
      if (d < 1.45) { s.act = "finish"; s.workT = 1.2; s.gx = s.x; s.gz = s.z; } else { s.pace = 2; s.gx = f.x + ((s.x - f.x) / d) * 0.75; s.gz = f.z + ((s.z - f.z) / d) * 0.75; }
      return;
    }
    if (o.k === "charge" && s.rank === 1) { s.pose = 0; s.pace = 3.4; const a = Math.atan2(c.tx - c.cx, c.tz - c.cz); s.gx = c.cx - Math.sin(a) * 6; s.gz = c.cz - Math.cos(a) * 6; return; } // o capitão conduz logo atrás
    if (charge) { s.pose = 0; s.pace = 3.6 * this.mente.impeto(s); s.gx = o.x + s.ox; s.gz = o.z + s.oz; return; }

    if (s === c.cap && c.rallyT > this.t) { const [x, z] = this.slot(s); s.pose = 0; s.pace = 2.2; s.act = "idle"; s.gx = x; s.gz = z; return; } // chama de pé, à vista de todos

    // colado ao chão
    if (s.sup > 0.78 && !c.trench && !emLanco(s, this.t)) { this.dropHelp(s); s.pose = 2; s.act = s.load < 1 && s.ammo > 0 ? "load" : "cower"; s.gx = s.x; s.gz = s.z; if (r.next() < 0.75) return; }
    if (s.help) return this.rescue(s);
    if (c.trench) this.parede.cuida(s); if (!c.moving && this.resupply(s)) return;
    if (s.away) { const [x, z] = this.slot(s); if (hypot(x - s.x, z - s.z) > 9) { this.via(s, x, z); s.pace = this.repouso.vem(s.c) ? 3.9 : 2.5; s.low = this.baixo(s); s.pose = s.low ? 1 : 0; return; } s.away = false; }
    const [sx, sz] = this.wild.alight && !c.moving ? this.medo.lugar(s, ...this.slot(s)) : this.slot(s), contact = c.cd < 230 && !c.moving, settle = !c.moving && !contact && o.k === "hold" && c.role !== "reserva" && c.cur !== "coluna" && this.t - c.orderT > 6;

    if (contact && s.sup < 0.45 && s.brave > 0.4 && s.rank === 0 && c.cd > 18 && r.next() < 0.35) {
      let w: Soldier | null = null, wd = 16;
      this.near(s.x, s.z, 16, (q, d) => { if (q.side === s.side && q.st === "down" && !q.helper && !q.carrier && !q.stab && !q.anda && d < wd) { wd = d; w = q; } });
      if (w && c.men.filter((q) => q.help).length < 2) { s.help = w; (w as Soldier).helper = s; s.act = "idle"; return this.rescue(s); }
    }

    if (this.wild.alight && s.sup < 0.6 && s.brave > 0.25 && !s.up && !s.foe) { // ferido com o fogo por perto: alguém vai tirá-lo dali, mesmo já tratado
      let w: Soldier | null = null, wd = 18; this.near(s.x, s.z, 18, (q, d) => { if (q.side === s.side && q.st === "down" && !q.helper && q.lift < 0.05 && !(q as { anda?: number }).anda && d < wd && !(q.carrier && hypot(q.carrier.a.x - q.x, q.carrier.a.z - q.z) < 10) && this.wild.warmth(q.x, q.z) < 0.6 && this.wild.perigo(q.x, q.z) > 0.25) { wd = d; w = q; } });
      if (w && c.men.filter((q) => q.help).length < 3) { s.help = w; (w as Soldier).helper = s; s.act = "idle"; s.rest = 0; return this.rescue(s); }
    }

    // posição: vaga da formação, ajustada à cobertura que o terreno oferece
    if (c.moving) {
      const lag = hypot(sx - s.x, sz - s.z);
      s.gx = sx; s.gz = sz; s.cvx = NaN; s.low = c.cur === "fila" && this.baixo(s); s.pose = s.low ? 1 : 0;
      if (c.direct) { // quem vai mais longe aperta o passo: chegam juntos
        s.pace = (o.k === "retreat" || (o.k === "attack" && c.cd < 170) || c.sup > 0.25 ? 3.2 : 2) * clamp(lag / Math.max(c.lag, 3), 0.8, 1.3); if (s.load < 1 && s.ammo > 0 && lag < 0.5) s.act = "load"; return;
      }
      const cv = hypot(c.vx, c.vz);
      { // segue a guia sem parar: mira um pouco à frente da vaga, pelo caminho, e acerta o passo pelo quanto está atrás ou adiante dela
        const [hx, hz] = fwd(c.h), [qx, qz] = this.slot(s, 1.2), ql = hypot(qx - sx, qz - sz), ux = ql > 0.3 ? (qx - sx) / ql : hx, uz = ql > 0.3 ? (qz - sz) / ql : hz, e = (sx - s.x) * ux + (sz - s.z) * uz, side = Math.abs((sx - s.x) * uz - (sz - s.z) * ux);
        if (e < -1 && side < 2 - e) { s.gx = s.x; s.gz = s.z; s.pace = 1; if (s.load < 1 && s.ammo > 0) s.act = "load"; return; } // adiante da vaga: espera a coluna passar, não anda para trás
        if (cv > 0.3 && !s.up) { [s.gx, s.gz] = this.slot(s, this.lead(c)); s.follow = true; const want = clamp(cv + e * 0.9 + side * 0.3, cv * 0.45, cv + 1.6); s.pace = s.up ? (want < 4.37 ? want / 1.9 : want / 2.1) : want; } // a cavalo, o passo vira andadura (gait): converte de volta
        else s.pace = (o.k === "retreat" || (o.k === "attack" && c.cd < 170) || c.sup > 0.25 ? 3.1 : 1.8) + Math.min(1.4, lag * 0.25);
      }
      if (s.load < 1 && s.ammo > 0 && lag < 0.5) s.act = "load";
      return;
    }
    if (this.resting(s, sx, sz)) return;
    const rombo = c.trench ? this.parede.estado(s) : 0; if (c.trench && o.k !== "attack" && this.parede.conserta(s)) { s.low = false; if (s.act !== "dig") s.pose = 0; return; }
    if (c.trench && s.station >= 0) { s.gx = sx; s.gz = sz; s.pace = rombo && s.sup > 0.05 ? 3 : 2.4; }
    else if (contact || settle) {
      s.coverT -= 0.5; if (this.wild.alight && this.wild.receio(s.cvx, s.cvz) > this.medo.tol(s)) s.cvx = NaN;
      if (s.coverT <= 0 || Number.isNaN(s.cvx)) { s.coverT = settle ? r.range(15, 30) : r.range(2.5, 6) / (1 + s.sup * 2); this.findCover(s, sx, sz, settle ? 4 : c.cur === "linha" && c.stage !== "fight" ? (c.sup > 0.08 ? 7 : 4.5) : 9); }
      s.gx = s.cvx; s.gz = s.cvz;
      if (s.peek && contact && s.load >= 1 && s.sup < 0.6 && Math.exp(-c.cd / A.fall) * A.p0 > 0.006) { // arma pronta: sai de lado, atira e volta para trás do tronco
        if (this.t > s.peekT + 4) s.peekT = this.t + 6; // seis segundos para achar alvo; sem nada, some e tenta pelo outro lado
        if (this.t < s.peekT) { const a = Math.atan2(c.tx - s.cvx, c.tz - s.cvz); s.gx += Math.cos(a) * s.peek * 1.2; s.gz -= Math.sin(a) * s.peek * 1.2; s.coverT = Math.max(s.coverT, 1); if (this.t > s.peekT - 0.5 && !s.target) { s.peek = -s.peek; s.peekT = this.t; } }
      } else s.peekT = -9;
      s.pace = c.stage === "fight" || c.sup > 0.15 ? 3.4 : 2;
    } else { s.gx = sx; s.gz = sz; s.pace = 1.8; s.cvx = NaN; }

    const work = c.trench && s.station >= 0 && o.k !== "attack" && !c.trench.feita && this.ter.done(c.trench) < 1 || c.trench?.raze ? c.trench : null, safe = !!work && this.screened(c);
    const dig = !!work && s.sup < (c.eng || safe ? 0.65 : 0.45) && c.cd > (safe ? 22 : c.eng ? 45 : 60) && (c.eng || safe || c.cd > 150 || s.id % 2 === 0); // sob vista do inimigo, metade da infantaria cava e metade cobre
    if (work && dig) {
      if (s.station < 0 || (!todo(work, work.st[s.station]) && !todo(work, work.st[s.station ^ 1]))) { // acabou a sua parte: vai à vaga por fazer com menos gente
        let k = -1, bd = 1e9; work.st.forEach((q, i) => { if (!todo(work, q)) return; let n = 0; for (const m of c.men) if (m !== s && m.st === "ok" && (m.station === i || (m.station ^ 1) === i)) n++; if (n > 2) return; const d = hypot(q.x - s.x, q.z - s.z) + n * 9; if (d < bd) { bd = d; k = i; } });
        if (k >= 0) s.station = k;
      }
      const q = work.st[s.station]; if (q && (todo(work, q) || todo(work, work.st[s.station ^ 1]))) {
        if (hypot(q.x - s.x, q.z - s.z) < 2) { s.gx = s.x; s.gz = s.z; s.act = "dig"; s.pose = 0; return; } // ao alcance da pá: não disputa o centro da vaga
        s.gx = q.x + (s.seed - 0.5) * 0.8; s.gz = q.z + (s.seed - 0.5) * 0.8;
      }
    }
    if (hypot(s.gx - s.x, s.gz - s.z) > 0.55) { s.low = !!c.trench && this.baixo(s); if (s.low) s.pose = 1; else if (s.sup < 0.6) s.pose = 0; return; }
    const line = c.cur === "linha", p = rombo === 3 ? 1 : rombo ? 0 : c.trench && s.station >= 0 && s.back < RESERVA ? c.trench.st[s.station].p : 0, ditch = p > 0.5, baixa = rombo === 1 || rombo === 2 ? this.parede.postura(s) : null; // no rombo, todo o corpo fica no fundo
    const bags = !!c.trench?.want && o.k !== "attack" && this.ter.done(c.trench) >= 1;
    if (bags && s.sup < 0.45 && c.cd > 60 && (c.cd > 150 || s.station % 2 === 0)) { s.act = "bag"; s.pose = 0; return; }
    if (s.load < 1 && s.ammo > 0) { s.act = "load"; s.pose = baixa ? s.pose : ditch ? 1 : contact && s.cover > 0.5 ? s.hide : s.sup > 0.4 && !line ? 2 : line && s.sup < 0.2 && s.oz < 0 ? 0 : 1; return; }
    if (ditch && s.sup > 0.5 && r.next() < 0.65) { s.act = "idle"; s.pose = 1; return; } // abaixa a cabeça até o fogo aliviar
    if (s.target && s.load >= 1 && (s.rank === 0 || c.cd < 60)) {
      const t = s.target, ty = this.ter.at(t.x, t.z), sy = this.ter.at(s.x, s.z), calma = this.mente.paciencia(s), opts: (0 | 1 | 2)[] = baixa ?? (ditch ? [0] : line ? (s.oz < 0 ? [0] : [1, 0]) : s.sup > 0.3 ? [2, 1, 0] : [1, 0]);
      const worth = Math.exp(-hypot(t.x - s.x, t.z - s.z) / A.fall) * A.p0 > 0.008 * (0.5 + calma);
      for (const q of worth ? opts : []) if (this.ter.vis(s.x, s.z, sy + EYE[q], t.x, t.z, ty, tall(t)) > 0.03) {
        s.pose = q;
        if (!this.clear(s, t)) { s.coverT = 0; s.ox = clamp(s.ox + (r.next() - 0.5) * 1.6, s.home - 1.8, s.home + 1.8); s.act = "idle"; return; }
        if (s.act !== "aim") { s.act = "aim"; s.aimT = r.range(0.8, 2.6) * (0.7 + 0.6 * calma) * (this.mente.on.planos ? this.mente.planos.pressa(c) : 1); }
        return;
      }
    }
    s.act = "idle"; if (!baixa) s.pose = ditch ? 1 : contact && (c.cd < 160 || s.sup > 0.1) ? (s.cover > 0.5 ? s.hide : s.sup > 0.5 && !ditch ? 2 : 1) : 0;
  }

  /** Patrona vazia (ou baixa, em hora calma): vai à caixa mais próxima. No máximo um quarto da companhia por vez. */
  private resupply(s: Soldier): boolean {
    const c = s.c, sp = this.supply[s.side], o = c.order;
    if (!s.box) {
      const wait = sp.expects(c) && this.t - s.dry < 40, empty = s.ammo <= 0 && !wait; if (s.rank === 1 || o.k === "charge" || o.k === "retreat" || s.sup > 0.5 || c.cd < 25 || !(empty || (s.ammo <= 4 && s.ammo > 0 && !sp.expects(c) && c.cd > 60 && s.sup < 0.2))) return false;
      let n = 0; for (const q of c.men) if (q.st === "ok" && q.box) n++; if (n >= Math.max(2, c.active * 0.25)) return false;
      s.box = sp.source(s.x, s.z, empty); if (!s.box) return false; s.away = true; s.rest = 0; s.act = "idle";
    }
    const b = s.box; if (b.n <= 0) { s.box = null; return false; }
    if (s.act === "take") { if (s.workT <= 0) { const k = Math.min(AMMO - s.ammo, b.n); s.ammo += k; if (b !== sp.depot) { b.n -= k; sp.version++; } s.box = null; s.act = "idle"; } return true; }
    const d = Supply.follow(this, s, b, 30); if (d <= 30) this.via(s, b.x, b.z); s.low = this.baixo(s); s.pose = s.low ? 1 : 0; s.pace = 3;
    if (d < 1.6) { s.act = "take"; s.workT = 2.5; s.gx = s.x; s.gz = s.z; s.pose = 1; }
    return true;
  }
  /** De vez em quando alguém senta no fundo da vala: fuma, cochila ou fica em choque. Sob fogo, levanta na hora. */
  private resting(s: Soldier, sx: number, sz: number): boolean {
    const c = s.c, t = c.trench, r = this.rng; if (!t || this.parede.estado(s) || s.station < 0 || s.back > RESERVA || s.rank) { s.rest = 0; return false; }
    const attacked = s.sup > 0.07 || c.sup > 0.14 || c.cd < 60 || this.t - s.hitT < 6 || t.want || t.st[s.station].p < 1 || (c.order.k !== "hold" && c.order.k !== "entrench");
    if (s.rest > 0) { if (attacked || this.t > s.rest || (s.mood === 2 && !this.repouso.calmo(s))) { s.rest = 0; if (s.act === "rest") s.act = "idle"; return false; } }
    else {
      const calm = c.cd > 200, shaken = s.mor < 55; if (attacked || (s.load < 1 && s.ammo > 0) || s.act === "aim" || r.next() > (calm ? 0.014 : shaken ? 0.01 : 0.004)) return false;
      let n = 0; for (const q of c.men) if (q.st === "ok" && q.rest > 0) n++; if (n >= c.active * (calm ? 0.25 : 0.12)) return false;
      s.rest = this.t + r.range(14, 40); s.mood = shaken && r.next() < 0.7 ? 1 : r.next() < 0.6 || !this.repouso.calmo(s) ? 0 : 2; // com perigo, ninguém cochila
    }
    const f = this.frente(s); s.gx = sx + Math.sin(f) * 0.65; s.gz = sz + Math.cos(f) * 0.65; s.pace = 1.4; s.low = true; s.pose = 1; s.mor += 0.12;
    if (hypot(s.gx - s.x, s.gz - s.z) < 0.56) { s.act = "rest"; s.gx = s.x; s.gz = s.z; }
    return true;
  }

  private findCover(s: Soldier, sx: number, sz: number, R: number) {
    const c = s.c, r = this.rng, T = this.ter, eyes = this.eyes(c), tol = this.wild.alight ? this.medo.tol(s) : 9; let best = 1e9, bx = sx, bz = sz;
    const tr = (x: number, z: number, stay = 0) => {
      x = clamp(x, 2, W - 2); z = clamp(z, 2, D - 2);
      const i = T.idx(x, z); if (T.H[i] < -0.5 || T.cov[i] > 0.7 || (tol < 9 && this.wild.receio(x, z) > tol)) return;
      const longe = hypot(x - sx, z - sz) * (R < 3 ? 0.25 : 0.07); if (longe - stay >= best + 1e-9) return; // as outras parcelas só somam
      const lo = this.exposed(eyes, x, z, 1.15) + (T.H[i] < -0.1 ? 0.12 : 0); if (lo * 2.6 + longe - stay >= best + 1e-9) return;
      const t = eyes[0], hi = t ? T.vis(x, z, T.at(x, z) + 1.55, t.x, t.z, T.at(t.x, t.z), 1.5) : 1;
      let v = lo * 2.6 + (hi < 0.04 ? 0.9 : 0) + longe - stay; if (v >= best) return;
      this.near(x, z, 1.1, (o) => { if (o !== s && o.st === "ok" && o.side === s.side && (o.c === c || o.c.orderT <= c.orderT)) v += 0.7; }); // quem chegou depois não tira ninguém do abrigo
      for (const o of c.men) if (o !== s && o.st === "ok" && Math.abs(o.cvx - x) < 1.1 && Math.abs(o.cvz - z) < 1.1) v += 1; // lugar já escolhido por um camarada
      if (v < best) { best = v; bx = x; bz = z; }
    };
    if (hypot(s.x - sx, s.z - sz) < R * 1.5) tr(s.x, s.z, hypot(s.x - s.cvx, s.z - s.cvz) < 0.6 ? (R <= 4 ? 1.2 : 0.5) : 0.18); // já assentado: só troca de lugar por um abrigo bem melhor; parado sem combate, quase nunca
    tr(sx, sz);
    T.coversNear(sx, sz, R + 1.5, (q) => { // atrás de tronco, cupim, carroça: o lado oposto ao fogo
      for (const e of eyes.slice(0, 2)) { const d = hypot(q.x - e.x, q.z - e.z) || 1, k = q.h > 1.3 ? 1.15 : 1.25; tr(q.x + ((q.x - e.x) / d) * k, q.z + ((q.z - e.z) / d) * k, 0.3); }
    });
    for (const t of T.trenches) { if (t.kind > 1) continue; // trincheira por perto é sempre candidata
      const m = t.st[t.st.length >> 1]; if (hypot(m.x - sx, m.z - sz) > 34) continue;
      for (let i = (s.id % 3); i < t.st.length; i += 3) { const q = t.st[i]; if (q.p > 0.5 && !q.rota && hypot(q.x - sx, q.z - sz) < (R < 3 ? 8 : 20)) tr(q.x, q.z, 0.6); }
    }
    for (let k = 0; k < (R > 3 ? 8 : 3); k++) { const a = r.range(0, 6.283), q = R * Math.sqrt(r.next()); tr(sx + Math.cos(a) * q, sz + Math.sin(a) * q); }
    s.cvx = bx; s.cvz = bz; const e = eyes[0], a = Math.atan2(e.x - bx, e.z - bz), tall = (q: number) => T.cov[T.idx(bx + Math.sin(a) * q, bz + Math.cos(a) * q)] > 1.25;
    s.peek = 0; s.hide = this.exposed(eyes, bx, bz, 1.15) > 0.18 && this.exposed(eyes, bx, bz, 0.5) < 0.12 ? 2 : 1;
    if (tall(1) || tall(1.4)) { // cobertura mais alta que ele: escolhe o lado livre para espiar
      const free = (k: number) => { const x = bx + Math.cos(a) * k * 1.05, z = bz - Math.sin(a) * k * 1.05; let v = T.cov[T.idx(x, z)] > 0.7 ? 2 : 0; if (T.cov[T.idx(x + Math.sin(a) * 1.2, z + Math.cos(a) * 1.2)] > 1) v++; this.near(x, z, 0.9, (o) => { if (o !== s && o.st === "ok") v += 0.5; }); return v; };
      s.peek = free(1) + (s.seed < 0.5 ? 0.1 : 0) <= free(-1) ? 1 : -1;
    }
  }

  /** Vai até o camarada caído, leva-o para o melhor abrigo e estanca o ferimento. */
  private rescue(s: Soldier) {
    const h = s.help!; if (h.st !== "down" || (s.sup > 0.7 && s.act !== "drag")) return this.dropHelp(s);
    if (s.act === "treat" && this.wild.perigo(s.x, s.z) > 0.35) s.act = "idle"; // o fogo veio atrás: leva-o para mais longe
    if (s.act === "treat") { s.pose = 1; s.gx = s.x; s.gz = s.z; return; }
    const treat = () => { s.act = "treat"; s.workT = h.stab ? 1.2 : 7; s.gx = s.x; s.gz = s.z; s.pose = 1; };
    if (s.act === "drag") {
      const left = hypot(s.cvx - s.x, s.cvz - s.z); if (left < 0.8 || Number.isNaN(s.cvx)) { const q = this.wild.perigo(s.x, s.z) > 0.05 ? this.refuge(s) : null; if (!q) { treat(); return; } s.cvx = q.x; s.cvz = q.z; }
      s.coverT -= 0.45; if (s.coverT <= 0) { s.coverT = 4; if (this.wild.perigo(s.cvx, s.cvz) > 0.05 || (left > 3 && this.exposed(this.eyes(s.c), s.cvx, s.cvz, 0.6) > 0.3)) { const q = this.refuge(s); if (q) { s.cvx = q.x; s.cvz = q.z; } } } // o abrigo deixou de ser abrigo: escolhe outro
      this.via(s, s.cvx, s.cvz); s.pace = this.wild.perigo(s.x, s.z) > 0 ? 1.9 : 1.4; return;
    }
    s.pose = 0; s.pace = 3.6; this.via(s, h.x, h.z);
    if (hypot(h.x - s.x, h.z - s.z) < 1.4) { const q = this.refuge(s); if (!q) treat(); else { s.act = "drag"; s.pace = 1.4; s.cvx = q.x; s.cvz = q.z; s.coverT = 4; this.via(s, q.x, q.z); } }
  }
  /** Onde deixar o ferido: fora das vistas, de preferência numa vala, sem passar pelo fogo e nunca na direção do inimigo. Nulo: ali mesmo está bom. */
  private refuge(s: Soldier): { x: number; z: number } | null {
    const c = s.c, T = this.ter, eyes = this.eyes(c), e0 = eyes[0], H = HOSPITAL[s.side]; const F = this.wild, fogo = F.perigo(s.x, s.z) > 0.05; if (!fogo && c.cd > 230 && c.sup < 0.03) return null;
    const D0 = hypot(e0.x - s.x, e0.z - s.z) || 1, fx = (e0.x - s.x) / D0, fz = (e0.z - s.z) / D0, h0 = hypot(H.x - s.x, H.z - s.z);
    const score = (x: number, z: number) => {
      const d = hypot(x - s.x, z - s.z), i = T.idx(x, z); if (T.H[i] < 0.05 || T.cov[i] > 0.7) return 1e9;
      let way = 0; if (d > 3) for (const k of [0.35, 0.7]) way += this.exposed(eyes, s.x + (x - s.x) * k, s.z + (z - s.z) * k, 1.15) / 2;
      let v = this.exposed(eyes, x, z, 0.6) * 3 + way * 0.7 * Math.min(1, d / 10) + d * 0.03 + Math.max(0, (x - s.x) * fx + (z - s.z) * fz) * 0.09 + (hypot(H.x - x, H.z - z) - h0) * 0.012;
      if (F.alight) { v += F.perigo(x, z) * 6; if (d > 1.5) for (const k of [0.25, 0.5, 0.75]) v += Math.max(0, F.warmth(s.x + (x - s.x) * k, s.z + (z - s.z) * k) - F.warmth(s.x, s.z) * (1 - k)) * 4; } // longe das chamas, e sem atravessá-las
      for (const q of this.known[s.side]) if (hypot(q.x - x, q.z - z) < 14) v += 0.5;
      this.near(x, z, 1.1, (o) => { if (o !== s && o !== s.help && o.side === s.side) v += 0.35; }); return v;
    };
    let best = score(s.x, s.z) - 0.15, r: { x: number; z: number } | null = null; const tr = (x: number, z: number, b = 0) => { x = clamp(x, 3, W - 3); z = clamp(z, 3, D - 3); const v = score(x, z) - b; if (v < best) { best = v; r = { x, z }; } };
    for (const t of T.trenches) if (t.kind < 2) for (let i = 0; i < t.st.length; i += 2) { const q = t.st[i]; if (q.p > 0.8 && !q.rota && hypot(q.x - s.x, q.z - s.z) < 28) tr(q.x - Math.sin(t.face) * 0.4, q.z - Math.cos(t.face) * 0.4, 0.25); }
    T.coversNear(s.x, s.z, 14, (q) => { const d = hypot(q.x - e0.x, q.z - e0.z) || 1; tr(q.x + ((q.x - e0.x) / d) * 1.5, q.z + ((q.z - e0.z) / d) * 1.5, 0.1); });
    for (let k = 0; k < (fogo ? 36 : 24); k++) { const a = (k / 12) * Math.PI * 2, q = k < 12 ? 6 : k < 24 ? 13 : 19; tr(s.x + Math.sin(a) * q, s.z + Math.cos(a) * q); }
    return r;
  }

  private thinkRout(s: Soldier) {
    let e = 0, f = 0, nd = 1e9, ex = 0, ez = 0;
    this.near(s.x, s.z, 12, (q, d) => { if (q.st !== "ok" || q.medic) return; if (q.side === s.side) f++; else if (d < 9) e++; });
    for (const q of this.known[s.side]) { const d = hypot(q.x - s.x, q.z - s.z); if (d < nd) { nd = d; ex = q.x; ez = q.z; } }
    if (e >= 3 && f < 2 && this.rng.next() < (s.side ? 0.05 : 0.14)) { s.st = "sur"; s.pose = 1; s.act = "idle"; return; }
    let cap: Soldier | null = null, cd = 100; for (const c of this.cos) if (c.side === s.side && c.cap && c.cap.st === "ok" && c.rallyT > this.t) { const d = hypot(c.cap.x - s.x, c.cap.z - s.z) + (c === s.c ? 0 : 30); if (d < cd) { cd = d; cap = c.cap; } }
    const home = s.side === 0 ? D - 6 : 6; let dx = 0, dz = Math.sign(home - s.z); if (cap && nd > 25) { const d = hypot(cap.x - s.x, cap.z - s.z) || 1; dx = ((cap.x - s.x) / d) * 1.6; dz = ((cap.z - s.z) / d) * 1.6; s.mor += d < 16 ? 4.5 : 1.2; } // corre para quem chama
    if (nd < (cap ? 35 : 60)) { dx += ((s.x - ex) / (nd + 0.1)) * 1.1; dz += ((s.z - ez) / (nd + 0.1)) * 1.1; }
    const L = hypot(dx, dz) || 1; s.pose = 0; s.act = "idle"; s.pace = nd < 100 ? 4 : 2.4;
    s.gx = clamp(s.x + (dx / L) * 12, 2, W - 2); s.gz = clamp(s.z + (dz / L) * 12, 2, D - 2);
    if (nd > 85) s.mor += 2.2; s.mor += 2.5 * this.band.at(s.x, s.z, s.side); // a música chama de volta quem foge
    if (s.mor > 42) {
      const c = s.c; s.st = "ok"; s.gx = s.x; s.gz = s.z; c.layoutN = -1;
      if (!c.active) { c.cx = c.gx = s.x; c.cz = c.gz = s.z; c.active = 1; c.queue = []; this.order(c, "hold", s.x, s.z, { face: s.side ? 0 : Math.PI }); } // a companhia tinha se desfeito: forma-se onde o primeiro parou
      return;
    }
    if (Math.abs(s.z - home) < 5) s.st = "gone";
  }

  private baixo(s: Soldier) { return this.below(s) || this.parede.curva(s); }
  below(s: Soldier) { return this.ter.dig[this.ter.idx(s.x, s.z)] < -0.4; }
  private dugIn(s: Soldier) { const t = s.c.trench; return !!t && s.station >= 0 && !s.c.moving && !this.parede.estado(s) && t.st[s.station].p > 0.5 && hypot(t.st[s.station].x - s.x, t.st[s.station].z - s.z) < 1.3; }
  private clear(s: Soldier, t: Soldier) {
    const d = hypot(t.x - s.x, t.z - s.z) || 1, ux = (t.x - s.x) / d, uz = (t.z - s.z) / d; let ok = true;
    this.near(s.x + ux * 5, s.z + uz * 5, 4.5, (o) => {
      if (!ok || o === s || o.side !== s.side || o.pose > 0 || o.st === "down" || o.st === "evac") return;
      const a = (o.x - s.x) * ux + (o.z - s.z) * uz; if (a > 1.7 && a < d - 1 && Math.abs((o.x - s.x) * uz - (o.z - s.z) * ux) < 0.42) ok = false;
    });
    return ok;
  }

  private shoot(s: Soldier, t: Soldier) {
    const A = arm(s.c), T = this.ter, r = this.rng, d = hypot(t.x - s.x, t.z - s.z), ty = T.at(t.x, t.z), y = T.at(s.x, s.z) + EYE[s.pose];
    const v = T.vis(s.x, s.z, y, t.x, t.z, ty, tall(t));
    s.load = 0; s.ammo--; if (s.ammo <= 0) s.dry = this.t; s.act = "idle"; s.fireT = this.t; s.thinkT = Math.max(s.thinkT, 0.5);
    if (this.mente.on.noticia) this.mente.noticia.estampido(s.x, s.z);
    T.puff(s.x + Math.sin(s.face) * 2, s.z + Math.cos(s.face) * 2, 0.38);
    const p = (s.c.eng ? 0.6 : 1) * A.p0 * Math.exp(-d / A.fall) * v * s.skill * (0.6 + 0.4 * s.hp) * (1 - s.sup * 0.6) * vigor(s) * (0.65 + 0.35 * this.light) * (1 - s.fat * 0.35) * (this.dugIn(s) ? 1.35 : s.pose ? 1.15 : 1) * (t.v > 5 ? 0.55 : t.v > 2 ? 0.75 : 1) * (t.st === "down" ? (t.pose === 2 ? 0.4 : VOLTA.mira) : 1) * (0.92 + 0.16 * this.mente.paciencia(s)); // deitado, mal se vê
    const hit = r.next() < p, sp = 0.4 + d * 0.02, mx = s.x + Math.sin(s.face) * 1.2, mz = s.z + Math.cos(s.face) * 1.2, my = y - 0.08;
    const nx = t.x + (hit ? 0 : (r.next() - 0.5) * sp * 2), nz = t.z + (hit ? 0 : (r.next() - 0.5) * sp * 2);
    let stray: Soldier | null = null, ex = nx, ey = ty + tall(t) * 0.62, ez = nz, on: Surface = "corpo";
    const L = hypot(nx - mx, nz - mz) || 1, dx = (nx - mx) / L, dz = (nz - mz) / L;
    if (!hit) { // a bala segue até bater em alguma coisa: parapeito, tronco, água ou chão
      const aim = ty + r.range(-0.3 - d * 0.006, tall(t) + 0.4 + d * 0.02), k = (aim - my) / L; let q = 1; on = "terra"; ex = mx + dx * 330; ez = mz + dz * 330; ey = my + k * 330;
      for (; q < 330; q += 0.7) {
        const x = mx + dx * q, z = mz + dz * q, h = my + k * q - q * q * 0.00006; if (x < 1 || z < 1 || x > W - 1 || z > D - 1) { ex = x; ez = z; ey = h; break; }
        const i = T.idx(x, z), g = T.at(x, z), water = g < 0; if (h <= Math.max(g, 0)) { ex = x; ez = z; ey = Math.max(g, 0); on = water ? "agua" : "terra"; break; }
        if (q > 2 && T.cov[i] > 0 && h < g + T.cov[i]) { ex = x; ez = z; ey = h; on = "madeira"; break; }
        if (q > 4 && T.bags[i] > 0 && h < g + T.bags[i]) { ex = x; ez = z; ey = h; break; }
      }
      for (const e of this.lados[1 - s.side]) { // quem está de fato na trajetória é atingido, seja ou não o alvo
        if (!aimable(e)) continue;
        const a = (e.x - mx) * dx + (e.z - mz) * dz; if (a < 2 || a >= q || Math.abs((e.x - mx) * dz - (e.z - mz) * dx) > 0.27) continue;
        const h = my + k * a - a * a * 0.00006, g = T.at(e.x, e.z); if (h > g && h < g + tall(e)) { q = a; stray = e; ex = e.x; ez = e.z; ey = h; on = "corpo"; }
      }
    }
    const life = hypot(ex - mx, ez - mz) / BULLET;
    this.events.push({ k: "shot", s, x: mx, y: my, z: mz, tx: ex, ty: ey, tz: ez, life });
    this.bullets.push({ t: this.t + life, hit: hit ? t : stray, by: s, x: ex, y: ey, z: ez, nx, nz, dx, dz, on });
    if (d < 260) s.spotT = this.t; // o clarão e a fumaça denunciam o atirador
  }

  /** Ferida que não é de bala nem de baioneta: estilhaço, metralha, queimadura, tronco. `force` de 0 a 1. */
  maim(t: Soldier, by: Soldier | null, force: number, gun?: { x: number; z: number }): boolean { if (t.st === "down") { this.retirada.derruba(t); t.bleed -= 60 + force * 200; piora(t); if (gun && t.bleed <= 0) { t.st = "dead"; this.tear(t, force, gun); this.topple(t, gun, Math.max(0.05, force)); } return true; } if (t.st !== "ok" && t.st !== "rout") return false; this.wound(t, by, false, force, gun); return true; }
  /** Conta a quem desenha de onde veio o golpe que matou, para o corpo cair para o lado certo. `f`: 0 para bala e baioneta, até 1 para estouro. */
  private topple(t: Soldier, from: { x: number; z: number } | null, f: number) { const dx = from ? t.x - from.x : 0, dz = from ? t.z - from.z : 0, L = hypot(dx, dz) || 1; this.events.push({ k: "fall", id: t.id, dx: dx / L, dz: dz / L, f }); }
  /** O canhão arranca partes do corpo; quem sobrevive perde no máximo um membro. */
  private tear(t: Soldier, force: number, from: { x: number; z: number }) {
    const r = this.rng, dead = t.st === "dead", all = [1, 2, 4, 8, 16].filter((b) => !(t.gib & b) && (dead || b > 1)); let n = dead ? 1 + Math.floor(force * 2.6 + r.next() * 1.2) : 1, mask = 0;
    while (n-- > 0 && all.length) mask |= all.splice(r.int(all.length), 1)[0]; t.gib |= mask; const L = hypot(t.x - from.x, t.z - from.z) || 1;
    this.events.push({ k: "gib", id: t.id, mask, x: t.x, y: this.ter.at(t.x, t.z), z: t.z, dx: (t.x - from.x) / L, dz: (t.z - from.z) / L, force });
  }
  /** Bala em quem já estava caído: mata, ou o deixa sem forças para rastejar. */
  private again(t: Soldier, by: Soldier) {
    this.retirada.derruba(t); t.hitT = this.t; t.stab = false; t.bleed -= this.rng.range(90, 220); piora(t); this.events.push({ k: "hit", x: t.x, y: this.ter.at(t.x, t.z) + 0.3, z: t.z });
    if (t.bleed <= 0 || this.rng.next() < 0.5) { t.st = "dead"; by.kills++; for (const o of this.men) if (o.target === t) o.target = null; } else t.crawl = false;
  }
  wound(t: Soldier, by: Soldier | null, steel: boolean, force = 0, gun?: { x: number; z: number }) {
    if (t.st !== "ok" && t.st !== "rout") return;
    if (t.up && t.horse && this.rng.next() < (steel ? 0.4 : force ? 0.6 : 0.45)) { this.cav.hurt(t, this.rng.range(0.45, 1.1) + force); return; }
    const q = this.rng.next(); t.hitT = this.t; if (t.medic && !t.porter) this.med[t.side].struck(); this.events.push({ k: "hit", x: t.x, y: this.ter.at(t.x, t.z) + 1, z: t.z });
    // cabeça derruba sempre; tronco quase sempre; braço ou perna pedem mais tiros. Nunca passa de quatro.
    const head = q < (steel ? 0.06 : 0.12) + force * 0.4, trunk = q < 0.62, r = this.rng; t.hits++;
    const onde = head ? 1 : trunk ? tronco(r) : [2, 4, 8, 16][r.int(4)], arma = steel ? 1 : force || gun ? 2 : t.burn > 0.5 ? 3 : 0; t.hurt |= onde;
    t.hp -= head ? 2 : trunk ? r.range(0.8, 1.5) : r.range(0.3, 0.6) + force;
    if (t.hp > 0.02) { t.onde = onde; t.causa = arma; t.sup = Math.min(1, t.sup + 0.3); t.mor -= 8; return; }
    t.hp = 0.1; t.off = null; t.box = null; t.rest = 0; t.fin = null; t.low = false;
    this.dropHelp(t); t.foe = null; t.target = null; t.act = "idle"; t.v = 0; t.pose = 2; if (by && by.side !== t.side) by.kills++;
    if (head || r.next() < (trunk ? 0.4 : 0.12) + force * 0.25) t.st = "dead"; else t.st = "down";
    if (t.gun && !t.gunner) t.gun = null;
    if (gun && (t.st === "dead" || r.next() < 0.45)) this.tear(t, force, gun); if ((t.st as string) === "down") avalia(t, onde, arma, force, r);
    if ((t.st as string) === "dead") this.topple(t, gun ?? by, gun ? Math.max(0.05, force) : 0); else this.retirada.caiu(t, steel, force, head);
    this.near(t.x, t.z, 9, (o, d) => { if (o.side === t.side && o !== t) o.mor -= (1.25 - o.brave) * (1 - this.band.fx.nerve * o.c.music) * (t.rank ? 12 : steel ? 8 : 6) * (1 - d / 12) * this.mente.vida.susto(o); });
    this.mente.queda(t, by, steel);
    if (t.rank === 1) this.msg(t.side, `Cai o ${t === t.c.men[0] ? "capitão" : "sargento no comando"} d${art(t.c)} ${t.c.name} do ${t.c.b.short}`, t.x, t.z);
    for (const o of this.men) if (o.target === t) o.target = null;
  }
  counts(side: Side) {
    const r = { ok: 0, rout: 0, down: 0, dead: 0, sur: 0, evac: 0, gone: 0, /** Salvos que não voltam a combater. */ inval: 0 }; for (const s of this.men) if (s.side === side && !s.medic) r[s.st === "gone" && (s.gib || s.grav) ? "inval" : s.st]++; r.dead += this.fallen[side]; return r;
  }
}
