import type { Metadata } from "next";
import { SISTEMAS } from "@/lib/referencia/sistemas";
export const metadata: Metadata = { title: "Como funciona" };
const GRUPOS = ["Base", "Combate", "Terreno", "Apoio", "Imagem e som"];
export default function Page() {
  return (
    <main className="folha"><header className="topo"><h1>Como funciona</h1><p>Cada sistema do jogo, o que ele decide e os números que valem hoje. Quase todos são lidos direto do código e mudam junto com ele.</p></header>
      <div className="comidx"><nav className="idx" aria-label="Sistemas">{GRUPOS.map((g) => <section key={g}><h3>{g}</h3>{SISTEMAS.filter((s) => s.grupo === g).map((s) => <a key={s.id} href={"#" + s.id}>{s.nome}</a>)}</section>)}</nav>
        <div className="sistemas">{GRUPOS.flatMap((g) => SISTEMAS.filter((s) => s.grupo === g)).map((s) => <section key={s.id} id={s.id}><h2>{s.nome}</h2>{s.texto.map((t) => <p key={t}>{t}</p>)}
          {s.tabela && <div className="rola" tabIndex={0}><table><thead><tr>{s.tabela.cab.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{s.tabela.lin.map((l) => <tr key={l[0]}>{l.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>}
          {s.dados && <dl className="dados">{s.dados.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
          <p className="nota">Código: {s.arquivos.map((a, i) => <span key={a}>{i > 0 && ", "}<code>{a}</code></span>)}{s.teste && <>. Teste: <code>{s.teste}</code></>}</p></section>)}</div></div></main>
  );
}
