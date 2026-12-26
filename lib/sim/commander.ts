import type { Sim } from "./sim.ts";
import { clamp, hypot } from "./rng.ts";
import { D, W, esteroZ } from "./terrain.ts";
import { planBox, planTrench } from "./plan.ts";
import type { Battalion, Company, Objective, Side } from "./types.ts";

type Plan = { name: string; aim: number[] }; // objetivo inicial de cada batalhão
const PLANS: Plan[][] = [ // o do meio nunca fica para trás com os dois lados à frente: o Brasil perdia assim quase três em cada quatro
  [{ name: "defesa em dois escalões", aim: [2, 1, 0] }, { name: "avanço central", aim: [2, 1, 3] }],
  [{ name: "dupla pinça", aim: [2, 1, 3] }, { name: "golpe pela mata", aim: [2, 2, 1] }, { name: "ruptura no centro", aim: [1, 1, 3] }, { name: "golpe pelo palmar", aim: [2, 3, 3] }],
];

/** Comandante inimigo. Só age sobre o que suas tropas enxergaram. */
export class Commander {
  plan: Plan; private sim: Sim; readonly side: Side; private clock = 2;
  private mem = new Map<number, { aim: number; kind: "dig" | "attack"; t: number }>();
  constructor(sim: Sim, side: Side) { this.sim = sim; this.side = side; const p = PLANS[side]; this.plan = p[sim.rng.int(p.length)]; if (side === 1) this.clock = 75; }

  tick(dt: number) {
    this.clock -= dt; if (this.clock > 0) return; this.clock = 4;
    if (this.side === 1 && !this.mem.size) this.sim.rocket(); // o ataque paraguaio partiu ao sinal de um foguete Congreve
    if (this.sim.hunting === this.side) return; // sobraram poucos: a ordem é caçar
    const S = this.sim, mine = S.bats.filter((b) => b.side === this.side && !b.eng && !b.cav && !b.band), lead = S.score[this.side] - S.score[1 - this.side];
    for (const c of S.cos) if (c.eng && c.side === this.side && c.active > 2) this.engineers(c); else if (c.cav && c.side === this.side && c.active > 5) this.riders(c); else if (c.band && c.side === this.side && c.active > 2) this.music(c);
    const M = S.med[this.side]; M.postos.planeja(); S.barris.computador(this.side); if (S.mode !== "ate-o-fim" && M.waiting > 5 && M.vivas < 18) M.cria();
    mine.forEach((b, i) => {
      const n = b.co.reduce((a, c) => a + c.active, 0), live = b.co.filter((c) => c.active > 3); if (n < 5 || !live.length) return;
      const x = live.reduce((a, c) => a + c.cx, 0) / live.length, z = live.reduce((a, c) => a + c.cz, 0) / live.length;
      const m = this.mem.get(b.id), foe = this.force(x, z, 110, 1), own = this.force(x, z, 110, 0);
      this.opportunities(live, b);
      const sp = S.supply[this.side], dug = live.find((c) => c.trench && !c.moving && c.order.k !== "entrench"); // quem se instala recebe caixa de munição e carregadores
      if (dug?.trench && !sp.boxes.some((q) => hypot(q.x - dug.cx, q.z - dug.cz) < 50)) { const q = dug.trench.st[dug.trench.st.length >> 1]; sp.place(planBox(S, this.side, q.x - Math.sin(dug.trench.face) * 2, q.z - Math.cos(dug.trench.face) * 2)); }
      if (S.mode !== "ate-o-fim") { if (sp.alive < Math.min(16, 4 + sp.boxes.length * 2)) sp.create(); if (sp.handing < Math.min(8, 2 + sp.boxes.length)) sp.hire(); }
      if (m && S.t - m.t < 26) return;
      if (m?.kind === "dig" && live.some((c) => c.order.k === "entrench" || (c.trench?.want && c.cd > 120))) return; // deixa terminar a obra
      const busy = live.some((c) => c.stage === "fight" || c.order.k === "charge");

      // desgastado e em inferioridade: recuar para a posição amiga mais próxima e cavar
      if (n / b.n0 < 0.42 && foe > own * 1.3 && m?.kind !== "dig") { this.defend(b, this.best(x, z, (q) => q.owner === this.side) ?? S.objs[this.side ? 4 : 0]); return; }
      if (busy && own > foe * 0.6) return;
      let o: Objective | null = m ? null : S.objs[this.plan.aim[i]];
      if (m) {
        const cur = S.objs[m.aim];
        if (cur.owner !== this.side) o = cur;
        else {
          // posição tomada: defender se está ameaçada ou se a vantagem basta; senão, buscar a próxima
          const threatened = this.force(cur.x, cur.z, 130, 1) > n * 0.5;
          const covered = mine.some((q) => q !== b && this.mem.get(q.id)?.aim === cur.id && this.mem.get(q.id)?.kind === "dig");
          if (threatened || (!covered && (lead > 120 || m.kind !== "dig") && S.rng.next() < 0.7)) { if (m.kind !== "dig") this.defend(b, cur); else m.t = S.t; return; }
          o = this.best(x, z, (q) => q.owner !== this.side);
        }
      }
      if (!o) { if (m?.kind !== "dig") this.defend(b, this.best(x, z, () => true)!); return; }
      // o Brasil conhece o alcance da Minié: ocupa a posição livre e cava antes do choque
      if (!m && (o.owner === this.side || (this.side === 0 && this.force(o.x, o.z, 130, 1) < 8))) { this.defend(b, o); return; }
      let tc: Company | null = null, bd = 95; // tropa vista perto do objetivo vira alvo do assalto
      for (const c of S.cos) if (c.side !== this.side && c.active > 3 && this.sabe(c)) { const d = hypot(c.cx - o.x, c.cz - o.z) + c.active * 0.6; if (d < bd) { bd = d; tc = c; } }
      S.orderBat(b, "attack", tc ? tc.cx : o.x, tc ? tc.cz : o.z, { tc });
      this.mem.set(b.id, { aim: o.id, kind: "attack", t: S.t });
    });
  }

  /** Engenheiros: ponte no estero, estacas diante de quem está entrincheirado e valas que emendam nas que já existem. */
  private engineers(c: Company) {
    const S = this.sim, f = this.side ? -1 : 1; if (c.moving || c.order.k === "entrench" || c.trench?.want || c.order.k === "charge") return;
    if (c.cd < 80) { if (!c.trench && S.t - c.orderT > 15) S.order(c, "retreat", c.cx, c.cz + f * 50); return; }
    if (S.t - c.orderT < 12 && c.order.k === "retreat") return; const T = S.ter, mine = T.trenches.filter((t) => t.side === this.side);
    if (this.side === 1 && mine.filter((t) => t.kind === 3).length < 1) { const x = 190, z = esteroZ(x), p = planTrench(S, 1, [c], { x, z: z - 16 }, { x, z: z + 16 }, false, { kind: 3 }); if (p) S.dig(p); return; }
    const link = (q: Company) => { // vala de ligação: da ponta da trincheira guarnecida para a retaguarda, por onde passam reforço, munição e feridos
      const t = q.trench!, bx = -Math.sin(t.face), bz = -Math.cos(t.face); if (mine.filter((o) => !o.kind && Math.abs(Math.cos(o.face)) < 0.6).length > 4) return false;
      for (const e of [t.a, t.b]) {
        if (T.trenches.some((o) => o !== t && !o.kind && (T.onTrench(o, e.x + bx * 10, e.z + bz * 10, 12) || T.onTrench(o, e.x, e.z, 3)))) continue;
        const z1 = { x: e.x + bx * 30, z: e.z + bz * 30 }; if (T.at(z1.x, z1.z) < 0.3 || T.at(e.x + bx * 15, e.z + bz * 15) < 0.3) continue;
        const p = planTrench(S, this.side, [c], e, z1, false, { kind: 0 }); if (p && p.len > 14) { S.dig(p); return true; }
      }
      return false;
    };
    const held = S.cos.filter((q) => q.side === this.side && !q.eng && q.trench && q.trench.kind === 0 && !q.moving && T.done(q.trench) >= 1 && q.cd > 130).sort((a, b) => hypot(a.cx - c.cx, a.cz - c.cz) - hypot(b.cx - c.cx, b.cz - c.cz));
    for (const q of held) {
      if (link(q)) return; if (mine.filter((o) => o.kind).length > 4) continue;
      const t = q.trench!, m = t.st[t.st.length >> 1], x = m.x + Math.sin(t.face) * 13, z = m.z + Math.cos(t.face) * 13; if (T.at(x, z) < 0.2 || T.trenches.some((o) => o.kind === 2 && T.onTrench(o, x, z, 8))) continue;
      const p = planTrench(S, this.side, [c], { x, z }, null, false, { kind: 2, face: t.face, len: 24 }); if (p) { S.dig(p); return; }
    }
  }
  /** Banda: fica atrás de quem mais precisa e escolhe o toque pelo momento. */
  private music(c: Company) {
    const S = this.sim, L = S.cos.filter((q) => q.side === this.side && !q.band && !q.cav && !q.eng && q.active > 3); if (!L.length) return; const need = (q: Company) => (q.shaky ? 40 : 0) + (80 - q.mor) + q.sup * 30 + q.routing * 3 - Math.min(q.cd, 300) / 12, w = L.sort((a, b) => need(b) - need(a))[0];
    S.band.tune = L.some((q) => q.shaky || q.routing > 2 || q.mor < 55) ? "samba" : L.some((q) => q.sup > 0.15) ? "tambores" : L.filter((q) => q.moving).length > L.length / 2 ? "dobrado" : "samba";
    if (S.t - c.orderT < 20 || c.order.k === "retreat" && c.moving) return; const a = w.cd < 400 ? Math.atan2(w.cx - w.tx, w.cz - w.tz) : this.side ? Math.PI : 0, x = clamp(w.cx + Math.sin(a) * 34, 8, W - 8), z = clamp(w.cz + Math.cos(a) * 34, 8, D - 8); if (hypot(x - c.cx, z - c.cz) > 25) S.order(c, "move", x, z, { face: a + Math.PI });
  }
  /** Cavalaria: espera atrás da linha, cai sobre quem vacila, está disperso ou deixou os canhões sem guarda, e volta para se recompor. */
  private riders(c: Company) {
    const S = this.sim; if (c.order.k === "charge" || c.moving || S.cav.waiting(c)) return; const ready = c.fat < 0.3 && S.t - c.chargeT > 60 && c.mor > 50; let best: { x: number; z: number; tc: Company | null } | null = null, bv = 0.55;
    if (ready) {
      for (const f of S.cos) { if (f.side === this.side || f.active < 3 || !this.sabe(f) || !S.seen(f, this.side)) continue; const d = hypot(f.cx - c.cx, f.cz - c.cz); if (d > 210) continue; const v = (f.routing > f.active * 0.4 ? 0.6 : 0) + f.sup * 0.6 + (f.cur === "atiradores" ? 0.35 : 0) + (f.stage === "fight" ? 0.25 : 0) + (f.shaky ? 0.4 : 0) - (f.trench ? 0.8 : 0) - d / 500 - Math.max(0, f.active - c.active) / 40; if (v > bv) { bv = v; best = { x: f.cx, z: f.cz, tc: f }; } }
      for (const g of S.art.guns) { if (g.side === this.side || g.wreck || !S.art.alive(g) || S.t - g.fireT > 60) continue; const d = hypot(g.x - c.cx, g.z - c.cz); if (d < 190 && this.force(g.x, g.z, 45, 1) < 10 && 0.9 - d / 500 > bv) { bv = 0.9 - d / 500; best = { x: g.x, z: g.z, tc: null }; } }
    }
    if (best) { S.order(c, "attack", best.x, best.z, { tc: best.tc, form: "linha" }); return; }
    if (S.t - c.orderT < 25) return; const F = S.cos.filter((q) => q.side === this.side && !q.cav && !q.eng && !q.band && q.active > 5).sort((a, b) => a.cd - b.cd)[0]; if (!F) return; const a = F.cd < 300 ? Math.atan2(F.cx - F.tx, F.cz - F.tz) : this.side ? Math.PI : 0, x = F.cx + Math.sin(a) * 65 + (c.id % 2 ? 18 : -18), z = F.cz + Math.cos(a) * 65; if (hypot(x - c.cx, z - c.cz) > 40) S.order(c, "move", x, z, { form: "linha", face: a + Math.PI });
  }
  /** Reações rápidas: carregar sobre quem vacila, socorrer companhia cercada. */
  private opportunities(live: Company[], b: Battalion) {
    const S = this.sim;
    for (const c of live) {
      if (c.order.k === "charge" || c.active < 8 || c.sup > 0.55 || !S.fresh(c)) continue;
      const f = S.nearestFoe(c); if (!f) continue;
      const d = hypot(f.cx - c.cx, f.cz - c.cz);
      if (d < (this.side ? 55 : 32) && (f.routing > f.active * 0.5 || f.sup > 0.5 || f.active < c.active * 0.45)) { S.order(c, "charge", f.cx, f.cz, { tc: f, role: c.role }); continue; }
      const help = b.co.find((q) => q !== c && q.active > 3 && q.flank > 0.35 && hypot(q.cx - c.cx, q.cz - c.cz) < 110);
      if (help && c.order.k === "hold" && !c.trench && S.t - c.orderT > 20) S.order(c, "attack", help.tx, help.tz, { form: "atiradores", role: "fixar" });
    }
  }
  private defend(b: Battalion, o: Objective) {
    const S = this.sim; let tx = 0, tz = 0, w = 0; if (S.mente.on.noticia) for (const f of S.mente.noticia.doComando(this.side)) { tx += f.x * f.n; tz += f.z * f.n; w += f.n; } else for (const s of S.known[this.side]) { tx += s.x; tz += s.z; w++; }
    const f = w > 6 ? Math.atan2(tx / w - o.x, tz / w - o.z) : this.side ? 0 : Math.PI, off = o.id === 0 ? 0 : 9;
    S.orderBat(b, o.id === 0 ? "hold" : "entrench", o.x + Math.sin(f) * off, o.z + Math.cos(f) * off, { face: f, width: 120 });
    this.mem.set(b.id, { aim: o.id, kind: "dig", t: S.t });
  }
  /** Tem notícia dessa companhia inimiga. */
  private sabe(c: Company) { const S = this.sim; return S.mente.on.noticia ? S.mente.noticia.sei(this.side, c) : S.seen(c, this.side); }
  private force(x: number, z: number, r: number, foe: 0 | 1) {
    let n = 0; const S = this.sim;
    if (foe && S.mente.on.noticia) { for (const f of S.mente.noticia.doComando(this.side)) if (hypot(f.x - x, f.z - z) < r + 8) n += f.n; } else if (foe) { for (const s of S.known[this.side]) if (hypot(s.x - x, s.z - z) < r) n++; }
    else for (const c of S.cos) if (c.side === this.side && hypot(c.cx - x, c.cz - z) < r) n += c.active;
    return n;
  }
  private best(x: number, z: number, ok: (o: Objective) => boolean) {
    let b: Objective | null = null, bd = 1e9;
    for (const o of this.sim.objs) if (ok(o)) { const d = hypot(o.x - x, o.z - z) + this.force(o.x, o.z, 80, 1) * 1.6; if (d < bd) { bd = d; b = o; } }
    return b;
  }
}
