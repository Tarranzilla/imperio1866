// Dormir longe do perigo: ninguém se deita na linha de frente; os cansados se revezam em camas atrás dela, e quem dorme acorda quando o perigo chega. Uso: node scripts/repouso-test.mts [caso]
import { Sim } from "../lib/sim/sim.ts";
import { CALMO, EXTREMO, REPOUSO } from "../lib/sim/repouso.ts";
import type { Soldier } from "../lib/sim/types.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; }, what = process.argv[2] ?? "", on = (k: string) => !what || what === k;
/** Uma companhia numa vala pronta e uma inimiga; `fora`: longe, à espera. Ninguém tem tiro na agulha. */
const cena = (seed: number, z = 262, hora = 21) => {
  const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; for (const g of s.art.guns) s.art.cease(g); s.hour = hora; const a = s.cos[4], b = s.cos[12], X = 250; for (const m of s.men) if (m.c !== a && m.c !== b && !m.medic) m.st = "gone";
  const vala = (z: number) => { const t = s.ter.addTrench(0, X, z, Math.PI, 24, 1); for (const q of t.st) s.ter.digStation(q, 1); return t; }, t = vala(z); s.order(a, "hold", X, z, { face: Math.PI });
  const run = (sec: number, f?: () => void) => { for (let i = 0; i < sec * 20; i++) { for (const c of [a, b]) for (const m of c.men) { m.load = 0; m.ammo = 40; m.food = 1; } for (const m of b.men) { m.sleep = 1; m.spotT = b.cz > 100 ? s.t : m.spotT; } s.step(); s.events.length = 0; f?.(); } };
  const poe = (z: number) => { b.men.forEach((m, i) => { const x = X - 9 + (i % 14) * 1.4, q = z - Math.floor(i / 14) * 1.3; Object.assign(m, { x, z: q, px: x, pz: q, gx: x, gz: q, off: null, away: false }); }); b.cx = b.gx = X; b.cz = b.gz = z; b.noTrench = 1e9; s.order(b, "hold", X, z, { face: 0 }); };
  const perto = (m: Soldier) => Math.min(...b.men.filter((e) => e.st === "ok").map((e) => Math.hypot(e.x - m.x, e.z - m.z))), dorme = () => a.men.filter((m) => m.st === "ok" && m.act === "sleep"); poe(20); run(20); return { s, a, b, t, run, poe, perto, dorme, vala };
};
if (on("perigo")) {
  const { s, run, poe } = cena(3), R = s.repouso, p = () => R.em(0, 250, 262); ok("sem inimigo, a vala é calma", p() < CALMO, p()); poe(172); run(3); ok("com inimigo a 90 m, o perigo é extremo", p() >= EXTREMO, p().toFixed(2)); ok("a 90 m para trás, é calmo", R.em(0, 250, 352) < CALMO);
  R.cai(80, 330, REPOUSO.granada); const g = R.em(0, 82, 331), l = R.em(0, 130, 330); run(60); ok("granada: perigo ali, e não a 50 m; passa em um minuto", g >= EXTREMO && l < CALMO && R.em(0, 82, 331) < CALMO, [g, l].map((v) => v.toFixed(2)));
}
if (on("linha")) { // uma noite inteira com o inimigo a 90 m
  const { s, a, run, poe, perto, dorme } = cena(4); poe(172); for (const m of a.men) m.sleep = 0.15 + 0.25 * m.seed; let linha = 0, atras = 0, menos = 1, zero = 0, volta = 0, junto = 0, saem = 0; const quem = new Set<number>(), presos = new Map<number, number>(), saiu = new Map<number, number>(), indo = new Set<number>(), H: number[] = []; let n = 0, pose = 0, exposto = 0;
  run(700, () => {
    for (const m of a.men) { const d = m.off?.k === "dormir"; if (d && !indo.has(m.id)) { indo.add(m.id); if (s.t - (saiu.get(m.id) ?? -999) < 60) volta++; H.push(s.t); if (H.length > 2 && s.t - H[H.length - 3] < 5) saem++; } else if (!d && indo.delete(m.id)) saiu.set(m.id, s.t); if (d && m.off!.st === "go" && m.v > 0.5 && perto(m) < 100) { exposto++; if (m.low) pose++; } }
    if (n++ % 20) return; const D = dorme(); for (const m of D) { if (perto(m) < 110) linha++; else { atras++; quem.add(m.id); } for (const o of D) if (o.id < m.id && Math.hypot(o.x - m.x, o.z - m.z) < 0.6) junto++; }
    if (n > 1200) menos = Math.min(menos, a.men.filter((m) => m.st === "ok" && Math.hypot(m.x - a.cx, m.z - a.cz) < 25).length / a.active); for (const m of a.men) if (m.sleep <= 0.04) { const z = (presos.get(m.id) ?? 0) + 1; presos.set(m.id, z); zero = Math.max(zero, z); } else presos.delete(m.id);
  });
  ok("ninguém dorme a menos de 110 m do inimigo", linha === 0, `${linha} homens-segundo na linha, ${atras} atrás`); ok("mas a tropa se reveza e dorme", quem.size >= 14 && atras > 1500, `${quem.size} homens`); ok("a linha não se esvazia", menos >= 0.62, menos.toFixed(2)); ok("a vez dos exaustos chega", zero < 260, `${zero} s`); ok("não vão e voltam", volta === 0, volta); ok("não saem em bando", saem === 0, saem); ok("ninguém em cima do outro", !junto, junto); ok("perto do inimigo, andam curvados", exposto > 50 && pose > exposto * 0.85, `${pose} de ${exposto} passos`); ok("nenhum desmaio", s.camp[0].dropped === 0, s.camp[0].dropped);
}
if (on("dormitorio")) { // vala de trás com dormitório: é para lá que se vai primeiro
  const { s, a, run, poe, vala } = cena(3, 285, 7); a.watch = "vigilia"; for (const m of a.men) m.sleep = 1; const lento = () => s.homes.comodos().some((q) => q.com.tipo === "dormitorio" && q.etapa === 6); for (let i = 0; i < 9000 && !lento(); i++) { for (const m of a.men) m.food = 1; s.step(); s.events.length = 0; }
  if (!lento()) ok("dormitório pronto", false); else { vala(232); s.order(a, "hold", 250, 232, { face: Math.PI }); s.hour = 21; run(45); poe(142); a.watch = "turnos"; for (const m of a.men) m.sleep = 0.15 + 0.25 * m.seed; let cama = 0, resto = 0; run(120, () => { for (const m of a.men) if (m.act === "sleep") { if (m.off?.item?.k === "tarimba") cama++; else resto++; } }); ok("dormem nas camas da vala de trás", cama > resto && cama > 2000, { cama, resto }); }
}
if (on("exausto")) { // sem sono nenhum, na linha: aguenta acordado e sai na sua vez
  const { s, a, run, poe, perto } = cena(6); poe(180); run(2); for (const m of a.men) m.sleep = m.seed < 0.3 ? 0.02 : 0.8; const L = a.men.filter((m) => m.sleep < 0.1); let caiu = 0, sup = true; run(40, () => { if (sup) a.men.forEach((m) => { m.sup = Math.max(m.sup, 0.4); }); for (const m of L) if (m.act === "sleep" && perto(m) < 110) caiu++; }); const fora = L.filter((m) => m.off).length; sup = false; run(240); ok("no combate, seguem acordados no posto", caiu === 0 && fora <= 1, { exaustos: L.length, caiu, fora }); ok("na calmaria, todos têm a sua vez", L.length > 3 && L.every((m) => m.sleep > 0.15 || m.off?.k === "dormir"), L.map((m) => m.sleep.toFixed(2)));
  s.order(a, "charge", 250, 180, {}); run(2); ok("carga: quem descansou vem", a.men.every((m) => !m.off || m.sleep <= 0.12), a.men.filter((m) => m.off).length);
}
if (on("acorda")) { // dormiam em paz na vala, e o inimigo chega
  const { a, run, poe, dorme, perto } = cena(8); a.watch = "todos"; for (const m of a.men) m.sleep = 0.2 + 0.4 * m.seed; run(50); const n0 = dorme().length, V = dorme().filter((m) => m.z < 290), n1 = V.length; poe(182); let t1 = 0, t = 0; run(12, () => { t += 0.05; if (!t1 && V.filter((m) => m.act === "sleep").length < n1 / 2) t1 = t; }); ok("acordam, mas não todos no mesmo instante", n0 > 8 && n1 > 3 && t1 > 0.4 && t1 < 8 && !dorme().some((m) => perto(m) < 110), { dormiam: n0, naVala: n1, metade: t1.toFixed(1) });
}
if (on("carga")) { // de noite, com gente dormindo lá atrás, vem a baioneta: quem se aguenta de pé volta correndo a tempo
  for (const q of [3, 9]) { const { s, a, b, run, poe } = cena(q); for (const m of a.men) m.sleep = 0.15 + 0.25 * m.seed; poe(177); run(90); const L = () => a.men.filter((m) => m.st === "ok" && Math.hypot(m.x - 250, m.z - 262) < 25 && m.off?.k !== "dormir").length, n0 = L(); s.order(b, "charge", 250, 262, { tc: a }); let n1 = -1, k = 0; run(45, () => { if (n1 >= 0) return; if (k++ % 100 === 99) s.order(b, "charge", 250, 262, { tc: a }); if (a.cd < 3) n1 = L(); }); ok("na carga, a linha se enche antes do choque", n0 < a.men.length && n1 >= a.men.length * 0.8, [n0, n1]); }
}
if (on("vigilia")) { // ordem do jogador: ninguém sai do posto
  const { a, run, poe } = cena(5); a.watch = "vigilia"; run(20); poe(172); run(20); for (const m of a.men) m.sleep = m.seed < 0.5 ? 0.02 : 0.8; let fora = 0, caiu = 0; run(150, () => { for (const m of a.men) { if (Math.hypot(m.x - 250, m.z - 262) > 25) fora++; if (m.act === "sleep") caiu++; } }); ok("de vigília, nem o exausto larga o posto", !fora && !caiu, [fora, caiu]);
}
if (on("marcha")) { // nem em marcha
  const { s, a, run, poe } = cena(3); poe(162); run(5); for (const m of a.men) m.sleep = m.seed < 0.4 ? 0.02 : 0.8; s.order(a, "move", 130, 257, { face: Math.PI }); let anda = 0, sai = 0; run(50, () => { if (!a.moving) return; anda++; for (const m of a.men) if (m.off?.k === "dormir") sai++; }); ok("em marcha, ninguém larga a coluna para dormir", anda > 300 && !sai, [anda, sai]);
}
if (on("batalha")) { // batalhas de verdade, com anoitecer
  let linha = 0, total = 0; for (const [q, h] of [[1, 17], [3, 21]]) { const s = new Sim(-1, q); s.hour = h; let n = 0; while (s.t < 260 && s.winner < 0) { s.step(); s.events.length = 0; if (n++ % 20) continue; for (const m of s.men) if (m.st === "ok" && m.act === "sleep") { total++; for (const e of s.men) if (e.side !== m.side && e.st === "ok" && !e.medic && Math.hypot(e.x - m.x, e.z - m.z) < 60) { linha++; break; } } } } ok("nas batalhas ninguém dorme a menos de 60 m do inimigo", total > 500 && linha <= total * 0.003, `${linha} de ${total} homens-segundo`);
}
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
