// Feridos no chão, dorminhocos e quem se encolhe deitado: cada parte do corpo repousa no chão que se vê. Só desenho; a conta está em `apoio-conta.ts`.
import { caido } from "../sim/retirada.ts"; import type { Terrain } from "../sim/terrain.ts";
import { apoia, novoApoio, procura, type Altura, type EstadoApoio, type Vaga } from "./apoio-conta.ts"; import { HOMEM, NJ, Rag, type Pile } from "./ragdoll.ts";
import type { Meios, Quadro, Soldier } from "./reacoes-tipos.ts";
const { sin, cos, max, min, abs, hypot: hyp } = Math, N = NJ * 3, suave = (u: number) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };

/** Sacos de areia como relevo: os mesmos lugares de `Bags` (`layers.ts`), cada um um elipsoide. Refaz-se só quando a obra anda. */
export class Sacos {
  private ter: Terrain; private ver = -1; private cel = new Map<number, number[]>(); constructor(ter: Terrain) { this.ter = ter; }
  private faz() {
    const T = this.ter; this.ver = T.bagVersion; this.cel.clear(); for (const t of T.trenches) {
      if (t.up <= 0 || t.kind) continue; const { a, b } = t, L = hyp(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, n = Math.floor(L / 0.56);
      for (const v of t.dois ? [1, -1] : [1]) for (let i = 0, fx = sin(t.face) * v, fz = cos(t.face) * v; i < Math.round(n * 3 * t.up); i++) {
        const row = Math.floor(i / n), k = i % n, r = sin((i + (v < 0 ? n * 3 : 0) + 1) * 91.7 + t.id * 13) * 0.5, d = 0.28 + (k + (row === 2 ? 0.5 : 0)) * 0.56 + r * 0.05, o = t.off + (row === 1 ? 0.34 : row === 2 ? 0.16 : 0) + r * 0.05, x = a.x + ux * d + fx * o, z = a.z + uz * d + fz * o; if (T.dig[T.idx(x, z)] < 0) continue;
        const y = T.at(x, z) + (row === 2 ? 0.27 : 0.09); for (let q = Math.floor(z - 0.31); q <= z + 0.31; q++) for (let p = Math.floor(x - 0.31); p <= x + 0.31; p++) { const c = q * 4096 + p, l = this.cel.get(c); if (l) l.push(x, y, z, fz, fx); else this.cel.set(c, [x, y, z, fz, fx]); }
      }
    }
  }
  /** Altura do saco mais alto neste ponto, ou -9. */
  at(x: number, z: number) {
    if (this.ver !== this.ter.bagVersion) this.faz(); if (!this.cel.size) return -9; const l = this.cel.get(Math.floor(z) * 4096 + Math.floor(x)); let m = -9; if (l) for (let i = 0; i < l.length; i += 5) { const X = x - l[i], Z = z - l[i + 2], u = (X * l[i + 3] - Z * l[i + 4]) / 0.31, v = (X * l[i + 4] + Z * l[i + 3]) / 0.2, w = 1 - u * u - v * v; if (w > 0) m = max(m, l[i + 1] + 0.15 * Math.sqrt(w)); } return m;
  }
}
/** O chão em que alguém se deita: o que se vê (`chao`), os corpos parados e os sacos. Dentro da água, o fundo raso em que ele aparece. */
export const chaoDeDeitar = (chao: Altura, pilha: Pile, sacos: Sacos): Altura => (x, z) => { const g = max(chao(x, z), -0.35); return max(g + pilha.over(x, z, g), sacos.at(x, z)); };

/** Corpo que só empresta as juntas ao desenho: parado, e de um vivo. */
class Molde extends Rag { vivo = true; still = true; constructor() { super(1, false); } }
/** `ant`: juntas do último desenho; `crua`: as mesmas antes da emenda; `dif`: o que falta gastar. `d`: último quadro em que mandou nele; `feito`: `ant` foi desenhada daqui; `deve`: tem direito a uma procura.
 *  `vx`, `vz`, `vg`: desvio do lugar da simulação; `u`: quanto dele já andou, em `dur` segundos; `resta`: quanto ainda vale; `ax`, `az`: onde a simulação o tinha. */
interface Ficha { e: EstadoApoio; ant: Float32Array; crua: Float32Array; dif: Float32Array; te: number; T: number; d: number; on: boolean; tem: boolean; feito: boolean; salta: boolean; deve: boolean; ac: number; vx: number; vz: number; vg: number; u: number; dur: number; resta: number; ax: number; az: number; /** Segundos até conferir se o corpo entra no terreno, e quantas vezes já se procurou outro lugar por isso. */ ve: number; vezes: number }
/** O que passa da última junta: daqui, por ali, tantos metros além, com esta grossura. Bicos dos pés e dedos. */ const PONTAS = [[10, 12, 0.14, 0.04], [11, 13, 0.14, 0.04], [6, 8, 0.11, 0.025], [7, 9, 0.11, 0.025]] as const;
const EMENDA = 0.42, PERTO = 52, COSTURA = 0.1;

/** Na emenda, nenhuma junta anda mais que 6 m/s. */
function freia(p: Float32Array, a: Float32Array, dt: number) { const t = 6 * dt; for (let e = 0; e < N; e += 3) { const x = p[e] - a[e], y = p[e + 1] - a[e + 1], z = p[e + 2] - a[e + 2], d = hyp(x, y, z); if (d > t) { const c = t / d; p[e] = a[e] + x * c; p[e + 1] = a[e + 1] + y * c; p[e + 2] = a[e + 2] + z * c; } } }

export class Apoio {
  private m: Meios; private alt: Altura; private L: (Ficha | undefined)[] = []; private livres: Ficha[] = []; private g = new Molde(); private copia = new Float32Array(N); private q = new Float32Array(21); private conta = 0;
  private viz = new Float64Array(16 * 4); private nv = 0; private quem: Soldier | null = null; private V: Vaga = { x: 0, z: 0, f: 0, nota: 0 }; private D = { x: 0, z: 0, f: 0 };
  /** `alt`: o de `chaoDeDeitar`. */
  constructor(m: Meios, alt: Altura) { this.m = m; this.alt = alt; }

  private abre(i: number) { const F = this.livres.pop() ?? { e: novoApoio(), ant: new Float32Array(N), crua: new Float32Array(N), dif: new Float32Array(N), te: -1, T: 1, d: -1, on: false, tem: false, feito: false, salta: false, deve: false, ac: 0, vx: 0, vz: 0, vg: 0, u: 0, dur: 1, resta: 0, ax: 0, az: 0, ve: 0, vezes: 0 }; this.zera(F); F.deve = false; F.d = -1; return (this.L[i] = F); }
  private zera(F: Ficha) { F.e.ok = false; F.te = -1; F.on = F.tem = F.feito = F.salta = false; F.ac = 0; F.resta = 0; F.ve = 1; F.vezes = 0; }
  /** Pelo que a simulação diz, é caso de apoio? Mortos, padiola, arrasto e esteira ficam de fora; quem atira deitado também, por ora. */
  private quer(s: Soldier) {
    if (s.st === "down") return s.lift < 0.05 && s.helper?.act !== "drag" && caido(s) && !this.m.noCavalo(s.id); if (s.st !== "ok" && s.st !== "rout") return false;
    return s.act === "sleep" ? !(s.off?.h !== undefined && s.off.h >= 0) && !this.m.noCavalo(s.id) : s.pose === 2 && (s.act === "cower" || (s.act === "idle" && !s.target)) && !this.m.noCavalo(s.id);
  }
  /** É caso, e a pose já está deitada: então ela se escreve em chão plano. */
  serve(s: Soldier) { if (!this.quer(s)) return false; const q = this.m.pose(s.id, this.q); return q[0] < 0.35 && abs(q[2]) > 0.75; }
  /** Neste quadro ele não se refaz: segue como estava. */
  espera(i: number) { const F = this.L[i]; if (F) F.d = this.m.quadro.n; }
  /** Já repousa no chão: não é quem acaba de ser atingido e ainda está caindo. */
  jaz(i: number) { const F = this.L[i]; return !!F?.feito && F.te < 0; }
  /** Manda nas peças deste homem. */
  mexe(i: number) { return !!this.L[i]?.feito; }

  /** Uma vez por quadro, antes dos homens, quando as peças ainda são as do último desenho: é delas que parte quem acaba de se deitar. */
  comeca(q: Quadro) {
    this.conta = 1; if (q.parado) return; const { m, L, g } = this;
    for (const s of q.S.men) { const i = s.id; let F = L[i]; if (F && F.d === q.n - 1) continue; if (!this.quer(s)) { if (F) this.esquece(i); continue; } const k = m.medida(i); if (!k) { if (F) this.zera(F); continue; } if (F) this.zera(F); else F = this.abre(i); g.k = k; m.juntas(s, g); F.ant.set(g.p); F.tem = F.salta = true; }
  }

  /** Ferido, dormindo ou encolhido, depois de desenhado. Vale para todo homem vivo que ninguém mais tomou: também acompanha quem se levanta, até a emenda acabar. */
  deita(s: Soldier, dt: number) {
    const { m, g, L } = this, i = s.id, serve = this.serve(s), n = m.quadro.n; let F = L[i]; if (!serve && !F?.feito) return; const k = m.medida(i); if (!k || m.visto(i) < 0.05) { this.esquece(i); return; }
    F ??= this.abre(i); g.k = k; const p = g.p; F.d = n; if (F.feito && (dt <= 0 || (serve && F.te < 0 && !F.salta && !s.crawl && (F.resta <= 0 || F.u >= 1) && F.ac < 0.1 && (n + i) % 3 && m.dist(i) > PERTO))) { F.ac += dt; p.set(F.ant); this.veste(s); return; } // em pausa, ou parado longe: o mesmo desenho
    dt = min(0.1, dt + F.ac); F.ac = 0; const base = m.onde(i)!.y; m.juntas(s, g); if (serve) { this.desvia(s, F, dt); if (!F.on) F.e.ok = false; const nasCostas = s.crawl && s.st === "down" ? min(1, max(0, ((p[46] + p[49]) / 2 - base) / k / 0.14 - 0.86)) : 0; if (nasCostas > 0) this.prende(p, false, 0); apoia(p, base, F.e, this.alt, k, dt); if (nasCostas > 0) this.prende(p, true, nasCostas); }
    let salta = F.salta || serve !== F.on; if (!salta && F.feito) { const c = F.crua, lim = COSTURA + 3 * max(0, dt - 1 / 60); for (let e = 0; e < 45; e++) if (abs(p[e] - c[e]) > lim) { salta = true; break; } }
    F.crua.set(p); F.on = serve; F.salta = false; if (salta && F.tem) { let v = 0; for (let e = 0; e < N; e++) { F.dif[e] = F.ant[e] - p[e]; if (e < 45) v = max(v, abs(F.dif[e])); } if (v < 1.5) { F.te = 0; F.T = max(EMENDA, min(0.9, v)); } } // o que muda de uma vez se gasta aos poucos; quem a simulação levou para longe, não
    if (F.te >= 0) { F.te += dt; const w = 1 - suave(F.te / F.T); if (w <= 0) F.te = -1; else { for (let e = 0; e < N; e++) p[e] += F.dif[e] * w; if (serve) for (let j = 0; j < 15; j++) { const e = j * 3, y = this.alt(p[e], p[e + 2]) + HOMEM.raio[j] * k * 0.85; if (p[e + 1] < y) p[e + 1] = min(y, p[e + 1] + F.te); } freia(p, F.ant, dt); const r = suave(F.te / 0.2), c = this.copia; c.set(p); g.arruma(5); if (r < 1) for (let e = 0; e < N; e++) p[e] = c[e] + (p[e] - c[e]) * r; } } // a pose de onde ele vem nem sempre tem os ossos na medida
    if (!serve && F.te < 0) { this.esquece(i); return; } F.ant.set(p); F.tem = F.feito = true; this.confere(s, F, dt); this.veste(s);
  }
  /** Já quieto, e com o corpo dentro da parede da vala ou da cratera (caiu dali, foi largado ali, ou a terra mudou): volta a ter direito a uma procura, três vezes no máximo. Com camarada ou padiola a caminho, fica quieto. */
  private confere(s: Soldier, F: Ficha, dt: number) { if (dt <= 0 || !F.on || F.te >= 0 || F.deve || s.crawl || s.helper || s.carrier || F.resta > 0 || F.vezes > 2 || (F.ve -= dt) > 0) return; F.ve = 1.5; if (this.mexida(this.g.p[0], this.g.p[2]) && this.fundo(this.g.p, this.g.k) < -0.035) { F.deve = true; F.vezes++; } }
  /** Há terra cavada, amontoada ou revolvida a um passo daqui? */
  private mexida(x: number, z: number) { const T = this.m.S.ter; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const i = T.idx(x + a, z + b); if (abs(T.dig[i]) > 0.08 || T.scar[i] > 0.06) return true; } return false; }
  /** Quanto o corpo entra no terreno, em metros: as cápsulas por baixo e, por causa das paredes, o que passa delas: bicos dos pés, dedos e lados do tronco. */
  private fundo(p: Float32Array, k: number) {
    let m = 9; const ve = (x: number, y: number, z: number) => { m = min(m, y - this.alt(x, z)); };
    for (const [a, b, u, c, d, v, r0, r1] of HOMEM.capas) { const A = a * 3, B = b * 3, C = c * 3, E = d * 3, x0 = p[A] * (1 - u) + p[B] * u, y0 = p[A + 1] * (1 - u) + p[B + 1] * u, z0 = p[A + 2] * (1 - u) + p[B + 2] * u, x1 = p[C] * (1 - v) + p[E] * v, y1 = p[C + 1] * (1 - v) + p[E + 1] * v, z1 = p[C + 2] * (1 - v) + p[E + 2] * v; for (let t = 0; t <= 1; t += 0.5) ve(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - (r0 + (r1 - r0) * t) * k, z0 + (z1 - z0) * t); }
    for (const [a, b, l, r] of PONTAS) { const A = a * 3, B = b * 3, x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2], c = (l * k) / (hyp(x, y, z) || 1); ve(p[B] + x * c, p[B + 1] + y * c - r * k, p[B + 2] + z * c); }
    let X = p[9] - p[6], Z = p[11] - p[8]; const l = (0.18 * k) / (hyp(X, p[10] - p[7], Z) || 1); X *= l; Z *= l; /* de lado, o ombro de baixo repousa no chão, e não conta */ for (const u of [-0.1, 0.35, 0.8]) for (const e of [-1, 1]) ve(p[0] + (p[3] - p[0]) * u + X * e, p[1] + (p[4] - p[1]) * u - 0.07 * k, p[2] + (p[5] - p[2]) * u + Z * e); return m;
  }
  private fz = new Float64Array(6);
  /** O fuzil atravessado nas costas de quem rasteja vai com o tronco, e não ao chão: guarda onde ele está no referencial do tronco, ou o põe de volta ali, por `w`. */
  private prende(p: Float32Array, volta: boolean, w: number) {
    let ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2], l = hyp(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; let x = p[9] - p[6], y = p[10] - p[7], z = p[11] - p[8]; const d = x * ux + y * uy + z * uz; x -= ux * d; y -= uy * d; z -= uz * d; l = hyp(x, y, z) || 1; x /= l; y /= l; z /= l;
    const nx = y * uz - z * uy, ny = z * ux - x * uz, nz = x * uy - y * ux, G = this.fz; for (let e = 0; e < 2; e++) { const j = 45 + e * 3, i = e * 3; if (!volta) { const a = p[j] - p[0], b = p[j + 1] - p[1], c = p[j + 2] - p[2]; G[i] = a * x + b * y + c * z; G[i + 1] = a * ux + b * uy + c * uz; G[i + 2] = a * nx + b * ny + c * nz; } else { p[j] += (p[0] + G[i] * x + G[i + 1] * ux + G[i + 2] * nx - p[j]) * w; p[j + 1] += (p[1] + G[i] * y + G[i + 1] * uy + G[i + 2] * ny - p[j + 1]) * w; p[j + 2] += (p[2] + G[i] * z + G[i + 1] * uz + G[i + 2] * nz - p[j + 2]) * w; } }
  }
  private veste(s: Soldier) { const { g, m } = this; g.still = true; m.solta(s.id, g); m.veste(s, g); }

  /** Põe as juntas no lugar achado; quem foi pego por alguém, rasteja ou saiu dali volta aos poucos ao da simulação. */
  private desvia(s: Soldier, F: Ficha, dt: number) {
    const p = this.g.p; if (F.deve && dt > 0) { const f = Math.atan2(p[3] - p[0], p[5] - p[2]), V = this.vaga(s, p[0], p[2], f); if (V) { F.vx = V.x - p[0]; F.vz = V.z - p[2]; F.vg = V.f - f; F.u = 0; F.resta = 1; F.dur = max(0.8, hyp(F.vx, F.vz) / 0.4, abs(F.vg) / 0.7); F.ax = s.x; F.az = s.z; } }
    if (F.resta <= 0) return; if (s.crawl || this.ajudado(s) || hyp(s.x - F.ax, s.z - F.az) > 0.15) F.resta -= (0.5 * dt) / max(0.1, hyp(F.vx, F.vz), abs(F.vg) * 0.5); else F.u = min(1, F.u + dt / F.dur); if (F.resta <= 0) return;
    const w = suave(F.u) * F.resta, X = p[0], Z = p[2], c = cos(F.vg * w), n = sin(F.vg * w); for (let e = 0; e < N; e += 3) { const x = p[e] - X, z = p[e + 2] - Z; p[e] = X + F.vx * w + x * c + z * n; p[e + 2] = Z + F.vz * w - x * n + z * c; }
  }
  private ajudado(s: Soldier) { const h = s.helper ?? s.carrier?.a; return !!h && hyp(h.x - s.x, h.z - s.z) < 1.5; }

  /** Acabou de cair: tem direito a uma procura. */
  caiu(s: Soldier) { (this.L[s.id] ?? this.abre(s.id)).deve = true; }
  /** Gasta já esse direito, para quem ainda vai assentar o corpo: o lugar para o quadril e o rumo dos pés à cabeça, ou nulo se fica onde está. Uma por quadro. Reaproveitado. */
  vaga(s: Soldier, x: number, z: number, f: number): Vaga | null {
    const F = this.L[s.id]; if (!F?.deve || this.conta <= 0) return null; F.deve = false; if (s.crawl || this.ajudado(s)) return null; this.conta--;
    this.nv = 0; this.quem = s; this.m.S.near(x, z, 3, this.vizinho); const V = procura(x, z, f, this.m.medida(s.id) || 1.12, this.alt, this.livre, this.V); return V.x === x && V.z === z && V.f === f ? null : V;
  }
  private vizinho = (o: Soldier) => { const F = this.L[o.id]; if (o === this.quem || !F?.feito || this.nv >= 16) return; const p = F.ant, l = hyp(p[3] - p[0], p[5] - p[2]) || 1, e = this.nv++ * 4; this.viz[e] = p[0]; this.viz[e + 1] = p[2]; this.viz[e + 2] = (p[3] - p[0]) / l; this.viz[e + 3] = (p[5] - p[2]) / l; };
  private livre = (x: number, z: number) => { let q = 0; const v = this.viz; for (let n = 0; n < this.nv; n++) { const e = n * 4, X = x - v[e], Z = z - v[e + 1], u = max(-0.7, min(0.9, X * v[e + 2] + Z * v[e + 3])), d = hyp(X - v[e + 2] * u, Z - v[e + 3] * u); if (d < 0.55) q += (0.55 - d) * 5; } return q; };

  /** A pose vai mudar de uma vez: guarda as juntas desenhadas, `de`, e gasta a diferença aos poucos. */
  emenda(i: number, de: Float32Array) { const F = this.L[i] ?? this.abre(i); F.ant.set(de); F.tem = F.salta = true; F.d = this.m.quadro.n; }
  /** Entrega o homem a quem o arrasta ou ergue: devolve quanto o desenho está fora do lugar da simulação, ou nulo, e o esquece. Reaproveitado. */
  solta(i: number) { const F = this.L[i], w = F && F.resta > 0 ? suave(F.u) * F.resta : 0; if (F && w > 0) { this.D.x = F.vx * w; this.D.z = F.vz * w; this.D.f = F.vg * w; } this.esquece(i); return w > 0 ? this.D : null; }
  esquece(i: number) { const F = this.L[i]; if (F) { this.L[i] = undefined; this.livres.push(F); } }
}
