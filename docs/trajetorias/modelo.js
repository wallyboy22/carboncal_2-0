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
export function real(serie,ev,volta){const t0=serie[0],pd=ev.find(e=>e.t==='desmate');
  return{ev,s:serie.map((v,i)=>pd&&i>pd.k?{tot:v,a:0,f:v/t0}:{tot:v,a:v/t0}),volta}}
