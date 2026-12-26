"use client";
// Página inicial: apresenta o jogo e o compêndio, começa a batalha e ajusta as configurações.
import { useEffect, useState, type ReactNode } from "react";
import CenaViva from "@/components/CenaViva";
import { LESSONS } from "@/lib/tutorial";
import { LEAD } from "@/lib/sim/sim";
import { PRESETS, presetOf, suggest, type Options, type Preset, type Suggestion } from "@/lib/settings";
import type { Side } from "@/lib/sim/types";

type Mode = "normal" | "infinita" | "treino";
const JOGO: [string, string, string, string][] = [
  ["manha", "Uma companhia brasileira ao amanhecer, com sombras longas no capim", "Cada soldado decide", "Você dá a ordem ao batalhão. Cada homem escolhe onde se abrigar, em quem atirar e quando arrastar um camarada ferido para fora do fogo."],
  ["trincheira", "Tropa diante de uma trincheira, com fumaça de tiro", "O chão muda", "A tropa cava valas, empilha sacos e ergue estacas. Os canhões abrem crateras, quebram os parapeitos e derrubam árvores."],
  ["mata", "Margem do estero com mata fechada", "O terreno pesa", "A mata esconde, o brejo atrasa, a lombada dá vista. Os homens cansam, têm fome e dormem em turnos."],
  ["fogo", "Palmeira em chamas à noite, iluminando o campo", "O dia passa", "O sol cruza o céu e a sombra gira com ele. À noite se enxerga pouco, e um incêndio denuncia quem está perto."],
];
const COMPENDIO: [string, string, string, string][] = [
  ["/referencia/modelos", "/referencia/img/acao-py.webp", "Modelos", "Soldados, canhões, cavalos, trincheiras e árvores em 3D, para girar."],
  ["/referencia/soldados", "/referencia/img/fig-br-voluntario.webp", "Soldados", "Fardas, armas e a história de cada função, com as fontes."],
  ["/referencia/sistemas", "/inicio/canhao.webp", "Como funciona", "As regras de cada sistema, com os números que valem hoje."],
  ["/referencia/sombras", "/referencia/luz/trincheira.webp", "Estudo de sombras", "O que faltava às sombras, o que mudou e quanto custa."],
  ["/referencia/shaders", "/referencia/luz/neblina.webp", "Estudo de shaders", "Como deixar a imagem mais bonita e o jogo mais leve."],
  ["/referencia/navegacao", "/inicio/marcha.webp", "Estudo de navegação", "Como a tropa anda, busca abrigo e ataca."],
];

/** Escolha rápida: três conjuntos prontos. A página marca o que combina com a placa de vídeo. */
function Conjuntos({ opt, change }: { opt: Options; change: (o: Options) => void }) {
  const [sug, setSug] = useState<Suggestion | null>(null); useEffect(() => setSug(suggest()), []); const at = presetOf(opt);
  return (
    <>
      <div className="conjuntos" role="group" aria-label="Escolha rápida">{(Object.keys(PRESETS) as Preset[]).map((k) => { const p = PRESETS[k]; return (
        <button key={k} aria-pressed={at === k} onClick={() => change({ ...opt, ...p.set })}><strong>{p.name}</strong>{sug?.preset === k && <em>Recomendado para este computador</em>}<span>{p.note}</span></button>); })}</div>
      <p className="placa">{at ? "" : "Você está com ajustes próprios. "}{!sug ? "" : sug.card ? `Placa de vídeo encontrada: ${sug.card}.` : "O navegador não informou a placa de vídeo. Se o jogo engasgar, escolha Leve."}</p>
    </>
  );
}

export default function Inicio({ onPick, opt, change, opcoes }: { onPick: (s: Side, m: Mode) => void; opt: Options; change: (o: Options) => void; opcoes: ReactNode }) {
  const [mode, setMode] = useState<"normal" | "infinita">("normal");
  return (
    <main className="inicio">
      <section className="capa" id="jogar">
        <img className="fundo" src="/inicio/capa.webp" width={1920} height={1080} alt="" fetchPriority="high" />
        <CenaViva opt={opt} />
        <nav className="atalhos" aria-label="Nesta página"><a href="#jogo">O jogo</a><a href="#compendio">Compêndio</a><a href="#config">Configurações</a><a href="#comandos">Comandos</a></nav>
        <div className="titulo">
          <h1>Tuiuti</h1>
          <p className="date">24 de maio de 1866</p>
          <p className="lead">Estratégia em tempo real na Guerra do Paraguai. Três batalhões de cada lado, entre o estero e a lombada, e soldados que pensam por conta própria.</p>
        </div>
        <div className="partida">
          <div className="modes" role="group" aria-label="Modo de jogo">
            <button aria-pressed={mode === "normal"} onClick={() => setMode("normal")}><strong>Batalha</strong><span>Sem reforços. Vence quem desfaz o inimigo ou domina o campo.</span></button>
            <button aria-pressed={mode === "infinita"} onClick={() => setMode("infinita")}><strong>Batalha Infinita</strong><span>Chegam tropas novas dos dois lados, até você encerrar.</span></button>
          </div>
          <div className="sides">
            <button className="side br" onClick={() => onPick(0, mode)}><strong>Comandar o Brasil</strong><span>Carabinas que acertam de longe, cavalaria e banda de música. Segure a lombada e faça o inimigo atravessar o campo.</span></button>
            <button className="side py" onClick={() => onPick(1, mode)}><strong>Comandar o Paraguai</strong><span>Mais homens e mais ímpeto, com mosquetes de alcance curto. Chegue perto pela mata e decida na baioneta.</span></button>
          </div>
          <button className="learn" onClick={() => onPick(0, "treino")}><strong>Tutorial</strong><span>Primeira vez? São {LESSONS.length} lições curtas, no próprio campo.</span></button>
          <p className="aviso">O jogo pede mouse e teclado. Neste aparelho, o compêndio abre normalmente.</p>
        </div>
      </section>

      <section className="faixa" id="jogo">
        <h2>O jogo</h2>
        <div className="cenas">{JOGO.map(([img, alt, t, d]) => <figure key={img}><img src={`/inicio/${img}.webp`} width={1000} height={562} alt={alt} loading="lazy" /><figcaption><strong>{t}</strong>{d}</figcaption></figure>)}</div>
      </section>

      <section className="faixa escura" id="compendio">
        <div className="chamada"><h2>Compêndio</h2><p>O que sustenta o jogo, aberto para consulta: modelos em 3D, regras, pesquisa histórica e os estudos que guiam as próximas mudanças.</p><a className="abrir" href="/referencia">Abrir o compêndio</a></div>
        <ul className="fichas">{COMPENDIO.map(([h, img, t, d]) => <li key={h}><a href={h}><img src={img} alt="" loading="lazy" /><strong>{t}</strong><span>{d}</span></a></li>)}</ul>
      </section>

      <section className="faixa" id="config">
        <h2>Configurações</h2>
        <Conjuntos opt={opt} change={change} />
        <details className="startopts"><summary>Ajustar uma a uma</summary>{opcoes}</details>
      </section>

      <section className="faixa" id="comandos">
        <h2>Comandos</h2>
        <dl className="keys">
          <div><dt>Escolher tropa</dt><dd>Clique numa companhia, dois cliques pegam o batalhão. Teclas 1, 2, 3; 4 pega todos.</dd></div>
          <div><dt>Ordenar</dt><dd>Botão direito no chão marcha, no inimigo ataca. Arraste com o direito para traçar a linha. Com Shift, a ordem entra na fila e começa quando a anterior terminar.</dd></div>
          <div><dt>Moral</dt><dd>A barra da companhia diz como está a tropa; em Detalhes, por quê. Y faz o capitão reunir quem foge por perto, até de outras companhias. Se ele cai, um sargento assume em {LEAD.wait} s.</dd></div>
          <div><dt>Quadro do exército</dt><dd>Tab mostra todas as companhias, a munição, os feridos, o rancho e o diário. Tab de novo fecha.</dd></div>
          <div><dt>Grupos</dt><dd>Alt com 7, 8 ou 9 guarda as companhias escolhidas; a tecla sozinha chama o grupo de volta.</dd></div>
          <div><dt>Munição</dt><dd>Cada soldado leva 20 cartuchos. M põe uma caixa de munição, K cria um carregador que a abastece, L um entregador que leva cartuchos até a linha.</dd></div>
          <div><dt>Fogo e água</dt><dd>M duas vezes põe um barril de água; você tem oito. Com um deles ao lado, a tropa da trincheira apaga sozinha o fogo que chega perto. Clique no barril para devolvê-lo à reserva.</dd></div>
          <div><dt>Trincheira</dt><dd>V e arraste: o azul mostra a obra, R passa a barreira para o outro lado e, de novo, a põe nos dois; pontas próximas se unem. U põe sacos de areia. Clique numa obra para entregá-la a uma companhia (H) ou desmanchá-la (Del).</dd></div>
          <div><dt>Banda de música</dt><dd>Só no Brasil, tecla vírgula. Não combate: quem está a até 95 m dela tem menos medo. O batuque segura a moral, a marcha poupa o fôlego, os tambores ajudam sob fogo. Deixe-a logo atrás da linha. Para ouvi-la, aproxime a câmera.</dd></div>
          <div><dt>Engenheiros</dt><dd>Tecla 6. Atiram pouco, mas cavam três vezes mais depressa e fazem barricadas, estacas e pontes.</dd></div>
          <div><dt>Canhões</dt><dd>Três de cada lado, e atiram sozinhos. O pega os seus; botão direito marca o alvo. Sem guarnição, o canhão fica abandonado: I recruta serventes, ou mande uma companhia até ele com o botão direito. Os do inimigo também podem ser tomados.</dd></div>
          <div><dt>Cavalaria</dt><dd>Só no Brasil, tecla 0. Carrega de lança quando você manda atacar e depois volta para se recompor. Arrasa tropa dispersa, por trás ou em fuga; contra linha firme, trincheira e estacas, perde. R apeia e monta.</dd></div>
          <div><dt>Câmera</dt><dd>WASD anda, Q e E giram, roda aproxima do ponto sob o cursor, até 4 m, botão do meio inclina; arrastando para cima, ela olha o céu. Espaço pausa, e dá para ordenar em pausa.</dd></div>
          <div><dt>Vencer</dt><dd>Desfaça as tropas inimigas ou chegue a 1000 pontos mantendo posições. No fim, você pode continuar sem reforços até destruir o inimigo, ou ligar a Batalha Infinita.</dd></div>
        </dl>
        <a className="voltar" href="#jogar">Escolher um exército</a>
      </section>
    </main>
  );
}
