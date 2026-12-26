import * as THREE from "three";
import { HOSPITAL, type Kind, type Terrain, type Trench } from "../sim/terrain";
import type { Sim } from "../sim/sim";
import type { Box, Side, Soldier } from "../sim/types";
import { CAP } from "../sim/supply"; import { MAX_DUPLAS } from "../sim/medics";
import { Stains } from "./tracks";
import type { BoxPlan, TrenchPlan } from "../sim/plan";
import type { Cargas } from "./reacoes-tipos.ts"; import { caido } from "../sim/retirada";

/** Peças de cada obra de engenharia, vaga por vaga: crescem conforme o trabalho. */
function pieces(t: Trench, fn: (x: number, z: number, lat: number, dep: number, p: number, i: number) => void) {
  const L = Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z), ux = (t.b.x - t.a.x) / L, uz = (t.b.z - t.a.z) / L, fx = Math.sin(t.face), fz = Math.cos(t.face), step = t.kind === 1 ? 0.82 : t.kind === 2 ? 0.62 : 0.36, n = Math.floor(L / step);
  for (let k = 0; k < n; k++) for (const [j, row] of (t.kind === 2 ? [0.6, 1.7] : t.kind === 1 ? (t.dois ? [1.8, -1.8] : [1.05]) : [0]).entries()) { const d = (k + (j && !t.dois ? 0.9 : 0.5)) * step; if (d < L) fn(t.a.x + ux * d + fx * row, t.a.z + uz * d + fz * row, d, row, t.st[Math.min(t.st.length - 1, Math.floor((d / L) * t.st.length))].p, k * 2 + j); }
}
/** Barricadas de gabiões, estacas e pontes de tábuas. */
export class Works {
  group = new THREE.Group(); private im: THREE.InstancedMesh[]; private ver = -1; private n = -1; private ter: Terrain;
  constructor(ter: Terrain, geos: THREE.BufferGeometry[]) { this.ter = ter; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); this.im = geos.map((g) => { const i = new THREE.InstancedMesh(g, m, 4000); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = true; this.group.add(i); return i; }); }
  update() {
    const T = this.ter; if (this.ver === T.workVersion && this.n === T.trenches.length) return; this.ver = T.workVersion; this.n = T.trenches.length; const c = [0, 0, 0], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), P = new THREE.Vector3(), s = new THREE.Vector3();
    for (const t of T.trenches) if (t.kind) pieces(t, (x, z, _l, _d, p, i) => {
      const j = t.kind - 1; if (p < 0.04 || c[j] >= 4000) return; const r = Math.sin((i + 1) * 91.7 + t.id * 13), y = T.at(x, z);
      if (t.kind === 1) { e.set(r * 0.04, r * 3, r * 0.03); s.set(1 + r * 0.06, Math.max(0.1, p), 1 + r * 0.06); P.set(x, y, z); }
      else if (t.kind === 2) { e.set(0.85 + r * 0.14, t.face + r * 0.3, 0); s.setScalar((0.9 + r * 0.12) * Math.min(1, p + 0.15)); P.set(x, y - 0.1, z); }
      else { if (T.base[T.idx(x, z)] > 0.45) return; e.set(0, Math.atan2(t.b.x - t.a.x, t.b.z - t.a.z) + r * 0.03, r * 0.012); s.set(1 + r * 0.05, 1, 1); P.set(x, y + 0.06, z); if (p < 0.5 && i % 4) return; }
      this.im[j].setMatrixAt(c[j]++, m.compose(P, q.setFromEuler(e), s));
    });
    this.im.forEach((i, j) => { i.count = c[j]; i.instanceMatrix.needsUpdate = true; });
  }
}

/** Lote de instâncias em anel: escreve só o trecho novo a cada quadro. */
class Ring {
  geo = new THREE.InstancedBufferGeometry(); at: THREE.InstancedBufferAttribute[]; n: number; i = 0; private lo: number; private hi = -1;
  constructor(n: number, names: string[], base: THREE.BufferGeometry) {
    this.n = n; this.lo = n; this.geo.index = base.index; this.geo.setAttribute("position", base.attributes.position); this.geo.setAttribute("uv", base.attributes.uv); this.geo.instanceCount = n;
    this.at = names.map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-999), 4); a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(k, a); return a; });
  }
  push(...v: [number, number, number, number][]) { const k = this.i; this.i = (k + 1) % this.n; v.forEach((q, j) => this.at[j].setXYZW(k, ...q)); this.lo = Math.min(this.lo, k); this.hi = Math.max(this.hi, k); }
  flush() { if (this.hi < 0) return; for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = this.n; this.hi = -1; }
}

/** Trajetória de cada bala: ponta incandescente e um rastro que se desfaz, do cano ao ponto de impacto. */
export class Tracers {
  mesh: THREE.Mesh; private r = new Ring(1600, ["aA", "aB", "aC"], new THREE.PlaneGeometry(1, 1)); private u = { uT: { value: 0 }, uR: { value: new THREE.Vector2(1, 1) } };
  constructor() {
    this.mesh = new THREE.Mesh(this.r.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: /* glsl */ `attribute vec4 aA,aB,aC; uniform float uT; uniform vec2 uR; varying float vU; varying vec4 vD; varying float vV; varying float vS;
        void main(){ float age=uT-aA.w, life=max(aB.w,.004); vU=uv.x; vV=uv.y*2.-1.; vD=vec4(age,life,distance(aA.xyz,aB.xyz),0.); vS=aC.x;
          if(age<0.||age>life+1.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec4 a=viewMatrix*vec4(aA.xyz,1.), b=viewMatrix*vec4(aB.xyz,1.);
          if(a.z>-.6&&b.z>-.6){ gl_Position=vec4(2.,2.,2.,1.); return; }
          if(a.z>-.6) a=mix(a,b,(-.6-a.z)/(b.z-a.z)); else if(b.z>-.6) b=mix(b,a,(-.6-b.z)/(a.z-b.z));
          vec4 ca=projectionMatrix*a, cb=projectionMatrix*b; vec2 s=normalize((cb.xy/cb.w-ca.xy/ca.w)*uR+1e-5); vec4 p=mix(ca,cb,uv.x);
          float w=clamp(70./p.w,1.5,5.); p.xy+=vec2(-s.y,s.x)*vV*w/uR*p.w; gl_Position=p; }`,
      fragmentShader: /* glsl */ `varying float vU; varying vec4 vD; varying float vV; varying float vS;
        void main(){ float since=vD.x-vU*vD.y; if(since<0.) discard; float back=since/vD.y*vD.z; // metros atrás da bala
          float head=step(vD.x,vD.y+.03)*smoothstep(7.,0.,back), soft=1.-vV*vV; float trail=.5*exp(-since*2.4)*smoothstep(0.,.04,vU);
          vec3 c=mix(vS<.5?vec3(.80,.90,1.):vec3(1.,.82,.62), vec3(2.6,1.8,.8), head); float a=max(trail*soft,head*smoothstep(1.,.3,abs(vV)));
          if(a<.01) discard; gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  add(t: number, x: number, y: number, z: number, X: number, Y: number, Z: number, life: number, side: number) { this.r.push([x, y, z, t], [X, Y, Z, life], [side, 0, 0, 0]); }
  flush(t: number, w: number, h: number) { this.u.uT.value = t; this.u.uR.value.set(w, h); this.r.flush(); }
}

/** Sangue que sai dos homens: respingos, rastros e poças que crescem sob quem está caído. */
export class Blood {
  stains: Stains; private last = new Map<number, { x: number; z: number; st: string; pool: boolean }>(); private clock = 0;
  constructor(ter: Terrain, noise: THREE.Texture) { this.stains = new Stains(ter, noise); }
  get mesh() { return this.stains.group; }
  add(t: number, x: number, z: number, size: number, grow = 0, stretch = 1) { this.stains.add(t, x, z, size, grow, stretch); }
  splash(t: number, x: number, z: number, dx: number, dz: number) { for (let k = 0; k < 5; k++) { const q = Math.random() * 1.7; this.add(t + 0.12, x + dx * q + (Math.random() - 0.5) * 0.5, z + dz * q + (Math.random() - 0.5) * 0.5, 0.07 + Math.random() * 0.16, 0, 0.6 + Math.random() * 0.4); } }
  /** Acompanha os caídos: abre a poça onde param, pinga por onde se arrastam ou são levados. */
  update(sim: Sim, dt: number, pulse: (s: Soldier) => void, where: (s: Soldier) => { x: number; z: number } | null, lugar: (s: Soldier) => { x: number; z: number } = (s) => s) {
    this.clock -= dt; if (this.clock > 0) return; this.clock = 0.25;
    for (const s of sim.men) {
      if (s.st !== "down" && s.st !== "dead") { if (this.last.has(s.id)) this.last.delete(s.id); continue; }
      let l = this.last.get(s.id); if (!l) { l = { x: s.x, z: s.z, st: s.st, pool: false }; this.last.set(s.id, l); }
      if (!l.pool && (s.st === "dead" || caido(s))) { this.add(sim.t + 0.5, s.x - Math.sin(s.face) * 0.15, s.z - Math.cos(s.face) * 0.15, 0.42 + s.seed * 0.5, 16 + s.seed * 22, 0.7 + s.seed * 0.3); l.pool = true; } // quem volta de pé só pinga
      if (s.st === "dead" && l.st !== "dead" + s.id) { const w = where(s); if (w) { l.st = "dead" + s.id; if (Math.hypot(w.x - l.x, w.z - l.z) > 0.45) this.add(sim.t, w.x, w.z, 0.35 + s.seed * 0.4, 14 + s.seed * 16, 0.8); } } // o corpo parou longe de onde foi atingido: a poça se abre ali
      const q = s.st === "down" ? lugar(s) : s, d = Math.hypot(q.x - l.x, q.z - l.z); if (d > (s.carrier && s.lift > 0.1 ? 2.6 : 0.9)) { this.add(sim.t, q.x + (Math.random() - 0.5) * 0.3, q.z + (Math.random() - 0.5) * 0.3, s.lift > 0.1 || (s.st === "down" && !caido(s)) ? 0.07 : 0.15 + Math.random() * 0.12, 0, 0.7); l.x = q.x; l.z = q.z; } // pinga de onde ele está desenhado
      if (s.st === "down" && !s.stab && Math.random() < 0.3) pulse(s);
    }
  }
}

function shieldAtlas() {
  const c = document.createElement("canvas"); c.width = 896; c.height = 128; const g = c.getContext("2d")!;
  const path = (o: number) => { g.beginPath(); g.moveTo(o + 64, 8); g.quadraticCurveTo(o + 88, 22, o + 112, 22); g.quadraticCurveTo(o + 114, 92, o + 64, 121); g.quadraticCurveTo(o + 14, 92, o + 16, 22); g.quadraticCurveTo(o + 40, 22, o + 64, 8); g.closePath(); };
  g.lineJoin = "round"; g.lineCap = "round";
  const sh = (o: number, fill: string) => { path(o); g.fillStyle = fill; g.fill(); g.lineWidth = 9; g.strokeStyle = "#14120c"; g.stroke(); };
  sh(0, "#5fc25a"); g.strokeStyle = "#fff"; g.lineWidth = 13; g.beginPath(); g.moveTo(40, 64); g.lineTo(58, 84); g.lineTo(90, 42); g.stroke();
  sh(128, "#3a3423"); g.save(); path(128); g.clip(); g.fillStyle = "#f0ac2e"; g.fillRect(128, 64, 128, 64); g.restore(); path(128); g.lineWidth = 9; g.strokeStyle = "#14120c"; g.stroke();
  path(256); g.lineWidth = 15; g.strokeStyle = "#14120c"; g.stroke(); g.lineWidth = 8; g.strokeStyle = "#ee5138"; g.stroke(); g.beginPath(); g.moveTo(282, 104); g.lineTo(358, 30); g.lineWidth = 14; g.strokeStyle = "#14120c"; g.stroke(); g.lineWidth = 8; g.strokeStyle = "#ee5138"; g.stroke();
  const disc = (o: number, f: string) => { g.beginPath(); g.arc(o + 64, 64, 54, 0, 7); g.fillStyle = f; g.fill(); g.lineWidth = 9; g.strokeStyle = "#14120c"; g.stroke(); };
  disc(384, "#f4e3b2"); g.save(); g.translate(448, 64); g.rotate(0.7); g.fillStyle = "#5b3b1e"; g.fillRect(-6, -42, 12, 52); g.fillRect(-18, -46, 36, 10); g.fillStyle = "#2c2b28"; g.beginPath(); g.moveTo(-18, 6); g.lineTo(18, 6); g.lineTo(18, 28); g.quadraticCurveTo(14, 44, 0, 50); g.quadraticCurveTo(-14, 44, -18, 28); g.fill(); g.restore();
  disc(512, "#f4e3b2"); for (const [x, y] of [[556, 78], [596, 78], [576, 52]]) { g.beginPath(); g.ellipse(x, y, 22, 14, 0, 0, 7); g.fillStyle = "#b08b4c"; g.fill(); g.lineWidth = 6; g.strokeStyle = "#3a2a14"; g.stroke(); }
  disc(640, "#e2492f"); g.fillStyle = "#fff3d6"; for (const x of [684, 704, 724]) { g.beginPath(); g.moveTo(x - 7, 90); g.lineTo(x - 7, 56); g.quadraticCurveTo(x, 34, x + 7, 56); g.lineTo(x + 7, 90); g.fill(); } g.strokeStyle = "#14120c"; g.lineWidth = 11; g.beginPath(); g.moveTo(668, 98); g.lineTo(740, 30); g.stroke(); // patrona vazia
  disc(768, "#f0d08a"); g.save(); g.translate(832, 64); g.rotate(0.7); g.fillStyle = "#6b4526"; g.fillRect(-6, -18, 12, 58); g.fillStyle = "#4a4d50"; g.fillRect(-27, -36, 54, 22); g.lineWidth = 5; g.strokeStyle = "#1c1810"; g.strokeRect(-27, -36, 54, 22); g.restore(); // martelo: ajeitando a trincheira
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const coverState = (s: Soldier) => (s.cover >= 0.6 ? 0 : s.cover >= 0.3 ? 1 : 2);
/** Camada de proteção: um escudo sobre cada homem. */
export class Shields {
  mesh: THREE.Mesh; private a: THREE.InstancedBufferAttribute; private geo = new THREE.InstancedBufferGeometry();
  constructor(n: number) {
    const b = new THREE.PlaneGeometry(1, 1); this.geo.index = b.index; this.geo.setAttribute("position", b.attributes.position); this.geo.setAttribute("uv", b.attributes.uv); this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute("aP", this.a);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { m: { value: shieldAtlas() } },
      vertexShader: "attribute vec4 aP; varying vec2 vU; void main(){ vU=vec2((uv.x+aP.w)/7.,uv.y); vec4 v=viewMatrix*vec4(aP.xyz,1.); float s=clamp(-v.z*.0125,.3,2.4); v.y+=s*.5; v.xy+=position.xy*s; gl_Position=projectionMatrix*v; }",
      fragmentShader: "uniform sampler2D m; varying vec2 vU; void main(){ vec4 c=texture2D(m,vU); if(c.a<.05) discard; gl_FragColor=c;\n#include <colorspace_fragment>\n}" }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
  }
  update(sim: Sim, alpha: number, vis: Float32Array, cover: boolean) {
    let n = 0;
    for (const s of sim.men) if (s.st === "ok" && !s.medic && vis[s.id] > 0.4) { const job = s.act === "dig" ? 3 : s.act === "bag" ? 4 : s.act === "build" ? 6 : s.ammo <= 0 ? 5 : -1; if (job < 0 && !cover) continue; const x = s.px + (s.x - s.px) * alpha, z = s.pz + (s.z - s.pz) * alpha; this.a.setXYZW(n++, x, sim.ter.at(x, z) + [2.25, 1.6, 0.8][s.pose], z, job > 0 ? job : coverState(s)); }
    this.geo.instanceCount = n; this.a.clearUpdateRanges(); this.a.addUpdateRange(0, n * 4); this.a.needsUpdate = true;
  }
}

/** Sacos de areia assentados sobre o parapeito, à medida que a obra avança. */
export class Bags {
  im: THREE.InstancedMesh; private ver = -1; private ter: Terrain;
  constructor(ter: Terrain, geo: THREE.BufferGeometry) { this.ter = ter; this.im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 9000); this.im.count = 0; this.im.frustumCulled = false; this.im.castShadow = this.im.receiveShadow = true; }
  update() {
    const T = this.ter; if (this.ver === T.bagVersion) return; this.ver = T.bagVersion; let n = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const t of T.trenches) {
      if (t.up <= 0 || t.kind) continue; const { a, b } = t, L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, N = Math.floor(L / 0.56), all = N * 3;
      for (const v of t.dois ? [1, -1] : [1]) for (let i = 0, fx = Math.sin(t.face) * v, fz = Math.cos(t.face) * v; i < Math.round(all * t.up) && n < 9000; i++) {
        const row = Math.floor(i / N), k = i % N, r = Math.sin((i + (v < 0 ? all : 0) + 1) * 91.7 + t.id * 13) * 0.5, d = 0.28 + (k + (row === 2 ? 0.5 : 0)) * 0.56 + r * 0.05, o = t.off + (row === 1 ? 0.34 : row === 2 ? 0.16 : 0) + r * 0.05, x = a.x + ux * d + fx * o, z = a.z + uz * d + fz * o;
        if (T.dig[T.idx(x, z)] < 0) continue; // ali passa outra vala
        e.set(r * 0.12, t.face + r * 0.22, r * 0.1); this.im.setMatrixAt(n++, m.compose(p.set(x, T.at(x, z) + (row === 2 ? 0.27 : 0.09), z), q.setFromEuler(e), s.setScalar(1 + r * 0.12)));
      }
    }
    this.im.count = n; this.im.instanceMatrix.needsUpdate = true;
  }
}

/** Padiolas em uso, esteiras do hospital e a bandeira amarela dos hospitais de campanha da época. */
export class Field {
  group = new THREE.Group(); private im: THREE.InstancedMesh; private sim: Sim; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(sim: Sim, stretcher: THREE.BufferGeometry) {
    this.sim = sim; const M = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide });
    this.im = new THREE.InstancedMesh(stretcher, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 2 * MAX_DUPLAS); this.im.frustumCulled = false; this.im.castShadow = true; this.group.add(this.im);
    const mats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.06, 1.95), M(0x8f8061), 88); let n = 0;
    HOSPITAL.forEach((h, k) => {
      for (let i = 0; i < 44; i++) { const p = sim.med[k].bed(i); mats.setMatrixAt(n++, this.m.makeRotationY(Math.sin(i * 7) * 0.06).setPosition(p.x, sim.ter.at(p.x, p.z) + 0.02, p.z)); }
      const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 6, 6).translate(0, 3, 0), M(0x5b4630)), f = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.25).translate(1, 5.2, 0), M(0xe0b52c)); pole.castShadow = f.castShadow = true; g.add(pole, f); g.position.set(h.x + 10.6, sim.ter.at(h.x + 10.6, h.z), h.z); this.group.add(g);
    });
    mats.receiveShadow = true; mats.computeBoundingSphere(); this.group.add(mats);
  }
  /** `carga`: quem diz onde está a padiola enquanto o desenho a leva por conta própria. */
  update(alpha: number, vis: Float32Array, carga?: Pick<Cargas, "padiola">) {
    let n = 0; const T = this.sim.ter, L = (a: number, b: number) => a + (b - a) * alpha;
    for (const c of this.sim.med) for (const t of c.teams) {
      const P = carga?.padiola(t); if (P) { this.e.set(P.arfa, P.f, 0); this.im.setMatrixAt(n++, this.m.compose(this.v.set(P.x, P.y, P.z), this.q.setFromEuler(this.e), this.s.setScalar(P.visivel ? 1 : 0))); continue; }
      const { a, b } = t, ax = L(a.px, a.x), az = L(a.pz, a.z), bx = L(b.px, b.x), bz = L(b.pz, b.z), ya = T.at(ax, az), yb = T.at(bx, bz), w = t.w, on = vis[a.id] > 0.4 && t.st !== "wait";
      const d = Math.hypot(ax - bx, az - bz) || 1, h = t.st === "load" ? 0.1 : t.st === "hide" ? 0.12 : t.st === "carry" && w ? Math.max(0.1, w.lift) : 0.7;
      this.e.set(-Math.atan2(ya - yb, d), Math.atan2(ax - bx, az - bz), 0); this.im.setMatrixAt(n++, this.m.compose(this.v.set((ax + bx) / 2, (ya + yb) / 2 + h, (az + bz) / 2), this.q.setFromEuler(this.e), this.s.setScalar(on ? 1 : 0)));
    }
    this.im.count = n; this.im.instanceMatrix.needsUpdate = true;
  }
}

/** Caixas de munição (quanto mais cheias, mais caixotes) e o paiol de cada base. */
export class Boxes {
  im: THREE.InstancedMesh; private ver = -1; private sim: Sim;
  constructor(sim: Sim, geo: THREE.BufferGeometry) { this.sim = sim; this.im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 1200); this.im.count = 0; this.im.frustumCulled = false; this.im.castShadow = this.im.receiveShadow = true; }
  update() {
    const S = this.sim, v = S.supply[0].version * 4096 + S.supply[1].version; if (v === this.ver) return; this.ver = v;
    let n = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const put = (b: Box, lx: number, y: number, lz: number, r: number, k: number, h = k) => { if (n >= 1200) return; const c = Math.cos(b.face), d = Math.sin(b.face), x = b.x + lx * c + lz * d, z = b.z - lx * d + lz * c; e.set(0, b.face + r, 0); this.im.setMatrixAt(n++, m.compose(p.set(x, S.ter.at(x, z) + y, z), q.setFromEuler(e), s.set(k, h, k))); };
    for (const w of S.supply) {
      for (let i = 0; i < 26; i++) { const l = i < 14 ? 0 : i < 23 ? 1 : 2, k = i - [0, 14, 23][l], w2 = [7, 5, 3][l]; put(w.depot, ((k % w2) - (w2 - 1) / 2) * 0.82, 0.2 + l * 0.4, (Math.floor(k / w2) - 0.5) * 0.6 * (l < 2 ? 1 : 0), Math.sin(i * 5) * 0.08, 1.35); }
      for (const b of w.boxes) { put(b, 0, 0.3, 0, 0, 2, 2.1); const k = Math.ceil((b.n / CAP) * 4); for (let i = 0; i < k; i++) put(b, i % 2 ? 0.3 : -0.3, 0.76 + (i > 1 ? 0.29 : 0), i > 1 ? 0.05 : 0, Math.sin(i * 9 + b.id) * 0.15, 1); }
    }
    this.im.count = n; this.im.instanceMatrix.needsUpdate = true;
  }
}

/** Desenho azul da obra antes de ela existir: vala, parapeito, setas da frente e engates. */
export class Ghost {
  group = new THREE.Group(); private geo = new THREE.BufferGeometry(); private pos: number[] = []; private col: number[] = []; private ter: Terrain; private key = "";
  constructor(ter: Terrain) {
    this.ter = ter; const mat = (o: number, depthTest: boolean) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, depthTest, toneMapped: false });
    for (const [o, t] of [[0.62, true], [0.2, false]] as const) { const m = new THREE.Mesh(this.geo, mat(o, t)); m.frustumCulled = false; m.renderOrder = 7; this.group.add(m); } // a segunda camada deixa ver o traçado por trás do relevo
  }
  private tri(c: number[], ...v: number[][]) { for (const q of v) { this.pos.push(q[0], q[1], q[2]); this.col.push(c[0], c[1], c[2]); } }
  private at(x: number, z: number, h: number) { return [x, Math.max(0, this.ter.at(x, z)) + h, z]; }
  private seg(a: { x: number; z: number }, b: { x: number; z: number }, face: number, pale: boolean, kind: Kind = 0, dois = false) {
    if (kind) {
      const c = pale ? [0.16, 0.42, 0.85] : [0.05, 0.32, 0.95], hi = pale ? [0.45, 0.72, 1] : [0.5, 0.8, 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, fx = Math.sin(face), fz = Math.cos(face), v = (d: number, f: number, h: number) => this.at(a.x + ux * d + fx * f, a.z + uz * d + fz * f, h), quad = (q: number[], A: number[], B: number[], C: number[], D: number[]) => this.tri(q, A, B, C, A, C, D);
      const lo = kind === 3 ? -1.8 : 0.4, up = kind === 3 ? 1.8 : kind === 1 ? 1.7 : 2.3; for (let d = 0; d < L; d += 1) { const e = Math.min(L, d + 1), m = dois ? 2.45 : 0; quad(c, v(d, dois ? -m : lo, 0.1), v(e, dois ? -m : lo, 0.1), v(e, m || up, 0.1), v(d, m || up, 0.1)); if (kind === 1) for (const [p, g] of dois ? [[1.45, 2.15], [-1.45, -2.15]] : [[0.7, 1.4]]) { quad(hi, v(d + 0.06, g, 0.95), v(e - 0.06, g, 0.95), v(e - 0.06, p, 0.95), v(d + 0.06, p, 0.95)); quad([0.3, 0.6, 1], v(d + 0.06, p, 0.1), v(e - 0.06, p, 0.1), v(e - 0.06, p, 0.95), v(d + 0.06, p, 0.95)); } else if (kind === 2) this.tri(hi, v(d + 0.3, 0.7, 0.1), v(d + 0.6, 0.7, 0.1), v(d + 0.45, 1.9, 1.1)); else quad(hi, v(d + 0.1, -1.7, 0.45), v(d + 0.5, -1.7, 0.45), v(d + 0.5, 1.7, 0.45), v(d + 0.1, 1.7, 0.45)); }
      if (!pale && kind !== 3) for (const s of dois ? [1, -1] : [1]) this.arrows(a, L, ux, uz, fx * s, fz * s); return;
    }
    const L = Math.hypot(b.x - a.x, b.z - a.z), N = Math.max(2, Math.ceil(L)), fx = Math.sin(face), fz = Math.cos(face), A1 = [0.3, 0.6, 1], A2 = pale ? [0.45, 0.72, 1] : [0.5, 0.8, 1], h = pale ? 0.45 : 0.55, P: [number, number, number[]][] = dois ? [[-3.4, 0.1, []], [-2.9, h, A1], [-2.25, h, A2], [-1.9, 0.1, A1], [1.9, 0.1, pale ? [0.16, 0.42, 0.85] : [0.05, 0.32, 0.95]], [2.25, h, A1], [2.9, h, A2], [3.4, 0.1, A1]] : pale ? [[-1.8, 0.1, []], [1.15, 0.1, [0.16, 0.42, 0.85]], [1.5, 0.45, [0.3, 0.6, 1]], [2.2, 0.45, [0.45, 0.72, 1]], [2.7, 0.1, [0.3, 0.6, 1]]] : [[-2, 0.1, []], [-1.8, 0.1, [0.75, 0.9, 1]], [1.15, 0.1, [0.05, 0.32, 0.95]], [1.5, 0.55, [0.25, 0.6, 1]], [2.2, 0.55, [0.5, 0.8, 1]], [2.7, 0.1, [0.25, 0.6, 1]]];
    for (let i = 0; i < N; i++) for (let k = 1; k < P.length; k++) {
      const v = (q: number, j: number) => { const x = a.x + (b.x - a.x) * q + fx * P[j][0], z = a.z + (b.z - a.z) * q + fz * P[j][0]; return this.at(x, z, P[j][1]); }, A = v(i / N, k - 1), B = v((i + 1) / N, k - 1), C = v((i + 1) / N, k), E = v(i / N, k); this.tri(P[k][2], A, B, C, A, C, E);
    }
    for (const e of [a, b]) this.disc(e.x, e.z, 1.15, pale ? [0.16, 0.42, 0.85] : [0.05, 0.32, 0.95], 0.11); // ponta redonda, como a vala
    if (pale) return; const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L; for (const s of dois ? [1, -1] : [1]) this.arrows(a, L, ux, uz, fx * s, fz * s);
  }
  private arrows(a: { x: number; z: number }, L: number, ux: number, uz: number, fx: number, fz: number) { // setas: para onde a obra olha
    const n = Math.max(1, Math.round(L / 8));
    for (let i = 0; i < n; i++) { const q = (L * (i + 0.5)) / n, p = (l: number, d: number) => this.at(a.x + ux * (q + l) + fx * d, a.z + uz * (q + l) + fz * d, 0.35); this.tri([1, 0.86, 0.36], p(-0.22, 3.2), p(0.22, 3.2), p(0.22, 4.6), p(-0.22, 3.2), p(0.22, 4.6), p(-0.22, 4.6), p(-0.8, 4.6), p(0.8, 4.6), p(0, 6)); }
  }
  private disc(x: number, z: number, r: number, c: number[], h = 0.16) { for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.2832, b = ((i + 1) / 20) * 6.2832; this.tri(c, this.at(x, z, h), this.at(x + Math.cos(a) * r, z + Math.sin(a) * r, h), this.at(x + Math.cos(b) * r, z + Math.sin(b) * r, h)); } }
  private cube(b: BoxPlan) { const c = b.ok ? [0.3, 0.65, 1] : [1, 0.3, 0.2], C = Math.cos(b.face), S = Math.sin(b.face), y = this.ter.at(b.x, b.z), [ax, ay, az] = b.barril ? [0.29, 0.7, 0.29] : [0.56, 0.95, 0.34], v = (i: number) => { const lx = i & 1 ? ax : -ax, ly = i & 2 ? ay : 0.02, lz = i & 4 ? az : -az; return [b.x + lx * C + lz * S, y + ly, b.z - lx * S + lz * C]; }; for (const [p, q, r, s] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5], [2, 3, 7, 6]]) this.tri(c, v(p), v(q), v(r), v(p), v(r), v(s)); this.disc(b.x, b.z, 1.5, c, 0.12); }
  update(plan: TrenchPlan | null, box: BoxPlan | null, side: Side, dots: { x: number; z: number; on: boolean }[] = [], size = 1.15) {
    const wait = this.ter.trenches.filter((t) => t.side === side && (t.up === 0 || t.kind > 0) && t.st.every((q) => q.p < 0.08)); // ordenadas, ainda por cavar
    const r = (v: number) => Math.round(v * 5), key = [plan && plan.segs.map((s) => [r(s.a.x), r(s.a.z), r(s.b.x), r(s.b.z)]), plan && r(plan.face), plan?.kind, plan?.dois, box && [r(box.x), r(box.z), box.ok, box.barril, r(box.face)], wait.map((t) => t.id), dots.map((q) => [Math.round(q.x * 20), Math.round(q.z * 20), q.on]), r(size)].join(); if (key === this.key) return; this.key = key;
    this.pos = []; this.col = []; for (const t of wait) this.seg(t.a, t.b, t.face, true, t.kind, t.dois);
    if (plan) { for (const s of plan.segs) this.seg(s.a, s.b, plan.face, false, plan.kind, plan.dois); for (const s of plan.segs.slice(1)) this.disc(s.a.x, s.a.z, 0.5, [0.8, 0.92, 1], 0.2); }
    for (const q of dots) { if (q.on) this.disc(q.x, q.z, size * 1.5, [1, 0.86, 0.36], 0.22); this.disc(q.x, q.z, size, [0.1, 0.42, 1], 0.28); } // aro amarelo: engatado
    if (box) this.cube(box);
    this.geo.dispose(); this.geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); this.geo.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); this.group.visible = this.pos.length > 0;
  }
}
