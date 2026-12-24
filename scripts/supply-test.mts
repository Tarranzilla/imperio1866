// Confere: marcha direta de cada homem, junção de trincheiras, caixas e carregadores, patrona limitada e descanso na vala.
import { Sim } from "../lib/sim/sim.ts";
import { AMMO, CAP } from "../lib/sim/supply.ts";
import { planBox, planTrench } from "../lib/sim/plan.ts";
import type { Company } from "../lib/sim/types.ts";
import type { Trench } from "../lib/sim/terrain.ts";
const alone = (seed: number, keep: number[]) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; for (const c of s.cos) if (!keep.includes(c.id)) { c.n0 = 0; for (const m of c.men) m.st = "gone"; } return s; };
const run = (s: Sim, t: number, f?: () => boolean | void) => { const e = s.t + t; while (s.t < e && s.winner < 0) { s.step(); s.events.length = 0; if (f?.()) break; } };
const put = (s: Sim, c: Company, t: Trench) => { c.men.forEach((m, i) => { const q = t.st[Math.floor((i * t.st.length) / c.men.length)]; m.x = m.px = q.x; m.z = m.pz = q.z; }); const q = t.st[t.st.length >> 1]; c.cx = c.gx = q.x; c.cz = c.gz = q.z; s.order(c, "hold", q.x, q.z, { face: t.face }); s.occupy(c, t); run(s, 8); };
const dug = (s: Sim, x: number, z: number) => { const t = s.ter.addTrench(0, x, z, Math.PI, 24, 1.4); t.st.forEach((q) => s.ter.digStation(q, 1)); return t; };
const row = (n: string, ok: boolean, d: string) => { console.log(`${ok ? "ok   " : "FALHA"} ${n}: ${d}`); if (!ok) process.exitCode = 1; };

for (const [x, z] of [[250, 165], [285, 235], [215, 225], [250, 250], [340, 205]]) {
  const s = alone(3, [4]), c = s.cos[4], t = dug(s, 250, 205); put(s, c, t); const from = c.men.map((m) => ({ x: m.x, z: m.z })), len = c.men.map(() => 0); s.order(c, "move", x, z); let first = 0;
  run(s, 90, () => { c.men.forEach((m, i) => { len[i] += Math.hypot(m.x - m.px, m.z - m.pz); }); if (!first && c.men.filter((m) => m.v > 0.5).length > 12) first = s.t; return !c.moving && s.t > 12; });
  const L = Math.hypot(x - 250, z - 205), det = c.men.map((m, i) => len[i] / Math.max(4, Math.hypot(m.x - from[i].x, m.z - from[i].z))), med = det.reduce((a, b) => a + b, 0) / det.length;
  row(`marcha de ${L.toFixed(0)} m para ${x},${z}`, med < 1.2 && Math.hypot(c.cx - x, c.cz - z) < 8, `percurso ${med.toFixed(2)}x a linha reta (pior ${Math.max(...det).toFixed(2)}), chegou a ${Math.hypot(c.cx - x, c.cz - z).toFixed(1)} m`);
}
{ // ponta solta a 3 m da vizinha: engata, e a vala fica contínua
  const s = alone(4, [4, 5]), t = dug(s, 250, 205), p = planTrench(s, 0, [s.cos[4]], { x: t.a.x + 2, z: t.a.z - 2 }, { x: t.a.x + 22, z: t.a.z + 18 })!; const near = p.joins.some((j) => Math.hypot(j.x - t.a.x, j.z - t.a.z) < 0.01);
  s.dig(p); const n = s.cos[4].trench!; run(s, 120, () => s.ter.done(n) >= 1); let min = 1e9; const P = [t.b, t.a, Math.hypot(n.a.x - t.a.x, n.a.z - t.a.z) < 1 ? n.b : n.a];
  for (let k = 0; k < 2; k++) for (let q = 0; q <= 1; q += 0.01) min = Math.min(min, -s.ter.dig[s.ter.idx(P[k].x + (P[k + 1].x - P[k].x) * q, P[k].z + (P[k + 1].z - P[k].z) * q)]);
  row("trincheiras unidas em ângulo", near && min > 0.5 && Math.cos(p.face - t.face) > 0, `engate ${near}, vala mais rasa ${min.toFixed(2)} m, mesma frente ${Math.cos(p.face - t.face) > 0}`);
  const f = planTrench(s, 0, [s.cos[5]], { x: 200, z: 230 }, { x: 225, z: 230 })!, g = planTrench(s, 0, [s.cos[5]], { x: 200, z: 230 }, { x: 225, z: 230 }, true)!; row("R inverte a frente", Math.cos(f.face - g.face) < -0.99, `${f.face.toFixed(2)} e ${g.face.toFixed(2)}`);
  const b = s.supply[0].place(planBox(s, 0, 320, 225))!, j = planTrench(s, 0, [s.cos[5]], { x: b.x + 2, z: b.z }, { x: b.x + 25, z: b.z })!; row("trincheira acopla na caixa", j.joins.length === 1 && Math.abs(Math.hypot(j.joins[0].x - b.x, j.joins[0].z - b.z) - 1.3) < 0.01, `ponta a ${Math.hypot(j.joins[0].x - b.x, j.joins[0].z - b.z).toFixed(1)} m da caixa`);
  const both = planTrench(s, 0, [s.cos[4], s.cos[5]], { x: 180, z: 235 }, { x: 240, z: 235 })!; row("duas companhias, uma vala", Math.hypot(both.segs[0].b.x - both.segs[1].a.x, both.segs[0].b.z - both.segs[1].a.z) < 0.01, `${both.segs.length} trechos, ${both.len.toFixed(0)} m`);
}
{ // paiol → caixa → patrona
  const s = alone(6, [4]), c = s.cos[4], t = dug(s, 250, 205); put(s, c, t); const b = s.supply[0].place(planBox(s, 0, 250, 208))!; row("caixa encosta na trincheira", b.trench === t, `a ${Math.abs(b.z - 205).toFixed(1)} m do eixo`);
  const t0 = s.t; run(s, 300, () => b.n >= 200); const t1 = s.t - t0; run(s, 300, () => b.n >= CAP); row("carregadores enchem a caixa", b.n >= CAP, `primeira carga em ${t1.toFixed(0)} s, cheia em ${(s.t - t0).toFixed(0)} s`);
  for (const m of c.men) { m.ammo = 0; m.load = 0; } const t2 = s.t; run(s, 200, () => c.men.filter((m) => m.rank !== 1).every((m) => m.ammo === AMMO)); row("patronas vazias voltam cheias", c.men.filter((m) => m.ammo === AMMO).length >= 23, `${c.men.filter((m) => m.ammo === AMMO).length} homens em ${(s.t - t2).toFixed(0)} s, caixa com ${b.n}`);
  run(s, 20); const viu = new Set<number>(); run(s, 25, () => { for (const m of c.men) if (s.ter.onTrench(t, m.x, m.z) || m.act === "sit" || m.off) viu.add(m.id); }); row("voltam ao posto", viu.size >= 23, `${viu.size} passaram pelo posto, ${c.men.filter((m) => s.ter.onTrench(t, m.x, m.z)).length} na vala`);
  const q = s.supply[0]; for (let i = 0; i < 10; i++) q.create(); row("criar carregadores", q.alive === 14, `${q.alive}`);
}
{ // descanso e reação
  const s = alone(8, [4, 16]), c = s.cos[4], t = dug(s, 250, 205); put(s, c, t); let peak = 0, sum = 0, n = 0; const moods = new Set<number>(); run(s, 180, () => { const r = c.men.filter((m) => m.act === "rest"); r.forEach((m) => moods.add(m.mood)); peak = Math.max(peak, r.length); sum += r.length; n++; });
  while (c.men.filter((m) => m.act === "rest").length < 2) run(s, 1); const was = c.men.filter((m) => m.act === "rest").length; for (const m of c.men) m.sup = 0.3; run(s, 1.5); const now = c.men.filter((m) => m.act === "rest").length;
  row("descansam e reagem", sum / n > 1 && peak < 12 && now === 0, `média ${(sum / n).toFixed(1)} sentados, pico ${peak}, tipos ${[...moods].sort()}; sob fogo ${was} → ${now} em 1,5 s`);
}
