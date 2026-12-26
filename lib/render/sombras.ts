// Sombra em dois mapas. O de perto segue a câmera e é refeito sempre; o de longe cobre o campo inteiro, só com o que não anda, e é refeito quando o sol gira ou o campo muda.
// Este arquivo também troca o trecho de luz do Three.js: borda que alarga com a distância e luzes apagadas que não custam conta.
import * as THREE from "three";
import { D, W } from "../sim/terrain";
import { REFLEXO } from "./agua";
import type { Gfx } from "./detail";
import { FUMO_GLSL } from "./sombra-fumaca";

/** Camada do que não anda: só ela entra no mapa de longe. */
export const FIXO = 5;
/** Lado do mapa de perto e do de longe, em cada nível. */
export const MAPAS: Record<Gfx, [number, number]> = { baixo: [2048, 1024], medio: [3072, 2048], alto: [4096, 2048] };
const NEAR = 10, FAR = 900, CAMPO = 330;

{
  const K = THREE.ShaderChunk as unknown as Record<string, string>;
  if (!K.shadowmap_pars_fragment.includes("sombraDoCampo")) {
    let F = K.lights_fragment_begin;
    // luz que não chega ao ponto não entra na conta
    F = F.replace(/RE_Direct\( directLight,[^;]*;/g, (s) => `if( directLight.visible ) { ${s} }`);
    // com duas luzes de sombra (só na batalha): a primeira existe apenas para guardar o mapa de longe, e a segunda é o sol
    F = F.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/, (s) => `
		#if NUM_DIR_LIGHT_SHADOWS == 2
			#if UNROLLED_LOOP_INDEX == 0
				directLight.visible = false; directLight.color = vec3( 0.0 );
			#else
				if( receiveShadow ) directLight.color *= sombraDoCampo();
			#endif
		#else
			${s}
		#endif`);
    K.lights_fragment_begin = F;
    const P = K.shadowmap_pars_fragment, fim = P.lastIndexOf("#endif");
    K.shadowmap_pars_fragment = P.slice(0, fim) + /* glsl */ `
	#if NUM_DIR_LIGHT_SHADOWS == 2 && defined( SHADOWMAP_TYPE_PCF )
	${FUMO_GLSL}
	float sombraMacia( sampler2DShadow m, vec2 tam, float bias, float tpm, vec4 c ) {
		c.z += bias; if( any( lessThan( c.xy, vec2( 0. ) ) ) || any( greaterThan( c.xy, vec2( 1. ) ) ) || c.z > 1. ) return 1.;
		float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, k = tpm / tam.x; const float M = 1. / ${(FAR - NEAR).toFixed(1)};
		float r0 = max( 1.2 / tam.x, .16 * k ); vec2 v1 = vogelDiskSample( 1, 4, phi ) * r0, v2 = vogelDiskSample( 2, 4, phi ) * r0;
		float s = textureLod( m, vec3( c.xy + vogelDiskSample( 0, 4, phi ) * r0, c.z ), 0. ) + textureLod( m, vec3( c.xy + v1, c.z ), 0. ) + textureLod( m, vec3( c.xy + v2, c.z ), 0. ) + textureLod( m, vec3( c.xy + vogelDiskSample( 3, 4, phi ) * r0, c.z ), 0. );
		if( s > 3.999 ) return 1.;
		// o mapa só responde a comparações: quem tapa a luz está a mais de 1,2 m? de 5? de 14?
		float dist = .35 + ( 1. - textureLod( m, vec3( c.xy, c.z - 1.2 * M ), 0. ) ) * 1.6 + ( 1. - textureLod( m, vec3( c.xy + v1, c.z - 5. * M ), 0. ) ) * 6. + ( 1. - textureLod( m, vec3( c.xy + v2, c.z - 14. * M ), 0. ) ) * 11.;
		float R = clamp( dist * .0093 * k, 1. / tam.x, .5 * k );
		s = 0.; for( int i = 0; i < 9; i ++ ) s += textureLod( m, vec3( c.xy + vogelDiskSample( i, 9, phi ) * R, c.z ), 0. );
		return s / 9.;
	}
	// raio negativo: borda variável, em pontos do mapa por metro
	float sombraDoCampo() {
		vec2 q = abs( vDirectionalShadowCoord[ 1 ].xy - .5 ) * 2.; float b = smoothstep( .86, .98, max( q.x, q.y ) ), s = 1.;
		if( b < 1. ) { DirectionalLightShadow L = directionalLightShadows[ 1 ]; s = L.shadowRadius < 0. ? sombraMacia( directionalShadowMap[ 1 ], L.shadowMapSize, L.shadowBias, - L.shadowRadius, vDirectionalShadowCoord[ 1 ] ) : getShadow( directionalShadowMap[ 1 ], L.shadowMapSize, 1., L.shadowBias, L.shadowRadius, vDirectionalShadowCoord[ 1 ] ); }
		if( b > 0. ) { DirectionalLightShadow L = directionalLightShadows[ 0 ]; s = mix( s, getShadow( directionalShadowMap[ 0 ], L.shadowMapSize, 1., L.shadowBias, L.shadowRadius, vDirectionalShadowCoord[ 0 ] ), b ); }
		return s * luzPelaFumaca( vDirectionalShadowCoord[ 0 ].xy );
	}
	#endif
` + P.slice(fim);
  }
}

export class Sombras {
  private longe = new THREE.DirectionalLight(0xffffff, 0); private feito = new THREE.Vector3(); private suja = true; private aos = false; private desde = 9; private par = 0; private baixo = true; private antes = [0, 0, 0]; /** Quantas vezes o mapa de longe foi refeito. */ refeitos = 0;
  private sol: THREE.DirectionalLight; private fixos: THREE.Object3D[] = [];
  constructor(scene: THREE.Scene, sol: THREE.DirectionalLight) {
    this.sol = sol; const l = this.longe, s = l.shadow, p = sol.shadow;
    l.castShadow = true; s.autoUpdate = false; s.bias = -0.0006; s.radius = 1.5; Object.assign(s.camera, { near: NEAR, far: 1100, left: -CAMPO, bottom: -CAMPO, right: CAMPO, top: CAMPO }); s.camera.layers.set(FIXO); l.layers.enable(REFLEXO);
    sol.castShadow = true; p.normalBias = 0.06; p.camera.near = NEAR; p.camera.far = FAR;
    scene.add(l, l.target, sol, sol.target); // nesta ordem: folhas e capim leem a última luz calculada, que tem de ser o sol
  }
  /** Câmera do mapa do campo inteiro. */
  get olho() { return this.longe.shadow.camera; }
  /** Grupos parados, refeitos por outros arquivos ao longo da batalha; a flora cuida das próprias malhas. */
  fixa(...g: THREE.Object3D[]) { this.fixos.push(...g); }
  /** Algo parado mudou: árvore caiu, peça ficou pronta. `aos`: mudança que não para, como a terra sendo cavada; essa se junta e sai a cada 2 s. */
  mudou(aos = false) { if (aos) this.aos = true; else this.suja = true; }
  nivel(g: Gfx) {
    const [a, b] = MAPAS[g]; this.baixo = g === "baixo";
    for (const [l, n] of [[this.sol, a], [this.longe, b]] as const) { l.shadow.mapSize.setScalar(n); l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.needsUpdate = true; }
    this.longe.shadow.normalBias = g === "baixo" ? 0.45 : 0.25; this.sol.shadow.camera.right = 0; this.suja = true; this.desde = 9;
  }
  /** Um material de sombra para cada tipo de malha: com um só para todas, o three procura o programa de novo a cada troca. */
  private moldes = [0, 1, 2].map(() => new THREE.MeshDepthMaterial()); private vez = 0;
  private reparte(cena: THREE.Object3D) { cena.traverse((o) => { const m = o as THREE.InstancedMesh, q = m.material as THREE.Material & { map?: unknown; alphaMap?: unknown }; if (m.isMesh && m.castShadow && !m.customDepthMaterial && !Array.isArray(q) && !(q.alphaTest > 0)) m.customDepthMaterial = this.moldes[m.isInstancedMesh ? (m.instanceColor ? 2 : 1) : 0]; }); }
  /** `x`, `z`: ponto olhado; `yaw`: rumo da câmera; `dir`: de onde vem a luz. */
  update(dt: number, x: number, z: number, dist: number, yaw: number, dir: THREE.Vector3) {
    if ((this.vez = (this.vez + 1) % 30) === 1) this.reparte(this.sol.parent!); const p = this.sol.shadow, sc = p.camera, R = Math.min(270, Math.max(45, dist * 0.95)), ahead = Math.max(0, R - dist) * 0.8, q = ((R * 2) / p.mapSize.x) * 8; // de perto, a caixa avança para o lado que a câmera olha
    const fx = Math.round((x - Math.sin(yaw) * ahead) / q) * q, fz = Math.round((z - Math.cos(yaw) * ahead) / q) * q;
    this.sol.target.position.set(fx, 0, fz); this.sol.position.set(fx, 0, fz).addScaledVector(dir, 420); if (Math.abs(sc.right - R) > R * 0.04) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.updateProjectionMatrix(); }
    const m = (sc.right * 2) / p.mapSize.x; p.radius = this.baixo ? 1 : -1 / m; p.bias = -(0.14 + 2 * m) / (FAR - NEAR);
    // no nível baixo, com a câmera parada, basta refazer em quadros alternados
    const a = this.antes, parada = a[0] === fx && a[1] === fz && a[2] === sc.right; a[0] = fx; a[1] = fz; a[2] = sc.right; p.autoUpdate = !this.baixo; if (this.baixo && (!parada || (this.par ^= 1) === 1)) p.needsUpdate = true;
    this.desde += dt; const ja = this.suja || this.feito.dot(dir) < 0.99998; /* 0,36 grau */ if (this.desde < (ja ? 0.5 : 2) || !(ja || this.aos)) return;
    this.desde = 0; this.suja = this.aos = false; this.feito.copy(dir); this.refeitos++; for (const g of this.fixos) g.traverse((o) => o.layers.enable(FIXO));
    const l = this.longe; l.target.position.set(W / 2, 0, D / 2); l.position.copy(l.target.position).addScaledVector(dir, 520); l.shadow.needsUpdate = true;
  }
}
