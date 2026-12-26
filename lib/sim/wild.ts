// Vegetação viva: árvores que tombam e queimam, fogo que corre pelo capim e salta de copa em copa.
// O fogo não passa por sorteio: o que arde esquenta o que está em volta, cada coisa guarda o calor que recebeu e pega quando chega ao seu limite. O capim seco pega logo, o úmido quase nunca; longe das chamas, tudo esfria.
import { Rng, clamp, fbm, smooth, hypot } from "./rng.ts";
import { D, DEPOT, GD, GW, HOSPITAL, NC, NW, W, woodDensity, type PropType, type Terrain } from "./terrain.ts";

export const FC = 2, FW = W / FC, FD = D / FC;
/** A quantos metros das chamas um homem pode ficar parado. */
const SEGURO = 7;
/** Vento fraco de leste para oeste, o mesmo que leva a fumaça. */
export const WIND = { x: -1, z: 0.15 } as const;
/** Até onde as chamas metem medo: casas em volta de um foco e quanto cada uma pesa. A favor do vento, mais longe. */
const ALCANCE = 10, MEDO = (() => { const L: { a: number; b: number; v: number }[] = []; for (let b = -7; b <= 7; b++) for (let a = -7; a <= 7; a++) { const d = hypot(a, b) * FC, w = d ? (a * FC * WIND.x + b * FC * WIND.z) / d : 0, v = 1 - Math.max(0, d - 1) / (ALCANCE * (1 + 0.35 * Math.max(0, w))); if (v > 0.03) L.push({ a, b, v }); } return L; })();
const TALLNESS = { tree: 6, palm: 4.6 } as const;
export interface Tree {
  p: number; t: PropType; x: number; z: number; s: number;
  st: 0 | 1 | 2; // de pé, tombada, sumida
  dir: number; at: number; cut: number; // rumo e hora da queda, altura do toco
  fire: number; life: number; char: number; // segundos de fogo que restam, duração total e quanto já virou carvão
  soma: number; lim: number; // calor recebido e quanto aguenta
  sai?: number; // uma obra passou por ela: a hora em que some do campo
}
/** Comprimento do tronco caído que serve de abrigo; segundos que a árvore cortada por uma obra fica no chão até a levarem, contados do primeiro golpe. */
const tronco = (t: Tree) => TALLNESS[t.t as "tree"] * t.s * (t.t === "tree" ? 0.62 : 0.95), LEVA = 4.5;
/** Barraca, carroça, caixote ou tronco caído. `de`: rumo de onde o fogo chegou; ela queima a partir daquele lado. */
export interface Movel { p: number; t: "tent" | "wagon" | "crate" | "log"; x: number; z: number; s: number; r: number; fire: number; life: number; char: number; soma: number; lim: number; de: number }
/** Segundos encostada nas chamas até pegar, segundos de fogo e a quantos metros do centro elas chegam. */
const MATERIA = { tent: { pega: [5, 10], dura: [24, 36], raio: 2.6 }, wagon: { pega: [12, 22], dura: [60, 90], raio: 2 }, crate: { pega: [9, 16], dura: [35, 55], raio: 0.9 }, log: { pega: [18, 34], dura: [70, 110], raio: 1.8 } } as const;
/** As oito casas em volta e quanto do calor vai para cada uma: a favor do vento, quase cinco vezes mais que contra. */
const VIZINHAS = [-1, 0, 1].flatMap((b) => [-1, 0, 1].filter((a) => a || b).map((a) => { const d = hypot(a, b); return { a, b, v: Math.exp((0.8 * (a * WIND.x + b * WIND.z)) / d) / d }; }));
/** Calor que uma casa em chamas passa por segundo, em quantos segundos ele se perde, e a secura abaixo da qual o capim não pega. */
const PASSA = 0.074, ESFRIA = 12, MOLHADO = 0.15;
/** Um balde: segundos de chama que tira no meio da poça, segundos que a terra fica molhada, e quantos deles cada parte de calor seca. */
const APAGA = 17, POCA = 80, SECA = 32;

export class Wild {
  trees: Tree[] = []; gone: number[] = []; // `gone`: cupins, caixotes e troncos desfeitos por explosões
  heat = new Float32Array(FW * FD); fuel = new Float32Array(FW * FD); ash = new Uint8Array(FW * FD);
  /** Calor sentido em cada ponto: 1 dentro das chamas, menos em volta. */
  glow = new Float32Array(FW * FD); private lit: number[] = [];
  /** Medo que o fogo mete em cada ponto: 1 nas chamas, 0 a uns 10 metros delas. */
  medo = new Float32Array(FW * FD); private assusta: number[] = []; versao = 0;
  /** Calor guardado por casa, a hora do último e o limite de cada uma. */
  private soma = new Float32Array(FW * FD); private toque = new Float32Array(FW * FD); private lim = new Float32Array(FW * FD); private vida = new Float32Array(FW * FD); private rel = 0; private novas: number[] = []; /** Até quando cada casa fica molhada. */ private molhado = new Float32Array(FW * FD);
  /** O que as obras tiraram do caminho, e quando. */ tirados = new Map<number, number>(); private levando: Tree[] = [];
  moveis: Movel[] = []; ardendo: Movel[] = []; perdidos = 0;
  burning: number[] = []; blazing: Tree[] = []; burned = 0; felled = 0; scorched = 0;
  /** O que mudou desde o último quadro, para o desenho. */
  fresh: number[] = []; touched: Tree[] = [];
  private cell = new Map<number, Tree[]>(); private ter: Terrain; private rng: Rng; private falls: { t: number; tree: Tree }[] = []; private nav = 0; private moved = false;

  constructor(ter: Terrain, seed: number) {
    this.ter = ter; this.rng = new Rng(seed ^ 0x51f3); const q = new Rng(seed ^ 0x2c9b); for (let i = 0; i < this.lim.length; i++) this.lim[i] = 0.55 + 0.9 * q.next();
    ter.props.forEach((p, i) => { if ((p.t !== "tent" && p.t !== "wagon" && p.t !== "crate" && p.t !== "log") || (p.t === "tent" && p.s > 1.2)) return; /* as do hospital, sempre molhadas, não pegam */ const M = MATERIA[p.t]; this.moveis.push({ p: i, t: p.t, x: p.x, z: p.z, s: p.s, r: p.r, fire: 0, life: 0, char: 0, soma: 0, lim: q.range(M.pega[0], M.pega[1]), de: 0 }); });
    ter.props.forEach((p, i) => { if (p.t !== "tree" && p.t !== "palm" && p.t !== "bush") return; const t: Tree = { p: i, t: p.t, x: p.x, z: p.z, s: p.s, st: 0, dir: 0, at: 0, cut: 0, fire: 0, life: 0, char: 0, soma: 0, lim: -Math.log(1 - 0.98 * q.next()) }; this.trees.push(t); const k = this.id(p.x, p.z), l = this.cell.get(k); if (l) l.push(t); else this.cell.set(k, [t]); });
    for (let j = 0; j < FD; j++) for (let i = 0; i < FW; i++) {
      const x = i * FC + 1, z = j * FC + 1, h = ter.at(x, z); if (h < 0.35) continue;
      let f = smooth(0.35, 1.1, h) * smooth(0.36, 0.6, fbm(x / 24 + 7, z / 24 + 31, 3)) * (0.75 + 0.25 * woodDensity(x, z)) + Math.min(0.5, ter.veg[ter.idx(x, z)]); // manchas secas e manchas úmidas
      if (z > 335 && x > 130 && x < 385) f *= 0.15; if ([...HOSPITAL, ...DEPOT].some((q) => hypot(q.x - x, q.z - z) < 16)) f = 0;
      this.fuel[j * FW + i] = clamp(f, 0, 1);
    }
  }
  private id(x: number, z: number) { return clamp((z / FC) | 0, 0, FD - 1) * FW + clamp((x / FC) | 0, 0, FW - 1); }
  /** Calor no corpo de quem está em (x, z). Dentro da vala as chamas passam por cima. */
  warmth(x: number, z: number) { const g = this.glow[this.id(x, z)]; return g && this.ter.dig[this.ter.idx(x, z)] < -0.3 ? g * 0.4 : g; }
  get alight() { return this.lit.length > 0; }
  /** Quanto o fogo ameaça quem fica parado em (x, z): 1 nas chamas, menos quanto mais longe, 0 a `SEGURO` metros delas. O vento o empurra, e do lado para onde sopra ele conta mais perto. */
  perigo(x: number, z: number) {
    if (!this.lit.length) return 0; const n = Math.ceil((SEGURO * 1.3) / FC), X = (x / FC) | 0, Z = (z / FC) | 0; let v = 0;
    for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const i = X + a, j = Z + b; if (i < 0 || j < 0 || i >= FW || j >= FD || this.glow[j * FW + i] < 0.4) continue; const dx = x - (i * FC + 1), dz = z - (j * FC + 1), d = hypot(dx, dz), w = d > 0.1 ? (dx * WIND.x + dz * WIND.z) / d : 0; v = Math.max(v, 1 - d / (SEGURO * (1 + 0.3 * Math.max(0, w)))); }
    return v;
  }
  /** O medo do fogo em (x, z). No fundo da vala as chamas passam por cima; no chão já queimado, nada mais vai pegar. */
  receio(x: number, z: number) { const i = this.id(x, z), m = this.medo[i]; return m && this.ter.dig[this.ter.idx(x, z)] < -0.3 ? m * 0.35 : m; }
  private teme() {
    const M = this.medo, L = this.assusta, H = this.heat; for (const k of L) M[k] = 0; L.length = 0; this.versao++;
    const foco = (X: number, Z: number, f: number) => { for (const { a, b, v } of MEDO) { const x = X + a, z = Z + b; if (x < 0 || z < 0 || x >= FW || z >= FD) continue; const k = z * FW + x, q = v * f * (this.ash[k] ? 0.92 : 1); if (q > M[k]) { if (!M[k]) L.push(k); M[k] = q; } } };
    for (const i of this.burning) { const X = i % FW, Z = (i / FW) | 0; if (X && Z && X < FW - 1 && Z < FD - 1 && H[i - 1] > 0 && H[i + 1] > 0 && H[i - FW] > 0 && H[i + FW] > 0) { if (!M[i]) L.push(i); M[i] = 1; continue; } foco(X, Z, 0.78 + 0.22 * Math.min(1, H[i] / 4)); } // no miolo do incêndio basta a própria casa
    for (const t of this.blazing) foco((t.x / FC) | 0, (t.z / FC) | 0, (t.t === "bush" ? 0.85 : 1) * Math.min(1, 0.5 + t.fire / 10)); for (const q of this.hearths) foco((q.x / FC) | 0, (q.z / FC) | 0, 0.75); for (const q of this.ardendo) foco((q.x / FC) | 0, (q.z / FC) | 0, q.t === "crate" ? 0.75 : 1);
  }
  private shine() {
    const G = this.glow, L = this.lit, set = (X: number, Z: number, v: number) => { if (X < 0 || Z < 0 || X >= FW || Z >= FD) return; const k = Z * FW + X; if (!G[k]) L.push(k); if (v > G[k]) G[k] = v; };
    for (const k of L) G[k] = 0; L.length = 0;
    for (const i of this.burning) { const X = i % FW, Z = (i / FW) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) set(X + a, Z + b, a || b ? 0.45 : 1); }
    for (const t of this.blazing) { const X = (t.x / FC) | 0, Z = (t.z / FC) | 0, r = t.t === "bush" ? 1 : 2; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const d = hypot((X + a) * FC + 1 - t.x, (Z + b) * FC + 1 - t.z); if (t.t === "bush" ? d < 2.4 : d < 4) set(X + a, Z + b, d < (t.t === "bush" ? 1.4 : 2.3) ? 1 : 0.45); } }
    for (const q of this.hearths) set((q.x / FC) | 0, (q.z / FC) | 0, 1);
    for (const q of this.ardendo) this.emVolta(q, 1.7, (X, Z, d) => set(X, Z, d <= MATERIA[q.t].raio ? 1 : 0.45));
    this.teme(); const N = this.ter.fire, M = this.medo; N.fill(0); for (const k of this.assusta) { const i = (((k / FW) | 0) * FC / NC | 0) * NW + ((k % FW) * FC / NC | 0), v = G[k] > 0.2 ? 1 : M[k] > 0.3 ? M[k] * 0.6 : 0; if (v > N[i]) N[i] = v; }
  }
  /** As casas a até `mais` metros das chamas de um objeto. */
  private emVolta(q: Movel, mais: number, fn: (X: number, Z: number, d: number) => void) { const R = MATERIA[q.t].raio + mais, X = (q.x / FC) | 0, Z = (q.z / FC) | 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const d = a || b ? hypot((X + a) * FC + 1 - q.x, (Z + b) * FC + 1 - q.z) : 0; if (d <= R && X + a >= 0 && Z + b >= 0 && X + a < FW && Z + b < FD) fn(X + a, Z + b, d); } }
  /** Calor sem o abrigo da vala: o que sente uma peça de pano ou madeira. */
  glowAt(x: number, z: number) { return this.glow[this.id(x, z)]; }
  /** Peças das trincheiras em chamas: esquentam em volta como o mato. */
  hearths: { x: number; z: number }[] = [];
  hot(x: number, z: number) { return this.heat[this.id(x, z)] > 0; }
  treesNear(x: number, z: number, r: number, fn: (t: Tree, d: number) => void) {
    for (let j = Math.max(0, ((z - r) / FC) | 0); j <= Math.min(FD - 1, (z + r) / FC); j++) for (let i = Math.max(0, ((x - r) / FC) | 0); i <= Math.min(FW - 1, (x + r) / FC); i++) for (const t of this.cell.get(j * FW + i) ?? []) { const d = hypot(t.x - x, t.z - z); if (d <= r) fn(t, d); }
  }

  /** Quanto falta para o capim desta casa pegar: 0 frio, 1 prestes a acender. */
  seca(i: number) { return this.soma[i] ? clamp((this.soma[i] * Math.exp((this.toque[i] - this.rel) / ESFRIA)) / ((1.7 - this.fuel[i]) * this.lim[i]), 0, 1) : 0; }
  /** Que parte da queima desta casa já passou, de 0 a 1. */
  vidaDe(i: number) { return this.vida[i] ? clamp(1 - this.heat[i] / this.vida[i], 0, 1) : 0; }
  /** O capim daqui ainda pode pegar? */
  pega(x: number, z: number) { const i = this.id(x, z), T = this.ter, k = T.idx(x, z); return !this.heat[i] && !this.ash[i] && this.fuel[i] >= MOLHADO && this.molhado[i] <= this.rel && T.H[k] >= 0.15 && T.dig[k] >= -0.3; }
  /** A terra daqui está molhada? */
  umida(x: number, z: number) { return this.molhado[this.id(x, z)] > this.rel; }
  /** Um balde de água em (x, z), jogado no rumo (dx, dz): tira calor das chamas e molha o chão em volta. Devolve quantas casas e moitas se apagam. */
  molha(x: number, z: number, dx = 0, dz = 0) {
    let n = 0; const X = (x / FC) | 0, Z = (z / FC) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const i = X + a, j = Z + b; if (i < 0 || j < 0 || i >= FW || j >= FD) continue; const ex = i * FC + 1 - x, ez = j * FC + 1 - z, l = ex * dx + ez * dz, k = 1 - hypot(l * 0.75, dx || dz ? ex * dz - ez * dx : hypot(ex, ez)) / 2.7, q = j * FW + i; if (k < 0.12) continue; // a poça se alonga para onde a água foi jogada
      if (this.heat[q] > 0.02 && (this.heat[q] -= APAGA * k) <= 0.02) { this.heat[q] = 0.01; n++; } this.soma[q] = 0; this.molhado[q] = Math.min(this.rel + 2 * POCA, Math.max(this.rel, this.molhado[q]) + POCA * Math.min(1, k * 1.25));
    }
    this.treesNear(x, z, 1.9, (t) => { t.soma = 0; if (t.t === "bush" && t.fire > 0.02 && (t.fire -= 9) <= 0.02) { t.fire = 0.01; n++; } });
    for (const m of this.ardendo) if (hypot(m.x - x, m.z - z) < MATERIA[m.t].raio + 0.8 && m.fire > 0 && (m.fire -= 9) <= 0) { m.fire = 0; n++; if (m.char > 0.6) { m.char = 1; this.desfaz(m); } } return n;
  }
  private aquece(j: number, q: number) {
    if (this.heat[j] > 0 || this.ash[j] || this.fuel[j] < MOLHADO) return; if (this.molhado[j] > this.rel) { this.molhado[j] -= q * SECA; return; } /* o calor primeiro seca a terra */ const dt = this.rel - this.toque[j]; this.toque[j] = this.rel;
    if ((this.soma[j] = (dt > 0 ? this.soma[j] * Math.exp(-dt / ESFRIA) : this.soma[j]) + q) > (1.7 - this.fuel[j]) * this.lim[j]) this.novas.push(j);
  }
  /** Um objeto pega fogo; `x`, `z`: de onde ele veio. */
  acende(m: Movel, x: number, z: number) { if (m.fire > 0 || m.char > 0 || this.gone.includes(m.p)) return false; const D = MATERIA[m.t].dura; m.life = m.fire = this.rng.range(D[0], D[1]) * m.s; m.char = 0.01; m.de = Math.atan2(x - m.x, z - m.z); this.ardendo.push(m); this.perdidos++; return true; }
  /** O que sobra não serve mais de abrigo nem esconde ninguém. */
  private desfaz(m: Movel) {
    const T = this.ter, c = Math.cos(m.r), s = Math.sin(m.r); this.moved = true;
    if (m.t === "tent") this.thin(m.x, m.z, 1.8 * m.s); else if (m.t === "crate") T.setCover(m.x, m.z, 0); else if (m.t === "log") for (let k = -2.2; k <= 2.2; k += 0.7) T.setCover(m.x + c * k * m.s, m.z - s * k * m.s, 0.2); else for (let k = -1.6; k <= 1.6; k += 0.8) for (const l of [-0.5, 0.5]) T.setCover(m.x + c * k + s * l, m.z - s * k + c * l, 0.4);
  }

  /** Acende o capim; `sure` ignora a umidade. Vala, água e chão já queimado não pegam. */
  ignite(x: number, z: number, sure = false): boolean {
    const i = this.id(x, z), T = this.ter, k = T.idx(x, z); if (this.heat[i] > 0 || this.ash[i] || T.H[k] < 0.15 || T.dig[k] < -0.3 || this.molhado[i] > this.rel) return false;
    const f = this.fuel[i]; if (f < 0.04 || (!sure && this.rng.next() > f)) return false;
    this.heat[i] = this.vida[i] = 7 + f * 9 + woodDensity(x, z) * 10; this.burning.push(i); this.burned++; this.moved = true; return true;
  }
  torch(t: Tree) { if (t.fire > 0 || t.char > 0 || t.st === 2 || t.sai !== undefined) return; t.life = t.fire = t.t === "bush" ? this.rng.range(9, 16) : this.rng.range(35, 70); this.blazing.push(t); this.touched.push(t); this.scorched++; }
  /** Derruba a árvore para o rumo `dir`. O tronco vira abrigo no chão. */
  fell(t: Tree, dir: number, now: number, cut = 0.6) {
    if (t.st) return; const T = this.ter; this.touched.push(t); this.moved = true;
    if (t.t === "bush") { t.st = 2; this.thin(t.x, t.z, 1.2 * t.s); return; }
    t.st = 1; t.dir = dir; t.at = now; t.cut = clamp(cut, 0.35, 1.8); this.felled++;
    T.setCover(t.x, t.z, Math.min(0.9, t.cut)); this.falls.push({ t: now + 1.5, tree: t });
  }
  /** A obra chegou a este objeto: ele deixa o caminho, o abrigo e o fogo. A árvore de pé tomba para `dir`, sem ferir ninguém nem virar abrigo, e é levada; o resto afunda. `t`: a planta, se for uma. */
  tira(i: number, dir: number, now: number, t?: Tree) {
    const p = this.ter.props[i]; if (this.tirados.has(i)) return; this.tirados.set(i, now); this.moved = true;
    if (!t) { if (p.t === "reed") this.thin(p.x, p.z, 1); if (!this.gone.includes(i)) this.perde(i); return; }
    if (t.fire > 0) { t.fire = 0; this.blazing = this.blazing.filter((o) => o !== t); } this.falls = this.falls.filter((f) => f.tree !== t); t.sai = now; this.touched.push(t);
    if (t.t === "bush") { if (t.st !== 2) this.thin(t.x, t.z, 1.2 * t.s); t.st = 2; return; }
    if (t.st) { const L = tronco(t); for (let q = 0.9; q <= L; q += 0.7) { const x = t.x + Math.sin(t.dir) * q, z = t.z + Math.cos(t.dir) * q; if (this.ter.cov[this.ter.idx(x, z)] === 0.5) this.ter.setCover(x, z, 0); } } else { t.st = 1; t.dir = dir; t.at = now; t.cut = 0.35; t.sai = now + LEVA; }
    this.ter.setCover(t.x, t.z, 0); this.levando.push(t);
  }
  /** Cupim, caixote, tronco ou touceira que deixa de existir, com o abrigo que dava. */
  private perde(i: number) { const p = this.ter.props[i], m = this.moveis.find((q) => q.p === i); this.gone.push(i); if (m) { m.fire = 0; m.char = 1; } if (p.t === "log") for (let k = -2.2; k <= 2.2; k += 0.7) this.ter.setCover(p.x + Math.cos(p.r) * k * p.s, p.z - Math.sin(p.r) * k * p.s, 0); else if (p.t !== "reed") this.ter.setCover(p.x, p.z, 0); }
  /** O mato some e deixa ver através. */
  private thin(x: number, z: number, r: number) { const T = this.ter; for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (i >= 0 && j >= 0 && i < GW && j < GD && hypot(i - x, j - z) <= r) T.veg[j * GW + i] *= 0.25; }

  /** Explosão de granada em (x, z): quebra, derruba e às vezes acende. */
  blast(x: number, z: number, now: number, power = 1) {
    const r = this.rng;
    this.treesNear(x, z, 5.5 * power, (t, d) => {
      if (t.st === 2) return; const away = Math.atan2(t.x - x, t.z - z) + r.range(-0.35, 0.35);
      if (t.t === "bush") { if (d < 2.4 * power) this.fell(t, 0, now); else if (d < 4 && r.next() < 0.25) this.torch(t); return; }
      if (!t.st && r.next() < (d < 1.7 ? 0.95 : 0.6 * (1 - d / (5.5 * power)))) this.fell(t, away, now, r.range(0.4, 1.1));
      if (d < 4.5 && r.next() < 0.28) this.torch(t);
    });
    for (const m of this.moveis) { const d = hypot(m.x - x, m.z - z); if (d < 3.4 * power && r.next() < (m.t === "tent" ? 0.45 : m.t === "log" ? 0.08 : 0.25)) this.acende(m, x, z); }
    for (let k = 0; k < 3; k++) if (r.next() < 0.3) this.ignite(x + r.range(-3, 3), z + r.range(-3, 3));
    this.ter.props.forEach((p, i) => { if ((p.t === "mound" || p.t === "crate" || p.t === "log") && hypot(p.x - x, p.z - z) < 1.7 * power && !this.gone.includes(i)) this.perde(i); });
  }

  /** Um passo de meio segundo. `crush` recebe cada trecho de tronco que bate no chão. */
  step(dt: number, now: number, crush: (x: number, z: number) => void) {
    const T = this.ter, r = this.rng; if (this.levando.length) this.levando = this.levando.filter((t) => { if (now < t.sai! + 1.1) return true; t.st = 2; return false; });
    for (let k = this.falls.length - 1; k >= 0; k--) {
      const f = this.falls[k]; if (f.t > now) continue; this.falls.splice(k, 1); const t = f.tree, L = tronco(t), ux = Math.sin(t.dir), uz = Math.cos(t.dir);
      for (let q = 0.9; q <= L; q += 0.7) { const x = t.x + ux * q, z = t.z + uz * q; if (x < 1 || z < 1 || x > W - 1 || z > D - 1) break; crush(x, z); if (T.cov[T.idx(x, z)] < 0.5) { T.cov[T.idx(x, z)] = 0.5; T.addCover(Math.round(x), Math.round(z), 0.5); } }
    }
    this.rel += dt;
    if (!this.burning.length && !this.blazing.length && !this.ardendo.length) { for (const m of this.moveis) if (m.soma) m.soma = Math.max(0, m.soma - dt * 0.3); if (this.lit.length || this.hearths.length) { this.shine(); if (!this.lit.length) T.navDirty = true; } /* apagou tudo: as rotas esquecem o fogo */ if (this.moved && (this.nav -= dt) <= 0) { this.moved = false; this.nav = 6; T.navDirty = true; } return; }
    const damp = 1 / (1 + this.burning.length / 220), B = this.burning; let n = 0;
    for (let k = 0, m = B.length; k < m; k++) {
      const i = B[k], cx = i % FW, cz = (i / FW) | 0, x = cx * FC + 1, z = cz * FC + 1; this.heat[i] -= dt;
      const k0 = 1 - this.heat[i] / this.vida[i], pot = dt * PASSA * damp * Math.min(1, 0.25 + k0 * 4) * Math.min(1, (1 - k0) / 0.4) * (0.4 + 0.6 * this.fuel[i]); // fraco ao pegar, forte no meio, morrendo no fim
      if (pot > 0) for (const { a, b, v: q } of VIZINHAS) { const v = pot * q;
        const X = cx + a, Z = cz + b; if (X >= 0 && Z >= 0 && X < FW && Z < FD) this.aquece(Z * FW + X, v);
      }
      for (const t of this.cell.get(i) ?? []) if (!t.fire && !t.char && (t.soma += dt * (t.t === "bush" ? 0.2 : t.st ? 0.05 : 0.028)) > t.lim) this.torch(t);
      T.puff(x, z, 0.1 * dt * 2);
      if (this.heat[i] <= 0) { this.heat[i] = 0; this.ash[i] = 1; this.fresh.push(i); this.moved = true; for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const v = (cz * FC + q) * GW + cx * FC + p; T.veg[v] *= 0.3; } }
    }
    for (const i of B) if (this.heat[i] > 0) B[n++] = i; B.length = n;
    n = 0;
    for (const t of [...this.blazing]) {
      t.fire -= dt; t.char = clamp(1 - t.fire / t.life, 0.02, 1); this.touched.push(t); T.puff(t.x, t.z, 0.12 * dt * 2);
      if (t.t !== "bush") { // de copa em copa, e brasas que caem no capim
        this.treesNear(t.x, t.z, 5.5, (o, d) => { if (o !== t && !o.fire && !o.char && o.st !== 2 && (o.soma += dt * 0.016 * (1 + 0.8 * (((o.x - t.x) * WIND.x + (o.z - t.z) * WIND.z) / (d || 1))) * (1.3 - d / 6)) > o.lim) this.torch(o); });
        if (r.next() < dt * 0.06) this.ignite(t.x + r.range(-2, 2), t.z + r.range(-2, 2)); if (r.next() < dt * 0.012) this.ignite(t.x + WIND.x * r.range(3, 9), t.z + r.range(-3, 3));
      } else if (r.next() < dt * 0.1) this.ignite(t.x + r.range(-1.5, 1.5), t.z + r.range(-1.5, 1.5));
      if (t.fire <= 0) { t.fire = 0; t.char = 1; if (t.t === "bush") { t.st = 2; this.thin(t.x, t.z, 1.2 * t.s); } else if (!t.st && r.next() < 0.4) this.fell(t, r.range(0, 6.28), now, r.range(0.4, 1.4)); }
    }
    for (const t of this.blazing) if (t.fire > 0) this.blazing[n++] = t; this.blazing.length = n;
    for (const m of this.ardendo) {
      if (m.fire > 0) { m.fire -= dt; m.char = clamp(1 - m.fire / m.life, 0.01, 1); T.puff(m.x, m.z, 0.12 * dt * 2); this.emVolta(m, 1.2, (X, Z) => this.aquece(Z * FW + X, dt * PASSA * damp * 1.2)); if (m.fire <= 0) { m.fire = 0; m.char = 1; this.desfaz(m); } }
    }
    this.ardendo = this.ardendo.filter((m) => m.fire > 0); for (const j of this.novas) this.ignite((j % FW) * FC + 1, ((j / FW) | 0) * FC + 1, true); this.novas.length = 0;
    this.shine(); for (const m of this.moveis) if (!m.char) { // o que está encostado nas chamas esquenta; longe delas, esfria
      const R = MATERIA[m.t].raio * 0.7; let v = this.glowAt(m.x, m.z), dx = 0, dz = 0; for (let k = 0; k < 4; k++) { const a = Math.sin(k * 1.571) * R, b = Math.cos(k * 1.571) * R, g = this.glowAt(m.x + a, m.z + b); v = Math.max(v, g); dx += a * g; dz += b * g; }
      if (v > 0.4) { if ((m.soma += dt * v) > m.lim) this.acende(m, m.x + dx, m.z + dz); } else if (m.soma) m.soma = Math.max(0, m.soma - dt * 0.3);
    }
    this.nav -= dt; if (this.moved && this.nav <= 0) { this.moved = false; this.nav = 8; T.navDirty = true; }
  }
}
