import * as THREE from "three";
import { GUN, type Gun } from "../sim/artillery";
import type { Sim } from "../sim/sim";
import { mergeGeometries, paint } from "./ground";
import { LOD, lod } from "./detail";
import { SHELLS } from "../sim/supply";
import { T as TEMPO, carga } from "../sim/drill";
import type { Chest, Soldier } from "../sim/types";

const R = 0.72, WOOD = 0x5f6b45, IRON = 0x2b2a28; // reparo verde-oliva e ferragens
const clean = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((q) => { q.deleteAttribute("uv"); return q; }))!;
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c, 0.12);
function barrel(BRONZE: number) {
  const P: [number, number][] = [[0, -0.62], [0.05, -0.62], [0.06, -0.55], [0.03, -0.52], [0.115, -0.48], [0.13, -0.44], [0.125, -0.1], [0.108, -0.06], [0.1, 0.35], [0.082, 0.85], [0.096, 0.97], [0.098, 1.03], [0.05, 1.05], [0.046, 1.04], [0.044, 0.7], [0, 0.69]];
  const g = new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), lod(14, 36)).rotateX(Math.PI / 2); return clean([paint(g, BRONZE, 0.06), paint(new THREE.CylinderGeometry(0.042, 0.042, 0.36, lod(8, 18)).rotateZ(Math.PI / 2), BRONZE), ...(LOD.hi ? [-0.44, 0.35, 0.95].map((z, k) => paint(new THREE.TorusGeometry([0.131, 0.101, 0.097][k], 0.012, 6, 36).translate(0, 0, z), BRONZE, 0.04)) : []), paint(new THREE.CylinderGeometry(0.043, 0.043, 0.02, lod(10, 20)).rotateX(Math.PI / 2).translate(0, 0, 1.03), 0x0a0806)]);
}
/** Altura do dorso e da barriga da flecha a `z` metros do eixo; pregos, cintas e parafusos saem daqui e ficam sempre rentes à madeira. */
const DORSO = (z: number) => 0.27 + ((z + 2.3) / 2.1) * 0.55, BARRIGA = (z: number) => 0.09 + ((z + 2.3) / 2.1) * 0.5, LARGO = (z: number) => 0.1 + ((z + 2.3) / 2.1) * 0.035, CAI = -Math.atan(0.55 / 2.1);
/** Bloco de seção variável entre dois pontos da flecha; `f` é a folga por fora da madeira. */
function bloco(z0: number, z1: number, f: number, c: number, j = 0.12) { const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) > 0 ? z1 : z0; p.setXYZ(i, Math.sign(p.getX(i)) * (LARGO(z) + f), p.getY(i) > 0 ? DORSO(z) + f : BARRIGA(z) - f, z); } g.computeVertexNormals(); return paint(g, c, j); }
const cil = (r: number, l: number, n = lod(8, 14)) => new THREE.CylinderGeometry(r, r, l, n);
function carriage() {
  const falca = (x: number) => { const s = new THREE.Shape(); s.moveTo(-0.62, 0.66); s.lineTo(-0.6, 0.8); s.quadraticCurveTo(-0.3, 0.88, -0.1, 0.99); s.lineTo(0.0, 1.0); s.lineTo(0.1, 1.0); s.lineTo(0.3, 0.99); s.quadraticCurveTo(0.56, 0.95, 0.6, 0.82); s.lineTo(0.54, 0.7); s.lineTo(-0.62, 0.66); const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: LOD.hi, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, steps: 1, curveSegments: lod(3, 8) }).rotateY(-Math.PI / 2); g.translate(x + 0.035, 0, 0); return paint(g, WOOD, 0.12); };
  const g: THREE.BufferGeometry[] = [falca(-0.172), falca(0.172), bloco(-2.3, -0.2, 0, WOOD), box(0.28, 0.17, 0.42, 0, 0.8, 0.28, WOOD), // falcas, flecha e o calço entre as falcas
    box(1.26, 0.11, 0.12, 0, R, 0.05, WOOD), paint(cil(0.032, 1.72).rotateZ(Math.PI / 2).translate(0, R, 0.05), IRON), // eixo de madeira com a alma de ferro
    bloco(-2.34, -2.08, 0.012, IRON, 0), box(0.24, 0.05, 0.2, 0, 0.075, -2.24, IRON), paint(new THREE.TorusGeometry(0.06, 0.017, lod(5, 8), lod(10, 18)).rotateX(Math.PI / 2).translate(0, 0.17, -2.4), IRON), // ferragem da conteira e o olhal do armão
    paint(cil(0.026, 0.98).rotateX(-1.058).translate(0, 0.54, -2.53), 0x6b4d2f), // alavanca de conteirar
    paint(cil(0.024, 0.26).translate(0, 0.8, -0.42), 0x8d8a82), paint(cil(0.05, 0.07).translate(0, DORSO(-0.42) - 0.005, -0.42), 0xa07a36), // parafuso de elevação e sua porca
    ...[-1, 1].map((k) => paint(cil(0.013, 0.2).rotateX(Math.PI / 2 + CAI).translate(k * (LARGO(-1.95) + 0.045), DORSO(-1.95) - 0.07, -1.95), IRON)), // alças da flecha
    paint(new THREE.CylinderGeometry(0.115, 0.095, 0.2, lod(10, 18)).translate(0, 0.42, 0.05), 0x4a3b28), paint(new THREE.TorusGeometry(0.105, 0.009, 4, lod(10, 18)).rotateX(Math.PI / 2).translate(0, 0.47, 0.05), IRON), paint(cil(0.006, 0.15, 5).translate(0, 0.595, 0.05), IRON)]; // balde da esponja
  if (LOD.hi) {
    const parafuso = (z: number, x: number) => paint(cil(0.017, 0.014, 6).rotateX(CAI).translate(x, DORSO(z) + 0.004, z), IRON), lado = (x: number, y: number, z: number) => paint(cil(0.018, 0.012, 6).rotateZ(Math.PI / 2).translate(x, y, z), IRON);
    for (const z of [-0.95, -1.55]) g.push(bloco(z - 0.03, z + 0.03, 0.006, IRON, 0)); for (const z of [-0.75, -1.25, -1.8]) for (const k of [-1, 1]) g.push(parafuso(z, k * LARGO(z) * 0.55));
    for (const k of [-1, 1]) { for (const [y, z] of [[0.8, 0.42], [0.79, -0.18], [0.75, -0.48]]) g.push(lado(k * 0.216, y, z)); g.push(paint(new THREE.TorusGeometry(0.052, 0.014, 6, 14, Math.PI).rotateY(Math.PI / 2).translate(k * 0.172, 1.015, 0.05), IRON), box(0.05, 0.014, 0.2, k * 0.172, 1.004, 0.05, IRON), box(0.03, 0.16, 0.13, k * 0.4, R, 0.05, IRON), paint(cil(0.012, 0.1, 6).translate(k * 0.84, R, 0.05), IRON)); } // sobremunhoneiras, braçadeiras e chavetas
    g.push(paint(new THREE.TorusGeometry(0.075, 0.011, 6, 18).rotateX(Math.PI / 2).translate(0, 0.865, -0.42), IRON), box(0.14, 0.012, 0.012, 0, 0.865, -0.42, IRON)); for (const z of [-0.7, -1.7]) g.push(paint(new THREE.TorusGeometry(0.034, 0.008, 5, 12, Math.PI * 1.3).rotateX(CAI).translate(-LARGO(z) - 0.04, DORSO(z) - 0.03, z), IRON)); // volante e ganchos do soquete
  }
  return clean(g.map((q) => (q.index ? q.toNonIndexed() : q)));
}
const MAD = 0x7a6040, LATAO = 0xa88a4a;
/** Granada raiada de 4: ogiva de ferro, espoleta de latão e as aletas de zinco que entram nas raias. A ponta aponta para +z. */
export function shellGeo() { const P: [number, number][] = [[0, -0.09], [0.038, -0.09], [0.041, -0.084], [0.041, 0.02], [0.037, 0.05], [0.027, 0.08], [0.014, 0.098], [0, 0.098]], g = [paint(new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), lod(10, 24)).rotateX(Math.PI / 2), 0x3d3b39, 0.05), paint(cil(0.012, 0.022).rotateX(Math.PI / 2).translate(0, 0, 0.106), LATAO)]; for (let k = 0; k < 6; k++) for (const z of [-0.055, 0.005]) { const a = (k * Math.PI) / 3 + z * 2; g.push(paint(cil(0.0085, 0.008, lod(5, 10)).rotateZ(Math.PI / 2).translate(0.043, 0, z).rotateZ(a), 0x9ea3a6)); } return clean(g.map((q) => (q.index ? q.toNonIndexed() : q))); }
/** Tiro da peça lisa: bala esférica presa ao salame de madeira por fitas de folha. */
function ballGeo() { return clean([paint(new THREE.SphereGeometry(0.041, lod(10, 20), lod(8, 14)).translate(0, 0, 0.03), 0x2b2927), paint(new THREE.CylinderGeometry(0.041, 0.036, 0.06, lod(10, 18)).rotateX(-Math.PI / 2).translate(0, 0, -0.045), MAD), paint(new THREE.TorusGeometry(0.0415, 0.004, 4, lod(12, 22)).rotateY(Math.PI / 2).translate(0, 0, 0.03), 0xa9aba8)]); }
/** Lata de metralha. */
function tinGeo() { return clean([paint(cil(0.041, 0.17, lod(10, 20)).rotateX(Math.PI / 2), 0x9a9c98, 0.05), paint(cil(0.0425, 0.012, lod(10, 20)).rotateX(Math.PI / 2).translate(0, 0, 0.08), 0x7f817d), paint(cil(0.038, 0.03, lod(10, 20)).rotateX(Math.PI / 2).translate(0, 0, -0.1), MAD)]); }
/** Cartucho: saquinho de sarja com a pólvora, amarrado na ponta. */
function bagGeo() { const P: [number, number][] = [[0, -0.12], [0.03, -0.118], [0.04, -0.1], [0.041, 0.07], [0.034, 0.1], [0.012, 0.115], [0.018, 0.14], [0, 0.142]]; return clean([paint(new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), lod(9, 18)).rotateX(Math.PI / 2), 0xb9ab88, 0.1), paint(new THREE.TorusGeometry(0.014, 0.004, 4, 10).translate(0, 0, 0.115), 0x5b4a30)]); }
/** Soquete e esponja na mesma haste. A origem é a face do soquete; a haste corre para +z. */
export const HASTE = 2.1;
/** A haste nas mãos de `de`: face do soquete, rumo, e para cada mão o ponto agarrado, a firmeza (0 a 1) e para que lado do cabo vai o polegar. */
export interface Cabo { de: Soldier; p: THREE.Vector3; d: THREE.Vector3; m: [THREE.Vector3, THREE.Vector3]; w: [number, number]; pol: [number, number]; na: boolean }
/** Onde está o soquete de cada peça quando alguém o tem nas mãos: a face do soquete e o rumo até a esponja. Quem escreve é a pose do homem, para a haste nunca sair da mão. */
export const VARA = new WeakMap<Gun, Cabo>();
function rammerGeo() { return clean([paint(cil(0.016, HASTE - 0.2).rotateX(Math.PI / 2).translate(0, 0, HASTE / 2), 0x8a6a40, 0.08), paint(cil(0.039, 0.11, lod(10, 18)).rotateX(Math.PI / 2).translate(0, 0, 0.055), 0x7d5f3a), paint(cil(0.04, 0.012, lod(10, 18)).rotateX(Math.PI / 2).translate(0, 0, 0.1), LATAO), paint(new THREE.CapsuleGeometry(0.04, 0.2, 4, lod(9, 16)).rotateX(Math.PI / 2).translate(0, 0, HASTE - 0.13), 0xcfc4a8, 0.18)]); }
/** Ângulo da tampa neste instante do desenho (0 fechada): sai devagar, passa do prumo e encosta. */
export const tampa = (b: Chest, a: number) => { const u = b.antes + (b.agora - b.antes) * a; return u * u * (3 - 2 * u) * 1.8; };
/** A borda da tampa, em medidas da caixa. */
export const borda = (ang: number): [number, number] => [0.42 + 0.48 * Math.sin(ang), -0.235 + 0.48 * Math.cos(ang)];
/** Caixa de granadas: tábuas, cantoneiras de ferro e alças de corda nas pontas. Aberta em cima; a tampa é outra peça. */
export function chestGeo() {
  const w = 0.92, h = 0.4, d = 0.46, e = 0.025, g = [box(w, e, d, 0, 0.03, 0, MAD), box(w, h, e, 0, h / 2 + 0.02, d / 2 - e / 2, WOOD), box(w, h, e, 0, h / 2 + 0.02, -d / 2 + e / 2, WOOD), box(e, h, d - e * 2, w / 2 - e / 2, h / 2 + 0.02, 0, WOOD), box(e, h, d - e * 2, -w / 2 + e / 2, h / 2 + 0.02, 0, WOOD), box(w - 0.05, 0.012, d - 0.05, 0, 0.2, 0, 0x4a3a26)];
  for (const x of [-1, 1]) { g.push(box(0.05, h + 0.012, d + 0.012, x * 0.27, h / 2 + 0.02, 0, IRON), box(0.05, 0.05, 0.08, x * (w / 2 + 0.02), 0.31, 0.11, MAD), box(0.05, 0.05, 0.08, x * (w / 2 + 0.02), 0.31, -0.11, MAD), paint(new THREE.TorusGeometry(0.11, 0.013, lod(5, 8), lod(8, 16), Math.PI).rotateY(Math.PI / 2).translate(x * (w / 2 + 0.045), 0.31, 0), 0xb39a66, 0.1)); for (const z of [-1, 1]) g.push(box(0.035, h + 0.006, 0.035, x * (w / 2 - 0.012), h / 2 + 0.02, z * (d / 2 - 0.012), IRON)); }
  return clean(g.map((q) => (q.index ? q.toNonIndexed() : q)));
}
/** Tampa, com a dobradiça na origem. */
export const lidGeo = () => clean([box(0.95, 0.03, 0.49, 0, 0.015, 0.245, WOOD), box(0.05, 0.036, 0.5, -0.27, 0.017, 0.248, IRON), box(0.05, 0.036, 0.5, 0.27, 0.017, 0.248, IRON), box(0.07, 0.09, 0.014, 0, -0.02, 0.492, LATAO)]);
/** Onde o reparo e o tubo de cada peça foram desenhados: os serventes põem as mãos por aqui. */
export const CARRO = new WeakMap<Gun, { root: THREE.Matrix4; tube: THREE.Matrix4 }>();
/** A haste pendurada, em medidas do reparo: a face do soquete e o rumo. */
export const GANCHOS: { p: [number, number, number]; d: [number, number, number] } = { p: [-0.18, 0.12, -2.28], d: [-0.02, 0.55, 2.1] };
/** Segundo da recarga, suave entre dois passos da simulação. */
export const momento = (g: Gun, a: number) => GUN.load - (g.tp + (g.t - g.tp) * a);
function wheel() { const g: THREE.BufferGeometry[] = [paint(new THREE.TorusGeometry(R - 0.04, 0.042, lod(6, 10), lod(24, 56)), WOOD, 0.2), paint(new THREE.TorusGeometry(R - 0.008, 0.018, lod(4, 6), lod(24, 56)), IRON), paint(new THREE.CylinderGeometry(0.09, 0.11, 0.26, lod(10, 20)).rotateX(Math.PI / 2), WOOD), ...(LOD.hi ? [paint(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 20).rotateX(Math.PI / 2).translate(0, 0, 0.1), IRON), paint(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 10).rotateX(Math.PI / 2), IRON), ...Array.from({ length: 14 }, (_, k) => paint(new THREE.SphereGeometry(0.014, 6, 4).translate(Math.cos(k * 0.449) * (R - 0.008), Math.sin(k * 0.449) * (R - 0.008), 0.02), IRON))] : [])]; for (let k = 0; k < 6; k++) g.push(paint(new THREE.BoxGeometry((R - 0.05) * 2, 0.045, 0.04).rotateZ((k * Math.PI) / 6), WOOD, 0.15)); return clean(g.map((q) => (q.index ? q.toNonIndexed() : q))).rotateY(Math.PI / 2); }

/** Canhões, granadas em voo e a caixa de munição ao lado de cada peça. */
export class Guns {
  group = new THREE.Group(); private it: { g: Gun; root: THREE.Group; tube: THREE.Mesh; wheels: THREE.Mesh[]; px: number; pz: number }[] = []; private balls: THREE.Mesh[] = []; private sim: Sim; private last = new Map<Gun, { x: number; z: number; d: number }>();
  constructor(sim: Sim) {
    this.sim = sim; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), b = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.55 }), B = [barrel(0xa07a36), barrel(0x6d5a3c)], C = carriage(), Wh = wheel();
    const mesh = (g: THREE.BufferGeometry, k: THREE.Material) => { const q = new THREE.Mesh(g, k); q.castShadow = q.receiveShadow = true; return q; };
    for (const g of sim.art.guns) { const root = new THREE.Group(), tube = mesh(B[g.smooth ? 1 : 0], b), ws = [-0.72, 0.72].map((x) => { const w = mesh(Wh, m); w.position.set(x, R, 0.05); return w; }); tube.position.set(0, GUN.muzzle, 0.05); root.rotation.order = "YXZ"; root.add(mesh(C, m), tube, ...ws); this.group.add(root); this.it.push({ g, root, tube, wheels: ws, px: g.x, pz: g.z }); }
    const sm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 }), P = this.pecas(); for (let k = 0; k < 8; k++) { const q = mesh(P.tiro[0], sm); q.scale.setScalar(1.5); q.visible = false; this.balls.push(q); this.group.add(q); }
    for (const { g } of this.it) { const t = { g, haste: mesh(P.haste, m), saco: mesh(P.saco, m), tiro: mesh(P.tiro[0], sm), corda: mesh(P.corda, m), caixa: mesh(P.caixa, m), tampa: mesh(P.tampa, m), abre: 0, alt: 0, tipo: -1, mao: false, novo: true }; t.saco.visible = t.tiro.visible = t.corda.visible = false; t.corda.castShadow = false; this.trem.push(t); this.group.add(t.haste, t.saco, t.tiro, t.corda, t.caixa, t.tampa); }
    this.cheias = [0, 1].map((k) => { const q = new THREE.InstancedMesh(P.tiro[k], sm, sim.art.guns.length * SHELLS); q.frustumCulled = false; q.count = 0; this.group.add(q); return q; }); // granadas raiadas e balas redondas
  }
  private trem: { g: Gun; haste: THREE.Mesh; saco: THREE.Mesh; tiro: THREE.Mesh; corda: THREE.Mesh; caixa: THREE.Mesh; tampa: THREE.Mesh; abre: number; alt: number; tipo: number; mao: boolean; novo: boolean }[] = []; private cheias: THREE.InstancedMesh[] = []; private P: ReturnType<Guns["faz"]> | null = null;
  private faz() { return { haste: rammerGeo(), saco: bagGeo(), tiro: [shellGeo(), ballGeo(), tinGeo()], corda: paint(new THREE.CylinderGeometry(0.004, 0.004, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5), 0xcbbb92), caixa: chestGeo(), tampa: lidGeo() }; }
  private pecas() { return (this.P ??= this.faz()); }
  /** As mãos de um homem, como desenhadas neste quadro; quem liga é o jogo. */
  /** Quanto cada homem aparece (0 na névoa); quem liga é o jogo. */
  vis: (() => Float32Array) | null = null;
  maos: ((s: Soldier, l: THREE.Vector3, r: THREE.Vector3) => boolean) | null = null;
  /** Soquete, carga, corda do tiro e caixa de granadas. */
  private servico(a: number, dt: number) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = this.sim, T = S.ter, P = this.pecas(), Q = new THREE.Quaternion(), Z = V(0, 0, 1), m4 = new THREE.Matrix4(), n = [0, 0];
    for (const t of this.trem) {
      const { g } = t, M = CARRO.get(g)!, sec = momento(g, a), l = V(), r = V(), mao = (s?: Soldier) => !!s && s.st === "ok" && s.gun === g && !!this.maos?.(s, l, r), quem = (...k: string[]) => g.crew.find((s) => s.st === "ok" && s.gun === g && k.includes(s.act)), carrega = !g.ready && !g.to && !g.wreck && !g.fix, vis = this.vis?.(), some = !!vis && g.crew.some((s) => s.gun === g && s.st === "ok") && g.crew.every((s) => s.gun !== g || s.st !== "ok" || vis[s.id] < 0.02); // na névoa, some com quem o maneja
      { // soquete: nas mãos de alguém, no chão onde caiu, ou nos ganchos da flecha
        const q = VARA.get(g), v = g.vara; t.haste.visible = !g.wreck;
        if ((v.de || v.quem) && q?.na && !some) { t.haste.position.copy(q.p); t.haste.quaternion.setFromUnitVectors(Z, q.d); }
        else { const p = V(), dir = new THREE.Quaternion(); if (v.chao) { p.set(v.x - Math.sin(v.f) * 1.05, 0, v.z - Math.cos(v.f) * 1.05); p.y = T.at(p.x, p.z) + 0.05; const y = T.at(v.x + Math.sin(v.f) * 1.05, v.z + Math.cos(v.f) * 1.05) + 0.05; dir.setFromUnitVectors(Z, V(Math.sin(v.f) * 2.1, y - p.y, Math.cos(v.f) * 2.1).normalize()); const k = t.novo ? 1 : 1 - Math.exp(-dt * 7); t.haste.position.lerp(p, k); t.haste.quaternion.slerp(dir, k); } else { t.haste.position.set(...GANCHOS.p).applyMatrix4(M.root); t.haste.quaternion.setFromUnitVectors(Z, V(...GANCHOS.d).normalize().transformDirection(M.root)); } }
        t.novo = false;
      }
      { // cartucho e projétil: na mão de quem busca, na do carregador, na boca
        const c = carrega && !some ? carga(sec) : null; if (c?.k !== "tiro") t.tipo = -1; const busca = quem("cradle") ?? (c && !c.passa ? quem("take") : undefined), boca = quem("insert") ?? g.crew[1]; t.saco.visible = t.tiro.visible = false;
        if (c && (c.k === "saco" || g.took || sec < TEMPO.leva2)) {
          const o = c.k === "saco" ? t.saco : t.tiro, p = V(), eixo = V(0, 0, -1).transformDirection(M.tube), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion().setFromUnitVectors(Z, eixo); let ok = false;
          if (mao(busca)) { p.addVectors(l, r).multiplyScalar(0.5); q0.setFromUnitVectors(Z, V().subVectors(r, l).normalize()); ok = true; }
          if (c.passa > 0 && mao(boca)) { const q = V().addVectors(l, r).multiplyScalar(0.5), d = new THREE.Quaternion().setFromUnitVectors(Z, V().subVectors(r, l).normalize()); if (ok) { p.lerp(q, c.passa); q0.slerp(d, c.passa); } else { p.copy(q); q0.copy(d); } ok = true; }
          if (c.entra > 0 && ok && quem("insert")) { p.lerp(naBoca(c.entra).applyMatrix4(M.tube), Math.min(1, c.entra * 4)); q0.slerp(q1, Math.min(1, c.entra * 2.5)); }
          if (ok) { o.visible = c.entra < 0.985; o.position.copy(p); o.quaternion.copy(q0); if (o === t.tiro) { if (t.tipo < 0) t.tipo = S.art.metal(g) ? 2 : g.smooth ? 1 : 0; o.geometry = P.tiro[t.tipo]; } }
        }
      }
      { const s = quem("cord"); t.corda.visible = false; if (s && !some && mao(s)) { const p = V(0, 0.14, -0.42).applyMatrix4(M.tube), d = V().subVectors(r, p), L = d.length(); if (L < 2.6) { t.corda.visible = true; t.corda.position.copy(p); t.corda.quaternion.setFromUnitVectors(Z, d.divideScalar(L)); t.corda.scale.set(1, 1, L); } } }
      { // caixa: no chão ou suspensa entre os dois homens
        const b = g.box, on = b.st !== "sem", y = T.at(b.x, b.z), c = Math.cos(b.face), s = Math.sin(b.face), lift = (t.alt += ((b.st === "leva" && !some ? 0.4 * Math.min(1, b.t * 1.4) : 0) - t.alt) * (1 - Math.exp(-dt * 6))), tilt = Math.atan2(T.at(b.x - c * 0.5, b.z + s * 0.5) - T.at(b.x + c * 0.5, b.z - s * 0.5), 1); t.caixa.visible = t.tampa.visible = on; if (!on) continue;
        t.caixa.position.x += (b.x - t.caixa.position.x) * (Math.abs(b.x - t.caixa.position.x) > 1 ? 1 : 0.4); t.caixa.position.z += (b.z - t.caixa.position.z) * (Math.abs(b.z - t.caixa.position.z) > 1 ? 1 : 0.4); t.caixa.position.y = y + lift; t.caixa.rotation.set(0, b.face, -tilt * 0.8, "YXZ"); t.caixa.updateMatrix();
        t.abre = some ? 0 : tampa(b, a);
        t.tampa.matrix.copy(t.caixa.matrix).multiply(m4.makeRotationX(-t.abre).setPosition(0, 0.42, -0.235)); t.tampa.matrix.decompose(t.tampa.position, t.tampa.quaternion, t.tampa.scale);
        if (t.abre > 0.02) for (let k = 0; k < b.n; k++) this.cheias[g.smooth ? 1 : 0].setMatrixAt(n[g.smooth ? 1 : 0]++, m4.compose(V(((k % 8) - 3.5) * 0.105, 0.29, (Math.floor(k / 8) - 1) * 0.125), Q.setFromAxisAngle(V(1, 0, 0), -Math.PI / 2), V(1, 1, 1)).premultiply(t.caixa.matrix));
      }
    }
    this.cheias.forEach((q, k) => { q.count = n[k]; q.instanceMatrix.needsUpdate = true; });
  }
  /** Malhas refeitas no nível gráfico atual. */
  regeo() { { const v = this.pecas(), P = (this.P = this.faz()); for (const t of this.trem) { t.haste.geometry = P.haste; t.saco.geometry = P.saco; t.tiro.geometry = P.tiro[0]; t.corda.geometry = P.corda; t.caixa.geometry = P.caixa; t.tampa.geometry = P.tampa; } for (const b of this.balls) b.geometry = P.tiro[0]; this.cheias.forEach((q, k) => { q.geometry = P.tiro[k]; }); for (const q of Object.values(v).flat()) q.dispose(); }
    const B = [barrel(0xa07a36), barrel(0x6d5a3c)], C = carriage(), Wh = wheel(), old = new Set<THREE.BufferGeometry>(); for (const i of this.it) { const c = i.root.children[0] as THREE.Mesh; old.add(c.geometry); old.add(i.tube.geometry); c.geometry = C; i.tube.geometry = B[i.g.smooth ? 1 : 0]; for (const w of i.wheels) { old.add(w.geometry); w.geometry = Wh; } } for (const g of old) g.dispose(); }
  /** Roda quebrada: o eixo arria. Destruído: rodas no chão e o tubo fora do reparo. */
  private broken(i: (typeof this.it)[0]) {
    const { g, root, tube, wheels: [A, B] } = i, sd = g.id % 2 ? 1 : -1, bad = g.fix > 0 && !g.spiked; A.position.set(-0.72, R, 0.05); B.position.set(0.72, R, 0.05); A.rotation.z = B.rotation.z = 0; tube.position.set(0, GUN.muzzle, 0.05); tube.rotation.z = tube.rotation.y = 0;
    if (!bad && !g.wreck) return; const w = sd > 0 ? B : A, o = sd > 0 ? A : B; root.rotation.z += sd * -0.42; root.position.y -= 0.16; const c = Math.cos(sd * 0.42), s = Math.sin(sd * 0.42), lay = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x * c - y * s, x * s + y * c, z); m.rotation.set(0, 0, sd * 0.42 + Math.PI / 2 - 0.08); }; // deitada no chão, apesar do reparo torto
    lay(w, sd * 1.35, 0.2, 0.6); if (!g.wreck) return; root.rotation.x += 0.12; lay(o, -sd * 1.1, 0.35, -1.5); tube.position.set(sd * 0.62, 0.42, 0.5); tube.rotation.set(0.22, sd * 0.7, 0.4);
  }
  update(a: number, dt: number, rut: (x: number, z: number, f: number) => void, trail: (x: number, y: number, z: number) => void) {
    const T = this.sim.ter;
    for (const i of this.it) {
      const { g, root } = i, s = Math.sin(g.face), c = Math.cos(g.face), x = g.x - s * g.rec, z = g.z - c * g.rec, f = T.at(x + s * 0.3, z + c * 0.3), b = T.at(x - s * 2.1, z - c * 2.1), l = T.at(x - c * 0.72, z + s * 0.72), r = T.at(x + c * 0.72, z - s * 0.72), y = (l + r) / 2;
      root.position.set(x, y, z); root.rotation.set(Math.atan2(b - f, 2.4) * 0.9, g.face, Math.atan2(r - l, 1.44)); i.tube.rotation.x = -(g.el + root.rotation.x); for (const w of i.wheels) w.rotation.x = g.roll - g.rec / R; this.broken(i); root.updateMatrixWorld(true); { const M = CARRO.get(g); if (M) { M.root.copy(root.matrixWorld); M.tube.copy(i.tube.matrixWorld); } else CARRO.set(g, { root: root.matrixWorld.clone(), tube: i.tube.matrixWorld.clone() }); } // o tubo aponta para a elevação real, qualquer que seja o declive
      const L = this.last.get(g) ?? { x, z, d: 0 }; L.d += Math.hypot(x - L.x, z - L.z); L.x = x; L.z = z; this.last.set(g, L); if (L.d > 0.45) { L.d = 0; for (const k of [-1, 1]) rut(x + c * 0.72 * k, z - s * 0.72 * k, g.face); }
    }
    this.servico(a, dt);
    this.balls.forEach((m, k) => { const s = this.sim.art.shells[k]; m.visible = !!s; if (s) { m.position.set(s.px + (s.x - s.px) * a, s.py + (s.y - s.py) * a, s.pz + (s.z - s.pz) * a); m.geometry = this.pecas().tiro[s.gun.smooth ? 1 : 0]; m.rotation.set(-Math.atan2(s.vy, Math.hypot(s.vx, s.vz)), Math.atan2(s.vx, s.vz), s.t * 40, "YXZ"); trail(m.position.x, m.position.y, m.position.z); } });
  }
}

/** Caminho da carga, no eixo do tubo: das mãos do carregador à boca, e para dentro. */
const LADO = new THREE.Vector3(0.36, 0.02, 1.36), BOCA = new THREE.Vector3(0, 0, 1.2), DENTRO = new THREE.Vector3(0, 0, 0.9);
export const naBoca = (u: number) => (u < 0.55 ? new THREE.Vector3().lerpVectors(LADO, BOCA, u / 0.55) : new THREE.Vector3().lerpVectors(BOCA, DENTRO, (u - 0.55) / 0.45));
