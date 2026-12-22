# Tuiuti, 1866

Estratégia em tempo real com soldados autônomos. Next.js + Three.js, sem servidor e sem arquivos de arte externos. Só as vozes são um arquivo de som, `public/vozes/vozes.mp3`, que não vem no repositório: sem ele, o jogo usa vozes sintetizadas. Para gerar o seu, veja `scripts/vozes/`.

    npm install
    npm run dev        # http://localhost:3466

## Estrutura

- `lib/sim/`: simulação pura, sem Three.js, roda também no Node
  - `terrain.ts`: relevo, mata, estero, linha de visada (`vis`), rotas (`flow`), trincheiras, fumaça
  - `sim.ts`: ordens, companhias, soldados, tiro, baioneta, moral. `ARMS` concentra o equilíbrio das armas
  - `medics.ts`: padioleiros, hospital e recuperação dos feridos. São atingidos como qualquer um; `risk` mede o perigo de um lugar, `wary` decide seguir, abrigar-se ou desistir, e `RESERVE` é quantos padioleiros mortos cada lado repõe
  - `plan.ts`: traçado de trincheiras e caixas (engate, junção, frente). Serve ao desenho azul e à ordem
  - `supply.ts`: paiol, caixas de munição e carregadores e entregadores. `AMMO`, `LOAD` e `CAP` regulam a munição
  - `artillery.ts`: canhões, trajetória, explosões, guarnição. `GUN` e `CHARGES` regulam carga, alcance e velocidade
  - `cavalry.ts`: cavalos, carga, recomposição, apear e montar. `CAV` e `RIDE` regulam a clavina e a carga
  - `band.ts`: banda de música do Brasil. `TUNES` regula o efeito de cada toque e `SOUND` o alcance
  - `camp.ts`: sono, comida, cozinhas, rancheiros e barracas. `LIFE` regula gasto e recuperação por hora do jogo, `daylight` a luz; `Sim.hourLen` é quantos segundos dura uma hora
  - `prison.ts`: rendidos largam as armas, marcham até o cercado do inimigo (`PEN` em `terrain.ts`) e ficam sentados lá dentro
  - `wild.ts`: árvores que caem e queimam, fogo no mato, calor em volta (`glow`), vento (`WIND`)
  - `commander.ts`: comandante inimigo (planos e reações)
  - comando (em `sim.ts`): `LEAD` regula quando um sargento assume e a chamada do capitão; `mood` explica a moral; `after` guarda ordens na fila
- `lib/render/`: terreno, vegetação, esqueleto dos soldados, efeitos, som, câmera e comandos
  - `firelight.ts`: luz do fogo. Junta tudo o que arde em grupos e reparte as luzes da cena entre os que mais aparecem; `FIRES` é quantas luzes há em cada nível gráfico
  - `layers.ts`: trajetórias dos tiros, sangue, escudos de proteção, padiolas
  - `tracks.ts`: chão pisado, pegadas e sangue permanente
  - `fallen.ts`: corpos no campo (detalhados perto, simplificados longe) e o limite
  - `gibs.ts`: pedaços arrancados pelos canhões
  - `synth.ts`: síntese dos tiros, canhões, cavalos e tosse, e das vozes de reserva (roda no Node); `audio.ts`: mistura, distância e eco
  - `day.ts`: sol, lua, estrelas e o fogo das cozinhas conforme a hora
  - `music.ts`: batuque, marcha e tambores de guerra, compostos e tocados em código (melodias originais)
  - `guns.ts`: modelo, recuo e destroços dos canhões; `horses.ts`: cavalos
  - canhões: O escolhe; X à vontade, C cessa, Z move, V marca a área de tiro, I recruta serventes; botão direito marca o alvo. Esc sem nada escolhido abre o menu
  - camadas em jogo: P proteção, T trajetórias, J névoa de guerra; 5 seleciona o Corpo de Saúde; U reforça a trincheira; V traça uma nova e R inverte a frente; M põe caixa de munição; K cria carregador, L entregador e ponto o rancheiro; 6 seleciona os engenheiros; 0 a cavalaria e R apeia ou monta; vírgula a banda e R troca o toque; Y reagrupa; Shift com o botão direito põe a ordem na fila; Alt+7, 8 ou 9 guarda um grupo; com uma obra escolhida, H entrega a uma companhia e Del desmancha
- `lib/settings.ts`: opções do menu e faixas de som (`TRACKS`), guardadas no navegador
- `lib/names.ts`: nome e história de cada soldado
- `components/App.tsx`: interface
- `lib/tutorial.ts`: as 18 lições, cada uma com texto, preparação do campo e metas conferidas na simulação.
- Modos (`Sim.mode`): `normal` acaba por debandada ou pontos; `ate-o-fim` segue sem reforços até um lado sumir; `infinita` traz reforços sem parar; `treino` é o tutorial.
- `scripts/vozes/`: como as vozes foram feitas. `list.py` escreve as falas, `say.ps1` grava com a voz Daniel do Windows, `mix.py` faz dela vários homens adultos (tom abaixo do original, peito maior, entonação que varia, sopro e rouquidão) e monta o arquivo. Antes de publicar o jogo, confira se a licença da voz permite redistribuir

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
    node scripts/modes-test.mts   # fim sem reforços, Batalha Infinita, tiro em quem rasteja, cavalaria longe das valas
    node scripts/life-test.mts    # um dia inteiro de sono e comida, barracas, noite, área de tiro e canhão tomado
    node scripts/ragdoll-test.mts # queda, limites das juntas, pilha de corpos, valas e custo por quadro
    node scripts/homes-test.mts   # trincheira que se mobilia, convívio e lugares de dormir
    node scripts/medic-test.mts   # médicos sob fogo, recusas e abrigo, e a construção numa partida real
    node scripts/ruin-test.mts    # peças sob canhão e fogo, e o voo dos destroços
    node scripts/band-test.mts    # quantos fogem com e sem música, alcance, músicos caídos, banda que não combate

## Ordens, sons e posições

- Toda ordem cumprida entra no quadro **Ordens dadas**, no canto superior esquerdo, com a hora do jogo. Clicar numa delas leva a câmera ao lugar. O quadro abre e fecha pelo título.
- Escolher tropa, obra ou canhão faz um estalo. Dar uma ordem toca duas batidas de caixa e marca o chão com um anel dourado. Uma ordem impossível faz um zumbido baixo e mostra o motivo. O volume fica em **Som → Cliques e ordens**.
- Quem chega a um lugar já ocupado se acomoda ao lado ou atrás, sem tirar quem já está ali. Clique direito numa trincheira guarnecida manda a nova companhia ocupar os vãos. Se não houver vão, a guarnição se aperta até 62 cm por homem e o resto fica em fila logo atrás. **H** (entregar a obra) continua trocando a guarnição.

## Gráficos

Em **Opções → Gráficos** há três níveis, e a troca vale na hora, sem reiniciar a batalha:

- **Baixo**: modelos simples e sombra dura, para computadores mais fracos.
- **Médio** (padrão): soldados com rosto, botões, gola, platinas, cartucheira, cantil e, no Brasil, o cobertor enrolado. Fuzis com braçadeiras e vareta, canhões e cavalos com o dobro das faces, sombra suave em 4096 e oclusão de ambiente (`GTAOPass`).

- **Alto**: tudo do médio, mais barba, bigode e cabelo variados por soldado, malhas ainda mais redondas, uma segunda camada de capim (o dobro, vista mais longe), brilho só no que é muito claro (fogo, clarões), sombra em 6144, imagem em resolução cheia de telas finas e anti-serrilhado com 8 amostras.

O nível fica em `lib/render/detail.ts` (`LOD`, com `hi` para médio ou alto e `top` só para o alto). Cada construtor de malha pergunta `lod(baixo, médio, alto)`, e `Soldiers.regeo()`, `Guns.regeo()` e `Horses.regeo()` refazem as malhas sem mexer nas instâncias.

### Fogo, fumaça e reações

- No médio e no alto, o sombreado (GTAO) é aplicado só aos sólidos; fumaça, fogo e rastros são desenhados depois (`lib/render/post.ts`). O brilho do céu fica limitado para o sol não espalhar clarão pela tela.
- A fumaça é iluminada pelo sol e pelo céu e some quando a câmera entra na nuvem. As chamas têm línguas recortadas por ruído e soltam brasas. No alto há uma camada a mais de detalhe, e cada tiro solta um jato fino de fumaça do cano.
- Os soldados reagem ao mundo (`Soldiers.react` e `shock`):
  - se encolhem com explosões, tiros de canhão e com o companheiro atingido ao lado;
  - viram a cabeça para o perigo ou para o inimigo, e olham em volta quando parados;
  - tremem sob fogo, ofegam cansados e se inclinam na ladeira;
  - erguem o fuzil na água e protegem o rosto do calor do fogo.

### Mortos e pilhas de corpos

- `lib/render/ragdoll.ts`: cada corpo são 18 pontos ligados por distâncias (Verlet), sem motor de física externo. As juntas são ângulos: cones no ombro, no quadril, no pescoço e na cintura, dobradiças no joelho e no cotovelo. Perto do limite, um freio cresce aos poucos (`LIMIT`, `BRAKE`), e uma tensão leve puxa para a postura neutra (`TONE`). Os músculos seguram a pose por um instante depois do golpe e cedem (`HOLD`, `grip`). O corpo parte da pose em que o soldado estava e cai para o lado do golpe.
- O corpo colide consigo mesmo (`CAPS`, `PAIRS`): tronco, cabeça, braços e pernas são cápsulas com a grossura do modelo. Uma vez por passo se escolhem os pares próximos, e só eles são resolvidos.
- Parado, o corpo congela, deixa de custar conta e vira relevo (`Pile`). Os próximos caem sobre ele, e quem está vivo sobe ao passar por cima. Explosão ou chão que cede acordam o corpo.
- É só visual: a simulação continua igual com ou sem os ragdolls.

## Vida na trincheira

- `lib/sim/homes.ts`: cada vala conta o tempo de sossego com gente dentro. De tempos em tempos, um soldado de folga faz mais uma peça, no máximo de 3 a 10 conforme o comprimento. O plano é sorteado por vala.
- A alcova é cavada de verdade: vira parte da vala e protege. As outras peças são desmanchadas por explosões, fogo ou escavação por cima.
- `nook` e `level` escolhem onde dormir: cama feita pela tropa, deitado ao comprido se o fundo for plano e estiver livre, ou sentado contra a parede.
- `lib/render/homes.ts` desenha as peças, uma malha por tipo.
- Cada peça tem resistência (`hp`), fogo (`fire`), carvão (`char`) e ruína (`rot`). Granada que acerta despedaça a peça (`struck`, `smash`); estouro ao lado e metralha a avariam (`hurt`). Tiro amigo passa por cima.
- Pano e madeira pegam fogo por estouro, por brasa ou pelo mato (`light`, `blaze`). O pano se solta primeiro, a armação vira carvão, fica de pé por 45 a 135 segundos e desaba. Quem está dentro sai, e a tropa refaz a peça depois.
- `lib/render/shards.ts` quebra a peça nas suas próprias partes: tábuas e estacas lascadas, trapos, pedras. São no máximo 800 pedaços de cada forma; os mais antigos dão lugar aos novos.
