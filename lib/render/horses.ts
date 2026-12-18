import * as THREE from "three";
import type { Sim } from "../sim/sim";
import type { Horse, Side } from "../sim/types";
import { angDiff, clamp } from "../sim/rng";
import { mergeGeometries, paint } from "./ground";
import { lod } from "./detail";

type Ring = [y: number, z: number, rx: number, ry: number];
/** Pele esticada sobre anéis ao longo de uma linha no plano do meio do cavalo. */
function loft(R: Ring[], c: number, s0 = 10) {
  const seg = lod(s0, s0 * 2), P: number[] = [], I: number[] = []; R.forEach(([y, z, rx, ry], i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, uy = (b[1] - a[1]) / L, uz = -(b[0] - a[0]) / L; for (let k = 0; k < seg; k++) { const t = (k / seg) * Math.PI * 2, s = Math.sin(t) * ry; P.push(Math.cos(t) * rx, y + uy * s, z + uz * s); } });
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + ((k + 1) % seg), d = a + seg, e = b + seg; I.push(a, b, d, b, e, d); }
  for (const i of [0, R.length - 1]) { const o = P.length / 3; P.push(0, R[i][0], R[i][1]); for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + ((k + 1) % seg); if (i) I.push(a, b, o); else I.push(b, a, o); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return tint(g, c);
}
const tint = (g: THREE.BufferGeometry, c: number, n = 0.06) => { paint(g, c, n); g.deleteAttribute("uv"); return g.index ? g.toNonIndexed() : g; };
const join = (L: THREE.BufferGeometry[]) => mergeGeometries(L)!;
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, rx = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c);
const DARK = 0x2a2420, NECK: [number, number] = [1.28, 0.48];
const trunk = () => join([loft([[1.2, -0.9, 0.04, 0.07], [1.19, -0.82, 0.19, 0.2], [1.17, -0.58, 0.27, 0.3], [1.11, -0.2, 0.265, 0.3], [1.1, 0.16, 0.28, 0.33], [1.15, 0.44, 0.25, 0.35], [1.17, 0.66, 0.18, 0.27], [1.18, 0.8, 0.05, 0.1]], 0xffffff, 12), loft([[1.36, -0.82, 0.03, 0.04], [1.3, -0.95, 0.06, 0.06], [0.95, -1.06, 0.085, 0.075], [0.6, -1.04, 0.05, 0.05], [0.45, -1.02, 0.01, 0.01]], DARK, 7)]);
/** Pescoço e cabeça, com o giro na base do pescoço. */
const neck = () => join([loft([[1.12, 0.46, 0.17, 0.25], [1.34, 0.66, 0.13, 0.21], [1.58, 0.84, 0.095, 0.16], [1.8, 0.97, 0.078, 0.125], [1.9, 1.04, 0.06, 0.09]], 0xffffff), loft([[1.93, 0.94, 0.05, 0.06], [1.86, 1.05, 0.088, 0.12], [1.74, 1.18, 0.075, 0.1], [1.6, 1.32, 0.052, 0.068], [1.52, 1.4, 0.05, 0.055], [1.49, 1.43, 0.03, 0.03]], 0xffffff, 8), loft([[1.5, 1.39, 0.052, 0.058], [1.485, 1.44, 0.035, 0.035]], 0x4a403a, 8),
  ...[-1, 1].map((s) => tint(new THREE.ConeGeometry(0.032, 0.14, 5).rotateX(0.1).translate(0.055 * s, 2.0, 0.97), 0xffffff)), ...[-1, 1].map((s) => tint(new THREE.SphereGeometry(0.018, 5, 4).translate(0.077 * s, 1.83, 1.1), 0x0a0806)), loft([[1.58, 0.5, 0.02, 0.07], [1.78, 0.68, 0.028, 0.09], [1.96, 0.86, 0.028, 0.08], [1.98, 0.98, 0.02, 0.05]], DARK, 6)].map((g) => g.translate(0, -NECK[0], -NECK[1])));
const upper = (hind: boolean) => loft(hind ? [[0.12, 0, 0.1, 0.17], [-0.1, 0, 0.1, 0.16], [-0.34, -0.03, 0.066, 0.085], [-0.52, -0.05, 0.047, 0.055]] : [[0.1, 0, 0.085, 0.13], [-0.14, 0, 0.078, 0.1], [-0.36, 0.01, 0.055, 0.062], [-0.5, 0.01, 0.045, 0.048]], 0xffffff, 8);
const lower = (hind: boolean) => { const L = hind ? 0.5 : 0.48; return join([loft([[0.03, 0, 0.047, 0.055], [-0.07, 0, 0.034, 0.04], [-L + 0.14, 0, 0.03, 0.033], [-L + 0.07, 0.01, 0.04, 0.042]], 0x5a504a, 7), tint(new THREE.CylinderGeometry(0.04, 0.06, 0.08, 8).translate(0, -L + 0.04, 0.025), 0x15110e)]); };
/** Manta azul com vivo vermelho, lombilho, coldres e arreio. */
const tack = () => join([tint(new THREE.CylinderGeometry(0.325, 0.325, 0.66, 12, 1, true, -1.75, 3.5).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(0.93, -1.06, 1).translate(0, 1.11, -0.08), 0x22345a), loft([[1.47, -0.36, 0.12, 0.05], [1.5, -0.26, 0.17, 0.06], [1.455, -0.06, 0.17, 0.05], [1.5, 0.12, 0.13, 0.06], [1.53, 0.17, 0.06, 0.05]], 0x4a2f1c, 8), box(0.3, 0.12, 0.13, 0, 1.5, -0.45, 0x6b6250), ...[-1, 1].flatMap((s) => [box(0.02, 0.5, 0.035, 0.31 * s, 1.05, 0.02, 0x33231a), box(0.1, 0.02, 0.13, 0.34 * s, 0.79, 0.02, 0x8a8a85), box(0.03, 0.08, 0.66, 0.3 * s, 1.0, -0.08, 0x9c2c22)])]);
const bridle = () => join([box(0.2, 0.022, 0.022, 0, 1.91, 1.03, 0x1d1510), ...[-1, 1].flatMap((s) => [box(0.014, 0.022, 0.4, 0.083 * s, 1.74, 1.2, 0x1d1510, 0.83), box(0.012, 0.018, 0.95, 0.12 * s, 1.5, 0.9, 0x1d1510, 0.12)]), box(0.12, 0.025, 0.13, 0, 1.6, 1.33, 0x1d1510, 0.8)].map((g) => g.translate(0, -NECK[0], -NECK[1])));
const COAT = [0x6e4326, 0x5a331d, 0x8a5a33, 0x3a2a20, 0x9a948a, 0xa7865a, 0x4c2c1a].map((c) => new THREE.Color(c));
const HIP: [number, number, number][] = [[-0.14, 1.0, 0.52], [0.14, 1.0, 0.52], [-0.15, 1.06, -0.62], [0.15, 1.06, -0.62]]; // mãos e pés: esquerda, direita
const GALLOP = [0.55, 0.68, 0.0, 0.16], TROT = [0, 0.5, 0.5, 0];

/** Cavalos: montados, presos, soltos e mortos. */
export class Horses {
  group = new THREE.Group(); private sim: Sim; private pools: THREE.InstancedMesh[] = []; private geo: THREE.BufferGeometry[]; private mat: THREE.Material[]; private cap = 0; private ph: number[] = []; private sp: number[] = []; private fall: number[] = []; private vis: number[] = [];
  /** Sobe e desce com o passo; o cavaleiro acompanha. */
  bob = new Map<Horse, number>(); step: ((x: number, z: number, f: number, left: boolean) => void) | null = null;
  private root = new THREE.Matrix4(); private loc = new THREE.Matrix4(); private tmp = new THREE.Matrix4(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private q = new THREE.Quaternion(); private one = new THREE.Vector3(1, 1, 1); private p = new THREE.Vector3();
  constructor(sim: Sim) {
    this.sim = sim; const hair = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    this.geo = [trunk(), neck(), upper(false), upper(true), lower(false), lower(true), tack(), bridle()]; this.mat = [hair, hair, hair, hair, hair, hair, cloth, cloth]; this.build(64);
  }
  /** Malhas refeitas no nível gráfico atual. */
  regeo() { this.geo = [trunk(), neck(), upper(false), upper(true), lower(false), lower(true), tack(), bridle()]; this.pools.forEach((m, k) => { m.geometry.dispose(); m.geometry = this.geo[k]; }); }
  private build(cap: number) { for (const m of this.pools) { this.group.remove(m); m.dispose(); } this.cap = cap; this.pools = this.geo.map((g, k) => { const n = k > 1 && k < 6 ? 2 : 1, m = new THREE.InstancedMesh(g, this.mat[k], cap * n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; if (k < 6) for (let i = 0; i < cap * n; i++) m.setColorAt(i, COAT[Math.floor((((i / n) | 0) * 0.618 % 1) * 31) % COAT.length]); this.group.add(m); return m; }); }
  private set(k: number, i: number, x: number, y: number, z: number, rx: number) { this.q.setFromEuler(this.e.set(rx, 0, 0)); this.tmp.multiplyMatrices(this.root, this.loc.compose(this.p.set(x, y, z), this.q, this.one)); this.pools[k].setMatrixAt(i, this.tmp); }
  update(a: number, dt: number, player: Side | -1, men: Float32Array, frozen: boolean) {
    const H = this.sim.cav.horses, T = this.sim.ter; if (H.length > this.cap) this.build(Math.max(H.length, this.cap * 2)); const n = H.length;
    for (const h of H) {
      const i = h.id, seen = h.st !== "gone" && (!h.by || h.st !== "up" || men[h.by.id] > 0.3 || player === h.by.side); this.vis[i] = seen ? 1 : 0; const x = h.px + (h.x - h.px) * a, z = h.pz + (h.z - h.pz) * a, f = h.pface + angDiff(h.pface, h.face) * a, dead = h.st === "dead", c = Math.cos(f), s = Math.sin(f);
      if (!frozen) { this.sp[i] = (this.sp[i] ?? 0) + (h.v - (this.sp[i] ?? 0)) * Math.min(1, dt * 6); const p0 = this.ph[i] ?? h.seed, p1 = (this.ph[i] = p0 + (this.sp[i] * dt) / (this.sp[i] > 5 ? 3.3 : 1.9)); this.fall[i] = clamp((this.fall[i] ?? 0) + (dead ? dt * 2.2 : -1), 0, 1); if (!dead && h.v > 0.4 && this.step) { const A = Math.floor(p0 * 4), B = Math.floor(p1 * 4); for (let k = Math.max(A + 1, B - 3); k <= B; k++) { const l = k & 1 ? 0.14 : -0.14, o = k & 2 ? 0.6 : -0.6; this.step(x + c * l + s * o, z - s * l + c * o, f, !(k & 1)); } } }
      const v = this.sp[i] ?? 0, ph = this.ph[i] ?? h.seed, run = clamp((v - 4.8) / 1.6, 0, 1), go = clamp(v / 1.2, 0, 1), F = this.fall[i] ?? 0, ease = F * F * (3 - 2 * F), t = this.sim.t + h.seed * 40, hit = Math.max(0, 1 - (this.sim.t - h.hitT) * 2);
      const bob = go * (run * Math.sin(ph * 6.283 + 0.6) * 0.085 + (1 - run) * Math.abs(Math.sin(ph * 6.283)) * 0.035); this.bob.set(h, bob);
      const g0 = T.at(x + s * 0.7, z + c * 0.7), g1 = T.at(x - s * 0.7, z - c * 0.7), pitch = Math.atan2(g1 - g0, 1.4) * (1 - ease) + go * run * Math.sin(ph * 6.283 + 2.1) * 0.075 - hit * 0.22, side = h.seed < 0.5 ? 1 : -1, y = Math.max(T.at(x, z), -0.4);
      this.q.setFromEuler(this.e.set(pitch, f, ease * 1.5 * side)); this.root.compose(this.p.set(x - c * side * ease * -0.9, y + bob + ease * 0.27, z + s * side * ease * -0.9), this.q, this.one.setScalar(this.vis[i] ? 1 : 0)); this.one.setScalar(1);
      this.set(0, i, 0, 0, 0, 0); this.set(6, i, 0, 0, 0, 0); const graze = h.st !== "up" && !dead && v < 0.3 ? clamp(Math.sin(t * 0.12 + h.seed * 9) * 3, 0, 1) * 1.35 : 0, nod = graze + go * (run * (0.22 + Math.sin(ph * 6.283 + 1.2) * 0.12) + (1 - run) * Math.sin(ph * 12.566) * 0.04) + (1 - go) * Math.sin(t * 0.7) * 0.04 - hit * 0.5 + ease * 0.45;
      this.set(1, i, 0, NECK[0], NECK[1], nod); this.set(7, i, 0, NECK[0], NECK[1], nod);
      for (let k = 0; k < 4; k++) {
        const hind = k > 1, u = ph + GALLOP[k] * run + TROT[k] * (1 - run), w = Math.sin(u * 6.283), cw = Math.cos(u * 6.283), A = go * (0.34 + run * 0.4); let up = -w * A + (hind ? 0.05 : 0), lo = Math.max(0, cw) * go * (0.7 + run * 0.75) + (hind ? 0.06 : 0); if (dead) { up = (hind ? 0.25 : -0.35) * ease + (k % 2 ? 0.25 : -0.1) * ease; lo = (0.35 + (k % 2) * 0.4) * ease; }
        const [hx, hy, hz] = HIP[k], L = hind ? 0.52 : 0.5, kn = hind ? -0.05 : 0.01; this.set(hind ? 3 : 2, i * 2 + (k % 2), hx, hy, hz, up); this.set(hind ? 5 : 4, i * 2 + (k % 2), hx, hy - L * Math.cos(up) - kn * Math.sin(up), hz - L * Math.sin(up) + kn * Math.cos(up), up + lo);
      }
    }
    this.pools.forEach((m, k) => { m.count = n * (k > 1 && k < 6 ? 2 : 1); m.instanceMatrix.needsUpdate = true; });
  }
}
