# Desenha as figuras do estudo a partir de estudos/inteligencia/dados. Uso: python estudos/inteligencia/figuras.py
import json, os
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dados"); P = os.path.join(A, "..", "..", "..", "public", "referencia", "inteligencia")
INK, INK2, PAPEL, REGRA, AZUL, OCRE, VERM = "#2a2118", "#665640", "#f1e7cb", "#a8956c", "#1f3c6c", "#b8690f", "#a3271c"
F = 'font-family="Archivo Narrow,Arial Narrow,Arial,sans-serif"'
def grava(n, w, h, c): open(os.path.join(P, n), "w", encoding="utf8", newline="\n").write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" {F} font-size="21" fill="{INK}"><rect width="{w}" height="{h}" fill="{PAPEL}"/>{c}</svg>')
def tx(x, y, s, **k): return f'<text x="{x:.1f}" y="{y:.1f}" ' + " ".join(f'{a.replace("_", "-")}="{b}"' for a, b in k.items()) + f'>{s}</text>'

# 1. A notícia correndo numa companhia
o = json.load(open(os.path.join(A, "onda.json"))); G = {g["id"]: g for g in o["gente"]}; S = {f["id"]: f for f in o["fatos"]}
T = {g["id"]: g for g in o["fora"]}; TD = [*G.values(), *T.values()]; x0, x1 = min(g["x"] for g in TD), max(g["x"] for g in TD); z0, z1 = min(g["z"] for g in TD), max(g["z"] for g in TD)
Q = [0, 0.3, 1.2, 2.7]; W, H, m, top = 1100, 500, 16, 74; w = (W - m * 5) / 4; h = 350; e = min((w - 34) / (x1 - x0), (h - 50) / (z1 - z0)); c = ""
for i, t in enumerate(Q):
    ox = m + i * (w + m); px = lambda g: ox + (w - (x1 - x0) * e) / 2 + (g["x"] - x0) * e; pz = lambda g: top + (h - (z1 - z0) * e) / 2 + (g["z"] - z0) * e
    sab = [k for k in S if S[k]["t"] <= t + 0.01]; c += f'<rect x="{ox}" y="{top}" width="{w}" height="{h}" fill="none" stroke="{REGRA}"/>' + tx(ox, 34, f"{str(t).replace('.', ',')} s", font_size=30, font_weight=700) + tx(ox, 60, f"{len(sab)} de {len(G)} sabem", fill=INK2)
    for k in sab:
        b = S[k]["por"]
        q = G.get(b) or T.get(b)
        if q: c += f'<line x1="{px(q):.1f}" y1="{pz(q):.1f}" x2="{px(G[k]):.1f}" y2="{pz(G[k]):.1f}" stroke="{AZUL}" stroke-width="1.6" opacity=".45"/>'
    for k, g in T.items():
        if any(S[j]["por"] == k for j in sab): c += f'<rect x="{px(g) - 7:.1f}" y="{pz(g) - 7:.1f}" width="14" height="14" fill="{INK2}" stroke="{INK}" stroke-width="1.5"/>'
    for k, g in G.items():
        viu = k in sab and not S[k]["bocas"]; cor = OCRE if viu else AZUL if k in sab else PAPEL; r = 9 if g["cap"] else 6
        c += f'<circle cx="{px(g):.1f}" cy="{pz(g):.1f}" r="{r}" fill="{cor}" stroke="{INK}" stroke-width="{3 if g["cap"] else 1.5}"/>'
y = H - 32; X = m
for cor, r, s, n in [(OCRE, 7.5, 1.5, "viu o inimigo"), (AZUL, 7.5, 1.5, "ouviu"), (PAPEL, 7.5, 1.5, "ainda não sabe"), (PAPEL, 11, 3, "o capitão")]:
    c += f'<circle cx="{X + 11}" cy="{y - 7}" r="{r}" fill="{cor}" stroke="{INK}" stroke-width="{s}"/>' + tx(X + 30, y, n); X += 62 + len(n) * 10
c += f'<rect x="{X + 4}" y="{y - 14}" width="14" height="14" fill="{INK2}" stroke="{INK}" stroke-width="1.5"/>' + tx(X + 30, y, "homem de outra companhia")
grava("onda.svg", W, H, c)

# 2. Quanto vale combinar
R = {}
for l in open(os.path.join(A, "combinar.jsonl"), encoding="utf8"): d = json.loads(l); R.setdefault(d["nome"], []).append(d)
N = [("juntas, de frente", "Juntas, de frente"), ("a segunda 15 s depois", "A segunda sai 15 s depois"), ("a segunda 30 s depois", "A segunda sai 30 s depois"), ("a segunda 60 s depois", "A segunda sai 60 s depois"), ("uma fixa, outra pelo flanco", "Uma fixa e a outra vai pelo flanco, juntas"), ("fixa e flanco, sem combinar a hora", "Fixa e flanco, com 60 s de atraso"), ("uma companhia só", "Uma companhia só")]
W, H, L, B1, B2, WB = 1100, 550, 385, 400, 725, 240; c = tx(B1, 36, "Vala tomada, em 30 ataques", font_weight=700) + tx(B2, 36, "Atacantes fora de combate", font_weight=700)
for i, (k, n) in enumerate(N):
    D = R[k]; q = sum(d["n"] for d in D); a = sum(d["tomou"] for d in D); b = sum(d["foraBR"] * d["n"] for d in D) / q; tot = D[0]["atacantes"]; y = 62 + i * 68; junto = i in (0, 4)
    c += tx(L, y + 31, n, text_anchor="end"); cor = AZUL if junto else INK2
    c += f'<rect x="{B1}" y="{y + 4}" width="{WB}" height="38" fill="none" stroke="{REGRA}"/><rect x="{B1}" y="{y + 4}" width="{WB * a / q:.1f}" height="38" fill="{cor}"/>' + tx(B1 + WB + 10, y + 31, str(a), font_weight=700)
    c += f'<rect x="{B2}" y="{y + 4}" width="{WB * tot / 48:.1f}" height="38" fill="none" stroke="{REGRA}"/><rect x="{B2}" y="{y + 4}" width="{WB * b / 48:.1f}" height="38" fill="{VERM}" opacity="{1 if junto else .6}"/>' + tx(B2 + WB + 10, y + 31, f"{b:.0f} de {tot}", font_weight=700)
grava("combinar.svg", W, H, c)
