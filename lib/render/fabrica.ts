// Fábrica de sons: tiros, cascos, vento e música são calculados noutro núcleo do processador, para não disputar o quadro com o desenho.
import * as S from "./synth";
import { Score } from "./music";
import type { Tune } from "../sim/band";

export type Pedido = ["rifle" | "cannon" | "shellburst" | "steel" | "wood" | "field" | "vento", number] | ["cough" | "hooves" | "neigh" | "scream" | "grunt" | "moan"] | ["shout" | "talk", string] | ["ui", "tick" | "order" | "deny", number] | ["roda", boolean, number, number, number] | ["musica", Tune, boolean, number];
/** Vento em rajadas. */
const vento = (sr: number) => { const n = new Float32Array(sr * 7); let a = 0, g = 0; for (let i = 0; i < n.length; i++) { a += (Math.random() * 2 - 1 - a) * 0.04; g += (Math.random() * 2 - 1 - g) * 0.00003; n[i] = a * (0.5 + Math.min(1.5, Math.abs(g) * 260)); } return n; };
/** Uma faixa por canal; nenhuma, se a música não tem essa parte. */
export function fabrica(p: Pedido): Float32Array[] {
  switch (p[0]) {
    case "musica": { const q = new Score(p[1], p[2], p[3]); if (q.blank) return []; while (!q.work(500)); return [q.d]; }
    case "field": return S.field(p[1]);
    case "vento": return [vento(p[1])];
    case "ui": return [S.ui(p[1], p[2])];
    case "roda": return [S.roda(p[1], p[2], p[3], p[4])];
    case "shout": case "talk": return [S[p[0]](p[1])];
    case "rifle": case "cannon": case "shellburst": case "steel": case "wood": return [S[p[0]](p[1])];
    default: return [S[p[0]]()];
  }
}
