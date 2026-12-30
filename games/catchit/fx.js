const FX=(()=>{
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const mk=z=>{const c=document.createElement('canvas');c.style.cssText=`position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:${z}`;c.className=z===11?'fxs':'fxp';document.body.append(c);return c};
const gc=mk(11),pc=mk(13),g=pc.getContext('2d');
const gl=gc.getContext('webgl',{premultipliedAlpha:true,alpha:true});
let U={},W=0,H=0;
if(gl){
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(o));return o};
  const pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`precision mediump float;
uniform vec2 res,src;uniform float t,smoke,fog,glow,rays,shock,beam,unit;uniform vec3 col;
float h(vec2 p){p=fract(p*vec2(.3183,.3679));p+=dot(p,p+19.19);return fract(p.x*p.y*95.43);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}
void main(){
 vec2 p=(vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)-src)/unit; float up=-p.y, r=length(p);
 vec2 q=vec2(p.x*2.2,p.y*2.2+t*.9); vec2 w=vec2(fbm(q+t*.21),fbm(q+5.2-t*.17));
 float d=fbm(q+w*2.2);
 float width=.34+max(up,0.)*.55;
 float plume=exp(-pow(p.x/width,2.))*smoothstep(-.12,.08,up)*exp(-max(up,0.)*1.05);
 float a=clamp(smoothstep(.34,.78,d)*plume*smoke*1.5,0.,.9);
 vec2 fq=vec2(p.x*1.7+t*.14,p.y*4.-t*.12);
 float fd=fbm(fq+fbm(fq*1.7+t*.2)*1.6);
 float low=exp(-pow((p.y-.52-abs(p.x)*.05)/.17,2.))*exp(-pow(p.x/1.25,4.));
 float fa=clamp(smoothstep(.38,.8,fd)*low*fog*1.35,0.,.7);
 float lit=exp(-r*1.8)*(glow*.9+.25);
 vec3 sm=mix(vec3(.34,.37,.43),vec3(.93,.95,1.),d)*(.55+lit)+col*lit*1.5;
 vec3 fm=mix(vec3(.45,.5,.6),vec3(.9,.93,1.),fd)*.8+col*exp(-r*1.1)*glow*.8;
 float A=a+fa*(1.-a);
 vec3 C=sm*a+fm*fa*(1.-a);
 float core=exp(-dot(p*vec2(1.6,5.5),p*vec2(1.6,5.5)))*.55+exp(-r*3.2)*.22;
 vec3 L=col*core*glow+vec3(1.)*exp(-dot(p*vec2(2.6,11.),p*vec2(2.6,11.)))*glow*.3;
 float an=atan(p.x,up);
 float ry=pow(clamp(n(vec2(an*9.+t*.55,t*.2))*.65+n(vec2(an*23.-t*.8,3.))*.55,0.,1.),3.);
 L+=col*ry*rays*exp(-r*.85)*smoothstep(.12,.55,r)*1.15;
 float bw=.16+up*.06;
 L+=(col*.8+.2)*exp(-pow(p.x/bw,2.))*smoothstep(-.02,.12,up)*beam*.55*(.65+.45*fbm(vec2(p.x*9.,p.y*2.+t*3.)));
 if(shock>0.&&shock<1.){float rr=shock*2.6;float ring=exp(-pow((length(p*vec2(1.,1.35))-rr)/(.03+shock*.09),2.));L+=(col*.6+.4)*ring*(1.-shock)*1.3;}
 float lum=max(L.r,max(L.g,L.b));
 gl_FragColor=vec4(C+L,clamp(A+lum*.55,0.,1.));
}`));
  gl.linkProgram(pr);gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const l=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  for(const k of ['res','src','t','smoke','fog','glow','rays','shock','beam','unit','col'])U[k]=gl.getUniformLocation(pr,k);
}
const Q=.55;
function size(){W=innerWidth;H=innerHeight;gc.width=W*Q;gc.height=H*Q;const d=Math.min(devicePixelRatio||1,2);pc.width=W*d;pc.height=H*d;g.setTransform(d,0,0,d,0,0)}
addEventListener('resize',size);size();
const cur={smoke:0,fog:0,glow:0,rays:0,beam:0},tar={smoke:0,fog:0,glow:0,rays:0,beam:0};
let col=[1,1,1],src=()=>[W/2,H/2],unit=300,shockT=-1,parts=[],bolts=[],flashA=0,flashC='#fff',run=false,last=0,T=0;
const rnd=(a,b)=>a+Math.random()*(b-a);
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
function wake(){if(!run){run=true;last=performance.now();requestAnimationFrame(frame)}}
function frame(ms){
  const dt=Math.min(.05,(ms-last)/1000);last=ms;T+=dt;
  let alive=0;
  for(const k in cur){cur[k]+=(tar[k]-cur[k])*Math.min(1,dt*(tar[k]>cur[k]?5:4));if(cur[k]<.004&&!tar[k])cur[k]=0;alive+=cur[k]}
  if(shockT>=0){shockT+=dt*1.5;if(shockT>1)shockT=-1;else alive++}
  const [sx,sy]=src();
  if(gl){
    gl.viewport(0,0,gc.width,gc.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    if(alive){gl.uniform2f(U.res,gc.width,gc.height);gl.uniform2f(U.src,sx*Q,sy*Q);gl.uniform1f(U.unit,unit*Q);gl.uniform1f(U.t,T);gl.uniform3fv(U.col,col);
      for(const k in cur)gl.uniform1f(U[k],cur[k]);gl.uniform1f(U.shock,shockT);gl.drawArrays(gl.TRIANGLES,0,3)}
  }
  g.clearRect(0,0,W,H);
  g.globalCompositeOperation='lighter';
  for(const p of parts){
    p.t+=dt;if(p.t<0)continue;
    const ox=p.x,oy=p.y;p.vy+=p.g*dt;p.vx*=1-p.drag*dt;p.vy*=1-p.drag*dt;p.x+=(p.vx+Math.sin(p.t*4+p.ph)*p.wob)*dt;p.y+=p.vy*dt;
    const a=Math.min(1,(1-p.t/p.life)*1.8);if(a<=0)continue;g.globalAlpha=a;g.fillStyle=g.strokeStyle=p.c;
    if(p.k==='spark'){g.lineWidth=p.s;g.lineCap='round';g.beginPath();g.moveTo(ox-p.vx*.018,oy-p.vy*.018);g.lineTo(p.x,p.y);g.stroke()}
    else if(p.k==='ember'){const f=.6+.4*Math.sin(p.t*17+p.ph);g.globalAlpha=a*.25*f;g.beginPath();g.arc(p.x,p.y,p.s*3.2,0,7);g.fill();g.globalAlpha=a*f;g.beginPath();g.arc(p.x,p.y,p.s,0,7);g.fill()}
    else if(p.k==='bubble'){g.lineWidth=1.3;g.beginPath();g.arc(p.x,p.y,p.s*2,0,7);g.stroke();g.beginPath();g.arc(p.x-p.s*.7,p.y-p.s*.7,p.s*.4,0,7);g.fill()}
    else if(p.k==='star'){const z=p.s*3*Math.max(0,Math.sin(p.t*6+p.ph));g.beginPath();g.moveTo(p.x-z,p.y);g.quadraticCurveTo(p.x,p.y,p.x,p.y-z);g.quadraticCurveTo(p.x,p.y,p.x+z,p.y);g.quadraticCurveTo(p.x,p.y,p.x,p.y+z);g.quadraticCurveTo(p.x,p.y,p.x-z,p.y);g.fill()}
    else{ // odlamek
      g.save();g.translate(p.x,p.y);g.rotate(p.t*p.spin+p.ph);g.scale(1,Math.abs(Math.sin(p.t*7+p.ph))*.8+.2);g.beginPath();g.moveTo(0,-p.s*2.4);g.lineTo(p.s,p.s);g.lineTo(-p.s*1.2,p.s*.6);g.closePath();g.fill();g.restore()}
  }
  parts=parts.filter(p=>p.t<p.life);
  for(const b of bolts){b.t+=dt;const a=Math.max(0,1-b.t/.28);if(!a)continue;
    for(const [w,al,c] of [[11,.14,b.c],[4,.5,b.c],[1.6,1,'#fff']]){g.globalAlpha=a*al;g.strokeStyle=c;g.lineWidth=w;g.beginPath();b.p.forEach((q,i)=>i?g.lineTo(q[0]+rnd(-2,2),q[1]+rnd(-2,2)):g.moveTo(q[0],q[1]));g.stroke()}}
  bolts=bolts.filter(b=>b.t<.28);
  g.globalCompositeOperation='source-over';
  if(flashA>0){g.globalAlpha=flashA;g.fillStyle=flashC;g.fillRect(0,0,W,H);flashA-=dt*2.4}
  g.globalAlpha=1;
  if(alive||parts.length||bolts.length||flashA>0)requestAnimationFrame(frame);else{run=false;g.clearRect(0,0,W,H)}
}
return {
  place(fn,u){src=fn;unit=u;wake()},
  color(h){col=rgb(h);wake()},
  set(o){Object.assign(tar,o);wake()},
  off(hard){for(const k in tar)tar[k]=0;if(hard){for(const k in cur)cur[k]=0;parts=[];bolts=[];flashA=0;shockT=-1}wake()},
  shock(){if(!still){shockT=0;wake()}},
  flash(a,c='#fff'){if(!still){flashA=a;flashC=c;wake()}},
  emit(kind,n,o={}){if(still)return;const [sx,sy]=src();
    for(let i=0;i<n;i++){const an=-Math.PI/2+rnd(-1,1)*(o.spread??3.14),v=rnd(.35,1)*(o.speed??400);
      parts.push(Object.assign({k:kind,x:(o.x??sx)+rnd(-1,1)*(o.w??10),y:(o.y??sy)+rnd(-1,1)*(o.h??6),vx:Math.cos(an)*v,vy:Math.sin(an)*v,g:o.g??300,drag:o.drag??.8,wob:o.wob??0,ph:rnd(0,6),spin:rnd(-9,9),s:rnd(.6,1)*(o.s??3),c:Array.isArray(o.c)?o.c[i%o.c.length]:o.c??'#fff',t:-rnd(0,o.delay??0),life:rnd(.6,1)*(o.life??1.6)}))}
    wake()},
  bolt(c,x1,y1){const [x0,y0]=src(),p=[[x0,y0]],n=11;for(let i=1;i<=n;i++){const k=i/n;p.push([x0+(x1-x0)*k+rnd(-30,30)*(1-k*.3),y0+(y1-y0)*k+rnd(-30,30)*(1-k*.3)])}bolts.push({p,c,t:0});wake()},
  get W(){return W},get H(){return H}
};
})();

/* skrzynka rysowana z dwoch zdjec: wieko obraca sie na zawiasie */
const BOX=(()=>{
  const c=document.createElement('canvas');c.width=520;c.height=406;const x=c.getContext('2d');let A,B,p=0,raf=0;
  const load=s=>new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.src=s});
  const HY=181,SEAM=217;
  function draw(){
    x.clearRect(0,0,520,406);if(!A)return;
    if(p<=0){x.drawImage(A,0,0);return}
    if(p>=1&&p<1.001){x.drawImage(B,0,0);return}
    x.drawImage(B,0,HY,520,406-HY,0,HY,520,406-HY);
    if(p<.45){const k=1-Math.pow(p/.45,2);x.drawImage(A,0,0,520,SEAM,0,HY-HY*Math.max(k,.02),520,SEAM*Math.max(k,.02))}
    else{const k=Math.max(.02,(p-.45)/.55);x.drawImage(B,0,0,520,HY,0,HY-HY*k,520,HY*k)}
  }
  return {el:c,
    async set(a,b){[A,B]=await Promise.all([load(a),load(b)]);p=0;draw()},
    close(){cancelAnimationFrame(raf);p=0;draw()},
    open(){return new Promise(ok=>{const t0=performance.now();const step=n=>{const k=Math.min(1,(n-t0)/520),s=1.9;p=k<1?Math.max(.001,1+(s+1)*Math.pow(k-1,3)+s*Math.pow(k-1,2)):1;draw();if(k<1)raf=requestAnimationFrame(step);else ok()};raf=requestAnimationFrame(step)})}
  };
})();
