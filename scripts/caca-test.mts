// Fim de luta sem reforços: restos de companhia dos dois lados se procuram até um lado acabar. Uso: node scripts/caca-test.mts
import { Sim } from "../lib/sim/sim.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
/** `L`: [companhia, homens, x, z] de quem restou. */
const cena = (n: string, seed: number, L: [number, number, number, number][], max: number) => {
  const s = new Sim(-1, seed); for (const m of s.men) if (!m.medic || m.gunner) m.st = "gone"; for (const g of s.art.guns) s.art.cease(g); let k = 0;
  for (const [id, q, x, z] of L) { const c = s.cos[id]; c.men.slice(0, q).forEach((m, i) => { m.st = "ok"; m.hp = 1; m.x = m.px = m.gx = x + (i % 5) * 1.2; m.z = m.pz = m.gz = z + (i / 5 | 0) * 1.2; m.mor = 60; }); c.cx = c.gx = x; c.cz = c.gz = z; s.order(c, "hold", x, z, {}); k++; } void k;
  s.goOn(false); const vivos = (a: number) => s.men.filter((m) => m.side === a && (!m.medic || m.gunner) && (m.st === "ok" || m.st === "rout")).length, c = s.cos[L[0][0]], d0 = c.cz; let perto = 0; while (s.wiped < 0 && s.t < max) { s.step(); s.events.length = 0; if (!perto && Math.hypot(c.cx - L[L.length - 1][2], c.cz - L[L.length - 1][3]) < 60) perto = s.t; } void d0;
  ok(n, s.wiped >= 0, { fim: Math.round(s.t), perto: Math.round(perto), destruido: s.wiped, restam: [vivos(0), vivos(1)], cia: [Math.round(c.cx), Math.round(c.cz)] });
};
const so = process.argv[2]; if (!so || so === "a") cena("muitos contra um, do outro lado do campo", 3, [[0, 8, 218, 130], [1, 7, 216, 136], [12, 1, 147, 40]], 700); if (!so || so === "b") cena("só homens avulsos, longe uns dos outros", 4, [[0, 1, 185, 249], [3, 1, 200, 230], [12, 1, 150, 52], [15, 1, 193, 40]], 900); if (!so || so === "c") cena("dois restos iguais, espalhados", 5, [[0, 4, 105, 158], [2, 3, 195, 160], [5, 3, 240, 264], [12, 4, 150, 50], [13, 3, 175, 42], [15, 4, 193, 36]], 1200);
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
