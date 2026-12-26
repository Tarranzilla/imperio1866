// Limpeza do terreno: a obra que avança tira do caminho o que houver no chão, vaga por vaga, quando a pá chega ali, e não quando a linha é traçada.
// Vale para a vala, o parapeito, a passagem de trás, os cômodos e as obras de engenharia. Barracas e carroças ficam onde estão.
// O posto avançado e a caixa de munição tiram só o mato e os cupins que ficariam debaixo deles.
// Aqui se decide o que sai e quando. Como sai (abrigo, mato, fogo) é com `Wild.tira`; o desenho lê `wild.tirados` e `Tree.sai`.
import { hypot } from "./rng.ts";
import type { Sim } from "./sim.ts";
import { GW, type Prop, type Station, type Trench } from "./terrain.ts";
import type { Tree } from "./wild.ts";

/** Lado da malha de busca; meia largura do que há no chão, em metros, para o tamanho 1; e até onde se procura em volta de uma vaga: um tronco caído é comprido. */
const M = 8, RAIO = { tree: 0.4, palm: 0.35, bush: 0.9, reed: 0.5, mound: 0.7, log: 0.32, crate: 0.5 } as const, ALCANCE = 9;
/** O que o posto avançado e a caixa tiram; meio toldo, com os esteios, e meia caixa, com folga para quem se serve dela. */
const MIUDO = new Set<Prop["t"]>(["bush", "reed", "mound"]), TOLDO = [3.2, 2.8] as const, CAIXA = 0.7;
type Dentro = (x: number, z: number, r: number) => boolean;

export class Limpeza {
  /** Casas sob barricadas e estacas, para o desenho tirar o capim: ali a terra não foi mexida. */ chao: number[] = [];
  private S: Sim; private grade = new Map<number, number[]>(); private arv = new Map<number, Tree>(); /** Último avanço visto de cada obra, em doze avos. */ private avanco = new WeakMap<object, number>(); private visto = "";
  constructor(S: Sim) {
    this.S = S; const T = S.ter; for (const t of S.wild.trees) this.arv.set(t.p, t);
    T.props.forEach((p, i) => { if (p.t === "tent" || p.t === "wagon") return; const k = ((p.z / M) | 0) * 100 + ((p.x / M) | 0), l = this.grade.get(k); if (l) l.push(i); else this.grade.set(k, [i]); });
    T.props.forEach((p, i) => { if (p.t !== "tent" && p.t !== "wagon" && this.toca(i, p, (x, z, r) => this.mexida(x, z, r))) this.tira(i, 0, -99); }); this.tick(-99); // o que já vem cavado já vem limpo
  }
  /** Há terra cavada ou aterrada a menos de `r` daqui? */
  private mexida(x: number, z: number, r: number) { const T = this.S.ter, R = r + 0.55; for (let b = Math.ceil(z - R); b <= z + R; b++) for (let a = Math.ceil(x - R); a <= x + R; a++) if (Math.abs(T.dig[T.idx(a, b)]) > 0.08 && hypot(a - x, b - z) < R) return true; return false; }
  /** Alguma parte deste objeto está dentro? O tronco no chão conta de ponta a ponta. */
  private toca(i: number, p: Prop, dentro: Dentro): boolean {
    const r = RAIO[p.t as keyof typeof RAIO] * p.s; if (p.t === "log") { const c = Math.cos(p.r), s = Math.sin(p.r); for (let k = -2.1; k <= 2.1; k += 0.7) if (dentro(p.x + c * k * p.s, p.z - s * k * p.s, r)) return true; return false; }
    const t = this.arv.get(i); if (t?.st === 2 && t.char < 1) return false; if (dentro(p.x, p.z, r)) return true; if (t?.st !== 1 || t.sai !== undefined) return false;
    const L = (p.t === "tree" ? 5.4 : 4.8) * p.s; for (let q = 0.7; q <= L; q += 0.7) if (dentro(p.x + Math.sin(t.dir) * q, p.z + Math.cos(t.dir) * q, q > L * 0.6 ? 0.9 * p.s : r)) return true; return false;
  }
  private tira(i: number, dir: number, at: number) { if (this.S.wild.tirados.has(i)) return; this.S.wild.tira(i, dir + (((i * 0.618) % 1) - 0.5) * 0.9, at, this.arv.get(i)); }
  /** Tira o que está dentro, até `ALCANCE` metros de (x, z). `rumo`: para onde tomba uma árvore que estava ali. */
  private raspa(x: number, z: number, dentro: Dentro, rumo: (p: Prop) => number, at: number, so?: Set<Prop["t"]>) {
    const W = this.S.wild, P = this.S.ter.props; for (let j = Math.max(0, ((z - ALCANCE) / M) | 0); j <= (z + ALCANCE) / M; j++) for (let i = Math.max(0, ((x - ALCANCE) / M) | 0); i <= (x + ALCANCE) / M; i++) for (const k of this.grade.get(j * 100 + i) ?? []) if (!W.tirados.has(k) && (!so || so.has(P[k].t)) && this.toca(k, P[k], dentro)) this.tira(k, rumo(P[k]), at);
  }
  private capina(cells: { i: number }[]) { const V = this.S.ter.veg; for (const { i } of cells) if (V[i] < 1) V[i] = 0; } // sob uma barraca o pano continua a tapar a vista
  private junto(cells: { i: number }[], x: number, z: number, r: number) { for (const { i } of cells) if (hypot((i % GW) - x, ((i / GW) | 0) - z) < r + 0.55) return true; return false; }
  /** A faixa de uma vaga: da passagem de trás à borda do parapeito, e o que ela cavou de fato nas pontas redondas. */
  private vaga(t: Trench, s: Station, k: number, novo: boolean, at: number) {
    const n = t.st.length, e = t.kind === 3 ? 1.8 : t.kind ? 0.3 : 1.15, u0 = (k / n) * t.L - (k ? 0 : e), u1 = ((k + 1) / n) * t.L + (k < n - 1 ? 0 : e), [v0, v1] = t.kind === 3 ? [-1.8, 1.8] : t.kind === 2 ? [0.1, 2.5] : t.kind ? (t.dois ? [-2.6, 2.6] : [-1.8, 2.1]) : t.dois ? [-3.4, 3.4] : [-1.8, 2.7];
    const frente = (x: number, z: number) => (x - t.a.x) * t.fx + (z - t.a.z) * t.fz;
    this.raspa(s.x, s.z, (x, z, r) => { const u = (x - t.a.x) * t.ux + (z - t.a.z) * t.uz, v = frente(x, z); return hypot(Math.max(u0 - u, u - u1, 0), Math.max(v0 - v, v - v1, 0)) < r || (!t.kind && this.junto(s.cells, x, z, r)); }, (p) => (frente(p.x, p.z) >= 0 ? t.face : t.face + Math.PI), at); // cai para fora da vala
    if (!novo) return; if (t.kind) { if (t.kind < 3) for (const c of s.cells) this.chao.push(c.i); } else this.capina(s.cells);
  }
  /** A obra andou desde a última vez? 0: não; 1: apareceu agora; 2: avançou, e uma árvore pode ter caído ali nesse meio-tempo, com a obra a meio ou estragada por granada. */
  private andou(o: object, n: number): 0 | 1 | 2 { const era = this.avanco.get(o) ?? 0; if (n !== era) this.avanco.set(o, n); return n <= era ? 0 : era ? 2 : 1; }
  /** Debaixo do toldo, quando os enfermeiros começam a montar, e debaixo da caixa, assim que ela é posta. */
  private miudos(at: number) {
    const S = this.S, nada = () => 0; for (const m of S.med) for (const p of m.postos.L) if (this.andou(p, p.obra > 0 ? 1 : 0)) this.raspa(p.x, p.z, (x, z, r) => hypot(Math.max(Math.abs(x - p.x) - TOLDO[0], 0), Math.max(Math.abs(z - p.z) - TOLDO[1], 0)) < r, nada, at, MIUDO);
    for (const q of S.supply) for (const b of q.boxes) if (this.andou(b, 1)) this.raspa(b.x, b.z, (x, z, r) => hypot(x - b.x, z - b.z) < r + CAIXA, nada, at, MIUDO);
    for (const L of S.barris.todos) for (const b of L) if (!b.posto) this.avanco.delete(b); else if (this.andou(b, 1)) this.raspa(b.x, b.z, (x, z, r) => hypot(x - b.x, z - b.z) < r + CAIXA, nada, at, MIUDO);
  }
  /** A cada meio segundo. Se nenhuma obra andou, não há o que ver. Cada vaga é revista a cada doze avos que ganha, que é quando o chão muda; aterrada de todo, volta ao começo. */
  tick(at = this.S.t) {
    this.miudos(at); const { ter: T, homes: H } = this.S, v = `${T.digVersion} ${T.workVersion} ${H.version} ${T.trenches.length}`; if (v === this.visto) return; this.visto = v;
    for (const t of T.trenches) for (let k = 0; k < t.st.length; k++) { const s = t.st[k], a = this.andou(s, (s.p * 12) | 0); if (a) this.vaga(t, s, k, a === 1, at); }
    for (const o of H.items) { const a = this.andou(o, Math.ceil(o.p * 12)); if (!a) continue; if (o.cells.length) { this.raspa(o.x, o.z, (x, z, r) => this.junto(o.cells, x, z, r), () => o.t.face + Math.PI, at); if (a === 1) this.capina(o.cells); } else if (!o.com) this.raspa(o.x, o.z, (x, z, r) => hypot(x - o.x, z - o.z) < r + o.r * 0.8, () => o.t.face + Math.PI, at); }
  }
}
