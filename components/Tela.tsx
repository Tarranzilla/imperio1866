"use client";
// Tela da batalha em três distâncias: o campo quase limpo, uma barra para o que está escolhido e o quadro do exército (Tab).
import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import type { Game } from "@/lib/render/game";
import { AMMO, CAP } from "@/lib/sim/supply";
import { WORKS, type Kind, type Trench } from "@/lib/sim/terrain";
import { SOUND, TUNES, type Tune } from "@/lib/sim/band";
import { LEAD } from "@/lib/sim/sim";
import { clock, enfermeiroDe, esta, fatoEm, feridaDe, jeitoDe, nameOf, porque, postoEm, pracaDe, situacao, stateOf, statusOf, story } from "@/lib/names";
import { POSTOS } from "@/lib/sim/postos";
import { BARRIS, type Barril } from "@/lib/sim/barril";
import { antesDe } from "@/lib/sim/oficios";
import { famaDe, nivelDe } from "@/lib/sim/vida";
import { ROTINA } from "@/lib/sim/gente";
import type { Box, Company, FireMode, Form, OrderKind, Side } from "@/lib/sim/types";

export type Click = (f: () => void) => (e: MouseEvent<HTMLElement>) => void;
type P = { g: Game; click: Click };

export const ORDERS: { k: OrderKind; key: string; name: string; tip: string }[] = [
  { k: "move", key: "Z", name: "Marchar", tip: "Clique no destino. Arraste para definir frente e largura da linha." },
  { k: "attack", key: "X", name: "Atacar", tip: "O batalhão reparte as companhias: duas fixam, uma flanqueia, uma fica em reserva." },
  { k: "hold", key: "C", name: "Firmar", tip: "Para onde está e aproveita a cobertura do terreno." },
  { k: "entrench", key: "V", name: "Entrincheirar", tip: "Clique e arraste. Trace quantas quiser: a tropa cava na ordem. Aro amarelo: engatado. R muda a barreira de lado, ou a põe dos dois lados. Botão direito termina." },
  { k: "charge", key: "B", name: "Baioneta", tip: "Carga sobre a companhia inimiga mais próxima à vista." },
  { k: "retreat", key: "N", name: "Recuar", tip: "Clique no ponto de retirada." },
];
const BUILD: [Kind, string][] = [[0, "Vala, cavada três vezes mais depressa que pela infantaria."], [1, "Gabiões de vime cheios de terra: abrigo sobre o chão, onde não dá tempo ou não convém cavar."], [2, "Estacas apontadas: quem carrega contra elas perde quase todo o passo. Ponha diante de uma trincheira."], [3, "Arraste de uma margem à outra. A tropa atravessa a seco."]];
const FORMS: [Form, string, string][] = [["linha", "Linha", "Concentra o fogo e segura a cavalaria."], ["atiradores", "Atiradores", "Espalhados, sofrem menos."], ["coluna", "Coluna", "Estreita, boa para marchar."]];
const FIRES: [FireMode, string, string][] = [["livre", "Fogo à vontade", "Cada um atira quando tem alvo."], ["perto", "Fogo de perto", "Segura o fogo até 55 m."], ["salva", "Fogo por salva", "Todos esperam a ordem de fogo (G)."]];
const TIPS: Record<Tune, string> = { samba: "Batuque de guerra: a moral sobe mais e volta mais depressa.", dobrado: "Marcha de guerra: a tropa cansa menos e marcha até 14% mais rápido.", tambores: "Tambores de ataque: o medo do fogo passa mais depressa e a carga inimiga assusta menos." };
const DESCANSO = [["turnos", "Por turnos", "Uma parte dorme e come enquanto o resto vigia; à noite, até metade. Com inimigo perto, saem poucos de cada vez e dormem atrás da linha."], ["todos", "Todos", "Todos vão dormir e comer, se não houver inimigo perto. Deixa a posição quase vazia."], ["vigilia", "Vigília", "Ninguém sai do posto. Quem passar do limite cai de sono."]] as const;
const phase = (l: number, h: number) => (l < 0.1 ? "noite" : l > 0.9 ? "dia" : h < 12 ? "amanhece" : "anoitece");
const moral = (m: number) => (m >= 62 ? "Moral firme" : m >= 45 ? "Moral abalada" : m >= 28 ? "Moral muito abalada" : "Prestes a fugir");
const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
const nome = (c: Company) => `${c.name} do ${c.b.short}`;
/** Frase no plural certo: `n` fica no lugar do #. */
const conta = (n: number, um: string, mais: string) => (n === 1 ? um : mais).replace("#", String(n));
const balas = (c: Company) => { let n = 0, k = 0; for (const m of c.men) if (m.st === "ok") { n += m.ammo; k++; } return k ? n / k : 0; };

/** O que está errado com a companhia, do pior para o menos grave. Vazio quando ela está bem. */
function males(c: Company): string[] {
  const L: string[] = []; if (c.shaky) L.push("prestes a debandar"); if (c.cd < 20) L.push("inimigo à baioneta"); if (c.sup >= 0.45) L.push("pregada ao chão"); if (c.routing) L.push(conta(c.routing, "# homem em fuga", "# homens em fuga"));
  if (!c.cap && c.active > 3) L.push("sem comando"); const b = c.band ? 99 : balas(c); if (b < 6) L.push(b < 1 ? "sem cartuchos" : "poucos cartuchos"); if (c.sleep < 0.3) L.push("com sono"); if (c.food < 0.3) L.push("com fome"); if (c.fat >= 0.5) L.push("exausta"); return L;
}
const grave = (c: Company) => c.shaky || c.sup >= 0.45 || (!c.band && balas(c) < 1);

// ---------- alto da tela ----------
export function Placar({ g, click, mapa }: P & { mapa?: ReactNode }) {
  const S = g.sim, v = (q: number) => (q === 0.5 ? "½×" : `${q}×`); return (
    <header className="placar">
      <b className="br" title="Pontos do Brasil. Quem chega a 1000 vence."><span className="so">Brasil </span>{Math.floor(S.score[0])}</b>
      <strong title={S.light < 0.5 ? "No escuro se enxerga e se acerta menos" : undefined}>{clock(S.hour)}<small>{phase(S.light, S.hour)}</small></strong>
      <div className="vel" role="group" aria-label="Velocidade">{[0.5, 1, 2, 4].map((q) => <button key={q} data-on={g.speed === q} aria-pressed={g.speed === q} onClick={click(() => { g.speed = q; })}>{v(q)}</button>)}</div>
      <button data-on={g.paused} onClick={click(() => { g.paused = !g.paused; })} title="Espaço">{g.paused ? "Continuar" : "Pausar"}</button>
      <button onClick={click(() => { g.menu = true; })}>Menu</button>
      <b className="py" title="Pontos do Paraguai. Quem chega a 1000 vence.">{Math.floor(S.score[1])}<span className="so"> Paraguai</span></b>{mapa}
    </header>);
}

/** Medidor ligado no menu: quadros por segundo, o quadro mais demorado e a memória. */
export function Desempenho({ g }: { g: Game }) {
  const m = g.medidor, mb = (v: number) => (v >= 1000 ? `${(v / 1024).toFixed(1).replace(".", ",")} GB` : `${v} MB`); if (!m.on) return null;
  return <dl className="medidor vidro"><div title="Quadros por segundo no último segundo"><dt>FPS</dt><dd data-ruim={m.fps > 0 && m.fps < 30}>{m.fps || "…"}</dd></div><div title={`O quadro mais demorado dos últimos 3 segundos. No processador, em média: batalha ${m.batalha.toFixed(1)} ms, desenho ${m.desenho.toFixed(1)} ms`}><dt>Pior quadro</dt><dd>{m.pior} ms</dd></div><div title={m.memoria === null ? "Este navegador não informa a memória da página. O Chrome e o Edge informam." : "Memória do computador usada pelo jogo"}><dt>Memória</dt><dd>{!m.fps ? "…" : m.memoria === null ? "sem dado" : mb(m.memoria)}</dd></div><div title="Calculada pelas malhas, texturas e telas do jogo"><dt>Vídeo, cerca de</dt><dd>{m.video ? mb(m.video) : "…"}</dd></div>{g.folga.reduzido && <div title="A qualidade automática reduziu a imagem ou o detalhe dos soldados distantes para o jogo não engasgar. Desligue no menu, se preferir."><dt>Imagem</dt><dd>{g.folga.nivel.placa ? `${Math.round(g.folga.escala * 100)}%` : "leve ao longe"}</dd></div>}</dl>;
}

const BARREIRA = ["no lado de sempre", "no lado oposto", "dos dois lados"], R_FAZ = ["passa para o lado oposto", "faz dos dois lados", "volta ao lado de sempre"];
/** Recados sobre o que o jogador está fazendo agora: pausa, mira de uma ordem, obra a entregar. */
export function Dica({ g }: { g: Game }) {
  const S = g.sim; return (<>
    {g.paused && S.winner < 0 && <p>Em pausa. As ordens dadas agora começam quando você continuar.</p>}
    {g.armed && <p>{g.armed === "entrench" && g.kind ? `${WORKS[g.kind]}: arraste o traçado.${g.kind < 3 ? "" : " Vá de uma margem à outra."}` : g.armed === "entrench" ? "Trincheira: clique e arraste. Trace quantas quiser." : ORDERS.find((o) => o.k === g.armed)?.tip}{g.armed === "entrench" && g.kind < 3 && <> Barreira <b>{BARREIRA[g.lado]}</b>; <kbd>R</kbd> {g.kind === 2 && g.lado ? R_FAZ[2] : R_FAZ[g.lado]}.</>}{g.armed === "entrench" && g.kind < 2 ? " Shift traça sem engatar." : ""} <kbd>Esc</kbd> cancela.</p>}
    {g.giving && <p>Clique na companhia que vai assumir esta obra, no campo ou na faixa de baixo. <kbd>Esc</kbd> cancela.</p>}
    {g.placing === "caixa" && <p>Clique onde quer a caixa. Perto de uma trincheira, ela encosta sozinha. Shift põe várias. <kbd>M</kbd> troca por barril de água, <kbd>Esc</kbd> cancela.</p>}
    {g.placing === "barril" && <p>Clique onde quer o barril de água ({conta(g.sim.barris.resta(g.side), "resta #", "restam #")}). Perto de uma trincheira, ele encosta sozinho. Shift põe vários. <kbd>Esc</kbd> cancela.</p>}
    {g.gunAim && <p>Clique no centro da área, ou arraste para escolher o tamanho. <kbd>Esc</kbd> cancela.</p>}
    {g.mudando && <p>Clique com o botão direito no novo lugar do posto. <kbd>Esc</kbd> cancela.</p>}
    {g.gunMove && <p>Clique onde quer assentar o canhão. <kbd>Esc</kbd> cancela.</p>}
  </>);
}

/** Só as notícias que mudam uma decisão, por poucos segundos de relógio. As outras ficam no diário. */
export function Noticias({ g, click }: P) {
  const agora = performance.now(); return <ol className="noticias" aria-live="polite">{g.msgs.filter((m) => m.grave && agora - m.r < 9000).slice(-3).map((m) => <li key={m.id} className={m.tone}><button title="Ver no campo" onClick={click(() => { g.abre(null); g.look(m.x, m.z); })}>{m.text}</button></li>)}</ol>;
}

/** Tudo o que espera uma resposta do jogador, num lugar só: pedidos dos capitães e problemas com o botão que os resolve. */
export function Pede({ g, click, pesado }: P & { pesado?: { nome: string; troca: () => void; cala: () => void } | null }) {
  const L = g.pedidos, t = g.sim.t, A = g.avisos.lista(g).slice(0, Math.max(0, 3 - L.length)), chave = [...L, ...A].map((q) => q.id).join() + (pesado ? " pesado" : ""), pilha = useRef({ chave: "", h: 0 });
  if (pilha.current.chave !== chave) pilha.current = { chave, h: performance.now() };
  const firme = (f: () => void) => click(() => { if (performance.now() - pilha.current.h > 400) f(); }); // a pilha acabou de andar: o clique era para o cartão de antes
  return (
    <ol className="pede" aria-label="Pedidos e problemas" aria-live="polite">
      {L.map((q) => <li key={q.id}>
        <button className="txt" title="Ver no campo" onClick={click(() => { g.abre(null); g.look(q.x, q.z); })}>{q.texto.replace(/\.\.$/, ".")}</button>
        <div>{q.botoes.map((b, i) => <button key={b.r} data-first={i === 0} onClick={click(() => g.atende(q, b.r))}>{b.rotulo}</button>)}</div>
        <i aria-hidden="true"><b style={{ width: `${Math.max(0, Math.min(100, (100 * (q.fim - t)) / (q.fim - q.t)))}%` }} /></i>
      </li>)}
      {A.map((q) => <li key={q.id} className="mal">
        <button className="txt" title="Ver no campo" onClick={click(() => { g.abre(null); g.look(q.x, q.z); })}>{q.texto}</button>
        <div><button data-first onClick={firme(() => g.avisos.atende(q, g))}>{q.rotulo}</button><button onClick={firme(() => g.avisos.cala(q.id, 240, t))}>Agora não</button></div>
      </li>)}
      {pesado && <li className="mal"><p>O jogo está pesado para este computador, mesmo com a qualidade automática. Passar para {pesado.nome}?</p><div><button data-first onClick={firme(pesado.troca)}>Passar</button><button onClick={firme(pesado.cala)}>Agora não</button></div></li>}
    </ol>);
}

// ---------- faixa de baixo ----------
/** Um quadrinho por batalhão, com um traço por companhia; sob o cursor, abre a lista delas. */
export function Faixa({ g }: { g: Game }) {
  const S = g.sim, sel = g.sel, [quieta, setQuieta] = useState(-1); return ( // depois do clique a lista se recolhe, para não cobrir a barra que acabou de abrir
    <nav className="faixa-b" aria-label="Batalhões">
      {S.bats.filter((b) => b.side === g.side).map((b, i) => { const n = b.co.reduce((a, c) => a + c.active, 0), L = b.co.filter((c) => c.active); return (
        <section key={b.id} data-quieta={quieta === b.id} onPointerLeave={() => setQuieta(-1)} data-sel={L.length > 0 && L.every((c) => sel.has(c))} data-fim={!n}>
          <div className="lista">{b.co.map((c) => { const q = males(c); return <button key={c.id} className="co" data-sel={sel.has(c)} data-mal={c.active > 0 && grave(c)} disabled={!c.active} onPointerEnter={() => { g.sobre = c; }} onPointerLeave={() => { if (g.sobre === c) g.sobre = null; }} onClick={(e) => { g.pick(c, e.shiftKey, false); e.currentTarget.blur(); }} onDoubleClick={() => g.look(c.cx, c.cz)}><span>{c.band ? "Banda" : c.name}</span><em>{!c.band && c.music > 0.1 ? "♪ " : ""}{q[0] ?? statusOf(c)}</em><b>{c.active}</b></button>; })}</div>
          <button className="bat" disabled={!n} onClick={(e) => { g.pickBat(i, e.shiftKey); setQuieta(b.id); e.currentTarget.blur(); }}><span><kbd>{b.eng ? 6 : b.cav ? 0 : b.band ? "," : i + 1}</kbd>{b.band ? "Banda" : b.eng || b.cav ? b.name : b.short}<b>{n}</b></span>
            <i aria-hidden="true">{b.co.map((c) => <u key={c.id} style={{ ["--v" as string]: `${(100 * c.active) / c.n0}%` }} data-sel={sel.has(c)} data-mal={c.active > 0 && grave(c)} />)}</i></button>
        </section>); })}
      {g.groups.map((q, i) => { const L = q.filter((c) => c.active); return L.length ? <button key={i} className="grupo" data-on={sel.size === L.length && L.every((c) => sel.has(c))} title={g.who(L)} onClick={(e) => { g.pickGroup(i); e.currentTarget.blur(); }}><kbd>{i + 7}</kbd>{L.length} cia{L.length === 1 ? "" : "s"}.</button> : null; })}
    </nav>);
}

/** Proteção, tiros e névoa, atrás de um botão; a legenda da proteção aparece com ela ligada. */
export function Camadas({ g, click }: P) {
  return (
    <div className="camadas">
      {g.layers.cover && <ul className="legend"><li data-c="0">Protegido</li><li data-c="1">Em parte</li><li data-c="2">Exposto</li></ul>}
      {g.camadas && <div className="abre">{([["cover", "Proteção", "P"], ["shots", "Trajetória dos tiros", "T"], ["fog", "Névoa de guerra", "J"]] as const).map(([k, n, key]) => <button key={k} className="layer" role="switch" aria-checked={g.layers[k]} onClick={click(() => g.toggle(k))}><i />{n}<kbd>{key}</kbd></button>)}</div>}
      <button className="vidro" aria-expanded={g.camadas} onClick={click(() => { g.camadas = !g.camadas; })}>Camadas</button>
    </div>);
}

export function Carta({ g, map }: { g: Game; map: RefObject<HTMLCanvasElement | null> }) {
  const no = (e: { currentTarget: HTMLCanvasElement; clientX: number; clientY: number }) => { const r = e.currentTarget.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 520, ((e.clientY - r.top) / r.height) * 400] as const; };
  return <canvas ref={map} width={312} height={240} className="carta" aria-label="Carta do campo" onPointerDown={(e) => { const [x, z] = no(e); if (e.button === 2) g.issue("move", x, z, {}, e.shiftKey); else g.look(x, z); }} onPointerMove={(e) => { if (e.buttons & 1) g.look(...no(e)); }} onContextMenu={(e) => e.preventDefault()} />;
}

const VISTO = "tuiuti-tab";
/** Botão do quadro do exército. Quem nunca o abriu vê para que serve. */
export function BotaoExercito({ g, click }: P) {
  const [novo, setNovo] = useState(false), aberta = !!g.folha;
  useEffect(() => { try { setNovo(!localStorage.getItem(VISTO)); } catch { /* sem armazenamento: sem lembrete */ } }, []);
  useEffect(() => { if (!aberta) return; setNovo(false); try { localStorage.setItem(VISTO, "1"); } catch { /* idem */ } }, [aberta]);
  return <div className="exercito">{novo && !aberta && !g.drill && g.sim.winner < 0 && <p>Tropas, munição, saúde, rancho e diário estão aqui.</p>}<button className="vidro" aria-expanded={aberta} data-on={aberta} onClick={click(() => g.abre())}>Exército <kbd>Tab</kbd></button></div>;
}

// ---------- barra do que está escolhido ----------
const Barra = ({ rotulo, titulo, sub, mal, lado, children }: { rotulo: string; titulo: ReactNode; sub?: ReactNode; mal?: string[]; lado?: ReactNode; children?: ReactNode }) => (
  <section className="barra" aria-label={rotulo}><header><h3>{titulo}</h3>{sub && <span>{sub}</span>}{mal && mal.length > 0 && <em title={mal.join(", ")}>{mal.slice(0, 3).join(", ")}</em>}<div>{lado}</div></header>{children}</section>);
const Medida = ({ n, v, t, mal }: { n: string; v: number; t: string; mal?: boolean }) => <div className="medida" data-mal={mal}><span>{n}</span><b>{t}</b><i><u style={{ width: pct(v) }} /></i></div>;

/** Uma coisa por vez, sempre no mesmo lugar: canhão, saúde, caixa, obra, soldado ou tropa. */
export function Escolhido({ g, click }: P) {
  const sel = [...g.sel].filter((c) => c.active > 0), homem = g.man && (g.ficha || !sel.length) && (!sel.length || g.sel.has(g.man.s.c));
  if (g.gunSel.size) return <Battery g={g} click={click} />; if (g.prize) return <Prize g={g} click={click} />; if (g.medSel) return <Saude g={g} click={click} />;
  if (g.box) return "barril" in g.box ? <Agua g={g} b={g.box} click={click} /> : <Caixa g={g} b={g.box} click={click} />; if (g.trench) return <Obra g={g} click={click} />; if (homem) return <Man g={g} click={click} volta={sel.length > 0} />; return sel.length ? <Troop g={g} click={click} L={sel} /> : null;
}

function Troop({ g, click, L }: P & { L: Company[] }) {
  const S = g.sim, one = L.length === 1 ? L[0] : null, n = L.reduce((a, c) => a + c.active, 0), n0 = L.reduce((a, c) => a + c.n0, 0), avg = (f: (c: Company) => number) => L.reduce((a, c) => a + f(c) * c.active, 0) / n;
  const worst = [...L].sort((a, b) => a.mor - b.mor)[0], mor = avg((c) => c.mor), wait = Math.max(0, ...L.map((c) => c.queue.length + c.works.length)), call = L.some((c) => c.rallyT > S.t), near = Math.max(...L.map((c) => S.strays(c))), band = L.every((c) => c.band), riders = L.filter((c) => c.cav), up = riders.some((c) => c.up);
  const mal = one ? males(one) : [...L].sort((a, b) => Number(grave(b)) - Number(grave(a))).map((c) => [c, males(c)[0]] as const).filter(([, m]) => m).slice(0, 2).map(([c, m]) => `${c.name} ${m}`);
  const pl = one && S.mente.on.planos ? S.mente.planos.de(one) : null, par = pl && (pl.a === one ? pl.b : pl.est === "recado" ? null : pl.a); // quem ainda não recebeu o recado não sabe do plano
  const forma = FORMS.find(([k]) => k === L[0].form)!, fogo = FIRES.find(([k]) => k === L[0].fire)!, gira = <T,>(T: readonly (readonly [T, string, string])[], k: T) => T[(T.findIndex((q) => q[0] === k) + 1) % T.length][0];
  const trs = g.trenches().filter((t) => !t.kind && !t.raze), soldado = g.man && g.sel.has(g.man.s.c) ? g.man.s : null;
  return (
    <Barra rotulo="Tropa escolhida" titulo={one ? nome(one) : L.every((c) => c.b === L[0].b) && L.length === L[0].b.co.filter((c) => c.active).length ? L[0].b.name : g.who(L)} sub={<>{n < n0 ? `${n} de ${n0} homens` : `${n} homens`}<i className="moral" data-mal={mor < 45} title={`${moral(mor)}: ${Math.round((mor / 95) * 100)}%`}><u style={{ width: pct(mor / 95) }} /></i>{moral(mor)}</>} mal={mal}
      lado={<>{soldado && <button onClick={click(() => { g.ficha = true; })} title="Ver a ficha deste soldado">{nameOf(soldado)}</button>}<button aria-expanded={g.mais} onClick={click(() => { g.mais = !g.mais; })}>{g.mais ? "Menos" : "Detalhes"}</button></>}>
      <div className="ordens">{ORDERS.map((o) => <button key={o.k} data-on={g.armed === o.k && !(o.k === "entrench" && g.kind)} title={o.tip} onClick={click(() => g.arm(o.k))}>{o.k === "charge" && L.every((c) => c.up) ? "Carregar" : o.name}<kbd>{o.key}</kbd></button>)}
        {!band && <><button className="modo" title={`${forma[2]} Clique para trocar.`} onClick={click(() => g.giraForma())}>{forma[1]}<kbd>F</kbd></button><button className="modo" title={`${fogo[2]} Clique para trocar.`} onClick={click(() => g.setFire(gira(FIRES, L[0].fire)))}>{fogo[1]}</button></>}
        {L.some((c) => c.fire === "salva") && <button className="fogo" onClick={click(() => g.volley())}>Fogo! <kbd>G</kbd></button>}</div>
      <div className="extra">
        {/* com tropas misturadas, os botões de cada arma ficam em Detalhes; as teclas valem sempre */}
        {g.sappers && (g.mais || L.every((c) => c.eng)) && BUILD.map(([k, t]) => <button key={k} data-on={g.armed === "entrench" && g.kind === k} title={t} onClick={click(() => g.build(k))}>{WORKS[k]}</button>)}
        {trs.length > 0 && trs.some((t) => t.up < 1) && <button data-on={trs.some((t) => t.want)} title={`Sacos de areia ${trs.some((t) => t.dois && t.up < 1) ? "nos dois parapeitos. 1 min com a companhia inteira, 2 min" : "no parapeito. 30 s com a companhia inteira, 1 min"} com metade dos homens.`} onClick={click(() => g.improve())}>{trs.some((t) => t.want) ? "Parar os sacos de areia" : "Pôr sacos de areia"} <kbd>U</kbd></button>}
        {riders.length > 0 && (g.mais || riders.length === L.length) && <button title={up ? "Deixam os cavalos e combatem a pé, com a clavina" : "Cada um volta ao seu cavalo"} onClick={click(() => g.ride())}>{up ? "Apear" : "Montar"} <kbd>R</kbd></button>}
        {(near > 0 || call || g.mais) && <button data-on={call} title="O capitão fica de pé e chama por 18 segundos quem foge por perto, até de outras companhias. Não dá com inimigo a menos de 35 m." onClick={click(() => g.rally())}>{call ? "Reagrupando…" : near ? `Reagrupar ${near}` : "Reagrupar"} <kbd>Y</kbd></button>}
        {L.some((c) => c.band) && (g.mais || band) && <>{(Object.keys(TUNES) as Tune[]).map((k) => <button key={k} data-on={S.band.on && S.band.tune === k} title={TIPS[k]} onClick={click(() => g.setTune(k))}>{TUNES[k].name}</button>)}<button data-on={!S.band.on} onClick={click(() => g.setTune(null))}>Calar</button></>}
        {wait > 0 && <button title="Cancela as ordens que ainda não começaram" onClick={click(() => g.clearQueue())}>Limpar fila ({wait})</button>}
        {g.mais && <div role="group" aria-label="Descanso"><span>Descanso</span>{DESCANSO.map(([k, n, tip]) => <button key={k} title={tip} data-on={L.every((c) => c.watch === k)} onClick={click(() => g.setWatch(k))}>{n}</button>)}</div>}
      </div>
      {pl && par && <p><b>Combinado:</b> {pl.k === "fogo" ? <>atirar com {esta(par)} no mesmo alvo.</> : <>carregar com {esta(par)} ao toque.</>}{pl.est === "recado" ? " O mensageiro está a caminho." : ""}</p>}
      {g.mais && <Detalhes g={g} click={click} L={L} one={one} avg={avg} worst={worst} />}
    </Barra>);
}

function Detalhes({ g, click, L, one, avg, worst }: P & { L: Company[]; one: Company | null; avg: (f: (c: Company) => number) => number; worst: Company }) {
  const S = g.sim, G = S.mente.gente, band = L.every((c) => c.band), zz = avg((c) => c.sleep), food = avg((c) => c.food), fat = avg((c) => c.fat), sup = avg((c) => c.sup), am = avg(balas), why = S.mood(worst).slice(0, 3), none = L.filter((c) => !c.cap).length;
  const niveis = S.mente.on.vida && !band ? L.reduce((a, c) => { for (const m of c.men) if (m.st === "ok") a[nivelDe(G.de(m).xp)]++; return a; }, { recruta: 0, feito: 0, veterano: 0 }) : null, aulas = S.mente.licao.aulas.filter((a) => a.t >= 0 && L.includes(a.m.c)).length, voltou = L.reduce((a, c) => a + c.men.filter((m) => m.tours && m.st === "ok").length, 0);
  const nomes = one ? S.mente.vida.nomes[one.side].filter((m) => m.c === one && m.st !== "gone") : [], bed = L.reduce((a, c) => a + c.asleep, 0), eat = L.reduce((a, c) => a + c.eating, 0), riders = L.filter((c) => c.cav), carregados = avg((c) => c.loaded);
  return (
    <div className="detalhes">
      <div className="medidas">
        <Medida n="Sono" v={zz} t={pct(zz)} mal={zz < 0.3} /><Medida n="Comida" v={food} t={pct(food)} mal={food < 0.3} /><Medida n="Cansaço" v={fat} t={fat < 0.2 ? "Descansada" : fat < 0.5 ? "Cansada" : "Exausta"} mal={fat >= 0.5} />
        <Medida n="Sob fogo" v={sup} t={sup < 0.08 ? "Não" : sup < 0.3 ? "Pouco" : sup < 0.55 ? "Muito" : "Pregada ao chão"} mal={sup >= 0.45} />{!band && <Medida n="Cartuchos" v={am / AMMO} t={`${am.toFixed(0)} de ${AMMO}`} mal={am < 6} />}{!band && <Medida n="Carregados" v={carregados} t={pct(carregados)} />}
      </div>
      <p>{one ? (one.cap ? (one.cap === one.men[0] ? "Capitão no comando." : "Um sargento comanda no lugar do capitão.") : one.active > 3 ? `Sem comando. Um sargento assume em ${Math.max(1, Math.ceil(LEAD.wait - one.leadT))} s.` : "Sem comando.") : none ? `${none} sem comando.` : "Todas com comando."}
        {niveis && ` ${conta(niveis.veterano, "# veterano", "# veteranos")}, ${conta(niveis.recruta, "# recruta", "# recrutas")}${aulas ? `, ${aulas} em lição` : ""}.`}{voltou > 0 && ` ${conta(voltou, "# já foi ferido e voltou", "# já foram feridos e voltaram")}.`}{riders.length > 0 && ` ${riders.reduce((a, c) => a + S.cav.mounted(c), 0)} a cavalo.`}{bed > 0 && ` ${bed} dormindo ou a caminho da barraca.`}{eat > 0 && ` ${eat} comendo.`}
      {why.length > 0 && <>{one ? " Pesa na moral: " : ` Mais abalada: ${nome(worst).replace(/\.$/, "")}. `}{why.map((q) => `${q.k} ${q.v > 0 ? "+" : "−"}${Math.abs(Math.round(q.v))}`).join(", ")}.</>}</p>
      {L.some((c) => c.band) && <p>{S.band.playing ? `${S.band.heard()} companhias ouvem. Efeito inteiro até ${SOUND.full} m, some em ${SOUND.end} m. ${TIPS[S.band.tune]}` : S.band.on ? "Parou de tocar: faltam músicos de pé." : "Em silêncio."} <kbd>R</kbd> troca o toque.</p>}
      {nomes.length > 0 && <p className="nomes">Homens de nome: {nomes.map((m) => <button key={m.id} title={`${nameOf(m)}: ${famaDe(G.de(m))}`} onClick={click(() => g.vai(m))}>“{G.de(m).apelido}”{m.st === "ok" ? "" : ` (${stateOf(m).split(",")[0].toLowerCase()})`}</button>)}</p>}
    </div>);
}

/** Quem é o soldado escolhido: o jeito, os amigos, por que faz o que faz e o que já passou. */
function Man({ g, click, volta }: P & { volta: boolean }) {
  const s = g.man!.s, S = g.sim, p = S.mente.gente.de(s), jeito = [pracaDe(s, p, S), ...jeitoDe(s, p)].filter(Boolean), fama = famaDe(p), agora = porque(s, S), ferida = feridaDe(s), seu = S.mente.canto.descreve(s, nameOf), vivo = s.st !== "dead" && s.st !== "gone", D = [...p.diario].sort((a, b) => b.t - a.t).filter((f, i, L) => !ROTINA.has(f.k) || L.slice(0, i).filter((q) => ROTINA.has(q.k)).length < 2).slice(0, g.mais ? 8 : 3); // no máximo duas linhas de rotina
  return (
    <Barra rotulo="Soldado" titulo={nameOf(s)} sub={s.st === "ok" && enfermeiroDe(s, S) ? "Enfermeiro" : stateOf(s, S.mente.on.noticia && S.mente.noticia.vigias.has(s.id))} lado={<>{volta && <button onClick={click(() => { g.ficha = false; })}>Ver a companhia</button>}<button aria-expanded={g.mais} onClick={click(() => { g.mais = !g.mais; })}>{g.mais ? "Menos" : "Detalhes"}</button><button aria-label="Fechar a ficha" onClick={click(() => { g.man = null; g.ficha = false; })}>×</button></>}>
      <div className="ficha">
        <div>
          <p>{p.de.replace(/\.$/, "")}.{jeito.length > 0 && ` ${jeito[0].charAt(0).toUpperCase()}${jeito.join(", ").replace(/, ([^,]*)$/, " e $1").slice(1)}.`}{S.mente.on.oficios && !s.medic && s.rank !== 1 && ` Antes da guerra, era ${antesDe(p.side, p.name)}.`}</p>
          {p.apelido && <p><b>“{p.apelido}”</b> para a companhia: {fama}.</p>}
          {ferida && <p><b>Ferimento:</b> {ferida.charAt(0).toLowerCase() + ferida.slice(1)}.</p>}
          {agora && <p><b>Agora:</b> {agora}{/[.!?]$/.test(agora) ? "" : "."}</p>}
          {seu && <p>{seu}.</p>}
          {g.mais && <p>{vivo && `Sono ${pct(s.sleep)}, comida ${pct(s.food)}. `}{story(s)}</p>}
        </div>
        <div>
          {p.amigos.length > 0 && <ul aria-label="Amigos">{p.amigos.slice(0, 3).map((i) => { const o = S.men[i]; return <li key={i}><button disabled={o.st === "gone"} onClick={click(() => g.vai(o))}><span>{nameOf(o)}</span><em data-mal={o.st !== "ok"}>{situacao(o, s)}</em></button></li>; })}</ul>}
          {D.length > 0 && <ol aria-label="Diário">{D.map((f, i) => <li key={`${f.t}${f.k}${i}`}><time>{clock(f.h)}</time><span>{fatoEm(f)}</span></li>)}</ol>}
        </div>
      </div>
    </Barra>);
}

function Battery({ g, click }: P) {
  const L = [...g.gunSel], one = L[0], A = g.sim.art, pronto = (q: (typeof L)[0]) => { const n = A.alive(q); return q.ready ? ", carregado" : n > 1 && !q.to && !(q.fix > 0) && (q.took || (q.box.n > 0 && q.box.st === "chao" && !q.box.by.length)) ? ", carregando" : ""; };
  const falta = L.some((q) => A.hands(q) < q.crew.length), vazio = L.find((q) => !A.hands(q)), infantes = L.some((q) => q.crew.some((s) => s.gun === q && !s.gunner)), auto = L[0].load, cargas = [["auto", "Automática", "Metralha até 100 m, granada dali em diante"], ["granada", "Granada", "Explode ao bater no chão"], ["metralha", "Metralha", "42 balas de uma vez, até 160 m"]] as const, carga = cargas.find(([k]) => k === auto)!;
  return (
    <Barra rotulo="Artilharia" titulo={L.length > 1 ? `${L.length} canhões` : `Canhão ${one.no}`} sub={L.length > 1 ? `${L.reduce((a, q) => a + q.fired, 0)} tiros` : `${one.status}${pronto(one)}`} mal={vazio ? ["sem serventes"] : []} lado={<button aria-expanded={g.mais} onClick={click(() => { g.mais = !g.mais; })}>{g.mais ? "Menos" : "Detalhes"}</button>}>
      <div className="ordens">
        <button data-on={L.every((q) => q.auto)} onClick={click(() => g.gunsDo("free"))} title="Escolhem sozinhos a tropa inimiga mais cheia e mais perto">À vontade<kbd>X</kbd></button><button onClick={click(() => g.gunsDo("cease"))}>Cessar<kbd>C</kbd></button>
        <button data-on={g.gunMove} onClick={click(() => g.gunsDo("move"))} title="Os serventes empurram o canhão até o ponto que você clicar">Mover<kbd>Z</kbd></button><button data-on={g.gunAim || L.every((q) => !!q.zone)} onClick={click(() => g.gunsDo("aim"))} title="Marca um círculo no campo. Os canhões só atiram dentro dele">Marcar área<kbd>V</kbd></button>
        <button className="modo" title={`${carga[2]}. Clique para trocar.`} onClick={click(() => g.gunsDo(cargas[(cargas.indexOf(carga) + 1) % 3][0]))}>Munição {carga[1].toLowerCase()}</button>
      </div>
      {(falta || infantes) && <div className="extra">{falta && <button data-on={!!vazio} onClick={click(() => g.gunners())} title="Serventes de ofício vêm a pé da retaguarda e completam a guarnição">Recrutar serventes <kbd>I</kbd></button>}{vazio && <button onClick={click(() => g.manGun(vazio))} title="A companhia de infantaria mais próxima cede cinco homens">Usar infantaria</button>}{infantes && <button onClick={click(() => g.release())} title="Os soldados que servem no canhão voltam para a companhia">Devolver infantes</button>}</div>}
      {(g.mais || L.length > 1) && <div className="pecas">{L.map((q) => <p key={q.id}>{L.length > 1 && <><b>Canhão {q.no}:</b> {q.status}{pronto(q)}. </>}{A.alive(q)} de {q.crew.length} serventes, {q.box.st === "sem" ? "sem a caixa de granadas" : `${q.box.n} granadas`}.{g.mais && ` ${conta(q.fired, "# tiro", "# tiros")}, ${conta(q.hits, "# atingido", "# atingidos")}.`}</p>)}</div>}
      {g.mais && <p>Botão direito no chão ou numa tropa inimiga marca o alvo.</p>}
    </Barra>);
}

/** Canhão inimigo sem guarnição: mandar tomá-lo. */
function Prize({ g, click }: P) {
  const q = g.prize!, S = g.sim, idle = !S.art.alive(q), who = S.cos.find((c) => c.gunT === q && c.side === g.side);
  return <Barra rotulo="Canhão inimigo" titulo="Canhão inimigo" sub={idle ? "vazio" : `${S.art.alive(q)} serventes`}>
    <p>{!idle ? "Ainda tem guarnição. Só dá para tomar depois que os serventes caírem ou fugirem." : who ? `${nome(who)} está a caminho.` : "Uma companhia que chegue até ele cede cinco homens, e o canhão passa a atirar por você. Depois, Devolver infantes e Recrutar serventes trocam a guarnição."}</p>
    {idle && !who && <div className="extra"><button onClick={click(() => g.manGun(q))}>Tomar com a companhia mais próxima</button></div>}</Barra>;
}

function Saude({ g, click }: P) {
  const M = g.sim.med[g.side], np = M.postos.L.reduce((n, p) => n + M.postos.ocupadas(p), 0), L = [M.waiting && conta(M.waiting, "# caído à espera", "# caídos à espera"), M.onWay && `${M.onWay} em socorro`, M.walking && `${M.walking} voltando a pé`, np && `${np} ${np > 1 ? "nos postos" : "no posto"}`, M.inBed && `${M.inBed} no hospital`].filter(Boolean);
  return <Barra rotulo="Corpo de Saúde" titulo="Corpo de Saúde" sub={L.length ? L.join(", ") : "Nenhum ferido agora"}>
    {M.postos.L.length ? <><Postinhos g={g} click={click} />{M.postos.L.length < POSTOS && !g.mudando && <p>O botão direito no campo abre outro posto.</p>}</> : <p>Clique com o botão direito no campo para abrir um posto avançado. {POSTO}</p>}
    <div className="extra"><Duplas g={g} click={click} /><span>{conta(M.vivas, "# dupla em serviço", "# duplas em serviço")}</span></div></Barra>;
}
const POSTO = "Ele trata feridos leves e graves; os muito graves são só estancados e seguem para o hospital.";
/** Os postos avançados do jogador, um por linha. O nome leva a câmera até ele. */
function Postinhos({ g, click }: P) {
  const Q = g.sim.med[g.side].postos;
  return <ul className="postinhos" aria-label="Postos avançados">{Q.L.map((p) => { const n = Q.ocupadas(p); return <li key={p.id}><button title={`Ver no campo. ${POSTO}`} onClick={click(() => { g.abre(null); g.look(p.x, p.z); })}>Posto {p.num}</button><span>{postoEm(p, n)}{p.st === "pronto" ? " esteiras" : p.st === "fecha" && n ? `, ainda com ${conta(n, "# ferido", "# feridos")}` : ""}</span>
    <button className="faz" data-on={g.mudando === p} onClick={click(() => { g.abre(null); g.mudaPosto(p); })}>Mudar de lugar</button><button className="faz" disabled={p.st === "fecha" && !p.muda} onClick={click(() => g.fechaPosto(p))}>Fechar</button></li>; })}</ul>;
}
const Duplas = ({ g, click }: P) => <><button title="Dois padioleiros a mais saem do hospital" onClick={click(() => g.duplas(1))}>Mais uma dupla <kbd>;</kbd></button><button aria-label="Mais três duplas de padioleiros" onClick={click(() => g.duplas(3))}>+3</button></>;

/** O barril de água escolhido. */
function Agua({ g, b, click }: P & { b: Barril }) {
  const n = Math.floor(b.n), k = [...g.sim.balde.fainas.values()].filter((f) => f.a.dono === b).length;
  return <Barra rotulo="Barril de água" titulo="Barril de água" sub={conta(n, "# balde de água", "# baldes de água")} mal={n < 1 ? ["vazio"] : []}>
    <p>{k ? `${conta(k, "# homem leva", "# homens levam")} água daqui para o fogo.` : "A tropa da trincheira ao lado o usa sozinha se o fogo chegar perto. Ele se enche devagar."}</p>
    <div className="extra"><button onClick={click(() => g.removeBox())}>Devolver à reserva</button></div></Barra>;
}
function Caixa({ g, b, click }: P & { b: Box }) {
  const S = g.sim.supply[g.side], k = S.crew.filter((p) => p.box === b).length;
  return <Barra rotulo="Caixa de munição" titulo="Caixa de munição" sub={`${b.n} de ${CAP} cartuchos`} mal={b.n <= 0 ? ["vazia"] : []}>
    <p>{k ? `${conta(k, "# carregador", "# carregadores")} a caminho com mais.` : S.alive ? "Ninguém a caminho agora." : "Sem carregadores: crie alguns para abastecê-la."}</p>
    <div className="extra">{!S.alive && <button onClick={click(() => g.recruit(1))}>Criar carregador <kbd>K</kbd></button>}<button onClick={click(() => g.removeBox())}>Retirar a caixa</button></div></Barra>;
}

const guarnicao = (g: P["g"], t: Trench) => { const L = g.sim.cos.filter((c) => c.trench === t && c.active > 0), n = L.reduce((a, c) => a + c.active, 0); return L.length > 1 ? `Guarnecida por ${L.length} companhias, ${n} homens: ${L.map(nome).join(", ")}.` : L.length ? `Guarnecida pela ${nome(L[0])}, ${n} homens.` : ""; };
function Obra({ g, click }: P) {
  const S = g.sim, tr = g.trench!, job = g.work(tr), fazendo = job.dig || tr.raze, done = S.ter.done(tr);
  return (
    <Barra rotulo="Obra" titulo={`${tr.kind ? WORKS[tr.kind] : tr.up >= 1 ? "Trincheira reforçada" : "Trincheira"}${tr.dois ? " de dois lados" : ""}`} sub={tr.raze ? `Sendo desmanchada, resta ${Math.ceil(done * 100)}%` : job.dig ? `${tr.kind ? "Pronta" : "Cavada"} ${Math.floor(job.p * 100)}%` : tr.kind ? "Pronta" : tr.up >= 1 ? "Com sacos de areia" : tr.up > 0 ? `Sacos de areia: ${Math.floor(tr.up * 100)}%` : "Parapeito só de terra"}>
      <p>{job.c ? guarnicao(g, tr) : job.dig ? "Ninguém trabalhando nela." : "Vazia."}{job.w > 0 && (job.dig || tr.want || tr.raze) ? ` ${job.w} trabalhando, faltam ${Math.ceil(job.left)} s.` : ""}</p>
      <div className="extra">
        {(fazendo || tr.kind < 2) && <><button disabled={!!job.c && !tr.raze} title="A companhia livre mais próxima assume; engenheiros têm preferência numa obra por terminar." onClick={click(() => g.assign(tr))}>{fazendo ? "Terminar" : "Guarnecer"}</button><button data-on={g.giving} title="Escolha a companhia que vai para esta obra. Quem já está nela fica." onClick={click(() => g.give())}>Mandar companhia <kbd>H</kbd></button></>}
        {!tr.kind && !tr.raze && !job.dig && <button disabled={tr.up >= 1} data-on={tr.want} title={`Sacos de areia ${tr.dois ? "nos dois parapeitos. 1 min com a companhia inteira, 2 min" : "no parapeito. 30 s com a companhia inteira, 1 min"} com metade dos homens.`} onClick={click(() => g.improve())}>{tr.up >= 1 ? "Já reforçada" : tr.want ? "Parar os sacos de areia" : "Pôr sacos de areia"} <kbd>U</kbd></button>}
        {!S.fixed(tr) && <button data-on={tr.raze} title="Tapa a vala ou desfaz a obra. Leva metade do tempo de construir." onClick={click(() => g.raze())}>{tr.raze ? "Parar desmanche" : done < 0.03 ? "Cancelar obra" : "Desmanchar"} <kbd>Del</kbd></button>}
      </div>
    </Barra>);
}

// ---------- quadro do exército ----------
const PAGINAS = [["tropas", "Tropas"], ["retaguarda", "Retaguarda"], ["diario", "Diário"]] as const;
export function Quadro({ g, click }: P) {
  return (
    <section className="quadro" role="dialog" aria-label="Quadro do exército">
      <nav>{PAGINAS.map(([k, n]) => <button key={k} aria-pressed={g.folha === k} onClick={click(() => g.abre(k))}>{n}</button>)}<button className="fecha" onClick={click(() => g.abre(null))}>Fechar <kbd>Tab</kbd></button></nav>
      <div className="pagina">{g.folha === "tropas" ? <Tropas g={g} click={click} /> : g.folha === "retaguarda" ? <Retaguarda g={g} click={click} /> : <Diario g={g} click={click} />}</div>
      <Pede g={g} click={click} /><Noticias g={g} click={click} />{/* no pé: entram e saem sem empurrar a página sob o cursor */}
    </section>);
}

const Traco = ({ v, mal }: { v: number; mal: boolean }) => <u data-mal={mal} style={{ ["--v" as string]: pct(v) }} />;
function Tropas({ g, click }: P) {
  const S = g.sim, side = g.side, nos = S.counts(side), eles = S.counts((1 - side) as Side), cab = (a: string, b: string, c: string) => <div className="linha cab" aria-hidden="true"><span /><span>{a}</span><span>{b}</span><span>{c}</span><b /></div>;
  return (<>
    <p className="resumo"><b>{nos.ok}</b> em combate, <b>{nos.dead}</b> {nos.dead === 1 ? "morto" : "mortos"}, <b>{nos.down + nos.evac}</b> {nos.down + nos.evac === 1 ? "ferido" : "feridos"}. Do inimigo, <b>{eles.dead}</b> {eles.dead === 1 ? "morto" : "mortos"}.</p>
    <div className="grade">
      {S.bats.filter((b) => b.side === side).map((b) => <section key={b.id}><h3>{b.band ? "Banda de música" : b.name}<span>{b.co.reduce((a, c) => a + c.active, 0)}</span></h3>{cab("Moral", b.band ? "" : "Cartuchos", "Energia")}
        {b.co.map((c) => { const q = c.active ? males(c) : [], am = balas(c) / AMMO, en = (c.sleep + c.food) / 2; return (
          <button key={c.id} className="linha" disabled={!c.active} title={c.active ? statusOf(c) : undefined} onClick={(e) => { const mais = e.shiftKey; g.pick(c, mais); if (!mais) { g.ficha = false; g.abre(null); g.look(c.cx, c.cz); } e.currentTarget.blur(); }} data-sel={g.sel.has(c)}>
            <span>{c.band ? "Banda" : c.name}</span>{c.active ? <><Traco v={c.mor / 95} mal={c.mor < 45} />{c.band ? <span /> : <Traco v={am} mal={am < 0.3} />}<Traco v={en} mal={en < 0.4} /></> : <em className="fim">{c.status || "Fora de combate"}</em>}<b>{c.active}</b>{q.length > 0 && <em>{q.join(", ")}</em>}
          </button>); })}</section>)}
      {g.ownGuns.length > 0 && <section><h3>Artilharia<span>{g.ownGuns.length}</span></h3>{cab("Serventes", "Granadas", "")}
        {g.ownGuns.map((q) => { const n = S.art.alive(q); return <button key={q.id} className="linha" title={q.status} onClick={click(() => { g.pickGuns([q]); g.abre(null); g.look(q.x, q.z); })} data-sel={g.gunSel.has(q)}><span>Nº {q.no}</span><Traco v={n / q.crew.length} mal={n < 3} /><Traco v={q.box.st === "sem" ? 0 : q.box.n / 24} mal={q.box.st === "sem" || q.box.n < 4} /><span /><b>{n}</b>{!n && <em>{q.status.toLowerCase()}</em>}</button>; })}</section>}
    </div>
    <p className="nota">Clique numa companhia para ir até ela. Com Shift, escolha várias.</p>
  </>);
}

function Retaguarda({ g, click }: P) {
  const S = g.sim, side = g.side, M = S.med[side], P = S.supply[side], C = g.camp, voltaram = M.returned + M.postos.tratados, vazias = P.boxes.filter((b) => b.n <= 0).length, seco = S.men.reduce((n, m) => n + (m.side === side && !m.medic && m.st === "ok" && m.ammo <= 0 ? 1 : 0), 0);
  const L = (xs: (string | false | 0)[], nada: string) => { const v = xs.filter(Boolean) as string[]; return v.length ? v.map((t) => <p key={t}>{t}</p>) : <p>{nada}</p>; };
  return (
    <div className="grade tres">
      <section><h3>Saúde</h3>{L([M.waiting && conta(M.waiting, "# caído à espera de socorro", "# caídos à espera de socorro"), M.inBed && `${M.inBed} no hospital`, M.walking && conta(M.walking, "# ferido voltando a pé", "# feridos voltando a pé"), voltaram && conta(voltaram, "# já voltou à tropa", "# já voltaram à tropa"), `${conta(M.vivas, "# dupla de padioleiros", "# duplas de padioleiros")}${M.onWay ? `, ${M.onWay} em socorro` : ""}`], "")}<Postinhos g={g} click={click} />
        <div className="acao"><button disabled={M.postos.L.length >= POSTOS} title={M.postos.L.length >= POSTOS ? `Limite de ${POSTOS} postos` : POSTO} onClick={click(() => { g.abre(null); g.selectMed(); })}>Abrir posto avançado <kbd>5</kbd></button></div>
        <div className="acao"><Duplas g={g} click={click} /></div></section>
      <section><h3>Munição e água</h3>{L([P.alive ? `${conta(P.alive, "# carregador", "# carregadores")}${P.busy ? `, ${P.busy} em viagem` : ""}` : "Nenhum carregador", P.handing ? conta(P.handing, "# entregador de cartuchos", "# entregadores de cartuchos") : "Nenhum entregador", P.boxes.length > 0 && `${conta(P.boxes.length, "# caixa no campo", "# caixas no campo")}${vazias ? `, ${conta(vazias, "# vazia", "# vazias")}` : ""}`, seco && conta(seco, "# soldado sem cartuchos", "# soldados sem cartuchos")], "")}
        <div className="acao"><button onClick={click(() => g.recruit(1))} title="Leva cartuchos do paiol até as caixas">Mais um carregador <kbd>K</kbd></button><button onClick={click(() => g.recruit(5))} aria-label="Mais cinco carregadores">+5</button></div>
        <div className="acao"><button onClick={click(() => g.hire(1))} title="Leva cartuchos da caixa até cada homem">Mais um entregador <kbd>L</kbd></button><button onClick={click(() => g.hire(5))} aria-label="Mais cinco entregadores">+5</button></div>
        <div className="acao"><button onClick={click(() => { g.abre(null); g.placeBox(); })}>Pôr caixa de munição <kbd>M</kbd></button></div>
        <div className="acao"><button disabled={!g.sim.barris.resta(g.side)} title="Para apagar o fogo que chega às trincheiras" onClick={click(() => { g.abre(null); g.placeBox("barril"); })}>Pôr barril de água ({g.sim.barris.resta(g.side)} de {BARRIS}) <kbd>M M</kbd></button></div></section>
      <section><h3>Rancho e sono</h3>{L([`${conta(C.rations, "# porção pronta", "# porções prontas")}, ${conta(C.cooking, "# cozinheiro", "# cozinheiros")}`, C.bearing > 0 ? conta(C.bearing, "# rancheiro", "# rancheiros") : "Nenhum rancheiro", C.sleeping > 0 && conta(C.sleeping, "# homem dormindo", "# homens dormindo")], "")}
        <div className="acao"><button onClick={click(() => g.feed(false))} title="Leva 24 porções da cozinha até a companhia com mais fome">Mais um rancheiro <kbd>.</kbd></button></div><div className="acao"><button onClick={click(() => g.feed(true))} title="Cada cozinheiro prepara umas 15 porções por hora do jogo">Mais um cozinheiro</button></div></section>
    </div>);
}

function Diario({ g, click }: P) {
  const vai = (x: number, z: number) => click(() => { g.abre(null); g.look(x, z); });
  return (
    <div className="grade dois">
      <section><h3>Notícias<span>{g.msgs.length}</span></h3>{g.msgs.length ? <ol>{[...g.msgs].reverse().map((m) => <li key={m.id} data-grave={m.grave}><button title="Ver no campo" onClick={vai(m.x, m.z)}><time>{clock(m.h)}</time>{m.text}</button></li>)}</ol> : <p>Nada ainda.</p>}</section>
      <section><h3>Ordens dadas<span>{g.sent.length}</span></h3>{g.sent.length ? <ol>{[...g.sent].reverse().slice(0, 120).map((q) => <li key={q.id}><button title="Ver no campo" onClick={vai(q.x, q.z)}><time>{clock(q.h)}</time>{q.text}</button></li>)}</ol> : <p>Nenhuma ainda. Escolha uma tropa e clique com o botão direito no campo.</p>}</section>
    </div>);
}
