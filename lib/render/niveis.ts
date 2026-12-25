// Níveis de detalhe das peças dos soldados. As matrizes de todos os homens são calculadas como sempre; aqui se decide o que vale a pena desenhar:
// quem está fora da tela não vai para a placa de vídeo, e quem está longe usa uma malha mais simples.
import * as THREE from "three";

/** O que a câmera vê, com folga para a sombra que entra no quadro. */
export class Olho {
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sp = new THREE.Sphere(new THREE.Vector3(), 8); private cam = new THREE.Vector3();
  mira(cam: THREE.Camera) { cam.updateMatrixWorld(); this.cam.setFromMatrixPosition(cam.matrixWorld); this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); }
  /** Distância até o homem (`y` é a do quadril), ou -1 se ele não aparece. Quem está colado à câmera também some: de perto, ela passa por entre os homens sem mostrá-los por dentro. */
  ve(x: number, y: number, z: number) { const dx = x - this.cam.x, dz = z - this.cam.z, dy = this.cam.y - y; if (dx * dx + dz * dz < 0.45 && dy > -1.2 && dy < 1.4) return -1; this.sp.center.set(x, y + 0.8, z); return this.fr.intersectsSphere(this.sp) ? this.cam.distanceTo(this.sp.center) : -1; }
}

/** Uma peça em até três níveis: perto (a malha do nível gráfico), médio e longe. `null` num nível: a peça não aparece nele. */
export class Peca {
  private im: (THREE.InstancedMesh | null)[] = [null, null, null]; private n = [0, 0, 0]; private src: THREE.InstancedMesh; private geo: (THREE.BufferGeometry | null)[]; private grp: THREE.Group;
  constructor(src: THREE.InstancedMesh, grp: THREE.Group, medio: THREE.BufferGeometry | null, longe: THREE.BufferGeometry | null) { this.src = src; this.grp = grp; this.geo = [null, medio, longe]; }
  /** A malha mais simples que a peça tem; `null` se ela some de longe. */
  get simples() { return this.geo[2] !== undefined ? this.geo[2] : this.geo[1] ?? this.src.geometry; }
  comeca() { this.n.fill(0); this.geo[0] = this.src.geometry; const m = this.im[0]; if (m) m.geometry = this.src.geometry; }
  private cria(k: number, cap: number) {
    const v = this.im[k], m = new THREE.InstancedMesh(this.geo[k]!, this.src.material, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (this.src.instanceColor) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.castShadow = this.src.castShadow; m.receiveShadow = true; m.frustumCulled = false; m.layers.mask = (v ?? this.src).layers.mask; if (this.src.customDepthMaterial) m.customDepthMaterial = this.src.customDepthMaterial; if (v) { (m.instanceMatrix.array as Float32Array).set(v.instanceMatrix.array as Float32Array); if (v.instanceColor) (m.instanceColor!.array as Float32Array).set(v.instanceColor.array as Float32Array); this.grp.remove(v); v.dispose(); }
    this.grp.add(m); return (this.im[k] = m);
  }
  /** Copia `q` instâncias a partir de `i`; as escondidas (tamanho zero) ficam de fora. */
  poe(k: number, i: number, q = 1) {
    if (!this.geo[k]) return; const A = this.src.instanceMatrix.array as Float32Array;
    for (let e = i; e < i + q; e++) {
      const o = e * 16; if (Math.abs(A[o]) + Math.abs(A[o + 1]) + Math.abs(A[o + 2]) < 0.01) continue; let m = this.im[k]; const n = this.n[k]; if (!m || n === m.instanceMatrix.count) m = this.cria(k, Math.max(32, n * 2)); this.n[k]++;
      const B = m.instanceMatrix.array as Float32Array, p = n * 16; for (let r = 0; r < 16; r++) B[p + r] = A[o + r]; if (m.instanceColor) { const C = this.src.instanceColor!.array, D = m.instanceColor.array; D[n * 3] = C[e * 3]; D[n * 3 + 1] = C[e * 3 + 1]; D[n * 3 + 2] = C[e * 3 + 2]; }
    }
  }
  acaba() { this.im.forEach((m, k) => { if (!m) return; const n = this.n[k]; m.count = n; m.visible = n > 0; if (!n) return; for (const [a, s] of [[m.instanceMatrix, 16], [m.instanceColor, 3]] as const) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * s); a.needsUpdate = true; } }); }
}
