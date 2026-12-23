import Link from "next/link";
import { MODELOS } from "@/lib/referencia/modelos";
import { SISTEMAS } from "@/lib/referencia/sistemas";
import { FONTES } from "@/lib/referencia/soldados";
import { Sim } from "@/lib/sim/sim";

const HISTORICO: [string, string, string][] = [
  ["23 de dezembro de 2026", "Céu, terreno e personagens novos", "Sombras do campo inteiro, sol, lua e nuvens que se movem, rio com reflexo, árvores refeitas, chão sem repetição e corpos inteiros como opção. Ainda não está no GitHub."],
  ["22 de dezembro de 2026", "Trincheiras vivas", "Marcha mais natural, corpos que caem por física, trincheiras que a tropa mobília, fogo que ilumina a noite e médicos que podem ser atingidos."],
  ["18 de dezembro de 2026", "Gráficos médio e alto", "Malhas detalhadas, vozes graves, fogo e fumaça realistas e reações dos soldados."],
  ["18 de dezembro de 2026", "Banda, tutorial e noite", "Música que dá coragem, lições, sono e comida, prisioneiros e registro de ordens."],
  ["16 de dezembro de 2026", "Primeira versão", "Batalha em tempo real com soldados autônomos."],
];
const ESTUDO: [string, string][] = [["Corpo contínuo dos soldados", "No jogo, em teste: Opções, Personagens, Novos."], ["Fardas corrigidas pela pesquisa", "Seis mudanças listadas na página Soldados. O jogo ainda usa as antigas."], ["Nível gráfico Muito baixo", "Os bonecos atuais viram opção para computadores simples."], ["Navegação, fases 2 e 3", "Caminhos melhores e combate mais esperto. A fase 1 já está no jogo."]];

export default function Page() {
  const homens = new Sim(-1).men.filter((s) => s.st !== "gone").length;
  return (
    <main className="folha">
      <header className="abre"><div><h1>Compêndio de Tuiuti</h1><p>Tudo o que sustenta o jogo num lugar só: os modelos, as regras de cada sistema e a pesquisa histórica. Os modelos do jogo e quase todos os números das regras vêm do próprio código, então a página acompanha o que mudar.</p></div>
        <div className="par2"><img src="/referencia/img/acao-br.webp" width={1104} height={1008} alt="Fuzileiro brasileiro mirando" /><img src="/referencia/img/acao-py.webp" width={1200} height={1008} alt="Infante paraguaio em carga de baioneta" /></div></header>
      <ul className="portas">
        <li><Link href="/referencia/modelos"><strong>Modelos</strong><span>{MODELOS.length} modelos em 3D para girar: soldados em ação, canhões, cavalos, peças de trincheira, árvores e o corpo novo em estudo.</span></Link></li>
        <li><Link href="/referencia/sistemas"><strong>Como funciona</strong><span>{SISTEMAS.length} sistemas explicados em linguagem simples, com os números que valem hoje e o arquivo de cada um.</span></Link></li>
        <li><Link href="/referencia/soldados"><strong>Soldados</strong><span>Fardas, armas, rostos e a história por trás de cada função, com {FONTES.length} fontes.</span></Link></li>
        <li><Link href="/referencia/rostos"><strong>Estudo do rosto</strong><span>Por que os olhos dos soldados não apareciam e como ganharam traços e olhar, com antes e depois.</span></Link></li>
        <li><Link href="/referencia/sombras"><strong>Estudo de sombras</strong><span>O que faltava às sombras, o que mudou no jogo e quanto custa, com antes e depois.</span></Link></li>
        <li><Link href="/referencia/shaders"><strong>Estudo de shaders</strong><span>Onde a placa de vídeo gasta o tempo e como o jogo pode ficar mais bonito e mais leve.</span></Link></li>
        <li><Link href="/referencia/navegacao"><strong>Estudo de navegação</strong><span>Como a tropa anda, busca abrigo e ataca: problemas medidos, propostas e resultados.</span></Link></li>
        <li><Link href="/referencia/inteligencia"><strong>Estudo da inteligência</strong><span>Como dar a cada soldado memória, voz, amigos e temperamento: o que medimos, o plano em cinco fases e o que já foi construído.</span></Link></li>
        <li><Link href="/referencia/projeto"><strong>Projeto</strong><span>Pastas, comandos e testes. É o README do repositório.</span></Link></li>
      </ul>
      <section className="dois"><div><h2>Em estudo</h2><dl className="fatos">{ESTUDO.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></div>
        <div><h2>O que já foi feito</h2><dl className="fatos">{HISTORICO.map(([d, a, b]) => <div key={a}><dt>{a}</dt><dd>{b} <small>{d}</small></dd></div>)}</dl></div></section>
      <p className="nota">A batalha começa com {homens.toLocaleString("pt-BR")} pessoas em campo, somando os dois lados.</p>
    </main>
  );
}
