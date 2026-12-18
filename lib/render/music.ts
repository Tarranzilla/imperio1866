// Música da banda, composta e tocada em código: nenhuma gravação nem melodia de terceiros.
import type { Tune } from "../sim/band";
const TAU = Math.PI * 2, N = () => Math.random() * 2 - 1, hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
type Note = (t: number, dur: number, f: number, v: number) => [number, (u: number) => number];
/** Passa-faixa simples para os ruídos. */
const band = (f: number, q: number, sr: number) => { const w = (TAU * f) / sr, a = Math.sin(w) / (2 * q), c = Math.cos(w); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return (x: number) => { const y = (a * (x - x2) + 2 * c * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
/** Metal e madeira: harmônicos que abrem com o ataque, com um fio de vibrato. */
const wind = (H: number[], open: number, vib: number, breath = 0): Note => (_t, dur, f, v) => { const d1 = 1 + N() * 0.0025, p0 = Math.random() * TAU, L = dur + 0.06; return [L, (u) => { const at = Math.min(1, u / 0.022), rel = u > dur ? Math.max(0, 1 - (u - dur) / 0.06) : 1, env = at * rel * (0.78 + 0.22 * Math.exp(-u * 9)), br = open * (0.45 + 0.55 * Math.exp(-u * 5)) * at, p = TAU * f * d1 * u + (u > 0.14 ? vib * Math.sin(TAU * 5.4 * u + p0) * Math.min(1, (u - 0.14) * 5) : 0) - 0.5 * Math.exp(-u * 60); let x = 0; for (let k = 0; k < H.length; k++) if (f * (k + 1) < 9000) x += H[k] * br ** (k * 0.35) * Math.sin(p * (k + 1)); return (x + N() * breath) * env * v; }]; };
const trumpet = wind([1, 0.95, 0.8, 0.62, 0.45, 0.3, 0.2, 0.12, 0.07], 0.95, 0.16, 0.01), horn = wind([1, 0.7, 0.42, 0.22, 0.1, 0.05], 0.8, 0.05), tuba = wind([1, 0.62, 0.3, 0.14, 0.06], 0.8, 0.02, 0.01), clarinet = wind([1, 0.05, 0.6, 0.04, 0.32, 0.03, 0.14], 1, 0.06, 0.015);
const surdo = (f: number, open: boolean, sr: number): Note => (_t, _d, _f, v) => { const n = band(420, 0.8, sr); return [open ? 0.6 : 0.16, (u) => v * (Math.sin(TAU * (f * u + (f * 0.5 * (1 - Math.exp(-u * 32))) / 32)) * Math.exp(-u * (open ? 6.5 : 26)) + n(N()) * Math.exp(-u * 70) * 1.3) * Math.min(1, u / 0.002)]; };
const snare = (sr: number, len = 0.11): Note => (_t, _d, _f, v) => { const a = band(2700, 0.5, sr), b = band(5200, 0.7, sr); return [len, (u) => v * ((a(N()) * 1.3 + b(N())) * Math.exp((-u * 3.6) / len) + Math.sin(TAU * 196 * u) * Math.exp(-u * 42) * 0.6)]; };

/** Melodias: [nota, duração em semicolcheias]; 0 é pausa. Um compasso de dois tempos por linha. */
const BATUQUE: number[][] = [ // ré menor, grave e pesado
  [62, 3, 62, 1, 65, 2, 64, 2], [62, 4, 57, 4], [58, 3, 58, 1, 62, 2, 60, 2], [61, 6, 0, 2], [62, 3, 62, 1, 65, 2, 69, 2], [70, 4, 69, 2, 65, 2], [67, 3, 65, 1, 64, 2, 61, 2], [62, 6, 0, 2],
  [69, 4, 69, 2, 70, 2], [69, 3, 67, 1, 65, 4], [67, 4, 67, 2, 70, 2], [69, 6, 0, 2], [65, 3, 64, 1, 62, 2, 65, 2], [70, 3, 69, 1, 67, 4], [64, 2, 67, 2, 64, 2, 61, 2], [62, 8]];
const MARCHA: number[][] = [ // sol menor, passo cerrado
  [67, 2, 0, 1, 67, 1, 67, 2, 70, 2], [69, 3, 67, 1, 66, 4], [67, 2, 0, 1, 67, 1, 70, 2, 74, 2], [72, 6, 0, 2], [75, 3, 74, 1, 72, 2, 70, 2], [69, 4, 66, 2, 69, 2], [72, 2, 69, 2, 66, 2, 62, 2], [67, 6, 0, 2],
  [74, 4, 74, 3, 75, 1], [74, 4, 70, 4], [72, 4, 72, 3, 74, 1], [69, 6, 0, 2], [70, 3, 69, 1, 67, 2, 70, 2], [75, 3, 74, 1, 72, 4], [69, 2, 72, 2, 69, 2, 66, 2], [67, 8]];
/** Acordes por compasso: baixo e três vozes do meio. */
const CH: Record<string, number[]> = { Dm: [50, 57, 62, 65], Gm: [43, 58, 62, 67], A7: [45, 55, 61, 64], Bb: [46, 58, 62, 65], D7: [50, 54, 60, 66], Cm: [48, 55, 60, 63] };
const HB = "Dm Dm Gm A7 Dm Bb Gm Dm Dm Dm Gm A7 Dm Gm A7 Dm".split(" "), HM = "Gm D7 Gm Cm Cm D7 D7 Gm Gm Gm Cm D7 Gm Cm D7 Gm".split(" ");
export const BPM: Record<Tune, number> = { samba: 84, dobrado: 92, tambores: 88 };

/** Uma camada (batucada ou sopros) de um toque, escrita aos poucos para não travar o jogo. Emenda no próprio começo. */
export class Score {
  d: Float32Array; private ev: [number, number, number, number, Note][] = []; private sr: number; private notes = 0;
  constructor(tune: Tune, winds: boolean, sr = 22050) {
    this.sr = sr; const s = 15 / BPM[tune], bars = 16; this.d = new Float32Array(Math.round(bars * 8 * s * sr)); const at = (bar: number, k: number, dur: number, f: number, v: number, n: Note) => this.ev.push([(bar * 8 + k) * s + N() * 0.005 + 0.006, dur * s * 0.92, f, v * (0.9 + Math.random() * 0.2), n]);
    const hit = (p: string, n: Note, v: number, f = 0) => { for (let b = 0; b < bars; b++) for (let k = 0; k < 8; k++) { const c = p[(b * 8 + k) % p.length]; if (c !== ".") at(b, k, 1, f, v * (c === "X" ? 1 : 0.45), n); } };
    const roll = (b: number, k: number, n: number, v0: number, v1: number) => { for (let q = 0; q < n; q++) at(b, k + q / 4, 0.25, 0, v0 + ((v1 - v0) * q) / n, snare(sr, 0.07)); };
    if (tune === "samba" && !winds) { // surdos na frente, caixa abafada; nada de pratinelas
      hit("X.....x.X..x....", surdo(54, true, sr), 1.7); hit("....X.......X.x.", surdo(74, true, sr), 1.2); hit("x..x..x.x..x.xx.", surdo(104, false, sr), 0.75); hit("..X...X...X..xX.", snare(sr, 0.13), 0.34);
      for (const b of [3, 7, 11]) roll(b, 5, 12, 0.08, 0.36); roll(15, 4, 16, 0.08, 0.5);
    } else if (tune === "dobrado" && !winds) {
      hit("X...X...", surdo(56, true, sr), 1.6); hit("X.xxX.xxX.xxXxXx", snare(sr, 0.1), 0.46); hit("......x.......xx", surdo(88, true, sr), 0.8);
      for (const b of [3, 7, 11, 15]) roll(b, 4, 16, 0.12, 0.46);
    } else if (tune === "tambores" && !winds) {
      hit("X..X..X.X...X.X.X..X..X.X.X.X.X.", surdo(50, true, sr), 1.9); hit("X...X...X...X...X...X...X.X.X.X.", surdo(72, true, sr), 1.0); hit("..x...x...x..xx...x...x.x.x.xxxx", surdo(110, false, sr), 0.8); hit("....X.......X...", snare(sr, 0.18), 0.6);
      for (const b of [1, 3, 5, 7, 9, 11, 13]) roll(b, 6, 8, 0.1, 0.4); roll(14, 4, 16, 0.08, 0.3); roll(15, 0, 32, 0.2, 0.62);
    } else if (tune !== "tambores") {
      const M = tune === "samba" ? BATUQUE : MARCHA, H = tune === "samba" ? HB : HM; M.forEach((L, b) => {
        let k = 0; for (let i = 0; i < L.length; i += 2) { const [m, w] = [L[i], L[i + 1]]; if (m) { at(b, k, w, hz(m - 12), 0.3, horn); at(b, k, w, hz(m - 12) * 1.004, 0.2, tuba); at(b, k, w, hz(m), b > 7 ? 0.24 : 0.12, trumpet); if (b > 7) { at(b, k, w, hz(m) * 1.003, 0.14, trumpet); at(b, k, w, hz(m), 0.08, clarinet); } } k += w; }
        const c = CH[H[b]], r = c[0] - 12 < 33 ? c[0] : c[0] - 12; if (tune === "samba") { at(b, 0, 5, hz(r), 0.6, tuba); at(b, 6, 2, hz(r), 0.45, tuba); for (const q of c.slice(1)) at(b, 0, 7.5, hz(q), 0.06, horn); }
        else { at(b, 0, 3, hz(r), 0.6, tuba); at(b, 4, 3, hz(r), 0.55, tuba); for (const q of c.slice(1)) for (const p of [0, 3, 4]) at(b, p, p === 3 ? 0.8 : 1.6, hz(q), 0.075, horn); }
      });
    }
    this.notes = this.ev.length;
  }
  /** Este toque não tem esta camada. */
  get blank() { return !this.notes; }
  /** Toca mais algumas notas na fita. Verdadeiro: acabou. */
  work(ms = 5): boolean {
    const t0 = performance.now(), { d, sr } = this; while (this.ev.length) { const [t, dur, f, v, n] = this.ev.pop()!, [L, fn] = n(t, dur, f, v), a = Math.max(0, Math.round(t * sr)), m = Math.floor(L * sr); for (let i = 0; i < m; i++) d[(a + i) % d.length] += fn(i / sr); if (this.ev.length && performance.now() - t0 > ms) return false; }
    let rms = 0; for (const x of d) rms += x * x; rms = Math.sqrt(rms / d.length) || 1; for (let i = 0; i < d.length; i++) d[i] = Math.tanh((d[i] / rms) * 0.17) ; return true;
  }
}
