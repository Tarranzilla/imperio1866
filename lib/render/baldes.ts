// Os barris de água com os baldes ao lado, o balde na mão de quem combate o fogo, os que ficaram caídos, e o que a água faz ao voar e ao cair nas chamas.
import * as THREE from "three";
import type { Sim } from "../sim/sim";
import type { Agua } from "../sim/balde";
import type { Fumaca } from "./fumaca";
import type { Particles as Fx } from "./fx";
import { paint } from "./ground";
import { box, join } from "./homes";

type G = THREE.BufferGeometry;
const WOOD = 0x8a6238, DARK = 0x54402a, IRON = 0x2b2926, MAOS = 24, NOCHAO = 160, BARRIS = 48, LONGE = 130;
/** O tamanho das coisas de mão, o mesmo do corpo dos soldados, e a altura da alça acima do fundo do balde. */
const K = 1.12, ALCA = 0.37;
const torno = (P: [number, number][], c: number, n = 14) => paint(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), n), c, 0.15);
/** Barril aberto em cima: por dentro se vê a água. */
const barril = (): G => join([torno([[0, 0], [0.225, 0], [0.272, 0.16], [0.288, 0.32], [0.274, 0.48], [0.238, 0.66], [0.212, 0.66], [0.248, 0.48], [0.26, 0.32], [0.24, 0.1], [0, 0.1]], WOOD, 18), ...[[0.05, 0.243], [0.18, 0.278], [0.47, 0.278], [0.61, 0.25]].map(([y, a]) => torno([[a, y - 0.02], [a + (y < 0.3 ? 0.012 : -0.002), y + 0.02]], IRON, 18)), ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.698; return box(0.005, 0.28, 0.004, Math.sin(a) * 0.2865, 0.32, Math.cos(a) * 0.2865, DARK, a); })]);
/** Balde de aduelas com dois arcos. A origem é o alto da alça, por onde a mão o pega; `cai`: a alça tombada para o lado, no balde que está no chão, e a origem no fundo. */
const balde = (cai: boolean): G => {
  const alca = paint(new THREE.TorusGeometry(0.13, 0.0065, 5, 14, Math.PI), IRON, 0.1), L = [torno([[0, 0], [0.102, 0], [0.134, 0.24], [0.122, 0.24], [0.095, 0.02], [0, 0.02]], 0x957044, 14), ...[0.045, 0.19].map((y) => torno([[0.108 + y * 0.133, y - 0.013], [0.111 + y * 0.133, y + 0.013]], IRON, 14)), ...[-1, 1].map((q) => box(0.02, 0.05, 0.03, q * 0.13, 0.245, 0, DARK))];
  L.push(cai ? alca.rotateX(1.45).translate(0, 0.235, 0) : alca.translate(0, 0.24, 0)); const g = join(L); return cai ? g : g.translate(0, -ALCA, 0);
};

export class BaldesView {
  group = new THREE.Group(); private sim: Sim; private alt: (x: number, z: number) => number; private pau = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }); private agua = new THREE.MeshStandardMaterial({ color: 0x31434a, roughness: 0.12, metalness: 0.1 });
  private barris: THREE.InstancedMesh; private nivel: THREE.InstancedMesh; private chao: THREE.InstancedMesh; private mao: THREE.InstancedMesh; private cheio: THREE.InstancedMesh; private nMao = 0; private nCheio = 0; private visto = -1; private vez = 0; private sombra = -1; /** Algo parado mudou de lugar: a sombra se refaz. */ mudou: () => void = () => {};
  /** O posto inimigo encoberto não mostra o seu barril. */ vePosto: (p: never) => boolean = () => true;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(sim: Sim, alt: (x: number, z: number) => number) {
    this.sim = sim; this.alt = alt; const im = (g: G, m: THREE.Material, n: number, sombra = true) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.frustumCulled = false; q.castShadow = sombra; q.receiveShadow = true; this.group.add(q); return q; }, disco = (r: number, y: number) => new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2).translate(0, y, 0);
    this.barris = im(barril(), this.pau, BARRIS); this.nivel = im(disco(0.245, 0), this.agua, BARRIS, false); this.chao = im(balde(true), this.pau, NOCHAO); this.mao = im(balde(false), this.pau, MAOS); this.cheio = im(disco(0.119, 0.2 - ALCA), this.agua, MAOS, false);
  }
  get amostras() { return [this.pau, this.agua]; }
  /** O balde na mão de um homem, com `m` no alto da alça. Chamado enquanto os soldados se desenham. */
  segura(m: Float32Array, cheio: boolean) { if (this.nMao >= MAOS) return; (this.mao.instanceMatrix.array as Float32Array).set(m, this.nMao++ * 16); if (cheio) (this.cheio.instanceMatrix.array as Float32Array).set(m, this.nCheio++ * 16); }

  /** `chao`: versão do terreno a acompanhar. */
  update(x: number, z: number, dist: number, chao = this.sim.ter.digVersion) {
    this.mao.count = this.nMao; this.cheio.count = this.nCheio; if (this.nMao) { this.mao.instanceMatrix.needsUpdate = true; this.cheio.instanceMatrix.needsUpdate = true; } this.nMao = this.nCheio = 0;
    if (++this.vez % 9) return; const B = this.sim.balde; let h = chao * 31 + (dist < LONGE ? 1 : 0) + ((x / 20) | 0) * 7919 + ((z / 20) | 0) * 104729, fixo = 0; for (const a of B.aguas) { fixo = (fixo * 33 + ((a.x * 4) | 0) + ((a.z * 4) | 0) * 3) | 0; h = (h * 33 + Math.round(a.cheia * 4) + this.aoLado(a) * 101 + (this.ve(a) ? 7 : 0)) | 0; } h = (h * 33 + fixo) | 0; for (const c of B.caidos) h = (h * 33 + ((c.x * 9) | 0) + ((c.z * 9) | 0)) | 0;
    if (h !== this.visto) { this.visto = h; this.refaz(x, z, dist < LONGE); if (fixo !== this.sombra) { this.sombra = fixo; this.mudou(); } }
  }
  private ve(a: Agua) { return a.k !== "posto" || this.vePosto(a.dono as never); }
  /** Baldes que ainda estão no chão junto ao barril: os guardados e os de quem vem a caminho buscá-los. */
  private aoLado(a: Agua) { let n = a.baldes; for (const f of this.sim.balde.fainas.values()) if (f.a === a && !f.tem && f.fase !== "foge") n++; return Math.min(4, Math.floor(n)); }
  private refaz(x: number, z: number, perto: boolean) {
    let b = 0, c = 0; const { m, q, e, v, s } = this; s.set(1, 1, 1);
    if (perto) for (const a of this.sim.balde.aguas) {
      if (b >= BARRIS || Math.hypot(a.x - x, a.z - z) > LONGE || !this.ve(a)) continue; const y = this.assenta(a.x, a.z, 0.2), g = ((a.x * 7.3 + a.z * 3.1) % 6.28); this.barris.setMatrixAt(b, m.compose(v.set(a.x, y - 0.015, a.z), q.setFromEuler(e.set(0, g, 0)), s)); this.nivel.setMatrixAt(b++, m.compose(v.set(a.x, y + 0.16 + 0.42 * Math.min(1, a.cheia / 8), a.z), q, s.setScalar(a.cheia < 0.5 ? 0.96 : 1))); s.set(K, K, K);
      for (let k = 0, n = this.aoLado(a); k < n && c < NOCHAO; k++) { const w = a.f + (k & 1 ? -1 : 1) * (k < 2 ? 1.2 : 1.52), r = k < 2 ? 0.48 : 0.79, X = a.x + Math.sin(w) * r, Z = a.z + Math.cos(w) * r; this.chao.setMatrixAt(c++, m.compose(v.set(X, this.assenta(X, Z, 0.1) - 0.008, Z), q.setFromEuler(e.set(0, g + k * 1.9, 0)), s)); } s.set(1, 1, 1);
    }
    s.set(K, K, K); if (perto) for (const d of this.sim.balde.caidos) if (c < NOCHAO) { const h = 0.13; this.chao.setMatrixAt(c++, m.compose(v.set(d.x, this.alt(d.x, d.z) + h, d.z), q.setFromEuler(e.set(Math.PI / 2 - 0.13, d.f, 0)), s)); } // tombado
    this.barris.count = this.nivel.count = b; this.chao.count = c; this.barris.instanceMatrix.needsUpdate = this.nivel.instanceMatrix.needsUpdate = this.chao.instanceMatrix.needsUpdate = true;
  }
  /** O ponto mais baixo do chão debaixo de uma coisa redonda: ela nunca fica com o pé no ar. */
  private assenta(x: number, z: number, r: number) { return Math.min(this.alt(x, z), this.alt(x + r, z), this.alt(x - r, z), this.alt(x, z + r), this.alt(x, z - r)); }
}

/** A água que sai do balde e cai a três metros, em leque. */
export function jorro(fx: Fx, t: number, q: { x: number; y: number; z: number; tx: number; ty: number; tz: number }) {
  const R = Math.random, T = 0.5, dx = q.tx - q.x, dz = q.tz - q.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, x = q.x + ux * 0.7, z = q.z + uz * 0.7, y = q.y + 0.25;
  for (let k = 0; k < 90; k++) { const l = (R() - 0.5) * (0.5 + R()) * 1.3, a = 0.62 + R() * 0.5, d = (L - 0.7) * a, vida = T * (0.85 + R() * 0.3); fx.add(t + (1 - a) * 0.12 + R() * 0.05, 4, x, y + (R() - 0.5) * 0.12, z, 0.022 + R() * R() * 0.07, vida + 0.08, (ux * d - uz * l) / T, (q.ty - y) / T + 4.9 * T + (R() - 0.5) * 0.7, (uz * d + ux * l) / T); }
  for (let k = 0; k < 7; k++) { const e = 0.55 + k * 0.07; fx.add(t + 0.03 + R() * 0.05, 14, x, y, z, 0.07 + R() * 0.05, 0.4, (dx / T) * e, 2.5 + R() * 0.5, (dz / T) * e); } // o corpo da água, fino e alongado
}
/** Onde a água encontra o fogo: chiado, salpico e uma nuvem branca de vapor que sobe e se desfaz. */
export function vapor(fx: Fx, fumo: Fumaca, t: number, x: number, y: number, z: number, f: number) {
  const R = Math.random; for (let k = 0; k < 14; k++) fx.add(t, 4, x + (R() - 0.5) * 1.4, y + 0.05, z + (R() - 0.5) * 1.4, 0.05 + R() * 0.06, 0.45, (R() - 0.5) * 2.2, 1 + R() * 1.6, (R() - 0.5) * 2.2);
  for (let k = 0; k < 5 + Math.min(4, f); k++) fumo.fio(t + R() * 0.7, x + (R() - 0.5) * 1.6, y + 0.15, z + (R() - 0.5) * 1.6, 0.4 + R() * 0.3, 3.5 + R() * 2.5, 0.02, 0.2, 1 + R() * 0.5, 0.42);
}
