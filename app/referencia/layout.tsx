import type { Metadata } from "next";
import Menu from "@/components/referencia/Menu";
import "./referencia.css";

export const metadata: Metadata = { title: { default: "Compêndio · Tuiuti, 1866", template: "%s · Compêndio de Tuiuti" }, description: "Modelos, regras e pesquisa por trás do jogo Tuiuti, 1866" };
export default function Layout({ children }: { children: React.ReactNode }) { return <div className="ref"><Menu />{children}</div>; }
