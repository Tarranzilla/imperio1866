// Prepara o cavalo novo para o jogo: monta o corpo e o arreio do protótipo em malha fina, reduz a cinco níveis e grava em public/cavalo.
// Uso: node scripts/assar-cavalo.mjs   (cerca de um minuto; o jogo só lê o resultado, que sai sempre igual)
// Vértice de 24 bytes: posição (3 int16 normalizados × ESC, 1 vago), normal (3 int8) e solto (1 int8: 0 preso, 127 ponta que o vento leva), cor em raiz quadrada (3 uint8) e tipo (1), ossos (4 uint8) e pesos (4 uint8, soma 255).
// Tipos: 0 pelo, 1 crina e cauda, 2 couro, 3 ferro, 4 latão, 5 pano, 6 pelego, 7 casco, 8 olho, 9 pele nua. De 2 a 9 a cor é a cor mesma.
// Tipo 0: a cor é máscara. R: tom, 0,5 neutro. G: ponta, 1 onde zaino e baio são pretos. B: marca branca graduada, vale onde B > limiar: nas patas a altura do calçado é 0,36 × (1 − limiar) m; na cara 0,5 dá só a estrela, 0,3 a estrela com lista e 0,1 a frente aberta.
// Tipo 1: R = G = B = tom, 0,5 neutro. A mesma raiz quadrada vale para as máscaras: o desenho lê c × c. O machinho é tipo 0 e segue a cor da pata.
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { MeshoptSimplifier as S } from "three/addons/libs/meshopt_simplifier.module.js";
import * as C from "../lib/prototipo/cavalo.js";
import { NO, O, REST } from "../lib/render/cavalo.ts";

const OUT = new URL("../public/cavalo/", import.meta.url), ESC = 2, T0 = Date.now(), { max, min, hypot, floor, round } = Math;
/** Triângulos pedidos em cada nível. Correias e ferros já nascem com menos gomos. */
const ALVO = { corpo: [15500, 5400, 1950, 760, 320], crina: [4300, 1350, 400, 110, 44], cauda: [2700, 850, 250, 70, 22], machinho: [100, 36, 0, 0, 0], xairel: [1500, 460, 0, 0, 0], carona: [340, 110, 44, 0, 0], lombilho: [1000, 320, 120, 0, 0], pelego: [2700, 640, 260, 0, 0], capote: [800, 270, 170, 46, 20], sela: [0, 0, 0, 130, 44] };
/** Folga a mais do arreio sobre o pelo, porque a malha rala corta as curvas. */
const FOLGA = [0, 0.0015, 0.004, 0.008, 0.012], ESCONDE = [0.045, 0.055, 0.075, 0.1, 0.14];

await S.ready;
/** Superfície com pesos onde o resto se prende: acha o ponto mais perto e devolve pesos e altura. */
class Alvo {
  constructor(m) { this.m = m; this.h = 0.05; this.g = new Map(); this.visto = new Int32Array(m.idx.length / 3).fill(-1); this.vez = 0; for (let t = 0; t < m.idx.length; t += 3) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) { const v = m.pos[m.idx[t + k] * 3 + e]; lo[e] = min(lo[e], v); hi[e] = max(hi[e], v); } for (let x = floor(lo[0] / this.h); x <= floor(hi[0] / this.h); x++) for (let y = floor(lo[1] / this.h); y <= floor(hi[1] / this.h); y++) for (let z = floor(lo[2] / this.h); z <= floor(hi[2] / this.h); z++) { const k = this.k(x, y, z); let L = this.g.get(k); if (!L) this.g.set(k, (L = [])); L.push(t); } } }
  k(x, y, z) { return (x + 100) * 1048576 + (y + 100) * 1024 + z + 100; }
  perto(p) {
    const { m, h } = this, c = p.map((v) => floor(v / h)); let D = 1e9, R = null; this.vez++;
    for (let r = 0; r < 9; r++) { if (D < (r - 1) * h && r) break; for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) { if (max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue; const L = this.g.get(this.k(c[0] + x, c[1] + y, c[2] + z)); if (L) for (const t of L) { if (this.visto[t / 3] === this.vez) continue; this.visto[t / 3] = this.vez; const q = this.tri(p, t); if (q.d < D) { D = q.d; R = q; } } } }
    if (!R) return null; const [a, b, d] = [0, 1, 2].map((k) => m.idx[R.t + k]), n = [0, 1, 2].map((e) => m.nor[a * 3 + e] * R.u + m.nor[b * 3 + e] * R.v + m.nor[d * 3 + e] * R.w), l = hypot(...n) || 1; for (let e = 0; e < 3; e++) n[e] /= l; const s = [0, 1, 2].reduce((q, e) => q + (p[e] - R.p[e]) * n[e], 0), W = new Float32Array(NO); for (let q = 0; q < NO; q++) W[q] = m.W[a * NO + q] * R.u + m.W[b * NO + q] * R.v + m.W[d * NO + q] * R.w; return { W, n, d: s < 0 ? -D : D };
  }
  tri(p, t) { // ponto do triângulo mais perto (Ericson)
    const { pos, idx } = this.m, A = idx[t] * 3, B = idx[t + 1] * 3, Cc = idx[t + 2] * 3, ax = pos[A], ay = pos[A + 1], az = pos[A + 2], bx = pos[B] - ax, by = pos[B + 1] - ay, bz = pos[B + 2] - az, cx = pos[Cc] - ax, cy = pos[Cc + 1] - ay, cz = pos[Cc + 2] - az, px = p[0] - ax, py = p[1] - ay, pz = p[2] - az;
    const d1 = bx * px + by * py + bz * pz, d2 = cx * px + cy * py + cz * pz, bb = bx * bx + by * by + bz * bz, cc = cx * cx + cy * cy + cz * cz, bc = bx * cx + by * cy + bz * cz, d3 = d1 - bb, d4 = d2 - bc, d5 = d1 - bc, d6 = d2 - cc; let v = 0, w = 0; const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d1 <= 0 && d2 <= 0) { /* canto a */ } else if (d3 >= 0 && d4 <= d3) v = 1; else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3); else if (d6 >= 0 && d5 <= d6) w = 1; else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6); else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; } else { const s = 1 / (va + vb + vc); v = vb * s; w = vc * s; }
    const q = [ax + bx * v + cx * w, ay + by * v + cy * w, az + bz * v + cz * w]; return { t, u: 1 - v - w, v, w, p: q, d: hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) };
  }
}
/** Reduz guardando silhueta, normais, cor e, no corpo, onde os pesos mudam. */
function reduz(m, alvo, pn, pc, W) {
  if (alvo * 3 >= m.idx.length) return m; const n = m.pos.length / 3, F = W ? 8 : 0, st = 6 + F, A = new Float32Array(n * st);
  for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) { A[i * st + e] = m.nor[i * 3 + e]; A[i * st + 3 + e] = m.col[i * 3 + e]; } if (W) { const w = (b) => W[i * NO + b], s = (l) => l.reduce((a, b) => a + w(b), 0); [s([O.PEITO]), s([O.BACIA]), s([O.PESC1]), s([O.PESC2]), s([12, 17]), s([13, 18]), s([14, 19]) + 2 * s([15, 20]) + 3 * s([16, 21]), s([22, 26]) + 2 * s([23, 27]) + 3 * s([24, 28]) + 4 * s([25, 29])].forEach((v, k) => (A[i * st + 6 + k] = v)); } }
  const [idx] = S.simplifyWithAttributes(new Uint32Array(m.idx), new Float32Array(m.pos), 3, A, st, [pn, pn, pn, pc, pc, pc, ...Array(F).fill(0.05)], null, alvo * 3, 1, alvo > 200 ? ["Prune"] : []); return { ...m, idx: Array.from(idx) };
}
/** Só os pontos usados, com tudo o que os acompanha. */
function enxuga(m) { const novo = new Map(), Q = { ...m, pos: [], nor: [], col: [], idx: [], solto: m.solto && [], tipos: m.tipos && [], fios: m.fios && [] }; for (const i of m.idx) { let j = novo.get(i); if (j === undefined) { novo.set(i, (j = Q.pos.length / 3)); for (const k of ["pos", "nor", "col"]) Q[k].push(m[k][i * 3], m[k][i * 3 + 1], m[k][i * 3 + 2]); if (m.solto) Q.solto.push(m.solto[i]); if (m.tipos) Q.tipos.push(m.tipos[i]); } Q.idx.push(j); } if (m.W) { Q.W = new Float32Array(novo.size * NO); for (const [i, j] of novo) Q.W.set(m.W.subarray(i * NO, i * NO + NO), j * NO); } return Q; }

/** Quanto cada peça acompanha as patas; as que faltam acompanham a pele inteira. */
const SEGUE = { xairel: 0.92, sela: 0.3, sobrecincha: 0.35, carona: 0.4, capote: 0.3, "correia do capote": 0.3, lombilho: 0.3, pelego: 0.3 };
/** Peças que se apoiam em outra: nenhum ponto fica abaixo dela no mesmo nível. */
const SOBRE = { sobrecincha: ["pelego", "xairel"], loro: ["pelego", "sela"], cincha: ["xairel"], peitoral: ["xairel"], latego: ["xairel"], "correia do capote": ["capote"], rabicho: ["xairel"] }, ALTO = [0.0008, 0.0015, 0.005, 0.011, 0];
const corpo = C.corpoPronto(0.0075); corpo.tipos = corpo.tipo; for (const q of corpo.longe) q.tipos = q.tipo; console.log("corpo", corpo.idx.length / 3, "triângulos", Date.now() - T0, "ms");
const pelos = C.pelos(), junta = (q, P) => { const Q = C.costura(q, P.map((p) => ({ idx: p.idx, tipo: p.tipo ?? q.tipo, cor: (x, y, z, a, b, c, i) => { const v = q.col.slice(i * 3, i * 3 + 3); return !p.cor ? v : p.tipo ? p.cor : p.cor.map((e) => e * (v[2] / 0.1)); } }))); return { nome: q.nome, tipo: q.tipo, tipos: Q.tipo, pos: Q.pos, nor: Q.nor, col: Q.col, idx: Q.idx }; }, cheio = C.arreioCheio().map((q) => { const Q = q.partes ? junta(q, q.partes) : q; if (q.longe) Q.longe = junta(q, q.longe); return Q; }); console.log("peças", Date.now() - T0, "ms");

/** Pesos e assento de uma peça sobre o corpo daquele nível. */
function prende(q, A, N, feitas = {}) {
  const n = q.pos.length / 3, W = new Float32Array(n * NO), pos = q.pos.slice(), w = new Float32Array(NO), cabelo = q.tipo === C.TIPO.crina;
  for (let i = 0; i < n; i++) {
    const p = pos.slice(i * 3, i * 3 + 3); w.fill(0); if (q.osso !== undefined && !q.mistura) { w[q.osso] = 1; } else if (q.nome === "cauda") C.pesoCauda(w, A.perto(p).W, p[1], p[2]);
    else { const a = A.perto(p); if (q.redea) C.pesoRedea(w, a.W, q.redea[i], a.d); else if (q.mistura) { const k = q.mistura[i]; for (let b = 0; b < NO; b++) w[b] = a.W[b] * (1 - k); w[q.osso] += k; } else { w.set(a.W); const k = SEGUE[q.nome]; if (k !== undefined) C.escorrega(w, k, p[2]); }
      if (N && !q.redea && !(q.mistura?.[i] > 0.5) && a.d < 0.2) { const h = C.corpo(...p), k = max(0, h + FOLGA[N] * (cabelo ? 0.6 : 1) + (N > 1 && q.nome === "pelego" ? 0.007 : 0) - a.d) * (h > 0.09 ? 0.6 : 1); if (h > -0.004) for (let e = 0; e < 3; e++) pos[i * 3 + e] += a.n[e] * min(k, 0.05); } }
    W.set(w, i * NO); if (!(q.mistura?.[i] > 0)) for (const s of SOBRE[q.nome] ?? []) if (feitas[s]) { const p = pos.slice(i * 3, i * 3 + 3), a = feitas[s].perto(p); if (a && a.d < ALTO[N] && a.d > -0.05) for (let e = 0; e < 3; e++) pos[i * 3 + e] += a.n[e] * (ALTO[N] - a.d); }
  } return { ...q, pos, W };
}
/** Junta as peças num bloco no formato do jogo. A redução vira uma ou outra face: aqui a frente volta para o lado da normal. */
function bloco(L) {
  const Vs = [], I = []; let n = 0; for (const m of L) { const N = m.pos.length / 3, B = Buffer.alloc(N * 24); for (let i = 0; i < N; i++) { const o = i * 24, l = hypot(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]) || 1; for (let r = 0; r < 3; r++) { const p = m.pos[i * 3 + r] / ESC; if (!(Math.abs(p) <= 1)) throw new Error(`${m.nome ?? "corpo"} passa do limite`); B.writeInt16LE(round(p * 32767), o + r * 2); B.writeInt8(round(m.nor[i * 3 + r] / l * 127), o + 8 + r); B[o + 12 + r] = round(Math.sqrt(max(0, min(1, m.col[i * 3 + r]))) * 255); }
      B.writeInt8(round(max(0, min(1, m.solto?.[i] ?? 0)) * 127), o + 11); B[o + 15] = m.tipos ? m.tipos[i] : m.tipo; const q = []; for (let b = 0; b < NO; b++) if (m.W[i * NO + b] > 0.004) q.push([m.W[i * NO + b], b]); q.sort((a, b) => b[0] - a[0] || a[1] - b[1]); q.length = min(4, q.length); const t = q.reduce((a, c) => a + c[0], 0); let resto = 255; for (let k = q.length - 1; k >= 0; k--) { const w = k ? round(q[k][0] / t * 255) : resto; resto -= w; B[o + 16 + k] = q[k][1]; B[o + 20 + k] = w; } }
    Vs.push(B); for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]], [A, D, E] = [a, b, c].map((v) => [0, 1, 2].map((e) => m.pos[v * 3 + e])), s = [0, 1, 2].reduce((q, e) => { const f = (e + 1) % 3, g = (e + 2) % 3; return q + ((D[f] - A[f]) * (E[g] - A[g]) - (D[g] - A[g]) * (E[f] - A[f])) * (m.nor[a * 3 + e] + m.nor[b * 3 + e] + m.nor[c * 3 + e]); }, 0); s < 0 ? I.push(n + b, n + a, n + c) : I.push(n + a, n + b, n + c); } n += N; } if (n > 65535) throw new Error("vértices demais: " + n); return { v: Buffer.concat(Vs), i: Buffer.from(new Uint16Array(I).buffer), nv: n, ni: I.length };
}
const pacote = (L) => { const D = []; for (const q of L) { D.push(q.v, q.i); if (q.i.length % 4) D.push(Buffer.alloc(4 - q.i.length % 4)); } return gzipSync(Buffer.concat(D), { level: 9 }); };

const niveis = [], conta = []; for (let N = 0; N < 5; N++) {
  const feitas = {}, c = enxuga(reduz(N < 3 ? corpo : corpo.longe[N - 3], ALVO.corpo[N], [0.06, 0.05, 0.035, 0.02, 0.012][N], [0.03, 0.02, 0.012, 0.006, 0.003][N], (N < 3 ? corpo : corpo.longe[N - 3]).W)), A = new Alvo(c), L = [];
  for (const p of [...pelos, ...cheio]) { const k = ALVO[p.nome][N], q = N > 1 && p.longe && (N === 2 || p.nome !== "capote") ? p.longe : p; if (k) L.push(prende(enxuga(reduz(q, k, [0.05, 0.04, 0.02, 0.01, 0.005][N], [0.04, 0.03, 0.02, 0.01, 0.005][N])), A, N)); if (k && !feitas[p.nome]) feitas[p.nome] = new Alvo(L[L.length - 1]); }
  if (N === 2) { L.push(prende(C.xairelRalo(), A, N)); feitas.xairel = new Alvo(L[L.length - 1]); }
  for (const q of [...C.correias(N), ...(N < 2 ? [-1, 1].map((l) => C.olho(l, N ? 9 : 16, N ? 3 : 6)) : [])]) L.push(prende(q, A, N, feitas));
  const F = []; for (let i = 0; i < c.idx.length; i += 3) { let t = 0; for (let k = 0; k < 3; k++) { const v = c.idx[i + k] * 3; if (C.coberto(c.pos[v + 1], c.pos[v + 2], ESCONDE[N])) t++; } if (t < 3 || N > 2) F.push(c.idx[i], c.idx[i + 1], c.idx[i + 2]); }
  const por = {}; for (const q of [{ nome: "corpo", idx: F }, ...L]) por[q.nome] = (por[q.nome] ?? 0) + q.idx.length / 3; conta.push(por); niveis.push(bloco([enxuga({ ...c, idx: F, tipos: c.tipos }), ...L])); console.log("nível", N, niveis[N].ni / 3, "triângulos", niveis[N].nv, "pontos", JSON.stringify(por), Date.now() - T0, "ms");
}
mkdirSync(OUT, { recursive: true }); const perto = pacote(niveis.slice(0, 1)), resto = pacote(niveis.slice(1)); writeFileSync(new URL("cavalo-perto.bin", OUT), perto); writeFileSync(new URL("cavalo.bin", OUT), resto);
writeFileSync(new URL("indice.json", OUT), JSON.stringify({ esc: ESC, passo: 24, arquivos: { perto: "cavalo-perto.bin", longe: "cavalo.bin" }, perto: niveis.slice(0, 1).map((q) => [q.nv, q.ni]), longe: niveis.slice(1).map((q) => [q.nv, q.ni]), tipos: Object.keys(C.TIPO), sela: C.SELA, selaLargura: C.SELA_LARGURA, argolas: [C.ARGOLA(-1), C.ARGOLA(1)].map((v) => v.map((x) => +x.toFixed(4))), mascara: { r: "tom, 0,5 neutro", g: "ponta", b: "marca: vale onde b > limiar; patas até 0,36 × (1 − limiar) m; cara 0,5 estrela, 0,3 com lista, 0,1 frente aberta" }, ossos: Array.from({ length: NO }, (_, b) => Array.from(REST.subarray(b * 12, b * 12 + 12), (v) => +v.toFixed(6))) }));
{ const q = niveis[4], b = Buffer.concat([q.v, q.i]); writeFileSync(new URL("../lib/render/cavalo-reserva.ts", import.meta.url), `// Escrito por scripts/assar-cavalo.mjs: o cavalo de longe, em base64. É o que aparece enquanto os arquivos de public/cavalo não chegam.\nexport const RESERVA = { esc: ${ESC}, nv: ${q.nv}, ni: ${q.ni}, dados: "${b.toString("base64")}" };\n`); }
console.log(`pronto em ${((Date.now() - T0) / 1000).toFixed(0)} s: ${perto.length >> 10} + ${resto.length >> 10} KB`);
