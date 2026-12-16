// A mesma companhia, no mesmo lugar, sob o fogo de duas a 60 m: campo aberto x vala x vala com sacos. Só tiro, sem assalto.
import { Sim } from "../lib/sim/sim.ts";
const N = 8, loss: number[] = [];
for (const mode of ["campo aberto", "vala de terra", "vala com sacos"]) {
  let lost = 0, hits = 0, sup = 0, n = 0;
  for (let g = 0; g < N; g++) {
    const s = new Sim(0, 900 + g); s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); if (q.side) for (const m of q.crew) { m.gun = null; m.st = "gone"; } }; for (const c of s.cos) if (![4, 16, 17].includes(c.id)) { c.n0 = 0; for (const m of c.men) m.st = "gone"; }
    const run = (t: number, f?: () => void) => { const e = s.t + t; while (s.t < e && s.winner < 0) { s.step(); s.events.length = 0; f?.(); } };
    const place = (id: number, x: number, z: number, face: number) => { const c = s.cos[id]; for (const m of c.men) { m.x = m.px = x + (m.id % 12) * 1.2 - 7; m.z = m.pz = z + (m.id % 2); } c.gx = c.cx = x; c.gz = c.cz = z; s.order(c, "hold", x, z, { face }); return c; };
    const c = place(4, 250, 176, Math.PI); if (mode !== "campo aberto") s.order(c, "entrench", 250, 176, { face: Math.PI }); run(150); if (mode === "vala com sacos") s.improve(c.trench!, 0); run(70);
    const F = [16, 17].map((id, i) => place(id, 235 + i * 30, 116, 0)); run(150, () => { for (const m of c.men) if (m.st === "ok") { sup += m.sup; n++; } for (const f of F) for (const m of f.men) if (m.st === "ok") m.ammo = 20; });
    lost += c.n0 - c.active; hits += c.men.reduce((a, m) => a + m.hits, 0);
  }
  loss.push(lost / N); console.log(`${mode}: perdas ${(lost / N).toFixed(1)}/24, golpes ${(hits / N).toFixed(1)}, supressão ${(sup / n).toFixed(2)}`);
}
const ok = loss[0] > loss[1] && loss[1] > loss[2]; console.log(ok ? "ok    cada abrigo protege mais que o anterior" : "FALHA abrigo não protege"); process.exitCode = ok ? 0 : 1;
