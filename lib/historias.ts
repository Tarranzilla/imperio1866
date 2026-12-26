// As histórias da batalha: do diário de cada homem saem duas passagens e o destino dele, em frases curtas.
// Só entra o que aconteceu, com a hora; a escolha procura casos diferentes, dos dois lados.
import { clock, nameOf } from "./names";
import { aCoisa } from "./sim/canto";
import type { Caso, Fato, Pessoa, Quem } from "./sim/gente";
import { famaDe, type Feito } from "./sim/vida";
import type { Sim } from "./sim/sim";
import type { Side, Soldier } from "./sim/types";

export interface Historia { nome: string; de: string; side: Side; texto: string; /** Ele mesmo, se ainda ocupa a vaga no campo. */ s: Soldier | null }
/** Uma passagem: `a` vem antes da hora, `b` depois; sem hora, só `a`. */
interface Cena { k: string; peso: number; t: number; h: number | null; a: string; b: string; com: string[] }

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const as = (h: number) => `${Math.floor(h) % 24 === 1 ? "à" : "às"} ${clock(h)}`;
const lista = (L: string[]) => (L.length < 2 ? L[0] ?? "" : `${L.slice(0, -1).join(", ")} e ${L[L.length - 1]}`);
const chave = (q: Quem) => `${q.side}:${q.name}`;
const vezes = (n: number) => (n === 2 ? "duas vezes" : n === 3 ? "três vezes" : `${n} vezes`);

/** Passagens que contariam de novo o feito que deu o apelido. */
const MESMO: Record<Feito, string[]> = { mira: ["tiro"], ferro: ["tiro", "baioneta"], salvou: ["socorro"], vista: ["recado"], firme: ["boato"], vidas: ["ferida"] };
/** As passagens que dão para contar da vida de um homem. */
function cenas(p: Pessoa, fim: (q: Quem) => string, capitao: boolean): Cena[] {
  const F = [...p.diario].sort((a, b) => a.t - b.t), dos = (k: Caso) => F.filter((f) => f.k === k), L: Cena[] = [], poe = (k: string, peso: number, f: Fato, a: string, b = "", com: (Quem | undefined)[] = [], hora = true) => L.push({ k, peso, t: f.t, h: hora ? f.h : null, a, b, com: com.filter((q): q is Quem => !!q).map(chave) });
  const quem = (f: Fato) => (f.o ? nameOf(f.o) : "um companheiro"), unicos = (Q: Fato[]) => Q.filter((f, i) => !f.o || Q.findIndex((g) => g.o && chave(g.o) === chave(f.o!)) === i);
  const caiu = dos("ferido")[0]; if (caiu) {
    const depois = F.filter((f) => f.t >= caiu.t), so = depois.find((f) => f.k === "socorrido"), volta = depois.find((f) => f.k === "voltou" || f.k === "sarou"), autor = caiu.o && caiu.o.side !== p.side ? caiu.o : undefined;
    poe("ferida", 1 + (so ? 2.5 : 0) + (volta ? 4 : 0), caiu, `caiu ferido${autor ? ` por ${nameOf(autor)}` : ""}`, `${so ? `, e ${quem(so)} estancou o sangue` : ""}${volta ? `${so ? "; " : " e "}${as(volta.h)} ${volta.k === "sarou" ? "voltou à tropa, tratado num posto avançado" : "voltou do hospital"}` : ""}`, [autor, so?.o]);
  }
  const fuga = dos("fugiu"), firme = dos("firmou"); if (fuga.length) { const n = fuga.reduce((a, f) => a + f.n, 0), v = firme.find((f) => f.t > fuga[0].t); if (n > 1) poe("fuga", v ? 4.5 : 2, fuga[0], `fugiu pela primeira vez`, `; foram ${vezes(n)} ao todo${v ? `, e voltou à tropa ${firme.reduce((a, f) => a + f.n, 0) >= n ? (n === 2 ? "nas duas" : "em todas") : as(v.h)}` : ""}`); else poe("fuga", v ? 4 : 1.5, fuga[0], "fugiu", v ? ` e ${as(v.h)} já tinha voltado à tropa` : ""); }
  const perdas = unicos(dos("perdeu")); if (perdas.length === 1) poe("perda", 3.5, perdas[0], `perdeu o amigo ${quem(perdas[0])}`, "", [perdas[0].o]); else if (perdas.length) poe("perda", 5, perdas[0], `perdeu ${["dois", "três"][perdas.length - 2] ?? perdas.length} amigos: ${lista(perdas.slice(0, 3).map((f) => `${quem(f)} ${as(f.h)}`))}`, "", perdas.map((f) => f.o), false);
  const soc = unicos(dos("socorreu")); if (soc.length) { const f = soc[0], d = f.o && soc.length === 1 ? fim(f.o) : ""; poe("socorro", 3.5 + Math.min(2, soc.length - 1), f, `estancou o ferimento de ${quem(f)}`, d ? `, que ${d}` : soc.length > 1 ? `; depois socorreu ${lista(soc.slice(1, 3).map(quem))}` : "", soc.map((q) => q.o)); }
  const cmd = dos("comando")[0]; if (cmd) poe("comando", 4.5, cmd, capitao ? "voltou ao comando da companhia" : "assumiu o comando no lugar do capitão");
  const peca = dos("canhao")[0]; if (peca) poe("canhao", 4, peca, "deixou a fila e passou a servir num canhão");
  const ab = dos("abateu")[0]; const artilheiro = p.de === "Artilharia"; if (ab) poe("tiro", (ab.n > 1 ? Math.min(6, 1 + ab.n) : 0.8) * (artilheiro ? 0.5 : 1), ab, ab.n > 1 ? `${artilheiro ? "com o seu canhão, " : ""}pôs ${ab.n} adversários fora de combate` : "pôs um adversário fora de combate", "", [], false);
  const deu = unicos(dos("partilhou")); if (deu.length) poe("cartucho", 2 + 0.5 * Math.min(3, deu.length - 1), deu[0], `dividiu os cartuchos com ${lista(deu.slice(0, 2).map(quem))}`, "", deu.map((f) => f.o)); const veio = dos("recebeu")[0]; if (veio) poe("cartucho", 1.2, veio, `ficou quase sem munição, e ${quem(veio)} lhe passou cartuchos`, "", [veio.o]);
  const viu = dos("vingar").find((f) => ![...perdas, ...soc].some((q) => q.o && f.o && chave(q.o) === chave(f.o))); if (viu) poe("raiva", 2.2, viu, `viu cair ${quem(viu)}`, viu.o && fim(viu.o) ? `, que ${fim(viu.o)}` : "", [viu.o]);
  const fama = dos("apelido")[0]; if (fama && p.apelido) poe("fama", 5, fama, `ganhou o apelido de “${p.apelido}”`, `, porque ${famaDe(p)}`); const vet = dos("veterano")[0]; if (vet) poe("veterano", 2, vet, "já era tido por veterano"); const aco = dos("baioneta"); if (aco.length) poe("baioneta", 2.2, aco[0], "saiu vivo da luta corpo a corpo");
  const deuAula = unicos(dos("ensinou")); if (deuAula.length) { const d = deuAula.length === 1 && deuAula[0].o ? fim(deuAula[0].o) : ""; poe("mestre", 2.4 + 0.6 * Math.min(3, deuAula.length - 1), deuAula[0], deuAula.length > 1 ? `ensinou ${deuAula.length} recrutas: ${lista(deuAula.slice(0, 3).map(quem))}` : `ensinou o recruta ${quem(deuAula[0])}`, d ? `, que ${d}` : "", deuAula.map((q) => q.o), deuAula.length === 1); } const licao = dos("aprendeu")[0]; if (licao) poe("mestre", 2, licao, `aprendeu com o veterano ${quem(licao)}`, "", [licao.o]);
  const ran = dos("cozinhou"); if (ran.length) poe("oficio", 2.2, ran[0], "fez o rancho da companhia na fogueira"); const toc = dos("tocou"); if (toc.length) poe("oficio", 2.2, toc[0], `tocou ${p.side ? "flauta" : "pandeiro"} para os companheiros`);
  const lem = dos("lembrou")[0]; if (lem) poe("lembranca", 4.2, lem, `guardou ${lem.que ? aCoisa(lem.que) : "uma lembrança"} de ${quem(lem)}`, "", [lem.o]);
  const rec = dos("recado")[0]; if (rec) poe("recado", 2.5, rec, `levou um recado do capitão a outra companhia`); const avi = dos("avisou")[0]; if (avi) poe("recado", 2, avi, "viu o inimigo antes dos outros e deu o alarme"); const vul = dos("vulto")[0]; if (vul) poe("boato", 3, vul, "jurou ter visto um vulto na noite"); const cor = dos("cortou")[0]; if (cor) poe("boato", 2.8, cor, "desmentiu um boato e acalmou os companheiros");
  const esp = dos("espiou")[0]; if (esp) poe("passeio", 0.9, esp, "saiu sozinho para olhar os arredores"); const rasp = dos("raspao")[0]; if (rasp) poe("ferida", 1.2, rasp, "foi atingido de raspão");
  return L;
}

export function historias(sim: Sim, n = 5): Historia[] {
  const G = sim.mente.gente, homem = new Map<string, Soldier>(), idos = new Map<string, Pessoa>(); for (const m of sim.men) homem.set(chave(m), m); for (const p of G.passados) idos.set(chave(p), p);
  const morto = (p: Pessoa) => p.diario.some((f) => f.k === "morreu"), fim = (q: Quem) => { const m = homem.get(chave(q)), p = idos.get(chave(q)); return m ? (m.st === "dead" ? "morreu depois" : m.st === "evac" ? (m.posto ? "chegou ao posto avançado" : "chegou ao hospital") : m.st === "ok" ? "sobreviveu" : "") : p && morto(p) ? "morreu depois" : ""; };
  /** Como acabou, para fechar a história. `usou`: o ferimento já foi contado. */
  const destino = (p: Pessoa, s: Soldier | null, i: number, usou: Cena[]) => {
    const ult = (k: Caso) => [...p.diario].reverse().find((f) => f.k === k), m = ult("morreu"), r = ult("rendeu"), st = s?.st; if (m) return `Morreu ${as(m.h)}.`; if (st === "dead") return "Morreu no fim do combate.";
    if (st === "ok") return [`Terminou a batalha de pé${s!.tours ? "" : ", sem precisar de hospital"}.`, "Estava em campo quando o combate acabou.", "Chegou vivo ao fim do combate."][i % 3];
    if (st === "rout") { const j = p.diario.findIndex((f) => f.k === "fugiu"), n = p.diario.reduce((a, f) => a + (f.k === "fugiu" ? f.n : 0), 0); return n > 1 || (j >= 0 && p.diario.slice(j + 1).some((f) => f.k === "firmou")) ? "No fim do combate, fugia outra vez." : usou.some((c) => c.k === "fuga") ? "Ainda fugia quando o combate acabou." : "Fugia quando o combate acabou."; } if (st === "down") return s!.anda ? "Quando o combate acabou, ferido, ainda ia a caminho de quem o tratasse." : "Quando o combate acabou, estava caído no campo, à espera de socorro.";
    if (st === "evac") { const a = s!.posto ? "posto avançado" : "hospital", h = ult(s!.posto ? "posto" : "hospital"); return h ? `Foi para o ${a} ${as(h.h)} e lá estava no fim do combate.` : `Terminou no ${a}.`; }
    if (r) return `Rendeu-se ${as(r.h)} e terminou prisioneiro.`; if (st === "sur") return "Terminou prisioneiro."; return ult("hospital") ? "Foi para o hospital e não voltou a combater." : ult("fugiu") ? "Fugiu do campo e não voltou." : "Não estava mais em campo no fim do combate.";
  };
  const T = [...G.todos.map((p) => ({ p, s: sim.men[p.id] as Soldier | null })), ...G.passados.map((p) => ({ p, s: null }))].filter((q) => q.p.diario.length && (q.s ? q.s.name === q.p.name : true)).map(({ p, s }) => {
    const Q = cenas(p, fim, sim.men[p.id].c.men[0]?.id === p.id), L = (p.por && Q.some((c) => c.k === "fama") ? Q.filter((c) => !MESMO[p.por!].includes(c.k)) : Q).sort((a, b) => b.peso - a.peso), top: Cena[] = []; for (const c of L) if (top.length < 2 && !top.some((q) => q.k === c.k)) top.push(c); // duas passagens de assuntos diferentes
    return { p, s, top, v: top.reduce((a, c, i) => a + c.peso * (i ? 0.8 : 1), 0) + (morto(p) ? 1 : 0) + (p.name % 97) * 0.002 };
  }).filter((q) => q.v > 2.5);
  const usados = new Map<string, number>(), citados = new Set<string>(), lado = [0, 0], out: Historia[] = [], teto = Math.ceil(n / 2);
  while (out.length < n && T.length) {
    let b = -1, bv = 0; T.forEach((q, i) => { const falta = lado[q.p.side] >= teto && T.some((r) => r.p.side !== q.p.side); let v = q.v * (falta ? 0.05 : 1) * (citados.has(chave(q.p)) ? 0.2 : 1); for (const c of q.top) { v *= 0.6 ** (usados.get(c.k) ?? 0); if (c.com.some((k) => citados.has(k))) v *= 0.4; } if (v > bv) { bv = v; b = i; } });
    if (b < 0) break; const { p, s, top } = T.splice(b, 1)[0], C = [...top].sort((a, c) => a.t - c.t); lado[p.side]++; citados.add(chave(p)); for (const c of top) { usados.set(c.k, (usados.get(c.k) ?? 0) + 1); for (const k of c.com) citados.add(k); }
    const frases = C.map((c, i) => (c.h === null ? `${maiuscula(c.a)}.` : (i + out.length) % 2 && !c.b.startsWith(", que") ? `${maiuscula(c.a)} ${as(c.h)}${c.b}.` : `${maiuscula(as(c.h))} ${c.a}${c.b}.`));
    out.push({ nome: nameOf(p), de: p.de, side: p.side, texto: [...frases, destino(p, s, out.length, top)].join(" "), s: s && s.st !== "gone" ? s : null });
  }
  return out;
}
