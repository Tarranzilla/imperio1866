// Protótipo do estudo de sombras e shaders. Não faz parte do jogo: foi carregado no navegador, por cima de uma batalha parada, com window.LAB = { THREE }.
(()=>{const {THREE}=LAB,K=THREE.ShaderChunk,O={luz:K.lights_fragment_begin,pars:K.shadowmap_pars_fragment};let versao=0;const BASE=Math.floor(Date.now()/1000)%1000000*100;
const PONTO='RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const alvoSom=/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/;
window.recompila=()=>{versao=BASE+(protos.longe?1:0)+(protos.penumbra?2:0)+(protos.luzes?4:0)+Math.round((protos.largo||2)*10)*8;game.scene.traverse(o=>{const m=o.material;for(const q of Array.isArray(m)?m:m?[m]:[]){q.defines={...q.defines,LABV:versao};q.needsUpdate=true;}});};
// longe: segunda luz, de intensidade zero, só para ter mapa e matriz
window.protos={longe:false,penumbra:false,luzes:false,forca:1};
window.liga=(p)=>{Object.assign(protos,p);const g=game;let F=K===K&&O.luz,P=O.pars;
 if(protos.luzes){const i=F.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'),j=F.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )');F=F.slice(0,i)+F.slice(i,j).replace(PONTO,'if( directLight.visible ) { '+PONTO+' }')+F.slice(j);}
 if(!g._longe){const l=g._longe=new THREE.DirectionalLight(0xffffff,0),s=l.shadow;l.castShadow=true;l.layers.mask=g.sun.layers.mask;s.mapSize.setScalar(2048);s.bias=-0.0006;s.normalBias=0.25;s.radius=1.5;s.autoUpdate=false;s.camera.near=10;s.camera.far=1100;s.camera.left=s.camera.bottom=-330;s.camera.right=s.camera.top=330;}
 if(protos.longe){g.scene.add(g._longe,g._longe.target);poeLonge();}else g.scene.remove(g._longe,g._longe.target);
 // sun=0, longe=1
 const perto='getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] )', sp=protos.penumbra?perto.replace('getShadow','sombraMacia'):perto;
 if(protos.longe) F=F.replace(alvoSom,`#if UNROLLED_LOOP_INDEX == 0
 if( directLight.visible && receiveShadow ) { vec2 q=abs(vDirectionalShadowCoord[0].xy-.5)*2.; float b=smoothstep(.86,.98,max(q.x,q.y)); float s=1.;
  if(b<1.) s=${sp};
  #if NUM_DIR_LIGHT_SHADOWS > 1
  if(b>0.) { DirectionalLightShadow L=directionalLightShadows[1]; s=mix(s,getShadow(directionalShadowMap[1],L.shadowMapSize,1.,L.shadowBias,L.shadowRadius,vDirectionalShadowCoord[1]),b); }
  #endif
  directLight.color*=s; }
 #else
 directLight.color=vec3(0.); directLight.visible=false;
 #endif`); else if(protos.penumbra) F=F.replace(alvoSom,`directLight.color*=(directLight.visible&&receiveShadow)?${sp}:1.;`);
 if(protos.longe){const i=F.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'),j=F.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');F=F.slice(0,i)+F.slice(i,j).replace(PONTO,'if( directLight.visible ) { '+PONTO+' }')+F.slice(j);}
 if(protos.penumbra) P=P.replace('#elif defined( SHADOWMAP_TYPE_VSM )',`
 // shadowRadius aqui é "texels por metro"; a profundidade vai de 10 a 900 m
 float sombraMacia( sampler2DShadow m, vec2 tam, float forca, float bias, float tpm, vec4 c ) {
  c.z+=bias; if(any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.)))||c.z>1.) return 1.;
  float phi=interleavedGradientNoise(gl_FragCoord.xy)*PI2, k=tpm/tam.x, M=1./890.;
  // procura quem tapa: quatro comparações, cada uma perguntando se há algo a mais de d metros
  float r0=max(1.2/tam.x,.16*k);
  float a=texture(m,vec3(c.xy+vogelDiskSample(0,4,phi)*r0,c.z)), b=texture(m,vec3(c.xy+vogelDiskSample(1,4,phi)*r0,c.z)), d=texture(m,vec3(c.xy+vogelDiskSample(2,4,phi)*r0,c.z)), e=texture(m,vec3(c.xy+vogelDiskSample(3,4,phi)*r0,c.z));
  float s=a+b+d+e; if(s>3.999) return 1.;
  float t2=texture(m,vec3(c.xy,c.z-1.2*M)), t3=texture(m,vec3(c.xy+vogelDiskSample(1,4,phi)*r0,c.z-5.*M)), t4=texture(m,vec3(c.xy+vogelDiskSample(2,4,phi)*r0,c.z-14.*M));
  float dist=.35+(1.-t2)*1.6+(1.-t3)*6.+(1.-t4)*11.;
  float R=clamp(dist*.0093*SOL_LARGO*.5*k,1./tam.x,.5*k);
  s=0.; for(int i=0;i<9;i++) s+=texture(m,vec3(c.xy+vogelDiskSample(i,9,phi)*R,c.z));
  return s/9.;
 }
 #elif defined( SHADOWMAP_TYPE_VSM )`).replaceAll("SOL_LARGO",(protos.largo||2).toFixed(2));
 K.lights_fragment_begin=F;K.shadowmap_pars_fragment=P; raioSol(); recompila();};
window.raioSol=()=>{const s=game.sun.shadow;s.radius=protos.penumbra?s.mapSize.x/(2*s.camera.right):3;};
window.poeLonge=()=>{const g=game,l=g._longe;if(!l)return;l.target.position.set(260,0,200);l.position.set(260,0,200).addScaledVector(g.day.dir,520);l.updateMatrixWorld();l.target.updateMatrixWorld();l.shadow.needsUpdate=true;};
window.chaoFazSombra=(v)=>game.ground.group.traverse(o=>{if(o.isMesh&&o.receiveShadow){o.castShadow=v;o.material.shadowSide=v?THREE.BackSide:null;}});
window.mapa=(n)=>{const s=game.sun.shadow;s.mapSize.setScalar(n);s.map?.dispose();s.map=null;raioSol();};
const vai0=window.vai;window.vai=(n)=>{vai0(n);raioSol();if(protos.longe)poeLonge();};
})();
window.poe=async(h,v)=>{game.sim.hour=h;const f=window.PROX;for(let i=0;i<60;i++)game.day.update(0.2,1);anda();await esp(500);await congela();vai(v);frame();sync();return game.day.dir.toArray().map(x=>+x.toFixed(2));};
(()=>{const K=LAB.THREE.ShaderChunk,O=K.fog_fragment;window.nevoa=(on)=>{K.fog_fragment=on?`#ifdef USE_FOG
 #if defined(STANDARD) && NUM_DIR_LIGHTS > 0
 { vec3 pv=-vViewPosition; float d=length(pv); vec3 v=pv/d; float wy=(vec4(pv,0.)*viewMatrix).y+cameraPosition.y;
  // baixada: neblina rala que assenta onde o chão é baixo; integral aproximada pela altura média do trajeto
  float h=max(wy,0.), baixa=(1.-exp(-d*.0085))*exp(-h*.32)*NEBLINA;
  float f=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth); f=1.-(1.-f)*(1.-baixa);
  float s=max(dot(v,directionalLights[0].direction),0.); vec3 c=fogColor+directionalLights[0].color*(.055*pow(s,5.)+.10*pow(s,40.));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,c,f); }
 #else
 float fogFactor=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth); gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);
 #endif
#endif`.replace('NEBLINA',(+on).toFixed(2)):O;const r=recompila;protos.largo=on?2.5+on:2;recompila();};})();
