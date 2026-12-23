"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { MODELOS, type Modelo } from "@/lib/referencia/modelos";
import type { Vitrine as Motor } from "@/lib/referencia/vitrine";

const GRUPOS = [...new Set(MODELOS.map((m) => m.grupo))], EXERCITO = ["Brasil", "Paraguai"] as const;
const inicial = (m: Modelo) => ({ acao: m.acoes?.[0][0] ?? "", nivel: m.tipo === "prototipo" ? "0" : "alto", lado: 0 as 0 | 1 });

export default function Vitrine() {
  const caixa = useRef<HTMLDivElement>(null), tela = useRef<HTMLCanvasElement>(null), motor = useRef<Motor | null>(null), arrasta = useRef<[number, number] | null>(null);
  const [m, setM] = useState(MODELOS[0]), [o, setO] = useState(inicial(MODELOS[0])), [pronto, setPronto] = useState(false), [tris, setTris] = useState<number | null>(null), [aviso, setAviso] = useState("Abrindo a vitrine…"), [malha, setMalha] = useState(false);
  const abre = (id: string, marca = true) => { const q = MODELOS.find((x) => x.id === id); if (!q) return; setM(q); setO(inicial(q)); if (marca) history.replaceState(null, "", "#" + id); };

  useEffect(() => {
    let vivo = true, q = 0, antes = 0; const doLink = () => abre(location.hash.slice(1), false); doLink(); addEventListener("hashchange", doLink);
    const c = caixa.current!, roda = (e: WheelEvent) => { if (!e.ctrlKey && document.activeElement !== tela.current) return; e.preventDefault(); motor.current?.aproxima(e.deltaY > 0 ? 1.1 : 0.9); }; c.addEventListener("wheel", roda, { passive: false });
    import("@/lib/referencia/vitrine").then(({ Vitrine: V }) => {
      if (!vivo) return; motor.current = new V(tela.current!); setPronto(true);
      const volta = (t: number) => { q = requestAnimationFrame(volta); const dt = Math.min(0.05, (t - antes) / 1000); antes = t; motor.current?.quadro(dt, c.clientWidth, c.clientHeight); }; q = requestAnimationFrame(volta);
    }).catch((e) => { console.error(e); setAviso("O 3D não abriu neste navegador."); });
    return () => { vivo = false; cancelAnimationFrame(q); removeEventListener("hashchange", doLink); c.removeEventListener("wheel", roda); motor.current?.fim(); motor.current = null; };
  }, []);
  useEffect(() => {
    if (!pronto || !motor.current) return; let vale = true; setAviso("Montando…"); setTris(null);
    const t = setTimeout(() => motor.current?.mostra(m, o).then((n) => { if (vale && n !== null) { setTris(n); setAviso(""); } }).catch((e) => { console.error(e); if (vale) setAviso("Este modelo não pôde ser montado."); }), 30);
    return () => { vale = false; clearTimeout(t); };
  }, [m, o, pronto]);
  useEffect(() => { if (pronto) motor.current?.malha(malha); }, [malha, pronto]);

  const lista = useMemo(() => GRUPOS.map((g) => [g, MODELOS.filter((x) => x.grupo === g)] as const), []);
  const escolha = (nome: string, L: [string, string][], v: string, set: (v: string) => void) => <label className="campo">{nome}<select value={v} onChange={(e) => set(e.target.value)}>{L.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>;
  return (
    <div className="vitrine">
      <label className="campo qual">Modelo<select value={m.id} onChange={(e) => abre(e.target.value)}>{lista.map(([g, L]) => <optgroup key={g} label={g}>{L.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>)}</select></label>
      <nav className="lista" aria-label="Modelos">{lista.map(([g, L]) => <section key={g}><h3>{g}</h3>{L.map((x) => <button key={x.id} aria-pressed={x === m} onClick={() => abre(x.id)}>{x.nome}</button>)}</section>)}</nav>
      <div className="palco" ref={caixa}>
        <canvas ref={tela} tabIndex={0} aria-label={`${m.nome} em 3D. Setas giram, mais e menos aproximam`}
          onPointerDown={(e) => { arrasta.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerUp={() => { arrasta.current = null; }} onPointerCancel={() => { arrasta.current = null; }}
          onPointerMove={(e) => { const a = arrasta.current; if (!a) return; motor.current?.girar((e.clientX - a[0]) * 0.01, (e.clientY - a[1]) * 0.006); arrasta.current = [e.clientX, e.clientY]; }}
          onKeyDown={(e) => { const G = motor.current, k = e.key; if (!G) return; if (k === "ArrowLeft") G.girar(-0.15); else if (k === "ArrowRight") G.girar(0.15); else if (k === "ArrowUp") G.girar(0, 0.1); else if (k === "ArrowDown") G.girar(0, -0.1); else if (k === "+" || k === "=") G.aproxima(0.9); else if (k === "-") G.aproxima(1.1); else return; e.preventDefault(); }} />
        <p role="status">{aviso || "Arraste para girar"}</p>
        <div className="lupa"><button aria-label="Aproximar" onClick={() => motor.current?.aproxima(0.85)}>+</button><button aria-label="Afastar" onClick={() => motor.current?.aproxima(1.18)}>−</button></div>
      </div>
      <div className="ficha">
        <h2>{m.nome}</h2><p>{m.texto}</p>
        {m.lados && m.lados.length > 1 && <div className="lados" role="group" aria-label="Exército">{m.lados.map((l) => <button key={l} aria-pressed={o.lado === l} onClick={() => setO({ ...o, lado: l })}>{EXERCITO[l]}</button>)}</div>}
        {m.acoes && m.acoes.length > 1 && escolha(m.papel === "musico" ? "Instrumento" : m.tipo === "peca" ? "Estado" : m.tipo === "prototipo" ? "Pose" : "O que está fazendo", m.acoes, o.acao, (acao) => setO({ ...o, acao }))}
        {m.niveis && escolha(m.tipo === "prototipo" ? "Detalhe" : "Nível gráfico", m.niveis, o.nivel, (nivel) => setO({ ...o, nivel }))}
        <button className="malha" aria-pressed={malha} onClick={() => setMalha(!malha)}>{malha ? "Esconder a malha" : "Mostrar a malha"}</button>
        <dl>{tris !== null && <div><dt>Triângulos</dt><dd>{tris.toLocaleString("pt-BR")}</dd></div>}{m.dados.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}<div><dt>Código</dt><dd><code>{m.arquivo}</code></dd></div></dl>
      </div>
    </div>
  );
}
