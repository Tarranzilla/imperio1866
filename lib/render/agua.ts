// Água do estero, das sangas e das crateras: fundura lida do terreno, correnteza, margem, anéis de quem cai ou anda nela
// e, no gráfico alto, o reflexo das árvores e do céu.
import * as THREE from "three";
import { D, GD, GW, W, esteroZ, type Terrain } from "../sim/terrain";
import { LOD } from "./detail";

const ANEIS = 14, NIVEL = -0.02;
/** Camada do que aparece refletido: chão, árvores, céu e as luzes. */
export const REFLEXO = 4;
export class Agua {
  mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; private ter: Terrain; private alt: THREE.DataTexture; private H: Uint16Array; private suja = 0; private n = 0; private t = 0; private passo = 0;
  private u = { uH: { value: null as THREE.Texture | null }, uN: { value: null as THREE.Texture | null }, uT: { value: 0 }, uO: { value: Array.from({ length: ANEIS }, () => new THREE.Vector4(0, 0, -99, 0)) }, uR: { value: null as THREE.Texture | null }, uRM: { value: new THREE.Matrix4() }, uRon: { value: 0 } };
  private rt: THREE.WebGLRenderTarget | null = null; private vc = new THREE.PerspectiveCamera(); private rio: THREE.Vector3[] = []; private antes = new Float64Array(20); private pulou = 0;
  constructor(ter: Terrain, noise: THREE.Texture) {
    this.ter = ter; this.H = new Uint16Array(GW * GD); this.alt = new THREE.DataTexture(this.H, GW, GD, THREE.RedFormat, THREE.HalfFloatType); this.alt.minFilter = this.alt.magFilter = THREE.LinearFilter; for (let i = 0; i < this.H.length; i++) this.H[i] = THREE.DataUtils.toHalfFloat(ter.H[i]); this.alt.needsUpdate = true; this.u.uH.value = this.alt; this.u.uN.value = noise;
    for (let x = -160; x <= W + 160; x += 14) this.rio.push(new THREE.Vector3(x, NIVEL, esteroZ(x)));
    const m = (this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, transparent: true }));
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; uniform sampler2D uH,uN,uR; uniform float uT,uRon; uniform mat4 uRM; uniform vec4 uO[${ANEIS}];`)
        .replace("#include <map_fragment>", /* glsl */ `
          vec2 w=vW.xz, hv=(w+.5)/vec2(${GW}.,${GD}.); float fora=step(.5,max(abs(hv.x-.5),abs(hv.y-.5))), fundo=mix(vW.y-texture2D(uH,hv).r,.75,fora);
          vec4 a1=texture2D(uN,w*.052+vec2(.011,-.004)*uT), a2=texture2D(uN,mat2(.8,.6,-.6,.8)*w*.121+vec2(-.013,.019)*uT), a3=texture2D(uN,mat2(.6,-.8,.8,.6)*w*.37+vec2(.031,.017)*uT);
          float longe=length(vViewPosition), calma=smoothstep(.0,.35,fundo); vec2 incl=((a1.rg-.5)*.16+(a2.gb-.5)*.15+(a3.rb-.5)*.11*smoothstep(90.,10.,longe))*(.35+.65*calma);
          for(int i=0;i<${ANEIS};i++){ vec4 o=uO[i]; float id=uT-o.z; if(id<0.||id>5.) continue; vec2 q=w-o.xy; float d=length(q)+1e-3, r=id*(1.1+.5*o.w), l=.1+id*.11, f=(d-r)/l; incl+=q/d*sin(clamp(f*2.6,-6.28,6.28))*exp(-f*f*.7)*exp(-id*1.1)*o.w*.55; }
          vec3 cor=mix(vec3(.17,.135,.07),vec3(.028,.042,.03),smoothstep(.05,.95,fundo));
          float lodo=smoothstep(.56,.72,a1.b*.6+texture2D(uN,w*.021).g*.4)*smoothstep(.05,.2,fundo)*smoothstep(.95,.45,fundo); cor=mix(cor,vec3(.075,.08,.03)*(.6+.8*a3.g),lodo*.6); // limo parado perto da margem
          float borda=fundo+(a2.r-.5)*.05+sin(uT*.9+w.x*.7+w.y*.5)*.008, espuma=smoothstep(.055,.012,borda)*smoothstep(-.01,.008,borda)*(.35+.65*smoothstep(.4,.65,a3.g)); cor=mix(cor,vec3(.5,.46,.36),espuma*.3);
          float veu=max(mix(.3,.95,smoothstep(.0,.55,fundo)),lodo*.9); diffuseColor=vec4(cor,veu*smoothstep(-.03,.015,fundo));`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.07,.2,smoothstep(20.,160.,length(vViewPosition)))+lodo*.4;")
        .replace("#include <normal_fragment_maps>", "normal=normalize((viewMatrix*vec4(-incl.x,1.,-incl.y,0.)).xyz);")
        .replace("#include <opaque_fragment>", /* glsl */ `
          { float F=.02+.98*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),5.); F*=1.-lodo*.7;
            if(uRon>.5){ vec4 p=uRM*vec4(vW,1.); vec2 q=p.xy/p.w+incl*vec2(.16,.28)*smoothstep(0.,14.,longe); outgoingLight+=texture2D(uR,clamp(q,.002,.998)).rgb*F*.95-reflectedLight.indirectSpecular; }
            diffuseColor.a=max(diffuseColor.a,F*smoothstep(-.02,.03,fundo)); }
          #include <opaque_fragment>`);
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), m); this.mesh.position.set(W / 2, NIVEL, D / 2); this.mesh.receiveShadow = true;
  }
  /** O ponto `i` da grade mudou de altura. */
  mudou(i: number) { this.H[i] = THREE.DataUtils.toHalfFloat(this.ter.H[i]); if (!this.suja) this.suja = 0.3; }
  /** Anel na água; `f` de 0,2 (um passo) a 3 (uma granada). */
  anel(x: number, z: number, f: number) { if (this.ter.at(x, z) > -0.03) return; this.u.uO.value[this.n++ % ANEIS].set(x, z, this.t, f); }
  update(t: number, dt: number) { this.t = this.u.uT.value = t; if (this.suja && (this.suja -= dt) <= 0) { this.suja = 0; this.alt.needsUpdate = true; } }
  /** Quem anda dentro d'água deixa anéis. */
  passos(dt: number, L: { x: number; z: number; px: number; pz: number; st: string }[], fx: number, fz: number) { if ((this.passo -= dt) > 0) return; this.passo = 0.16; const P = L.filter((s) => s.st === "ok" && Math.abs(s.x - fx) < 45 && Math.abs(s.z - fz) < 45 && (s.x !== s.px || s.z !== s.pz) && this.ter.at(s.x, s.z) < -0.08); if (P.length) { const s = P[(Math.random() * P.length) | 0]; this.anel(s.x, s.z, 0.35); } }
  /** Desenha o que a água reflete, em meia resolução. Só no alto, e só com o rio à vista. */
  reflete(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    if (!LOD.top) { this.u.uRon.value = 0; if (this.rt) { this.rt.dispose(); this.rt = null; this.u.uR.value = null; } return; }
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), S = new THREE.Sphere(undefined, 16), on = p.y > 0.05 && this.rio.some((v) => v.distanceTo(p) < 260 && fr.intersectsSphere((S.center.copy(v), S)));
    const ia = this.u.uRon.value === 1; this.u.uRon.value = on ? 1 : 0; if (!on) return; const z = r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, z.x >> 1), h = Math.max(2, z.y >> 1);
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h); this.u.uR.value = this.rt.texture;
    // câmera quase parada: o reflexo do quadro anterior serve, junto com a matriz dele; refeito em quadros alternados, ou a cada três com ela imóvel
    const A = this.antes, C = cam.matrixWorld.elements, J = cam.projectionMatrix.elements; let g = 0; for (let i = 0; i < 12; i++) g = Math.max(g, Math.abs(A[i] - C[i])); const a = Math.hypot(A[12] - C[12], A[13] - C[13], A[14] - C[14]), igual = ia && A[16] === w && A[17] === h && A[18] === J[0] && A[19] === J[5];
    if (igual && g < 0.004 && a < 0.004 * Math.max(4, p.y) && ++this.pulou < (g < 1e-5 && a < 1e-3 ? 3 : 2)) return; this.pulou = 0; A.set(C); A[16] = w; A[17] = h; A[18] = J[0]; A[19] = J[5];
    const v = this.vc, dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); cam.getWorldDirection(dir); v.position.set(p.x, 2 * NIVEL - p.y, p.z); v.up.set(up.x, -up.y, up.z); v.lookAt(v.position.x + dir.x, v.position.y - dir.y, v.position.z + dir.z); v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrix.elements[9] *= -1; v.near = cam.near; v.far = cam.far;
    this.u.uRM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // corta o que está debaixo d'água: o plano de perto da câmera virtual vira a superfície
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -NIVEL).applyMatrix4(v.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = v.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    v.layers.set(REFLEXO); const su = r.shadowMap.autoUpdate, alvo = r.getRenderTarget(), ac = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = true; r.setRenderTarget(this.rt); r.render(scene, v); r.setRenderTarget(alvo); r.shadowMap.autoUpdate = su; r.autoClear = ac;
  }
  dispose() { this.rt?.dispose(); this.alt.dispose(); }
}
