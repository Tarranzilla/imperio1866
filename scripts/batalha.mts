// Uma batalha computador contra computador, do começo ao fim, resumida num objeto. Usada por `painel.mts` e `repete.mts`.
import { Sim } from "../lib/sim/sim.ts";
/** Resumo de tudo o que importa na partida: duas iguais dão o mesmo número. */
export const selo = (s: Sim) => { let v = 0; for (const m of s.men) v = (Math.imul(v, 31) + ((m.x * 1e4) | 0) + ((m.z * 1e4) | 0) * 7 + ((m.mor * 1e3) | 0) + m.ammo) | 0; return v ^ (s.rng.s | 0); };
/** `liga`: partes da mente dos soldados, separadas por `+`. Vazio: como o jogo sai de fábrica. `nada`: tudo desligado. `padrao-retirada`: de fábrica, menos o que vem depois do `-`. */
export function batalha(semente: number, liga = "", fim = 1500) {
  const s = new Sim(-1, semente), M = (s as unknown as { mente?: { on: Record<string, boolean> } }).mente; if (M && liga) { const [mais, ...menos] = liga.split("-"); for (const k of Object.keys(M.on)) M.on[k] = (mais === "padrao" ? M.on[k] : mais.split("+").includes(k)) && !menos.includes(k); }
  let meio: number[] | null = null, passos = 0, pior = 0; const fuga = new Set<number>(), C = (l: number) => s.men.filter((m) => m.side === l && !m.medic && (m.st === "dead" || m.st === "down" || m.st === "evac")).length + s.fallen[l as 0 | 1], t0 = performance.now();
  while (s.winner < 0 && s.t < fim) {
    const a = performance.now(); s.step(); pior = Math.max(pior, performance.now() - a); s.events.length = 0; if (++passos % 40 === 0) for (const m of s.men) { if (m.st === "rout" && !m.medic) fuga.add(m.id); if (!Number.isFinite(m.x + m.z + m.mor + m.sup + m.ammo)) throw new Error(`número inválido no soldado ${m.id}, ${s.t} s`); }
    if (!meio && s.t >= 220) meio = [C(0), C(1)];
  }
  const dados = (s as unknown as { mente?: { conta?: Record<string, number> } }).mente?.conta;
  return { semente, liga, t: Math.round(s.t), venceu: s.winner, pontos: s.score.map(Math.round), baixas: [C(0), C(1)], aos220: meio ?? [C(0), C(1)], fuga: [0, 1].map((l) => [...fuga].filter((i) => s.men[i].side === l).length), ms: +((performance.now() - t0) / passos).toFixed(2), pior: Math.round(pior), selo: selo(s), ...(dados && { conta: { ...dados } }) };
}
