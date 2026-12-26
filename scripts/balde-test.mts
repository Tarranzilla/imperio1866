// Baldes d'água: que fogo chama gente, quem vai, de onde joga, o que a água faz e quando largam tudo. Uso: node scripts/balde-test.mts
import { Sim } from "../lib/sim/sim.ts";
import { margem, local, ocupa } from "../lib/sim/comodo.ts";
import { FC, FW } from "../lib/sim/wild.ts";
import type { Company, Soldier } from "../lib/sim/types.ts";
import type { Trench } from "../lib/sim/terrain.ts";
let bad = 0; const ok = (b: boolean, t: string) => { console.log(`${b ? "ok   " : "FALHA"} ${t}`); if (!b) bad++; };
const H = Math.hypot, casa = (x: number, z: number) => ((z / FC) | 0) * FW + ((x / FC) | 0), roda = (s: Sim, seg: number, f?: () => void) => { for (let i = 0; i < seg * 20; i++) { s.winner = -1; s.step(); f?.(); s.events.length = 0; } };
/** Uma companhia numa vala pronta de 30 m, com o dormitório ou a área de descanso feitos por ela. */
const vala = (seed: number, x = 200, z = 285, face = Math.PI, tudo = false) => {
  const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; for (const g of s.art.guns) s.art.cease(g); const c = s.cos.find((q) => q.side === 0 && !q.eng && !q.cav && !q.band)!; for (const m of s.men) if (m.c !== c) m.st = "gone"; for (const t of [...s.ter.trenches]) s.ter.remove(t);
  const t = s.ter.addTrench(0, x, z, face, 30, 1); for (const q of t.st) s.ter.digStation(q, 1); s.order(c, "hold", x, z, { face }); while (s.t < 420 && (tudo || !s.balde.aguas.some((a) => a.k === "comodo"))) roda(s, 5, () => { for (const m of c.men) { m.food = 1; m.sleep = Math.max(m.sleep, 0.9); } }); return { s, c, t };
};
/** Mato seco em volta da vala, sem árvores, e uma linha de fogo a `d` metros à frente. `corta`: faixa pelada entre os dois. */
const fogo = (s: Sim, t: Trench, d: number, meia: number, corta = false) => {
  const F = s.wild, mx = (t.a.x + t.b.x) / 2, mz = (t.a.z + t.b.z) / 2, em = (a: number, b: number): [number, number] => [mx + t.ux * a + t.fx * b, mz + t.uz * a + t.fz * b]; for (let a = -36; a <= 36; a++) for (let b = -30; b <= 50; b++) { const [x, z] = em(a, b), i = casa(x, z); F.ash[i] = 0; F.fuel[i] = corta && b < d - 2 ? 0 : 0.9; } for (const q of F.trees) if (H(q.x - mx, q.z - mz) < 60) q.char = 1; for (let a = -meia; a <= meia; a++) F.ignite(...em(a, d), true);
};
const ate = (t: Trench, x: number, z: number) => { const a = Math.max(0, Math.min(t.L, (x - t.a.x) * t.ux + (z - t.a.z) * t.uz)); return H(x - t.a.x - t.ux * a, z - t.a.z - t.uz * a); };

{ // a água: apaga o que arde, protege o que ia arder, e a terra seca
  const { s } = { s: new Sim(0, 5) }, F = s.wild; F.fuel.fill(0.9); for (const t of F.trees) t.char = 1; const [x, z] = [251, 235]; F.ignite(x, z, true); for (let k = 0; k < 10; k++) F.step(0.5, 0, () => {}); const n = F.molha(x, z, 1, 0); F.step(0.5, 0, () => {}); ok(n >= 1 && !F.hot(x, z) && F.umida(x, z) && !F.pega(x + 2, z), "um balde apaga a casa em chamas e molha a do lado");
  const corre = (molha: boolean) => { const { wild: G } = new Sim(0, 5); G.fuel.fill(0.9); for (const t of G.trees) t.char = 1; const X = 301, Z = 201; if (molha) for (let j = -10; j <= 10; j += 1) { G.molha(X - 8, Z + j * 2, -1, 0); } for (let j = -4; j <= 4; j++) G.ignite(X, Z + j * 2, true); for (let k = 0; k < 90; k++) G.step(0.5, k, () => {}); let alem = 0; for (let j = -10; j <= 10; j++) for (let i = -9; i <= -6; i++) if (G.ash[casa(X, Z) + j * FW + i] || G.heat[casa(X, Z) + j * FW + i] > 0) alem++; return { alem, G }; }, a = corre(false), b = corre(true); ok(a.alem > 25 && b.alem < a.alem * 0.25, `faixa molhada: ${b.alem} casas queimam além dela em 45 s; sem ela, ${a.alem}`); // vento a favor
  const G = new Sim(0, 5).wild; G.fuel.fill(0.9); G.molha(251, 235); for (let k = 0; k < 400; k++) G.step(0.5, k, () => {}); ok(!G.umida(251, 235) && G.pega(251, 235), "duzentos segundos depois a terra secou e volta a pegar");
}
/** Segundos em que os homens da faina mexem as pernas sem sair do lugar: passo a passo, e em janelas de um segundo. */
const marcha = (s: Sim) => { const L = new Map<Soldier, { x: number; z: number; X: number; Z: number; n: number; v: boolean }>(), R = { parado: 0 }; let n = 0; return { R, ve: () => { n++; for (const f of s.balde.fainas.values()) { const m = f.s, a = L.get(m); if (!a || a.n !== n - 1) { L.set(m, { x: m.x, z: m.z, X: m.x, Z: m.z, n, v: false }); continue; } if (m.v <= 0.5) a.v = false; if (m.v > 0.5 && H(m.x - a.x, m.z - a.z) < 0.002) R.parado += 0.05; if (n % 20 === 0) { if (a.v && H(m.x - a.X, m.z - a.Z) < 0.1) R.parado += 1; a.v = true; a.X = m.x; a.Z = m.z; } a.x = m.x; a.z = m.z; a.n = n; } } }; };
const cenas = [vala(3), vala(1, 250, 235, Math.PI / 2), vala(12, 200, 285, Math.PI / 2)];
{ // o barril: dentro do cômodo, encostado à parede, sem furar móvel nem passagem
  let n = 0, mau = 0; for (const { s } of cenas) for (const a of s.balde.aguas) if (a.k === "comodo") { n++; const it = s.homes.items.find((o) => o.com === a.dono)!, c = it.com!, [u, v] = local(c, a.x, a.z); if (margem(c, u, v) > -0.28 || !ocupa(c, a.x, a.z)) mau++; for (const o of s.homes.items) if (o.com === c && ["bau", "mesa", "fogueira", "poste", "lenha"].includes(o.k) && H(o.x - a.x, o.z - a.z) < (o.k === "poste" ? 0.4 : 0.7)) mau++; for (const o of s.homes.items) if (o.com === c && o.k === "banco") for (const q of o.seats) if (H(q.x - a.x, q.z - a.z) < 0.5) mau++; }
  ok(n >= 3 && !mau, `${n} barris em cômodos prontos, ${mau} mal colocados`);
}
{ // fogo que não ameaça ninguém não chama ninguém
  const { s, t } = cenas[0], n0 = s.balde.conta.homens; fogo(s, t, 26, 8, true); roda(s, 45); ok(s.balde.conta.homens === n0 && s.wild.burned > 5, `fogo a 26 m, na mata, sem caminho até a vala: ${s.balde.conta.homens - n0} homens saem`);
  const F = s.wild; for (const i of F.burning) F.heat[i] = 0.01; roda(s, 5); fogo(s, t, 9, 8, true); const F2 = s.wild.burned; roda(s, 25); ok(s.balde.conta.homens === n0, `fogo a 9 m com chão pelado no meio: ${s.balde.conta.homens - n0} homens saem (${s.wild.burned - F2} casas queimam depois)`);
}
/** O fogo pequeno que vem para a vala, com e sem baldes. */
const prova = (k: number, sem: boolean) => {
  const { s, c, t } = [() => vala(1, 250, 235, Math.PI / 2, true), () => vala(2, 200, 285, Math.PI / 2, true), () => vala(12, 200, 285, Math.PI / 2, true)][k](); if (sem) s.balde.tick = () => {}; const m0 = s.homes.burned, R = { perto: 0, moveis: 0, max: 0, quem: new Set<Soldier>(), queima: 0, tiro: [] as number[], frente: -9, longe: 0, sai: [] as number[], ruim: 0, jogados: 0, parado: 0 }, on = new Set<Soldier>(), M = marcha(s); fogo(s, t, 14, 3);
  let i = 0; roda(s, 100, () => { M.ve(); let n = 0; if (++i % 10 === 0 && s.wild.burning.some((q) => ate(t, (q % FW) * FC + 1, ((q / FW) | 0) * FC + 1) < 3)) R.perto += 0.5; for (const f of s.balde.fainas.values()) { n++; const m = f.s; R.quem.add(m); if (m.rank || m.gun || m.medic || m.c !== c) R.ruim++; if (f.fase === "vai" && !on.has(m)) { on.add(m); R.sai.push(s.t); } if (f.fase !== "foge") { R.frente = Math.max(R.frente, (m.x - t.a.x) * t.fx + (m.z - t.a.z) * t.fz); R.longe = Math.max(R.longe, ate(t, m.x, m.z)); } } R.max = Math.max(R.max, n); for (const e of s.events) if (e.k === "agua") R.tiro.push(H(e.tx - e.x, e.tz - e.z)); else if (e.k === "burn" && R.quem.has(s.men[e.id])) R.queima++; });
  R.moveis = s.homes.burned - m0; R.jogados = s.balde.conta.jogados; R.parado = M.R.parado; return R;
};
{ // o fogo pequeno que chega à vala
  const C = [0, 1, 2].map((k) => prova(k, false)), S = [0, 1, 2].map((k) => prova(k, true)), so = (L: { perto: number; moveis: number }[], k: "perto" | "moveis") => L.reduce((a, r) => a + r[k], 0), T = C.flatMap((r) => r.tiro);
  ok(C.every((r) => r.jogados >= 3), `todas as três valas combatem o fogo: ${C.map((r) => r.jogados).join(", ")} baldes jogados`); ok(so(C, "perto") < so(S, "perto") * 0.6 && so(C, "moveis") <= so(S, "moveis") * 0.5, `chamas a menos de 3 m da vala por ${so(C, "perto")} s, ${so(C, "moveis")} móveis queimados; sem baldes, ${so(S, "perto")} s e ${so(S, "moveis")}`);
  ok(C.every((r) => r.max >= 2 && r.max <= 4 && !r.ruim), `de 2 a 4 homens de cada vez (${C.map((r) => r.max).join(", ")}), só soldados soltos da companhia`); ok(T.length > 8 && Math.min(...T) > 2.2 && Math.max(...T) < 4.3, `jogam de ${Math.min(...T).toFixed(1)} a ${Math.max(...T).toFixed(1)} m`);
  ok(C.every((r) => !r.queima), "nenhum dos que combatem o fogo se queima"); ok(C.every((r) => r.parado < 0.5), `passo parado contra parede: ${C.map((r) => r.parado.toFixed(1)).join(", ")} s`); ok(C.every((r) => r.frente < 4.5 && r.longe < 14), `não passam de ${Math.max(...C.map((r) => r.frente)).toFixed(1)} m à frente da vala, nem de ${Math.max(...C.map((r) => r.longe)).toFixed(1)} m dela`);
  ok(C.every((r) => new Set(r.sai.map((t) => t.toFixed(1))).size >= r.sai.length - 1), "cada um sai na sua hora");
}
{ // fogo largo, barril seco: quem espera tem o seu lugar, e não vai mais gente do que a água comporta
  let min = 9, parado = 0, espera = 0, jog = 0; for (const [d, v] of [[14, [1, 250, 235, Math.PI / 2]], [9, [3, 200, 285, Math.PI]]] as [number, [number, number, number, number]][]) { const { s, t } = vala(...v, true), B = s.balde, M = marcha(s); fogo(s, t, d, 12); roda(s, 130, () => { M.ve(); const L = [...B.fainas.values()].filter((f) => f.fase !== "ouve" && f.fase !== "foge" && f.s.v < 0.05 && H(f.s.x - f.a.x, f.s.z - f.a.z) < 4); for (const f of L) { if (f.fase === "vai" || f.fase === "volta") espera += 0.05; for (const g of L) if (g.s.id > f.s.id) min = Math.min(min, H(f.s.x - g.s.x, f.s.z - g.s.z)); } }); parado += M.R.parado; jog += B.conta.jogados; }
  ok(jog > 15 && min >= 0.4 && parado < 1 && espera < 40, `fogo largo, ${jog} baldes: homens parados junto ao barril a ${min.toFixed(2)} m ou mais, ${espera.toFixed(0)} s de espera, ${parado.toFixed(1)} s de passo parado`);
}
{ // a companhia recuou para uma vala atrás; o barril ficou na da frente
  for (const [n, x, z, f] of [[3, 200, 285, Math.PI], [1, 250, 235, Math.PI / 2]]) { const { s, c, t } = vala(n, x, z, f, true), X = (t.a.x + t.b.x) / 2 - t.fx * 30, Z = (t.a.z + t.b.z) / 2 - t.fz * 30, u = s.ter.addTrench(0, X, Z, f, 30, 1); for (const q of u.st) s.ter.digStation(q, 1); s.order(c, "hold", X, Z, { face: f }); let k = 0; while (k++ < 60 && (c.moving || c.trench !== u || !c.dug)) roda(s, 1); roda(s, 10); const h = s.balde.conta.homens, F = Math.max(...s.balde.aguas.filter((a) => a.k === "comodo").map((a) => (a.x - u.a.x) * u.fx + (a.z - u.a.z) * u.fz)); let nota = 0; fogo(s, u, 9, 4); roda(s, 60, () => { for (const q of s.balde.focos) if (q.t === u) nota = Math.max(nota, q.nota); });
    ok(c.trench === u && F > 10 && nota > 0.4 && s.balde.conta.homens === h, `barril a ${F.toFixed(0)} m à frente da vala, fogo no meio (nota ${nota.toFixed(2)}): ${s.balde.conta.homens - h} homens saem`); }
}
{ // o posto de enfermaria, defendido pela companhia que está perto dele
  const cena = (sem: boolean) => { const s = new Sim(0, 3); s.commanders.length = 0; for (const g of s.art.guns) s.art.cease(g); const c = s.cos.find((q) => q.side === 0 && !q.eng && !q.cav && !q.band)!, M = s.med[0]; for (const m of s.men) if (m.c !== c && m.c !== M.c) m.st = "gone"; for (const t of [...s.ter.trenches]) s.ter.remove(t); if (sem) s.balde.tick = () => {};
    let x = 0, z = 0; for (let k = 0; k < 60 && !M.postos.L.length; k++) { x = 215 + (k % 10) * 8; z = 200 + ((k / 10) | 0) * 8; M.postos.abre(x, z); } const p = M.postos.L[0], limpa = () => { for (const m of s.men) if (m.side === 1) m.st = "gone"; }; /* sem artilheiros nem cozinheiros inimigos à vista: quem está atirando não sai */ s.order(c, "hold", p.x - 32, p.z, { face: Math.PI }); while (s.t < 200 && p.st !== "pronto") roda(s, 2); roda(s, 40, limpa); const F = s.wild; for (let a = -16; a <= 24; a++) for (let b = -16; b <= 16; b++) { const i = casa(p.x + a, p.z + b); F.fuel[i] = 0.8; F.ash[i] = 0; } for (const q of F.trees) if (H(q.x - p.x, q.z - p.z) < 50) q.char = 1; for (let b = -2; b <= 2; b++) F.ignite(p.x + 15, p.z + b, true); let q = 0; roda(s, 70, () => { limpa(); for (const e of s.events) if (e.k === "burn") q++; }); return { d: p.dano, st: p.st, j: s.balde.conta.jogados, q, h: s.balde.conta.homens }; };
  const a = cena(false), b = cena(true); ok(a.j >= 3 && !a.q && a.d < 0.2 && b.d > 0.9, `posto de enfermaria: ${a.h} homens, ${a.j} baldes, estrago ${a.d.toFixed(2)}; sem baldes, ${b.d.toFixed(2)}`);
}
/** Inimigos à vista, de pé, a `d` metros à frente da vala. */
const inimigo = (s: Sim, t: Trench, d: number) => { const e = s.cos.find((o) => o.side === 1 && !o.cav && !o.band)!; e.men.slice(0, 12).forEach((m, k) => { m.st = "ok"; m.x = m.px = m.gx = (t.a.x + t.b.x) / 2 + t.fx * d + t.ux * (k - 6) * 1.5; m.z = m.pz = m.gz = (t.a.z + t.b.z) / 2 + t.fz * d + t.uz * (k - 6) * 1.5; m.ammo = 0; m.spotT = 1e6; m.mor = 100; }); s.order(e, "hold", e.men[0].x, e.men[0].z, {}); return e; };
{ // o inimigo aparece: largam os baldes; e com ele à vista ninguém sai
  const { s, c, t } = cenas[1]; fogo(s, t, 9, 5); let k = 0; while (k++ < 40 && ![...s.balde.fainas.values()].some((f) => f.cheio)) roda(s, 1); const n = s.balde.fainas.size; inimigo(s, t, 55); roda(s, 2.5); const m = c.men.filter((q) => q.off?.k === "balde").length; ok(n >= 2 && m === 0 && s.balde.caidos.length > 0, `inimigo a 55 m: dos ${n} com balde, ${m} continuam; ${s.balde.caidos.length} baldes ficam no chão`);
  const h = s.balde.conta.homens; roda(s, 20); ok(s.balde.conta.homens === h, "com o inimigo à vista ninguém sai para apagar fogo");
}
{ // inimigo conhecido a menos de 200 m: ninguém sai. Quem já saiu só larga quando ele chega a 130 m
  for (const d of [110, 150]) { const { s, t } = vala(3); inimigo(s, t, d); roda(s, 5); const h = s.balde.conta.homens; fogo(s, t, 9, 5); roda(s, 40); ok(s.balde.conta.homens === h, `inimigo a ${d} m: ${s.balde.conta.homens - h} homens saem`); }
  const some = (d: number) => { const { s, t } = vala(1, 250, 235, Math.PI / 2); fogo(s, t, 9, 5); let k = 0; while (k++ < 40 && ![...s.balde.fainas.values()].some((f) => f.tem)) roda(s, 1); const n = s.balde.fainas.size; inimigo(s, t, d); roda(s, 2.5); return [n, s.balde.fainas.size]; }, a = some(120), b = some(165); ok(a[0] >= 2 && !a[1] && b[0] >= 2 && b[1] >= 2, `já na faina: inimigo a 120 m, de ${a[0]} ficam ${a[1]}; a 165 m, de ${b[0]} ficam ${b[1]}`);
}
{ // ordem de marcha
  const { s, c, t } = cenas[2]; fogo(s, t, 9, 5); let k = 0; while (k++ < 40 && s.balde.fainas.size < 2) roda(s, 1); const n = s.balde.fainas.size; s.order(c as Company, "move", 200, 320); roda(s, 1.1); ok(n >= 2 && !s.balde.fainas.size && !c.men.some((m) => m.off?.k === "balde"), `ordem de marcha: os ${n} largam e seguem a companhia`);
}
{ // repetir a mesma semente dá a mesma história
  const f = () => { const { s, t } = vala(1, 250, 235, Math.PI / 2); fogo(s, t, 12, 4); roda(s, 40); return s.men.reduce((a, m) => a + m.x * 3 + m.z, 0) + ":" + JSON.stringify(s.balde.conta); }; ok(f() === f(), "mesma semente, mesmo resultado");
}
process.exit(bad ? 1 : 0);
