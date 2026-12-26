// Retirada dos feridos: a chave, as regras passo a passo e a volta do amigo à companhia. Uso: node scripts/retirada-test.mts [sementes=101,117] [ao mesmo tempo=3]
import { fork } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Sim } from "../lib/sim/sim.ts";
import { Homes } from "../lib/sim/homes.ts";
(Homes.prototype as unknown as { comodo: () => boolean }).comodo = () => false; // os selos são de antes dos cômodos: sem eles, a partida tem de sair igual
import { caido, formaDe, VOLTA } from "../lib/sim/retirada.ts";
import { HOSPITAL } from "../lib/sim/terrain.ts";
import type { Soldier } from "../lib/sim/types.ts";
import { selo } from "./batalha.mts";
/** Batalha inteira em cada semente: [desligada, como o jogo antes da retirada (f9d3ee5) mais o socorro longe do fogo; ligada: o protótipo com leito 2 mais as duas regras do fogo]. Mudou outra regra da simulação? Estes números mudam, e é preciso anotar os novos. Os de agora são de 25/12/2026, com os ferimentos por gravidade e os postos avançados. */
const SELOS: Record<number, [number, number]> = { 100: [1416817122, -1574107682], 101: [333673975, -1219966388], 102: [-1811542406, 1078330215], 103: [1900206871, 296010288], 104: [1307468957, -1451021154], 105: [2105794402, 731154660], 115: [2011562414, -172330474], 117: [-897173058, -2033249466], 119: [1645709311, 490701538] };
type Volta = { t: number; d: number; fim: string; entregou: boolean; /** No fim: metros até o centro da companhia, homens que ela ainda tem, e se marcha. */ df: number; cia: number; marcha: boolean };
const pc = (L: number[], q: number) => { const l = [...L].sort((a, b) => a - b); return l.length ? +l[Math.floor((l.length - 1) * q)].toFixed(2) : NaN; };

/** `voltas`: do momento em que o amigo larga o ferido até ter a menos de 10 m um companheiro no posto. */
function roda(semente: number, liga: boolean) {
  const s = new Sim(-1, semente), err: Record<string, number> = {}, E = (k: string) => { err[k] = (err[k] ?? 0) + 1; }, dist: number[] = [], fora = [0, 0], junto = [0, 0]; s.mente.on.vida = s.mente.on.licao = s.mente.on.oficios = s.mente.on.canto = false; if (!liga) s.mente.on.retirada = false; // os selos são de antes da experiência e da fama
  const leva = new Map<Soldier, Soldier>(), volta = new Map<Soldier, { t: number; d: number; entregou: boolean; folga?: boolean }>(), voltas: Volta[] = []; const morto = new Set<number>(); let salto = 0, porCia = 0, amparos = 0, ultima = 0, lento = 0; const fecha = (m: Soldier, fim: string) => { const v = volta.get(m)!; volta.delete(m); voltas.push({ t: s.t - v.t, d: v.d, fim: v.folga && fim === "a batalha acabou" ? "foi comer ou dormir" : fim, entregou: v.entregou, df: Math.hypot(m.x - m.c.cx, m.z - m.c.cz), cia: m.c.active, marcha: m.c.moving }); };
  while (s.winner < 0 && s.t < 1500) {
    const p0 = performance.now(); s.step(); lento = Math.max(lento, performance.now() - p0); s.events.length = 0; const n = [0, 0], f = [0, 0], cia = new Map<unknown, number>();
    for (const m of s.men) {
      if (m.help && m.st === "ok" && !m.medic) f[m.side]++;
      if (m.act === "ampara") { n[m.side]++; const k = (cia.get(m.c) ?? 0) + 1; cia.set(m.c, k); porCia = Math.max(porCia, k); if (m.st !== "ok") E("ampara sem estar são"); if (!m.help || m.help.helper !== m) E("ampara, e o ferido não aponta de volta"); if (!leva.has(m) && m.help) { amparos++; leva.set(m, m.help); } if (m.up || m.gun || m.rank || m.medic) E("ampara quem não podia sair da linha"); }
      else if (leva.has(m)) { const w = leva.get(m)!; leva.delete(m); volta.set(m, { t: s.t, d: Math.hypot(m.x - m.c.cx, m.z - m.c.cz), entregou: w.st === "evac" }); }
      if (volta.has(m)) { if (m.off?.k === "comer" || m.off?.k === "dormir") volta.get(m)!.folga = true; if (m.st !== "ok") fecha(m, m.st); else if (m.c.active < 2) fecha(m, "a companhia acabou"); else if (!m.help && m.c.men.some((o) => o !== m && o.st === "ok" && !o.away && !o.help && Math.hypot(o.x - m.x, o.z - m.z) < 10)) fecha(m, "voltou"); }
      if (m.st !== "down") { if (m.st === "dead" && (m.anda || m.par) && !morto.has(m.id)) { morto.add(m.id); continue; } /* morreu depois da sua vez: limpa-se no passo seguinte */ if (m.anda || m.par) E(`${m.st} com anda ou par`); continue; }
      morto.delete(m.id); if (m.anda && m.medic) E("padioleiro ou servente que anda"); if (m.anda === 1 && !m.crawl) E("anda sem ter forças"); if (m.helper && m.helper.help !== m) E("quem ajuda não aponta de volta"); if (m.par && m.par.par === m && !!m.lado === !!m.par.lado) E("par sem guia, ou com dois"); if (m.par && !m.anda) E("par de quem não anda");
      if (caido(m) || m.lift > 0.05) continue; const v = Math.hypot(m.x - m.px, m.z - m.pz) / 0.05; salto = Math.max(salto, v); if (v > 3.6) E("salto maior que 3,6 m/s");
      const g = m.par && m.lado ? m.par : m.anda === 2 && formaDe(m) !== "costas" ? m.helper : null; if (g && g.v > 0.2) dist.push(Math.hypot(g.x - m.x, g.z - m.z));
    }
    for (const l of [0, 1] as const) { junto[l] = Math.max(junto[l], n[l]); fora[l] = Math.max(fora[l], f[l]); } ultima = s.t;
  }
  for (const m of [...volta.keys()]) fecha(m, "a batalha acabou");
  return { semente, liga, t: ultima, selo: selo(s), err, salto, porCia, junto, fora, dist: [pc(dist, 0.5), pc(dist, 0.95), dist.length], amparos, voltas, conta: s.retirada.conta, lento: Math.round(lento) };
}
type R = ReturnType<typeof roda>;

if (process.send) process.on("message", (m: { s: number; liga: boolean }) => { process.send!(roda(m.s, m.liga)); });
else {
  let falhas = 0; const diz = (ok: boolean, q: string, x: unknown = "") => { if (!ok) falhas++; console.log(ok ? "ok    " : "FALHOU", q, x); };
  { // quem muda de dono ou de estado não leva o par nem o andar
    const s = new Sim(-1, 3), c = s.cos.find((q) => q.side === 0 && !q.eng && !q.cav && !q.band)!, [a, b, m] = c.men.filter((q) => q.st === "ok" && !q.rank), h = HOSPITAL[0], une = () => { for (const w of [a, b]) Object.assign(w, { st: "down", pose: 1, crawl: true, bleed: 300, anda: 1, helper: null, carrier: null, lift: 0 }); a.par = b; b.par = a; a.lado = 0; b.lado = 1; }, solto = (w: Soldier) => !w.anda && !w.par && !w.lado, so = (w: Soldier) => !w.par && !w.lado && w.anda === 1;
    une(); diz(formaDe(a) === "guia" && formaDe(b) === "apoiado" && !caido(a), "o par se reconhece"); s.retirada.derruba(b); diz(solto(b) && so(a) && b.pose === 2 && caido(b), "golpe novo: um cai, o outro segue só");
    une(); s.med[0].admit(b); diz(solto(b) && so(a) && b.recT >= 40 * VOLTA.leito && b.recT <= 80 * VOLTA.leito, `na esteira, o leito de quem veio de pé é ${VOLTA.leito} vezes o comum`, b.recT.toFixed(0)); s.discharge(b); diz(solto(b) && b.st === "ok", "alta limpa");
    une(); a.st = "dead"; s.bury(a); diz(solto(a) && so(b), "enterro limpo");
    une(); m.help = b; b.par = a.par = null; b.anda = 2; b.helper = m; m.act = "ampara"; diz(["amparado", "costas"].includes(formaDe(b)), "o amigo leva"); s.dropHelp(m); diz(m.act !== "ampara" && !b.helper && !m.help, "largar encerra o ato"); void h;
    const S = s.supply[0], K = s.camp[0], G = s.art.guns.find((g) => !g.side && !g.wreck)!; const suja = (L: Soldier[]) => { for (const w of L) { w.st = "gone"; w.anda = 1; w.par = a; w.lado = 1; } }, limpo = (L: Soldier[]) => { const q = L.filter((w) => w.st === "ok"); return q.length > 0 && q.every(solto); };
    suja(S.c.men); S.create(); S.hire(); diz(limpo(S.c.men), "vaga de carregador e entregador limpa"); suja(K.c.men); K.cook(); K.bear(); diz(limpo(K.c.men), "vaga de cozinheiro e rancheiro limpa"); for (const w of G.crew) { w.st = "gone"; w.gun = null; w.anda = 1; w.par = a; } s.art.recruit(G); diz(limpo(G.crew), "vaga de servente limpa");
  }
  { // hospital cheio e fogo no capim, num campo sem inimigos nem padioleiros
    const campo = () => { const s = new Sim(-1, 3); s.mode = "treino"; s.commanders.length = 0; for (const m of s.men) if (m.side === 1) m.st = "gone"; for (const g of s.art.guns) if (g.side) for (const m of g.crew) m.gun = null; for (const t of s.med[0].teams) t.a.st = t.b.st = "gone"; s.med[0].reserve = 0; return s; }, fere = (m: Soldier, x: number, z: number, o: Partial<Soldier>) => Object.assign(m, { st: "down", hp: 0.1, hits: 2, hurt: 2, act: "idle", v: 0, crawl: true, bleed: 500, off: null, box: null, x, z, pose: 1, anda: 1, par: null, lado: 0, ergue: 0, ...o }), vai = (s: Sim, t: number, fim: () => boolean) => { for (const e = s.t + t; s.t < e && !fim(); ) { s.step(); s.events.length = 0; } }, raso = (s: Sim) => s.men.filter((q) => !q.side && !q.medic && !q.up && !q.rank && q.st === "ok");
    { const s = campo(), h = HOSPITAL[0], L = raso(s); for (const w of L.slice(0, 90)) { s.med[0].admit(w); w.recT = 1e6; } const T = L.slice(90, 100); T.forEach((w, i) => fere(w, h.x - 10 + i * 2, h.z - 30, {})); vai(s, 110, () => T.every((w) => w.st === "evac")); diz(T.every((w) => w.st === "evac"), "hospital cheio: quem chega a pé acha a sua esteira", `${T.filter((w) => w.st === "evac").length} de 10`); }
    { const s = campo(), [w, u, m] = raso(s); let r = 2.5; Object.defineProperty(s.wild, "alight", { get: () => true }); s.wild.warmth = (x, z) => (Math.min(Math.hypot(x - 202, z - 190), Math.hypot(x - 240.8, z - 190)) < r ? 1 : 0); s.wild.receio = s.wild.warmth; fere(w, 200, 190, { pose: 2, ergue: 1e6 }); fere(u, 240, 190, { pose: 2 }); Object.assign(m, { x: 240.7, z: 190, help: u, act: "ampara", away: true }); u.helper = m; vai(s, 12, () => false); diz(w.st === "down" && Math.hypot(w.x - 202, w.z - 190) >= r, "fogo: o deitado sai de rastos", `${w.st}, queimou ${w.burn.toFixed(2)}`); diz(m.st === "ok" && s.wild.warmth(m.x, m.z) === 0, "fogo: o amigo não fica ajoelhado nas chamas", m.st); }
  }
  const L = (process.argv[2] ?? "101,117").split(",").map(Number), P = Number(process.argv[3] ?? 3), fila = L.flatMap((s) => [{ s, liga: true }, { s, liga: false }]), out: R[] = [];
  await Promise.all(Array.from({ length: Math.min(P, fila.length) }, () => new Promise<void>((ok, no) => { const c = fork(fileURLToPath(import.meta.url)), vai = () => { const j = fila.shift(); if (j) c.send(j); else { c.disconnect(); ok(); } }; c.on("message", (r: R) => { out.push(r); vai(); }); c.on("exit", (k) => { if (k) no(new Error(`saiu com ${k}`)); }); vai(); })));
  if (process.env.SAIDA) writeFileSync(process.env.SAIDA, JSON.stringify(out));
  out.sort((a, b) => a.semente - b.semente || +a.liga - +b.liga); const todas: Volta[] = [];
  for (const r of out) { const q = `semente ${r.semente}, ${r.liga ? "ligada" : "desligada"}`, k = SELOS[r.semente]?.[+r.liga]; if (k !== undefined) diz(r.selo === k, `${q}: selo ${r.liga ? "anotado" : "do jogo de antes"}`, r.selo === k ? k : `${r.selo}, esperado ${k}`); else console.log("       ", q, "selo", r.selo);
    if (!r.liga) { diz(r.amparos === 0 && r.conta.dePe[0] + r.conta.dePe[1] === 0, `${q}: ninguém volta de pé`); continue; } const antes = out.find((o) => o.semente === r.semente && !o.liga)!;
    diz(!Object.keys(r.err).length, `${q}: estados sempre coerentes`, JSON.stringify(r.err)); diz(r.salto <= 3.6, `${q}: ninguém salta`, `${r.salto.toFixed(2)} m/s`); diz(r.porCia <= VOLTA.teto && Math.max(...r.junto) <= VOLTA.lado, `${q}: poucos largam a linha`, `por companhia ${r.porCia}, por lado ${r.junto}`); if (r.dist[2] > 400) diz(Math.abs(r.dist[0] - 0.48) < 0.03 && r.dist[1] <= 0.65, `${q}: o par vai junto`, `mediana ${r.dist[0]} m, p95 ${r.dist[1]}`);
    console.log("       ", q, `de pé ${r.conta.dePe}, sem cair ${r.conta.semCair}, pares ${r.conta.pares}, amparos ${r.conta.amparos} (às costas ${r.conta.costas}); chegam só ${r.conta.chegaSo}, em par ${r.conta.chegaPar}, com amigo ${r.conta.chegaAmigo}; pico fora da linha ${r.fora}, antes ${antes?.fora}`); todas.push(...r.voltas); }
  const E = todas.filter((v) => v.entregou), V = E.filter((v) => v.fim === "voltou"), conta: Record<string, number> = {}; for (const v of E) conta[v.fim] = (conta[v.fim] ?? 0) + 1; const T = V.map((v) => v.t), N = todas.filter((v) => !v.entregou), NV = N.filter((v) => v.fim === "voltou");
  console.log("        depois de entregar o ferido:", JSON.stringify(conta), `| em quanto tempo volta: mediana ${pc(T, 0.5)} s, p95 ${pc(T, 0.95)}, pior ${pc(T, 1)} | de que distância: mediana ${pc(V.map((v) => v.d), 0.5)} m, pior ${pc(V.map((v) => v.d), 1)} | por segundo ${pc(V.filter((v) => v.t > 3).map((v) => v.d / v.t), 0.5)} m`); console.log("        quem largou antes de entregar:", N.length, "voltaram", NV.length, "mediana", pc(NV.map((v) => v.t), 0.5), "s");
  if (E.length) diz(!E.some((v) => v.fim === "a batalha acabou" && v.t > 60 + v.d), "ninguém fica perdido depois de entregar o ferido", JSON.stringify(E.filter((v) => v.fim === "a batalha acabou").map((v) => [Math.round(v.t), Math.round(v.d)])));
  console.log(falhas ? `${falhas} falha(s)` : "tudo certo"); process.exit(falhas ? 1 : 0);
}
