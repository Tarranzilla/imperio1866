# Estudo: sombras

Dezembro de 2026. O estudo mede as sombras do jogo como estão, aponta os defeitos e testa as correções num protótipo ligado por cima da batalha. **As correções principais já estão no jogo,** desde 23 de dezembro. As seções 1 a 6 guardam o estudo como foi feito: nelas, "hoje" é o jogo antes da mudança.

![Fim de tarde na trincheira. Hoje o parapeito não projeta sombra no chão; no protótipo, projeta.](/referencia/luz/trincheira.webp)

## Resumo

| Defeito | Causa | Correção testada | Custo |
|---|---|---|---|
| A sombra acaba a poucos metros da câmera baixa | Um só mapa, com 26 m de alcance quando se olha de perto | Segundo mapa, do campo inteiro, refeito só de vez em quando | Não apareceu nas medições; 1 ms no quadro em que é refeito |
| Trincheira e barranco não projetam sombra | O chão só recebe sombra | O chão também projeta, pelas faces de trás | Não apareceu nas medições |
| Borda igual para o chapéu e para a copa da árvore | Desfoque fixo, medido em pontos do mapa | Borda que alarga com a distância de quem tapa a luz | Até 0,5 ms |
| Memória demais no Alto | Mapa de 6144 × 6144 | Mapa de 4096 perto e de 2048 longe | Libera cerca de 134 MB |

## O que entrou no jogo

![Dentro da trincheira às 16h20. O fundo da vala, antes aceso, agora fica na sombra do parapeito.](/referencia/luz/vala.webp)

- **Dois mapas.** O de perto segue a câmera. O de longe cobre o campo inteiro, só com o que não anda, e é refeito quando o sol gira cerca de um terço de grau, quando a terra muda ou quando uma árvore cai ou queima.
- **Chão que projeta,** nos três níveis.
- **Borda variável** no Médio e no Alto. O Baixo continua com a sombra dura.
- **Memória menor,** nos tamanhos da seção 6.
- **Alcance maior de perto.** O mapa de perto cobre ao menos 45 m para cada lado, em vez de 26, e avança para onde a câmera olha.
- **Baixo mais leve.** Com a câmera parada, o mapa de perto é refeito em quadros alternados.
- **Árvore fora da tela** continua fazendo sombra se a sombra entra no quadro.

O capim escuro tinha outra causa, e não a que o estudo supunha. O brilho do sol através da folha usa a última luz calculada, e a luz de força zero do mapa distante tinha tomado esse lugar. Bastou calculá-la antes do sol.

Tempo de cada quadro com as sombras novas e as economias do [estudo de shaders](/referencia/shaders), em milissegundos, às 16h20, na mesma placa:

| Nível e vista | Antes | Agora | Diferença |
|---|---|---|---|
| Baixo, comum | 3,7 | 3,5 | −6% |
| Baixo, mata | 5,2 | 4,3 | −16% |
| Médio, comum | 6,5 | 5,8 | −11% |
| Médio, mata | 9,0 | 7,2 | −20% |
| Alto, comum | 9,0 | 7,7 | −15% |
| Alto, mata | 14,7 | 10,5 | −29% |
| Alto, comum, tela 4× | 14,8 | 10,6 | −29% |
| Alto, mata, tela 4× | 26,7 | 16,7 | −37% |

Numa partida em 4×, com a mata em chamas, o mapa distante foi refeito cerca de duas vezes por segundo. O quadro em que isso acontece levou 1,2 ms a mais.

Ainda não entraram: vento na sombra das folhas, raiz do capim escurecida e sombra do fogo. Soldados muito além do foco da câmera também seguem sem sombra, porque o mapa de longe só guarda o que está parado.

## 1. Como funciona hoje

O sol, ou a lua, é a única luz que faz sombra. A cada quadro, o jogo desenha a cena vista do sol e guarda a distância de cada ponto: é o mapa de sombra. Depois, cada ponto da tela pergunta ao mapa se há algo entre ele e o sol.

| Nível | Mapa | Memória, calculada | Desfoque |
|---|---|---|---|
| Baixo | 3072 × 3072 | 75 MB | 1 ponto do mapa |
| Médio | 4096 × 4096 | 134 MB | 3 pontos |
| Alto | 6144 × 6144 | 302 MB | 3 pontos |

A memória é alta porque o Three.js reserva uma imagem colorida junto da profundidade, mesmo sem usá-la.

O mapa cobre um quadrado em volta do ponto para onde a câmera olha. O alcance acompanha o zoom: 26 m para cada lado de perto, 90 m na vista comum e até 270 m no alto. Com isso, o tamanho de um ponto do mapa no chão muda bastante:

| Vista, no Alto | Alcance | Um ponto do mapa | Largura do desfoque |
|---|---|---|---|
| Perto, a 24 m | 26 m | 0,8 cm | 2,5 cm |
| Comum, a 95 m | 90 m | 2,9 cm | 9 cm |
| Alta, a 240 m | 228 m | 7,4 cm | 22 cm |

## 2. Os defeitos

### A sombra acaba antes da paisagem

Com a câmera baixa, tudo o que está além de 26 m do foco fica sem sombra. A mata do fundo acende como se não houvesse copa em cima, e o corte aparece como uma faixa clara no chão. É o defeito mais visível, e piora com o sol baixo.

![Dentro da mata, às 16h20. Repare no alto à direita: o chão distante, hoje aceso, fica na sombra das árvores.](/referencia/luz/clareira.webp)

### O terreno não projeta sombra

O chão foi deixado de fora para evitar manchas de autossombra. O preço é que o parapeito, a vala, as crateras e a lombada não escurecem o que está atrás deles. O lado oposto ao sol escurece, mas a sombra não se estende.

### A borda é sempre igual

O sol não é um ponto: visto da Terra, tem cerca de meio grau. Por isso a borda da sombra alarga cerca de 1 cm a cada metro entre quem tapa a luz e o chão. Com o sol a 30°, a sombra do chapéu tem uns 3 cm de borda e a de uma copa a 8 m de altura, uns 15 cm. O pé do soldado, encostado no chão, quase não tem borda.

Hoje o desfoque depende do zoom, e não da altura. De perto, a copa fica dura demais; de longe, o pé fica borrado demais.

### Defeitos menores

- **O fogo não faz sombra.** À noite, a luz de um incêndio atravessa troncos e homens.
- **As folhas balançam, a sombra delas não.** O vento entra no desenho da árvore, mas não no mapa.
- **O capim não projeta sombra.** De perto, os tufos parecem pousados no chão.
- **O modo suave não existe mais.** O jogo pede `PCFSoftShadowMap`, que esta versão do Three.js troca por `PCFShadowMap`. O pedido pode sair do código.

## 3. O que foi medido

Máquina de teste: placa GeForce RTX 5060 Ti, nível Alto, personagens novos, jogo congelado, mediana de 9 quadros. É uma placa forte, então os números servem para comparar uma opção com outra, não para prever um computador simples. Por isso cada vista foi medida também com quatro vezes mais pontos na tela, o que carrega mais a placa.

### Quanto custa cada parte, em milissegundos por quadro

| | Vista comum | Perto | Mata |
|---|---|---|---|
| Quadro inteiro | 8,9 | 10,4 | 11,8 |
| Refazer o mapa de sombra | 0,7 | 0,2 | 1,8 |

Refazer o mapa redesenha de 0,3 a 1,3 milhão de triângulos. Consultá-lo em cada ponto da tela custou 1,4 ms na mata.

### Quanto muda com as correções

| Variante | Comum | Mata | Comum, tela 4× | Mata, tela 4× |
|---|---|---|---|---|
| Hoje | 8,6 | 13,8 | 14,8 | 25,4 |
| Só o chão projetando | 8,6 | 13,8 | 14,9 | 25,2 |
| Só a borda variável | 8,6 | 14,1 | 15,1 | 25,9 |
| Só pular luzes apagadas | 7,7 | 11,4 | 13,2 | 20,5 |
| Mapa distante e luzes apagadas | 7,7 | 11,5 | 13,3 | 20,9 |
| **Tudo junto** | **8,6** | **13,3** | **13,9** | **23,1** |

As sombras novas custam até 2,6 ms, e a economia nas luzes paga a conta. Essa economia está explicada no estudo de shaders.

### Tamanho do mapa

| Mapa | Comum | Mata |
|---|---|---|
| 6144 | 8,3 | 13,7 |
| 4096 | 8,8 | 13,7 |
| 3072 | 8,8 | 12,4 |
| 2048 | 8,6 | 11,9 |

A diferença na vista comum está dentro da margem de erro, de uns 0,5 ms. O tamanho pesa pouco no tempo desta placa e muito na memória. Num computador com vídeo integrado, que divide a memória com o resto do sistema, os 302 MB do Alto podem ser o maior problema.

## 4. As correções testadas

### Mapa distante guardado

Uma segunda luz, de força zero, existe só para ter um mapa: 2048 × 2048, cobrindo o campo todo, com 32 cm por ponto. Perto da borda do primeiro mapa, o shader passa de um para o outro aos poucos.

O segredo do custo é não refazê-lo a cada quadro. Árvores, carroças e parapeitos não andam, e o sol anda devagar. Basta refazer quando o sol tiver girado um pouco, quando cair uma árvore ou quando mudar o terreno. Cada vez custa cerca de 1 ms.

É a mesma ideia das [sombras em cascata](https://learn.microsoft.com/en-us/windows/win32/dxtecharts/common-techniques-to-improve-shadow-depth-maps), mas com a cascata de longe guardada. O Three.js traz uma versão pronta, `SunLight`, com duas cascatas. Ela segue a câmera e refaz as duas a cada quadro, por isso a solução própria serve melhor a este campo de tamanho fixo.

### Chão que projeta pelas faces de trás

Desenhar no mapa só as faces do terreno viradas para longe do sol evita as manchas de autossombra. A superfície iluminada nunca é comparada com ela mesma.

No protótipo, parte do capim ao sol ficou mais escura do que deveria. A causa e a correção estão em "O que entrou no jogo".

### Borda que alarga com a distância

A técnica conhecida é a [PCSS, da NVIDIA](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf): procurar quem tapa a luz, estimar a largura da borda e só então desfocar. Ela precisa ler a distância guardada no mapa, e o Three.js só permite comparar com ela.

O protótipo contorna isso fazendo perguntas: há algo a mais de 1,2 m? A mais de 5 m? A mais de 14 m? Três comparações bastam para estimar a distância. São quatro consultas para descobrir se o ponto está em pleno sol, o que resolve a maior parte da tela, e mais doze onde há sombra.

![Sombras de soldados às 16h20. No protótipo, a sombra é firme junto ao pé e perde nitidez na ponta.](/referencia/luz/penumbra.webp)

## 5. O que foi avaliado e deixado para depois

| Técnica | O que daria | Por que não agora |
|---|---|---|
| [Sombra de contato na tela](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@12.1/manual/Override-Contact-Shadows.html) | Botões, correias e dedos com sombra própria | Trabalha ponto a ponto na tela. A Unity cita de 0,5 a 1,3 ms no PS4. O sombreado de cantos já cobre parte disso |
| Sombra do fogo | Troncos e homens recortados contra o incêndio | Cada fogo pede seis desenhos da cena. Viável só para o mais próximo e só no Alto. Não foi testada |
| Mapa por variância | Desfoque largo e barato | Deixa vazar luz onde há muitas camadas, e a mata é exatamente isso |
| Sombra do capim | Tufos assentados no chão | São dezenas de milhares de tufos. Escurecer a raiz do tufo no próprio shader dá quase o mesmo resultado de graça |

## 6. Plano proposto

1. **Alcance e terreno.** Mapa distante guardado, chão que projeta e ajuste do capim. É a mudança que mais aparece.
2. **Borda variável.** No Médio e no Alto. O Baixo continua com a sombra dura, que é mais leve.
3. **Memória.** Novos tamanhos, conforme a tabela abaixo.
4. **Baixo mais leve.** Refazer o mapa de perto em quadros alternados quando a câmera estiver parada.
5. **Detalhes.** Vento na sombra das folhas e raiz do capim escurecida. A sombra do fogo entra só depois de um teste próprio.

| Nível | Perto | Longe | Memória hoje | Memória depois |
|---|---|---|---|---|
| Baixo | 2048 | 1024 | 75 MB | 42 MB |
| Médio | 3072 | 2048 | 134 MB | 109 MB |
| Alto | 4096 | 2048 | 302 MB | 168 MB |

## Limites deste estudo

- Os testes foram feitos num só computador, com placa forte.
- O pacote foi medido com o mapa de perto ainda em 6144. Os tamanhos menores foram medidos em separado.
- A memória foi calculada pelo formato das imagens, não lida da placa.

O código do jogo está em `lib/render/sombras.ts`. O protótipo e o medidor estão em `estudos/luz/`.

## Fontes

- [Técnicas para melhorar mapas de sombra, Microsoft](https://learn.microsoft.com/en-us/windows/win32/dxtecharts/common-techniques-to-improve-shadow-depth-maps)
- [Uma amostra de técnicas de sombra, Matt Pettineo](https://therealmjp.github.io/posts/shadow-maps)
- [Percentage-Closer Soft Shadows, NVIDIA](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf)
- [Sombras de contato, Unity](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@12.1/manual/Override-Contact-Shadows.html)
- Código do Three.js r187: `WebGLShadowMap.js`, `shadowmap_pars_fragment.glsl.js` e `SunLightShadow.js`
