// Canhões: pontaria, dispersão, crateras, obras destruídas, árvores e fogo.
import { Sim } from "../lib/sim/sim.ts";
import { planTrench } from "../lib/sim/plan.ts";
import { CHARGES } from "../lib/sim/artillery.ts";
let bad = 0; const ok = (b: boolean, t: string) => { console.log(`${b ? "ok   " : "FALHA"} ${t}`); if (!b) bad++; };
const empty = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const c of s.cos) { c.n0 = 0; for (const m of c.men) m.st = "gone"; } return s; };
const run = (s: Sim, t: number, f?: () => void) => { const e = s.t + t; while (s.t < e) { s.winner = -1; s.step(); f?.(); s.events.length = 0; } };

{ // pontaria por toda a frente
  const s = empty(1), g = s.art.guns[0]; let n = 0, good = 0; const use = new Map<number, number>();
  for (let z = 40; z <= 250; z += 15) for (let x = 100; x <= 420; x += 20) { const q = s.art.solve(g, x, z); n++; if (q && q.miss < 8) { good++; use.set(q.v, (use.get(q.v) ?? 0) + 1); } }
  ok(good / n > 0.55, `de um lugar só alcança ${good} de ${n} pontos; cargas ${CHARGES.map((v) => `${v} m/s: ${use.get(v) ?? 0}`).join(", ")}`);
  const q = s.art.solve(g, 250, 120)!; console.log(`      a ${(Math.hypot(250 - g.x, 120 - g.z)).toFixed(0)} m: elevação ${(q.el * 57.3).toFixed(1)}°, ${q.time.toFixed(2)} s de voo, erro ${q.miss.toFixed(1)} m`);
}
{ // dispersão e cadência
  const s = empty(2), g = s.art.guns[0], P = { x: 244, z: 150 }, at: number[] = []; let booms = 0, duds = 0, skips = 0; s.art.bombard(g, P.x, P.z); s.art.cease(s.art.guns[1]);
  run(s, 300, () => { for (const e of s.events) if (e.k === "boom") { booms++; at.push(Math.hypot(e.x - P.x, e.z - P.z)); } else if (e.k === "dud") duds++; else if (e.k === "skip") skips++; });
  at.sort((a, b) => a - b); console.log(`      ${g.fired} tiros em 5 min, ${booms} explosões, ${skips} ricochetes, ${duds} falhas; metade cai a menos de ${at[at.length >> 1]?.toFixed(1)} m`);
  ok(g.fired >= 6 && g.fired <= 9, "cadência de um tiro e meio por minuto, com sinal do chefe"); ok(at[at.length >> 1] < 14, "metade dos tiros a menos de 14 m do alvo");
  ok(s.ter.scar.some((v) => v > 0.8), "o chão fica revolvido");
}
{ // cratera e trincheira
  const s = empty(3), T = s.ter, t = T.addTrench(1, 250, 176, 0, 20, 1.25); for (const q of t.st) T.digStation(q, 1); T.bag(t, 1); const by = s.art.guns[0].crew[0], m = t.st[10], y0 = T.at(m.x, m.z);
  s.art.boom(m.x, T.at(m.x, m.z) + 0.1, m.z + 0.8, { by, gun: null }); const d = T.done(t); ok(d < 0.95 && d > 0.5, `um tiro em cheio desfaz ${Math.round((1 - d) * 100)}% da trincheira`); ok(t.up < 1, `sacos de areia caem a ${Math.round(t.up * 100)}%`);
  console.log(`      fundo da vala ${y0.toFixed(2)} → ${T.at(m.x, m.z).toFixed(2)} m`);
  const a = T.at(230, 190); s.art.boom(230, a, 190, { by, gun: null }); const b = T.at(230, 190); ok(a - b > 0.4 && a - b < 1.2, `cratera de ${(a - b).toFixed(2)} m`); for (let k = 0; k < 12; k++) s.art.boom(230, T.at(230, 190), 190, { by, gun: null }); ok(a - T.at(230, 190) < 1.9, `doze tiros no mesmo lugar: ${(a - T.at(230, 190)).toFixed(2)} m, com limite`);
  ok(Number.isFinite(T.H.reduce((p, q) => p + q, 0)), "terreno sem valores inválidos");
}
{ // granada na tropa: campo aberto x trincheira
  const R: number[] = []; for (const mode of [0, 1]) { let hurt = 0; for (let g = 0; g < 12; g++) { const s = empty(40 + g), T = s.ter, c = s.cos[4]; c.n0 = 24; const t = mode ? T.addTrench(0, 250, 176, Math.PI, 24, 1.25) : null; if (t) for (const q of t.st) T.digStation(q, 1);
    c.men.forEach((m, i) => { m.st = "ok"; m.x = m.px = t ? t.st[i].x : 236 + i * 1.25; m.z = m.pz = t ? t.st[i].z : 176; m.pose = mode as 0 | 1; m.hp = 1; }); s.order(c, "hold", 250, 176, { face: Math.PI }); for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; s.step(); s.art.boom(250, T.at(250, 172) + 0.1, 172, { by: s.art.guns[0].crew[0], gun: null }); hurt += c.men.filter((m) => m.hits > 0).length; } R.push(hurt / 12); }
  ok(R[0] > R[1] * 1.5 && R[0] > 0.8 && R[0] < 10, `granada a 4 m da linha: ${R[0].toFixed(1)} atingidos de pé no campo, ${R[1].toFixed(1)} na vala`);
}
{ // metralha
  const s = empty(5), c = s.cos[12], g = s.art.guns[0]; c.n0 = 32; c.men.forEach((m, i) => { m.st = "ok"; m.x = m.px = 222 + (i % 16) * 1.1; m.z = m.pz = 215 + (i >> 4); }); s.order(c, "hold", 230, 215, { face: 0 }); g.load = "metralha"; s.art.cease(s.art.guns[1]); s.art.engage(g, c); run(s, 25); ok(g.fired > 0, `metralha a 74 m: ${g.fired} tiros, ${c.men.filter((m) => m.hits > 0).length} de 32 atingidos`);
}
{ // árvores
  const s = empty(6), L = s.wild.trees.filter((t) => t.t === "tree"); let f = 0, b = 0, n = 0; for (let k = 0; k < 40; k++) { const t = L[(k * 37) % L.length]; if (t.st) continue; n++; s.art.boom(t.x + 1, s.ter.at(t.x + 1, t.z), t.z, { by: s.art.guns[0].crew[0], gun: null }); if (t.st) f++; if (t.fire) b++; }
  ok(f / n > 0.7, `granada a 1 m: ${f} de ${n} árvores tombam, ${b} pegam fogo`); run(s, 3); ok(s.ter.covers.some((c) => c.h === 0.5), "o tronco caído serve de abrigo");
}
{ // alastramento
  const N: number[] = [], tr: number[] = [], T: number[] = []; let ms = 0, st = 0; for (let g = 0; g < 40; g++) { const s = empty(100 + g), F = s.wild, r = s.rng; let x = 0, z = 0; do { x = r.range(20, 500); z = r.range(80, 320); } while (!F.ignite(x, z)); let t = 0; while ((F.burning.length || F.blazing.length) && t < 1500) { const a = performance.now(); F.step(0.5, t, () => {}); ms += performance.now() - a; st++; t += 0.5; } N.push(F.burned * 4); tr.push(F.scorched); T.push(t); }
  N.sort((a, b) => a - b); console.log(`      40 focos: metade queima menos de ${N[20]} m², o pior quarto mais de ${N[30]} m², o maior ${N[39]} m²; árvores e moitas por foco ${(tr.reduce((a, b) => a + b, 0) / 40).toFixed(1)}; duração média ${(T.reduce((a, b) => a + b, 0) / 40).toFixed(0)} s; ${(ms / st).toFixed(2)} ms por passo`);
  ok(N[39] < 40000, "nenhum foco toma o campo inteiro"); ok(N[30] > 60, "parte dos focos se alastra");
}
{ // mortos por canhão perdem partes do corpo
  let dead = 0, torn = 0; for (let g = 0; g < 6; g++) { const s = new Sim(0, 40 + g), c = s.cos[4]; s.step(); for (const k of [2, 8, 14]) { const m = c.men[k]; s.art.boom(m.x + 0.5, s.ter.at(m.x, m.z) + 0.1, m.z, { by: s.art.guns[0].crew[0], gun: null }); } dead += c.men.filter((m) => m.st === "dead").length; torn += c.men.filter((m) => m.st === "dead" && m.gib).length; } ok(dead > 5 && torn === dead, `${torn} de ${dead} mortos por granada ficam desmembrados`);
}
{ // fogo: quem pode, foge; quem não pode, morre
  const go = (down: boolean) => { let ch = 0, hurt = 0; for (let g = 0; g < 5; g++) { const s = new Sim(0, 60 + g), c = s.cos[4 + (g % 4)]; s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; run(s, 1); if (down) for (const m of c.men) { m.st = "down"; m.bleed = 200; m.hp = 0.1; } for (const m of c.men) for (let x = -2; x <= 2; x += 2) for (let z = -2; z <= 2; z += 2) s.wild.ignite(m.x + x, m.z + z, true); run(s, 45); ch += s.charred[0]; hurt += c.men.filter((m) => m.hp < 1).length; } return { ch, hurt }; };
  const a = go(false), b = go(true); ok(a.hurt > 10 && a.ch < 12, `tropa de pé no fogo: ${a.hurt} de 120 queimados, ${a.ch} carbonizados`); ok(b.ch > 60, `caídos no fogo: ${b.ch} de 120 carbonizados`);
}
{ // trincheiras em sequência
  const s = new Sim(0, 3), c = s.cos[0]; s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; for (const q of s.cos) if (q.side) for (const m of q.men) m.st = "gone"; run(s, 2); const n = s.ter.trenches.length, x = c.cx, z = c.cz;
  for (const [a, b, d, e] of [[x - 12, z - 14, x + 8, z - 14], [x - 12, z - 26, x + 8, z - 26], [x + 20, z - 20, x + 36, z - 20]]) s.dig(planTrench(s, 0, [c], { x: a, z: b }, { x: d, z: e }, false, { hand: true })!); const L = s.ter.trenches.slice(n); ok(L.length === 3 && c.works.length === 2, `${L.length} obras traçadas, ${c.works.length} na fila`); run(s, 300); ok(L.every((t) => s.ter.done(t) >= 1), "a companhia cava todas, uma depois da outra");
}
{ // partida inteira
  const s = new Sim(-1, 77); let g = 0, b = 0, sk = 0; const t0 = performance.now(); let n = 0; while (s.winner < 0 && s.t < 900) { s.step(); n++; for (const e of s.events) if (e.k === "gun") g++; else if (e.k === "boom") b++; else if (e.k === "skip") sk++; s.events.length = 0; for (const m of s.men) if (!Number.isFinite(m.x + m.z)) throw new Error("NaN"); }
  console.log(`      batalha: ${s.t.toFixed(0)} s, ${g} tiros, ${b} explosões, ${s.art.guns.map((q) => `${q.hits} atingidos, ${s.art.alive(q)} serventes, ${q.status}`).join(" / ")}; ${s.wild.felled} árvores no chão, ${s.wild.burned * 4} m² queimados; ${((performance.now() - t0) / n).toFixed(2)} ms/passo`); ok(g > 5, "os canhões agem sozinhos");
}
process.exitCode = bad ? 1 : 0;
