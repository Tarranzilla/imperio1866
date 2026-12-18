import * as THREE from "three";
import { esteroZ, D, W, palmDensity, woodDensity, type PropType, type Terrain } from "../sim/terrain";
import { Rng, clamp, smooth } from "../sim/rng";
import type { Tree, Wild } from "../sim/wild";
import { GRASS_GLSL, mergeGeometries, paint } from "./ground";

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const r = new Rng(42);
const leafTex = () => canvasTex(256, 256, (c) => {
  for (let i = 0; i < 190; i++) {
    const a = r.range(0, 6.28), q = Math.sqrt(r.next()) * 108, x = 128 + Math.cos(a) * q, y = 128 + Math.sin(a) * q, l = 30 + r.next() * 32 - q * 0.08;
    c.save(); c.translate(x, y); c.rotate(r.range(0, 6.28)); c.fillStyle = `hsl(${r.range(74, 98)} ${r.range(28, 46)}% ${l}%)`; c.beginPath(); c.ellipse(0, 0, r.range(9, 16), r.range(4, 7), 0, 0, 6.3); c.fill(); c.restore();
  }
});
const bladeTex = (reed: boolean) => canvasTex(128, 128, (c) => {
  for (let i = 0; i < (reed ? 17 : 30); i++) {
    const x = r.range(18, 110), tip = x + r.range(-24, 24), h = r.range(reed ? 60 : 45, 124), w = r.range(1.6, reed ? 4 : 3.2), g = c.createLinearGradient(0, 128, 0, 128 - h);
    g.addColorStop(0, "#777"); g.addColorStop(1, "#fff"); c.fillStyle = g; c.beginPath(); c.moveTo(x - w, 128); c.quadraticCurveTo(x - w * 0.5, 128 - h * 0.6, tip, 128 - h); c.quadraticCurveTo(x + w, 128 - h * 0.5, x + w, 128); c.fill();
    if (reed && i % 3 === 0) { c.fillStyle = "#b98"; c.beginPath(); c.ellipse(tip, 128 - h + 8, 3, 10, 0, 0, 6.3); c.fill(); }
  }
});
const frondTex = () => canvasTex(128, 256, (c) => {
  c.strokeStyle = "#8d8a5c"; c.lineWidth = 4; c.beginPath(); c.moveTo(64, 256); c.lineTo(64, 6); c.stroke();
  for (let y = 250; y > 8; y -= 5) { const s = Math.sin(((256 - y) / 256) * Math.PI * 0.92 + 0.18) * 62; for (const k of [-1, 1]) { c.strokeStyle = `hsl(${r.range(78, 105)} ${r.range(16, 30)}% ${r.range(38, 58)}%)`; c.lineWidth = 2.6; c.beginPath(); c.moveTo(64, y); c.lineTo(64 + k * s, y - 26); c.stroke(); } }
});

/** Cartões de folhagem com normais esféricas: copa volumosa e barata. */
function cards(blobs: [number, number, number, number][], per: number, size: number) {
  const P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], v = new THREE.Vector3(), e = new THREE.Euler(), m = new THREE.Matrix4();
  for (const [bx, by, bz, br] of blobs) for (let i = 0; i < per; i++) {
    const n = new THREE.Vector3(r.range(-1, 1), r.range(-0.55, 1), r.range(-1, 1)).normalize(), k = r.range(0.55, 0.95), s = size * r.range(0.75, 1.25);
    m.makeRotationFromEuler(e.set(r.range(0, 6.28), r.range(0, 6.28), r.range(0, 6.28))); m.setPosition(bx + n.x * br * k, by + n.y * br * k * 0.8, bz + n.z * br * k);
    const sh = 0.5 + 0.5 * clamp(n.y * 0.6 + 0.5, 0, 1);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set((x * s) / 2, (y * s) / 2, 0).applyMatrix4(m); P.push(v.x, v.y, v.z); N.push(n.x, n.y * 0.8 + 0.5, n.z); U.push((x + 1) / 2, (y + 1) / 2); C.push(sh, sh, sh); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.normalizeNormals(); return g;
}
function tuft(h: number, w: number, n: number) {
  const gs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); g.rotateY((i * Math.PI) / n); const N = g.attributes.normal; for (let k = 0; k < N.count; k++) N.setXYZ(k, 0, 1, 0); gs.push(g); }
  return mergeGeometries(gs)!;
}
function palmCrown() {
  const gs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 17; i++) {
    const L = r.range(2.1, 2.8), g = new THREE.PlaneGeometry(0.95, L, 1, 4); g.translate(0, L / 2, 0); const p = g.attributes.position, up = r.range(0.35, 1.25);
    for (let k = 0; k < p.count; k++) { const t = p.getY(k) / L, a = up - t * 1.75; p.setXYZ(k, p.getX(k), Math.sin(up - t * 0.87) * t * L + Math.abs(p.getX(k)) * -0.2, Math.cos(a * 0.6) * t * L * 0.92); }
    g.rotateY((i / 17) * 6.283 + r.range(-0.2, 0.2)); g.translate(0, 4.1, 0); g.computeVertexNormals(); const N = g.attributes.normal; for (let k = 0; k < N.count; k++) if (N.getY(k) < 0) N.setXYZ(k, -N.getX(k), -N.getY(k), -N.getZ(k)); gs.push(g);
  }
  return mergeGeometries(gs)!;
}

export class Flora {
  group = new THREE.Group(); uT = { value: 0 }; uFocus = { value: new THREE.Vector3() };
  private slot = new Map<number, { im: THREE.InstancedMesh; i: number; leaf: boolean }[]>(); private stump: THREE.InstancedMesh; private stumps = new Map<number, number>(); private falling = new Set<Tree>(); private gone = 0;
  constructor(ter: Terrain, noise: THREE.Texture, wear: THREE.Texture) {
    const leaf = leafTex(), frond = frondTex(), blade = bladeTex(false), reed = bladeTex(true);
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
    const foliage = (map: THREE.Texture, color: number, sway: number, opt: { grass?: boolean; fade?: number; thin?: boolean } = {}) => {
      const m = std({ map, color, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: !opt.grass && !opt.thin && map === leaf });
      m.onBeforeCompile = (s) => {
        s.uniforms.uT = this.uT; s.uniforms.uN = { value: noise }; s.uniforms.uF = this.uFocus; s.uniforms.uW = { value: wear };
        s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform float uT; uniform sampler2D uN, uW; uniform vec3 uF; varying vec3 vTint; ${opt.grass ? GRASS_GLSL : ""}`)
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            vec3 ip = instanceMatrix[3].xyz; vTint = ${opt.grass ? "grassTint(ip.xz, uN) * mix(vec3(.72,.86,.66), vec3(1.22,1.12,1.02), smoothstep(.6, 5.5, ip.y)) * mix(1.1, 2.2, uv.y)" : "vec3(.82 + .36*fract(ip.x*.37+ip.z*.71))"};
            float sw = sin(uT*1.7 + ip.x*.23 + ip.z*.17 + position.x*.8) * ${sway.toFixed(3)} * position.y; transformed.x += sw; transformed.z += sw*.5;
            ${opt.fade ? `transformed *= 1. - smoothstep(${(opt.fade * 0.7).toFixed(1)}, ${opt.fade.toFixed(1)}, distance(ip, cameraPosition));` : ""}
            ${opt.grass ? "vec4 wr = texture2D(uW, ip.xz/vec2(520.,400.)); transformed *= (1.-step(.35,wr.b))*(1.-smoothstep(.1,.4,wr.g)); transformed.y *= 1.-.75*smoothstep(.06,.7,wr.r);" : ""}`);
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTint;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vTint;")
          // a luz não deve escurecer o verso dos cartões
          .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif");
      };
      m.customProgramCacheKey = () => JSON.stringify([sway, opt]); return m;
    };
    const dep = (map: THREE.Texture) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide });
    const solid = std({ vertexColors: true });
    const cyl = (a: number, b: number, h: number, s = 6) => { const g = new THREE.CylinderGeometry(a, b, h, s); g.translate(0, h / 2, 0); return g; };
    const trunk = (() => { const gs = [cyl(0.13, 0.27, 3.6)]; for (let i = 0; i < 3; i++) { const b = cyl(0.05, 0.11, 2); b.rotateZ(0.65); b.rotateY(i * 2.1); b.translate(0, 2.6, 0); gs.push(b); } return paint(mergeGeometries(gs)!, 0x6a5a48, 0.3); })();
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, j = 0.15) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, j);
    const mound = (() => { const g = new THREE.SphereGeometry(0.62, 9, 7, 0, 6.3, 0, 1.6); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * Math.sin(p.getX(i) * 11 + p.getY(i) * 7) * Math.cos(p.getZ(i) * 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.65 * k - 0.05, p.getZ(i) * k); } g.computeVertexNormals(); return paint(g, 0x8a5836, 0.25); })();
    const tent = (() => {
      const s = new THREE.Shape([new THREE.Vector2(-1.7, 0), new THREE.Vector2(1.7, 0), new THREE.Vector2(0, 2.2)]); const g = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false }); g.translate(0, 0, -2);
      return mergeGeometries([paint(g, 0xcdc3a6, 0.08), box(0.06, 2.5, 0.06, 0, 1.25, 2.02, 0x5d4a35), box(0.7, 1.3, 0.02, 0, 0.65, 2.01, 0x3d372b)].map((q) => { q.deleteAttribute("uv"); return q; }))!;
    })();
    const wagon = (() => {
      const gs = [box(3.4, 0.12, 1.5, 0, 0.95, 0, 0x7a5c3b), box(3.4, 0.5, 0.06, 0, 1.25, 0.74, 0x85653f), box(3.4, 0.5, 0.06, 0, 1.25, -0.74, 0x85653f), box(2.4, 0.08, 0.1, 2.8, 0.8, 0, 0x5d4a35)];
      for (const s of [-1, 1]) { const w = new THREE.TorusGeometry(0.72, 0.06, 5, 14); w.translate(0, 0.75, s * 0.95); gs.push(paint(w, 0x4b3a28)); for (let k = 0; k < 4; k++) { const b = new THREE.BoxGeometry(1.4, 0.05, 0.05); b.rotateZ((k * Math.PI) / 4); b.translate(0, 0.75, s * 0.95); gs.push(paint(b, 0x5d4a35)); } }
      return mergeGeometries(gs)!;
    })();
    const crate = mergeGeometries([box(0.9, 0.6, 0.6, 0, 0.3, 0, 0x8a6d47), box(0.94, 0.07, 0.64, 0, 0.56, 0, 0x6b5233), box(0.6, 0.35, 0.5, 0.1, 0.77, 0, 0x7b5f3c)])!;
    const log = (() => { const g = cyl(0.26, 0.34, 4.4, 8); g.translate(0, -2.2, 0); g.rotateZ(Math.PI / 2); g.translate(0, 0.28, 0); return paint(g, 0x5e4d3a, 0.35); })();

    const reg = (t: PropType, parts: [THREE.BufferGeometry, THREE.Material, THREE.Texture?][], pick = (_: number) => true, yo = 0) => {
      const ids = ter.props.map((_, i) => i).filter((i) => ter.props[i].t === t && pick(i)), ps = ids.map((i) => ter.props[i]), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
      for (const [g, mat, map] of parts) {
        const im = new THREE.InstancedMesh(g, mat, ps.length); im.castShadow = t !== "reed"; im.receiveShadow = true; if (map) im.customDepthMaterial = dep(map);
        ps.forEach((p, i) => { const y = t === "reed" ? Math.max(ter.base[ter.idx(p.x, p.z)], -0.5) : ter.at(p.x, p.z); im.setMatrixAt(i, m.compose(v.set(p.x, y + yo, p.z), q.setFromEuler(e.set(0, p.r, 0)), s.setScalar(p.s))); });
        im.computeBoundingSphere(); this.group.add(im); if (t === "reed" || t === "tent" || t === "wagon") continue;
        if (t === "tree" || t === "palm" || t === "bush") { const w = new THREE.Color(1, 1, 1); for (let i = 0; i < ps.length; i++) im.setColorAt(i, w); } ids.forEach((id, i) => { const e = { im, i, leaf: !!map }, L = this.slot.get(id); if (L) L.push(e); else this.slot.set(id, [e]); });
      }
    };
    const leafM = foliage(leaf, 0x8f9c5c, 0.008), bushM = foliage(leaf, 0x9ba060, 0.02);
    reg("tree", [[trunk, solid], [cards([[0, 4.6, 0, 1.9], [1.2, 4, 0.6, 1.4], [-1, 4.1, -0.8, 1.5], [0.1, 3.7, 1.3, 1.2]], 13, 1.75), leafM, leaf]], (i) => i % 2 === 0, -0.1);
    reg("tree", [[trunk, solid], [cards([[0, 5.1, 0, 1.5], [0.5, 3.9, -0.7, 1.7], [-0.8, 3.6, 0.7, 1.4]], 16, 1.6), leafM, leaf]], (i) => i % 2 === 1, -0.1);
    const pt = cyl(0.17, 0.24, 4.2, 7); reg("palm", [[paint(pt, 0x6d6048, 0.5), solid], [palmCrown(), foliage(frond, 0xb9c09a, 0.01, { thin: true }), frond]], undefined, -0.1);
    reg("bush", [[cards([[0, 0.75, 0, 0.95], [0.6, 0.5, 0.3, 0.6]], 12, 1.0), bushM, leaf]]);
    reg("reed", [[tuft(1.5, 1.3, 2), foliage(reed, 0x8f8a55, 0.05, { thin: true, fade: 330 })]]);
    reg("mound", [[mound, solid]]); reg("log", [[log, solid]]); reg("tent", [[tent, solid]]); reg("wagon", [[wagon, solid]]); reg("crate", [[crate, solid]]);

    // macega
    const lay = (N: number, fade: number, seed: number) => { const rr = new Rng(seed), g = tuft(0.62, 0.95, 2), gm = foliage(blade, 0xffffff, 0.1, { grass: true, fade }), im = new THREE.InstancedMesh(g, gm, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0;
      for (let k = 0; k < N * 3 && n < N; k++) {
        const x = rr.range(1, W - 1), z = rr.range(1, D - 1), h = ter.at(x, z), i = ter.idx(x, z);
        if (h < 0.3 || Math.abs(ter.dig[i]) > 0.1 || rr.next() < woodDensity(x, z) * 0.7 || rr.next() < palmDensity(x, z) * 0.2 || (z > 335 && x > 130 && x < 385 && rr.next() < 0.8)) continue;
        const sc = rr.range(0.45, 0.95) * (0.75 + 0.4 * smooth(1.8, 0.4, h)); im.setMatrixAt(n++, m.compose(v.set(x, h - 0.03, z), q.setFromEuler(e.set(0, rr.range(0, 3.14), 0)), s.set(sc, sc * rr.range(0.7, 1.25), sc)));
      }
      im.count = n; im.receiveShadow = true; im.frustumCulled = false; return im; };
    this.dense = lay(110000, 240, 1866); this.dense.visible = false; this.group.add(this.dense); // nível alto: o dobro de capim, visto mais longe
    const N = 78000, g = tuft(0.62, 0.95, 2), gm = foliage(blade, 0xffffff, 0.1, { grass: true, fade: 190 }), im = new THREE.InstancedMesh(g, gm, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
    let n = 0;
    for (let k = 0; k < N * 3 && n < N; k++) {
      const x = r.range(1, W - 1), z = r.range(1, D - 1), h = ter.at(x, z), i = ter.idx(x, z);
      if (h < 0.3 || Math.abs(ter.dig[i]) > 0.1 || r.next() < woodDensity(x, z) * 0.7 || r.next() < palmDensity(x, z) * 0.2 || (z > 335 && x > 130 && x < 385 && r.next() < 0.8)) continue;
      const big = r.next() < 0.06 ? 1.6 : 1, sc = r.range(0.6, 1.15) * big * (0.75 + 0.4 * smooth(1.8, 0.4, h));
      im.setMatrixAt(n++, m.compose(v.set(x, h - 0.03, z), q.setFromEuler(e.set(0, r.range(0, 3.14), 0)), s.set(sc, sc * r.range(0.7, 1.2), sc)));
    }
    im.count = n; im.receiveShadow = true; im.frustumCulled = false; this.group.add(im); this.ter = ter;
    this.stump = new THREE.InstancedMesh(paint(new THREE.CylinderGeometry(0.17, 0.27, 1, 7).translate(0, 0.5, 0), 0x77664f, 0.5), solid, 600); this.stump.count = 0; this.stump.castShadow = this.stump.receiveShadow = true; this.stump.frustumCulled = false; this.stump.setColorAt(0, new THREE.Color()); this.group.add(this.stump);

    // mata distante fechando o horizonte
    const far: THREE.Matrix4[] = [];
    for (let k = 0; k < 1500; k++) { const x = r.range(-330, W + 330), z = r.range(-330, D + 330), cx = clamp(x, 0, W), cz = clamp(z, 0, D), o = Math.hypot(x - cx, z - cz); if (o < 16 || (ter.at(cx, cz) < 0.3 && o < 120) || (x !== cx && Math.abs(z - esteroZ(x)) < 32)) continue; if (r.next() > 0.25 + o / 200) continue; far.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.6, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r.range(0, 6.28), 0)), new THREE.Vector3().setScalar(r.range(1, 1.7)))); }
    const fg = cards([[0, 4.2, 0, 2.2], [0.9, 2.8, 0.4, 1.9], [-0.9, 2.6, -0.4, 1.9]], 9, 2.6), fm = new THREE.InstancedMesh(fg, leafM, far.length); far.forEach((x, i) => fm.setMatrixAt(i, x)); fm.computeBoundingSphere(); this.group.add(fm);
  }
  private ter: Terrain; private dense: THREE.InstancedMesh;
  /** Nível alto liga a segunda camada de capim. */
  set top(v: boolean) { this.dense.visible = v; }
  update(t: number, focus: THREE.Vector3) { this.uT.value = t; this.uFocus.value.copy(focus); }
  /** Árvores que tombam, queimam ou perdem a copa; obstáculos desfeitos por explosões. */
  sync(wild: Wild, now: number) {
    for (const t of wild.touched) this.falling.add(t); wild.touched.length = 0;
    for (; this.gone < wild.gone.length; this.gone++) for (const e of this.slot.get(wild.gone[this.gone]) ?? []) { e.im.setMatrixAt(e.i, new THREE.Matrix4().makeScale(0, 0, 0)); e.im.instanceMatrix.needsUpdate = true; }
    if (!this.falling.size) return; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), ax = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const t of this.falling) {
      const k = t.st === 1 ? clamp((now - t.at) / 1.5, 0, 1) : 0, y = this.ter.at(t.x, t.z) - 0.1, L = t.t === "palm" ? 4.2 : 3.4, tip = this.ter.at(t.x + Math.sin(t.dir) * L, t.z + Math.cos(t.dir) * L), lie = Math.PI / 2 - Math.atan2(tip - y, L) - 0.06, a = k < 1 ? lie * k * k * k : lie - 0; // cai devagar no começo e bate no chão
      q.setFromAxisAngle(up, this.ter.props[t.p].r); if (t.st === 1) q.premultiply(r.setFromAxisAngle(ax.set(Math.cos(t.dir), 0, -Math.sin(t.dir)), a)); const base = t.st === 1 ? t.cut * (1 - k * k) + 0.28 * k * k : 0;
      for (const e of this.slot.get(t.p) ?? []) {
        const left = e.leaf ? (t.char >= 0.97 ? 0 : 1 - t.char * 0.45) : 1, size = t.st === 2 ? 0 : t.s * left; e.im.setMatrixAt(e.i, m.compose(v.set(t.x, y + base, t.z), q, s.set(size, size, size))); if (e.leaf && left < 1 && left) { e.im.getMatrixAt(e.i, m); m.elements[13] += (1 - left) * 4 * t.s * Math.cos(a); m.elements[12] += (1 - left) * 4 * t.s * Math.sin(a) * Math.sin(t.dir); m.elements[14] += (1 - left) * 4 * t.s * Math.sin(a) * Math.cos(t.dir); e.im.setMatrixAt(e.i, m); } // a copa encolhe em volta do próprio centro
        const b = Math.max(0, 1 - t.char * (e.leaf ? 2.4 : 1.2)); e.im.setColorAt(e.i, c.setRGB(0.06 + 0.94 * Math.min(1, b * 1.25), 0.05 + 0.95 * b, 0.05 + 0.95 * b * b)); e.im.instanceMatrix.needsUpdate = true; e.im.instanceColor!.needsUpdate = true;
      }
      if (t.st === 1 && this.stumps.size < 600) { let i = this.stumps.get(t.p); if (i === undefined) { i = this.stumps.size; this.stumps.set(t.p, i); this.stump.count = i + 1; } this.stump.setMatrixAt(i, m.compose(v.set(t.x, y, t.z), q.identity(), s.set(t.s, t.cut + 0.1, t.s))); const b = Math.max(0.08, 1 - t.char * 1.2); this.stump.setColorAt(i, c.setRGB(b, b, b)); this.stump.instanceMatrix.needsUpdate = true; this.stump.instanceColor!.needsUpdate = true; }
      if (k >= 1 || (t.st !== 1 && !t.fire)) this.falling.delete(t);
    }
  }
}
