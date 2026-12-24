// Teste de repetição: a mesma semente dá sempre a mesma batalha, e o que é só de se ver não muda nada nela.
// Uso: npm run repete -- [segundos de jogo=150] [semente=7]
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { batalha } from "./batalha.mts";
if (process.send) process.on("message", (m: { v: string; s: number; t: number }) => { process.send!(batalha(m.s, m.v, m.t).selo); process.disconnect!(); });
else {
  const t = Number(process.argv[2] ?? 150), s = Number(process.argv[3] ?? 7), roda = (v: string) => new Promise<number>((ok, no) => { const c = fork(fileURLToPath(import.meta.url)); let r: number | undefined; c.on("message", (x: number) => { r = x; }); c.on("exit", (k) => (r === undefined || k ? no(new Error(`${v || "padrao"}: saiu com ${k}`)) : ok(r))); c.send({ v, s, t }); });
  const [a, b, c, d, e] = await Promise.all([roda(""), roda(""), roda("nada"), roda("gente"), roda("amigos+noticia+planos+boato+retirada")]), diz = (ok: boolean, q: string) => { console.log(`${ok ? "ok    " : "FALHOU"} ${q}`); if (!ok) process.exitCode = 1; };
  diz(a === b, `mesma semente, mesma batalha (${a})`); diz(c === d, `diário, conversas e gestos não mudam a batalha (${c})`); diz(a === e, "nem com as outras partes ligadas"); diz(a !== c, "as mentes ligadas mudam a batalha");
}
