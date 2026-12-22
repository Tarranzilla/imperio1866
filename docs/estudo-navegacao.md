# Estudo: navegação, movimento, abrigo e ataque

Dezembro de 2026. Base: commit `904a93b`. Medições com `node scripts/nav-probe.mts 16`: 16 ordens de marcha sorteadas para uma companhia brasileira sozinha no campo, sem inimigo, de 50 a 220 m.

## 1. Como funciona hoje

O movimento tem quatro camadas. Cada uma decide algo diferente, e boa parte da estranheza vem da passagem de uma para outra.

| Camada | Onde | O que faz |
|---|---|---|
| Ordem | `order()`, `march()` | Escolhe o modo da companhia: **corredor** (passar por dentro de uma trincheira, `corridor()` + `ter.route()`), **direto** (`goDirect()`: cada homem vai reto até a sua vaga, se o destino está a menos de 75 m e a linha do centro não cruza brejo) ou **coluna** (segue um campo de fluxo, `ter.flow()`). |
| Guia | `guide()` | Um ponto invisível (`c.gx, c.gz`) anda pelo campo de fluxo olhando 3 casas (12 m) à frente, puxado para dentro das valas (`ter.pull`). Gira no máximo 1,3 rad/s. A 45 m do destino desdobra a coluna e passa para o modo direto. |
| Vagas | `layout()`, `slot()` | Em coluna, cada homem ocupa um ponto da trilha deixada pelo guia, a cada 1,15 m (fila indiana). Em linha ou atiradores, a vaga é um deslocamento em relação ao guia, distribuída pela ordem lateral dos homens. |
| Soldado | `walk()`, `soldier()` | Anda reto até `gx, gz`, com repulsão dos vizinhos a menos de 1 m e desvio de um passo quando bate em obstáculo sólido. Para totalmente ao chegar (menos de 18 cm). Parado, vira para o rumo da companhia ou para o inimigo. |

Outros:
- **Padioleiros, carregadores, entregadores, artilheiros e quem volta do hospital** usam `via()`. É uma rota que só conhece trincheiras: fora delas é uma linha reta, refeita a cada 1 a 1,5 s.
- **Feridos que rastejam** e **macas** seguem um campo de fluxo até o hospital (`Medics.home`).

O campo de fluxo é um Dijkstra numa grade de 4 m (130 × 100 casas, 8 vizinhos). O custo de cada casa vem de:
- velocidade do terreno, declive e fogo (`buildNav`);
- valas prontas, que custam menos da metade;
- a faixa diante dos canos das próprias trincheiras;
- só no modo furtivo, a vista do inimigo: um teste de linha de visão por casa, para até 5 companhias inimigas;
- só para a cavalaria, o mapa `shy`: valas e infantaria amiga parada.

## 2. O que as medições mostram

| Medida | Mediana | Pior 10% | O que seria natural |
|---|---|---|---|
| Caminho da guia ÷ linha reta | 1,02 | 1,18 | até 1,1 sem obstáculo |
| Caminho de cada homem ÷ reta | 1,02 | 1,40 | até 1,15 |
| **Giro da guia, graus por 100 m** | **88** | **165** | menos de 25 |
| **Giro do homem em coluna, graus por 100 m** | **339** | **687** | menos de 60 |
| Giro do homem no modo direto | 48 | 112 | menos de 40 |
| **Pares de homens cujos trajetos se cruzam** | **34%** | **55%** | menos de 5% |
| Homens parados com a companhia andando | 5% | 7% | menos de 2% |
| Tempo ÷ tempo ideal | 0,94 | 1,20 | perto de 1 |

As distâncias estão boas. O problema não é a rota ser longa: é ela ser **nervosa**.
- **A guia anda em degraus.** Ela gira quase 90° a cada 100 m num campo aberto.
- **O soldado em coluna gira o corpo 3 a 4 voltas completas a cada 100 m.** É o efeito "aos trancos" mais visível.
- **Um terço dos homens atravessa o caminho de outro** entre a saída e a chegada. A formação embaralha.

## 3. Problemas e causas, do mais visível ao menos

### P1. A coluna anda aos trancos
Causa, em `slot()` e `walk()`:
- O alvo de cada homem é um ponto da trilha que pula de 50 em 50 cm. O homem chega (menos de 18 cm), zera a velocidade e para.
- Parado, `soldier()` o vira para `c.h`, o rumo da guia, que oscila. No passo seguinte o ponto pulou e ele volta a andar, virando para a trilha.
- A velocidade é `1,8 + atraso × 0,25`, sem casar com a da guia. Quem está perto acelera, chega, para e espera.

### P2. A guia anda em degraus
Causa, em `guide()`:
- A grade tem 4 m e 8 direções, então o caminho só pode ter ângulos de 45°.
- A guia mira só 3 casas à frente, por isso segue cada degrau.
- `ter.pull` ainda a desvia para valas a menos de 2,8 m.

### P3. Os homens trocam de lado
Causa, em `layout()`:
- Ao desdobrar, as vagas são distribuídas pela ordem lateral em relação ao rumo final (`c.h = order.face`), não ao rumo de marcha.
- Se a ordem tem frente diferente da direção de chegada, ou a coluna chega torta, quem estava à direita pode ir para a esquerda.
- Não há atribuição por distância. Cada homem vai reto para a sua vaga, cruzando com os outros.

### P4. A companhia muda de ideia no caminho
Causa, em `guide()`:
- A cada metro, já a menos de 45 m, a guia testa `straight()` e pode trocar a coluna pelo modo direto.
- A fila indiana de 55 m se desdobra de uma vez, e cada homem corta em diagonal até a vaga.
- O resultado é um "leque" que parece desordem.

### P5. No modo direto ninguém olha o chão do seu próprio caminho
Causa, em `straight()` e `walk()`:
- Só a linha do centro da companhia é testada (brejo, mata), a cada 4 m.
- Cada homem vai em linha reta. Se a sua reta cruza um capão, um charco ou uma vala, ele entra.
- O desvio de obstáculo sólido é de um passo, para um lado fixo pela semente.

### P6. O caminho ignora a tropa amiga
Causa: o fluxo não tem custo para outras companhias (só a cavalaria usa `shy`).
- Colunas atravessam linhas paradas e se cruzam com outras colunas.
- A única defesa é a repulsão a menos de 1 m, que vira empurra-empurra.

### P7. O fluxo furtivo é caro e raro
Causa: com ameaças, `flow()` faz até 5 testes de linha de visão por casa (65 mil raios) num único passo da simulação. Isso dá uma travadinha.
- Por isso só é usado em marchas furtivas (flanco, via).
- No **ataque** comum a aproximação vai pelo caminho mais curto, mesmo a descoberto, até o contato.

### P8. Os lanços do ataque vão em linha reta
Causa, no caso `attack`:
- Cada lanço empurra a guia 13 m para a frente no rumo `c.h`, sem olhar o terreno.
- A seção pode ser jogada num brejo ou num descampado quando há uma crista ou um capão 10 m ao lado.
- Lá, cada homem procura abrigo num raio de 9 m.

### P9. O abrigo é sorteado e muda com frequência
Causa, em `findCover()`. O homem testa:
- 8 pontos ao acaso;
- os objetos próximos (tronco, cupim, carroça);
- pontos de trincheira.

E ainda:
- Escolhe pela exposição às duas companhias inimigas mais próximas.
- Refaz a busca a cada 2,5 a 6 s, e mais depressa sob fogo.
- Cada homem refaz os mesmos testes de visão que o vizinho.

Com o sorteio, dois homens lado a lado escolhem coisas diferentes e trocam de abrigo sem necessidade. O resultado é um vaivém sob fogo.

### P10. A multidão não se antecipa
Causa: a repulsão só age quando já há contato (menos de 1 m) e não considera para onde o outro vai. Em cruzamentos e na entrada de valas, os homens se empurram e param (5% parados).

## 4. Por tipo de unidade

| Unidade | Como anda hoje | Pior defeito |
|---|---|---|
| Infantaria de linha | Coluna, depois direto; ataque em lanços | P1, P3, P8 |
| Engenheiros | Como a infantaria; vão às obras pela vaga da vala | P5 (cortam pelo brejo até a obra) |
| Cavalaria | Fluxo com `shy`, montaria com inércia (`gait`) | P2 a galope fica muito visível; giro lento contra a guia que vira rápido |
| Artilheiros | `via()` até o paiol e a peça | Linha reta fora das valas: atravessam charco e mato |
| Padioleiros e macas | Fluxo até o hospital (`lead`) | Bom caminho; degraus de P2 |
| Carregadores e entregadores | `Supply.follow` (fluxo) longe, `via()` perto | Troca de método a 30 m dá um "tranco" |
| Feridos rastejando | Fluxo até o hospital, 2 casas à frente | Natural pela lentidão |
| Banda | Como a infantaria, sem corredor de vala | P1 |
| Prisioneiros | Fluxo até o cercado | Bom |

## 5. Propostas

### Fase 1: andar natural (maior ganho visível, custo baixo)
1. **Suavizar o caminho da guia** (contra P2). Seguir o fluxo até 10 a 15 casas à frente e mirar na casa mais distante que ainda se vê em linha reta com custo parecido (teste de linha na grade `navCost`). É o "puxar o barbante". Meta: giro da guia abaixo de 25°/100m.
2. **Seguidor de trilha de verdade** (contra P1).
   - Cada homem mira um ponto um pouco à frente da sua vaga na trilha (a "cenoura").
   - A velocidade se casa com a da guia, com correção suave pelo atraso.
   - Enquanto a companhia anda ele nunca para, e o corpo vira para onde ele anda.
   - Meta: giro em coluna abaixo de 60°/100m.
3. **Coluna por dois ou por quatro** em vez de fila indiana: a coluna fica com metade ou um quarto do comprimento. Era a marcha da época.
4. **Vagas por proximidade, sem cruzar** (contra P3). Ao desdobrar, distribuir as vagas pela ordem que os homens já têm em relação ao rumo de chegada; se a frente final for outra, girar a formação inteira.
   - Com até 48 homens, uma atribuição gulosa por distância, seguida de trocas que desfazem cruzamentos, custa pouco.
   - Meta: menos de 5% de pares cruzando.
5. **Desdobrar em leque ordenado** (contra P4). A cabeça da coluna para no ponto e os seguintes abrem para os lados em ordem, à medida que chegam. Nada de todos de uma vez.

### Fase 2: escolher bem o caminho
6. **Custo de tropa amiga no fluxo** (contra P6), como o `shy` da cavalaria, mais leve para a infantaria. Colunas contornam linhas paradas.
7. **Rotas individuais curtas no modo direto** (contra P5). Testar o chão da reta de cada homem; se ela cruza água, mata ou vala, usar alguns passos do fluxo da companhia.
8. **`via()` com fluxo** para artilheiros e carregadores. Reaproveitar os fluxos que já existem (paiol, caixas, hospital) em vez de linha reta.
9. **Fluxo com ameaça para todo ataque, sem travar** (contra P7):
   - fazer o mapa de exposição uma vez por segundo, por lado, numa grade grossa (8 m);
   - repartir o cálculo em vários passos, como os `jobs` de `buildNav`;
   - assim a aproximação aproveita cristas e matas.

### Fase 3: combate mais esperto
10. **Lanço para o próximo abrigo** (contra P8). Antes de cada lanço, avaliar 5 a 7 pontos à frente (de 8 a 20 m), em leque, pela exposição, pelo terreno e pela distância ao objetivo. A seção vai para o melhor e a outra cobre.
11. **Mapa de abrigo da companhia** (contra P9). Uma vez por segundo, a companhia avalia uma grade local de 1 m em volta do seu setor contra os inimigos conhecidos. Cada homem escolhe nesse mapa, com reserva de lugar e histerese: só troca de abrigo por um bem melhor.
    - Menos testes de visão e escolhas coerentes entre vizinhos.
12. **Evitação com antecipação** (contra P10). Repulsão que considera a velocidade do outro (velocity obstacles simplificado), com preferência de lado (todos desviam pela direita) e prioridade para quem está em formação.

### Ordem sugerida e esforço

| Item | Esforço | Efeito na tela |
|---|---|---|
| 1, 2 | 1 dia | Muito grande: some o ziguezague |
| 3, 4, 5 | 1 dia | Grande: formação ordenada, sem embaralhar |
| 6, 7, 8 | 1 a 2 dias | Médio: ninguém atravessa brejo ou outra tropa |
| 9, 10 | 2 dias | Grande no combate: aproximações e lanços inteligentes |
| 11, 12 | 2 dias | Médio: abrigo estável e menos empurra-empurra |

## 6. Como medir

`node scripts/nav-probe.mts [n]` sorteia `n` marchas e imprime, por marcha e no resumo:
- `guia` e `homem`: caminho ÷ linha reta;
- `giroGuia`, `giroHomem`, `giroColuna` e `giroDireto`: graus por 100 m;
- `cruz`: pares que se cruzam;
- `parado`: fração parada com a companhia em marcha;
- `molhado`: fração de passos na água;
- `trocas`: mudanças de modo;
- `tempo`: tempo ÷ tempo ideal.

A cada fase, rodar antes e depois, junto com os 13 testes e o balanço (`scripts/sim.mts`).

Ainda falta medir o ataque e o abrigo. Neste estudo eles foram analisados só pelo código: a próxima ferramenta é um cenário de ataque contra uma posição, que mede o tempo exposto na aproximação e quantas trocas de abrigo cada homem faz por minuto.

## 7. Resultado da Fase 1

Feito:
- guia com caminho suavizado (`ahead`);
- coluna por quatro (a cavalo, por dois) que pisa na trilha da guia (`along`);
- seguidor que mira à frente da vaga, pelo caminho, e acerta o passo com a guia;
- quem está adiante da vaga espera em vez de voltar;
- fila indiana ordenada pela trilha (`behind`);
- vagas pela menor caminhada, sem cruzamento (`lib/sim/assign.ts`);
- a coluna se desdobra no lugar quando a cabeça chega;
- histerese maior para quem já está assentado num abrigo.

| Medida | Antes | Depois |
|---|---|---|
| Giro da guia (°/100 m, mediana) | 88 | 17 |
| Giro do homem em coluna (°/100 m), já formada | 339 | 13 a 27 |
| Giro do homem em fila indiana (°/100 m) | ~4000 | ~650 |
| Pares que se cruzam no trajeto todo | 34% | 17% |
| Pares que se cruzam ao desdobrar | — | 4% |
| Pior 10%: caminho do homem ÷ reta | 1,40 | 1,13 |
| Pior 10%: tempo ÷ ideal | 1,20 | 1,14 |

A cavalaria mantém o passo e a ordem de fileira antigos, para a carga não perder força. Os 13 testes passam. Balanço: Brasil 20 × Paraguai 12 (antes 19 × 13).
