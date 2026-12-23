import type * as THREE from "three";
import type { Mats } from "./cena";
/** Corpo montado: peças por material, com pesos por osso. `lod` funde pontos em células de `h` metros (`hh` na cabeça e nas mãos). */
export interface Corpo { tris: number; lod(h: number, hh: number): Corpo }
export type Pose = { body: unknown; tool?: unknown };
export function soldier(o: unknown, q?: { body?: number; head?: number; hand?: number; foot?: number }): Corpo;
export function posed(b: Corpo, pose: Pose, M: Mats): THREE.Group;
export const POSES: Record<string, () => Pose>;
