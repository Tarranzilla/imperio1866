// Obra de dois lados: terreno, sacos, R, repartição das fileiras e proteção contra tiro pelas costas.
import { Sim } from "../lib/sim/sim.ts"; import { planTrench, planBox } from "../lib/sim/plan.ts"; import { FILA } from "../lib/sim/terrain.ts";
let falhas = 0; const diz = (n: string, ok: boolean, d = "") => { if (!ok) falhas++; console.log(`${ok ? "ok   " : "FALHA"} ${n}${d ? `: ${d}` : ""}`); };
const so = new Set(process.argv.slice(2).map((a) => a.replace("--so=", ""))), faz = (k: string) => !so.size || so.has(k);
/** Campo só com estas companhias, sem comando nem canhão. */
function campo(seed: number, ids: number[]) {
  const s = new Sim(0, seed); s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); for (const m of q.crew) { m.gun = null; m.st = "gone"; } } for (const c of s.cos) if (!ids.includes(c.id)) { c.n0 = 0; for (const m of c.men) m.st = "gone"; }
  const run = (t: number, f?: () => void) => { const e = s.t + t; while (s.t < e && s.winner < 0) { s.step(); s.events.length = 0; f?.(); } };
  const poe = (id: number, x: number, z: number, face: number) => { const c = s.cos[id]; for (const m of c.men) { m.x = m.px = x + (m.id % 12) * 1.2 - 7; m.z = m.pz = z + (m.id % 2); } c.gx = c.cx = x; c.gz = c.cz = z; s.order(c, "hold", x, z, { face }); run(0.1); return c; };
  return { s, run, poe };
}
const obra = (s: Sim, c: any, x: number, z: number, L: number, dois: boolean, kind: 0 | 1 = 0) => { const p = planTrench(s, 0, [c], { x: x - L / 2, z }, { x: x + L / 2, z }, false, { hand: true, free: true, dois, kind, face: Math.PI })!; s.dig(p); return p; };
if (faz("obra")) {
  const { s, run, poe } = campo(911, [4]), c = poe(4, 250, 176, Math.PI), p = obra(s, c, 250, 176, 20, true); const t = c.trench!, T = s.ter, t0 = s.t;
  diz("o traçado leva os dois lados até a obra", p.dois && !!t.dois); while (T.done(t) < 1 && s.t - t0 < 300) run(1); const cavou = s.t - t0; diz("a companhia termina de cavar", T.done(t) >= 1, `${cavou.toFixed(0)} s`); run(20);
  const h = (v: number) => { let a = 0; for (let u = 4; u <= 16; u++) { const x = t.a.x + t.ux * u + t.fx * v, z = t.a.z + t.uz * u + t.fz * v; a += T.dig[T.idx(x, z)]; } return a / 13; };
  diz("fundo largo e parapeito igual nas duas bordas", h(-1.4) < -0.8 && h(1.4) < -0.8 && h(-2.6) > 0.3 && h(2.6) > 0.3, [-2.6, -1.4, 0, 1.4, 2.6].map((v) => h(v).toFixed(2)).join(" "));
  const F = c.men.filter((m) => m.st === "ok" && !m.off && m.rest <= 0 && !m.back), dep = (m: any) => (m.x - t.a.x) * t.fx + (m.z - t.a.z) * t.fz, a = F.filter((m) => !m.tras), b = F.filter((m) => m.tras);
  diz("sem inimigo, metade em cada fileira", Math.abs(a.length - b.length) <= 4 /* parte dos homens está de folga: varia com a semente */, `${a.length} e ${b.length}`); diz("cada fileira na sua borda", a.every((m) => dep(m) > 0.2) && b.every((m) => dep(m) < -0.2), `${(a.reduce((q, m) => q + dep(m), 0) / a.length).toFixed(2)} e ${(b.reduce((q, m) => q + dep(m), 0) / b.length).toFixed(2)}, previsto ${FILA}`);
  diz("de costas uma para a outra", a.every((m) => Math.cos(m.face - t.face) > 0.8) && b.every((m) => Math.cos(m.face - t.face) < -0.8)); let perto = 9; for (const m of F) for (const o of F) if (m !== o) perto = Math.min(perto, Math.hypot(m.x - o.x, m.z - o.z)); diz("ninguém em cima de ninguém", perto > 0.55, `${perto.toFixed(2)} m`);
  s.improve(t, 0, c); run(90); const G = T.idx(0, 1), casas = (v: number) => t.lip.filter((i) => T.bags[i] > 0.1 && (((i % G) - t.a.x) * t.fx + (((i / G) | 0) - t.a.z) * t.fz) * v > 1.9).length; diz("sacos dos dois lados", t.up >= 1 && casas(1) > 15 && Math.abs(casas(1) - casas(-1)) <= 2, `${casas(1)} e ${casas(-1)} casas`);
  const q = planBox(s, 0, 250, 181); diz("a caixa encosta fora do parapeito", q.trench === t && Math.abs((q.z - 176)) > 3.6, `${Math.abs(q.z - 176).toFixed(1)} m`);
  s.living = true; run(700); const H = s.homes.all.get(t); diz("nada construído por cima da barreira de trás", !!H && H.L.every((o) => Math.abs((o.x - t.a.x) * t.fx + (o.z - t.a.z) * t.fz) < 1.9) && H.salas.every((e) => !e.com), H?.L.map((o) => o.k).join(" ")); 
  s.winner = -1; s.mode = "treino"; s.raze(t, 0); run(260); diz("desmanchada, o chão volta ao que era", !T.trenches.includes(t) && [-2.6, 0, 2.6].every((v) => Math.abs(h(v)) < 0.02), [-2.6, 0, 2.6].map((v) => h(v).toFixed(2)).join(" "));
}
if (faz("lado")) {
  const { s, run, poe } = campo(912, [4, 16]), c = poe(4, 250, 176, Math.PI); obra(s, c, 250, 176, 20, true); run(190); const t = c.trench!, n = () => { const G = c.men.filter((m) => m.st === "ok"); return G.filter((m) => m.tras).length / G.length; };
  const e = poe(16, 250, 246, Math.PI); for (const m of e.men) m.ammo = 0; run(16, () => { for (const m of c.men) { m.hp = 1; m.sup = 0; } }); const atras = n(); diz("inimigo pelas costas: a maior parte se vira", atras >= 0.65 && atras <= 0.8, `${Math.round(atras * 100)}%`); diz("e a companhia não se sente cercada nem larga a vala", c.flank === 0 && c.trench === t);
  poe(16, 250, 106, 0); run(20); diz("inimigo pela frente: volta-se para ele, e um quarto fica atrás", n() >= 0.2 && n() <= 0.35, `${Math.round(n() * 100)}%`);
}
if (faz("tiro")) for (const [nome, z, dir] of [["pela frente", 116, 0], ["pelas costas", 236, Math.PI]] as const) {
  const R = [false, true].map((dois) => { let lost = 0; for (let g = 0; g < 6; g++) { const { s, run, poe } = campo(930 + g, [4, 16, 17]), c = poe(4, 250, 176, Math.PI); obra(s, c, 250, 176, 22, dois); run(190); [16, 17].forEach((id, i) => poe(id, 235 + i * 30, z, dir)); run(110, () => { for (const id of [16, 17]) for (const m of s.cos[id].men) if (m.st === "ok") m.ammo = 20; }); lost += c.n0 - c.active; } return lost / 6; });
  diz(`duas companhias atirando ${nome}`, dir ? R[1] < R[0] : R[1] < R[0] + 3, `perdas ${R[0].toFixed(1)} na comum, ${R[1].toFixed(1)} na de dois lados`);
}
if (faz("guarnicao")) {
  { const { s, run, poe } = campo(951, [4, 5]), a = poe(4, 250, 176, Math.PI); obra(s, a, 250, 176, 8, true); run(110); const t = a.trench!, b = poe(5, 250, 190, Math.PI); s.assign(t, 0, [b], true); run(50); s.order(a, "move", 250, 215); run(60); const n = b.men.filter((m) => m.st === "ok" && !m.back && m.station >= 0).length; diz("saiu a primeira companhia: a reserva da outra enche a vala", b.trench === t && n >= 16, `${n} de ${b.active} na vala`); }
  { const { s, run, poe } = campo(952, [4, 16]), c = poe(4, 250, 176, Math.PI); obra(s, c, 250, 176, 24, true); run(170); const t = c.trench!; c.men.filter((m) => m.st === "ok").slice(8).forEach((m) => { m.st = "gone"; }); const e = s.cos[16]; e.men.filter((m) => m.st === "ok").forEach((m, i) => { if (i > 7) m.st = "gone"; else { m.x = m.px = t.a.x + t.ux * (19 + i * 0.55); m.z = m.pz = t.a.z + t.uz * (19 + i * 0.55); m.spotT = s.t; } });
    s.known[0] = e.men.filter((m) => m.st === "ok"); (s as any).layout(c); const U = c.men.filter((m) => m.st === "ok").map((m) => m.at); diz("inimigo numa ponta da vala: ninguém tem posto no meio dele", U.length === 8 && Math.max(...U) < 15.5, `postos até ${Math.max(...U).toFixed(1)} m, inimigo a partir de 19`); }
}
if (faz("barricada")) { const { s, run } = campo(940, s0()), c = s.cos.find((q) => q.eng && q.side === 0)!; for (const m of c.men) { m.x = m.px = 250 + (m.id % 10); m.z = m.pz = 180; } c.gx = c.cx = 254; c.gz = c.cz = 180; obra(s, c, 250, 176, 16, true, 1); const t = c.trench!; run(260); const g = (v: number) => s.ter.bags[s.ter.idx(250, 176 + v)]; diz("barricada com gabiões dos dois lados", s.ter.done(t) >= 1 && g(-2) > 0.8 && g(2) > 0.8 && g(0) === 0, `${g(-2).toFixed(2)} ${g(0)} ${g(2).toFixed(2)}`);
  run(20); const G = c.men.filter((m) => m.st === "ok" && !m.back && !m.off && m.station >= 0), d = G.map((m) => (m.x - t.a.x) * t.fx + (m.z - t.a.z) * t.fz); diz("a companhia fica entre os gabiões, nas duas fileiras", c.trench === t && d.every((v) => Math.abs(v) < 1.3) && d.filter((v) => v > 0.2).length > 3 && d.filter((v) => v < -0.2).length > 3, `${G.length} homens, de ${Math.min(...d).toFixed(2)} a ${Math.max(...d).toFixed(2)} m do eixo`);
}
function s0() { return new Sim(0, 940).cos.filter((q) => q.eng && q.side === 0).map((q) => q.id); }
console.log(falhas ? `${falhas} falhas` : "tudo certo"); process.exitCode = falhas ? 1 : 0;
