// Fumaça de incêndio. Focos vizinhos se juntam em colunas, e a altura de cada uma conta o tamanho do fogo: sobe com a raiz cúbica do calor, como as plumas de verdade,
// e o vento a deita. A cor conta o que arde: clara no capim e no rescaldo, escura no pano e na madeira. Um lote só, animado na placa de vídeo, com lugares próprios:
// colunas e fios não disputam espaço com as chamas nem entre si.
import * as THREE from "three";
import { WIND } from "../sim/wild.ts";
import { mancha } from "./sombra-fumaca.ts";

/** Um ponto que arde. `q`: calor em megawatts. `tom`: 0 fumaça branca, 1 preta. */
export interface Foco { x: number; y: number; z: number; q: number; tom: number }
interface Coluna { k: number; x: number; z: number; q: number; /** Calor com o dos grupos vizinhos: é ele que faz a altura. */ alto: number; tom: number; L: Foco[]; falta: number; seed: number }

/** Lado das casas em que os focos se juntam. É fixo no mapa: se mudasse com o zoom, a coluna saltaria. */
const CASA = 12;
/** Colunas ao mesmo tempo e nuvens novas por segundo, em cada nível gráfico. */
export const COLUNAS = { baixo: { n: 6, taxa: 10 }, medio: { n: 12, taxa: 16 }, alto: { n: 12, taxa: 20 } };
/** A menos disto, um grupo sem vez entrega o seu calor à coluna vizinha. */
const PERTO = 45;
const NC = 460, NF = 340;

/** Junta os focos em casas fixas e devolve os `n` grupos mais quentes; o calor dos que sobram vai para o vizinho mais próximo. `tem`: grupos que já soltavam fumaça e não devem perder a vez por pouco. */
export function agrupa(F: Foco[], n: number, tem: (k: number) => boolean = () => false) {
  const M = new Map<number, { k: number; x: number; z: number; q: number; alto: number; tom: number; L: Foco[] }>();
  for (const f of F) { const k = Math.floor(f.x / CASA) * 4096 + Math.floor(f.z / CASA); let g = M.get(k); if (!g) M.set(k, (g = { k, x: 0, z: 0, q: 0, alto: 0, tom: 0, L: [] })); g.x += f.x * f.q; g.z += f.z * f.q; g.tom += f.tom * f.q; g.q += f.q; g.L.push(f); }
  const T = [...M.values()].filter((g) => g.q > 0.02); for (const g of T) { g.x /= g.q; g.z /= g.q; g.tom /= g.q; }
  for (const g of T) { g.alto = g.q; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) g.alto += (M.get(g.k + a * 4096 + b)?.q ?? 0) * 0.5; }
  T.sort((a, b) => b.q * (tem(b.k) ? 1.4 : 1) - a.q * (tem(a.k) ? 1.4 : 1)); const S = T.slice(0, n), longe = (g: { x: number; z: number }, o: { x: number; z: number }) => Math.hypot(g.x - o.x, g.z - o.z) >= PERTO;
  const guarda = new Set<number>(); for (const g of T.slice(n)) if (S.every((s) => longe(s, g))) { let i = S.length - 1; while (i >= 0 && (guarda.has(S[i].k) || S.every((s, j) => j === i || longe(s, S[i])))) i--; if (i < 0) break; S.splice(i, 1); S.push(g); guarda.add(g.k); } // um fogo isolado não fica sem fumaça: toma a vez da coluna mais fraca que tenha outra por perto
  for (const g of T) if (!S.includes(g)) { let m: (typeof S)[0] | null = null, md = PERTO; for (const s of S) { const d = Math.hypot(s.x - g.x, s.z - g.z); if (d < md) { md = d; m = s; } } if (m) { m.alto += g.q * 0.5; m.L.push(...g.L); } }
  return S;
}
/** Altura do meio da coluna `t` segundos depois de sair do fogo de `q` megawatts. */
export const altura = (q: number, t: number) => 60 * (1 - Math.exp((-SOBE * Math.cbrt(q) * t ** (2 / 3)) / 60));
/** 1,6 · F^(1/3) · u^(-1/3), com F = 8,8 por megawatt e vento de 2 m/s. */
const SOBE = 1.6 * Math.cbrt(8.8) * Math.cbrt(1 / 2);

export class Fumaca {
  mesh: THREE.Mesh; /** A mesma nuvem no mapa de sombra, e até quando há alguma viva. */ mancha: THREE.Mesh; ate = -1; u: Record<string, THREE.IUniform>; private at: THREE.InstancedBufferAttribute[]; private lo = [1e9, 1e9]; private hi = [-1, -1]; private i = [0, 0]; private C = new Map<number, Coluna>(); private clock = 0; private max = COLUNAS.baixo;
  constructor(noise: THREE.Texture) {
    const g = new THREE.InstancedBufferGeometry(), c = new THREE.CircleGeometry(0.5 / Math.cos(Math.PI / 8), 8); g.index = c.index; g.setAttribute("position", c.attributes.position); g.instanceCount = NC + NF; // oito lados: menos cantos vazios para pintar do que um quadrado
    this.at = ["fA", "fB", "fC"].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array((NC + NF) * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); for (let k = 0; k < NC + NF; k++) this.at[1].setXYZW(k, -999, 1, 1, 0);
    this.u = { uGlow: { value: 0 }, uL: { value: 1 }, uT: { value: 0 }, uN: { value: noise }, uHi: { value: 0 }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.5, 0.5, 0.5) }, uNevC: { value: new THREE.Color(0.6, 0.65, 0.65) }, uNevD: { value: 0 }, uProf: { value: null }, uPlanos: { value: new THREE.Vector2(0, 1) } };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // fA: onde nasce e sorte; fB: hora, vida, raio ao nascer e força da subida; fC: tom, opacidade, altura do chão ao nascer e coluna (0: fio solto)
      vertexShader: /* glsl */ `attribute vec4 fA,fB,fC; uniform float uT; varying vec2 vQ; varying vec3 vCor; varying vec4 vD; varying float vR,vChao,vLonge,vZ;
        void main(){ float age=uT-fB.x, k=age/fB.y; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float h=60.*(1.-exp(-fB.w*pow(age,.6667)/60.)), col=step(.01,fC.w); vec3 p=fA.xyz; p.y+=h;
          float v=age*(.85+.028*h); p.x+=v*(${WIND.x.toFixed(2)}); p.z+=v*(${WIND.z.toFixed(2)}); // mais alto, mais vento
          p.xz+=vec2(sin(fB.x*.83+fC.w*7.)+.5*sin(fB.x*2.1+fC.w*3.),cos(fB.x*.71+fC.w*5.)+.5*cos(fB.x*1.7+fC.w*9.))*h*.075*col; // as nuvens vizinhas saem juntas para o mesmo lado: a coluna serpenteia em vez de se esfarelar
          float r=min(fB.z*(.55+.45*smoothstep(0.,.12,k))+h*.21+age*.05,6.2), s=r*2.;
          vec4 mv=viewMatrix*vec4(p,1.); float a=fC.y*smoothstep(0.,.035,k)*pow(1.-k,1.15)*mix(1.,.62,smoothstep(8.,34.,h));
          #ifdef SOMBRA
          vD=vec4(a,k,fA.w,h); vQ=position.xy; mv.xy+=position.xy*s; gl_Position=projectionMatrix*mv; return;
          #endif
          vec3 olho=cameraPosition-p; float L=length(olho); a*=mix(1.,.5,smoothstep(.5,.92,olho.y/L)*col); // de cima, a coluna deixa ver a tropa debaixo dela
          a*=smoothstep(r*.4+.2,r*1.5+1.,-mv.z); // a câmera dentro da nuvem
          if(a<.004){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec3 nova=mix(vec3(.80,.79,.76),vec3(.085,.082,.076),fC.x), velha=mix(vec3(.84,.84,.84),vec3(.30,.295,.29),fC.x); vCor=mix(nova,velha,smoothstep(.05,.75,k)); vD=vec4(a,k,fA.w,h);
          float g=(fA.w-.5)*2.; vR=fA.w*6.28+age*g*.22; vec2 c=mat2(cos(vR),-sin(vR),sin(vR),cos(vR))*position.xy; vQ=position.xy;
          vChao=(p.y-fA.y+fC.z+dot(c*s,(viewMatrix*vec4(0.,1.,0.,0.)).xy))/max(.5,r*.7); vLonge=L; vZ=mv.z; mv.xy+=c*s; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `uniform sampler2D uN,uProf; uniform float uHi,uGlow,uNevD; uniform vec2 uPlanos; uniform vec3 uSunV,uSunC,uAmb,uNevC; varying vec2 vQ; varying vec3 vCor; varying vec4 vD; varying float vR,vChao,vLonge,vZ;
        void main(){ vec2 q=vQ; float d=length(q)*2., k=vD.y, S=vD.z; if(d>1.||vChao<=0.) discard;
          vec2 w=vec2(k*.16,-k*.11); float n=texture2D(uN,q*.4+S*7.+w).r*.55+texture2D(uN,q*1.05+S*3.-w*1.7).g*.3; n+=uHi>1.5?texture2D(uN,q*2.6+S*5.+w*2.6).b*.15:.075;
          float a=smoothstep(1.,.1,d+(n-.5)*1.5)*smoothstep(1.,.78,d)*vD.x*smoothstep(0.,1.,vChao); if(a<.004) discard; if(uPlanos.x>0.){ a*=smoothstep(0.,1.6,vZ+uPlanos.x*uPlanos.y/(uPlanos.y-(uPlanos.y-uPlanos.x)*texelFetch(uProf,ivec2(gl_FragCoord.xy),0).x)); if(a<.004) discard; } // e onde encosta em gente, árvore ou barraca // some macia antes de tocar o chão
          vec2 qv=mat2(cos(vR),-sin(vR),sin(vR),cos(vR))*q; vec3 nv=normalize(vec3(qv*2.4+(n-.5)*1.1,sqrt(max(.08,1.-d*d))));
          float lit=max(dot(nv,uSunV),0.), cheio=(1.-d)*(.55+.45*n), beira=pow(1.-clamp(nv.z,0.,1.),2.)*max(dot(normalize(qv+1e-4),uSunV.xy),0.), contra=pow(max(-uSunV.z,0.),3.);
          vec3 c=vCor*(uAmb*(.75+.3*n)+uSunC*(.22+.78*lit)*(1.-.5*cheio)+uSunC*(beira*.4+contra*.35*(1.-cheio))*(1.-k*.6));
          c*=mix(vec3(1.),vec3(.72,.6,.5),uGlow); float perto=exp(-vD.w*mix(.28,.11,uGlow)); c+=vec3(.5,.15,.025)*perto*(.09+uGlow*.62)*(.5+.5*n)*(1.-k); // o fogo acende a fumaça por baixo, e mais à noite
          gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          float nev=1.-exp(-uNevD*uNevD*vLonge*vLonge); gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(uNevC,1.)).rgb,nev)*a;
        }`,
    });
    this.mancha = mancha(m, g, "varying vec2 vQ; varying vec4 vD; void main(){ float d=length(vQ)*2.; gl_FragColor=vec4(vec3(vD.x*.55*(1.-smoothstep(.1,1.,d))),1.); }");
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3.9; // antes das chamas: a língua de fogo brilha por cima da própria fumaça
  }
  nivel(g: keyof typeof COLUNAS) { this.max = COLUNAS[g]; }
  private poe(lote: 0 | 1, t: number, x: number, y: number, z: number, vida: number, raio: number, sobe: number, tom: number, op: number, chao: number, col: number) {
    this.ate = Math.max(this.ate, t + vida); const k = (lote ? NC : 0) + this.i[lote]; this.i[lote] = (this.i[lote] + 1) % (lote ? NF : NC); this.at[0].setXYZW(k, x, y, z, Math.random()); this.at[1].setXYZW(k, t, vida, raio, sobe); this.at[2].setXYZW(k, tom, op, chao, col); this.lo[lote] = Math.min(this.lo[lote], k); this.hi[lote] = Math.max(this.hi[lote], k);
  }
  /** Um fio de fumaça solto: cozinha, fogueira, corpo, ruína, estouro. `alto`: a quantos metros do chão ele nasce. */
  fio(t: number, x: number, y: number, z: number, raio: number, vida: number, tom = 0.55, alto = 1, forca = 1, op = 0.42) { this.poe(1, t, x, y, z, vida, raio, forca, tom, op, alto, 0); }
  /** `focos` só é chamado duas vezes por segundo. */
  update(dt: number, t: number, focos: () => Foco[]) {
    if ((this.clock -= dt) <= 0) {
      this.clock = 0.5; const S = agrupa(focos(), this.max.n, (k) => this.C.has(k)), vai = new Set(S.map((g) => g.k)); for (const k of this.C.keys()) if (!vai.has(k)) this.C.delete(k);
      for (const g of S) { const c = this.C.get(g.k); if (!c) this.C.set(g.k, { ...g, falta: Math.random() * 0.5, seed: 0.1 + Math.random() * 6 }); else { c.x += (g.x - c.x) * 0.3; c.z += (g.z - c.z) * 0.3; c.tom += (g.tom - c.tom) * 0.35; c.q += (g.q - c.q) * 0.35; c.alto += (g.alto - c.alto) * 0.35; c.L = g.L; } }
    }
    if (!this.C.size) return; let soma = 0; for (const c of this.C.values()) soma += Math.sqrt(c.q);
    for (const c of this.C.values()) {
      const taxa = Math.min(3.4, (this.max.taxa * Math.sqrt(c.q)) / soma); c.falta += Math.min(dt, 0.5) * taxa;
      while (c.falta >= 1) { // sai de um dos focos, os mais quentes primeiro, e já puxada para o meio da coluna
        c.falta -= 1; let r = Math.random() * c.L.reduce((a, f) => a + f.q, 0), f = c.L[0]; for (const e of c.L) { f = e; if ((r -= e.q) <= 0) break; }
        const op = Math.min(0.62, 0.3 + 0.075 * Math.sqrt(c.q) + 0.12 * c.tom), k = 0.35, tom = Math.min(1, Math.max(0, c.tom * 0.6 + f.tom * 0.4 + (Math.random() - 0.5) * 0.16));
        this.poe(0, t - Math.random() * Math.min(dt, 0.1), f.x + (c.x - f.x) * k + (Math.random() - 0.5) * 1.2, f.y, f.z + (c.z - f.z) * k + (Math.random() - 0.5) * 1.2, 10 + Math.min(6, Math.sqrt(c.alto) * 1.3) + Math.random() * 2, Math.min(3, 0.8 + 0.42 * Math.sqrt(c.q)), SOBE * Math.cbrt(c.alto), tom, op, 0.9, c.seed);
      }
    }
  }
  flush(t: number, nevoa: THREE.FogExp2) {
    this.u.uT.value = t; this.u.uNevC.value.copy(nevoa.color); this.u.uNevD.value = nevoa.density; if (this.hi[0] < 0 && this.hi[1] < 0) return;
    for (const a of this.at) { a.clearUpdateRanges(); for (const l of [0, 1]) if (this.hi[l] >= 0) a.addUpdateRange(this.lo[l] * 4, (this.hi[l] - this.lo[l] + 1) * 4); a.needsUpdate = true; } this.lo.fill(1e9); this.hi.fill(-1);
  }
  /** Para os testes: colunas acesas agora, da mais quente para a mais fria. */
  get colunas() { return [...this.C.values()].sort((a, b) => b.q - a.q).map((c) => ({ x: c.x, z: c.z, q: c.q, alto: c.alto, tom: c.tom })); }
}
