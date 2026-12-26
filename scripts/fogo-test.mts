// Tropa e fogo: marcha, companhia parada, inimigo de um lado, homem cercado, ferido que se arrasta e quem dorme. Uso: node scripts/fogo-test.mts
import { Sim } from "../lib/sim/sim.ts";
import type { Company, Soldier } from "../lib/sim/types";
import { FC, FD, FW } from "../lib/sim/wild.ts";
let bad = 0; const ok = (b: boolean, t: string) => { console.log(`${b ? "ok   " : "FALHA"} ${t}`); if (!b) bad++; };
const LUG = [[250, 235], [180, 225], [340, 235], [150, 250]], H = Math.hypot, um = (s: Sim) => { s.winner = -1; s.step(); s.events.length = 0; }, casa = (x: number, z: number) => ((z / FC) | 0) * FW + ((x / FC) | 0);
/** Campo sem vala nem gente, a não ser a primeira companhia. */
const campo = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const g of s.art.guns) { s.art.cease(g); for (const m of g.crew) { m.gun = null; m.st = "gone"; } } for (const m of s.men) if (m.medic || m.c !== s.cos[0]) m.st = "gone"; for (const t of [...s.ter.trenches]) s.ter.remove(t); return { s, c: s.cos[0] }; };
const poe = (s: Sim, c: Company, x: number, z: number, face: number) => { c.men.forEach((m, k) => { if (k >= 24) { m.st = "gone"; return; } m.st = "ok"; m.x = m.px = m.gx = x + ((k % 12) - 5.5) * 1.35; m.z = m.pz = m.gz = z + ((k / 12) | 0) * 1.3; m.mor = 80; m.sup = 0; }); c.active = 24; c.cx = c.gx = x; c.cz = c.gz = z; s.order(c, "hold", x, z, { face }); };
/** Fogo num retângulo. `eterno`: não anda nem se apaga. */
const fogo = (s: Sim, x0: number, x1: number, z0: number, z1: number, eterno = true) => { const F = s.wild, L: number[] = []; for (let x = x0 + 1; x < x1; x += 2) for (let z = z0 + 1; z < z1; z += 2) { F.fuel[casa(x, z)] = 1; if (F.ignite(x, z, true)) L.push(casa(x, z)); } if (eterno) { F.fuel.fill(0); for (const i of L) F.heat[i] = 1e6; for (const t of F.trees) t.char = 1; } };
/** Metros até a chama mais próxima. */
const longe = (s: Sim, m: Soldier) => { let b = 99; const X = (m.x / FC) | 0, Z = (m.z / FC) | 0; for (let j = Math.max(0, Z - 6); j <= Math.min(FD - 1, Z + 6); j++) for (let i = Math.max(0, X - 6); i <= Math.min(FW - 1, X + 6); i++) if (s.wild.heat[j * FW + i] > 0) b = Math.min(b, H(Math.max(0, Math.abs(m.x - i * FC - 1) - 1), Math.max(0, Math.abs(m.z - j * FC - 1) - 1))); return b; };
const anda = (s: Sim, c: Company, seg: number, cada: () => boolean | void = () => {}) => { const t0 = s.t, R = { t: seg, q: new Set<Soldier>(), h3: 0 }; let n = 0; while (s.t - t0 < seg) { um(s); for (const m of c.men) { if (m.st !== "ok" && m.st !== "rout") continue; if (m.burn > 0.02) R.q.add(m); if (longe(s, m) < 3 && s.ter.dig[s.ter.idx(m.x, m.z)] > -0.3) R.h3 += 0.05; } if (cada()) { if (++n > 20) { R.t = s.t - t0; break; } } else n = 0; } return R; };

{ // marcha com uma cortina de fogo no caminho, longa e curta
  let q = 0, h = 0, chega = 0, t = 0, n = 0; LUG.forEach(([x, z], k) => { for (const [de, meia] of [[55, 26], [27, 10]]) { const { s, c } = campo(10 + k); poe(s, c, x, z + de, Math.PI); anda(s, c, 1.5); fogo(s, x - meia, x + meia, z - 4, z + 4); anda(s, c, 1); s.order(c, "move", x, z - de); const r = anda(s, c, 200, () => !c.moving); q += r.q.size; h += r.h3; t += r.t; n++; if (H(c.cx - x, c.cz - z + de) < 5) chega++; } });
  ok(q <= 2 && h < 4 && chega === n, `marcha com fogo no caminho: ${chega} de ${n} companhias chegam, em ${(t / n).toFixed(0)} s; ${q} homens queimados`);
}
{ // com o inimigo de um lado, a volta é pelo outro
  let ab = 0, tot = 0; LUG.forEach(([x, z], k) => { const lado = k % 2 ? 1 : -1, { s, c } = campo(40 + k), e = s.cos.find((o) => o.side === 1)!; poe(s, c, x, z + 30, Math.PI); anda(s, c, 1.5); poe(s, e, x + lado * 75, z - 10, (-lado * Math.PI) / 2); for (const m of e.men) { m.ammo = 0; m.spotT = 1e5; } fogo(s, x - 13, x + 13, z - 4, z + 4); anda(s, c, 1.5); s.order(c, "move", x, z - 34); const foi = new Map<Soldier, number>(); anda(s, c, 120, () => { for (const m of c.men) if (m.st === "ok" && Math.abs(m.z - z) < 4) foi.set(m, Math.sign(m.x - x)); return !c.moving; }); for (const v of foi.values()) { tot++; if (v !== lado) ab++; } });
  ok(tot > 60 && ab / tot > 0.85, `com o inimigo de um lado: ${ab} de ${tot} passam pelo lado encoberto`);
}
{ // companhia parada: cede o terreno e volta
  let q = 0, h = 0, cede = 0, volta = 0, d = 0; LUG.forEach(([x, z], k) => { const { s, c } = campo(30 + k), F = s.wild; poe(s, c, x, z, Math.PI); anda(s, c, 5); for (let j = -14; j <= 14; j++) for (let i = -20; i <= 16; i++) { const o = casa(x, z) + j * FW + i; F.fuel[o] = Math.max(F.fuel[o], 0.9); } fogo(s, x + 14, x + 18, z - 8, z + 8, false); const r = anda(s, c, 130); q += r.q.size; h += r.h3; for (let i = 0; i < 260 && (F.burning.length || F.blazing.length); i++) anda(s, c, 1); anda(s, c, 40); cede += s.medo.conta.cedem; volta += H(c.cx - x, c.cz - z) < 6 ? 1 : 0; d += c.men.filter((m) => m.st === "ok" && (m.off || H(m.x - x, m.z - z) < 14)).length; });
  ok(q <= 3 && h < 60, `fogo que chega a quem está parado: ${q} de 96 queimados, ${h.toFixed(0)} homens·s a menos de 3 m`); ok(cede >= 4 && volta >= 3 && d > 80, `as companhias cedem ${cede} vezes e ${volta} de 4 voltam ao posto; ${d} homens de 96 no lugar, ou já no rancho e na barraca`);
}
{ // cercado por um anel: sai por onde é mais fino
  const { s, c } = campo(50), [x, z] = LUG[0]; poe(s, c, x, z, Math.PI); for (const m of c.men.slice(6)) m.st = "gone"; c.men.slice(0, 6).forEach((m, i) => { m.x = m.px = m.gx = x - 2 + i * 0.8; m.z = m.pz = m.gz = z; }); fogo(s, x - 8, x + 8, z - 8, z + 8); const F = s.wild; for (const i of [...F.burning]) { const X = (i % FW) * FC + 1 - x, Z = ((i / FW) | 0) * FC + 1 - z; if (Math.max(Math.abs(X), Math.abs(Z)) < 6) { F.heat[i] = 0; F.burning.splice(F.burning.indexOf(i), 1); } } anda(s, c, 25); const V = c.men.slice(0, 6); ok(V.filter((m) => m.st === "ok" && longe(s, m) > 3).length >= 5, `cercados: ${V.filter((m) => m.st === "ok" && longe(s, m) > 3).length} de 6 saem do anel de fogo`);
}
{ // cada um reage na sua hora e guarda a sua distância
  const { s, c } = campo(60), [x, z] = LUG[1]; poe(s, c, x, z, Math.PI); anda(s, c, 3); const p = c.men.map((m) => [m.x, m.z]), saiu = new Map<Soldier, number>(); fogo(s, x - 10, x + 10, z - 7, z - 3); const t0 = s.t; anda(s, c, 12, () => { c.men.forEach((m, i) => { if (m.st === "ok" && !saiu.has(m) && H(m.x - p[i][0], m.z - p[i][1]) > 0.4) saiu.set(m, s.t - t0); }); }); const T = [...saiu.values()].sort((a, b) => a - b), D = c.men.filter((m) => m.st === "ok").map((m) => longe(s, m)).sort((a, b) => a - b);
  ok(T.length > 8 && T[T.length - 1] - T[0] > 0.8, `os ${T.length} que recuam saem entre ${T[0]?.toFixed(1)} e ${T[T.length - 1]?.toFixed(1)} s`); ok(D[0] > 2.5 && D[D.length >> 1] > 5, `ficam a ${D[0].toFixed(1)} m ou mais das chamas; metade, a mais de ${D[D.length >> 1].toFixed(1)} m`);
}
{ // ferido que se arrasta não passa pelas chamas
  const { s, c } = campo(70), [x, z] = LUG[0]; poe(s, c, x, z - 14, Math.PI); for (const m of c.men.slice(3)) m.st = "gone"; const V = c.men.slice(0, 3); for (const m of V) { m.st = "down"; m.crawl = true; m.bleed = 400; m.hp = 0.1; } fogo(s, x - 14, x + 14, z - 4, z); for (let t = 0; t < 60; t += 0.05) um(s); ok(V.every((m) => m.burn < 0.2 && m.st !== "dead"), `feridos que se arrastam: queimadura ${V.map((m) => m.burn.toFixed(2)).join(", ")}`);
}
{ // ferido no meio do fogo sai de rastos, sem se levantar
  let em = 0, fora = 0; for (let k = 0; k < 4; k++) { const { s, c } = campo(60 + k), [x, z] = LUG[k]; poe(s, c, x, z + 60, Math.PI); for (const m of c.men.slice(4)) m.st = "gone"; const V = c.men.slice(1, 4); V.forEach((m, i) => { m.st = "down"; m.crawl = true; m.bleed = 500; m.hp = 0.1; m.pose = 2; m.x = x + (i - 1) * 3; m.z = z; }); fogo(s, x - 3, x + 3, z - 3, z + 3, false); for (let t = 0; t < 30; t += 0.05) { um(s); for (const m of V) if (m.st === "down" && m.pose !== 2) em++; } fora += V.filter((m) => s.wild.warmth(m.x, m.z) <= 0.2).length; } ok(em === 0 && fora >= 11, `feridos no meio do fogo: ${fora} de 12 saem de rastos, ${em} passos de pé`);
}
if (bad) { console.log(`${bad} FALHARAM`); process.exit(1); }
