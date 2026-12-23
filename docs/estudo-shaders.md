# Estudo: shaders

Dezembro de 2026. Shader é o pequeno programa que a placa de vídeo roda para cada ponto da tela: é ele que faz a terra parecer terra e a água parecer água. Este estudo mede quanto cada um pesa, testa três mudanças e lista o que vale fazer depois. **As duas economias já estão no jogo,** desde 23 de dezembro: pular luzes apagadas e calcular o sombreado de cantos na metade da resolução. A neblina e as ideias da seção 5 ainda não. No texto, "hoje" é o jogo antes da mudança; os tempos novos estão no [estudo de sombras](/referencia/sombras).

![Amanhecer no rio, às 6h54. À direita, a neblina que assenta na baixada, testada no protótipo.](/referencia/luz/neblina.webp)

## Resumo

Com a tela carregada, dois ajustes deixam o quadro bem mais rápido sem mudança visível na imagem:

| Mudança | Comum, tela 4× | Mata, tela 4× | O que muda na imagem |
|---|---|---|---|
| Hoje | 14,8 a 15,3 ms | 25,4 ms | |
| Pular as luzes de fogo apagadas | 13,2 ms | 20,5 ms | Nada |
| Sombreado de cantos na metade da resolução | 10,9 ms | 18,3 ms | Quase nada |

As duas foram medidas em separado. Somadas às sombras novas do [estudo de sombras](/referencia/sombras), o quadro caiu entre 15% e 31% com a tela carregada.

## 1. O que existe hoje

Uma batalha recém-aberta no nível Alto tem 50 materiais e 59 programas de shader.

| Onde | O que o shader faz |
|---|---|
| Chão | Mistura capim, terra e lama, com textura que não se repete, marcas de pisada e brasas |
| Água | Cor pela profundidade, ondas, anéis e reflexo do céu; no Alto, também das margens |
| Folhas e capim | Vento, luz que atravessa a folha e transição suave entre níveis de detalhe |
| Corpos novos | Dobra a pele e a farda pelos ossos, na placa de vídeo |
| Fumaça e chamas | Partículas com luz do sol e do céu |
| Céu | Nuvens, sol, lua, estrelas e a sombra das nuvens no campo |
| Acabamento | Sombreado de cantos, brilho, tom de filme e suavização de serrilhado |

Quase todos partem do material padrão do Three.js, com trechos trocados. É uma boa escolha: cada um ganha luz, sombra e neblina sem repetir código.

## 2. Quanto pesa cada parte

Milissegundos economizados ao desligar cada parte, no nível Alto, com uma GeForce RTX 5060 Ti. Diferenças abaixo de 0,3 estão na margem de erro.

| Parte | Comum | Perto | Mata | Mata, tela 4× |
|---|---|---|---|---|
| Chão | 1,6 | 1,8 | 1,5 | 6,0 |
| Sombreado de cantos | 1,1 | 1,5 | 1,1 | 6,8 |
| Árvores | 0,2 | 0,7 | 3,4 | 7,9 |
| Soldados | 1,2 | 1,0 | 0,6 | não medido |
| Capim | 0,7 | 0,6 | 0,1 | não medido |
| Luzes de fogo | não medido | não medido | 0,9 | 2,9 |
| Brilho | 0,4 | 0 | 0 | margem de erro |
| Céu | 0 | 0 | 0 | não medido |
| **Quadro inteiro** | **8,9** | **10,4** | **11,8** | **24,2** |

Dois avisos para ler a tabela:

- Cerca de 4 ms do quadro são trabalho do processador. Nenhum shader muda isso.
- A tela 4× tem 5 milhões de pontos, perto de um monitor 3K. Ela imita, em parte, o aperto de uma placa mais fraca.

## 3. O que foi testado

### Pular as luzes apagadas

O jogo mantém 14 luzes de fogo e 2 de clarão no Alto, sempre ligadas ao shader. Tirar ou pôr uma luz no meio da batalha obrigaria a refazer todos os programas. O problema é que cada ponto da tela faz a conta completa das 16, inclusive das que estão apagadas ou longe demais.

O Three.js já calcula se a luz alcança aquele ponto, mas não usa a resposta. Uma linha resolve:

    if (directLight.visible) { RE_Direct(...); }

| | Hoje | Com o teste |
|---|---|---|
| Vista comum | 8,6 | 7,7 |
| Mata | 13,8 | 11,4 |
| Mata, tela 4× | 25,4 | 20,5 |

A imagem é a mesma, porque só se pula o que somaria zero. No Baixo, com 6 luzes, o ganho ficou na margem de erro.

Se um dia forem precisas centenas de luzes, o caminho é [dividir a tela em blocos](https://research.chalmers.se/en/publication/161725) e dar a cada um só as suas. Com 16, não compensa.

### Sombreado de cantos na metade da resolução

Essa etapa escurece dobras, cantos e o encontro dos pés com o chão. O resultado é borrado por natureza, então calcular um ponto em cada quatro perde pouco.

| | Inteira | Metade | Desligado |
|---|---|---|---|
| Vista comum | 9,4 | 7,6 | 7,2 |
| Mata | 14,3 | 11,1 | 12,0 |
| Vista comum, tela 4× | 15,3 | 10,9 | 9,9 |
| Mata, tela 4× | 25,4 | 18,3 | 17,7 |

![Trincheira ao meio-dia: sombreado calculado inteiro e pela metade.](/referencia/luz/cantos.webp)

A etapa também redesenha 1 milhão de triângulos só para saber a direção das superfícies. Dá para obter isso da profundidade que já existe. É o próximo passo natural, ainda não testado.

### Neblina com sol e com baixada

A neblina atual tem uma cor só e depende apenas da distância. O protótipo acrescenta duas coisas:

- **Baixada:** uma névoa rala que assenta onde o chão é baixo. No estero ela aparece sobre o rio e o brejo e some na lombada. Muda a leitura do terreno ao amanhecer.
- **Sol:** a névoa clareia e esquenta na direção do sol.

Ela usa a hora do dia, então pode ser forte às 6h e sumir às 10h. São poucas contas por ponto, mas o custo não foi medido em separado.

### O pacote inteiro

Sombras novas, luzes apagadas puladas e sombreado pela metade:

| | Hoje | Pacote | Diferença |
|---|---|---|---|
| Comum | 8,9 | 8,2 | −8% |
| Perto | 11,9 | 10,9 | −8% |
| Mata | 11,4 | 10,3 | −10% |
| Do alto | 7,9 | 7,3 | −8% |
| Comum, tela 4× | 13,7 | 9,5 | −31% |
| Perto, tela 4× | 17,5 | 12,0 | −31% |
| Mata, tela 4× | 19,6 | 16,7 | −15% |
| Do alto, tela 4× | 12,1 | 9,6 | −21% |
| Mata em chamas à noite | 12,8 | 12,9 | igual |
| Mata em chamas, tela 4× | 25,0 | 19,0 | −24% |

Cada linha compara as duas versões alternadas, no mesmo instante. Os valores de "hoje" variam de uma tabela para outra porque a placa muda de velocidade sozinha. Compare sempre dentro da mesma tabela.

![Mata em chamas às 21h: hoje e com o pacote inteiro.](/referencia/luz/fogo.webp)

## 4. A espera ao abrir

A primeira troca para o Baixo levou 3,5 s e para o Médio, 5,2 s, com a tela parada. O tempo inclui refazer malhas, mas quando só os shaders mudaram a parada ainda foi de 6,6 a 9,2 s. É tempo de o navegador montar os programas, e num computador simples deve ser bem maior.

O que fazer:

- **Montar em segundo plano.** O Three.js tem `compileAsync`, que espera sem travar a página. O jogo ainda não usa. A [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) também recomenda não consultar o estado de um shader antes de ele ficar pronto.
- **Ir direto ao nível escolhido.** Hoje a batalha nasce no Baixo e depois sobe. Quem joga no Alto paga duas vezes.
- **Menos variantes.** São 50 materiais, e vários só diferem na cor. Juntá-los reduz programas e trocas.

## 5. Ideias para deixar mais bonito

Ainda não testadas. Estão em ordem de efeito esperado pelo custo.

| Ideia | O que se veria | Custo esperado |
|---|---|---|
| Raiz do capim escurecida | Tufos assentados no chão, com volume | Quase nenhum |
| Terra e farda molhadas | Margem escura e brilhante; barra da calça encharcada ao sair do rio | Baixo |
| Pano com brilho de borda | Lã e linho com aspecto de tecido, e não de plástico | Baixo |
| Ar tremendo sobre o fogo | Distorção leve acima das chamas e dos canhões quentes | Baixo, só no Alto |
| Fumaça que encosta no chão | Sem o corte reto onde a fumaça entra na terra | Baixo a médio |
| Raios de sol na mata | Feixes na poeira e na fumaça | Médio, só no Alto |
| Chuva | Poças, lama e chão espelhado | Alto. Mexe também nas regras do jogo |

## 6. Para rodar em qualquer máquina

- **Resolução automática.** Se o quadro passar de um limite, desenhar com menos pontos e ampliar. É a medida que mais ajuda placas fracas, porque quase todo o peso acima cresce com o número de pontos.
- **Precisão menor onde dá.** Celulares fazem contas de meia precisão mais depressa. A MDN avisa que isso pode estragar a imagem, então precisa de teste em aparelho real.
- **Nível Muito baixo.** Sem reflexo, sem segunda leitura de textura no chão e com uma luz só.

## 7. Plano proposto

1. **Economias sem perda:** pular luzes apagadas e sombreado de cantos pela metade. Feito.
2. **Sombras novas,** com a folga que o passo 1 abre. Feito.
3. **Abertura mais rápida:** montar os shaders em segundo plano e nascer no nível certo.
4. **Neblina** com sol e baixada, ligada à hora do dia.
5. **Resolução automática.**
6. **Capim, molhado e pano.** Depois, calor e raios de sol no Alto.

## Limites deste estudo

- Os testes foram feitos num só computador, com placa forte.
- As partes não somam o quadro inteiro, porque algumas se sobrepõem.
- As ideias da seção 5 têm custo estimado, não medido.

O protótipo e o medidor estão em `estudos/luz/`.

## Fontes

- [Boas práticas de WebGL, MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)
- [Clustered Deferred and Forward Shading, Olsson, Billeter e Assarsson](https://research.chalmers.se/en/publication/161725)
- Código do Three.js r187: `lights_fragment_begin.glsl.js`, `lights_pars_begin.glsl.js` e `GTAOPass.js`
