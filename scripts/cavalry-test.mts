// Cavalaria, canhões disputados e cicatrizes.
import { Sim } from "../lib/sim/sim.ts";
import type { Company } from "../lib/sim/types.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
const only = (s: Sim, keep: Company[]) => { s.commanders.length = 0; for (const g of s.art.guns) s.art.cease(g); for (const c of s.cos) if (!keep.includes(c)) { c.n0 = 0; for (const m of c.men) m.st = "gone"; } };
const put = (s: Sim, c: Company, x: number, z: number, f: number) => { for (const m of c.men) { const a = m.x - c.cx, b = m.z - c.cz; m.x = m.px = m.gx = x + a; m.z = m.pz = m.gz = z + b; m.face = f; } c.cx = c.gx = x; c.cz = c.gz = z; c.h = f; s.order(c, "hold", x, z, { face: f }); };
const run = (s: Sim, t: number, until = () => false) => { for (let i = 0; i < t * 20 && !until(); i++) { s.winner = -1; s.step(); s.events.length = 0; } };
const down = (c: Company) => c.men.filter((m) => m.st === "dead" || m.st === "down" || m.st === "evac").length;
// carga: dispersos são arrasados; a linha firme cobra caro. Com 32 sementes a razão é 2,1, com ou sem as mentes; 8 eram poucas para medir
const charge = (form: "linha" | "atiradores") => { const N = 24; let cav = 0, foe = 0, back = 0; for (let k = 0; k < N; k++) { const s = new Sim(0, 70 + k), c = s.cos.find((q) => q.cav)!, e = s.cos[16]; only(s, [c, e]); put(s, c, 300, 250, Math.PI); put(s, e, 300, 150, 0); e.form = form; run(s, 3); s.order(c, "attack", 300, 150, { tc: e }); let was = false; run(s, 80, () => { if (c.order.k === "charge") was = true; return false; }); if (was && c.order.k !== "charge") back++; cav += down(c); foe += down(e); } return { cav: cav / N, foe: foe / N, back }; };
const L = charge("linha"), A = charge("atiradores"); ok("carga arrasa atiradores", A.foe > A.cav * 1.7, A); ok("linha firme segura a carga", L.cav > L.foe, L); ok("depois da carga, volta para se recompor", A.back + L.back >= 36);
{ // apear e montar
  const s = new Sim(0, 5), c = s.cos.find((q) => q.cav)!; only(s, [c]); put(s, c, 300, 300, Math.PI); run(s, 2); s.cav.ride(c, false); run(s, 15); const foot = s.cav.mounted(c), tied = s.cav.horses.filter((h) => h.st === "tied").length; s.cav.ride(c, true); run(s, 30); ok("apeia e monta de novo", foot === 0 && tied === 24 && s.cav.mounted(c) === 24, [foot, tied, s.cav.mounted(c)]);
  const m = c.men[5]; s.cav.hurt(m, 5); ok("cavalo morto derruba o cavaleiro", !m.up && s.cav.killed === 1); ok("todo montado tem o seu cavalo", c.men.every((q) => !q.up || (q.horse?.by === q && q.horse.st === "up")));
}
{ // canhão: bala mata só a guarnição; granada quebra ou destrói; abandonado, muda de dono
  const s = new Sim(0, 9), i = s.cos[1]; only(s, [i]); const g = s.art.guns[4]; ok("três canhões de cada lado", s.art.guns.filter((q) => !q.side).length === 3 && s.art.guns.filter((q) => q.side).length === 3);
  for (const m of g.crew) { m.st = "dead"; m.gun = null; }  run(s, 1); put(s, i, g.x, g.z + 8, Math.PI); i.gunT = g; run(s, 12); ok("infantaria toma o canhão do inimigo", g.side === 0 && s.art.alive(g) === 5, [g.side, s.art.alive(g)]); s.art.release(g); run(s, 1); ok("infantes voltam à companhia", s.art.hands(g) === 0 && i.active === 24);
  const o = s.art.guns[0]; for (const m of o.crew) { m.st = "dead"; m.gun = null; } run(s, 60); ok("sem gente, fica inteiro, parado e à espera", !o.wreck && s.art.hands(o) === 0 && o.status === "Abandonado", o.status); const n = s.art.recruit(o); run(s, 120); ok("serventes recrutados chegam", n === 5 && s.art.alive(o) === 5, [n, s.art.alive(o)]);
  let w = 0, f = 0; for (let k = 0; k < 60; k++) { const z = new Sim(0, k), q = z.art.guns[1]; z.art.hurt(q, 1.2); if (q.wreck) w++; else if (q.fix) f++; } ok("um estouro a 1,2 m quebra a roda, raramente destrói", f > 15 && w < 15, [f, w]);
}
{ // cicatrizes: quem volta do hospital vem enfaixado; reforço novo, não
  let vet = 0, wrong = 0, mark = 0; for (let k = 0; k < 2; k++) { const s = new Sim(-1, 20 + k); while (s.t < 900 && s.winner < 0) { s.step(); s.events.length = 0; } for (const m of s.men) if (m.tours) { vet++; if (m.scar) mark++; } else if (m.scar && m.st === "ok") wrong++; /* tratado num posto, já traz a faixa antes da alta */ } ok("recuperados trazem faixa", vet > 5 && mark === vet && !wrong, [vet, mark, wrong]);
}
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
