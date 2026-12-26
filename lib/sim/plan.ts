import { clamp, hypot } from "./rng.ts";
import { D, W } from "./terrain.ts";
import type { Kind, Trench } from "./terrain.ts";
import type { Sim } from "./sim.ts";
import type { Company, Side } from "./types.ts";

// Traçado das obras: o mesmo cálculo serve ao desenho azul e à ordem, para que o prometido seja o cavado.
export interface Pt { x: number; z: number }
export interface Seg { c: Company; a: Pt; b: Pt; n: number }
export interface TrenchPlan { segs: Seg[]; face: number; joins: Pt[]; len: number; cut: boolean; kind: Kind; dois: boolean }
export interface BoxPlan { x: number; z: number; face: number; trench: Trench | null; ok: boolean; barril?: boolean }
const GAP = 1.9; // metros por homem, no máximo

export function enemyDir(S: Sim, side: Side, x: number, z: number) {
  let tx = 0, tz = 0, w = 0; for (const s of S.known[side]) if (hypot(s.x - x, s.z - z) < 260) { tx += s.x; tz += s.z; w++; }
  return w > 4 ? Math.atan2(tx / w - x, tz / w - z) : side ? 0 : Math.PI;
}
const usable = (S: Sim, t: Trench, side: Side) => { if (t.kind > 1 || t.raze) return false; const c = S.cos.find((q) => q.trench === t && q.active > 0); return c ? c.side === side : t.side === side; };

type Snap = Pt & { t: Trench | null; box: boolean };
/** Ponto de engate mais próximo: ponta de trincheira, caixa de munição ou o meio de uma vala. */
export function snapEnd(S: Sim, side: Side, x: number, z: number, r = 5, to: Pt | null = null, jump = 1e9): Snap | null {
  let best: Snap | null = null, bd = r;
  for (const t of S.ter.trenches) {
    if (!usable(S, t, side)) continue;
    for (const e of [t.a, t.b]) { const d = hypot(e.x - x, e.z - z) - 1.5; if (d < bd) { bd = d; best = { x: e.x, z: e.z, t, box: false }; } }
    const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, k = clamp(((x - t.a.x) * dx + (z - t.a.z) * dz) / (dx * dx + dz * dz), 0, 1), px = t.a.x + dx * k, pz = t.a.z + dz * k, d = hypot(px - x, pz - z);
    if (d < bd) { bd = d; best = { x: px, z: pz, t, box: false }; }
  }
  for (const b of S.supply[side].boxes) { const d = hypot(b.x - x, b.z - z) - 1; if (d < bd) { bd = d; best = { x: b.x, z: b.z, t: b.trench, box: true }; } }
  if (to && best?.t && !best.box) { // traçado paralelo à vizinha: segue da ponta dela em diante, sem cavar por cima
    const t = best.t, L = hypot(t.b.x - t.a.x, t.b.z - t.a.z), M = hypot(to.x - x, to.z - z) || 1, c = ((t.b.x - t.a.x) * (to.x - x) + (t.b.z - t.a.z) * (to.z - z)) / (L * M);
    if (Math.abs(c) > 0.85) { const e = c > 0 ? t.b : t.a; if (hypot(e.x - x, e.z - z) > jump) return null; best = { x: e.x, z: e.z, t, box: false }; }
  }
  return best;
}

/** `hand`: traçado à mão, que obedece ao cursor (engate curto, sem deslocar a obra); `free`: sem engate; `prev`: frente de há pouco, para não ficar virando.
 *  `from`/`to`: linha arrastada. Sem `to`, um traçado de tamanho normal em volta do ponto. */
export function planTrench(S: Sim, side: Side, cos: Company[], from: Pt, to: Pt | null, flip = false, o: { face?: number; len?: number; kind?: Kind; dois?: boolean; hand?: boolean; snap?: number; free?: boolean; prev?: number } = {}): TrenchPlan | null {
  const kind = o.kind ?? 0, live = cos.filter((c) => c.active > 0 && !c.band && (!kind || c.eng)); if (!live.length) return null;
  const men = live.map((c) => clamp(c.active, 8, 28) * (c.eng ? 1.6 : 1)), all = men.reduce((a, n) => a + n, 0), seek = o.face ?? enemyDir(S, side, from.x, from.z);
  let a: Pt, b: Pt, sa: Snap | null, sb: Snap | null; const snap = (S: Sim, side: Side, x: number, z: number, r: number, to: Pt) => (kind > 1 || o.free ? null : o.hand ? snapEnd(S, side, x, z, o.snap ?? 1.8, to, (o.snap ?? 1.8) + 2) : snapEnd(S, side, x, z, r, to)); // estacas e pontes não engatam
  if (to) {
    a = { ...from }; b = { ...to }; sa = snap(S, side, a.x, a.z, 5, b); sb = snap(S, side, b.x, b.z, 5, a);
    if (sa) a = { x: sa.x, z: sa.z }; if (sb) b = { x: sb.x, z: sb.z };
  } else {
    const h = (o.len ?? all * 1.25) / 2, lx = Math.cos(seek), lz = -Math.sin(seek); a = { x: from.x - lx * h, z: from.z - lz * h }; b = { x: from.x + lx * h, z: from.z + lz * h };
    sa = snap(S, side, a.x, a.z, 7, b); sb = snap(S, side, b.x, b.z, 7, a);
    if (o.hand) { if (sa) a = { x: sa.x, z: sa.z }; if (sb) b = { x: sb.x, z: sb.z }; }
    const da = o.hand ? 0 : sa ? hypot(sa.x - a.x, sa.z - a.z) : 1e9, db = sb ? hypot(sb.x - b.x, sb.z - b.z) : 1e9; // a ponta mais perto do engate arrasta a outra
    if (o.hand) {} else if (sa && da <= db) { const mx = sa.x - a.x, mz = sa.z - a.z; a = { x: sa.x, z: sa.z }; b = { x: b.x + mx, z: b.z + mz }; sb = snap(S, side, b.x, b.z, 3, a); if (sb) b = { x: sb.x, z: sb.z }; }
    else if (sb) { const mx = sb.x - b.x, mz = sb.z - b.z; b = { x: sb.x, z: sb.z }; a = { x: a.x + mx, z: a.z + mz }; sa = snap(S, side, a.x, a.z, 3, b); if (sa) a = { x: sa.x, z: sa.z }; }
  }
  for (const p of [a, b]) { p.x = clamp(p.x, 4, W - 4); p.z = clamp(p.z, 4, D - 4); }
  let L = hypot(b.x - a.x, b.z - a.z); if (L < 6) return null; const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
  if (sa?.box) { a = { x: a.x + ux * 1.3, z: a.z + uz * 1.3 }; L -= 1.3; } if (sb?.box) { b = { x: b.x - ux * 1.3, z: b.z - uz * 1.3 }; L -= 1.3; }
  const most = all * GAP * (o.hand ? 2.5 : 1), cut = L > most + 0.1; // comprida demais para estes homens: encurta a ponta solta
  if (cut) { L = most; if (sb && !sa) a = { x: b.x - ux * L, z: b.z - uz * L }; else { b = { x: a.x + ux * L, z: a.z + uz * L }; sb = null; } }
  // frente: a mesma da vizinha a que se une; sem vizinha, para o lado do inimigo. R inverte (`flip`) ou faz a barreira dos dois lados (`dois`).
  let face = Math.atan2(uz, -ux); const ref = sa?.t ?? sb?.t, want = ref && Math.abs(Math.cos(ref.face - face)) > 0.35 ? ref.face : seek;
  if (o.prev !== undefined && Math.abs(Math.cos(want - face)) < 0.4 ? Math.cos(o.prev - face) < 0 : Math.cos(want - face) < -0.12) face += Math.PI; if (flip) face += Math.PI; face = Math.atan2(Math.sin(face), Math.cos(face));
  const ord = live.map((c, i) => ({ c, n: men[i], k: (c.cx - a.x) * ux + (c.cz - a.z) * uz })).sort((p, q) => p.k - q.k); let at = 0;
  const segs = ord.map(({ c, n }) => { const l = (L * n) / all, p = { x: a.x + ux * at, z: a.z + uz * at }; at += l; return { c, n: clamp(Math.round(c.eng ? l / 1.5 : Math.max(l / 1.9, Math.min(n, l / 0.9))), 4, 80), a: p, b: { x: a.x + ux * at, z: a.z + uz * at } }; });
  const joins: Pt[] = []; if (sa) joins.push(a); if (sb) joins.push(b); for (const s of segs.slice(1)) joins.push(s.a);
  return { segs, face, joins, len: L, cut, kind, dois: !!o.dois && kind < 2 };
}

/** A caixa encosta atrás da trincheira mais próxima, ou na ponta dela. */
/** `barril`: é um barril de água, que cabe mais perto de uma caixa. */
export function planBox(S: Sim, side: Side, x: number, z: number, barril = false): BoxPlan {
  const T = S.ter; let r: BoxPlan = { x, z, face: enemyDir(S, side, x, z), trench: null, ok: true }, bd = 7;
  for (const t of T.trenches) {
    if (t.kind || !usable(S, t, side)) continue; const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, L = hypot(dx, dz), ux = dx / L, uz = dz / L, fx = Math.sin(t.face), fz = Math.cos(t.face), k = (x - t.a.x) * ux + (z - t.a.z) * uz;
    const tr = (px: number, pz: number) => { const d = hypot(px - x, pz - z); if (d < bd) { bd = d; r = { x: px, z: pz, face: t.face, trench: t, ok: true }; } };
    const q = clamp(k, 1, L - 1), back = t.dois ? 4.1 : t.off < 1.3 ? 1.5 : 2.6; tr(t.a.x + ux * q - fx * back, t.a.z + uz * q - fz * back);
    for (const [e, s] of [[t.a, -1], [t.b, 1]] as const) if (!T.trenches.some((o) => o !== t && T.onTrench(o, e.x, e.z, 1.5))) tr(e.x + ux * s * 1.9, e.z + uz * s * 1.9);
  }
  r.x = clamp(r.x, 4, W - 4); r.z = clamp(r.z, 4, D - 4); const i = T.idx(r.x, r.z), dp = S.supply[side].depot;
  r.ok = T.base[i] > 0.3 && T.cov[i] < 0.5 && !S.homes?.ocupado(r.x, r.z, 1) && !S.supply.some((q) => q.boxes.some((b) => hypot(b.x - r.x, b.z - r.z) < (barril ? 1.8 : 3))) && !S.barris?.todos.some((L) => L.some((b) => b.posto && hypot(b.x - r.x, b.z - r.z) < (barril ? 3 : 1.8))) && hypot(dp.x - r.x, dp.z - r.z) > 9; if (barril) r.barril = true;
  return r;
}
