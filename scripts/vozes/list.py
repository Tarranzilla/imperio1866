import json,random
random.seed(7)
pt=dict(
fala=["Tá frio hoje, hein?","Cadê a água?","Olha lá, do outro lado.","Me dá fogo aí, companheiro.","Será que eles vêm?","Que saudade de casa...","Veio carta pra mim?","Essa lama não acaba nunca.","Tô com uma fome danada.","Que Deus nos ajude.","Não dormi nada essa noite.","Guarda esse cartucho, homem.","Ele disse que sai carne seca.","Firme, rapaz. Firme.","Meu pé tá em carne viva.","Lá na Bahia faz calor de verdade.","Quando acabar, eu volto pro Ceará.","Você ouviu isso?","Tá quieto demais.","Minha mãe nem sabe que eu tô aqui.","Esse brejo fede.","Empresta a tua faca.","Dizem que o general passou cedo.","Limpa essa arma direito.","Acabou o fumo?","Eu conto um, dois, três... e nada de chuva.","O cabo tá de mau humor hoje.","Ontem levaram o Antônio.","Reza comigo.","Hoje não morre ninguém, tá certo?"],
ordem=["Fogo!","Preparar! Apontar!","Firmes, homens! Firmes!","Cerrar fileiras!","Avante!","Carregar armas!","Mantenham a linha!","Esperem a minha ordem!","Mirem baixo!","Ninguém recua!","Sustentem o fogo!","Olhem o flanco!"],
carga=["Viva o Brasil!","Avança!","Pra cima deles!","Viva o Imperador!","Baioneta neles!","Vamos, vamos, vamos!","Ataca!","À carga!"],
dor=["Ai, minha perna!","Socorro!","Me acertaram!","Não, não, não!","Ai, meu Deus!","Padioleiro! Aqui!","Mãe!","Me ajuda, pelo amor de Deus!","Meu braço! Meu braço!","Não me deixa aqui!","Ai! Ai! Ai!"],
gemido=["Água... água...","Dói muito...","Minha mãe...","Tá tudo escuro...","Não quero morrer...","Alguém... por favor...","Ai... ai... ai..."])
es=dict(
fala=["Que calór, compadrê.","Dónde está el água?","Mira allá, el ôtro ládo.","Já viênen los cambás.","Umbaeichapá, tchê irú.","Iporã, iporã.","Tengo âmbre, ermáno.","Quánto fálta para la nôtche?","No te duêrmas.","Que bárro maldíto.","Nhandejára nos cuíde.","Mi mádre reza por mi.","Aguántcha um pôco mas.","Escutchaste êsso?","Dáme um pôco de iérba.","El mariscál nos míra.","Guárda la pólvora séca.","Tchê róga mombyrí etê."],
ordem=["Fuêgo!","Adelánte!","Firmes, carárro!","Apúnten!","Cárga!","Cérren las fílas!","Nadie retrocéde!","Al flánco!"],
carga=["Viva la República!","Viva el Mariscál!","Muêran los cambás!","A êlhos!","Adelánte, mutchátchos!","Independência o muêrte!"],
dor=["Ái, mi piêrna!","Socôrro!","Me diêron!","Ái, Diôs mio!","Mamá!","Aiúdame, ermáno!","No me dêjes!"],
gemido=["Água... água...","Me duêle...","Mamá...","No quiêro morír...","Tchê memby..."])
raw=["Aaaaaaaaah!","Aaaaaaaai!","Nããããããão!","Uuuuuuugh!","Aaaaaargh!","Ôôôôôôh!","Êêêêêêh!","Haaaaaaa!"]
L=[]
def add(k,s,t,n,rate,pitch,vol):
    for j in range(n): L.append(dict(id=f"{len(L):04d}",k=k,s=s,t=t,rate=random.choice(rate),pitch=random.choice(pitch),vol=vol))
for s,d in enumerate((pt,es)):
    for t in d["fala"]: add("fala",s,t,2,["-12%","-4%","+4%"],["-22%","-15%","-8%"],"medium")
    for t in d["ordem"]: add("ordem",s,t,2,["-6%","0%","+5%"],["-10%","-4%","+2%"],"x-loud")
    for t in d["carga"]: add("carga",s,t,3,["-4%","+6%"],["-6%","0%","+6%"],"x-loud")
    for t in d["dor"]: add("dor",s,t,2,["-8%","+4%"],["-4%","+4%","+10%"],"x-loud")
    for t in d["gemido"]: add("gemido",s,t,2,["-38%","-28%"],["-20%","-12%"],"soft")
for t in raw: add("vogal",2,t,3,["-30%","-12%","+5%"],["-12%","0%","+12%"],"x-loud")
json.dump(L,open("list.json","w",encoding="utf8"),ensure_ascii=False); print(len(L))
