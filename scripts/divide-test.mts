// Várias companhias na mesma vala: a que chega fica onde se clicou, a que estava não sai, e todas cabem. Uso: node scripts/divide-test.mts
import { reparte, vagas } from "../lib/sim/guarnicao.ts";
import { Sim } from "../lib/sim/sim.ts";
import type { Company, Soldier } from "../lib/sim/types";
import type { Trench } from "../lib/sim/terrain";
const NOME = ["da frente", "de trás", "dupla"]; let bad = 0; const ok = (b: boolean, t: string) => { console.log(`${b ? "ok   " : "FALHA"} ${t}`); if (!b) bad++; };
const H = Math.hypot, anda = (s: Sim, seg: number, cada?: () => void) => { const e = s.t + seg; while (s.t < e) { s.winner = -1; s.step(); s.events.length = 0; cada?.(); } };
const campo = (seed: number, ids: number[]) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const g of s.art.guns) { s.art.cease(g); for (const m of g.crew) { m.gun = null; m.st = "gone"; } } for (const m of s.men) if (m.medic || !ids.includes(m.c.id)) m.st = "gone"; else m.sleep = m.food = 1; for (const t of [...s.ter.trenches]) s.ter.remove(t); return s; };
const poe = (s: Sim, c: Company, x: number, z: number, face = Math.PI) => { c.men.forEach((m, k) => { m.x = m.px = m.gx = x + ((k % 12) - 5.5) * 1.3; m.z = m.pz = m.gz = z + ((k / 12) | 0) * 1.3; m.sleep = m.food = 1; }); c.watch = "vigilia"; c.cx = c.gx = x; c.cz = c.gz = z; s.order(c, "hold", x, z, { face }); };
const vala = (s: Sim, x: number, z: number, L: number, dois = false) => { const n = Math.round(L / 1.25), t = s.ter.addSeg(0, { x: x - L / 2, z }, { x: x + L / 2, z }, Math.PI, n, 0, dois); for (const q of t.st) s.ter.digStation(q, 1); s.ter.navDirty = true; return t; };
const de = (c: Company) => c.men.filter((m) => m.st === "ok" && !m.off && !m.away), metro = (s: Sim, t: Trench, m: Soldier) => s.ao(t, m.x, m.z), fora = (t: Trench, m: Soldier) => (m.x - t.a.x) * t.fx + (m.z - t.a.z) * t.fz, dentro = (t: Trench, c: Company) => c.men.filter((m) => m.st === "ok" && (m.off || m.away || (fora(t, m) > -1.7 && fora(t, m) < 1.5))).length; // quem foi comer, dormir ou ajeitar a vala tem o lugar guardado
const media = (s: Sim, t: Trench, c: Company) => { const L = de(c).map((m) => metro(s, t, m)); L.sort((a, b) => a - b); return L[L.length >> 1]; }; // o homem do meio
const aperto = (L: Soldier[]) => { let v = 9; for (const a of L) for (const b of L) if (a !== b) v = Math.min(v, H(a.x - b.x, a.z - b.z)); return v; };

{ // a conta, sem campo
  const P = (id: number, n: number, a: number, peso = 1) => ({ id, n, a, peso }), larg = (q: { x: number; w: number }) => [q.x - q.w / 2, q.x + q.w / 2];
  const a = reparte(100, [P(0, 24, 20, 2), P(1, 24, 75)]); ok(a.every((q) => q.f === 0 && q.e === 0.85) && Math.abs(a[0].x - 20) < 0.01 && Math.abs(a[1].x - 75) < 0.01, "vala longa: cada uma folgada, exatamente onde foi posta");
  const b = reparte(24, [P(0, 24, 12, 2), P(1, 24, 12)]); ok(b.every((q) => q.cabem === 24 && Math.abs(q.x - 12) < 0.01) && b[0].f === 0 && b[1].f === 1, "vala curta: a que chega forma a segunda fileira, a que estava fica no parapeito");
  const c = reparte(24, [P(0, 40, 12, 2), P(1, 40, 12)]); ok(c.reduce((q, o) => q + o.cabem, 0) < 80 && c.every((q) => q.cabem > 20), `vala cheia: cabem ${c.map((q) => q.cabem).join(" e ")} de 40, o resto fica de reserva`);
  let mal = 0; for (let k = 0; k < 400; k++) { const L = 12 + ((k * 7.3) % 110), G = Array.from({ length: 1 + (k % 5) }, (_, i) => P(i, 6 + ((k * 13 + i * 11) % 35), ((k * 17.7 + i * 31.1) % 1000) / 1000 * L)), R = reparte(L, G, k % 7 === 0); R.sort((p, q) => p.x - q.x); R.forEach((q, i) => { const [u, v] = larg(q); if (u < -0.02 || v > L + 0.02 || R.some((o) => o !== q && (o.f === q.f || o.f === 2 || q.f === 2) && u < larg(o)[1] - 0.02 && v > larg(o)[0] + 0.02) || vagas(q, q.cabem, L).length !== q.cabem) mal++; }); if (R.length !== G.length) mal++; } ok(!mal, `400 valas ao acaso: ninguém fora da vala nem por cima do outro (${mal})`);
}
{ // clicou aqui, fica aqui
  const s = campo(1, [4]), c = s.cos[4], t = vala(s, 250, 240, 60), E: number[] = [], no: number[] = []; poe(s, c, 250, 262); anda(s, 2); for (const u of [12, 48, 30]) { s.guarnece(t, 0, [c], u); anda(s, 28); E.push(Math.abs(c.trecho!.x - u)); no.push(de(c).filter((m) => H(m.x - s.slot(m)[0], m.z - s.slot(m)[1]) < 0.8).length / de(c).length); } ok(E.every((e) => e < 0.6) && no.every((q) => q > 0.8) && dentro(t, c) >= 23, `uma companhia numa vala de 60 m: fica a ${E.map((e) => e.toFixed(1)).join(", ")} m do ponto clicado, com ${no.map((q) => Math.round(q * 100)).join(", ")}% no lugar em 28 s`);
}
{ // a segunda não tira a primeira
  for (const [L, u, nome] of [[60, 30, "longa, clicando em cima de quem está"], [60, 50, "longa, clicando ao lado"], [24, 12, "curta"]] as const) {
    const s = campo(2, [4, 5]), a = s.cos[4], b = s.cos[5], t = vala(s, 250, 240, L); poe(s, a, 250, 250); poe(s, b, 262, 312); anda(s, 1); s.guarnece(t, 0, [a], L / 2); anda(s, 40); const p = new Map(de(a).map((m) => [m, [m.x, m.z]])), v = s.previa(t, 0, [b], u); let min = 99; s.guarnece(t, 0, [b], u); anda(s, 75, () => { min = Math.min(min, dentro(t, a)); });
    const an = [...p].map(([m, q]) => H(m.x - q[0], m.z - q[1])), prev = de(b).map((m) => Math.min(...v.map((q) => H(q.x - m.x, q.z - m.z)))).sort((x, y) => x - y);
    ok(a.trench === t && b.trench === t && min >= 18 && dentro(t, b) >= 22 && dentro(t, a) >= 22 && a.trecho!.f === 0, `vala ${nome}: ${dentro(t, a)} e ${dentro(t, b)} homens dentro, ninguém expulso (mínimo ${min}); quem estava andou ${(an.reduce((x, y) => x + y, 0) / an.length).toFixed(1)} m; o trecho da que chegou começa a ${Math.max(0, Math.abs(b.trecho!.x - u) - b.trecho!.w / 2).toFixed(1)} m do clique; fileiras ${NOME[a.trecho!.f]} e ${NOME[b.trecho!.f]}`);
    ok(aperto([...de(a), ...de(b)]) > 0.3, `   distância mínima entre dois homens: ${aperto([...de(a), ...de(b)]).toFixed(2)} m`); ok(prev[Math.floor(prev.length * 0.8)] < 0.9, `   os pontos mostrados antes do clique são onde eles ficam (${prev[Math.floor(prev.length * 0.8)].toFixed(2)} m)`);
    if (L === 24) { s.order(a, "move", 250, 290); anda(s, 40); ok(b.trecho?.f === 0 && dentro(t, b) >= 19, `   quando uma sai, a outra passa ao parapeito: ${dentro(t, b)} dentro`); }
  }
}
{ // três de uma vez
  const s = campo(3, [4, 5, 6]), L = [4, 5, 6].map((i) => s.cos[i]), t = vala(s, 250, 240, 44); L.forEach((c, i) => poe(s, c, 230 + i * 20, 268)); anda(s, 1); s.guarnece(t, 0, L, 22); anda(s, 70); const M = L.map((c) => media(s, t, c)); ok(L.every((c) => c.trench === t && dentro(t, c) >= 22), `três companhias de uma vez em 44 m: ${L.map((c) => dentro(t, c)).join(", ")} homens dentro, centros em ${M.map((m) => m.toFixed(0)).join(", ")} m, fileiras: ${L.map((c) => NOME[c.trecho!.f]).join(", ")}`);
}
{ // valas emendadas, como o fosso: um batalhão toma os pedaços vizinhos
  const s = campo(6, [4, 5, 6, 7]), L = [4, 5, 6, 7].map((i) => s.cos[i]), V = [0, 1, 2, 3].map((i) => vala(s, 214 + i * 24, 240, 24)); L.forEach((c, i) => poe(s, c, 220 + i * 20, 268)); anda(s, 1); const v = s.previa(V[1], 0, L, 12); s.guarnece(V[1], 0, L, 12); anda(s, 50); ok(new Set(L.map((c) => c.trench)).size === 4 && L.every((c) => c.trecho?.f === 0 && dentro(c.trench!, c) >= 23) && v.length === 96, `quatro companhias no fosso de quatro pedaços: uma em cada (${L.map((c) => V.indexOf(c.trench!)).join(", ")}), todas no parapeito`);
  s.guarnece(V[1], 0, [L[3]], 12); anda(s, 45); ok(L[3].trench === V[1] && L.filter((c) => c.trench === V[1]).length === 2, "uma só vai aonde se clicou, mesmo com gente lá");
}
{ // vala de dois lados
  const s = campo(4, [4, 5]), a = s.cos[4], b = s.cos[5], t = vala(s, 250, 240, 36, true); poe(s, a, 245, 252); poe(s, b, 258, 270); anda(s, 1); s.guarnece(t, 0, [a], 9); anda(s, 45); s.guarnece(t, 0, [b], 28); anda(s, 60); ok(dentro(t, a) >= 23 && dentro(t, b) >= 23 && Math.abs(media(s, t, a) - 9) < 2.5 && Math.abs(media(s, t, b) - 28) < 2.5, `dois lados: ${dentro(t, a)} e ${dentro(t, b)} homens, centros em ${media(s, t, a).toFixed(0)} e ${media(s, t, b).toFixed(0)} m`);
}
{ // a segunda fileira também atira
  const s = campo(5, [4, 5, 13]), a = s.cos[4], b = s.cos[5], e = s.cos[13], t = vala(s, 250, 240, 20); poe(s, a, 245, 250); poe(s, b, 258, 264); anda(s, 1); s.guarnece(t, 0, [a, b], 10); anda(s, 50); const f = new Set<Soldier>(); poe(s, e, 250, 178, 0); for (const m of e.men) { m.ammo = 0; m.brave = 1; } anda(s, 45, () => { for (const m of e.men) { m.mor = 90; m.spotT = s.t; } for (const c of [a, b]) for (const m of c.men) if (m.fireT > s.t - 0.1) f.add(m); }); const F = [...f], tras = F.filter((m) => m.back > 0.5).length; ok(F.length - tras >= 10 && tras >= 8, `sob fogo, atiram ${F.length - tras} da primeira fileira e ${tras} da segunda`);
}
{ // baixas, "firmar" e luta não desfazem a arrumação
  const s = campo(7, [4, 5]), a = s.cos[4], b = s.cos[5], t = vala(s, 250, 240, 24); poe(s, a, 245, 250); poe(s, b, 258, 264); anda(s, 1); s.guarnece(t, 0, [a, b], 12); anda(s, 45); s.guarnece(t, 0, [a, b], 12); anda(s, 5); let troca = 0, muda = 0, n = 0;
  for (let k = 0; k < 6; k++) { const v = new Map([...de(a), ...de(b)].map((m) => [m, [m.at, m.back]])), c = k % 2 ? a : b; for (const m of de(c).slice(3 + k * 2, 5 + k * 2)) m.st = "gone"; anda(s, 3); for (const [m, [u, f]] of v) if (m.st === "ok") { n++; if (Math.abs(m.back - f) > 0.5) troca++; else if (Math.abs(m.at - u) > 0.6) muda++; } } ok(troca <= n * 0.04 && muda <= n * 0.12, `seis vezes duas baixas: de ${n} lugares, ${troca} trocas de fileira e ${muda} mudanças de lugar`);
  const q = campo(8, [4]), c = q.cos[4], T = vala(q, 250, 240, 60); poe(q, c, 250, 262); anda(q, 1); q.guarnece(T, 0, [c], 12); anda(q, 40); q.order(c, "hold", c.cx, c.cz, { face: Math.PI }); anda(q, 15); ok(c.trench === T && Math.abs(c.trecho!.x - 12) < 1, `"parar e firmar" mantém o lugar clicado (metro ${c.trecho?.x.toFixed(0)})`);
  const r = campo(9, [4, 5, 13]), x = r.cos[4], y = r.cos[5], e = r.cos[13], V = vala(r, 250, 240, 60); poe(r, x, 245, 250); poe(r, y, 258, 264); anda(r, 1); r.guarnece(V, 0, [x, y], 30); anda(r, 45); poe(r, e, 250, 240, 0); e.men.forEach((m, k) => { if (k > 4) m.st = "gone"; m.ammo = 0; }); anda(r, 100); ok(x.trench === V && y.trench === V, "inimigos entram na vala: depois da luta, as duas companhias voltam para ela");
}
{ // reserva não recua sem fim
  const s = campo(10, [4, 5, 6]), L = [4, 5, 6].map((i) => s.cos[i]), t = vala(s, 250, 240, 20); L.forEach((c, i) => poe(s, c, 240 + i * 10, 262)); anda(s, 1); s.guarnece(t, 0, L, 10); anda(s, 40); for (let k = 0; k < 8; k++) { for (const c of L) c.layoutN = -1; anda(s, 2); } const R = L.flatMap((c) => c.men.filter((m) => m.back > 1.3).map((m) => m.back)); ok(R.length > 0 && Math.max(...R) < 7, `três companhias em 20 m: ${R.length} na reserva, a no máximo ${Math.max(...R).toFixed(1)} m`);
}
{ // dois lados, inimigo pelas costas: a companhia pende para lá mesmo com lugar marcado
  const s = campo(11, [4, 13]), c = s.cos[4], e = s.cos[13], t = vala(s, 250, 240, 60, true); poe(s, c, 250, 252); anda(s, 1); s.guarnece(t, 0, [c], 20); anda(s, 30); const lado = t.fz > 0 ? -1 : 1; poe(s, e, 250, 240 + lado * 90, lado > 0 ? Math.PI : 0); for (const m of e.men) { m.ammo = 0; m.mor = 90; } anda(s, 25, () => { for (const m of e.men) m.spotT = s.t; e.moving = false; }); const n = de(c).filter((m) => m.tras).length; ok(n >= 15, `vala de dois lados com inimigo atrás: ${n} de ${de(c).length} virados para ele`);
}
if (bad) { console.log(`${bad} FALHARAM`); process.exit(1); }
