// Várias companhias na mesma vala: cada uma em volta do ponto que lhe deram. Quem já estava chega para o lado, todos se apertam ou dobram as fileiras, e ninguém é posto para fora.
import { clamp } from "./rng.ts";

/** Segunda fileira, dentro da vala: a esta distância atrás de quem está no parapeito, atirando pelos vãos. */
export const SEGUNDA = 0.95;
/** Daqui para trás já é reserva, fora da vala. */
export const RESERVA = 1.3;
/** Metros por homem, do mais folgado ao mais apertado, e quantos metros de caminhada valem esse aperto e o de pôr todos na segunda fileira. */
const APERTO = [{ e: 0.85, custo: 0 }, { e: 0.64, custo: 3 }], ATRAS = 6, TROCA = 2.5;

/** `n`: homens; `a`: metro da vala onde deve ficar; `peso`: quanto custa tirá-la do lugar (quem já está conta mais). */
export interface Parte { id: number; n: number; a: number; peso: number; /** Fileira em que já está: trocar também custa. */ f?: 0 | 1 | 2 }
/** Centro, largura, metros por homem, quantos cabem dentro da vala, e fileira: 0 no parapeito, 1 atrás de outra companhia, 2 a mesma companhia nas duas. */
export interface Trecho { id: number; x: number; w: number; e: number; f: 0 | 1 | 2; cabem: number }

/** Centros sem sobreposição, o mais perto possível de onde cada um queria (na ordem em que estão). */
function assenta(P: Parte[], w: number[], L: number): number[] {
  const S: number[] = []; let s = 0; P.forEach((_, i) => { S.push(s + w[i] / 2); s += w[i]; }); const B: { v: number; k: number; n: number }[] = [];
  P.forEach((p, i) => { B.push({ v: p.a - S[i], k: p.peso, n: 1 }); while (B.length > 1 && B[B.length - 2].v > B[B.length - 1].v) { const b = B.pop()!, a = B[B.length - 1]; a.v = (a.v * a.k + b.v * b.k) / (a.k + b.k); a.k += b.k; a.n += b.n; } });
  const R: number[] = []; let i = 0; for (const b of B) for (let k = 0; k < b.n; k++, i++) R.push(clamp(b.v, 0, Math.max(0, L - s)) + S[i]); return R;
}

/** Reparte uma vala de `L` metros. Só quem se toca se aperta: a companhia que está longe da disputa continua folgada. Entre chegar para o lado, apertar-se e formar atrás de quem já está, escolhe o que faz a tropa andar menos. */
export function reparte(L: number, gente: Parte[], dois = false): Trecho[] {
  const P = [...gente].sort((p, q) => p.a - q.a || p.id - q.id), larg = (p: Parte, e: number, f: number) => Math.ceil(p.n * (f !== 2 ? 1 : dois && e > 0.7 ? 0.65 : 0.5)) * e; // de dois lados, folga para um deles ter mais gente
  /** `F`: a fileira de cada companhia. Cada fileira se assenta à parte. */
  const faz = (G: Parte[], e: number, F: (0 | 1 | 2)[]) => { const w = G.map((p, i) => larg(p, e, F[i])), x = w.map(() => 0); let cabe = true; for (const r of F[0] === 2 ? [2] : [0, 1]) { const I = G.map((_, i) => i).filter((i) => F[i] === r), W = I.map((i) => w[i]); if (W.reduce((a, b) => a + b, 0) > L + 0.01) cabe = false; assenta(I.map((i) => G[i]), W, L).forEach((v, k) => (x[I[k]] = v)); } return { w, x, cabe, soma: w.reduce((a, b) => a + b, 0) }; };
  const um = dois ? 2 : 0, folga = faz(P, APERTO[0].e, P.map(() => um)), blocos: Parte[][] = []; P.forEach((p, i) => { if (i > 0 && folga.x[i] - folga.w[i] / 2 - (folga.x[i - 1] + folga.w[i - 1] / 2) < 0.3) blocos[blocos.length - 1].push(p); else blocos.push([p]); });
  const R: Trecho[] = [];
  for (const G of folga.cabe ? blocos : [P]) {
    const np = G.reduce((a, p) => a + p.n * p.peso, 0), J: (0 | 1 | 2)[][] = [G.map(() => 2)]; if (!dois && G.length < 7) for (let k = (1 << G.length) - 2; k >= 0; k--) J.unshift(G.map((_, i) => ((k >> i) & 1) as 0 | 1));
    let b = 1e9, me = APERTO[1].e, mF = J[J.length - 1], r: ReturnType<typeof faz> | null = null;
    for (const F of J) for (const { e, custo } of APERTO) { const q = faz(G, e, F); if (!q.cabe) continue; let v = custo + (G.length === 1 && F[0] ? 20 : 0); /* sozinha e cabendo, fica no parapeito */ G.forEach((p, i) => (v += (Math.abs(q.x[i] - p.a) * p.n * p.peso) / np + (dois ? 0 : ((ATRAS * (F[i] === 2 ? 0.55 : F[i]) + (p.f !== undefined && p.f !== F[i] ? TROCA : 0)) * p.n * p.peso) / np))); if (v < b - 1e-6) { b = v; me = e; mF = F; r = q; } }
    if (r) { const q = r; G.forEach((p, i) => R.push({ id: p.id, x: q.x[i], w: q.w[i], e: me, f: mF[i], cabem: p.n })); continue; }
    const q = faz(G, me, G.map(() => 2)); let u = 0; G.forEach((p, i) => { const w = (q.w[i] * L) / q.soma; R.push({ id: p.id, x: u + w / 2, w, e: me, f: 2, cabem: Math.max(1, Math.floor(w / me)) * 2 }); u += w; }); // nem em fileiras cerradas: cada uma tem a sua parte da vala, e o resto espera atrás
  }
  return R;
}
/** Os lugares de um trecho para `n` homens, em ordem ao longo da vala. A segunda fileira fica nos vãos da primeira. */
export function vagas(t: Trecho, n: number, L: number): { u: number; f: 0 | 1 }[] {
  const k = Math.min(n, t.cabem), d = t.f === 2, a = Math.ceil(k / (d ? 2 : 1)), V: { u: number; f: 0 | 1 }[] = [], u0 = t.x - (a * t.e) / 2; for (let i = 0; i < k; i++) { const f = (d ? i % 2 : t.f) as 0 | 1, j = d ? i >> 1 : i; V.push({ u: clamp(u0 + (j + 0.5 + (f ? 0.5 : 0)) * t.e, 0.3 - (f ? 0 : 0.05), L - 0.3 + (f ? 0.05 : 0)), f }); } return V;
}
/** Quem já tem lugar no trecho fica nele (ou no vão mais próximo); os outros preenchem o que sobra. Assim uma baixa não faz a companhia inteira andar. `G`: homens em ordem ao longo da vala, com o lugar que têm (`u` < 0: nenhum). Devolve a vaga de cada um, ou null para a reserva. */
export function conserva(V: { u: number; f: 0 | 1 }[], G: { u: number; f: 0 | 1 }[], e: number): ({ u: number; f: 0 | 1 } | null)[] {
  const R: ({ u: number; f: 0 | 1 } | null)[] = G.map(() => null), livre = new Set(V.keys()); G.forEach((g, i) => { if (g.u < 0) return; let b = -1, bd = e * 0.55; for (const k of livre) if (V[k].f === g.f) { const d = Math.abs(V[k].u - g.u); if (d < bd) { bd = d; b = k; } } if (b >= 0) { livre.delete(b); R[i] = V[b]; } });
  G.forEach((g, i) => { if (R[i] || !livre.size) return; let b = -1, bd = 1e9; for (const k of livre) { const d = g.u < 0 ? V[k].f * 50 + k * 0.001 : Math.abs(V[k].u - g.u) + (V[k].f === g.f ? 0 : 3); if (d < bd) { bd = d; b = k; } } livre.delete(b); R[i] = V[b]; }); return R;
}
