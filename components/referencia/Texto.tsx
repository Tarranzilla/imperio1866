// Mostra um documento .md do repositório: títulos, listas, tabelas, código e ênfase. Só o que os nossos documentos usam.
import type { ReactNode } from "react";

const liso = (s: string) => s.replace(/[`*]/g, "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function linha(s: string): ReactNode[] {
  return s.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((p, i) => {
    if (p.startsWith("`")) return <code key={i}>{p.slice(1, -1)}</code>; if (p.startsWith("**")) return <strong key={i}>{linha(p.slice(2, -2))}</strong>;
    const l = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p); if (l) return /^(https?:|\/)/.test(l[2]) ? <a key={i} href={l[2]}>{l[1]}</a> : l[1]; return p;
  });
}
interface No { t: string; f: No[] }
const itens = (N: No[], ord: boolean): ReactNode => { const L = N.map((n, i) => <li key={i}>{linha(n.t)}{n.f.length > 0 && itens(n.f, false)}</li>); return ord ? <ol>{L}</ol> : <ul>{L}</ul>; };

export default function Texto({ md }: { md: string }) {
  const L = md.replace(/\r/g, "").split("\n"), out: ReactNode[] = [], idx: [string, string][] = []; let i = 0;
  while (i < L.length) {
    const s = L[i], k = out.length; if (!s.trim()) { i++; continue; }
    const t = /^(#{1,4}) (.*)/.exec(s); if (t) { const id = liso(t[2]), T = linha(t[2]); if (t[1].length === 2) idx.push([id, t[2].replace(/[`*]/g, "")]); out.push(t[1].length === 1 ? <h1 key={k}>{T}</h1> : t[1].length === 2 ? <h2 key={k} id={id}>{T}</h2> : <h3 key={k} id={id}>{T}</h3>); i++; continue; }
    if (s.startsWith("```")) { const c: string[] = []; i++; while (i < L.length && !L[i].startsWith("```")) c.push(L[i++]); i++; out.push(<pre key={k} tabIndex={0}>{c.join("\n")}</pre>); continue; }
    if (s.startsWith("    ")) { const c: string[] = []; while (i < L.length && (L[i].startsWith("    ") || !L[i].trim())) c.push(L[i++].slice(4)); out.push(<pre key={k} tabIndex={0}>{c.join("\n").trimEnd()}</pre>); continue; }
    const im = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(s.trim()); if (im) { out.push(<figure key={k}><a href={im[2]}><img src={im[2]} width={1606} height={450} alt={im[1]} loading="lazy" /></a><figcaption>{im[1]}</figcaption></figure>); i++; continue; }
    if (s.startsWith("|")) { const r: string[][] = []; while (i < L.length && L[i].startsWith("|")) r.push(L[i++].slice(1).replace(/\|\s*$/, "").split("|").map((c) => c.trim())); out.push(<div key={k} className="rola" tabIndex={0}><table><thead><tr>{r[0].map((c, j) => <th key={j}>{linha(c)}</th>)}</tr></thead><tbody>{r.slice(2).map((q, j) => <tr key={j}>{q.map((c, n) => <td key={n}>{linha(c)}</td>)}</tr>)}</tbody></table></div>); continue; }
    const m = /^(\s*)([-*]|\d+\.) (.*)/.exec(s); if (m) { const raiz: No[] = [], ord = /\d/.test(m[2]), pilha: [number, No[]][] = [[-1, raiz]]; let ult: No | null = null;
      while (i < L.length && L[i].trim()) { const q = /^(\s*)([-*]|\d+\.) (.*)/.exec(L[i]); if (q) { const d = q[1].length; while (pilha.length > 1 && pilha[pilha.length - 1][0] > d) pilha.pop(); if (pilha[pilha.length - 1][0] < d) pilha.push([d, ult && d > 0 ? ult.f : raiz]); ult = { t: q[3], f: [] }; pilha[pilha.length - 1][1].push(ult); } else if (ult) ult.t += " " + L[i].trim(); i++; }
      out.push(<div key={k}>{itens(raiz, ord)}</div>); continue; }
    const p: string[] = []; while (i < L.length && L[i].trim() && !/^(#|!\[|\||```|\s*[-*] |\d+\. )/.test(L[i])) p.push(L[i++]); if (!p.length) p.push(L[i++]); out.push(<p key={k}>{linha(p.join(" "))}</p>);
  }
  return <div className="comidx">{idx.length > 2 && <nav className="idx" aria-label="Nesta página">{idx.map(([id, n]) => <a key={id} href={"#" + id}>{n}</a>)}</nav>}<article className="doc">{out}</article></div>;
}
