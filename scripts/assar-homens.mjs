// Prepara os personagens novos para o jogo: monta cada figura do protótipo em detalhe pleno, reduz a quatro níveis e grava em public/homens.
// Uso: node scripts/assar-homens.mjs [nome…]   (sem nomes, todas). Leva alguns minutos; o jogo só lê o resultado.
// Vértice de 24 bytes: posição (3 int16 normalizados × ESC, 1 vago), normal (3 int8, 1 vago), cor em raiz quadrada (3 uint8) e tipo de material (1), ossos (4 uint8) e pesos (4 uint8).
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { cpus } from "node:os";
import * as C from "../lib/prototipo/corpo.js";
import { HATS, TOOLS, soldier } from "../lib/prototipo/figuras.js";
import { ELENCO } from "../lib/prototipo/elenco.js";

const OUT = new URL("../public/homens/", import.meta.url), ESC = 1.25;
/** Tamanho das células em cada nível: corpo, mãos e rosto. Olhos, sobrancelhas e boca não estão na malha: quem os desenha é o shader de `corpos.ts`. O primeiro é só do gráfico alto e fica em arquivo à parte. */
const NIVEIS = [[0.022, 0.011, 0.006], [0.038, 0.021, 0.0095], [0.095, 0.05, 0.022], [0.15, 0.085, 0.04]];
/** Quinto nível, para a vista aberta: só as peças grandes, em células que ignoram cor e direção. */
const LONGE = [0.13, 0.12];
const TIPO = { cloth: 0, cloth2: 0, wool: 0, cord: 0, skin: 1, hair: 2, leather: 3, leather2: 3, boot: 3, patent: 3, metal: 4, metal2: 4, brass: 5, brass2: 5, wood: 6, eye: 7 };

// Rostos a mais para as funções numerosas: a tropa não pode ter uma cara só.
const outro = (base, f) => ({ ...ELENCO[base], f: { ...ELENCO[base].f, ...f, hair: { ...ELENCO[base].f.hair, ...f.hair }, face: { ...ELENCO[base].f.face, ...f.face } } });
const FIG = { ...ELENCO,
  "br-fuzileiro-2": outro("br-fuzileiro", { skin: 0xa56f4a, stub: 0, face: { nose: 1, lips: 1, jaw: 1.06, cheek: 0.96, age: 0.4, len: 1.06 }, hair: { c: 0x2a1c12, beard: 1.1, mous: 1.2 } }),
  "br-fuzileiro-3": outro("br-fuzileiro", { skin: 0x7a4a2d, stub: 0, face: { nose: 1.25, lips: 1.15, jaw: 0.94, cheek: 1.07, age: 0, len: 0.95 }, hair: { c: 0x17100b, mous: 0 } }),
  "br-voluntario-2": outro("br-voluntario", { skin: 0x6b412a, face: { nose: 1.4, lips: 1.3, jaw: 1.04, cheek: 1, age: 0.3, len: 1 }, hair: { c: 0x0d0a08, beard: 0.8, mous: 1 } }),
  "py-infante-2": outro("py-infante", { skin: 0x8f5a39, face: { nose: 1.2, lips: 1, jaw: 0.95, cheek: 1.08, age: 0, len: 1.06 }, hair: { mous: 0.6 } }),
  "py-infante-3": outro("py-infante", { skin: 0xa56f4a, face: { nose: 0.98, lips: 1.1, jaw: 1.06, cheek: 1.16, age: 0.6, len: 0.95 }, hair: { mous: 1, goat: 0.8 } }),
};
const ARMAS = { minie: TOOLS.minie, brownbess: TOOLS.brownbess, sabre: TOOLS.sabre, pa: TOOLS.pa, "lanca-br": (b, w) => { TOOLS.lanca(b, w, 0); TOOLS.bandeirola(b, w, 0x93221a, 0xc8c1ae, 0); }, "lanca-py": (b, w) => TOOLS.lanca(b, w, 0) };

function silhueta(b) {
  const Q = new C.Build(), [h, hc] = LONGE, fora = new Set(["brass", "brass2", "cord", "metal", "metal2", "eye", "patent"]);
  for (const [nome, P] of Object.entries(b.parts)) {
    const m = nome.split(":")[0]; if (fora.has(m) || nome.endsWith("solta")) continue;
    // pedaços ligados: cada peça de roupa ou correia se reduz sozinha; os miúdos saem
    const n = P.w.length, pai = Int32Array.from({ length: n }, (_, i) => i), raiz = (i) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }; for (let i = 0; i < P.idx.length; i += 3) { pai[raiz(P.idx[i])] = raiz(P.idx[i + 1]); pai[raiz(P.idx[i + 1])] = raiz(P.idx[i + 2]); }
    const cel = new Map(), A = [], at = new Int32Array(n), R = { pos: [], nor: [], col: [], idx: [], w: [] };
    for (let i = 0; i < n; i++) { const q = P.w[i].reduce((a, c) => c[1] > a[1] ? c : a)[0], g = q === 2 || q === 5 || q === 8 ? hc : h, k = [0, 1, 2].map((r) => Math.floor(P.pos[i * 3 + r] / g + 0.5)).join() + "," + q + "," + raiz(i); let c = cel.get(k); if (c === undefined) { cel.set(k, (c = A.length)); A.push({ n: 0, p: [0, 0, 0], q: [0, 0, 0], c: [0, 0, 0], w: P.w[i] }); } const a = A[c]; at[i] = c; a.n++; for (let r = 0; r < 3; r++) { a.p[r] += P.pos[i * 3 + r]; a.q[r] += P.nor[i * 3 + r]; a.c[r] += P.col[i * 3 + r]; } }
    for (const a of A) { const l = Math.hypot(...a.q) || 1; R.pos.push(...a.p.map((v) => v / a.n)); R.nor.push(...a.q.map((v) => v / l)); R.col.push(...a.c.map((v) => v / a.n)); R.w.push(a.w); }
    const visto = new Set(); for (let i = 0; i < P.idx.length; i += 3) { const [x, y, z] = [0, 1, 2].map((e) => at[P.idx[i + e]]); if (x === y || y === z || x === z) continue; const k = [x, y, z].sort((a, c) => a - c).join(); if (!visto.has(k)) { visto.add(k); R.idx.push(x, y, z); } }
    if (R.idx.length) Q.parts[nome] = R;
  } return Q;
}
/** Junta as peças num bloco só. `:chapeu` vai para o osso 15 e as mãos relaxadas para os ossos 17 e 18, para o jogo poder escondê-los. */
function bloco(b) {
  const V = [], I = []; let n = 0;
  for (const [nome, P] of Object.entries(b.parts)) {
    const [m, lado, jeito] = nome.split(":"), tipo = TIPO[m]; if (tipo === undefined) throw new Error("material sem tipo: " + m); const novo = new Int32Array(P.w.length).fill(-1), usa = []; for (const i of P.idx) if (novo[i] < 0) { novo[i] = usa.length; usa.push(i); } // ponto sem face não vai para o arquivo
    const N = usa.length, B = Buffer.alloc(N * 24);
    for (let j = 0; j < N; j++) {
      const i = usa[j], o = j * 24; for (let r = 0; r < 3; r++) { const p = P.pos[i * 3 + r] / ESC; if (Math.abs(p) > 1) throw new Error(`${nome} passa do limite: ${p * ESC}`); B.writeInt16LE(Math.round(p * 32767), o + r * 2); B.writeInt8(Math.round(Math.max(-1, Math.min(1, P.nor[i * 3 + r] || 0)) * 127), o + 8 + r); B[o + 12 + r] = Math.round(Math.sqrt(Math.max(0, Math.min(1, P.col[i * 3 + r]))) * 255); }
      B[o + 15] = tipo; const q = P.w[i].filter((x) => x[1] > 0.004).sort((a, c) => c[1] - a[1]).slice(0, 4), t = q.reduce((a, c) => a + c[1], 0); let resto = 255;
      for (let k = q.length - 1; k >= 0; k--) { const w = k ? Math.round(q[k][1] / t * 255) : resto; resto -= w; B[o + 16 + k] = lado === "chapeu" ? 15 : jeito === "solta" ? 17 + Number(lado) : q[k][0]; B[o + 20 + k] = w; }
    }
    V.push(B); for (const i of P.idx) I.push(n + novo[i]); n += N;
  }
  if (n > 65535) throw new Error("vértices demais: " + n); return { v: Buffer.concat(V), i: Buffer.from(new Uint16Array(I).buffer), nv: n, ni: I.length };
}
const pacote = (L) => { const cab = L.map((q) => [q.nv, q.ni]), D = []; for (const q of L) { D.push(q.v, q.i); if (q.i.length % 4) D.push(Buffer.alloc(4 - q.i.length % 4)); } return { cab, z: gzipSync(Buffer.concat(D), { level: 9 }) }; };
const lin = (c) => C.col(c).map((v) => +v.toFixed(4));

function figura(nome) {
  const c = FIG[nome], F = c.f.face, b = soldier({ ...c.f, tool: undefined, tool2: undefined, face: { ...F, liso: 1 }, hair: { ...c.f.hair, brow: 0 } }), L = [...NIVEIS.map(([h, hh, r]) => bloco(b.lod(h, hh, r))), bloco(silhueta(b))], a = pacote(L.slice(0, 1)), d = pacote(L.slice(1));
  writeFileSync(new URL(nome + "-perto.bin", OUT), a.z); writeFileSync(new URL(nome + ".bin", OUT), d.z);
  return { perto: a.cab, longe: d.cab, pele: lin(c.f.skin), cabelo: lin(c.f.hair.c), rosto: [F.nose ?? 1, F.len ?? 1, F.lips ?? 1, c.f.hair.brow ?? 1, ((c.f.iris ?? 0x2b1a10) >> 16) / 255].map((v) => +v.toFixed(3)), kb: [a.z.length >> 10, d.z.length >> 10] };
}
function arma(nome) { const b = new C.Build(); ARMAS[nome](b, C.wBone(0)); for (const P of Object.values(b.parts)) for (let i = 0; i < P.pos.length; i++) P.pos[i] /= 2; const p = pacote([bloco(b)]); writeFileSync(new URL("arma-" + nome + ".bin", OUT), p.z); return { cab: p.cab, esc: 2, kb: p.z.length >> 10 }; }

// o chapéu entra com nome próprio, para virar um osso à parte
for (const k of Object.keys(HATS)) { const f = HATS[k]; HATS[k] = (b, o) => { const q = { geo(m, g, c, w) { b.geo(m + ":chapeu", g, c, w); return q; }, add(m, g, c, w) { b.add(m + ":chapeu", g, c, w); return q; } }; f(q, o); }; }

if (!isMainThread) { parentPort.on("message", (n) => { const t = Date.now(); try { parentPort.postMessage({ n, r: figura(n), t: Date.now() - t }); } catch (e) { parentPort.postMessage({ n, erro: String(e?.stack ?? e) }); } }); }
else {
  mkdirSync(OUT, { recursive: true }); const arq = new URL("indice.json", OUT), quer = process.argv.slice(2), fila = Object.keys(FIG).filter((n) => !quer.length || quer.includes(n)), idx = quer.length && existsSync(arq) ? JSON.parse(readFileSync(arq, "utf8")) : { figuras: {} };
  Object.assign(idx, { esc: ESC, ossos: C.restB.map((q) => [q.o, q.X, q.Y, q.Z].map((v) => v.map((x) => +x.toFixed(6)))), armas: Object.fromEntries(Object.keys(ARMAS).map((n) => [n, arma(n)])) });
  let vivos = 0, falhas = 0; const fim = () => { idx.figuras = Object.fromEntries(Object.keys(FIG).filter((n) => idx.figuras[n]).map((n) => [n, idx.figuras[n]])); writeFileSync(arq, JSON.stringify(idx)); const F = Object.values(idx.figuras); console.log(`pronto: ${F.length} figuras, ${falhas} falhas, ${F.reduce((a, f) => a + f.kb[1], 0)} KB e mais ${F.reduce((a, f) => a + f.kb[0], 0)} KB no nível de perto`); process.exitCode = falhas ? 1 : 0; };
  for (let k = 0; k < Math.min(fila.length, Math.max(2, Math.min(6, cpus().length - 2))); k++) {
    const w = new Worker(new URL(import.meta.url), { workerData: k }); vivos++; const passa = () => { const n = fila.shift(); if (n) w.postMessage(n); else { w.terminate(); if (!--vivos) fim(); } };
    w.on("message", ({ n, r, t, erro }) => { if (erro) { falhas++; console.error(n, erro); } else { idx.figuras[n] = r; console.log(n, `${(t / 1000).toFixed(0)} s`, "triângulos", [...r.perto, ...r.longe].map((c) => c[1] / 3).join(" / "), r.kb.join("+") + " KB"); } passa(); }); passa();
  }
}
