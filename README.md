# Tuiuti, 1866

Estratégia em tempo real com soldados autônomos. Next.js + Three.js, sem servidor e sem arquivos de arte externos. Só as vozes são um arquivo de som, `public/vozes/vozes.mp3`, que não vem no repositório: sem ele, o jogo usa vozes sintetizadas. Para gerar o seu, veja `scripts/vozes/`.

    npm install
    npm run dev        # http://localhost:3466

## Estrutura

- `lib/sim/`: simulação pura, sem Three.js, roda também no Node
  - `terrain.ts`: relevo, mata, estero, linha de visada (`vis`), rotas (`flow`), trincheiras, fumaça
  - `sim.ts`: ordens, companhias, soldados, tiro, baioneta, moral. `ARMS` concentra o equilíbrio das armas
  - `medics.ts`: padioleiros, hospital e recuperação dos feridos
  - `plan.ts`: traçado de trincheiras e caixas (engate, junção, frente). Serve ao desenho azul e à ordem
  - `supply.ts`: paiol, caixas de munição e carregadores e entregadores. `AMMO`, `LOAD` e `CAP` regulam a munição
  - `artillery.ts`: canhões, trajetória, explosões, guarnição. `GUN` e `CHARGES` regulam carga, alcance e velocidade
  - `cavalry.ts`: cavalos, carga, recomposição, apear e montar. `CAV` e `RIDE` regulam a clavina e a carga
  - `wild.ts`: árvores que caem e queimam, fogo no mato, calor em volta (`glow`), vento (`WIND`)
  - `commander.ts`: comandante inimigo (planos e reações)
  - comando (em `sim.ts`): `LEAD` regula quando um sargento assume e a chamada do capitão; `mood` explica a moral; `after` guarda ordens na fila
- `lib/render/`: terreno, vegetação, esqueleto dos soldados, efeitos, som, câmera e comandos
  - `layers.ts`: trajetórias dos tiros, sangue, escudos de proteção, padiolas
  - `tracks.ts`: chão pisado, pegadas e sangue permanente
  - `fallen.ts`: corpos no campo (detalhados perto, simplificados longe) e o limite
  - `gibs.ts`: pedaços arrancados pelos canhões
  - `synth.ts`: síntese dos tiros, canhões, cavalos e tosse, e das vozes de reserva (roda no Node); `audio.ts`: mistura, distância e eco
  - `guns.ts`: modelo, recuo e destroços dos canhões; `horses.ts`: cavalos
  - canhões: O escolhe; X à vontade, C cessa, Z move, I recruta serventes; botão direito marca o alvo. Esc sem nada escolhido abre o menu
  - camadas em jogo: P proteção, T trajetórias, J névoa de guerra; 5 seleciona o Corpo de Saúde; U reforça a trincheira; V traça uma nova e R inverte a frente; M põe caixa de munição; K cria carregador e L entregador; 6 seleciona os engenheiros; 0 a cavalaria e R apeia ou monta; Y reagrupa; Shift com o botão direito põe a ordem na fila; Alt+7, 8 ou 9 guarda um grupo; com uma obra escolhida, H entrega a uma companhia e Del desmancha
- `lib/settings.ts`: opções do menu e faixas de som (`TRACKS`), guardadas no navegador
- `lib/names.ts`: nome e história de cada soldado
- `components/App.tsx`: interface
- `scripts/vozes/`: como as vozes foram feitas. `list.py` escreve as falas, `say.ps1` grava com a voz Daniel do Windows, `mix.py` faz dela vários homens e monta o arquivo. Antes de publicar o jogo, confira se a licença da voz permite redistribuir

## Verificação sem gráficos

    npm run sim -- 20           # 20 partidas IA x IA: vencedor, baixas, desempenho
    npm run sim -- 1 v          # uma partida narrada
    node scripts/trench-test.mts  # só tiro: campo aberto x vala x vala com sacos
    node scripts/command-test.mts # sargento no comando, aviso de debandada, reagrupar, fila de ordens
    node scripts/rules-test.mts   # tiros até cair, sacos de areia, marcha pela trincheira
    node scripts/supply-test.mts  # marcha direta, junção, caixas, carregadores, descanso
    node scripts/works-test.mts   # obras até o fim, troca de guarnição, desmanche, passagem por trás da linha, combate sem fim
    node scripts/crowd-test.mts   # mede soldados amontoados
    node scripts/field-test.mts   # valas como caminho, cobertura, arrasto, entregadores, engenheiros, ponte
    node scripts/artillery-test.mts # alcance, crateras, trincheira quebrada, metralha, queda de árvores, fogo
    node scripts/cavalry-test.mts # carga, apear, canhão tomado e recrutado, faixas de quem volta do hospital
