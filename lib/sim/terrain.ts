// Campo de Tuiuti (24/05/1866), comprimido para 520 x 400 m.
// x cresce para leste, z cresce para sul. Nível da água = 0.
import { Rng, clamp, fbm, smooth, hypot } from "./rng.ts";

export const W = 520, D = 400, GW = W + 1, GD = D + 1;
/** Hospitais, atrás de cada linha. */
export const HOSPITAL = [{ x: 263, z: 338 }, { x: 182, z: 15 }] as const;
/** Paióis: de onde saem os cartuchos. */
export const DEPOT = [{ x: 228, z: 335 }, { x: 216, z: 15 }] as const;
/** Cozinhas: duas por lado, junto das barracas. */
export const KITCHEN = [{ side: 0, x: 188, z: 336 }, { side: 0, x: 322, z: 338 }, { side: 1, x: 122, z: 11 }, { side: 1, x: 292, z: 10 }] as const;
/** Cercado dos prisioneiros, na retaguarda de quem os prende. */
export const PEN = [{ x: 120, z: 368 }, { x: 345, z: 11 }] as const;
const CLEAR = [...HOSPITAL, ...DEPOT], kept = (x: number, z: number) => CLEAR.some((h) => Math.abs(h.x - x) < 11 && Math.abs(h.z - z) < 12) || KITCHEN.some((h) => hypot(h.x - x, h.z - z) < 6) || PEN.some((h) => Math.abs(h.x - x) < 13 && Math.abs(h.z - z) < 10);
export const NC = 4, NW = W / NC, ND = D / NC; // malha de navegação

export type PropType = "tree" | "palm" | "bush" | "reed" | "mound" | "log" | "tent" | "wagon" | "crate";
export interface Prop { t: PropType; x: number; z: number; s: number; r: number }
export interface Station { x: number; z: number; p: number; cells: { i: number; d: number }[]; /** Sem parapeito para a frente, ou para trás na de dois lados: ver parede.ts. */ rota?: boolean; rotaT?: boolean; /** A granada caiu só no parapeito: a vaga segue cavada, mas falta esta parte de pá para refazê-lo. */ pede?: number }
/** Tipo de obra: 0 vala, 1 barricada de gabiões, 2 estacas, 3 ponte. As duas primeiras abrigam tropa. */
export type Kind = 0 | 1 | 2 | 3;
export const WORKS = ["Trincheira", "Barricada", "Estacas", "Ponte"] as const;
/** Segundos de trabalho de um homem por vaga. */
export const LABOR = [36, 60, 40, 60] as const;
export interface Cover { x: number; z: number; h: number }
/** Faixa de passagem: a esta distância atrás de quem atira. */
export const LANE = 0.95;
/** Vala de dois lados: a esta distância do eixo fica cada uma das duas fileiras, de costas uma para a outra; passa-se pelo meio. */
export const FILA = 0.75;
/** Onde se passa numa obra que abriga tropa, em metros atrás do eixo. */
export const faixa = (t: Trench) => (t.kind > 1 || t.dois ? 0 : LANE);
/** Segundos de um homem em cada vaga: duas barreiras pedem mais terra. */
export const trabalho = (t: Trench) => LABOR[t.kind] * (t.dois ? 1.6 : 1);
export interface Trench { /** Já esteve pronta: o que falta é conserto. */ feita?: boolean; /** Quantas granadas já caíram nela ou rente a ela. */ golpes?: number; /** Barreira dos dois lados: guarda a frente e as costas. */ dois?: boolean; raze: boolean; kind: Kind; id: number; side: number; face: number; st: Station[]; up: number; want: boolean; off: number; lip: number[]; a: { x: number; z: number }; b: { x: number; z: number }; /** Comprimento, rumo de a até b e frente: não mudam depois de traçada. */ L: number; ux: number; uz: number; fx: number; fz: number; /** Terra do dormitório: fora das vagas, para uma granada na vala não o encher. */ sala?: Station } // up: sacos de areia, 0 a 1

const medidas = (a: { x: number; z: number }, b: { x: number; z: number }, face: number) => { const L = hypot(b.x - a.x, b.z - a.z); return { L, ux: (b.x - a.x) / L, uz: (b.z - a.z) / L, fx: Math.sin(face), fz: Math.cos(face) }; };
const segDist = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az, t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return hypot(px - ax - dx * t, pz - az - dz * t);
};
const g = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));

export const esteroZ = (x: number) => 56 + 13 * Math.sin(x / 58) + 6 * Math.sin(x / 23 + 1);
const FORDS = [95, 280, 440];

export function woodDensity(x: number, z: number) {
  const edge = 128 + (fbm(z / 45 + 4, 2.5, 3) - 0.5) * 70;
  let d = smooth(edge + 8, edge - 14, x) * smooth(58, 92, z) * smooth(352, 318, z);
  d *= smooth(0.8, 1.15, hypot((x - 48) / 34, (z - 200) / 42)); // Potrero Pires: clareira na mata
  d *= smooth(3, 8, segDist(x, z, 60, 200, 140, 212)); // picada
  d *= smooth(3, 7, segDist(x, z, 95, 70, 62, 180));
  // ilhas de mato
  d = Math.max(d, 0.8 * g(hypot(x - 196, z - 128), 12), 0.75 * g(hypot(x - 352, z - 236), 11), 0.8 * g(hypot(x - 470, z - 130), 20));
  return d;
}
export const palmDensity = (x: number, z: number) => smooth(375, 425, x + (fbm(x / 30, z / 30, 2) - 0.5) * 50) * smooth(95, 130, z) * smooth(330, 290, z);

const casa = (x: number, z: number) => clamp((z / NC) | 0, 0, ND - 1) * NW + clamp((x / NC) | 0, 0, NW - 1);
/** Caminhos até uma casa. Espalha-se a partir dela só até alcançar as casas perguntadas; o que já alcançou é definitivo. */
export class Mapa {
  private cost: Float32Array; private extra: Float32Array; private alvo: number; private dist: Float64Array | null = null; private next!: Int32Array; private heap: number[] = []; private key: number[] = [];
  constructor(cost: Float32Array, extra: Float32Array, alvo: number) { this.cost = cost; this.extra = extra; this.alvo = alvo; }
  /** A casa seguinte a esta no caminho, ou -1 no destino. */
  de(i: number) { if (!this.dist || (this.heap.length && this.dist[i] > this.key[0])) this.anda(i); return this.next[i]; }
  todo() { this.anda(-1); return this.next; }
  private anda(ate: number) {
    if (!this.dist) { this.dist = new Float64Array(NW * ND).fill(1e9); this.next = new Int32Array(NW * ND).fill(-1); this.dist[this.alvo] = 0; this.heap.push(this.alvo); this.key.push(0); }
    const { cost, extra, dist, next, heap, key } = this;
    while (heap.length) {
      const i = heap[0], k = key[0]; if (ate >= 0 && dist[ate] <= k) return; const li = heap.pop()!, lk = key.pop()!, L = heap.length;
      if (L) {
        let c = 0; for (;;) { let m = c * 2 + 1; if (m >= L) break; let q = key[m]; if (m + 1 < L && key[m + 1] < q) q = key[++m]; if (q >= lk) break; heap[c] = heap[m]; key[c] = q; c = m; }
        heap[c] = li; key[c] = lk;
      }
      if (k > dist[i]) continue;
      const x = i % NW, z = (i / NW) | 0, a0 = x ? -1 : 0, a1 = x < NW - 1 ? 1 : 0, b1 = z < ND - 1 ? 1 : 0;
      for (let b = z ? -1 : 0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
        const j = i + b * NW + a; if (dist[j] <= k) continue; // já definitiva (ou a própria)
        const nd = k + (cost[j] + extra[j]) * (a && b ? 1.414 : 1); if (nd >= dist[j]) continue;
        dist[j] = nd; next[j] = i; let c = heap.length; heap.push(j); key.push(nd);
        while (c > 0) { const p = (c - 1) >> 1, q = key[p]; if (q <= nd) break; heap[c] = heap[p]; key[c] = q; c = p; }
        heap[c] = j; key[c] = nd;
      }
    }
  }
}

export class Terrain {
  base = new Float32Array(GW * GD);
  dig = new Float32Array(GW * GD);
  H = new Float32Array(GW * GD);
  cov = new Float32Array(GW * GD); // altura de obstáculos sólidos
  bags = new Float32Array(GW * GD); // sacos de areia: cobrem quem está atrás, com seteiras para atirar
  veg = new Float32Array(GW * GD); // opacidade por metro
  mud = new Float32Array(GW * GD);
  navCost = new Float32Array(NW * ND); // trocada inteira a cada buildNav: os mapas já pedidos seguem com a sua
  smoke = new Float32Array(NW * ND); fire = new Float32Array(NW * ND); // quadras em chamas (1) e perto delas (menos), que as rotas contornam
  private navBase = new Float32Array(NW * ND);
  obst = new Float32Array(GW * GD).fill(1); // estacas e barricadas travam o passo
  covers: Cover[] = []; private cgrid = new Map<number, Cover[]>();
  props: Prop[] = [];
  trenches: Trench[] = []; private ids = 0; private dig0!: Float32Array; private mud0!: Float32Array;
  front = [new Float32Array(NW * ND), new Float32Array(NW * ND)]; // chão batido pelos nossos próprios tiros, diante das valas de cada lado
  digVersion = 0; bagVersion = 0; workVersion = 0; navDirty = false;
  dirty: number[] = [];

  constructor(seed = 1866) {
    const rng = new Rng(seed);
    for (let z = 0; z < GD; z++) for (let x = 0; x < GW; x++) {
      const i = z * GW + x;
      let h = 1.7 + (fbm(x / 70, z / 70, 4) - 0.5) * 2.6 + (fbm(x / 14, z / 14, 3) - 0.5) * 0.55;
      // lombada aliada ao sul, elevação central e coxilhas laterais
      const ridge = 300 + 12 * Math.sin(x / 75);
      h += 6.2 * g(z - ridge, 25) * (0.72 + 0.28 * Math.cos((x - 260) / 130));
      h += 5 * g(hypot((x - 250) / 1.6, z - 172), 21);
      h += 3.2 * g(hypot(x - 405, (z - 205) / 1.4), 24);
      h += 2.4 * g(hypot(x - 165, (z - 250) / 1.3), 20);
      h += 1.2 * smooth(40, 10, z);
      // sangas secas: defiladas naturais, nunca abaixo do nível d'água
      const dry = h;
      h -= 1.7 * smooth(6.5, 1.5, segDist(x, z, 134, 214, 190, 203) + (fbm(x / 9, z / 9, 2) - 0.5) * 2);
      h -= 1.7 * smooth(6.5, 1.5, segDist(x, z, 190, 203, 226, 222) + (fbm(x / 9, z / 9, 2) - 0.5) * 2);
      h -= 1.5 * smooth(6, 1.5, segDist(x, z, 322, 196, 378, 176) + (fbm(x / 9, z / 9, 2) - 0.5) * 2);
      h = Math.max(h, Math.min(dry, 0.35));
      // estero
      const ed = Math.abs(z - esteroZ(x)) + (fbm(x / 12, z / 12, 2) - 0.5) * 9;
      let ford = 0; for (const f of FORDS) ford = Math.max(ford, g(x - f, 9));
      const bottom = -1.15 + ford * 0.85;
      h += (bottom - h) * smooth(24, 9, ed);
      // lagoa Tuiuti e banhado do leste
      h += (-0.95 - h) * smooth(1.35, 0.75, hypot((x - 325) / 24, (z - 128) / 15) + (fbm(x / 10, z / 10, 2) - 0.5) * 0.4);
      h += (-0.3 - h) * smooth(1.4, 0.7, hypot((x - 478) / 30, (z - 262) / 40) + (fbm(x / 10, z / 10, 2) - 0.5) * 0.5);
      this.base[i] = h;
      this.mud[i] = smooth(0.75, 0.1, h);
    }
    this.H.set(this.base);
    // fosso de Mallet: escavado de antemão, parapeito para o lado aliado
    this.carve(212, 259, 308, 259, 1.45, 1.7, 0.95, 0, 1);
    for (const cx of [224, 248, 272, 296]) // atrás do parapeito de Mallet também há lugar para atiradores
      this.trenches.push({ raze: false, kind: 0, id: this.ids++, side: 0, face: Math.PI, up: 0, want: false, off: 1.15, a: { x: cx + 12, z: 263.1 }, b: { x: cx - 12, z: 263.1 }, ...medidas({ x: cx + 12, z: 263.1 }, { x: cx - 12, z: 263.1 }, Math.PI), lip: Array.from({ length: 25 }, (_, k) => 262 * GW + cx - 12 + k), st: Array.from({ length: 24 }, (_, k) => ({ x: cx - (k - 11.5), z: 263.1, p: 1, cells: [] })) });
    this.dig0 = this.dig.slice(); this.mud0 = this.mud.slice();
    this.populate(rng); this.bivouac();
    this.buildNav();
  }

  private carve(ax: number, az: number, bx: number, bz: number, half: number, depth: number, para: number, nx: number, nz: number) {
    for (let z = Math.floor(Math.min(az, bz)) - 6; z <= Math.max(az, bz) + 6; z++) for (let x = Math.floor(Math.min(ax, bx)) - 6; x <= Math.max(ax, bx) + 6; x++) {
      if (x < 0 || z < 0 || x >= GW || z >= GD) continue;
      const d = segDist(x, z, ax, az, bx, bz), s = (x - ax) * nx + (z - az) * nz, i = z * GW + x;
      if (d <= half) this.dig[i] = -depth; else if (s > 0 && d <= half + 1.6) this.dig[i] = para;
      this.H[i] = this.base[i] + this.dig[i];
    }
  }

  /** Barracas paraguaias: duas fileiras rente à borda norte, onde o chão é seco e limpo. */
  private bivouac() {
    let n = 0; for (const z of [5.5, 13.5]) for (let x = 62; x < 440 && n < 34; x += 12) {
      let ok = !kept(x, z) && !DEPOT.some((d) => Math.abs(d.x - x) < 12); for (let j = -3; j <= 3 && ok; j++) for (let i = -3; i <= 3; i++) { const k = this.idx(x + i, z + j); if (this.cov[k] > 0.3 || this.H[k] < 0.5) { ok = false; break; } } if (!ok) continue;
      n++; const r = ((x * 7) % 13) / 60 - 0.1; this.props.push({ t: "tent", x, z, s: 1, r }); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (hypot(i, j) <= 1.8) { const k = this.idx(x + i, z + j); this.veg[k] = Math.max(this.veg[k], 1.2); }
    }
  }
  private populate(rng: Rng) {
    const add = (t: PropType, x: number, z: number, s = 1, r = rng.range(0, 6.28)) => {
      if (x < 2 || z < 2 || x > W - 2 || z > D - 2 || (t !== "reed" && kept(x, z))) return;
      this.props.push({ t, x, z, s, r });
    };
    const disc = (x: number, z: number, r: number, v: number) => {
      for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++)
        if (i >= 0 && j >= 0 && i < GW && j < GD && hypot(i - x, j - z) <= r) { const k = j * GW + i; this.veg[k] = Math.max(this.veg[k], v); }
    };
    const solid = (x: number, z: number, h: number) => { if (kept(x, z)) return; const k = this.idx(x, z); this.cov[k] = Math.max(this.cov[k], h); this.addCover(Math.round(x), Math.round(z), h); };
    for (let z = 2; z < D; z += 3.6) for (let x = 2; x < W; x += 3.6) {
      const px = x + rng.range(-1.6, 1.6), pz = z + rng.range(-1.6, 1.6), h = this.at(px, pz);
      const w = woodDensity(px, pz), pd = palmDensity(px, pz);
      if (h > 0.25 && rng.next() < w * 0.42) { add("tree", px, pz, rng.range(0.75, 1.35)); solid(px, pz, 3); }
      else if (h > 0.3 && rng.next() < pd * 0.13) { add("palm", px, pz, rng.range(0.75, 1.25)); solid(px, pz, 3); }
      else if (h > 0.3 && rng.next() < 0.018 + w * 0.22 + pd * 0.05 + 0.1 * smooth(0.62, 0.75, fbm(px / 26 + 40, pz / 26, 3))) {
        const s = rng.range(0.7, 1.4); add("bush", px, pz, s); disc(px, pz, 1.2 * s, 0.38);
      } else if (h > 0.5 && w < 0.2 && rng.next() < 0.011) { const s = rng.range(0.8, 1.3); add("mound", px, pz, s); solid(px, pz, 0.95 * s); }
      else if (h > 0.4 && rng.next() < 0.002 + w * 0.012) {
        const r = rng.range(0, 3.14), s = rng.range(0.8, 1.3); add("log", px, pz, s, r);
        for (let k = -2.2; k <= 2.2; k += 0.7) solid(px + Math.cos(r) * k * s, pz - Math.sin(r) * k * s, 0.62);
      }
    }
    for (let k = 0; k < 30000; k++) {
      const x = rng.range(1, W - 1), z = rng.range(1, D - 1), h = this.at(x, z);
      if (h < 0.42 && h > -1.1 && rng.next() < 0.25 + 0.75 * smooth(0.45, 0.62, fbm(x / 13, z / 13, 3))) { add("reed", x, z, rng.range(0.7, 1.4)); disc(x, z, 1, 0.05); }
    }
    for (let z = 0; z < GD; z++) for (let x = 0; x < GW; x++) { const i = z * GW + x; this.veg[i] += woodDensity(x, z) * 0.028; }
    for (const h of HOSPITAL) for (const k of [-1, 1]) { const x = h.x + k * 15, z = h.z + 1; add("tent", x, z, 1.25, 1.57); disc(x, z, 2, 1.2); }
    // acampamento aliado atrás da lombada
    for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) {
      const x = 150 + k * 25 + rng.range(-3, 3), z = 345 + r * 15 + rng.range(-2, 2);
      add("tent", x, z, 1, rng.range(-0.15, 0.15)); disc(x, z, 1.8, 1.2);
    }
    for (const [x, z] of [[200, 322], [243, 327], [287, 321], [338, 325], [172, 318]]) {
      const r = rng.range(-0.5, 0.5); add("wagon", x, z, 1, r);
      for (let k = -1.6; k <= 1.6; k += 0.8) for (const l of [-0.5, 0.5]) solid(x + Math.cos(r) * k + Math.sin(r) * l, z - Math.sin(r) * k + Math.cos(r) * l, 1.3);
    }
    for (let k = 0; k < 16; k++) { const x = 165 + k * 13 + rng.range(-4, 4), z = 316 + rng.range(-5, 6); add("crate", x, z, rng.range(0.8, 1.1)); solid(x, z, 0.8); }
  }

  scar = new Float32Array(GW * GD); private cut = new Float32Array(GW * GD); // terra revolvida por explosões; quanto cada ponto já perdeu de altura
  /** Muda a altura do obstáculo deste ponto, ou o tira. */
  setCover(x: number, z: number, h: number) {
    const i = this.idx(x, z), X = Math.round(x), Z = Math.round(z), k = ((Z / 8) | 0) * 100 + ((X / 8) | 0); this.cov[i] = h; const drop = (L?: Cover[]) => { if (!L) return; for (let q = L.length - 1; q >= 0; q--) if (L[q].x === X && L[q].z === Z) { if (h > 0.1) L[q].h = h; else L.splice(q, 1); } }; drop(this.cgrid.get(k)); if (h <= 0.1) drop(this.covers);
  }
  /** Explosão no chão: abre a cratera, levanta a borda e desfaz as obras ao alcance. */
  crater(x: number, z: number, R: number, depth: number) {
    const big = depth > 0.3, wrecked = new Set<number>();
    if (big) for (const t of this.trenches) { if (t.kind > 1) continue; const k = clamp((x - t.a.x) * t.ux + (z - t.a.z) * t.uz, 0, t.L); if (hypot(t.a.x + t.ux * k - x, t.a.z + t.uz * k - z) < R + 4) t.golpes = (t.golpes ?? 0) + 1; }
    if (big) for (const t of [...this.trenches]) {
      if (this.fixed(t)) continue; let hit = 0; for (const s of t.st) { const d = hypot(s.x - x, s.z - z); if (s.p <= 0 || d > R + 0.9) continue; for (const c of s.cells) if (c.d < 0 && s.p > 0.3) wrecked.add(c.i); hit++; this.undig(t, s, 1.15 * (1 - d / (R + 1.5))); }
      if (hit && this.done(t) < 0.02) this.remove(t); // nada sobrou da obra
    }
    if (big) for (const t of this.trenches) if (!t.kind && t.up > 0) { let n = 0; for (const i of t.lip) if (hypot((i % GW) - x, ((i / GW) | 0) - z) < R + 0.3) { this.bags[i] = 0; n++; } if (n) { t.up = Math.max(0, t.up - n / t.lip.length); this.bagVersion++; } }
    for (let j = Math.max(1, Math.floor(z - R * 1.8)); j <= Math.min(D - 1, z + R * 1.8); j++) for (let i = Math.max(1, Math.floor(x - R * 1.8)); i <= Math.min(W - 1, x + R * 1.8); i++) {
      const k = j * GW + i, d = hypot(i - x, j - z) / (R * (0.88 + 0.24 * fbm(i * 0.7 + x, j * 0.7 + z, 2))); if (d > 1.7) continue;
      let v = d < 1 ? -depth * (1 - d * d) : depth * 0.24 * smooth(1.7, 1.15, d); if (wrecked.has(k)) v *= 0.4; // a terra da borda escorre para dentro da vala
      const was = this.cut[k]; this.cut[k] = clamp(was + v, -1.7, 0.5); this.base[k] += this.cut[k] - was; this.H[k] = this.base[k] + this.dig[k]; this.scar[k] = Math.min(1, this.scar[k] + (d < 1 ? 1 : 1.5 * (1.7 - d))); this.veg[k] *= d < 1.2 ? 0.2 : 0.7; this.dirty.push(k);
    }
    this.digVersion++; if (big) this.navDirty = true;
  }
  fixed(t: Trench) { return t.st.every((q) => !q.cells.length); }

  addCover(x: number, z: number, h: number) { const c = { x, z, h }, k = ((z / 8) | 0) * 100 + ((x / 8) | 0); this.covers.push(c); const l = this.cgrid.get(k); if (l) l.push(c); else this.cgrid.set(k, [c]); }
  /** Troncos, cupins, carroças e caixotes em volta de um ponto. */
  coversNear(x: number, z: number, r: number, fn: (c: Cover) => void) {
    for (let j = Math.max(0, ((z - r) / 8) | 0); j <= (z + r) / 8; j++) for (let i = Math.max(0, ((x - r) / 8) | 0); i <= (x + r) / 8; i++) for (const c of this.cgrid.get(j * 100 + i) ?? []) if (hypot(c.x - x, c.z - z) < r) fn(c);
  }
  idx(x: number, z: number) { return clamp(Math.round(z), 0, D) * GW + clamp(Math.round(x), 0, W); }
  at(x: number, z: number) {
    x = clamp(x, 0, W - 0.001); z = clamp(z, 0, D - 0.001);
    const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, i = zi * GW + xi, H = this.H;
    return (H[i] * (1 - fx) + H[i + 1] * fx) * (1 - fz) + (H[i + GW] * (1 - fx) + H[i + GW + 1] * fx) * fz;
  }
  speedAt(x: number, z: number) {
    const i = this.idx(x, z), d = Math.max(0, -this.H[i]);
    return Math.max(0.3, (1 - d * 0.62) * (1 - this.mud[i] * 0.3) * (1 - Math.min(0.32, this.veg[i] * 2.2))) * this.obst[i];
  }

  private passo(i: number) { return Math.max(0.3, (1 - Math.max(0, -this.H[i]) * 0.62) * (1 - this.mud[i] * 0.3) * (1 - Math.min(0.32, this.veg[i] * 2.2))) * this.obst[i]; }
  /** Com `piso`, devolve 0 assim que fica certo que não passa dele. */
  /** Fração do corpo do alvo visível do atirador. É daqui que sai a "defilada": cristas, sangas, parapeitos e troncos contam. */
  vis(ax: number, az: number, ay: number, bx: number, bz: number, by: number, height: number, solidOnly = false, piso = 0) {
    const dx = bx - ax, dz = bz - az, L = hypot(dx, dz);
    if (L < 1.6) return 1;
    const ux = dx / L, uz = dz / L, top = by + height, { H, cov, veg, smoke, bags } = this, teto = piso ? top - piso * 1.7 + 1e-6 : top, denso = piso ? Math.min(3.5, 1e-6 - Math.log(piso)) : 3.5;
    let need = -1e9, tr = 0, t = 0.8;
    while (t < L - 0.4) {
      const st = clamp(Math.min(t, L - t) * 0.12, 0.8, 4), x = ax + ux * t, z = az + uz * t;
      const i = ((z + 0.5) | 0) * GW + ((x + 0.5) | 0), h = H[i];
      const n = ay + (h + (t < 1.6 ? 0 : cov[i]) + (L - t < 3.2 ? bags[i] : 0) - ay) * L / t;
      if (n > need) { need = n; if (need >= teto) return 0; }
      if (!solidOnly && t > 2 && ay + (top - ay) * t / L - h < 2.4) tr += veg[i] * st;
      if (!solidOnly) tr += smoke[((z / NC) | 0) * NW + ((x / NC) | 0)] * st * 0.02;
      if (tr > denso) return 0;
      t += st;
    }
    return clamp((top - Math.max(by, need)) / 1.7, 0, 1) * Math.exp(-tr);
  }

  buildNav() {
    this.navCost = new Float32Array(NW * ND); this.front = [new Float32Array(NW * ND), new Float32Array(NW * ND)];
    for (let z = 0; z < ND; z++) for (let x = 0; x < NW; x++) {
      const X = x * NC, Z = z * NC, i = Z * GW + X, H = this.H, c = 1 / this.passo(i + GW + 1) + 1 / this.passo(i + GW + 3) + 1 / this.passo(i + 3 * GW + 1) + 1 / this.passo(i + 3 * GW + 3); // pontos inteiros: lê a malha direto, sem interpolar
      const s = x < NW - 1 && z < ND - 1 ? Math.abs(H[i + 2 * GW] - H[i + 2 * GW + 4]) + Math.abs(H[i + 2] - H[i + 4 * GW + 2]) : Math.abs(this.at(X, Z + 2) - this.at(X + 4, Z + 2)) + Math.abs(this.at(X + 2, Z) - this.at(X + 2, Z + 4));
      this.navCost[z * NW + x] = c / 4 + s * 0.4;
    }
    for (const t of this.trenches) if (t.kind < 2 && !t.raze && this.done(t) > 0.5 && (t.dois || Math.cos(t.face) * (t.side ? 1 : -1) > 0.4)) for (const v of t.dois ? [1, -1] : [1]) {
      const fx = Math.sin(t.face) * v, fz = Math.cos(t.face) * v, L = hypot(t.b.x - t.a.x, t.b.z - t.a.z);
      for (let q = 0; q <= L; q += 2) for (let d = 5; d <= 15; d += 2) { const x = t.a.x + ((t.b.x - t.a.x) * q) / L + fx * d, z = t.a.z + ((t.b.z - t.a.z) * q) / L + fz * d; if (x > 0 && z > 0 && x < W && z < D) this.front[t.side][((z / NC) | 0) * NW + ((x / NC) | 0)] = 1.2; }
    }
    // valas prontas atraem: andar por dentro delas custa menos da metade
    for (const t of this.trenches) if ((t.kind === 0 || t.kind === 3) && this.done(t) > 0.95) {
      const L = hypot(t.b.x - t.a.x, t.b.z - t.a.z), seen = new Set<number>();
      for (let q = 0; q <= L; q += 1) { const i = clamp(((t.a.z + ((t.b.z - t.a.z) * q) / L) / NC) | 0, 0, ND - 1) * NW + clamp(((t.a.x + ((t.b.x - t.a.x) * q) / L) / NC) | 0, 0, NW - 1); if (!seen.has(i)) { seen.add(i); this.navCost[i] = 0.45; } }
    }
    this.navBase = this.navCost; this.queima();
  }
  /** Põe o fogo desta hora nos custos das rotas, sem refazer o resto do mapa. */
  queima() { const b = this.navBase, f = this.fire, n = (this.navCost = new Float32Array(b)); for (let i = 0; i < n.length; i++) if (f[i]) n[i] += f[i] * 14; }

  /** Trecho que passa diante dos canos de uma vala amiga. */
  crosses(ax: number, az: number, bx: number, bz: number, side: number) { const L = hypot(bx - ax, bz - az); let n = 0; for (let q = 0; q < L; q += 2) if (this.front[side][(((az + ((bz - az) * q) / L) / NC) | 0) * NW + (((ax + ((bx - ax) * q) / L) / NC) | 0)]) n += 2; return n; }
  /** Soma em `batido` o terreno que este inimigo vê. É conta pesada: quem chama faz um inimigo por passo. */
  bate(t: { x: number; z: number }, batido: Float32Array, caution = 2.5) {
    const y = this.at(t.x, t.z) + 1.5; for (let z = 0; z < ND; z++) for (let x = 0; x < NW; x++) {
      const cx = x * NC + 2, cz = z * NC + 2, d = hypot(t.x - cx, t.z - cz); if (d > 230) continue;
      batido[z * NW + x] += (this.vis(t.x, t.z, y, cx, cz, this.at(cx, cz), 1.7, false, 0.3) > 0.3 ? caution * (1 - d / 260) : 0) + (d < 45 ? caution * 1.5 : 0);
    }
  }
  /** Campo de fluxo até (tx,tz). Com `batido`, evita o terreno que o inimigo vê. */
  flow(tx: number, tz: number, batido?: Float32Array, side = -1, shy?: Float32Array): Mapa {
    const n = NW * ND, extra = batido ?? new Float32Array(n);
    if (side >= 0) { const f = this.front[side]; for (let i = 0; i < n; i++) extra[i] += f[i]; }
    if (shy) for (let i = 0; i < n; i++) extra[i] += shy[i];
    return new Mapa(this.navCost, extra, casa(tx, tz));
  }
  /** O mesmo mapa, sem batido, para quem só pergunta por algumas casas: calculado aos poucos, com a malha desta hora. */
  mapa(tx: number, tz: number, side = -1) { return new Mapa(this.navCost, this.front[side] ?? new Float32Array(NW * ND), casa(tx, tz)); }

  /** Puxa um ponto para a vala mais próxima, na faixa de trás: quem passa rente anda por dentro e por trás de quem atira. */
  pull(x: number, z: number, horse = false, r = 2.8) {
    let bx = x, bz = z, bd = r;
    for (const t of this.trenches) if ((t.kind === 0 && !horse) || t.kind === 3) {
      if (Math.abs((x - t.a.x) * t.uz - (z - t.a.z) * t.ux) > bd + 1e-6) continue; // longe do eixo: a maioria
      const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, k = clamp(((x - t.a.x) * dx + (z - t.a.z) * dz) / (dx * dx + dz * dz), 0, 1), px = t.a.x + dx * k, pz = t.a.z + dz * k, d = hypot(px - x, pz - z);
      if (d < bd && (t.kind ? this.done(t) > 0.95 : this.dig[this.idx(px, pz)] < -0.5)) { const k = t.kind ? 0 : faixa(t); bd = d; bx = px - Math.sin(t.face) * k; bz = pz - Math.cos(t.face) * k; }
    }
    return { x: bx, z: bz };
  }
  /** Caminho que prefere as valas: um metro lá dentro custa `w` de um metro a descoberto. `toll` encarece ou proíbe uma vala. */
  route(ax: number, az: number, bx: number, bz: number, w: number, toll?: (t: Trench) => number): { x: number; z: number; t: Trench | null }[] {
    const goal = { x: bx, z: bz, t: null }, L = hypot(bx - ax, bz - az); if (L < 9) return [goal];
    const N: { x: number; z: number; t: Trench | null }[] = [{ x: ax, z: az, t: null }, goal], on = (t: Trench, x: number, z: number) => { const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, k = clamp(((x - t.a.x) * dx + (z - t.a.z) * dz) / (dx * dx + dz * dz), 0, 1); return { x: t.a.x + dx * k, z: t.a.z + dz * k, t }; };
    const C = this.trenches.filter((t) => { if (t.kind === 1 || t.kind === 2 || this.done(t) < (t.kind ? 0.95 : 0.6)) return false; const p = on(t, ax, az), q = on(t, bx, bz); return Math.min(hypot(p.x - ax, p.z - az) + hypot(p.x - bx, p.z - bz), hypot(q.x - ax, q.z - az) + hypot(q.x - bx, q.z - bz)) < L * 1.6 + 8; }), fee = new Map(C.map((t) => [t, toll?.(t) ?? 0]));
    for (const t of C) { if (fee.get(t)! > 1e5) continue; N.push({ ...t.a, t }, { ...t.b, t }, on(t, ax, az), on(t, bx, bz)); for (const o of C) if (o !== t) for (const e of [o.a, o.b]) { const p = on(t, e.x, e.z); if (hypot(p.x - e.x, p.z - e.z) < 2.5) N.push(p); } }
    if (N.length === 2) return [goal];
    const n = N.length, dist = new Float64Array(n).fill(1e9), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n); dist[0] = 0;
    for (;;) {
      let i = -1, m = 1e9; for (let k = 0; k < n; k++) if (!done[k] && dist[k] < m) { m = dist[k]; i = k; } if (i < 0 || i === 1) break; done[i] = 1;
      for (let k = 1; k < n; k++) if (!done[k]) { const same = N[i].t && N[i].t === N[k].t, d = hypot(N[i].x - N[k].x, N[i].z - N[k].z) * (same ? w : 1) + (same || !N[k].t ? 0 : 1 + fee.get(N[k].t!)!); if (dist[i] + d < dist[k]) { dist[k] = dist[i] + d; prev[k] = i; } }
    }
    const P: typeof N = []; for (let i = 1; i > 0; i = prev[i]) P.unshift(N[i]);
    let walk = 0, x = ax, z = az; for (const p of P) { walk += hypot(p.x - x, p.z - z); x = p.x; z = p.z; } return walk > Math.max(L * 1.7, L + 14) ? [goal] : P; // atrai, mas não desvia sem fim
  }
  addTrench(side: number, cx: number, cz: number, face: number, n: number, gap: number): Trench {
    const lx = Math.cos(face), lz = -Math.sin(face), h = (n * gap) / 2; return this.addSeg(side, { x: cx - lx * h, z: cz - lz * h }, { x: cx + lx * h, z: cz + lz * h }, face, n);
  }
  /** Trincheira de ponta a ponta. As pontas são redondas: duas que se tocam viram uma vala só, em qualquer ângulo. */
  addSeg(side: number, a: { x: number; z: number }, b: { x: number; z: number }, face: number, n: number, kind: Kind = 0, dois = false): Trench {
    dois &&= kind < 2;
    const fx = Math.sin(face), fz = Math.cos(face), lx = Math.cos(face), lz = -Math.sin(face); if ((b.x - a.x) * lx + (b.z - a.z) * lz < 0) [a, b] = [b, a];
    const L = hypot(b.x - a.x, b.z - a.z), cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, st: Station[] = [], lip: number[] = [], R = L / 2 + 5;
    for (let k = 0; k < n; k++) { const q = (k + 0.5) / n; st.push({ x: clamp(a.x + (b.x - a.x) * q, 4, W - 4), z: clamp(a.z + (b.z - a.z) * q, 4, D - 4), p: 0, cells: [] }); }
    for (let z = Math.max(1, Math.floor(cz - R)); z <= Math.min(D - 1, cz + R); z++) for (let x = Math.max(1, Math.floor(cx - R)); x <= Math.min(W - 1, cx + R); x++) {
      const lat = (x - cx) * lx + (z - cz) * lz, dep = (x - cx) * fx + (z - cz) * fz, s = segDist(x, z, a.x, a.z, b.x, b.z);
      if (kind) { // obras sobre o chão
        const inn = Math.abs(lat) <= L / 2 + 0.3, b = this.base[z * GW + x], v = kind === 1 ? (inn && (dois ? Math.abs(dep) > 1.2 && Math.abs(dep) < 2.4 : dep > 0.45 && dep < 1.65) && b > -0.6 ? 0.95 : 0) : kind === 2 ? (inn && dep > 0.3 && dep < 2.3 && b > -0.4 ? 0.36 : 0) : s <= 1.8 && b < 0.4 ? 0.4 - b : 0;
        if (v) st[clamp(Math.floor((lat / L + 0.5) * n), 0, n - 1)].cells.push({ i: z * GW + x, d: v }); continue;
      }
      const meio = Math.abs(lat) <= L / 2 + 0.3, lado = Math.abs(dep); // de dois lados: vala mais larga, e terra nas duas bordas
      const d = dois ? (s <= 1.15 || (meio && lado <= 1.9) ? -0.92 : meio ? (lado < 3.4 ? 0.42 : 0) : s < 2.7 && lado > 0.5 ? 0.42 : 0) : s <= 1.15 || (dep < 0 && s <= 1.8 && Math.abs(lat) <= L / 2 + 0.3) ? -0.92 : s < 2.7 && dep > (Math.abs(lat) > L / 2 ? 0.5 : 0) ? 0.42 : 0;
      if (!d || this.base[z * GW + x] < 0.5) continue; // não se cava no brejo
      if (d > 0 && s < (dois && meio ? 2.8 : 2.1)) lip.push(z * GW + x);
      st[clamp(Math.floor((lat / L + 0.5) * n), 0, n - 1)].cells.push({ i: z * GW + x, d });
    }
    const t: Trench = { raze: false, kind, id: this.ids++, side, face, st, up: kind ? 1 : 0, want: false, off: dois ? 2.25 : 1.5, lip, a: { ...a }, b: { ...b }, ...medidas(a, b, face) }; if (dois) t.dois = true;
    this.trenches.push(t); return t;
  }
  /** Assenta sacos de areia sobre o parapeito: mais alto e mais difícil de varar. */
  bag(t: Trench, dp: number) {
    const was = t.up; t.up = Math.min(1, t.up + dp); if ((was * 20 | 0) === (t.up * 20 | 0) && t.up < 1) return;
    for (const i of t.lip) if (this.dig[i] >= 0) this.bags[i] = Math.max(0.13 * t.up, this.bags[i] > 0.5 ? this.bags[i] : 0);
    this.bagVersion++;
  }
  /** Alguma granada mexeu na terra desta vaga. */
  remexida(s: Station) { return s.cells.some((c) => Math.abs(this.cut[c.i]) > 0.1); }
  /** Devolve terra à vaga. O chão volta a ser o que era, descontadas as obras vizinhas que usam o mesmo lugar. */
  undig(t: Trench, s: Station, dp: number) {
    const was = s.p; if (t.raze) t.feita = false; else if (t.kind < 2 && was >= 1 && !t.feita && this.done(t) >= 1) t.feita = true; s.p = Math.max(0, s.p - dp); if (was >= 1) this.navDirty = true;
    if ((was * 12 | 0) === (s.p * 12 | 0) && s.p > 0) return; if (t.raze && t.sala) t.sala.p = Math.min(t.sala.p, this.done(t)); this.restore(t, [...s.cells, ...(t.raze && t.sala ? t.sala.cells : [])].map((c) => c.i));
  }
  stripBags(t: Trench) { if (t.kind || !t.up) return; t.up = 0; t.want = false; this.restore(t, t.lip); }
  remove(t: Trench) { for (const s of t.st) s.p = 0; if (!t.kind) t.up = 0; this.trenches = this.trenches.filter((o) => o !== t); this.restore(t, [...t.st, ...(t.sala ? [t.sala] : [])].flatMap((s) => s.cells.map((c) => c.i)).concat(t.lip)); this.navDirty = true; }
  private restore(t: Trench, cells: number[]) {
    const S = new Set(cells), m = t.st[t.st.length >> 1], R = (o: Trench) => hypot(o.b.x - o.a.x, o.b.z - o.a.z) / 2 + (o.sala ? 9 : 6); // com o dormitório atrás
    for (const i of S) { this.dig[i] = this.dig0[i]; this.bags[i] = 0; this.obst[i] = 1; this.mud[i] = this.mud0[i]; }
    for (const o of this.trenches) {
      const q = o.st[o.st.length >> 1]; if (hypot(q.x - m.x, q.z - m.z) > R(o) + R(t)) continue;
      for (const s of o.sala ? [...o.st, o.sala] : o.st) if (s.p > 0) for (const c of s.cells) if (S.has(c.i)) {
        if (o.kind === 1) { this.bags[c.i] = c.d * s.p; this.obst[c.i] = 1 - 0.55 * s.p; } else if (o.kind === 2) this.obst[c.i] = 1 - (1 - c.d) * s.p;
        else if (o.kind === 3) { this.dig[c.i] = c.d * s.p; this.mud[c.i] *= 1 - s.p; }
        else { const v = c.d * s.p, d = this.dig[c.i]; if (c.d < 0 ? v < d : d >= 0 && v > d) this.dig[c.i] = v; }
      }
    }
    for (const o of this.trenches) if (!o.kind && o.up > 0) for (const i of o.lip) if (S.has(i) && this.dig[i] >= 0) this.bags[i] = Math.max(this.bags[i], 0.13 * o.up);
    for (const i of S) { this.H[i] = this.base[i] + this.dig[i]; this.dirty.push(i); }
    this.digVersion++; this.bagVersion++; this.workVersion++;
  }
  done(t: Trench) { let a = 0; for (const q of t.st) a += q.p; return a / t.st.length; }
  onTrench(t: Trench, x: number, z: number, r = t.dois ? 2.1 : 1.7) { return segDist(x, z, t.a.x, t.a.z, t.b.x, t.b.z) < r; }
  /** Desfaz o que as granadas tiraram ou juntaram nesta vaga; sobra a parte `k`. */
  private nivela(s: Station, k: number) { for (const c of s.cells) { const v = this.cut[c.i]; if (v) { this.cut[c.i] = v * k; this.base[c.i] -= v * (1 - k); this.H[c.i] = this.base[c.i] + this.dig[c.i]; this.dirty.push(c.i); } } }
  /** Refaz só o parapeito de uma vaga que continua cavada. */
  repara(s: Station, dp: number) { const was = s.pede ?? 0; s.pede = Math.max(0, was - dp); if ((was * 12 | 0) === (s.pede * 12 | 0) && s.pede > 0) return; this.nivela(s, s.pede / (s.pede + 1 / 12)); this.digVersion++; }
  digStation(s: Station, dp: number, kind: Kind = 0) {
    const was = s.p; s.p = Math.min(1, s.p + dp); if (s.p >= 1 && was < 1) this.navDirty = true;
    if ((was * 12 | 0) === (s.p * 12 | 0) && s.p < 1) return;
    if (kind < 2) { this.nivela(s, s.p >= 1 ? 0 : (1 - s.p) / (1 - s.p + 1 / 12)); if (s.p >= 1) s.pede = 0; } // a mesma pá nivela o que as granadas revolveram
    if (kind) {
      for (const c of s.cells) {
        if (kind === 1) { this.bags[c.i] = c.d * s.p; this.obst[c.i] = 1 - 0.55 * s.p; }
        else if (kind === 2) this.obst[c.i] = 1 - (1 - c.d) * s.p;
        else { this.dig[c.i] = c.d * s.p; this.H[c.i] = this.base[c.i] + this.dig[c.i]; this.mud[c.i] *= 1 - s.p; this.dirty.push(c.i); }
      }
      this.workVersion++; return;
    }
    for (const c of s.cells) {
      const v = c.d * s.p, o = this.dig[c.i];
      if (c.d < 0 ? v < o : o >= 0 && v > o) { if (c.d < 0 && this.bags[c.i]) { this.bags[c.i] = 0; this.bagVersion++; } this.dig[c.i] = v; this.H[c.i] = this.base[c.i] + v; this.dirty.push(c.i); }
    }
    this.digVersion++;
  }

  puff(x: number, z: number, a: number) { const i = clamp((z / NC) | 0, 0, ND - 1) * NW + clamp((x / NC) | 0, 0, NW - 1); this.smoke[i] = Math.min(6, this.smoke[i] + a); }
  stepSmoke(dt: number) {
    const s = this.smoke, k = Math.exp(-dt * 0.11), a = dt * 0.12; // vento fraco de leste para oeste
    for (let z = 0; z < ND; z++) for (let x = 0; x < NW; x++) { const i = z * NW + x, up = x < NW - 1 ? s[i + 1] : 0; s[i] = (s[i] + (up - s[i]) * a) * k; if (s[i] < 0.01) s[i] = 0; }
  }
}
