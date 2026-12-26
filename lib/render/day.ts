// Céu, sol, lua e o fogo das cozinhas ao longo do dia.
import * as THREE from "three";
import { smooth } from "../sim/rng";
import type { Sim } from "../sim/sim";
import { mergeGeometries, paint } from "./ground";
import type { Particles } from "./fx";
import type { Fumaca } from "./fumaca";
import type { Flame } from "./firelight";
import { Ceu } from "./ceu";

const C = (h: number) => new THREE.Color(h), NOON = C(0xffe0b4), LOW = C(0xff8a3c), MOON = C(0x9db8e6), SKY = C(0xa9bfdc), NSKY = C(0x50658c), ROSA = C(0xc79aa6), SOIL = C(0x4d4428), NSOIL = C(0x1c2230);
/** Luz do campo conforme a hora. A noite é de lua: escura, mas legível. */
export class Day {
  /** De onde vem a luz agora: do sol ou da lua. */
  dir = new THREE.Vector3(0.5, 0.5, -0.62).normalize(); group = new THREE.Group(); ceu: Ceu; private sim: Sim; private p: { scene: THREE.Scene; r: THREE.WebGLRenderer; noise: THREE.Texture; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; fx: { u: Record<string, THREE.IUniform> }[] };
  constructor(sim: Sim, p: { scene: THREE.Scene; r: THREE.WebGLRenderer; noise: THREE.Texture; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; fx: { u: Record<string, THREE.IUniform> }[] }) { this.sim = sim; this.p = p; this.ceu = new Ceu(p.scene, p.r, p.noise); this.group.add(this.ceu.group); this.kitchens(); }
  /** Panelão sobre a fogueira, tripé, lenha, mesa e sacos de mantimento. */
  private kitchens() {
    const cyl = (a: number, b: number, h: number, x: number, y: number, z: number, c: number, rx = 0, rz = 0, s = 8) => paint(new THREE.CylinderGeometry(a, b, h, s).rotateX(rx).rotateZ(rz).translate(x, y, z), c, 0.2), box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, 0.2);
    const pot = (x: number) => [cyl(0.36, 0.28, 0.44, x, 0.72, 0, 0x25221f, 0, 0, 12), cyl(0.33, 0.33, 0.02, x, 0.92, 0, 0x7d4a26, 0, 0, 12), ...[0, 1, 2].map((k) => { const a = k * 2.094 + 0.5; return cyl(0.022, 0.026, 1.75, x + Math.cos(a) * 0.36, 0.83, Math.sin(a) * 0.36, 0x5d4a35, Math.sin(a) * -0.42, Math.cos(a) * 0.42, 5); }), ...[0, 1, 2, 3].map((k) => cyl(0.05, 0.06, 0.85, x, 0.08, 0, 0x2c211a, Math.PI / 2, k * 0.8, 5).rotateY(0))];
    const g = mergeGeometries([...pot(-0.55), ...pot(0.55), box(1.9, 0.07, 0.75, 0, 0.78, -2.4, 0x84643f), ...[-0.85, 0.85].flatMap((x) => [-0.3, 0.3].map((z) => box(0.07, 0.75, 0.07, x, 0.39, -2.4 + z, 0x5d4a35))), cyl(0.15, 0.12, 0.16, -0.5, 0.9, -2.4, 0x38332e), cyl(0.12, 0.1, 0.14, 0.1, 0.89, -2.3, 0x38332e), box(0.5, 0.16, 0.3, 0.6, 0.9, -2.4, 0x9a3b2c), ...[0, 1, 2].map((k) => paint(new THREE.SphereGeometry(0.34, 7, 5).scale(1, 0.75, 0.8).translate(-1.9 + k * 0.5, 0.24, -2.1 - (k % 2) * 0.4), 0xb8a57c, 0.15)), ...[0, 1, 2, 3, 4].map((k) => cyl(0.07, 0.08, 1.1, 2, 0.09 + (k > 2 ? 0.15 : 0), -2.4 + (k % 3) * 0.17 + (k > 2 ? 0.08 : 0), 0x6b5238, 0, Math.PI / 2, 5))].map((q) => { q.deleteAttribute("uv"); return q; }))!;
    const L = this.sim.camp.flatMap((c) => c.kitchens), im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), L.length), m = new THREE.Matrix4(); L.forEach((k, i) => im.setMatrixAt(i, m.makeTranslation(k.x, this.sim.ter.at(k.x, k.z), k.z))); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im);
  }
  private spark = 0;
  /** Chama e fumaça das cozinhas acesas. */
  burn(dt: number, t: number, flames: Particles, fumaca: Fumaca) {
    if ((this.spark -= dt) > 0) return; this.spark = 0.09; for (const c of this.sim.camp) c.kitchens.forEach((k, i) => { if (!c.cooks.some((s) => s.st === "ok" && s.kit === i)) return; const y = this.sim.ter.at(k.x, k.z); for (const o of [-0.55, 0.55]) if (Math.random() < 0.8) flames.add(t, 7, k.x + o + (Math.random() - 0.5) * 0.35, y + 0.12, k.z + (Math.random() - 0.5) * 0.35, 0.36 + Math.random() * 0.2, 0.55, 0, 0.35, 0); if (Math.random() < 0.08) flames.add(t, 10, k.x + (Math.random() - 0.5) * 1.2, y + 0.3, k.z, 0.025, 1.2 + Math.random(), (Math.random() - 0.5) * 0.4, 0.9 + Math.random(), (Math.random() - 0.5) * 0.4); if (Math.random() < 0.12) fumaca.fio(t, k.x, y + 1.1, k.z, 0.3, 6, 0.3, 1.1, 1.1, 0.36); });
  }
  /** Fogo das cozinhas acesas, para iluminar em volta. */
  flames(out: Flame[]) { for (const c of this.sim.camp) c.kitchens.forEach((k, i) => { if (c.cooks.some((s) => s.st === "ok" && s.kit === i)) out.push({ x: k.x, y: this.sim.ter.at(k.x, k.z) + 1.5, z: k.z, i: 46, dance: 1 }); }); }
  /** `dt`: tempo de jogo passado neste quadro; `t`: relógio. */
  update(dt: number, t: number) {
    const { scene, sun, hemi, fx } = this.p, d = this.sim.light, C = this.ceu; C.update(this.sim.hour, dt, t);
    // a luz troca do sol para a lua quando as duas estão apagadas, no fim do crepúsculo, para a sombra não saltar
    const y = C.sol.y, low = smooth(0.4, 0.03, y), moon = y < -0.08, tw = smooth(-0.34, -0.06, y) * smooth(0.3, 0.04, y);
    this.dir.copy(moon ? C.lua : C.sol); this.dir.y = Math.max(this.dir.y, moon ? 0.24 : 0.085); this.dir.normalize();
    sun.color.copy(moon ? MOON : NOON); if (!moon) sun.color.lerp(LOW, low); sun.intensity = moon ? 2.1 * smooth(-0.08, -0.24, y) : 3.4 * smooth(-0.05, 0.2, y);
    hemi.color.copy(NSKY).lerp(SKY, d).lerp(ROSA, tw * 0.55); hemi.groundColor.copy(NSOIL).lerp(SOIL, d); hemi.intensity = 1.15 - 0.4 * d + 0.7 * tw; scene.environmentIntensity = 0.1 + 0.12 * (1 - d);
    (scene.fog as THREE.FogExp2).color.copy(C.nevoa); scene.background = C.nevoa;
    for (const f of fx) { f.u.uL.value = 0.2 + 0.8 * d; f.u.uGlow.value = 1 - d; f.u.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity / 3.4); f.u.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.42); } // a fumaça recebe a luz do sol e do céu
  }
}
