import * as THREE from "three";
import { Day } from "./day";
import { Torroes } from "./torroes";
import { REFLEXO } from "./agua";
import { LOD, type Gfx } from "./detail";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { Sombras } from "./sombras";
import { SEE, ScenePass } from "./post";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { pens } from "./pen";
import { CantosView } from "./cantos"; import { BaldesView, jorro, vapor } from "./baldes"; import { PostosView } from "./postos";
import { Medidor } from "./medidor";
import { Cronometro, Folga } from "./folga";
import { HomesView } from "./homes";
import { FIRES, FireLight, type Flame } from "./firelight";
import { Fumaca, type Foco } from "./fumaca";
import { SombraFumaca } from "./sombra-fumaca";
import { Incendio, forcaArvore, frente } from "./incendio";
import { PEN } from "../sim/terrain";
import { BEARERS, COOKS, type Watch } from "../sim/camp";
import { Tutorial, prepare } from "../tutorial";
import { Filme } from "../cena";
import { SOUND, TUNES, type Tune } from "../sim/band";
import { RODA } from "../sim/oficios";
import { BPM } from "./music";
import { DT, Sim } from "../sim/sim"; import { caido } from "../sim/retirada";
import { D, HOSPITAL, NC, NW, W, WORKS, trabalho, woodDensity, type Kind, type Trench } from "../sim/terrain";
import { clamp } from "../sim/rng";
import type { Box, Company, FireMode, Form, OrderKind, Side, Soldier } from "../sim/types";
import { Ground, manchas, noiseTexture } from "./ground";
import { Flora } from "./flora";
import { mergeGeometries } from "./ground";
import { soltaTrabalho, Soldiers, corte, half, shapes, uni } from "./soldiers";
import { Gibs } from "./gibs";
import { Flags, Marks, Particles } from "./fx";
import { Audio, type Voice } from "./audio";
import { Guns } from "./guns";
import { Tracks, Wear, tileOf } from "./tracks";
import { GUN, type Gun, type Load } from "../sim/artillery";
import { FC, FW } from "../sim/wild";
import { DEFAULTS, MENTES, type Options } from "../settings";
import { FALAS, type Conversa } from "../sim/gente";
import { PARTES } from "../sim/mente";
import { Avisos, importa } from "../avisos";
import { esta, gritoDe, nameOf, postoEm, statusOf, tempo, vistoEm } from "../names";
import { MAX_DUPLAS } from "../sim/medics"; import { POSTOS, type Posto } from "../sim/postos";
import type { Marca } from "../sim/noticia";
import type { Pedido, Plano, Resposta } from "../sim/planos";
import { planBox, planTrench, snapEnd, type TrenchPlan } from "../sim/plan"; import { BARRIS, type Barril } from "../sim/barril";
import { Bags, Blood, Boxes, Field, Ghost, Shields, Tracers, Works, coverState } from "./layers";
import { crateGeo, gabionGeo, plankGeo, sackGeo, stakeGeo, stretcherGeo } from "./soldiers";

/** Ordem dada pelo jogador: hora do jogo, texto e onde. */
export interface Sent { id: number; h: number; text: string; x: number; z: number }
const VERB: Record<OrderKind, string> = { move: "marchar", attack: "atacar", charge: "carregar à baioneta", retreat: "recuar", hold: "parar e firmar", entrench: "cavar" };
/** `grave`: aparece no campo por alguns segundos; as outras vão direto ao diário. `r`: hora do relógio de parede, para o aviso durar o mesmo em 4×. */
export interface Msg { id: number; t: number; h: number; r: number; text: string; tone: "own" | "foe" | "all"; grave: boolean; x: number; z: number }
/** Páginas do quadro do exército (Tab). */
export type Folha = "tropas" | "retaguarda" | "diario";
/** Até onde o botão do meio levanta a vista: o bastante para ver o sol do meio-dia e a lua alta. */
const OLHA = -0.8;
/** O mais perto que a câmera chega; daqui até `RENTE` ela baixa à altura do rosto. */
const PERTO = 4, RENTE = 10;
/** Segundos de relógio que um balão fica no ar, no mínimo. */
const LER = 2.2;
const PAPER = 0xf3e6bf, RED = 0xd5452f, BLUE = 0x7fb0e8;

/** Escrever na página custa mesmo quando nada muda: só vai o que mudou. */
const esc = (e: Element, t: string) => { if (e.textContent !== t) e.textContent = t; }, marca = (e: HTMLElement, k: string, v: string) => { if (e.dataset[k] !== v) e.dataset[k] = v; }, enche = (e: HTMLElement, p: number) => { const t = `${Math.round(p * 10) / 10}%`; if (e.style.width !== t) e.style.width = t; };

export class Game {
  layers = { cover: false, shots: true, fog: false }; trench: Trench | null = null;
  box: Box | Barril | null = null; /** O que o próximo clique põe no chão. */ placing: false | "caixa" | "barril" = false; /** Barreira da obra a traçar: 0 no lado de sempre, 1 no oposto, 2 nos dois. */ lado: 0 | 1 | 2 = 0; private boxes: Boxes; private ghost: Ghost; private boxEl = new Map<Box | Barril, HTMLButtonElement>(); private over = false; private smokeT = 0;
  /** Soldado em que o jogador clicou: o quadro mostra quem ele é e o que já passou. */
  man: { s: Soldier; name: number } | null = null; private manEl!: HTMLDivElement; private hoofT = 0;
  gunSel = new Set<Gun>(); gunMove = false; opt: Options = { ...DEFAULTS }; private med = false; private guns: Guns; private flames: Particles; private gibs: Gibs; private wear: Wear; private tracks: Tracks; private soles = new Map<number, number>(); private shake = 0; private flameT = 0; private gunEl = new Map<Gun, HTMLButtonElement>();
  /** Escolher qualquer outra coisa larga os canhões. */
  get medSel() { return this.med; } set medSel(v: boolean) { this.med = v; this.gunSel.clear(); this.gunMove = this.gunAim = false; this.prize = null; this.mudando = null; }
  /** Posto avançado à espera do lugar novo: o próximo clique direito o muda para lá. */ mudando: Posto | null = null;
  groups: Company[][] = [[], [], []]; private groupT = 0;
  kind: Kind = 0; giving = false; private works: Works; private faceWas: number | undefined; private free = false;
  private bags: Bags; private trEl = new Map<number, HTMLButtonElement>(); private dustT = 0;
  private tracers = new Tracers(); private blood: Blood; private shields: Shields; private field: Field; private hospEl!: HTMLDivElement; private postoEl = new Map<Posto, HTMLDivElement>(); private penEl!: HTMLDivElement; private depotEl!: HTMLDivElement; private safe: { x: number; z: number; s: number }[] = []; private safeT = 0;
  sim: Sim; side: Side; speed = 1; paused = false; sel = new Set<Company>(); armed: OrderKind | null = null; form: Form = "linha"; msgs: Msg[] = []; audio = new Audio(); version = 0;
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(42, 1, 0.5, 5000); private sun: THREE.DirectionalLight; private sombras: Sombras;
  private ground: Ground; private flora: Flora; private men: Soldiers; private fx: Particles; private marks = new Marks(); private flags: Flags;
  private day: Day; drill: Tutorial | null = null; gunAim = false; prize: Gun | null = null;
  focus = new THREE.Vector3(); yaw: number; dist = 95; pitch = 0.62; private gFocus = new THREE.Vector3(); private gYaw: number; private gDist = 95; private gPitch = 0.62;
  private keys = new Set<string>(); private last = 0; private acc = 0; private raf = 0; private el: HTMLElement; private overlay: HTMLElement; private rect: HTMLDivElement; private chips: { c: Company; el: HTMLButtonElement; bar: HTMLElement; n: HTMLElement; st: HTMLElement }[] = []; private objEl: HTMLDivElement[] = [];
  private drag: { b: number; x: number; y: number; w: THREE.Vector3 | null; moved: boolean; shift: boolean } | null = null; private mouse = { x: 0, y: 0 }; private markT = 0; private ab = new AbortController(); private ro: ResizeObserver; fps = 60; private msgId = 0; private lastClick = 0; private dead = false;

  constructor(el: HTMLElement, overlay: HTMLElement, side: Side, seed: number, kind: "normal" | "infinita" | "treino" | "cena" = "normal") {
    this.el = el; this.overlay = overlay; this.side = side; this.sim = new Sim(side, seed); if (kind === "cena") { this.filme = new Filme(this.sim); for (const [k] of MENTES) this.sim.mente.on[k] = false; this.armado = true; } else if (kind === "treino") prepare(this.sim); else if (kind === "infinita") this.sim.goOn(true);
    this.cam.layers.enable(SEE); // fumaça e marcas também aparecem no nível baixo, que desenha tudo de uma vez
    LOD.hi = LOD.top = false; LOD.alivio = 0; // as malhas nascem no nível baixo; setOptions sobe para o médio
    const r = (this.r = new THREE.WebGLRenderer({ antialias: true /* não muda depois de criado: serve a quem baixar para o Baixo no meio da partida */, powerPreference: "high-performance" }));
    const crono = () => { this.crono = new Cronometro(r.getContext() as WebGL2RenderingContext); }; crono(); r.domElement.addEventListener("webglcontextrestored", crono); /* a placa reiniciou: as medidas antigas não valem */ r.setPixelRatio(this.razao()); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.8; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; { const f = r.shadowMap.render; r.shadowMap.render = (l, s, c) => { const k = c.layers.mask; c.layers.enable(SEE); f.call(r.shadowMap, l, s, c); c.layers.mask = k; }; } /* folha e capim, desenhados depois do sombreado, também fazem sombra */ el.appendChild(r.domElement);
    const noise = noiseTexture(); this.scene.fog = new THREE.FogExp2(0xaab6b4, 0.0015);
    this.sun = new THREE.DirectionalLight(0xffe0b4, 3.4); this.sombras = new Sombras(this.scene, this.sun); this.sombras.nivel("baixo"); const hemi = new THREE.HemisphereLight(0xa9bfdc, 0x4d4428, 0.75); this.scene.add(hemi);
    this.wear = new Wear(this.sim.ter); this.ground = new Ground(this.sim.ter, noise, this.wear); this.flora = new Flora(this.sim.ter, noise, this.wear.tex, this.ground.calor); this.men = new Soldiers(this.sim); this.men.visivel = (x, z) => (this.ground.sala(x, z) ? this.ground.altura(x, z) + this.homes.cama(x, z) : this.ground.altura(x, z)); this.men.cabeceira = (x, z) => this.homes.cabeceira(x, z); this.men.sala = (x, z) => (this.ground.sala(x, z) ? this.homes.cama(x, z) : null); this.ground.comodos = () => this.sim.homes.comodos().map((q) => q.com).filter((c) => this.sim.ter.trenches.includes(c.t)); this.tracks = new Tracks(this.sim.ter, noise, this.wear); this.tracks.sala = (x, z) => (this.ground.sala(x, z) ? this.ground.altura(x, z) : null); this.guns = new Guns(this.sim); this.guns.vis = () => this.men.vis; this.guns.maos = (s, l, r) => this.men.maos(s, l, r); this.flames = new Particles(noise, 7000); this.flames.mesh.renderOrder = 4; this.fumaca = new Fumaca(noise); this.incendio = new Incendio(this.sim.wild, this.sim.ter); this.scene.add(this.fumaca.mesh, this.tracks.group, this.guns.group, this.flames.mesh, this.men.fallen.group); this.gibs = new Gibs(this.sim.ter, shapes); this.scene.add(this.gibs.group); this.men.step = (s, x, z, f, left) => this.footfall(s, x, z, f, left); this.men.horses.step = (x, z, f, left, forca) => { this.tracks.add(x, z, f, 6, true, 0); if (Math.random() < 0.12 + forca * 0.35) this.fx.add(this.sim.t, 2, x, this.sim.ter.at(x, z) + 0.1, z, 0.1, 0.6, (Math.random() - 0.5) * 2, 1.4 + Math.random(), (Math.random() - 0.5) * 2); void left; }; this.fx = new Particles(noise, 9000); this.manchas = new SombraFumaca(this.fumaca, this.fx); this.flags = new Flags(this.sim); this.blood = new Blood(this.sim.ter, noise); this.shields = new Shields(this.sim.men.length); this.field = new Field(this.sim, stretcherGeo()); this.bags = new Bags(this.sim.ter, sackGeo()); this.works = new Works(this.sim.ter, [gabionGeo(), stakeGeo(), plankGeo()]); this.scene.add(this.bags.im, this.works.group); this.boxes = new Boxes(this.sim, crateGeo()); this.ghost = new Ghost(this.sim.ter); this.scene.add(this.boxes.im, this.ghost.group);
    this.flora.cai = (t) => this.folhas(t, 34); this.flora.tira = (p) => this.tirado(p); this.torroes = new Torroes(this.sim.ter); this.scene.add(this.torroes.im); this.day = new Day(this.sim, { scene: this.scene, r, noise, sun: this.sun, hemi, fx: [this.fx, this.flames, this.fumaca] }); this.day.ceu.agua = this.ground.agua.mat; this.homes = new HomesView(this.sim); this.cantos = new CantosView(this.sim, (x, z) => this.ground.altura(x, z)); this.cantos.mudou = () => this.sombras.mudou(); this.men.segura = (s, f, m, usa) => this.cantos.segura(s, f, m, usa); this.baldes = new BaldesView(this.sim, (x, z) => this.ground.altura(x, z)); this.baldes.mudou = () => this.sombras.mudou(); this.men.balde = (m, cheio) => this.baldes.segura(m, cheio); const curral = pens(this.sim); this.sombras.fixa(curral); this.scene.add(this.day.group, curral, this.homes.group, this.cantos.group, this.baldes.group, this.glow.group);
    this.scene.add(this.tracers.mesh, this.blood.mesh, this.shields.mesh, this.field.group);
    this.postos = new PostosView(this.sim); this.postos.mudou = (aos) => this.sombras.mudou(aos); this.postos.pisa = (x, z) => this.wear.spot(x, z, 4.4, 0, 420); this.men.vePosto = (p) => this.postos.visto(p); this.baldes.vePosto = (p) => this.postos.visto(p); this.scene.add(this.postos.group); this.sombras.fixa(this.postos.group);
    this.sombras.fixa(this.ground.group, this.day.group, this.homes.group, this.cantos.group, this.bags.im, this.works.group);
    this.scene.add(this.ground.group, this.flora.group, this.men.group, this.fx.mesh, this.marks.im, this.flags.group);
    const own = this.sim.bats.filter((b) => b.side === side)[1]; this.gFocus.set(own.tx, 0, own.tz + (side ? 16 : -16)); this.focus.copy(this.gFocus); this.yaw = this.gYaw = side ? Math.PI : 0;
    this.rect = document.createElement("div"); this.rect.className = "selbox"; overlay.appendChild(this.rect);
    this.buildLabels(); if (this.filme) this.shields.mesh.visible = this.ghost.group.visible = this.marks.im.visible = false; else this.bind(); this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize(); if (kind === "treino") this.drill = new Tutorial(this); this.last = performance.now(); if (!this.filme) this.raf = requestAnimationFrame(this.frame);
  }
  /** Solta o pós-processamento: telas auxiliares e materiais de cada passe. */
  private soltaPost() { this.encosta(null); const p = this.post; if (!p) return; for (const q of p.c.passes) q.dispose(); p.c.dispose(); this.post = null; }
  dispose() { this.soltaPost(); this.manchas.dispose(); this.dead = true; this.crono.solta(); LOD.alivio = 0; soltaTrabalho(); this.men.corpos?.dispose(); this.men.horses.dispose(); this.day.ceu.dispose(); this.ground.agua.dispose(); cancelAnimationFrame(this.raf); this.ab.abort(); this.ro.disconnect(); this.audio.stop(); this.overlay.replaceChildren(); const vi = new Set<unknown>(), solta = (t: unknown) => { const q = t as THREE.Texture | null; if (q?.isTexture && !vi.has(q)) { vi.add(q); q.dispose(); } }; this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const q of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) { if (vi.has(q)) continue; vi.add(q); for (const v of Object.values(q)) solta(v); for (const u of Object.values((q as THREE.ShaderMaterial).uniforms ?? {})) solta(u.value); q.dispose(); } }); manchas().dispose(); /* esta vive entre as partidas: sem isto, guardaria o desenhista antigo */ this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove(); }
  /** Cena da página inicial: sem comandos, sem rótulos e sem som, com a câmera por conta do filme. */
  private filme: Filme | null = null;
  /** Monta os shaders sem travar a página; só depois `roda` faz a cena andar. */
  async prepara() {
    const c = this.cam, mask = c.layers.mask, alvo = this.r.getRenderTarget(); this.camera(0.001); this.day.update(0, 0);
    for (const k of LOD.hi ? [0, SEE] : [0]) { c.layers.set(k); if (!LOD.hi) c.layers.enable(SEE); if (this.post) this.r.setRenderTarget(this.post.c.readBuffer); const p = this.r.compileAsync(this.scene, c); this.r.setRenderTarget(alvo); c.layers.mask = mask; await p; if (this.dead) return; }
    await this.manchas.prepara(this.r, this.sombras.olho);
  }
  /** Desenha uma vez tudo o que existe, até o que está escondido ou ainda sem ninguém: o programa de cada material fica pronto antes da batalha, e não trava o jogo na primeira vez em que aparece. */
  aquece() {
    const tmp = new THREE.Group(), g = new THREE.BoxGeometry(0.01, 0.01, 0.01), n = g.attributes.position.count; g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); g.setAttribute("aQ", new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); tmp.position.copy(this.focus);
    for (const m of [...this.homes.amostras, ...this.cantos.amostras, ...this.baldes.amostras]) for (const cor of [true, false]) { const q = new THREE.InstancedMesh(g, m, 1); q.setMatrixAt(0, new THREE.Matrix4()); if (cor) q.setColorAt(0, new THREE.Color()); q.castShadow = q.receiveShadow = true; tmp.add(q); }
    for (const m of [this.tracks.amostra, this.blood.stains.amostra]) { const q = new THREE.Mesh(g, m); q.layers.set(SEE); tmp.add(q); } this.scene.add(tmp);
    const L: [THREE.Object3D, boolean, boolean][] = []; this.scene.traverse((o) => { L.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    try { this.sombras.mudou(); this.sombras.update(9, this.focus.x, this.focus.z, this.dist, this.yaw, this.day.dir); this.sol2(true); if (LOD.hi && this.post) this.post.c.render(0.01); else this.r.render(this.scene, this.cam); }
    finally { for (const [o, v, f] of L) { o.visible = v; o.frustumCulled = f; } this.scene.remove(tmp); g.dispose(); }
  }
  /** Abre a batalha atrás da tela de preparo: escolhas do jogador, personagens, shaders e um ensaio. Só depois o tempo anda. */
  async abertura(o: Options) {
    this.roda(false);
    try {
      this.setOptions(o); this.audio.start(); /* o clique que abriu a partida já libera o som */ await Promise.race([this.trajando, new Promise((s) => setTimeout(s, 6000))]); /* rede lenta: começa com os originais e troca quando os novos chegarem */ if (this.dead) return;
      await this.prepara(); for (let k = 0; k < 2 && !this.dead; k++) { this.last = performance.now(); this.frame(this.last + 16); cancelAnimationFrame(this.raf); await new Promise((s) => setTimeout(s)); } if (!this.dead) this.aquece();
    } finally { this.folga.espera(3000); this.roda(true); }
  }
  private trajando: Promise<void> = Promise.resolve();
  private sol2(v: boolean) { this.sun.shadow.needsUpdate = v; }
  /** Faz a cena andar ou parar; parada, não gasta nada. */
  roda(on: boolean) { cancelAnimationFrame(this.raf); if (this.dead || !on) return; this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  /** Nível gráfico atual e o pós-processamento do médio: cena com MSAA, oclusão de ambiente e saída com tom de filme. */
  private torroes!: Torroes; private glow = new FireLight(); private homes: HomesView; private cantos: CantosView; private baldes: BaldesView; private postos: PostosView; gfx: Gfx = "baixo"; private post: { c: EffectComposer; ao: GTAOPass; glow: UnrealBloomPass; sc: ScenePass } | null = null;
  setGfx(g: Gfx) {
    if (g === this.gfx) return; this.gfx = g; LOD.hi = g !== "baixo"; LOD.top = g === "alto"; this.glow.level(FIRES[g]); const t0 = performance.now();
    this.day.ceu.nivel(g); this.men.regeo(); this.guns.regeo(); this.flora.top = LOD.top; this.fumaca.nivel(g); for (const f of [this.fx, this.flames, this.fumaca]) f.u.uHi.value = LOD.top ? 2 : LOD.hi ? 1 : 0;
    const r = this.r;
    this.folga.recomeca(); LOD.alivio = 0; r.setPixelRatio(this.razao()); this.sombras.nivel(g);
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const q of Array.isArray(m) ? m : m ? [m] : []) q.needsUpdate = true; });
    if (!LOD.hi) this.soltaPost(); else if (!this.post) {
      const w = Math.max(1, this.el.clientWidth), h = Math.max(1, this.el.clientHeight), c = new EffectComposer(r, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(w, h) })), sc = new ScenePass(this.scene, this.cam, w, h); sc.fumo = () => this.manchas.viva(this.sim.t); sc.prof = this.encosta;
      // brilho: só o que passa de 4 na luz linear (fogo, clarões, faíscas), não o céu nem a farda branca
      const glow = new UnrealBloomPass(new THREE.Vector2(w, h), 0.4, 0.35, 4);
      c.addPass(sc); c.addPass(glow); c.addPass(new OutputPass()); c.addPass(new SMAAPass()); this.post = { c, ao: sc.ao, glow, sc };
    }
    if (this.post) {
      const { ao, glow } = this.post; glow.enabled = LOD.top; ao.blendIntensity = LOD.top ? 1.15 : 1;
      ao.updateGtaoMaterial({ radius: LOD.top ? 1.8 : 1.5, distanceExponent: 1.4, thickness: 1.5, scale: 1.25, samples: LOD.top ? 20 : 12 }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: LOD.top ? 8 : 6, rings: 2, samples: LOD.top ? 20 : 12 });
    }
    this.scene.traverse((o) => { if ((o as THREE.Light).isLight) { o.layers.enable(REFLEXO); o.layers.enable(SEE); } }); // as mesmas luzes em todas as passagens: mudando o número delas, o three procura de novo o programa de cada material
    this.resize(); console.info(`gráficos: ${g} (${Math.round(performance.now() - t0)} ms para refazer)`);
  }
  /** Tamanho da tela, medido só quando muda: perguntar ao navegador no meio do quadro o obriga a refazer a página. */ private w = 0; private h = 0;
  private resize() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.w = w; this.h = h; this.folga.espera(1500); this.r.setSize(w, h); if (this.post) { this.post.c.setPixelRatio(this.r.getPixelRatio()); this.post.c.setSize(w, h); } this.cam.aspect = w / h; if (this.filme) { const largo = clamp(w / h - 1.7, 0, 0.8) / 0.8; this.cam.setViewOffset(w, h, w * 0.09 * largo, h * (0.09 + 0.08 * largo), w, h); } /* em tela larga e baixa os botões cobririam a peça */ else this.cam.setViewOffset(w, h, 0, w > 820 ? 26 : 0, w, h); this.cam.updateProjectionMatrix(); }

  // ---------- rótulos sobre o campo ----------
  toggle(k: "cover" | "shots" | "fog") { this.layers[k] = !this.layers[k]; this.safeT = 0; this.version++; }
  /** As mentes são ligadas uma vez, antes do primeiro passo: mudar no meio valeria só para a próxima partida. */
  private armado = false;
  medidor = new Medidor();
  /** Qualidade automática: ver `folga.ts`. */
  folga = new Folga(); private crono!: Cronometro; private gasto = 0;
  /** Pontos da imagem por ponto da tela: o limite do nível gráfico, menos o que a qualidade automática tirou. */
  private razao() { return Math.min(devicePixelRatio, this.filme ? 1.25 : LOD.top ? 2 : 1.75) * this.folga.escala; }
  /** Acompanha o ritmo do jogo e aplica o que a folga decidir. Em pausa, no menu e na cena da página inicial, não julga. */
  private ajusta(ms: number, anda: boolean) {
    const gpu = this.crono.le(); if (!this.opt.auto || this.filme || !anda) return; if (this.folga.quadro(ms, this.gasto, gpu)) this.aplica();
  }
  private aplica() { LOD.alivio = this.folga.nivel.processador; const k = this.razao(); if (k !== this.r.getPixelRatio()) { this.r.setPixelRatio(k); this.post?.c.setPixelRatio(k); } }
  setOptions(o: Options) { const novos = o.men !== this.opt.men || o.auto !== this.opt.auto; this.opt = { ...o }; if (novos) { this.folga.recomeca(); this.aplica(); } this.medidor.on = o.medidor; if (!this.armado) { this.armado = true; for (const [k] of MENTES) this.sim.mente.on[k] = o.mente[k] && PARTES[k]; } this.setGfx(o.gfx); this.trajar(o.men === "novos"); this.men.fallen.limit = o.bodies; this.gibs.limit = o.bodies * 2; this.gibs.trim(); this.tracks.on = o.prints; this.audio.volume(o.volume); this.audio.levels(o.mix, o.off); if (this.drill) return; this.sim.dayOn = o.day > 0; this.sim.hourLen = (o.day || 24) * 2.5; } // no tutorial, quem mexe no relógio é a lição
  /** Personagens originais ou novos, no meio da batalha. Se os modelos não chegarem, seguem os originais. */
  private trajar(on: boolean) {
    this.trajando = this.men.trajar(on, () => { const C = this.men.corpos; this.gibs.refaz(this.men.novos && C ? (u) => C.pedacos(u, corte).map((g) => mergeGeometries(g)!) : shapes); console.info(`personagens: ${this.men.novos ? "novos" : "originais"}`); }).catch((e) => { console.warn("personagens novos:", e); this.deny("Não deu para carregar os personagens novos", this.focus.x, this.focus.z); });
  }
  /** Quem pode descansar nas companhias escolhidas. */
  setWatch(w: Watch) { this.descansa([...this.sel], w); }
  get camp() { return this.sim.camp[this.side]; }
  feed(cook: boolean) { const k = this.camp.kitchens[0]; if (!(cook ? this.camp.cook() : this.camp.bear())) this.deny(cook ? `Limite de ${COOKS} cozinheiros` : `Limite de ${BEARERS} rancheiros`, k.x, k.z); else this.did(cook ? "Mais um cozinheiro" : "Mais um rancheiro", k.x, k.z); this.effects(); this.version++; }
  /** Cada passo marca o chão; quem pisa em sangue espalha a mancha e leva um pouco na sola. */
  private footfall(s: { id: number; side: Side }, x: number, z: number, f: number, left: boolean) {
    const b = this.soles.get(s.id) ?? 0, got = this.blood.stains.tread(this.sim.t, x, z, Math.sin(f), Math.cos(f)), now = Math.max(b, got); this.tracks.add(x, z, f, s.side ? 2 : 0, left, now);
    const k = now * 0.87; if (k > 0.04) this.soles.set(s.id, k); else if (b) this.soles.delete(s.id);
  }
  // ---------- artilharia ----------
  get ownGuns() { return this.sim.art.guns.filter((g) => g.side === this.side && !g.wreck); }
  /** Canhão inimigo à vista: atirou há pouco ou há tropa nossa por perto. */
  spotted(g: Gun) { return g.side === this.side || !this.layers.fog && this.sim.t - g.fireT < 45 || this.sim.t - g.fireT < 20 || this.sim.winner >= 0 || this.sim.cos.some((c) => c.side === this.side && c.active > 0 && Math.hypot(c.cx - g.x, c.cz - g.z) < 130); }
  private gunAt(x: number, z: number) { return this.sim.art.guns.find((g) => !g.wreck && Math.hypot(g.x - x, g.z - z) < 3.5 && this.spotted(g)) ?? null; }
  /** Serventes de ofício, vindos da retaguarda, para as peças escolhidas. */
  gunners() { const L = [...this.gunSel].filter((g) => this.sim.art.hands(g) < g.crew.length); let n = 0; for (const g of L) n += this.sim.art.recruit(g); this.effects(); const x = L[0]?.x ?? this.focus.x, z = L[0]?.z ?? this.focus.z; if (n) this.did(`${n} ${n === 1 ? "servente sai" : "serventes saem"} da retaguarda para o canhão`, x, z); else this.deny(L.length ? "Não há mais serventes na retaguarda" : "As guarnições estão completas", x, z); }
  /** Manda a companhia servir num canhão abandonado, nosso ou do inimigo. */
  manGun(g: Gun, L = this.sim.cos.filter((c) => this.own(c) && !c.eng && !c.cav && !c.band && c.active > 7).sort((a, b) => Math.hypot(a.cx - g.x, a.cz - g.z) - Math.hypot(b.cx - g.x, b.cz - g.z))) {
    const c = L[0]; if (!c) { this.deny("Não há companhia livre para o canhão", g.x, g.z); return; } const foe = g.side !== this.side, a = g.side ? 0 : Math.PI; if (Math.hypot(c.cx - g.x, c.cz - g.z) > 12) this.sim.order(c, "move", clamp(g.x - Math.sin(a) * 4, 4, W - 4), clamp(g.z - Math.cos(a) * 4, 4, D - 4), { face: a }); c.gunT = g;
    this.did(`${c.name} do ${c.b.short}: ${c.up ? "encravar o canhão" : foe ? "tomar o canhão inimigo" : "guarnecer o canhão"}`, g.x, g.z);
  }
  /** Escolhe um canhão inimigo vazio, para mandar tomá-lo. */
  claim(g: Gun) { this.sel.clear(); this.medSel = false; this.trench = null; this.box = null; this.armed = null; this.man = null; this.prize = g; this.version++; }
  release() { const L = [...this.gunSel]; for (const g of L) this.sim.art.release(g); if (L.length) this.did("Infantes devolvidos às companhias", L[0].x, L[0].z); }
  /** Montar e apear os esquadrões escolhidos. */
  ride() { const L = [...this.sel].filter((c) => c.cav && this.own(c)); if (!L.length) return; const up = !L.some((c) => c.up); for (const c of L) this.sim.cav.ride(c, up); this.did(`${this.who(L)}: ${up ? "montar" : "apear, clavinas à mão"}`, L[0].cx, L[0].cz); }
  pickGuns(L = this.ownGuns, add = false) { if (!L.length) return; const was = add ? [...this.gunSel] : []; this.sel.clear(); this.trench = null; this.box = null; this.placing = false; this.giving = false; this.armed = null; this.medSel = false; for (const g of [...was, ...L]) this.gunSel.add(g); this.version++; }
  gunsDo(k: "free" | "cease" | "move" | "aim" | Load) { if (k === "aim") { this.gunAim = !this.gunAim; this.gunMove = false; this.version++; return; } if (k === "move") { this.gunMove = !this.gunMove; this.gunAim = false; this.version++; return; } const L = [...this.gunSel]; for (const g of L) if (k === "free") this.sim.art.free(g); else if (k === "cease") this.sim.art.cease(g); else g.load = k; if (L.length) this.did(`${L.length > 1 ? `${L.length} canhões` : `Canhão ${L[0].no}`}: ${k === "free" ? "fogo à vontade" : k === "cease" ? "cessar fogo" : k === "auto" ? "munição automática" : k}`, L[0].x, L[0].z); }
  private reach(a: THREE.Vector3, b: THREE.Vector3, moved: boolean) { return moved ? clamp(Math.hypot(b.x - a.x, b.z - a.z), 6, 60) : 14; }
  private gunOrder(x: number, z: number, p: THREE.Vector3) {
    const A = this.sim.art, L = [...this.gunSel]; const eg = this.gunAt(x, z), hit = eg && eg.side !== this.side ? eg : null; if (this.gunMove) { let n = 0; L.forEach((g, i) => { if (A.move(g, clamp(x + (i - (L.length - 1) / 2) * 12, 6, W - 6), z)) n++; }); if (n) this.did(`Artilharia: levar ${n > 1 ? `${n} canhões` : "o canhão"} para lá`, x, z); if (n < L.length) this.deny("Ali não dá para assentar o canhão: água, vala ou obstáculo", x, z); this.gunMove = false; this.version++; return; }
    const foe = hit ? null : this.foeAt(p); if (hit) { x = hit.x; z = hit.z; } for (const g of L) if (foe) A.engage(g, foe); else A.bombard(g, x, z); this.did(foe ? `Artilharia: fogo ${foe.cav ? "no" : "na"} ${foe.name} do ${foe.b.short}` : hit ? "Artilharia: fogo no canhão inimigo" : "Artilharia: bater o ponto marcado", x, z);
  }
  // ---------- trincheiras ----------
  /** Entrega a obra escolhida: à companhia indicada ou à mais próxima. */
  assign(t: Trench, pick: Company[] = [], em: { x: number; z: number } | null = null) {
    const S = this.sim, dig = !S.parede.pronta(t), passa = em && !dig ? pick.filter((q) => this.own(q) && (q.band || (q.cav && q.up))) : [], L = pick.filter((q) => this.own(q) && !passa.includes(q));
    if (em && passa.length) { const sel = this.sel; this.sel = new Set(passa); this.issue("move", em.x, em.z); this.sel = sel; if (!L.length) return null; } // cavaleiros e banda não entram na vala: formam junto dela
    const G = em && t.kind < 2, m = G ? this.naVala(t, em) : t.st[t.st.length >> 1], outras = S.cos.filter((q) => q.trench === t && q.active > 0 && !L.includes(q)), R = L.length && !dig ? S.guarnece(t, this.side, L, G ? S.ao(t, em.x, em.z) : null) : [S.assign(t, this.side, L, true)].filter((c): c is Company => !!c), c = R[0] ?? null; this.giving = false; this.version++;
    if (c) { const f = R.some((q) => (S.trechos(t, this.side, q.moving ? [{ c: q, u: q.em?.u ?? t.L / 2 }] : [], false).find((o) => o.id === q.id)?.f ?? 0) > 0), junto = outras.some((q) => q.side === this.side); this.did(`${R.length > 1 ? this.who(R) : `${c.name} do ${c.b.short}`}: ${dig ? (junto ? "ajudar a cavar a obra" : "assumir a obra") : junto || R.length > 1 ? (f ? "guarnecer a trincheira em fileiras duplas" : "guarnecer a trincheira, ao lado de quem está nela") : "guarnecer a trincheira"}`, m.x, m.z); }
    else this.deny(this.crew(t)?.side === 1 - this.side ? "O inimigo está nessa obra" : t.kind > 1 && !dig ? "Esta obra já está pronta e não se guarnece" : "Não há companhia livre que possa assumir esta obra", m.x, m.z); return c;
  }
  /** O ponto da vala diante de onde se clicou. */
  private naVala(t: Trench, p: { x: number; z: number }) { const u = this.sim.ao(t, p.x, p.z); return { x: t.a.x + t.ux * u, z: t.a.z + t.uz * u }; }
  /** Com companhias escolhidas e o cursor numa vala pronta: os lugares que elas tomariam. */
  private lugares: { k: string; at: number; L: { x: number; z: number; f: number }[] } = { k: "", at: 0, L: [] };
  private previa() {
    if (!this.over || !this.sel.size || this.armed && this.armed !== "move" || this.placing || this.drag || this.gunSel.size) return []; const m = this.world(this.mouse.x, this.mouse.y), t = m && this.trenchAt(m.x, m.z); if (!t || t.kind > 1 || !this.sim.parede.pronta(t)) return [];
    const u = this.sim.ao(t, m.x, m.z), k = `${t.id}:${Math.round(u * 2)}:${[...this.sel].map((c) => c.id).join()}`, now = performance.now(); if (k !== this.lugares.k || now - this.lugares.at > 500) this.lugares = { k, at: now, L: this.sim.previa(t, this.side, [...this.sel].filter((c) => this.own(c) && !c.band && !(c.cav && c.up)), u) }; return this.lugares.L;
  }
  give() { this.giving = !!this.trench && !this.giving; this.version++; }
  raze() {
    for (const t of this.trench ? [this.trench] : []) { const m = t.st[t.st.length >> 1]; if (t.raze) { t.raze = false; this.sim.ter.navDirty = true; this.did("Desmanche suspenso", m.x, m.z); continue; }
      const c = this.sim.raze(t, this.side); if (c) this.did(c === "gone" ? "Obra cancelada" : `${c.name} do ${c.b.short}: desmanchar a obra`, m.x, m.z); else this.deny(this.sim.fixed(t) ? "O Fosso de Mallet não se desmancha" : "Não há companhia livre para desmanchar esta obra", m.x, m.z); } this.version++;
  }
  crew(t: Trench) { return this.sim.cos.find((c) => c.trench === t && c.active > 0) ?? null; }
  selectBox(b: Box | Barril | null) { this.sel.clear(); this.medSel = false; this.trench = null; this.armed = null; this.placing = false; this.box = b; this.version++; }
  // ---------- suprimentos ----------
  get supply() { return this.sim.supply[this.side]; }
  recruit(n: number) { let k = 0; for (; k < n; k++) if (!this.supply.create()) break; this.effects(); const d = this.supply.depot; if (k) this.did(k === 1 ? "Mais um carregador" : `Mais ${k} carregadores`, d.x, d.z); if (k < n) this.deny("Limite de 60 carregadores vivos", d.x, d.z); this.version++; }
  hire(n: number) { let k = 0; for (; k < n; k++) if (!this.supply.hire()) break; this.effects(); const d = this.supply.depot; if (k) this.did(k === 1 ? "Mais um entregador de cartuchos" : `Mais ${k} entregadores de cartuchos`, d.x, d.z); if (k < n) this.deny("Limite de 40 entregadores vivos", d.x, d.z); this.version++; }
  /** Escolhe a obra e arma o traçado. Barricada, estacas e ponte são só dos engenheiros. */
  build(k: Kind) { const on = this.armed === "entrench" && this.kind === k; this.armed = null; if (!on) { this.arm("entrench"); this.kind = k; } this.version++; }
  get sappers() { return [...this.sel].some((c) => c.eng && c.active > 0); }
  /** Pega uma caixa de munição ou um barril de água para pôr no chão; de novo, larga. */
  placeBox(k: "caixa" | "barril" = "caixa") { if (k === "barril" && !this.sim.barris.resta(this.side)) { this.placing = false; this.deny(`Os ${BARRIS} barris já estão no campo: retire um para usá-lo aqui`, this.focus.x, this.focus.z); } else this.placing = this.placing === k ? false : k; this.armed = null; this.version++; }
  /** A tecla M: caixa, barril, nada. */
  private troca() { if (this.placing === "caixa" && this.sim.barris.resta(this.side)) this.placeBox("barril"); else if (this.placing) this.placeBox(this.placing); else this.placeBox(); }
  /** Atende o aviso de fogo: um barril ao pé da vala ameaçada. */
  barrilNa(t: Trench, x: number, z: number) { const b = this.sim.barris.naVala(t, this.side, x, z); if (b) this.did("Barril de água posto", b.x, b.z); else this.deny("Não há lugar para o barril junto desta trincheira", x, z); this.version++; }
  removeBox() { const b = this.box; if (b && "barril" in b) { this.sim.barris.tira(b); this.did("Barril de água de volta à reserva", b.x, b.z); } else if (b) { this.supply.remove(b); this.did("Caixa de munição retirada", b.x, b.z); } this.box = null; this.version++; }
  /** O traçado que seria cavado agora, com o rato onde está. */
  plan(): TrenchPlan | null {
    if (this.armed !== "entrench" || !this.sel.size) return null; const d = this.drag, L = [...this.sel].filter((c) => this.own(c)), m = this.world(this.mouse.x, this.mouse.y);
    if (!d?.w || !d.moved || !m || d.b === 1) { this.faceWas = undefined; return null; } // sem arrastar não há obra: só o círculo no cursor
    const q = planTrench(this.sim, this.side, L, d.w, m, this.lado === 1, { kind: this.kind, dois: this.lado === 2, hand: true, snap: this.snapR, free: this.free, prev: this.faceWas }); this.faceWas = q ? q.face + (this.lado === 1 ? Math.PI : 0) : undefined; return q;
  }
  /** Alcance do engate: cresce com a distância da câmera, para ser o mesmo na tela. */
  private get snapR() { return clamp(this.dist * 0.06, 2, 7); }
  /** Círculos do traçado: onde a obra começa e onde o cursor está, já engatados. */
  private dots(plan: TrenchPlan | null): { x: number; z: number; on: boolean }[] {
    if (this.armed !== "entrench" || !this.sel.size) return []; const d = this.drag, m = this.world(this.mouse.x, this.mouse.y), at = (p: { x: number; z: number }) => { const q = this.kind > 1 || this.free ? null : snapEnd(this.sim, this.side, p.x, p.z, this.snapR); return q ? { x: q.x, z: q.z, on: true } : { x: p.x, z: p.z, on: false }; };
    if (plan) { const E = [plan.segs[0].a, plan.segs[plan.segs.length - 1].b]; return E.map((e) => ({ x: e.x, z: e.z, on: plan.joins.some((j) => Math.hypot(j.x - e.x, j.z - e.z) < 0.1) })); }
    if (d?.w && d.b !== 1) return m && d.moved ? [at(d.w), at(m)] : [at(d.w)]; return this.over && m ? [at(m)] : [];
  }
  private boxAt(x: number, z: number) { let r: Box | Barril | null = null, m = 1.6; for (const b of [...this.supply.boxes, ...this.sim.barris.campo(this.side)]) { const d = Math.hypot(b.x - x, b.z - z); if (d < m) { m = d; r = b; } } return r; }
  selectTrench(t: Trench | null) { this.sel.clear(); this.medSel = false; this.box = null; this.placing = false; this.trench = t; this.giving = false; this.armed = null; this.version++; }
  /** Trincheiras a que os botões se referem: a escolhida, ou as das companhias selecionadas. */
  trenches(): Trench[] { return this.trench ? [this.trench] : [...this.sel].map((c) => c.trench).filter((t): t is Trench => !!t); }
  improve() {
    const L = this.trenches().filter((t) => t.up < 1); if (!L.length) { if (this.sel.size) this.deny("Nenhuma companhia escolhida está numa trincheira por melhorar", this.focus.x, this.focus.z); return; }
    for (const t of L) { const m = t.st[t.st.length >> 1]; if (t.want && this.crew(t)) { t.want = false; this.did("Sacos de areia suspensos", m.x, m.z); continue; } const c = this.sim.improve(t, this.side); if (c) this.did(`${c.name} do ${c.b.short}: ${this.sim.ter.done(t) < 1 ? "terminar de cavar e " : ""}pôr sacos de areia`, m.x, m.z); else this.deny("Não há companhia livre para reforçar esta trincheira", m.x, m.z); } this.version++;
  }
  /** Andamento da obra: fração pronta, braços trabalhando e segundos que faltam nesse ritmo. */
  work(t: Trench) {
    const c = this.crew(t), T = this.sim.ter, dug = T.done(t), dig = dug < 0.995, w = c ? c.men.filter((s) => s.st === "ok" && (s.act === "dig" || s.act === "bag")).length : 0;
    const left = !w ? 0 : t.raze ? (t.st.reduce((a, q) => a + q.p, 0) * trabalho(t)) / (w * 2 * (c!.eng ? 3 : 1)) : dig ? (t.st.reduce((a, q) => a + 1 - q.p, 0) * trabalho(t)) / (w * (c!.eng ? 3 : 1)) : ((1 - t.up) * (t.dois ? 60 : 30) * (c!.eng ? 8 : c!.n0)) / w; return { c, dig, w, left, p: dig ? dug : t.up };
  }
  private trenchAt(x: number, z: number) { for (const r of [1.2, 2, 3, 4]) for (const t of this.sim.ter.trenches) if (this.sim.ter.onTrench(t, x, z, r) && (t.side === this.side || this.crew(t)?.side !== 1 - this.side)) return t; return null; }
  selectMed() { this.trench = null; this.box = null; this.placing = false; this.sel.clear(); this.medSel = true; this.armed = null; this.version++; }
  // ---------- postos avançados ----------
  /** Escolhe um posto para mudar de lugar; de novo no mesmo, desiste. */
  mudaPosto(p: Posto) { const on = this.mudando === p; this.selectMed(); this.mudando = on ? null : p; this.version++; }
  fechaPosto(p: Posto) { const novo = p.st === "vai"; if (this.mudando === p) this.mudando = null; this.sim.med[this.side].postos.fecha(p); this.did(novo ? "Posto avançado cancelado" : "Fechar o posto avançado", p.x, p.z); }
  /** Clique direito no campo com o Corpo de Saúde escolhido: abre um posto, ou muda o que está à espera. */
  private poePosto(x: number, z: number) {
    const P = this.sim.med[this.side].postos, m = this.mudando, no = m ? P.muda(m, x, z) : P.abre(x, z); if (no) { this.deny(no, x, z); return; }
    const p = m ?? P.L[P.L.length - 1], q = p.muda ?? p; this.mudando = null; this.did(m ? (p.st === "vai" ? "Posto avançado: montar aqui" : "Posto avançado: mudar para cá") : "Posto avançado marcado: dois enfermeiros vão montá-lo", q.x, q.z);
  }
  /** Mais `n` duplas de padioleiros, que saem do hospital. */
  duplas(n: number) { const M = this.sim.med[this.side], h = HOSPITAL[this.side]; let k = 0; while (k < n && M.cria()) k++; this.effects(); if (k) this.did(k === 1 ? "Mais uma dupla de padioleiros" : `Mais ${k} duplas de padioleiros`, h.x, h.z); if (k < n) this.deny(M.teams.length >= MAX_DUPLAS ? `Limite de ${MAX_DUPLAS} duplas` : "Não há mais homens para padioleiros", h.x, h.z); this.version++; }
  private alvoP = { t: 0, ate: 0, x: -99, z: -99, X: 0, Z: 0, ok: false, on: false };
  /** O aro no cursor: onde o posto ficaria, ou o lugar que não serve. Confere no máximo 10 vezes por segundo; parado o cursor, uma vez por segundo, porque o inimigo anda. */
  private alvoPosto() {
    const A = this.alvoP, P = this.sim.med[this.side].postos; if (!this.medSel || !this.over || (!this.mudando && P.L.length >= POSTOS)) { A.on = false; return A; } const now = performance.now(); if (now < A.t) return A; A.t = now + 100;
    const w = this.world(this.mouse.x, this.mouse.y); if (!w) { A.on = false; return A; } if (A.on && now < A.ate && Math.hypot(w.x - A.x, w.z - A.z) < 0.3) return A;
    const q = P.lugar(w.x, w.z, this.mudando); A.ate = now + 1000; A.on = true; A.x = w.x; A.z = w.z; A.ok = typeof q !== "string"; A.X = typeof q === "string" ? w.x : q.x; A.Z = typeof q === "string" ? w.z : q.z; return A;
  }
  private buildLabels() {
    this.manEl = document.createElement("div"); this.manEl.className = "man"; this.overlay.appendChild(this.manEl); this.hospEl = document.createElement("div"); this.hospEl.className = "obj hosp"; this.overlay.appendChild(this.hospEl); this.penEl = document.createElement("div"); this.penEl.className = "obj hosp"; this.overlay.appendChild(this.penEl); this.depotEl = document.createElement("div"); this.depotEl.className = "obj hosp"; this.overlay.appendChild(this.depotEl);
    for (const o of this.sim.objs) { const d = document.createElement("div"); d.className = "obj"; d.innerHTML = `<i></i><span>${o.name}</span>`; this.overlay.appendChild(d); this.objEl.push(d); }
    for (const c of this.sim.cos) {
      const e = document.createElement("button"); e.className = `chip ${c.side ? "py" : "br"}`; e.tabIndex = -1; e.innerHTML = `<b></b><span></span><em><i></i></em><u></u>`; this.overlay.appendChild(e);
      e.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); ev.preventDefault(); if (ev.button === 2 || c.side !== this.side) { if (c.side !== this.side && this.sel.size) this.issue(this.armed === "charge" ? "charge" : "attack", c.cx, c.cz, { tc: c }, ev.shiftKey); return; } this.pick(c, ev.shiftKey, ev.detail > 1); });
      e.addEventListener("contextmenu", (ev) => ev.preventDefault()); e.addEventListener("pointerenter", () => { this.sobre = c; }); e.addEventListener("pointerleave", () => { if (this.sobre === c) this.sobre = null; });
      const [n, st, , bar] = [e.children[0], e.children[1], e.children[2], e.children[2].children[0]] as HTMLElement[]; this.chips.push({ c, el: e, n, st, bar });
    }
  }
  /** Companhia sob o cursor, no campo ou na faixa de baixo: a etiqueta dela diz o que está fazendo. */
  sobre: Company | null = null;
  /** Onde cada etiqueta está presa e o que já foi escrito nela. `p` põe o ponto do campo em `rv`; `X`, `Y`: lugar na tela. */
  private presas = new Map<HTMLElement, { p: () => unknown; on: boolean; ve: boolean | null; tr: string; X: number; Y: number }>(); private rv = new THREE.Vector3(); private rotT = 0; private rotV = -1; private rotS: Company | null = null;
  private prende(e: HTMLElement, p: () => unknown, on: boolean) { const q = this.presas.get(e); if (q) { q.p = p; q.on = on; } else this.presas.set(e, { p, on, ve: null, tr: "", X: 0, Y: 0 }); }
  /** Etiquetas: a posição acompanha cada quadro; o que está escrito nelas se confere a cada 0,1 s, ou na hora em que o jogador mexe em algo. */
  private labels() {
    const S = this.sim, now = performance.now();
    for (const g of this.gunSel) if (g.side !== this.side || g.wreck) this.gunSel.delete(g); if (this.prize && (this.prize.side === this.side || this.prize.wreck)) { const g = this.prize; this.prize = null; if (!g.wreck) this.pickGuns([g]); }
    { const m = this.man; if (m && (m.s.name !== m.name || m.s.st === "gone")) this.man = null; } { const b = this.box; if (b && ("barril" in b ? !b.posto : b !== this.supply.depot && !this.supply.boxes.includes(b))) this.box = null; } if (this.trench && !S.ter.trenches.includes(this.trench)) { this.trench = null; this.giving = false; }
    if (now >= this.rotT || this.version !== this.rotV || this.sobre !== this.rotS) { this.rotT = now + 100; this.rotV = this.version; this.rotS = this.sobre; this.escreve(); }
    this.rastros(); this.borroes(); const w = this.w, h = this.h, v = this.rv;
    for (const [e, q] of this.presas) {
      if (!e.isConnected) { this.presas.delete(e); continue; } let ok = q.on; if (ok) { q.p(); v.project(this.cam); ok = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; }
      if (ok !== q.ve) { q.ve = ok; e.style.display = ok ? "" : "none"; } if (!ok) continue; q.X = ((v.x + 1) * w) / 2; q.Y = ((1 - v.y) * h) / 2; const tr = `translate(${q.X.toFixed(1)}px,${q.Y.toFixed(1)}px) translate(-50%,-100%)`; if (tr !== q.tr) e.style.transform = q.tr = tr;
    }
  }
  private escreve() {
    const S = this.sim, v = this.rv, far = this.dist > 210, place = (e: HTMLElement, x: number, y: number, z: number, on: boolean) => this.prende(e, () => v.set(x, y, z), on);
    for (const { c, el, n, st, bar } of this.chips) {
      const own = c.side === this.side, seen = own || S.winner >= 0 || S.seen(c, this.side, 8), on = c.active > 0 && (seen || !this.layers.fog); this.prende(el, () => v.set(c.cx, S.ter.at(c.cx, c.cz) + 3.4, c.cz), on); if (!on) continue;
      esc(n, String(c.active)); marca(el, "unseen", String(!seen)); marca(el, "shaky", String(own && c.shaky)); { const perto = this.sel.has(c) || this.sobre === c; esc(st, !own ? "" : c.shaky ? (perto && !far ? `${statusOf(c)} · vacila` : "vacila") : far ? "" : this.layers.cover ? `${c.men.filter((s) => s.st === "ok" && coverState(s) === 0).length} protegidos` : perto ? statusOf(c) : ""); } enche(bar, (100 * c.active) / c.n0); marca(el, "sel", String(this.sel.has(c))); marca(el, "sup", c.sup > 0.45 ? "2" : c.sup > 0.18 ? "1" : "0"); { const u = el.children[3] as HTMLElement, [k, txt] = this.selo(c); esc(u, txt); marca(u, "k", k); }
    }
    for (const g of S.art.guns) {
      let e = this.gunEl.get(g); if (!e) { e = document.createElement("button"); e.className = "tr gun"; e.tabIndex = -1; e.innerHTML = "<span></span><em><i></i></em>"; e.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); ev.preventDefault(); if (g.side === this.side && ev.button === 0) this.pickGuns([g], ev.shiftKey); else if (g.side !== this.side && ev.button === 0 && !this.sel.size && !this.gunSel.size) this.claim(g); else if (ev.button === 2 || g.side !== this.side) this.atGun(g, ev.shiftKey); }); e.addEventListener("contextmenu", (ev) => ev.preventDefault()); this.overlay.appendChild(e); this.gunEl.set(g, e); }
      const on = !g.wreck && this.spotted(g); this.prende(e, () => v.set(g.x, S.ter.at(g.x, g.z) + 2.6, g.z), on); if (!on) continue; const own = g.side === this.side, idle = !S.art.alive(g); marca(e, "foe", String(!own)); marca(e, "idle", String(idle)); marca(e, "sel", String(this.gunSel.has(g))); esc(e.children[0], !own ? `Canhão inimigo${idle ? (S.cos.some((c) => c.gunT === g && c.side === this.side) ? " · indo tomar" : " · vazio, clique para tomar") : ""}` : idle || (!far && this.gunSel.has(g)) ? `Canhão ${g.no} · ${g.status}` : `Canhão ${g.no}`); enche(e.children[1].children[0] as HTMLElement, g.ready ? 100 : clamp(100 - (g.t / GUN.load) * 100, 0, 100));
    }
    { const s = this.man?.s; this.prende(this.manEl, () => s && v.set(s.x, S.ter.at(s.x, s.z) + (s.up ? 3.2 : s.st === "ok" || s.st === "rout" ? 2.3 : s.st === "down" && !caido(s) ? 1.75 : 0.9), s.z), !!s); if (s) { const a = S.mente.gente.de(s).apelido; esc(this.manEl, nameOf(s) + (a ? `, “${a}”` : "")); } }
    for (const [b, e] of this.boxEl) if (b.side !== this.side || ("barril" in b ? !b.posto : !this.supply.boxes.includes(b))) { e.remove(); this.boxEl.delete(b); }
    const dp = this.supply.depot; for (const b of [dp, ...this.supply.boxes, ...S.barris.campo(this.side)]) { const agua = "barril" in b;
      let e = this.boxEl.get(b); if (!e && b !== dp) { e = document.createElement("button"); e.className = agua ? "tr cx agua" : "tr cx"; e.tabIndex = -1; e.innerHTML = "<span></span>"; e.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); ev.preventDefault(); if (ev.button === 0) this.selectBox(b); }); this.overlay.appendChild(e); this.boxEl.set(b, e); }
      if (!e) continue; const on = this.dist < (agua ? 110 : 190) || this.box === b || (agua ? this.placing === "barril" : b.n <= 0); place(e, b.x, S.ter.at(b.x, b.z) + 1.9, b.z, on); if (!on) continue; marca(e, "empty", String(agua ? b.n < 1 : b.n <= 0)); marca(e, "sel", String(this.box === b)); esc(e.children[0], agua ? (b.n < 1 ? "Barril vazio" : `Água: ${Math.floor(b.n)} ${b.n < 2 ? "balde" : "baldes"}`) : b.n > 0 ? `${b.n} cartuchos` : "Caixa vazia");
    }
    place(this.depotEl, dp.x, S.ter.at(dp.x, dp.z) + 3.2, dp.z, true); esc(this.depotEl, `Paiol · ${this.supply.alive} carregadores`);
    const M = S.med[this.side], H = HOSPITAL[this.side]; place(this.hospEl, H.x, S.ter.at(H.x, H.z) + 5, H.z, true); esc(this.hospEl, `Hospital · ${M.inBed}`); { const J = S.prison[this.side], P = PEN[this.side], n = J.inside, w = J.coming; place(this.penEl, P.x, S.ter.at(P.x, P.z) + 3, P.z, n + w > 0); esc(this.penEl, `Prisioneiros · ${n}${w ? `, ${w} a caminho` : ""}`); }
    if (this.mudando && !M.postos.L.includes(this.mudando)) { this.mudando = null; this.version++; } for (const [p, e] of this.postoEl) if (!M.postos.L.includes(p)) { e.remove(); this.postoEl.delete(p); }
    for (const p of M.postos.L) { let e = this.postoEl.get(p); if (!e) { e = document.createElement("div"); e.className = "obj hosp"; this.overlay.appendChild(e); this.postoEl.set(p, e); } place(e, p.x, S.ter.at(p.x, p.z) + 3.6, p.z, true); esc(e, `Posto ${p.num} · ${postoEm(p, M.postos.ocupadas(p))}`); }
    for (const [id, e] of this.trEl) if (!S.ter.trenches.some((t) => t.id === id)) { e.remove(); this.trEl.delete(id); }
    for (const t of S.ter.trenches) {
      const k = this.work(t), mine = k.c ? k.c.side === this.side : t.side === this.side, busy = !!k.c && k.w > 0 && (k.dig || t.want || t.raze); let e = this.trEl.get(t.id); const on = mine && (busy || this.trench === t || (k.dig && this.dist < 260) || (this.dist < 130 && !!k.c && this.sel.has(k.c)) || (this.dist < 130 && !k.c)); // vala pronta e guarnecida só diz que é vala quando interessa
      if (!e) { if (!on) continue; e = document.createElement("button"); e.className = "tr"; e.tabIndex = -1; e.innerHTML = "<span></span><em><i></i></em>"; e.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); ev.preventDefault(); if (ev.button === 0) this.selectTrench(t); else if (ev.button === 2 && this.sel.size) { const r = this.el.getBoundingClientRect(); this.assign(t, [...this.sel], this.world(ev.clientX - r.left, ev.clientY - r.top)); } }); e.addEventListener("contextmenu", (ev) => ev.preventDefault()); this.overlay.appendChild(e); this.trEl.set(t.id, e); }
      const m = t.st[t.st.length >> 1], x = m.x + Math.sin(t.face) * 4, z = m.z + Math.cos(t.face) * 4; place(e, x, S.ter.at(x, z) + 0.2, z, on); if (!on) continue;
      marca(e, "busy", String(busy)); marca(e, "stuck", String(!busy && k.dig && !k.c && !this.sim.cos.some((c) => c.works.includes(t)))); marca(e, "sel", String(this.trench === t)); esc(e.children[0], busy ? `${t.raze ? "Desmanchando" : k.dig ? (t.kind ? WORKS[t.kind] : "Cavando") : "Sacos de areia"} ${Math.floor((t.raze ? 1 - S.ter.done(t) : k.p) * 100)}% · ${k.w} homens · ${Math.ceil(k.left)} s` : k.dig ? `${WORKS[t.kind]} ${Math.floor(k.p * 100)}%${k.c ? "" : this.sim.cos.some((c) => c.works.includes(t)) ? ` · na fila, ${Math.max(...this.sim.cos.map((c) => c.works.indexOf(t))) + 1}ª` : " · parada"}` : t.kind ? WORKS[t.kind] : t.up >= 1 ? "Trincheira reforçada" : "Trincheira"); enche(e.children[1].children[0] as HTMLElement, k.p * 100);
    }
    S.objs.forEach((o, i) => { const e = this.objEl[i], b = e.children[0] as HTMLElement; place(e, o.x, S.ter.at(o.x, o.z) + 7, o.z, true); marca(e, "o", String(o.owner)); enche(b, o.prog * 100); marca(b, "o", String(o.taker)); });
  }
  /** Último lugar em que cada companhia inimiga foi vista: a mancha muda de tamanho com a câmera, então acompanha cada quadro. */
  private borroes() {
    const S = this.sim, w = this.w, h = this.h, v = this.rv, px = h / (0.768 * Math.max(8, this.dist)), poe = (s: CSSStyleDeclaration, k: "width" | "height" | "display" | "transform", t: string) => { if (s[k] !== t) s[k] = t; };
    for (const m of this.marcas) {
      const e = this.marcaEl.get(m.c.id); if (!e) continue; v.set(m.x, Math.max(0, S.ter.at(m.x, m.z)) + 0.5, m.z).project(this.cam); const ok = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; poe(e.style, "display", ok ? "" : "none"); if (!ok) continue;
      const x = ((v.x + 1) * w) / 2, y = ((1 - v.y) * h) / 2, i = e.children[0] as HTMLElement, L = clamp((22 + m.idade * 0.08) * px, 40, 260); poe(i.style, "width", `${Math.round(L)}px`); poe(i.style, "height", `${Math.round(L * clamp(Math.sin(this.pitch) + 0.1, 0.3, 1))}px`); marca(e, "borda", x < 330 ? "e" : x > w - 370 ? "d" : ""); marca(e, "alto", String(y < 140)); marca(e, "sel", String(this.marcaSel === m.c.id));
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; // a mancha fica centrada no lugar
    }
  }

  /** Balões de fala: um por homem, com a largura medida ao nascer. Ficam o tempo da frase e nunca menos de `LER` segundos de relógio, também em 2× e 4×; em pausa, ficam parados. */
  private baloes = new Map<string, { e: HTMLDivElement; w: number; h: number; s: Soldier; name: number; txt: string; ini: number; ate: number; grito: boolean }>(); private apelidos = new Map<number, HTMLDivElement>(); private papoPerto = false; private relogio = 0; private gritado = new Map<string, number>();
  private manTam = { txt: "", w: 0, h: 0 };
  private balao() {
    const S = this.sim, t = S.t, w = this.w, h = this.h, v = new THREE.Vector3(), M = S.mente, perto = this.opt.falas && this.dist < 32 && S.winner < 0, B = this.baloes; this.papoPerto = false;
    const onde = (s: Soldier) => { if (this.men.vis[s.id] < 0.4 || (s.st !== "ok" && s.st !== "rout")) return null; const baixo = s.act === "sit" || s.act === "rest" || s.pose > 0; v.set(s.x, S.ter.at(s.x, s.z) + (s.up ? 3.2 : baixo ? 1.65 : 2.2), s.z).project(this.cam); return v.z > 1 || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98 ? null : { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2, d: Math.hypot(v.x, v.y) }; };
    interface Frase { id: string; s: Soldier; txt: string; t: number; ate: number; som: [Voice, number] | null; grito: boolean; x: number; y: number; d: number }
    const L: Frase[] = [], vem = (q: Omit<Frase, "x" | "y" | "d">, peso: number) => { const p = onde(q.s); if (p) L.push({ ...q, ...p, d: p.d + peso }); };
    if (perto) {
      for (const [id, b] of B) if (b.s.name === b.name && (t < b.ate || this.relogio - b.ini < LER)) vem({ id, s: b.s, txt: b.txt, t: 0, ate: b.ate, som: null, grito: b.grito }, -9); // quem já fala fica até o fim da frase
      const cala = new Set([...B.values()].map((b) => b.s.id)), ditos = new Set([...B.values()].map((b) => b.txt)), longe = (s: Soldier) => Math.hypot(s.x - this.focus.x, s.z - this.focus.z) > 60;
      for (const q of M.gente.conversas as Conversa[]) { if (longe(q.a)) continue; this.papoPerto = true; q.falas.forEach((f, i) => { const s = f.a ? q.a : q.b; if (t >= f.t && t < f.t + 2.6 && !cala.has(s.id)) vem({ id: `${s.id}:${q.t}:${i}`, s, txt: FALAS[s.side][f.n], t: f.t, ate: f.t + 2.6, som: ["fala", f.n], grito: false }, 0); }); }
      let n = 0; for (const b of B.values()) if (b.grito) n++; if (M.on.noticia) for (const a of M.noticia.avisos) { if (n >= 2) break; if (t - a.t >= 2 || cala.has(a.s.id) || longe(a.s)) continue; const g = gritoDe(a, S); if (ditos.has(g.txt) || this.relogio - (this.gritado.get(g.txt) ?? -99) < 14) continue; const k = L.length; vem({ id: `a${a.s.id}:${a.t}`, s: a.s, txt: g.txt, t: a.t, ate: a.t + 2.4, som: g.som, grito: true }, a.alto ? -0.7 : 0); if (L.length > k) { ditos.add(g.txt); cala.add(a.s.id); n++; } } // no máximo dois gritos ao mesmo tempo, sem repetir o que se ouviu há pouco
    }
    if (perto && S.balde.gritos.length) { let n = 0; for (const b of B.values()) if (b.grito) n++; for (const a of S.balde.gritos) if (n < 2 && t - a.t < 2 && Math.hypot(a.s.x - this.focus.x, a.s.z - this.focus.z) < 60 && this.relogio - (this.gritado.get(a.txt) ?? -99) >= 14 && ![...B.values()].some((b) => b.s === a.s || b.txt === a.txt)) { vem({ id: `b${a.s.id}:${a.t}`, s: a.s, txt: a.txt, t: a.t, ate: a.t + 2.2, som: null, grito: true }, 0); n++; } } // quem leva água, na mesma conta dos outros gritos
    const postos: { x: number; y: number; w: number; h: number }[] = [], vivos = new Set<string>(); const me = this.presas.get(this.manEl); if (this.man && me?.ve) { const m = this.manTam, txt = this.manEl.textContent ?? ""; if (m.txt !== txt) { m.txt = txt; m.w = this.manEl.offsetWidth; m.h = this.manEl.offsetHeight; } postos.push({ x: me.X, y: me.Y, w: m.w, h: m.h }); }
    for (const q of L.sort((a, b) => a.d - b.d)) {
      if (vivos.size >= 4) break; let b = B.get(q.id); const novo = !b;
      if (!b) { const e = document.createElement("div"); e.className = "balao"; if (q.grito) e.dataset.grito = "true"; e.textContent = q.txt; this.overlay.appendChild(e); b = { e, w: e.offsetWidth, h: e.offsetHeight, s: q.s, name: q.s.name, txt: q.txt, ini: this.relogio, ate: q.ate, grito: q.grito }; }
      let y = q.y, k = 0; for (; k < 4; k++) { const c = postos.find((p) => Math.abs(p.x - q.x) < (p.w + b!.w) / 2 + 4 && y > p.y - p.h - 3 && y - b!.h < p.y + 3); if (!c) break; y = c.y - c.h - 4; } // ocupado: sobe um degrau
      if (k === 4 || y - b.h < 0) { if (novo) b.e.remove(); continue; }
      postos.push({ x: q.x, y, w: b.w, h: b.h }); vivos.add(q.id); b.e.style.transform = `translate(${q.x}px,${y}px) translate(-50%,-100%)`;
      if (novo) { B.set(q.id, b); if (q.grito) this.gritado.set(q.txt, this.relogio); if (q.som && t - q.t < 0.6 * Math.max(1, this.speed)) { const s = q.s, C = this.cam.position; if (this.audio.frase(s.side, q.som[1], Math.hypot(s.x - C.x, s.z - C.z, C.y - S.ter.at(s.x, s.z)), this.pan(s.x, s.z), s.seed, q.som[0])) this.spoke.set(s.id, t); } }
    }
    for (const [id, b] of B) if (!vivos.has(id)) { b.e.remove(); B.delete(id); }
    // apelidos: com a câmera perto, sobre os homens de nome do próprio exército, onde sobrar lugar
    const N = this.apelidos, vistos = new Set<number>(); if (this.dist < 42 && S.winner < 0) for (const s of M.vida.nomes[this.side]) {
      if (this.man?.s === s || vistos.size >= 6) continue; const p = onde(s); if (!p) continue; const txt = `“${M.gente.de(s).apelido}”`; let e = N.get(s.id); if (e && e.textContent !== txt) { e.remove(); e = undefined; } if (!e) { e = document.createElement("div"); e.className = "apelido"; e.textContent = txt; this.overlay.appendChild(e); N.set(s.id, e); }
      const lw = txt.length * 7.5, c = postos.some((q) => Math.abs(q.x - p.x) < (q.w + lw) / 2 && p.y > q.y - q.h && p.y - 17 < q.y); e.style.display = c ? "none" : ""; vistos.add(s.id); if (c) continue; postos.push({ x: p.x, y: p.y, w: lw, h: 17 }); e.style.transform = `translate(${p.x}px,${p.y - 5}px) translate(-50%,-100%)`;
    }
    for (const [id, e] of N) if (!vistos.has(id)) { e.remove(); N.delete(id); }
  }

  // ---------- notícia, planos e alarmes ----------
  /** Onde o inimigo foi visto pela última vez, com a névoa ligada. Relido quatro vezes por segundo. */
  private marcas: Marca[] = []; private marcaT = 0; private marcaEl = new Map<number, HTMLButtonElement>(); private marcaSel = -1;
  private rastros() {
    const S = this.sim, on = this.layers.fog && S.mente.on.noticia && S.winner < 0, now = performance.now(); if (!on) { if (this.marcas.length || this.marcaEl.size) { this.marcas = []; for (const e of this.marcaEl.values()) e.remove(); this.marcaEl.clear(); } this.marcaT = 0; return; }
    if (now < this.marcaT) return; this.marcaT = now + 250; this.marcas = S.mente.noticia.marcas(this.side).filter((m) => !S.seen(m.c, this.side, 8)); const vivas = new Set(this.marcas.map((m) => m.c.id)); // até 8 s, a etiqueta da companhia ainda está no campo
    for (const [id, e] of this.marcaEl) if (!vivas.has(id)) { e.remove(); this.marcaEl.delete(id); if (this.marcaSel === id) this.marcaSel = -1; }
    for (const m of this.marcas) {
      let e = this.marcaEl.get(m.c.id); if (!e) {
        e = document.createElement("button"); e.className = `marca ${m.c.side ? "py" : "br"}`; e.tabIndex = -1; e.innerHTML = "<i></i><span></span><em></em>"; const id = m.c.id;
        e.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); ev.preventDefault(); const q = this.marcas.find((o) => o.c.id === id); if (!q) return; if (ev.button === 2) { if (this.sel.size) this.issue("attack", q.x, q.z, {}, ev.shiftKey); } else this.marcaSel = this.marcaSel === id ? -1 : id; }); e.addEventListener("contextmenu", (ev) => ev.preventDefault()); this.overlay.appendChild(e); this.marcaEl.set(id, e);
      }
      e.children[1].textContent = `há ${tempo(m.idade)}`; e.children[2].textContent = vistoEm(m, S); e.style.setProperty("--a", (0.95 - 0.5 * Math.min(1, m.idade / 240)).toFixed(2)); e.setAttribute("aria-label", vistoEm(m, S));
    }
  }
  /** Retoma a partida acabada. A ficha de um inimigo, que o relatório deixa abrir, não pode seguir aberta: diria o que ele combinou. */
  segue(mais: boolean) { this.sim.goOn(mais); if (this.man && this.man.s.side !== this.side) this.man = null; this.version++; }
  /** Pedidos das companhias do jogador: os dois mais novos, o último em cima. */
  get pedidos(): Pedido[] { const S = this.sim, L = S.mente.on.planos && S.winner < 0 ? S.mente.planos.pedidos.filter((q) => q.lado === this.side && S.t < q.fim).slice(-2).reverse() : [], k = L.map((q) => q.id).join(); if (k !== this.pedidosK) { this.pedidosK = k; this.pedidosT = performance.now(); } return L; }
  private pedidoId = -1; private pedidosK = ""; private pedidosT = -1e9;
  /** O jogador apertou um botão do cartão. Se a pilha acabou de mudar, o clique era para outro cartão: não vale. */
  atende(q: Pedido, r: Resposta) {
    const now = performance.now(), P = this.sim.mente.planos, p = q.plano, a = esta; if (now - this.pedidosT < 400) return; if (!P.pedidos.some((o) => o.id === q.id)) { this.deny("Esse pedido já passou", q.x, q.z); return; }
    const nao = P.responde(q.id, r); if (nao) this.deny(nao, q.x, q.z); else if (r === "juntas" && p) { if (p.est === "fim") this.deny(`${this.who([p.a])}: ninguém pode levar o recado agora`, p.a.cx, p.a.cz); else this.did(`${this.who([p.a])}: combinar ${p.k === "fogo" ? "fogo cruzado" : "a carga"} com ${a(p.b)}`, q.x, q.z); }
    else if (r === "sozinha" && p) this.did(`${this.who([q.c])}: carregar à baioneta, sem esperar`, q.x, q.z); else if (r === "reserva" && q.quem) this.did(`${this.who([q.quem])}: socorrer ${a(q.c)}`, q.x, q.z); else if (r === "caixa") this.did(`Caixa de munição para ${a(q.c)}`, q.x, q.z); this.effects(); this.version++;
  }
  /** Planos que o jogador pode ver no campo: os seus e, sem névoa, os do inimigo. */
  private combinados(): Plano[] { const S = this.sim; return S.mente.on.planos && S.winner < 0 ? S.mente.planos.todos.filter((p) => (p.est === "recado" || p.est === "espera" || p.est === "sinal") && p.lado === this.side) : []; } // só os do jogador: o que o inimigo combinou é segredo até a corneta tocar
  private falsoT = new WeakMap<object, { ini: number; fim: number }>();
  /** O que vai pendurado na etiqueta da companhia: alarme na noite ou carga combinada. */
  private selo(c: Company): [string, string] {
    const S = this.sim, M = S.mente; if (S.winner >= 0 || c.side !== this.side) return ["", ""];
    const al = M.on.boato && M.on.noticia ? M.boato.alarmes.get(c.id) : undefined; if (al) { let q = this.falsoT.get(al); if (!q) this.falsoT.set(al, (q = { ini: this.relogio, fim: 0 })); if (!al.falso || this.relogio - q.ini < 2) return ["alarme", "Alarme"]; q.fim ||= this.relogio; if (this.relogio - q.fim < 5) return ["falso", "Alarme falso"]; } // muitos são desmentidos no mesmo segundo: o ícone fica dois, para dar tempo de ver
    if (M.on.planos && M.planos.alvo(c)) return ["plano", "Fogo cruzado"]; const p = M.on.planos ? M.planos.de(c) : null; return !p ? ["", ""] : p.k === "fogo" ? (p.a === c && p.est === "recado" ? ["plano", "Mandou um recado"] : ["", ""]) : p.est === "sinal" ? ["plano", "Toque de carga!"] : p.est === "espera" ? ["plano", "Esperando o toque"] : p.a === c ? ["plano", "Mandou um recado"] : ["", ""];
  }
  /** Leva a câmera e a ficha a um homem. */
  vai(s: Soldier) { if (!this.sel.has(s.c)) this.sel.clear(); this.medSel = false; this.trench = null; this.box = null; this.armed = null; this.placing = this.giving = false; this.man = { s, name: s.name }; this.ficha = true; this.folha = null; this.look(s.x, s.z); this.gDist = Math.min(this.gDist, 26); this.version++; }

  /** Clique com ordem num canhão: atacar, tomar ou guarnecer. */
  private atGun(g: Gun, later = false) {
    if (this.gunSel.size) { if (g.side !== this.side) for (const q of this.gunSel) this.sim.art.bombard(q, g.x, g.z); this.version++; return true; } const L = [...this.sel].filter((c) => this.own(c)); if (!L.length) return false;
    if (!this.sim.art.alive(g)) { const c = L.filter((q) => g.side !== this.side ? !q.band : !q.cav && !q.band); if (!c.length) return false; this.manGun(g, c); return true; } if (g.side === this.side) return false; this.issue("attack", g.x, g.z, {}, later); return true;
  }
  // ---------- comando ----------
  private own(c: Company) { return c.side === this.side && c.active > 0; }
  pick(c: Company, add = false, whole = false) { if (this.giving && this.trench) { if (this.own(c)) this.assign(this.trench, [c]); return; } this.ficha = false; this.medSel = false; this.box = null; this.placing = false; this.trench = null; if (!add) this.sel.clear(); const L = whole ? c.b.co : [c]; for (const q of L) if (this.own(q)) { if (add && !whole && this.sel.has(q)) this.sel.delete(q); else this.sel.add(q); } this.version++; }
  pickBat(i: number, add = false) { const b = this.sim.bats.filter((q) => q.side === this.side)[i]; if (!b) return; if (this.giving && this.trench && !b.band) { const dona = this.crew(this.trench), V = b.co.filter((c) => this.own(c) && c !== dona), L = V.filter((c) => !c.trench && !c.moving && c.order.k !== "charge" && c.stage !== "fight"); if (V.length) this.assign(this.trench, L.length ? L : V); /* quem está livre vai primeiro */ else this.deny("Não há outra companhia neste batalhão para assumir a obra", this.focus.x, this.focus.z); return; } this.giving = this.ficha = false; const now = performance.now(); this.medSel = false; this.box = null; this.placing = false; this.trench = null; if (!add) this.sel.clear(); for (const c of b.co) if (this.own(c)) this.sel.add(c); if (now - this.lastClick < 350) { const L = b.co.filter((c) => c.active); if (L.length) this.look(L.reduce((a, c) => a + c.cx, 0) / L.length, L.reduce((a, c) => a + c.cz, 0) / L.length); } this.lastClick = now; this.version++; }
  look(x: number, z: number) { this.gFocus.x = x; this.gFocus.z = z; }
  arm(k: OrderKind | null) {
    if (k && !this.sel.size) return;
    if (k === "charge" || k === "hold") for (const c of this.sel) { c.queue = []; this.sim.dropWorks(c); }
    if (k === "charge") { for (const c of this.sel) { const f = this.sim.nearestFoe(c); if (f && Math.hypot(f.cx - c.cx, f.cz - c.cz) < (c.up ? 190 : 110)) { this.sim.order(c, "charge", f.cx, f.cz, { tc: f }); this.did(`${c.name} do ${c.b.short}: carregar à baioneta n${esta(f).charAt(0)} ${f.name} do ${f.b.short}`, f.cx, f.cz); } else this.deny(`${c.name} do ${c.b.short}: nenhum inimigo à vista para carregar`, c.cx, c.cz); } this.version++; return; }
    if (k === "hold") { const L = [...this.sel]; for (const c of L) this.sim.order(c, "hold", c.cx, c.cz, { face: c.cd < 250 ? Math.atan2(c.tx - c.cx, c.tz - c.cz) : c.h }); this.did(`${this.who(L)}: parar e firmar`, L[0].cx, L[0].cz); return; }
    this.armed = this.armed === k ? null : k; this.lado = 0; this.kind = 0; this.placing = false; this.version++;
  }
  /** Próxima formação, a partir da que a primeira companhia escolhida tem agora: a mesma conta para a tecla F e para o botão. */
  giraForma() { const f = [...this.sel].find((c) => c.active > 0)?.form ?? this.form; this.setForm(f === "linha" ? "atiradores" : f === "atiradores" ? "coluna" : "linha"); }
  setForm(f: Form) { this.form = f; const L = [...this.sel]; for (const c of L) { c.form = f; c.layoutN = -1; } if (L.length) this.did(`${this.who(L)}: formar em ${f === "linha" ? "linha" : f === "coluna" ? "coluna" : "atiradores"}`, L[0].cx, L[0].cz); this.version++; }
  setFire(f: FireMode) { const L = [...this.sel]; for (const c of L) this.sim.setFire(c, f); if (L.length) this.did(`${this.who(L)}: fogo ${f === "salva" ? "por salva" : f === "perto" ? "só de perto" : "à vontade"}`, L[0].cx, L[0].cz); this.version++; }
  volley() { const L = [...this.sel]; for (const c of L) this.sim.volley(c); if (L.length) this.did(`${this.who(L)}: fogo!`, L[0].cx, L[0].cz); }
  /** Reagrupar: o capitão de cada companhia escolhida chama os dispersos. */
  rally() { for (const c of this.sel) this.reune(c); this.version++; }
  saveGroup(i: number) { const L = [...this.sel].filter((c) => this.own(c)); if (!L.length) return; this.groups[i] = L; this.did(`Grupo ${i + 7} guardado: ${this.who(L)}`, L[0].cx, L[0].cz); }
  pickGroup(i: number, add = false) {
    const L = this.groups[i].filter((c) => this.own(c)); if (!L.length) return; this.medSel = false; this.box = null; this.placing = false; this.trench = null; this.giving = this.ficha = false; if (!add) this.sel.clear(); for (const c of L) this.sel.add(c);
    const now = performance.now(); if (now - this.groupT < 350) this.look(L.reduce((a, c) => a + c.cx, 0) / L.length, L.reduce((a, c) => a + c.cz, 0) / L.length); this.groupT = now; this.version++;
  }
  private waiting = false;
  clearQueue() { const L = [...this.sel]; for (const c of L) { c.queue = []; this.sim.dropWorks(c); } if (L.length) this.did(`${this.who(L)}: fila de ordens limpa`, L[0].cx, L[0].cz); this.version++; }
  /** `later` (Shift): a ordem espera as anteriores terminarem. */
  issue(k: OrderKind, x: number, z: number, o: { face?: number; width?: number; tc?: Company } = {}, later = false) {
    const L = [...this.sel].filter((c) => this.own(c)); if (!L.length) return;
    if (!this.waiting) this.did(`${this.who(L)}: ${VERB[k]}${o.tc ? ` ${o.tc.cav ? "o" : "a"} ${o.tc.name} do ${o.tc.b.short}` : ""}${later && k !== "charge" ? ", depois das ordens atuais" : ""}`, x, z);
    if (later && k !== "charge") { const armed = this.armed; this.waiting = true; this.sim.after(k, () => this.issue(k, x, z, o)); this.waiting = false; this.armed = armed; return; }
    if (k === "charge" || !later) for (const c of L) if (!this.waiting) this.sim.dropWorks(c);
    if (L.length === 1) { this.sim.order(L[0], k, x, z, { ...o, form: k === "attack" ? "atiradores" : this.form }); }
    else {
      const groups = this.sim.bats.map((b) => L.filter((c) => c.b === b)).filter((g) => g.length), mx = L.reduce((a, c) => a + c.cx, 0) / L.length, mz = L.reduce((a, c) => a + c.cz, 0) / L.length;
      const f = o.face ?? Math.atan2(x - mx, z - mz), lx = Math.cos(f), lz = -Math.sin(f), ce = (g: Company[]) => g.reduce((a, c) => a + c.cx * lx + c.cz * lz, 0) / g.length; groups.sort((a, b) => ce(a) - ce(b));
      const gap = o.width ? o.width / groups.length : k === "attack" ? 70 : 100;
      groups.forEach((g, i) => { const q = (i - (groups.length - 1) / 2) * gap; this.sim.orderBat(g[0].b, k, x + lx * q, z + lz * q, { face: o.face ?? (groups.length > 1 ? f : undefined), width: o.width ? gap : undefined, tc: o.tc, form: this.form, only: g }); });
    }
    this.armed = null; this.version++;
  }
  /** Todas as ordens dadas na partida, a mais nova no fim. */
  sent: Sent[] = []; private sentId = 0; private ping: { x: number; z: number; t: number } | null = null;
  /** Registra uma ordem cumprida: entra na lista, toca as batidas e marca o chão. */
  did(text: string, x: number, z: number) { this.sent.push({ id: this.sentId++, h: this.sim.hour, text, x, z }); if (this.sent.length > 400) this.sent.shift(); this.audio.ui("order"); this.ping = { x, z, t: performance.now() }; this.version++; }
  /** Ordem que não deu para cumprir: aviso e som de recusa. */
  deny(text: string, x: number, z: number) { this.say(text, "own", x, z, true); this.audio.ui("deny"); this.version++; }
  /** Quem recebe a ordem, em poucas palavras. */
  who(L: Company[]) { if (L.length === 1) return `${L[0].name} do ${L[0].b.short}`; const B = new Set(L.map((c) => c.b)); if (B.size === 1) { const b = [...B][0]; return L.length >= b.co.filter((c) => c.active > 0).length ? b.short : `${L.length} companhias do ${b.short}`; } return `${L.length} companhias`; }
  say(text: string, tone: Msg["tone"], x: number, z: number, grave = importa(text)) { this.msgs.push({ id: this.msgId++, t: this.sim.t, h: this.sim.hour, r: performance.now(), text, tone, grave, x, z }); if (this.msgs.length > 200) this.msgs.shift(); }

  private world(px: number, py: number): THREE.Vector3 | null {
    const w = this.el.clientWidth, h = this.el.clientHeight, d = new THREE.Vector3((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize(), p = this.cam.position.clone(), T = this.sim.ter;
    for (let k = 0; k < 900; k++) { const g = Math.max(0, T.at(p.x, p.z)), q = p.y - g; if (q < 0.05) { return p.x > -5 && p.z > -5 && p.x < W + 5 && p.z < D + 5 ? new THREE.Vector3(clamp(p.x, 2, W - 2), g, clamp(p.z, 2, D - 2)) : null; } p.addScaledVector(d, Math.max(0.15, q * 0.5)); if (d.y > 0 && p.y > 60) return null; }
    return null;
  }
  /** De perto, o homem sob o cursor: aproximação, escolha e ordem vão até ele, e não ao chão que se vê atrás. */
  private sob(px: number, py: number, serve?: (s: Soldier) => boolean): Soldier | null {
    if (this.gDist > 30) return null; const w = this.el.clientWidth, h = this.el.clientHeight, v = new THREE.Vector3(), c = this.cam.position; let b: Soldier | null = null, bd = 1e9;
    for (const s of this.sim.men) { if (s.st === "gone" || this.men.vis[s.id] < 0.4 || (serve && !serve(s))) continue; const d = Math.hypot(s.x - c.x, s.z - c.z); if (d < 0.7 || d > 60 || d > bd) continue; const y = this.sim.ter.at(s.x, s.z), alto = s.st === "ok" && s.pose < 2 && s.act !== "sleep" ? (s.up ? 2.4 : 1.8) : s.st === "down" && !caido(s) ? 1.5 : 0.5; v.set(s.x, y, s.z).project(this.cam); if (v.z > 1) continue; const x0 = ((v.x + 1) * w) / 2, y0 = ((1 - v.y) * h) / 2; v.set(s.x, y + alto, s.z).project(this.cam); const y1 = ((1 - v.y) * h) / 2, m = Math.max(10, (y0 - y1) * 0.22); if (Math.abs(px - x0) < m && py < y0 + 6 && py > y1 - 6) { b = s; bd = d; } }
    return b;
  }
  /** De perto, onde está o inimigo apontado: pelo rosto dele se vê o chão muitos metros atrás. */
  private mira(px: number, py: number): THREE.Vector3 | null { const s = this.sob(px, py, (q) => q.side !== this.side && !q.medic && q.st === "ok"); return s && new THREE.Vector3(s.x, this.sim.ter.at(s.x, s.z), s.z); }
  /** De que lado vem o som, de -1 a 1: o seno do ângulo até a fonte. */
  private pan(x: number, z: number) { return ((x - this.focus.x) * Math.cos(this.yaw) - (z - this.focus.z) * Math.sin(this.yaw)) / Math.max(this.dist * 0.8, Math.hypot(x - this.cam.position.x, z - this.cam.position.z)); }
  private foeAt(p: THREE.Vector3): Company | null { let b: Company | null = null, bd = 7; for (const s of this.sim.men) if (s.side !== this.side && !s.medic && s.st === "ok" && this.men.vis[s.id] > 0.4) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; b = s.c; } } return b; }
  private bind() {
    const o = { signal: this.ab.signal }, e = this.r.domElement, xy = (ev: PointerEvent | WheelEvent) => { const r = this.el.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    e.addEventListener("contextmenu", (ev) => ev.preventDefault(), o); e.addEventListener("pointerenter", () => { this.over = true; }, o); e.addEventListener("pointerleave", () => { this.over = false; }, o);
    const sig = () => `${[...this.sel].map((c) => c.id).join()}|${this.trench?.id}|${this.box ? 1 : 0}|${[...this.gunSel].map((g) => g.id).join()}|${this.medSel}|${this.prize?.id}|${this.man?.s.id}`; let was = "";
    e.addEventListener("pointerdown", (ev) => { const [x, y] = xy(ev); was = sig(); this.audio.start(); e.setPointerCapture(ev.pointerId); this.drag = { b: ev.button, x, y, w: this.world(x, y), moved: false, shift: ev.shiftKey }; }, o);
    e.addEventListener("pointermove", (ev) => {
      const [x, y] = xy(ev), d = this.drag; if (d) { if (Math.hypot(x - d.x, y - d.y) > 7) d.moved = true; if (d.b === 1) { this.gYaw -= (x - this.mouse.x) * 0.006; this.gPitch = clamp(this.gPitch + (y - this.mouse.y) * 0.004, OLHA, 1.45); } if (d.b === 0 && !this.armed && !this.placing && d.moved) Object.assign(this.rect.style, { display: "block", left: Math.min(x, d.x) + "px", top: Math.min(y, d.y) + "px", width: Math.abs(x - d.x) + "px", height: Math.abs(y - d.y) + "px" }); }
      this.mouse = { x, y };
    }, o);
    e.addEventListener("pointerup", (ev) => {
      this.mouse = { x: xy(ev)[0], y: xy(ev)[1] }; const plan = this.plan();
      const d = this.drag, [x, y] = xy(ev); this.drag = null; this.rect.style.display = "none"; if (!d || d.b === 1) return;
      if (d.b === 2 && this.armed && !d.moved) { this.armed = null; this.version++; return; }
      if (this.placing) {
        if (d.b === 2) { if (!d.moved) { this.placing = false; this.version++; } return; }
        const w = this.world(x, y); if (!w) return;
        if (this.placing === "barril") { const b = this.sim.barris.poe(this.side, this.sim.barris.plano(this.side, w.x, w.z)); if (!b) this.deny("Aqui não dá para pôr o barril: água, obstáculo ou outra coisa perto", w.x, w.z); else { this.did("Barril de água posto", b.x, b.z); if (!ev.shiftKey || !this.sim.barris.resta(this.side)) this.placing = false; } this.version++; return; }
        const p = planBox(this.sim, this.side, w.x, w.z), b = this.supply.place(p);
        if (!b) this.deny("Aqui não dá para pôr a caixa: água, obstáculo ou outra caixa perto", w.x, w.z); else { this.did("Caixa de munição posta", b.x, b.z); if (!this.supply.alive) this.say("Caixa vazia: crie carregadores para abastecê-la", "own", b.x, b.z, true); if (!ev.shiftKey) this.placing = false; } this.version++; return;
      }
      if (this.armed === "entrench" && this.sel.size) { if (!plan) this.deny(this.kind && !this.sappers ? "Só engenheiros fazem esta obra" : "Clique e arraste pelo menos 6 m para traçar a obra", this.focus.x, this.focus.z); if (plan) { this.sim.dig(plan); { const a = plan.segs[0].a, b = plan.segs[plan.segs.length - 1].b, L = [...this.sel]; this.did(`${this.who(L)}: ${WORKS[this.kind].toLowerCase()}${plan.dois ? " de dois lados," : " de"} ${Math.round(plan.segs.reduce((s, q) => s + Math.hypot(q.b.x - q.a.x, q.b.z - q.a.z), 0))} m`, (a.x + b.x) / 2, (a.z + b.z) / 2); } if (this.lado === 1) this.lado = 0; this.faceWas = undefined; this.version++; } return; }
      if (this.gunSel.size && this.gunAim) { if (d.b === 2) { if (!d.moved) { this.gunAim = false; this.version++; } return; } const e = this.world(x, y); if (d.w && e) { const r = this.reach(d.w, e, d.moved); for (const g of this.gunSel) this.sim.art.cover(g, d.w.x, d.w.z, r); this.did(`Artilharia: bater esta área, ${Math.round(r * 2)} m de largura`, d.w.x, d.w.z); this.gunAim = false; this.version++; } return; }
      if (this.gunSel.size && (d.b === 2 || this.gunMove)) { const w = (this.gunMove ? null : this.mira(d.x, d.y)) ?? d.w; if (w) this.gunOrder(w.x, w.z, w); return; }
      if (d.b === 2 && this.medSel) { if (d.w) this.poePosto(d.w.x, d.w.z); return; }
      if (d.b === 2 || this.armed) {
        const alvo = d.moved || (this.armed && this.armed !== "attack") ? null : this.mira(d.x, d.y), a = alvo ?? d.w, b = alvo ?? this.world(x, y); if (!a || !b || !this.sel.size) return; const gn = alvo ? null : this.gunAt(a.x, a.z); if (gn && !d.moved && (!this.armed || this.armed === "attack" || this.armed === "move") && this.atGun(gn, ev.shiftKey)) { this.armed = null; return; } const foe = this.foeAt(a), k: OrderKind = this.armed ?? (foe ? "attack" : "move");
        if (d.moved && k !== "attack" && Math.hypot(b.x - a.x, b.z - a.z) > 6) { const rx = b.x - a.x, rz = b.z - a.z; this.issue(k, (a.x + b.x) / 2, (a.z + b.z) / 2, { face: Math.atan2(rz, -rx), width: Math.hypot(rx, rz) }, ev.shiftKey); }
        else if (k === "move" && !ev.shiftKey && this.trenchAt(a.x, a.z) && !(this.trenchAt(a.x, a.z)!.kind > 1 && this.sim.ter.done(this.trenchAt(a.x, a.z)!) >= 1)) { this.assign(this.trenchAt(a.x, a.z)!, [...this.sel], a); this.armed = null; }
        else this.issue(k, a.x, a.z, { tc: k === "attack" ? foe ?? undefined : undefined }, ev.shiftKey);
        return;
      }
      const v = new THREE.Vector3(), w = this.el.clientWidth, h = this.el.clientHeight, give = this.giving && !d.moved; if (!give) { if (!d.shift) this.sel.clear(); this.medSel = false; this.trench = null; this.giving = false; this.box = null; }
      const scr = (s: { x: number; z: number }, alto = 1) => { v.set(s.x, this.sim.ter.at(s.x, s.z) + alto, s.z).project(this.cam); return v.z < 1 ? [((v.x + 1) * w) / 2, ((1 - v.y) * h) / 2] : [-1e6, 0]; };
      if (d.moved) { this.ficha = false; const x0 = Math.min(x, d.x), x1 = Math.max(x, d.x), y0 = Math.min(y, d.y), y1 = Math.max(y, d.y); for (const s of this.sim.men) if (s.side === this.side && s.st === "ok" && !s.medic) { const [a, pe] = scr(s, 0), [, topo] = scr(s, 1.7); if (a > x0 && a < x1 && pe > y0 && topo < y1) this.sel.add(s.c); } }
      else { const meu = (s: Soldier) => s.side === this.side && s.st !== "gone" && (!s.porter || s.gunner), perto = this.sob(x, y, meu); let best: Company | null = perto?.st === "ok" ? perto.c : null, bd = perto ? 0 : 26, who: Soldier | null = perto && !perto.medic ? perto : null, wd = perto ? 0 : 26; if (!perto) for (const s of this.sim.men) if (meu(s)) { const [a, b] = scr(s), q = Math.hypot(a - x, b - y - (s.up ? 14 : 0)); if (q < wd && !s.medic) { wd = q; who = s; } if (s.st === "ok" && q < bd) { bd = q; best = s.c; } } this.man = who ? { s: who, name: (who as Soldier).name } : null; this.ficha = false; if (who && (who as Soldier).gun && best === (who as Soldier).c) { this.pickGuns([(who as Soldier).gun!], d.shift); return; } const eg = d.w && !give ? this.gunAt(d.w.x, d.w.z) : null; this.prize = null; if (eg && eg.side !== this.side && (!best || bd > 13)) { this.claim(eg); return; } const tr = d.w && this.trenchAt(d.w.x, d.w.z); if (best && bd > 13 && tr && !this.giving) best = null; if (best && (best as Company).id === -5 - this.side && this.ownGuns.length) this.pickGuns([...this.ownGuns].sort((a, b) => Math.hypot(a.x - d.w!.x, a.z - d.w!.z) - Math.hypot(b.x - d.w!.x, b.z - d.w!.z)).slice(0, 1), d.shift); else if (best && (best as Company).id < 0) this.selectMed(); else if (d.w && this.ownGuns.some((g) => Math.hypot(g.x - d.w!.x, g.z - d.w!.z) < 2)) this.pickGuns(this.ownGuns.filter((g) => Math.hypot(g.x - d.w!.x, g.z - d.w!.z) < 2), d.shift); else if (d.w && this.boxAt(d.w.x, d.w.z)) this.selectBox(this.boxAt(d.w.x, d.w.z)); else if (!best && d.w && this.trenchAt(d.w.x, d.w.z)) this.selectTrench(this.trenchAt(d.w.x, d.w.z)); else if (give && !best) this.giving = false; else if (best) this.pick(best, d.shift, ev.detail > 1 || performance.now() - this.lastClick < 320); this.lastClick = performance.now(); }
      this.version++;
    }, o);
    e.addEventListener("pointerup", (ev) => { const now = sig(); if (ev.button === 0 && now !== was && (this.sel.size || this.trench || this.box || this.gunSel.size || this.medSel || this.prize || this.man)) this.audio.ui("tick"); }, o); // escolheu algo: estalo
    document.addEventListener("click", (ev) => { if ((ev.target as HTMLElement).closest?.("button, select, summary")) this.audio.ui("tick"); }, o); // botões da tela
    e.addEventListener("wheel", (ev) => { ev.preventDefault(); const [x, y] = xy(ev), f = Math.exp(clamp(ev.deltaY, -160, 160) * 0.0014), nd = clamp(this.gDist * f, PERTO, 420); if (f < 1) { const m = this.sob(x, y), p = m ? { x: m.x, z: m.z } : this.world(x, y); if (p) { const l = Math.hypot(p.x - this.gFocus.x, p.z - this.gFocus.z), m = this.gDist < 30 ? this.gDist : 1e9; if (l > m) { p.x = this.gFocus.x + ((p.x - this.gFocus.x) * m) / l; p.z = this.gFocus.z + ((p.z - this.gFocus.z) * m) / l; } /* de perto, o chão sob o cursor pode estar no horizonte: não salta para lá */ this.gFocus.x += (p.x - this.gFocus.x) * (1 - nd / this.gDist) * 0.9; this.gFocus.z += (p.z - this.gFocus.z) * (1 - nd / this.gDist) * 0.9; } } this.gDist = nd; }, { ...o, passive: false });
    window.addEventListener("keydown", (ev) => {
      if (this.menu) { if (ev.key === "Escape") { this.menu = false; this.version++; } return; } if (document.querySelector(".end")) return; /* relatório aberto: as teclas são dele */ if (ev.key === "Tab" && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey) { ev.preventDefault(); if (!ev.repeat) this.abre(); return; } if (this.folha && ev.key === "Escape") { this.abre(null); return; } if ((ev.target as HTMLElement).tagName === "INPUT" || ev.ctrlKey || ev.metaKey) return; if ((ev.target as HTMLElement).closest?.(".end") || (ev.key === " " && (ev.target as HTMLElement).closest?.("button, select"))) return; if (/^Digit[789]$/.test(ev.code)) { ev.preventDefault(); const i = Number(ev.code[5]) - 7; if (ev.altKey) this.saveGroup(i); else this.pickGroup(i, ev.shiftKey); return; } const k = ev.key.toLowerCase(); this.keys.add(k); this.free = ev.shiftKey; if (ev.repeat) return;
      const cmd: Record<string, OrderKind> = { z: "move", x: "attack", c: "hold", v: "entrench", b: "charge", n: "retreat" };
      if (k === "o") this.pickGuns(); else if (k === "i") { if (this.gunSel.size) this.gunners(); } else if (this.gunSel.size && (k === "z" || k === "x" || k === "c" || k === "v")) this.gunsDo(k === "v" ? "aim" : k === "z" ? "move" : k === "x" ? "free" : "cease"); else if (k === "escape" && (this.gunMove || this.gunAim || this.prize || this.mudando)) { this.gunMove = this.gunAim = false; this.prize = null; this.mudando = null; this.version++; } else if (k === "escape" && !this.giving && !this.armed && !this.placing && !this.box && !this.sel.size && !this.medSel && !this.trench && !this.gunSel.size && !this.man) { this.menu = true; this.version++; }
      else if (cmd[k]) this.arm(cmd[k]); else if (k === " ") { ev.preventDefault(); this.paused = !this.paused; this.version++; } else if (k === "escape") { if (this.giving) this.giving = false; else if (this.armed || this.placing) { this.armed = null; this.placing = false; } else { this.box = null; this.sel.clear(); this.medSel = false; this.trench = null; this.man = null; } this.version++; }
      else if (/^Digit[1-3]$/.test(ev.code)) this.pickBat(Number(ev.code[5]) - 1, ev.shiftKey); else if (k === "0" && this.side === 0) this.pickBat(4, ev.shiftKey); else if (k === "4" || k === "0") { this.giving = this.ficha = false; this.sel.clear(); this.medSel = false; this.trench = null; this.box = null; this.placing = false; for (const c of this.sim.cos) if (this.own(c)) this.sel.add(c); this.version++; }
      else if (k === "p") this.toggle("cover"); else if (k === "t") this.toggle("shots"); else if (k === "j") this.toggle("fog"); else if (k === "5") this.selectMed(); else if (k === "u") this.improve(); else if (k === "r") { if (this.armed === "entrench") { if (this.kind < 3) this.lado = ((this.lado + 1) % (this.kind < 2 ? 3 : 2)) as 0 | 1 | 2; this.version++; } else if (this.musicians && ![...this.sel].some((c) => c.cav)) this.setTune(); else this.ride(); } else if (k === "m") this.troca(); else if (k === "k") this.recruit(1); else if (k === "l") this.hire(1); else if (k === ".") this.feed(false); else if (k === ";") this.duplas(1); else if (k === "6") this.pickBat(3, ev.shiftKey); else if (k === "," && this.side === 0) this.pickBat(5, ev.shiftKey);
      else if (k === "g") this.volley(); else if (k === "y") this.rally(); else if (k === "f") this.giraForma(); else if (k === "+" || k === "=") this.speed = Math.min(4, this.speed * 2); else if (k === "-") this.speed = Math.max(0.5, this.speed / 2);
      if (k === "h" && this.trenches().length) { if (this.trench && this.crew(this.trench)) this.give(); else this.assign(this.trenches()[0], [...this.sel]); } else if (k === "delete" && this.trench) this.raze();
      if (k.startsWith("arrow")) ev.preventDefault();
    }, o);
    window.addEventListener("keyup", (ev) => { this.keys.delete(ev.key.toLowerCase()); this.free = ev.shiftKey; }, o); window.addEventListener("blur", () => this.keys.clear(), o);
  }

  menu = false;
  /** Quadro do exército aberto e em que página. `ficha`: a barra mostra o soldado, e não a companhia dele. `mais`: com os detalhes. */
  folha: Folha | null = null; private pagina: Folha = "tropas"; ficha = false; mais = false; camadas = false; avisos = new Avisos();
  abre(p: Folha | null = this.folha ? null : this.pagina) { this.folha = p; if (p) { this.pagina = p; this.armed = null; this.placing = this.giving = this.gunMove = this.gunAim = false; } this.version++; }
  /** O capitão desta companhia chama os dispersos. */
  reune(c: Company) { if (!this.own(c)) return; const no = this.sim.rally(c); if (no) this.deny(`${c.name} do ${c.b.short}: ${no}`, c.cx, c.cz); else this.did(`${c.name} do ${c.b.short}: reagrupar`, c.cx, c.cz); this.version++; }
  /** Serventes de ofício para um canhão, sem mexer no que está escolhido. */
  completa(g: Gun) { const n = this.sim.art.recruit(g); this.effects(); if (n) this.did(`${n} ${n === 1 ? "servente sai" : "serventes saem"} da retaguarda para o canhão`, g.x, g.z); else this.deny("Não há mais serventes na retaguarda", g.x, g.z); }
  descansa(L: Company[], w: Watch = "turnos") { L = L.filter((c) => this.own(c)); if (!L.length) return; for (const c of L) c.watch = w; this.did(`${this.who(L)}: descanso ${w === "turnos" ? "por turnos" : w === "todos" ? "para todos" : "suspenso, vigília"}`, L[0].cx, L[0].cz); }
  private camera(dt: number) {
    if (this.filme) { const o = this.filme.olha(); this.gFocus.x = this.focus.x = o.x; this.gFocus.z = this.focus.z = o.z; this.focus.y = Math.max(0, this.sim.ter.at(o.x, o.z)) + 1.2; this.gDist = this.dist = o.d; this.gYaw = this.yaw = o.yaw; this.gPitch = this.pitch = o.pitch; }
    const K = this.keys, has = (...k: string[]) => k.some((q) => K.has(q)), f = (has("w", "arrowup") ? 1 : 0) - (has("s", "arrowdown") ? 1 : 0), r = (has("d", "arrowright") ? 1 : 0) - (has("a", "arrowleft") ? 1 : 0), sp = (this.gDist * 0.75 + 14 * Math.min(1, this.gDist / 25)) * dt * (K.has("shift") ? 2 : 1);
    if (K.has("q")) this.gYaw += dt * 1.5; if (K.has("e")) this.gYaw -= dt * 1.5;
    const s = Math.sin(this.gYaw), c = Math.cos(this.gYaw); this.gFocus.x = clamp(this.gFocus.x + (-s * f + c * r) * sp, 5, W - 5); this.gFocus.z = clamp(this.gFocus.z + (-c * f - s * r) * sp, 5, D - 5); const rente = clamp((RENTE - this.gDist) / (RENTE - PERTO), 0, 1); this.gFocus.y = Math.max(0, this.sim.ter.at(this.gFocus.x, this.gFocus.z)) + 1.2 + 0.3 * rente;
    const k = 1 - Math.exp(-dt * 9); this.focus.lerp(this.gFocus, k); this.yaw += (this.gYaw - this.yaw) * k; this.dist += (this.gDist - this.dist) * k; this.pitch += (this.gPitch - this.pitch) * k;
    const longe = clamp(this.pitch + (this.dist - 95) * 0.0013, 0.12, 1.5), p = longe + (0.12 + 0.48 * Math.max(0, this.pitch - 0.16) ** 2 - longe) * clamp((RENTE - this.dist) / (RENTE - PERTO), 0, 1), h = Math.cos(p) * this.dist; this.cam.position.set(this.focus.x + Math.sin(this.yaw) * h, this.focus.y + Math.sin(p) * this.dist, this.focus.z + Math.cos(this.yaw) * h);
    this.cam.position.y = Math.max(this.cam.position.y, this.sim.ter.at(this.cam.position.x, this.cam.position.z) + 1.3); this.cam.lookAt(this.focus); if (this.pitch < 0.16) this.cam.rotateX(0.16 - this.pitch); /* daqui para baixo a câmera não desce mais: levanta os olhos para o céu */ if (this.shake > 0.002) { const q = this.shake * this.shake * 0.05, n = performance.now() * 0.03; this.cam.rotateX(Math.sin(n * 1.3) * q); this.cam.rotateZ(Math.sin(n * 1.7 + 2) * q); this.cam.position.y += Math.sin(n * 2.1) * q * 2; this.shake *= Math.exp(-dt * 4.5); } this.cam.updateMatrixWorld();
    if (this.post) { const u = this.post.ao.gtaoMaterial.uniforms, q = clamp((this.dist - 5) / 30, 0, 1); u.radius.value = 0.4 + ((LOD.top ? 1.8 : 1.5) - 0.4) * q; u.thickness.value = 0.22 + 1.28 * q; } // de perto, um raio de metros mancharia de preto o chão atrás das pernas
    this.sombras.update(dt, this.focus.x, this.focus.z, this.dist, this.yaw, this.day.dir);
  }
  private effects() {
    const S = this.sim, t = S.t, pan = (x: number, z: number) => this.pan(x, z), dist = (x: number, z: number) => Math.hypot(x - this.cam.position.x, z - this.cam.position.z, this.cam.position.y);
    this.men.re.sente(S.events);
    for (const e of S.events) {
      if (e.k === "shot") {
        const f = e.s.face, sx = Math.sin(f), sz = Math.cos(f); this.fx.add(t, 1, e.x, e.y, e.z, 0.65, 0.09);
        if (LOD.top) for (let k = 0; k < 3; k++) { const R = Math.random; this.fx.add(t + 0.01, 0, e.x + sx * 0.2, e.y, e.z + sz * 0.2, 0.25 + R() * 0.3, 1.6 + R() * 2, sx * (5 + R() * 5) + (R() - 0.5) * 2, 0.4 + R() * 0.8, sz * (5 + R() * 5) + (R() - 0.5) * 2); } // jato fino que sai do cano
        for (let k = 0; k < 3; k++) this.fx.add(t + k * 0.02, 0, e.x + sx * k * 0.35, e.y + k * 0.05, e.z + sz * k * 0.35, 0.8 + k * 0.4 + Math.random() * 0.4, 5 + Math.random() * 6, sx * (1.5 + k * 1.2), 0.2, sz * (1.5 + k * 1.2));
        this.tracers.add(t, e.x, e.y, e.z, e.tx, e.ty, e.tz, e.life, e.s.side);
        this.audio.shot(dist(e.x, e.z), pan(e.x, e.z));
      } else if (e.k === "impact") {
        this.men.shock(e.x, e.z, 3.5, 0.5);
        const R = Math.random, go = (kind: number, n: number, size: number, up: number, life: number, push: number) => { for (let k = 0; k < n; k++) this.fx.add(t, kind, e.x, e.y + 0.03, e.z, size * (0.6 + R() * 0.8), life * (0.7 + R() * 0.6), e.dx * push * R() + (R() - 0.5) * 1.5, up * (0.4 + R()), e.dz * push * R() + (R() - 0.5) * 1.5); };
        if (e.on === "terra") { go(2, 7, 0.12, 2.3, 0.6, -1); go(5, 2, 0.45, 0.5, 1.5, -0.4); } else if (e.on === "agua") { go(4, 10, 0.12, 3, 0.65, 0.5); this.ground.agua.anel(e.x, e.z, 0.7); } else if (e.on === "madeira") { go(6, 8, 0.09, 1.2, 0.5, -2); go(5, 1, 0.35, 0.3, 1, -0.4); }
        else { go(3, 12, 0.11, 1.2, 0.55, 3); this.blood.splash(t, e.x, e.z, e.dx, e.dz); }
      } else if (e.k === "gun") {
        this.men.shock(e.x, e.z, 9, 0.5);
        const sx = Math.sin(e.face), sz = Math.cos(e.face), R = Math.random, d = dist(e.x, e.z); this.fx.add(t, 1, e.x + sx * 0.6, e.y, e.z + sz * 0.6, 2.6, 0.13); this.fx.add(t, 1, e.x + sx * 1.8, e.y, e.z + sz * 1.8, 1.7, 0.1);
        for (let k = 0; k < 26; k++) { const q = k / 26; this.fx.add(t + q * 0.06, 0, e.x + sx * (0.5 + q * 2), e.y + (R() - 0.5) * 0.3, e.z + sz * (0.5 + q * 2), 1.6 + q * 2.2 + R(), 9 + R() * 9, sx * (4 + q * 17) + (R() - 0.5) * 3, 0.5 + R() * 1.4, sz * (4 + q * 17) + (R() - 0.5) * 3); }
        for (let k = 0; k < 10; k++) this.fx.add(t, 5, e.x + sx * R() * 3, e.y - 0.8, e.z + sz * R() * 3, 0.9, 2 + R() * 2, (R() - 0.5) * 6, 0.4, (R() - 0.5) * 6); this.glow.burst(e.x + sx, e.y + 0.6, e.z + sz, 420, 0.16); this.audio.cannon(d, pan(e.x, e.z)); this.kick(d, 0.5);
      } else if (e.k === "boom") {
        this.men.shock(e.x, e.z, e.on === "ar" ? 30 : 24, 1); this.men.toss(e.x, e.z, e.on === "ar" ? 0 : 4.2); if (e.on !== "ar") this.homes.shards.toss(e.x, e.z, 3.6);
        const R = Math.random, d = dist(e.x, e.z), go = (kind: number, n: number, size: number, up: number, out: number, life: number) => { for (let k = 0; k < n; k++) { const a = R() * 6.28, q = Math.sqrt(R()) * out; this.fx.add(t + R() * 0.05, kind, e.x, e.y + 0.25, e.z, size * (0.5 + R()), life * (0.6 + R() * 0.8), Math.sin(a) * q, up * (0.35 + R()), Math.cos(a) * q); } };
        this.fx.add(t, 1, e.x, e.y + 0.6, e.z, 5.5, 0.14); this.fx.add(t, 1, e.x, e.y + 0.9, e.z, 3, 0.22); this.glow.burst(e.x, e.y + 1.6, e.z, 700, 0.3);
        if (e.on === "terra") { go(13, 20, 1, 12, 1.6, 1.7); go(13, 16, 0.8, 7, 5, 1.4); go(2, 60, 0.12, 10, 5, 1.6); go(2, 40, 0.18, 14, 2.6, 2); go(5, 18, 2, 1.2, 8, 4); go(8, 12, 2.6, 2.6, 2.2, 7); go(0, 7, 2, 1.4, 3.5, 9); }
        else if (e.on === "agua") { for (let k = 0; k < 4; k++) this.ground.agua.anel(e.x + (R() - 0.5) * k, e.z + (R() - 0.5) * k, 3 - k * 0.5); go(14, 20, 0.9, 13, 1.1, 1.8); go(14, 16, 0.8, 6, 4, 1.3); go(4, 90, 0.1, 14, 2.2, 2.1); go(4, 70, 0.16, 11, 4, 1.7); go(2, 16, 0.3, 8, 3, 1.5); go(0, 8, 2, 1.5, 2, 7); } else { go(0, 14, 2.4, 0.6, 5, 9); go(8, 6, 1.8, 0.8, 3, 6); go(2, 12, 0.14, 1, 14, 1.2); }
        if (e.on === "terra") { this.wear.spot(e.x, e.z, 3.4, 3, 150); this.wear.spot(e.x, e.z, 4.5, 0, 50); this.wear.raios(e.x, e.z); this.torroes.estoura(e.x, e.z); } this.sim.wild.treesNear(e.x, e.z, 8, (q, w) => { if (q.t !== "palm" && q.st !== 2 && q.char < 0.5) this.folhas(q, Math.round(16 * (1 - w / 9))); }); this.audio.cannon(d, pan(e.x, e.z), true); this.kick(d, 1);
      } else if (e.k === "skip" || e.k === "dud") { if (!(e.k === "dud" && e.wet)) this.torroes.estoura(e.x, e.z, 0.5); const R = Math.random, w = e.k === "dud" && e.wet, vx = e.k === "skip" ? e.dx : 0, vz = e.k === "skip" ? e.dz : 0; for (let k = 0; k < 24; k++) this.fx.add(t, w ? 4 : 2, e.x, e.y + 0.05, e.z, 0.12 + R() * 0.2, 0.9, vx * R() * 8 + (R() - 0.5) * 2.5, 1.5 + R() * 4, vz * R() * 8 + (R() - 0.5) * 2.5); this.fx.add(t, 5, e.x, e.y + 0.2, e.z, 1, 2.5, vx * 4, 0.4, vz * 4);
      } else if (e.k === "gib") {
        const s = S.men[e.id], R = Math.random, u = uni(s), K = 1.12 * (0.94 + s.seed * 0.1), low = s.pose ? 0.5 : 1; [1, 2, 4, 8, 16].forEach((b, n) => { if (!(e.mask & b)) return; const kind = !n ? 0 : n < 3 ? (half(s, n - 1) ? 2 : 1) : half(s, n - 1) ? 4 : 3, v = 1.5 + R() * 3 + e.force * 4.5; // joga para longe do estouro
          this.gibs.add(u, kind, e.x + (R() - 0.5) * 0.4, e.y + (!n ? 1.6 : n < 3 ? 1.25 : 0.65) * low, e.z + (R() - 0.5) * 0.4, e.dx * v + (R() - 0.5) * 3, 2 + R() * 3 + e.force * 2.5, e.dz * v + (R() - 0.5) * 3, K); });
        for (let k = 0; k < 34; k++) this.fx.add(t, 3, e.x, e.y + 0.5 + R() * 0.8, e.z, 0.07 + R() * 0.13, 0.9, e.dx * R() * 6 + (R() - 0.5) * 4, 1 + R() * 4, e.dz * R() * 6 + (R() - 0.5) * 4); for (let k = 0; k < 4; k++) this.blood.splash(t, e.x + e.dx * k * 0.5 + (R() - 0.5), e.z + e.dz * k * 0.5 + (R() - 0.5), e.dx, e.dz);
      } else if (e.k === "horse") { this.audio.neigh(dist(e.x, e.z), pan(e.x, e.z)); for (let k = 0; k < 4; k++) this.blood.splash(t, e.x + (Math.random() - 0.5) * 1.4, e.z + (Math.random() - 0.5) * 1.4, Math.random() - 0.5, Math.random() - 0.5); for (let k = 0; k < 8; k++) this.fx.add(t + 0.35, 5, e.x + (Math.random() - 0.5) * 2, S.ter.at(e.x, e.z) + 0.2, e.z + (Math.random() - 0.5) * 2, 0.8, 1.6, (Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2); }
      else if (e.k === "wreck") { const R = Math.random, y = S.ter.at(e.x, e.z); for (let k = 0; k < 40; k++) this.fx.add(t, 6, e.x, y + 0.7, e.z, 0.12 + R() * 0.2, 1.6, (R() - 0.5) * 9, 2 + R() * 6, (R() - 0.5) * 9); for (let k = 0; k < 14; k++) this.fumaca.fio(t + R() * 5, e.x + (R() - 0.5), y + 0.5, e.z + (R() - 0.5), 1, 7 + R() * 5, 0.85, 0.5, 2.6, 0.5); }
      else if (e.k === "agua") jorro(this.fx, t, e); else if (e.k === "vapor") { vapor(this.fx, this.fumaca, t, e.x, S.ter.at(e.x, e.z), e.z, e.f); this.wear.spot(e.x, e.z, 1.7, 0, 90); }
      else if (e.k === "canto") { this.cantos.desfaz(e.canto, e.dx, e.dz, e.f, this.homes.shards); if (e.f > 0) this.audio.crack(dist(e.canto.x, e.canto.z), pan(e.canto.x, e.canto.z), e.f * 0.5); }
      else if (e.k === "smash") { // peça de trincheira: pedaços, lascas e poeira
        const o = e.item, R = Math.random; this.homes.smash(o, e.y, e.dx, e.dz, e.f, e.all); this.audio.crack(dist(o.x, o.z), pan(o.x, o.z), e.f); for (let k = 0; k < (e.all ? 14 : 5); k++) this.fx.add(t, 6, o.x + (R() - 0.5) * o.r, e.y + 0.3 + R(), o.z + (R() - 0.5) * o.r, 0.04 + R() * 0.06, 0.8, e.dx * R() * 6 * e.f + (R() - 0.5) * 3, 1 + R() * 3, e.dz * R() * 6 * e.f + (R() - 0.5) * 3);
        if (e.all) { for (let k = 0; k < 5; k++) { const X = o.x + (R() - 0.5) * o.r, Z = o.z + (R() - 0.5) * o.r; if (o.char > 0.4) this.fumaca.fio(t, X, e.y + 0.2, Z, 0.5, 3.5, 0.7, 0.3, 1.2); else this.fx.add(t, 5, X, e.y + 0.2, Z, 0.7, 2.5, (R() - 0.5) * 2, 0.4, (R() - 0.5) * 2); } if (o.char > 0.3) this.wear.spot(o.x, o.z, o.r + 0.4, 1, 220); }
      } else if (e.k === "fall") this.men.fell(e.id, e.dx, e.dz, e.f); else if (e.k === "body") this.men.keep(e.id, e.seed); else if (e.k === "novo") this.men.novo(e.id); else if (e.k === "burn") { const s = S.men[e.id]; this.audio.voice("grito", s.side, dist(e.x, e.z), pan(e.x, e.z), s.seed); this.spoke.set(e.id, t); }
      else if (e.k === "hit") { this.men.shock(e.x, e.z, 2.5, 0.65); if (Math.random() < 0.6) { const w = S.men.find((m) => Math.abs(m.x - e.x) < 0.6 && Math.abs(m.z - e.z) < 0.6 && m.st !== "gone"), r = Math.random(); this.audio.voice(w?.st === "down" && r < 0.5 ? "dor" : r < 0.75 ? "grito" : "golpe", w?.side ?? 0, dist(e.x, e.z), pan(e.x, e.z), w?.seed ?? r); } for (let k = 0; k < 8; k++) this.fx.add(t, 3, e.x, e.y, e.z, 0.07 + Math.random() * 0.07, 0.55, (Math.random() - 0.5) * 2, 0.6 + Math.random() * 1.3, (Math.random() - 0.5) * 2); this.blood.splash(t, e.x, e.z, 0, 0); }
      else if (e.k === "rocket") { for (let k = 0; k < 46; k++) { const h = k * 2.1; this.fx.add(t + k * 0.05, 0, e.x + k * 0.5, 3 + h, e.z + k * 0.25, 2.2 + k * 0.05, 14); this.fx.add(t + k * 0.05, 1, e.x + k * 0.5, 4 + h, e.z + k * 0.25, 2.4, 0.16); } this.fx.add(t + 2.3, 1, e.x + 23, 101, e.z + 11, 18, 0.7); this.audio.shot(60, 0); }
      else if (e.k === "clash") { this.audio.clash(dist(e.x, e.z), pan(e.x, e.z)); if (Math.random() < 0.45) this.audio.voice("golpe", 0, dist(e.x, e.z), pan(e.x, e.z), Math.random()); } else if (e.k === "horn") { const q = this.toque[e.side], now = performance.now(); if (t - q.t > 1.5 && now - q.n > 1300 || t < q.t) { this.toque[e.side] = { t, n: now }; this.audio.horn(dist(e.x, e.z), e.side); } } // o toque combinado e as duas ordens de carga que vêm logo depois soam uma vez só
      else if (e.k === "msg" && (e.side === -1 || e.side === this.side)) this.say(e.text, e.side === -1 ? "all" : "own", e.x, e.z);
    }
    S.events.length = 0;
  }
  private toque = [{ t: -9, n: -1e9 }, { t: -9, n: -1e9 }];
  private kick(d: number, p: number) { if (this.opt.shake) this.shake = Math.min(1.2, Math.max(this.shake, (p * 34) / (34 + d) * (d < 260 ? 1 : 0))); }
  /** Chamas, fumaça preta e brasas. Longe da câmera, menos e maiores. */
  /** Tudo o que arde agora: cozinhas, lampiões, fogueiras, capim, árvores e gente. */
  private ablaze(): Flame[] {
    const L: Flame[] = [], F = this.sim.wild, T = this.sim.ter; this.day.flames(L); this.homes.flames(L); this.cantos.flames(L); this.postos.flames(L);
    for (const i of F.burning) { const x = (i % FW) * FC + 1, z = ((i / FW) | 0) * FC + 1; L.push({ x, y: T.at(x, z) + 1.1, z, i: 2 + 15 * this.incendio.forca(i), dance: 1 }); }
    for (const q of F.blazing) { const b = q.t === "bush", h = b ? 0.9 : q.st === 1 ? 0.9 : 0.6 + 2.8 * q.s * frente(q.char); L.push({ x: q.x, y: T.at(q.x, q.z) + h + 0.6, z: q.z, i: (b ? 16 : 60) * forcaArvore(q.char), dance: 1 }); }
    for (const m of F.ardendo) L.push({ x: m.x, y: T.at(m.x, m.z) + 1.4, z: m.z, i: (m.t === "tent" || m.t === "wagon" ? 42 : 14) * forcaArvore(m.char), dance: 1 });
    if (F.alight) for (const s of this.sim.men) if (s.st !== "gone" && (s.burn >= 0.35 || s.char >= 0.05) && this.men.vis[s.id] > 0.4 && F.warmth(s.x, s.z) > 0.2) L.push({ x: s.x, y: T.at(s.x, s.z) + 1.2, z: s.z, i: 8, dance: 1 });
    return L;
  }
  /** Folhas que se soltam da copa e descem girando. */
  private folhas(q: { x: number; z: number; s: number; t: string }, n: number) { const R = Math.random, H = q.t === "bush" ? 1 : 4.6 * q.s, y = this.sim.ter.at(q.x, q.z); for (let k = 0; k < n; k++) { const h = H * (0.75 + R() * 0.5); this.fx.add(this.sim.t + R() * 0.3, 12, q.x + (R() - 0.5) * 3.4 * q.s, y + h, q.z + (R() - 0.5) * 3.4 * q.s, 0.09 + R() * 0.08, h / 1.05, (R() - 0.5) * 2.4, R() * 0.6, (R() - 0.5) * 2.4); } }
  /** Uma obra tirou isto do caminho: um pouco de terra e poeira, ou as últimas folhas. */
  private tirado(p: { x: number; z: number; s: number; t: string }) {
    if (p.t === "bush") this.folhas(p, 8); if (p.t === "reed" || Math.hypot(p.x - this.focus.x, p.z - this.focus.z) > 60 + this.dist * 1.6) return; const R = Math.random, t = this.sim.t, y = this.sim.ter.at(p.x, p.z);
    for (let k = 0; k < 7; k++) this.fx.add(t + R() * 0.4, 2, p.x + (R() - 0.5) * p.s, y + 0.1, p.z + (R() - 0.5) * p.s, 0.08 + R() * 0.12, 0.7, (R() - 0.5) * 2, 1 + R() * 1.6, (R() - 0.5) * 2); this.fx.add(t + 0.2, 5, p.x, y + 0.2, p.z, 0.6, 2.2, 0, 0.3, 0);
  }
  private fire(dt: number) {
    const F = this.sim.wild, T = this.sim.ter, t = this.sim.t, f = this.focus, I = this.incendio; I.sync(dt); this.ground.fogo(F, dt, (i) => I.parte(i)); I.solta(dt, t, f.x, f.z, this.dist, this.flames, this.fumaca, this.wear); this.fumaca.update(dt, t, this.focos);
    this.flameT -= dt; if (this.flameT > 0 || !F.alight) return; this.flameT = 0.1; const R = Math.random, reach = 60 + this.dist * 1.6;
    for (const s of this.sim.men) { // roupa em chamas e corpos que ainda ardem
      if (s.st === "gone" || (s.burn < 0.35 && s.char < 0.05) || F.warmth(s.x, s.z) <= 0.2 || this.men.vis[s.id] < 0.4 || Math.hypot(s.x - f.x, s.z - f.z) > reach) continue; const lie = s.st === "dead" || caido(s), y = T.at(s.x, s.z); for (let k = 0; k < 2; k++) if (R() < 0.75) this.flames.add(t + R() * 0.1, 7, s.x + (R() - 0.5) * (lie ? 1.1 : 0.4), y + (lie ? 0.25 : 0.4 + R() * 1.1), s.z + (R() - 0.5) * (lie ? 1.1 : 0.4), 0.35 + R() * 0.4, 0.4 + R() * 0.3, 0, 1.2, 0); if (R() < 0.15) this.fumaca.fio(t, s.x, y + (lie ? 0.5 : 1.7), s.z, 0.5, 4, 0.75, lie ? 0.5 : 1.7, 1.1);
    }
  }
  private incendio!: Incendio; private fumaca!: Fumaca; private manchas!: SombraFumaca;
  /** Profundidade da cena para as nuvens encostarem macias; nulo no nível baixo, que desenha tudo de uma vez. */
  private encosta = (t: THREE.Texture | null) => { for (const f of [this.fx, this.fumaca]) { f.u.uProf.value = t; (f.u.uPlanos.value as THREE.Vector2).set(t ? this.cam.near : 0, this.cam.far); } };
  private focos = () => { const L: Foco[] = []; this.incendio.focos(L); this.homes.focos(L); return L; };
  private talkT = 0; private spoke = new Map<number, number>();
  /** Quem está perto fala conforme o que vive: carga, ordem, tosse na fumaça, gemido, conversa no descanso. */
  private chatter(dt: number) {
    this.talkT -= dt; if (this.talkT > 0) return; this.talkT = 0.12; const S = this.sim, M = S.men, t = S.t, C = this.cam.position;
    for (let n = 0; n < 26; n++) { // sorteia homens; quanto mais gente perto, mais vozes
      const s = M[(Math.random() * M.length) | 0], d = Math.hypot(s.x - C.x, s.z - C.z, C.y - S.ter.at(s.x, s.z)); if (d > 170 || (s.st !== "ok" && s.st !== "down" && s.st !== "rout") || this.men.vis[s.id] < 0.4 || t - (this.spoke.get(s.id) ?? -99) < 5) continue;
      const c = s.c, R = Math.random(), smoke = S.ter.smoke[((s.z / NC) | 0) * NW + ((s.x / NC) | 0)], hot = S.wild.alight ? S.wild.warmth(s.x, s.z) : 0, calm = c.cd > 170 && c.sup < 0.05 && s.sup < 0.05 && !c.moving; let k: Voice | null = null;
      if (s.st === "down") k = t - s.hitT < 9 ? (R < 0.3 ? "dor" : R < 0.4 ? "grito" : null) : s.stab ? (R < 0.12 ? "gemido" : null) : R < 0.26 ? "gemido" : R < 0.32 ? "dor" : null;
      else if (hot > 0.2) k = R < 0.5 ? "tosse" : "grito";
      else if (s.foe) k = R < 0.4 ? "golpe" : R < 0.6 ? "carga" : null;
      else if (c.order.k === "charge" && s.v > 1.5) k = R < 0.75 ? "carga" : null;
      else if (smoke > 1.1 && R < Math.min(0.5, smoke * 0.14)) k = "tosse";
      else if (s === c.cap && c.cd < 150 && R < 0.5) k = "ordem";
      else if (calm && !c.band) k = R < 0.035 ? (this.papoPerto && this.audio.gravada && d < 60 ? null : "fala") : R < 0.038 ? "tosse" : null; // com balões à vista, só fala quem tem balão
      if (!k) continue; const pan = this.pan(s.x, s.z); if (this.audio.voice(k, s.side, d, pan, s.seed)) this.spoke.set(s.id, t);
    }
  }
  /** Galope: um trecho de cascos por esquadrão em movimento, um relincho de vez em quando. */
  private riders(dt: number) {
    this.hoofT -= dt; if (this.hoofT > 0) return; this.hoofT = 0.62; const S = this.sim, C = this.cam.position; for (const c of S.cos) { if (!c.cav) continue; let n = 0, x = 0, z = 0; for (const s of c.men) if (s.st === "ok" && s.up) { if (s.v > 2.2) { n++; x += s.x; z += s.z; } } const q = n ? { x: x / n, z: z / n } : { x: c.cx, z: c.cz }, d = Math.hypot(q.x - C.x, q.z - C.z, C.y), pan = this.pan(q.x, q.z); if (n > 1) this.audio.gallop(d, pan, n); if (c.active && d < 160 && Math.random() < 0.02) this.audio.neigh(d, pan); }
  }
  /** A banda: o som vem de onde ela está, e cada naipe pesa pelos músicos que lhe restam. */
  private rodaN = -1; private rodaAte = 0; private rodaQ: Soldier | null = null;
  private tune(run: boolean) {
    const B = this.sim.band, c = B.c, now = performance.now(), n = Math.floor((this.sim.t * RODA.bpm) / 60 / (RODA.frase * Math.min(1, this.speed))), R = this.sim.mente.oficios.tocam; // a roda: uma frase por vez, começando no compasso do gesto
    if (this.rodaQ && (!run || !R.has(this.rodaQ))) { if (now < this.rodaAte + 600) this.audio.calaRoda(); this.rodaQ = null; this.rodaAte = 0; }
    if (run && R.size && n !== this.rodaN) { this.rodaN = n; if (now > this.rodaAte) { const C = this.cam.position; let q: Soldier | null = null, d = 45; for (const s of R.keys()) { const e = Math.hypot(s.x - C.x, s.z - C.z, C.y - this.sim.ter.at(s.x, s.z)); if (e < d && this.men.vis[s.id] > 0.4) { d = e; q = s; } } if (q) { this.rodaQ = q; this.rodaAte = now + (RODA.frase * 54000) / RODA.bpm; this.audio.roda(q.side, d, this.pan(q.x, q.z)); } } }
    if (!c) return; if (now - this.tuneT > 90) { this.tuneT = now; const on = run && B.playing, C = this.cam.position, P = on ? B.players() : []; let dr = 0, wi = 0; for (const s of P) { const i = c.men.indexOf(s); if (i > 7) wi++; else if (i) dr++; }
      this.audio.band(on ? B.tune : null, Math.hypot(c.cx - C.x, c.cz - C.z, C.y), this.pan(c.cx, c.cz), dr / 7, wi / 6); }
    this.men.beat = B.playing ? this.audio.beat ?? (this.sim.t * BPM[B.tune]) / 60 : null;
  }
  private tuneT = 0;
  get musicians() { return [...this.sel].some((c) => c.band && c.active > 0); }
  /** Escolhe o toque; sem escolha, passa ao seguinte. `null` manda calar. */
  setTune(t?: Tune | null) { const B = this.sim.band; if (!B.c?.active || !this.own(B.c)) return; const L = Object.keys(TUNES) as Tune[]; if (t === null) B.on = false; else { B.tune = t ?? (B.on ? L[(L.indexOf(B.tune) + 1) % L.length] : B.tune); B.on = true; } B.tick(0); B.status(B.c, B.c.cd); this.did(B.on ? `Banda: tocar ${B.fx.name.toLowerCase()}` : "Banda: silêncio", B.c.cx, B.c.cz); }
  /** Pás lançando terra por cima do parapeito. */
  private dust(dt: number) {
    this.dustT -= dt; if (this.dustT > 0) return; this.dustT = 0.12; const S = this.sim;
    for (const s of S.men) if (s.st === "ok" && s.c.trench && (s.act === "dig" || s.act === "bag") && Math.random() < (s.act === "dig" ? 0.16 : 0.03) && this.men.vis[s.id] > 0.4 && Math.hypot(s.x - this.focus.x, s.z - this.focus.z) < 130) {
      const f = S.frente(s), fx = Math.sin(f), fz = Math.cos(f), y = S.ter.at(s.x, s.z) + 0.8; for (let k = 0; k < 4; k++) this.fx.add(S.t + k * 0.03, 2, s.x + fx * 0.5, y, s.z + fz * 0.5, 0.11 + Math.random() * 0.1, 0.75, fx * (1.4 + Math.random()) + (Math.random() - 0.5) * 0.6, 2 + Math.random() * 1.2, fz * (1.4 + Math.random()) + (Math.random() - 0.5) * 0.6); this.fx.add(S.t + 0.35, 5, s.x + fx * 1.6, y, s.z + fz * 1.6, 0.4, 1.4, 0, 0.2, 0);
    }
  }
  /** Fumaça de cigarro de quem descansa. */
  private puffs(dt: number) {
    this.smokeT -= dt; if (this.smokeT > 0) return; this.smokeT = 0.25; const S = this.sim;
    for (const s of S.men) if (s.act === "rest" && s.mood === 0 && s.st === "ok" && Math.random() < 0.3 && Math.hypot(s.x - this.focus.x, s.z - this.focus.z) < 70) { const f = s.face, y = S.ter.at(s.x, s.z) + 0.95; for (let k = 0; k < 2; k++) this.fx.add(S.t + k * 0.15, 0, s.x + Math.sin(f) * 0.25, y, s.z + Math.cos(f) * 0.25, 0.09, 2.4, (Math.random() - 0.5) * 0.15, 0.3, (Math.random() - 0.5) * 0.15); }
  }
  private drawMarks() {
    const M = this.marks, S = this.sim, T = S.ter, y = (x: number, z: number) => Math.max(0, T.at(x, z)), k = clamp(this.dist / 90, 0.5, 2.6); M.furo.value = 0.88 * clamp((26 - this.dist) / 12, 0, 1); M.begin();
    for (const o of S.objs) for (let i = 0; i < 56; i++) { const a = (i / 56) * 6.283, x = o.x + Math.cos(a) * 24, z = o.z + Math.sin(a) * 24; M.dot(x, y(x, z), z, 0.2 * k, o.owner === 0 ? BLUE : o.owner === 1 ? RED : PAPER); }
    for (const t of T.trenches) { // traçado da obra e trincheira escolhida
      const sel = this.trench === t, c = this.crew(t); if (!sel && (T.done(t) >= 1 || (c ? c.side : t.side) !== this.side)) continue;
      const fx = Math.sin(t.face), fz = Math.cos(t.face), n = t.st.length; t.st.forEach((q) => { if (sel) for (const o of t.dois ? [-3.7, 3.7] : [-1.7, 3]) M.dot(q.x + fx * o, y(q.x + fx * o, q.z + fz * o), q.z + fz * o, 0.17 * k, 0xffdf8a); if (q.p < 1) for (const o of t.dois ? [-2.6, 2.6] : [1.9]) M.dot(q.x + fx * o, y(q.x + fx * o, q.z + fz * o), q.z + fz * o, 0.12 + 0.2 * q.p, q.p > 0.66 ? 0x8fc95a : q.p > 0.05 ? 0xf0ac2e : PAPER); });
      if (sel) for (const q of [t.st[0], t.st[n - 1]]) M.dot(q.x, y(q.x, q.z), q.z, 0.4 * k, 0xffdf8a);
    }
    if (this.musicians && S.band.c) for (const [r, n, v] of [[SOUND.full, 80, 0.3], [SOUND.end, 130, 0.22]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = S.band.c.cx + Math.cos(a) * r, z = S.band.c.cz + Math.sin(a) * r; M.dot(x, y(x, z), z, v * k, S.band.playing ? 0xffdf8a : PAPER); } // até onde a música chega
    for (const g of this.ownGuns) if (g.zone) { const Z = g.zone, n = Math.round(Z.r * 2.6) + 12, on = this.gunSel.has(g); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = Z.x + Math.cos(a) * Z.r, z = Z.z + Math.sin(a) * Z.r; M.dot(x, y(x, z), z, (on ? 0.42 : 0.26) * k, 0xff7a24); } M.dot(Z.x, y(Z.x, Z.z), Z.z, 0.5 * k, 0xe8641c); }
    if (this.gunAim && this.gunSel.size) { const m = this.over ? this.world(this.mouse.x, this.mouse.y) : null, c = this.drag?.w ?? m; if (m && c) { const r = this.drag?.w ? this.reach(c, m, this.drag.moved) : 14, n = Math.round(r * 2.6) + 12; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; M.dot(x, y(x, z), z, 0.28 * k, 0xffd35c); } } }
    if (this.prize) for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283, x = this.prize.x + Math.cos(a) * 3, z = this.prize.z + Math.sin(a) * 3; M.dot(x, y(x, z), z, 0.2 * k, 0xffdf8a); }
    for (const g of this.gunSel) { // canhão escolhido, alvo atual e a trajetória até o cursor
      for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, x = g.x + Math.cos(a) * 2.4, z = g.z + Math.sin(a) * 2.4; M.dot(x, y(x, z), z, 0.13 * k, 0xffdf8a); }
      const ring = (x: number, z: number, r: number, c: number) => { for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; M.dot(X, y(X, Z), Z, 0.16 * k, c); } }; if (g.to) ring(g.to.x, g.to.z, 2, 0xffdf8a); else if (g.aim && g.sol) ring(g.aim.x, g.aim.z, 3, 0xf0a24a);
      const w = this.over ? this.world(this.mouse.x, this.mouse.y) : null; if (!w) continue; if (this.gunAim) continue; if (this.gunMove) { ring(w.x, w.z, 2, PAPER); continue; } const p = S.art.path(g, w.x, w.z); if (!p) { ring(w.x, w.z, 3, RED); continue; }
      for (const q of p.P) M.dot(q.x, q.y - 0.14, q.z, 0.14 * k, p.s.miss < 6 ? 0xffd35c : RED); ring(p.end.x, p.end.z, 4, p.s.miss < 6 ? 0xffd35c : RED);
    }
    for (const p of this.previa()) M.dot(p.x, y(p.x, p.z), p.z, (p.f > 1 ? 0.15 : 0.22) * clamp(this.dist / 55, 0.8, 2.6), p.f > 1 ? 0xf0a24a : p.f ? 0xffdf8a : PAPER); // vala sob o cursor: parapeito, segunda fileira e reserva
    if (this.sel.size) for (const c of this.sel) for (const s of c.men) if (s.off && s.st === "ok") M.dot(s.x, T.at(s.x, s.z), s.z, clamp(this.dist * 0.006, 0.22, 0.8), s.off.k === "dormir" ? 0x9db8ff : s.off.k === "comer" ? 0xf0a24a : s.off.k === "obra" ? 0xd9d2b0 : s.off.k === "recado" ? 0xffd35c : s.off.k === "balde" ? 0x6fd0e8 : 0x9fd08a); // dorme: azul; come: laranja; ajeita a vala: palha; leva recado: amarelo; leva água: azul-claro; convive: verde
    for (const p of this.combinados()) { // carga combinada: linha fina das duas companhias ao alvo; com a companhia escolhida, o mensageiro e o rumo dele
      const cor = p.lado === this.side ? 0xffd35c : RED, fio = (a: { x: number; z: number }, b: { x: number; z: number }, r: number, passo: number) => { const n = Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / passo); for (let i = 1; i < n; i++) { const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n; M.dot(x, y(x, z), z, r * k, cor); } }, aro = (x: number, z: number, r: number, g: number) => { for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; M.dot(X, y(X, Z), Z, g * k, cor); } };
      for (const c of p.est === "recado" ? [p.a] : [p.a, p.b]) fio({ x: c.cx, z: c.cz }, p, 0.2, 2); aro(p.x, p.z, 3, 0.16); const m = p.correio; if (m && m.st === "ok" && p.lado === this.side && this.sel.has(p.a)) { aro(m.x, m.z, 1.3 + 0.35 * Math.sin(S.t * 5), 0.12); fio(m, p.b.cap ?? { x: p.b.cx, z: p.b.cz }, 0.1, 3.5); }
    }
    if (S.mente.on.planos) for (const c of S.cos) { const q = c.side === this.side ? S.mente.planos.alvo(c) : null; if (!q || (this.layers.fog && !S.seen(q, this.side, 8))) continue; const n = Math.floor(Math.hypot(q.cx - c.cx, q.cz - c.cz) / 3); for (let i = 1; i < n; i++) { const X = c.cx + ((q.cx - c.cx) * i) / n, Z = c.cz + ((q.cz - c.cz) * i) / n; M.dot(X, y(X, Z), Z, 0.13 * k, 0xff9a3c); } } // fogo cruzado: as duas linhas se encontram no alvo
    const pg = this.ping, age = pg ? (performance.now() - pg.t) / 1000 : 9; if (pg && age < 1.1) { const r = 1.5 + age * 5, n = 28; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = pg.x + Math.cos(a) * r, z = pg.z + Math.sin(a) * r; M.dot(x, y(x, z), z, (0.34 - age * 0.25) * k, 0xffd35c); } } // onde a última ordem foi dada
    const med = S.med[this.side]; if (this.medSel) for (const t of med.teams) for (const m of [t.a, t.b]) M.dot(m.x, T.at(m.x, m.z), m.z, clamp(this.dist * 0.0055, 0.2, 0.75), 0xffffff);
    if (med.postos.L.length || this.medSel) { // postos: o lugar marcado enquanto não há toldo, o escolhido e, no cursor, onde o próximo ficaria
      const aro = (x: number, z: number, r: number, g: number, c: number) => { for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; M.dot(X, y(X, Z), Z, g * k, c); } };
      for (const p of med.postos.L) { if (this.medSel || p.st === "vai") aro(p.x, p.z, 5, this.mudando === p ? 0.3 : 0.2, 0xe8c23c); if (p.muda) aro(p.muda.x, p.muda.z, 5, 0.16, 0xe8c23c); }
      const A = this.alvoPosto(); if (A.on) aro(A.X, A.Z, 5, 0.22, A.ok ? BLUE : RED);
    }
    if (this.layers.cover) { // onde o chão protege, em volta de quem está selecionado
      const now = performance.now(); if (now > this.safeT) { this.safeT = now + 900; this.safe = []; for (const c of [...this.sel].slice(0, 4)) { const eyes = S.eyes(c); for (let a = -26; a <= 26; a += 2) for (let b = -26; b <= 26; b += 2) { const x = c.cx + a, z = c.cz + b; if (a * a + b * b > 676 || x < 2 || z < 2 || x > W - 2 || z > D - 2 || T.at(x, z) < 0) continue; const s = S.shelter(x, z, eyes); if (s > 0.3) this.safe.push({ x, z, s }); } } }
      for (const q of this.safe) M.dot(q.x, T.at(q.x, q.z), q.z, q.s > 0.6 ? 0.42 : 0.2, q.s > 0.6 ? 0x5fc25a : 0xf0ac2e);
    }
    if (this.box) for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, x = this.box.x + Math.cos(a) * 1.8, z = this.box.z + Math.sin(a) * 1.8; M.dot(x, y(x, z), z, 0.13 * k, 0xffdf8a); }
    for (const c of this.sel) {
      if (c.queue.length) { let p: { x: number; z: number } = c.order; c.queue.forEach((q, i) => { // ordens à espera, ligadas na ordem em que serão cumpridas
        const col = q.k === "attack" ? 0xf0a24a : q.k === "retreat" ? BLUE : 0xffdf8a, L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.floor(L / 4); for (let j = 1; j < n; j++) { const x = p.x + ((q.x - p.x) * j) / n, z = p.z + ((q.z - p.z) * j) / n; M.dot(x, y(x, z), z, 0.36 * k, col); }
        for (let j = 0; j < 22; j++) { const a = (j / 22) * 6.283, x = q.x + Math.cos(a) * 2.6 * k, z = q.z + Math.sin(a) * 2.6 * k; M.dot(x, y(x, z), z, 0.4 * k, col); } for (let j = 0; j <= i; j++) M.dot(q.x + (j - i / 2) * 1.3 * k, y(q.x, q.z), q.z, 0.5 * k, col); p = q; }); }
      if (c.cap && c.active) { const s = c.cap; M.dot(s.x, T.at(s.x, s.z), s.z, clamp(this.dist * 0.009, 0.35, 1.2), 0xffdf8a); if (c.rallyT > S.t) for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283, r = 16 * (0.35 + 0.65 * ((S.t * 0.6) % 1)), x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r; M.dot(x, y(x, z), z, 0.18 * k, 0xffdf8a); } }
      if (c.moving && c.direct) for (const s of c.men) if (s.st === "ok" && !s.away) { const [x, z] = S.slot(s); if (Math.hypot(x - s.x, z - s.z) > 2) M.dot(x, y(x, z), z, 0.16 * k, PAPER); }
      for (const s of c.men) if (s.st === "ok") M.dot(s.x, T.at(s.x, s.z), s.z, clamp(this.dist * 0.0055, 0.2, 0.75), s.sup > 0.5 ? 0xe9a13a : PAPER);
      if (c.moving && c.flow) { let x = c.gx, z = c.gz; const t = c.order.via ?? c.order; for (let i = 0; i < 90; i++) { if (Math.hypot(t.x - x, t.z - z) < 8) break; const n = c.flow.de(((z / NC) | 0) * NW + ((x / NC) | 0)); if (n < 0) break; x = (n % NW) * NC + 2; z = ((n / NW) | 0) * NC + 2; M.dot(x, y(x, z), z, 0.28 * k, c.order.k === "attack" ? 0xf0a24a : PAPER); } M.dot(t.x, y(t.x, t.z), t.z, 0.9 * k, c.order.k === "attack" ? 0xf0a24a : PAPER); }
    }
    const d = this.drag; if (d?.moved && d.w && (d.b === 2 || this.armed) && this.armed !== "entrench" && this.sel.size) { const b = this.world(this.mouse.x, this.mouse.y); if (b) { const n = [...this.sel].reduce((a, c) => a + c.active, 0), L = Math.hypot(b.x - d.w.x, b.z - d.w.z), rx = (b.x - d.w.x) / L, rz = (b.z - d.w.z) / L; for (let i = 0; i < n; i++) { const q = ((i >> 1) / Math.max(1, (n >> 1) - 1)) * L, o = i % 2 ? -1.3 : 0, x = clamp(d.w.x + rx * q + rz * o, 0, W), z = clamp(d.w.z + rz * q - rx * o, 0, D); M.dot(x, y(x, z), z, 0.35, 0xffd35c); } for (let i = 1; i < 7; i++) { const x = (b.x + d.w.x) / 2 + rz * i * 1.6, z = (b.z + d.w.z) / 2 - rx * i * 1.6; M.dot(x, y(x, z), z, 0.3 - i * 0.03, 0xffd35c); } } }
    M.end();
  }
  private lie = 0; private lieT = 0;
  /** Mortos que ainda ocupam a própria vaga: contam no limite de corpos. */
  private lying(dt: number) { this.lieT -= dt; if (this.lieT <= 0) { this.lieT = 1; this.lie = this.sim.men.reduce((a, s) => a + (s.st === "dead" ? 1 : 0), 0); } return this.lie; }
  get bodies() { return this.men.fallen.count + this.lie; }
  /** O chão mudou: marcas e manchas acompanham o novo relevo. */
  private refit() { const q = this.sim.ter.dirty; if (!q.length) return; this.sombras.mudou(true); const near = new Set<number>(), tiles = new Set<number>(); for (const i of q) for (const d of [0, -1, 1, -W - 1, W + 1]) near.add(i + d); for (const i of near) tiles.add(tileOf(i % (W + 1), (i / (W + 1)) | 0)); this.tracks.refit(near, tiles); this.gibs.refit(near); this.homes.shards.refit(near); this.blood.stains.refit(near); this.men.refit(near); this.men.fallen.refit(tiles, (x, z) => this.sim.ter.at(x, z)); }
  /** A terra mexida sai junta a cada 0,17 s, e a primeira pá sai na hora; casas e recantos acompanham nos quadros seguintes, para o custo não cair todo num só. */
  private chaoT = 0; private chaoV = -1; private casaV = -1; private cantoV = -1; private cantoZ = -1; private cantoT = 0;
  private terra(dt: number) {
    const T = this.sim.ter; this.chaoT -= dt; this.cantoT -= dt; const vai = this.chaoT <= 0 && (T.dirty.length > 0 || T.digVersion !== this.chaoV), falta = this.cantoV !== this.chaoV || this.cantoZ !== this.ground.vez;
    if (vai) { this.chaoT = 0.17; this.chaoV = T.digVersion; this.refit(); } else if (this.casaV !== this.chaoV && !(falta && this.cantoT < -0.25)) this.casaV = this.chaoV; /* em máquina lenta, os recantos atrasados passam à frente */ else if (this.cantoT <= 0 && falta) { this.cantoT = 0.25; this.cantoV = this.chaoV; this.cantoZ = this.ground.vez; } return vai;
  }
  private frame = (now: number) => {
    if (this.dead) return; this.raf = requestAnimationFrame(this.frame); const ms = now - this.last, dt = clamp(ms / 1000, 0, 0.1); this.last = now; this.fps += (1 / Math.max(dt, 0.001) - this.fps) * 0.05;
    const run = !this.paused && !this.menu && this.sim.winner < 0, ini = performance.now(); this.ajusta(ms, run); this.crono.comeca(); if (run) this.relogio += dt;
    if (run) { this.sim.mente.planos.velocidade = this.speed; this.acc += dt * this.speed; const t0 = performance.now(); while (this.acc >= DT) { this.sim.step(); this.filme?.tick(DT); this.acc -= DT; if (performance.now() - t0 > 26) { this.acc = Math.min(this.acc, DT); break; } } this.effects(); }
    const meio = performance.now(); for (const c of this.sel) if (!c.active) this.sel.delete(c);
    const a = this.acc / DT; this.camera(dt); const chao = this.terra(dt); this.ground.update(now / 1000, dt, this.focus.x, this.focus.z, chao); if (run) this.ground.agua.passos(dt, this.sim.men, this.focus.x, this.focus.z); this.torroes.update(run ? dt * Math.max(1, this.speed) : 0); this.day.update(run ? dt * this.speed : 0, now / 1000); this.homes.update(this.casaV); this.glow.update(this.paused ? 0 : dt, run ? now / 1000 : 0, 1 - this.sim.light, this.dist, this.focus.x, this.focus.z, () => this.ablaze()); if (run) { this.day.burn(dt * this.speed, this.sim.t, this.flames, this.fumaca); this.homes.burn(dt * this.speed, this.sim.t, this.flames, this.fumaca, this.focus); this.homes.shards.update(dt * Math.max(1, this.speed)); } this.flora.update(now / 1000, this.focus); for (const L = this.sim.limpeza.chao; L.length; ) this.wear.pela(L.pop()!); if (this.flora.sync(this.sim.wild, this.sim.t + (run ? this.acc : 0))) this.sombras.mudou(); this.men.camera = this.cam.position; if (run) this.men.re.ritmo(dt); (this.men as Soldiers & { olha?(c: THREE.Camera): void }).olha?.(this.cam); this.men.update(a, run ? dt * Math.max(1, this.speed) : dt, this.side, !run, this.layers.fog); this.cantos.update(this.focus.x, this.focus.z, this.dist, this.cantoZ, this.cantoV); this.baldes.update(this.focus.x, this.focus.z, this.dist, this.cantoV); this.men.vestir(this.cam); this.flora.vestir(this.cam, this.day.dir); const T = this.sim.t + (run ? this.acc : 0); this.field.update(a, this.men.vis, this.men.re.carga); this.works.update(); this.bags.update(); this.boxes.update(); this.postos.update(now / 1000, run ? dt * this.speed : 0, this.side, this.layers.fog); if (!this.filme) { const w = this.placing && this.over ? this.world(this.mouse.x, this.mouse.y) : null; const plan = this.plan(); this.ghost.update(plan, w && planBox(this.sim, this.side, w.x, w.z, this.placing === "barril"), this.side, this.dots(plan), Math.max(1.15, this.dist * 0.013)); } this.shields.update(this.sim, a, this.men.vis, this.layers.cover); this.tune(run); if (run) { this.chatter(dt); this.riders(dt); this.dust(dt * this.speed); this.puffs(dt * this.speed); } this.tracers.mesh.visible = this.layers.shots; this.tracers.flush(T, this.w, this.h); if (run) this.blood.update(this.sim, dt * this.speed, (s) => { const { x, z } = this.men.desenhado(s); for (let k = 0; k < 3; k++) this.fx.add(this.sim.t + k * 0.05, 3, x, this.sim.ter.at(x, z) + 0.28, z, 0.06, 0.5, (Math.random() - 0.5) * 0.7, 0.9 + Math.random() * 0.6, (Math.random() - 0.5) * 0.7); }, (s) => this.men.rest(s), (s) => this.men.desenhado(s)); this.blood.stains.flush(T, this.cam.position); this.guns.update(a, run ? dt * this.speed : 0, (x, z, f) => this.tracks.add(x, z, f, 4, true), (x, y, z) => { if (run) this.fx.add(this.sim.t, 0, x, y, z, 0.16, 1.1, 0, 0, 0); }); if (run) this.fire(dt * this.speed); this.flames.flush(T); this.fumaca.flush(T, this.scene.fog as THREE.FogExp2); this.tracks.flush(this.cam.position); this.wear.flush(dt); if (run) this.gibs.update(dt * this.speed, (p) => this.fx.add(T, 3, p.x, p.y, p.z, 0.06, 0.4, 0, 0, 0), (x, z, vx, vz) => { const L = Math.hypot(vx, vz) || 1; this.blood.splash(T, x, z, vx / L, vz / L); }); this.men.fallen.update(this.cam.position, dt, this.lying(dt)); this.flags.update(now / 1000, a, this.men.vis); this.fx.flush(this.sim.t + (run ? this.acc : 0));
    this.markT -= dt; if (!this.filme && (this.markT <= 0 || this.drag)) { this.markT = 0.05; this.drawMarks(); }
    this.cam.updateMatrixWorld(); const sv = this.fx.u.uSunV.value.copy(this.day.dir).transformDirection(this.cam.matrixWorldInverse); this.flames.u.uSunV.value.copy(sv); this.fumaca.u.uSunV.value.copy(sv); // sol visto da câmera, para iluminar a fumaça
    this.scene.updateMatrixWorld(); this.scene.matrixWorldAutoUpdate = false; this.manchas.pinta(this.r, this.sombras.olho, this.sim.t); this.ground.agua.reflete(this.r, this.scene, this.cam);
    if (LOD.hi && this.post) this.post.c.render(dt); else this.r.render(this.scene, this.cam); this.scene.matrixWorldAutoUpdate = true; if (!this.filme) { this.labels(); this.balao(); const q = this.pedidos[0]; if (q && q.id > this.pedidoId) { this.pedidoId = q.id; this.audio.ui("tick"); } } // pedido novo: um estalo, uma vez
    this.crono.acaba(); this.gasto = performance.now() - ini; if (this.medidor.on) { const q = this.post ? this.r.getDrawingBufferSize(new THREE.Vector2()) : null; this.medidor.quadro(now, meio - ini, performance.now() - meio, this.scene, this.r, q ? q.x * q.y * 8 * 4 : 0); }
  };

  // ---------- carta do campo ----------
  private base: HTMLCanvasElement | null = null;
  minimap(g: CanvasRenderingContext2D) {
    const w = g.canvas.width, h = g.canvas.height, T = this.sim.ter, k = w / W;
    if (!this.base) {
      const c = (this.base = document.createElement("canvas")); c.width = w; c.height = h; const q = c.getContext("2d")!, im = q.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const X = x / k, Z = y / k, i = T.idx(X, Z), H = T.base[i], sl = T.at(X - 2, Z - 2) - T.at(X + 2, Z + 2), hatch = Math.abs(sl) > 0.5 && (x + y * 2) % 4 === 0 ? 0.72 : 1; let [r, G, b] = [231, 219, 188];
        const wd = woodDensity(X, Z); if (wd > 0.3 && (x * 7 + y * 13) % 5 < 2 + wd * 2) [r, G, b] = [150, 158, 112]; if (H < 0) [r, G, b] = y % 3 === 0 ? [112, 136, 142] : [176, 192, 186]; const sh = clamp(1 + sl * 0.11, 0.72, 1.12) * hatch, o = (y * w + x) * 4; im.data[o] = r * sh; im.data[o + 1] = G * sh; im.data[o + 2] = b * sh; im.data[o + 3] = 255;
      }
      q.putImageData(im, 0, 0);
    }
    g.drawImage(this.base, 0, 0); g.lineWidth = 2; g.strokeStyle = "#5a3d22"; g.beginPath(); g.moveTo(212 * k, 260 * k); g.lineTo(308 * k, 260 * k); for (const t of T.trenches) if (t.side === this.side || this.sim.winner >= 0) { const a = t.st[0], b = t.st[t.st.length - 1]; g.moveTo(a.x * k, a.z * k); g.lineTo(b.x * k, b.z * k); } g.stroke();
    g.strokeStyle = "#2a2118"; g.lineWidth = 1; for (const b of this.sim.barris.campo(this.side)) { g.fillStyle = "#5aa9e6"; g.fillRect(b.x * k - 2, b.z * k - 2, 4, 4); } for (const b of [this.supply.depot, ...this.supply.boxes]) { g.fillStyle = b.n > 0 ? "#d99a2b" : "#e2492f"; const q = b === this.supply.depot ? 4 : 3; g.fillRect(b.x * k - q, b.z * k - q, q * 2, q * 2); g.strokeRect(b.x * k - q, b.z * k - q, q * 2, q * 2); }
    g.fillStyle = "#ffe14d"; for (const p of this.sim.med[this.side].postos.L) { const x = p.x * k, z = p.z * k; g.beginPath(); g.moveTo(x, z - 5); g.lineTo(x + 5, z); g.lineTo(x, z + 5); g.lineTo(x - 5, z); g.closePath(); g.fill(); g.stroke(); } // postos avançados, no amarelo da bandeira deles
    for (const q of this.sim.wild.burning) { g.fillStyle = "#e8641c"; g.fillRect((q % FW) * FC * k, ((q / FW) | 0) * FC * k, 2, 2); }
    for (const q of this.sim.art.guns) if (!q.wreck && this.spotted(q)) { g.save(); g.translate(q.x * k, q.z * k); g.rotate(-q.face); g.fillStyle = this.gunSel.has(q) ? "#e08a1e" : q.side === this.side ? "#14100a" : "#a3271c"; g.fillRect(-2, -4, 4, 6); g.fillRect(-1, 0, 2, 8); g.restore(); }
    for (const o of this.sim.objs) { g.strokeStyle = o.owner === 0 ? "#1f3c6c" : o.owner === 1 ? "#a3271c" : "#5a5040"; g.lineWidth = 1.5; g.beginPath(); g.arc(o.x * k, o.z * k, 24 * k, 0, 7); g.stroke(); }
    g.fillStyle = "#e8641c"; for (const c of this.camp.kitchens) { g.beginPath(); g.arc(c.x * k, c.z * k, 3, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = "#5a3d22"; for (const h of this.sim.cav.horses) if (h.st === "loose" || h.st === "tied") g.fillRect(h.x * k - 1, h.z * k - 1, 2.4, 2.4);
    for (const m of this.marcas) { const x = m.x * k, z = m.z * k, r = 9 + m.idade * 0.02, c = m.c.side ? "163,39,28" : "31,60,108", a = 0.75 - 0.4 * Math.min(1, m.idade / 240), q = g.createRadialGradient(x, z, 0, x, z, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.45, `rgba(${c},${a * 0.45})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); } // última notícia de quem ninguém vê
    let cor = "", alfa = 1; for (const s of this.sim.men) if ((s.st === "ok" || s.st === "rout") && (s.side === this.side || this.men.vis[s.id] > 0.4)) { const c = s.medic ? "#fffbe8" : this.sel.has(s.c) ? "#e08a1e" : s.side ? "#a3271c" : "#1f3c6c", a = s.st === "rout" ? 0.45 : 1; if (c !== cor) g.fillStyle = cor = c; if (a !== alfa) g.globalAlpha = alfa = a; g.fillRect(s.x * k - 1, s.z * k - 1, 2.2, 2.2); } g.globalAlpha = 1;
    g.save(); g.translate(this.focus.x * k, this.focus.z * k); g.rotate(-this.yaw); const q = this.dist * k * 0.55; g.strokeStyle = "#201a12"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-q * 0.6, q * 0.6); g.lineTo(-q, -q * 0.7); g.lineTo(q, -q * 0.7); g.lineTo(q * 0.6, q * 0.6); g.closePath(); g.stroke(); g.restore();
  }
}
