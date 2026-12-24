// Vida na trincheira: a tropa se ajeita com o tempo, convive, e dorme sem atravessar o relevo.
import { Sim } from "../lib/sim/sim.ts";
import { due } from "../lib/sim/homes.ts";
import type { Company } from "../lib/sim/types.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
const camp = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; for (const g of s.art.guns) s.art.cease(g); for (const m of s.men) if (m.side) m.st = "gone"; const c = s.cos[0], t = s.ter.addTrench(0, 200, 285, Math.PI, 24, 1); for (const q of t.st) s.ter.digStation(q, 1); s.order(c, "hold", 200, 285, { face: Math.PI }); return { s, c, t }; };
const run = (s: Sim, sec: number, f?: () => void) => { for (let i = 0; i < sec * 20; i++) { s.step(); s.events.length = 0; f?.(); } };
const { s, c, t } = camp(3); let social = 0, worker = 0; const mine = () => s.homes.items.filter((o) => o.t === t && !o.com); run(s, 60); const early = mine().length; const cnt = () => { if (c.men.some((m) => m.act === "sit")) social++; if (c.men.some((m) => m.off?.k === "obra")) worker++; }; run(s, 240, cnt); const mid = s.homes.items.filter((o) => o.t === t && o.p >= 1).length; run(s, 800, cnt); const L = mine(), done = L.filter((o) => o.p >= 1).length;
ok("ocupa a vala", c.trench === t); ok("cresce com o tempo", early <= 1 && mid >= 2 && done > 2, [early, mid, done]); ok("sem saturar", L.length <= 10, L.map((o) => o.k).join(" ")); ok("alguém faz cada peça", worker > 0, worker); ok("convivem", social > 200, (social / 20).toFixed(0) + " s");
ok("peças não se sobrepõem", !L.some((a) => L.some((b) => a !== b && !["toldo", "esteira"].includes(a.k) && Math.hypot(a.x - b.x, a.z - b.z) < a.solid + b.solid + 0.3)));
{ const sig = new Set<string>(); for (let k = 0; k < 6; k++) { const q = s.ter.addTrench(0, 60 + k * 30, 380, Math.PI, 24, 1); sig.add(s.homes.home(q).plan.join()); s.homes.all.delete(q); s.ter.remove(q); } ok("cada vala é de um jeito", sig.size >= 5, sig.size); }
{ // sono
  for (const m of c.men) { m.sleep = 0.2; m.off = null; if (m.act === "sleep") m.act = "idle"; } c.watch = "todos"; let sit = 0, lie = 0, rough = 0, n = 0, over = 0, perp = 0; const seen = new Set<number>();
  run(s, 60, () => { for (const m of c.men) if (m.act === "sleep" && !seen.has(m.id) && s.ter.onTrench(t, m.x, m.z, 5)) { seen.add(m.id); n++; const o = m.off!; if ((o.h ?? 0) >= 0) sit++; else { lie++; rough = Math.max(rough, s.homes.rough(m.x, m.z, m.face)); if (Math.abs(Math.sin(m.face)) < 0.7 && s.ter.onTrench(t, m.x, m.z, 1.9)) perp++; } } });
  const Z = c.men.filter((m) => m.act === "sleep"); for (const a of Z) for (const b of Z) if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 0.35) over++; ok("dormem sentados e deitados", sit > 2 && lie > 0, { sit, lie, n }); ok("deitado respeita o relevo", rough < 0.45, rough.toFixed(2)); ok("ninguém deita atravessado na vala", !perp, perp); ok("ninguém dorme em cima do outro", over === 0, over);
}
{ const o = mine()[0], n = s.homes.items.length; s.homes.blast(o.x, o.z, 2); ok("estouro destrói o que está perto", s.homes.items.length < n && !s.homes.items.includes(o)); s.ter.remove(t); run(s, 2); ok("vala desfeita leva tudo", !mine().length); void due; void (c as Company); }
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
