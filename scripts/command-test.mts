// Comando: sucessão do capitão, aviso antes da debandada, reagrupar, ordens em fila.
import { Sim, LEAD } from "../lib/sim/sim.ts";
let bad = 0; const ok = (v: boolean, t: string) => { if (!v) bad++; console.log(v ? "ok   " : "FALHA", t); };
const alone = (seed: number, keep: number[]) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; for (const c of s.cos) if (!keep.includes(c.id)) { c.n0 = 0; for (const m of c.men) m.st = "gone"; } return s; };
const run = (s: Sim, t: number, f?: () => boolean | void) => { const e = s.t + t; while (s.t < e && s.winner < 0) { s.step(); s.events.length = 0; if (f?.()) break; } };
const place = (s: Sim, id: number, x: number, z: number, face: number) => { const c = s.cos[id]; for (const m of c.men) { m.x = m.px = x + (m.id % 12) * 1.2 - 7; m.z = m.pz = z + (m.id % 2); } c.gx = c.cx = x; c.gz = c.cz = z; s.order(c, "hold", x, z, { face }); return c; };

{ // sucessão
  const s = alone(1, [4, 16]), c = place(s, 4, 250, 200, Math.PI), cap = c.men[0]; run(s, 2); cap.st = "evac"; cap.x = cap.px = 250; cap.z = cap.pz = 330; const t0 = s.t; run(s, 60, () => !!c.cap && c.cap !== cap); const sub = c.cap!;
  ok(!!sub && Math.abs(s.t - t0 - LEAD.wait) < 3, `capitão cai: sargento assume em ${(s.t - t0).toFixed(0)} s`);
  s.discharge(cap); const two = c.men.filter((m) => m.st === "ok" && m.rank === 1).length; ok(two === 1 && c.cap === sub, "capitão sai do hospital: o sargento segue no comando até ele chegar");
  run(s, 200, () => c.cap === cap); ok(c.cap === cap && sub.rank === 0 && c.men.filter((m) => m.rank === 1 && m.st === "ok").length === 1, `capitão de volta ao posto em ${(s.t - t0).toFixed(0)} s`);
}
{ // reagrupar x deixar fugir
  const go = (call: boolean) => { let back = 0, n = 0, gone = 0, when = 0; for (let g = 0; g < 8; g++) { const s = alone(40 + g, [4, 16]), c = place(s, 4, 250, 200, Math.PI); s.cos[16].n0 = 1; for (const m of s.cos[16].men.slice(1)) m.st = "gone"; run(s, 3);
    if (!call) { c.rallyN = 1e9; } const L = c.men.slice(1, 13); L.forEach((m, i) => { m.st = "rout"; m.mor = 5; m.z += 10 + i * 3; }); if (call) s.rally(c); const t0 = s.t; run(s, 120, () => L.every((m) => m.st !== "rout" && (m.st !== "ok" || !m.away) && Math.hypot(m.x - c.cx, m.z - c.cz) < 25)); when += s.t - t0; back += L.filter((m) => m.st === "ok").length; gone += L.filter((m) => m.st === "gone").length; n += L.length; } return { back: back / n, when: when / 8, gone }; };
  const a = go(true), b = go(false); ok(a.back > 0.95 && a.when < b.when, `reagrupar: ${(a.back * 100).toFixed(0)}% de volta em ${a.when.toFixed(0)} s; sem a chamada, ${(b.back * 100).toFixed(0)}% em ${b.when.toFixed(0)} s`);
  const s = alone(9, [4, 16]), c = place(s, 4, 250, 176, Math.PI); place(s, 16, 250, 152, 0); run(s, 2); ok(s.rally(c) !== "", `inimigo colado impede: "${s.rally(c)}"`);
}
{ // companhia vizinha recolhe os fugitivos de outra que perdeu o capitão
  const s = alone(11, [4, 5, 16]), c = place(s, 4, 250, 200, Math.PI), q = place(s, 5, 250, 240, Math.PI); s.cos[16].n0 = 1; for (const m of s.cos[16].men.slice(1)) m.st = "gone"; run(s, 2); c.men[0].st = "dead"; c.rallyN = 1e9; const L = c.men.slice(1, 9); L.forEach((m, i) => { m.st = "rout"; m.mor = 5; m.x = 230 + i * 4; m.z = 215; }); run(s, 1.5); const n = s.strays(q), no = s.rally(q), t0 = s.t; run(s, 60, () => L.every((m) => m.st === "ok"));
  ok(n === 8 && L.every((m) => m.st === "ok") && (no === "" || q.rallyT > t0), `companhia vizinha chama ${n} fugitivos de outra: ${L.filter((m) => m.st === "ok").length} voltam em ${(s.t - t0).toFixed(0)} s`);
}
{ // fila
  const s = alone(3, [4, 16]), c = place(s, 4, 250, 230, Math.PI), P = [[290, 235], [300, 270], [250, 290]]; s.cos[16].n0 = 1; for (const m of s.cos[16].men.slice(1)) m.st = "gone"; run(s, 1); const near = P.map(() => 1e9), when = P.map(() => 0);
  P.forEach(([x, z]) => s.after("move", () => s.order(c, "move", x, z))); ok(c.queue.length === 2, `parada, a primeira ordem começa na hora e ${c.queue.length} esperam`);
  run(s, 300, () => { P.forEach(([x, z], i) => { const d = Math.hypot(c.cx - x, c.cz - z); if (d < near[i]) near[i] = d; if (d < 8 && !when[i]) when[i] = s.t; }); return !c.queue.length && !c.moving; });
  ok(near.every((d) => d < 8) && when[0] < when[1] && when[1] < when[2], `três destinos na ordem: passou a ${near.map((d) => d.toFixed(1)).join(", ")} m deles, aos ${when.map((t) => t.toFixed(0)).join(", ")} s`);
}
{ // batalhão inteiro em fila, com ataque no fim
  const s = alone(4, [4, 5, 6, 7, 20, 21]), b = s.bats[1]; run(s, 1); s.orderBat(b, "move", 250, 250); s.after("attack", () => s.orderBat(b, "attack", 250, 120)); const roles = b.co.map((c) => c.queue[0]?.o.role); ok(b.task === "move" && roles.includes("flanco") && roles.includes("reserva"), `batalhão: ataque guardado com papéis ${roles.join(", ")}`);
  run(s, 240, () => b.co.every((c) => !c.queue.length)); ok(b.task === "attack" && b.co.filter((c) => c.order.k !== "hold").length >= 2, `ataque começa depois da marcha, aos ${s.t.toFixed(0)} s: ${b.co.map((c) => c.status).join(", ")}`);
}
{ // aviso antes da fuga, em batalhas completas
  let n = 0, early = 0, lead = 0, sub = 0, back = 0, calls = 0, warn = 0; for (let g = 0; g < 4; g++) { const s = new Sim(-1, 70 + g), since = new Map<number, number>(), hit = new Set<number>(), was = new Map<number, string>(), rt = new Map<number, number>();
    while (s.winner < 0 && s.t < 900) { s.step(); for (const e of s.events) if (e.k === "msg") { if (e.text.includes("sargento assume")) sub++; if (e.text.includes("reúne")) calls++; if (e.text.includes("vacila:")) warn++; } s.events.length = 0;
      for (const c of s.cos) { if (c.shaky && !since.has(c.id)) since.set(c.id, s.t); if (!c.shaky && c.routing === 0 && !hit.has(c.id)) since.delete(c.id); if (c.routing >= 3 && !hit.has(c.id)) { hit.add(c.id); n++; const t = since.get(c.id); if (t !== undefined && s.t - t > 0.9) { early++; lead += s.t - t; } } }
      for (const m of s.men) if (!m.medic) { if (was.get(m.id) === "rout" && m.st === "ok") back++; if (was.get(m.id) !== "rout" && m.st === "rout") rt.set(m.id, s.t); was.set(m.id, m.st); } } }
  ok(n === 0 || early / n > 0.7, `aviso antes de 3 ou mais fugirem: ${early} de ${n} companhias, ${(lead / Math.max(1, early)).toFixed(0)} s antes; em 4 batalhas, ${warn} avisos, ${sub} sucessões, ${calls} chamadas, ${back} homens voltaram à luta`);
}
{ // ninguém some: no combate sem fim, todo morto substituído deixa o corpo e segue na conta; morto nunca volta pelo hospital
  const s = new Sim(-1, 300), st = new Map<number, string>(); let died = 0, bodies = 0, heal = 0, odd = 0; s.goOn();
  while (s.t < 500) { s.step(); const b = new Set<number>(); for (const e of s.events) if (e.k === "body") { b.add(e.id); if (!s.men[e.id].medic) bodies++; } s.events.length = 0;
    for (const m of s.men) if (!m.medic) { const w = st.get(m.id) ?? "ok"; if (w !== m.st) { if (m.st === "dead") died++; if (w === "evac" && m.st === "ok") heal++; if (w === "dead" && !b.has(m.id)) odd++; st.set(m.id, m.st); } } }
  const c = s.counts(0).dead + s.counts(1).dead; ok(c === died && odd === 0 && bodies === s.fallen[0] + s.fallen[1] && bodies > 0, `500 s sem fim: ${died} mortos, ${c} na conta, ${bodies} corpos guardados, ${heal} altas, ${odd} mortos que voltaram`);
}
process.exitCode = bad ? 1 : 0;
