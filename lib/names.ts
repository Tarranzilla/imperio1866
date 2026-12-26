import { playsOf } from "./sim/band";
import { arm, type Sim } from "./sim/sim";
import type { Fato, Pessoa, Quem } from "./sim/gente";
import { nivelDe } from "./sim/vida";
import { sorte } from "./sim/gente";
import { OBRADA, aCoisa, type Base } from "./sim/canto";
import type { Aviso, Marca } from "./sim/noticia";
import { art, chefe } from "./sim/planos";
import { RESERVA } from "./sim/guarnicao";
import { formaDe, type Forma } from "./sim/retirada";
import type { Posto } from "./sim/postos";
import type { Company, Soldier } from "./sim/types";

const FIRST = [["José", "João", "Antônio", "Manoel", "Francisco", "Joaquim", "Pedro", "Luiz", "Raimundo", "Benedito", "Vicente", "Felipe", "Inácio", "Domingos", "Severino", "Cipriano", "Bernardo", "Tomé", "Lourenço", "Firmino"], ["José", "Juan", "Pedro", "Francisco", "Ramón", "Blas", "Vicente", "Cayetano", "Dolores", "Bernardino", "Policarpo", "Eusebio", "Marcos", "Tomás", "Ignacio", "Basilio", "Gaspar", "Fermín", "Anselmo", "Roque"]];
const LAST = [["da Silva", "dos Santos", "Pereira", "de Souza", "do Nascimento", "Ferreira", "da Conceição", "Alves", "Ribeiro", "de Oliveira", "Barbosa", "Gomes", "de Jesus", "Teixeira", "Moreira", "Cardoso", "das Neves", "Rocha", "Bezerra", "Nogueira", "Machado", "Correia", "Pinto"], ["Benítez", "Giménez", "Ayala", "Cabral", "Ortiz", "Villalba", "Duarte", "Rojas", "Ojeda", "Cáceres", "Báez", "Insfrán", "Acosta", "Yegros", "Aquino", "Franco", "Melgarejo", "Vera", "Romero", "Candia", "Escobar", "Fretes", "Ibarra"]];
/** Nome inventado, sempre o mesmo para o mesmo homem. */
export const nameOf = (s: Quem) => { const n = s.name >>> 0, F = FIRST[s.side], L = LAST[s.side]; return `${F[(n * 13 + (n >> 5)) % F.length]} ${L[(n * 7 + (n >> 3)) % L.length]}`; };
const PART: [number, string][] = [[1, "na cabeça"], [2, "no braço esquerdo"], [4, "no braço direito"], [8, "na perna esquerda"], [16, "na perna direita"], [32, "no peito"], [64, "na barriga"]];
const enumera = (L: string[]) => (L.length < 2 ? L[0] ?? "" : `${L.slice(0, -1).join(", ")} e ${L[L.length - 1]}`), QUANTAS = ["", "uma vez", "duas vezes", "três vezes"];
/** O que ele já passou, numa frase. */
export function story(s: Soldier): string {
  const L = PART.filter(([b]) => s.scar & b).map((p) => p[1]), out: string[] = [];
  if (s.tours) out.push(`Ferido ${enumera(L)}, voltou à tropa ${QUANTAS[s.tours] ?? `${s.tours} vezes`}`); else if (s.st === "ok" || s.st === "rout") out.push("Nunca caiu ferido");
  out.push(s.kills ? `${s.kills} ${s.kills === 1 ? "adversário posto" : "adversários postos"} fora de combate` : "nenhum adversário abatido"); const t = out.join("; "); return `${t.charAt(0).toUpperCase()}${t.slice(1)}.`;
}
const GRAU = ["", "leve", "grave", "muito grave"], MEMBRO: [number, string][] = [[2, "Braço esquerdo arrancado"], [4, "Braço direito arrancado"], [8, "Perna esquerda arrancada"], [16, "Perna direita arrancada"]];
/** O ferimento de agora: arma, lugar e gravidade. Vazio se não há. Quem segue em combate só pode trazer um de raspão. */
export function feridaDe(s: Soldier): string {
  const onde = PART.find(([b]) => b === s.onde)?.[1] ?? "", caiu = s.st === "down" || s.st === "evac", lamina = s.side ? "Golpe de arma branca" : "Corte de baioneta"; // só o Brasil tem lanceiros
  if (!caiu) return (s.st === "ok" || s.st === "rout") && s.hp < 1 && !s.grav && onde ? (s.causa === 3 ? `Queimadura leve ${onde}` : s.causa === 1 ? `Corte leve ${onde}` : `${s.causa ? "Estilhaço" : "Bala"} de raspão ${onde}`) : "";
  if (!s.grav) return ""; const g = GRAU[s.grav], m = MEMBRO.find(([b]) => s.gib & b); if (m) return `${m[1]}, ${g}`; if (s.causa === 3) return `Queimaduras ${s.grav === 3 ? "muito graves" : s.grav === 2 ? "graves" : "leves"}`;
  return onde ? `${[s.onde === 1 ? "Bala de raspão" : "Bala", lamina, "Estilhaço"][s.causa]} ${onde}, ${g}` : `Ferimento ${g}`; // quem leva um tiro em cheio na cabeça não sobrevive
}
/** O posto avançado em que este homem é enfermeiro, ou nulo. */
export const enfermeiroDe = (s: Soldier, sim: Sim): Posto | null => (s.medic ? sim.med[s.side].postos.L.find((p) => p.enf.includes(s)) ?? null : null);
/** Situação de um posto avançado, para a etiqueta e as listas; `n`: esteiras ocupadas. */
export const postoEm = (p: Posto, n: number) => (p.st === "vai" ? "a caminho" : p.st === "monta" ? "montando" : p.st === "pronto" ? `${n} de ${p.camas.length}` : p.muda ? "mudando" : "fechando");
/** O que faz quem está fora do posto; `on`: já chegou. */
const FORA: Record<NonNullable<Soldier["off"]>["k"], (on: boolean) => string> = { dormir: (on) => (on ? "Dormindo" : "Indo dormir"), comer: (on) => (on ? "Comendo" : "Indo buscar comida"), obra: (on) => (on ? "Ajeitando a trincheira" : "Indo ajeitar a trincheira"), roda: (on) => (on ? "De folga com os companheiros" : "Indo sentar com os companheiros"), rancho: (on) => (on ? "Cozinhando para a companhia" : "Indo cozinhar para a companhia"), licao: (on) => (on ? "Treinando um recruta" : "Indo treinar um recruta"), espia: (on) => (on ? "De folga, olhando os arredores" : "De folga, andando pelos arredores"), canto: (on) => (on ? "No recanto da turma" : "Indo ao recanto da turma"), recado: () => "Levando um recado", balde: () => "Combatendo o fogo com baldes de água" };
/** Como volta o ferido que se aguenta; `o`: com quem vai. */
const VOLTAM: Record<Exclude<Forma, "">, (o: string, d: string) => string> = { curvado: (_, d) => `Ferido, vai curvado ao ${d}`, muleta: () => "Ferido, manca com o fuzil de muleta", guia: (o) => `Ferido, ampara ${o}, também ferido`, apoiado: (o) => `Ferido, volta apoiado em ${o}`, amparado: (o) => `Ferido, levado por ${o}`, costas: (o) => `Ferido, às costas de ${o}` };
const volta = (s: Soldier) => { const f = formaDe(s), o = s.anda === 2 ? s.helper : s.par; return !f ? "" : s.pose === 2 && s.anda === 1 ? "Caído, junta forças para se levantar" : VOLTAM[f](o ? nameOf(o) : "um companheiro", s.posto ? "posto avançado" : "hospital"); };
/** `vigia`: está de sentinela pela companhia. */
export const stateOf = (s: Soldier, vigia = false) => (s.st === "down" ? volta(s) || "Caído, à espera de socorro" : s.st === "evac" ? (s.posto ? "No posto avançado" : "No hospital") : s.st === "dead" ? "Morto" : s.st === "gone" ? "Fora do campo" : s.st === "rout" ? "Fugindo" : s.st === "sur" ? (s.v > 0.1 ? "Rendido, levado sem armas ao cercado inimigo" : "Prisioneiro") : s.act === "ampara" ? "Socorrendo um amigo ferido" : s.off ? (s.off.st === "up" ? "Acordando" : (s.off.aluno ? "Aprendendo com um veterano" : FORA[s.off.k](s.off.st === "on"))) : s.gun ? "Servindo num canhão" : s.medic ? "Em serviço na retaguarda" : s.up ? "A cavalo" : s.c.band ? `Músico, ${playsOf(s)}` : s.rank === 1 ? (s === s.c.men[0] ? "Capitão" : "Sargento no comando") : s.rank === 2 ? "Porta-bandeira" : vigia ? "De sentinela" : s.c.cd < 230 ? "Em combate" : "No posto");

/** Hora do dia por extenso curto: 14h20. */
export const clock = (h: number) => { const m = Math.floor(h * 60 + 1e-6) % 1440; return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`; };
/** Quanto já viu de guerra; vazio com a experiência desligada. */
export const pracaDe = (s: Soldier, p: Pessoa, sim: Sim) => (!sim.mente.on.vida || s.medic ? "" : { recruta: "recruta", feito: "soldado feito", veterano: "veterano" }[nivelDe(p.xp)]);
/** O jeito dele em até duas palavras: só o que foge muito do comum, começando pelo mais marcado. */
export function jeitoDe(s: Soldier, p: Pessoa): string[] {
  const j = p.jeito, L: [number, string, string][] = [[j.paciente, "paciente", "afobado"], [j.curioso, "curioso", ""], [j.camarada, "camarada", ""], [j.falador, "falador", "calado"]];
  const F = L.map(([v, alto, baixo]) => ({ v, n: v > 0.72 ? alto : v < 0.2 ? baixo : "" })); F.push({ v: s.brave, n: s.brave > 0.8 ? "corajoso" : s.brave < 0.3 ? "assustado" : "" });
  return F.filter((q) => q.n).sort((a, b) => Math.abs(b.v - 0.5) - Math.abs(a.v - 0.5)).slice(0, 2).map((q) => q.n);
}
/** Como está um amigo, visto de `s`. */
export const situacao = (o: Soldier, s: Soldier) => (o.st === "dead" ? "morto" : o.st === "down" ? "ferido" : o.st === "evac" ? (o.posto ? "no posto avançado" : "no hospital") : o.st === "rout" ? "em fuga" : o.st === "sur" ? "prisioneiro" : o.st === "gone" ? "fora do campo" : o.off?.k === "dormir" && o.off.st === "on" ? "dormindo" : Math.hypot(o.x - s.x, o.z - s.z) < 10 ? "perto" : "longe");
/** Um fato do diário em palavras; vazio se não há o que dizer. */
export function fatoEm(f: Fato): string {
  const o = f.o ? nameOf(f.o) : "", n = f.n, vezes = n > 1 ? ` ${n} vezes` : "";
  switch (f.k) {
    case "chegou": return "Chegou para completar a tropa";
    case "ferido": return o ? `Caiu ferido por ${o}` : "Caiu ferido";
    case "raspao": return n > 1 ? `Atingido de raspão${vezes}` : o ? `Atingido de raspão por ${o}` : "Atingido de raspão";
    case "socorrido": return o ? `Socorrido por ${o}` : "Socorrido por um companheiro";
    case "hospital": return "Chegou ao hospital";
    case "voltou": return "Voltou do hospital";
    case "posto": return "Chegou ao posto avançado";
    case "sarou": return "Tratado no posto avançado, voltou à companhia";
    case "socorreu": return o ? `Estancou o ferimento de ${o}` : "Socorreu um ferido";
    case "perdeu": return o ? `Perdeu o amigo ${o}` : "Perdeu um amigo";
    case "abateu": return n > 1 ? `Pôs ${n} adversários fora de combate` : "Pôs um adversário fora de combate";
    case "fugiu": return "Fugiu do combate";
    case "firmou": return "Parou de fugir e voltou";
    case "comando": return "Assumiu o comando";
    case "canhao": return "Passou a servir num canhão";
    case "partilhou": return `Dividiu cartuchos com ${o || "um companheiro"}`;
    case "recebeu": return `Recebeu cartuchos de ${o || "um companheiro"}`;
    case "recado": return o ? `Levou um recado a ${o}` : "Levou um recado";
    case "avisou": return o ? `Avisou ${o} do inimigo` : "Viu o inimigo e deu o alarme";
    case "vulto": return "Jurou ter visto um vulto na noite";
    case "cortou": return "Desmentiu um boato e acalmou os outros";
    case "espiou": return "Saiu para olhar os arredores";
    case "vingar": return o ? `Viu ${o} cair e ficou com raiva` : "Viu um amigo cair e ficou com raiva";
    case "baioneta": return n > 1 ? `Saiu vivo da luta corpo a corpo${vezes}` : "Saiu vivo da luta corpo a corpo";
    case "feito": return o ? `Deixou de ser recruta, ensinado por ${o}` : "Deixou de ser recruta";
    case "veterano": return "Já é dos veteranos";
    case "apelido": return "Ganhou um apelido na companhia";
    case "aprendeu": return `Treinou com o veterano ${o}`;
    case "ensinou": return `Treinou o recruta ${o}`;
    case "cozinhou": return `Fez o rancho da companhia${f.n > 1 ? ` ${f.n} vezes` : ""}`;
    case "tocou": return `Tocou ${f.n > 1 ? `${f.n} vezes ` : ""}para os companheiros`;
    case "canto": return n > 1 ? `Arrumou ${n} recantos para a turma` : "Arrumou um recanto para a turma";
    case "lembrou": return `Guardou ${f.que ? aCoisa(f.que) : "uma lembrança"} de ${o}`;
    case "semcanto": return "Perdeu as suas coisas numa explosão";
    case "rendeu": return "Rendeu-se";
    case "morreu": return "Morreu";
    default: return "";
  }
}
/** O que ele faz no recanto da turma. */
const BASE: Record<Base, string> = { mala: "uma mala para as coisas da turma", cesto: "um cesto para as coisas da turma", trouxas: "as trouxas da turma", prateleira: "uma prateleira para a turma", oratorio: "um oratório pelos que morreram", barril: "um barril para servir de mesa", caixote: "um caixote para servir de mesa", manta: "uma manta no chão", toco: "um toco para servir de mesa" };
function cantoEm(s: Soldier, on: boolean): string {
  const o = s.off!, q = o.trem, base = o.canto!.base; if (!on) return o.faz === "lembra" && q ? `vai buscar uma lembrança de ${nameOf(q.de)}, que morreu` : o.faz === "monta" ? `vai arrumar ${BASE[base]}` : o.faz === "poe" && q ? (q.k === "cruz" && q.veio ? `vai fincar uma cruz por ${nameOf(q.veio)}` : `vai deixar ${aCoisa(q.k)} no recanto da turma`) : o.faz === "le" ? (q?.k === "carta" ? "vai reler uma carta" : q?.k === "retrato" ? "vai olhar um retrato" : "vai ler um pouco") : o.faz === "mate" ? (q?.k === "cuia" ? "vai tomar mate" : "vai beber da caneca") : { acende: "vai acender a vela da turma", reza: "vai rezar", talha: "vai talhar madeira", joga: "vai jogar cartas" }[o.faz as string] ?? "vai arrumar as suas coisas";
  switch (o.faz) {
    case "monta": return `${OBRADA.has(base) ? "faz" : "ajeita"} ${BASE[base]}`; case "poe": return q?.k === "cruz" && q.veio ? `finca uma cruz por ${nameOf(q.veio)}` : q ? `deixa ${aCoisa(q.k)} no recanto da turma` : "arruma as suas coisas"; case "lembra": return q ? `guarda ${aCoisa(q.k)} de ${nameOf(q.de)}, que morreu` : "guarda uma lembrança"; case "acende": return "acende a vela da turma";
    case "reza": return q?.k === "cruz" && q.veio ? `reza por ${nameOf(q.veio)}` : "reza"; case "le": return q?.k === "livro" ? "lê um livro" : q?.veio ? `${q.k === "carta" ? "relê a carta" : "olha o retrato"} que era de ${nameOf(q.veio)}` : q?.k === "carta" ? "relê a carta de casa" : "olha o retrato que trouxe de casa"; case "talha": return "talha um pedaço de madeira"; case "joga": return o.t > 16 || s.c.men.some((m) => m !== s && m.off?.faz === "joga" && m.off.st === "on" && m.off.canto === o.canto) ? "joga cartas com os companheiros" : "embaralha as cartas e espera parceiro"; default: return q?.k === "cuia" ? "toma mate no recanto da turma" : "bebe da caneca, sentado com a turma";
  }
}
/** Uma companhia dita por extenso, com o artigo. */
export const esta = (c: Company) => `${art(c)} ${c.name} do ${c.b.short}`;
/** Tempo passado, curto: 40 s, 3 min. */
export const tempo = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);
const uns = (n: number) => Math.max(5, n < 15 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10);
/** A última notícia de uma companhia inimiga, por extenso. */
export function vistoEm(m: Marca, sim: Sim): string { const s = m.por, c = s.c, de = c.id >= 0 && !s.gunner && !c.band ? `${c.name} do ${c.b.short}` : sim.mente.gente.de(s).de; return `Visto há ${tempo(m.idade)} por ${nameOf({ side: s.side, name: m.nome })}, ${de}; cerca de ${uns(m.n)} homens`; }
/** O grito de quem espalha uma notícia, na língua dele, e a gravação que diz o mesmo, se houver. */
export function gritoDe({ s, f, alto }: Aviso, sim: Sim): { txt: string; som: ["fala" | "ordem", number] | null } {
  const es = s.side === 1, r = sorte(s.name, f.id, 17), n = uns(f.n), dx = f.x - s.x, dz = f.z - s.z, h = s.c.h, lado = dx * Math.cos(h) - dz * Math.sin(h), frente = dx * Math.sin(h) + dz * Math.cos(h), so = (txt: string) => ({ txt, som: null });
  if (f.k === "boato" && sim.light >= 0.35) return so(es ? `¡Vienen como ${n}!` : `Vêm uns ${n} aí!`); // vulto, só no escuro
  if (f.k === "boato") return !alto || r < 0.3 ? (es ? { txt: "¿Escuchaste eso?", som: ["fala", 13] } : { txt: "Você ouviu isso?", som: ["fala", 17] }) : so(r < 0.65 ? (es ? "¡Hay un bulto ahí!" : "Tem um vulto ali!") : es ? `¡Vienen como ${n}!` : `Vêm uns ${n} aí!`);
  if (!alto && r < 0.5) return so(es ? `Allá hay como ${n}.` : `Tem uns ${n} lá adiante.`); if (!alto) return es ? { txt: "Mirá allá, el otro lado.", som: ["fala", 2] } : { txt: "Olha lá, do outro lado.", som: ["fala", 2] };
  const flanco = Math.abs(lado) > Math.abs(frente) * 1.2, cav = sim.cos.find((c) => c.id === f.de)?.up; if (cav) return so(es ? "¡Caballería!" : "Cavalaria!"); if (flanco && s === s.c.cap) return es ? { txt: "¡Al flanco!", som: ["ordem", 7] } : { txt: "Olhem o flanco!", som: ["ordem", 11] };
  if (r < 0.3 && f.n > 7) return so(es ? `¡Son como ${n}!` : `São uns ${n}!`); if (flanco) return so(lado > 0 ? (es ? "¡Enemigo a la izquierda!" : "Inimigo à esquerda!") : es ? "¡Enemigo a la derecha!" : "Inimigo à direita!");
  if (frente < 0) return so(es ? "¡Enemigo por atrás!" : "Inimigo atrás de nós!"); return es ? (r < 0.6 ? { txt: "Ya vienen los cambá.", som: ["fala", 3] } : so("¡Enemigo al frente!")) : so("Inimigo à frente!");
}
/** O que o curioso foi olhar, pelo que há junto de onde ele para. */
function vista(s: Soldier, S: Sim): string {
  const { x, z } = s.off!, junto = (q: { x: number; z: number }) => Math.hypot(q.x - x, q.z - z) < 4.5; if (S.art.guns.some(junto)) return "o canhão"; if (S.camp[s.side].kitchens.some(junto)) return "a cozinha"; if (S.wild.hearths.some(junto)) return "a fogueira";
  const c = S.cos.find((q) => q !== s.c && q.side === s.side && q.active > 0 && Math.hypot(q.cx - x, q.cz - z) < 12); return c ? `${c.cav ? "o" : "a"} ${c.name} do ${c.b.short}` : S.objs.find(junto)?.name ?? "o que há por perto";
}
/** Por que ele faz o que faz agora, em poucas palavras. Vazio quando o estado já diz tudo. Segue a mesma ordem das decisões em `Sim.think`. */
export function porque(s: Soldier, sim: Sim): string {
  const c = s.c, G = sim.mente.gente, p = G.de(s), T = c.trench, amigo = (o: Soldier) => (G.laco(s, o) > 0 ? `o amigo ${nameOf(o)}` : nameOf(o)), de = (o: Soldier) => (G.laco(s, o) > 0 ? `do amigo ${nameOf(o)}` : `de ${nameOf(o)}`);
  if (s.st === "dead" || s.st === "gone" || s.st === "sur") return "";
  const lar = (w: Soldier) => (w.posto ? "posto avançado" : "hospital"), d = lar(s);
  if (s.st === "evac" && s.posto) return s.trat === 0 ? "espera a vez de ser tratado" : s.trat === 1 ? "é tratado por um enfermeiro" : s.grav < 3 ? "já tratado, repousa antes de voltar à companhia" : s.carrier ? "estancado; a padiola já vem para levá-lo ao hospital" : "estancado; espera a padiola que o levará ao hospital";
  if (s.st === "evac") return s.gib ? "ferido demais para voltar a combater" : s.grav === 3 ? "entre a vida e a morte: talvez não volte a combater" : "recupera-se para voltar à tropa";
  if (s.st === "down") {
    const h = s.helper, f = formaDe(s), o = s.par ? nameOf(s.par) : ""; if (s.lift > 0.05) return `vai de padiola para o ${d}`;
    if (f && s.anda === 2) return s.pose === 2 ? "deita-se com o amigo até o fogo aliviar" : f === "costas" ? "não se aguenta nas pernas: o amigo o leva às costas" : `o amigo o leva ao ${d}`;
    if (h?.act === "ampara") return `${amigo(h)} ${h.ergue ? (s.pose === 2 ? "o ajuda a levantar-se" : "o segura para irem juntos") : "vem buscá-lo"}`;
    if (f && !h && !s.carrier) return s.pose === 2 ? (s.sup > 0.25 ? "deitado: espera o fogo aliviar para seguir" : "recobra as forças para se levantar") : sim.t < s.ergue ? "dobra-se de dor e toma fôlego" : f === "guia" ? `ampara ${o}, também ferido, até o ${d}` : f === "apoiado" ? `segue para o ${d} apoiado em ${o}` : f === "muleta" ? `vai sozinho ao ${d}: a perna ferida mal o sustenta` : `vai sozinho ao ${d}, curvado sobre a ferida`;
    if (h) return h.act === "treat" ? `${nameOf(h)} estanca o ferimento` : h.act === "drag" ? `${nameOf(h)} o arrasta para fora do fogo` : `${nameOf(h)} vem buscá-lo`;
    return s.carrier ? "espera os padioleiros, que já vêm" : s.crawl ? `arrasta-se para o ${d}` : s.trat === 2 ? "estancado; espera a padiola que o levará ao hospital" : s.stab ? "ferimento estancado; espera a padiola" : "perde sangue e espera ajuda";
  }
  if (s.st === "rout") return c.rallyT > sim.t && c.cap ? `foge, mas ouve o ${chefe(c)} chamar` : "foge: perdeu a coragem";
  if (sim.wild.alight && sim.wild.warmth(s.x, s.z) > 0.2) return "corre do fogo no capim";
  if (s.act === "ampara" && s.help) { const a = s.help; return a.anda !== 2 ? (!s.ergue ? `vai buscar ${amigo(a)}, que ${a.pose === 2 ? "caiu" : "está ferido"}` : a.pose === 2 ? `ajuda ${amigo(a)} a levantar-se` : `segura ${amigo(a)} para irem juntos`) : a.pose === 2 ? `deita-se com ${amigo(a)} até o fogo aliviar` : formaDe(a) === "costas" ? `leva ${amigo(a)} às costas para o ${lar(a)}` : `leva ${amigo(a)} ao ${lar(a)}`; }
  const q = sim.mente.raiva[s.id] > sim.t ? [...p.diario].reverse().find((f) => f.o && (f.k === "perdeu" || f.k === "vingar")) : undefined, raiva = q ? `, com raiva: ${q.k === "perdeu" ? "perdeu" : "viu cair"} ${nameOf(q.o!)}` : "";
  const M = sim.mente, N = M.on.noticia ? M.noticia : null, plano = M.on.planos ? M.planos.de(c) : null, junto = plano && plano.k !== "fogo" && plano.est !== "recado" ? (plano.a === c ? plano.b : plano.a) : null, toque = junto ? ", à espera do toque de carga" : "";
  const com = G.com(s); if (com) return `conversa com ${amigo(com)}`;
  if (s.off) {
    const on = s.off.st === "on"; switch (s.off.k) {
      case "dormir": return s.off.st === "up" ? "acaba de acordar e se levanta" : on ? "dorme enquanto outros vigiam" : s.off.pouso ? "retira-se da linha para dormir" : "vai dormir: está cansado";
      case "comer": return on ? "come a sua porção" : "vai à cozinha: está com fome";
      case "rancho": return on ? "mexe a panela e serve quem está na roda" : "vai à fogueira fazer o rancho";
      case "balde": { const f = sim.balde.de(s), q = f?.foco.p ? "do posto de enfermaria" : "da trincheira"; return !f ? "" : f.fase === "enche" ? "enche o balde para apagar o fogo" : f.fase === "leva" ? `leva água para o fogo que chega perto ${q}` : f.fase === "joga" ? "joga água no fogo" : f.fase === "devolve" ? "guarda o balde: o fogo cedeu" : `vai buscar água: o fogo chega perto ${q}`; }
      case "obra": return on ? M.oficios.obra(s, s.off.item!) > 1 ? "trabalha na trincheira com mão de quem é do ofício" : "ajeita a trincheira na hora calma" : "vai ajeitar a trincheira na hora calma";
      case "canto": return cantoEm(s, on);
      case "roda": return M.oficios.tocando(s) ? `toca ${s.side ? "flauta" : "pandeiro"} para os companheiros` : on ? "descansa: nenhum inimigo perto" : "vai descansar: nenhum inimigo perto";
      case "licao": { const A = M.licao.de(s); if (!A) return "volta ao posto"; return s === A.r ? `aprende com o veterano ${nameOf(A.m)}` : `${on ? "ensina" : "vai ensinar"} o recruta ${nameOf(A.r)}`; }
      case "espia": return `${on ? "olha" : "vai olhar"} ${vista(s, sim)} de perto, por curiosidade`;
      case "recado": { const q = M.planos.todos.find((o) => o.correio === s); return q ? `leva um recado do ${chefe(c)} para ${esta(q.b)}` : "leva um recado do capitão"; }
    }
  }
  if (s.foe) return (Math.hypot(s.foe.x - s.x, s.foe.z - s.z) < 2.4 ? (s.up ? "luta a cavalo" : "luta corpo a corpo") : c.order.k === "charge" ? "corre para o inimigo: ordem de carga" : "vai ao encontro do inimigo que chegou perto") + raiva;
  if (s.gun) { const e = s.gun.status; return `serve no canhão${e.includes(":") ? ";" : ":"} ${e.charAt(0).toLowerCase() + e.slice(1)}`; }
  const enf = enfermeiroDe(s, sim); if (enf) return s.act === "cower" ? "deitado: o fogo está em cima do posto" : s.act === "treat" ? "trata um ferido no posto avançado" : enf.st === "vai" ? "leva o toldo para montar o posto avançado" : enf.st === "monta" ? "monta o posto avançado" : enf.st === "fecha" && !enf.camas.some(Boolean) ? "desmonta o posto avançado" : "atende no posto avançado";
  if (s.medic) return s.cook ? "cozinha para a tropa" : s.porter ? (s.act === "haul" ? "leva carga até a linha" : "espera serviço na retaguarda") : s.act === "carry" ? "leva um ferido na padiola" : "procura feridos ou espera chamado";
  if (s.fin) return "tem um inimigo caído a seus pés" + raiva;
  if (c.order.k === "charge" && !c.band) return (s.rank === 1 ? (s.up ? "conduz a carga do esquadrão" : "conduz a carga logo atrás dos homens") : "avança: ordem de carga") + raiva;
  if (s === c.cap && c.rallyT > sim.t) return s.up ? "chama quem fugiu, montado" : "fica de pé e chama quem fugiu";
  if (s.act === "cower") return "colado ao chão: o fogo está forte demais";
  if (s.help) return s.act === "treat" ? `estanca o ferimento ${de(s.help)}` : s.act === "drag" ? `arrasta ${amigo(s.help)} para fora do fogo` : `vai buscar ${amigo(s.help)}, que caiu`;
  if (s.box) return s.act === "take" ? "enche a patrona na caixa" : `vai à caixa: patrona ${s.ammo > 0 ? "quase vazia" : "vazia"}`;
  if (c.band) return sim.band.playing ? "toca para dar ânimo à tropa" : c.moving ? "marcha com a banda" : "espera ordem de tocar";
  if (s.away) { const u = p.diario[p.diario.length - 1]; return u?.k === "voltou" ? "volta do hospital para a companhia" : u?.k === "sarou" ? "volta do posto avançado para a companhia" : "volta ao seu lugar na companhia"; }
  if (c.moving) return c.order.k === "retreat" ? `recua com ${c.cav ? "o esquadrão" : "a companhia"}` : c.order.k === "attack" ? `avança com ${c.cav ? "o esquadrão" : "a companhia"} para o ataque` + raiva : c.order.k === "entrench" ? "vai com a companhia até a obra" : `marcha com ${c.cav ? "o esquadrão" : "a companhia"}`;
  if (s.up) return "espera ordem, montado";
  if (s.act === "rest") return s.mood === 1 ? "sentado no fundo da vala: o combate o abalou" : s.mood === 2 ? "cochila no fundo da vala" : "fuma no fundo da vala: hora calma";
  if (s.act === "dig") return T?.raze ? "desmancha a obra" : c.cd < 230 ? "cava sob a proteção dos outros" : "cava: sem inimigo perto, a obra vem antes";
  if (s.act === "bag") return "põe sacos de areia no parapeito";
  if (s.act === "load") return `carrega a arma${s.sup > 0.4 ? ", abaixado" : ""}${raiva || toque}`;
  if (s.act === "aim") { const v = sim.mente.on.amigos ? p.jeito.paciente : 0.5; if (N && s.target && !N.viu(s, s.target, 5)) return "atira para onde disseram que há inimigo" + raiva; const X = M.on.planos ? M.planos.alvo(c) : null; if (X && s.target?.c === X) return "mira no alvo combinado com a companhia vizinha" + raiva; return (c.fire === "salva" && c.volleyT <= 0 && c.cd >= 12 ? "mira e espera a voz de fogo" : v > 0.72 ? "mira com calma: quer tiro certo" : v < 0.2 ? "mira às pressas: quer atirar logo" : "mira no inimigo") + (raiva || toque); }
  if (junto && !(T && s.sup > 0.5)) return Math.hypot(s.gx - s.x, s.gz - s.z) > 0.9 ? `avança até o ponto de partida da carga combinada com ${esta(junto)}` : `espera o toque de carga combinado com ${esta(junto)}`;
  if (T && s.sup > 0.5) return "abaixado até o fogo aliviar";
  if (s.ammo <= 0 && s.load < 1) return sim.supply[s.side].expects(c) ? "sem cartuchos: espera o entregador" : "sem cartuchos: só lhe resta a baioneta";
  if (Math.hypot(s.gx - s.x, s.gz - s.z) > 0.9) return c.cd < 230 && !T ? "procura um abrigo melhor" : "vai para o seu lugar";
  if (s.rank === 2) return "segura a bandeira à vista de todos";
  if (s.rank === 1) return c.cd < 230 ? "comanda: o inimigo está perto" : "comanda: nenhum inimigo perto";
  if (N?.vigias.has(s.id)) return c.asleep > 0 ? "vigia enquanto os outros dormem" : "vigia: dá o alarme se vir o inimigo";
  if (s.back > RESERVA) return "espera atrás da vala: não há lugar na frente";
  const t = s.target; if (t && s.load >= 1) { const A = arm(c), d = Math.hypot(t.x - s.x, t.z - s.z); return Math.exp(-d / A.fall) * A.p0 <= 0.008 * (0.5 + sim.mente.paciencia(s)) ? "não atira: longe demais para acertar" : "procura uma brecha para atirar"; }
  if (c.cd >= 230) return "de folga no posto: nenhum inimigo perto";
  return c.fire === "perto" ? "espera: ordem de só atirar de perto" : "vigia: não vê ninguém em quem atirar";
}

/** Situação da companhia para os rótulos: se a maior parte dorme, é isso que importa. */
export const statusOf = (c: Company) => (c.asleep > c.active / 2 ? "Dormindo" : c.status);
