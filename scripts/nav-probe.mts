// Estudo de navegação: mede como as companhias andam até um ponto em tempo de paz.
// node scripts/nav-probe.mts [n]   — n ordens de marcha sorteadas no lado brasileiro
import { Sim } from "../lib/sim/sim.ts";
import { NC, NW } from "../lib/sim/terrain.ts";
import type { Company } from "../lib/sim/types.ts";

const peace = (seed: number) => { const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; s.living = false; for (const g of s.art.guns) s.art.cease(g); for (const m of s.men) if (m.side) m.st = "gone"; for (const c of s.cos) c.watch = "vigilia"; return s; };
const put = (s: Sim, c: Company, x: number, z: number, f: number) => { for (const m of c.men) { const a = m.x - c.cx, b = m.z - c.cz; m.x = m.px = m.gx = x + a; m.z = m.pz = m.gz = z + b; } c.cx = c.gx = x; c.cz = c.gz = z; c.h = f; c.trench = null; c.noTrench = 1e9; s.order(c, "hold", x, z, { face: f }); };
const N = +(process.argv[2] ?? 24), rows: Record<string, number>[] = [];
const med = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] ?? 0; }, p90 = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length * 0.9)] ?? 0; };

for (let k = 0; k < N; k++) {
  const s = peace(100 + k), r = s.rng, c = s.cos.find((q) => q.side === 0 && !q.up && !q.band && !q.eng && q.active > 20)!;
  for (const q of s.cos) if (q !== c) for (const m of q.men) if (m.side === 0) m.st = "gone"; // sozinha no campo: mede só a navegação
  const T = s.ter; let ax = 0, az = 0, bx = 0, bz = 0, L = 0;
  for (let t = 0; t < 200; t++) { ax = r.range(40, 480); az = r.range(220, 370); bx = r.range(40, 480); bz = r.range(200, 370); L = Math.hypot(bx - ax, bz - az); if (L > 50 && L < 220 && T.at(ax, az) > 0.2 && T.at(bx, bz) > 0.2) break; }
  put(s, c, ax, az, Math.PI); for (let i = 0; i < 20 * 5; i++) { s.step(); s.events.length = 0; }
  s.order(c, "move", bx, bz, { face: Math.PI });
  const men = c.men.filter((m) => m.st === "ok"), last = new Map(men.map((m) => [m, [m.x, m.z, m.face]])), walked = new Map(men.map((m) => [m, 0])), turn = new Map(men.map((m) => [m, 0])), x0 = new Map(men.map((m) => [m, [m.x, m.z]]));
  const tm: Record<string, number> = { f: 0, r: 0, d: 0 }, wm: Record<string, number> = { f: 0, r: 0, d: 0 }; const xd = new Map(men.map((m) => [m, [m.x, m.z]])); let gl = 0, gx = c.gx, gz = c.gz, gh = NaN, gturn = 0, wet = 0, stuck = 0, steps = 0, mode = c.direct ? "d" : c.route ? "r" : "f", flips = 0, cross = 0, t = 0;
  for (; t < 20 * 400 && (c.moving || t < 40); t++) {
    s.step(); s.events.length = 0; steps++;
    const d = Math.hypot(c.gx - gx, c.gz - gz); if (d > 0.5) { const h = Math.atan2(c.gx - gx, c.gz - gz); if (gh === gh) { let a = Math.abs(h - gh); if (a > Math.PI) a = 2 * Math.PI - a; gturn += a; } gh = h; gl += d; gx = c.gx; gz = c.gz; }
    const m2 = c.direct ? "d" : c.route ? "r" : "f"; if (m2 !== mode) { flips++; mode = m2; if (m2 === "d") for (const m of men) xd.set(m, [m.x, m.z]); }
    if (t % 10 === 0) for (const m of men) { const p = last.get(m)!, dd = Math.hypot(m.x - p[0], m.z - p[1]); walked.set(m, walked.get(m)! + dd); if (dd > 0.05) { let a = Math.abs(m.face - p[2]); a = a % (2 * Math.PI); if (a > Math.PI) a = 2 * Math.PI - a; turn.set(m, turn.get(m)! + a); tm[mode] += a; wm[mode] += dd; } p[0] = m.x; p[1] = m.z; p[2] = m.face; if (T.at(m.x, m.z) < -0.05) wet++; if (c.moving && m.v < 0.1) stuck++; }
  }
  // cruzamentos: pares cujos trajetos retos início→fim se cortam (homens trocando de lado na formação)
  const seg = men.map((m) => [x0.get(m)![0], x0.get(m)![1], m.x, m.z]);
  const X = (a: number[], b: number[]) => { const o = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); const A = [a[0], a[1]], B = [a[2], a[3]], C = [b[0], b[1]], D = [b[2], b[3]]; return o(A, B, C) !== o(A, B, D) && o(C, D, A) !== o(C, D, B); };
  for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) if (X(seg[i], seg[j])) cross++;
  const sd = men.map((m) => [xd.get(m)![0], xd.get(m)![1], m.x, m.z]); let crossD = 0; for (let i = 0; i < sd.length; i++) for (let j = i + 1; j < sd.length; j++) if (X(sd[i], sd[j])) crossD++;
  const ratio = men.map((m) => walked.get(m)! / Math.max(1, Math.hypot(m.x - x0.get(m)![0], m.z - x0.get(m)![1]))), tpm = men.map((m) => (turn.get(m)! * 180) / Math.PI / Math.max(1, walked.get(m)!) * 100);
  // custo de caminho ideal no mapa (Dijkstra sem ameaças) para comparar com o que a guia andou
  const fl = T.flow(bx, bz).todo(); let i = Math.floor(az / NC) * NW + Math.floor(ax / NC), ideal = 0, px = ax, pz = az; for (let n = 0; n < 2000 && fl[i] >= 0; n++) { i = fl[i]; const qx = (i % NW) * NC + 2, qz = ((i / NW) | 0) * NC + 2; ideal += Math.hypot(qx - px, qz - pz); px = qx; pz = qz; }
  rows.push({ L, guia: gl / L, grade: ideal / L, giroGuia: (gturn * 180) / Math.PI / Math.max(1, gl) * 100, homem: med(ratio), homem90: p90(ratio), giroHomem: med(tpm), molhado: wet / Math.max(1, men.length * steps / 10), parado: stuck / Math.max(1, men.length * steps / 10), trocas: flips, cruz: cross / Math.max(1, (men.length * (men.length - 1)) / 2), cruzD: crossD / Math.max(1, (men.length * (men.length - 1)) / 2), tempo: t / 20 / (L / 1.75), giroColuna: (tm.f * 180) / Math.PI / Math.max(1, wm.f) * 100, giroDireto: (tm.d * 180) / Math.PI / Math.max(1, wm.d) * 100, mColuna: wm.f / Math.max(1, wm.f + wm.d + wm.r) });
}
const keys = Object.keys(rows[0]); console.log(keys.map((k) => k.padStart(8)).join(""));
for (const r of rows) console.log(keys.map((k) => (Number.isInteger(r[k]) ? String(r[k]) : r[k].toFixed(2)).padStart(8)).join(""));
console.log("mediana " + keys.map((k) => med(rows.map((r) => r[k])).toFixed(2).padStart(8)).join("").slice(8));
console.log("p90     " + keys.map((k) => p90(rows.map((r) => r[k])).toFixed(2).padStart(8)).join("").slice(8));
