// Torrões: a terra que a granada arranca sobe em pedaços, cai, rola e fica no campo.
import * as THREE from "three";
import type { Terrain } from "../sim/terrain";
import { LOD } from "./detail";

const CAP = 1600, R = Math.random;
interface T { i: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; s: THREE.Vector3; q: THREE.Quaternion; ax: THREE.Vector3; w: number; voa: boolean }
export class Torroes {
  im: THREE.InstancedMesh; private L: (T | undefined)[] = []; private ar: T[] = []; private n = 0; private ter: Terrain; private M = new THREE.Matrix4(); private P = new THREE.Vector3(); private Q = new THREE.Quaternion(); private C = new THREE.Color();
  constructor(ter: Terrain) {
    this.ter = ter; const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.88 + 0.13 * Math.sin(x * 2.6 + y * 1.7) * Math.cos(z * 2.3 + x) + 0.06 * Math.sin(y * 5 + z * 4); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals();
    this.im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), CAP); this.im.count = 0; this.im.castShadow = this.im.receiveShadow = true; this.im.frustumCulled = false; this.im.setColorAt(0, this.C.set(1, 1, 1));
  }
  get voando() { return this.ar.length; }
  private poe(t: T) { this.im.setMatrixAt(t.i, this.M.compose(this.P.set(t.x, t.y, t.z), t.q, t.s)); this.im.instanceMatrix.needsUpdate = true; }
  /** `forca` 1 é uma granada; a bala que ricocheteia levanta menos. */
  estoura(x: number, z: number, forca = 1) {
    const T = this.ter, wet = T.mud[T.idx(x, z)] > 0.4, k = Math.round((LOD.top ? 62 : LOD.hi ? 38 : 20) * forca * forca);
    for (const t of this.L) if (t && !t.voa) { const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz) || 1; if (d < 4 * forca) { const f = (1 - d / (4 * forca)) * 6; t.vx = (dx / d) * f; t.vz = (dz / d) * f; t.vy = 1 + f * 0.8; t.voa = true; this.ar.push(t); } }
    for (let j = 0; j < k; j++) {
      const i = this.n++ % CAP, old = this.L[i]; if (old?.voa) this.ar = this.ar.filter((q) => q !== old); const a = R() * 6.283, big = R() ** 3, v = (2 + R() * 6.5) * (1 - big * 0.45) * forca, s = (0.035 + big * 0.2) * (0.6 + 0.4 * forca), r0 = R() * 1.2 * forca, X = x + Math.sin(a) * r0, Z = z + Math.cos(a) * r0;
      const t: T = { i, x: X, y: T.at(X, Z) + 0.1, z: Z, vx: Math.sin(a) * v, vy: (3 + R() * 7) * (1 - big * 0.4) * forca, vz: Math.cos(a) * v, s: new THREE.Vector3(s * (0.8 + R() * 0.6), s * (0.55 + R() * 0.4), s * (0.8 + R() * 0.6)), q: new THREE.Quaternion().random(), ax: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), w: (R() - 0.5) * 16, voa: true };
      this.L[i] = t; this.ar.push(t); const b = (wet ? 0.55 : 0.85) + R() * 0.45; if (R() < 0.16) this.C.setRGB(0.15 * b, 0.17 * b, 0.06 * b); else this.C.setRGB(0.24 * b, 0.155 * b, 0.092 * b); this.im.setColorAt(i, this.C); this.im.instanceColor!.needsUpdate = true; this.im.count = Math.max(this.im.count, i + 1); // alguns levam o capim junto
    }
  }
  update(dt: number) {
    if (!this.ar.length) return; dt = Math.min(dt, 0.12); let n = 0;
    for (const t of this.ar) {
      t.vy -= 9.8 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt; t.q.premultiply(this.Q.setFromAxisAngle(t.ax, t.w * dt)); const g = this.ter.at(t.x, t.z), f = g + t.s.y * 0.35;
      if (g < -0.02 && t.y < 0) { t.voa = false; t.s.setScalar(0); } // afundou
      else if (t.y < f) { t.y = f; const sx = this.ter.at(t.x - 0.3, t.z) - this.ter.at(t.x + 0.3, t.z), sz = this.ter.at(t.x, t.z - 0.3) - this.ter.at(t.x, t.z + 0.3); t.vy = Math.abs(t.vy) * 0.18; t.vx = t.vx * 0.42 + sx * 1.6; t.vz = t.vz * 0.42 + sz * 1.6; t.w *= 0.5; if (t.vy < 0.5 && Math.hypot(t.vx, t.vz) < 0.55) { t.voa = false; t.y = g + t.s.y * 0.15; } }
      this.poe(t); if (t.voa) this.ar[n++] = t;
    } this.ar.length = n;
  }
}
