import * as THREE from "three";
import type { Sim } from "../sim/sim";
import type { Battalion } from "../sim/types";
import { mancha } from "./sombra-fumaca";

/** Fumaça de pólvora negra, clarões e terra: um só lote de sprites animado na GPU. */
export class Particles {
  mesh: THREE.Mesh; /** As nuvens deste lote no mapa de sombra, e até quando há alguma viva. */ mancha: THREE.Mesh; ate = -1; private geo: THREE.InstancedBufferGeometry; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private v: THREE.InstancedBufferAttribute; private i = 0; private N: number; private lo: number; private hi = 0; u: Record<string, THREE.IUniform>;
  constructor(noise: THREE.Texture, N = 5200) {
    this.N = N; this.lo = N;
    const g = (this.geo = new THREE.InstancedBufferGeometry()), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv); g.instanceCount = N;
    const mk = () => { const x = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); x.setUsage(THREE.DynamicDrawUsage); return x; };
    this.a = mk(); this.b = mk(); this.v = mk(); for (let k = 0; k < N; k++) this.b.setXYZW(k, -999, 1, 1, 0);
    g.setAttribute("pA", this.a); g.setAttribute("pB", this.b); g.setAttribute("pV", this.v);
    this.u = { uGlow: { value: 0 }, uL: { value: 1 }, uT: { value: 0 }, uN: { value: noise }, uHi: { value: 0 }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.5, 0.5, 0.5) }, uProf: { value: null }, uPlanos: { value: new THREE.Vector2(0, 1) } };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // tipos: 0 fumaça de pólvora, 1 clarão, 2 terra, 3 sangue, 4 água, 5 poeira, 6 lascas, 7 chama, 8 fumaça escura de estouro (a de incêndio está em fumaca.ts), 10 brasa, 11 cinza, 12 folha, 13 coluna de terra, 14 coluna d'água
      vertexShader: /* glsl */ `attribute vec4 pA,pB,pV; uniform float uT; varying vec2 vU; varying vec4 vC; varying float vK; varying float vS; varying float vA; varying float vR; varying float vZ;
        void main(){ float age=uT-pB.x, k=age/pB.y; vK=pV.w; vU=uv; vS=pA.w; vA=k;
          if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec3 p=pA.xyz; float s=pB.z, near=1.;
          if(vK<.5||(vK>4.5&&vK<5.5)){ bool du=vK>1.; p+=pV.xyz*(1.-exp(-age*2.2)); p.x-=age*.75; p.y+=age*.22; s*=.5+1.9*sqrt(k)+k*1.6; vC=vec4(du?vec3(.50,.39,.26):mix(vec3(.93,.91,.86),vec3(.74,.75,.75),k),(du?.62:.56)*smoothstep(0.,.02,k)*pow(1.-k,1.6)); vK=0.; }
          else if(vK<1.5){ vC=vec4(3.2,1.9,.7,1.-k); s*=1.+k*.6; near=0.; }
          else if(vK>6.5&&vK<7.5){ p+=pV.xyz*age; p.x-=age*age*.5; s*=(.55+.6*k)*(1.-k*.55); vC=vec4(1.,1.,1.,(1.-k)*smoothstep(0.,.12,k)); vK=9.; }
          else if(vK>7.5&&vK<8.5){ p+=pV.xyz*(1.-exp(-age*.7))*1.4; p.x-=age*1.1; p.y+=age*.75; s*=.45+2.6*k; vC=vec4(mix(vec3(.1,.09,.08),vec3(.3,.29,.28),k),.6*smoothstep(0.,.08,k)*pow(1.-k,1.5)); vK=.25; }
          else if(vK>9.5&&vK<10.5){ p+=pV.xyz*age+vec3(sin(age*3.1+pA.w*20.),0.,cos(age*2.3+pA.w*13.))*.35*age; p.x-=age*.6; p.y+=age*.5; float f=.55+.45*sin(age*31.+pA.w*40.); vC=vec4(mix(vec3(5.,2.2,.5),vec3(1.6,.25,.04),k),(1.-k)*f); near=0.; }
          else if(vK>12.5){ p+=pV.xyz*(1.-exp(-age*1.1))/1.1; p.y-=3.4*age*age; s*=.35+1.9*sqrt(k); vC=vec4(vK<13.5?mix(vec3(.15,.1,.06),vec3(.36,.27,.18),k):vec3(.86,.93,.95),(vK<13.5?.95:.7)*pow(1.-k,1.3)); vK=.05; }
          else if(vK>10.5){ p+=pV.xyz*(1.-exp(-age*1.4))/1.4+vec3(sin(age*2.3+pA.w*20.),0.,cos(age*1.9+pA.w*13.))*.3; if(vK<11.5){ p.y+=age*.55; p.x-=age*.9; vC=vec4(mix(vec3(.05),vec3(.42),pA.w),1.-k); } else { p.y-=age*1.05; p.x-=age*.45; vC=vec4(mix(vec3(.13,.17,.04),vec3(.34,.28,.08),pA.w),smoothstep(1.,.9,k)); } near=0.; }
          else { p+=pV.xyz*age; p.y-=4.9*age*age; vC=vec4(vK<2.5?vec3(.24,.17,.1):vK<3.5?vec3(.34,.015,.01):vK<4.5?vec3(.8,.88,.9):vec3(.62,.45,.26),(1.-k*k)*.95); near=0.; }
          vec4 mv=viewMatrix*vec4(p,1.); vZ=mv.z;
          #ifdef SOMBRA
          if(near<.5||vK>.5||vC.a<.02||s<.5){ gl_Position=vec4(2.,2.,2.,1.); return; } mv.xy+=position.xy*s; gl_Position=projectionMatrix*mv; return; // só fumaça e poeira tapam o sol
          #endif
          float r=pA.w*6.28+age*.12; vR=r;
          // a câmera dentro da nuvem: a fumaça some antes de encher a tela
          if(near>.5) vC.a*=smoothstep(s*.22+.2, s*1.05+1.4, -mv.z);
          vec2 c=vK>8.5&&vK<9.5?vec2(position.x*.8+sin(age*9.+pA.w*20.)*.12*uv.y,position.y*1.7+.35):mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy; if(pV.w>10.5&&pV.w<12.5) c=mat2(cos(r),-sin(r),sin(r),cos(r))*(position.xy*vec2(1.,.5*abs(sin(age*5.+pA.w*30.))+.08)); mv.xy+=c*s; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `uniform sampler2D uN; uniform float uL, uT, uHi, uGlow; uniform vec3 uSunV, uSunC, uAmb; varying vec2 vU; varying vec4 vC; varying float vK; varying float vS; varying float vA; varying float vR; varying float vZ; uniform sampler2D uProf; uniform vec2 uPlanos;
        void main(){ vec2 q=vU-.5; float d=length(q)*2., tapa=1.; vec4 o;
          if(vK<.5){
            // fumaça: nuvem que se revolve, iluminada pelo sol do lado de fora e escura no miolo
            vec2 w=vec2(vA*.11,-vA*.07); float n=texture2D(uN,q*.42+vS*7.+w).r*.55+texture2D(uN,q*1.1+vS*3.-w*1.7).g*.3;
            n+=uHi>1.5? texture2D(uN,q*2.7+vS*5.+w*2.6).b*.15 : .075;
            float a=smoothstep(1.,.15,d+(n-.5)*(uHi>1.5?1.45:1.15))*smoothstep(1.,.8,d);
            vec2 qv=mat2(cos(vR),-sin(vR),sin(vR),cos(vR))*q; vec3 nv=normalize(vec3(qv*2.4+(n-.5)*.9,sqrt(max(.08,1.-d*d))));
            float lit=max(dot(nv,uSunV),0.), thick=(1.-d)*(.55+.45*n), rim=pow(1.-clamp(nv.z,0.,1.),2.)*max(dot(normalize(qv+1e-4),uSunV.xy),0.);
            vec3 L=uAmb*(.75+.25*n)+uSunC*(.25+.75*lit)*(1.-.45*thick)+uSunC*rim*.35*(1.-vA);
            if(uPlanos.x>0.) a*=smoothstep(0.,.9,vZ+uPlanos.x*uPlanos.y/(uPlanos.y-(uPlanos.y-uPlanos.x)*texelFetch(uProf,ivec2(gl_FragCoord.xy),0).x)); // some macia onde encosta em alguma coisa
            o=vec4(vC.rgb*L,vC.a*a); if(vK>.1) o.rgb+=vec3(.55,.17,.035)*uGlow*exp(-vA*6.)*(.4+.6*q.y+.5); if(vK>.1) o.rgb+=vec3(.6,.15,.02)*exp(-vA*13.)*.5; // à noite, o fogo acende a fumaça por baixo
          } else if(vK>8.5&&vK<9.5){
            // chama: o ar quente entorta a língua, o ruído sobe por ela e a rasga; a cor vem do calor
            float y=vU.y, lado=vS>.5?1.:-1.; vec2 u=vec2(q.x*lado,y);
            float g1=texture2D(uN,vec2(u.x*.35+vS*3.,y*.32-uT*.85)).r-.5, g2=texture2D(uN,vec2(u.x*.9+vS*5.,y*.7-uT*1.5)).g-.5; u.x+=(g1*.75+g2*.28)*y*1.25;
            float n=texture2D(uN,vec2(u.x*1.5+vS*7.,y*.62-uT*1.9)).b*.6+texture2D(uN,vec2(u.x*3.1+vS*2.,y*1.25-uT*3.1)).r*.4; if(uHi>1.5) n=n*.8+texture2D(uN,vec2(u.x*6.3+vS*9.,y*2.6-uT*4.6)).g*.2; n=clamp((n-.5)*2.2+.5,0.,1.);
            float larg=.44*pow(1.-y,.75)*smoothstep(-.06,.16,y)+.012, miolo=1.-abs(u.x)/larg;
            float heat=clamp(miolo*(1.25-.35*y)+(n-.62)*(.7+1.9*y)-y*.12,0.,1.)*smoothstep(1.,.8,y)*smoothstep(0.,.13,y-u.x*u.x*.35)*smoothstep(.5,.42,abs(q.x)); heat*=min(1.,vC.a*1.5);
            vec3 col=mix(vec3(.75,.07,.008),vec3(2.1,.5,.05),smoothstep(.04,.4,heat)); col=mix(col,vec3(2.7,1.05,.17),smoothstep(.4,.85,heat)); col=mix(col,uHi>1.5?vec3(3.5,2.1,.65):vec3(2.9,1.8,.6),smoothstep(.85,1.,heat));
            o=vec4(col,smoothstep(.01,.3,heat)*.85); tapa=.5; // metade luz somada, metade cobertura: onde as chamas se cruzam, clareia
          } else if(vK>9.5){ o=vK>10.5?vec4(vC.rgb*(uAmb+uSunC*.6),vC.a*smoothstep(1.,.75,d)):vec4(vC.rgb,vC.a*smoothstep(1.,.15,d)); }
          else { float n=texture2D(uN,q*.42+vS*7.).r*.65+texture2D(uN,q*1.1+vS*3.).g*.35; o=vec4(vC.rgb*(vK>1.5?uL:1.),vC.a*smoothstep(1.,.2,d+(n-.5)*.7)); }
          gl_FragColor=o; if(gl_FragColor.a<.004) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb*=gl_FragColor.a; gl_FragColor.a*=tapa;
        }`,
    });
    this.mancha = mancha(m, g, "varying vec2 vU; varying vec4 vC; void main(){ float d=length(vU-.5)*2.; gl_FragColor=vec4(vec3(vC.a*.5*(1.-smoothstep(.1,1.,d))),1.); }");
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  add(t: number, kind: number, x: number, y: number, z: number, size: number, life: number, vx = 0, vy = 0, vz = 0) {
    if (kind === 0 || kind === 5 || kind === 8 || kind > 12.5) this.ate = Math.max(this.ate, t + life); const k = (this.i = (this.i + 1) % this.N); this.a.setXYZW(k, x, y, z, Math.random()); this.b.setXYZW(k, t, life, size, 0); this.v.setXYZW(k, vx, vy, vz, kind); this.lo = Math.min(this.lo, k); this.hi = Math.max(this.hi, k);
  }
  flush(t: number) {
    this.u.uT.value = t; if (this.hi < this.lo) return;
    for (const a of [this.a, this.b, this.v]) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = this.N; this.hi = 0;
  }
}

/** Pontos rentes ao chão: seleção, rota, vagas da formação, limites dos objetivos. */
export class Marks {
  im: THREE.InstancedMesh; n = 0; private m = new THREE.Matrix4(); private c = new THREE.Color();
  /** De longe, um ponto cheio; de perto, um anel fino: parte do raio que fica vazia. */
  furo = { value: 0 };
  constructor() {
    const g = new THREE.CircleGeometry(1, 28); g.rotateX(-Math.PI / 2);
    this.im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthTest: true, depthWrite: false, toneMapped: false }), 5000); this.im.frustumCulled = false; this.im.renderOrder = 3; this.im.setColorAt(0, this.c);
    (this.im.material as THREE.Material).onBeforeCompile = (s) => { s.uniforms.uFuro = this.furo; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=position.xz;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFuro; varying vec2 vP;").replace("#include <color_fragment>", "#include <color_fragment>\nif(length(vP)<uFuro)discard;"); };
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
