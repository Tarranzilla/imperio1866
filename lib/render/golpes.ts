// Pessoa A. Lê os eventos da simulação e diz quem foi atingido, de onde e com que força. Não desenha nem sorteia.
// Quem: a contagem `s.hits` mudou. De onde: o evento que veio logo antes do `hit` dele; bala fere antes de o homem andar no passo, estouro depois.
import { caido } from "../sim/retirada.ts";
import type { Arma, Estouro, Ev, Golpe, Leitura, Sim, Soldier } from "./reacoes-tipos.ts";

const hyp = Math.hypot;
export class Golpes implements Leitura {
  readonly golpes: Golpe[] = []; readonly estouros: Estouro[] = []; readonly salvas: Estouro[] = [];
  private S: Sim; private conta: Int32Array;
  constructor(S: Sim) { this.S = S; this.conta = Int32Array.from(S.men, (s) => s.hits); }
  /** Chamado antes de os eventos serem apagados. Sem relógio: chamar de novo com a lista vazia não faz nada, além de acertar a contagem. */
  le(E: readonly Ev[]) {
    const M = this.S.men, H = this.conta, Q: Soldier[] = []; for (let i = 0; i < M.length; i++) { const h = M[i].hits; if (h > H[i] && E.length) Q.push(M[i]); H[i] = h; }
    for (const e of E) if (e.k === "boom") this.estouros.push({ x: e.x, z: e.z, ar: e.on === "ar" }); else if (e.k === "gun") this.salvas.push({ x: e.x, z: e.z, ar: false });
    if (!Q.length) return;
    const P: { s: Soldier; b: number; d: number }[] = [], ter = this.S.ter; // cada `hit` com cada atingido, do par mais certo ao menos
    for (let b = 0; b < E.length; b++) {
      const e = E[b]; if (e.k !== "hit") continue; const n = E[b + 1], dono = n && (n.k === "gib" || n.k === "fall" || n.k === "burn") ? n.id : -1, y = e.y - ter.at(e.x, e.z), torto = Math.abs(y - 1) < 0.02 ? 0 : 3; // 1,1 é cavalo; 0,3, quem já estava caído
      for (const s of Q) { const d = s.id === dono ? -1 : Math.min(hyp(e.x - s.x, e.z - s.z), hyp(e.x - s.px, e.z - s.pz)) + torto; if (d < 5) P.push({ s, b, d }); }
    }
    P.sort((p, q) => p.d - q.d || q.b - p.b); const feito = new Set<Soldier>(), usado = new Set<number>();
    for (const { s, b } of P) if (!feito.has(s) && !usado.has(b)) { feito.add(s); usado.add(b); this.golpes.push(this.causa(E, b, s)); }
    for (const s of Q) if (!feito.has(s)) this.golpes.push(this.golpe(s, "outro", 0, 0, 0, 99));
  }
  /** Sem rumo conhecido, vem da frente dele. */
  private golpe(s: Soldier, k: Arma, dx: number, dz: number, f: number, d: number): Golpe { const L = hyp(dx, dz), caiu = caido(s); return L > 1e-4 ? { id: s.id, k, dx: dx / L, dz: dz / L, f, d, caiu } : { id: s.id, k, dx: -Math.sin(s.face), dz: -Math.cos(s.face), f, d, caiu }; }
  private causa(E: readonly Ev[], b: number, s: Soldier): Golpe {
    const h = E[b] as Extract<Ev, { k: "hit" }>;
    for (let k = b - 1; k >= 0; k--) {
      const e = E[k]; if (e.k === "impact") { const d = hyp(e.x - h.x, e.z - h.z); if (e.on === "corpo" && d < 1.45) return this.golpe(s, d < 0.05 ? "bala" : "metralha", e.dx, e.dz, d < 0.05 ? 0 : 0.35, 99); break; }
      if (e.k === "clash") { const d = hyp(e.x - h.x, e.z - h.z); if (d > 2.75) break; let galope = false; this.S.near(e.x, e.z, 2, (o) => { if (o.up && o.side !== s.side && o.v > 1.2) galope = true; }); return this.golpe(s, galope ? "lanca" : "aco", d < 0.3 ? 0 : h.x - e.x, d < 0.3 ? 0 : h.z - e.z, galope ? 0.12 : 0, 99); }
      if (e.k === "horse" && hyp(e.x - h.x, e.z - h.z) < 1.3) return this.golpe(s, "outro", h.x - e.x, h.z - e.z, 0, 99); // caiu com o cavalo, para o lado
      if (e.k === "boom") { const d = hyp(e.x - h.x, e.z - h.z); if (d > 15.1) break; return this.golpe(s, "estilhaco", h.x - e.x, h.z - e.z, Math.min(1, Math.max(0, 1.1 - d / 5)), d); }
      if (e.k === "shot" || e.k === "gun" || e.k === "skip" || e.k === "dud") break;
    }
    for (let k = b + 1; k < E.length && E[k].k !== "hit"; k++) { const e = E[k]; if (e.k === "burn" && e.id === s.id) return this.golpe(s, "fogo", 0, 0, 0, 99); if ((e.k === "gib" || e.k === "fall") && e.id === s.id) return this.golpe(s, "projetil", e.dx, e.dz, 1, 0); }
    return this.golpe(s, "outro", 0, 0, 0, 99);
  }
  /** Esvazia as listas, depois de usadas. */
  limpa() { this.golpes.length = this.estouros.length = this.salvas.length = 0; }
  /** A vaga mudou de dono: a contagem de golpes recomeça. */
  esquece(i: number) { this.conta[i] = this.S.men[i].hits; }
}
