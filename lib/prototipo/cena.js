// Luz, materiais e câmera do estudo.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
/** Trama do tecido, poro da pele e grão do couro, calculados na posição de repouso: não escorregam quando o corpo dobra. */
function grain(m, scale, bump, tint, weave = 0) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 rest; varying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = rest;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vRest; float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float hgt(vec3 p){return nn(p*${scale.toFixed(1)})*.6+nn(p*${(scale * 0.31).toFixed(1)});}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\ndiffuseColor.rgb *= 1. + ${tint.toFixed(3)}*(nn(vRest*24.)+nn(vRest*70.)-1.);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ float h0=hgt(vRest); float fd=1.-smoothstep(.25,.9,length(fwidth(vRest))*${(scale*0.6).toFixed(1)}); vec2 dH=vec2(dFdx(h0),dFdy(h0))*${bump.toFixed(5)}*fd; vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1); vec3 g=sign(dt)*(dH.x*r1+dH.y*r2); normal=normalize(abs(dt)*normal-g); }`);
  }; return m;
}
const S = (o) => new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }), D = THREE.DoubleSide;
export const materials = () => ({
  cloth: grain(S({ roughness: 0.92, sheen: 0.15, sheenRoughness: 0.6, sheenColor: 0x8a8a90 }), 900, 0.00028, 0.22, 2600), cloth2: grain(S({ roughness: 0.92, side: D }), 900, 0.00028, 0.22, 2600), wool: grain(S({ side: D, roughness: 1, sheen: 0.5, sheenColor: 0x9a9484 }), 420, 0.0016, 0.3),
  skin: grain(S({ roughness: 0.56, sheen: 0.25, sheenColor: 0xb0563a, sheenRoughness: 0.5 }), 1300, 0.000012, 0.06), hair: grain(S({ roughness: 0.62, sheen: 0.3, sheenColor: 0x6a5a4a, sheenRoughness: 0.4 }), 900, 0.0004, 0.3), eye: S({ roughness: 0.12 }),
  leather: grain(S({ roughness: 0.5 }), 520, 0.0005, 0.25), leather2: grain(S({ roughness: 0.62, side: D }), 520, 0.0005, 0.25), boot: grain(S({ roughness: 0.5 }), 420, 0.0005, 0.2), patent: S({ roughness: 0.2, clearcoat: 0.7, side: D }),
  metal: S({ roughness: 0.36, metalness: 0.85 }), metal2: S({ roughness: 0.5, metalness: 0.6, side: D }), brass: S({ roughness: 0.3, metalness: 0.9 }), brass2: S({ roughness: 0.28, metalness: 0.9, side: D }), wood: grain(S({ roughness: 0.5, clearcoat: 0.15 }), 260, 0.0004, 0.35), cord: S({ roughness: 0.85 }),
});
export function studio(canvas, w, h) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(w, h, false); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.98;
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(R); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight(0xfff0dc, 3.6); key.position.set(-1.9, 4.6, 2.7); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.006; key.shadow.radius = 5; Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 2, bottom: -1.6, near: 0.5, far: 12 }); key.target.position.set(0, 0.9, 0);
  const rim = new THREE.DirectionalLight(0xbcd4ff, 1.7); rim.position.set(3, 2.6, -3.2); const fill = new THREE.DirectionalLight(0xffe2c4, 0.5); fill.position.set(3, 1, 3); s.add(key, key.target, rim, fill);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.38 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; s.add(fl);
  const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 40); return { R, s, cam, key, fl, M: materials() };
}
