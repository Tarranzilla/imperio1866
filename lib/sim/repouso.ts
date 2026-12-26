// Repouso: onde é perigoso dormir, e para onde se retira quem precisa. Na linha de frente ninguém se deita: os mais cansados saem aos poucos,
// curvados, para uma cama ou um canto calmo atrás dela, e voltam ao posto quando acordam.
import { mundo, naCamara } from "./comodo.ts";
import { clamp, hypot } from "./rng.ts";
import { D, W, type Mapa, type Trench } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side, Soldier } from "./types.ts";

/** Perigo de um lugar, de 0 a 1 ou mais. Até CALMO dorme-se em qualquer chão; daí até EXTREMO, só dentro da vala; de EXTREMO para cima, ninguém se deita, nem exausto. */
export const CALMO = 0.35, EXTREMO = 0.7;
export const REPOUSO = {
  /** Metros: até `perto` o inimigo é perigo inteiro; em `longe`, já quase nada. */ perto: 75, longe: 170,
  /** Segundos em que se lembra um inimigo que ninguém vê mais: parado e em marcha. */ parado: 200, anda: 30,
  /** Quanto pesam uma bala e uma granada que caem por perto, e em quantos segundos o susto cai à metade. */ bala: 0.1, granada: 0.9, meia: 16,
  /** Parte da companhia que pode estar fora, com perigo e com perigo extremo, e o dobro disso em "todos". */ fora: 0.2, extremo: 0.13, /** Quanto isso cresce quando ninguém atira na companhia, e de novo quando ela toda está cansada; com perigo extremo, só se ela está no fim das forças. */ quieto: 0.05, /** O mesmo no ataque parado diante do inimigo, só para quem está nas últimas. */ ataque: 0.1, /** Até onde vale a pena ir a uma barraca, se há canto calmo mais perto. */ barraca: 130,
  /** Segundos até tentar dormir de novo, para quem foi acordado antes da hora: cansado e exausto; e para a companhia toda, depois de um sono cortado logo no começo. */ susto: 25, volta: 75, exausto: 20,
  /** Quem dorme fora sai da cama com este sono, se há exaustos à espera da vez. */ vez: 0.45, fila: 0.28,
  /** Segundos com sono 0 depois dos quais ele sai mesmo no meio do combate. */ limite: 60,
} as const;
const RW = 32, RH = 24, PONTOS = 5;
/** Um lugar de descanso longe do posto, com o caminho até ele. */
export interface Pouso { x: number; z: number; flow: Mapa; t: number }
interface Vulto { n: number; ate: number; P: number[] }
interface Lugar { x: number; z: number; f: number; h: number }

export class Repouso {
  private S: Sim; private vultos: [Map<number, Vulto>, Map<number, Vulto>] = [new Map(), new Map()]; private tiro = new Float32Array(RW * RH); private hora = new Float32Array(RW * RH);
  private tenso = new Map<number, number>(); private volta = new Map<number, number>(); private zero = new Map<number, number>(); private ainda = new Map<number, number>(); private nada = new Map<number, number>(); private pousos = new Map<string, Pouso>(); private abrigos = new Map<number, Pouso | null>(); private quando = new Map<number, number>(); private saiu = new Map<number, number>(); private susto = new Map<number, number>();
  private fora: [Soldier[], Soldier[]] = [[], []]; /** Quantos exaustos de cada companhia esperam a vez. */ private espera = new Map<number, number>();
  /** Para os testes: quem se retirou para dormir, quem mudou de lugar por causa do perigo e quem ficou acordado por não ter onde. */ conta = { sai: 0, muda: 0, nega: 0, chama: 0 };
  constructor(S: Sim) { this.S = S; }

  // ---------- perigo ----------
  /** Caiu ali uma bala (ou uma granada): vale para o quadro de 16 m em volta. */
  cai(x: number, z: number, v: number) { for (const a of [-8, 8]) for (const b of [-8, 8]) { const g = this.casa(x + a, z + b); this.tiro[g] = Math.min(3, this.tiro[g] * this.resta(g) + v); this.hora[g] = this.S.t; } }
  private casa(x: number, z: number) { return clamp((z / 16) | 0, 0, RH - 1) * RW + clamp((x / 16) | 0, 0, RW - 1); }
  private resta(g: number) { return 0.5 ** ((this.S.t - this.hora[g]) / REPOUSO.meia); }
  tiros(x: number, z: number) { const g = this.casa(x, z); return this.tiro[g] && this.tiro[g] * this.resta(g); }
  /** Uma vez por segundo: onde o lado sabe que há inimigo (até cinco homens por companhia), e quem está fora do posto. */
  mede(lado: Side) {
    const S = this.S, V = this.vultos[lado], por = new Map<Company, Soldier[]>(); for (const e of S.known[lado]) if (e.st === "ok") { const L = por.get(e.c); if (L) L.push(e); else por.set(e.c, [e]); }
    for (const [c, L] of por) { const P: number[] = []; for (let k = 0; k < PONTOS && k < L.length; k++) { const e = L[Math.floor((k * (L.length - 1)) / Math.max(1, Math.min(PONTOS, L.length) - 1))]; P.push(e.x, e.z); } V.set(c.id, { n: L.length, ate: S.t + (c.moving || c.order.k === "charge" || c.order.k === "attack" ? REPOUSO.anda : REPOUSO.parado), P }); }
    for (const [i, v] of V) if (S.t > v.ate || !S.cos[i]?.active) V.delete(i);
    this.fora[lado] = S.lados[lado].filter((s) => s.st === "ok" && s.off?.k === "dormir");
  }
  private inimigo(d: number) { return d <= REPOUSO.perto ? 1 : d >= REPOUSO.longe + 20 ? 0 : 1 - ((d - REPOUSO.perto) * 0.8) / (REPOUSO.longe - REPOUSO.perto); }
  /** Perigo deste ponto: inimigo por perto, balas e granadas recentes, mato em chamas. */
  em(lado: Side, x: number, z: number) {
    const F = this.S.wild; let p = this.tiros(x, z); if (F.alight) p = Math.max(p, F.receio(x, z) * 2);
    if (p < 1) for (const v of this.vultos[lado].values()) { let m = 1e9; const P = v.P; for (let k = 0; k < P.length; k += 2) { const a = P[k] - x, b = P[k + 1] - z, q = a * a + b * b; if (q < m) m = q; } if (m < 36100) p = Math.max(p, this.inimigo(Math.sqrt(m)) * Math.min(1, 0.7 + 0.1 * (v.n - 1))); } return p;
  }
  /** Perigo da companhia inteira. Depois de um susto, ela leva 25 s para se dar por segura. */
  da(c: Company) { let p = Math.max(this.em(c.side, c.cx, c.cz), c.sup * 2, this.inimigo(c.cd)); if (p < 1 && c.men.some((m) => m.st === "ok" && m.foe)) p = 1; if (p >= CALMO) this.tenso.set(c.id, this.S.t + 25); return p; }
  tensa(c: Company) { return (this.tenso.get(c.id) ?? -1) > this.S.t; }
  /** Combate para valer: todos fazem falta. */
  private assalto(c: Company) { return c.sup > 0.3 || c.shaky || c.cd < 40 || c.men.some((m) => m.st === "ok" && m.foe); }
  /** O inimigo vem para cima: carga, ou marcha para cá, que o nosso lado viu. */
  vem(c: Company) { if (c.cd < 60) return true; for (const i of this.vultos[c.side].keys()) { const e = this.S.cos[i]; if (e && e.active && (e.order.k === "charge" || e.moving) && hypot(e.cx - c.cx, e.cz - c.cz) < 140 && (e.order.k === "charge" || hypot(e.gx - c.cx, e.gz - c.cz) < 45)) return true; } return false; }
  /** Quantos homens podem estar dormindo com a companhia em perigo. */
  cota(c: Company, n: number, p: number) { if (c.moving || c.order.k === "charge" || c.order.k === "retreat" || this.assalto(c) || this.vem(c)) return 0; if (c.order.k === "attack") return Math.floor(n * REPOUSO.ataque); const f = p < EXTREMO ? REPOUSO.fora + (c.sup < 0.06 ? REPOUSO.quieto * (c.sleep < 0.4 ? 2 : 1) : 0) : REPOUSO.extremo + (c.sup < 0.06 && c.sleep < 0.3 ? REPOUSO.quieto * 2 : 0); return Math.max(1, Math.floor(n * Math.min(0.5, f * (c.watch === "todos" ? 1.5 : 1)))); }
  /** Acima disto, a companhia em perigo chama gente de volta: com o inimigo em cima, todos; no combate de longe, quase todos; na espera, só se dorme muito mais do que a conta. */
  teto(c: Company, n: number) { return this.vem(c) ? 0 : Math.ceil(n * (c.watch === "todos" ? 0.55 : this.assalto(c) ? 0.1 : 0.35)); }
  /** Este vale a pena chamar: com o inimigo em cima, todo o que se aguenta de pé; senão, quem já descansou um pouco. */
  volte(s: Soldier) { return s.sleep > (this.vem(s.c) ? 0.1 : 0.3); }
  /** Coberto pela vala, ou por um cômodo dela. */
  private coberto(x: number, z: number) { return this.S.ter.dig[this.S.ter.idx(x, z)] < -0.4; }
  /** Quem dorme aqui tem de acordar? Um pouco mais tolerante do que quem procura lugar, para ninguém ficar indo e vindo. */
  alarma(s: Soldier) { return this.em(s.side, s.x, s.z) > (s.off?.item?.com || this.coberto(s.x, s.z) ? EXTREMO + 0.05 : CALMO + 0.15); }
  calmo(s: Soldier) { return this.em(s.side, s.x, s.z) < CALMO; }

  // ---------- quem ----------
  /** Conta os exaustos da companhia que esperam a vez, uma vez por segundo. */
  fila(c: Company, n: number) { this.espera.set(c.id, n); }
  /** Descansou o bastante para dar a vez a outro. */
  basta(s: Soldier) { if (!s.off?.pouso || !this.tensa(s.c)) return false; const n = this.espera.get(s.c.id) ?? 0; return n > 0 && s.sleep > (n > 2 ? REPOUSO.fila : REPOUSO.vez); }
  /** Acabou de ser acordado: um tempo no posto antes de tentar de novo. */
  marca(s: Soldier) { const o = s.off, t = this.S.t, cedo = !!o && (o.st === "go" || (o.st === "on" && o.t < 10)); this.zero.delete(s.id); this.volta.set(s.id, t + (s.sleep < 0.1 ? REPOUSO.exausto : REPOUSO.volta)); if (cedo) this.susto.set(s.c.id, t + REPOUSO.susto); }
  pode(s: Soldier) { return (this.volta.get(s.id) ?? -1) <= this.S.t && (s.sleep < 0.1 || (this.susto.get(s.c.id) ?? -1) <= this.S.t); }
  /** Ordem da fila: o mais cansado primeiro; entre os que não têm sono nenhum, quem espera há mais tempo. */
  ordem(a: Soldier, b: Soldier) { const p = a.sleep < 0.04, q = b.sleep < 0.04; return p && q ? (this.zero.get(a.id) ?? 1e9) - (this.zero.get(b.id) ?? 1e9) || a.id - b.id : a.sleep - b.sleep; }
  /** Já passou um tempo desde que o último saiu? A tropa se reveza aos poucos, não em bando. */
  vez(c: Company) { return (this.saiu.get(c.id) ?? -1) <= this.S.t; }
  /** Sono no fim. Verdadeiro: o lugar é calmo e ele cai ali mesmo. Com perigo, segue acordado até ter vez de se retirar; quem está nisso há muito tempo sai mesmo no meio do combate. */
  desaba(s: Soldier): boolean {
    const c = s.c, t = this.S.t; let z = this.zero.get(s.id); if (z === undefined || t - (this.ainda.get(s.id) ?? -9) > 4) this.zero.set(s.id, (z = t)); this.ainda.set(s.id, t); /* descansou nesse meio-tempo: a conta recomeça */ if (this.em(s.side, s.x, s.z) < CALMO && c.sup < 0.2) { this.zero.delete(s.id); return true; } if (c.watch === "vigilia" || c.moving || c.order.k === "retreat" || c.order.k === "charge" || this.vem(c)) return false; // de vigília ou em marcha, ninguém larga a companhia
    if (t - z < 2 + s.seed * 6 || !this.vez(c) || c.men.some((m) => m !== s && m.st === "ok" && !m.off && !m.gun && m.sleep < 0.04 && this.pode(m) && (this.zero.get(m.id) ?? 1e9) < z!) || (this.assalto(c) && t - z < REPOUSO.limite)) return false; let n = 0; for (const m of c.men) if (m.st === "ok" && m.off?.k === "dormir") n++; if (n >= Math.max(1, Math.ceil(c.active * (REPOUSO.extremo + REPOUSO.quieto))) || !this.retira(s)) return false; this.zero.delete(s.id); return false;
  }

  // ---------- para onde ----------
  /** Manda este homem dormir longe do perigo. Falso: não há lugar, e ele fica acordado. */
  retira(s: Soldier): boolean {
    const S = this.S, c = s.c; if ((this.nada.get(c.id) ?? -1) > S.t) return false; const C = S.camp[s.side], H = S.homes, p = this.em(s.side, s.x, s.z), solto = s.rank !== 1 || s.sleep < 0.1; // o capitão só deixa a tropa quando não se aguenta mais
    const vai = (q: Lugar, bed: number, casa: Pouso, item?: NonNullable<Soldier["off"]>["item"]) => { C.larga(s); this.zero.delete(s.id); s.off = { k: "dormir", st: "go", x: q.x, z: q.z, bed, t: 0, f: q.f, h: q.h, item, pouso: casa }; s.away = true; S.mente.noticia.acorda[s.id] = 1e9; this.fora[s.side].push(s); this.saiu.set(c.id, S.t + 3 + s.seed * 5); this.conta.sai++; return true; };
    const seguro = (x: number, z: number, max = CALMO) => { const e = this.em(s.side, x, z); return e < max && e <= p + 0.01 && this.em(s.side, (x + s.x) / 2, (z + s.z) / 2) <= Math.max(CALMO, p + 0.1); };
    // 1: dormitório de uma vala que não esteja em contato, a sua ou outra
    const V = S.ter.trenches.filter((t) => t.side === s.side && !t.kind && !t.raze && S.ter.done(t) >= 0.9 && (solto || t === c.trench)).map((t) => ({ t, m: t.st[t.st.length >> 1] })).filter(({ m }) => hypot(m.x - s.x, m.z - s.z) < 190).sort((a, b) => hypot(a.m.x - s.x, a.m.z - s.z) - hypot(b.m.x - s.x, b.m.z - s.z));
    for (const { t, m } of V) if (seguro(m.x, m.z, 0.55) && !this.contato(t)) { const q = H.tarimba(t, s); if (q && seguro(q.x, q.z, 0.55)) { q.by = s; return vai({ ...q, f: s.seed < 0.35 ? q.f + Math.PI : q.f }, -2, this.pouso(`v${t.id}`, m.x, m.z, s.side), H.dono(t, q) ?? undefined); } }
    // 2: barraca livre do acampamento, ou o chão ao lado dela
    const barraca = (max: number) => { const q = solto ? C.bed(s, (x, z) => hypot(x - s.x, z - s.z) < max && seguro(x, z)) : null; return !!q && vai({ x: q.x, z: q.z, f: q.f, h: -1 }, q.i, this.pouso(`b${(q.x / 24) | 0},${(q.z / 24) | 0}`, q.x, q.z, s.side)); }; if (barraca(REPOUSO.barraca)) return true;
    // 3: área de descanso; 4: outra vala, atrás; 5: um canto coberto do nosso lado
    for (const { t, m } of V) if (seguro(m.x, m.z) && !this.contato(t)) { const q = this.sala(t, s) ?? (t !== c.trench ? this.canto(t, s) : null); if (q && seguro(q.x, q.z)) return vai(q, -2, this.pouso(`v${t.id}`, m.x, m.z, s.side)); }
    if (solto) { const A = this.abrigo(s, p), q = A && this.vaga(A, s); if (A && q) return vai(q, -2, A); if (barraca(260)) return true; }
    // sem nada disso: a sua própria vala, se o perigo não é extremo nem cai tiro nela
    if (p < 0.55 && !c.moving && c.sup < 0.12 && this.tiros(s.x, s.z) < 0.15 && this.coberto(s.x, s.z)) { C.deita(s); this.saiu.set(c.id, S.t + 3 + s.seed * 5); return true; }
    if (solto) this.nada.set(c.id, S.t + 8); this.conta.nega++; return false;
  }
  /** Acordado pelo perigo e ainda sem forças: procura outro lugar em vez de voltar, se a companhia não precisa dele já. */
  muda(s: Soldier): boolean { const c = s.c; if (s.sleep > 0.3 || c.moving || c.order.k === "charge" || c.watch === "vigilia" || this.em(s.side, s.x, s.z) < CALMO || c.cd < 40 || !this.retira(s)) return false; this.conta.muda++; return true; }
  /** O lugar aonde ele ia deixou de ser seguro. */
  perdido(s: Soldier) { return this.em(s.side, s.off!.x, s.off!.z) > (s.off!.item?.com || this.coberto(s.off!.x, s.off!.z) ? EXTREMO : CALMO + 0.15); }
  private contato(t: Trench) { return this.S.cos.some((c) => c.trench === t && c.active > 0 && (c.cd < 110 || c.sup > 0.12)); }
  private pouso(k: string, x: number, z: number, lado: Side) { const S = this.S; k = lado + k; let q = this.pousos.get(k); if (!q || S.t - q.t > 150) this.pousos.set(k, (q = { x, z, flow: S.ter.mapa(x, z, lado), t: S.t })); return q; }
  /** Ninguém dorme nem está parado a menos de `r` metros dali. */
  private livre(s: Soldier, x: number, z: number, r: number) { for (const o of this.fora[s.side]) if (o !== s && o.st === "ok" && o.off?.k === "dormir" && hypot(o.off.x - x, o.off.z - z) < r) return false; let v = true; this.S.near(x, z, Math.min(r, 1), (o) => { if (o !== s && o.st === "ok" && o.v < 0.2) v = false; }); return v; }
  /** Sentado contra a parede da área de descanso, longe do fogo e dos bancos. */
  private sala(t: Trench, s: Soldier): Lugar | null {
    const h = this.S.homes.all.get(t), q = h?.salas[1]; if (!h || !q?.com || !q.fez) return null; const com = q.com, L = h.L.filter((o) => o.com === com && (o.solid || o.fire || o.seats.length));
    for (const a of [com.a0 + 0.15, com.a1 - 0.15]) for (let v = 4.4; v < 7; v += 0.95) { if (!naCamara(com, a, v, -0.3)) continue; const p = mundo(com, a, v), m = mundo(com, 0, v); if (L.some((o) => hypot(o.x - p.x, o.z - p.z) < 0.95 + o.solid * 0.5 || o.seats.some((e) => hypot(e.x - p.x, e.z - p.z) < 0.8)) || !this.livre(s, p.x, p.z, 0.8)) continue; return { ...p, f: Math.atan2(m.x - p.x, m.z - p.z), h: 0 }; } return null;
  }
  /** Sentado no fundo de outra vala, encostado na parede da frente. */
  private canto(t: Trench, s: Soldier): Lugar | null {
    const u = clamp((s.x - t.a.x) * t.ux + (s.z - t.a.z) * t.uz, 1, Math.max(1, t.L - 1)), w = t.dois ? 1.45 : 0.72; for (let k = 0; k < 24; k++) { const v = u + ((k + 1) >> 1) * (k & 1 ? 1.2 : -1.2); if (v < 0.8 || v > t.L - 0.8) continue; const x = t.a.x + t.ux * v + t.fx * w, z = t.a.z + t.uz * v + t.fz * w; if (this.coberto(x, z) && this.livre(s, x, z, 1.05)) return { x, z, f: t.face + Math.PI, h: 0 }; } return null;
  }
  /** Um lugar calmo do nosso lado, para a companhia: atrás de uma lombada ou no mato, fora das vistas. Procurado a cada 20 s, e guardado enquanto servir. */
  private abrigo(s: Soldier, p: number): Pouso | null {
    const S = this.S, T = S.ter, c = s.c, tem = this.abrigos.get(c.id); if (tem && this.em(s.side, tem.x, tem.z) < CALMO && hypot(tem.x - s.x, tem.z - s.z) < 190) return tem; if ((this.quando.get(c.id) ?? -99) > S.t - 20 && !tem) return null; this.quando.set(c.id, S.t);
    let ax = 0, az = 0; const olhos: { x: number; z: number; d: number }[] = []; for (const v of this.vultos[s.side].values()) { const x = v.P[0], z = v.P[1], d = Math.max(20, hypot(x - s.x, z - s.z)); if (d > 260) continue; ax -= (x - s.x) / d / d; az -= (z - s.z) / d / d; olhos.push({ x, z, d }); } olhos.sort((a, b) => a.d - b.d); olhos.length = Math.min(3, olhos.length);
    const casa = s.side ? Math.PI : 0, a0 = hypot(ax, az) > 1e-6 ? Math.atan2(ax, az) : casa; let b = 1e9, bx = 0, bz = 0;
    for (const r of [25, 45, 70, 95, 125, 155]) for (const g of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
      const a = a0 + g, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r; if (x < 9 || z < 9 || x > W - 9 || z > D - 9) continue; let v = r * 0.012 + Math.abs(g) * 0.3 - Math.cos(a - casa) * 0.25; if (v >= b) continue; const i = T.idx(x, z);
      if (T.at(x, z) < 0.25 || T.mud[i] > 0.4 || T.cov[i] > 0.4 || T.dig[i] < -0.2 || S.homes.ocupado(x, z, 3)) continue; const e = this.em(s.side, x, z); if (e >= CALMO * 0.9 || e > p) continue; v += e - Math.min(0.4, T.veg[i] * 3); if (v >= b) continue; v += S.exposed(olhos, x, z, 0.8) * 1.6; if (v < b) { b = v; bx = x; bz = z; }
    }
    const q = b < 2.5 ? { x: bx, z: bz, flow: T.mapa(bx, bz, s.side), t: S.t } : null; this.abrigos.set(c.id, q); return q;
  }
  /** Um palmo de chão seco e plano em volta do abrigo, sem ninguém a menos de dois metros. */
  private vaga(A: Pouso, s: Soldier): Lugar | null {
    const S = this.S, T = S.ter; for (let k = 0; k < 40; k++) { const a = k * 2.4 + A.x, r = 1.9 * Math.sqrt(k), x = A.x + Math.sin(a) * r, z = A.z + Math.cos(a) * r, i = T.idx(x, z); if (x < 4 || z < 4 || x > W - 4 || z > D - 4 || T.at(x, z) < 0.2 || T.mud[i] > 0.5 || T.cov[i] > 0.2 || T.obst[i] < 0.9 || T.dig[i] < -0.2 || !this.livre(s, x, z, 2)) continue; const q = S.homes.level({ x, z, face: s.seed * 6.28 }); if (q.h < 0) return q; } return null;
  }
}
