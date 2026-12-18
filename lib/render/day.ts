// Céu, sol, lua e o fogo das cozinhas ao longo do dia.
import * as THREE from "three";
import type { Sky } from "three/addons/objects/Sky.js";
import { clamp, smooth } from "../sim/rng";
import type { Sim } from "../sim/sim";
import { mergeGeometries, paint } from "./ground";
import type { Particles } from "./fx";

const C = (h: number) => new THREE.Color(h), NOON = C(0xffe0b4), LOW = C(0xff9a52), MOON = C(0x9db8e6), FOG = C(0xaab6b4), DUSK = C(0x9a7c6c), DARK = C(0x141b28), SKY = C(0xa9bfdc), NSKY = C(0x50658c), SOIL = C(0x4d4428), NSOIL = C(0x1c2230);
/** Luz do campo conforme a hora. A noite é de lua: escura, mas legível. */
export class Day {
  dir = new THREE.Vector3(0.5, 0.5, -0.62).normalize(); group = new THREE.Group(); private lamp = new THREE.PointLight(0xff9a45, 0, 34, 1.7); private last = -9; private fog = new THREE.Color(); private stars: THREE.Points; private sim: Sim;
  constructor(sim: Sim, p: { scene: THREE.Scene; sky: Sky; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; fx: Particles[] }) {
    this.sim = sim; this.p = p; const n = 900, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = i * 2.399963, y = 0.06 + 0.94 * ((i * 0.618034) % 1), r = Math.sqrt(1 - y * y); a[i * 3] = Math.cos(u) * r * 1900; a[i * 3 + 1] = y * 1900; a[i * 3 + 2] = Math.sin(u) * r * 1900; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3)); this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false })); this.stars.frustumCulled = false; this.group.add(this.stars, this.lamp); this.kitchens();
  }
  private p: { scene: THREE.Scene; sky: Sky; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; fx: Particles[] };
  /** Panelão sobre a fogueira, tripé, lenha, mesa e sacos de mantimento. */
  private kitchens() {
    const cyl = (a: number, b: number, h: number, x: number, y: number, z: number, c: number, rx = 0, rz = 0, s = 8) => paint(new THREE.CylinderGeometry(a, b, h, s).rotateX(rx).rotateZ(rz).translate(x, y, z), c, 0.2), box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, 0.2);
    const pot = (x: number) => [cyl(0.36, 0.28, 0.44, x, 0.72, 0, 0x25221f, 0, 0, 12), cyl(0.33, 0.33, 0.02, x, 0.92, 0, 0x7d4a26, 0, 0, 12), ...[0, 1, 2].map((k) => { const a = k * 2.094 + 0.5; return cyl(0.022, 0.026, 1.75, x + Math.cos(a) * 0.36, 0.83, Math.sin(a) * 0.36, 0x5d4a35, Math.sin(a) * -0.42, Math.cos(a) * 0.42, 5); }), ...[0, 1, 2, 3].map((k) => cyl(0.05, 0.06, 0.85, x, 0.08, 0, 0x2c211a, Math.PI / 2, k * 0.8, 5).rotateY(0))];
    const g = mergeGeometries([...pot(-0.55), ...pot(0.55), box(1.9, 0.07, 0.75, 0, 0.78, -2.4, 0x84643f), ...[-0.85, 0.85].flatMap((x) => [-0.3, 0.3].map((z) => box(0.07, 0.75, 0.07, x, 0.39, -2.4 + z, 0x5d4a35))), cyl(0.15, 0.12, 0.16, -0.5, 0.9, -2.4, 0x38332e), cyl(0.12, 0.1, 0.14, 0.1, 0.89, -2.3, 0x38332e), box(0.5, 0.16, 0.3, 0.6, 0.9, -2.4, 0x9a3b2c), ...[0, 1, 2].map((k) => paint(new THREE.SphereGeometry(0.34, 7, 5).scale(1, 0.75, 0.8).translate(-1.9 + k * 0.5, 0.24, -2.1 - (k % 2) * 0.4), 0xb8a57c, 0.15)), ...[0, 1, 2, 3, 4].map((k) => cyl(0.07, 0.08, 1.1, 2, 0.09 + (k > 2 ? 0.15 : 0), -2.4 + (k % 3) * 0.17 + (k > 2 ? 0.08 : 0), 0x6b5238, 0, Math.PI / 2, 5))].map((q) => { q.deleteAttribute("uv"); return q; }))!;
    const L = this.sim.camp.flatMap((c) => c.kitchens), im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), L.length), m = new THREE.Matrix4(); L.forEach((k, i) => im.setMatrixAt(i, m.makeTranslation(k.x, this.sim.ter.at(k.x, k.z), k.z))); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im);
  }
  private spark = 0;
  /** Chama e fumaça das cozinhas acesas. */
  burn(dt: number, t: number, flames: Particles) {
    if ((this.spark -= dt) > 0) return; this.spark = 0.09; for (const c of this.sim.camp) c.kitchens.forEach((k, i) => { if (!c.cooks.some((s) => s.st === "ok" && s.kit === i)) return; const y = this.sim.ter.at(k.x, k.z); for (const o of [-0.55, 0.55]) if (Math.random() < 0.8) flames.add(t, 7, k.x + o + (Math.random() - 0.5) * 0.35, y + 0.12, k.z + (Math.random() - 0.5) * 0.35, 0.36 + Math.random() * 0.2, 0.55, 0, 0.35, 0); if (Math.random() < 0.08) flames.add(t, 10, k.x + (Math.random() - 0.5) * 1.2, y + 0.3, k.z, 0.025, 1.2 + Math.random(), (Math.random() - 0.5) * 0.4, 0.9 + Math.random(), (Math.random() - 0.5) * 0.4); if (Math.random() < 0.12) flames.add(t, 8, k.x, y + 1.1, k.z, 0.35, 5, 0, 1, 0); });
  }
  update(focus: THREE.Vector3, now: number) {
    const { scene, sky, sun, hemi, fx } = this.p, h = this.sim.hour, d = this.sim.light;
    const k = this.sim.camp.flatMap((c) => c.kitchens.filter((_, i) => c.cooks.some((s) => s.st === "ok" && s.kit === i))).sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z))[0]; // uma luz só, na cozinha mais próxima
    if (k) this.lamp.position.set(k.x, this.sim.ter.at(k.x, k.z) + 1.5, k.z); this.lamp.intensity = k ? (1 - d) * (46 + Math.sin(now * 11) * 5 + Math.sin(now * 17.3) * 4) : 0; this.stars.position.set(focus.x, 0, focus.z);
    if (Math.abs(h - this.last) < 0.004) return; this.last = h;
    const a = ((h - 12) / 5.7) * 1.5, up = Math.cos(clamp(a, -1.75, 1.75)), sunV = new THREE.Vector3(-Math.sin(a) * 0.95 + 0.48 * up, Math.max(-0.25, up * 0.66 - 0.12), -0.62 * (0.5 + 0.5 * up)).normalize(), low = smooth(0.42, 0.05, sunV.y), moon = d < 0.12;
    if (moon) this.dir.set(-0.42, 0.72, -0.55).normalize(); else { this.dir.copy(sunV); this.dir.y = Math.max(this.dir.y, 0.13); this.dir.normalize(); }
    sun.color.copy(moon ? MOON : NOON); if (!moon) sun.color.lerp(LOW, low); sun.intensity = moon ? 1.7 * smooth(0.12, 0, d) : 3.4 * smooth(0.12, 0.75, d) * (1 - 0.25 * low);
    hemi.color.copy(NSKY).lerp(SKY, d); hemi.groundColor.copy(NSOIL).lerp(SOIL, d); hemi.intensity = 1.15 - 0.4 * d; scene.environmentIntensity = 0.018 + 0.082 * d;
    this.fog.copy(DARK).lerp(DUSK, smooth(0, 0.45, d)).lerp(FOG, smooth(0.4, 1, d)); (scene.fog as THREE.FogExp2).color.copy(this.fog); sky.material.uniforms.sunPosition.value.copy(sunV); sky.visible = d > 0.02; scene.background = this.fog; (this.stars.material as THREE.PointsMaterial).opacity = 0.9 * smooth(0.3, 0, d);
    for (const f of fx) { f.u.uL.value = 0.2 + 0.8 * d; f.u.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity / 3.4); f.u.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.42); } // a fumaça recebe a luz do sol e do céu
  }
}
