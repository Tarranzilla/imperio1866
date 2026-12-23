"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const P = [["/referencia", "Início"], ["/referencia/modelos", "Modelos"], ["/referencia/soldados", "Soldados"], ["/referencia/rostos", "Rostos"], ["/referencia/sistemas", "Como funciona"], ["/referencia/sombras", "Sombras"], ["/referencia/shaders", "Shaders"], ["/referencia/navegacao", "Navegação"], ["/referencia/inteligencia", "Inteligência"], ["/referencia/projeto", "Projeto"]] as const;
export default function Menu() {
  const at = usePathname();
  return <nav className="rnav" aria-label="Compêndio"><div>{P.map(([h, n]) => <Link key={h} href={h} aria-current={at === h ? "page" : undefined}>{n}</Link>)}</div><a className="jogar" href="/">Jogar</a></nav>;
}
