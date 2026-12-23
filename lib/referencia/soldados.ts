// Estudo dos soldados: textos, cores, fontes e medidas. As imagens estão em public/referencia/img e saem de estudos/soldados/atelie.html.
/** De onde vem a informação: 1 relato de época, 2 estudo moderno, 3 reconstrução. */
export type Selo = 1 | 2 | 3;
export const SELOS = ["", "Relato de época", "Estudo moderno", "Reconstrução"] as const;
export interface Tropa { nome: string; br: [string, string] | null; py: [string, string] | null; textos: { titulo: string; selo: Selo; texto: string; cores: [string, string][]; leva: string }[] }
export const CORRIGIR: [string, string][] = [
  ["Infante paraguaio: trocar o morrião alto por quepe","O chapéu alto de couro era da cavalaria e da artilharia. A infantaria usava boné com pala, depois feito de couro preto."],
  ["Paraguaios: correame branco","No jogo ele é marrom-escuro. Thompson descreve cintos brancos."],
  ["Paraguaios: golas e punhos pretos ou azuis","No jogo são creme. A camiseta escarlate está certa."],
  ["Cavalaria paraguaia: pés descalços","No jogo ela usa botas. Só a escolta de López andava de bota, em serviço."],
  ["Brasileiros: menos tiras cruzadas","Em 1866 bastam cinto, bornal e cantil. O correame branco dos fuzileiros está certo; o dos caçadores era escuro."],
  ["Médicos: continuar sem cruz vermelha","Não achei sinal de que o emblema fosse usado pelo Brasil em 1866."],
];
export const COMPARAR: [string, number, number, string, string][] = [
  ["corpo",760,1140,"Hoje: 14 peças rígidas encostadas umas nas outras, sem contar o fuzil","Protótipo: túnica, calça e botas fechadas em volta do corpo"],
  ["cabeca",800,560,"Hoje: duas esferas, um cone e traços colados","Protótipo: um rosto modelado, com boné do tamanho da cabeça"],
  ["ombro",800,560,"Hoje: tiras retas que atravessam o peito e param no ar","Protótipo: correias que passam pelo ombro e seguem o peito"],
  ["joelho",800,560,"Hoje: fresta aberta no joelho","Protótipo: calça inteira, com pregas onde a perna dobra"],
];
export const TROPAS: Tropa[] = [
  {"nome":"Infantaria de linha","br":["br-fuzileiro","Fuzileiro do Brasil"],"py":["py-infante","Infante do Paraguai"],"textos":[{"titulo":"Brasil","selo":2,"texto":"O decreto 3.620, de 28 de fevereiro de 1866, acabou com a farda de gala três meses antes da batalha. Ficaram um uniforme leve de brim e outro de lã azul-escura. Na prática, os homens juntavam a túnica azul com a calça branca de verão, combinação que o regulamento não previa e que domina as imagens da guerra. O quepe francês, barato e confortável, substituiu a barretina.","cores":[["#24365f","azul-ferrete"],["#ddd6c4","branco"],["#a03025","vivos vermelhos"],["#b98d35","latão"]],"leva":"Fuzil raiado com baioneta, patrona, bornal, cantil, bainha e mochila com manta. A mochila é reconstrução."},{"titulo":"Paraguai","selo":1,"texto":"Thompson, engenheiro do exército de López, descreve camiseta de baeta escarlate com golas e punhos pretos ou azuis, camisa e calça brancas e boné com pala. Ninguém usava sapato, nem recrutas de boa família. No boné iam pente, dinheiro, charutos, fósforos, linha e agulha.","cores":[["#a92a1e","escarlate"],["#ddd6c4","branco"],["#1b1613","preto"]],"leva":"Mosquete de pederneira com a baioneta sempre armada, porque não havia bainha, e cartucheira. Não achei menção a cantil."}]},
  {"nome":"Voluntários da Pátria","br":["br-voluntario","Voluntário, com a blusa de 1865"],"py":null,"textos":[{"titulo":"Brasil","selo":1,"texto":"O decreto de 7 de janeiro de 1865 deu aos voluntários uma chapa de metal amarelo no braço esquerdo, com a coroa imperial. Uma fotografia de 1865 mostra um deles de blusa escura pregueada, chapéu mole, cinto branco e calça branca: é a base desta figura. Segundo Adler, as chapas logo sumiram das mangas e só voltaram nas paradas de 1870.","cores":[["#24365f","azul-ferrete"],["#ddd6c4","branco"],["#3a383b","feltro"],["#b98d35","latão"]],"leva":"Fuzil raiado, bornal e cantil de madeira. O rolo atravessado no peito é o cobertor de lã, no lugar da mochila; o modo de levar é reconstrução. Alguns corpos marcharam com armas velhas de pederneira até receber as novas."},{"titulo":"No jogo","selo":3,"texto":"O 11º de Voluntários pode usar esta blusa e este chapéu. Assim o jogador distingue de longe a tropa de voluntários da tropa de linha.","cores":[],"leva":""}]},
  {"nome":"Oficiais","br":["br-oficial","Oficial do Brasil"],"py":["py-oficial","Oficial do Paraguai"],"textos":[{"titulo":"Brasil","selo":2,"texto":"Em campanha os oficiais fugiam do regulamento: casaco azul mais simples, calça branca e capa branca sobre o quepe contra o sol. O posto aparecia em galões dourados nos punhos. A cor da faixa segue a descrição de uma prancha moderna.","cores":[["#24365f","azul-ferrete"],["#ddd6c4","branco"],["#8c1d22","carmim"],["#c79c3c","dourado"]],"leva":"Sabre e bainha."},{"titulo":"Paraguai","selo":1,"texto":"No serviço diário vestiam camiseta preta com golas e punhos escarlates. Mais tarde passaram a usar a blusa dos soldados, e no fim da guerra só o quepe e a espada indicavam um oficial.","cores":[["#1b1613","preto"],["#a92a1e","escarlate"],["#ddd6c4","branco"]],"leva":"Sabre e bainha. As botas são reconstrução."}]},
  {"nome":"Artilharia","br":["br-artilheiro","Artilheiro do Brasil"],"py":["py-artilheiro","Artilheiro do Paraguai"],"textos":[{"titulo":"Brasil","selo":2,"texto":"A artilharia a pé seguia o corte da infantaria, com vivos carmim no lugar do vermelho. O regimento de Mallet, a cavalo, ficou no centro da linha atrás de um fosso largo e escondido, e parou uma carga de cavalaria a 60 metros. A rapidez do fogo lhe deu o apelido de \"artilharia a revólver\".","cores":[["#1a2542","azul fechado"],["#7d1426","carmim"],["#b98d35","latão"]],"leva":"Soquete com escova de lã, para limpar e carregar a peça."},{"titulo":"Paraguai","selo":1,"texto":"Aqui, sim, o morrião alto e quadrado de couro preto, com um alvo pintado nas três cores nacionais. A gola azul da figura é uma escolha: Thompson cita preto e azul sem dizer de qual arma.","cores":[["#a92a1e","escarlate"],["#223a66","azul"],["#1b1613","preto"],["#ddd6c4","branco"]],"leva":"Soquete. Muitos canhões paraguaios eram peças antigas de ferro."}]},
  {"nome":"Cavalaria","br":["br-cavalaria","Lanceiro do Brasil"],"py":["py-cavalaria","Lanceiro do Paraguai"],"textos":[{"titulo":"Brasil","selo":3,"texto":"Lança e sabre eram as armas principais; um esquadrão por regimento levava clavina. Em Tuiuti quase toda a cavalaria aliada lutou a pé. Não achei descrição segura da farda, e a figura segue o corte geral de 1866.","cores":[["#24365f","azul-ferrete"],["#7c7d83","cinza"],["#a03025","vermelho"],["#1b1613","preto"]],"leva":"Lança com bandeirola, sabre, cartucheira e botas com espora."},{"titulo":"Paraguai","selo":1,"texto":"Morrião de couro com uma flor-de-lis. Montavam descalços, segurando o estribo entre os dedos dos pés, sem freio na boca do cavalo. Em cada regimento, três esquadrões levavam lança e um levava clavina de pederneira.","cores":[["#a92a1e","escarlate"],["#ddd6c4","branco"],["#1b1613","preto"],["#b98d35","latão"]],"leva":"Lança de cerca de 2,7 m, mais curta que a dos aliados, e sabre."}]},
  {"nome":"Acá Carayá, a escolta de López","br":null,"py":["py-acacaraya","Cavaleiro dos Acá Carayá"],"textos":[{"titulo":"Paraguai","selo":1,"texto":"O nome quer dizer \"cabeças de macaco\". Eram 250 homens com capacete de couro de frente de latão, rabo de macaco preto na crista e longa crina de cavalo atrás. Usavam túnica escarlate, calça branca e, em serviço, botas.","cores":[["#a92a1e","escarlate"],["#ddd6c4","branco"],["#1b1613","preto"],["#b98d35","latão"]],"leva":"Clavina raiada Turner, de carregar pela culatra, e sabre. Era a arma mais moderna do exército paraguaio."},{"titulo":"No jogo","selo":3,"texto":"Ainda não existem. Podem entrar como uma companhia de elite da cavalaria paraguaia, fácil de reconhecer pela silhueta.","cores":[],"leva":""}]},
  {"nome":"Engenheiros","br":["br-engenheiro","Engenheiro do Brasil"],"py":["py-engenheiro","Sapador do Paraguai"],"textos":[{"titulo":"Brasil","selo":3,"texto":"O Batalhão de Engenheiros ergueu trincheiras com sacos de areia na luta pela ilha diante de Itapiru, em abril de 1866. A farda escura com amarelo é do jogo.","cores":[["#262b38","azul quase preto"],["#b8892f","amarelo"],["#6b4728","couro"]],"leva":"Pá, avental de couro e bolsa de ferramentas. A arma da unidade era o mosquetão, mais curto que o fuzil."},{"titulo":"Paraguai","selo":3,"texto":"Não achei nada sobre a roupa dos sapadores. A figura usa a camiseta comum, desbotada, com o avental do jogo.","cores":[["#8a2a20","vermelho gasto"],["#ddd6c4","branco"],["#6b4728","couro"]],"leva":"Pá e avental."}]},
  {"nome":"Médicos e padioleiros","br":["br-padioleiro","Padioleiro do Brasil"],"py":["py-padioleiro","Padioleiro do Paraguai"],"textos":[{"titulo":"Brasil","selo":3,"texto":"Não achei descrição da farda. O que se sabe é curioso: às vésperas da invasão de abril de 1866, os Zuavos do 1º Corpo, soldados negros da Bahia, foram mandados servir nos hospitais. Eles podem inspirar uma equipe médica do jogo.","cores":[["#24365f","azul-ferrete"],["#ddd6c4","branco"],["#8d8062","lona"]],"leva":"Estojo de curativos, bornal grande, cantil e avental."},{"titulo":"Paraguai","selo":1,"texto":"Havia um cirurgião-mor e três cirurgiões ingleses, um boticário e muitos ajudantes paraguaios, e os remédios já faltavam. Cerca de 7 mil feridos entraram nos hospitais depois da batalha. A roupa da figura é reconstrução.","cores":[["#a92a1e","escarlate"],["#ddd6c4","branco"],["#8d8062","lona"]],"leva":"Estojo, bornal e avental."}]},
  {"nome":"Munição","br":["br-cartuchos","Entregador do Brasil"],"py":["py-cartuchos","Entregador do Paraguai"],"textos":[{"titulo":"Os dois lados","selo":3,"texto":"A função é do jogo. O cuidado com a munição é real: o cartucho de papel estragava com umidade e com o balanço da marcha dentro da patrona.","cores":[["#46536b","azul gasto"],["#96392a","vermelho gasto"],["#4a2f1c","couro"]],"leva":"Duas bolsas de couro com correias cruzadas, que servem para reconhecer o homem de longe."}]},
  {"nome":"Carregadores","br":["br-carregador","Carregador do Brasil"],"py":["py-carregador","Carregador do Paraguai"],"textos":[{"titulo":"Os dois lados","selo":3,"texto":"Roupa civil de trabalho: camisa clara, faixa na cintura e chapéu de palha. Thompson descreve a faixa escarlate como parte do traje do campo paraguaio. Cerca de mil mulheres acompanhavam o exército paraguaio quando ele deixou Paso de la Patria, e o jogo ainda não as mostra.","cores":[["#c9bfa6","algodão cru"],["#23395d","faixa azul"],["#a92a1e","faixa escarlate"],["#b79c62","palha"]],"leva":"Caixote de munição."}]},
  {"nome":"Músicos","br":["br-musico","Corneteiro do Brasil"],"py":["py-musico","Corneteiro do Paraguai"],"textos":[{"titulo":"Brasil","selo":3,"texto":"O azul-celeste é invenção do jogo, para o jogador achar a banda. Há base para o exagero: antes de 1866, músicos vestiam cores bem diferentes do resto da tropa, e os mestres de banda usavam roupas muito enfeitadas.","cores":[["#2b5479","azul-celeste"],["#b8892f","dourado"],["#ddd6c4","branco"]],"leva":"Corneta com cordão. As companhias tinham corneteiros para transmitir ordens."},{"titulo":"Paraguai","selo":1,"texto":"As bandas paraguaias tocaram durante toda a noite depois da batalha. Não achei descrição da roupa; a figura veste a farda comum.","cores":[["#a92a1e","escarlate"],["#ddd6c4","branco"],["#1b1613","preto"]],"leva":"Corneta."}]},
];
export const ROSTOS: [string, "b" | "p", string, string][] = [
  ["br-fuzileiro","b","Boné azul do Brasil","Quepe à Cavaignac, de 1866. A cinta vermelha segue o jogo."],
  ["br-voluntario","b","Chapéu mole","Da fotografia de um voluntário de 1865."],
  ["br-oficial","b","Quepe com capa branca","Proteção de algodão contra o sol."],
  ["br-artilheiro","b","Boné com vivo carmim","A cor que distinguia a artilharia."],
  ["py-infante","p","Quepe de couro preto","Substituiu o de pano quando o tecido acabou."],
  ["py-artilheiro","p","Morrião com alvo","Alvo tricolor, da artilharia."],
  ["py-cavalaria","p","Morrião com flor-de-lis","Da cavalaria de linha."],
  ["py-acacaraya","p","Capacete Acá Carayá","Latão, rabo de macaco e crina."],
];
export const ARMAS: [string, string, Selo, string][] = [
  ["minie","Fuzil raiado Minié ou Enfield, Brasil",2,"Percussão, carregado pela boca, calibres 14,8 e 14,66 mm. A mira ia até 825 m, e acertar um homem era possível a cerca de 300 m. As balas de um modelo não entravam no outro."],
  ["brownbess","Mosquete de pederneira, Paraguai",1,"O velho \"Brown Bess\" inglês, de cano liso, com alcance útil de uns 75 m. Só três batalhões tinham fuzis Witton raiados e três ou quatro usavam percussão."],
  ["clavina","Clavina de cavalaria",2,"Curta, para usar a cavalo. As americanas Spencer, de repetição, só chegaram depois de Tuiuti."],
  ["sabre","Sabre",2,"Entre os paraguaios era comum o modelo inglês de 1796, já aposentado na Europa."],
  ["lanca-br","Lança brasileira",3,"Mais longa que a paraguaia, segundo Thompson. O comprimento exato e a bandeirola são reconstrução."],
  ["lanca-py","Lança paraguaia",1,"Cerca de três jardas, 2,7 m, com haste de madeira dura e ponta de ferro no pé."],
  ["soquete","Soquete e escova",3,"Uma ponta empurra a carga; a outra, molhada, apaga as brasas antes do próximo tiro."],
  ["pa","Pá",3,"A ferramenta que fez as trincheiras dos dois lados."],
  ["corneta","Corneta",3,"Dava as ordens que a voz não alcançava."],
  ["estojo","Estojo de curativos",3,"Forma genérica do século XIX. Sem emblema."],
  ["caixote","Caixote de munição",3,"Peça do jogo, com cintas de madeira e alças de corda."],
];
export const PASSOS: [string, string, string][] = [
  ["1","Uma superfície só","Tronco, ombros e mangas são fundidos por uma fórmula, sem emenda. Calça, botas, mãos e cabeça seguem a mesma ideia."],
  ["2","Cada ponto segue seus ossos","As cores mostram quem puxa quem. No degradê, dois ossos dividem o ponto, e o tecido dobra."],
  ["3","Correias medidas no corpo","Cada correia dá a volta no corpo, estica como couro e copia os pesos da roupa embaixo dela."],
  ["4","A pose","Os ossos se movem e tudo acompanha: calça, aba da túnica, manta e cinto."],
];
export const NIVEIS: [string, string, string][] = [
  ["0","Estudo","438.350 triângulos. Serve para imagens como estas."],
  ["1","Até 14 m da câmera","44.472 triângulos."],
  ["2","De 14 a 45 m","19.734 triângulos."],
  ["3","Além de 45 m","5.779 triângulos. As falhas da correia e do fuzil não se notam de longe."],
];
export const TEMPOS: [string, number][] = [
  ["Hoje, Baixo",1.6],
  ["Hoje, Médio",3.7],
  ["Hoje, Alto",5.3],
  ["Corpo novo, com níveis",4.3],
];
export const FONTES: [Selo, [string, string], string][] = [
  [1,["https://archive.org/stream/cu31924073798666/cu31924073798666_djvu.txt","George Thompson, The War in Paraguay"],"1869. Engenheiro no exército de López. Principal fonte sobre os paraguaios, sobretudo o capítulo V."],
  [1,["https://archive.org/stream/seveneventfulyea00mast/seveneventfulyea00mast_djvu.txt","George Masterman, Seven Eventful Years in Paraguay"],"Boticário inglês em Assunção."],
  [1,["https://archive.org/stream/lettersfrombattl00burt/lettersfrombattl00burt_djvu.txt","Richard Burton, Letters from the Battle-fields of Paraguay"],"1870. Viu os campos em 1868, depois de Tuiuti."],
  [1,["https://www2.camara.leg.br/legin/fed/decret/1824-1899/decreto-3371-7-janeiro-1865-554492-publicacaooriginal-73111-pe.html","Decreto 3.371, de 7 de janeiro de 1865"],"Cria os Voluntários da Pátria e a chapa do braço."],
  [1,["https://commons.wikimedia.org/wiki/File:Brazilian_corporal_of_the_1st_Fatherland_Volunteer_battalion.jpg","Fotografia de um furriel do 1º de Voluntários"],"1865, Wikimedia Commons."],
  [2,["https://bndigital.bn.gov.br/projetos/guerradoparaguai/artigos/Adler%20Uniformes%20da%20Guerra%20do%20Paraguai.pdf","Adler Homero Fonseca de Castro, Uniformes da Guerra do Paraguai"],"Biblioteca Nacional. Principal fonte sobre os brasileiros."],
  [2,["https://bndigital.bn.gov.br/projetos/guerradoparaguai/artigos/Adler%20Armamento%20da%20Guerra%20do%20Paraguai.pdf","Adler Homero Fonseca de Castro, Notas sobre o armamento"],"Alcances, calibres e compras de armas."],
  [2,["https://www.franca.unesp.br/Home/Pos-graduacao/leandrojose.pdf","Leandro José Clemente Gonçalves, dissertação na UNESP"],"2009. Tática, artilharia de Mallet e cavalaria."],
  [2,["https://www.redalyc.org/pdf/770/77023761004.pdf","Hendrik Kraay, sobre as companhias de zuavos"],"Afro-Ásia 46, 2012."],
  [2,["https://www.tumblr.com/cuirassier/176777109092/brazilian-infantry-from-the-book-armies-of-the","Gabriele Esposito e Giuseppe Rava, pranchas da infantaria brasileira"],"Lidas numa reprodução das legendas, não no livro."],
  [2,["https://en.wikipedia.org/wiki/Volunt%C3%A1rios_da_P%C3%A1tria","Wikipedia, Voluntários da Pátria"],"Usada para a proporção de ex-escravizados e os corneteiros."],
];
