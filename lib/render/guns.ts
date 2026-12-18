import * as THREE from "three";
import { GUN, type Gun } from "../sim/artillery";
import type { Sim } from "../sim/sim";
import { mergeGeometries, paint } from "./ground";
import { LOD, lod } from "./detail";

const R = 0.72, WOOD = 0x5f6b45, IRON = 0x2b2a28; // reparo verde-oliva e ferragens
const clean = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((q) => { q.deleteAttribute("uv"); return q; }))!;
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c, 0.12);
function barrel(BRONZE: number) {
  const P: [number, number][] = [[0, -0.62], [0.05, -0.62], [0.06, -0.55], [0.03, -0.52], [0.115, -0.48], [0.13, -0.44], [0.125, -0.1], [0.108, -0.06], [0.1, 0.35], [0.082, 0.85], [0.096, 0.97], [0.098, 1.03], [0.05, 1.05], [0.046, 1.04], [0.044, 0.7], [0, 0.69]];
  const g = new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), lod(14, 36)).rotateX(Math.PI / 2); return clean([paint(g, BRONZE, 0.06), paint(new THREE.CylinderGeometry(0.042, 0.042, 0.36, lod(8, 18)).rotateZ(Math.PI / 2), BRONZE), ...(LOD.hi ? [-0.44, 0.35, 0.95].map((z, k) => paint(new THREE.TorusGeometry([0.131, 0.101, 0.097][k], 0.012, 6, 36).translate(0, 0, z), BRONZE, 0.04)) : []), paint(new THREE.CylinderGeometry(0.043, 0.043, 0.02, lod(10, 20)).rotateX(Math.PI / 2).translate(0, 0, 1.03), 0x0a0806)]);
}
function carriage() {
  return clean([box(0.07, 0.24, 1.05, -0.17, 0.86, 0.05, WOOD, 0.06), box(0.07, 0.24, 1.05, 0.17, 0.86, 0.05, WOOD, 0.06), box(0.24, 0.2, 2.1, 0, 0.47, -1.25, WOOD, -0.27), box(0.1, 0.1, 1.5, 0, 0, 0, IRON).rotateY(Math.PI / 2).translate(0, 0.72, 0.05), box(0.3, 0.06, 0.3, 0, 0.2, -2.15, IRON), box(0.04, 0.04, 0.7, 0, 0.3, -2.5, 0x6b4d2f, 0.25), box(0.05, 0.22, 0.05, 0, 0.78, -0.42, IRON), box(0.42, 0.26, 0.3, 0, 0.75, -0.75, 0x55603f), ...(LOD.hi ? [...[-0.17, 0.17].flatMap((x) => [0.65, 0.2, -0.3].map((z) => box(0.075, 0.25, 0.03, x, 0.86, z, IRON, 0.06))), ...[-0.12, 0.12].flatMap((x) => [-0.6, -1.1, -1.7].map((z) => box(0.03, 0.03, 0.03, x, 0.6 + (z + 0.6) * -0.28 + 0.12, z, IRON))), paint(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 10).translate(0, 0.86, -0.42), IRON), paint(new THREE.TorusGeometry(0.07, 0.012, 5, 14).rotateX(Math.PI / 2).translate(0, 1.0, -0.42), IRON), box(0.39, 0.025, 0.27, 0, 0.89, -0.75, 0x48523a)] : [])]);
}
function wheel() { const g: THREE.BufferGeometry[] = [paint(new THREE.TorusGeometry(R - 0.04, 0.042, lod(6, 10), lod(24, 56)), WOOD, 0.2), paint(new THREE.TorusGeometry(R - 0.008, 0.018, lod(4, 6), lod(24, 56)), IRON), paint(new THREE.CylinderGeometry(0.09, 0.11, 0.26, lod(10, 20)).rotateX(Math.PI / 2), WOOD), ...(LOD.hi ? [paint(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 20).rotateX(Math.PI / 2).translate(0, 0, 0.1), IRON), paint(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 10).rotateX(Math.PI / 2), IRON), ...Array.from({ length: 14 }, (_, k) => paint(new THREE.SphereGeometry(0.014, 6, 4).translate(Math.cos(k * 0.449) * (R - 0.008), Math.sin(k * 0.449) * (R - 0.008), 0.02), IRON))] : [])]; for (let k = 0; k < 6; k++) g.push(paint(new THREE.BoxGeometry((R - 0.05) * 2, 0.045, 0.04).rotateZ((k * Math.PI) / 6), WOOD, 0.15)); return clean(g.map((q) => (q.index ? q.toNonIndexed() : q))).rotateY(Math.PI / 2); }

/** Canhões, granadas em voo e a caixa de munição ao lado de cada peça. */
export class Guns {
  group = new THREE.Group(); private it: { g: Gun; root: THREE.Group; tube: THREE.Mesh; wheels: THREE.Mesh[]; px: number; pz: number }[] = []; private balls: THREE.Mesh[] = []; private sim: Sim; private last = new Map<Gun, { x: number; z: number; d: number }>();
  constructor(sim: Sim) {
    this.sim = sim; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), b = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.55 }), B = [barrel(0xa07a36), barrel(0x6d5a3c)], C = carriage(), Wh = wheel();
    const mesh = (g: THREE.BufferGeometry, k: THREE.Material) => { const q = new THREE.Mesh(g, k); q.castShadow = q.receiveShadow = true; return q; };
    for (const g of sim.art.guns) { const root = new THREE.Group(), tube = mesh(B[g.smooth ? 1 : 0], b), ws = [-0.72, 0.72].map((x) => { const w = mesh(Wh, m); w.position.set(x, R, 0.05); return w; }); tube.position.set(0, GUN.muzzle, 0.05); root.rotation.order = "YXZ"; root.add(mesh(C, m), tube, ...ws); this.group.add(root); this.it.push({ g, root, tube, wheels: ws, px: g.x, pz: g.z }); }
    const s = new THREE.SphereGeometry(0.1, 10, 8), sm = new THREE.MeshStandardMaterial({ color: 0x191715, roughness: 0.5, metalness: 0.5 }); for (let k = 0; k < 8; k++) { const q = mesh(s, sm); q.visible = false; this.balls.push(q); this.group.add(q); }
  }
  /** Malhas refeitas no nível gráfico atual. */
  regeo() { const B = [barrel(0xa07a36), barrel(0x6d5a3c)], C = carriage(), Wh = wheel(), old = new Set<THREE.BufferGeometry>(); for (const i of this.it) { const c = i.root.children[0] as THREE.Mesh; old.add(c.geometry); old.add(i.tube.geometry); c.geometry = C; i.tube.geometry = B[i.g.smooth ? 1 : 0]; for (const w of i.wheels) { old.add(w.geometry); w.geometry = Wh; } } for (const g of old) g.dispose(); }
  /** Roda quebrada: o eixo arria. Destruído: rodas no chão e o tubo fora do reparo. */
  private broken(i: (typeof this.it)[0]) {
    const { g, root, tube, wheels: [A, B] } = i, sd = g.id % 2 ? 1 : -1, bad = g.fix > 0 && !g.spiked; A.position.set(-0.72, R, 0.05); B.position.set(0.72, R, 0.05); A.rotation.z = B.rotation.z = 0; tube.position.set(0, GUN.muzzle, 0.05); tube.rotation.z = tube.rotation.y = 0;
    if (!bad && !g.wreck) return; const w = sd > 0 ? B : A, o = sd > 0 ? A : B; root.rotation.z += sd * -0.42; root.position.y -= 0.16; const c = Math.cos(sd * 0.42), s = Math.sin(sd * 0.42), lay = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x * c - y * s, x * s + y * c, z); m.rotation.set(0, 0, sd * 0.42 + Math.PI / 2 - 0.08); }; // deitada no chão, apesar do reparo torto
    lay(w, sd * 1.35, 0.2, 0.6); if (!g.wreck) return; root.rotation.x += 0.12; lay(o, -sd * 1.1, 0.35, -1.5); tube.position.set(sd * 0.62, 0.42, 0.5); tube.rotation.set(0.22, sd * 0.7, 0.4);
  }
  update(a: number, rut: (x: number, z: number, f: number) => void, trail: (x: number, y: number, z: number) => void) {
    const T = this.sim.ter;
    for (const i of this.it) {
      const { g, root } = i, s = Math.sin(g.face), c = Math.cos(g.face), x = g.x - s * g.rec, z = g.z - c * g.rec, f = T.at(x + s * 0.3, z + c * 0.3), b = T.at(x - s * 2.1, z - c * 2.1), l = T.at(x - c * 0.72, z + s * 0.72), r = T.at(x + c * 0.72, z - s * 0.72), y = (l + r) / 2;
      root.position.set(x, y, z); root.rotation.set(Math.atan2(b - f, 2.4) * 0.9, g.face, Math.atan2(r - l, 1.44)); i.tube.rotation.x = -(g.el + root.rotation.x); for (const w of i.wheels) w.rotation.x = g.roll - g.rec / R; this.broken(i); // o tubo aponta para a elevação real, qualquer que seja o declive
      const L = this.last.get(g) ?? { x, z, d: 0 }; L.d += Math.hypot(x - L.x, z - L.z); L.x = x; L.z = z; this.last.set(g, L); if (L.d > 0.45) { L.d = 0; for (const k of [-1, 1]) rut(x + c * 0.72 * k, z - s * 0.72 * k, g.face); }
    }
    this.balls.forEach((m, k) => { const s = this.sim.art.shells[k]; m.visible = !!s; if (s) { m.position.set(s.px + (s.x - s.px) * a, s.py + (s.y - s.py) * a, s.pz + (s.z - s.pz) * a); trail(m.position.x, m.position.y, m.position.z); } });
  }
}
