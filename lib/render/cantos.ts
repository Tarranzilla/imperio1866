// Os recantos da turma: o barril, a mala ou a manta e as coisas em volta, uma malha por tipo repetida por instância, só perto da câmera.
import * as THREE from "three";
import type { Flame } from "./firelight";
import { OBRADA, PENDE, lugarDe, type Base, type Canto, type Coisa, type Trem } from "../sim/canto";
import { sorte } from "../sim/gente";
import { clamp } from "../sim/rng";
import type { Sim } from "../sim/sim";
import type { Soldier } from "../sim/types";
import { paint } from "./ground";
import { box, cyl, join, partOf, sheet } from "./homes";
import type { Part, Shards } from "./shards";

type G = THREE.BufferGeometry;
const WOOD = 0x7a5c3a, CLARA = 0x9a7a4e, DARK = 0x54402a, IRON = 0x2b2926, LATA = 0x8b8f90, BARRO = 0x9c5a38, PAPEL = 0xe6dcc0, TINTA = 0x4a4038;
const bola = (r: number, x: number, y: number, z: number, c: number, sx = 1, sy = 1, sz = 1) => paint(new THREE.SphereGeometry(r, 8, 6).scale(sx, sy, sz).translate(x, y, z), c, 0.1);
const vira = (L: G[], rx: number, y = 0, z = 0) => L.map((g) => g.rotateX(rx).translate(0, y, z));

const COURO = 0x5a3722, LONA = 0x8d8262;
const torno = (P: [number, number][], c: number, n = 14) => paint(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), n), c, 0.15);
/** Manta estendida: listras, dobras e beira torta. */
const estende = (w: number, d: number): G => {
  const g = new THREE.PlaneGeometry(w, d, 40, 8).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute, C = new Float32Array(p.count * 3), c = new THREE.Color(), CORES = [0x7d3b2c, 0x7d3b2c, 0xc9b58a, 0x35465a, 0x7d3b2c, 0x8a7340];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = Math.abs(z) / (d / 2); p.setXYZ(i, x + 0.014 * Math.sin(z * 6 + 1) + (Math.abs(x) > w / 2 - 0.02 ? 0.02 * Math.sin(z * 40) : 0), 0.014 + 0.012 * Math.max(0, Math.sin(x * 9 + z * 6)) * (0.4 + e), z + 0.045 * Math.sin(x * 5) * e + 0.02 * Math.sin(x * 13 + 2) * e); c.setHex(CORES[Math.floor(((x + w / 2) / w) * 11.99) % CORES.length]).multiplyScalar(0.82 + 0.16 * Math.sin(x * 40 + z * 31)); C.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
};
/** O pé fica em y = 0 e a frente é +z, para o lado do barranco. Só o tampo da prateleira é que fica em y = 0. */
const BASES: Record<Base, () => G[]> = {
  mala: () => [box(0.62, 0.15, 0.34, 0, 0.075, 0, COURO), ...[[-0.3, 0, 0.02, 0.34], [0.3, 0, 0.02, 0.34]].map(([x, z, a, b]) => box(a, 0.2, b, x, 0.1, z, COURO)), ...[-0.165, 0.165].map((z) => box(0.62, 0.2, 0.018, 0, 0.1, z, COURO)), box(0.57, 0.012, 0.3, 0, 0.158, 0, 0xb9ab88), box(0.24, 0.03, 0.2, 0.14, 0.165, 0.02, 0x4b5a6a, 0.3), box(0.62, 0.33, 0.05, 0, 0.35, 0.245, COURO, 0, 0, 0.32), box(0.56, 0.28, 0.01, 0, 0.342, 0.216, 0xa8946a, 0, 0, 0.32), ...[-0.18, 0.18].flatMap((x) => [box(0.035, 0.205, 0.352, x, 0.101, 0, 0x33211a), box(0.03, 0.03, 0.012, x, 0.15, -0.18, 0xa88a42)]), ...[-1, 1].map((q) => box(0.03, 0.05, 0.36, q * 0.3, 0.03, 0, IRON))],
  cesto: () => [torno([[0, 0], [0.15, 0], [0.185, 0.1], [0.215, 0.23], [0.2, 0.232], [0.18, 0.14], [0, 0.135]], 0xa88a55, 16), ...[0.03, 0.075, 0.12, 0.165].map((y) => paint(new THREE.TorusGeometry(0.158 + y * 0.27, 0.007, 4, 16).rotateX(Math.PI / 2).translate(0, y, 0), 0x86683a, 0.2)), paint(new THREE.TorusGeometry(0.208, 0.013, 5, 16).rotateX(Math.PI / 2).translate(0, 0.232, 0), 0x7a5c33, 0.2), bola(0.12, 0.02, 0.12, 0.05, 0xb7a98a, 1.1, 0.3, 0.8), paint(new THREE.TorusGeometry(0.19, 0.009, 4, 14, Math.PI).translate(0, 0.23, 0.01), 0x7a5c33, 0.2)],
  trouxas: () => [box(0.36, 0.25, 0.2, -0.2, 0.125, 0.03, 0x2c2926, 0.12), box(0.37, 0.02, 0.21, -0.2, 0.26, 0.03, 0x3a342e, 0.12), box(0.36, 0.13, 0.012, -0.212, 0.19, -0.078, 0x3a342e, 0.12), ...[-0.3, -0.12].map((x) => box(0.022, 0.24, 0.008, x, 0.125, -0.088, 0xcfc8b4, 0.12)), cyl(0.075, 0.075, 0.42, 0.2, 0.075, 0.09, LONA, 0, Math.PI / 2, 10), ...[0.07, 0.33].map((x) => cyl(0.078, 0.078, 0.02, x, 0.075, 0.09, 0x3d2d20, 0, Math.PI / 2, 10)), bola(0.15, 0.2, 0.09, -0.12, 0x8c7a5c, 1.1, 0.65, 0.9), bola(0.035, 0.22, 0.2, -0.12, 0x9b8a6a, 1.3, 1, 1), bola(0.1, 0.36, 0.06, 0.02, 0x6a4a3a, 1, 0.65, 1.1)],
  prateleira: () => [box(1.12, 0.032, 0.25, 0, -0.016, -0.07, CLARA, 0, 0.012), box(1.08, 0.006, 0.006, 0, 0.001, -0.06, DARK), ...[-0.46, 0.02, 0.43].map((x) => cyl(0.017, 0.02, 0.34, x, -0.045, 0.02, DARK, Math.PI / 2, 0, 6)), ...[-0.44, 0.4].map((x, i) => cyl(0.018, 0.024, 0.44, x, -0.24, -0.15, WOOD, 0, i ? -0.05 : 0.04, 6))],
  oratorio: () => [bola(0.1, -0.12, 0.035, 0, 0x77706a, 1.2, 0.6, 1.2), bola(0.1, 0.11, 0.035, 0.02, 0x6e6862, 1.1, 0.6, 1.3), box(0.4, 0.035, 0.3, 0, 0.105, 0, WOOD), ...[-0.17, 0.17].map((x) => box(0.025, 0.3, 0.24, x, 0.27, 0.01, CLARA)), box(0.34, 0.3, 0.02, 0, 0.27, 0.125, 0x3c4f66), box(0.26, 0.022, 0.32, -0.108, 0.465, -0.005, DARK, 0, 0.55), box(0.26, 0.022, 0.32, 0.108, 0.465, -0.005, DARK, 0, -0.55), box(0.02, 0.13, 0.015, 0, 0.585, -0.04, WOOD), box(0.08, 0.018, 0.015, 0, 0.605, -0.04, WOOD)],
  barril: () => [torno([[0, 0], [0.215, 0], [0.262, 0.16], [0.276, 0.31], [0.262, 0.46], [0.215, 0.62], [0.196, 0.62], [0.196, 0.606], [0, 0.606]], 0x8a6238, 18), ...[[0.045, 0.23], [0.17, 0.267], [0.45, 0.267], [0.575, 0.23]].map(([y, a]) => torno([[a, y - 0.02], [a + (y < 0.3 ? 0.012 : -0.0), y + 0.02]], IRON, 18)), ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const a = i * 0.698; return box(0.005, 0.28, 0.004, Math.sin(a) * 0.2745, 0.31, Math.cos(a) * 0.2745, DARK, a); }), ...[-0.1, 0, 0.1].map((x) => box(0.004, 0.003, 0.36, x, 0.607, 0, DARK))],
  caixote: () => [box(0.55, 0.32, 0.38, 0, 0.16, 0, WOOD), ...[-0.13, 0, 0.13].map((z, i) => box(0.58, 0.018, 0.12, i === 1 ? 0.012 : 0, 0.322, z, CLARA, i === 2 ? 0.03 : 0)), ...[-0.193, 0.193].flatMap((z) => [0.1, 0.21].map((y) => box(0.552, 0.007, 0.004, 0, y, z, DARK))), ...[-0.255, 0.255].flatMap((x) => [-0.196, 0.196].map((z) => box(0.045, 0.32, 0.014, x, 0.16, z, CLARA))), box(0.2, 0.06, 0.004, 0.02, 0.155, -0.194, TINTA)],
  manta: () => [estende(1.36, 0.88)],
  toco: () => [cyl(0.2, 0.235, 0.365, 0, 0.1825, 0, 0x5b4632, 0, 0, 11), cyl(0.186, 0.19, 0.01, 0, 0.366, 0, 0xb08a58, 0, 0, 11), ...[0.13, 0.075].map((a) => paint(new THREE.TorusGeometry(a, 0.003, 3, 14).rotateX(Math.PI / 2).translate(0.01, 0.371, 0), 0x8a673e, 0.1)), ...[0.4, 2.3, 4.4].map((a) => bola(0.09, Math.sin(a) * 0.21, 0.03, Math.cos(a) * 0.21, 0x54402e, 1.1, 0.7, 1.1))],
};
/** Folha aberta e livro aberto, para quem lê: a página fica do lado de cá. */
type Forma = Coisa | "folha" | "aberto" | "faca" | "cepo" | "terco" | "leque";
const FAZ: Record<Forma, () => G[]> = {
  vela: () => [cyl(0.045, 0.05, 0.012, 0, 0.006, 0, IRON, 0, 0, 9), cyl(0.017, 0.02, 0.12, 0, 0.07, 0, 0xe9dfc0, 0, 0, 8), cyl(0.024, 0.028, 0.02, 0, 0.02, 0, 0xded2ac, 0, 0, 8), cyl(0.002, 0.002, 0.018, 0, 0.138, 0, 0x1c1814, 0, 0, 4)],
  caneca: () => [cyl(0.04, 0.036, 0.085, 0, 0.0425, 0, LATA, 0, 0, 10), cyl(0.034, 0.034, 0.004, 0, 0.084, 0, 0x2a1a10, 0, 0, 10), paint(new THREE.TorusGeometry(0.024, 0.005, 5, 9, Math.PI).rotateZ(-Math.PI / 2).translate(0.038, 0.045, 0), LATA, 0.1)],
  cuia: () => [bola(0.047, 0, 0.044, 0, 0x5e3a20, 1, 0.95, 1), cyl(0.033, 0.036, 0.022, 0, 0.086, 0, 0x8b8f90, 0, 0, 10), cyl(0.03, 0.03, 0.004, 0, 0.097, 0, 0x55692e, 0, 0, 9), cyl(0.0035, 0.0035, 0.13, -0.018, 0.135, -0.018, 0xc0c4c4, -0.4, 0.35, 5)],
  garrafa: () => [cyl(0.036, 0.036, 0.15, 0, 0.075, 0, 0x2f4a33, 0, 0, 10), cyl(0.013, 0.034, 0.045, 0, 0.172, 0, 0x2f4a33, 0, 0, 10), cyl(0.012, 0.013, 0.05, 0, 0.215, 0, 0x2f4a33, 0, 0, 8), cyl(0.01, 0.009, 0.02, 0, 0.246, 0, 0xa08258, 0, 0, 7)],
  moringa: () => [bola(0.07, 0, 0.068, 0, BARRO, 1, 0.97, 1), cyl(0.022, 0.03, 0.055, 0, 0.152, 0, BARRO, 0, 0, 9), cyl(0.032, 0.022, 0.016, 0, 0.186, 0, 0x8a4c2e, 0, 0, 9), cyl(0.071, 0.071, 0.006, 0, 0.082, 0, 0xd8c39a, 0, 0, 12)],
  panela: () => [cyl(0.075, 0.062, 0.075, 0, 0.0375, 0, IRON, 0, 0, 12), cyl(0.078, 0.078, 0.008, 0, 0.077, 0, 0x3b3835, 0, 0, 12), cyl(0.008, 0.008, 0.02, 0, 0.09, 0, DARK, 0, 0, 6), cyl(0.007, 0.009, 0.1, 0.115, 0.06, 0, IRON, 0, Math.PI / 2, 6)],
  flor: () => [cyl(0.03, 0.024, 0.075, 0, 0.0375, 0, BARRO, 0, 0, 9), ...[[-0.02, 0.2, 0.01, 0xe2b93b], [0.022, 0.175, -0.012, 0xb8433a], [0.004, 0.225, -0.004, 0xe9e2cf]].flatMap(([x, y, z, c]) => [cyl(0.0025, 0.003, y - 0.05, x * 0.6, (y + 0.05) / 2, z * 0.6, 0x5f7a35, z * 3, -x * 3, 4), bola(0.017, x, y, z, c, 1, 0.55, 1), bola(0.006, x, y + 0.008, z, 0x6b4a1c)]), bola(0.013, 0.024, 0.11, 0.006, 0x5f7a35, 1.5, 0.3, 0.7)],
  santo: () => [cyl(0.032, 0.035, 0.02, 0, 0.01, 0, DARK, 0, 0, 8), cyl(0.015, 0.03, 0.115, 0, 0.077, 0, 0x33507a, 0, 0, 8), box(0.024, 0.1, 0.008, 0, 0.072, -0.023, 0xd9cda8, 0, 0, 0.09), bola(0.0145, 0, 0.15, -0.002, 0xc79a70), bola(0.017, 0, 0.154, 0.003, 0x33507a, 1, 1.05, 0.9), box(0.014, 0.012, 0.014, 0, 0.105, -0.026, 0xc79a70)],
  carta: () => [box(0.13, 0.004, 0.085, -0.01, 0.003, 0.005, PAPEL, 0.25), box(0.13, 0.004, 0.085, 0.012, 0.008, -0.004, 0xf0e8d0, -0.15), box(0.085, 0.001, 0.003, 0.012, 0.0108, -0.02, TINTA, -0.15), box(0.07, 0.001, 0.003, 0.008, 0.0108, 0, TINTA, -0.15), cyl(0.009, 0.009, 0.004, 0.045, 0.012, 0.02, 0x8e2a22, 0, 0, 8)],
  retrato: () => vira([box(0.1, 0.13, 0.012, 0, 0.065, 0, 0x6d4a2a), box(0.076, 0.104, 0.004, 0, 0.065, -0.007, 0xcbb48c), bola(0.018, 0, 0.082, -0.009, 0x8a6a4c, 1, 1.2, 0.2), box(0.048, 0.034, 0.003, 0, 0.034, -0.01, 0x4a3a30)], 0.22, 0, 0.015),
  livro: () => [box(0.11, 0.03, 0.155, 0, 0.016, 0, PAPEL, 0.3), box(0.118, 0.005, 0.163, 0, 0.0025, 0, 0x5a2e22, 0.3), box(0.118, 0.005, 0.163, 0, 0.032, 0, 0x5a2e22, 0.3)],
  baralho: () => [box(0.058, 0.02, 0.085, -0.02, 0.01, 0.01, 0xe9e2cf, 0.35), box(0.058, 0.002, 0.085, -0.02, 0.021, 0.01, 0xb23a2c, 0.35), box(0.058, 0.002, 0.085, 0.03, 0.002, -0.02, 0xe9e2cf, -0.4), box(0.018, 0.001, 0.018, 0.03, 0.0035, -0.02, 0xb23a2c, 0.385), box(0.058, 0.002, 0.085, 0.045, 0.004, 0.015, 0xe9e2cf, -0.9)],
  cachimbo: () => [cyl(0.017, 0.013, 0.036, -0.04, 0.022, 0, 0x4a2a18, 0, 0, 8), cyl(0.013, 0.013, 0.003, -0.04, 0.0405, 0, 0x15100c, 0, 0, 8), cyl(0.004, 0.006, 0.12, 0.022, 0.014, 0, CLARA, 0, Math.PI / 2 - 0.06, 6), bola(0.024, 0.015, 0.014, 0.045, 0x7f5a4a, 1.2, 0.55, 0.9)],
  talha: () => [box(0.078, 0.034, 0.028, 0, 0.066, 0, CLARA), ...[-0.028, 0.028].flatMap((x) => [-0.009, 0.009].map((z) => box(0.011, 0.052, 0.01, x, 0.026, z, CLARA))), box(0.022, 0.052, 0.02, 0.043, 0.096, 0, CLARA, 0, -0.5), box(0.038, 0.018, 0.018, 0.064, 0.114, 0, CLARA, 0, -0.35), box(0.008, 0.05, 0.008, -0.043, 0.054, 0, DARK, 0, -0.25)],
  plaina: () => [box(0.19, 0.045, 0.055, 0, 0.0225, 0, CLARA, 0.2), box(0.01, 0.075, 0.04, 0.0, 0.065, 0, 0x8a8c8a, 0.2, 0.5), box(0.022, 0.05, 0.02, -0.065, 0.065, 0.013, WOOD, 0.2, 0.2), bola(0.014, 0.07, 0.054, -0.014, WOOD)],
  navalha: () => [cyl(0.066, 0.045, 0.034, -0.01, 0.017, 0.01, LATA, 0, 0, 12), cyl(0.056, 0.056, 0.003, -0.01, 0.031, 0.01, 0xcfd6d2, 0, 0, 12), box(0.095, 0.009, 0.013, 0.02, 0.041, -0.02, DARK, 0.5), box(0.075, 0.002, 0.017, 0.075, 0.041, 0.012, 0xc0c4c4, -0.9)],
  cruz: () => [cyl(0.009, 0.012, 0.3, 0, 0.13, 0, WOOD, 0, 0.02, 6), cyl(0.008, 0.01, 0.15, 0.002, 0.2, -0.004, 0x6b5238, 0, Math.PI / 2 + 0.06, 6), cyl(0.014, 0.014, 0.024, 0.001, 0.2, -0.002, 0xb9a878, 0, 0.6, 6), bola(0.042, 0, 0.004, 0, 0x5f4a30, 1.2, 0.5, 1)],
  rosario: () => [...conta(14, 0.062, 0.33, -0.06), cyl(0.0045, 0.0045, 0.05, 0, 0.225, -0.06, CLARA, 0, 0, 4), cyl(0.0045, 0.0045, 0.03, 0, 0.234, -0.06, CLARA, 0, Math.PI / 2, 4)],
  ferradura: () => [paint(new THREE.TorusGeometry(0.052, 0.011, 5, 12, Math.PI * 1.45).rotateZ(Math.PI * 0.775 + Math.PI / 2 + Math.PI / 2).scale(1, 1.1, 0.55).translate(0, 0.35, -0.045), 0x4a4644, 0.15)],
  fita: () => [...[-1, 1].map((q) => sheet([q * 0.006, 0.44, -0.045], [q * 0.03, 0.44, -0.045], [q * 0.055, 0.2, -0.06], [q * 0.022, 0.18, -0.06], 0.005, q < 0 ? 0x2f7a3c : 0xe0b52f)), bola(0.018, 0, 0.435, -0.045, 0xe0b52f)],
  pandeiro: () => [cyl(0.115, 0.115, 0.03, 0, 0.32, -0.05, 0x8a5a30, Math.PI / 2, 0, 16), cyl(0.108, 0.108, 0.034, 0, 0.32, -0.05, 0xd9c8a2, Math.PI / 2, 0, 16), ...[0.4, 1.7, 2.9, 4.2, 5.5].map((a) => cyl(0.014, 0.014, 0.036, Math.cos(a) * 0.115, 0.32 + Math.sin(a) * 0.115, -0.05, 0xb08d3c, Math.PI / 2, 0, 7))],
  flauta: () => [cyl(0.011, 0.011, 0.34, 0.012, 0.24, -0.052, 0xb89a5e, 0, 0.06, 8), ...[0, 1, 2, 3].map((k) => cyl(0.004, 0.004, 0.004, 0.012 - k * 0.002, 0.2 - k * 0.028, -0.064, 0x2a1f18, Math.PI / 2, 0, 5)), cyl(0.013, 0.013, 0.012, 0.004, 0.375, -0.052, 0x8e2a22, 0, 0.06, 8)],
  cantil: () => [cyl(0.085, 0.085, 0.05, 0, 0.034, 0, 0x39424c, 0.16, 0, 14), cyl(0.062, 0.062, 0.056, 0, 0.034, 0, 0x4a5560, 0.16, 0, 12), cyl(0.013, 0.013, 0.04, 0, 0.05, -0.098, 0xa08258, Math.PI / 2, 0, 7), paint(new THREE.TorusGeometry(0.12, 0.007, 4, 14, 4.4).rotateX(Math.PI / 2).rotateY(0.7).scale(1, 0.5, 1).translate(0.05, 0.007, 0.05), 0xcfc8b4, 0.1)],
  botas: () => [...[-0.06, 0.055].flatMap((x, i) => [cyl(0.045, 0.04, 0.2, x, 0.12, 0.03 + i * 0.03, 0x1e1a17, 0, i ? -0.07 : 0.05, 9), box(0.072, 0.045, 0.2, x, 0.024, -0.03 + i * 0.03, 0x26201c, i ? -0.2 : 0.1), bola(0.038, x + (i ? 0.02 : -0.01), 0.035, -0.12 + i * 0.03, 0x26201c, 1, 0.75, 1.1), cyl(0.037, 0.037, 0.004, x, 0.221, 0.03 + i * 0.03, 0x0d0b0a, 0, 0, 9)])],
  trouxa: () => [bola(0.16, 0, 0.085, 0, 0xa89a7a, 1.08, 0.6, 0.95), bola(0.09, 0.07, 0.12, 0.03, 0x9c8d6c, 1, 0.7, 1), bola(0.026, 0, 0.19, 0, 0xb7a988), sheet([-0.02, 0.19, 0], [0.01, 0.19, 0.03], [-0.08, 0.2, 0.08], [-0.11, 0.17, 0.04], 0.006, 0xb7a988), sheet([0.02, 0.19, 0], [0, 0.19, -0.03], [0.07, 0.19, -0.1], [0.11, 0.16, -0.06], 0.006, 0xb7a988)],
  viola: () => [cyl(0.125, 0.125, 0.07, 0, 0.037, 0.2, 0x8a4f26, 0, 0, 16), cyl(0.095, 0.095, 0.07, 0, 0.037, 0.03, 0x8a4f26, 0, 0, 14), cyl(0.12, 0.12, 0.004, 0, 0.073, 0.2, 0xc99a5a, 0, 0, 16), cyl(0.09, 0.09, 0.004, 0, 0.073, 0.03, 0xc99a5a, 0, 0, 14), cyl(0.034, 0.034, 0.004, 0, 0.0755, 0.08, 0x1c120c, 0, 0, 12), box(0.042, 0.022, 0.38, 0, 0.07, -0.25, 0x3a2416), box(0.06, 0.02, 0.1, 0, 0.064, -0.48, 0x4a2e1c), box(0.09, 0.012, 0.018, 0, 0.08, 0.23, DARK), ...[-0.012, -0.004, 0.004, 0.012].map((x) => box(0.0018, 0.0018, 0.66, x, 0.086, -0.1, 0xd8d0b8))],
  leque: () => [-0.5, -0.25, 0, 0.25, 0.5].flatMap((a, i) => { const x = Math.sin(a) * 0.055, y = Math.cos(a) * 0.055; return [box(0.05, 0.08, 0.0012, x, y, i * 0.0016, 0xe9e2cf, 0, -a), box(0.038, 0.066, 0.0004, x, y, i * 0.0016 + 0.0009, 0x8e2f26, 0, -a)]; }),
  folha: () => [box(0.15, 0.2, 0.002, 0, 0, 0, 0xf0e8d0), ...[0, 1, 2, 3, 4, 5, 6].map((k) => box(k === 6 ? 0.06 : 0.11 - (k % 3) * 0.008, 0.004, 0.001, k === 6 ? -0.02 : 0, 0.07 - k * 0.022, -0.0018, TINTA))],
  aberto: () => [...[-1, 1].flatMap((q) => [box(0.11, 0.155, 0.006, q * 0.053, 0, 0.006, 0x5a2e22, q * 0.25), box(0.1, 0.145, 0.01, q * 0.051, 0, -0.001, PAPEL, q * 0.25), ...[0, 1, 2, 3, 4].map((k) => box(0.075, 0.003, 0.001, q * 0.052, 0.05 - k * 0.022, -0.0075, TINTA, q * 0.25))])],
  faca: () => [cyl(0.01, 0.011, 0.09, 0, 0, 0, DARK, 0, 0, 6), box(0.004, 0.11, 0.02, 0, 0.098, 0, 0xc0c4c4)],
  cepo: () => [box(0.04, 0.12, 0.034, 0, 0.0, 0, CLARA), box(0.03, 0.03, 0.03, 0.006, 0.072, 0, 0xc9a878)],
  terco: () => [...conta(12, 0.045, -0.06, 0), cyl(0.0045, 0.0045, 0.04, 0, -0.13, 0, CLARA, 0, 0, 4), cyl(0.0045, 0.0045, 0.026, 0, -0.124, 0, CLARA, 0, Math.PI / 2, 4)],
};
function conta(n: number, r: number, y: number, z: number): G[] { return Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2; return paint(new THREE.SphereGeometry(0.0085, 5, 4).translate(Math.sin(a) * r * 0.75, y + Math.cos(a) * r * 1.25, z), 0x3a2216, 0.1); }); }
const FORMAS = Object.keys(FAZ) as Forma[];
/** De dois lados: o que é pano, ou oco por dentro. */
const DOIS: ReadonlySet<string> = new Set(["fita", "trouxa", "manta", "cesto", "barril"]);
/** Como a coisa fica no chão: as de pendurar, deitadas; a garrafa, às vezes tombada. */
const noChao = (q: Trem) => (PENDE.has(q.k) ? `${q.k}~` : q.cai ? "garrafa~" : q.k);
/** Metros da câmera até onde se desenha. */
const LONGE = 85, MAOS = 32;
/** Assentam inteiras no declive, com o que têm em cima. A prateleira fica no prumo; na manta, cada coisa segue o chão. */
const tomba = (b: Base) => b !== "prateleira" && b !== "manta";

const EIXO = new THREE.Vector3(0, 1, 0), largura = (k: Canto) => (k.base === "prateleira" ? 1 : 0.92 + 0.16 * sorte(k.id, 12));

export class CantosView {
  group = new THREE.Group(); private pools = new Map<string, THREE.InstancedMesh>(); private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }); private luz = new THREE.MeshBasicMaterial({ color: 0xffb35c }); private chama: THREE.InstancedMesh;
  private sim: Sim; private alt: (x: number, z: number) => number; private seen = ""; private cx = 1e9; private cz = 0; private perto: Canto[] = []; private maos: { f: Forma; m: THREE.Matrix4 }[] = []; private fora = ""; private sombra = 0; private tira = new Set<Trem>(); private hand = new Map<Forma, THREE.InstancedMesh>(); private pecas = new Map<string, Part[]>(); /** Algo parado mudou de lugar: a sombra se refaz. */ mudou: () => void = () => {};
  constructor(sim: Sim, alt: (x: number, z: number) => number) { this.sim = sim; this.alt = alt; this.chama = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 6, 6).scale(1, 2.1, 1), this.luz, 64); this.chama.count = 0; this.chama.frustumCulled = false; this.group.add(this.chama); }
  private feitio(k: string): G[] { if (k in BASES) return BASES[k as Base](); if (!k.endsWith("~")) return FAZ[k as Forma](); const c = k.slice(0, -1) as Forma; return FAZ[c]().map((g) => (c === "garrafa" ? g.rotateZ(Math.PI / 2).translate(0.12, 0.036, 0) : g.translate(0, -0.32, 0.05).rotateX(Math.PI / 2).translate(0, 0.016, 0))); }
  private pool(k: string, n: number) {
    let im = this.pools.get(k); if (im && im.instanceMatrix.count >= n) return im; const g = im?.geometry ?? join(this.feitio(k)); if (im) { this.group.remove(im); im.dispose(); }
    im = new THREE.InstancedMesh(g, DOIS.has(k.replace("~", "")) ? this.pano : this.mat, Math.max(8, n * 2)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.setColorAt(0, new THREE.Color(1, 1, 1)); this.pools.set(k, im); this.group.add(im); return im;
  }
  /** Os materiais dos objetos, que só nascem quando a tropa faz o primeiro. */ get amostras() { return [this.mat, this.pano]; }
  private pano = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  /** O que este homem tem nas mãos, com `m` na mão principal e nos eixos do corpo. Chamado enquanto os soldados se desenham. */
  segura(s: Soldier, f: Forma, m: Float32Array, usa?: Coisa) { if (this.longe >= LONGE || Math.hypot(s.x - this.fx, s.z - this.fz) > LONGE || this.maos.length >= MAOS * 2) return; /* longe da câmera, a coisa fica no chão */ this.maos.push({ f, m: new THREE.Matrix4().fromArray(m) }); if (usa && s.off?.trem) this.tira.add(s.off.trem); }
  private fx = 0; private fz = 0; private longe = 1e9;

  /** `vez`: sobe quando o chão que se vê muda; `chao`: versão do terreno a acompanhar. */
  update(x: number, z: number, dist: number, vez = 0, chao = this.sim.ter.digVersion) {
    this.fx = x; this.fz = z; this.longe = dist;
    const K = this.sim.mente.canto, perto = dist < LONGE; this.fora = perto ? [...this.tira].map((q) => q.a.toFixed(3) + q.s).join() : ""; const seen = `${K.version}|${chao}|${perto}|${perto ? vez : 0}|${this.fora}`;
    if (this.seen !== seen || (perto && Math.hypot(x - this.cx, z - this.cz) > 9)) { this.seen = seen; this.cx = x; this.cz = z; this.refaz(perto ? K.L.filter((k) => k.p > 0 && Math.hypot(k.x - x, k.z - z) < LONGE) : []); }
    const por = new Map<Forma, THREE.Matrix4[]>(); for (const q of this.maos) { const l = por.get(q.f); if (l) l.push(q.m); else por.set(q.f, [q.m]); } this.maos.length = 0; this.tira = new Set();
    for (const f of FORMAS) { const L = por.get(f); let im = this.hand.get(f); if (!L) { if (im) im.count = 0; continue; } if (!im) { im = new THREE.InstancedMesh(join(this.feitio(f)), DOIS.has(f) ? this.pano : this.mat, MAOS); im.castShadow = true; im.frustumCulled = false; this.hand.set(f, im); this.group.add(im); } im.count = Math.min(MAOS, L.length); for (let i = 0; i < im.count; i++) im.setMatrixAt(i, L[i]); im.instanceMatrix.needsUpdate = true; }
    const V = this.velas(), n = Math.min(64, V.length), M = new THREE.Matrix4(), T = this.sim.t; for (let i = 0; i < n; i++) { const [a, b, c] = V[i], q = Math.sin(T * 9 + i * 2.1) * 0.12 + Math.sin(T * 5.3 + i) * 0.08; this.chama.setMatrixAt(i, M.makeScale(1, 1 + q, 1).setPosition(a, b + 0.02, c)); } this.chama.count = n; if (n) this.chama.instanceMatrix.needsUpdate = true; const e = 1.5 + 4 * (1 - this.sim.light); this.luz.color.setRGB(e, e * 0.56, e * 0.2);
  }
  /** Onde está cada coisa: no chão, segue o relevo; em cima de outra, conta a partir do pé dela. */
  private onde(k: Canto, q: Trem): [number, number, number] {
    if (q.h && tomba(k.base)) { const T = largura(k), v = new THREE.Vector3(q.a * T, q.h - 0.015, q.b * T).applyAxisAngle(EIXO, k.f).applyQuaternion(this.declive(k.x, k.z, k.base)); return [k.x + v.x, this.alt(k.x, k.z) + v.y, k.z + v.z]; }
    const p = lugarDe(k, q.a, q.b); return [p.x, q.h && k.base !== "manta" ? this.alt(k.x, k.z) + q.h : this.alt(p.x, p.z) + (q.h ? 0.02 : 0), p.z];
  }
  /** O giro que assenta a base no declive. */
  private declive(x: number, z: number, b: Base) { const m = b === "manta", d = m ? 0.4 : 0.2, w = m ? 1 : 0.6, nx = (this.alt(x - d, z) - this.alt(x + d, z)) / (2 * d), nz = (this.alt(x, z - d) - this.alt(x, z + d)) / (2 * d); return new THREE.Quaternion().setFromUnitVectors(EIXO, new THREE.Vector3(clamp(nx, -0.35, 0.35) * w, 1, clamp(nz, -0.35, 0.35) * w).normalize()); }
  private refaz(L: Canto[]) {
    this.perto = L; const por = new Map<string, { p: [number, number, number]; g: number; k: Canto; e: number; t?: THREE.Quaternion }[]>(), poe = (f: string, k: Canto, p: [number, number, number], g: number, e = 1, t?: THREE.Quaternion) => { const l = por.get(f), q = { p, g, k, e, t }; if (l) l.push(q); else por.set(f, [q]); };
    for (const k of L) { const t = k.base === "prateleira" ? undefined : this.declive(k.x, k.z, k.base); if (OBRADA.has(k.base) || k.p >= 0.5) poe(k.base, k, [k.x, this.alt(k.x, k.z), k.z], k.f, OBRADA.has(k.base) ? k.p : 1, t); if (k.p >= 1) for (const q of k.L) if (!this.tira.has(q)) poe(noChao(q), k, this.onde(k, q), k.f + q.g, 1, q.h && tomba(k.base) ? t : undefined); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    for (const [f, im] of this.pools) if (!por.has(f)) im.count = 0;
    for (const [f, Q] of por) {
      const im = this.pool(f, Q.length), base = f in BASES; Q.forEach(({ p, g, k, e, t }, i) => {
        q.setFromAxisAngle(EIXO, g); if (t) q.premultiply(t); // assenta no declive
        const w = sorte(k.id, 11), T = base ? largura(k) : 1; im.setMatrixAt(i, m.compose(v.set(p[0], p[1] - (base && tomba(k.base) ? 0.015 : 0), p[2]), q, s.set((0.35 + 0.65 * e) * T, 1, T))); im.setColorAt(i, c.setScalar(base ? 0.82 + 0.26 * w : 1));
      }); im.count = Q.length; im.instanceMatrix.needsUpdate = true; im.instanceColor!.needsUpdate = true;
    }
    const pronto = this.sim.mente.canto.L.reduce((a, k) => (k.p >= 1 ? a + k.id * (3 + k.L.length) : a), 0); if (pronto !== this.sombra) { this.sombra = pronto; this.mudou(); } // no meio da obra, a sombra espera
  }
  /** O pavio de cada vela acesa perto da câmera. */
  private velas(): [number, number, number][] { const out: [number, number, number][] = []; for (const k of this.perto) if (k.acesa) for (const q of k.L) if (q.k === "vela") { const [x, y, z] = this.onde(k, q); out.push([x, y + 0.142, z]); } return out; }
  flames(L: Flame[]) { for (const [x, y, z] of this.velas()) L.push({ x, y: y + 0.12, z, i: 1.1, dance: 0.5 }); }
  /** O estouro desfaz o recanto: o barril, a mala e as coisas maiores voam em pedaços. */
  desfaz(k: Canto, dx: number, dz: number, f: number, shards: Shards) {
    const P = (n: string) => { let L = this.pecas.get(n); if (!L) this.pecas.set(n, (L = this.feitio(n).map(partOf).filter((p) => p.d.x > 0.05))); return L; }, y = this.alt(k.x, k.z), look = sorte(k.id, 11);
    shards.burst(P(k.base), { x: k.x, y, z: k.z, f: k.f, k: 1, look, dx, dz, force: clamp(f, 0, 1), char: 0, fire: false }); for (const q of k.L) { const [x, h, z] = this.onde(k, q); shards.burst(P(q.k), { x, y: h, z, f: k.f, k: 1, look, dx, dz, force: clamp(f, 0, 1), char: 0, fire: false }); }
  }
}
