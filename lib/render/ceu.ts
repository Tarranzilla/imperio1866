// O céu: atmosfera, sol, lua, estrelas e nuvens. As posições são calculadas para Tuiuti (27° sul) em 24 de maio:
// o sol nasce às 6h44, passa baixo ao norte e se põe às 17h16; à noite, o Cruzeiro do Sul e o Escorpião estão onde estariam.
// Eixos do campo: x é leste, z é sul.
import * as THREE from "three";
import { clamp, smooth } from "../sim/rng";
import type { Gfx } from "./detail";
import { REFLEXO } from "./agua";

const LAT = (-27 * Math.PI) / 180, DEC = (20.8 * Math.PI) / 180, SL = Math.sin(LAT), CL = Math.cos(LAT), TAU = Math.PI * 2;
/** Direção do sol na hora `h`. */
export function solEm(h: number, v: THREE.Vector3) {
  const H = ((h - 12) / 24) * TAU, c = Math.cos(DEC) * Math.cos(H); return v.set(-Math.cos(DEC) * Math.sin(H), SL * Math.sin(DEC) + CL * c, -(CL * Math.sin(DEC) - SL * c)).normalize();
}
/** A lua do jogo cruza o céu a noite toda, para a tropa ter luz; a fase, crescente com três quartos iluminados, é a daquela data. */
export function luaEm(h: number, v: THREE.Vector3) { const a = (clamp((h > 12 ? h - 24 : h) + 7.8, 0, 15.6) / 15.6) * Math.PI; return v.set(Math.cos(a), Math.sin(a) * 0.72, -0.62 * Math.sin(a) - 0.12).normalize(); }

/** Cores por altura do sol (seno): zênite, horizonte, clarão do lado do sol, nuvem na luz, nuvem na sombra, névoa. */
type V3 = [number, number, number]; const PASSOS: [number, V3, V3, V3, V3, V3, V3][] = [
  [-0.3, [0.004, 0.007, 0.02], [0.011, 0.017, 0.034], [0, 0, 0], [0.05, 0.062, 0.095], [0.01, 0.014, 0.026], [0.007, 0.011, 0.021]],
  [-0.14, [0.013, 0.026, 0.085], [0.07, 0.062, 0.12], [0.5, 0.15, 0.05], [0.12, 0.075, 0.12], [0.028, 0.03, 0.062], [0.055, 0.05, 0.075]],
  [-0.03, [0.045, 0.105, 0.3], [0.26, 0.22, 0.32], [2.6, 0.62, 0.06], [1.7, 0.42, 0.17], [0.13, 0.1, 0.2], [0.24, 0.165, 0.165]],
  [0.06, [0.075, 0.19, 0.47], [0.4, 0.37, 0.38], [2.4, 0.86, 0.14], [2.0, 0.85, 0.34], [0.25, 0.2, 0.3], [0.36, 0.29, 0.24]],
  [0.24, [0.12, 0.27, 0.6], [0.5, 0.54, 0.53], [0.7, 0.5, 0.27], [1.45, 1.2, 0.95], [0.36, 0.38, 0.46], [0.4, 0.43, 0.41]],
  [0.6, [0.11, 0.29, 0.68], [0.44, 0.56, 0.62], [0.35, 0.32, 0.26], [1.4, 1.35, 1.27], [0.4, 0.45, 0.54], [0.402, 0.468, 0.456]],
];

/** Estrelas de verdade: ascensão reta em horas, declinação em graus, brilho (menor é mais forte), cor (-1 azul, 1 laranja). */
const ASTROS: [number, number, number, number][] = [
  [12.443, -63.1, 0.8, -0.8], [12.795, -59.69, 1.25, -0.8], [12.519, -57.11, 1.6, 0.9], [12.252, -58.75, 2.8, -0.7], [12.356, -60.4, 3.6, 0.5], // Cruzeiro do Sul
  [14.66, -60.83, -0.3, 0.2], [14.064, -60.37, 0.6, -0.8], [14.111, -36.37, 2.06, 0.5], [12.692, -48.96, 2.2, -0.2], [13.665, -53.47, 2.3, -0.7], [14.592, -42.16, 2.3, -0.7], [13.926, -47.29, 2.5, -0.7], // Centauro
  [16.49, -26.43, 1, 1], [17.56, -37.1, 1.6, -0.7], [17.622, -43, 1.87, 0.1], [16.005, -22.62, 2.3, -0.7], [16.091, -19.81, 2.6, -0.7], [16.836, -34.29, 2.3, 0.5], [17.708, -39.03, 2.4, -0.7], [15.981, -26.11, 2.9, -0.7], [16.598, -28.22, 2.8, -0.7], [16.353, -25.59, 2.9, -0.6], [16.864, -38.05, 3, -0.7], [16.91, -42.36, 3.6, 0.5], [17.203, -43.24, 3.3, 0.1], [17.793, -40.13, 3, 0.1], [17.513, -37.3, 2.7, -0.7], // Escorpião
  [6.752, -16.72, -1.46, -0.5], [6.399, -52.7, -0.7, 0], [1.629, -57.24, 0.5, -0.7], [13.42, -11.16, 1, -0.7], [14.261, 19.18, -0.05, 0.7], [18.616, 38.78, 0, -0.4], [19.846, 8.87, 0.8, -0.2], [22.961, -29.62, 1.2, -0.3], [10.139, 11.97, 1.4, -0.5], [7.655, 5.22, 0.4, 0.1], [5.919, 7.41, 0.5, 1], [5.242, -8.2, 0.1, -0.6],
  [5.533, -0.3, 2.2, -0.7], [5.604, -1.2, 1.7, -0.7], [5.679, -1.94, 1.8, -0.7], [5.418, 6.35, 1.6, -0.6], [5.796, -9.67, 2.1, -0.6], [4.599, 16.51, 0.85, 0.8], [18.403, -34.38, 1.85, -0.3], [18.921, -26.3, 2.05, -0.4], [16.811, -69.03, 1.9, 0.8], [8.375, -59.51, 1.9, 0.7], [9.22, -69.72, 1.7, -0.2], [20.427, -56.74, 1.9, -0.6],
];
const eq = (ra: number, dec: number, v = new THREE.Vector3()) => { const a = (ra / 24) * TAU, d = (dec * Math.PI) / 180; return v.set(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)); };
const GAL = eq(12.857, 27.13), CENTRO = eq(17.761, -29);

/** Densidade das nuvens numa direção do céu; a mesma conta serve ao céu e às estrelas que elas tapam. */
const NUVEM = /* glsl */ `
uniform sampler2D uN; uniform vec3 uVento; // xy: quanto já andaram; z: cobertura
vec2 chapa(vec3 d){ return d.xz/(max(d.y,0.)+.2); }
float massa(vec2 p){ vec2 w=uVento.xy; p+=(texture2D(uN,p*.11+w).ba-.5)*.5; float a=texture2D(uN,p*.15+w).r, b=texture2D(uN,p.yx*.4+w*1.5+.37).g; return a*.66+b*.34; }
float corte(float n){ float k=mix(.72,.42,uVento.z); return smoothstep(k,k+.13,n); }`;

const VERT = /* glsl */ `varying vec3 vD; void main(){ vD=position; vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=q.xyww; gl_Position.z*=.999999; }`;
const FRAG = /* glsl */ `
#include <common>
${NUVEM}
varying vec3 vD; uniform vec3 uSol, uLua, uLuaX, uZen, uHor, uHalo, uLuz, uSombra, uNevoa, uGal, uCen; uniform float uDisco, uNoite, uForca;
void main(){
  vec3 d=normalize(vD); float y=max(d.y,0.), c=dot(d,uSol), az=dot(normalize(d.xz+1e-5),normalize(uSol.xz+1e-5))*.5+.5; az*=az*az;
  vec3 halo=uHalo*az, col=mix(uZen,uHor,exp(-y*4.6)); col+=halo*exp(-y*9.)*.75; col+=uHalo*(pow(max(c,0.),14.)*.11+pow(max(c,0.),90.)*.35);
  // lua: esfera com mares, acesa pelo lado do sol
  float cl=dot(d,uLua); col+=vec3(.35,.45,.65)*uNoite*(pow(max(cl,0.),900.)*.22+pow(max(cl,0.),60.)*.035);
  #if NIVEL > 0
    if(uNoite>.01){ // Via Láctea: faixa em torno do plano da galáxia, mais forte no centro, em Sagitário
      float g=dot(d,uGal), ce=dot(d,uCen); vec2 q=vec2(atan(dot(d,cross(uGal,uCen)),ce),g); float n=texture2D(uN,q*vec2(.35,.6)).r, m=texture2D(uN,q*vec2(1.1,1.9)+.3).g;
      float f=exp(-g*g*38.)*(.35+.9*smoothstep(-.3,1.,ce))*(.35+1.1*n), po=smoothstep(.42,.75,m)*exp(-g*g*160.)*smoothstep(-.4,.8,ce); col+=mix(vec3(.07,.085,.13),vec3(.17,.135,.12),smoothstep(.4,1.,ce))*f*(1.-.8*po)*.8*uNoite*uNoite*smoothstep(.02,.3,d.y); }
  #endif
  if(cl>.9994){ vec3 Y=cross(uLua,uLuaX); vec2 q=vec2(dot(d,uLuaX),dot(d,Y))/.027; float r=dot(q,q);
    if(r<1.){ vec3 n=vec3(q,sqrt(1.-r)); float l=smoothstep(-.03,.35,dot(n,normalize(vec3(.87,0.,.49)))), mar=texture2D(uN,q*.13+.21).r, cr=texture2D(uN,q*.6).b; vec3 s=vec3(1.5,1.45,1.3)*(.62+.38*smoothstep(.62,.38,mar))*(.88+.24*cr)*l+col*(1.-l)+vec3(.012,.015,.022); col=mix(col,s,smoothstep(1.,.93,r)*clamp(uNoite*1.3+.12,0.,1.)*uDisco); } }
  // sol: disco com borda macia; perto do horizonte achata e avermelha
  float ds=acos(clamp(c,-1.,1.)), bs=smoothstep(.0245,.021,ds); vec3 cs=mix(vec3(4.8,1.35,.16),vec3(5.6,5.,4.),smoothstep(.0,.42,uSol.y)); col=mix(col,cs,bs*uDisco); col+=cs*uDisco*exp(-ds*26.)*.09*smoothstep(-.12,.02,uSol.y);
  // nuvens
  float some=smoothstep(.015,.16,d.y);
  if(some>0.){
    vec2 p=chapa(d); vec3 astro=mix(uSol,uLua,step(uSol.y,-.12)); float ca=max(dot(d,astro),0.);
    #if NIVEL > 0
      vec2 w=uVento.xy; float ci=texture2D(uN,vec2(p.x*.05+p.y*.02,p.y*.2-p.x*.05)+w*.5+.6).b*texture2D(uN,p*.045+w*.6).g; ci=smoothstep(.27,.62,ci)*mix(.16,.42,smoothstep(.05,.4,uSol.y))*some; col=mix(col,uLuz*.8+uHor*.2+uLuz*pow(ca,20.)*.5,ci); // cirros, altos e finos
    #endif
    float n=massa(p);
    #if NIVEL > 0
      n+=(texture2D(uN,p*1.05+uVento.xy*2.4).b-.5)*.2;
    #endif
    #if NIVEL > 1
      n+=(texture2D(uN,p*2.9+uVento.xy*3.2).r-.5)*.09;
    #endif
    float a=corte(n);
    if(a>.002){
      vec2 r=(chapa(normalize(astro*vec3(1.,.0,1.)+vec3(0.,.6,0.)))-p); r=normalize(r+1e-4)*.17; float t=corte(massa(p+r));
      #if NIVEL > 0
        t=t*.6+corte(massa(p+r*2.1))*.4;
      #endif
      float luz=exp(-t*1.7)*(1.-.6*smoothstep(.55,.8,n)), franja=pow(ca,14.)*(1.-a)*1.8+pow(ca,5.)*.3*(1.-t);
      vec3 nu=mix(uSombra,uLuz,clamp(luz,0.,1.))+uLuz*franja; nu=mix(nu,uHor+halo*.5,exp(-d.y*11.)*.6); col=mix(col,nu,a*some*.94);
    }
  }
  col=mix(col,uNevoa+halo*.42,smoothstep(.075,-.005,d.y)); col*=uForca*(1.+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.022);
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---- sombras das nuvens no campo: um trecho a mais na luz direcional de todos os materiais ----
/** Dividido por todos os materiais: x, y deslocamento em metros; z força (0 desliga); w sem uso. */
const PASSA = { x: 0, y: 0, z: 0, w: 0 };
{
  const K = THREE.ShaderChunk as unknown as Record<string, string>, alvo = "getDirectionalLightInfo( directionalLight, directLight );";
  if (!K.lights_pars_begin.includes("uNuvem") && K.lights_fragment_begin.includes(alvo)) {
    K.lights_pars_begin += /* glsl */ `
uniform vec4 uNuvem;
float sombraNuvem(vec3 g){ if(uNuvem.z<=0.) return 1.; vec3 w=(vec4(g,0.)*viewMatrix).xyz+cameraPosition; vec2 p=(w.xz+uNuvem.xy)*.031; p+=1.2*vec2(sin(p.y*.73+1.),sin(p.x*.81));
  float n=sin(p.x)*sin(p.y)+.45*sin(p.x*2.3+1.)*sin(p.y*1.9+p.x)+.16*sin(p.x*5.1)*sin(p.y*4.7+2.); return 1.-uNuvem.z*smoothstep(.12,.62,n); }`;
    K.lights_fragment_begin = K.lights_fragment_begin.replace(alvo, alvo + "\n\t\tdirectLight.color *= sombraNuvem( geometryPosition );");
    for (const s of Object.values(THREE.ShaderLib) as { uniforms: Record<string, { value: unknown }>; fragmentShader: string }[]) if (s.fragmentShader.includes("lights_pars_begin")) s.uniforms.uNuvem = { value: PASSA };
  }
}

export class Ceu {
  group = new THREE.Group(); sol = new THREE.Vector3(); lua = new THREE.Vector3(); nevoa = new THREE.Color(); luz = new THREE.Color();
  private mat: THREE.ShaderMaterial; private est: THREE.ShaderMaterial; private env = new THREE.Scene(); private pm: THREE.PMREMGenerator; private alvo: THREE.WebGLRenderTarget | null = null; private envH = -9; private horas = 0; private ult = -1; private vento = 0; private r: THREE.WebGLRenderer; private scene: THREE.Scene; private passo = 0.25;
  constructor(scene: THREE.Scene, r: THREE.WebGLRenderer, noise: THREE.Texture) {
    this.scene = scene; this.r = r; const v = () => ({ value: new THREE.Vector3() }), c = () => ({ value: new THREE.Color() }), uN = { value: noise }, uVento = { value: new THREE.Vector3(0, 0, 0.45) };
    this.mat = new THREE.ShaderMaterial({ defines: { NIVEL: 0 }, uniforms: { uN, uVento, uSol: v(), uLua: v(), uLuaX: v(), uZen: c(), uHor: c(), uHalo: c(), uLuz: c(), uSombra: c(), uNevoa: c(), uGal: v(), uCen: v(), uDisco: { value: 1 }, uNoite: { value: 0 }, uForca: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, depthWrite: false, fog: false });
    const geo = new THREE.SphereGeometry(1000, 32, 20), dome = new THREE.Mesh(geo, this.mat); dome.frustumCulled = false; dome.renderOrder = 5; dome.userData.solid = true; dome.layers.enable(REFLEXO); // por último entre os sólidos: só pinta o que ficou vazio
    const em = new THREE.Mesh(geo, this.mat); em.frustumCulled = false; this.env.add(em); this.pm = new THREE.PMREMGenerator(r);
    this.est = this.estrelas(uN, uVento); this.group.add(dome);
  }
  private estrelas(uN: { value: THREE.Texture }, uVento: { value: THREE.Vector3 }) {
    const P: number[] = [], D: number[] = [], v = new THREE.Vector3(), rnd = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
    for (const [ra, dec, m, cor] of ASTROS) { eq(ra, dec, v); P.push(v.x, v.y, v.z); D.push(clamp(1.25 - m * 0.2, 0.45, 1.5), cor, P.length % 7); }
    for (let i = 0; P.length < 3400 * 3; i++) { const y = rnd(i, 1) * 2 - 1, a = rnd(i, 2) * TAU, q = Math.sqrt(1 - y * y); v.set(Math.cos(a) * q, Math.sin(a) * q, y); const g = v.dot(GAL); if (rnd(i, 3) > 0.42 + 0.58 * Math.exp(-g * g * 14)) continue; P.push(v.x, v.y, v.z); D.push(0.17 + 0.5 * rnd(i, 4) ** 5 + 0.12 * rnd(i, 5), rnd(i, 6) * 2 - 1.2, rnd(i, 7) * 7); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aD", new THREE.Float32BufferAttribute(D, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { uN, uVento, uGira: { value: new THREE.Matrix3() }, uA: { value: 0 }, uT: { value: 0 }, uPx: { value: 1 }, uLua: { value: this.lua } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: /* glsl */ `${NUVEM}
        attribute vec3 aD; uniform mat3 uGira; uniform float uA,uT,uPx; uniform vec3 uLua; varying vec4 vC;
        void main(){ vec3 d=uGira*position; float som=1.-corte(massa(chapa(d)))*.95, pisca=1.+.28*sin(uT*(2.+aD.z)+aD.z*40.)*(1.-.6*max(d.y,0.));
          float a=uA*smoothstep(.02,.22,d.y)*som*pisca*aD.x*(1.-smoothstep(.9992,.9997,dot(d,uLua))); vC=vec4(mix(vec3(1.),aD.y>0.?vec3(1.,.72,.45):vec3(.68,.8,1.),abs(aD.y)),a);
          vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*(d*1000.),1.); gl_Position=q.xyww; gl_Position.z*=.999998; if(a<.004) gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=uPx*(1.9+3.6*aD.x*aD.x); }`,
      fragmentShader: /* glsl */ `varying vec4 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.1,r)*vC.a; if(a<.003) discard; gl_FragColor=vec4(vC.rgb*2.6,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = -5; this.group.add(p); return m;
  }
  /** Nível gráfico: o baixo tem só as nuvens grandes; o médio soma cirros e Via Láctea; o alto, mais detalhe na borda. */
  nivel(g: Gfx) { this.mat.defines.NIVEL = g === "alto" ? 2 : g === "medio" ? 1 : 0; this.mat.needsUpdate = true; this.passo = g === "baixo" ? 0.5 : 0.25; }
  /** `dt`: tempo de jogo passado, em segundos; `t`: relógio, para o piscar das estrelas. */
  update(h: number, dt: number, t: number) {
    if (this.ult < 0) this.horas = h; else this.horas += (h - this.ult + 36) % 24 - 12; this.ult = h; this.vento += dt;
    const u = this.mat.uniforms, s = solEm(h, this.sol), y = s.y; luaEm(h, this.lua); let k = 0; while (k < PASSOS.length - 2 && y > PASSOS[k + 1][0]) k++;
    const A = PASSOS[k], B = PASSOS[k + 1], f = clamp((y - A[0]) / (B[0] - A[0]), 0, 1), cor = (c: THREE.Color, i: 1 | 2 | 3 | 4 | 5 | 6) => c.setRGB(A[i][0] + (B[i][0] - A[i][0]) * f, A[i][1] + (B[i][1] - A[i][1]) * f, A[i][2] + (B[i][2] - A[i][2]) * f);
    cor(u.uZen.value, 1); cor(u.uHor.value, 2); cor(u.uHalo.value, 3); cor(u.uLuz.value, 4); cor(u.uSombra.value, 5); cor(this.nevoa, 6); u.uNevoa.value.copy(this.nevoa); this.luz.copy(u.uLuz.value);
    const n = smooth(-0.04, -0.24, y); u.uNoite.value = n; u.uSol.value.copy(s); u.uLua.value.copy(this.lua); u.uLuaX.value.copy(s).addScaledVector(this.lua, -s.dot(this.lua)).normalize();
    const T = this.horas, cob = clamp(0.42 + 0.2 * Math.sin(T * 0.55 + 1) + 0.12 * Math.sin(T * 1.7), 0.08, 0.8); u.uVento.value.set(this.vento * 0.00042, this.vento * 0.00016, cob);
    PASSA.x = -this.vento * 2.6; PASSA.y = -this.vento * 1; PASSA.z = clamp(cob * 0.8, 0.1, 0.42) * Math.max(smooth(0.08, 0.3, y), 0.35 * smooth(-0.15, -0.3, y));
    // hora sideral de 24 de maio: gira o céu em torno do polo sul
    const a = ((h + 16.08) / 24) * TAU, ca = Math.cos(a), sa = Math.sin(a), G = this.est.uniforms.uGira.value as THREE.Matrix3; G.set(-sa, ca, 0, CL * ca, CL * sa, SL, SL * ca, SL * sa, -CL);
    this.est.uniforms.uA.value = n * 0.95; this.est.uniforms.uT.value = t; this.est.uniforms.uPx.value = this.r.getPixelRatio(); u.uGal.value.copy(GAL).applyMatrix3(G); u.uCen.value.copy(CENTRO).applyMatrix3(G);
    if (Math.abs(T - this.envH) > (Math.abs(y) < 0.3 ? 0.05 : this.passo)) { this.envH = T; this.reflexo(); }
  }
  /** O que o céu devolve à água e ao metal: refeito a cada quarto de hora do jogo, e a cada três minutos no crepúsculo, quando a cor muda depressa. */
  private reflexo() { const u = this.mat.uniforms, v = this.alvo; u.uDisco.value = 0; this.alvo = this.pm.fromScene(this.env, 0, 1, 5000, { size: 64 }); u.uDisco.value = 1; this.scene.environment = this.alvo.texture; const a = this.agua; if (a) { if (!a.envMap) a.needsUpdate = true; a.envMap = this.alvo.texture; a.envMapIntensity = 0.9; } v?.dispose(); }
  /** A água reflete o céu com mais força que o resto da cena. */
  agua: THREE.MeshStandardMaterial | null = null;
  dispose() { this.alvo?.dispose(); this.pm.dispose(); PASSA.z = 0; }
}
