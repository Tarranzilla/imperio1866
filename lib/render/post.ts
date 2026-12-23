// Passe de cena dos níveis médio e alto: desenha primeiro o que é sólido, escurece os cantos (GTAO) só nele
// e depois põe por cima fumaça, fogo, marcas e rastros. Assim o sombreado nunca atravessa a fumaça.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { OSSOS } from "./corpos";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";

/** Camada dos objetos transparentes: desenhados depois do sombreado. */
export const SEE = 2;

/** Transparente, sem gravar profundidade ou recortado por textura (capim, folhas): fica fora do cálculo de sombreado. */
const soft = (o: THREE.Object3D) => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (!m || Array.isArray(m) || o.userData.solid) return false; return m.transparent || !m.depthWrite; };
const cut = (o: THREE.Object3D) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; return !!m && !Array.isArray(m) && m.alphaTest > 0; };

export class ScenePass extends Pass {
  ao: GTAOPass; private quad: FullScreenQuad; private scene: THREE.Scene; private cam: THREE.Camera; private clock = 0;
  constructor(scene: THREE.Scene, cam: THREE.Camera, w: number, h: number) {
    super(); this.scene = scene; this.cam = cam; this.needsSwap = false;
    const ao = (this.ao = new GTAOPass(scene, cam, w, h)); ao.output = GTAOPass.OUTPUT.Off; this.quad = new FullScreenQuad(ao.blendMaterial);
    const A = ao as unknown as { _visibilityCache: THREE.Object3D[]; _overrideVisibility: () => void; _renderOverride: (r: THREE.WebGLRenderer, m: THREE.Material, t: THREE.WebGLRenderTarget, c: number, a: number) => void };
    A._overrideVisibility = () => scene.traverse((o) => { if (o.visible && ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || soft(o) || cut(o) || o.userData.normal)) { o.visible = false; A._visibilityCache.push(o); if (o.userData.normal) gente.push(o as THREE.Mesh); } });
    // os corpos com ossos dobram na placa de vídeo: o material comum de normais os desenharia de braços abertos, então entram logo depois, com o deles
    const gente: THREE.Mesh[] = [], base = A._renderOverride.bind(ao);
    A._renderOverride = (r, m, t, c, a) => {
      base(r, m, t, c, a); if (!gente.length) return; const cor = gente.map((o) => o.material), ac = r.autoClear, bg = scene.background, mask = cam.layers.mask;
      for (const o of gente) { o.visible = true; o.material = o.userData.normal as THREE.Material; } cam.layers.set(OSSOS); r.autoClear = false; scene.background = null; r.setRenderTarget(t); r.render(scene, cam);
      cam.layers.mask = mask; r.autoClear = ac; scene.background = bg; gente.forEach((o, k) => { o.material = cor[k]; }); gente.length = 0;
    };
  }
  /** Põe cada objeto transparente na camada SEE; refeito de tempos em tempos, porque o jogo cria malhas novas. */
  sort() { this.scene.traverse((o) => { if (soft(o)) o.layers.set(SEE); }); }
  /** O sombreado de cantos sai borrado de qualquer jeito: metade da resolução dá quase a mesma imagem por um quarto das contas. */
  setSize(w: number, h: number) { this.ao.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    if ((this.clock = (this.clock + 1) % 30) === 1) this.sort();
    const mask = this.cam.layers.mask, ac = r.autoClear, sm = r.shadowMap.autoUpdate, bg = this.scene.background;
    this.cam.layers.set(0); r.setRenderTarget(read); r.clear(); r.render(this.scene, this.cam); r.shadowMap.autoUpdate = false;
    if (this.ao.enabled) { this.ao.render(r, write, read, 0, false); const u = this.ao.blendMaterial.uniforms; u.intensity.value = this.ao.blendIntensity; u.tDiffuse.value = this.ao.pdRenderTarget.texture; r.autoClear = false; r.setRenderTarget(read); this.quad.render(r); }
    this.cam.layers.set(SEE); r.autoClear = false; this.scene.background = null; r.setRenderTarget(read); r.render(this.scene, this.cam);
    this.scene.background = bg; r.autoClear = ac; r.shadowMap.autoUpdate = sm; this.cam.layers.mask = mask;
  }
  dispose() { this.ao.dispose(); this.quad.dispose(); }
}
