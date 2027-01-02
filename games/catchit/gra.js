(()=>{
'use strict';
const RAR=[['z','Zwykła','#aeb6c0',43],['n','Niepospolita','#4ade80',27],['r','Rzadka','#4aa8ff',15],['e','Epicka','#b565ff',8.5],['l','Legendarna','#f7c948',4],['m','Mityczna','#ff2d55',1.8],['s','Sekretna','#eef0f6',.7],['x','Klisza','#ff6a5e',0]];   // Klisza: osma karta, na razie tylko Marlin
const $=id=>document.getElementById(id),still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const rnd=(a,b)=>a+Math.random()*(b-a);
function pick(list,w){let x=Math.random()*list.reduce((s,i)=>s+(w(i)||0),0);for(const i of list)if((x-=w(i)||0)<0)return i;return list[list.length-1]}
const CR=[
 {id:'w',n:'Wiaderko',price:0,c:'#9aa4b2',dark:'#4b5563',w:[80,16,3.5,.4,.1,0,0]},
 {id:'b',n:'Błękitna',price:25,c:'#4aa8ff',dark:'#1d4f8a',w:[90,0,10,0,0,0,0]},
 {id:'f',n:'Wędkarska',price:100,c:'#4ade80',dark:'#1d4a3a',w:[40,30,18,8,3,.8,.2]},
 {id:'h',n:'Wszystko albo nic',price:110,c:'#b565ff',dark:'#40206a',w:[50,0,0,50,0,0,0]},
 {id:'k',n:'Kapitańska',price:350,c:'#f7c948',dark:'#6e5310',w:[0,0,55,28,12,4,1]}];
const VAL=[10,25,60,150,500,1500,5000,8000],MULT={n:1,t:2,u:5};
// gatunki: pre = przedrostek plikow i kluczy zapisu (bass bez przedrostka, zeby stare kolekcje zostaly)
const SP={bass:{pre:'',name:'Bass z Guadalupe',kg:{n:[.35,.88],t:[.9,1.34],u:[1.35,1.5]}},
  sum:{pre:'sum-',name:'Sum czerwonoogonowy',kg:{n:[14,48],t:[50,79],u:[80,92]}},
  ara:{pre:'ara-',name:'Arapaima',kg:{n:[38,112],t:[120,176],u:[180,196]}},
  marl:{pre:'marl-',name:'Marlin błękitny',kg:{n:[60,248],t:[250,478],u:[480,620]}}};
const SERIA={marl:1},KLISZA={f:.001,k:.004};   // nowe karty Serii 1; szansa na Klisze, gdy trafi sie Marlin w drogiej skrzynce
const kinds=sp=>SERIA[sp]?8:7,allKinds=()=>Object.keys(SP).reduce((a,sp)=>a+kinds(sp),0);
const key=c=>SP[c.sp||'bass'].pre+c.r,unkey=k=>{const i=k.indexOf('-');return i<0?{sp:'bass',r:k}:{sp:k.slice(0,i),r:k.slice(i+1)}};
/* ---------- zapis (kolekcja z poprzedniej wersji zostaje) ---------- */
let test=false,crate=CR[0];
const KEY=()=>test?'catchit.test':'catchit.v1';
const fresh=()=>({pts:100,casts:0,col:{},nr:{}});
const mem={};
function load(){
  try{const x=JSON.parse(localStorage.getItem(KEY()));if(x&&x.col)return Object.assign(fresh(),x)}catch(e){}
  return mem[KEY()]||fresh();
}
let S=load();
function migrate(){   // zapis sprzed rekordow: odtworz je z kolekcji
  if(S.hits)return;S.hits={};S.rec={};
  for(const [k,slot] of Object.entries(S.col)){const {sp,r}=unkey(k);S.hits[r]=(S.hits[r]||0)+(slot.count||0);
    for(const [tier,e] of Object.entries(slot.best))record({sp,r,tier,kg:e.kg,d:e.d})}
}
const save=()=>{mem[KEY()]=S;try{localStorage.setItem(KEY(),JSON.stringify(S))}catch(e){}};
const night=()=>{const h=new Date().getHours();return h>=22||h<6};   // Nocny lowca: poza Rejsem liczy sie prawdziwa godzina
const idx=r=>RAR.findIndex(a=>a[0]===r),pc=v=>String(v).replace('.',',')+'%';
// cena sprzedazy razem z cecha gatunku; dup = to byla powtorka
function value(c){
  const sp=c.sp||'bass';let v=VAL[idx(c.r)]*MULT[c.tier];
  if(sp==='bass'&&c.dup)v*=1.25;if(sp==='sum'&&c.tier!=='n')v*=1.25;if(sp==='ara')v+=15;if(sp==='szcz'&&c.night)v*=1.3;if(sp==='marl'&&c.kg)v*=1+.5*Math.max(0,Math.min(1,(c.kg-60)/560));
  if(c.x2)v*=2;
  return Math.round(v);
}
/* ---------- limit darmowych, gwarancja, zlota chwila, poziom, seria dni ---------- */
const FREE_MAX=20,FREE_MS=5*60e3,PITY=20,GOLD_P=.01,GOLD_N=3,STREAK=[20,30,40,60,80,100,0];
const TITLES=['Żółtodziób','Amator','Spławikowy','Wędkarz','Łowca','Szyper','Kapitan','Legenda jeziora'];
function freeLeft(){
  if(test)return 10;
  const now=Date.now(),f=S.free||(S.free={n:FREE_MAX,t:now});
  if(f.t>now)f.t=now;   // cofniety zegar
  const k=Math.floor((now-f.t)/FREE_MS);if(k>0){f.n=Math.min(FREE_MAX,f.n+k);f.t+=k*FREE_MS}
  if(f.n>=FREE_MAX)f.t=now;
  return f.n;
}
const GIFT={k:'gift',f:'giftF'};
const gifts=()=>S[GIFT[crate.id]]||0;
const cost=n=>crate.price*Math.max(0,n-gifts());
const afford=n=>crate.price?S.pts>=cost(n):freeLeft()>=n;
function pay(n){
  if(!crate.price){if(!test){freeLeft();S.free.n-=n}return}
  S.pts-=cost(n);if(gifts())S[GIFT[crate.id]]-=Math.min(n,gifts());
}
const pityOn=k=>k.price>0&&k.w.slice(3).some(Boolean);
// jedna otwarta skrzynka: karta, gwarancja, zlota chwila
function draw(forced){
  const sure=!forced&&pityOn(crate)&&(S.pity||0)>=PITY-1;
  const c=roll(sure?pick(RAR.slice(3),a=>crate.w[idx(a[0])])[0]:forced);
  if(pityOn(crate))S.pity=idx(c.r)>=3?0:(S.pity||0)+1;
  if(crate.price){
    if(S.gold>0){c.x2=true;S.gold--}
    else if(Math.random()<GOLD_P){S.gold=GOLD_N;toast(`✨ Złota chwila! ${GOLD_N} następne płatne skrzynki: podwójna cena sprzedaży`)}
  }
  gain(crate.price?Math.max(1,Math.round(crate.price/10)):1);
  return c;
}
const level=()=>{let l=1,x=S.xp||0;while(x>=50*l){x-=50*l;l++}return {l,x,need:50*l,title:TITLES[Math.min(TITLES.length-1,Math.floor((l-1)/3))]}};
function gain(n){
  const a=level().l;S.xp=(S.xp||0)+n;const b=level();
  for(let l=a+1;l<=b.l;l++){S.pts+=25*l;toast(`⬆️ Poziom ${l} (${b.title}): +${25*l} pkt`)}
}
let toastQ=[],toastOn=false;
function toast(t){toastQ.push(t);if(!toastOn)nextToast()}
function nextToast(){
  const t=toastQ.shift(),el=$('toast');toastOn=!!t;el.hidden=!t;if(!t)return;
  el.textContent=t;tone(1047,.25,.07,'triangle');tone(1568,.35,.07,'triangle',.1);setTimeout(nextToast,2800);
}
const dayKey=(back=0)=>{const d=new Date();d.setDate(d.getDate()-back);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
function streak(){
  const s=S.streak||{d:'',n:0},done=s.d===dayKey(),n=done?s.n:s.d===dayKey(1)?s.n%7+1:1;
  return {n,done};
}
function claimStreak(){
  const {n,done}=streak();if(done)return;
  if(n===7)S.gift=(S.gift||0)+1;else S.pts+=STREAK[n-1];
  S.streak={d:dayKey(),n};
}

/* ---------- zadania dzienne, rekordy, komplety ---------- */
const QUESTS=[
 {id:'o10',n:'Otwórz 10 skrzynek',k:'open',need:10,pts:100},
 {id:'r1',n:'Traf kartę Rzadką lub lepszą',k:'rare',need:1,pts:80},
 {id:'s5',n:'Sprzedaj 5 kart',k:'sell',need:5,pts:60},
 {id:'t1',n:'Złów Trofeum albo Unikat',k:'big',need:1,pts:80},
 {id:'p3',n:'Otwórz 3 płatne skrzynki',k:'paid',need:3,pts:120},
 {id:'g3',n:'Złów 3 różne gatunki',k:'sp',need:3,pts:70}];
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
  count('open');if(price)count('paid');if(idx(c.r)>=2)count('rare');if(c.tier!=='n')count('big');daily().sp[c.sp||'bass']=1;
}
const owns=(sp,r)=>{const slot=S.col[SP[sp].pre+r];return !!slot&&Object.keys(slot.best).length>0};
const setDone=(sp,s)=>s.r.every(r=>owns(sp,r));
const waiting=()=>(streak().done?0:1)+todays().filter(q=>prog(q)>=q.need&&!daily().got[q.id]).length+
  Object.keys(SP).reduce((a,sp)=>a+SETS.filter(s=>setDone(sp,s)&&!(S.claim||{})[sp+s.id]).length,0);
function rewards(){
  const {n,done}=streak(),box=$('streak');
  box.innerHTML=STREAK.map((p,i)=>`<li class="${i+1<n||(done&&i+1===n)?'got':i+1===n?'now':''}"><small>Dzień ${i+1}</small><b>${p||'🎁'}</b></li>`).join('');
  $('streakBtn').disabled=done;
  $('streakBtn').textContent=done?'Odebrane, wróć jutro':n===7?'Odbierz darmową Kapitańską':`Odbierz ${STREAK[n-1]} pkt`;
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
function roll(force){
  let r=force||pick(RAR,a=>crate.w[idx(a[0])])[0];
  let tier=(test&&$('tTier').value)||pick(['n','t','u'],t=>({n:83,t:14,u:3})[t]);if(tier==='u'&&idx(r)<2)tier='t';
  const sp=r==='x'?'marl':(test&&$('tSp').value)||pick(Object.keys(SP),()=>1);
  if(!force&&SERIA[sp]&&Math.random()<(KLISZA[crate.id]||0))r='x';if(r==='x')tier='n';
  const kg=rnd(...SP[sp].kg[tier]);
  return {sp,r,tier,night:night(),kg:+kg.toFixed(sp==='bass'?2:1),p:pc(+((r==='x'?(KLISZA[crate.id]||.004)*100:crate.w[idx(r)])/Object.keys(SP).length).toFixed(2))};
}
const CI=k=>`catchit/skrzynki/${k}.webp?v=04`;
const art=k=>`<img class="cl" alt="" src="${CI(k.id+'c')}">`;
let ac;
function tone(f,d,v=.08,type='square',delay=0){
  if(muted)return;ac=ac||new AudioContext();ac.resume();
  const t=ac.currentTime+delay,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;
  g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)
}
let muted=false;try{muted=localStorage.getItem('catchit.mute')==='1'}catch(e){}
const cache={};
const thumb=k=>cache[k]=cache[k]||new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>{delete cache[k];no()};i.src=`catchit/mini/${k}.webp?v=09`});
async function card(c){
  const [img]=await Promise.all([thumb(key(c)+c.tier),OKAZ.ready]);
  const cv=document.createElement('canvas');cv.width=540;cv.height=720;const x=cv.getContext('2d');x.drawImage(img,0,0,540,720);
  OKAZ.draw(x,540,c.r,Object.assign({},OKAZ.sample(c.r,c.tier,c.sp||'bass'),c));
  return cv.toDataURL('image/webp',.85);
}
const stamp=()=>{const n=new Date(),p=v=>String(v).padStart(2,'0');return `${p(n.getDate())}.${p(n.getMonth()+1)}.${n.getFullYear()}, ${p(n.getHours())}:${p(n.getMinutes())}`};
for(const r of RAR)$('force').add(new Option(r[1],r[0]));
let busy=false;
let undo=null;
function add(c){
  const k=key(c),slot=S.col[k]||(S.col[k]={count:0,best:{}}),old=slot.best[c.tier];
  undo={r:k,tier:c.tier,old:old?Object.assign({},old):null};
  c.dup=!!old;
  const n=(old?old.n||1:0)+1,mine={kg:c.kg,d:c.d,nr:c.nr,net:c.net,p:c.p};
  slot.best[c.tier]=Object.assign(old&&old.kg>=c.kg?old:mine,{n});slot.count++;
}
async function open(){
  if(busy||!can())return;busy=true;closeRev();pending=null;
  pay(1);
  const forced=test?$('force').value:'',win=draw(forced),STOP=50;
  S.nr[key(win)]=(S.nr[key(win)]||0)+1;S.casts++;
  Object.assign(win,{d:stamp(),nr:'#'+String(S.nr[key(win)]).padStart(4,'0'),net:crate.n});
  add(win);track(win,crate.price);save();ui();
  if(fast){$('reel').textContent='';$('box').hidden=true;document.body.classList.add('cine');FX.off(true);result(win,await card(win));return}
  const strip=Array.from({length:STOP+6},(_,i)=>i===STOP?win:Object.assign(roll(),{d:win.d,nr:'#0001',net:crate.n}));
  const urls=await Promise.all(strip.map(card));
  FX.off(true);
  $('reelWrap').hidden=true;$('box').hidden=false;$('box').classList.remove('idle');BOX.close();
  document.body.classList.add('cine');$('box').scrollIntoView({behavior:'smooth',block:'center'});
  await sleep(350);
  await charge();
  $('box').hidden=true;$('reelWrap').hidden=false;$('reelWrap').scrollIntoView({block:'center'});FX.off();
  FX.place(()=>{const r=$('reelWrap').getBoundingClientRect();return [r.left+r.width/2,r.bottom+30]},Math.min(innerWidth,520)*.55);
  FX.set({fog:.55,glow:.16});
  const reel=$('reel');reel.textContent='';
  strip.forEach((c,i)=>{const d=document.createElement('div'),r=RAR.find(a=>a[0]===c.r);d.className='it';d.style.setProperty('--c',r[2]);
    if(c.r==='s'||c.r==='x'){d.classList.add('q');d.textContent='?'}else{const im=new Image();im.src=urls[i];im.alt=r[1];d.append(im)}reel.append(d)});
  const STEP=124,end=STOP*STEP+58+rnd(-50,50)-$('reelWrap').clientWidth/2,dur=still?300:7000,t0=performance.now();
  let last=-1;
  requestAnimationFrame(function move(now){
    const k=Math.min(1,(now-t0)/dur),x=end*(1-Math.pow(1-k,4));
    reel.style.transform=`translateX(${-x}px)`;
    const n=Math.floor((x+$('reelWrap').clientWidth/2)/STEP);
    if(n!==last){last=n;tone(900,.04,.05);const q=$('reelWrap').getBoundingClientRect();FX.emit('spark',3,{x:q.left+q.width/2,y:q.top,speed:150,spread:1.3,c:'#ffd75e',s:2,life:.5,g:600})}
    if(k<1)requestAnimationFrame(move);else setTimeout(()=>result(win,urls[STOP]),still?0:600);
  });
}
const sleep=ms=>new Promise(ok=>setTimeout(ok,still?Math.min(ms,60):ms));
function closeRev(){clearTimeout(boltT);$('rev').hidden=true;$('stageR').hidden=true;$('win').hidden=true;$('act').hidden=true;document.body.classList.remove('cine')}
let boltT=0;
function noise(d,f,v,type='bandpass',delay=0){
  if(muted)return;ac=ac||new AudioContext();ac.resume();
  const n=Math.floor(ac.sampleRate*d),b=ac.createBuffer(1,n,ac.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/n,1.7);
  const s=ac.createBufferSource(),q=ac.createBiquadFilter(),g=ac.createGain();s.buffer=b;q.type=type;q.frequency.value=f;g.gain.value=v;s.connect(q).connect(g).connect(ac.destination);s.start(ac.currentTime+delay)
}
const mouth=()=>{const r=BOX.el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height*.5]};
const quake=()=>{if(still)return;document.body.classList.remove('quake');void document.body.offsetWidth;document.body.classList.add('quake');setTimeout(()=>document.body.classList.remove('quake'),550)};
// sila otwarcia zalezy od skrzynki (rzadkosc karty zdradzi dopiero ruletka)
async function charge(){
  const lv=CR.indexOf(crate),k=.45+lv*.17,c=crate.c,box=$('box');
  FX.place(mouth,BOX.el.getBoundingClientRect().width*.62);FX.color(c);
  box.classList.add('shake');box.style.setProperty('--sp','.19s');
  FX.set({glow:.25*k,fog:.25*k});
  for(let j=0;j<6;j++){tone(70+j*22+lv*8,.16,.09,'sawtooth',j*.17);noise(.07,1800+j*300,.12+k*.1,'bandpass',j*.17)}
  for(let j=0;j<6;j++){
    await sleep(170);box.style.setProperty('--sp',(.17-j*.02)+'s');
    FX.set({glow:(.25+j*.1)*k,fog:(.25+j*.09)*k,rays:j>2?(j-2)*.1*k:0});
    const b=BOX.el.getBoundingClientRect();
    FX.emit('spark',3+lv*3,{x:b.left+b.width*(j%2?.27:.73),y:b.top+b.height*.53,speed:260,c:[c,'#fff'],s:2,life:.5,g:700});
  }
  box.classList.remove('shake');
  FX.flash(.2+lv*.07,c);FX.shock();if(lv>=2)quake();
  noise(1.1,240+lv*20,.5,'lowpass');noise(.9,3200,.18);tone(52,.8,.3,'sine');
  BOX.open();
  FX.set({smoke:.75+lv*.1,fog:.8+lv*.08,glow:.7+lv*.16,rays:.15+lv*.2,beam:lv>=4?.55:lv>=2?.2:0});
  FX.emit('spark',30+lv*30,{speed:420+lv*80,spread:1.1,c:[c,'#fff','#ffd75e'],s:2.6,life:1.2,w:90,g:620});
  FX.emit('ember',12+lv*16,{speed:130,spread:.9,c:[c,'#fff'],s:2.4,life:2.6,g:-30,w:110,wob:40});
  if(lv>=3)FX.emit('star',14+lv*4,{speed:60,c:'#fff',s:3,life:2,g:0,w:200,h:120});
  await sleep(1500+lv*120);
  FX.flash(.55,'#dfe8ff');noise(.45,1500,.22);
  await sleep(90);
}
// odslona karty: kazda rzadkosc ma wlasny zestaw
function reveal(c,url,i,r){
  i=Math.min(i,6);
  const col=r[2],win=$('win'),rev=$('rev');
  $('reelWrap').hidden=false;rev.hidden=false;$('stageR').hidden=false;win.hidden=false;rev.style.background=i===6?'#000':'#02040aee';
  win.style.setProperty('--c',col);win.innerHTML='';
  const card=document.createElement('div');card.id='card';
  const im=new Image();im.src=url;im.alt='Karta '+r[1]+': '+SP[c.sp].name;im.style.display='block';card.append(im);
  const b=document.createElement('b');b.textContent=r[1].toUpperCase()+(c.tier==='t'?' · TROFEUM ★★★':c.tier==='u'?' · UNIKAT ★★★★★':'');
  card.style.boxShadow=`0 0 ${30+i*14}px ${col}`;
  card.style.setProperty('--spin',['90deg','120deg','180deg','360deg','540deg','720deg','900deg'][i]);
  card.style.setProperty('--cd',[.45,.5,.6,.75,.95,1.15,1.5][i]+'s');
  win.append(card,b);
  const center=()=>{const q=win.getBoundingClientRect();return [q.left+q.width/2,q.top+q.height*.46]};
  FX.off(true);FX.place(center,Math.min(innerWidth*.95,620)*.58);FX.color(col);
  const go=()=>{
    card.classList.add('in');
    FX.set({smoke:[0,.15,.25,.55,.45,.9,1][i],fog:[.25,.35,.45,.7,.75,1,1.1][i],glow:[.15,.3,.5,.75,.95,1.1,1.15][i],rays:[0,0,.25,.4,.8,.65,.9][i],beam:[0,0,0,0,.25,.4,.75][i]});
    if(i>=2)FX.shock();if(i>=3)FX.flash([0,0,0,.35,.55,.7,.95][i],col);if(i>=4)quake();
    for(let j=0;j<=i;j++)tone([523,659,784,1047,1319,1568,2093][j],.6,.08,'triangle',j*.08);
    noise(.4+i*.12,i>=4?300:1400,.15+i*.05,'lowpass');if(i>=4)tone(48,1.3,.3,'sine');
    const Wd=FX.W,Ht=FX.H;
    if(i===0)FX.emit('ember',26,{speed:90,c:'#cfd8e6',s:1.8,g:60,w:150,h:120});
    if(i===1)FX.emit('bubble',45,{y:center()[1]+180,w:170,speed:70,c:'#8dffb5',g:-130,wob:50,life:2.6,delay:.7,s:4});
    if(i===2){FX.emit('spark',90,{speed:520,c:['#4aa8ff','#cfe9ff'],s:2.4,g:700,life:1.3});FX.emit('bubble',26,{y:center()[1]+160,w:170,speed:60,c:'#9fd0ff',g:-110,wob:40,life:2.4,s:3.5})}
    if(i===3){FX.emit('shard',90,{speed:470,c:['#b565ff','#ff8ae8','#7ad7ff'],s:4.5,g:240,drag:1.1,life:2.4});FX.emit('star',40,{speed:70,c:'#e9d4ff',g:0,w:220,h:280,life:3,delay:1})}
    if(i===4){FX.emit('spark',130,{speed:680,c:['#f7c948','#fff3c0'],s:2.8,g:420,life:1.7});FX.emit('ember',110,{x:Wd/2,y:-20,w:Wd/2,h:10,speed:40,c:['#ffd75e','#fff0b0'],g:90,wob:50,life:4,delay:2,s:2.6});FX.emit('star',36,{speed:50,c:'#fff6d0',g:0,w:230,h:300,life:3,delay:1.4})}
    if(i===5){FX.emit('shard',130,{speed:650,c:['#ff2d55','#ff8598','#c20033'],s:5.5,g:520,life:2.2});FX.emit('ember',90,{y:Ht+10,w:Wd/2,speed:60,c:['#ff3b5c','#ff9a7a'],g:-150,wob:60,life:3.6,delay:1.6,s:2.4})}
    if(i===6){FX.emit('spark',180,{speed:760,c:['#fff','#cfd8ff'],s:2.6,g:200,life:1.8});FX.emit('star',80,{speed:90,c:'#fff',g:0,w:Wd/2,h:Ht/2,life:4,delay:2,s:4});FX.emit('ember',100,{y:Ht+10,w:Wd/2,speed:40,c:['#fff','#b9c6ff'],g:-90,wob:40,life:4.5,delay:2})}
    if(c.tier!=='n'){const tc=c.tier==='u'?['#fff','#9fe8ff']:['#ffd75e','#fff0b0'];FX.emit('star',c.tier==='u'?60:30,{speed:380,c:tc,g:120,s:4,life:1.8})}
    if(i>=5){let n=i===6?26:16;const zap=()=>{if(n--<=0||rev.hidden)return;const [x,y]=center(),a=Math.random()*6.283;FX.bolt(col,x+Math.cos(a)*Wd*.6,y+Math.sin(a)*Ht*.5);if(n%3===0){FX.flash(.14,col);noise(.12,4000,.14,'highpass')}boltT=setTimeout(zap,90+Math.random()*170)};zap()}
  };
  if(i>=4&&!still){ // cisza przed mocna karta
    card.style.opacity=0;b.style.opacity=0;FX.set({glow:.5,fog:.5,rays:.2});
    for(let j=0;j<i-2;j++){tone(58,.18,.4,'sine',j*.5);tone(48,.22,.3,'sine',j*.5+.16)}
    boltT=setTimeout(()=>{card.style.opacity=1;b.style.opacity=1;go()},(i-2)*500);
  }else go();
}
function result(c,url){
  const i=RAR.findIndex(a=>a[0]===c.r),r=RAR[i];
  document.body.style.setProperty('--c',r[2]);
  reveal(c,url,i,r);
  const h=document.createElement('i');h.style.setProperty('--c',r[2]);h.title=r[1];$('hist').prepend(h);
  pending=c;setTimeout(()=>{if(pending===c)$('act').hidden=false},still?0:i0(c)>=4?(i0(c)-2)*500+900:700);$('sell').textContent=`Sprzedaj za ${value(c)} pkt`;busy=false;ui();
}
let pending=null;
function leave(){closeRev();FX.off(true);pending=null;$('reelWrap').hidden=true;$('box').hidden=false;$('box').classList.add('idle');BOX.close();ui();$('box').scrollIntoView({block:'center'})}
const i0=c=>Math.min(6,idx(c.r));
$('keep').onclick=leave;
$('sell').onclick=()=>{if(!pending)return;const slot=S.col[undo.r];if(undo.old)slot.best[undo.tier]=undo.old;else delete slot.best[undo.tier];slot.count--;S.pts+=value(pending);count('sell');save();leave()};
$('zoom').onclick=()=>{if(pending)view(pending)};

/* ---------- piec skrzynek naraz ---------- */
let fast=false;try{fast=localStorage.getItem('catchit.fast')==='1'}catch(e){}
$('fast').checked=fast;
$('fast').onchange=()=>{fast=$('fast').checked;try{localStorage.setItem('catchit.fast',fast?'1':'0')}catch(e){}};
let five=[];
async function open5(){
  const N=qty();if(busy||!afford(N))return;busy=true;closeRev();pending=null;
  pay(N);
  five=[];
  for(let i=0;i<N;i++){
    const c=draw(test?$('force').value:'');S.nr[key(c)]=(S.nr[key(c)]||0)+1;S.casts++;
    Object.assign(c,{d:stamp(),nr:'#'+String(S.nr[key(c)]).padStart(4,'0'),net:crate.n});
    add(c);track(c,crate.price);five.push(c);
  }
  save();ui();
  const urls=await Promise.all(five.map(card));
  const list=$('mcards');list.textContent='';
  five.forEach((c,i)=>{
    const r=RAR[idx(c.r)],b=document.createElement('button');b.type='button';b.style.setProperty('--c',r[2]);b.style.animationDelay=(still?0:i*Math.min(.18,1.6/N))+'s';
    b.innerHTML=`<img alt="${SP[c.sp].name}: ${r[1]}" src="${urls[i]}"><b>${r[1]}${c.tier==='t'?' · Trofeum':c.tier==='u'?' · Unikat':''}</b><small>${c.dup?'powtórka':'nowa'}</small>`;
    b.onclick=()=>view(c);list.append(b);
    if(!still)tone([523,659,784,1047,1319,1568,2093][Math.min(6,idx(c.r))],.35,.07,'triangle',i*Math.min(.18,1.6/N));
  });
  const sum=five.filter(c=>c.dup).reduce((a,c)=>a+value(c),0);
  $('msell').hidden=!sum;$('msell').textContent=`Sprzedaj powtórki za ${sum} pkt`;
  $('multi').classList.toggle('many',N>6);$('multi').hidden=false;$('multi').scrollTop=0;busy=false;ui();
}
function close5(){$('multi').hidden=true;five=[];ui()}
$('mkeep').onclick=close5;
$('msell').onclick=()=>{
  for(const c of five){if(!c.dup)continue;const slot=S.col[key(c)],e=slot&&slot.best[c.tier];if(!e||!(e.n>1))continue;
    e.n--;slot.count--;S.pts+=value(c);count('sell')}
  save();close5();
};
$('go5').onclick=open5;
const qty=()=>Math.min(10,Math.max(2,+$('qty').value||5));
try{$('qty').value=localStorage.getItem('catchit.qty')||5}catch(e){}
$('qty').oninput=()=>{try{localStorage.setItem('catchit.qty',$('qty').value)}catch(e){}ui()};

/* ---------- wymiana: 5 powtorek na karte o rzadkosc wyzej ---------- */
const TRADE=5,spare=slot=>slot?Object.values(slot.best).reduce((a,e)=>a+(e.n||1)-1,0):0;
const canTrade=(sp,r)=>idx(r)<idx('m')&&spare(S.col[SP[sp].pre+r])>=TRADE;   // Sekretna tylko ze skrzynek
async function trade(sp,r){
  if(busy||!canTrade(sp,r))return;
  const slot=S.col[SP[sp].pre+r];let left=TRADE;
  for(const t of ['n','t','u']){const e=slot.best[t];if(!e)continue;const k=Math.min(left,(e.n||1)-1);if(k>0){e.n-=k;left-=k}}
  slot.count=Math.max(0,slot.count-TRADE);
  const nr=RAR[idx(r)+1][0];let tier=pick(['n','t','u'],t=>({n:83,t:14,u:3})[t]);if(tier==='u'&&idx(nr)<2)tier='t';
  const c={sp,r:nr,tier,kg:+rnd(...SP[sp].kg[tier]).toFixed(sp==='bass'?2:1),p:'-',net:'Wymiana',d:stamp()};
  S.nr[key(c)]=(S.nr[key(c)]||0)+1;c.nr='#'+String(S.nr[key(c)]).padStart(4,'0');
  add(c);record(c);S.hits[c.r]=(S.hits[c.r]||0)+1;save();
  show('open');busy=true;ui();
  const url=await card(c);
  $('reel').textContent='';$('box').hidden=true;document.body.classList.add('cine');result(c,url);
}

/* ---------- binder i podglad z bliska ---------- */
const PAGE={z:'karty.html?r=z&',n:'karty.html?r=n&',r:'karty.html?r=r&',e:'karty.html?r=e&',l:'legendarna.html?',m:'mityczna.html?',s:'sekretna.html?'};
const pageOf=c=>SERIA[c.sp]?(c.r==='x'?'marl-klisza.html?':`${c.sp}-karta.html?r=${c.r}&`):SP[c.sp||'bass'].pre+PAGE[c.r];
const TN={n:'Zwykła ryba',t:'Trofeum',u:'Unikat'};
let frameEl=null;
function view(c){
  if(frameEl)return;const r=RAR[idx(c.r)];
  const q=c.kg?new URLSearchParams({w:c.tier,kg:c.kg,d:c.d,nr:c.nr,p:c.p,net:c.net}).toString():'';
  clearTimeout(boltT);
  frameEl=document.createElement('iframe');frameEl.title='Karta '+r[1];frameEl.src='catchit/'+pageOf(c)+q;
  $('viewName').textContent=SP[c.sp||'bass'].name+' · '+r[1];$('view').append(frameEl);$('view').hidden=false;FX.off(true);
  history.pushState({card:1},'');
}
function closeView(){if(!frameEl)return;frameEl.remove();frameEl=null;$('view').hidden=true}
$('viewX').onclick=()=>history.back();
addEventListener('popstate',closeView);
addEventListener('keydown',e=>{if(e.key==='Escape'&&frameEl)history.back()});
const extra=()=>{const list=[];for(const [r,slot] of Object.entries(S.col))for(const [t,e] of Object.entries(slot.best))if(e.n>1)list.push({r,tier:t,e});return list};
let bv=0,spTab='';
for(const [id,n] of [['','Wszystkie'],['bass','Bass'],['sum','Sum'],['ara','Arapaima'],['marl','Marlin']]){
  const b=document.createElement('button');b.type='button';b.textContent=n;b.setAttribute('aria-pressed',id==='');
  b.onclick=()=>{spTab=id;for(const x of $('spTabs').children)x.setAttribute('aria-pressed',x===b);binder()};$('spTabs').append(b);
}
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
   const head=document.createElement('li');head.className='sp';let mine=0;out.push(head);
   const shown=!spTab||spTab===sp;
   for(const r of RAR){
    if(r[0]==='x'&&!SERIA[sp])continue;
    const [k,name,color]=r,slot=S.col[SP[sp].pre+k],tiers=slot?['u','t','n'].filter(t=>slot.best[t]):[];
    if(tiers.length){have++;mine++}variants+=tiers.length;
    if(!shown||(only&&only!==k))continue;
    const li=document.createElement('li');li.style.setProperty('--c',color);
    const b=document.createElement('button');b.type='button';b.className='mini';
    const get=t=>Object.assign({sp,r:k,tier:t},slot&&slot.best[t]);
    if(tiers.length||all){
      const c=tiers.length?get(tiers[0]):{sp,r:k,tier:'n'},im=new Image();
      im.src=await card(c);im.alt='';b.append(im);b.setAttribute('aria-label','Obejrzyj kartę '+name);b.onclick=()=>view(c);
    }else{b.classList.add('locked');b.disabled=true;b.textContent='?';b.setAttribute('aria-label',name+': jeszcze jej nie masz')}
    li.append(b);
    const owned=tiers.reduce((a,t)=>a+(slot.best[t].n||1),0);
    li.insertAdjacentHTML('beforeend',`<b>${name}</b><small>${owned?'masz: '+owned:'jeszcze jej nie masz'}</small>`);
    if(canTrade(sp,k)){
      const x=document.createElement('button');x.type='button';x.className='swap';
      const label=`Wymień ${TRADE} → ${RAR[idx(k)+1][1]}`;x.textContent=label;let t=0;
      x.onclick=()=>{if(x.dataset.sure){clearTimeout(t);trade(sp,k);return}
        x.dataset.sure=1;x.textContent=`Na pewno? Oddajesz ${TRADE} powtórek`;t=setTimeout(()=>{delete x.dataset.sure;x.textContent=label},3500)};
      li.append(x);
    }
    if(tiers.length>1){const tags=document.createElement('div');tags.className='tags';
      for(const t of tiers){const x=document.createElement('button');x.type='button';x.textContent=TN[t];x.onclick=()=>view(get(t));tags.append(x)}li.append(tags)}
    out.push(li);
   }
   const badges=SETS.filter(s=>(S.claim||{})[sp+s.id]).map(s=>s.id==='full'?' 🏆':' ⭐').join('');
   head.textContent=`${SP[sp].name} ${mine}/${kinds(sp)}${badges}`;head.hidden=!shown;
  }
  if(v!==bv)return;
  $('grid').replaceChildren(...out);$('count').textContent=`Kolekcja ${have}/${allKinds()} · warianty ${variants}/${Object.keys(SP).reduce((a,sp)=>a+21+(SERIA[sp]?1:0),0)} · otwarte skrzynki: ${S.casts}`;
  const sum=extra().reduce((a,x)=>a+(x.e.n-1)*value({...unkey(x.r),tier:x.tier,dup:true}),0);
  $('dups').hidden=!sum;$('dups').textContent=`Sprzedaj powtórki za ${sum} pkt`;
}
$('dups').onclick=()=>{for(const x of extra()){count('sell',x.e.n-1);S.col[x.r].count-=x.e.n-1;S.pts+=(x.e.n-1)*value({...unkey(x.r),tier:x.tier,dup:true});x.e.n=1}save();ui();binder()};
$('showAll').onchange=binder;
const can=()=>afford(1);
function ui(){
  $('pts').textContent=S.pts+' pkt';
  $('go').disabled=busy||!can();
  const free=!crate.price,gift=gifts(),left=freeLeft(),wait=free&&!test&&left<FREE_MAX?Math.ceil((S.free.t+FREE_MS-Date.now())/1000):0;
  const clock=wait?`${Math.floor(wait/60)}:${String(wait%60).padStart(2,'0')}`:'';
  $('go').textContent=free?(left?'Otwórz za darmo':`Następna za ${clock}`):gift?`Otwórz gratis (masz ${gift})`:S.pts>=crate.price?`Otwórz za ${crate.price} pkt`:`Brakuje ${crate.price-S.pts} pkt`;
  const N=qty(),c=cost(N);$('qtyN').textContent=N;$('qty').disabled=busy;
  $('go5').disabled=busy||!afford(N);
  $('go5').textContent=free?(left>=N?`Otwórz ×${N} za darmo`:`×${N}: masz tylko ${left}`):!c?`Otwórz ×${N} gratis`:S.pts>=c?`Otwórz ×${N} za ${c} pkt`:`×${N}: brakuje ${c-S.pts} pkt`;
  const info=[];
  if(free)info.push(test?'Test: bez limitu':`Darmowe: ${left}/${FREE_MAX}`+(clock?` · +1 za ${clock}`:''));
  if(pityOn(crate))info.push(`Gwarancja Epickiej lub lepszej: najdalej za ${PITY-(S.pity||0)}`);
  if(S.gold>0)info.push(`✨ Złota chwila: jeszcze ${S.gold}`);
  $('info').textContent=info.join(' · ');$('info').classList.toggle('gold',S.gold>0);
  const lv=level();$('lvl').innerHTML=`Poz. ${lv.l} · ${lv.title}<i><u style="width:${lv.x/lv.need*100}%"></u></i>`;$('lvl').title=`${lv.x}/${lv.need} XP`;
  const w=waiting();$('tabR').textContent=w?`Nagrody (${w})`:'Nagrody';
  for(const b of $('crates').children)b.disabled=busy;
  for(const b of $('tabs').children)b.disabled=busy;
  $('testBtn').disabled=busy;
}
function choose(k){
  if(busy)return;pending=null;crate=k;
  for(const b of $('crates').children)b.setAttribute('aria-pressed',b.dataset.id===k.id);
  $('box').replaceChildren(BOX.el);$('box').classList.add('idle');BOX.set(CI(k.id+'c'),CI(k.id+'o'));closeRev();FX.off(true);
  $('box').hidden=false;$('reelWrap').hidden=true;
  $('bar').innerHTML=RAR.map((r,i)=>`<i style="width:${k.w[i]||0}%;background:${r[2]}"></i>`).join('');
  $('odds').querySelector('p').innerHTML=RAR.map((r,i)=>k.w[i]?`<span style="color:${r[2]}">${r[1]} ${pc(k.w[i])}</span>`:'').join('')+(KLISZA[k.id]?`<span style="color:#ff6a5e">Klisza ${pc(+(KLISZA[k.id]*100/Object.keys(SP).length).toFixed(3))}</span>`:'');
  for(const o of $('force').options)o.disabled=o.value!==''&&!k.w[idx(o.value)]&&!(o.value==='x'&&KLISZA[k.id]);$('force').value='';ui();
}
for(const k of CR){const b=document.createElement('button');b.dataset.id=k.id;b.style.setProperty('--k',k.c);
  const risk={w:'bez ryzyka',b:'ryzyko: niskie',f:'ryzyko: średnie',h:'ryzyko: wysokie',k:'ryzyko: średnie'}[k.id];
  b.innerHTML=art(k)+`<b>${k.n}</b><span>${k.price?k.price+' pkt':'za darmo'}</span><small>${risk}</small>`;b.onclick=()=>choose(k);$('crates').append(b)}
$('streakBtn').onclick=()=>{claimStreak();save();tone(880,.2,.08,'triangle');tone(1320,.3,.08,'triangle',.1);ui();rewards()};
setInterval(()=>{if(!busy&&!crate.price&&!$('open').hidden)ui()},1000);
$('plus').onclick=()=>{S.pts+=1000;save();ui()};
function show(name){
  if(busy)return;leave();
  if(name==='fish'){LOW.open();return}
  if(name==='proc'){PRZ.open();return}
  for(const id of ['open','binder','rewards'])$(id).hidden=id!==name;
  for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.dataset.tab===name);
  if(name==='binder'){binder();scrollTo(0,0)}
  if(name==='rewards'){rewards();scrollTo(0,0)}
}
for(const b of $('tabs').children)b.onclick=()=>show(b.dataset.tab);
function setTest(on){
  if(busy)return;test=on;S=load();migrate();$('testBar').hidden=!on;$('testBtn').style.background=on?'#6b5310':'';
  choose(CR[0]);show('open');
}
$('testBtn').onclick=()=>setTest(!test);
$('rst').onclick=()=>{if(busy||!test)return;S=fresh();migrate();save();choose(CR[0]);show('open')};
const sndLabel=()=>$('snd').textContent=muted?'🔇':'🔊';
$('snd').onclick=()=>{muted=!muted;try{localStorage.setItem('catchit.mute',muted?'1':'0')}catch(e){}sndLabel()};
sndLabel();
/* ---------- most do lowiska ---------- */
const FULL=15;
// szanse na karte z lowiska zaleza od klasy wyholowanej ryby
const FISH_W={n:[70,22,6,1.6,.35,.05,0],t:[30,35,23,9,2.5,.5,0],u:[0,30,35,24,8,2.5,.5]};
const fishDay=()=>{const f=S.fish||(S.fish={d:'',n:0,best:{},total:0});if(f.d!==today()){f.d=today();f.n=0}return f};
window.CATCH={
  SP,FULL,tone,noise,
  forced:()=>test?{sp:$('tSp').value,tier:$('tTier').value}:{},
  day:()=>fishDay().n,
  rank:idx,rar:r=>RAR[idx(r)],
  finish(sp,tier,kg,spot){
    const f=fishDay(),full=test||f.n<FULL,record_=kg>(f.best[sp]||0);
    const pts=full?(tier==='u'?30:tier==='t'?18:{bass:5,sum:7,ara:9,marl:11}[sp]):2;
    f.n++;f.total++;if(record_)f.best[sp]=kg;
    S.pts+=pts;gain(2);
    if(!full){save();ui();return {pts}}
    const r=(test&&$('force').value)||pick(RAR,a=>FISH_W[tier][idx(a[0])])[0];
    const c={sp,r,night:night(),tier:tier==='u'&&idx(r)<2?'t':tier,kg,p:pc(+(FISH_W[tier][idx(r)]/Object.keys(SP).length).toFixed(2)),d:stamp(),net:'Łowisko: '+spot};
    S.nr[key(c)]=(S.nr[key(c)]||0)+1;c.nr='#'+String(S.nr[key(c)]).padStart(4,'0');
    const fresh_=!owns(sp,r);
    add(c);const back=undo;record(c);S.hits[r]=(S.hits[r]||0)+1;
    if(idx(r)>=2)count('rare');if(c.tier!=='n')count('big');daily().sp[sp]=1;
    save();ui();
    let sold=false;
    return {pts,card:c,url:card(c),fresh:fresh_,record:record_,value:value(c),view:()=>view(c),
      sell(){
        if(sold)return;sold=true;
        const slot=S.col[back.r];if(back.old)slot.best[back.tier]=back.old;else delete slot.best[back.tier];
        slot.count--;S.pts+=value(c);count('sell');save();ui();
      }};
  }
};
/* ---------- most do przetworni ---------- */
const butcher=()=>{const b=S.butcher||(S.butcher={xp:0,up:{},streak:0,n:0});return b};
const bLevel=()=>{let l=1,x=butcher().xp;while(x>=25*l){x-=25*l;l++}return {l,x,need:25*l}};
window.PROC={
  tone,noise,pts:()=>S.pts,state:butcher,
  level:bLevel,isTest:()=>test,
  testStep(){const b=butcher(),a=bLevel(),before=BUTCHER_RANK.rank(a.l).i;b.xp+=a.need-a.x;save();const i=BUTCHER_RANK.rank(a.l+1).i;return i>before?i:null},
  forced:()=>test?$('tSp').value:'',
  buy(id,prices){const b=butcher(),l=b.up[id]||0;if(l>=3||S.pts<prices[l])return false;S.pts-=prices[l];b.up[id]=l+1;save();ui();return true},
  finish({grade,tip,fast}){
    const b=butcher(),parts=[];let pts=[0,2,4][grade];if(pts)parts.push(pts+' za robotę');
    if(tip&&grade){const t=1+(b.up.lada||0);pts+=t;parts.push(t+' napiwku')}
    if(fast){pts++;parts.push('1 za czas')}
    b.streak=grade===2?b.streak+1:0;if(grade===2&&b.streak%5===0){pts+=5;parts.push('5 za serię')}
    const xp=[1,5,10][grade]+(tip&&grade?3:0),before=bLevel().l;b.xp+=xp;b.n++;
    S.pts+=pts;if(grade)gain(1);
    let rankUp=null;
    for(let l=before+1;l<=bLevel().l;l++){
      S.pts+=15*l;const i=BUTCHER_RANK.rank(l).i;
      if(i>BUTCHER_RANK.rank(l-1).i){rankUp=i;S.giftF=(S.giftF||0)+1}
      toast(`🔪 ${BUTCHER_RANK.title(l)}: +${15*l} pkt`)
    }
    save();ui();return {pts,parts,xp,rankUp};
  }
};
migrate();choose(CR[0]);
// powrót z Rejsu (albo druga karta) zmienia zapis: wczytaj go od nowa
const reload=()=>{if(test||busy)return;S=load();ui()};
addEventListener('pageshow',e=>{if(e.persisted)reload()});addEventListener('storage',e=>{if(e.key===KEY())reload()});
if(new URLSearchParams(location.search).has('test'))setTest(true);
$('go').onclick=open;$('box').onclick=open;
})();
