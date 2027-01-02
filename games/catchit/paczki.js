// Sklep z paczkami, otwieranie (standardowe i ruletka), podsumowanie i ulepszanie. Logika gry i zapis: gra.js (window.GRA)
(()=>{
'use strict';
const G=window.GRA,{RAR,SP,SER,PER,UP}=G,$=i=>document.getElementById('pz-'+i),nf=n=>n.toLocaleString('pl-PL'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const el=(h,p)=>{const d=document.createElement('template');d.innerHTML=h.trim();const n=d.content.firstChild;if(p)p.append(n);return n};
const ix=G.idx,col=i=>RAR[i][2],PK=i=>`catchit/paczki/p${i+1}.webp?v=31`,pl=(n,a,b,c)=>n===1?a:n%10>1&&n%10<5&&(n%100<12||n%100>14)?b:c,lusk=n=>n+' '+pl(n,'łuska','łuski','łusek');
document.getElementById('open').innerHTML=`<div id="pz-shop"><div id="pz-flow"></div><h2 id="pz-sn"></h2><p id="pz-sd"></p><p id="pz-in"></p>
<div class="seg2" role="group" aria-label="Sposób otwierania"><button type="button" data-m="s">Standardowe</button><button type="button" data-m="r">Ruletka</button></div><div class="bt" id="pz-sb"></div>
<details><summary>Szanse na kartę</summary><ul>${RAR.map(r=>`<li><span style="color:${r[2]}">${r[1]}</span><span>${String(r[3]).replace('.',',')}%</span></li>`).join('')}</ul><p>W paczce jest ${PER} kart. Ostatnia jest zawsze co najmniej Niepospolita. Najdalej w ${G.PITY}. paczce z rzędu trafisz Epicką lub lepszą.</p></details></div>`;
document.getElementById('up').innerHTML=`<div id="pz-up"><div><h2>Twoje karty</h2><p>Wybierz kartę, którą masz co najmniej 2 razy. Jedna sztuka zawsze zostaje.</p><div id="pz-own"></div></div>
<div id="pz-upP"><div class="tw" id="pz-tw"></div><div id="pz-pl"></div><p class="hint2">Łuski dostajesz za ryby złowione w Rejsie: od 1 za Zwykłą do 40 za Sekretną. Sekretnej i Kliszy nie da się ulepszyć, trafisz je tylko w paczkach.</p></div></div>`;
const root=el('<div class="pz" id="pz-sc"></div>',document.body);
root.innerHTML=`<section id="pz-st" hidden><div id="pz-dk"></div><div id="pz-fx"></div><div id="pz-ring" hidden><div></div></div><div id="pz-ps"></div><div id="pz-reels" hidden></div><div id="pz-nm"></div><div id="pz-row"></div><div id="pz-fl"></div>
<div class="tb"><button type="button" id="pz-back">Wróć</button><b id="pz-ct"></b><span><button type="button" id="pz-skip" hidden>Pomiń</button><button type="button" id="pz-all" hidden>Pomiń wszystko</button></span></div><div class="msg"><p id="pz-mt"></p><button type="button" class="go" id="pz-go" hidden></button></div></section>
<section id="pz-sum" hidden><h2 id="pz-sh"></h2><div id="pz-sg"></div><div class="pbar" id="pz-sbr"></div></section>`;
let mode='s';try{mode=localStorage.getItem('catchit.tryb')==='r'?'r':'s'}catch(e){}
/* ---------- dzwiek ---------- */
let A=null;const ac=()=>{if(G.muted())return null;try{A=A||new (window.AudioContext||window.webkitAudioContext)();if(A.state==='suspended')A.resume()}catch(e){A=null}return A};
function tone(f,d=.3,v=.12,t='sine',at=0,to){const a=ac();if(!a)return;const o=a.createOscillator(),g=a.createGain(),n=a.currentTime+at;o.type=t;o.frequency.setValueAtTime(f,n);if(to)o.frequency.exponentialRampToValueAtTime(to,n+d);g.gain.setValueAtTime(0,n);g.gain.linearRampToValueAtTime(v,n+.012);g.gain.exponentialRampToValueAtTime(.0001,n+d);o.connect(g).connect(a.destination);o.start(n);o.stop(n+d+.05)}
function noise(d,v,f0,f1,q=1,at=0){const a=ac();if(!a)return;const b=a.createBuffer(1,a.sampleRate*d,a.sampleRate),x=b.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=(Math.random()*2-1)*(.55+.45*Math.sin(i*.021)*Math.random());const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain(),n=a.currentTime+at;s.buffer=b;f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(f0,n);f.frequency.exponentialRampToValueAtTime(f1,n+d);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.0001,n+d);s.connect(f).connect(g).connect(a.destination);s.start(n)}
const sfx={in:()=>noise(.22,.22,500,1800,.7),land:()=>{tone(120,.16,.16,'sine',0,60);noise(.06,.12,2500,900)},rip:(d=.4)=>noise(d,.5,2200,6500,.6),up:()=>noise(.3,.14,300,2400,.8),flip:()=>noise(.09,.2,1800,4200),click:()=>tone(900,.035,.05,'square'),
 hit:(i,k=1)=>{const n=[[392],[440,554],[440,554,659],[392,494,587,784],[392,523,659,784,1047],[196,294,392,587,784,1175],[523,784,1047,1319,1568,2093],[220,277,330,440,554,880]][i];n.forEach((f,j)=>tone(f,.5+i*.16,.09*k,i>3?'triangle':'sine',j*.055));if(i>3)tone(70,.9,.3*k,'sine',0,38)},tick:i=>tone(330+i*90,.14,.09,'triangle'),shut:()=>{noise(.05,.35,3500,1800,1.5);noise(.05,.28,1600,900,1.5,.07)}};
/* ---------- pomijanie i animacje ---------- */
let run=null,act=null;
const wait=ms=>new Promise(r=>{const me=run;if(!me||me.skip)return r();const f=()=>{clearTimeout(t);me.w.delete(f);r()},t=setTimeout(f,ms);me.w.add(f)});
function an(e,kf,o){const a=e.animate(kf,{fill:'forwards',easing:'cubic-bezier(.2,.8,.2,1)',...o,duration:calm?Math.min(o.duration,160):o.duration}),me=run;if(me){if(me.skip)a.finish();else me.a.add(a)}return a.finished.catch(()=>{}).then(()=>{me&&me.a.delete(a)})}
const skip=all=>{const me=run;if(!me)return;if(all)me.all=true;if(me.skip)return;me.skip=true;for(const a of[...me.a])try{a.finish()}catch(e){a.cancel()}for(const f of[...me.w])f()};
// czeka na klikniecie albo czas (t=0: tylko klikniecie)
const tap=(t,label)=>new Promise(ok=>{const me=run;if(!me||me.skip)return ok();let tm=0;const f=()=>{if(act===h)act=null;$('st').onclick=null;$('go').hidden=true;me.w.delete(f);clearTimeout(tm);ok()},h={key:k=>{if(k==='Enter'||k===' ')f()}};if(t)tm=setTimeout(f,t);me.w.add(f);act=h;
  if(label){$('go').hidden=false;$('go').textContent=label;$('go').onclick=f}setTimeout(()=>{if(act===h)$('st').onclick=e=>{if(!e.target.closest('button'))f()}},150)});
/* ---------- sklep ---------- */
let cur=0;
const packs=SER.map((s,i)=>{const b=el(`<button type="button" class="pk" aria-label="Paczka ${s.n}"><img src="${PK(i)}" alt=""></button>`,$('flow'));b.onclick=()=>{if(moved>10)return;if(i===cur&&s.on)begin(1);else{cur=i;shop();sfx.in()}};return b});
function shop(){
  const f=$('flow').getBoundingClientRect();if(!f.width)return;const w=Math.min((f.height-20)*.625,330,innerWidth*.56);$('flow').style.setProperty('--w',w+'px');
  packs.forEach((b,i)=>{const d=(i-cur+7)%5-2,a=Math.abs(d);b.style.transform=`translateX(${Math.sign(d)*(a?w*.62+(a-1)*w*.36:0)}px) translateZ(${-a*170}px) rotateY(${-Math.sign(d)*(a?38:0)}deg)`;b.style.zIndex=9-a;b.style.filter=`brightness(${[1,.55,.35][a]})`});
  const s=SER[cur];$('sn').textContent=s.n;$('sd').textContent=s.d;$('sb').textContent='';
  if(s.on)for(const n of[1,5,10]){const c=G.cost(n),b=el(`<button type="button" class="${n===1?'go':''}">Otwórz ${n}<small>${c?nf(c)+' pkt':'gratis'}</small></button>`,$('sb'));b.disabled=!G.afford(n);b.onclick=()=>begin(n)}
  else el('<button type="button" disabled>Wkrótce</button>',$('sb'));
  for(const b of root.parentNode.querySelectorAll('.seg2 button')){b.setAttribute('aria-pressed',b.dataset.m===mode);b.onclick=()=>{mode=b.dataset.m;try{localStorage.setItem('catchit.tryb',mode)}catch(e){}shop()}}
  info();
}
function info(){const g=G.gratis(),c=G.clock(),S=G.S,p=[];
  p.push(g?`Darmowe paczki: ${g}`:'Darmowa paczka'+(c?'':' gotowa'));if(c)p[0]+=` ${g?'(kolejna':''} za ${Math.floor(c/60)}:${String(c%60).padStart(2,'0')}${g?')':''}`;
  if(S.gold>0)p.push(`✨ Złota chwila: jeszcze ${S.gold}`);{const k=G.PITY-(S.pity||0);p.push(k<2?'Epicka lub lepsza w tej paczce':`Epicka lub lepsza najdalej w ${k}. paczce`)};$('in').textContent=p.join(' · ');}
let lastG=-1;setInterval(()=>{if(document.hidden||!$('st').hidden||$('shop').offsetParent===null)return;const g=G.gratis();if(g!==lastG){lastG=g;shop()}else info()},1000);
let sx=null,moved=0;$('flow').addEventListener('pointerdown',e=>{sx=e.clientX;moved=0});addEventListener('pointermove',e=>{if(sx!==null)moved=Math.max(moved,Math.abs(e.clientX-sx))});addEventListener('pointerup',e=>{if(sx===null)return;const d=e.clientX-sx;sx=null;if(Math.abs(d)>50){cur=(cur-Math.sign(d)+5)%5;shop()}setTimeout(()=>moved=0,30)});
/* ---------- scena ---------- */
function scene(id){$('st').hidden=id!=='st';$('sum').hidden=id!=='sum';document.documentElement.style.overflow=id?'hidden':'';G.hold(id==='st');if(!id)shop()}
function clean(){for(const i of['ps','fx','row','nm','reels','ct','mt'])$(i).textContent='';$('reels').hidden=true;$('ring').hidden=true;$('ring').firstElementChild.textContent='';$('go').hidden=true;$('skip').hidden=$('all').hidden=true;$('back').hidden=false;for(const i of['dk','fl','nm','st'])$(i).getAnimations().forEach(a=>a.cancel());$('st').onclick=$('st').onpointerdown=$('st').onpointermove=null}
const mkPack=(w,p)=>el(`<div class="pk" style="--w:${w}px;--k:#fff"><div class="beam"></div><img class="bd" src="${PK(cur)}" alt=""><div class="sl"></div><img class="tp" src="${PK(cur)}" alt=""></div>`,p);
let last=1;
function begin(n){if(!G.afford(n))return G.toast('Za mało punktów');last=n;document.activeElement&&document.activeElement.blur();clean();scene('st');run={skip:false,all:false,w:new Set,a:new Set};ac();n===1?ring():many(n)}
function quit(){const r=run;run=null;act=null;if(r)for(const a of[...r.a])a.cancel();clean();scene('')}
/* karuzela: gracz wybiera jedna z paczek dookola */
function ring(){
  const R=$('ring'),C=R.firstElementChild,N=10,W=innerWidth,H=$('st').clientHeight,w=Math.min(W*.44,H*.36,250),rad=Math.max(w*1.72,Math.min(W*.5,560));R.hidden=false;
  const ps=[...Array(N)].map((_,i)=>el(`<button type="button" class="pk" style="--w:${w}px" aria-label="Paczka ${i+1} z ${N}"><img src="${PK(cur)}" alt=""></button>`,C));
  let a=-150,v=0,drag=null,mv=0,done=false,snap=null,t0=performance.now();const me=run;$('mt').textContent='Zakręć i wybierz swoją paczkę';sfx.in();
  const draw=()=>{const k=calm?1:Math.min(1,(performance.now()-t0)/1100),e=1-(1-k)**3;
    C.style.transform=`translateZ(${-rad}px) rotateX(-9deg) rotateY(${a}deg)`;
    ps.forEach((b,i)=>{const g=i*360/N,c=Math.cos((g+a)*Math.PI/180);b.style.transform=`rotateY(${g}deg) translateZ(${rad*e}px) translateY(${(1-e)*500}px)`;b.style.filter=`brightness(${(.28+.72*Math.max(0,(c+.55)/1.55)).toFixed(2)})`;b.tabIndex=c>.3?0:-1})};
  const front=()=>{let m=-2,x=0;ps.forEach((b,i)=>{const c=Math.cos((i*360/N+a)*Math.PI/180);if(c>m){m=c;x=i}});return x};
  const loop=()=>{if(done||R.hidden||run!==me)return;if(!drag){if(snap!==null){a+=(snap-a)*.16;if(Math.abs(snap-a)<.1)snap=null}else{a+=v;v*=.955;if(Math.abs(v)<.05)a+=calm?0:.06}}draw();requestAnimationFrame(loop)};loop();
  const choose=async i=>{if(done)return;done=true;const r=ps[i].getBoundingClientRect(),st=$('st').getBoundingClientRect();$('mt').textContent='';sfx.up();
    ps.forEach((b,j)=>{if(j!==i)an(b,[{opacity:1},{opacity:0}],{duration:420})});
    const pw=Math.min(W*.62,H*.44,330),p=mkPack(pw,$('ps'));ps[i].style.visibility='hidden';p.style.top='46%';
    await an(p,[{transform:`translate(${r.left+r.width/2-W/2}px,${r.top+r.height/2-st.top-H*.46}px) scale(${r.width/pw})`},{transform:'translate(0,-14px) scale(1.06)',offset:.7},{transform:'none'}],{duration:760});
    if(run!==me)return;R.hidden=true;ready([p],1)};
  R.onpointerdown=e=>{drag={x:e.clientX,a,lx:e.clientX};mv=0;snap=null;v=0};
  R.onpointermove=e=>{if(!drag)return;const d=e.clientX-drag.x;mv=Math.max(mv,Math.abs(d));a=drag.a+d*.24;v=(e.clientX-drag.lx)*.24;drag.lx=e.clientX};
  R.onpointerup=R.onpointerleave=R.onpointercancel=()=>{drag=null};
  ps.forEach((b,i)=>b.onclick=()=>{if(mv<8)choose(i)});
  act={key:k=>{if(k==='ArrowRight'||k==='ArrowLeft'){v=0;snap=-(front()+(k==='ArrowRight'?1:-1))*360/N;while(snap-a>180)snap-=360;while(snap-a<-180)snap+=360}if(k==='Enter'||k===' ')choose(front())}};
}
/* 5 i 10: paczki wlatuja jedna za druga */
const grid=n=>{const W=innerWidth,H=$('st').clientHeight,rows=n===10||W<620&&n===5?2:1,per=n===10?5:rows===2?3:5,g=W<620?8:20,w=Math.min((W-28-g*(per-1))/per,(H-250-(rows-1)*26)/rows*.625,215);return[...Array(n)].map((_,i)=>{const r=Math.floor(i/per),c=i%per,k=Math.min(per,n-r*per);return{w,x:(c-(k-1)/2)*(w+g),y:(r-(rows-1)/2)*(w*1.6+26)-H*.02}})};
async function many(n){
  const g=grid(n),me=run,H=$('st').clientHeight,ps=g.map(q=>{const p=mkPack(q.w,$('ps'));p.style.top='46%';p.style.opacity=0;return p});$('skip').hidden=false;
  await Promise.all(ps.map(async(p,i)=>{await wait(i*(n===10?105:170));p.style.opacity=1;if(!me.skip)sfx.in();
    await an(p,[{transform:`translate(${g[i].x+innerWidth*.7}px,${H*.55}px) rotate(38deg) scale(1.5)`},{transform:`translate(${g[i].x}px,${g[i].y-10}px) rotate(-3deg) scale(1.04)`,offset:.78},{transform:`translate(${g[i].x}px,${g[i].y}px)`}],{duration:560});if(!me.skip)sfx.land()}));
  if(run!==me)return;me.skip=false;$('skip').hidden=true;ready(ps,n);
}
function ready(ps,n){
  $('go').hidden=false;$('go').textContent=n===1?'Otwórz':`Otwórz wszystkie ${n}`;$('mt').textContent=n===1?'Przeciągnij po górze paczki albo naciśnij przycisk':'Jeden ruch otwiera całą serię';
  const fire=()=>{if(!act||act.f!==fire)return;act=null;$('st').onpointerdown=$('st').onpointermove=null;tear(ps,n)};act={f:fire,key:k=>{if(k==='Enter'||k===' ')fire()}};$('go').onclick=fire;$('go').focus({preventScroll:true});
  let s=null;$('st').onpointerdown=e=>{if(!e.target.closest('button'))s=e.clientX};$('st').onpointermove=e=>{if(s!==null&&Math.abs(e.clientX-s)>90){s=null;fire()}};
}
async function tear(ps,n){
  const me=run,all=G.openPacks(cur,n);if(!all)return quit();
  const flat=all.flat();for(const c of flat){c.i=ix(c.r);c.c=col(c.i);c.up=G.card(c).then(u=>c.url=u).catch(()=>c.url=G.src(c))}
  $('go').hidden=true;$('back').hidden=true;$('mt').textContent='';$('skip').hidden=false;$('all').hidden=n===1;
  const one=async(p,cs,d)=>{const b=cs[PER-1].i;if(!me.skip)sfx.rip(d/1000);const sl=p.querySelector('.sl'),tp=p.querySelector('.tp');
    an(sl,[{opacity:0,clipPath:'inset(-60px 100% -60px -60px)'},{opacity:1,clipPath:'inset(-60px -60px -60px -60px)'}],{duration:d,easing:'linear'});
    await an(tp,[{transform:'none'},{transform:'translateY(-2%) rotate(5deg)',offset:.75},{transform:'translateY(-7%) rotate(16deg)'}],{duration:d,easing:'ease-in'});
    an(tp,[{transform:'translateY(-7%) rotate(16deg)',opacity:1},{transform:'translate(60%,-50%) rotate(120deg)',opacity:0}],{duration:520});
    // kolor wspina sie po rzadkosciach i zatrzymuje na najlepszej karcie w paczce
    const st=n===1?b:Math.min(b,3);an(p.querySelector('.beam'),[{opacity:0,transform:'scaleY(.2)'},{opacity:.75,transform:'none'}],{duration:300});
    for(let i=b-st;i<=b;i++){p.style.setProperty('--k',col(i));if(!me.skip&&i>0)sfx.tick(i);await wait(n===1?150+(b>3?i*26:0):70)}
    await an(p.querySelector('.bd'),[{filter:'brightness(1)'},{filter:`brightness(${b>3?1.7:1.25})`},{filter:'brightness(1)'}],{duration:n===1?380:220})};
  if(n===1)await one(ps[0],all[0],430);else await Promise.all(ps.map(async(p,i)=>{await wait(i*(n===10?130:200));await one(p,all[i],300)}));
  if(run!==me)return;await wait(n===1?100:350);
  if(n>1)ps.forEach(q=>an(q,[{opacity:1},{opacity:.13}],{duration:300}));
  for(let i=0;i<n;i++){
    if(me.all)break;me.skip=false;if(n>1)$('ct').textContent=`Paczka ${i+1} z ${n}`;await Promise.all(all[i].map(c=>c.up));if(run!==me)return;
    $('skip').hidden=false;$('skip').textContent=n>1?'Pomiń paczkę':'Pomiń';
    if(mode==='r')await reels(ps[i],all[i],n,me);else await cards(ps[i],all[i],n,me);
    if(run!==me)return;
  }
  me.skip=true;await Promise.all(flat.map(c=>c.up));if(run===me)summary(flat,n);
}
const unhide=p=>{p.getAnimations().filter(a=>a.effect.getKeyframes().some(k=>'opacity'in k)).forEach(a=>a.cancel());p.style.opacity=''};
/* standardowe: karta po karcie */
async function cards(p,cs,n,me){
  $('row').textContent='';const slots=cs.map(()=>el('<span></span>',$('row')));unhide(p);
  for(let i=0;i<PER;i++){if(me.skip)break;await reveal(i?null:p,cs[i],slots[i],n,me);if(run!==me)return}
  $('ps').querySelectorAll('.cv').forEach(v=>v.remove());p.style.visibility='hidden';$('nm').getAnimations().forEach(a=>a.cancel());$('dk').getAnimations().forEach(a=>a.cancel());$('fx').textContent='';
  cs.forEach((c,i)=>{if(!slots[i].firstChild)put(slots[i],c)});if(!me.skip)await wait(450);
}
const put=(q,c)=>{q.className='d';q.style.setProperty('--k',c.c);q.innerHTML=`<img src="${c.url}" alt="">`};
/* ruletka: piec pasow, kazdy zatrzymuje sie na jednej karcie */
const SHOWN=[46,30,15,6,2,1];
async function reels(p,cs,n,me){
  const B=$('reels'),H=$('st').clientHeight,W=innerWidth,gap=8,h=Math.min((H-170)/PER-gap,170),w=h*.75,step=w+gap,STOP=n===1?30:20,fish=Object.keys(SP).filter(k=>SP[k].ser===cur);
  an(p,[{opacity:1},{opacity:0}],{duration:260}).then(()=>p.style.visibility='hidden');B.textContent='';B.hidden=false;B.style.setProperty('--h',h+'px');el('<i class="pin"></i>',B);
  const filler=()=>{let x=Math.random()*100,i=0;while(i<5&&(x-=SHOWN[i])>0)i++;return{i,c:col(i),s:i>4?null:G.src({sp:fish[Math.floor(Math.random()*fish.length)],r:RAR[i][0],tier:'n'})}};
  const R=cs.map(c=>{const box=el('<div class="reel"><div></div></div>',B),t=box.firstChild;t.innerHTML=[...Array(STOP+Math.ceil(W/step/2)+2)].map((_,i)=>{const f=i===STOP?{i:c.i,c:c.c,s:c.i>4?null:c.url}:filler();return`<span style="--k:${f.c}">${f.s?`<img src="${f.s}" alt="">`:'<b>?</b>'}</span>`}).join('');return{c,box,t,end:STOP*step+w/2+(Math.random()-.5)*w*.66}});
  const t0=performance.now(),dur=k=>calm?200:n===1?2600+k*850:1400+k*380;let lastT=-1;
  await new Promise(ok=>{let left=PER;const fr=()=>{if(run!==me)return ok();const t=performance.now()-t0;
    R.forEach((r,k)=>{if(r.done)return;const q=me.skip?1:Math.min(1,t/dur(k)),x=r.end*(1-(1-q)**4);r.t.style.transform=`translateX(${W/2-x}px)`;
      if(k===PER-left){const m=Math.floor(x/step);if(m!==lastT){lastT=m;if(!me.skip)sfx.click()}}
      if(q>=1){r.done=1;left--;const s=r.t.children[STOP];if(r.c.i>4)s.innerHTML=`<img src="${r.c.url}" alt="">`;s.classList.add('win');r.box.classList.add('end');r.t.style.transition='transform .25s';r.t.style.transform=`translateX(${W/2-STOP*step-w/2}px)`;
        el(`<em style="--k:${r.c.c}">${RAR[r.c.i][1]}<small>${SP[r.c.sp].name}</small></em>`,r.box);if(!me.skip)sfx.hit(r.c.i,.7)}});
    if(left)requestAnimationFrame(fr);else ok()};fr()});
  if(run!==me)return;
  if(!me.skip)await tap(n===1?0:1300,n===1?'Dalej':null);
  for(const c of cs)if(c.i>=4&&!me.skip){B.style.opacity=.06;await reveal(null,c,null,n,me);if(run!==me)return}
  $('ps').querySelectorAll('.cv').forEach(v=>v.remove());$('fx').textContent='';$('nm').getAnimations().forEach(a=>a.cancel());$('dk').getAnimations().forEach(a=>a.cancel());B.style.opacity='';B.textContent='';B.hidden=true;
}
function effect(c,me){
  const F=$('fx');F.textContent='';F.style.setProperty('--k',c.c);const i=c.i,m=i<2?'-':i<4?'b':i===4?'a':i===5?'c':i===6?'ab':'c',P=.25+.1*i;
  an(el('<i class="gl"></i>',F),[{opacity:0,transform:'scale(.4)'},{opacity:Math.min(.75,.16+.09*i),transform:'none'}],{duration:500});
  if(m.includes('a')){const r=el('<i class="ry"></i>',F);an(r,[{opacity:0},{opacity:Math.min(.55,P*.7)}],{duration:600});if(!calm)r.animate([{transform:'rotate(0)'},{transform:'rotate(360deg)'}],{duration:60000,iterations:Infinity})}
  if(m.includes('b'))for(let j=0;j<2+Math.ceil(i/2);j++){const r=el('<i class="rg" style="opacity:0"></i>',F);r.animate([{opacity:0,transform:'scale(.5)'},{opacity:.9,transform:'scale(.9)',offset:.15},{opacity:0,transform:'scale(4)'}],{duration:calm?200:2100,delay:j*230,easing:'cubic-bezier(.1,.6,.3,1)'})}
  if(m.includes('c')){an($('fl'),[{opacity:.92},{opacity:0}],{duration:620,easing:'ease-out'});if(!me.skip)sfx.shut()}
}
const nice=c=>`${SP[c.sp].name}, ${String(c.kg).replace('.',',')} kg`+(c.tier==='t'?' · Trofeum':c.tier==='u'?' · Unikat':'');
async function reveal(p,c,slot,n,me){
  const W=innerWidth,H=$('st').clientHeight,cw=Math.min(W*.7,(H-(slot?320:235))*.72,380),st=$('st').getBoundingClientRect();$('st').style.setProperty('--cw',cw+'px');
  const v=el(`<div class="cv" style="--k:${c.c}"><img src="${c.url}" alt="${SP[c.sp].name}, ${RAR[c.i][1]}"><div class="bk"><b>CATCHIT</b></div></div>`,$('ps'));
  if(!me.skip)sfx.up();let x0=0,y0=H*.62,s0=.7;if(p){const r=p.getBoundingClientRect();x0=r.left+r.width/2-W/2;y0=r.top-st.top+r.height*.3-H*.45;s0=r.width*.86/cw}
  const fly=an(v,[{transform:`translate(${x0}px,${y0}px) scale(${s0})`,opacity:0},{opacity:1,offset:.15},{transform:'none',opacity:1}],{duration:p&&n===1?700:330});
  if(p)an(p,[{opacity:1},{opacity:0}],{duration:360});await fly;
  if(c.i>=3){an($('dk'),[{opacity:0},{opacity:.8}],{duration:300});for(let j=0;j<(c.i>4?3:2);j++){if(me.skip)break;tone(62,.22,.3,'sine',0,44);await an(v,[{transform:'scale(1)'},{transform:`scale(${1.03+j*.012})`},{transform:'scale(1)'}],{duration:c.i>4?420:330})}}
  if(!me.skip)sfx.flip();await an(v,[{transform:'perspective(1400px) rotateY(0) scale(1)'},{transform:'perspective(1400px) rotateY(89deg) scale(1.07)'}],{duration:170,easing:'ease-in'});
  if(!me.skip){effect(c,me);sfx.hit(c.i);if(c.i>=4&&!calm)an($('st'),[{transform:'none'},{transform:'translate(7px,-5px)'},{transform:'translate(-6px,5px)'},{transform:'translate(4px,3px)'},{transform:'none'}],{duration:360})}
  v.classList.add('g','o');await an(v,[{transform:'perspective(1400px) rotateY(-89deg) scale(1.07)'},{transform:'perspective(1400px) rotateY(0) scale(1)'}],{duration:300});
  const N=$('nm');N.style.setProperty('--k',c.c);N.innerHTML=`<span>${RAR[c.i][1]}</span> · ${nice(c)}<small>${c.first?'Nowa karta':'Powtórka'}</small>`;an(N,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:200});
  if(me.skip)return;
  await tap(c.i>=4?0:700+c.i*380,c.i>=4?'Dalej':null);if(me.skip||run!==me)return;
  an(N,[{opacity:1},{opacity:0}],{duration:110});if(c.i>=3)an($('dk'),[{opacity:.8},{opacity:0}],{duration:250});
  if(slot){const q=slot.getBoundingClientRect();await an(v,[{transform:'none'},{transform:`translate(${q.left+q.width/2-W/2}px,${q.top+q.height/2-st.top-H*.45}px) scale(${q.width/cw})`}],{duration:240,easing:'ease-in'});put(slot,c)}
  else await an(v,[{opacity:1},{opacity:0}],{duration:200});
  v.remove();$('fx').textContent='';
}
function summary(cs,n){
  run=null;act=null;clean();scene('sum');$('sum').scrollTop=0;cs=cs.slice().sort((a,b)=>b.i-a.i);const neu=cs.filter(c=>c.first).length;
  $('sh').textContent=`${n===1?'Twoja paczka':n===5?'5 paczek':'10 paczek'}: ${cs.length} kart`+(neu?`, ${neu} ${pl(neu,'nowa','nowe','nowych')}`:'');
  $('sg').className=n===1?'five':'';$('sg').textContent='';
  for(const c of cs){const b=el(`<button type="button" class="cd" style="--k:${c.c}"><img src="${c.url}" alt=""><span>${RAR[c.i][1]}${c.tier==='t'?' · Trofeum':c.tier==='u'?' · Unikat':''}</span><small>${c.first?'Nowa':'Powtórka'}</small></button>`,$('sg'));b.setAttribute('aria-label',`Obejrzyj: ${RAR[c.i][1]}, ${SP[c.sp].name}`);b.onclick=()=>G.view(c)}
  const B=$('sbr');B.textContent='';
  el('<button type="button" class="go">Zatrzymaj</button>',B).onclick=()=>scene('');
  const s=G.batchValue(cs),d=el(`<button type="button">${s?`Sprzedaj powtórki<small>${nf(s)} pkt</small>`:'Brak powtórek'}</button>`,B);d.disabled=!s;
  const again=el(`<button type="button">Jeszcze raz ${n}<small></small></button>`,B),re=()=>{again.disabled=!G.afford(n);again.lastChild.textContent=G.cost(n)?nf(G.cost(n))+' pkt':'gratis'};re();again.onclick=()=>begin(n);
  d.onclick=()=>{const v=G.sellBatch(cs);tone(880,.2,.08,'triangle');tone(1320,.3,.08,'triangle',.1);d.disabled=true;d.textContent=`Sprzedane: +${nf(v)} pkt`;re()};
}
$('skip').onclick=e=>{e.stopPropagation();skip()};$('all').onclick=e=>{e.stopPropagation();skip(true)};$('back').onclick=quit;
addEventListener('keydown',e=>{if(!document.getElementById('view').hidden)return;if(!$('st').hidden){if(e.key==='Escape')$('skip').hidden?$('back').hidden||quit():skip();else if(act&&!(e.target.closest&&e.target.closest('button')&&!e.key.startsWith('Arrow'))){act.key(e.key);if(e.key===' ')e.preventDefault()}}else if(!$('sum').hidden){if(e.key==='Escape')scene('')}else if($('shop').offsetParent!==null&&/^Arrow(Left|Right)$/.test(e.key)){cur=(cur+(e.key==='ArrowRight'?1:4))%5;shop()}});
/* ---------- ulepszanie ---------- */
let sel=null,busy=false,ver=0;
const parts=k=>{const u=G.unkey(k);return{...u,i:ix(u.r)}},nxt=k=>{const u=parts(k);return SP[u.sp].pre+RAR[u.i+1][0]};
const look=k=>{const u=parts(k),b=(G.S.col[k]||{}).best||{},t=['u','t','n'].find(t=>b[t])||'n';return G.card({sp:u.sp,r:u.r,tier:t,...b[t]})};
async function upg(){
  const S=G.S,v=++ver,ks=Object.keys(S.col).filter(k=>SP[G.unkey(k).sp]&&Object.keys(S.col[k].best).length).sort((a,b)=>G.canUp(b)-G.canUp(a)||parts(b).i-parts(a).i);if(!sel||!G.canUp(sel))sel=ks.find(G.canUp)||null;
  const O=$('own');O.textContent='';if(!ks.length)O.textContent='Nie masz jeszcze kart. Otwórz najpierw paczkę.';
  for(const k of ks){const u=parts(k),b=el(`<button type="button" class="cardb" style="--k:${col(u.i)}" aria-pressed="${k===sel}"><img src="${G.src({...u,tier:'n'})}" alt="" loading="lazy"><span>${RAR[u.i][1]}</span><small>${SP[u.sp].name}, masz: ${G.spares(k)+Object.keys(S.col[k].best).length}</small></button>`,O);b.disabled=!G.canUp(k);b.onclick=()=>{if(busy)return;sel=k;upg();if(innerWidth<760)$('upP').scrollIntoView({behavior:'smooth',block:'start'})}}
  const T=$('tw');T.textContent='';let t=0;
  if(sel){const q=nxt(sel);t=parts(q).i;const a=await look(sel),z=await look(q);if(v!==ver)return;el(`<img src="${a}" alt="">`,T);el('<svg viewBox="0 0 34 24" fill="none" stroke="#eef3f8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h28M21 3l9 9-9 9"/></svg>',T);el(`<img src="${z}" alt="" style="filter:brightness(.45)">`,T)}
  else el('<div class="q">Potrzebujesz powtórki karty od Zwykłej do Legendarnej</div>',T);
  $('pl').textContent='';
  for(let i=1;i<=5;i++){const n=(S.it||{})[i]||0,d=el(`<div class="pl ${i===t?'on':''}" style="--k:${col(i)}"><span>${RAR[i-1][1]} → <b>${RAR[i][1]}</b><small>masz ulepszaczy: ${n}</small></span><span class="bt"></span></div>`,$('pl')),z=d.lastElementChild;
    const b=el(`<button type="button">Kup<small>${lusk(UP[i])}</small></button>`,z);b.disabled=(S.sc||0)<UP[i]||busy;b.onclick=()=>{if(G.buyUp(i)){sfx.tick(i);upg()}};
    if(i===t){const u=el('<button type="button" class="go">Ulepsz</button>',z);u.disabled=!n||busy;u.onclick=()=>doUp(i)}}
}
async function doUp(i){
  if(busy)return;const im=$('tw').querySelectorAll('img');if(im.length<2)return;busy=true;const c=G.upgrade(sel);if(!c){busy=false;return upg()}
  im[1].src=await G.card(c);const k=col(i);$('tw').querySelector('svg').style.opacity=0;sfx.up();
  const go=(e,f,d)=>e.animate(f,{duration:calm?100:d,fill:'forwards',easing:'ease-in'}).finished,dx=(im[1].getBoundingClientRect().left-im[0].getBoundingClientRect().left)/2;
  await Promise.all([go(im[0],[{transform:'none'},{transform:`translateX(${dx}px)`}],380),go(im[1],[{transform:'none'},{transform:`translateX(${-dx}px)`}],380)]);
  sfx.hit(i);im[0].style.visibility='hidden';
  await go(im[1],[{transform:`translateX(${-dx}px) scale(.9)`,filter:'brightness(4)',boxShadow:`0 0 0 2px ${k},0 0 90px 30px ${k}`},{transform:`translateX(${-dx}px) scale(1.12)`,filter:'brightness(1)',boxShadow:`0 0 0 2px ${k},0 0 50px 8px ${k}`}],650);
  await new Promise(r=>setTimeout(r,1100));busy=false;upg();
}
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(shop,120)});
window.PACZKI={shop,up:upg,pick(k){sel=k;upg()},sync(){if($('st').hidden&&$('sum').hidden)shop()}};
})();
