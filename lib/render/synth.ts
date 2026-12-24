// Síntese dos sons do campo, sem arquivos externos. Só matemática: roda no navegador e no Node.
const TAU = Math.PI * 2, N = () => Math.random() * 2 - 1, rr = (a: number, b: number) => a + Math.random() * (b - a);
/** Passa-baixas de dois polos com corte que pode mudar a cada amostra. */
class Low { a = 0; b = 0; sr: number; constructor(sr: number) { this.sr = sr; } run(x: number, f: number) { const k = 1 - Math.exp((-TAU * Math.min(f, this.sr * 0.45)) / this.sr); this.a += (x - this.a) * k; this.b += (this.a - this.b) * k; return this.b; } }
/** Ressonador de dois polos (um formante). */
class Res { y1 = 0; y2 = 0; a = 0; b = 0; c = 0; set(f: number, bw: number, sr: number) { const r = Math.exp((-Math.PI * bw) / sr); this.c = -r * r; this.b = 2 * r * Math.cos((TAU * Math.min(f, sr * 0.47)) / sr); this.a = 1 - this.b - this.c; } run(x: number) { const y = this.a * x + this.b * this.y1 + this.c * this.y2; this.y2 = this.y1; this.y1 = y; return y; } }
function level(d: Float32Array, peak: number, fade = 0.02, sr = 44100) { let dc = 0; for (const v of d) dc += v; dc /= d.length; let m = 1e-6; for (let i = 0; i < d.length; i++) { d[i] -= dc; m = Math.max(m, Math.abs(d[i])); } const n = Math.floor(fade * sr); for (let i = 0; i < d.length; i++) d[i] *= (peak / m) * Math.min(1, (d.length - i) / n); return d; }
/** Onda de choque: subida instantânea, queda e sucção. */
const blast = (t: number, T: number) => (t < 0 ? 0 : (1 - t / T) * Math.exp((-1.6 * t) / T));

/** Carabina de antecarga: o cão bate na espoleta, e logo a pólvora negra estoura: estalo, baque no peito e sopro de gás. */
export function rifle(sr: number): Float32Array {
  const L = 1.5, d = new Float32Array(L * sr), a = new Low(sr), b = new Low(sr), c = new Low(sr), e = new Low(sr), t0 = rr(0.011, 0.017), T = rr(0.0016, 0.0024), f = rr(95, 125), echo = Array.from({ length: 5 }, (_, k) => ({ t: 0.07 + k * rr(0.06, 0.11), g: rr(0.05, 0.12) * Math.exp(-k * 0.45) }));
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, u = t - t0, w = N(); let v = Math.exp(-t * 900) * w * 0.16 + Math.sin(TAU * 2900 * t) * Math.exp(-t * 480) * 0.06; // espoleta
    if (u > 0) {
      const low = b.run(N(), 1500 * Math.exp(-u * 6) + 240);
      v += blast(u, T) * 1.5 + w * Math.exp(-u * 260) * 1.0 + a.run(w, 7200 * Math.exp(-u * 30) + 650) * Math.exp(-u * 21) * 3.6; // estalo e corpo
      v += Math.sin(TAU * (f * u - 22 * (1 - Math.exp(-u * 14)) / 14 + 40 * (1 - Math.exp(-u * 50)) / 50)) * Math.exp(-u * 19) * (1 - Math.exp(-u * 600)) * 0.55; // baque
      v += low * Math.exp(-u * 6.5) * 1.5 * Math.min(1, u / 0.012); // sopro
      for (const q of echo) if (u > q.t) v += e.run(w, 1500) * Math.exp(-(u - q.t) * 26) * q.g * 2.2;
      v += c.run(N(), 340) * Math.exp(-u * 3.2) * 0.9; // o estampido rolando pelo campo
    }
    d[i] = Math.tanh(v * 1.35);
  }
  return level(d, 0.95, 0.15, sr);
}
/** Canhão de bronze: pressão brutal, grave profundo que desce, zunido curto do tubo e trovão que rola. */
export function cannon(sr: number): Float32Array {
  const L = 5.2, d = new Float32Array(L * sr), a = new Low(sr), b = new Low(sr), c = new Low(sr), m = new Low(sr), T = rr(0.007, 0.01), f = rr(56, 66), ring = [417, 688, 1124, 1630].map((q) => q * rr(0.97, 1.03)), roll = Array.from({ length: 6 }, (_, k) => ({ t: 0.22 + k * rr(0.26, 0.42), g: Math.exp(-k * 0.5) * rr(0.6, 1), w: rr(5, 9) })); let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, w = N(); ph += (TAU * (26 + (f - 26) * Math.exp(-t * 5))) / sr;
    let v = blast(t, T) * 2.2 + w * Math.exp(-t * 130) * 1.1 + a.run(w, 5200 * Math.exp(-t * 13) + 520) * Math.exp(-t * 7) * 5.2 + (Math.sin(ph) + 0.6 * Math.sin(ph * 2 + 0.6) + 0.35 * Math.sin(ph * 3.02)) * Math.exp(-t * 4.2) * (1 - Math.exp(-t * 260)) * 0.6;
    v += b.run(N(), 900 * Math.exp(-t * 2.2) + 190) * Math.exp(-t * 2.1) * 4.6; ring.forEach((q, k) => { v += Math.sin(TAU * q * t) * Math.exp(-t * (9 + k * 4)) * 0.035; });
    let g = 0.16; for (const q of roll) if (t > q.t) { const u = t - q.t; g += q.g * Math.min(1, u * 22) * Math.exp(-u * q.w * 0.55); } v += c.run(N(), 420 * Math.exp(-t * 0.5) + 130) * g * Math.exp(-t * 0.75) * (0.75 + m.run(N(), 5) * 14) * 2.6; // ecos que voltam da mata
    d[i] = Math.tanh(v * 1.15);
  }
  return level(d, 0.97, 0.8, sr);
}
/** Granada que estoura no chão: racha seca, pancada abafada pela terra e torrões caindo. */
export function shellburst(sr: number): Float32Array {
  const L = 4, d = new Float32Array(L * sr), a = new Low(sr), b = new Low(sr), c = new Low(sr), e = new Low(sr), clods = Array.from({ length: 70 }, () => ({ t: 0.55 + Math.random() ** 1.4 * 2.3, g: rr(0.02, 0.1), f: rr(260, 1500), k: rr(45, 120) })); let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, w = N(); ph += (TAU * (30 + 44 * Math.exp(-t * 8))) / sr;
    let v = blast(t, 0.0045) * 2.4 + w * Math.exp(-t * 95) * 1.5 + a.run(w, 6800 * Math.exp(-t * 22) + 550) * Math.exp(-t * 7) * 4.6 + (Math.sin(ph) + 0.5 * Math.sin(ph * 2.01)) * Math.exp(-t * 6) * 0.6 + b.run(N(), 700 * Math.exp(-t * 2) + 170) * Math.exp(-t * 2) * 3.8;
    if (t > 0.3) v += e.run(N(), 2400) * Math.min(1, (t - 0.3) * 3) * Math.exp(-(t - 0.3) * 1.9) * 0.16; // chuva de terra
    d[i] = Math.tanh(v * 1.1) + c.run(0, 100);
  }
  for (const q of clods) { const s = Math.floor(q.t * sr), lp = new Low(sr); for (let i = 0; i < 0.09 * sr && s + i < d.length; i++) d[s + i] += lp.run(N(), q.f) * Math.exp((-i / sr) * q.k) * q.g * 5 * Math.exp(-(q.t - 0.55) * 0.7); }
  return level(d, 0.96, 0.5, sr);
}
/** Aço contra aço: parciais desafinadas, como lâmina e cano. */
export function steel(sr: number): Float32Array {
  const d = new Float32Array(0.55 * sr), P = [1870, 2740, 3920, 5230, 6890, 8420].map((f) => ({ f: f * rr(0.93, 1.07), k: rr(14, 38), g: rr(0.3, 1) })), lp = new Low(sr);
  for (let i = 0; i < d.length; i++) { const t = i / sr; let v = N() * Math.exp(-t * 240) * 1.2 + lp.run(N(), 700) * Math.exp(-t * 40) * 2; for (const p of P) v += Math.sin(TAU * p.f * t) * Math.exp(-t * p.k) * p.g * 0.3; d[i] = v; } return level(d, 0.8, 0.05, sr);
}
/** Madeira que se parte: estalos secos em rajada, com o corpo oco da tábua. */
export function wood(sr: number): Float32Array {
  const d = new Float32Array(0.7 * sr), n = 5 + ((Math.random() * 6) | 0), lp = new Low(sr); for (let k = 0; k < n; k++) { const t0 = k ? Math.random() ** 1.8 * 0.42 : 0, g = (k ? 0.25 + Math.random() * 0.5 : 1) * (1 - t0), f = rr(260, 900), q = rr(45, 110); for (let i = Math.floor(t0 * sr), j = 0; i < d.length && j < sr * 0.14; i++, j++) { const t = j / sr; d[i] += g * (N() * Math.exp(-t * 420) * 1.3 + Math.sin(TAU * f * t) * Math.exp(-t * q) * 0.6 + Math.sin(TAU * f * 2.71 * t) * Math.exp(-t * q * 1.6) * 0.3); } }
  for (let i = 0; i < d.length; i++) d[i] += lp.run(N(), 500) * Math.exp((-i / sr) * 9) * 0.5; return level(d, 0.85, 0.05, sr);
}
/** Resposta do campo aberto: ecos soltos da mata e uma cauda difusa que perde o brilho. */
export function field(sr: number): [Float32Array, Float32Array] {
  return [0, 1].map(() => { const d = new Float32Array(2.6 * sr), lp = new Low(sr); for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = lp.run(N(), 3600 * Math.exp(-t * 2.4) + 220) * Math.exp(-t * 2.7) * Math.min(1, t / 0.05) * 0.5; } for (let k = 0; k < 14; k++) { const s = Math.floor(rr(0.05, 0.75) * sr), g = rr(0.2, 0.9) * Math.exp(-s / sr * 2.6), q = new Low(sr); for (let i = 0; i < 0.03 * sr; i++) d[s + i] += q.run(N(), 1700) * Math.exp((-i / sr) * 130) * g * 2; } return d; }) as [Float32Array, Float32Array];
}

// ---------- vozes ----------
/** Formantes (Hz) de uma voz masculina. */
const V: Record<string, [number, number, number]> = { a: [760, 1280, 2550], A: [620, 1180, 2450], e: [430, 1950, 2600], E: [590, 1780, 2550], i: [300, 2200, 2950], y: [320, 1500, 2350], o: [440, 830, 2500], O: [590, 930, 2500], u: [330, 760, 2350], m: [260, 1050, 2200], n: [270, 1550, 2450], N: [270, 2050, 2750], l: [350, 1250, 2650], r: [450, 1380, 2300], v: [280, 1150, 2250], z: [280, 1600, 2550], j: [280, 1800, 2500], b: [220, 850, 2200], d: [220, 1650, 2600], g: [220, 1900, 2350], w: [320, 700, 2300] };
const FRIC: Record<string, [number, number, number]> = { s: [5600, 1800, 0.5], x: [2900, 1300, 0.6], f: [3800, 4200, 0.22], h: [1300, 1800, 0.3], z: [5400, 1800, 0.25], j: [2800, 1300, 0.3], v: [3500, 4000, 0.08] }, BURST: Record<string, number> = { p: 900, t: 4100, k: 1900, b: 800, d: 3500, g: 1700 };
interface Seg { d: number; F: [number, number, number]; v: number; h: number; f: number; ff: number; fb: number; burst: number; st: boolean }
export interface Tone { f0: number; end?: number; size?: number; rate?: number; effort?: number; breath?: number; rough?: number; curve?: [number, number][]; vib?: number }

/** Lê uma grafia fonética: uma letra por som, `'` antes da sílaba forte, espaço para pausa, vogal repetida para alongar. */
function segs(s: string, rate: number): Seg[] {
  const R: Seg[] = []; let st = false, last: [number, number, number] = V.a; const Q = [...s], next = (i: number) => { for (let k = i + 1; k < Q.length; k++) if ("aAeEiouOy".includes(Q[k])) return V[Q[k]]; return last; };
  Q.forEach((c, i) => {
    const o = { v: 0, h: 0, f: 0, ff: 4000, fb: 2000, burst: 0, st: false }; if (c === "'") { st = true; return; } if (c === " ") { R.push({ ...o, d: 0.07 / rate, F: last }); return; }
    if ("aAeEiouOy".includes(c)) { R.push({ ...o, d: (st ? 0.125 : 0.07) / rate, F: V[c], v: st ? 1 : 0.78, st }); last = V[c]; st = false; return; }
    if ("ptkbdg".includes(c)) { const vo = "bdg".includes(c); R.push({ ...o, d: (vo ? 0.045 : 0.065) / rate, F: vo ? V[c] : next(i), v: vo ? 0.2 : 0 }); R.push({ ...o, d: vo ? 0.012 : 0.024, F: next(i), v: vo ? 0.4 : 0, h: vo ? 0 : 0.35, burst: BURST[c] }); return; }
    const f = FRIC[c], F = V[c] ?? next(i); R.push({ ...o, d: (c === "r" ? 0.032 : f ? 0.085 : 0.06) / rate, F, v: V[c] ? (c === "r" ? 0.35 : 0.5) : 0, f: f?.[2] ?? 0, ff: f?.[0] ?? 4000, fb: f?.[1] ?? 2000, h: c === "h" ? 0.6 : 0 });
  }); return R;
}
/** Trato vocal: fonte glotal com jitter, sopro e rouquidão, passando por cinco formantes. */
export function speak(text: string, o: Tone, sr = 22050): Float32Array {
  const S = segs(text, o.rate ?? 1), size = o.size ?? 1, eff = o.effort ?? 0.4, br = o.breath ?? 0.05, rough = o.rough ?? 0, total = S.reduce((a, s) => a + s.d, 0), d = new Float32Array(Math.ceil((total + 0.12) * sr)), R = Array.from({ length: 5 }, () => new Res()), fr = new Res(), bu = new Res(), F = [...S[0].F], drift = new Low(sr);
  const open = 0.62 - eff * 0.22, close = 0.2 - eff * 0.13, kF = 1 - Math.exp(-1 / (0.014 * sr)), kA = 1 - Math.exp(-1 / (0.006 * sr)), curve = o.curve ?? [[0, 1.08], [0.25, 1.1], [1, (o.end ?? o.f0 * 0.8) / o.f0]]; let p = 0, g1 = 0, v = 0, h = 0, f = 0, amp = 1, jit = 1, odd = 0, k = 0, at = 0, push = 1, prev = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr; while (k < S.length - 1 && t - at >= S[k].d) at += S[k++].d; const s = S[k], done = t - at >= s.d, q = Math.min(1, t / total);
    let c = 0; while (c < curve.length - 2 && curve[c + 1][0] < q) c++; const A = curve[c], B = curve[c + 1], m = A[1] + (B[1] - A[1]) * Math.min(1, Math.max(0, (q - A[0]) / (B[0] - A[0] || 1)));
    push += ((s.st ? 1.14 : 1) - push) * kF * 0.4; const wob = 1 + drift.run(N(), 7) * 0.9 + (o.vib ?? 0) * Math.sin(TAU * 5.6 * t); p += (o.f0 * m * push * jit * wob) / sr;
    if (p >= 1) { p -= 1; odd ^= 1; jit = 1 + N() * (0.008 + rough * 0.05); amp = (1 + N() * (0.04 + rough * 0.25)) * (odd ? 1 - rough * 0.55 : 1); }
    const G = p < open ? 0.5 - 0.5 * Math.cos((Math.PI * p) / open) : p < open + close ? Math.cos((Math.PI * 0.5 * (p - open)) / close) : 0, dg = (G - g1) * (sr / (o.f0 * 9)); g1 = G;
    v += ((done ? 0 : s.v) - v) * kA; h += ((done ? 0 : s.h) - h) * kA; f += ((done ? 0 : s.f) - f) * kA; for (let j = 0; j < 3; j++) F[j] += (s.F[j] - F[j]) * kF;
    if (i % 24 === 0) { R[0].set((F[0] + eff * 90) * size, 75 + eff * 70, sr); R[1].set(F[1] * size, 95 + eff * 60, sr); R[2].set(F[2] * size, 150, sr); R[3].set(3500 * size, 240, sr); R[4].set(4500 * size, 340, sr); fr.set(s.ff, s.fb, sr); if (s.burst) bu.set(s.burst, 900, sr); }
    let x = dg * v * amp + N() * (br * v * (0.35 + G) + h * 0.5 + rough * v * 0.12); for (const r of R) x = r.run(x);
    x += fr.run(N()) * f * 1.4 + (s.burst && t - at < 0.012 ? bu.run(N()) * 0.9 : 0); const y = x - prev * (0.35 - eff * 0.1); prev = x; d[i] = Math.tanh(y * (1 + eff * 1.6 + rough));
  }
  return level(d, 0.9, 0.03, sr);
}
/** Grito de dor: sobe de repente, falha e morre rouco. */
export function scream(sr = 22050): Float32Array {
  const n = Math.floor(rr(7, 17)), top = rr(230, 330), w = Math.random(); return speak((w < 0.6 ? "" : "h") + (w < 0.3 ? "A" : "a") + "a".repeat(n) + (Math.random() < 0.4 ? "AA" : "ai"), { f0: top, size: rr(0.9, 0.99), effort: 1, breath: 0.12, rough: rr(0.3, 0.75), vib: rr(0.01, 0.035), curve: [[0, 0.62], [0.12, 1], [rr(0.3, 0.5), rr(0.9, 1.12)], [0.75, 0.8], [1, 0.45]] }, sr);
}
export const grunt = (sr = 22050) => speak(["hAA", "'uuh", "hEE", "'aah", "Ong", "hOO"][(Math.random() * 6) | 0], { f0: rr(105, 160), size: rr(0.88, 0.97), effort: 0.9, breath: 0.2, rough: rr(0.2, 0.6), rate: 0.9, curve: [[0, 0.9], [0.2, 1.15], [1, 0.6]] }, sr);
export const moan = (sr = 22050) => speak(["'aaaaaaaai", "'uuuuuuum", "'aAAAAAAn", "'aaaai  'aaaaaai", "m'OOOOOOO"][(Math.random() * 5) | 0], { f0: rr(90, 125), size: rr(0.88, 0.97), effort: 0.15, breath: 0.3, rough: rr(0.1, 0.35), vib: 0.02, curve: [[0, 0.95], [0.25, 1.2], [0.6, 1], [1, 0.62]] }, sr);
/** Tosse: o ar preso solta em pancadas; a última arrasta. */
/** Uma frase da roda: pandeiro (`flauta` falso) ou flauta, no compasso de `bpm`. */
export function roda(flauta: boolean, bpm: number, beats: number, sr = 22050): Float32Array {
  const b = 60 / bpm, o = new Float32Array(Math.floor(b * beats * sr)), nota = (t: number, d: number, f: (u: number, i: number) => number) => { const a = Math.floor(t * sr), n = Math.min(o.length - a, Math.floor(d * sr)); for (let i = 0; i < n; i++) o[a + i] += f(i / sr, i); };
  if (!flauta) { // couro no tempo, platinelas em cada quarto
    const F = [1, 0.25, 0.4, 0.75]; for (let k = 0; k < beats * 4; k++) { const v = F[k % 4] * (k % 8 === 4 ? 0.8 : 1), t = (k * b) / 4; let l = 0; nota(t, 0.09, (u) => { const w = Math.random() * 2 - 1, h = w - l; l = w; return h * 0.16 * v * Math.exp(-u * 42) + Math.sin(u * 2 * Math.PI * 6900) * 0.03 * v * Math.exp(-u * 30); }); if (k % 4 === 0 || k % 8 === 6) nota(t, 0.24, (u) => Math.sin(2 * Math.PI * (k % 8 === 0 ? 92 : 168) * u) * 0.5 * v * Math.exp(-u * 17)); }
  } else { // toada simples, com sopro
    const N: [number, number][] = [[7, 1], [9, 0.5], [11, 0.5], [12, 1.5], [11, 0.5], [9, 1], [7, 0.5], [4, 0.5], [5, 1], [4, 1]]; let t = 0; for (const [s, d] of N) { const f = 523.25 * 2 ** (s / 12), L = d * b * 0.94; let p = 0, a = 0; nota(t * b, L, (u) => { p += (2 * Math.PI * f * (1 + 0.004 * Math.sin(u * 33) * Math.min(1, u * 4))) / sr; a += (Math.random() * 2 - 1 - a) * 0.3; const e = Math.min(1, u * 22) * Math.min(1, (L - u) * 18); return (Math.sin(p) * 0.3 + Math.sin(2 * p) * 0.05 + a * 0.05) * e; }); t += d; }
  } return o;
}
export function cough(sr = 22050): Float32Array {
  const n = 2 + ((Math.random() * 3) | 0), at: number[] = []; let t = 0.02; for (let k = 0; k < n; k++) { at.push(t); t += rr(0.24, 0.36); } const d = new Float32Array(Math.ceil((t + 0.25) * sr)), R = [new Res(), new Res(), new Res(), new Res()], size = rr(0.94, 1.08), f0 = rr(115, 170); [[640, 130], [1250, 190], [2450, 280], [3600, 420]].forEach(([f, b], k) => R[k].set(f * size, b, sr)); const hi = new Low(sr); let p = 0;
  for (let i = 0; i < d.length; i++) { const t = i / sr; let e = 0, w = 0, u = 1; at.forEach((s, k) => { const q = t - s; if (q < 0) return; u = q; const g = (k === n - 1 ? 0.8 : 1) * (1 - k * 0.1); e += g * Math.min(1, q / 0.004) * (Math.exp(-q * 34) + 0.2 * Math.exp(-q * 11)); w += g * Math.min(1, q / 0.02) * Math.exp(-q * 13) * 0.5; });
    p += (f0 * (1.25 - Math.min(0.5, u * 1.8))) / sr; if (p >= 1) p -= 1 + N() * 0.1; const s = N(); let x = s * e + (p < 0.12 ? 1.6 : -0.2) * w * (0.6 + 0.4 * Math.random()); const raw = s - hi.run(s, 2600); x = R.reduce((a, r) => a + r.run(x), 0) * 0.5 + raw * e * 0.14; d[i] = Math.tanh(x * 2.2); }
  return level(d, 0.9, 0.06, sr);
}
/** Falas por lado: 0 em português, 1 em espanhol e guarani. */
export const TALK: string[][] = [
  ["t'a fr'iu 'oji", "k'adi a 'agwa", "'olya l'a", "m'i d'a f'ogu", "s'era ki 'elis v'eN", "k'e s'aw'dadi di k'aza", "v'ei k'a k'ompad'ri", "'esa l'ama n'un ak'aba", "t'o kum f'omi", "ki d'eus nus azh'udi", "n'un dur'mi n'ada", "'ikeru kart'uxu", "'eli falo k'i s'ai k'arni s'eka", "s'egura f'irmi"],
  ["k'e kal'or", "ven'i ak'a", "mba'eixapa", "ip'ora", "n'o ai 'agwa", "mir'a ay'a", "d'ame fw'ego", "y'a v'ienen", "x'e roga m'ombyry", "t'engo 'ambre", "aw'e gar'ua", "kw'anto f'alta", "n'o te dw'ermas", "k'e b'arro"],
];
export const SHOUT: string[][] = [["f'oooogu", "av'aaanti", "f'iiirmi", "kah'eeega", "s'eeehafila", "pohs'imaa"], ["fw'eeego", "adel'aaante", "k'aaarga", "f'iiirmes", "p'iiipu", "ap'uuunten"]];
export const CHARGE: string[][] = [["v'iiiva u braz'iiiu", "ava'aaansa", "'aaaaaaaa", "m'aaata"], ["v'iiiva la rep'uuublika", "'aaaaaaai", "m'uuueran", "v'iiiva el marisk'aaal"]];
export const talk = (s: string, sr = 22050) => speak(s, { f0: rr(88, 118), size: rr(0.87, 0.96), effort: 0.25, breath: 0.07, rate: rr(0.95, 1.2), rough: rr(0, 0.12) }, sr);
export const shout = (s: string, sr = 22050) => speak(s, { f0: rr(125, 165), size: rr(0.89, 0.98), effort: 0.95, breath: 0.08, rate: 0.92, rough: rr(0.1, 0.4), curve: [[0, 0.82], [0.35, 1.12], [0.7, 1.05], [1, 0.7]] }, sr);
/** Relincho: sobe, treme e desce, com o bufo no fim. */
export function neigh(sr = 22050): Float32Array {
  const n = Math.floor(rr(1.1, 1.7) * sr), d = new Float32Array(n), top = rr(780, 1050), sh = rr(9, 13); let p = 0; const lo = new Low(sr), hi = new Low(sr);
  for (let i = 0; i < n; i++) { const q = i / n, t = i / sr, env = Math.min(1, q / 0.06) * Math.min(1, (1 - q) / 0.18), f = top * (q < 0.15 ? 0.6 + q * 2.7 : 1 - (q - 0.15) * 0.62) * (1 + Math.sin(t * sh * 6.283) * 0.07); p += f / sr; let x = 0; for (let k = 1; k < 7; k++) x += Math.sin(p * 6.283 * k + k) / (k * 0.8 + 0.4); const s = N(), b = lo.run(s, 2400) - hi.run(s, 700); d[i] = Math.tanh((x * (0.55 + 0.45 * Math.sin(t * sh * 6.283 + 1)) * 0.5 + b * (0.35 + Math.max(0, q - 0.75) * 5)) * env * 1.6); }
  return level(d, 0.85, 0.04, sr);
}
/** Um trecho de galope de vários cavalos: batidas surdas em três tempos, desencontradas. */
export function hooves(sr = 22050): Float32Array {
  const L = 1.5, d = new Float32Array(Math.floor(L * sr)); for (let h = 0; h < 5; h++) { const T = rr(0.42, 0.5), o = Math.random() * T, v = rr(0.5, 1); for (let t = o - T; t < L; t += T) for (const [a, g] of [[0, 0.7], [0.1, 0.85], [0.19, 1]]) { const s0 = Math.floor((t + a + rr(-0.012, 0.012)) * sr), f = rr(62, 98), lo = new Low(sr), g1 = g * v * rr(0.7, 1); for (let i = 0; i < sr * 0.13; i++) { const j = s0 + i; if (j < 0 || j >= d.length) continue; const q = i / sr; d[j] += g1 * (Math.sin(6.283 * f * q * (1 + Math.exp(-q * 60))) * Math.exp(-q * 34) + lo.run(N(), 900) * Math.exp(-q * 55) * 1.4); } } }
  for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * 0.8) * Math.min(1, i / 900, (d.length - i) / 5000); return level(d, 0.85, 0.02, sr);
}

/** Sons da interface: estalo de madeira ao escolher, duas batidas de caixa ao dar ordem, zumbido baixo quando não dá. */
export function ui(k: "tick" | "order" | "deny", sr: number): Float32Array {
  const L = k === "tick" ? 0.05 : k === "order" ? 0.24 : 0.26, d = new Float32Array(Math.floor(L * sr)); let n = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr; n = n * 0.6 + (Math.random() * 2 - 1) * 0.4;
    if (k === "tick") d[i] = (Math.sin(t * 6283 * 1.9) * 0.5 + Math.sin(t * 6283 * 3.1) * 0.25 + n * 0.3) * Math.exp(-t / 0.007) * 0.5;
    else if (k === "order") { for (const [a, f, v] of [[0, 1, 1], [0.1, 1.12, 0.8]]) { const q = t - a; if (q < 0) continue; d[i] += (Math.sin(6283 * q * 170 * f * (1 - q * 1.2)) * Math.exp(-q / 0.05) * 0.6 + n * Math.exp(-q / 0.022) * 0.5) * v; } d[i] *= 0.6; }
    else for (const a of [0, 0.13]) { const q = t - a; if (q >= 0 && q < 0.11) d[i] += (Math.sin(6283 * q * 196) + Math.sin(6283 * q * 207) * 0.8) * Math.min(1, q / 0.006, (0.11 - q) / 0.02) * 0.22; }
  }
  return d;
}
