"use client";
import { useEffect, useRef, useState } from "react";
import type { Game } from "@/lib/render/game";
import { LESSONS, type Tutorial } from "@/lib/tutorial";
import { nameOf } from "@/lib/names";
import { historias } from "@/lib/historias";
import { PARTES } from "@/lib/sim/mente";
import { DEFAULTS, MENTES, TRACKS, load, maisLeve, save, type Options, type Track } from "@/lib/settings";
import Inicio from "@/components/Inicio";
import { BotaoExercito, Camadas, Carta, Desempenho, Dica, Escolhido, Faixa, Noticias, Pede, Placar, Quadro } from "@/components/Tela";
import type { Side, Soldier } from "@/lib/sim/types";

type Mode = "normal" | "infinita" | "treino";
export default function App() {
  const [side, setSide] = useState<Side | null>(null), [mode, setMode] = useState<Mode>("normal"), [run, setRun] = useState(0), [opt, setOpt] = useState<Options>(DEFAULTS);
  useEffect(() => setOpt(load()), []); const change = (o: Options) => { setOpt(o); save(o); };
  const begin = (s: Side, m: Mode) => { setMode(m); setSide(s); setRun((r) => r + 1); };
  if (side === null) return <Inicio onPick={begin} opt={opt} change={change} opcoes={<Settings opt={opt} change={change} />} />;
  return <Battle key={run} side={side} mode={mode} begin={begin} opt={opt} change={change} again={() => setRun((r) => r + 1)} quit={() => setSide(null)} />;
}

/** Opções do jogo: na tela inicial e no menu da batalha. */
function Settings({ opt, change, hear, muted }: { opt: Options; change: (o: Options) => void; hear?: (k: Track) => void; muted?: boolean }) {
  const pick = <T,>(name: string, list: [T, string][], v: T, set: (v: T) => Options, note: string) => <div className="opt" role="group" aria-label={name}><span>{name}</span><div>{list.map(([k, n]) => <button key={n} aria-pressed={v === k} onClick={() => change(set(k))}>{n}</button>)}</div><small>{note}</small></div>;
  const chave = (name: string, note: string, on: boolean, set: (v: boolean) => Options) => <button key={name} className="layer" role="switch" aria-checked={on} onClick={() => change(set(!on))}><i /><span>{name}<small>{note}</small></span></button>;
  return (
    <div className="opts">
      {pick("Gráficos", [["baixo", "Baixo"], ["medio", "Médio"], ["alto", "Alto"]] as [Options["gfx"], string][], opt.gfx, (gfx) => ({ ...opt, gfx }), opt.gfx === "alto" ? "Tudo do médio, mais barba e cabelo variados, o dobro de capim, brilho no fogo e nos clarões, sombra mais nítida e imagem mais fina. Pede uma boa placa de vídeo." : opt.gfx === "medio" ? "Soldados, canhões e cavalos detalhados, sombra suave e sombreado nos cantos. Pede mais da placa de vídeo." : "Modelos simples e sombra dura. Para computadores mais fracos.")}
      {pick("Qualidade automática", [[true, "Ligada"], [false, "Desligada"]], opt.auto, (auto) => ({ ...opt, auto }), "Quando o jogo fica abaixo de 50 quadros por segundo, baixa aos poucos a resolução do campo ou o detalhe dos soldados distantes, e devolve quando sobra folga. Os textos e a batalha não mudam.")}
      {pick("Personagens", [["originais", "Originais"], ["novos", "Novos"]] as [Options["men"], string][], opt.men, (men) => ({ ...opt, men }), opt.men === "novos" ? "Em teste. Corpo inteiro, com rosto, mãos e farda modelados. Baixa uns 7 MB na primeira vez; no gráfico Alto, até 18 MB." : "Os bonecos do jogo desde o começo. Nada a baixar.")}
      {pick("Corpos no campo", [[1000, "1000"], [2000, "2000"], [0, "Ilimitado"]], opt.bodies, (bodies) => ({ ...opt, bodies }), opt.bodies ? `Passando de ${opt.bodies}, os mais antigos somem.` : "Nenhum corpo some. Em combates muito longos pode pesar no computador.")}
      {pick("Pegadas", [[true, "Mostrar"], [false, "Esconder"]], opt.prints, (prints) => ({ ...opt, prints }), "As trilhas de chão pisado aparecem sempre.")}
      {pick("Duração do dia", [[12, "12 min"], [24, "24 min"], [48, "48 min"], [0, "Sol parado"]], opt.day, (day) => ({ ...opt, day }), opt.day ? `Um dia inteiro passa em ${opt.day} minutos. À noite, todos enxergam e acertam menos.` : "A hora não passa. Os soldados continuam a ter fome e sono.")}
      {pick("Medidor de desempenho", [[true, "Mostrar"], [false, "Esconder"]], opt.medidor, (medidor) => ({ ...opt, medidor }), "Na batalha, mostra os quadros por segundo (FPS), o quadro mais demorado e a memória em uso.")}
      {pick("Tremor das explosões", [[true, "Ligado"], [false, "Desligado"]], opt.shake, (shake) => ({ ...opt, shake }), "A câmera treme com canhões e granadas próximos.")}
      <section className="audio" aria-labelledby="audio-t">
        <h3 id="audio-t">Áudio</h3>
        <div className="mixrow all"><label htmlFor="vol">Volume geral</label><input id="vol" type="range" min={0} max={1} step={0.05} value={opt.volume} onChange={(e) => change({ ...opt, volume: Number(e.target.value) })} /><output htmlFor="vol">{Math.round(opt.volume * 100)}%</output></div>
        {TRACKS.map(([k, n, note]) => { const off = opt.off.includes(k), v = opt.mix[k]; return (
          <div key={k} className="mixrow" data-off={off}>
            <label htmlFor={`mix-${k}`}>{n}<small>{note}</small></label>
            <input id={`mix-${k}`} type="range" min={0} max={2} step={0.05} value={v} onChange={(e) => change({ ...opt, mix: { ...opt.mix, [k]: Number(e.target.value) }, off: opt.off.filter((q) => q !== k) })} />
            <output htmlFor={`mix-${k}`}>{off ? "Mudo" : `${Math.round(v * 100)}%`}</output>
            <button aria-pressed={off} aria-label={`Tirar o som: ${n}`} onClick={() => change({ ...opt, off: off ? opt.off.filter((q) => q !== k) : [...opt.off, k] })}>Mudo</button>
            {hear && (k === "vento" ? <span /> : <button disabled={off || v <= 0} aria-label={`Ouvir: ${n}`} onClick={() => hear(k)}>Ouvir</button>)}
          </div>); })}
        <div className="mixfoot"><small>{muted ? "O som do jogo está desligado. Ligue no botão Ligar o som, no fim do menu." : "100% é o volume normal de cada faixa."}</small><button onClick={() => change({ ...opt, volume: DEFAULTS.volume, mix: { ...DEFAULTS.mix }, off: [] })}>Restaurar áudio</button></div>
      </section>
      <section className="mente" aria-labelledby="mente-t">
        <h3 id="mente-t">Soldados com cabeça própria</h3>
        <div>{MENTES.map(([k, n, note]) => chave(n, k === "boato" && !opt.mente.noticia ? "Sem efeito agora: o boato corre pela mesma boca que a notícia. Ligue “Cada um sabe só o que viu ou ouviu”." : PARTES[k] ? note : `${note} Ainda em preparo.`, opt.mente[k], (v) => ({ ...opt, mente: { ...opt.mente, [k]: v } })))}{chave("Falas na tela", "Com a câmera perto, mostra o que os soldados dizem. Muda na hora.", opt.falas, (falas) => ({ ...opt, falas }))}</div>
        <small>Menos as falas, o que mudar aqui vale a partir da próxima partida.</small>
      </section>
    </div>
  );
}

function Battle({ side, mode, begin, opt, change, again, quit }: { side: Side; mode: Mode; begin: (s: Side, m: Mode) => void; opt: Options; change: (o: Options) => void; again: () => void; quit: () => void }) {
  const host = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), map = useRef<HTMLCanvasElement>(null), game = useRef<Game | null>(null);
  const optNow = useRef(opt); useEffect(() => { optNow.current = opt; }, [opt]);
  const [, tick] = useState(0), [ready, setReady] = useState(false), [err, setErr] = useState(""), [hidden, setHidden] = useState(false), [quieto, setQuieto] = useState(false);
  useEffect(() => {
    let g: Game | null = null, dead = false, iv = 0;
    import("@/lib/render/game").then(({ Game }) => {
      // deixa a tela de preparo aparecer antes do trabalho pesado
      setTimeout(() => {
        if (dead) return;
        try { g = new Game(host.current!, over.current!, side, mode === "treino" ? 1866 : (Date.now() % 100000) | 0, mode); } catch (e) { setErr(String(e)); return; }
        game.current = g; (window as unknown as { game: Game }).game = g; g.abertura(optNow.current).catch((e) => console.warn("abertura:", e)).finally(() => { if (!dead) setReady(true); });
        let vez = 0, feito = "", vista = ""; const jogo = g; // a lição e a tela na sua vez, a carta na outra; o que o jogador muda aparece logo, sem esperar a vez
        iv = window.setInterval(() => {
          jogo.drill?.tick(); const mapa = ++vez % 2 === 0, k = `${jogo.version} ${jogo.paused} ${jogo.speed} ${jogo.menu} ${jogo.folha} ${jogo.camadas} ${jogo.sim.winner} ${jogo.sim.wiped}`; if (!mapa || k !== feito || jogo.drill) { feito = k; tick((n) => n + 1); }
          const v = `${jogo.version} ${jogo.focus.x.toFixed(1)} ${jogo.focus.z.toFixed(1)} ${jogo.yaw.toFixed(2)} ${jogo.dist.toFixed(1)}`; if (mapa || v !== vista) { vista = v; /* a câmera andou: o quadro na carta vai junto */ const c = map.current?.getContext("2d"); if (c) jogo.minimap(c); }
        }, 160);
      }, 60);
    }).catch((e) => setErr(String(e)));
    return () => { dead = true; clearInterval(iv); g?.dispose(); const w = window as unknown as { game?: Game }; if (w.game === g) delete w.game; g = game.current = null; };
  }, [side, mode]);

  useEffect(() => { if (ready) game.current?.setOptions(opt); }, [opt, ready]);
  const g = game.current, S = g?.sim, leve = opt.auto ? maisLeve(opt) : null;
  const click = (f: () => void) => (e: React.MouseEvent<HTMLElement>) => { f(); (e.currentTarget as HTMLElement).blur(); tick((n) => n + 1); };
  return (
    <main className={mode === "treino" ? "battle drill" : "battle"}>
      <div className="view" ref={host} />
      <div className={`overlay${g?.armed || g?.placing || g?.gunMove ? " armed" : ""}`} ref={over} />
      {!ready && <div className="loading"><p>{err ? "Não foi possível abrir o campo de batalha. Este jogo precisa de WebGL 2 ativo no navegador." : "Levantando a carta do terreno…"}</p>{err && <small>{err}</small>}</div>}
      {ready && g && S && (
        <>
          <Placar g={g} click={click} /><Desempenho g={g} />
          <div className="meio" role="status">
            {S.wiped >= 0 && S.winner < 0 && <div className="wiped"><strong>{S.wiped === side ? "Sua tropa foi destruída" : "Inimigo destruído"}</strong><span>A partida continua aberta até você decidir.</span><button onClick={click(() => { S.finish(); setHidden(false); })}>Terminar e ver relatório</button><button onClick={again}>Recomeçar</button><button onClick={click(() => S.goOn(true))}>Batalha Infinita</button></div>}
            <Dica g={g} />
          </div>
          {!g.folha && <><Noticias g={g} click={click} /><Pede g={g} click={click} pesado={leve && g.folga.pesado && !quieto ? { nome: leve.nome, troca: () => change({ ...opt, ...leve.set }), cala: () => setQuieto(true) } : null} /></>}
          {g.drill && <Drill t={g.drill} click={click} begin={begin} quit={quit} />}
          <Carta g={g} map={map} /><Camadas g={g} click={click} />
          <div className="baixo">{!g.folha && <Escolhido g={g} click={click} />}<Faixa g={g} /></div>
          <BotaoExercito g={g} click={click} />
          {g.folha && <Quadro g={g} click={click} />}

          {g.menu && <div className="end"><section className="sheet menu" role="dialog" aria-modal="true" aria-label="Menu">
            <h2>Menu</h2><Settings opt={opt} change={change} hear={(k) => g.audio.sample(k)} muted={g.audio.muted} /><p>{g.bodies} {g.bodies === 1 ? "corpo" : "corpos"} no campo agora.</p>
            <div className="acts"><button className="primary" autoFocus onClick={click(() => { g.menu = false; })}>{g.drill ? "Voltar ao tutorial" : "Voltar ao combate"}</button><button aria-pressed={g.audio.muted} onClick={click(() => g.audio.mute(!g.audio.muted))}>{g.audio.muted ? "Ligar o som" : "Desligar o som"}</button>{(S.endless || S.mode === "ate-o-fim") && S.winner < 0 && <button onClick={click(() => { S.finish(); g.menu = false; setHidden(false); })}>Encerrar e ver relatório</button>}<button onClick={again}>Recomeçar</button>{!g.drill && <button aria-pressed={S.endless} onClick={click(() => { g.segue(!S.endless); g.menu = false; })}>{S.endless ? "Desligar reforços" : "Ligar Batalha Infinita"}</button>}{!g.drill && <button onClick={() => begin(0, "treino")}>Sair e abrir o tutorial</button>}<button onClick={click(() => { window.open("/referencia", "_blank"); })}>Abrir a referência</button><button onClick={quit}>{g.drill ? "Sair do tutorial" : "Sair para o início"}</button></div>
          </section></div>}
          {S.winner >= 0 && !hidden && <End g={g} side={side} again={again} quit={quit} see={() => setHidden(true)} go={(s) => { g.vai(s); setHidden(true); }} on={(more) => { g.segue(more); setHidden(false); tick((n) => n + 1); }} />}
          {S.winner >= 0 && hidden && <button className="reopen" onClick={() => setHidden(false)}>Ver relatório</button>}
        </>
      )}
    </main>
  );
}

/** Texto de lição: o que está entre colchetes vira tecla. */
const keys = (s: string) => s.split(/(\[[^\]]+\])/).map((q, i) => (q.startsWith("[") ? <kbd key={i}>{q.slice(1, -1)}</kbd> : q));
/** Quadro do tutorial: a lição, as metas e o caminho para as outras. */
function Drill({ t, click, begin, quit }: { t: Tutorial; click: (f: () => void) => (e: React.MouseEvent<HTMLElement>) => void; begin: (s: Side, m: Mode) => void; quit: () => void }) {
  const q = t.lesson;
  return (
    <aside className="lesson" aria-label="Tutorial">
      <header><label htmlFor="lesson">Lição {t.i + 1} de {LESSONS.length}</label><select id="lesson" value={t.i} onChange={(e) => { t.go(Number(e.target.value)); e.currentTarget.blur(); }}>{LESSONS.map((l, i) => <option key={l.name} value={i}>{i + 1}. {l.name}</option>)}</select></header>
      <h2>{q.name}</h2>{q.text.map((p) => <p key={p}>{keys(p)}</p>)}
      <ul aria-live="polite">{q.goals.map((o, k) => <li key={o.t} data-ok={t.done[k]}>{o.t}</li>)}</ul>
      {t.last && t.all && <p><b>Instrução concluída.</b> Escolha o seu exército:</p>}
      <div className="acts">{t.last && t.all ? <><button className="primary" onClick={() => begin(0, "normal")}>Brasil</button><button className="primary" onClick={() => begin(1, "normal")}>Paraguai</button><button onClick={quit}>Início</button></> : <>
        {!t.last && <button className={t.all ? "primary" : ""} onClick={click(() => t.go(t.i + 1))}>{t.all ? "Próxima lição" : "Pular"}</button>}<button onClick={click(() => t.go(t.i))}>Repetir</button>{t.i > 0 && <button onClick={click(() => t.go(t.i - 1))}>Anterior</button>}</>}</div>
    </aside>
  );
}

function End({ g, side, again, quit, see, go, on }: { g: Game; side: Side; again: () => void; quit: () => void; see: () => void; go: (s: Soldier) => void; on: (more: boolean) => void }) {
  const [H] = useState(() => historias(g.sim)), S = g.sim, win = S.winner === side, r = [S.counts(0), S.counts(1)];
  const ace = S.men.filter((m) => m.side === side).sort((a, b) => b.kills - a.kills)[0];
  const rows: [string, (c: (typeof r)[0]) => number][] = [["Em combate", (c) => c.ok], ["Mortos", (c) => c.dead], ["Feridos no campo", (c) => c.down], ["Em tratamento", (c) => c.evac], ["Prisioneiros", (c) => c.sur], ["Feridos sem condição de combater", (c) => c.inval], ["Dispersos", (c) => c.rout + c.gone]];
  return (
    <div className="end"><section className="sheet fim" data-h={H.length > 0}>
      <h2>{win ? "Vitória" : "Derrota"} {S.winner === 0 ? "· o campo é do Império" : "· o campo é do Paraguai"}</h2>
      <div className="saldo"><p>{S.reason} A ação durou {Math.floor(S.t / 60)} min e {Math.floor(S.t % 60)} s.</p>
      <table><thead><tr><th></th><th>Brasil</th><th>Paraguai</th></tr></thead><tbody>{rows.map(([n, f]) => <tr key={n}><th>{n}</th><td>{f(r[0])}</td><td>{f(r[1])}</td></tr>)}</tbody></table>
      <p>{ace.kills > 1 ? `Destaque: ${nameOf(ace)}, ${ace.c.id < 0 ? "da Artilharia" : `${ace.c.cav ? "do" : "da"} ${ace.c.name} do ${ace.c.b.name}`}, pôs ${ace.kills} adversários fora de combate. ` : ""}O plano inimigo era: {S.commanders[0]?.plan.name}.</p>
      <p>Continuar: só quem está em campo, sem reforços, até um lado ser destruído; você decide quando parar. Batalha Infinita: chegam tropas novas dos dois lados, sem fim.</p></div>
      {H.length > 0 && <section className="historias" aria-labelledby="hist-t"><h3 id="hist-t">{["Uma história", "Duas histórias", "Três histórias", "Quatro histórias"][H.length - 1] ?? "Cinco histórias"} desta batalha</h3>
        <ol tabIndex={0}>{H.map((q, i) => <li key={i} className={q.side ? "py" : "br"}>{q.s ? <button onClick={() => go(q.s!)} title="Ver no campo">{q.nome}</button> : <strong>{q.nome}</strong>}<small>{q.side ? "Paraguai" : "Brasil"}, {q.de}</small><p>{q.texto}</p></li>)}</ol></section>}
      <div className="acts">{S.wiped < 0 && <button className="primary" onClick={() => on(false)}>Continuar o combate</button>}<button onClick={() => on(true)}>Batalha Infinita</button><button onClick={again}>Lutar de novo</button><button onClick={quit}>Sair para o início</button><button onClick={see}>Ver o campo</button></div>
    </section></div>
  );
}
