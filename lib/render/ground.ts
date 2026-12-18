import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Sky } from "three/addons/objects/Sky.js";
import { D, GD, GW, W, esteroZ, woodDensity, type Terrain } from "../sim/terrain";
import { clamp, fbm, smooth, Rng } from "../sim/rng";
import type { Wear } from "./tracks";

/** Terra batida do acampamento: mancha irregular, gasta no meio e rala nas bordas. Some antes do limite do mapa. */
function camp(x: number, z: number) {
  const d = Math.hypot((x - 255) / 128, (z - 358) / 31) + (fbm(x / 34 + 9, z / 34 + 4, 3) - 0.5) * 1.1 + (fbm(x / 9 + 70, z / 9 + 20, 2) - 0.5) * 0.45;
  return smooth(1.15, 0.3, d) * smooth(397, 378, z);
}

/** Ruído RGBA que se repete sem emenda; alimenta chão, relva e água. */
export function noiseTexture(n = 256) {
  const d = new Uint8Array(n * n * 4), r = new Rng(7);
  for (let c = 0; c < 4; c++) {
    const acc = new Float32Array(n * n); let amp = 1, tot = 0;
    for (let per = c === 3 ? 16 : 4; per <= 128; per *= 2) {
      const g = Float32Array.from({ length: per * per }, () => r.next()), k = per / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const X = x * k, Y = y * k, xi = X | 0, yi = Y | 0, u = smooth(0, 1, X - xi), v = smooth(0, 1, Y - yi), a = (xi + 1) % per, b = (yi + 1) % per;
        acc[y * n + x] += amp * ((g[yi * per + xi] * (1 - u) + g[yi * per + a] * u) * (1 - v) + (g[b * per + xi] * (1 - u) + g[b * per + a] * u) * v);
      }
      tot += amp; amp *= 0.55;
    }
    for (let i = 0; i < n * n; i++) d[i * 4 + c] = clamp((acc[i] / tot - 0.5) * 1.9 + 0.5, 0, 1) * 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export const GRASS_GLSL = /* glsl */ `
vec3 grassTint(vec2 w, sampler2D n){
  float a = texture2D(n, vec2(.8*w.x-.6*w.y,.6*w.x+.8*w.y)*.0041).r, b = texture2D(n, vec2(.3*w.x+.95*w.y,-.95*w.x+.3*w.y)*.013).g;
  vec3 c = mix(vec3(.125,.155,.05), vec3(.29,.265,.1), smoothstep(.25,.75,a));
  return mix(c, vec3(.38,.32,.15), smoothstep(.5,.9,b)*.5);
}`;

export class Ground {
  mesh: THREE.Mesh; group = new THREE.Group(); water: THREE.Mesh; private ter: Terrain; private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private spl: THREE.BufferAttribute;
  private waterN: THREE.Texture;
  private wear: Wear;
  constructor(ter: Terrain, noise: THREE.Texture, wear: Wear) {
    this.ter = ter; this.wear = wear;
    const n = GW * GD, p = new Float32Array(n * 3), nr = new Float32Array(n * 3), sp = new Float32Array(n * 4), idx = new Uint32Array(W * D * 6);
    for (let z = 0; z < GD; z++) for (let x = 0; x < GW; x++) {
      const i = z * GW + x; p[i * 3] = x; p[i * 3 + 1] = ter.H[i]; p[i * 3 + 2] = z;
      sp[i * 4] = ter.mud[i]; sp[i * 4 + 1] = woodDensity(x, z); sp[i * 4 + 2] = Math.min(1, Math.abs(ter.dig[i]) * 2.5);
      sp[i * 4 + 3] = camp(x, z) * 0.85;
    }
    for (let z = 0, k = 0; z < D; z++) for (let x = 0; x < W; x++) { const i = z * GW + x; idx[k++] = i; idx[k++] = i + GW; idx[k++] = i + 1; idx[k++] = i + 1; idx[k++] = i + GW; idx[k++] = i + GW + 1; }
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(p, 3); this.nor = new THREE.BufferAttribute(nr, 3); this.spl = new THREE.BufferAttribute(sp, 4);
    g.setAttribute("position", this.pos); g.setAttribute("normal", this.nor); g.setAttribute("splat", this.spl); g.setIndex(new THREE.BufferAttribute(idx, 1));
    for (let i = 0; i < n; i++) this.normal(i);
    const mat = groundMaterial(noise, wear.tex);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.receiveShadow = true; this.group.add(this.mesh);
    this.group.add(this.outskirts(mat));

    this.waterN = noise.clone(); this.waterN.needsUpdate = true; this.waterN.repeat.set(160, 160);
    const wm = new THREE.MeshStandardMaterial({ color: 0x3d4327, roughness: 0.16, metalness: 0.1, transparent: true, opacity: 0.86, bumpMap: this.waterN, bumpScale: 0.6 });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), wm); this.water.rotation.x = -Math.PI / 2; this.water.position.set(W / 2, -0.02, D / 2); this.water.receiveShadow = true;
    this.group.add(this.water);
  }
  private normal(i: number) {
    const H = this.ter.H, x = i % GW, z = (i / GW) | 0, l = H[x ? i - 1 : i], r = H[x < W ? i + 1 : i], u = H[z ? i - GW : i], d = H[z < D ? i + GW : i];
    const nx = (l - r) / 2, nz = (u - d) / 2, L = Math.hypot(nx, 1, nz); this.nor.setXYZ(i, nx / L, 1 / L, nz / L);
  }
  private outskirts(mat: THREE.Material) {
    const xs: number[] = [], zs: number[] = []; const line = (a: number[], N: number) => { for (let v = -760; v < 0; v += 40) a.push(v); for (const v of [-24, -12, -4]) a.push(v); for (let v = 0; v <= N; v += 2) a.push(v); for (const v of [4, 12, 24]) a.push(N + v); for (let v = N + 40; v <= N + 760; v += 40) a.push(v); };
    const steps = [-30, -36, -50, -60, -70, -90, -100, -110, -130, -140, -150, -170, -180, -190, -210, -220, -230, -250, -260, -270, -290, -310, -330, -350]; // passo curto onde o rio serpenteia
    line(xs, W); line(zs, D); for (const v of steps) xs.push(v, W - v); xs.sort((a, b) => a - b);
    const p: number[] = [], s: number[] = [], id: number[] = [];
    for (const z of zs) for (const x of xs) {
      const cx = clamp(x, 0, W), cz = clamp(z, 0, D), out = Math.hypot(x - cx, z - cz), h = this.ter.at(cx, cz), k = smooth(0, 260, out), side = Math.max(0, -x, x - W); let y = h * (1 - k) + (1.2 + (fbm(x / 130 + 50, z / 130 + 50, 3) - 0.42) * 7) * k;
      if (side > 0 && cz === z) { const ed = Math.abs(z - esteroZ(x)) + (fbm(x / 12, z / 12, 2) - 0.5) * 9 * smooth(60, 0, side), wet = smooth(26, 10, ed), dry = y < 0.9 ? y + (1.1 - y) * smooth(8, 60, side) * smooth(16, 34, ed) : y; y = dry + (-1.15 - dry) * wet * smooth(0, 10, side); } // o estero continua para os dois lados, até sumir no horizonte
      p.push(x, y, z);
      const bi = Math.round(cz) * GW + Math.round(cx), q = smooth(0, 30, out); // começa idêntico à borda do campo e só depois muda
      s.push(this.ter.mud[bi] * (1 - q) + smooth(0.75, 0.1, y) * q, woodDensity(cx, cz) * (1 - q) + smooth(60, 160, out) * 0.7, 0, 0);
    }
    const Q = xs.length;
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < Q - 1; i++) { if (xs[i] >= 0 && xs[i + 1] <= W && zs[j] >= 0 && zs[j + 1] <= D) continue; const a = j * Q + i; id.push(a, a + Q, a + 1, a + 1, a + Q, a + Q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("splat", new THREE.Float32BufferAttribute(s, 4)); g.setIndex(id); g.computeVertexNormals();
    const gn = g.attributes.normal; for (let i = 0; i < p.length / 3; i++) { const x = p[i * 3], z = p[i * 3 + 2]; if (x >= 0 && x <= W && z >= 0 && z <= D) { const b = z * GW + x; gn.setXYZ(i, this.nor.getX(b), this.nor.getY(b), this.nor.getZ(b)); } } // mesma luz dos dois lados da emenda
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }
  update(t: number) {
    this.waterN.offset.set(t * 0.012, t * 0.007);
    const q = this.ter.dirty; if (!q.length) return;
    const near = new Set<number>(); let lo = 1e9, hi = 0;
    for (const i of q) { this.pos.setY(i, this.ter.H[i]); this.spl.setZ(i, Math.min(1, Math.max(Math.abs(this.ter.dig[i]) * 2.5, this.ter.scar[i]))); this.wear.soil(this.ter, i); for (const j of [i, i - 1, i + 1, i - GW, i + GW]) near.add(j); lo = Math.min(lo, i); hi = Math.max(hi, i); }
    for (const i of near) if (i >= 0 && i < GW * GD) this.normal(i);
    q.length = 0; lo = Math.max(0, lo - GW); hi = Math.min(GW * GD - 1, hi + GW);
    for (const a of [this.pos, this.nor, this.spl]) { a.clearUpdateRanges(); a.addUpdateRange(lo * a.itemSize, (hi - lo + 1) * a.itemSize); a.needsUpdate = true; }
  }
}

function groundMaterial(noise: THREE.Texture, wear: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uN = { value: noise }; s.uniforms.uW = { value: wear };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 splat; varying vec4 vS; varying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvS=splat; vW=position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform sampler2D uN, uW; varying vec4 vS; varying vec3 vW;${GRASS_GLSL}`)
      .replace("#include <map_fragment>", /* glsl */ `
        vec2 w = vW.xz; mat2 R1 = mat2(.82,.57,-.57,.82), R2 = mat2(.34,-.94,.94,.34);
        vec4 f = mix(texture2D(uN, R1*w*.093), texture2D(uN, R2*w*.041), .42), mF = mix(texture2D(uN, R2*w*.019), texture2D(uN, R1*w*.0071), .5), g2 = texture2D(uN, R2*w*.61);
        f = clamp((f-.5)*1.45+.5, 0., 1.);
        vec3 col = grassTint(w, uN) * (.5 + .7*f.r + .3*g2.b);
        // baixadas verdes, altos de palha: o relevo se lê de cima
        col *= mix(vec3(.72,.86,.66), vec3(1.22,1.12,1.02), smoothstep(.6, 5.5, vW.y));
        vec3 sand = vec3(.43,.335,.205)*(.72+.5*f.g);
        col = mix(col, sand, smoothstep(.6,.78, mF.b*.7 + f.g*.3) * .7);
        col = mix(col, vec3(.105,.085,.045)*(.55+.9*g2.r), smoothstep(.15,.7, vS.y + (mF.r-.5)*.35));
        col = mix(col, sand*.9, smoothstep(.22,.85, vS.w + (mF.g-.5)*.4*step(.01,vS.w) + (f.r-.5)*.35*step(.01,vS.w)));
        col = mix(col, vec3(.135,.105,.065)*(.6+.8*f.b), smoothstep(.25,.8, vS.x + (f.r-.5)*.35));
        col = mix(col, vec3(.265,.165,.095)*(.55+.9*g2.g), smoothstep(.1,.6, vS.z + (g2.b-.5)*.3));
        vec2 wuv = w/vec2(520.,400.); if(wuv.x>0.&&wuv.y>0.&&wuv.x<1.&&wuv.y<1.){ vec4 wr=texture2D(uW,wuv);
          float tr=smoothstep(.1,.85,wr.r+(f.g-.5)*.25*step(.02,wr.r)); col=mix(col, mix(vec3(.25,.18,.105),vec3(.12,.09,.055),clamp(vS.x*1.4,0.,1.))*(.6+.7*g2.r), tr*.72);
          float bu=smoothstep(.12,.55,wr.g+(f.r-.5)*.5*step(.02,wr.g)+(g2.b-.5)*.2*step(.02,wr.g)); col=mix(col, mix(vec3(.02,.017,.015),vec3(.085,.08,.075),smoothstep(.4,.85,f.b*.75+mF.r*.25))*(.8+.4*g2.g), bu*.92);
          col*=1.-.75*smoothstep(.05,.8,wr.a+(g2.r-.5)*.3*step(.02,wr.a)); }
        col *= mix(1., .45, smoothstep(0., -.9, vW.y - .05) * step(.2, vS.x)) ;
        diffuseColor.rgb = col;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, .45, smoothstep(.5,1.,vS.x)*.8);")
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        { vec2 q=vec2(.82*vW.x-.57*vW.z,.57*vW.x+.82*vW.z)*.093; float h0=texture2D(uN,q).r, hx=texture2D(uN,q+vec2(.82,.57)*.03).r, hz=texture2D(uN,q+vec2(-.57,.82)*.03).r;
          normal = normalize(normal + (viewMatrix*vec4(h0-hx,0.,h0-hz,0.)).xyz*.85); }`);
  };
  return m;
}

export function makeSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer, sun: THREE.Vector3) {
  const sky = new Sky(); sky.scale.setScalar(4000); sky.userData.solid = true; // não grava profundidade, mas vai no passe dos sólidos
  // o disco do sol passa de 100 na luz linear: no nível alto o brilho o espalhava pela tela toda. Limitado, continua o mais claro do céu.
  sky.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <tonemapping_fragment>", "gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(2.4));\n#include <tonemapping_fragment>"); };
  const u = sky.material.uniforms; u.turbidity.value = 5.5; u.rayleigh.value = 1.3; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82; u.sunPosition.value.copy(sun);
  const env = new THREE.Scene(); env.add(sky);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0, 1, 5000).texture; scene.environmentIntensity = 0.1;
  scene.add(sky); pm.dispose(); return sky;
}

const paint = (g: THREE.BufferGeometry, c: number, j = 0) => {
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = 1 + (Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1 - 0.5) * j; a[i * 3] = col.r * k; a[i * 3 + 1] = col.g * k; a[i * 3 + 2] = col.b * k; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g;
};
export { paint, mergeGeometries };
