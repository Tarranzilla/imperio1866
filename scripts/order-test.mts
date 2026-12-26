// Prisioneiros no cercado; quem chega a um lugar ocupado não tira quem já estava.
import { Sim } from "../lib/sim/sim.ts";
import { YARD } from "../lib/sim/prison.ts";
import { PEN } from "../lib/sim/terrain.ts";
import type { Company } from "../lib/sim/types.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
const peace = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; s.living = false; for (const g of s.art.guns) s.art.cease(g); for (const m of s.men) if (m.side) m.st = "gone"; for (const c of s.cos) c.watch = "vigilia"; return s; };
const run = (s: Sim, sec: number, f?: () => void) => { for (let i = 0; i < sec * 20; i++) { s.step(); s.events.length = 0; f?.(); } };
const put = (s: Sim, c: Company, x: number, z: number, f: number) => { for (const m of c.men) { const a = m.x - c.cx, b = m.z - c.cz; m.x = m.px = m.gx = x + a; m.z = m.pz = m.gz = z + b; } c.cx = c.gx = x; c.cz = c.gz = z; c.h = f; c.trench = null; c.noTrench = 1e9; s.order(c, "hold", x, z, { face: f }); };
const what = process.argv[2] ?? "", on = (k: string) => !what || what === k;
const still = (c: Company) => { const p = new Map(c.men.map((m) => [m, [m.x, m.z]])); return () => Math.max(...c.men.filter((m) => m.st === "ok").map((m) => Math.hypot(m.x - p.get(m)![0], m.z - p.get(m)![1]))); };
if (on("presos")) {
  const s = peace(7), L = s.cos[12].men.slice(0, 18); L.forEach((m, i) => Object.assign(m, { st: "sur", x: 250 + i, z: 190, px: 250 + i, pz: 190, gx: 250 + i, gz: 190 })); const P = PEN[0];
  run(s, 30); const moved = L.filter((m) => Math.hypot(m.x - 250 - L.indexOf(m), m.z - 190) > 20).length; ok("rendidos saem andando para a retaguarda inimiga", moved === L.length, `${moved} de ${L.length}`); ok("sem armas e sem atirar", L.every((m) => !m.target && !m.foe && !m.gun));
  run(s, 300); const inn = L.filter((m) => Math.abs(m.x - P.x) < YARD.w / 2 && Math.abs(m.z - P.z) < YARD.d / 2), sat = inn.filter((m) => m.act === "rest" && m.v === 0); let close = 9; for (const a of inn) for (const b of inn) if (a !== b) close = Math.min(close, Math.hypot(a.x - b.x, a.z - b.z));
  ok("todos dentro do cercado e sentados", sat.length === L.length, `${inn.length} dentro, ${sat.length} sentados; ${s.prison[0].inside} na conta`); ok("cada um no seu lugar", close > 0.8, close.toFixed(2)); const x0 = L.map((m) => m.x); run(s, 20); ok("ficam parados", L.every((m, i) => m.x === x0[i]));
  const k = new Sim(0, 8); k.commanders.length = 0; const cav = k.cos.find((c) => c.cav)!, r = cav.men[3]; r.st = "sur"; run(k, 2); ok("cavaleiro rendido desce do cavalo", !r.up && !r.horse);
}
if (on("campo")) { // companhia parada em campo aberto; outra recebe ordem de ir para o mesmo lugar
  const s = peace(9), a = s.cos[0], b = s.cos[1]; put(s, a, 260, 250, Math.PI); put(s, b, 300, 290, Math.PI); run(s, 60); const d = still(a);
  s.order(b, "move", 261, 251, { face: Math.PI }); let worst = 0, mix = 0, n = 0; run(s, 70, () => { worst = Math.max(worst, d()); if (s.t % 1 < 0.05) for (const m of b.men) if (m.st === "ok") { n++; if (a.men.some((q) => q.st === "ok" && Math.hypot(q.x - m.x, q.z - m.z) < 0.75)) mix++; } });
  ok("quem estava não sai do lugar", worst < 1.2, `${worst.toFixed(2)} m`); ok("quem chega para ao lado ou atrás, sem misturar", mix < n * 0.05 && !b.moving, `${mix} de ${n}; ${b.cx | 0},${b.cz | 0} (${Math.round(Math.hypot(b.cx - 260, b.cz - 250))} m do ponto)`);
}
if (on("vala")) { // trincheira ocupada recebe outra companhia
  const s = peace(4), a = s.cos[4], b = s.cos[5], t = s.ter.trenches.find((q) => q.kind === 0 && s.ter.done(q) >= 1 && Math.hypot(q.b.x - q.a.x, q.b.z - q.a.z) > 20)!, m = t.st[t.st.length >> 1];
  put(s, a, m.x, m.z - Math.cos(t.face) * 30, t.face); s.assign(t, 0, [a]); run(s, 60); put(s, b, m.x + 30, m.z - Math.cos(t.face) * 40, t.face); run(s, 5); const d = still(a), aIn = a.men.filter((q) => q.st === "ok" && s.ter.onTrench(t, q.x, q.z)).length;
  s.assign(t, 0, [b], true); let worst = 0; run(s, 80, () => { worst = Math.max(worst, d()); });
  const inA = a.men.filter((q) => q.st === "ok" && s.ter.onTrench(t, q.x, q.z)).length, inB = b.men.filter((q) => q.st === "ok" && s.ter.onTrench(t, q.x, q.z)).length; let close = 9; const L = [...a.men, ...b.men].filter((q) => q.st === "ok" && s.ter.onTrench(t, q.x, q.z)); for (const p of L) for (const q of L) if (p !== q) close = Math.min(close, Math.hypot(p.x - q.x, p.z - q.z));
  ok("a guarnição fica na vala, no parapeito, quase no mesmo lugar", a.trench === t && inA >= aIn - 1 && worst < 2.2, `${inA} de ${aIn} na vala, maior desvio ${worst.toFixed(2)} m`); ok("a outra forma a segunda fileira", b.trench === t && inB >= 10, `${inB} de ${b.active} na vala (${Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z).toFixed(0)} m de vala)`); ok("ninguém em cima de ninguém", close > 0.45, close.toFixed(2));
  s.order(b, "hold", b.cx, b.cz, {}); run(s, 10); ok("parar não tira a companhia da vala", b.trench === t);
  s.assign(t, 0, [b]); run(s, 20); ok("entregar a obra continua tirando quem estava", b.trench === t && a.trench !== t);
}
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
