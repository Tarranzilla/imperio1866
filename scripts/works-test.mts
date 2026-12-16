// Obras até o fim, desmanche, faixa de passagem e combate sem fim. Uso: node scripts/works-test.mts
import { Sim } from "../lib/sim/sim.ts";
import { planTrench } from "../lib/sim/plan.ts";
const say = (ok: boolean, t: string) => { console.log(ok ? "ok   " : "FALHA", t); if (!ok) process.exitCode = 1; };
const calm = (seed = 3) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; return s; };
const run = (s: Sim, t: number, f?: () => void) => { const e = s.t + t; while (s.t < e) { s.step(); s.events.length = 0; f?.(); } };
const put = (s: Sim, c: Sim["cos"][0], x: number, z: number) => { const dx = x - c.cx, dz = z - c.cz; for (const m of c.men) { m.x += dx; m.z += dz; m.px = m.x; m.pz = m.z; m.gx = m.x; m.gz = m.z; } c.gx = c.cx = x; c.gz = c.cz = z; s.order(c, "hold", x, z, { face: Math.PI }); };
const bat = (seed: number) => { const s = calm(seed), c = s.cos.find((q) => q.side === 0 && q.eng)!; return { s, c }; };

for (const [name, len, seed, n, foe] of [["curta", 18, 3, 12, 0], ["longa", 36, 4, 12, 0], ["longa, 7 homens", 34, 5, 7, 0], ["longa, inimigo a 120 m", 34, 6, 11, 120], ["longa, inimigo a 50 m", 34, 7, 11, 50]] as const) {
  const { s, c } = bat(seed); for (const m of c.men.slice(n)) m.st = "gone"; put(s, c, 250, 296); run(s, 3);
  if (foe) { const e = s.cos.find((q) => q.side === 1)!; put(s, e, 260, 285 - foe); e.fire = "salva"; }
  s.dig(planTrench(s, 0, [c], { x: 235, z: 285 }, { x: 235 + len, z: 285 })!); const t = s.ter.trenches.at(-1)!, t0 = s.t; let idle = 0, pack = 0, k = 0;
  while (s.ter.done(t) < 1 && s.t - t0 < 240 && c.active) run(s, 0.5, () => { k++; const ok = c.men.filter((m) => m.st === "ok"); idle += ok.filter((m) => m.act !== "dig").length / ok.length; pack += ok.filter((m) => ok.filter((o) => o !== m && Math.hypot(o.x - m.x, o.z - m.z) < 0.9).length > 1).length / ok.length; });
  say(s.ter.done(t) >= 1, `vala ${name}: ${Math.round(s.ter.done(t) * 100)}% em ${(s.t - t0).toFixed(0)} s, ${Math.round((100 * idle) / k)}% do tempo sem cavar, ${Math.round((100 * pack) / k)}% amontoados, ${c.active} homens, ${c.order.k}`);
}
{ // obra largada: outra companhia assume; e desmanche
  const { s, c } = bat(8); put(s, c, 250, 296); run(s, 3); s.dig(planTrench(s, 0, [c], { x: 235, z: 285 }, { x: 265, z: 285 })!); const t = s.ter.trenches.at(-1)!; while (s.ter.done(t) < 0.6) run(s, 0.2);
  s.order(c, "move", 250, 340); run(s, 5); const left = s.ter.done(t), inf = s.cos[5]; put(s, inf, 255, 300); run(s, 1); const a = s.assign(t, 0, [inf]); run(s, 90); say(a === inf && s.ter.done(t) >= 1 && inf.trench === t, `obra largada em ${Math.round(left * 100)}%: a ${inf.name} assume e termina`);
  const b = s.assign(t, 0, [s.cos[6]]); run(s, 60); say(b === s.cos[6] && s.holder(t) === b && inf.trench !== t, "troca de guarnição");
  const H = s.ter.H.slice(); const other = s.ter.addSeg(0, { x: 265, z: 285 }, { x: 265, z: 305 }, Math.PI / 2, 12); other.st.forEach((q) => s.ter.digStation(q, 1)); const H1 = s.ter.H.slice(); void H;
  put(s, c, 250, 300); const r = s.raze(t, 0, [c]); run(s, 60); const gone = !s.ter.trenches.includes(t); let bad = 0, kept = 0; const ref = new Sim(0, 8).ter; s.ter.trenches = s.ter.trenches.filter((q) => q !== other); const O = new Set(other.st.flatMap((q) => q.cells.map((k) => k.i)));
  for (let i = 0; i < H1.length; i++) if (O.has(i)) { if (s.ter.dig[i] < -0.5) kept++; } else if (Math.abs(s.ter.H[i] - ref.H[i]) > 0.01) bad++;
  say(!!r && gone && !bad && kept > 30, `desmanche: obra ${gone ? "sumiu" : "ficou"}, ${bad} pontos do chão diferentes do original, vala vizinha intacta (${kept} pontos)`);
  const n = s.ter.trenches.length; s.dig(planTrench(s, 0, [c], { x: 200, z: 300 }, { x: 220, z: 300 })!); const q = s.ter.trenches.at(-1)!; say(s.raze(q, 0) === "gone" && s.ter.trenches.length === n && !c.trench, "obra ainda não começada é cancelada na hora");
}
{ // faixa de passagem: por trás de quem guarnece
  const s = calm(9), T = s.ter, t = T.addTrench(0, 250, 285, Math.PI, 40, 1.3); t.st.forEach((q) => T.digStation(q, 1)); const g = s.cos[5], c = s.cos[6]; put(s, g, 250, 290); s.assign(t, 0, [g]); run(s, 20); put(s, c, 208, 287); run(s, 2); s.order(c, "move", 292, 287);
  let f = 0, b = 0, far = 99; run(s, 110, () => { far = Math.min(far, Math.hypot(c.cx - 292, c.cz - 287)); if (c.trench) return; for (const m of c.men) if (m.st === "ok" && m.x > 228 && m.x < 272) { if (m.z < 285) f++; else if (m.z < 287) b++; } }); say(b > 100 && f < b * 0.05 && far < 6, `companhia passa pela vala ocupada: ${Math.round((100 * f) / (f + b))}% à frente dos atiradores, chegou a ${far.toFixed(0)} m`);
  const r = s.supply[0].runners[0]; r.s.x = 230; r.s.z = 285.9; for (const m of g.men) m.ammo = 4; r.bag = 160; r.c = g; r.st = "go"; f = b = 0; run(s, 60, () => { if (r.s.x > 226 && r.s.x < 274 && r.s.v > 0.5) { if (r.s.z < 284.7) f++; else b++; } }); say(f < b * 0.1, `entregador: ${Math.round((100 * f) / Math.max(1, f + b))}% à frente da linha`);
}
{ // combate sem fim
  const s = new Sim(-1, 101); while (s.winner < 0 && s.t < 1500) { s.step(); s.events.length = 0; } const t0 = s.t, w = s.winner; s.goOn(); let low = 1, hi = 0; const all = () => [0, 1].map((k) => s.strength(k as 0 | 1));
  run(s, 900, () => { if (s.t - t0 > 300) { const a = all(); low = Math.min(low, ...a); hi = Math.max(hi, ...a); } for (const m of s.men) if (!Number.isFinite(m.x + m.z + m.mor)) throw new Error("NaN"); });
  say(s.winner < 0 && s.t - t0 > 890 && low > 0.02, `sem fim: venceu ${w} aos ${t0.toFixed(0)} s e seguiu ${(s.t - t0).toFixed(0)} s; efetivo entre ${Math.round(low * 100)}% e ${Math.round(hi * 100)}%, agora ${all().map((v) => Math.round(v * 100) + "%")}, obras ${s.ter.trenches.length}`); s.finish(); say(s.winner >= 0, "encerrar a pedido");
}
