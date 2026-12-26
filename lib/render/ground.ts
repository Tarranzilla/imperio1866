import { LOD } from "./detail";
import type { Comodo } from "../sim/comodo";
import { Relevo } from "./relevo";
import { Agua, REFLEXO } from "./agua";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { D, GD, GW, W, esteroZ, woodDensity, type Terrain } from "../sim/terrain";
import { clamp, fbm, noise as ruido, smooth, Rng } from "../sim/rng";
import type { Wear } from "./tracks";
import { forca } from "./incendio";
import { FD, FW } from "../sim/wild";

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

/** Miudezas do chão, 2,6 m por repetição: R palha e capim deitado, G torrões, B seixos, A gretas de barro seco. */
export function soloTex(n = 512) {
  const out = new Uint8Array(n * n * 4), r = new Rng(91), c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d", { willReadFrequently: true })!, pega = (ch: number) => { const d = g.getImageData(0, 0, n, n).data; for (let i = 0; i < n * n; i++) out[i * 4 + ch] = d[i * 4]; }, volta = (x: number, y: number, m: number, f: (x: number, y: number) => void) => { for (const a of [0, -n, n]) for (const b of [0, -n, n]) if (x + a > -m && x + a < n + m && y + b > -m && y + b < n + m) f(x + a, y + b); };
  g.fillStyle = "#565656"; g.fillRect(0, 0, n, n); g.lineCap = "round";
  for (let i = 0; i < 5200; i++) { const a = r.range(0, 6.283), l = r.range(9, 34), v = Math.round(clamp(60 + (i / 5200) * 90 + r.range(-55, 75), 0, 255)), k = r.range(-6, 6); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = r.range(0.8, 2.4); volta(r.range(0, n), r.range(0, n), 40, (x, y) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 - Math.sin(a) * k, y + Math.sin(a) * l * 0.5 + Math.cos(a) * k, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); } pega(0);
  g.fillStyle = "#000"; g.fillRect(0, 0, n, n); for (let i = 0; i < 300; i++) { const q = 1.6 + r.next() ** 3 * 9, e = r.range(0.65, 1), a = r.range(0, 3.14), v = Math.round(r.range(150, 255)); volta(r.range(0, n), r.range(0, n), 14, (x, y) => { const s = g.createRadialGradient(x - q * 0.25, y - q * 0.3, 0, x, y, q); s.addColorStop(0, `rgb(${v},${v},${v})`); s.addColorStop(0.8, `rgb(${(v * 0.7) | 0},0,0)`); s.addColorStop(1, "rgb(0,0,0)"); g.fillStyle = s; g.beginPath(); g.ellipse(x, y, q, q * e, a, 0, 6.3); g.fill(); }); } pega(2);
  // torrões e gretas: distância aos pontos mais próximos, em três tamanhos
  const cel = (m: number) => { const P = Float32Array.from({ length: m * m * 2 }, () => r.next()); return (x: number, y: number) => { const X = (x / n) * m, Y = (y / n) * m, xi = X | 0, yi = Y | 0; let a = 9, b = 9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const k = (((yi + q + m) % m) * m + ((xi + p + m) % m)) * 2, d = Math.hypot(xi + p + P[k] - X, yi + q + P[k + 1] - Y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; }; }, A = cel(9), B = cel(22), E = cel(52), F = cel(7);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [a] = A(x, y), [b] = B(x, y), [e] = E(x, y), [p, q] = F(x, y), i = (y * n + x) * 4; out[i + 1] = clamp((1 - a) * 0.42 + (1 - b) * 0.36 + (1 - e) * 0.3 - 0.06, 0, 1) * 255; out[i + 3] = smooth(0, 0.09, q - p) * 255; }
  const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

let mapa: THREE.DataTexture | null = null;
/** Manchas do campo: um desenho único do tamanho do mundo, sem ladrilho. R relva e palha, G touceiras secas, B areia, A regiões de cor. */
export function manchas(n = 640) {
  if (mapa) return mapa; const d = new Uint8Array(n * n * 4), e = 2040 / n, c = (v: number, k: number) => clamp((v - 0.5) * k + 0.5, 0, 1) * 255;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * e, z = j * e, u = x + (ruido(x / 47 + 9, z / 47) - 0.5) * 34, v = z + (ruido(x / 47, z / 47 + 31) - 0.5) * 34, o = (j * n + i) * 4; // as manchas são torcidas, para não sair tudo redondo
    d[o] = c(fbm(u / 58 + 3, v / 44 + 7, 4), 1.9); d[o + 1] = c(fbm(u / 17 + 80, v / 23 + 11, 3), 1.8); d[o + 2] = c(fbm(u / 34 + 150, v / 27 + 60, 4), 1.9); d[o + 3] = c(fbm(x / 170 + 21, z / 140 + 90, 3), 2.1);
  }
  mapa = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); mapa.magFilter = THREE.LinearFilter; mapa.minFilter = THREE.LinearMipmapLinearFilter; mapa.generateMipmaps = true; mapa.anisotropy = 4; mapa.needsUpdate = true; return mapa;
}
/** `n` é o mapa de `manchas()`. */
export const GRASS_GLSL = /* glsl */ `
vec2 mundo(vec2 w){ return (w+760.)/2040.; }
vec3 grassTint(vec2 w, sampler2D n){
  vec4 m = texture2D(n, mundo(w));
  vec3 c = mix(vec3(.125,.155,.05), vec3(.29,.265,.1), smoothstep(.2,.8,m.r+(m.a-.5)*.45));
  c *= mix(vec3(.86,1.04,.92), vec3(1.12,.97,.95), m.a);
  return mix(c, vec3(.38,.32,.15), smoothstep(.5,.95,m.g)*.5);
}`;
/** Textura embaralhada: cada trecho de uma malha de triângulos lê outro pedaço da figura, com outro giro e outro tamanho. Assim ela nunca se repete. */
const SOLTA = /* glsl */ `
vec3 sorte(vec2 c){ uvec2 q=uvec2(ivec2(c)+32768); uint h=q.x*374761393u+q.y*668265263u; h=(h^(h>>13u))*1274126177u; h^=h>>16u; return vec3(float(h&1023u),float((h>>10u)&1023u),float((h>>20u)&1023u))/1023.; }
vec4 peca(sampler2D t, vec2 uv, vec2 c, vec2 dx, vec2 dy){ vec3 r=sorte(c); float a=r.z*6.2832, k=.82+.4*fract(r.x*7.3+r.y*3.1); mat2 M=mat2(cos(a),sin(a),-sin(a),cos(a))*k; return textureGrad(t, M*uv+r.xy, M*dx, M*dy); }
vec4 solta(sampler2D t, vec2 uv, float n){
  vec2 s=mat2(1.,0.,-.57735,1.1547)*uv*n, b=floor(s), f=fract(s), dx=dFdx(uv), dy=dFdy(uv); float z=1.-f.x-f.y, q=step(z,0.);
  vec3 w=mix(vec3(z,f.y,f.x), vec3(-z,1.-f.y,1.-f.x), q); w*=w; w*=w; w/=w.x+w.y+w.z; vec4 o=vec4(0.); float p=0.;
  if(w.x>.03){ o+=w.x*peca(t,uv,b+q,dx,dy); p+=w.x; } if(w.y>.03){ o+=w.y*peca(t,uv,b+vec2(q,1.-q),dx,dy); p+=w.y; } if(w.z>.03){ o+=w.z*peca(t,uv,b+vec2(1.-q,q),dx,dy); p+=w.z; }
  return o/p; }`;

export class Ground {
  mesh: THREE.Mesh; group = new THREE.Group(); agua: Agua; private ter: Terrain; private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private spl: THREE.BufferAttribute;
  private wear: Wear; private cav: THREE.BufferAttribute; private relevo: Relevo; /** Fogo no chão, casa a casa: R chama agora, G brasa que esfria, B capim tostado pelo calor da vizinha, A quanto já queimou. */ calor: { value: THREE.Texture | null } = { value: null };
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
    g.setAttribute("position", this.pos); g.setAttribute("normal", this.nor); g.setAttribute("splat", this.spl); const ib = new THREE.BufferAttribute(idx, 1); g.setIndex(ib); this.cav = new THREE.BufferAttribute(new Float32Array(n), 1); g.setAttribute("cav", this.cav);
    for (let i = 0; i < n; i++) this.normal(i);
    const mat = groundMaterial(noise, wear.tex, this.calor);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.group.add(this.mesh);
    this.group.add(this.outskirts(mat)); this.relevo = new Relevo(ter, { spl: this.spl, cav: this.cav, idx: ib, group: this.group, mat });
    this.agua = new Agua(ter, noise); this.group.add(this.agua.mesh); this.group.traverse((o) => { if (o !== this.agua.mesh) o.layers.enable(REFLEXO); });
  }
  private normal(i: number) {
    const H = this.ter.H, x = i % GW, z = (i / GW) | 0, l = H[x ? i - 1 : i], r = H[x < W ? i + 1 : i], u = H[z ? i - GW : i], d = H[z < D ? i + GW : i];
    const nx = (l - r) / 2, nz = (u - d) / 2, L = Math.hypot(nx, 1, nz); this.nor.setXYZ(i, nx / L, 1 / L, nz / L); this.cav.setX(i, (l + r + u + d) / 4 - H[i]); // fundo de buraco: positivo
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
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("splat", new THREE.Float32BufferAttribute(s, 4)); g.setAttribute("cav", new THREE.Float32BufferAttribute(new Float32Array(p.length / 3), 1)); g.setIndex(id); g.computeVertexNormals();
    const gn = g.attributes.normal; for (let i = 0; i < p.length / 3; i++) { const x = p[i * 3], z = p[i * 3 + 2]; if (x >= 0 && x <= W && z >= 0 && z <= D) { const b = z * GW + x; gn.setXYZ(i, this.nor.getX(b), this.nor.getY(b), this.nor.getZ(b)); } } // mesma luz dos dois lados da emenda
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  }
  private lume: Uint8Array | null = null; private bra = new Map<number, number>(); private lumeT = 0;
  /** Leva o fogo do capim para o chão e para os tufos. `parte`: quanto da queima da casa já passou. A borda queimada anda porque a vizinha de trás já está em 1 quando a da frente ainda cresce. */
  fogo(w: { burning: number[]; fresh: number[]; heat: Float32Array; ash: Uint8Array; fuel: Float32Array; seca(i: number): number }, dt: number, parte: (i: number) => number) {
    for (const i of w.fresh) this.bra.set(i, 1); if (!w.burning.length && !this.bra.size) return; if ((this.lumeT += dt) < 0.25) return; const e = this.lumeT; this.lumeT = 0;
    if (!this.lume) { this.lume = new Uint8Array(FW * FD * 4); const t = new THREE.DataTexture(this.lume, FW, FD); t.magFilter = t.minFilter = THREE.LinearFilter; this.calor.value = t; }
    const L = this.lume; for (const i of w.burning) { const k = parte(i), o = i * 4, X = i % FW, Z = (i / FW) | 0; L[o] = forca(k) * 255; L[o + 1] = Math.min(255 * smooth(0.1, 0.6, k), L[o + 1] + e * 70); L[o + 3] = Math.max(L[o + 3], Math.min(255, k * 330)); if (k < 0.08 || k > 0.8) continue;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = X + a, z = Z + b, j = z * FW + x; if ((a || b) && x >= 0 && z >= 0 && x < FW && z < FD && !w.ash[j] && w.fuel[j] > 0.04) L[j * 4 + 2] = Math.max(L[j * 4 + 2], 215 * w.seca(j)); /* seca na medida do calor que já recebeu */ } } for (const [i, v] of this.bra) { const n = v - e / 32; L[i * 4 + 3] = 255; L[i * 4] = Math.max(0, L[i * 4] - e * 200); L[i * 4 + 1] = Math.max(0, n) * 255; if (n <= 0) { L[i * 4] = 0; this.bra.delete(i); } else this.bra.set(i, n); } this.calor.value!.needsUpdate = true;
  }
  get finos() { return this.relevo.count; }
  /** Sobe quando o chão que se vê muda. */ get vez() { return this.relevo.vez; }
  /** Altura do chão que se vê, para quem se deita nele. */ altura(x: number, z: number) { return this.relevo.altura(x, z); }
  /** Quem diz quais cômodos existem. */ set comodos(f: () => Comodo[]) { this.relevo.comodos = f; }
  /** Fica num cômodo cavado, ou colado nele: ali vale o chão que se vê, e não o da simulação. */ sala(x: number, z: number) { return this.relevo.sala(x, z); }
  /** `chao` falso: a terra mexida espera, para juntar várias pás numa vez só. */
  update(t: number, dt: number, fx: number, fz: number, chao = true) {
    if (chao) this.muda(); this.relevo.update(dt, fx, fz, chao);
    this.agua.update(t, dt);
  }
  private muda() {
    const D0 = this.ter.dirty; if (!D0.length) return; const q = new Set(D0); D0.length = 0; for (const i of q) { this.relevo.mudou(i); this.agua.mudou(i); }
    const near = new Set<number>(), lin = new Map<number, [number, number]>(); // de cada linha da grade, só o trecho mexido vai para a placa
    for (const i of q) { this.pos.setY(i, this.ter.H[i]); this.spl.setZ(i, Math.min(1, Math.max(Math.abs(this.ter.dig[i]) * 2.5, this.ter.scar[i]))); this.wear.soil(this.ter, i); for (const j of [i, i - 1, i + 1, i - GW, i + GW]) near.add(j); }
    for (const i of near) if (i >= 0 && i < GW * GD) { this.normal(i); const z = (i / GW) | 0, l = lin.get(z); if (!l) lin.set(z, [i, i]); else if (i < l[0]) l[0] = i; else if (i > l[1]) l[1] = i; }
    for (const a of [this.pos, this.nor, this.spl, this.cav]) { for (const [lo, hi] of lin.values()) a.addUpdateRange(lo * a.itemSize, (hi - lo + 1) * a.itemSize); a.needsUpdate = true; } // o Three esvazia as faixas depois do envio
  }
}

function groundMaterial(noise: THREE.Texture, wear: THREE.Texture, calor: { value: THREE.Texture | null }) {
  const solo = soloTex();
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uN = { value: noise }; s.uniforms.uW = { value: wear }; s.uniforms.uD = { value: solo }; s.uniforms.uQ = calor; s.uniforms.uM = { value: manchas() };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 splat; attribute float cav; varying vec4 vS; varying vec3 vW; varying float vC;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvS=splat; vW=position; vC=cav; if(normal.y<.35) vW.xz-=normalize(normal.xz)*position.y;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform sampler2D uN, uW, uD, uQ, uM; varying vec4 vS; varying vec3 vW; varying float vC;${GRASS_GLSL}${SOLTA}`)
      .replace("#include <map_fragment>", /* glsl */ `
        vec2 w = vW.xz; mat2 R1 = mat2(.82,.57,-.57,.82), R2 = mat2(.34,-.94,.94,.34);
        vec4 mF = texture2D(uM, mundo(w)), mG = texture2D(uM, 1.-mundo(w).yx); mF = vec4(mG.g*.5+mG.r*.5, mG.b, mF.b, mF.a);
        vec4 f0 = ${LOD.hi ? "solta(uN, w*.093, 2.)" : "texture2D(uN, R1*w*.093+mG.rg*.3)"}, f = mix(f0, vec4(mG.g, mG.a, mG.b, mG.r), .25), g2 = ${LOD.hi ? "solta(uN, w*.61, 1.5)" : "texture2D(uN, R2*w*.61+mG.rg*.9)"};
        f = clamp((f-.5)*1.45+.5, 0., 1.);
        vec4 dt = solta(uD, w*.385, 2.2);
        float terra = 0.; // quanto do chão está sem relva
        vec3 col = grassTint(w, uM) * (.5 + .7*f.r + .3*g2.b) * (.62 + .8*dt.r);
        // baixadas verdes, altos de palha: o relevo se lê de cima
        col *= mix(vec3(.72,.86,.66), vec3(1.22,1.12,1.02), smoothstep(.6, 5.5, vW.y));
        vec3 sand = vec3(.43,.335,.205)*(.72+.5*f.g);
        sand *= .72+.55*dt.g; float ka = smoothstep(.64,.82, mF.b*.7 + f.g*.3 + (dt.g-.5)*.16) * .7; col = mix(col, sand, ka); terra = max(terra, ka);
        col = mix(col, vec3(.105,.085,.045)*(.55+.9*g2.r), smoothstep(.15,.7, vS.y + (mF.r-.5)*.35 + (dt.r-.4)*.25)); // folhiço da mata
        float kc = smoothstep(.22,.85, vS.w + (mF.g-.5)*.4*step(.01,vS.w) + (f.r-.5)*.35*step(.01,vS.w)); col = mix(col, sand*.9, kc); terra = max(terra, kc);
        float km = smoothstep(.25,.8, vS.x + (f.r-.5)*.35 + (dt.g-.5)*.25); vec3 barro = vec3(.135,.105,.065)*(.6+.8*f.b)*(.65+.6*dt.g); barro *= mix(1., .45+.55*dt.a, smoothstep(.25,.7,vW.y)*.8); col = mix(col, barro, km); terra = max(terra, km); // longe da água, o barro greta
        // terra aberta: camada escura em cima, subsolo avermelhado, argila clara no fundo
        float kz = smoothstep(.1,.6, vS.z + (g2.b-.5)*.3 + (dt.g-.5)*.4*step(.02,vS.z)); vec3 aberta = mix(vec3(.265,.165,.095), vec3(.36,.26,.17), smoothstep(.0,.12,vC + (g2.r-.5)*.12)); aberta = mix(aberta, vec3(.15,.1,.06), smoothstep(-.01,-.07,vC)*.7);
        aberta *= (.42+1.05*dt.g)*(.75+.5*g2.g); aberta = mix(aberta, vec3(.4,.35,.28)*(.6+.6*dt.b), smoothstep(.42,.7,dt.b)*.4); col = mix(col, aberta, kz); terra = max(terra, kz);
        float queima = 0.; vec4 qf = vec4(0.); vec2 wuv = w/vec2(520.,400.); if(wuv.x>0.&&wuv.y>0.&&wuv.x<1.&&wuv.y<1.){ vec4 wr=texture2D(uW,wuv); qf=texture2D(uQ,wuv); col=mix(col, col*vec3(1.35,1.02,.6)+vec3(.05,.03,0.), qf.b*(1.-terra)*.8);
          float tr=smoothstep(.1,.85,wr.r+(f.g-.5)*.25*step(.02,wr.r)); col=mix(col, mix(vec3(.25,.18,.105),vec3(.12,.09,.055),clamp(vS.x*1.4,0.,1.))*(.6+.7*g2.r)*(.6+.8*dt.g), tr*.72); terra = max(terra, tr*.8);
          float bu=max(smoothstep(.12,.55,wr.g+(f.r-.5)*.5*step(.02,wr.g)+(g2.b-.5)*.2*step(.02,wr.g)), smoothstep(.42,.6,qf.a+(f.r-.5)*.55+(g2.b-.5)*.3)*step(.02,qf.a)); col=mix(col, mix(vec3(.02,.017,.015),vec3(.085,.08,.075),smoothstep(.4,.85,f.b*.75+mF.r*.25))*(.8+.4*g2.g)*(.55+.9*dt.r), bu*.92); queima = bu;
          col*=1.-.75*smoothstep(.05,.8,wr.a+(g2.r-.5)*.3*step(.02,wr.a)); }
        col *= mix(1., .45, smoothstep(0., -.9, vW.y - .05) * step(.2, vS.x)) ;
        col *= 1. - clamp(vC*2.4, 0., .5)*step(.02,vS.z) + clamp(-vC*1.4, 0., .22);
        float molhado = smoothstep(.34, .03, vW.y + (f.r-.5)*.12) * max(terra, .35); col *= mix(1., .5, molhado); // faixa úmida junto da água
        diffuseColor.rgb = col;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(mix(roughness, .45, smoothstep(.5,1.,vS.x)*.8), .66, molhado);")
      .replace("#include <emissivemap_fragment>", LUME)
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        { // relevo miúdo: palha, torrões e seixos pegam a luz
          float dist = length(vViewPosition), alt = mix(dt.r*.005, dt.g*.055 + dt.b*.014, terra)*smoothstep(75.,20.,dist) + f0.r*.27*smoothstep(320.,120.,dist); vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1); vec2 dh=vec2(dFdx(alt),dFdy(alt)); normal=normalize(abs(det)*normal - sign(det)*(dh.x*r1+dh.y*r2)); }`);
  };
  m.shadowSide = THREE.BackSide; // o chão faz sombra só com as encostas viradas para longe do sol: assim nunca mancha a si mesmo
  m.customProgramCacheKey = () => "chao" + LOD.hi; return m;
}
/** Brasas do capim que acabou de arder, e o clarão da chama no chão. */
const LUME = /* glsl */ `#include <emissivemap_fragment>
        { { vec4 q=qf; if(q.r+q.g>.01){ float beira=qf.a+(f.r-.5)*.55+(g2.b-.5)*.3; beira=smoothstep(.36,.46,beira)*smoothstep(.62,.5,beira); totalEmissiveRadiance+=vec3(2.6,.62,.06)*beira*q.r*(.35+.9*dt.r); /* a linha de fogo rente ao chão */ float gr=smoothstep(.66,.95,dt.r*.6+g2.g*.38+f0.g*.22+q.g*.12-.08); totalEmissiveRadiance += vec3(1.7,.3,.03)*gr*q.g*q.g*(1.-q.r) + vec3(.22,.05,.006)*q.r*(.3+dt.r); } } }`;

const paint = (g: THREE.BufferGeometry, c: number, j = 0) => {
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = 1 + (Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1 - 0.5) * j; a[i * 3] = col.r * k; a[i * 3 + 1] = col.g * k; a[i * 3 + 2] = col.b * k; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g;
};
export { paint, mergeGeometries };
