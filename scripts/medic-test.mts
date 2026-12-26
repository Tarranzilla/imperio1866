// Médicos: podem ser atingidos, protegem-se e recusam resgates perigosos. Uso: node scripts/medic-test.mts
import { Sim } from "../lib/sim/sim.ts";
import type { Company, Side, Soldier } from "../lib/sim/types.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { if (!v) bad++; console.log(v ? "ok  " : "FALHOU", n, x); };
/** Só as companhias pedidas em campo, numa clareira aberta; o resto sai. */
const field = (seed: number, keep: number[]) => { const s = new Sim(-1, seed); s.mode = "treino"; s.dayOn = false; for (const c of s.cos) if (!keep.includes(c.id)) for (const m of c.men) m.st = "gone"; for (const m of s.men) if (m.gunner) m.st = "gone"; s.step(); return s; };
const put = (s: Sim, c: Company, x: number, z: number) => { c.cx = c.gx = x; c.cz = c.gz = z; c.men.forEach((m, i) => { m.x = m.px = m.gx = x + (i % 20 - 10) * 1.4; m.z = m.pz = m.gz = z + (i / 20 | 0) * 1.5; }); s.order(c, "hold", x, z, { face: c.side ? 0 : Math.PI }); c.noTrench = 1e9; };
const down = (m: Soldier, x: number, z: number) => { Object.assign(m, { x, z, px: x, pz: z, st: "down", crawl: false, bleed: 1e4, pose: 2, act: "idle", hp: 0.1 }); };
/** Terreno sem mato em volta. */
const open = (s: Sim) => { let b = [0, 0], bv = 1e9; for (let z = 170; z < 260; z += 10) for (let x = 120; x < 400; x += 10) { let n = 0; for (let a = -40; a <= 40; a += 8) for (let c = -40; c <= 40; c += 8) { const y = s.ter.at(x + a, z + c); n += y < 0.4 ? 3 : 0; n += s.ter.cov[s.ter.idx(x + a, z + c)] > 0 ? 1 : 0; } if (n < bv) { bv = n; b = [x, z]; } } return b; };
{ // um tiro acerta, fere ou mata; a bala perdida também conta
  const s = field(5, [0, 12]), m = s.med[0].teams[0].a; let n = 0; while (m.st === "ok" && n < 6) { s.wound(m, s.cos[12].men[3], false); n++; } ok("padioleiro cai com 1 a 4 tiros", m.st !== "ok" && n <= 4, n);
  const q = s.med[0].teams[1].a; ok("estilhaço fere padioleiro", s.maim(q, null, 1) && (q.st as string) !== "ok");
}
{ // sem ninguém por perto, busca; com uma companhia inimiga em cima do ferido, não vai
  const go = (foes: boolean) => { const s = field(6, [0, 12]), [x, z] = open(s); put(s, s.cos[0], x, Math.min(300, z + 150)); if (foes) put(s, s.cos[12], x, z - 38); else for (const m of s.cos[12].men) m.st = "gone"; const w = s.cos[0].men[5]; down(w, x, z); let sent = 0; for (let k = 0; k < 20 * 60; k++) { s.events.length = 0; if (foes) for (const e of s.cos[12].men) { e.spotT = s.t; e.ammo = 0; } s.step(); if (s.med[0].teams.some((t) => t.w === w)) sent++; if (foes && w.st === "down") { w.x = x; w.z = z; } } return { sent, st: w.st, refused: s.med[0].refused }; };
  const a = go(false), b = go(true); ok("ferido em lugar calmo: a dupla vai", a.sent > 100, JSON.stringify(a)); ok("ferido sob a mira de uma companhia: ninguém vai", b.sent < 60 && b.refused > 0, JSON.stringify(b));
}
{ // surpreendida no caminho, a dupla se abriga; passado o perigo, volta ao trabalho
  const s = field(7, [0]), [x, z] = open(s); put(s, s.cos[0], x, Math.min(300, z + 100)); const w = s.cos[0].men[5]; down(w, x, z); let t = null as null | (typeof s.med)[0]["teams"][0]; for (let k = 0; k < 20 * 90 && !(t && t.st === "go" && t.a.v > 1 && Math.hypot(t.a.x - w.x, t.a.z - w.z) < 90); k++) { s.step(); t = s.med[0].teams.find((q) => q.w === w) ?? null; }
  ok("a dupla saiu", !!t); if (t) { t.a.sup = t.b.sup = 0.8; t.a.hitT = s.t; for (let k = 0; k < 40; k++) s.step(); ok("sob fogo, esconde-se", (t.st as string) === "hide", t.st); for (let k = 0; k < 60; k++) s.step(); ok("no abrigo, fica deitada ou agachada", t.a.pose > 0 && t.b.pose > 0, `${t.a.pose} ${t.b.pose}`); for (let k = 0; k < 20 * 100 && w.st === "down" && w.lift < 0.5; k++) s.step(); ok("passado o perigo, busca o ferido", w.lift >= 0.5 || w.st !== "down", `${w.st} ${w.lift.toFixed(2)}`); }
}
{ // batalha inteira: há baixas, há recusas, há resgates, e as duplas se refazem
  let hit = 0, solo = 0; const J = [5, 6].map((semente) => { const s = new Sim(-1, semente), was = new Map<number, string>(); while (s.t < 480) { s.winner = -1; s.step(); /* a alta só vem depois de minutos de hospital: a batalha segue mesmo decidida */ s.events.length = 0; for (const M of s.med) { for (const m of M.c.men) { if ((was.get(m.id) ?? "ok") === "ok" && (m.st === "down" || m.st === "dead")) hit++; was.set(m.id, m.st); } for (const t of M.teams) if (t.w && t.st === "carry" && (t.a.st !== "ok" || t.b.st !== "ok")) solo++; } } return s; });
  const f = (g: (m: Sim["med"][0]) => number) => J.reduce((v, s) => v + g(s.med[0]) + g(s.med[1]), 0); ok("na batalha: médicos atingidos, poucos", hit / J.length <= 30, hit / J.length); ok("recusas e abrigos", f((m) => m.refused) > 0 && f((m) => m.hid) > 0, `${f((m) => m.refused)} e ${f((m) => m.hid)}`); ok("ainda trazem feridos de volta", f((m) => m.returned) >= 24, f((m) => m.returned)); ok("ninguém carrega sozinho", solo <= 4, solo);
}
{ // partida de verdade, com uma pessoa no comando que não dá ordens: a tropa se vê construindo
  const s = new Sim(0, 102); let work = 0, n = 0; while (s.t < 420 && s.winner < 0) { s.step(); s.events.length = 0; if (Math.round(s.t * 20) % 40) continue; n++; if (s.men.some((m: Soldier) => m.side === (0 as Side) && m.off?.k === "obra")) work++; }
  const L = s.homes.items.filter((o) => !o.side && o.p >= 1).length; ok("numa partida real, o lado do jogador constrói", work / n > 0.2 && L >= 4, `obra visível em ${Math.round((100 * work) / n)}% do tempo, ${L} peças prontas em ${Math.round(s.t)} s`);
}
console.log(bad ? `${bad} falha(s)` : "tudo certo"); process.exit(bad ? 1 : 0);
