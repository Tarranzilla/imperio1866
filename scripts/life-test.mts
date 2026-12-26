// Sono, comida, cozinhas, barracas, dia e noite, área de fogo e canhão tomado.
import { Sim } from "../lib/sim/sim.ts";
import { daylight } from "../lib/sim/camp.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
const peace = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; for (const g of s.art.guns) s.art.cease(g); for (const m of s.men) if (m.side) m.st = "gone"; return s; };
const run = (s: Sim, sec: number, f?: () => void) => { for (let i = 0; i < sec * 20; i++) { s.step(); s.events.length = 0; f?.(); } };
const what = process.argv[2] ?? "", on = (k: string) => !what || what === k;
if (on("dia")) {
  const s = peace(1); run(s, 60); ok("uma hora de jogo por minuto", Math.abs(s.hour - 12.9167) < 0.02, s.hour.toFixed(2)); ok("de noite escurece", daylight(12) === 1 && daylight(23) === 0 && daylight(3) === 0); s.hour = 0; ok("à noite se vê menos", s.sight < 0.4, s.sight);
}
if (on("sono")) { // um dia inteiro em paz: todos comem, todos dormem, ninguém cai de sono
  const s = peace(2), c = s.camp[0]; let over = 0, tent = 0, ground = 0, trench = 0, least = 1, away = 0, minA = 1; run(s, 1440, () => { if (Math.round(s.t * 20) % 40) return; const u = new Map<number, number>(); let n = 0, off = 0; for (const m of s.men) if (m.side === 0 && !m.medic && m.st === "ok") { n++; if (m.off) off++; least = Math.min(least, m.sleep); minA = Math.min(minA, m.food); if (m.off?.k === "dormir" && m.off.st === "on") { if (m.off.bed < 0) trench++; else if (m.off.bed < c.tents.length * 4) { tent++; u.set(m.off.bed >> 2, (u.get(m.off.bed >> 2) ?? 0) + 1); } else ground++; } } over = Math.max(over, ...u.values(), 0); away = Math.max(away, off / n); });
  const L = s.men.filter((m) => m.side === 0 && !m.medic && m.st === "ok"), av = (f: (m: (typeof L)[0]) => number) => (L.reduce((a, m) => a + f(m), 0) / L.length).toFixed(2);
  console.log("      os piores:", L.sort((a, b) => Math.min(a.sleep, a.food) - Math.min(b.sleep, b.food)).slice(0, 8).map((m) => [m.c.b.short, m.c.name, m.rank, m.sleep.toFixed(2), m.food.toFixed(2), m.up ? "montado" : "", m.away ? "fora" : "", m.off?.k ?? "-", m.x | 0, m.z | 0].join(" ")).join(" | "));
  console.log("      24 h:", c.tents.length, "barracas;", c.slept, "sonos completos;", c.served, "refeições; médias sono", av((m) => m.sleep), "comida", av((m) => m.food), "| barraca/chão/posto", tent, ground, trench, "| mais gente fora ao mesmo tempo", away.toFixed(2));
  ok("todos dormem", c.slept >= L.length * 0.85, `${c.slept} de ${L.length}`); ok("todos comem", c.served >= L.length); ok("no máximo 4 por barraca", over === 4, over); ok("ninguém desmaia em paz", c.dropped === 0, `${c.dropped}; mínimo de sono ${least.toFixed(2)}, de comida ${minA.toFixed(2)}`); ok("sempre fica gente no posto", away < 0.75, away.toFixed(2));
}
if (on("cheio")) { // todos ao mesmo tempo: as barracas enchem e o resto dorme ao lado
  const s = peace(3), c = s.camp[0]; for (const m of s.men) if (m.side === 0) m.sleep = 0.2; for (const q of s.cos) if (q.side === 0) q.watch = "todos"; run(s, 200); const L = s.men.filter((m) => m.off?.k === "dormir" && m.off.st === "on"), t = L.filter((m) => m.off!.bed >= 0 && m.off!.bed < c.tents.length * 4).length, g = L.filter((m) => m.off!.bed >= c.tents.length * 4).length; ok("barracas cheias, o resto no chão ao lado", t > c.tents.length * 4 * 0.9 && g > 40, `${t} de ${c.tents.length * 4} vagas, ${g} no chão`);
  const q = s.cos[0]; q.watch = "vigilia"; s.order(q, "move", 200, 250, {}); run(s, 60); ok("ordem acorda a companhia", q.men.filter((m) => m.off).length === 0 && Math.hypot(q.cx - 200, q.cz - 250) < 30, `${q.cx | 0},${q.cz | 0}`);
}
if (on("perigo")) { // inimigo perto: ninguém dorme na linha; poucos de cada vez vão dormir atrás dela
  const s = new Sim(0, 4); s.commanders.length = 0; s.mode = "treino"; for (const g of s.art.guns) s.art.cease(g); for (const m of s.men) if (m.side && m.c.id !== 12) m.st = "gone"; const a = s.cos[4], b = s.cos[12]; for (const q of s.cos) if (q.side === 0 && q !== a) for (const m of q.men) m.st = "gone";
  const t = s.ter.trenches[1]; s.order(a, "hold", 248, 263, { face: Math.PI }); run(s, 60); for (const m of b.men) { m.ammo = 0; const x = 248 + (m.id % 10) * 2 - 10, z = 178; Object.assign(m, { x, z, px: x, pz: z, gx: x, gz: z }); } b.cx = b.gx = 248; b.cz = b.gz = 178; b.noTrench = 1e9; s.order(b, "hold", 248, 178, { face: 0 }); a.fire = "salva"; for (const m of a.men) m.sleep = 0.2;
  let atras = 0, linha = 0; run(s, 40); run(s, 120, () => { for (const m of b.men) m.spotT = s.t; for (const m of a.men) if (m.off?.k === "dormir") { if (m.act !== "sleep") continue; if (b.men.some((e) => Math.hypot(e.x - m.x, e.z - m.z) < 110)) linha++; else atras++; } }); ok("com inimigo perto dormem atrás, e ninguém na linha", atras > 0 && linha === 0, `${atras} / ${linha}, inimigo a ${a.cd | 0} m, ${!!a.trench && t.id >= 0}`); ok("a maioria vigia", a.asleep <= a.active * 0.3, `${a.asleep} de ${a.active}`);
}
if (on("queda")) { const s = peace(5), c = s.cos[0]; c.watch = "vigilia"; for (const m of c.men) { m.sleep = 0.05; m.food = 1; } let top = 0; run(s, 70, () => { top = Math.max(top, c.asleep); }); ok("comer não substitui dormir: sem sono, caem", top > 12, top); }
if (on("canhao")) {
  const s = peace(6), g = s.art.guns[0]; s.art.cover(g, 300, 150, 20); const P: [number, number][] = []; for (let i = 0; i < 6000; i++) { s.step(); for (const e of s.events) if (e.k === "boom" || e.k === "dud") P.push([e.x, e.z]); s.events.length = 0; } const near = P.filter(([x, z]) => Math.hypot(x - 300, z - 150) < 45).length; ok("bate a área marcada", P.length >= 6 && near >= P.length * 0.7, `${near} de ${P.length}`); ok("espalha os tiros pela área", new Set(P.map(([x, z]) => `${(x / 5) | 0},${(z / 5) | 0}`)).size > 3);
  const e = s.art.guns.find((q) => q.side === 1)!, c = s.cos[0]; for (const m of e.crew) m.gun = null; for (const m of c.men) { m.x = m.px = e.x + 5 + (m.id % 6); m.z = m.pz = e.z + 8; } c.cx = c.gx = e.x + 8; c.cz = c.gz = e.z + 8; c.trench = null; s.order(c, "hold", e.x + 8, e.z + 8, {}); c.gunT = e; run(s, 30); ok("canhão inimigo vazio passa a ser nosso", e.side === 0 && s.art.alive(e) === 5, `lado ${e.side}, ${s.art.alive(e)} serventes`);
  for (const m of e.crew) if (m.st === "ok" && m.gun === e) { m.st = "dead"; m.gun = null; } const n = s.art.recruit(e); ok("e aceita serventes recrutados", n === 5, n);
}
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
