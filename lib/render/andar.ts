// O andar do cavalo: decide onde cada casco pisa e leva o corpo por cima. Escreve os 32 pontos de `cavalo.ts`, e mais nada.
// Cada pata tem a sua fase. Um relógio comum (`psi`) diz a ordem da andadura, e a pata se adianta ou se atrasa até entrar nela: por isso uma andadura vira outra sem misturar poses, e nenhuma pata plantada escorrega.
// O tronco vai pela posição do jogo, amaciada por molas; sobe, desce e arfa conforme a fase, e as pernas se resolvem por último, sempre com o comprimento dos ossos.
// Sem three e sem simulação. Patas na ordem mão E, mão D, pé E, pé D. Ângulos de nariz para cima e de casco com o talão erguido são positivos.
import { LORO, NP, P, REPOUSO, SOLA, quieto } from "./cavalo.ts";
import type { Gestos } from "./cavalo.ts";

export type V = [number, number, number];
export interface Rumo {
  x: number; z: number; /** Giro em torno de y: a frente é (sen f, cos f). */ f: number; /** Velocidade que o jogo declara. O que vale é o deslocamento de fato. */ v: number; /** Relógio do jogo. */ t: number;
  at: (x: number, z: number) => number; modo: "montado" | "preso" | "solto"; medo: number; golpe: number; carga: boolean;
}
export type Andadura = "parado" | "passo" | "trote" | "canter" | "galope";
const NOMES: Andadura[] = ["parado", "passo", "trote", "canter", "galope"], PARADO = 0, PASSO = 1, TROTE = 2, CANTER = 3, GALOPE = 4;

const { PI, sin, cos, tanh, min, max, abs, sqrt, atan2, acos, floor, pow, sign } = Math, hypot = (a: number, b: number, c = 0) => sqrt(a * a + b * b + c * c), /* bem mais rápida que a do Math */ TAU = PI * 2, G = PI / 180;
const lim = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), suave = (v: number) => { const t = lim(v, 0, 1); return t * t * (3 - 2 * t); }, rampa = (a: number, b: number, v: number) => suave((v - a) / (b - a)), volta = (v: number) => v - floor(v), meia = (v: number) => v - Math.round(v), onda = (v: number) => cos(TAU * v), giro = (a: number, b: number) => { const d = (b - a) % TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; };
const vao = (a: number, b: number) => hypot(REPOUSO[a][0] - REPOUSO[b][0], REPOUSO[a][1] - REPOUSO[b][1], REPOUSO[a][2] - REPOUSO[b][2]);
const UM = vao(P.OMB, P.COT), RA = vao(P.COT, P.CAR), CD = vao(P.CAR, P.BOD), QD = vao(P.BOD, P.CAD), FE = vao(P.QUA, P.SOL), TI = vao(P.SOL, P.JAR), CT = vao(P.JAR, P.BOT), QT = vao(P.BOT, P.CAT), N1 = vao(P.PE1, P.PE2), N2 = vao(P.PE2, P.NUC), NC = vao(P.NUC, P.FOC), R1 = vao(P.RA0, P.RA1), R2 = vao(P.RA1, P.RA2);

/** Quando cada casco toca, em fração da passada. No canter e no galope, com a mão direita de guia; a esquerda é o espelho, meia passada adiante, para sair do trote com o mesmo esforço. */
const TOQUE = [[0, 0, 0, 0], [0.22, 0.72, 0, 0.5], [0.5, 0, 0, 0.5], [0.26, 0.57, 0, 0.28], [0.35, 0.53, 0, 0.15]];
/** Por andadura: altura do casco (mão, pé), dobra do joelho da mão, quanto o casco vira no balanço, afundamento do boleto, quanto o tronco baixa. */
const ALTO_M = [0.05, 0.075, 0.14, 0.17, 0.22], ALTO_P = [0.045, 0.06, 0.1, 0.13, 0.18], JOELHO = [38, 48, 76, 84, 98], VIRA = [12, 24, 44, 52, 60], AFUNDA = [0, 3.5, 6.5, 7.5, 8.5], BAIXA = [0, 0.018, 0.022, 0.034, 0.06];
/** Pescoço de baixo, de cima e cara, em graus com o horizonte, para cada andadura montada; depois solto parado, pastando e assustado. */
const POSE = [[41, 45, -56], [36, 39, -58], [42, 44, -56], [36, 37, -53], [27, 26, -45], [27, 30, -60], [-51, -57, -84], [62, 67, -34]];
/** Onde a pinça e o talão ficam, a partir do ponto do casco. */
export const PINCA = 0.07, TALAO = -0.043;
const BETA = [atan2(0.122, 0.083), atan2(0.137, 0.083)], ALCM = 0.988 * (UM + RA + CD), ALCP = 0.985 * (FE + TI + CT), REPZ = [0.488, -0.612], REPX = 0.115;

// eixos do peito e da bacia: direita, cima, frente
const CX = new Float64Array(9), BX = new Float64Array(9), EX = new Float64Array(9);
function eixos(M: Float64Array, f: number, p: number, r: number) {
  const s = sin(f), c = cos(f), sp = sin(p), cp = cos(p), sr = sin(r), cr = cos(r), ux = -s * sp, uy = cp, uz = -c * sp;
  M[0] = c * cr - ux * sr; M[1] = -uy * sr; M[2] = -s * cr - uz * sr; M[3] = ux * cr + c * sr; M[4] = uy * cr; M[5] = uz * cr - s * sr; M[6] = s * cp; M[7] = sp; M[8] = c * cp;
}
// rascunho da perna que se resolve: junta de cima, boleto e casco
let hx = 0, hy = 0, hz = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0, cz = 0, nx = 0, ny = 1, nz = 0;

export class Andar {
  /** Os 32 pontos no mundo e a velocidade de cada um, em m/s. */
  readonly p = new Float32Array(NP * 3); readonly vel = new Float32Array(NP * 3);
  /** Para que lado fica a direita de cada casco (mão E, mão D, pé E, pé D), três números por casco. Plantado, não muda: é o eixo X certo para o osso do casco. */
  readonly cascos = new Float32Array(12); readonly g: Gestos & { cascos: Float32Array } = { ...quieto(), cascos: this.cascos };
  /** Centro do assento e os eixos dele (direita, cima, frente), no mundo. */
  readonly sela: { o: V; x: V; y: V; z: V } = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  /** Para quem posa o cavaleiro. `sobe`: quanto a bacia se ergue da sela, em metros. `arfa`: tronco à frente da vertical, em radianos. `solta`: de 0, sentado, a 1, em pé nos estribos. */
  readonly assento = { sobe: 0, arfa: 0, solta: 0 };
  /** Casco no chão. `forca` de 0 a 1. */
  pisa: ((x: number, z: number, f: number, esquerdo: boolean, mao: boolean, forca: number) => void) | null = null;
  andadura: Andadura = "parado"; /** Fração da passada, de 0 a 1: 0 é o toque do pé E. */ fase = 0; /** Mão de guia: 1 direita, -1 esquerda. */ guia: 1 | -1 = 1;
  readonly k: number;
  private s: number; private jeito: number[]; private novo = true;
  // molas que levam o tronco: x, z, giro, chão da frente, chão de trás, inclinação de lado. Para cada uma: valor, velocidade, velocidade do alvo e alvo
  private q = new Float64Array(6); private qv = new Float64Array(6); private qf = new Float64Array(6); private qa = new Float64Array(6);
  private ux = 0; private uz = 0; private uf = 0; private frente = 0; private ac = 0; private fr = 0; private pu = 0; private lado = 0; private curva = 0; private eff = 0;
  private a = PARADO; private ta = 9; private W = [1, 0, 0, 0, 0]; private Wa = [1, 0, 0, 0, 0]; private T = 1.1; private DM = 0.64; private DP = 0.6; private psi = 0; private gp = 0; private gv = 0; private tg = 0; private re = 0;
  // patas: no chão, fase, fase ao sair, casco, de onde saiu, velocidade ao sair, para onde vai, normal do chão, giro, talão erguido agora e ao sair, folga
  private no = [1, 1, 1, 1]; private pode = [1, 1, 1, 1]; private kap = new Float64Array(2); private jg = new Float64Array(2); private fi = new Float64Array(4); private fl = new Float64Array(4); private c = new Float64Array(12); private o = new Float64Array(12); private ov = new Float64Array(12); private L = new Float64Array(12); private n = new Float64Array(12); private yf = new Float64Array(4); private th = new Float64Array(4); private tl = new Float64Array(4); private alt = new Float64Array(4); private dz = new Float64Array(4); private desvio = new Float64Array(4); private passada = new Float64Array(4); private sj = new Float64Array(4); private falta = new Float64Array(2); private baixou = new Float64Array(2); private cede = new Float64Array(2); private sobra = new Float64Array(2);
  // pescoço (baixo, cima, cara, olhar), cauda, abalo do golpe e estribos: molas simples
  private e = new Float64Array(7); private ev = new Float64Array(7); private ra = new Float64Array(6); private rv = new Float64Array(6); private rb = new Float64Array(6);
  // gestos de quem está parado
  private tm = new Float64Array(10); private olho = 0; private sway = 0; private swa = 0; private pin = -1; private pw = new Float64Array(2); private pasta = 0; private pz = 0; private capim = 0; private mira = 0; private ore = [0, 0]; private rabo = 0; private bufa = 0; private sacode = 0; private sac = 0; private rel = 0; private g0 = 0; private aj = [0, 0, 0, 0]; private ax = [0, 0, 0, 0];

  constructor(seed: number, k: number) {
    this.k = k; this.s = (Math.imul(floor(abs(seed) * 65536) ^ floor((abs(seed) % 1) * 4294967295), 2654435761) ^ 0x5bd1e995) >>> 0; const R = () => this.sorte();
    this.jeito = Array.from({ length: 12 }, R); this.guia = R() < 0.5 ? 1 : -1; this.gp = this.guia > 0 ? 0 : 0.5; this.psi = R(); this.rel = R() * 60; for (let i = 0; i < 10; i++) this.tm[i] = R() * [3, 3, 5, 6, 14, 6, 8, 12, 8, 1][i];
  }
  private sorte() { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  private entre(a: number, b: number) { return a + (b - a) * this.sorte(); }

  /** De pé neste lugar, sem história: ao nascer e quando o jogo muda o cavalo de lugar. */
  poe(x: number, z: number, f: number, at: (x: number, z: number) => number) {
    const { q, k } = this, s = sin(f), c = cos(f); this.novo = false; this.ux = x; this.uz = z; this.uf = f; q[0] = x; q[1] = z; q[2] = f; this.chao(at, x, z, s, c); for (let i = 3; i < 6; i++) q[i] = this.qa[i]; this.qv.fill(0); this.qf.fill(0); this.qa[0] = x; this.qa[1] = z; this.qa[2] = f;
    this.a = PARADO; this.ta = 9; for (let i = 0; i < 5; i++) this.W[i] = this.Wa[i] = i ? 0 : 1; this.frente = this.ac = this.fr = this.pu = this.curva = this.lado = this.eff = 0; this.baixou.fill(0); this.cede.fill(0); this.falta.fill(0); this.pasta = this.mira = this.pz = this.pressa = 0; this.pin = -1; this.pw.fill(0); this.aj.fill(0); this.ax.fill(0);
    this.apruma(); for (let m = 0; m < 4; m++) { const l = m & 1 ? REPX : -REPX, d = REPZ[m >> 1] * cos(this.ladeira()) + this.posto[m]; this.no[m] = 1; this.fi[m] = 0.3; this.th[m] = this.alt[m] = this.dz[m] = 0; this.yf[m] = f; this.normal(at, x + (c * l + s * d) * k, z + (-s * l + c * d) * k, m); this.sj[m] = 1.1; }
    this.e.fill(0); this.ev.fill(0); for (let i = 0; i < 3; i++) this.e[i] = POSE[0][i] * G; this.rv.fill(0); this.ra.set([0, -1, 0, 0, -1, 0]); this.rb.fill(0);
    this.corpo(0, RUMO0, at); for (let i = 0; i < 3; i++) this.rb[i] = this.p[P.RA0 * 3 + i]; this.corpo(0, RUMO0, at); this.vel.fill(0);
  }
  private ladeira() { return lim(atan2(this.q[3] - this.q[4], 1.2 * this.k), -0.5, 0.5); }
  /** Chão sob a frente, sob as ancas e a queda de um lado para o outro, cada um pela média de alguns pontos: uma vala estreita não derruba o tronco. */
  private chao(at: Rumo["at"], x: number, z: number, s: number, c: number) {
    const k = this.k, A = this.qa, y = (d: number, l = 0) => at(x + (s * d + c * l) * k, z + (c * d - s * l) * k), v = this.eff, j = 0.38 + 0.1 * v; A[3] = (y(0.52 - j) + y(0.52) + y(0.52 + j)) / 3; A[4] = (y(-0.64 - j) + y(-0.64) + y(-0.64 + j)) / 3; if (v > 3) { const e = 0.4 * rampa(3, 5, v), m = j / 2; A[3] += ((y(0.52 - m) + y(0.52 + m)) / 2 - A[3]) * e; A[4] += ((y(-0.64 - m) + y(-0.64 + m)) / 2 - A[4]) * e; } A[5] = lim(atan2(y(0, -0.3) - y(0, 0.3), 0.6 * k), -0.5, 0.5) * 0.3;
  }
  /** Assenta o casco `m` no chão deste ponto. */
  private normal(at: Rumo["at"], x: number, z: number, m: number, C = this.c) { const e = 0.09, y = at(x, z), a = lim((at(x + e, z) - at(x - e, z)) / (2 * e), -0.8, 0.8), b = lim((at(x, z + e) - at(x, z - e)) / (2 * e), -0.8, 0.8), l = 1 / hypot(a, 1, b), i = m * 3, q = SOLA * this.k; this.n[i] = -a * l; this.n[i + 1] = l; this.n[i + 2] = -b * l; C[i] = x - a * l * q; C[i + 1] = y + l * q; C[i + 2] = z - b * l * q; }

  passo(dt: number, r: Rumo, hz = 45) {
    if (!(dt > 0) || !(abs(r.x) + abs(r.z) + abs(r.f) < 1e7)) return; dt = min(dt, 0.25);
    if (this.novo || hypot(r.x - this.ux, r.z - this.uz) > 2 || hypot(r.x - this.q[0], r.z - this.q[1]) > 3) this.poe(r.x, r.z, r.f, r.at);
    const N = max(1, Math.ceil(dt * hz - 1e-6)), h = dt / N, x0 = this.ux, z0 = this.uz, f0 = this.uf, df = giro(f0, r.f), { p, vel } = this, A = ANTES; A.set(p);
    for (let i = 1; i <= N; i++) this.sub(h, x0 + ((r.x - x0) * i) / N, z0 + ((r.z - z0) * i) / N, f0 + (df * i) / N, r);
    this.ux = r.x; this.uz = r.z; this.uf = f0 + df; const s = 1 - Math.exp(-dt * 32); for (let i = 0; i < NP * 3; i++) vel[i] += ((p[i] - A[i]) / dt - vel[i]) * s;
    this.fase = volta(this.psi); this.andadura = NOMES[this.a];
  }

  /** Mola que segue o alvo. Com `segue` 1 não há atraso em marcha constante; com menos, há, mas o corpo não passa do ponto quando o alvo para. `teto`: a aceleração de que o corpo não passa, por mais que o jogo salte. */
  private mola(i: number, alvo: number, w: number, h: number, teto: number, segue = 1) { const { q, qv, qf, qa } = this, d = alvo - qa[i]; qf[i] += (d / h - qf[i]) * min(1, h * 20); qa[i] = alvo; const a = w * w * (alvo - q[i]) + 2 * w * (qf[i] * segue - qv[i]); qv[i] += (a / sqrt(1 + (a * a) / (teto * teto))) * h; q[i] += qv[i] * h; }
  private sub(h: number, x: number, z: number, f: number, r: Rumo) {
    const { q, qv, qa, W, k, jeito: J } = this;
    if (abs(x - qa[0]) + abs(z - qa[1]) > 2.5) { qa[0] = x; qa[1] = z; } this.mola(0, x, 10, h, 90, 0.8); this.mola(1, z, 10, h, 90, 0.8); this.mola(2, f, 8, h, 35, 0.5);
    const s = sin(q[2]), c = cos(q[2]);
    // o chão é lido um pouco adiante, o tanto que a mola atrasa: na ladeira não há atraso, e na quina não passa do ponto
    this.chao(r.at, q[0] + qv[0] * 0.14, q[1] + qv[1] * 0.14, s, c); for (let i = 3; i < 6; i++) { const w = i < 5 ? 14.3 : 9; qv[i] += (w * w * (qa[i] - q[i]) - 2 * w * qv[i]) * h; q[i] += qv[i] * h; }
    // o que o corpo faz de fato
    const vf = qv[0] * s + qv[1] * c, vd = min(vf, this.qf[0] * s + this.qf[1] * c), mv = hypot(qv[0], qv[1]), w = qv[2]; this.ac += (lim((vf - this.frente) / h, -14, 14) - this.ac) * min(1, h * 6); this.frente = vf; const eff = (this.eff = max(mv, abs(w) * 0.55 * k)), ré = vf < 0.35 * mv && mv > 0.12; this.re += ((ré ? 1 : 0) - this.re) * min(1, h * 5);
    // andadura, com folga para não ficar trocando
    let a = this.a; this.ta += h;
    if (ré || vf < 0.6 * eff) a = eff > (a === TROTE ? 1.8 : 2.3) ? TROTE : eff > (a ? 0.13 : 0.3) ? PASSO : PARADO; else { const S = [0.28, 2.05, 4.45, 7.3], I = [0.13, 1.7, 3.6, 6.4]; while (a < 4 && vd > S[a]) a++; while (a > 0 && vf < I[a - 1]) a--; if (r.carga && a === CANTER && vf > 5.6) a = GALOPE; }
    if (a !== this.a && (this.ta > 0.45 || abs(a - this.a) > 1 || a === PARADO)) { if (this.a === PARADO) this.larga(a, w); else if (a === PARADO) this.apruma(); this.a = a; this.ta = 0; if (a > PARADO) { this.pin = -1; this.mira = 0; } } a = this.a;
    { const e = min(1, h * 9), Q = this.Wa; for (let i = 0; i < 5; i++) { Q[i] += ((i === a ? 1 : 0) - Q[i]) * e; W[i] += (Q[i] - W[i]) * e; } }
    // mão de guia: a de dentro da curva; em linha reta, a preferida
    this.tg += h; const g = abs(w) > 0.22 && mv > 3 ? (sign(w) as 1 | -1) : 0; if (g && g !== this.guia && this.tg > 1.1) { this.guia = g; this.tg = 0; } else if (g === this.guia) this.tg = min(this.tg, 0.7);
    const corre = rampa(6, 8.2, vf), gt = this.guia > 0 ? 0 : 0.5, v = max(0.25, eff); this.gv += (lim((gt - this.gp) * 5, -0.9, 0.9) - this.gv) * min(1, h * 10); this.gp += this.gv * h;
    // período e parte da passada em que o casco fica no chão
    const ladeado = mv > 0.15 ? rampa(0.75, 0.35, abs(vf) / eff) : 0; // de lado o passo é curto: a perna abre pouco
    const Ta = (a < 2 ? min(lim(1.16 * sqrt(1.53 / v), 0.72, 1.45), max(0.66, 1.15 / (abs(w) + 0.1))) * (ré ? 0.72 : 1) * (1 - 0.4 * ladeado) : a === TROTE ? (0.8 - 0.045 * (v - 2.5)) * (1 - 0.3 * ladeado) : min(0.59, 0.5435 - 0.0118 * (v - 7))) * (0.965 + 0.07 * J[0]) * (1 + this.pressa); this.pressa *= 1 - min(1, h * 0.3); this.T += (Ta - this.T) * min(1, h * 9);
    let dm = 0.64 - 0.06 * (v - 1.5), dp = 0.6 - 0.06 * (v - 1.5); if (a === TROTE) { dm = 0.48 - 0.044 * (v - 2.5); dp = 0.42 - 0.036 * (v - 2.5); } else if (a > TROTE) { dm = (0.1685 * pow(v / 7, -0.81)) / this.T; dp = (0.17 * pow(v / 7, -0.7)) / this.T; } dm = min(lim(dm, 0.2, 0.68), (1.06 * k) / (v * this.T)); dp = min(lim(dp, 0.2, 0.66), (1.08 * k) / (v * this.T)); { const e = min(1, h * 9); this.DM += (dm - this.DM) * e; this.DP += (dp - this.DP) * e; }
    // relógio, e cada pata a caminho do seu lugar nele
    if (a) this.psi = volta(this.psi + h / this.T);
    for (let m = 0; m < 4; m++) {
      const D = m < 2 ? this.DM : this.DP; if (!a) { if (!this.no[m]) this.fi[m] += (h * (1 - this.fl[m])) / (this.passada[m] || 0.45); continue; }
      let of = a === PASSO && this.re > 0.5 ? TOQUE[TROTE][m] : TOQUE[a][m]; if (a > TROTE) { const n = this.guia > 0 ? m : m ^ 1; of = TOQUE[CANTER][n] + (TOQUE[GALOPE][n] - TOQUE[CANTER][n]) * corre + (this.guia > 0 ? 0 : 0.5); }
      const e = meia(this.psi - of - (J[1 + m] - 0.5) * 0.024 - this.fi[m]), b = this.no[m] ? lim(1 + e * 4.5, 0.35, 2.2) : lim(1 + e * 3, 0.7, 1.5); this.fi[m] += (h / this.T) * b; this.pode[m] = 1; if (this.no[m] && this.fi[m] >= D) { const ar = 4 - this.no[0] - this.no[1] - this.no[2] - this.no[3]; if (a === PASSO && (!this.no[m ^ 1] || ar > 1)) { this.fi[m] = D; this.pode[m] = 0; } }
    }
    this.gestos(h, r); this.corpo(h, r, r.at);
  }
  /** Sai do lugar: escolhe por qual mão começa e deixa as outras patas prontas na ordem. Se o corpo ainda balança da andada de antes, o relógio segue de onde está. */
  private larga(a: number, w: number) {
    const d = abs(w) > 0.3 ? w > 0 : this.sorte() < 0.5; if (this.W[0] > 0.98) this.psi = a === PASSO ? (d ? 0.36 : 0.86) : a === TROTE ? (d ? 0.4 : 0.9) : this.guia > 0 ? 0.42 : 0.92; this.pressa = this.entre(-0.09, 0.09); if (this.W[0] > 0.98) this.psi = volta(this.psi + this.entre(-0.1, 0.1)); for (let m = 0; m < 4; m++) if (this.no[m]) { const D = m < 2 ? this.DM : this.DP, u = volta(this.psi - TOQUE[min(a, 2)][m]); this.fi[m] = u < D ? u : u > 0.75 ? 0 : D - 0.01; }
  }

  // ---------- corpo e patas ----------
  private corpo(h: number, r: Rumo, at: Rumo["at"]) {
    const { q, qv, W, k, p, c, dz, jeito: J, psi } = this, f = q[2], s = sin(f), co = cos(f), e = (v: number) => min(1, h * v), pc = psi - this.gp, vf = this.frente, vivo = lim(this.eff / 1.1, 0, 1), freia = (this.fr += (lim(-this.ac / 6, 0, 1) * rampa(0.3, 2, abs(vf) - this.ac * 0.2) - this.fr) * e(9)), puxa = (this.pu += (lim(this.ac / 6, 0, 1) - this.pu) * e(9)), W1 = W[1] * vivo, W2 = W[2], W3 = W[3], W4 = W[4], ab = this.e[4];
    for (let m = 0; m < 4; m++) { const d = ((c[m * 3] - q[0]) * s + (c[m * 3 + 2] - q[1]) * co) / k - REPZ[m >> 1]; dz[m] = h ? lim(d, dz[m] - h * 26, dz[m] + h * 26) : d; }
    // altura na cernelha e na garupa, em metros do cavalo de repouso
    const sal = W3 * 0.055 * onda(pc - 0.98) + W4 * 0.045 * onda(pc - 0.9), ar = W3 * 3.6 * G * onda(pc - 0.12) + W4 * (6 + 0.45 * (vf - 9)) * G * onda(pc - 0.12), baixa = W1 * BAIXA[1] + W2 * BAIXA[2] + W3 * BAIXA[3] + W4 * BAIXA[4];
    const yF = W1 * 0.016 * onda(2 * psi) + W2 * 0.041 * onda(2 * (psi - 0.44)) + sal + 0.4 * ar - baixa - 0.02 * freia - this.baixou[0] - 0.03 * this.pasta + ab, yR = W1 * 0.032 * onda(2 * (psi - 0.29)) + W2 * 0.041 * onda(2 * (psi - 0.44)) + sal - 0.5 * ar - baixa - 0.075 * freia - 0.045 * puxa - this.baixou[1] + ab * 0.6 - 0.026 * (this.pw[0] + this.pw[1]);
    const dobra = W1 * 1.5 * G * onda(2 * (psi - 0.96)) + W2 * 1.5 * G * onda(2 * (psi - 0.44)) + W3 * 5 * G * onda(pc - 0.92) + W4 * 8.5 * G * onda(pc - 0.92) + (freia * 8 + puxa * 3) * G;
    const lad = this.ladeira(), arfa = lad + atan2(yF - yR, 0.88), curva = lim(atan2(vf * qv[2], 9.81), -0.36, 0.36) * rampa(0.8, 3, vf); this.curva += (curva - this.curva) * e(9); this.lado += (this.curva - this.lado) * e(9); const rola = this.lado + q[5], bal = W1 * 2 * G * sin(TAU * psi) + W2 * 1.4 * G * sin(TAU * psi);
    const guinaB = 0.075 * lim(dz[2] - dz[3], -1, 1) * (1 - 0.4 * W4), guinaP = 0.045 * lim(dz[0] - dz[1], -1, 1), ro = this.pw[1] - this.pw[0];
    eixos(EX, f, arfa, rola); eixos(CX, f + guinaP + lim(qv[2] * 0.02, -0.05, 0.05), arfa - dobra * 0.3, rola + bal * 0.5); eixos(BX, f + guinaB - lim(qv[2] * 0.03, -0.07, 0.07), arfa + dobra, rola + (W1 * 4 + W2 * 3.6) * G * sin(TAU * psi) + (W3 + W4) * 3.5 * G * onda(this.gp) * onda(pc - 0.5) + ro * 4.4 * G + this.swa * 0.7);
    const alto = 1.1 + yF * 0.523 + yR * 0.477 + 0.16 * sin(dobra), tomba = sin(this.lado) * 1.1 + this.swa * 0.9 - ro * 0.022, X = q[0] + (co * tomba - s * 0.06) * k, Z = q[1] + (-s * tomba - co * 0.06) * k, Y = (q[3] + q[4]) / 2 + alto * cos(this.lado) * k;
    const lx = X + (EX[3] * 0.15 - EX[6] * 0.06) * k, ly = Y + (EX[4] * 0.15 - EX[7] * 0.06) * k, lz = Z + (EX[5] * 0.15 - EX[8] * 0.06) * k;
    const poe = (i: number, M: Float64Array, a: number, b: number, d: number) => { i *= 3; a *= k; b *= k; d *= k; p[i] = lx + M[0] * a + M[3] * b + M[6] * d; p[i + 1] = ly + M[1] * a + M[4] * b + M[7] * d; p[i + 2] = lz + M[2] * a + M[5] * b + M[8] * d; };
    poe(P.LOM, CX, 0, 0, 0); poe(P.CER, CX, 0, 0.02, 0.48); poe(P.EST, CX, 0, -0.39, 0.48); poe(P.VEN, CX, 0, -0.39, 0); poe(P.PE1, CX, 0, -0.05, 0.65); poe(P.GAR, BX, 0, 0.04, -0.4); poe(P.RA0, BX, 0, 0.01, -0.68);
    { const S = this.sela, a = 1.475 - 1.25, d = 0.14; for (let i = 0; i < 3; i++) { S.x[i] = CX[i]; S.y[i] = CX[3 + i]; S.z[i] = CX[6 + i]; S.o[i] = p[P.LOM * 3 + i] + (CX[3 + i] * a + CX[6 + i] * d) * k; } }
    this.falta.fill(0); this.sobra.fill(0);
    for (let m = 0; m < 4; m++) {
      const l = m & 1 ? 1 : -1; if (m < 2) { const t = tanh(dz[m] / 0.55), ro = (0.27 + 0.05 * W4) * t, sr = sin(ro), cr = cos(ro); poe(P.OMB + m, CX, 0.155 * l, 0.14 - (0.37 * cr - 0.22 * sr), 0.52 + 0.22 * cr + 0.37 * sr + (0.05 + 0.015 * W4) * t); } else poe(P.QUA + m - 2, BX, 0.11 * l, -0.07, -0.54);
      this.pata(m, h, r, at, freia, vivo);
    }
    // o tronco cede quando uma pata plantada ficaria curta
    for (let i = 0; i < 2; i++) { const a = this.sobra[i] ? this.baixou[i] - this.sobra[i] : this.falta[i]; this.cede[i] += (a - this.cede[i]) * e(abs(a) > abs(this.cede[i]) ? 16 : 5); this.baixou[i] += (this.cede[i] - this.baixou[i]) * e(16); }
    this.pescoco(h, r, at, lad, arfa - lad); this.cauda(h); this.cavaleiro(h, r, pc, J[6]);
  }
  /** Boleto e casco da pata plantada, com o talão erguido de `t` em volta da pinça e o boleto afundado de `af`. O casco gira com a quartela, e gira em volta da sola, que não sai do lugar. */
  private solo(m: number, t: number, af: number) {
    const i = m * 3, k = this.k, { c, n, yf } = this, a = n[i], b = n[i + 1], d = n[i + 2]; let x = sin(yf[m]), z = cos(yf[m]), y = 0; { const e = x * a + z * d; x -= a * e; y = -b * e; z -= d * e; const l = 1 / hypot(x, y, z); x *= l; y *= l; z *= l; }
    const st = sin(t), ct = cos(t), tx = x * ct - a * st, ty = y * ct - b * st, tz = z * ct - d * st, ux = a * ct + x * st, uy = b * ct + y * st, uz = d * ct + z * st, F = PINCA * k, S = SOLA * k, B = BETA[m >> 1] - af, Q = (m < 2 ? QD : QT) * k, cb = -cos(B) * Q, sb = sin(B) * Q, J = -sin(af) * S, I = cos(af) * S;
    cx = c[i] + (x - tx) * F - a * S + ux * I + tx * J; cy = c[i + 1] + (y - ty) * F - b * S + uy * I + ty * J; cz = c[i + 2] + (z - tz) * F - d * S + uz * I + tz * J; bx = cx + tx * cb + ux * sb; by = cy + ty * cb + uy * sb; bz = cz + tz * cb + uz * sb;
  }
  private pata(m: number, h: number, r: Rumo, at: Rumo["at"], freia: number, vivo: number) {
    const { k, q, qv, W, c, o, ov, L, n, p, jeito: J, T } = this, i = m * 3, H = (m < 2 ? P.OMB + m : P.QUA + m - 2) * 3, D = m < 2 ? this.DM : this.DP, R = (m < 2 ? ALCM : ALCP) * k, s = sin(q[2]), co = cos(q[2]), lado = m & 1 ? 1 : -1, andando = this.a > 0; hx = p[H]; hy = p[H + 1]; hz = p[H + 2];
    // lugar de repouso desta pata em volta do corpo
    const perto = 1 - 0.3 * lim(this.eff / 6, 0, 1), rx = (REPX * perto * lado + this.ax[m]) * k, rz = (REPZ[m >> 1] * cos(this.ladeira()) + this.aj[m] + (andando ? 0 : this.posto[m]) + (m > 1 ? 0.16 * freia : 0.05 * freia)) * k, alvo = (tt: number) => { const g = q[2] + VOLTA(qv[2] * tt), a = sin(g), b = cos(g); nx = q[0] + qv[0] * tt + b * rx + a * rz; nz = q[1] + qv[1] * tt - a * rx + b * rz; };
    let kap = 2, joga = 0; const X = this.fi[m] / D;
    if (this.no[m]) {
      let sai = andando && this.fi[m] >= D && this.pode[m] > 0; if (andando && !sai && this.no[m ^ 1] && abs(giro(this.yf[m], q[2])) > 0.5 && this.no[0] + this.no[1] + this.no[2] + this.no[3] > 2) sai = true; if (!andando) { alvo(0); const e = hypot(nx - c[i], nz - c[i + 2]) + abs(giro(this.yf[m], q[2])) * 0.12, livre = this.no[0] + this.no[1] + this.no[2] + this.no[3]; if (e > 0.075 * k && (livre === 4 || (e > 0.3 && this.no[m ^ 1] && livre > 2)) && this.vez(m, e)) { sai = true; this.passada[m] = 0.42 + 0.12 * J[7] - lim(e - 0.2, 0, 0.12); } }
      const vai = andando ? vivo * lim(1 - this.re * 1.5, 0, 1) : 0, af = AF(W) * G * pow(sin(PI * lim(X / 0.86, 0, 1)), 1.2) * (andando ? 1 : 0), tb = min(this.th[m] + h * 10, max(50 * G * suave((X - 0.78) / 0.24) * vai, m > 1 ? this.pw[m - 2] * 37 * G : 0)), falta = () => hypot(bx - hx, by - hy, bz - hz) - R; this.solo(m, tb, af);
      const fr = (v: number) => af * max(0, 1 - max(0, v - tb) / (22 * G)); let t = tb; const d0 = falta() + R; if (d0 > R * MOLE) { // a perna que se estica puxa o talão, cada vez mais, antes de chegar ao fim
        this.solo(m, tb + 0.1, 0); const tras = rampa(0, 0.0045, (d0 - R - falta()) / k); if (d0 > R) this.falta[m >> 1] = max(this.falta[m >> 1], min(0.07, (d0 - R) / k) * 0.8 * (1 - 0.6 * lim(X, 0, 1))); let a = tb, b = max(tb + 1e-3, min(62 * G, this.th[m] + h * 22)); this.solo(m, b, fr(b)); const f = falta(), ate = min(0, d0 - R - min(d0 - macio(d0, R), 0.8 * tras * max(0, d0 - R - f))); if (d0 > R && (f > 0 || tras < 0.4)) { sai = true; t = max(tb, this.th[m]); } else if (tras > 0 && ate < d0 - R - 1e-6) { for (let j = 0; j < 7; j++) { t = (a + b) / 2; this.solo(m, t, fr(t)); if (falta() > ate) a = t; else b = t; } t = b; } }
      this.solo(m, t, fr(t)); if (falta() > 0.002 * k) sai = true; { const d = (m < 2 ? 0.62 : 0.76) * k, e = d * d - (bx - hx) ** 2 - (bz - hz) ** 2, y = e > 0 ? sqrt(e) - hy + by : 0; if (e > 0 && hypot(bx - hx, by - hy, bz - hz) < (m < 2 ? 0.36 : 0.6) * k) sai = true; if (y > 0) this.sobra[m >> 1] = max(this.sobra[m >> 1], y / k); } this.th[m] = t; kap = 2 + 9 * suave((X - 0.88) / 0.12) * vai;
      if (sai && h > 0) { this.no[m] = 0; if (andando) this.fi[m] = max(this.fi[m], D); this.fl[m] = min(0.93, this.fi[m]); o[i] = cx; o[i + 1] = cy; o[i + 2] = cz; { const e = 0.3 + 0.45 * rampa(0.93, 1, hypot(bx - hx, by - hy, bz - hz) / R); ov[i] = qv[0] * e; ov[i + 1] = 0; ov[i + 2] = qv[1] * e; } this.tl[m] = t; this.alt[m] = 0; L[i] = NaN; this.desvio[m] = 0; }
    }
    if (!this.no[m]) {
      const sob = 1 - this.fl[m], u = lim((this.fi[m] - this.fl[m]) / sob, 0, 1), tt = andando ? (1 - min(1, this.fi[m])) * T : (1 - u) * (this.passada[m] || 0.45), ts = andando ? D * T : 0;
      { // onde vai pisar: o lugar de repouso quando tocar, adiantado de metade do que o corpo anda por cima da pata
        alvo(tt); const g = q[2] + VOLTA(qv[2] * tt), wx = qv[0] + qv[2] * (-sin(g) * rx + cos(g) * rz), wz = qv[1] + qv[2] * (-cos(g) * rx - sin(g) * rz), F = m < 2 ? 0.5 + 0.02 * W[3] + 0.04 * W[4] : 0.5 + 0.02 * W[4]; let ax = wx * ts * F, az = wz * ts * F; const l = hypot(ax, az), M = 0.66 * k; if (l > M) { ax *= M / l; az *= M / l; }
        let X = nx + ax, Z = nz + az; if (u > 0.3 && !this.desvio[m]) this.desvio[m] = this.escolhe(at, X, Z, s, co); const dv = this.desvio[m]; if (abs(dv) < 9 && dv) { X += s * dv * k; Z += co * dv * k; }
        { const e = (X - hx - qv[0] * tt) * s + (Z - hz - qv[1] * tt) * co, y = hy - at(X, Z) - (0.125 + SOLA) * k, l = sqrt(max(0.05, ((m < 2 ? 0.95 : 0.985) * R) ** 2 - y * y)) + 0.083 * k; if (e > l) { X -= s * (e - l); Z -= co * (e - l); } const w = (X - hx - qv[0] * tt) * co - (Z - hz - qv[1] * tt) * s, W = 0.42 * k; if (abs(w) > W) { const d = w - sign(w) * W; X -= co * d; Z += s * d; } } // só até onde a perna alcança sem travar
        const w = L[i] !== L[i] ? 1 : min(1, h * 26 * (1 - suave((u - 0.6) / 0.4))), ox = L[i] !== L[i] ? X : this.L[i] + (X - L[i]) * w, oz = L[i] !== L[i] ? Z : L[i + 2] + (Z - L[i + 2]) * w; L[i] = ox; L[i + 2] = oz; }
      const lx = L[i], lz = L[i + 2]; this.normal(at, lx, lz, m, NC3); const a0 = NC3[i], a1 = NC3[i + 1], a2 = NC3[i + 2]; this.yf[m] += giro(this.yf[m], q[2] + VOLTA(qv[2] * tt)) * min(1, h * (10 + 24 * u));
      const Ts = andando ? sob * T : 0.45, u2 = u * u, u3 = u2 * u, h1 = 3 * u2 - 2 * u3, h2 = u3 - 2 * u2 + u, h3 = u3 - u2, mis = (j: number, b: number, f: number) => o[i + j] * (1 - h1) + b * h1 + ov[i + j] * Ts * h2 + f * Ts * h3;
      const curto = lim(hypot(lx - o[i], lz - o[i + 2]) / 0.25, 0.35, 1), arco = pow(sin(PI * pow(u, m < 2 ? 0.72 : 0.8)), 1.25), A = (m < 2 ? mist(W, ALTO_M) : mist(W, ALTO_P)) * (0.88 + 0.24 * J[8]) * k * curto; cx = mis(0, a0, qv[0] * 0.4); cz = mis(2, a2, qv[1] * 0.4); { const d = (hx - cx) * s + (hz - cz) * co - (m < 2 ? 0.66 : 0.58) * k; if (d > 0) { const e = d * suave(u * 6); cx += s * e; cz += co * e; } const w = (cx - hx) * co - (cz - hz) * s, W = 0.45 * k; if (abs(w) > W) { const e = (w - sign(w) * W) * suave(u * 6) * suave((1 - u) * 4); cx -= co * e; cz += s * e; } } cy = o[i + 1] * (1 - suave(u)) + a1 * suave(u) + A * arco;
      { const l = hypot(qv[0], qv[1]) || 1, d = 0.16 * lim(l, 0, 1) * k, pr = SOLA * k + 0.05 * k * arco, x = max(at(cx, cz), at(cx + (qv[0] / l) * d, cz + (qv[1] / l) * d)) + pr - cy; this.alt[m] += (max(0, x) - this.alt[m]) * min(1, h * 28); cy += this.alt[m] * lim((1 - u) * 7, 0, 1); cy = max(cy, at(cx, cz) + SOLA * k * (0.85 + 0.15 * u)); }
      const vira = this.tl[m] * (1 - suave(u / 0.9)) + mist(W, VIRA) * G * curto * pow(sin(PI * pow(u, 0.7)), 1.5) * (1 - 0.6 * this.re); this.th[m] = vira; kap = 2 + (mist(W, JOELHO) * (0.92 + 0.16 * J[9]) * curto) * max(0, sin(PI * pow(u, 0.7))) + 9 * suave((X - 0.88) / 0.12) * (1 - suave(u * 4)) * (andando ? 1 : 0); joga = sin(TAU * (u - 0.35)) * curto;
      { // casco no ar: a normal do chão só vale perto dele
        const e = suave((u - 0.55) / 0.45), vx = n[i], vy = n[i + 1], vz = n[i + 2]; n[i] = vx * e; n[i + 1] = vy * e + 1 - e; n[i + 2] = vz * e; const l = 1 / hypot(n[i], n[i + 1], n[i + 2]); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; const sx = cx, sy = cy, sz = cz; c[i] = cx; c[i + 1] = cy; c[i + 2] = cz; this.solo(m, vira, 0); bx += sx - cx; by += sy - cy; bz += sz - cz; cx = sx; cy = sy; cz = sz; n[i] = vx; n[i + 1] = vy; n[i + 2] = vz; }
      const d1 = hypot(bx - hx, by - hy, bz - hz), chega = d1 - R; if (d1 > R * MOLE) { const e = min((macio(d1, R) / d1 - 1) * suave(u * 6) * suave((1 - u) * 5), R / d1 - 1), x = (bx - hx) * e, y = (by - hy) * e, z = (bz - hz) * e; bx += x; by += y; bz += z; cx += x; cy += y; cz += z; } if (u > 0.7 && chega > 0) this.falta[m >> 1] = max(this.falta[m >> 1], min(0.06, chega / k) * suave((u - 0.7) / 0.3));
      if (u >= 1) { if (chega <= 0) { this.no[m] = 1; this.fi[m] = max(0, this.fi[m] - 1); if (!andando) this.fi[m] = 0.3; c[i] = a0; c[i + 1] = a1; c[i + 2] = a2; this.th[m] = 0; if (this.pisa && h > 0) this.pisa(lx, lz, this.yf[m], !(m & 1), m < 2, lim(0.3 * W[0] + 0.4 * W[1] + 0.65 * W[2] + 0.85 * W[3] + W[4], 0.2, 1)); } else { this.fi[m] = 0.9999; L[i] += (q[0] + co * rx + s * rz - L[i]) * min(1, h * 6); L[i + 2] += (q[1] - s * rx + co * rz - L[i + 2]) * min(1, h * 6); } }
    }
    { const f = this.yf[m], x = cos(f), z = -sin(f), a = n[i], b = n[i + 1], d = n[i + 2], e = x * a + z * d, l = 1 / hypot(x - a * e, b * e, z - d * e); this.cascos[i] = (x - a * e) * l; this.cascos[i + 1] = -b * e * l; this.cascos[i + 2] = (z - d * e) * l; }
    if (m < 2) { this.kap[m] += (kap - this.kap[m]) * (h ? min(1, h * 45) : 1); this.mao(m, this.kap[m] * G); } else { this.jg[m - 2] += (joga - this.jg[m - 2]) * min(1, h * 30); this.pe(m, this.jg[m - 2]); }
  }
  /** Só uma pata por vez se ajeita, a mais fora do lugar primeiro. */
  private vez(m: number, e: number) { const { q, c, k } = this, s = sin(q[2]), co = cos(q[2]); for (let i = 0; i < 4; i++) if (i !== m && this.no[i]) { const l = ((i & 1 ? REPX : -REPX) + this.ax[i]) * k, d = (REPZ[i >> 1] * cos(this.ladeira()) + this.aj[i] + this.posto[i]) * k; if (hypot(q[0] + co * l + s * d - c[i * 3], q[1] - s * l + co * d - c[i * 3 + 2]) + abs(giro(this.yf[i], q[2])) * 0.12 > e + 1e-6) return false; } return true; }
  /** Evita pisar dentro de um buraco ou na quina: o melhor ponto por perto, em metros à frente. Nunca zero, para se saber que já escolheu. */
  private escolhe(at: Rumo["at"], x: number, z: number, s: number, c: number) { const k = this.k, y0 = (this.q[3] + this.q[4]) / 2; let b = 1e9, r = 1e-6; for (let j = 0; j < 5; j++) { const d = [0, 0.18, -0.18, 0.36, -0.32][j], X = x + s * d * k, Z = z + c * d * k, y = at(X, Z), i = abs(at(X + s * 0.1, Z + c * 0.1) - at(X - s * 0.1, Z - c * 0.1)), e = max(0, abs(y - y0) - 0.22) + i * 1.2 + abs(d) * 0.35 + j * 1e-4; if (e < b) { b = e; r = d || 1e-6; } } return r; }

  /** Resolve a mão: ombro e boleto dados, joelho dobrado de `kap`; o cotovelo faz o resto. */
  private mao(m: number, kap: number) {
    const { p, k } = this, a = UM * k, b = RA * k, d = CD * k; let ex = bx - hx, ey = by - hy, ez = bz - hz, D = hypot(ex, ey, ez) || 1e-6, Q = 0, ro = 0, e = 0;
    for (let j = 0; j < 4; j++) { Q = sqrt(b * b + d * d + 2 * b * d * cos(kap)); ro = atan2(d * sin(kap), b + d * cos(kap)); const x = lim(D, abs(a - Q) + 1e-4, (a + Q) * 0.9995); e = acos(lim((x * x - a * a - Q * Q) / (2 * a * Q), -1, 1)); if (e + ro < 2.05 || kap > 2.0) break; kap = min(2.05, kap + (e + ro - 2.0) * 0.9); }
    if (e + ro > 2.5) e = 2.5 - ro; const x = sqrt(a * a + Q * Q + 2 * a * Q * cos(e)), f = x / D; if (abs(f - 1) > 1e-6) { bx = hx + ex * f; by = hy + ey * f; bz = hz + ez * f; cx += ex * (f - 1); cy += ey * (f - 1); cz += ez * (f - 1); } ex /= D; ey /= D; ez /= D;
    let ux = ey * CX[2] - ez * CX[1], uy = ez * CX[0] - ex * CX[2], uz = ex * CX[1] - ey * CX[0]; D = 1 / (hypot(ux, uy, uz) || 1); ux *= D; uy *= D; uz *= D;
    const g = -atan2(Q * sin(e), a + Q * cos(e)), g2 = g + e + ro, C = (P.COT + m) * 3, R = (P.CAR + m) * 3, B = (P.BOD + m) * 3, S = (P.CAD + m) * 3; let c = cos(g) * a, s = sin(g) * a; p[C] = hx + ex * c + ux * s; p[C + 1] = hy + ey * c + uy * s; p[C + 2] = hz + ez * c + uz * s; c = cos(g2) * b; s = sin(g2) * b; p[R] = p[C] + ex * c + ux * s; p[R + 1] = p[C + 1] + ey * c + uy * s; p[R + 2] = p[C + 2] + ez * c + uz * s; p[B] = bx; p[B + 1] = by; p[B + 2] = bz; p[S] = cx; p[S + 1] = cy; p[S + 2] = cz;
  }
  /** Resolve o pé: soldra e jarrete dobram juntos, com a folga `joga` entre eles. */
  private pe(m: number, joga: number) {
    const { p, k, sj } = this, a = FE * k, b = TI * k, d = CT * k, K = a * a + b * b + d * d; let ex = bx - hx, ey = by - hy, ez = bz - hz, D = hypot(ex, ey, ez) || 1e-6, s = sj[m], lo = 0.26, hi = 2.2; const j = (v: number) => JAR(v, joga), d2 = (v: number) => { const w = j(v); return K + 2 * a * b * cos(v) + 2 * b * d * cos(w) + 2 * a * d * cos(v - w); }, A = D * D;
    if (A >= d2(lo)) s = lo; else if (A <= d2(hi)) s = hi; else for (let i = 0; i < 9; i++) { const e = d2(s) - A; if (abs(e) < 1e-7) break; if (e > 0) lo = s; else hi = s; const g = (d2(s + 1e-4) - d2(s)) / 1e-4; let n = s - e / g; if (!(n > lo && n < hi)) n = (lo + hi) / 2; s = n; } sj[m] = s;
    const w = j(s), al = a + b * cos(s) + d * cos(s - w), la = b * sin(s) + d * sin(s - w), x = hypot(al, la), f = x / D; if (abs(f - 1) > 1e-7) { bx = hx + ex * f; by = hy + ey * f; bz = hz + ez * f; cx += ex * (f - 1); cy += ey * (f - 1); cz += ez * (f - 1); } ex /= D; ey /= D; ez /= D;
    let ux = ey * BX[2] - ez * BX[1], uy = ez * BX[0] - ex * BX[2], uz = ex * BX[1] - ey * BX[0]; D = 1 / (hypot(ux, uy, uz) || 1); ux *= D; uy *= D; uz *= D;
    const g = atan2(la, al), S = (P.SOL + m - 2) * 3, R = (P.JAR + m - 2) * 3, B = (P.BOT + m - 2) * 3, C = (P.CAT + m - 2) * 3; let c1 = cos(g) * a, s1 = sin(g) * a, sx = ex * c1 + ux * s1, sy = ey * c1 + uy * s1, sz = ez * c1 + uz * s1; c1 = cos(g - s) * b; s1 = sin(g - s) * b; const jx = sx + ex * c1 + ux * s1, jy = sy + ey * c1 + uy * s1, jz = sz + ez * c1 + uz * s1;
    { // a soldra abre para fora, em volta da linha do quadril ao jarrete
      const l = 1 / (hypot(jx, jy, jz) || 1), ax = jx * l, ay = jy * l, az = jz * l, t = sx * ax + sy * ay + sz * az, qx = sx - ax * t, qy = sy - ay * t, qz = sz - az * t, o = (m & 1 ? 1 : -1) * 0.27, so = sin(o), cn = cos(o), sn = -so; sx = ax * t + qx * cn + (ay * qz - az * qy) * sn; sy = ay * t + qy * cn + (az * qx - ax * qz) * sn; sz = az * t + qz * cn + (ax * qy - ay * qx) * sn; }
    p[S] = hx + sx; p[S + 1] = hy + sy; p[S + 2] = hz + sz; p[R] = hx + jx; p[R + 1] = hy + jy; p[R + 2] = hz + jz; p[B] = bx; p[B + 1] = by; p[B + 2] = bz; p[C] = cx; p[C + 1] = cy; p[C + 2] = cz;
  }

  // ---------- pescoço, cauda, cavaleiro ----------
  private pescoco(h: number, r: Rumo, at: Rumo["at"], lad: number, arfa: number) {
    const { W, e, ev, psi, k, p, jeito: J, q, qv } = this, pc = psi - this.gp, solto = r.modo !== "montado", medo = r.medo, vivo = lim(this.eff / 1.1, 0, 1), pa = this.pasta, freia = lim(-this.ac / 7, 0, 1) * vivo;
    // a postura vai por molas; o balanço de cada andadura entra por cima, já na fase
    const wm = medo > 0.35 ? 9 : 4.6 + 2.5 * vivo, carga = r.carga ? W[4] : 0, sus = lim((medo - 0.3) / 0.5, 0, 1) * (1 - 0.55 * lim(this.eff / 6, 0, 1)) * (r.modo === "montado" ? 0.7 : 1);
    for (let i = 0; i < 3; i++) { let a = 0; for (let j = 0; j < 5; j++) a += W[j] * (POSE[j][i] + (i < 2 ? (J[10] - 0.5) * 9 : (J[11] - 0.5) * 8)); if (solto) { a += W[0] * (1 - this.mira) * (POSE[5][i] - POSE[0][i]) + (W[1] + W[2] * 0.5) * (i < 2 ? -9 : 0); } a += (POSE[6][i] - a) * this.g0; a += (POSE[7][i] - a) * sus; a += i < 2 ? freia * 13 - carga * 7 + r.golpe * 14 : r.golpe * 16 + freia * 6 + carga * 5; ev[i] += (wm * wm * (a * G - e[i]) - 1.7 * wm * ev[i]) * h; e[i] += ev[i] * h; }
    const ol = lim(this.olho * (1 - vivo) + lim(qv[2] * 0.32, -0.5, 0.5) * vivo + lim(qv[2] * 0.25, -0.5, 0.5) * (1 - vivo), -1.1, 1.1), wo = medo > 0.35 ? 9 : 4; ev[3] += (wo * wo * (ol - e[3]) - 1.8 * wo * ev[3]) * h; e[3] += ev[3] * h; ev[4] += (-110 * e[4] - 11 * ev[4]) * h; e[4] += ev[4] * h;
    const nod = W[1] * vivo * 4.2 * onda(2 * (psi - 0.3)) + W[2] * 1.4 * onda(2 * (psi - 0.41)) - W[3] * 5 * onda(pc - 0.15) - W[4] * 6.5 * onda(pc - 0.15), mast = pa * 1.2 * sin(this.rel * 6.5), resp = W[0] * 0.5 * sin(this.rel * 1.6), b1 = e[0] + (nod + resp) * G + arfa * 0.3 + lad * 0.75, b2 = e[1] + (nod * 0.8 + resp) * G + arfa * 0.25 + lad * 0.7, a3 = e[2] + (-nod * 0.35 + mast) * G + arfa * 0.2 + lad * 0.55 + 4 * this.bufa * (1 - this.bufa) * 0.13 * sin(this.rel * 14), y0 = q[2] + this.sac * 0.2 * sin(this.rel * 21), rl = (this.lado + q[5]) * 0.7;
    // o focinho para no capim, na altura em que o chão estiver: o pescoço cede o que faltar
    { const F = P.FOC * 3, y = p[P.PE1 * 3 + 1]; this.capim += (at(p[F], p[F + 2]) + 0.055 * k - this.capim) * (h ? min(1, h * 9) : 1); const b = (this.capim - y) / k - NC * sin(a3); const cima = max(0, 1.42 - max(b1, b2)); let z = min(this.pz, cima); const l = N1 * sin(b1) + N2 * sin(b2) - b, d = (l + sqrt(l * l + 0.004)) / 2; for (let j = 0; j < 3; j++) z = lim(z - (N1 * sin(b1 + z) + N2 * sin(b2 + z) - b - d) / max(0.15, N1 * cos(b1 + z) + N2 * cos(b2 + z)), -0.2, cima); this.pz += h ? lim(z - this.pz, -7 * h, 7 * h) : z - this.pz; }
    const a1 = b1 + this.pz, a2 = b2 + this.pz; let i: number = P.PE1; const sr = sin(rl), cr = cos(rl), vai = (b: number, a: number, y: number, l: number) => { const fx = sin(y0), fz = cos(y0), sy = sin(y), cy = cos(y) * cos(a), sa = sin(a), rx = fz * cr, ry = -sr, rz = -fx * cr, sx = sy * cos(a), A = i * 3, B = b * 3; p[B] = p[A] + (fx * cy + rx * sx + fz * sr * sa) * l * k; p[B + 1] = p[A + 1] + (ry * sx + cr * sa) * l * k; p[B + 2] = p[A + 2] + (fz * cy + rz * sx - fx * sr * sa) * l * k; i = b; };
    vai(P.PE2, a1, e[3] * 0.3, N1); vai(P.NUC, a2, e[3] * 0.7, N2); vai(P.FOC, a3, e[3] * 1.1 + this.sac * 0.25 * sin(this.rel * 21 - 0.9), NC);
    this.g0 = pa;
  }
  private cauda(h: number) {
    const { ra, rv, rb, p, W, k, q, psi } = this, O = P.RA0 * 3, fx = sin(q[2]), fz = cos(q[2]), v = lim(this.eff / 1.1, 0, 1), sw = this.rabo * sin(this.rel * 7.5) + W[1] * v * 0.1 * sin(TAU * psi) + W[2] * 0.08 * sin(TAU * psi) - this.lado * 0.5; let ax = 0, ay = 0, az = 0;
    if (h > 0) { const X = (p[O] - rb[0]) / h, Y = (p[O + 1] - rb[1]) / h, Z = (p[O + 2] - rb[2]) / h; ax = lim((X - rb[3]) / h, -25, 25); ay = lim((Y - rb[4]) / h, -25, 25); az = lim((Z - rb[5]) / h, -25, 25); rb[0] = p[O]; rb[1] = p[O + 1]; rb[2] = p[O + 2]; rb[3] = X; rb[4] = Y; rb[5] = Z; }
    for (let i = 0; i < 2; i++) { const l = (i ? R2 : R1) * k, a = (i ? 2 + W[1] * 5 + W[2] * 18 + W[3] * 34 + W[4] * 52 : 21 + W[1] * 4 + W[2] * 18 + W[3] * 28 + W[4] * 40) * G + abs(this.rabo) * 0.3, y = sw * (i ? 1.5 : 0.8), tx = -fx * sin(a) * cos(y) + fz * sin(y), ty = -cos(a) * cos(y), tz = -fz * sin(a) * cos(y) - fx * sin(y), w = i ? 8.5 : 12, j = i * 3, c = i ? 0.55 : 0.3, B = h ? 1 : 0;
      if (B) { rv[j] += (w * w * (tx - ra[j]) - 0.75 * w * rv[j] - ax * c) * h; rv[j + 1] += (w * w * (ty - ra[j + 1]) - 0.75 * w * rv[j + 1] - ay * c) * h; rv[j + 2] += (w * w * (tz - ra[j + 2]) - 0.75 * w * rv[j + 2] - az * c) * h; ra[j] += rv[j] * h; ra[j + 1] += rv[j + 1] * h; ra[j + 2] += rv[j + 2] * h; } else { ra[j] = tx; ra[j + 1] = ty; ra[j + 2] = tz; }
      const n = 1 / (hypot(ra[j], ra[j + 1], ra[j + 2]) || 1), A = (P.RA0 + i) * 3; for (let e = 0; e < 3; e++) { ra[j + e] *= n; p[A + 3 + e] = p[A + e] + ra[j + e] * l; } }
  }
  private cavaleiro(h: number, r: Rumo, pc: number, j: number) {
    const { W, psi, assento: A, e, ev, g } = this, elevado = j > 0.35 ? 1 : 0.15, freia = lim(-this.ac / 7, 0, 1), c = r.carga ? W[4] : 0; A.sobe = W[2] * (0.03 * elevado * (1 - onda(psi - 0.25)) + 0.008) + W[3] * 0.018 * (1 + onda(pc - 0.98)) + W[4] * (0.035 + 0.02 * onda(pc - 0.98)); A.solta = W[2] * elevado * 0.5 * (1 - onda(psi - 0.25)) + W[4]; A.arfa = W[1] * 0.03 + W[2] * (0.05 + 0.13 * elevado) + W[3] * 0.09 + W[4] * 0.48 + c * 0.1 - freia * 0.3 * (1 - W[0]) + W[3] * 0.05 * onda(pc - 0.17) + W[4] * 0.045 * onda(pc - 0.17);
    ev[5] += (-15 * e[5] - 1.3 * ev[5] - this.ac * 0.8 * (1 / LORO)) * h + W[2] * h * 5 * onda(psi) + (W[3] + W[4]) * h * 7 * onda(pc); e[5] = lim(e[5] + ev[5] * h, -0.7, 0.7); ev[6] += (-15 * e[6] - 1.3 * ev[6] + this.lado * 4) * h + (W[1] + W[2]) * h * 2.5 * sin(TAU * psi); e[6] = lim(e[6] + ev[6] * h, -0.4, 0.4); g.balanco[0] = e[5]; g.balanco[1] = e[6];
  }

  // ---------- o que faz quando não anda ----------
  private hAnt = 0;
  private gestos(h: number, r: Rumo) {
    const { tm, g, aj, ax } = this, mont = r.modo === "montado", quieta = this.a === PARADO, e = (v: number) => min(1, h * v), medo = r.medo, calmo = quieta && medo < 0.3; this.rel += h; for (let i = 0; i < 10; i++) tm[i] -= h;
    if (r.golpe > this.hAnt + 0.15) { this.ev[4] -= 1.15 * r.golpe; if (quieta) { const l = this.sorte() < 0.5 ? 1 : -1, m = this.sorte() < 0.5 ? 0 : 2; this.sway = -0.034 * l; tm[3] = 1.4; for (let i = 0; i < 4; i++) ax[i] = l * (i >> 1 === m >> 1 ? 0.13 : 0.05); aj[m] = aj[m + 1] = m ? 0.12 : -0.09; tm[9] = 1.6; } this.ev[0] += 2.4 * r.golpe; this.ev[1] += 2 * r.golpe; this.ev[3] += (this.sorte() - 0.5) * 4 * r.golpe; this.pin = -1; this.mira = 0; } this.hAnt = r.golpe;
    for (let i = 0; i < 2; i++) { if (tm[i] <= 0) { tm[i] = this.entre(0.8, medo > 0.3 ? 1.4 : 6); this.ore[i] = medo > 0.6 ? this.entre(0, 0.6) : mont && this.sorte() < 0.4 ? this.entre(0.4, 0.65) : this.entre(0, 0.45); } const a = max(this.ore[i] * (0.4 + 0.6 * (1 - this.W[4])), this.W[4] * 0.45, r.golpe * 1.1, this.pasta * 0.25); g.orelha[i] += (min(1, a * 1.35 - 0.35) - g.orelha[i]) * e(13); }
    if (tm[2] <= 0) { tm[2] = this.entre(1.5, medo > 0.3 ? 2.5 : 9); this.olho = this.sorte() < 0.45 ? 0 : (this.sorte() * 2 - 1) * (medo > 0.3 ? 0.9 : mont ? 0.4 : 0.75) * (1 - 0.6 * this.mira); }
    if (tm[3] <= 0) { tm[3] = this.entre(3, 11); this.sway = quieta ? (this.sorte() * 2 - 1) * 0.034 : 0; } this.swa += ((quieta ? this.sway + (medo > 0.5 ? 0.02 * sin(this.rel * 5) : 0) : 0) - this.swa) * e(1.8 + 7 * r.golpe);
    if (tm[4] <= 0) { const pode = calmo && this.eff < 0.08; tm[4] = this.pin < 0 && pode ? this.entre(12, 40) : this.entre(5, 20); this.pin = this.pin < 0 && pode && this.sorte() < (mont ? 0.55 : 0.8) ? (this.sorte() < 0.5 ? 0 : 1) : -1; } if (!calmo) this.pin = -1;
    for (let i = 0; i < 2; i++) { const q = this.pin === i && this.no[2 + i] && this.no[3 - i] ? 1 : 0; this.pw[i] += lim(q - this.pw[i], -h * (quieta ? 1.4 : 5), h * 1.1); aj[2 + i] = this.pin === i ? 0.09 : 0; }
    if (mont || !calmo) { this.mira = 0; if (tm[5] < 1) tm[5] = this.entre(1.5, 5); } else if (tm[5] <= 0) { this.mira = this.mira ? 0 : 1; tm[5] = this.mira ? this.entre(14, 45) : this.entre(3, 14); tm[8] = this.entre(3, 8); if (this.mira) this.olho = 0; }
    this.pasta += lim(this.mira - this.pasta, -h * (calmo ? 1.1 : 2.6), h * 0.8);
    if (tm[8] <= 0) { tm[8] = this.entre(5, 13); if (this.mira) { const m = this.sorte() < 0.5 ? 0 : 1; aj[m] = this.entre(0.2, 0.32); aj[m ^ 1] = this.entre(-0.12, 0.02); if (this.sorte() < 0.5) this.olho = this.entre(-0.4, 0.4); } else if (quieta) { const m = floor(this.sorte() * 2); aj[m] = this.entre(-0.05, 0.06); aj[m ^ 1] = 0; } } if (!quieta) aj[0] = aj[1] = 0; else if (!this.mira && abs(aj[0]) + abs(aj[1]) > 0.14) aj[0] = aj[1] = 0;
    if (tm[9] <= 0) { tm[9] = this.entre(0.25, 0.8); for (let i = 0; i < 4; i++) ax[i] = 0; if (quieta && medo > 0.5) { const m = floor(this.sorte() * 4); ax[m] = this.entre(-0.05, 0.05); aj[m] += this.entre(0.09, 0.15) * (this.sorte() < 0.5 ? 1 : -1); aj[m] = lim(aj[m], -0.15, 0.15); } }
    { const viva = calmo ? 1 : 0; if (tm[6] <= 0) { this.mosca = this.mosca ? 0 : 1; tm[6] = this.mosca ? this.entre(0.9, 2.2) : this.entre(4, 18); } this.rabo += (this.mosca * viva * 0.75 - this.rabo) * e(5); }
    if (tm[7] <= 0) { tm[7] = this.entre(7, 26); if (this.sorte() < 0.6) this.bufa = 1; else if (calmo && !this.mira) this.sacode = 1; } this.bufa = max(0, this.bufa - h * 1.3); this.sacode = max(0, this.sacode - h * 1.2); this.sac = 4 * this.sacode * (1 - this.sacode);
    const freio = mont ? max(0, sin(this.rel * 7.4)) * 0.07 * max(0, sin(this.rel * 0.7 + this.jeito[5] * 6)) : 0, capim = this.pasta > 0.9 ? 0.13 * (0.5 + 0.5 * sin(this.rel * 6.5)) : 0; g.boca += (freio + capim + 0.12 * this.bufa * (1 - this.bufa) * 4 + this.W[4] * 0.1 + r.golpe * 0.28 - g.boca) * e(14);
  }
  private mosca = 0; private pressa = 0;
  /** Quanto cada pata fica fora do esquadro quando ele para: nenhum cavalo para duas vezes do mesmo jeito. */
  private posto = [0, 0, 0, 0]; private apruma() { for (let m = 0; m < 4; m++) this.posto[m] = this.entre(-1, 1) * (m < 2 ? 0.045 : 0.075); }
}
/** Perto do fim do alcance a perna cede aos poucos: sem isto o cotovelo e a soldra dão um estalo ao travar. */
const MOLE = 0.95, macio = (d: number, R: number) => { const a = R * MOLE, b = R - a; return d < a ? d : a + b * (1 - Math.exp((a - d) / b)); };
/** Quanto o corpo ainda gira até a pata pousar: um giro depressa nunca dura muito. */
const VOLTA = (a: number) => 0.6 * tanh(a / 0.6);
const ANTES = new Float32Array(NP * 3), NC3 = new Float64Array(12), RUMO0: Rumo = { x: 0, z: 0, f: 0, v: 0, t: 0, at: () => 0, modo: "montado", medo: 0, golpe: 0, carga: false };
const mist = (W: number[], A: number[]) => W[0] * A[0] + W[1] * A[1] + W[2] * A[2] + W[3] * A[3] + W[4] * A[4], AF = (W: number[]) => mist(W, AFUNDA);
/** Dobra do jarrete para cada dobra da soldra, em radianos: quase juntos, com uma folga no meio do curso. */
const JAR = (s: number, joga: number) => { const g = s / G, x = g - 63; return max(5, 32 + 0.85 * x + 0.0075 * x * x + joga * 7 * lim((g - 15) / 40, 0, 1) * lim((112 - g) / 30, 0, 1)) * G; };
