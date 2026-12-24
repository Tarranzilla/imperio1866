// Testes de quem carrega ferido: a padiola, a esteira e o arrasto pela gola, medidos nas peças desenhadas.
//   node scripts/carga-test.mts            cenas no campo plano e batalhas de verdade, a 60, 30 e 12 quadros e a 4x
//   node scripts/carga-test.mts --rapido   só as cenas
import { fileURLToPath } from "node:url"; import { abre, aparte, batalha, eventos, matrizes, semente, type Modulos } from "./apoio/desenho.mjs";
import type { Soldier, Team } from "../lib/sim/types.ts"; import type { Sim } from "../lib/sim/sim.ts"; import type { Soldiers } from "../lib/render/soldiers.ts"; import type { Field } from "../lib/render/layers.ts"; import type { Padiola } from "../lib/render/reacoes-tipos.ts"; import type { Rag } from "../lib/render/ragdoll.ts";
const { hypot, max, min, abs, atan2, PI } = Math, eu = fileURLToPath(import.meta.url); type P3 = number[];
interface Homem { k: number; s: Soldier; x: number; z: number; pega: number; faz: string; v: number; solta: number } interface Ferido { s: Soldier; x: number; z: number; g: Rag | null; solto: boolean; dono: unknown; sup: boolean; u: number }
interface Dupla { t: Team; w: Soldier | null; a: Homem; b: Homem; p: Homem; q: Homem; fase: string; pad: Padiola; sl: number; F: Ferido | null; fim: boolean } interface Puxada { h: Homem; w: Soldier; F: Ferido | null; fase: string; u: number }
type Dentro = { homens: Map<number, Homem>; feridos: Map<number, Ferido>; duplas: Map<Team, Dupla>; puxadas: Map<number, Puxada> }; type Pecas = { li: number[]; pool: Record<string, { a: Float32Array }>[] };
/** O pior caso de cada medida: quantas vezes foi tirada, o maior valor, quantas passaram do limite e onde foi o pior. */
export interface Pior { n: number; max: number; fora: number; onde: string; p99: number }
export type Medidas = Record<string, Pior>;

/** Mede quadro a quadro. Tudo sai das malhas; da carga só se lê quem ela leva e em que fase. */
class Medidor {
  M: Modulos; L: Record<string, { v: number[]; fora: number; max: number; onde: string }> = {}; ant = new Map<number, { hip: P3; Y: P3; X: P3; pes: P3[]; resta: number; solta: number; alt: number; era: boolean }>(); padAnt = new Map<Team, P3>(); fases = new Map<Team, string>(); viagens = 0; erguidos = 0; entregues = 0; arrastos = 0; fisicos = 0; sobe = new Map<number, number>(); puxou = new Map<number, string>(); quieto = new Map<number, { x: number; z: number; t: number }>();
  constructor(M: Modulos) { this.M = M; }
  nota(k: string, v: number, lim: number, onde: () => string) { const e = (this.L[k] ??= { v: [], fora: 0, max: -1, onde: "" }); e.v.push(v); if (v > lim) e.fora++; if (v > e.max) { e.max = v; e.onde = onde(); } }
  ponto(V: Soldiers, s: Soldier, p: string, e: number, y: number, r = 12): P3 { const D = V as unknown as Pecas, a = D.pool[this.M.uni(s)][p].a, o = (p === "torso" ? D.li[s.id] : D.li[s.id] * 2 + e) * 16; return r === 12 ? [0, 1, 2].map((k) => a[o + 12 + k] + a[o + 4 + k] * y) : [0, 1, 2].map((k) => a[o + r + k]); }
  quadro(S: Sim, V: Soldiers, dt: number) {
    const c = V.re.carga as unknown as Dentro; if (!c.homens) return; const n60 = dt * 60, T = S.t.toFixed(2), F60 = max(1, n60);
    const deW = new Map<number, Dupla>(), deH = new Map<number, Dupla>(); for (const d of c.duplas.values()) { if (d.w) deW.set(d.w.id, d); deH.set(d.a.s.id, d); deH.set(d.b.s.id, d); }
    for (const [t, d] of c.duplas) { const f = this.fases.get(t); if (f !== d.fase) { if (!f) this.viagens++; if (d.fase === "ergue") { this.erguidos++; } if (f === "baixa" && d.fase === "solta") this.entregues++; this.fases.set(t, d.fase); } } for (const t of this.fases.keys()) if (!c.duplas.has(t)) { this.fases.delete(t); }
    for (const [i, P] of c.puxadas) { if (P.fase !== this.puxou.get(i)) { if (P.fase === "puxa") { this.arrastos++; if (P.F?.solto) this.fisicos++; } this.puxou.set(i, P.fase); } }
    for (const s of S.men) {
      const i = s.id, H = c.homens.get(i), F = c.feridos.get(i), u = this.ant.get(i), ferido = s.st === "down" || s.st === "evac"; if (s.st === "dead" || s.st === "gone" || V.vis[i] < 0.5 || (!H && !F && !(u && u.resta > 0))) { this.ant.delete(i); continue; }
      const hip = this.ponto(V, s, "torso", 0, 0), Y = this.ponto(V, s, "torso", 0, 0, 4), X = this.ponto(V, s, "torso", 0, 0, 0), k = hypot(Y[0], Y[1], Y[2]) || 1, pes = [0, 1].map((e) => this.ponto(V, s, "shin", e, -0.46)), alt = hip[1] - S.ter.at(hip[0], hip[2]); for (let e = 0; e < 3; e++) { Y[e] /= k; X[e] /= k; }
      const d = deW.get(i) ?? deH.get(i), P = c.puxadas.get(i) ?? [...c.puxadas.values()].find((q) => q.w === s), chao = V.re.chao.ocupa(i), txt = () => `t ${T} homem ${i} ${s.st} ${s.act} ${H?.faz ?? (F ? "ferido" : "solto")} ${d?.fase ?? ""} ${P?.fase ?? ""}`;
      if (u && !chao) {
        const j = hypot(hip[0] - u.hip[0], hip[1] - u.hip[1], hip[2] - u.hip[2]) / F60, g = (v: P3, w: P3) => atan2(hypot(v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]), v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) * (180 / PI) / dt;
        if (ferido && (F || u.era)) { this.nota("B10 ferido: salto por 1/60 s (m)", j, 0.1, txt); if (!F?.solto) this.nota("B10 ferido: giro do tronco (graus/s)", g(Y, u.Y), 180, txt); }
        if (!ferido && H) { this.nota("homem: salto por 1/60 s, fora o degrau do chão (m)", hypot(hip[0] - u.hip[0], hip[2] - u.hip[2], alt - u.alt) / F60, 0.12, txt); if (d && d.fase !== "sai") { this.nota("homem da padiola: giro (graus/s)", g(X, u.X), 270, txt); } }
        if (H && H.faz !== "seu") for (let e = 0; e < 2; e++) { if (H.solta === e || u.solta === e) continue; const p = pes[e], q = u.pes[e], hp = p[1] - S.ter.at(p[0], p[2]), hq = q[1] - S.ter.at(q[0], q[2]); if (max(hp, hq) < 0.06 * k + 0.004 && H.faz !== "trata") this.nota(H.faz === "puxa" ? "V4 quem puxa: pé apoiado desliza (m/s)" : "V4 padioleiro: pé apoiado desliza (m/s)", hypot(p[0] - q[0], p[2] - q[2]) / dt, 0.1, txt); }
      }
      if (d && H && d.t.st === "load" && d.fase !== "sai" && u) { this.nota("B12 padioleiro no load (m/s)", H.v, 2.2, txt); if (d.F && d.fase === "vem") { const w = this.ponto(V, d.w!, "torso", 0, -0.3), n = this.ponto(V, d.w!, "torso", 0, 0.75), a = hip, lx = n[0] - w[0], lz = n[2] - w[2], q = min(1, max(0, ((a[0] - w[0]) * lx + (a[2] - w[2]) * lz) / (lx * lx + lz * lz || 1))); this.nota("B12 invade o corpo do ferido (m)", max(0, 0.32 - hypot(a[0] - w[0] - lx * q, a[2] - w[2] - lz * q)), 0, txt); } }
      if (H && d && (d.fase === "ergue" || d.fase === "leva" || d.fase === "baixa") && H.pega > 0.99) { const Q = d.pad, co = Math.cos(Q.f), se = Math.sin(Q.f); let m = 0; for (let e = 0; e < 2; e++) { const h = this.ponto(V, s, "farm", e, -0.28), dx = h[0] - Q.x, dz = h[2] - Q.z, lado = dx * co - dz * se, ao = dx * se + dz * co, y = Q.y - Math.tan(Q.arfa) * ao; m = max(m, hypot(abs(lado) - 0.29, h[1] - y)); } this.nota("mão no varal (m)", m, 0.06, txt); }
      if (H && d && d.fase === "leva" && H.pega > 0.99) this.nota("padioleiro em marcha: afunda (m)", max(0, 0.82 - alt / H.k), 0.2, txt);
      if (P && P.h.s === s && P.fase === "puxa" && P.F) { const n = this.ponto(V, P.w, "torso", 0, 0.56); let m = 9; for (let e = 0; e < 2; e++) { const h = this.ponto(V, s, "farm", e, -0.28); m = min(m, hypot(h[0] - n[0], h[1] - n[1], h[2] - n[2])); } if (P.u > 0 || P.fase === "puxa") this.nota("B14 mão de quem puxa até o pescoço (m)", m, 0.06, txt); }
      if (F && d && s.st === "down" && s.lift > 0.05) { if (!this.sobe.has(i)) this.sobe.set(i, S.t); const a = hypot(hip[0] - s.x, hip[2] - s.z); this.nota("B11 atraso do ferido levado (m)", a, 5, txt); if (S.t - this.sobe.get(i)! > 14) this.nota(d.fim ? "B11 atraso nos últimos passos até a esteira (m)" : "B11 atraso depois de 14 s, em marcha (m)", a, d.fim ? 5 : 0.3, txt); } else this.sobe.delete(i);
      if (H && d) this.nota("T9 atraso do padioleiro (m)", hypot(hip[0] - s.x, hip[2] - s.z), 10, txt); if (u && !H && !F && u.resta > 0 && !chao && !ferido) this.nota("T9 depois de solto: salto por 1/60 s (m)", hypot(hip[0] - u.hip[0], hip[2] - u.hip[2]) / F60, 0.16, txt);
      if (ferido && !s.crawl && s.st === "down" && !F && !chao && s.lift < 0.05 && s.x === s.px && s.z === s.pz) { const q = this.quieto.get(i); if (!q) this.quieto.set(i, { x: hip[0], z: hip[2], t: S.t }); else if (S.t - q.t > 0.5) this.nota("B15 ferido parado escorrega (m)", hypot(hip[0] - q.x, hip[2] - q.z), 0.02, txt); } else this.quieto.delete(i);
      this.ant.set(i, { hip, Y, X, pes, resta: H || F ? 90 : u!.resta - 1, solta: H?.solta ?? -1, alt, era: !!F || (!!u && u.era && !H) });
    }
    for (const [t, d] of c.duplas) { const Q = d.pad, u = this.padAnt.get(t); if (u && d.fase !== "caida") this.nota("padiola: salto por 1/60 s (m)", hypot(Q.x - u[0], Q.y - u[1], Q.z - u[2]) / F60, 0.13, () => `t ${T} equipe ${t.id} ${d.fase}`); this.padAnt.set(t, [Q.x, Q.y, Q.z]); } for (const t of this.padAnt.keys()) if (!c.duplas.has(t)) this.padAnt.delete(t);
  }
  fim(): { m: Medidas; conta: Record<string, number> } { const m: Medidas = {}; for (const [k, e] of Object.entries(this.L)) { e.v.sort((a, b) => a - b); m[k] = { n: e.v.length, max: e.max, fora: e.fora, onde: e.onde, p99: e.v[Math.floor(e.v.length * 0.99)] }; } return { m, conta: { viagens: this.viagens, erguidos: this.erguidos, entregues: this.entregues, arrastos: this.arrastos, fisicos: this.fisicos } }; }
}

/** Uma batalha inteira, noutro processo. */
/** Com `perto`, a câmera acompanha a 9 m quem é puxado pela gola, para o corpo dele ir pela física. */
async function parte(seed: number, t0: number, T: number, fps: number, vel: number, perto = 0) { const M = await abre(), D = new Medidor(M); const R = await batalha(M, { seed, t0, T, fps, vel, soma: 1e9, cada: (r) => { if (perto && r.n === 1) { const p = r.cam.position; let alvo: Soldier | undefined; p.set = (x: number, y: number, z: number) => { if (alvo?.act !== "drag") alvo = r.S.men.find((s: Soldier) => s.act === "drag"); p.x = alvo ? alvo.x + 5 : x; p.y = alvo ? r.S.ter.at(alvo.x, alvo.z) + 4 : y; p.z = alvo ? alvo.z + 6 : z; return p; }; } if (!r.parado) D.quadro(r.S, r.V, r.dt * vel); } }); const ms = R.ms.sort((a, b) => a - b); return { ...D.fim(), ms: ms[ms.length >> 1] }; }
if (process.argv[2] === "parte") { console.log("\n@" + JSON.stringify(await parte(...(process.argv.slice(3).map(Number) as [number, number, number, number, number, number])))); process.exit(0); }

let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok   " : "FALHA", n, x); if (!v) bad++; };
/** O pé apoiado pode escapar em até 0,2% dos quadros: é a ponta do pé que sai do chão um instante antes. */
const mostra = (nome: string, m: Medidas) => { for (const [k, e] of Object.entries(m)) ok(`${nome}: ${k}`, k.startsWith("V4") ? e.fora / e.n < 0.002 : !e.fora, `máx. ${e.max.toFixed(3)}, p99 ${e.p99.toFixed(3)}, ${e.fora} de ${e.n} fora${e.fora ? "; pior: " + e.onde : ""}`); };
/** Quatro homens num campo vazio, com a simulação de verdade dos padioleiros e do socorro: `t.a` e `t.b` a `dist` metros do ferido `w`, e o camarada `h`. */
const LIMPO = { act: "idle", pose: 0, v: 0, hp: 1, sup: 0, off: null, target: null, foe: null, fin: null, help: null, helper: null, carrier: null, low: false, crawl: false, lift: 0, hurt: 0, scar: 0, gib: 0, mor: 90, fat: 0, sleep: 1, food: 1, rest: 1, stab: false } as const;
interface Cena { rasteja?: boolean; dist?: number; de?: number; rumo?: number; ajuda?: boolean; abrigo?: { x: number; z: number }; x?: number; z?: number; morro?: boolean; k?: number; longe?: number }
async function cena(M: Modulos, o: Cena = {}) {
  semente(3); const S = new M.Sim(-1, 3), X = o.x ?? 300, Z = o.z ?? 150, D = S as unknown as { objectives: () => void; refuge: () => unknown; exposed: () => number }; S.commanders.length = 0; D.objectives = () => {}; if (!o.morro) S.ter.at = () => 0; S.hour = 12; if (o.abrigo) { D.refuge = () => o.abrigo!; D.exposed = () => 0; }
  const V = new M.Soldiers(S); await V.horses.carregou; const F: Field = new M.Field(S, new M.THREE.BoxGeometry(0.6, 0.1, 2.5)); for (const s of S.men) s.st = "gone"; for (const h of S.cav.horses) h.st = "gone"; V.vis.fill(0);
  const t = S.med[0].teams[0], G = S.men.filter((s) => s.side === 0 && s.rank === 0 && !s.c.cav && !s.c.eng && !s.c.band && !s.gunner && !s.medic && !s.porter && !s.gun), w = G[(o.k ?? 0) * 2 + 4], h = G[(o.k ?? 0) * 2 + 5], f = o.rumo ?? 0.6, d = o.dist ?? 12, a = o.de ?? 2; S.med[0].teams.length = 1; t.st = "wait"; t.t = 0; t.w = null;
  const poe = (s: Soldier, x: number, z: number, m: Partial<Soldier>) => { Object.assign(s, LIMPO, { x, z, px: x, pz: z, st: "ok" }, m); V.vis[s.id] = 1; }; poe(w, X, Z, { st: "down", hp: 0.3, bleed: 1e4, face: f, pface: f, crawl: !!o.rasteja, pose: 2, hurt: 16 }); for (const [m, l] of [[t.a, 0], [t.b, 2.1]] as const) poe(m, X + Math.sin(a) * (d + l), Z + Math.cos(a) * (d + l), {}); if (o.ajuda) { poe(h, X - 3, Z - 3, { help: w }); w.helper = h; }
  const olho = { x: X, y: 3, z: Z + 8 }; let acc = 0; return { S, V, F, t, w, h, roda: (T: number, dt = 1 / 60, ver?: () => void, parado = false) => { for (let q = 0; q < T - 1e-9; q += dt) { if (!parado) { acc += dt; while (acc >= M.DT) { S.step(); acc -= M.DT; } eventos(S, V); } const p = (V.re as unknown as { m: { onde(i: number): { x: number; z: number } | null } }).m.onde(w.id); if (p) { olho.x = p.x; olho.z = p.z + (o.longe ?? 8); } V.camera = olho; V.update(acc / M.DT, dt, -1, parado); F.update(acc / M.DT, V.vis, V.re.carga); ver?.(); } } };
}
/** Junta as medidas de várias cenas. */
const junta = (A: Medidas, B: Medidas) => { for (const [k, b] of Object.entries(B)) { const a = A[k]; if (!a) A[k] = { ...b }; else { if (b.max > a.max) { a.max = b.max; a.onde = b.onde; } a.n += b.n; a.fora += b.fora; a.p99 = max(a.p99, b.p99); } } return A; };
const V0 = (V: Soldiers) => V.re.carga as unknown as Dentro, M = await abre(), so = process.argv.find((a) => a.startsWith("--so="))?.slice(5) ?? "", quadros = [60, 30, 12].filter((f) => !/\d/.test(so) || so.includes(String(f)));
if (!so || so.includes("padiola")) for (const fps of quadros) {
  const A: Medidas = {}; let ent = 0, n = 0; for (let k = 0; k < 10; k++) { const C = await cena(M, { rasteja: k % 2 === 1, dist: 9 + k, de: k * 1.9, rumo: k * 2.3, ajuda: k % 3 === 0, k, z: 290, x: 270 + k * 3, morro: k > 5 }), D = new Medidor(M); C.roda(48, 1 / fps, () => D.quadro(C.S, C.V, 1 / fps)); const r = D.fim(); junta(A, r.m); n += r.conta.erguidos; ent += r.conta.entregues; if (process.argv.includes("-v")) console.log(k, r.conta, Object.entries(r.m).filter(([, e]) => e.fora).map(([q, e]) => `${q} ${e.max.toFixed(2)} ${e.fora} ${e.onde}`)); }
  ok(`padiola no campo, ${fps} quadros: dez feridos erguidos e deitados`, n >= 10 && ent >= 10, `${n} erguidos, ${ent} deitados`); mostra(`padiola no campo, ${fps} quadros`, A);
}
if (!so || so.includes("arrasto")) for (const fps of quadros) for (const longe of [8, 55]) {
  const nome = `arrasto no campo, ${fps} quadros, câmera a ${longe} m`, A: Medidas = {}; let n = 0, g = 0; for (let k = 0; k < 8; k++) { const C = await cena(M, { rasteja: k % 2 === 1, dist: 80, rumo: k * 1.7, ajuda: true, k, longe, morro: k > 5, abrigo: { x: 300 + 8 * Math.sin(k * 2.2), z: 150 + 8 * Math.cos(k * 2.2) } }), D = new Medidor(M); C.roda(14, 1 / fps, () => D.quadro(C.S, C.V, 1 / fps)); const r = D.fim(); junta(A, r.m); n += r.conta.arrastos; g += r.conta.fisicos; if (process.argv.includes("-v")) console.log(k, r.conta, Object.entries(r.m).filter(([, e]) => e.fora).map(([q, e]) => `${q} ${e.max.toFixed(2)} ${e.fora} ${e.onde}`)); }
  ok(`${nome}: oito puxados pela gola`, n >= 8 && (g === 0) === longe > 45, `${n}, ${g} com o corpo na física`); mostra(nome, A);
}
if (!so || so.includes("meio")) {
  for (const [nome, longe, quem, quando] of [["perto, morre o da frente", 8, "a", 9], ["longe, morre o de trás", 70, "b", 9], ["perto, ao erguer", 8, "a", 5.2]] as const) { // um padioleiro morre com o ferido nas mãos
    const C = await cena(M, { dist: 9, longe, k: 2 }), D = new Medidor(M), c = V0(C.V); C.roda(quando, 1 / 60, () => D.quadro(C.S, C.V, 1 / 60)); const antes = D.ponto(C.V, C.w, "torso", 0, 0), m = C.t[quem]; m.st = "dead"; let salto = 0, u = antes, T = 0, chegou = 9; const morto = D.ponto(C.V, m, "torso", 0, 0);
    let mu = morto, ms = 0; C.roda(4, 1 / 60, () => { T += 1 / 60; const h = D.ponto(C.V, C.w, "torso", 0, 0), n = D.ponto(C.V, m, "torso", 0, 0); salto = max(salto, hypot(h[0] - u[0], h[1] - u[1], h[2] - u[2])); ms = max(ms, hypot(n[0] - mu[0], n[1] - mu[1], n[2] - mu[2])); mu = n; u = h; if (chegou === 9 && h[1] < 0.25) chegou = T; }); const pad = [...c.duplas.values()][0]?.pad;
    ok(`largado no meio, ${nome}: cai dali mesmo, sem salto`, salto < 0.1 && ms < 0.12 && chegou < 1.2 && hypot(u[0] - antes[0], u[2] - antes[2]) < 1.2, `salto ${salto.toFixed(3)} m, no chão em ${chegou.toFixed(2)} s, a ${hypot(u[0] - antes[0], u[2] - antes[2]).toFixed(2)} m; o morto ${ms.toFixed(3)} m`); ok(`largado no meio, ${nome}: a padiola fica no chão`, !!pad && pad.y < 0.13, pad?.y.toFixed(3) ?? "sumiu");
  }
}
if (!so || so.includes("pausa")) { // parado, nada muda
  for (const [nome, o, L] of [["padiola", { dist: 9, rasteja: true }, [1.5, 3, 4, 4.8, 5.6, 9]], ["arrasto", { dist: 80, ajuda: true, abrigo: { x: 306, z: 154 } }, [1, 1.9, 2.3, 4, 8.2]]] as const) {
    const C = await cena(M, o), D = await cena(M, o); let t = 0, iguais = true, depois = true; for (const q of L) { C.roda(q - t); D.roda(q - t); t = q; const a = matrizes(C.V, undefined, C.F).v; C.roda(0.5, 1 / 60, () => { iguais &&= matrizes(C.V, undefined, C.F).v === a; }, true); C.roda(0.2); D.roda(0.2); t += 0.2; depois &&= matrizes(C.V, undefined, C.F).v === matrizes(D.V, undefined, D.F).v; }
    ok(`pausa no meio, ${nome}: nenhuma peça se mexe`, iguais, `${L.length} pausas de 30 quadros`); ok(`pausa no meio, ${nome}: segue como quem não parou`, depois);
  }
}
if ((!so && !process.argv.includes("--rapido")) || so.includes("batalha")) { // a de verdade: semente, segundo em que começa, duração, quadros, velocidade
  const L = [[3, 125, 50, 60, 1], [5, 60, 70, 30, 1], [3, 135, 60, 60, 4], [8, 130, 60, 12, 1], [3, 125, 50, 60, 1, 1]] as const, R = await Promise.all(L.map((a) => aparte<{ m: Medidas; conta: Record<string, number>; ms: number }>(eu, "parte", ...a.map(String))));
  R.forEach((r, k) => { const [s, a, T, f, v, p] = L[k], nome = `batalha ${s}, ${a} a ${a + T} s, ${f} quadros${v > 1 ? ", " + v + "x" : ""}${p ? ", câmera junto do arrasto" : ""}`; console.log("      " + nome, JSON.stringify(r.conta), `${r.ms.toFixed(1)} ms por quadro`); mostra(nome, r.m); });
}
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exitCode = bad ? 1 : 0;
