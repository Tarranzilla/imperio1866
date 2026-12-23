import type * as THREE from "three";
export type Mats = Record<string, THREE.Material>;
export function studio(canvas: HTMLCanvasElement, w: number, h: number): { R: THREE.WebGLRenderer; s: THREE.Scene; cam: THREE.PerspectiveCamera; key: THREE.DirectionalLight; fl: THREE.Mesh; M: Mats };
