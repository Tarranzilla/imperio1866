# Estudo: inteligência e comunicação de cada soldado

Dezembro de 2026. O estudo responde a um pedido: que cada soldado combine estratégias, repasse mensagens e pedidos, e tenha curiosidade, paciência, coragem e amizades. Ele mostra como os homens decidem hoje, o que a história e outros jogos ensinam, mede um protótipo e propõe um sistema em fases. **As cinco fases já foram construídas:** a seção 11 conta o que entrou, o que mudou em relação à proposta e o que falta. O resto do texto é o estudo como foi escrito, antes da obra: onde ele diz "hoje", leia "antes das fases". O protótipo continua à parte, em `estudos/inteligencia/`.

## Resumo

**Vale a pena, e a parte de pensar e falar cabe na máquina.** Boa parte do caminho já existe: cada homem tem coragem, perícia, medo, moral, sono, fome e nome. Faltam quatro coisas: saber só o que viu ou lhe contaram, ter amigos, pedir ajuda e combinar a hora com o vizinho. E tudo isso precisa aparecer na tela. O preço é reequilibrar os dois exércitos.

| Pergunta | Resposta |
|---|---|
| O que muda mais o jogo? | Acabar com a telepatia. Hoje, o que um homem vê o exército inteiro sabe em até meio segundo |
| Combinar estratégia compensa? | Sim. De frente, duas companhias juntas tomaram a vala em 28 de 30 ataques; com 30 s de desencontro, em 14 |
| Quanto pesa no computador? | Pouco, no que foi medido: de 3% a 4% a mais para calcular a batalha. Balões, gestos e vozes ainda não foram medidos |
| Muda o equilíbrio? | Provavelmente, contra o Paraguai. Com o computador jogando dos dois lados, ele venceu 8 de 12 batalhas no jogo de hoje e 3 de 12 com tudo ligado. Doze ainda é pouco para ter certeza |
| Maior risco | Fazer tudo e ninguém perceber. Todo traço precisa de um gesto, uma fala ou uma frase na ficha |
| Por onde começar | Fase 1: gente com nome, dois traços, amigos e a ficha que conta isso. Quase não mexe na batalha |

## Uma cena, se tudo der certo

Cena inventada, para mostrar aonde o plano quer chegar.

Fim de tarde, a 3ª companhia descansa na vala. Benedito, curioso, ouve um barulho na mata, vai espiar e volta correndo: "Tem gente ali, uns vinte!" O recado passa de boca em boca. O capitão manda um mensageiro à companhia vizinha: "Eu seguro de frente, você entra pela direita." No seu mapa surge uma marca borrada, "diz um soldado da 3ª, há 1 minuto", e um botão para aceitar o plano. Você aceita.

Joaquim, impaciente, atira cedo demais. Ao lado, Tomé espera, imóvel. A corneta toca e as duas companhias saem juntas. Joaquim cai. Tomada a posição, Tomé, amigo dele desde o rancho, volta para buscá-lo e o arrasta até a vala.

À noite você clica em Tomé: "Paciente e bom camarada. Amigo de Joaquim, que tirou do fogo hoje."

## 1. Como eles decidem hoje

Cada soldado decide sozinho a cada 0,35 a 0,6 s: foge, luta de baioneta, cola no chão, socorre, recarrega, mira. O corpo dele é individual. O que ele sabe, não.

- **O inimigo visto é de todos.** Cada inimigo guarda só a hora em que foi visto, sem dizer por quem. A cada meio segundo o jogo refaz uma lista por lado, com a posição verdadeira de quem foi visto nos últimos 6 s, mesmo que ele já tenha sumido atrás do morro.
- **A lista manda em quase tudo:** na reação da companhia, na carga, na fuga, nos padioleiros, nos carregadores e no comandante do computador. A artilharia usa a mesma marca de "visto", com prazo de 8 a 14 s.
- **A ordem chega a todos no mesmo instante.** Não depende de capitão, distância ou barulho, e acorda quem dorme; só quem está exausto continua dormindo. Numa companhia sem capitão, os 23 homens começaram a andar em cerca de meio segundo.
- **Ninguém vigia de verdade.** O jogo tem turnos de descanso, mas eles só decidem quem dorme: quem dorme também "vê". Numa noite de teste, com a companhia inteira dormindo e o inimigo a 150 m, ela o "viu" em quase todas as posições sem morro ou mata no meio.
- **Ninguém pede nada.** O homem sem cartucho sabe qual caixa do mapa tem munição. O padioleiro sabe onde está cada ferido e quantos segundos lhe restam.
- **Cada companhia decide a carga por si.** O batalhão já divide papéis: uma companhia prende o inimigo de frente (fixar), outra vai pelo lado (flanquear) e outra espera (reserva). Mas ninguém combina a hora.

O protótipo mediu o tamanho da telepatia em 12 batalhas inteiras. Contando os inimigos a até 240 m, em **70%** dos casos o próprio homem viu ou ouviu contar há pouco. Em 20% ele sabia, mas a notícia já era velha. Nos 10% restantes ninguém lhe contou nada. Entre companhias distantes a parte sem aviso é maior, mas ali pouco lhe interessa. Os números dependem do alcance da voz e do prazo de 20 s que escolhemos.

### O que já existe e serve de base

- Coragem, perícia e nome próprios em cada combatente. O nome sai de 460 combinações por lado, então há homônimos.
- Rodas de conversa nas horas calmas, que hoje não deixam lembrança.
- O chamado do capitão, que já tem alcance em metros (100 m para os dele, 70 m para os outros).
- O sargento que assume 20 s depois de o capitão cair, ou até um minuto depois, se o inimigo estiver em cima.
- As duplas de padioleiros. Cada dupla tem o seu limite de risco, desiste quando ele passa e deixa aquele ferido para mais tarde. São o melhor molde para o soldado.
- Um registro de abates, faixas e voltas do hospital, que a ficha mostra e que não muda nada no comportamento.

### Defeitos encontrados no caminho

- Os 356 homens de apoio (padioleiros, carregadores, cozinheiros e artilheiros, uns 100 em campo e o resto de reserva) são cópias: só há 2 valores de coragem entre eles, um por lado. São justamente os mensageiros naturais.
- Na Batalha Infinita, o recruta que substitui um morto ganha outro nome, mas herda a coragem, a perícia e a aparência dele. Sem cuidado, herdaria também os amigos.
- O tremor de medo por moral baixa quase nunca aparece no desenho: a conta espera moral de 0 a 1, e ela vai até 100 (`lib/render/soldiers.ts`). O tremor de quem está sob tiros funciona.

## 2. O que a história mostra

**Tuiuti foi, em parte, um problema de acertar a hora.** O ataque paraguaio de 24 de maio devia ser simultâneo e sair quando Barrios avisasse que estava pronto. Os homens dele passaram um a um por uma picada na mata. Eram esperados às 9h e só terminaram por volta das 11h30 [1]. Quando o ataque saiu, os aliados já estavam em armas, prontos para um reconhecimento [1]. O sinal final foi um só, para todos ao mesmo tempo: tiro de canhão, segundo Thompson [1], ou foguete, segundo Machado [2].

- **A corneta tinha dono.** No acampamento brasileiro havia toques para sentido, avançar, carga, reunir e rancho, e alguns traziam o endereço da unidade [3].
- **O passeio tinha limite.** Osório proibiu que se afastassem além de onde pudessem ouvir a corneta ou o tambor do próprio corpo [3]. É a regra perfeita para a curiosidade.
- **A ordem era repetida.** No manual americano de atiradores, oficiais e graduados repetiam o toque, e só se começava depois da última nota [4]. É comparação: não achamos o regulamento brasileiro.
- **Os camaradas eram quatro.** O mesmo manual formava grupos de quatro homens que deviam se conhecer e se apoiar, sem nunca se perder de vista [4].
- **Conhecer pesa mais que ser valente.** Ardant du Picq, oficial francês da época, defendia que homens menos bravos, mas que se conhecem, enfrentam o que estranhos valentes não enfrentam [5]. No exército do Norte, na Guerra Civil americana, soldados de companhias mais parecidas em origem, profissão e idade fugiam menos do dever [6]. É um indício próximo, não a mesma coisa.
- **O laço não explica tudo.** Estudos sobre exércitos do século XX apontam que treino, rituais, sacrifício dividido e identidade com o exército também seguram a tropa, e que o castigo sozinho não basta [7]. No lado paraguaio havia vigilância e castigo: o cabo podia dar três golpes de vara por conta própria [1].
- **O medo corria mais que a verdade.** Na noite de 19 de fevereiro de 1866 espalhou-se pelo acampamento aliado que os paraguaios o tinham cercado. Era falso [1].
- **Quem dá má notícia aprende a calar.** López se irritava com elas, e os espiões passaram a contar o que lhe agradava [1].

Não achamos medida confiável do alcance da voz em combate. Todo raio em metros neste estudo é escolha de projeto.

## 3. O que outros jogos ensinam

| Jogo | O que fez | Lição para Tuiuti |
|---|---|---|
| F.E.A.R. | Tinha só quatro manobras simples de grupo. Flanco e pinça surgiam do terreno, e as falas faziam o jogador acreditar no plano [8] | Conversa entre dois homens vale mais que raciocínio profundo |
| Halo | Entre dois testes, os inimigos ficaram mais resistentes e passaram a ferir mais. Quem os achou "muito inteligentes" subiu de 8% para 43% [9] | O jogador julga pelo que vê, não pelo código |
| Talk of the Town | Cada crença guarda fonte, hora e força, e enfraquece com o tempo [10] | É o modelo da nossa notícia. Os autores avisam que há parâmetros demais |
| Close Combat | O soldado podia desobedecer. Uma revista da época achou a ideia boa e a prática frustrante e injusta [11] | A ordem de quem joga sempre vence |
| The Sims | Nas primeiras versões, ainda em desenvolvimento, o automático escolhia melhor que o jogador, e o estúdio precisou piorá-lo [12] | Iniciativa demais tira o papel de quem comanda |
| Um jogo com mil personagens | Tirou a personalidade interna detalhada, porque ninguém entendia o comportamento. O autor conclui que, quanto mais gente o jogador administra, menos vale o detalhe de cada um [13] | Traço que não aparece deve ser cortado. O detalhe fica na ficha e na câmera de perto |
| Days Gone | Quem entra em pânico passa a contar a favor do inimigo, e a debandada se espalha [14] | Bom modelo para o pânico, com freio |

## 4. O que o protótipo mediu

O protótipo embrulha uma batalha do jogo e dá a cada homem memória para 12 assuntos, três camaradas, voz com alcance e um traço novo, o de falador. A coragem é a que o jogo já tem. Falam e ouvem os 886 combatentes; os homens de apoio ficaram de fora da conversa. Quando o protótipo só observa, a batalha sai **idêntica** à original, conferida em três batalhas. Então a batalha observada é a do jogo. Já os tempos dos recados dependem do alcance de voz que escolhemos.

### Quem fica sabendo, e como

São 12 batalhas até o fim. Um caso é o exército avistar uma companhia inimiga de quem não tinha notícia havia 45 s; acompanhamos o aviso dentro da companhia que viu primeiro. O começo são os primeiros 15 s, quando os dois exércitos se avistam de uma vez, em campo aberto.

| Medida | No começo | No meio da luta |
|---|---|---|
| Quantos casos | 344 | 85 |
| Homens que souberam pela voz, não pelos olhos | 7% | 51% |
| O capitão sabe | cerca de 1 s | cerca de 1 s, mas às vezes mais de 10 s |
| Metade da companhia sabe | 9 s | 6 s |
| O primeiro aviso chega ao comando, a cavalo | 10 s | 27 s |

São tempos típicos. No meio da luta, em 11 dos 85 casos metade da companhia não soube nem em 40 s.

**O capitão quase nunca é o primeiro a ver.** Em 9 de cada 10 casos alguém contou a ele. O recado curto, do soldado ao capitão, já vale muito.

**No meio da luta, a voz manda.** Em 41 dos 85 casos ela informou mais gente que os olhos. Nesses 41, metade da companhia costumou saber em cerca de 1 s.

![Uma companhia paraguaia real da batalha de teste. Um homem vê o inimigo; em menos de 3 s os outros 30 sabem. As linhas mostram quem contou a quem. Parte do recado passou por homens de outra companhia.](/referencia/inteligencia/onda.svg)

A conclusão muda o projeto. O recado rende pouco quando todos veem a mesma coisa e muito no meio da luta. Entre companhias, à noite, na mata e em emboscada deve render ainda mais, mas isso não foi medido.

### Quanto vale combinar

Montamos outro ensaio: duas companhias brasileiras de 24 homens contra 26 paraguaios numa vala pronta. Cada companhia ataca e, 2 minutos depois de sair, faz a carga. São 30 ataques por variante. A vala conta como tomada quando sobram 7 ou menos defensores em condição de lutar. O ataque falha quando restam menos de 3 em cada 10 atacantes ou se passam quatro minutos e meio.

![Valas tomadas e atacantes fora de combate: mortos, feridos e fugitivos. As cores fortes são os ataques com a hora combinada.](/referencia/inteligencia/combinar.svg)

- **De frente, a hora decide.** Juntas, 28 vitórias em 30. Com 30 s de atraso, 14.
- **Quinze segundos ainda se perdoam, mas custam gente:** 25 vitórias, com quase metade a mais de homens perdidos.
- **Pelo flanco, o atraso custa mais gente que vitória.** Com 60 s de atraso a vala ainda caiu 25 vezes, contra 29 com a hora certa. As perdas subiram de 18 para 26 homens.
- **O mensageiro não serve para dar a partida.** Pela nossa conta, a pé, entre duas companhias a 45 m, ele leva uns 18 s. O plano vai por mensageiro; a hora vai por corneta ou foguete, que os dois ouvem juntos. Em Tuiuti a partida também foi dada por um sinal só.

### Mexe no equilíbrio?

Provavelmente. São 12 batalhas até o fim por variante, computador contra computador, sempre as mesmas 12 de partida:

| Variante | Vitórias do Brasil | Vitórias do Paraguai | Duração típica | Baixas paraguaias aos 220 s |
|---|---|---|---|---|
| Jogo de hoje | 4 | 8 | 9 min | 228 |
| Cada um só sabe o que viu ou ouviu | 9 | 3 | 5 min e meio | 300 (+72 ± 16) |
| Amigos e pedidos | 9 | 3 | 7 min | 253 (+25 ± 13) |
| Tudo junto | 9 | 3 | 5 min | 302 (+74 ± 19) |

Entre parênteses está a diferença para o jogo de hoje. Depois do ± vem o erro típico: a diferença só é firme quando passa de umas duas vezes esse valor.

- **Firme:** sem a telepatia, o Paraguai perde uns 30% mais homens no mesmo tempo, e a batalha acaba uns 3 minutos antes. O Brasil perde o mesmo até ali e termina com uns 50 a 60 homens fora de combate a menos, de cerca de 260.
- **Provável, não provado:** a troca de quem vence. Doze batalhas são poucas, e uma diferença de 4 para 9 ainda pode ser sorte.
- **Suspeita nossa:** o Paraguai é quem mais ataca, e quem ataca depende mais de saber o que há pela frente. Em oito batalhas de 5 minutos, as companhias paraguaias passaram uns 40% do tempo em ordem de ataque ou carga; as brasileiras, uns 10%. Falta testar a causa.
- **Sem sinal de ganho:** parceiros que se revezam no tiro. Em dez batalhas de 5 minutos não apareceu efeito claro, então fica fora do plano.

Isso não impede o sistema. Quer dizer que a fase 3, que muda o que a tropa sabe, precisa vir com um ajuste de forças. A fase 2 talvez também precise: amigos e pedidos, sozinhos, já deram 9 a 3, mas a diferença de baixas ainda não é firme.

## 5. A proposta

Quatro camadas pequenas em cima da decisão que já existe. Não é preciso trocar o cérebro do soldado.

### Saber: a notícia

Uma notícia diz **o quê, onde, quando, quem viu e por quantas bocas passou**. Ela existe uma vez só, e cada homem guarda apenas o número dela. Ver vale mais que ouvir. A notícia envelhece, e o lugar vai ficando vago.

- **Voz:** poucos metros, e o tiroteio abafa.
- **Grito e capitão:** mais longe, com o mesmo limite.
- **Corneta:** cobre o batalhão, mas só diz o que está numa lista curta: reunir, avançar, carga, cessar fogo, "agora".
- **Mensageiro:** leva qualquer recado, devagar, e pode cair no caminho. Se cai, o recado não chega.
- **Carona:** entregadores, padioleiros, rancheiros e feridos já percorrem a linha e levam notícia de graça.

### Sentir: traços e amigos

Cada homem mostra no máximo **dois traços fortes**. Cada traço pesa numa decisão e tem um gesto que se vê. Alguns ajustam o que o jogo já faz; curiosidade e falador são novos.

| Traço | O que muda | O que se vê |
|---|---|---|
| Coragem (hoje já segura o medo e leva a socorrer feridos) | Passa também a sair primeiro na carga e a firmar quem vacila | Fica de pé, puxa os outros pelo braço |
| Paciência | Espera o alvo chegar perto; aguenta esperar o sinal | Imóvel na mira; o impaciente atira cedo |
| Curiosidade | Na calma, vai espiar um canhão largado ou um barulho e volta com notícia. Nunca além do alcance da corneta | Ergue a cabeça, aponta, volta contando |
| Camaradagem | Atende pedidos, divide cartucho e socorre primeiro o amigo (hoje socorre qualquer ferido por perto) | Passa um maço, arrasta o outro para a vala |
| Falador | Espalha notícia e boato | Vira para o vizinho, gesticula |

**Amigos:** três ou quatro por homem, da mesma companhia. O laço nasce da vizinhança e cresce com rancho, vala, conversa e socorro. Com um amigo firme ao lado, o homem aguenta mais. Se o amigo cai, ele se abala, e o mais valente às vezes se enfurece. O efeito precisa de teto: no protótipo houve de 86 a 210 reações de luto por minuto no campo inteiro, conforme a batalha.

### Pedir: socorro, cartucho, cobertura e apoio

Quem precisa anuncia. Quem ouve e está livre se oferece. Vence quem está perto, tem o que dar e é amigo. O pedido tem prazo e uma vaga só, para não formar fila em volta do mesmo ferido.

- **De homem para homem:** cartucho, socorro, "me cobre".
- **De companhia para companhia:** reserva, padioleiros, munição, cobertura para recuar.
- **O pedido muda a prioridade, nunca libera o serviço.** O carregador continua trabalhando sem ser chamado. Só atende antes quem chamou.

### Combinar: o plano com sinal

1. Um capitão propõe: "eu seguro de frente, você entra pela direita".
2. O mensageiro leva o plano, e o vizinho diz se pode, com o motivo. Se as companhias são suas, o plano só vale depois que você aperta o botão.
3. Cada companhia avisa quando está pronta. Quem chegou antes espera, conforme a paciência do capitão.
4. A corneta dá a hora, e as duas saem juntas.
5. Se o vizinho não aparece, o capitão manda perguntar e avisa você, que decide entre esperar, desistir ou atacar assim mesmo. No exército do computador, quem decide é o comandante dele.

É a história de Barrios em miniatura, e o ensaio da seção 4 mostra que a diferença aparece no resultado.

### Boato e pânico

Usam o mesmo mecanismo. O fugitivo que cruza outra companhia leva uma notícia exagerada, e à noite um vulto pode virar alarme falso. Oficial vivo, bandeira, banda e um homem corajoso cortam a corrente. Só o número e o lugar se deformam. **A ordem de quem joga nunca chega errada.**

### Outras possibilidades

O falador, a camaradagem, o boato e o pânico já vão além do que foi pedido. Estas ideias ficam para depois, sem teste:

- **Experiência:** quem sobrevive a uma carga se assusta menos na próxima.
- **Fama:** o homem que salvou outro fica conhecido, e a companhia se firma perto dele.
- **Mestre e recruta:** o veterano ensina o novato ao lado, que passa a recarregar melhor.
- **Rixa:** dois homens que não se dão demoram a se ajudar, até um salvar o outro.
- **Saudade e fé:** carta, reza e canto na véspera, que melhoram o ânimo.

Eu começaria por experiência e fama, porque contam uma história que se lê na ficha.

## 6. Como você vai perceber

Sem esta parte, o resto é desperdício.

- **Ficha do soldado:** "Curioso e pouco paciente. Amigo de Pedro Lima, que o tirou da vala." E por que fez o que fez: "Ficou na vala: a ordem do capitão pesou mais que o medo."
- **Conversa em par:** um pergunta, o outro responde, e os dois se olham. "Tem cartucho?" "Dois. Toma um." Balões só com a câmera perto, poucos por vez.
- **Gestos novos:** falar em pé, apontar, bater no ombro e passar algo de mão em mão.
- **No mapa:** a marca do inimigo nítida quando é fresca, borrada quando é velha, com a origem: "diz um cabo do 4º, há 3 minutos". Uma linha une as companhias que combinaram um plano.
- **No registro:** só o que você pode atender. "A 2ª pede a reserva."
- **No fim da batalha:** cinco histórias de homens daquela partida.

As vozes já gravadas ajudam: há 48 frases de conversa, cada uma em duas versões, e o texto delas está em `scripts/vozes/list.py`. Falta ligar cada trecho à sua frase e marcar o assunto, para que alguém responda ao que foi dito.

## 7. Regras para não estragar o jogo

1. **A sua ordem vence a vontade do homem.** Curiosidade, amizade e impaciência nunca a anulam. Ele escolhe como cumprir (até 2 s de demora, o passo, o abrigo), não se cumpre. A exceção já existe hoje: quem entra em pânico foge, e a companhia muito desfalcada recua. Nesses casos, a tela avisa.
2. **Iniciativa só na folga.** Curiosidade e ajuda param quando chega uma ordem.
3. **Plano entre companhias suas é sugestão com botão.** Só o comandante do computador combina sozinho.
4. **A mesma batalha pode ser repetida.** Cada batalha nasce de um número, a semente; com o mesmo número, ela sai igual. É assim que comparamos o jogo com e sem o sistema. Por isso as mentes usam sorteios separados dos da batalha.
5. **Um interruptor por parte,** para comparar com e sem, e desligar o que não prestar.
6. **Falas prontas, não uma inteligência artificial escrevendo na hora.** Pela nossa conta, gerar uma fala curta para cada um de mil homens, uma de cada vez, levaria uns 4 minutos num notebook caro. A conta usa 10 pedaços de palavra por fala e a velocidade medida em [15]. Uma IA pode ajudar a rascunhar as falas antes, com revisão de gente.

## 8. O custo

O jogo recalcula a batalha 20 vezes por segundo; cada vez é um passo. Um passo gasta hoje uns 6 milésimos de segundo (ms) no computador de teste, ou até 12 com a máquina ocupada. Há 50 disponíveis, divididos com o desenho. Falar, pedir e sentir somaram de 0,05 a 0,12 ms, porque só um décimo dos homens pensa em cada passo. Anotar quem viu quem soma mais uns 0,05 ms, e conferir o que cada capitão sabe, de 0,05 a 0,09 ms, medidos à parte. No total, de 3% a 4%.

Dá até para pagar antes. A busca de alvos é a parte mais cara, e hoje percorre os dois exércitos para achar um inimigo. Percorrer só o lado contrário poupou cerca de 0,37 ms numa medição, com a mesma batalha no fim.

O que pode pesar é o desenho: balões, gestos e vozes. Isso o protótipo não mediu.

## 9. Fases

Cada fase traz algo que se vê e pode ser desligada. O tamanho compara o trabalho entre elas; não é prazo. **Pequena** usa o que as anteriores criaram. **Média** acrescenta coisas novas sem mudar a fundo as regras da batalha, e pode pedir um pequeno ajuste de forças. **Grande** muda como a tropa enxerga ou recebe ordens, e exige reequilibrar os lados.

| Fase | O que entra | O que você nota | Tamanho | Como saber se deu certo |
|---|---|---|---|---|
| 1. Gente com nome | Consertar as cópias, os recrutas e o tremor de medo; dois traços, por enquanto só na ficha e nos gestos; três amigos; ficha; conversa em par e gestos; histórias no fim da batalha | Clicar num homem e conhecer alguém | Média | Com ficha e amigos, a batalha sai idêntica. Depois dos consertos, baixas e fugas ficam perto das de hoje |
| 2. Amigos e pedidos | Os traços passam a decidir: paciência na mira, coragem na carga, curiosidade na folga; luto; dividir cartucho; chamar socorro; pedir cobertura ao vizinho | Homens que se ajudam | Média | Fugas, baixas e vitórias perto das de hoje, em 40 batalhas |
| 3. Notícia e sentinela | Cada homem sabe só o que viu ou lhe contaram, e a companhia age pelo que o capitão sabe; o falador espalha; entregadores e feridos levam notícia; vigia que grita; despertar em onda; mapa com notícias velhas | Surpresa, emboscada, noite tensa | Grande | Em 100 batalhas, cada lado vence entre 40 e 60 |
| 4. Planos combinados | Mensageiro, corneta, fixar e flanquear; pedir reserva, padioleiros, munição e cobertura para recuar | Duas companhias saindo juntas ao toque | Grande | Diferença entre as saídas abaixo de 5 s |
| 5. Boato e pânico | Alarme falso, notícia exagerada, quem corta o pânico | A linha racha por uma ponta | Pequena | Nenhuma batalha decidida por um boato |

As fases 2 e 3 podem vir em qualquer ordem, com um cuidado: antes da fase 3, o curioso só olha e comenta com os amigos. As fases 4 e 5 dependem da 3.

**Recomendação: começar pela fase 1.** Ela quase não mexe no resultado das batalhas, corrige os três defeitos da seção 1 e é a que mais aproxima você dos soldados. Nela você já conhece os homens, mas paciência e curiosidade só mudam o que eles fazem na fase 2. Ela começa por dois testes que hoje não existem: um que prove que a mesma semente dá a mesma batalha, e um painel que compare dezenas de batalhas.

### O que você decide

1. **Começamos pela fase 1?** Recomendo que sim. Para começar, basta esta resposta.
2. **Você aceita saber menos?** Hoje a névoa de guerra (tecla J) esconde o inimigo que ninguém da sua tropa vê. Na fase 3, com ela ligada, o mapa mostraria também notícias atrasadas: a marca borrada, com quem contou e há quanto tempo. Fica mais tenso e mais difícil. Recomendo que continue opcional, na mesma tecla.
3. **Quem combina o plano?** Recomendo que os capitães sugiram e você aprove com um botão.
4. **Quanta conversa na tela?** Recomendo balões só com a câmera perto.
5. **Quanto pânico?** Recomendo que um boato assuste uma companhia, mas nunca decida a batalha.

## 10. Limites deste estudo

- **Poucas batalhas.** Doze por variante, computador contra computador. Bastam para ver tempos, custo e uma tendência; não para acertar o equilíbrio.
- **A fala do protótipo é instantânea.** Na vida real cada boca levaria um ou dois segundos. A onda da figura seria mais lenta.
- **O mensageiro do protótipo é uma conta de tempo.** Ninguém corre no campo, e ele nunca cai.
- **Dividir cartucho quase não aconteceu.** Foram 20 cartuchos em 24 batalhas, porque quase ninguém ficou sem munição.
- **O ensaio da combinação é um caso só,** com tamanhos e terreno fixos, e sempre com o Brasil atacando.
- **Não testamos** com pessoas, no navegador, nem em computador fraco.
- **Paciência, curiosidade, planos entre capitães e boatos são projeto,** sem protótipo.

## 11. O que foi construído

| Fase | O que entrou | Como foi conferido |
|---|---|---|
| 1. Gente com nome | Nome, jeito, três amigos e diário; ficha ao clicar; conversas e gestos; histórias no fim | Com só esta parte ligada, a batalha sai idêntica à do jogo sem ela |
| 2. Amigos e pedidos | Firmeza perto dos amigos, luto e raiva; paciência na mira, coragem na carga, curiosidade na folga; cartucho dividido; socorro ao amigo | O que o luto tira de um homem volta para outro do mesmo lado: a soma é zero |
| 3. Notícia e sentinela | Cada um sabe o que viu ou ouviu; vigias; despertar em onda; estafetas até o comandante; marcas no mapa com a névoa ligada | O grito acorda metade de uma companhia em cerca de 3 s e todos em 6 s |
| 4. Planos combinados | Carga ao toque da corneta; fogo cruzado; mensageiro que corre e pode cair; reforço, padioleiros, cartuchos e cobertura | As duas companhias saem com no máximo 0,7 s de diferença, em 14 cargas |
| 5. Boato e pânico | Vulto na noite, exagero de quem foge, quem desmente | Sem inimigo em campo, o boato não faz ninguém fugir |

### O que saiu diferente da proposta

- **O inimigo também ouve a corneta.** Combinar a carga ficou forte demais a favor de quem ataca. Quem está diante dela agora se firma por uns segundos e atira mais depressa.
- **Uma carga combinada por vez.** Cada exército espera um intervalo entre uma e outra. Isso também evita uma fila de cartões na sua tela.
- **O fogo cruzado é novo.** Não estava no estudo. É o plano de quem tem arma de longo alcance.
- **O comandante sabe onde o adversário acampou.** Sem isso, ele começava a batalha sem ter para onde mandar a tropa.

### O custo, medido

Com tudo ligado, um passo da simulação leva cerca de 5 ms, contra 6 do jogo antes das fases. As mentes custam pouco, e no caminho saiu um desperdício antigo de quase 1 ms por passo. O cálculo da marcha encoberta, que travava um passo por 50 ms ou mais, agora é repartido.

### O equilíbrio, medido

Computador contra computador, 100 batalhas por linha, com sementes que não tinham sido usadas nos ajustes. O painel comparou duas versões finais e ficou a melhor, então o empate exato tem um pouco de sorte.

| Versão | Brasil vence | Paraguai vence | Baixas do Brasil | Baixas do Paraguai |
|---|---|---|---|---|
| Tudo desligado | 52 | 48 | 236 | 363 |
| Tudo ligado, com o fogo cruzado mais curto (descartada) | 46 | 54 | 246 | 352 |
| **Tudo ligado, como está no jogo** | **50** | **50** | 243 | 360 |

Cem batalhas ainda têm uma folga de uns 10 pontos para cada lado. Na primeira leva de sementes, por exemplo, o jogo com tudo desligado deu 35 a 45. O que a medida mostra é que ligar as mentes não pende a balança de modo visível. O ajuste contrariou a previsão da seção 4: a notícia e os planos ajudaram mais o Paraguai, que ataca, e o fogo cruzado compensou.

### O que falta

- **Jogar.** Todos os testes de equilíbrio são do computador contra ele mesmo. Falta saber como fica com uma pessoa no comando.
- **Ouvir.** As falas foram conferidas em texto; ninguém avaliou o som.
- **Computador fraco.** O custo foi medido numa máquina só.

## Fontes

A pesquisa foi conferida por uma segunda leitura. O que não se confirmou ficou de fora.

1. George Thompson, [The War in Paraguay](https://digital.bbm.usp.br/bitstream/bbm/6985/1/45000009195_Output.o.pdf), 1869. Testemunha direta; serviu a López e depois se tornou hostil a ele.
2. Cesar Pires Machado, [Batalha de Tuyuty: previsibilidade da manobra de Lopez](https://seer.ufrgs.br/index.php/revistaihgrgs/article/download/57562/34544/0), Revista do IHGRGS, n. 148, 2014.
3. Maria Teresa Garritano Dourado, [A história esquecida da Guerra do Paraguai](https://teses.usp.br/teses/disponiveis/8/8138/tde-08122010-135132/publico/2010_MariaTeresaGarritanoDourado.pdf), USP, 2010.
4. William J. Hardee, [instrução para atiradores](https://www.cflhs.com/uploads/6/4/4/4/64449855/instructionforskirmishers.pdf), edição de 1862.
5. Charles Ardant du Picq, [Battle Studies](https://www.gutenberg.org/files/7294/7294.txt).
6. Dora Costa e Matthew Kahn, [Cowards and Heroes](https://econpapers.repec.org/RePEc:oup:qjecon:v:118:y:2003:i:2:p:519-548.), 2003. Lido só o resumo.
7. Paul Kenny, [Organizational Weapons](https://hicn.org/wp-content/uploads/2012/06/wp1071.pdf), 2011.
8. Jeff Orkin, [Three States and a Plan: The A.I. of F.E.A.R.](https://pages.cs.wisc.edu/~dyer/cs540/handouts/gdc2006_orkin_jeff_fear.pdf), GDC 2006.
9. Chris Butcher e Jaime Griesemer, [The Illusion of Intelligence](https://www.jmeiners.com/shamans/papers/ai/the_illusion_of_intelligence.pdf), GDC 2002, com as [notas da palestra](https://halo.bungie.org/misc/gdc.2002.haloai/talk.html?page=16).
10. James Ryan e outros, [Toward Characters Who Observe, Tell, Misremember, and Lie](https://cdn.aaai.org/ojs/12825/12825-52-16341-1-2-20201228.pdf), 2015, e [o capítulo de 2017](http://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter37_Simulating_Character_Knowledge_Phenomena_in_Talk_of_the_Town.pdf).
11. [Close Combat](https://en.wikipedia.org/wiki/Close_Combat_%28video_game%29), Wikipédia em inglês, que cita as críticas da época.
12. Jody Macgregor, [notícia sobre a IA de The Sims](https://www.pcgamer.com/games/the-sims/will-wright-says-the-original-sims-ai-was-actually-too-good-almost-anything-the-player-did-was-worse-than-the-sims-running-on-autopilot), PC Gamer, 2025. Resume uma entrevista de Will Wright ao New York Times.
13. Robert Zubek, [1000 NPCs at 60 FPS](http://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter34_1000_NPCs_at_60_FPS.pdf), 2017.
14. Tobias Karlsson, [Squad Coordination in Days Gone](http://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter12_Squad_Coordination_in_Days_Gone.pdf), 2021.
15. [WebLLM](https://arxiv.org/html/2412.15803v2), 2024: 41 pedaços de palavra por segundo, com o modelo maior.

Para repetir uma das 12 batalhas: `node estudos/inteligencia/medir.mts sombra 100` (de 100 a 111). Para repetir seis dos 30 ataques: `node estudos/inteligencia/combinar.mts 1 6 300` (os outros começam em 306, 312, 318 e 324). Para o resumo: `python estudos/inteligencia/resumo.py estudos/inteligencia/dados/partidas.jsonl`.
