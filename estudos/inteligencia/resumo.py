# Uso: python estudos/inteligencia/resumo.py estudos/inteligencia/dados/partidas.jsonl. Compara cada variante com a sombra (o jogo de hoje) da mesma semente.
import json, sys, statistics as st
R = {}
for l in open(sys.argv[1], encoding="utf8"): d = json.loads(l); R.setdefault(d["modo"], {})[d["semente"]] = d
B = R["sombra"]; md = lambda L: round(st.median(L), 3) if L else None
def dif(S, f): L = [f(S[k]) - f(B[k]) for k in sorted(S) if k in B]; return f"{st.mean(L):+.0f}±{st.stdev(L) / len(L) ** .5:.0f}" if len(L) > 1 else ""
for m, S in sorted(R.items()):
    V = [S[k] for k in sorted(S)]; print(f"\n{m}: {len(V)} batalhas; venceu BR {sum(d['venceu'] == 0 for d in V)}, PY {sum(d['venceu'] == 1 for d in V)}, sem fim {sum(d['venceu'] < 0 for d in V)}; duração mediana {md([d['t'] for d in V])} s, de {min(d['t'] for d in V)} a {max(d['t'] for d in V)}; vencedores {[(d['semente'], d['venceu'], d['t']) for d in V]}")
    W = [d for d in V if d["aos220"]]
    for i, n in enumerate(("BR", "PY")): print(f"   baixas {n} aos 220 s: {st.mean(d['aos220'][i] for d in W):.0f} ({dif(S, lambda d: d['aos220'][i])}) em {len(W)}; no fim {st.mean(d['baixas'][i] for d in V):.0f}")
    print(f"   fugiram {st.mean(d['fugiram'] for d in V):.0f} ({dif(S, lambda d: d['fugiram'])})", {k: md([d[k] for d in V]) for k in ("justos", "perto", "velha", "tirosCegos", "vazias", "msMente", "msPasso", "socorros", "cartuchos")}, "por minuto:", {k: md([d[k] / d["t"] * 60 for d in V]) for k in ("falas", "luto", "mensageiros")}, "qg", [md([d["qg"][i] for d in V]) for i in (0, 1)])
# quem viu e quem ouviu, na sombra: [t0, homens, viram, ouviram, capitão s, bocas do capitão, metade s, mais bocas, comando s]
L = [c for d in B.values() for c in d["lista"]]; q = lambda V, p: sorted(V)[int((len(V) - 1) * p)] if V else None
for n, G in (("abertura (até 15 s)", [c for c in L if c[0] <= 15]), ("depois", [c for c in L if c[0] > 15])):
    v, o = sum(c[2] for c in G), sum(c[3] for c in G); voz = [c for c in G if c[3] > c[2]]; cap = [c for c in G if c[4] >= 0]
    print(f"\n{n}: {len(G)} casos; viram {v}, ouviram {o} ({o / max(1, v + o):.0%}); decididos pela voz {len(voz)}, metade em {[c[6] for c in voz]}, bocas {[c[7] for c in voz]}")
    print("   capitão:", [q([c[4] for c in cap], p) for p in (.5, .9)], f"viu sozinho em {sum(c[5] == 0 for c in cap)} de {len(cap)}", "| metade da companhia:", q([c[6] for c in G if c[6] >= 0], .5), "| comando:", [q([c[8] for c in G if c[8] >= 0], p) for p in (.5, .9)])
