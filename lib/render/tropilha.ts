// O desenho dos cavalos: uma pele só por animal, dobrada na placa de vídeo pelos 33 ossos de `cavalo.ts`, como em `corpos.ts` se faz com os homens.
// A malha guarda máscaras, não cores: a pelagem, as marcas brancas, o barro e o sangue de cada cavalo entram aqui, e a mesma malha serve a todos. Os arquivos vêm de public/cavalo (scripts/assar-cavalo.mjs).
import * as THREE from "three";
import { NO, REST } from "./cavalo";
import { Lote, corta, geometria, type Cab, type Malha, type Mats } from "./corpos";
import { RESERVA } from "./cavalo-reserva";
import { LOD } from "./detail";

const W = NO * 3 + 4, LINHA = W * 4;
interface Indice { esc: number; arquivos: { perto: string; longe: string }; perto: Cab; longe: Cab }
const abre = async (n: string) => { const r = await fetch(`/cavalo/${n}`); if (!r.ok || !r.body) throw new Error(`${n}: ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); };
/** Tenta de novo quando a rede falha, esperando cada vez mais. */
const teima = async <T>(f: () => Promise<T>) => { for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n > 4) throw e; await new Promise((r) => setTimeout(r, 1000 * 2 ** n)); } };
let acervo: Promise<{ malhas: Malha[]; perto: () => Promise<Malha> }> | null = null;
/** O cavalo de longe, que vem dentro do próprio código: aparece desde o primeiro quadro, e fica se a rede falhar. */
const reserva = () => { const s = atob(RESERVA.dados), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return corta(b.buffer, [[RESERVA.nv, RESERVA.ni]])[0]; };
/** Baixa uma vez só; serve a todas as batalhas da página. */
const carrega = () => (acervo ??= (async () => { const q = await teima(async () => { const r = await fetch("/cavalo/indice.json"); if (!r.ok) throw new Error(`indice: ${r.status}`); return (await r.json()) as Indice; }), l = await teima(() => abre(q.arquivos.longe)); let p: Promise<Malha> | null = null;
  return { malhas: corta(l, q.longe), perto: () => (p ??= teima(() => abre(q.arquivos.perto)).then((b) => corta(b, q.perto)[0]).catch((e) => { p = null; throw e; })) }; })().catch((e) => { acervo = null; throw e; }));

/** Pelagem de um cavalo. `jeito`: 0 lisa, 1 tordilha (rosetas), 2 gateada (listra no dorso e riscas nas canelas), 3 rosilha (fios brancos), 4 de cabeça escura. `marcas`: 1 testa, 2 e 4 mãos (E, D), 8 e 16 pés. */
export interface Pelo { nome: string; pelo: number[]; ponta: number[]; crina: number[]; jeito: number; marcas: number }
const c = (h: number) => new THREE.Color(h).toArray(), PELAGEM: [string, number, number, number, number, number][] = [ // nome, quantos em cem, pelo, pontas, crina, jeito
  ["colorado", 22, 0x693c26, 0x1c1512, 0x17110e, 0], ["gateado", 18, 0xa67c48, 0x241a14, 0x1e1712, 2], ["zaino", 14, 0x3e2418, 0x120e0c, 0x100c0a, 0], ["tordilho", 10, 0xb0aca3, 0x5a5755, 0x8e8a84, 1], ["alazão", 8, 0x7d4e30, 0x6e4429, 0x6f4a30, 0], ["baio", 8, 0xc09a60, 0x2e221a, 0x2a1e16, 0], ["rosilho", 7, 0x85604f, 0x3e2a24, 0x3a2320, 3], ["lobuno", 5, 0x7d756a, 0x24201d, 0x1f1c1a, 4], ["mouro", 4, 0x5f6266, 0x1c1c1e, 0x18181a, 4], ["preto", 4, 0x1f1a17, 0x14110f, 0x0e0c0b, 0]];
/** Sorteia a pelagem pela semente, com as frequências da tropa crioula. */
export function pelagem(seed: number): Pelo {
  const h = (k: number) => (seed * k + 0.137 * k) % 1; let u = h(311) * 100, q = PELAGEM[0]; for (const p of PELAGEM) { q = p; if ((u -= p[1]) < 0) break; }
  const luz = 0.86 + h(97) * 0.3, tinge = (v: number[], s: number) => [v[0] * luz * (1 + s * 0.06), v[1] * luz, v[2] * luz * (1 - s * 0.08)], s = h(53) * 2 - 1, alazao = q[0] === "alazão" ? 1.6 : 1, tem = (k: number, p: number) => h(k) < p * alazao;
  return { nome: q[0], pelo: tinge(c(q[2]), s), ponta: c(q[3]), crina: tinge(c(q[4]), 0), jeito: q[5], marcas: (tem(71, 0.34) ? 1 : 0) | (tem(83, 0.05) ? 2 : 0) | (tem(89, 0.05) ? 4 : 0) | (tem(101, 0.18) ? 8 : 0) | (tem(103, 0.145) ? 16 : 0) };
}

const PARS = `#include <common>
attribute vec4 bi, bw, tom; attribute float solto; attribute float who; uniform highp sampler2D ossos; uniform float hora; varying float vTipo; varying vec3 vRep, vMasc; varying vec4 vPelo, vPonta, vCrina, vMais;
mat4 osso(float i){int x=int(i+.5)*3,y=int(who+.5);return transpose(mat4(texelFetch(ossos,ivec2(x,y),0),texelFetch(ossos,ivec2(x+1,y),0),texelFetch(ossos,ivec2(x+2,y),0),vec4(0.,0.,0.,1.)));}
mat4 pele(){mat4 m=osso(bi.x)*bw.x;if(bw.y>0.)m+=osso(bi.y)*bw.y;if(bw.z>0.)m+=osso(bi.z)*bw.z;if(bw.w>0.)m+=osso(bi.w)*bw.w;return m;}
vec4 ficha(int k){return texelFetch(ossos,ivec2(${NO * 3}+k,int(who+.5)),0);}
vec3 sopro(vec3 p){ float s=solto*solto; if(s<.0005)return vec3(0.); vec4 m=ficha(3); float a=hora*6.3+m.z*37.+p.y*9.+p.x*5.; return s*(vec3(m.x,0.,m.y)*(.65+.35*sin(a))+vec3(sin(a*.73),.5*sin(a*1.31),cos(a*.61))*(.012+.1*length(m.xy))); }`;
const FRAG = `varying float vTipo; varying vec3 vRep, vMasc; varying vec4 vPelo, vPonta, vCrina, vMais;
float hs(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float rd(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z); }
const float RUG[10]=float[10](.74,.72,.62,.45,.38,.95,.98,.6,.12,.7); const float MET[10]=float[10](0.,0.,0.,.75,.65,0.,0.,0.,0.,0.); float seco=1.;
float limiar(int b){ float q=fract(vMais.z*(17.3+float(b)*3.7)); return b==1?(q<.6?.5:q<.85?.3:.12):.36+.42*q; }
/* a bala entra na espádua ou na anca, fora da manta: uma roda irregular que cresce e escorre pela barriga e pela perna */
float ferida(float sg){ float s=vMais.z,q=fract(s*91.3),l=fract(s*37.7)<.5?-1.:1.; vec3 d=vRep-vec3(.25*l,1.+.24*fract(s*53.1),(q<.55?mix(.34,.56,q/.55):mix(-.66,-.36,(q-.55)/.45))); float n=rd(vRep*13.+s*9.),R=.05+.13*sg; float o=smoothstep(R*1.08,R*.88,length(d*vec3(.7,1.,1.))+(n-.5)*.13);
  float corre=step(0.,vRep.x*l)*step(d.y,0.)*smoothstep(-(.12+.75*sg),-.05*sg,d.y+n*.1),w=(rd(vec3(vRep.z*46.,vRep.y*2.5,s*17.))-.5)*.05; float f=smoothstep(.02,.008,abs(d.z+w))+smoothstep(.016,.006,abs(d.z-.055+w*1.6))*.9+smoothstep(.014,.005,abs(d.z+.07-w))*.8; return clamp(max(o,f*corre),0.,1.); }
vec3 pelagem(){
  vec3 p=vRep; float w=length(fwidth(p)),perto=smoothstep(.02,.004,w),jeito=vPelo.a,g=rd(p*11.),tom=vMasc.r*2.;
  vec3 k=vPelo.rgb*(.88+.24*g); float ponta=smoothstep(.12,.88,vMasc.g+(g-.5)*.22);
  if(jeito>.5&&jeito<1.5){ float r=smoothstep(.35,.7,rd(p*vec3(15.,17.,15.)+4.)); float onde=smoothstep(.5,.95,p.y)*smoothstep(1.05,.5,p.z); k*=mix(1.,mix(.58,1.12,r),onde*.8); }
  else if(jeito>1.5&&jeito<2.5){ k=mix(k,vPonta.rgb*1.6,.8*smoothstep(.028,.014,abs(p.x)+(g-.5)*.012)*smoothstep(1.24,1.32,p.y)*smoothstep(.5,.2,p.z)); float z=smoothstep(.55,.8,sin(p.y*88.+g*5.))*smoothstep(.72,.6,p.y)*smoothstep(.34,.42,p.y); ponta=max(ponta,z*.65); }
  else if(jeito>2.5&&jeito<3.5){ float f=mix(.5,step(.52,hs(floor(p*vec3(420.,140.,420.)))),perto); k=mix(k,vec3(.52,.47,.43),f*.42*smoothstep(.95,.7,p.z)*smoothstep(.35,.7,p.y)); }
  else if(jeito>3.5)ponta=max(ponta,.72*smoothstep(.82,1.12,p.z));
  k=mix(k,vPonta.rgb,ponta);
  int m=int(vPonta.a+.5); bool cara=p.z>.85&&p.y>1.05; int b=cara?1:p.z>0.?(p.x<0.?2:4):(p.x<0.?8:16); if((m&b)!=0)k=mix(k,vec3(.72,.67,.58),smoothstep(-.03,.03,vMasc.b+(g-.5)*.05-limiar(b)));
  k*=mix(1.,.86+.28*hs(floor(p*vec3(520.,130.,520.))),perto*.7)*mix(.35,1.,smoothstep(0.,.5,tom))*(1.+.35*max(0.,tom-1.)); return k; }`;
function veste<M extends THREE.Material>(m: M, u: { ossos: { value: THREE.DataTexture }; hora: { value: number } }, esc: number, cor: boolean): M {
  m.onBeforeCompile = (s) => {
    s.uniforms.ossos = u.ossos; s.uniforms.hora = u.hora; const E = esc.toFixed(3); s.vertexShader = s.vertexShader.replace("#include <common>", PARS).replace("#include <beginnormal_vertex>", "mat4 P=pele(); vec3 objectNormal=mat3(P)*normal+vec3(0.,1e-4,0.);").replace("#include <begin_vertex>", `vec3 transformed=(${m instanceof THREE.MeshDepthMaterial ? "pele()" : "P"}*vec4(position*${E},1.)).xyz; transformed+=sopro(position*${E});`);
    if (!cor) return;
    s.vertexShader = s.vertexShader.replace("#include <color_vertex>", `#include <color_vertex>\nvTipo=tom.a*255.; vColor.rgb=tom.rgb*tom.rgb; vMasc=vColor.rgb; vRep=position*${E}; vPelo=ficha(0); vPonta=ficha(1); vCrina=ficha(2); vMais=ficha(3);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${FRAG}`).replace("#include <color_fragment>", `#include <color_fragment>
int tipo=int(vTipo+.5); vec3 cor=vMasc; if(tipo==0)cor=pelagem(); else if(tipo==1)cor=vCrina.rgb*(.2+1.8*vMasc.r)*(.75+.5*rd(vRep*vec3(60.,14.,60.)));
float mancha=rd(vRep*7.+vMais.z*9.),lama=vCrina.a*smoothstep(.75,.12,vRep.y+mancha*.45)*(tipo==8?0.:1.); cor=mix(cor,vec3(.105,.062,.03)*(.8+.4*mancha),clamp(lama,0.,.85)); seco=1.+.5*lama;
float sg=max(0.,vMais.w); if(sg>0.){ float s=ferida(sg)*step(float(tipo),6.5); cor=mix(cor,vec3(.085,.006,.005),s*.88); seco*=1.-.3*s; } if(vMais.w<0.)cor*=1.+vMais.w; diffuseColor.rgb=cor;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(RUG[tipo]*seco,.08,1.);").replace("#include <metalnessmap_fragment>", "float metalnessFactor=MET[tipo];").replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n if(tipo<2)reflectedLight.indirectDiffuse*=1.2;");
  };
  m.customProgramCacheKey = () => `tropilha-${esc}-${cor ? 1 : 0}`; return m;
}

export class Tropilha {
  group = new THREE.Group(); private D: Float32Array; private tex: THREE.DataTexture; private u: { ossos: { value: THREE.DataTexture }; hora: { value: number } }; private mats: Mats; /** Do mais perto ao mais longe; vazio enquanto a malha não chega. */ private lotes: (Lote | null)[] = [null, null, null, null, null]; private pede: (() => void) | null = null; private far = [0, 0, 0, 0]; private vivo = true; private topo = 0;
  constructor(n: number) { this.D = new Float32Array(LINHA * Math.max(16, n)); this.tex = this.textura(); this.u = { ossos: { value: this.tex }, hora: { value: 0 } }; this.group.name = "tropilha";
    const m = <M extends THREE.Material>(q: M, cor = false) => veste(q, this.u, RESERVA.esc, cor), lado = { side: THREE.DoubleSide };
    this.mats = { cor: m(new THREE.MeshStandardMaterial({ vertexColors: true, ...lado }), true), sombra: m(new THREE.MeshDepthMaterial(lado)), normal: m(new THREE.MeshNormalMaterial({ ...lado, blending: THREE.NoBlending })) }; this.troca(4, reserva());
  }
  private troca(k: number, q: Malha) { const g = geometria(q), v = this.lotes[k]; g.setAttribute("solto", new THREE.InterleavedBufferAttribute((g.getAttribute("normal") as THREE.InterleavedBufferAttribute).data, 1, 11, true)); const l = (this.lotes[k] = new Lote(g, this.mats, this.D.length / LINHA)); this.group.add(l.m); if (v) { this.group.remove(v.m); v.g.dispose(); } }
  private textura() { const t = new THREE.DataTexture(this.D, W, this.D.length / LINHA, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }
  async liga() {
    const { malhas, perto } = await carrega(); if (!this.vivo) return; malhas.forEach((q, k) => this.troca(k + 1, q));
    this.pede = () => { this.pede = null; this.deperto = perto().then((q) => { if (this.vivo) this.troca(0, q); }).catch((e) => console.warn("cavalo de perto:", e)); };
  }
  /** A malha de perto só é pedida quando o primeiro cavalo chega à distância dela. */ traz() { this.pede?.(); return this.deperto; }
  private deperto: Promise<void> | null = null;
  dispose() { this.vivo = false; this.tex.dispose(); }
  /** Garante espaço para `n` cavalos; o que já estava escrito continua valendo. */
  cabe(n: number) { if (n * LINHA <= this.D.length) return; const v = this.D; this.D = new Float32Array(LINHA * Math.ceil(n * 1.5)); this.D.set(v); this.tex.dispose(); this.tex = this.u.ossos.value = this.textura(); }
  comeca(hora: number) { this.u.hora.value = hora; this.topo = 0; this.far = LOD.top ? [12, 30, 60, 110] : LOD.hi ? [7, 20, 42, 75] : [0, 8, 22, 50]; for (const l of this.lotes) if (l) l.n = 0; }
  poe(i: number, d: number) { const F = this.far, k = d < F[0] ? 0 : d < F[1] ? 1 : d < F[2] ? 2 : d < F[3] ? 3 : 4; if (!k && !this.lotes[0]) this.pede?.(); for (let n = k; n < 5; n++) { const l = this.lotes[n]; if (l) { l.add(i); break; } } if (i >= this.topo) this.topo = i + 1; }
  acaba() { for (const l of this.lotes) l?.fecha(); if (this.topo) this.tex.needsUpdate = true; }
  /** Matrizes dos ossos no mundo (`quadros`) → matrizes da pele, já descontado o repouso. */
  ossos(i: number, F: Float32Array, k: number) {
    const D = this.D; let d = i * LINHA; for (let b = 0; b < NO; b++) { const o = b * 12, rx = REST[o + 3], ry = REST[o + 7], rz = REST[o + 11]; for (let r = 0; r < 12; r += 4, d += 4) { const X = F[o + r] * k, Y = F[o + r + 1] * k, Z = F[o + r + 2] * k, a = X * REST[o] + Y * REST[o + 1] + Z * REST[o + 2], e = X * REST[o + 4] + Y * REST[o + 5] + Z * REST[o + 6], g = X * REST[o + 8] + Y * REST[o + 9] + Z * REST[o + 10]; D[d] = a; D[d + 1] = e; D[d + 2] = g; D[d + 3] = F[o + r + 3] - a * rx - e * ry - g * rz; } }
  }
  /** Pelagem e estado. `barro` de 0 a 1; `vento`: para onde a crina é soprada, em metros na ponta; `sangue` de 0 a 1, ou negativo quando o corpo está queimado. */
  ficha(i: number, p: Pelo, barro: number, vx: number, vz: number, seed: number, sangue: number) { const D = this.D, o = i * LINHA + NO * 12; for (let e = 0; e < 3; e++) { D[o + e] = p.pelo[e]; D[o + 4 + e] = p.ponta[e]; D[o + 8 + e] = p.crina[e]; } D[o + 3] = p.jeito; D[o + 7] = p.marcas; D[o + 11] = barro; D[o + 12] = vx; D[o + 13] = vz; D[o + 14] = seed; D[o + 15] = sangue; }
}
