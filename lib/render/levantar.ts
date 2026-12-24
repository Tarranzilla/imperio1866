// Pessoa B. As poses de quem se levanta: de costas senta e ajoelha; de bruços empurra o chão e ajoelha.
import { suave } from "./mistura.ts";

/** Da pose deitada à de joelho: tronco, pés, mão da arma e mão livre. De costas, de bruços e sentado, dois momentos cada; o último, de joelho pegando a arma, é de todos. Também serve a quem acorda, em `soldiers.ts`. */
export const LEVANTA: readonly (readonly number[])[] = [
  [0.16, 0, -1.0, 0.12, 0.8, 0.05, 0.6, 0.05, -0.16, 0.34, -0.02, 0.32, 0.05, -0.2], [0.14, -0.04, -0.26, 0.22, 0.5, 0.01, 0.64, 0.01, -0.12, 0.4, 0.27, 0.3, 0.05, -0.2],
  [0.15, 0, 1.02, 0, -0.78, 0.06, -0.72, 0.06, -0.2, 0.07, 0.64, 0.22, 0.07, 0.64], [0.32, -0.06, 0.85, 0.1, -0.4, 0.07, -0.36, 0.07, -0.22, 0.09, 0.5, 0.2, 0.36, 0.34],
  [0.14, -0.08, -0.02, 0.05, 0.5, 0, 0.42, 0, -0.14, 0.42, 0.26, 0.28, 0.06, -0.04], [0.14, -0.06, 0.06, 0.2, 0.46, 0, 0.38, 0, -0.14, 0.42, 0.26, 0.28, 0.05, -0.02],
  [0.45, 0, 0.42, -0.12, 0.3, 0, -0.33, 0.07, -0.38, 0.22, 0.27, 0.16, 0.5, 0.33],
];
/** Deitado, só: de costas, de bruços e encolhido de lado. De onde quem se levanta parte. */
export const DEITADO = { costas: [0.13, 0, -1.46, 0, 0.62, 0.06, 0.54, 0.06, -0.3, 0.07, -0.22, 0.16, 0.26, -0.12], brucos: [0.135, 0, 1.46, 0, -0.86, 0.06, -0.84, 0.06, -0.2, 0.06, 0.86, 0.2, 0.06, 0.8], lado: [0.15, 0, -1.4, -0.95, 0.4, 0.14, 0.33, 0.2, -0.26, 0.09, -0.4, 0.05, 0.26, -0.14] };
/** Fração do tempo de `levanta` em que ele pega a arma do chão. */ export const PEGA = [0.52, 0.76] as const;
/** De joelho, a pegar a arma: o joelho da frente é o do outro lado, senão o antebraço atravessa a coxa. */ const JOELHO = [0.45, 0, 0.42, -0.12, -0.33, 0.07, 0.3, 0, -0.38, 0.22, 0.27, 0.17, 0.52, 0.32];
/** Para onde aponta a arma da pose. */ const rumo = (t: Float32Array) => { const c = Math.cos(t[17]); return [Math.sin(t[18]) * c, Math.sin(t[17]), Math.cos(t[18]) * c]; };
const rampa = (u: number, a: number, b: number) => suave((u - a) / (b - a));
/** Escreve em `t` (os 21 números) a pose no tempo `u` (0 a 1). `costas`: partiu de costas. `fim`: a pose pedida pela simulação, à qual chega em 1. `arma`: onde a arma está no chão, até ele pegá-la; sem ela, a de `fim`. */
export function levanta(t: Float32Array, u: number, costas: boolean, fim: Float32Array, arma?: ArrayLike<number> | null) {
  const b = costas ? 0 : 2, A = costas ? DEITADO.costas : DEITADO.brucos, B = LEVANTA[b], C = LEVANTA[b + 1], D = JOELHO, a = rampa(u, 0.03, 0.27), c = rampa(u, 0.24, 0.5), d = rampa(u, 0.5, 0.76), e = rampa(u, 0.74, 1);
  for (let k = 0; k < 14; k++) { let v = A[k] + (B[k] - A[k]) * a; v += (C[k] - v) * c; v += (D[k] - v) * d; t[k] = v + (fim[k] - v) * e; }
  if (arma) { // a arma sobe com a mão e gira por fora do corpo, nunca através dele
    const g = [-0.4, 0.2, 0.26, 0.35, 0.1], w = rampa(u, 0.5, 0.84); for (let k = 0; k < 5; k++) { let x = arma[k]; if (k === 4) { x = Math.atan2(Math.sin(x), Math.cos(x)); if (x > 1.7) x -= 2 * Math.PI; } const v = x + (g[k] - x) * (k > 2 ? w : d); let r = fim[14 + k] - v; if (k === 4) r = Math.atan2(Math.sin(r), Math.cos(r)); t[14 + k] = v + r * e; }
    const D0 = rumo(fim), D1 = rumo(t), q = [0, 1, 2].map((k) => fim[8 + k] - fim[14 + k]), l = q[0] * D0[0] + q[1] * D0[1] + q[2] * D0[2]; for (let k = 0; k < 3; k++) { const v = t[14 + k] + D1[k] * l * e + (q[k] - D0[k] * l) * e + 0.02 * (1 - e); t[8 + k] += (v - t[8 + k]) * d; } // a mão corre pelo cano enquanto a arma se ergue, sem soltá-la
  } else for (let k = 14; k < 19; k++) t[k] = fim[k];
  t[19] = fim[19] * e; t[20] = fim[20] * e;
}
/** Quanto a pose está deitada, de 0 a 1. As pernas, os pés e os cotovelos misturam as duas maneiras de dobrar por este peso, sem degrau para quem se levanta. */
export function deitado(py: number, l: number) { l = Math.abs(l); return py < 0.35 && l > 0.75 ? 1 : py > 0.47 || l < 0.45 ? 0 : suave((0.47 - py) / 0.12) * suave((l - 0.45) / 0.3); }
