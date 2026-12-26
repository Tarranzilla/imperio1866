// Destroços: uma peça de trincheira se quebra nas suas próprias partes. Tábuas e estacas partem ao comprido em pedaços lascados, panos viram trapos.
// Quatro malhas para tudo, uma instância por pedaço. Só gasta conta quem está no ar; no chão o pedaço dorme até o terreno mudar ou outro estouro o jogar.
import * as THREE from "three";
import type { Terrain } from "../sim/terrain";
import type { Particles } from "./fx";
import type { Fumaca } from "./fumaca";

/** Uma parte da peça, no espaço dela. `m`: 0 madeira, 1 pano, 2 pedra ou ferro. `s`: 0 tábua, 1 vara, 2 trapo, 3 pedra. Tamanhos: comprido, fino, médio, nos eixos x, y, z de `q`. */
export interface Part { s: 0 | 1 | 2 | 3; m: 0 | 1 | 2; c: THREE.Color; p: THREE.Vector3; q: THREE.Quaternion; d: THREE.Vector3 }
interface Bit { s: number; i: number; id: number; m: 0 | 1 | 2; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; d: THREE.Vector3; c: THREE.Color; char: number; burn: number; age: number; still: boolean }
export interface Burst { x: number; y: number; z: number; f: number; k: number; look: number; dx: number; dz: number; force: number; char: number; fire: boolean }

const CAP = 800, COAL = new THREE.Color(0.03, 0.026, 0.023), R = Math.random;
const flat = (g: THREE.BufferGeometry, f: (v: THREE.Vector3) => void) => { const P = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); f(v); P.setXYZ(i, v.x, v.y, v.z); } const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); return q; };
/** Pontas lascadas: cada fibra acaba numa altura. */
const jag = (y: number, z: number) => 0.09 * Math.sin(y * 9.7 + z * 14.3 + 1);
const shapes = () => [
  flat(new THREE.BoxGeometry(1, 1, 1, 1, 1, 4), (v) => { if (Math.abs(v.x) > 0.49) v.x += Math.sign(v.x) * (jag(v.y, v.z) - 0.05); }),
  flat(new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1).rotateZ(Math.PI / 2), (v) => { if (Math.abs(v.x) > 0.49) v.x += Math.sign(v.x) * (jag(v.y * 1.4, v.z) - 0.05); }),
  flat(new THREE.PlaneGeometry(1, 1, 4, 4).rotateX(-Math.PI / 2), (v) => { const e = Math.max(Math.abs(v.x), Math.abs(v.z)) > 0.49 ? 0.12 : 0, a = v.x, b = v.z; v.y = Math.sin(a * 7 + 1) * 0.5 * Math.cos(b * 6); v.x *= 1 - e * (1 + Math.sin(b * 17)); v.z *= 1 - e * (1 + Math.sin(a * 19)); }),
  flat(new THREE.DodecahedronGeometry(0.55, 0), () => {}),
];

export class Shards {
  group = new THREE.Group(); private im: THREE.InstancedMesh[]; private bits: (Bit | undefined)[][] = [[], [], [], []]; private next = [0, 0, 0, 0]; private ids = 0; private air: Bit[] = []; private hot: Bit[] = []; private clock = 0;
  private ter: Terrain; private M = new THREE.Matrix4(); private A = new THREE.Vector3(); private B = new THREE.Vector3(); private N = new THREE.Vector3(); private Q = new THREE.Quaternion(); private C = new THREE.Color(); private S = new THREE.Vector3();
  constructor(ter: Terrain) {
    this.ter = ter; const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 }), rag = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
    this.im = shapes().map((g, k) => { const im = new THREE.InstancedMesh(g, k === 2 ? rag : mat, CAP); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.setColorAt(0, this.C.set(1, 1, 1)); this.group.add(im); return im; });
  }
  get count() { return this.im.reduce((a, q) => a + q.count, 0); }
  get flying() { return this.air.length; }
  private write(b: Bit) { this.im[b.s].setMatrixAt(b.i, this.M.compose(b.p, b.q, b.d)); this.im[b.s].instanceMatrix.needsUpdate = true; }
  private tint(b: Bit) { this.im[b.s].setColorAt(b.i, this.C.copy(b.c).lerp(COAL, b.m === 2 ? b.char * 0.6 : b.char)); this.im[b.s].instanceColor!.needsUpdate = true; }
  /** Cheio, o pedaço mais antigo dá lugar ao novo. */
  private add(b: Omit<Bit, "i" | "id" | "age" | "still">) {
    const i = this.next[b.s]; this.next[b.s] = (i + 1) % CAP; const old = this.bits[b.s][i]; if (old) { this.air = this.air.filter((q) => q !== old); this.hot = this.hot.filter((q) => q !== old); }
    const n: Bit = { ...b, i, id: this.ids++, age: 0, still: false }; this.bits[b.s][i] = n; this.im[b.s].count = Math.max(this.im[b.s].count, i + 1); this.air.push(n); if (n.burn > 0) this.hot.push(n); this.write(n); this.tint(n);
  }

  /** A peça inteira em pedaços; com `force` 0 ela só desaba. `only`: só os panos (os que o fogo soltou) ou só o resto. */
  burst(parts: Part[], o: Burst, only?: "pano" | "resto") {
    const yaw = new THREE.Quaternion().setFromAxisAngle(this.A.set(0, 1, 0), o.f), shade = 0.78 + o.look * 0.3, H = o.force, p = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
    for (const t of parts) {
      if (only && (t.m === 1) !== (only === "pano")) continue; if (t.m === 1 && !only && o.char > 0.3 && R() < 0.6) continue; // pano já queimado
      const half = only === "pano" ? 0.45 : 0, long = t.d.x, wide = t.d.z, na = t.s === 3 ? 1 : Math.min(5, Math.max(1, Math.round((long / (H > 0.05 ? 0.42 : 0.8)) * (0.8 + R() * 0.5)))), nb = t.s === 3 ? 1 : Math.min(4, Math.max(1, Math.round(wide / 0.5))); let from = -0.5;
      for (let a = 0; a < na; a++) { // pedaços de tamanhos desiguais
        const to = a === na - 1 ? 0.5 : from + (1 / na) * (0.65 + R() * 0.7), mid = (from + to) / 2, len = (to - from) * long; from = to; if (len < 0.03) continue;
        for (let b = 0; b < nb; b++) {
          if (R() < half) continue;
          const q = yaw.clone().multiply(t.q); u.set(1, 0, 0).applyQuaternion(t.q); w.set(0, 0, 1).applyQuaternion(t.q); p.copy(t.p).addScaledVector(u, mid * long).addScaledVector(w, ((b + 0.5) / nb - 0.5) * wide).multiplyScalar(o.k).applyQuaternion(yaw);
          const d = new THREE.Vector3(len, t.s === 2 ? 0.05 + R() * 0.05 : t.d.y, wide / nb).multiplyScalar(o.k), light = 1 / (1 + d.x * d.y * d.z * 40), out = Math.hypot(p.x, p.z) || 1, g = H * (2.5 + R() * 6.5) * (0.5 + 0.5 * light), s = 0.25 + H * 2.2, pano = t.m === 1;
          const v = new THREE.Vector3(o.dx * g + (p.x / out) * s * R() + (R() - 0.5) * s, H * (1.5 + R() * 5.5) * (0.6 + 0.4 * light), o.dz * g + (p.z / out) * s * R() + (R() - 0.5) * s), spin = pano ? 3 : 1.2 + H * 14;
          this.add({ s: t.s, m: t.m, p: new THREE.Vector3(o.x + p.x, o.y + p.y, o.z + p.z), v, q, w: new THREE.Vector3(R() - 0.5, (R() - 0.5) * 0.6, R() - 0.5).multiplyScalar(spin * 2), d, c: t.c.clone().multiplyScalar(shade * (0.85 + R() * 0.25)), char: Math.min(1, o.char * 1.2) * (0.8 + R() * 0.2), burn: t.m !== 2 && R() < (o.fire ? 0.5 : H * 0.05) ? 4 + R() * 10 : 0 });
        }
      }
    }
  }
  /** Lascas de um golpe que não derrubou a peça. */
  chips(o: Burst, high: number) { for (let k = 0; k < 3 + o.force * 9; k++) { const c = new THREE.Color(0x7a5c3a).multiplyScalar(0.7 + R() * 0.5); this.add({ s: R() < 0.5 ? 0 : 1, m: 0, p: new THREE.Vector3(o.x + (R() - 0.5), o.y + 0.15 + R() * high, o.z + (R() - 0.5)), v: new THREE.Vector3(o.dx * 3 * R() + (R() - 0.5) * 2.5, 1 + R() * 3, o.dz * 3 * R() + (R() - 0.5) * 2.5), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), w: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(24), d: new THREE.Vector3(0.08 + R() * 0.2, 0.012 + R() * 0.02, 0.02 + R() * 0.03), c, char: o.char, burn: 0 }); } }
  /** Outro estouro em cima dos destroços. */
  toss(x: number, z: number, rad: number) { for (const L of this.bits) for (const b of L) if (b) { const dx = b.p.x - x, dz = b.p.z - z, d = Math.hypot(dx, dz); if (d > rad) continue; const f = 1 - d / rad; this.wake(b); b.v.set((dx / (d || 1)) * f * 6 + R() - 0.5, f * (3 + R() * 4), (dz / (d || 1)) * f * 6 + R() - 0.5); b.w.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(f * 20); } }
  private wake(b: Bit) { b.age = 0; if (b.still) { b.still = false; this.air.push(b); } }
  refit(near: Set<number>) { for (const L of this.bits) for (const b of L) if (b?.still && near.has(this.ter.idx(b.p.x, b.p.z))) this.wake(b); }

  update(dt: number) {
    if (!this.air.length) return; const T = this.ter, fl = (x: number, z: number) => Math.max(-0.03, T.at(x, z)), { A, B, N, Q } = this; // a madeira boia
    for (let h = Math.min(dt, 0.3); h > 1e-4; h -= 1 / 40) {
      const d = Math.min(h, 1 / 40);
      for (const b of this.air) {
        if (b.still) continue; b.age += d; const pano = b.m === 1; b.v.y -= 9.81 * d; if (pano) { b.v.multiplyScalar(Math.exp(-2.6 * d)); b.v.x -= d * 0.6; } b.p.addScaledVector(b.v, d);
        const w = b.w.length(); if (w > 1e-3) b.q.premultiply(Q.setFromAxisAngle(A.copy(b.w).divideScalar(w), w * d)); A.set(1, 0, 0).applyQuaternion(b.q); B.set(0, 1, 0).applyQuaternion(b.q); const zy = A.z * B.x - A.x * B.z, ext = (Math.abs(A.y) * b.d.x + Math.abs(B.y) * b.d.y + Math.abs(zy) * b.d.z) / 2 * (b.s === 1 ? 0.9 : 1), g = fl(b.p.x, b.p.z); if (b.p.y - ext > g) continue;
        b.p.y = g + ext; if (b.v.y < 0) b.v.y = b.v.y < -1.2 && !pano ? -b.v.y * 0.3 : 0; const e = Math.exp(-(pano ? 14 : 5) * d); b.v.x *= e; b.v.z *= e; b.w.multiplyScalar(Math.exp(-7 * d));
        // apoiado, tomba até deitar no declive
        N.set(fl(b.p.x - 0.25, b.p.z) - fl(b.p.x + 0.25, b.p.z), 0.5, fl(b.p.x, b.p.z - 0.25) - fl(b.p.x, b.p.z + 0.25)).normalize(); const k = 1 - Math.exp(-(2 + b.age * 5) * d); let tilt = 0;
        if (b.s !== 3) { const q = A.dot(N); tilt = Math.abs(q); this.S.copy(A).addScaledVector(N, -q); if (this.S.lengthSq() < 1e-3) this.S.set(1, 0, 0); this.lean(b, A, this.S.normalize(), k); if (b.s !== 1) { B.set(0, 1, 0).applyQuaternion(b.q); const y = B.dot(N); tilt = Math.max(tilt, 1 - Math.abs(y)); this.S.copy(N).multiplyScalar(y < 0 ? -1 : 1); this.lean(b, B, this.S, k); } }
        if ((b.age > 0.5 && b.v.lengthSq() < 0.05 && tilt < 0.04) || b.age > 9) { b.still = true; b.p.y = g + b.d.y * 0.45 + (b.id % 7) * 0.003; }
      }
    }
    let n = 0; for (const b of this.air) { this.write(b); if (!b.still) this.air[n++] = b; } this.air.length = n;
  }
  private lean(b: Bit, from: THREE.Vector3, to: THREE.Vector3, k: number) { this.Q.setFromUnitVectors(from, to); this.B.set(this.Q.x, this.Q.y, this.Q.z).multiplyScalar(k); b.q.premultiply(this.Q.set(this.B.x, this.B.y, this.B.z, 1 - k + k * this.Q.w).normalize()).normalize(); }
  /** Pedaços em chamas: ardem alguns segundos, viram carvão e soltam fumaça. */
  burn(dt: number, t: number, fx: Particles, fumaca: Fumaca, focus: THREE.Vector3) {
    if (!this.hot.length || (this.clock -= dt) > 0) return; this.clock = 0.12; let n = 0;
    for (const b of this.hot) { b.burn -= 0.12; b.char = Math.min(1, b.char + 0.02); this.tint(b); if (Math.hypot(b.p.x - focus.x, b.p.z - focus.z) < 130) { if (R() < 0.6) fx.add(t, 7, b.p.x, b.p.y, b.p.z, 0.16 + R() * 0.2 + b.d.x * 0.2, 0.45, 0, 0.35, 0); if (R() < 0.05) fumaca.fio(t, b.p.x, b.p.y + 0.2, b.p.z, 0.2, 3.5, 0.6, 0.25, 0.7); } if (b.burn > 0) this.hot[n++] = b; } this.hot.length = n;
  }
}
