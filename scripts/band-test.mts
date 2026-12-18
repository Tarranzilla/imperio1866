// Banda de música: quem ouve tem menos medo; sem músicos ou longe, o efeito acaba.
import { Sim } from "../lib/sim/sim.ts";
import { TUNES, type Tune } from "../lib/sim/band.ts";
import type { Company } from "../lib/sim/types.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
const setup = (seed: number, keep = [4, 16]) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const g of s.art.guns) s.art.cease(g); const b = s.band.c!; for (const c of s.cos) if (c !== b && !keep.includes(c.id)) { c.n0 = 0; for (const m of c.men) m.st = "gone"; } return s; };
const put = (s: Sim, c: Company, x: number, z: number, f: number) => { for (const m of c.men) { const a = m.x - c.cx, b = m.z - c.cz; m.x = m.px = m.gx = x + a; m.z = m.pz = m.gz = z + b; m.face = f; } c.cx = c.gx = x; c.cz = c.gz = z; c.h = f; s.order(c, "hold", x, z, { face: f }); };
const run = (s: Sim, t: number, f?: () => void) => { for (let i = 0; i < t * 20; i++) { s.winner = -1; s.step(); s.events.length = 0; f?.(); } };
/** Uma companhia em campo aberto contra duas, que atiram e depois carregam: quantos fogem, e como fica a moral? */
const stand = (tune: Tune | null) => { let fled = 0, mor = 0, n = 0; const G = 24; for (let k = 0; k < G; k++) { const s = setup(30 + k, [4, 16, 17]), c = s.cos[4], e = [s.cos[16], s.cos[17]]; s.band.on = !!tune; if (tune) s.band.tune = tune; put(s, c, 300, 215, Math.PI); e.forEach((q, i) => put(s, q, 285 + i * 30, 160, 0)); put(s, s.band.c!, 300, 245, Math.PI); const F = new Set<number>(); run(s, 45, () => { if (c.active) { mor += c.mor; n++; } for (const m of c.men) if (m.st === "rout") F.add(m.id); }); for (const q of e) s.order(q, "charge", c.cx, c.cz, { tc: c }); run(s, 30, () => { for (const m of c.men) if (m.st === "rout") F.add(m.id); }); fled += F.size; } return { fogem: +(fled / G).toFixed(2), moral: +(mor / n).toFixed(1) }; };
const base = stand(null), S = Object.fromEntries((Object.keys(TUNES) as Tune[]).map((k) => [k, stand(k)])) as Record<Tune, typeof base>;
console.log("      sem música", base, S); ok("samba sobe a moral sob fogo", S.samba.moral > base.moral + 5); ok("com qualquer toque, menos gente foge", Object.values(S).every((q) => q.fogem < base.fogem * 0.85));
{ // alcance, mortes e silêncio
  const s = setup(5), b = s.band; put(s, s.cos[4], 300, 300, Math.PI); put(s, s.cos[16], 300, 30, 0); put(s, b.c!, 300, 330, Math.PI); run(s, 12); const near = s.cos[4].music; ok("perto, ouve quase tudo", near > 0.8, near.toFixed(2)); ok("o inimigo não ganha nada", s.cos[16].music === 0);
  put(s, b.c!, 420, 330, Math.PI); run(s, 2); ok("a 120 m, nada", s.cos[4].music === 0); put(s, b.c!, 300, 330, Math.PI); for (const m of b.c!.men.slice(0, 8)) m.st = "dead"; run(s, 12); const few = s.cos[4].music; ok("com menos músicos, menos efeito", few > 0.3 && few < near - 0.15, few.toFixed(2)); for (const m of b.c!.men.slice(0, 12)) m.st = "dead"; run(s, 12); ok("com dois músicos, silêncio", !b.playing && s.cos[4].music === 0);
}
{ // não combate: atacar vira acompanhar de longe; inimigo perto, recua
  const s = setup(6), b = s.band.c!; put(s, b, 300, 250, Math.PI); put(s, s.cos[16], 300, 120, 0); s.order(b, "attack", 300, 120); run(s, 60); ok("ordem de ataque para antes do inimigo", Math.hypot(b.cx - 300, b.cz - 120) > 45, b.cz.toFixed(0)); ok("ninguém da banda atira", b.men.every((m) => m.ammo === 20)); s.order(b, "entrench", b.cx, b.cz); run(s, 3); ok("não ocupa trincheira", !b.trench);
}
{ // campo novo: no caso anterior a banda pode ter morrido antes
  const s = setup(6), b = s.band.c!; put(s, b, 300, 250, Math.PI); put(s, s.cos[16], 300, 222, 0); run(s, 9); ok("inimigo em cima: recua", b.order.k === "retreat" || b.cz > 258, b.order.k);
}
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
