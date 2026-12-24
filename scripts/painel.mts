// Painel de equilíbrio: dezenas de batalhas do computador contra ele mesmo, várias ao mesmo tempo, e um resumo por variante.
// Uso: npm run painel -- <variante,variante…> [batalhas=40] [primeira semente=100] [ao mesmo tempo=5]
// Variante: `padrao` (como o jogo sai), `nada` (mentes desligadas) partes ligadas com `+`, como `amigos+noticia`, ou de fábrica menos uma parte: `padrao,padrao-retirada` compara com e sem a retirada.
import { fork } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { batalha } from "./batalha.mts";
type R = ReturnType<typeof batalha>;
if (process.send) process.on("message", (m: { s: number; v: string }) => process.send!(batalha(m.s, m.v === "padrao" ? "" : m.v)));
else {
  const V = (process.argv[2] ?? "padrao").split(","), n = Number(process.argv[3] ?? 40), de = Number(process.argv[4] ?? 100), P = Number(process.argv[5] ?? 5), fila = V.flatMap((v) => Array.from({ length: n }, (_, i) => ({ v, s: de + i }))), R = new Map<string, R[]>(V.map((v) => [v, []])), saida = process.env.SAIDA;
  let vivos = 0; const um = () => { const c = fork(fileURLToPath(import.meta.url)); vivos++; let j: (typeof fila)[0] | undefined; const vai = () => { j = fila.shift(); if (j) c.send(j); else c.disconnect(); };
    c.on("message", (r: R) => { R.get(j!.v)!.push(r); if (saida) appendFileSync(saida, JSON.stringify({ variante: j!.v, ...r }) + "\n"); vai(); }); c.on("exit", (k) => { if (k) console.error("falhou:", j); if (!--vivos) fim(); }); vai(); };
  const med = (L: number[]) => { const q = [...L].sort((a, b) => a - b); return q.length ? q[(q.length - 1) >> 1] : NaN; }, media = (L: number[]) => L.reduce((a, v) => a + v, 0) / L.length, erro = (L: number[]) => Math.sqrt(L.reduce((a, v) => a + (v - media(L)) ** 2, 0) / Math.max(1, L.length - 1) / L.length);
  const fim = () => { for (const [v, L] of R) { if (!L.length) continue; const w = (k: number) => L.filter((r) => r.venceu === k).length, par = (f: (r: R) => number) => `${media(L.map(f)).toFixed(0)}±${erro(L.map(f)).toFixed(0)}`; console.log(`${v}: ${L.length} batalhas | vitórias BR ${w(0)} PY ${w(1)}${w(-1) ? ` sem fim ${w(-1)}` : ""} | duração típica ${med(L.map((r) => r.t))} s | baixas BR ${par((r) => r.baixas[0])} PY ${par((r) => r.baixas[1])} | aos 220 s ${par((r) => r.aos220[0])} / ${par((r) => r.aos220[1])} | fugas ${par((r) => r.fuga[0])} / ${par((r) => r.fuga[1])} | ${media(L.map((r) => r.ms)).toFixed(2)} ms/passo, pior ${Math.max(...L.map((r) => r.pior))}`);
      const c = L[0].conta; if (c) console.log("   por batalha:", Object.keys(c).map((k) => `${k} ${media(L.map((r) => r.conta?.[k] ?? 0)).toFixed(1)}`).join(", ")); } };
  for (let i = 0; i < Math.min(P, fila.length); i++) um();
}
