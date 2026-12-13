/* Trajetórias da paisagem. Tudo na cena é função do tempo t (em anos), para dar para ir e voltar. */
import * as THREE from "three";
import{moldes,instanciar,rng}from"./flora.js";
import{HIST,FONTES}from"./historias.js";
import{resiste,engrossa,rebrota}from"./modelo.js";
const T=THREE,$=i=>document.getElementById(i),L=90,DUR=.6,calmo=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=(n,d=1)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(n),lim=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,f)=>a+(b-a)*f;
const el=(t,x,o={})=>{const e=document.createElement(t);if(x!=null)e.textContent=x;return Object.assign(e,o)};
let H=HIST[0],fim=31,t=0,visto=0,fase='palpite',toca=false,chute=50,cort=.5,ped=false,antes=0,sombra=0,pe=false;
const lados=[null,null];

// ---------- cena ----------
const CEU=0xcfe0dc,TRONCO=new Set([0x6e5a48,0x75614e,0x6b5a4a,0x6a5848,0xcfc8b6,0x7a7262,0x5e4330,0x8a8178]);
let R,W=1,Hh=1;const cam=new T.PerspectiveCamera(42,1,.3,900),O={az:.5,el:.5,d:190},P={yaw:0,pit:.12};
const MORTO=new T.MeshStandardMaterial({color:0xcfc6b8,roughness:1,flatShading:true});
const cache=new Map(),molde=(id,o,n)=>{const k=id+JSON.stringify(o||0);if(!cache.has(k))cache.set(k,moldes(T,id,n,11,o));return cache.get(k)};
const FLORA={flor:[['amazonica',62],['arvoreta',150],['acai',22],['arbusto',120,{copa:[0x2f5d2a,0x3a6a2e]}]],
 sav:[['tortuosa',150],['ipe',7],['arbusto',110,{copa:[0x7a9440,0x6f8a3a]}],['capim',620,{cor:0xc9b26a,cor2:0xb89d55}],['cupinzeiro',6]],
 trap:[['ipe',4],['arbusto',45,{copa:[0x7a9440,0x6f8a3a]}],['capim',620,{cor:0xc9b26a,cor2:0xb89d55}],['cupinzeiro',6]],
 caa:[['capim',130,{cor:0xb9a468,cor2:0xa8925a}]],
 nova:[['embauba',46],['arvoreta',130,{copa:[0x4b8640,0x5a9444]}],['amazonica',34]],clar:[['embauba',34,{copa:[0xa9cf4f,0x9cc544]}],['arvoreta',95,{copa:[0xa9cf4f,0x97c140]}]],pasto:[['capim',520,{cor:0x8fae4a,cor2:0x7a9a3e}],['nelore',3]]};
const d3=new T.Object3D(),cor=new T.Color(),c2=new T.Color();
// momento em que o estoque vivo cai abaixo de q; e que evento vale naquele passo
function queda(c,q){for(let k=0;k<c.s.length-1;k++){const a=c.s[k].a,b=c.s[k+1].a;if(b<q&&a>=q)return c.ev.some(e=>e.t==='desmate'&&e.k<=k)?Infinity:k+(a-q)/(a-b)}return Infinity}
// fogo com parcelas separadas: momento em que a morte acumulada chega à fração u do total
function morre(c,u){const z=c.s.at(-1).morreu;for(let k=0;k<c.s.length-1;k++){const a=c.s[k].morreu/z,b=c.s[k+1].morreu/z;if(b>=u)return k+Math.max(.3,(u-a)/(b-a))}return Infinity}
// armadilha do fogo: caule de cada árvore jovem no instante t, com o último fogo que matou a parte aérea (tk)
const fra=v=>v-Math.floor(v),porte=d=>Math.pow(d/56,.75);
function caule(c,p){const d0=10+10*fra(p.q*61.8);let tk=null,ant=0;const v=q=>tk==null?engrossa(d0,q):rebrota(q-tk);
  for(const e of c.ev){const tf=e.k+DUR*(p.x/L+.5);if(t<tf)break;const d=v(tf),u=e.k===16?p.q:fra(p.q*(e.k+1.618)*7.3);if(u>=resiste(d)){ant=d;tk=tf}}return{d:v(t),tk,ant}}
// Caatinga: 1 planta da maquete = 16 do campo (294 antes do corte). Quando cada toco rebrota e quando morre, pelas contagens de 2 meses, 2 e 6 anos
const CAA={copa:[0x7f9350,0x6f8548,0x8c9a5c]},tomba=x=>.3*(x/L+.5),alto=id=>id<=0?0:.55*Math.pow(id/2,.364);
function toco(c,p){const q=p.q,tf=tomba(p.x);if(c.queima){const b=q<.096?.5+DUR*(p.x/L+.5)+q:q<.196?1.1+(q-.096)*8:9;return t-b}
  return q>=.943||q>.714&&t>1+(q-.714)/.229?-1:t-tf-.1-q*.1}
function cria(c){
  const sc=new T.Scene();sc.background=new T.Color(CEU);sc.fog=new T.Fog(CEU,260,620);
  sc.add(new T.HemisphereLight(0xf6fbff,0xa8926c,1.8));
  const sol=new T.DirectionalLight(0xfff0d4,2.3);sol.position.set(-90,140,60);sol.castShadow=true;sol.shadow.mapSize.set(1024,1024);sol.shadow.bias=-.0006;sol.shadow.normalBias=.35;Object.assign(sol.shadow.camera,{left:-75,right:75,top:75,bottom:-75,near:20,far:320});sc.add(sol);
  const sav=c.sav,lado={sc,c,gr:[],des:c.ev.find(e=>e.t==='desmate'),vol:c.ev.find(e=>e.t==='volta')};
  const geo=new T.PlaneGeometry(L,L,44,44);geo.rotateX(-Math.PI/2);geo.setAttribute('color',new T.BufferAttribute(new Float32Array(45*45*3),3));
  const chao=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));chao.receiveShadow=true;sc.add(chao);lado.chao=geo;
  const rr=rng(3);lado.gr0=Array.from({length:45*45},()=>rr());
  const laje=(w,x,m)=>{const b=new T.Mesh(new T.BoxGeometry(w,4,L),new T.MeshLambertMaterial({color:m}));b.position.set(x,-2.03,0);sc.add(b);return b};
  laje(L,0,c.caa?0x9c6b47:sav?0x9a5a38:0x6b4a32);
  if(c.borda){const b=laje(34,L/2+17,0x6b4a32);const p=new T.Mesh(new T.PlaneGeometry(34,L),new T.MeshLambertMaterial({color:0xa3ad58}));p.rotation.x=-Math.PI/2;p.position.set(L/2+17,.01,0);p.receiveShadow=true;sc.add(p);
    const r=rng(9),ps=n=>Array.from({length:n},()=>({x:L/2+2+r()*30,z:(r()-.5)*86,rot:r()*6.3,esc:1.4}));sc.add(instanciar(T,molde('capim',{cor:0x8fae4a,cor2:0x7a9a3e},2),ps(150),false),instanciar(T,molde('nelore',null,1),ps(4)))}
  const giro=[];const poe=(itens,tipo)=>{for(const[id,n,o]of itens){const r=rng(id.length*7919+id.charCodeAt(0)*31+id.charCodeAt(1)+(tipo==='nova'||tipo==='cn'?5:0)),lenh=tipo==='nova'||tipo==='prim'&&['amazonica','arvoreta','acai','tortuosa','ipe'].includes(id),m=molde(id,o,id==='capim'?2:3),nv=m.variantes.length;
    const ps=tipo==='giro'?giro:Array.from({length:n},(_,i)=>{let x=(r()-.5)*(L-5);const z=(r()-.5)*(L-5);if(id!=='capim'&&Math.abs(x-6)<4.5&&z>2&&z<19)x+=x>6?5:-5;let q=(i+.5)/n;if(c.borda)q=lim(.5+x/L*.9+(r()-.5)*.16,0,1);return{x,z,rot:r()*6.28,e:(.85+r()*.3)*(id==='capim'?1.6:1),q,td:lenh&&tipo==='prim'?queda(c,q):Infinity,cai:r()*6.28,v:i%nv}});
    // ordem de morte embaralhada em relação à posição
    if(!c.borda&&lenh){const qs=ps.map(p=>p.q);for(let i=qs.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[qs[i],qs[j]]=[qs[j],qs[i]]}ps.forEach((p,i)=>{p.q=qs[i];if(tipo==='prim')p.td=c.sep?morre(c,p.q/(id==='arvoreta'?.43:.15)):queda(c,p.q)})}
    // troca de fundo da floresta madura, igual nos dois lados: umas morrem, outras crescem no lugar (ritmo ilustrativo)
    if(c.giro&&tipo==='prim'&&(id==='arvoreta'||id==='amazonica')){const a=id==='arvoreta'?.84:.9;ps.forEach(p=>{if(p.q>a){p.td=.4+28*(p.q-a)/(1-a);giro.push({x:p.x+.8,z:p.z+.8,rot:p.rot,e:.8,q:p.q,td:p.td,cai:0,v:giro.length%3})}})}
    m.variantes.forEach((v,iv)=>{const meus=ps.filter(p=>p.v===iv);if(!meus.length)return;const faz=(g,mt)=>{const im=new T.InstancedMesh(g,mt,meus.length);im.castShadow=id!=='capim';im.receiveShadow=true;im.frustumCulled=false;sc.add(im);return im};
      const vivos=v.partes.map(p=>faz(p.geo,p.mat)),mortos=lenh&&tipo==='prim'||tipo==='jov'||tipo==='cx'?v.partes.filter(p=>TRONCO.has(p.mat.color.getHex())).map(p=>faz(p.geo,MORTO)):[];
      lado.gr.push({id,tipo,lenh,ps:meus,vivos,mortos,H:v.H})})}};
  if(c.caa){poe([['caatinga',294,CAA]],'cx');poe([['caatinga',294,CAA]],'cr');poe([['caatinga',c.queima?165:250,{copa:[0xa9cf4f,0x9cc544]}]],'cn')}poe(c.caa?FLORA.caa:c.trap?FLORA.trap:sav?FLORA.sav:FLORA.flor,'prim');if(c.giro)poe([['arvoreta',0,{copa:[0xa9cf4f,0x97c140]}]],'giro');if(c.trap){poe([['tortuosa',100]],'jov');poe([['tortuosa',100,{copa:[0xa9cf4f,0x9cc544]}]],'reb')}if(lado.des){poe(FLORA.pasto,'pasto');if(lado.vol)poe(FLORA.nova,'nova')}if(c.sep)poe(FLORA.clar,'nova');
  const inst=(g,m,n)=>{const im=new T.InstancedMesh(g,m,n);im.frustumCulled=false;sc.add(im);return im};
  if(c.caa){lado.tps=lado.gr.filter(g=>g.tipo==='cx').flatMap(g=>g.ps);lado.tocos=inst(new T.CylinderGeometry(.13,.18,.4,6),new T.MeshLambertMaterial({color:0x8a6a4c}),294)}
  lado.fogo=inst(new T.ConeGeometry(.8,1,5),new T.MeshBasicMaterial({color:0xff8a2a}),110);lado.fogo2=inst(new T.ConeGeometry(.45,1,5),new T.MeshBasicMaterial({color:0xffd75a}),110);
  lado.fum=inst(new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial({color:0x8b8884,transparent:true,opacity:.3,depthWrite:false}),46);
  lado.sai=inst(new T.IcosahedronGeometry(.75,1),new T.MeshLambertMaterial({color:0x2b2a29}),360);lado.ent=inst(new T.IcosahedronGeometry(.75,1),new T.MeshLambertMaterial({color:0x4f9a45,emissive:0x1d4a18}),24);
  return lado}
const some=(im,i)=>{d3.position.set(0,-99,0);d3.rotation.set(0,0,0);d3.scale.setScalar(.0001);d3.updateMatrix();im.setMatrixAt(i,d3.matrix)};
// anos desde a última passagem do fogo em x; -1 se nunca
function cinza(c,x){let m=-1;for(const e of c.ev)if(e.t==='fogo'){const q=t-(e.k+DUR*(x/L+.5));if(q>=0)m=q}return m}
function pinta(l,tempo){
  const{c}=l,k=Math.min(c.s.length-2,Math.floor(t)),f=t-k,s0=c.s[k],s1=c.s[k+1],sav=c.sav,td=l.des?l.des.k:Infinity,frente=x=>td+DUR*(x/L+.5),F=mix(s0.f||0,s1.f||0,f);
  for(const g of l.gr){g.ps.forEach((p,i)=>{let e=p.e,rx=0,vivo=true,morto=false,corte=false;
      if(g.tipo==='prim'){const q=cinza(c,p.x),fd=frente(p.x);if(c.sep&&g.lenh)e*=1+.07*F;
        if(t>fd){const a=(t-fd)/.16;vivo=a<1;rx=Math.min(1,a)*1.5;if(!g.lenh)e*=1-Math.min(1,a)}
        else if(g.lenh){if(t>p.td){const ev=c.ev.filter(v=>v.k<=p.td).pop();corte=ev&&ev.t==='corte';const a=t-p.td;
            if(corte){vivo=a<.12;rx=Math.min(1,a/.12)*1.5}
            else{vivo=false;morto=a<15;const qd=4+p.q*3;rx=lim((a-qd)/.35,0,1)*1.52;if(a>qd+2)e*=lim((15-a)/(13-qd),.05,1)}}}
        else if(q>=0&&g.id!=='cupinzeiro')e*=g.id==='capim'?.1+.9*Math.min(1,q/.9):sav?.25+.75*Math.min(1,q/2):.04+.96*Math.min(1,Math.max(0,q-.3)/4)}
      else if(g.tipo==='cx'){const tf=tomba(p.x);e*=1.45;rx=lim((t-tf)/.04,0,1)*1.5;vivo=t<tf+.1;morto=!vivo&&!!c.queima&&cinza(c,p.x)<0;if(!morto)for(const im of g.mortos)some(im,i)}
      else if(g.tipo==='cr'){const a=alto(toco(c,p));e*=a;vivo=a>0}
      else if(g.tipo==='cn'){const b=c.queima?(p.q<.648?.95+p.q*1.47:2.1+(p.q-.648)*10.2):2.3+p.q*3.4,a=alto(t-b);e*=a;vivo=a>0}
      else if(g.tipo==='giro'){const a=lim((t-p.td-1)/14,0,1);e*=.1+.9*a;vivo=a>0}
      else if(g.tipo==='jov'||g.tipo==='reb'){const q=caule(c,p),novo=q.tk!=null&&q.d<20,b=q.tk==null?99:t-q.tk,dur=q.ant>30?5:1.5;
        if(g.mortos.length){if(b<dur){d3.position.set(p.x,0,p.z);d3.rotation.set(0,p.rot,0);d3.scale.setScalar(p.e*porte(q.ant)*lim((dur-b)*3,.05,1));d3.updateMatrix();for(const im of g.mortos)im.setMatrixAt(i,d3.matrix)}else for(const im of g.mortos)some(im,i)}
        e*=porte(q.d);vivo=novo===(g.tipo==='reb')&&q.d>.2}
      else if(g.tipo==='pasto'){const a=lim((t-td-DUR)/.8,0,1);e*=a*(g.id==='nelore'?(F>.01?0:1):lim(1-F*2.2,0,1));vivo=e>.01}
      else{const a=lim(F*1.7-p.q*.8,0,1);e*=.15+.85*a;vivo=a>.01}
      d3.position.set(p.x,0,p.z);d3.rotation.set(0,p.cai,0);if(rx){d3.rotation.set(0,p.cai,0);d3.rotateX(rx);d3.position.y=.3}else d3.rotation.set(0,p.rot,0);d3.scale.setScalar(Math.max(.0001,e));d3.updateMatrix();
      if(morto)for(const im of g.mortos)im.setMatrixAt(i,d3.matrix);if(vivo)for(const im of g.vivos)im.setMatrixAt(i,d3.matrix);else for(const im of g.vivos)some(im,i);});
    if(g.mortos.length&&g.tipo==='prim')g.ps.forEach((p,i)=>{const ev=c.ev.filter(v=>v.k<=p.td).pop();if(!(t>p.td&&t-p.td<15&&t<=frente(p.x)&&!(ev&&ev.t==='corte')))for(const im of g.mortos)some(im,i)});
    for(const im of[...g.vivos,...g.mortos])im.instanceMatrix.needsUpdate=true}
  if(l.tocos){l.tps.forEach((p,i)=>{if(t>tomba(p.x)+.05&&t<3+p.q*3&&toco(c,p)<=0){d3.position.set(p.x,.2,p.z);d3.rotation.set(0,0,0);d3.scale.setScalar(1);d3.updateMatrix();l.tocos.setMatrixAt(i,d3.matrix)}else some(l.tocos,i)});l.tocos.instanceMatrix.needsUpdate=true}
  // chão
  const pos=l.chao.attributes.position,co=l.chao.attributes.color,ncorte=c.ev.filter(e=>e.t==='corte'&&t>e.k);
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),n=l.gr0[i],q=cinza(c,x);cor.setHex(c.caa?0xb99670:sav?0xb9a362:0x5d4a30);cor.multiplyScalar(.88+n*.24);
    if(q>=0){c2.setHex(0x24201d);cor.lerp(c2,.92*lim(1-q/(sav?1.1:2.6),0,1))}
    ncorte.forEach((e,j)=>{const zt=-24+j*25,dd=Math.abs(z-zt-5*Math.sin(x/13+j)),ram=Math.abs(x-(-22+j*20)-z*.15);if(Math.min(dd,ram<2.5&&Math.abs(z-zt)<17?0:99)<2.6){c2.setHex(0xa9774a);cor.lerp(c2,.9*lim(1-(t-e.k)/16,.25,1))}});
    if(t>frente(x)){c2.setHex(0x9a7049);cor.copy(c2).multiplyScalar(.9+n*.2);c2.setHex(0x93a24e);cor.lerp(c2,lim((t-td-.7)/.8,0,1)*(1-F*.7))}
    co.setXYZ(i,cor.r,cor.g,cor.b)}
  co.needsUpdate=true;
  // fogo e fumaça
  const ef=c.ev.find(e=>e.t==='fogo'&&t>e.k&&t<e.k+DUR);l.ativo=!!ef;const pr=ef?(t-ef.k)/DUR:0,fx=-L/2+pr*L,tt=calmo?0:tempo/1000,r=rng(21);
  for(let i=0;i<110;i++){if(!ef){some(l.fogo,i);some(l.fogo2,i);continue}const z=(r()-.5)*L,x=fx+(r()-.5)*5+3*Math.sin(z/9),a=(sav&&!c.trap||c.caa?3.6:1.7)*(.5+r()*.8)*(.8+.35*Math.sin(tt*11+i*2.1));d3.rotation.set(0,i,Math.sin(tt*6+i)*.15);d3.position.set(x,a/2,z);d3.scale.set(1,a,1);if(Math.abs(x)>L/2)d3.scale.setScalar(.0001);d3.updateMatrix();l.fogo.setMatrixAt(i,d3.matrix);d3.position.y=a*.3;d3.scale.y*=.6;d3.updateMatrix();l.fogo2.setMatrixAt(i,d3.matrix)}
  for(let i=0;i<46;i++){if(!ef){some(l.fum,i);continue}const v=(r()+tt*.22)%1,z=(r()-.5)*L,s=(2+v*8)*Math.min(1,pr*6)*(1-v*.6);d3.rotation.set(i,i,0);d3.position.set(fx-4-v*16+(r()-.5)*6,4+v*46,z);d3.scale.setScalar(Math.max(.0001,s));d3.updateMatrix();l.fum.setMatrixAt(i,d3.matrix)}
  // bolinhas: 1 t C/ha que sai (sobe) ou volta (desce) no ano
  let ns=0,ne=0;for(const kk of[k-1,k]){if(kk<0)continue;const a=c.s[kk],b=c.s[kk+1],dl=a.tot-b.tot,ac=x=>Math.round(c.s[0].tot-x.tot+x.nova),ps=c.caa?(kk||!c.queima?0:32):c.sep?ac(b)-ac(a):Math.round((b.sai||0)+Math.max(0,dl)),pe_=c.caa?(kk?Math.round(-dl):0):c.sep?Math.round(b.nova)-Math.round(a.nova):Math.round((a.volta&&kk>0?a.volta:0)+Math.max(0,b.sai?0:-dl)),rq=rng(kk*31+7),ev=c.ev.some(e=>e.k===kk);
    for(let j=0;j<ps&&ns<360;j++){const x=(rq()-.5)*L*.94,z=(rq()-.5)*L*.94,n0=c.caa?.4+DUR*(x/L+.5):kk+(ev&&dl>-1?DUR*(x/L+.5):rq()*.8),v=(t-n0)/.9;if(v<=0||v>=1)continue;d3.rotation.set(0,0,0);d3.position.set(x,3+v*62,z);d3.scale.setScalar(Math.min(1,v*6,(1-v)*4));d3.updateMatrix();l.sai.setMatrixAt(ns++,d3.matrix)}
    for(let j=0;j<pe_&&ne<24;j++){const x=(rq()-.5)*L*.9,z=(rq()-.5)*L*.9,v=(t-kk-rq()*.8)/.9;if(v<=0||v>=1)continue;d3.rotation.set(0,0,0);d3.position.set(x,52*(1-v)+2,z);d3.scale.setScalar(Math.min(1,v*6,(1-v)*4));d3.updateMatrix();l.ent.setMatrixAt(ne++,d3.matrix)}}
  l.sai.count=ns;l.ent.count=ne;for(const im of[l.fogo,l.fogo2,l.fum,l.sai,l.ent])im.instanceMatrix.needsUpdate=true}
function descarta(l){if(l)l.sc.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.isMesh&&!o.isInstancedMesh){o.geometry.dispose();o.material.dispose()}if(o.isDirectionalLight)o.dispose()})}

// ---------- quadro ----------
function pedir(){if(!ped){ped=true;requestAnimationFrame(quadro)}}
let sujo=true;
function quadro(ag){ped=false;const dt=lim((ag-antes)/1000,0,.12);antes=ag;
  if(toca){const ev=lados.some(l=>l.c.ev.some(e=>(e.t==='fogo'||e.t==='desmate')&&t>=e.k&&t<e.k+DUR+.1)),muitos=lados.some(l=>l.c.ev.length>6);t=Math.min(fim,t+dt*(ev?(t<1||!muitos?.2:.5):muitos?1.4:H.caa?.6:2));visto=Math.max(visto,t);sujo=true;if(t>=fim)acaba();else pedir()}
  const vivo=lados.some(l=>l.ativo)&&!calmo;if(sujo||vivo){lados.forEach(l=>pinta(l,ag));if(sujo){tela();sombra=1}sujo=false}if(lados.some(l=>l.ativo)&&!calmo)pedir();
  if(!R)return;
  if(pe){cam.position.set(6,1.7,14);cam.lookAt(6+Math.sin(P.yaw)*9,1.7+Math.sin(P.pit)*9,14-Math.cos(P.yaw)*9);cam.fov=64}
  else{const h=Math.cos(O.el)*O.d;cam.position.set(Math.sin(O.az)*h,Math.sin(O.el)*O.d+4,Math.cos(O.az)*h);cam.lookAt(0,10,0);cam.fov=42}
  cam.aspect=W/Hh;cam.updateProjectionMatrix();const m=Math.round(W*cort);R.setScissorTest(true);R.setViewport(0,0,W,Hh);
  lados.forEach((l,i)=>{R.shadowMap.needsUpdate=!!sombra;R.setScissor(i?m:0,0,i?W-m:m,Hh);R.render(l.sc,cam)});sombra=0}
function tam(){const b=$('palco');W=Math.max(1,b.clientWidth);Hh=Math.max(1,b.clientHeight);O.d=lim(128/Math.min(1,W/Hh)+34,165,330)*(H.trap?.72:H.caa?.62:1);if(R)R.setSize(W,Hh,false);grafico();pedir()}
const cortina=()=>{$('cort').style.left=cort*100+'%';$('cort').setAttribute('aria-valuenow',Math.round(cort*100));pedir()};

// ---------- painel ----------
const nest=(c,q=t)=>{if(c.cv)return{tot:c.cv(q)};const k=Math.min(c.s.length-2,Math.floor(q)),f=q-k,a=c.s[k],b=c.s[k+1],m=n=>a[n]==null||b[n]==null?null:mix(a[n],b[n],f);return{tot:m('tot'),viva:m('viva'),morta:m('morta'),nova:m('nova'),morreu:m('morreu')}};
const quando=()=>{const n=Math.ceil(t-1e-6);if(H.caa&&t>0){const a=Math.floor(t+1e-6);return a<1?'Ano do corte':`${a} ${a===1?'ano':'anos'} depois`}return H.real?String(1986+n):n<1?'Antes':n===1?'Ano do evento':`${n-1} ${n===2?'ano':'anos'} depois`};
// armadilha: porcentagem dos caules típicos que resiste a um fogo baixo; depois do último fogo, o resultado dele
const TF=16,firme=(c,q=t)=>resiste(c.d(q>TF&&c.ev.length===2?TF:q))*100;
function tela(){[['A',0],['B',1]].forEach(([x,i])=>{const c=lados[i].c,v=nest(c),z=c.s[0].tot,b=$('b'+x);if(c.trap){const p=firme(c),e=el('i',null,{className:'v'});e.style.width=p+'%';$('n'+x).textContent=fmt(p,0)+'%';$('t'+x).textContent='caule de '+fmt(c.d(t),0)+' mm';b.replaceChildren(e);return}$('n'+x).textContent=fmt(v.tot/z*100,0)+'%';$('t'+x).textContent=fmt(v.tot)+' t C/ha';
    const p=v.viva==null?[['v',v.tot]]:v.nova!=null?[['v',v.viva-v.nova],['n',v.nova],['m',v.morta]]:[['v',v.viva],['m',v.morta]];b.replaceChildren(...p.map(([k,q])=>{const e=el('i',null,{className:k});e.style.width=Math.min(100,q/z*100)+'%';return e}))});
  let f='';for(const[a,x]of H.f)if(t>=a)f=x;if(fase==='fim'&&t>=fim-.01){const z=lados[1].c.s,r=Math.round(H.res?H.res():H.sep?z[fim].nova/z[fim].morreu*100:z[fim].tot/z[0].tot*100),d=Math.abs(r-chute);f=`${d<=5?'Quase na mosca':d<=15?'Chegou perto':'Longe desta vez'}: você disse ${chute}%, a conta deu ${r}%. ${H.x}`}
  if($('frase').textContent!==f)$('frase').textContent=f;$('t').value=t;$('t').setAttribute('aria-valuetext',quando());grafico()}
const NOME={raso:'corte',fogo:'fogo',corte:'corte',borda:'borda',desmate:'derrubada',volta:'volta'};
function grafico(){const g=$('g'),w=g.clientWidth,h=g.clientHeight;if(!w||!lados[0])return;if(H.sep)return separado(g,w,h);if(H.trap)return preso(g,w,h);const e=8,d=w-10,top=12,ba=h-36,mx=Math.max(1.05,...lados.flatMap(l=>l.c.s.map(s=>s.tot/l.c.s[0].tot))),X=q=>e+(d-e)*(q-ini())/(fim-ini()),Y=p=>ba-(ba-top)*p/mx;
  const lin=(l,ate)=>{const p=[];for(let q=ini();q<ate;q+=l.c.cv?.1:1)p.push(q);p.push(ate);return p.map(q=>`${X(q).toFixed(1)},${Y(nest(l.c,q).tot/l.c.s[0].tot).toFixed(1)}`).join(' ')};
  const evs=[];lados.forEach(l=>l.c.ev.forEach(v=>{if(!evs.some(o=>o.k===v.k&&o.t===v.t))evs.push(v)}));const pou=evs.length<=4;let livre=-99;
  const marcas=evs.map(v=>{const x=X(v.k+.3),nm=NOME[v.t],lab=x-4>livre&&pou;if(lab)livre=x+nm.length*7+2;return`<path d="M${x} ${ba}v7" stroke="var(--B)" stroke-width="3"/>`+(lab?`<text x="${Math.max(0,x-4)}" y="${ba+20}">${nm}</text>`:'')}).join('')+(pou?'':`<text x="${X(0)}" y="${ba+20}">fogo a cada 2 anos</text>`);
  const tx=X(t),meio=lim(tx,40,w-52);
  g.innerHTML=`<path d="M${e} ${Y(1)}H${d}M${e} ${ba}H${d}" stroke="var(--line)"/>${marcas}`+
   `<polyline points="${lin(lados[0],visto)}" fill="none" stroke="var(--A)" stroke-width="3"/><polyline points="${lin(lados[1],visto)}" fill="none" stroke="var(--B)" stroke-width="3"/>`+
   lados.map((l,i)=>(l.c.med||[]).filter(q=>q<=visto).map(q=>`<circle cx="${X(q)}" cy="${Y(l.c.cv(q)/l.c.cv(0))}" r="5" fill="var(--${i?'B':'A'})" stroke="var(--card)" stroke-width="2"/>`).join('')).join('')+
   `<path d="M${tx} ${top-6}V${ba}" stroke="var(--ink)" stroke-width="2"/><circle cx="${tx}" cy="${ba}" r="7" fill="var(--ink)"/>`+
   `<circle cx="${d-3}" cy="${lim(Y(chute/100),top-6,ba)}" r="8" fill="var(--bola)" stroke="var(--ink)" stroke-width="2"/>`+
   `<text x="${meio}" y="${h-1}" text-anchor="middle" style="font-weight:700;fill:var(--ink)">${quando()}</text>`}
// gráfico da história com parcelas separadas: acima da linha, o que cresceu; abaixo, o que morreu
function separado(g,w,h){const c=lados[1].c,e=8,d=w-10,top=16,ba=h-36,mz=c.s[fim].morreu,K=(ba-top)/(mz*1.45),z=top+mz*.45*K,X=q=>e+(d-e)*q/fim,tx=X(t),v=nest(c),q=[];for(let i=0;i<visto;i++)q.push(i);q.push(visto);
  const area=(n,s)=>`M${e} ${z}`+q.map(i=>`L${X(i).toFixed(1)} ${(z+s*K*nest(c,i)[n]).toFixed(1)}`).join('')+`L${X(visto).toFixed(1)} ${z}Z`,sal=q.map(i=>{const n=nest(c,i);return`${X(i).toFixed(1)},${(z+K*(n.morreu-n.nova)).toFixed(1)}`}).join(' '),esq=tx>w*.55,ax=esq?Math.min(tx-8,d-18):tx+8,an=esq?'end':'start',bx='paint-order:stroke;stroke:var(--card);stroke-width:4px;font-weight:700;fill:var(--ink)';
  g.innerHTML=`<path d="${area('nova',-1)}" fill="var(--nova)"/><path d="${area('morreu',1)}" fill="var(--morta)" opacity=".75"/><path d="M${e} ${z}H${d}" stroke="var(--ink)"/><polyline points="${sal}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-dasharray="5 4"/>`+
   `<path d="M${tx} ${top-8}V${ba}" stroke="var(--ink)" stroke-width="2"/><circle cx="${tx}" cy="${ba}" r="7" fill="var(--ink)"/><circle cx="${d-3}" cy="${lim(z-K*mz*chute/100,top-8,z)}" r="8" fill="var(--bola)" stroke="var(--ink)" stroke-width="2"/>`+
   (t>0?`<text x="${ax}" y="${top+2}" text-anchor="${an}" style="${bx}">cresceu a mais ${fmt(v.nova)}</text><text x="${ax}" y="${ba-4}" text-anchor="${an}" style="${bx}">morreu a mais ${fmt(v.morreu)} t C/ha</text>`:'')+
   `<text x="${lim(tx,40,w-52)}" y="${h-12}" text-anchor="middle" style="font-weight:700;fill:var(--ink)">${quando()}</text>`}
// gráfico da armadilha: grossura do caule típico nos dois lados
function preso(g,w,h){const e=8,d=w-10,top=10,ba=h-36,X=q=>e+(d-e)*q/fim,Y=m=>ba-(ba-top)*m/68,tx=X(t),lin=c=>{const p=[];for(let q=0;q<visto;q+=.1)p.push(q);p.push(visto);return p.map(q=>`${X(q).toFixed(1)},${Y(c.d(q)).toFixed(1)}`).join(' ')};
  g.innerHTML=`<path d="M${e} ${ba}H${d}" stroke="var(--line)"/><path d="M${e} ${Y(46.3)}H${d}" stroke="var(--mut)" stroke-dasharray="5 4"/><text x="${e}" y="${Y(46.3)-6}">46 mm: metade resiste ao fogo</text>`+
   lados.map((l,i)=>l.c.ev.map(v=>`<path d="M${X(v.k)} ${ba+1+i*5}v5" stroke="var(--${i?'B':'A'})" stroke-width="3"/>`).join('')+`<polyline points="${lin(l.c)}" fill="none" stroke="var(--${i?'B':'A'})" stroke-width="3" stroke-linejoin="round"/>`).join('')+
   `<path d="M${tx} ${top-4}V${ba}" stroke="var(--ink)" stroke-width="2"/><circle cx="${tx}" cy="${ba}" r="7" fill="var(--ink)"/><text x="${lim(tx,40,w-52)}" y="${h-8}" text-anchor="middle" style="font-weight:700;fill:var(--ink)">${quando()}</text>`}
const ini=()=>H.ini||0;
function botoes(){$('pal').hidden=fase!=='palpite';$('linha').hidden=fase==='palpite';$('play').textContent=fase==='palpite'?'Soltar o tempo':toca?'Pausar':t>=fim?'Ver de novo':'Continuar'}
function acaba(){toca=false;fase='fim';t=fim;visto=fim;botoes();sujo=true;pedir()}
function carrega(h){toca=false;H=h;fase='palpite';lados.forEach(descarta);lados[0]=cria(h.A[1]);lados[1]=cria(h.B[1]);fim=h.B[1].s.length-1;t=visto=ini();$('t').min=t;$('t').max=fim;$('hn').textContent=h.n;$('pq').textContent=h.pal||'Dê um palpite: quanto carbono sobra no lado direito, no fim?';{const f=FONTES[h.id],p=(r,v)=>v?[r+' ',...v.flatMap(([n,u],i)=>[...(i?[', ']:[]),el('a',n,{href:u,target:'_blank',rel:'noopener'})])]:[];$('fonte').replaceChildren(el('b','Fonte:'),...p('',f.b),...p(' · Leia também:',f.l))}$('lv').textContent=h.trap?'caules que resistem a um fogo baixo':h.sep?'sobreviveu':'plantas vivas';document.querySelectorAll('.soC').forEach(x=>x.hidden=!!(h.trap||h.caa));$('ch').max=h.pal?100:120;$('ln').hidden=!h.sep;$('eA').textContent=h.A[0];$('eB').textContent=h.B[0];
  $('leg').style.visibility=h.real?'hidden':'';chute=50;$('ch').value=50;$('o').textContent='50%';cort=.5;cortina();botoes();tam();sujo=true;pedir()}
$('ch').oninput=e=>{chute=+e.target.value;$('o').textContent=chute+'%';grafico()};
$('t').oninput=e=>{toca=false;const v=+e.target.value;t=fase==='fim'?v:Math.min(v,visto);e.target.value=t;sujo=true;botoes();pedir()};
$('play').onclick=()=>{if(t>=fim)t=ini();if(fase==='palpite')fase='tempo';toca=!toca;antes=performance.now();botoes();sujo=true;pedir()};
$('prox').onclick=$('hist').onclick=()=>abre('fH');$('info').onclick=()=>abre('fI');
$('pe').onclick=()=>{pe=!pe;$('pe').setAttribute('aria-pressed',pe);$('pe').textContent=pe?'De cima':'A pé';pedir()};
let foco;function abre(i){toca=false;botoes();foco=document.activeElement;if(i==='fH'){const b=h=>{const x=el('button');x.append(el('b',h.n),el('span',h.d));x.setAttribute('aria-current',h===H);x.onclick=()=>{fecha();carrega(h)};return x};$('lista').replaceChildren(el('h3','Medido em campo na Amazônia'),...HIST.filter(h=>h.sep).map(b),el('h3','Medido em campo no Cerrado'),...HIST.filter(h=>h.trap).map(b),el('h3','Medido em campo na Caatinga'),...HIST.filter(h=>h.caa).map(b),el('h3','Com as equações da CCAL'),...HIST.filter(h=>!h.real&&!h.sep&&!h.trap&&!h.caa).map(b),el('h3','Pixels reais, calculados pela CCAL'),...HIST.filter(h=>h.real).map(b))}$(i).hidden=false;$(i).querySelector('[data-x]').focus()}
function fecha(){document.querySelectorAll('.folha').forEach(f=>f.hidden=true);if(foco)foco.focus()}
document.querySelectorAll('.folha').forEach(f=>f.onclick=e=>{if(e.target===f||e.target.closest('[data-x]'))fecha()});addEventListener('keydown',e=>{if(e.key==='Escape')fecha()});
const dd=new Map(),cv=$('c');cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);dd.set(e.pointerId,[e.clientX,e.clientY])};cv.onpointerup=cv.onpointercancel=e=>dd.delete(e.pointerId);
cv.onpointermove=e=>{const a=dd.get(e.pointerId);if(!a)return;const dx=e.clientX-a[0],dy=e.clientY-a[1];
  if(dd.size===1){if(pe){P.yaw-=dx*.006;P.pit=lim(P.pit+dy*.005,-.6,1.2)}else{O.az-=dx*.007;O.el=lim(O.el+dy*.006,.08,1.45)}}
  else if(!pe){const o=[...dd].find(([i])=>i!==e.pointerId)[1],p=Math.hypot(a[0]-o[0],a[1]-o[1]),q=Math.hypot(e.clientX-o[0],e.clientY-o[1]);if(q>10)O.d=lim(O.d*p/q,50,380)}
  dd.set(e.pointerId,[e.clientX,e.clientY]);pedir()};
cv.addEventListener('wheel',e=>{e.preventDefault();O.d=lim(O.d*Math.exp(e.deltaY*.0012),50,380);pedir()},{passive:false});
const cb=$('cort');cb.onpointerdown=e=>cb.setPointerCapture(e.pointerId);cb.onpointermove=e=>{if(!cb.hasPointerCapture(e.pointerId))return;const b=$('palco').getBoundingClientRect();cort=lim((e.clientX-b.left)/b.width,.03,.97);cortina()};
cb.onkeydown=e=>{const k={ArrowLeft:-.05,ArrowRight:.05}[e.key];if(k){e.preventDefault();cort=lim(cort+k,.03,.97);cortina()}};
try{R=new T.WebGLRenderer({canvas:cv,antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,1.75));R.shadowMap.enabled=true;R.shadowMap.autoUpdate=false;R.shadowMap.type=T.PCFShadowMap}catch(_){$('palco').append(el('p','Este aparelho não abriu a maquete 3D. O gráfico e os números seguem funcionando.',{className:'et'}))}
const ro=new ResizeObserver(tam);ro.observe($('palco'));ro.observe($('g'));carrega(HIST[0]);tam();

