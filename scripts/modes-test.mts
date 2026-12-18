// Fim de jogo sem reforços, Batalha Infinita, tiro em quem rasteja e cavalaria longe das valas.
import { Sim } from "../lib/sim/sim.ts";
import { HOSPITAL } from "../lib/sim/terrain.ts";
import type { Company } from "../lib/sim/types.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
const put = (s: Sim, c: Company, x: number, z: number, f: number) => { for (const m of c.men) { const a = m.x - c.cx, b = m.z - c.cz; m.x = m.px = m.gx = x + a; m.z = m.pz = m.gz = z + b; m.face = f; } c.cx = c.gx = x; c.cz = c.gz = z; c.h = f; s.order(c, "hold", x, z, { face: f }); };
const only = (seed: number, keep: number[]) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const g of s.art.guns) s.art.cease(g); for (const c of s.cos) if (!keep.includes(c.id)) for (const m of c.men) m.st = "gone"; return s; };
const what = process.argv[2] ?? "";
if (!what || what === "cav") { // o regimento troca de lado por trás e através de uma linha entrincheirada
  let near = 0, touch = 0, n = 0, arrived = 0, N = 0; for (let k = 0; k < 6; k++) for (const [ax, az, bx, bz] of [[180, 285, 350, 285], [200, 262, 330, 262], [262, 300, 262, 225]]) {
    const s = only(40 + k, [4, 5, 6, 7, 28]), c = s.cos[28], T = s.ter; for (let i = 0; i < 400; i++) { s.step(); s.events.length = 0; } put(s, c, ax, az, 1.57); s.order(c, "move", bx, bz, {}); N++;
    const foot = s.cos.slice(4, 8).flatMap((q) => q.men); let i = 0; for (; i < 2400 && (c.moving || i < 20); i++) { s.winner = -1; s.step(); s.events.length = 0; for (const m of c.men) if (m.st === "ok" && m.up) { n++; if (T.trenches.some((t) => t.kind < 2 && T.onTrench(t, m.x, m.z, 3))) near++; if (foot.some((f) => f.st === "ok" && Math.hypot(f.x - m.x, f.z - m.z) < 1.3)) touch++; } }
    if (Math.hypot(c.cx - bx, c.cz - bz) < 25) arrived++;
  }
  console.log("      cavalaria:", arrived, "de", N, "chegam;", ((100 * near) / n).toFixed(1) + "% do tempo na vala,", ((100 * touch) / n).toFixed(1) + "% encostada em infante"); ok("cavalaria chega", arrived === N); ok("quase não anda na vala", near / n < 0.06); ok("quase não esbarra na infantaria", touch / n < 0.03);
}
if (!what || what === "crawl") {
  let dead = 0, shots = 0, first = 0; for (let k = 0; k < 10; k++) { const s = only(60 + k, [0, 12]); s.mode = "treino"; const a = s.cos[0], b = s.cos[12]; a.noTrench = 1e9; put(s, a, 300, 215, Math.PI); put(s, b, 300, 175, 0); b.men.forEach((m, i) => { if (i >= 8) m.st = "gone"; else { m.st = "down"; m.crawl = true; m.bleed = 900; m.pose = 2; m.hp = 0.1; m.act = "idle"; } }); for (const m of s.men) if (m.medic && m.side) m.st = "gone"; for (let i = 0; i < 1200; i++) { s.step(); for (const e of s.events) if (e.k === "shot" && e.s.side === 0) shots++; s.events.length = 0; } dead += b.men.filter((m) => m.st === "dead").length; void first; }
  const p = dead / Math.max(1, shots); console.log("      rastejando a 40 m:", dead, "mortos de 80 com", shots, "tiros"); ok("atiram em quem rasteja", shots > 20 && dead > 0); ok("acertam pouco", p < 0.08, p.toFixed(3));
}
if (!what || what === "carry") { // ninguém flutua: ferido suspenso exige dois padioleiros vivos, e vai com a cabeça na frente
  let ghost = 0, lifted = 0, feet = 0, crawled = 0, back = 0; for (const gone of [true, false]) {
    const s = only(90, [12]), b = s.cos[12]; s.mode = "treino"; put(s, b, 300, 70, 0); for (const m of s.men) if (gone && m.medic && m.side) m.st = "gone";
    b.men.forEach((m, i) => { m.st = "down"; m.crawl = i % 2 === 0; m.bleed = 900; m.pose = 2; m.hp = 0.1; m.act = "idle"; });
    for (let i = 0; i < 3000; i++) { const was = b.men.map((m) => [m.x, m.z]); s.step(); s.events.length = 0; b.men.forEach((m, k) => { if (m.st !== "down") return; const dx = m.x - was[k][0], dz = m.z - was[k][1], v = Math.hypot(dx, dz), along = dx * Math.sin(m.face) + dz * Math.cos(m.face);
      if (m.lift > 0.05) { lifted++; const t = m.carrier; if (!t || t.a.st !== "ok" || t.b.st !== "ok") ghost++; if (m.lift > 0.6 && v > 0.08 && along > 0) feet++; } // de costas, a cabeça fica atrás do rosto
      else if (v > 0.005) { crawled++; if (!m.crawl || along < 0) back++; } }); }
  }
  ok("ninguém é carregado por padioleiro ausente", ghost === 0, ghost); ok("na padiola, a cabeça vai na frente", lifted > 500 && feet / lifted < 0.03, `${feet} de ${lifted}`); ok("quem rasteja vai de bruços e de cabeça", crawled > 500 && back === 0, `${back} de ${crawled}`);
}
if (!what || what === "end") {
  const s = new Sim(-1, 101); while (s.winner < 0 && s.t < 1500) { s.step(); s.events.length = 0; } const w = s.winner, loser = (1 - w) as 0 | 1, t0 = s.t, all = () => s.men.filter((m) => m.side === loser && !m.medic && m.st !== "dead" && m.st !== "gone" && m.st !== "sur").length; let msg = 0; const had = all();
  s.goOn(false); while (s.wiped < 0 && s.t - t0 < 2400) { s.step(); for (const e of s.events) if (e.k === "msg" && e.text.startsWith("Reforço")) msg++; s.events.length = 0; }
  ok("sem reforços depois do fim", msg === 0 && s.winner < 0); ok("a luta acaba quando um lado some", s.wiped >= 0, `venceu ${w}, destruído ${s.wiped} em ${(s.t - t0).toFixed(0)} s; o derrotado tinha ${had}, restam ${all()}`);
  const t1 = s.t; for (let i = 0; i < 1200; i++) { s.step(); s.events.length = 0; } ok("segue aberta até o jogador encerrar", s.winner < 0 && s.t > t1 + 50); s.finish(); ok("encerrar dá a vitória a quem ficou de pé", s.winner === 1 - s.wiped);
}
if (!what || what === "inf") {
  const s = new Sim(-1, 77); s.goOn(true); let ref = 0, men = 0; while (s.t < 900) { s.step(); for (const e of s.events) if (e.k === "msg" && e.text.startsWith("Reforço")) { ref++; men += parseInt(e.text.slice(9)); } s.events.length = 0; } ok("Batalha Infinita: sem vencedor e com reforços", s.winner < 0 && ref > 10, `${ref} levas, ${men} homens, efetivo ${[0, 1].map((k) => Math.round(s.strength(k as 0 | 1) * 100) + "%")}`);
  s.goOn(false); let m2 = 0; for (let i = 0; i < 1200; i++) { s.step(); for (const e of s.events) if (e.k === "msg" && e.text.startsWith("Reforço")) m2++; s.events.length = 0; } ok("dá para desligar os reforços", m2 === 0);
}
void HOSPITAL; console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
