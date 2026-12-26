// Campo de instrução: lições curtas, cada uma com metas que o jogo reconhece sozinho.
import type { Game } from "./render/game";
import { CREW } from "./sim/artillery";
import { TUNES } from "./sim/band";
import type { Arma, Gravidade } from "./sim/feridas";
import type { Sim } from "./sim/sim";
import { D } from "./sim/terrain";
import type { Company } from "./sim/types";

type Mem = Record<string, number>;
export interface Lesson { name: string; text: string[]; goals: { t: string; ok: (g: Game, m: Mem) => boolean }[]; start?: (g: Game, m: Mem) => void; night?: boolean; /** Só as padiolas buscam: a lição é sobre elas. */ padiola?: boolean }

/** Esvazia o campo inimigo e tira os comandantes e o fim de jogo: aqui só acontece o que a lição pede. */
export function prepare(S: Sim) { S.mode = "treino"; S.commanders.length = 0; for (const s of S.men) if (s.side === 1) s.st = "gone"; for (const g of S.art.guns) { S.art.cease(g); if (g.side) g.crew.forEach((s) => (s.gun = null)); } }
/** Põe uma companhia inimiga com `n` homens no campo, parada. */
function enemy(S: Sim, i: number, n: number, x: number, z: number, loose = false) {
  const c = S.cos.filter((q) => q.side === 1 && !q.eng)[i]; c.n0 = n; c.b.n0 = n; c.form = loose ? "atiradores" : "linha";
  c.men.forEach((s, k) => { s.st = k < n ? "ok" : "gone"; if (k >= n) return; const a = (k % 12 - 6) * (loose ? 3 : 1.2), b = Math.floor(k / 12) * -1.4; S.discharge(s); Object.assign(s, { x: x + a, z: z + b, px: x + a, pz: z + b, gx: x + a, gz: z + b, hp: 1, mor: 90, fat: 0, scar: 0, hurt: 0, tours: 0, away: false, bleed: 0, lift: 0, carrier: null, helper: null, help: null, target: null, fin: null, box: null, v: 0, face: 0, pface: 0, load: 1, spotT: S.t, kills: 0 }); });
  c.trench = null; c.active = n; c.cx = c.gx = x; c.cz = c.gz = z; c.h = 0; c.mor = 90; c.sup = 0; c.queue = []; c.noTrench = 1e9; S.order(c, "hold", x, z, { face: 0 }); return c;
}
const foes = (g: Game) => g.sim.men.reduce((a, s) => a + (s.side === 1 && !s.medic && s.st === "ok" ? 1 : 0), 0);
const mine = (g: Game) => g.sim.cos.filter((c) => c.side === 0 && c.active > 0);
const foot = (g: Game) => mine(g).filter((c) => !c.eng && !c.cav && !c.band);
/** Companhia de infantaria em melhor estado, e a câmera nela. */
const pick = (g: Game, not?: Company) => { const c = foot(g).filter((q) => q !== not && !q.trench).sort((a, b) => b.active / b.n0 - a.active / a.n0 || a.id - b.id)[0] ?? foot(g)[0]; return c; };
const since = (g: Game, m: Mem, k: string, f: (c: Company) => boolean = () => true) => mine(g).some((c) => c.order.k === k && c.orderT > m.t && f(c));
const place = (g: Game, n: number, d: number, loose = false) => { const c = pick(g); if (!c) return; enemy(g.sim, 0, n, c.cx, Math.max(40, c.cz - d), loose); g.look(c.cx, c.cz - d * 0.45); };

const tune = (g: Game) => Object.keys(TUNES).indexOf(g.sim.band.tune);
/** Nove homens perdem a cabeça e correm. */
const panic = (c: Company) => c.men.filter((s) => s.st === "ok" && s.rank !== 1).slice(0, 9).forEach((s) => { s.st = "rout"; s.mor = -20; s.act = "idle"; s.pose = 0; });

/** Os caídos da lição de feridos: gravidade, arma, lugar, se rasteja e segundos de sangue. */
const CAIDOS: readonly (readonly [Gravidade, Arma, number, boolean, number])[] = [[1, 0, 2, true, 480], [2, 0, 8, true, 420], [1, 1, 4, true, 480], [2, 2, 16, false, 260], [3, 0, 64, false, 220], [1, 0, 16, true, 480]];

/** Seis homens caem, um de cada jeito, só quando já há posto que os receba. */
function fere(g: Game, m: Mem) { const c = pick(g), S = g.sim;
  c.men.filter((s) => s.st === "ok" && s.rank === 0).slice(0, CAIDOS.length).forEach((s, i) => { m[`f${s.id}`] = 1; const [grav, causa, onde, crawl, bleed] = CAIDOS[i]; Object.assign(s, { st: "down", hp: 0.1, hurt: onde, onde, grav, causa, trat: 0, posto: null, gib: 0, pose: 2, act: "idle", v: 0, crawl, bleed, stab: false, hitT: S.t, foe: null, target: null, off: null }); });
}

export const LESSONS: Lesson[] = [
  { name: "Olhar o campo", text: ["A câmera é sua: ande com [W] [A] [S] [D] ou as setas, gire com [Q] e [E] e aproxime com a roda do mouse. O botão do meio inclina: arraste para cima até ver o céu.", "Clicar na carta, no canto de baixo, leva você direto ao ponto."],
    start: (g, m) => { m.x = g.focus.x; m.z = g.focus.z; m.y = g.yaw; m.d = g.dist; },
    goals: [{ t: "Ande pelo campo", ok: (g, m) => Math.hypot(g.focus.x - m.x, g.focus.z - m.z) > 12 }, { t: "Gire a câmera", ok: (g, m) => Math.abs(g.yaw - m.y) > 0.25 }, { t: "Aproxime ou afaste", ok: (g, m) => Math.abs(g.dist - m.d) > 12 }] },
  { name: "Escolher a tropa", text: ["Clique numa companhia no campo. Dois cliques pegam o batalhão inteiro, que também está na faixa de baixo; arrastar com o botão esquerdo pega tudo no quadro.", "[1] [2] [3] escolhem os batalhões de infantaria e [4] escolhe todos. Com [Shift], soma-se ao que já estava escolhido. A mesma tecla duas vezes leva a câmera até eles."],
    start: (g) => { g.sel.clear(); const c = pick(g); g.look(c.cx, c.cz); },
    goals: [{ t: "Escolha uma companhia", ok: (g) => g.sel.size === 1 }, { t: "Escolha um batalhão de infantaria inteiro", ok: (g) => g.sel.size === 4 && new Set([...g.sel].map((c) => c.b)).size === 1 }] },
  { name: "Marchar", text: ["Com a tropa escolhida, o botão direito no chão manda marchar. Arraste com o botão direito para traçar a linha: a largura e a frente são as do traço.", "Segure [Shift] e dê outras ordens: elas entram na fila e começam quando a anterior termina. [C] faz parar."],
    goals: [{ t: "Mande marchar", ok: (g, m) => since(g, m, "move") }, { t: "Trace a linha arrastando com o botão direito", ok: (g, m) => since(g, m, "move", (c) => c.order.width > 5) || mine(g).some((c) => c.queue.some((q) => (q.o.width ?? 0) > 5)) }, { t: "Ponha uma ordem na fila com Shift", ok: (g) => mine(g).some((c) => c.queue.length > 0) }] },
  { name: "Tempo, formação e grupos", text: ["[Espaço] pausa, e você pode dar ordens em pausa. [+] e [−] mudam a velocidade.", "[F] troca a formação. Linha concentra o fogo e segura a cavalaria; atiradores se espalham e sofrem menos; coluna é estreita e boa para marchar.", "[Alt]+[7], [8] ou [9] guarda a tropa escolhida num grupo, e a tecla sozinha chama o grupo."],
    start: (g) => { g.paused = false; g.speed = 1; g.groups = [[], [], []]; },
    goals: [{ t: "Pause com Espaço e depois continue", ok: (g, m) => { if (g.paused) m.p = 1; return !!m.p && !g.paused; } }, { t: "Mude a velocidade", ok: (g) => g.speed !== 1 }, { t: "Escolha uma tropa e troque a formação", ok: (g) => mine(g).some((c) => c.form !== "linha" && !c.cav) }, { t: "Guarde um grupo com Alt e 7", ok: (g) => g.groups.some((q) => q.length > 0) }] },
  { name: "Atacar", text: ["Há inimigos à frente. Botão direito sobre eles manda atacar; a companhia se aproxima, procura abrigo e atira sozinha. Um batalhão inteiro divide-se: duas companhias fixam, uma flanqueia e uma fica em reserva.", "As carabinas brasileiras acertam de longe; os mosquetes paraguaios, só de perto. Inimigos feridos que rastejam também levam tiro, mas deitados são difíceis de acertar."],
    start: (g) => { for (const c of mine(g)) c.form = "linha"; place(g, 14, 120); },
    goals: [{ t: "Mande atacar os inimigos", ok: (g, m) => since(g, m, "attack") }, { t: "Ponha metade deles fora de combate", ok: (g) => foes(g) <= 7 }] },
  { name: "Modos de fogo", text: ["Na barra da tropa, o botão Fogo à vontade troca o modo de fogo. À vontade: cada um atira quando tem alvo. De perto: segura o fogo até 55 m. Por salva: todos esperam a sua ordem, e [G] dispara.", "Guarde a salva para quando o inimigo estiver perto, onde quase todo tiro conta."],
    start: (g) => { for (const c of mine(g)) c.fire = "livre"; place(g, 14, 90); },
    goals: [{ t: "Ponha uma companhia em Por salva", ok: (g) => mine(g).some((c) => c.fire === "salva") }, { t: "Dê a ordem de fogo com G", ok: (g) => mine(g).some((c) => c.fire === "salva" && c.volleyT > 0) }] },
  { name: "Ver o que importa", text: ["[P] mostra a proteção de cada soldado: verde está abrigado, vermelho está exposto. Terra, troncos e ondulações param balas de verdade.", "[T] mostra o caminho dos tiros. [J] liga a névoa de guerra: com ela, só se vê o inimigo que a sua tropa enxerga, e uma mancha marca onde ele foi visto pela última vez."],
    start: (g, m) => { for (const c of mine(g)) c.fire = "livre"; g.layers.cover = false; m.s = +g.layers.shots; m.f = +g.layers.fog; },
    goals: [{ t: "Ligue a proteção", ok: (g) => g.layers.cover }, { t: "Ligue ou desligue a trajetória dos tiros", ok: (g, m) => +g.layers.shots !== m.s }, { t: "Ligue ou desligue a névoa", ok: (g, m) => +g.layers.fog !== m.f }] },
  { name: "Trincheiras", text: ["Escolha uma companhia, aperte [V] e arraste no chão. O azul mostra a obra; [R] passa a barreira para o outro lado e, apertado de novo, a põe nos dois; perto de outra vala, as pontas se unem. Trace várias seguidas: a tropa cava na ordem.", "Com a vala pronta, [U] põe sacos de areia. Clique numa obra para entregá-la a uma companhia ([H]) ou desmanchá-la ([Del]). A tropa parada ocupa sozinha uma vala vazia por perto."],
    start: (g, m) => { g.layers.cover = false; m.n = g.sim.ter.trenches.length; m.id = Math.max(0, ...g.sim.ter.trenches.map((t) => t.id)); g.speed = 1; },
    goals: [{ t: "Trace uma trincheira", ok: (g, m) => g.sim.ter.trenches.some((t) => t.id > m.id && !t.kind) }, { t: "Espere a tropa cavar (4× ajuda)", ok: (g, m) => g.sim.ter.trenches.some((t) => t.id > m.id && !t.kind && g.sim.ter.done(t) >= 0.99) }, { t: "Mande pôr sacos de areia", ok: (g) => g.sim.ter.trenches.some((t) => t.want || t.up > 0) }] },
  { name: "Engenheiros", text: ["[6] escolhe os engenheiros. Atiram pouco, mas cavam três vezes mais depressa e fazem o que os outros não sabem: barricada, estacas contra cargas e ponte sobre o brejo.", "Escolha a obra na barra dos engenheiros e arraste no chão."],
    start: (g, m) => { m.id = Math.max(0, ...g.sim.ter.trenches.map((t) => t.id)); const c = mine(g).find((q) => q.eng); if (c) g.look(c.cx, c.cz); },
    goals: [{ t: "Escolha os engenheiros", ok: (g) => g.sappers }, { t: "Mande fazer uma barricada ou estacas", ok: (g, m) => g.sim.ter.trenches.some((t) => t.id > m.id && t.kind > 0) }] },
  { name: "Munição", text: ["Cada soldado leva 20 cartuchos. Sem munição, só resta a baioneta.", "[M] põe uma caixa no campo. Os carregadores ([K]) trazem cartuchos do paiol até ela, e os entregadores ([L]) levam da caixa até cada homem na linha."],
    start: (g, m) => { const s = g.sim.supply[0]; m.b = s.boxes.length; m.a = s.alive; m.h = s.handing; },
    goals: [{ t: "Ponha uma caixa de munição", ok: (g, m) => g.sim.supply[0].boxes.length > m.b }, { t: "Crie um carregador", ok: (g, m) => g.sim.supply[0].alive > m.a }, { t: "Crie um entregador", ok: (g, m) => g.sim.supply[0].handing > m.h }] },
  { name: "Baioneta e recuo", text: ["[B] manda a companhia carregar sobre o inimigo mais próximo à vista. Quem já está abalado foge antes do choque; linha firme resiste. A carga cansa: depois dela, deixe a tropa descansar.", "[N] e um clique no chão fazem recuar em ordem.", "Às vezes um capitão propõe uma carga combinada ou pede ajuda. Aparece um cartão no alto, à direita, e nada acontece sem o seu botão."],
    start: (g) => place(g, 10, 45),
    goals: [{ t: "Carregue à baioneta", ok: (g, m) => since(g, m, "charge") }, { t: "Mande uma companhia recuar", ok: (g, m) => since(g, m, "retreat") }] },
  { name: "Moral", text: ["A barra da tropa mostra a moral, e em Detalhes está o que pesa nela: baixas, fogo, cerco, falta de capitão. [Tab] abre o quadro do exército, com todas as companhias. Abaixo de certo ponto, os homens fogem.", "Esta companhia acaba de perder a cabeça. Escolha-a e aperte [Y]: o capitão fica de pé e chama quem foge por perto. Se o capitão cai, um sargento assume em 20 s."],
    start: (g, m) => { const c = pick(g); m.c = c.id; g.sim.cos.forEach((q) => { q.rallyN = 0; q.rallyT = -99; }); panic(c); g.sel.clear(); g.look(c.cx, c.cz); },
    goals: [{ t: "Reagrupe com Y", ok: (g, m) => { if (mine(g).some((c) => c.rallyT > g.sim.t)) return true; const c = g.sim.cos[m.c]; if (c.active && !c.routing && c.men.every((s) => s.st !== "rout" && !s.away)) panic(c); return false; } }, { t: "Espere os fugitivos voltarem", ok: (g) => mine(g).some((c) => c.rallyT > 0) && g.sim.cos.every((c) => c.side === 1 || c.routing === 0) }] },
  { name: "Feridos", padiola: true, text: ["Nem todo ferimento é igual. O leve ainda se arrasta sozinho; o grave perde mais sangue; o muito grave morre em pouco tempo sem ajuda. Quando o posto da lição estiver de pé, seis homens cairão: clique num deles para ver onde foi atingido.", "Os padioleiros buscam os feridos sozinhos. [5] escolhe o Corpo de Saúde, e o botão direito no campo marca um posto avançado: dois enfermeiros vão até lá e o montam. Ele trata os leves e os graves, que voltam logo à companhia; os muito graves são estancados e seguem para o hospital.", "Cabem três postos, e cada um pode mudar de lugar. [;] cria mais uma dupla de padioleiros."],
    start: (g, m) => { const c = pick(g), S = g.sim, P = S.med[0].postos; for (const p of [...P.L]) P.fecha(p); m.p = Math.max(-1, ...P.L.map((p) => p.id)); g.look(c.cx, c.cz); },
    goals: [{ t: "Escolha o Corpo de Saúde", ok: (g) => g.medSel }, { t: "Marque um posto avançado", ok: (g, m) => g.sim.med[0].postos.L.some((p) => p.id > m.p || (p.muda !== null)) }, { t: "Espere os enfermeiros montarem o posto", ok: (g, m) => { const P = g.sim.med[0].postos; if (!P.L.some((p) => p.st === "pronto")) return false; if (!m.caiu) { m.caiu = 1; fere(g, m); } return true; } }, { t: "Espere um ferido ser tratado no posto ou chegar ao hospital", ok: (g, m) => g.sim.men.some((s) => !!m[`f${s.id}`] && (s.st === "ok" || (s.st === "evac" && (!s.posto || s.trat === 2)))) }] },
  { name: "Canhões", text: ["[O] escolhe os seus canhões. Botão direito marca o alvo; [X] deixa atirar à vontade, [C] cessa e [Z] move. De longe vai granada; de perto, metralha.", "Faltam serventes num deles: [I] manda vir gente da retaguarda. Canhão sem guarnição fica abandonado, e os do inimigo podem ser tomados: clique num canhão inimigo vazio e mande a companhia mais próxima.", "[V] marca uma área: clique no centro ou arraste para dar o tamanho. O canhão só atira ali dentro, mesmo sem ver ninguém."],
    start: (g, m) => { const A = g.sim.art, q = g.ownGuns[0]; if (!q) return; for (const s of q.crew.slice(0, 2)) { s.gun = null; s.st = "gone"; } m.f = g.ownGuns.reduce((a, k) => a + k.fired, 0); for (const k of g.ownGuns) A.cease(k); enemy(g.sim, 0, 30, q.x, q.z - 130); g.look(q.x, q.z - 40); },
    goals: [{ t: "Escolha os canhões", ok: (g) => g.gunSel.size > 0 }, { t: "Recrute os serventes que faltam", ok: (g) => g.ownGuns.every((q) => g.sim.art.hands(q) >= CREW) }, { t: "Marque uma área de tiro com V", ok: (g) => g.ownGuns.some((q) => q.zone) }, { t: "Atire três vezes", ok: (g, m) => g.ownGuns.reduce((a, k) => a + k.fired, 0) >= m.f + 3 }] },
  { name: "Cavalaria", text: ["[0] escolhe a cavalaria. Ataque com o botão direito: ela carrega de lança, atravessa e volta para se recompor. Arrasa tropa espalhada, pelas costas ou em fuga; contra linha firme, trincheira e estacas, perde.", "Ao marchar, ela contorna as valas e a infantaria parada. [R] faz apear e combater a pé; [R] de novo, montar."],
    start: (g) => { const c = mine(g).find((q) => q.cav); if (!c) return; for (const q of g.ownGuns) g.sim.art.cease(q); enemy(g.sim, 0, 16, c.cx, Math.max(40, c.cz - 115), true); g.look(c.cx, c.cz - 40); },
    goals: [{ t: "Escolha a cavalaria", ok: (g) => [...g.sel].some((c) => c.cav) }, { t: "Faça uma carga", ok: (g, m) => mine(g).some((c) => c.cav && c.order.k === "charge" && c.orderT > m.t) }, { t: "Mande apear", ok: (g) => mine(g).some((c) => c.cav && !c.up) }] },
  { name: "Banda de música", text: ["[,] escolhe a banda. Quem está a até 45 m dela tem menos medo; o efeito some aos 95 m, e os círculos no chão mostram isso. Ela não combate.", "[R] troca o toque: o batuque levanta a moral, a marcha poupa o fôlego, os tambores ajudam sob fogo. Para ouvir a música, chegue a câmera bem perto."],
    start: (g, m) => { m.k = tune(g); const b = g.sim.band.c; if (b) g.look(b.cx, b.cz); },
    goals: [{ t: "Escolha a banda", ok: (g) => g.musicians }, { t: "Troque o toque", ok: (g, m) => tune(g) !== m.k }, { t: "Leve a banda para perto de uma companhia de infantaria", ok: (g) => foot(g).some((c) => c.music > 0.9) }] },
  { name: "Comida, sono e noite", night: true, text: ["Cada soldado tem energia: metade é sono, metade é comida. Comer não substitui dormir. Com pouca energia, ele anda devagar, atira pior e perde a moral; sem sono nenhum, cai onde estiver.", "Os cozinheiros enchem as panelas, e os rancheiros levam a comida até a linha. [.] cria mais um. Sem rancheiro, um turno vai comer na cozinha.", "Em Detalhes, na barra da tropa, escolha quem descansa: por turnos, todos, ou ninguém. Dormem quatro em cada barraca, e os demais no chão ao lado. Com inimigo perto, dormem na trincheira. Aqui já anoiteceu: todos enxergam menos, dois sentinelas vigiam por companhia, e um vulto pode virar alarme falso."],
    start: (g, m) => { const c = pick(g), S = g.sim; if (!c) return; S.hour = 18.6; for (const s of S.men) if (s.side === 0) { s.sleep = 0.3 + s.seed * 0.2; s.food = 0.3 + s.seed * 0.2; } m.b = g.camp.bearing; m.s = g.camp.served; const k = g.camp.kitchens[0]; g.look(k.x + 10, k.z); },
    goals: [{ t: "Crie um rancheiro", ok: (g, m) => g.camp.bearing > m.b }, { t: "Mande uma companhia inteira descansar (Todos)", ok: (g) => mine(g).some((c) => c.watch === "todos") }, { t: "Espere dez homens dormirem (4× ajuda)", ok: (g) => g.camp.sleeping >= 10 }, { t: "Espere dez refeições servidas", ok: (g, m) => g.camp.served >= m.s + 10 }] },
  { name: "Combate final", text: ["Duas companhias paraguaias avançam. Use o que aprendeu: abrigo, fogo, canhões, banda e uma carga na hora certa.", "Numa batalha de verdade, vence quem desfaz a tropa inimiga ou chega a 1000 pontos mantendo as posições marcadas no campo. Depois do fim, você pode continuar até destruir o inimigo, ou ligar a Batalha Infinita."],
    start: (g) => { const S = g.sim, c = pick(g); for (const q of g.ownGuns) S.art.free(q); const L = [enemy(S, 0, 26, c.cx - 24, Math.max(40, c.cz - 190)), enemy(S, 1, 26, c.cx + 24, Math.max(40, c.cz - 190))]; for (const e of L) { e.noTrench = 0; S.order(e, "attack", c.cx, c.cz, { tc: c, form: "atiradores" }); } g.look(c.cx, c.cz - 60); },
    goals: [{ t: "Destrua ou ponha em fuga os atacantes", ok: (g) => foes(g) <= 4 }] },
];

export class Tutorial {
  i = -1; done: boolean[] = []; private m: Mem = {}; private g: Game; private volta: boolean | null = null;
  constructor(g: Game) { this.g = g; this.go(0); }
  get lesson() { return LESSONS[this.i]; }
  get all() { return this.done.every(Boolean); }
  get last() { return this.i === LESSONS.length - 1; }
  go(i: number) {
    const g = this.g, S = g.sim, M = S.mente.on; this.i = Math.max(0, Math.min(LESSONS.length - 1, i)); if (this.volta !== null) { M.retirada = this.volta; this.volta = null; } if (this.lesson.padiola) { this.volta = M.retirada; M.retirada = false; } for (const s of S.men) if (s.side === 1 && !s.medic && s.st !== "dead") s.st = "gone"; // recolhe os inimigos da lição anterior
    for (const s of S.men) if (s.side === 0 && s.st === "ok") { s.ammo = Math.max(s.ammo, 15); s.mor = Math.max(s.mor, 70); s.fat = Math.min(s.fat, 0.2); }
    for (const c of S.cos) if (c.side === 1) c.active = 0; else if (c.order.k === "attack" || c.order.k === "charge") S.order(c, "hold", c.cx, Math.min(D - 8, c.cz), {});
    g.paused = false; g.armed = null; this.m = { t: S.t }; this.done = this.lesson.goals.map(() => false); S.living = S.dayOn = !!this.lesson.night; S.hourLen = 60; if (!S.living) { S.hour = 11 + 55 / 60; for (const c of S.cos) if (c.side === 0) { c.watch = "turnos"; S.camp[0].recall(c); } for (const s of S.men) if (s.side === 0) { s.sleep = Math.max(s.sleep, 0.8); s.food = Math.max(s.food, 0.8); } } this.lesson.start?.(g, this.m); this.m.t = S.t - 0.001; g.version++;
  }
  /** Confere as metas; cada uma, depois de cumprida, fica cumprida. */
  tick() { this.lesson.goals.forEach((q, k) => { if (!this.done[k] && q.ok(this.g, this.m)) this.done[k] = true; }); }
}
