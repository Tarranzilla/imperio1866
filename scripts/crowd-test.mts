// Amontoados: homens de pé com três ou mais camaradas a menos de 80 cm, e o que estavam fazendo. Uso: node scripts/crowd-test.mts [partidas]
import { Sim } from "../lib/sim/sim.ts";
const N = Number(process.argv[2] ?? 3), why = new Map<string, number>(); let all = 0, bad = 0, ex = "";
for (let g = 0; g < N; g++) {
  const s = new Sim(-1, 300 + g); let k = 0;
  while (s.winner < 0 && s.t < 700) {
    s.step(); s.events.length = 0; if (++k % 20) continue;
    for (const m of s.men) {
      if (m.st !== "ok" || m.medic || m.foe || m.c.order.k === "charge") continue; all++; let n = 0; s.near(m.x, m.z, 0.8, (o) => { if (o !== m && o.side === m.side && o.st === "ok" && !o.foe) n++; }); if (n < 3) continue; bad++;
      const c = m.c, q = c.trench, r = `${c.moving ? (c.direct ? "marcha direta" : `marcha ${c.cur}${c.route?.in ? " na vala" : ""}`) : q ? `vala ${s.ter.done(q) < 1 ? "em obra" : "pronta"}${c.active > q.st.length ? " pequena" : ""}` : `sem vala ${c.cur}`} / ${m.away ? "fora" : m.act}`; why.set(r, (why.get(r) ?? 0) + 1);
      if (!ex && q && !c.moving && n > 4) ex = `ex.: #${g} t=${s.t.toFixed(0)} cia ${c.id} ${c.status}, ${c.active} homens, ${q.st.length} vagas, ocupadas ${new Set(c.men.filter((o) => o.st === "ok").map((o) => o.station)).size}`;
    }
  }
}
console.log(`amontoados: ${((100 * bad) / all).toFixed(2)}% do tempo dos homens\n${[...why].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([a, b]) => `  ${((100 * b) / bad).toFixed(0)}%  ${a}`).join("\n")}\n${ex}`);
