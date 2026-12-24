// Personagens novos: os corpos do estudo, com ossos e pele que dobra, no lugar das peças rígidas dos originais.
// Nada muda na simulação nem nas poses. O jogo continua a mover o soldado original; aqui, as posições das peças dele (tronco, coxa, canela, braço…) viram 19 ossos por homem,
// gravados numa textura que a placa de vídeo lê para dobrar uma malha só. As malhas vêm prontas de public/homens (scripts/assar-homens.mjs) e só são baixadas quando a opção é ligada.
import * as THREE from "three";
import type { Soldier } from "../sim/types";
import { LOD } from "./detail";

/** Camada dos corpos com ossos: o sombreado de cantos os desenha à parte, com um material que conhece os ossos. */
export const OSSOS = 3;
const NB = 19, W = NB * 3 + 4, LINHA = W * 4, TH = 0.45, SH = 0.46, UA = 0.29, FA = 0.28, CAN = SH - 0.075;
export type Cab = [number, number][];
interface Indice { esc: number; ossos: number[][][]; figuras: Record<string, { perto: Cab; longe: Cab; pele: number[]; cabelo: number[]; rosto: number[] }>; armas: Record<string, { cab: Cab; esc: number }> }
export interface Malha { v: ArrayBuffer; i: Uint16Array }
/** Onde estão as peças de um corpo: a matriz da peça `k` começa em `a[k][o[k] * 16]`. A ordem é a de `Soldiers.body()`. */
export interface Fonte { a: Float32Array[]; o: Int32Array }
/** Aparência de quem já caiu, guardada junto do corpo. */
export interface Cara { f: number; pele: number[]; cabelo: number[]; lx: number; ly: number; /** Largura e comprimento do nariz, lábios, sobrancelha, tom da íris e caimento do olho. */ tracos: number[] }
const T = 0, SK = 1, HAT = 2, THI = 3, SHI = 4, UAR = 5, FAR = 6, HEAD = 7;
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const abre = async (nome: string) => { const r = await fetch(`/homens/${nome}`); if (!r.ok || !r.body) throw new Error(`${nome}: ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); };
export const corta = (b: ArrayBuffer, cab: Cab) => { let o = 0; return cab.map(([nv, ni]): Malha => { const v = b.slice(o, (o += nv * 24)), i = new Uint16Array(b.slice(o, o + ni * 2)); o += ni * 2; o += (4 - (o % 4)) % 4; return { v, i }; }); };
let acervo: Promise<{ idx: Indice; malhas: Map<string, Malha[]> }> | null = null;
/** Baixa uma vez só; serve a todas as batalhas da página. */
const carrega = () => (acervo ??= (async () => {
  const r = await fetch("/homens/indice.json"); if (!r.ok) throw new Error(`indice: ${r.status}`); const idx = (await r.json()) as Indice, malhas = new Map<string, Malha[]>();
  await Promise.all([...Object.entries(idx.figuras).map(async ([n, f]) => { malhas.set(n, corta(await abre(n + ".bin"), f.longe)); }), ...Object.entries(idx.armas).map(async ([n, f]) => { malhas.set("arma-" + n, corta(await abre(`arma-${n}.bin`), f.cab)); })]);
  return { idx, malhas };
})().catch((e) => { acervo = null; throw e; }));

/** Rugosidade e metal por tipo: pano, pele, cabelo, couro, metal, latão, madeira, olho. */
const TINTA = "const float RUG[8]=float[8](.92,.58,.7,.55,.42,.36,.6,.18);const float MET[8]=float[8](0.,0.,0.,0.,.5,.6,0.,0.);";
/** Rosto desenhado ponto a ponto, no lugar de repouso da cabeça: a malha tem poucos pontos para caber olho, sobrancelha e boca.
 *  `vOlho`: abertura de cada olho e direção do olhar. `vTraco`: nariz (largura, comprimento), lábios e sobrancelha. `vIris`: tom e caimento. `a` é a meia largura do ponto na tela: de longe, cada traço se dilui em vez de cintilar. */
const ROSTO = `varying vec3 vRep; varying vec4 vOlho, vTraco; varying vec2 vIris; varying float vTom; float molhado=0.;
float risco(float d,float w,float a){ return (1.-smoothstep(max(0.,w-a),w+a,abs(d)))*min(1.,1.7*w/(w+a)); }
vec3 rosto(vec3 pele){
  vec3 p=vRep; float X=abs(p.x),y=p.y-.6878,a=clamp(length(fwidth(p))*.6,.0002,.02); if(p.z<.02||y<-.1||y>.05||X>.07)return pele;
  float longe=smoothstep(.02,.008,a),frente=smoothstep(.02,.034,p.z); vec3 c=pele;
  float nw=vTraco.x,ny=-.0325*vTraco.y,lb=.4+.6*vTraco.z,br=vTraco.w;
  float t=(X-.0115)/.0365,sy=.0186+.0036*sin(clamp(t*1.1,0.,1.)*2.35),hf=.0043*br*(1.-.55*clamp(t,0.,1.)),so=risco(y-sy,hf,a)*smoothstep(-.06,.12,t)*smoothstep(1.06,.85,t);
  so*=mix(.72+.28*fract(sin(dot(floor(vec2(X*900.+y*1400.,y*260.)),vec2(12.9898,78.233)))*43758.5453),.86,smoothstep(.0004,.0016,a));
  float lx=X/.0235,alto=-.0545-X*.24+.0012*exp(-pow2((X-.005)/.003)),bx=-.0632-.0088*lb*sqrt(max(0.,1.-lx*lx)),la=smoothstep(-.0012-a,.0008+a,min(min(alto-y,y-bx),.0245-X));
  c=mix(c,pele*vec3(.8,.55,.55),la*.85); c*=1.-.6*risco(y+.0626,.0011,a)*smoothstep(.0265,.021,X);
  c*=1.-.72*exp(-pow2((X-.0066*nw)/(.0032+a*.4))-pow2((y-ny+.0093)/(.0026+a*.4)));
  c*=1.-.22*exp(-pow2((X-.0315)/.017)-pow2((y+.001)/.011));
  c*=1.-.14*smoothstep(.0035+a,0.,abs(X-.021-(-.036-y)*.55))*smoothstep(-.058,-.05,y)*smoothstep(-.03,-.038,y);
  c*=mix(vec3(1.),vec3(1.1,.93,.93),exp(-pow2((X-.04)/.018)-pow2((y+.026)/.016)));
  c=mix(c,vec3(.022,.015,.011),so*.88);
  // olho: a pálpebra de cima desce com a abertura; fechado, sobra a linha dos cílios
  vec2 q=vec2(X-.0315,y); if(abs(q.x)<.026&&abs(q.y)<.02){
    float ab=clamp(p.x>0.?vOlho.x:vOlho.y,0.,1.),u=q.x/.0142,w=max(0.,1.-u*u),ax=q.x*vIris.y,baixo=ax-.0041*pow(w,.8),cima=mix(baixo+.0004,ax+.0046*pow(w,.62),ab),f=max(max(q.y-cima,baixo-q.y),(abs(u)-1.)*.012);
    float dentro=(1.-smoothstep(-a,a,f))*smoothstep(0.,.12,ab)*min(1.,1.5*.0044/(.0044+a*.5)); vec2 g=q-vec2(vOlho.z*sign(p.x)*.0046,.0003+vOlho.w*.0022); float r=length(g),ang=atan(g.y,g.x);
    vec3 branco=vec3(.47,.42,.37)*(1.-.35*smoothstep(.007,.0135,abs(q.x)))*(1.-.45*smoothstep(-.004,.001,q.y-cima)),iris=mix(vec3(.05,.024,.013),vec3(.19,.115,.05),vIris.x)*(.85+.3*sin(ang*23.)*sin(ang*7.))*mix(1.5,.8,smoothstep(-.003,.004,g.y));
    vec3 o=mix(iris,branco,smoothstep(.0061-a,.0061+a,r)); o=mix(o,vec3(.012,.008,.006),risco(r-.006,.0007,a)*.7); o=mix(vec3(.004),o,smoothstep(.0025-a,.0025+a,r));
    o+=vec3(.55)*risco(length(q-vec2(-.0019*sign(p.x),.0021)),.0008,a)*step(q.y,cima);
    float canto=smoothstep(1.12,.9,abs(u)),cil=risco(q.y-cima-.0003,.0011,a)*canto,bas=risco(q.y-baixo,.0006,a)*smoothstep(1.05,.8,abs(u)),dobra=risco(q.y-ax-.0034-.0046*pow(w,.62),.0008,a)*smoothstep(1.1,.7,abs(u))*ab;
    vec3 fora=c*(1.-.35*dobra); fora=mix(fora,vec3(.012,.008,.006),cil*.9); fora=mix(fora,pele*.45,bas*.7*ab);
    c=mix(fora,o,dentro); c=mix(c,vec3(.012,.008,.006),cil*.9*dentro); molhado=dentro*(1.-cil)*frente*longe; }
  return mix(pele,c,frente*mix(.6,1.,longe)); }`;
const PARS = `#include <common>
attribute vec4 bi, bw, tom; varying float vTipo; varying vec3 vRep; varying vec4 vOlho, vTraco; varying vec2 vIris; varying float vTom;
#ifdef OSSOS
attribute float who; uniform highp sampler2D ossos;
mat4 osso(float i){int x=int(i+.5)*3,y=int(who+.5);return transpose(mat4(texelFetch(ossos,ivec2(x,y),0),texelFetch(ossos,ivec2(x+1,y),0),texelFetch(ossos,ivec2(x+2,y),0),vec4(0.,0.,0.,1.)));}
mat4 pele(){mat4 m=osso(bi.x)*bw.x;if(bw.y>0.)m+=osso(bi.y)*bw.y;if(bw.z>0.)m+=osso(bi.z)*bw.z;if(bw.w>0.)m+=osso(bi.w)*bw.w;return m;}
vec3 dorso(vec3 p){if(bi.x<1.5&&p.y>0.&&p.z<-.135&&texelFetch(ossos,ivec2(${NB * 3},int(who+.5)),0).a>2.)p.z=-.135;return p;} // leva alguém às costas: a mochila some, achatada no dorso
#endif`;
function veste<M extends THREE.Material>(m: M, u: { value: THREE.DataTexture } | null, esc: number, cor: boolean): M {
  if (u) m.defines = { ...m.defines, OSSOS: 1 };
  m.onBeforeCompile = (s) => {
    if (u) s.uniforms.ossos = u;
    s.vertexShader = s.vertexShader.replace("#include <common>", PARS);
    if (u) s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", "mat4 P=pele(); vec3 objectNormal=mat3(P)*normal+vec3(0.,1e-4,0.);").replace("#include <begin_vertex>", `vec3 transformed=(${m instanceof THREE.MeshDepthMaterial ? "pele()" : "P"}*vec4(dorso(position*${esc.toFixed(3)}),1.)).xyz;`);
    else s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed=position*${esc.toFixed(3)};`);
    if (!cor) return;
    s.vertexShader = s.vertexShader.replace("#include <color_vertex>", `#include <color_vertex>
vTipo=tom.a*255.; vColor.rgb=tom.rgb*tom.rgb; vRep=position*${esc.toFixed(3)}; vOlho=vec4(1.,1.,0.,0.); vTraco=vec4(1.); vIris=vec2(.2,.05); vTom=1.;
${u ? `{ vec4 a=texelFetch(ossos,ivec2(${NB * 3},int(who+.5)),0),b=texelFetch(ossos,ivec2(${NB * 3 + 1},int(who+.5)),0); if(vTipo>.5&&vTipo<1.5){ vColor.rgb*=a.rgb; if(vRep.y>.55){ vec4 d=texelFetch(ossos,ivec2(${NB * 3 + 3},int(who+.5)),0); vOlho=texelFetch(ossos,ivec2(${NB * 3 + 2},int(who+.5)),0); vTraco=vec4(d.xyz,b.w); vIris=vec2(fract(d.w),floor(d.w)*.01); } } else if(vTipo>1.5&&vTipo<2.5)vColor.rgb*=b.rgb; vTom=a.a>2.?a.a-4.:a.a; vColor.rgb*=vTom; }` : ""}`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vTipo; ${TINTA}\n${ROSTO}`).replace("#include <color_fragment>", "#include <color_fragment>\n int tipo=int(vTipo+.5); if(tipo==1){ diffuseColor.rgb=rosto(diffuseColor.rgb/vTom)*vTom; molhado*=vTom; }")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(RUG[tipo],.2,molhado);").replace("#include <metalnessmap_fragment>", "float metalnessFactor=MET[tipo];")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n if(tipo==1)reflectedLight.indirectDiffuse*=1.35;"); // a pele recebe mais do céu: o rosto fica à sombra da aba
  };
  m.customProgramCacheKey = () => `corpos-${u ? 1 : 0}-${esc}-${cor ? 1 : 0}`; return m;
}

/** Uma figura num nível: a malha e a lista de quem a usa neste quadro. */
export class Lote { who: THREE.InstancedBufferAttribute; n = 0; m: THREE.Mesh; g: THREE.InstancedBufferGeometry;
  constructor(base: THREE.BufferGeometry, mats: Mats, cap = 32) {
    const g = (this.g = new THREE.InstancedBufferGeometry()); for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); this.who = this.cria(cap);
    const m = (this.m = new THREE.Mesh(g, mats.cor)); m.customDepthMaterial = mats.sombra; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; m.layers.enable(OSSOS); m.userData.normal = mats.normal;
  }
  private cria(cap: number) { const w = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); w.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute("who", w); return w; }
  add(i: number) { if (this.n === this.who.count) { const a = this.who.array; this.g.dispose(); this.who = this.cria(this.n * 2); (this.who.array as Float32Array).set(a as Float32Array); } (this.who.array as Float32Array)[this.n++] = i; }
  fecha() { this.m.visible = this.n > 0; this.g.instanceCount = this.n; if (this.n) this.who.needsUpdate = true; }
}
export interface Mats { cor: THREE.Material; sombra: THREE.Material; normal: THREE.Material }
/** Arma na mão: de perto, a do estudo; de longe, a original, que tem poucas faces. */
interface Arma { perto: THREE.InstancedMesh; longe: THREE.InstancedMesh; np: number; nl: number }
interface Fig { nome: string; lotes: (Lote | null)[]; pele: number[]; cabelo: number[]; rosto: number[]; malhas: Malha[]; pedindo: boolean }
const BRANCO = [1, 1, 1];
const ARMAS = ["minie", "brownbess", "sabre", "pa", "lanca-br", "lanca-py"] as const;
export type NomeArma = (typeof ARMAS)[number];

export class Corpos {
  group = new THREE.Group(); pronto = false; private figs: Fig[] = []; private por = new Map<string, number>(); private armas = new Map<NomeArma, Arma>();
  private D: Float32Array; private tex: THREE.DataTexture; private u: { value: THREE.DataTexture }; private mats!: Mats; private matArma!: THREE.Material; private esc = 1.25;
  private RR = new Float32Array(NB * 9); private RO = new Float32Array(NB * 3); // repouso de cada osso: eixos e origem
  private R = new Float32Array(9); private base = 0; private topo = 0; private vivo = true;
  private far = [0, 0, 0, 0];
  constructor(n: number) { this.D = new Float32Array(LINHA * (n + 400)); this.tex = this.textura(); this.u = { value: this.tex }; this.group.name = "corpos"; }
  private textura() { const t = new THREE.DataTexture(this.D, W, this.D.length / LINHA, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }

  async liga(velhas: () => Record<NomeArma, THREE.BufferGeometry>, metal: THREE.Material) {
    const { idx, malhas } = await carrega(); if (this.pronto || !this.vivo) return; this.esc = idx.esc;
    idx.ossos.forEach(([o, X, Y, Z], b) => { this.RO.set(o, b * 3); this.RR.set([...X, ...Y, ...Z], b * 9); }); for (const [b, q] of [[15, 2], [17, 5], [18, 8]]) { this.RO.copyWithin(b * 3, q * 3, q * 3 + 3); this.RR.copyWithin(b * 9, q * 9, q * 9 + 9); }
    this.mats = { cor: veste(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.u, idx.esc, true), sombra: veste(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), this.u, idx.esc, false), normal: veste(new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending }), this.u, idx.esc, false) };
    for (const [nome, f] of Object.entries(idx.figuras)) { this.por.set(nome, this.figs.length); this.figs.push({ nome, lotes: [null, null, null, null, null], pele: f.pele, cabelo: f.cabelo, rosto: f.rosto ?? [1, 1, 1, 1, 0.17], malhas: [null as unknown as Malha, ...malhas.get(nome)!], pedindo: false }); }
    const old = velhas(); metal = this.matArma = Object.assign(metal.clone(), { side: THREE.DoubleSide });
    for (const n of ARMAS) { const g = solta(malhas.get("arma-" + n)![0], idx.esc * idx.armas[n].esc), mk = (q: THREE.BufferGeometry, cap: number) => { const m = new THREE.InstancedMesh(q, metal, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.group.add(m); return m; }; this.armas.set(n, { perto: mk(g, 64), longe: mk(old[n], 64), np: 0, nl: 0 }); }
    this.pronto = true;
  }
  dispose() { this.vivo = false; this.tex.dispose(); }

  /** Que figura veste cada homem. Quem é numeroso tem mais de um rosto. */
  figura(s: Soldier): number {
    const l = s.side ? "py" : "br", v = Math.floor((s.seed * 613) % 1 * 6), n = s.gunner ? "artilheiro" : s.runner ? "cartuchos" : s.porter ? "carregador" : s.medic ? "padioleiro" : s.c.band ? "musico" : s.c.cav ? "cavalaria" : s.rank === 1 ? "oficial" : s.c.eng ? "engenheiro" : s.side ? ["infante", "infante-2", "infante-3"][v % 3] : /V\.P/.test(s.c.b.short) ? ["voluntario", "voluntario-2"][v % 2] : ["fuzileiro", "fuzileiro-2", "fuzileiro-3"][v % 3];
    return this.por.get(`${l}-${n}`) ?? 0;
  }
  /** Tom de pele, cor do cabelo e formato da cabeça: cada homem tem os seus. */
  cara(s: Soldier, pele: THREE.Color): Cara {
    const f = this.figura(s), F = this.figs[f], mix = (b: number, c: number) => 1 + (Math.min(2.2, Math.max(0.45, c / Math.max(b, 0.004))) - 1) * 0.55, h = 0.75 + ((s.seed * 7919) % 1) ** 2 * 1.3;
    return { f, pele: [mix(F.pele[0], pele.r), mix(F.pele[1], pele.g), mix(F.pele[2], pele.b)], cabelo: [h, h, h], lx: 0.96 + ((s.seed * 331) % 1) * 0.08, ly: 0.965 + ((s.seed * 577) % 1) * 0.07, tracos: [F.rosto[0], F.rosto[1], F.rosto[2], F.rosto[3] * (0.85 + ((s.seed * 211) % 1) * 0.3), Math.min(0.95, Math.max(0, (F.rosto[4] - 0.12) * 2.6) + ((s.seed * 983) % 1) ** 3 * 0.5), 1 + Math.floor(((s.seed * 449) % 1) * 11)] };
  }

  // ---------- um quadro ----------
  comeca() {
    this.far = LOD.top ? [13, 38, 95, 150] : LOD.hi ? [0, 24, 70, 115] : [0, 6, 32, 65]; this.topo = 0;
    for (const f of this.figs) for (const l of f.lotes) if (l) l.n = 0; for (const a of this.armas.values()) a.np = a.nl = 0;
  }
  poe(lugar: number, f: number, d: number) {
    const F = this.figs[f]; let k = d < this.far[0] ? 0 : d < this.far[1] ? 1 : d < this.far[2] ? 2 : d < this.far[3] ? 3 : 4; if (k === 0 && !F.malhas[0]) { this.pede(F); k = 1; }
    const l = (F.lotes[k] ??= this.lote(F.malhas[k], F.nome.endsWith("-oficial"))); l.add(lugar); if (lugar >= this.topo) this.topo = lugar + 1;
  }
  /** Tira da farda o tubo (lâmina, couro e punho) que fazia as vezes de bainha e atravessava as pernas: a de verdade é desenhada à parte, com a espada. */
  private semTubo(g: THREE.BufferGeometry) {
    const p = g.attributes.position, I = g.index!, N = p.count, pai = Int32Array.from({ length: N }, (_, i) => i), raiz = (i: number) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, igual = new Map<string, number>(), a = [-0.13, 0.036, -0.019], b = [0.225, -0.6, 0.029], fora = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const k = p.getX(i).toFixed(4) + p.getY(i).toFixed(4) + p.getZ(i).toFixed(4), o = igual.get(k); if (o === undefined) igual.set(k, i); else pai[raiz(i)] = raiz(o); }
    for (let i = 0; i < I.count; i += 3) { pai[raiz(I.getX(i))] = raiz(I.getX(i + 1)); pai[raiz(I.getX(i + 1))] = raiz(I.getX(i + 2)); }
    const L2 = b[0] ** 2 + b[1] ** 2 + b[2] ** 2; for (let i = 0; i < N; i++) { const r = raiz(i), x = p.getX(i) - a[0], y = p.getY(i) - a[1], z = p.getZ(i) - a[2], u = (x * b[0] + y * b[1] + z * b[2]) / L2, d = Math.hypot(x - b[0] * u, y - b[1] * u, z - b[2] * u); if (d > 0.08 || u < -0.05) fora[r] = 1; }
    for (let i = 0; i < I.count; i += 3) { if (!fora[raiz(I.getX(i))]) { I.setX(i + 1, I.getX(i)); I.setX(i + 2, I.getX(i)); } } return g;
  }
  private lote(m: Malha, oficial = false) { const g = geometria(m), l = new Lote(oficial ? this.semTubo(g) : g, this.mats); this.group.add(l.m); return l; }
  private pede(F: Fig) { if (F.pedindo) return; F.pedindo = true; void (async () => { try { const { idx } = await carrega(); F.malhas[0] = corta(await abre(F.nome + "-perto.bin"), idx.figuras[F.nome].perto)[0]; } catch (e) { console.warn("corpo de perto:", e); } })(); }
  arma(n: NomeArma, m: Float32Array, o: number, d: number) {
    const A = this.armas.get(n)!, perto = d < (LOD.top ? 40 : LOD.hi ? 22 : 9); let im = perto ? A.perto : A.longe; const i = perto ? A.np++ : A.nl++;
    if (i === im.instanceMatrix.count) { const q = new THREE.InstancedMesh(im.geometry, this.matArma, i * 2); (q.instanceMatrix.array as Float32Array).set(im.instanceMatrix.array as Float32Array); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; this.group.remove(im); im.dispose(); this.group.add(q); if (perto) A.perto = q; else A.longe = q; im = q; }
    const a = im.instanceMatrix.array as Float32Array; for (let k = 0; k < 16; k++) a[i * 16 + k] = m[o + k];
  }
  acaba() {
    for (const f of this.figs) for (const l of f.lotes) l?.fecha();
    for (const a of this.armas.values()) for (const [m, n] of [[a.perto, a.np], [a.longe, a.nl]] as const) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; }
    if (this.topo) { this.tex.needsUpdate = true; }
  }
  /** Garante espaço para `n` corpos; ao crescer, tudo é reenviado. */
  cabe(n: number) { if (n * LINHA <= this.D.length) return; const v = this.D; this.D = new Float32Array(LINHA * Math.ceil(n * 1.5)); this.D.set(v); this.tex.dispose(); this.tex = this.u.value = this.textura(); }

  /** Eixos em `R`, origem (x, y, z) e tamanho `k` → matriz do osso `b`, já descontado o repouso. */
  private grava(b: number, x: number, y: number, z: number, k: number, sx = 1, sy = 1, sz = 1) {
    const { R, RR, RO, D } = this, q = b * 9, p = b * 3, d = this.base + b * 12, rx = RO[p], ry = RO[p + 1], rz = RO[p + 2];
    for (let r = 0; r < 3; r++) { const X = R[r] * sx * k, Y = R[3 + r] * sy * k, Z = R[6 + r] * sz * k, a = X * RR[q] + Y * RR[q + 3] + Z * RR[q + 6], c = X * RR[q + 1] + Y * RR[q + 4] + Z * RR[q + 7], e = X * RR[q + 2] + Y * RR[q + 5] + Z * RR[q + 8]; D[d + r * 4] = a; D[d + r * 4 + 1] = c; D[d + r * 4 + 2] = e; D[d + r * 4 + 3] = (r === 0 ? x : r === 1 ? y : z) - a * rx - c * ry - e * rz; }
  }
  /** Osso sumido: tudo o que ele puxa se recolhe a um ponto. */
  private some(b: number, x: number, y: number, z: number) { const d = this.base + b * 12, D = this.D; D.fill(0, d, d + 12); D[d + 3] = x; D[d + 7] = y; D[d + 11] = z; }
  /** Eixos a partir de Y e de um X aproximado. */
  private eixos(xx: number, xy: number, xz: number, yx: number, yy: number, yz: number) {
    const R = this.R; let l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l; const d = xx * yx + xy * yy + xz * yz; xx -= yx * d; xy -= yy * d; xz -= yz * d; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    R[0] = xx; R[1] = xy; R[2] = xz; R[3] = yx; R[4] = yy; R[5] = yz; R[6] = xy * yz - xz * yy; R[7] = xz * yx - xx * yz; R[8] = xx * yy - xy * yx;
  }
  private J = new Float64Array(9); // meio, ponta e eixo da dobra
  private ik(ax: number, ay: number, az: number, tx: number, ty: number, tz: number, l1: number, l2: number, px: number, py: number, pz: number) {
    const J = this.J; let x = tx - ax, y = ty - ay, z = tz - az, L = Math.hypot(x, y, z) || 1e-6; const ux = x / L, uy = y / L, uz = z / L; L = Math.min(L, (l1 + l2) * 0.999); L = Math.max(L, Math.abs(l1 - l2) * 1.05);
    const d = px * ux + py * uy + pz * uz; px -= ux * d; py -= uy * d; pz -= uz * d; const m = Math.hypot(px, py, pz) || 1; px /= m; py /= m; pz /= m; const c = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - c * c));
    J[0] = ax + ux * c + px * h; J[1] = ay + uy * c + py * h; J[2] = az + uz * c + pz * h; x = ax + ux * L; y = ay + uy * L; z = az + uz * L; J[3] = x; J[4] = y; J[5] = z; J[6] = uz * py - uy * pz; J[7] = ux * pz - uz * px; J[8] = uy * px - ux * py;
  }

  /** Converte as peças de um corpo em ossos. `solto`: morto, ferido ou deitado, sem pé no chão; `g`: matriz da arma que ele empunha, ou -1. */
  /** Quanto cada mão (esquerda, direita) está sobre a orelha: a palma se vira para a cabeça. */
  readonly orelha = [0, 0];
  /** Haste agarrada: a mão se fecha com o cabo passando pela palma. */
  cabo: { d: { x: number; y: number; z: number }; m: { x: number; y: number; z: number }[]; w: number[]; pol: number[] } | null = null;
  /** Quanto a mão direita está em aceno: braço no alto com a palma para a frente; ao descer, palma para o chão. */
  aceno = 0;
  /** Quanto a mão direita está pousada em algo (o ombro de um camarada): o pulso dobra e a palma se deita sobre ele. */
  pousa = 0;
  /** Quanto o pé esquerdo está adiantado para o lado, de apoio: a ponta se vira para lá. */
  pisa = 0;
  /** A mão direita soca a carga: fecha-se na vareta, paralela ao cano. */
  soca = false;
  /** Abertura do olho esquerdo e do direito, de 0 a 1; para onde ele olha: `alvo` no mundo ou, sem alvo, `x` e `y` de -1 a 1. */
  readonly olho = { e: 1, d: 1, x: 0, y: 0, alvo: null as { x: number; y: number; z: number } | null };
  /** Tempo do quadro e último giro das mãos que lidam com a haste: o pulso não vira de uma vez. */
  dt = 0; private rolo = new Map<number, number>();
  /** Leva alguém às costas: desenha-se sem mochila. */ livre = false;
  ossos(lugar: number, S: Fonte, solto: boolean, cai: boolean, G: Float32Array | null, g: number, c: Cara, tom: number) {
    this.base = lugar * LINHA; const { R, J, D } = this, t = S.a[T], o = S.o[T] * 16, k = Math.hypot(t[o], t[o + 1], t[o + 2]), i = 1 / k;
    const Xx = t[o] * i, Xy = t[o + 1] * i, Xz = t[o + 2] * i, Yx = t[o + 4] * i, Yy = t[o + 5] * i, Yz = t[o + 6] * i, Zx = t[o + 8] * i, Zy = t[o + 9] * i, Zz = t[o + 10] * i, hx = t[o + 12], hy = t[o + 13], hz = t[o + 14];
    R[0] = Xx; R[1] = Xy; R[2] = Xz; R[3] = Yx; R[4] = Yy; R[5] = Yz; R[6] = Zx; R[7] = Zy; R[8] = Zz; this.grava(1, hx, hy, hz, k);
    // bacia: no corpo que cai, a da física; em quem está de pé, inclina-se só em parte com o tronco, para a cintura dobrar
    const sk = S.a[SK], so = S.o[SK] * 16; let bx = sk[so] * i, by = sk[so + 1] * i, bz = sk[so + 2] * i, ux = sk[so + 4] * i, uy = sk[so + 5] * i, uz = sk[so + 6] * i;
    if (!cai) { const w = 0.35 + 0.65 * ss(0.62, 1.05, Math.acos(Math.min(1, Math.max(-1, Yy)))), v = 1 - w; bx = bx * v * 0.7 + Xx * (1 - v * 0.7); by = by * v * 0.7 + Xy * (1 - v * 0.7); bz = bz * v * 0.7 + Xz * (1 - v * 0.7); ux = Yx * w; uy = Yy * w + v; uz = Yz * w; }
    this.eixos(bx, by, bz, ux, uy, uz); bx = R[0]; by = R[1]; bz = R[2]; ux = R[3]; uy = R[4]; uz = R[5]; const fx = R[6], fy = R[7], fz = R[8]; this.grava(0, hx, hy, hz, k);
    // cabeça e chapéu
    const nx = hx + (Yx * 0.56 - Zx * 0.012) * k, ny = hy + (Yy * 0.56 - Zy * 0.012) * k, nz = hz + (Yz * 0.56 - Zz * 0.012) * k, h = S.a[HEAD], ho = S.o[HEAD] * 16, cab = Math.hypot(h[ho], h[ho + 1], h[ho + 2]) > 0.1, ch = S.a[HAT], co = S.o[HAT] * 16, tem = Math.hypot(ch[co], ch[co + 1], ch[co + 2]) > 0.1;
    if (cab) for (let e = 0; e < 3; e++) for (let r = 0; r < 3; r++) R[e * 3 + r] = h[ho + e * 4 + r] * i;
    { const q = this.base + NB * 12 + 8, O = this.olho; let gx = O.x, gy = O.y; if (O.alvo && cab) { const x = O.alvo.x - nx, y = O.alvo.y - ny, z = O.alvo.z - nz, f = x * R[6] + y * R[7] + z * R[8], l = Math.hypot(x, y, z) || 1; if (f > 0.2 * l) { gx = Math.max(-1, Math.min(1, ((x * R[0] + y * R[1] + z * R[2]) / f) * 1.6)); gy = Math.max(-1, Math.min(1, ((x * R[3] + y * R[4] + z * R[5]) / f) * 1.6)); } }
      D[q] = O.e; D[q + 1] = O.d; D[q + 2] = gx; D[q + 3] = gy; D[q + 4] = c.tracos[0]; D[q + 5] = c.tracos[1]; D[q + 6] = c.tracos[2]; D[q + 7] = c.tracos[5] + c.tracos[4]; }
    if (cab) this.grava(2, nx, ny, nz, k, c.lx, c.ly, 1); else this.some(2, nx, ny, nz);
    if (!tem) this.some(15, nx, ny, nz); else if (cab && Math.hypot(ch[co + 12] - h[ho + 12], ch[co + 13] - h[ho + 13], ch[co + 14] - h[ho + 14]) < 0.03) this.grava(15, nx, ny, nz, k, c.lx, c.ly, 1);
    else { for (let e = 0; e < 3; e++) for (let r = 0; r < 3; r++) R[e * 3 + r] = ch[co + e * 4 + r] * i; this.grava(15, ch[co + 12], ch[co + 13], ch[co + 14], k); }
    // arma: origem e eixos
    let gx = 0, gy = 0, gz = 0, ax = 0, ay = 0, az = 0, vx = 0, vy = 0, vz = 0; const arm = G !== null && g >= 0 && Math.hypot(G[g], G[g + 1], G[g + 2]) > 0.1; if (arm) { gx = G![g + 12]; gy = G![g + 13]; gz = G![g + 14]; vx = G![g + 4] * i; vy = G![g + 5] * i; vz = G![g + 6] * i; ax = G![g + 8] * i; ay = G![g + 9] * i; az = G![g + 10] * i; }
    for (let e = 0; e < 2; e++) {
      const d = e ? 1 : -1, q = 3 + e * 3, sx = hx + (Xx * 0.185 * d + Yx * 0.47 - Zx * 0.005) * k, sy = hy + (Xy * 0.185 * d + Yy * 0.47 - Zy * 0.005) * k, sz = hz + (Xz * 0.185 * d + Yz * 0.47 - Zz * 0.005) * k;
      const ua = S.a[UAR], uo = (S.o[UAR] + e) * 16, fa = S.a[FAR], fo = (S.o[FAR] + e) * 16, temB = Math.hypot(ua[uo], ua[uo + 1], ua[uo + 2]) > 0.1, temF = Math.hypot(fa[fo], fa[fo + 1], fa[fo + 2]) > 0.1, solta = 17 + e;
      if (!temB) { for (const b of [q, q + 1, q + 2, solta]) this.some(b, sx, sy, sz); }
      else if (!temF) { const ex = sx - ua[uo + 4] * UA, ey = sy - ua[uo + 5] * UA, ez = sz - ua[uo + 6] * UA; this.eixos(-Xx, -Xy, -Xz, sx - ex, sy - ey, sz - ez); this.grava(q, sx, sy, sz, k); for (const b of [q + 1, q + 2, solta]) this.some(b, ex, ey, ez); }
      else {
        const ex = fa[fo + 12], ey = fa[fo + 13], ez = fa[fo + 14], mx = ex - fa[fo + 4] * FA, my = ey - fa[fo + 5] * FA, mz = ez - fa[fo + 6] * FA; // cotovelo e mão do original
        const px = ex - (sx + mx) / 2 - (Zx * 0.02) * k, py = ey - (sy + my) / 2 - (Zy * 0.02) * k, pz = ez - (sz + mz) / 2 - (Zz * 0.02) * k; let tx = mx, ty = my, tz = mz, punho = false, atras = false, wx = 0, wy = 0, wz = 0, dx = 0, dy = 0, dz = 0;
        if (arm) { const w = (mx - gx) * ax + (my - gy) * ay + (mz - gz) * az, r = Math.hypot(mx - gx - ax * w, my - gy - ay * w, mz - gz - az * w); if (r < 0.075 * k && w > -0.4 * k && w < 1.1 * k) { punho = true; atras = w < 0.08 * k; const u = Math.max(w, -0.1 * k); tx = gx + ax * u - vx * 0.016 * k; ty = gy + ay * u - vy * 0.016 * k; tz = gz + az * u - vz * 0.016 * k; } else if (this.soca && !e) punho = true; }
        const cb = this.cabo && this.cabo.w[e] > 0.8 ? this.cabo : null; if (cb) { punho = true; const u = (cb.w[e] - 0.8) * 5, m = cb.m[e]; tx = mx + (m.x - mx) * u; ty = my + (m.y - my) * u; tz = mz + (m.z - mz) * u; }
        this.ik(sx, sy, sz, tx, ty, tz, UA * k, FA * k, px, py, pz); let yx = J[0] - J[3], yy = J[1] - J[4], yz = J[2] - J[5], l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l;
        // giro natural da mão: com o antebraço no meio do curso, o polegar aponta para o ombro, no plano do cotovelo; dali ela só vira até o limite do antebraço
        let nx = yy * J[8] - yz * J[7], ny = yz * J[6] - yx * J[8], nz = yx * J[7] - yy * J[6], px2 = J[6] * d, py2 = J[7] * d, pz2 = J[8] * d; const giro = (x: number, y: number, z: number) => Math.atan2(x * px2 + y * py2 + z * pz2, x * nx + y * ny + z * nz), vira = (a: number) => { const c = Math.cos(a), s = Math.sin(a); wx = nx * c + px2 * s; wy = ny * c + py2 * s; wz = nz * c + pz2 * s; };
        const refaz = () => { yx = J[0] - J[3]; yy = J[1] - J[4]; yz = J[2] - J[5]; l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l; nx = yy * J[8] - yz * J[7]; ny = yz * J[6] - yx * J[8]; nz = yx * J[7] - yy * J[6]; px2 = J[6] * d; py2 = J[7] * d; pz2 = J[8] * d; };
        const manso = (r: number) => { const c = lugar * 2 + e, a = this.rolo.get(c) ?? r; const f = a + Math.min(9 * this.dt, Math.max(-9 * this.dt, r - a)); this.rolo.set(c, f); return f; };
        if (cb) { // o cabo passa pela palma; o antebraço mira no pulso, que fica atrás dela
          const q = cb.pol[e]; wx = cb.d.x * q; wy = cb.d.y * q; wz = cb.d.z * q; const a = wx * yx + wy * yy + wz * yz; let cx = wx - yx * a, cy = wy - yy * a, cz = wz - yz * a; { const u = ss(0, 1, cb.w[e]); vira(manso(0.2 + (giro(cx, cy, cz) - 0.2) * u)); cx = wx; cy = wy; cz = wz; } l = Math.hypot(cx, cy, cz) || 1; cx /= l; cy /= l; cz /= l; // a mão gira enquanto chega ao cabo
          dx = (yy * cz - yz * cy) * d * 0.015 * k; dy = (yz * cx - yx * cz) * d * 0.015 * k; dz = (yx * cy - yy * cx) * d * 0.015 * k; this.ik(sx, sy, sz, tx + dx, ty + dy, tz + dz, UA * k, FA * k, px, py, pz); refaz();
        } else if (punho) { // arma: atrás, a mão abraça o punho por fora; adiante, a arma deitada descansa na palma e, em pé, o punho se fecha nela
          const pega = (): [number, number, number, number, number, number] => {
            const n = 1 - ss(0.45, 0.8, Math.abs(ay)); if (atras) { const p = 0.9 * n, q = 1 - 0.45 * n; vira(Math.min(1.45, Math.max(-1.45, giro(ax * q + vx * p, ay * q + vy * p, az * q + vz * p)))); return [yx, yy, yz, wx, wy, wz]; }
            const g0 = giro(ax, ay, az), r = Math.abs(g0) > 1.75 ? giro(-ax, -ay, -az) : g0; vira(Math.min(1.45, Math.max(-1.45, r))); if (n < 0.01) return [yx, yy, yz, wx, wy, wz];
            const ox = (vy * az - vz * ay) * d, oy = (vz * ax - vx * az) * d, oz = (vx * ay - vy * ax) * d; let Yx = yx * 0.6 + (ox * 0.85 - ax * 0.5) * 0.6, Yy = yy * 0.6 + (oy * 0.85 - ay * 0.5) * 0.6, Yz = yz * 0.6 + (oz * 0.85 - az * 0.5) * 0.6; const q = Yx * vx + Yy * vy + Yz * vz; Yx -= vx * q * 0.7; Yy -= vy * q * 0.7; Yz -= vz * q * 0.7; const m = Math.hypot(Yx, Yy, Yz) || 1; Yx /= m; Yy /= m; Yz /= m;
            const Wx = -d * (vy * Yz - vz * Yy), Wy = -d * (vz * Yx - vx * Yz), Wz = -d * (vx * Yy - vy * Yx); return [yx + (Yx - yx) * n, yy + (Yy - yy) * n, yz + (Yz - yz) * n, wx + (Wx - wx) * n, wy + (Wy - wy) * n, wz + (Wz - wz) * n];
          };
          for (let v = 0; v < 2; v++) { const [ux, uy, uz] = pega(), m = Math.hypot(ux, uy, uz) || 1; dx = (ux / m - yx) * 0.07 * k; dy = (uy / m - yy) * 0.07 * k; dz = (uz / m - yz) * 0.07 * k; this.ik(sx, sy, sz, tx + dx, ty + dy, tz + dz, UA * k, FA * k, px, py, pz); refaz(); }
          [yx, yy, yz, wx, wy, wz] = pega();
        } else {
          let r = 0.2; const w = this.orelha[e]; if (w > 0.02 && cab) { const cx = h[ho] * i, cy = h[ho + 1] * i, cz = h[ho + 2] * i; r += (Math.min(1.45, Math.max(-1.45, giro(cy * yz - cz * yy, cz * yx - cx * yz, cx * yy - cy * yx))) - r) * w; } { const q = this.cabo, u = q ? ss(0, 1, q.w[e]) : 0; if (q && u > 0.01) r += (giro(q.d.x * q.pol[e], q.d.y * q.pol[e], q.d.z * q.pol[e]) - r) * u; if (q) r = manso(r); else if (this.rolo.size) this.rolo.delete(lugar * 2 + e); } vira(r); // sobre a orelha, só o resto do giro que falta
          const m = e ? this.aceno : 0; if (m > 0.02) { wx += (-Xx * d - wx) * m; wy += (-Xy * d - wy) * m; wz += (-Xz * d - wz) * m; }
          const po = e ? this.pousa : 0; if (po > 0.02) { yy += (0.3 - yy) * po; const q = Math.hypot(yx, yy, yz) || 1; yx /= q; yy /= q; yz /= q; }
        }
        const Hx = J[6], Hy = J[7], Hz = J[8], ox = J[3] - dx, oy = J[4] - dy, oz = J[5] - dz, jx = J[0], jy = J[1], jz = J[2]; this.eixos(Hx, Hy, Hz, sx - jx, sy - jy, sz - jz); this.grava(q, sx, sy, sz, k); this.eixos(Hx, Hy, Hz, jx - J[3], jy - J[4], jz - J[5]); this.grava(q + 1, jx, jy, jz, k);
        l = Math.hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l; const a = (wx * yx + wy * yy + wz * yz) * (punho ? 0.93 : 1); wx -= yx * a; wy -= yy * a; wz -= yz * a; l = Math.hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l; const b = yx * wx + yy * wy + yz * wz; yx -= wx * b; yy -= wy * b; yz -= wz * b; l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l;
        R[0] = yy * wz - yz * wy; R[1] = yz * wx - yx * wz; R[2] = yx * wy - yy * wx; R[3] = yx; R[4] = yy; R[5] = yz; R[6] = wx; R[7] = wy; R[8] = wz; this.grava(punho ? q + 2 : solta, ox, oy, oz, k); this.some(punho ? solta : q + 2, ox, oy, oz);
      }
      // perna
      const l0 = 9 + e * 3, Hx = hx + (bx * 0.095 * d - ux * 0.02) * k, Hy = hy + (by * 0.095 * d - uy * 0.02) * k, Hz = hz + (bz * 0.095 * d - uz * 0.02) * k, th = S.a[THI], to = (S.o[THI] + e) * 16, sh = S.a[SHI], ho2 = (S.o[SHI] + e) * 16;
      if (Math.hypot(th[to], th[to + 1], th[to + 2]) < 0.1) { for (let b = 0; b < 3; b++) this.some(l0 + b, Hx, Hy, Hz); continue; }
      if (Math.hypot(sh[ho2], sh[ho2 + 1], sh[ho2 + 2]) < 0.1) { const x = Hx - th[to + 4] * TH, y = Hy - th[to + 5] * TH, z = Hz - th[to + 6] * TH; this.eixos(bx, by, bz, Hx - x, Hy - y, Hz - z); this.grava(l0, Hx, Hy, Hz, k); this.some(l0 + 1, x, y, z); this.some(l0 + 2, x, y, z); continue; }
      const kx = sh[ho2 + 12], ky = sh[ho2 + 13], kz = sh[ho2 + 14], sx2 = sh[ho2 + 4] * i, sy2 = sh[ho2 + 5] * i, sz2 = sh[ho2 + 6] * i; let tx: number, ty: number, tz: number, p = 0;
      if (solto) { tx = kx - sx2 * CAN * k; ty = ky - sy2 * CAN * k; tz = kz - sz2 * CAN * k; }
      else { // pé chato no chão até onde o tornozelo deixa; passando disso, o calcanhar sobe
        const a = Math.atan2(sx2 * fx + sy2 * fy + sz2 * fz, Math.max(0.05, sy2)); p = a > 0.5 ? Math.min(1.25, a - 0.5) : a < -0.2 ? (a + 0.2) * 0.5 : 0; const sp = Math.sin(p), cp = Math.cos(p), up = -0.06 + 0.09 * cp + 0.07 * Math.max(0, sp);
        tx = kx - sx2 * SH * k + fx * 0.09 * sp * k; ty = ky - sy2 * SH * k + up * k; tz = kz - sz2 * SH * k + fz * 0.09 * sp * k;
      }
      const cx = (Hx + tx) / 2, cy = (Hy + ty) / 2, cz = (Hz + tz) / 2; this.ik(Hx, Hy, Hz, tx, ty, tz, TH * k, CAN * k, kx - cx + fx * 0.02 * k, ky - cy + fy * 0.02 * k, kz - cz + fz * 0.02 * k);
      const jx = J[0], jy = J[1], jz = J[2], ex = J[3], ey = J[4], ez = J[5], Qx = J[6], Qy = J[7], Qz = J[8]; this.eixos(Qx, Qy, Qz, Hx - jx, Hy - jy, Hz - jz); this.grava(l0, Hx, Hy, Hz, k); this.eixos(Qx, Qy, Qz, jx - ex, jy - ey, jz - ez); this.grava(l0 + 1, jx, jy, jz, k);
      if (solto) { const q2 = R[7] < -0.4 ? 1.15 : 0.5, c2 = Math.cos(q2), s2 = Math.sin(q2); for (let r = 0; r < 3; r++) { const Y = R[3 + r], Z = R[6 + r]; R[6 + r] = Z * c2 - Y * s2; R[3 + r] = Y * c2 + Z * s2; } }
      else { const w = d * 0.2 + (e ? this.pisa * 0.75 : 0), cw = Math.cos(w), sw = Math.sin(w), fl = Math.hypot(fx, fz) || 1, Fx = (fx / fl) * cw + (fz / fl) * sw, Fz = (-fx / fl) * sw + (fz / fl) * cw, cp = Math.cos(p), sp = Math.sin(p); R[0] = Fz; R[1] = 0; R[2] = -Fx; R[3] = Fx * sp; R[4] = cp; R[5] = Fz * sp; R[6] = Fx * cp; R[7] = -sp; R[8] = Fz * cp; }
      this.grava(l0 + 2, ex, ey, ez, k);
    }
    const z = this.base + NB * 12; D[z] = c.pele[0]; D[z + 1] = c.pele[1]; D[z + 2] = c.pele[2]; D[z + 3] = this.livre ? tom + 4 : tom; D[z + 4] = c.cabelo[0]; D[z + 5] = c.cabelo[1]; D[z + 6] = c.cabelo[2]; D[z + 7] = c.tracos[3];
  }

  /** Pedaços arrancados: recorta da própria figura os pontos presos àqueles ossos. Mesma ordem e centro de `shapes`. */
  pedacos(uni: number, bruto: (raio: number, y: number) => THREE.BufferGeometry[]): THREE.BufferGeometry[][] {
    const l = uni % 2 ? "py-" : "br-", n = ["infante", "padioleiro", "carregador", "engenheiro", "cartuchos", "artilheiro", "cavalaria", "musico"][uni >> 1], F = this.figs[this.por.get(l + (uni === 0 ? "fuzileiro" : n))!];
    return ([[[2], 2, -0.1, 0.058, -0.12], [[6, 7, 18], 6, 0.25, 0.066, 0.25], [[7, 18], 7, 0.14, 0.055, 0.14], [[12, 13, 14], 12, 0.4, 0.095, 0.4], [[13, 14], 13, 0.22, 0.072, 0.22]] as [number[], number, number, number, number][]).map(([bs, raiz, dy, r, y]) => {
      const M = F.malhas[raiz === 2 ? 1 : 2], P = new Int16Array(M.v), B = new Int8Array(M.v), U = new Uint8Array(M.v), p: number[] = [], no: number[] = [], co: number[] = [], RR = this.RR, RO = this.RO, q = raiz * 9;
      const dentro = (v: number) => bs.includes(U[v * 24 + 16]), poe = (v: number) => { const X = (P[v * 12] / 32767) * this.esc - RO[raiz * 3], Y = (P[v * 12 + 1] / 32767) * this.esc - RO[raiz * 3 + 1], Z = (P[v * 12 + 2] / 32767) * this.esc - RO[raiz * 3 + 2], a = B[v * 24 + 8] / 127, b = B[v * 24 + 9] / 127, c = B[v * 24 + 10] / 127, x = Math.abs(X), y = Y - 0.128, rosto = raiz === 2 && U[v * 24 + 15] === 1 && Z > 0.05,
        tinta = !rosto ? BRANCO : Math.abs(x - 0.0315) < 0.012 && Math.abs(y) < 0.007 ? [0.3, 0.3, 0.3] : x > 0.0115 && x < 0.048 && Math.abs(y - 0.02) < 0.006 ? [0.35, 0.35, 0.35] : x < 0.012 && Math.abs(y + 0.042) < 0.005 ? [0.5, 0.5, 0.5] : x < 0.0245 && y > -0.073 && y < -0.0525 ? [0.8, 0.55, 0.55] : BRANCO; // cabeça arrancada não passa pelo shader do rosto: olhos fechados, sobrancelhas, narinas e boca vão na cor dos pontos
        for (let e = 0; e < 3; e++) { p.push(X * RR[q + e * 3] + Y * RR[q + e * 3 + 1] + Z * RR[q + e * 3 + 2] + (e === 1 ? dy : 0)); no.push(a * RR[q + e * 3] + b * RR[q + e * 3 + 1] + c * RR[q + e * 3 + 2]); co.push((U[v * 24 + 12 + e] / 255) ** 2 * tinta[e]); } };
      for (let t = 0; t < M.i.length; t += 3) { const a = M.i[t], b = M.i[t + 1], c = M.i[t + 2]; if (dentro(a) && dentro(b) && dentro(c) && U[a * 24 + 16] < 17) { poe(a); poe(b); poe(c); } }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(no, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(co, 3)); return [g, ...bruto(r, y)];
    });
  }
}

export const geometria = (m: Malha) => { const g = new THREE.BufferGeometry(), f = new THREE.InterleavedBuffer(new Int16Array(m.v), 12), b = new THREE.InterleavedBuffer(new Int8Array(m.v), 24), u = new THREE.InterleavedBuffer(new Uint8Array(m.v), 24); g.setAttribute("position", new THREE.InterleavedBufferAttribute(f, 3, 0, true)); g.setAttribute("normal", new THREE.InterleavedBufferAttribute(b, 3, 8, true)); const c = new THREE.InterleavedBufferAttribute(u, 4, 12, true); g.setAttribute("color", new THREE.InterleavedBufferAttribute(u, 3, 12, true)); g.setAttribute("tom", c); g.setAttribute("bi", new THREE.InterleavedBufferAttribute(u, 4, 16, false)); g.setAttribute("bw", new THREE.InterleavedBufferAttribute(u, 4, 20, true)); g.setIndex(new THREE.BufferAttribute(m.i, 1)); return g; };
/** Malha rígida comum, em metros e com cor linear, para as armas. */
const solta = (m: Malha, esc: number) => { const n = m.v.byteLength / 24, P = new Int16Array(m.v), B = new Int8Array(m.v), U = new Uint8Array(m.v), p = new Float32Array(n * 3), q = new Float32Array(n * 3), c = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) { p[i * 3 + r] = (P[i * 12 + r] / 32767) * esc; q[i * 3 + r] = B[i * 24 + 8 + r] / 127; c[i * 3 + r] = (U[i * 24 + 12 + r] / 255) ** 2; } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(q, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(m.i, 1)); return g; };
