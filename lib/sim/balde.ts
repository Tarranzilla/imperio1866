// Baldes d'água: homens da vala apagam o fogo que ameaça o que é deles, com a água dos barris de campanha, dos dormitórios, das áreas de descanso, dos postos de enfermaria e do hospital.
// Só chama gente o fogo que está perto de uma trincheira ocupada (ou de um posto montado) e que tem por onde chegar lá: pelo vento e pelo mato no caminho. O da mata e o do campo ardem sozinhos.
// O balde apaga ou esfria poucas casas e deixa a terra molhada; quem o leva joga a uns três ou quatro metros, do lado de cá, e larga tudo se o inimigo aparece.
import { clamp, hypot } from "./rng.ts";
import { D, HOSPITAL, W, type Trench } from "./terrain.ts";
import { STUFF } from "./homes.ts";
import { V0, V1, VB, local, margem, mundo, noCorredor, type Comodo } from "./comodo.ts";
import { sorte } from "./gente.ts";
import type { Posto } from "./postos.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier } from "./types.ts";
import { FC, FW, WIND } from "./wild.ts";

/** Até onde o fogo conta (o posto não tem gente à mão: o alarme é dado de mais longe), a nota que chama gente, e a que ainda segura quem já está na faina. */
export const PERTO = 11, PERTO_POSTO = 16, LIMIAR = 0.38, SEGURA = 0.24;
/** Distância da água ao fogo, do homem à água e, se o ameaçado é um posto, da companhia mais próxima até ele; inimigo conhecido a menos de `LIVRE` m da companhia: ninguém sai. A menos de `LARGA`: quem saiu volta. */
const AGUA = 45, HOMEM = 32, POSTO = 55, LIVRE = 200, LARGA = 130;
/** Com o barril ao pé da vala a ida é curta e quase toda coberta: o inimigo pode estar mais perto, e os outros podem estar atirando nele de longe. */
const AO_PE = 6, LIVRE_PE = 120, LARGA_PE = 75;
/** Metros à frente da vala: até onde se busca água, até onde se pisa para jogar, e onde quem está na faina larga tudo. E o receio que fecha o caminho entre a água e o que se defende. */
const BUSCA = 2.5, PISA = 3.4, FRENTE = 4, FECHA = 0.66;
/** A vala nua é de terra: o fogo que vai para um cômodo ou um móvel pesa mais. */
const VALA = 0.9;
/** Cada barril: baldes de água que cabem, segundos para voltar um, e baldes de madeira ao lado. */
export const CABE_BARRIL = 8;
const BARRIL = { barril: { cabe: CABE_BARRIL, volta: 40, baldes: 3 }, comodo: { cabe: 8, volta: 28, baldes: 4 }, posto: { cabe: 6, volta: 24, baldes: 3 }, hospital: { cabe: 14, volta: 9, baldes: 4 } } as const;
/** Segundos de encher, de jogar (a água sai em `SOLTA`) e de voo da água. */
const JOGA = 1.5, SOLTA = 0.85, VOO = 0.5;

export interface Agua { k: keyof typeof BARRIL; side: Side; x: number; z: number; /** Rumo de quem enche para o barril. */ f: number; cheia: number; baldes: number; dono: object; ruim: boolean; /** Onde se fica junto dele: nos dois primeiros enche-se; nos outros, espera-se a vez. */ lug?: { x: number; z: number }[] }
export type Fase = "ouve" | "vai" | "enche" | "leva" | "joga" | "volta" | "devolve" | "foge";
interface Foco { t: Trench | null; p: Posto | null; side: Side; nota: number; x: number; z: number; /** Onde arde, quanto ameaça, quanto já queimou, e o ponto ameaçado. */ casas: { x: number; z: number; n: number; vida: number; nx: number; nz: number }[]; calmo: number; grito: number; fim: boolean }
/** O serviço de um homem. `px`, `pz`: de onde joga; `ax`, `az`: onde a água cai. */
export interface Faina { s: Soldier; foco: Foco; a: Agua; fase: Fase; t: number; dur: number; /** Com o balde na mão; com água; e se acabou de apanhá-lo do chão. */ tem: boolean; cheio: boolean; novo: boolean; px: number; pz: number; ax: number; az: number; mira: boolean; reve: number; desde: number; /** Segundos sem sair do lugar (`rx`, `rz`) querendo andar: o fogo cortou o caminho. */ preso: number; rx: number; rz: number; /** Quando se enroscou na quina de uma porta. */ eixo: number; /** O lugar dele junto ao barril; -1: nenhum. */ vaga: number; /** Não há água para outra viagem: vai só devolver o balde. */ basta: boolean }
export interface Caido { x: number; z: number; f: number; t: number }

export class Balde {
  aguas: Agua[] = []; fainas = new Map<Soldier, Faina>(); caidos: Caido[] = []; focos: Foco[] = [];
  /** Gritos curtos de quem combate o fogo; o jogo os mostra como balões. */
  gritos: { s: Soldier; txt: string; t: number }[] = [];
  /** Para os testes: chamados, baldes jogados, casas apagadas, peças salvas, fainas largadas às pressas; `longe`: a maior distância de um chamado ao que ele defende. */
  conta = { chamados: 0, homens: 0, jogados: 0, apagadas: 0, pecas: 0, largam: 0, longe: 0 };
  private S: Sim; private rel = 0; private voos: { t: number; x: number; z: number; dx: number; dz: number }[] = []; private donos = new Map<object, Agua>(); private aviso = new Map<Company, number>(); /** Quem largou o balde às pressas não volta logo. */ private pausa = new Map<Soldier, number>();
  constructor(S: Sim) { this.S = S; }

  // ---------- a água ----------
  /** O lugar do barril dentro do cômodo: junto à parede dos fundos, fora da passagem e longe dos móveis. */
  private noComodo(c: Comodo) {
    const s = c.tipo === "descanso" ? (c.dir > c.esq || c.dir === c.esq ? 1 : -1) * 0.95 : 0; let v = V1 - 0.34; while (v > 6 && margem(c, s, v) > -0.34) v -= 0.05; return { ...mundo(c, s, v), f: c.f + Math.PI };
  }
  fontes() {
    const S = this.S, L: Agua[] = [], poe = (dono: object, k: Agua["k"], side: Side, p: { x: number; z: number; f: number }, ruim = false, tem?: number) => { let a = this.donos.get(dono); if (!a || hypot(a.x - p.x, a.z - p.z) > 0.5) { a = { k, side, ...p, cheia: tem ?? BARRIL[k].cabe, baldes: BARRIL[k].baldes, dono, ruim }; for (const q of this.fainas.values()) if (q.a.dono === dono) q.a = a; this.donos.set(dono, a); } a.ruim = ruim; a.side = side; L.push(a); };
    for (const h of S.homes.all.values()) for (const q of h.salas) if (q.com && q.fez) { const it = h.L.find((o) => o.com === q.com); if (it) poe(q.com, "comodo", it.side, this.noComodo(q.com), S.wild.alight && this.quente(q.com)); }
    for (const m of S.med) for (const p of m.postos.prontos) { const f = p.side ? 1 : -1; poe(p, "posto", p.side, { x: p.x + 1.9, z: p.z - f * 3.4, f: Math.PI / 2 }, p.perigo); }
    HOSPITAL.forEach((h, k) => poe(h, "hospital", k as Side, { x: h.x + 10.6, z: h.z + 1.5, f: Math.PI / 2 }));
    for (const B of S.barris.todos) for (const b of B) if (b.posto) { poe(b, "barril", b.side, { x: b.x, z: b.z, f: b.face - Math.PI / 2 }, false, b.n); b.n = this.donos.get(b)!.cheia; }
    if (this.donos.size > L.length) for (const [k, a] of this.donos) if (!L.includes(a)) this.donos.delete(k); this.aguas = L;
  }
  /** Fogo dentro do cômodo ou à porta dele: ali não se busca água. */
  private quente(c: Comodo) { const F = this.S.wild; for (const [a, v] of [[0, 2.4], [0, 4], [0, 5.6], [0, V1], [c.a0 / 2, 6.4], [c.a1 / 2, 6.4]]) { const p = mundo(c, a, v); if (F.glowAt(p.x, p.z) > 0.2 || F.medo[((p.z / FC) | 0) * FW + ((p.x / FC) | 0)] > 0.86) return true; } return false; }
  /** Os lugares em pé junto ao barril: dois enchem ao mesmo tempo; quem espera fica em leque atrás deles, cada um no seu ponto, fora dos móveis. */
  private lugares(a: Agua) {
    if (a.lug) return a.lug; const S = this.S, T = S.ter, c = a.k === "comodo" ? (a.dono as Comodo) : null, M = c ? S.homes.items.filter((o) => o.com === c) : [], g0 = a.f + Math.PI, em = (g: number, r: number) => ({ x: a.x + Math.sin(g0 + g) * r, z: a.z + Math.cos(g0 + g) * r }), L: { x: number; z: number }[] = [];
    const serve = (p: { x: number; z: number }) => { if (!c) return T.H[T.idx(p.x, p.z)] > 0.05 && T.cov[T.idx(p.x, p.z)] < 0.7; const [u, v] = local(c, p.x, p.z); if (margem(c, u, v) > -0.28 && !noCorredor(c, u, v, -0.3)) return false; if (c.tipo === "dormitorio" && v < VB && !noCorredor(c, u, v)) return false; return !M.some((o) => (o.k === "banco" ? o.seats.some((q) => hypot(q.x - p.x, q.z - p.z) < 0.55) : hypot(o.x - p.x, o.z - p.z) < (o.k === "poste" ? 0.35 : o.k === "bau" || o.k === "lenha" ? 0.6 : o.k === "mesa" || o.k === "fogueira" ? 0.8 : 0))); };
    for (const l of [-1, 1]) L.push([0.75, 0.95, 0.55, 1.2].map((g) => em(l * g, 0.72)).find(serve) ?? em(l * 0.75, 0.72));
    for (const r of [1.35, 1.7, 2.1, 2.5, 3, 3.5]) for (const g of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4]) { const p = em(g, r); if (L.length < 7 && serve(p) && !L.some((q) => hypot(q.x - p.x, q.z - p.z) < 0.85)) L.push(p); } return (a.lug = L);
  }
  /** O melhor lugar vago junto ao barril para este homem. Quem espera conta como ocupante, e passa à frente quando um dos dois primeiros vaga. */
  private vaga(f: Faina) { const L = this.lugares(f.a), usa = new Set<number>(); for (const o of this.fainas.values()) if (o !== f && o.a === f.a && o.vaga >= 0) usa.add(o.vaga); for (let k = 0; k < (f.vaga < 0 ? L.length : 2); k++) if (!usa.has(k)) return k; return f.vaga; }
  /** Baldes de água que sobram neste barril, descontados os de quem já está a caminho dele. */
  private resta(a: Agua, f?: Faina) { let n = Math.floor(a.cheia + 0.25); for (const o of this.fainas.values()) if (o !== f && o.a === a && !o.cheio && !o.basta && (o.fase === "ouve" || o.fase === "vai" || o.fase === "volta")) n--; return n; }
  /** Metros à frente da vala da companhia. Quem defende um posto que fica adiante dela pode ir até ele. */
  private adiante(c: Company, q: Foco, x: number, z: number) { const t = c.trench; if (!t) return -99; const u = (X: number, Z: number) => (X - t.a.x) * t.fx + (Z - t.a.z) * t.fz; return u(x, z) - (q.p ? Math.max(0, u(q.p.x, q.p.z) + 5) : 0); }
  /** O caminho reto não passa por chamas nem por calor maior que `tol`? Olha a cada 2 m; os últimos `folga` metros não contam. */
  private limpo(x: number, z: number, X: number, Z: number, tol: number, folga = 0) { const F = this.S.wild, l = hypot(X - x, Z - z); for (let q = 0; q <= l - folga; q += 2) { const a = x + ((X - x) * q) / l, b = z + ((Z - z) * q) / l; if (F.glowAt(a, b) > 0.5 || F.receio(a, b) > tol) return false; } return true; }
  /** As águas que servem para este fogo, da mais perto dele à mais longe: com água de sobra e caminho livre até o que se defende. */
  private servem(q: Foco, f?: Faina) { const p = q.casas[0]; if (!p) return []; return this.aguas.filter((o) => o.side === q.side && !o.ruim && (f || o.baldes > 0) && hypot(o.x - q.x, o.z - q.z) < AGUA && this.resta(o, f) >= 1 && this.limpo(o.x, o.z, p.nx, p.nz, FECHA, 4)).sort((a, b) => hypot(a.x - q.x, a.z - q.z) - hypot(b.x - q.x, b.z - q.z)); }

  // ---------- que fogo importa ----------
  /** Quanto o fogo em (x, z) ameaça o ponto (nx, nz): 0 a 1. Pesam a distância, o vento e o mato que ainda há no caminho. */
  private nota(x: number, z: number, nx: number, nz: number, d: number, vida: number, P = PERTO) {
    if (d > P) return 0; const F = this.S.wild, T = this.S.ter, l = hypot(nx - x, nz - z), w = l > 0.1 ? ((nx - x) * WIND.x + (nz - z) * WIND.z) / l : 0, rumo = w > 0 ? 0.75 + 0.25 * w : 0.75 + 0.5 * w; let livre = 1;
    if (d > 3) { let n = 0, seco = 0, vao = 0; for (let q = 2; q < d - 0.6; q += FC) { const X = x + ((nx - x) * q) / l, Z = z + ((nz - z) * q) / l; if (T.dig[T.idx(X, Z)] < -0.3) break; n++; if (F.pega(X, Z)) { seco++; vao = 0; } else if (++vao > 1) return 0; } if (n) livre = 0.35 + (0.65 * seco) / n; if (n && !seco) return 0; } // duas casas seguidas que não pegam seguram o fogo
    return clamp(1.15 - d / P, 0, 1) * Math.max(d < 3 ? 0.6 : 0, rumo) * livre * (1 - 0.35 * vida);
  }
  /** Lê o fogo em volta de cada vala ocupada e de cada posto. Uma vez por segundo, e só quando algo arde. */
  private avalia() {
    const S = this.S, F = S.wild, B = F.burning, alvos: Foco[] = [], acha = (t: Trench | null, p: Posto | null, side: Side) => { let q = this.focos.find((o) => o.t === t && o.p === p && o.side === side); if (!q) this.focos.push((q = { t, p, side, nota: 0, x: 0, z: 0, casas: [], calmo: 0, grito: -99, fim: false })); q.casas.length = 0; q.nota = 0; alvos.push(q); return q; };
    const entra = (q: Foco, x: number, z: number, n: number, vida: number, nx: number, nz: number) => { if (n < 0.15) return; q.casas.push({ x, z, n, vida, nx, nz }); if (n > q.nota) { q.nota = n; q.x = x; q.z = z; } };
    for (const c of S.cos) if (c.trench && c.active && !c.moving && c.dug && c.trench.kind < 2 && !alvos.some((q) => q.t === c.trench && q.side === c.side)) acha(c.trench, null, c.side); for (const m of S.med) for (const p of m.postos.prontos) acha(null, p, p.side);
    for (const q of alvos) {
      const t = q.t, p = q.p, mx = t ? (t.a.x + t.b.x) / 2 : p!.x, mz = t ? (t.a.z + t.b.z) / 2 : p!.z, R = (t ? t.L / 2 + 9 : 3.4 + PERTO_POSTO - PERTO) + PERTO, lar = t ? S.homes.all.get(t) : undefined, salas = lar?.salas, soltas = lar ? lar.L.filter((o) => !o.com && !o.char && o.p >= 1 && STUFF[o.k].burn > 0) : [], peso = p ? (p.camas.some(Boolean) ? 1.1 : 0.95) : 1;
      const ve = (x: number, z: number, vida: number) => {
        if (Math.abs(x - mx) > R || Math.abs(z - mz) > R) return; if (p) { const d = hypot(x - p.x, z - p.z), k = Math.min(1, 3 / (d || 1)), nx = p.x + (x - p.x) * k, nz = p.z + (z - p.z) * k; entra(q, x, z, this.nota(x, z, nx, nz, Math.max(0, d - 3), vida, PERTO_POSTO) * peso, vida, nx, nz); return; }
        const a = clamp((x - t!.a.x) * t!.ux + (z - t!.a.z) * t!.uz, 0, t!.L); let nx = t!.a.x + t!.ux * a, nz = t!.a.z + t!.uz * a, n = this.nota(x, z, nx, nz, Math.max(0, hypot(x - nx, z - nz) - 1), vida) * VALA; const conta = (X: number, Z: number, m: number) => { const d = hypot(x - X, z - Z); if (d < m) { const v = this.nota(x, z, X, Z, d, vida); if (v > n) { n = v; nx = X; nz = Z; } } };
        if (salas) for (const s of salas) if (s.com) { const c = s.com, [A, V] = local(c, x, z), o = mundo(c, clamp(A, c.a0, c.a1), clamp(V, V0, V1)); conta(o.x, o.z, PERTO); }
        for (const o of soltas) conta(o.x, o.z, 6); entra(q, x, z, n, vida, nx, nz);
      };
      for (const i of B) ve((i % FW) * FC + 1, ((i / FW) | 0) * FC + 1, F.vidaDe(i)); for (const o of F.blazing) if (o.t === "bush") ve(o.x, o.z, o.char); for (const o of F.ardendo) ve(o.x, o.z, o.char);
      if (t) for (const o of F.hearths as { x: number; z: number; t?: Trench; char?: number }[]) if (o.t === t) entra(q, o.x, o.z, 0.9 * (1 - 0.5 * (o.char ?? 0)), o.char ?? 0, o.x, o.z); // móvel nosso em chamas
      q.casas.sort((a, b) => b.n - a.n); if (q.casas.length > 24) q.casas.length = 24;
    }
    for (const q of this.focos) if (!alvos.includes(q)) { q.nota = 0; q.casas.length = 0; } for (const q of this.focos) q.calmo = q.nota < SEGURA ? q.calmo + 1 : 0; this.focos = this.focos.filter((q) => { q.fim = q.calmo > 3; return !q.fim || this.S.t - q.grito < 90; });
  }

  // ---------- quem vai ----------
  private calma(c: Company, cd: number, sup: number) { const k = c.order.k; return c.active > 0 && !c.moving && !c.band && !(c.cav && c.up) && c.cd > cd && c.sup < sup && (k === "hold" || k === "entrench"); }
  /** Alguém da companhia atirou há pouco, ou está com alguém na mira (o treino de pontaria não conta). */
  private atira(c: Company) { return c.men.some((s) => s.st === "ok" && ((s.act === "aim" && s.target) || (s.fireT > 0 && this.S.t - s.fireT < 20))); }
  /** Solto na vala, ou de folga ali por perto: nunca quem manda, dorme, come, serve num canhão ou está com o inimigo na mira. */
  private livre(s: Soldier, vala: boolean) { const k = s.off?.k; return s.st === "ok" && !s.foe && !s.up && !s.gun && !s.help && !s.medic && s.rank === 0 && (s.station >= 0 || !vala) && s.rest <= 0 && s.sup < 0.05 && (k ? k === "roda" || k === "espia" || k === "canto" || k === "obra" : !s.away && s.act === "idle"); }
  private chama(q: Foco) {
    if (q.nota < LIMIAR) return; const S = this.S, quer = 2 + +(q.casas.length > 5) + +(q.nota > 0.7 || q.casas.length > 14); let ha = 0; for (const f of this.fainas.values()) if (f.foco === q && f.fase !== "devolve") ha++; if (ha >= quer) return;
    for (const a of this.servem(q)) if (this.manda(q, a, ha, quer)) return; // sem ninguém que chegue à primeira água, tenta a seguinte
  }
  private manda(q: Foco, a: Agua, ha: number, quer: number): boolean {
    const S = this.S, L: { s: Soldier; v: number }[] = [], dp = (c: Company) => (q.t ? c.trench === q.t : hypot(c.cx - q.p!.x, c.cz - q.p!.z) < POSTO);
    for (const c of S.cos) {
      if (c.side !== q.side || !dp(c) || !this.calma(c, this.aoPe(a, q) ? LIVRE_PE : LIVRE, 0.12) || this.adiante(c, q, a.x, a.z) > BUSCA || (!this.aoPe(a, q) && this.atira(c))) continue; let fora = 0; for (const s of c.men) if (s.off?.k === "balde") fora++; const cabe = Math.min(4, Math.max(2, Math.floor(c.active * 0.2))) - fora; if (cabe <= 0 || c.active < 6) continue; // a linha nunca se esvazia
      const M: { s: Soldier; v: number }[] = []; for (const s of c.men) { if (!this.livre(s, !!q.t) || s.brave < 0.28 || s.fat > 0.6 || s.hp < 0.7 || s.mor < 45 || S.t - s.hitT < 20 || s.burn > 0.05 || S.t < (this.pausa.get(s) ?? 0) || S.medo.teme(s)) continue; const d = hypot(s.x - a.x, s.z - a.z); if (d < (q.t ? HOMEM : POSTO + 10) && this.limpo(s.x, s.z, a.x, a.z, Math.min(0.78, S.medo.tol(s) + 0.26))) M.push({ s, v: d + s.fat * 12 - s.brave * 6 }); } M.sort((x, y) => x.v - y.v || x.s.id - y.s.id); M.length = Math.min(M.length, cabe); L.push(...M);
    }
    L.sort((x, y) => x.v - y.v || x.s.id - y.s.id); const cabe = Math.min(2, quer - ha, a.baldes, this.resta(a)); let n = 0; if (![...this.fainas.values()].some((f) => f.a === a)) a.lug = undefined; for (const { s } of L) {
      if (n >= cabe) break; const r = sorte(s.name, S.t | 0, 5); a.baldes--; if (s.off) S.camp[s.side].back(s); s.rest = 0; s.off = { k: "balde", st: "go", x: a.x, z: a.z, bed: -2, t: 0 }; this.conta.homens++; this.conta.longe = Math.max(this.conta.longe, q.t ? this.ate(q.t, q.x, q.z) : hypot(q.x - q.p!.x, q.z - q.p!.z) - 3);
      this.fainas.set(s, { s, foco: q, a, fase: "ouve", t: 0, dur: 0.3 + r * 1.4 + n * 0.9, tem: false, cheio: false, novo: true, px: 0, pz: 0, ax: 0, az: 0, mira: false, reve: 0, desde: S.t, preso: 0, rx: s.x, rz: s.z, eixo: -9, vaga: -1, basta: false }); n++;
    }
    if (!n) return false; if (!ha) this.conta.chamados++; const s = L[0].s, c = s.c; this.grita(s, q, 0);
    if (S.t - (this.aviso.get(c) ?? -999) > 120) { this.aviso.set(c, S.t); S.msg(c.side, `${c.name} do ${c.b.short} leva água para apagar o fogo ${q.t ? "junto da trincheira" : "junto do posto"}`, q.x, q.z); } return true;
  }
  /** Metros da linha da vala até (x, z). */
  private ate(t: Trench, x: number, z: number) { const a = clamp((x - t.a.x) * t.ux + (z - t.a.z) * t.uz, 0, t.L); return hypot(x - t.a.x - t.ux * a, z - t.a.z - t.uz * a); }
  /** Uma fala curta, e só de vez em quando. `k`: 0 no alarme, 1 com o balde cheio, 2 quando o fogo cede. */
  private grita(s: Soldier, q: Foco, k: 0 | 1 | 2) {
    const t = this.S.t; if (t - q.grito < (k === 2 ? 5 : 11)) return; q.grito = t; const r = sorte(s.name, t | 0, 31), P = s.side ? [["¡Agua!", "¡Fuego en la zanja!"], ["¡Traé el balde!", "¡Acá, más agua!"], ["¡Ya se apaga!"]] : [["Água!", "Fogo na trincheira!"], ["Traz o balde!", "Mais água aqui!"], ["Está apagando!"]];
    const L = P[k]; this.gritos.push({ s, txt: q.p && !k ? L[0] : L[(r * L.length) | 0], t });
  }

  // ---------- onde jogar ----------
  /** Escolhe a casa em que a água rende mais e de onde jogá-la. Falso: não há lugar seguro agora. */
  private mira(f: Faina): boolean {
    const S = this.S, F = S.wild, q = f.foco, s = f.s, C: { x: number; z: number; v: number }[] = [];
    const vale = (x: number, z: number, v: number) => { for (const o of this.fainas.values()) if (o !== f && o.mira && o.foco === q) { const d = hypot(o.ax - x, o.az - z); if (d < 2.6) v *= 0.35 + 0.2 * d; } C.push({ x, z, v: v - hypot(x - s.x, z - s.z) * 0.012 }); };
    for (const o of q.casas) {
      vale(o.x, o.z, o.n * (1.05 - 0.75 * o.vida)); const i = ((o.z / FC) | 0) * FW + ((o.x / FC) | 0); if (F.heat[i] <= 0) continue;
      const { nx, nz } = o, l = hypot(nx - o.x, nz - o.z) || 1; if (l < 2.6) continue; const X = o.x + ((nx - o.x) / l) * FC, Z = o.z + ((nz - o.z) / l) * FC; if (F.pega(X, Z)) vale(X, Z, o.n * (0.62 + 0.6 * F.seca(((Z / FC) | 0) * FW + ((X / FC) | 0)))); // molhar o que ia pegar a seguir
    }
    C.sort((a, b) => b.v - a.v || a.x - b.x || a.z - b.z); for (let k = 0; k < Math.min(7, C.length); k++) if (this.lugar(f, C[k].x, C[k].z)) return true; return false;
  }
  /** O ponto da vala, do cômodo ou do posto mais perto de (x, z). */
  private defende(q: Foco, x: number, z: number): [number, number] { if (q.p) return [q.p.x, q.p.z]; const t = q.t!, a = clamp((x - t.a.x) * t.ux + (z - t.a.z) * t.uz, 0, t.L); return [t.a.x + t.ux * a, t.a.z + t.uz * a]; }
  /** De 2,5 a 4 m da casa, do lado de cá, fora do calor e, de preferência, dentro da vala. */
  private lugar(f: Faina, x: number, z: number): boolean {
    const S = this.S, F = S.wild, T = S.ter, s = f.s, q = f.foco, tol = S.medo.tol(s), c = s.c; let b = 1e9, bx = 0, bz = 0; const [nx, nz] = this.defende(q, x, z), a0 = Math.atan2(nx - x, nz - z), max = q.p ? 9 : c.cd < 220 ? 2.5 : PISA;
    for (const r of [2.7, 3.15, 3.6]) for (let k = 0; k < 13; k++) {
      const g = a0 + (k & 1 ? -1 : 1) * ((k + 1) >> 1) * 0.42, X = clamp(x + Math.sin(g) * r, 2, W - 2), Z = clamp(z + Math.cos(g) * r, 2, D - 2), i = T.idx(X, Z), funda = T.dig[i] < -0.3; if (T.H[i] < 0.05 || T.cov[i] > 0.7 || F.warmth(X, Z) > 0.2) continue; const m = F.receio(X, Z); if (m > tol * 0.97) continue;
      if (q.t) { const e = this.ate(q.t, X, Z), v = (X - q.t.a.x) * q.t.fx + (Z - q.t.a.z) * q.t.fz; if (v > max || e > 10) continue; } else if (hypot(X - q.p!.x, Z - q.p!.z) > 8.5) continue; // nunca longe do que defende, nem muito à frente
      if (S.homes.ocupado(X, Z, 0.4) && !funda) continue; let v = hypot(X - s.x, Z - s.z) * 0.12 + m * 1.4 + Math.abs(k) * 0.03 - (funda ? 0.7 : 0) + (F.glowAt(X, Z) > 0.2 ? 1 : 0) + F.seca(((Z / FC) | 0) * FW + ((X / FC) | 0)) * 2; if (v >= b) continue; // nem ao lado das chamas, nem no capim que está prestes a pegar
      for (const o of this.fainas.values()) if (o !== f && o.mira && hypot(o.px - X, o.pz - Z) < 1.3) v += 1.5; for (const p of this.lugares(f.a)) if (hypot(p.x - X, p.z - Z) < 0.7) v += 1.2; S.near(X, Z, 0.7, (o) => { if (o !== s && o.st === "ok" && o.v < 0.2) v += 0.9; }); if (c.threats.length && c.cd < 230) v += S.exposed(c.threats, X, Z, 1.5) * 2; if (v < b) { b = v; bx = X; bz = Z; }
    }
    if (b === 1e9) return false; f.px = bx; f.pz = bz; f.ax = x; f.az = z; f.mira = true; f.reve = 0; return true;
  }

  // ---------- a faina ----------
  de(s: Soldier) { return s.off?.k === "balde" ? this.fainas.get(s) : undefined; }
  /** Larga tudo onde está e volta ao posto. Com as chamas em cima, primeiro sai do calor. */
  private larga(f: Faina, pressa: boolean) {
    const s = f.s, F = this.S.wild; if (pressa && f.fase !== "foge" && s.off?.k === "balde" && (F.warmth(s.x, s.z) > 0.1 || F.receio(s.x, s.z) > this.S.medo.tol(s))) { this.solta(f); this.pausa.set(s, this.S.t + 45); this.fase(f, "foge"); f.mira = f.cheio = false; f.reve = 0; return; }
    this.tira(f, pressa); if (f.s.off?.k === "balde") this.S.camp[f.s.side].back(f.s);
  }
  private tira(f: Faina, cai: boolean) { this.fainas.delete(f.s); if (cai) this.pausa.set(f.s, this.S.t + 45); if (cai && f.tem) this.solta(f); else if (f.fase !== "foge") f.a.baldes = Math.min(BARRIL[f.a.k].baldes, f.a.baldes + 1); }
  /** O balde cai no chão, ao lado dele. */
  private solta(f: Faina) { this.conta.largam++; if (!f.tem) { f.a.baldes = Math.min(BARRIL[f.a.k].baldes, f.a.baldes + 1); return; } f.tem = false; this.caidos.push({ x: f.s.x + Math.cos(f.s.face) * -0.35, z: f.s.z + Math.sin(f.s.face) * 0.35, f: f.s.seed * 6.28, t: this.S.t }); if (this.caidos.length > 12) this.caidos.shift(); }
  /** O ponto fresco mais perto, sem atravessar chamas. */
  private fresco(f: Faina) {
    const S = this.S, F = S.wild, T = S.ter, s = f.s; let b = 1e9; f.px = s.x; f.pz = s.z; if (F.warmth(s.x, s.z) <= 0.1) b = 1.5 + F.receio(s.x, s.z) * 2;
    for (const r of [1.5, 3, 4.5, 6.5, 9, 12, 16]) for (let k = 0; k < 16; k++) {
      const g = (s.seed + k / 16) * 6.283, X = clamp(s.x + Math.sin(g) * r, 2, W - 2), Z = clamp(s.z + Math.cos(g) * r, 2, D - 2), i = T.idx(X, Z); if (T.H[i] < 0.05 || T.cov[i] > 0.7 || F.warmth(X, Z) > 0.1) continue; let v = r * 0.4 + F.receio(X, Z) * 4 + F.seca(((Z / FC) | 0) * FW + ((X / FC) | 0)) * 2; if (v >= b) continue;
      if (S.homes.passa(s, X, Z)) v += 2; for (let q = 1; q < r; q++) if (F.warmth(s.x + ((X - s.x) * q) / r, s.z + ((Z - s.z) * q) / r) > 0.5) v += 2; if (v < b) { b = v; f.px = X; f.pz = Z; }
    }
  }
  /** Esta água está ao pé da vala que se defende? */
  private aoPe(a: Agua, q: Foco) { return !!q.t && this.ate(q.t, a.x, a.z) < AO_PE; }
  private perigo(f: Faina) {
    const S = this.S, s = f.s, c = s.c; if (s.sup > 0.25 || S.t - s.hitT < 6 || !this.calma(c, this.aoPe(f.a, f.foco) ? LARGA_PE : LARGA, 0.2) || S.wild.warmth(s.x, s.z) > 0.2) return true; for (const e of S.known[s.side]) if (e.st === "ok" && hypot(e.x - s.x, e.z - s.z) < 60) return true; return false;
  }
  /** O medo manda desviar para `Q`, que pode estar atrás da parede do cômodo: se a porta (a do destino, ou a de `Q`) não está quente, passa por ela. */
  porta(s: Soldier, Q: { x: number; z: number }) {
    const S = this.S, F = S.wild, tol = S.medo.tol(s) + 0.1; if (hypot(Q.x - s.x, Q.z - s.z) < 0.02) return Q; for (const g of [{ x: s.gx, z: s.gz }, Q]) { const p = S.homes.passa(s, g.x, g.z); if (p && F.warmth(p.x, p.z) <= 0.2 && this.limpo(s.x, s.z, p.x, p.z, Math.max(tol, F.receio(s.x, s.z)))) return p; } return Q;
  }
  private anda(f: Faina, x: number, z: number, pace: number, dt: number, perto = 0.45) {
    const s = f.s, S = this.S, d = hypot(x - s.x, z - s.z); if (d <= perto) { s.v = f.preso = 0; f.rx = s.x; f.rz = s.z; return true; }
    if (f.preso > 0.8 && f.foco.t && S.t > f.eixo + 1.5) f.eixo = S.t; if (S.t < f.eixo + 1.5) { const [X, Z] = this.defende(f.foco, s.x, s.z), l = hypot(X - s.x, Z - s.z); if (l > 0.4 && l < 4) { x = X; z = Z; } else f.eixo = S.t - 1.5; } // enroscado na quina da porta: volta ao meio da vala e tenta dali
    S.via(s, x, z); const x0 = s.x, z0 = s.z; if (d < 0.6) s.v = Math.max(s.v, 0.2); /* parado, ele só arranca para mais de 55 cm */
    s.low = s.c.cd < 230 && S.ter.dig[S.ter.idx(s.x, s.z)] < -0.4; s.pose = s.low ? 1 : 0; s.pace = pace * (0.88 + 0.24 * s.seed); s.act = "idle"; S.walk(s, dt);
    if (hypot(s.x - x0, s.z - z0) < 0.002) s.v = 0; /* contra a parede não se marca passo */ if (hypot(s.x - f.rx, s.z - f.rz) > 0.5) { f.rx = s.x; f.rz = s.z; f.preso = 0; } else f.preso += dt; return false;
  }
  private vira(s: Soldier, x: number, z: number, dt: number) { const a = Math.atan2(x - s.x, z - s.z), e = Math.atan2(Math.sin(a - s.face), Math.cos(a - s.face)); s.face += clamp(e, -4 * dt, 4 * dt); return Math.abs(e) < 0.3; }
  private fase(f: Faina, k: Fase, dur = 0) { f.fase = k; f.t = f.preso = 0; f.rx = f.s.x; f.rz = f.s.z; if (k !== "enche" && k !== "devolve") f.vaga = -1; f.dur = dur; f.s.off!.st = k === "enche" || k === "joga" || k === "devolve" ? "on" : "go"; f.s.v = 0; }
  /** Um passo de quem combate o fogo. Falso: volta às ordens da companhia. */
  passo(s: Soldier, dt: number): boolean {
    const f = this.fainas.get(s), S = this.S; if (!f || s.st !== "ok" || s.foe || s.up || s.gun) { if (f) this.tira(f, true); s.off = null; return false; }
    f.t += dt; if ((s.thinkT -= dt) <= 0) { s.thinkT = 0.5; if (f.fase !== "foge" && (this.perigo(f) || this.donos.get(f.a.dono) !== f.a || (f.fase !== "ouve" && this.adiante(s.c, f.foco, s.x, s.z) > FRENTE && s.c.trench))) { this.larga(f, true); if (!s.off) return false; } if (s.off) s.off.t += 0.5; }
    if (!s.off) return false; const q = f.foco, a = f.a, fim = q.fim || q.nota < SEGURA * 0.8 || S.t - f.desde > 170 || s.fat > 0.8;
    if (f.preso > 5 && f.fase !== "foge") { this.larga(f, true); return !!s.off; }
    switch (f.fase) {
      case "ouve": s.v = 0; s.act = "idle"; s.pose = 0; this.vira(s, q.x, q.z, dt); if (f.t > f.dur) this.fase(f, "vai"); return true;
      case "vai": case "volta": {
        if (f.t > 45 || a.ruim) { this.larga(f, f.tem); return !!s.off; } if (fim && !f.tem) { this.larga(f, false); return false; }
        const perto = hypot(a.x - s.x, a.z - s.z) < 4.5; if (perto && (f.vaga < 0 || f.vaga > 1)) f.vaga = this.vaga(f); const espera = () => { s.v = 0; s.act = "idle"; s.pose = 0; s.low = false; this.vira(s, a.x, a.z, dt); return true; }; if (perto && f.vaga < 0) return espera();
        const p = this.lugares(a)[Math.max(0, f.vaga)]; if (!this.anda(f, p.x, p.z, f.fase === "vai" ? 3 : 2.7, dt, 0.22)) return true; if (f.vaga > 1) return espera();
        if (fim || (f.basta && this.resta(a, f) < 1)) { this.fase(f, "devolve", 0.9); return true; } if (a.cheia < 1) { if (f.t > 12) this.fase(f, "devolve", 0.9); else espera(); return true; }
        a.cheia--; f.basta = false; f.novo = !f.tem; f.tem = true; this.fase(f, "enche", 2.7 + +f.novo + 1.5 * sorte(s.name, S.t | 0, 3)); return true;
      }
      case "enche": s.v = 0; s.act = "idle"; s.pose = 0; s.low = false; this.vira(s, a.x, a.z, dt); if (f.t < f.dur) return true; f.cheio = true; f.mira = false; this.fase(f, "leva"); if (sorte(s.name, S.t | 0, 9) < 0.4) this.grita(s, q, 1); return true;
      case "leva": {
        s.fat = Math.min(1, s.fat + 0.004 * dt); if (f.t > 50) { this.larga(f, true); return !!s.off; } if (fim) { f.mira = false; this.fase(f, "volta"); return true; }
        if ((f.reve -= dt) <= 0) { if (!f.mira || !this.vivo(f) || S.wild.warmth(f.px, f.pz) > 0.2 || S.wild.receio(f.px, f.pz) > S.medo.tol(s)) { f.mira = false; this.mira(f); } f.reve = 0.9 + 0.4 * s.seed; }
        if (!f.mira) { const [x, z] = S.slot(s); if (this.anda(f, x, z, 1.7, dt, 1.2)) this.vira(s, q.x, q.z, dt); return true; } // sem lugar seguro: espera na vala, com o balde à mão
        if (!this.anda(f, f.px, f.pz, 2.1, dt)) return true; if (this.vira(s, f.ax, f.az, dt)) this.fase(f, "joga", JOGA); return true;
      }
      case "joga": {
        s.act = "idle"; s.pose = 0; s.low = false; s.v = 0; this.vira(s, f.ax, f.az, dt);
        if (f.cheio && f.t >= SOLTA) { f.cheio = false; const y = S.ter.at(s.x, s.z), L = hypot(f.ax - s.x, f.az - s.z) || 1; this.conta.jogados++; s.fat = Math.min(1, s.fat + 0.012); this.voos.push({ t: S.t + VOO, x: f.ax, z: f.az, dx: (f.ax - s.x) / L, dz: (f.az - s.z) / L }); S.events.push({ k: "agua", x: s.x, y: y + 1, z: s.z, tx: f.ax, ty: S.ter.at(f.ax, f.az), tz: f.az }); }
        if (f.t < f.dur) return true; f.mira = false; if (this.resta(a, f) < 1) { const o = this.servem(q, f).find((o) => this.adiante(s.c, q, o.x, o.z) <= BUSCA && this.limpo(s.x, s.z, o.x, o.z, S.medo.tol(s))); if (o) f.a = o; else f.basta = true; } /* barril seco: outro, ou basta */ this.fase(f, "volta"); return true;
      }
      case "foge": { // as chamas chegaram nele: sai de perto e só volta à vaga quando ela esfriar
        if ((f.reve -= dt) <= 0) { f.reve = 0.6; const [x, z] = S.slot(s); if (s.sup > 0.5 || f.t > 40 || (f.t > 2.5 && S.wild.warmth(s.x, s.z) <= 0.1 && S.wild.warmth(x, z) <= 0.1 && S.wild.receio(x, z) < 0.5)) { this.larga(f, false); return false; } if (S.wild.warmth(s.x, s.z) > 0.1 || hypot(f.px - s.x, f.pz - s.z) < 0.5) this.fresco(f); }
        if (this.anda(f, f.px, f.pz, 4.2, dt)) { s.act = "idle"; this.vira(s, q.x, q.z, dt); } return true;
      }
      default: s.v = 0; s.act = "idle"; s.pose = 0; this.vira(s, a.x, a.z, dt); if (f.t < f.dur) return true; if (f.cheio) a.cheia = Math.min(BARRIL[a.k].cabe, a.cheia + 1); f.cheio = false; this.larga(f, false); return false;
    }
  }
  /** A casa escolhida ainda precisa de água? */
  private vivo(f: Faina) { const F = this.S.wild; if (F.hot(f.ax, f.az) || F.pega(f.ax, f.az)) return true; return f.foco.casas.some((o) => hypot(o.x - f.ax, o.z - f.az) < 0.6); }

  /** Chamado a cada passo, depois de todos terem andado. */
  tick(dt: number) {
    const S = this.S, t = S.t; for (let k = this.voos.length - 1; k >= 0; k--) { const v = this.voos[k]; if (v.t > t) continue; this.voos.splice(k, 1); const n = S.wild.molha(v.x + v.dx * 0.4, v.z + v.dz * 0.4, v.dx, v.dz), p = S.homes.apaga(v.x, v.z); this.conta.apagadas += n; this.conta.pecas += p; if (n + p) S.events.push({ k: "vapor", x: v.x, z: v.z, f: n + p }); }
    if ((this.rel -= dt) > 0) return; this.rel = 1; this.fontes(); for (const a of this.aguas) if (a.cheia < BARRIL[a.k].cabe) a.cheia = Math.min(BARRIL[a.k].cabe, a.cheia + 1 / BARRIL[a.k].volta);
    if (this.caidos.length && t - this.caidos[0].t > 150) { this.caidos.shift(); } for (const a of this.aguas) { let fora = 0; for (const f of this.fainas.values()) if (f.a === a) fora++; if (a.baldes + fora < BARRIL[a.k].baldes && sorte(a.x | 0, t | 0, 2) < 0.02) a.baldes++; } // o balde perdido se refaz com o tempo
    while (this.gritos.length && t - this.gritos[0].t > 4) this.gritos.shift(); for (const f of [...this.fainas.values()]) if (f.s.off?.k !== "balde") this.tira(f, true);
    if (!S.wild.alight) { if (this.focos.length) for (const q of this.focos) { q.nota = 0; q.casas.length = 0; q.calmo++; q.fim = true; } if (!this.fainas.size) this.focos.length = 0; return; }
    const antes = new Map(this.focos.map((q) => [q, q.nota])); this.avalia(); for (const q of this.focos) { this.chama(q); if (q.nota < SEGURA && (antes.get(q) ?? 0) >= SEGURA) for (const f of this.fainas.values()) if (f.foco === q && this.conta.jogados) { this.grita(f.s, q, 2); break; } }
  }
}
