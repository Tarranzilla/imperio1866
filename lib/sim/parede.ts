// Parapeito rompido: o que cada estação da vala ainda protege, medido no terreno de verdade, e para onde vai quem ficou no rombo.
import { clamp, hypot } from "./rng.ts";
import { sorte } from "./gente.ts";
import { FILA, LANE, W, D, type Station, type Trench } from "./terrain.ts";
import { RESERVA, SEGUNDA, type Trecho } from "./guarnicao.ts";
import type { Sim } from "./sim";
import type { Company, Side, Soldier } from "./types";

/** Altura do parapeito, em metros acima do chão da vala: abaixo de `rompe` não é mais posto; volta a valer acima de `volta`. Agachado se cobre com `joelho`; deitado, com `chao`. */
export const PARAPEITO = { rompe: 0.65, volta: 0.8, joelho: 0.9, chao: 0.38 } as const;
/** Metros entre dois homens da mesma fileira, no aperto e à vontade (quem se muda anda mais uns passos para não se espremer); até onde se procura lugar na vala, noutra vala e em cratera; segundos sem susto para pegar na pá; parte da companhia que conserta; quanto trabalho dá um parapeito, de uma vaga inteira. */
const JUNTO = 0.62, FOLGA = 1.15, LONGE = 34, OUTRA = 22, COVA = 9, SOSSEGO = 15, PAS = 0.3, REFAZ = 0.35;
const falta = (s: Station) => s.p < 1 || !!s.pede;
type Vaga = { u: number; f: 0 | 1; custo: number };
/** Quem já ocupa a vala, em metros: no parapeito (ou na frente) e na segunda fileira (ou nas costas). */
type Gente = [number[], number[]];

export class Parede {
  private S: Sim; private modo: Uint8Array; private px: Float32Array; private pz: Float32Array; private pf: Float32Array; private hide: Uint8Array; private viu: Float32Array; private prox: Float32Array; private apertado: Uint8Array; private pa: Int16Array; private de: (Trench | null)[];
  private visto = new WeakMap<Trench, { v: number; t: number; n: number; bateu: number; g: number }>();
  /** Para os testes: quem trocou de lugar na vala, foi para outra ou para uma cratera, e quem ficou deitado no rombo. */
  conta = { lugar: 0, outra: 0, cova: 0, fundo: 0 };
  constructor(S: Sim) { this.S = S; const n = S.men.length, f = () => new Float32Array(n); this.modo = new Uint8Array(n); this.px = f(); this.pz = f(); this.pf = f(); this.hide = new Uint8Array(n); this.viu = f().fill(-1); this.prox = f(); this.apertado = new Uint8Array(n); this.pa = new Int16Array(n).fill(-1); this.de = Array.from({ length: n }, () => null); }

  // ---------- a proteção de cada estação ----------
  /** Altura, acima do chão em (x, z), do que há adiante no rumo `f`: o pior de três rumos. */
  altura(x: number, z: number, f: number) {
    const T = this.S.ter, y = T.at(x, z); let r = 9; for (const a of [-0.45, 0, 0.45]) { const sx = Math.sin(f + a), sz = Math.cos(f + a); let m = 0; for (let q = 0.8; q <= 3.7; q += 0.4) { const i = T.idx(x + sx * q, z + sz * q), h = T.H[i] + T.bags[i] + (q > 1.6 ? T.cov[i] : 0) - y; if (h > m) m = h; } if (m < r) r = m; } return r;
  }
  /** Vala que já esteve pronta: mesmo com rombos, guarnece-se. */
  pronta(t: Trench) { return !t.raze && ((t.kind < 2 && !!t.feita) || this.S.ter.done(t) >= 1); }
  /** Meio em meio segundo: mede as valas atingidas, mesmo vazias. É só aqui e nas decisões da tropa que se mede; o desenho lê `sabidos`. */
  tick() { for (const t of this.S.ter.trenches) if (t.kind < 2 && (t.golpes ?? 0) !== (this.visto.get(t)?.g ?? -1) && this.pronta(t)) this.furos(t); }
  /** Quantas estações rompidas havia na última medida. Não mede nem grava nada. */
  sabidos(t: Trench) { return this.visto.get(t)?.n ?? 0; }
  /** Quantas estações estão rompidas. Só mede de novo quando o terreno mudou. */
  furos(t: Trench): number {
    const T = this.S.ter, v = T.digVersion + T.bagVersion + T.workVersion; let q = this.visto.get(t); if (!q) this.visto.set(t, (q = { v: -1, t: -9, n: 0, bateu: -99, g: 0 })); const g = t.golpes ?? 0; if (g !== q.g) { q.g = g; q.bateu = this.S.t; q.v = -1; } if (q.v === v || this.S.t - q.t < 0.2) return q.n; q.v = v; q.t = this.S.t;
    if (t.kind > 1 || !this.pronta(t)) { if (q.n) for (const s of t.st) s.rota = s.rotaT = false; return (q.n = 0); }
    let n = 0; const ve = (s: Station, l: 1 | -1, was: boolean | undefined) => { const k = t.dois ? FILA * l : 0, h = this.altura(s.x + t.fx * k, s.z + t.fz * k, t.face + (l > 0 ? 0 : Math.PI)); return h < (was ? PARAPEITO.volta : PARAPEITO.rompe); };
    for (let k = 0; k < t.st.length; k++) { const s = t.st[k], a = ve(s, 1, s.rota), b = !!t.dois && ve(s, -1, s.rotaT); s.rota = a; s.rotaT = b; if (a || b) n++; }
    // a granada caiu só no parapeito: a vaga parece cavada, mas pede pá
    if (n && !T.fixed(t)) for (const s of t.st) if ((s.rota || s.rotaT) && s.p >= 1 && !s.pede && T.remexida(s)) s.pede = REFAZ;
    return (q.n = n);
  }
  private onde(t: Trench, u: number) { return t.st[clamp(Math.floor((u / t.L) * t.st.length), 0, t.st.length - 1)]; }
  /** Esta altura da vala está rompida? `f`: 1 é o lado de trás, na de dois lados. */
  rota(t: Trench, u: number, f: 0 | 1 = 0) { const s = this.onde(t, u); return !!(t.dois && f ? s.rotaT : s.rota); }
  /** O lugar deste homem, medido ali mesmo: na beira do rombo, a estação ainda conta como inteira, mas ele já está descoberto. */
  private roto(s: Soldier, t: Trench) { const f = (t.dois ? s.tras : s.back > 0.5) ? 1 : 0, p = this.ponto(t, s.at, f, s); return this.rota(t, s.at, f) || this.altura(p.x, p.z, t.face + (t.dois && f ? Math.PI : 0)) < (this.modo[s.id] ? PARAPEITO.volta : PARAPEITO.rompe - 0.05); }
  /** Metros de vala que ainda servem de posto. */
  util(t: Trench) { return this.sabidos(t) ? (t.L * t.st.filter((s) => !s.rota && !(t.dois && s.rotaT)).length) / t.st.length : t.L; }
  /** Os trechos rompidos, para quem procura onde pôr mais gente. */
  rombos(t: Trench): { x: number; w: number }[] { const w = t.L / t.st.length; return this.furos(t) ? t.st.flatMap((s, k) => (s.rota ? [{ x: (k + 0.5) * w, w }] : [])) : []; }

  // ---------- lugares ----------
  /** Quem ocupa a vala, menos este homem. Quem saiu do rombo para uma cratera não ocupa. */
  private gente(t: Trench, side: Side, menos: Soldier | null = null): Gente {
    const G: Gente = [[], []]; for (const c of this.S.cos) if (c.trench === t && c.side === side && c.active) for (const m of c.men) if (m !== menos && m.st === "ok" && !m.gun && m.station >= 0 && m.back < RESERVA && !(this.modo[m.id] && this.de[m.id] === t)) G[(t.dois ? m.tras : m.back > 0.5) ? 1 : 0].push(m.at); return G;
  }
  /** O lugar inteiro mais perto do metro `u0`: no parapeito, na segunda fileira ou, na de dois lados, na outra borda. */
  private vaga(t: Trench, G: Gente, side: Side, u0: number, max: number, f0: 0 | 1 = 0, tr: Trecho | null = null, so = false): Vaga | null {
    let r: Vaga | null = null, b = 1e9; const { L } = t, foes = this.S.known[side], perto = (O: number[], u: number) => { let d = 9; for (const o of O) { const e = Math.abs(o - u); if (e < d) d = e; } return d; };
    for (let d = 0; d <= max && d < b; d += 0.2) for (const s of d ? [1, -1] : [1]) {
      const u = u0 + d * s; if (u < 0.3 || u > L - 0.3) continue; const l = tr && Math.abs(u - tr.x) > tr.w / 2 + 0.5 ? 2 : 0;
      for (const f of [0, 1] as const) {
        if ((so && f) || this.rota(t, u, f)) continue; const c0 = d + l + (t.dois ? (f === f0 ? 0 : 2) : f ? 5 : 0); if (c0 >= b) continue; const g = perto(G[f], u); if (g < JUNTO || (!t.dois && perto(G[1 - f], u) < 0.25)) continue;
        let n = 0; for (const O of G) for (const o of O) if (Math.abs(o - u) < 2) n++; const c = c0 + Math.max(0, FOLGA - g) * 7 + Math.max(0, n - 4) * 1.5; if (c >= b) continue; const x = t.a.x + t.ux * u, z = t.a.z + t.uz * u; if (foes.some((e) => Math.abs(e.x - x) < 4 && Math.abs(e.z - z) < 4)) continue; const k = t.dois ? (f ? -FILA : FILA) : f ? -SEGUNDA : 0, fr = t.face + (t.dois && f ? Math.PI : 0); if ([0, -0.35, 0.35].some((e) => this.altura(x + t.fx * k + t.ux * e, z + t.fz * k + t.uz * e, fr) < PARAPEITO.rompe + 0.05)) continue; /* nem na beirada do rombo */ b = c; r = { u, f, custo: c };
      }
    }
    return r;
  }
  private ponto(t: Trench, u: number, f: 0 | 1, s: Soldier) { const j = (s.seed - 0.5) * 0.16 + (t.dois ? (f ? FILA : -FILA) : f ? SEGUNDA : 0); return { x: t.a.x + t.ux * u - t.fx * j, z: t.a.z + t.uz * u - t.fz * j }; }
  private senta(s: Soldier, t: Trench, v: Vaga) { s.at = v.u; s.back = !t.dois && v.f ? SEGUNDA : 0; if (t.dois) s.tras = !!v.f; s.station = clamp(Math.floor((v.u / t.L) * t.st.length), 0, t.st.length - 1); this.apertado[s.id] = !t.dois && v.f ? 1 : 0; }
  /** Vala com rombos: quem já tem lugar fica (cada um percebe o rombo na sua hora); quem chega vai para as estações inteiras. Devolve quem não coube. */
  assenta(c: Company, t: Trench, ok: Soldier[], novo: boolean): Soldier[] {
    if (novo) for (const s of ok) s.station = -1; const G = this.gente(t, c.side), falta = ok.filter((s) => s.station < 0 || s.back > RESERVA), fora: Soldier[] = [];
    if (t.dois && c.fatia !== undefined) { const vira = Math.round(ok.length * c.fatia) - ok.filter((s) => s.tras).length; let k = Math.abs(vira); for (const s of ok) if (k > 0 && s.station >= 0 && s.back < RESERVA && !!s.tras !== vira > 0 && !this.modo[s.id]) { const f = vira > 0 ? 1 : 0, v = this.vaga(t, G, c.side, s.at, 4, f), O = G[1 - f]; if (v && v.f === f) { const i = O.indexOf(s.at); if (i >= 0) O.splice(i, 1); this.senta(s, t, v); G[f].push(v.u); k--; } } } // o inimigo mudou de lado: alguns se viram
    for (const s of falta) { const v = this.vaga(t, G, c.side, clamp(this.S.ao(t, s.x, s.z), 0.3, t.L - 0.3), t.L, t.dois && s.id % 2 ? 1 : 0, c.trecho); if (v) { this.senta(s, t, v); G[v.f].push(v.u); this.modo[s.id] = 0; } else fora.push(s); } return fora;
  }
  /** Lugares inteiros para `n` homens em volta do metro `x`, para mostrar antes da ordem. */
  mostra(t: Trench, side: Side, n: number, tr: Trecho): { u: number; f: 0 | 1 }[] { const G = this.gente(t, side), V: Vaga[] = []; for (let i = 0; i < n; i++) { const v = this.vaga(t, G, side, tr.x, t.L, i % 2 ? 1 : 0, tr); if (!v) break; V.push(v); G[v.f].push(v.u); } return V; }

  // ---------- cada homem ----------
  /** 0: no seu lugar; 1: no rombo, abaixado; 2: numa cratera; 3: noutra vala nossa. */
  estado(s: Soldier) { return this.modo[s.id] && this.de[s.id] === s.c.trench && !s.c.moving ? this.modo[s.id] : 0; }
  /** Onde fica quem deixou a sua estação. */
  lugar(s: Soldier): [number, number] | null { return this.estado(s) ? [this.px[s.id], this.pz[s.id]] : null; }
  /** Uma vez por decisão: percebeu que ali não há mais parapeito? Cada um na sua hora, mais depressa sob tiro. */
  cuida(s: Soldier) {
    const c = s.c, t = c.trench!, i = s.id, now = this.S.t; if (this.de[i] !== t) { this.de[i] = t; this.modo[i] = 0; this.viu[i] = -1; this.apertado[i] = 0; this.pa[i] = -1; }
    if (!c.dug || c.moving || s.station < 0 || s.back > RESERVA) { this.modo[i] = 0; this.viu[i] = -1; return; } if (!this.furos(t) && !this.modo[i] && !this.apertado[i]) return;
    const m = this.modo[i], r = (k: number) => sorte(i, (now * 20) | 0, k), quente = s.sup > 0.1 || now - s.hitT < 3 || c.sup > 0.15;
    if (m > 1 && this.altura(this.px[i], this.pz[i], this.pf[i]) < PARAPEITO.rompe - 0.05) { const la = hypot(this.px[i] - s.x, this.pz[i] - s.z) < 2; this.fica(s, 1, s.x, s.z); this.viu[i] = la ? now + (0.4 + 2.5 * r(157)) * (quente ? 0.5 : 1) : now; if (la) return; } // o abrigo para onde foi também se rompeu
    if (!this.roto(s, t)) {
      if (m) { if (this.viu[i] < 0 || m === 1) this.viu[i] = m === 1 ? now : now + 1 + 5 * r(151); if (now >= this.viu[i]) { this.modo[i] = 0; this.viu[i] = -1; } return; } // consertaram: volta ao posto
      this.viu[i] = -1; if (this.apertado[i] && now > this.prox[i]) { this.prox[i] = now + 5 + 6 * r(152); if (c.trecho?.f) { this.apertado[i] = 0; return; } const v = this.vaga(t, this.gente(t, c.side, s), c.side, s.at, 8, 0, c.trecho, true); if (v) this.senta(s, t, v); } return; // abriu lugar no parapeito
    }
    if (!m) { const v = this.ponto(t, s.at, t.dois ? (s.tras ? 1 : 0) : s.back > 0.5 ? 1 : 0, s), aqui = hypot(v.x - s.x, v.z - s.z) < 1.6; this.fica(s, 1, aqui ? s.x : v.x, aqui ? s.z : v.z); this.viu[i] = now + (0.4 + 2.5 * r(153)) * (quente ? 0.5 : 1); return; } // abaixa-se já; e só então procura para onde ir
    if (now < this.viu[i]) return; this.viu[i] = now + (3 + 4 * r(154)) * (m > 1 ? 2 : 1); this.procura(s, t, m);
  }
  private rumo(s: Soldier, t: Trench) { const c = s.c; return c.cd < 230 ? Math.atan2(c.tx - s.x, c.tz - s.z) : t.face + (t.dois && s.tras ? Math.PI : 0); }
  private fica(s: Soldier, m: 1 | 2 | 3, x: number, z: number, f = 0) { const i = s.id; this.pf[i] = f; this.modo[i] = m; this.px[i] = x; this.pz[i] = z; s.rest = 0; this.hide[i] = m === 3 || this.altura(x, z, this.rumo(s, s.c.trench!)) >= PARAPEITO.joelho ? 1 : 2; }
  /** Já há um camarada ali, ou indo para ali. */
  private tomado(s: Soldier, x: number, z: number) { let v = false; this.S.near(x, z, 0.75, (o) => { if (o !== s && o.st === "ok" && o.side === s.side && o.v < 0.3) v = true; }); if (!v) for (const m of s.c.men) if (m !== s && m.st === "ok" && this.estado(m) && hypot(this.px[m.id] - x, this.pz[m.id] - z) < 0.75) { v = true; break; } return v; }
  /** Na mesma vala, apertando-se ou em segunda fileira; noutra vala nossa logo ali; numa cratera funda. Nada disso: o ponto mais fundo do rombo. */
  private procura(s: Soldier, t: Trench, m: number) {
    const S = this.S, T = S.ter, c = s.c, i = s.id, u0 = clamp(S.ao(t, s.x, s.z), 0.3, t.L - 0.3), v = this.vaga(t, this.gente(t, c.side, s), c.side, u0, LONGE, t.dois && s.tras ? 1 : 0, c.trecho);
    let b = v ? v.custo : 1e9; if (m > 1 && b > 20) return; let q: { x: number; z: number; m: 1 | 2 | 3; f: number } | null = null; const f = this.rumo(s, t);
    if (b > 7) for (const o of T.trenches) {
      if (o === t || o.kind > 1 || Math.abs((s.x - o.a.x) * o.uz - (s.z - o.a.z) * o.ux) > OUTRA || (!o.dois && Math.cos(o.face - t.face) < 0.5) || !this.pronta(o)) continue; const k = S.ao(o, s.x, s.z), d = hypot(o.a.x + o.ux * k - s.x, o.a.z + o.uz * k - s.z), junta = [o.a, o.b].some((e) => T.onTrench(t, e.x, e.z, 3)) || [t.a, t.b].some((e) => T.onTrench(o, e.x, e.z, 3)); if (d > OUTRA || S.cos.some((e) => e.side !== c.side && e.trench === o && e.active)) continue;
      this.furos(o); const w = this.vaga(o, this.gente(o, c.side), c.side, clamp(k, 0.3, o.L - 0.3), OUTRA - d, 0); if (!w) continue; const p = this.ponto(o, w.u, w.f, s), custo = w.custo + d * 1.15 + (junta ? 1 : 5); if (custo < b && !this.tomado(s, p.x, p.z)) { b = custo; q = { ...p, m: 3, f: o.face + (o.dois && w.f ? Math.PI : 0) }; }
    }
    if (b > 8) for (let z = Math.ceil(s.z - COVA); z <= s.z + COVA; z++) for (let x = Math.ceil(s.x - COVA); x <= s.x + COVA; x++) {
      if (x < 2 || z < 2 || x > W - 2 || z > D - 2) continue; const k = T.idx(x, z); if (T.scar[k] < 0.5 || T.H[k] < 0 || T.cov[k] > 0.5) continue; const d = hypot(x - s.x, z - s.z), custo = d + 6 + Math.max(0, (x - s.x) * Math.sin(f) + (z - s.z) * Math.cos(f)) * 1.5; if (d > COVA || custo >= b) continue; // para o lado do inimigo, só de bem perto
      const h = this.altura(x, z, f); if (h < 0.7) continue; const e = custo + (h < PARAPEITO.joelho ? 3 : 0); if (e < b && !this.tomado(s, x, z)) { b = e; q = { x, z, m: 2, f }; }
    }
    if (q) { this.conta[q.m === 3 ? "outra" : "cova"]++; this.fica(s, q.m, q.x, q.z, q.f); return; }
    if (v) { this.conta.lugar++; this.senta(s, t, v); this.modo[i] = 0; this.viu[i] = -1; return; } if (m > 1) return;
    if (!T.onTrench(t, s.x, s.z, 4)) { this.fica(s, 1, s.x, s.z); return; } // longe da sua vala: abaixa-se onde está
    let bh = this.altura(s.x, s.z, f) + 0.12, x = s.x, z = s.z; const F = t.dois ? 0 : LANE / 2; for (let a = -2.4; a <= 2.4; a += 0.6) for (const e of [0, F * 2]) { const p = { x: t.a.x + t.ux * (u0 + a) - t.fx * e, z: t.a.z + t.uz * (u0 + a) - t.fz * e }, h = this.altura(p.x, p.z, f) - Math.abs(a) * 0.05; if (h > bh && !this.tomado(s, p.x, p.z)) { bh = h; x = p.x; z = p.z; } } this.conta.fundo++; this.fica(s, 1, x, z);
  }
  /** Passando por um trecho sem parapeito, com inimigo à vista: curvado, como quem anda no fundo da vala. */
  curva(s: Soldier) { const c = s.c, t = c.trench ?? c.route?.t; if (!t || !this.pronta(t) || !this.furos(t) || (c.cd >= 230 && c.sup <= 0.05) || !this.S.ter.onTrench(t, s.x, s.z)) return false; const u = this.S.ao(t, s.x, s.z), v = this.S.ao(t, s.gx, s.gz), r = clamp(v - u, -2.4, 2.4); return this.rota(t, u) || this.rota(t, u + r) || this.rota(t, u + r / 2); } // olha uns passos adiante: abaixa-se antes de chegar
  /** No rombo ou na cratera: recarrega escondido e só se levanta de vez em quando. Devolve as posturas em que pode atirar agora; vazio, fica no fundo. */
  postura(s: Soldier): (0 | 1 | 2)[] {
    const h = this.hide[s.id] as 1 | 2, cova = this.modo[s.id] === 2, vai = s.act === "aim" || (s.sup < 0.4 && sorte(s.id, (this.S.t * 20) | 0, 155) < (cova ? 0.3 : 0.12)); s.pose = h; return !vai ? [] : h === 2 ? [2, 1] : cova ? [1, 0] : [1];
  }

  // ---------- conserto ----------
  /** Hora calma: inimigo longe (ou gente nossa na frente dele, e ele sem vista daqui), ninguém sob tiro, e nenhuma granada há pouco. */
  private calma(s: Soldier) { const c = s.c, S = this.S; return c.sup < 0.06 && s.sup < 0.05 && S.t - s.hitT > SOSSEGO && S.t - (this.visto.get(c.trench!)?.bateu ?? -99) > SOSSEGO && (c.cd > 160 || (c.cd > 60 && S.screened(c) && !this.avistado(s))); }
  /** O inimigo mais perto vê quem trabalhar de pé ali. */
  private avistado(s: Soldier) { const c = s.c, T = this.S.ter, k = this.pa[s.id], q = k >= 0 ? c.trench!.st[k] : s; return T.vis(c.tx, c.tz, T.at(c.tx, c.tz) + 1.55, q.x, q.z, T.at(q.x, q.z), 1.7) > 0.03; }
  /** A estação em que este homem trabalha, numa vala já pronta. */
  obra(s: Soldier): Station | null { const k = this.pa[s.id], t = s.c.trench; return k >= 0 && t && this.de[s.id] === t ? t.st[k] ?? null : null; }
  /** Refaz o parapeito, devagar e só em sossego: poucos de cada vez, dois por estação. Verdadeiro: está na pá ou a caminho dela. */
  conserta(s: Soldier): boolean {
    const c = s.c, t = c.trench!, i = s.id, S = this.S, larga = () => { if (this.pa[i] >= 0) { this.pa[i] = -1; if (s.act === "dig") s.act = "idle"; } return false; };
    if (!c.dug || t.raze || s.rank === 1 || s.back > RESERVA || (this.pa[i] < 0 && (S.t < this.prox[i] || !t.st.some(falta))) || !this.calma(s)) return larga();
    if (this.pa[i] < 0 || !falta(t.st[this.pa[i]])) {
      larga(); if (S.t < this.prox[i]) return false; this.prox[i] = S.t + 1.5 + 4 * sorte(i, (S.t * 20) | 0, 156);
      let n = 0; const N = new Uint8Array(t.st.length); for (const q of S.cos) if (q.trench === t) for (const m of q.men) if (m.st === "ok" && !m.off && this.pa[m.id] >= 0 && this.de[m.id] === t) { N[this.pa[m.id]]++; if (q === c) n++; } if (n >= (c.eng ? c.active : Math.max(2, c.active * PAS))) return false;
      let b = 30, k = -1; for (let j = 0; j < t.st.length; j++) { if (!falta(t.st[j]) || N[j] > 1) continue; const d = hypot(t.st[j].x - s.x, t.st[j].z - s.z) + N[j] * 4; if (d < b) { b = d; k = j; } } if (k < 0) return false; this.pa[i] = k;
    }
    const q = t.st[this.pa[i]], x = q.x + t.ux * (s.seed - 0.5) * 0.9 - t.fx * 0.35, z = q.z + t.uz * (s.seed - 0.5) * 0.9 - t.fz * 0.35; if (hypot(x - s.x, z - s.z) < 1.1) { s.gx = s.x; s.gz = s.z; s.act = "dig"; s.pose = 0; } else { s.gx = x; s.gz = z; s.pace = 1.7; if (s.act === "dig") s.act = "idle"; } return true;
  }
}
