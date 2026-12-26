// Parapeito rompido por granada: ninguém fica em pé no rombo, cada um se muda na sua hora, quem chega evita o trecho, e em sossego a tropa conserta. Uso: node scripts/parede-test.mts
import { Sim } from "../lib/sim/sim.ts";
import type { Company, Soldier } from "../lib/sim/types";
import type { Trench } from "../lib/sim/terrain";
let bad = 0; const ok = (b: boolean, t: string) => { console.log(`${b ? "ok   " : "FALHA"} ${t}`); if (!b) bad++; };
const H = Math.hypot, X = 200, Z = 285, CORPO = [1.7, 1.15, 0.45];
/** Medida própria do teste: o que há de terra adiante, acima do chão em que se pisa, no pior de três rumos. */
const terra = (s: Sim, x: number, z: number, f: number) => { const T = s.ter, y = T.at(x, z); let r = 9; for (const a of [-0.45, 0, 0.45]) { let m = 0; for (let q = 0.8; q <= 3.7; q += 0.4) { const i = T.idx(x + Math.sin(f + a) * q, z + Math.cos(f + a) * q); m = Math.max(m, T.H[i] + T.bags[i] - y); } r = Math.min(r, m); } return r; };
const campo = (seed: number, ids: number[]) => { const s = new Sim(0, seed); s.mode = "treino"; s.commanders.length = 0; s.dayOn = false; s.hour = 11; for (const g of s.art.guns) { s.art.cease(g); for (const m of g.crew) { m.gun = null; m.st = "gone"; } } for (const m of s.men) if (m.medic || !ids.includes(m.c.id)) m.st = "gone"; else m.sleep = m.food = 1; for (const t of [...s.ter.trenches]) s.ter.remove(t); s.wild.fuel.fill(0); return s; };
const poe = (s: Sim, id: number, x: number, z: number, face = Math.PI) => { const c = s.cos[id]; c.men.forEach((m, k) => { m.x = m.px = m.gx = x + ((k % 12) - 5.5) * 1.3; m.z = m.pz = m.gz = z + ((k / 12) | 0) * 1.3; }); c.watch = "vigilia"; c.cx = c.gx = x; c.cz = c.gz = z; s.order(c, "hold", x, z, { face }); return c; };
const vala = (s: Sim, x: number, z: number, L: number, dois = false) => { const t = s.ter.addSeg(0, { x: x - L / 2, z }, { x: x + L / 2, z }, Math.PI, Math.round(L / 1.25), 0, dois); for (const q of t.st) s.ter.digStation(q, 1); s.ter.navDirty = true; return t; };
const anda = (s: Sim, seg: number, cada?: () => void) => { const e = s.t + seg; while (s.t < e) { s.step(); s.events.length = 0; cada?.(); } };
/** Granada na vala, sem ferir: aqui interessa só a terra. */
const bomba = (s: Sim, x: number, z = Z) => s.ter.crater(x, z, 2, 0.85);
const de = (c: Company) => c.men.filter((m) => m.st === "ok" && !m.off && !m.away && !m.help), noPosto = (t: Trench, m: Soldier) => Math.abs((m.x - t.a.x) * t.fx + (m.z - t.a.z) * t.fz) < 1.6, rumo = (t: Trench, m: Soldier) => t.face + (t.dois && m.tras ? Math.PI : 0);
const exposto = (s: Sim, t: Trench, m: Soldier) => noPosto(t, m) && terra(s, m.x, m.z, rumo(t, m)) < Math.min(0.65, CORPO[m.pose] * 0.5), poupa = (c: Company) => { for (const m of c.men) if (m.st === "ok") { m.ammo = 20; m.hp = 1; m.mor = Math.max(m.mor, 70); } };

for (const [nome, dois] of [["comum", false], ["de dois lados", true]] as const) { // sob fogo de infantaria, duas granadas no meio da vala
  const s = campo(3, [4, 16]), t = vala(s, X, Z, 40, dois), c = poe(s, 4, X, Z + 6); s.step(); s.guarnece(t, 0, [c], 20); anda(s, 35); const f = poe(s, 16, X, 200, 0); anda(s, 20, () => { poupa(c); poupa(f); });
  bomba(s, X - 6); bomba(s, X - 1, Z - 1.5); const pega = de(c).filter((m) => terra(s, m.x, m.z, rumo(t, m)) < 0.6), t0 = s.t, saiu = new Map<Soldier, number>(); let empe = 0, pa = 0, tiros = 0, min = 9, muda = 0; const fz = new Map(c.men.map((m) => [m, m.fireT])), at = new Map(c.men.map((m) => [m, m.at]));
  anda(s, 60, () => { poupa(c); poupa(f); for (const m of pega) if (!saiu.has(m) && m.st === "ok" && terra(s, m.x, m.z, rumo(t, m)) >= 0.6) saiu.set(m, s.t - t0); for (const m of de(c)) { if (s.t - t0 > 3 && m.pose === 0 && !m.foe && exposto(s, t, m)) empe += 0.05; if (m.act === "dig") pa += 0.05; if (m.fireT !== fz.get(m)) { fz.set(m, m.fireT); tiros++; } if (s.t - t0 > 20 && Math.abs(m.at - at.get(m)!) > 0.5) { at.set(m, m.at); if (s.t - t0 > 20.1) muda++; } } });
  const T = [...saiu.values()].sort((a, b) => a - b), L = de(c); for (const a of L) for (const b of L) if (a !== b && a.v < 0.1 && b.v < 0.1) min = Math.min(min, H(a.x - b.x, a.z - b.z));
  ok(pega.length >= 4 && saiu.size === pega.filter((m) => m.st === "ok" || saiu.has(m)).length && T[T.length - 1] < 15, `vala ${nome}: os ${pega.length} homens do rombo saem dele: ${T.map((q) => q.toFixed(1)).join(", ")} s`);
  ok(T.length > 2 && T[T.length - 1] - T[0] > 0.8, "   cada um na sua hora"); ok(empe < 6, `   em pé e descoberto depois de 3 s: ${empe.toFixed(1)} homens-segundo em um minuto`); ok(pa === 0, `   ninguém pega na pá sob fogo (${pa.toFixed(1)} s)`);
  ok(tiros > 8, `   a guarnição continua atirando: ${tiros} tiros`); ok(min > 0.35, `   sem amontoar: ${min.toFixed(2)} m entre os dois mais próximos`); ok(muda <= 3, `   sem vaivém: ${muda} mudanças de lugar depois de 20 s`); ok(L.filter((m) => exposto(s, t, m)).length <= 1, `   no fim, ${L.filter((m) => exposto(s, t, m)).length} descobertos no rombo`);
}
{ // quem sai do rombo se espalha: não se amontoa logo ao lado dele
  const s = campo(3, [4, 16]), t = vala(s, X, Z, 40), c = poe(s, 4, X, Z + 6); s.step(); s.guarnece(t, 0, [c], 20); anda(s, 35); const f = poe(s, 16, X, 200, 0); anda(s, 10, () => { poupa(c); poupa(f); }); bomba(s, X - 6); bomba(s, X - 1, Z - 1.5); anda(s, 15, () => { poupa(c); poupa(f); }); const L = de(c).filter((m) => noPosto(t, m) || m.back > 0.5), n = Math.max(...L.map((a) => L.filter((b) => H(a.x - b.x, a.z - b.z) < 2).length)); ok(L.length > 8 && n <= 6, `ao lado do rombo, no máximo ${n} homens a menos de 2 m uns dos outros`);
}
{ // conserto, em sossego
  const s = campo(4, [4]), t = vala(s, X, Z, 30), c = poe(s, 4, X, Z + 6); s.step(); s.guarnece(t, 0, [c], null); anda(s, 30); const alt = () => t.st.map((q) => terra(s, q.x, q.z, t.face)), a0 = Math.min(...alt()); bomba(s, X - 4); bomba(s, X + 5, Z - 1.8); bomba(s, X + 5, Z - 1.2); const a1 = Math.min(...alt()); let max = 0; anda(s, 170, () => { max = Math.max(max, c.men.filter((m) => m.act === "dig").length); });
  ok(a0 > 0.9 && a1 < 0.3 && Math.min(...alt()) > 0.9 && s.ter.done(t) >= 1, `em sossego a tropa refaz o parapeito de verdade: ${a0.toFixed(2)} m, com a granada ${a1.toFixed(2)}, depois ${Math.min(...alt()).toFixed(2)}`); ok(max > 0 && max <= 9, `   poucos de cada vez na pá (no máximo ${max})`); ok(de(c).filter((m) => H(m.x - s.slot(m)[0], m.z - s.slot(m)[1]) < 1.2).length > de(c).length * 0.8, "   e cada um volta ao seu posto");
}
{ // quem chega, e a conta de lugares
  const s = campo(5, [4, 5]), t = vala(s, X, Z, 40); bomba(s, X); bomba(s, X + 4); bomba(s, X + 2, Z - 2); anda(s, 1); const a = poe(s, 4, X, Z + 9), b = poe(s, 5, X, Z + 16); const roto = (u: number) => terra(s, t.a.x + t.ux * u, t.a.z + t.uz * u, t.face) < 0.6, V = s.previa(t, 0, [a], 20); s.step(); s.guarnece(t, 0, [a], 20); anda(s, 14); s.guarnece(t, 0, [b], 20);
  let mal = 0; anda(s, 30, () => { for (const m of [...a.men, ...b.men]) m.sup = 0.1; }); const L = [...de(a), ...de(b)]; for (const m of L) if (m.back < 1.3 && noPosto(t, m) && roto(s.ao(t, m.x, m.z)) && m.act !== "dig") mal++;
  ok(mal === 0 && L.filter((m) => noPosto(t, m)).length > 36, `duas companhias chegam a uma vala com rombo: ${L.filter((m) => noPosto(t, m)).length} dentro, ${mal} no trecho rompido`); ok(V.filter((p) => p.f < 2).every((p) => !roto(s.ao(t, p.x, p.z))), "   os lugares mostrados antes da ordem também evitam o rombo");
}
{ // sem nenhum lugar inteiro: fica no fundo
  const s = campo(6, [4, 16]), t = vala(s, X, Z, 14), c = poe(s, 4, X, Z + 5); s.step(); s.guarnece(t, 0, [c], null); anda(s, 25); const f = poe(s, 16, X, 200, 0); anda(s, 10, () => { poupa(c); poupa(f); }); for (const x of [-6, -3, 0, 3, 6]) { bomba(s, X + x); bomba(s, X + x + 1, Z - 2); }
  let pe = 0, n = 0; anda(s, 4, () => { poupa(c); poupa(f); }); anda(s, 30, () => { poupa(c); poupa(f); for (const m of de(c)) if (noPosto(t, m) && !m.foe) { n++; if (m.pose === 0 && exposto(s, t, m)) pe++; } }); ok(n > 0 && pe < n * 0.04, `vala inteira arrasada: ${((pe / n) * 100).toFixed(1)}% do tempo em pé e descoberto`);
}
{ // custo
  const s = campo(7, [4]), t = vala(s, X, Z, 60); bomba(s, X); const n = 2000, t0 = performance.now(); for (let k = 0; k < n; k++) { s.t += 1; s.ter.digVersion++; s.parede.furos(t); } const q = (performance.now() - t0) / n; ok(q < 0.25, `medir uma vala de 60 m custa ${(q * 1000).toFixed(0)} µs, e só quando o terreno muda`);
}
for (const kind of [2, 3] as const) { // ponte e estacas atingidas continuam sendo obra: aceitam gente e voltam a 100%
  const s = campo(5, []), c = s.cos.find((q) => q.side === 0 && q.eng)!; for (const m of c.men) m.st = "ok"; let x0 = X, z0 = Z; if (kind === 3) { let m = 0; for (let z = 40; z < 340; z += 4) for (let x = 40; x < 460; x += 4) { let n = 0; for (let k = -8; k <= 8; k += 2) { const h = s.ter.at(x + k, z); if (h > -0.5 && h < 0.35) n++; } if (n > m) { m = n; x0 = x; z0 = z; } } } // a ponte, onde o chão é molhado
  poe(s, c.id, x0, z0 + 6); const t = s.ter.addSeg(0, { x: x0 - 8, z: z0 }, { x: x0 + 8, z: z0 }, Math.PI, 12, kind); for (const q of t.st) s.ter.digStation(q, 1, kind); bomba(s, x0, z0); bomba(s, x0 + 4, z0); const d0 = s.ter.done(t), a = s.assign(t, 0, [c]); let e = 0; while (s.ter.done(t) < 1 && e++ < 6) anda(s, 40);
  ok(d0 < 1 && !!a && s.ter.done(t) >= 1, `${kind === 2 ? "estacas" : "ponte"} com granada: ${(d0 * 100).toFixed(0)}% e, refeita, ${(s.ter.done(t) * 100).toFixed(0)}%`);
}
{ // medir não mexe na terra, e olhar com o cursor não muda nada
  const s = campo(6, [4]), t = vala(s, X, Z, 30), c = poe(s, 4, X, Z + 30), foto = () => { let h = 0; for (let i = 0; i < s.ter.H.length; i++) h = (h * 31 + Math.round(s.ter.H[i] * 1000)) | 0; return h + JSON.stringify(t.st.map((q) => [q.p, q.rota, q.pede])); };
  s.ter.crater(X - 5, Z - 3, 2, 0.85); const a = foto(); s.previa(t, 0, [c], 15); ok(foto() === a, "o cursor sobre a vala não muda a partida"); const h0 = s.ter.H.slice(), n = s.parede.furos(t); ok(n > 0 && h0.every((v, i) => v === s.ter.H[i]), `contar os rombos não derruba terra (${n} estações rompidas)`);
}
{ // granadas repetidas no mesmo rombo: ninguém pega na pá antes de 15 s de sossego
  const s = campo(7, [4]), t = vala(s, X, Z, 30), c = poe(s, 4, X, Z + 5); s.guarnece(t, 0, [c], 15); anda(s, 25); let ult = -99, cedo = 0, k = 0; anda(s, 90, () => { if (s.t - ult > 9) { bomba(s, X - 2 + (k++ % 3) * 2); ult = s.t; } poupa(c); for (const m of c.men) if (m.act === "dig") cedo++; }); ok(c.dug && cedo === 0, `sob granadas a cada 9 s ninguém cava (${(cedo / 20).toFixed(1)} homens-segundo)`);
}
{ // a vala para onde foram também se rompe
  let pior = 0, foram = 0; for (const seed of [3, 6]) { const s = campo(seed, [4]), t = vala(s, X, Z, 14), o = vala(s, X, Z + 12, 24), c = poe(s, 4, X, Z + 4); s.guarnece(t, 0, [c], 7); anda(s, 20); for (let x = -8; x <= 8; x += 2) { bomba(s, X + x); bomba(s, X + x, Z - 2.4); } anda(s, 25, () => poupa(c)); foram += c.men.filter((m) => s.parede.estado(m) === 3).length; for (let x = -13; x <= 13; x += 2) { bomba(s, X + x, Z + 12); bomba(s, X + x, Z + 9.6); } anda(s, 4, () => poupa(c)); let n = 0; anda(s, 40, () => { poupa(c); for (const m of c.men) if (m.st === "ok" && s.parede.estado(m) === 3 && m.v < 0.3 && terra(s, m.x, m.z, o.face) < 0.55) n++; }); pior = Math.max(pior, n / 20); } ok(foram > 4 && pior < 20, `segunda vala também rompida: ${foram} homens nela, ${pior.toFixed(1)} homens-segundo sem perceber`);
}
process.exitCode = bad ? 1 : 0;
