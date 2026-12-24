// Peças das trincheiras sob canhão e fogo: despedaçam, ardem, viram carvão, desabam e a tropa refaz.
import * as THREE from "three";
import { Shards, type Part } from "../lib/render/shards.ts";
import { Sim } from "../lib/sim/sim.ts";
import { PIECES, STUFF, type Item, type Piece } from "../lib/sim/homes.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
const camp = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; s.dayOn = false; s.hour = 10; for (const g of s.art.guns) s.art.cease(g); for (const m of s.men) if (m.side) m.st = "gone"; const c = s.cos[0], t = s.ter.addTrench(0, 200, 285, Math.PI, 26, 1); for (const q of t.st) s.ter.digStation(q, 1); s.order(c, "hold", 200, 285, { face: Math.PI }); s.wild.fuel.fill(0); return { s, c, t }; };
let smash = 0, chips = 0; const run = (s: Sim, sec: number, f?: () => void) => { for (let i = 0; i < sec * 20; i++) { s.step(); for (const e of s.events) if (e.k === "smash") { if (e.all) smash++; else chips++; } s.events.length = 0; f?.(); } };
const built = (seed: number, plan: Piece[]) => { const w = camp(seed), h = w.s.homes.home(w.t); h.plan = plan; h.age = 5000; for (const q of h.salas) q.vez = 3; /* só os móveis soltos */ const t0 = w.s.t; while (w.s.t - t0 < 900 && h.L.filter((o) => o.p >= 1).length < plan.length) run(w.s, 5); return { ...w, h }; };
{ // tiro direto
  const { s, h } = built(3, ["mesa", "toldo", "poste", "lenha", "barraca"]); console.log("      construídas:", h.L.map((o) => o.k).join(" ")); const g = s.art.guns.find((q) => q.side)!; let hit = 0, n = 0;
  for (const o of [...h.L]) { if (!h.L.includes(o)) continue; n++; const q = STUFF[o.k], y0 = o.k === "toldo" ? s.ter.base[s.ter.idx(o.x, o.z)] : s.ter.at(o.x, o.z), y = y0 + (q.lo + q.hi) / 2, by = g.crew[0]; s.art.shells.push({ id: 9000 + n, x: o.x, y: y + 0.35, z: o.z - 12, px: o.x, py: y, pz: o.z - 12, vx: 0, vy: -2, vz: 100, gun: g, by, t: 0.3, fuse: 99, skips: 0 }); run(s, 0.4); if (!h.L.includes(o)) hit++; }
  ok("granada despedaça a peça que acerta", hit === n && n >= 2, `${hit}/${n}, ${smash} em pedaços, ${chips} avariadas`);
  const own = s.art.guns.find((q) => !q.side)!, o = h.L[0]; if (o) ok("o canhão amigo atira por cima", !s.homes.struck(o.x, s.ter.at(o.x, o.z) + 0.2, o.z, own.side) && !!s.homes.struck(o.x, s.ter.at(o.x, o.z) + STUFF[o.k].lo + 0.1, o.z, 1));
}
{ // estouro ao lado, e outro em cima
  const { s, h } = built(5, ["mesa", "banco", "poste", "cadeira"]), o = h.L.find((q) => q.k === "mesa")!; smash = chips = 0; s.homes.blast(o.x + 3.6, o.z, 1.2); const hp = o.hp; ok("estouro ao lado avaria sem derrubar", h.L.includes(o) && hp < 1, hp.toFixed(2)); s.homes.blast(o.x, o.z, 2); run(s, 0.1); ok("estouro em cima despedaça", !h.L.includes(o) && smash > 0, smash);
  const n = h.L.length; h.age = 5000; for (const q of h.L) if (q.fire) q.fire = 1; run(s, 420); ok("a tropa refaz, sem passar do plano", h.L.length <= 4 && s.homes.items.filter((q) => q.t === h.t && q.p >= 1 && !q.char).length >= n, h.L.map((q) => q.k + (q.char ? "*" : "")).join(" "));
}
{ // incêndio
  const { s, c, h } = built(7, ["toldo", "esteira", "barraca", "lenha"]); for (const m of c.men) { m.sleep = 0.2; m.off = null; } c.watch = "todos"; run(s, 40); const o = h.L.find((q) => q.k === "toldo" || q.k === "barraca")!; const inside = () => c.men.filter((m) => m.st === "ok" && Math.hypot(m.x - o.x, m.z - o.z) < 0.9).length, was = inside(); ok("pega fogo", s.homes.light(o), o.k); const t0 = s.t; let coal = 0, fell = 0, left = 0, peak = 0; const seen: number[] = [];
  run(s, 260, () => { if (!coal && o.char >= 1) coal = s.t - t0; if (!fell && !h.L.includes(o)) fell = s.t - t0; if (s.t - t0 > 6 && s.t - t0 < 25) left = Math.max(left, inside()); peak = Math.max(peak, h.L.filter((q) => q.fire > 0).length); if (!seen.length || s.t - t0 > seen.length * 10) seen.push(+o.char.toFixed(2)); });
  ok("vira carvão e depois desaba", coal > 15 && fell > coal + 30, `carvão em ${coal.toFixed(0)} s, desabou em ${fell.toFixed(0)} s`); ok("quem estava dentro sai", left <= Math.max(0, was - 1) || left === 0, `${was} → ${left}`); ok("ninguém morre à toa no fogo", c.men.filter((m) => m.st !== "ok").length <= 1, c.men.filter((m) => m.st !== "ok").length); console.log("      ao mesmo tempo em chamas:", peak, "| peças queimadas:", s.homes.burned);
  ok("pedra e ferro não queimam", !s.homes.light({ ...o, k: "fogueira", char: 0, fire: 0 } as Item));
}
{ // fogo do mato alcança a peça
  const { s, h } = built(9, ["barraca", "varal", "mesa"]), o = h.L[0]; s.wild.fuel.fill(1); for (let x = -8; x <= 8; x += 2) s.wild.ignite(o.x + x, o.z + 4, true); run(s, 45); ok("fogo do mato passa para as peças", h.L.some((q) => q.char > 0) || !h.L.includes(o), h.L.map((q) => q.k + ":" + q.char.toFixed(1)).join(" "));
}
{ // pedaços
  const s = new Sim(0, 2), S = new Shards(s.ter), id = new THREE.Quaternion(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), up = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2), W = new THREE.Color(0.4, 0.3, 0.2);
  const parts: Part[] = [{ s: 0, m: 0, c: W, p: V(0, 0.72, 0), q: id, d: V(1.15, 0.05, 0.72) }, ...[-0.5, 0.5].flatMap((x) => [-0.3, 0.3].map((z): Part => ({ s: 1, m: 0, c: W, p: V(x, 0.36, z), q: up, d: V(0.8, 0.06, 0.06) }))), { s: 2, m: 1, c: W, p: V(0, 1.6, 0), q: id, d: V(3, 0.05, 2.2) }, { s: 3, m: 2, c: W, p: V(0, 0.9, 0), q: id, d: V(0.2, 0.2, 0.2) }];
  const B = (x: number, z: number, force: number, char = 0) => S.burst(parts, { x, y: s.ter.at(x, z), z, f: 1, k: 1, look: 0.5, dx: 1, dz: 0, force, char, fire: false }); B(200, 300, 0.9); const n = S.count, spread = () => { type T = { bits: ({ p: THREE.Vector3; still: boolean; d: THREE.Vector3 } | undefined)[][] }; return (S as unknown as T).bits.flat().filter(Boolean) as { p: THREE.Vector3; still: boolean; d: THREE.Vector3 }[]; };
  let t = 0; while (S.flying && t < 12) { S.update(1 / 60); t += 1 / 60; } const L = spread(), far = Math.max(...L.map((b) => Math.hypot(b.p.x - 200, b.p.z - 300))), off = Math.max(...L.map((b) => Math.abs(b.p.y - s.ter.at(b.p.x, b.p.z)))); ok("uma peça vira muitos pedaços", n > 20, n); ok("todos param no chão", !S.flying && off < 0.25, `${t.toFixed(1)} s, até ${(off * 100).toFixed(0)} cm do chão`); ok("o golpe espalha", far > 2 && far < 25, far.toFixed(1) + " m");
  const a = S.count; B(260, 300, 0); while (S.flying) S.update(1 / 60); const D = spread().filter((b) => Math.abs(b.p.x - 260) < 10); ok("sem golpe, só desaba no lugar", D.length > 5 && Math.max(...D.map((b) => Math.hypot(b.p.x - 260, b.p.z - 300))) < 3.2 && S.count > a, Math.max(...D.map((b) => Math.hypot(b.p.x - 260, b.p.z - 300))).toFixed(1) + " m");
  S.toss(260, 300, 4); ok("outro estouro joga os destroços de novo", S.flying > 5, S.flying); for (let k = 0; k < 60; k++) B(150 + k * 3, 300, 0.8); const f = S.flying, t0 = performance.now(); for (let k = 0; k < 60; k++) S.update(1 / 60); ok("custa pouco", (performance.now() - t0) / 60 < 6, `${f} pedaços no ar: ${((performance.now() - t0) / 60).toFixed(2)} ms por quadro`); ok("lotação limitada", S.count <= 3200, S.count);
}
void PIECES; console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
