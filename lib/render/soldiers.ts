import * as THREE from "three";
import type { Sim } from "../sim/sim";
import { CRAWL } from "../sim/sim";
import type { Side, Soldier } from "../sim/types";
import { angDiff, clamp } from "../sim/rng";
import { INSTR, PLAYS } from "../sim/band";
import { mergeGeometries, paint } from "./ground";
import { Fallen } from "./fallen";
import { Horses } from "./horses";
import { LOD, lod } from "./detail";
import { GUN_A, GUN_B, HEAD, J, Pile, Rag } from "./ragdoll";

// Cada soldado é um esqueleto mínimo resolvido por cinemática inversa: mãos seguem a arma, pés seguem o chão.
// Parâmetros interpolados (espaço local, +z = frente):
const P = { py: 0, pz: 1, lean: 2, twist: 3, lfz: 4, lfy: 5, rfz: 6, rfy: 7, lx: 8, ly: 9, lz: 10, rx: 11, ry: 12, rz: 13, gx: 14, gy: 15, gz: 16, gp: 17, gw: 18 } as const;
const NP = 19, TH = 0.45, SH = 0.46, UA = 0.29, FA = 0.28, SCALE = 1.12;
type V3 = [number, number, number];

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
/** O membro sai inteiro ou só da junta para baixo? Vale para o corpo e para o pedaço. */
export const half = (s: Soldier, k: number) => ((s.seed * 1024) >> k) % 2 === 1;
/** Lança de 2,7 m com a bandeirola vermelha e branca; a mão fica no meio da haste. */
const lanceGeo = () => join([paint(new THREE.CylinderGeometry(0.014, 0.017, 2.7, 6).rotateX(Math.PI / 2).translate(0, 0, 0.35), 0x6b4a2c), paint(new THREE.ConeGeometry(0.026, 0.28, 5).rotateX(Math.PI / 2).translate(0, 0, 1.84), 0xd0d3d0), box(0.012, 0.15, 0.42, 0, 0.08, 1.42, 0xb3271d), box(0.012, 0.15, 0.42, 0, -0.07, 1.42, 0xe8e2d0)]);
/** Faixa suja de sangue: em volta da cabeça ou de um membro. */
const headWrap = () => join([paint(new THREE.CylinderGeometry(0.108, 0.114, 0.075, 12).scale(1, 1, 1.06).translate(0, 0.165, -0.002), 0xd9cfb8), paint(new THREE.CylinderGeometry(0.102, 0.11, 0.05, 12).rotateZ(0.22).translate(0, 0.205, -0.004), 0xcabfa6), ball(0.1, 1, 0.5, 1.05, 0.21, 0xcfc5ae, -0.004), paint(new THREE.SphereGeometry(0.045, 7, 5).scale(0.5, 0.95, 1).translate(0.092, 0.18, 0.045), 0x6f0f0a), paint(new THREE.SphereGeometry(0.02, 6, 4).scale(0.5, 2.2, 1).translate(0.094, 0.13, 0.05), 0x5e0905), box(0.03, 0.1, 0.012, -0.03, 0.13, -0.118, 0xcabfa6)]);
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
const stickGeo = () => join([paint(new THREE.CylinderGeometry(0.009, 0.012, 0.34, 5).rotateX(1.5708).translate(0, 0, 0.14), 0xd2b27c), paint(new THREE.SphereGeometry(0.018, 6, 5).translate(0, 0, 0.31), 0xe8dcc0)]);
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

export class Soldiers {
  fallen = new Fallen((u) => this.body(u), UNI); step: ((s: Soldier, x: number, z: number, face: number, left: boolean) => void) | null = null;
  private body(u: number): Pool[] { const p = this.pool[u]; return [p.torso, p.skirt, p.hat, p.thigh, p.shin, p.uarm, p.farm, this.head, this.hand, this.rifle, this.sabre, this.stain, this.stump, this.wrapH, this.wrapL]; }
  /** Deixa no chão o corpo do homem `id`, como foi desenhado pela última vez. */
  keep(id: number) {
    const s = this.sim.men[id], u = uni(s), at = this.floor, g = this.rag[id] ?? this.birth(s); if (g && !g.drawn) { if (!g.still) g.settle(at, this.pile); this.corpse(s, g, this.cut[id]); }
    this.fallen.add(u, this.li[id], id, this.tone[id], g?.tag ?? 0, at); this.rag[id] = undefined; this.pose(s, 0); this.q.set(this.tgt, id * NP);
  }
  // ---------- mortos: ragdoll ----------
  private rag: (Rag | undefined)[] = []; private blow = new Map<number, [number, number, number]>(); readonly pile = new Pile(); private lift = new Float32Array(0); private floor = (x: number, z: number) => Math.max(-0.35, this.sim.ter.at(x, z)); // na água, o corpo boia
  /** De onde veio o golpe fatal; o corpo usa isso no primeiro quadro da queda. */
  fell(id: number, dx: number, dz: number, f: number) { this.blow.set(id, [dx, dz, f]); }
  /** Onde o corpo parou; nulo enquanto cai. */
  rest(s: Soldier) { const g = this.rag[s.id]; return g?.still ? { x: g.p[0], z: g.p[2] } : null; }
  /** Um estouro joga longe também quem já estava morto. */
  toss(x: number, z: number, R: number) { for (const g of this.rag) if (g) { const dx = g.p[0] - x, dz = g.p[2] - z, d = Math.hypot(dx, dz); if (d < R) { this.pile.remove(g.tag); g.hit(dx / (d || 1), dz / (d || 1), 0.9 * (1 - d / R), Math.random); } } }
  /** O chão mudou: os corpos dali voltam a cair até achar apoio. */
  refit(near: Set<number>) { for (const g of this.rag) if (g?.still && near.has(this.sim.ter.idx(g.p[0], g.p[2]))) { this.pile.remove(g.tag); g.wake(); } }
  /** Lê as juntas do último desenho do soldado, vivo, e entrega o corpo à física. */
  private birth(s: Soldier): Rag | undefined {
    const i = s.id, j = this.li[i], pl = this.pool[uni(s)], T = pl.torso.a, o = j * 16, k = Math.hypot(T[o], T[o + 1], T[o + 2]); if (k < 0.5) return undefined;
    const g = new Rag(k, s.seed < 0.6), b = this.blow.get(i), P = (q: number, a: Float32Array, e: number, x = 0, y = 0, z = 0) => { e *= 16; g.set(q, a[e + 12] + a[e] * x + a[e + 4] * y + a[e + 8] * z, a[e + 13] + a[e + 1] * x + a[e + 5] * y + a[e + 9] * z, a[e + 14] + a[e + 2] * x + a[e + 6] * y + a[e + 10] * z); };
    P(J.hip, T, j); P(J.neck, T, j, 0, 0.56); P(J.head, T, j, 0, 0.56 + HEAD); P(J.hat, T, j, 0, 0.56 + 0.24);
    for (const e of [0, 1]) { const d = e ? 1 : -1; P(J.shL + e, T, j, 0.205 * d, 0.47); P(J.hL + e, T, j, 0.095 * d, -0.02); P(J.elL + e, pl.farm.a, j * 2 + e); P(J.haL + e, pl.farm.a, j * 2 + e, 0, -FA); P(J.knL + e, pl.shin.a, j * 2 + e); P(J.ftL + e, pl.shin.a, j * 2 + e, 0, -SH); }
    const q = this.q, w = i * NP, cp = Math.cos(q[w + 17]), G: V3 = [Math.sin(q[w + 18]) * cp, Math.sin(q[w + 17]), Math.cos(q[w + 18]) * cp], c = Math.cos(s.face), n = Math.sin(s.face), gy = Math.max(q[w + 15], 0.1), y0 = this.sim.ter.at(s.x, s.z), gun = (e: number, u: number) => { const x = q[w + 14] + G[0] * u, y = gy + G[1] * u, z = q[w + 16] + G[2] * u; g.set(e, s.x + (x * c + z * n) * k, y0 + y * k, s.z + (-x * n + z * c) * k); }; gun(J.butt, -GUN_A); gun(J.muz, GUN_B);
    g.all(Math.sin(s.face) * s.v * 0.8, 0, Math.cos(s.face) * s.v * 0.8); if (b) g.hit(b[0], b[1], b[2], Math.random); this.blow.delete(i); this.rag[i] = g; return g;
  }
  /** Escreve o corpo nas mesmas malhas do soldado vivo. */
  private corpse(s: Soldier, g: Rag, lost = s.gib) {
    const i = s.id, j = this.li[i], pl = this.pool[uni(s)], p = g.p, k = g.k, X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1], hide: V3 = [0, -50, 0], v = (a: number): V3 => [(p[a * 3] - p[0]) / k, (p[a * 3 + 1] - p[1]) / k, (p[a * 3 + 2] - p[2]) / k], sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    this.c = 1; this.s = this.sf = this.ss = 0; this.wx = p[0]; this.wy = p[1]; this.wz = p[2]; this.k = k;
    const hip: V3 = [0, 0, 0], neck = v(J.neck), tY = unit(neck), tZ = unit(cross(sub(v(J.shR), v(J.shL)), tY)), tX = cross(tY, tZ), at = (a: number, b: number, c: number): V3 => [0, 1, 2].map((e) => tX[e] * a + tY[e] * b + tZ[e] * c) as V3;
    const hY = unit(sub(v(J.head), neck)), hX = unit(cross(hY, tZ)), hZ = cross(hX, hY); this.cut[i] = lost; this.stump.a.fill(0, i * 80, i * 80 + 80);
    const pX = unit(sub(v(J.hR), v(J.hL))), pZ = unit(cross(pX, tY)), pY = cross(pZ, pX); this.put(pl.torso.a, j, hip, tX, tY, tZ); this.put(pl.skirt.a, j, hip, pX, pY, pZ); this.put(this.stain.a, i, at((s.seed - 0.5) * 0.2, 0.14 + ((s.seed * 13) % 1) * 0.24, 0), tX, tY, tZ, 1.1);
    if (lost & 1) { this.put(this.stump.a, i * 5, neck, tX, tY, tZ, 1.05); this.k = 0; } this.put(this.head.a, i, neck, hX, hY, hZ); if (this.hairOn) { const h = hairOf(s); if (h >= 0) this.put(this.hair[h].a, i, neck, hX, hY, hZ); } if (s.scar & 1) this.put(this.wrapH.a, i, neck, hX, hY, hZ); this.k = k;
    if (g.hatOff) { const h = v(J.hat), a = s.seed * 40, t = 0.25 + s.seed; this.put(pl.hat.a, j, [h[0], h[1] - 0.18, h[2]], [Math.cos(a), 0, -Math.sin(a)], [Math.sin(a) * Math.sin(t) * 0.3, 1, Math.cos(a) * Math.sin(t) * 0.3], [Math.sin(a), 0, Math.cos(a)]); } else { if (lost & 1) this.k = 0; this.put(pl.hat.a, j, neck, hX, hY, hZ); this.k = k; }
    for (const e of [0, 1]) {
      const H = v(J.hL + e), kn = v(J.knL + e), ft = v(J.ftL + e), S = v(J.shL + e), el = v(J.elL + e), hd = v(J.haL + e), noLeg = lost & (8 << e), noArm = lost & (2 << e), hL = half(s, 2 + e), hA = half(s, e);
      if (noLeg) { this.put(this.stump.a, i * 5 + 3 + e, hL ? kn : H, X, Y, Z, hL ? 1 : 1.35); if (!hL) this.k = 0; } this.bone(pl.thigh.a, j * 2 + e, H, kn, pZ); if (s.scar & (8 << e)) { if (s.seed < 0.5) this.bone(this.wrapL.a, i * 4 + 2 + e, H, kn, tZ, 1.14); else this.bone(this.wrapL.a, i * 4 + 2 + e, kn, ft, tZ, 0.95); } if (noLeg) this.k = 0; this.bone(pl.shin.a, j * 2 + e, kn, ft, pZ); this.k = k;
      if (noArm) { this.put(this.stump.a, i * 5 + 1 + e, hA ? el : S, X, Y, Z, hA ? 0.8 : 1); if (!hA) this.k = 0; } this.bone(pl.uarm.a, j * 2 + e, S, el, tZ); if (s.scar & (2 << e)) { if (s.seed < 0.6) this.bone(this.wrapL.a, i * 4 + e, S, el, tZ, 0.82); else this.bone(this.wrapL.a, i * 4 + e, el, hd, tZ, 0.72); } if (noArm) this.k = 0; this.bone(pl.farm.a, j * 2 + e, el, hd, tZ); this.put(this.hand.a, i * 2 + e, hd, X, Y, Z); this.k = k;
    }
    const A = v(J.butt), gZ = unit(sub(v(J.muz), A)), gX = unit(cross(Math.abs(gZ[1]) > 0.95 ? tX : [s.seed - 0.5, 1, 0.2], gZ)), gY = cross(gZ, gX), gO: V3 = [A[0] + gZ[0] * GUN_A, A[1] + gZ[1] * GUN_A, A[2] + gZ[2] * GUN_A], off = s.rank === 1, show = (q: Pool, e: number, on: boolean) => { this.k = on ? k : 0; this.put(q.a, e, on ? gO : hide, gX, gY, gZ); this.k = k; };
    show(this.sack, i, false); show(this.crate, i, false); show(this.shovel, i, false); show(this.cig, i, false); show(this.rifle, i, !off && !s.medic && !s.gun && !s.c.band && !s.c.cav); show(this.sabre, i, off && !s.c.band); if (s.c.cav) show(this.lance, j, !off); if (s.c.band) { show(this.instr[INSTR.indexOf(PLAYS[j % PLAYS.length])], j, true); show(this.stick, j * 2, false); show(this.stick, j * 2 + 1, false); }
    this.stump.im.instanceMatrix.needsUpdate = true; g.drawn = g.still;
  }
  group = new THREE.Group(); sim: Sim; q: Float32Array; phase: Float32Array; vis: Float32Array; tilt: Float32Array; jo: Float32Array; hy: Float32Array; lx: Float32Array; lz: Float32Array; lT: Float32Array;
  private pool: { torso: Pool; skirt: Pool; hat: Pool; thigh: Pool; shin: Pool; uarm: Pool; farm: Pool }[] = [];
  private head: Pool; private hand: Pool; private rifle: Pool; private shovel: Pool; private sabre: Pool; private stain: Pool; private sack: Pool; private crate: Pool; private cig: Pool; private gone: Uint8Array; private li: number[] = [];
  private c = 1; private s = 0; private wx = 0; private wy = 0; private wz = 0; private k = 1; private sf = 0; private ss = 0;
  private hair: Pool[] = []; private hairOn = false;
  private tgt = new Float32Array(NP); private stump: Pool; private tone: Float32Array; private skin: THREE.Color[] = []; private cut = new Uint8Array(0); private wrapH: Pool; private wrapL: Pool; private had: Uint8Array; private lance: Pool; horses: Horses; private instr: Pool[] = []; private stick!: Pool;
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
    this.q = new Float32Array(n * NP); this.phase = new Float32Array(n); this.vis = new Float32Array(n).fill(1); this.tilt = new Float32Array(n * 2); this.jo = new Float32Array(n); this.hy = new Float32Array(n); this.lx = new Float32Array(n); this.lz = new Float32Array(n); this.lT = new Float32Array(n);
    const cnt = new Array<number>(UNI.length).fill(0); this.gone = new Uint8Array(n); for (const s of sim.men) { this.li.push(cnt[uni(s)]++); if (s.st === "gone") this.vis[s.id] = 0; }
    this.stain = new Pool(stainGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), n, this.group); this.stain.im.castShadow = false;
    for (const sd of cnt.keys()) { const g = parts(sd), N = Math.max(1, cnt[sd]), G = this.group; this.pool.push({ torso: new Pool(g.torso, mat, N, G), skirt: new Pool(g.skirt, mat, N, G), hat: new Pool(g.hat, mat, N, G), thigh: new Pool(g.thigh, mat, N * 2, G), shin: new Pool(g.shin, mat, N * 2, G), uarm: new Pool(g.uarm, mat, N * 2, G), farm: new Pool(g.farm, mat, N * 2, G) }); }
    const white = new THREE.Color(1, 1, 1); for (const p of this.pool) for (const k of Object.values(p)) (k as Pool).im.setColorAt(0, white);
    this.stump = new Pool(stumpGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), n * 5, this.group); this.stump.a.fill(0); this.stump.im.castShadow = false; this.tone = new Float32Array(n).fill(1); this.cut = new Uint8Array(n);
    this.wrapH = new Pool(headWrap(), mat, n, this.group); this.wrapL = new Pool(limbWrap(), mat, n * 4, this.group); this.wrapH.a.fill(0); this.wrapL.a.fill(0); this.wrapL.im.castShadow = false; this.had = new Uint8Array(n); this.lance = new Pool(lanceGeo(), metal, Math.max(1, cnt[12], cnt[13]), this.group); this.lance.a.fill(0); for (const q of instrGeo()) { const p = new Pool(q, metal, Math.max(1, cnt[14]), this.group); p.a.fill(0); this.instr.push(p); } this.stick = new Pool(stickGeo(), mat, Math.max(2, cnt[14] * 2), this.group); this.stick.a.fill(0); this.stick.im.castShadow = false; this.horses = new Horses(sim); this.group.add(this.horses.group);
    this.sack = new Pool(sackGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), n, this.group);
    this.crate = new Pool(crateGeo(), mat, n, this.group); this.cig = new Pool(cigGeo(), mat, n, this.group); this.cig.im.castShadow = false;
    for (const f of HAIR) { const p = new Pool(f(), mat, n, this.group); p.a.fill(0); p.im.castShadow = false; p.im.visible = false; this.hair.push(p); }
    for (const s of sim.men) { const c = HAIRC[Math.floor((s.seed * 7919) % 1 * (s.side ? 4 : 6))]; for (const p of this.hair) p.im.setColorAt(s.id, c); }
    this.head = new Pool(skinHead(), mat, n, this.group); this.hand = new Pool(handGeo(), mat, n * 2, this.group);
    this.rifle = new Pool(rifleGeo(), metal, n, this.group); this.shovel = new Pool(shovelGeo(), metal, n, this.group); this.sabre = new Pool(sabreGeo(), metal, n, this.group); this.hand.im.castShadow = this.shovel.im.castShadow = this.sabre.im.castShadow = false;
    for (const s of sim.men) {
      const pal = SKIN[s.side], col = pal[Math.floor(s.seed * 97) % pal.length]; this.skin[s.id] = col; this.head.im.setColorAt(s.id, col); this.hand.im.setColorAt(s.id * 2, col); this.hand.im.setColorAt(s.id * 2 + 1, col);
      this.pose(s, 0); this.q.set(this.tgt, s.id * NP);
    }
  }

  /** Refaz todas as malhas no nível gráfico atual (`LOD`), mantendo as instâncias: troca de qualidade sem reiniciar a batalha. */
  regeo() {
    const set = (p: Pool, g: THREE.BufferGeometry) => { p.im.geometry.dispose(); p.im.geometry = g; };
    this.pool.forEach((p, u) => { const g = parts(u); set(p.torso, g.torso); set(p.skirt, g.skirt); set(p.hat, g.hat); set(p.thigh, g.thigh); set(p.shin, g.shin); set(p.uarm, g.uarm); set(p.farm, g.farm); });
    set(this.head, skinHead()); set(this.hand, handGeo()); set(this.rifle, rifleGeo()); set(this.shovel, shovelGeo()); set(this.sabre, sabreGeo()); set(this.stain, stainGeo()); set(this.stump, stumpGeo()); set(this.wrapH, headWrap()); set(this.wrapL, limbWrap());
    set(this.lance, lanceGeo()); instrGeo().forEach((g, k) => set(this.instr[k], g)); set(this.stick, stickGeo()); set(this.sack, sackGeo()); set(this.crate, crateGeo()); set(this.cig, cigGeo());
    this.fallen.regeo(); for (const g of this.rag) if (g) g.drawn = false; this.horses.regeo(); this.hairOn = LOD.top; for (const p of this.hair) { p.a.fill(0); p.im.instanceMatrix.needsUpdate = true; p.im.visible = LOD.top; }
  }

  private put(a: Float32Array, i: number, o: V3, X: V3, Y: V3, Z: V3, k = 1) {
    const { c, s } = this, K = this.k * k; i *= 16;
    for (let j = 0; j < 3; j++) { const v = j === 0 ? X : j === 1 ? Y : Z; a[i + j * 4] = (v[0] * c + v[2] * s) * K; a[i + j * 4 + 1] = v[1] * K; a[i + j * 4 + 2] = (-v[0] * s + v[2] * c) * K; a[i + j * 4 + 3] = 0; }
    const ks = this.k * SCALE ** 0, y = o[1] + (o[2] * this.sf + o[0] * this.ss);
    a[i + 12] = this.wx + (o[0] * c + o[2] * s) * ks; a[i + 13] = this.wy + y * ks; a[i + 14] = this.wz + (-o[0] * s + o[2] * c) * ks; a[i + 15] = 1;
  }
  private bone(a: Float32Array, i: number, A: V3, B: V3, f: V3, k = 1) {
    const y: V3 = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], l = Math.hypot(...y) || 1; y[0] /= l; y[1] /= l; y[2] /= l;
    const d = f[0] * y[0] + f[1] * y[1] + f[2] * y[2], z: V3 = [f[0] - y[0] * d, f[1] - y[1] * d, f[2] - y[2] * d], m = Math.hypot(...z) || 1; z[0] /= m; z[1] /= m; z[2] /= m;
    this.put(a, i, A, [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]], y, z, k);
  }
  private ik(A: V3, T: V3, l1: number, l2: number, pole: V3): [V3, V3] {
    const v: V3 = [T[0] - A[0], T[1] - A[1], T[2] - A[2]], D = Math.hypot(...v) || 0.001, d = clamp(D, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004); v[0] /= D; v[1] /= D; v[2] /= D;
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), q = pole[0] * v[0] + pole[1] * v[1] + pole[2] * v[2];
    const o: V3 = [pole[0] - v[0] * q, pole[1] - v[1] * q, pole[2] - v[2] * q], m = Math.hypot(...o) || 1;
    return [[A[0] + v[0] * x + (o[0] / m) * h, A[1] + v[1] * x + (o[1] / m) * h, A[2] + v[2] * x + (o[2] / m) * h], [A[0] + v[0] * d, A[1] + v[1] * d, A[2] + v[2] * d]];
  }

  /** Pose-alvo conforme o que a simulação diz que ele está fazendo. */
  private pose(s: Soldier, ph: number) {
    const t = this.tgt, sn = Math.sin(ph), cs = Math.cos(ph), T = this.sim.t + s.seed * 50;
    const set = (py: number, pz: number, lean: number, tw: number, lfz: number, lfy: number, rfz: number, rfy: number) => { t[0] = py; t[1] = pz; t[2] = lean; t[3] = tw; t[4] = lfz; t[5] = lfy; t[6] = rfz; t[7] = rfy; };
    const gun = (x: number, y: number, z: number, p: number, w: number, left = true, right = true) => {
      t[14] = x; t[15] = y; t[16] = z; t[17] = p; t[18] = w; const cp = Math.cos(p), fx = Math.sin(w) * cp, fy = Math.sin(p), fz = Math.cos(w) * cp;
      if (right) { t[11] = x; t[12] = y - 0.02; t[13] = z; } if (left) { t[8] = x + fx * 0.4; t[9] = y + fy * 0.4 - 0.02; t[10] = z + fz * 0.4; }
    };
    const lh = (x: number, y: number, z: number) => { t[8] = x; t[9] = y; t[10] = z; }, rh = (x: number, y: number, z: number) => { t[11] = x; t[12] = y; t[13] = z; };
    if (s.st === "evac" || (s.st === "down" && s.lift > 0.05)) { // deitado na padiola ou na esteira
      const br = Math.sin(T * 1.5) * 0.02, f = Math.max(0, Math.sin(T * 0.35 + s.seed * 9) - 0.7); set(0.13, 0, -1.5 + br, f * 0.5, 0.82, 0.07, 0.8 - f * 0.9, 0.07 + f * 0.9); lh(-0.07, 0.27 + br, -0.16); rh(s.seed < 0.5 ? 0.06 : 0.33, s.seed < 0.5 ? 0.26 + br : 0.06, s.seed < 0.5 ? -0.12 : 0.05); gun(0.5, 0.03, 0.1, 0, 0.05, false, false); return;
    }
    if (s.st === "down") { // contorce-se; estancado o sangue, acalma
      const I = s.stab ? 0.35 : 1, w = Math.sin(T * 1.5), k = Math.max(0, Math.sin(T * 2.3)), j = Math.max(0, Math.sin(T * 0.9 + 1)), tr = Math.sin(T * 11) * 0.012 * I;
      if (s.crawl) { // de bruços: um braço se estica para onde vai, finca a mão e puxa; a perna oposta empurra
        const u = (((this.sim.t * CRAWL + s.seed * 40) / Math.PI) % 2 + 2) % 2, go = !s.helper && !(s.carrier && Math.hypot(s.carrier.a.x - s.x, s.carrier.a.z - s.z) < 7);
        const arm = (q: number): [number, number] => !go ? [0.05, 0.98] : q < 1 ? [0.05, 1.05 - 0.2 * q] : [0.05 + 0.11 * Math.sin((q - 1) * Math.PI), 0.85 + 0.2 * (q - 1)], leg = (q: number) => !go ? -0.86 : q < 1 ? -0.7 - 0.16 * q : -0.86 + 0.16 * (q - 1);
        const [ly, lz] = arm(u), [ry, rz] = arm((u + 1) % 2), roll = go ? Math.sin(u * Math.PI) * 0.07 : 0; set(0.135, 0, 1.46, roll, leg((u + 1) % 2), 0.06, leg(u), 0.06); lh(-0.15, ly, lz); rh(0.15, ry, rz);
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
    if (s.act === "sit" && s.st === "ok") { // convívio: conversa, joga, bebe, esquenta as mãos
      const h = s.off?.h ?? 0, k = s.off?.item?.k, b = Math.sin(T * 1.3) * 0.008, g = Math.sin(T * 0.7) * Math.sin(T * 0.23 + s.seed * 9), talk = Math.max(0, g) * (0.5 + 0.5 * Math.sin(T * 4.3)); gun(0.45, 0.4, -0.05, 1.42, 0.2, false, false);
      if (h > 0.2) set(h + 0.1 + b, -0.04, 0.12 + Math.sin(T * 0.4) * 0.05, Math.sin(T * 0.31) * 0.12, 0.42, 0, 0.34, 0); else set(0.13 + b, -0.1, 0.14 + Math.sin(T * 0.4) * 0.05, Math.sin(T * 0.31) * 0.14, 0.4, 0, 0.5, 0); const y = t[0];
      if (k === "mesa") { const q = (T * 0.22) % 1, u = q < 0.12 ? q / 0.12 : q < 0.24 ? (0.24 - q) / 0.12 : 0; lh(-0.13, y + 0.34, 0.3); rh(0.1 - u * 0.05, y + 0.34 + u * 0.12, 0.32 + u * 0.24); } // cartas: puxa uma e joga na mesa
      else if (k === "fogueira" && s.seed < 0.5) { lh(-0.12, y + 0.36 + talk * 0.1, 0.5); rh(0.12, y + 0.36 + b, 0.5); } // mãos para o fogo
      else if ((s.seed * 7) % 1 < 0.4) { const q = (T * 0.12) % 1, u = q < 0.12 ? q / 0.12 : q < 0.24 ? 1 : q < 0.34 ? (0.34 - q) / 0.1 : 0; lh(-0.16, y + 0.26, 0.26); rh(0.18 - u * 0.12, y + 0.28 + u * 0.36, 0.3 - u * 0.1); } // caneca à boca
      else { lh(-0.17, y + 0.26 + talk * 0.18, 0.28 + talk * 0.12); rh(0.17 + talk * 0.12, y + 0.26 + talk * 0.34, 0.28 + talk * 0.14); } // conversa com as mãos
      return;
    }
    if (s.act === "sleep" && s.st === "ok") { // dorme de costas ou de bruços, respirando devagar
      const b = Math.sin(T * 1.1) * 0.025, v = (s.seed * 13) % 1; if (s.seed < 0.35) { set(0.12, 0, 1.49 - b * 0.4, (v - 0.5) * 0.3, -0.82, 0.06, -0.74, 0.06); lh(-0.2, 0.08, 0.62); rh(0.2, 0.08, 0.66); } else { set(0.13, 0, -1.5 + b * 0.5, (v - 0.5) * 0.3, 0.84, 0.06, 0.8 - v * 0.2, 0.06 + v * 0.16); lh(-0.1, 0.3 + b, -0.2); rh(v < 0.5 ? 0.1 : 0.42, v < 0.5 ? 0.3 + b : 0.06, -0.16); }
      gun(0.55, 0.04, -0.1, 0, 0.05, false, false); return;
    }
    if (s.act === "eat" && s.st === "ok") { // agachado, prato numa mão, colher na outra
      const q = (T * 0.45) % 1, u = q < 0.25 ? q / 0.25 : q < 0.45 ? 1 : q < 0.7 ? (0.7 - q) / 0.25 : 0; set(0.46, -0.02, 0.3, 0, 0.32, 0, -0.34, 0.07); gun(0.5, 0.05, 0.05, 0, 0.2, false, false); lh(-0.12, 0.62, 0.36); rh(0.12 - u * 0.1, 0.66 + u * 0.32, 0.34 - u * 0.08); return;
    }
    if (s.act === "cook") { const a = T * 2.2; set(0.86, 0, 0.3, Math.sin(a) * 0.08, 0.16, 0, -0.18, 0); gun(0, -2, 0, 0, 0, false, false); lh(-0.24, 0.92, 0.22); rh(0.1 + Math.cos(a) * 0.12, 1.12, 0.46 + Math.sin(a) * 0.12); return; }
    if (s.st === "sur") { // sem armas: anda com as mãos na cabeça e, no cercado, fica sentado
      gun(0, -2, 0, 0, 0, false, false); if (s.act === "rest") { set(0.13, -0.12, -0.08 + Math.sin(T * 1.3) * 0.01, 0, 0.42, 0, 0.6, 0); lh(-0.14, 0.42, 0.34); rh(0.14, 0.42, 0.34); return; }
      const st = clamp(s.v * 0.17, 0.12, 0.42), go = s.v > 0.2; if (go) set(0.86 + Math.abs(cs) * 0.03, 0, 0.12, sn * 0.04, sn * st, Math.max(0, cs) * 0.12, -sn * st, Math.max(0, -cs) * 0.12); else set(0.9, 0, 0.04, 0, 0.06, 0, -0.06, 0); lh(-0.13, 1.62, 0.03); rh(0.13, 1.62, 0.03); return;
    }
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
      const h = s.horse, b = (h && this.horses.bob.get(h)) ?? 0, f = s.v > 4.6, chg = s.c.order.k === "charge" && s.v > 3, lean = chg ? 0.42 : f ? 0.24 : 0.03; set(1.31 + b * 0.9, -0.1, lean, 0, 0.1, 0.62 + b, 0.1, 0.62 + b); const y = 1.31 + b * 0.9;
      if (s.act === "melee" || (s.foe && s.meleeT > 0.35)) { const q = clamp(1 - s.meleeT / 0.9, 0, 1), th = Math.sin(q * Math.PI); t[2] = 0.3 + th * 0.2; t[3] = -0.3; if (s.rank === 1) gun(0.34, y + 0.75 - th * 0.35, 0.2 + th * 0.35, 1.1 - th * 1.5, 0.1, false); else gun(0.34, y + 0.5, 0.05 + th * 0.5, -0.32, 0.12, false); }
      else if (chg) { if (s.rank === 1) gun(0.3, y + 0.75, 0.4, 0.35, 0, false); else gun(0.3, y + 0.28, 0.14, -0.07, -0.03, false); }
      else if (s.rank === 1) gun(0.3, y + 0.16, 0.2, 1.3, 0.1, false); else gun(0.36, y + 0.12, 0.12, 1.5 - (f ? 0.22 : 0), 0.1, false);
      lh(-0.06, y + 0.2, 0.42); return;
    }
    if (s.c.band && !s.foe) { this.play(s, sn, cs, T, set, gun, lh, rh); return; }
    if (s.gunner || (s.gun && s.st === "ok")) {
      const st = clamp(s.v * 0.17, 0.12, 0.5), go = s.v > 0.25, b = Math.sin(T * 1.6) * 0.006; gun(0, -2, 0, 0, 0, false, false);
      if (go) { set(0.86 + Math.abs(cs) * 0.03, 0, 0.2, sn * 0.05, sn * st, Math.max(0, cs) * 0.12, -sn * st, Math.max(0, -cs) * 0.12); lh(-0.27, 0.9, -sn * 0.22 + 0.05); rh(0.27, 0.9, sn * 0.22 + 0.05); return; }
      if (s.act === "ram") { const k = Math.sin(T * 2.2) * 0.5 + 0.5; set(0.84, 0, 0.12 + k * 0.3, 0.3 - k * 0.5, 0.3, 0, -0.26, 0); lh(-0.1, 1.05, 0.3 + k * 0.3); rh(0.12, 1.07, 0.16 + k * 0.32); return; } // soca a carga
      if (s.act === "lay") { set(0.47, -0.02, 0.28, 0, 0.32, 0, -0.34, 0.07); lh(-0.1, 0.78, 0.42); rh(0.12, 0.7 + b, 0.44); return; } // pontaria, de joelho atrás da culatra
      if (s.act === "cower") { if (s.pose) set(0.47, -0.02, 0.4, 0, 0.32, 0, -0.34, 0.07); else set(0.84, 0, 0.28, 0, 0.16, 0, -0.14, 0); const y = t[0] + 0.62; lh(-0.16, y, 0.2); rh(0.16, y, 0.2); return; } // tapa os ouvidos
      if (s.pose) { set(0.47, -0.02, 0.2, 0, 0.32, 0, -0.34, 0.07); lh(-0.22, 0.5, 0.3); rh(0.22, 0.5, 0.3); return; } set(0.9 + b, 0, 0.02, 0, 0.06, 0, -0.06, 0); lh(-0.27, 0.82, 0.03); rh(0.27, 0.82, 0.03); return;
    }
    if (s.porter) {
      const st = clamp(s.v * 0.17, 0.12, 0.5), go = s.v > 0.25, h = s.act === "haul";
      if (go) set((h ? 0.84 : 0.86) + Math.abs(cs) * 0.03, 0, h ? -0.04 : 0.16, sn * 0.05, sn * st, Math.max(0, cs) * 0.12, -sn * st, Math.max(0, -cs) * 0.12); else set(0.9 + Math.sin(T * 1.6) * 0.006, 0, 0.02, 0, 0.06, 0, -0.06, 0);
      if (s.low || s.pose === 1) { if (go) { t[0] = 0.66; t[2] = 0.62; } else set(0.47, -0.02, 0.15, 0, 0.32, 0, -0.34, 0.07); gun(0, -2, 0, 0, 0, false, false); if (h) { gun(0, 0.72, 0.5, 0, 0, false, false); lh(-0.26, 0.62, 0.48); rh(0.26, 0.62, 0.48); } else { lh(-0.22, 0.5, 0.34); rh(0.22, 0.5, 0.34); } return; } // agachado na vala
      if (h) { gun(0, 1.06 + Math.abs(cs) * 0.02, 0.36, 0, 0, false, false); lh(-0.26, 0.96 + Math.abs(cs) * 0.02, 0.34); rh(0.26, 0.96 + Math.abs(cs) * 0.02, 0.34); } else { gun(0, -2, 0, 0, 0, false, false); lh(-0.26, 0.82, go ? -sn * 0.22 : 0.03); rh(0.26, 0.82, go ? sn * 0.22 : 0.03); }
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
      set(0.82, 0.02 + th * 0.2, 0.22 + th * 0.35, -0.25, 0.36, 0, -0.34, 0.02); gun(0.14, 1.02 + th * 0.12, 0.12 + th * 0.75, 0.05, -0.08); return;
    }
    if (s.pose === 2) {
      const cr = mv ? sn * 0.18 : 0; set(0.13, 0, 1.36, 0, -0.8 + cr, 0.06, -0.8 - cr, 0.06);
      if (s.act === "cower") { gun(0.28, 0.08, 0.5, 0, 0.1, false, false); t[2] = 1.5; lh(-0.1, 0.24, 0.62); rh(0.1, 0.24, 0.62); }
      else if (s.act === "load") { t[2] = 1.2; gun(-0.12, 0.2, 0.35, 0.18, 0, true, false); rh(0.06, 0.3, 0.75 + Math.sin(T * 5) * 0.16); }
      else gun(0.1, 0.27, 0.46, 0.02, 0);
      return;
    }
    if (mv) {
      const st = clamp(s.v * 0.17, 0.12, 0.52), up = run ? 0.22 : 0.1;
      const f = (a: number, b: number): [number, number] => [a * st, Math.max(0, b) * up];
      const [lz, ly] = f(sn, cs), [rz, ry] = f(-sn, -cs); set((run ? 0.83 : 0.89) + Math.abs(cs) * 0.035, 0, run ? 0.3 : 0.06, sn * 0.12, lz, ly, rz, ry);
      if (s.low && s.pose === 1) { set(0.66 + Math.abs(cs) * 0.03, 0, 0.62, sn * 0.08, lz * 0.9, ly, rz * 0.9, ry); gun(0.16, 0.66, 0.16, 0.12, -0.12); return; } // curvado, abaixo do parapeito
      if (s.act === "drag") { set(0.74 + Math.abs(cs) * 0.02, 0, 0.75, 0, sn * 0.2, Math.max(0, cs) * 0.06, -sn * 0.2, Math.max(0, -cs) * 0.06); gun(0.05, 1, -0.22, 1.1, 0.5, false, false); lh(-0.16, 0.38, 0.5); rh(0.16, 0.38, 0.5); return; }
      if (s.st === "rout") { gun(0.3, 0.85 + sn * 0.05, 0.1, 0.2, 0, false); lh(-0.3, 1 + sn * 0.1, 0.2 - sn * 0.25); return; }
      if (charge) { gun(0.15, 1.0 + cs * 0.02, 0.16, 0.06, -0.06); t[2] = 0.36; return; }
      if (run || s.c.cd < 140) { gun(0.16, 0.95 + Math.abs(cs) * 0.03, 0.2, 0.75, -0.75); if (!run) t[2] = 0.28; return; }
      gun(0.19, 0.98, 0.2, 1.95, 0.05, false); lh(-0.26, 0.82, 0.05 - sn * 0.2); return;
    }
    const kneel = s.pose === 1, tr = s.target, dy = tr ? clamp(Math.atan2(this.sim.ter.at(tr.x, tr.z) - this.sim.ter.at(s.x, s.z), Math.hypot(tr.x - s.x, tr.z - s.z)), -0.5, 0.5) : 0;
    const b = Math.sin(T * 1.6) * 0.006;
    if (kneel) set(0.47, -0.02, 0.12, 0, 0.32, 0, -0.34, 0.07); else set(0.9 + b, 0, 0.02, 0, 0.06, 0, -0.06, 0);
    const base = t[0];
    if (s.act === "aim") { const rec = Math.max(0, 1 - (this.sim.t - s.fireT) * 4) * 0.1; if (!kneel) set(0.87, 0, 0.06, -0.35, 0.26, 0, -0.24, 0); else t[3] = -0.3; gun(0.1, t[0] + 0.53, 0.2 - rec, dy + 0.01 + rec, -0.02); }
    else if (s.act === "load") { gun(-0.03, kneel ? 0.12 : 0.28, 0.36, 1.45, 0, false, false); const bl = t[15]; lh(-0.04, bl + 0.75, 0.42); rh(0.05, bl + 1.02 + Math.sin(T * 4.6) * 0.16, 0.46); }
    else if (s.act === "dig") { const k = Math.sin(T * 2.6); set(0.8, 0, 0.45 + k * 0.28, k * 0.35, 0.24, 0, -0.22, 0); gun(0.12 - k * 0.05, 0.82 + k * 0.1, 0.3, -0.75 + k * 0.4, -0.25 + k * 0.5); }
    else if (s.act === "treat") { const k = Math.sin(T * 3) * 0.05; set(0.42, 0, 0.6, 0, 0.2, 0, -0.36, 0.07); gun(0.45, 0.05, 0.1, 0, 0.2, false, false); lh(-0.1 + k, 0.3, 0.52); rh(0.1, 0.3 + k, 0.5); }
    else if (s.c.cd < 200) { gun(0.14, base + 0.2, 0.18, 0.6, -0.5); }
    else { gun(0.2, 0.74 + b, 0.12, 1.5, 0, false); lh(-0.25, 0.8, 0.04); }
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
    const T = this.sim.t;
    for (const s of this.sim.men) {
      if (s.st !== "ok" && s.st !== "rout" && s.st !== "sur") continue; const d = Math.hypot(s.x - x, s.z - z); if (d > R * 2.2 || d < 0.3) continue; const i = s.id;
      if (d < R) this.jo[i] = Math.max(this.jo[i], p * Math.pow(1 - d / R, 0.6) * (1.15 - s.brave * 0.3));
      if (this.lT[i] < T || d < Math.hypot(s.x - this.lx[i], s.z - this.lz[i])) { this.lx[i] = x; this.lz[i] = z; this.lT[i] = T + 1 + ((s.seed * 7 + T) % 1) * 1.5; }
    }
  }
  /** Camada por cima da pose: susto, medo, cansaço, ladeira, água, calor do fogo e para onde a cabeça olha. */
  private react(s: Soldier, i: number, dt: number, x: number, z: number, f: number, frozen: boolean) {
    const t = this.tgt, S = this.sim, T = S.t, W = T + s.seed * 50, ter = S.ter, mix = (k: number, v: number, w: number) => { t[k] += (v - t[k]) * w; };
    if (!frozen) this.jo[i] = Math.max(0, this.jo[i] - dt * 1.25);
    const ok = (s.st === "ok" || s.st === "rout") && !s.up && s.lift < 0.05 && t[0] > 0.4 && Math.abs(t[2]) < 1.05 && s.act !== "cook" && s.act !== "melee";
    const free = s.gunner || s.medic || s.porter || !!s.gun, aim = s.act === "aim", go = s.v > 0.25; let a = 0, fast = false;
    if (ok) {
      const j = this.jo[i];
      if (j > 0.02) { // susto: encolhe, abaixa a cabeça e põe o braço na frente
        const k = Math.min(1, j * 1.3), hy = t[0] + 0.66; if (t[0] > 0.6) t[0] -= 0.17 * k; t[2] += 0.45 * k;
        if (!aim && !s.c.band) { mix(8, -0.06, k); mix(9, hy, k); mix(10, 0.2, k); if (free) { mix(11, 0.08, k); mix(12, hy + 0.04, k); mix(13, 0.18, k); } }
      }
      const fear = clamp(s.sup * 1.25 + (s.mor < 0.35 ? (0.35 - s.mor) * 2 : 0) + (s.st === "rout" ? 0.4 : 0) - 0.3, 0, 1);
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
      if (heat > 0.3 && s.burn < 0.35) { const k = clamp((heat - 0.3) * 2, 0, 1); t[2] -= 0.12 * k; if (!aim) { mix(8, -0.02, k); mix(9, t[0] + 0.72, k); mix(10, 0.26, k); } a = (s.seed < 0.5 ? 1 : -1) * 0.7 * k; } // o calor no rosto
    }
    if (ok || s.st === "sur") {
      let tx = NaN, tz = 0; if (this.lT[i] > T) { tx = this.lx[i]; tz = this.lz[i]; fast = true; } else { const o = s.foe ?? s.target; if (o && !aim) { tx = o.x; tz = o.z; } }
      if (tx === tx) a = clamp(angDiff(f, Math.atan2(tx - x, tz - z)), -1.1, 1.1);
      else if (!a) a = !go && !aim ? Math.sin(W * 0.21 + s.seed * 11) * Math.max(0, Math.sin(W * 0.13)) * 0.7 : Math.sin(W * 0.4) * 0.12; // olha em volta
      if (aim) a = 0;
    }
    if (!frozen) this.hy[i] += (a - this.hy[i]) * (1 - Math.exp(-dt * (fast ? 9 : 3)));
  }

  update(alpha: number, dt: number, player: Side | -1, frozen: boolean, fog = false) {
    if (this.lift.length !== this.vis.length) { this.lift = new Float32Array(this.vis.length); this.fallen.off = (tag) => this.pile.remove(tag); } let busy = 0, rush = 0; for (const g of this.rag) if (g && !g.still) busy++;
    this.horses.update(alpha, frozen ? 0 : dt, player, this.vis, frozen); const S = this.sim, T0 = S.t, ter = S.ter, hide: V3 = [0, -50, 0], X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1];
    for (const s of S.men) {
      const i = s.id, j = this.li[i], pl = this.pool[uni(s)], q = this.q, o = i * NP;
      const seen = !fog || player === -1 || s.side === player || s.st === "dead" || s.st === "down" || s.st === "evac" || s.st === "sur" || S.winner >= 0 || S.t - s.spotT < 6;
      this.vis[i] = clamp(this.vis[i] + (seen && s.st !== "gone" ? dt * 3 : -dt * 0.7), 0, 1);
      if (s.st === "gone" && this.vis[i] <= 0) { if (this.gone[i]) continue; this.gone[i] = 1; } else this.gone[i] = 0; // vaga sem ninguém: nada a desenhar
      const g = this.rag[i];
      if (s.st !== "dead") { if (g) { this.pile.remove(g.tag); this.rag[i] = undefined; } if (this.blow.size) this.blow.delete(i); }
      else if (g) { // morto: parado, não custa nada; caindo, a física manda
        const tone = Math.round((s.char > 0 ? 1 - 0.95 * s.char : 1 - 0.6 * s.burn) * 20) / 20; if (Math.abs(tone - this.tone[i]) > 0.02) this.soot(s, tone);
        if (!g.still && !frozen) { if (busy > 90 && rush < 4) { g.settle(this.floor, this.pile); rush++; busy--; } else g.update(dt, this.floor, this.pile); }
        if (!g.drawn) this.corpse(s, g); continue;
      } else this.vis[i] = 1;
      const x = s.px + (s.x - s.px) * alpha, z = s.pz + (s.z - s.pz) * alpha, f = s.pface + angDiff(s.pface, s.face) * alpha;
      if (!frozen) { const p0 = this.phase[i], p1 = (this.phase[i] += s.v * dt * (s.v > 2.5 ? 2.9 : 3.5)), b = s.seed * 6 / Math.PI - 0.5, n0 = Math.floor(p0 / Math.PI + b), n1 = Math.floor(p1 / Math.PI + b);
        if (n1 > n0 && this.step && !s.up && (s.st === "ok" || s.st === "rout") && s.pose !== 2 && s.v > 0.25) for (let n = Math.max(n0 + 1, n1 - 2); n <= n1; n++) { const left = (n & 1) === 0, o = left ? -0.12 : 0.12, st = clamp(s.v * 0.17, 0.12, 0.52) * 1.05 - (n1 - n) * 0.9, sn = Math.sin(f), cs = Math.cos(f); this.step(s, x + sn * st + cs * o, z + cs * st - sn * o, f, left); } } // o pé que acaba de pousar
      this.pose(s, this.phase[i] + s.seed * 6); this.react(s, i, dt, x, z, f, frozen);
      const r = 1 - Math.exp(-dt * (s.act === "melee" ? 18 : s.c.band && this.beat !== null && s.st === "ok" ? 30 : s.v > 0.3 ? 14 : 8)), still = s.st === "dead";
      if (!frozen && !still) for (let k = 0; k < NP; k++) q[o + k] += (this.tgt[k] - q[o + k]) * r; // o morto parte da pose em que estava
      this.k = this.vis[i] < 0.02 ? 0 : SCALE * (0.94 + s.seed * 0.1);
      this.c = Math.cos(f); this.s = Math.sin(f); this.wx = x; this.wz = z; { const g = ter.at(x, z), up = s.lift > 0.05 || s.up ? 0 : Math.min(0.32, this.pile.over(x, z, g)); this.lift[i] += (up - this.lift[i]) * (1 - Math.exp(-dt * 9)); this.wy = g + s.lift + this.lift[i]; } // quem passa por cima dos corpos sobe neles
      const fx = this.s, fz = this.c, flat = q[o] < 0.35 && Math.abs(q[o + 2]) > 0.75 ? 1 : 0.35, w = 1 - Math.exp(-dt * 6);
      const a0 = ((ter.at(x + fx * 0.8, z + fz * 0.8) - ter.at(x - fx * 0.8, z - fz * 0.8)) / 1.6) * flat, a1 = ((ter.at(x + fz * 0.4, z - fx * 0.4) - ter.at(x - fz * 0.4, z + fx * 0.4)) / 0.8) * flat;
      this.sf = this.tilt[i * 2] += (a0 - this.tilt[i * 2]) * w; this.ss = this.tilt[i * 2 + 1] += (a1 - this.tilt[i * 2 + 1]) * w;

      const tone = Math.round((s.st === "dead" && s.char > 0 ? 1 - 0.95 * s.char : 1 - 0.6 * s.burn) * 20) / 20; if (Math.abs(tone - this.tone[i]) > 0.02) this.soot(s, tone);
      const lost = s.gib, full = this.k; if (lost !== this.cut[i]) { this.cut[i] = lost; this.stump.a.fill(0, i * 80, i * 80 + 80); this.stump.im.instanceMatrix.needsUpdate = true; } else if (lost) this.stump.im.instanceMatrix.needsUpdate = true;
      const py = q[o], pz = q[o + 1], l = q[o + 2], tw = q[o + 3], cl = Math.cos(l), sl = Math.sin(l), ct = Math.cos(tw), st = Math.sin(tw);
      const tX: V3 = [ct, st * sl, -st * cl], tY: V3 = [0, cl, sl], tZ: V3 = [st, -ct * sl, ct * cl];
      const hip: V3 = [0, py, pz], at = (a: number, b: number, c: number): V3 => [hip[0] + tX[0] * a + tY[0] * b + tZ[0] * c, hip[1] + tX[1] * a + tY[1] * b + tZ[1] * c, hip[2] + tX[2] * a + tY[2] * b + tZ[2] * c];
      this.put(pl.torso.a, j, hip, tX, tY, tZ); const up = Math.abs(l) > 0.9; this.put(pl.skirt.a, j, hip, up ? tX : X, up ? tY : Y, up ? tZ : Z);
      { const hurt = s.st === "down" || s.st === "dead" || s.st === "evac" || s.hp < 0.95, K0 = this.k; if (!hurt || s.medic) this.k = 0; this.put(this.stain.a, i, at((s.seed - 0.5) * 0.2, 0.14 + ((s.seed * 13) % 1) * 0.24, 0), tX, tY, tZ, s.hp < 0.95 && s.st === "ok" ? 0.75 : 1.1); this.k = K0; }
      const hl = clamp(l * 0.35, -1.2, 0.45) + (l > 1 ? 0.35 : 0), hY: V3 = l < -1 ? tY : [0, Math.cos(hl), Math.sin(hl)], hZ: V3 = l < -1 ? tZ : [0, -Math.sin(hl), Math.cos(hl)], neck = at(0, 0.56, 0);
      const ya = this.hy[i], ca = Math.cos(ya), sa = Math.sin(ya), yr = (v: V3): V3 => [v[0] * ca + v[2] * sa, v[1], -v[0] * sa + v[2] * ca], hX = yr(up ? tX : X), hX0 = yr(X), hY2 = yr(hY), hZ2 = yr(hZ); // a cabeça vira para onde ele olha
      if (s.scar !== this.had[i]) { this.had[i] = s.scar; this.wrapH.a.fill(0, i * 16, i * 16 + 16); this.wrapL.a.fill(0, i * 64, i * 64 + 64); }
      if (lost & 1) { this.put(this.stump.a, i * 5, at(0, 0.56, 0), tX, tY, tZ, 1.05); this.k = 0; }
      this.put(this.head.a, i, neck, hX, hY2, hZ2); if (this.hairOn && !(lost & 1)) { const h = hairOf(s); if (h >= 0) this.put(this.hair[h].a, i, neck, hX, hY2, hZ2); }
      if (s.scar & 1) { this.put(this.wrapH.a, i, neck, hX, hY2, hZ2); this.k = 0; }
      if (s.st === "dead" && s.seed < 0.6) this.put(pl.hat.a, j, [0.35, -0.12, neck[2] * 1.3], X, Y, Z); else this.put(pl.hat.a, j, neck, hX0, hY2, hZ2); this.k = full;
      const lie = py < 0.35 && Math.abs(l) > 0.75, kp: V3 = lie ? [l < 0 ? 0.3 : 1, l < 0 ? 1 : 0.05, 0] : s.up ? [0.75, 0.1, 1] : [0, 0.15, 1];
      for (let k = 0; k < 2; k++) {
        const sd = k ? 1 : -1, H: V3 = [0.095 * sd, py - 0.02, pz], foot: V3 = [(s.up ? 0.33 : 0.11) * sd + (lie ? 0.06 * sd : 0), q[o + (k ? 7 : 5)] + 0.06, q[o + (k ? 6 : 4)]];
        const [kn, ft] = this.ik(H, foot, TH, SH, lie || s.up ? [kp[0] * sd, kp[1], kp[2]] : kp); const noLeg = lost & (8 << k), noArm = lost & (2 << k), hL = half(s, 2 + k), hA = half(s, k); if (noLeg) { this.put(this.stump.a, i * 5 + 3 + k, hL ? kn : H, X, Y, Z, hL ? 1 : 1.35); if (!hL) this.k = 0; } this.bone(pl.thigh.a, j * 2 + k, H, kn, Z); if (s.scar & (8 << k)) { if (s.seed < 0.5) this.bone(this.wrapL.a, i * 4 + 2 + k, H, kn, Z, 1.14); else this.bone(this.wrapL.a, i * 4 + 2 + k, kn, ft, Z, 0.95); } if (noLeg) this.k = 0; this.bone(pl.shin.a, j * 2 + k, kn, ft, lie ? [0, l < 0 ? 1 : -0.6, 0.4] : Z); this.k = full;
        const Sh = at(0.205 * sd, 0.47, 0), hp: V3 = k ? [q[o + 11], q[o + 12], q[o + 13]] : [q[o + 8], q[o + 9], q[o + 10]];
        const [el, hd] = this.ik(Sh, hp, UA, FA, lie && l > 0 ? [sd, 0.1, -0.1] : [sd * 0.7, -0.8, -0.35]); if (noArm) { this.put(this.stump.a, i * 5 + 1 + k, hA ? el : Sh, X, Y, Z, hA ? 0.8 : 1); if (!hA) this.k = 0; } this.bone(pl.uarm.a, j * 2 + k, Sh, el, Z); if (s.scar & (2 << k)) { if (s.seed < 0.6) this.bone(this.wrapL.a, i * 4 + k, Sh, el, Z, 0.82); else this.bone(this.wrapL.a, i * 4 + k, el, hd, Z, 0.72); } if (noArm) this.k = 0; this.bone(pl.farm.a, j * 2 + k, el, hd, Z); this.put(this.hand.a, i * 2 + k, hd, X, Y, Z); this.k = full;
        if (k) { const K0 = this.k; if (s.act !== "rest" || s.mood || s.st !== "ok") this.k = 0; this.put(this.cig.a, i, hd, X, Y, Z); this.k = K0; }
      }
      const gp = q[o + 17], gw = q[o + 18], cp = Math.cos(gp), spn = Math.sin(gp), cw = Math.cos(gw), sw = Math.sin(gw), gZ: V3 = [sw * cp, spn, cw * cp], gY: V3 = [-sw * spn, cp, -cw * spn], gX: V3 = [cw, 0, -sw], gO: V3 = [q[o + 14], q[o + 15], q[o + 16]];
      const dig = s.act === "dig" && s.st === "ok", sack = s.act === "bag" && s.st === "ok" && (T0 + s.seed * 50) * 0.42 % 1 < 0.82, off = s.rank === 1, flag = s.rank === 2 && s.st === "ok";
      const K = this.k, show = (p: Pool, on: boolean) => { this.k = on ? K : 0; this.put(p.a, i, on ? gO : hide, gX, gY, gZ); this.k = K; };
      show(this.sack, sack); show(this.crate, s.porter && s.act === "haul" && s.st === "ok"); show(this.rifle, !dig && s.act !== "bag" && !off && !flag && !s.medic && !s.up && !s.gun && !s.c.band && s.lift < 0.05 && s.st !== "evac"); show(this.shovel, dig); show(this.sabre, off && !s.c.band && !dig && s.act !== "bag" && s.st !== "down"); if (s.c.cav) { this.k = s.up && !off && !flag ? K : 0; this.put(this.lance.a, j, gO, gX, gY, gZ); this.k = K; }
      if (s.c.band) { const m = INSTR.indexOf(PLAYS[j % PLAYS.length]); if (s.lift > 0.05 || s.st === "evac") this.k = 0; this.put(this.instr[m].a, j, gO, gX, gY, gZ); if ((m !== 1 && m !== 2 && m !== 4) || s.st !== "ok") this.k = 0; for (const h of [0, 1]) { if (h === 0 && m !== 2) { const K0 = this.k; this.k = 0; this.put(this.stick.a, j * 2, hide, X, Y, Z); this.k = K0; continue; } const a = h ? 0.35 : -0.35, c1 = Math.cos(0.45), s1 = Math.sin(0.45); this.put(this.stick.a, j * 2 + h, [q[o + (h ? 11 : 8)], q[o + (h ? 12 : 9)], q[o + (h ? 13 : 10)]], [Math.cos(a), 0, Math.sin(a)], [-Math.sin(a) * s1, c1, Math.cos(a) * s1], [-Math.sin(a) * c1, -s1, Math.cos(a) * c1]); } this.k = K; }
      if (s.st === "dead") this.birth(s);
    }
    for (const p of this.pool) for (const k of Object.values(p)) (k as Pool).im.instanceMatrix.needsUpdate = true;
    if (this.hairOn) for (const p of this.hair) p.im.instanceMatrix.needsUpdate = true;
    for (const p of [this.stain, this.sack, this.crate, this.cig, this.head, this.hand, this.rifle, this.shovel, this.sabre, this.wrapH, this.wrapL, this.lance, this.stick, ...this.instr]) p.im.instanceMatrix.needsUpdate = true;
  }
}
