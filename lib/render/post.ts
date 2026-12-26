// Passe de cena dos níveis médio e alto: desenha primeiro o que é sólido, escurece os cantos (GTAO) só nele
// e depois põe por cima fumaça, fogo, marcas e rastros. Assim o sombreado nunca atravessa a fumaça.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";

/** Camada dos objetos transparentes: desenhados depois do sombreado. */
export const SEE = 2;

/** Transparente, sem gravar profundidade ou recortado por textura (capim, folhas): fica fora do cálculo de sombreado. */
const soft = (o: THREE.Object3D) => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (!m || Array.isArray(m) || o.userData.solid) return false; return m.transparent || !m.depthWrite; };
const cut = (o: THREE.Object3D) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; return !!m && !Array.isArray(m) && m.alphaTest > 0; };

export class ScenePass extends Pass {
  ao: GTAOPass; private quad: FullScreenQuad; private scene: THREE.Scene; private cam: THREE.Camera; private clock = 0; /** Devolve verdadeiro se há fumaça a desenhar: só então vale copiar a profundidade, que a deixa encostar macia no que é sólido. */ fumo: (() => boolean) | null = null; /** Recebe a cópia, ou nulo. */ prof: ((t: THREE.Texture | null) => void) | null = null;
  constructor(scene: THREE.Scene, cam: THREE.Camera, w: number, h: number) {
    super(); this.scene = scene; this.cam = cam; this.needsSwap = false;
    const ao = (this.ao = new GTAOPass(scene, cam, w, h, { depthTexture: new THREE.DepthTexture(1, 1) } as never)); ao.output = GTAOPass.OUTPUT.Off; this.quad = new FullScreenQuad(ao.blendMaterial);
  }
  /** Põe cada objeto transparente na camada SEE; refeito de tempos em tempos, porque o jogo cria malhas novas. */
  sort() { this.scene.traverse((o) => { if (soft(o)) o.layers.set(SEE); else if (cut(o) && o.layers.isEnabled(0)) { /* as copas que só fazem sombra de longe ficam na camada delas */ o.layers.disable(0); o.layers.enable(SEE); } }); }
  /** O sombreado de cantos sai borrado de qualquer jeito: metade da resolução dá quase a mesma imagem por um quarto das contas. */
  setSize(w: number, h: number) { this.ao.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    if ((this.clock = (this.clock + 1) % 30) === 1) this.sort();
    const mask = this.cam.layers.mask, ac = r.autoClear, sm = r.shadowMap.autoUpdate, bg = this.scene.background;
    this.cam.layers.set(0); r.setRenderTarget(read); r.clear(); r.render(this.scene, this.cam); r.shadowMap.autoUpdate = false;
    if (this.ao.enabled) { const T = this.ao as unknown as { gtaoMaterial: THREE.ShaderMaterial; pdMaterial: THREE.ShaderMaterial }; T.gtaoMaterial.uniforms.tDepth.value = T.pdMaterial.uniforms.tDepth.value = read.depthTexture; /* a profundidade do que já se desenhou basta: a cena não é desenhada outra vez */ this.ao.render(r, write, read, 0, false); const u = this.ao.blendMaterial.uniforms; u.intensity.value = this.ao.blendIntensity; u.tDiffuse.value = this.ao.pdRenderTarget.texture; r.autoClear = false; r.setRenderTarget(read); this.quad.render(r); }
    const copia = this.fumo?.() && read.depthTexture && write.depthTexture ? write.depthTexture : null; if (copia) { r.initRenderTarget(write); r.copyTextureToTexture(read.depthTexture!, copia); } this.prof?.(copia); // ler a profundidade do próprio alvo não é permitido
    this.cam.layers.set(SEE); r.autoClear = false; this.scene.background = null; r.setRenderTarget(read); r.render(this.scene, this.cam);
    this.scene.background = bg; r.autoClear = ac; r.shadowMap.autoUpdate = sm; this.cam.layers.mask = mask;
  }
  dispose() { this.ao.dispose(); this.quad.dispose(); }
}
