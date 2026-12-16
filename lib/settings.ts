/** Faixas de som com volume próprio. */
export const TRACKS = [
  ["vozes", "Vozes", "Falas, ordens, gritos, gemidos e tosse"],
  ["tiros", "Tiros", "Carabinas e mosquetes"],
  ["canhoes", "Canhões", "Disparos e explosões de granada"],
  ["aco", "Luta de perto", "Baioneta, lança e sabre"],
  ["cavalos", "Cavalos", "Galope e relincho"],
  ["corneta", "Corneta", "Toques de ordem"],
  ["vento", "Vento", "O ar do campo, ao fundo"],
] as const;
export type Track = (typeof TRACKS)[number][0];
export type Mix = Record<Track, number>;
/** Opções do jogador, guardadas no navegador. `bodies`: 0 é sem limite. `mix`: volume de cada faixa, 1 é o normal e 2 o máximo; `off`: faixas caladas, que guardam o volume. */
export interface Options { bodies: number; prints: boolean; shake: boolean; volume: number; mix: Mix; off: Track[] }
const flat = () => Object.fromEntries(TRACKS.map(([k]) => [k, 1])) as Mix;
export const DEFAULTS: Options = { bodies: 1000, prints: true, shake: true, volume: 0.5, mix: flat(), off: [] };
const KEY = "tuiuti-opcoes", num = (v: unknown, max: number, d: number) => (typeof v === "number" && v >= 0 ? Math.min(max, v) : d);
export function load(): Options {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? "{}"), mix = flat(); for (const [k] of TRACKS) mix[k] = num(o.mix?.[k], 2, 1);
    if (!o.mix && typeof o.voices === "number") mix.vozes = num(o.voices / 0.8, 2, 1); // opção antiga, quando só as vozes tinham volume
    return { bodies: num(o.bodies, Infinity, DEFAULTS.bodies), prints: o.prints !== false, shake: o.shake !== false, volume: num(o.volume, 1, DEFAULTS.volume), mix, off: TRACKS.map(([k]) => k).filter((k) => Array.isArray(o.off) && o.off.includes(k)) };
  } catch { return { ...DEFAULTS }; }
}
export function save(o: Options) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* navegação privada: vale só para esta partida */ } }
