// Barris de água de campanha: oito por lado, postos como a caixa de munição, usados pela tropa contra o fogo. Uso: node scripts/barril-test.mts
import { Sim } from "../lib/sim/sim.ts";
import { BARRIS } from "../lib/sim/barril.ts";
import { planBox } from "../lib/sim/plan.ts";
import { FC, FW } from "../lib/sim/wild.ts";
let bad = 0; const ok = (b: boolean, t: string) => { console.log(`${b ? "ok   " : "FALHA"} ${t}`); if (!b) bad++; };
const H = Math.hypot, roda = (s: Sim, seg: number, f?: () => void) => { for (let i = 0; i < seg * 20; i++) { s.winner = -1; s.step(); f?.(); s.events.length = 0; } };
const cena = (seed: number, face = Math.PI) => {
  const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; s.dayOn = false; s.hour = 10; for (const g of s.art.guns) s.art.cease(g); const c = s.cos.find((q) => q.side === 0 && !q.eng && !q.cav && !q.band)!; for (const m of s.men) if (m.c !== c) m.st = "gone"; else m.sleep = m.food = 1; for (const t of [...s.ter.trenches]) s.ter.remove(t);
  const t = s.ter.addTrench(0, 250, 235, face, 30, 1); for (const q of t.st) s.ter.digStation(q, 1); c.men.forEach((m, k) => { m.x = m.px = m.gx = 250 + ((k % 12) - 5.5) * 1.3 * t.ux - t.fx * 4; m.z = m.pz = m.gz = 235 + ((k % 12) - 5.5) * 1.3 * t.uz - t.fz * 4; }); c.cx = c.gx = 250; c.cz = c.gz = 235; s.order(c, "hold", 250, 235, { face }); s.guarnece(t, 0, [c], 15); roda(s, 25); return { s, c, t, B: s.barris };
};
{ // a conta de oito, o lugar e a volta à reserva
  const { s, t, B } = cena(3), i = (b: { x: number; z: number }) => s.ter.idx(b.x, b.z); const a = B.poe(0, B.plano(0, 250, 238))!; ok(!!a && a.trench === t && H(a.x - 250, a.z - 235) > 1.8 && H(a.x - 250, a.z - 235) < 4, "encosta sozinho atrás da vala"); ok(!B.plano(0, a.x + 1, a.z).ok && !planBox(s, 0, a.x + 0.5, a.z).ok, "nem outro barril nem uma caixa em cima dele");
  let n = 1; for (let k = 0; k < 20; k++) if (B.poe(0, B.plano(0, 200 + (k % 10) * 5, 262 + ((k / 10) | 0) * 6))) n++; ok(n === BARRIS && BARRIS === 8 && B.resta(0) === 0 && B.resta(1) === 8, `só ${n} no campo, e os do outro lado não mudam`);
  const w = s.balde.aguas.find((q) => q.dono === a)!; w.cheia = 2; B.tira(a); ok(B.resta(0) === 1 && Math.abs(a.n - 2) < 0.1 && s.ter.cov[i(a)] === a.was && !s.balde.aguas.some((q) => q.dono === a), "retirado, volta à reserva com a água que tinha"); roda(s, 90); ok(a.n > 3.5 && a.n < 5, `a reserva o enche devagar: ${a.n.toFixed(1)} baldes em 90 s`); ok(!!B.poe(0, B.plano(0, 230, 270)), "e pode ser posto de novo");
}
const fogo = (com: boolean, seed: number, face: number) => {
  const { s, c, t, B } = cena(seed, face), F = s.wild, em = (a: number, b: number): [number, number] => [250 + t.ux * a + t.fx * b, 235 + t.uz * a + t.fz * b]; for (let a = -36; a <= 36; a++) for (let b = -30; b <= 50; b++) { const [x, z] = em(a, b), i = ((z / FC) | 0) * FW + ((x / FC) | 0); F.ash[i] = 0; F.fuel[i] = 0.9; } for (const q of F.trees) if (H(q.x - 250, q.z - 235) < 60) q.char = 1;
  if (com) B.naVala(t, 0, 250, 235); for (let a = -3; a <= 3; a++) F.ignite(...em(a, 14), true); let perto = 0, k = 0, longe = 0, max = 0; const enche: number[] = []; roda(s, 100, () => { if (++k % 10 === 0 && F.burning.some((q) => { const x = (q % FW) * FC + 1, z = ((q / FW) | 0) * FC + 1, u = Math.max(0, Math.min(t.L, (x - t.a.x) * t.ux + (z - t.a.z) * t.uz)); return H(x - t.a.x - t.ux * u, z - t.a.z - t.uz * u) < 3; })) perto += 0.5; max = Math.max(max, s.balde.fainas.size); for (const f of s.balde.fainas.values()) { longe = Math.max(longe, H(f.s.x - 250, f.s.z - 235)); if (f.fase === "enche") enche.push(H(f.s.x - f.a.x, f.s.z - f.a.z)); } });
  return { perto, longe, max, enche, jog: s.balde.conta.jogados, vivos: c.active };
};
{ // sem dormitório nenhum, a tropa usa o barril
  const L: [number, number][] = [[1, Math.PI / 2], [2, Math.PI], [5, Math.PI / 2]], C = L.map(([a, f]) => fogo(true, a, f)), S = L.map(([a, f]) => fogo(false, a, f)), so = (Q: { perto: number }[]) => Q.reduce((a, q) => a + q.perto, 0);
  ok(C.every((q) => q.jog >= 3) && S.every((q) => q.jog === 0), `com barril jogam ${C.map((q) => q.jog).join(", ")} baldes; sem ele, nenhum`); ok(so(C) < so(S) * 0.6, `chamas a menos de 3 m da vala: ${so(C)} s com barril, ${so(S)} s sem`); ok(C.every((q) => q.max <= 4 && q.longe < 26), "no máximo quatro homens, sempre perto da vala"); const E = C.flatMap((q) => q.enche); ok(E.length > 0 && Math.max(...E) < 1.1, `enchem ao lado do barril (até ${Math.max(...E).toFixed(2)} m)`);
}
{ // o inimigo entorna o que ninguém guarda
  const { s, B } = cena(3), b = B.poe(0, B.plano(0, 330, 200))!, e = s.men.find((m) => m.side === 1 && !m.medic && !m.gun)!; e.st = "ok"; const pousa = () => Object.assign(e, { x: b.x + 1.5, z: b.z, px: b.x + 1.5, pz: b.z, st: "ok", hp: 1 }); pousa(); s.step(); pousa(); roda(s, 2.5, pousa); ok(!b.posto && b.n < 0.5 && B.resta(0) === 8, "o inimigo o entorna: volta vazio à reserva");
}
{ // o computador
  let max = 0, dentro = 0, sem = 0, n = 0; const s = new Sim(-1, 2); while (s.t < 420 && s.winner < 0) { s.step(); s.events.length = 0; if (((s.t * 20) | 0) % 200 === 0) for (const l of [0, 1] as const) { max = Math.max(max, s.barris.campo(l).length); n++; if (s.barris.campo(l).length) dentro++; for (const b of s.barris.campo(l)) if (s.ter.dig[s.ter.idx(b.x, b.z)] < -0.6) sem++; } } ok(max > 0 && max <= 8 && !sem, `na batalha do computador, até ${max} barris por lado, nenhum dentro da vala`);
}
process.exitCode = bad ? 1 : 0;
