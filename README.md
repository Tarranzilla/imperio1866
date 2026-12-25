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
  - `drill.ts`: escola da peça, com o lugar e o gesto de cada servente em cada segundo da recarga
  - `artillery.ts`: canhões, trajetória, explosões, guarnição e caixa de granadas. `GUN` e `CHARGES` regulam carga, alcance e velocidade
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
  - `day.ts`: luz do campo e fogo das cozinhas conforme a hora
  - `relevo.ts`, `torroes.ts`, `agua.ts` e `arvores.ts`: terra mexida, torrões, rio e árvores
  - `ceu.ts`: atmosfera, sol, lua, estrelas, nuvens e a sombra das nuvens no chão
  - `music.ts`: batuque, marcha e tambores de guerra, compostos e tocados em código (melodias originais)
  - `bracos.ts`: leva cada mão de um ponto a outro com velocidade humana; `corpos.ts`: personagens novos, com o giro do punho e dos dedos
  - `guns.ts`: modelo, recuo e destroços dos canhões; 
  - cavalos: `cavalo.ts` (pontos e ossos), `andar.ts` (passo, trote, meio-galope e galope), `tombo.ts` (queda), `tropilha.ts` (desenho e pelagens), `cavalo-reserva.ts` (a malha de longe dentro do código), `horses.ts` (junta tudo)
  - `fisica.ts`: pontos, varas, juntas e colisão, para qualquer corpo
  - canhões: O escolhe; X à vontade, C cessa, Z move, V marca a área de tiro, I recruta serventes; botão direito marca o alvo. Esc sem nada escolhido abre o menu
  - camadas em jogo: P proteção, T trajetórias, J névoa de guerra; 5 seleciona o Corpo de Saúde; U reforça a trincheira; V traça uma nova e R alterna a barreira: um lado, o outro, os dois; M põe caixa de munição; K cria carregador, L entregador e ponto o rancheiro; 6 seleciona os engenheiros; 0 a cavalaria e R apeia ou monta; vírgula a banda e R troca o toque; Y reagrupa; Shift com o botão direito põe a ordem na fila; Alt+7, 8 ou 9 guarda um grupo; com uma obra escolhida, H entrega a uma companhia e Del desmancha
- `lib/settings.ts`: opções do menu e faixas de som (`TRACKS`), guardadas no navegador
- `lib/names.ts`: nome e história de cada soldado
- `components/App.tsx`: interface
- `lib/tutorial.ts`: as 18 lições, cada uma com texto, preparação do campo e metas conferidas na simulação.
- Modos (`Sim.mode`): `normal` acaba por debandada ou pontos; `ate-o-fim` segue sem reforços até um lado sumir; `infinita` traz reforços sem parar; `treino` é o tutorial.
- `scripts/vozes/`: como as vozes foram feitas. `list.py` escreve as falas, `say.ps1` grava com a voz Daniel do Windows, `mix.py` faz dela vários homens adultos (tom abaixo do original, peito maior, entonação que varia, sopro e rouquidão) e monta o arquivo. Antes de publicar o jogo, confira se a licença da voz permite redistribuir

## Página inicial e configurações

`components/Inicio.tsx` apresenta o jogo e o compêndio e começa a batalha; as imagens estão em `public/inicio`. As opções ficam em `lib/settings.ts`. Na primeira visita, `suggest()` lê o nome da placa de vídeo e `presetFor()` escolhe um dos três conjuntos: Leve, Equilibrado ou Completo. Na dúvida, fica o Equilibrado. Quem já tem opções guardadas continua com as suas.

A capa mostra primeiro a foto (`public/inicio/capa.webp`) e depois a mesma cena ao vivo, com o motor do jogo. `lib/cena.ts` dirige a cena: a peça da frente recarrega e atira no ritmo da batalha, a cada 40 s mais ou menos, uma companhia cava, cinco colunas marcham em volta e a câmera passeia devagar. `components/CenaViva.tsx` decide quando ela entra. Ficam só com a foto: telas de até 900 px, aparelhos sem mouse, gráfico Baixo, quem pede menos movimento ou economia de dados, e computadores que passem 5 s abaixo de 22 quadros por segundo. A cena não tem som, para quando sai da vista e é descartada antes de a batalha começar.

## Compêndio

`/referencia` reúne os modelos em 3D, a explicação de cada sistema e a pesquisa histórica. Abre pela tela inicial e pelo menu da batalha.

- `lib/referencia/modelos.ts`: catálogo da vitrine. `vitrine.ts` monta cada modelo com as classes do próprio jogo, sobre uma simulação parada
- `lib/referencia/sistemas.ts`: texto de cada sistema. Quase todos os números são lidos das constantes da simulação; ao mudar uma regra, revise o texto e os poucos números escritos à mão
- `lib/referencia/soldados.ts`: fardas, armas, fontes e medidas do estudo dos soldados
- `lib/prototipo/`: corpo novo dos soldados, ainda fora do jogo. `corpo.js` gera a malha, `figuras.js` veste, `elenco.js` lista as vinte figuras, `cena.js` ilumina
- `docs/estudo-*.md`: os estudos de sombras, shaders, rosto, inteligência e navegação, mostrados em `/referencia/sombras`, `/referencia/rostos`, `/referencia/shaders`, `/referencia/inteligencia` e `/referencia/navegacao`. Imagem se escreve `![legenda](/caminho.webp)`
- `estudos/luz/`: protótipo e medidor dos estudos de sombras e shaders. Não entram no jogo
- `estudos/inteligencia/`: protótipo, medidas e figuras do estudo da inteligência. Não entram no jogo
- `estudos/rosto/`: protótipo do estudo do rosto, guardado como registro. Não entra no jogo
- `estudos/soldados/`: ateliê que grava as imagens em `public/referencia/img` (`node estudos/soldados/servidor.mjs`) e a bancada que mede desempenho
- As páginas Projeto e Estudo de navegação mostram este arquivo e `docs/estudo-navegacao.md`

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
    node scripts/crew-test.mts    # guarnição em apuros: baixas, caixa largada no caminho, ordens impossíveis
    node scripts/drill-test.mts   # recarga por etapas, sinal do chefe, recuo, soquete, caixa de granadas levada e reabastecida
    node scripts/life-test.mts    # um dia inteiro de sono e comida, barracas, noite, área de tiro e canhão tomado
    node scripts/ragdoll-test.mts # queda, limites das juntas, pilha de corpos, valas e custo por quadro
    node scripts/cavalo-test.mts  # andaduras: ordem das patas, casco que não escorrega, curva, custo por quadro
    node scripts/tombo-test.mts   # queda do cavalo e do cavaleiro: tempos, juntas, valas, pilha, estouro
    node scripts/homes-test.mts   # trincheira que se mobilia, convívio e lugares de dormir
    node scripts/comodo-test.mts  # salas cavadas atrás da vala: contorno, caminho e obra
    node scripts/canto-test.mts   # recantos da turma: coisas no chão, uso, luto, e nada muda com a opção desligada
    node scripts/longe-test.mts   # quem sai de campo some do desenho, e volta no lugar e na pose quando a câmera vira
    node scripts/medic-test.mts   # médicos sob fogo, recusas e abrigo, e a construção numa partida real
    node scripts/ruin-test.mts    # peças sob canhão e fogo, e o voo dos destroços
    node scripts/band-test.mts    # quantos fogem com e sem música, alcance, músicos caídos, banda que não combate

## Ordens, sons e posições

- A tela tem três distâncias. Sem nada escolhido, mostra só o placar, a carta e a faixa dos batalhões. Com algo escolhido, uma barra (**Detalhes** abre o resto). **Tab** abre o quadro do exército: tropas, retaguarda e diário.
- No campo aparecem só as notícias que mudam uma decisão (`lib/avisos.ts`); todas ficam no **Diário**, ao lado das **Ordens dadas**, com a hora do jogo. Clicar numa delas leva a câmera ao lugar.
- Pedidos dos capitães e problemas com solução (dispersos, canhão sem gente, fome, caixa sem carregador) viram cartões no alto, à direita, cada um com o seu botão.
- Escolher tropa, obra ou canhão faz um estalo. Dar uma ordem toca duas batidas de caixa e marca o chão com um anel dourado. Uma ordem impossível faz um zumbido baixo e mostra o motivo. O volume fica em **Som → Cliques e ordens**.
- Quem chega a um lugar já ocupado se acomoda ao lado ou atrás, sem tirar quem já está ali. Clique direito numa trincheira guarnecida manda a nova companhia ocupar os vãos. Se não houver vão, a guarnição se aperta até 62 cm por homem e o resto fica em fila logo atrás. **H** (entregar a obra) continua trocando a guarnição.

## Soldados com cabeça própria

As cinco fases do [estudo de inteligência](docs/estudo-inteligencia.md) estão em `lib/sim/mente.ts`, que junta as partes. Cada uma tem a sua chave em `sim.mente.on` e nas opções do jogo; desligada, a batalha sai como se ela não existisse. Os sorteios das mentes são próprios (`sorte()`), e a mesma semente dá sempre a mesma batalha.

- **Gente** (`gente.ts`): nome, jeito, três amigos e diário. De folga, os homens conversam.
- **Amigos** (`mente.ts`): perto dos amigos o homem é mais firme; quando um cai, vem luto ou raiva. O que um lado ganha ou perde com isso soma zero: muda quem sente, não quanto o exército sente. De folga, o curioso vai olhar o que há por perto. Os homens também dividem cartuchos, buscam o amigo caído e cobrem quem o carrega.
- **Notícia** (`noticia.ts`): cada homem sabe só o que viu ou ouviu. No silêncio, a voz alcança de 9 a 40 m; o tiroteio a abafa. A companhia age pelo que sabe o capitão; se ele dorme ou cai, pelo que sabem os vigias e quatro homens. O comandante age pelo que os estafetas levam. Com a névoa (J), o mapa marca onde cada companhia foi vista e há quanto tempo.
- **Planos** (`planos.ts`): um mensageiro leva a proposta ao capitão vizinho, que aceita ou diz por que não. Na **carga combinada**, as duas saem ao toque da corneta, e o inimigo que a ouve se firma. No **fogo cruzado**, as duas atiram na mesma companhia. Cada exército combina uma carga por vez, com um intervalo até a próxima. Há ainda pedidos de reforço, padioleiros e cartuchos, e cobertura para a companhia desfalcada que recua. Nas companhias do jogador, plano e reforço só acontecem com o botão, e uma ordem nova desfaz o combinado.
- **Boato** (`boato.ts`): o vulto na noite e o exagero de quem foge. O susto tem teto por companhia e não baixa a moral até a debandada. Quem é firme desmente em alguns segundos. Depende da notícia.

    npm run mente               # testes das mentes, cada caso num processo
    npm run mente -- plano      # um caso só: gente, noticia, vigia, acordo, plano, botao, fogo, mensageiro, boato
    npm run repete              # mesma semente, mesma batalha; diário e gestos não mudam nada nela
    npm run painel -- padrao 40 # 40 batalhas do computador contra ele mesmo, várias ao mesmo tempo
    npm run painel -- nada,gente+amigos,padrao 40   # compara variantes

## Gráficos

Em **Opções → Gráficos** há três níveis, e a troca vale na hora, sem reiniciar a batalha:

- **Baixo**: modelos simples e sombra dura, para computadores mais fracos.
- **Médio** (padrão): soldados com rosto, botões, gola, platinas, cartucheira, cantil e, no Brasil, o cobertor enrolado. Fuzis com braçadeiras e vareta, canhões com o dobro das faces, sombra com borda variável e oclusão de ambiente (`GTAOPass`).

- **Alto**: tudo do médio, mais barba, bigode e cabelo variados por soldado, malhas ainda mais redondas, uma segunda camada de capim (o dobro, vista mais longe), brilho só no que é muito claro (fogo, clarões), sombra mais nítida, imagem em resolução cheia de telas finas e anti-serrilhado com 8 amostras.

O nível fica em `lib/render/detail.ts` (`LOD`, com `hi` para médio ou alto e `top` só para o alto). Cada construtor de malha pergunta `lod(baixo, médio, alto)`, e `Soldiers.regeo()` e `Guns.regeo()` refazem as malhas sem mexer nas instâncias.

### Medidor e custo por quadro

**Opções → Medidor de desempenho** mostra, acima da carta, os quadros por segundo, o pior quadro do último período, a memória do navegador e uma estimativa da memória de vídeo (`lib/render/medidor.ts`). A memória só aparece em navegadores que a informam, como o Chrome e o Edge.

- O jogo é limitado pelo processador, não pela placa. Para medir, use o jogo compilado (`npx next build` e `npx next start`): o servidor de desenvolvimento é bem mais lento.
- Quem está fora do campo de visão é posado um quadro em cada quatro, e quem está a mais de 70 m, um sim, um não. Um corpo parado não é recalculado.
- A terra cavada vai para a placa em lotes, a cada 0,17 s, e só onde mudou. O capim e o sangue são desenhados por quadra, só as que aparecem.
- Na simulação, evite `Math.hypot` (use o `hypot` de `rng.ts`), vetores e funções criados por homem a cada passo.

### Personagens originais e novos

A opção **Personagens** troca o desenho dos homens no meio da batalha e independe do nível gráfico. `Originais` é o padrão, e a aparência deles de perto não mudou. `Novos` usa os corpos do estudo.

- A simulação e as poses são as mesmas. `Soldiers` continua a calcular as peças do boneco original; `Soldiers.vestir` entrega essas posições a `corpos.ts`, que as converte em 19 ossos por homem, numa textura lida pela placa de vídeo.
- As malhas ficam prontas em `public/homens`, em cinco níveis de detalhe por distância, de uns 50 mil triângulos por homem a uns 600. Depois de mexer em `lib/prototipo`, refaça com `node scripts/assar-homens.mjs` (ou com o nome da figura, para refazer só uma).
- **Rosto:** olhos, sobrancelhas, boca e narinas são desenhados no shader (`ROSTO`, em `corpos.ts`), porque a malha é grossa demais para eles. `Soldiers.olhar` decide quando piscar, mirar, dormir e para onde olhar; vão oito números por homem na textura dos ossos. O estudo está em `docs/estudo-rostos.md`.
- Os originais têm três níveis: a malha do nível gráfico perto, a do Baixo a média distância e uma figura simples ao longe (`niveis.ts`). Nos dois casos, só é desenhado quem cabe na tela, com folga para a sombra.
- Medido na câmera padrão, com a batalha em curso, no Alto: os originais foram de 47 para 3,6 milhões de triângulos na cena inteira.
- Se os arquivos não chegarem, o jogo segue com os originais.
- Continuam com o modelo original: instrumentos da banda, caixotes, sacos, faixas, cortes e os corpos distantes, fundidos por quadra.

### Sombras

`lib/render/sombras.ts` cuida de tudo e troca dois trechos de luz do Three.js, então confira esses trechos ao atualizar a biblioteca.

- São dois mapas. O de perto segue a câmera: 2048 no Baixo, 3072 no Médio e 4096 no Alto. O de longe cobre o campo inteiro e só é refeito quando o sol gira ou o campo muda.
- O mapa de longe só recebe a camada `FIXO`. Um grupo novo que não anda deve ser entregue a `sombras.fixa()`; o que anda fica de fora, ou deixa sombra parada para trás.
- O sol precisa ser a última luz direcional da cena: folhas e capim leem a última luz calculada.
- No Médio e no Alto, a borda alarga com a distância de quem tapa a luz.

### Céu

- `ceu.ts` pinta o céu numa esfera só, por conta na placa de vídeo, depois dos sólidos: só custa onde o céu aparece.
- O sol segue a trajetória de 24 de maio a 27° sul: nasce às 6h44, passa baixo ao norte e se põe às 17h16. A sombra acompanha a cada quadro. No fim do crepúsculo, a luz passa para a lua com as duas apagadas, para a sombra não saltar.
- As estrelas mais fortes têm posição e cor reais, entre elas o Cruzeiro do Sul, o Centauro e o Escorpião, e giram em torno do polo sul. As demais são sorteadas, mais densas na Via Láctea.
- A lua tem a fase calculada para a data, crescente com três quartos acesos. O caminho dela não é o real: foi alongado para iluminar a noite inteira.
- As nuvens andam com o tempo do jogo e variam de quantidade. A sombra delas no campo entra na luz direcional de todos os materiais, mas não corresponde nuvem a nuvem.
- O nível gráfico muda só o detalhe: cirros e Via Láctea a partir do médio, borda mais fina das nuvens no alto.
- A roda do mouse vai de 420 a 4 m e se aproxima do homem sob o cursor (`PERTO` e `sob`, em `game.ts`). Abaixo de 10 m a câmera desce para a altura do rosto, e quem fica colado a ela não é desenhado.
- Com o botão do meio arrastado para cima, a câmera para de descer e levanta a vista (`OLHA`, em `game.ts`).

### Terreno, água e árvores

- **O chão não se repete.** As manchas de relva, palha e areia vêm de um desenho único do tamanho do mundo (`manchas`, em `ground.ts`). O detalhe miúdo usa uma textura embaralhada (`solta`): cada trecho lê outro pedaço, com outro giro e tamanho. O capim tem quatro desenhos e cresce em touceiras.
- **Terra mexida** (`relevo.ts`): em volta de crateras e valas, no médio e no alto, a malha passa de 1 para 4 pontos por metro, só perto de onde se olha. A cor mostra a terra escura da borda, o subsolo avermelhado e a argila do fundo.
- **Torrões** (`torroes.ts`): a granada arranca pedaços que voam, rolam ladeira abaixo e ficam no campo. São no máximo 1.600; depois disso, os mais antigos somem.
- **Água** (`agua.ts`): a fundura vem da altura do terreno. Granadas, tiros e quem anda na água deixam anéis. No alto, ela reflete mata e céu com uma segunda imagem em meia resolução, desenhada só com o rio à vista. Soldados não aparecem no reflexo.
- **Árvores** (`arvores.ts`): quatro formas, duas moitas e o yataí, a palmeira que dá nome ao palmar. Cada uma tem três níveis de detalhe e, fora da tela, não é desenhada. Queimada a copa, sobram os galhos em brasa, que escurecem em pouco mais de um minuto.
- É tudo visual: as regras de cobertura, cratera e fogo não mudaram.

### Fogo, fumaça e reações

- No médio e no alto, o sombreado (GTAO) é aplicado só aos sólidos; fumaça, fogo e rastros são desenhados depois (`lib/render/post.ts`). O brilho do disco do sol é limitado para não espalhar clarão pela tela.
- A fumaça é iluminada pelo sol e pelo céu e some quando a câmera entra na nuvem. As chamas têm línguas recortadas por ruído e soltam brasas e cinza; o capim queimado fica em brasa por meio minuto. No alto há uma camada a mais de detalhe, e cada tiro solta um jato fino de fumaça do cano.
- Os soldados reagem ao mundo (`Soldiers.react` e `shock`):
  - se encolhem com explosões, tiros de canhão e com o companheiro atingido ao lado;
  - viram a cabeça para o perigo ou para o inimigo, e olham em volta quando parados;
  - tremem sob fogo, ofegam cansados e se inclinam na ladeira;
  - erguem o fuzil na água e protegem o rosto do calor do fogo.

### Mortos e pilhas de corpos

- `lib/render/fisica.ts` move os pontos (Verlet, sem motor externo) e serve a qualquer esqueleto. Em `lib/render/ragdoll.ts`, o homem são 18 pontos ligados por distâncias. As juntas são ângulos: cones no ombro, no quadril, no pescoço e na cintura, dobradiças no joelho e no cotovelo. Perto do limite, um freio cresce aos poucos (`LIMIT`, `BRAKE`), e uma tensão leve puxa para a postura neutra (`TONE`). Os músculos seguram a pose por um instante depois do golpe e cedem (`HOLD`, `grip`). O corpo parte da pose em que o soldado estava e cai para o lado do golpe.
- O corpo colide consigo mesmo (`CAPS`, `PAIRS`): tronco, cabeça, braços e pernas são cápsulas com a grossura do modelo. Uma vez por passo se escolhem os pares próximos, e só eles são resolvidos.
- Parado, o corpo congela, deixa de custar conta e vira relevo (`Pile`). Os próximos caem sobre ele, e quem está vivo sobe ao passar por cima. Explosão ou chão que cede acordam o corpo.
- É só visual: a simulação continua igual com ou sem os ragdolls.

### Cavalos

- O cavalo tem 32 pontos e 33 ossos, nas medidas de um crioulo (1,44 m na cernelha). O andar e a queda escrevem nos mesmos pontos, então ele passa de vivo a caindo sem salto.
- **Andar** (`andar.ts`): cada casco pousa num lugar do chão e fica ali até a passada seguinte. A velocidade escolhe a andadura: passo, trote, meio-galope ou galope. O dorso, o pescoço e a cabeça acompanham. Nas curvas ele se inclina; parado, descansa um pé, sacode a orelha e pasta.
- **Cair** (`tombo.ts`): conforme a velocidade e o golpe, ele desaba, ajoelha, senta, mergulha, capota ou é lançado por um estouro. O corpo tem peso, colide consigo, com o chão e com os outros.
- **Cavaleiro**: senta na sela, calça os estribos e segura a rédea. Se o cavalo cai, ele é arremessado e pode bater nele. Vivo, fica um instante no chão, levanta-se apoiado num joelho e dá a volta no cavalo morto. Apeia pela esquerda, passando a perna por cima da garupa.
- **Desenho** (`tropilha.ts`): uma pele só, dobrada pelos ossos na placa de vídeo, em cinco níveis de detalhe. A malha guarda máscaras em vez de cores; a pelagem (dez, sorteadas), as marcas brancas, o barro e o sangue são de cada cavalo.
- A malha de longe vem no próprio código e aparece desde o primeiro quadro. As outras são baixadas depois (229 KB), e a de perto (417 KB) só quando a câmera chega perto; no gráfico baixo ela nunca é pedida. Se a rede falhar, o jogo insiste, e os cavalos seguem com a de longe.
- A malha é feita em código por `lib/prototipo/cavalo.js` e gravada em `public/cavalo` e em `cavalo-reserva.ts` por `node scripts/assar-cavalo.mjs` (cerca de um minuto). Mudou o repouso em `cavalo.ts`, é preciso assar de novo.
- É só visual: a simulação não sabe de nada disso.

## Vida na trincheira

- `lib/sim/homes.ts`: cada vala conta o tempo de sossego com gente dentro. De tempos em tempos, um soldado de folga faz mais uma peça, no máximo de 3 a 10 conforme o comprimento. O plano é sorteado por vala.
- A alcova é cavada de verdade: vira parte da vala e protege. As outras peças são desmanchadas por explosões, fogo ou escavação por cima.
- `nook` e `level` escolhem onde dormir: cama feita pela tropa, deitado ao comprido se o fundo for plano e estiver livre, ou sentado contra a parede.
- `lib/sim/comodo.ts`: o dormitório e a área de descanso, cavados atrás da vala. O contorno de cada sala (`borda`) sai do lugar em que ela está: cantos redondos, paredes onduladas e um lado mais largo. O corredor chega torto à vala e se abre nela em funil.
- `lib/sim/canto.ts`: os recantos da turma. Com a companhia sossegada, os homens de um trecho juntam as suas coisas em volta de uma mala, de um barril ou de uma manta. De folga, leem, rezam, tomam mate, talham madeira ou jogam cartas ali. Quem perde um amigo finca uma cruz e guarda uma lembrança dele. Desenho em `lib/render/cantos.ts`.
- `lib/render/homes.ts` desenha as peças, uma malha por tipo.
- Cada peça tem resistência (`hp`), fogo (`fire`), carvão (`char`) e ruína (`rot`). Granada que acerta despedaça a peça (`struck`, `smash`); estouro ao lado e metralha a avariam (`hurt`). Tiro amigo passa por cima.
- Pano e madeira pegam fogo por estouro, por brasa ou pelo mato (`light`, `blaze`). O pano se solta primeiro, a armação vira carvão, fica de pé por 45 a 135 segundos e desaba. Quem está dentro sai, e a tropa refaz a peça depois.
- `lib/render/shards.ts` quebra a peça nas suas próprias partes: tábuas e estacas lascadas, trapos, pedras. São no máximo 800 pedaços de cada forma; os mais antigos dão lugar aos novos.
