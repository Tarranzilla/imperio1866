// Sombra da fumaça. Um mapa pequeno, visto do sol, em que cada nuvem pinta uma mancha macia; quanto mais nuvens no caminho da luz, mais escuro.
// O trecho de luz de `sombras.ts` lê este mapa no mesmo ponto em que procura a sombra de longe, então ela cai igual no chão, na tropa, nas árvores e na água.
import * as THREE from "three";

/** O mapa em uso. Um objeto só, com cara de lista, repartido por todos os materiais: o three copia listas e texturas soltas, mas não isto. */
const MAPA: { length: number; 0: THREE.Texture | null } = { length: 1, 0: null };
for (const k of ["physical", "standard", "lambert", "phong", "toon"] as const) (THREE.ShaderLib[k].uniforms as Record<string, unknown>).fumoMapa = { value: MAPA };
/** Trecho do sombreador: quanto da luz do sol passa pela fumaça, de 1 a pouco mais de 0,2. `c`: o ponto no mapa de sombra de longe. */
export const FUMO_GLSL = /* glsl */ `uniform sampler2D fumoMapa[ 1 ]; float luzPelaFumaca( vec2 c ) { return 1. - .76 * texture2D( fumoMapa[ 0 ], c ).r; }`;

/** Um lote de fumaça que faz sombra: a malha para o mapa, e até quando ainda há nuvem viva nele. */
export interface Lote { mancha: THREE.Mesh; ate: number }
/** Material da mancha: os vértices de sempre, com `SOMBRA` ligado, e um borrão no lugar da nuvem. */
export const mancha = (base: THREE.ShaderMaterial, geo: THREE.BufferGeometry, frag: string) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { SOMBRA: 1 }, uniforms: base.uniforms, vertexShader: base.vertexShader, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor })); m.frustumCulled = false; m.layers.enableAll(); /* a câmera do mapa de longe só vê a camada dos objetos parados */ return m; };

export class SombraFumaca {
  private alvo = new THREE.WebGLRenderTarget(512, 512, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false }); private cena = new THREE.Scene(); private lotes: Lote[]; private limpo = false;
  constructor(...lotes: Lote[]) { this.lotes = lotes; this.cena.matrixWorldAutoUpdate = false; for (const l of lotes) this.cena.add(l.mancha); MAPA[0] = this.alvo.texture; }
  /** Há fumaça no ar? */
  viva(t: number) { return this.lotes.some((l) => l.ate > t); }
  /** `sol`: a câmera do mapa de sombra do campo inteiro. */
  pinta(r: THREE.WebGLRenderer, sol: THREE.Camera, t: number) {
    const v = this.viva(t); if (!v && this.limpo) return; this.limpo = !v; const a = r.getRenderTarget(), cor = r.getClearColor(new THREE.Color()), op = r.getClearAlpha(), au = r.autoClear, sm = r.shadowMap.autoUpdate;
    r.setRenderTarget(this.alvo); r.setClearColor(0, 0); r.clear(true, false, false); if (v) { for (const l of this.lotes) l.mancha.visible = l.ate > t; r.autoClear = false; r.shadowMap.autoUpdate = false; r.render(this.cena, sol); r.autoClear = au; r.shadowMap.autoUpdate = sm; } r.setClearColor(cor, op); r.setRenderTarget(a);
  }
  /** Monta os dois programas antes da batalha, sem travar a página. */
  async prepara(r: THREE.WebGLRenderer, sol: THREE.Camera) { const a = r.getRenderTarget(); for (const l of this.lotes) l.mancha.visible = true; r.setRenderTarget(this.alvo); const p = r.compileAsync(this.cena, sol); r.setRenderTarget(a); await p; }
  dispose() { this.alvo.dispose(); if (MAPA[0] === this.alvo.texture) MAPA[0] = null; for (const l of this.lotes) (l.mancha.material as THREE.Material).dispose(); }
}
