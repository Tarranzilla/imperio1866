// Pessoa C. Arrastar, pôr na padiola, levar e deitar na esteira, sem salto: onde cada um dos três aparece, e a padiola.
// A simulação põe o ferido na padiola, na esteira e atrás de quem o puxa de um passo para o outro. Aqui os homens vão a pé até ele, abaixam-se, erguem juntos e
// recuperam o atraso andando. Vale por viagem (os dois padioleiros e aquele ferido), e não por equipe: ela já pode ter outro caído quando o desenho ainda deita este.
import { angDiff, clamp } from "../sim/rng.ts"; import { NC, ND, NW } from "../sim/terrain.ts"; import { J } from "./ragdoll.ts"; import { assenta, freia, guarda, mistura, peito, suave, type Guardado } from "./mistura.ts"; import { Vivo } from "./vivo.ts";
import type { Cargas, Derruba, Lugar, Meios, Onde, Padiola, Quadro, Rag, Soldier, Team } from "./reacoes-tipos.ts"; import type { Side } from "../sim/types.ts";

const { sin, cos, hypot: hyp, min, max, abs, atan2, sqrt, exp, PI, acos } = Math;
type P3 = [number, number, number];
/** Meia padiola, de punho a punho; o que falta do punho ao homem da frente, que o segura atrás de si, e ao de trás; meia largura; altura no chão e na mão. */
const PUNHO = 1.15, FRENTE = 0.07, TRAS = 0.22, VARAL = 0.29, CHAO = 0.095, MAO = 0.82, LADO = 0.64;
/** Quem é levado, leva ou arrasta sobe e desce de um corpo caído a no máximo isto, em m/s: a mão dele e o outro vão juntos. */ export const SOBE = 1.4;
const BRACO = 0.55, OMBRO = 0.47; // nas medidas da pose
const VIRA = 1.35, PASSO = 1 / 30, PERTO = 45, LARGA = 60; // segundos de quem é virado de costas; conta mais longa; até onde há corpo solto, no arrasto e na queda

/** Quanto do passo o pé já fez: sai e chega parado, e no meio vai sempre à mesma velocidade, para não chicotear. */
const passo = (u: number) => (u < 0.22 ? (u * u) / 0.3432 : u > 0.78 ? 1 - ((1 - u) * (1 - u)) / 0.3432 : (u - 0.11) / 0.78);
/** Um homem que a carga leva: anda até onde lhe dizem, com os pés plantados no mundo, para qualquer lado. */
class Homem {
  readonly s: Soldier; readonly k: number; x: number; z: number; f: number; vx: number; vz: number; readonly L: Lugar = { x: 0, z: 0, f: 0, v: 0, y: 0, arfa: null, lado: null }; readonly pes = new Float32Array(6);
  /** O que faz: leva a padiola (vazia ou cheia), puxa pela gola, trata, ou o que a simulação mandar. */ faz: "leva" | "cheia" | "puxa" | "trata" | "seu" = "leva"; /** 0 em pé, 1 agachado. */ baixo = 0; /** Quanto as mãos estão na carga, e onde ela está, no mundo. */ pega = 0; readonly mao = new Float64Array(6);
  /** Medida da passada, da comum. */ passada = 1; /** Onde ficam os pés parados: para a frente e para cima, um e outro. */ readonly base = [0.05, 0, -0.05, 0]; /** Rota que ainda vai pisar. */ readonly rota: number[] = []; chegou = false; puxao = 0; /** Quanto os pés se afastam, para os lados. */ abre = 0.11; /** O que falta para o lugar exato, ao assumir a padiola. */ ox = 0; oz = 0; /** Quadril e tronco do último quadro. */ py = NaN; l = 0; /** Chão da ponta da padiola que ele leva. */ solo = 0; /** De frente (1) ou de costas (-1) para o rumo da padiola; 0, ainda não a pegou. */ vara = 0; /** Já morto no quadro passado. */ morto = false;
  readonly p = new Float64Array(6); /** Pé que está no ar, ou -1. */ get solta() { return this.u < 0 ? -1 : this.e; }
  private de = new Float64Array(6); private vai1 = new Float64Array(2); private u = -1; private e = 0; private T = 0.3; private pausa = 0; private n = 0; private meio = 0.4;
  constructor(s: Soldier, m: Meios, o: Onde, q: Float32Array) {
    this.s = s; this.k = m.medida(s.id) || 1.1; this.x = o.x; this.z = o.z; this.f = o.f; this.vx = sin(o.f) * o.v; this.vz = cos(o.f) * o.v; const c = cos(o.f), n = sin(o.f); for (let e = 0; e < 2; e++) { const a = (e ? 0.11 : -0.11) * this.k, b = q[4 + e * 2] * this.k, X = o.x + a * c + b * n, Z = o.z - a * n + b * c; this.p[e * 3] = X; this.p[e * 3 + 1] = m.chao(X, Z) + q[5 + e * 2] * this.k; this.p[e * 3 + 2] = Z; }
  }
  /** Pé do joelho que vai ao chão, e quanto o calcanhar dele já subiu; recuo: onde o quadril assenta, ajoelhado, atrás dos punhos da padiola. */ joelho = -1; calcanhar = 0; /** Quanto está mais alto por pisar num corpo caído, como `Soldiers` o sobe. */ monte = 0; recuo = -0.22;
  /** Um joelho no chão e o outro pé à frente, para descer e erguer peso; andando, os pés voltam ao comum. */
  ajoelha(dt: number, cabo: number) {
    this.recuo += (clamp((this.vara || 1) * cabo - 0.3, -0.34, -0.06) - this.recuo) * (1 - exp(-6 * dt));
    const on = this.baixo > 0.02 && (this.v < 0.18 || this.baixo > 0.6) && (this.faz === "leva" || this.faz === "cheia"), e = this.s.id & 1, b = this.base; b[e * 2] = on ? this.recuo + 0.33 : e ? -0.05 : 0.05; b[2 - e * 2] = on ? this.recuo - 0.14 : e ? 0.05 : -0.05; b[1] = b[3] = 0; this.joelho = 1 - e; this.calcanhar += ((on ? 0.07 * suave(this.baixo) : 0) - this.calcanhar) * (1 - exp(-12 * dt));
  }
  get v() { return hyp(this.vx, this.vz); }
  /** Como em `Meios.fase`: o corpo desce quando os pés estão abertos. */ get fase() { return (this.n + this.anda) * PI + PI / 2; }
  /** Quanto já fez do passo de agora. */ get anda() { return this.u < 0 ? 0.9 + 0.1 * (1 - this.pausa / this.meio) : this.u * 0.9; }
  /** Vai a um ponto e, se `para`, chega parado. Devolve quanto falta. */
  vai(x: number, z: number, vm: number, ac: number, dt: number, para = true) { const dx = x - this.x, dz = z - this.z, d = hyp(dx, dz), v = min(vm, para ? sqrt(5 * d) : vm, d / dt), l = d > 1e-5 ? v / d : 0; this.quer(dx * l, dz * l, ac, dt); return hyp(x - this.x, z - this.z); }
  quer(vx: number, vz: number, ac: number, dt: number) { const a = vx - this.vx, b = vz - this.vz, e = hyp(a, b), w = e > ac * dt ? (ac * dt) / e : 1; this.vx += a * w; this.vz += b * w; this.x += this.vx * dt; this.z += this.vz * dt; }
  /** Vira-se para o rumo `f`, a no máximo `W` rad/s. Devolve quanto falta. */
  vira(f: number, W: number, dt: number) { this.f += clamp(angDiff(this.f, f) * (1 - exp(-9 * dt)), -W * dt, W * dt); return abs(angDiff(this.f, f)); }
  /** Posto num lugar por outra conta: a velocidade sai do que andou. */
  poe(x: number, z: number, dt: number) { const w = 1 - exp(-20 * dt); this.vx += ((x - this.x) / dt - this.vx) * w; this.vz += ((z - this.z) / dt - this.vz) * w; this.x = x; this.z = z; }
  /** Um pé de cada vez: o de trás sai, passa por cima e pousa adiante; o outro não se mexe do chão. Parado, só ajeita o que ficou longe do lugar. */
  pisa(dt: number, chao: Meios["chao"]) {
    const { p, de, k, base, vx, vz } = this, v = this.v, c = cos(this.f), n = sin(this.f), g0 = v > 0.4 ? abs(chao(this.x + (vx / v) * 0.6, this.z + (vz / v) * 0.6) - chao(this.x - (vx / v) * 0.6, this.z - (vz / v) * 0.6)) / 1.2 : 0, P = (1 / (1 + 1.3 * min(g0, 1))) * min(0.62 * v, 0.3 + 0.27 * v, this.faz === "cheia" ? 0.92 : 1.25) * this.passada, Th = v > 0.05 ? P / v : 0.5, mv = v > 0.18, ux = mv ? vx / v : 0, uz = mv ? vz / v : 0, a = this.abre * k, X = (e: number) => this.x + (e ? a : -a) * c + base[e * 2] * k * n, Z = (e: number) => this.z - (e ? a : -a) * n + base[e * 2] * k * c;
    for (let r = dt, g = 0; r > 1e-6 && g < 8; g++) {
      if (this.u < 0) {
        if (mv && this.pausa > 0) { this.pausa = min(this.pausa, max(0.02, 0.12 * Th)); const q = min(this.pausa, r); this.pausa -= q; r -= q; if (r <= 1e-6) break; }
        let e = -1, m = mv ? -0.02 : 0.06; for (let j = 0; j < 2; j++) { const dx = X(j) - p[j * 3], dz = Z(j) - p[j * 3 + 2], d = mv ? dx * ux + dz * uz + max(0, abs(dx * uz - dz * ux) - 0.15) * 1.5 : hyp(dx, dz); if (d > m) { m = d; e = j; } } if (e < 0) break;
        this.e = e; this.u = 0; this.T = mv ? clamp(0.9 * Th, 0.2, 0.5) : 0.34; for (let i = 0; i < 3; i++) de[e * 3 + i] = p[e * 3 + i];
      }
      if (mv) { const o = (1 - this.e) * 3, falta = 1 - this.u, t0 = (this.x - p[o]) * ux + (this.z - p[o + 2]) * uz, tras = t0 + max(0, abs((this.x - p[o]) * uz - (this.z - p[o + 2]) * ux) - 0.25); this.T = max(0.15, min(this.T, clamp(0.9 * Th, 0.2, 0.5), max(0.03, 0.42 * k - tras) / v / max(0.05, falta))); } /* apressou-se: o passo também, antes que o pé de trás fique longe demais */ const e = this.e, i = e * 3, q = min(r, (1 - this.u) * this.T); this.u += q / this.T; r -= q; const t = (1 - this.u) * this.T, l = mv ? (v * (2 * Th - this.T)) / 2 : 0, w = mv ? passo(this.u) : suave(this.u), D = this.vai1; if (this.u - q / this.T < 0.6) { D[0] = X(e) + vx * t + ux * l; D[1] = Z(e) + vz * t + uz * l; } p[i] = de[i] + (D[0] - de[i]) * w; p[i + 2] = de[i + 2] + (D[1] - de[i + 2]) * w; // perto do chão já não muda de lugar
      p[i + 1] = chao(p[i], p[i + 2]) + base[e * 2 + 1] * k * w + (0.06 + 0.02 * min(v, 3)) * k * sin(PI * min(1, this.u));
      if (this.u > 1 - 1e-6) { this.u = -1; this.n++; this.meio = max(0.02, mv ? Th - this.T : 0.05); this.pausa = this.meio; }
    }
  }
}

/** Um ferido que a carga leva. `sup`: já na pose de quem vai de costas; `ergue`: tronco erguido pela gola, em radianos do prumo, 0 se não. */
class Ferido {
  readonly s: Soldier; x: number; z: number; f: number; y = 0; vy = 0; arfa: number | null = null; /** Altura no último quadro da emenda. */ y0 = 0; /** Ajeitado no chão, à espera de que o peguem. */ espera = false; sup = false; ergue = 0; readonly L: Lugar = { x: 0, z: 0, f: 0, v: 0, y: 0, arfa: null, lado: null };
  /** Corpo por cima da pose: solto na física, ou voltando a ela em `dur` segundos. */ g: Vivo | null = null; solto = false; de: Guardado | null = null; u = 1; dur = 1; sobe = 0; readonly antes = new Float32Array(54);
  /** Quem manda nele; nulo, só termina de voltar à pose e é deixado ali. */ dono: Dupla | Puxada | "leito" | "rasteja" | null = null; cai = false; bruco: boolean; morto = false; /** Preso à mão, sem demora. */ firme = false; /** Vinha de pé ou ajoelhado: a pose de que é baixado e quanto já desceu; `ult`: a do último quadro. */ pose: Float32Array | null = null; readonly ult = new Float32Array(21); desce = 1;
  constructor(s: Soldier, o: Onde) { this.s = s; this.x = o.x; this.z = o.z; this.f = o.f; this.bruco = s.crawl; }
  /** Para que lado está a cabeça. */ get cabeca() { return this.bruco && !this.sup ? this.f : this.f + PI; }
}

/** Quem foi solto há pouco: o que falta aos pés, `u` de 0 a 1. */ interface Larga { p: Float32Array; u: number; novo: boolean }
type Fase = "vem" | "pega" | "ergue" | "leva" | "baixa" | "solta" | "sai" | "caida";
/** Uma viagem: `p` vai à frente e `q` atrás; `x`, `z`, `f`: centro e rumo da padiola depois de posta; `cab`: 1 se a cabeça vai na frente; `sl`: de que lado do ferido a põem; `bp`, `bq`: quanto cada ponta já desceu. */
interface Dupla { t: Team; w: Soldier | null; a: Homem; b: Homem; p: Homem; q: Homem; fase: Fase; u: number; F: Ferido | null; x: number; z: number; f: number; v: number; gira: number; cab: number; sl: number; bp: number; bq: number; yp: number; yq: number; rota: number[]; ux: number; uz: number; vs: number; fim: boolean; certo: boolean; pad: Padiola; som: number; /** Mudou de pontas agora mesmo; e o que falta para a padiola chegar ao lugar novo. */ trocou: boolean; sx: number; sz: number; /** Quanto a inclinação encurta a padiola: muda aos poucos, senão no barranco os dois se corrigem sem parar e tremem. */ co: number }
/** Um camarada que acode um ferido: chega pela cabeça, puxa pela gola e trata ao lado. */
interface Puxada { h: Homem; w: Soldier; F: Ferido | null; fase: "chega" | "pega" | "puxa" | "pousa" | "trata"; u: number; alto: number; lado: number; tx: number; tz: number; tf: number }

const T21 = new Float32Array(21), G: [P3, P3] = [[0, 0, 0], [0, 0, 0]], A3: P3 = [0, 0, 0];

export class Carga implements Cargas {
  protected m: Meios; protected chao: Derruba;
  private homens = new Map<number, Homem>(); private feridos = new Map<number, Ferido>(); private duplas = new Map<Team, Dupla>(); private puxadas = new Map<number, Puxada>(); private molde: Vivo | null = null; /** Quem já está em tratamento. */ private deitados = new Set<number>(); private para: Guardado | undefined;
  private larga1 = new Map<number, Larga>(); private pe6 = new Float32Array(6);
  constructor(m: Meios, chao: Derruba) { this.m = m; this.chao = chao; }
  get corpos() { let n = 0; for (const F of this.feridos.values()) if (F.g && F.solto) n++; return n; }

  comeca(q: Quadro) {
    const { S, dt } = q; if (!dt) return; const n = max(1, Math.ceil(dt / PASSO - 1e-6)), h = dt / n;
    for (const [i, Z] of this.larga1) if ((Z.u += dt / 0.3) >= 1 || this.homens.has(i)) this.larga1.delete(i);
    for (const s of S.men) if (s.help && s.st === "ok" && s.act !== "ampara" /* esse é de `amparo.ts` */ && !this.puxadas.has(s.id) && !this.homens.has(s.id)) this.acode(s);
    for (const M of [this.homens, this.feridos] as Map<number, Homem | Ferido>[]) for (const [i, H] of M) if (H.s.st === "dead") { if (H.morto) M.delete(i); H.morto = true; } // `Soldiers` tira o corpo dele do último desenho, neste quadro
    for (const P of this.puxadas.values()) this.puxada(P, h, n, q);
    for (const M of S.med) { for (const t of M.teams) { const d = this.duplas.get(t); if (d) this.dupla(d, h, n, q); else if (t.w && (t.st === "go" || t.st === "load") && this.perto(t, t.w)) this.viagem(t); } for (const w of M.beds) if (w) this.naCama(w); for (const p of M.postos.L) for (const w of p.camas) if (w) this.naCama(w); }
    for (const i of this.deitados) if (S.men[i].st !== "evac") this.deitados.delete(i);
    for (const F of this.feridos.values()) this.ferido(F, dt);
    for (const H of this.homens.values()) { const L = H.L; L.x = H.x; L.z = H.z; L.f = H.f; L.v = H.v; const reto = H.faz === "cheia" || H.faz === "puxa", w = exp(-5 * dt); L.lado = reto ? (L.lado ?? this.tomba(H.x, H.z, H.f, 0.4) * 0.35) * w : null; L.arfa = reto ? (L.arfa ?? this.ladeira(H) * 0.35) * w : null; } /* com a carga nas mãos, ele se endireita no barranco */ for (const F of this.feridos.values()) { const L = F.L; L.x = F.x; L.z = F.z; L.f = F.f; L.y = F.y; L.arfa = F.arfa; L.lado = F.arfa === null ? null : this.tomba(F.x, F.z, F.f, 0.4) * (1 - suave(F.y / 0.09)); }
  }

  // ---------- quem entra e quem sai ----------
  private homem(s: Soldier): Homem | null { const e = this.homens.get(s.id); if (e) return e; const o = this.m.onde(s.id); if (!o || s.st !== "ok" || this.m.noCavalo(s.id) || this.chao.ocupa(s.id)) return null; const H = new Homem(s, this.m, o, this.m.pose(s.id, T21)); this.homens.set(s.id, H); return H; }
  /** Solta o homem: ele segue dali para o seu lugar. */
  private deixa(H: Homem) {
    if (this.homens.get(H.s.id) !== H || H.s.st === "dead") return; this.homens.delete(H.s.id); if (H.s.st === "down") { if (!this.chao.pede({ s: H.s, jeito: "larga", dx: 0, dz: 0, f: 0, d: 0, ferido: true })) this.m.ficha(H.s.id, H.x, H.z, H.f, 0.4); return; } // atingido enquanto acudia: cai dali mesmo
    this.larga1.set(H.s.id, { p: H.pes.slice(), u: 0, novo: true }); if (H.s.st === "ok" || H.s.st === "rout" || H.s.st === "sur") this.m.ficha(H.s.id, H.x, H.z, H.f, 0); // o que se rende também parte dali
  }
  private toma(w: Soldier, dono: Ferido["dono"]): Ferido | null {
    let F = this.feridos.get(w.id); if (!F) { const o = this.m.onde(w.id); if (!o) return null; F = new Ferido(w, o); const g = this.chao.cede(w.id); if (g) { F.g = g; F.x = g.p[0]; F.z = g.p[2]; this.deitado(F, g); this.mescla(F, 0.9, 0); } else this.m.pose(w.id, F.ult); const deitado = !F.g && this.seco(F) && this.assentado(w.id); this.feridos.set(w.id, F); if (deitado) { const g = new Vivo(this.m.medida(w.id) || 1.1, false); this.m.juntas(w, g); F.g = g; F.espera = true; F.antes.set(g.p); } /* o corpo estava ajeitado no chão: fica como está até alguém mexer nele */ else if (!F.g && this.caindo(w.id)) this.mescla(F, 1.15, 0); /* acaba de ser atingido: termina de cair */ } F.dono = dono; F.cai = false; return F;
  }
  /** Rumo e lado do ferido tirados do corpo solto. */
  private deitado(F: Ferido, g: Rag) { const p = g.p, a = atan2(p[J.neck * 3] - p[0], p[J.neck * 3 + 2] - p[2]); F.bruco = F.s.crawl; F.f = F.bruco && !F.sup ? a : a + PI; }
  /** Leva o ferido, do corpo que está desenhado agora à pose que lhe cabe, girando pelo tronco. */
  private mescla(F: Ferido, dur: number, sobe: number) {
    const i = F.s.id; let g = F.g; if (!g || !F.solto) { const era = g; g = new Vivo(this.m.medida(i) || 1.1, false); if (era) g.p.set(era.p); else this.m.juntas(F.s, g); } g.soltaPontos(); F.g = g; F.solto = false; F.de = guarda(g.p); F.antes.set(g.p); F.u = 0; F.dur = dur; F.sobe = sobe; F.y0 = F.y; F.espera = false;
    this.m.assume(i, this.posa(F, this.m.alvo(F.s, F.sup ? DEITADO : undefined)));
  }
  /** O chão que se vê é o da simulação: não é água por cima de uma trincheira. */
  private seco(F: Ferido) { return this.m.chao(F.x, F.z) - this.m.S.ter.at(F.x, F.z) < 0.25; }
  private solta(F: Ferido) { this.feridos.delete(F.s.id); if (F.s.st === "down" || F.s.st === "ok" || F.s.st === "evac" || F.s.st === "sur") this.m.ficha(F.s.id, F.x, F.z, F.f, 0.4); }
  /** Ninguém o segura: quem vem acudi-lo ainda está a caminho. */
  private so(s: Soldier) { const h = s.helper; return !h || (h.act !== "drag" && h.act !== "treat" && h.act !== "ampara"); }
  /** O ferido por conta própria: cai de onde o largaram, acaba de voltar à pose, fica na esteira ou se arrasta até ela. */
  private ferido(F: Ferido, dt: number) {
    const s = F.s, i = s.id; if (s.st === "dead") return; if (F.dono === "leito") { if (s.st !== "evac" && !(s.st === "gone" && this.m.visto(i) > 0.02)) this.solta(F); return; }
    if (F.dono === "rasteja") {
      if (s.st !== "evac" && !(s.st === "down" && s.crawl && !s.anda && this.so(s) && s.lift < 0.05)) return this.solta(F); if (s.st === "down" && hyp(s.x - F.x, s.z - F.z) < 0.3) return this.solta(F); const dx = s.x - F.x, dz = s.z - F.z, d = hyp(dx, dz), v = min((0.3 + 0.7 * abs(sin(this.m.S.t * 2.6 + s.seed * 40))) * 1.05, d / dt), fim = s.st === "down" ? s.face : cos(F.f) >= 0 ? 0 : PI, W = 1.1 * dt; if (d > 0.7) { F.f += clamp(angDiff(F.f, atan2(dx, dz)), -W, W); const c = max(0, cos(angDiff(F.f, atan2(dx, dz)))); F.x += sin(F.f) * v * c * dt; F.z += cos(F.f) * v * c * dt; } else { F.f += clamp(angDiff(F.f, fim), -W, W); F.x += (dx / (d || 1)) * v * dt * 0.8; F.z += (dz / (d || 1)) * v * dt * 0.8; } return;
    }
    if (F.dono) return; if (s.st !== "down") return this.solta(F); if (F.pose) return; // ainda está sendo baixado
    if (F.cai) { F.vy -= 9.81 * dt; F.y += F.vy * dt; if (F.arfa !== null) F.arfa *= exp(-6 * dt); if (F.y > 0) return; F.y = 0; F.cai = false; F.arfa = null; this.revira(F); }
    if (F.g && F.solto) { F.g.forca = 0.12; this.fisica(F, dt); F.u += dt; if (F.u > 0.35) { this.deitado(F, F.g); this.revira(F); } } else if (!F.g) { if (s.anda) return this.solta(F); /* vai a pé: a ficha o acompanha */ const dx = s.x - F.x, dz = s.z - F.z, d = hyp(dx, dz), v = min(d / dt, 1.1), a = angDiff(F.f, s.face); if (s.crawl && this.so(s) && d > 0.6 && d < 9 && s.x === s.px && s.z === s.pz) { F.dono = "rasteja"; F.bruco = true; return; } if (!s.crawl || s.helper || (s.x === s.px && s.z === s.pz) || d > 4 || (d < 0.4 && abs(a) < 0.3)) return this.solta(F); F.f += clamp(a, -1.5 * dt, 1.5 * dt); if (abs(a) < 1) { F.x += (dx / (d || 1)) * v * dt; F.z += (dz / (d || 1)) * v * dt; } }
  }
  /** Da pose de quem é levado de costas à que a simulação lhe dá no chão. */
  private revira(F: Ferido) { const c = F.sup || F.g ? F.g && F.solto ? peito(F.g.p) > 0 : F.sup : !F.s.crawl, gira = c === F.s.crawl; if (F.sup && F.s.crawl) F.f += PI; F.sup = false; F.ergue = 0; F.arfa = null; F.bruco = F.s.crawl; this.mescla(F, gira ? 1.7 : 0.9, gira ? 0.1 : 0); }
  /** Chegou à esteira por si, arrastando-se: a simulação o deita de longe, o desenho faz o resto do caminho e fica de bruços. */
  /** O corpo dele está assentado no chão por `apoio.ts`. */ assentado: (i: number) => boolean = () => false; /** Atingido agora mesmo, ainda a caminho do chão. */ caindo: (i: number) => boolean = () => false;
  aPe: (i: number) => boolean = () => false; /* veio andando: quem o deita é `amparo.ts` */
  /** Acaba de se deitar, no hospital ou num posto avançado. */
  private naCama(w: Soldier) { if (w.st !== "evac" || this.deitados.has(w.id)) return; this.deitados.add(w.id); if (!this.feridos.has(w.id) && !this.aPe(w.id)) this.chegou(w); }
  private chegou(w: Soldier) { const o = this.m.onde(w.id); if (!o || o.y - this.m.S.ter.at(o.x, o.z) > 0.3 || hyp(o.x - w.x, o.z - w.z) < 0.4 || hyp(o.x - w.x, o.z - w.z) > 16) return; const F = this.toma(w, "rasteja"); if (F) { F.bruco = true; F.g = null; } }

  // ---------- o camarada ----------
  private acode(s: Soldier) {
    const w = s.help!, o = this.m.onde(w.id); if (!o || w.st !== "down" || w.lift > 0.05 || this.duplaDe(w)) return; const x = o.x, z = o.z, p = this.m.onde(s.id); if (!p || (hyp(p.x - x, p.z - z) > 4.5 && s.act !== "drag" && s.act !== "treat")) return;
    const H = this.homem(s); if (H) this.puxadas.set(s.id, { h: H, w, F: null, fase: "chega", u: 0, alto: 0, lado: 0, tx: 0, tz: 0, tf: 0 });
  }
  private duplaDe(w: Soldier) { for (const d of this.duplas.values()) if (d.w === w && d.fase !== "vem" && d.fase !== "sai") return d; return null; }
  /** Onde o ferido está, e para onde aponta a cabeça dele. */
  private jaz(w: Soldier) { const F = this.feridos.get(w.id); if (F) return { x: F.x, z: F.z, f: F.cabeca }; const o = this.m.onde(w.id); return o ? { x: o.x, z: o.z, f: w.crawl ? o.f : o.f + PI } : { x: w.x, z: w.z, f: w.crawl ? w.face : w.face + PI }; }
  private puxada(P: Puxada, dt: number, n: number, q: Quadro) {
    const { h: H, w } = P, s = H.s, larga = () => { this.puxadas.delete(s.id); this.deixa(H); if (P.F?.dono === P) { P.F.dono = null; P.F.u = 0; if (!P.F.solto) this.revira(P.F); else P.F.g!.soltaPontos(); } };
    if (this.homens.get(s.id) !== H || s.st !== "ok" || s.act === "ampara" || w.st !== "down" || (s.help !== w && P.fase !== "pousa") || (P.fase !== "trata" && w.lift > 0.05) || (P.F && this.feridos.get(w.id) !== P.F && P.fase !== "trata")) return larga();
    if (P.fase === "chega" && s.act !== "drag" && s.act !== "treat" && hyp(s.x - w.x, s.z - w.z) > 6) return larga(); // chamado para outra coisa
    for (let e = 0; e < n && this.puxadas.get(s.id) === P; e++) this.puxadaPasso(P, dt, q); if (P.F?.g && P.F.solto && P.F.dono === P) { this.fisica(P.F, dt * n, P); this.deitado(P.F, P.F.g); P.F.x = P.F.g.p[0]; P.F.z = P.F.g.p[2]; }
    if (P.fase === "puxa" || P.fase === "pega" || P.fase === "pousa") this.gola(P, dt * n);
  }
  private puxadaPasso(P: Puxada, dt: number, q: Quadro) {
    const { h: H, w } = P, s = H.s, m = this.m, J0 = this.jaz(w), hx = sin(J0.f), hz = cos(J0.f), k = H.k; P.u += dt; H.passada = 1; H.abre = P.fase === "puxa" || P.fase === "pega" || P.fase === "pousa" ? 0.18 : 0.11; H.pega = clamp(H.pega + (P.fase === "puxa" || P.fase === "pega" || (P.fase === "pousa" && P.alto > 0.05) ? 5 : -5) * dt, 0, 1);
    if (P.fase === "chega") {
      if (s.act === "treat") { if (P.F) { P.F.dono = null; if (P.F.espera) { P.F.g = null; P.F.espera = false; } if (!P.F.g && !P.F.pose) this.solta(P.F); P.F = null; } this.aoLado(P, J0); return; } if (s.act === "drag" && !P.F && (!this.chao.ocupa(w.id) || P.u > 1.6)) { P.F = this.toma(w, P); if (P.F?.g && P.F.solto) { this.deitado(P.F, P.F.g); this.revira(P.F); } /* mal o tinha pousado */ } H.faz = H.v > 0.6 ? "seu" : "puxa"; // a simulação já o puxa; o desenho espera a mão chegar à gola
      const U = 0.56 * k + 0.5 * k, u = (H.x - J0.x) * hx + (H.z - J0.z) * hz, v = (H.x - J0.x) * hz - (H.z - J0.z) * hx, L = this.rota(u, v, U, 0, v < 0 ? -1 : 1), d = H.vai(J0.x + hx * L[0] + hz * L[1], J0.z + hz * L[0] - hx * L[1], s.act === "drag" ? 2.6 : max(2.4, s.v + 0.4), 7, dt, L[2] > 0), falta = hyp(J0.x + hx * U - H.x, J0.z + hz * U - H.z);
      H.vira(falta < 1 || H.v < 0.4 ? J0.f + PI : atan2(H.vx, H.vz), 5, dt); if (d < 0.12 && falta < 0.15 && P.F && (!P.F.g || P.F.espera)) { P.fase = "pega"; P.u = 0; P.alto = 0; this.arma(P, q); if (P.F.espera) this.mescla(P.F, 0.55, 0); }
    } else if (P.fase === "pega") { H.faz = "puxa"; H.quer(0, 0, 8, dt); H.vira(J0.f + PI, 4, dt); P.alto = suave((P.u - 0.18) / 0.44); if (P.u >= 0.62) { P.fase = "puxa"; P.u = 0; } }
    else if (P.fase === "puxa") {
      H.faz = "puxa"; H.passada = 0.74; P.alto = 1; const dx = s.x - H.x, dz = s.z - H.z, d = hyp(dx, dz), fica = s.act !== "drag"; let a = angDiff(J0.f, atan2(dx, dz)); a = clamp(a, -1.25, 1.25); // de costas para o caminho: dá a volta no corpo em vez de passar por cima dele
      const v = d < 0.06 ? 0 : min(1.95, (fica ? 0.5 : s.v) + d * 0.7, sqrt(3 * d)); H.quer(sin(J0.f + a) * v, cos(J0.f + a) * v, 2.6, dt); H.vira(atan2(J0.x - H.x, J0.z - H.z), 3.2, dt); if (fica && (d < 0.2 || (P.u > 0.6 && H.v < 0.25) || abs(a) > 1.2)) { P.fase = "pousa"; P.u = 0; } if (!fica) P.u = 0;
    } else if (P.fase === "pousa") { H.faz = "puxa"; H.quer(0, 0, 6, dt); P.alto = 1 - suave(P.u / 0.5); if (P.u > 0.62) { const F = P.F!; F.dono = null; F.u = 0; if (F.solto) F.g!.soltaPontos(); else this.revira(F); P.F = null; if (s.help !== w) { this.puxadas.delete(s.id); this.deixa(H); return; } this.aoLado(P, J0); } }
    else if (s.act === "drag") { P.fase = "chega"; P.u = 0; P.F = null; H.baixo = 0; H.base.splice(0, 4, 0.05, 0, -0.05, 0); } // o fogo chegou perto: torna a pegá-lo pela gola
    else { // dá a volta no corpo até o lado que escolheu
      const v = hyp(P.tx - H.x, P.tz - H.z), dx = H.x - J0.x, dz = H.z - J0.z, L = this.rota(dx * hx + dz * hz, dx * hz - dz * hx, 0.22, 0.66 * P.lado, P.lado); H.faz = v < 0.3 ? "trata" : "seu"; H.baixo = clamp(H.baixo + (v < 0.2 ? dt / 0.6 : -dt * 3), 0, 1); if (L[2] > 0) { if (v > 0.02) H.vai(P.tx, P.tz, 1.6, 5, dt); else H.quer(0, 0, 6, dt); } else H.vai(J0.x + hx * L[0] + hz * L[1], J0.z + hz * L[0] - hx * L[1], 2.4, 6, dt, false); H.vira(P.tf, 4, dt); if (v < 0.3) H.base.splice(0, 4, m.livre(s) ? -0.36 : 0.2, m.livre(s) ? 0.07 : 0, m.livre(s) ? 0.2 : -0.36, m.livre(s) ? 0 : 0.07); }
    if (P.fase === "puxa" || P.fase === "pega") H.base.splice(0, 4, 0.16, 0, 0.02, 0); H.pisa(dt, m.chao); const g = H.anda, t = P.fase === "puxa" ? min(1, H.v / 0.7) : 0; H.puxao = t * (g < 0.42 ? suave(g / 0.42) : 1 - suave((g - 0.42) / 0.58));
  }
  /** Ajoelha ao lado do ferido, à altura da barriga, do lado em que já está. */
  private aoLado(P: Puxada, j: { x: number; z: number; f: number }) { const H = P.h, hx = sin(j.f), hz = cos(j.f), v = (H.x - j.x) * hz - (H.z - j.z) * hx; P.fase = "trata"; P.lado = v < 0 ? -1 : 1; for (const t of this.m.S.med[P.w.side].teams) if (t.w === P.w) { const d = this.duplas.get(t), l = (t.a.x - j.x) * hz - (t.a.z - j.z) * hx; if (d?.w === P.w && d.sl) P.lado = -d.sl * d.cab; else if (t.st === "go" && abs(l) > 1) P.lado = l < 0 ? 1 : -1; } /* a padiola vem pelo outro lado */ const l = 0.66 * P.lado, a = 0.22; P.tx = j.x + hx * a + hz * l; P.tz = j.z + hz * a - hx * l; P.tf = atan2(-hz * l, hx * l); P.u = 0; }
  /** A mão na gola; sem física, é ela que diz onde o corpo está. */
  private gola(P: Puxada, dt: number) {
    const H = P.h, F = P.F; if (!F) return; const k = H.k, fx = sin(H.f), fz = cos(H.f), r = 0.5 * k - 0.055 * H.puxao; let x = H.x + fx * r, z = H.z + fz * r; const chao = max(this.m.chao(H.x, H.z), this.m.chao(x, z)), y = chao + 0.17 + (0.29 + 0.03 * H.puxao) * P.alto;
    if (F.g && F.solto) { const p = F.g.p, e = J.neck * 3; x = p[e]; z = p[e + 2]; this.maos(H, x, p[e + 1], z); return; }
    const K = this.m.medida(F.s.id) || 1.1, w = suave(P.fase === "pega" ? P.u / 0.62 : 1), l = acos(clamp((y - this.m.chao(F.x, F.z)) / K - 0.13, 0.04, 0.5) / 0.56), era = F.ergue || 1.5; F.ergue = era + clamp(1.5 + (l - 1.5) * w - era, -1.9 * dt, 1.9 * dt); { const a = this.ladeira(F) * (1 - w), b = F.arfa ?? a; F.arfa = b + clamp(a - b, -0.9 * dt, 0.9 * dt); } F.firme = P.fase !== "pega";
    const R = 0.56 * K * sin(F.ergue); let dx = x - F.x, dz = z - F.z; const d = hyp(dx, dz) || 1; dx /= d; dz /= d; F.f += clamp(angDiff(F.f, atan2(dx, dz) + (F.bruco && !F.sup ? 0 : PI)) * w, -2.8 * dt, 2.8 * dt); F.x += (x - sin(F.cabeca) * R - F.x) * w; F.z += (z - cos(F.cabeca) * R - F.z) * w; const era1 = this.m.monte(F.s.id), piso = this.m.piso(F.x, F.z), sobe = era1 + clamp((min(0.32, this.m.pile.over(F.x, F.z, piso)) - era1) * (1 - exp(-9 * dt)), -SOBE * dt, SOBE * dt); /* por cima de outro corpo, como `Soldiers` o sobe */ this.maos(H, x, piso + sobe + K * (0.13 + 0.56 * cos(F.ergue)), z); // o quadril vai atrás do pescoço, como um reboque
  }
  private maos(H: Homem, x: number, y: number, z: number) { const c = cos(H.f) * 0.042, n = -sin(H.f) * 0.042; for (let e = 0; e < 2; e++) { const d = e ? 1 : -1; H.mao[e * 3] = x + c * d; H.mao[e * 3 + 1] = y + 0.012; H.mao[e * 3 + 2] = z + n * d; } }
  /** Perto da câmera e com vaga, o corpo puxado é o da física. */
  private arma(P: Puxada, q: Quadro) {
    const F = P.F!, i = F.s.id; if (F.solto || q.vagas < 1 || q.passos > 20 || this.m.dist(i) > PERTO) return; q.vagas--; let g = F.g; if (!g) { g = new Vivo(this.m.medida(i) || 1.1, false); this.m.juntas(F.s, g); g.arruma(2); } F.g = g; F.solto = true; F.espera = false; F.u = 0; g.forca = 0.12; g.age = 0; const e = J.neck * 3; P.tx = g.p[e]; P.tz = g.p[e + 2]; P.tf = g.p[e + 1]; P.lado = P.alto;
  }
  /** Anda o corpo solto, preso pela gola se alguém o puxa. */
  private fisica(F: Ferido, dt: number, P?: Puxada) {
    const g = F.g!, m = this.m, n = dt > 10.01 / 60 ? 2 : 1; if (P) { const H = P.h, k = H.k, r = 0.5 * k - 0.055 * H.puxao, x = H.x + sin(H.f) * r, z = H.z + cos(H.f) * r, y = max(m.chao(H.x, H.z), m.chao(x, z)) + 0.17 + (0.29 + 0.03 * H.puxao) * P.alto, w = P.fase === "pega" ? suave((P.u - 0.16) / 0.46) : 1; g.forca = 0.12; g.prendePonto(J.neck, P.tx + (x - P.tx) * w, P.tf + (y - P.tf) * w, P.tz + (z - P.tz) * w); }
    for (let e = 0; e < n; e++) g.update(dt / n, m.chao, m.pile);
  }

  // ---------- a dupla de padioleiros ----------
  /** Muito grave já estancado, na esteira de um posto, à espera de quem o leve ao hospital. */
  private espera(w: Soldier) { return w.st === "evac" && w.grav === 3 && w.trat === 2 && !!w.posto; }
  private perto(t: Team, w: Soldier) { if (t.a.st !== "ok" || t.b.st !== "ok" || (w.st !== "down" && !this.espera(w)) || w.lift > 0.05) return false; const o = this.m.onde(t.a.id), x = o ? o.x : t.a.x, z = o ? o.z : t.a.z; return t.st === "load" || (t.a.v > 0.5 && hyp(x - w.x, z - w.z) < 8.5); }
  private viagem(t: Team) {
    if (this.caindo(t.a.id) || this.caindo(t.b.id)) return; /* ainda se levantam do chão: a viagem espera que acabem, senão o corpo pula de uma pose à outra */ const a = this.homem(t.a), b = this.homem(t.b); if (!a || !b) { if (a) this.deixa(a); if (b) this.deixa(b); return; }
    const d: Dupla = { t, w: t.w, a, b, p: a, q: b, fase: "vem", u: 0, F: null, x: a.x, z: a.z, f: a.f, v: 0, gira: 0, cab: 1, sl: 0, bp: 0, bq: 0, yp: 0, yq: 0, rota: [], ux: 0, uz: 0, vs: 0, fim: false, certo: false, pad: { x: 0, z: 0, y: 0, f: 0, arfa: 0, visivel: true }, som: 0, trocou: false, sx: 0, sz: 0, co: 1 }; this.duplas.set(t, d); this.padiolaDe(d, PASSO);
  }
  /** Rumo de quem o leva dali: para o posto avançado que lhe cabe ou para o hospital. */
  private saida(w: Soldier, x: number, z: number) { const M = this.m.S.med[w.side], p = w.trat === 2 ? null : (w.posto ?? M.perto(w)), V = (p?.flow ?? M.casa).todo(); let i = clamp((z / NC) | 0, 0, ND - 1) * NW + clamp((x / NC) | 0, 0, NW - 1); for (let k = 0; k < 4 && V[i] >= 0; k++) i = V[i]; const X = (i % NW) * NC + 2, Z = ((i / NW) | 0) * NC + 2, b = p ? M.postos.cama(p, 1) : this.leito(M, null); return hyp(X - x, Z - z) > 5 && hyp(b.x - x, b.z - z) > 18 ? atan2(X - x, Z - z) : atan2(b.x - x, b.z - z); }
  private leito(M: Meios["S"]["med"][0], w: Soldier | null) { const p = w?.posto; if (p) { const i = M.postos.vaga(p, w); if (i >= 0) return M.postos.cama(p, i); } let i = w ? M.beds.indexOf(w) : -1; if (i < 0) i = M.beds.indexOf(null); return M.bed(i < 0 ? M.beds.length : i); }
  /** Próximo ponto até a ponta `U` do ferido, em medidas do corpo dele (à frente, de lado), sem passar por cima. O terceiro número: é o último. */
  private rota(u: number, v: number, U: number, V: number, sl: number): P3 {
    const l = v * sl, su = u < 0 ? -1 : 1, sU = U < 0 ? -1 : 1; if ((su === sU && abs(u) > 1.02) || (l > 0.5 && (V || abs(u - U) < 0.35))) return [U, V, 1]; if (l > 0.5) return [U * 1.06, sl * LADO, 0]; if (abs(u) > 1.15) return [su * 1.2, sl * (LADO + 0.12), 0]; return l > 0 ? [u, sl * (LADO + 0.06), 0] : [(su || sU) * 1.45, v, 0];
  }
  private dupla(d: Dupla, dt: number, n: number, q: Quadro) {
    const { t, a, b } = d, S = q.S, w = d.w; if (d.fase === "caida") { d.u += dt * n; this.cai(d, dt * n); if (d.u > 14 || (d.u > 0.5 && t.st !== "wait" && t.st !== "hide")) this.duplas.delete(t); return; }
    const vivos = a.s.st === "ok" && b.s.st === "ok" && this.homens.get(a.s.id) === a && this.homens.get(b.s.id) === b && t.a === a.s && t.b === b.s;
    if (!vivos) { this.derruba(d); return; } const novo = t.w && t.w !== w && (t.st === "go" || t.st === "load");
    if (d.fase === "vem") { if (t.w !== w || (t.st !== "go" && t.st !== "load" && t.st !== "carry")) this.sai(d); }
    else if (d.fase === "sai") { if (t.w && (t.st === "load" || ((novo || this.espera(t.w)) && this.perto(t, t.w)))) { d.w = t.w; d.F = null; d.sl = 0; d.bp = d.bq = 0; d.fase = "vem"; d.u = 0; } }
    else if (w && d.F && (this.feridos.get(w.id) !== d.F || !(w.st === "evac" || (w.st === "down" && t.w === w)))) { if (this.feridos.get(w.id) === d.F && w.st === "down") { this.derruba(d); return; } this.sai(d); }
    else if (w && t.w === w && ((t.st === "hide" && (d.fase === "pega" || d.fase === "ergue" || d.fase === "leva")) || (t.st === "go" && d.fase === "leva"))) this.sai(d); // correram para o abrigo antes de o ter erguido: largam a padiola ali e vão
    if ((d.fase === "vem" || d.fase === "pega") && d.F && d.F.dono !== d) { d.F = null; d.fase = "vem"; d.sl = 0; d.u = 0; } // um camarada o puxou antes: esperam que ele o pouse
    if (this.duplas.get(t) !== d) return; const w0 = d.w; if (w0 && t.w === w0 && t.st === "carry") { const D = dt * n, w1 = this.meio(t); if (d.ux || d.uz) d.vs += (min(0.25 + 4.5 * D, hyp(w1.x - d.ux, w1.z - d.uz)) / D - d.vs) * (1 - exp(-D * 2.5)); else d.vs = 2.6; d.ux = w1.x; d.uz = w1.z; const R = d.rota, l = R.length; if (!d.fim) { if (l < 2 || hyp(w1.x - (l > 2 ? R[l - 4] : d.x), w1.z - (l > 2 ? R[l - 3] : d.z)) > 0.5) R.push(w1.x, w1.z); else { R[l - 2] = w1.x; R[l - 1] = w1.z; } } } // o último ponto é onde ele está agora
    const M = w && w.lift > 0.05 && t.w === w ? this.meio(t) : null, pressa = M && (d.fase === "pega" || d.fase === "ergue") ? 1 + 0.3 * clamp((hyp(M.x - d.x, M.z - d.z) - (d.fase === "pega" ? 0.5 : 2.5)) / 2.5, 0, 1) : 1;
    for (let e = 0; e < n; e++) { d.u += dt * pressa; if (d.fase === "vem") this.vem(d, dt); else if (d.fase === "sai") { if (this.volta(d, dt)) return; } else this.leva(d, dt); this.padiolaDe(d, dt); for (const h of [a, b]) { const g = this.m.S.ter.at(h.x, h.z); h.monte += clamp((min(0.32, this.m.pile.over(h.x, h.z, g)) - h.monte) * (1 - exp(-9 * dt)), -SOBE * dt, SOBE * dt); h.ajoelha(dt, h === d.p ? -FRENTE : TRAS); } a.pisa(dt, this.m.chao); b.pisa(dt, this.m.chao); }
  }
  /** Onde a simulação leva a padiola: entre os dois; se um ficou para trás, junto de quem vai à frente. */
  private meio(t: Team) { const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, l = hyp(dx, dz), k = l > 3.2 ? 1.6 / l : 0.5; return { x: t.a.x + dx * k, z: t.a.z + dz * k }; }
  /** Escolhe as pontas: sai primeiro a que aponta para o hospital, e cada um toma a que lhe custa menos. */
  private escolhe(d: Dupla) {
    const w = d.w!, j = this.jaz(w), { a, b } = d, r = this.saida(w, j.x, j.z), al = cos(angDiff(j.f, r)); const mx = (a.x + b.x) / 2 - j.x, mz = (a.z + b.z) / 2 - j.z; let lado = mx * cos(j.f) - mz * sin(j.f) < 0 ? -1 : 1; const P = w.helper && this.puxadas.get(w.helper.id); if (P && P.fase === "trata") lado = -P.lado; // o lado do ferido em que ninguém está ajoelhado
    const custo = (h: Homem, U: number) => { const dx = h.x - j.x, dz = h.z - j.z, u = dx * sin(j.f) + dz * cos(j.f), v = dx * cos(j.f) - dz * sin(j.f); return hyp(u - U, v - lado * LADO) + (v * lado < 0.4 && abs(u) < 1.3 ? 0.8 : 0) + (v * lado < 0.4 && u * U < 0 ? 0.4 : 0); }, op = (c: number) => { const x = max(custo(a, c * 1.3), custo(b, -c * 1.3)), y = max(custo(b, c * 1.3), custo(a, -c * 1.3)); return { c, troca: y < x, v: min(x, y) }; }, A = op(1), B = op(-1), E = al > 0.34 ? A : al < -0.34 ? B : A.v < B.v ? A : B;
    d.cab = E.c; d.p = E.troca ? b : a; d.q = E.troca ? a : b; d.f = j.f + (E.c > 0 ? 0 : PI); d.sl = lado * E.c; d.x = j.x; d.z = j.z; d.bp = d.bq = 0; d.v = d.gira = 0; d.rota.length = 0; d.ux = d.uz = 0; d.vs = 0; d.fim = d.certo = false; d.som = 0; d.u = 0; d.trocou = true;
  }
  private vem(d: Dupla, dt: number) {
    const w = d.w!, { t, a, b } = d, P = w.helper ? this.puxadas.get(w.helper.id) : undefined, F0 = this.feridos.get(w.id), preso = this.chao.ocupa(w.id) || (w.helper?.act === "drag") || (t.st === "go" && (w.helper?.act === "ampara" || (!!w.anda && w.v > 0.05))) /* ainda vem andando */ || (!!P && (P.fase === "pega" || P.fase === "puxa" || P.fase === "pousa")) || (!!F0 && F0.dono !== d && !!F0.g && F0.solto), j = this.jaz(w), anda = (h: Homem, r: number) => min(2.15 + 1.7 * max(0, hyp(h.x - j.x, h.z - j.z) - 2.4), 4.2, 2.15 + 1.7 * max(0, r - 1.8)); // chega depressa e, perto do corpo, vai a passo
    a.faz = b.faz = "leva"; if (preso && !d.F) { for (const h of [a, b]) { const dx = h.x - j.x, dz = h.z - j.z, l = hyp(dx, dz) || 1, r = w.anda && !P ? (h === a ? 1.9 : 3) : h === a ? 2.3 : 3.6; if (abs(l - r) > 0.5 || h.v > 0.3) h.vai(j.x + (dx / l) * r, j.z + (dz / l) * r, anda(h, abs(l - r) + 0.6), 6, dt); else h.quer(0, 0, 6, dt); h.vira(atan2(-dx, -dz), 4, dt); h.baixo = max(0, h.baixo - dt / 0.5); h.pega = min(1, h.pega + dt * 4); } d.bp = max(0, d.bp - dt); d.bq = max(0, d.bq - dt); d.sl = 0; return; }
    if (!d.sl) { this.escolhe(d); const F = (d.F = this.toma(w, d)); if (!F) return this.sai(d); }
    const F = d.F!, ex = sin(d.f), ez = cos(d.f); let falta = 0, perto = 9; if (this.feridos.get(w.id) !== F) return this.sai(d);
    for (const h of [d.p, d.q]) {
      const c = h === d.p ? 1 : -1, U = c * (PUNHO + (c > 0 ? FRENTE : TRAS) * h.k), dx = h.x - d.x, dz = h.z - d.z, u = dx * ex + dz * ez, v = dx * ez - dz * ex, L = this.rota(u, v, U, d.sl * LADO, d.sl), r = hyp(U - u, d.sl * LADO - v); h.vai(d.x + ex * L[0] + ez * L[1], d.z + ez * L[0] - ex * L[1], anda(h, r), 6, dt, L[2] > 0);
      const ang = h.vira(r < 0.95 ? d.f : h.v > 0.3 ? atan2(h.vx, h.vz) : h.f, 4.4, dt); h.chegou = r < 0.12; falta = max(falta, r); perto = min(perto, r); const desce = r < 0.7; if (c > 0) d.bp = clamp(d.bp + (desce ? dt / 0.5 : -dt), 0, 1); else d.bq = clamp(d.bq + (desce ? dt / 0.5 : -dt), 0, 1);
      h.baixo = clamp(h.baixo + (r < 0.35 && ang < 0.9 ? dt / 0.7 : -dt / 0.4), 0, 1); h.pega = clamp(h.pega + ((desce ? ang < 0.5 && r < 0.3 : true) ? 4 : -5) * dt, 0, 1);
    }
    if (!F.sup && (F.espera || (!F.g && (F.s.crawl || F.bruco))) && (d.p.chegou || d.q.chegou || falta < 1 || perto < 0.8)) this.deCostas(F); /* vê o primeiro chegar e já se vira */ if (d.p.chegou && d.q.chegou && d.p.v < 0.7 && d.q.v < 0.7) { d.fase = "pega"; d.u = 0; d.co = 1; for (const h of [d.p, d.q]) { const c = h === d.p ? PUNHO + FRENTE * h.k : -PUNHO - TRAS * h.k; h.ox = h.x - (d.x + ex * c + ez * d.sl * LADO); h.oz = h.z - (d.z + ez * c - ex * d.sl * LADO); } if (!F.sup) { if (F.s.crawl || F.g || F.bruco) this.deCostas(F); else F.sup = true; } }
  }
  /** Vira o ferido de costas, pelo tronco, com a cabeça no mesmo lugar. */
  private deCostas(F: Ferido) { const j = F.bruco && !F.sup; if (j) F.f += PI; F.sup = true; this.mescla(F, j ? VIRA : 0.8, j ? 0.09 : 0.02); }
  /** Do chão à esteira. */
  private leva(d: Dupla, dt: number) {
    const F = d.F!, { p, q, t } = d, w = d.w!, m = this.m, virado = !F.g || F.u > 0.72, evac = w.st === "evac" && t.w !== w; /* quem espera na esteira do posto ainda não foi entregue */ let off = 0, hp = MAO, hq = MAO, yf = 0; p.faz = q.faz = "cheia"; const mao = (h: Homem, on: boolean) => { h.pega = clamp(h.pega + (on ? 4.5 : -5) * dt, 0, 1); h.baixo = clamp(h.baixo + dt / 0.7, 0, 1); };
    if (d.fase === "pega") { // a padiola entra por baixo enquanto o ferido é erguido um palmo
      if (!virado) d.u = min(d.u, 0.2); const u = suave((d.u - 0.2) / 0.5); off = 1 - u; yf = suave((d.u - 0.18) / 0.22); hp = hq = CHAO; mao(p, true); mao(q, true); if (d.u > 0.72 && !F.g && (t.st === "carry" || evac || (t.st === "load" && t.t < 1.05 && w.st !== "evac"))) { d.fase = "ergue"; d.u = 0; F.arfa = this.ladeira(F); }
    } else if (d.fase === "ergue") { const T = 1.12, s = (x: number) => CHAO + (MAO - CHAO) * suave((x - 0.2) / T); hp = s(d.u); hq = s(d.u - 0.09); yf = 1; p.baixo = 1 - (hp - CHAO) / (MAO - CHAO); q.baixo = 1 - (hq - CHAO) / (MAO - CHAO); if (d.u > 0.98) this.caminha(d, dt); if (d.u > 1.44) { d.fase = "leva"; d.u = 0; } }
    else if (d.fase === "leva") { yf = 1; p.baixo = q.baixo = 0; if (this.caminha(d, dt) && (evac || t.st !== "carry")) { d.fase = "baixa"; d.u = 0; d.som = (t.w && t.w !== w) || hyp(t.a.x - d.x, t.a.z - d.z) > 5 ? 0.95 : 1.5; } }
    else if (d.fase === "baixa") { if (d.som > 1 && ((t.w && t.w !== w) || hyp(t.a.x - d.x, t.a.z - d.z) > 4.5)) { d.u /= d.som; d.som = 1; } // chamados para outro, ou já esperados longe dali: apressam-se de onde estão
      const T = d.som, s = (x: number) => MAO - (MAO - CHAO) * suave(x / T); d.v = 0; hp = s(d.u); hq = s(d.u - 0.07); yf = 1; p.baixo = 1 - (hp - CHAO) / (MAO - CHAO); q.baixo = 1 - (hq - CHAO) / (MAO - CHAO); if (d.u > T + 0.08) { d.fase = "solta"; d.u = 0; d.sl = (t.a.x - d.x) * cos(d.f) - (t.a.z - d.z) * sin(d.f) < 0 ? -1 : 1; /* sai para o lado de onde vão embora */ } }
    else { hp = hq = CHAO; const u = suave((d.u - 0.05) / 0.42); off = u; yf = 1 - suave((d.u - 0.2) / 0.3); p.pega = q.pega = 1; if (d.u > 0.55) { F.y = 0; F.arfa = null; F.dono = w.st === "evac" ? "leito" : null; if (F.dono === null) this.revira(F); d.F = null; this.sai(d); return; } }
    const ex = sin(d.f), ez = cos(d.f), co = (d.co += d.fase === "leva" ? (cos(d.pad.arfa) - d.co) * (1 - exp(-25 * dt)) : clamp((cos(d.pad.arfa) - d.co) * (1 - exp(-5 * dt)), -0.5 * dt, 0.5 * dt)), ox = ez * d.sl * LADO * off, oz = -ex * d.sl * LADO * off, X = d.x + ox, Z = d.z + oz; for (const h of [p, q]) { const c = h === p ? PUNHO * co + FRENTE * h.k : -PUNHO * co - TRAS * h.k, w = exp(-6 * dt); h.ox *= w; h.oz *= w; h.poe(X + ex * c + h.ox, Z + ez * c + h.oz, dt); } p.vira(d.f, 4.4, dt); q.vira(d.f, 4.4, dt);
    // cada ponta à altura da mão de quem a leva, com o balanço do passo dele
    const alto = (h: Homem, y: number, c: number) => { const x = X + ex * PUNHO * co * c, z = Z + ez * PUNHO * co * c; const e = suave((y - CHAO) / 0.4); h.solo = m.chao(x, z) + h.monte * (1 - e) + (m.chao(h.x, h.z) - m.chao(x, z)) * e; return h.solo + y + 0.014 * cos(2 * h.fase) * min(1, h.v); }, s1 = p.solo, s2 = q.solo, w1 = 1 - exp(-dt * (d.fase === "leva" ? 9 : 40)), y1 = alto(p, hp, 1), y2 = alto(q, hq, -1); const w2 = 1 - exp(-50 * dt); if (d.fase === "pega" && d.u <= dt * 1.01) { d.yp = y1; d.yq = y2; } else if (d.fase === "leva") { d.yp += (p.solo - s1) * w2; d.yq += (q.solo - s2) * w2; } /* a ponta sobe e desce com o homem */ d.yp += (y1 - d.yp) * w1; d.yq += (y2 - d.yq) * w1; this.pousaPad(d, X, Z);
    F.x = d.x; F.z = d.z; F.f = d.f + (d.cab > 0 ? PI : 0); const y = max(0, d.pad.y + 0.015 - m.S.ter.at(F.x, F.z)); F.y += clamp((y * yf - F.y) * (d.fase === "leva" ? 1 - exp(-dt * 12) : 1), -2.4 * dt, 2.2 * dt); /* a padiola pode estar nas bordas da trincheira, bem acima dele */ if (F.arfa !== null) { const a = -Math.tan(d.pad.arfa) * (d.cab > 0 ? -1 : 1), chao = this.ladeira(F); F.arfa = chao + (a - chao) * suave(F.y / 0.09); }
  }
  /** Quanto o chão sobe por metro à frente do ferido, como o desenho mede. */
  private ladeira(F: { x: number; z: number; f: number }) { const T = this.m.S.ter, x = sin(F.f) * 0.8, z = cos(F.f) * 0.8; return (T.at(F.x + x, F.z + z) - T.at(F.x - x, F.z - z)) / 1.6; }
  /** Quanto o chão sobe por metro para a esquerda de quem está virado para `f`. */
  private tomba(x: number, z: number, f: number, r: number) { const T = this.m.S.ter, c = cos(f) * r, n = sin(f) * r; return (T.at(x + c, z - n) - T.at(x - c, z + n)) / (2 * r); }
  private pousaPad(d: Dupla, x: number, z: number) { const P = d.pad; P.x = x; P.z = z; P.y = (d.yp + d.yq) / 2; P.f = d.f; P.arfa = -Math.asin(clamp((d.yp - d.yq) / (2 * PUNHO), -0.9, 0.9)); P.visivel = true; this.punhos(d); }
  /** As mãos de cada um nos punhos da padiola, cada uma do seu lado. */
  private punhos(d: Dupla) { const P = d.pad, c = cos(P.f), n = sin(P.f), ca = cos(P.arfa), sa = -sin(P.arfa); for (const h of [d.p, d.q]) { const v = (h === d.p ? 1 : -1) * PUNHO, u = cos(angDiff(P.f, h.f)); if (!h.vara || u * h.vara < -0.25) { if (h.vara) h.pega = 0; h.vara = u < 0 ? -1 : 1; } /* virou-se de vez: larga e torna a pegar */ const l = h.vara; for (let e = 0; e < 2; e++) { const a = VARAL * l * (e ? 1 : -1); h.mao[e * 3] = P.x + a * c + v * ca * n; h.mao[e * 3 + 1] = P.y + v * sa + 0.015; h.mao[e * 3 + 2] = P.z - a * n + v * ca * c; } } }
  /** A padiola vazia entre os dois, enquanto chegam ou voltam; cada ponta desce por si ao lado do ferido. */
  private padiolaDe(d: Dupla, dt: number) {
    if (d.fase !== "vem" && d.fase !== "sai") return; const { p, q, pad } = d, m = this.m, ax = pad.x, az = pad.z, novo = d.trocou && (d.yp || d.yq); d.trocou = false; let dx = p.x - q.x, dz = p.z - q.z; const l = hyp(dx, dz) || 1; dx /= l; dz /= l; const alto = (h: Homem) => m.chao(h.x, h.z) + (h.s.low && d.fase === "vem" ? 0.6 : MAO), x0 = (p.x - dx * FRENTE + q.x + dx * TRAS) / 2, z0 = (p.z - dz * FRENTE + q.z + dz * TRAS) / 2, u = suave(d.bp), v = suave(d.bq), w = (u + v) / 2, r = atan2(dx, dz);
    if (d.fase === "vem" && d.sl) { const ex = sin(d.f), ez = cos(d.f), X = d.x + ez * d.sl * LADO, Z = d.z - ex * d.sl * LADO, y1 = alto(p) + (m.chao(X + ex * PUNHO, Z + ez * PUNHO) + p.monte + CHAO - alto(p)) * u, y2 = alto(q) + (m.chao(X - ex * PUNHO, Z - ez * PUNHO) + q.monte + CHAO - alto(q)) * v; this.segue(d, y1, y2, dt); const f = d.f; d.f = r + angDiff(r, f) * w; this.pousaPad(d, x0 + (X - x0) * w, z0 + (Z - z0) * w); d.f = f; }
    else { const y = (h: Homem, b: number) => alto(h) + (m.chao(h.x, h.z) + h.monte + CHAO - alto(h)) * b; this.segue(d, y(p, u), y(q, v), dt); const f = d.f; d.f = r + angDiff(r, f) * w; this.pousaPad(d, x0 + (d.x - x0) * w, z0 + (d.z - z0) * w); d.f = f; }
    if (novo && hyp(ax - pad.x, az - pad.z) < 0.6) { d.sx = ax - pad.x; d.sz = az - pad.z; } else { const e = exp(-7 * dt); d.sx *= e; d.sz *= e; } pad.x += d.sx; pad.z += d.sz; // ao trocarem de ponta, ela não pula
  }
  private segue(d: Dupla, y1: number, y2: number, dt: number) { const w = d.yp || d.yq ? 1 - exp(-14 * dt) : 1; d.yp += (y1 - d.yp) * w; d.yq += (y2 - d.yq) * w; }
  /** Anda pela trilha que a simulação deixou, um pouco mais depressa do que ela, e gira para o caminho. Verdadeiro quando chega à esteira, alinhado. */
  private caminha(d: Dupla, dt: number) {
    const { t } = d, w = d.w!, R = d.rota, M = this.m.S.med[w.side], evac = w.st === "evac" && t.w !== w; let gap = 0; { const r = d.v < 0.5 ? 2.4 : 0.8; for (let k = R.length - 2; k > 0; k -= 2) if (hyp(R[k] - d.x, R[k + 1] - d.z) < r) { R.splice(0, k); break; } let x = d.x, z = d.z; for (let k = 0; k < R.length; k += 2) { gap += hyp(R[k] - x, R[k + 1] - z); x = R[k]; z = R[k + 1]; } }
    if (evac && !d.certo) { d.certo = d.fim = true; if (gap < 3 || d.v < 0.1) R.length = 0; R.push(w.x, w.z); } else if (!evac && t.st === "carry") { const b = this.leito(M, w); if (d.fim && hyp(t.a.x - b.x, t.a.z - b.z) > 24) { d.fim = false; R.length = 0; } /* o posto fechou à chegada: seguem viagem */ if (d.fim) { R[R.length - 2] = b.x; R[R.length - 1] = b.z; } else if (gap < 1.2 && hyp(t.a.x - b.x, t.a.z - b.z) < 13) { d.fim = true; R.length = 0; R.push(b.x, b.z); } }
    const L = R.length ? gap : 0, fim0 = w.posto ? M.postos.cama(w.posto, 0) : M.bed(0), longe = hyp(fim0.x - d.x, fim0.z - d.z) / max(1, d.vs) < 25; let v = d.fim ? min(d.certo ? 3.3 : d.vs * 1.18, sqrt(3.6 * max(0, L - 0.01))) : min(max(4.3, d.vs * 1.12), max(d.vs, 1.6) * min((longe ? 1.2 : 1.12) + (longe ? 0.12 : 0.2) * clamp((gap - 1) / 3, 0, 1) + 0.25 * clamp((d.v - 1.8) / 0.5, 0, 1) * clamp((gap - 0.2) / 0.2, 0, 1) * clamp((1.6 - gap) / 0.6, 0, 1) /* quando apertam o passo, a maca não fica para trás */, 1 + max(-0.5, gap - 0.04) * 1.4)); v = max(0, v);
    // para onde a frente deve apontar: a trilha um pouco adiante; na esteira, ao longo dela
    let fx = 0, fz = 0, s = 1.4, x = d.x, z = d.z, fim = false; for (let k = 0; k < R.length; k += 2) { const l = hyp(R[k] - x, R[k + 1] - z); if (l >= s) { fx = x + ((R[k] - x) * s) / l - d.x; fz = z + ((R[k + 1] - z) * s) / l - d.z; s = 0; break; } s -= l; x = R[k]; z = R[k + 1]; } if (s > 0 && !d.fim) { fx = t.a.x - d.x; fz = t.a.z - d.z; } let alvo = hyp(fx, fz) > 0.4 ? atan2(fx, fz) : d.f; if (d.fim && L < 3.4) { alvo = cos(d.f) >= 0 ? 0 : PI; fim = true; }
    const ang = angDiff(d.f, alvo); const W = d.fase === "leva" && d.u > 1 ? 1.3 : 1; /* ao arrancar, a volta é mais aberta: os pés ainda não pegaram o passo */ d.gira += (clamp(ang * 2.6, -W, W) - d.gira) * (1 - exp(-7 * dt)); d.f += d.gira * dt; if (!fim) v *= clamp(1.3 - abs(ang) / 1.9, 0.45, 1); d.v += clamp(v - d.v, -3.4 * dt, (2.4 + 1.6 * clamp((gap - 0.15) / 0.2, 0, 1) * clamp((d.v - 1.8) / 0.5, 0, 1)) * dt); let a = d.v * dt; while (a > 0 && R.length) { const dx = R[0] - d.x, dz = R[1] - d.z, l = hyp(dx, dz); if (l > a) { d.x += (dx / l) * a; d.z += (dz / l) * a; break; } if (d.fim && R.length === 2) { d.x = R[0]; d.z = R[1]; break; } d.x = R[0]; d.z = R[1]; a -= l; R.splice(0, 2); }
    return d.fim && hyp(R[0] - d.x, R[1] - d.z) < 0.02 && abs(angDiff(d.f, alvo)) < 0.05;
  }
  /** Sem ferido nas mãos: a dupla alcança a simulação, com a padiola vazia. */
  private sai(d: Dupla) { if (d.F && d.F.dono === d) { const F = d.F; F.dono = null; if (F.y > 0.03) { F.cai = true; F.vy = 0; } else if (F.sup || F.g) this.revira(F); } d.F = null; const baixa = d.fase === "solta" || d.fase === "pega", vem = d.fase === "vem" && d.sl !== 0; /* chamados de volta a meio de a pousar: o gesto se desfaz de onde está */ if (baixa || vem) { const o = d.sl * LADO; d.x += cos(d.f) * o; d.z -= sin(d.f) * o; } if (d.p !== d.a) { d.p = d.a; d.q = d.b; d.f += PI; const y = d.yp, b = d.bp; d.yp = d.yq; d.yq = y; d.bp = d.bq; d.bq = b; } if (!vem) d.bp = d.bq = baixa ? 1 : 0; d.fase = "sai"; d.u = 0; d.a.rota.length = 0; d.a.faz = d.b.faz = "leva"; }
  private volta(d: Dupla, dt: number) {
    const { a, b, t } = d, A = t.a, B = t.b, R = a.rota, l = R.length; if (hyp(A.x - (l ? R[l - 2] : a.x), A.z - (l ? R[l - 1] : a.z)) > 0.6) R.push(A.x, A.z); while (R.length > 2 && (hyp(R[0] - a.x, R[1] - a.z) < 0.5 || (R[2] - R[0]) * (a.x - R[0]) + (R[3] - R[1]) * (a.z - R[1]) > 0)) R.splice(0, 2); const ga = hyp(A.x - a.x, A.z - a.z), gb = hyp(B.x - b.x, B.z - b.z), fim = ga < 1.2; d.bp = max(0, d.bp - dt / 0.5); d.bq = max(0, d.bq - dt / 0.5); a.baixo = min(a.baixo, d.bp); b.baixo = min(b.baixo, d.bq);
    const vel = (h: Homem, g: number) => min(max(5.2, h.s.v + 0.8), max(0.5, h.s.v) + min(2.2, g * 0.5)), sobe = max(d.bp, d.bq) > 0.6 ? 0.2 : 1; a.vai(fim ? A.x : R[0], fim ? A.z : R[1], vel(a, ga) * sobe, 6, dt, ga < 0.6 && A.v < 0.2); let dx = b.x - a.x, dz = b.z - a.z; const c = hyp(dx, dz) || 1; dx /= c; dz /= c; const junto = gb < 1.6 && fim; b.vai(junto ? B.x : a.x + dx * 2.4, junto ? B.z : a.z + dz * 2.4, junto ? vel(b, gb) : min(6, a.v + max(0, c - 2.4) * 2 + (c > 2.4 ? 0.3 : 0)) * sobe, 6, dt, junto && B.v < 0.2);
    for (const [h, g] of [[a, ga], [b, gb]] as const) { h.vira(h.v > 0.45 ? atan2(h.vx, h.vz) : g < 0.5 ? h.s.face : h.f, 4.6, dt); h.pega = clamp(h.pega + dt * 4, 0, 1); h.faz = g < 0.7 ? "seu" : "leva"; }
    if ((ga < 0.22 && gb < 0.3 && d.u > 0.8) || d.u > 40) { this.deixa(a); this.deixa(b); this.duplas.delete(t); return true; } return false;
  }
  /** Um dos dois foi atingido: a padiola e o ferido caem, e quem sobrou é deixado onde está. */
  private derruba(d: Dupla) {
    const F = d.F; if (F && F.dono === d && this.feridos.get(F.s.id) === F) { const w = F.s; F.dono = null; F.vy = 0; if (F.y > 0.12) { if (w.st === "down" && !F.g && this.m.dist(w.id) < LARGA && this.m.quadro.vagas > 0 && this.chao.pede({ s: w, jeito: "larga", dx: 0, dz: 0, f: 0, d: 0, ferido: true })) this.feridos.delete(w.id); else F.cai = true; } else { F.y = 0; F.arfa = null; if (F.sup || F.g) this.revira(F); } }
    d.F = null; this.deixa(d.a); this.deixa(d.b); d.f = d.pad.f; d.fase = "caida"; d.u = 0; d.vs = 0;
  }
  private cai(d: Dupla, dt: number) { const P = d.pad, x = sin(d.f) * PUNHO, z = cos(d.f) * PUNHO, c = this.m.chao; d.vs += 9.81 * dt; d.yp = max(c(P.x + x, P.z + z) + CHAO, d.yp - d.vs * dt); d.yq = max(c(P.x - x, P.z - z) + CHAO, d.yq - d.vs * dt); this.pousaPad(d, P.x, P.z); }

  // ---------- o que `Soldiers` pergunta ----------
  lugar(i: number): Lugar | null { const H = this.homens.get(i); if (H) return H.L; const F = this.feridos.get(i); return F && !this.chao.ocupa(i) ? F.L : null; }
  /** A pose de quem é levado, por cima da que a simulação lhe dá. */
  private posa(F: Ferido, t: Float32Array) {
    if (F.dono === "rasteja" && hyp(F.s.x - F.x, F.s.z - F.z) < 0.05) { t[8] = -0.16; t[9] = 0.06; t[10] = 0.86; t[11] = 0.2; t[12] = 0.06; t[13] = 0.8; t[4] = -0.86; t[6] = -0.8; }
    if (F.ergue) { const b = F.bruco && !F.sup, l = F.ergue; t[0] = 0.13; t[1] = 0; t[2] = b ? l : -l; t[3] = 0; if (b) { t[4] = -0.82; t[6] = -0.86; t[8] = -0.24; t[9] = 0.08; t[10] = 0.42; t[11] = 0.24; t[12] = 0.08; t[13] = 0.38; } else { t[4] = 0.84; t[5] = 0.05; t[6] = 0.8; t[7] = 0.06; t[8] = -0.33; t[9] = 0.07; t[10] = -0.02; t[11] = 0.34; t[12] = 0.07; t[13] = 0.06; } } return t;
  }
  alvo(s: Soldier, t: Float32Array) {
    const F = this.feridos.get(s.id); if (F) { if (F.sup) t.set(this.m.alvo(s, DEITADO)); else if (F.dono === "rasteja") t.set(this.m.alvo(s, hyp(s.x - F.x, s.z - F.z) < 0.05 ? { ...RASTEJA, helper: s } : VAI)); this.posa(F, t); return; }
    const H = this.homens.get(s.id); if (!H || H.faz === "seu") return; const v = H.v;
    if (H.faz === "puxa") { t.set(this.m.alvo(s, PUXA, H.fase)); const p = H.pega; t[0] = 0.8 - 0.17 * p; t[1] = -0.05 * p; t[2] = 0.5 + (0.4 - 0.07 * H.puxao) * p; return; }
    if (H.faz === "trata") { const b = suave(H.baixo); T21.set(this.m.alvo(s, { act: "idle", v: H.v, pose: 0, low: false }, H.fase)); const a = this.m.alvo(s, { act: "treat", v: 0, pose: 1, low: false }); for (let e = 0; e < 21; e++) t[e] = T21[e] + (a[e] - T21[e]) * b; return; }
    const cheia = H.faz === "cheia"; t.set(this.m.alvo(s, { act: cheia ? "carry" : "idle", v, pose: 0, low: !cheia && s.low }, H.fase)); if (cheia) { t[2] = 0.1 + 0.1 * min(1, v / 2.5); } const b = suave(H.baixo); if (b) { t[0] += (0.36 - t[0]) * b; t[1] += (H.recuo - t[1]) * b; t[2] += (0.6 - t[2]) * b; }
  }
  depois(s: Soldier, q: Float32Array, o: number, t: Float32Array) {
    const F = this.feridos.get(s.id); if (F) { if (!F.pose && F.ult[0] - t[0] > 0.15 && !F.sup && !F.g && !F.ergue) { F.pose = F.ult.slice(); F.desce = 0; } if (F.pose) { F.desce += this.m.quadro.dt / 1.05; if (F.desce >= 1 || F.sup || F.g || F.ergue) F.pose = null; else { const w = suave(F.desce); for (let e = 0; e < F.pose.length; e++) q[o + e] = F.pose[e] + (t[e] - F.pose[e]) * w; } } if (F.ergue) { const w = F.firme ? 1 : 1 - exp(-18 * this.m.quadro.dt), D = 2.5 * this.m.quadro.dt; for (let e = 0; e < 4; e++) q[o + e] = F.ult[e] + clamp((t[e] - F.ult[e]) * w, -D, D); } for (let e = 0; e < 21; e++) F.ult[e] = q[o + e]; return; } const H = this.homens.get(s.id); if (!H) return; if (H.faz === "seu" || H.faz === "trata") { H.py = q[o]; H.l = q[o + 2]; return; }
    for (let e = 0; e < 2; e++) this.m.local(H.mao[e * 3], H.mao[e * 3 + 1], H.mao[e * 3 + 2], G[e]); let g = 0, py = 0, l = q[o + 2]; // o quadril desce e o tronco se curva até os braços, esticados, chegarem ao punho
    const mede = () => { const ty = OMBRO * cos(l), tz = q[o + 1] + OMBRO * sin(l); g = suave(H.pega); py = q[o]; for (const v of G) { const a = abs(v[0]) - 0.205, b = v[2] - tz, r = hyp(a, b); g = min(g, clamp((0.68 - r) / 0.14, 0, 1)); py = min(py, v[1] - 0.012 + sqrt(max(0, BRACO * BRACO - r * r)) - ty); } return py; };
    if (H.pega > 0 && mede() < 0.34) { let a = l, b = max(l, 1.15); for (let n = 0; n < 6; n++) { l = (a + b) / 2; if (mede() < 0.34) a = l; else b = l; } } let L = q[o + 2] + (l - q[o + 2]) * g, Y = q[o] + (max(0.32, py) - q[o]) * g; const D = this.m.quadro.dt;
    for (let e = 0; e < 2; e++) if (e !== H.solta) { this.m.local(H.p[e * 3], H.p[e * 3 + 1], H.p[e * 3 + 2], A3); const r = hyp(A3[0] - (e ? 0.095 : -0.095), A3[2] - q[o + 1]); Y = min(Y, max(A3[1] + 0.08 + sqrt(max(0, 0.81 - r * r)), Y - 0.12)); } // nem tão alto que o pé apoiado seja puxado
    if (H.py === H.py) { Y = clamp(Y, H.py - 1.7 * D, H.py + 1.7 * D); L = clamp(L, H.l - 3.2 * D, H.l + 3.2 * D); } q[o] = H.py = Y; q[o + 2] = H.l = L; if (g > 0) for (let e = 0; e < 2; e++) for (let r = 0; r < 3; r++) { const i = o + 8 + e * 3 + r; q[i] += (G[e][r] - q[i]) * g; }
  }
  pes(i: number) { const H = this.homens.get(i); if (!H) { const Z = this.larga1.get(i); return Z ? this.saiu(i, Z) : null; } for (let e = 0; e < 2; e++) { this.m.local(H.p[e * 3], H.p[e * 3 + 1], H.p[e * 3 + 2], A3); if (e === H.joelho) A3[1] += H.calcanhar; H.pes.set(A3, e * 3); } return H.pes; }
  puxa(s: Soldier, dt: number) {
    const F = this.feridos.get(s.id), g = F?.g; if (!F || !g) return false; const m = this.m;
    if (dt && !F.solto && !F.espera) { F.u += dt / F.dur; if (F.u >= 1) { F.g = null; F.de = null; return false; } const r = (this.molde ??= new Vivo(1, false)); r.k = g.k; m.juntas(s, r); this.para = guarda(r.p, this.para); for (let e = 1; e < F.antes.length; e += 3) F.antes[e] += F.y - F.y0; F.y0 = F.y; mistura(F.de!, this.para, suave(F.u), g.p, F.sobe); freia(g.p, F.antes, dt, 5); g.arruma(3); if (this.seco(F)) assenta(g, m.chao, min(1, F.u * 6, ((1 - F.u) * F.dur) / 0.27) * (1 - suave(F.y / 0.8))); freia(g.p, F.antes, dt, 2 + 10 * max(0, F.u - 0.85)); /* nem o chão o vira de repente */ F.antes.set(g.p); }
    m.solta(s.id, g); m.veste(s, g); return true;
  }
  padiola(t: Team): Padiola | null { return this.duplas.get(t)?.pad ?? null; }
  mexe(i: number) { return this.homens.has(i) || this.feridos.has(i); }
  /** Pés de quem acaba de ser solto: vão de onde pisava aos da pose, sem salto. */
  private saiu(i: number, Z: Larga) {
    if (Z.novo) { Z.novo = false; const p = Z.p; T21.set(this.m.pose(i, T21)); for (let e = 0; e < 2; e++) { p[e * 3] -= e ? 0.11 : -0.11; p[e * 3 + 1] -= T21[5 + e * 2]; p[e * 3 + 2] -= T21[4 + e * 2]; } }
    const w = 1 - suave(Z.u), q = this.m.pose(i, T21); for (let e = 0; e < 2; e++) { this.pe6[e * 3] = (e ? 0.11 : -0.11) + Z.p[e * 3] * w; this.pe6[e * 3 + 1] = q[5 + e * 2] + Z.p[e * 3 + 1] * w; this.pe6[e * 3 + 2] = q[4 + e * 2] + Z.p[e * 3 + 2] * w; } return this.pe6;
  }
  marca(A: Uint8Array) { for (const i of this.larga1.keys()) A[i] |= 2; for (const i of this.homens.keys()) A[i] |= 2; for (const i of this.feridos.keys()) A[i] |= 2; }
  morre(i: number): Rag | undefined { const F = this.feridos.get(i); if (!F?.g) return undefined; const g = F.g; this.feridos.delete(i); return g.morre(); }
  esquece(i: number) { this.larga1.delete(i); this.homens.delete(i); this.feridos.delete(i); this.puxadas.delete(i); }
}
const DEITADO = { st: "down", lift: 0.66 } as const, RASTEJA = { st: "down", lift: 0, crawl: true } as const, VAI = { ...RASTEJA, helper: null, carrier: null, anda: 0 } as const /* mexe braços e pernas mesmo que a simulação já o tenha parado */, PUXA = { act: "drag", v: 1, pose: 0, low: false } as const;
