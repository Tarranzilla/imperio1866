// O contrato das reações físicas nos soldados vivos: o que `Soldiers` empresta e o que cada módulo devolve. Tudo aqui é desenho: a simulação só é lida.
// Regras de todos: nunca `S.rng`, `S.art.rng` nem `Math.random` (sorteio por `sorte`, de `lib/sim/gente.ts`); construtor só guarda o que recebe; em pausa (`dt` 0) nada muda, nem um bit.
import type { Sim } from "../sim/sim.ts"; import type { Ev, Soldier, Team } from "../sim/types.ts"; import type { Pile, Rag } from "./ragdoll.ts"; import type { Queda } from "./chao.ts"; import type { Vivo } from "./vivo.ts";
export type { Ev, Sim, Soldier, Team, Pile, Rag };

/** Canais das molas, por homem. Metros e radianos, no referencial do homem: +x é a esquerda dele, +z a frente. */
export const CANAL = { quadX: 0, quadY: 1, quadZ: 2, inclina: 3, tomba: 4, torce: 5, armaSobe: 6, armaRecua: 7, cabeca: 8, cabecaLado: 9 } as const; export const NC = 10;
/** A pose são 21 números, em medidas do homem (x `medida` = metros): quadril y, z (0, 1), tronco à frente e torcido (2, 3), pés z, y (4, 5 o de x negativo; 6, 7 o de x positivo), mãos x, y, z (8 a 10 a de x negativo, 11 a 13 a outra), arma x, y, z, elevação e rumo (14 a 18), giro do corpo e cabeça tombada (19, 20). Lado 0: x negativo, a direita dele; lado 1: x positivo. */
export const NP = 21;

export type Arma = "bala" | "metralha" | "estilhaco" | "projetil" | "aco" | "lanca" | "fogo" | "outro";
/** Um homem foi atingido. `dx`, `dz`: para onde o golpe empurra, no mundo; `f`: força de 0 a 1; `d`: distância do estouro; `caiu`: o golpe o derrubou, vivo. */
export interface Golpe { id: number; k: Arma; dx: number; dz: number; f: number; d: number; caiu: boolean }
/** Estouro, ou disparo de canhão. `ar`: arrebentou no ar, e só assusta. */
export interface Estouro { x: number; z: number; ar: boolean }
/** O que aconteceu desde o último quadro que andou. Em pausa chega vazio, e o que houve espera. */
export interface Leitura { readonly golpes: readonly Golpe[]; readonly estouros: readonly Estouro[]; /** Canhões que dispararam: os serventes se encolhem. */ readonly salvas: readonly Estouro[] }

/** O quadro do desenho, um objeto só, reaproveitado. `dt`: 0 em pausa; `n`: contador; `olho`: a câmera, nula na vitrine (distância 0). */
export interface Quadro {
  S: Sim; dt: number; parado: boolean; n: number; olho: { x: number; y: number; z: number } | null;
  /** Contas de física de 1/60 s que `dt` pede. De 11 a 20, quem já cai chama `update` duas vezes, com metade de `dt`; acima, ninguém cai. */ passos: number;
  /** Corpos que ainda podem começar neste quadro, somados os de `Chao` e os de `Carga`: quem começa um desconta 1. */ vagas: number;
  /** Fração do passo da simulação já desenhada, de 0 a 1. */ alfa?: number;
  /** Corpos a mais para o que o quadro aguenta: `Chao` manda já os mais longes para a `volta`. */ sobra: number;
}

/** `larga`: cai de onde estava suspenso, como da padiola. */
export type Jeito = "desaba" | "joga" | "tropeca" | "larga";
/** Pedido de queda física. `dx`, `dz` e `f` como no golpe; `d`: distância do estouro; `ferido`: fica no chão depois. */
export interface Pedido { s: Soldier; jeito: Jeito; dx: number; dz: number; f: number; d: number; ferido: boolean }
/** Quem está em pé, ou carrega, pede; quem cuida do chão aceita, ou recusa por proibição, distância ou teto, e então o homem só cambaleia. */
export interface Derruba {
  /** Só `st` ok, rout, ou down se ferido; prisioneiro e montado (`noCavalo`) nunca. Aceito, o corpo nasce na hora, das peças do último quadro, e `ocupa` já responde sim. */ pede(p: Pedido): boolean;
  /** Está no chão, caindo ou voltando à pose. */ ocupa(i: number): boolean;
  /** Entrega o corpo a quem vai puxar ou erguer o homem, e o esquece; nada, se ele não tem corpo. */ cede(i: number): Vivo | undefined;
  /** Toma um corpo já parado ou solto e o leva da pose em que está à da simulação (fase `volta`): cavaleiro arremessado, ferido que o camarada largou. Falso: não toma. */ recebe(s: Soldier, g: Rag, ferido: boolean): boolean;
}

/** Lugar em que o desenho põe um homem no lugar do da simulação. `v`: velocidade desenhada, que move as pernas; `y`: altura acima do chão, no papel de `s.lift`; `arfa` e `lado`: quanto ele sobe por metro para a frente e para a esquerda dele, na padiola inclinada; nulo, segue o terreno. */
export interface Lugar { x: number; z: number; f: number; v: number; y: number; arfa: number | null; lado: number | null }
/** Onde desenhar a padiola: centro no mundo (`y` também), rumo e inclinação em radianos, como em `Field`. */
export interface Padiola { x: number; z: number; y: number; f: number; arfa: number; visivel: boolean }
/** Onde ele foi desenhado por último. `f`: para onde o corpo está virado; `v`: velocidade desenhada. */
export interface Onde { x: number; y: number; z: number; f: number; v: number }
/** O que ele faz com as mãos por conta da companhia (`soc`). `acorda`: hora em que acordou, 0 se não; `mao`: peso da mão no ombro, da entrega ou do braço que aponta; `espia`: peso de quem espia sobre o parapeito; `ativo`: 1 convívio, 2 vigia, aviso e despertar. */
export interface Afazer { acorda: number; mao: number; espia: number; ativo: number }
/** Campos do soldado trocados só enquanto se calcula uma pose. */
export type Como = Partial<Pick<Soldier, "st" | "act" | "pose" | "v" | "lift" | "crawl" | "low" | "stab" | "helper" | "carrier" | "anda">>;
type P3 = [number, number, number];

/** O que `Soldiers` empresta aos módulos: nada mais dele é visto de fora. */
export interface Meios {
  /** Não apareceu no último quadro desenhado? */ fora?(i: number): boolean;
  readonly S: Sim; readonly pile: Pile; /** O quadro de agora; `Reacoes` o preenche antes de tudo. */ readonly quadro: Quadro;
  /** Altura do chão que se vê. Ponto único: um dia pode ler a malha fina de `Relevo`. */ chao(x: number, z: number): number;
  /** Altura em que alguém se deita: o chão e os corpos por baixo, até 0,32 m. */ apoio(x: number, z: number): number;

  /** Tamanho com que foi desenhado por último; 0 se não foi. */ medida(i: number): number;
  /** Lugar do último desenho; nulo se nunca houve. O objeto é reaproveitado: não guardar. */ onde(i: number): Onde | null;
  /** Distância do último desenho à câmera; 0 sem câmera. */ dist(i: number): number;
  /** Fase das pernas, em radianos, como a pose a usa. */ fase(i: number): number;
  /** Copia em `t` a pose filtrada de agora. */ pose(i: number, t: Float32Array): Float32Array;
  /** Ponto da mão `e` (0 ou 1) no último desenho, no mundo. */ mao(i: number, e: 0 | 1, o: P3): P3;
  /** A mão que não puxa o gatilho: 1 em quem anda armado (a que segura o cano), 0 nos outros. */ livre(s: Soldier): 0 | 1;
  /** Do mundo para as medidas da pose, e de volta. Só valem para o homem que está sendo desenhado: dentro de `depois`, `soma` e `pes`. */ local(x: number, y: number, z: number, o: P3): P3; mundo(x: number, y: number, z: number, o: P3): P3;

  /** Quanto está mais alto por pisar, ou jazer, em cima de um corpo caído. */ monte(i: number): number; /** O chão sobre o qual `Soldiers` o põe: num cômodo cavado e à beira dele, o que se vê; no resto, o da simulação. */ piso(x: number, z: number): number; /** Quanto se vê dele, de 0 a 1. */ visto(i: number): number;
  /** Debaixo de lona, ou na porta dela. */ abrigado(i: number): boolean;
  /** Montado, no jogo ou no desenho. */ noCavalo(i: number): boolean; /** `Carga` manda no lugar dele: não cambaleia nem cai por outra conta. */ levado(i: number): boolean;
  /** O objeto é reaproveitado. */ gesto(i: number): Afazer;

  /** Põe em `g` as juntas como as peças estão agora, paradas. */ juntas(s: Soldier, g: Rag): void;
  /** Escreve `g` nas peças do vivo, com a arma (ou a pá) que ele tem na mão entre a coronha e a boca do cano; saco, caixote, cigarro e cartucho somem. */ veste(s: Soldier, g: Rag, eixo?: [number, number, number]): void;
  /** Diz ao desenho com ossos que este corpo está solto. Vale um quadro só: `Carga` repete enquanto puxa. Quem está em `poe` não precisa. */ solta(i: number, g: Rag | undefined): void;
  /** Entra em `caidos`: daí em diante o quadro dele passa por `cai` e `volta`, e as outras partes do desenho o tratam como caído. */ poe(i: number, q: Queda): void;
  /** Sai de `caidos`. O corpo some do desenho, menos se já é de um morto (`g.vivo` falso). */ tira(i: number): void;
  /** Começou a voltar, das juntas `p`; `u`: quanto já voltou. Acima de 0,5 as mãos fecham na arma. */ volta(i: number, p: Float32Array, u: number): void;
  /** Passa o homem à ficha `fica`: está ali, e depois de `espera` segundos volta andando ao seu lugar. O ferido fica onde a ficha o pôs, sem deslizar, enquanto a simulação não o mexe. */ ficha(i: number, x: number, z: number, f: number, espera: number): void;

  /** A pose que a simulação pede, sem susto nem convívio; com `como`, a que pediria se o homem estivesse assim (andando, por exemplo). Vale até a próxima chamada. */ alvo(s: Soldier, como?: Como, fase?: number): Float32Array;
  /** A pose filtrada passa a ser esta, sem transição. */ assume(i: number, t: Float32Array): void;
}

/** 0: tudo; 1: só um abalo fraco do tronco e da cabeça; 2: nada. */ export type Grau = 0 | 1 | 2;
/** `q`: cópia da pose com o abalo, nos 21 números; `gi` e `rl`: desvio do quadril para o lado e tombo do tronco; `cab` e `lado`: a cabeça, à frente e virada. `pes`: os dois pés inteiros, x, y, z do lado 0 e depois do 1, nas medidas da pose e com y 0 no chão; tomam o lugar de `q[4]` a `q[7]` e do x fixo de 0,11. Nulo: os da pose. */
export interface Soma { q: Float32Array; gi: number; rl: number; cab: number; lado: number; pes: Float32Array | null }

// Os métodos chegam nesta ordem em cada quadro. Antes dos homens: `comeca` de DePe, NoChao e Cargas. Para cada homem que não está caído: `lugar`, `alvo` (na pose pedida, antes do filtro),
// `depois` (na pose filtrada; não chega em pausa nem para mortos), `soma` e `pes`, as peças e, por fim, `volta`, ou `puxa` e `deita`.
/** Quem continua em pé (`empe.ts`, pessoa A): coice, golpe, estouro perto, passo em falso, esbarrão. É quem pede a `Derruba` a queda de quem o golpe feriu, o estouro lançou ou tropeçou. */
export interface DePe {
  /** Uma vez por quadro, antes de qualquer homem: gatilhos, tetos, molas. */ comeca(q: Quadro, l: Leitura): void;
  /** O que este homem pode mostrar agora, só pela pose, pelo ato e pelo estado dele. */ grau(s: Soldier, pose: Float32Array, o: number): Grau;
  /** Está com a arma apontada? `act === "aim"`, ou ainda segura a mira depois do tiro, de pé ou de joelho. Chega também fora do quadro, até antes do primeiro `comeca`. */ mira(s: Soldier): boolean;
  /** Elevação da mira; `dy`: a do alvo de agora. Ao segurar a mira o alvo pode ter sumido: devolver a de antes. */ alca(s: Soldier, dy: number): number;
  /** Muda a pose pedida (joelho que cede, mão na ferida, mancar). Depois de susto, medo e convívio. `v`: velocidade desenhada. */ alvo(s: Soldier, t: Float32Array, v: number): void;
  /** O gesto que tem caminho próprio, como a passagem do coice ao carregar: escreve direto na pose filtrada `q`, a partir de `o`, e o filtro não vem depois. `t`: a pose pedida. Não mexer em `q[o + 19]`. */ depois(s: Soldier, q: Float32Array, o: number, t: Float32Array): void;
  /** Acende em `A[i]` o bit 1 de quem precisa de `alvo`, `depois`, `soma` ou `pousa` neste quadro, e o 4 de quem tem susto guardado: os outros nem são perguntados. */ marca(A: Uint8Array): void;
  /** Tem abalo em curso? */ ativo(i: number): boolean;
  /** A pose com o abalo, ou nulo se não há nada: então o desenho é o de hoje, conta por conta. Nunca escreve em `pose`. */ soma(s: Soldier, pose: Float32Array, o: number): Soma | null;
  /** Quanto a mão livre está pousada (0 a 1), para o pulso dobrar e a palma deitar. */ pousa(i: number): number;
  /** Susto de força `v`, a `d` metros. Verdadeiro: guardou para depois da demora deste homem; falso: vale já. */ susto(i: number, v: number, d: number): boolean; /** Quanto dos sustos guardados vence neste quadro. */ assusta(i: number): number;
  /** A vaga mudou de dono, ou o homem morreu. */ esquece(i: number): void;
}
/** Quem vai ao chão vivo (`chao.ts`, pessoa B): do pedido à queda, ao repouso e à volta. */
export interface NoChao extends Derruba {
  /** Uma vez por quadro, depois de `DePe`: quem passou a ferido e ninguém pediu, e a sobra. */ comeca(q: Quadro): void;
  /** Anda a física e desenha com `veste`. Verdadeiro enquanto o corpo manda; falso, começou a `volta`, e a pose passa a ser calculada. Não chega em pausa. */ cai(s: Soldier, dt: number): boolean;
  /** Muda a pose pedida de quem está se levantando. */ alvo(s: Soldier, t: Float32Array): void;
  /** A pose acaba de ser desenhada: mistura o corpo com ela e desenha o corpo por cima, durante toda a volta. Com `dt` 0, só veste o corpo do último quadro. */ volta(s: Soldier, dt: number): void;
  /** Ferido parado, depois de desenhado: lugar guardado para o módulo de apoio por partes, que virá de outro estudo. Hoje não faz nada. */ deita(s: Soldier, dt: number): void;
  /** Morreu no meio: solta o corpo (`Vivo.morre`), sai de `caidos` e devolve-o; o golpe fatal vem depois. */ morre(i: number): Rag | undefined; esquece(i: number): void;
  /** Quantos gastam conta de física agora. */ readonly corpos: number;
}
/** Arrastar, pôr na padiola, levar e deitar na esteira (`carga.ts`, pessoa C). */
export interface Cargas {
  comeca(q: Quadro): void;
  /** Lugar imposto a este homem, ou nulo: segue o de sempre. Enquanto há lugar, a ficha `fica` dele some; ao soltar, `Meios.ficha` no lugar desenhado, senão ele salta. O objeto é reaproveitado. */ lugar(i: number): Lugar | null;
  /** Muda a pose pedida: padioleiro que ainda anda até a ponta (`Meios.alvo` com `como`), ferido virado de costas, mãos na gola. */ alvo(s: Soldier, t: Float32Array): void;
  /** Como em `DePe`: mãos no lugar certo do mundo, com `Meios.local`. */ depois(s: Soldier, q: Float32Array, o: number, t: Float32Array): void;
  /** Os dois pés de quem anda por conta da carga, como em `Soma.pes`, sem filtro; nulo, os da pose. */ pes(i: number): Float32Array | null;
  /** Ferido, depois de desenhado: se está sendo arrastado, anda o corpo, `solta` e `veste`, e devolve verdadeiro. Com `dt` 0, só veste. */ puxa(s: Soldier, dt: number): boolean;
  /** Para `Field`; nulo, como hoje. */ padiola(t: Team): Padiola | null;
  /** Manda no lugar ou nas mãos deste homem agora. */ mexe(i: number): boolean; /** Acende em `A[i]` o bit 2 de quem ela leva neste quadro: os outros nem são perguntados. */ marca(A: Uint8Array): void;
  /** Morreu: devolve o corpo já solto, se tinha um. */ morre(i: number): Rag | undefined; esquece(i: number): void;
  /** Quantos gastam conta de física agora. */ readonly corpos: number;
}
