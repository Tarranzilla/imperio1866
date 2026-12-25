import { CHARGE, SHOUT, TALK } from "./synth";
import { BPM, Score } from "./music";
import { fabrica, type Pedido } from "./fabrica";
import type { Tune } from "../sim/band";
import { RODA } from "../sim/oficios";
import type { Side } from "../sim/types";
import { TRACKS, type Mix, type Track } from "../settings";

export type Voice = "grito" | "gemido" | "dor" | "golpe" | "tosse" | "fala" | "ordem" | "carga";
const SR = 22050;
/** A banda se ouve inteira com a câmera a até `full` metros e some em `end`. */
export const EAR = { full: 14, end: 48 } as const;
/** Alcance em que a voz cai à metade, volume e quantas podem soar ao mesmo tempo. */
const VOZ: Record<Voice, { near: number; vol: number; max: number }> = { grito: { near: 34, vol: 0.5, max: 4 }, gemido: { near: 16, vol: 0.3, max: 2 }, dor: { near: 30, vol: 0.5, max: 3 }, golpe: { near: 22, vol: 0.38, max: 4 }, tosse: { near: 16, vol: 0.3, max: 2 }, fala: { near: 13, vol: 0.26, max: 3 }, ordem: { near: 40, vol: 0.5, max: 2 }, carga: { near: 42, vol: 0.46, max: 6 } };

/** Tiros, canhões e cavalos são sintetizados na hora; as vozes vêm de um arquivo feito por `scripts/vozes`. */
export class Audio {
  private c: AudioContext | null = null; private out!: GainNode; private air!: GainNode; private bus = new Map<Track, { dry: GainNode; wet: GainNode }>(); private mix: Partial<Record<Track, number>> = {}; private shots: AudioBuffer[] = []; private steel: AudioBuffer[] = []; private timber: AudioBuffer[] = []; private guns: AudioBuffer[] = []; private bursts: AudioBuffer[] = []; private bank = new Map<string, AudioBuffer[]>(); private jobs: (() => void)[] = []; private live = new Map<Voice, number>(); private vol = 0.5; private recent: number[] = []; muted = false; private timer = 0;
  private clips = new Map<string, { off: number; dur: number }[]>(); private tape: AudioBuffer | null = null; private bags = new Map<string, number[]>(); private hoof: AudioBuffer[] = []; private horse: AudioBuffer[] = []; private dead = false;
  private tunes = new Map<Tune, (AudioBuffer | null)[]>(); private set: { t: Tune; at: number; src: AudioBufferSourceNode[]; g: GainNode[]; f: BiquadFilterNode; p: StereoPannerNode; e: GainNode } | null = null;
  private ui0 = new Map<string, AudioBuffer>(); private uiT = -1;
  /** Som de um clique que fez alguma coisa. Um só por clique: a ordem cobre o estalo. */
  ui(k: "tick" | "order" | "deny") { this.start(); const c = this.c!, b = this.ui0.get(k); if (!b || c.currentTime - this.uiT < 0.09) return; this.uiT = c.currentTime; void c.resume(); this.count(k === "tick" ? "clique" : k === "order" ? "ordem dada" : "recusa", this.play("interface", [b], k === "tick" ? 0.32 : 0.5, 0, 16000, 0.02, { big: true, rate: 1 })); }
  played: Record<string, number> = {}; // quantas vezes cada som tocou
  start() {
    if (this.c) { if (this.c.state === "suspended") void this.c.resume(); return; } const c = (this.c = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : this.vol;
    const cmp = c.createDynamicsCompressor(); cmp.threshold.value = -16; cmp.knee.value = 10; cmp.ratio.value = 5; cmp.attack.value = 0.002; cmp.release.value = 0.22; this.out.connect(cmp); cmp.connect(c.destination);
    const buf = (d: Float32Array, sr = c.sampleRate) => { const b = c.createBuffer(1, d.length, sr); b.copyToChannel(d as Float32Array<ArrayBuffer>, 0); return b; };
    const cv = c.createConvolver(); this.air = c.createGain(); this.air.connect(cv); cv.connect(this.out); // eco do campo
    for (const [k] of TRACKS) { const dry = c.createGain(), wet = c.createGain(); dry.gain.value = wet.gain.value = this.level(k); dry.connect(this.out); wet.connect(this.air); this.bus.set(k, { dry, wet }); }
    const R = c.sampleRate, um = (L: AudioBuffer[], p: Pedido, sr = R) => this.pede(p, ([d]) => L.push(buf(d, sr))), add = (key: string, p: Pedido) => this.pede(p, ([d]) => { const L = this.bank.get(key) ?? []; L.push(buf(d, SR)); this.bank.set(key, L); });
    for (const k of ["tick", "order", "deny"] as const) this.pede(["ui", k, R], ([d]) => this.ui0.set(k, buf(d)));
    um(this.shots, ["rifle", R]); um(this.guns, ["cannon", R]); um(this.bursts, ["shellburst", R]); um(this.steel, ["steel", R]);
    this.pede(["field", R], (L) => { const ir = c.createBuffer(2, Math.floor(2.6 * R), R); L.forEach((d, k) => ir.copyToChannel(d.subarray(0, ir.length) as Float32Array<ArrayBuffer>, k)); cv.buffer = ir; });
    this.pede(["vento", R], ([d]) => { const w = c.createBufferSource(), wg = c.createGain(); w.buffer = buf(d); w.loop = true; wg.gain.value = 0.11; w.connect(wg); wg.connect(this.bus.get("vento")!.dry); w.start(); });
    for (let k = 0; k < 7; k++) { um(this.shots, ["rifle", R]); if (k < 5) add("tosse", ["cough"]); if (k < 3) { um(this.hoof, ["hooves"], SR); um(this.horse, ["neigh"], SR); um(this.steel, ["steel", R]); um(this.timber, ["wood", R]); } if (k < 2) { um(this.guns, ["cannon", R]); um(this.bursts, ["shellburst", R]); } }
    const spare = () => { for (let k = 0; k < 6; k++) { add("grito", ["scream"]); add("golpe", ["grunt"]); if (k < 5) add("gemido", ["moan"]); } for (const s of [0, 1]) { for (const p of CHARGE[s]) for (let k = 0; k < 2; k++) add("carga" + s, ["shout", p]); for (const p of SHOUT[s]) add("ordem" + s, ["shout", p]); for (const p of TALK[s]) add("fala" + s, ["talk", p]); } };
    for (const k of [0, 1]) add("roda" + k, ["roda", k === 1, RODA.bpm, RODA.frase, SR]);
    this.load().catch(() => { if (!this.dead) spare(); }); // sem o arquivo, volta à voz sintetizada
    for (const t of ["samba", "tambores", "dobrado"] as const) { this.tunes.set(t, [null, null]); for (const k of [0, 1]) this.pede(["musica", t, k === 1, SR], ([d]) => { if (d) this.tunes.get(t)![k] = buf(d, SR); }); }
  }
  private oficina: Worker | null = null; private espera = new Map<number, { p: Pedido; ok: (d: Float32Array[]) => void }>(); private nPed = 0;
  /** Encomenda um som. Sem Worker neste navegador, ele nasce aqui mesmo, um por vez, para não travar o jogo. */
  private pede(p: Pedido, ok: (d: Float32Array[]) => void) {
    const aqui = (q: { p: Pedido; ok: (d: Float32Array[]) => void }) => { const m = q.p[0] === "musica" ? new Score(q.p[1], q.p[2], q.p[3]) : null, passo = () => { if (!m) q.ok(fabrica(q.p)); else if (m.blank) q.ok([]); else if (m.work(6)) q.ok([m.d]); else this.jobs.push(passo); }; this.jobs.push(passo); this.timer ||= window.setInterval(() => this.jobs.shift()?.(), 40); };
    if (this.semOficina) return aqui({ p, ok });
    if (!this.oficina) try {
      const w = (this.oficina = new Worker(new URL("./fabrica.worker.ts", import.meta.url), { type: "module" }));
      w.onmessage = (e: MessageEvent<{ id: number; r: Float32Array[] }>) => { const q = this.espera.get(e.data.id); this.espera.delete(e.data.id); if (q && !this.dead) q.ok(e.data.r); if (!this.espera.size) { w.terminate(); if (this.oficina === w) this.oficina = null; } };
      w.onerror = () => { this.semOficina = true; w.terminate(); this.oficina = null; const L = [...this.espera.values()]; this.espera.clear(); if (!this.dead) L.forEach(aqui); };
    } catch { this.semOficina = true; return aqui({ p, ok }); }
    this.espera.set(++this.nPed, { p, ok }); this.oficina.postMessage({ id: this.nPed, p });
  }
  private semOficina = false;
  /** Uma gravação só, cortada em falas pelo índice. */
  private async load() {
    const [j, b] = await Promise.all([fetch("/vozes/vozes.json").then((r) => { if (!r.ok) throw r.status; return r.json() as Promise<[string, number, number, number][]>; }), fetch("/vozes/vozes.mp3").then((r) => { if (!r.ok) throw r.status; return r.arrayBuffer(); })]);
    this.tape = await new OfflineAudioContext(1, 1, SR).decodeAudioData(b); for (const [k, s, off, dur] of j) { const key = s === 2 ? k : k + s, L = this.clips.get(key) ?? []; L.push({ off, dur }); this.clips.set(key, L); }
  }
  /** Sorteio sem repetição: só volta a uma fala depois que todas as outras passaram; as duas versões da mesma frase ficam longe uma da outra. */
  private draw(key: string): { off: number; dur: number } | null {
    const L = this.clips.get(key); if (!L) return null; let b = this.bags.get(key); if (!b?.length) { const mix = (q: number[]) => { for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [q[i], q[j]] = [q[j], q[i]]; } return q; }, n = key.startsWith("carga") ? 3 : /^(fala|ordem|dor|gemido)/.test(key) ? 2 : 1; b = []; for (let v = 0; v < n; v++) b.push(...mix(L.map((_, i) => i).filter((i) => i % n === v))); this.bags.set(key, b); } return L[b.pop()!];
  }
  get recorded() { return this.tape ? [...this.clips.values()].reduce((a, q) => a + q.length, 0) : 0; }
  mute(m: boolean) { this.muted = m; if (this.c) this.out.gain.value = m ? 0 : this.vol; }
  volume(v: number) { this.vol = v; if (this.c && !this.muted) this.out.gain.value = v; }
  /** Volume de cada faixa: 1 é o normal; calada, 0. */
  levels(mix: Mix, off: Track[]) { for (const [k] of TRACKS) { this.mix[k] = off.includes(k) ? 0 : mix[k]; const b = this.bus.get(k); if (b) b.dry.gain.value = b.wet.gain.value = this.level(k); } }
  private level(k: Track) { return (this.mix[k] ?? 1) * (k === "vozes" ? 0.8 : 1); }
  /** A banda: duas fitas em laço, batucada e sopros, sempre juntas. Cada uma abaixa conforme caem os seus músicos. Chamar com frequência; nulo silencia. */
  band(t: Tune | null, d = 0, pan = 0, drums = 1, winds = 1) {
    const c = this.c; if (!c) return; const now = c.currentTime, L = t && this.tunes.get(t), ready = !!L && !!L[0] && (t === "tambores" || !!L[1]);
    if (this.set && (this.set.t !== t || !ready)) { const o = this.set; this.set = null; for (const g of o.g) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, 0.18); } for (const s of o.src) s.stop(now + 1.2); o.src[0].onended = () => { o.p.disconnect(); o.e.disconnect(); }; }
    if (!t || !ready) return; const bus = this.bus.get("musica")!;
    if (!this.set) { const f = c.createBiquadFilter(), p = c.createStereoPanner(), e = c.createGain(), at = now + 0.06; f.type = "lowpass"; f.Q.value = 0.3; f.connect(p); p.connect(bus.dry); f.connect(e); e.connect(bus.wet); const src: AudioBufferSourceNode[] = [], g: GainNode[] = []; for (const b of L!) if (b) { const s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.loop = true; v.gain.value = 0; s.connect(v); v.connect(f); s.start(at); src.push(s); g.push(v); } this.set = { t, at, src, g, f, p, e }; this.count("música", true); }
    const q = this.set, vol = 0.95 * Math.max(0, Math.min(1, (EAR.end - d) / (EAR.end - EAR.full))) ** 1.4; [drums, winds].forEach((n, k) => q.g[k]?.gain.setTargetAtTime(vol * Math.sqrt(n), now, 0.12)); q.f.frequency.setTargetAtTime(14000 / (1 + (d / 110) ** 1.4) + 300, now, 0.12); q.p.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, pan)), now, 0.12); q.e.gain.setTargetAtTime(0.06 + (0.35 * d) / (d + 160), now, 0.12);
  }
  /** Em que batida está a música que se ouve; nulo se nada toca. */
  get beat() { const q = this.set; return q && this.c ? Math.max(0, ((this.c.currentTime - q.at) * BPM[q.t]) / 60) : null; }
  /** Amostra de uma faixa, para acertar o volume no menu. Espera o som ficar pronto. */
  sample(k: Track, tries = 25) {
    this.start(); void this.c?.resume(); const n = () => Object.values(this.played).reduce((a, v) => a + v, 0), was = n();
    if (k === "musica") { const L = this.tunes.get("samba"); if (L?.[0] && L[1] && this.level(k) > 0) for (const b of L) this.count("música", this.play("musica", [b!], 0.6, 0, 16000, 0.06, { big: true, rate: 1, clip: { off: 0, dur: 5.7 } })); }
    else if (k === "vozes") this.voice((["ordem", "grito", "fala", "dor"] as const)[(Math.random() * 4) | 0], 0, 6, 0, Math.random()); else if (k === "tiros") this.shot(12, 0); else if (k === "canhoes") this.cannon(45, 0, Math.random() < 0.5); else if (k === "aco") this.steelAt(4, 0); else if (k === "cavalos") { if (Math.random() < 0.5) this.gallop(8, 0, 14); else this.neigh(12, 0); } else if (k === "corneta") { this.horn(20, 0); return; } else if (k === "interface") { this.uiT = -1; this.ui("order"); return; } else return;
    if (n() === was && tries > 0 && this.level(k) > 0 && !this.dead) window.setTimeout(() => this.sample(k, tries - 1), 200);
  }
  /** Perto: seco e brilhante. Longe: abafado, atrasado e com mais eco. */
  private play(tr: Track, L: AudioBuffer[], vol: number, pan: number, cut: number, wet: number, o: { delay?: number; big?: boolean; rate?: number; end?: () => void; /** Recebe o volume e a fonte, para calar antes do fim. */ solta?: (g: GainNode, s: AudioBufferSourceNode) => void; clip?: { off: number; dur: number } } = {}): boolean {
    const c = this.c!, now = c.currentTime; if (!L.length || vol < 0.004 || this.level(tr) <= 0) return false; const bus = this.bus.get(tr)!; if (tr !== "vozes") { this.recent = this.recent.filter((t) => now - t < 0.1); if (this.recent.length > 8 && !o.big) return false; this.recent.push(now); }
    const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(), f = c.createBiquadFilter(), e = c.createGain(); s.buffer = L[(Math.random() * L.length) | 0]; s.playbackRate.value = o.rate ?? 0.93 + Math.random() * 0.14; g.gain.value = vol; p.pan.value = Math.max(-0.9, Math.min(0.9, pan)); f.type = "lowpass"; f.frequency.value = Math.max(180, cut); f.Q.value = 0.3; e.gain.value = wet;
    s.connect(f); f.connect(g); g.connect(p); p.connect(bus.dry); g.connect(e); e.connect(bus.wet); s.onended = () => { p.disconnect(); e.disconnect(); o.end?.(); }; if (o.clip) s.start(now + (o.delay ?? 0), o.clip.off, o.clip.dur); else s.start(now + (o.delay ?? 0)); o.solta?.(g, s); return true;
  }
  private count(k: string, ok: boolean) { if (ok) this.played[k] = (this.played[k] ?? 0) + 1; }
  shot(d: number, pan: number) { if (this.c) this.count("tiro", this.play("tiros", this.shots, 0.62 / (1 + (d / 42) ** 1.15), pan, 16000 / (1 + (d / 55) ** 1.5), 0.18 + (0.9 * d) / (d + 130), { delay: Math.min(0.9, d / 340) })); }
  cannon(d: number, pan: number, burst = false) { if (this.c) this.count(burst ? "granada" : "canhão", this.play("canhoes", burst ? this.bursts : this.guns, (burst ? 1.35 : 1.6) / (1 + (d / 120) ** 1.1), pan, 15000 / (1 + (d / 90) ** 1.4), 0.25 + (0.9 * d) / (d + 160), { delay: Math.min(1.6, d / 340), big: true, rate: 0.94 + Math.random() * 0.1 })); }
  clash(d: number, pan: number) { if (Math.random() < 0.7) this.steelAt(d, pan); }
  /** Peça de madeira que se quebra; `f`: força do golpe. */
  crack(d: number, pan: number, f: number) { if (this.c && this.timber.length) this.count("madeira", this.play("canhoes", this.timber, (0.3 + 0.5 * f) / (1 + (d / 30) ** 1.2), pan, 13000 / (1 + d / 80), 0.12, { delay: Math.min(0.5, d / 340) })); }
  private steelAt(d: number, pan: number) { if (this.c) this.count("aço", this.play("aco", this.steel, 0.2 / (1 + d / 22), pan, 12000 / (1 + d / 60), 0.15)); }
  /** Há gravações: cada balão pode soar com a sua própria frase. */
  get gravada() { return !!this.tape; }
  /** A frase `n` do repertório de conversa ou de ordens. São duas gravações seguidas por frase; cada homem usa sempre a mesma. Sem o arquivo, cala. */
  frase(side: Side, n: number, d: number, pan: number, seed: number, k: Voice = "fala") { const clip = this.tape && this.clips.get(`${k}${side}`)?.[2 * n + (seed < 0.5 ? 0 : 1)]; return clip ? this.voice(k, side, d, pan, seed, clip) : false; }
  /** Voz de um soldado; `seed` dá a cada homem o seu timbre. `certo`: a gravação a tocar, em vez do sorteio. */
  voice(k: Voice, side: number, d: number, pan: number, seed: number, certo?: { off: number; dur: number }): boolean {
    if (!this.c || this.level("vozes") <= 0) return false; const q = VOZ[k], n = this.live.get(k) ?? 0, vol = q.vol / (1 + (d / q.near) ** 1.35); if ((n >= q.max && !certo) || vol < 0.006) return false; const key = this.clips.has(k) ? k : k + side, clip = certo ?? (this.tape ? this.draw(key) : null), L = clip ? [this.tape!] : this.bank.get(k) ?? this.bank.get(k + side); if (!L) return false;
    const ok = this.play("vozes", L, vol, pan, 9000 / (1 + (d / 70) ** 1.3), 0.08 + (0.5 * d) / (d + 90), { clip: clip ?? undefined, rate: clip ? 0.94 + seed * 0.08 : 0.9 + seed * 0.12, delay: Math.min(0.5, d / 340), end: () => this.live.set(k, (this.live.get(k) ?? 1) - 1) }); if (ok) this.live.set(k, n + 1); this.count(k, ok); return ok;
  }
  gallop(d: number, pan: number, n: number) { if (this.c) this.count("galope", this.play("cavalos", this.hoof, (0.5 * Math.min(1, n / 14)) / (1 + (d / 38) ** 1.3), pan, 3200 / (1 + d / 120), 0.1, { big: true })); }
  neigh(d: number, pan: number) { if (this.c) this.count("relincho", this.play("cavalos", this.horse, 0.34 / (1 + (d / 40) ** 1.25), pan, 8000 / (1 + d / 80), 0.2 + d / (d + 160), { delay: Math.min(0.6, d / 340) })); }
  /** Uma frase da música da roda, baixinha: só de perto. */
  roda(side: number, d: number, pan: number) { if (this.c) this.count("roda", this.play("musica", this.bank.get("roda" + side) ?? [], (side ? 0.16 : 0.3) * Math.max(0, 1 - d / 45) ** 1.3, pan, 9000 / (1 + d / 30), 0.05 + d / 300, { big: true, rate: 1, solta: (g, s) => { this.frasear = { g, s }; } })); }
  private frasear: { g: GainNode; s: AudioBufferSourceNode } | null = null;
  /** O tocador parou, ou o jogo: a frase cala na hora. */
  calaRoda() { const q = this.frasear, c = this.c; this.frasear = null; if (!q || !c) return; q.g.gain.cancelScheduledValues(c.currentTime); q.g.gain.setTargetAtTime(0, c.currentTime, 0.12); q.s.stop(c.currentTime + 0.8); }
  horn(d: number, side: number) {
    const c = this.c; if (!c) return; const notes = side ? [523, 523, 659, 784, 659, 784] : [392, 523, 659, 523, 659, 784]; let t = c.currentTime;
    const g = c.createGain(), f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1100; f.Q.value = 0.8; g.gain.value = 0.22 / (1 + d / 110); f.connect(g); g.connect(this.bus.get("corneta")!.dry);
    notes.forEach((n, i) => { const o = c.createOscillator(), e = c.createGain(), l = i === notes.length - 1 ? 0.5 : 0.13; o.type = "sawtooth"; o.frequency.value = n; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1, t + 0.02); e.gain.setValueAtTime(1, t + l * 0.75); e.gain.linearRampToValueAtTime(0, t + l); o.connect(e); e.connect(f); o.start(t); o.stop(t + l); t += l + 0.015; });
  }
  stop() { this.dead = true; clearInterval(this.timer); this.jobs.length = 0; this.oficina?.terminate(); this.oficina = null; this.espera.clear(); this.c?.close(); this.c = null; }
}
