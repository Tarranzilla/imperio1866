# Estudo: rosto dos soldados

Dezembro de 2026. O estudo procura por que os olhos dos soldados não aparecem, mede cada causa e testa a correção num protótipo ligado por cima da batalha. **A correção já está no jogo,** nos personagens novos; a última seção conta o que mudou em relação ao protótipo. Nas seções 1 a 5, "hoje" é o jogo de antes da correção. As fotos usam o gráfico Alto e os personagens novos.

![Em cima, o jogo antes da correção. Embaixo, os mesmos quatro homens com o protótipo, na mesma luz e no mesmo lugar.](/referencia/rosto/antes-depois.webp)

## Resumo

| Causa | O que acontece | Correção testada | Peso no resultado |
|---|---|---|---|
| Malha grossa demais para o olho | O olho aberto tem cerca de 9 mm de altura; a menor célula da malha tem 11 mm | Desenhar olho, sobrancelha e boca no shader, ponto a ponto | Grande |
| Lascas escuras em volta dos olhos e da boca | A redução da malha separa os pontos por cor, e as emendas viram buracos | Rosto liso, com células menores e sem separar por cor | Grande |
| Câmera longe do rosto | A roda do mouse para a 9 m; ali o olho tem 4 pontos de largura e 1 de altura | Deixar chegar a 4 m | Grande no jogo comum |
| Rosto na sombra do boné | A aba escurece os olhos | Pele com 35% mais luz do céu | Pequeno |

O custo do desenho não apareceu na medição.

## 1. A malha não tem espaço para o olho

O personagem completo, visto na página [Soldados](/referencia/soldados), tem olhos com íris, pupila e pálpebra. Para caber centenas de homens na tela, o jogo usa versões reduzidas dele: junta todos os pontos que caem na mesma célula. No nível mais fino, a célula da cabeça mede 11 mm. O olho aberto mede 28 por 9 mm.

| Fuzileiro | Faces nos dois olhos |
|---|---|
| Personagem completo | 12.032 |
| Jogo, de perto, só no Alto | 448 |
| Jogo, segundo nível | 226 |
| Jogo, terceiro nível | 144 |
| Jogo, quarto nível | 70 |
| Jogo, de longe | 0 |

A cor também fica guardada só nos pontos da malha. Com tão poucos, a pupila, a íris e o branco se misturam numa mancha.

## 2. As lascas escuras

Para não borrar as cores, a redução nunca junta pontos de cores diferentes. Isso funciona bem na farda. No rosto, onde a cor muda a cada milímetro, a mesma célula guarda vários pontos quase no mesmo lugar, e as faces entre eles se dobram ou viram do avesso. O que se vê são riscos pretos na pálpebra, na sobrancelha e no bigode. A faixa vermelha do boné tem o mesmo defeito.

![Da esquerda para a direita: hoje; só com os traços desenhados; com os traços e a malha lisa. Os traços trazem o olhar, e a malha lisa tira as lascas.](/referencia/rosto/partes.webp)

## 3. A distância

![O mesmo homem a 2,5, 5, 9 e 16 m, ampliado para o rosto ficar do mesmo tamanho. Em cima, hoje; embaixo, o protótipo.](/referencia/rosto/distancias.webp)

Tamanho do olho aberto na tela, com janela de 900 pontos de altura:

| Distância | Largura | Altura |
|---|---|---|
| 1,6 m | 23 pontos | 7 pontos |
| 4 m | 9 pontos | 3 pontos |
| 9 m, o mais perto que se chega hoje | 4 pontos | 1 ponto |
| 16 m | 2 pontos | menos de 1 |

A 9 m o protótipo dá um rosto mais limpo, com sobrancelha e a sombra dos olhos no lugar. O branco e a íris só se distinguem bem a partir de uns 5 m. Por isso a correção do rosto rende pouco sem um zoom mais próximo.

![Em cima, o zoom máximo de hoje, 9 m. Embaixo, 4 m. À esquerda o jogo como está e à direita o protótipo.](/referencia/rosto/zoom.webp)

## 4. A luz

Clarear só a pele quase não mudou nada nos testes: o olho continuou sendo uma mancha, só que mais clara. O reforço ajuda depois que o olho existe, principalmente na pele escura e sob a aba. Um valor maior que 35% deixaria o rosto com cara de iluminado por dentro.

## 5. Quanto custa

| Vista, no Alto | Hoje | Protótipo completo |
|---|---|---|
| Rosto enchendo a tela | 8,9 a 9,9 ms | 9,0 a 9,6 ms |
| Companhia a 30 m | 8,8 a 11,7 ms | 8,6 a 9,5 ms |

São quatro séries de cada lado, em ordem alternada; um pico isolado de 15,2 ms, do jogo de hoje, ficou de fora. A diferença é menor que a variação entre as séries, então não dá para dizer que o rosto novo custe algo. Na companhia a 30 m, só quatro figuras estavam com a malha lisa; os traços valiam para todas.

A malha lisa muda pouco o tamanho dos personagens:

| Fuzileiro | Hoje | Protótipo |
|---|---|---|
| Faces de perto, só no Alto | 48.088 | 56.444 |
| Faces no segundo nível | 21.414 | 23.633 |
| Faces no terceiro nível | 6.896 | 6.436 |
| Faces no quarto nível | 3.544 | 3.216 |
| Arquivo de perto | 450 KB | 554 KB |
| Arquivo dos outros níveis | 337 KB | 381 KB |

## 6. O que entrou no jogo

![Quatro homens no jogo, no zoom máximo de agora, 4 m.](/referencia/rosto/no-jogo.webp)

- **Traços desenhados no shader.** Olhos, pálpebras, cílios, sobrancelhas, boca e narinas, nos três níveis gráficos e em todas as distâncias.
- **Malha lisa do rosto** nas 25 figuras, com o boné mais inteiro em todas as distâncias. O gerador também tira o cabelo escondido sob a pele, as faces viradas do avesso e os pontos que nenhuma face usa. Por isso sumiram os pontinhos escuros do protótipo. Somando todas as figuras, os arquivos cresceram 7%, de 19,5 para 20,9 MB.
- **Vida no olhar.** Os soldados piscam, olham para o alvo ou para o que têm nas mãos, fecham o olho esquerdo na mira e os dois ao dormir. O ferido fica de olhos semicerrados. O morto fica de olhos fechados ou entreabertos.
- **Rostos menos iguais.** O tom da íris, a grossura da sobrancelha e a inclinação do olho mudam de homem para homem.
- **Zoom até 4 m.** A roda do mouse vai ao homem sob o cursor, e a câmera desce para a altura do rosto. Quem fica colado à câmera some, para não tapar a vista. Clicar no rosto ou no peito escolhe o homem, e a ordem de ataque também vale sobre o rosto do inimigo.
- **Sombra dos cantos.** A 4 m, a oclusão de ambiente do Médio e do Alto manchava de preto o chão atrás das pernas. De perto ela agora age num raio menor.

| Fuzileiro | Antes | Agora |
|---|---|---|
| Faces de perto, só no Alto | 48.088 | 50.850 |
| Faces no segundo nível | 21.414 | 24.467 |
| Faces no terceiro nível | 6.896 | 7.020 |
| Faces no quarto nível | 3.544 | 3.292 |
| Arquivo de perto | 450 KB | 495 KB |
| Arquivo dos outros níveis | 337 KB | 339 KB |

Desenhar os traços não teve custo mensurável. Com e sem eles, em três séries alternadas de cada, a tela levou de 12,3 a 12,9 ms no Alto, de 11,9 a 12,3 no Médio e de 9,7 a 11,7 no Baixo.

## Limites

- A posição dos olhos é a mesma em todas as figuras; só os traços variam.
- Os personagens originais não mudaram.
- O bigode fino ainda fica irregular a média distância, e quase some de longe.
- Quem fica colado à câmera some junto com a própria sombra. Só se nota com o sol muito baixo.
- As medidas de tempo vêm de um só computador, com placa forte.

O protótipo do estudo ficou em `estudos/rosto/prototipo.js`, como registro. No jogo, os traços estão em `lib/render/corpos.ts` (`ROSTO`), o olhar em `lib/render/soldiers.ts` (`olhar`) e a malha lisa em `scripts/assar-homens.mjs`. O estudo se baseou só no código e nas medições do próprio jogo.
