// Confere as regras pedidas: tiros para derrubar, obra de sacos de areia, proteção, marcha e luta pela trincheira.
import { Sim, DT } from "../lib/sim/sim.ts";
import { HOSPITAL } from "../lib/sim/terrain.ts";
const alone = (seed: number, keep: number[]) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; for (const c of s.cos) if (!keep.includes(c.id)) { c.n0 = 0; for (const m of c.men) m.st = "gone"; } return s; };
const run = (s: Sim, t: number, f?: () => boolean | void) => { const e = s.t + t; while (s.t < e && s.winner < 0) { s.step(); s.events.length = 0; if (f?.()) break; } };
const place = (s: Sim, id: number, x: number, z: number, face: number) => { const c = s.cos[id]; for (const m of c.men) { m.x = m.px = x + (m.id % 12) * 1.2 - 7; m.z = m.pz = z + (m.id % 2); } c.gx = c.cx = x; c.gz = c.cz = z; s.order(c, "hold", x, z, { face }); return c; };

{ // tiros até cair, em batalhas completas; destino dos feridos
  const h: Record<number, number> = {}; let fin = 0, crawl = 0, back = 0, down = 0, dead = 0; const seen = new Set<string>();
  for (let g = 0; g < 4; g++) { const s = new Sim(-1, 70 + g); while (s.winner < 0 && s.t < 900) { s.step(); s.events.length = 0; for (const m of s.men) if ((m.st === "down" || m.st === "dead") && !m.medic) { const k = `${g}.${m.id}`; if (!seen.has(k)) { seen.add(k); h[m.hits] = (h[m.hits] ?? 0) + 1; if (m.st === "down") down++; else dead++; } } } fin += s.finished; crawl += s.crawledIn; back += s.med[0].returned + s.med[1].returned; }
  console.log("golpes até cair", h, "| mortos na hora", dead, "feridos", down, "| acabados à baioneta", fin, "chegaram rastejando", crawl, "altas", back);
}
for (const frac of [1, 0.5]) { // obra
  const s = alone(1, [4]), c = place(s, 4, 250, 200, Math.PI); s.order(c, "entrench", 250, 200, { face: Math.PI }); run(s, 200, () => !!c.trench && s.ter.done(c.trench) >= 1); run(s, 3);
  c.men.forEach((m, i) => { if (i >= c.n0 * frac) m.st = "gone"; }); run(s, 12); s.improve(c.trench!, 0); const t0 = s.t; run(s, 200, () => c.trench!.up >= 1); console.log(`sacos de areia com ${frac * 100}% dos homens: ${(s.t - t0).toFixed(0)} s`);
}
for (const up of [false, true]) { // proteção real sob o mesmo ataque
  let l = 0, p = 0; const N = 8; for (let g = 0; g < N; g++) { const s = alone(30 + g, [4, 16, 17]), c = place(s, 4, 250, 176, Math.PI); s.order(c, "entrench", 250, 176, { face: Math.PI }); run(s, 150); if (up) { s.improve(c.trench!, 0); run(s, 60); }
    const foes = [16, 17].map((id, i) => place(s, id, 235 + i * 30, 70, 0)); foes.forEach((q) => s.order(q, "attack", 250, 176, { tc: c, form: "atiradores" })); run(s, 260, () => c.active < 3 || foes.every((q) => q.active < 3)); l += c.n0 - c.active; p += foes.reduce((a, q) => a + q.n0 - q.active, 0); }
  console.log(`trincheira ${up ? "com sacos" : "só de terra"}: perdas ${(l / N).toFixed(1)}/24, atacantes ${(p / N).toFixed(1)}/56`);
}
{ // marcha paralela a uma trincheira e luta dentro dela
  for (const foe of [false, true]) { const s = alone(5, [4, 16]), T = s.ter.addTrench(0, 250, 200, Math.PI, 28, 1.5); T.st.forEach((q) => s.ter.digStation(q, 1)); const c = place(s, 4, 218, 206, 1.57);
    const e = s.cos[16]; if (foe) { const E = place(s, 16, 258, 200, 0); E.men.forEach((m, i) => { if (i >= 10) m.st = "gone"; else { m.x = m.px = 252 + i * 1.3; m.z = m.pz = 200; } }); E.n0 = 10; s.occupy(E, T); c.men.forEach((m, i) => { m.x = m.px = 232.5 + i * 0.45; m.z = m.pz = 201; }); c.cx = c.gx = 238; s.known[0].push(...E.men.filter((m) => m.st === "ok")); for (const m of E.men) m.spotT = s.t; s.step(); } else { e.n0 = 0; for (const m of e.men) m.st = "gone"; } s.order(c, "move", 290, 205); let inn = 0, n = 0, steel = 0; const st = new Set<string>(); run(s, 100, () => { st.add(c.status); if (foe) for (const m of c.men) if (m.st === "ok" && m.act === "melee" && s.ter.onTrench(T, m.x, m.z)) steel++; for (const m of c.men) if (m.st === "ok" && m.x > 232 && m.x < 268) { n++; if (s.ter.onTrench(T, m.x, m.z)) inn++; } });
    console.log(foe ? "com inimigo" : "livre", `${n ? `tempo dentro da trincheira ${((100 * inn) / n).toFixed(0)}%` : "não chegou a ela"}${foe ? `, ${(steel * DT).toFixed(0)} s-homem de baioneta dentro dela` : ""}, chegou em ${c.cx.toFixed(0)},${c.cz.toFixed(0)}; BR ${c.active} PY ${foe ? e.active : "-"};`, [...st].join(" > ")); }
}
void HOSPITAL;
