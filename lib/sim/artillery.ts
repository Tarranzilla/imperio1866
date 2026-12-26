// Artilharia. Brasil: La Hitte raiados, calibre 4. Paraguai: peças lisas do mesmo peso, menos certeiras.
// Um canhão pode ser quebrado, destruído, abandonado, encravado e guarnecido de novo, por quem chegar primeiro.
import type { Mapa } from "./terrain.ts";
import { Rng, angDiff, clamp, hypot } from "./rng.ts";
import { D, DEPOT, NC, ND, NW, W } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import { REPOUSO } from "./repouso.ts";
import { SHELLS, SHELL_LOT } from "./supply.ts";
import { CAIXA, COBERTO, COSTAS, EMPURRA, ERGUE, ESPERA, ESPIA, FOGO, GANCHO, PENDURA, RECARGA, ABRE, RITMO, TAMPA, T as TEMPO, duty, type Duty } from "./drill.ts";
import type { Chest, Company, Side, Soldier } from "./types.ts";

const G = 9.81, DRAG = 0.00045; // resistência do ar por metro, para 86 mm e 4 kg
/** Cargas de pólvora, em velocidade na boca: a plena atira tenso; as reduzidas passam por cima das cristas. */
export const CHARGES = [325, 190, 120, 80] as const;
/** O soquete tem sempre um lugar: na mão de `de`, no chão onde caiu, ou nos ganchos da flecha. `quem` o está pegando ou pendurando, há `t` segundos. */
export interface Vara { de: Soldier | null; quem: Soldier | null; t: number; x: number; z: number; f: number; chao: boolean; caida: number }
export const CREW = 5, GUN = { muzzle: 1.02, reach: 1.05, load: RECARGA, canister: 125, range: 440, near: 22, traverse: 0.2, walk: 0.9 } as const;
const EL = [-0.1, 0.42] as const; // limites do parafuso de elevação
/** Quem cobre a falta de cada função, na ordem de preferência. */
const COBRE = [[1, 2, 4, 3], [0, 3, 2, 4], [4, 3, 0, 1], [4, 1, 2, 0], [2, 3, 1, 0]];

/** Reparo da roda e do ouvido encravado, em segundos com a guarnição inteira. */
export const FIX = { wheel: 40, spike: 80 } as const;
export type Load = "auto" | "granada" | "metralha";
export interface Gun {
  id: number; no: number; side: Side; smooth: boolean; hp: number; wreck: boolean; fix: number; spiked: boolean; seizeT: number; // número dentro do seu lado; alma lisa; estado do reparo
  x: number; z: number; face: number; el: number; crew: Soldier[]; t: number; ready: boolean; rec: number; roll: number; cov: number; // `roll`: giro das rodas
  zone: { x: number; z: number; r: number } | null; // área onde deve atirar
  auto: boolean; load: Load; aim: { x: number; z: number; c: Company | null } | null; to: { x: number; z: number; flow: Mapa } | null; bias: number; fired: number; hits: number; status: string; fireT: number; thinkT: number; newT: number; sol: Shot | null; wait: number; newAim: number;
  box: Chest; cue: number; sinal: number; cheio: number; ergueu: number; coberto: number; pega: number; forca: number; miraT: number; vara: Vara; tp: number; took: boolean; turning: boolean; // caixa de granadas; segundos até o tiro (-1 sem ordem; parado em FOGO enquanto o braço do chefe está no alto); há quanto tempo ele o ergueu; o grupo mais cheio que viu; a hora em que ele o ergueu; há quanto tempo estão todos de ouvidos tapados; há quanto tempo os que empurram estão de mãos na peça, e quantos devem ser; quando fixou a pontaria; `t` do passo anterior; já tirou a granada da caixa; a conteira gira
}
export interface Shot { yaw: number; el: number; v: number; x: number; z: number; miss: number; time: number; top: number }
export interface Shell { id: number; x: number; y: number; z: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number; gun: Gun; by: Soldier; t: number; fuse: number; skips: number }

export class Artillery {
  guns: Gun[] = []; shells: Shell[] = []; booms = 0; private sim: Sim; private rng: Rng; private ids = 0; private pool: Soldier[];
  constructor(sim: Sim, pool: Soldier[], at: { x: number; z: number }[][], seed: number) {
    this.sim = sim; this.pool = pool; this.rng = new Rng(seed ^ 0x2b7e);
    at.flatMap((L, side) => L.map((p, no) => ({ p, no, side: side as Side }))).forEach(({ p, no, side }, i) => {
      const face = side ? 0 : Math.PI, crew = pool.filter((s) => s.side === side).slice(no * CREW, (no + 1) * CREW);
      const g: Gun = { id: i, no: no + 1, side, smooth: side === 1, hp: 1, wreck: false, fix: 0, spiked: false, seizeT: 0, x: p.x, z: p.z, face, el: 0.03, crew, t: GUN.load * 0.4 + i * 5, ready: false, rec: 0, roll: 0, cov: 0, zone: null, auto: true, load: "auto", aim: null, to: null, bias: 0, fired: 0, hits: 0, status: "Em posição", fireT: -99, thinkT: i * 0.5, newT: 0, sol: null, wait: 0, newAim: 0, box: null!, cue: -1, sinal: 0, cheio: 0, ergueu: -99, coberto: 0, pega: 0, forca: 3, miraT: -99, vara: { de: crew[0], quem: null, t: 0, x: 0, z: 0, f: 0, chao: false, caida: 0 }, tp: 0, took: false, turning: false }; g.tp = g.t; g.took = GUN.load - g.t > TEMPO.leva2;
      g.box = { id: -1 - i, side: side as Side, x: 0, z: 0, face, n: SHELLS, trench: null, flow: null!, was: 0, cap: SHELLS, lot: SHELL_LOT, st: "chao", t: 0, by: [], tampa: 0, antes: 0, agora: 0, quem: null, pega: 0, toque: -9 }; this.settle(g);
      this.guns.push(g); this.block(g, true); crew.forEach((s, k) => { const q = this.post(g, k); Object.assign(s, { st: "ok", gun: g, x: q.x, z: q.z, px: q.x, pz: q.z, gx: q.x, gz: q.z, face, pface: face }); });
    });
  }
  private block(g: Gun, on: boolean) { const T = this.sim.ter, i = T.idx(g.x, g.z); if (on) { g.cov = T.cov[i]; T.cov[i] = Math.max(T.cov[i], 0.9); } else T.cov[i] = g.cov; }
  /** Ponto do chão a partir do reparo: `a` à direita, `b` à frente. */
  private spot(g: Gun, a: number, b: number) { const s = Math.sin(g.face), c = Math.cos(g.face); return { x: g.x + c * a + s * b, z: g.z - s * a + c * b }; }
  post(g: Gun, k: number, q: Duty = ESPERA[k]) { const [a, b] = q.at, r = q.act === "push" || q.act === "staff" ? g.rec : 0, // só quem toca o reparo acompanha o recuo; os outros ficam onde estão
      s = Math.sin(g.face), c = Math.cos(g.face); return { x: g.x + c * a + s * (b - r), z: g.z - s * a + c * (b - r) }; }
  muzzle(g: Gun) { const T = this.sim.ter, r = GUN.reach * Math.cos(g.el); return { x: g.x + Math.sin(g.face) * r, y: T.at(g.x, g.z) + GUN.muzzle + Math.sin(g.el) * GUN.reach, z: g.z + Math.cos(g.face) * r }; }
  alive(g: Gun) { return g.crew.filter((s) => s.st === "ok" && s.gun === g && hypot(s.x - g.x, s.z - g.z) < 6).length; }
  /** Serventes vivos, contando os que ainda vêm a caminho. */
  hands(g: Gun) { return g.crew.filter((s) => s.st === "ok" && s.gun === g).length; }
  /** Canhão inimigo em serviço num ponto. */
  at(x: number, z: number, side: Side) { return this.guns.find((g) => g.side !== side && !g.wreck && hypot(g.x - x, g.z - z) < 9 && this.alive(g) > 0) ?? null; }

  // ---------- caixa de granadas ----------
  /** Caixas de um lado que podem receber granadas: assentadas junto de peça com gente, ou perdidas e à espera de outra. */
  chests(side: Side): Chest[] { return this.guns.filter((g) => g.side === side && !g.wreck && !g.to && g.box.st !== "leva" && this.hands(g) > 0).map((g) => g.box); }
  /** Assenta a caixa onde ela está, ou no lugar dela ao lado da peça, e recalcula o caminho dos carregadores. */
  private settle(g: Gun, here = false) { const b = g.box; if (!here) Object.assign(b, this.spot(g, ...CAIXA), { face: g.face }); b.by = []; b.t = 0; b.flow = this.sim.ter.mapa(b.x, b.z, g.side); }
  private lose(g: Gun) { g.box.n = 0; g.box.st = "sem"; g.box.tampa = 0; this.settle(g); }
  /** A caixa está assentada ao alcance de quem busca a carga. */
  private handy(g: Gun) { const b = g.box; return b.st === "chao" && !b.by.length && hypot(b.x - g.x, b.z - g.z) < 3.9; }
  /** Há quem vá precisar dela aberta: a guarnição, até tirar a granada, ou um carregador já ao lado. */
  private serve(g: Gun) { return this.busca(g) || this.visita(g); }
  private busca(g: Gun) { const t = GUN.load - g.t; return !g.ready && !g.to && !g.fix && !g.took && t >= ABRE * RITMO && t < TEMPO.leva2 + 0.1; }
  private visita(g: Gun) { return this.sim.supply[g.side].crew.some((p) => p.box === g.box && p.s.st === "ok" && hypot(p.s.x - g.box.x, p.s.z - g.box.z) < 1.7); }
  /** Um homem abre ou fecha a tampa com as mãos. Verdadeiro quando terminou. */
  tampa(b: Chest, s: Soldier, dt: number, abrir: boolean): boolean {
    const f = Math.atan2(b.x - s.x, b.z - s.z), alvo = abrir ? 1 : 0; if (b.st !== "chao" || b.tampa === alvo) return true; s.act = "lid"; s.pose = 0; if (Math.abs(angDiff(s.face, f)) > 0.9) return false;
    if (b.quem !== s) { if (b.quem?.st === "ok" && this.sim.t - b.toque < 0.12) return false; b.quem = s; b.pega = 0; } b.toque = this.sim.t; /* um de cada vez */ if ((b.pega += dt) < 0.6) return false; // primeiro as mãos chegam à borda
    b.tampa = clamp(b.tampa + (abrir ? dt : -dt) / TAMPA, 0, 1); if (b.tampa === alvo) b.quem = null; return b.tampa === alvo;
  }
  /** Quem entrega só fecha a caixa se a guarnição não estiver tirando carga dela. */
  livre(b: Chest) { const g = this.guns.find((q) => q.box === b); return !g || !this.busca(g); }
  /** Dois homens a levam pelas alças, um de cada lado, atrás da peça; quando ela para, assentam a caixa ao lado. */
  private chest(g: Gun, dt: number) {
    const b = g.box, S = this.sim, fit = (s: Soldier) => s.st === "ok" && s.gun === g, up = b.st === "leva"; if (b.st === "sem") { if (!g.to && hypot(b.x - g.x, b.z - g.z) > 4) this.settle(g); return; }
    const home = this.spot(g, ...CAIXA), to = g.to ? this.spot(g, 0.9, -4.3) : home, d = hypot(to.x - b.x, to.z - b.z);
    if (b.by.length && !b.by.every(fit)) { b.st = "chao"; this.settle(g, true); return; } // um caiu: a caixa vai ao chão até outro pegar
    if (!b.by.length) { if ((d < (g.to ? 1.2 : 2.3) && (!!g.to || this.handy(g))) || g.cue >= 0 || S.t - g.fireT < 1.5) return; const L = [g.crew[3], g.crew[2], g.crew[1], g.crew[0], g.crew[4]].filter((m) => fit(m) && Math.min(hypot(m.x - g.x, m.z - g.z), hypot(m.x - b.x, m.z - b.z)) < 8).sort((p, q) => +(p === g.vara.de) - +(q === g.vara.de)); if (L.length < 2) return; b.by = L.slice(0, 2); b.t = 0; }
    const s = Math.sin(b.face), c = Math.cos(b.face), grip = (k: number) => ({ x: b.x + (k ? 1 : -1) * c * 0.72, z: b.z - (k ? 1 : -1) * s * 0.72 });
    if (!up) { // chegam às alças e levantam juntos
      let ok = true; b.by.forEach((m, k) => { const q = grip(k); if (hypot(q.x - m.x, q.z - m.z) > 9) S.via(m, q.x, q.z); else { m.gx = q.x; m.gz = q.z; } m.pace = 1.7; m.pose = 0; if (this.reach(m, dt)) { ok = false; return; } if (b.tampa > 0) { ok = false; this.turn(m, Math.atan2(b.x - m.x, b.z - m.z), dt); if (!k) this.tampa(b, m, dt, false); else m.act = "idle"; return; } this.turn(m, b.face, dt); m.act = "take"; }); if (ok && (b.t += dt) > 1.3) { b.st = "leva"; b.t = 0; } return;
    }
    if (d < 0.15 && !g.to && Math.abs(angDiff(b.face, g.face)) < 0.1) { b.st = "chao"; this.settle(g); return; }
    let x = to.x, z = to.z; if (g.to && d > 7) { let i = clamp((b.z / NC) | 0, 0, ND - 1) * NW + clamp((b.x / NC) | 0, 0, NW - 1); for (let k = 0; k < 2; k++) { const n = g.to.flow.de(i); if (n >= 0) i = n; } x = (i % NW) * NC + 2; z = ((i / NW) | 0) * NC + 2; }
    const L = hypot(x - b.x, z - b.z) || 1, v = Math.min(1.1 * Math.max(0.35, S.ter.speedAt(b.x, b.z)), 0.12 + d * 0.8) * clamp(b.t - 0.5, 0, 1); b.t += dt; b.x = clamp(b.x + ((x - b.x) / L) * v * dt, 2, W - 2); b.z = clamp(b.z + ((z - b.z) / L) * v * dt, 2, D - 2);
    const f = d < 1.8 && !g.to ? g.face : Math.atan2(x - b.x, z - b.z), df = angDiff(b.face, f); if (v > 0.1 || d < 1.8) b.face += clamp(df, -0.8 * dt, 0.8 * dt);
    b.by.forEach((m, k) => { const q = grip(k), u = Math.min(1, dt * 12); m.x += (q.x - m.x) * u; m.z += (q.z - m.z) * u; m.gx = m.x; m.gz = m.z; m.v = Math.max(v, Math.abs(df) > 0.15 ? 0.6 : 0); m.act = "bear"; m.pose = 0; this.turn(m, b.face, dt); });
  }

  // ---------- guarnição ----------
  private turn(s: Soldier, f: number, dt: number) { s.face += clamp(angDiff(s.face, f) * 3.5, -2.8, 2.8) * dt; }
  /** Anda até o lugar e se ajeita nele, a passos curtos, até o palmo certo. Verdadeiro enquanto ainda caminha. */
  private reach(s: Soldier, dt: number) { if (this.sim.walk(s, dt)) return true; const F = this.sim.wild; if (F.alight && F.receio(s.gx, s.gz) > this.sim.medo.tol(s)) { s.act = "idle"; return true; } /* fogo no posto: espera onde está */ const x = s.gx - s.x, z = s.gz - s.z, d = hypot(x, z); if (d > 0.04) { const k = Math.min(1, (0.55 * dt) / d); s.x += x * k; s.z += z * k; s.v = d > 0.15 ? 0.5 : 0; } return false; }
  /** Leva cada servente ao seu dever do momento: empurrar, recarregar, tapar os ouvidos ou esperar. */
  private drill(g: Gun, dt: number) {
    const S = this.sim, on = g.crew.map((s) => s.st === "ok" && s.gun === g && !g.box.by.includes(s)), sec = GUN.load - g.t, since = S.t - g.fireT, shot = g.cue >= 0 || since < 1.8, push = !!g.to || (g.rec > 0.03 && !shot), aqui = on.map((v, k) => v && hypot(g.crew[k].x - g.x, g.crew[k].z - g.z) < 8), who = [0, 1, 2, 3, 4].map((k) => (aqui[k] ? k : COBRE[k].find((q) => aqui[q]) ?? -1)), da = g.sol ? Math.abs(angDiff(g.face, g.sol.yaw)) : 0; g.turning = !shot && !push && da > 0.03 && this.aponta(g);
    const v = g.vara; if (v.de && !on[g.crew.indexOf(v.de)]) this.larga(g); if (v.chao && who[0] >= 0 && (v.caida += dt) > 40) v.chao = false; // onde ninguém alcança, acaba de volta nos ganchos
    // quem a levava caiu, ou foi à caixa: a haste fica no chão
    const dono = v.de ? g.crew.indexOf(v.de) : who[0]; if (v.de) who[0] = dono; if (dono > 0 && who[dono] === dono && aqui[0]) who[dono] = 0; // o lugar de quem ficou com a haste passa ao que chegou
    if (who[4] === who[2]) who[4] = [3, 1, 0, 4, 2].find((k) => aqui[k] && k !== who[2] && k !== dono) ?? [0, 1, 3, 4, 2].find((k) => aqui[k] && k !== who[2]) ?? who[4]; // quem puxa o cabo não pode dar o sinal
    if (who[1] >= 0 && who[1] === who[0]) who[1] = [3, 2, 4].find((k) => aqui[k] && k !== dono) ?? who[1]; // quem soca não carrega, se houver outro
    if (v.quem && !on[g.crew.indexOf(v.quem)]) { v.quem = null; v.t = 0; }
    const troca = !shot && dono >= 0 && (v.de ? !!g.to : v.chao || !g.to); if (!troca) { v.quem = null; v.t = 0; }
    const volta = push && !g.to, fila = volta ? [1, 2, 4].map((r) => who[r]).filter((w) => w >= 0 && g.crew[w] !== v.de) : [], tres = new Set(fila).size >= 2; const ali = (k: number) => on[k] && hypot(g.crew[k].x - g.x, g.crew[k].z - g.z) < 6; g.forca = Math.max(1, volta && tres ? [...new Set(fila)].filter(ali).length : on.filter((_, k) => ali(k) && !(troca && k === dono)).length); if (!push) g.pega = 0; // recuo: três homens rolam a peça de volta, dois nas rodas e um na conteira
    g.crew.forEach((s, k) => {
      if (!on[k]) return; let q: Duty = ESPERA[k]; s.low = false; if (!shot && since < 2.6) { s.v = 0; s.act = "idle"; s.pose = 0; this.turn(s, g.face, dt * 0.6); return; } // baixa as mãos antes de sair do lugar
      if (shot) { if (who[2] === k && g.cue >= 0) q = { ...ESPERA[k], act: "cord", turn: COSTAS[2], pace: 1.7 }; else if (who[4] === k && g.cue >= 0) q = { ...ESPERA[4], act: "signal", pace: 1.7 }; else q = { ...ESPERA[k], act: "ears", turn: COSTAS[k], pace: 1.7 }; }
      else if (troca && k === dono) q = PENDURA;
      else if (volta && tres) { const i = fila.indexOf(k); if (i >= 0) q = EMPURRA[[1, 0, 4][i]]; }
      else if (push) q = EMPURRA[k];
      else if (g.turning && who[4] === k) q = EMPURRA[4];
      else if (!g.ready && !g.fix) { for (const r of [0, 1, 3, 2, 4]) { const w = who[r] === k ? duty(r, sec) : null; if (w?.act === "hold" && ((r === 1 && who[3] === k && duty(3, sec)) || (r === 0 && who[1] === k && duty(1, sec)?.act === "insert"))) continue; if (w) { q = w; break; } } }
      else if (g.ready && g.sol && who[4] === k) q = duty(4, GUN.load)!;
      if (q.act === "take" && g.box.tampa < 1) q = { ...q, act: "lid" }; // primeiro abre
      else if (!shot && !g.to && q === ESPERA[k] && who[3] === k && g.box.tampa > 0 && this.handy(g) && !this.serve(g)) q = { act: "lid", at: [CAIXA[0], CAIXA[1] + 0.66], turn: Math.PI, pace: 1.35 }; // ninguém mais precisa: fecha
      const busca = q.act === "take" || q.act === "lid", chest = busca || (k === 3 && q === ESPERA[3]) || (k === 3 && shot), b = g.box, p = chest && this.handy(g) ? { x: b.x + Math.sin(b.face) * (busca ? 0.66 : 0.72), z: b.z + Math.cos(b.face) * (busca ? 0.66 : 0.72) } : q === PENDURA && v.chao ? { x: v.x - Math.sin(v.f + Math.PI / 2) * 0.45, z: v.z - Math.cos(v.f + Math.PI / 2) * 0.45 } : this.post(g, k, q), far = hypot(p.x - s.x, p.z - s.z);
      if (far > 14) S.via(s, p.x, p.z); else { s.gx = p.x; s.gz = p.z; } s.pace = far > 5 ? 2.6 : g.to ? 1.4 : q.pace; s.pose = 0;
      if (q.act === "push" && q !== PENDURA && far < (s.act === "push" ? 1.2 : 0.35)) { // de mãos na peça, vai no passo dela
        const u = Math.min(1, dt * 7), dx = (p.x - s.x) * u, dz = (p.z - s.z) * u; s.x += dx; s.z += dz; s.v += (Math.min(1.6, hypot(dx, dz) / dt) - s.v) * Math.min(1, dt * 6); this.turn(s, g.face + q.turn, dt); s.act = "push"; return;
      }
      const walk = this.reach(s, dt); if (q.act === "push") { s.act = "idle"; return; } if (walk && far > 0.8) { s.act = q.act === "cradle" ? "cradle" : shot && far < 1.6 && q.act !== "signal" ? q.act : "idle"; return; }
      if (q === PENDURA) { const f = v.chao ? v.f + Math.PI / 2 : g.face + q.turn; this.turn(s, f, dt); if (Math.abs(angDiff(s.face, f)) < 0.15) { v.quem = s; if ((v.t += dt) >= GANCHO) { v.de = v.de ? null : s; v.quem = null; v.t = 0; v.chao = false; } } s.act = "staff"; return; }
      if (q.act === "lid") { this.turn(s, b.face + Math.PI, dt); s.act = "idle"; s.pose = 0; if (Math.abs(angDiff(s.face, b.face + Math.PI)) < 0.35 && this.handy(g)) this.tampa(b, s, dt, this.serve(g)); return; }
      this.turn(s, g.face + q.turn, dt); s.act = q.act; s.pose = q.act === "lay" || (q.act === "idle" && s.sup > 0.35) ? 1 : 0;
    });
  }
  /** A haste cai no chão, onde está quem a levava. */
  private larga(g: Gun) { const v = g.vara, s = v.de; if (s) Object.assign(v, { x: s.x, z: s.z, f: s.face + 1.2, de: null, quem: null, t: 0, chao: true, caida: 0 }); }
  private seat(g: Gun, s: Soldier) { const k = g.crew.findIndex((q) => q.st !== "ok" || q.gun !== g); if (k < 0) return false; if (s.off?.k === "licao" || s.off?.k === "rancho" || s.off?.k === "canto") this.sim.camp[s.side].back(s); /* a peça chama: larga a lição ou a panela */ const old = g.crew[k]; if (old.gun === g) old.gun = null; g.crew[k] = s; s.gun = g; s.foe = s.fin = s.target = null; s.box = null; s.act = "idle"; s.pose = 0; s.station = -1; s.rest = 0; s.crawl = false; return true; }
  /** Chama serventes de ofício: vêm a pé da retaguarda. Devolve quantos partiram. */
  recruit(g: Gun): number {
    if (g.wreck) return 0; const S = this.sim, d = DEPOT[g.side]; let n = 0;
    for (let k = CREW - this.hands(g); k > 0; k--) {
      const s = this.pool.find((q) => q.side === g.side && !q.gun && q.st === "gone") ?? this.pool.find((q) => q.side === g.side && q.st === "dead"); if (!s) break; if (s.st === "gone" && (s.gib || s.grav)) S.recruta(s); S.bury(s); S.retirada.limpa(s); for (const q of this.guns) if (q.vara.de === s) this.larga(q); // mutilado não volta: vem outro
      Object.assign(s, { st: "ok", hp: 1, hits: 0, v: 0, stab: false, lift: 0, sup: 0, fat: 0, carrier: null, helper: null, hitT: -99, spotT: -99, x: d.x + 4 + n * 0.9, z: d.z, px: d.x + 4 + n * 0.9, pz: d.z, gun: null }); if (this.seat(g, s)) n++;
    }
    return n;
  }
  /** Infantes que estão à mão assumem o canhão. Se era do inimigo, muda de dono. */
  man(g: Gun, c: Company): number {
    if (g.wreck || c.up || c.band || (g.side !== c.side && this.alive(g))) return 0; const S = this.sim, L = c.men.filter((s) => s.st === "ok" && !s.gun && !s.rank && !s.up && !s.foe && hypot(s.x - g.x, s.z - g.z) < 30).sort((a, b) => hypot(a.x - g.x, a.z - g.z) - hypot(b.x - g.x, b.z - g.z)); if (!L.length) return 0;
    const taken = g.side !== c.side; if (taken) { for (const s of g.crew) if (s.gun === g) s.gun = null; g.side = c.side; g.auto = true; g.zone = null; g.aim = null; g.sol = null; g.to = null; g.no = 1 + Math.max(0, ...this.guns.filter((q) => q !== g && q.side === c.side).map((q) => q.no)); g.cue = -1; g.box.side = c.side; if (g.box.st === "sem") this.settle(g); else { if (g.box.st === "leva") g.box.st = "chao"; this.settle(g, true); } }
    let n = 0; for (const s of L) { if (this.hands(g) >= CREW) break; S.dropHelp(s); if (this.seat(g, s)) n++; } c.layoutN = -1; c.gunT = null; if (n) S.msg(taken ? -1 : g.side, taken ? `${c.name} do ${c.b.short} toma um canhão!` : `${c.name} do ${c.b.short}: ${n} homens assumem o canhão ${g.no}`, g.x, g.z); return n;
  }
  /** Devolve à companhia os infantes que servem no canhão. */
  release(g: Gun) { for (const s of g.crew) if (s.gun === g && !s.gunner) { s.gun = null; s.away = true; s.cvx = NaN; s.c.layoutN = -1; } }
  /** Estouro junto do canhão: racha a roda ou acaba com o reparo. A caixa de munição pode ir junto. */
  hurt(g: Gun, d: number) {
    if (g.wreck || d > 3.8) return; const S = this.sim, r = this.rng; g.hp -= Math.max(0, 1.15 - d / 3.6) * r.range(0.35, 0.95);
    if (g.hp > 0) { if (g.hp < 0.65 && !g.fix) { g.fix = FIX.wheel; g.to = null; g.cue = -1; S.msg(g.side, `Canhão ${g.no}: roda quebrada`, g.x, g.z); } return; }
    g.wreck = true; g.ready = false; g.sol = null; g.to = null; g.aim = null; g.status = "Destruído"; this.release(g); for (const s of g.crew) if (s.gun === g) s.gun = null; S.events.push({ k: "wreck", id: g.id, x: g.x, z: g.z }); S.msg(-1, `Canhão ${g.side ? "paraguaio" : "brasileiro"} destruído`, g.x, g.z);
    if (g.box.n > 0 && r.next() < 0.6) this.blow(g); g.cue = -1; this.larga(g); g.vara.quem = null; if (g.box.st !== "sem") { g.box.st = "chao"; this.settle(g, true); } // o que sobrou fica no chão
  }
  /** A caixa de granadas vai pelos ares. */
  private blow(g: Gun) { const S = this.sim, b = g.box; if (b.st === "sem" || b.n <= 0) return; this.blasts.push({ t: S.t + this.rng.range(0.15, 0.5), x: b.x, z: b.z, by: g.crew[0] }); this.lose(g); S.msg(g.side, `Canhão ${g.no}: a caixa de granadas explodiu`, g.x, g.z); }
  private blasts: { t: number; x: number; z: number; by: Soldier }[] = [];
  /** Peça sem ninguém: a tropa destacada assume; a cavalaria encrava a do inimigo; a IA manda quem está perto. */
  private empty(g: Gun, dt: number) {
    const S = this.sim, ai = (side: Side) => side !== S.player; if ((g.seizeT += dt) < 1) return; g.seizeT = 0;
    for (const c of S.cos) {
      if (c.active < 6 || c.band || c.order.k === "charge" || (c.gunT !== g && !ai(c.side) && !c.up)) continue; const d = hypot(c.cx - g.x, c.cz - g.z); if (d > (c.gunT === g ? 16 : 28)) continue;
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
  private height(y: number, d: number, el: number, v: number) { let vh = Math.cos(el) * v, vy = Math.sin(el) * v, q = 0; while (q < d) { const sp = hypot(vh, vy), h = Math.min(2, d - q + 0.001) / vh; q += vh * h; y += vy * h; const k = 1 - DRAG * sp * h; vh *= k; vy = vy * k - G * h; if (vh < 15) return -999; } return y; }
  /** Pontaria: procura a maior carga cuja trajetória chega ao ponto sem bater no terreno antes. */
  solve(g: Gun, x: number, z: number, lift = 0.2): Shot | null {
    const T = this.sim.ter, yaw = Math.atan2(x - g.x, z - g.z), mx = g.x + Math.sin(yaw) * GUN.reach, mz = g.z + Math.cos(yaw) * GUN.reach, my = T.at(g.x, g.z) + GUN.muzzle, d = hypot(x - mx, z - mz), ty = Math.max(0, T.at(x, z)) + lift; let best: Shot | null = null;
    for (const v of CHARGES) {
      let a = EL[0] as number, b = EL[1] as number; if (this.height(my, d, b, v) < ty || this.height(my, d, a, v) > ty) continue;
      for (let k = 0; k < 13; k++) { const m = (a + b) / 2; if (this.height(my, d, m, v) < ty) a = m; else b = m; }
      const el = (a + b) / 2, f = this.fly(mx, my, mz, yaw, el, v), miss = hypot(f.x - x, f.z - z), q: Shot = { yaw, el, v, x: f.x, z: f.z, miss, time: f.t, top: f.top }; if (miss < 5) return q; if (!best || miss < best.miss - 3) best = q;
    }
    return best;
  }
  /** Trajetória prevista, para desenhar. */
  path(g: Gun, x: number, z: number) { const s = this.solve(g, x, z); if (!s) return null; const P: { x: number; y: number; z: number }[] = []; let k = 0; const mx = g.x + Math.sin(s.yaw) * GUN.reach, mz = g.z + Math.cos(s.yaw) * GUN.reach, f = this.fly(mx, this.sim.ter.at(g.x, g.z) + GUN.muzzle, mz, s.yaw, s.el, s.v, (a, b, c) => { if (k++ % 5 === 0) P.push({ x: a, y: b, z: c }); }); return { s, P, end: f }; }
  /** Há gente nossa rente à linha de tiro? */
  private masked(g: Gun, s: Shot, metal: boolean) {
    const T = this.sim.ter; let bad = false; const look = (x: number, y: number, z: number) => { const low = y - T.at(x, z); if (metal ? hypot(x - g.x, z - g.z) < GUN.canister : low < 2.3) this.sim.near(x, z, metal ? 1.2 + hypot(x - g.x, z - g.z) * 0.07 : 1.1, (m) => { if (m.side === g.side && !g.crew.includes(m) && m.st !== "dead" && (!metal || low < 2.6)) bad = true; }); return bad; };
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
  move(g: Gun, x: number, z: number): boolean { if (g.wreck || g.fix) return false; if (this.hands(g) < 3) { this.sim.msg(g.side, `Canhão ${g.no}: são precisos três homens para levá-lo`, g.x, g.z); return false; } x = clamp(x, 6, W - 6); z = clamp(z, 6, D - 6); const T = this.sim.ter, i = T.idx(x, z); if (T.H[i] < 0.2 || T.cov[i] > 0.6 || T.dig[i] < -0.3) return false; g.to = { x, z, flow: T.mapa(x, z) }; g.sol = null; g.cue = -1; return true; }

  private choose(g: Gun) {
    const S = this.sim; let best: Company | null = null, bs = 0, foe: Gun | null = null; const Z = g.zone, far = Z ? GUN.range : g.smooth ? 270 : 310, out = (x: number, z: number) => !!Z && hypot(x - Z.x, z - Z.z) > Z.r + 6;
    for (const c of S.cos) {
      if (c.side === g.side || c.active < 3 || !S.seen(c, g.side, 8)) continue; const d = hypot(c.cx - g.x, c.cz - g.z); if (d > far || d < 8 || out(c.cx, c.cz)) continue; // sozinhos, não gastam pólvora de muito longe
      let own = false; for (const q of S.cos) if (q.side === g.side && q.active && hypot(q.cx - c.cx, q.cz - c.cz) < 24) own = true; if (own) continue;
      const v = (c.active / (60 + d)) * (c === g.aim?.c ? 1.5 : 1) * (d < GUN.canister ? 2 : 1); if (v > bs) { bs = v; best = c; }
    }
    for (const q of this.guns) { if (q.side === g.side || q.wreck || !this.alive(q) || S.t - q.fireT > 30 || out(q.x, q.z)) continue; const d = hypot(q.x - g.x, q.z - g.z), v = (d < far ? 15 : 0) / (60 + d); if (v > bs) { bs = v; foe = q; } } // duelo com a peça que se denunciou pela fumaça
    if (foe) { const f = foe as Gun; if (!g.aim || g.aim.c || hypot(g.aim.x - f.x, g.aim.z - f.z) > 3) g.bias = this.rng.range(-1, 1) * 0.05; g.aim = { x: f.x, z: f.z, c: null }; return; }
    if (!best && Z) { if (!g.aim || g.aim.c || g.fireT > g.newAim) { const a = this.rng.range(0, 6.283), q = Math.sqrt(this.rng.next()) * Z.r; g.aim = { x: clamp(Z.x + Math.cos(a) * q, 3, W - 3), z: clamp(Z.z + Math.sin(a) * q, 3, D - 3), c: null }; g.newAim = S.t; } return; }
    if (!best) { g.aim = null; g.sol = null; return; } if (g.aim?.c !== best) g.bias = this.rng.range(-1, 1) * 0.05; g.aim = { x: best.cx, z: best.cz, c: best };
  }
  /** Do alto da lombada a guarnição também descobre o inimigo. */
  private watch(g: Gun) {
    const S = this.sim, T = S.ter; for (const c of S.cos) { if (c.side === g.side || !c.active) continue; const e = c.men[this.rng.int(c.men.length)], d = hypot(e.x - g.x, e.z - g.z); if (e.st !== "ok" || d > GUN.range * S.sight) continue;
      if (T.vis(g.x, g.z, T.at(g.x, g.z) + 1.7, e.x, e.z, T.at(e.x, e.z), e.pose ? 1.15 : 1.7) > 0.06 + d * 0.0003) for (const m of c.men) if (hypot(m.x - e.x, m.z - e.z) < 22) m.spotT = S.t; }
  }
  private think(g: Gun) {
    if (g.to) { g.status = "Mudando de posição"; return; } const S = this.sim; this.watch(g); if (g.cue >= 0) return; // de braço erguido, a pontaria está feita
    if (g.sol && g.ready && S.t - g.miraT < 8 && (!g.aim?.c || g.aim.c.active)) return; // decide uma vez por tiro; só refaz se demorar demais
    if (g.auto || g.zone) this.choose(g); const a = g.aim; if (!a) { g.sol = null; g.status = g.auto ? "Sem alvo à vista" : "Fogo suspenso"; return; }
    if (a.c) { const c = a.c; if (!c.active || (!g.auto && !S.seen(c, g.side, 14))) { if (!c.active) { this.free(g); } g.status = "Alvo perdido de vista"; g.sol = null; return; }
      let m: Soldier | null = null, n = -1; for (let k = 0; k < 6; k++) { const s = c.men[this.rng.int(c.men.length)]; if (s.st !== "ok") continue; let q = 0; S.near(s.x, s.z, 4, (o) => { if (o.side === c.side) q++; }); if (q > n) { n = q; m = s; } } // o ponto mais cheio da tropa
      if (m) { a.x = m.x; a.z = m.z; if (g.ready && m.v > 0.3) { const vx = (m.x - m.px) * 20, vz = (m.z - m.pz) * 20, v = hypot(vx, vz) || 1, L = Math.min(9, v * (4 + hypot(m.x - g.x, m.z - g.z) / 280)); a.x = clamp(a.x + (vx / v) * L, 2, W - 2); a.z = clamp(a.z + (vz / v) * L, 2, D - 2); } } } // em quem anda, aponta adiante e espera que chegue
    if (g.ready) g.miraT = S.t;
    g.sol = this.solve(g, a.x, a.z, a.c ? 0.5 : 0.1);
    if (!g.sol) g.status = "Fora de alcance"; else g.status = a.c ? `${this.metal(g) ? "Metralha" : "Granada"} ${a.c.cav ? "no" : "na"} ${a.c.name} do ${a.c.b.short}` : this.at(a.x, a.z, g.side) ? "Duelo com canhão inimigo" : g.zone ? "Batendo a área marcada" : "Batendo o ponto marcado";
  }
  metal(g: Gun) { const d = g.aim ? hypot(g.aim.x - g.x, g.aim.z - g.z) : 1e9; return g.load === "metralha" ? d < GUN.canister * 1.3 : g.load === "auto" && !!g.aim?.c && d < GUN.canister * 0.8; }

  // ---------- passo ----------
  tick(dt: number) { for (const g of this.guns) this.gun(g, dt); for (const { box: b } of this.guns) { b.antes = b.agora; b.agora = b.tampa; } for (const s of [...this.shells]) this.shell(s, dt);
    for (const b of this.blasts) if (b.t <= this.sim.t) this.boom(b.x, this.sim.ter.at(b.x, b.z) + 0.3, b.z, { by: b.by, gun: null }); this.blasts = this.blasts.filter((b) => b.t > this.sim.t);
    for (const s of this.pool) if (s.st === "ok" && !s.gun) { // servente sem peça: procura outra ou volta à retaguarda
      const g = this.guns.find((q) => q.side === s.side && !q.wreck && this.hands(q) > 0 && this.hands(q) < CREW); if (g) { this.seat(g, s); continue; }
      const d = DEPOT[s.side]; this.sim.via(s, d.x + 4, d.z); s.pace = 2.6; s.pose = 0; s.act = "idle"; this.sim.walk(s, dt); if (hypot(d.x + 4 - s.x, d.z - s.z) < 4) s.st = "gone";
    } }
  private gun(g: Gun, dt: number) {
    const S = this.sim, T = S.ter, n = this.alive(g); let sup = 0; for (const s of g.crew) if (s.st === "ok") { s.sup = Math.max(0, s.sup - dt * 0.09); sup += s.sup / CREW; }
    g.tp = g.t; if (g.wreck) return; if (!n) { g.status = g.spiked ? "Abandonado, encravado" : this.hands(g) ? "Serventes a caminho" : "Abandonado"; this.empty(g, dt); }
    if (S.mode !== "ate-o-fim" && S.mode !== "treino" && g.side !== S.player && this.hands(g) < CREW && (g.newT += dt) > 45) { g.newT = 0; if (!S.known[g.side].some((e) => hypot(e.x - g.x, e.z - g.z) < 30)) this.recruit(g); } // a IA repõe a guarnição sozinha
    if (g.fix > 0 && n > 1) { g.fix -= (dt * n) / CREW; g.status = `${g.spiked ? "Desencravando" : "Trocando a roda"}, ${Math.ceil((g.fix * CREW) / n)} s`; if (g.fix <= 0) { g.fix = 0; g.spiked = false; g.hp = Math.max(g.hp, 0.85); } }
    if (g.rec > 0 && S.t - g.fireT > 2) { if (this.juntos(g, dt)) { const m = Math.min(3, n); g.rec -= dt * 0.42 * Math.min(1, m / 3); if (g.rec < 0.035) g.rec = 0; } } // sobe de volta só quando há mãos nela
    const box = g.box; if (g.to && this.hands(g) < 3) { g.to = null; this.sim.msg(g.side, `Canhão ${g.no}: faltam homens para levá-lo adiante`, g.x, g.z); } if (n < 2 || g.fix > 0) { g.cue = -1; g.miraT = -99; } // sem gente, o sinal e a pontaria não valem mais
    if (g.to && n >= 3 && !g.vara.de && !g.vara.chao && this.juntos(g, dt)) this.roll(g, dt, n);
    this.chest(g, dt); this.drill(g, dt);
    if (n < 2) { if (n) g.status = "Um homem só não basta"; return; } if (g.fix > 0) return;
    g.thinkT -= dt; if (g.thinkT <= 0) { g.thinkT = 1; this.think(g); }
    const dry = box.n <= 0 && !g.took, espera = TEMPO.limpa - 0.85 * RITMO; if (dry && !g.ready && GUN.load - g.t > espera) g.t = g.tp = GUN.load - espera; // sem granada, a guarnição espera de soquete em pé
    if (!g.ready) { if (!g.to && !(dry && GUN.load - g.t >= espera) && (this.handy(g) || g.took) && (GUN.load - g.t < TEMPO.limpa - 1.1 || (!!g.vara.de && (GUN.load - g.t > TEMPO.limpa || g.vara.de.act === "hold" || g.vara.de.act === "ram"))) && (!g.rec || GUN.load - g.t < 2)) g.t -= dt * (n / CREW) * (1 - sup * 0.5); if (!g.took && GUN.load - g.t > TEMPO.leva2) { g.took = true; box.n--; } if (g.t <= 0) g.ready = true; }
    if (dry && !g.to) g.status = "Sem granadas, espera os carregadores"; else if (!g.to && !g.took && !this.handy(g)) g.status = "Trazendo a caixa de granadas";
    const s = g.sol; if (!s || g.to) { g.cue = -1; return; }
    const da = angDiff(g.face, s.yaw), tr = GUN.traverse * (n / CREW) * dt; if (!this.aponta(g)) return; if (Math.abs(da) > 0.0015) { g.face += clamp(da, -tr, tr); } g.el += clamp(s.el - g.el, -0.12 * dt, 0.12 * dt);
    const firme = Math.abs(da) < 0.003 && Math.abs(g.el - s.el) < 0.002, perto = Math.abs(da) < 0.03 && Math.abs(g.el - s.el) < 0.02;
    if (g.cue === FOGO && g.aim?.c && !g.aim.c.active) { g.cue = -1; g.miraT = -99; g.thinkT = 0; return; } // o alvo se desfez: baixa o braço
    if (g.ready && (firme || (g.cue >= 0 && perto)) && g.rec <= 0.02) {
      const metal = this.metal(g); if (g.wait > S.t) return;
      if (this.masked(g, s, metal)) { g.status = "Espera: gente nossa na linha de tiro"; if (g.cue === FOGO && (g.sinal += dt) < ESPIA + 3) return; g.wait = S.t + (g.cue < 0 ? 1.5 : 6); g.cue = -1; return; } // com o braço erguido, segura a ordem um pouco antes de desistir
      if (g.cue < 0) { if (box.by.length) return; g.cue = FOGO; g.sinal = g.cheio = g.coberto = 0; g.ergueu = S.t; }
      if (g.cue === FOGO && !this.momento(g, dt, firme)) { g.status = "Preparar! O chefe espera o momento"; return; }
      if ((g.cue -= dt) > 0) { g.status = "Fogo!"; return; } g.cue = -1; this.fire(g, s, metal);
    } else g.cue = -1; // o alvo fugiu da mira: baixa o braço sem mandar atirar
  }
  /** Só se aponta com a carga já no fundo: durante a recarga a peça fica quieta. */
  private aponta(g: Gun) { return g.ready || GUN.load - g.t > TEMPO.fim3; }
  /** O chefe, de braço erguido, decide a hora: todos de ouvidos tapados, mira assente e o grupo inimigo tão junto quanto já o viu. Passado `ESPIA`, basta a mira. */
  private momento(g: Gun, dt: number, firme: boolean) {
    const S = this.sim, a = g.aim, on = g.crew.filter((s) => s.st === "ok" && s.gun === g && hypot(s.x - g.x, s.z - g.z) < 6), chefe = on.find((s) => s.act === "signal");
    if (on.every((s) => s.act === "ears" || s.act === "cord" || s.act === "signal")) g.coberto += dt; else g.coberto = 0;
    if (firme && S.t - g.ergueu > 14) return true; // alguém não chega ao lugar: não se espera para sempre
    if (chefe || on.length < 3) g.sinal += dt; if (g.sinal < ERGUE || g.coberto < COBERTO || !firme) return false;
    let q = 0; if (a?.c) S.near(a.x, a.z, 5, (o) => { if (o.side === a.c!.side && o.st === "ok") q++; }); g.cheio = Math.max(g.cheio * (1 - dt * 0.12), q); // a lembrança do melhor instante vai se apagando
    return g.sinal > ESPIA || (q >= g.cheio * 0.9 && g.sinal > ERGUE + (a?.c ? 0.8 : 0.3) + ((g.fired * 0.618 + g.id * 0.37) % 1) * 0.9);
  }
  /** Todos os que vão empurrar já puseram as mãos na peça, e tiveram um segundo para as mãos chegarem e o corpo firmar. */
  private juntos(g: Gun, dt: number) { const m = g.crew.filter((s) => s.st === "ok" && s.gun === g && s.act === "push").length; g.pega = m >= g.forca || (g.pega > 1.05 && m > 0) ? g.pega + dt : 0; return g.pega > 1.05; }
  private roll(g: Gun, dt: number, n: number) {
    const T = this.sim.ter, o = g.to!, d = hypot(o.x - g.x, o.z - g.z); if (d < 0.6) { g.to = null; g.status = "Em posição"; this.block(g, false); this.block(g, true); return; }
    let x = o.x, z = o.z; if (d > 9) { let i = clamp((g.z / NC) | 0, 0, ND - 1) * NW + clamp((g.x / NC) | 0, 0, NW - 1); for (let k = 0; k < 2; k++) { const n = o.flow.de(i); if (n >= 0) i = n; } x = (i % NW) * NC + 2; z = ((i / NW) | 0) * NC + 2; }
    const f = Math.atan2(x - g.x, z - g.z), da = angDiff(g.face, f); g.face += clamp(da, -0.6 * dt, 0.6 * dt); if (Math.abs(da) > 0.6) return; const v = GUN.walk * (n / CREW) * Math.max(0.35, T.speedAt(g.x, g.z)) * dt, L = hypot(x - g.x, z - g.z) || 1; this.block(g, false); g.x = clamp(g.x + ((x - g.x) / L) * v, 3, W - 3); g.z = clamp(g.z + ((z - g.z) / L) * v, 3, D - 3); this.block(g, true); g.roll += v / 0.72;
  }
  private gauss() { return (this.rng.next() + this.rng.next() + this.rng.next() - 1.5) * 1.15; }
  private fire(g: Gun, s: Shot, metal: boolean) {
    const S = this.sim, T = S.ter, r = this.rng, m = this.muzzle(g), by = g.crew.find((c) => c.st === "ok" && c.gun === g)!, loose = g.smooth ? 2.1 : 1; g.ready = false; g.took = false; g.t = g.tp = GUN.load; g.rec = metal ? 1.3 : 0.5 + s.v / 400; g.fireT = S.t; g.fired++;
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
    for (; q < 170 && !hit; q += 0.8) { const x = m.x + dx * q, z = m.z + dz * q; y = m.y + Math.tan(el) * q - (G * q * q) / (2 * 260 * 260); if (x < 1 || z < 1 || x > W - 1 || z > D - 1) return; const i = T.idx(x, z), h = y - T.at(x, z); if (h <= 0 || (h < T.cov[i] && q > 2) || h < T.bags[i]) break; const home = S.homes.struck(x, y, z, g.side); if (home && this.rng.next() < 0.6) { S.homes.hurt(home, this.rng.range(0.1, 0.22), dx, dz, 0.3); S.events.push({ k: "impact", x, y, z, dx, dz, on: "madeira" }); return; } if (h < 1.8) S.near(x, z, 0.42, (o) => { if (!hit && o.st !== "dead" && !g.crew.includes(o) && h < (o.pose === 2 ? 0.4 : o.pose ? 1.15 : 1.7)) hit = o; }); }
    const x = m.x + dx * q, z = m.z + dz * q; S.events.push({ k: "impact", x, y, z, dx, dz, on: hit ? "corpo" : T.at(x, z) < 0 ? "agua" : T.cov[T.idx(x, z)] > 0.3 ? "madeira" : "terra" });
    if (hit) { S.maim(hit, by, 0.35, m); g.hits++; } S.near(x, z, 5, (o, d) => { if (o.side !== g.side) { o.sup = Math.min(1, o.sup + 0.12 * (1 - d / 6)); o.mor -= 0.5; } });
  }
  private shell(s: Shell, dt: number) {
    const S = this.sim, T = S.ter, r = this.rng; s.px = s.x; s.py = s.y; s.pz = s.z; let left = dt; const end = () => { this.shells = this.shells.filter((q) => q !== s); };
    while (left > 1e-6) {
      const sp = Math.hypot(s.vx, s.vy, s.vz), h = Math.min(left, 0.6 / sp); left -= h; s.t += h; s.fuse -= h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; const k = 1 - DRAG * sp * h; s.vx *= k; s.vz *= k; s.vy = s.vy * k - G * h;
      if (s.x < 1 || s.z < 1 || s.x > W - 1 || s.z > D - 1) return end(); if (s.fuse <= 0) { end(); return this.boom(s.x, s.y, s.z, s); }
      const i = T.idx(s.x, s.z), gr = T.at(s.x, s.z), y = s.y - gr;
      if (y < 1.8 && y > 0) S.near(s.x, s.z, 0.45, (o) => { if (o.st !== "dead" && !s.gun.crew.includes(o) && y < (o.pose === 2 ? 0.4 : o.pose ? 1.15 : 1.75)) { S.maim(o, s.by, 1, { x: s.x - s.vx, z: s.z - s.vz }); s.gun.hits++; } });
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
      const c = Math.max(0, 1 - d / 18), w = S.mente.vida.susto(o); o.sup = Math.min(1, o.sup + (0.6 * c * c + 0.05 * c) * w); if (!o.medic) o.mor -= (o.side === s.by.side ? 2 : 4) * c * c * (1.3 - o.brave) * w; if (d > 15 || o.st === "dead") return;
      const tall = o.pose === 2 ? 0.45 : o.pose ? 1.15 : 1.7, v = d < 1.2 ? 1 : T.vis(x, z, Math.max(y, gr + 0.45), o.x, o.z, T.at(o.x, o.z), tall, true); hit.push({ o, d, p: clamp(1.05 / (1 + (d / 2.1) ** 2.3), 0, 1) * Math.min(1, v * 1.15) * (wet ? 0.6 : 1) }); // a cobertura vale antes de a cratera abrir
    });
    if (up < 1.3) { const R = r.range(1.7, 2.3) * (T.mud[T.idx(x, z)] > 0.5 ? 1.15 : 1); S.homes.blast(x, z, R + 0.6); T.crater(x, z, R, r.range(0.6, 0.95) * (wet ? 0.6 : 1)); } else if (up < 6) S.homes.blast(x, z, 0.4); // no ar, só estilhaços
    if (up < 1.3) for (const M of S.med) M.postos.estouro(x, z, s.by); if (!wet) S.wild.blast(x, z, S.t); T.puff(x, z, 2.2); T.puff(x - 4, z, 0.8);
    S.repouso.cai(x, z, REPOUSO.granada); S.events.push({ k: "boom", x, y, z, on: wet ? "agua" : up > 1.3 ? "ar" : "terra" });
    for (const g of this.guns) { if (hypot(g.box.x - x, g.box.z - z) < 1.7 && r.next() < 0.5) this.blow(g); this.hurt(g, hypot(g.x - x, g.z - z)); } for (const h of S.cav.horses) if (h.st === "tied" || h.st === "loose") { const d = hypot(h.x - x, h.z - z); if (d < 5 && r.next() < 0.9 - d / 6) { h.st = "dead"; h.by = null; S.cav.killed++; S.events.push({ k: "horse", x: h.x, z: h.z }); } else if (d < 25 && h.st === "tied" && r.next() < 0.5) { h.st = "loose"; h.t = 0; } }
    for (const { o, d, p } of hit) if (r.next() < p) { if (S.maim(o, s.by, clamp(1.1 - d / 5, 0, 1), { x, z }) && s.gun) s.gun.hits++; if (d < 4 && o.st !== "ok") { const k = (1 - d / 4) * 1.6, L = d || 1; o.x = clamp(o.x + ((o.x - x) / L) * k, 2, W - 2); o.z = clamp(o.z + ((o.z - z) / L) * k, 2, D - 2); } }
  }
}
