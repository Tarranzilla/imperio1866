import * as THREE from "three";
import { TILES, tileAt, tileOf } from "./tracks";

type Src = { im: THREE.InstancedMesh; a: Float32Array };
/** Peças por homem, na ordem de `Soldiers.body()`: só as sete primeiras são da farda. */
export const MUL = [1, 1, 1, 2, 2, 2, 2, 1, 2, 1, 1, 1, 5, 1, 4, 1, 2];
export const OFF = MUL.map((_, k) => MUL.slice(0, k).reduce((a, b) => a + b, 0)), N = MUL.reduce((a, b) => a + b, 0), NEAR = 48, DETAIL = 320;
export interface Body { i: number; k: number; u: number; m: Float32Array; c: Float32Array; tile: number; out: boolean; tag: number; g: number; /** Pontos dele já no lugar, medidos da quadra, para a malha de longe; nulo até a primeira vez. */ f: Feito | null }
interface Feito { p: Float32Array; n: Int8Array; c: Uint8Array; i: Uint16Array }
export interface Cloth { coat: number; trim: number; leg: number; belt: number; boot: number }

/** Corpos que ficam no campo depois que a vaga do morto foi ocupada. Perto da câmera, o modelo inteiro; longe, uma figura simples fundida por quadra. */
export class Fallen {
  group = new THREE.Group(); limit = 1000; /** O corpo saiu do campo: a pilha perde o relevo dele. */ off: (tag: number) => void = () => {}; private all: Body[] = []; private head = 0; private tiles: Body[][] = Array.from({ length: TILES }, () => []); private baked: (THREE.Mesh | null)[] = new Array(TILES).fill(null); private stale = new Set<number>(); private pools = new Map<number, { im: THREE.InstancedMesh[]; cap: number }>(); private near = new Set<number>(); /** Quadras que ficam na malha de perto só até a de longe ficar pronta: assim ninguém pisca. */ private espera = new Set<number>(); private pausa = 0;
  private at = new THREE.Vector3(1e9, 0, 0); private dirty = false; private clock = 0; private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); private low = new Map<number, THREE.BufferGeometry[]>(); private src: (u: number) => Src[]; private cloth: readonly Cloth[];
  constructor(src: (u: number) => Src[], cloth: readonly Cloth[]) { this.src = src; this.cloth = cloth; }
  get count() { return this.all.length - this.head; }
  /** O nível gráfico mudou: os corpos perto da câmera passam a usar as malhas novas dos soldados. */
  regeo() { for (const [u, p] of this.pools) this.src(u).forEach((s, k) => { p.im[k].geometry = s.im.geometry; }); }

  add(u: number, j: number, i: number, tone: number, tag: number, at: (x: number, z: number) => number) {
    const from = this.src(u), m = new Float32Array(N * 16), c = new Float32Array(9).fill(1); from.forEach((p, k) => { if (k === 15 && u < 12) return; const s = (k < 7 || k === 15 ? j : i) * MUL[k]; m.set(p.a.subarray(s * 16, (s + MUL[k]) * 16), OFF[k] * 16); });
    const hc = from[7].im.instanceColor, dc = from[8].im.instanceColor; if (hc && dc) { c.set((hc.array as Float32Array).subarray(i * 3, i * 3 + 3), 0); c.set((dc.array as Float32Array).subarray(i * 6, i * 6 + 6), 3); }
    const b: Body = { i, k: tone, u, m, c, tile: tileOf(m[12], m[14]), out: false, tag, g: at(m[12], m[14]), f: null }; if (!this.near.has(b.tile)) { this.near.add(b.tile); this.espera.add(b.tile); } this.all.push(b); this.tiles[b.tile].push(b); this.stale.add(b.tile); this.dirty = true;
  }
  /** O chão cedeu ou subiu embaixo deles. */
  refit(tiles: Set<number>, at: (x: number, z: number) => number) { for (const i of tiles) for (const b of this.tiles[i] ?? []) { const g = at(b.m[12], b.m[14]), d = g - b.g; if (Math.abs(d) < 0.02) continue; b.g = g; for (let k = 13; k < N * 16; k += 16) b.m[k] += d; if (b.f) for (let p = b.f.p, k = 1; k < p.length; k += 3) p[k] += d; this.stale.add(i); this.dirty = true; } }
  /** `others`: mortos ainda desenhados como soldados; também contam no limite. */
  /** Personagens novos: os corpos perto da câmera são desenhados com ossos por `Soldiers.vestir`; aqui ficam só sangue, cortes e faixas. */
  perto: Body[] = []; private semPecas = false;
  set novo(v: boolean) { this.semPecas = v; this.dirty = true; this.clock = 0; }
  private trim(others: number) {
    while (this.limit && this.count > Math.max(0, this.limit - others)) { const b = this.all[this.head++], L = this.tiles[b.tile]; L.splice(L.indexOf(b), 1); this.stale.add(b.tile); this.dirty = true; this.off(b.tag); }
    if (this.head > 500) { this.all.splice(0, this.head); this.head = 0; }
  }
  update(cam: THREE.Vector3, dt: number, others: number) {
    this.pausa -= dt; if (this.pausa <= 0 && this.uma()) this.pausa = 0.05; this.clock -= dt; if (this.clock > 0) return; this.clock = 0.2; this.trim(others);
    if (this.dirty || this.at.distanceTo(cam) > 5) {
      this.at.copy(cam); this.dirty = false; const pick = new Set<number>(); let n = 0;
      for (const { i } of this.tiles.map((L, i) => ({ i, n: L.length, d: L.length ? Math.hypot(tileAt(i).x - cam.x, tileAt(i).z - cam.z, cam.y) : 1e9 })).filter((q) => q.n && q.d < NEAR + 14).sort((a, b) => a.d - b.d)) { if (n + this.tiles[i].length > DETAIL && n) break; n += this.tiles[i].length; pick.add(i); }
      this.espera.clear(); for (const i of this.near) if (!pick.has(i) && this.stale.has(i) && this.tiles[i].length) { pick.add(i); this.espera.add(i); }
      this.near = pick; this.detail();
    }
    for (let i = 0; i < TILES; i++) { const b = this.baked[i]; if (b) b.visible = !this.near.has(i); }
  }
  /** Refaz uma quadra das que mudaram, se houver; as de perto ficam para quando a câmera se afastar. */
  private uma() { for (const i of this.stale) { if (this.near.has(i) && !this.espera.has(i) && this.tiles[i].length) continue; this.bake(i); this.stale.delete(i); if (this.espera.has(i)) this.dirty = true; /* na próxima conta, sai da malha de perto */ const m = this.baked[i]; if (m) m.visible = !this.near.has(i); return true; } return false; }
  private detail() {
    const by = new Map<number, Body[]>(); this.perto = []; for (const i of this.near) for (const b of this.tiles[i]) { this.perto.push(b); const L = by.get(b.u); if (L) L.push(b); else by.set(b.u, [b]); }
    for (const [u, p] of this.pools) if (!by.has(u)) for (const m of p.im) m.count = 0;
    for (const [u, L] of by) {
      let p = this.pools.get(u); if (!p || p.cap < L.length) { if (p) for (const m of p.im) { this.group.remove(m); m.dispose(); } const cap = Math.max(32, L.length * 2); p = { cap, im: this.src(u).map((s, k) => { const m = new THREE.InstancedMesh(s.im.geometry, s.im.material, cap * MUL[k]); m.frustumCulled = false; m.receiveShadow = true; if (k < 9) m.setColorAt(0, new THREE.Color()); this.group.add(m); return m; }) }; this.pools.set(u, p); }
      p.im.forEach((m, k) => { const a = m.instanceMatrix.array as Float32Array, q = MUL[k]; L.forEach((b, i) => { a.set(b.m.subarray(OFF[k] * 16, (OFF[k] + q) * 16), i * q * 16); if (m.instanceColor && k < 7) (m.instanceColor.array as Float32Array).fill(b.k, i * q * 3, (i + 1) * q * 3); else if (m.instanceColor) (m.instanceColor.array as Float32Array).set(k === 7 ? b.c.subarray(0, 3) : b.c.subarray(3, 9), i * q * 3); }); m.count = L.length * q; m.visible = (!this.semPecas || (k > 10 && k < 15) || k === 16) && (k !== 16 || L.some((b) => b.m[OFF[16] * 16 + 5] || b.m[OFF[16] * 16 + 6] || b.m[OFF[16] * 16 + 21] || b.m[OFF[16] * 16 + 22])); /* faixa no tronco: só se alguém a usa */ m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    }
  }
  private parts(u: number) {
    let g = this.low.get(u); if (g) return g; const q = this.cloth[u], col = (b: THREE.BufferGeometry, c: number) => { const k = new THREE.Color(c); b.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: b.attributes.position.count }, () => [k.r, k.g, k.b]).flat(), 3)); b.deleteAttribute("uv"); return b; }, cyl = (a: number, b: number, l: number, n: number, y: number) => new THREE.CylinderGeometry(a, b, l, n).translate(0, y, 0);
    const none = new THREE.BufferGeometry(); g = [col(cyl(0.2, 0.17, 0.66, 6, 0.27).scale(1, 1, 0.68), q.coat), none, col(cyl(0.1, 0.11, 0.16, 6, 0.24), u % 2 ? 0x1c1714 : 0x1a2743), col(cyl(0.09, 0.07, 0.45, 4, -0.22), q.leg), col(cyl(0.07, 0.065, 0.46, 4, -0.23), q.boot), col(cyl(0.062, 0.05, 0.3, 4, -0.14), q.coat), col(cyl(0.052, 0.045, 0.28, 4, -0.14), q.coat), col(new THREE.SphereGeometry(0.115, 6, 4).translate(0, 0.1, 0), 0xffffff), none, col(new THREE.BoxGeometry(0.045, 0.06, 1.5).translate(0, 0, 0.45), 0x5c3a22), none, none, col(new THREE.SphereGeometry(0.075, 4, 3), 0x5a0705), col(cyl(0.12, 0.118, 0.11, 6, 0.17), 0xcfc5ae), col(cyl(0.085, 0.082, 0.13, 5, -0.15), 0xcfc5ae), col(new THREE.BoxGeometry(0.035, 0.035, 2.6).translate(0, 0, 0.35), 0x5c3a22), col(cyl(0.212, 0.212, 0.16, 7, 0).scale(1, 1, 0.76), 0xcfc5ae)];
    this.low.set(u, g); return g;
  }
  private M = new THREE.Matrix4(); private v = new THREE.Vector3(); private w = new THREE.Vector3();
  /** Os pontos de um corpo na figura simples. Feito uma vez: corpo no chão não se mexe. */
  private feito(b: Body, o: { x: number; z: number }): Feito {
    const { M, v, w: n } = this, G = this.parts(b.u), ha = (g: THREE.BufferGeometry, k: number, e: number) => { if (!g.attributes.position) return false; const q = (OFF[k] + e) * 16; return Math.abs(b.m[q]) + Math.abs(b.m[q + 1]) + Math.abs(b.m[q + 2]) >= 0.01; };
    let np = 0, ni = 0; G.forEach((g, k) => { for (let e = 0; e < MUL[k]; e++) if (ha(g, k, e)) { np += g.attributes.position.count; ni += g.index!.count; } });
    const P = new Float32Array(np * 3), Q = new Int8Array(np * 3), C = new Uint8Array(np * 3), I = new Uint16Array(ni); let s = 0, t = 0;
    G.forEach((g, k) => { for (let e = 0; e < MUL[k]; e++) if (ha(g, k, e)) {
      M.fromArray(b.m, (OFF[k] + e) * 16); const p = g.attributes.position, N_ = g.attributes.normal, c = g.attributes.color, f = k === 7 ? b.c : null, K = k < 7 ? b.k * 255 : 255, x = g.index!;
      for (let w = 0; w < x.count; w++) I[t++] = s + x.getX(w);
      for (let w = 0; w < p.count; w++, s++) { v.fromBufferAttribute(p, w).applyMatrix4(M); n.fromBufferAttribute(N_, w).transformDirection(M); const q = s * 3; P[q] = v.x - o.x; P[q + 1] = v.y; P[q + 2] = v.z - o.z; Q[q] = n.x * 127; Q[q + 1] = n.y * 127; Q[q + 2] = n.z * 127; C[q] = (f ? f[0] : c.getX(w)) * K; C[q + 1] = (f ? f[1] : c.getY(w)) * K; C[q + 2] = (f ? f[2] : c.getZ(w)) * K; }
    } });
    return { p: P, n: Q, c: C, i: I };
  }
  private bake(i: number) {
    const L = this.tiles[i], old = this.baked[i]; if (old) { this.group.remove(old); old.geometry.dispose(); this.baked[i] = null; } if (!L.length) return;
    const o = tileAt(i); let np = 0, ni = 0; for (const b of L) { b.f ??= this.feito(b, o); np += b.f.p.length; ni += b.f.i.length; }
    const P = new Float32Array(np), Q = new Int8Array(np), C = new Uint8Array(np), I = np / 3 < 65535 ? new Uint16Array(ni) : new Uint32Array(ni); let s = 0, e = 0; for (const { f } of L) { const q = f!; P.set(q.p, s); Q.set(q.n, s); C.set(q.c, s); for (let w = 0, a = s / 3; w < q.i.length; w++) I[e++] = q.i[w] + a; s += q.p.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(Q, 3, true)); g.setAttribute("color", new THREE.BufferAttribute(C, 3, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.mat); m.position.set(o.x, 0, o.z); m.receiveShadow = true; this.baked[i] = m; this.group.add(m);
  }
}
