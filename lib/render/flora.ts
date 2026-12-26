import * as THREE from "three";
import { esteroZ, D, W, palmDensity, woodDensity, type Prop, type PropType, type Terrain } from "../sim/terrain";
import { Rng, clamp, fbm, smooth } from "../sim/rng";
import type { Movel, Tree, Wild } from "../sim/wild";
import { REFLEXO } from "./agua";
import { FIXO } from "./sombras";
import { LOD } from "./detail";
import { Peca } from "./niveis";
import { QUEIMA_M, QUEIMA_R, SUBIDA } from "./incendio";
import { VARIANTES, arvore, canvasTex, cascaTex, folhas, penaTex, moita, palmeira, ramoTex, toco } from "./arvores";
import { GRASS_GLSL, manchas, mergeGeometries, paint } from "./ground";

/** A copa em chamas: `vQm.x` é quanto da queima já passou. Cada altura começa quando a chama chega lá, primeiro do lado para onde o vento sopra; a folha tosta, abre furos de beira acesa e some. */
const FOLHA_FURO = /* glsl */ `float r=texture2D(uN,vPq.xy*.31+vPq.zz*.17).r*.62+texture2D(uN,vPq.zy*1.3+vPq.xx*.4).g*.38, d=(vQm.x-${SUBIDA.toFixed(2)}*clamp(vQm.y/5.6,0.,1.)+vQm.z*.028)/.42, f=clamp((r-.5)*1.7+.5,0.,1.);`;
const FOLHA_ARDE = /* glsl */ `if(vQm.x>0.){ ${FOLHA_FURO}
            diffuseColor.rgb*=mix(vec3(1.),vec3(.95,.55,.22),smoothstep(-.22,.12,d+(f-.5)*.3)); diffuseColor.rgb*=1.-.8*smoothstep(.1,.6,d); if(d>0.){ if(f<d*1.08) diffuseColor.a=0.; acesa=smoothstep(.13,0.,f-d*1.08)*smoothstep(1.02,.7,d); } }`;
/** Do lote para o sombreador: azul negativo na cor da planta quer dizer que ela queima, e o vermelho diz quanto. */
const QUEIMA = /* glsl */ `vQm=vec3(0.); vPq=position;
            #ifdef USE_INSTANCING_COLOR
            if(instanceColor.b<-.5){ vQm=vec3(instanceColor.r,position.y,dot(mat3(instanceMatrix)*position,vec3(-.8,0.,.1))); /*cor*/ }
            #endif`;

const r = new Rng(42);
/** Quatro tufos diferentes lado a lado: fino, largo, de espiga e tombado. Cada pé sorteia um. */
const bladeTex = (reed: boolean) => canvasTex(512, 128, (c) => {
  for (let q = 0; q < 4; q++) { c.save(); c.translate(q * 128, 0); c.beginPath(); c.rect(1, 0, 126, 128); c.clip(); const n = reed ? [10, 7, 12, 8][q] : [38, 22, 27, 25][q];
    for (let i = 0; i < n; i++) {
      const x = r.range(26, 102), tomba = q === 3 ? 34 : q === 1 ? 22 : 15, tip = clamp(x + r.range(-tomba, tomba) + (q === 3 ? 10 : 0), 4, 124), h = r.range(reed ? 60 : 38, [124, 96, 122, 84][reed ? 0 : q]), w = r.range(1.4, reed ? 4 : [2.2, 4.6, 2.6, 3][q]), g = c.createLinearGradient(0, 128, 0, 128 - h);
      g.addColorStop(0, "#6c6c6c"); g.addColorStop(1, i % 4 ? "#fff" : "#fffbd8"); c.fillStyle = g; const y0 = 128 - r.next() * 13, b = w * 0.55; c.beginPath(); c.moveTo(x - b, y0); c.quadraticCurveTo(x - w, 128 - h * 0.6, tip, 128 - h); c.quadraticCurveTo(x + w, 128 - h * 0.5, x + b, y0); c.fill();
      if (reed ? i % 3 === 0 : q === 2 && i % 3 === 0) { c.fillStyle = reed ? "#b98" : "#fff0c0"; c.beginPath(); c.ellipse(tip, 128 - h + 8, reed ? 3 : 2.4, 10, 0, 0, 6.3); c.fill(); }
    } c.restore(); }
});

function tuft(h: number, w: number, n: number) {
  const gs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); g.rotateY((i * Math.PI) / n); const N = g.attributes.normal; for (let k = 0; k < N.count; k++) N.setXYZ(k, 0, 1, 0); gs.push(g); }
  return mergeGeometries(gs)!;
}
/** Uma espécie com seus níveis de detalhe: `src` guarda todos os pés, `copias` desenha só os que aparecem. */
/** Barraca, carroça e caixote queimando a partir do lado por onde o fogo chegou. Na cor da peça: azul negativo diz que arde e de que rumo; vermelho, quanto da queima já passou; verde, quanta brasa resta.
 *  `vQm`: metros que a queima já andou, brasa e rumo. A distância é medida ponto a ponto, porque a lona só tem vértices nos cantos; `Incendio.brasido` dá a mesma conta a quem solta as chamas. */
const TRASTE_V = `vQm=vec3(0.); vPq=position;
#ifdef USE_INSTANCING_COLOR
if(instanceColor.b<-.5){ float q=instanceColor.r, de=-1.-instanceColor.b; vQm=vec3(${QUEIMA_M.toFixed(1)}*q,instanceColor.g,de);
float cai=smoothstep(.62,1.,q); transformed.y*=1.-.8*cai; transformed.x+=position.y*.35*cai; transformed.z+=position.y*.2*cai; }
#endif`, TRASTE_F = "float qr=texture2D(uN,vec2(vPq.x+vPq.z*.7,vPq.y+vPq.z*.4)*.23).r-.5, qe=vQm.x>0.?vQm.x-length((vPq-vec3(sin(vQm.z)*" + QUEIMA_R.toFixed(1) + ",.2,cos(vQm.z)*" + QUEIMA_R.toFixed(1) + "))*vec3(1.,.6,1.))+qr*1.8:-9.;";
/** Segundos que leva para sumir o que uma obra tira do caminho. */
const SOME = 1;
interface Especie { src: THREE.InstancedMesh; copia: Peca; perto: number; longe: number }

export class Flora {
  group = new THREE.Group(); private copias = new THREE.Group(); private especies: Especie[] = []; private fr = new THREE.Frustum(); private quente = new Map<Tree, number>(); private caidas = new Set<Tree>(); /** Chamado quando um pé começa a tombar. */ cai: ((t: Tree) => void) | null = null; /** Chamado quando uma obra tira algo do caminho. */ tira: ((p: Prop) => void) | null = null; private indo = new Map<number, { at: number; k: number; M: THREE.Matrix4[] }>(); uT = { value: 0 }; uFocus = { value: new THREE.Vector3() };
  private slot = new Map<number, { im: THREE.InstancedMesh; i: number; leaf: boolean }[]>(); private stump: THREE.InstancedMesh; private stumps = new Map<number, number>(); private falling = new Set<Tree>(); private gone = 0;
  constructor(ter: Terrain, noise: THREE.Texture, wear: THREE.Texture, calor: { value: THREE.Texture | null } = { value: null }) {
    const leaf = ramoTex(), frond = penaTex(), blade = bladeTex(false), reed = bladeTex(true);
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
    const foliage = (map: THREE.Texture, color: number, sway: number, opt: { grass?: boolean; fade?: number; thin?: boolean } = {}) => {
      const m = std({ map, color, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: !opt.grass && !opt.thin });
      m.onBeforeCompile = (s) => {
        s.uniforms.uT = this.uT; s.uniforms.uN = { value: opt.grass ? manchas() : noise }; s.uniforms.uF = this.uFocus; s.uniforms.uW = { value: wear }; s.uniforms.uQ = calor;
        s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform float uT; uniform sampler2D uN, uW, uQ; uniform vec3 uF; varying vec3 vTint; ${opt.grass ? GRASS_GLSL : opt.thin ? "" : "varying vec3 vQm, vPq;"}`)
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            vec3 ip = instanceMatrix[3].xyz; vTint = ${opt.grass ? "grassTint(ip.xz, uN) * mix(vec3(.72,.86,.66), vec3(1.22,1.12,1.02), smoothstep(.6, 5.5, ip.y)) * mix(1.1, 2.2, uv.y)" : "mix(vec3(.8,.92,.8), vec3(1.22,1.08,.82), fract(ip.x*.37+ip.z*.71))*(.86+.28*fract(ip.x*1.7+ip.z*.9))"};
            float rajada = texture2D(uN, ip.xz*.0045 - uT*vec2(.021,.012)).r; rajada = .25 + 2.2*smoothstep(.35,.8,rajada); // o vento passa pelo campo em ondas
            float sw = (sin(uT*1.7 + ip.x*.23 + ip.z*.17 + position.x*.8) + .6) * ${sway.toFixed(3)} * position.y * rajada; transformed.x += sw; transformed.z += sw*.5;
            ${!opt.grass && !opt.thin ? "transformed += .018*rajada*sin(uT*vec3(6.1,7.3,5.2) + position.yzx*5. + ip.x);" : ""}
            ${opt.fade ? `transformed *= 1. - smoothstep(${(opt.fade * 0.7).toFixed(1)}, ${opt.fade.toFixed(1)}, distance(ip, cameraPosition));` : ""}
            ${opt.grass ? "vec4 wr = texture2D(uW, ip.xz/vec2(520.,400.)); transformed *= (1.-step(.35,wr.b))*(1.-smoothstep(.1,.4,wr.g)); transformed.y *= 1.-.75*smoothstep(.06,.7,wr.r); vec4 qf = texture2D(uQ, ip.xz/vec2(520.,400.)); if(qf.a+qf.b>.01){ float ja=qf.a+(fract(ip.x*3.17+ip.z*5.31)-.5)*.5; vTint=mix(vTint, vec3(1.5,1.12,.5)*(.6+.8*uv.y), qf.b*.85); vTint=mix(vTint, vec3(.035,.03,.027), smoothstep(.3,.48,ja)*step(.02,qf.a)); transformed.y*=1.-.85*smoothstep(.42,.75,ja)*step(.02,qf.a); } /* tosta, enegrece e some conforme a linha de fogo passa */" : opt.thin ? "" : `
            ${QUEIMA.replace("/*cor*/", "vColor.rgb=color;")}`}`);
        if (map === blade || map === reed) s.vertexShader = s.vertexShader.replace("vec3 ip = instanceMatrix[3].xyz;", "vec3 ip = instanceMatrix[3].xyz; { float q=fract(ip.x*7.31+ip.z*3.77), e=step(.5,fract(q*13.)); vMapUv.x=(mix(uv.x,1.-uv.x,e)+floor(q*4.))/4.; }");
        s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vTint; ${opt.grass || opt.thin ? "" : "varying vec3 vQm, vPq; uniform sampler2D uN; float acesa=0.;"}`).replace("#include <color_fragment>", `#include <color_fragment>\ndiffuseColor.rgb = max(diffuseColor.rgb*vTint, 0.);
            ${opt.grass || opt.thin ? "" : FOLHA_ARDE}
            { vec2 tx=vMapUv*${map === leaf ? "512." : "256."}, a=dFdx(tx), b=dFdy(tx); diffuseColor.a *= 1.+.13*max(0.,.5*log2(max(dot(a,a),dot(b,b)))); } // de longe a folhagem não rareia
            ${opt.grass || opt.thin ? "" : "if(fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>smoothstep(1.5,6.,length(vViewPosition))) discard; // colada na câmera, a folha some"}`)
          .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>
            #if NUM_DIR_LIGHTS > 0
            { float luz=pow(clamp(dot(normalize(vViewPosition),-directLight.direction),0.,1.),3.)*.9 + .22*clamp(-dot(normal,directLight.direction),0.,1.); reflectedLight.directDiffuse += directLight.color*diffuseColor.rgb*vec3(1.15,1.2,.45)*luz*.32; } // o sol atravessa a folha
            #endif`).replace("#include <lights_fragment_end>", opt.grass ? "#include <lights_fragment_end>" : "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.7; // a claridade se espalha dentro da copa")
          // a luz não deve escurecer o verso dos cartões
          .replace("#include <emissivemap_fragment>", opt.grass || opt.thin ? "#include <emissivemap_fragment>" : "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(3.4,.8,.09)*acesa;")
          .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif");
      };
      m.customProgramCacheKey = () => JSON.stringify([sway, opt, map === leaf, map === blade || map === reed]); return m;
    };
    const dep = (map: THREE.Texture) => { // a sombra da copa abre os mesmos furos que a folha
      const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide }); m.customProgramCacheKey = () => "copa";
      m.onBeforeCompile = (s) => { s.uniforms.uN = { value: noise }; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vQm, vPq;").replace("#include <begin_vertex>", `#include <begin_vertex>\n${QUEIMA}`); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vQm, vPq; uniform sampler2D uN;").replace("#include <map_fragment>", `#include <map_fragment>\nif(vQm.x>0.){ ${FOLHA_FURO} if(d>0. && f<d*1.08) discard; }`); };
      return m;
    };
    const solid = std({ vertexColors: true });
    const queimavel = <M extends THREE.Material>(m: M, sombra = false) => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uN = { value: noise }; s.uniforms.uT = this.uT; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aL; varying float vL; varying vec3 vQm, vPq;").replace("#include <begin_vertex>", `#include <begin_vertex>\nvL=aL; ${TRASTE_V}\n${sombra ? "" : "#ifdef USE_INSTANCING_COLOR\nif(instanceColor.b<-.5) vColor.rgb=color;\n#endif"}`);
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vL; varying vec3 vQm, vPq; uniform sampler2D uN; uniform float uT; float qc=0., qb=0.;");
        const furo = `${TRASTE_F} if(vL>.5&&qe>.5) discard;`; // o pano se abre; a madeira só enegrece
        if (sombra) s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\n${furo}`);
        else s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${furo} if(qe>-9.){ qc=smoothstep(-.1,.4,qe); diffuseColor.rgb*=mix(vec3(1.),vec3(.55,.36,.2),smoothstep(-1.1,0.,qe)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.026,.023)*(.7+qr),qc); qb=vL>.5?smoothstep(.12,.45,qe)*3.2:0.; }`).replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif(vQm.x>0.){ float g=texture2D(uN,vec2(vPq.x+vPq.z*.7,vPq.y+vPq.z*.4)*.8+uT*vec2(.01,-.02)).r*.5+texture2D(uN,vec2(vPq.x-vPq.z*.6,vPq.y*1.3+vPq.z*.8)*2.3).g*.5, beira=smoothstep(.9,.1,qe); totalEmissiveRadiance+=vec3(1.,.24,.03)*qb*vQm.y+vec3(.95,.15,.015)*smoothstep(.62,.95,g+.16*beira*vQm.y)*vQm.y*vQm.y*qc*(.55+.8*beira); } // a brasa viva acompanha a beira da queima; atrás dela, carvão");
      }; m.customProgramCacheKey = () => "traste" + sombra; return m;
    };
    const lona = queimavel(std({ vertexColors: true, side: THREE.DoubleSide })), traste = queimavel(std({ vertexColors: true })), sombraLona = queimavel(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), true) /* a sombra também se abre e desaba */, pano = (g: THREE.BufferGeometry, v: number) => { g.setAttribute("aL", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
    const cyl = (a: number, b: number, h: number, s = 6) => { const g = new THREE.CylinderGeometry(a, b, h, s); g.translate(0, h / 2, 0); return g; };
    const casca = cascaTex(), tora = (deitada: boolean) => { const madeira = std({ vertexColors: true, map: casca, bumpMap: casca, bumpScale: 2.2, roughness: 0.95 }); madeira.customProgramCacheKey = () => "tora" + deitada;
    madeira.onBeforeCompile = (s) => { // azul negativo na cor do pé: arde. O vermelho diz quanto da queima já passou, e o verde, quanta brasa resta
      s.uniforms.uT = this.uT; s.uniforms.uN = { value: noise }; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vBr, vQm, vPonta; varying vec3 vL;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBr=0.; vQm=0.; vPonta=0.; vL=position;\n#ifdef USE_INSTANCING_COLOR\nif(instanceColor.b<-.5){ vQm=instanceColor.r; vBr=instanceColor.g; vPonta=sin(-1.-instanceColor.b); vColor.rgb=color; }\n#endif");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vBr, vQm, vPonta; varying vec3 vL; uniform float uT; uniform sampler2D uN; float carvao=0.;").replace("#include <color_fragment>", `#include <color_fragment>\nif(vQm>0.){ float r=texture2D(uN,vec2(vL.x+vL.z,vL.y*.6)*.9).r, d=${deitada ? `(${QUEIMA_M.toFixed(1)}*vQm+.2-abs(vL.x-vPonta*2.2))/.8` : `(vQm-${SUBIDA.toFixed(2)}*clamp(vL.y/5.6,0.,1.))/.22`}+(r-.5)*.9; carvao=smoothstep(0.,.45,d); diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.45,.3),smoothstep(-.5,0.,d)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.024,.022)*(.6+.9*r),carvao); } // o preto sobe pelo tronco com a chama`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif(vBr>.01){ float g=texture2D(uN,vec2(vL.x+vL.z,vL.y*.6)*.8+uT*vec2(.01,-.02)).r*.5+texture2D(uN,vec2(vL.x-vL.z,vL.y*.5)*3.1).g*.5; totalEmissiveRadiance+=vec3(.95,.15,.015)*smoothstep(.55,.95,g+.1*vBr)*vBr*vBr*carvao; }");
    }; return madeira; }, madeira = tora(false); // `deitada`: o tronco caído queima de uma ponta à outra, e não de baixo para cima
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, j = 0.15) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, j);
    const mound = (() => { const g = new THREE.SphereGeometry(0.62, 9, 7, 0, 6.3, 0, 1.6); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * Math.sin(p.getX(i) * 11 + p.getY(i) * 7) * Math.cos(p.getZ(i) * 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.65 * k - 0.05, p.getZ(i) * k); } g.computeVertexNormals(); return paint(g, 0x8a5836, 0.25); })();
    const tent = (() => {
      const s = new THREE.Shape([new THREE.Vector2(-1.7, 0), new THREE.Vector2(1.7, 0), new THREE.Vector2(0, 2.2)]); const g = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false }); g.translate(0, 0, -2);
      return mergeGeometries([paint(g, 0xcdc3a6, 0.08), box(0.06, 2.5, 0.06, 0, 1.25, 2.02, 0x5d4a35), box(0.06, 2.1, 0.06, 0, 1.05, -1.93, 0x5d4a35), box(0.05, 0.05, 3.9, 0, 2.08, 0, 0x5d4a35), /* cumeeira e esteio de trás: aparecem quando o pano queima */ box(0.7, 1.3, 0.02, 0, 0.65, 2.01, 0x3d372b)].map((q, i) => { q.deleteAttribute("uv"); return pano(q, i && i < 4 ? 0 : 1); }))!;
    })();
    const wagon = (() => {
      const gs = [box(3.4, 0.12, 1.5, 0, 0.95, 0, 0x7a5c3b), box(3.4, 0.5, 0.06, 0, 1.25, 0.74, 0x85653f), box(3.4, 0.5, 0.06, 0, 1.25, -0.74, 0x85653f), box(2.4, 0.08, 0.1, 2.8, 0.8, 0, 0x5d4a35)];
      for (const s of [-1, 1]) { const w = new THREE.TorusGeometry(0.72, 0.06, 5, 14); w.translate(0, 0.75, s * 0.95); gs.push(paint(w, 0x4b3a28)); for (let k = 0; k < 4; k++) { const b = new THREE.BoxGeometry(1.4, 0.05, 0.05); b.rotateZ((k * Math.PI) / 4); b.translate(0, 0.75, s * 0.95); gs.push(paint(b, 0x5d4a35)); } }
      return mergeGeometries(gs)!;
    })();
    const crate = mergeGeometries([box(0.9, 0.6, 0.6, 0, 0.3, 0, 0x8a6d47), box(0.94, 0.07, 0.64, 0, 0.56, 0, 0x6b5233), box(0.6, 0.35, 0.5, 0.1, 0.77, 0, 0x7b5f3c)])!;
    const log = (() => { const g = cyl(0.26, 0.34, 4.4, 8); g.translate(0, -2.2, 0); g.rotateZ(Math.PI / 2); g.translate(0, 0.28, 0); return paint(g, 0xd8d0c4, 0.2); })();

    const reg = (t: PropType, parts: [THREE.BufferGeometry, THREE.Material, THREE.Texture?, (THREE.BufferGeometry | null)?, (THREE.BufferGeometry | null)?][], pick = (_: number) => true, yo = 0) => {
      const ids = ter.props.map((_, i) => i).filter((i) => ter.props[i].t === t && pick(i)), ps = ids.map((i) => ter.props[i]), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
      for (const [g, mat, map, medio, longe] of parts) {
        const im = new THREE.InstancedMesh(g, mat, ps.length); im.castShadow = t !== "reed"; im.receiveShadow = true; if (map) im.customDepthMaterial = dep(map); else if (mat === lona || mat === traste) im.customDepthMaterial = sombraLona;
        ps.forEach((p, i) => { const y = t === "reed" ? Math.max(ter.base[ter.idx(p.x, p.z)], -0.5) : ter.at(p.x, p.z); im.setMatrixAt(i, m.compose(v.set(p.x, y + yo, p.z), q.setFromEuler(e.set(0, p.r, 0)), s.setScalar(p.s))); });
        im.computeBoundingSphere(); im.layers.enable(REFLEXO); this.group.add(im); if (t === "reed") { ids.forEach((id, i) => this.slot.set(id, [{ im, i, leaf: false }])); continue; }
        if (t !== "mound") { const w = new THREE.Color(1, 1, 1); for (let i = 0; i < ps.length; i++) im.setColorAt(i, w); } if (medio !== undefined) this.especies.push({ src: im, copia: new Peca(im, this.copias, medio, longe ?? null), perto: t === "bush" ? 0.7 : 1, longe: t === "bush" ? 0.7 : 1 }); ids.forEach((id, i) => { const e = { im, i, leaf: !!map }, L = this.slot.get(id); if (L) L.push(e); else this.slot.set(id, [e]); });
      }
    };
    const leafM = foliage(leaf, 0xaebb74, 0.008), bushM = foliage(leaf, 0xaeb270, 0.02);
    const formas = Array.from({ length: VARIANTES }, (_, v) => arvore(v)); let nt = 0; const vez = new Map<number, number>(); ter.props.forEach((p, i) => { if (p.t === "tree" || p.t === "bush") vez.set(i, nt++ * 7 + ((p.x * 13.7 + p.z * 5.3) | 0)); });
    formas.forEach(([a, b, c], v) => reg("tree", [[a.pau, madeira, undefined, b.pau, c.pau], [a.copa, leafM, leaf, b.copa, c.copa]], (i) => vez.get(i)! % VARIANTES === v, -0.1));
    const [pa, pb, pc] = palmeira(); reg("palm", [[pa.pau, madeira, undefined, pb.pau, pc.pau], [pa.copa, foliage(frond, 0xc2c6a2, 0.01), frond, pb.copa, pc.copa]], undefined, -0.1);
    for (const v of [0, 1]) { const [a, b, c] = moita(v); reg("bush", [[a.pau!, madeira, undefined, b.pau, null], [a.copa, bushM, leaf, b.copa, c.copa]], (i) => vez.get(i)! % 2 === v); }
    reg("reed", [[tuft(1.5, 1.3, 2), foliage(reed, 0x8f8a55, 0.05, { thin: true, fade: 330 })]]);
    reg("mound", [[mound, solid]]); reg("log", [[log, tora(true)]]); reg("tent", [[tent, lona]]); reg("wagon", [[pano(wagon, 0), traste]]); reg("crate", [[pano(crate, 0), traste]]);

    // macega
    const lay = (N: number, fade: number, seed: number) => { const rr = new Rng(seed), g = tuft(0.62, 0.95, 2), gm = foliage(blade, 0xffffff, 0.1, { grass: true, fade }), im = new THREE.InstancedMesh(g, gm, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0;
      for (let k = 0; k < N * 5 && n < N; k++) {
        const x = rr.range(1, W - 1), z = rr.range(1, D - 1), h = ter.at(x, z), i = ter.idx(x, z);
        if (h < 0.3 || Math.abs(ter.dig[i]) > 0.1 || rr.next() < woodDensity(x, z) * 0.7 || rr.next() < palmDensity(x, z) * 0.2 || (z > 335 && x > 130 && x < 385 && rr.next() < 0.8) || rr.next() < 0.85 * smooth(0.6, 0.36, fbm(x / 6 + 5, z / 6 + 70, 3))) continue; // o capim cresce em touceiras
        const sc = rr.range(0.45, 0.95) * (0.75 + 0.4 * smooth(1.8, 0.4, h)); im.setMatrixAt(n++, m.compose(v.set(x, h - 0.07, z), q.setFromEuler(e.set(0, rr.range(0, 3.14), 0)), s.set(sc, sc * rr.range(0.7, 1.25), sc)));
      }
      return this.quadras(im, n, 240, true); };
    lay(110000, 240, 1866); // nível alto: o dobro de capim, visto mais longe
    const N = 78000, g = tuft(0.62, 0.95, 2), gm = foliage(blade, 0xffffff, 0.1, { grass: true, fade: 190 }), im = new THREE.InstancedMesh(g, gm, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
    let n = 0;
    for (let k = 0; k < N * 5 && n < N; k++) {
      const x = r.range(1, W - 1), z = r.range(1, D - 1), h = ter.at(x, z), i = ter.idx(x, z);
      if (h < 0.3 || Math.abs(ter.dig[i]) > 0.1 || r.next() < woodDensity(x, z) * 0.7 || r.next() < palmDensity(x, z) * 0.2 || (z > 335 && x > 130 && x < 385 && r.next() < 0.8) || r.next() < 0.8 * smooth(0.58, 0.34, fbm(x / 11 + 5, z / 11 + 70, 3))) continue;
      const big = r.next() < 0.06 ? 1.6 : 1, sc = r.range(0.6, 1.15) * big * (0.75 + 0.4 * smooth(1.8, 0.4, h));
      im.setMatrixAt(n++, m.compose(v.set(x, h - 0.07, z), q.setFromEuler(e.set(0, r.range(0, 3.14), 0)), s.set(sc, sc * r.range(0.7, 1.2), sc)));
    }
    this.quadras(im, n, 190, false); this.ter = ter;
    this.stump = new THREE.InstancedMesh(toco(), madeira, 600); this.stump.count = 0; this.stump.castShadow = this.stump.receiveShadow = true; this.stump.frustumCulled = false; this.stump.setColorAt(0, new THREE.Color()); this.group.add(this.stump);

    // mata distante fechando o horizonte
    const far: THREE.Matrix4[] = [];
    for (let k = 0; k < 1500; k++) { const x = r.range(-330, W + 330), z = r.range(-330, D + 330), cx = clamp(x, 0, W), cz = clamp(z, 0, D), o = Math.hypot(x - cx, z - cz); if (o < 16 || (ter.at(cx, cz) < 0.3 && o < 120) || (x !== cx && Math.abs(z - esteroZ(x)) < 32)) continue; if (r.next() > 0.25 + o / 200) continue; far.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.6, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r.range(0, 6.28), 0)), new THREE.Vector3().setScalar(r.range(1, 1.7)))); }
    const fg = folhas([[0, 5.2, 0], [1.3, 4.3, 0.6], [-1.3, 4.1, -0.7], [0.4, 3.9, -1.4], [-0.3, 3.7, 1.4], [0.9, 2.5, 0.4], [-0.9, 2.3, -0.5]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), 30, 2.5, 0.6, 12), fm = new THREE.InstancedMesh(fg, leafM, far.length); far.forEach((x, i) => fm.setMatrixAt(i, x)); fm.computeBoundingSphere(); fm.layers.enable(REFLEXO); this.group.add(fm);
    const tronco = paint(cyl(0.13, 0.27, 6, 5).translate(0, -1.8, 0), 0x4a3a2a, 0.2), ft = new THREE.InstancedMesh(tronco, solid, far.length); ft.instanceMatrix = fm.instanceMatrix; ft.computeBoundingSphere(); ft.layers.enable(REFLEXO); this.group.add(ft); // sem ele, de perto da borda as copas pareciam flutuar
  }
  private ter: Terrain; private capim: { im: THREE.InstancedMesh; some: number; top: boolean }[] = [];
  /** Reparte o capim em quadras de uns 65 m, cada tufo no mesmo lugar: a câmera só desenha as que vê, e o tufo já sumiu depois de `some` metros. */
  private quadras(im: THREE.InstancedMesh, n: number, some: number, top: boolean) {
    const NX = 8, NZ = 6, A = im.instanceMatrix.array as Float32Array, L: number[][] = Array.from({ length: NX * NZ }, () => []); for (let i = 0; i < n; i++) L[Math.min(NZ - 1, ((A[i * 16 + 14] / D) * NZ) | 0) * NX + Math.min(NX - 1, ((A[i * 16 + 12] / W) * NX) | 0)].push(i);
    for (const Q of L) { if (!Q.length) continue; const q = new THREE.InstancedMesh(im.geometry, im.material, Q.length), B = q.instanceMatrix.array as Float32Array, cx = new THREE.Box3(), v = new THREE.Vector3(); Q.forEach((i, k) => { for (let j = 0; j < 16; j++) B[k * 16 + j] = A[i * 16 + j]; cx.expandByPoint(v.fromArray(A, i * 16 + 12)); });
      q.boundingSphere = cx.getBoundingSphere(new THREE.Sphere()); q.boundingSphere.radius += 3; /* altura do tufo e o balanço do vento */ q.receiveShadow = true; q.matrixAutoUpdate = false; q.visible = !top; this.group.add(q); this.capim.push({ im: q, some, top }); }
    im.dispose();
  }
  /** Nível alto liga a segunda camada de capim. */
  set top(v: boolean) { for (const q of this.capim) if (q.top) q.im.visible = v; this.muda++; }
  private pm = new THREE.Matrix4(); private antes = new Float64Array(35).fill(1e9); private muda = 0;
  /** A câmera, o sol e os pés estão como da última vez? Meio metro e meio grau cabem na folga de 16 m do recorte. */
  private igual(cam: THREE.PerspectiveCamera, sx: number, sz: number) {
    const A = this.antes, M = cam.matrixWorld.elements, P = cam.projectionMatrix.elements, n = this.muda * 4 + (LOD.top ? 2 : LOD.hi ? 1 : 0); let ok = A[34] === n && Math.abs(A[32] - sx) < 1 && Math.abs(A[33] - sz) < 1 && Math.hypot(A[12] - M[12], A[13] - M[13], A[14] - M[14]) < 0.5; for (let i = 0; i < 16 && ok; i++) ok = (i > 11 || Math.abs(A[i] - M[i]) < 0.006) && Math.abs(A[16 + i] - P[i]) < 1e-6;
    if (!ok) { A.set(M); A.set(P, 16); A[32] = sx; A[33] = sz; A[34] = n; } return ok;
  }
  /** Escolhe, para esta câmera, quais pés desenhar e com quanto detalhe. Quem nunca chama isto vê todos os pés com a malha de perto. */
  vestir(cam: THREE.PerspectiveCamera, luz?: THREE.Vector3) {
    if (!this.copias.parent) { this.group.add(this.copias); for (const e of this.especies) this.group.remove(e.src); this.sombraLonge(); }
    const sx = luz ? -luz.x / Math.max(luz.y, 0.12) * 6 : 0, sz = luz ? -luz.z / Math.max(luz.y, 0.12) * 6 : 0; // ponta da sombra: a árvore fora do quadro continua valendo se a sombra dela entra nele
    cam.updateMatrixWorld(); if (this.igual(cam, sx, sz)) return; for (const { im, some, top } of this.capim) { const s = im.boundingSphere!; im.visible = (!top || LOD.top) && s.center.distanceTo(cam.position) < some + s.radius + 1; }
    const P = this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).planes, L = [P[0], P[1], P[5]], cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, a = LOD.top ? 30 : LOD.hi ? 20 : 0, b = LOD.top ? 100 : LOD.hi ? 70 : 34; // em cima e embaixo ninguém é cortado: a copa fora do quadro ainda aparece na água
    for (const { src, copia, perto, longe } of this.especies) { copia.comeca(); const A = src.instanceMatrix.array; for (let i = 0; i < src.count; i++) { const o = i * 16, x = A[o + 12], y = A[o + 13] + 3, z = A[o + 14]; let fora = false; for (const p of L) if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant + Math.max(0, p.normal.x * sx + p.normal.z * sz) < -16) { fora = true; break; } if (fora) continue; const d = Math.hypot(x - cx, y - cy, z - cz); copia.poe(d < a * perto ? 0 : d < b * longe ? 1 : 2, i); } copia.acaba(); }
  }
  /** Para o mapa de sombra do campo inteiro: todos os pés, na malha mais simples, visíveis só para ele. */
  private sombraLonge() {
    for (const o of this.group.children) if (o !== this.copias) o.layers.enable(FIXO);
    for (const { src, copia } of this.especies) { const g = copia.simples; if (!g || !src.castShadow) continue; const m = new THREE.InstancedMesh(g, src.material, 0); m.instanceMatrix = src.instanceMatrix; m.instanceColor = src.instanceColor; m.count = src.count; m.customDepthMaterial = src.customDepthMaterial; m.castShadow = true; m.frustumCulled = false; m.layers.set(FIXO); this.group.add(m); }
  }
  update(t: number, focus: THREE.Vector3) { this.uT.value = t; this.uFocus.value.copy(focus); }
  private trastes = new Map<Movel, number>(); private trasteQ = new Map<Movel, number>(); private trasteT = 0; private assento = -1; private forma = new Map<Tree, number>(); private brasaT = 0; /** Moitas de que nada mais se vê: despedaçadas enquanto ardiam, ou carbonizadas e atingidas depois. */ private desfeitas = new Set<Tree>(); private levadas = new Set<Tree>(); /** Paus de moita queimada ainda de pé, e a altura do chão em que estão. */ private paus = new Map<Tree, number>();
  /** Árvores que tombam, queimam ou perdem a copa; obstáculos desfeitos por explosões. Devolve se alguma sombra mudou: a brasa que só esfria não conta. */
  sync(wild: Wild, now: number): boolean {
    let sumiu = this.gone < wild.gone.length; if (sumiu) this.muda++;
    for (const t of wild.touched) this.falling.add(t); wild.touched.length = 0;
    for (; this.gone < wild.gone.length; this.gone++) { const p = wild.gone[this.gone], at = wild.tirados.get(p), L = this.slot.get(p); if (L && at !== undefined && now - at < SOME) { this.tira?.(this.ter.props[p]); this.indo.set(p, { at, k: -1, M: L.map((e) => { const M = new THREE.Matrix4(); e.im.getMatrixAt(e.i, M); return M; }) }); } else for (const e of L ?? []) { e.im.setMatrixAt(e.i, new THREE.Matrix4().makeScale(0, 0, 0)); e.im.instanceMatrix.needsUpdate = true; } }
    if (this.indo.size) { const M = new THREE.Matrix4(), v = new THREE.Vector3(); for (const [p, q] of this.indo) { // cavado por baixo, afunda e encolhe
      const k = clamp((now - q.at) / SOME, 0, 1), e = k < 1 ? 1 - k * k * 0.65 : 0; if (((k * 4) | 0) !== q.k) { q.k = (k * 4) | 0; sumiu = true; } this.slot.get(p)!.forEach((o, i) => { M.copy(q.M[i]).scale(v.setScalar(e)); M.elements[13] -= k * k * 0.5; o.im.setMatrixAt(o.i, M); o.im.instanceMatrix.needsUpdate = true; }); if (k >= 1) this.indo.delete(p);
    } }
    for (const t of this.falling) if (t.fire > 0 || (t.char > 0 && !this.quente.has(t))) this.quente.set(t, now); if (now - this.brasaT > 0.2 || now < this.brasaT) { this.brasaT = now; for (const [t, a] of this.quente) { if (now - a > 70) this.quente.set(t, -1); this.falling.add(t); } for (const [t, y] of this.paus) if (Math.abs(this.ter.at(t.x, t.z) - y) > 0.12) { this.paus.delete(t); this.desfeitas.add(t); this.falling.add(t); } /* abriu-se o chão debaixo delas */ } // a brasa esfria devagar: cinco vezes por segundo bastam
    if (this.ter.digVersion !== this.assento) { // uma granada abriu o chão: o que estava em cima desce com ele
      const M = new THREE.Matrix4(), v = new THREE.Vector3(); this.assento = this.ter.digVersion; for (const q of wild.moveis) { const L = this.slot.get(q.p); if (!L || wild.gone.includes(q.p)) continue; const y = this.ter.at(q.x, q.z); for (const e of L) { e.im.getMatrixAt(e.i, M); if (Math.abs(v.setFromMatrixPosition(M).y - y) < 0.04) continue; M.elements[13] = y; e.im.setMatrixAt(e.i, M); e.im.instanceMatrix.needsUpdate = true; sumiu = true; } }
    }
    if (wild.ardendo.length || this.trastes.size) { // o que arde no acampamento, e a brasa que fica por um minuto
      const c = new THREE.Color(); for (const q of wild.ardendo) this.trastes.set(q, now); if (now - this.trasteT > 0.15 || now < this.trasteT) { this.trasteT = now; for (const [q, a] of this.trastes) { const v = q.fire > 0 ? 1 : 1 - (now - a) / 60, u = (q.char * 12) | 0; if (this.trasteQ.get(q) !== u) { this.trasteQ.set(q, u); sumiu = true; } c.setRGB(Math.max(0.004, q.char), clamp(v, 0, 1), -1 - ((((q.de - q.r) % 6.2832) + 6.2832) % 6.2832)); for (const e of this.slot.get(q.p) ?? []) { e.im.setColorAt(e.i, c); e.im.instanceColor!.needsUpdate = true; } if (v <= 0) this.trastes.delete(q); } }
    }
    if (this.cai) for (const t of this.falling) if (t.st === 1 && !this.caidas.has(t)) { this.caidas.add(t); if (t.char < 0.7) this.cai(t); }
    if (!this.falling.size) return sumiu; this.muda++; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), ax = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const t of this.falling) {
      const enc = t.sai === undefined ? 1 : clamp(1 - (now - t.sai) / SOME, 0, 1), q8 = (enc * 8) | 0; if (enc < 1 && enc > 0 && !this.levadas.has(t)) { this.levadas.add(t); this.tira?.(this.ter.props[t.p]); } // `enc`: a que uma obra tirou encolhe até sumir
      if (t.st === 2 && t.char < 1 && t.sai === undefined) this.desfeitas.add(t); const some = this.desfeitas.has(t); if (t.st === 2 && t.t === "bush" && !some && t.sai === undefined && !this.paus.has(t)) this.paus.set(t, this.ter.at(t.x, t.z));
      const k = t.st === 1 ? clamp((now - t.at) / 1.5, 0, 1) : 0, y = this.ter.at(t.x, t.z) - 0.1, L = t.t === "palm" ? 4.2 : 3.4, tip = this.ter.at(t.x + Math.sin(t.dir) * L, t.z + Math.cos(t.dir) * L), lie = Math.PI / 2 - Math.atan2(tip - y, L) - 0.06, a = k < 1 ? lie * k * k * k : lie - 0, f = t.st * 1000 + (some ? 5000 : 0) + Math.floor(k * 10) * 20 + (t.char >= 0.97 ? 10 : Math.floor(t.char * 10)) + (8 - q8) * 1e5; if (this.forma.get(t) !== f) { this.forma.set(t, f); sumiu = true; } // cai devagar no começo e bate no chão
      q.setFromAxisAngle(up, this.ter.props[t.p].r); if (t.st === 1) q.premultiply(r.setFromAxisAngle(ax.set(Math.cos(t.dir), 0, -Math.sin(t.dir)), a)); const base = t.st === 1 ? t.cut * (1 - k * k) + 0.28 * k * k : 0;
      for (const e of this.slot.get(t.p) ?? []) {
        const left = e.leaf ? (t.char >= 0.86 ? 0 : 1 - 0.28 * smooth(0.4, 0.8, t.char)) : 1, size = t.sai !== undefined ? (some ? 0 : t.s * left * enc * (t.t === "bush" && t.char >= 1 ? 0.8 : 1)) : t.st === 2 ? (t.t === "bush" && !some && !e.leaf ? t.s * 0.8 : 0) /* da moita queimada ficam os paus */ : t.s * left; e.im.setMatrixAt(e.i, m.compose(v.set(t.x, y + base - (1 - enc) * 0.4, t.z), q, s.set(size, size, size))); if (e.leaf && left < 1 && left) { e.im.getMatrixAt(e.i, m); m.elements[13] += (1 - left) * 4 * t.s * Math.cos(a); m.elements[12] += (1 - left) * 4 * t.s * Math.sin(a) * Math.sin(t.dir); m.elements[14] += (1 - left) * 4 * t.s * Math.sin(a) * Math.cos(t.dir); e.im.setMatrixAt(e.i, m); } // a copa encolhe em volta do próprio centro
        const at = this.quente.get(t), brasa = at === undefined || at < 0 ? 0 : clamp(t.char * 1.6, 0, 1) * (1 - (now - at) / 70); if (t.char > 0) c.setRGB(t.char, Math.max(0, brasa), -1); else c.setRGB(1, 1, 1); e.im.setColorAt(e.i, c); e.im.instanceMatrix.needsUpdate = true; e.im.instanceColor!.needsUpdate = true;
      }
      if (t.st && (t.sai === undefined ? t.st === 1 && this.stumps.size < 600 : this.stumps.has(t.p))) { let i = this.stumps.get(t.p); if (i === undefined) { i = this.stumps.size; this.stumps.set(t.p, i); this.stump.count = i + 1; } this.stump.setMatrixAt(i, m.compose(v.set(t.x, y, t.z), q.identity(), s.set(t.s * enc, (t.cut + 0.1) * enc, t.s * enc))); const b = Math.max(0.08, 1 - t.char * 1.2); this.stump.setColorAt(i, c.setRGB(b, b, b)); this.stump.instanceMatrix.needsUpdate = true; this.stump.instanceColor!.needsUpdate = true; }
      if ((k >= 1 || (t.st !== 1 && !t.fire)) && (enc <= 0 || t.sai === undefined)) { this.falling.delete(t); if (this.quente.get(t) === -1) this.quente.delete(t); }
    }
    return sumiu;
  }
}
