// Como o fogo aparece no capim e nas árvores. A simulação só diz o que arde e por quanto tempo ainda; aqui cada foco ganha começo, auge e fim:
// o capim pega por um lado, a linha de fogo o atravessa e deixa brasa; a árvore acende no pé, a chama sobe até a copa, mais do lado para onde sopra o vento.
import { clamp, smooth } from "../sim/rng.ts";
import { FC, FD, FW, WIND, type Movel, type Tree, type Wild } from "../sim/wild.ts";
import type { Terrain } from "../sim/terrain";
import { LOD } from "./detail.ts";
import type { Particles } from "./fx";
import type { Foco, Fumaca } from "./fumaca";
import type { Wear } from "./tracks";

const R = Math.random;
/** Força da chama numa casa de capim, de 0 a 1, quando já se foi a parte `k` da sua queima. */
export const forca = (k: number) => smooth(0, 0.2, k) * (1 - 0.88 * smooth(0.42, 0.95, k));
/** O mesmo para uma árvore ou moita: custa mais a pegar e arde mais tempo no auge. */
export const forcaArvore = (k: number) => (0.25 + 0.75 * smooth(0.02, 0.3, k)) * (1 - 0.8 * smooth(0.6, 1, k));
/** Até que altura, de 0 a 1, a chama já subiu pela árvore. A copa dá a mesma conta em `flora.ts`. */
export const SUBIDA = 0.3; export const frente = (k: number) => clamp(k / SUBIDA, 0, 1);
/** Barraca, carroça e caixote: metros que a queima anda até o fim, e a que distância do centro ela começa. O sombreador de `flora.ts` usa os mesmos. */
export const QUEIMA_M = 7.5, QUEIMA_R = 1.7;
/** Quanto arde uma casa: quanto tempo ao todo e de que lado o fogo entrou. */
interface Casa { vida: number; dx: number; dz: number }

export class Incendio {
  private casas = new Map<number, Casa>(); private restos: { x: number; z: number; fim: number }[] = []; private clock = 0; private fioT = 0; private limpa = 0;
  private F: Wild; private T: Terrain; constructor(F: Wild, T: Terrain) { this.F = F; this.T = T; }
  /** Quanto da queima desta casa já passou, de 0 a 1. */
  parte(i: number) { const c = this.casas.get(i); return c ? clamp(1 - this.F.heat[i] / c.vida, 0, 1) : 0; }
  forca(i: number) { return forca(this.parte(i)); }
  /** Repara nas casas que acabaram de pegar: o fogo entra pelo lado das vizinhas que já ardiam. */
  sync(dt: number) {
    const { F, casas } = this; for (const i of F.burning) if (!casas.has(i)) { let dx = 0, dz = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && casas.has(i + b * FW + a)) { dx -= a; dz -= b; } const L = Math.hypot(dx, dz); casas.set(i, { vida: Math.max(0.5, F.heat[i]), dx: L ? dx / L : 0, dz: L ? dz / L : 0 }); }
    if ((this.limpa -= dt) <= 0 && casas.size > F.burning.length) { this.limpa = 1; for (const i of casas.keys()) if (!(F.heat[i] > 0)) casas.delete(i); }
  }
  /** Pontos quentes para a fumaça, em megawatts: uma casa de capim no auge dá pouco mais de um. */
  focos(out: Foco[]) {
    const { F, T } = this; for (const i of F.burning) { const k = this.parte(i), x = (i % FW) * FC + 1, z = ((i / FW) | 0) * FC + 1; out.push({ x, y: T.at(x, z) + 0.7, z, q: 0.06 + 1.1 * forca(k), tom: 0.42 - 0.34 * smooth(0.45, 0.95, k) }); }
    for (const q of F.blazing) { const b = q.t === "bush", s = b ? 0.55 : q.s, v = forcaArvore(q.char); out.push({ x: q.x, y: T.at(q.x, q.z) + (b ? 0.9 : q.st === 1 ? 1 : 1 + 3.6 * s * frente(q.char)), z: q.z, q: (b ? 0.8 : 3.2 * s) * v, tom: 0.62 - 0.3 * smooth(0.6, 1, q.char) }); }
    for (const m of F.ardendo) out.push({ x: m.x, y: T.at(m.x, m.z) + 1.2, z: m.z, q: { tent: 3.4, wagon: 2.8, crate: 0.7, log: 0.8 }[m.t] * forcaArvore(m.char), tom: m.t === "tent" ? 0.5 : 0.66 });
  }
  /** Um ponto em chamas de um objeto do acampamento, ou nulo se o que foi sorteado ainda não pegou ou já se consumiu. */
  private brasido(m: Movel): [number, number, number] | null {
    const a = R() * 2 - 1, b = R() * 2 - 1, cai = 1 - 0.8 * smooth(0.62, 1, m.char); let x = a, y = 0, z = b;
    if (m.t === "tent") { x = a * 1.7; z = b * 2; y = 2.2 * (1 - Math.abs(a)); } else if (m.t === "wagon") { x = a * 1.7; z = b * 0.75; y = 0.6 + R() * 0.8; } else if (m.t === "crate") { x = a * 0.45; z = b * 0.3; y = R() * 0.9; } else { x = a * 2.2; z = b * 0.25; y = 0.3; }
    const de = m.de - m.r, d = m.t === "log" ? Math.abs(x - Math.sin(de) * 2.2) : Math.hypot(x - Math.sin(de) * QUEIMA_R, (y - 0.2) * 0.6, z - Math.cos(de) * QUEIMA_R), e = QUEIMA_M * m.char + 0.5 - d; if (e < 0) return null; if (m.t === "tent" && e > 1.7) y = R() * 0.35; /* o pano já se foi: ali só o chão arde */
    const c = Math.cos(m.r), s = Math.sin(m.r); return [m.x + (c * x + s * z) * m.s, y * m.s * cai, m.z + (-s * x + c * z) * m.s];
  }
  private movel(m: Movel, t: number, p: number, g: number, perto: boolean, fogo: Particles) {
    const v = forcaArvore(m.char), base = this.T.at(m.x, m.z), G = { tent: [7, 1.1], wagon: [5, 1], crate: [2, 0.6], log: [3, 0.65] }[m.t];
    for (let n = 0; n < G[0]; n++) if (R() < p * (0.35 + 0.65 * v)) { const q = this.brasido(m); if (q) fogo.add(t + R() * 0.1, 7, q[0], base + 0.1 + q[1], q[2], (0.6 + R()) * G[1] * g * (0.4 + 0.7 * v), 0.45 + R() * 0.4, (R() - 0.5) * 0.4, 1 + R() * 1.4, (R() - 0.5) * 0.4); }
    if (perto && R() < p * 0.7 * v * G[1]) { const q = this.brasido(m); if (q) fogo.add(t, R() < 0.6 ? 10 : 11, q[0], base + 0.3 + q[1], q[2], 0.035 + R() * 0.05, 1.5 + R() * 2.5, R() - 0.5, 1.5 + R() * 2.5, R() - 0.5); }
  }
  /** O capim em volta das chamas solta um fio branco pouco antes de pegar. */
  private vapor(t: number, x: number, z: number, alcance: number, fumo: Fumaca) {
    const B = this.F.burning; if (!B.length) return; for (let n = 0; n < Math.min(6, B.length); n++) { const i = B[(R() * B.length) | 0], X = (i % FW) + ((R() * 3) | 0) - 1, Z = ((i / FW) | 0) + ((R() * 3) | 0) - 1; if (X < 0 || Z < 0 || X >= FW || Z >= FD) continue; const j = Z * FW + X, a = X * FC + 2 * R(), b = Z * FC + 2 * R(); if (this.F.heat[j] > 0 || this.F.ash[j] || this.F.seca(j) < 0.4 || Math.hypot(a - x, b - z) > alcance) continue; fumo.fio(t, a, this.T.at(a, b) + 0.2, b, 0.3 + R() * 0.2, 3 + R() * 2, 0.05, 0.2, 0.8, 0.3); return; }
  }
  /** `x`, `z` e `dist`: para onde e de quão longe se olha. Longe dali, menos chamas e maiores; nunca nenhuma, porque um incêndio se vê do outro lado do campo. */
  solta(dt: number, t: number, x: number, z: number, dist: number, fogo: Particles, fumo: Fumaca, chao: Wear) {
    const F = this.F; for (const i of F.fresh) { const X = (i % FW) * FC + 1, Z = ((i / FW) | 0) * FC + 1; chao.spot(X, Z, 2, 1, 255); if (R() < 0.45) { if (this.restos.length >= 160) this.restos.shift(); this.restos.push({ x: X + (R() - 0.5) * 1.6, z: Z + (R() - 0.5) * 1.6, fim: t + 25 + R() * 35 }); } } F.fresh.length = 0;
    this.rescaldo(dt, t, x, z, dist, fumo); if ((this.clock -= dt) > 0 || (!F.burning.length && !F.blazing.length && !F.ardendo.length)) return; this.clock = 0.1;
    const alcance = 60 + dist * 1.6, perto = (a: number, b: number) => Math.hypot(a - x, b - z) < alcance, C: number[] = [], CL: number[] = [], B: Tree[] = [], BL: Tree[] = [];
    for (const i of F.burning) (perto((i % FW) * FC, ((i / FW) | 0) * FC) ? C : CL).push(i); for (const q of F.blazing) (perto(q.x, q.z) ? B : BL).push(q);
    this.vapor(t, x, z, alcance, fumo); const M = F.ardendo.length * 6;
    const p = Math.min(1, 150 / (C.length * 2.6 + B.length * 5 + M + 1)), g = 1 / Math.sqrt(Math.max(p, 0.12)), pl = Math.min(0.5, 45 / (CL.length * 2.6 + BL.length * 5 + 1)), gl = Math.min(2.1, 1 / Math.sqrt(Math.max(pl, 0.12)));
    for (const i of C) this.capim(i, t, p, g, true, fogo, chao); for (const i of CL) this.capim(i, t, pl, gl, false, fogo, chao); for (const q of B) this.arvore(q, t, p, g, true, fogo); for (const q of BL) this.arvore(q, t, pl, gl, false, fogo);
    for (const m of F.ardendo) { const q = perto(m.x, m.z); this.movel(m, t, q ? p : pl, q ? g : gl, q, fogo); if (m.char > 0.35 && R() < 0.06) chao.spot(m.x + (R() - 0.5) * 2, m.z + (R() - 0.5) * 2, m.t === "crate" ? 0.9 : 1.6, 1, 90); }
  }
  private capim(i: number, t: number, p: number, g: number, perto: boolean, fogo: Particles, chao: Wear) {
    const T = this.T, c = this.casas.get(i); if (!c) return; const k = this.parte(i), v = forca(k), cx = (i % FW) * FC + 1, cz = ((i / FW) | 0) * FC + 1, solto = !c.dx && !c.dz;
    // onde está a linha de fogo: entra por um lado, atravessa a casa enquanto cresce e sai pelo outro; sem vizinha que ardesse, abre do meio para fora
    const onde = (): [number, number] => { const u = k / 0.5; if (u > 1 || solto) { const m = solto ? Math.min(1, 0.25 + u) : 1; return [cx + (R() * 2 - 1) * m, cz + (R() * 2 - 1) * m]; } const f = -1.1 + 2.2 * u - R() * R() * 0.9, l = R() * 2 - 1; return [cx + c.dx * f - c.dz * l, cz + c.dz * f + c.dx * l]; };
    if (perto && R() < 0.05 * v) { const [x, z] = onde(); chao.spot(x, z, 0.8, 1, 60); }
    if (perto && R() < p * (LOD.top ? 0.5 : 0.25) * (0.3 + 0.7 * v)) { const [x, z] = onde(); fogo.add(t, 10, x, T.at(x, z) + 0.4, z, 0.035 + R() * 0.035, 1.2 + R() * 1.6, (R() - 0.5) * 1.2, 1.5 + R() * 2.5, (R() - 0.5) * 1.2); } // fagulhas
    for (let n = 0; n < (LOD.top && perto ? 3 : 2); n++) if (R() < p * (0.16 + 0.84 * v)) { const [x, z] = onde(); fogo.add(t + R() * 0.1, 7, x, T.at(x, z) + 0.12 + 0.12 * v, z, (0.5 + R() * 0.85) * g * (0.3 + 0.95 * v), 0.45 + R() * 0.4, (R() - 0.5) * 0.4, 0.8 + (0.4 + R() * 1.1) * v, (R() - 0.5) * 0.4); }
  }
  private arvore(q: Tree, t: number, p: number, g: number, perto: boolean, fogo: Particles) {
    const T = this.T, moita = q.t === "bush", s = moita ? 0.55 : q.s, cai = q.st === 1, k = q.char, v = forcaArvore(k), H = moita ? 0.95 : 4.9 * s, topo = cai ? 1 : frente(k), base = T.at(q.x, q.z), larg = (h: number) => (moita ? 0.5 : h < 0.42 ? 0.22 + 0.1 * (1 - h / 0.42) : 1.25 * s * Math.sqrt(Math.max(0.12, 1 - ((h - 0.72) / 0.36) ** 2))); // tronco fino, copa larga
    const ponto = (): [number, number, number] => { if (cai) { const u = R() * H, x = q.x + Math.sin(q.dir) * u + (R() - 0.5) * 1.5 * s, z = q.z + Math.cos(q.dir) * u + (R() - 0.5) * 1.5 * s; return [x, T.at(x, z) + 0.3, z]; } const h = Math.max(0, topo * (k > SUBIDA ? 0.12 + 0.9 * R() : 1 - R() * R() * 0.75)), a = R() * 6.28, r = larg(h) * Math.sqrt(R()), l = larg(h) * 0.35; return [q.x + Math.sin(a) * r + WIND.x * l, base + 0.15 + h * H, q.z + Math.cos(a) * r + WIND.z * l]; };
    const n = moita ? 2 : 5; for (let e = 0; e < n; e++) if (R() < p * (0.25 + 0.75 * v)) { const [x, y, z] = ponto(); fogo.add(t + R() * 0.1, 7, x, y, z, (0.85 + R() * 1.3) * g * Math.max(0.55, s) * (0.4 + 0.7 * v), 0.5 + R() * 0.45, (R() - 0.5) * 0.5, 1.3 + R() * 1.7, (R() - 0.5) * 0.5); }
    if (!perto) return;
    if (R() < p * (LOD.top ? 0.9 : 0.45) * v) { const [x, y, z] = ponto(); fogo.add(t, 10, x, y, z, 0.035 + R() * 0.04, 1.5 + R() * 2, R() - 0.5, 1.5 + R() * 3, R() - 0.5); }
    if (LOD.hi && R() < p * 0.6 * v) { const [x, y, z] = ponto(); fogo.add(t, 11, x, y + 0.5, z, 0.04 + R() * 0.07, 4 + R() * 5, (R() - 0.5) * 2, 1 + R() * 2, (R() - 0.5) * 2); }
  }
  /** Capim que acabou de arder: por meio minuto ou mais, fios brancos e ralos. É assim que se lê de longe onde o fogo já passou. */
  private rescaldo(dt: number, t: number, x: number, z: number, dist: number, fumo: Fumaca) {
    const L = this.restos; if (!L.length || (this.fioT -= dt) > 0) return; this.fioT = 0.14; let n = 0; for (const r of L) if (r.fim > t) L[n++] = r; L.length = n; if (!n || R() > n / 12) return;
    const r = L[(R() * n) | 0]; if (Math.hypot(r.x - x, r.z - z) > 90 + dist * 1.6) return; fumo.fio(t, r.x, this.T.at(r.x, r.z) + 0.15, r.z, 0.35 + R() * 0.25, 6 + R() * 4, 0.03, 0.15, 0.55 + R() * 0.35, 0.3 * Math.min(1, (r.fim - t) / 12));
  }
}
