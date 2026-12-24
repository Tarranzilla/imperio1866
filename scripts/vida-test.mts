// Teste da experiência e da fama: aprende no fogo, o veterano se abala menos, o feito repetido dá apelido, e a companhia sente a falta de quem tem nome.
import { DT, Sim } from "../lib/sim/sim.ts";
import { famaDe, nivelDe, praca } from "../lib/sim/vida.ts";
import type { Soldier } from "../lib/sim/types.ts";
let falhas = 0; const diz = (ok: boolean, q: string) => { console.log(`${ok ? "ok    " : "FALHOU"} ${q}`); if (!ok) falhas++; };
const nova = (seed = 5) => { const s = new Sim(0, seed); s.commanders.length = 0; s.mode = "treino"; return s; }, anda = (s: Sim, seg: number, cada?: () => void) => { for (let i = 0; i < seg / DT; i++) { cada?.(); s.step(); } };
const quieto = (s: Sim) => { for (const c of s.cos) if (c.side) { for (const m of c.men) m.st = "gone"; c.active = 0; } };
{ // de onde vem
  const s = nova(), G = s.mente.gente, P = s.men.filter((m) => !m.medic && m.rank !== 1).map((m) => nivelDe(G.de(m).xp)), q = (k: string) => P.filter((n) => n === k).length / P.length; diz(q("recruta") > 0.12 && q("recruta") < 0.32 && q("veterano") > 0.07 && q("veterano") < 0.22, `começam ${(q("recruta") * 100).toFixed(0)}% recrutas e ${(q("veterano") * 100).toFixed(0)}% veteranos`);
  const R = Array.from({ length: 500 }, (_, i) => nivelDe(praca(90000 + i, true))); diz(!R.includes("veterano") && R.filter((n) => n === "recruta").length > 350, "reforço chega quase sempre cru, e nunca veterano");
}
{ // susto e aprendizado
  const s = nova(), V = s.mente.vida, G = s.mente.gente, L = s.bats[0].co[0].men.filter((m) => !m.rank), [a, b] = L; quieto(s); G.de(a).xp = 0.05; G.de(b).xp = 0.95; diz(V.susto(a) > 1.05 && V.susto(b) < 0.9 && V.mao(b) > V.mao(a), `recruta se abala ${V.susto(a).toFixed(2)}, veterano ${V.susto(b).toFixed(2)}; mão ${V.mao(a).toFixed(2)} e ${V.mao(b).toFixed(2)}`);
  let soma = 0; for (const m of s.men) if (m.side === 0 && !m.medic) soma += (G.de(m) === G.de(a) || G.de(m) === G.de(b) ? 0 : V.susto(m) - 1); diz(Math.abs(soma) / 300 < 0.01, "no começo, a média do exército não muda");
  const x0 = G.de(L[2]).xp, y0 = G.de(L[3]).xp; anda(s, 60, () => { L[2].sup = 0.6; }); diz(G.de(L[2]).xp > x0 + 0.05 && G.de(L[2]).xp <= 1 && Math.abs(G.de(L[3]).xp - y0) < 0.03, `um minuto de fogo ensina: ${x0.toFixed(2)} para ${G.de(L[2]).xp.toFixed(2)}`);
}
{ // fama
  const s = nova(), V = s.mente.vida, G = s.mente.gente, c = s.bats[0].co[1], L = c.men.filter((m) => !m.rank), h = L[0]; quieto(s); anda(s, 2); s.events.length = 0; G.anota(h, "socorreu", L[1]); G.anota(h, "socorreu", L[1]); diz(!G.de(h).apelido, "socorrer o mesmo homem duas vezes não dá nome"); G.anota(h, "socorreu", L[2]);
  diz(!!G.de(h).apelido && V.nomes[0].includes(h) && famaDe(G.de(h)) === "socorreu 2 companheiros" && s.events.some((e) => e.k === "msg" && e.side === 0 && e.text.includes(G.de(h).apelido)), `dois feitos dão: “${G.de(h).apelido}”, avisado só ao seu exército`);
  for (const m of L.slice(3, 7)) { s.t += 30; G.anota(m, "socorreu", L[1]); G.anota(m, "socorreu", L[2]); } diz(V.nomes[0].filter((m) => m.c === c).length === 2, "no máximo dois por companhia"); const A = V.nomes[0].map((m) => G.de(m).apelido); diz(new Set(A).size === A.length, "nenhum apelido repetido");
  const perto = L.filter((m) => m !== h && Math.hypot(m.x - h.x, m.z - h.z) < 30), antes = perto.map((m) => m.mor); h.st = "down"; V.caiu(h, null, false); diz(perto.length > 5 && perto.every((m, i) => m.mor < antes[i] - 3), `quando ele cai, ${perto.length} companheiros sentem`);
  s.events.length = 0; h.st = "dead"; G.confere(h); G.confere(h); diz(!V.nomes[0].includes(h) && s.events.filter((e) => e.k === "msg" && e.text.startsWith("Morre “")).length === 1, "quem sangra até morrer sai da lista, com um só aviso");
  const m2 = L[8]; m2.st = "dead"; for (let i = 0; i < 4; i++) V.caiu({ ...L[1], side: 1 } as Soldier, m2, false); s.t += 30; V.caiu({ ...L[1], side: 1 } as Soldier, m2, false); diz(!G.de(m2).apelido, "morto não ganha apelido"); m2.st = "ok";
  { const b = L[10]; b.act = "melee"; V.vive(b); b.name += 100000; G.confere(b); b.act = "idle"; s.t += 10; V.vive(b); diz(!G.de(b).diario.some((f) => f.k === "baioneta"), "quem chega não herda a luta do outro"); }
  { let n = 0; for (const q of s.cos) if (!q.side && q.id >= 0 && !q.band) for (const m of q.men.filter((o) => !o.rank && !o.up).slice(12, 18)) { s.t += 30; G.anota(m, "socorreu", L[1]); G.anota(m, "socorreu", L[2]); if (G.de(m).apelido) { n++; m.st = "dead"; G.confere(m); } } diz(n > 8, `os apelidos não se esgotam: ${n} seguidos por socorro`); } 
  const v = L[9]; G.anota(v, "raspao"); G.de(v).apelido = "X"; V.nomes[0].push(v); v.name += 100000; G.confere(v); diz(!V.nomes[0].includes(v) && !G.de(v).apelido && G.passados.some((p) => p.apelido === "X"), "quem ocupa a vaga não herda o nome");
}
{ // perto de quem tem nome
  const mede = (com: boolean) => { const s = nova(), V = s.mente.vida, c = s.bats[0].co[1], h = c.men.filter((m) => !m.rank)[6]; quieto(s); if (com) { s.mente.gente.de(h).apelido = "X"; V.nomes[0].push(h); } anda(s, 60); const P: Soldier[] = c.men.filter((m) => m !== h && m.st === "ok" && Math.hypot(m.x - h.x, m.z - h.z) < 8), T = s.men.filter((m) => m.side === 0 && m.st === "ok" && !m.medic), M = (L: Soldier[]) => L.reduce((a, m) => a + m.mor, 0) / L.length; return [M(P), M(T)]; }, a = mede(false), b = mede(true);
  diz(b[0] - a[0] > 1.5 && b[0] - a[0] < 9, `perto dele, moral ${(b[0] - a[0]).toFixed(1)} acima`); diz(Math.abs(b[1] - a[1]) < 0.6, `no exército inteiro, ${(b[1] - a[1]).toFixed(2)}`);
}
console.log(falhas ? `${falhas} falha(s)` : "tudo certo"); process.exit(falhas ? 1 : 0);
