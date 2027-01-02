(()=>{
'use strict';
// szanse na kazda karte w paczce
const RAR=[['z','Zwykła','#aeb6c0',55],['n','Niepospolita','#4ade80',28],['r','Rzadka','#4aa8ff',12],['e','Epicka','#b565ff',4],['l','Legendarna','#f7c948',.8],['m','Mityczna','#ff2d55',.17],['s','Sekretna','#ffd9ae',.025],['x','Klisza','#ff6a5e',.005]];
const COST=90,UP=[0,6,15,40,110,300];   // cena paczki, ceny ulepszaczy w luskach (na rzadkosc 1..5)
// rodzaje paczek: nazwa, kolor, szansa, liczba kart; lepsza paczka ujawnia sie dopiero przy otwieraniu
const PQ=[['Zwykła paczka','#aeb6c0',88,1],['Epicka paczka','#b565ff',10,2],['Legendarna paczka','#f7c948',2,5]],HOT=9;
const $=id=>document.getElementById(id);
const rnd=(a,b)=>a+Math.random()*(b-a);
function pick(list,w){let x=Math.random()*list.reduce((s,i)=>s+(w(i)||0),0);for(const i of list)if((x-=w(i)||0)<0)return i;return list[list.length-1]}
const VAL=[10,25,60,150,500,1500,5000,8000],MULT={n:1,t:2,u:5};
// serie = paczki; gatunki: pre = przedrostek plikow i kluczy zapisu (bass bez przedrostka, zeby stare kolekcje zostaly)
const SER=[{n:'Obiektyw',d:'Zdjęcia ryb z bliska: bass, sum, arapaima, szczupak, marlin, pstrąg i płaszczka. W głębi krąży rekin.',on:1},{n:'Talia',d:'Stare karty do gry z rybami: miecznik, jesiotr, karp, nerka i błazenek jako Joker.',on:1},{n:'Chrom i diament',d:'Czarne ryby w ostrym fleszu, brokat i płynny chrom.'},{n:'Fala',d:'Rysunek z linii, które naprawdę płyną.'},{n:'Kolor',d:'Dziwne zdjęcia z kliszy: jedna ryba, jeden kolor.'}];
const SP={bass:{ser:0,pre:'',name:'Bass z Guadalupe',kg:{n:[.35,.88],t:[.9,1.34],u:[1.35,1.5]}},
  sum:{ser:0,pre:'sum-',name:'Sum czerwonoogonowy',kg:{n:[14,48],t:[50,79],u:[80,92]}},
  ara:{ser:0,pre:'ara-',name:'Arapaima',kg:{n:[38,112],t:[120,176],u:[180,196]}},
  szcz:{ser:0,pre:'szcz-',name:'Szczupak',kg:{n:[1,7.9],t:[8,14.8],u:[15,18]}},
  marl:{ser:0,pre:'marl-',name:'Marlin błękitny',kg:{n:[60,248],t:[250,478],u:[480,620]}},
  pst:{ser:0,pre:'pst-',name:'Pstrąg potokowy',kg:{n:[.15,.95],t:[1,2.4],u:[2.5,5]}},
  pla:{ser:0,pre:'pla-',name:'Płaszczka',kg:{n:[15,89],t:[90,159],u:[160,230]}},
  mie:{ser:1,pre:'mie-',name:'Miecznik',kg:{n:[40,249],t:[250,439],u:[440,530]}},
  jes:{ser:1,pre:'jes-',name:'Jesiotr',kg:{n:[15,89],t:[90,159],u:[160,200]}},
  kar:{ser:1,pre:'kar-',name:'Karp królewski',kg:{n:[3,19.9],t:[20,34.9],u:[35,45]}},
  ner:{ser:1,pre:'ner-',name:'Nerka',kg:{n:[1.5,4.9],t:[5,6.4],u:[6.5,7]}},
  bla:{ser:1,pre:'bla-',name:'Błazenek',kg:{n:[.05,.14],t:[.15,.2],u:[.21,.25]}}};
// Chase Card: rekiny nie maja rzadkosci ani wagi; zapis osobno (S.rek), zeby nie mieszaly sie z kartami ryb
const REK=[['Żarłacz biały','Kliknij w niebo'],['Żarłacz błękitny','Kliknij w wodę'],['Żarłacz tygrysi','Rozchyl trawę myszką'],['Liksa','Przejedź po niej myszką'],['Rekin polarny','Zetrzyj szron'],['Rekin młot','Rusz myszką'],['Rekin wielorybi','Sypnij plankton'],['Kosogon','Kliknij'],['Wobbegong','Kliknij'],['Rekin goblin','Kliknij, żeby błysnąć fleszem']],REK_P=.004,REK_PTS=2000,REK_SER=0;
const rekSrc=i=>`catchit/mini/rek-${i}.webp?v=33`,rekHave=()=>Object.keys(S.rek||{}).length;
function shark(){   // najpierw komplet bez powtorek, potem powtorka = punkty
  const R=S.rek=S.rek||{},left=REK.map((_,i)=>i).filter(i=>!R[i]),i=(left.length?left:REK.map((_,i)=>i))[Math.floor(Math.random()*(left.length||REK.length))],first=!R[i];
  if(first)R[i]={n:1,d:stamp(),nr:'#0001'};else{R[i].n++;S.pts+=REK_PTS}
  return {i,first,name:REK[i][0]};
}
const allKinds=()=>Object.keys(SP).length*8;
const key=c=>SP[c.sp||'bass'].pre+c.r,unkey=k=>{const i=k.indexOf('-');return i<0?{sp:'bass',r:k}:{sp:k.slice(0,i),r:k.slice(i+1)}};
/* ---------- zapis (kolekcja z poprzednich wersji zostaje) ---------- */
let test=false;
const KEY=()=>test?'catchit.test':'catchit.v1';
const fresh=()=>({pts:300,casts:0,col:{},nr:{}});
const mem={};
function load(){
  try{const x=JSON.parse(localStorage.getItem(KEY()));if(x&&x.col)return Object.assign(fresh(),x)}catch(e){}
  return mem[KEY()]||fresh();
}
let S=load();
function migrate(){   // zapis sprzed rekordow: odtworz je z kolekcji
  if(!S.packs){   // v0.29: skrzynki -> paczki; darmowe skrzynki zamieniaja sie w paczki
    S.packs=1;S.sc=S.sc||0;S.it=S.it||{};S.fp=(S.fp||0)+(S.gift||0)*2+(S.giftF||0);S.gift=S.giftF=0;S.free={n:FREE_MAX,t:Date.now()};
  }
  if(!S.one){   // v0.32: paczki po 1 karcie; zapas darmowych liczy sie potrojnie, licznik gwarancji przechodzi w goraczke
    S.one=1;S.fp=(S.fp||0)*3;if(S.free)S.free.n=Math.min(FREE_MAX,S.free.n*3);S.hot=Math.min(HOT,S.pity||0);delete S.pity;
  }
  if(S.hits)return;S.hits={};S.rec={};
  for(const [k,slot] of Object.entries(S.col)){const {sp,r}=unkey(k);S.hits[r]=(S.hits[r]||0)+(slot.count||0);
    for(const [tier,e] of Object.entries(slot.best))record({sp,r,tier,kg:e.kg,d:e.d})}
}
const save=()=>{mem[KEY()]=S;try{localStorage.setItem(KEY(),JSON.stringify(S))}catch(e){}};
const night=()=>{const h=new Date().getHours();return h>=22||h<6},weekend=()=>[0,6].includes(new Date().getDay()),morning=()=>{const h=new Date().getHours();return h>=5&&h<10};   // Nocny lowca: poza Rejsem liczy sie prawdziwa godzina
const idx=r=>RAR.findIndex(a=>a[0]===r),pc=v=>String(v).replace('.',',')+'%';
// cechy zalezne od czasu zdobycia karty; liczba takich powtorek siedzi w zapisie jako b
const BON={szcz:['night',1.3],pst:['morn',1.3],pla:['wknd',1.4]},bonus=c=>{const b=BON[c.sp||'bass'];return b&&c[b[0]]?b[1]:1};
// cena sprzedazy razem z cecha gatunku; dup = to byla powtorka
function value(c){
  const sp=c.sp||'bass';let v=VAL[idx(c.r)]*MULT[c.tier];
  if(sp==='bass'&&c.dup)v*=1.25;if(sp==='sum'&&c.tier!=='n')v*=1.25;if(sp==='ara')v+=15;v*=bonus(c);if(sp==='marl'&&c.kg)v*=1+.5*Math.max(0,Math.min(1,(c.kg-60)/560));
  if(c.x2)v*=2;
  return Math.round(v);
}
/* ---------- darmowe paczki, gwarancja, zlota chwila, poziom, seria dni ---------- */
const FREE_MAX=9,FREE_MS=20*60e3,GOLD_P=.01,GOLD_N=4,STREAK=[30,45,60,90,120,150,0];
const TITLES=['Żółtodziób','Amator','Spławikowy','Wędkarz','Łowca','Szyper','Kapitan','Legenda jeziora'];
function freeLeft(){
  const now=Date.now(),f=S.free||(S.free={n:FREE_MAX,t:now});
  if(f.t>now)f.t=now;   // cofniety zegar
  const k=Math.floor((now-f.t)/FREE_MS);if(k>0){f.n=Math.min(FREE_MAX,f.n+k);f.t+=k*FREE_MS}
  if(f.n>=FREE_MAX)f.t=now;
  return f.n;
}
const gratis=()=>freeLeft()+(S.fp||0);
const cost=n=>COST*Math.max(0,n-gratis());
const afford=n=>S.pts>=cost(n);
function pay(n){S.pts-=cost(n);const a=Math.min(n,S.fp||0);S.fp=(S.fp||0)-a;S.free.n-=Math.min(n-a,freeLeft())}
const level=()=>{let l=1,x=S.xp||0;while(x>=50*l){x-=50*l;l++}return {l,x,need:50*l,title:TITLES[Math.min(TITLES.length-1,Math.floor((l-1)/3))]}};
function gain(n){
  const a=level().l;S.xp=(S.xp||0)+n;const b=level();
  for(let l=a+1;l<=b.l;l++){S.pts+=25*l;toast(`⬆️ Poziom ${l} (${b.title}): +${25*l} pkt`)}
}
let toastQ=[],toastOn=false,toastHold=false;   // w czasie otwierania paczek komunikaty czekaja
function toast(t){toastQ.push(t);if(!toastOn&&!toastHold)nextToast()}
function nextToast(){
  const t=toastHold?undefined:toastQ.shift(),el=$('toast');toastOn=!!t;el.hidden=!t;if(!t)return;
  el.textContent=t;tone(1047,.25,.07,'triangle');tone(1568,.35,.07,'triangle',.1);setTimeout(nextToast,2800);
}
const dayKey=(back=0)=>{const d=new Date();d.setDate(d.getDate()-back);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
function streak(){
  const s=S.streak||{d:'',n:0},done=s.d===dayKey(),n=done?s.n:s.d===dayKey(1)?s.n%7+1:1;
  return {n,done};
}
function claimStreak(){
  const {n,done}=streak();if(done)return;
  if(n===7)S.fp=(S.fp||0)+6;else S.pts+=STREAK[n-1];
  S.streak={d:dayKey(),n};
}

/* ---------- zadania dzienne, rekordy, komplety ---------- */
const QUESTS=[
 {id:'o10',n:'Zdobądź 6 kart z paczek',k:'open',need:6,pts:100},
 {id:'r1',n:'Traf kartę Rzadką lub lepszą',k:'rare',need:1,pts:80},
 {id:'s5',n:'Sprzedaj 5 kart',k:'sell',need:5,pts:60},
 {id:'t1',n:'Zdobądź Trofeum albo Unikat',k:'big',need:1,pts:80},
 {id:'p3',n:'Otwórz 3 płatne paczki',k:'paid',need:3,pts:60},
 {id:'g3',n:'Zdobądź 3 różne gatunki',k:'sp',need:3,pts:70}];
const SETS=[{id:'basic',n:'Komplet podstawowy (Zwykła do Epickiej)',r:['z','n','r','e'],pts:500},{id:'full',n:'Pełny komplet (Zwykła do Sekretnej)',r:['z','n','r','e','l','m','s'],pts:5000}];
const today=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
function daily(){
  if(!S.daily||S.daily.d!==today())S.daily={d:today(),p:{},sp:{},got:{}};
  return S.daily;
}
function todays(){   // trzy zadania, te same dla calego dnia
  let h=0;for(const c of daily().d)h=(h*31+c.charCodeAt(0))>>>0;
  const pool=QUESTS.slice(),out=[];while(out.length<3){out.push(pool.splice(h%pool.length,1)[0]);h=(h*7919+13)>>>0}
  return out;
}
const prog=q=>{const d=daily();return Math.min(q.need,q.k==='sp'?Object.keys(d.sp).length:d.p[q.k]||0)};
const count=(k,n=1)=>{const d=daily();d.p[k]=(d.p[k]||0)+n};
function record(c){
  S.hits=S.hits||{};S.rec=S.rec||{};
  const sp=c.sp||'bass',old=S.rec[sp];
  if(!old||c.kg>old.kg)S.rec[sp]={kg:c.kg,r:c.r,tier:c.tier,d:c.d};
}
function track(c,price){
  record(c);S.hits[c.r]=(S.hits[c.r]||0)+1;
  count('open');if(idx(c.r)>=2)count('rare');if(c.tier!=='n')count('big');daily().sp[c.sp||'bass']=1;
}
const owns=(sp,r)=>{const slot=S.col[SP[sp].pre+r];return !!slot&&Object.keys(slot.best).length>0};
const setDone=(sp,s)=>s.r.every(r=>owns(sp,r));
const waiting=()=>(streak().done?0:1)+todays().filter(q=>prog(q)>=q.need&&!daily().got[q.id]).length+
  Object.keys(SP).reduce((a,sp)=>a+SETS.filter(s=>setDone(sp,s)&&!(S.claim||{})[sp+s.id]).length,0);
function rewards(){
  const {n,done}=streak(),box=$('streak');
  box.innerHTML=STREAK.map((p,i)=>`<li class="${i+1<n||(done&&i+1===n)?'got':i+1===n?'now':''}"><small>Dzień ${i+1}</small><b>${p||'🎁'}</b></li>`).join('');
  $('streakBtn').disabled=done;
  $('streakBtn').textContent=done?'Odebrane, wróć jutro':n===7?'Odbierz 6 darmowych paczek':`Odbierz ${STREAK[n-1]} pkt`;
  const item=(title,sub,done,got,pts,claim)=>{
    const li=document.createElement('li');li.className='task'+(got?' got':'');
    li.innerHTML=`<div><b>${title}</b><small>${sub}</small></div>`;
    const b=document.createElement('button');b.type='button';b.className='pill';b.textContent=got?'Odebrane ✓':`Odbierz ${pts} pkt`;b.disabled=got||!done;
    b.onclick=()=>{claim();S.pts+=pts;save();tone(880,.2,.08,'triangle');tone(1320,.3,.08,'triangle',.1);ui();rewards()};li.append(b);return li;
  };
  $('quests').replaceChildren(...todays().map(q=>item(q.n,`${prog(q)}/${q.need}`,prog(q)>=q.need,!!daily().got[q.id],q.pts,()=>{daily().got[q.id]=1})));
  const sets=[];
  for(const sp of Object.keys(SP))for(const s of SETS){
    const have=s.r.filter(r=>owns(sp,r)).length,got=!!(S.claim||{})[sp+s.id];
    sets.push(item(`${SP[sp].name}`,`${s.n}: ${have}/${s.r.length}`,have===s.r.length,got,s.pts,()=>{(S.claim=S.claim||{})[sp+s.id]=1}));
  }
  $('sets').replaceChildren(...sets);
}
/* ---------- losowanie paczki ---------- */
const TW={n:90,t:9,u:1};
function roll(ser,min,force){
  const r=force||pick(RAR,a=>idx(a[0])>=min?a[3]:0)[0];
  let tier=(test&&$('tTier').value)||pick(['n','t','u'],t=>TW[t]);if(tier==='u'&&idx(r)<2)tier='t';if(r==='x')tier='n';
  const list=Object.keys(SP).filter(k=>SP[k].ser===ser),want=test&&$('tSp').value,sp=list.includes(want)?want:pick(list,()=>1);
  return {sp,r,tier,night:night(),morn:morning(),wknd:weekend(),kg:weigh(sp,tier),p:pc(+(RAR[idx(r)][3]/list.length).toFixed(3))};
}
const weigh=(sp,tier)=>{const k=rnd(...SP[sp].kg[tier]);return +k.toFixed(k<2?2:1)};
function number(c){const k=key(c);S.nr[k]=(S.nr[k]||0)+1;c.nr='#'+String(S.nr[k]).padStart(4,'0')}
function take(c){number(c);const slot=S.col[key(c)];c.first=!slot||!Object.keys(slot.best).length;add(c);track(c)}
/* n paczek z serii; kazda to tablica kart od najslabszej do najmocniejszej */
function openPacks(ser,n){
  if(!afford(n)||!SER[ser].on)return null;
  const paid=Math.max(0,n-gratis());pay(n);const out=[];
  for(let i=0;i<n;i++){
    const f=test?$('force').value:'',tq=test?$('tPq').value:'',q=tq?+tq:PQ.indexOf(pick((S.hot||0)>=HOT?PQ.slice(1):PQ,a=>a[2])),m=PQ[q][3],cs=[];
    for(let j=0;j<m;j++)cs.push(roll(ser,q&&j===m-1?q+1:0,f));
    S.hot=q?0:Math.min(HOT,(S.hot||0)+1);cs.q=q;
    const x2=S.gold>0;if(x2)S.gold--;else if(Math.random()<GOLD_P){S.gold=GOLD_N;toast(`✨ Złota chwila! ${GOLD_N} następne paczki: podwójna cena powtórek`)}
    cs.sort((a,b)=>idx(a.r)-idx(b.r));
    for(const c of cs){if(x2)c.x2=true;Object.assign(c,{d:stamp(),net:'Paczka '+SER[ser].n});take(c)}
    if(ser===REK_SER&&(test&&$('tRek').value||Math.random()<REK_P))cs.rek=shark();
    S.casts++;gain(8);out.push(cs);
  }
  if(paid)count('paid',paid);save();ui();return out;
}
let ac;
function tone(f,d,v=.08,type='square',delay=0){
  if(muted)return;ac=ac||new AudioContext();ac.resume();
  const t=ac.currentTime+delay,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;
  g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)
}
let muted=false;try{muted=localStorage.getItem('catchit.mute')==='1'}catch(e){}
const cache={};
const mini=c=>key(c)+(SP[c.sp].ser||c.r==='x'?'n':c.tier);
const src=c=>`catchit/mini/${mini(c)}.webp?v=34`;
const thumb=c=>{const k=mini(c);return cache[k]=cache[k]||new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>{delete cache[k];no()};i.src=src(c)})};
async function card(c){
  const [img]=await Promise.all([thumb(c),OKAZ.ready]);
  const cv=document.createElement('canvas');cv.width=540;cv.height=720;const x=cv.getContext('2d');x.drawImage(img,0,0,540,720);
  OKAZ.draw(x,540,c.r,Object.assign({},OKAZ.sample(c.r,c.tier,c.sp||'bass'),c));
  return cv.toDataURL('image/webp',.85);
}
const stamp=()=>{const n=new Date(),p=v=>String(v).padStart(2,'0');return `${p(n.getDate())}.${p(n.getMonth()+1)}.${n.getFullYear()}, ${p(n.getHours())}:${p(n.getMinutes())}`};
for(const r of RAR)$('force').add(new Option(r[1],r[0]));
/* u = ile sztuk pochodzi z ulepszania: sprzedaja sie po cenie nizszej rzadkosci */
function add(c,up){
  const k=key(c),slot=S.col[k]||(S.col[k]={count:0,best:{}}),old=slot.best[c.tier];
  c.dup=!!old;
  const n=(old?old.n||1:0)+1,u=(old&&old.u||0)+(up?1:0),b=(old&&old.b||0)+(!up&&bonus(c)>1?1:0),mine={kg:c.kg,d:c.d,nr:c.nr,net:c.net,p:c.p};
  slot.best[c.tier]=Object.assign(old&&old.kg>=c.kg?old:mine,{n},u?{u}:{},b?{b}:{});slot.count++;
}
const plain=e=>Math.min((e.n||1)-1,(e.n||1)-(e.u||0));   // ile powtorek idzie po pelnej cenie
const lower=c=>({...c,r:RAR[Math.max(0,idx(c.r)-1)][0]});
// sprzedaz k powtorek z jednego miejsca; zwraca punkty
const withBon=c=>{const b=BON[c.sp];return b?{...c,[b[0]]:1}:c};
function sellSpare(kk,tier,k,x2,one){   // one = konkretna karta z otwarcia
  const slot=S.col[kk],e=slot&&slot.best[tier];if(!e)return 0;k=Math.min(k,(e.n||1)-1);if(k<=0)return 0;
  const c={...unkey(kk),tier,dup:true,x2},a=Math.min(k,plain(e)),b=k-a,w=Math.min(a,one&&bonus(one)===1?0:e.b||0);e.n-=k;if(b)e.u-=b;if(w)e.b-=w;slot.count-=k;
  const v=w*value(withBon(c))+(a-w)*value(c)+b*value(lower(c));if(e.b>e.n)e.b=e.n;S.pts+=v;count('sell',k);return v;
}
const spareOf=(kk,tier)=>{const e=S.col[kk].best[tier],d=(e.n||1)-1,a=plain(e),c={...unkey(kk),tier,dup:true};const w=Math.min(a,e.b||0);return d>0?w*value(withBon(c))+(a-w)*value(c)+(d-a)*value(lower(c)):0};
const spareSum=()=>extra().reduce((a,x)=>a+spareOf(x.r,x.tier),0);
// powtorki z jednego otwarcia
const batchOf=cs=>cs.filter(c=>c.dup&&!c.sold&&S.col[key(c)]&&(S.col[key(c)].best[c.tier]||{}).n>1);
const batchValue=cs=>{const left={};return batchOf(cs).reduce((a,c)=>{const k=key(c)+c.tier;left[k]=left[k]??S.col[key(c)].best[c.tier].n-1;return left[k]-->0?a+value({...c,kg:0}):a},0)};
function sellBatch(cs){let v=0;for(const c of batchOf(cs)){v+=sellSpare(key(c),c.tier,1,c.x2,c);c.sold=true}save();ui();return v}
/* ---------- ulepszanie: luski z lowienia w Rejsie ---------- */
const spares=kk=>{const s=S.col[kk];return s?Object.values(s.best).reduce((a,e)=>a+(e.n||1)-1,0):0};
const canUp=kk=>{const {sp,r}=unkey(kk);return !!SP[sp]&&idx(r)<5&&spares(kk)>0};
function buyUp(i){if((S.sc||0)<UP[i])return false;S.sc-=UP[i];S.it=S.it||{};S.it[i]=(S.it[i]||0)+1;save();ui();return true}
function upgrade(kk){
  const {sp,r}=unkey(kk),i=idx(r)+1;if(!canUp(kk)||!((S.it||{})[i]>0))return null;
  const slot=S.col[kk],t=['n','t','u'].find(t=>slot.best[t]&&(slot.best[t].n||1)>1),e=slot.best[t];
  e.n--;if(e.u>e.n-0)e.u=e.n;if(e.b>e.n)e.b=e.n;slot.count--;S.it[i]--;
  const c={sp,r:RAR[i][0],tier:t,kg:weigh(sp,t),p:'-',net:'Ulepszenie',d:stamp()};number(c);const s2=S.col[key(c)];c.first=!s2||!Object.keys(s2.best).length;
  add(c,1);record(c);S.hits[c.r]=(S.hits[c.r]||0)+1;if(idx(c.r)>=2)count('rare');save();ui();return c;
}
/* ---------- binder i podglad z bliska ---------- */
const pageOf=c=>SP[c.sp].ser?`talia-karta.html?s=${c.sp}&r=${c.r}&`:c.r==='x'?`${c.sp}-klisza.html?`:c.r==='s'?`sekretna.html?s=${c.sp}&`:`${c.sp}-karta.html?r=${c.r}&`;
const TN={n:'Zwykła ryba',t:'Trofeum',u:'Unikat'};
let frameEl=null;
function view(c){
  if(frameEl)return;const r=RAR[idx(c.r)];
  const q=c.kg?new URLSearchParams({w:c.tier,kg:c.kg,d:c.d,nr:c.nr,p:c.p,net:c.net}).toString():'';
  frameEl=document.createElement('iframe');frameEl.title='Karta '+r[1];frameEl.src='catchit/'+pageOf(c)+q;
  $('viewName').textContent=SP[c.sp].name+' · '+r[1]+(SP[c.sp].ser&&c.nr?` · ${c.nr} · ${String(c.d).split(',')[0]}`:'');$('view').append(frameEl);$('view').hidden=false;
  history.pushState({card:1},'');
}
function viewRek(i){
  if(frameEl)return;const e=(S.rek||{})[i]||{};frameEl=document.createElement('iframe');frameEl.title='Karta '+REK[i][0];
  frameEl.src='catchit/rekin.html?'+new URLSearchParams({s:i,nr:e.nr||'',d:e.d||''});$('viewName').textContent=`${REK[i][0]} · ${REK[i][1]}`;$('view').append(frameEl);$('view').hidden=false;history.pushState({card:1},'');
}
function closeView(){if(!frameEl)return;frameEl.remove();frameEl=null;$('view').hidden=true}
$('viewX').onclick=()=>history.back();
addEventListener('popstate',closeView);
addEventListener('keydown',e=>{if(e.key==='Escape'&&frameEl)history.back()});
const extra=()=>{const list=[];for(const [r,slot] of Object.entries(S.col))if(SP[unkey(r).sp])for(const [t,e] of Object.entries(slot.best))if(e.n>1)list.push({r,tier:t,e});return list};
let bv=0,serTab='';
for(const [id,n] of [['','Wszystkie'],...SER.map((s,i)=>[String(i),s.n]).filter((s,i)=>SER[i].on)]){
  const b=document.createElement('button');b.type='button';b.textContent=n;b.setAttribute('aria-pressed',id==='');
  b.onclick=()=>{serTab=id;$('spFilter').value='';for(const x of $('spTabs').children)x.setAttribute('aria-pressed',x===b);binder()};$('spTabs').append(b);
}
for(const [k,s] of Object.entries(SP)){$('spFilter').add(new Option(s.name,k));$('tSp').add(new Option(s.name,k))}
$('spFilter').add(new Option('Rekiny (Chase Card)','rek'));
$('spFilter').onchange=()=>binder();
for(const r of RAR)$('rFilter').add(new Option(r[1],r[0]));
$('rFilter').onchange=()=>binder();
function records(){
  const rows=Object.keys(SP).map(sp=>{const x=(S.rec||{})[sp];
    return `<li><b>${SP[sp].name}</b><span>${x?`${String(x.kg).replace('.',',')} kg · ${RAR[idx(x.r)][1]} · ${x.d.split(',')[0]}`:'jeszcze nic'}</span></li>`});
  $('recList').innerHTML=rows.join('');
  $('hits').innerHTML=RAR.map(r=>`<span style="color:${r[2]}">${r[1]}: ${(S.hits||{})[r[0]]||0}</span>`).join('');
}
async function binder(){
  const v=++bv,all=$('showAll').checked,out=[],only=$('rFilter').value;let have=0,variants=0;
  records();
  const total=Object.keys(SP).reduce((a,sp)=>a+RAR.filter(r=>owns(sp,r[0])).length,0),max=allKinds();
  $('progress').firstElementChild.style.width=(total/max*100)+'%';
  for(const sp of Object.keys(SP)){
   const head=document.createElement('li');head.className='sp';head.dataset.ser=SP[sp].ser;let mine=0;out.push(head);
   const shown=(!serTab||+serTab===SP[sp].ser)&&(!$('spFilter').value||$('spFilter').value===sp);
   for(const r of RAR){
    const [k,name,color]=r,slot=S.col[SP[sp].pre+k],tiers=slot?['u','t','n'].filter(t=>slot.best[t]):[];
    if(tiers.length){have++;mine++}variants+=tiers.length;
    if(!shown||(only&&only!==k))continue;
    const li=document.createElement('li');li.style.setProperty('--c',color);
    const b=document.createElement('button');b.type='button';b.className='mini';
    const get=t=>Object.assign({sp,r:k,tier:t},slot&&slot.best[t]);
    if(tiers.length||all){
      const c=tiers.length?get(tiers[0]):{sp,r:k,tier:'n'},im=new Image();
      im.src=await card(c);if(v!==bv)return;im.alt='';b.append(im);b.setAttribute('aria-label','Obejrzyj kartę '+name);b.onclick=()=>view(c);
    }else{b.classList.add('locked');b.disabled=true;b.textContent='?';b.setAttribute('aria-label',name+': jeszcze jej nie masz')}
    li.append(b);
    const owned=tiers.reduce((a,t)=>a+(slot.best[t].n||1),0);
    li.insertAdjacentHTML('beforeend',`<b>${name}</b><small>${owned?'masz: '+owned:'jeszcze jej nie masz'}</small>`);
    if(canUp(SP[sp].pre+k)){const x=document.createElement('button');x.type='button';x.className='swap';x.textContent='Ulepsz powtórkę';x.onclick=()=>{show('up');PACZKI.pick(SP[sp].pre+k)};li.append(x)}
    if(tiers.length>1){const tags=document.createElement('div');tags.className='tags';
      for(const t of tiers){const x=document.createElement('button');x.type='button';x.textContent=TN[t];x.onclick=()=>view(get(t));tags.append(x)}li.append(tags)}
    out.push(li);
   }
   const badges=SETS.filter(s=>(S.claim||{})[sp+s.id]).map(s=>s.id==='full'?' 🏆':' ⭐').join('');
   head.textContent=`${SP[sp].name} ${mine}/8${badges}`;head.hidden=!shown;
  }
  if((!serTab||+serTab===REK_SER)&&!only&&(!$('spFilter').value||$('spFilter').value==='rek')){
   const head=document.createElement('li');head.className='sp';head.textContent=`Rekiny, Chase Card ${rekHave()}/${REK.length}`;const rk=[head];
   REK.forEach(([name],i)=>{const e=(S.rek||{})[i],li=document.createElement('li'),b=document.createElement('button');li.style.setProperty('--c','#bfe3ee');b.type='button';b.className='mini';
    if(e||all){const im=new Image();im.src=rekSrc(i);im.alt='';im.loading='lazy';b.append(im);b.setAttribute('aria-label','Obejrzyj kartę '+name);b.onclick=()=>viewRek(i)}
    else{b.classList.add('locked');b.disabled=true;b.textContent='?';b.setAttribute('aria-label','Rekin '+(i+1)+': jeszcze go nie masz')}
    li.append(b);li.insertAdjacentHTML('beforeend',`<b>${e||all?name:'Rekin '+(i+1)}</b><small>${e?'masz: '+e.n:'jeszcze go nie masz'}</small>`);rk.push(li)});
   const at=out.findIndex(x=>x.className==='sp'&&x.dataset.ser==='1');out.splice(at<0?out.length:at,0,...rk);
  }
  if(v!==bv)return;
  $('grid').replaceChildren(...out);$('count').textContent=`Kolekcja ${have}/${allKinds()} · otwarte paczki: ${S.casts}`;
  const sum=spareSum();
  $('dups').hidden=!sum;$('dups').textContent=`Sprzedaj powtórki za ${sum} pkt`;
}
let sureT=0;$('dups').onclick=()=>{const b=$('dups');if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Na pewno? Powtórki przydają się do ulepszania';sureT=setTimeout(()=>{delete b.dataset.sure;binder()},3500);return}
  clearTimeout(sureT);delete b.dataset.sure;for(const x of extra())sellSpare(x.r,x.tier,x.e.n-1);save();ui();binder()};
$('showAll').onchange=binder;
function ui(){
  $('pts').textContent=S.pts.toLocaleString('pl-PL')+' pkt';$('sc').textContent='🐟 '+(S.sc||0)+' łusek';
  const lv=level();$('lvl').innerHTML=`Poz. ${lv.l} · ${lv.title}<i><u style="width:${lv.x/lv.need*100}%"></u></i>`;$('lvl').title=`${lv.x}/${lv.need} XP`;
  const w=waiting();$('tabR').textContent=w?`Nagrody (${w})`:'Nagrody';
  if(window.PACZKI)PACZKI.sync();
}
$('streakBtn').onclick=()=>{claimStreak();save();tone(880,.2,.08,'triangle');tone(1320,.3,.08,'triangle',.1);ui();rewards()};
$('plus').onclick=()=>{S.pts+=3000;S.sc=(S.sc||0)+200;save();ui();if(!$('up').hidden)PACZKI.up()};
function show(name){
  for(const id of ['open','up','binder','rewards'])$(id).hidden=id!==name;
  for(const b of $('tabs').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.tab===name);
  if(name==='open')PACZKI.shop();if(name==='up')PACZKI.up();
  if(name==='binder'){binder();scrollTo(0,0)}
  if(name==='rewards'){rewards();scrollTo(0,0)}
}
for(const b of $('tabs').querySelectorAll('button'))b.onclick=()=>show(b.dataset.tab);
function setTest(on){
  test=on;S=load();migrate();$('testBar').hidden=!on;$('testBtn').style.background=on?'#6b5310':'';ui();show('open');
}
$('testBtn').onclick=()=>setTest(!test);
$('rst').onclick=()=>{if(!test)return;S=fresh();migrate();save();ui();show('open')};
const sndLabel=()=>$('snd').textContent=muted?'🔇':'🔊';
$('snd').onclick=()=>{muted=!muted;try{localStorage.setItem('catchit.mute',muted?'1':'0')}catch(e){}sndLabel()};
sndLabel();
window.GRA={REK,REK_P,REK_PTS,REK_SER,rekSrc,viewRek,RAR,SP,SER,COST,UP,FREE_MAX,PQ,HOT,idx,key,unkey,card,src,view,show,value,cost,afford,openPacks,sellBatch,batchValue,canUp,buyUp,upgrade,spares,toast,
  get S(){return S},muted:()=>muted,hold(x){toastHold=x;if(!x&&!toastOn&&toastQ.length)nextToast()},night,gratis,
  clock(){const l=freeLeft();return l<FREE_MAX?Math.max(0,Math.ceil((S.free.t+FREE_MS-Date.now())/1000)):0}};
migrate();save();
// powrót z Rejsu (albo druga karta) zmienia zapis: wczytaj go od nowa
const reload=()=>{if(test)return;S=load();migrate();ui()};
addEventListener('pageshow',e=>{if(e.persisted)reload()});addEventListener('storage',e=>{if(e.key===KEY())reload()});
addEventListener('DOMContentLoaded',()=>{ui();if(new URLSearchParams(location.search).has('test'))setTest(true);else show('open')});
})();
