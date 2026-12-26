// Como o incêndio aparece: começo, auge e fim de cada foco, colunas de fumaça pelo tamanho do fogo, e nada disso mexe na batalha.
import * as THREE from "three";
import { COLUNAS, Fumaca, agrupa, altura, type Foco } from "../lib/render/fumaca.ts";
import { Incendio, forca, forcaArvore, frente } from "../lib/render/incendio.ts";
import { Sim } from "../lib/sim/sim.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
const foco = (x: number, z: number, q = 1, tom = 0.4): Foco => ({ x, y: 0, z, q, tom }), auge = (f: (k: number) => number) => { let m = 0, w = 0; for (let k = 0; k <= 1; k += 0.01) if (f(k) > w) { w = f(k); m = k; } return m; };
{ // a chama ao longo da queima
  ok("capim nasce fraco, cresce e acaba em brasa", forca(0) < 0.05 && forca(0.3) > 0.95 && forca(1) < 0.2 && forca(1) > 0, [0, 0.3, 1].map((k) => forca(k).toFixed(2)).join(" "));
  ok("a árvore demora mais no auge", forcaArvore(0.6) > 0.95 && forca(0.6) < forcaArvore(0.6) && auge(forcaArvore) > 0.2, auge(forcaArvore).toFixed(2)); ok("a chama sobe do pé à copa", frente(0) === 0 && frente(0.15) > 0.3 && frente(0.15) < 0.7 && frente(0.4) === 1);
}
{ // colunas
  const linha = Array.from({ length: 60 }, (_, i) => foco(100 + (i % 10) * 2, 100 + ((i / 10) | 0) * 2)), S = agrupa(linha, 12); ok("focos vizinhos viram poucas colunas", S.length >= 1 && S.length <= 6, S.length); ok("nenhum calor se perde", Math.abs(S.reduce((a, g) => a + g.q, 0) - 60) < 1e-6);
  const muitos = Array.from({ length: 900 }, (_, i) => foco((i % 30) * 13, ((i / 30) | 0) * 13)), M = agrupa(muitos, COLUNAS.alto.n); ok("nunca passa do limite", M.length === COLUNAS.alto.n, M.length); ok("quem sobra vai para um vizinho", M.reduce((a, g) => a + g.L.length, 0) > M.length); const grande = Array.from({ length: 300 }, (_, i) => foco(100 + (i % 50) * 2, 100 + ((i / 50) | 0) * 2)); for (const n of [6, 12]) { const G = agrupa([...grande, foco(260, 110, 1.6, 0.8), foco(40, 200, 0.8, 0.8)], n); ok("fogo isolado tem a sua coluna mesmo com um incêndio grande", G.length <= n && G.some((g) => g.x === 260) && G.some((g) => g.x === 40) && G.some((g) => g.x < 215 && g.x > 90), G.map((g) => g.x.toFixed(0)).join(" ")); }
  ok("sem fogo, sem coluna", agrupa([], 12).length === 0);
  ok("fogo maior sobe mais", altura(1, 6) < altura(8, 6) && altura(8, 6) < altura(60, 6) && altura(5000, 60) <= 60, [1, 8, 60].map((q) => altura(q, 6).toFixed(0) + " m").join(" ")); const h = altura(8, 6); ok("e nunca desce", altura(8, 9) > h && altura(8, 0) === 0);
  const a = agrupa([foco(7, 7, 1, 0.1), foco(9, 9, 3, 0.9)], 12)[0]; ok("a cor pesa pelo calor", Math.abs(a.tom - 0.7) < 1e-6, a.tom.toFixed(2)); const dois = [foco(6, 6, 1), foco(200, 6, 1.2)]; ok("coluna acesa não perde a vez por pouco", agrupa(dois, 1, (k) => k === 0)[0].x === 6 && agrupa(dois, 1)[0].x === 200);
}
{ // o lote de fumaça
  const F = new Fumaca(new THREE.Texture()); F.nivel("alto"); const g = F.mesh.geometry as THREE.InstancedBufferGeometry, B = g.getAttribute("fB"), A = g.getAttribute("fA"), n0 = g.instanceCount; let q = 0; const L = Array.from({ length: 40 }, (_, i) => foco(100 + (i % 8) * 2, 100 + ((i / 8) | 0) * 2)), nevoa = new THREE.FogExp2(0xffffff, 0.002); for (let t = 0; t < 40; t += 1 / 30) { F.update(1 / 30, t, () => (q++, L)); F.fio(t, 1, 0, 1, 0.5, 4); F.flush(t, nevoa); }
  let vivas = 0, ruins = 0; for (let i = 0; i < B.count; i++) { if (B.getX(i) + B.getY(i) > 40) vivas++; for (const v of [A.getX(i), A.getY(i), A.getZ(i), B.getX(i), B.getY(i), B.getZ(i), B.getW(i)]) if (!Number.isFinite(v)) ruins++; }
  ok("a fumaça tem lotação fixa", g.instanceCount === n0 && vivas > 40 && vivas <= n0, `${vivas} de ${n0}`); ok("nenhum número estragado", ruins === 0, ruins); ok("junta os focos duas vezes por segundo", q >= 70 && q <= 82, q); F.update(0.6, 41, () => []); ok("apagou, a coluna para", F.colunas.length === 0);
}
{ // o fogo de verdade, com e sem desenho: a batalha tem de ser a mesma
  const roda = (desenha: boolean) => { const s = new Sim(0, 21); s.wild.fuel.fill(0.7); for (let z = 150; z < 170; z += 2) s.wild.ignite(300, z, true); const arv = s.wild.trees.find((t) => t.t === "tree" && !t.st)!; s.wild.torch(arv); const I = new Incendio(s.wild, s.ter), F = new Fumaca(new THREE.Texture()); let nasce = 0, ruim = 0, casas = 0, pico = 0; const P = { add: (...a: number[]) => { nasce++; if (a.some((v) => !Number.isFinite(v))) ruim++; } }, W = { spot: () => {} }; const partes = new Map<number, number>(); let volta = 0;
    for (let i = 0; i < 20 * 45; i++) { s.step(); s.events.length = 0; if (!desenha) { s.wild.fresh.length = 0; continue; } I.sync(0.05); for (const c of s.wild.burning) { const k = I.parte(c), a = partes.get(c) ?? 0; if (k < a - 0.02 && a < 0.98) volta++; partes.set(c, k); } I.solta(0.05, s.t, 300, 160, 40, P as never, F, W as never); F.update(0.05, s.t, () => { const L: Foco[] = []; I.focos(L); for (const f of L) if (!(f.q > 0) || !Number.isFinite(f.y)) ruim++; casas = Math.max(casas, L.length); return L; }); pico = Math.max(pico, F.colunas.length); }
    let h = 0; for (const m of s.men) h = (h * 31 + Math.round(m.x * 1000) + Math.round(m.z * 1000) * 7 + m.st.length) | 0; return { h, nasce, ruim, casas, pico, volta, arde: s.wild.burning.length }; };
  const a = roda(true), b = roda(false); ok("desenhar o fogo não muda a batalha", a.h === b.h && a.arde === b.arde, `${a.h} ${b.h}`); ok("as chamas nascem, todas com números bons", a.nasce > 500 && a.ruim === 0, `${a.nasce} partículas, ${a.casas} focos, ${a.pico} colunas`); ok("a queima só anda para a frente", a.volta === 0, a.volta); ok("a fumaça acompanha", a.pico >= 1 && a.pico <= COLUNAS.baixo.n, a.pico);
}
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
