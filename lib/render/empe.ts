// Pessoa A. Reações de quem continua em pé: coice, golpe, estouro perto, passo em falso, esbarrão. Escolhe a reação e a escreve por cima de uma cópia da pose.
// O tronco balança em molas e leva junto as mãos e a arma; os pés do cambaleio ficam presos ao mundo; a mão que vai à ferida faz o seu caminho, sem o filtro da pose.
import { sorte } from "../sim/gente.ts"; import { Molas, PICO } from "./molas.ts"; import { NC, NP } from "./reacoes-tipos.ts";
import type { DePe, Derruba, Estouro, Golpe, Grau, Leitura, Meios, Quadro, Soldier, Soma } from "./reacoes-tipos.ts";

type V3 = [number, number, number];
const RAD = Math.PI / 180, CORONHA = 0.41, ALCANCE = 0.558, hyp = Math.hypot, clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** Parte e chega parado, sem tranco. */ const mj = (u: number) => { u = clamp(u, 0, 1); return u * u * u * (10 - 15 * u + 6 * u * u); };
/** Número só dele, de 0 a 1. */ const seu = (s: Soldier, k: number) => (s.seed * k) % 1;
/** Afasta do meio, para dois quaisquer raramente saírem iguais. */ const lados = (u: number) => u - 0.13 * Math.sin(6.2832 * u);
const TETO = { coice: 60, golpe: 24, camba: 16, falso: 8, esbarra: 16, salva: 12 }, NADA2 = new Set(["sleep", "sit", "rest", "eat", "carry", "ram", "hold", "cord", "insert", "lid", "staff", "vent", "prick", "cradle", "haul"]), POUCO = new Set(["dig", "bag", "build", "cook", "take", "finish", "treat", "drag"]);
type Qual = keyof typeof TETO;

/** Passo de quem se firma: pé `e`, no ar de `a` a `b` segundos, para `x`, `z` metros do lugar em que estava; `casa`: volta ao pé da pose. */
interface Passo { e: 0 | 1; a: number; b: number; x: number; z: number; casa: boolean }
/** Pés presos ao mundo. `p`: onde estavam no começo (x, z de cada um); `f`: rumo do corpo então; `solta`: hora em que ele largou o passo pelo meio. */
interface Pes { t: number; L: Passo[]; p: Float64Array | null; f: number; fim: number; solta: number }
/** A mão `k` vai à ferida: sai em `t`, leva `vai`, fica `fica` e volta em `volta` segundos. */
interface Mao { k: 0 | 1; zona: number; t: number; vai: number; fica: number; volta: number }
/** O braço livre abre para equilibrar, para `x`, `y`, `z`. */
interface Abre { t: number; x: number; y: number; z: number }
interface Est { n: number; w: number; ate: Record<Qual, number>; pes: Pes | null; mao: Mao | null; abre: Abre | null; /** Começo do passo em falso, e o pé que alcança. */ falso: number; pe: 0 | 1; /** De quando a quando larga a mira. */ sai: number; entra: number; /** Pés e giro da mira: ficam enquanto a arma está baixa. */ pe4: number[] | null; deitado: boolean }
/** Passagem com tempo certo: da mira para o carregar ou, `baixa`, da mira para a arma à frente do corpo. */
interface Passa { t: number; dur: number; q: Float32Array; t19: number; baixa: boolean }
interface Espera { t: number; i: number; faz: () => void }

/** Manca: encurta o apoio na perna `perna` (0 ou 1), cede o quadril e joga o tronco para a outra. `quanto` de 0 a 1; `fase` como em `Meios.fase`. Só mexe em `t`, para servir também ao ferido que volta andando. */
export function manca(t: Float32Array, fase: number, perna: 0 | 1, quanto: number) {
  const cs = Math.cos(fase), c = Math.max(0, perna ? cs : -cs), dor = 4 + perna * 2, boa = 6 - perna * 2, q = quanto, cai = q * 0.055 * c * c;
  if (t[boa] > 0) t[boa] *= 1 - 0.45 * q; if (t[dor] < 0) t[dor] *= 1 - 0.35 * q; t[dor + 1] *= 1 - 0.55 * q; // a perna boa pousa logo, e a outra mal sai do chão
  t[0] -= cai; t[2] += q * (0.05 + 0.07 * c); t[3] += (perna ? 1 : -1) * q * 0.09 * c; for (const k of [9, 12, 15]) if (t[k] > 0.3) t[k] -= cai * 1.2;
}

export class EmPe implements DePe {
  protected m: Meios; protected chao: Derruba; private molas = new Molas(); private E: (Est | undefined)[] = []; private lista: number[] = []; private T = 0; private n: Record<Qual, number> = { coice: 0, golpe: 0, camba: 0, falso: 0, esbarra: 0, salva: 0 };
  private tiro = new Float64Array(0); private dor = new Uint8Array(0); private alto = new Float32Array(0); /** O que `marca` acende, visto no laço de `comeca`. */ private quer = new Uint8Array(0); private atirou = new Uint8Array(0); private passa: (Passa | undefined)[] = []; private medoT = new Float64Array(0); private medoV = new Float32Array(0);
  private cel = new Int32Array(0); private ruim = new Uint8Array(0); private falsoT = new Float64Array(0); private esbarraT = new Float64Array(0); private novos: number[] = []; private quedas: number[] = []; private fila: Espera[] = [];
  private Q = new Float32Array(NP); private P = new Float32Array(6); private sai: Soma = { q: this.Q, gi: 0, rl: 0, cab: 0, lado: 0, pes: null }; private A = new Float64Array(9); private B = new Float64Array(9); private o3: V3 = [0, 0, 0]; private guarda = new Float32Array(NP);
  constructor(m: Meios, chao: Derruba) { this.m = m; this.chao = chao; }

  // ---------- gatilhos ----------
  private nasce() {
    const M = this.m.S.men, n = M.length; if (this.tiro.length === n) return; this.molas.tamanho(n); this.tiro = Float64Array.from(M, (s) => s.fireT); this.dor = Uint8Array.from(M, (s) => s.hurt); this.quer = new Uint8Array(n); this.alto = this.alto.length === n ? this.alto : new Float32Array(n); this.atirou = new Uint8Array(n); this.medoT = new Float64Array(n); this.medoV = new Float32Array(n);
    this.cel = new Int32Array(n); this.ruim = new Uint8Array(n); this.falsoT = new Float64Array(n).fill(-99); this.esbarraT = new Float64Array(n).fill(-99); for (const s of M) this.molas.ritmo[s.id] = 0.88 + 0.24 * seu(s, 419);
  }
  private est(i: number): Est { let e = this.E[i]; if (!e) { e = this.E[i] = { n: -1, w: -1, ate: { coice: 0, golpe: 0, camba: 0, falso: 0, esbarra: 0, salva: 0 }, pes: null, mao: null, abre: null, falso: -9, pe: 0, sai: 0, entra: 0, pe4: null, deitado: false }; this.lista.push(i); } return e; }
  /** Cabe mais um? Se cabe, conta e marca até quando. */
  private cabe(i: number, q: Qual, dur: number) { const e = this.E[i], ja = !!e && e.ate[q] > this.T; if (!ja && this.n[q] >= TETO[q]) return false; if (!ja) this.n[q]++; this.est(i).ate[q] = this.T + dur; return true; }
  private vivo(s: Soldier) { return (s.st === "ok" || s.st === "rout") && !s.up && !this.m.noCavalo(s.id) && !this.chao.ocupa(s.id) && !this.m.levado(s.id); }
  /** Direção do mundo vista por ele: para a esquerda (x) e para a frente (z). */
  private vista(i: number, dx: number, dz: number, f: number): [number, number] { const r = this.m.onde(i)?.f ?? f, c = Math.cos(r), n = Math.sin(r); return [dx * c - dz * n, dx * n + dz * c]; }

  comeca(q: Quadro, l: Leitura) {
    this.nasce(); if (q.parado || q.dt <= 0) return; const M = this.m.S.men; this.T += q.dt; const T = this.T;
    for (const k in this.n) this.n[k as Qual] = 0; for (const i of this.lista) { const a = this.E[i]!.ate; for (const k in a) if (a[k as Qual] > T) this.n[k as Qual]++; }
    const feridos = new Set<number>(); for (const g of l.golpes) { feridos.add(g.id); this.golpe(M[g.id], g); } for (const g of l.golpes) this.dor[g.id] = M[g.id].hurt;
    for (const e of l.estouros) if (!e.ar) this.sopro(e, feridos); for (const e of l.salvas) this.salva(e);
    while (this.novos.length && this.novos[0] < T - 1) this.novos.shift(); while (this.quedas.length && this.quedas[0] < T - 60) this.quedas.shift();
    const { quer, atirou, passa, medoV } = this; for (const s of M) { const i = s.id; if (s.fireT !== this.tiro[i]) { this.tiro[i] = s.fireT; if (s.fireT > 0) this.coice(s); } if (s.v > 1.5 && (s.st === "ok" || s.st === "rout") && !s.up) this.corre(s, q.n); else this.ruim[i] = 1; quer[i] = (atirou[i] || passa[i] || s.hurt & 24 ? 1 : 0) | (medoV[i] ? 4 : 0); }
    if (this.fila.length) { const F = this.fila; let n = 0; for (const e of F) if (e.t <= T) { if (this.vivo(M[e.i])) e.faz(); } else F[n++] = e; F.length = n; }
    this.molas.passo(q.dt); { const L = this.lista; let n = 0; for (const i of L) { const e = this.E[i]; if (!e) continue; if (this.acabou(M[i], e)) this.E[i] = undefined; else L[n++] = i; } L.length = n; }
  }
  /** Encerra o que venceu; verdadeiro quando não sobra nada. */
  private acabou(s: Soldier, e: Est) {
    const T = this.T, p = e.pes, h = e.mao; if (p) { if (!p.solta && (s.v > 0.25 || s.act === "melee" || s.pose !== 0)) { p.solta = T; if (T < e.ate.camba) this.molas.larga(s.id); e.ate.camba = Math.min(e.ate.camba, T + 0.25); e.entra = Math.min(e.entra, T); } if (T - p.t > p.fim || (p.solta && T - p.solta > 0.25)) e.pes = null; }
    if (h && T - h.t > h.vai + h.fica + h.volta) e.mao = null; if (e.abre && T - e.abre.t > 1.1) e.abre = null; if (this.molas.ativo(s.id) || e.pes || e.mao || e.abre || T < e.entra || T - e.falso < 0.7) return false; for (const k in e.ate) if (e.ate[k as Qual] > T) return false; return true;
  }

  // ---------- coice, mira segurada e passagem ao carregar ----------
  private coice(s: Soldier) {
    const i = s.id; if (!this.vivo(s)) return; if (s.pose < 2 && s.v <= 0.25) this.atirou[i] = 1; if (this.m.dist(i) > 50 || this.m.visto(i) < 0.2 || !this.cabe(i, "coice", 0.8)) return;
    const e = this.est(i), M = this.molas, g = (0.8 + 0.4 * lados(seu(s, 331))) * (s.side ? 1.36 : 1.25), sobe = (0.74 + 0.5 * lados(seu(s, 97))) * (s.side ? 1.63 : 1.45); e.deitado = s.pose === 2; // o mosquete paraguaio leva mais pólvora
    if (e.deitado) { M.impulso(i, 6, sobe * 0.6); M.impulso(i, 7, -0.25 * g); M.impulso(i, 8, -0.5 * g); return; }
    const j = s.pose ? 0.75 : 1, v = [0, -0.1 * g, -0.13 * g * j, -0.8 * g * j, 0, -0.72 * g, sobe, -0.42 * g, -0.7 * g, 0]; for (let c = 0; c < NC; c++) if (v[c]) M.impulso(i, c, v[c]);
  }
  /** Golpe ou cambaleio tiram a arma do ombro. */
  private solto(i: number) { const e = this.E[i]; return !!e && this.T >= e.sai && this.T < e.entra; }
  /** Fuzil no ombro. Antes do primeiro quadro só vale a mira da simulação: a pose de nascença é a de sempre. */
  mira(s: Soldier) { if (s.act !== "aim" && !(this.T > 0 && s.act === "idle" && s.st === "ok" && s.pose < 2 && s.v <= 0.25 && !s.foe && !s.up && this.m.S.t - s.fireT < 0.34 + 0.3 * seu(s, 613))) return false; return !this.solto(s.id); }
  alca(s: Soldier, dy: number) { const i = s.id; if (i >= this.alto.length) { const a = new Float32Array(this.m.S.men.length); a.set(this.alto); this.alto = a; } if (s.act !== "aim") return this.T > 0 ? this.alto[i] : dy; this.alto[i] = dy; return dy; }
  private serve(s: Soldier) { return (s.act === "load" || s.act === "idle") && s.st === "ok" && s.pose < 2 && s.v <= 0.25 && !s.foe && !this.solto(s.id) && this.vivo(s); }
  alvo(s: Soldier, t: Float32Array, v: number) {
    const i = s.id, e = this.E[i]; if (this.atirou[i] && this.m.quadro.dt > 0 && !this.mira(s)) { this.atirou[i] = 0; if (this.serve(s) && this.m.visto(i) > 0.2) { const q = this.m.pose(i, new Float32Array(NP)); this.passa[i] = { t: 0, dur: 0.72 + 0.12 * seu(s, 277), q, t19: q[19], baixa: false }; } }
    if (e && s.act === "aim" && s.pose < 2 && v <= 0.25 && this.solto(i)) { if (!e.pe4 && this.m.quadro.dt > 0) { const q = this.m.pose(i, new Float32Array(NP)); e.pe4 = [q[4], q[5], q[6], q[7], q[19]]; this.passa[i] = { t: 0, dur: 0.6, q, t19: q[19], baixa: true }; } if (e.pe4) { for (let k = 0; k < 4; k++) t[4 + k] = e.pe4[k]; t[19] = e.pe4[4]; } } else if (e) e.pe4 = null;
    const p = this.passa[i]; if (p) { if (p.baixa ? !this.solto(i) || v > 0.25 : !this.serve(s)) this.passa[i] = undefined; else if (this.m.quadro.dt > 0) { // o corpo gira no mesmo tempo do gesto: pede ao filtro o que falta para ele chegar lá
      const dt = this.m.quadro.dt, a = this.m.pose(i, this.guarda)[19], fim = p.baixa || s.act === "load" || s.ammo <= 0 ? t[19] : (s.pose ? 0 : -0.35), w = p.t19 + (fim - p.t19) * mj((p.t + dt) / p.dur); t[19] = a + (w - a) / (1 - Math.exp(-dt * 8)); } }
    if ((s.hurt & 24) !== 0 && v > 0.25 && this.vivo(s) && s.pose === 0 && t[0] > 0.6) manca(t, this.m.fase(i), s.hurt & 8 ? 0 : 1, 0.75 + 0.25 * seu(s, 53));
    if (!e) return; const h = e.mao; if (h && this.T >= h.t && this.T < h.t + h.vai + h.fica) {
      if (s.act === "load" && s.pose < 2 && v <= 0.25 && h.k === this.m.livre(s)) t.set(this.m.alvo(s, { act: "idle" })); // só carrega depois
      this.punho(s, t, h.k); }
    if (e.abre && this.T >= e.abre.t && this.T < e.abre.t + 0.8) this.punho(s, t, this.m.livre(s)); if (v > 0.25 && this.T < e.ate.golpe && this.T < e.sai + 0.6) { t[4] *= 0.62; t[6] *= 0.62; } // dois passos mais curtos
  }
  /** Com a mão `k` ocupada, a outra não larga a arma, nem para proteger o rosto. */
  private punho(s: Soldier, t: Float32Array, k: 0 | 1) { if (s.gunner || s.gun || s.medic || s.porter || s.c.band || t[15] < 0.3 || k !== this.m.livre(s) || s.act === "load") return; const a = t[15] - CORONHA * Math.sin(t[17]) < 0.1 ? 0.425 : 0, cp = Math.cos(t[17]) * a, n = k ? 8 : 11; t[n] = t[14] + Math.sin(t[18]) * cp; t[n + 1] = t[15] + Math.sin(t[17]) * a - 0.02; t[n + 2] = t[16] + Math.cos(t[18]) * cp; }
  /** Do ombro à coronha no chão: a mão da frente faz o seu caminho e a arma sai dela, escorregando por entre os dedos; só a outra solta. */
  depois(s: Soldier, q: Float32Array, o: number, t: Float32Array) {
    const i = s.id, p = this.passa[i]; if (!p) return; p.t += this.m.quadro.dt; const k = mj(p.t / p.dur), g = p.q, a = p.baixa || s.act === "load" || s.ammo <= 0 ? t : this.m.alvo(s, { act: "load" }), lp = (c: number) => g[c] + (a[c] - g[c]) * k; if (p.t >= p.dur) this.passa[i] = undefined;
    const h = this.m.livre(s) !== (p.baixa ? 1 : 0) ? 11 : 8, z = 19 - h, el = lp(17), w = lp(18), cp = Math.cos(el), ax: V3 = [Math.sin(w) * cp, Math.sin(el), Math.cos(w) * cp], corre = (v: Float32Array) => (v[h] - v[14]) * Math.sin(v[18]) * Math.cos(v[17]) + (v[h + 1] - v[15]) * Math.sin(v[17]) + (v[h + 2] - v[16]) * Math.cos(v[18]) * Math.cos(v[17]), c0 = corre(g), m = c0 + (corre(a) - c0) * k, arco = Math.sin(Math.PI * k);
    const H: V3 = [lp(h), lp(h + 1) - (p.baixa ? 0 : 0.055) * arco, lp(h + 2) + 0.05 * arco]; for (let c = 0; c < 3; c++) { q[o + h + c] = H[c]; q[o + 14 + c] = H[c] + (c === 1 ? 0.02 : 0) - ax[c] * m; q[o + z + c] = lp(z + c) + (c === 2 ? 0.05 * arco : 0); } q[o + 17] = el; q[o + 18] = w;
  }

  // ---------- golpe ----------
  private golpe(s: Soldier, g: Golpe) {
    const i = s.id, m = this.m; this.passa[i] = undefined; this.atirou[i] = 0;
    if (g.caiu) { const v = m.onde(i)?.v ?? 0; this.chao.pede({ s, jeito: g.k === "estilhaco" || g.k === "projetil" ? "joga" : v > 2.5 ? "tropeca" : "desaba", dx: g.dx, dz: g.dz, f: g.f, d: g.d, ferido: true }); return; }
    if (!this.vivo(s) || s.pose === 2 || m.dist(i) > 120 || m.visto(i) < 0.2) return; const luta = s.act === "melee" || !!s.foe, dur = 2.2; if (!this.cabe(i, "golpe", dur)) return;
    const e = this.est(i), M = this.molas, T = this.T, [ux, uz] = this.vista(i, g.dx, g.dz, s.face), r = (k: number) => sorte(i, Math.round(m.S.t * 20), k), amp = (0.8 + 0.45 * r(1)) * (luta ? 0.7 : 1), novo = s.hurt & ~this.dor[i] || s.hurt, zona = novo & 1 ? 1 : novo & 6 ? novo & 6 : novo & 24 ? novo & 24 : novo & 96, lado = zona === 2 || zona === 8 ? -1 : zona === 4 || zona === 16 ? 1 : r(2) < 0.5 ? -1 : 1, k = 1 + 0.6 * g.f;
    // a pancada: pequena, para longe do golpe, e o lado ferido gira com ela
    M.impulso(i, 3, (5 * RAD * amp * k * uz) / PICO[3]); M.impulso(i, 4, (5 * RAD * amp * k * ux) / PICO[4]); M.impulso(i, 5, (-lado * 9 * RAD * amp * (Math.abs(uz) > 0.3 ? Math.sign(uz) : 1)) / PICO[5]);
    // depois é ele que se contrai: dobra-se, baixa a cabeça e deixa cair o ombro ferido
    const de = 0.13 + 0.07 * r(3), ate = 0.55 + 0.2 * r(4), perna = zona & 24 ? 1 : 0, joelho = s.pose === 1; M.pede(i, 3, 15.5 * RAD * amp, ate, de); M.pede(i, 1, (joelho ? -0.03 : -0.065 - 0.015 * perna) * amp, ate + 0.15 * perna, de); M.pede(i, 8, 0.28 * amp, ate + 0.15, de); M.pede(i, 4, (perna ? -lado * 5 : lado * 4) * RAD * amp, ate + 0.2, de + 0.02); if (perna && !joelho) M.pede(i, 0, -lado * 0.045, ate + 0.3, de);
    if (luta) { e.sai = e.entra = 0; return; } const fica = (s.v > 2.5 ? 0.5 : 0.8) + 0.5 * r(5), cauda = 0.35 + fica; M.pede(i, 3, 6 * RAD * amp, cauda, de + ate); M.pede(i, 1, -0.025 * amp, cauda, de + ate); M.pede(i, 8, 0.12, cauda, de + ate);
    if (POUCO.has(s.act)) return; const l = m.livre(s), mao = (s.act === "load" ? 1 - l : l) as 0 | 1; e.mao = { k: mao, zona, t: T + de + 0.02, vai: 0, fica, volta: 0.6 }; e.sai = T + de; e.entra = T + de + 0.5 + fica;
  }
  /** Lugar para a mão `k`: o lado da ferida que ela alcança por fora, sem o antebraço entrar no corpo. */
  private ferida(k: 0 | 1, zona: number, o: V3) {
    const d = k ? 1 : -1, Q = this.Q, M = this.B, g = this.sai.gi, baixo = (zona & 24) !== 0, sua = zona === (k ? 16 : 8); let x = 0.115 * d, y = 0.15, z = 0.195; if (zona === (k ? 2 : 4)) { x = 0.07 * d; y = 0.3; z = 0.215; } else if (zona & 6) y = 0.21; /* no outro braço, aperta o peito; no próprio, só o encosta no corpo */ else if (zona & 32) { x = 0.08 * d; y = 0.35; z = 0.2; } else if (zona & 64) { x = 0.07 * d; y = 0.11; } // no peito ou na barriga, sem passar do meio do corpo
    if (baixo) { o[0] = g + (sua ? 0.17 : 0.13) * d; o[1] = Q[0] - (sua ? 0.06 : 0.01); o[2] = Q[1] + 0.2; } else { o[0] = g + M[0] * x + M[3] * y + M[6] * z; o[1] = Q[0] + M[1] * x + M[4] * y + M[7] * z; o[2] = Q[1] + M[2] * x + M[5] * y + M[8] * z; }
  }
  private naFerida(h: Mao) { const t = this.T - h.t; return t <= 0 || !h.vai ? 0 : t < h.vai + h.fica ? mj(t / h.vai) : 1 - mj((t - h.vai - h.fica) / h.volta); }
  pousa(i: number) { const h = this.E[i]?.mao; return h && h.k === 1 ? this.naFerida(h) * Math.max(0, this.E[i]!.w) : 0; }

  // ---------- estouro ----------
  private depoisDe(i: number, d: number, faz: () => void) { this.fila.push({ t: this.T + d, i, faz }); }
  private sopro(e: Estouro, feridos: Set<number>) {
    const S = this.m.S, ter = S.ter, hora = Math.round(S.t * 20), y = Math.max(ter.at(e.x, e.z), 0) + 0.45;
    S.near(e.x, e.z, 7, (s, d0) => {
      const i = s.id; if (feridos.has(i) || s.pose === 2 || !this.vivo(s) || this.m.abrigado(i) || this.m.dist(i) > 120 || this.m.visto(i) < 0.2) return;
      const d = s.pose ? d0 * 1.23 : d0, r = (k: number) => sorte(i, hora, k), dx = d0 > 0.05 ? (s.x - e.x) / d0 : Math.sin(s.seed * 6.28), dz = d0 > 0.05 ? (s.z - e.z) / d0 : Math.cos(s.seed * 6.28); let classe = d < 1.8 ? 0 : d < 3.2 ? 1 : 2; if (ter.dig[ter.idx(s.x, s.z)] < -0.4 || ter.vis(e.x, e.z, y, s.x, s.z, ter.at(s.x, s.z), 1.7, true) < 0.35) classe++; // atrás de terra, uma classe a menos
      if (classe > 2) return; const sorteio = r(11), espera = d0 / 340 + 0.12 * r(12), f = clamp(1.1 - d / 5, 0, 1), cai = classe === 0 ? "joga" : classe === 1 && d < 3.2 && sorteio < 0.7 ? (sorteio < 0.45 ? "desaba" : "tropeca") : null;
      if (cai) this.depoisDe(i, espera, () => { if (!this.chao.pede({ s, jeito: cai, dx, dz, f, d: d0, ferido: false })) this.camba(s, dx, dz, d0); }); // perde o pé, ou se joga no chão
      else if (d < 3.2 || sorteio < 0.9 - (0.6 * (d - 3.2)) / 3.8) this.depoisDe(i, espera, () => this.camba(s, dx, dz, d0));
    });
  }
  /** Cambaleia: o empurrão, o pé que alcança o peso, o outro que junta, um respiro de joelhos cedidos, e a volta com um pé de cada vez. */
  private camba(s: Soldier, dx: number, dz: number, d: number) {
    const i = s.id, m = this.m, M = this.molas, q = m.pose(i, this.guarda); if (m.dist(i) > 90 || this.grau(s, q, 0) === 2 || (this.E[i]?.ate.camba ?? 0) > this.T || !this.cabe(i, "camba", 2.5)) return;
    const e = this.est(i), T = this.T, [ux, uz] = this.vista(i, dx, dz, s.face), F = clamp(1 - (d - 3.2) / 3.8, 0, 1.15), hora = Math.round(m.S.t * 20), r = (k: number) => sorte(i, hora, k), amp = 0.8 + 0.4 * r(21), tr = (5 + 7 * F) * RAD * amp;
    M.impulso(i, 3, (tr * uz) / PICO[3]); M.impulso(i, 4, (0.7 * tr * ux) / PICO[4]); M.impulso(i, 5, (0.08 * (r(22) < 0.5 ? -1 : 1) * amp) / PICO[5]); M.impulso(i, 8, (0.1 * uz) / PICO[8]);
    if (s.pose || s.v > 0.25 || this.grau(s, q, 0) || s.act === "melee") { M.pede(i, 1, -0.03, 0.4, 0.1); return; } // de joelho, andando ou ocupado, só o tronco
    const l = (0.25 + 0.1 * F) * 1.15 * (0.94 + 0.12 * r(23)), a = 0.14 * r(24), b = a + 0.3 * r(25), pe = (ux > 0.3 ? 1 : ux < -0.3 ? 0 : r(26) < 0.5 ? 0 : 1) as 0 | 1, y = (1 - pe) as 0 | 1, k = m.medida(i) || 1.12, X = dx * l * k, Z = dz * l * k, L: Passo[] = [{ e: pe, a: 0.14 + a, b: 0.36 + a, x: X, z: Z, casa: false }, { e: y, a: 0.45 + a, b: 0.69 + a, x: X * 0.92, z: Z * 0.92, casa: false }, { e: y, a: 1.33 + b, b: 1.65 + b, x: 0, z: 0, casa: true }, { e: pe, a: 1.75 + b, b: 2.07 + b, x: 0, z: 0, casa: true }];
    e.pes = { t: T, L, p: null, f: 0, fim: 2.1 + b, solta: 0 }; e.sai = T + 0.05; e.entra = T + (s.act === "aim" ? 2 : 1.5) + b; e.ate.camba = T + 2.1 + b; this.passa[i] = undefined;
    for (const [w, de, ate] of [[0.55, 0.05 + a, 0.4 + a], [0.84, 0.42 + a, 1.24 + b], [0.42, 1.24 + b, 1.6 + b]]) { M.pede(i, 0, l * ux * w, ate - de, de); M.pede(i, 2, l * uz * w, ate - de, de); }
    M.pede(i, 0, (y ? 1 : -1) * 0.07, 0.42, 1.55 + b); // passa o peso para o pé que fica
    M.pede(i, 1, -0.06 * amp, 0.45, 0.1 + a); M.pede(i, 1, -0.03 * amp, 0.65 + b - a, 0.55 + a); if (Math.abs(uz) > 0.05) M.pede(i, 3, 0.35 * tr * uz, 0.5); if (Math.abs(ux) > 0.05) M.pede(i, 4, 0.35 * tr * ux, 0.5);
    if (d < 4.5) { const h = m.livre(s), sd = h ? 1 : -1, x = -ux * sd; e.abre = { t: T + 0.06 + 0.1 * r(27), x: sd * (x > 0 ? 0.1 + 0.2 * x : 0.16), y: 0.1, z: 0.06 - 0.12 * uz }; }
  }
  private salva(e: Estouro) { this.m.S.near(e.x, e.z, 9, (s) => { const i = s.id; if ((!s.gun && !s.gunner) || !this.vivo(s) || this.m.dist(i) > 90) return; this.depoisDe(i, 0.05 + 0.2 * sorte(i, Math.round(this.m.S.t * 20), 31), () => { if (!this.cabe(i, "salva", 0.5)) return; this.molas.impulso(i, 3, (7 * RAD * (0.8 + 0.4 * s.seed)) / PICO[3]); this.molas.impulso(i, 8, 0.25 / PICO[8]); }); }); }

  // ---------- correndo: passo em falso e esbarrão ----------
  private corre(s: Soldier, n: number) {
    const i = s.id, m = this.m, S = m.S, T = this.T, ter = S.ter, perto = m.dist(i);
    if (s.v > 2.5 && perto < 60) {
      const c = (s.x | 0) * 4096 + (s.z | 0); if (c !== this.cel[i]) {
        this.cel[i] = c; const k = ter.idx(s.x, s.z), sn = Math.sin(s.face) * 0.45, cs = Math.cos(s.face) * 0.45, g = ter.at(s.x, s.z), mau = (ter as unknown as { cut: Float32Array }).cut[k] < -0.25 || ter.dig[k] < -0.4 || ter.bags[k] > 0.3 || (ter.cov[k] > 0.3 && ter.cov[k] < 1.4) || Math.abs(ter.at(s.x + sn, s.z + cs) - ter.at(s.x - sn, s.z - cs)) > 0.41 || m.apoio(s.x, s.z) - m.chao(s.x, s.z) > 0.05, era = this.ruim[i]; this.ruim[i] = mau ? 1 : 0;
        if (mau && !era && g > -0.12 && T - this.falsoT[i] > 12 && this.novos.length < 4 && sorte(s.name, c, 41) < 0.25 && this.vivo(s) && m.visto(i) > 0.4 && this.grau(s, m.pose(i, this.guarda), 0) === 0) this.falseia(s, c, perto);
      }
    }
    if ((n + i) % 4 || perto > 35 || T - this.esbarraT[i] < 3 || !this.vivo(s)) return;
    S.near(s.x, s.z, 0.55, (o, d) => {
      if (o === s || T - this.esbarraT[i] < 3 || o.up || (o.st !== "ok" && o.st !== "rout") || d < 0.02) return; const rv = hyp(s.x - s.px - o.x + o.px, s.z - s.pz - o.z + o.pz) * 20; if (rv < 2.5 || rv > 14) return; // mais que isso é salto da simulação
      const x = (s.x - o.x) / d, z = (s.z - o.z) / d; this.esbarra(s, x, z); if (T - this.esbarraT[o.id] >= 3 && this.vivo(o)) this.esbarra(o, -x, -z);
    });
  }
  private esbarra(s: Soldier, dx: number, dz: number) {
    const i = s.id; this.esbarraT[i] = this.T; if (s.pose === 2 || !this.cabe(i, "esbarra", 0.4)) return; const [ux, uz] = this.vista(i, dx, dz, s.face), a = (3.2 + 1.8 * sorte(i, Math.round(this.T * 10), 51)) * RAD, M = this.molas;
    M.impulso(i, 4, (a * ux) / PICO[4]); M.impulso(i, 3, (a * uz) / PICO[3]); M.impulso(i, 5, (Math.sign(ux) * Math.sign(uz) * a) / PICO[5]); // o ombro que levou o encontrão cede
  }
  private falseia(s: Soldier, c: number, perto: number) {
    const i = s.id, T = this.T; if (sorte(c, s.name, 42) < 0.9 && perto < 45 && this.quedas.length < 8 && !(this.quedas.at(-1)! > T - 1) && s.v <= 4) { let livre = true; this.m.S.near(s.x, s.z, 12, (o) => { if (o.side !== s.side && o.st === "ok") livre = false; }); if (livre && this.chao.pede({ s, jeito: "tropeca", dx: Math.sin(s.face), dz: Math.cos(s.face), f: 0, d: 99, ferido: false })) { this.falsoT[i] = T; this.novos.push(T); this.quedas.push(T); return; } }
    if (!this.cabe(i, "falso", 0.65)) return; this.falsoT[i] = T; this.novos.push(T); const e = this.est(i), M = this.molas, a = (8 + 6 * sorte(s.name, c, 43)) * RAD; e.falso = T; e.pe = Math.cos(this.m.fase(i)) > 0 ? 0 : 1; // o pé que ia no ar é o que alcança
    M.pede(i, 3, a / 0.9, 0.24 + 0.1 * sorte(s.name, c, 44)); M.pede(i, 1, -0.055, 0.26, 0.04); M.pede(i, 8, -0.12, 0.3); M.impulso(i, 4, ((e.pe ? 1 : -1) * 2.5 * RAD) / PICO[4]);
  }

  // ---------- susto ----------
  /** Cada um leva o seu tempo: o som que chega, mais 0,1 a 0,36 s. Os números vizinhos ficam longe um do outro, para dois camaradas não se encolherem juntos. */
  susto(i: number, v: number, d: number) { this.nasce(); const hora = Math.round(this.m.S.t * 20), t = this.T + d / 340 + 0.1 + 0.26 * ((i * 0.6180339887 + sorte(hora, 61)) % 1); if (this.medoV[i] > 0 && this.medoT[i] > this.T - 1) { this.medoV[i] = Math.max(this.medoV[i], v); this.medoT[i] = Math.min(this.medoT[i], t); } else { this.medoV[i] = v; this.medoT[i] = t; } return true; }
  assusta(i: number) { const v = this.medoV[i]; if (!v || this.T < this.medoT[i]) return 0; this.medoV[i] = 0; const e = this.E[i]; return this.T - this.medoT[i] > 1 || (e && (this.T < e.ate.golpe || this.T < e.ate.camba)) ? 0 : v; } // quem cambaleia ou foi ferido já tem com que se ocupar

  // ---------- desenho ----------
  grau(s: Soldier, p: Float32Array, o: number): Grau {
    if ((s.st !== "ok" && s.st !== "rout") || s.up || s.lift > 0.05 || s.c.band || s.pose === 2 || p[o] < 0.4 || Math.abs(p[o + 2]) > 1.05 || NADA2.has(s.act) || this.m.noCavalo(s.id) || this.chao.ocupa(s.id) || this.m.levado(s.id)) return 2;
    if (s.gun || s.gunner || s.porter || POUCO.has(s.act)) return 1; const g = this.m.gesto(s.id); return g.acorda > 0 || (g.ativo & 1 && g.mao > 0) ? 1 : 0;
  }
  marca(A: Uint8Array) { const q = this.quer; for (let i = 0; i < q.length; i++) A[i] |= q[i]; for (const i of this.lista) A[i] |= 1; }
  ativo(i: number) { return !!this.E[i]; }
  private eixos(M: Float64Array, l: number, tw: number, rl: number) { const cl = Math.cos(l), sl = Math.sin(l), ct = Math.cos(tw), st = Math.sin(tw), cr = Math.cos(rl), sr = Math.sin(rl); M[0] = ct * cr; M[1] = st * sl * cr - cl * sr; M[2] = -st * cl * cr - sl * sr; M[3] = ct * sr; M[4] = cl * cr + st * sl * sr; M[5] = sl * cr - st * cl * sr; M[6] = st; M[7] = -ct * sl; M[8] = ct * cl; }
  /** O vetor preso ao tronco da pose, no tronco abalado. */
  private gira(x: number, y: number, z: number): V3 { const A = this.A, B = this.B, u = A[0] * x + A[1] * y + A[2] * z, v = A[3] * x + A[4] * y + A[5] * z, w = A[6] * x + A[7] * y + A[8] * z; return [B[0] * u + B[3] * v + B[6] * w, B[1] * u + B[4] * v + B[7] * w, B[2] * u + B[5] * v + B[8] * w]; }
  soma(s: Soldier, pose: Float32Array, o: number): Soma | null {
    const i = s.id, e = this.E[i]; if (!e) return null; const f = this.m.quadro, so = e.deitado && s.pose === 2 && s.st === "ok", g = so ? 0 : this.grau(s, pose, o);
    if (e.n !== f.n && f.dt > 0) { e.n = f.n; const v = g === 0 ? 1 : g === 1 ? 0.4 : 0; e.w = e.w < 0 ? v : e.w + clamp(v - e.w, -f.dt * 6, f.dt * 6); } const w = e.w; if (w <= 0) return null;
    const X = this.molas.x, a = i * NC, R = this.sai, Q = this.Q, T = this.T; for (let k = 0; k < NP; k++) Q[k] = pose[o + k]; R.pes = null; R.lado = X[a + 9] * w; R.cab = X[a + 8] * w; R.gi = R.rl = 0;
    if (!so) this.tronco(pose, o, e, X, a, w); if ((X[a + 6] || X[a + 7]) && Q[15] > 0.1) this.recua(X[a + 6] * w, X[a + 7] * w);
    const l = this.m.livre(s); if (e.abre && g < 2) { const t = T - e.abre.t, u = Math.min(mj(t / 0.3), 1 - mj((t - 0.55) / 0.5)) * w, n = l ? 11 : 8; if (u > 0) { Q[n] += e.abre.x * u; Q[n + 1] += e.abre.y * u; Q[n + 2] += e.abre.z * u; } }
    const h = e.mao; if (h && T > h.t) { // a mão contorna o corpo pela frente, sem passar de 1,8 m/s
      const n = h.k ? 11 : 8, p = this.o3; this.ferida(h.k, h.zona, p); if (h.k !== l) { p[0] += h.k ? 0.02 : -0.02; p[2] += 0.02; } const x = p[0] - Q[n], y = p[1] - Q[n + 1], z = p[2] - Q[n + 2]; if (!h.vai) { h.vai = Math.max(0.42, (1.875 * hyp(x, y, z)) / 1.08); h.volta = Math.max(0.55, h.vai * 1.15); e.entra = Math.max(e.entra, h.t + h.vai + h.fica); }
      const u = this.naFerida(h) * w, b = 4 * u * (1 - u); Q[n] += x * u; Q[n + 1] += y * u - 0.02 * b; Q[n + 2] += z * u + 0.07 * b; if (h.k === l && Q[15] > 0.5) Q[17] -= 0.22 * u; // numa mão só, o cano pesa
    }
    if (T - e.falso < 0.6 && s.v > 0.25) { const u = Math.sin((Math.PI * (T - e.falso)) / 0.6) * w, n = 4 + e.pe * 2, k = l ? 11 : 8; Q[n] += 0.13 * u; Q[n + 1] += 0.03 * u; if (s.act !== "aim") { Q[k] += (l ? 0.1 : -0.1) * u; Q[k + 1] += 0.04 * u; } }
    for (const n of [8, 11]) { const d = n > 8 ? 1 : -1, B = this.B, x = R.gi + (so ? d * 0.205 : B[0] * d * 0.205 + B[3] * 0.47), y = Q[0] + B[1] * d * 0.205 + B[4] * 0.47, z = Q[1] + B[2] * d * 0.205 + B[5] * 0.47, D = hyp(Q[n] - x, Q[n + 1] - y, Q[n + 2] - z); if (!so && D > ALCANCE) { const c = ALCANCE / D; Q[n] = x + (Q[n] - x) * c; Q[n + 1] = y + (Q[n + 1] - y) * c; Q[n + 2] = z + (Q[n + 2] - z) * c; } }
    if (e.pes && !so) this.pisa(e.pes, pose, o, w); return R;
  }
  /** Quadril e tronco, com as mãos e a arma presas a ele. A coronha que está no chão fica, e a arma pende da mão. */
  private tronco(p: Float32Array, o: number, e: Est, X: Float32Array, a: number, w: number) {
    const Q = this.Q, R = this.sai, l0 = Q[2], tw0 = Q[3]; let qx = X[a] * w, qz = X[a + 2] * w; if (e.pes?.p) { const r = e.pes.f - this.rumo, c = Math.cos(r), n = Math.sin(r), x = qx * c + qz * n; qz = qz * c - qx * n; qx = x; } // o corpo pode ter girado desde o empurrão
    Q[0] += X[a + 1] * w; Q[1] += qz; const L = Math.max(0.86, Math.abs(l0)); const dl = X[a + 3] * w, dr = X[a + 4] * w; let k = 1; if (hyp(l0 + dl, dr) > L) { const A = dl * dl + dr * dr, B = l0 * dl, C = l0 * l0 - L * L; k = clamp((Math.sqrt(Math.max(0, B * B - A * C)) - B) / A, 0, 1); } Q[2] = l0 + dl * k; Q[3] += X[a + 5] * w; R.gi = qx; R.rl = dr * k; this.eixos(this.A, l0, tw0, 0); this.eixos(this.B, Q[2], Q[3], R.rl);
    const leva = (k: number) => { const v = this.gira(p[o + k], p[o + k + 1] - p[o], p[o + k + 2] - p[o + 1]); Q[k] = qx + v[0]; Q[k + 1] = Q[0] + v[1]; Q[k + 2] = Q[1] + v[2]; }; leva(8); leva(11); if (p[o + 15] < 0.1) return; // arma no chão, ou nenhuma
    const el = p[o + 17], ru = p[o + 18], cp = Math.cos(el), d: V3 = [Math.sin(ru) * cp, Math.sin(el), Math.cos(ru) * cp], b: V3 = [p[o + 14] - d[0] * CORONHA, p[o + 15] - d[1] * CORONHA, p[o + 16] - d[2] * CORONHA]; let n: V3;
    if (el > 0.9 && b[1] < 0.1) {
      let m = 0, cu = 9; const pe = (k: number) => { const v = [p[o + k] - p[o + 14], p[o + k + 1] - p[o + 15], p[o + k + 2] - p[o + 16]], u = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return hyp(v[0] - d[0] * u, v[1] - d[1] * u, v[2] - d[2] * u) < 0.12 ? u : 9; }; for (const k of [8, 11]) { const u = pe(k); if (u < cu && u > 0) { cu = u; m = k; } } if (!m) return;
      const v: V3 = [Q[m] - (p[o + m] - b[0] - d[0] * (cu + CORONHA)) - b[0], Q[m + 1] - (p[o + m + 1] - b[1] - d[1] * (cu + CORONHA)) - b[1], Q[m + 2] - (p[o + m + 2] - b[2] - d[2] * (cu + CORONHA)) - b[2]], q = hyp(v[0], v[1], v[2]) || 1; n = [v[0] / q, v[1] / q, v[2] / q];
      for (let c = 0; c < 3; c++) Q[14 + c] = b[c] + n[c] * CORONHA; const z = 19 - m, u = pe(z); if (u < 9) for (let c = 0; c < 3; c++) Q[z + c] = p[o + z + c] + (n[c] - d[c]) * (u + CORONHA);
    } else { leva(14); n = this.gira(d[0], d[1], d[2]); }
    const s = n[0] * Math.sin(ru) + n[2] * Math.cos(ru) < 0 ? -1 : 1, e1 = Math.asin(clamp(n[1], -1, 1)); Q[17] = s > 0 ? e1 : Math.PI - e1; let v = Math.abs(n[1]) > 0.9999 ? 0 : Math.atan2(s * n[0], s * n[2]) - ru; v -= Math.round(v / 6.283185307) * 6.283185307; Q[18] = ru + v; // passando do prumo, não vira a arma do avesso
  }
  /** A boca do cano sobe em volta da coronha, e a arma vem para trás com as mãos. */
  private recua(sobe: number, tras: number) {
    const Q = this.Q, w = Q[18], sw = Math.sin(w), cw = Math.cos(w), cp = Math.cos(Q[17]), d: V3 = [sw * cp, Math.sin(Q[17]), cw * cp], bx = Q[14] - d[0] * 0.3, by = Q[15] - d[1] * 0.3, bz = Q[16] - d[2] * 0.3, c = Math.cos(sobe), n = Math.sin(sobe);
    for (const k of [8, 11, 14]) { const x = Q[k] - bx, y = Q[k + 1] - by, z = Q[k + 2] - bz, f = x * sw + z * cw, l = x * cw - z * sw, g = f * c - y * n; Q[k] = bx + g * sw + l * cw + d[0] * tras; Q[k + 1] = by + f * n + y * c + d[1] * tras; Q[k + 2] = bz + g * cw - l * sw + d[2] * tras; } Q[17] += sobe;
  }
  private get rumo() { const p = this.m.mundo(0, 0, 0, [0, 0, 0]), q = this.m.mundo(0, 0, 1, [0, 0, 0]); return Math.atan2(q[0] - p[0], q[2] - p[2]); }
  /** Os dois pés no mundo: o que está no chão não anda. */
  private pisa(p: Pes, pose: Float32Array, o: number, w: number) {
    const m = this.m, P = this.P, t = this.T - p.t, casa = (e: number): V3 => m.mundo(e ? 0.11 : -0.11, 0, pose[o + 4 + e * 2], [0, 0, 0]); if (!p.p) { const a = casa(0), b = casa(1); p.p = new Float64Array([a[0], a[2], b[0], b[2]]); p.f = this.rumo; }
    const vale = w * (p.solta ? 1 - mj((this.T - p.solta) / 0.22) : 1);
    for (const e of [0, 1] as const) {
      let x = p.p[e * 2], z = p.p[e * 2 + 1], y = 0; const x0 = x, z0 = z; for (const q of p.L) { if (q.e !== e || t <= q.a) continue; const u = (t - q.a) / (q.b - q.a), k = mj(u), c = q.casa ? casa(e) : [x0 + q.x, 0, z0 + q.z]; x += (c[0] - x) * k; z += (c[2] - z) * k; if (u < 1) y = 0.075 * Math.sin(Math.PI * u); if (q.casa) y += pose[o + 5 + e * 2] * k; }
      const v = m.local(x, 0, z, this.o3), n = e * 3; P[n] = v[0] * vale + (e ? 0.11 : -0.11) * (1 - vale); P[n + 1] = y * vale + pose[o + 5 + e * 2] * (1 - vale); P[n + 2] = v[2] * vale + pose[o + 4 + e * 2] * (1 - vale);
    }
    this.sai.pes = P;
  }
  esquece(i: number) { this.nasce(); const s = this.m.S.men[i]; this.tiro[i] = s.fireT; this.dor[i] = s.hurt; this.atirou[i] = 0; this.medoV[i] = 0; this.passa[i] = undefined; this.falsoT[i] = this.esbarraT[i] = -99; if (this.E[i]) { this.E[i] = undefined; const k = this.lista.indexOf(i); if (k >= 0) this.lista.splice(k, 1); } this.molas.esquece(i); if (this.fila.length) this.fila = this.fila.filter((e) => e.i !== i); }
}
