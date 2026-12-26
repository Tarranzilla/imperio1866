import * as THREE from "three";
import { D, GD, GW, W, type Terrain } from "../sim/terrain";

const TW = W * 2, TD = D * 2, SZ = 20, NX = W / SZ, NZ = D / SZ;
export const tileOf = (x: number, z: number) => Math.min(NZ - 1, Math.max(0, (z / SZ) | 0)) * NX + Math.min(NX - 1, Math.max(0, (x / SZ) | 0));
export const TILES = NX * NZ, tileAt = (i: number) => new THREE.Vector3((i % NX) * SZ + SZ / 2, 0, ((i / NX) | 0) * SZ + SZ / 2);
const slope = (T: Terrain, x: number, z: number): [number, number] => [T.at(x - 0.5, z) - T.at(x + 0.5, z), T.at(x, z - 0.5) - T.at(x, z + 0.5)];

/** Desgaste do chão, meio metro por ponto: R pisado, G queimado, B terra revolvida, A fuligem de pólvora. */
export class Wear {
  tex: THREE.DataTexture; d = new Uint8Array(TW * TD * 4); private a = new Int16Array(TD).fill(TW); private b = new Int16Array(TD).fill(-1); private ch = false; private clock = 0; // trecho alterado de cada linha
  constructor(ter: Terrain) {
    this.tex = new THREE.DataTexture(this.d, TW, TD, THREE.RGBAFormat); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
    for (let i = 0; i < GW * GD; i++) if (ter.scar[i] > 0) this.soil(ter, i);
  }
  add(x: number, z: number, ch: 0 | 1 | 2 | 3, v: number) { const X = Math.min(TW - 1, Math.max(0, (x * 2) | 0)), Z = Math.min(TD - 1, Math.max(0, (z * 2) | 0)), k = (Z * TW + X) * 4 + ch; this.d[k] = Math.min(255, this.d[k] + v); this.mark(X, Z); }
  private mark(X: number, Z: number) { if (X < this.a[Z]) this.a[Z] = X; if (X > this.b[Z]) this.b[Z] = X; this.ch = true; }
  spot(x: number, z: number, r: number, ch: 0 | 1 | 2 | 3, v: number) { for (let b = -r; b <= r; b += 0.5) for (let a = -r; a <= r; a += 0.5) { const d = Math.hypot(a, b) / r; if (d < 1 && x + a > 0 && z + b > 0 && x + a < W && z + b < D) this.add(x + a, z + b, ch, v * (1 - d * d)); } }
  /** Terra lançada em raios em volta da cratera. */
  raios(x: number, z: number) { const n = 13 + ((Math.random() * 6) | 0); for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, L = 3 + Math.random() ** 1.6 * 6; for (let d = 1.8; d < L; d += 0.4) { const f = 1 - d / L, s = (Math.random() - 0.5) * 0.7; const X = x + Math.sin(a) * d + Math.cos(a) * s, Z = z + Math.cos(a) * d - Math.sin(a) * s; if (X > 1 && Z > 1 && X < W - 1 && Z < D - 1) { this.add(X, Z, 0, 170 * f); if (d < L * 0.5) this.add(X, Z, 3, 60 * f); } } } }
  /** Sob barricadas e estacas o capim sai, embora a terra não tenha sido mexida. */
  pela(i: number) { this.risca(i, 255, 0); }
  /** Cava e cratera: some a relva. À beira da vala, meio metro a mais: ali o chão já desce, e o tufo ficaria no ar. */
  soil(ter: Terrain, i: number) { this.risca(i, Math.max(Math.abs(ter.dig[i]) > 0.08 ? 1 : 0, ter.scar[i]) * 255, ter.dig[i] < -0.3 ? 1 : 0); }
  private risca(i: number, v: number, m: number) { const x = i % GW, z = (i / GW) | 0; for (let b = -1 - m; b < 1 + m; b++) for (let a = -1 - m; a < 1 + m; a++) { const X = x * 2 + a, Z = z * 2 + b; if (X < 0 || Z < 0 || X >= TW || Z >= TD) continue; const k = (Z * TW + X) * 4 + 2; this.d[k] = Math.max(this.d[k], v); this.mark(X, Z); } }
  flush(dt: number) { this.clock -= dt; if (this.clock > 0 || !this.ch) return; this.clock = 0.4; this.tex.clearUpdateRanges(); let n = 0; for (let z = 0; z < TD; z++) if (this.b[z] >= 0) n++; if (n <= 60) /* com muitas linhas, sem faixas: a textura vai inteira num envio só */ for (let z = 0; z < TD; z++) if (this.b[z] >= 0) this.tex.addUpdateRange((z * TW + this.a[z]) * 4, (this.b[z] - this.a[z] + 1) * 4); this.tex.needsUpdate = true; this.a.fill(TW); this.b.fill(-1); this.ch = false; }
}

/** Um ladrilho com marcas no chão, de 20 m se não disserem outra coisa. Cresce conforme precisa; fora da vista não custa nada. */
class Tile {
  mesh: THREE.Mesh; n = 0; at: THREE.InstancedBufferAttribute[] = []; private geo = new THREE.InstancedBufferGeometry(); private lo: number[] = []; private hi: number[] = []; private size: number; cap = 0; y0: number; private names_: string[];
  constructor(i: number, names: string[], size: number, mat: THREE.Material, ter: Terrain, c = tileAt(i), raio = 17) {
    this.names_ = names;
    const b = new THREE.PlaneGeometry(2, 2); this.size = size; this.geo.index = b.index; this.geo.setAttribute("position", b.attributes.position); this.y0 = ter.at(c.x, c.z); this.geo.boundingSphere = new THREE.Sphere(c.setY(this.y0), raio); this.grow();
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.matrixAutoUpdate = false;
  }
  private grow() {
    this.cap = this.cap ? this.cap * 2 : this.size; this.at = this.names_.map((k, j) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); if (this.at[j]) (a.array as Float32Array).set(this.at[j].array as Float32Array); a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(k, a); return a; });
    if (this.n) this.geo.dispose(); this.lo = this.at.map(() => 1e9); this.hi = this.at.map(() => -1);
  }
  put(k: number, v: number[][]) { v.forEach((q, j) => this.at[j].setXYZW(k, q[0], q[1], q[2], q[3])); this.touch(k); }
  push(v: number[][]) { if (this.n >= this.cap) this.grow(); const k = this.n++; this.put(k, v); this.geo.instanceCount = this.n; return k; }
  /** `so`: só este atributo mudou. */
  touch(k: number, so = -1) { for (let j = so < 0 ? 0 : so; j < (so < 0 ? this.at.length : so + 1); j++) { if (k < this.lo[j]) this.lo[j] = k; if (k > this.hi[j]) this.hi[j] = k; } }
  flush() { this.at.forEach((a, j) => { if (this.hi[j] < 0) return; const r = a.updateRanges[0], de = this.lo[j] * 4, ate = (this.hi[j] + 1) * 4; if (!r) a.addUpdateRange(de, ate - de); else { const f = Math.max(r.start + r.count, ate); r.start = Math.min(r.start, de); r.count = f - r.start; } a.needsUpdate = true; this.lo[j] = 1e9; this.hi[j] = -1; }); } // ladrilho fora da tela não é enviado: a faixa que espera cresce, em vez de se perder
}

const SLOTS = 1000, M = 1 << 20; // M: cada mancha se identifica por ladrilho e posição nele
/** Pegadas, uma a uma. Cada ladrilho guarda as últimas mil; o que se pisa mais que isso já virou trilha no desgaste do chão. */
export class Tracks {
  group = new THREE.Group(); total = 0; on = true; private tiles: (Tile | null)[] = new Array(TILES).fill(null); private next = new Uint32Array(TILES); private mat: THREE.ShaderMaterial; private ter: Terrain; private wear: Wear; /** Chão que se vê dentro de um cômodo; nulo fora dele. */ sala: ((x: number, z: number) => number | null) | null = null;
  private inclina(x: number, z: number): [number, number] { const f = this.sala; if (!f || f(x, z) === null) return slope(this.ter, x, z); const h = (a: number, b: number) => (f(x + a, z + b) ?? 0) - f(x, z)!, l = (v: number) => (Math.abs(v) > 0.12 ? 0 : v * 5); return [l(h(-0.1, 0)) - l(h(0.1, 0)), l(h(0, -0.1)) - l(h(0, 0.1))]; }
  constructor(ter: Terrain, noise: THREE.Texture, wear: Wear) {
    this.ter = ter; this.wear = wear;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uN: { value: noise } },
      // aP: x, y, z, rumo; aN: inclinação x e z, tipo + fundura, sangue. Tipos: 0/1 bota, 2/3 pé descalço, 4 roda, 6 casco
      vertexShader: /* glsl */ `attribute vec4 aP,aN; varying vec2 vQ; varying vec4 vK;
        void main(){ float kind=floor(aN.z+.0005); vK=vec4(kind,fract(aN.z+.0005),aN.w,aP.x+aP.z); vec2 h=kind>5.5?vec2(.1,.11):kind>3.5?vec2(.06,.3):vec2(.085,.185); if(vK.y<.01){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vQ=position.xy*h; float c=cos(aP.w), s=sin(aP.w); vec2 q=vec2(c*vQ.x+s*vQ.y,-s*vQ.x+c*vQ.y); vec4 p=viewMatrix*vec4(aP.xyz+vec3(q.x,.022-(aN.x*q.x+aN.y*q.y),q.y),1.); vK.y*=1.-smoothstep(45.,95.,-p.z); p.xyz*=1.-.06/max(1.,length(p.xyz)); gl_Position=projectionMatrix*p; }`,
      fragmentShader: /* glsl */ `uniform sampler2D uN; varying vec2 vQ; varying vec4 vK;
        float el(vec2 p, vec2 c, vec2 r){ return (length((p-c)/r)-1.)*min(r.x,r.y); }
        float foot(vec2 p){ if(vK.x>5.5){ float r=length(p*vec2(1.06,.96)); return max(r-.072,-min(r-.047,p.y+.02)*.6-.004); } if(vK.x>3.5) return max(abs(p.x)-.042,abs(p.y)-.3); p.x*=mod(vK.x,2.)<.5?-1.:1.;
          if(vK.x<1.5) return min(el(p,vec2(-.004,.055),vec2(.05,.108)), el(p,vec2(0.,-.108),vec2(.039,.05)));
          float d=min(el(p,vec2(0.,.045),vec2(.049,.052)), el(p,vec2(0.,-.1),vec2(.034,.045))); d=min(d,el(p,vec2(.02,-.03),vec2(.022,.08)));
          for(int i=0;i<5;i++){ float k=float(i); d=min(d,length(p-vec2(-.038+k*.0185,.122-k*k*.0032))-(.0135-k*.0012)); } return d; }
        void main(){ float n=texture2D(uN,vQ*1.7+vK.w).g; float d=foot(vQ)+(n-.5)*.014, a=smoothstep(.006,-.006,d); float rim=smoothstep(.02,.004,foot(vQ+vec2(-.006,.008)))*(1.-a);
          vec3 earth=mix(vec3(.075,.052,.03),vec3(.16,.115,.07),n), c=mix(earth,vec3(.12,.006,.005),min(1.,vK.z*1.3)); float o=max(a*(.35+.5*vK.y+.4*vK.z)*(.75+.5*n), rim*.22*vK.y*(1.-vK.z)); if(a<rim*.3) c=vec3(.46,.37,.24);
          o=min(o,.92)*smoothstep(0.,.12,vK.y); if(o<.02) discard; gl_FragColor=vec4(c,o);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
  }
  /** O material das marcas, que só nascem com a batalha. */ get amostra() { return this.mat; }
  /** Marca um pé no chão. `kind`: 0 bota, 2 descalço, 4 roda; `blood` de 0 a 1. */
  add(x: number, z: number, face: number, kind: number, left: boolean, blood = 0) {
    const T = this.ter, i = T.idx(x, z), y = this.sala?.(x, z) ?? T.at(x, z); if (y < 0.03 || x < 1 || z < 1 || x > W - 1 || z > D - 1 || T.cov[i] > 0.7) return; this.wear.add(x, z, 0, kind === 4 ? 16 : 5); if (!this.on) return;
    const k = tileOf(x, z); let t = this.tiles[k]; if (!t) { t = this.tiles[k] = new Tile(k, ["aP", "aN"], 250, this.mat, T); t.mesh.renderOrder = 1; this.group.add(t.mesh); }
    const [nx, nz] = this.inclina(x, z), deep = Math.min(0.98, 0.42 + T.mud[i] * 0.4 + T.scar[i] * 0.3), v = [[x, y, z, face], [nx, nz, kind + (kind < 4 && !left ? 1 : 0) + deep, blood]]; this.total++;
    if (t.n < SLOTS) t.push(v); else { const s = this.next[k]++ % SLOTS; t.put(s, v); }
  }
  refit(near: Set<number>, tiles: Set<number>) {
    for (const k of tiles) { const t = this.tiles[k]; if (!t) continue; const P = t.at[0], N = t.at[1]; for (let i = 0; i < t.n; i++) { const x = P.getX(i), z = P.getZ(i), q = this.ter.idx(x, z); if (!near.has(q)) continue; const y = this.sala?.(x, z) ?? this.ter.at(x, z); if (y < 0.02 || Math.abs(y - P.getY(i)) > 0.14) N.setZ(i, Math.floor(N.getZ(i))); else { const [nx, nz] = this.inclina(x, z); P.setY(i, y); N.setX(i, nx); N.setY(i, nz); } t.touch(i); } }
  }
  flush(cam: THREE.Vector3) { for (let i = 0; i < TILES; i++) { const t = this.tiles[i]; if (!t) continue; t.flush(); const s = (t.mesh.geometry as THREE.InstancedBufferGeometry).boundingSphere!; t.mesh.visible = this.on && cam.distanceTo(s.center) < 115; } }
}

/** Ladrilhos do sangue: 40 m, para o campo manchado pedir poucas chamadas de desenho; `CHEIO` é só um teto de segurança, longe do que uma batalha longa alcança. */
const SL = 40, SX = Math.ceil(W / SL), SN = SX * Math.ceil(D / SL), CHEIO = 24000;
/** Sangue no chão: fica até o ladrilho encher, seca, e quem pisa espalha e leva na sola. */
export class Stains {
  /** O material das manchas, que só nascem com a batalha. */ get amostra() { return this.mat; }
  group = new THREE.Group(); n = 0; private tiles: (Tile | null)[] = new Array(SN).fill(null); private cell = new Map<number, number[]>(); private u: Record<string, THREE.IUniform>; private mat: THREE.ShaderMaterial; private ter: Terrain;
  constructor(ter: Terrain, noise: THREE.Texture) {
    this.ter = ter; this.u = { uT: { value: 0 }, uN: { value: noise } };
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: this.u,
      // aP: lugar e tamanho; aN: inclinação, semente, achatamento; aG: hora, tempo de crescer; aS: rumo do arrasto, quanto já foi pisado
      vertexShader: /* glsl */ `attribute vec4 aP,aN,aG,aS; uniform float uT; varying vec2 vQ; varying vec4 vS; varying vec2 vD;
        void main(){ float age=uT-aG.x; if(age<0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float s=aP.w*(aG.y>0.? .22+.78*(1.-exp(-age/aG.y)) : 1.), r=aN.z*6.28, w=aS.z; mat2 R=mat2(cos(r),-sin(r),sin(r),cos(r)); vec2 q=R*position.xy*s*vec2(1.,aN.w); vec2 dir=aS.xy;
          q+=dir*dot(q,dir)*w*1.1; q*=1.+.25*w; vQ=position.xy*(1.+.12*w); vD=dir*R; vS=vec4(aN.z,w,smoothstep(40.,260.,age),0.);
          vec3 p=aP.xyz+vec3(q.x,.035-(aN.x*q.x+aN.y*q.y),q.y); vec4 q4=viewMatrix*vec4(p,1.); q4.xyz*=1.-.06/max(1.,length(q4.xyz)); gl_Position=projectionMatrix*q4; }`,
      fragmentShader: /* glsl */ `uniform sampler2D uN; varying vec2 vQ; varying vec4 vS; varying vec2 vD;
        void main(){ float w=vS.y, n=texture2D(uN,vQ*.16+vS.x*9.).r*.6+texture2D(uN,vQ*.5+vS.x*5.).g*.4; vec2 k=vec2(dot(vQ,vD),dot(vQ,vec2(-vD.y,vD.x))); float st=texture2D(uN,vec2(k.x*.07,k.y*.75)+vS.x*3.).b;
          float d=length(vQ)+(n-.5)*1.15+(st-.5)*w*1.5, a=smoothstep(.84,.7-.25*w,d)*smoothstep(1.,.92,length(vQ)/(1.+.12*w)); a*=mix(1.,.28+.75*smoothstep(.3,.7,st),w); if(a<.02) discard;
          vec3 wet=mix(vec3(.06,.002,.002),vec3(.115,.003,.004),smoothstep(.2,.8,d)), dry=mix(vec3(.035,.006,.004),vec3(.07,.014,.008),smoothstep(.2,.8,d)), c=mix(wet,dry,vS.z); c=mix(c,vec3(.105,.04,.022),w*.55);
          gl_FragColor=vec4(c,a*.95);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
  }
  add(t: number, x: number, z: number, size: number, grow = 0, stretch = 1) {
    const T = this.ter, y = T.at(x, z); if (y < 0.02 || x < 1 || z < 1 || x > W - 1 || z > D - 1) return; const k = ((z / SL) | 0) * SX + ((x / SL) | 0); let q = this.tiles[k]; if (!q) { q = this.tiles[k] = new Tile(k, ["aP", "aN", "aG", "aS"], 64, this.mat, T, new THREE.Vector3(((k % SX) + 0.5) * SL, 0, (((k / SX) | 0) + 0.5) * SL), 33); q.mesh.renderOrder = 1; this.group.add(q.mesh); }
    const [nx, nz] = slope(T, x, z), a = Math.random() * 6.28, v = [[x, y, z, size], [nx, nz, Math.random(), stretch], [t, grow, 0, 0], [Math.sin(a), Math.cos(a), 0, 0]], c = T.idx(x, z); let L = this.cell.get(c); if (!L) this.cell.set(c, (L = []));
    if (L.length >= 48 && grow <= 0) { let b = L[0], w = -1; for (const e of L) { const i = e % M; if (e - i !== k * M) continue; if (q.at[3].getZ(i) > w && q.at[2].getY(i) <= 0) { w = q.at[3].getZ(i); b = e; } } if (w > 0) q.put(b % M, v); return; } // metro quadrado encharcado: a mancha mais gasta dá lugar à nova
    if (q.n >= CHEIO) { // ladrilho cheio: sai a mancha mais gasta e mais velha; as poças ficam por último
      const P = q.at[0], G = q.at[2].array, S = q.at[3].array; let b = 0, w = -1e9; for (let i = 0; i < q.n; i++) { const o = i * 4, e = S[o + 2] + (t - G[o]) * 1e-3 - (G[o + 1] > 0 ? 2 : 0); if (e > w) { w = e; b = i; } }
      const d = T.idx(P.getX(b), P.getZ(b)), V = this.cell.get(d), j = V ? V.indexOf(k * M + b) : -1; if (j >= 0) V!.splice(j, 1); q.put(b, v); L.push(k * M + b); return;
    }
    L.push(k * M + q.push(v)); this.n++;
  }
  /** Um pé em (x, z) andando para (dx, dz): espalha o que pisar e devolve quanto sangue levou na sola. */
  tread(t: number, x: number, z: number, dx: number, dz: number): number {
    let wet = 0; const cx = Math.round(x), cz = Math.round(z);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const L = this.cell.get((cz + b) * GW + cx + a); if (!L) continue; for (const e of L) { this.smear(this.tiles[(e / M) | 0]!, e % M, t, x, z, dx, dz, (v) => { wet = Math.max(wet, v); }); } }
    return wet;
  }
  private smear(q: Tile, i: number, t: number, x: number, z: number, dx: number, dz: number, got: (v: number) => void) {
    const P = q.at[0], S = q.at[3], age = t - q.at[2].getX(i), g = q.at[2].getY(i); if (age < 0) return; const s = P.getW(i) * (g > 0 ? 0.22 + 0.78 * (1 - Math.exp(-age / g)) : 1); if (Math.hypot(P.getX(i) - x, P.getZ(i) - z) > s * 0.8 + 0.06) return;
    const w = S.getZ(i), f = age < 150 ? 1 : 0.35; got(Math.min(1, s * 3.2) * f * (1 - 0.6 * w)); const nw = Math.min(1, w + (0.16 * f) / (1 + s * 3)), k = 0.35, mx = S.getX(i) * (1 - k) + dx * k, mz = S.getY(i) * (1 - k) + dz * k, l = Math.hypot(mx, mz) || 1; if (nw - w < 0.004) return; S.setXYZW(i, mx / l, mz / l, nw, 0); q.touch(i, 3);
  }
  refit(near: Set<number>) { for (const c of near) { const L = this.cell.get(c); if (!L) continue; for (const e of L) { const q = this.tiles[(e / M) | 0]!, i = e % M, X = q.at[0].getX(i), Z = q.at[0].getZ(i), [nx, nz] = slope(this.ter, X, Z), y = this.ter.at(X, Z); if (Math.abs(y - q.at[0].getY(i)) > 0.3) q.at[3].setZ(i, 1); q.at[0].setY(i, y); q.at[1].setX(i, nx); q.at[1].setY(i, nz); q.touch(i); } } }
  flush(t: number, cam: THREE.Vector3) { this.u.uT.value = t; for (const q of this.tiles) { if (!q) continue; q.flush(); q.mesh.visible = cam.distanceTo((q.mesh.geometry as THREE.InstancedBufferGeometry).boundingSphere!.center) < 320; } }
}
