// Roda o desenho dos soldados (`Soldiers`) em node, sem navegador, e tira somas de verificação das matrizes. Usado pelos testes das reações.
// `abre(raiz)` pode apontar para outra cópia de `lib`, e assim a versão nova e a de antes rodam lado a lado; `three` e `public` vêm sempre deste projeto.
import { registerHooks } from "node:module"; import { existsSync, readFileSync, writeFileSync } from "node:fs"; import { execFile } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url"; import { resolve } from "node:path";
export const RAIZ = resolve(fileURLToPath(import.meta.url), "../../..").replaceAll("\\", "/") + "/";
/** Trocas de texto em memória, para experiências: [arquivo, de, para]. Encher antes de `abre`. */
export const remendos = [];
const PACOTE = pathToFileURL(RAIZ + "package.json").href;
registerHooks({
  resolve(s, c, n) { // os arquivos do jogo importam sem extensão
    if (s.startsWith(".") && !/\.(ts|js|mjs|mts|json)$/.test(s) && c.parentURL) { const u = new URL(s + ".ts", c.parentURL); if (existsSync(fileURLToPath(u))) return n(u.href, c); }
    if (!/^(\.|file:|node:|[a-zA-Z]:)/.test(s) && !c.parentURL?.includes("/node_modules/")) return n(s, { ...c, parentURL: PACOTE }); return n(s, c);
  },
  load(u, c, n) { const L = remendos.filter(([f]) => u.endsWith(f)); if (!L.length) return n(u, c); let t = readFileSync(fileURLToPath(u), "utf8").replaceAll("\r\n", "\n"); for (const [f, a, b] of L) { if (!t.includes(a)) throw new Error("remendo sem lugar em " + f + ": " + a.slice(0, 60)); t = t.replace(a, () => b); } return { format: "module-typescript", source: t, shortCircuit: true }; },
});
globalThis.fetch = async (u) => { const f = RAIZ + "public" + String(u).split("?")[0]; return existsSync(f) ? new Response(readFileSync(f), { status: 200 }) : new Response(null, { status: 404 }); };
/** `Math.random` com semente. */
export const semente = (k) => { let s = k * 7919 + 1; Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Os módulos do jogo, da cópia em `raiz`. */
export async function abre(raiz = RAIZ) {
  const im = (p) => import(pathToFileURL(raiz + p).href), [sim, sol, lay, det, rag, sup] = await Promise.all(["sim/sim", "render/soldiers", "render/layers", "render/detail", "render/ragdoll", "render/supply"].map((p) => im("lib/" + p + ".ts").catch((e) => { if (p === "render/supply") return {}; throw e; })));
  return { raiz, im, THREE: await import("three"), Sim: sim.Sim, DT: sim.DT, Soldiers: sol.Soldiers, uni: sol.uni, Field: lay.Field, LOD: det.LOD, rag, sup };
}

/** Soma de verificação de 32 bits sobre os bits dos números, sem arredondar nada. */
export class Soma { h = 0x811c9dc5; f(A) { const u = new Uint32Array(A.buffer, A.byteOffset, A.byteLength >> 2); let h = this.h; for (let i = 0; i < u.length; i++) { h = Math.imul(h ^ u[i], 0x01000193); h ^= h >>> 15; } this.h = h >>> 0; return this; } n(...L) { return this.f(new Float64Array(L)); } get v() { return this.h.toString(16).padStart(8, "0"); } }
/** Todas as malhas com cópias que o desenho enche: peças, cavalos, mortos deixados no chão e, se ligados, os ossos dos personagens novos. */
export function matrizes(V, s = new Soma(), campo = null) { for (const g of campo ? [V.group, V.fallen.group, campo.group] : [V.group, V.fallen.group]) g?.traverse((o) => { if (o.isInstancedMesh) s.f(o.instanceMatrix.array); }); if (V.novos && V.corpos?.D) s.f(V.corpos.D); return s; }
/** O estado de quem luta, na simulação. */
export function luta(S, s = new Soma()) { for (const m of S.men) s.n(m.x, m.z, m.face, m.hp, m.lift, m.v, m.up ? 1 : 0, m.mor, m.ammo, m.hits ?? 0, ["ok", "rout", "down", "dead", "evac", "sur", "gone"].indexOf(m.st)); for (const h of S.cav.horses) s.n(h.x, h.z, h.face, h.v); return s.n(S.rng.s, S.art.rng.s, S.t); }
/** O que `game.ts` faz com os eventos, só na parte que toca os soldados, e na mesma ordem. */
export function eventos(S, V) {
  V.re?.sente(S.events);
  for (const e of S.events) {
    if (e.k === "impact") V.shock(e.x, e.z, 3.5, 0.5); else if (e.k === "gun") V.shock(e.x, e.z, 9, 0.5); else if (e.k === "boom") { V.shock(e.x, e.z, e.on === "ar" ? 30 : 24, 1); V.toss(e.x, e.z, e.on === "ar" ? 0 : 4.2); }
    else if (e.k === "fall") V.fell(e.id, e.dx, e.dz, e.f); else if (e.k === "body") V.keep(e.id, e.seed); else if (e.k === "novo") V.novo(e.id); else if (e.k === "hit") V.shock(e.x, e.z, 2.5, 0.65);
  }
  S.events.length = 0;
}
/** Uma batalha com o desenho por cima, como no jogo. `t0`: segundos que a simulação anda sozinha antes; `vel`: 1 ou 4; `pausa`: [a cada tantos quadros, para por quantos]; `soma`: de quantos em quantos quadros entram as matrizes; `cada`: chamado depois de cada quadro. */
export async function batalha(M, { seed = 5, t0 = 0, T = 60, fps = 60, vel = 1, novos = false, ligado = true, troca = 0, pausa = null, soma = 5, marcas = 20, camera = true, cada = null, antiga = false } = {}) {
  semente(seed); const { THREE, DT } = M, S = new M.Sim(-1, seed); if (antiga && S.retirada) S.mente.on.retirada = S.mente.on.canto = false; while (S.t < t0 - 1e-6) { S.step(); S.events.length = 0; }
  semente(seed + 100); M.LOD.hi = M.LOD.top = novos; const V = new M.Soldiers(S); if (V.re) V.re.ligado = ligado; await V.horses.carregou; if (novos) await V.trajar(true, () => {}); const F = new M.Field(S, new THREE.BoxGeometry(0.6, 0.1, 1.9)), cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 600); cam.position.set(220, 30, 200); cam.lookAt(220, 0, 150);
  const R = { S, V, F, cam, dt: 1 / fps, vel, n: 0, acc: 0, ms: [], parado: false }, dt = R.dt, total = Math.round((T * fps) / vel), passo = Math.max(1, Math.floor(total / marcas)), A = [], sm = new Soma(); let foco = null, resto = 0;
  const desenha = (parado) => {
    if (R.n % 30 === 0) { const L = S.men.filter((s) => s.st === "ok" && s.foe); foco = L[(R.n / 30) % Math.max(1, L.length) | 0] ?? S.men[0]; } if (foco) { cam.position.set(foco.x + 6, S.ter.at(foco.x, foco.z) + 7, foco.z + 22); cam.lookAt(foco.x, S.ter.at(foco.x, foco.z) + 1, foco.z); cam.updateMatrixWorld(); }
    if (camera && "camera" in V) V.camera = cam.position; const a = performance.now(); V.update(R.acc / DT, parado ? dt : dt * vel, -1, parado); R.ms.push(performance.now() - a); if (novos) V.vestir(cam); F.update(R.acc / DT, V.vis, V.re?.carga); if (S.ter.dirty.length) { S.ter.dirty.length = 0; } R.parado = parado; if (R.n++ % soma === 0) matrizes(V, sm, F); cada?.(R);
  };
  for (let q = 0; q < total; q++) { if (troca) R.vel = vel = Math.floor((q * dt) / troca) % 2 ? 4 : 1; R.acc += dt * vel; while (R.acc >= DT) { S.step(); R.acc -= DT; } eventos(S, V); desenha(false); if (pausa && q % pausa[0] === pausa[0] - 1) for (let k = 0; k < pausa[1]; k++) desenha(true); if ((q + 1) % passo === 0 && A.length < marcas) A.push(sm.v); } R.marcas = A; R.luta = luta(S).v; R.mortos = corpos(V).v; R.conta = { mortos: S.men.filter((s) => s.st === "dead").length, feridos: S.men.filter((s) => s.st === "down" || s.st === "evac").length, corpos: V.pile.size, quadros: R.n }; return R;
}
/** A mesma batalha sem desenho. */
export function seca(M, { seed = 5, t0 = 0, T = 60, antiga = false }) { const S = new M.Sim(-1, seed); if (antiga && S.retirada) S.mente.on.retirada = S.mente.on.canto = false; while (S.t < t0 - 1e-6) { S.step(); S.events.length = 0; } return S; }
/** Os corpos dos mortos: pontos e velocidade. */
export function corpos(V, s = new Soma()) { V.rag.forEach((g, i) => { if (g && !g.vivo) { s.n(i); s.f(g.p).f(g.o); } }); return s; }

/** G1: 200 quedas de mortos, direto na física: tiro, estouro, vala e ladeira, a 60, 30 e 12 quadros. */
export function quedas({ Rag, Pile, J, HEAD }) {
  semente(41); const K = 1.1, rnd = Math.random, out = {}, plano = () => 0, vala = (x) => { const d = Math.abs(x - 50); return d < 1.2 ? -0.92 : d < 2 ? -0.92 + (d - 1.2) * 1.6 : 0.36; }, ladeira = (x, z) => x * 0.35 + Math.sin(z) * 0.1;
  const nasce = (x, z, f, g) => { const q = new Rag(K, rnd() < 0.6), c = Math.cos(f), s = Math.sin(f), put = (j, a, y, b) => q.set(j, x + (a * c + b * s) * K, g + y * K, z + (-a * s + b * c) * K); put(J.hip, 0, 0.9, 0); put(J.neck, 0, 1.46, 0); put(J.head, 0, 1.46 + HEAD, 0); put(J.hat, 0, 1.75, 0); for (const o of [0, 1]) { const d = o ? 1 : -1; put(J.shL + o, 0.205 * d, 1.37, 0); put(J.hL + o, 0.095 * d, 0.88, 0); put(J.elL + o, 0.27 * d, 1.1, -0.05); put(J.haL + o, 0.27 * d, 0.84, 0.05); put(J.knL + o, 0.1 * d, 0.46, 0.05); put(J.ftL + o, 0.1 * d, 0.05, 0); } put(J.butt, 0.2, 0.9, -0.2); put(J.muz, 0.2, 1.3, 1.03); return q; };
  for (const [nome, at, x0] of [["tiro", plano, 100], ["estouro", plano, 100], ["vala", vala, 48.3], ["ladeira", ladeira, 30]]) { const s = new Soma(), pile = new Pile(); for (let k = 0; k < 50; k++) { const x = x0 + (k % 3) * 0.2, z = 50 + (k % 10) * 1.1, q = nasce(x, z, rnd() * 6.28, at(x, z)), a = rnd() * 6.28, dt = [1 / 60, 1 / 30, 1 / 12][k % 3]; q.hit(Math.sin(a), Math.cos(a), nome === "tiro" ? 0 : nome === "estouro" ? 0.1 + 0.9 * rnd() : (k % 2) * rnd(), rnd); for (let e = 0; e < 15 / dt && !q.still; e++) { q.update(dt, at, pile); s.f(q.p); } } out[nome] = s.v; } return out;
}
const LIMPO = { st: "ok", act: "idle", pose: 0, v: 0, hp: 1, sup: 0, mor: 80, fat: 0, sleep: 1, food: 1, rest: 1, mood: 0, off: null, target: null, foe: null, fin: null, help: null, helper: null, carrier: null, low: false, crawl: false, stab: false, away: false, lift: 0, gib: 0, scar: 0, hurt: 0, burn: 0, char: 0, gun: null, box: null, up: false, face: 0, pface: 0, hitT: -99, fireT: -99, meleeT: 0 };
/** Homens de pé num campo plano e vazio, 2 m entre um e outro, sem câmera nem batalha: o palco das reações. A simulação não anda; `roda` só conta o tempo e desenha. */
export async function campo(M, n = 1, muda = {}, quem = (s) => s.side === 0 && s.rank === 0 && !s.c.cav && !s.c.eng && !s.c.band && !s.gunner && !s.medic && !s.porter && !s.gun) {
  semente(11); const S = new M.Sim(-1, 3); S.commanders.length = 0; S.ter.at = () => 0; S.hour = 12; for (const s of S.men) s.st = "gone"; for (const h of S.cav.horses) h.st = "gone"; const V = new M.Soldiers(S); await V.horses.carregou; V.vis.fill(0);
  const L = S.men.filter(quem).slice(0, n); L.forEach((s, k) => { const x = 300 + (k - (n - 1) / 2) * 2; Object.assign(s, LIMPO, { x, z: 200, px: x, pz: 200 }, muda); s.c.cd = 999; s.c.order.k = "hold"; s.c.sup = 0; V.vis[s.id] = 1; });
  return { S, V, L, roda: (T, dt = 1 / 60, parado = false, ver) => { for (let t = 0; t < T - 1e-9; t += dt) { if (!parado) S.t += dt; V.update(1, dt, -1, parado); ver?.(); } } };
}
/** G8: `modo` 0: reações desligadas; 1: ligadas; 2: ligadas, com a regra antiga de deitado ou em pé, sem meio-termo; 3 e 4: como 0 e 1, mas só o último quadro de cada ação, já assentado.
 * A vitrine da referência. Um homem num campo plano, sem câmera e sem eventos, 50 quadros de 0,05 s em cada ação, como em `lib/referencia/vitrine.ts`. */
export async function vitrine(M, modo = 1) {
  semente(9); const S = new M.Sim(-1, 1), out = {}; S.commanders.length = 0; S.ter.at = () => 0; S.hour = 12; for (const s of S.men) s.st = "gone"; for (const h of S.cav.horses) h.st = "gone"; const V = new M.Soldiers(S); if (V.re) { V.re.ligado = modo !== 0 && modo !== 3; if (modo === 2) V.re.liso = false; } await V.horses.carregou; const X = 300, Z = 200, papel = { infante: (s) => s.rank === 0 && !s.c.cav && !s.c.eng && !s.c.band && !s.gunner && !s.medic && !s.porter && !s.gun, oficial: (s) => s.rank === 1 && !s.c.cav, padioleiro: (s) => !!s.medic, musico: (s) => !!s.c.band, cavalariano: (s) => !!s.c.cav && s.rank === 0 };
  const acoes = { parado: {}, mira: { act: "aim" }, carrega: { act: "load" }, joelho: { act: "aim", pose: 1 }, deitado: { pose: 2, act: "aim" }, corre: { v: 4 }, foge: { v: 4, st: "rout" }, cava: { act: "dig" }, ferido: { st: "down", hp: 0.2, pose: 2 }, rasteja: { st: "down", hp: 0.3, pose: 2, crawl: true, v: 0.7 }, trata: { act: "treat", pose: 1 }, puxa: { act: "drag", v: 1.4 }, carregado: { st: "down", lift: 0.66 }, morto: { st: "dead", hp: 0 } };
  for (const [p, f] of Object.entries(papel)) for (const lado of [0, 1]) for (const [a, muda] of Object.entries(acoes)) {
    const s = S.men.find((q) => q.side === lado && f(q)); if (!s) continue; for (const q of S.men) q.st = "gone"; for (const h of S.cav.horses) h.st = "gone"; V.vis.fill(0);
    Object.assign(s, LIMPO, { x: X, z: Z, px: X, pz: Z}, muda); s.c.cd = 999; s.c.order.k = "hold"; s.c.sup = 0;
    if (p === "cavalariano" && !["parado", "mira"].includes(a)) { const h = S.cav.horses[0]; s.horse = h; s.up = true; Object.assign(h, { st: "up", by: s, x: X, z: Z, px: X, pz: Z, face: 0, pface: 0, v: s.v, hitT: -99 }); }
    const sm = new Soma(); for (let i = 0; i < 50; i++) { S.t += 0.05; V.update(1, 0.05, -1, false); if (modo < 3 || i === 49) matrizes(V, sm); } out[`${p} ${lado} ${a}`] = sm.v;
  } return out;
}
/** Vigia uma batalha inteira pelas malhas, homem por homem: saltos (G4), tetos (G6), corpos esquecidos (G9), peças soltas e números que não são números. `troca`: a cada tantos segundos passa de 1x a 4x e volta.
 * Salto: o que uma junta anda por 1/60 s, contado do chão, do lugar que a simulação lhe dá ou do quadril, o que for menor. */
export async function vigia(M, o) {
  const X = new Map(), R = { saltos: { livre: [0, 0], reage: [0, 0], monta: [0, 0] }, piores: [], solto: 0, soltos: [], nan: 0, corpos: 0, contas: 0, novos4: 0, quedas: 0, preso: 0, presos: [], sobra: 0 }, hyp = Math.hypot, ha = new Map();
  const cada = ({ S, V, n, dt, acc, parado }) => {
    if (parado) return; const r = V.re?.ligado ? V.re : null, T = S.t, vel = V.velDoTeste ?? 1, F = Math.max(1, dt * vel * 60), al = acc / M.DT, L = r?.chao?.L ?? new Map(), Fe = r?.carga?.feridos ?? new Map(), Ho = r?.carga?.homens ?? new Map();
    if (r) { const q = r.m.quadro, c = r.chao.corpos + r.carga.corpos; R.corpos = Math.max(R.corpos, c); if (!q.sobra) R.contas = Math.max(R.contas, c * q.passos); R.sobra = Math.max(R.sobra, q.sobra); for (const i of L.keys()) if (!ha.has("q" + i)) { R.quedas++; if (vel === 4 && dt > 1 / 13) R.novos4++; } }
    const dura = (k, sim, lim, x) => { if (!sim) { ha.delete(k); return; } if (!ha.has(k)) ha.set(k, T); const d = T - ha.get(k); if (k[0] !== "q" && d > R.preso) R.preso = d; if (d > lim && !ha.has("!" + k)) { ha.set("!" + k, T); R.presos.push(`${k} ${d.toFixed(0)} s, t ${T.toFixed(1)} ${x()}`); } };
    for (const s of S.men) {
      const i = s.id, vivo = s.st !== "dead" && s.st !== "gone" && s.st !== "evac", C = V.caidos.get(i), g = V.rag[i], txt = () => `${s.st} ${s.act} ${s.up ? "montado" : ""} ${L.get(i)?.fase ?? ""} ${Ho.get(i)?.faz ?? ""} ${Fe.has(i) ? "levado" : ""}`; dura("q" + i, L.has(i), 25, txt); dura("c" + i, vivo && !!C, 25, txt); dura("r" + i, vivo && !!g, 25, txt); dura("m" + i, !vivo && (!!C?.viva || L.has(i) || g?.vivo === true), 1, txt);
      if (!vivo || V.vis[i] < 0.5) { X.delete(i); continue; } const D = V.pool[M.uni(s)], a = D.torso.a, j = V.li[i], b = j * 16, k = hyp(a[b], a[b + 1], a[b + 2]); if (Number.isNaN(k) || Number.isNaN(a[b + 12] + a[b + 13] + a[b + 14])) { R.nan++; continue; } if (k < 0.5) { X.delete(i); continue; }
      const p = new Float64Array(24), pt = (n, A, e, y) => { e *= 16; for (let c = 0; c < 3; c++) p[n * 3 + c] = A[e + 12 + c] + A[e + 4 + c] * y; }; pt(0, a, j, 0); pt(1, a, j, 0.56); for (const e of [0, 1]) { pt(2 + e, D.farm.a, j * 2 + e, -0.28); pt(4 + e, D.shin.a, j * 2 + e, -0.46); } const f = i * 16, G = V.rifle.a, arma = hyp(G[f], G[f + 1], G[f + 2]) > 0.5; if (arma) for (let c = 0; c < 3; c++) p[18 + c] = G[f + 12 + c]; p[21] = s.px + (s.x - s.px) * al; p[23] = s.pz + (s.z - s.pz) * al; for (const v of p) if (Number.isNaN(v)) { R.nan++; break; }
      const d = (m, n) => hyp(p[m * 3] - p[n * 3], p[m * 3 + 1] - p[n * 3 + 1], p[m * 3 + 2] - p[n * 3 + 2]), lon = Math.max(d(1, 2) / 0.82, d(1, 3) / 0.82, d(0, 4) / 1.08, d(0, 5) / 1.08, arma ? Math.min(d(6, 2), d(6, 3), d(6, 0)) : 0) / k; if (lon > 1) { R.solto++; if (R.soltos.length < 12) R.soltos.push(`${lon.toFixed(2)} t ${T.toFixed(2)} homem ${i} ${txt()} ${[d(1, 2), d(1, 3), d(0, 4), d(0, 5), arma ? d(6, 3) : 0].map((v) => (v / k).toFixed(2))}`); }
      const u = X.get(i), re = r && (r.quem?.[i] || L.has(i) || V.fica.has(i) || C), grupo = s.up || C && !C.viva || g ? "monta" : re ? "reage" : "livre"; X.set(i, { p, arma, re: re ? T : u?.re ?? -9 }); if (!u) continue; const vai = grupo === "livre" && T - u.re < 0.5 ? "reage" : grupo, sx = p[21] - u.p[21], sz = p[23] - u.p[23]; let max = 0, qual = 0;
      for (let m = 0; m < 6; m++) { const x = p[m * 3] - u.p[m * 3], y = p[m * 3 + 1] - u.p[m * 3 + 1], z = p[m * 3 + 2] - u.p[m * 3 + 2], w = Math.min(hyp(x, y, z), hyp(x - sx, y, z - sz), m ? hyp(x - p[0] + u.p[0], y, z - p[2] + u.p[2]) : 9) / F; if (w > max) { max = w; qual = m; } }
      const c = R.saltos[vai]; c[0]++; if (max > 0.12) { c[1]++; R.piores.push([+max.toFixed(3), ["quadril", "pescoço", "mão 0", "mão 1", "pé 0", "pé 1"][qual], i, +T.toFixed(2), txt(), vai]); }
    }
  };
  let V0 = null; await batalha(M, { ...o, soma: 1e9, cada: (q) => { V0 ??= q.V; V0.velDoTeste = q.vel; cada(q); } }).then((q) => { R.quadros = q.n; const vivos = new Set(q.S.men.filter((s) => s.st !== "dead" && s.st !== "gone" && s.st !== "evac").map((s) => s.id)); R.fim = { caidos: [...q.V.caidos].filter(([i, c]) => c.viva && !q.V.re.chao.L.has(i)).length, semDono: q.V.re?.chao.L ? [...q.V.re.chao.L.keys()].filter((i) => !q.V.caidos.get(i)?.viva).length : 0, rag: q.V.rag.filter((g, i) => g?.vivo && !q.V.re.chao.L.has(i) && !q.V.re.carga.feridos?.has(i)).length, pilha: q.V.rag.filter((g, i) => g && vivos.has(i) && q.V.pile.has(g.tag)).length, soltas: q.V.pile.size - q.V.rag.filter((g) => g && q.V.pile.has(g.tag)).length }; });
  return R;
}
/** As batalhas gravadas, todas sem a retirada de pé (`antiga`), para baterem com as somas de antes dela: 300 s a 30 quadros; 300 s a 4x; 300 s a 12 quadros com pausas curtas; personagens novos; e uma pausa longa, com todos os quadros na soma. */
export const CASOS = {
  longa: { antiga: true, seed: 5, T: 300, fps: 30 }, quatro: { antiga: true, seed: 1, T: 300, fps: 60, vel: 4 }, lenta: { antiga: true, seed: 3, T: 300, fps: 12, pausa: [40, 12] },
  novos: { antiga: true, seed: 5, t0: 200, T: 30, fps: 30, novos: true, soma: 3 }, pausa: { antiga: true, seed: 5, t0: 220, T: 4, fps: 60, pausa: [80, 120], soma: 1 },
};
export const SOMAS = RAIZ + "scripts/apoio/somas-hoje.json";
/** Roda uma parte em outro processo e devolve o que ela imprimiu em JSON; as batalhas correm ao mesmo tempo. */
export const aparte = (arquivo, ...a) => new Promise((ok, no) => execFile(process.execPath, [arquivo, ...a], { maxBuffer: 1 << 26 }, (e, o, x) => { if (e) return no(new Error(a.join(" ") + ": " + (x || e.message).slice(-1500))); ok(JSON.parse(o.slice(o.lastIndexOf("\n@") + 2))); }));
const resumo = (R) => ({ marcas: R.marcas, luta: R.luta, mortos: R.mortos, conta: R.conta });
/** Uma parte: `quedas`, `vitrine` ou o nome de uma batalha. */
export async function parte(nome, raiz, modo = 1) { const M = await abre(raiz); return nome === "quedas" ? quedas(M.rag) : nome === "vitrine" ? vitrine(M, modo) : nome.startsWith("{") ? vigia(M, { ...JSON.parse(nome), ligado: modo !== 0 }) : resumo(await batalha(M, { ...CASOS[nome], ligado: modo !== 0 })); }
// node scripts/apoio/desenho.mjs parte <nome> [raiz] [modo]  |  grava <raiz> [modo]: grava as somas da versão em `raiz`, que se toma como a de hoje
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, eu, faz, a, b, c] = process.argv; if (faz === "parte") console.log("\n@" + JSON.stringify(await parte(a, b, +(c ?? 1))));
  else if (faz === "grava") { const L = ["quedas", "vitrine", ...Object.keys(CASOS)], R = await Promise.all(L.map((n) => aparte(eu, "parte", n, a, b ?? "1"))); writeFileSync(SOMAS, JSON.stringify({ node: process.version, maquina: process.platform + " " + process.arch, ...Object.fromEntries(L.map((n, k) => [n, R[k]])) }, null, 1) + "\n"); console.log("gravado em", SOMAS); }
}
