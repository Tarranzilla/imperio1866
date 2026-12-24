// Pessoa B. Quem vai ao chão vivo: do pedido à queda, ao repouso e à volta.
import { sorte as tira } from "../sim/gente.ts"; import { caido } from "../sim/retirada.ts"; import type { Apoio } from "./apoio.ts"; import { DEITADO, levanta } from "./levantar.ts"; import { amansa, assenta, entre, firma, freia, guarda, mistura, peito, suave, type Guardado } from "./mistura.ts"; import { GUN_A, HEAD, J, NJ } from "./ragdoll.ts"; import { conduz, demora, desaba, joga, juntasDe, larga, tropeca, Vivo, type Lado } from "./vivo.ts";
import type { Meios, NoChao, Pedido, Quadro, Rag, Soldier } from "./reacoes-tipos.ts"; import { NP } from "./reacoes-tipos.ts";
const { sin, cos, max, min, abs, hypot: hyp, atan2, PI } = Math;

export type Fase = "cai" | "quieto" | "volta";
/** Preso a `Caido.viva`. `t`: tempo na fase; `de`: corpo de onde a volta partiu; `costas`: como parou; `dur`: quanto dura a volta. */
export interface Queda { p: Pedido; fase: Fase; t: number; g: Vivo; de: Guardado | null; antes: Float32Array; costas: boolean; dur: number; sorte: () => number }
/** O que mais se guarda dele. `n`: número só dele; `mix`: quanto do começo da volta é mistura; `pe`: levanta-se, em vez de ficar ferido; `espera`: quanto fica caído; `arma`: onde a arma ficou, nas medidas da pose; `corta`: sobrou do teto. */
interface Caso extends Queda { n: number; mix: number; pe: boolean; espera: number; sobe: number; destro: boolean; arma: Float32Array | null; corta: boolean; /** Tempo desde o começo da queda. */ corre: number; lado: Lado }
const OCUPADO = new Set(["sleep", "sit", "melee", "finish", "drag", "treat"]), PARADO = new Float32Array(NP);

export class Chao implements NoChao {
  /** Quem procura o melhor lugar para o ferido assentar. */ apoio: Apoio | null = null;
  protected m: Meios; private L = new Map<number, Caso>(); private era = new Uint8Array(0); private alvoG = new Vivo(1, false); private B: Guardado = guarda(new Float32Array(NJ * 3)); private fim = new Float32Array(NP); private q = new Float32Array(NP);
  constructor(m: Meios) { this.m = m; }
  get corpos() { let n = 0; for (const c of this.L.values()) if (c.fase !== "volta") n++; return n; }
  ocupa(i: number) { return this.L.has(i); }

  pede(p: Pedido) {
    const { m } = this, s = p.s, i = s.id, Q = m.quadro, solto = p.jeito === "larga", c = this.L.get(i); if (c) { if (p.ferido) c.p = { ...c.p, ferido: true }; return p.ferido; }
    if (!(s.st === "ok" || s.st === "rout" || (s.st === "down" && p.ferido)) || m.noCavalo(i) || m.abrigado(i) || m.visto(i) < 0.4 || (!solto && (s.lift > 0.05 || m.levado(i) || (s.st === "down" && this.era[i] === 1)))) return false; // ferido que já estava caído não cai outra vez
    if (!p.ferido && (s.gun || s.gunner || s.porter || s.c.band || OCUPADO.has(s.act) || (s.pose === 2 && p.jeito !== "larga") || (s.medic && s.lift === 0 && this.leva(s)))) return false;
    const k = m.medida(i), o = m.onde(i); if (!k || !o) return false; const O = { ...o }, g = new Vivo(k, false); m.juntas(s, g); m.pose(i, this.q);
    const d = m.dist(i), fundo = m.S.ter.at(O.x, O.z) < -0.5, baixo = !solto && g.p[1] - m.chao(g.p[0], g.p[2]) < 0.42 * k, lim = p.jeito === "joga" ? 120 : p.jeito === "tropeca" ? (p.ferido ? 60 : 45) : p.d > 0 ? 120 : 60, fisica = Q.vagas > 0 && d <= lim && !fundo && !baixo;
    if (!fisica && (!p.ferido || d > 150 || this.L.size > 40)) return false; let h = 0; const n = Math.floor(m.S.t * 20), sorte = () => tira(i, n, 40 + h++);
    const C: Caso = { p: { ...p }, fase: "cai", t: 0, g, de: null, antes: g.p.slice(), costas: false, dur: 1, sorte, n: sorte(), mix: 0, pe: false, espera: 0, sobe: 0, destro: m.livre(s) === 1, arma: null, corta: false, corre: 0, lado: "costas" }; this.L.set(i, C); m.poe(i, C); if (s.st === "down") this.era[i] = 1;
    if (!fisica) { this.volte(s, C, baixo ? 0.9 : 1.15); return true; }
    Q.vagas--; const l = hyp(s.x - s.px, s.z - s.pz), v = l > 1e-4 ? O.v / l : 0, vx = (s.x - s.px) * v, vz = (s.z - s.pz) * v, a = { x: O.x, z: O.z, f: O.f, q: this.q, vx, vz }; g.arruma(3); g.all(vx, 0, vz); if (C.destro) g.empunha = 0; let jeito = p.jeito; if (jeito === "desaba" && O.v > 2) jeito = C.p.jeito = "tropeca";
    if (jeito === "joga") { if (p.ferido) { const x = s.x - O.x, z = s.z - O.z, e = hyp(x, z); if (e > 0.4) { C.p.dx = x / e; C.p.dz = z / e; C.p.d = max(0.05, 2.2 * (1 - (e / 0.62 - 1.2) / 2.2)); } } joga(g, C.p, sorte); } // a simulação já o levou para lá: cai perto dela
    else if (jeito === "tropeca") tropeca(g, C.p, sorte, a); else if (solto) larga(g, C.p, sorte); else { C.lado = this.lado(s, C, O.f); desaba(g, C.p, C.lado, sorte, a, this.deitada(s, C), C.destro); }
    return true;
  }
  /** Padioleiro com ferido na padiola. */
  private leva(s: Soldier) { for (const M of this.m.S.med) for (const t of M.teams) if ((t.a === s || t.b === s) && (t.st === "load" || t.st === "carry")) return true; return false; }
  /** De que lado ele fica: o ferido, como a simulação o tem; os outros, conforme o empurrão. */
  private lado(s: Soldier, C: Caso, f: number): Lado { if (s.st === "down") return s.crawl ? "brucos" : abs(this.m.alvo(s)[3]) > 0.55 && s.seed >= 0.33 ? "lado" : "costas"; const a = C.p.dx * sin(f) + C.p.dz * cos(f); return a > 0.5 ? "brucos" : a < -0.35 ? "costas" : "lado"; }
  /** A pose em que ele acaba no chão. */
  private deitada(s: Soldier, C: Caso) { const t = this.fim; if (s.st === "down") t.set(this.m.alvo(s)); else { t.set(PARADO); t.set(DEITADO[C.lado]); if (!C.destro) t[3] = -t[3]; } return t; }

  comeca(Q: Quadro) {
    const { m, L } = this, H = m.S.men; if (this.era.length !== H.length) { this.era = new Uint8Array(H.length).fill(2); } if (Q.parado) return;
    for (const s of H) { const i = s.id, a = s.st !== "down" ? 0 : caido(s) ? 1 : 3, b = this.era[i]; if (a === b) continue; this.era[i] = a; if (a === 1 && b === 3 && !s.anda) { this.era[i] = 0; if (!this.pede({ s, jeito: "desaba", dx: sin(s.face), dz: cos(s.face), f: 0, d: 0, ferido: true })) this.era[i] = 1; continue; } /* vinha de pé e as forças acabaram; quem se deita de propósito não cai */ if (a === 1 && !b && s.lift < 0.05 && !L.has(i) && !m.noCavalo(i)) { const o = m.onde(i); if (o) this.pede({ s, jeito: o.v > 2 ? "tropeca" : "desaba", dx: -sin(o.f), dz: -cos(o.f), f: 0, d: 0, ferido: true }); } } // ferido sem golpe conhecido
    if (Q.sobra > 0) { const A = [...L].filter(([, c]) => c.fase !== "volta").sort((a, b) => m.dist(b[0]) - m.dist(a[0])); for (let k = 0; k < min(Q.sobra, A.length); k++) A[k][1].corta = true; }
  }

  cai(s: Soldier, dt: number) {
    const C = this.L.get(s.id), { m } = this; if (!C) return false; const { g } = C, down = s.st === "down"; if (!down && s.st !== "ok" && s.st !== "rout") { this.esquece(s.id); return false; }
    if (C.fase === "volta") { if (C.pe === down) this.volte(s, C); return false; } const Q = m.quadro; if (C.corta || Q.passos > 20) { this.volte(s, C); return false; }
    const n = Q.passos > 10 ? 2 : 1, h = dt / n; for (let e = 0; e < n; e++) { C.t += h; C.corre += h; conduz(g, C.p, C.corre, h, g.queda?.fim ? this.deitada(s, C) : null, down, m.apoio, C.n); g.update(h, m.chao, m.pile); }
    const v = max(this.rapidez(g, J.hip), this.rapidez(g, J.neck)), T = demora(g);
    if (C.fase === "cai") { if (T ? C.t > T + 0.04 && (v < 0.35 || C.t > T + 0.4) : (g.deitou > 0.15 && v < 0.3) || C.t > 1.7) { C.fase = "quieto"; C.t = 0; C.espera = down ? 0.05 + C.n * 0.25 : C.p.jeito === "tropeca" ? C.n * 0.25 : 0.3 + 0.8 * min(1, 0.35 * C.p.f + 0.65 * C.n); } }
    else if (C.t >= C.espera || (!down && hyp(s.x - g.p[0], s.z - g.p[2]) > 6)) C.corta = true; // no quadro que vem: neste ele já andou
    m.veste(s, g); return true;
  }
  private rapidez(g: Vivo, j: number) { j *= 3; return hyp(g.p[j] - g.o[j], g.p[j + 1] - g.o[j + 1], g.p[j + 2] - g.o[j + 2]) / g.h; }

  /** Começa a voltar, do corpo como está: o ferido à pose de ferido, os outros a se levantar. */
  private volte(s: Soldier, C: Caso, dur = 0) {
    const { m } = this, { g } = C, p = g.p, i = s.id; g.deixa(); g.queda = null; g.empunha = -1; g.soltaPontos(); g.estorvos = []; C.fase = "volta"; C.t = 0; C.corta = false; C.de = guarda(p); C.antes.set(p); C.pe = s.st !== "down"; const c = peito(p), o = m.onde(i), l = hyp(p[3] - p[0], p[5] - p[2]), alto = p[1] - m.chao(p[0], p[2]) > 0.42 * g.k; C.costas = c > 0;
    let f = l > 0.3 * g.k ? atan2(p[3] - p[0], p[5] - p[2]) : (o?.f ?? s.face), t: Float32Array; if (C.pe) { if (C.costas) f += PI; C.arma = C.destro ? this.noChao(g, f) : null; const inimigo = !!s.foe && hyp(s.foe.x - p[0], s.foe.z - p[2]) < 12, longe = hyp(s.x - p[0], s.z - p[2]) + s.v * 2.5 > 9; C.mix = inimigo || longe ? 0.38 : 0.5; C.dur = (inimigo || longe ? 1.55 : 2.25) * (0.93 + 0.14 * C.n); C.sobe = 0.03; t = this.fim; levanta(t, 0, C.costas, this.copia(m.alvo(s)), C.arma); }
    else { t = this.copia(m.alvo(s)); if (alto) { if (l > 0.3 * g.k && t[2] < 0) f += PI; } else if (t[2] < 0) f += PI; }
    let X = p[0], Z = p[2], vira = 0; if (!C.pe && !alto && this.apoio) { const r = atan2(p[3] - X, p[5] - Z); this.apoio.caiu(s); const v = this.apoio.vaga(s, X, Z, r); if (v) { X = v.x; Z = v.z; f += vira = v.f - r; } } // rola para onde o corpo assenta melhor, dentro da própria volta
    m.ficha(i, X, Z, f, 0.3); m.assume(i, t);
    if (!C.pe) { const G = this.alvoG; G.k = g.k; const W = G.p; W.set(p); juntasDe(t, X, Z, f, g.k, m.apoio, W); const a = entre(C.de, guarda(W, this.B)); C.dur = C.mix = max(dur, 0.8 + 0.9 * suave((a - 0.7) / 1.6) + 0.4 * abs(vira)); /* girar até o lugar achado também leva tempo */ C.sobe = alto ? 0 : 0.1 * suave((a - 1) / 1.2); }
    m.volta(i, C.antes, 0);
  }
  private arma = new Float32Array(6); private c0 = new Float32Array(NP);
  private copia(t: Float32Array) { this.c0.set(t); return this.c0; }
  /** Onde a arma ficou, visto de quem está com o quadril em `g` e o rumo `f`. */
  private noChao(g: Vivo, f: number) {
    const p = g.p, a = J.butt * 3, b = J.muz * 3, l = hyp(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]) || 1, x = (p[b] - p[a]) / l, y = (p[b + 1] - p[a + 1]) / l, z = (p[b + 2] - p[a + 2]) / l, c = cos(f), s = sin(f), k = g.k, X = p[a] + x * GUN_A * k - p[0], Z = p[a + 2] + z * GUN_A * k - p[2];
    return new Float32Array([(X * c - Z * s) / k, (p[a + 1] + y * GUN_A * k - this.m.chao(p[0], p[2])) / k, (X * s + Z * c) / k, Math.asin(max(-1, min(1, y))), atan2(x * c - z * s, x * s + z * c)]);
  }

  alvo(s: Soldier, t: Float32Array) { const C = this.L.get(s.id); if (!C || !C.pe) return; levanta(t, this.anda(C), C.costas, this.copia(t), C.arma); }
  /** Quanto já andou do levantar: as poses começam antes de a mistura acabar. */
  private anda(C: Caso) { const a = C.mix * 0.6; return max(0, min(1, (C.t + this.m.quadro.dt - a) / (C.dur - 0.12 - a))); }

  volta(s: Soldier, dt: number) {
    const i = s.id, C = this.L.get(i), { m } = this; if (!C || C.fase !== "volta") return; const { g } = C, p = g.p; if (dt <= 0) { m.veste(s, g); return; }
    C.t += dt; const G = this.alvoG, u = min(1, C.t / C.dur), w = suave(C.t / C.mix), resta = 1 - suave((u - 0.62) / 0.27); G.k = g.k; m.juntas(s, G); m.pose(i, this.q); this.cabeca(G, this.q, m.onde(i)!.f); const a = this.arma, mao = J.haL * 3; for (let e = 0; e < 6; e++) a[e] = G.p[J.butt * 3 + e] - G.p[mao + (e % 3)];
    mistura(C.de!, guarda(G.p, this.B), w, p, C.sobe * g.k); if (resta > 0) { G.p.set(p); g.separa(2); if (resta < 1) for (let e = 0; e < p.length; e++) p[e] = G.p[e] + (p[e] - G.p[e]) * resta; } freia(p, C.antes, dt, 5); g.arruma(3); for (let e = 0; e < 2; e++) { amansa(p, C.antes, dt, 220); assenta(g, m.apoio, resta); } freia(p, C.antes, dt, 6); amansa(p, C.antes, dt, 300); if (C.arma) { const k = suave((u - 0.5) / 0.22); for (let e = 0; e < 6; e++) { const b = J.butt * 3 + e; p[b] += (p[mao + (e % 3)] + a[e] - p[b]) * k; } } // empunhada, a arma vai com a mão, que as correções acima moveram
    firma(p, C.antes, dt, 380);
    const h = g.h / dt; for (let e = 0; e < p.length; e++) { g.o[e] = p[e] - max(-0.05, min(0.05, (p[e] - C.antes[e]) * h)); C.antes[e] = p[e]; } // se morrer agora, segue com esta velocidade
    m.volta(i, C.antes, C.pe ? u : min(0.49, u)); m.veste(s, g); if (u >= 1) { this.L.delete(i); m.tira(i); }
  }
  /** A cabeça como a pose a desenha, que nem sempre segue o tronco. */
  private cabeca(g: Vivo, q: Float32Array, f: number) {
    const p = g.p, l = q[2], hl = max(-1.2, min(0.45, l * 0.35)) + 0.35 * suave((l - 0.8) / 0.4) + abs(q[20]) * 0.45, u = suave((-l - 0.7) / 0.5), n = HEAD * g.k, x = (p[42] - p[3]) / n, y = (p[43] - p[4]) / n, z = (p[44] - p[5]) / n, X = sin(hl) * sin(f), Y = cos(hl), Z = sin(hl) * cos(f); let a = X + (x - X) * u, b = Y + (y - Y) * u, c = Z + (z - Z) * u; const d = hyp(a, b, c) || 1; a /= d; b /= d; c /= d;
    for (const [j, r] of [[J.head, HEAD], [J.hat, 0.24]] as const) { p[j * 3] = p[3] + a * r * g.k; p[j * 3 + 1] = p[4] + b * r * g.k; p[j * 3 + 2] = p[5] + c * r * g.k; }
  }

  deita(_s: Soldier, _dt: number) {}
  cede(i: number): Vivo | undefined { const C = this.L.get(i); if (!C) return undefined; this.L.delete(i); this.m.tira(i); const { g } = C; g.renasce(); g.deixa(); g.queda = null; g.empunha = -1; g.pesa(-1); return g; }
  recebe(s: Soldier, r: Rag, ferido: boolean) {
    const { m } = this, i = s.id; if (this.L.has(i) || !(s.st === "ok" || s.st === "rout" || s.st === "down")) return false; let g: Vivo; if (r instanceof Vivo) g = r; else { g = new Vivo(r.k, r.hatOff); g.p.set(r.p); g.o.set(r.p); } let h = 0; const n = Math.floor(m.S.t * 20), sorte = () => tira(i, n, 40 + h++);
    const C: Caso = { p: { s, jeito: "larga", dx: 0, dz: 1, f: 0, d: 0, ferido }, fase: "volta", t: 0, g, de: null, antes: g.p.slice(), costas: false, dur: 1, sorte, n: sorte(), mix: 0, pe: false, espera: 0, sobe: 0, destro: m.livre(s) === 1, arma: null, corta: false, corre: 0, lado: "costas" }; this.L.set(i, C); m.poe(i, C); this.volte(s, C); if (s.st === "down") this.era[i] = 1; return true;
  }
  morre(i: number): Rag | undefined { const C = this.L.get(i); if (!C) return undefined; this.L.delete(i); const r = C.g.morre(); this.m.tira(i); return r; }
  esquece(i: number) { if (this.era.length) this.era[i] = 2; if (this.L.delete(i)) this.m.tira(i); }
}
