"use client";
// Fundo da capa: a foto aparece na hora e, quando o computador aguenta, dá lugar à batalha ao vivo.
import { useEffect, useRef, useState } from "react";
import type { Game } from "@/lib/render/game";
import type { Options } from "@/lib/settings";

/** Só a foto: tela estreita, sem mouse, menos movimento ou economia de dados. O nível gráfico baixo também fica com ela. */
const foto = () => matchMedia("(prefers-reduced-motion: reduce)").matches || matchMedia("(max-width: 900px)").matches || !matchMedia("(any-pointer: fine)").matches || !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
const naCena = (o: Options): Options => ({ ...o, day: 0, prints: true, shake: true });
let lento = false; // engasgou uma vez: até recarregar a página, fica a foto

export default function CenaViva({ opt }: { opt: Options }) {
  const host = useRef<HTMLDivElement>(null), jogo = useRef<Game | null>(null), agora = useRef(opt), quer = useRef(true), vista = useRef(true);
  const [viva, setViva] = useState(false), [anda, setAnda] = useState(true); useEffect(() => { agora.current = opt; if (opt.gfx !== "baixo") jogo.current?.setOptions(naCena(opt)); }, [opt]);
  const leve = opt.gfx === "baixo";
  useEffect(() => {
    if (leve || lento || foto()) return;
    let g: Game | null = null, fim = false, iv = 0; const el = host.current!;
    const olho = new IntersectionObserver(([e]) => { vista.current = e.isIntersecting; if (jogo.current) jogo.current.roda(vista.current && quer.current); }, { threshold: 0.05 }); olho.observe(el);
    const desiste = (por: string) => { console.info("cena ao vivo desligada:", por); clearInterval(iv); jogo.current = null; g?.dispose(); g = null; setViva(false); };
    const abre = async () => {
      try {
        const { Game } = await import("@/lib/render/game"); if (fim) return;
        const o = agora.current; if (o.gfx === "baixo") return;
        g = new Game(el, document.createElement("div"), 0, 1866, "cena"); g.setOptions(naCena(o));
        el.firstElementChild?.addEventListener("webglcontextlost", () => { if (!fim && g) desiste("a placa de vídeo parou"); });
        await g.prepara(); if (fim || !g) return; jogo.current = g; if (process.env.NODE_ENV === "development") (window as unknown as { cena: Game }).cena = g; g.roda(vista.current && quer.current);
        setTimeout(() => { if (!fim && g) setViva(true); }, 700); // espera os primeiros quadros, que ainda sobem texturas
        let ruim = 0; iv = window.setInterval(() => { if (!g || document.hidden || !vista.current || !quer.current) { ruim = 0; return; } ruim = g.fps < 22 ? ruim + 1 : 0; if (ruim > 4) { lento = true; desiste("poucos quadros por segundo"); } }, 1000);
      } catch (e) { if (!fim) desiste(String(e)); }
    };
    const t = window.setTimeout(() => void abre(), 1200); // a página responde primeiro
    return () => { fim = true; clearTimeout(t); clearInterval(iv); olho.disconnect(); jogo.current = null; g?.dispose(); g = null; setViva(false); };
  }, [leve]);
  return (
    <>
      <div className="vivo" ref={host} data-on={viva} aria-hidden="true" />
      {viva && <button className="pausa" onClick={() => { quer.current = !anda; jogo.current?.roda(!anda && vista.current); setAnda(!anda); }}>{anda ? "Pausar cena" : "Continuar cena"}</button>}
    </>
  );
}
