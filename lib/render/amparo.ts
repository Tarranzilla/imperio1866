// Quem volta de pé ao hospital, no desenho: curvado, de muleta, apoiado noutro, amparado ou às costas. Decide lugar, forma e passagens; as poses são de `andante.ts`.
// Tudo se calcula em `comeca`, quando as peças ainda são as do último desenho; `veste` só as escreve. A simulação salta de um estado a outro; aqui ele se levanta, chega-se, abraça, solta e se deita.
import { angDiff } from "../sim/rng.ts"; import { sorte } from "../sim/gente.ts"; import { formaDe, vez } from "../sim/retirada.ts";
import { acode, assume, costas, curvado, fila, FILA, livre, muleta, novoCorpo, par, PAR, rampa, vela, zera, type Altura, type Anda, type Corpo } from "./andante.ts";
import { levanta } from "./levantar.ts"; import { freia, guarda, mistura, peito, suave, type Guardado } from "./mistura.ts"; import { J, NJ } from "./ragdoll.ts"; import { juntasDe, Vivo } from "./vivo.ts";
import type { Derruba, Lugar, Meios, Quadro, Rag, Soldier } from "./reacoes-tipos.ts";

type P3 = [number, number, number]; const PERNAS = [J.knL, J.knR, J.ftL, J.ftR];
/** O que falta em `Meios` e `Quadro`: o lado de cima do fuzil em `veste`, e a fração do passo da simulação já desenhada. */
export type MeiosAmparo = Omit<Meios, "veste"> & { veste(s: Soldier, g: Rag, eixo?: P3): void }; type Q = Quadro & { alfa?: number };
const { sin, cos, min, max, abs, hypot: hyp, ceil, PI, atan2 } = Math;
/** Segundos: levantar-se só, esperar as mãos do amigo, erguido por ele, subir às costas, soltar, velar; metros: abraça a menos de; além disto o chão grosso; além disto uma conta em três. */
const SOBE = 1.6, MAOS = 0.6, ERGUIDO = 1.4, MONTA = 1.1, ABRACA = 1.9, SOLTA = 0.4, VELA = 0.8, LONGE = 85, RARO = 120, MED = 1.11;
/** De pé e curvado, nos 21 números da pose: onde `levanta` entrega o corpo a `andante.ts`. */ const FIM = new Float32Array([0.8, -0.04, 0.5, 0, 0.2, 0, -0.12, 0, -0.28, 0.6, 0.28, 0.14, 0.82, 0.22, -0.28, 0.6, 0.22, -0.1, 0, 0, 0]);
/** Papel na simulação. 0: nenhum; 1: ferido de pé; 2: amigo que leva; 3: amigo que ergue; 4: ferido que ele ergue. */
type Papel = 0 | 1 | 2 | 3 | 4;
/** Em que lugar do outro ele vai: 1 e -1 ao lado, 2 atrás, 3 às costas, 0 solto, na travessia de vala. */
type Lig = -1 | 0 | 1 | 2 | 3;
interface Ficha {
  s: Soldier; i: number; E: Corpo; g: Vivo; /** Juntas de antes. */ antes: Float32Array; de: Guardado; para: Guardado; c: Float32Array; modo: "ergue" | "anda" | "vela" | "sai"; papel: Papel; u: number; dur: number; espera: number; costas: boolean;
  x: number; z: number; f: number; v: number; L: Lugar; A: Anda; /** Relógio dele. */ t: number; /** Desenhado no quadro. */ n: number; feito: number; com: Ficha | null; lig: Lig; ab: number; monta: number; /** Metros desde o último barranco. */ plano: number; junto: number; ex: P3; vv: number; maos: Float64Array; troca: boolean; bo: number; dt: number; /** Quem ele levava morreu. */ luto: boolean; /** Quanto faltou às mãos do abraço, em metros. */ falta: number; /** Coronha e boca do fuzil no chão, de onde ele se levanta. */ arma: Float32Array;
}
const nova = (): Ficha => ({ s: null as unknown as Soldier, i: -1, E: novoCorpo(), g: new Vivo(1, false), antes: new Float32Array(NJ * 3), de: guarda(new Float32Array(NJ * 3)), para: guarda(new Float32Array(NJ * 3)), c: new Float32Array(NJ * 3), modo: "anda", papel: 0, u: 0, dur: 1, espera: 0, costas: false, x: 0, z: 0, f: 0, v: 0, L: { x: 0, z: 0, f: 0, v: 0, y: 0, arfa: null, lado: null }, A: { x: 0, z: 0, f: 0, v: 0, k: 1, mau: -1 }, t: 0, n: -9, feito: -9, com: null, lig: 1, ab: 0, monta: 0, plano: 9, junto: 0, ex: [0, 1, 0], vv: 0, maos: new Float64Array(6), troca: false, bo: 0, dt: 0, luto: false, falta: 0, arma: new Float32Array(6) });
const papelDe = (s: Soldier): Papel => {
  if (s.act === "ampara" && s.st === "ok" && s.help) { const w = s.help; if (w.st !== "down" || !s.ergue || s.pose === 2) return 0; return w.anda === 2 ? 2 : 3; }
  if (s.st !== "down" || s.lift > 0.05) return 0; const h = s.helper; if (h && h.act === "ampara" && h.st === "ok" && h.help === s && h.ergue && s.anda !== 2) return 4; return s.pose !== 2 && formaDe(s) !== "" ? 1 : 0;
};

export class Amparo {
  private m: MeiosAmparo; private chaoDe: Pick<Derruba, "ocupa">; private F = new Map<number, Ficha>(); private livres: Ficha[] = []; private T = new Float32Array(21); private aux = new Float32Array(NJ * 3); private G: Guardado = guarda(new Float32Array(NJ * 3)); private molde = new Vivo(1, false);
  private fino: Altura; private grosso: Altura; private n = 0; private alfa = 1;
  constructor(m: Meios | MeiosAmparo, chao: Pick<Derruba, "ocupa">, alt?: Altura) { this.m = m as MeiosAmparo; this.chaoDe = chao; this.fino = alt ?? ((x, z) => m.chao(x, z)); this.grosso = (x, z) => m.S.ter.at(x, z); }

  comeca(q: Quadro) {
    this.n = q.n; const dt = q.dt; if (!(dt > 0)) return; this.alfa = (q as Q).alfa ?? 1; const { m, F } = this, men = m.S.men;
    for (let n = 0; n < men.length; n++) {
      const s = men[n]; if (s.st !== "down" && s.act !== "ampara") continue; const p = papelDe(s), i = s.id; if (!p || m.visto(i) < 0.02 || this.chaoDe.ocupa(i) || m.noCavalo(i)) continue; let f = F.get(i); if (f && f.s !== s) { this.solta(f); f = undefined; }
      if (!f) { const k = m.medida(i); if (!k || !m.onde(i)) continue; f = this.livres.pop() ?? nova(); f.s = s; f.i = i; F.set(i, f); this.nasce(f, k, p, false); } else if (f.n < f.feito || f.modo === "sai" || f.modo === "vela") this.nasce(f, f.g.k, p, f.n >= f.feito); f.papel = p; f.feito = q.n; // o último quadro não o desenhou por aqui: recomeça de onde está
    }
    for (const f of F.values()) {
      if (f.feito === q.n) continue; const s = f.s; if (this.chaoDe.ocupa(f.i) || s.st === "gone" || s.st === "dead" || m.visto(f.i) < 0.02 || m.noCavalo(f.i)) { this.solta(f); continue; }
      if (f.modo !== "sai" && f.modo !== "vela") { if ((f.luto || f.com?.s.st === "dead") && s.st === "ok" && s.pose !== 2 && !s.foe) { f.modo = "vela"; f.u = 0; f.dur = VELA; } else this.sai(f); f.com = null; f.ab = 0; }
      this.parte(f, dt); if ((f.u += dt / f.dur) >= 1) { if (f.modo === "vela") this.sai(f); else { const [x, z] = this.alvo(s), longe = hyp(f.x - x, f.z - z) > 0.12, r = f.L; this.solta(f); if (longe && s.st !== "evac") m.ficha(f.i, r.x, r.z, r.f, 0); continue; } } f.feito = q.n;
    }
    // pares: quem leva, e o outro
    for (const f of F.values()) if (f.modo !== "sai" && f.modo !== "vela") { const s = f.s, o = f.papel === 2 || f.papel === 3 ? s.help : s.par && s.par.par === s ? s.par : s.helper?.act === "ampara" && s.helper.help === s ? s.helper : null, c = o ? F.get(o.id) : undefined; const novo = c && c.modo !== "sai" && c.modo !== "vela" ? c : null; if (novo !== f.com) { f.com = novo; f.ab = 0; f.monta = 0; f.junto = 0; f.lig = 1; f.troca = false; } }
    for (const f of F.values()) if (f.modo !== "sai" && f.modo !== "vela") { const g = f.com && !this.guia(f) ? f.com : f; if (g === f) this.anda(f, f.com, dt); }
  }
  private guia(f: Ficha) { return f.papel === 2 || f.papel === 3 || (f.papel === 1 && f.s.anda === 1 && !f.s.lado); }
  /** Volta à pose de sempre, seja qual for: deitado, na esteira ou de pé. */
  private sai(f: Ficha) { const s = f.s; f.modo = "sai"; f.u = 0; f.dur = s.st === "evac" ? 1.3 : s.pose === 2 ? 0.75 : 0.55; guarda(f.g.p, f.de); f.de.s = undefined; }
  /** Quem vela recua um passo; quem sai acompanha o seu lugar na simulação, e o corpo de onde ele parte vai junto. */
  private parte(f: Ficha, dt: number) {
    const s = f.s, x = f.x, z = f.z; if (f.modo === "vela") { const A = f.A; this.vai(f, x - sin(f.f), z - cos(f.f), f.f, 0.45, dt); A.x = f.x; A.z = f.z; A.f = f.f; A.v = f.v; A.borda = 0; f.antes.set(f.g.p); const n = min(8, ceil(dt * 30 - 1e-6)) || 1; for (let e = 0; e < n; e++) vela(f.E, f.g.p, A, this.fino, dt / n); this.poe(f, dt); return; }
    const [X, Z] = this.alvo(s); this.vai(f, X, Z, s.pface + angDiff(s.pface, s.face) * this.alfa, s.st === "evac" ? 1.2 : s.v + 0.9, dt); f.de.h[0] += f.x - x; f.de.h[2] += f.z - z; const L = f.L; L.x = f.x; L.z = f.z; L.f = f.f; L.v = f.v; f.vv = dt;
  }
  private solta(f: Ficha) { this.F.delete(f.i); if (f.com?.com === f) { f.com.luto = f.s.st === "dead"; f.com.com = null; f.com.ab = 0; } f.com = null; this.livres.push(f); }
  /** Começa do corpo que se vê: de pé, segue dali; no chão, levanta-se. */
  private nasce(f: Ficha, k: number, papel: Papel, segue: boolean) {
    const { m } = this, { g, s, A } = f, p = g.p, H = this.fino; g.k = k; if (!segue) { m.juntas(s, g); g.arruma(2); } const o = m.onde(f.i), v = vez(s), r = (c: number) => sorte(s.name, c, v); f.x = p[0]; f.z = p[2]; f.f = o ? o.f : s.face; f.v = o ? min(2, o.v) : 0; f.antes.set(p); f.com = null; f.luto = false; f.dt = 0; for (let e = 0; e < 6; e++) f.arma[e] = p[J.butt * 3 + e]; f.ab = 0; f.monta = 0; f.plano = 9; f.bo = 0; f.vv = 0; f.junto = 0; f.lig = 1; f.troca = false; f.ex[0] = 0; f.ex[1] = 1; f.ex[2] = 0;
    A.k = k; A.mau = s.st !== "down" ? -1 : (s.hurt | s.gib) & 8 ? 0 : (s.hurt | s.gib) & 16 ? 1 : -1; A.m = s.hurt & 4 ? 1 : s.hurt & 2 ? 0 : r(60) < 0.5 ? 0 : 1; A.di = (r(62) - 0.5) * 0.21; A.pas = 0.92 + 0.16 * r(63); A.manco = 0.7 + 0.3 * r(64); A.alt = (r(65) - 0.5) * 0.07 + (s.st !== "down" || s.hurt & 6 ? 0 : s.onde === 32 ? 0.15 : s.onde === 64 ? -0.03 : 0); /* a mão no peito ou na barriga */ A.cab = s.st === "down" ? 0.09 + 0.35 * r(66) : 0.1; A.torce = 0; A.baixo = 0; A.borda = 0; A.arma = s.rank === 0 && !s.medic && !s.gun && !s.c.band; f.t = 60 * r(67);
    const chao = H(p[0], p[2]); if (p[4] - chao < 0.62 * k || (p[1] - chao < 0.42 * k && p[4] - p[1] < 0.4 * k)) {
      f.modo = "ergue"; f.u = 0; f.espera = papel === 4 ? MAOS : 0; f.dur = papel === 4 ? ERGUIDO : SOBE; f.costas = peito(p) > -0.1; guarda(p, f.de); f.de.s = undefined; const e = f.costas ? -1 : 1, dx = (p[3] - p[0]) * e, dz = (p[5] - p[2]) * e; if (hyp(dx, dz) > 0.2 * k) f.f = atan2(dx, dz); zera(f.E);
    } else { f.modo = "anda"; f.u = 1; assume(f.E, p, f.f, k, H); }
    f.E.P.u = (s.id * 0.618034 + 0.1 * r(68)) % 1; // vizinhos em fases bem separadas
  }
  private al: [number, number] = [0, 0];
  /** Lugar dele na simulação, entre um passo e outro. */
  private alvo(s: Soldier) { const a = this.alfa; this.al[0] = s.px + (s.x - s.px) * a; this.al[1] = s.pz + (s.z - s.pz) * a; return this.al; }
  /** Leva `f` ao ponto, no máximo a `v` m/s, e o vira para `rumo`. Quem ficou longe demais aparece lá. */
  private vai(f: Ficha, x: number, z: number, rumo: number, v: number, dt: number) { let dx = x - f.x, dz = z - f.z; const d = hyp(dx, dz), t = d > 4 ? d : v * dt; if (d > t) { dx *= t / d; dz *= t / d; } f.x += dx; f.z += dz; const w = d > 4 ? 0 : hyp(dx, dz) / dt; f.v += (w - f.v) * min(1, dt * 10); f.f += max(-2.5 * dt, min(2.5 * dt, angDiff(f.f, rumo) * min(1, dt * 7))); }
  /** Há barranco a meio metro, à frente ou atrás? */
  private barranco(f: Ficha, H: Altura) { const h = H(f.x, f.z), c = cos(f.f) * 0.5, s = sin(f.f) * 0.5; return abs(H(f.x + s, f.z + c) - h) > 0.5 || abs(H(f.x - s, f.z - c) - h) > 0.5; }
  private vida(f: Ficha, H: Altura, dt: number) {
    const { A, s } = f, so = 1 - 0.8 * max(f.ab, f.monta, f.com ? f.com.ab : 0, f.com ? f.com.monta : 0); f.t += dt; const r = (c: number) => sorte(s.name, c, vez(s)), T = 14 + 16 * r(69), t = f.t % T, D = 0.8 + 0.8 * r(70), O = 20 + 20 * r(71), o = f.t % O; A.torce = (r(72) < 0.5 ? -0.42 : 0.42) * rampa(o, 0, 0.6) * (1 - rampa(o, 1.3, 2)) * so; // pára um instante para respirar, só no tronco; de vez em quando olha para trás
    A.di = (r(62) - 0.5) * 0.21 * so + 0.13 * so * rampa(t, 0, 0.35) * (1 - rampa(t, D, D + 0.4)) + 0.012 * sin(f.t * 2.1); const b = this.barranco(f, H); f.plano = b ? 0 : f.plano + f.v * dt; f.bo += max(-2.5 * dt, min(2.5 * dt, (b ? 1 : 0) - f.bo)); A.borda = f.bo;
  }
  private so(f: Ficha, p: Float32Array, H: Altura, dt: number) { const { A, E } = f; if (f.papel === 2 || f.papel === 3) livre(E, p, A, H, dt); else if (A.mau >= 0 && A.arma !== false) muleta(E, p, A, H, dt); else curvado(E, p, A, H, dt); }

  /** Andou sem ser desenhado, fora da vista: o corpo inteiro reaparece com ele, com os pés debaixo de si. */
  private pula(f: Ficha) {
    const [X, Z] = this.alvo(f.s), dx = X - f.x, dz = Z - f.z; if (hyp(dx, dz) <= 4) return; const H = this.fino, dy = H(X, Z) - H(f.x, f.z), { g, E } = f, P = E.P, p = g.p; f.x = X; f.z = Z; for (let e = 0; e < p.length; e += 3) { p[e] += dx; p[e + 1] += dy; p[e + 2] += dz; } for (let e = 0; e < 6; e += 3) { f.arma[e] += dx; f.arma[e + 1] += dy; f.arma[e + 2] += dz; }
    f.de.h[0] += dx; f.de.h[1] += dy; f.de.h[2] += dz; E.y += dy; P.px += dx; P.pz += dz; for (const L of [P.x, P.de]) for (let e = 0; e < 6; e += 3) { L[e] += dx; L[e + 1] += dy; L[e + 2] += dz; } if (f.modo === "anda") P.ok = false; /* os pés vão junto mesmo se ele está parado e não os torna a plantar já */ P.ar[0] = P.ar[1] = P.ajeita = false;
  }
  private anda(g: Ficha, w: Ficha | null, dt: number) {
    this.pula(g); if (w && hyp(w.x - g.x, w.z - g.z) > 3) this.pula(w); /* junto de quem o guia, vai com ele: saltar sozinho o jogaria longe a cada quadro */ const { m } = this, longe = m.dist(g.i), H = longe > LONGE ? this.grosso : this.fino; g.dt += dt; if ((longe > RARO || (m.fora?.(g.i) && (!w || m.fora(w.i)))) && g.modo === "anda" && (!w || (w.modo === "anda" && (g.ab >= 1 || g.monta >= 1))) && (this.n + g.i) % 3) { const [X, Z] = this.alvo(g.s), dx = X - g.x, dz = Z - g.z; if (hyp(dx, dz) < 1) { this.desliza(g, dx, dz, dt); if (w) this.desliza(w, dx, dz, dt); } return; } dt = g.dt; g.dt = 0; if (w) w.dt = 0; // ao longe, uma conta em três
    const n = min(8, ceil(dt * 30 - 1e-6)) || 1, h = dt / n, gx = g.x, gz = g.z, gf = g.f; let wx = 0, wz = 0, wf = 0; g.antes.set(g.g.p); if (w) { wx = w.x; wz = w.z; wf = w.f; w.antes.set(w.g.p); }
    // lugares
    this.vida(g, H, dt); if (w) this.vida(w, H, dt); { const s = g.s; let [x, z] = this.alvo(s), rumo = s.pface + angDiff(s.pface, s.face) * this.alfa; if (g.papel === 3 && w) { rumo = atan2(w.x - g.x, w.z - g.z) - (w.modo === "anda" ? ((s.lado || 1) * PI) / 2 : 0); if (w.modo === "ergue") { const c = cos(w.f), n = sin(w.f), l = (g.x - w.x) * c - (g.z - w.z) * n < 0 ? -0.78 : 0.78, a = w.costas ? -0.15 : 0.15; x = w.x + c * l + n * a; z = w.z - n * l + c * a; } else { x = g.x; z = g.z; } } if (g.modo === "ergue" && g.u < 0.6) { x = g.x; z = g.z; rumo = g.f; } this.vai(g, x, z, rumo, g.bo > 0.2 ? 0.5 : s.v + 0.9, dt); }
    if (w) {
      const s = w.s, forma = g.papel === 2 || g.papel === 3 ? g.s.lado || 1 : s.lado || 1, vala = min(g.plano, w.plano) < 1, quer: Lig = formaDe(s) === "costas" ? 3 : vala ? 0 : (forma as Lig); g.ab = max(0, min(1, g.ab));
      if (g.lig !== quer) { g.ab = max(0, g.ab - dt / SOLTA); if (g.monta > 0) { if (g.monta >= 1 || g.lig === 3) { this.desmonta(w); g.monta = 0; } } if (g.ab <= 0) g.lig = quer; }
      const l = g.lig, c = cos(g.f), n2 = sin(g.f), dl = l === 1 || l === -1 ? (PAR.d + 0.2 * (1 - suave(g.ab * 1.5))) * MED * l : 0 /* afastado enquanto o braço sobe, para não o passar pelo corpo do outro */, dr = l === 0 ? 1.15 : l === 2 ? FILA.d * MED : l === 3 ? 0.44 : (PAR.r + 0.2 * (1 - rampa(g.ab, 0.55, 0.95))) * MED /* e atrás, para o braço passar por trás do pescoço */, X = g.x + c * dl - n2 * dr, Z = g.z - n2 * dl - c * dr, [sx, sz] = this.alvo(s), perto = hyp(sx - g.s.x, sz - g.s.z) < 1.3 && w.modo === "anda" && (g.papel !== 3 || w.u >= 1);
      if (w.modo === "ergue" && w.u < 0.6) this.vai(w, w.x, w.z, w.f, 0, dt); else if (perto) { const vel = w.bo > 0.2 ? 0.5 : g.v + (g.junto < 1.2 ? 0.7 : 0.9); this.vai(w, X, Z, g.f, vel, dt); } else this.vai(w, sx, sz, s.face, s.v + 0.9, dt);
      const d = hyp(X - w.x, Z - w.z); g.junto = d; if (perto && g.lig === quer && l !== 0) { if (l === 3) { if (g.monta > 0 || (d < 0.25 && abs(angDiff(w.f, g.f)) < 0.7)) { if (g.monta === 0) { guarda(w.g.p, w.de); w.de.s = undefined; } g.monta = min(1, g.monta + dt / MONTA); } } else if (d < 0.2 && abs(angDiff(w.f, g.f)) < 0.5) g.ab = min(1, g.ab + dt / ABRACA); else if (d > 0.45) g.ab = max(0, g.ab - dt / SOLTA); }
    }
    let N: Float64Array | null = null; for (let e = 1; e <= n; e++) {
      const u = e / n, A = g.A; A.x = gx + (g.x - gx) * u; A.z = gz + (g.z - gz) * u; A.f = gf + angDiff(gf, g.f) * u; A.v = g.v; if (!w) { if (g.modo === "ergue") this.levanta(g, H, h); else this.so(g, g.g.p, H, h); continue; }
      const B = w.A, l = g.lig, sao = g.papel === 2 || g.papel === 3; B.x = wx + (w.x - wx) * u; B.z = wz + (w.z - wz) * u; B.f = wf + angDiff(wf, w.f) * u; B.v = w.v;
      if (g.modo === "ergue" || w.modo === "ergue") { if (w.modo === "ergue") this.levanta(w, H, h); else this.so(w, w.g.p, H, h); if (g.modo === "ergue") this.levanta(g, H, h); else if (sao) this.maos(g, w, H, h); else this.so(g, g.g.p, H, h); continue; }
      if (l === 3 && g.monta > 0) { N = costas(g.E, g.g.p, A, w.E, w.c, B.k, H, h, suave(g.monta)); w.de.h[0] += (g.x - gx) / n; w.de.h[2] += (g.z - gz) / n; if (g.monta < 1) mistura(w.de, guarda(w.c, w.para), suave(g.monta), w.g.p, 0.12), this.abre(w, g.E.b.rt, rampa(g.monta, 0, 0.3) * (1 - rampa(g.monta, 0.55, 1))); else w.g.p.set(w.c); }
      else if ((l === 1 || l === -1) && (g.ab > 0 || g.junto < 1.4)) N = par(g.E, g.g.p, A, w.E, w.g.p, B, l, H, h, !sao, g.ab); else if (l === 2 && (g.ab > 0 || g.junto < 1.4)) N = fila(g.E, g.g.p, A, w.E, w.g.p, B, g.s.lado === -1 ? -1 : 1, H, h, !sao, g.ab); else { this.so(g, g.g.p, H, h); this.so(w, w.g.p, H, h); }
    }
    g.falta = N && (g.ab >= 1 || g.monta >= 1) ? max(N[0], N[1], N[2], N[3]) : 0; this.poe(g, dt); if (w) this.poe(w, dt);
  }
  /** Fecha a conta do quadro: nada corre mais que gente, e o lugar que as outras partes do desenho leem. */
  private poe(f: Ficha, dt: number) { if (f.bo > 0 || (f.com && f.com.bo > 0)) this.pisa(f.g, min(1, 2 * max(f.bo, f.com ? f.com.bo : 0))); const p = f.g.p, a = f.antes, V = 5 + min(1.2, f.v), M = (V * dt) ** 2; for (let e = 0; e < p.length; e += 3) if ((p[e] - a[e]) ** 2 + (p[e + 1] - a[e + 1]) ** 2 + (p[e + 2] - a[e + 2]) ** 2 > M) { freia(p, a, dt, V); f.g.arruma(3); break; } f.vv = dt; const X = f.E.ex; if (f.modo === "ergue" || (f.com && !this.guia(f) && f.com.monta > 0)) this.rola(f, X[0], X[1], X[2], min(1, dt * 5)); else { f.ex[0] = X[0]; f.ex[1] = X[1]; f.ex[2] = X[2]; } const L = f.L; L.x = f.x; L.z = f.z; L.f = f.f; L.v = f.v; L.y = 0; }
  private desliza(f: Ficha, dx: number, dz: number, dt: number) { const p = f.g.p; f.antes.set(p); f.x += dx; f.z += dz; for (let e = 0; e < p.length; e += 3) { p[e] += dx; p[e + 2] += dz; } const X = f.E.P.x; X[0] += dx; X[2] += dz; X[3] += dx; X[5] += dz; f.E.P.px += dx; f.E.P.pz += dz; f.vv = dt; f.L.x = f.x; f.L.z = f.z; }
  /** Ao subir, os joelhos abrem para passar por fora dos quadris de quem leva. */
  private abre(w: Ficha, r: Float64Array, u: number) { const g = w.g, p = g.p, d = 0.46 * u * g.k; for (const j of PERNAS) { const s = j === J.knL || j === J.ftL ? -d : d; for (let e = 0; e < 3; e++) p[j * 3 + e] += r[e] * s; } g.arruma(6); }
  /** Larga-o das costas: dali em diante ele está de pé, com o corpo que tem. */
  private desmonta(w: Ficha) { const p = w.g.p; w.x = p[0]; w.z = p[2]; assume(w.E, p, w.f, w.g.k, this.fino); }
  /** Do chão à pose curvada: os dois tempos de `levantar.ts`, entre o corpo que se via e o de `andante.ts`. */
  private levanta(f: Ficha, H: Altura, dt: number) {
    if (f.espera > 0) { f.espera -= dt; return; } const { A, g } = f, q = this.aux, G = this.G, b = J.butt * 3; f.u = min(1, f.u + dt / f.dur); const u = f.u; this.so(f, f.c, H, dt); levanta(this.T, u, f.costas, FIM); juntasDe(this.T, A.x, A.z, A.f, g.k, H, q);
    const w = suave((u - 0.45) / 0.35); let l = 0; for (let e = b; e < b + 6; e++) q[e] = f.arma[e - b] + (f.c[e] - f.arma[e - b]) * w; for (let e = b; e < b + 3; e++) l += (q[e + 3] - q[e]) ** 2; l = (1.3 * g.k) / (Math.sqrt(l) || 1); for (let e = b; e < b + 3; e++) q[e + 3] = q[e] + (q[e + 3] - q[e]) * l; // a arma fica no chão até ele a pegar
    mistura(f.de, guarda(q, G), suave(u / 0.22), g.p, 0); if (u > 0.6) { G.s = undefined; guarda(g.p, G); mistura(G, guarda(f.c, f.para), suave((u - 0.6) / 0.4), g.p, 0); } if (u >= 1) f.modo = "anda";
  }
  /** O amigo abaixado junto dele: uma mão em cada ombro, e os dois sobem juntos. */
  private maos(g: Ficha, w: Ficha, H: Altura, dt: number) { const p = w.g.p, M = g.maos, c = cos(g.A.f), s = sin(g.A.f), a = J.shL * 3, b = J.shR * 3, da = (p[a] - g.A.x) * c - (p[a + 2] - g.A.z) * s, db = (p[b] - g.A.x) * c - (p[b + 2] - g.A.z) * s; if (abs(da - db) > 0.08) g.troca = da > db; for (let e = 0; e < 2; e++) { const j = (e === 1) === g.troca ? a : b; for (let r = 0; r < 3; r++) M[e * 3 + r] = p[j + r]; M[e * 3 + 1] += 0.03; } acode(g.E, g.g.p, g.A, 1 - suave((w.u - 0.15) / 0.75), M, H, dt); }

  lugar(i: number): Lugar | null { const f = this.F.get(i); return f ? f.L : null; }
  mexe(i: number) { return this.F.has(i); }
  /** Tem alguém às costas, ou subindo a elas. */
  leva(i: number) { const f = this.F.get(i); return !!f && !!f.com && this.guia(f) && f.lig === 3 && f.monta > 0.3; }
  /** Às costas do amigo, o fuzil dele estaria no lugar do outro: não se desenha. */
  semArma(i: number) { const f = this.F.get(i), c = f?.com; return !!f && !!c && !this.guia(f) && c.lig === 3 && c.monta >= 1; }
  /** Depois de as peças dele estarem escritas. */
  veste(s: Soldier, dt: number) {
    const f = this.F.get(s.id); if (!f) return; const { m } = this, g = f.g;
    if (dt > 0 && f.modo === "sai") { const r = this.molde; r.k = g.k; m.juntas(s, r); f.antes.set(g.p); mistura(f.de, guarda(r.p, f.para), suave(f.u), g.p, 0); freia(g.p, f.antes, dt, 6); g.arruma(4); this.pisa(g, 1 - suave((f.u - 0.8) / 0.2)); this.rola(f, 0, 1, 0, suave((f.u - 0.4) / 0.6) * 0.15); }
    f.n = this.n; m.veste(s, g, f.ex);
  }
  /** Nenhuma junta fica sob o chão, no caminho entre duas poses. */
  private pisa(g: Vivo, w: number) { const { p, k } = g, H = this.fino; for (let n = 0; n < 6; n++) { let foi = false; for (let e = 0; e < J.butt * 3; e += 3) { const h = H(p[e], p[e + 2]) + 0.045 * k - p[e + 1]; if (h > 0.02) { p[e + 1] += h * w; foi = true; } } if (!foi) return; g.arruma(8); } }
  /** O fuzil muda de rumo sem girar em si, e o lado de cima procura aos poucos o que lhe pedem; `w`: quanto. */
  private rola(f: Ficha, a: number, b: number, c: number, w: number) { const p = f.g.p, o = J.butt * 3, X = f.ex; let x = p[o + 3] - p[o], y = p[o + 4] - p[o + 1], z = p[o + 5] - p[o + 2], l = hyp(x, y, z) || 1; x /= l; y /= l; z /= l; const q = a * x + b * y + c * z; if (abs(q) < 0.9) { X[0] += (a - q * x) * w; X[1] += (b - q * y) * w; X[2] += (c - q * z) * w; } const d = X[0] * x + X[1] * y + X[2] * z; X[0] -= x * d; X[1] -= y * d; X[2] -= z * d; l = hyp(X[0], X[1], X[2]); if (l < 0.05) { X[0] = y; X[1] = -x; X[2] = 0.1; l = hyp(X[0], X[1], X[2]); } X[0] /= l; X[1] /= l; X[2] /= l; }
  /** Morreu de pé: o corpo solto, com a velocidade que trazia. */
  morre(i: number): Rag | undefined { const f = this.F.get(i); if (!f) return undefined; const g = f.g, v = new Vivo(g.k, false); v.p.set(g.p); const h = (v as unknown as { h: number }).h || 1 / 60, q = f.vv > 0 ? min(1, h / f.vv) : 0; for (let e = 0; e < g.p.length; e++) v.o[e] = g.p[e] - max(-0.04, min(0.04, (g.p[e] - f.antes[e]) * q)); this.solta(f); return v.morre(); }
  /** Para os testes e a vitrine: em que passagem ele está, com quem e quanto do abraço está feito. */
  estado(i: number) { const f = this.F.get(i); if (!f) return null; const c = f.com, g = c && !this.guia(f) ? c : f; return { modo: f.modo, com: c ? c.i : -1, lig: g.lig, ab: g.lig === 3 ? g.monta : g.ab, falta: g.falta, fase: f.E.P.u, vala: f.bo, topo: f.ex }; }
  esquece(i: number) { const f = this.F.get(i); if (f) this.solta(f); }
}
