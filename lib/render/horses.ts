// Os cavalos em campo: montados, presos, soltos e mortos. Cada um anda com as próprias patas (`andar.ts`), cai com física (`tombo.ts`) e é desenhado por `tropilha.ts`.
// Só desenho: a simulação diz onde o cavalo está e a que velocidade vai, e nada daqui volta para ela.
import * as THREE from "three";
import type { Sim } from "../sim/sim";
import type { Horse, Side } from "../sim/types";
import { angDiff, clamp } from "../sim/rng";
import { Andar, type Rumo } from "./andar";
import { LORO, NO, P, quadros } from "./cavalo";
import type { Olho } from "./niveis";
import type { Pile } from "./ragdoll";
import { Tombo, type Modo } from "./tombo";
import { Tropilha, pelagem, type Pelo } from "./tropilha";

type V3 = [number, number, number];
interface Bicho { a: Andar; q: Tombo | null; k: number; pelo: Pelo; x: number; z: number; posto: boolean; medo: number; barro: number; sangue: number; /** Já desenhado e parado: os ossos não mudam mais. */ pronto: boolean; vx: number; vz: number; forca: number; /** Dorso no instante em que caiu. */ D: Float64Array; /** Distância à câmera no último quadro; negativa, fora da tela. */ d: number; falta: number }
/** A queda que o cavaleiro sofre junto. */
export interface Tranco { modo: Modo; v: number; f: number; lado: 1 | -1; forca: number; q: Tombo; D: Float64Array }
export interface Sela { o: V3; x: V3; y: V3; z: V3; k: number; a: Andar }

export class Horses {
  group = new THREE.Group(); private sim: Sim; private B: Bicho[] = []; private vis: number[] = []; private tropa: Tropilha; private F = new Float32Array(NO * 12); private r: Rumo; private estouros: { x: number; z: number; R: number; t: number }[] = []; private pile: Pile; private at: (x: number, z: number) => number;
  /** Casco que pousa: onde, para que lado vai o cavalo, se é do lado esquerdo e com que força. */ step: ((x: number, z: number, f: number, left: boolean, forca: number) => void) | null = null;
  constructor(sim: Sim, pile: Pile) {
    this.sim = sim; this.pile = pile; this.at = (x, z) => Math.max(sim.ter.at(x, z), -0.4); this.tropa = new Tropilha(sim.cav.horses.length + 16); this.group.add(this.tropa.group); this.r = { x: 0, z: 0, f: 0, v: 0, t: 0, at: this.at, modo: "solto", medo: 0, golpe: 0, carga: false };
    this.carregou = this.tropa.liga().catch((e) => console.warn("cavalos:", e));
  }
  /** Cumpre-se quando as malhas chegam, ou quando não puderam chegar. */ readonly carregou: Promise<void>;
  /** Pede já a malha de perto, para quem não quer ver a troca. */ perto() { return this.tropa.traz(); }
  dispose() { this.tropa.dispose(); }
  private bicho(h: Horse) { return (this.B[h.id] ??= this.cria(h)); }
  private cria(h: Horse): Bicho { const k = 1.12 * (0.965 + ((h.seed * 7.31) % 1) * 0.07), a = new Andar(h.seed, k); a.pisa = (x, z, f, esq, _mao, forca) => { if (this.vis[h.id]) this.step?.(x, z, f, esq, forca); }; return { a, q: null, k, pelo: pelagem(h.seed), x: 0, z: 0, posto: false, medo: 0, barro: 0.35 + ((h.seed * 3.7) % 1) * 0.45, sangue: 0, pronto: false, vx: 0, vz: 0, forca: 0, D: new Float64Array(12), d: 0, falta: 0 }; }
  /** Estampido ou pancada por perto: orelhas, cabeça alta, passo curto. */
  assusta(x: number, z: number, R: number, f: number) { for (const h of this.sim.cav.horses) { const b = this.B[h.id]; if (!b || h.st === "dead" || h.st === "gone") continue; const d = Math.hypot(h.x - x, h.z - z); if (d < R) b.medo = Math.max(b.medo, f * (1 - d / R)); } }
  /** Estouro: joga longe quem cair por causa dele e também o cavalo que já estava morto. */
  estoura(x: number, z: number, R: number) {
    this.estouros.push({ x, z, R: R + 2.5, t: this.sim.t }); if (this.estouros.length > 12) this.estouros.shift();
    for (const h of this.sim.cav.horses) { const b = this.B[h.id], q = b?.q; if (!q) continue; const dx = q.p[0] - x, dz = q.p[2] - z, d = Math.hypot(dx, dz) || 0.1; if (d < R) { this.pile.remove(q.tag); q.cai(q.p, new Float32Array(q.p.length), { v: 0, f: h.face, dx: dx / d, dz: dz / d, forca: 0.85 * (1 - d / R) }); b.pronto = false; } }
  }
  /** O chão mudou: os cavalos caídos ali voltam a procurar apoio. */
  refit(near: Set<number>) { for (const b of this.B) if (b?.q?.still && near.has(this.sim.ter.idx(b.q.p[0], b.q.p[2]))) { this.pile.remove(b.q.tag); b.q.wake(); b.pronto = false; } }
  /** Assento e eixos do cavalo vivo, e o tamanho dele. */
  sela(h: Horse): Sela | null { const b = this.B[h.id]; if (!b || !b.posto || b.q) return null; const s = b.a.sela; return { o: s.o, x: s.x, y: s.y, z: s.z, k: b.k, a: b.a }; }
  /** Eixos do dorso do cavalo que cai (x, y, z e origem, 12 números), para o cavaleiro ainda preso à sela ir junto. */
  dorso(q: { p: Float32Array }, D: Float64Array) {
    const p = q.p, a = P.LOM * 3, b = P.CER * 3, c = P.EST * 3; let zx = p[b] - p[a], zy = p[b + 1] - p[a + 1], zz = p[b + 2] - p[a + 2], l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l; const ux = p[b] - p[c], uy = p[b + 1] - p[c + 1], uz = p[b + 2] - p[c + 2]; let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    D[0] = xx; D[1] = xy; D[2] = xz; D[3] = zy * xz - zz * xy; D[4] = zz * xx - zx * xz; D[5] = zx * xy - zy * xx; D[6] = zx; D[7] = zy; D[8] = zz; D[9] = p[a]; D[10] = p[a + 1]; D[11] = p[a + 2]; return D;
  }
  /** Onde o pé calça o estribo: pende do assento, a meio caminho entre o prumo e o corpo do cavalo. O loro é regulado pela perna de `homem` (o tamanho dele). */
  estribo(S: Sela, e: number, homem: number): V3 { const l = e ? 1 : -1, w = 0.55, dx = -S.y[0] * (1 - w), dy = -S.y[1] * (1 - w) - w, dz = -S.y[2] * (1 - w), m = clamp((0.857 * homem) / S.k - 0.295, 0.44, LORO) / (Math.hypot(dx, dy, dz) || 1), g = (r: number, q: number) => S.o[r] + (S.x[r] * 0.335 * l + S.z[r] * 0.08 - S.y[r] * 0.195 + q * m) * S.k; return [g(0, dx), g(1, dy), g(2, dz)]; }
  /** O cavaleiro diz onde estão os pés e a mão das rédeas, para loros e rédeas os seguirem. */
  monta(h: Horse, pes: V3[] | null, mao: V3 | null) { const b = this.B[h.id]; if (b) { b.a.g.pes = pes; b.a.g.mao = mao; } }
  /** A queda deste cavalo, para quem caiu com ele. */
  tranco(h: Horse): Tranco | null { const b = this.B[h.id], q = b?.q; return q ? { modo: q.modo, v: Math.hypot(b.vx, b.vz), f: h.face, lado: q.lado, forca: b.forca, q, D: b.D } : null; }

  /** Conta de quadros, para os de fora da tela não se refazerem todos no mesmo; negativa, sem ela. */ vez = -1;
  update(a: number, dt: number, player: Side | -1, men: Float32Array, frozen: boolean) {
    const S = this.sim, H = S.cav.horses, r = this.r; this.tropa.cabe(H.length);
    for (const h of H) {
      const i = h.id, seen = h.st !== "gone" && (!h.by || h.st !== "up" || men[h.by.id] > 0.3 || player === h.by.side); this.vis[i] = seen ? 1 : 0; const b = this.bicho(h); if (h.st === "gone") { if (b.q) this.pile.remove(b.q.tag); b.q = null; b.posto = b.pronto = false; b.sangue = 0; continue; }
      const x = h.px + (h.x - h.px) * a, z = h.pz + (h.z - h.pz) * a, f = h.pface + angDiff(h.pface, h.face) * a;
      if (h.st === "dead") { if (!b.q) this.derruba(h, b, x, z, f); if (!frozen && !b.q!.still) { b.q!.atualiza(dt, this.at, this.pile); b.pronto = false; } b.sangue = Math.min(1, b.sangue + dt * 0.25); continue; }
      if (b.q) { this.pile.remove(b.q.tag); b.q = null; b.posto = b.pronto = false; b.sangue = 0; } if (!b.posto || Math.hypot(x - b.x, z - b.z) > 2.5) { b.a.poe(x, z, f, this.at); b.posto = true; b.x = x; b.z = z; b.vx = b.vz = 0; }
      if (frozen || dt <= 0) continue; b.falta += dt; const fora = b.d < 0; if (fora && (this.vez < 0 ? b.falta < 0.05 : b.falta < 0.15 && (this.vez + i) % 3)) continue; const D = b.falta, hz = fora ? 20 : 45; b.falta = 0; // fora da tela, passos mais espaçados
      const s = h.by, x0 = b.x, z0 = b.z, n = Math.max(1, Math.ceil(D * hz - 1e-6)), m = 1 - Math.exp(-D * 8); b.vx += ((x - x0) / D - b.vx) * m; b.vz += ((z - z0) / D - b.vz) * m; b.medo *= Math.exp(-D * 0.7); if (h.hp < 1) b.sangue = Math.max(b.sangue, (1 - h.hp) * 0.7);
      r.f = f; r.v = h.v; r.modo = h.st === "up" ? "montado" : h.st === "tied" ? "preso" : "solto"; r.medo = clamp(b.medo + (h.st === "loose" && h.t < 5 ? 0.8 : 0) + (s && s.sup > 0.5 ? 0.2 : 0), 0, 1); r.golpe = clamp(1 - (S.t - h.hitT) * 1.6, 0, 1); r.carga = !!s && s.c.order.k === "charge" && h.v > 3; if (h.st !== "up") b.a.g.pes = b.a.g.mao = null;
      for (let k = 1; k <= n; k++) { r.x = x0 + ((x - x0) * k) / n; r.z = z0 + ((z - z0) * k) / n; r.t = S.t - D + (D * k) / n; b.a.passo(D / n, r, hz); } b.x = x; b.z = z;
    }
  }
  /** O cavalo vivo passa à física com a pose e a velocidade que tinha. */
  private derruba(h: Horse, b: Bicho, x: number, z: number, f: number) {
    if (!b.posto) { b.a.poe(x, z, f, this.at); b.posto = true; b.x = x; b.z = z; } const q = (b.q = new Tombo(b.k, h.seed)), T = this.sim.t; let dx = Math.sin(h.seed * 40), dz = Math.cos(h.seed * 40), forca = 0;
    for (const e of this.estouros) { const X = x - e.x, Z = z - e.z, d = Math.hypot(X, Z) || 0.1; if (T >= e.t && T - e.t < 0.35 && d < e.R && 1 - d / e.R > forca) { forca = 1 - d / e.R; dx = X / d; dz = Z / d; } }
    b.forca = forca; this.dorso(b.a, b.D); q.cai(b.a.p, b.a.vel, { v: Math.hypot(b.vx, b.vz), f, dx, dz, forca }); b.pronto = false; b.sangue = Math.max(b.sangue, 0.35);
  }
  /** Depois de homens e cavalos no lugar: os ossos de quem aparece. */
  vestir(O: Olho) {
    const T = this.tropa; T.comeca(this.sim.t);
    for (const h of this.sim.cav.horses) {
      const i = h.id, b = this.B[i]; if (!b || !this.vis[i] || !b.posto) continue; const p = b.q ? b.q.p : b.a.p, d = (b.d = O.ve(p[3], p[4], p[5])); if (d < 0) continue;
      if (!b.pronto) { quadros(p, this.F, b.q ? b.q.g : b.a.g, b.k); T.ossos(i, this.F, b.k); b.pronto = !!b.q?.still && b.sangue >= 1; const w = b.q ? 0 : -0.035; T.ficha(i, b.pelo, b.barro, clamp(b.vx * w, -0.3, 0.3) - 0.02, clamp(b.vz * w, -0.3, 0.3), h.seed, b.sangue); }
      T.poe(i, d);
    }
    T.acaba();
  }
}
