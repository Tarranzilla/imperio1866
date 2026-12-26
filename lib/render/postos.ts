// Postos avançados: o toldo de lona, as esteiras, a bandeira amarela e a tralha dos enfermeiros. Uma malha só por posto, feita na medida do chão.
// Cada peça sabe onde está em cada altura da obra, sempre apoiada em algo: a armação deitada se ergue com a lona enrolada, a lona cai dos dois lados e é esticada até os esteios.
// Só se reescrevem as peças que andaram, e só quando `obra` ou `dano` mudam. Desmontar é o mesmo filme ao contrário.
import * as THREE from "three";
import type { Posto } from "../sim/postos";
import { clamp } from "../sim/rng";
import type { Sim } from "../sim/sim";
import type { Side } from "../sim/types";
import { REFLEXO } from "./agua";
import type { Flame } from "./firelight";
import { paint } from "./ground";
import { box, cyl } from "./homes";

const PAU = 0x5d4a35, CORDA = 0x9a865c, LONA = 0xcdc3a6, FERRO = 0x2b2926, PALHA = 0xa99263, PALHA_E = 0x7f6c44, AMARELO = 0xe0b52c;
/** Cumeeira e beiras: meia medida em x e em z, e alturas do chão. */
const CX = 2.72, EX = 3, EZ = 2.7, LX = 3.2, LZ = 2.82, CUME = 2.84, BEIRA = 2.2;
/** Colunas e fileiras do pano; a última de cada lado é a barra, que pende. */
const NI = 27, NJ = 21;
/** Metros a que alguém do jogador enxerga o posto inimigo, e a que o perde. */
const VE = 120, PERDE = 130;
/** Segundos: queda do toldo, tempo em que os restos ficam no campo e tempo de sumirem. */
const CAI = 1.1, RESTOS = 50, SOME = 4;
const { sin, cos, abs, min, max, sqrt, PI } = Math, hyp = (x: number, y: number, z = 0) => sqrt(x * x + y * y + z * z);
const suave = (u: number) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); }, passo = (a: number, b: number, v: number) => clamp((v - a) / (b - a), 0, 1), entre = (a: number, b: number, w: number) => a + (b - a) * w;

type G = THREE.BufferGeometry;
/** Peça rígida: vértices `i` a `i + n` da malha; `u`: quanto já andou, da última vez que foi escrita. */
interface Peca { i: number; n: number; u: number }
/** Esteio: do pé (x, z) até a ponta, que ao ser erguido vem do chão na direção (dx, dz). */
interface Esteio extends Peca { x: number; z: number; pe: number; L: number; dx: number; dz: number; ang: number; tx: number; ty: number; tz: number }

const M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Vector3(), CIMA = new THREE.Vector3(0, 1, 0);

/** Um posto desenhado: a malha, e o que a faz mudar com a obra, com os estragos e ao vir abaixo. */
class Toldo {
  mesh: THREE.Mesh; readonly x: number; readonly z: number; readonly y0: number; readonly p: Posto; vez = 0; /** Último ponto da obra escrito. */ obra = -1; dano = -1; /** Segundos desde que veio abaixo; -1: está de pé. */ ruina = -1; private feita = -1; readonly luz = { x: 0, y: 0, z: 0 };
  private ter: Sim["ter"]; private B!: Float32Array; private BN!: Float32Array; private P!: Float32Array; private N!: Float32Array; private I!: Uint16Array; private I0!: Uint16Array;
  private pinos: Peca[] = []; private cerca: { q: Peca; x: number; y: number; z: number }[] = []; private est: Esteio[] = []; private viga!: Peca; private cordas: { q: Peca; e: number; x: number; y: number; z: number; de: number; ut: number }[] = []; private esteiras: { q: Peca; x: number; z: number; de: number }[] = []; private mastro!: Esteio; private pano!: Peca; private tralha: { q: Peca; x: number; y: number; z: number; de: number }[] = [];
  /** Lona esticada: lugar final de cada ponto. */ private F = new Float32Array(NI * NJ * 3); private lona = 0; private tri = 0; private u: [number, number, number] = [-1, -1, -1]; private cota = new Float32Array(9); /** Alturas das duas pontas da cumeeira, já de pé. */ private topo = [0, 0];
  private sem: number; private f: number; private lado: number;

  constructor(p: Posto, sim: Sim, mat: THREE.Material) {
    this.p = p; this.ter = sim.ter; this.x = p.x; this.z = p.z; this.y0 = sim.ter.at(p.x, p.z); this.sem = p.id * 2 + p.side + 1; this.f = p.side ? 1 : -1; this.lado = this.r(1) < 0.5 ? -1 : 1; this.mede(this.cota);
    this.mesh = new THREE.Mesh(this.monta(), mat); this.mesh.position.set(p.x, this.y0, p.z); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.layers.enable(REFLEXO); this.mesh.matrixAutoUpdate = false; this.mesh.updateMatrix();
  }
  /** Sorte que é sempre a mesma neste posto. */
  private r(k: number) { const v = sin(this.sem * 78.233 + k * 12.9898) * 43758.5453; return v - Math.floor(v); }
  private j(k: number, a: number) { return (this.r(k) - 0.5) * 2 * a; }
  /** Altura do chão, a partir da do centro. */
  private h(x: number, z: number) { return this.ter.at(this.x + x, this.z + z) - this.y0; }
  private mede(o: Float32Array) { for (let k = 0; k < 9; k++) o[k] = this.ter.at(this.x + ((k % 3) - 1) * 3, this.z + (((k / 3) | 0) - 1) * 2.6); }
  private antes = new Float32Array(9); private quieto = 0;
  /** O chão mudou desde que foi feito, e já sossegou? */
  get torto() { const o = NOVE; this.mede(o); let muda = false, mexe = false; for (let k = 0; k < 9; k++) { if (abs(o[k] - this.cota[k]) > 0.01) muda = true; if (abs(o[k] - this.antes[k]) > 0.002) mexe = true; } this.antes.set(o); const agora = performance.now(); if (mexe) this.quieto = agora; return muda && agora - this.quieto > 4000; }

  // ---------- feitio ----------
  private monta(): G {
    const P: number[] = [], N: number[] = [], C: number[] = [], A: number[] = [], I: number[] = [], h = (x: number, z: number) => this.h(x, z), j = (k: number, a: number) => this.j(k, a), { lado, f } = this;
    const poe = (L: G[], a: (x: number, y: number, z: number) => [number, number, number, number] = () => ZERO4): Peca => { const i = P.length / 3; for (const g of L) { const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, o = P.length / 3; for (let k = 0; k < p.count; k++) { P.push(p.getX(k), p.getY(k), p.getZ(k)); N.push(n.getX(k), n.getY(k), n.getZ(k)); C.push(c.getX(k), c.getY(k), c.getZ(k)); A.push(...a(p.getX(k), p.getY(k), p.getZ(k))); I.push(o + k); } } return { i, n: P.length / 3 - i, u: -1 }; };
    // o plano que melhor acompanha o chão: dele se medem as alturas, sem deixar a lona baixa demais onde o terreno sobe
    const a = (h(3, 0) - h(-3, 0)) / 6, b = (h(0, 2.7) - h(0, -2.7)) / 5.4; let c0 = -1; for (let x = -3; x <= 3; x += 1.5) for (let z = -2.7; z <= 2.7; z += 1.35) c0 = max(c0, h(x, z) - a * x - b * z - 0.12); const plano = (x: number, z: number) => a * x + b * z + max(0, c0);
    const pau = (L: number, r: number, n = 6): G => { const g = new THREE.CylinderGeometry(r * 0.8, r, L, n, 4).translate(0, L / 2, 0), p = g.attributes.position, k = this.r(P.length) * 6; for (let q = 0; q < p.count; q++) { const v = p.getY(q) / L; p.setX(q, p.getX(q) + r * 0.7 * sin(v * 5 + k) * v * (1 - v) * 4); p.setZ(q, p.getZ(q) + r * 0.7 * cos(v * 4 + k) * v * (1 - v) * 4); } return paint(g, PAU, 0.18); };
    const esteio = (x: number, z: number, topo: number, r: number, dx: number, dz: number, extra: G[] = []): Esteio => { const pe = h(x, z), L = topo - pe + 0.12, l = hyp(dx, dz) || 1; dx /= l; dz /= l; const ang = Math.acos(clamp((h(x + dx * L, z + dz * L) - pe) / L, -0.7, 0.7)); return { ...poe([pau(L, r), ...extra]), x, z, pe, L, dx, dz, ang, tx: x, ty: topo, tz: z }; };

    // estacas cravadas e a corda que marca o lugar
    const fora: [number, number][] = [[-4.1 + j(2, 0.18), -4.15 + j(3, 0.18)], [4.1 + j(4, 0.18), -4.15 + j(5, 0.18)], [4.1 + j(6, 0.18), 4.15 + j(7, 0.18)], [-4.1 + j(8, 0.18), 4.15 + j(9, 0.18)], [-4.85 + j(10, 0.15), j(11, 0.15)], [4.85 + j(12, 0.15), j(13, 0.15)]];
    for (const [k, [x, z]] of fora.entries()) { const y = h(x, z), i = z ? Math.atan2(x, z) : 0; this.pinos.push(poe([paint(new THREE.CylinderGeometry(0.026, 0.018, 0.42, 5).rotateX(0.32).rotateY(i + j(20 + k, 0.3)).translate(x, y + 0.08, z), PAU, 0.2)])); }
    for (let k = 0; k < 4; k++) { const [x0, z0] = fora[k], [x1, z1] = fora[(k + 1) % 4], L: number[][] = []; for (let e = 0; e <= 7; e++) { const w = e / 7, x = entre(x0, x1, w), z = entre(z0, z1, w); L.push([x, max(entre(h(x0, z0), h(x1, z1), w) + 0.2 - 0.07 * sin(PI * w), h(x, z) + 0.03), z]); } this.cerca.push({ q: poe([fio(L, 0.012)]), x: x0, y: h(x0, z0) + 0.15, z: z0 }); }

    // armação da cumeeira: os dois esteios se erguem juntos, com a viga e a lona enrolada
    const cy = CUME + j(30, 0.07); for (const d of [-1, 1]) this.est.push(esteio(d * CX, 0, plano(d * CX, 0) + cy, 0.055, j(31, 0.05), -f));
    const by = [0, 1, 2, 3].map((k) => BEIRA + j(33 + k, 0.05)), canto: [number, number][] = [[-EX, -EZ], [EX, -EZ], [EX, EZ], [-EX, EZ]].map(([x, z], k) => [x + j(38 + k, 0.09), z + j(43 + k, 0.07)]); canto.forEach(([x, z], k) => this.est.push(esteio(x, z, max(plano(x, z) + by[k], h(x, z) + 2.05), 0.042, x, j(48 + k, 0.8))));
    this.viga = poe([paint(new THREE.CylinderGeometry(0.036, 0.042, 1, 6).rotateZ(PI / 2), PAU, 0.18)]);
    // cordas, dos paus às estacas
    for (const [e, k] of [[2, 0], [3, 1], [4, 2], [5, 3], [0, 4], [1, 5]]) { const [x, z] = fora[k], L: number[][] = []; for (let q = 0; q <= 5; q++) L.push([0.016 * sin((PI * q) / 5), q / 5, 0]); this.cordas.push({ q: poe([fio(L, 0.011)]), e, x, y: h(x, z) + 0.22, z, de: 0.68 + 0.012 * k, ut: -1 }); }

    // esteiras: palha, cada uma um pouco torta, coladas ao chão
    for (let k = 0; k < 6; k++) { const x = ((k % 3) - 1) * 1.75 + j(60 + k, 0.03), z = k < 3 ? -1.35 : 1.35, g = new THREE.PlaneGeometry(0.86 + j(66 + k, 0.03), 1.95, 6, 13).rotateX(-PI / 2).rotateY(j(72 + k, 0.035)), p = g.attributes.position, n = p.count, C2 = new Float32Array(n * 3), ca = new THREE.Color(PALHA).multiplyScalar(0.9 + this.r(78 + k) * 0.25), cb = new THREE.Color(PALHA_E);
      for (let q = 0; q < n; q++) { const cx = q % 7, cz = (q / 7) | 0, beira = cx === 0 || cx === 6 || cz === 0 || cz === 13; p.setY(q, beira ? -0.012 : 0.04 + 0.008 * sin(cx * 2.4 + cz + k)); if (beira) p.setX(q, p.getX(q) + 0.012 * sin(cz * 9 + k)); const w = cz === 1 || cz === 12 ? 0.85 : cz === 4 || cz === 8 ? 0.5 : (cz * 7 + cx * 3 + k) % 3 === 0 ? 0.28 : 0; C2[q * 3] = entre(ca.r, cb.r, w); C2[q * 3 + 1] = entre(ca.g, cb.g, w); C2[q * 3 + 2] = entre(ca.b, cb.b, w); }
      g.setAttribute("color", new THREE.BufferAttribute(C2, 3)); g.computeVertexNormals(); this.esteiras.push({ q: poe([g.toNonIndexed()]), x, z, de: 0.76 + 0.018 * k }); }

    // bandeira do hospital: amarela, num mastro à parte
    { const x = -lado * (3.75 + j(80, 0.15)), z = f * (1.75 + j(81, 0.25)), g = new THREE.PlaneGeometry(1.25, 0.84, 10, 5).translate(0.66, 0, 0), p = g.attributes.position; for (let q = 0; q < p.count; q++) p.setY(q, p.getY(q) - 0.07 * p.getX(q) ** 2); g.computeVertexNormals(); this.mastro = esteio(x, z, h(x, z) + 4.55 + j(82, 0.2), 0.04, -lado, 0.35);
      const pano = poe([paint(g, AMARELO, 0.05), paint(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 4).translate(0.035, 0, 0), CORDA)], (X) => [0, 0.02 * X, 0.13 * X, 2]); this.tralha.push({ q: pano, x: 0, y: 0, z: 0, de: 0.92 }); }

    // tralha dos enfermeiros, numa das cabeceiras
    const X = lado * 3.2, chao = (x: number, z: number, rx: number, rz: number) => min(h(x - rx, z - rz), h(x + rx, z - rz), h(x - rx, z + rz), h(x + rx, z + rz)) - 0.012, gira = (L: G[], ry: number) => L.map((g) => g.rotateY(ry)), larga = (L: G[], x: number, z: number, rx: number, rz: number, de: number, ry: number, brilho = false) => this.tralha.push({ q: poe(gira(L, ry), brilho ? () => [0, 0, 0, 1] : undefined), x, y: chao(x, z, rx, rz), z, de });
    // baú: a tampa aberta para fora, e em cima do que há dentro um pano com a serra, a pinça e os vidros
    larga([box(0.34, 0.27, 0.64, 0, 0.135, 0, 0x6f4f2e), box(0.29, 0.02, 0.59, 0, 0.272, 0, 0x2a211a), box(0.35, 0.028, 0.65, 0, 0.05, 0, 0x54402a), ...[-0.2, 0.2].map((z) => box(0.352, 0.274, 0.035, 0, 0.137, z, FERRO)), box(0.045, 0.26, 0.64, 0.205, 0.39, 0, 0x75572f, 0, -0.22), ...[-0.2, 0.2].map((z) => box(0.052, 0.262, 0.035, 0.205, 0.39, z, FERRO, 0, -0.22)), box(0.24, 0.012, 0.32, -0.02, 0.288, -0.1, 0xcfc6b0, 0.12), box(0.022, 0.008, 0.25, -0.06, 0.298, -0.1, 0x8a8c8a, 0.2), box(0.035, 0.02, 0.09, -0.085, 0.302, 0.05, 0x54402a, 0.2), box(0.012, 0.008, 0.17, 0.02, 0.298, -0.13, 0x9a9c9a, -0.3), box(0.012, 0.008, 0.15, 0.05, 0.298, -0.07, 0x9a9c9a, -0.15), cyl(0.026, 0.028, 0.12, -0.05, 0.33, 0.13, 0x2f4a33), cyl(0.011, 0.011, 0.05, -0.05, 0.41, 0.13, 0xb8a47c), cyl(0.024, 0.024, 0.1, 0.03, 0.325, 0.19, 0x6b3d1e), cyl(0.028, 0.03, 0.09, -0.06, 0.32, 0.23, 0xb8b09a)], X, -f * (1.24 + j(84, 0.08)), 0.2, 0.32, 0.86, (lado < 0 ? PI : 0) + j(85, 0.14));
    larga([paint(new THREE.CylinderGeometry(0.155, 0.125, 0.27, 12, 1, true).translate(0, 0.135, 0), 0x7a5c3a, 0.22), paint(new THREE.CircleGeometry(0.142, 12).rotateX(-PI / 2).translate(0, 0.2, 0), 0x4a565a), ...[0.05, 0.2].map((y) => paint(new THREE.CylinderGeometry(0.13 + y * 0.12, 0.127 + y * 0.12, 0.022, 12, 1, true).translate(0, y, 0), FERRO)), paint(new THREE.TorusGeometry(0.152, 0.007, 4, 12, PI).rotateX(-1.15).translate(0, 0.262, 0), FERRO)], X + lado * j(86, 0.08), -f * (0.62 + j(87, 0.06)), 0.12, 0.12, 0.89, this.r(88) * 6);
    larga([[0x6d5f55, 0], [0x7b7768, 1], [0x5b5a50, 2], [0x8a7a66, 3]].slice(0, 3 + +(this.r(89) < 0.5)).map(([c, k]) => almofada(0.4 - k * 0.012, 0.075, 0.5 - k * 0.02, c, k * 0.068 + 0.04, j(90 + k, 0.13), j(94 + k, 0.02))), X + lado * 0.02, -f * (1.95 + j(98, 0.06)), 0.18, 0.22, 0.92, j(99, 0.15));
    // lampião, num gancho do esteio
    { const x = lado * CX, y = plano(x, 0) + 1.78, d = -lado * 0.21; this.luz.x = x + d; this.luz.y = y; this.luz.z = 0; const e = this.r(100) * 3; this.tralha.push({ q: poe([box(0.26, 0.022, 0.022, d * 0.5, 0.21, 0, FERRO), cyl(0.004, 0.004, 0.09, d, 0.155, 0, FERRO, 0, 0, 4), cyl(0.018, 0.058, 0.05, d, 0.095, 0, FERRO, 0, 0, 8), cyl(0.058, 0.062, 0.03, d, -0.075, 0, FERRO, 0, 0, 8), ...[0, 1, 2].map((k) => cyl(0.004, 0.004, 0.14, d + 0.05 * sin(e + k * 2.09), 0.005, 0.05 * cos(e + k * 2.09), FERRO, 0, 0, 4))]), x, y, z: 0, de: 0.95 }); this.tralha.push({ q: poe([cyl(0.036, 0.042, 0.125, d, 0.005, 0, 0xf2c98a, 0, 0, 8)], () => [0, 0, 0, 1]), x, y, z: 0, de: 0.95 }); }

    // a lona, por último: tem triângulos próprios
    this.lona = P.length / 3; this.tri = I.length; this.topo = [this.est[0].ty, this.est[1].ty]; const F = this.F, base = new THREE.Color(LONA).multiplyScalar(0.94 + this.r(101) * 0.1), suja = new THREE.Color(0x8d8063), [e0, e1, ...K] = this.est, q1 = this.r(102) * 6, q2 = this.r(103) * 6;
    for (let n = 0; n < NJ; n++) for (let m = 0; m < NI; m++) {
      const barraX = m === 0 || m === NI - 1, barraZ = n === 0 || n === NJ - 1, s = clamp((m - 1) / (NI - 3), 0, 1) * 2 - 1, t0 = clamp((n - 1) / (NJ - 3), 0, 1) * 2 - 1, t = Math.sign(t0) * abs(t0) ** 1.5 /* mais fileiras junto da cumeeira, para a viga não furar o pano */, k = (n * NI + m) * 3, meio = m > 1 && m < NI - 2 && n > 1 && n < NJ - 2 && n !== (NJ - 1) / 2;
      let x = s * LX + (meio ? 0.07 * (cha(m, n, this.sem) - 0.5) : 0), z = t * LZ + (meio ? 0.09 * abs(t) * (cha(n, m, this.sem + 3) - 0.5) : 0); x += 0.05 * sin(t * 5 + q1) * abs(s); z += 0.06 * sin(s * 4 + q2) * abs(t); const T = min(1.05, abs(z) / EZ), g = z < 0 ? [K[0], K[1]] : [K[3], K[2]], X1 = (x - g[0].tx) / (g[1].tx - g[0].tx), beira = entre(g[0].ty, g[1].ty, X1) - 0.11 * max(0, 1 - (2 * X1 - 1) ** 2) + 0.05 - 0.25 * max(0, abs(x) - EX), cume = entre(e0.ty, e1.ty, (x + CX) / (2 * CX)) + 0.05 - 0.35 * max(0, abs(x) - CX - 0.2);
      let y = entre(cume, beira, T) - 0.115 * sin(PI * min(1, T)) * (0.75 + 0.5 * cha(m >> 2, n >> 2, 7)) + 0.016 * sin(x * 3.1 + q1) * sin(z * 2.7 + q2) * T; y += 0.012 * sin(Math.atan2(abs(z) - EZ, abs(x) - EX) * 14) * Math.exp(-hyp(abs(x) - EX, abs(z) - EZ) * 1.6); // rugas que saem dos cantos
      if (barraX || barraZ) { y -= 0.075 + 0.035 * sin(m * 1.7 + n * 2.3 + q1); if (barraX) x += 0.012 * s; if (barraZ) z += 0.012 * t; }
      F[k] = x; F[k + 1] = y; F[k + 2] = z; P.push(x, y, z); N.push(0, 1, 0); const pega = hyp(abs(x) - EX, abs(z) - EZ), am = min(1, pega) * min(1, abs(t) * 2.5) * (1 - 0.6 * s * s); A.push(0, 0.02 * am, barraX || barraZ ? 0.02 : 0, -1);
      const w = clamp((barraX || barraZ ? 0.32 : 0) + (m % 5 === 1 && !barraX ? 0.16 : 0) + 0.3 * max(0, cha(m >> 1, n >> 1, 11) - 0.62) + 0.22 * max(0, sin(x * 1.3 + q2) * sin(z * 1.9 + q1)) * abs(t), 0, 1); C.push(entre(base.r, suja.r, w), entre(base.g, suja.g, w), entre(base.b, suja.b, w));
    }
    for (let n = 0; n < NJ - 1; n++) for (let m = 0; m < NI - 1; m++) { const o = this.lona + n * NI + m; if ((m + n) & 1) I.push(o, o + NI, o + 1, o + 1, o + NI, o + NI + 1); else I.push(o, o + NI, o + NI + 1, o, o + NI + 1, o + 1); }
    this.pano = { i: this.lona, n: NI * NJ, u: -1 };

    const g = new THREE.BufferGeometry(); this.P = new Float32Array(P); this.B = this.P.slice(); this.N = new Float32Array(N); this.BN = this.N.slice(); this.I = new Uint16Array(I); this.I0 = this.I.slice();
    g.setAttribute("position", new THREE.BufferAttribute(this.P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.N, 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(C), 3)); g.setAttribute("aV", new THREE.BufferAttribute(new Float32Array(A), 4)); g.setIndex(new THREE.BufferAttribute(this.I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 7); return g;
  }

  // ---------- montagem ----------
  /** Escreve a peça com a matriz `M`. */
  private escreve(q: Peca) {
    const { B, BN, P, N } = this, e = M.elements, nulo = abs(e[0]) + abs(e[1]) + abs(e[2]) < 1e-5; for (let k = q.i * 3, f = k + q.n * 3; k < f; k += 3) {
      const x = B[k], y = B[k + 1], z = B[k + 2]; P[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; if (nulo) continue;
      const a = BN[k], b = BN[k + 1], c = BN[k + 2], X = e[0] * a + e[4] * b + e[8] * c, Y = e[1] * a + e[5] * b + e[9] * c, Z = e[2] * a + e[6] * b + e[10] * c, l = hyp(X, Y, Z) || 1; N[k] = X / l; N[k + 1] = Y / l; N[k + 2] = Z / l;
    }
  }
  /** Põe o esteio a `u` do caminho entre deitado e de pé; `t`: tamanho, para quando ele aparece. */
  private ergue(e: Esteio, u: number, t: number) { const w = suave(u), a = e.ang * (1 - w); e.u = u + t; Q.setFromAxisAngle(E.set(e.dz, 0, -e.dx), a); M.compose(V.set(e.x, e.pe + entre(0.05, -0.12, w), e.z), Q, S.setScalar(max(1e-6, t))); this.escreve(e); const s = sin(a) * e.L * t; e.tx = e.x + e.dx * s; e.tz = e.z + e.dz * s; e.ty = V.y + cos(a) * e.L * t; }
  /** Leva as peças ao ponto `o` da obra, com `d` de estrago; `r`: quanto do toldo já veio abaixo. Verdadeiro se algo mudou. */
  poe(o: number, d: number, r = 0): boolean {
    d = d > 0.3 ? Math.ceil(((d - 0.3) / 0.7) * 6) / 6 : 0; if (abs(o - this.obra) < 0.0015 && d === this.dano && (r === 0 || r === this.feita) && !(o >= 1 && this.obra < 1) && !(o <= 0 && this.obra > 0)) return false; const novoD = d !== this.dano; this.obra = o; this.dano = d; this.feita = r;
    const t = passo(0, 0.012, o), cai = r > 0; let mexe = novoD || cai;
    for (const c of this.cerca) { const u = 1 - passo(0, 0.1, o); if (u !== c.q.u) { c.q.u = u; M.makeScale(max(1e-6, u), max(1e-6, u), max(1e-6, u)).setPosition(c.x * (1 - u), c.y * (1 - u), c.z * (1 - u)); this.escreve(c.q); } } // enrolada até a estaca
    this.est.forEach((e, k) => { let u = k < 2 ? passo(0.015, 0.25, o) : passo(0.2 + 0.035 * (k - 2), 0.33 + 0.035 * (k - 2), o); if (cai) u = min(u, 1 - (k < 2 ? r : passo(0.12 * (k - 2), 0.55 + 0.12 * (k - 2), r))); else if (d && k === 2 + (this.sem % 4)) u = min(u, 1 - 0.16 * d); if (u + t !== e.u) { this.ergue(e, u, t); mexe = true; } });
    const [A, Z] = this.est; if (mexe) { V.set(Z.tx - A.tx, Z.ty - A.ty, Z.tz - A.tz); const l = V.length(); Q.setFromUnitVectors(E.set(1, 0, 0), V.multiplyScalar(1 / (l || 1))); M.compose(V.set((A.tx + Z.tx) / 2, (A.ty + Z.ty) / 2 - 0.01 * t, (A.tz + Z.tz) / 2), Q, S.set(max(1e-6, (l + 0.5) * t), max(1e-6, t), max(1e-6, t))); this.escreve(this.viga); }
    const cai1 = passo(0.4, 0.54, o), estica = passo(0.54, 0.72, o), U = this.u; if (mexe || cai1 !== U[0] || estica !== U[1] || t !== U[2]) { U[0] = cai1; U[1] = estica; U[2] = t; this.estende(cai1, estica, t, d, r); }
    for (const c of this.cordas) { const u = passo(c.de, c.de + 0.06, o), e = this.est[c.e]; if (u === c.q.u && !mexe) continue; c.q.u = u; const w = suave(u), x = entre(e.tx, c.x, w), z = entre(e.tz, c.z, w), y = entre(max(e.ty - 1.3, this.h(e.tx, e.tz) + 0.05), c.y, w); V.set(x - e.tx, y - e.ty, z - e.tz); const l = V.length() || 1; Q.setFromUnitVectors(CIMA, V.multiplyScalar(1 / l)); const g = u > 0 ? min(1, u * 5) : 1e-6; M.compose(V.set(e.tx, e.ty, e.tz), Q, S.set(g, max(1e-6, l * g), g)); this.escreve(c.q); }
    for (const c of this.esteiras) { const u = passo(c.de, c.de + 0.055, o); if (u === c.q.u) continue; c.q.u = u; this.desenrola(c, suave(u)); }
    { const m = this.mastro, u = cai ? min(passo(0.8, 0.9, o), 1 - 0.95 * passo(0.25, 1, r)) : passo(0.8, 0.9, o), s = passo(0.78, 0.795, o); const era = m.u; if (u + s !== era) this.ergue(m, u, s); const b = this.tralha[0], w = passo(0.9, 0.97, o); if (b.q.u !== w || u + s !== era) { b.q.u = w; const a = m.ang * (1 - suave(u)), k = entre(0.45, m.L - 0.55, suave(w)); Q.setFromAxisAngle(E.set(m.dz, 0, -m.dx), a); V.set(0, k, 0).applyQuaternion(Q); V.x += m.x; V.y += m.pe - 0.12 * suave(u); V.z += m.z; M.compose(V, Q, S.setScalar(w > 0 && !(cai && r > 0.93) ? min(1, 0.25 + w * 3) : 1e-6)); this.escreve(b.q); } }
    for (let k = 1; k < this.tralha.length; k++) { const c = this.tralha[k], preso = k > 3; /* o lampião cai com o esteio */ let u = passo(c.de, c.de + 0.03, o); if (preso && cai) u = 0; if (u === c.q.u) continue; c.q.u = u; const g = max(1e-6, suave(u)); M.makeScale(g, g, g).setPosition(c.x, c.y, c.z); this.escreve(c.q); }
    if (novoD) this.estraga(d); const a = this.mesh.geometry.attributes; a.position.needsUpdate = a.normal.needsUpdate = true; return true;
  }
  /** Esteira `c` desenrolada até `u`, da cabeceira para os pés. */
  private desenrola(c: { q: Peca; x: number; z: number }, u: number) { const { B, P } = this, q = c.q, b = this.f; for (let k = q.i * 3, f = k + q.n * 3; k < f; k += 3) { const lz = B[k + 2], v = (lz * b) / 1.95 + 0.5, w = min(v, u), x = c.x + (u > 0 ? B[k] : 0), z = c.z + (w - 0.5) * 1.95 * b; P[k] = x; P[k + 2] = z; P[k + 1] = u > 0 ? this.h(x, z) + B[k + 1] + (v > u ? 0.07 * (1 - u) * (0.6 + 0.4 * sin(v * 40)) : 0) : -3; } }
  /** A lona: enrolada na viga, caída dos dois lados, esticada até os cantos, e por fim no chão. */
  private estende(cai: number, estica: number, t: number, d: number, r: number) {
    const { F, P, N, est } = this, [A, Z] = est, w1 = suave(cai), w2 = suave(estica), o0 = this.lona * 3; if (t <= 0) { for (let k = o0, f = k + NI * NJ * 3; k < f; k += 3) { P[k] = P[k + 2] = 0; P[k + 1] = -2; } return; } const rd = r * r, L = 2 * CX, ruim = 2 + (this.sem % 4), cx = ruim === 2 || ruim === 5 ? -1 : 1, cz = ruim < 4 ? -1 : 1;
    for (let n = 0; n < NJ; n++) for (let m = 0; m < NI; m++) {
      const k = (n * NI + m) * 3, fx = F[k], fy = F[k + 1], fz = F[k + 2], s = (fx + CX) / L, Rx = entre(A.tx, Z.tx, s), Ry = entre(A.ty, Z.ty, s) + 0.05, Rz = entre(A.tz, Z.tz, s), lado = n < (NJ - 1) / 2 ? -1 : 1, v = abs(fz) / LZ, dobra = sin(fx * 5.3 + n * 0.25);
      let x = fx, y = fy, z = fz; if (w2 < 1) {
        const dz = fz, dy = fy - (entre(this.topo[0], this.topo[1], s) + 0.05), l = hyp(dz, dy), ang = Math.atan2(abs(dz), -dy) * w2 + 0.07 * (1 - w2); const sobra = max(0, v - w1), sol = sobra > 0 ? l * (w1 / v) : l; let px = fx, py = Ry - sol * cos(ang), pz = Rz + lado * (sol * sin(ang) + 0.075 * min(1, v * 27) * min(1, w1 * 6) * (1 - w2)) + 0.09 * dobra * min(v, w1) * (1 - w2); // pendurada
        const g = this.h(px, clamp(pz, -4, 4)) + 0.03 + 0.03 * v; if (py < g) { pz += lado * (g - py) * 0.35; py = g; }
        if (sobra > 0) { const a = sobra * 11, q = (0.05 + 0.05 * v * (1 - w1)) * t * min(1, sobra * 9); px = entre(Rx, px, w1); py -= q * (1 - cos(a)); pz += lado * q * sin(a); } /* o resto do rolo vai descendo com ela */ x = px; y = py; z = pz;
      }
      if (d) { const V1 = min(1, v); y -= d * (0.42 * sin(PI * V1) * (0.4 + 0.9 * cha(m >> 2, n >> 2, 23)) + 0.75 * Math.exp(-((fx / EX - cx) ** 2 + (fz / EZ - cz) ** 2) * 2.2)) * w2; }
      if (r > 0) { const gx = fx * 0.94 + 0.12 * sin(n * 1.3), gz = fz * 0.4 + 0.1 * sin(m * 1.1 + n) - this.f * 0.25, q = this.h(gx, gz) + 0.05 + 0.17 * abs(sin(fx * 2.3 + this.sem) * cos(fz * 3.1 + fx)) * (1 - 0.6 * v); x = entre(x, gx, rd); z = entre(z, gz, rd); y = max(entre(y, q, rd), this.h(x, z) + 0.04); }
      const e = o0 + k; P[e] = x; P[e + 1] = y; P[e + 2] = z;
    }
    for (let n = 0; n < NJ; n++) for (let m = 0; m < NI; m++) { // de onde a luz bate
      const e = o0 + (n * NI + m) * 3, a = o0 + (n * NI + max(0, m - 1)) * 3, b = o0 + (n * NI + min(NI - 1, m + 1)) * 3, c = o0 + (max(0, n - 1) * NI + m) * 3, f = o0 + (min(NJ - 1, n + 1) * NI + m) * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[f] - P[c], vy = P[f + 1] - P[c + 1], vz = P[f + 2] - P[c + 2];
      const x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, l = hyp(x, y, z); if (l > 1e-7) { N[e] = x / l; N[e + 1] = y / l; N[e + 2] = z / l; }
    }
  }
  /** Rasgos: cada ponto diz ao programa quanto falta para o pano se abrir ali (-1,5 é a beira, que ele esgarça e escurece); os triângulos de todo vazios se fecham. */
  private estraga(d: number) {
    const { I, I0 } = this, o = this.lona, g = this.mesh.geometry, A = g.attributes.aV.array as Float32Array; for (let n = 0; n < NJ; n++) for (let m = 0; m < NI; m++) A[(o + n * NI + m) * 4 + 3] = d ? -1 - clamp(0.5 + (d * 0.5 - this.furo(m, n)) * 2, 0, 1) : -1;
    for (let n = 0, k = this.tri; n < NJ - 1; n++) for (let m = 0; m < NI - 1; m++, k += 6) for (let e = 0; e < 6; e += 3) { const some = A[I0[k + e] * 4 + 3] < -1.62 && A[I0[k + e + 1] * 4 + 3] < -1.62 && A[I0[k + e + 2] * 4 + 3] < -1.62; for (let c = 0; c < 3; c++) I[k + e + c] = some ? I0[k + e] : I0[k + e + c]; }
    g.index!.needsUpdate = true; g.attributes.aV.needsUpdate = true;
  }
  /** Quanto cada ponto da lona resiste: manchas, para os rasgos virem juntos. */
  private furo(m: number, n: number) { const a = this.sem * 1.7; return 0.5 + 0.28 * sin(m * 0.83 + a) * cos(n * 0.71 - a) + 0.2 * sin(m * 0.37 - n * 0.59 + a * 2); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
const NOVE = new Float32Array(9), ZERO4: [number, number, number, number] = [0, 0, 0, 0];
const cha = (a: number, b: number, c: number) => { const v = sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Corda por uma fila de pontos: três faces, sem tampas. */
function fio(L: number[][], r: number): G {
  const P: number[] = [], I: number[] = []; L.forEach((p, k) => { const a = L[max(0, k - 1)], b = L[min(L.length - 1, k + 1)]; V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); E.set(abs(V.y) > 0.9 ? 1 : 0, abs(V.y) > 0.9 ? 0 : 1, 0).cross(V).normalize(); S.crossVectors(V, E); for (let e = 0; e < 3; e++) { const c = cos(e * 2.094) * r, s = sin(e * 2.094) * r; P.push(p[0] + E.x * c + S.x * s, p[1] + E.y * c + S.y * s, p[2] + E.z * c + S.z * s); } });
  for (let k = 0; k < L.length - 1; k++) for (let e = 0; e < 3; e++) { const a = k * 3 + e, b = k * 3 + ((e + 1) % 3); I.push(a, b, a + 3, b, b + 3, a + 3); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return paint(g, CORDA, 0.25);
}
/** Cobertor dobrado: cantos moles, em vez de um tijolo. */
function almofada(w: number, h: number, d: number, c: number, y: number, ry: number, x: number): G { const g = new THREE.BoxGeometry(w, h, d, 4, 2, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i) / w, Z = p.getZ(i) / d, k = 1 - 0.55 * max(abs(X), abs(Z)) ** 3 * 4 * abs(p.getY(i) / h); p.setXYZ(i, p.getX(i) * (1 - 0.12 * Z * Z), p.getY(i) * k + 0.006 * sin(X * 9 + Z * 7), p.getZ(i) * (1 - 0.1 * X * X)); } g.computeVertexNormals(); return paint(g.rotateY(ry).translate(x, y, 0), c, 0.1); }

/** Os postos dos dois lados. Os do inimigo só aparecem com alguém nosso por perto, ou quando o jogo mostra tudo. */
export class PostosView {
  readonly group = new THREE.Group(); /** Algo parado mudou, para a sombra de longe; `aos`: mudança que ainda continua. */ mudou: (aos?: boolean) => void = () => {}; /** Terra pisada debaixo do toldo. */ pisa: (x: number, z: number) => void = () => {};
  private sim: Sim; private T = new Map<Posto, Toldo>(); private restos: Toldo[] = []; private perto = new Map<Posto, boolean>(); private u = { uT: { value: 0 }, uN: { value: 0 } }; private mat: THREE.MeshStandardMaterial; private vez = 0; private olha = 0; private chao = 0; private tudo = false; private player: Side | -1 = -1;
  constructor(sim: Sim) {
    this.sim = sim; const m = (this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: THREE.DoubleSide }));
    m.onBeforeCompile = (s) => { // `aV`: balanço no vento e o que é: 1 a chama do lampião, 2 bandeira, -1 lona inteira, -1,5 beira de rasgo
      s.uniforms.uT = this.u.uT; s.uniforms.uN = this.u.uN; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aV; uniform float uT; varying float vQue; varying vec3 vPo;").replace("#include <begin_vertex>", `#include <begin_vertex>
        vQue=aV.w; vPo=position; { float a=aV.w>1.5?uT*5.2-position.x*4.+position.y*.9:uT*1.5+position.x*1.1+position.z*.8; transformed+=aV.xyz*(sin(a)+.45*sin(a*1.9+1.3)); }`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uN; varying float vQue; varying vec3 vPo;").replace("#include <color_fragment>", `#include <color_fragment>
        if(vQue<-1.02){ float e=-vQue-1.+.05*sin(vPo.x*17.+3.*sin(vPo.z*11.))+.045*sin(vPo.z*23.+2.*sin(vPo.x*19.))+.02*sin((vPo.x+vPo.z)*71.); if(e>.5) discard; diffuseColor.rgb*=mix(vec3(1.),vec3(.1,.085,.075),smoothstep(.2,.46,e)); }`).replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif(vQue>.5&&vQue<1.5) totalEmissiveRadiance+=diffuseColor.rgb*uN;")
        .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>
        #if NUM_DIR_LIGHTS > 0
        if(vQue<-.5||vQue>1.5) reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.,.88,.62)*.13*clamp(-dot(normal,directLight.direction),0.,1.); // o sol passa um pouco pelo pano
        #endif`);
    };
    m.customProgramCacheKey = () => "postos"; // uma malha escondida, para o programa ficar pronto na abertura e não na hora em que o primeiro posto aparece
    const g = new THREE.BufferGeometry(); for (const [n, k] of [["position", 3], ["normal", 3], ["color", 3], ["aV", 4]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k)); const f = new THREE.Mesh(g, m); f.castShadow = f.receiveShadow = true; f.visible = false; this.group.add(f);
  }
  /** O posto está desenhado? Quem não o vê também não vê os feridos que estão nele. */
  visto(p: Posto) { return this.tudo || p.side === this.player || !!this.perto.get(p); }
  /** `t`: relógio do vento, em segundos; `dt`: tempo de jogo passado; `fog`: névoa de guerra ligada. */
  update(t: number, dt: number, player: Side | -1, fog: boolean) {
    const S = this.sim, tudo = player === -1 || !fog || S.winner >= 0, vez = ++this.vez; this.u.uT.value = t % 1000; this.u.uN.value = 0.35 + 5 * clamp(1 - S.light * 1.4, 0, 1); this.player = player; if (tudo !== this.tudo) { this.tudo = tudo; this.olha = 0; }
    const agora = performance.now(), confere = agora > this.chao; if (confere) this.chao = agora + 500; if (agora > this.olha) { this.olha = agora + 250; if (!tudo) this.enxerga(player as Side); }
    for (const med of S.med) for (const p of med.postos.L) {
      let refeito = false; const meu = p.side === player || player === -1, on = this.visto(p) && (p.obra > 0 || (meu && p.st === "vai") || p.st === "monta"); let v = this.T.get(p);
      if (v && (v.x !== p.x || v.z !== p.z || (confere && v.torto))) { refeito = v.x === p.x && v.z === p.z; v.dispose(); this.T.delete(p); v = undefined; this.mudou(); }
      if (!v) { if (!on) continue; v = new Toldo(p, S, this.mat); this.T.set(p, v); this.group.add(v.mesh); this.mudou(); } v.vez = vez;
      if (v.mesh.visible !== on) { v.mesh.visible = on; this.mudou(); } if (!on) continue; const era = v.obra; if (v.poe(p.obra, p.dano)) { this.mudou(!(p.obra >= 1 || era < 0)); if (!refeito && era <= 0.3 && p.obra > 0.3) this.pisa(p.x, p.z); }
    }
    for (const [p, v] of this.T) if (v.vez !== vez) { this.T.delete(p); this.perto.delete(p); this.mudou(); if (v.mesh.visible && v.obra > 0.3) { v.ruina = 0; this.restos.push(v); } else v.dispose(); }
    if (this.restos.length && dt > 0) { let n = 0; for (const v of this.restos) { const a = v.ruina; v.ruina += dt; if (a < CAI) { v.poe(v.obra, max(0.72, 0.3 + v.dano * 0.7), min(1, v.ruina / CAI)); this.mudou(true); } const s = v.ruina - RESTOS; if (s > SOME) { v.dispose(); this.mudou(); continue; } if (s > 0) { v.mesh.position.y = v.y0 - 0.45 * (s / SOME) - 4.2 * max(0, s / SOME - 0.9) * 10; v.mesh.updateMatrix(); } this.restos[n++] = v; } this.restos.length = n; } // o que sobrou afunda no capim
  }
  /** Quem do jogador está perto de cada posto inimigo. */
  private enxerga(player: Side) {
    for (const p of this.sim.med[1 - player].postos.L) { const r = this.perto.get(p) ? PERDE : VE; let v = false; for (const s of this.sim.lados[player]) { const x = s.x - p.x, z = s.z - p.z; if (s.st === "ok" && x * x + z * z < r * r) { v = true; break; } } this.perto.set(p, v); }
  }
  /** Os lampiões, para iluminar em volta. */
  flames(out: Flame[]) { if (this.sim.light > 0.6) return; for (const v of this.T.values()) if (v.mesh.visible && v.obra > 0.975) out.push({ x: v.x + v.luz.x, y: v.y0 + v.luz.y, z: v.z + v.luz.z, i: 9, dance: 0.2 }); }
  dispose() { for (const v of [...this.T.values(), ...this.restos]) v.dispose(); this.T.clear(); this.restos.length = 0; this.mat.dispose(); }
}
