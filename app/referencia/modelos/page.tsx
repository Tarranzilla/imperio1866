import type { Metadata } from "next";
import Vitrine from "@/components/referencia/Vitrine";
export const metadata: Metadata = { title: "Modelos" };
export default function Page() { return <main className="folha larga"><header className="topo"><h1>Modelos</h1><p>Os mesmos modelos que o jogo desenha, na luz neutra de um estúdio.</p></header><Vitrine /></main>; }
