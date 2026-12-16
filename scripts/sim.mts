// IA x IA sem gráficos: confere estabilidade, desempenho e equilíbrio. Uso: npm run sim -- [partidas] [v para detalhe] [semente inicial]
import { Sim, DT } from "../lib/sim/sim.ts";
const N = Number(process.argv[2] ?? 6), verbose = process.argv[3] === "v", from = Number(process.argv[4] ?? 100);
const wins = [0, 0, 0];
for (let g = 0; g < N; g++) {
  const s = new Sim(-1, from + g), t0 = performance.now();
  let worst = 0, shots = 0, clash = 0, rescue = 0, dig = 0, charges = 0, steps = 0;
  while (s.winner < 0 && s.t < 2400) {
    const a = performance.now(); s.step(); worst = Math.max(worst, performance.now() - a); steps++;
    for (const e of s.events) { if (e.k === "shot") shots++; else if (e.k === "clash") clash++; else if (e.k === "horn") charges++; else if (e.k === "msg" && verbose) console.log(s.t.toFixed(0), e.side, e.text); }
    s.events.length = 0;
    if (steps % 20 === 0) for (const m of s.men) { if (m.act === "drag") rescue++; if (m.act === "dig") dig++; if (!Number.isFinite(m.x + m.z + m.mor)) throw new Error("NaN soldado " + m.id); }
    if (verbose && steps % (60 / DT) === 0) console.log(`== ${s.t.toFixed(0)}s`, JSON.stringify(s.counts(0)), JSON.stringify(s.counts(1)), s.score.map((v) => v.toFixed(0)).join("x"), "\n  " + s.cos.map((c) => `${c.id}:${c.active} ${c.status}@${c.cx | 0},${c.cz | 0} s${c.sup.toFixed(1)}`).join(" | "));
  }
  wins[s.winner < 0 ? 2 : s.winner]++;
  console.log(`#${g} ${s.winner === 0 ? "BR" : s.winner === 1 ? "PY" : "--"} ${s.t.toFixed(0)}s ${s.score.map((v) => v.toFixed(0)).join("x")} planos=${s.commanders.map((c) => c.plan.name)} tiros=${shots} golpes=${clash} cargas=${charges} arrasto=${rescue}s cavar=${dig}s trincheiras=${s.ter.trenches.length} | ${((performance.now() - t0) / steps).toFixed(2)}ms/passo pior=${worst.toFixed(0)}ms\n   BR ${JSON.stringify(s.counts(0))}\n   PY ${JSON.stringify(s.counts(1))}\n   saúde: leitos ${s.med.map((m) => m.inBed)} altas ${s.med.map((m) => m.returned)}`);
}
console.log("BR/PY/empate", wins);
