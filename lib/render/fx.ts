import * as THREE from "three";
import type { Sim } from "../sim/sim";
import type { Battalion } from "../sim/types";

/** Fumaça de pólvora negra, clarões e terra: um só lote de sprites animado na GPU. */
export class Particles {
  mesh: THREE.Mesh; private geo: THREE.InstancedBufferGeometry; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private v: THREE.InstancedBufferAttribute; private i = 0; private N: number; private lo: number; private hi = 0; u: Record<string, THREE.IUniform>;
  constructor(noise: THREE.Texture, N = 5200) {
    this.N = N; this.lo = N;
    const g = (this.geo = new THREE.InstancedBufferGeometry()), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv); g.instanceCount = N;
    const mk = () => { const x = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); x.setUsage(THREE.DynamicDrawUsage); return x; };
    this.a = mk(); this.b = mk(); this.v = mk(); for (let k = 0; k < N; k++) this.b.setXYZW(k, -999, 1, 1, 0);
    g.setAttribute("pA", this.a); g.setAttribute("pB", this.b); g.setAttribute("pV", this.v);
    this.u = { uL: { value: 1 }, uT: { value: 0 }, uN: { value: noise } };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: /* glsl */ `attribute vec4 pA,pB,pV; uniform float uT; varying vec2 vU; varying vec4 vC; varying float vK; varying float vS;
        void main(){ float age=uT-pB.x, k=age/pB.y; vK=pV.w; vU=uv; vS=pA.w;
          if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec3 p=pA.xyz; float s=pB.z, al=1.;
          if(vK<.5||(vK>4.5&&vK<5.5)){ bool du=vK>1.; p+=pV.xyz*(1.-exp(-age*2.2)); p.x-=age*.75; p.y+=age*.22; s*=.5+1.9*sqrt(k)+k*1.6; al=.62*smoothstep(0.,.02,k)*pow(1.-k,1.6); vC=vec4(du?vec3(.50,.39,.26):mix(vec3(.93,.91,.86),vec3(.74,.75,.75),k),al); vK=0.; }
          else if(vK<1.5){ vC=vec4(3.2,1.9,.7,1.-k); s*=1.+k*.6; }
          else if(vK>6.5&&vK<7.5){ p+=pV.xyz*age; p.x-=age*age*.5; s*=(.55+.6*k)*(1.-k*.55); vC=vec4(mix(vec3(2.6,.95,.13),vec3(1.1,.13,.015),smoothstep(0.,.75,k)),(1.-k)*smoothstep(0.,.12,k)*.8); vK=9.; }
          else if(vK>7.5&&vK<8.5){ p+=pV.xyz*(1.-exp(-age*.7))*1.4; p.x-=age*1.1; p.y+=age*.75; s*=.45+2.6*k; vC=vec4(mix(vec3(.055,.05,.047),vec3(.3,.3,.3),k),.6*smoothstep(0.,.08,k)*pow(1.-k,1.5)); vK=0.; }
          else { p+=pV.xyz*age; p.y-=4.9*age*age; vC=vec4(vK<2.5?vec3(.24,.17,.1):vK<3.5?vec3(.34,.015,.01):vK<4.5?vec3(.8,.88,.9):vec3(.62,.45,.26),(1.-k*k)*.95); }
          vec4 mv=viewMatrix*vec4(p,1.); float r=pA.w*6.28+age*.12; vec2 c=vK>8.5?vec2(position.x*.72*(1.3-.9*uv.y)+sin(age*9.+pA.w*20.)*.1*uv.y,position.y*1.7+.35):mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy; mv.xy+=c*s; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `uniform sampler2D uN; uniform float uL; varying vec2 vU; varying vec4 vC; varying float vK; varying float vS;
        void main(){ vec2 q=vU-.5; float d=length(q)*2.; float n=texture2D(uN,q*.42+vS*7.).r*.65+texture2D(uN,q*1.1+vS*3.).g*.35;
          float a=vK>8.5? smoothstep(1.,.1,d+(n-.5)*1.5)*smoothstep(1.,.75,d) : vK<.5? smoothstep(1.,.15,d+(n-.5)*1.1)*smoothstep(1.,.8,d) : smoothstep(1.,.2,d+(n-.5)*.7);
          gl_FragColor=vec4(vC.rgb*(vK<.5?(.72+.5*n)*uL:vK>1.5&&vK<8.5?uL:1.),vC.a*a); if(gl_FragColor.a<.004) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  add(t: number, kind: number, x: number, y: number, z: number, size: number, life: number, vx = 0, vy = 0, vz = 0) {
    const k = (this.i = (this.i + 1) % this.N); this.a.setXYZW(k, x, y, z, Math.random()); this.b.setXYZW(k, t, life, size, 0); this.v.setXYZW(k, vx, vy, vz, kind); this.lo = Math.min(this.lo, k); this.hi = Math.max(this.hi, k);
  }
  flush(t: number) {
    this.u.uT.value = t; if (this.hi < this.lo) return;
    for (const a of [this.a, this.b, this.v]) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = this.N; this.hi = 0;
  }
}

/** Pontos rentes ao chão: seleção, rota, vagas da formação, limites dos objetivos. */
export class Marks {
  im: THREE.InstancedMesh; n = 0; private m = new THREE.Matrix4(); private c = new THREE.Color();
  constructor() {
    const g = new THREE.CircleGeometry(1, 14); g.rotateX(-Math.PI / 2);
    this.im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthTest: true, depthWrite: false, toneMapped: false }), 5000); this.im.frustumCulled = false; this.im.renderOrder = 3; this.im.setColorAt(0, this.c);
  }
  begin() { this.n = 0; }
  dot(x: number, y: number, z: number, r: number, color: number) { if (this.n >= 5000) return; this.m.makeScale(r, 1, r).setPosition(x, y + 0.14, z); this.im.setMatrixAt(this.n, this.m); this.im.setColorAt(this.n++, this.c.set(color)); }
  end() { this.im.count = this.n; this.im.instanceMatrix.needsUpdate = true; this.im.instanceColor!.needsUpdate = true; }
}

function flagTexture(side: number) {
  const c = document.createElement("canvas"); c.width = 300; c.height = 210; const g = c.getContext("2d")!;
  if (side === 0) {
    g.fillStyle = "#1f6b35"; g.fillRect(0, 0, 300, 210); g.fillStyle = "#e3b92e"; g.beginPath(); g.moveTo(150, 10); g.lineTo(290, 105); g.lineTo(150, 200); g.lineTo(10, 105); g.fill();
    g.fillStyle = "#2b6b3c"; g.beginPath(); g.moveTo(115, 70); g.lineTo(185, 70); g.lineTo(185, 120); g.quadraticCurveTo(180, 150, 150, 160); g.quadraticCurveTo(120, 150, 115, 120); g.fill();
    g.strokeStyle = "#24508f"; g.lineWidth = 7; g.beginPath(); g.arc(150, 110, 24, 0, 7); g.stroke(); g.strokeStyle = "#e8e2cf"; g.lineWidth = 2; g.stroke(); g.strokeStyle = "#e3b92e"; g.lineWidth = 4; g.beginPath(); g.moveTo(150, 92); g.lineTo(150, 128); g.moveTo(132, 110); g.lineTo(168, 110); g.stroke();
    g.fillStyle = "#b8892b"; g.beginPath(); g.moveTo(128, 70); g.lineTo(122, 50); g.lineTo(138, 58); g.lineTo(150, 44); g.lineTo(162, 58); g.lineTo(178, 50); g.lineTo(172, 70); g.fill(); g.fillStyle = "#a5281e"; g.fillRect(130, 63, 40, 6);
  } else {
    g.fillStyle = "#b22a20"; g.fillRect(0, 0, 300, 70); g.fillStyle = "#e9e3d2"; g.fillRect(0, 70, 300, 70); g.fillStyle = "#274a8c"; g.fillRect(0, 140, 300, 70);
    g.strokeStyle = "#3d6b35"; g.lineWidth = 5; g.beginPath(); g.arc(150, 105, 26, -1, 4.2); g.stroke(); g.fillStyle = "#d8ac2c"; g.beginPath(); g.arc(150, 105, 8, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class Flags {
  group = new THREE.Group(); private it: { b: Battalion; g: THREE.Group }[] = []; private u = { value: 0 }; private sim: Sim;
  constructor(sim: Sim) {
    this.sim = sim; const pole = new THREE.CylinderGeometry(0.025, 0.03, 3.4, 5).translate(0, 1.7, 0), pm = new THREE.MeshStandardMaterial({ color: 0x5b4630 }), cloth = new THREE.PlaneGeometry(1.75, 1.2, 14, 6).translate(0.9, 2.75, 0);
    const mats = [0, 1].map((s) => {
      const m = new THREE.MeshStandardMaterial({ map: flagTexture(s), side: THREE.DoubleSide, roughness: 0.8 });
      m.onBeforeCompile = (h) => { h.uniforms.uT = this.u; h.vertexShader = h.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat q=position.x; transformed.z+=sin(q*4.2-uT*5.5)*.13*q; transformed.y+=-q*q*.09+sin(q*3.-uT*4.)*.03*q;"); };
      return m;
    });
    for (const b of sim.bats) { if (b.eng || b.band) continue; const g = new THREE.Group(), p = new THREE.Mesh(pole, pm), c = new THREE.Mesh(cloth, mats[b.side]); p.castShadow = c.castShadow = true; g.add(p, c); g.rotation.y = Math.PI + 0.25; this.group.add(g); this.it.push({ b, g }); }
  }
  update(t: number, alpha: number, vis: Float32Array) {
    this.u.value = t;
    for (const { b, g } of this.it) {
      const all = b.co.flatMap((c) => c.men), s = all.find((m) => m.rank === 2 && m.st === "ok") ?? all.find((m) => m.st === "ok"); // a bandeira passa de mão em mão
      g.visible = !!s && vis[s.id] > 0.3; if (!s) continue;
      const x = s.px + (s.x - s.px) * alpha, z = s.pz + (s.z - s.pz) * alpha; g.position.set(x + Math.cos(s.face) * 0.2, this.sim.ter.at(x, z) + (s.up ? 1.15 : s.pose ? 0 : 0.35), z - Math.sin(s.face) * 0.2);
    }
  }
}
