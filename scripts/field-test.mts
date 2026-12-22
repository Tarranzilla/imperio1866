// Trincheira como caminho, cobertura com espiada, arrasto, entregadores e engenheiros. Uso: node scripts/field-test.mts
import { Sim } from "../lib/sim/sim.ts";
import { AMMO } from "../lib/sim/supply.ts";
import { planTrench } from "../lib/sim/plan.ts";
import type { Kind } from "../lib/sim/terrain.ts";
const say = (ok: boolean, t: string) => console.log(ok ? "ok   " : "FALHA", t);
const calm = (seed = 3) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; return s; };
const run = (s: Sim, t: number, f?: () => void) => { const e = s.t + t; while (s.t < e) { s.step(); s.events.length = 0; f?.(); } };
const put = (s: Sim, c: Sim["cos"][0], x: number, z: number) => { const dx = x - c.cx, dz = z - c.cz; for (const m of c.men) { m.x += dx; m.z += dz; m.px = m.x; m.pz = m.z; m.gx = m.x; m.gz = m.z; } c.gx = c.cx = x; c.gz = c.cz = z; s.order(c, "hold", x, z, { face: Math.PI }); };
const vala = (s: Sim, x: number, z: number, n: number, face = Math.PI) => { const t = s.ter.addTrench(0, x, z, face, n, 1.3); t.st.forEach((q) => s.ter.digStation(q, 1)); return t; };
const inside = (s: Sim, m: { x: number; z: number }) => s.ter.dig[s.ter.idx(m.x, m.z)] < -0.4;

{ // marcha ao lado de uma vala comprida
  const s = calm(), c = s.cos[5]; vala(s, 250, 285, 60); put(s, c, 205, 300); run(s, 3); s.order(c, "move", 296, 300); let a = 0, b = 0; const t0 = s.t;
  while (c.moving && s.t - t0 < 120 || s.t - t0 < 3) { s.step(); s.events.length = 0; for (const m of c.men) if (m.st === "ok") { b++; if (inside(s, m)) a++; } }
  say(a / b > 0.28, `marcha de 91 m com vala de 54 m a 15 m do caminho (teto 59%): ${Math.round((100 * a) / b)}% do tempo dentro dela, ${(s.t - t0).toFixed(0)} s, chegou a ${Math.hypot(c.cx - 296, c.cz - 300).toFixed(1)} m`);
}
{ // padioleiros e soldado isolado
  const s = calm(); vala(s, 250, 285, 60); const m = s.cos[5].men[3]; m.x = 222; m.z = 290; const p = s.ter.route(222, 290, 280, 290, 0.4); say(p.length > 1, `homem isolado: ${p.length} pontos, entra na vala ${p.some((q) => q.t) ? "sim" : "não"}`);
}
{ // cobertura: quantos ficam abrigados e quantos espiam
  for (const seed of [3, 4]) {
    const s = calm(seed), c = s.cos[5], e = s.cos.find((q) => q.side === 1 && !q.eng)!; let best = [0, 0, 0]; for (let z = 190; z < 290; z += 10) for (let x = 120; x < 400; x += 10) { let n = 0; s.ter.coversNear(x, z, 14, () => n++); if (n > best[0] && s.ter.at(x, z) > 0.5) best = [n, x, z]; }
    put(s, c, best[1], best[2]); put(s, e, best[1], best[2] - 95); s.order(e, "hold", best[1], best[2] - 95, { face: 0 }); s.order(c, "hold", best[1], best[2], { face: Math.PI, form: "atiradores" } as never); let cov = 0, n = 0, pk = 0, side = 0, hide = 0; const eyes = () => [{ x: e.cx, z: e.cz }];
    run(s, 20); run(s, 30, () => { for (const m of c.men) if (m.st === "ok") { n++; const v = s.exposed(eyes(), m.x, m.z, m.pose === 2 ? 0.5 : m.pose === 1 ? 1.15 : 1.7); if (v < 0.5) cov++; if (m.peek) pk++; if (m.peek && m.load >= 1) side++; if (m.pose === 2) hide++; } });
    say(cov / n > 0.4, `cobertura (${best[0]} objetos em volta): ${Math.round((100 * cov) / n)}% do tempo abrigados, ${Math.round((100 * pk) / n)}% atrás de algo alto com lado para espiar, ${Math.round((100 * hide) / n)}% deitados; inimigos caídos ${e.n0 - e.active}, nossos ${c.n0 - c.active}`);
  }
}
{ // arrasto: de onde para onde
  const s = new Sim(-1, 12); const o: { a: number; b: number; toward: number; ditch: boolean; d: number }[] = []; const on = new Map<number, { x: number; z: number; e: number }>();
  while (s.winner < 0 && s.t < 600) { s.step(); s.events.length = 0; for (const m of s.men) { if (m.medic || !m.c || (m.act !== "drag" && !on.has(m.id))) continue; const eyes = s.known[m.side].map((q) => ({ x: q.x, z: q.z })).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z)).slice(0, 3); if (m.act === "drag" && !on.has(m.id) && eyes.length) on.set(m.id, { x: m.x, z: m.z, e: s.exposed(eyes, m.x, m.z, 0.6) }); else if (m.act === "treat" && on.has(m.id) && eyes.length) { const q = on.get(m.id)!, e = eyes[0]; o.push({ a: q.e, b: s.exposed(eyes, m.x, m.z, 0.6), toward: Math.hypot(e.x - m.x, e.z - m.z) - Math.hypot(e.x - q.x, e.z - q.z), ditch: inside(s, m), d: Math.hypot(m.x - q.x, m.z - q.z) }); on.delete(m.id); } else if (m.act !== "drag") on.delete(m.id); } }
  const av = (f: (q: (typeof o)[0]) => number) => o.reduce((a, q) => a + f(q), 0) / (o.length || 1);
  say(o.length > 3 && av((q) => q.b) < av((q) => q.a), `arrasto: ${o.length} feridos levados, exposição ${av((q) => q.a).toFixed(2)} → ${av((q) => q.b).toFixed(2)}, ${Math.round(100 * av((q) => +q.ditch))}% acabam numa vala, ${Math.round(100 * av((q) => +(q.toward < -2)))}% foram para o lado do inimigo, ${av((q) => q.d).toFixed(0)} m em média`);
}
{ // entregadores
  const s = calm(), c = s.cos[5], t = vala(s, 250, 285, 24); s.occupy(c, t); const sp = s.supply[0]; const b = sp.place({ x: 250, z: 286.95, face: Math.PI, trench: t, ok: true } as never)!; run(s, 25); b.n = 600; for (const m of c.men) m.ammo = 5; let walk = 0; const t0 = s.t; let full = 0;
  run(s, 120, () => { for (const m of c.men) if ((m.act === "take" && !m.off) || m.box) walk++; if (!full && c.men.every((m) => m.ammo >= 15)) full = s.t - t0; });
  say(sp.given > 200 && walk < 200, `entregadores: ${sp.given} cartuchos na mão de ${c.men.filter((m) => m.ammo >= 15).length}/${c.men.length} homens em ${full.toFixed(0)} s; passos de soldado indo à caixa: ${walk}`);
  for (const r of sp.runners) r.s.st = "dead"; for (const m of c.men) m.ammo = 0; run(s, 60); say(c.men.filter((m) => m.ammo > 10).length > 12, `sem entregador: ${c.men.filter((m) => m.ammo === AMMO).length} foram buscar sozinhos`);
}
{ // engenheiros
  const time = (eng: boolean, kind: Kind) => { const s = calm(), c = s.cos.find((q) => q.side === 0 && q.eng === eng && q.active)!; put(s, c, 250, 296); run(s, 3); const p = planTrench(s, 0, [c], { x: 240, z: 285 }, { x: 258, z: 285 }, false, { kind }); if (!p) return NaN; s.dig(p); const t = s.ter.trenches.at(-1)!, t0 = s.t; while (s.ter.done(t) < 1 && s.t - t0 < 400) run(s, 0.5); return s.t - t0; };
  const a = time(false, 0), b = time(true, 0); say(b < a, `vala de 18 m: infantaria (24) ${a.toFixed(0)} s, engenheiros (12) ${b.toFixed(0)} s`); for (const k of [1, 2] as Kind[]) { const v = time(true, k); say(v < 200, `obra ${k}: ${v.toFixed(0)} s`); }
  say(Number.isNaN(time(false, 2)), "infantaria não faz estacas");
}
{ // ponte sobre o estero
  const s = calm(), c = s.cos.find((q) => q.side === 0 && q.eng)!; for (const q of s.cos) if (q.side === 1) put(s, q, 460 - (q.id % 4) * 14, 20); put(s, c, 190, 86); run(s, 3);
  const p = planTrench(s, 0, [c], { x: 190, z: 78 }, { x: 188, z: 38 }, false, { kind: 3 })!; s.dig(p); const t = s.ter.trenches.at(-1)!, t0 = s.t; while (s.ter.done(t) < 1 && s.t - t0 < 300 && s.winner < 0) run(s, 0.5); const took = s.t - t0; run(s, 5);
  const inf = s.cos[5]; put(s, inf, 190, 96); run(s, 3); s.order(inf, "move", 188, 22); let wet = 0, n = 0; const t1 = s.t; run(s, 90, () => { for (const m of inf.men) if (m.st === "ok" && m.z < 74 && m.z > 42) { n++; if (s.ter.at(m.x, m.z) < 0) wet++; } });
  say(s.ter.done(t) >= 1 && Math.hypot(inf.cx - 188, inf.cz - 22) < 8, `ponte de ${Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z).toFixed(0)} m em ${took.toFixed(0)} s; companhia atravessa com ${Math.round((100 * wet) / Math.max(1, n))}% do tempo na água (${(s.t - t1).toFixed(0)} s)`);
}
