// Teste dos ofícios: cada um serve à companhia, e o exército não rende mais do que rendia.
import { DT, Sim } from "../lib/sim/sim.ts";
import { ETAPAS } from "../lib/sim/comodo.ts";
import { antesDe, oficioDe, type Oficio } from "../lib/sim/oficios.ts";
import type { Soldier } from "../lib/sim/types.ts";
let falhas = 0; const diz = (ok: boolean, q: string) => { console.log(`${ok ? "ok    " : "FALHOU"} ${q}`); if (!ok) falhas++; };
const anda = (s: Sim, seg: number, cada?: () => void) => { for (let i = 0; i < seg / DT; i++) { s.step(); s.events.length = 0; cada?.(); } };
/** Uma companhia sozinha numa vala pronta. `nomes`: o ofício dos primeiros da fila; os outros não têm nenhum. */
const nomeDe = (k: Oficio | "", n: number) => { let i = 5000 + n * 1000; while (oficioDe(i) !== k) i++; return i; };
const camp = (seed: number, nomes: (Oficio | "")[], side: 0 | 1 = 0) => {
  const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; for (const g of s.art.guns) s.art.cease(g); const c = s.cos.find((q) => q.side === side && !q.eng && !q.cav && !q.band)!, x = side ? 150 : 200, z = side ? 45 : 285, f = side ? 0 : Math.PI; for (const m of s.men) if (m.side !== side || (m.c !== c && !m.medic)) m.st = "gone";
  c.men.filter((m) => !m.rank).forEach((m, i) => { m.name = nomeDe(nomes[i] ?? "", i); s.mente.gente.confere(m); }); const t = s.ter.addTrench(side, x, z, f, 26, 1); for (const q of t.st) s.ter.digStation(q, 1); s.order(c, "hold", x, z, { face: f }); return { s, c, t, O: s.mente.oficios };
};
{ // quem é o quê
  const N = Array.from({ length: 4000 }, (_, i) => oficioDe(i * 7 + 3)), q = (k: string) => N.filter((o) => o === k).length / N.length; diz(q("") > 0.6 && q("") < 0.72 && ["carpinteiro", "cavador", "cozinheiro", "barbeiro", "tocador"].every((k) => q(k) > 0.03 && q(k) < 0.12), `um terço tem ofício útil: ${["carpinteiro", "cavador", "cozinheiro", "barbeiro", "tocador"].map((k) => `${k} ${(q(k) * 100).toFixed(1)}%`).join(", ")}`); diz(antesDe(0, 3) === antesDe(0, 3) && !!antesDe(1, 9), `"${antesDe(0, 3)}", "${antesDe(1, 9)}"`);
  const s = new Sim(-1, 4), O = s.mente.oficios, L = s.men.filter((m) => m.side === 0 && !m.medic && !m.gunner && m.c.id >= 0 && !m.c.band && m.rank !== 1), M = (f: (m: Soldier) => number) => L.reduce((a, m) => a + f(m), 0) / L.length; diz(Math.abs(M((m) => O.cava(m)) - 1) < 0.03 && Math.abs(M((m) => O.cura(m)) - 1) < 0.03, `média do exército: cavar ${M((m) => O.cava(m)).toFixed(3)}, estancar ${M((m) => O.cura(m)).toFixed(3)}`);
}
{ // obra, com e sem gente do ofício
  const mede = (N: Oficio[]) => { const { s, c } = camp(3, N); let seu = 0, tudo = 0, t0 = 0; while (s.t < 500 && !s.homes.comodos().some((q) => q.com.tipo === "dormitorio" && q.etapa === ETAPAS.length)) anda(s, 1, () => { if (!t0 && s.homes.comodos().length) t0 = s.t; for (const m of c.men) if (m.off?.k === "obra" && m.off.st === "on") { const v = s.mente.oficios.obra(m, m.off.item!); tudo += v; if (v > 1) seu += v; } }); return [s.t - t0, seu / Math.max(1, tudo)]; };
  const a = mede([]), b = mede(["carpinteiro", "cavador", "carpinteiro", "cavador", "carpinteiro", "cavador"]); diz(b[0] < a[0] * 0.95 && b[1] > 0.33, `dormitório pronto em ${a[0].toFixed(0)} s sem ofício e em ${b[0].toFixed(0)} s com seis homens do ofício, que fazem ${(b[1] * 100).toFixed(0)}% do trabalho`);
}
for (const side of [0, 1] as const) { // rancho e música
  const { s, c, O } = camp(side ? 4 : 3, ["cozinheiro", "tocador", "tocador"], side); let coz = 0, preso = 0, junto = 0, comeu = 0, meio = 0; const pronto = () => s.homes.comodos().some((q) => q.com.tipo === "descanso" && q.etapa === ETAPAS.length); while (s.t < 700 && !pronto()) anda(s, 5); for (const m of c.men) { m.food = 0.45; m.sleep = 1; } const p0 = s.mente.conta.porcoes, m0 = s.mente.conta.musicas; let two = 0;
  anda(s, 260, () => { for (const m of c.men) { if (m.off?.k === "rancho") { if (m.off.st === "on") { coz++; meio = Math.max(meio, Math.abs(Math.hypot(m.x - m.off.item!.x, m.z - m.off.item!.z) - 0.8)); s.near(m.x, m.z, 0.3, (o) => { if (o !== m && o.st === "ok") junto++; }); } if (m.off.t > 60) preso++; } } const T = [...O.tocam.keys()]; if (T.length > 1 && Math.hypot(T[0].x - T[1].x, T[0].z - T[1].z) < 16) two++; });
  comeu = s.mente.conta.porcoes - p0; diz(coz * DT > 30 && comeu >= 5 && !preso, `lado ${side}: ${(coz * DT).toFixed(0)} s de panela, ${comeu} porções`); diz(meio < 0.35 && junto / Math.max(1, coz) < 0.08, `lado ${side}: o cozinheiro fica ao lado do fogo, sem ninguém em cima dele (${((100 * junto) / Math.max(1, coz)).toFixed(0)}%)`); diz(s.mente.conta.musicas > m0 && !two, `lado ${side}: ${s.mente.conta.musicas - m0} música(s), uma de cada vez`);
  let toca = [...O.tocam.keys()][0]; for (let i = 0; i < 400 && !toca; i++) { anda(s, 1); toca = [...O.tocam.keys()][0]; } if (toca) { diz(O.tocando(toca) && c.men.some((m) => m !== toca && O.ouve(m) > 1), "quem está perto ouve"); s.order(c, "move", c.cx + 40, c.cz); anda(s, 1.2); diz(!O.tocam.size && !O.tocando(toca), "a ordem de marcha acaba com a música"); } else diz(false, "não voltou a haver música");
}
{ // ferido e chave
  const { s, c, O } = camp(5, ["barbeiro", "tocador"]), L = c.men.filter((m) => !m.rank); diz(O.cura(L[0]) > 1.4 && O.cura(L[2]) < 1, `barbeiro estanca ${(O.cura(L[0]) / O.cura(L[2])).toFixed(2)} vezes mais depressa`); s.mente.on.oficios = false; diz(O.cura(L[0]) === 1 && O.cava(L[0]) === 1 && !O.de(L[0]), "desligado, ninguém tem ofício");
}
{ // o canhão chama o cozinheiro
  const { s, c } = camp(3, ["cozinheiro", "", "", "", "", "cozinheiro"]), fome = () => { for (const m of c.men) { m.food = Math.min(m.food, 0.6); m.sleep = 1; } }, acha = () => c.men.find((m) => m.off?.k === "rancho" && m.off.st === "on"); for (let i = 0; i < 180 && !acha(); i++) { fome(); anda(s, 5); } const k = acha();
  if (k) { const g = s.art.guns.find((q) => q.side === 0)!; for (const q of g.crew) { if (q.gun === g) q.gun = null; q.st = "gone"; } g.x = k.x; g.z = k.z + 1.2; c.gunT = g; const p0 = s.mente.conta.porcoes; for (let i = 0; i < 60; i++) { fome(); anda(s, 5); } diz(!!k.gun && k.off?.k !== "rancho" && s.mente.conta.porcoes > p0 + 3, `cozinheiro chamado ao canhão: outro assume a panela (${s.mente.conta.porcoes - p0} porções)`); } else diz(false, "canhão: não houve rancho");
}
console.log(falhas ? `${falhas} falha(s)` : "tudo certo"); process.exit(falhas ? 1 : 0);
