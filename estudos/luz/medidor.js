// Medidor usado nos estudos de sombras e shaders. Não faz parte do jogo.
const canal=new MessageChannel(), fila=[]; canal.port1.onmessage=()=>{const f=fila.shift(); f&&f(performance.now());};
window.solto=true; window.requestAnimationFrame=(f)=>{ if(!window.solto){window.PROX=f;return 0;} fila.push(f); canal.port2.postMessage(0); return 0;}; window.esp=(ms)=>new Promise(r=>setTimeout(r,ms));
window.frame=()=>{const g=game;g.flora.vestir(g.cam);g.men.vestir(g.cam);g.ground.agua.reflete(g.r,g.scene,g.cam);if(g.gfx==='baixo')g.r.render(g.scene,g.cam);else g.post.c.render(0.016);};
window.sync=()=>{const gl=game.r.getContext(),px=new Uint8Array(4);game.r.setRenderTarget(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);};
const mid=(L)=>+L.sort((a,b)=>a-b)[L.length>>1].toFixed(2);
window.med=(n=15)=>{const L=[];for(let i=0;i<n;i++){const t=performance.now();frame();sync();L.push(performance.now()-t);}return mid(L);};
window.ab=async(on,off,n=9)=>{const A=[],B=[],um=(L)=>{const t=performance.now();frame();sync();L.push(performance.now()-t);};for(let i=0;i<n;i++){off();frame();sync();um(A);on();frame();sync();um(B);await esp(3);}off();return [mid(A),mid(B)];};
window.V={geral:[260,240,95,0.5,0.62],perto:[260,262,14,0.4,0.22],mata:[115,154,24,0.6,0.3],alto:[260,200,240,0.3,1.1]};
window.vai=(n)=>{const a=V[n]||n,g=game;g.focus.x=g.gFocus.x=a[0];g.focus.z=g.gFocus.z=a[1];g.dist=g.gDist=a[2];g.yaw=g.gYaw=a[3];g.pitch=g.gPitch=a[4];g.camera(0.0001);g.focus.y=g.gFocus.y;g.camera(0.0001);};
window.res=(k)=>{const g=game;g.r.setPixelRatio(k);g.post.c.setPixelRatio(k);const w=g.el.clientWidth,h=g.el.clientHeight;g.r.setSize(w,h);g.post.c.setSize(w,h);};
window.modo=(m,gx)=>game.setOptions({...game.opt,men:m,gfx:gx??game.opt.gfx});
window.T=()=>{const g=game,P=g.post;return {
 mapaSombra:[()=>{g.r.shadowMap.autoUpdate=false;},()=>{g.r.shadowMap.autoUpdate=true;}],
 receberSombra:[()=>{g.sun.castShadow=false;},()=>{g.sun.castShadow=true;}],
 luzesFogo:[()=>{g.glow.group.visible=false;},()=>{g.glow.group.visible=true;}],
 gtao:[()=>{P.ao.enabled=false;},()=>{P.ao.enabled=true;}],
 brilho:[()=>{P.glow.enabled=false;},()=>{P.glow.enabled=true;}],
 smaa:[()=>{P.c.passes[3].enabled=false;},()=>{P.c.passes[3].enabled=true;}],
 capim:[()=>{g.flora.group.children.forEach(m=>{if(m.isInstancedMesh&&m.count>50000){m._v=m.visible;m.visible=false;}});},()=>{g.flora.group.children.forEach(m=>{if('_v' in m){m.visible=m._v;delete m._v;}});}],
 arvores:[()=>{g.flora.copias.visible=false;},()=>{g.flora.copias.visible=true;}],
 homens:[()=>{g.men.group.visible=false;},()=>{g.men.group.visible=true;}],
 chao:[()=>{g.ground.group.visible=false;},()=>{g.ground.group.visible=true;}],
 ceu:[()=>{g.day.ceu.group.visible=false;},()=>{g.day.ceu.group.visible=true;}]};};
window.comeca=async(hora=9.5,seed)=>{const B=(t)=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(t));for(let i=0;i<40&&!B('Comandar o Brasil');i++)await esp(250);B('Comandar o Brasil').click();for(let i=0;i<80&&!window.game;i++)await esp(250);await esp(5000);const cv=game.r.domElement;for(let e=cv;e&&e!==document.body;e=e.parentElement)for(const q of e.parentElement.children)if(q!==e&&q.tagName!=='SCRIPT'&&q.tagName!=='STYLE')q.style.visibility='hidden';const S=game.sim;S.dayOn=false;S.hour=hora;window.booms=(L)=>{for(const [x,z] of L)S.art.boom(x,S.ter.at(x,z)+0.1,z,{by:S.men[0],gun:null});};await esp(1500);window.pronto=true;};
window.congela=async()=>{window.solto=false;await esp(100);game.r.info.autoReset=false;};
window.anda=()=>{window.solto=true;const f=window.PROX;window.PROX=null;f&&window.requestAnimationFrame(f);};
window.foto=(n,k=1)=>{frame();const cv=game.r.domElement,c=document.createElement('canvas');const w=Math.min(1280,cv.width);c.width=w;c.height=Math.round(w*0.5625);const h=cv.width*0.5625;c.getContext('2d').drawImage(cv,0,(cv.height-h)*0.5,cv.width,h,0,0,c.width,c.height);return new Promise(r=>c.toBlob(b=>r(fetch('http://localhost:3499/'+n+'.webp',{method:'POST',body:new Blob([b],{type:'text/plain'})}).then(x=>x.text())),'image/webp',0.88));};
window.hora=(h)=>{game.sim.hour=h;for(let i=0;i<200;i++)game.day.update&&0;};
