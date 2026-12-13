/* Contas das histórias. Estoques em t C/ha ao fim de cada passo anual; o passo 0 é o instante antes do evento.
   Equações: CCAL Módulo 3 (fogo, corte, regeneração) e Módulo 4 (borda), como descritas em processos.html. */
export const FLOR={a:133.92,b:13.39,c:10.85,l:7.73}; // QCN retificada, pixel no Acre (-7.359998, -73.366736)
export const SAV={a:10.61,b:22.49,c:1.14,l:2.66};    // QCN retificada, pixel em Goiás (-15.514598, -47.723365)
const R=[0,.104,.080,.060,.044,.032,.023,.016,.011,.008,.006,.004,.003,.002,.001,.001,.001];
const ponto=(viva,morta,a,x={})=>({viva,morta,tot:viva+morta,a,...x});
export function intacta(p,T){return{ev:[],s:Array.from({length:T+1},()=>ponto(p.a+p.b,p.c+p.l,1))}}
export function fogoFloresta(ks,T){const p=FLOR,s=[ponto(p.a+p.b,p.c+p.l,1)];let a=p.a,d=p.c+p.l,tsf=-1,n=0;
  for(let k=0;k<T;k++){const q=ks.includes(k);let comb=0;
    if(tsf<0&&!q){s.push(s[k]);continue}
    tsf++;const r=R[tsf]||0;
    if(q){n++;comb=n===1?p.l*.683+p.c*.643:d*(.243*.683+.757*.824)}
    const d2=(d+a*r+a*.03-comb)*.81;a*=1-r;d=d2;if(q)tsf=0;
    s.push(ponto(a+p.b,d,a/p.a))}
  return{ev:ks.map(k=>({k,t:'fogo'})),s}}
export function fogoSavana(ks,T){const p=SAV,s=[ponto(p.a+p.b,p.c+p.l,1)];let a=p.a,n=0,ult=-99;
  for(let k=0;k<T;k++){const x={};if(ks.includes(k)){n++;const i=k-ult;ult=k;const sev=(n<3?1:n<5?2:n<7?3:4)+(i<4?4:i<7?3:i<10?2:1);
      x.sai=x.volta=p.l*.873+a*.26*.873+p.c*.459;a*=1+(sev<=3?.021:sev<=6?-.004:-.02)}
    s.push(ponto(a+p.b,p.c+p.l,a/p.a,x))}
  return{ev:ks.map(k=>({k,t:'fogo'})),s,sav:1}}
export function corte(ks,T){const p=FLOR,s=[ponto(p.a+p.b,p.c+p.l,1)];let a=p.a,n=0;
  for(let k=0;k<T;k++){if(ks.includes(k)){n++;a*=1-.196*Math.exp(-.0782*(n-1))}s.push(ponto(a+p.b,p.c+p.l,a/p.a))}
  return{ev:ks.map(k=>({k,t:'corte'})),s}}
export function borda(T){const p=FLOR,s=[];for(let y=0;y<=T;y++){const f=1-.22518*y/(y+1.615);s.push(ponto(p.a,0,1));s[y]=ponto(p.a*f,0,f)}return{ev:[{k:0,t:'borda'}],s,borda:1}}
export function desmata(volta,T){const p=FLOR,t0=p.a+p.b+p.c+p.l,s=[ponto(p.a+p.b,p.c+p.l,1)];let e=0,id=0;
  for(let k=0;k<T;k++){if(k>=volta){id++;e=Math.min(t0,e+(id<20?4.7841:1.1698))}s.push(ponto(e,0,0,{f:e/t0}))}
  return{ev:[{k:0,t:'desmate'},{k:volta,t:'volta'}],s}}
/* Morte e crescimento separados depois de um fogo: Silva et al. 2020 (Environ. Res. Lett. 15, 114023), eqs. 2, 3, 4 e 6,
   com biomassa x 0,5 = carbono. Morte: 22,4 Mg/ha/ano a mais, caindo 0,32 ao ano. Combustão: 33,64 Mg CO2/ha. Crescimento: c = 17,9;
   máximo e taxa (12,26 t C/ha; 0,328) ajustados para dar a captura publicada (45,0 em 30 anos, pico de 5,59 Mg CO2/ha/ano).
   Decomposição de 0,17 ao ano. Valores absolutos, aplicados ao pixel do Acre. */
export function fogoSeparado(T){const p=FLOR,s=[];for(let k=0;k<=T;k++){const y=k,m=35*(1-Math.exp(-.32*y)),g=k?12.26*(1-Math.exp(-.328*y))**17.9:0,
    n=74.667*(Math.exp(-.17*y)-Math.exp(-.32*y)),morta=p.c+p.l+n-(k?9.17*Math.exp(-.17*y):0),viva=p.a+p.b-m+g;
    s.push({viva,morta,nova:g,morreu:m,tot:viva+morta,a:1-m/p.a,f:g/12.26})}
  return{ev:[{k:0,t:'fogo'}],s,sep:1,giro:1}}
/* Armadilha do fogo: Hoffmann & Solbrig 2003 (For. Ecol. Manage. 180, 273-286), Roupala montana, fogo baixo (chamas < 2 m).
   Medido: chance de o caule de d mm perder a parte aérea (apêndice B) e rebrota das árvores em 1 ano (máximos de 8 a 15 mm; aqui, 8).
   Estimado: o engrossamento, com os tetos citados no texto: 2 mm/ano até 20 mm e 4 mm/ano depois. É o caso mais rápido. Sem morte da planta inteira. */
export const resiste=d=>d<=0?0:1-1/(1+Math.exp(-12.476+7.492*Math.log10(d)));
export const engrossa=(d,anos)=>{const n=Math.max(0,(20-d)/2);return anos<=n?d+2*anos:Math.max(d,20)+4*(anos-n)};
export const rebrota=anos=>anos<1?8*Math.max(0,anos):engrossa(8,anos-1);
export function armadilha(ks,T){return{ev:ks.map(k=>({k,t:'fogo'})),sav:1,trap:1,s:Array.from({length:T+1},()=>({tot:1,a:1})),
  // caule da árvore típica: o desfecho mais provável em cada fogo
  d(t){let ini=15,tk=null;const v=q=>tk==null?engrossa(ini,q):rebrota(q-tk);for(const k of ks){if(t<=k+.3)break;if(resiste(v(k+.3))<.5)tk=k}return v(t)}}}
/* Caatinga cortada rente ao chão, com e sem queima: Sampaio et al. 1998, Serra Talhada (PE). Biomassa aérea medida (Mg/ha):
   73,8 antes; sem queima 6,67 aos 2 anos e 29,7 aos 6; queima mais forte 3,60 e 16,8. Carbono = 0,47 da biomassa.
   Entre as medições, curva de potência que passa pelos dois pontos. Queima: 93% da massa cortada (Sampaio et al. 1993, resumo). */
export function caatinga(queima){const z=73.8*.47,b2=(queima?3.6:6.67)*.47,b6=(queima?16.8:29.7)*.47,e=Math.log(b6/b2)/Math.log(3),cv=q=>Math.max(z*(1-q/.3),b6*Math.pow(Math.max(0,q)/6,e));
  return{ev:[{k:0,t:'raso'},...(queima?[{k:.4,t:'fogo'}]:[])],caa:1,queima,cv,med:[2,6],s:Array.from({length:7},(_,k)=>({tot:cv(k),a:1}))}}
export function real(serie,ev,volta){const t0=serie[0],pd=ev.find(e=>e.t==='desmate');
  return{ev,s:serie.map((v,i)=>pd&&i>pd.k?{tot:v,a:0,f:v/t0}:{tot:v,a:v/t0}),volta}}
