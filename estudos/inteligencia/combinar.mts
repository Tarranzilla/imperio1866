// Quanto vale combinar? Duas companhias brasileiras atacam uma paraguaia numa vala pronta. Uso: node estudos/inteligencia/combinar.mts <modo 0 a 6> [partidas] [primeira semente]. Uma linha JSON
import { Sim } from "../../lib/sim/sim.ts";
import type { Company } from "../../lib/sim/types.ts";
const MODO = Number(process.argv[2] ?? 0), N = Number(process.argv[3] ?? 8), S0 = Number(process.argv[4] ?? 300), FIM = 270, CARGA = 120, DEF = 26, X = 250, Z = 150, Y = Z + 130; // sul ataca norte
const so = (seed: number, keep: number[]) => { const s = new Sim(0, seed); s.commanders.length = 0; for (const q of s.art.guns) { s.art.cease(q); for (const m of q.crew) { m.gun = null; m.st = "gone"; } } for (const c of s.cos) if (!keep.includes(c.id)) { c.n0 = 0; for (const m of c.men) m.st = "gone"; } return s; };
const poe = (s: Sim, c: Company, x: number, z: number, face: number) => { for (const m of c.men) { m.x = m.px = x + (m.id % 14) * 1.2 - 8; m.z = m.pz = z + (m.id % 2); } c.gx = c.cx = x; c.gz = c.cz = z; s.order(c, "hold", x, z, { face }); };
const MODOS = ["uma companhia só", "juntas, de frente", "a segunda 60 s depois", "uma fixa, outra pelo flanco", "fixa e flanco, sem combinar a hora", "a segunda 15 s depois", "a segunda 30 s depois"] as const;
{ const k = MODO, nome = MODOS[k];
  let tomou = 0, br = 0, py = 0, t = 0; const n0 = [0, 0];
  for (let g = 0; g < N; g++) {
    const s = so(S0 + g, [4, 5, 16]), a = s.cos[4], b = s.cos[5], e = s.cos[16]; const tr = s.ter.addTrench(1, X, Z, 0, 24, 1.25); for (const q of tr.st) q.p = 1; e.men.slice(DEF).forEach((m) => (m.st = "gone")); e.n0 = DEF; poe(s, e, X, Z, 0); s.order(e, "entrench", X, Z, { face: 0, on: tr }); poe(s, a, X - (k ? 22 : 0), Y, Math.PI); poe(s, b, X + 22, Y, Math.PI); if (!k) { b.n0 = 0; for (const m of b.men) m.st = "gone"; }
    for (let i = 0; i < 20 * 15; i++) { s.step(); s.events.length = 0; } const vivos = (c: Company) => c.men.filter((m) => m.st === "ok").length, A0 = vivos(a) + (k ? vivos(b) : 0), E0 = vivos(e); n0[0] += A0; n0[1] += E0;
    const T0 = s.t; let foi = false, tb = -1; const carga = (c: Company, t0: number) => { if (t0 >= 0 && s.t - t0 > CARGA && c.order.k !== "charge" && vivos(c) && vivos(e)) s.order(c, "charge", X, Z, { tc: e }); }; /* o jogo desiste da carga se o inimigo está longe: repete a ordem até a companhia chegar */  const flanco = k === 3 || k === 4, atraso = [0, 0, 60, 0, 60, 15, 30][k]; s.order(a, "attack", X, Z, { tc: e, face: Math.PI, role: flanco ? "fixar" : "" });
    const vai = () => { foi = true; tb = s.t; if (flanco) s.order(b, "attack", X + 14, Z - 4, { tc: e, face: -Math.PI / 2, via: { x: X + 85, z: Z + 25 }, role: "flanco" }); else s.order(b, "attack", X, Z, { tc: e, face: Math.PI }); };
    let quebrou = -1; while (s.t - T0 < FIM) { if (k && !foi && s.t - T0 >= atraso) vai(); s.step(); s.events.length = 0; carga(a, T0); if (foi) carga(b, tb); if (vivos(e) < E0 * 0.3) { quebrou = s.t - T0; break; } if (vivos(a) + (k ? vivos(b) : 0) < A0 * 0.3) break; }
    if (quebrou >= 0) { tomou++; t += quebrou; } br += A0 - vivos(a) - (k ? vivos(b) : 0); py += E0 - vivos(e);
  }
  console.log(JSON.stringify({ nome, n: N, s0: S0, atacantes: +(n0[0] / N).toFixed(0), defensores: +(n0[1] / N).toFixed(0), tomou, foraBR: +(br / N).toFixed(1), foraPY: +(py / N).toFixed(1), tempo: tomou ? Math.round(t / tomou) : null }));
}
