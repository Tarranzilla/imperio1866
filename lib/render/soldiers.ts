import * as THREE from "three";
import { DEITA } from "../sim/deita.ts";
import type { Sim } from "../sim/sim";
import { CARRO, GANCHOS, HASTE, VARA, borda, momento, naBoca, tampa } from "./guns";
import { Bracos } from "./bracos";
import { ATRAS, FOGO, GANCHO, SOBRE, apoio, carga, haste } from "../sim/drill";
import { CRAWL } from "../sim/sim";
import type { Chest, Off, Side, Soldier } from "../sim/types";
import { OBRADA, PENDE, SENTADO, lugarDe, type Coisa } from "../sim/canto";
import { sorte, type Gesto } from "../sim/gente";
import { angDiff, clamp } from "../sim/rng"; import { caido, vez } from "../sim/retirada";
import { INSTR, PLAYS } from "../sim/band";
import { RODA } from "../sim/oficios";
import { mergeGeometries, paint } from "./ground";
import { Corpos, type Fonte, type NomeArma, type Cara } from "./corpos";
import { Fallen, MUL, OFF } from "./fallen";
import { Horses, type Sela, type Tranco } from "./horses";
import { arremessa, atrasoSela } from "./tombo";
import { ALIVIO, LOD, lod } from "./detail";
import { Olho, Peca } from "./niveis";
import { GUN_A, GUN_B, HEAD, J, Pile, Rag } from "./ragdoll";
import { LEVANTA } from "./levantar.ts";
import { Reacoes } from "./reacoes.ts"; import { SOBE } from "./carga.ts";
import type { Queda } from "./chao.ts";
import type { Afazer, Como, Meios, Onde } from "./reacoes-tipos.ts";

// Cada soldado é um esqueleto mínimo resolvido por cinemática inversa: mãos seguem a arma, pés seguem o chão.
// Parâmetros interpolados (espaço local, +z = frente):
const P = { py: 0, pz: 1, lean: 2, twist: 3, lfz: 4, lfy: 5, rfz: 6, rfy: 7, lx: 8, ly: 9, lz: 10, rx: 11, ry: 12, rz: 13, gx: 14, gy: 15, gz: 16, gp: 17, gw: 18 } as const;
const NP = 21, NS = 52, TH = 0.45, SH = 0.46, UA = 0.29, FA = 0.28, SCALE = 1.12, CORONHA = 0.41;
/** Etapas de quem se deita ou se levanta, nas medidas da pose: um joelho no chão; depois os dois, com a mão esquerda apoiada e o fuzil na direita. */
const JOELHO = [0.5, -0.03, 0.5, 0.08, 0.3, 0, -0.34, 0.07, -0.22, 0.42, 0.42, 0.27, 0.56, 0.26, 0.27, 0.58, 0.26, 0.15, -0.35], QUATRO = [0.37, -0.08, 1.05, 0.05, -0.42, 0.06, -0.56, 0.06, -0.2, 0.04, 0.6, 0.27, 0.1, 0.54, 0.27, 0.12, 0.54, 0.05, -0.12];
type V3 = [number, number, number];
/** Contas da pose que escrevem em `r`, um vetor fixo, em vez de criar outro: põe, gira em volta do prumo, mistura dois eixos. */
const bota = (r: V3, x: number, y: number, z: number): V3 => { r[0] = x; r[1] = y; r[2] = z; return r; }, roda = (r: V3, v: V3, c: number, s: number): V3 => bota(r, v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c), tomba = (r: V3, a: V3, b: V3, c: number, d: number): V3 => bota(r, a[0] * c + b[0] * d, a[1] * c + b[1] * d, a[2] * c + b[2] * d), cria = (): V3 => [0, 0, 0];
const VIRADAS = [3, 8, 11, 14, 18, 19, 20];
/** Um vetor entre dois. */ const une = (a: V3, b: V3, w: number): V3 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];

const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
const ball = (r: number, sx: number, sy: number, sz: number, y: number, c: number, z = 0) => paint(new THREE.SphereGeometry(r, lod(9, 18, 24), lod(7, 13, 18)).scale(sx, sy, sz).translate(0, y, z), c);
const limb = (a: number, b: number, l: number, c: number, seg = 6) => paint(new THREE.CylinderGeometry(a, b, l, lod(seg, seg * 2, seg * 3), lod(1, 3, 4)).translate(0, -l / 2, 0), c);
/** Peça pequena posta em (x, y, z), usada só nos detalhes do nível médio. */
const dot = (r: number, x: number, y: number, z: number, c: number, sx = 1, sy = 1, sz = 1) => paint(new THREE.SphereGeometry(r, 8, 6).scale(sx, sy, sz).translate(x, y, z), c);
const BRASS_D = 0xc9a24a, LEATHER = 0x1c1814;
const join = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!;

const UNI = [
  { coat: 0x1d2f52, trim: 0x8f2a20, leg: 0xd6d0bd, belt: 0xe6e0cf, boot: 0x1c1814 }, // Brasil: sobrecasaca azul, correame branco
  { coat: 0xa92a1e, trim: 0xe3dcc8, leg: 0xdcd5c0, belt: 0x2b221a, boot: 0x8a5a3c }, // Paraguai: camiseta vermelha, pés descalços
  { coat: 0xd8d2c0, trim: 0x1d2f52, leg: 0x8d8a7c, belt: 0x3a3026, boot: 0x1c1814 }, // padioleiros: avental claro
  { coat: 0xdbd3bd, trim: 0xa92a1e, leg: 0xcfc6ae, belt: 0x3a3026, boot: 0x8a5a3c },
  { coat: 0x6f5a3a, trim: 0x1d2f52, leg: 0x8d8a7c, belt: 0x2b221a, boot: 0x1c1814 }, // carregadores: colete de couro e calça de brim
  { coat: 0x7d5f3c, trim: 0xa92a1e, leg: 0xb9ad90, belt: 0x2b221a, boot: 0x8a5a3c },
  { coat: 0x2b3038, trim: 0xc79a3a, leg: 0x565b62, belt: 0x7a5530, boot: 0x1c1814 }, // engenheiros: farda escura, gola amarela e avental de couro
  { coat: 0x7c2a22, trim: 0xc79a3a, leg: 0x9a8f76, belt: 0x7a5530, boot: 0x8a5a3c },
  { coat: 0x46536b, trim: 0x8f2a20, leg: 0xd6d0bd, belt: 0x2b221a, boot: 0x1c1814 }, // entregadores de cartuchos: duas bolsas grandes a tiracolo
  { coat: 0xb5563f, trim: 0xe3dcc8, leg: 0xdcd5c0, belt: 0x2b221a, boot: 0x8a5a3c },
  { coat: 0x18233f, trim: 0xb8862c, leg: 0x31405f, belt: 0xe6e0cf, boot: 0x1c1814 }, // artilheiros: azul fechado, vivos dourados
  { coat: 0x8f2419, trim: 0xb8862c, leg: 0xdcd5c0, belt: 0x2b221a, boot: 0x8a5a3c },
  { coat: 0x24406b, trim: 0xb03a2a, leg: 0x8f9091, belt: 0xe6e0cf, boot: 0x14110e }, // cavalaria: jaqueta azul de vivo carmim e bota alta
  { coat: 0xa92a1e, trim: 0xe3dcc8, leg: 0xdcd5c0, belt: 0x2b221a, boot: 0x1c1814 },
  { coat: 0x4f86b8, trim: 0xd9a93c, leg: 0xece6d6, belt: 0xd9a93c, boot: 0x1c1814 }, // músicos: azul-celeste de vivos dourados; vermelho se confundiria com o inimigo
  { coat: 0xa92a1e, trim: 0xe3dcc8, leg: 0xdcd5c0, belt: 0x2b221a, boot: 0x8a5a3c },
] as const;
/** Fardamento de cada um: combatente, padioleiro, carregador, engenheiro ou entregador. */
export const uni = (s: Soldier) => s.side + (s.gunner ? 10 : s.runner ? 8 : s.porter ? 4 : s.medic ? 2 : s.c.eng ? 6 : s.c.cav ? 12 : s.c.band ? 14 : 0);

/** Nível médio: botões, gola, platinas, cartucheira, cantil, bainha da baioneta e, no Brasil, o cobertor enrolado a tiracolo. */
function coatKit(uni: number, side: number, med: boolean, eng: boolean, run: boolean): THREE.BufferGeometry[] {
  const u = UNI[uni], g: THREE.BufferGeometry[] = [paint(new THREE.TorusGeometry(0.075, 0.018, 6, 16).rotateX(Math.PI / 2).scale(1.15, 1, 0.9).translate(0, 0.545, 0.005), u.trim)];
  const btn = side ? 0xe8e1cc : BRASS_D; for (let k = 0; k < (side ? 3 : 6); k++) g.push(dot(0.011, 0, 0.47 - k * 0.075, 0.134 - Math.abs(0.3 - k * 0.075) * 0.04, btn, 1, 1, 0.55));
  g.push(box(0.05, 0.04, 0.012, 0, 0.06, 0.13, BRASS_D)); // fivela
  if (!side || uni > 9) for (const x of [-0.165, 0.165]) g.push(box(0.055, 0.014, 0.1, x * 0.82, 0.515, 0, u.trim).rotateZ(x > 0 ? -0.3 : 0.3)); // platinas
  if (!med && !run) { g.push(box(0.17, 0.11, 0.06, 0, 0.07, -0.135, LEATHER), box(0.06, 0.06, 0.008, 0, 0.08, -0.166, BRASS_D)); g.push(paint(new THREE.CylinderGeometry(0.018, 0.014, 0.3, 8).translate(-0.175, -0.1, -0.06).rotateX(-0.12), LEATHER)); } // cartucheira e bainha
  if (!med || run) g.push(paint(new THREE.CylinderGeometry(0.07, 0.07, 0.035, 14).rotateZ(Math.PI / 2).translate(0.2, -0.02, 0.03), side ? 0x7a6646 : 0x4b5160)); // cantil
  if (uni === 0) g.push(paint(new THREE.TorusGeometry(0.245, 0.04, 8, 28).rotateX(Math.PI / 2).scale(1, 1, 0.62).rotateZ(0.72).translate(0, 0.29, 0), 0x6f6b5c)); // cobertor enrolado
  if (eng) g.push(box(0.26, 0.34, 0.015, 0, -0.06, 0.14, 0x6b4a2c));
  return g;
}
/** Rosto do nível médio: nariz, orelhas, sobrancelhas, olhos e queixo. A cor da pele vem da instância. */
const faceKit = (y: number) => [paint(new THREE.ConeGeometry(0.018, 0.045, 8).rotateX(Math.PI / 2 + 0.5).translate(0, y + 0.085, 0.112), 0xffffff), dot(0.024, 0.098, y + 0.1, 0.0, 0xe6d6cc, 0.45, 1, 0.85), dot(0.024, -0.098, y + 0.1, 0.0, 0xe6d6cc, 0.45, 1, 0.85),
  box(0.035, 0.009, 0.012, 0.036, y + 0.132, 0.098, 0x2a211c), box(0.035, 0.009, 0.012, -0.036, y + 0.132, 0.098, 0x2a211c), dot(0.01, 0.034, y + 0.112, 0.097, 0x1a1512, 1, 0.8, 0.5), dot(0.01, -0.034, y + 0.112, 0.097, 0x1a1512, 1, 0.8, 0.5),
  dot(0.07, 0, y + 0.035, 0.03, 0xffffff, 1, 0.75, 1.05), box(0.05, 0.01, 0.01, 0, y + 0.05, 0.103, 0x8a6a5a)];
/** Fuzil do nível médio: braçadeiras, fecho com cão, guarda-mato e vareta. */
const rifleKit = () => [...[0.2, 0.52, 0.82].map((z) => paint(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 10).rotateX(Math.PI / 2).translate(0, 0.012, z), 0x8d8d8a)), box(0.048, 0.04, 0.1, 0.012, 0.022, -0.02, 0x6f6f6c), box(0.012, 0.035, 0.018, 0.024, 0.05, -0.04, 0x4a4a48), paint(new THREE.TorusGeometry(0.03, 0.006, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(0, -0.03, -0.06), 0x6f6f6c), paint(new THREE.CylinderGeometry(0.005, 0.005, 0.9, 5).rotateX(Math.PI / 2).translate(0, -0.03, 0.5), 0x9a9a96)];

function parts(uni: number) {
  const u = UNI[uni], side = uni % 2, med = (uni > 1 && uni < 6) || uni > 9, eng = uni === 6 || uni === 7, run = uni === 8 || uni === 9;
  const torso = join([ball(0.25, 0.8, 1.15, 0.52, 0.29, u.coat), ball(0.2, 0.92, 0.75, 0.66, 0.02, u.coat), box(0.33, 0.045, 0.25, 0, 0.06, 0, u.belt),
    paint(new THREE.BoxGeometry(0.05, 0.56, 0.02).rotateZ(0.6).translate(0, 0.3, 0.135), u.belt), ...(run ? [box(0.15, 0.24, 0.24, 0.25, -0.06, 0, 0x4a3320), box(0.15, 0.24, 0.24, -0.25, -0.06, 0, 0x4a3320), box(0.16, 0.06, 0.25, 0.25, 0.05, 0, 0x6b4a2c), box(0.16, 0.06, 0.25, -0.25, 0.05, 0, 0x6b4a2c), paint(new THREE.BoxGeometry(0.05, 0.56, 0.02).rotateZ(-0.6).translate(0, 0.3, 0.137), u.belt)] : eng ? [box(0.3, 0.5, 0.025, 0, 0.06, 0.15, 0x7a5530), box(0.3, 0.26, 0.12, 0, 0.32, -0.17, 0x5a4632), paint(new THREE.CylinderGeometry(0.016, 0.016, 0.85, 5).rotateZ(0.5).translate(0, 0.34, -0.25), 0x80613d), paint(new THREE.BoxGeometry(0.36, 0.045, 0.04).rotateZ(0.5).translate(-0.2, 0.71, -0.25), 0x55534f)] : med ? [box(0.2, 0.2, 0.1, 0.17, 0.0, -0.08, 0x5a4632)] : side === 0 ? [paint(new THREE.BoxGeometry(0.05, 0.56, 0.02).rotateZ(-0.6).translate(0, 0.3, 0.137), u.belt), box(0.32, 0.3, 0.14, 0, 0.32, -0.18, 0x2a211a), paint(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 6).rotateZ(1.57).translate(0, 0.51, -0.17), 0x7b7768)] : [box(0.2, 0.17, 0.08, 0.12, 0.03, -0.13, 0x2b221a)]),
    box(0.13, 0.035, 0.12, 0, 0.555, 0, u.trim), ...(LOD.hi ? coatKit(uni, side, med, eng, run) : [])]);
  const skirt = paint(new THREE.CylinderGeometry(0.17, 0.215, side ? 0.16 : 0.3, 8, 1, true).scale(1, 1, 0.78).translate(0, side ? -0.04 : -0.12, 0), u.coat);
  const hs = lod(9, 20), visor = (c: number) => LOD.hi ? paint(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 16, 1, false, -1.25, 2.5).scale(1, 1, 0.9).rotateX(0.16).translate(0, 0.168, 0.035), c) : box(0.15, 0.012, 0.08, 0, 0.165, 0.125, c);
  const hat = side === 0
    ? join([paint(new THREE.CylinderGeometry(0.092, 0.113, 0.12, hs).rotateX(-0.14).translate(0, 0.225, 0.004), 0x1a2743), paint(new THREE.CylinderGeometry(0.115, 0.115, 0.035, hs).translate(0, 0.175, 0), 0x8f2a20), visor(0x14110e), ...(LOD.hi ? [dot(0.016, 0, 0.21, 0.112, BRASS_D, 1, 1, 0.5), box(0.2, 0.008, 0.012, 0, 0.18, 0.112, LEATHER)] : [])])
    : join([paint(new THREE.CylinderGeometry(0.112, 0.108, 0.2, hs).translate(0, 0.255, 0), 0x1c1714), paint(new THREE.CylinderGeometry(0.116, 0.116, 0.03, hs).translate(0, 0.175, 0), 0xb8352a), visor(0x14110e), box(0.05, 0.05, 0.02, 0, 0.27, 0.112, 0xd8cfae), ...(LOD.hi ? [paint(new THREE.CylinderGeometry(0.114, 0.114, 0.012, hs).translate(0, 0.35, 0), 0x2b231d), box(0.012, 0.12, 0.012, 0.1, 0.13, 0.03, LEATHER), box(0.012, 0.12, 0.012, -0.1, 0.13, 0.03, LEATHER)] : [])]);
  const foot = LOD.hi ? join([paint(new THREE.SphereGeometry(0.05, 12, 8).scale(0.95, 0.75, 2.4).translate(0, -SH + 0.025, 0.06), u.boot), box(0.09, 0.022, 0.24, 0, -SH - 0.005, 0.05, side ? u.boot : 0x0e0c0a)]) : box(0.085, 0.07, 0.235, 0, -SH + 0.02, 0.05, u.boot);
  const shin = join([limb(0.068, 0.05, SH - 0.05, side ? u.leg : u.leg), foot, ...(side ? [] : [limb(0.074, 0.06, 0.2, u.boot).translate(0, -0.22, 0)])]);
  const farm = join([limb(0.05, 0.04, FA - 0.05, u.coat), limb(0.047, 0.046, 0.05, u.trim).translate(0, -FA + 0.09, 0)]);
  return { torso, skirt, hat, thigh: limb(0.09, 0.068, TH, u.leg), shin, uarm: limb(0.062, 0.05, UA, u.coat), farm };
}
const skinHead = () => join([ball(0.105, 0.88, 1.12, 0.98, 0.1, 0xffffff), limb(0.05, 0.055, 0.1, 0xffffff).translate(0, 0.04, 0), ...(LOD.hi ? faceKit(0) : [box(0.03, 0.04, 0.03, 0, 0.09, 0.105, 0xffffff)]), ball(0.1, 0.94, 0.62, 0.95, 0.14, 0x2a211c, -0.022)]);
const rifleGeo = () => join([box(0.04, 0.085, 0.36, 0, -0.035, -0.24, 0x5c3a22), box(0.042, 0.05, 0.84, 0, 0, 0.34, 0x6a4428), paint(new THREE.CylinderGeometry(0.012, 0.014, 1.02, lod(5, 10)).rotateX(1.5708).translate(0, 0.028, 0.5), 0x8d8d8a), box(0.012, 0.022, 0.46, 0.02, 0.03, 1.2, 0xc9ccca), ...(LOD.hi ? rifleKit() : [])]);
const shovelGeo = () => join([paint(new THREE.CylinderGeometry(0.018, 0.018, 1.05, 5).rotateX(1.5708).translate(0, 0, 0.28), 0x80613d), box(0.2, 0.02, 0.28, 0, 0, 0.92, 0x55534f), box(0.13, 0.03, 0.03, 0, 0, -0.25, 0x80613d)]);
export const sackGeo = () => join([paint(new THREE.SphereGeometry(0.5, lod(9, 16), lod(6, 10)).scale(0.62, 0.3, 0.4), 0xb49f74), box(0.05, 0.07, 0.1, 0.3, 0.02, 0, 0x8f7c56)]);
export const stretcherGeo = () => join([box(0.045, 0.045, 2.5, -0.29, 0, 0, 0x6b4d2f), box(0.045, 0.045, 2.5, 0.29, 0, 0, 0x6b4d2f), box(0.56, 0.02, 1.85, 0, -0.01, 0, 0xc2b78f), box(0.6, 0.03, 0.04, 0, -0.03, 0.8, 0x6b4d2f), box(0.6, 0.03, 0.04, 0, -0.03, -0.8, 0x6b4d2f)]);
export const crateGeo = () => join([box(0.56, 0.27, 0.33, 0, 0, 0, 0x8a6a40), box(0.59, 0.035, 0.36, 0, 0.14, 0, 0x75572f), box(0.05, 0.29, 0.35, -0.18, 0, 0, 0x5d4526), box(0.05, 0.29, 0.35, 0.18, 0, 0, 0x5d4526), box(0.1, 0.035, 0.02, 0, 0.02, 0.175, 0x2c2b28)]);
export const gabionGeo = () => join([paint(new THREE.CylinderGeometry(0.4, 0.37, 0.92, lod(10, 20), lod(1, 4)).translate(0, 0.46, 0), 0x7d6340, 0.5), paint(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 10).translate(0, 0.93, 0), 0x5b3d24), ...[0.2, 0.5, 0.8].map((y) => paint(new THREE.TorusGeometry(0.4, 0.025, 4, 10).rotateX(1.5708).translate(0, y, 0), 0x5a4529))]);
export const stakeGeo = () => join([paint(new THREE.CylinderGeometry(0.055, 0.065, 1.5, 6).translate(0, 0.75, 0), 0x6b4d2f), paint(new THREE.ConeGeometry(0.055, 0.3, 6).translate(0, 1.65, 0), 0xc9ad7c)]);
export const plankGeo = () => join([box(3.4, 0.07, 0.3, 0, 0, 0, 0x8a6d45), box(0.14, 0.12, 0.36, -1.5, -0.09, 0, 0x5d4526), box(0.14, 0.12, 0.36, 1.5, -0.09, 0, 0x5d4526)]);
/** Quatro cartuchos de papel, num punhado amarrado com barbante. */
const cartGeo = () => join([...[[-0.0095, 0.02], [0.0095, 0.02], [-0.0095, 0.039], [0.0095, 0.039]].map(([x, y], k) => paint(new THREE.CylinderGeometry(0.0085, 0.0095, 0.085, 6).rotateX(1.5708).translate(x, y, 0.045 + (k % 3) * 0.004), k & 1 ? 0xdccfae : 0xe6dabb)), box(0.042, 0.043, 0.007, 0, 0.0295, 0.04, 0x6b5233)]);
const cigGeo = () => join([paint(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 5).rotateX(1.5708).translate(0, 0.03, 0.05), 0xefe6cf), box(0.02, 0.02, 0.02, 0, 0.03, 0.095, 0xff5a1e)]);
const stainGeo = () => join([ball(0.085, 1, 1.25, 1.62, 0, 0x5e0905), paint(new THREE.SphereGeometry(0.05, 7, 5).scale(1, 1.6, 2.6).translate(0.05, -0.1, 0), 0x4a0603)]);
/** Carne e osso no ponto do corte. */
const stumpGeo = () => join([paint(new THREE.IcosahedronGeometry(0.07, 0).scale(1, 0.75, 1), 0x6a0805), paint(new THREE.IcosahedronGeometry(0.03, 0).translate(0, -0.05, 0), 0xcbb9a0)]);
/** Pedaços soltos, centrados no próprio meio: cabeça, braço, antebraço, perna e canela. */
export function shapes(uni: number): THREE.BufferGeometry[] {
  const g = parts(uni), tone = SKIN[uni % 2][1].getHex(), raw = (r: number, y: number) => paint(new THREE.IcosahedronGeometry(r, 0).scale(1, 0.7, 1).translate(0, y, 0), 0x6a0805), bone = (y: number) => paint(new THREE.CylinderGeometry(0.016, 0.02, 0.1, 5).translate(0, y, 0), 0xcbb9a0), hand = () => ball(0.045, 1, 1, 1, -FA, tone);
  const head = join([ball(0.105, 0.88, 1.12, 0.98, 0.0, tone), limb(0.05, 0.055, 0.1, tone).translate(0, -0.06, 0), box(0.03, 0.04, 0.03, 0, -0.01, 0.105, tone), ball(0.1, 0.94, 0.62, 0.95, 0.04, 0x2a211c, -0.022), raw(0.058, -0.16), bone(-0.18)]);
  const fore = () => join([g.farm.clone(), hand()]), arm = join([g.uarm.clone(), fore().rotateX(-0.7).translate(0, -UA, 0), raw(0.066, 0), bone(0.05)]).translate(0, 0.25, 0), leg = join([g.thigh.clone(), g.shin.clone().rotateX(0.5).translate(0, -TH, 0), raw(0.095, 0), bone(0.06)]).translate(0, 0.4, 0);
  return [head, arm, join([fore(), raw(0.055, 0), bone(0.05)]).translate(0, 0.14, 0), leg, join([g.shin.clone(), raw(0.072, 0), bone(0.05)]).translate(0, 0.22, 0)];
}
/** Figura de longe: as mesmas juntas, com umas 250 faces no homem inteiro. A aba da casaca já vem no tronco. */
function longe(uni: number) {
  const u = UNI[uni], side = uni % 2, tubo = (a: number, b: number, l: number, n: number, c: number) => paint(new THREE.CylinderGeometry(a, b, l, n, 1, true).translate(0, -l / 2, 0), c), low = side ? -0.1 : -0.24;
  const torso = join([paint(new THREE.CylinderGeometry(0.17, 0.2, 0.55, 7).scale(1, 1, 0.68).translate(0, 0.28, 0), u.coat), paint(new THREE.CylinderGeometry(0.19, 0.22, 0.05 - low, 7, 1, true).scale(1, 1, 0.72).translate(0, (0.05 + low) / 2, 0), u.coat), paint(new THREE.CylinderGeometry(0.215, 0.215, 0.05, 7, 1, true).scale(1, 1, 0.7).translate(0, 0.06, 0), u.belt), box(0.05, 0.5, 0.02, 0, 0.3, 0.135, u.belt).rotateZ(0.5),
    ...(uni === 0 ? [box(0.32, 0.36, 0.14, 0, 0.35, -0.18, 0x2a211a)] : uni === 6 || uni === 7 ? [box(0.3, 0.5, 0.025, 0, 0.0, 0.17, 0x7a5530)] : [])]);
  const hat = side ? paint(new THREE.CylinderGeometry(0.112, 0.112, 0.19, 7).translate(0, 0.26, 0), 0x1c1714) : join([paint(new THREE.CylinderGeometry(0.095, 0.113, 0.12, 7).translate(0, 0.23, 0), 0x1a2743), paint(new THREE.CylinderGeometry(0.117, 0.117, 0.035, 7, 1, true).translate(0, 0.175, 0), 0x8f2a20)]);
  const shin = join([tubo(0.07, 0.055, 0.42, 5, u.leg), ...(side ? [] : [tubo(0.078, 0.066, 0.2, 5, u.boot).translate(0, -0.22, 0)]), box(0.085, 0.07, 0.235, 0, -SH + 0.02, 0.05, u.boot)]);
  return { torso, hat, shin, thigh: tubo(0.095, 0.072, 0.47, 5, u.leg), uarm: tubo(0.068, 0.055, 0.31, 4, u.coat), farm: tubo(0.055, 0.045, 0.29, 4, u.coat) };
}
/** Carne e osso no corte, para os pedaços dos personagens novos. */
export const corte = (r: number, y: number) => [new THREE.IcosahedronGeometry(r, 0).scale(1, 0.7, 1).translate(0, y, 0), new THREE.CylinderGeometry(0.016, 0.02, 0.1, 5).translate(0, y + (y < 0 ? -0.03 : 0.05), 0)].map((g, k) => { const q = g.index ? g.toNonIndexed() : g; paint(q, k ? 0xcbb9a0 : 0x6a0805); q.deleteAttribute("uv"); return q; });
/** O membro sai inteiro ou só da junta para baixo? Vale para o corpo e para o pedaço. */
export const half = (s: Soldier, k: number) => ((s.seed * 1024) >> k) % 2 === 1;
/** Lança de 2,7 m com a bandeirola vermelha e branca; a mão fica no meio da haste. */
const lanceGeo = () => join([paint(new THREE.CylinderGeometry(0.014, 0.017, 2.7, 6).rotateX(Math.PI / 2).translate(0, 0, 0.35), 0x6b4a2c), paint(new THREE.ConeGeometry(0.026, 0.28, 5).rotateX(Math.PI / 2).translate(0, 0, 1.84), 0xd0d3d0), box(0.012, 0.15, 0.42, 0, 0.08, 1.42, 0xb3271d), box(0.012, 0.15, 0.42, 0, -0.07, 1.42, 0xe8e2d0)]);
/** Faixa suja de sangue: em volta da cabeça ou de um membro. */
const headWrap = () => join([paint(new THREE.CylinderGeometry(0.108, 0.114, 0.075, 12).scale(1, 1, 1.06).translate(0, 0.165, -0.002), 0xd9cfb8), paint(new THREE.CylinderGeometry(0.102, 0.11, 0.05, 12).rotateZ(0.22).translate(0, 0.205, -0.004), 0xcabfa6), ball(0.1, 1, 0.5, 1.05, 0.21, 0xcfc5ae, -0.004), paint(new THREE.SphereGeometry(0.045, 7, 5).scale(0.5, 0.95, 1).translate(0.092, 0.18, 0.045), 0x6f0f0a), paint(new THREE.SphereGeometry(0.02, 6, 4).scale(0.5, 2.2, 1).translate(0.094, 0.13, 0.05), 0x5e0905), box(0.03, 0.1, 0.012, -0.03, 0.13, -0.118, 0xcabfa6)]);
/** Contorno do tronco vestido, da frente para as costas, de 22,5 em 22,5 graus: medido nas fardas dos personagens novos e justo também nos originais. */
const VOLTA = [0.158, 0.163, 0.181, 0.194, 0.204, 0.192, 0.169, 0.144, 0.142], AT = 0.335, AB = 0.145;
/** Uma volta de pano em torno do tronco: `y`, altura; `h`, largura; `inc`, quanto vai enviesada; `g`, folga. */
const volta = (y: number, h: number, inc: number, g: number, c: number) => {
  const q = new THREE.CylinderGeometry(1, 1, h, 18, 2, true), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = (Math.abs(Math.atan2(x, z)) / Math.PI) * 8, k = Math.min(7, a | 0), v = p.getY(i) / h, r = (VOLTA[k] + (VOLTA[k + 1] - VOLTA[k]) * (a - k)) * g * (1 - 0.055 * Math.abs(v * 2) ** 2); p.setXYZ(i, x * r, y + v * h + x * r * inc + 0.004 * Math.sin(x * 5 + y * 40), z * r); }
  q.computeVertexNormals(); return paint(q, c);
};
/** Faixa do peito ou da barriga: três voltas mal alinhadas por cima da farda, a ponta presa de lado e a mancha que atravessou o pano. */
const torsoWrap = () => join([volta(-0.05, 0.075, 0.1, 1, 0xcabfa6), volta(0.046, 0.07, -0.13, 1.003, 0xd3c8b0), volta(0, 0.066, 0.03, 1.018, 0xd9cfb8), ...[[0.032, 0.05, 0.004, 0x8a3a2a, 0.159], [0.022, 0.038, -0.008, 0x7a1a12, 0.1615], [0.017, 0.061, 0.006, 0x6f0f0a, 0.1612], [0.012, 0.048, -0.026, 0x7a1a12, 0.158]].map(([r, x, y, c, z]) => paint(new THREE.SphereGeometry(r, 8, 5).scale(1.15, 0.9, 0.13).rotateY(0.2).translate(x, y, z), c)), box(0.028, 0.075, 0.01, -0.105, -0.045, 0.146, 0xcabfa6)]);
const limbWrap = () => join([paint(new THREE.CylinderGeometry(0.085, 0.084, 0.06, 9).translate(0, -0.115, 0), 0xd9cfb8), paint(new THREE.CylinderGeometry(0.086, 0.083, 0.06, 9).rotateZ(0.14).translate(0, -0.165, 0), 0xcabfa6), paint(new THREE.CylinderGeometry(0.083, 0.08, 0.05, 9).rotateZ(-0.1).translate(0, -0.21, 0), 0xd3c8b0), paint(new THREE.SphereGeometry(0.05, 7, 5).scale(0.95, 1.1, 0.55).translate(0.015, -0.16, 0.067), 0x6f0f0a), paint(new THREE.SphereGeometry(0.05, 7, 5).scale(0.5, 1.1, 0.9).translate(0.066, -0.17, 0.01), 0x7a1a12), box(0.02, 0.08, 0.012, -0.04, -0.24, 0.07, 0xcabfa6)]);
const BRASS = 0xc99a35, cyl = (a: number, b: number, h: number, c: number, seg = 14) => paint(new THREE.CylinderGeometry(a, b, h, seg), c);
const drum = (r: number, h: number, c: number, rim: number) => join([cyl(r, r, h, c), cyl(r * 1.04, r * 1.04, h * 0.09, rim).translate(0, h * 0.46, 0), cyl(r * 1.04, r * 1.04, h * 0.09, rim).translate(0, -h * 0.46, 0), cyl(r * 0.96, r * 0.96, 0.012, 0xeee4c9).translate(0, h / 2 + 0.008, 0)]);
/** Instrumentos, na ordem de INSTR; +z é para onde o sopro aponta e +y a pele de cima. */
const instrGeo = (): THREE.BufferGeometry[] => [
  join([paint(new THREE.CylinderGeometry(0.009, 0.013, 0.46, 5).rotateX(1.5708).translate(0, 0, 0.2), 0xefe6cf), box(0.035, 0.035, 0.06, 0, 0, -0.03, 0x3a2416)]),
  drum(0.25, 0.46, 0x1f4a86, 0xd9a93c), drum(0.18, 0.2, 0xb8892f, 0x8f2a20),
  join([paint(new THREE.TorusGeometry(0.145, 0.022, 5, 18).rotateX(1.5708), 0x8a5a30), cyl(0.14, 0.14, 0.01, 0xeee4c9, 16).translate(0, 0.016, 0), ...[0, 1, 2, 3, 4, 5].map((k) => cyl(0.026, 0.026, 0.014, 0xd9c27a, 8).translate(Math.cos(k * 1.047) * 0.155, 0, Math.sin(k * 1.047) * 0.155))]),
  join([cyl(0.095, 0.095, 0.05, 0x2f6b3c), cyl(0.09, 0.09, 0.01, 0xeee4c9).translate(0, 0.027, 0)]),
  join([paint(new THREE.CylinderGeometry(0.012, 0.009, 0.42, 7).rotateX(1.5708).translate(0, 0, 0.22), BRASS), paint(new THREE.CylinderGeometry(0.075, 0.014, 0.16, 12, 1).rotateX(1.5708).translate(0, 0, 0.5), BRASS), paint(new THREE.TorusGeometry(0.06, 0.011, 5, 14).scale(1, 0.75, 2).rotateY(1.5708).translate(0, -0.05, 0.26), BRASS), box(0.03, 0.03, 0.02, 0, 0, 0, BRASS)]),
  join([paint(new THREE.TorusGeometry(0.15, 0.045, 7, 16).scale(1, 1.35, 1).translate(0, -0.16, 0), BRASS), cyl(0.055, 0.045, 0.4, BRASS).translate(0.14, 0.1, 0), cyl(0.2, 0.055, 0.26, BRASS, 16).translate(0.14, 0.42, 0), cyl(0.185, 0.185, 0.01, 0x4a3410, 16).translate(0.14, 0.552, 0), paint(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 6).rotateX(1.2).translate(0, 0.26, -0.1), BRASS)]),
  join([paint(new THREE.CylinderGeometry(0.014, 0.011, 0.56, 7).rotateX(1.5708).translate(0, 0, 0.28), 0x1a1512), paint(new THREE.CylinderGeometry(0.035, 0.015, 0.09, 10).rotateX(1.5708).translate(0, 0, 0.59), 0x1a1512), ...[0.18, 0.28, 0.38].map((z) => box(0.012, 0.02, 0.03, 0, 0.018, z, 0xcfd0cc))]),
  join([paint(new THREE.CylinderGeometry(0.011, 0.011, 0.6, 7).rotateX(1.5708).translate(0, 0, 0.2), 0x6b3f22), ...[0.24, 0.32, 0.4].map((z) => box(0.012, 0.014, 0.02, 0, 0.012, z, 0xcfd0cc))]),
];
/** O que o homem de ofício tem na mão: martelo, concha, pandeiro e flauta. O cabo corre ao longo de Z, a partir da mão. */
const toolGeo = (): THREE.BufferGeometry[] => { const I = instrGeo(); return [
  join([paint(new THREE.CylinderGeometry(0.013, 0.015, 0.34, 6).rotateX(1.5708).translate(0, 0, 0.12), 0x8a6238), box(0.036, 0.13, 0.04, 0, 0, 0.28, 0x3b3d40)]),
  join([paint(new THREE.CylinderGeometry(0.009, 0.011, 0.6, 5).rotateX(1.5708).translate(0, 0, 0.24), 0x6e4a2a), paint(new THREE.SphereGeometry(0.045, 8, 5).scale(1, 0.7, 1).translate(0, 0, 0.55), 0x4a4642)]), I[3], I[8],
]; };
/** Quantos objetos de ofício cabem na tela; os que passam disso ficam por desenhar. */
const TOOLS = 40;
const stickGeo = () => join([paint(new THREE.CylinderGeometry(0.009, 0.012, 0.34, 5).rotateX(1.5708).translate(0, 0, 0.14), 0xd2b27c), paint(new THREE.SphereGeometry(0.018, 6, 5).translate(0, 0, 0.31), 0xe8dcc0)]);
/** Bainha da espada, no mesmo espaço da lâmina: acompanha a curva dela, com boca, braçadeiras e ponteira de latão. */
const bainhaGeo = () => {
  const N = 12, A = 8, z = (i: number) => 0.08 + (i / N) * 0.85, pos: number[] = [], ix: number[] = [];
  for (let i = 0; i <= N; i++) for (let a = 0; a < A; a++) { const u = (a / A) * Math.PI * 2, r = 0.023 - 0.007 * (i / N); pos.push(Math.cos(u) * r * 0.62, Math.sin(u) * r - 0.109 * (z(i) - 0.07) ** 2, z(i)); if (i < N) { const b = i * A + a, c = i * A + ((a + 1) % A); ix.push(b, c, b + A, c, c + A, b + A); } }
  for (let a = 1; a < A - 1; a++) ix.push(N * A, N * A + a, N * A + a + 1); const tubo = new THREE.BufferGeometry(); tubo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); tubo.setIndex(ix); tubo.computeVertexNormals(); tubo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  const anel = (q: number, l: number, r: number) => paint(new THREE.CylinderGeometry(r, r, l, 8).rotateX(Math.PI / 2).scale(0.66, 1, 1).translate(0, -0.109 * (q - 0.07) ** 2, q), 0xb08d3c); return join([paint(tubo, 0x4a4d50), anel(0.09, 0.03, 0.026), anel(0.26, 0.022, 0.0245), anel(0.46, 0.022, 0.023), anel(0.92, 0.05, 0.0185)]);
};
const sabreGeo = () => join([box(0.016, 0.03, 0.85, 0, 0, 0.46, 0xd0d3d0), box(0.03, 0.1, 0.1, 0, -0.02, 0.02, 0xb08d3c)]);

/** Barba, bigode e cabelo do nível alto, por cima da cabeça; cada homem tem um jeito e uma cor, tirados do `seed`. */
const HAIR = [
  () => join([dot(0.03, 0.026, 0.05, 0.098, 0xffffff, 1.3, 0.55, 0.6), dot(0.03, -0.026, 0.05, 0.098, 0xffffff, 1.3, 0.55, 0.6)]), // bigode
  () => join([dot(0.03, 0.026, 0.05, 0.098, 0xffffff, 1.3, 0.55, 0.6), dot(0.03, -0.026, 0.05, 0.098, 0xffffff, 1.3, 0.55, 0.6), dot(0.03, 0, 0.0, 0.085, 0xffffff, 0.8, 1.3, 0.7)]), // bigode e cavanhaque
  () => join([paint(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.42).scale(0.9, 1.05, 1.0).translate(0, 0.085, 0.012), 0xffffff), dot(0.03, 0.026, 0.05, 0.098, 0xffffff, 1.3, 0.55, 0.6), dot(0.03, -0.026, 0.05, 0.098, 0xffffff, 1.3, 0.55, 0.6)]), // barba cheia
  () => paint(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.3).scale(0.9, 1.0, 0.98).translate(0, 0.075, 0.01), 0xffffff), // barba por fazer
  () => join([0.6, -0.6].map((a) => dot(0.035, Math.sin(a) * 0.098, 0.13, -0.035, 0xffffff, 0.45, 1.1, 1.2))), // costeletas e nuca
];
const HAIRC = [0x1a1410, 0x241a12, 0x3a2a1c, 0x2b221b, 0x5a4634, 0x6a655e].map((c) => new THREE.Color(c));
/** Jeito do cabelo de cada homem: -1 é cara limpa. Os paraguaios, mais jovens, raramente usam barba. */
export const hairOf = (s: Soldier) => { const k = (s.seed * 9973) % 1; return s.side ? (k < 0.18 ? 0 : k < 0.26 ? 3 : k < 0.5 ? 4 : -1) : k < 0.22 ? 0 : k < 0.36 ? 1 : k < 0.5 ? 2 : k < 0.64 ? 3 : k < 0.8 ? 4 : -1; };
const handGeo = () => LOD.hi ? join([paint(new THREE.SphereGeometry(0.045, 12, 9).scale(0.9, 1.1, 0.85), 0xffffff), dot(0.018, 0.035, 0.01, 0.025, 0xffffff, 1, 1.5, 1)]) : paint(new THREE.SphereGeometry(0.045, 6, 5), 0xffffff);

const SKIN = [[0x4a2c1c, 0x6b4329, 0x8a5a3b, 0xb98560], [0x9a6a46, 0xa97850, 0x8c5d3c, 0xb88a63]].map((a) => a.map((c) => new THREE.Color(c)));

class Pool {
  im: THREE.InstancedMesh; a: Float32Array;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, n: number, grp: THREE.Group) {
    this.im = new THREE.InstancedMesh(g, m, n); this.im.castShadow = this.im.receiveShadow = true; this.im.frustumCulled = false; this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.a = this.im.instanceMatrix.array as Float32Array; grp.add(this.im);
  }
}

/** Onde o homem está desenhado enquanto não alcança o seu lugar; `r`: o rastro que ainda vai pisar; `g`: o gesto que faz nesse tempo; `fixo`: ferido, fica onde o desenho o deixou enquanto a simulação não o mexe. */
type Fica = { x: number; z: number; f: number; v: number; ate: number; r: number[]; max: number; b?: Lona; porta?: Lona; foi: boolean; vive: number; fixo?: boolean };
/** Barraca no caminho: centro, eixo, meia largura, meio comprimento, de que lado abre e se é fechada por todos os lados. */
type Lona = { x: number; z: number; c: number; s: number; w: number; d: number; abre: number; cega: boolean };
type Mao = (x: number, y: number, z: number) => void; type Corpo = (py: number, pz: number, lean: number, tw: number, lfz: number, lfy: number, rfz: number, rfy: number) => void;
/** Um homem entre a sela e o chão. `sai`: quando se solta (-1: já se soltou); `l`: juntas presas ao dorso até lá; `v` e `f`: velocidade e rumo; `tempo`: quanto fica caído. `p`: juntas de onde volta à pose, vazio enquanto cai; `u`: quanto já voltou, em `dur` segundos; `joelho`: passa por um joelho. */
interface Caido { g: Rag; q: Tranco | null; t: number; sai: number; l: Float32Array | null; v: number; f: number; tempo: number; p: Float32Array | null; u: number; dur: number; joelho: boolean; /** Apeia ou monta: de que lado do cavalo (1 esquerdo, -1 direito), e o rumo dele. */ lado: number; rumo: number; /** Foi ao chão a pé: quem manda é `re.chao`. */ viva?: Queda }

/** Bate o martelo: só na prateleira e no oratório. */
const martela = (o: Off) => o.faz === "monta" && OBRADA.has(o.canto!.base);
/** Vetores de trabalho do desenho, reaproveitados de um homem para o outro. */
const V9 = { hip: cria(), tX: cria(), tY: cria(), tZ: cria(), hYa: cria(), hZa: cria(), hXb: cria(), hYb: cria(), hZ2: cria(), hXc: cria(), hYc: cria(), hXd: cria(), neck: cria(), Sh: cria(), V1: cria(), kn: cria(), ft: cria(), el: cria(), hd: cria(), H: cria(), foot: cria(), hp: cria(), kp: cria(), pol: cria(), pc: cria(), gX: cria(), gY: cria(), gZ: cria(), gO: cria(), ERG: [0.75, 0.1, 1] as V3, PE: [0, 0.15, 1] as V3 };
const at = (r: V3, a: number, b: number, c: number): V3 => { const { hip, tX, tY, tZ } = V9; return bota(r, hip[0] + tX[0] * a + tY[0] * b + tZ[0] * c, hip[1] + tX[1] * a + tY[1] * b + tZ[1] * c, hip[2] + tX[2] * a + tY[2] * b + tZ[2] * c); };
/** O que uma parte do desenho de um homem deixa para a seguinte. Os números nascem quebrados para o campo já ser de número quebrado. */
const T9 = { busy: 0, rush: 0, alpha: 0.5, dt: 0.5, player: 0, frozen: false, fog: false, olha: false, S: null, T0: 0.5, ter: null, X: null, Y: null, Z: null, re: null, i: 0, j: 0, pl: null, q: null, o: 0, C: null, x: 0.5, z: 0.5, f: 0.5, F1: null, v0: 0.5, l0: 0.5, quem: 0, L: null, sob: null, Se: null, dq: 0.5, still: false, serve: false, outro: false, passo: 0.5, lost: 0, full: null, R: null, Q: null, O: 0, pes: null, py: 0.5, pz: 0.5, l: 0.5, tw: 0.5, dZ: 0.5, dY: 0.5, gi: 0.5, up: false, tom: 0.5, hX: null, hY2: null, lw: 0.5, lie: false, meio: false, kq: null, vira: 0.5, vs: 0.5, vc: 0.5, abre: 0.5, livre: 0, passa: false } as unknown as { busy: number; rush: number; alpha: number; dt: number; player: Side | -1; frozen: boolean; fog: boolean; olha: boolean; S: Sim; T0: number; ter: Sim["ter"]; X: V3; Y: V3; Z: V3; re: Reacoes; i: number; j: number; pl: Soldiers["pool"][number]; q: Float32Array; o: number; C: Caido | undefined; x: number; z: number; f: number; F1: Fica | undefined; v0: number; l0: number; quem: number; L: import("./reacoes-tipos").Lugar | null; sob: import("../sim/types").Horse | null; Se: Sela | null; dq: number; still: boolean; serve: boolean; outro: boolean; passo: number; lost: number; full: number; R: import("./reacoes-tipos").Soma | null; Q: Float32Array; O: number; pes: Float32Array | null; py: number; pz: number; l: number; tw: number; dZ: number; dY: number; gi: number; up: boolean; tom: number; hX: V3; hY2: V3; lw: number; lie: boolean; meio: boolean; kq: V3; vira: number; vs: number; vc: number; abre: number; livre: number; passa: boolean };
/** Fim da partida: não segura a batalha na memória até a próxima. */
export const soltaTrabalho = () => { const T = T9 as unknown as Record<string, unknown>; for (const k in T) if (T[k] && typeof T[k] === "object") T[k] = null; };
export class Soldiers {
  fallen = new Fallen((u) => this.body(u), UNI); step: ((s: Soldier, x: number, z: number, face: number, left: boolean) => void) | null = null;
  private body(u: number): Pool[] { const p = this.pool[u]; return [p.torso, p.skirt, p.hat, p.thigh, p.shin, p.uarm, p.farm, this.head, this.hand, this.rifle, this.sabre, this.stain, this.stump, this.wrapH, this.wrapL, this.lance, this.wrapT]; }
  /** Aparência de quem ficou no chão, pela etiqueta do corpo: a vaga dele já é de outro. */
  private mortos = new Map<number, { s: Soldier; pele: THREE.Color; c: Cara | null }>();
  private deixou = false;
  /** Deixa no chão o corpo do homem `id`, como foi desenhado pela última vez. `seed`: a semente do morto, quando a vaga já passou a outro. */
  keep(id: number, seed?: number) {
    const s = this.sim.men[id], outro = s.seed, faixas = s.scar; if (seed !== undefined) { s.seed = seed; s.scar = this.had[id]; } // por um instante, a vaga volta a ser dele
    const v = this.re.morre(id); if (v) this.rag[id] = v; const u = uni(s), at = this.floor, g = this.rag[id] ?? this.birth(s); if (g && !g.drawn) { if (!g.still) g.settle(at, this.pile); this.corpse(s, g, this.cut[id]); }
    this.fallen.add(u, this.li[id], id, this.tone[id], g?.tag ?? 0, at); this.fallen.novo = this.nova; this.deixou = true; if (g) this.mortos.set(g.tag, { s: Object.assign(Object.create(s) as Soldier, { seed: s.seed, rank: s.rank }), pele: this.skin[id], c: null });
    s.seed = outro; s.scar = faixas; this.rag[id] = undefined; this.caidos.delete(id); this.sobre[id] = undefined; this.sossega(id); this.pose(s, 0); this.q.set(this.tgt, id * NP); this.re.esquece(id);
  }
  /** Outro homem ocupou a vaga `id`: pele, cabelo, figura e rosto dele. Os corpos já deixados no chão não mudam. */
  novo(id: number) {
    const s = this.sim.men[id]; this.re.esquece(id); this.caidos.delete(id); this.sobre[id] = undefined; this.pinta(s); this.soot(s, this.tone[id]); this.caras.delete(id); this.sossega(id); this.onde.fill(0, id * 5, id * 5 + 5); this.jo[id] = this.lT[id] = this.hy[id] = 0; if (this.cache.length) this.cache[id * 3] = NaN;
    for (const p of this.hair) { p.a.fill(0, id * 16, id * 16 + 16); p.im.instanceColor!.needsUpdate = p.im.instanceMatrix.needsUpdate = true; } // o cabelo do outro podia ser de outro feitio
  }
  /** Cor da pele e do cabelo, tiradas da semente. */
  private pinta(s: Soldier) {
    const i = s.id, pal = SKIN[s.side], col = pal[Math.floor(s.seed * 97) % pal.length], c = HAIRC[Math.floor((s.seed * 7919) % 1 * (s.side ? 4 : 6))]; this.skin[i] = col; this.head.im.setColorAt(i, col); this.hand.im.setColorAt(i * 2, col); this.hand.im.setColorAt(i * 2 + 1, col); for (const p of this.hair) p.im.setColorAt(i, c);
  }
  /** Pontos do mundo onde estão as mãos dele, no último desenho. */
  maos(s: Soldier, l: THREE.Vector3, r: THREE.Vector3) { const a = this.hand.a, i = s.id * 32; if (Math.abs(a[i]) + Math.abs(a[i + 1]) + Math.abs(a[i + 2]) < 0.05) return false; const f = this.pool[uni(s)].farm.a, o = this.li[s.id] * 32, p = (v: THREE.Vector3, e: number) => v.set(f[e + 12] - f[e + 4] * (FA + 0.07), f[e + 13] - f[e + 5] * (FA + 0.07), f[e + 14] - f[e + 6] * (FA + 0.07)); p(l, o); p(r, o + 16); return true; }
  /** Traz um ponto do mundo para as medidas da pose deste homem. */
  private aqui(s: Soldier, v: THREE.Vector3): V3 { const a = this.al, x = v.x - s.px - (s.x - s.px) * a, z = v.z - s.pz - (s.z - s.pz) * a, f = s.pface + angDiff(s.pface, s.face) * a, c = Math.cos(f), n = Math.sin(f), k = SCALE * (0.94 + s.seed * 0.1); return [(x * c - z * n) / k, (v.y - this.sim.ter.at(s.x, s.z)) / k, (x * n + z * c) / k]; }
  private al = 1; private vt = new THREE.Vector3();
  /** Gestos da guarnição que tocam a peça. Falso quando não há peça desenhada, como na vitrine. */
  /** Fora das 19 medidas da pose, por homem: quadril para o lado, tronco tombado para o lado, mão esquerda e direita na orelha. */
  private corpo = new Float32Array(0); private jeito = [0, 0, 0, 0]; private antes: string[] = []; private muda = new Float32Array(0);
  /** Os braços da guarnição: um movimento de cada vez, dentro dos limites das juntas. */
  private bracos = new Bracos();
  /** Quanto pesa o que ele leva (0 a 1): encurta o passo e dobra os joelhos. */
  private peso(s: Soldier) { return s.act === "bear" ? 0.8 : s.act === "push" ? 1 : s.act === "haul" ? 0.55 : s.act === "cradle" ? 0.25 : 0; }
  /** Metros de um ciclo de dois passos. */
  private passada(s: Soldier) { return (0.7 + 0.45 * s.v) * (1 - 0.28 * this.peso(s)); }
  /** Anda com o peso: o pé de apoio fica parado no chão, o outro passa por cima; o quadril sobe e vai para cima do apoio, e desce a cada pisada. */
  private anda(s: Soldier, ph: number, py: number, lean: number) {
    const t = this.tgt, w = this.peso(s), S = (0.3 * this.passada(s)) / SCALE, u = (((ph - Math.PI / 2) / (2 * Math.PI)) % 1 + 1) % 1, sn = Math.sin(ph), alto = 0.1 - 0.045 * w;
    const pe = (p: number, k: number) => { p %= 1; if (p < 0.6) { t[k] = S * (1 - p / 0.3); t[k + 1] = 0; } else { const q = (p - 0.6) / 0.4, e = q * q * (3 - 2 * q); t[k] = -S + 2 * S * e; t[k + 1] = alto * Math.sin(Math.PI * Math.pow(q, 0.8)); } };
    pe(u, 4); pe(u + 0.5, 6); t[0] = py - 0.035 * w + (0.017 + 0.012 * w) * Math.cos(2 * ph - 0.5 * w); t[1] = 0; t[2] = lean + 0.02 * Math.cos(2 * ph + 0.6); t[3] = sn * 0.09 * (1 - 0.6 * w); this.jeito[0] += (0.024 + 0.02 * w) * Math.cos(ph); this.jeito[1] += (0.018 + 0.03 * w) * Math.cos(ph);
  }
  /** Mundo → medidas do corpo que está sendo desenhado: o inverso exato de `put`. */
  private meu(v: THREE.Vector3): V3 { const k = SCALE * this.kk, x = v.x - this.wx, z = v.z - this.wz, a = (x * this.c - z * this.s) / k, b = (x * this.s + z * this.c) / k; return [a, (v.y - this.wy) / k - b * this.sf - a * this.ss, b]; }
  private kk = 1; private mv: V3[] = [[0, 0, 0], [0, 0, 0]]; private mw = [0, 0]; private solta = new Float32Array(0); private quadro = 0; private acena = new Float32Array(0); private pega = new Float32Array(0); private anterior = new Float32Array(0); private deita = new Float32Array(0); private apoia = new Float32Array(0);
  /** O passo de quem soca em direção à peça (0 a 1): o pé levanta, avança e fica plantado enquanto ele empurra. */
  private pisa(s: Soldier, dt: number) { const g = s.gun, i = s.id, alvo = g && !g.ready && g.vara.de === s && s.v < 0.25 && s.st === "ok" && (s.act === "ram" || s.act === "hold") ? apoio(momento(g, this.al)) : 0; return (this.apoia[i] += clamp(alvo - this.apoia[i], -dt * 1.7, dt * 1.7)); }
  /** O soquete na mão deste homem. A haste tem um caminho só, contínuo, e as mãos correm presas a ela: em pé ao lado dele, tombada para o eixo do tubo, ou vindo dos ganchos. */
  private vara(s: Soldier, dt: number) {
    this.mw[0] = this.mw[1] = 0; const g = s.gun, w = g?.vara; if (!g || !w || (w.de !== s && w.quem !== s)) { this.solta[s.id] = this.deita[s.id] = this.pega[s.id] = 0; return; }
    const M = CARRO.get(g); if (!M) return; const v = this.vt, i = s.id, k = SCALE * this.kk, L = HASTE / k, V = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], un = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, ss = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
    // em pé, à esquerda dele, com a esponja para cima; de ouvidos tapados, encostada no ombro
    const anda = (this.anterior[i] += ((s.v > 0.25 ? 1 : 0) - this.anterior[i]) * (1 - Math.exp(-dt * 6))), pe: V3 = [-0.35, 0.02 + 0.1 * anda, 0.27], d0 = un([0.03, 1, -0.05 - 0.07 * anda]), h0 = 1.06, sep = 0.19; let G: V3 = [pe[0] + d0[0] * h0, pe[1] + d0[1] * h0, pe[2] + d0[2] * h0], d = d0, h = h0, hd = h0, sg = -1, dir = 0; // G: ponto da mão esquerda; h, hd: a que altura da haste está cada mão; `dir`: quanto a direita também segura
    if (w.quem === s) { // tira dos ganchos ou do chão, ou devolve
      const t = w.t / GANCHO, u = w.de === s ? 1 - ss(0.1, 0.75, t) : ss(0.42, 0.97, t); let p1: V3, d1: V3;
      if (w.chao) { const a = Math.sin(w.f), b = Math.cos(w.f), y = this.sim.ter.at(w.x, w.z) + 0.05; p1 = this.meu(v.set(w.x - a * 1.05, y, w.z - b * 1.05)); const e = this.meu(v.set(w.x + a * 1.05, y, w.z + b * 1.05)); d1 = un([e[0] - p1[0], e[1] - p1[1], e[2] - p1[2]]); }
      else { p1 = this.meu(v.set(...GANCHOS.p).applyMatrix4(M.root)); const n = Math.hypot(...GANCHOS.d); const e = this.meu(v.set(GANCHOS.p[0] + GANCHOS.d[0] / n, GANCHOS.p[1] + GANCHOS.d[1] / n, GANCHOS.p[2] + GANCHOS.d[2] / n).applyMatrix4(M.root)); d1 = un([e[0] - p1[0], e[1] - p1[1], e[2] - p1[2]]); }
      const h1 = clamp(-(p1[0] * d1[0] + p1[2] * d1[2]) / (d1[0] * d1[0] + d1[2] * d1[2]), 0.4, L - 0.4), G1: V3 = [p1[0] + d1[0] * h1, p1[1] + d1[1] * h1, p1[2] + d1[2] * h1]; sg = d1[0] > 0 ? 1 : -1; const g1: V3 = [G1[0] - d1[0] * sep * sg, G1[1] - d1[1] * sep * sg, G1[2] - d1[2] * sep * sg]; G = V(g1, G, u); d = un(V(d1, d0, u)); h = h1 - sep * sg + (h0 - h1 + sep * sg) * u; hd = h + 2 * sep * sg; dir = w.de === s ? ss(0, 0.2, t) : 1 - ss(0.75, 1, t);
    } else if (((s.act === "ram" || s.act === "hold") && !g.ready) || this.deita[i] > 0.001) { // interrompido no meio, tira a haste do tubo e só então a ergue
      const t = momento(g, this.al), q = haste(t), e = (this.deita[i] += clamp(((s.act === "ram" || s.act === "hold") && !g.ready ? q.deita : 0) - this.deita[i], -dt * 1.8, dt * 1.8)), a = this.meu(v.set(0, 0, 1).applyMatrix4(M.tube)), b = this.meu(v.set(0, 0, 2).applyMatrix4(M.tube)), eixo = un([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), sent = q.esponja ? 1 : -1, d1: V3 = q.esponja ? [-eixo[0], -eixo[1], -eixo[2]] : eixo, ze = q.esq + sep * k, zd = q.dir - sep * k, G1 = this.meu(v.set(0, 0, ze).applyMatrix4(M.tube)), alt = (z: number) => (q.esponja ? q.z + HASTE - z : z - q.z) / k;
      G = V(G, G1, e); d = un(V(d0, d1, e)); h = h0 + (alt(ze) - h0) * e; hd = h + (alt(zd) - alt(ze)); sg = sent; dir = ss(0.35, 0.75, e);
    }
    const livre = s.act === "ram" || s.act === "hold" || s.act === "idle" || s.act === "ears" || s.act === "staff"; // dobrando função, a haste fica ao lado e as mãos trabalham
    this.solta[i] += (dir - this.solta[i]) * (1 - Math.exp(-dt * 14)); const R = this.solta[i], ponta = (x: number): V3 => [G[0] + d[0] * (x - h), G[1] + d[1] * (x - h), G[2] + d[2] * (x - h)];
    this.mv[0] = ponta(h); this.mv[1] = ponta(hd); { const p = (this.pega[i] += ((livre ? 1 : 0) - this.pega[i]) * (1 - Math.exp(-dt * 10))); this.mw[0] = p; this.mw[1] = R * p; }
    const p: V3 = [G[0] - d[0] * h, G[1] - d[1] * h, G[2] - d[2] * h], mundo = (o: V3, r: THREE.Vector3) => r.set(this.wx + (o[0] * this.c + o[2] * this.s) * k, this.wy + (o[1] + o[2] * this.sf + o[0] * this.ss) * k, this.wz + (-o[0] * this.s + o[2] * this.c) * k); let H = VARA.get(g); if (!H) { const n = () => new THREE.Vector3(); VARA.set(g, (H = { de: s, p: n(), d: n(), m: [n(), n()], w: [0, 0], pol: [1, 1], na: true })); } H.de = s; mundo(this.mv[0], H.m[0]); mundo(this.mv[1], H.m[1]); H.w[0] = this.mw[0]; H.w[1] = this.mw[1]; H.pol[0] = 1; H.pol[1] = -sg; /* a esquerda nunca larga; a direita agarra por cima */
    mundo(p, H.p); mundo([p[0] + d[0], p[1] + d[1], p[2] + d[2]], H.d).sub(H.p).normalize(); H.na = true;
  }
  private servente(s: Soldier, ph: number, set: (py: number, pz: number, lean: number, tw: number, lfz: number, lfy: number, rfz: number, rfy: number) => void, lh: (x: number, y: number, z: number) => void, rh: (x: number, y: number, z: number) => void, sn: number, cs: number, T: number): boolean {
    const g = s.gun, M = g && CARRO.get(g); if (!g || !M) return false; const v = this.vt, t = momento(g, this.al), tubo = (x: number, y: number, z: number) => this.aqui(s, v.set(x, y, z).applyMatrix4(M.tube)), carro = (x: number, y: number, z: number) => this.aqui(s, v.set(x, y, z).applyMatrix4(M.root));
    const go = s.v > 0.25, anda = (py: number, lean: number) => this.anda(s, ph, py, lean), J = this.jeito, soca = !g.ready && g.vara.de === s && (s.act === "ram" || (s.act === "hold" && (this.apoia[s.id] > 0.01 || this.deita[s.id] > 0.01)));
    switch (soca ? "ram" : s.act) {
      case "staff": { const u = g.vara.t / GANCHO, c = g.vara.quem === s ? Math.sin(Math.PI * clamp(g.vara.de === s ? 0.25 + u * 0.75 : u * 0.8 + 0.15, 0, 1)) : 0; set(0.88 - 0.18 * c, 0, 0.05 + 0.75 * c, 0, 0.16, 0, -0.16, 0); lh(-0.2, 0.7, 0.4); rh(0.2, 0.7, 0.4); return true; }
      case "ram": { if (g.ready) return false; const q = haste(t + 0.12), z = Math.max(q.esq, q.dir), w = clamp((ATRAS - z) / (ATRAS - SOBRE), 0, 1), e = Math.max(q.deita, this.deita[s.id]), p = this.apoia[s.id]; set(0.87 - Math.abs(w - 0.35) * 0.09 * e - p * 0.045, 0, 0.1 + 0.12 * e, (0.22 - w * 0.5) * e, 0.12, 0, -0.1, 0); J[0] = (-0.17 + w * (0.34 + 0.1 * p)) * e; J[1] = (-0.1 + w * 0.26) * e; lh(...tubo(0, 0, q.esq + 0.2)); { const a = tubo(0, 0, q.dir - 0.2), f = this.solta[s.id]; rh(0.25 + (a[0] - 0.25) * f, 0.84 + (a[1] - 0.84) * f, 0.05 + (a[2] - 0.05) * f); } return true; } // o peso vai da perna de trás para a da frente, junto com a haste
      case "insert": { const c = carga(t); if (!c) return false; const p = naBoca(c.entra), z = Math.max(p.z, 1.12); set(0.82, 0, 0.2, 0.15, 0.16, 0, -0.18, 0); const L = tubo(p.x + 0.03, p.y - 0.02, z - 0.06), R = tubo(p.x + 0.03, p.y - 0.02, z + 0.1); if (Math.min(L[2], R[2]) < 0.2) { lh(-0.09, 1.05, 0.33); rh(0.09, 1.07, 0.33); } else { lh(...L); rh(...R); } return true; } // ainda se virando, segura a carga junto ao peito
      case "lid": return this.abre(s, g.box, set, lh, rh);
      case "take": return this.tira(s, g.box, set, lh, rh, T);
      case "vent": case "prick": { const k = s.act === "prick" ? Math.max(0, Math.sin(T * 5)) * 0.05 : 0; set(0.8, 0, 0.42, -0.3, 0.22, 0, -0.2, 0); rh(...tubo(0, 0.135 + k, -0.42)); if (k || s.act === "prick") lh(...tubo(-0.05, 0.12, -0.36)); else lh(...carro(-0.2, 0.92, -0.45)); return true; }
      case "cradle": if (go) anda(0.88, -0.06); else set(0.89, 0, -0.03, 0, 0.1, 0, -0.08, 0); { const y = this.tgt[0] + 0.15; lh(-0.1, y, 0.29); rh(0.1, y + 0.03, 0.3); } return true; // junto ao corpo, tronco um pouco para trás
      case "bear": { const b = g.box, c = Math.cos(b.face), n = Math.sin(b.face), k = b.by[0] === s ? -1 : 1, y = this.sim.ter.at(b.x, b.z) + 0.4 * Math.min(1, b.t * 1.4) + 0.42, sobe = Math.min(1, b.t * 1.4); if (go) anda(0.88, 0.12); else set(0.72 + 0.13 * sobe, 0, 0.42 - 0.3 * sobe, 0, 0.1, 0, -0.08, 0); J[0] += k * 0.035; J[1] += k * 0.15; // tomba para o lado de fora, contra o peso
         const by = this.tgt[0] - 0.06, bz = 0.47 * Math.sin(this.tgt[2]) + (go ? k * sn * 0.07 : 0); // o braço livre pende quase esticado, aberto o bastante para equilibrar
         const at = this.sim.ter, tomba = Math.atan2(at.at(b.x - c * 0.5, b.z + n * 0.5) - at.at(b.x + c * 0.5, b.z - n * 0.5), 1), p = this.aqui(s, v.set(b.x + k * c * 0.51, y - k * 0.51 * Math.sin(0.8 * tomba), b.z - k * n * 0.51)); p[1] -= p[2] * this.tilt[s.id * 2] + p[0] * this.tilt[s.id * 2 + 1]; if (k > 0) { lh(...p); rh(0.48, by, bz); } else { rh(...p); lh(-0.48, by, bz); } return true; }
      case "push": { // o corpo inteiro inclinado atrás da peça, braços à frente, nunca cruzados
        const lx = (s.x - g.x) * Math.cos(g.face) - (s.z - g.z) * Math.sin(g.face), lado = Math.abs(lx) < 0.2 ? 0 : Math.sign(lx), roda = Math.abs(lx) > 0.6; if (go) anda(0.82, 0.5); else set(0.8, 0, 0.5, 0, 0.3, 0, -0.34, 0.05);
        if (Math.abs(angDiff(s.face, g.face)) > 0.5) { lh(-0.16, 1.05, 0.36); rh(0.16, 1.05, 0.36); return true; } // ainda se virando
        if (roda) { // no aro: cada mão o acompanha enquanto ele gira, larga em cima e volta a pegar atrás
          const giro = (g.roll - g.rec / 0.72) / 1.5, mao = (k: number): V3 => { const u = (((giro + k * 0.5) % 1) + 1) % 1, a = u < 0.5 ? 1.3 - 1.5 * u : 0.55 + 1.5 * (u - 0.5), r = 0.73 + (u < 0.5 ? 0 : 0.09 * Math.sin((u - 0.5) * 2 * Math.PI)); return carro(lado * 0.72 + (k ? 0.07 : -0.07), 0.72 + r * Math.cos(a), 0.05 - r * Math.sin(a)); }; lh(...mao(0)); rh(...mao(1));
        } else if (lado) { lh(...carro(lado * 0.19 - 0.06, 0.84, -0.63)); rh(...carro(lado * 0.19 + 0.06, 0.84, -0.63)); this.tgt[0] = 0.78; this.tgt[2] = 0.62; }
        else { this.tgt[0] -= 0.05; this.tgt[2] = 0.72; lh(...carro(-0.02, 0.63, -2.7)); rh(...carro(0.02, 0.74, -2.89)); }
        return true;
      }
      case "lay": set(0.47, -0.02, 0.22, -0.2, 0.32, 0, -0.34, 0.07); lh(...carro(0.05, 0.87, -0.47)); rh(...carro(0.07, 0.87, -0.4)); return true;
      case "cord": { const u = g.cue < 0 ? 1 : clamp(1 - g.cue / 0.22, 0, 1); set(0.84, 0, 0.12 - u * 0.12, u * 0.18, 0.2, 0, -0.22, 0); J[0] = -u * 0.05; J[2] = 1; lh(-0.2, 1.49, 0.03); rh(0.3 + u * 0.02, 1.02 + u * 0.02, 0.34 - u * 0.2); return true; } // o puxão é curto: a mão vem até o quadril e o cotovelo vai para trás, baixo
      case "signal": { // braço no alto; quando acha a hora, corta o ar de cima para baixo
        const e = g.cue < 0 ? 1 : clamp((FOGO - g.cue) / 0.6, 0, 1), a = 0.08 + e * e * (3 - 2 * e) * 2.1, sobe = 1 - e; set(0.89 - e * 0.05, 0, -0.03 + e * 0.17, -0.05 - e * 0.15, 0.13 + e * 0.05, 0, -0.12, 0); J[0] = -0.02 + e * 0.03; J[2] = 1; lh(-0.2, 1.5, 0.05);
        rh(0.23 + sobe * 0.03, this.tgt[0] + 0.45 + Math.cos(a) * 0.55, 0.05 + Math.sin(a) * 0.54); return true;
      }
      default: return false;
    }
  }
  /** Curvado sobre a caixa aberta, com as mãos lá dentro. */
  private tira(s: Soldier, b: Chest, set: Corpo, lh: Mao, rh: Mao, T: number): boolean {
    const m = Math.sin(T * 2.6) * 0.03, c = Math.cos(b.face), n = Math.sin(b.face), dx = s.x - b.x, dz = s.z - b.z, a = clamp(dx * c - dz * n, -0.3, 0.3), f = clamp(dx * n + dz * c, -0.1, 0.1); set(0.62, 0, 0.82, 0, 0.2, 0, -0.2, 0.02);
    const p = this.aqui(s, this.vt.set(b.x + c * a + n * f, this.sim.ter.at(b.x, b.z) + 0.38, b.z - n * a + c * f)); lh(p[0] - 0.09, p[1] + m, p[2]); rh(p[0] + 0.09, p[1] - m, p[2]); return true;
  }
  /** Abre ou fecha a tampa: curva-se, pega na borda com as duas mãos e a acompanha até ela passar do prumo. */
  private abre(s: Soldier, b: Chest, set: Corpo, lh: Mao, rh: Mao): boolean {
    const ang = tampa(b, this.al), [y, z] = borda(Math.min(ang, 1.25)), w = Math.min(1, ang / 1.25), c = Math.cos(b.face), n = Math.sin(b.face), dx = s.x - b.x, dz = s.z - b.z, lado = Math.cos(s.face - b.face) < 0 ? -1 : 1, topo = Math.abs(dx * c - dz * n) > 0.6, meio = topo ? Math.sign(dx * c - dz * n) * 0.36 : 0, gr = this.sim.ter.at(b.x, b.z);
    set(0.6 + 0.16 * w, 0, 0.84 - 0.16 * w, 0, 0.2, 0, -0.2, 0.02); const p = (sd: number) => { const x = topo ? meio : sd * 0.17 * lado, f = z - (topo ? sd * 0.09 * Math.sign(meio) : 0); return this.aqui(s, this.vt.set(b.x + c * x + n * f, gr + y + 0.02, b.z - n * x + c * f)); }; lh(...p(-1)); rh(...p(1)); return true;
  }
  // ---------- mortos: ragdoll ----------
  private rag: (Rag | undefined)[] = []; private blow = new Map<number, [number, number, number]>(); readonly pile = new Pile(); private lift = new Float32Array(0); private floor = (x: number, z: number) => Math.max(-0.35, this.sim.ter.at(x, z)); // na água, o corpo boia
  /** De onde veio o golpe fatal; o corpo usa isso no primeiro quadro da queda. */
  fell(id: number, dx: number, dz: number, f: number) { this.blow.set(id, [dx, dz, f]); }
  /** Onde o corpo parou; nulo enquanto cai. */
  /** Onde se vê o homem, que pode não ser onde a simulação o tem. */ desenhado(s: Soldier): { x: number; z: number } { const O = this.onde, e = s.id * 5; return this.re.ligado && (O[e + 3] || O[e + 4]) ? { x: O[e], z: O[e + 2] } : s; }
  rest(s: Soldier) { const g = this.rag[s.id]; return g?.still ? { x: g.p[0], z: g.p[2] } : null; }
  /** Um estouro joga longe também quem já estava morto. */
  toss(x: number, z: number, R: number) { this.horses.estoura(x, z, R); for (const g of this.rag) if (g && !g.vivo) { const dx = g.p[0] - x, dz = g.p[2] - z, d = Math.hypot(dx, dz); if (d < R) { this.pile.remove(g.tag); g.hit(dx / (d || 1), dz / (d || 1), 0.9 * (1 - d / R), Math.random); } } }
  /** O chão mudou: os corpos dali voltam a cair até achar apoio. */
  refit(near: Set<number>) { this.horses.refit(near); for (const g of this.rag) if (g?.still && near.has(this.sim.ter.idx(g.p[0], g.p[2]))) { this.pile.remove(g.tag); g.wake(); } }
  /** Lê as juntas do último desenho do soldado, vivo, e entrega o corpo à física. */
  private birth(s: Soldier, malha = false): Rag | undefined {
    const i = s.id, j = this.li[i], pl = this.pool[uni(s)], T = pl.torso.a, o = j * 16, k = Math.hypot(T[o], T[o + 1], T[o + 2]); if (k < 0.5) return undefined;
    const g = new Rag(k, s.st === "dead" && s.seed < 0.6), b = this.blow.get(i); this.juntas(s, g, malha);
    g.all(Math.sin(s.face) * s.v * 0.8, 0, Math.cos(s.face) * s.v * 0.8); if (b) g.hit(b[0], b[1], b[2], Math.random); this.blow.delete(i); this.rag[i] = g; return g;
  }
  /** Morreu no meio de uma reação: segue o corpo que já caía, ou nasce um das peças do último quadro, sem redesenhar a pose. */
  private finda(s: Soldier) { const i = s.id, v = this.re.morre(i), b = this.blow.get(i); if (v) { this.rag[i] = v; if (b) v.hit(b[0], b[1], b[2], Math.random); this.blow.delete(i); } const g = v ?? this.birth(s, true); this.re.esquece(i); return g; }
  /** Põe em `g` as juntas do homem como as peças dele estão agora. `malha`: a arma também sai da peça, e não da pose. */
  private juntas(s: Soldier, g: Rag, malha = this.re.mexeu(s.id)) {
    const i = s.id, j = this.li[i], pl = this.pool[uni(s)], T = pl.torso.a, k = g.k, P = (q: number, a: Float32Array, e: number, x = 0, y = 0, z = 0) => { e *= 16; g.set(q, a[e + 12] + a[e] * x + a[e + 4] * y + a[e + 8] * z, a[e + 13] + a[e + 1] * x + a[e + 5] * y + a[e + 9] * z, a[e + 14] + a[e + 2] * x + a[e + 6] * y + a[e + 10] * z); };
    P(J.hip, T, j); P(J.neck, T, j, 0, 0.56); P(J.head, T, j, 0, 0.56 + HEAD); P(J.hat, T, j, 0, 0.56 + 0.24);
    for (const e of [0, 1]) { const d = e ? 1 : -1; P(J.shL + e, T, j, 0.205 * d, 0.47); P(J.hL + e, T, j, 0.095 * d, -0.02); P(J.elL + e, pl.farm.a, j * 2 + e); P(J.haL + e, pl.farm.a, j * 2 + e, 0, -FA); P(J.knL + e, pl.shin.a, j * 2 + e); P(J.ftL + e, pl.shin.a, j * 2 + e, 0, -SH); }
    const q = this.q, w = i * NP, cp = Math.cos(q[w + 17]), G: V3 = [Math.sin(q[w + 18]) * cp, Math.sin(q[w + 17]), Math.cos(q[w + 18]) * cp], O = this.onde, e0 = i * 5, c = O[e0 + 3], n = O[e0 + 4], gy = Math.max(q[w + 15], 0.1), gun = (e: number, u: number) => { const x = q[w + 14] + G[0] * u, y = gy + G[1] * u, z = q[w + 16] + G[2] * u; g.set(e, O[e0] + (x * c + z * n) * k, O[e0 + 1] + y * k, O[e0 + 2] + (-x * n + z * c) * k); }; const tem = (a: Float32Array, e: number) => Math.abs(a[e]) + Math.abs(a[e + 1]) + Math.abs(a[e + 2]) > 0.05; let M: Float32Array | null = s.c.cav ? (s.rank === 1 ? this.sabre.a : this.lance.a) : null, m = (s.rank === 1 ? i : j) * 16; if (malha && !(M && tem(M, m))) { m = i * 16; M = [this.rifle.a, this.sabre.a, this.shovel.a].find((a) => tem(a, m)) ?? null; } if (M && tem(M, m)) { const L = (e: number, u: number) => g.set(e, M[m + 12] + M[m + 8] * u, M[m + 13] + M[m + 9] * u, M[m + 14] + M[m + 10] * u); L(J.butt, -GUN_A); L(J.muz, GUN_B); } else { gun(J.butt, -GUN_A); gun(J.muz, GUN_B); }
  }
  // ---------- vivos que vão ao chão ----------
  /** Cavalo em que cada homem foi desenhado por último. */
  private sobre: (Soldier["horse"] | undefined)[] = []; /** Montados na simulação e ainda a pé no desenho, ou o contrário: `up` volta ao que era no fim do quadro. */ private trocados: Soldier[] = [];
  /** Vivos entre a física e a pose.  */
  private caidos = new Map<number, Caido>(); private D0 = new Float64Array(12);
  /** Trocou de lugar entre a sela e o chão: cai com o cavalo, ou apeia e monta sem salto. */
  private troca(s: Soldier, h: Soldier["horse"], v: number) {
    const i = s.id, cai = !!h && (h.st === "dead" || s.st === "down" || s.st === "dead"); if (this.caidos.get(i)?.viva) this.re.chao.esquece(i); this.caidos.delete(i); if (this.rag[i]) this.pile.remove(this.rag[i]!.tag); this.rag[i] = undefined; if (s.st === "gone" || s.st === "evac" || (!this.onde[i * 5 + 3] && !this.onde[i * 5 + 4])) return; const g = this.birth(s); if (!g) return; // quem nunca foi desenhado não tem de onde sair
    if (!cai) {
      const c = h ?? s.horse, S = c ? this.horses.sela(c) : null, dx = S ? g.p[0] - S.o[0] : 0, dz = S ? g.p[2] - S.o[2] : 0; if (s.st === "dead" || (!h && Math.hypot(dx, dz) > 3)) { this.rag[i] = undefined; return; }
      const f = S ? Math.atan2(S.z[0], S.z[2]) : 0, lado = !S ? 0 : h || dx * S.x[0] + dz * S.x[2] >= 0 ? 1 : -1; if (S && h) this.fica.set(i, { x: S.o[0] + S.x[0] * 0.8, z: S.o[2] + S.x[2] * 0.8, f, v: 0, r: [], ate: this.sim.t + 1, max: 99, b: undefined, foi: false, vive: 0 }); // apeia pela esquerda e só então vai para onde o mandam
      g.arruma(2); this.caidos.set(i, { g, q: null, t: 0, sai: -1, l: null, v: 0, f: 0, tempo: 0, p: g.p.slice(), u: 0, dur: S ? 0.95 : 0.75, joelho: false, lado, rumo: f }); return;
    }
    const q = this.horses.tranco(h!), n = (s.seed * 733) % 1, C: Caido = { g, q, t: 0, sai: q ? atrasoSela(q.modo, h!.seed) : 0, l: null, v, f: h!.face, tempo: 1.4 + n * 1.6, p: null, u: 0, dur: 1.15, joelho: true, lado: 0, rumo: 0 };
    if (q) { const D = q.D, p = g.p, l = (C.l = new Float32Array(p.length)); for (let e = 0; e < p.length; e += 3) { const x = p[e] - D[9], y = p[e + 1] - D[10], z = p[e + 2] - D[11]; for (let r = 0; r < 3; r++) l[e + r] = x * D[r * 3] + y * D[r * 3 + 1] + z * D[r * 3 + 2]; } } this.caidos.set(i, C);
  }
  /** Um quadro de quem cai do cavalo: por um instante ainda vai preso à sela, depois é lançado. Parado o corpo, o vivo começa a se levantar dali; o morto fica. */
  private despenca(s: Soldier, C: Caido, dt: number) {
    const g = C.g, morto = s.st === "dead"; C.t += dt;
    if (C.sai >= 0) {
      if (C.l && C.t < C.sai) { const D = this.horses.dorso(C.q!.q, this.D0), l = C.l; for (let e = 0; e < l.length; e += 3) g.set(e / 3, D[9] + l[e] * D[0] + l[e + 1] * D[3] + l[e + 2] * D[6], D[10] + l[e] * D[1] + l[e + 1] * D[4] + l[e + 2] * D[7], D[11] + l[e] * D[2] + l[e + 1] * D[5] + l[e + 2] * D[8]); this.corpse(s, g); g.drawn = false; return; }
      const q = C.q; arremessa(g, { modo: q?.modo ?? "desaba", v: q?.v ?? C.v, f: C.f, lado: q?.q.lado ?? ((s.seed * 733) % 1 < 0.5 ? -1 : 1), seed: s.seed, t: C.t, forca: q?.forca ?? 0, vivo: !morto, q: q?.q }); C.sai = -1;
    }
    if (C.q) g.estorvos = C.q.q.capas(); g.update(dt, this.floor, this.pile); this.corpse(s, g); if (morto) { if (g.still) { g.estorvos = []; this.caidos.delete(s.id); } return; }
    g.drawn = false; if (C.t < C.tempo || (!g.still && C.t < C.tempo + 1.2)) return;
    this.pile.remove(g.tag); g.estorvos = []; if (this.re.chao.recebe(s, g, s.st === "down")) { if (C.q && this.fica.has(s.id)) this.contorna(s, C.q.q); return; } C.p = g.p.slice(); const p = g.p, f = Math.atan2(p[J.neck * 3] - p[0], p[J.neck * 3 + 2] - p[2]), o = s.id * NP; this.fica.set(s.id, { x: p[0], z: p[2], f, v: 0, r: [], ate: this.sim.t + 0.9, max: 99, b: undefined, foi: false, vive: 0 }); this.pose(s, 0); if (this.tgt[2] < -0.8) this.fica.get(s.id)!.f += Math.PI; if (C.q) this.contorna(s, C.q.q); if (s.st === "ok" || s.st === "rout") this.meio(); this.q.set(this.tgt, o); // de costas, a cabeça fica para trás
  }
  /** Quem se levanta junto do cavalo morto dá a volta nele, em vez de pisar no corpo. */
  private contorna(s: Soldier, q: Tranco["q"]) {
    const D = this.horses.dorso(q, this.D0), l = Math.hypot(D[6], D[8]); if (l < 0.3) return; const F = this.fica.get(s.id)!, c = D[8] / l, n = D[6] / l, b: Lona = { x: D[9] + D[6] * 0.35, z: D[11] + D[8] * 0.35, c, s: n, w: 0.5, d: 1, abre: 1, cega: false }; this.volta(b, this.naLona(b, F.x, F.z), this.naLona(b, s.x, s.z), F.r);
  }
  /** Meio caminho de quem se levanta: um joelho e uma mão no chão. */
  /** Quanto cada um já está deitado: 0 de pé, 1 no chão. */ private chao9 = new Float32Array(0);
  /** Deitar-se e levantar-se por etapas: joelho, mão no chão, corpo. `u` anda de 0 a 1 num rumo e de 1 a 0 no outro; `tgt` é a pose a que ele quer chegar. */
  private etapas(s: Soldier, i: number, dt: number) {
    if (this.chao9.length !== this.vis.length) { this.chao9 = new Float32Array(this.vis.length); for (const m of this.sim.men) this.chao9[m.id] = m.pose === 2 ? 1 : 0; }
    const chao = s.pose === 2, u0 = this.chao9[i], fim = chao ? 1 : 0; if (u0 === fim || (s.st !== "ok" && s.st !== "rout") || s.up || s.act === "sleep" || s.lift > 0.05) { this.chao9[i] = fim; return; }
    const u = (this.chao9[i] = clamp(u0 + (chao ? dt / DEITA.desce : -dt / DEITA.sobe) * (s.foe ? 1.6 : 1), 0, 1)), e = chao ? u : 1 - u, t = this.tgt, arma = t[15] > -1, fica = (p: number, q: number) => { const k = clamp((e - p) / (q - p), 0, 1); return 1 - k * k * (3 - 2 * k); };
    const poe = (v: readonly number[], w: number) => { for (let k = 0; k < (arma ? 19 : 14); k++) t[k] += (v[k] - t[k]) * w; t[19] *= 1 - w; t[20] *= 1 - w; };
    if (!chao && arma && s.act === "idle" && s.sup > 0.15) { t[14] = 0.16; t[15] = 0.88; t[16] = 0.28; t[17] = 0.4; t[18] = -0.7; t[11] = 0.16; t[12] = 0.86; t[13] = 0.28; t[8] = -0.04; t[9] = 0.99; t[10] = 0.52; } // ergue-se já com o fuzil na posição de quem vai correr
    poe(chao ? QUATRO : JOELHO, fica(0.62, 1)); poe(chao ? JOELHO : QUATRO, fica(0.25, 0.6));
  }
  private meio() { const t = this.tgt; t[0] = 0.46; t[1] = -0.04; t[2] = 0.62; t[3] = 0.1; t[4] = 0.3; t[5] = 0; t[6] = -0.34; t[7] = 0.07; t[8] = -0.24; t[9] = 0.1; t[10] = 0.42; t[11] = 0.2; t[12] = 0.52; t[13] = 0.32; t[19] = 0; }
  /** Mistura a pose de agora com as juntas de onde ele partiu. */
  private ergue(s: Soldier, C: Caido, dt: number) {
    const g = C.g, p = C.p!; C.u += dt / C.dur; if (C.u >= 1) { this.caidos.delete(s.id); this.rag[s.id] = undefined; return; } const e = C.u * C.u * (3 - 2 * C.u); this.juntas(s, g); for (let n = 0; n < p.length; n++) g.p[n] = p[n] + (g.p[n] - p[n]) * e;
    if (C.lado) { const w = Math.sin(Math.PI * e), n = C.lado > 0 ? 0 : 1, a = Math.sin(C.rumo) * w, b = Math.cos(C.rumo) * w, sobe = (j: number, y: number, z: number) => { g.p[j * 3] -= a * z; g.p[j * 3 + 1] += y * w; g.p[j * 3 + 2] -= b * z; }; sobe(J.hL, 0.1, 0); sobe(J.hR, 0.1, 0); sobe(J.knL + n, 0.5, 0.25); sobe(J.ftL + n, 0.95, 0.5); } // a perna de fora passa por cima da garupa
    g.arruma(5); this.corpse(s, g, s.gib, true); g.drawn = false;
  }
  /** Escreve o corpo nas mesmas malhas do soldado vivo. `vivo`: está voltando à pose, com a arma que ela já lhe deu; `soltos`: o que mais ele levava some. */
  private corpse(s: Soldier, g: Rag, lost = s.gib, vivo = false, soltos = false, eixo?: V3) {
    const fx = this.faixas(s); this.trocaFaixa(s.id, fx);
    const i = s.id, j = this.li[i], pl = this.pool[uni(s)], p = g.p, k = g.k, X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1], hide: V3 = [0, -50, 0], v = (a: number): V3 => [(p[a * 3] - p[0]) / k, (p[a * 3 + 1] - p[1]) / k, (p[a * 3 + 2] - p[2]) / k], sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    this.c = 1; this.s = this.sf = this.ss = 0; this.wx = p[0]; this.wy = p[1]; this.wz = p[2]; this.k = k;
    const hip: V3 = [0, 0, 0], neck = v(J.neck), tY = unit(neck), tZ = unit(cross(sub(v(J.shR), v(J.shL)), tY)), tX = cross(tY, tZ), at = (a: number, b: number, c: number): V3 => [0, 1, 2].map((e) => tX[e] * a + tY[e] * b + tZ[e] * c) as V3;
    const hY = unit(sub(v(J.head), neck)), hX = unit(cross(hY, tZ)), hZ = cross(hX, hY); this.cut[i] = lost; this.stump.a.fill(0, i * 80, i * 80 + 80);
    const pX = unit(sub(v(J.hR), v(J.hL))), pZ = unit(cross(pX, tY)), pY = cross(pZ, pX); this.put(pl.torso.a, j, hip, tX, tY, tZ); this.put(pl.skirt.a, j, hip, pX, pY, pZ); this.put(this.stain.a, i, at((s.seed - 0.5) * 0.2, 0.14 + ((s.seed * 13) % 1) * 0.24, 0), tX, tY, this.raso(tZ), 1.1); if (fx & 96) this.enfaixa(i, fx, hip, tX, tY, tZ);
    if (lost & 1) { this.put(this.stump.a, i * 5, neck, tX, tY, tZ, 1.05); this.k = 0; } this.put(this.head.a, i, neck, hX, hY, hZ); if (this.hairOn) { const h = hairOf(s); if (h >= 0) this.put(this.hair[h].a, i, neck, hX, hY, hZ); } if (fx & 1) this.put(this.wrapH.a, i, neck, hX, hY, hZ); this.k = k;
    if (g.hatOff) { const h = v(J.hat), a = s.seed * 40, t = 0.25 + s.seed; this.put(pl.hat.a, j, [h[0], h[1] - 0.18, h[2]], [Math.cos(a), 0, -Math.sin(a)], [Math.sin(a) * Math.sin(t) * 0.3, 1, Math.cos(a) * Math.sin(t) * 0.3], [Math.sin(a), 0, Math.cos(a)]); } else { if (lost & 1) this.k = 0; this.put(pl.hat.a, j, neck, hX, hY, hZ); this.k = k; }
    for (const e of [0, 1]) {
      const H = v(J.hL + e), kn = v(J.knL + e), ft = v(J.ftL + e), S = v(J.shL + e), el = v(J.elL + e), hd = v(J.haL + e), noLeg = lost & (8 << e), noArm = lost & (2 << e), hL = half(s, 2 + e), hA = half(s, e);
      if (noLeg) { this.put(this.stump.a, i * 5 + 3 + e, hL ? kn : H, X, Y, Z, hL ? 1 : 1.35); if (!hL) this.k = 0; } this.bone(pl.thigh.a, j * 2 + e, H, kn, pZ); if (fx & (8 << e)) { if (s.seed < 0.5) this.bone(this.wrapL.a, i * 4 + 2 + e, H, kn, tZ, 1.14); else this.bone(this.wrapL.a, i * 4 + 2 + e, kn, ft, tZ, 0.95); } if (noLeg) this.k = 0; this.bone(pl.shin.a, j * 2 + e, kn, ft, pZ); this.k = k;
      if (noArm) { this.put(this.stump.a, i * 5 + 1 + e, hA ? el : S, X, Y, Z, hA ? 0.8 : 1); if (!hA) this.k = 0; } this.bone(pl.uarm.a, j * 2 + e, S, el, tZ); if (fx & (2 << e)) { if (s.seed < 0.6) this.bone(this.wrapL.a, i * 4 + e, S, el, tZ, 0.82); else this.bone(this.wrapL.a, i * 4 + e, el, hd, tZ, 0.72); } if (noArm) this.k = 0; this.bone(pl.farm.a, j * 2 + e, el, hd, tZ); this.put(this.hand.a, i * 2 + e, hd, X, Y, Z); this.k = k;
    }
    const A = v(J.butt), gZ = unit(sub(v(J.muz), A)), gX = unit(cross(eixo ?? (Math.abs(gZ[1]) > 0.95 ? tX : [s.seed - 0.5, 1, 0.2]), gZ)), gY = cross(gZ, gX), gO: V3 = [A[0] + gZ[0] * GUN_A, A[1] + gZ[1] * GUN_A, A[2] + gZ[2] * GUN_A], off = s.rank === 1, show = (q: Pool, e: number, on: boolean) => { this.k = on ? k : 0; this.put(q.a, e, on ? gO : hide, gX, gY, gZ); this.k = k; };
    if (vivo) { if (soltos) for (const q of [this.sack, this.crate, this.cig, this.cart]) show(q, i, false); for (const [q, e] of [[this.rifle, i], [this.sabre, i], [this.lance, j], [this.shovel, i]] as [Pool, number][]) if (q === this.shovel && !soltos) continue; else if (Math.abs(q.a[e * 16]) + Math.abs(q.a[e * 16 + 1]) + Math.abs(q.a[e * 16 + 2]) > 0.05) show(q, e, true); this.stump.im.instanceMatrix.needsUpdate = true; return; }
    show(this.sack, i, false); show(this.crate, i, false); show(this.shovel, i, false); show(this.cig, i, false); show(this.cart, i, false); show(this.rifle, i, !off && !s.medic && !s.gun && !s.c.band && !s.c.cav); show(this.sabre, i, off && !s.c.band); if (s.c.cav) show(this.lance, j, !off); if (s.c.band) { show(this.instr[INSTR.indexOf(PLAYS[j % PLAYS.length])], j, true); show(this.stick, j * 2, false); show(this.stick, j * 2 + 1, false); }
    this.stump.im.instanceMatrix.needsUpdate = true; g.drawn = g.still;
  }
  // ---------- reações ----------
  /** Golpes, coice, quedas de vivos, arrasto e padiola. */ re: Reacoes; /** Onde está a câmera, para gastar conta só com o que se vê; nula, tudo é perto. */ camera: { x: number; y: number; z: number } | null = null;
  private veloz = new Float32Array(0); private guarda = [new Float32Array(NP), new Float32Array(NP)];
  /** Altura do chão que se vê, com a malha fina; nula, a da simulação. */ visivel: ((x: number, z: number) => number) | null = null; /** Rumo da cabeceira da tarimba neste ponto. */ cabeceira: ((x: number, z: number) => number | null) | null = null; /** Dentro de um cômodo, a altura da cama sobre o piso, ou zero; nulo fora dele. */ sala: ((x: number, z: number) => number | null) | null = null;
  /** Chão de quem está de pé: num cômodo, o que se vê, sem a cama; no resto, o da simulação. */ private piso(x: number, z: number) { const c = this.sala?.(x, z) ?? null; return c === null ? this.sim.ter.at(x, z) : this.visivel!(x, z) - c; }
  /** O que se empresta aos módulos das reações. */
  private meios(): Meios {
    const o: Onde = { x: 0, y: 0, z: 0, f: 0, v: 0 }, ge: Afazer = { acorda: 0, mao: 0, espia: 0, ativo: 0 }, quadro = { S: this.sim, dt: 0, parado: true, n: 0, olho: null, passos: 0, vagas: 0, sobra: 0 }, men = this.sim.men;
    const onde = (i: number) => { const O = this.onde, e = i * 5; if (!O[e + 3] && !O[e + 4]) return null; o.x = O[e]; o.y = O[e + 1]; o.z = O[e + 2]; o.f = Math.atan2(O[e + 4], O[e + 3]); o.v = this.veloz[i]; return o; }, chao = (x: number, z: number) => (this.visivel ? Math.max(-0.35, this.visivel(x, z)) : this.floor(x, z));
    return {
      S: this.sim, pile: this.pile, quadro, chao, apoio: (x, z) => { const y = chao(x, z); return y + Math.min(0.32, this.pile.over(x, z, y)); },
      medida: (i) => { if (!onde(i)) return 0; const T = this.pool[uni(men[i])].torso.a, e = this.li[i] * 16, k = Math.hypot(T[e], T[e + 1], T[e + 2]); return k < 0.5 ? 0 : k; }, onde, dist: (i) => { const c = this.camera, p = c && onde(i); return p ? Math.hypot(p.x - c.x, p.y + 1 - c.y, p.z - c.z) : 0; },
      fase: (i) => this.phase[i] + men[i].seed * 6, pose: (i, t) => { for (let k = 0; k < NP; k++) t[k] = this.q[i * NP + k]; return t; },
      mao: (i, e, p) => { const a = this.pool[uni(men[i])].farm.a, n = (this.li[i] * 2 + e) * 16; for (let k = 0; k < 3; k++) p[k] = a[n + 12 + k] - a[n + 4 + k] * FA; return p; }, livre: (s) => (this.destro(s) ? 1 : 0),
      local: (x, y, z, p) => { const v = this.meu(this.vt.set(x, y, z)); p[0] = v[0]; p[1] = v[1]; p[2] = v[2]; return p; }, mundo: (x, y, z, p) => { const k = SCALE * this.kk; p[0] = this.wx + (x * this.c + z * this.s) * k; p[1] = this.wy + (y + z * this.sf + x * this.ss) * k; p[2] = this.wz + (z * this.c - x * this.s) * k; return p; },
      visto: (i) => this.vis[i], fora: (i: number) => this.viu[i] === 1, monte: (i) => this.lift[i], piso: (x, z) => this.piso(x, z), abrigado: (i) => { const F = this.fica.get(i); return !!F && !!(F.b ?? F.porta); }, noCavalo: (i) => !!this.sobre[i] || men[i].up, levado: (i) => this.re.carga.mexe(i), gesto: (i) => { const A = this.soc, e = i * NS; ge.acorda = A[e + 35]; ge.mao = A[e + 8]; ge.espia = A[e + 43]; ge.ativo = this.ativo[i]; return ge; },
      juntas: (s, g) => this.juntas(s, g, true), solta: (i, g) => { this.rag[i] = g; },
      veste: (s, g, eixo) => { this.corpse(s, g, s.gib, true, true, eixo); g.drawn = false; if (this.re.amparo.semArma(s.id)) this.rifle.a.fill(0, s.id * 16, s.id * 16 + 12); const O = this.onde, e = s.id * 5; O[e] = g.p[0]; O[e + 1] = chao(g.p[0], g.p[2]); O[e + 2] = g.p[2]; this.veloz[s.id] = 0; },
      poe: (i, q) => { const a = this.rag[i]; if (a && a !== q.g) this.pile.remove(a.tag); this.rag[i] = q.g; this.caidos.set(i, { g: q.g, q: null, t: 0, sai: -1, l: null, v: 0, f: 0, tempo: 0, p: null, u: 0, dur: 1, joelho: false, lado: 0, rumo: 0, viva: q }); },
      tira: (i) => { if (!this.caidos.get(i)?.viva) return; this.caidos.delete(i); const g = this.rag[i]; if (g?.vivo) { this.pile.remove(g.tag); this.rag[i] = undefined; } }, volta: (i, p, u) => { const C = this.caidos.get(i); if (C?.viva) { C.p = p; C.u = u; } },
      ficha: (i, x, z, f, espera) => { this.fica.set(i, { x, z, f, v: 0, r: [], ate: this.sim.t + espera, max: 99, b: undefined, foi: false, vive: 0, fixo: true }); },
      alvo: (s, como, fase = this.phase[s.id] + s.seed * 6) => {
        const [A, B] = this.guarda, j = this.jeito, [j0, j1, j2, j3] = j, era: Como = {}, W = s as unknown as Record<string, unknown>, C = como as Record<string, unknown> | undefined, E = era as Record<string, unknown>; A.set(this.tgt); j.fill(0); if (C) for (const k in C) { E[k] = W[k]; W[k] = C[k]; }
        this.pose(s, fase); if (C) for (const k in C) W[k] = E[k]; B.set(this.tgt); this.tgt.set(A); j[0] = j0; j[1] = j1; j[2] = j2; j[3] = j3; return B;
      },
      assume: (i, t) => { this.q.set(t, i * NP); },
    };
  }
  group = new THREE.Group(); sim: Sim; q: Float32Array; phase: Float32Array; vis: Float32Array; tilt: Float32Array; jo: Float32Array; hy: Float32Array; lx: Float32Array; lz: Float32Array; lT: Float32Array; /** Hora em que cada um começa a virar a cabeça para o barulho. */ private lD: Float32Array;
  private pool: { torso: Pool; skirt: Pool; hat: Pool; thigh: Pool; shin: Pool; uarm: Pool; farm: Pool }[] = [];
  private head: Pool; private hand: Pool; private rifle: Pool; private shovel: Pool; private sabre: Pool; private stain: Pool; private sack: Pool; private crate: Pool; private cig: Pool; private cart: Pool; private gone: Uint8Array; private li: number[] = [];
  private c = 1; private s = 0; private wx = 0; private wy = 0; private wz = 0; private k = 1; private sf = 0; private ss = 0;
  private hair: Pool[] = []; private hairOn = false;
  private tgt = new Float32Array(NP); private stump: Pool; private tone: Float32Array; private skin: THREE.Color[] = []; private cut = new Uint8Array(0); private tools: Pool[] = []; private nTool = [0, 0, 0, 0]; private wrapH: Pool; private wrapL: Pool; /** Faixas do tronco, duas por homem: peito e barriga. Só entra na cena quando alguém usa uma. */ private wrapT: Pool; private comT = false; private had: Uint8Array; private lance: Pool; horses: Horses; private instr: Pool[] = []; private stick!: Pool;
  /** Batida em que a música está; nulo quando a banda não toca. */
  beat: number | null = null;
  /** Fuligem e carvão: escurece a farda e a pele de quem se queimou. */
  private soot(s: Soldier, v: number) {
    const i = s.id, j = this.li[i], p = this.pool[uni(s)], c = new THREE.Color(v, v, v * 0.97); this.tone[i] = v;
    for (const [q, m] of [[p.torso, 1], [p.skirt, 1], [p.hat, 1], [p.thigh, 2], [p.shin, 2], [p.uarm, 2], [p.farm, 2]] as const) { for (let k = 0; k < m; k++) q.im.setColorAt(j * m + k, c); q.im.instanceColor!.needsUpdate = true; }
    c.copy(this.skin[i]).multiplyScalar(v); this.head.im.setColorAt(i, c); this.hand.im.setColorAt(i * 2, c); this.hand.im.setColorAt(i * 2 + 1, c); this.head.im.instanceColor!.needsUpdate = this.hand.im.instanceColor!.needsUpdate = true;
  }

  constructor(sim: Sim) {
    this.sim = sim; const n = sim.men.length, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 });
    this.soc = new Float32Array(n * NS); this.par = new Int16Array(n).fill(-1); this.ativo = new Uint8Array(n); this.aviso = new Int16Array(n).fill(-1); this.calou = new Float32Array(n); this.q = new Float32Array(n * NP); this.phase = new Float32Array(n); this.vis = new Float32Array(n).fill(1); this.tilt = new Float32Array(n * 2); this.lD = new Float32Array(n); this.jo = new Float32Array(n); this.hy = new Float32Array(n); this.lx = new Float32Array(n); this.lz = new Float32Array(n); this.lT = new Float32Array(n);
    const cnt = new Array<number>(UNI.length).fill(0); this.gone = new Uint8Array(n); for (const s of sim.men) { this.li.push(cnt[uni(s)]++); if (s.st === "gone") this.vis[s.id] = 0; }
    this.stain = new Pool(stainGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), n, this.group); this.stain.im.castShadow = false;
    for (const sd of cnt.keys()) { const g = parts(sd), N = Math.max(1, cnt[sd]), G = this.group; this.pool.push({ torso: new Pool(g.torso, mat, N, G), skirt: new Pool(g.skirt, mat, N, G), hat: new Pool(g.hat, mat, N, G), thigh: new Pool(g.thigh, mat, N * 2, G), shin: new Pool(g.shin, mat, N * 2, G), uarm: new Pool(g.uarm, mat, N * 2, G), farm: new Pool(g.farm, mat, N * 2, G) }); }
    const white = new THREE.Color(1, 1, 1); for (const p of this.pool) for (const k of Object.values(p)) (k as Pool).im.setColorAt(0, white);
    this.stump = new Pool(stumpGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), n * 5, this.group); this.stump.a.fill(0); this.stump.im.castShadow = false; this.tone = new Float32Array(n).fill(1); this.cut = new Uint8Array(n);
    this.wrapH = new Pool(headWrap(), mat, n, this.group); this.wrapL = new Pool(limbWrap(), mat, n * 4, this.group); this.wrapH.a.fill(0); this.wrapL.a.fill(0); this.wrapL.im.castShadow = false; this.wrapT = new Pool(torsoWrap(), mat, n * 2, new THREE.Group()); this.wrapT.a.fill(0); this.wrapT.im.castShadow = false; this.had = new Uint8Array(n); this.lance = new Pool(lanceGeo(), metal, Math.max(1, cnt[12], cnt[13]), this.group); this.lance.a.fill(0); for (const q of instrGeo()) { const p = new Pool(q, metal, Math.max(1, cnt[14]), this.group); p.a.fill(0); this.instr.push(p); } this.stick = new Pool(stickGeo(), mat, Math.max(2, cnt[14] * 2), this.group); this.stick.a.fill(0); this.stick.im.castShadow = false; for (const q of toolGeo()) { const p = new Pool(q, metal, TOOLS, this.group); p.im.count = 0; this.tools.push(p); } this.horses = new Horses(sim, this.pile); this.group.add(this.horses.group);
    this.sack = new Pool(sackGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), n, this.group);
    this.crate = new Pool(crateGeo(), mat, n, this.group); this.cig = new Pool(cigGeo(), mat, n, this.group); this.cart = new Pool(cartGeo(), mat, n, this.group); this.cig.im.castShadow = this.cart.im.castShadow = false;
    for (const f of HAIR) { const p = new Pool(f(), mat, n, this.group); p.a.fill(0); p.im.castShadow = false; p.im.visible = false; this.hair.push(p); }
    this.head = new Pool(skinHead(), mat, n, this.group); this.hand = new Pool(handGeo(), mat, n * 2, this.group);
    this.rifle = new Pool(rifleGeo(), metal, n, this.group); this.shovel = new Pool(shovelGeo(), metal, n, this.group); this.sabre = new Pool(sabreGeo(), metal, n, this.group); this.hand.im.castShadow = this.shovel.im.castShadow = this.sabre.im.castShadow = false;
    this.bainhas = new Pool(bainhaGeo(), metal, 96, this.group).im; this.bainhas.count = 0;
    this.re = new Reacoes(sim, this.meios(), n); // antes das poses, que perguntam por ele
    for (const s of sim.men) {
      this.pinta(s); this.pose(s, 0); this.q.set(this.tgt, s.id * NP);
    }
  }

  /** Refaz todas as malhas no nível gráfico atual (`LOD`), mantendo as instâncias: troca de qualidade sem reiniciar a batalha. */
  regeo() {
    const set = (p: Pool, g: THREE.BufferGeometry) => { p.im.geometry.dispose(); p.im.geometry = g; };
    this.pool.forEach((p, u) => { const g = parts(u); set(p.torso, g.torso); set(p.skirt, g.skirt); set(p.hat, g.hat); set(p.thigh, g.thigh); set(p.shin, g.shin); set(p.uarm, g.uarm); set(p.farm, g.farm); });
    set(this.head, skinHead()); set(this.hand, handGeo()); set(this.rifle, rifleGeo()); set(this.shovel, shovelGeo()); set(this.sabre, sabreGeo()); set(this.stain, stainGeo()); set(this.stump, stumpGeo()); set(this.wrapH, headWrap()); set(this.wrapL, limbWrap()); set(this.wrapT, torsoWrap());
    set(this.lance, lanceGeo()); instrGeo().forEach((g, k) => set(this.instr[k], g)); set(this.stick, stickGeo()); set(this.sack, sackGeo()); set(this.crate, crateGeo()); set(this.cig, cigGeo()); set(this.cart, cartGeo());
    this.fallen.regeo(); for (const g of this.rag) if (g) g.drawn = false; this.hairOn = LOD.top; for (const p of this.hair) { p.a.fill(0); p.im.instanceMatrix.needsUpdate = true; p.im.visible = LOD.top && !this.nv; }
  }

  // ---------- personagens novos ----------
  /** Os corpos do estudo, quando a opção está ligada; as peças originais continuam a ser calculadas, porque é delas que saem os ossos. */
  corpos: Corpos | null = null; private nova = false; private src: Fonte = { a: [], o: new Int32Array(MUL.length) }; private caras = new Map<number, Cara>(); private cache = new Float32Array(0); private onNovo: (() => void) | null = null;
  get novos() { return this.nova; }
  // níveis de detalhe: ligados quando alguém chama `vestir` (o jogo); a vitrine da referência mostra as peças inteiras
  private olho = new Olho(); private nv: { uni: Record<"torso" | "skirt" | "hat" | "thigh" | "shin" | "uarm" | "farm", Peca>[]; um: Record<"head" | "hand" | "rifle" | "shovel" | "sabre" | "stain" | "sack" | "crate" | "cig" | "cart" | "stump" | "wrapH" | "wrapL" | "wrapT" | "lance" | "stick", Peca>; hair: Peca[]; instr: Peca[]; todas: Peca[]; simples: Record<"rifle" | "sabre" | "shovel" | "lance", THREE.BufferGeometry> } | null = null;
  private niveis() {
    if (this.nv) return this.nv; const { hi, top } = LOD; LOD.hi = LOD.top = false; const G = this.group, todas: Peca[] = [], mk = (p: Pool, m: THREE.BufferGeometry | null, l: THREE.BufferGeometry | null) => { const q = new Peca(p.im, G, m, l); p.im.visible = false; todas.push(q); return q; }; // malhas do nível baixo
    const uni = this.pool.map((p, u) => { const m = parts(u), l = longe(u); return { torso: mk(p.torso, m.torso, l.torso), skirt: mk(p.skirt, m.skirt, null), hat: mk(p.hat, m.hat, l.hat), thigh: mk(p.thigh, m.thigh, l.thigh), shin: mk(p.shin, m.shin, l.shin), uarm: mk(p.uarm, m.uarm, l.uarm), farm: mk(p.farm, m.farm, l.farm) }; });
    const simples = { rifle: rifleGeo(), sabre: sabreGeo(), shovel: shovelGeo(), lance: lanceGeo() }, sack = sackGeo(), crate = crateGeo(), stain = stainGeo(), stump = stumpGeo(), wh = headWrap(), wl = limbWrap(), wt = torsoWrap();
    const cabeca = join([paint(new THREE.SphereGeometry(0.115, 6, 4).translate(0, 0.1, 0), 0xffffff)]), arma = join([box(0.045, 0.06, 1.05, 0, 0, 0.1, 0x5c3a22), box(0.022, 0.022, 0.8, 0.005, 0.02, 1.0, 0xa9aba8)]);
    const um = { head: mk(this.head, skinHead(), cabeca), hand: mk(this.hand, handGeo(), null), rifle: mk(this.rifle, simples.rifle, arma), shovel: mk(this.shovel, simples.shovel, simples.shovel), sabre: mk(this.sabre, simples.sabre, simples.sabre), stain: mk(this.stain, stain, null), sack: mk(this.sack, sack, sack), crate: mk(this.crate, crate, crate), cig: mk(this.cig, null, null), cart: mk(this.cart, null, null), stump: mk(this.stump, stump, null), wrapH: mk(this.wrapH, wh, wh), wrapL: mk(this.wrapL, wl, null), wrapT: mk(this.wrapT, wt, wt), lance: mk(this.lance, simples.lance, simples.lance), stick: mk(this.stick, stickGeo(), null) };
    const hair = this.hair.map((p, k) => mk(p, k === 4 ? null : HAIR[k](), null)), ig = instrGeo(), instr = this.instr.map((p, k) => mk(p, ig[k], ig[k])); LOD.hi = hi; LOD.top = top; return (this.nv = { uni, um, hair, instr, todas, simples });
  }
  private velhas = (): Record<NomeArma, THREE.BufferGeometry> => { const { rifle: r, sabre, shovel: pa, lance: l } = this.niveis().simples; return { minie: r, brownbess: r, sabre, pa, "lanca-br": l, "lanca-py": l }; };
  /** Troca o desenho dos homens. Na primeira vez baixa os modelos; até chegarem, seguem os originais. */
  async trajar(on: boolean, pronto: () => void) {
    this.onNovo = pronto; this.quer = on; if (on && !this.corpos) { const c = (this.corpos = new Corpos(this.sim.men.length)); this.group.add(c.group); try { await c.liga(this.velhas, this.rifle.im.material as THREE.Material); } catch (e) { this.corpos = null; this.group.remove(c.group); throw e; } }
    if (on && !this.corpos?.pronto) return; if (this.quer === this.nova || this.quer !== on) return; this.nova = on;
    this.fallen.novo = on; this.cache = new Float32Array(this.sim.men.length * 3); if (this.corpos) this.corpos.group.visible = on; this.onNovo?.();
  }
  private quer = false;
  private cara(i: number) { let c = this.caras.get(i); if (!c) this.caras.set(i, (c = this.corpos!.cara(this.sim.men[i], this.skin[i]))); return c; }
  /** Depois de `update`: escolhe quem aparece e em que nível. Nos personagens novos, também converte as peças em ossos. */
  vestir(cam: THREE.Camera) {
    if (this.deixou) { this.deixou = false; this.fallen.update(cam.position, 0, 0); } // o corpo que acaba de ficar no chão aparece já neste quadro, sem piscar
    const C = this.nova ? this.corpos : null, N = this.niveis(), O = this.olho, u1 = N.um, enc = ALIVIO[LOD.alivio][2], t0 = (LOD.top ? 24 : LOD.hi ? 18 : 0) * enc, t1 = (LOD.top ? 85 : LOD.hi ? 70 : 42) * enc; O.mira(cam); for (const p of N.todas) p.comeca(); this.bainhas.count = 0;
    for (const s of this.sim.men) {
      const i = s.id, j = this.li[i], u = uni(s), T = this.pool[u].torso.a, o = j * 16; if (Math.abs(T[o]) + Math.abs(T[o + 1]) + Math.abs(T[o + 2]) < 0.05) continue; const d = O.ve(T[o + 12], T[o + 13], T[o + 14]); if (d < 0) continue; const k = d < t0 ? 0 : d < t1 ? 1 : 2; if (s.rank === 1 && !s.c.band && !s.medic && !s.gun) this.cintura(s, T, o, this.pool[u].skirt.a);
      if (!C) {
        const p = N.uni[u]; p.torso.poe(k, j); p.skirt.poe(k, j); p.hat.poe(k, j); p.thigh.poe(k, j * 2, 2); p.shin.poe(k, j * 2, 2); p.uarm.poe(k, j * 2, 2); p.farm.poe(k, j * 2, 2); u1.head.poe(k, i); u1.hand.poe(k, i * 2, 2); u1.rifle.poe(k, i); u1.shovel.poe(k, i); u1.sabre.poe(k, i); if (s.c.cav) u1.lance.poe(k, j);
        if (this.hairOn) { const h = hairOf(s); if (h >= 0) N.hair[h].poe(k, i); }
      }
      u1.stain.poe(k, i); u1.sack.poe(k, i); u1.crate.poe(k, i); u1.cig.poe(k, i); if (this.soc[i * NS + 21] === 2) u1.cart.poe(k, i); if (this.cut[i]) u1.stump.poe(k, i * 5, 5); { const f = this.had[i]; if (f & 31) { u1.wrapH.poe(k, i); u1.wrapL.poe(k, i * 4, 4); } if (f & 96) u1.wrapT.poe(k, i * 2, 2); } if (s.c.band) { N.instr[INSTR.indexOf(PLAYS[j % PLAYS.length])].poe(k, j); u1.stick.poe(k, j * 2, 2); }
    }
    for (const p of N.todas) p.acaba(); this.bainhas.visible = this.bainhas.count > 0; this.bainhas.instanceMatrix.needsUpdate = true; if (C) this.ossos(C); this.horses.vestir(O);
  }
  /** A mancha de sangue atravessa o tronco; no corpo novo, mais raso, ela encolhe para não saltar do peito como uma bola. */
  private raso(z: V3): V3 { return this.nova ? [z[0] * 0.87, z[1] * 0.87, z[2] * 0.87] : z; }
  /** As faixas que traz: as de outras vezes e, depois que cuidaram dele, a do ferimento de agora. */
  private faixas(s: Soldier) { return s.trat === 2 ? s.scar | (s.onde & ~s.gib) : s.scar; }
  /** Ao mudarem, as que já não usa somem. */
  private trocaFaixa(i: number, fx: number) { if (fx === this.had[i]) return; this.had[i] = fx; this.wrapH.a.fill(0, i * 16, i * 16 + 16); this.wrapL.a.fill(0, i * 64, i * 64 + 64); this.wrapT.a.fill(0, i * 32, i * 32 + 32); }
  private fO: V3 = [0, 0, 0]; private fX: V3 = [0, 0, 0]; private fZ: V3 = [0, 0, 0];
  /** Faixa em volta do peito (32) e da barriga (64), presa ao tronco. A cintura é mais estreita. */
  private enfaixa(i: number, fx: number, o: V3, x: V3, y: V3, z: V3) {
    if (!this.comT) { this.comT = true; this.group.add(this.wrapT.im); }
    if (fx & 32) this.put(this.wrapT.a, i * 2, bota(this.fO, o[0] + y[0] * AT, o[1] + y[1] * AT, o[2] + y[2] * AT), x, y, z);
    if (fx & 64) { const a = this.nova ? 0.92 : 0.98, b = this.nova ? 0.94 : 0.98; this.put(this.wrapT.a, i * 2 + 1, bota(this.fO, o[0] + y[0] * AB, o[1] + y[1] * AB, o[2] + y[2] * AB), bota(this.fX, x[0] * a, x[1] * a, x[2] * a), y, bota(this.fZ, z[0] * b, z[1] * b, z[2] * b)); }
  }
  /** Olhos: piscam, seguem o alvo, apertam-se no susto, fecham no sono; o morto fica de olhos fechados ou entreabertos, parados. */
  private olhar(C: Corpos, s: Soldier, morto: boolean) {
    const O = C.olho, t = this.sim.t, h = (k: number) => (s.seed * k) % 1; O.alvo = null; O.x = O.y = 0;
    if (morto || s.st === "dead") { O.e = O.d = h(997) < 0.5 ? 0 : 0.3 + h(613) * 0.3; O.y = 0.5; O.x = h(431) - 0.5; return; }
    if (s.st === "ok" && (s.act === "sleep" || (s.act === "rest" && s.mood === 2))) { O.e = O.d = 0; return; }
    const T = 2.4 + h(877) * 3.6, q = (t + h(331) * 50) % T; const ferido = s.st === "down" || s.st === "evac"; let a = ferido ? 0.55 : s.act === "ears" || t - s.hitT < 0.5 ? 0.35 : s.sup > 0.6 ? 0.8 : 1; if (q < 0.16) a *= Math.abs(q - 0.08) / 0.08; // piscar leva 0,16 s
    O.e = O.d = a; if (ferido) { O.y = 0.3; return; }
    const f = s.act === "aim" ? s.target ?? s.foe : s.foe; if (f && f.st !== "gone") { const p = this.alvo; p.x = f.x; p.y = this.sim.ter.at(f.x, f.z) + 1.4; p.z = f.z; O.alvo = p; }
    else if (this.ativo[s.id] && Math.max(this.soc[s.id * NS + 6], this.soc[s.id * NS + 46]) > 0.3 && this.soc[s.id * NS + 14] > 0) { const p = this.alvo, o = s.id * NS + 14; p.x = this.soc[o]; p.y = this.soc[o + 1]; p.z = this.soc[o + 2]; O.alvo = p; } // nos olhos de quem conversa com ele, ou no que ele aponta
    else if (s.act === "load" || s.act === "dig" || s.act === "treat") O.y = -0.8; // olha para as mãos
    else { const n = Math.floor(t / (0.9 + h(149) * 1.6) + h(59) * 40), r = (Math.sin(n * 12.9898 + s.seed * 78.233) * 43758.5453) % 1; O.x = Math.abs(r) < 0.45 ? 0 : r * 0.8; O.y = Math.abs(r * 7) % 1 * 0.3 - 0.15; } // sem o que fazer, corre os olhos em volta
    if (s.act === "aim" && this.destro(s)) O.e = Math.min(O.e, 0.08); // fecha o esquerdo para mirar
  }
  private alvo = { x: 0, y: 0, z: 0 };
  /** Corpos do chão cujos ossos já estão na textura, por lugar na lista `postos`. */ private posto = new Uint8Array(0); private postos: readonly unknown[] | null = null;
  private ossos(C: Corpos) {
    const O = this.olho; C.comeca(); const S = this.src, n = this.sim.men.length, F = this.fallen.perto; C.cabe(n + F.length); if (this.postos !== F) { this.postos = F; this.posto = new Uint8Array(F.length); } // `Fallen` faz lista nova sempre que algo muda ali
    for (const s of this.sim.men) {
      const i = s.id, j = this.li[i], u = uni(s), p = this.pool[u], T = p.torso.a, o = j * 16; if (Math.abs(T[o]) + Math.abs(T[o + 1]) + Math.abs(T[o + 2]) < 0.05) continue; const d = O.ve(T[o + 12], T[o + 13], T[o + 14]); if (d < 0) { this.cache[i * 3] = NaN; continue; }
      const c = this.cara(i), quase = this.caidos.size ? this.caidos.get(i) : undefined, g = quase && quase.p && quase.u > 0.5 ? undefined : this.rag[i], arma = this.arma(s), A = arma?.p.a, ao = arma ? (arma.nome.startsWith("lanca") ? j : i) * 16 : 0, tem = !!A && Math.abs(A[ao]) + Math.abs(A[ao + 1]) + Math.abs(A[ao + 2]) > 0.05 && A[ao + 13] > -30;
      if (!g?.drawn || this.cache[i * 3] !== T[o + 12] || this.cache[i * 3 + 1] !== T[o + 13] || this.cache[i * 3 + 2] !== this.tone[i]) { // morto parado não se recalcula
        const B = [p.torso, p.skirt, p.hat, p.thigh, p.shin, p.uarm, p.farm, this.head]; for (let k = 0; k < 8; k++) { S.a[k] = B[k].a; S.o[k] = (k < 7 ? j : i) * MUL[k]; }
        const solto = this.re.amparo.mexe(i) ? false : !!g || s.st === "down" || s.st === "evac" || s.st === "dead" || (this.chao9[i] > 0.6 && s.pose === 2 && !s.up) || (s.act === "sleep" && s.st === "ok"); let H: Float32Array | null = tem && !g ? A! : null, ho = ao; if (!H && s.c.band && !g) { H = this.instr[INSTR.indexOf(PLAYS[j % PLAYS.length])].a; ho = j * 16; }
        { const h = !g && s.gun ? VARA.get(s.gun) : undefined; C.cabo = h?.na && h.de === s && (s.gun!.vara.de === s || s.gun!.vara.quem === s) ? h : null; } C.pousa = g || !this.ativo[i] ? 0 : this.soc[i * NS + 20]; if (!g && this.re.quem[i] & 1) { const po = this.re.pe.pousa(i); if (po > C.pousa) C.pousa = po; } C.aceno = g ? 0 : Math.max(this.acena[i], C.pousa); C.pisa = g ? 0 : this.apoia[i]; C.dt = this.quadro; C.soca = !g && s.act === "load" && s.st === "ok"; C.orelha[0] = g ? 0 : this.corpo[i * 4 + 2]; C.orelha[1] = g ? 0 : this.corpo[i * 4 + 3]; this.olhar(C, s, !!g && !quase && !g.vivo); C.livre = this.re.amparo.leva(i); C.ossos(i, S, solto, !!g, H, H ? ho : -1, c, this.tone[i]); this.cache[i * 3] = g?.drawn ? T[o + 12] : NaN; this.cache[i * 3 + 1] = T[o + 13]; this.cache[i * 3 + 2] = this.tone[i];
      }
      C.poe(i, c.f, d); if (tem) C.arma(arma!.nome, A!, ao, d);
    }
    C.cabo = null; C.soca = false; C.aceno = C.pousa = C.pisa = C.orelha[0] = C.orelha[1] = 0; F.forEach((b, e) => {
      const m = b.m, d = O.ve(m[12], m[13], m[14]); if (d < 0) return; const M = this.mortos.get(b.tag), c = M ? (M.c ??= C.cara(M.s, M.pele)) : this.cara(b.i); if (!this.posto[e]) { this.posto[e] = 1; for (let k = 0; k < 8; k++) { S.a[k] = m; S.o[k] = OFF[k]; } this.olhar(C, M?.s ?? this.sim.men[b.i], true); C.ossos(n + e, S, true, true, null, -1, c, b.k); } C.poe(n + e, c.f, d); // corpo no chão: os ossos se fazem uma vez
      for (const [k, nome] of [[9, b.u % 2 ? "brownbess" : "minie"], [10, "sabre"], [15, b.u % 2 ? "lanca-py" : "lanca-br"]] as const) { const o = OFF[k] * 16; if (Math.abs(m[o]) + Math.abs(m[o + 1]) + Math.abs(m[o + 2]) > 0.05 && m[o + 13] > -30) C.arma(nome, m, o, d); }
    });
    C.acaba();
  }
  /** O que ele traz na mão, entre as armas que têm modelo novo. */
  private arma(s: Soldier): { p: Pool; nome: NomeArma } | null {
    if (s.c.band || s.medic || s.gun) return null; if (s.act === "dig" && s.st === "ok") return { p: this.shovel, nome: "pa" }; if (s.rank === 1) return { p: this.sabre, nome: "sabre" };
    if (s.c.cav && (s.up || s.st === "dead" || this.doCavalo(s.id))) return { p: this.lance, nome: s.side ? "lanca-py" : "lanca-br" }; return { p: this.rifle, nome: s.side ? "brownbess" : "minie" };
  }

  /** Está entre a sela e o chão. */
  private doCavalo(i: number) { const C = this.caidos.size ? this.caidos.get(i) : undefined; return !!C && !C.viva; }
  /** Onde cada homem foi desenhado por último, que nem sempre é onde a simulação o tem: x, y, z e o giro (cosseno e seno). */ private onde = new Float32Array(0);
  private quadril = new Float32Array(0); /** Chão sob cada um no último desenho. */ private base = new Float32Array(0); private pes: V3[] = [[0, 0, 0], [0, 0, 0]]; private redea: V3 = [0, 0, 0];
  /** Senta o homem na sela: o quadril acompanha o assento com o peso dele, atrasa na descida e nunca o atravessa. */
  private senta(i: number, S: Sela, py: number, dt: number) { const y = S.o[1] + 0.1 * S.k + S.a.assento.sobe, v = this.quadril[i], q = Number.isFinite(v) ? Math.min(y + 0.1, Math.max(y - 0.012, v + (y - v) * (1 - Math.exp(-dt * 13)))) : y; this.quadril[i] = q; this.wy = q - py * this.k; this.sf = this.ss = 0; }
  /** Das medidas da pose para o mundo. */
  private fora(x: number, y: number, z: number): V3 { const k = this.k; return [this.wx + (x * this.c + z * this.s) * k, this.wy + (y + z * this.sf + x * this.ss) * k, this.wz + (z * this.c - x * this.s) * k]; }
  private put(a: Float32Array, i: number, o: V3, X: V3, Y: V3, Z: V3, k = 1) {
    const c = this.c, s = this.s, ks = this.k, K = ks * k, x = o[0], z = o[2]; i *= 16;
    a[i] = (X[0] * c + X[2] * s) * K; a[i + 1] = X[1] * K; a[i + 2] = (-X[0] * s + X[2] * c) * K; a[i + 3] = 0; a[i + 4] = (Y[0] * c + Y[2] * s) * K; a[i + 5] = Y[1] * K; a[i + 6] = (-Y[0] * s + Y[2] * c) * K; a[i + 7] = 0; a[i + 8] = (Z[0] * c + Z[2] * s) * K; a[i + 9] = Z[1] * K; a[i + 10] = (-Z[0] * s + Z[2] * c) * K; a[i + 11] = 0;
    a[i + 12] = this.wx + (x * c + z * s) * ks; a[i + 13] = this.wy + (o[1] + (z * this.sf + x * this.ss)) * ks; a[i + 14] = this.wz + (-x * s + z * c) * ks; a[i + 15] = 1;
  }
  /** Peça que ele não leva agora: tamanho zero, no lugar dele. */
  private some(a: Float32Array, i: number) { i *= 16; for (let e = 0; e < 12; e++) a[i + e] = 0; a[i + 12] = this.wx; a[i + 13] = this.wy; a[i + 14] = this.wz; a[i + 15] = 1; }
  private eX = cria(); private eY = cria(); private eZ = cria(); private eO = cria();
  private bone(a: Float32Array, i: number, A: V3, B: V3, f: V3, k = 1) {
    if (this.k === 0) { this.some(a, i); return; } let x = A[0] - B[0], y = A[1] - B[1], z = A[2] - B[2]; const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
    const d = f[0] * x + f[1] * y + f[2] * z; let u = f[0] - x * d, v = f[1] - y * d, w = f[2] - z * d; const m = Math.sqrt(u * u + v * v + w * w) || 1; u /= m; v /= m; w /= m;
    this.put(a, i, A, bota(this.eX, y * w - z * v, z * u - x * w, x * v - y * u), bota(this.eY, x, y, z), bota(this.eZ, u, v, w), k);
  }
  /** Dobra e ponta do membro que vai de `A` a `T`, em `M` e `F`. */
  private ik(A: V3, T: V3, l1: number, l2: number, pole: V3, M: V3, F: V3) {
    let a = T[0] - A[0], b = T[1] - A[1], c = T[2] - A[2]; const D = Math.sqrt(a * a + b * b + c * c) || 0.001, d = clamp(D, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004); a /= D; b /= D; c /= D;
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), q = pole[0] * a + pole[1] * b + pole[2] * c, u = pole[0] - a * q, v = pole[1] - b * q, w = pole[2] - c * q, m = Math.sqrt(u * u + v * v + w * w) || 1;
    bota(M, A[0] + a * x + (u / m) * h, A[1] + b * x + (v / m) * h, A[2] + c * x + (w / m) * h); bota(F, A[0] + a * d, A[1] + b * d, A[2] + c * d);
  }

  /** Quem anda armado é destro: a pose é escrita com a arma do lado +x (a esquerda dele) e depois espelhada. */
  private destro(s: Soldier) { return !s.gunner && !s.gun && !s.porter && !s.medic && !s.c.band && s.rank !== 2; }
  private pose(s: Soldier, ph: number) {
    const t = this.tgt; t[19] = t[20] = 0; if (!this.destro(s)) { this.gesto(s, ph); return; }
    this.gesto(s, ph + Math.PI); if (s.off?.k === "balde" && s.st === "ok") this.comBalde(s, ph + Math.PI); const troca = (a: number, b: number) => { const v = t[a]; t[a] = t[b]; t[b] = v; };
    troca(4, 6); troca(5, 7); troca(8, 11); troca(9, 12); troca(10, 13); for (const k of VIRADAS) t[k] = -t[k];
  }
  /** Quem combate o fogo: as pernas são as de quem anda ou espera; o fuzil vai às costas e as mãos, no balde. */
  private comBalde(s: Soldier, ph: number) {
    const f = this.sim.balde.de(s); if (!f || f.fase === "ouve" || s.pose === 2) return; const t = this.tgt, sn = Math.sin(ph), go = s.v > 0.25, ss = (a: number, b: number, v: number) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, L = (a: number, b: number, w: number) => a + (b - a) * w, mao = (k: 8 | 11, x: number, y: number, z: number) => { t[k] = x; t[k + 1] = y; t[k + 2] = z; };
    if (go && s.v < 2.6 && !s.low) this.anda(s, ph, 0.885, f.cheio ? 0.1 : 0.06); let u = f.t;
    if (f.fase === "enche") { // apanha o balde do chão, mergulha-o no barril e o ergue com as duas mãos
      u = clamp(f.t / f.dur, 0, 1); const a = f.novo ? 0.24 : 0, chao = f.novo ? ss(0, 0.13, u) * (1 - ss(0.16, a + 0.1, u)) : 0, sobre = ss(a, a + 0.18, u) * (1 - ss(0.84, 1, u)), fundo = ss(a + 0.16, a + 0.32, u) * (1 - ss(0.6, 0.8, u)); t[0] = 0.86 - 0.27 * chao - 0.05 * fundo; t[1] = -0.04 * chao; t[2] = 0.06 + 0.76 * chao + 0.34 * sobre + 0.1 * fundo; t[3] = 0; t[4] = 0.2; t[5] = 0; t[6] = -0.16; t[7] = 0;
      const y0 = t[0] - 0.05; mao(11, L(L(0.26, 0.06, sobre), 0.34, chao), L(L(y0, 1.02 - 0.3 * fundo, sobre), 0.4, chao), L(L(0.03, 0.56, sobre), 0.2, chao)); mao(8, L(-0.25, -0.14, sobre), L(0.8, L(0.66, 1, ss(0.6, 0.8, u)), sobre), L(0.05, 0.5, sobre)); if (fundo > 0.9) t[11] += Math.sin(this.sim.t * 5) * 0.03;
    } else if (f.fase === "devolve") { const c = ss(0, 0.45, u) * (1 - ss(0.6, 0.9, u)); t[0] -= 0.28 * c; t[1] -= 0.04 * c; t[2] += 0.78 * c; t[4] = 0.06 + 0.16 * c; t[6] = -0.06 - 0.12 * c; mao(11, L(0.26, 0.34, c), L(t[0] - 0.05, 0.4, c), L(0.03, 0.2, c)); mao(8, -0.25, 0.8 - 0.1 * c, 0.05); }
    else if (f.fase === "joga") { // as duas mãos: recolhe o balde ao lado do corpo e o atira para a frente
      const r = ss(0, 0.5, u), v = ss(0.56, 0.92, u), fim = ss(1.15, 1.5, u), [x, y, z, a] = this.centro(u); t[0] = 0.86 - 0.04 * r * (1 - v); t[1] = 0.05 * v * (1 - fim); t[2] = 0.05 + 0.27 * v * (1 - fim); t[3] = (0.42 * r * (1 - v) - 0.2 * v) * (1 - fim); t[4] = 0.06 + 0.24 * r * (1 - fim); t[5] = 0; t[6] = -0.06 - 0.2 * r * (1 - fim); t[7] = 0; const cy = Math.cos(a), cz = Math.sin(a);
      const w = r * (1 - fim); mao(11, L(0.27, x + 0.05, w), L(t[0] - 0.05, y - 0.13 * cy, w), L(0.03, z - 0.13 * cz - 0.04, w)); mao(8, L(-0.25, x - 0.1, w), L(0.8, y + 0.1 * cy + 0.02, w), L(0.05, z + 0.1 * cz + 0.08, w));
    } else if (f.tem) { const y = t[0] + 0.47 * Math.cos(t[2]) - (f.cheio ? 0.52 : 0.47); mao(11, 0.27, y, t[1] + 0.4 * Math.sin(t[2]) + (go ? sn * (f.cheio ? 0.045 : 0.13) : 0.02)); if (f.cheio) { mao(8, -0.42, y + 0.2, 0.06 - sn * 0.05); t[3] -= 0.05; } else mao(8, -0.26, y + 0.04, go ? -sn * 0.2 : 0.04); } // o braço livre se abre para compensar o peso
    else { const e = s.v > 2.3 ? 0.2 : 0.02; mao(11, 0.26, t[0] - 0.04 + e, go ? 0.08 + sn * 0.2 : 0.03); mao(8, -0.26, t[0] - 0.04 + e, go ? 0.08 - sn * 0.2 : 0.03); }
    const cl = Math.cos(t[2]), sl = Math.sin(t[2]), dy = 0.954 * cl, dz = 0.954 * sl; t[14] = 0.12; t[15] = t[0] + 0.06 * cl + 0.19 * sl; t[16] = t[1] + 0.06 * sl - 0.19 * cl; t[17] = Math.asin(clamp(dy, -1, 1)); t[18] = Math.atan2(-0.3, dz); // o fuzil acompanha as costas, a boca acima do ombro
  }
  /** O balde nas duas mãos, `u` segundos depois de começar o gesto: onde está o meio dele e quanto a boca se inclina para a frente. */
  private centro(u: number): [number, number, number, number] {
    const ss = (a: number, b: number) => { const v = clamp((u - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, r = ss(0, 0.5), v = ss(0.56, 0.92), f = ss(1.1, 1.5), L = (a: number, b: number, w: number) => a + (b - a) * w; return [L(L(0.26, 0.24, r), 0.04, v) * (1 - f) + 0.26 * f, L(L(0.62, 0.86, r), 1.2, v) * (1 - f) + 0.6 * f, L(L(0.05, -0.06, r), 0.52, v) * (1 - f) + 0.05 * f, (-0.35 * r * (1 - v) + 1.35 * v) * (1 - f)];
  }
  /** Desenha o balde na mão; quem o guarda é `BaldesView`. */ balde?: (m: Float32Array, cheio: boolean) => void;
  private poeBalde(s: Soldier, O: number, X: V3) {
    const f = this.balde && this.k > 0 && s.st === "ok" ? this.sim.balde.de(s) : undefined; if (!f || !f.tem || s.pose === 2) return; this.leva[s.id] = 1; if ((f.fase === "enche" && f.novo && f.t < f.dur * 0.13) || (f.fase === "devolve" && f.t > 0.5)) return;
    const Q = this.q, d = this.destro(s) ? 8 : 11, e = 19 - d; let a = f.fase === "enche" ? 0 : s.v > 0.25 ? Math.sin(this.sim.t * 5.5 + s.seed * 9) * 0.07 : 0, o: V3 = [Q[O + d], Q[O + d + 1] - 0.03, Q[O + d + 2]];
    if (f.fase === "joga") { a = this.centro(f.t)[3]; const w = clamp(f.t / 0.3, 0, 1) * clamp((1.5 - f.t) / 0.3, 0, 1), c: V3 = [(Q[O + d] + Q[O + e]) / 2, (Q[O + d + 1] + Q[O + e + 1]) / 2 + 0.24 * Math.cos(a), (Q[O + d + 2] + Q[O + e + 2]) / 2 + 0.24 * Math.sin(a) - 0.02]; for (let k = 0; k < 3; k++) o[k] += (c[k] - o[k]) * w; }
    this.put(this.mCoisa, 0, o, X, [0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)]); this.balde!(this.mCoisa, f.cheio || (f.fase === "enche" && f.t > f.dur * 0.6));
  }
  /** Fuzil no ombro: o corpo fica de lado (`giro`), a coronha encosta na frente do ombro, a mão de trás segura o punho e a outra apoia o cano. */
  private mira(giro: number, x: number, alto: number, p: number, rec: number, rosto: number) {
    const t = this.tgt, l = t[2], cp = Math.cos(p), dx = -Math.sin(giro) * cp, dy = Math.sin(p), dz = Math.cos(giro) * cp, u = CORONHA - rec * 0.35;
    const X = x + dx * u, Y = t[0] + 0.47 * Math.cos(l) + alto + dy * u, Z = t[1] + 0.47 * Math.sin(l) + 0.085 + dz * u; t[2] -= rec * 0.8; t[14] = X; t[15] = Y; t[16] = Z; t[17] = p + rec * 0.5; t[18] = -giro; t[19] = giro; t[20] = rosto;
    t[8] = X + dx * 0.2; t[9] = Y + dy * 0.2 - 0.03; t[10] = Z + dz * 0.2; t[11] = X - dx * 0.1; t[12] = Y - dy * 0.1 - 0.03; t[13] = Z - dz * 0.1;
  }
  // ---------- espada e bainha ----------
  /** Capitão sem a mão no punho da espada: ela não pode ficar solta no ar. */
  private larga(s: Soldier) { const t = this.tgt; return !s.up && !s.c.band && !s.gun && !s.medic && (s.st === "ok" || s.st === "rout") && t[15] > -1 && Math.hypot(t[8] - t[14], t[9] - t[15], t[10] - t[16]) > 0.14; }
  /** A bacia `X`, `Y`, `Z` (direções), a `alto` metros do chão → onde fica o punho da espada embainhada, medido do quadril, e para onde a lâmina aponta: no quadril esquerdo, para trás; em quem está deitado, ao longo da perna; nunca para dentro do chão. */
  private cinto(X: V3, Y: V3, Z: V3, alto: number): [V3, V3] {
    const u = clamp((Y[1] - 0.3) / 0.5, 0, 1), y = -1 + 0.5 * u, z = -0.86 * u, D: V3 = [0, 1, 2].map((e) => X[e] * 0.13 + Y[e] * y + Z[e] * z) as V3, B: V3 = [0, 1, 2].map((e) => X[e] * 0.185 + Y[e] * 0.05 + Z[e] * 0.07) as V3; let l = Math.hypot(...D); for (let e = 0; e < 3; e++) D[e] /= l;
    const m = Math.max(clamp((0.04 - alto - B[1]) / 0.95, -0.95, 0.3), Math.min(D[1], 1 - 1.42 * u)); if (D[1] !== m) { l = Math.hypot(D[0], D[2]) || 1; const h = Math.sqrt(1 - m * m) / l; D[0] *= h; D[2] *= h; D[1] = m; } /* pende, por mais que ele se curve */ for (let e = 0; e < 3; e++) B[e] -= D[e] * 0.09; return [B, D];
  }
  /** Quanto a bacia acompanha o tronco inclinado, que é o que `Corpos` desenha. */
  private bacia(c: number) { const q = clamp((Math.acos(clamp(c, -1, 1)) - 0.62) / 0.43, 0, 1); return 0.35 + 0.65 * q * q * (3 - 2 * q); }
  /** Leva a espada da pose à bainha: a ponta desce e passa para trás. */
  private embainha() {
    const t = this.tgt, w = this.bacia(Math.cos(t[2])), a = Math.atan2(w * Math.sin(t[2]), w * Math.cos(t[2]) + 1 - w), [B, D] = this.cinto([1, 0, 0], [0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)], t[0]);
    t[14] = B[0]; t[15] = t[0] + B[1]; t[16] = t[1] + B[2]; t[17] = -Math.PI - Math.asin(clamp(D[1], -1, 1)); t[18] = Math.atan2(-D[0], -D[2]);
  }
  private bainhas!: THREE.InstancedMesh;
  /** Antes de desenhar: a bainha vai com a bacia de cada capitão, vivo ou morto, e a espada que chega perto dela se encaixa. */
  private cintura(s: Soldier, T: Float32Array, o: number, S: Float32Array) {
    const k = Math.hypot(T[o], T[o + 1], T[o + 2]), v = (a: Float32Array, e: number): V3 => [a[o + e] / k, a[o + e + 1] / k, a[o + e + 2] / k], tX = v(T, 0), tY = v(T, 4), w = s.st === "dead" ? 0 : this.bacia(tY[1]), q = s.st === "dead" ? 1 : (1 - w) * 0.7, sX = v(S, 0), sY = s.st === "dead" ? v(S, 4) : ([0, 1, 0] as V3);
    const Y = [0, 1, 2].map((e) => tY[e] * w + sY[e] * (1 - w)) as V3; let l = Math.hypot(...Y) || 1; for (let e = 0; e < 3; e++) Y[e] /= l; const X = [0, 1, 2].map((e) => sX[e] * q + tX[e] * (1 - q)) as V3, d = X[0] * Y[0] + X[1] * Y[1] + X[2] * Y[2]; for (let e = 0; e < 3; e++) X[e] -= Y[e] * d; l = Math.hypot(...X) || 1; for (let e = 0; e < 3; e++) X[e] /= l;
    const [B, D] = this.cinto(X, Y, [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], (T[o + 13] - this.sim.ter.at(T[o + 12], T[o + 14])) / k);
    const h = Math.sqrt(Math.max(1e-6, 1 - D[1] * D[1])), G: V3 = [(D[0] * D[1]) / h, -h, (D[2] * D[1]) / h], L: V3 = [G[1] * D[2] - G[2] * D[1], G[2] * D[0] - G[0] * D[2], G[0] * D[1] - G[1] * D[0]], m = this.molde;
    for (let e = 0; e < 3; e++) { m[e] = L[e] * k; m[4 + e] = G[e] * k; m[8 + e] = D[e] * k; m[12 + e] = T[o + 12 + e] + B[e] * k; } m[15] = 1;
    const im = this.bainhas; if (!s.c.cav && im.count < im.instanceMatrix.count) (im.instanceMatrix.array as Float32Array).set(m, im.count++ * 16);
    if (this.guardada.length !== this.vis.length) this.guardada = new Float32Array(this.vis.length); const gd = (this.guardada[s.id] = clamp(this.guardada[s.id] + (s.st === "down" ? 3 : -3) * this.quadro, 0, 1)); const A = this.sabre.a, p = s.id * 16, kA = Math.hypot(A[p + 8], A[p + 9], A[p + 10]); if (kA < 0.05 || s.st === "dead") return; const r = Math.hypot(A[p + 12] - m[12], A[p + 13] - m[13], A[p + 14] - m[14]) / k, c = (A[p + 8] * D[0] + A[p + 9] * D[1] + A[p + 10] * D[2]) / kA, f = Math.max(gd * gd * (3 - 2 * gd), clamp((0.5 - r) / 0.2, 0, 1) * clamp((c - 0.3) / 0.35, 0, 1)); if (f <= 0) return;
    for (let e = 0; e < 16; e++) A[p + e] += (m[e] - A[p + e]) * f; for (let e = 0; e < 12; e += 4) { const n = k / (Math.hypot(A[p + e], A[p + e + 1], A[p + e + 2]) || 1); A[p + e] *= n; A[p + e + 1] *= n; A[p + e + 2] *= n; }
  }
  private readonly molde = new Float32Array(16); /** Quanto a espada do capitão ferido já está na bainha: as mãos dele estão na ferida ou no amigo. */ private guardada = new Float32Array(0);
  /** Para onde dobra o cotovelo de quem está deitado de costas ou de lado: para fora do corpo; o do braço que ficou por baixo não cabe ali e vem para a frente do peito. */
  private deCostas(sd: number, X: V3, Y: V3, Z: V3): V3 {
    const b = clamp(-X[1] * sd * 1.25, 0, 1), f = 0.9 - 0.7 * b, g = 0.3 + 1.1 * b; return [X[0] * sd * f - Y[0] * 0.4 + Z[0] * g, X[1] * sd * f - Y[1] * 0.4 + Z[1] * g, X[2] * sd * f - Y[2] * 0.4 + Z[2] * g];
  }
  /** Pose-alvo conforme o que a simulação diz que ele está fazendo. */
  private gesto(s: Soldier, ph: number) {
    const t = this.tgt, sn = Math.sin(ph), cs = Math.cos(ph), T = this.sim.t + s.seed * 50;
    const set = (py: number, pz: number, lean: number, tw: number, lfz: number, lfy: number, rfz: number, rfy: number) => { t[0] = py; t[1] = pz; t[2] = lean; t[3] = tw; t[4] = lfz; t[5] = lfy; t[6] = rfz; t[7] = rfy; };
    const gun = (x: number, y: number, z: number, p: number, w: number, left = true, right = true) => {
      t[14] = x; t[15] = y; t[16] = z; t[17] = p; t[18] = w; const cp = Math.cos(p), fx = Math.sin(w) * cp, fy = Math.sin(p), fz = Math.cos(w) * cp;
      if (right) { t[11] = x; t[12] = y - 0.02; t[13] = z; } if (left) { t[8] = x + fx * 0.34; t[9] = y + fy * 0.34 - 0.02; t[10] = z + fz * 0.34; }
    };
    const lh = (x: number, y: number, z: number) => { t[8] = x; t[9] = y; t[10] = z; }, rh = (x: number, y: number, z: number) => { t[11] = x; t[12] = y; t[13] = z; };
    if (s.st === "evac" || (s.st === "down" && s.lift > 0.05)) { // deitado na padiola ou na esteira
      const br = Math.sin(T * 1.5) * 0.02, f = Math.max(0, Math.sin(T * 0.35 + s.seed * 9) - 0.7); set(0.13, 0, -1.5 + br, f * 0.5, 0.82, 0.07, 0.8 - f * 0.9, 0.07 + f * 0.9); lh(-0.07, 0.27 + br, -0.16); rh(s.seed < 0.5 ? 0.06 : 0.33, s.seed < 0.5 ? 0.26 + br : 0.06, s.seed < 0.5 ? -0.12 : 0.05); gun(0.5, 0.03, 0.1, 0, 0.05, false, false); return;
    }
    if (caido(s) && this.re?.ligado && this.onde.length) { // no chão, cada um à sua maneira (no construtor ainda não se sabe se está ligado)
      const R = (c: number) => sorte(s.name, c, vez(s)), V = this.sim.t, I = s.stab ? 0.35 : 1, ar = Math.sin((V * 6.283) / (3.2 + 2.3 * R(70)) + R(71) * 6.283) * 0.012, onda = (c: number) => Math.sin((V * 6.283) / (2.6 + 3 * R(c)) + R(c + 1) * 6.283), aos = (c: number) => Math.max(0, onda(c)) * I;
      if (s.anda === 1 && s.pose === 2 && R(61) < 0.5) { set(0.52, -0.02, 0.85 + ar * 2, onda(72) * 0.04, -0.33, 0.05, -0.3, 0.05); lh(0, 0.57, 0.25); rh(0.18, 0.36, 0.3); gun(0.62, 0.04, 0.1, 0, 0.3, false, false); return; } // junta forças para se levantar: encolhido de joelhos, a mão na ferida
      if (!s.crawl) {
        if (s.seed < 0.33) { // de costas, uma perna mais dobrada que a outra; a mão na ferida, ou as duas
          const w = onda(72) * I, a = aos(74), b = aos(76); set(0.13, 0, -1.46 + ar, w * 0.2, 0.64 + 0.2 * R(78) - a * 0.12, 0.08 + a * 0.06, 0.62 + 0.22 * R(79) - b * 0.12, 0.08 + b * 0.06); lh(-0.04 + w * 0.03, 0.27 + ar, -0.2 + 0.08 * R(80)); if (R(81) < 0.5) rh(0.07 + w * 0.03, 0.28 + ar, -0.14); else rh(0.4 + 0.08 * R(82), 0.07, -0.06 + 0.12 * R(83));
        } else { // de lado, encolhido em volta da ferida; às vezes estende a mão pedindo ajuda
          const a = aos(74), b = aos(76), r = Math.max(0, Math.sin((V * 6.283) / (7 + 4 * R(83)) + R(84) * 6.283)) * I * (R(85) < 0.6 ? 1 : 0); set(0.2, 0, -1.4 + ar, 1.15 + onda(72) * 0.1 * I, 0.34 + 0.2 * R(78) + a * 0.12, 0.03, 0.42 + 0.18 * R(79) + b * 0.1, 0.03); lh(0.04, 0.26 + ar, -0.16); rh(0.14 + r * 0.1, 0.24 + r * 0.5, -0.22 - r * 0.2);
        }
        gun(0.62, 0.04, (s.seed - 0.5) * 0.8, 0, s.seed * 5, false, false); return;
      }
    }
    if (caido(s)) { // contorce-se; estancado o sangue, acalma
      const I = s.stab ? 0.35 : 1, w = Math.sin(T * 1.5), k = Math.max(0, Math.sin(T * 2.3)), j = Math.max(0, Math.sin(T * 0.9 + 1)), tr = Math.sin(T * 11) * 0.012 * I;
      if (s.crawl) { // de bruços: um braço se estica para onde vai, finca a mão e puxa; a perna oposta empurra
        const u = (((this.sim.t * CRAWL + s.seed * 40) / Math.PI) % 2 + 2) % 2, go = !s.helper && !(s.carrier && Math.hypot(s.carrier.a.x - s.x, s.carrier.a.z - s.z) < 7) && !(s.anda === 1 && s.v < 0.05); // quem toma fôlego para se levantar fica quieto, com o fuzil ao lado
        const arm = (q: number): [number, number] => !go ? [0.05, 0.98] : q < 1 ? [0.05, 1.05 - 0.2 * q] : [0.05 + 0.11 * Math.sin((q - 1) * Math.PI), 0.85 + 0.2 * (q - 1)], leg = (q: number) => !go ? -0.86 : q < 1 ? -0.7 - 0.16 * q : -0.86 + 0.16 * (q - 1);
        const [ly, lz] = arm(u), [ry, rz] = arm((u + 1) % 2), roll = go ? Math.sin(u * Math.PI) * 0.07 : 0; set(0.135, 0, 1.46, roll, leg((u + 1) % 2), 0.06, leg(u), 0.06); lh(-0.15, ly, lz); rh(0.15, ry, rz);
        if (go && !s.c.band) { { const moc = uni(s) === 0 && !(this.nova && /V\.P/.test(s.c.b.short)); gun(-0.03, moc ? 0.405 : 0.3, 0.15, moc ? 0.2 : 0.08, 0.42, false, false); } t[15] += roll * 0.3; return; } // o fuzil vai atravessado nas costas, por cima da mochila de quem a tem; quando alguém chega, volta ao chão
      } else if (s.seed < 0.33) { // de costas, rola de um lado para o outro com as mãos no ferimento
        set(0.13, 0, -1.46 + w * 0.07 * I + tr, w * 0.85 * I, 0.62 - k * 0.28 * I, 0.08 + k * 0.42 * I, 0.6 - j * 0.3 * I, 0.08 + j * 0.45 * I); lh(-0.04 + w * 0.12 * I, 0.27, -0.2); rh(0.07 + w * 0.12 * I, 0.28, -0.14);
      } else { // encolhido de lado, chuta e estende a mão pedindo ajuda
        const r = Math.max(0, Math.sin(T * 0.8)) * I; set(0.15, 0, -1.4 + tr, 0.95 + w * 0.22 * I, 0.36 + k * 0.4 * I, 0.14, 0.3 + j * 0.2 * I, 0.22 + k * 0.1); lh(0.04, 0.26, -0.16); rh(0.14 + r * 0.1, 0.24 + r * 0.55, -0.22 - r * 0.2 + tr * 3);
      }
      gun(0.62, 0.04, (s.seed - 0.5) * 0.8, 0, s.seed * 5, false, false); return;
    }
    if (s.act === "sleep" && s.st === "ok" && s.off?.h !== undefined && s.off.h >= 0) { // dorme sentado, encostado na parede da vala: três jeitos, cabeça caindo devagar
      const b = Math.sin(T * 1.05) * 0.02, nod = Math.max(0, Math.sin(T * 0.17 + s.seed * 9)) ** 6 * 0.12, v = (s.seed * 13) % 1; gun(0.4, 0.4, -0.05, 1.42, 0.15, false, false);
      if (v < 0.4) { set(0.13, -0.1, -0.2 + b * 0.5 + nod, (v - 0.2) * 0.8, 0.72, 0, 0.62, 0); lh(0.08, 0.36 + b, 0.13); rh(-0.06, 0.32 + b, 0.15); } // pernas esticadas, braços cruzados
      else if (v < 0.75) { set(0.13, -0.08, 0.42 + b + nod, 0, 0.36, 0, 0.32, 0); lh(0.09, 0.5 + b, 0.36); rh(-0.09, 0.47 + b, 0.38); } // abraçado aos joelhos
      else { set(0.13, -0.1, -0.05 + b, 0.55, 0.4, 0, 0.74, 0); lh(-0.2, 0.42, 0.2); rh(0.24, 0.06, 0.12); } // tombado de lado, um joelho em pé
      return;
    }
    if (this.sim.mente.oficios.tocando(s)) { // na roda, com o instrumento; o fuzil fica encostado ao lado
      const h = s.off?.h ?? 0, B = this.toque(T, s) * Math.PI, w = Math.sin(B); gun(h > 0.2 ? 0.4 : 0.45, 0.4, h > 0.2 ? 0.3 : -0.05, 1.42, 0.2, false, false); if (h > 0.2) set(h + 0.1, -0.04, 0.1 + Math.abs(w) * 0.02, w * 0.06, 0.42, 0, 0.34, 0); else set(0.13, -0.1, 0.12 + Math.abs(w) * 0.02, w * 0.06, 0.4, 0, 0.5, 0);
      const y = t[0]; if (s.side) { lh(0.17, y + 0.645, 0.21); rh(0.33, y + 0.645, 0.22); } else { const q = Math.sin(B * 4) * 0.012; lh(-0.18 + q, y + 0.28, 0.3); rh(0.0, y + 0.345 + Math.abs(w) * 0.12, 0.36); } return;
    }
    if (s.act === "sit" && s.st === "ok") { // convívio: conversa, joga, bebe, esquenta as mãos
      if (s.off?.k === "canto") return this.noCanto(s, s.off, T, set, gun, lh, rh);
      const h = s.off?.h ?? 0, k = s.off?.item?.k, b = Math.sin(T * 1.3) * 0.008, g = Math.sin(T * 0.7) * Math.sin(T * 0.23 + s.seed * 9), talk = Math.max(0, g) * (0.5 + 0.5 * Math.sin(T * 4.3)) * (1 - this.soc[s.id * NS + 6]); gun(h > 0.2 ? 0.4 : 0.45, 0.4, h > 0.2 ? 0.3 : -0.05, 1.42, 0.2, false, false);
      if (h > 0.2) set(h + 0.1 + b, -0.04, 0.12 + Math.sin(T * 0.4) * 0.05, Math.sin(T * 0.31) * 0.12, 0.42, 0, 0.34, 0); else set(0.13 + b, -0.1, 0.14 + Math.sin(T * 0.4) * 0.05, Math.sin(T * 0.31) * 0.14, 0.4, 0, 0.5, 0); const y = t[0];
      if (k === "mesa") { const q = (T * 0.22) % 1, u = q < 0.12 ? q / 0.12 : q < 0.24 ? (0.24 - q) / 0.12 : 0; lh(-0.13, y + 0.34, 0.3); rh(0.1 - u * 0.05, y + 0.34 + u * 0.12, 0.32 + u * 0.24); } // cartas: puxa uma e joga na mesa
      else if ((k === "fogueira" || (k === "banco" && s.off?.item?.com?.tipo === "descanso")) && s.seed < 0.5) { lh(-0.12, y + 0.36 + talk * 0.1, 0.5); rh(0.12, y + 0.36 + b, 0.5); } // mãos para o fogo
      else if ((s.seed * 7) % 1 < 0.4) { const q = (T * 0.12) % 1, u = q < 0.12 ? q / 0.12 : q < 0.24 ? 1 : q < 0.34 ? (0.34 - q) / 0.1 : 0; lh(-0.16, y + 0.26, 0.26); rh(0.18 - u * 0.12, y + 0.28 + u * 0.36, 0.3 - u * 0.1); } // caneca à boca
      else { lh(-0.17, y + 0.26 + talk * 0.18, 0.28 + talk * 0.12); rh(0.17 + talk * 0.12, y + 0.26 + talk * 0.34, 0.28 + talk * 0.14); } // conversa com as mãos
      return;
    }
    if (s.act === "sleep" && s.st === "ok") { // dorme de costas ou de bruços, respirando devagar
      const b = Math.sin(T * 1.1) * 0.025, v = (s.seed * 13) % 1; if (s.seed < 0.35) { set(0.12, 0, 1.49 - b * 0.4, (v - 0.5) * 0.3, -0.82, 0.06, -0.74, 0.06); lh(-0.2, 0.08, 0.62); rh(0.2, 0.08, 0.66); } else { set(0.13, 0, -1.5 + b * 0.5, (v - 0.5) * 0.3, 0.84, 0.06, 0.8 - v * 0.2, 0.06 + v * 0.16); lh(-0.1, 0.3 + b, -0.2); rh(v < 0.5 ? 0.1 : 0.42, v < 0.5 ? 0.3 + b : 0.06, -0.16); }
      const c = this.cabeceira?.(s.x, s.z) ?? null; if (c !== null) { // na tarimba, de costas ou de bruços, a cabeça fica na trouxa; cama estreita: pernas esticadas e braços junto do corpo
        if ((s.seed < 0.35 ? 1 : -1) * Math.cos(s.face - c) < 0) t[19] = Math.PI; if (s.seed < 0.35) { set(0.12, 0, 1.49 - b * 0.4, 0, -0.9, 0.05, -0.88, 0.05); lh(-0.24, 0.07, 0.02); rh(0.24, 0.07, 0.04); } else { set(0.13, 0, -1.5 + b * 0.5, 0, 0.9, 0.05, 0.89 - v * 0.03, 0.05 + v * 0.05); lh(-0.09, 0.29 + b, -0.2); if (v < 0.5) rh(0.09, 0.3 + b, -0.16); else rh(0.25, 0.07, -0.02); }
      }
      gun(c === null ? 0.55 : 0.41, 0.04, c === null || s.seed < 0.35 ? -0.1 : -0.5, 0, 0.05, false, false); return;
    }
    if (s.act === "eat" && s.st === "ok") { // agachado, prato numa mão, colher na outra
      const q = (T * 0.45) % 1, u = q < 0.25 ? q / 0.25 : q < 0.45 ? 1 : q < 0.7 ? (0.7 - q) / 0.25 : 0; set(0.46, -0.02, 0.3, 0, 0.32, 0, -0.34, 0.07); gun(0.5, 0.05, 0.05, 0, 0.2, false, false); lh(-0.12, 0.62, 0.36); rh(0.12 - u * 0.1, 0.66 + u * 0.32, 0.34 - u * 0.08); return;
    }
    if (s.act === "cook") { const a = T * 2.2; set(0.86, 0, 0.3, Math.sin(a) * 0.08, 0.16, 0, -0.18, 0); gun(0, -2, 0, 0, 0, false, false); lh(-0.24, 0.92, 0.22); rh(0.1 + Math.cos(a) * 0.12, 1.12, 0.46 + Math.sin(a) * 0.12); return; }
    if (s.st === "sur") { // sem armas: anda com as mãos na cabeça e, no cercado, fica sentado
      gun(0, -2, 0, 0, 0, false, false); if (s.act === "rest") { set(0.13, -0.12, -0.08 + Math.sin(T * 1.3) * 0.01, 0, 0.42, 0, 0.6, 0); lh(-0.14, 0.42, 0.34); rh(0.14, 0.42, 0.34); return; }
      const st = clamp(s.v * 0.17, 0.12, 0.42), go = s.v > 0.2; if (go) set(0.86 + Math.abs(cs) * 0.03, 0, 0.12, sn * 0.04, sn * st, Math.max(0, cs) * 0.12, -sn * st, Math.max(0, -cs) * 0.12); else set(0.9, 0, 0.04, 0, 0.06, 0, -0.06, 0); lh(-0.13, 1.62, 0.03); rh(0.13, 1.62, 0.03); return;
    }
    if (s.act === "build" && s.st === "ok" && s.off?.k === "canto" && !martela(s.off)) return this.noCanto(s, s.off, T, set, gun, lh, rh);
    if (s.act === "build" && s.st === "ok") { // martela: ergue devagar, bate rápido, e de vez em quando ajeita a peça
      const q = (T * 1.7 + s.seed * 7) % 1, up = q < 0.62 ? q / 0.62 : 1 - (q - 0.62) / 0.38, fit = (T * 0.23 + s.seed) % 1 > 0.78; set(0.5, 0, fit ? 0.75 : 0.5 + (1 - up) * 0.18, 0, 0.26, 0, -0.32, 0.05); gun(0.5, 0.05, 0.05, 0, 0.2, false, false); lh(-0.14, 0.34, 0.5); if (fit) rh(0.14, 0.36 + Math.sin(T * 6) * 0.03, 0.5); else rh(0.16, 0.4 + up * 0.55, 0.52 - up * 0.2); return;
    }
    if (s.act === "take" && s.st === "ok") { const k = Math.sin(T * 5) * 0.07; set(0.44, 0, 0.7, 0, 0.22, 0, -0.34, 0.07); gun(0.5, 0.05, 0.05, 0, 0.2, false, false); lh(-0.12, 0.3 + k, 0.52); rh(0.12, 0.3 - k, 0.52); return; }
    if (s.act === "rest" && s.st === "ok") { // sentado no fundo da vala, de costas para o parapeito
      const b = Math.sin(T * 1.3) * 0.008; set(0.13 + b, -0.12, s.mood === 1 ? 0.5 : -0.16, 0, 0.42, 0, s.mood === 1 ? 0.38 : 0.6, 0); gun(0.42, 0.42, -0.02, 1.4, 0.2, false, false);
      if (s.mood === 0) { const q = (T * 0.16) % 1, up = q < 0.1 ? q / 0.1 : q < 0.3 ? 1 : q < 0.4 ? (0.4 - q) / 0.1 : 0; lh(-0.16, 0.42, 0.26); rh(0.18 - up * 0.13, 0.42 + up * 0.36, 0.3 - up * 0.1); } // leva o cigarro à boca
      else if (s.mood === 1) { const j = Math.sin(T * 13) * 0.006, rk = Math.sin(T * 0.9) * 0.06; t[2] += rk; lh(-0.1 + j, 0.72 + b, 0.26); rh(0.1 + j, 0.7 + b, 0.26); } // cabeça entre as mãos, balança e treme
      else { t[2] = -0.24; lh(-0.08, 0.3 + b, 0.16); rh(0.08, 0.28 + b, 0.18); } // cochila
      return;
    }
    if (s.up) { // montado: quadril na sela, pés nos estribos, lança na mão direita
      const f = s.v > 4.6, chg = s.c.order.k === "charge" && s.v > 3, lean = chg ? 0.12 : 0.03; set(1.31, 0, lean, 0, 0.1, 0.62, 0.1, 0.62); const y = 1.31;
      if (s.act === "melee" || (s.foe && s.meleeT > 0.35)) { const q = clamp(1 - s.meleeT / 0.9, 0, 1), th = Math.sin(q * Math.PI); t[2] = 0.3 + th * 0.2; t[3] = -0.3; if (s.rank === 1) gun(0.34, y + 0.75 - th * 0.35, 0.2 + th * 0.35, 1.1 - th * 1.5, 0.1, false); else gun(0.34, y + 0.5, 0.05 + th * 0.5, -0.32, 0.12, false); }
      else if (chg) { if (s.rank === 1) gun(0.3, y + 0.75, 0.4, 0.35, 0, false); else gun(0.3, y + 0.24, 0.27, -0.07, -0.03, false); }
      else if (s.rank === 1) gun(0.3, y + 0.16, 0.2, 1.3, 0.1, false); else gun(0.44, y + 0.12, 0.12, 1.5 - (f ? 0.22 : 0), 0.1, false);
      lh(-0.05, y + 0.17, 0.34); return;
    }
    if (s.c.band && !s.foe) { this.play(s, sn, cs, T, set, gun, lh, rh); return; }
    if (s.gunner || (s.gun && s.st === "ok")) {
      const st = clamp(s.v * 0.17, 0.12, 0.5), go = s.v > 0.25, b = Math.sin(T * 1.6) * 0.006; gun(0, -2, 0, 0, 0, false, false); if (this.servente(s, ph, set, lh, rh, sn, cs, T)) return;
      if (s.act === "ears") { const k = Math.sin(T * 1.7) * 0.006; if (go) this.anda(s, ph, 0.86, 0.16); else set(0.8 + k, 0, 0.27, 0, 0.17, 0, -0.15, 0); this.jeito[2] = s.gun?.vara.de === s ? 0 : 1; this.jeito[3] = 1; lh(-0.21, 1.4, 0.12); rh(0.21, 1.4, 0.12); return; } // tapa os ouvidos, de joelhos dobrados
      if (go && s.v < 2.2) { const w = clamp(s.v * 0.13, 0.05, 0.2); this.anda(s, ph, 0.885, 0.045); lh(-0.25, 0.83 + Math.max(0, -sn) * 0.03, 0.05 - sn * w); rh(0.25, 0.83 + Math.max(0, sn) * 0.03, 0.05 + sn * w); return; }
      if (go) { set(0.86 + Math.abs(cs) * 0.03, 0, 0.2, sn * 0.05, sn * st, Math.max(0, cs) * 0.12, -sn * st, Math.max(0, -cs) * 0.12); lh(-0.27, 0.9, -sn * 0.22 + 0.05); rh(0.27, 0.9, sn * 0.22 + 0.05); return; }
      if (s.act === "ram") { const k = Math.sin(T * 2.2) * 0.5 + 0.5; set(0.84, 0, 0.12 + k * 0.3, 0.3 - k * 0.5, 0.3, 0, -0.26, 0); lh(-0.1, 1.05, 0.3 + k * 0.3); rh(0.12, 1.07, 0.16 + k * 0.32); return; } // soca a carga
      if (s.act === "lay") { set(0.47, -0.02, 0.28, 0, 0.32, 0, -0.34, 0.07); lh(-0.1, 0.78, 0.42); rh(0.12, 0.7 + b, 0.44); return; } // pontaria, de joelho atrás da culatra
      if (s.act === "cower") { if (s.pose) set(0.47, -0.02, 0.4, 0, 0.32, 0, -0.34, 0.07); else set(0.84, 0, 0.28, 0, 0.16, 0, -0.14, 0); const y = t[0] + 0.62; this.jeito[2] = this.jeito[3] = 1; lh(-0.16, y, 0.2); rh(0.16, y, 0.2); return; } // tapa os ouvidos
      if (s.act === "hold") { set(0.89 + b, 0, 0.04, 0, 0.1, 0, -0.08, 0); if (s.gun && s.gun.crew[0] !== s) { lh(-0.12, 1.02, 0.3); rh(0.12, 1.04, 0.3); } else { lh(-0.3, 1.06, 0.22); rh(0.25, 0.84, 0.05); } return; } // espera com o soquete em pé, ou de mãos prontas
      if (s.pose) { set(0.47, -0.02, 0.2, 0, 0.32, 0, -0.34, 0.07); lh(-0.22, 0.5, 0.3); rh(0.22, 0.5, 0.3); return; } { const w = Math.sin(T * 0.37); set(0.895 + b, 0, 0.02, w * 0.05, 0.06, 0, -0.05, 0); this.jeito[0] = w * 0.03; this.jeito[1] = -w * 0.025; lh(-0.25, 0.83, 0.05); rh(0.25, 0.83, 0.04); } return; // parado, passa o peso de uma perna à outra
    }
    if (s.porter && (s.act === "lid" || s.act === "take")) { const b = this.sim.supply[s.side].crew.find((p) => p.s === s)?.box as Chest | null | undefined; if (b?.by && Math.hypot(b.x - s.x, b.z - s.z) < 2) { gun(0, -2, 0, 0, 0, false, false); if (s.act === "lid") this.abre(s, b, set, lh, rh); else this.tira(s, b, set, lh, rh, T); return; } }
    if (s.porter) {
      const st = clamp(s.v * 0.17, 0.12, 0.5), go = s.v > 0.25, h = s.act === "haul";
      if (go) set((h ? 0.84 : 0.86) + Math.abs(cs) * 0.03, 0, h ? -0.04 : 0.16, sn * 0.05, sn * st, Math.max(0, cs) * 0.12, -sn * st, Math.max(0, -cs) * 0.12); else set(0.9 + Math.sin(T * 1.6) * 0.006, 0, 0.02, 0, 0.06, 0, -0.06, 0);
      if (s.low || s.pose === 1) { if (go) { t[0] = 0.66; t[2] = 0.62; } else set(0.47, -0.02, 0.15, 0, 0.32, 0, -0.34, 0.07); gun(0, -2, 0, 0, 0, false, false); if (h) { gun(0, 0.72, 0.5, 0, 0, false, false); lh(-0.26, 0.62, 0.48); rh(0.26, 0.62, 0.48); } else { lh(-0.22, 0.5, 0.34); rh(0.22, 0.5, 0.34); } return; } // agachado na vala
      if (go && s.v < 2.6) this.anda(s, ph, 0.885, h ? -0.12 : 0.05);
      if (h) { const y = t[0] - 0.87; gun(0, 1.06 + y, 0.36, 0, 0, false, false); lh(-0.26, 0.96 + y, 0.34); rh(0.26, 0.96 + y, 0.34); } else { gun(0, -2, 0, 0, 0, false, false); lh(-0.26, 0.82, go ? -sn * 0.22 : 0.03); rh(0.26, 0.82, go ? sn * 0.22 : 0.03); }
      return;
    }
    if (s.medic) {
      if (s.act === "cower" || (s.pose === 2 && s.v < 0.1)) { // deitado ou encolhido, com as mãos na cabeça
        if (s.pose === 2) set(0.13, 0, 1.5, 0, -0.8, 0.06, -0.8, 0.06); else set(0.47, -0.02, 0.45, 0, 0.32, 0, -0.34, 0.07); gun(0, -2, 0, 0, 0, false, false); if (s.pose === 2) { lh(-0.1, 0.24, 0.62); rh(0.1, 0.24, 0.62); } else { lh(-0.15, t[0] + 0.55, 0.3); rh(0.15, t[0] + 0.55, 0.3); } return;
      }
      if (s.low && s.act !== "treat" && s.act !== "carry") { const w = clamp(s.v * 0.17, 0.12, 0.5); set(0.68, 0, 0.6, 0, sn * w, Math.max(0, cs) * 0.12, -sn * w, Math.max(0, -cs) * 0.12); gun(0, -2, 0, 0, 0, false, false); lh(-0.27, 0.5, 0.25); rh(0.27, 0.5, 0.25); return; } // corre curvado
      const st = clamp(s.v * 0.17, 0.12, 0.5), go = s.v > 0.25, c = s.act === "carry", lead = s.c.men.indexOf(s) % 2 === 0, hz = c || go ? (lead ? -0.16 : 0.2) : 0.06, hy = c ? 0.68 : 0.72;
      if (s.act === "treat") { const k = Math.sin(T * 3.4) * 0.06; set(0.42, 0, 0.62, 0, 0.2, 0, -0.36, 0.07); gun(0, -2, 0, 0, 0, false, false); lh(-0.12 + k, 0.28, 0.55); rh(0.12, 0.3 + k, 0.52); return; }
      if (go) set((c ? 0.86 : 0.85) + Math.abs(cs) * 0.03, 0, c ? 0.12 : 0.2, 0, sn * st, Math.max(0, cs) * 0.14, -sn * st, Math.max(0, -cs) * 0.14); else set(0.9, 0, 0.02, 0, 0.05, 0, -0.05, 0);
      gun(0, -2, 0, 0, 0, false, false); lh(-0.29, hy, hz); rh(0.29, hy, hz); return;
    }
    if (s.act === "finish") { const q = clamp(1 - (s.workT - 0.45) / 0.75, 0, 1), th = q > 0.7 ? (q - 0.7) / 0.3 : -q * 0.4; set(0.86, 0, 0.2 + Math.max(0, th) * 0.35, 0, 0.3, 0, -0.26, 0); gun(0.06, 1.25 - Math.max(0, th) * 0.35 - Math.min(0, th) * 0.3, 0.18 + Math.max(0, th) * 0.15, -1.05, 0); return; }
    if (s.act === "bag" && s.st === "ok") { // apanha o saco, ergue e assenta no parapeito
      const q = (T * 0.42) % 1, up = q < 0.4 ? 0 : q < 0.6 ? (q - 0.4) / 0.2 : q < 0.8 ? 1 : 1 - (q - 0.8) / 0.2; set(0.66 + up * 0.2, 0, 0.85 - up * 0.6, 0, 0.18, 0, -0.16, 0);
      const y = 0.32 + up * 0.78, z = 0.42 + up * 0.14; t[14] = 0; t[15] = y; t[16] = z; t[17] = 0; t[18] = 0; lh(-0.2, y - 0.03, z); rh(0.2, y - 0.03, z); return;
    }
    const mv = s.v > 0.25, run = s.v > 2.5, charge = s.c.order.k === "charge" || !!s.foe;
    if (s.act === "melee") {
      const k = s.meleeT < 0.35 ? 1 - s.meleeT / 0.35 : Math.max(0, 1 - (1.2 - s.meleeT) * -4), th = Math.max(0, Math.sin(clamp(k, 0, 1) * Math.PI)) * 0.5;
      set(0.82, 0.02 + th * 0.2, 0.22 + th * 0.35, 0.3, 0.36, 0, -0.34, 0.02); gun(0.24, 1.02 + th * 0.12, 0.14 + th * 0.73, 0.05, -0.3); return;
    }
    if (s.pose === 2) {
      set(0.13, 0, 1.36, 0, -0.8, 0.06, -0.8, 0.06);
      if (mv && s.act !== "cower") { // rasteja: o antebraço vai à frente com a perna do outro lado, que se dobra para fora; o fuzil vai na mão direita, rente ao chão
        const a = Math.sin(ph * 1.6), b = Math.cos(ph * 1.6); set(0.15, 0, 1.38, a * 0.09, -0.68 + a * 0.15, 0.06, -0.68 - a * 0.15, 0.06); gun(0.24, 0.1 + Math.max(0, -b) * 0.05, 0.72 + a * 0.13, 0.05, -0.18, false); lh(-0.2, 0.06 + Math.max(0, b) * 0.07, 0.8 - a * 0.15); return;
      }
      if (s.act === "cower") { gun(0.28, 0.08, 0.5, 0, 0.1, false, false); t[2] = 1.5; lh(-0.1, 0.24, 0.62); rh(0.1, 0.24, 0.62); }
      else if (s.act === "load") { t[2] = 1.2; gun(-0.3, 0.14, 0.52, 0.14, 0.22, true, false); rh(-0.08, 0.28, 0.86 + Math.sin(T * 3.6) * 0.07); } // de lado, a arma ao longo do corpo
      else { t[2] = 1.25; const mira = this.re.pe.mira(s); this.mira(0.45, 0.14, 0.03, 0.02, mira && !this.re.ligado ? Math.max(0, 1 - (this.sim.t - s.fireT) * 4) * 0.1 : 0, mira ? 0.2 : 0); }
      return;
    }
    if (mv) {
      const st = clamp(s.v * 0.17, 0.12, 0.52), up = run ? 0.22 : 0.1;
      const f = (a: number, b: number): [number, number] => [a * st, Math.max(0, b) * up];
      const [lz, ly] = f(sn, cs), [rz, ry] = f(-sn, -cs); set((run ? 0.83 : 0.89) + Math.abs(cs) * 0.035, 0, run ? 0.3 : 0.06, sn * 0.12, lz, ly, rz, ry); const baixo = charge || s.up ? 0 : clamp((s.sup - 0.25) / 0.45, 0, 1); /* sob fogo, avança encurvado */ if (baixo && !(s.low && s.pose === 1)) { t[0] -= 0.07 * baixo; t[2] += 0.32 * baixo; }
      if (s.low && s.pose === 1) { set(0.66 + Math.abs(cs) * 0.03, 0, 0.62, sn * 0.08, lz * 0.9, ly, rz * 0.9, ry); gun(0.27, 0.66, 0.2, 0.12, -0.3); return; } // curvado, abaixo do parapeito
      if (s.act === "drag") { set(0.74 + Math.abs(cs) * 0.02, 0, 0.75, 0, sn * 0.2, Math.max(0, cs) * 0.06, -sn * 0.2, Math.max(0, -cs) * 0.06); gun(0.05, 1, -0.22, 1.1, 0.5, false, false); lh(-0.16, 0.38, 0.5); rh(0.16, 0.38, 0.5); return; }
      if (s.st === "rout") { gun(0.3, 0.85 + sn * 0.05, 0.1, 0.2, 0, false); lh(-0.3, 1 + sn * 0.1, 0.2 - sn * 0.25); return; }
      if (charge) { gun(0.25, 1.0 + cs * 0.02, 0.18, 0.06, -0.3); t[2] = 0.36; t[3] += 0.22; return; }
      if (run || s.c.cd < 140 || baixo > 0.3) { gun(0.16, 0.95 + Math.abs(cs) * 0.03 - 0.13 * baixo, 0.2 + 0.12 * baixo, 0.75 - 0.4 * baixo, -0.75); if (!run) t[2] = 0.28 + 0.3 * baixo; return; }
      gun(0.19, 0.98, 0.2, 1.95, 0.05, false); lh(-0.26, 0.82, 0.05 - sn * 0.2); return;
    }
    const kneel = s.pose === 1, tr = s.target, dy = tr ? clamp(Math.atan2(this.sim.ter.at(tr.x, tr.z) - this.sim.ter.at(s.x, s.z), Math.hypot(tr.x - s.x, tr.z - s.z)), -0.5, 0.5) : 0;
    const b = Math.sin(T * 1.6) * 0.006;
    if (kneel) set(0.47, -0.02, 0.12, 0, 0.32, 0, -0.34, 0.07); else set(0.9 + b, 0, 0.02, 0, 0.06, 0, -0.06, 0);
    const base = t[0];
    if (this.re.pe.mira(s)) { const rec = this.re.ligado ? 0 : Math.max(0, 1 - (this.sim.t - s.fireT) * 4) * 0.1; /* o coice agora é das molas */ if (kneel) t[2] = 0.16; else set(0.87, 0, 0.1, 0, 0.2, 0, -0.2, 0); this.mira(0.75, 0.13, 0.085, this.re.pe.alca(s, dy) + 0.01, rec, 0.36); if (s.rank === 1) lh(-0.25, base - 0.07, 0.06); /* a espada aponta com uma mão só */ }
    else if (s.act === "load" && s.rank === 1) { gun(0.25, base + 0.13, 0.2, 1.25, 0.1, false); lh(-0.25, base - 0.07, 0.05); } // o capitão espera de espada ao ombro
    else if (s.act === "load") { // coronha no chão, uma mão no cano e a outra soca a carga pela boca
      const k = Math.sin(T * 3.4); if (kneel) { t[3] = -0.3; gun(-0.24, 0.37, 0.05, 1.1, 0.3, false, false); } else { set(0.87, 0, 0.05 + k * 0.012, -0.12, 0.16, 0, -0.14, 0); t[19] = 0.35; gun(-0.03, 0.42, 0.34, 1.5, 0, false, false); }
      const cp = Math.cos(t[17]), fx = Math.sin(t[18]) * cp, fy = Math.sin(t[17]), fz = Math.cos(t[18]) * cp, a = kneel ? 0.62 : 0.6, b = (kneel ? 0.93 : 1.08) + k * (kneel ? 0.06 : 0.09); lh(t[14] + fx * a, t[15] + fy * a, t[16] + fz * a); rh(t[14] + fx * b + 0.045, t[15] + fy * b, t[16] + fz * b + 0.02);
    }
    else if (s.act === "dig") { const k = Math.sin(T * 2.6); set(0.8, 0, 0.45 + k * 0.28, k * 0.35, 0.24, 0, -0.22, 0); gun(0.12 - k * 0.05, 0.82 + k * 0.1, 0.3, -0.75 + k * 0.4, -0.25 + k * 0.5); }
    else if (s.act === "treat") { const k = Math.sin(T * 3) * 0.05; set(0.42, 0, 0.6, 0, 0.2, 0, -0.36, 0.07); gun(0.45, 0.05, 0.1, 0, 0.2, false, false); lh(-0.1 + k, 0.3, 0.52); rh(0.1, 0.3 + k, 0.5); }
    else if (s.c.cd < 200) { gun(0.14, base + 0.2, 0.18, 0.6, -0.5); }
    else if (kneel) { gun(0.3, 0.415, 0.2, 1.5, -0.1, false, false); rh(0.29, 0.68, 0.22); lh(-0.13, 0.57 + b, 0.31); } // coronha no chão; a mão livre descansa no joelho erguido
    else { gun(0.29, 0.415, 0.12, 1.53, 0, false, false); rh(0.28, 0.84, 0.14); lh(-0.25, 0.8, 0.04); } // descansar arma
  }

  /** Batida da música da roda, no mesmo compasso do som. */
  private toque(T: number, s: Soldier) { return (T * RODA.bpm) / 60 + (s.side ? 0.5 : 0); }
  private vPan = new THREE.Vector3();
  /** Onde a concha mexe, visto pelo cozinheiro: na fogueira da trincheira ou no panelão mais perto da cozinha. */
  private panela(s: Soldier): V3 {
    const k = s.off?.k === "rancho" ? undefined : this.sim.camp[s.side].kitchens[s.kit]; if (!k) return [0, 0.56, 0.75];
    return this.aqui(s, this.vPan.set(k.x + (s.x > k.x ? 0.55 : -0.55), this.sim.ter.at(k.x, k.z) + 0.84, k.z));
  }
  /** No recanto da turma: sentado, lê, talha, bebe ou joga; de joelhos, ajeita, põe ou pega uma coisa, no chão ou em cima de outra, acende a vela ou reza. */
  private noCanto(s: Soldier, o: Off, T: number, set: (py: number, pz: number, lean: number, tw: number, lfz: number, lfy: number, rfz: number, rfy: number) => void, gun: (x: number, y: number, z: number, p: number, w: number, left?: boolean, right?: boolean) => void, lh: (x: number, y: number, z: number) => void, rh: (x: number, y: number, z: number) => void) {
    const b = Math.sin(T * 1.3) * 0.008, ss = (a: number, z: number) => { const u = clamp((o.t - a) / (z - a), 0, 1); return u * u * (3 - 2 * u); }, faz = o.faz;
    if (faz && SENTADO.has(faz)) {
      gun(0.45, 0.4, -0.05, 1.42, 0.2, false, false); const y = 0.13 + b;
      if (faz === "le") { set(y, -0.1, 0.2, 0, 0.38, 0, 0.52, 0); const q = Math.sin(T * 0.5) * 0.012; lh(-0.085, y + 0.33 + q, 0.31); rh(0.085, y + 0.33 + q, 0.31); }
      else if (faz === "talha") { const q = (T * 0.85) % 1, u = q < 0.55 ? q / 0.55 : 1 - (q - 0.55) / 0.45, para = (T * 0.09 + s.seed) % 1 > 0.8 ? 0 : 1; set(y, -0.1, 0.26, 0, 0.4, 0, 0.5, 0); lh(-0.06, y + 0.25 + (1 - para) * 0.08, 0.29); rh(0.05, y + 0.3 - u * 0.07 * para, 0.25 + u * 0.08 * para); } // de vez em quando para e olha o que fez
      else if (faz === "joga") { const q = (T * 0.085 + s.seed * 5) % 1, u = q < 0.1 ? q / 0.1 : q < 0.16 ? 1 : q < 0.28 ? (0.28 - q) / 0.12 : 0, e = u * u * (3 - 2 * u); set(y, -0.1, 0.16 + 0.2 * e, 0, 0.42, 0, 0.54, 0); lh(-0.1, y + 0.36, 0.3); rh(0.09 + 0.04 * e, y + 0.31 - 0.03 * e, 0.27 + 0.2 * e); } // olha a mão e, na sua vez, baixa uma carta
      else { const q = (T * 0.1) % 1, u = q < 0.14 ? q / 0.14 : q < 0.26 ? 1 : q < 0.4 ? (0.4 - q) / 0.14 : 0, e = u * u * (3 - 2 * u); set(y, -0.1, 0.1 - e * 0.05, 0, 0.42, 0, 0.55, 0); lh(-0.15, y + 0.24, 0.27); rh(0.15 - e * 0.12, y + 0.27 + e * 0.33, 0.31 - e * 0.1); }
      return;
    }
    gun(0.5, 0.05, 0.05, 0, 0.2, false, false); if (faz === "reza") { const c = ss(0, 1.6); set(0.48 + b, 0, 0.2 + 0.12 * c, 0, 0.24, 0, -0.32, 0.05); lh(-0.03 - 0.1 * (1 - c), 0.62 + 0.18 * c, 0.3); rh(0.03 + 0.1 * (1 - c), 0.62 + 0.18 * c, 0.3); return; }
    const e = o.trem, k = o.canto!, al = e ? lugarDe(k, e.a, e.b) : k, chao = this.sim.ter.at(s.x, s.z), Y = clamp((e?.h ? this.sim.ter.at(k.x, k.z) + e.h : this.sim.ter.at(al.x, al.z)) - chao + 0.1, 0.1, 0.75); // altura da mão quando solta
    const u = faz === "lembra" ? ss(0.6, 2.4) - ss(3, 4.6) : faz === "monta" ? 0.75 + 0.25 * Math.sin(T * 1.7) : ss(1, 2.5) - ss(3.4, 4.6), fundo = clamp((0.5 - Y) / 0.4, 0, 1); // vai com a coisa, solta e recolhe a mão; na lembrança, vai vazia e volta com ela
    set(0.48 - 0.1 * fundo * u, 0, 0.3 + (0.2 + 0.5 * fundo) * u, 0, 0.26, 0, -0.32, 0.05); const m = (a: number) => a + (Y - a) * u; if (faz === "monta") lh(-0.2, m(0.6), 0.3 + 0.18 * u); else if (faz === "acende") lh(-0.1 - 0.02 * u, m(0.6), 0.32 + 0.16 * u); else lh(-0.15, 0.5 - 0.12 * fundo * u, 0.3 + 0.08 * u); rh(faz === "monta" ? 0.2 : 0.08, m(0.64), 0.28 + 0.24 * u);
  }
  private mCoisa = new Float32Array(16); /** Desenha na mão a coisa do canto; quem a guarda é `CantosView`. */ segura?: (s: Soldier, f: "folha" | "aberto" | "faca" | "cepo" | "terco" | "leque" | Coisa, m: Float32Array, usa?: Coisa) => void;
  private coisa(s: Soldier, O: number, X: V3, Y: V3, Z: V3) {
    const k = this.segura && this.k > 0 && s.v < 0.25 ? this.sim.mente.canto.segura(s) : null; if (!k) return; this.leva[s.id] = 1; const Q = this.q, sd = this.destro(s) ? -1 : 1, d = sd > 0 ? 11 : 8, e = 19 - d, m = (n: number): V3 => [Q[O + n], Q[O + n + 1], Q[O + n + 2]], D = m(d), E = m(e), eixo = (a: number): [V3, V3] => [[0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]], faz = s.off!.faz;
    const poe = (f: Parameters<NonNullable<Soldiers["segura"]>>[1], o: V3, x: V3, y: V3, z: V3, usa?: Coisa) => { this.put(this.mCoisa, 0, o, x, y, z); this.segura!(s, f, this.mCoisa, usa); };
    if (faz === "le") { const [y, z] = eixo(-0.75), o: V3 = [(D[0] + E[0]) / 2, (D[1] + E[1]) / 2 + 0.05, (D[2] + E[2]) / 2 + 0.03]; if (k === "retrato") poe("retrato", [o[0], o[1] - 0.05, o[2]], X, y, z, k); else poe(k === "carta" ? "folha" : "aberto", o, X, y, z, k); }
    else if (faz === "talha") { poe("cepo", [E[0] + 0.02 * sd, E[1] + 0.05, E[2] + 0.03], X, Y, Z, k); poe("faca", [D[0], D[1] + 0.01, D[2] + 0.02], [0, 0, 1], [-sd * 0.92, 0.2, 0.33], [-0.33 * sd, 0, -0.92]); }
    else if (faz === "joga") { const [y, z] = eixo(-0.35); poe("leque", [E[0] + 0.01 * sd, E[1] + 0.03, E[2] + 0.02], X, y, z); }
    else if (faz === "reza") poe("terco", [(D[0] + E[0]) / 2, D[1] - 0.03, D[2] + 0.03], X, Y, Z, k);
    else if (faz === "mate") poe(k, [D[0] - 0.03 * sd, D[1] - 0.04, D[2] + 0.04], X, Y, Z, k);
    else poe(k, [D[0] - 0.04 * sd, D[1] - (PENDE.has(k) ? 0.34 : 0.05), D[2] + (PENDE.has(k) ? 0.09 : 0.05)], X, Y, Z);
  }
  /** O que o homem de ofício segura, desenhado a partir das mãos. */
  private ferramenta(s: Soldier, O: number, X: V3, Y: V3, Z: V3) {
    if (s.off?.k === "canto" && !martela(s.off)) return this.coisa(s, O, X, Y, Z);
    const Q = this.q, sd = this.destro(s) ? -1 : 1, d = sd > 0 ? 11 : 8, e = 19 - d, /* a pose foi escrita para a mão direita; em `destro` sai espelhada */ toca = this.sim.mente.oficios.tocando(s), k = s.st !== "ok" || s.lift > 0.05 || s.v > 0.25 ? -1 : s.act === "build" ? 0 : s.act === "cook" ? 1 : toca ? (s.side ? 3 : 2) : -1; if (k < 0 || this.nTool[k] >= TOOLS || this.k <= 0) return; this.leva[s.id] = 1;
    const n = this.nTool[k]++, m = k > 1 ? e : d, o: V3 = [Q[O + m], Q[O + m + 1], Q[O + m + 2]], eixo = (a: number): [V3, V3] => [[0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
    if (k === 0) { const [y, z] = eixo(-0.35 + 1.75 * clamp((o[1] - 0.4) / 0.5, 0, 1)); this.put(this.tools[0].a, n, o, X, y, z); } // no alto, a cabeça do martelo vai para trás
    else if (k === 1) { const P = this.panela(s), v: V3 = [P[0] - o[0], P[1] - o[1], P[2] - o[2]], l = Math.hypot(v[0], v[1], v[2]), z: V3 = [v[0] / l, v[1] / l, v[2] / l], h = Math.hypot(z[0], z[2]) || 1, x: V3 = [z[2] / h, 0, -z[0] / h]; this.put(this.tools[1].a, n, o, x, [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]], z); } // a mão gira, a ponta fica na panela
    else if (k === 2) { const [y, z] = eixo(0.35); this.put(this.tools[2].a, n, [o[0] + 0.1 * sd, o[1] + 0.03, o[2] + 0.07], X, y, z); }
    else this.put(this.tools[3].a, n, [o[0] - 0.17 * sd, o[1] + 0.02, o[2] - 0.03], [0, 0, -sd], Y, [sd, 0, 0]);
  }

  /** Músico: toca no compasso da trilha, ginga no lugar ou marcha tocando. */
  private play(s: Soldier, sn: number, cs: number, T: number, set: (py: number, pz: number, lean: number, tw: number, lfz: number, lfy: number, rfz: number, rfy: number) => void, gun: (x: number, y: number, z: number, p: number, w: number, left?: boolean, right?: boolean) => void, lh: (x: number, y: number, z: number) => void, rh: (x: number, y: number, z: number) => void) {
    const k = INSTR.indexOf(PLAYS[this.li[s.id] % PLAYS.length]), go = s.v > 0.25, st = clamp(s.v * 0.17, 0.12, 0.5), on = this.beat !== null && s.st === "ok" && !s.away && s.act !== "cower", B = (this.beat ?? 0) * Math.PI, sway = on ? Math.sin(B) : 0, low = s.pose === 1 && !go;
    if (low) set(0.47, -0.02, 0.4, 0, 0.32, 0, -0.34, 0.07);
    else if (go) set((s.v > 2.5 ? 0.84 : 0.88) + Math.abs(cs) * 0.03, 0, s.v > 2.5 ? 0.2 : 0.04, sway * 0.08, sn * st, Math.max(0, cs) * 0.12, -sn * st, Math.max(0, -cs) * 0.12);
    else set(0.885 + Math.abs(sway) * 0.02, 0, 0.02 + (on ? Math.cos(B * 2) * 0.03 : 0), sway * 0.2, 0.05 + Math.max(0, sway) * 0.1, Math.max(0, sway) * 0.09, 0.05 + Math.max(0, -sway) * 0.1, Math.max(0, -sway) * 0.09);
    const y = this.tgt[0], hit = (rate: number, ph = 0) => (on ? Math.abs(Math.cos(B * rate * 0.5 + ph)) : 0.15); // altura da baqueta: zero na batida
    if (k === 0) { if (!on) { gun(0.27, y - 0.05, 0.08, -0.9, 0, false); lh(-0.27, y - 0.06, 0.04); return; } const a = Math.sin(B), b = Math.sin(B * 2); gun(0.26 + a * 0.14, y + 0.48 + b * 0.16, 0.4, 0.5 + b * 0.3, -0.1 + a * 0.4, false); lh(-0.3 - a * 0.1, y + 0.4 - b * 0.14, 0.36); return; } // mestre, de batuta
    if (k === 1) { gun(0, y - 0.02, 0.42, 0.12, 0, false, false); const h = hit(1); rh(0.16, y + 0.27 + h * 0.3, 0.38); lh(-0.2, y + 0.26 + (on ? hit(1, 1.57) * 0.1 : 0), 0.36); return; }
    if (k === 2) { gun(-0.04, y + 0.1, 0.36, 0.18, 0, false, false); rh(0.14, y + 0.25 + hit(4) * 0.1, 0.22); lh(-0.18, y + 0.25 + hit(4, 1.57) * 0.1, 0.22); return; }
    if (k === 3) { const q = on ? Math.sin(B * 4) * 0.05 : 0; gun(-0.14 + q * 0.6, y + 0.36, 0.36, 0.35 + q, 0.2 + q * 3, false, false); lh(-0.22 + q * 0.6, y + 0.32, 0.28); rh(0.02, y + 0.42 + hit(2) * 0.14, 0.32); return; } // pandeiro
    if (k === 4) { gun(-0.14, y + 0.42, 0.34, 0.3, 0.2, false, false); lh(-0.18, y + 0.39, 0.29); rh(0.08, y + 0.48 + hit(4) * 0.1, 0.16); return; } // tamborim
    if (!on) { if (k === 6) { gun(-0.02, y + 0.22, 0.28, 0, 0, false, false); lh(-0.16, y + 0.1, 0.28); rh(0.14, y + 0.12, 0.28); } else { gun(0.22, y - 0.02, 0.12, -0.4, 0, false); lh(-0.26, y - 0.08, 0.04); } return; }
    const m = y + 0.665, up = Math.sin(B + s.seed * 2) * 0.05; // boca
    if (k === 5) { gun(0, m, 0.17, 0.08 + up * 1.6, sway * 0.12, false, false); lh(-0.03, m - 0.05, 0.36); rh(0.04, m - 0.03, 0.42); return; }
    if (k === 6) { gun(0.02, y + 0.4, 0.33, up, sway * 0.1, false, false); lh(-0.15, y + 0.2, 0.32); rh(0.12, y + 0.26, 0.36); return; }
    if (k === 7) { gun(0, m - 0.02, 0.15, -0.85 + up, sway * 0.1, false, false); lh(-0.03, m - 0.2, 0.31); rh(0.03, m - 0.34, 0.44); return; }
    gun(0, m, 0.16, 0, 1.45 + up, false, false); lh(0.2, m - 0.02, 0.21); rh(0.36, m - 0.02, 0.22);
  }

  /** Algo aconteceu em (x, z): quem está perto se encolhe (até `R` metros) e quem está um pouco além vira a cabeça para ver. */
  shock(x: number, z: number, R: number, p: number) {
    this.horses.assusta(x, z, R * 1.5, p);
    const T = this.sim.t;
    for (const s of this.sim.men) {
      if (s.st !== "ok" && s.st !== "rout" && s.st !== "sur") continue; const d = Math.hypot(s.x - x, s.z - z); if (d > R * 2.2 || d < 0.3) continue; const i = s.id;
      if (d < R) { const v = p * Math.pow(1 - d / R, 0.6) * (1.15 - s.brave * 0.3); if (!this.re.pe.susto(i, v, d)) this.jo[i] = Math.max(this.jo[i], v); }
      if (this.lT[i] < T || d < Math.hypot(s.x - this.lx[i], s.z - this.lz[i])) { if (this.lT[i] < T) this.lD[i] = this.re.ligado ? T + d / 340 + 0.08 + 0.34 * ((s.seed * 13.7 + T) % 1) : 0; /* cada um vira a cabeça na sua hora */ this.lx[i] = x; this.lz[i] = z; this.lT[i] = T + 1 + ((s.seed * 7 + T) % 1) * 1.5; }
    }
  }
  /** Camada por cima da pose: susto, medo, cansaço, ladeira, água, calor do fogo e para onde a cabeça olha. */
  private react(s: Soldier, i: number, dt: number, x: number, z: number, f: number, frozen: boolean) {
    const t = this.tgt, S = this.sim, T = S.t, W = T + s.seed * 50, ter = S.ter, mix = (k: number, v: number, w: number) => { t[k] += (v - t[k]) * w; };
    if (!frozen) this.jo[i] = Math.max(0, this.jo[i] - dt * 1.25, this.re.quem[i] & 4 ? this.re.pe.assusta(i) : 0);
    const ok = (s.st === "ok" || s.st === "rout") && !s.up && s.lift < 0.05 && t[0] > 0.4 && Math.abs(t[2]) < 1.05 && s.act !== "cook" && s.act !== "melee";
    const free = s.gunner || s.medic || s.porter || !!s.gun, aim = this.re.pe.mira(s), go = s.v > 0.25; let a = 0, fast = false;
    if (ok) {
      const j = this.jo[i];
      if (j > 0.02) { // susto: encolhe, abaixa a cabeça e põe o braço na frente
        const k = Math.min(1, j * 1.3) * (this.jeito[2] || this.jeito[3] ? 0.35 : 1), hy = t[0] + 0.66; if (t[0] > 0.6) t[0] -= 0.17 * k; t[2] += 0.45 * k;
        if (!aim && !s.c.band && !this.jeito[3] && !this.jeito[2]) { mix(8, -0.06, k); mix(9, hy, k); mix(10, 0.2, k); if (free) { mix(11, 0.08, k); mix(12, hy + 0.04, k); mix(13, 0.18, k); } }
      }
      const fear = clamp(s.sup * 1.25 + (s.mor < 35 ? (0.35 - s.mor / 100) * 2 : 0) + (s.st === "rout" ? 0.4 : 0) - 0.3, 0, 1);
      if (fear > 0 && !go) { // medo: encurvado, tremendo
        const jt = Math.sin(W * 31) * 0.5 + Math.sin(W * 47.3) * 0.5; t[2] += fear * (0.1 + jt * 0.02); if (t[0] > 0.8) t[0] -= 0.05 * fear; t[9] += jt * 0.012 * fear; t[12] -= jt * 0.012 * fear; t[15] += jt * 0.01 * fear;
      }
      const tired = clamp((s.fat - 0.5) * 2, 0, 1) + clamp((0.25 - s.sleep) * 2, 0, 0.6);
      if (tired > 0 && !aim) { const br = Math.sin(W * (go ? 3 : 3.6)); t[2] += tired * (0.1 + br * 0.025); t[0] += br * 0.008 * tired; t[9] += br * 0.01 * tired; t[12] += br * 0.01 * tired; } // ofega
      if (go) { const sn = Math.sin(f), cs = Math.cos(f), up = (ter.at(x + sn * 0.9, z + cs * 0.9) - ter.at(x - sn * 0.9, z - cs * 0.9)) / 1.8; t[2] += clamp(up, -0.6, 0.6) * 0.55; } // inclina-se para a ladeira
      const g = ter.at(x, z);
      if (g < -0.12) { // na água: passos altos e o fuzil acima da cabeça
        const d = clamp(-g / 0.9, 0, 1); t[5] *= 1 + d; t[7] *= 1 + d; t[2] += 0.12 * d;
        if (!free && !aim && s.act !== "load" && !s.c.band && s.rank === 0) { const y = t[0] + 0.7 + 0.25 * d; t[14] = 0.2; t[15] = y; t[16] = 0.12; t[17] = 0.04; t[18] = -1.5; t[11] = 0.2; t[12] = y - 0.02; t[13] = 0.12; t[8] = -0.2; t[9] = y; t[10] = 0.12; }
      }
      const heat = S.wild.warmth(x, z);
      if (heat > 0.3 && s.burn < 0.35 && s.off?.k !== "balde") { const k = clamp((heat - 0.3) * 2, 0, 1); t[2] -= 0.12 * k; if (!aim) { mix(8, -0.02, k); mix(9, t[0] + 0.72, k); mix(10, 0.26, k); } a = (s.seed < 0.5 ? 1 : -1) * 0.7 * k; } // o calor no rosto
    }
    const junto = this.olhoX === this.olhoX, S0 = i * NS, vira = this.ativo[i] ? this.soc[S0] + this.soc[S0 + 33] : 0; let manso = false;
    if (ok || s.st === "sur" || junto) {
      let tx = NaN, tz = 0; if (this.lT[i] > T && T >= this.lD[i]) { tx = this.lx[i]; tz = this.lz[i]; fast = true; } else { const o = s.foe ?? s.target; if (o && !aim) { tx = o.x; tz = o.z; } else if (junto) { tx = this.olhoX; tz = this.olhoZ; manso = true; } }
      if (tx === tx) a = manso ? clamp(angDiff(f + vira, Math.atan2(tx - x, tz - z)), this.soc[S0 + 2] - 0.95, this.soc[S0 + 2] + 0.95) + Math.sin(W * 0.37) * 0.05 : clamp(angDiff(f + vira, Math.atan2(tx - x, tz - z)), -1.1, 1.1);
      else if (!a) a = !go && !aim ? Math.sin(W * 0.21 + s.seed * 11) * Math.max(0, Math.sin(W * 0.13)) * 0.7 : Math.sin(W * 0.4) * 0.12; // olha em volta
      if (aim) a = -t[19];
    }
    if (this.jeito[2] || this.jeito[3]) a = clamp(a, -0.12, 0.12); // de mãos nos ouvidos, a cabeça fica à frente
    if (!frozen) { let v = (a - this.hy[i]) * (1 - Math.exp(-dt * (fast ? 9 : manso ? 0.9 + 1.7 * Math.max(this.soc[S0 + 6], this.soc[S0 + 8], this.soc[S0 + 26], this.soc[S0 + 31], this.soc[S0 + 22] * 0.5, this.soc[S0 + 49] * 2) : 3))); if (!fast && this.ativo[i]) { const m = 1.4 + this.soc[S0 + 49] * 1.2; v = clamp(v, -m * dt, m * dt); }; this.hy[i] = this.rag[i]?.vivo ? 0 : this.hy[i] + v; } // de conversa, a cabeça também não tem pressa
  }

  // ---------- convivência ----------
  /** Por homem: giro do corpo (0), torção do tronco (2) e cabeça para baixo (4), cada um com a sua velocidade; quanto conversa (6), mão que fala (7), mão no gesto (8), que gesto (9: 1 aponta, 2 ombro, 3 passa, 4 aceno) e onde (10, 11); curiosidade (12), jeito da mão na fala (13), para onde olha (14 a 16), última mão no ombro (17 a 19), palma para baixo (20), algo na mão (21: 1 fumo, 2 cartuchos). */
  private soc: Float32Array; private par: Int16Array; private ativo: Uint8Array; private olhoX = NaN; private olhoZ = 0; private cot = 0;
  private sossega(i: number) { this.soc.fill(0, i * NS, i * NS + NS); this.ativo[i] = 0; this.fica.delete(i); if (this.viu.length) this.viu[i] = this.falta[i] = 0; }
  /** Vai ao alvo sem tranco: parte e chega devagar, com qualquer tamanho de passo. */
  private mola(o: number, alvo: number, k: number, dt: number) { const A = this.soc, e = A[o] - alvo, q = (A[o + 1] + k * e) * dt, d = Math.exp(-k * dt); A[o] = alvo + (e + q) * d; A[o + 1] = (A[o + 1] - k * q) * d; }
  /** Conversas e gestos, por cima da pose: o corpo se vira em parte para o outro, a cabeça fecha o resto e só a mão que não segura a arma se mexe. Só desenho: `s.face` não muda. */
  private convive(s: Soldier, i: number, dt: number, x: number, z: number, f: number) {
    const S = this.sim, G = S.mente.gente, entrega = s.off !== null && s.off.k === "recado" && s.off.st === "on", g = G.gestos.size && !(entrega && s.off!.t < 0.4) ? G.gestos.get(i) : undefined, p = this.par[i], espia = s.off !== null && s.off.k === "espia" && s.off.st === "on" && s.act === "idle" && s.st === "ok" && s.v < 0.25;
    this.olhoX = NaN; this.cot = 0; const de = this.da.size ? this.da.get(i) : undefined; if (p < 0 && !g && !espia && de === undefined && !(this.ativo[i] & 1)) return;
    const A = this.soc, o = i * NS, t = this.tgt, T = S.t, W = T + s.seed * 50, ter = S.ter, sd = this.destro(s) ? 1 : -1, h = sd > 0 ? 11 : 8, ss = (u: number) => u * u * (3 - 2 * u), rampa = (k: number, on: boolean, sobe: number, desce: number) => (A[o + k] = clamp(A[o + k] + (on ? dt / sobe : -dt / desce), 0, 1));
    const sent = s.act === "sit" || s.act === "rest", mesa = sent && s.off?.item?.k === "mesa", joelho = !sent && s.pose === 1, calmo = s.st === "ok" && s.v < 0.25 && !s.foe && !s.up && !s.gun && !s.medic && !s.c.band && (s.act === "idle" ? s.pose !== 2 : s.act === "sit" || (s.act === "rest" && s.mood === 0));
    // com quem, e de quem é a vez: quem ouve só se vira um pouco depois
    const q = p >= 0 && calmo ? G.conversas[p] : null, eu = !!q && q.a === s, om = q && T > q.t + (eu ? 0 : 0.35 + 0.6 * s.seed) && T < q.fim ? (eu ? q.b : q.a) : null; let fala = -1, ouve = false; if (q && om) for (const F of q.falas) if (T > F.t - 0.35 && T < F.t + 2.1) { if (F.a === eu) fala = F.n; else ouve = true; }
    rampa(6, !!om, 0.8, 0.8);
    // gesto: escolhe uma vez, e só troca depois de recolher a mão
    if (g && calmo && !A[o + 8] && T < g.fim - 0.6) { const d = Math.hypot(g.x - x, g.z - z), r = angDiff(f, Math.atan2(g.x - x, g.z - z)); const para = g.k === "passa" ? this.recebe.get(i)?.r ?? -1 : -1; A[o + 9] = g.k === "aponta" ? 1 : g.k === "passa" ? (d < (sent ? 1.45 : 1.75) && para >= 0 ? 3 : 4) : om && d < 1.1 && Math.abs(r) < 2 && r * sd > -1.3 ? 2 : 4; A[o + 10] = g.x; A[o + 11] = g.z; if (A[o + 9] === 3) { A[o + 45] = para + 1; A[o + 21] = g.que === "cartucho" ? 2 : 1; } }
    if (de !== undefined && calmo && !g && !A[o + 8] && A[de * NS + 9] === 3 && A[de * NS + 21] && A[de * NS + 8] > 0.3) { const d = S.men[de]; A[o + 9] = 5; A[o + 10] = d.x; A[o + 11] = d.z; A[o + 21] = 0; A[o + 45] = de + 1; } // a mão do camarada já vem: estende a sua
    const K = A[o + 9], gx = A[o + 10], gz = A[o + 11], dg = K ? Math.atan2(gx - x, gz - z) : 0, vale = K === 5 ? calmo && !A[o + 21] && A[o + 45] > 0 && A[(A[o + 45] - 1) * NS + 9] === 3 && A[(A[o + 45] - 1) * NS + 21] > 0 : !!g && K > 0 && calmo && T < g.fim;
    // corpo
    const mY = entrega ? 2.4 : mesa || s.act === "rest" || s.rank === 2 ? 0 : sent ? 0.3 : joelho ? 0.35 : s.c.cd < 200 ? (K === 3 || K === 5 ? 0.7 : 0.3) : 1.05, mT = mesa ? 0.2 : sent || joelho ? 0.4 : 0; let quer = 0; const ox = om ? om.x : vale && K > 1 ? gx : NaN, oz = om ? om.z : gz;
    if (ox === ox) { let d = angDiff(f, Math.atan2(ox - x, oz - z)); if (Math.abs(d) > 2.4 && A[o] * d < 0) d -= Math.sign(d) * 2 * Math.PI; quer = K === 2 && vale ? d - sd * 0.2 : d - clamp(d, -0.45, 0.45); } // com a arma nas duas mãos vira-se pouco, para o cano não bater no vizinho; quem está bem atrás: não troca de lado no meio
    if (K === 1 && vale) { const d = angDiff(f, dg); quer = sd > 0 ? clamp(quer, d - 1.2, d + 0.15) : clamp(quer, d - 0.15, d + 1.2); } // para apontar, o braço fica do lado de fora do corpo
    const giro = clamp(quer, -mY, mY), kc = !calmo ? 6 : K === 1 && entrega ? 3.6 : ox === ox ? 2 + 0.6 * s.seed : 1.7; this.mola(o, giro, kc, dt); this.mola(o + 2, clamp(quer - giro, -mT, mT), kc, dt); t[19] += A[o]; t[3] += A[o + 2];
    if (sent && A[o + 2]) { const c = Math.cos(A[o + 2]), n = Math.sin(A[o + 2]); for (const k of [8, 11]) { const a = t[k], b = t[k + 2]; t[k] = a * c + b * n; t[k + 2] = b * c - a * n; } } // as mãos vão com o tronco
    if (!sent && !joelho && calmo) { const m = Math.min(1, Math.abs(A[o + 1]) / 0.5), w = Math.sin(A[o] * 6) * 0.05 * m; t[5] += Math.max(0, w); t[7] += Math.max(0, -w); if (sd > 0 && s.c.cd >= 200) { t[15] += 0.03 * m; t[9] += 0.03 * m; } } // vira-se com passinhos, e a coronha sai do chão
    // olhos e cabeça
    let baixa = 0; const outro = om ? om.id * NS : -1, mostra = outro >= 0 && this.ativo[om!.id] && A[outro + 9] === 1 && A[outro + 8] > 0.35;
    if (K === 1 && vale) { this.olhoX = gx; this.olhoZ = gz; } else if (mostra) { this.olhoX = A[outro + 10]; this.olhoZ = A[outro + 11]; } else if (ox === ox) { this.olhoX = ox; this.olhoZ = oz; }
    if (this.olhoX === this.olhoX) { const longe = (K === 1 && vale) || mostra, y = ter.at(this.olhoX, this.olhoZ) + (longe || !om ? 1.5 : (this.q[om.id * NP] + 0.66) * 1.08); A[o + 14] = this.olhoX; A[o + 15] = y; A[o + 16] = this.olhoZ; if (!longe) baixa = clamp(Math.atan2(ter.at(x, z) + (t[0] + 0.66) * 1.08 - y, Math.max(0.5, Math.hypot(ox - x, oz - z))) * 0.7, -0.3, 0.35); }
    if (ouve || (K === 4 && vale)) { const P = 2.6 + s.seed * 1.7, u = W / P, n = Math.floor(u), r = sorte(n, Math.floor(s.seed * 1e4)), e = (u - n) * P; if (r > 0.4 && e < (r > 0.8 ? 1.5 : 0.75)) baixa += 0.13 * Math.sin((Math.PI * e) / 0.75) ** 2; } // concorda com a cabeça, uma vez ou duas
    else if (fala >= 0) baixa += Math.sin(W * 1.9) * 0.035;
    const c0 = ss(rampa(12, espia, 1.3, 1)); if (c0) { t[2] += 0.15 * c0; t[1] -= 0.03 * c0; t[3] += Math.sin(W * 0.4) * 0.07 * c0; baixa += (0.12 + 0.05 * Math.sin(W * 0.55)) * c0; } // foi ver algo de perto: debruça-se um pouco
    this.mola(o + 4, baixa, 7, dt);
    // mão livre
    const l = t[2], base = t[0] + (sent ? 0.32 : joelho ? 0.26 : 0.17), mao = (X: number, Y: number, Z: number, w: number) => { t[h] += (X * sd - t[h]) * w; t[h + 1] += (Y - t[h + 1]) * w; t[h + 2] += (Z - t[h + 2]) * w; };
    if (fala < 0) { if (!A[o + 7]) A[o + 13] = 0; } else if (!A[o + 13]) { const r = sorte(fala, Math.floor(s.seed * 1e4), 5); A[o + 13] = r < 0.3 ? 1 : r < 0.55 ? 2 : r < 0.8 ? 3 : 4; } // nem toda frase pede a mão
    const wf = ss(rampa(7, fala >= 0 && A[o + 13] > 1 && !A[o + 8] && !vale && !mesa && (sent || s.c.cd >= 200), 1, calmo ? 1.2 : 0.4)), jeito = A[o + 13], k = 0.8 + 0.4 * ((s.seed * 37) % 1);
    if (wf) { if (jeito === 2) mao(0.22, base + 0.02 + Math.sin(W * 2.1) * 0.025 * k, 0.28 + Math.sin(W * 1.3) * 0.02, wf); else if (jeito === 3) mao(0.26 + Math.sin(W * 1.6) * 0.035 * k, base - 0.03, 0.26, wf); else mao(0.18, base + 0.06 + Math.sin(W * 1.8) * 0.02 * k, 0.25, wf); }
    const rel = angDiff(f + t[19] + (sent || joelho ? A[o + 2] : 0), dg), wg = ss(rampa(8, vale && (K === 5 || T > g!.t + 0.35) && (K !== 1 || (rel * sd > (entrega ? -0.8 : -0.35) && rel * sd < 1.6)), entrega ? 0.9 : K < 3 ? 1.25 : K === 5 ? 0.85 : 0.95, calmo ? (K < 3 ? 1.35 : K === 5 ? 1.3 : 1.1) : K < 3 && s.act === "idle" && !s.foe ? 0.75 : 0.4)); A[o + 20] = 0; if (A[o + 21] && A[o + 8] < 0.12 && !vale) A[o + 21] = 0;
    if (wg) {
      const X = 0.205, Y = t[0] + 0.47 * Math.cos(l), Z = t[1] + 0.47 * Math.sin(l), e = 0.94 + s.seed * 0.1, d = Math.hypot(gx - x, gz - z) / (SCALE * e);
      if (K === 1) { const a = clamp(rel * sd, -0.3, 1.5), y = clamp((ter.at(gx, gz) - ter.at(x, z)) / Math.max(4, d), -0.25, 0.25), dm = om ? Math.hypot(om.x - x, om.z - z) / (SCALE * e) : 9, r = dm < 1 && Math.abs(angDiff(dg, Math.atan2(om!.x - x, om!.z - z))) < 0.6 ? Math.max(0.24, dm - 0.42) : 0.51; mao(X + r * Math.sin(a), Y - 0.03 + r * y, Z + r * Math.cos(a), wg); } // com o camarada no caminho, estica menos o braço
      else if (K === 3 || K === 5) { // as duas mãos se encontram no meio do caminho; com distância, um passo à frente e o corpo vai junto
        const u = A[o + 45] - 1, a = clamp(rel * sd, -0.5, 1.2), r = clamp(d * 0.5 - 0.05, 0.24, 0.74), av = sent ? 0 : clamp((r - 0.4) / 0.3, 0, 1) * wg; t[1] += 0.1 * av; t[2] += (sent ? 0.1 * wg : 0.17 * av); if (!joelho) { t[0] -= 0.02 * av; t[sd > 0 ? 6 : 4] += 0.2 * av; }
        if (K === 3) { const outro = u >= 0 ? this.q[u * NP] : t[0], y = base + 0.02 + clamp((outro - t[0]) * 0.5, -0.25, 0.25); mao(r * Math.sin(a), y, r * Math.cos(a), wg); if (u >= 0 && A[o + 21] && T > (g?.fim ?? 0) - 0.2 && A[u * NS + 9] === 5 && A[u * NS + 8] > 0.75) { const b = u * 32 + (this.destro(S.men[u]) ? 16 : 0), c = (A[o + 21] === 2 ? this.cart : this.cig).a, m = this.hand.a; if (Math.hypot(m[b + 12] - c[i * 16 + 12], m[b + 13] - c[i * 16 + 13], m[b + 14] - c[i * 16 + 14]) < 0.26) { A[u * NS + 21] = A[o + 21]; A[o + 21] = 0; } } }
        else { if (vale && u >= 0) { const m = (A[u * NS + 21] === 2 ? this.cart : this.cig).a, b = u * 16, dx = m[b + 12] - x, dz = m[b + 14] - z, c = Math.cos(f + t[19]), n = Math.sin(f + t[19]), kk = SCALE * e; A[o + 17] = ((dx * c - dz * n) / kk) * sd; A[o + 18] = (m[b + 13] - ter.at(x, z) - this.lift[i]) / kk - 0.02; A[o + 19] = (dx * n + dz * c) / kk; const l = Math.hypot(A[o + 17], A[o + 19]) || 1, q = Math.max(0.2, l - 0.09) / l; A[o + 17] *= q; A[o + 19] *= q; } mao(A[o + 17], A[o + 18], A[o + 19], wg); }
      }
      else if (K === 4) mao(0.23, base + 0.08, 0.29, wg);
      else {
        if (om) { // o ombro mais próximo do camarada, onde ele foi desenhado no quadro anterior
          const u = this.pool[uni(om)].uarm.a, b = this.li[om.id] * 32, c = Math.cos(f + t[19]), n = Math.sin(f + t[19]), kk = SCALE * e, y0 = ter.at(x, z) + this.lift[i]; let m = 9;
          for (const j of [b, b + 16]) { const dx = u[j + 12] - x, dz = u[j + 14] - z, a = (dx * c - dz * n) / kk, v = (dx * n + dz * c) / kk, w = Math.hypot(a - X * sd, v - Z); if (w < m) { m = w; A[o + 17] = a * sd; A[o + 18] = (u[j + 13] - y0) / kk - v * this.tilt[i * 2] - a * this.tilt[i * 2 + 1]; A[o + 19] = v; } }
        }
        const dx = A[o + 17] - X, dz = A[o + 19] - Z, m = Math.hypot(dx, dz) || 1, r = Math.max(0.1, m - 0.015), falta = Math.max(0, r - 0.5) * wg; // o punho para antes: quem pousa é a palma
        t[1] += Math.min(0.08, falta * 0.4); t[2] += Math.min(0.16, falta * 0.7); t[3] -= sd * Math.min(0.35, falta * 1.5); mao(X + (dx / m) * r, A[o + 18] + 0.075, Z + (dz / m) * r, wg); A[o + 20] = sd > 0 ? wg : 0;
      }
    }
    if (!vale && !A[o + 8]) A[o + 9] = 0; this.cot = Math.max(wf, wg);
    if (!om && !g && !espia && de === undefined && A[o + 6] + A[o + 7] + A[o + 8] + A[o + 12] === 0 && Math.abs(A[o]) + Math.abs(A[o + 1]) + Math.abs(A[o + 2]) + Math.abs(A[o + 4]) + Math.abs(A[o + 5]) < 0.004) { A.fill(0, o, o + 22); this.ativo[i] &= 2; } else this.ativo[i] |= 1;
  }

  // ---------- vigia, despertar, recado e alarme ----------
  /** Na mesma ficha, de 22 em diante: vigia (22), mão em pala (23), corrida do recado (24), continência (25), aviso (26), que aviso (27: 1 mão na boca, 2 aponta) e onde (28, 29), susto de boato (31), abaixa-se (32), giro do corpo (33), despertar: quando (35), de onde veio o barulho (36, 37), quanto dura (38), como dormia (39: 1 de costas, 2 de bruços, 3 sentado) e peso (49), parapeito à frente, altura para espiar e quando rever (40 a 42), espiando (43), acordado e ainda no lugar (44), com quem troca algo (45), olhos em algo (46), fim do aviso (47), fim da continência (48), quanto já se levantou (50). */
  private aviso: Int16Array; private avisou: number[] = []; private calou: Float32Array; private da = new Map<number, number>(); private recebe = new Map<number, { g: object; r: number }>();
  /** Homens desenhados um pouco atrás de onde a simulação já os tem: ficam até `ate` e depois alcançam o passo. */
  private fica = new Map<number, Fica>();
  private atrasa(s: Soldier, x: number, z: number, f: number, seg: number) { const F = this.fica.get(s.id); if (F) { F.ate = this.sim.t + seg; return; } this.fica.set(s.id, { x, z, f, v: 0, r: [], ate: this.sim.t + seg, max: 1.5, b: this.lona(s, x, z), foi: false, vive: this.acampado(s, x, z) ? this.sim.t + 4 : 0 }); }
  private acampado(s: Soldier, x: number, z: number) { return this.sim.camp[s.side].tents.some((p) => !p.m.char && Math.abs(p.x - x) < 8 && Math.abs(p.z - z) < 8); }
  private lona(s: Soldier, x: number, z: number): Lona | undefined {
    const dentro = (b: Lona) => { const [u, v] = this.naLona(b, x, z); return Math.abs(u) < b.w && Math.abs(v) < b.d; };
    for (const p of this.sim.camp[s.side].tents) if (!p.m.char && Math.abs(p.x - x) < 3 && Math.abs(p.z - z) < 3) { const b = { x: p.x, z: p.z, c: Math.cos(p.r), s: Math.sin(p.r), w: 1.75, d: 2.05, abre: 1, cega: true }; if (dentro(b)) return b; }
    for (const h of this.sim.homes.all.values()) if (Math.hypot(h.t.a.x - x, h.t.a.z - z) < 60) for (const q of h.L) if (q.k === "barraca" && q.p > 0.5 && Math.abs(q.x - x) < 3 && Math.abs(q.z - z) < 3) { const b = { x: q.x, z: q.z, c: Math.cos(q.f), s: Math.sin(q.f), w: 1.3, d: 1.35, abre: -1, cega: false }; if (dentro(b)) return b; }
    return undefined;
  }
  private naLona(b: Lona, x: number, z: number): [number, number] { const X = x - b.x, Z = z - b.z; return [X * b.c - Z * b.s, X * b.s + Z * b.c]; }
  /** Cantos por onde se dá a volta à barraca, de um ponto de fora a outro: o caminho mais curto que não toca a lona. */
  private volta(b: Lona, p: [number, number], q: [number, number], R: number[]) {
    const W = b.w + 0.45, D = b.d + 0.45, C: [number, number][] = [[W, D], [W, -D], [-W, -D], [-W, D]], corta = (m: [number, number], n: [number, number]) => { for (let k = 1; k < 16; k++) if (Math.abs(m[0] + ((n[0] - m[0]) * k) / 16) < b.w + 0.1 && Math.abs(m[1] + ((n[1] - m[1]) * k) / 16) < b.d + 0.1) return true; return false; };
    let bom: [number, number][] = [], bl = 1e9; for (const sg of [1, 3]) for (let k = 0; k < 4; k++) for (let n = 0; n < 4; n++) { const L: [number, number][] = [p]; for (let j = 0; j < n; j++) L.push(C[(k + j * sg) % 4]); L.push(q); let l = 0; for (let j = 1; j < L.length && l < bl; j++) l += corta(L[j - 1], L[j]) ? 1e9 : Math.hypot(L[j][0] - L[j - 1][0], L[j][1] - L[j - 1][1]); if (l < bl) { bl = l; bom = L.slice(1, -1); } }
    for (const [u, v] of bom) R.push(b.x + u * b.c + v * b.s, b.z - u * b.s + v * b.c);
  }
  private segue(s: Soldier, F: Fica, x: number, z: number, f: number, dt: number) {
    if (F.fixo && caido(s) && s.lift < 0.05 && s.x === s.px && s.z === s.pz) { F.v = 0; return; } // o ferido fica onde caiu
    const T = this.sim.t, R = F.r, d = Math.hypot(x - F.x, z - F.z), calma = s.st === "ok" && s.act === "idle" && !s.foe;
    const longe = F.fixo && !caido(s) && s.st !== "evac" && d < 150; /* a carga o largou longe do lugar dele: volta a pé, à vista */ if ((d > 16 && !longe) || s.act === "sleep") { this.fica.delete(s.id); F.x = x; F.z = z; F.f = f; F.v = s.v; return; }
    if (s.lift > 0.05 || s.st === "evac") { const w = Math.min(1 - Math.exp(-8 * dt), F.fixo && d > 0.01 ? ((s.v + 3) * dt) / d : 1), W = F.fixo ? 2.6 * dt : 9; F.x += (x - F.x) * w; F.z += (z - F.z) * w; F.v = 0; R.length = 0; F.f += clamp(angDiff(F.f, f) * (1 - Math.exp(-7 * dt)), -W, W); if (d < 0.25 && Math.abs(angDiff(F.f, f)) < 0.06) this.fica.delete(s.id); return; } // carregado: vai com quem o leva
    const X1 = x + Math.sin(f) * 0.9, Z1 = z + Math.cos(f) * 0.9, ux = R[R.length - 2] ?? F.x, uz = R[R.length - 1] ?? F.z; if (F.foi || !F.b) { // vai por onde o homem de fato passou, mas dá a volta à barraca em vez de cruzar a lona
      if (F.b) { const [u, v] = this.naLona(F.b, x, z); if ((Math.abs(u) > F.b.w + 0.2 || Math.abs(v) > F.b.d + 0.2) && this.lona(s, X1, Z1) === undefined) { this.volta(F.b, this.naLona(F.b, ux, uz), [u, v], R); F.b = undefined; } } else { const b = this.lona(s, X1, Z1); if (b) { F.b = b; this.desvia(F, b, this.naLona(b, ux, uz), x, z, f); } else if (Math.hypot(x - ux, z - uz) > 0.35) R.push(x, z); }
    } else if (d > 0.6) { const b = F.b, [u] = this.naLona(b, F.x, F.z), k = b.cega ? 0 : clamp(u, -0.5, 0.5), sai = (v: number) => R.push(b.x + k * b.c + v * b.abre * b.s, b.z - k * b.s + v * b.abre * b.c); F.porta = b; sai(b.d - 0.4); sai(b.d + 0.45); this.desvia(F, b, [k, (b.d + 0.45) * b.abre], x, z, f); } // quem dormia lá dentro sai pela porta
    const preso = !!F.b && !R.length; if ((T < F.ate && calma && !F.foi) || (F.b && !F.foi) || preso || (this.caidos.size && this.caidos.has(s.id))) { F.v = 0; return; }
    const ux0 = R.length ? R[0] : x, uz0 = R.length ? R[1] : z, [pu, pv] = F.porta ? this.naLona(F.porta, F.x, F.z) : [9, 9], escuro = !!F.porta?.cega && Math.abs(pu) < F.porta.w && Math.abs(pv) < F.porta.d - 0.3; // lá dentro ninguém o vê: chega logo à porta
    F.v += clamp((escuro ? 4.5 : s.v + (calma ? Math.min(0.2 + d * 0.8, 0.9 + d * 0.35) : Math.min(0.4 + d * 2, 3 + d))) - F.v, -6 * dt, escuro ? 9 : (calma ? 3.5 + 2 * Math.max(0, s.v - 2) : 12) * dt); F.v = Math.min(F.v, caido(s) ? Math.hypot(s.x - s.px, s.z - s.pz) * 20 + 0.6 : Math.max(5.5, s.v + 1.5) + (longe ? 0 : Math.max(0, d - 8))); if (d > F.max && !F.foi) F.v = Math.max(F.v, Math.min(6, (d - F.max) / Math.max(dt, 1e-3))); if (F.fixo && s.st !== "down" && d < 8 && Math.abs(angDiff(F.f, Math.atan2(ux0 - F.x, uz0 - F.z))) > 0.9) F.v = Math.min(F.v, 0.9); /* de pé outra vez: vira-se, e só então corre */ let p = F.v * dt; const x0 = F.x, z0 = F.z;
    while (p > 0) { const fim = !R.length, X = fim ? x : R[0], Z = fim ? z : R[1], dx = X - F.x, dz = Z - F.z, l = Math.hypot(dx, dz); if (fim && F.b) break; if (l > p) { F.x += (dx / l) * p; F.z += (dz / l) * p; break; } F.x = X; F.z = Z; p -= l; if (fim) { F.v = s.v; break; } R.splice(0, 2); }
    const m = Math.hypot(F.x - x0, F.z - z0), para = m > 0.2 * dt && d > 0.3 ? Math.atan2(F.x - x0, F.z - z0) : f; if (!caido(s) || s.v > 0.05) { const W = F.fixo && !caido(s) ? 3 : 5; F.f += clamp(angDiff(F.f, para) * (1 - Math.exp(-7 * dt)), -W * dt, W * dt); } // o ferido não gira no chão sem se arrastar
    if (F.vive && T > F.vive) F.vive = s.v > 0.3 && this.acampado(s, x, z) ? T + 2 : 0; if (!F.vive && !R.length && !F.b && Math.hypot(x - F.x, z - F.z) < 0.02 && Math.abs(angDiff(F.f, f)) < 0.06) this.fica.delete(s.id);
  }
  /** Adivinha por onde o homem vai sair da barraca, pelo rumo em que anda, e já toma o desvio. */
  private desvia(F: Fica, b: Lona, de: [number, number], x: number, z: number, f: number) { F.foi = true; let q = this.naLona(b, x + Math.sin(f) * 0.9, z + Math.cos(f) * 0.9); for (let k = 7; k < 46 && Math.abs(q[0]) < b.w + 0.45 && Math.abs(q[1]) < b.d + 0.45; k++) q = this.naLona(b, x + Math.sin(f) * k * 0.15, z + Math.cos(f) * k * 0.15); this.volta(b, de, q, F.r); }
  /** O que a companhia acordada, assustada ou de guarda faz por cima da pose. Só desenho. */
  private ronda(s: Soldier, i: number, dt: number, x: number, z: number, f: number) {
    const S = this.sim, M = S.mente, c = s.c, vigia = M.noticia.vigias.has(i), av = this.aviso[i], al = M.boato.alarmes.size ? M.boato.alarmes.get(c.id) : undefined, rec = s.off !== null && s.off.k === "recado", desperta = this.antes[i] === "sleep" && s.act !== "sleep" && s.st === "ok" && dt > 0;
    if (!vigia && av < 0 && !al && !rec && !desperta && !(this.ativo[i] & 2)) return;
    const A = this.soc, o = i * NS, t = this.tgt, T = S.t, W = T + s.seed * 50, ter = S.ter, ss = (u: number) => u * u * (3 - 2 * u), rampa = (k: number, on: boolean, sobe: number, desce: number) => (A[o + k] = clamp(A[o + k] + (on ? dt / sobe : -dt / desce), 0, 1)), dst = this.destro(s), e = 0.94 + s.seed * 0.1;
    const livre = s.st === "ok" && s.act === "idle" && s.v < 0.25 && s.pose !== 2 && !s.foe && !s.up && !s.gun && !s.medic && !c.band, sai = livre ? 1 : 0.35, dorm = A[o + 35] > 0, vaga = livre && dst && !s.help && !s.box && !A[o + 7] && !A[o + 8] && !dorm;
    const mao = (X: number, Y: number, Z: number, w: number) => { t[11] += (X - t[11]) * w; t[12] += (Y - t[12]) * w; t[13] += (Z - t[13]) * w; }, testa = (X: number, Y: number, Z: number, w: number) => { const a = clamp(this.hy[i], -0.6, 0.95), ca = Math.cos(a), sa = Math.sin(a), l = t[2]; mao(X * ca + Z * sa, t[0] + 0.56 * Math.cos(l) + Y, t[1] + 0.56 * Math.sin(l) - X * sa + Z * ca, w); }; // a mão acompanha a cabeça
    const mix = (k: number, v: number, w: number) => { t[k] += (v - t[k]) * w; }; let olho = 0, gira = 0; const olha = (X: number, Z: number, alto = 1.5) => { this.olhoX = X; this.olhoZ = Z; A[o + 14] = X; A[o + 15] = ter.at(X, Z) + alto; A[o + 16] = Z; olho = 1; };

    // sentinela: varre a frente devagar, para, e segue
    const w = ss(rampa(22, vigia && livre && !dorm && !A[o + 8], 1.6, livre ? 1.4 : 0.35));
    if (w) {
      const P = 4.2 + 2.4 * s.seed, n = Math.floor(W / P), q = (k: number) => (k & 1 ? 1 : -1) * (0.2 + 0.8 * sorte(k, i, 61)), u = ss(clamp(((W / P - n) * P) / (1.9 + 0.6 * s.seed), 0, 1)), a = c.h + q(n - 1) + (q(n) - q(n - 1)) * u, D = angDiff(f, a), cava = ter.dig[ter.idx(x, z)] < -0.4;
      if (T > A[o + 42]) { let m = -9; const g = ter.at(x, z); for (let d = 0.5; d < 2.6; d += 0.35) m = Math.max(m, ter.at(x + Math.sin(c.h) * d, z + Math.cos(c.h) * d) - g); A[o + 40] = m; A[o + 41] = clamp((m + 0.12) / (SCALE * e) - 0.74, 0.5, 0.9); A[o + 42] = T + 0.8 + s.seed * 0.4; }
      const vala = cava || (A[o + 40] > 0.55 && c.cd < 200); // com inimigo perto, o parapeito raso também serve de abrigo
      if (this.olhoX !== this.olhoX) olha(x + Math.sin(a) * 55, z + Math.cos(a) * 55); gira = clamp(D * 0.35, vala || s.pose ? -0.22 : -0.4, vala || s.pose ? 0.22 : 0.4) * w;
      if (vala && dst) { // na vala: ergue-se até os olhos passarem do parapeito, e com inimigo perto torna a baixar
        const C = 10 + 5 * s.seed, sobe = c.cd > 200 || ((W / C) % 1) * C > 2.6, k = ss(rampa(43, sobe, 1.3, 0.9)) * w, y0 = t[0], y = Math.max(y0 > 0.8 ? 0.66 : y0, A[o + 41]), h = y0 > 0.8 ? 0.58 : y0, Y = h + (y - h) * k; mix(0, Y, w);
        mix(2, 0.2, w); if (Y > 0.52) { const j = w * clamp((Y - 0.5) / 0.12, 0, 1); mix(4, 0.2, j); mix(5, 0, j); mix(6, -0.22, j); mix(7, 0.03, j); } const b = t[0], gy = b + 0.17, cp = Math.cos(0.5); mix(14, -0.15, w); mix(15, gy, w); mix(16, 0.2, w); mix(17, 0.5, w); mix(18, 0.55, w); mix(8, -0.15, w); mix(9, gy - 0.02, w); mix(10, 0.2, w); mao(-0.15 + Math.sin(0.55) * cp * 0.34, gy + Math.sin(0.5) * 0.34 - 0.02, 0.2 + Math.cos(0.55) * cp * 0.34, w);
      } else if (!s.pose && dst) { // em pé: arma no braço, ou à frente com as duas mãos na boca do cano
        const pes = Math.sin(W * 0.21); this.jeito[0] += pes * 0.025 * w; this.jeito[1] -= pes * 0.02 * w; mix(2, -0.02, w); mix(4, 0.1, w); mix(6, -0.07, w); t[3] += clamp(D, -1, 1) * 0.08 * w;
        if ((s.seed * 17) % 1 < 0.55) { mix(14, -0.215, w); mix(15, 0.93, w); mix(16, 0.17, w); mix(17, 1.66, w); mix(18, 0, w); mix(8, -0.215, w); mix(9, 0.91, w); mix(10, 0.17, w); mao(0.25, 0.8, 0.05, w); }
        else if (c.cd >= 200) { mix(14, -0.05, w); mix(15, 0.415, w); mix(16, 0.3, w); mix(17, 1.52, w); mix(18, 0, w); mix(8, -0.055, w); mix(9, 1.0, w); mix(10, 0.315, w); mao(-0.03, 1.09, 0.32, w); }
      }
      const C = 18 + 9 * s.seed, nc = Math.floor(W / C), ec = (W / C - nc) * C; const pala = ss(rampa(23, vigia && vaga && !vala && S.light > 0.55 && sorte(nc, i, 77) < 0.7 && ec > 2.2 && ec < 6 && !A[o + 26], 1.05, sai * 1.15)); if (pala) { testa(0.125, 0.165, 0.135, pala); this.cot = Math.max(this.cot, pala * 0.8); } // de dia, a mão faz sombra nos olhos
    } else A[o + 23] = A[o + 43] = 0;

    // mensageiro: curvado, a arma baixa numa mão e a outra segurando a bolsa ou o quepe
    const r = ss(rampa(24, rec && s.st === "ok" && s.v > 0.25, 0.5, 0.45));
    if (r && dst) {
      const lin = s.low && s.pose === 1, k = lin ? 0 : r; t[2] += 0.24 * k; t[0] -= 0.045 * k; const y = t[0], sw = Math.sin(this.phase[i] + s.seed * 6) * 0.07; if (!lin) { mix(14, -0.3, r); mix(15, y - 0.08, r); mix(16, 0.16 + sw, r); mix(17, 0.12, r); mix(18, 0.06, r); mix(8, -0.3, r); mix(9, y - 0.1, r); mix(10, 0.16 + sw, r); }
      if (s.seed < 0.3 && !lin) { testa(0.07, 0.24, 0.03, r); this.cot = Math.max(this.cot, r * 0.6); } else mao(0.215, y + 0.03, 0.1, r);
    }
    if (rec && s.off!.st === "on") { if (s.off!.t < 0.45) { A[o + 48] = T + 0.05; olha(x + Math.sin(f) * 3, z + Math.cos(f) * 3); } } // diante do capitão: continência, e em seguida aponta
    else if (rec) { const k = M.planos.todos.find((q) => q.correio === s)?.b.cap, d = k ? Math.hypot(k.x - x, k.z - z) : 99; if (d < 8.5) { olha(k!.x, k!.z); if (d < 4.7) A[o + 48] = T + 0.45; } }
    { const k = ss(rampa(25, A[o + 48] > T && s.st === "ok" && dst && !s.foe, 0.45, 0.6)); if (k) { testa(0.125, 0.165, 0.12, k); this.cot = Math.max(this.cot, k * 0.7); } }

    // aviso: um só gesto, com a mão que a arma deixa livre
    if (av >= 0 && !A[o + 26] && vaga && !rec && T > this.calou[i]) {
      const F = M.noticia.avisos[av], d = Math.abs(angDiff(f, Math.atan2(F.f.x - x, F.f.z - z)) - 0.5); this.calou[i] = T + 10 + 8 * s.seed; if (T - F.t < 0.8 && sorte(s.name, F.f.id, 83) < 0.8) { A[o + 27] = d < 1 && sorte(s.name, F.f.id, 84) < (F.alto ? 0.5 : 0.7) ? 2 : 1; A[o + 28] = F.f.x; A[o + 29] = F.f.z; A[o + 47] = F.t + 0.2 + 0.4 * s.seed + 2.1; }
    }
    const fala = A[o + 47] > T && vaga, wa = ss(rampa(26, fala, 1, livre ? 1.15 : 0.3));
    if (wa) {
      const X = A[o + 28], Z = A[o + 29], rl = angDiff(f + t[19] + A[o + 33], Math.atan2(X - x, Z - z)); if (fala) { gira = clamp(angDiff(f, Math.atan2(X - x, Z - z)) - 0.25, -0.3, 0.3); if (A[o + 27] === 2 || Math.hypot(c.cx - x, c.cz - z) < 3) olha(X, Z); else olha(c.cx, c.cz); }
      if (A[o + 27] === 2) { const a = clamp(rl, -0.3, 1.5), l = t[2], y = clamp((ter.at(X, Z) - ter.at(x, z)) / Math.max(4, Math.hypot(X - x, Z - z)), -0.25, 0.25); mao(0.205 + 0.51 * Math.sin(a), t[0] + 0.47 * Math.cos(l) - 0.03 + 0.51 * y, t[1] + 0.47 * Math.sin(l) + 0.51 * Math.cos(a), wa); this.cot = Math.max(this.cot, wa); }
      else { testa(0.085, -0.02, 0.175, wa); t[2] -= 0.05 * wa; this.cot = Math.max(this.cot, wa * 0.7); } // em concha, ao lado da boca
    }

    // boato: olham para o vulto, uns se abaixam; desmentido, cada um relaxa no seu tempo
    const tarde = 0.25 + 1.5 * ((s.seed * 23) % 1), medo = !!al && livre && !dorm && !al.falso && T > al.t + tarde && T < al.t + 12 + 12 * s.seed, wb = ss(rampa(31, medo, 0.8, livre ? 1.3 + 1.2 * ((s.seed * 41) % 1) : 0.4));
    if (medo && !fala) { olha(al!.f.x, al!.f.z); const d = angDiff(f, Math.atan2(al!.f.x - x, al!.f.z - z)); gira = clamp(d * 0.6, s.pose || c.cd < 200 ? -0.3 : -0.8, s.pose || c.cd < 200 ? 0.3 : 0.8); } if (wb) t[2] += 0.05 * wb;
    { const k = ss(rampa(32, medo && T < al!.t + tarde + 1.6 + s.seed && sorte(s.name, al!.f.id, 91) < 0.4, 0.5, 1)) * (s.pose ? 0.4 : 1); if (k) { t[0] -= 0.2 * k; t[2] += 0.3 * k; t[4] += 0.08 * k; t[6] -= 0.1 * k; t[9] -= 0.17 * k; t[12] -= 0.17 * k; t[10] += 0.05 * k; t[13] += 0.05 * k; if (Math.abs(t[17]) < 1.3) t[15] -= 0.17 * k; } }

    // despertar: cotovelo, senta e olha, e só então a arma
    const calma = s.off !== null && s.off.k === "dormir" && s.off.st === "up"; if (calma) A[o + 44] = 1; else if (A[o + 44]) { A[o + 44] = 0; if (s.st === "ok" && s.act === "idle") this.atrasa(s, x, z, f, 0.3); } // chamado, a simulação o espera sentar e ajoelhar; ao sair, só o tempo de ficar em pé
    if (desperta) {
      const l = this.q[i * NP + 2], só = s.sleep >= 0.98 || (s.sleep > 0.85 && S.light > 0.6); let bx = NaN, bz = 0, bd = 45; for (const a of M.noticia.avisos) { const d = Math.hypot(a.s.x - x, a.s.z - z); if (a.s !== s && a.s.side === s.side && d < bd) { bd = d; bx = a.s.x; bz = a.s.z; } } if (this.lT[i] > T) { bx = this.lx[i]; bz = this.lz[i]; } if (bx !== bx) { bx = x + Math.sin(c.h) * 40; bz = z + Math.cos(c.h) * 40; }
      A[o + 35] = T; A[o + 36] = bx; A[o + 37] = bz; A[o + 38] = calma ? 1.12 + s.seed * 0.16 : só ? 2.3 + s.seed * 0.7 : 1.35 + s.seed * 0.5; A[o + 39] = l > 1 ? 2 : l < -1 ? 1 : 3; A[o + 49] = 1; A[o + 50] = 0; this.atrasa(s, x, z, f, calma ? 1.4 : 0.4);
    }
    if (A[o + 35]) {
      const vai = !calma && Math.hypot(s.x - s.px, s.z - s.pz) > 0.02; A[o + 50] = Math.min(1, A[o + 50] + dt / (vai ? 0.85 : A[o + 38])); const u = A[o + 50], on = (u < 1 || calma) && s.st === "ok" && s.act === "idle" && !s.foe, k = ss(rampa(49, on, 0.01, u < 1 ? 0.25 : vai ? 0.45 : 0.6)), b = A[o + 39], q = this.q, Q = i * NP; if (!on && !A[o + 49]) A[o + 35] = 0;
      if (k) {
        const p1 = ss(clamp(u / 0.26, 0, 1)), p2 = ss(clamp((u - 0.32) / 0.24, 0, 1)), p3 = ss(clamp((u - 0.7) / 0.3, 0, 1)), a1 = LEVANTA[(b - 1) * 2], a2 = LEVANTA[(b - 1) * 2 + 1], a3 = LEVANTA[6]; for (let j = 0; j < 14; j++) { let v = q[Q + j] + (a1[j] - q[Q + j]) * p1; v += (a2[j] - v) * p2; v += (a3[j] - v) * p3; t[j] += (v - t[j]) * k; }
        if (dst) { const g = b === 3 ? [-0.4, 0.4, -0.05, 1.42, -0.15] : [-0.55, 0.04, -0.1, 0, -0.05], h = b === 3 ? [-0.36, 0.5, 0.16, 1.2, 0] : [-0.4, 0.2, 0.26, 0.35, 0.1]; for (let j = 0; j < 5; j++) mix(14 + j, g[j] + (h[j] - g[j]) * p3, k); if (b === 3) { mix(8, t[14], p3 * k); mix(9, t[15] + 0.02, p3 * k); mix(10, t[16], p3 * k); } }
        if (on && u > 0.24) { olha(A[o + 36], A[o + 37], 1.2); if (u > 0.5) gira = clamp(angDiff(f, Math.atan2(A[o + 36] - x, A[o + 37] - z)) * 0.5, -0.5, 0.5); }
      }
    }
    this.mola(o + 33, gira, dorm ? 4 : !livre ? 6 : fala || medo ? 2.2 : 1.7, dt); t[19] += A[o + 33]; rampa(46, olho > 0, 0.3, 0.4);
    if (!vigia && av < 0 && !al && !rec && !dorm && A[o + 22] + A[o + 24] + A[o + 25] + A[o + 26] + A[o + 31] + A[o + 32] + A[o + 46] + A[o + 49] === 0 && Math.abs(A[o + 33]) + Math.abs(A[o + 34]) < 0.004 && T > A[o + 48] && A[o + 47] < T) { A.fill(0, o + 22, o + 45); A.fill(0, o + 46, o + NS); this.ativo[i] &= 1; } else this.ativo[i] |= 2;
  }

  /** A câmera deste quadro, dita antes de cada `update`: quem não aparece, ou está longe, refaz a pose menos vezes. Sem ela, todos a refazem sempre. */
  olha(cam: THREE.Camera) { this.olho.mira(cam); this.olhou = true; this.vez++; }
  private olhou = false; private vez = 0; /** Por homem: 0 pose a refazer já, 1 refeita fora da tela, 2 à vista. */ private viu = new Uint8Array(0); private como: string[] = []; /** Tempo dos quadros pulados. */ private falta = new Float32Array(0); /** Onde a simulação o tinha no último desenho. */ private lugar = new Float64Array(0); /** Tem ferramenta ou coisa na mão, que se desenha de novo a cada quadro. */ private leva = new Uint8Array(0);
  /** Leva as peças dele com o passo, sem refazer a pose. */
  private arrasta(s: Soldier, dx: number, dy: number, dz: number) {
    const i = s.id, j = this.li[i], p = this.pool[uni(s)], vai = (q: Pool, e: number, n: number) => { const a = q.a; for (let o = e * n * 16 + 12, f = o + n * 16; o < f; o += 16) { a[o] += dx; a[o + 1] += dy; a[o + 2] += dz; } };
    vai(p.torso, j, 1); vai(p.skirt, j, 1); vai(p.hat, j, 1); vai(p.thigh, j, 2); vai(p.shin, j, 2); vai(p.uarm, j, 2); vai(p.farm, j, 2); vai(this.head, i, 1); vai(this.hand, i, 2); vai(this.rifle, i, 1); vai(this.shovel, i, 1); vai(this.sabre, i, 1); vai(this.stain, i, 1); vai(this.sack, i, 1); vai(this.crate, i, 1); vai(this.cig, i, 1); vai(this.cart, i, 1);
    if (this.cut[i]) vai(this.stump, i, 5); { const f = this.had[i]; if (f & 31) { vai(this.wrapH, i, 1); vai(this.wrapL, i, 4); } if (f & 96) vai(this.wrapT, i, 2); } if (s.c.cav) vai(this.lance, j, 1); if (s.c.band) { vai(this.instr[INSTR.indexOf(PLAYS[j % PLAYS.length])], j, 1); vai(this.stick, j, 2); } if (this.hairOn) { const h = hairOf(s); if (h >= 0) vai(this.hair[h], i, 1); }
  }

  private oculto = new Uint8Array(4096);
  /** O posto avançado inimigo está à vista? Sem isto, quem está deitado nele aparece sempre. */ vePosto: ((p: NonNullable<Soldier["posto"]>) => boolean) | null = null;
  private homem(s: Soldier) {
      const { alpha, dt, player, frozen, fog, olha, S, T0, re } = T9, [longe, mais] = ALIVIO[LOD.alivio]; const {  } = V9;
      const i = s.id, j = this.li[i], pl = this.pool[uni(s)], q = this.q, o = i * NP;
      if (s.st === "evac" ? !!s.posto && !!this.vePosto && !this.vePosto(s.posto) : false) this.oculto[i] = 1; else if (this.oculto[i] && (s.st !== "down" || (this.quadro + i) % 30 === 0 && S.lados[1 - s.side].some((o) => o.st === "ok" && Math.hypot(o.x - s.x, o.z - s.z) < 120))) this.oculto[i] = 0; // saído de um posto que não se via: só aparece com alguém do jogador por perto
      const seen = !fog || player === -1 || s.side === player || s.st === "dead" || (s.st === "down" && !this.oculto[i]) || (s.st === "evac" && (!s.posto || !this.vePosto || this.vePosto(s.posto))) || s.st === "sur" || S.winner >= 0 || S.t - s.spotT < 6;
      this.vis[i] = clamp(this.vis[i] + (seen && s.st !== "gone" ? dt * 3 : -dt * 0.7), 0, 1);
      if (s.st === "gone" && this.vis[i] <= 0) { if (this.gone[i]) return; this.gone[i] = 1; this.viu[i] = 0; /* este quadro apaga o homem: não pode ser pulado */ } else this.gone[i] = 0; // vaga sem ninguém: nada a desenhar
      if (this.vis[i] < 0.02 && s.st !== "dead" && this.caidos.size) { if (this.caidos.get(i)?.viva) re.chao.esquece(i); this.caidos.delete(i); } // ninguém o vê: a queda acaba aqui
      if (s.c.cav && s.st !== "dead") { // em pausa, quem recebeu ordem de apear segue na sela; e quem o jogo já montou, mas ainda está longe no desenho, vai a pé até o cavalo
        if (frozen && !s.up && this.sobre[i]) { s.up = true; this.trocados.push(s); }
        else if (s.up && s.horse && !this.sobre[i]) { const c = this.caidos.get(i), F = this.fica.get(i); if (c ? !c.p || c.joelho || !!c.viva : !!F && Math.hypot(F.x - s.horse.x, F.z - s.horse.z) > 1.8) { s.up = false; this.trocados.push(s); } }
      }
      if (!frozen) { const h = s.up && s.st !== "dead" ? s.horse : null, h0 = this.sobre[i]; if (h !== (h0 ?? null)) { if (this.vis[i] > 0.02 && (h0 || h)) this.troca(s, h0 ?? null, h0?.v ?? 0); this.sobre[i] = h ?? undefined; } }
      const C = this.caidos.size ? this.caidos.get(i) : undefined; let g = this.rag[i]; if (C) this.viu[i] = 0;
      if (C?.viva) { if (s.st === "dead") g = this.finda(s); else if (frozen ? C.viva.fase !== "volta" : re.chao.cai(s, dt)) return; }
      else if (C) { if (!C.p) { if (!frozen) this.despenca(s, C, dt); if (!C.p) return; } else if (s.st === "dead") { this.caidos.delete(i); const b = this.blow.get(i); if (b) { g?.hit(b[0], b[1], b[2], Math.random); this.blow.delete(i); } else g?.wake(); } }
      else if (s.st === "dead" && (!g || g.vivo) && re.mexeu(i)) g = this.finda(s);
      if (s.st !== "dead") { if (g && !C) { this.pile.remove(g.tag); this.rag[i] = undefined; } if (this.blow.size) this.blow.delete(i); }
      else if (g) { // morto: parado, não custa nada; caindo, a física manda
        const tone = Math.round((s.char > 0 ? 1 - 0.95 * s.char : 1 - 0.6 * s.burn) * 20) / 20; if (Math.abs(tone - this.tone[i]) > 0.02) this.soot(s, tone);
        if (!g.still && !frozen) { if (T9.busy > 90 && T9.rush < 1) { g.settle(this.floor, this.pile); T9.rush++; T9.busy--; } else g.update(dt, this.floor, this.pile); }
        if (!g.drawn) this.corpse(s, g); return;
      } else this.vis[i] = 1;
      let x = s.px + (s.x - s.px) * alpha, z = s.pz + (s.z - s.pz) * alpha, f = s.pface + angDiff(s.pface, s.face) * alpha; let F1: Fica | undefined; const v0 = s.v, l0 = s.lift, quem = re.quem[i], L = (quem & 2 ? re.carga.lugar(i) : null) ?? re.amparo.lugar(i); if (L) { this.fica.delete(i); x = L.x; z = L.z; f = L.f; s.v = L.v; s.lift = L.y; } else if (this.fica.size) { const F = (F1 = this.fica.get(i)); if (F) { this.segue(s, F, x, z, f, frozen ? 0 : dt); x = F.x; z = F.z; f = F.f; s.v = F.v; } } // recém-acordado, ou dando o recado: o desenho ainda está ali
      const sob = s.up && s.st !== "dead" ? ((frozen ? this.sobre[i] : null) ?? s.horse) : null, Se = sob ? this.horses.sela(sob) : null; if (Se) { this.fica.delete(i); x = Se.o[0]; z = Se.o[2]; f = Math.atan2(Se.z[0], Se.z[2]); }
      if (!frozen) { const p0 = this.phase[i], p1 = (this.phase[i] += s.v * dt * ((s.gun ? s.v < 2.2 : s.porter && s.v < 2.6) && s.st === "ok" ? (2 * Math.PI) / this.passada(s) : s.v > 2.5 ? 2.9 : 3.5)), b = s.seed * 6 / Math.PI - 0.5, n0 = Math.floor(p0 / Math.PI + b), n1 = Math.floor(p1 / Math.PI + b);
        if (n1 > n0 && this.step && !s.up && (s.st === "ok" || s.st === "rout" || s.st === "down") && s.pose !== 2 && s.v > 0.25) for (let n = Math.max(n0 + 1, n1 - 2); n <= n1; n++) { const left = (n & 1) === 0, o = left ? -0.12 : 0.12, st = clamp(s.v * 0.17, 0.12, 0.52) * 1.05 - (n1 - n) * 0.9, sn = Math.sin(f), cs = Math.cos(f); this.step(s, x + sn * st + cs * o, z + cs * st - sn * o, f, left); } } // o pé que acaba de pousar
      let dq = dt; if (olha) { // fora da tela, a pose se refaz 1 a cada 4 quadros; a mais de `longe`, 1 a cada 2, e a mais de `mais`, 1 a cada 4 (`ALIVIO`). No quadro pulado, as peças só andam com ele
        const v = this.viu, W = this.onde, P = this.lugar, w = i * 2, p = this.par[i], c = p >= 0 ? S.mente.gente.conversas[p] : null, o = c ? (c.a === s ? c.b.id : c.a.id) : this.da.size ? this.da.get(i) ?? -1 : -1; let d = this.vis[i] < 0.02 ? -1 : this.olho.ve(x, W[i * 5 + 1] + 0.9, z); if (d < 0 && o >= 0) d = this.olho.ve(W[o * 5], W[o * 5 + 1] + 0.9, W[o * 5 + 2]); // quem conversa com alguém à vista conta como à vista
        const nota = d >= 0 && (LOD.alivio === 0 || d < mais), // à vista, e não muito longe se há alívio, estes não perdem quadro: assustado, atingido, oficial
          cheio = !v[i] || this.como[i] !== s.st || !!C || !!L || !!F1 || (quem & 3) !== 0 /* o gesto do coice conta quadro a quadro: pulado, o giro do corpo dispara */ || s.gib !== this.cut[i] || re.amparo.mexe(i) || (nota && (quem !== 0 || T0 - s.hitT < 0.3 || s.rank === 1)) || (d >= 0 && (v[i] === 1 || d < longe || !!Se || s.up || !!s.gun || s.gunner || this.leva[i] === 1 || S.mente.gente.gestos.has(i))); // cavaleiro, servente e quem leva algo na mão acompanham peças que andam sozinhas
        if (!cheio && this.falta[i] + dt < 0.25 && (this.vez + i) & (d < 0 ? (LOD.alivio ? 7 : 3) : d > mais ? 3 : 1)) {
          const dx = x - P[w], dz = z - P[w + 1]; if (dx || dz) { const g = this.piso(x, z), dy = g - this.base[i]; this.base[i] = g; P[w] = x; P[w + 1] = z; W[i * 5] += dx; W[i * 5 + 1] += dy; W[i * 5 + 2] += dz; this.arrasta(s, dx, dy, dz); }
          this.veloz[i] = s.v; if (!frozen) this.falta[i] += dt; if (d < 0) v[i] = 1; re.apoio.espera(i); return;
        }
        dq = dt + this.falta[i]; if (!frozen) this.falta[i] = 0; v[i] = d < 0 ? 1 : 2; this.como[i] = s.st;
      }
      T9.i = i; T9.j = j; T9.pl = pl; T9.q = q; T9.o = o; T9.C = C; T9.x = x; T9.z = z; T9.f = f; T9.F1 = F1; T9.v0 = v0; T9.l0 = l0; T9.quem = quem; T9.L = L; T9.sob = sob; T9.Se = Se; T9.dq = dq;
      this.gestos(s);
  }
  private gestos(s: Soldier) {
      const { frozen, ter, re, i, j, q, o, C, x, z, f, F1, quem, L, Se, dq } = T9; const {  } = V9;
      this.jeito.fill(0); this.pose(s, this.phase[i] + s.seed * 6); this.etapas(s, i, frozen ? 0 : dq); const solta = s.rank === 1 && (this.larga(s) || ((quem & 2) !== 0 && !s.c.band && s.st === "ok")); if (C?.p && C.joelho && C.u < 0.6 && (s.st === "ok" || s.st === "rout")) this.meio(); this.convive(s, i, frozen ? 0 : dq, x, z, f); this.ronda(s, i, frozen ? 0 : dq, x, z, f); if (F1) { const b = (F1.porta ?? F1.b) && this.fica.has(i) ? F1.porta ?? F1.b : undefined; if (b) { const [u, v] = this.naLona(b, x, z), l = v * b.abre, k = Math.abs(u) > b.w || l < -b.d ? 0 : clamp((b.d + 0.7 - l) / 0.7, 0, 1), t = this.tgt, h = Math.max(0, t[0] - (l < b.d - 0.6 ? 0.36 : 0.5)) * k; if (k && Math.abs(t[2]) < 0.9) { t[0] -= h; t[2] += 0.55 * k * clamp(h / 0.1, 0, 1); for (const j of [9, 12, 15]) t[j] = Math.max(0.12, t[j] - h - 0.08 * k); for (const j of [10, 13, 16]) t[j] += 0.12 * k; if (t[17] > 0.35) t[17] += (0.35 - t[17]) * k; } } } this.react(s, i, dq, x, z, f, frozen); if (quem & 2) re.carga.alvo(s, this.tgt); if (C?.viva) re.chao.alvo(s, this.tgt); if (quem & 1) re.pe.alvo(s, this.tgt, s.v); if (solta) this.embainha(); // debaixo da lona e na porta, abaixado
      const r = 1 - Math.exp(-dq * (s.act === "melee" || (s.gun && s.act !== "idle") ? 18 : s.c.band && this.beat !== null && s.st === "ok" ? 30 : s.v > 0.3 ? (this.fica.has(i) || (this.ativo[i] && !(s.off !== null && s.off.k === "recado")) ? 6 : s.off !== null && s.off.k === "recado" ? 3.5 + 10.5 * this.soc[i * NS + 24] : 14) : 8)), still = s.st === "dead";
      const era = this.antes[i], serve = (!!s.gun || s.gunner || (s.porter && (s.act === "lid" || s.act === "take"))) && s.st === "ok" && !s.up, outro = era !== s.act && !((era === "ram" || era === "hold") && (s.act === "ram" || s.act === "hold") && s.gun?.vara.de === s); if (era !== s.act) { this.antes[i] = s.act; this.muda[i] = 0; } this.muda[i] += dq; if (!frozen && s.gun) this.acena[i] += clamp((s.act === "signal" ? 1 : 0) - this.acena[i], -dq * 1.8, dq * 2); const calma = s.gun ? Math.min(r, 1 - Math.exp(-dq * (3 + (s.act === "ram" || s.act === "hold" || s.act === "bear" ? 15 : 4) * clamp(this.muda[i] / 0.9 - 0.15, 0, 1)))) : r; // um gesto novo começa devagar
      if (!frozen && !still) for (let k = 0; k < NP; k++) q[o + k] += (this.tgt[k] - q[o + k]) * (k > 3 && k < 8 ? (serve && s.v < 0.25 ? Math.min(r, 1 - Math.exp(-dq * 7)) : r) : calma);
      if (!frozen) for (let k = 0; k < (serve ? 2 : 4); k++) this.corpo[i * 4 + k] += ((still ? 0 : this.jeito[k]) - this.corpo[i * 4 + k]) * (1 - Math.exp(-dq * (k < 2 ? 9 : 5))); // o morto parte da pose em que estava
      this.k = this.vis[i] < 0.02 ? 0 : SCALE * (0.94 + s.seed * 0.1);
      this.c = Math.cos(f + q[o + 19]); this.s = Math.sin(f + q[o + 19]); this.wx = this.lugar[i * 2] = x; this.wz = this.lugar[i * 2 + 1] = z; const cama = this.sala?.(x, z) ?? null; { const g = (this.base[i] = cama === null ? ter.at(x, z) : this.visivel!(x, z) - cama), up = s.lift > 0.05 || s.up ? 0 : Math.min(0.32, Math.max(cama ?? 0, this.pile.over(x, z, g))); { const d = (up - this.lift[i]) * (1 - Math.exp(-dq * 9)), t = L ? SOBE * dq : 1; this.lift[i] += d > t ? t : d < -t ? -t : d; } this.wy = g + s.lift + this.lift[i]; } // quem passa por cima dos corpos sobe neles
      { const O = this.onde, e = i * 5; O[e] = x; O[e + 1] = this.wy; O[e + 2] = z; O[e + 3] = this.c; O[e + 4] = this.s; this.veloz[i] = s.v; }
      const fx = this.s, fz = this.c, flat = q[o] < 0.35 && Math.abs(q[o + 2]) > 0.75 ? 1 : 0.35, w = 1 - Math.exp(-dq * 6);
      const reto = (cama ?? 0) > 0, a0 = reto ? 0 : ((ter.at(x + fx * 0.8, z + fz * 0.8) - ter.at(x - fx * 0.8, z - fz * 0.8)) / 1.6) * flat, a1 = reto ? 0 : ((ter.at(x + fz * 0.4, z - fx * 0.4) - ter.at(x - fz * 0.4, z + fx * 0.4)) / 0.8) * flat; // na cama, estrado plano
      this.sf = this.tilt[i * 2] += (a0 - this.tilt[i * 2]) * w; this.ss = this.tilt[i * 2 + 1] += (a1 - this.tilt[i * 2 + 1]) * w; if (Se) this.senta(i, Se, q[o], frozen ? 0 : dq); else this.quadril[i] = NaN; if (L) { if (L.arfa !== null) this.sf = this.tilt[i * 2] = L.arfa; if (L.lado !== null) this.ss = this.tilt[i * 2 + 1] = L.lado; } if (!C && !L && re.ligado && re.apoio.serve(s)) this.sf = this.ss = this.tilt[i * 2] = this.tilt[i * 2 + 1] = 0;

      this.kk = 0.94 + s.seed * 0.1; const passo = this.pisa(s, frozen ? 0 : dq); this.vara(s, frozen ? 0 : dq); if (quem & 3 && !frozen && !still) { if (quem & 1) re.pe.depois(s, q, o, this.tgt); if (quem & 2) re.carga.depois(s, q, o, this.tgt); }
      T9.serve = serve; T9.outro = outro; T9.passo = passo;
      this.tronco(s);
  }
  private tronco(s: Soldier) {
      const { olha, X, Y, Z, re, i, j, pl, q, o, quem, Se } = T9; const { hip, tX, tY, tZ, hYa, hZa, hXb, hYb, hZ2, hXc, hYc, hXd, neck, V1, kp, ERG, PE } = V9;
      const tone = Math.round((s.st === "dead" && s.char > 0 ? 1 - 0.95 * s.char : 1 - 0.6 * s.burn) * 20) / 20; if (Math.abs(tone - this.tone[i]) > 0.02) this.soot(s, tone);
      const lost = s.gib, full = this.k; if (lost !== this.cut[i]) { this.cut[i] = lost; this.stump.a.fill(0, i * 80, i * 80 + 80); this.stump.im.instanceMatrix.needsUpdate = true; } else if (lost) this.stump.im.instanceMatrix.needsUpdate = true;
      const R = quem & 1 ? re.pe.soma(s, q, o) : null, Q = R ? R.q : q, O = R ? 0 : o, pes = R?.pes ?? (quem & 2 ? re.carga.pes(i) : null); // sem abalo, a pose de sempre
      const py = Q[O], pz = Q[O + 1], l = Q[O + 2] + (Se ? clamp(Se.z[1] * 0.65, -0.3, 0.35) + Se.a.assento.arfa * 0.7 : 0), tw = Q[O + 3], cl = Math.cos(l), sl = Math.sin(l), ct = Math.cos(tw), st = Math.sin(tw), dZ = Se ? 0.47 * (sl - Math.sin(Q[O + 2])) : 0, dY = Se ? 0.47 * (cl - Math.cos(Q[O + 2])) : 0;
      const gi = R ? this.corpo[i * 4] + R.gi : this.corpo[i * 4], rl = (R ? this.corpo[i * 4 + 1] + R.rl : this.corpo[i * 4 + 1]) - (Se ? clamp(Se.x[1] * 0.7, -0.35, 0.35) : 0), cr = Math.cos(rl), sr = Math.sin(rl); bota(tZ, st, -ct * sl, ct * cl); bota(tX, ct * cr, st * sl * cr - cl * sr, -st * cl * cr - sl * sr); bota(tY, ct * sr, cl * cr + st * sl * sr, sl * cr - st * cl * sr); bota(hip, gi, py, pz);
      this.put(pl.torso.a, j, hip, tX, tY, tZ); const up = Math.abs(l) > 0.9; this.put(pl.skirt.a, j, hip, up ? tX : X, up ? tY : Y, up ? tZ : Z);
      { const hurt = s.st === "down" || s.st === "dead" || s.st === "evac" || s.hp < 0.95, K0 = this.k; if (!hurt || s.medic) this.k = 0; if (this.k) this.put(this.stain.a, i, at(V1, (s.seed - 0.5) * 0.2, 0.14 + ((s.seed * 13) % 1) * 0.24, 0), tX, tY, this.raso(tZ), s.hp < 0.95 && s.st === "ok" ? 0.75 : 1.1); else this.some(this.stain.a, i); this.k = K0; }
      const tom = Q[O + 20], hl = clamp(l * 0.35, -1.2, 0.45) + (l > 1 ? 0.35 : 0) + Math.abs(tom) * 0.45 + (this.ativo[i] ? this.soc[i * NS + 4] : 0) + (R ? R.cab : 0), hY = l < -1 ? tY : bota(hYa, 0, Math.cos(hl), Math.sin(hl)), hZ = l < -1 ? tZ : bota(hZa, 0, -Math.sin(hl), Math.cos(hl)); at(neck, 0, 0.56, 0);
      const ya = R ? this.hy[i] + R.lado : this.hy[i], ca = Math.cos(ya), sa = Math.sin(ya), ci = Math.cos(tom), si = Math.sin(tom), hX1 = roda(hXb, up ? tX : X, ca, sa), hY1 = roda(hYb, hY, ca, sa), hY2 = tom ? tomba(hYc, hY1, hX1, ci, si) : hY1, hX = tom ? tomba(hXc, hX1, hY1, ci, -si) : hX1, hX0 = tom ? hX : roda(hXd, X, ca, sa); roda(hZ2, hZ, ca, sa); // a cabeça vira para onde ele olha
      const fx = this.faixas(s); this.trocaFaixa(i, fx); if (fx & 96) this.enfaixa(i, fx, hip, tX, tY, tZ);
      if (lost & 1) { this.put(this.stump.a, i * 5, neck, tX, tY, tZ, 1.05); this.k = 0; }
      this.put(this.head.a, i, neck, hX, hY2, hZ2); if (this.hairOn && !(lost & 1)) { const h = hairOf(s); if (h >= 0) this.put(this.hair[h].a, i, neck, hX, hY2, hZ2); }
      if (fx & 1) { this.put(this.wrapH.a, i, neck, hX, hY2, hZ2); this.k = 0; }
      if (s.st === "dead" && s.seed < 0.6) this.put(pl.hat.a, j, [0.35, -0.12, neck[2] * 1.3], X, Y, Z); else this.put(pl.hat.a, j, neck, hX0, hY2, hZ2); this.k = full;
      const lw = py < 0.48 && !(quem & 2 && re.carga.pes(i)) ? re.deitado(py, l) : 0, lie = lw === 1, meio = lw > 0 && lw < 1, kq = lie ? bota(kp, l < 0 ? 0.3 : 1, l < 0 ? 1 : 0.05, 0) : s.up ? ERG : meio ? une(PE, [l < 0 ? 0.3 : 1, l < 0 ? 1 : 0.05, 0], lw) : PE, vira = l < 0 && s.st === "down" && re.ligado ? lw : 0, vs = Math.sin(tw * vira), vc = Math.cos(tw * vira), abre = vira * (sorte(s.name, 77, vez(s)) - 0.5) * 0.18; // `meio`: entre deitado e em pé, um pouco de cada
      const livre = this.destro(s) ? 1 : 0, passa = this.ativo[i] > 0 && this.soc[i * NS + 21] > 0;
      T9.lost = lost; T9.full = full; T9.Q = Q; T9.O = O; T9.pes = pes; T9.py = py; T9.pz = pz; T9.l = l; T9.dZ = dZ; T9.dY = dY; T9.gi = gi; T9.tom = tom; T9.hX = hX; T9.hY2 = hY2; T9.lw = lw; T9.lie = lie; T9.meio = meio; T9.kq = kq; T9.vira = vira; T9.vs = vs; T9.vc = vc; T9.abre = abre; T9.livre = livre; T9.passa = passa;
      this.membro(s, 0); this.membro(s, 1); this.maos9(s);
  }
  private membro(s: Soldier, k: number) {
      const fx = this.had[s.id], { frozen, X, Y, Z, i, j, pl, q, o, L, sob, Se, dq, serve, outro, passo, lost, full, Q, O, pes, py, pz, l, dZ, dY, gi, tom, hX, hY2, lw, lie, meio, kq, vira, vs, vc, abre, livre, passa } = T9; const { hip, tX, tY, tZ, hZ2, neck, Sh, V1, kn, ft, el, hd, H, foot, hp, pol, pc } = V9;
        const sd = k ? 1 : -1, ct = k === livre ? this.cot : 0, dorso = lie || meio || s.up; bota(H, gi + 0.095 * sd, py - 0.02, pz); bota(foot, (s.up ? 0.33 : 0.11) * sd + (lie ? 0.06 * sd : meio ? 0.06 * sd * lw : 0), Q[O + (k ? 7 : 5)] + 0.06, Q[O + (k ? 6 : 4)]); if (vira) { const b = at(V1, 0.095 * sd, -0.02, 0); for (let e = 0; e < 3; e++) H[e] += (b[e] - H[e]) * vira; foot[0] = (foot[0] + abre * sd) * vc + 0.05 * vs; } if (pes) { foot[0] = pes[k * 3]; foot[1] = pes[k * 3 + 1] + 0.06; foot[2] = pes[k * 3 + 2]; }
        if (Se) { const E = this.horses.estribo(Se, k, this.k || SCALE), X = E[0] - this.wx, Z = E[2] - this.wz; foot[0] = (X * this.c - Z * this.s) / this.k; foot[1] = (E[1] - this.wy) / this.k + 0.075; foot[2] = (X * this.s + Z * this.c) / this.k - 0.1; }
        if (k && passo > 0) { foot[0] += 0.32 * passo; foot[1] += 0.07 * Math.sin(Math.PI * passo); foot[2] += 0.05 * passo; }
        this.ik(H, foot, TH, SH, dorso ? bota(pol, kq[0] * sd * vc + kq[1] * vs, kq[1] * vc - kq[0] * sd * vs, kq[2]) : k && passo > 0 ? bota(pol, 0.8 * passo, 0.15, 1) : kq, kn, ft); const noLeg = lost & (8 << k), noArm = lost & (2 << k), hL = half(s, 2 + k), hA = half(s, k); if (noLeg) { this.put(this.stump.a, i * 5 + 3 + k, hL ? kn : H, X, Y, Z, hL ? 1 : 1.35); if (!hL) this.k = 0; } this.bone(pl.thigh.a, j * 2 + k, H, kn, Z); if (fx & (8 << k)) { if (s.seed < 0.5) this.bone(this.wrapL.a, i * 4 + 2 + k, H, kn, Z, 1.14); else this.bone(this.wrapL.a, i * 4 + 2 + k, kn, ft, Z, 0.95); } if (noLeg) this.k = 0; this.bone(pl.shin.a, j * 2 + k, kn, ft, lie ? (vira ? [vs, vc, 0.4] : [0, l < 0 ? 1 : -0.6, 0.4]) : meio ? une(Z, [0, l < 0 ? 1 : -0.6, 0.4], lw) : Z); this.k = full;
        at(Sh, 0.205 * sd, 0.47, 0); bota(hp, Q[O + 8 + k * 3], Q[O + 9 + k * 3], Q[O + 10 + k * 3]); const ou = this.corpo[i * 4 + 2 + k];
        if (Se) { hp[1] += k === livre ? dY - Se.a.assento.sobe * 0.8 : dY; hp[2] += dZ; } // as mãos vão com o tronco inclinado
        let polo: V3 | null = null; if (serve && !lost) {
          const g: V3 = k ? [this.tgt[11], this.tgt[12], this.tgt[13]] : [this.tgt[8], this.tgt[9], this.tgt[10]], L = (this.nova ? 0.1 : 0.12) * sd, orelha: V3 = [neck[0] + hX[0] * L + hY2[0] * 0.113 - hZ2[0] * 0.012, neck[1] + hX[1] * L + hY2[1] * 0.113 - hZ2[1] * 0.012, neck[2] + hX[2] * L + hY2[2] * 0.113 - hZ2[2] * 0.012], tapa = this.jeito[2 + k] > 0.5;
          if (tapa) for (let e = 0; e < 3; e++) g[e] = orelha[e]; else if (this.mw[k] > 0) for (let e = 0; e < 3; e++) g[e] += (this.mv[k][e] - g[e]) * this.mw[k];
          const rit = tapa ? 1.05 + s.seed * 0.2 : s.act === "idle" ? 1.1 + s.seed * 0.25 : s.act === "ram" || s.act === "hold" || s.act === "staff" ? 0.75 : s.act === "lid" || s.act === "take" ? 0.85 : 0.95;
          const [m, c] = this.bracos.mover(i, k, frozen ? 0 : dq, g, outro, s.act === "cord" || s.act === "signal" || this.mw[k] > 0.5, rit, Sh, { hip, X: tX, Y: tY, Z: tZ, nuca: neck, topo: hY2 }, (() => { const w = clamp((hp[1] - Sh[1] + 0.4) / 0.45, 0, 1), u = w * w * (3 - 2 * w); return s.act === "cord" && k ? [0.4, -0.6, -0.8] as V3 : tapa || u > 0.6 || (s.act === "idle" && s.v < 0.25) ? [(0.22 + 0.14 * u) * sd, -0.8 - 0.1 * u, -0.6 + 0.94 * u] as V3 : [0.7 * sd, -0.8, -0.35] as V3; })()); // com o braço baixo, o cotovelo fica atrás; com a mão no alto, embaixo dela
          polo = c; for (let e = 0; e < 3; e++) { hp[e] = m[e]; q[o + 8 + k * 3 + e] = m[e]; } const perto = Math.hypot(m[0] - orelha[0], m[1] - orelha[1], m[2] - orelha[2]); this.corpo[i * 4 + 2 + k] = perto < 0.24 ? 1 - clamp((perto - 0.03) / 0.21, 0, 1) : 0;
          const H = s.gun ? VARA.get(s.gun) : undefined; if (H && H.de === s) { H.w[k] = this.mw[k] * clamp((this.bracos.chegou - 0.3) / 0.695, 0, 1); }
        } else { if (!k) this.bracos.esquece(i); if (this.mw[k] > 0.02) for (let e = 0; e < 3; e++) hp[e] += (this.mv[k][e] - hp[e]) * this.mw[k]; }
        if (ou > 0.02 && !polo) { const L = (this.nova ? 0.1 : 0.12) * sd; for (let e = 0; e < 3; e++) hp[e] += (neck[e] + hX[e] * L + hY2[e] * 0.113 - hZ2[e] * 0.012 - hp[e]) * ou; } // a palma vai à orelha, onde quer que a cabeça esteja
        const co: V3 = polo ?? (lie && l > 0 ? [sd, 0.1, -0.1] : lie ? this.deCostas(sd, tX, tY, tZ) : k === 0 && tom && !lie ? [-0.95, -0.55, -0.3] : bota(pc, sd * (0.7 - 0.2 * ou - 0.38 * ct), -0.8 + 0.1 * ou - 0.1 * ct, -0.35 + 0.85 * ou - 0.15 * ct)); this.ik(Sh, hp, UA, FA, meio && l > 0 && !polo ? une(co, [sd, 0.1, -0.1], lw) : co, el, hd); if (noArm) { this.put(this.stump.a, i * 5 + 1 + k, hA ? el : Sh, X, Y, Z, hA ? 0.8 : 1); if (!hA) this.k = 0; } this.bone(pl.uarm.a, j * 2 + k, Sh, el, Z); if (fx & (2 << k)) { if (s.seed < 0.6) this.bone(this.wrapL.a, i * 4 + k, Sh, el, Z, 0.82); else this.bone(this.wrapL.a, i * 4 + k, el, hd, Z, 0.72); } if (noArm) this.k = 0; this.bone(pl.farm.a, j * 2 + k, el, hd, Z); this.put(this.hand.a, i * 2 + k, hd, X, Y, Z); this.k = full;
        if (Se) { this.pes[k] = this.fora(ft[0] + 0.02 * sd, ft[1] - 0.075, ft[2] + 0.1); if (k === livre) this.redea = this.fora(hd[0], hd[1] - 0.03, hd[2] + 0.05); if (k) this.horses.monta(sob!, [this.pes[0], this.pes[1]], this.redea); }
        if (k === (passa ? livre : 1 - livre)) if (!passa && (s.act !== "rest" || s.mood || s.st !== "ok")) this.some(this.cig.a, i); else { const K0 = this.k; const w = passa ? 0.06 / FA : 0; const cart = passa && this.soc[i * NS + 21] === 2; if (!cart && passa) { this.k = 0; this.put(this.cart.a, i, hd, X, Y, Z); this.k = K0; } this.put((cart ? this.cart : this.cig).a, i, w ? [hd[0] + (hd[0] - el[0]) * w, hd[1] + (hd[1] - el[1]) * w - 0.02, hd[2] + (hd[2] - el[2]) * w] : hd, X, Y, Z); this.k = K0; } // o cigarro na boca do trincheirado, ou o que ele passa ao camarada
  }
  private maos9(s: Soldier) {
      const { frozen, T0, X, Y, Z, re, i, j, C, v0, l0, quem, L, dq, Q, O, dZ, dY } = T9; const { gX, gY, gZ, gO } = V9;
      const gp = Q[O + 17], gw = Q[O + 18], cp = Math.cos(gp), spn = Math.sin(gp), cw = Math.cos(gw), sw = Math.sin(gw); bota(gZ, sw * cp, spn, cw * cp); bota(gY, -sw * spn, cp, -cw * spn); bota(gX, cw, 0, -sw); bota(gO, Q[O + 14], Q[O + 15] + dY, Q[O + 16] + dZ);
      const dig = s.act === "dig" && s.st === "ok", sack = s.act === "bag" && s.st === "ok" && (T0 + s.seed * 50) * 0.42 % 1 < 0.82, off = s.rank === 1, flag = s.rank === 2 && s.st === "ok";
      const K = this.k;
      if (sack) this.put(this.sack.a, i, gO, gX, gY, gZ); else this.some(this.sack.a, i); if (s.porter && s.act === "haul" && s.st === "ok") this.put(this.crate.a, i, gO, gX, gY, gZ); else this.some(this.crate.a, i); if (!dig && s.act !== "bag" && !off && !flag && !s.medic && !s.up && !(s.c.cav && this.doCavalo(i)) && !s.gun && !s.c.band && s.lift < 0.05 && s.st !== "evac") this.put(this.rifle.a, i, gO, gX, gY, gZ); else this.some(this.rifle.a, i); if (dig) this.put(this.shovel.a, i, gO, gX, gY, gZ); else this.some(this.shovel.a, i); if (off && !s.c.band && !dig && s.act !== "bag" && !caido(s)) this.put(this.sabre.a, i, gO, gX, gY, gZ); else this.some(this.sabre.a, i); if (s.c.cav) { this.k = (s.up || this.doCavalo(i)) && !off && !flag ? K : 0; this.put(this.lance.a, j, gO, gX, gY, gZ); this.k = K; }
      this.leva[i] = 0; if (s.off?.k === "balde") this.poeBalde(s, O, X); this.ferramenta(s, O, X, Y, Z);
      if (s.c.band) { const m = INSTR.indexOf(PLAYS[j % PLAYS.length]); if (s.lift > 0.05 || s.st === "evac" || (s.st === "down" && s.crawl)) this.k = 0; this.put(this.instr[m].a, j, gO, gX, gY, gZ); if ((m !== 1 && m !== 2 && m !== 4) || s.st !== "ok") this.k = 0; for (const h of [0, 1]) { if (h === 0 && m !== 2) { const K0 = this.k; this.k = 0; this.some(this.stick.a, j * 2); this.k = K0; continue; } const a = h ? 0.35 : -0.35, c1 = Math.cos(0.45), s1 = Math.sin(0.45); this.put(this.stick.a, j * 2 + h, [Q[O + (h ? 11 : 8)], Q[O + (h ? 12 : 9)], Q[O + (h ? 13 : 10)]], [Math.cos(a), 0, Math.sin(a)], [-Math.sin(a) * s1, c1, Math.cos(a) * s1], [-Math.sin(a) * c1, -s1, Math.cos(a) * c1]); } this.k = K; }
      if (s.st === "dead") this.birth(s); else if (C?.viva) re.chao.volta(s, frozen ? 0 : dq); else if (C?.p) this.ergue(s, C, frozen ? 0 : dq); else if (re.amparo.mexe(i)) re.amparo.veste(s, frozen ? 0 : dq); else if (!(s.st === "down" && quem & 2 && re.carga.puxa(s, frozen ? 0 : dq)) && !L && re.ligado) re.apoio.deita(s, frozen ? 0 : dq); s.v = v0; s.lift = l0;
  }
  update(alpha: number, dt: number, player: Side | -1, frozen: boolean, fog = false) {
    const olha = this.olhou; this.olhou = false; this.horses.vez = olha ? this.vez : -1;
    this.al = alpha; this.quadro = dt; if (this.muda.length !== this.vis.length) { this.corpo = new Float32Array(this.vis.length * 4); this.muda = new Float32Array(this.vis.length); this.onde = new Float32Array(this.vis.length * 5); { const n = this.vis.length; this.base = new Float32Array(n); this.viu = new Uint8Array(n); this.falta = new Float32Array(n); this.lugar = new Float64Array(n * 2); this.leva = new Uint8Array(n); } this.solta = new Float32Array(this.vis.length); this.acena = new Float32Array(this.vis.length); this.pega = new Float32Array(this.vis.length); this.anterior = new Float32Array(this.vis.length); this.deita = new Float32Array(this.vis.length); this.apoia = new Float32Array(this.vis.length); this.veloz = new Float32Array(this.vis.length); this.bracos.tamanho(this.vis.length); } if (this.lift.length !== this.vis.length) { this.lift = new Float32Array(this.vis.length); this.quadril = new Float32Array(this.vis.length).fill(NaN); this.fallen.off = (tag) => { this.pile.remove(tag); this.mortos.delete(tag); }; } T9.busy = T9.rush = 0; for (const g of this.rag) if (g && !g.still && !g.vivo) T9.busy++;
    this.horses.update(alpha, frozen ? 0 : dt, player, this.vis, frozen); const S = this.sim, T0 = S.t, ter = S.ter, X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1];
    { const L = S.mente.gente.conversas; this.par.fill(-1); for (let k = 0; k < L.length; k++) this.par[L[k].a.id] = this.par[L[k].b.id] = k; }
    { this.da.clear(); if (this.recebe.size) for (const k of this.recebe.keys()) if (!S.mente.gente.gestos.has(k)) this.recebe.delete(k); for (const [k, g] of S.mente.gente.gestos) { if (g.k !== "passa") continue; let c = this.recebe.get(k); if (c?.g !== g) { let r = -1, m = 0.6; S.near(g.x, g.z, 1, (o) => { const d = Math.hypot(o.x - g.x, o.z - g.z); if (o.id !== k && d < m) { m = d; r = o.id; } }); this.recebe.set(k, (c = { g, r })); } if (c.r >= 0) this.da.set(c.r, k); } } // quem está recebendo algo, e de quem
    { const L = S.mente.noticia.avisos; for (const k of this.avisou) this.aviso[k] = -1; this.avisou.length = 0; for (let k = 0; k < L.length; k++) if (T0 - L[k].t < 3) { this.aviso[L[k].s.id] = k; this.avisou.push(L[k].s.id); } }
    this.re.alfa = alpha; this.re.comeca(dt, frozen, this.camera); const re = this.re; // as peças ainda são as do último quadro: é delas que a queda nasce
    T9.alpha = alpha; T9.dt = dt; T9.player = player; T9.frozen = frozen; T9.fog = fog; T9.olha = olha; T9.S = S; T9.T0 = T0; T9.ter = ter; T9.X = X; T9.Y = Y; T9.Z = Z; T9.re = re;
    for (const s of S.men) this.homem(s);
    for (const s of this.trocados) s.up = !s.up; this.trocados.length = 0;
    this.tools.forEach((p, k) => { p.im.count = this.nTool[k]; if (this.nTool[k]) p.im.instanceMatrix.needsUpdate = true; this.nTool[k] = 0; });
    for (const p of this.pool) for (const k of Object.values(p)) (k as Pool).im.instanceMatrix.needsUpdate = true;
    if (this.hairOn) for (const p of this.hair) p.im.instanceMatrix.needsUpdate = true;
    for (const p of [this.stain, this.sack, this.crate, this.cig, this.cart, this.head, this.hand, this.rifle, this.shovel, this.sabre, this.wrapH, this.wrapL, this.lance, this.stick, ...this.instr]) p.im.instanceMatrix.needsUpdate = true; if (this.comT) this.wrapT.im.instanceMatrix.needsUpdate = true;
  }
}
