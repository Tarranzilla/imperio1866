import type { Trecho } from "./guarnicao";
import type { Mapa, Trench } from "./terrain.ts";
import type { Gun } from "./artillery.ts";
import type { Item } from "./homes.ts";
import type { Canto, Faz, Trem } from "./canto.ts";
import type { Arma, Gravidade, Trato } from "./feridas.ts";
import type { Posto } from "./postos.ts";
import type { Pouso } from "./repouso.ts";
export type Side = 0 | 1; // 0 = Império do Brasil, 1 = Paraguai
export type State = "ok" | "rout" | "down" | "evac" | "dead" | "sur" | "gone";
export type Act = "idle" | "aim" | "load" | "dig" | "melee" | "drag" | "treat" | "cower" | "carry" | "bag" | "finish" | "rest" | "take" | "haul" | "ram" | "lay" | "sleep" | "eat" | "cook" | "sit" | "build" | "hold" | "insert" | "vent" | "prick" | "cradle" | "push" | "ears" | "cord" | "bear" | "signal" | "staff" | "lid" | "ampara";
/** Fora do posto: dormindo ou comendo. `bed`: cama (as primeiras são nas barracas), cozinha, ou -2 para quem fica onde está. */
/** `obra`: ajeitando a trincheira; `roda`: convivendo; `espia`: foi ver algo de perto; `recado`: mensageiro entre companhias. `f` e `h`: para onde fica virado e altura do assento, ou -1 se deitado. */
export interface Off { k: "dormir" | "comer" | "obra" | "roda" | "espia" | "recado" | "licao" | "rancho" | "canto" | "balde"; st: "go" | "on" | "up"; x: number; z: number; bed: number; t: number; f?: number; h?: number; item?: Item; end?: number; /** Retirou-se para dormir: o lugar aonde vai, se já chegou perto dele e se anda curvado. */ pouso?: Pouso; perto?: boolean; baixo?: boolean; /** Na lição: é quem aprende. No canto: já pôs ou pegou. */ aluno?: boolean; /** Num recanto da turma: o que faz, em qual, e com que coisa. */ faz?: Faz; canto?: Canto; trem?: Trem }
export type OrderKind = "hold" | "move" | "attack" | "entrench" | "charge" | "retreat";
export type Form = "linha" | "atiradores" | "coluna" | "fila"; // fila: um atrás do outro, por dentro da trincheira
export type FireMode = "livre" | "perto" | "salva";
export type Role = "fixar" | "flanco" | "reserva" | "";

export interface Soldier {
  id: number; side: Side; c: Company; sec: 0 | 1; rank: 0 | 1 | 2; // 1 oficial, 2 porta-bandeira
  x: number; z: number; px: number; pz: number; face: number; pface: number; v: number;
  st: State; act: Act; pose: 0 | 1 | 2; hp: number; load: number; sup: number; mor: number; fat: number;
  skill: number; brave: number; ox: number; oz: number; home: number; station: number; at: number; back: number; tras?: boolean; // lugar na vala pronta: metros desde a ponta e distância para trás (reserva); numa de dois lados, guarda as costas
 
  gx: number; gz: number; pace: number; cvx: number; cvz: number; coverT: number;
  thinkT: number; aimT: number; meleeT: number; workT: number; bleed: number;
  target: Soldier | null; foe: Soldier | null; help: Soldier | null; helper: Soldier | null;
  attackers: number; /** Quando se deitou ou se levantou por último. */ poseT: number; spotT: number; fireT: number; hitT: number; kills: number; run: number; seed: number;
  medic: boolean; carrier: Team | null; lift: number; stab: boolean; recT: number; // socorro
  anda: 0 | 1 | 2; par: Soldier | null; lado: number; ergue: number; // ferido que volta de pé: por si ou nos braços de um amigo; com quem se apoia; de que lado dele vai (0 guia, 2 atrás); hora em que se levanta
  away: boolean; // voltando do hospital para a companhia
  crawl: boolean; // ferido que se arrasta para o hospital
  low: boolean; // anda curvado, abaixo do parapeito
  fin: Soldier | null; // ferido inimigo a seus pés
  hits: number;
  scar: number; hurt: number; tours: number; name: number; // faixas que traz (os bits de `gib`, mais 32 no peito e 64 na barriga), onde foi atingido agora, altas do hospital e quem ele é
  up: boolean; horse: Horse | null; gun: Gun | null; // a cavalo; sua montaria; canhão em que serve
  grav: Gravidade; causa: Arma; onde: number; trat: Trato; posto: Posto | null; // ferimento que o derrubou: gravidade, arma, lugar (bit de `hurt`; 0, o corpo todo), se já foi tratado, e o posto onde está ou para onde vai
  gib: number; // partes perdidas: 1 cabeça, 2 e 4 braços, 8 e 16 pernas
  burn: number; char: number; // queimadura de 0 a 1 (em 1 morre); quanto o corpo já virou carvão
  ammo: number; box: Box | null; // cartuchos na patrona; caixa aonde vai se abastecer
  rest: number; mood: 0 | 1 | 2; // descanso na vala: 0 fuma, 1 em choque, 2 cochila
  hx: number; hz: number; // de onde saiu, em relação ao guia
  porter: boolean; runner: boolean; gunner: boolean; // servente de canhão; carregador e entregador de cartuchos (não combatem)
  peek: number; peekT: number; hide: 1 | 2; dry: number; // espia por este lado da cobertura; postura que o esconde; hora em que ficou sem cartucho
  wx: number; wz: number; wT: number; dx: number; dz: number; // próximo ponto do caminho, validade e destino
  sleep: number; food: number; off: Off | null; cook: boolean; kit: number; // sono e comida em dia, de 0 a 1; fora do posto; cozinheiro e a sua cozinha
  cover: number; // 0 exposto .. 1 protegido por algo sólido
  follow: boolean; // marcha atrás da guia: o alvo anda junto com ela entre uma decisão e outra
}
/** Cavalo: montado, preso enquanto a tropa combate a pé, solto, morto ou fora do campo. */
export interface Horse { id: number; x: number; z: number; px: number; pz: number; face: number; pface: number; v: number; st: "up" | "tied" | "loose" | "dead" | "gone"; by: Soldier | null; hp: number; seed: number; gx: number; gz: number; t: number; hitT: number }
export interface Team { id: number; a: Soldier; b: Soldier; st: "wait" | "go" | "load" | "carry" | "hide"; hideT: number; look: number; risk: number; nerve: number; w: Soldier | null; flow: Mapa | null; t: number; still: boolean; fx: number; fz: number; /** Segundos separados, em serviço. */ longe?: number; /** Até quando fogem do inimigo que chegou. */ foge?: number }
/** Caixa de munição (ou o paiol da base, que nunca esvazia). */
export interface Box { id: number; side: Side; x: number; z: number; face: number; n: number; trench: Trench | null; flow: Mapa; was: number; cap?: number; lot?: number }
/** Caixa de granadas de um canhão. `chao`: assentada; `leva`: carregada por dois serventes; `sem`: perdida, à espera de outra. */
/** `tampa`: 0 fechada, 1 aberta; `antes` e `agora` são os dois últimos passos, para o desenho interpolar; `quem` está com as mãos nela, há `pega` s. */
export interface Chest extends Box { st: "chao" | "leva" | "sem"; t: number; by: Soldier[]; tampa: number; antes: number; agora: number; quem: Soldier | null; pega: number; toque: number }
export interface Porter { s: Soldier; st: "wait" | "take" | "go" | "back"; box: Box | null; t: number; chega?: number }
/** Entregador: enche a bolsa numa caixa e reparte cartuchos homem a homem. */
export interface Runner { s: Soldier; st: "wait" | "fill" | "take" | "go" | "give"; box: Box | null; c: Company | null; w: Soldier | null; bag: number; t: number }
export type Surface = "terra" | "agua" | "madeira" | "corpo";
export interface Order { k: OrderKind; x: number; z: number; face: number | null; width: number; tc: Company | null; via: { x: number; z: number } | null }
/** Ordem guardada para depois da atual. */
export interface Step { k: OrderKind; x: number; z: number; task: string; o: { face?: number | null; width?: number; tc?: Company | null; via?: { x: number; z: number } | null; form?: Form; role?: Role } }
/** Trecho de trincheira por onde a companhia escolheu passar. */
export interface Route { t: Trench; a: { x: number; z: number }; b: { x: number; z: number }; in: boolean }
export interface Company {
  id: number; side: Side; b: Battalion; name: string; men: Soldier[]; n0: number; order: Order; role: Role;
  form: Form; cur: Form; fire: FireMode; volleyT: number;
  gx: number; gz: number; h: number; flow: Mapa | null; moving: boolean; lag: number;
  stage: "approach" | "fight" | ""; sec: [number, number]; boundT: number; stageT: number;
  trench: Trench | null; layoutN: number; tickT: number;
  em: { t: Trench; u: number; /** Quanto custa tirá-la dali. */ p: number; /** Quando recebeu a ordem. */ d: number } | null; trecho: Trecho | null; // lugar marcado numa vala (o metro dela) e o trecho que lhe coube
  cx: number; cz: number; active: number; routing: number; sup: number; loaded: number;
  cd: number; tx: number; tz: number; threats: { x: number; z: number }[]; flank: number; ratio: number; eSup: number; officer: boolean;
  status: string; orderT: number; route: Route | null; used: number[]; trail: { x: number; z: number }[]; tail: number; resume: (Order & { role: Role; form: Form; vala?: Trench; em?: Company["em"] }) | null;
  fatia?: number; fatiaT?: number; // vala de dois lados: parte da companhia que guarda as costas, e quando se decidiu
  dug: boolean; // lugares da vala pronta já repartidos
  eng: boolean; // engenheiros: atiram pouco, constroem depressa
  cav: boolean; up: boolean; from: { x: number; z: number }; // cavalaria; com ordem de estar montada; de onde partiu a carga
  band: boolean; music: number; // banda de música; quanto da música chega aqui, de 0 a 1
  gunT: Gun | null; // canhão abandonado que vai guarnecer
  direct: boolean; dirT: number; trav: number; // marcha direta: cada um do seu lugar para a sua vaga
  cap: Soldier | null; leadT: number; mor: number; fat: number; shaky: boolean; warnT: number; past: [number, number][]; alarm: number; // quem comanda agora; segundos sem comando; moral e cansaço médios; prestes a debandar
  rallyT: number; rallyN: number; // até quando o capitão reúne os dispersos; quando pode chamar de novo
  watch: "turnos" | "todos" | "vigilia"; sleep: number; food: number; asleep: number; eating: number; nap: boolean; // quem pode descansar; médias; quantos dormem e comem; esquadrão apeado para dormir
  queue: Step[]; // ordens que esperam a vez
  works: Trench[]; // obras já traçadas, à espera de serem cavadas em sequência
  chargeT: number; noTrench: number; flowReq: { x: number; z: number; stealth: boolean; /** Marcha encoberta: inimigos ainda por contar e o terreno que os outros já batem. */ falta?: { x: number; z: number }[]; batido?: Float32Array } | null;
  vx: number; vz: number; hot: boolean; // passo da guia agora (m/s); o mapa de caminho dela tem custos que o terreno não mostra (vista do inimigo, valas a evitar)
}
export interface Battalion { id: number; side: Side; name: string; short: string; co: Company[]; task: string; tx: number; tz: number; taskT: number; reserveT: number; n0: number; eng: boolean; cav: boolean; band: boolean }
export interface Objective { id: number; name: string; x: number; z: number; owner: Side | -1; prog: number; taker: Side | -1 }
export type Ev =
  | { k: "shot"; s: Soldier; x: number; y: number; z: number; tx: number; ty: number; tz: number; life: number }
  | { k: "impact"; x: number; y: number; z: number; dx: number; dz: number; on: Surface }
  | { k: "hit"; x: number; y: number; z: number } | { k: "clash"; x: number; z: number } | { k: "agua"; x: number; y: number; z: number; tx: number; ty: number; tz: number } | { k: "vapor"; x: number; z: number; f: number } | { k: "body"; id: number; seed: number } | { k: "novo"; id: number } | { k: "fall"; id: number; dx: number; dz: number; f: number } | { k: "gib"; id: number; mask: number; x: number; y: number; z: number; dx: number; dz: number; force: number } | { k: "burn"; id: number; x: number; z: number; dead: boolean } | { k: "horse"; x: number; z: number } | { k: "wreck"; id: number; x: number; z: number } | { k: "rocket"; x: number; z: number } | { k: "horn"; side: Side; x: number; z: number }
  | { k: "gun"; x: number; y: number; z: number; face: number; el: number; metal: boolean } | { k: "boom"; x: number; y: number; z: number; on: "terra" | "agua" | "ar" } | { k: "skip"; x: number; y: number; z: number; dx: number; dz: number } | { k: "dud"; x: number; y: number; z: number; wet: boolean }
  | { k: "canto"; canto: Canto; dx: number; dz: number; f: number } // um recanto da turma se desfaz
  | { k: "smash"; item: Item; y: number; dx: number; dz: number; f: number; all: boolean } // peça de trincheira: inteira em pedaços (`all`) ou só lascas
  | { k: "msg"; side: Side | -1; text: string; x: number; z: number; t: number };
