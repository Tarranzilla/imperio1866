"use client";
import { useEffect, useRef, useState } from "react";
import type { Game } from "@/lib/render/game";
import { AMMO, CAP } from "@/lib/sim/supply";
import { WORKS, type Kind } from "@/lib/sim/terrain";
import { SOUND, TUNES, type Tune } from "@/lib/sim/band";
import { LESSONS, type Tutorial } from "@/lib/tutorial";
import { LEAD } from "@/lib/sim/sim";
import { clock, esta, fatoEm, jeitoDe, nameOf, porque, pracaDe, situacao, stateOf, statusOf, story } from "@/lib/names";
import { historias } from "@/lib/historias";
import { PARTES } from "@/lib/sim/mente";
import { antesDe } from "@/lib/sim/oficios";
import { famaDe, nivelDe } from "@/lib/sim/vida";
import { ROTINA } from "@/lib/sim/gente";
import { DEFAULTS, MENTES, TRACKS, load, save, type Options, type Track } from "@/lib/settings";
import Inicio from "@/components/Inicio";
import type { Company, FireMode, Form, OrderKind, Side, Soldier } from "@/lib/sim/types";

const ORDERS: { k: OrderKind; key: string; name: string; tip: string }[] = [
  { k: "move", key: "Z", name: "Marchar", tip: "Clique no destino. Arraste para definir frente e largura da linha." },
  { k: "attack", key: "X", name: "Atacar", tip: "O batalhão reparte as companhias: duas fixam, uma flanqueia, uma fica em reserva." },
  { k: "hold", key: "C", name: "Firmar", tip: "Para onde está e aproveita a cobertura do terreno." },
  { k: "entrench", key: "V", name: "Entrincheirar", tip: "Clique e arraste. Trace quantas quiser: a tropa cava na ordem. Aro amarelo: engatado. R inverte a frente. Botão direito termina." },
  { k: "charge", key: "B", name: "Baioneta", tip: "Carga sobre a companhia inimiga mais próxima à vista." },
  { k: "retreat", key: "N", name: "Recuar", tip: "Clique no ponto de retirada." },
];
const BUILD: [Kind, string][] = [[0, "Vala, cavada três vezes mais depressa que pela infantaria."], [1, "Gabiões de vime cheios de terra: abrigo sobre o chão, onde não dá tempo ou não convém cavar."], [2, "Estacas apontadas: quem carrega contra elas perde quase todo o passo. Ponha diante de uma trincheira."], [3, "Arraste de uma margem à outra. A tropa atravessa a seco."]];
const FORMS: [Form, string][] = [["linha", "Linha"], ["atiradores", "Atiradores"], ["coluna", "Coluna"]];
const FIRES: [FireMode, string, string][] = [["livre", "À vontade", "Cada um atira quando tem alvo."], ["perto", "De perto", "Segura o fogo até 55 m."], ["salva", "Por salva", "Todos esperam a ordem de fogo (G)."]];
const phase = (l: number, h: number) => (l < 0.1 ? "noite" : l > 0.9 ? "dia" : h < 12 ? "amanhece" : "anoitece");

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
      {pick("Personagens", [["originais", "Originais"], ["novos", "Novos"]] as [Options["men"], string][], opt.men, (men) => ({ ...opt, men }), opt.men === "novos" ? "Em teste. Corpo inteiro, com rosto, mãos e farda modelados. Baixa uns 7 MB na primeira vez; no gráfico Alto, até 18 MB." : "Os bonecos do jogo desde o começo. Nada a baixar.")}
      {pick("Corpos no campo", [[1000, "1000"], [2000, "2000"], [0, "Ilimitado"]], opt.bodies, (bodies) => ({ ...opt, bodies }), opt.bodies ? `Passando de ${opt.bodies}, os mais antigos somem.` : "Nenhum corpo some. Em combates muito longos pode pesar no computador.")}
      {pick("Pegadas", [[true, "Mostrar"], [false, "Esconder"]], opt.prints, (prints) => ({ ...opt, prints }), "As trilhas de chão pisado aparecem sempre.")}
      {pick("Duração do dia", [[12, "12 min"], [24, "24 min"], [48, "48 min"], [0, "Sol parado"]], opt.day, (day) => ({ ...opt, day }), opt.day ? `Um dia inteiro passa em ${opt.day} minutos. À noite, todos enxergam e acertam menos.` : "A hora não passa. Os soldados continuam a ter fome e sono.")}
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
        <div className="mixfoot"><small>{muted ? "O som do jogo está desligado no botão Sem som, no alto da tela." : "100% é o volume normal de cada faixa."}</small><button onClick={() => change({ ...opt, volume: DEFAULTS.volume, mix: { ...DEFAULTS.mix }, off: [] })}>Restaurar áudio</button></div>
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
  const [, tick] = useState(0), [ready, setReady] = useState(false), [err, setErr] = useState(""), [tip, setTip] = useState(""), [hidden, setHidden] = useState(false);
  useEffect(() => {
    let g: Game | null = null, dead = false, iv = 0;
    import("@/lib/render/game").then(({ Game }) => {
      // deixa a tela de preparo aparecer antes do trabalho pesado
      setTimeout(() => {
        if (dead) return;
        try { g = new Game(host.current!, over.current!, side, mode === "treino" ? 1866 : (Date.now() % 100000) | 0, mode); } catch (e) { setErr(String(e)); return; }
        game.current = g; (window as unknown as { game: Game }).game = g; g.setOptions(optNow.current); setReady(true);
        iv = window.setInterval(() => { g!.drill?.tick(); tick((n) => n + 1); const c = map.current?.getContext("2d"); if (c) g!.minimap(c); }, 160);
      }, 60);
    }).catch((e) => setErr(String(e)));
    return () => { dead = true; clearInterval(iv); g?.dispose(); game.current = null; };
  }, [side, mode]);

  useEffect(() => { if (ready) game.current?.setOptions(opt); }, [opt, ready]);
  const g = game.current, S = g?.sim;
  const click = (f: () => void) => (e: React.MouseEvent<HTMLElement>) => { f(); (e.currentTarget as HTMLElement).blur(); tick((n) => n + 1); };
  const sel = g ? [...g.sel] : [], one = sel[0] as Company | undefined, trs = g ? g.trenches() : [], tr = trs[0], job = g && tr ? g.work(tr) : null;
  return (
    <main className={mode === "treino" ? "battle drill" : "battle"}>
      <div className="view" ref={host} />
      <div className={`overlay${g?.armed || g?.placing || g?.gunMove ? " armed" : ""}`} ref={over} />
      {!ready && <div className="loading"><p>{err ? "Não foi possível abrir o campo de batalha. Este jogo precisa de WebGL 2 ativo no navegador." : "Levantando a carta do terreno…"}</p>{err && <small>{err}</small>}</div>}
      {g && S && (
        <>
          <header className="top">
            <div className="score br" style={{ ["--p" as string]: `${Math.min(100, S.score[0] / 10)}%` }}><b>Brasil</b><span>{Math.floor(S.score[0])}</span></div>
            <div className="time"><strong title={S.light < 0.5 ? "No escuro se enxerga e se acerta menos" : undefined}>{clock(S.hour)}<small>{phase(S.light, S.hour)}</small></strong><div className="speed">
              <button onClick={click(() => { g.paused = !g.paused; })} data-on={g.paused} aria-label={g.paused ? "Continuar" : "Pausar"}>{g.paused ? "Continuar" : "Pausar"}</button>
              {[0.5, 1, 2, 4].map((v) => <button key={v} data-on={g.speed === v} onClick={click(() => { g.speed = v; })}>{v === 0.5 ? "½" : v}×</button>)}
              <button data-on={g.audio.muted} onClick={click(() => g.audio.mute(!g.audio.muted))}>{g.audio.muted ? "Sem som" : "Som"}</button>
              <button onClick={click(() => { g.menu = true; })}>Menu</button>
              {(S.endless || S.mode === "ate-o-fim") && S.winner < 0 && <button onClick={click(() => { S.finish(); setHidden(false); })}>Encerrar</button>}
            </div></div>
            <div className="score py" style={{ ["--p" as string]: `${Math.min(100, S.score[1] / 10)}%` }}><b>Paraguai</b><span>{Math.floor(S.score[1])}</span></div>
          </header>

          <aside className="side-panel">
            <h3>Camadas</h3>
            {([["cover", "Proteção", "P"], ["shots", "Trajetória dos tiros", "T"], ["fog", "Névoa de guerra", "J"]] as const).map(([k, n, key]) => <button key={k} className="layer" role="switch" aria-checked={g.layers[k]} onClick={click(() => g.toggle(k))}><i />{n}<kbd>{key}</kbd></button>)}
            {g.layers.cover && <ul className="legend"><li data-c="0">Protegido por terra, tronco ou trincheira</li><li data-c="1">Protegido em parte</li><li data-c="2">Exposto</li></ul>}
            <button className="med" data-sel={g.medSel} onClick={click(() => g.selectMed())}><strong>Corpo de Saúde</strong><kbd>5</kbd><span className="dead">Mortos: {S.counts(side).dead} nossos, {S.counts((1 - side) as Side).dead} deles</span><span>{S.med[side].waiting} caídos à espera</span>{S.med[side].walking > 0 && <span>{S.med[side].walking} voltando a pé</span>}<span>{S.med[side].onWay} em socorro</span><span>{S.med[side].inBed} no hospital</span><span>{S.med[side].returned} de volta à tropa</span></button>
            {g.medSel && <p className="medtip">Agem sozinhos. Clique com o botão direito para marcar um posto avançado de espera. {S.med[side].post && <button onClick={click(() => S.med[side].clearPost())}>Desfazer posto</button>}</p>}
          </aside>

          <div className="feed"><Sent g={g} click={click} /><ol className="log" aria-live="polite">{g.msgs.filter((m) => S.t - m.t < 22).slice(-6).map((m) => <li key={m.id} className={m.tone}><button onClick={click(() => g.look(m.x, m.z))}>{m.text}</button></li>)}</ol></div>

          <Pedidos g={g} click={click} />
          <aside className="side-panel sup">
            <h3>Suprimentos</h3>
            <p>{S.supply[side].alive} carregadores, {S.supply[side].busy} em viagem</p>
            <p>{S.supply[side].handing} entregadores de cartuchos</p>
            <p>{S.supply[side].boxes.length} {S.supply[side].boxes.length === 1 ? "caixa" : "caixas"}{S.supply[side].boxes.some((b) => b.n <= 0) ? `, ${S.supply[side].boxes.filter((b) => b.n <= 0).length} sem cartuchos` : ""}</p>
            <p>{S.men.filter((m) => m.side === side && !m.medic && m.st === "ok" && m.ammo <= 0).length} soldados sem munição</p>
            <div><button onClick={click(() => g.recruit(1))}>Carregador <kbd>K</kbd></button><button onClick={click(() => g.recruit(5))} aria-label="Criar cinco carregadores">+5</button></div>
            <div><button onClick={click(() => g.hire(1))}>Entregador <kbd>L</kbd></button><button onClick={click(() => g.hire(5))} aria-label="Criar cinco entregadores">+5</button></div>
            <div><button data-on={g.placing} onClick={click(() => g.placeBox())}>Caixa de munição <kbd>M</kbd></button></div>
            <h4>Rancho e sono</h4>
            <p>{g.camp.rations} porções prontas, {g.camp.cooking} cozinheiros</p>
            <p>{g.camp.bearing} rancheiros · {g.camp.sleeping} dormindo</p>
            <div><button onClick={click(() => g.feed(false))} title="Leva 24 porções da cozinha até a companhia com mais fome">Rancheiro <kbd>.</kbd></button><button onClick={click(() => g.feed(true))} title="Cada cozinheiro prepara umas 15 porções por hora do jogo">Cozinheiro</button></div>
          </aside>

          {g.drill && <Drill t={g.drill} click={click} begin={begin} quit={quit} />}
          {S.wiped >= 0 && S.winner < 0 && <div className="wiped" role="status"><strong>{S.wiped === side ? "Sua tropa foi destruída" : "Inimigo destruído"}</strong><span>A partida continua aberta até você decidir.</span><button onClick={click(() => { S.finish(); setHidden(false); })}>Terminar e ver relatório</button><button onClick={again}>Recomeçar</button><button onClick={click(() => S.goOn(true))}>Batalha Infinita</button></div>}
          {g.paused && S.winner < 0 && <p className="paused">Em pausa. As ordens dadas agora começam quando você continuar.</p>}
          {g.armed && <p className="hint">{g.armed === "entrench" && g.kind ? `${WORKS[g.kind]}: arraste o traçado.${g.kind < 3 ? " R inverte a frente." : " Vá de uma margem à outra."}` : ORDERS.find((o) => o.k === g.armed)?.tip}{g.armed === "entrench" && g.kind < 2 ? " Shift traça sem engatar." : ""} <kbd>Esc</kbd> cancela.</p>}
          {g.giving && <p className="hint">Clique na companhia que vai assumir esta obra, no campo ou na lista. <kbd>Esc</kbd> cancela.</p>}
          {g.placing && <p className="hint">Clique onde quer a caixa. Perto de uma trincheira, ela encosta sozinha. Shift põe várias. <kbd>Esc</kbd> cancela.</p>}

          {sel.length > 0 && <Troop g={g} sel={sel} />}
          {g.man && !g.gunSel.size && (sel.length === 0 || sel.includes(g.man.s.c)) && <Man g={g} click={click} />}
          {g.gunSel.size > 0 && <Battery g={g} />}
          {g.prize && <Prize g={g} />}
          {g.groups.some((q) => q.some((c) => c.active)) && <div className="groups">{g.groups.map((q, i) => { const n = q.filter((c) => c.active).length; return n ? <button key={i} data-on={sel.length === n && q.every((c) => !c.active || g.sel.has(c))} onClick={click(() => g.pickGroup(i))}><kbd>{i + 7}</kbd>{n} {n === 1 ? "companhia" : "companhias"}</button> : null; })}</div>}

          <footer className="bar">
            <canvas ref={map} width={312} height={240} className="map" aria-label="Carta do campo" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 520, z = ((e.clientY - r.top) / r.height) * 400; if (e.button === 2) g.issue("move", x, z, {}, e.shiftKey); else g.look(x, z); }} onPointerMove={(e) => { if (e.buttons & 1) { const r = e.currentTarget.getBoundingClientRect(); g.look(((e.clientX - r.left) / r.width) * 520, ((e.clientY - r.top) / r.height) * 400); } }} onContextMenu={(e) => e.preventDefault()} />
            <div className="bats" data-n={S.bats.filter((b) => b.side === side).length}>
              {S.bats.filter((b) => b.side === side).map((b, i) => {
                const n = b.co.reduce((a, c) => a + c.active, 0);
                return (
                  <section key={b.id} className={b.band ? "bat eng band" : b.cav && side === 0 ? "bat eng over" : b.eng || b.cav ? "bat eng" : "bat"} data-sel={b.co.some((c) => g.sel.has(c))}>
                    <button className="bathead" onClick={(e) => { g.pickBat(i, e.shiftKey); e.currentTarget.blur(); }}><kbd>{b.eng ? 6 : b.cav ? 0 : b.band ? "," : i + 1}</kbd><strong>{b.band ? "Música" : b.name}</strong><span>{n}</span></button>
                    {b.co.map((c) => (
                      <button key={c.id} className="co" data-sel={g.sel.has(c)} data-shaky={c.shaky} disabled={!c.active} onClick={(e) => { g.pick(c, e.shiftKey, e.detail > 1); e.currentTarget.blur(); }} onDoubleClick={() => g.look(c.cx, c.cz)}>
                        <i style={{ width: `${(100 * c.active) / c.n0}%` }} data-sup={c.sup > 0.45 ? 2 : c.sup > 0.18 ? 1 : 0} /><span>{c.name}</span><em>{!c.band && c.music > 0.1 ? "♪ " : ""}{c.shaky ? "Vacila · " : ""}{statusOf(c)}</em><b>{c.active}</b>
                      </button>
                    ))}
                  </section>
                );
              })}
            </div>
            <div className="cmd" data-off={!sel.length} onMouseLeave={() => setTip("")}>
              <div className="orders">{ORDERS.map((o) => <button key={o.k} data-on={g.armed === o.k} disabled={!sel.length} onMouseEnter={() => setTip(o.tip)} onFocus={() => setTip(o.tip)} onClick={click(() => g.arm(o.k))}>{o.k === "charge" && sel.length > 0 && sel.every((c) => c.up) ? "Carregar" : o.name}<kbd>{o.key}</kbd></button>)}</div>
              <div className="seg"><span>Formação</span>{FORMS.map(([k, n]) => <button key={k} disabled={!sel.length} data-on={one?.form === k} onClick={click(() => g.setForm(k))}>{n}</button>)}</div>
              <div className="seg"><span>Fogo</span>{FIRES.map(([k, n, t]) => <button key={k} disabled={!sel.length} data-on={one?.fire === k} onMouseEnter={() => setTip(t)} onClick={click(() => g.setFire(k))}>{n}</button>)}{one?.fire === "salva" && <button className="fire" onClick={click(() => g.volley())}>Fogo! <kbd>G</kbd></button>}</div>
              {g.sappers && !g.trench && <div className="seg"><span>Construir</span>{BUILD.map(([k, t]) => <button key={k} data-on={g.armed === "entrench" && g.kind === k} onMouseEnter={() => setTip(t)} onClick={click(() => g.build(k))}>{WORKS[k]}</button>)}</div>}
              {g.trench && tr && job ? <div className="trinfo">
                <strong>{tr.kind ? WORKS[tr.kind] : tr.up >= 1 ? "Trincheira reforçada" : "Trincheira"}</strong>
                <p>{tr.raze ? `Sendo desmanchada, resta ${Math.ceil(S.ter.done(tr) * 100)}%.` : job.dig ? `${tr.kind ? "Pronta" : "Cavada"} ${Math.floor(job.p * 100)}%.` : tr.kind ? "Obra pronta." : tr.up >= 1 ? "Parapeito com sacos de areia." : tr.up > 0 ? `Sacos de areia: ${Math.floor(tr.up * 100)}%.` : "Parapeito só de terra."} {job.c ? `Guarnecida pela ${job.c.name} do ${job.c.b.short}, ${job.c.active} homens.` : job.dig ? "Ninguém trabalhando nela." : "Vazia."}{job.w > 0 && (job.dig || tr.want || tr.raze) ? ` ${job.w} trabalhando, faltam ${Math.ceil(job.left)} s.` : ""}</p>
              </div> : null}
              {g.box && <div className="trinfo"><strong>Caixa de munição</strong><p>{g.box.n} de {CAP} cartuchos. {(() => { const k = S.supply[side].crew.filter((p) => p.box === g.box).length; return k ? `${k} a caminho com mais.` : S.supply[side].alive ? "" : "Sem carregadores: crie alguns para abastecê-la."; })()}</p><div className="seg"><button className="up" onClick={click(() => g.removeBox())}>Retirar caixa</button></div></div>}
              {g.trench && tr && <div className="seg"><span>Obra</span>
                {g.trench && (job!.dig || tr.raze || tr.kind < 2) && <button className="up" onMouseEnter={() => setTip("A companhia livre mais próxima assume; engenheiros têm preferência numa obra por terminar.")} disabled={!!job!.c && !tr.raze} onClick={click(() => g.assign(tr))}>{job!.dig || tr.raze ? "Terminar" : "Guarnecer"}</button>}
                {g.trench && (job!.dig || tr.raze || tr.kind < 2) && <button className="up" data-on={g.giving} onMouseEnter={() => setTip("Escolha a companhia que fica responsável por esta obra.")} onClick={click(() => g.give())}>Escolher companhia <kbd>H</kbd></button>}
                {!S.fixed(tr) && <button className="up" data-on={tr.raze} onMouseEnter={() => setTip("Tapa a vala ou desfaz a obra. Leva metade do tempo de construir.")} onClick={click(() => g.raze())}>{tr.raze ? "Parar desmanche" : S.ter.done(tr) < 0.03 ? "Cancelar obra" : "Desmanchar"} <kbd>Del</kbd></button>}
              </div>}
              {tr && !tr.kind && !tr.raze && !(g.trench && job!.dig) && <div className="seg"><span>Trincheira</span><button className="up" disabled={trs.every((t) => t.up >= 1)} data-on={trs.some((t) => t.want)} onMouseEnter={() => setTip("Sacos de areia no parapeito. 30 s com a companhia inteira, 1 min com metade dos homens.")} onClick={click(() => g.improve())}>{trs.every((t) => t.up >= 1) ? "Já reforçada" : trs.some((t) => t.want) ? "Parar obra" : "Pôr sacos de areia"} <kbd>U</kbd></button></div>}
              <p className="tip">{tip || (sel.length ? `${sel.length === 1 ? `${one!.name} do ${one!.b.short}` : `${sel.length} companhias`}: ${sel.every((c) => c.band) ? `${sel[0].active} músicos, desarmados. Ponha-os logo atrás da tropa que precisa de ânimo.` : `${sel.reduce((a, c) => a + c.active, 0)} homens, ${Math.round((100 * sel.reduce((a, c) => a + c.loaded, 0)) / sel.length)}% carregados, ${(sel.reduce((a, c) => a + c.men.reduce((q, m) => q + (m.st === "ok" ? m.ammo : 0), 0), 0) / Math.max(1, sel.reduce((a, c) => a + c.active, 0))).toFixed(0)} de ${AMMO} cartuchos`}` : g.trench || g.box ? "" : "Escolha uma companhia para dar ordens, ou clique numa trincheira.")}</p>
            </div>
          </footer>

          {g.menu && <div className="end"><section className="sheet menu" role="dialog" aria-modal="true" aria-label="Menu">
            <h2>Menu</h2><Settings opt={opt} change={change} hear={(k) => g.audio.sample(k)} muted={g.audio.muted} /><p>{g.bodies} {g.bodies === 1 ? "corpo" : "corpos"} no campo agora.</p>
            <div className="acts"><button className="primary" autoFocus onClick={click(() => { g.menu = false; })}>{g.drill ? "Voltar ao tutorial" : "Voltar ao combate"}</button><button onClick={again}>Recomeçar</button>{!g.drill && <button aria-pressed={S.endless} onClick={click(() => { g.segue(!S.endless); g.menu = false; })}>{S.endless ? "Desligar reforços" : "Ligar Batalha Infinita"}</button>}{!g.drill && <button onClick={() => begin(0, "treino")}>Sair e abrir o tutorial</button>}<button onClick={click(() => { window.open("/referencia", "_blank"); })}>Abrir a referência</button><button onClick={quit}>{g.drill ? "Sair do tutorial" : "Sair para o início"}</button></div>
          </section></div>}
          {S.winner >= 0 && !hidden && <End g={g} side={side} again={again} quit={quit} see={() => setHidden(true)} go={(s) => { g.vai(s); setHidden(true); }} on={(more) => { g.segue(more); setHidden(false); tick((n) => n + 1); }} />}
          {S.winner >= 0 && hidden && <button className="reopen" onClick={() => setHidden(false)}>Ver relatório</button>}
        </>
      )}
    </main>
  );
}

/** Ordens dadas na partida: a mais nova em cima; clicar leva a câmera ao ponto. */
function Sent({ g, click }: { g: Game; click: (f: () => void) => (e: React.MouseEvent<HTMLElement>) => void }) {
  const L = g.sent, last = L[L.length - 1];
  return (
    <section className="sent" aria-label="Ordens dadas">
      <button className="head" aria-expanded={g.showSent} onClick={click(() => { g.showSent = !g.showSent; })}>Ordens dadas <span>{L.length}</span></button>
      {g.showSent && (L.length ? <ol>{[...L].reverse().slice(0, 80).map((q) => <li key={q.id} data-new={q === last}><button onClick={click(() => g.look(q.x, q.z))}><time>{clock(q.h)}</time>{q.text}</button></li>)}</ol> : <p>Nenhuma ainda. Escolha uma tropa e clique com o botão direito no campo.</p>)}
    </section>
  );
}

/** Pedidos das companhias, com botões: os dois mais novos, que somem sozinhos quando passa a hora. */
function Pedidos({ g, click }: { g: Game; click: (f: () => void) => (e: React.MouseEvent<HTMLElement>) => void }) {
  const L = g.pedidos, t = g.sim.t; return (
    <ol className="pedidos" aria-label="Pedidos das companhias" aria-live="polite">{L.map((q) => <li key={q.id}>
      <button className="txt" title="Ver no campo" onClick={click(() => g.look(q.x, q.z))}>{q.texto.replace(/\.\.$/, ".")}</button>
      <div>{q.botoes.map((b, i) => <button key={b.r} data-first={i === 0} onClick={click(() => g.atende(q, b.r))}>{b.rotulo}</button>)}</div>
      <i aria-hidden="true"><b style={{ width: `${Math.max(0, Math.min(100, (100 * (q.fim - t)) / (q.fim - q.t)))}%` }} /></i>
    </li>)}</ol>
  );
}

/** Quem é o soldado escolhido: o jeito, os amigos, por que faz o que faz e o que já passou. */
function Man({ g, click }: { g: Game; click: (f: () => void) => (e: React.MouseEvent<HTMLElement>) => void }) {
  const s = g.man?.s; if (!s) return null; const S = g.sim, p = S.mente.gente.de(s), jeito = [pracaDe(s, p, S), ...jeitoDe(s, p)].filter(Boolean), fama = famaDe(p), agora = porque(s, S), vivo = s.st !== "dead" && s.st !== "gone", D = [...p.diario].sort((a, b) => b.t - a.t).filter((f, i, L) => !ROTINA.has(f.k) || L.slice(0, i).filter((q) => ROTINA.has(q.k)).length < 2).slice(0, 5); // no máximo duas linhas de rotina
  return (
    <aside className="troop homem" aria-label="Soldado">
      <h3>{nameOf(s)}<button className="x" aria-label="Fechar a ficha" onClick={click(() => { g.man = null; })}>×</button></h3>
      <p>{p.de.replace(/\.$/, "")}. {stateOf(s, S.mente.on.noticia && S.mente.noticia.vigias.has(s.id))}.{jeito.length > 0 && ` ${jeito[0].charAt(0).toUpperCase()}${jeito.join(", ").replace(/, ([^,]*)$/, " e $1").slice(1)}.`}{S.mente.on.oficios && !s.medic && s.rank !== 1 && ` Antes da guerra, era ${antesDe(p.side, p.name)}.`}</p>
      {p.apelido && <p className="fama"><b>“{p.apelido}”</b> para a companhia: {fama}.</p>}
      {agora && <p className="agora"><b>Agora:</b> {agora}{/[.!?]$/.test(agora) ? "" : "."}</p>}
      <p className="why">{vivo && `Sono ${Math.round(s.sleep * 100)}%, comida ${Math.round(s.food * 100)}%. `}{story(s)}</p>
      {p.amigos.length > 0 && <ul className="amigos" aria-label="Amigos">{p.amigos.slice(0, 3).map((i) => { const o = S.men[i], q = situacao(o, s); return <li key={i}><button disabled={o.st === "gone"} onClick={click(() => g.vai(o))}><span>{nameOf(o)}</span><em data-mal={o.st !== "ok"}>{q}</em></button></li>; })}</ul>}
      {D.length > 0 && <ol className="diario" aria-label="Diário">{D.map((f, i) => <li key={`${f.t}${f.k}${i}`}><time>{clock(f.h)}</time><span>{fatoEm(f)}</span></li>)}</ol>}
    </aside>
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

/** Painel dos canhões escolhidos. */
function Battery({ g }: { g: Game }) {
  const L = [...g.gunSel], one = L[0], A = g.sim.art, b = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => { f(); e.currentTarget.blur(); };
  return (
    <aside className="troop" aria-label="Artilharia">
      <h3>{L.length > 1 ? `${L.length} canhões` : `Canhão ${one.no}`}<span>{L.reduce((a, q) => a + q.fired, 0)} tiros</span></h3>
      {L.map((q) => { const n = A.alive(q); return <p key={q.id}><b>{q.no}.</b> {q.status}. {n} de {q.crew.length} serventes{q.ready ? ", carregado" : n > 1 && !q.to && !(q.fix > 0) && (q.took || (q.box.n > 0 && q.box.st === "chao" && !q.box.by.length)) ? ", carregando" : ""}. {q.box.st === "sem" ? "Perdeu a caixa de granadas" : `${q.box.n} granadas na caixa`}. {q.hits} atingidos.</p>; })}
      <div className="do"><button data-on={L.every((q) => q.auto)} onClick={b(() => g.gunsDo("free"))} title="Escolhem sozinhos a tropa inimiga mais cheia e mais perto">À vontade <kbd>X</kbd></button><button onClick={b(() => g.gunsDo("cease"))}>Cessar <kbd>C</kbd></button><button data-on={g.gunMove} onClick={b(() => g.gunsDo("move"))} title="Os serventes empurram o canhão até o ponto que você clicar">Mover <kbd>Z</kbd></button><button data-on={g.gunAim || L.every((q) => !!q.zone)} onClick={b(() => g.gunsDo("aim"))} title="Marca um círculo no campo. Os canhões só atiram dentro dele">Marcar área <kbd>V</kbd></button></div>
      <div className="do">{([["auto", "Automática"], ["granada", "Granada"], ["metralha", "Metralha"]] as const).map(([k, n]) => <button key={k} data-on={L.every((q) => q.load === k)} onClick={b(() => g.gunsDo(k))} title={k === "metralha" ? "42 balas de uma vez, até 160 m" : k === "granada" ? "Explode ao bater no chão" : "Metralha até 100 m, granada dali em diante"}>{n}</button>)}</div>
      {(L.some((q) => A.hands(q) < q.crew.length) || L.some((q) => q.crew.some((s) => s.gun === q && !s.gunner))) && <div className="do">{L.some((q) => A.hands(q) < q.crew.length) && <button data-on={L.some((q) => !A.hands(q))} onClick={b(() => g.gunners())} title="Serventes de ofício vêm a pé da retaguarda e completam a guarnição">Recrutar serventes <kbd>I</kbd></button>}{L.some((q) => !A.hands(q)) && <button onClick={b(() => { const q = L.find((v) => !A.hands(v)); if (q) g.manGun(q); })} title="A companhia de infantaria mais próxima cede cinco homens">Usar infantaria</button>}{L.some((q) => q.crew.some((s) => s.gun === q && !s.gunner)) && <button onClick={b(() => g.release())} title="Os soldados que servem no canhão voltam para a companhia">Devolver infantes</button>}</div>}
      <p className="why">{g.gunAim ? "Clique no centro da área, ou arraste para escolher o tamanho." : g.gunMove ? "Clique onde quer assentar o canhão." : "Botão direito no chão ou numa tropa inimiga marca o alvo."}</p>
    </aside>
  );
}

/** Canhão inimigo sem guarnição: mandar tomá-lo. */
function Prize({ g }: { g: Game }) {
  const q = g.prize!, S = g.sim, idle = !S.art.alive(q), who = S.cos.find((c) => c.gunT === q && c.side === g.side), b = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => { f(); e.currentTarget.blur(); };
  return (
    <aside className="troop" aria-label="Canhão inimigo">
      <h3>Canhão inimigo<span>{idle ? "vazio" : `${S.art.alive(q)} serventes`}</span></h3>
      <p>{!idle ? "Ainda tem guarnição. Só dá para tomar depois que os serventes caírem ou fugirem." : who ? `${who.name} do ${who.b.short} está a caminho.` : "Ninguém serve nele. Uma companhia que chegue até ele cede cinco homens, e o canhão passa a atirar por você."}</p>
      {idle && !who && <div className="do"><button onClick={b(() => g.manGun(q))}>Tomar com a companhia mais próxima</button></div>}
      <p className="why">Canhão tomado: use Devolver infantes e depois <kbd>I</kbd> para chamar serventes de ofício.</p>
    </aside>
  );
}

const word = (m: number) => (m >= 62 ? "Firme" : m >= 45 ? "Abalada" : m >= 28 ? "Muito abalada" : "Prestes a fugir");
const TIPS: Record<Tune, string> = { samba: "Batuque de guerra: a moral sobe mais e volta mais depressa.", dobrado: "Marcha de guerra: a tropa cansa menos e marcha até 14% mais rápido.", tambores: "Tambores de ataque: o medo do fogo passa mais depressa e a carga inimiga assusta menos." };
/** Quadro da tropa escolhida: moral e suas causas, cansaço, fogo recebido, comando e ordens na fila. */
function Troop({ g, sel }: { g: Game; sel: Company[] }) {
  const S = g.sim, L = sel.filter((c) => c.active > 0); if (!L.length) return null;
  const n = L.reduce((a, c) => a + c.active, 0), avg = (f: (c: Company) => number) => L.reduce((a, c) => a + f(c) * c.active, 0) / n, one = L.length === 1 ? L[0] : null;
  const worst = [...L].sort((a, b) => a.mor - b.mor)[0], mor = avg((c) => c.mor), out = L.reduce((a, c) => a + c.routing, 0), none = L.filter((c) => !c.cap).length, wait = Math.max(0, ...L.map((c) => c.queue.length + c.works.length)), why = S.mood(worst).slice(0, 3), steel = worst.cd < 20, call = L.some((c) => c.rallyT > S.t), near = Math.max(...L.map((c) => S.strays(c)));
  const bar = (name: string, v: number, text: string, bad: boolean) => <div className="gauge" data-bad={bad}><span>{name}</span><i><b style={{ width: `${Math.min(100, Math.max(0, v * 100))}%` }} /></i><em>{text}</em></div>;
  const pl = one && S.mente.on.planos ? S.mente.planos.de(one) : null, par = pl && (pl.a === one ? pl.b : pl.est === "recado" ? null : pl.a); // quem ainda não recebeu o recado não sabe do plano
  const riders = L.filter((c) => c.cav), voltou = L.reduce((a, c) => a + c.men.filter((m) => m.tours && m.st === "ok").length, 0), G = S.mente.gente, niveis = S.mente.on.vida && !L.every((c) => c.band) ? L.reduce((a, c) => { for (const m of c.men) if (m.st === "ok") a[nivelDe(G.de(m).xp)]++; return a; }, { recruta: 0, feito: 0, veterano: 0 }) : null, aulas = S.mente.licao.aulas.filter((a) => a.t >= 0 && L.includes(a.m.c)).length, nomes = one ? S.mente.vida.nomes[one.side].filter((m) => m.c === one && m.st !== "gone") : [], up = riders.some((c) => c.up);
  const sup = avg((c) => c.sup), fat = avg((c) => c.fat), zz = avg((c) => c.sleep), food = avg((c) => c.food), en = (zz + food) / 2, bed = L.reduce((a, c) => a + c.asleep, 0), eat = L.reduce((a, c) => a + c.eating, 0);
  return (
    <aside className="troop" aria-label="Quadro da tropa">
      <h3>{one ? `${one.name} do ${one.b.short}` : `${L.length} companhias`}<span>{n} de {L.reduce((a, c) => a + c.n0, 0)}</span></h3>
      {bar("Moral", mor / 95, one?.shaky && mor >= 45 ? "Em queda" : word(mor), mor < 45 || L.some((c) => c.shaky))}
      {bar("Energia", en, en > 0.6 ? "Boa" : en > 0.4 ? "Regular" : en > 0.2 ? "Baixa" : "No fim", en < 0.4)}
      <div className="half" title="A energia é metade sono, metade comida">{bar("Sono", zz, `${Math.round(zz * 100)}%`, zz < 0.3)}{bar("Comida", food, `${Math.round(food * 100)}%`, food < 0.3)}</div>
      {bar("Cansaço", fat, fat < 0.2 ? "Descansada" : fat < 0.5 ? "Cansada" : "Exausta", fat >= 0.5)}
      {bar("Sob fogo", sup, sup < 0.08 ? "Não" : sup < 0.3 ? "Pouco" : sup < 0.55 ? "Muito" : "Pregada ao chão", sup >= 0.45)}
      <p>{one ? (one.cap ? (one.cap === one.men[0] ? "Capitão no comando." : "Um sargento comanda no lugar do capitão.") : one.active > 3 ? `Sem comando. Um sargento assume em ${Math.max(1, Math.ceil(LEAD.wait - one.leadT))} s.` : "Sem comando.") : none ? `${none} sem comando.` : "Todas com comando."}{out > 0 ? ` ${out} ${out === 1 ? "homem em fuga" : "homens em fuga"}.` : ""}{one?.shaky ? " Corre risco de debandar." : ""}{niveis ? ` ${niveis.veterano} ${niveis.veterano === 1 ? "veterano" : "veteranos"}, ${niveis.recruta} ${niveis.recruta === 1 ? "recruta" : "recrutas"}${aulas ? `, ${aulas} em lição` : ""}.` : ""}{voltou ? ` ${voltou} ${voltou === 1 ? "voltou" : "voltaram"} do hospital.` : ""}{riders.length ? ` ${riders.reduce((a, c) => a + S.cav.mounted(c), 0)} a cavalo.` : ""}</p>
      {nomes.length > 0 && <p className="nomes">Homens de nome: {nomes.map((m) => <button key={m.id} title={`${nameOf(m)}: ${famaDe(G.de(m))}`} onClick={(e) => { g.vai(m); e.currentTarget.blur(); }}>“{G.de(m).apelido}”{m.st === "ok" ? "" : ` (${stateOf(m).split(",")[0].toLowerCase()})`}</button>)}</p>}
      {pl && par && <p className="combinado"><b>Combinado:</b> {pl.k === "fogo" ? <>atirar com {esta(par)} no mesmo alvo.</> : <>carregar com {esta(par)} ao toque.</>}{pl.est === "recado" ? " O mensageiro está a caminho." : ""}</p>}
      {(bed > 0 || eat > 0) && <p>{[bed ? `${bed} dormindo ou a caminho da barraca` : "", eat ? `${eat} comendo` : ""].filter(Boolean).join(", ")}.</p>}
      <div className="do" role="group" aria-label="Descanso">{([["turnos", "Por turnos", "Uma parte dorme e come enquanto o resto vigia; à noite, até metade. Com inimigo perto, dormem na própria trincheira."], ["todos", "Todos", "Todos vão dormir e comer, se não houver inimigo perto. Deixa a posição quase vazia."], ["vigilia", "Vigília", "Ninguém sai do posto. Quem passar do limite cai de sono."]] as const).map(([k, n, tip]) => <button key={k} title={tip} data-on={L.every((c) => c.watch === k)} onClick={(e) => { g.setWatch(k); e.currentTarget.blur(); }}>{n}</button>)}</div>
      {L.some((c) => c.band) && <><p>{S.band.playing ? `${S.band.heard()} companhias ouvem. Efeito inteiro até ${SOUND.full} m, some em ${SOUND.end} m.` : S.band.on ? "Parou de tocar: faltam músicos de pé." : "Em silêncio."}</p>
        <div className="do">{(Object.keys(TUNES) as Tune[]).map((k) => <button key={k} data-on={S.band.on && S.band.tune === k} title={TIPS[k]} onClick={(e) => { g.setTune(k); e.currentTarget.blur(); }}>{TUNES[k].name}</button>)}<button data-on={!S.band.on} onClick={(e) => { g.setTune(null); e.currentTarget.blur(); }}>Calar</button></div><p className="why">{TIPS[S.band.tune]} <kbd>R</kbd> troca o toque.</p></>}
      {(one ? why.length > 0 || steel : worst.mor < 62) && <p className="why">{one ? "Pesa na moral: " : `Mais abalada: ${worst.name} do ${worst.b.short}. `}{[...(steel ? ["inimigo à baioneta"] : []), ...why.map((q) => `${q.k} ${q.v > 0 ? "+" : "−"}${Math.abs(Math.round(q.v))}`)].join(", ")}</p>}
      <div className="do"><button onClick={(e) => { g.rally(); e.currentTarget.blur(); }} data-on={call} title="O capitão fica de pé e chama por 18 segundos quem foge por perto, até de outras companhias. Não dá com inimigo a menos de 35 m.">{call ? "Reagrupando…" : near ? `Reagrupar ${near}` : "Reagrupar"} <kbd>Y</kbd></button>
        {riders.length > 0 && <button onClick={(e) => { g.ride(); e.currentTarget.blur(); }} title={up ? "Deixam os cavalos e combatem a pé, com a clavina" : "Cada um volta ao seu cavalo"}>{up ? "Apear" : "Montar"} <kbd>R</kbd></button>}
        {wait > 0 && <button onClick={(e) => { g.clearQueue(); e.currentTarget.blur(); }} title="Cancela as ordens que ainda não começaram">Limpar fila ({wait})</button>}</div>
    </aside>
  );
}

function End({ g, side, again, quit, see, go, on }: { g: Game; side: Side; again: () => void; quit: () => void; see: () => void; go: (s: Soldier) => void; on: (more: boolean) => void }) {
  const [H] = useState(() => historias(g.sim)), S = g.sim, win = S.winner === side, r = [S.counts(0), S.counts(1)];
  const ace = S.men.filter((m) => m.side === side).sort((a, b) => b.kills - a.kills)[0];
  const rows: [string, (c: (typeof r)[0]) => number][] = [["Em combate", (c) => c.ok], ["Mortos", (c) => c.dead], ["Feridos no campo", (c) => c.down], ["No hospital", (c) => c.evac], ["Prisioneiros", (c) => c.sur], ["Dispersos", (c) => c.rout + c.gone]];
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
