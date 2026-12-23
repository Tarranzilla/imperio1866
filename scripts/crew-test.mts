// Guarnição em apuros: baixas em qualquer função, caixa largada no caminho, ordens impossíveis. `node crew-test.mts [1|2|3]` roda só uma parte.
import { Sim } from "../lib/sim/sim.ts";
const parte = process.argv[2]; const faz = (n: string) => !parte || parte === n;
let bad = 0; const ok = (b: boolean, t: string) => { console.log(`${b ? "ok   " : "FALHA"} ${t}`); if (!b) bad++; };
const field = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; for (const c of s.cos) for (const m of c.men) m.st = "gone"; for (const g of s.art.guns) { s.art.cease(g); if (g.id) for (const m of g.crew) { m.gun = null; m.st = "gone"; } } return s; };
const run = (s: Sim, t: number, f?: () => void) => { const e = s.t + t; while (s.t < e) { s.winner = -1; s.step(); f?.(); s.events.length = 0; } };

const some = (g: any, ks: number[]) => ks.forEach((k) => { g.crew[k].st = "dead"; g.crew[k].gun = null; });
if (faz("1")) { // qualquer dupla, trio ou quarteto ainda atira
  const mudos: string[] = []; for (let b = 3; b < 32; b++) { const vivos = [0, 1, 2, 3, 4].filter((k) => b & (1 << k)); if (vivos.length < 2) continue; const s = field(4), g = s.art.guns[0]; s.art.bombard(g, 244, 150); run(s, 1); some(g, [0, 1, 2, 3, 4].filter((k) => !vivos.includes(k))); const lim = vivos.length > 2 ? 110 : 150; for (let i = 0; i < lim && !g.fired; i++) run(s, 1); if (!g.fired) mudos.push(vivos.join("")); }
  ok(!mudos.length, `as 26 combinações de 2 a 5 homens atiram${mudos.length ? `; não: ${mudos.join(", ")}` : ""}`);
}
if (faz("2")) { // quem volta de longe não prende o tiro
  for (const k of [4, 0]) { const s = field(6), g = s.art.guns[0]; s.art.bombard(g, 244, 150); run(s, 3); const m = g.crew[k]; m.x = m.px = g.x - 20; m.z = m.pz = g.z + 130 > 398 ? g.z - 130 : g.z + 130; let cob = 0, max = 0; run(s, 110, () => { cob = g.cue >= 0 ? cob + 0.05 : 0; max = Math.max(max, cob); }); ok(g.fired >= 2 && max < 12, `com o homem ${k} a caminho: ${g.fired} tiros, sinal mais longo ${max.toFixed(1)} s`); }
}
if (faz("3")) { // um carregador da caixa cai na chegada, em vários pontos
  const presos: string[] = []; for (const dist of [5.5, 4.6, 4.2, 4.05, 3.95, 3.8, 3]) { const s = field(2), g = s.art.guns[0]; run(s, 2); s.art.move(g, g.x + 6, g.z - 14); let feito = false; run(s, 70, () => { if (!feito && !g.to && g.box.st === "leva" && Math.hypot(g.box.x - g.x, g.box.z - g.z) <= dist) { feito = true; const m = g.box.by[0]; m.st = "dead"; m.gun = null; } }); const f = g.fired; s.art.bombard(g, 244, 150); for (let i = 0; i < 95 && g.fired === f; i++) run(s, 1); if (!feito || g.fired === f) presos.push(`${dist}${feito ? "" : " (não caiu)"}`); }
  ok(!presos.length, `caixa largada a 7 distâncias: sempre volta ao serviço${presos.length ? `; presos: ${presos.join(", ")}` : ""}`);
}
if (faz("2")) { // ordens que não cabem
  const s = field(4), g = s.art.guns[0]; run(s, 2); s.art.move(g, g.x, g.z - 20); run(s, 8); some(g, [0, 1, 2]); run(s, 3); ok(!g.to && !s.art.move(g, g.x + 5, g.z), "dois homens não levam o canhão, e a ordem se desfaz"); s.art.bombard(g, 244, 150); for (let i = 0; i < 170 && !g.fired; i++) run(s, 1); ok(g.fired > 0, `e ainda atiram: ${g.fired}`);
  const q = field(5), h = q.art.guns[0]; h.x = 60; h.z = 380; ok(q.art.move(h, 60, 399.5) ? h.to!.z <= 394 : true, "não se manda o canhão para fora do mapa");
}
if (faz("2")) { // a guarnição cai com o braço erguido; a peça quebra com a caixa no ar
  const s = field(7), g = s.art.guns[0]; s.art.bombard(g, 244, 150); for (let i = 0; i < 2000 && g.cue < 0; i++) run(s, 0.05); some(g, [0, 1, 2, 3]); run(s, 2); ok(g.cue < 0 && g.crew[4].act !== "ears", "sozinho, o último não fica de ouvidos tapados");
  const q = field(8), h = q.art.guns[0]; run(q, 2); q.art.move(h, h.x, h.z - 20); for (let i = 0; i < 1200 && h.box.st !== "leva"; i++) run(q, 0.05); while (!h.wreck) q.art.hurt(h, 0); run(q, 1); ok(h.box.st !== "leva" && !h.box.by.length && !h.vara.de, "canhão destruído: a caixa e a haste ficam no chão");
}
process.exit(bad ? 1 : 0);
