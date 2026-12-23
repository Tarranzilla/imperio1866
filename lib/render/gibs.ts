import * as THREE from "three";
import type { Terrain } from "../sim/terrain";

interface Piece { im: THREE.InstancedMesh; i: number; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; k: number; r: number; still: boolean; hit: number; drip: number }
/** Formas por farda: 0 cabeça, 1 braço, 2 antebraço, 3 perna, 4 canela. */
export type Shapes = (uni: number) => THREE.BufferGeometry[];

/** Pedaços arrancados pelos canhões: voam, quicam, rolam e ficam no campo. */
export class Gibs {
  group = new THREE.Group(); limit = 2000; private pools = new Map<number, { im: THREE.InstancedMesh; free: number[]; n: number }>(); private shapes = new Map<number, THREE.BufferGeometry[]>(); private all: Piece[] = []; private air: Piece[] = [];
  private ter: Terrain; private make: Shapes; private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }); private m = new THREE.Matrix4(); private s = new THREE.Vector3(); private dq = new THREE.Quaternion(); private e = new THREE.Vector3();
  constructor(ter: Terrain, make: Shapes) { this.ter = ter; this.make = make; }
  get count() { return this.all.length; }

  /** Troca as formas de todos os pedaços, inclusive dos que já estão no campo. */
  refaz(make: Shapes) { this.make = make; this.shapes.clear(); for (const [key, p] of this.pools) { const u = key >> 3; let G = this.shapes.get(u); if (!G) this.shapes.set(u, (G = make(u))); p.im.geometry = G[key & 7]; } }
  private slot(uni: number, kind: number) {
    const key = uni * 8 + kind; let G = this.shapes.get(uni); if (!G) this.shapes.set(uni, (G = this.make(uni))); let p = this.pools.get(key);
    if (p && !p.free.length && p.n === p.im.instanceMatrix.count) { // cheio: dobra a lotação
      const old = p.im, im = this.mesh(G[kind], p.n * 2); (im.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array); im.count = p.n; this.group.remove(old); old.dispose(); for (const q of this.all) if (q.im === old) q.im = im; p.im = im;
    }
    if (!p) this.pools.set(key, (p = { im: this.mesh(G[kind], 32), free: [], n: 0 })); const i = p.free.pop() ?? p.n++; p.im.count = p.n; return { im: p.im, i };
  }
  private mesh(g: THREE.BufferGeometry, n: number) { const im = new THREE.InstancedMesh(g, this.mat, n); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; this.group.add(im); return im; }
  private write(p: Piece) { p.im.setMatrixAt(p.i, this.m.compose(p.p, p.q, this.s.setScalar(p.k))); p.im.instanceMatrix.needsUpdate = true; }

  add(uni: number, kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, k: number) {
    const R = Math.random, { im, i } = this.slot(uni, kind); const p: Piece = { im, i, p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(vx, vy, vz), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), w: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(22), k, r: kind ? 0.07 : 0.11, still: false, hit: 0, drip: 0 };
    this.all.push(p); this.air.push(p); this.write(p); this.trim();
  }
  trim() { while (this.limit && this.all.length > this.limit) { const p = this.all.shift()!, o = [...this.pools.values()].find((q) => q.im === p.im); p.im.setMatrixAt(p.i, this.m.makeScale(0, 0, 0)); p.im.instanceMatrix.needsUpdate = true; o?.free.push(p.i); const a = this.air.indexOf(p); if (a >= 0) this.air.splice(a, 1); } }
  /** `drip`: pinga sangue no ar; `land`: bateu no chão. */
  update(dt: number, drip: (p: THREE.Vector3) => void, land: (x: number, z: number, vx: number, vz: number) => void) {
    for (let h = Math.min(dt, 0.4); h > 1e-4; h -= 0.034) { const d = Math.min(h, 0.034);
      for (let k = this.air.length - 1; k >= 0; k--) {
        const p = this.air[k]; p.v.y -= 9.81 * d; p.p.addScaledVector(p.v, d); const a = p.w.length() * d; if (a > 1e-5) p.q.premultiply(this.dq.setFromAxisAngle(this.e.copy(p.w).normalize(), a));
        if ((p.drip -= d) <= 0 && p.hit < 2) { p.drip = 0.05; drip(p.p); }
        const g = Math.max(-0.1, this.ter.at(p.p.x, p.p.z)) + p.r * p.k; if (p.p.y > g) continue;
        p.p.y = g; if (p.hit++ < 3) land(p.p.x, p.p.z, p.v.x, p.v.z); p.v.y = Math.abs(p.v.y) * 0.28; p.v.x *= 0.5; p.v.z *= 0.5; p.w.multiplyScalar(0.45);
        if (p.v.length() < 0.7 || p.hit > 7) { p.still = true; // deita o membro no chão
          this.e.set(0, 1, 0).applyQuaternion(p.q); if (p.r < 0.1 && Math.abs(this.e.y) > 0.12) { const flat = new THREE.Vector3(this.e.x, 0, this.e.z); if (flat.lengthSq() < 1e-4) flat.set(1, 0, 0); p.q.premultiply(this.dq.setFromUnitVectors(this.e, flat.normalize())); } this.air.splice(k, 1); }
      } }
    for (const p of this.air) this.write(p); for (const p of this.all) { if (!p.still) continue; p.still = false; this.write(p); p.hit = 99; }
  }
  /** O chão cedeu ou subiu embaixo deles. */
  refit(near: Set<number>) { for (const p of this.all) if (p.hit === 99 && near.has(this.ter.idx(p.p.x, p.p.z))) { p.p.y = Math.max(-0.1, this.ter.at(p.p.x, p.p.z)) + p.r * p.k; this.write(p); } }
}
