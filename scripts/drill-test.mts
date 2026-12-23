// Escola da peça: recarga por etapas, voz de fogo antes do tiro, caixa levada por dois homens e granadas trazidas pelos carregadores.
import { Sim } from "../lib/sim/sim.ts";
import { CREW } from "../lib/sim/artillery.ts";
import { COBERTO } from "../lib/sim/drill.ts";
import { SHELLS } from "../lib/sim/supply.ts";
let bad = 0; const ok = (b: boolean, t: string) => { console.log(`${b ? "ok   " : "FALHA"} ${t}`); if (!b) bad++; };
const field = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; for (const c of s.cos) for (const m of c.men) m.st = "gone"; for (const g of s.art.guns) { s.art.cease(g); if (g.id) for (const m of g.crew) { m.gun = null; m.st = "gone"; } } return s; };
const run = (s: Sim, t: number, f?: () => void) => { const e = s.t + t; while (s.t < e) { s.winner = -1; s.step(); f?.(); s.events.length = 0; } };

{ // uma recarga inteira
  const s = field(1), g = s.art.guns[0], acts = new Set<string>(), at: number[] = [], late = new Map<string, number>(), n = new Map<string, number>(); let cob = 0; const antes: number[] = [], ergue: number[] = []; let deaf = 0, shots = 0, walk = 0; s.art.bombard(g, 244, 150);
  run(s, 190, () => { for (const m of g.crew) { acts.add(m.act); if (["ram", "insert", "vent", "lay", "prick"].includes(m.act)) { n.set(m.act, (n.get(m.act) ?? 0) + 1); const d = Math.hypot(m.gx - m.x, m.gz - m.z); if (d > 0.12) late.set(m.act, (late.get(m.act) ?? 0) + 1); } if (m.v > 0.25) walk++; }
    if (s.t - g.fireT < 0.049) ergue.push(g.sinal); if (g.crew.every((m) => ["ears", "cord", "signal"].includes(m.act))) cob += 0.05; else cob = 0;
    if (s.t - g.fireT < 0.049) { shots++; at.push(s.t); deaf += g.crew.filter((m) => ["ears", "cord", "signal"].includes(m.act)).length; antes.push(cob); } });
  ok(["ram", "hold", "insert", "vent", "prick", "take", "cradle", "lay", "ears", "cord", "signal", "push"].every((k) => acts.has(k)), `gestos vistos: ${[...acts].join(", ")}`);
  ok(shots >= 4 && deaf >= shots * CREW - 1, `${shots} tiros; no instante do tiro, ${deaf} de ${shots * CREW} protegidos `); ok(Math.min(...antes) >= COBERTO, `ouvidos tapados ${antes.map((v) => v.toFixed(1)).join(", ")} s antes do tiro; braço do chefe no alto ${ergue.map((v) => v.toFixed(1)).join(", ")} s`); console.log(`      intervalos: ${at.slice(1).map((t, i) => (t - at[i]).toFixed(1)).join(", ")} s; fora do lugar: ${[...n].map(([k, v]) => `${k} ${Math.round(((late.get(k) ?? 0) / v) * 100)}%`).join(", ")}`);
  ok(g.box.n < SHELLS, `granadas na caixa: ${g.box.n} de ${SHELLS}`);
}
{ // depois do tiro
  const s = field(5), g = s.art.guns[0]; s.art.bombard(g, 244, 150); run(s, 60, () => 0); const f = g.fired; for (let i = 0; i < 1400 && g.fired === f; i++) run(s, 0.05); const P = g.crew.map((m) => [m.x, m.z]), foi = [0, 0, 0, 0, 0]; let logo = 0, rec = g.rec;
  run(s, 1.7, () => g.crew.forEach((m, k) => (logo = Math.max(logo, Math.hypot(m.x - P[k][0], m.z - P[k][1]))))); let t = 0; run(s, 7, () => { t += 0.05; if (g.rec > 0.01) g.crew.forEach((m, k) => { if (m.act === "push") foi[k] = 1; }); });
  ok(logo < 0.25, `no tiro ninguém sai do lugar (${logo.toFixed(2)} m); recuo de ${rec.toFixed(2)} m`); ok(foi.reduce((a, b) => a + b, 0) === 3 && g.rec === 0, `${foi.reduce((a, b) => a + b, 0)} homens rolam a peça de volta; falta ${g.rec.toFixed(2)} m`); ok(g.vara.de === g.crew[0], "o soquete segue na mão de quem soca");
  g.crew[0].st = "dead"; run(s, 0.1); ok(g.vara.chao && !g.vara.de, "morto quem soca, o soquete cai no chão"); run(s, 12); ok(!!g.vara.de && g.vara.de !== g.crew[0], "outro o apanha");
}
{ // em combate, contra tropa que anda
  let sobe = 0, tiros = 0, vira = 0, gira = 0; for (const seed of [6, 7]) { const s = field(seed), g = s.art.guns[0], e = s.cos.find((c) => c.side === 1 && !c.up && !c.eng && !c.band)!; e.men.forEach((m, i) => Object.assign(m, { st: "ok", hp: 1, x: 200 + (i % 6) * 1.4, z: 150 + Math.floor(i / 6) * 1.6, px: 200 + (i % 6) * 1.4, pz: 150 })); e.active = e.men.length; e.cx = 204; e.cz = 153; g.auto = true; let ida = 1, era = false, f0 = g.face, face = g.face; s.order(e, "move", 280, 150); 
    run(s, 170, () => { for (const m of e.men) { m.spotT = s.t; if (m.st === "ok") m.hp = 1; } if (e.cx > 270 && ida > 0) { ida = -1; s.order(e, "move", 205, 150); } else if (e.cx < 215 && ida < 0) { ida = 1; s.order(e, "move", 280, 150); } const a = g.cue >= 0; if (a && !era) sobe++; era = a; const d = Math.sign(g.face - face); if (d) { gira++; if (d !== f0) vira++; f0 = d; } face = g.face; }); tiros += g.fired; }
  ok(tiros >= 5 && sobe <= tiros + 2, `contra tropa em marcha: ${tiros} tiros, ouvidos tapados ${sobe} vezes; a peça gira ${(gira / 20).toFixed(0)} s em 340 s`);
}
{ // mudança de posição
  const s = field(2), g = s.art.guns[0]; run(s, 5); s.art.move(g, 262, 262); let bear = 0, two = true, gap = 0, end = 0; const t0 = s.t; run(s, 150, () => { const b = g.box; if (b.st === "leva") { bear++; const [p, q] = b.by; if (b.by.length !== 2) two = false; else gap = Math.max(gap, Math.abs(Math.hypot(p.x - q.x, p.z - q.z) - 1.44)); } if (!end && !g.to && b.st === "chao" && !b.by.length && s.t - t0 > 10) end = s.t - t0; });
  ok(bear > 100 && two, `a caixa viaja ${(bear / 20).toFixed(0)} s nas mãos de dois homens`); ok(Math.hypot(g.box.x - g.x, g.box.z - g.z) < 3, `fica a ${Math.hypot(g.box.x - g.x, g.box.z - g.z).toFixed(1)} m do canhão, ${end.toFixed(0)} s depois da ordem; desvio das mãos ${gap.toFixed(2)} m`);
  s.art.bombard(g, 250, 120); const f = g.fired; run(s, 90); ok(g.fired > f, "volta a atirar no lugar novo");
}
{ // caixa vazia e caixa perdida
  const s = field(3), g = s.art.guns[0]; g.box.n = 1; s.art.bombard(g, 244, 150); const crew = s.supply[0].crew; s.supply[0].crew = []; run(s, 110); const f = g.fired; ok(g.box.n === 0 && f === 2, `sem carregadores, para de atirar: ${f} tiros, "${g.status}"`); s.supply[0].crew = crew; run(s, 120); ok(g.box.n > 0 && g.fired > f, `os carregadores trazem mais: ${g.box.n} granadas, ${g.fired} tiros`);
  g.box.n = 0; g.box.st = "sem"; run(s, 120); ok((g.box.st as string) === "chao" && g.box.n > 0, "uma caixa nova chega no lugar da perdida");
}
{ // guarnição desfalcada
  for (const k of [2, 3]) { const s = field(4), g = s.art.guns[0]; for (let i = 0; i < CREW - k; i++) { g.crew[i].st = "dead"; g.crew[i].gun = null; } s.art.bombard(g, 244, 150); run(s, 150); ok(g.fired >= 1, `com ${k} homens: ${g.fired} tiros em 150 s`); }
}
process.exit(bad ? 1 : 0);
