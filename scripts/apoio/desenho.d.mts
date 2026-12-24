// Tipos de `desenho.mjs`, para os testes em TypeScript.
import type { Sim } from "../../lib/sim/sim.ts"; import type { Soldier } from "../../lib/sim/types.ts"; import type { Soldiers } from "../../lib/render/soldiers.ts"; import type { Field } from "../../lib/render/layers.ts"; import type * as Ragdoll from "../../lib/render/ragdoll.ts"; import type * as Three from "three";
export interface Modulos { raiz: string; im: (p: string) => Promise<Record<string, unknown>>; THREE: typeof Three; Sim: typeof Sim; DT: number; Soldiers: typeof Soldiers; uni: (s: Soldier) => number; Field: typeof Field; LOD: { hi: boolean; top: boolean }; rag: typeof Ragdoll }
export interface Rodada { S: Sim; V: Soldiers; F: Field; cam: Three.PerspectiveCamera; dt: number; n: number; acc: number; ms: number[]; parado: boolean; marcas: string[]; luta: string; mortos: string; conta: Conta }
export interface Conta { mortos: number; feridos: number; corpos: number; quadros: number }
export interface Batalha { seed?: number; t0?: number; T?: number; fps?: number; vel?: number; novos?: boolean; ligado?: boolean; pausa?: [number, number] | null; soma?: number; marcas?: number; camera?: boolean; cada?: ((R: Rodada) => void) | null; /** Sem a retirada de pé. */ antiga?: boolean }
export interface Gravada { marcas: string[]; luta: string; mortos: string; conta: Conta }
export type Somas = { node: string; maquina: string; quedas: Record<string, string>; vitrine: Record<string, string> } & Record<string, Gravada>;
export const RAIZ: string; export const SOMAS: string; export const CASOS: Record<string, Batalha>; export const remendos: [string, string, string][];
export function semente(k: number): void;
export function abre(raiz?: string): Promise<Modulos>;
export class Soma { h: number; f(A: ArrayBufferView): this; n(...L: number[]): this; get v(): string }
export function matrizes(V: Soldiers, s?: Soma, campo?: Field | null): Soma;
export function luta(S: Sim, s?: Soma): Soma;
export function corpos(V: Soldiers, s?: Soma): Soma;
export function eventos(S: Sim, V: Soldiers): void;
export function batalha(M: Modulos, o?: Batalha): Promise<Rodada>;
export function seca(M: Modulos, o: Batalha): Sim;
export function campo(M: Modulos, n?: number, muda?: Partial<Soldier>, quem?: (s: Soldier) => boolean): Promise<{ S: Sim; V: Soldiers; L: Soldier[]; roda: (T: number, dt?: number, parado?: boolean, ver?: () => void) => void }>;
export function quedas(r: typeof Ragdoll): Record<string, string>;
export function vitrine(M: Modulos, modo?: number): Promise<Record<string, string>>;
export function aparte<T>(arquivo: string, ...a: string[]): Promise<T>;
export function parte(nome: string, raiz?: string, modo?: number): Promise<Gravada | Record<string, string>>;
