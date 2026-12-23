// Registro do estudo do rosto, de antes da correção entrar no jogo (hoje os traços estão em lib/render/corpos.ts). Desenha olhos, pálpebras e cílios no shader, sobre a batalha aberta.
// Uso, no console da página da batalha: colar este arquivo e chamar rosto(true) ou rosto(false).
/** Pele do rosto numa cor só, para as manchas da redução não aparecerem por baixo dos traços. */
window.rostoPele = (liga) => { const C = window.game.men.corpos; for (const f of C.figs) f.malhas.forEach((M, k) => { if (!M || k > 3) return; const U = new Uint8Array(M.v), P = new Int16Array(M.v), g = (M.guarda ??= U.slice()); for (let o = 0; o < U.length; o += 24) { const i = o / 2, z = (P[i + 2] / 32767) * C.esc; if (U[o + 15] !== 1 || U[o + 16] !== 2 || z < 0.02) continue; for (let r = 0; r < 3; r++) U[o + 12 + r] = liga ? Math.round(Math.sqrt(f.pele[r]) * 255) : g[o + 12 + r]; } const l = f.lotes[k]; if (l) { const a = l.g.getAttribute("tom").data; if (a.array.buffer !== U.buffer) a.array.set(U); a.needsUpdate = true; } }); };
window.rosto = (liga, o = {}) => {
  window.rostoPele(liga && (!o.so || o.so.includes('tracos')));
  const C = window.game.men.corpos, m = C.mats.cor; m.userData.antes ??= m.onBeforeCompile; m.userData.chave ??= m.customProgramCacheKey;
  const cy = o.cy ?? 1.0, cz = o.cz ?? 0.067, luz = (o.luz ?? 1.35).toFixed(2), ver = Date.now();
  m.onBeforeCompile = (s, r) => {
    m.userData.antes.call(m, s, r); if (!liga) return;
    const so = (n) => !o.so || o.so.includes(n);
    if (!so('tracos')) { s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n if(vTipo>.5&&(vTipo<1.5||vTipo>6.5))reflectedLight.indirectDiffuse*=${luz};`); return; }
    s.vertexShader = s.vertexShader.replace("varying float vTipo;", "varying float vTipo; varying vec3 vRep;").replace("vTipo=tom.a*255.;", `vTipo=tom.a*255.; vRep=position*${C.esc.toFixed(3)};`);
    s.fragmentShader = s.fragmentShader.replace("varying float vTipo;", `varying float vTipo; varying vec3 vRep; float olhoLiso=0.;
float fio(vec2 p){ return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453); }
vec3 tracos(vec3 p,vec3 pele){ // sobrancelhas, boca, narinas e maçãs do rosto
  if(p.z<.028)return pele; float X=abs(p.x),y=p.y-${cy.toFixed(5)},a=max(length(fwidth(p))*.7,.0003); vec3 c=pele;
  float t=(X-.0115)/.0365,cy=.0186+.0036*sin(clamp(t*1.1,0.,1.)*2.35),hf=.0043*(1.-.55*clamp(t,0.,1.));
  float so=(1.-smoothstep(hf-.0014-a,hf+.0006+a,abs(y-cy)))*smoothstep(-.06,.12,t)*smoothstep(1.06,.85,t);
  so*=mix(.7+.3*fio(vec2(X*900.+y*1400.,y*260.)),.85,smoothstep(.0004,.0016,a)); c=mix(c,vec3(.022,.015,.011),so*.88);
  float alto=-.0545-X*.24+.0012*exp(-pow((X-.005)/.003,2.)),bx=-.0632-.0085*sqrt(max(0.,1.-pow(X/.0235,2.)));
  float la=smoothstep(-.0012-a,.0008+a,min(min(alto-y,y-bx),.0245-X)); c=mix(c,pele*vec3(.8,.55,.55),la*.85);
  c*=1.-.6*exp(-pow((y+.0626)/(.0011+a),2.))*smoothstep(.0265,.021,X);
  c*=1.-.72*exp(-pow((X-.0066)/.0032,2.)-pow((y+.0418)/(.0026+a*.5),2.));
  c*=1.-.22*exp(-pow((X-.0315)/.017,2.)-pow((y+.001)/.011,2.));
  c*=1.-.16*smoothstep(.0035+a,0.,abs(X-.021-(-.036-y)*.55))*smoothstep(-.058,-.05,y)*smoothstep(-.03,-.038,y);
  c*=mix(vec3(1.),vec3(1.1,.93,.93),exp(-pow((X-.04)/.018,2.)-pow((y+.026)/.016,2.))); return c; }
vec4 olhar(vec3 p,vec3 pele){ // cor e quanto é olho
  vec2 q=vec2(abs(p.x)-.0315,p.y-${cy.toFixed(5)}); if(p.z<${(cz - 0.012).toFixed(4)}||abs(q.x)>.026||abs(q.y)>.02)return vec4(pele,0.);
  float a=max(length(fwidth(p))*.7,.00025),u=q.x/.0142,w=max(0.,1.-u*u),ax=q.x*.05,cima=ax+.0046*pow(w,.62),baixo=ax-.0041*pow(w,.8),f=max(max(q.y-cima,baixo-q.y),(abs(u)-1.)*.012);
  float ab=1.-smoothstep(-a,a,f),r=length(q-vec2(0.,.0003));
  vec3 branco=vec3(.47,.42,.37)*(1.-.35*smoothstep(.007,.0135,abs(q.x)))*(1.-.45*smoothstep(-.004,.001,q.y-cima));
  float raio=.8+.3*sin(atan(q.y,q.x)*23.)*sin(atan(q.y,q.x)*7.); vec3 iris=vec3(.085,.042,.02)*raio*mix(1.5,.8,smoothstep(-.003,.004,q.y));
  vec3 c=mix(iris,branco,smoothstep(.0061-a,.0061+a,r)); c=mix(c,vec3(.012,.008,.006),(1.-smoothstep(.0004,.0011+a,abs(r-.006)))*.7); c=mix(vec3(.004),c,smoothstep(.0025-a,.0025+a,r));
  c+=vec3(.55)*(1.-smoothstep(.0006,.0008+a,length(q-vec2(-.0019*sign(p.x),.0021)))); // reflexo do céu
  float cil=(1.-smoothstep(.0006,.0014+a,abs(q.y-cima-.0003)))*step(abs(u),1.12)*smoothstep(1.12,.9,abs(u)),bas=(1.-smoothstep(.0003,.0009+a,abs(q.y-baixo)))*smoothstep(1.05,.8,abs(u));
  float dobra=(1.-smoothstep(.0004,.0012+a,abs(q.y-cima-.0034)))*smoothstep(1.1,.7,abs(u));
  vec3 fora=pele*(1.-.35*dobra)*(1.+.12*smoothstep(.0045,.001,abs(q.y-cima-.0018))); c=mix(fora,c,ab); c=mix(c,vec3(.012,.008,.006),cil*.92); c=mix(c,pele*.45,bas*.7); return vec4(c,ab*(1.-cil)); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ int t0=int(vTipo+.5); if(t0==2&&vRep.z>.045&&abs(vRep.y-${(cy + 0.0186).toFixed(4)})<.0095&&abs(vRep.x)<.055)discard; if(t0==1||t0==7){ vec3 base=t0==7?vec3(.20,.105,.062):diffuseColor.rgb; if(t0==1)base=tracos(vRep,base); vec4 o=olhar(vRep,base); diffuseColor.rgb=o.rgb; olhoLiso=o.a; } }`)
      .replace("float roughnessFactor=RUG[tipo];", "float roughnessFactor=tipo==7||tipo==1?mix(RUG[1],.2,olhoLiso):RUG[tipo];")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n if(vTipo>.5&&(vTipo<1.5||vTipo>6.5))reflectedLight.indirectDiffuse*=${luz};`);
  };
  m.customProgramCacheKey = () => m.userData.chave.call(m) + (liga ? "-rosto" + ver : ""); m.needsUpdate = true;
};

