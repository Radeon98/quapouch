
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v,a,b) => v<a?a:v>b?b:v;
const lerp = (a,b,t) => a+(b-a)*t;
const smooth = t => { t = clamp(t,0,1); return t*t*(3-2*t); };
const rnd = (a,b) => a + Math.random()*(b-a);
const LANE = 3.75, FAR = 380, STEP = 4, BACK = 184;

/* ---------- WebGL ---------- */
const glc = $('gl'), ui = $('ui'), g = ui.getContext('2d');
const gl = glc.getContext('webgl', {antialias:true, powerPreference:'high-performance'});
if (!gl) { $('start').querySelector('p').textContent = 'Ta przeglądarka nie obsługuje WebGL.'; $('go').hidden = true; throw new Error('no webgl'); }
function program(vs, fs){
  const p = gl.createProgram();
  for (const [t,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
    const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p); return p;
}
// scena: pozycja, kolor (a=1 → kolor nadwozia z uTint), normalna, świecenie
const scene = program(`
attribute vec3 aPos; attribute vec4 aCol; attribute vec3 aNor; attribute float aEm; attribute vec2 aUv; varying vec2 vUv;
uniform mat4 uProj, uView; uniform vec3 uOff, uTint, uSun, uSunCol, uAmb; uniform float uMir, uHead, uGlow, uYaw, uRoad, uCar, uFill; uniform mat3 uRot;
varying vec3 vCol, vBase, vPos, vN; varying float vDist, vAsphalt, vGloss, vCar, vPaint; varying vec3 vM, vMN;
void main(){
  vMN = aNor; vPaint = aCol.a; vM = aPos; vUv = aUv;
  float c = cos(uYaw), s = sin(uYaw);
  vec3 q = uRot*vec3(aPos.x*c - aPos.z*s, aPos.y, aPos.x*s + aPos.z*c);
  vec3 w = q + uOff;
  vec3 n = uRot*vec3(aNor.x*c - aNor.z*s, aNor.y, aNor.x*s + aNor.z*c);
  vec3 base = mix(aCol.rgb, aCol.rgb*uTint, aCol.a);
  vec3 lit = base*(uAmb + uSunCol*max(dot(n,uSun),0.) + uFill*(.65 + .35*n.y));
  vCol = mix(lit, aCol.rgb*uGlow, aEm);
  vDist = length(w.xz)*(1. - aEm*.55);
  vBase = base*(1. - aEm)*uHead; vPos = w;
  vAsphalt = uRoad*step(.08, aCol.r)*step(aCol.r, .1)*step(.99, aNor.y);
  float glass = (1. - aCol.a)*step(abs(aCol.r - .07), .004)*step(abs(aCol.b - .15), .004);
  vN = n; vCar = uCar*(1. - aEm);
  vGloss = max(max(aCol.a*.75, glass), step(.45, aCol.r)*step(aCol.r, .56)*(1. - aCol.a)*.5);   // lakier, szyba, felga
  vec4 v = uView*vec4(w.x, w.y, w.z*uMir, 1.);
  gl_Position = uProj*v;
}`, `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uCarTex, uAsph; uniform float uTex; varying vec2 vUv;
uniform vec3 uFog; uniform float uDensity, uCone, uBeam, uLaneOff, uCarbon, uMatte, uStudio; uniform vec2 uScroll;
uniform float uBikePaint, uFade; uniform vec3 uPaintCol;
varying vec3 vCol, vBase, vPos, vN; varying float vDist, vAsphalt, vGloss, vCar, vPaint; varying vec3 vM, vMN;
uniform sampler2D uVin; uniform float uVinyl; uniform vec3 uVinA, uVinB, uVinQ;
// malowanie: maska rysowana w 2D, rzutowana z boku (góra tekstury) i z góry (dół); p w układzie modelu garażowego
vec3 vinyl(vec3 base, vec3 p, vec3 n, out float glow){
  float u = (p.z + .9)/1.95, side = step(abs(n.y), abs(n.x) + .2);
  vec2 uvS = vec2(u, (.56 - p.y)*.5), uvT = vec2(u, .5 + (p.x + .4)/.8*.5);
  vec3 m = texture2D(uVin, side > .5 ? uvS : uvT).rgb;
  vec2 uvQ = vec2(p.x > 0. ? .462 - u : u, uvS.y);                 // Q nie może być odbite po prawej stronie
  glow = texture2D(uVin, uvQ).b*side*step(.5, uVinyl);
  if (uVinyl < .5) return base;
  return mix(mix(base, uVinB, m.g), uVinA, m.r);
}
float hash(vec2 p){ return fract(sin(dot(mod(p, 289.), vec2(12.9898,78.233)))*43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+1.), f.x), f.y);
}
void main(){
  // reflektor motocykla
  float ahead = -vPos.z;
  float ax = abs(vPos.x);
  float low  = (1. - smoothstep(24., 52., ahead))*(1. - smoothstep(2.5 + ahead*.2, 6. + ahead*.34, ax));
  float high = (1. - smoothstep(90., 230., ahead))*(1. - smoothstep(2. + ahead*.1, 7. + ahead*.2, ax))*(1.6 + 1.6*exp(-pow(ax/(2. + ahead*.07), 2.)));
  float cone = mix(low, max(low, high), uBeam)*smoothstep(-.5, 4., ahead)*uCone;
  float f = 1. - exp(-pow(vDist*uDensity, 2.));
  vec3 col = vCol + vBase*cone*vec3(.9,.95,1.)*1.15;
  if (vCar > .5) {                                       // auta: reflektor rzeźbi kształt, lakier odbija otoczenie
    vec3 N = normalize(vN), V = normalize(vec3(0., 1.2, 0.) - vPos);
    if (dot(N, V) < 0.) N = -N;
    float NV = max(dot(N, V), 0.);
    vec3 tx = uTex > .5 ? texture2D(uCarTex, vUv).rgb : vec3(1.);           // auta z modeli: kolor z tekstury
    col = (vCol + vBase*cone*vec3(.9,.95,1.)*(.08 + .55*NV*NV))*tx;
    vec3 R = reflect(-V, N);
    vec3 env = mix(uFog*1.3, vec3(.03,.045,.11), smoothstep(.05, .6, R.y));
    env += vec3(.32,.34,.48)*exp(-pow((R.y - .09)/.09, 2.));                 // łuna nad horyzontem
    env = mix(vec3(.012,.012,.018), env, smoothstep(-.18, .02, R.y));
    float fres = .09 + .91*pow(1. - NV, 4.);
    if (uStudio > .5) {                                       // garaż: softboxy nad i z boku, ciepłe kontrświatło
      vec3 Nw = normalize(vN), Vw = normalize(vec3(0., 1.5, 0.) - vPos); NV = max(dot(Nw, Vw), 0.); R = reflect(-Vw, Nw);
      float key = max(dot(Nw, normalize(vec3(-.35,.85,.4))), 0.), rim = pow(1. - NV, 3.)*max(dot(Nw, normalize(vec3(.6,.3,-.75))), 0.);
      col = vBase*(.3 + .75*key + .2*max(Nw.y, 0.) + .22*max(dot(Nw, normalize(vec3(.8,.1,.5))), 0.)) + vBase*rim*vec3(1.,.82,.7)*1.4;
      float box = smoothstep(.55, .7, R.y)*(.55 + .45*smoothstep(.2, .0, abs(R.x)));                         // duży softbox u góry
      float strip = smoothstep(.2, .05, abs(R.y - .18))*smoothstep(.5, .8, abs(R.x));                         // pionowe paski po bokach
      env = vec3(.02,.025,.04) + vec3(.85,.9,1.)*box + vec3(.55,.65,.9)*strip*.8;
      fres = .06 + .94*pow(1. - NV, 5.);
    }
    if (uCarbon > .5 && vPaint > .5) {                        // splot włókna węglowego
      vec2 q = vec2(vM.x + vM.y, vM.z)*95.; float tw = step(.5, fract((floor(q.x) + floor(q.y))*.25));
      col *= .28 + .5*tw*fract(q.x) + .5*(1. - tw)*fract(q.y);
    }
    float glow = 0.;
    if (uBikePaint > .5 && vPaint > .5) col *= vinyl(uPaintCol, vM, vMN, glow);
    col += env*fres*vGloss*1.6*(1. - .8*uMatte*vPaint);
    col += vec3(.75,.82,1.)*pow(max(dot(R, vec3(.5,.55,-.67)), 0.), 40.)*.8*vGloss;      // księżyc
    col += vec3(.9,.95,1.)*cone*pow(NV, 60.)*.35*vGloss;                                // błysk reflektora
    col = mix(col, uVinQ*1.25, max(smoothstep(.55, .95, glow), glow*.3));                                  // świecące Q
  }
  if (vAsphalt > .5) {                                   // czysty asfalt: drobne kruszywo i lekkie wygładzone koleiny
    vec2 g = vec2(vPos.x + uScroll.y, -vPos.z + uScroll.x);
    vec3 as_ = texture2D(uAsph, g*.5).rgb;            // ambientCG Asphalt025C: ziarno, nachylenie, szorstkość
    col *= 1. + (as_.r - .5)*.5;
    float lane = fract(g.x/3.75 + uLaneOff);
    col *= 1. - .07*(exp(-pow((lane - .28)/.07, 2.)) + exp(-pow((lane - .72)/.07, 2.)));
    float graze = pow(1. - clamp(1.15/(length(vPos.xz) + 1.15), 0., 1.), 6.);
    col += vec3(.045,.07,.14)*graze*(1.5 - as_.b);                                          // chłodny połysk pod płaskim kątem
    col += vec3(.86,.92,1.)*cone*max(.075 + (as_.g - .5)*.13 + (as_.r - .5)*.05, 0.);
  }
  gl_FragColor = vec4(mix(col, uFog, clamp(f,0.,1.)), 1. - uFade);
}`);
// niebo: gwiazdy i księżyc ze zdjęcia, płaskie mesy na horyzoncie, pustynia
const sky = program(`
attribute vec2 a; varying vec2 v; void main(){ v = a; gl_Position = vec4(a,.999,1.); }`, `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;
uniform vec3 uTop, uFog, uSea;
uniform float uAspect, uTan, uRoll, uHorizon, uPitch, uMir;
uniform sampler2D uMoon;
void main(){
  vec2 p = vec2(v.x*uAspect, v.y - uHorizon)*uTan;      // uHorizon: środek rzutowania
  float c = cos(uRoll), s = sin(uRoll);
  p = vec2(c*p.x + s*p.y, -s*p.x + c*p.y);
  p.y -= uPitch;
  float e = p.y;
  vec3 col = mix(uFog, uTop*.7, smoothstep(.0, .14, e));
  if (uMir > 0.) {                                      // księżyc stoi w miejscu na ekranie
    vec2 d = (v - vec2(.64, .5))*vec2(uAspect, 1.)/.085;
    float r = length(d);
    vec3 moon = texture2D(uMoon, clamp(d*vec2(.5,-.5)*.72 + .5, 0., 1.)).rgb;
    col = mix(col, max(col, moon), 1. - smoothstep(.95, 1.25, r));
    col += vec3(.55,.62,.8)*.09*exp(-r*r*.3);
  }
  if (e < 0.) col = mix(uFog, uSea, smoothstep(0., -.09, e));
  gl_FragColor = vec4(col, 1.);
}`);
// poświata świateł aut (tylko one świecą mocniej)
const glow = program(`
attribute vec3 aPos; attribute vec4 aCol; uniform mat4 uProj, uView; uniform float uPx; varying vec4 vCol;
void main(){ gl_Position = uProj*uView*vec4(aPos,1.); gl_PointSize = clamp(uPx*aCol.a/gl_Position.w, 2., 60.); vCol = aCol; }`, `
precision mediump float; varying vec4 vCol;
void main(){ float r = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vCol.rgb*pow(max(1.-r,0.),2.2)*.75, 1.); }`);
const GL_A = {p:gl.getAttribLocation(glow,'aPos'), c:gl.getAttribLocation(glow,'aCol')};
const GL_U = {proj:gl.getUniformLocation(glow,'uProj'), view:gl.getUniformLocation(glow,'uView'), px:gl.getUniformLocation(glow,'uPx')};
const glowBuf = gl.createBuffer(), glowData = new Float32Array(7*512);
const A = {}, U = {}, S = {};
for (const n of ['aPos','aCol','aNor','aEm']) A[n] = gl.getAttribLocation(scene, n);
for (const n of ['uVin','uVinyl','uVinA','uVinB','uVinQ','uBikePaint','uFade','uPaintCol','uTex','uCarTex','uAsph','uStudio','uCarbon','uMatte','uBeam','uLaneOff','uCone','uRot','uFill','uCar','uRoad','uScroll','uProj','uView','uOff','uTint','uSun','uSunCol','uAmb','uMir','uHead','uGlow','uYaw','uFog','uDensity']) U[n] = gl.getUniformLocation(scene, n);
for (const n of ['uTop','uHor','uFog','uSea','uHill','uAspect','uTan','uRoll','uHorizon','uPitch','uHeading','uMir','uTime','uStars','uMoon']) S[n] = gl.getUniformLocation(sky, n);
const skyA = gl.getAttribLocation(sky, 'a');
const skyBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);

const quad = program(`
attribute vec2 a, t; varying vec2 v; void main(){ v = t; gl_Position = vec4(a,0.,1.); }`, `
precision mediump float; varying vec2 v; uniform sampler2D tex; void main(){ gl_FragColor = texture2D(tex, v); }`);
const qa = gl.getAttribLocation(quad,'a'), qt = gl.getAttribLocation(quad,'t'), quadBuf = gl.createBuffer(), quadData = new Float32Array(16);
const MW = 256, MH = 120;
const targets = [0,1].map(()=>{
  const tex=gl.createTexture(), fb=gl.createFramebuffer(), depth=gl.createRenderbuffer();
  gl.bindTexture(gl.TEXTURE_2D,tex); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,MW,MH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  for (const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth); gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,MW,MH);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {tex,fb};
});

/* ---------- siatki (low poly) ---------- */
const STRIDE = 11;
class Mesh {
  constructor(max){ this.d = new Float32Array(max*STRIDE); this.n = 0; this.buf = gl.createBuffer(); }
  v(p,col,nor,em,tint){
    if ((this.n+1)*STRIDE > this.d.length) return;
    this.d.set([p[0],p[1],p[2],col[0],col[1],col[2],tint,nor[0],nor[1],nor[2],em], this.n++*STRIDE);
  }
  tri(a,b,c,col,em=0,tint=0){
    const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2], vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
    let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    const l=Math.hypot(nx,ny,nz)||1; nx/=l; ny/=l; nz/=l;
    if (ny<-.3) { nx=-nx; ny=-ny; nz=-nz; }
    const n=[nx,ny,nz];
    this.v(a,col,n,em,tint); this.v(b,col,n,em,tint); this.v(c,col,n,em,tint);
  }
  quad(a,b,c,d,col,em=0,tint=0){ this.tri(a,b,c,col,em,tint); this.tri(a,c,d,col,em,tint); }
  // bryła między dolnym i górnym prostokątem: [połowa szerokości, z przód, z tył, y]
  slab(b,t,col,tint=0,em=0,x=0){
    const B=[[x-b[0],b[3],b[1]],[x+b[0],b[3],b[1]],[x+b[0],b[3],b[2]],[x-b[0],b[3],b[2]]];
    const T=[[x-t[0],t[3],t[1]],[x+t[0],t[3],t[1]],[x+t[0],t[3],t[2]],[x-t[0],t[3],t[2]]];
    this.quad(T[0],T[1],T[2],T[3],col,em,tint);
    for (let i=0;i<4;i++){ const j=(i+1)%4; this.quad(B[i],B[j],T[j],T[i],col,em,tint); }
  }
  box(x,y,z,w,h,d,col,em=0,tint=0){ this.slab([w/2,z-d/2,z+d/2,y-h/2],[w/2,z-d/2,z+d/2,y+h/2],col,tint,em,x); }
  wheel(x,z,r,w){
    for (let i=0;i<10;i++){
      const a=i/10*6.2832, b=(i+1)/10*6.2832;
      const P=(an,xx,rr)=>[xx, r+Math.sin(an)*rr, z+Math.cos(an)*rr];
      const out = x + Math.sign(x)*w/2, inn = x - Math.sign(x)*w/2;
      this.quad(P(a,inn,r),P(b,inn,r),P(b,out,r),P(a,out,r),[.035,.035,.04]);
      this.tri([out,r,z],P(a,out,r),P(b,out,r),[.04,.04,.045]);
      this.tri([out+Math.sign(x)*.01,r,z],P(a,out+Math.sign(x)*.01,r*.55),P(b,out+Math.sign(x)*.01,r*.55),[.42,.44,.48]);
    }
  }
  drawScreen(){ const n=this.screen; this.screen=0; const ni=this.ni, mu=this.stockMuffler; this.stockMuffler=0;
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buf); const s=STRIDE*4; gl.vertexAttribPointer(A.aPos,3,gl.FLOAT,false,s,0); gl.vertexAttribPointer(A.aCol,4,gl.FLOAT,false,s,12); gl.vertexAttribPointer(A.aNor,3,gl.FLOAT,false,s,28); gl.vertexAttribPointer(A.aEm,1,gl.FLOAT,false,s,40);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib); gl.drawElements(gl.TRIANGLES,n,gl.UNSIGNED_INT,(ni-n)*4); this.screen=n; this.stockMuffler=mu; }
  index(ix){ this.ib=gl.createBuffer(); this.ni=ix.length; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ix,gl.STATIC_DRAW); return this; }
  upload(usage=gl.STATIC_DRAW){ gl.bindBuffer(gl.ARRAY_BUFFER,this.buf); gl.bufferData(gl.ARRAY_BUFFER,this.d.subarray(0,this.n*STRIDE),usage); return this; }
  draw(){
    if (!this.n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);
    const s=STRIDE*4;
    gl.vertexAttribPointer(A.aPos,3,gl.FLOAT,false,s,0);
    gl.vertexAttribPointer(A.aCol,4,gl.FLOAT,false,s,12);
    gl.vertexAttribPointer(A.aNor,3,gl.FLOAT,false,s,28);
    gl.vertexAttribPointer(A.aEm,1,gl.FLOAT,false,s,40);
    if (this.ib){ gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib); gl.drawElements(gl.TRIANGLES,this.ni-(this.screen||0)-(this.stockMuffler && cfg.exhaust?this.stockMuffler:0),gl.UNSIGNED_INT,0); }
    else gl.drawArrays(gl.TRIANGLES,0,this.n);
  }
}
const WHITE=[1,1,1], GLASS=[.07,.1,.15], DARK=[.05,.05,.06], RED=[1,.06,.08], AMBER=[1,.62,.05];
/* Nadwozia: przekrój przeciągany wzdłuż auta według profilu (maska, szyby, dach, bagażnik),
   z wycięciami na koła i wygładzonymi normalnymi. Przód = -z. */
const lerpAt = (pts,z) => {
  if (z<=pts[0][0]) return pts[0][1];
  for (let i=1;i<pts.length;i++) if (z<=pts[i][0]){ const [a,va]=pts[i-1], [b,vb]=pts[i]; return va+(vb-va)*(z-a)/(b-a); }
  return pts[pts.length-1][1];
};
const PILLAR=[.03,.035,.045], TRIM=[.045,.047,.055];
function loft(m, S){
  const zs=new Set(); for (let z=S.z0; z<S.z1; z+=.11) zs.add(+z.toFixed(3));
  zs.add(S.z1); [...S.top,...S.belt].forEach(q=>{ if (q[0]>=S.z0 && q[0]<=S.z1) zs.add(q[0]); });
  const Z=[...zs].sort((a,b)=>a-b);
  const rows=Z.map(z=>{
    const w=S.hw*lerpAt(S.width,z), belt=lerpAt(S.belt,z), top=Math.max(lerpAt(S.top,z),belt+.02);
    let yb=S.base;
    for (const a of S.axles){ const R=S.wr+.075, d=z-a; if (Math.abs(d)<R) yb=Math.max(yb, S.wr+Math.sqrt(R*R-d*d)); }
    yb=Math.min(yb,belt-.1);
    const g=clamp((top-belt)/.42,0,1), rw=w*(.93-.2*g);
    const half=[[w*.9,yb],[w*.99,yb+.09],[w,(yb+belt)/2+.05],[w*.975,belt-.06],[w*.93,belt],
                [rw,Math.max(belt+.01,top-.08)],[rw*.8,top],[0,top+.035]];
    const ring=half.concat(half.slice(0,7).reverse().map(p=>[-p[0],p[1]]));
    return {z,g,ring:ring.map(p=>[p[0],p[1],z]), cy:(yb+top)/2};
  });
  const N=rows[0].ring.length, sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const nor=rows.map((r,i)=>r.ring.map((p,j)=>{
    const a=sub(rows[Math.min(i+1,rows.length-1)].ring[j], rows[Math.max(i-1,0)].ring[j]);
    const b=sub(r.ring[Math.min(j+1,N-1)], r.ring[Math.max(j-1,0)]);
    let n=[a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const l=Math.hypot(...n)||1; n=n.map(v=>v/l);
    if (n[0]*p[0]+n[1]*(p[1]-r.cy)<0) n=n.map(v=>-v);
    return n;
  }));
  const inside=(list,z)=>list.some(([a,b])=>z>a && z<b);
  for (let i=0;i<rows.length-1;i++){
    const zm=(rows[i].z+rows[i+1].z)/2, g=(rows[i].g+rows[i+1].g)/2;
    for (let j=0;j<N-1;j++){
      const k=j<7?j:13-j;                                  // 0..6 od progu do środka dachu
      let col=S.paint, tint=1;
      if (k===0){ col=TRIM; tint=0; }
      else if (k===4 && g>.3 && inside(S.side,zm)){ col=GLASS; tint=0; }
      else if (k===4 && g>.3 && inside(S.pillar||[],zm)){ col=PILLAR; tint=0; }
      else if (k>=5 && inside(S.screen,zm)){ col=GLASS; tint=0; }
      else if (k>=5 && inside(S.open||[],zm)){ col=DARK; tint=0; }
      for (const [a,b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]) m.v(rows[a].ring[b],col,nor[a][b],0,tint);
    }
    m.quad(rows[i].ring[0],rows[i+1].ring[0],rows[i+1].ring[N-1],rows[i].ring[N-1],DARK);   // podwozie
  }
  for (const [r,nz] of [[rows[0],-1],[rows[rows.length-1],1]]){     // przód i tył
    const c=[0,r.cy,r.z+nz*.02];
    for (let j=0;j<N;j++){ const a=r.ring[j], b=r.ring[(j+1)%N]; for (const p of [c,a,b]) m.v(p,S.paint,[0,.12,nz*.99],0,1); }
  }
}
function wheel(m,x,z,r,w){
  const s=Math.sign(x), n=20;
  const P=(an,dx,rr)=>[x+s*dx, r+Math.sin(an)*rr, z+Math.cos(an)*rr];
  const ring=(i,a,b,col,nr)=>{                       // pierścień między (dx,promień) a i b
    const a0=i/n*6.2832, a1=(i+1)/n*6.2832;
    for (const [an,q] of [[a0,a],[a1,a],[a1,b],[a0,a],[a1,b],[a0,b]])
      m.v(P(an,q[0],q[1]), col, [s*nr[0], Math.sin(an)*nr[1], Math.cos(an)*nr[1]], 0, 0);
  };
  const TYRE=[.032,.033,.038], ALLOY=[.5,.52,.57], HUB=[.13,.14,.16];
  for (let i=0;i<n;i++){
    ring(i,[-w/2,r*.93],[-w*.3,r],TYRE,[-.5,.85]); ring(i,[-w*.3,r],[w*.3,r],TYRE,[0,1]);
    ring(i,[w*.3,r],[w/2,r*.92],TYRE,[.5,.85]);    ring(i,[w/2,r*.92],[w/2,r*.66],TYRE,[1,0]);
    ring(i,[w/2+.012,r*.66],[w/2,r*.57],ALLOY,[.8,.6]);
    ring(i,[w/2-.05,r*.57],[w/2-.05,r*.16],(i%4<2)?ALLOY:HUB,[1,0]);     // pięć ramion
    ring(i,[w/2+.02,r*.16],[w/2+.02,0],ALLOY,[1,0]);
  }
}
// wymiary i sylwetki: top = linia dachu/maski, belt = linia okien (z liczone od środka auta)
const CARS = {
  hatch: {w:1.74, len:3.9, wr:.32, base:.26, light:.86, mirror:[-.72,1.04],
    top:[[-1.95,.62],[-1.84,.78],[-1.3,.9],[-.85,1.0],[-.2,1.5],[.3,1.55],[1.3,1.5],[1.8,1.2],[1.95,.95]],
    belt:[[-1.95,.58],[-1.3,.84],[-.85,.97],[1.95,1.02]],
    screen:[[-.85,-.2],[1.35,1.85]], side:[[-.55,.2],[.32,1.2]], pillar:[[.2,.32]]},
  sedan: {w:1.82, len:4.6, wr:.34, base:.25, light:.78, mirror:[-.82,1.0],
    top:[[-2.3,.6],[-2.18,.73],[-1.7,.85],[-.95,.96],[-.55,1.22],[-.15,1.42],[.3,1.48],[.8,1.41],[1.2,1.22],[1.6,1.04],[2.2,1.0],[2.3,.85]],
    belt:[[-2.3,.56],[-1.7,.79],[-.95,.9],[1.55,.99],[2.3,.82]],
    screen:[[-.95,-.15],[.8,1.6]], side:[[-.62,.18],[.3,1.02]], pillar:[[.18,.3]]},
  wagon: {w:1.84, len:4.75, wr:.34, base:.26, light:.9, mirror:[-.85,1.02],
    top:[[-2.375,.6],[-2.25,.74],[-1.75,.86],[-1.0,.98],[-.2,1.46],[.4,1.52],[1.7,1.5],[2.2,1.36],[2.375,.98]],
    belt:[[-2.375,.56],[-1.75,.8],[-1.0,.93],[2.375,1.02]],
    screen:[[-1.0,-.2],[2.02,2.375]], side:[[-.68,.14],[.26,1.1],[1.22,1.95]], pillar:[[.14,.26],[1.1,1.22]]},
  cabrio: {w:1.82, len:4.4, wr:.34, base:.24, light:.74, mirror:[-.62,.98],
    top:[[-2.2,.56],[-2.05,.72],[-1.4,.85],[-.65,.92],[1.0,.95],[1.3,1.02],[2.05,.96],[2.2,.8]],
    belt:[[-2.2,.52],[-1.4,.78],[-.65,.88],[1.3,.94],[2.2,.78]],
    screen:[], side:[], pillar:[], open:[[-.55,.95]]},
  sport: {w:1.94, len:4.4, wr:.36, base:.2, light:.74, mirror:[-.55,.94],
    top:[[-2.2,.46],[-2.0,.6],[-1.5,.72],[-.75,.82],[.05,1.2],[.45,1.23],[.95,1.12],[1.6,.96],[2.1,.93],[2.2,.8]],
    belt:[[-2.2,.42],[-1.5,.68],[-.75,.78],[1.6,.9],[2.2,.76]],
    screen:[[-.75,.05],[.6,1.4]], side:[[-.3,.75]], pillar:[]},
  suv: {w:1.96, len:4.7, wr:.4, base:.34, light:1.02, mirror:[-.95,1.18],
    top:[[-2.35,.74],[-2.22,.94],[-1.6,1.04],[-1.1,1.12],[-.45,1.72],[0,1.82],[1.6,1.8],[2.12,1.7],[2.35,1.16]],
    belt:[[-2.35,.7],[-2.0,.96],[-1.1,1.08],[2.35,1.1]],
    screen:[[-1.1,-.45],[2.12,2.35]], side:[[-.7,.2],[.32,1.15],[1.27,1.9]], pillar:[[.2,.32],[1.15,1.27]]},
  van: {w:1.98, len:4.8, wr:.36, base:.34, light:.98, mirror:[-1.45,1.36],
    top:[[-2.4,.76],[-2.27,1.04],[-1.7,1.28],[-1.05,2.02],[-.65,2.22],[2.25,2.22],[2.4,2.06]],
    belt:[[-2.4,.72],[-1.7,1.2],[2.4,1.22]],
    screen:[[-1.7,-1.05]], side:[[-1.3,-.4]], pillar:[]},
  truck: {w:2.45, len:12, wr:.52, light:.82},
};
CARS.police = {...CARS.sedan};                      // radiowóz: sedan z belką świetlną
function makeCar(type){
  const T=CARS[type], hw=T.w/2, L=T.len/2, m=new Mesh(type==='truck'?16000:12000);
  const wr=T.wr, rear=L, lightY=T.light;
  const axles = type==='truck'?[-L+1.15,L-1.1,L-2.4]:[-L+(T.len<4.2?.68:.85),L-(T.len<4.2?.68:.85)];
  const base={hw, wr, axles, paint:WHITE, z0:-L, z1:L, width:[[-L,.8],[-L+.12,.91],[-L+.45,.99],[-L+1,1],[L-.8,1],[L-.25,.97],[L,.88]]};
  if (type!=='truck'){
    loft(m,{...base, ...T});
    if (type==='van') m.box(0,1.4,L+.025,.02,1.3,.01,DARK);              // tylne drzwi
    if (type==='wagon') for (const s of [-1,1]) m.box(s*.58,1.55,.75,.05,.05,1.7,DARK);   // relingi
    if (type==='sport'){                                                  // spojler i dyfuzor
      for (const s of [-1,1]) m.box(s*.55,1.0,L-.22,.07,.14,.12,DARK);
      m.box(0,1.09,L-.2,T.w*.84,.045,.3,WHITE,0,1); m.box(0,.3,L+.01,T.w*.6,.14,.08,DARK);
    }
    if (type==='cabrio'){                                                 // rama szyby, fotele, kierowca, pałąki
      const a=[-.72,.9,-.72], b=[.72,.9,-.72], c=[.62,1.34,-.38], d=[-.62,1.34,-.38];
      m.quad(a,b,c,d,GLASS);
      for (const [p,q] of [[a,d],[b,c]]) m.quad(p,q,[q[0]*1.08,q[1],q[2]+.03],[p[0]*1.08,p[1],p[2]+.03],PILLAR);
      m.box(0,1.36,-.38,1.34,.05,.06,PILLAR);
      for (const s of [-1,1]){
        m.box(s*.38,1.02,.55,.46,.42,.14,[.09,.06,.05]); m.box(s*.38,1.3,.57,.24,.16,.1,[.09,.06,.05]);
        m.slab([.2,.82,.98,1.05],[.16,.86,.94,1.22],PILLAR,0,0,s*.38);
      }
      m.slab([.22,.2,.46,.92],[.17,.24,.42,1.26],[.16,.17,.22],0,0,-.38);       // kierowca: tułów
      m.slab([.11,.2,.42,1.27],[.09,.22,.4,1.52],[.42,.29,.22],0,0,-.38);       // głowa
    }
  }
  else {
    m.box(0,.75,0,T.w*.55,.3,T.len-.4,DARK);
    loft(m,{...base, z0:-L, z1:-L+2.35, base:.55, axles:[-L+1.15],
      width:[[-L,.86],[-L+.2,.97],[-L+2.35,1]],
      top:[[-L,1.5],[-L+.12,2.05],[-L+.55,2.85],[-L+.95,3.05],[-L+2.35,3.1]],
      belt:[[-L,1.4],[-L+.3,1.9],[-L+2.35,1.9]],
      screen:[[-L+.12,-L+.62]], side:[[-L+.65,-L+1.45]], pillar:[]});
    const z0=-L+2.65, ALU=[.55,.57,.62];
    m.box(0,2.3,(z0+L)/2,T.w+.02,2.5,L-z0,[.66,.68,.73]);
    for (let z=z0+.5; z<L-.2; z+=.95) for (const s of [-1,1]) m.box(s*(hw+.02),2.3,z,.025,2.44,.06,ALU);   // żebra naczepy
    for (let z=z0+.2; z<L-.2; z+=.55) for (const s of [-1,1]) m.box(s*(hw+.035),1.13,z,.012,.07,.3,(Math.round(z*2)&1)?[.8,.06,.05]:[.85,.86,.9],.55);  // taśma odblaskowa
    m.box(0,2.3,L+.015,.035,2.42,.012,ALU); for (const x of [-.35,.35]) m.box(x,1.7,L+.02,.04,1.1,.012,DARK);
    m.box(0,.62,L+.03,T.w,.14,.06,[.7,.1,.1]); for (const s of [-1,1]) m.box(s*(hw-.3),.36,L-.55,.5,.55,.03,DARK);
  }
  for (const z of axles) for (const x of [-hw+.15, hw-.15]){
    wheel(m,x,z,wr,type==='truck'?.34:.25);
    m.box(x-Math.sign(x)*.24,wr+.05,z,.08,wr*1.7,wr*2.1,[.012,.012,.015]);      // ciemne nadkole
  }
  if (type!=='truck'){
    const [mz,my]=T.mirror;
    for (const s of [-1,1]){ m.box(s*(hw+.1),my,mz,.2,.13,.12,WHITE,0,1); m.box(s*(hw-.02),my-.04,mz,.1,.05,.07,TRIM); }
    m.box(0,.44,rear+.015,T.w*.8,.17,.05,TRIM);                          // zderzaki
    m.box(0,.44,-rear-.015,T.w*.66,.17,.05,TRIM);
    m.box(0,.64,-rear-.035,.8,.15,.02,[.02,.022,.028]);                  // grill
    for (const s of [-1,1]) m.box(s*(hw*.45),.3,rear-.02,.16,.08,.1,[.28,.29,.32]);   // wydechy
  }
  m.box(0,lightY-.18,rear+.045,.52,.13,.02,[.85,.86,.88],.45);           // tablica (podświetlona)
  const tail=new Mesh(150), brake=new Mesh(150), left=new Mesh(100), right=new Mesh(100), head=new Mesh(150);
  for (const s of [-1,1]){
    tail.box(s*(hw-.3),lightY,rear+.04,.36,.1,.03,[.6,.02,.03],1);
    tail.box(s*(hw-.14),lightY-.04,rear+.02,.07,.2,.06,[.6,.02,.03],1);
    brake.box(s*(hw-.3),lightY,rear+.058,.38,.13,.02,RED,1);
    (s<0?left:right).box(s*(hw-.09),lightY+.01,rear+.065,.11,.14,.03,AMBER,1);
    (s<0?left:right).box(s*(hw-.14),.66,-L-.045,.12,.12,.03,AMBER,1);
    head.box(s*(hw-.36),.7,-L-.045,.34,.1,.03,[1,.96,.82],1);
  }
  brake.box(0,lightY+(type==='truck'?0:.14),rear+.05,.3,.035,.02,RED,1);
  let red, blue;
  if (type==='police'){
    const W2=[.92,.93,.96];
    for (const s of [-1,1]){ m.box(s*(hw+.012),.68,.05,.02,.46,1.75,W2); m.box(s*(hw+.022),.7,.05,.012,.1,1.2,[.05,.15,.55]); }
    m.box(0,1.52,.3,1.3,.06,.34,DARK); m.box(0,.72,L+.052,.95,.16,.012,W2,0,0);
    red=new Mesh(120); blue=new Mesh(120);
    red.box(-.36,1.6,.3,.5,.13,.3,[1,.04,.06],1); blue.box(.36,1.6,.3,.5,.13,.3,[.1,.3,1],1);
    red.upload(); blue.upload();
  }
  [m,tail,brake,left,right,head].forEach(x=>x.upload());
  return {body:m,tail,brake,left,right,head,red,blue,w:T.w,len:T.len};
}
const MODELS = Object.fromEntries(Object.keys(CARS).map(k=>[k,makeCar(k)]));
// ---------- auta z otwartych modeli (CC0), tekstury z modelu; proceduralne zostają jako zapas ----------
const aUv = gl.getAttribLocation(scene,'aUv'), CARLIB = {};
class CarMesh {
  constructor(buf, tex){
    const [nv,ni]=new Uint32Array(buf,0,2), dv=new DataView(buf,8), v=new Float32Array(nv*8);
    for (let i=0;i<nv;i++){ const o=i*14;
      for (let k=0;k<3;k++){ v[i*8+k]=dv.getInt16(o+k*2,true)/1000; v[i*8+3+k]=dv.getInt8(o+6+k)/127; }
      v[i*8+6]=dv.getUint16(o+10,true)/65535; v[i*8+7]=dv.getUint16(o+12,true)/65535; }
    this.tex=tex; this.n=ni;
    this.vb=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,this.vb); gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);
    this.ib=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(buf.slice(8+nv*14, 8+nv*14+ni*2)),gl.STATIC_DRAW);
  }
  draw(){
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.tex); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(U.uCarTex,1); gl.uniform1f(U.uTex,1); gl.uniform3f(U.uTint,1,1,1);
    gl.disableVertexAttribArray(A.aCol); gl.vertexAttrib4f(A.aCol,1,1,1,1); gl.disableVertexAttribArray(A.aEm); gl.vertexAttrib1f(A.aEm,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vb); gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(A.aPos,3,gl.FLOAT,false,32,0); gl.vertexAttribPointer(A.aNor,3,gl.FLOAT,false,32,12); gl.vertexAttribPointer(aUv,2,gl.FLOAT,false,32,24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib); gl.drawElements(gl.TRIANGLES,this.n,gl.UNSIGNED_SHORT,0);
    gl.disableVertexAttribArray(aUv); gl.enableVertexAttribArray(A.aCol); gl.enableVertexAttribArray(A.aEm); gl.uniform1f(U.uTex,0);
  }
}
function carLights(T, police){                   // lampy dopasowane do konkretnego modelu
  const tail=new Mesh(150), brake=new Mesh(150), left=new Mesh(150), right=new Mesh(150), head=new Mesh(150);
  for (const s of [-1,1]){
    const side=s<0?left:right;
    tail.box(s*T.x,T.y,T.zr,.17,.07,.02,[.6,.02,.03],1);
    brake.box(s*T.x,T.y,T.zr+.014,.2,.1,.02,RED,1);
    side.box(s*(T.x+.1),T.y,T.zr+.02,.08,.1,.02,AMBER,1);
    side.box(s*(T.fx+.1),T.fy-.05,T.zf-.012,.1,.07,.02,AMBER,1);
    head.box(s*T.fx,T.fy,T.zf-.012,.2,.06,.02,[1,.96,.82],1);
  }
  let red, blue;
  if (police){ red=new Mesh(120); blue=new Mesh(120);
    red.box(-.34,T.h-.05,.31,.4,.1,.24,[1,.04,.06],1); blue.box(.34,T.h-.05,.31,.4,.1,.24,[.1,.3,1],1); red.upload(); blue.upload(); }
  [tail,brake,left,right,head].forEach(x=>x.upload());
  return {tail,brake,left,right,head,red,blue};
}
async function loadCars(){
  const dir='../models/cars/', meta=await fetch(dir+'cars.json?4').then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); });
  await Promise.all(Object.entries(meta).map(async ([key,T])=>{
    const [bin,img]=await Promise.all([fetch(dir+key+'.bin?4').then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
      new Promise((ok,fail)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=fail; i.src=dir+key+'.jpg?1'; })]);
    const type=key.replace(/\d/,'');
    (CARLIB[type]||(CARLIB[type]=[])).push({body:new CarMesh(bin,texture(img,true)), ...carLights(T,type==='police'),
      w:T.w, len:T.len, lx:T.x, ly:T.y, zr:T.zr});
  }));
}
function pickModel(type){ const l=CARLIB[type]; return l ? l[Math.random()*l.length|0] : MODELS[type]||MODELS.suv; }
function loadAsphalt(){
  const set=src=>{ gl.activeTexture(gl.TEXTURE7); texture(src,true); gl.activeTexture(gl.TEXTURE0); };
  const flat=canvasOf(2,2), c=flat.getContext('2d'); c.fillStyle='rgb(128,128,128)'; c.fillRect(0,0,2,2); set(flat);
  const im=new Image(); im.onload=()=>set(im); im.src='../textures/asphalt.jpg?1';
}
// jak często który typ pojawia się na drodze
const TRAFFIC = [['hatch',.16],['sedan',.2],['wagon',.12],['pickup',.1],['sport',.08],['suv',.17],['van',.09],['truck',.11]];
function pickType(){ let r=Math.random(); for (const [k,w] of TRAFFIC){ if ((r-=w)<0) return k; } return 'sedan'; }
const PAINT = [[.75,.77,.8],[.12,.13,.15],[.62,.04,.07],[.07,.2,.5],[.9,.9,.92],[.35,.38,.42],[.8,.55,.08],[.06,.35,.3]];
const roadMesh = new Mesh(320000);

/* ---------- droga ---------- */
let curves, sections;
const TAPER = 150;                                   // długość zwężenia w metrach
let TEST=false;      // TEST: tor testowy — ta sama droga i fizyka co autostrada, tylko szeroka i bez ruchu
function nextCurve(c){                               // długie proste, rzadkie łagodne łuki; zawsze te same, więc mapa = droga
  const i=c.i+1, r=n=>hash(i*3.17+n), straight=c.k!==0;
  return {i, s:c.e, e:c.e+(straight?900+r(1)*1000:280+r(2)*200), k:straight?0:(r(3)<.5?-1:1)*(.00035+r(4)*.00045)};
}
const firstCurve = () => ({i:0,s:-500,e:700,k:0});
function resetRoad(){ curves=[firstCurve()]; sections=[{s:-500,n:TEST?10:5}]; }
function extend(to){
  let c=curves[curves.length-1];
  while (c.e < to){ c=nextCurve(c); curves.push(c); }
  let z=sections[sections.length-1];
  while (!TEST && z.s < to){                         // roboty drogowe: 5 -> 3 lub 2 -> 5
    const s = sections.length===1 ? 1100 : z.s + (z.n===5 ? rnd(1300,2400) : rnd(420,620));
    z={s, n: z.n===5 ? (Math.random()<.65?3:2) : 5}; sections.push(z);
  }
  while (curves.length>2 && curves[1].e < player.s-200) curves.shift();
  while (sections.length>2 && sections[2].s < player.s-300) sections.shift();
}
function curv(s){
  for (const c of curves) if (s>=c.s && s<c.e) return c.k*smooth(Math.min(s-c.s, c.e-s)/(c.ramp||140));
  return 0;
}
function secAt(s){ let i=sections.length-1; while (i>0 && sections[i].s>s) i--; return i; }
function lanesAt(s){
  const i=secAt(s), a=sections[Math.max(0,i-1)], b=sections[i];
  return lerp(a.n, b.n, smooth((s-b.s)/TAPER));
}
function halfAt(s){ return lanesAt(s)*LANE/2 + .7; }
const hill = s => TEST ? 0 : 1.1*Math.sin(s/260) + .5*Math.sin(s/110+2);
const N = (BACK+FAR)/STEP+1, CX=new Float32Array(N), CY=new Float32Array(N), I0=BACK/STEP;
function path(ps){
  const slope=(hill(ps+2)-hill(ps-2))/4;
  for (const dir of [1,-1]){
    let x=0, th=0;
    for (let i=I0;i>=0 && i<N;i+=dir){
      const ds=(i-I0)*STEP;
      CX[i]=x; CY[i]=hill(ps+ds)-hill(ps)-slope*ds;
      th += curv(ps+ds)*STEP*dir; x += th*STEP*dir;
    }
  }
}
function at(arr,ds){ const f=clamp((ds+BACK)/STEP,0,N-1.001), i=f|0; return arr[i]+(arr[i+1]-arr[i])*(f-i); }
const hash = n => { const x=Math.sin(n*127.1+311.7)*43758.5453; return x-Math.floor(x); };

const LAMP_STEP=56, STATION0=1250, STATION_GAP=3200;
// odcinki specjalne: estakada w stylu Shibuya, most łukowy nad rzeką, wielopoziomowy węzeł
const SHIB0=1650, SHIB_LEN=600, BR0=3700, BR_LEN=320, STACK0=2550, SPEC_GAP=5200;
const specOff = (s,first) => ((s-first)%SPEC_GAP+SPEC_GAP)%SPEC_GAP;
const shibAt = (s,pad=0) => !TEST && s>SHIB0-pad && specOff(s+pad,SHIB0)<SHIB_LEN+2*pad;
const bridgeAt = (s,pad=0) => !TEST && s>BR0-pad && specOff(s+pad,BR0)<BR_LEN+2*pad;
const lampZone = s => !shibAt(s,10) && !bridgeAt(s,10);          // latarnie wzdłuż całej autostrady
const COLD=[.68,.82,1];
const cityZone = s => !TEST && ((s+2200)%2600)<650;              // centrum miasta: wieżowce przy drodze
const TUN0=2900, TUN_GAP=5200, TUN_LEN=420;             // tunel co ok. 5 km
const tunOff = s => ((s-TUN0)%TUN_GAP+TUN_GAP)%TUN_GAP;
const tunnelAt = (s,pad=0) => !TEST && s>TUN0-pad && (tunOff(s+pad)<TUN_LEN+2*pad);
const nearStation = s => { const d=((s-STATION0)%STATION_GAP+STATION_GAP)%STATION_GAP; return d<40 || d>STATION_GAP-40; };
let oncoming=[];
function updateOncoming(dt){                  // ruch z naprzeciwka (tylko sceneria)
  const p=player; if (TEST){ oncoming=[]; return; }
  for (const o of oncoming) o.s-=o.v*dt;
  oncoming=oncoming.filter(o=>o.s>p.s-25 && o.s<p.s+FAR+60);
  while (oncoming.length<6){
    const lane=Math.random()*3|0, s=p.s+(oncoming.length<3&&p.s<200?rnd(40,FAR):rnd(240,FAR+50));
    const type=pickType(); oncoming.push({s,lane,v:26+lane*2,type,m:pickModel(type),color:PAINT[Math.random()*PAINT.length|0]});
  }
}
/* ---------- życie przy drodze ---------- */
const FONT={'A':[14,17,17,31,17,17,17],'B':[30,17,30,17,17,17,30],'C':[14,17,16,16,16,17,14],'D':[30,17,17,17,17,17,30],'E':[31,16,30,16,16,16,31],'F':[31,16,30,16,16,16,16],'G':[14,17,16,23,17,17,14],'H':[17,17,31,17,17,17,17],'I':[31,4,4,4,4,4,31],'J':[7,2,2,2,2,18,12],'L':[16,16,16,16,16,16,31],'M':[17,27,21,21,17,17,17],'N':[17,25,21,19,17,17,17],'O':[14,17,17,17,17,17,14],'P':[30,17,17,30,16,16,16],'Q':[14,17,17,17,21,18,13],'R':[30,17,17,30,20,18,17],'S':[15,16,16,14,1,1,30],'T':[31,4,4,4,4,4,4],'U':[17,17,17,17,17,17,14],'X':[17,10,4,4,4,10,17],'Y':[17,17,10,4,4,4,4],'0':[14,19,21,21,21,25,14],'1':[4,12,4,4,4,4,14],'2':[14,17,1,6,8,16,31],'4':[2,6,10,18,31,2,2],'6':[6,8,16,30,17,17,14],'7':[31,1,2,4,8,8,8],'8':[14,17,17,14,17,17,14],'9':[14,17,17,15,1,2,12],'.':[0,0,0,0,0,12,12]};
let beacons=[];                                   // neony i czerwone lampki (poświata w drawGlows)
function buildTunnel(m,ps,px,box,text){
  const P=(ds,x,y)=>[at(CX,ds)+x-px, at(CY,ds)+y, -ds];
  for (let k=Math.max(0,Math.floor((ps-BACK-TUN0)/TUN_GAP)); TUN0+k*TUN_GAP<ps+FAR-10; k++){
    const a=TUN0+k*TUN_GAP, b=a+TUN_LEN;
    for (let s=Math.max(a, a+Math.floor((ps-BACK+8-a)/8)*8); s<Math.min(b,ps+FAR-8); s+=8){
      const e=Math.min(b,s+8), d0=s-ps, d1=e-ps, w0=halfAt(s)+3, w1=halfAt(e)+3;
      const wall=(Math.floor(s/8)&1)?[.3,.31,.34]:[.27,.28,.31];
      for (const side of [-1,1]){
        m.quad(P(d0,side*w0,-.1),P(d1,side*w1,-.1),P(d1,side*w1,6.2),P(d0,side*w0,6.2),wall,.3);
        const q0=side*(w0-.03), q1=side*(w1-.03);
        m.quad(P(d0,q0,1),P(d1,q1,1),P(d1,q1,1.45),P(d0,q0,1.45),[.75,.76,.72],.4);
        m.quad(P(d0,q0,3.2),P(d1,q1,3.2),P(d1,q1,3.3),P(d0,q0,3.3),[1,.66,.26],1);            // ciągła listwa LED na ścianie
      }
      m.quad(P(d0,-w0,6.2),P(d0,w0,6.2),P(d1,w1,6.2),P(d1,-w1,6.2),[.13,.13,.15],.35);
      for (const f of [-.62,-.2,.2,.62]) m.quad(P(d0,f*w0-.07,6.17),P(d0,f*w0+.07,6.17),P(d1,f*w1+.07,6.17),P(d1,f*w1-.07,6.17),[1,.72,.34],1);   // długie LED-y na suficie
      if (s%96<8) { box(d0,w0-.12,2.4,.08,.5,1.2,[.05,.6,.25],.9); }
    }
    const ds=a-ps;                                     // portal wjazdowy
    if (ds>-6 && ds<FAR-20){
      const h=halfAt(a), C=[.36,.36,.38];
      const face=(x0,x1,y0,y1,col,em)=>m.quad(P(ds,x0,y0),P(ds,x1,y0),P(ds,x1,y1),P(ds,x0,y1),col,em);
      face(-(h+19),-(h+3),-.1,9.6,C,.22); face(h+3,h+13,-.1,9.6,C,.22); face(-(h+3),h+3,6.2,9.6,C,.22);
      const hill=(q)=>m.quad(...q.map(([x,y])=>P(ds+.4,x,y)),[.09,.07,.06],.25);      // wzgórze z otworem na wjazd
      hill([[-(h+34),-.1],[-(h+3),-.1],[-(h+3),14],[-(h+17),14]]);
      hill([[h+3,-.1],[h+30,-.1],[h+13,14],[h+3,14]]);
      hill([[-(h+3),6.2],[h+3,6.2],[h+3,14],[-(h+3),14]]);
      for (let x=-(h+3); x<h+2.4; x+=1.6) face(x,x+.8,6.2,6.55,[1,.75,.05],.8);
      text(ds-.2,0,8.1,'LONE STAR TUNNEL',.14,[.95,.96,.9],.9);
    }
  }
}
function buildScenery(m,ps,px,box,signs){
  beacons=[];
  const X=(ds,x)=>at(CX,ds)+x-px, Y=(ds,y)=>at(CY,ds)+y;
  const text=(ds,x,y,str,u,col,em=.9)=>{                       // napis z „pikseli” zwrócony do jadącego
    let cx=X(ds,x)-(str.length*6-1)*u/2; const top=Y(ds,y)+3.5*u, z=-ds;
    for (const ch of str){
      const gl_=FONT[ch];
      if (gl_) for (let r=0;r<7;r++) for (let c=0;c<5;){
        if (!(gl_[r]>>(4-c)&1)){ c++; continue; }
        let e=c; while (e<5 && gl_[r]>>(4-e)&1) e++;
        const a=cx+c*u, b=cx+e*u, t=top-r*u, d=t-u;
        m.quad([a,d,z],[b,d,z],[b,t,z],[a,t,z],col,em); c=e;
      }
      cx+=6*u;
    }
  };
  const bar=(a,b,t,col,em=0)=>{                                // belka między dwoma punktami
    m.quad([a[0]-t,a[1],a[2]],[a[0]+t,a[1],a[2]],[b[0]+t,b[1],b[2]],[b[0]-t,b[1],b[2]],col,em);
    m.quad([a[0],a[1]-t,a[2]],[a[0],a[1]+t,a[2]],[b[0],b[1]+t,b[2]],[b[0],b[1]-t,b[2]],col,em);
  };
  const P=(ds,x,y)=>[X(ds,x),Y(ds,y),-ds];
  const beacon=(ds,x,y,col,size)=>beacons.push([X(ds,x),Y(ds,y),-ds,col,size]);
  const busy=(s,a=90,b=45)=>{ const st=Math.abs(s-stationAt(s)), o=Math.abs(((s-1700)%2600+3900)%2600-1300); return st<a || o<b || tunnelAt(s,35) || shibAt(s,60) || bridgeAt(s,50) || specOff(s+80,STACK0)<200; };
  const each=(step,off,behind,fn)=>{ for (let k=Math.ceil((ps-behind-off)/step); k*step+off<ps+FAR-20; k++) fn(k, k*step+off, k*step+off-ps); };

  for (const q of signs) text(q[0],q[1],q[2],q[3],q[4],[.93,.96,.93],.85);
  buildTunnel(m,ps,px,box,text);

  // druty na słupach po prawej
  each(55,0,20,(k,s,ds)=>{ if (cityZone(s) || cityZone(s+55) || lampZone(s) || lampZone(s+55) || tunnelAt(s,60) || shibAt(s,60) || bridgeAt(s,60)) return; for (const dx of [-.8,.8]){
    const a=P(ds,halfAt(s)+4.2+dx,8.7), b=P(ds+55,halfAt(s+55)+4.2+dx,8.7), mid=P(ds+27.5,(halfAt(s)+halfAt(s+55))/2+4.2+dx,8.25);
    bar(a,mid,.018,[.05,.05,.06]); bar(mid,b,.018,[.05,.05,.06]);
  }});
  // kępy suchej trawy tuż za barierką
  each(5,0,12,(k,s,ds)=>{ if (ds>150 || shibAt(s,8) || bridgeAt(s,8)) return;
    for (const side of [-1,1]){
      const r=hash(k*3+side); if (r<.45 || (side>0 && busy(s,30,0))) continue;
      const x=side*(halfAt(s)+(side>0?3.2+r*8:16.8+r*9)), h=.2+hash(k+side*7)*.35;
      m.tri(P(ds,x-.35,0),P(ds,x,h),P(ds,x+.1,0),[.3,.27,.13]); m.tri(P(ds,x,0),P(ds,x+.3,h*.8),P(ds,x+.4,0),[.24,.22,.11]);
    }
  });
  // billboardy
  const ADS=[['QUAPOUCH.PL','GRAJ ZA DARMO',[.55,.04,.07]],['SPLIT','RIDE THE LINE',[.04,.05,.09]],['BIG JOE BBQ','EXIT 17',[.6,.25,.03]],
             ['RIDE SAFE','LOOK TWICE',[.03,.22,.4]],['STAR MOTEL','2 MI AHEAD',[.3,.05,.35]],['ICE COLD SODA','24H',[.02,.3,.22]]];
  each(390,170,20,(k,s,ds)=>{
    if (busy(s) || ds<-10) return;
    const ad=ADS[((k%ADS.length)+ADS.length)%ADS.length], x=halfAt(s)+9, W2=Math.max(ad[0].length,7)*.6+.9;
    for (const dx of [-W2*.3,W2*.3]) box(ds+.2,x+dx,2.2,.3,4.4,.3,[.22,.23,.26]);
    box(ds+.1,x,6.2,W2+.3,3.9,.1,[.75,.77,.8],.25); box(ds,x,6.2,W2,3.6,.1,ad[2],.6);
    text(ds-.12,x,6.75,ad[0],.1,[1,.97,.9],.95); text(ds-.12,x,5.35,ad[1],.065,[1,.85,.35],.9);
  });
  // zabudowa tuż przy drodze. inner = krawędź budynku od strony jezdni (po lewej za drugą jezdnią)
  const inner=side=>side>0?6.5:18.2;
  const WARM=[.86,.68,.45], COOL=[.66,.72,.76];
  // bryła: pasy szyb na kondygnacjach, część okien zapalona, attyka i sprzęt na dachu
  const block=(ds,x,w,h,d,col,o={})=>{
    const side=x<0?-1:1, {floor=2.8, colW=2.4, lit=.45, seed=1, tint=WARM, base=1.2}=o;
    box(ds,x,h/2,w,h,d,col,.2);
    const far=ds>200, fl=far?floor*2:floor, cw=far?colW*1.6:colW;
    const zf=-ds+d/2+.04, zg=-ds+d/2+.02, xf=X(ds,x-side*(w/2+.04)), xg=X(ds,x-side*(w/2+.02));
    const glass=[col[0]*.5,col[1]*.55,col[2]*.68];
    let row=0;
    for (let y=base; y<h-1.2; y+=fl, row++){
      const t=Y(ds,y), t2=t+Math.min(1.35,floor*.52);
      const l=X(ds,x-w/2+.35), r=X(ds,x+w/2-.35);
      m.quad([l,t,zg],[r,t,zg],[r,t2,zg],[l,t2,zg],glass,.18);
      m.quad([xg,t,-ds-d/2+.35],[xg,t,-ds+d/2-.35],[xg,t2,-ds+d/2-.35],[xg,t2,-ds-d/2+.35],glass,.14);
      const office=hash(seed*1.3+row*4.7)<lit*.3, part=office?.88:lit*.6, rowTint=hash(seed+row*2.7)<.75?tint:COOL;
      let i=0;
      for (let q=-w/2+.6; q+cw*.6<w/2-.3; q+=cw, i++){
        if (hash(seed+row*7.3+i*3.1)>part) continue;
        const a=X(ds,x+q), b=a+cw*.68, e=office?.34:.4+hash(seed+i+row*5)*.28;
        m.quad([a,t,zf],[b,t,zf],[b,t2,zf],[a,t2,zf],rowTint,e);
      }
      i=0;
      for (let q=-d/2+.6; q+cw*.6<d/2-.3; q+=cw, i++){
        if (hash(seed*3.7+row*5.9+i*2.3)>part) continue;
        const z0=-ds+q, z1=z0+cw*.68, e=office?.3:.36+hash(seed+i*3+row)*.26;
        m.quad([xf,t,z0],[xf,t,z1],[xf,t2,z1],[xf,t2,z0],rowTint,e);
      }
    }
    if (!far){
      box(ds,x,h+.25,w+.25,.5,d+.25,[col[0]*.7,col[1]*.7,col[2]*.7],.18);          // attyka
      for (let i=0;i<3;i++) if (hash(seed+i*5.1)<.6) box(ds+(hash(seed+i)-.5)*d*.6,x+(hash(seed+i*2)-.5)*w*.6,h+.9,1.4,.9,1.6,[.24,.25,.27],.15);
      if (base<=1.2) box(ds+d/2*-1-.05,x,1.15,Math.min(3.4,w*.35),2.3,.06,[.9,.82,.62],.45);  // wejście
    }
  };
  const poleSign=(ds,x,str,col,bg)=>{ box(ds,x,3.4,.28,6.8,.28,[.3,.3,.34]); box(ds,x,7.4,str.length*.85+1,1.7,.25,bg,.25);
    text(ds-.18,x,7.4,str,.13,col); beacon(ds-.4,x,7.4,[col[0]*.4,col[1]*.4,col[2]*.4],7); };

  // przedmieścia i pustynia: co ok. 75 m inny budynek
  each(75,30,30,(k,s,ds)=>{
    if (cityZone(s) || hash(k*9.7)<.2) return;
    const side=hash(k*2.9)<.5?-1:1;
    if (busy(s,0,35) || (side>0 && (busy(s,90,0) || Math.abs(((s-170)%390+390+195)%390-195)<38))) return;
    const h0=halfAt(s), r=hash(k*1.7), at_=w=>side*(h0+inner(side)+w/2), type=Math.floor(r*11);
    if (type===0){                                       // motel
      const x=at_(15); block(ds,x,15,6.4,8,[.3,.22,.2],{floor:3,colW:2.2,seed:k,lit:.6});
      box(ds,x,6.6,15.6,.3,8.6,[.12,.09,.09]); poleSign(ds-7,side*(h0+inner(side)+.8),'MOTEL',[1,.2,.55],[.06,.03,.1]);
    } else if (type===1){                                // bar
      const x=at_(10); block(ds,x,10,4,8,[.16,.2,.25],{seed:k,lit:.9,base:1});
      box(ds,x,4.15,10.4,.3,8.4,[.7,.1,.12],.35); box(ds+4.03,x,3.4,10,.07,.05,[.2,.9,1],1);
      box(ds,x,5.2,4.6,1.5,.2,[.04,.05,.09]); text(ds-.15,x,5.2,hash(k)<.5?'DINER':'BAR',.13,[.3,.95,1]); beacon(ds-.3,x,5.2,[.05,.28,.35],7);
    } else if (type===2){                                // domy
      for (let i=0;i<3;i++){
        const w=5+hash(k+i*.3)*2.5, hx=side*(h0+inner(side)+w/2+hash(k+i)*3+(i===2?8:0)), dz=(i-1)*13;
        box(ds+dz,hx,1.6,w,3.2,5.5,[.22,.18,.17]);
        m.quad(P(ds+dz-2.85,hx-w/2-.3,3.2),P(ds+dz-2.85,hx+w/2+.3,3.2),P(ds+dz,hx,5),P(ds+dz,hx,5),[.15,.07,.07]);
        for (const q of [-.28,.28]) if (hash(k*7+i+q)>.3) box(ds+dz-2.8,hx+q*w,1.7,.9,.9,.05,WARM,.85);
      }
    } else if (type===3){                                // hurtownia z bramami
      const x=at_(16); box(ds,x,3.5,16,7,14,[.3,.32,.37]); box(ds,x,7.15,16.4,.3,14.4,[.18,.19,.22]);
      for (let i=-1;i<=1;i++){ box(ds-7.03,x+i*4.6,1.9,3.2,3.6,.06,[.14,.15,.18]); box(ds-7.08,x+i*4.6,4.3,1,.2,.05,[1,.85,.55],1); }
      text(ds-7.1,x,5.7,'CARGO CO',.14,[.9,.92,.95],.5);
    } else if (type===4){                                // fast food
      const x=at_(9); block(ds,x,9,4.2,9,[.55,.12,.08],{seed:k,lit:1,colW:2,base:1});
      box(ds,x,4.5,9.6,.5,9.6,[1,.75,.1],.6); poleSign(ds-7,side*(h0+inner(side)+.8),'BURGER',[1,.8,.15],[.35,.03,.02]);
    } else if (type===5){                                // bloki mieszkalne
      const x=at_(11); block(ds,x,11,13+hash(k+.3)*8,10,[.19,.15,.15],{seed:k,lit:.4});
    } else if (type===6){                                // kościół z wieżą
      const x=at_(12); block(ds,x,10,6,13,[.34,.32,.3],{seed:k,lit:.8,floor:4,colW:2.6,tint:[1,.6,.3]});
      const tx=x+side*6.5; box(ds-4,tx,7,3.4,14,3.4,[.38,.36,.33]);
      m.quad(P(ds-5.75,tx-1.9,14),P(ds-5.75,tx+1.9,14),P(ds-4,tx,20),P(ds-4,tx,20),[.14,.12,.14]);
      box(ds-4,tx,20.8,.16,1.8,.16,[1,.95,.8],.9); box(ds-4,tx,21.1,.9,.16,.16,[1,.95,.8],.9);
    } else if (type===7){                                // salon samochodowy
      const x=at_(18); box(ds,x,2.6,18,5.2,9,[.1,.12,.16]); box(ds-4.53,x,2.1,17,3.8,.05,[.55,.75,.9],.55);
      for (let q=-8;q<=8;q+=3.2) box(ds-4.58,x+q,2.1,.14,3.8,.05,[.08,.09,.12]);
      box(ds,x,5.4,18.4,.4,9.4,[.8,.82,.86],.35); text(ds-4.75,x,6.4,'AUTO SALE',.16,[.95,.97,1]);
      for (let q=-6;q<=6;q+=4){ box(ds-7,x+q,.6,1.7,.55,3.4,PAINT[((k+q)%8+8)%8]); box(ds-6.8,x+q,1.05,1.5,.45,1.7,[.06,.08,.12]); }
    } else if (type===8){                                // parking wielopoziomowy
      const x=at_(14); for (let y=0;y<5;y++){ box(ds,x,y*3+.4,14,.8,12,[.28,.28,.3]); box(ds-6.02,x,y*3+2.6,13,.14,.05,[.85,.95,.8],.8); }
      for (const q of [-6.6,0,6.6]) box(ds-5.8,x+q,6.4,.5,12.8,.5,[.24,.24,.26]);
      box(ds-6.1,x-side*4,13.6,2.2,1.6,.2,[.05,.2,.6],.6); text(ds-6.25,x-side*4,13.6,'P',.18,[1,1,1]);
    } else if (type===9){                                // market całodobowy
      const x=at_(15); block(ds,x,15,4.6,10,[.2,.3,.26],{seed:k,lit:1,colW:2.2,base:.8,tint:[.9,1,.85]});
      box(ds,x,4.85,15.6,.5,10.6,[.1,.55,.3],.4); box(ds,x,6,7,1.6,.2,[.02,.12,.08]); text(ds-.15,x,6,'MART 24',.15,[.5,1,.7]); beacon(ds-.3,x,6,[.08,.3,.14],7);
    } else {                                             // silosy albo wieża ciśnień
      const tx=side*(h0+inner(side)+5);
      if (hash(k+.6)<.5){
        for (let i=0;i<3;i++){ const q=tx+side*i*4.4; box(ds,q,7,4,14,4,[.46,.48,.52]); box(ds,q,14.5,3,1,3,[.36,.38,.42]); box(ds-2.05,q,9,.25,.25,.05,AMBER,1); }
      } else {
        for (const [a,b] of [[-2.6,-2.6],[2.6,-2.6],[-2.6,2.6],[2.6,2.6]]) bar(P(ds+b,tx+a,0),P(ds+b*.55,tx+a*.55,12),.14,[.34,.36,.4]);
        box(ds,tx,14,6,4,6,[.5,.53,.58],.12); box(ds,tx,16.4,3.6,.8,3.6,[.4,.42,.46]); text(ds-3.05,tx,14,'TEXAS',.15,[.1,.12,.2],.3);
        box(ds,tx,17.1,.2,.5,.2,RED,1); if (((time*1.2+k*.3)|0)%2) beacon(ds,tx,17.4,[1,.05,.03],2.4);
      }
    }
  });
  // centrum po teksańsku: droga serwisowa i parkingi, pawilony, a wieżowce dopiero w głębi
  const parked=(ds,x,c)=>{ box(ds,x,.55,1.85,.6,4.3,c,.16); box(ds+.25,x,1.08,1.65,.5,2.2,[.06,.08,.11],.2);
    for (const q of [-.65,.65]) box(ds+2.17,x+q,.62,.36,.14,.04,[.65,.05,.04],.55); };
  const STONE=[[.2,.2,.23],[.27,.21,.17],[.15,.2,.23],[.24,.23,.21],[.22,.14,.12]];
  each(34,8,40,(k,s,ds)=>{
    if (!cityZone(s)) return;
    for (const side of [-1,1]){
      if (busy(s,side>0?60:0,30) || (side>0 && Math.abs(((s-170)%390+390+195)%390-195)<30)) continue;
      const seed=k*13+side*3, h0=halfAt(s), near=side*(h0+inner(side));
      const lot=(a,b,y,col)=>m.quad(P(ds-17,near+side*a,y),P(ds-17,near+side*b,y),P(ds+17,near+side*b,y),P(ds+17,near+side*a,y),col,0);
      lot(-.5,6,-.02,[.11,.11,.12]); lot(2.7,2.95,-.01,[.75,.62,.2]); lot(6,27,-.025,[.16,.16,.17]);
      // latarnia na parkingu
      box(ds-15,near+side*7,4,.16,8,.16,[.3,.31,.34]); box(ds-15,near+side*7,8.05,1.1,.18,.4,[1,.9,.7],1); beacon(ds-15,near+side*7,7.9,[.16,.13,.08],5);
      if (hash(seed+3)<.55){                              // pawilon za parkingiem
        const w=10+hash(seed+1)*5, h=4.5+hash(seed+2)*5.5, x=near+side*(14+w/2);
        for (let i=0;i<4;i++) if (hash(seed+i*1.9)<.55) parked(ds-12+i*5,near+side*9.5,PAINT[(seed+i*3+600)%PAINT.length]);
        block(ds,x,w,h,16,STONE[(seed+500)%5],{seed,lit:.45,floor:3.4,colW:2.8,base:.7});
        box(ds,x-side*(w/2+.1),3.25,.14,.6,13,hash(seed+9)<.5?[.5,.09,.07]:[.07,.19,.36],.5);      // pas z szyldem
      } else {                                            // sam parking
        for (let r=0;r<2;r++) for (let i=0;i<5;i++) if (hash(seed+i*2.3+r*11)<.5) parked(ds-13+i*6,near+side*(9.5+r*9),PAINT[(seed+i+r*5+600)%PAINT.length]);
      }
      for (let row=0;row<2;row++){
        const sd=seed+row*101+7, w=13+hash(sd+1)*10, d=14+hash(sd+2)*14;
        if (hash(sd+11)<(row?.2:.35)) continue;
        const h=row ? 34+hash(sd+3)*60 : 16+hash(sd+3)**2*34;
        const x=side*(h0+inner(side)+31+row*34+w/2+hash(sd+4)*8);
        const col=[[.13,.15,.2],[.2,.17,.15],[.11,.17,.2],[.18,.18,.2]][(sd+400)%4];
        block(ds+row*13,x,w,h,d,col,{seed:sd,lit:.14+hash(sd+6)*.34,floor:3.6,colW:2.7,tint:hash(sd+7)<.35?COOL:WARM});
        const top=hash(sd+8);
        if (top<.35){ box(ds+row*13,x,h+3,.18,6,.18,[.4,.4,.45]); if (((time+hash(sd)*2)|0)%2) beacon(ds+row*13,x,h+6.2,[1,.05,.03],2.2); }
        else box(ds+row*13,x,h+1.4,w*.5,2.8,d*.5,col,.2);
        if (!row && top>.8 && ds<220) text(ds-d/2-.12,x,h-2.2,['HOTEL','BANK','LONESTAR','TEXCO'][(k+400)&3],.22,[.9,.92,.95],.55);
      }
    }
  });
  buildSpecial(m,ps,px,box,text,{X,Y,P,bar,beacon,block,each});
  // pompy naftowe (kiwają się)
  each(230,135,20,(k,s,ds)=>{
    const side=hash(k*4.3)<.45?1:-1; if (cityZone(s) || shibAt(s,60) || bridgeAt(s,60) || (side>0 && busy(s,110,50))) return;
    for (let i=0;i<2;i++){
      const d=ds+i*22, x=side*(halfAt(s)+(side>0?26:31)+hash(k+i)*14), a=Math.sin(time*1.4+k+i*2)*.28, C=[.34,.29,.14];
      box(d,x,.2,5,.4,1.4,[.15,.15,.17]); bar(P(d,x-.9,.3),P(d,x,3.3),.13,C); bar(P(d,x+.9,.3),P(d,x,3.3),.13,C);
      const L=[x-Math.cos(a)*2.6,3.3-Math.sin(a)*2.6], R=[x+Math.cos(a)*2,3.3+Math.sin(a)*2];
      bar(P(d,L[0],L[1]),P(d,R[0],R[1]),.17,C); box(d,L[0],L[1]-.25,.55,1,.6,C); bar(P(d,L[0],L[1]-.6),P(d,L[0],.3),.04,[.3,.3,.32]);
      box(d,R[0],R[1],.9,.8,.7,[.12,.12,.13]); if (i===0){ box(d,x,3.75,.18,.18,.18,RED,1); }
    }
  });
  // wiatraki i maszty daleko na horyzoncie
  each(150,20,0,(k,s,ds)=>{
    if (cityZone(s) || shibAt(s,100)) return;
    const r=hash(k*8.1), side=hash(k*3.3)<.5?-1:1, x=side*(halfAt(s)+75+hash(k*6)*60), on=((time*.9+hash(k)*2)|0)%2;
    if (r<.45){
      bar(P(ds,x,0),P(ds,x,30),.3,[.42,.45,.52],.12);
      for (let i=0;i<3;i++){ const a=time*.9+k+i*2.094; bar(P(ds,x,30),P(ds,x+Math.cos(a)*11,30+Math.sin(a)*11),.22,[.5,.53,.6],.15); }
      if (on) beacon(ds,x,30.6,[1,.05,.03],3.2);
    } else if (r<.65){
      for (const a of [-1.8,1.8]) bar(P(ds,x+a,0),P(ds,x,34),.14,[.4,.15,.12],.1);
      for (let y=5;y<32;y+=6){ const w=1.8*(1-y/34); bar(P(ds,x-w,y),P(ds,x+w,y),.07,[.4,.4,.45],.1); }
      if (on){ beacon(ds,x,34.5,[1,.05,.03],3.4); beacon(ds,x,18,[.7,.03,.02],2.2); }
    }
  });
  // miasteczka z oświetlonymi oknami
  each(1100,520,0,(k,s,ds)=>{
    if (tunnelAt(s,120) || shibAt(s,120)) return;
    const side=k&1?1:-1;
    for (let i=0;i<14;i++){
      const d=ds+(hash(k*31+i)-.5)*150, x=side*(halfAt(s)+62+hash(k*17+i)*75), w=5+hash(i+k)*7, h=4+hash(i*3+k)**2*18;
      if (d<-20 || d>FAR-25) continue;
      box(d,x,h/2,w,h,w,[.09,.09,.13]);
      for (let y=1.6;y<h-.8;y+=2.4) for (let q=-w/2+1.2;q<w/2-.8;q+=2){
        if (hash(k*7+i*19+y*3+q*5)<.6) continue;
        const a=X(d,x+q), t=Y(d,y), z=-d+w/2+.05;
        m.quad([a,t,z],[a+.8,t,z],[a+.8,t+1,z],[a,t+1,z],hash(i+y+q)<.8?[1,.76,.4]:[.6,.8,1],.9);
      }
    }
  });
}
function buildSpecial(m,ps,px,box,text,{X,Y,P,bar,beacon,block,each}){
  const Q=(a,b,c,d,col,em=0)=>m.quad(P(...a),P(...b),P(...c),P(...d),col,em);
  // ---- estakada w stylu Shibuya: ekrany akustyczne i gęste miasto tuż za nimi ----
  each(6,0,30,(k,s,ds)=>{
    if (!shibAt(s)) return;
    const h=halfAt(s), h2=halfAt(s+6);
    for (const side of [-1,1]){
      const off=side>0?3.15:17.4, a=side*(h+off), b=side*(h2+off), ia=a-side*.9, ib=b-side*.9;
      Q([ds,a,0],[ds+6,b,0],[ds+6,b,1.5],[ds,a,1.5],[.4,.41,.43],.14);
      Q([ds,a,1.5],[ds+6,b,1.5],[ds+6,b,3.4],[ds,a,3.4],(k%2)?[.16,.27,.28]:[.19,.31,.31],.28);
      Q([ds,a,3.4],[ds+6,b,3.4],[ds+6,ib,4.25],[ds,ia,4.25],[.3,.38,.4],.3);
      box(ds,a,2.1,.16,4.2,.16,[.5,.52,.56],.2); bar(P(ds,a,3.4),P(ds,ia,4.25),.05,[.5,.52,.56],.2);
      if (side>0) box(ds+3,a-.06,1.05,.04,.09,.5,[1,.6,.12],.8);
    }
    if (k%6===0) for (const side of [-1,1]){             // wysokie latarnie
      const x=side*(h+(side>0?2.9:17));
      box(ds,x,5.2,.18,10.4,.18,[.42,.44,.48],.15); box(ds,x-side*1.1,10.4,2.2,.14,.16,[.42,.44,.48],.15);
      box(ds,x-side*2.3,10.34,.8,.16,.45,[1,.78,.46],1); beacon(ds-.2,x-side*2.3,10.2,[.3,.19,.07],7);
    }
  });
  const NEON=[[.9,.15,.45],[.1,.7,.85],[.95,.75,.2],[.85,.9,.95],[.35,.85,.45]];
  each(19,0,45,(k,s,ds)=>{
    if (!shibAt(s)) return;
    for (const side of [-1,1]) for (let row=0;row<2;row++){
      const sd=k*7+side*5+row*53+900, w=8+hash(sd)*7, x=side*(halfAt(s)+(side>0?5.5:20)+row*17+w/2+hash(sd+1)*2);
      const h=row? 22+hash(sd+2)*40 : 10+hash(sd+2)*24;
      block(ds+row*8,x,w,h,13+hash(sd+3)*4,[[.15,.15,.18],[.2,.17,.16],[.12,.15,.19]][sd%3],{seed:sd,lit:.55,floor:3.1,colW:1.9,tint:hash(sd+4)<.5?[.82,.88,.9]:[.9,.72,.5]});
      if (!row && ds<230 && hash(sd+5)<.75){             // pionowe szyldy na narożnikach
        const c=NEON[sd%5], nx=x-side*(w/2+.5), y0=4.5+hash(sd+6)*5;
        box(ds-4,nx,y0+3,.9,6,.25,[c[0]*.25,c[1]*.25,c[2]*.25],.6);
        for (let i=0;i<5;i++) box(ds-4.15,nx,y0+1+i*1.05,.55,.62,.05,c,.75);
        beacon(ds-4.4,nx,y0+3,[c[0]*.13,c[1]*.13,c[2]*.13],6);
      }
    }
  });
  // ramy wielkich ekranów (obraz rysuje drawSigns)
  each(95,40,30,(k,s,ds)=>{ if (!shibAt(s,-20)) return; const q=shibScreen(k,s);
    box(ds+.3,q.x,q.y,q.w+.5,q.h+.5,.4,[.05,.05,.06],.1); box(ds+.3,q.x,q.y/2-q.h/4,.35,q.y-q.h/2,.35,[.3,.3,.34]);
    beacon(ds-.6,q.x,q.y,[.07,.09,.14],q.w*1.5); });
  // ---- most: stalowe łuki nad jezdnią i ciemna rzeka pod spodem ----
  each(8,0,30,(k,s,ds)=>{
    if (!bridgeAt(s)) return;
    const h=halfAt(s);
    for (const [a,b] of [[h+2.7,h+140],[-(h+16.6),-(h+140)]]){
      Q([ds,a,-.015],[ds,b,-.015],[ds+8,b,-.015],[ds+8,a,-.015],[.025,.045,.085],.12);
      for (let i=0;i<2;i++){ const r=hash(k*3+i+(b<0?7:0)), x=a+(b-a)*r*r*.7;
        Q([ds+r*6,x,0],[ds+r*6,x+.3+r,0],[ds+r*6+.5,x+.3+r,0],[ds+r*6+.5,x,0],hash(k+i)<.6?[.8,.6,.3]:[.5,.65,.8],.35+.2*Math.sin(time*2+k+i)); }
    }
  });
  each(10,0,30,(k,s,ds)=>{
    if (!bridgeAt(s)) return;
    const t=specOff(s,BR0)/BR_LEN, t2=Math.min(1,(specOff(s,BR0)+10)/BR_LEN), arch=u=>1.2+15*Math.sin(Math.PI*u);
    const STEEL=[.62,.2,.14];
    for (const side of [-1,1]){
      const x=side*(halfAt(s)+3.4), y=arch(t), y2=arch(t2);
      bar(P(ds,x,y),P(ds+10,x,y2),.38,STEEL,.22);
      bar(P(ds,x,.9),P(ds+10,x,.9),.22,STEEL,.14);
      bar(P(ds,x,.9),P(ds,x,y),.06,[.75,.76,.8],.25);
      if (k%3===0){ box(ds,x,y+.5,.35,.2,.35,[1,.85,.6],1); beacon(ds,x,y+.6,[.22,.15,.07],3.5); }
    }
    if (k%3===0 && arch(t)>7.5) bar(P(ds,-(halfAt(s)+3.4),arch(t)),P(ds,halfAt(s)+3.4,arch(t)),.16,STEEL,.2);
  });
  // ---- węzeł wielopoziomowy: dwie estakady przecinające autostradę na ukos ----
  each(SPEC_GAP,STACK0,120,(k,s,ds)=>{
    const h=halfAt(s), CON=[.42,.42,.41], DARK=[.2,.2,.21];
    for (const [off,skew,y0,bend] of [[0,.55,8.6,.0006],[38,-.8,15,-.0009]]){
      const at_=x=>[ds+off+x*skew+bend*x*x*14, y0+Math.cos(x/60)*1.2];
      for (let x=-96;x<96;x+=8){
        const [d0,y]=at_(x), [d1,y1]=at_(x+8);
        Q([d0-4,x,y],[d1-4,x+8,y1],[d1+4,x+8,y1],[d0+4,x,y],DARK,.08);                  // spód
        Q([d0-4,x,y],[d1-4,x+8,y1],[d1-4,x+8,y1+1.6],[d0-4,x,y+1.6],CON,.2);             // bok z barierką
        Q([d0-4,x,y-.1],[d1-4,x+8,y1-.1],[d1-4,x+8,y1+.12],[d0-4,x,y+.12],[.62,.6,.56],.2);
      }
      for (const x of [-(h+19),h+6.5,h+44,-(h+52)]){
        const [d,y]=at_(x);
        box(d,x,y/2,2.2,y,2.2,CON,.16); box(d,x,y-.55,5,1.1,3,CON,.18);
      }
      for (let x=-60;x<=60;x+=30){ const [d,y]=at_(x); box(d-4,x,y+3.2,.14,3.4,.14,DARK); box(d-4,x,y+4.95,.7,.16,.4,[1,.72,.38],1); beacon(d-4,x,y+4.9,[.2,.12,.05],4); }
    }
  });
  // ---- linia wysokiego napięcia nad drogą ----
  each(2300,2350,60,(k,s,ds)=>{
    if (cityZone(s) || shibAt(s,80) || tunnelAt(s,80) || bridgeAt(s,80) || Math.abs(specOff(s,STACK0))<150) return;
    const h=halfAt(s), C=[.34,.36,.4], tops=[];
    for (const x of [-(h+34),h+24]){
      for (const [a,b] of [[-3,-3],[3,-3],[-3,3],[3,3]]) bar(P(ds+b,x+a,0),P(ds+b*.25,x+a*.25,30),.13,C,.12);
      for (let y=0;y<28;y+=5.6){ const w=3-2.25*y/30, w2=3-2.25*(y+5.6)/30; bar(P(ds-w,x-w,y),P(ds-w2,x+w2,y+5.6),.05,C,.12); bar(P(ds-w,x+w,y),P(ds-w2,x-w2,y+5.6),.05,C,.12); }
      for (const y of [24,29]) bar(P(ds,x-5,y),P(ds,x+5,y),.14,C,.14);
      beacon(ds,x,31,[1,.05,.03],3); tops.push(x);
    }
    for (const [y,dz] of [[24,-.4],[24,.4],[29,0]]){
      const a=tops[0], b=tops[1], mid=(a+b)/2;
      bar(P(ds+dz,a,y),P(ds+dz,mid,y-2.2),.03,[.09,.09,.1]); bar(P(ds+dz,mid,y-2.2),P(ds+dz,b,y),.03,[.09,.09,.1]);
    }
  });
}
function shibScreen(k,s){
  const side=(k&1)?1:-1, w=side>0?5.6:8, h=w*.6;
  return {s, x:side*(halfAt(s)+(side>0?4.6+w/2:17.6+w/2)), y:7.6+hash(k)*2.5, w, h};
}
const LEAN_MAX=.92;
function buildRoad(ps,px){
  const m=roadMesh; m.n=0; const signs=[];
  const P=(ds,x,y=0)=>[at(CX,ds)+x-px, at(CY,ds)+y, -ds];
  const strip=(d0,d1,a0,a1,b0,b1,y,col,em=0)=>m.quad(P(d0,a0,y),P(d0,b0,y),P(d1,b1,y),P(d1,a1,y),col,em);
  const box=(ds,x,y,w,h,d,col,em=0)=>m.box(at(CX,ds)+x-px, at(CY,ds)+y, -ds, w,h,d,col,em);
  const first = Math.floor((ps-BACK+8)/STEP)*STEP;
  for (let s=first; s<ps+FAR-8; ){
    const ds=s-ps, step = ds>180?12:ds>80?8:4, e=ds+step;
    const h0=halfAt(s), h1=halfAt(s+step);
    strip(ds,e,-h0,-h1,h0,h1,0,[.092,.097,.11]);                                   // czysty, równy asfalt
    for (const side of [-1,1]){
      const edge = side<0 ? [.95,.66,.14] : [.93,.93,.9];                                     // lewa żółta, prawa biała
      strip(ds,e,side*(h0-.42),side*(h1-.42),side*(h0-.2),side*(h1-.2),.012,edge,.14);
      strip(ds,e,side*h0,side*h1,side*(h0+2.4),side*(h1+2.4),-.02,[.24,.215,.185]);          // żwir
      strip(ds,e,side*(h0+2.4),side*(h1+2.4),side*(h0+16),side*(h1+16),-.06,[.23,.18,.135]);  // pustynia
      strip(ds,e,side*(h0+16),side*(h1+16),side*(h0+150),side*(h1+150),-.1,[.2,.16,.12]);
      m.quad(P(ds,side*(h0+2.5),.48),P(e,side*(h1+2.5),.48),P(e,side*(h1+2.5),.78),P(ds,side*(h0+2.5),.78),[.46,.47,.5]);
    }
    s+=step;
  }
  // słupki barierek z odblaskami
  for (let s=Math.ceil((ps-20)/8)*8; s<ps+170; s+=8) for (const side of [-1,1]){
    const ds=s-ps, x=side*(halfAt(s)+2.52);
    box(ds,x,.35,.1,.7,.1,[.3,.3,.33]);
    if (s%24===0) box(ds,x-side*.07,.72,.04,.1,.06,side<0?[1,.6,.08]:[.8,.85,.9],.85);
  }
  // gęste słupki odblaskowe tuż za barierką
  for (let s=Math.ceil((ps-8)/4)*4; s<ps+110; s+=4){
    if (tunnelAt(s,4)) continue;
    const ds=s-ps;
    for (const side of [-1,1]){
      const x=side*(halfAt(s)+2.95);
      box(ds,x,.42,.07,.84,.07,[.2,.2,.23]); box(ds,x,.9,.09,.13,.05,(s%16===0)?[1,.65,.1]:[.75,.8,.9],.8);
    }
  }
  // przerywane linie i odblaski między pasami
  for (let s=Math.floor((ps-30)/12)*12; s<ps+260; s+=12){
    const i=secAt(s+2), n=sections[i].n;
    if (Math.abs(lanesAt(s+2)-n)>.02) continue;
    for (let l=1;l<n;l++){
      const x=(l-n/2)*LANE;
      strip(s-ps,s-ps+4,x-.085,x-.085,x+.085,x+.085,.014,[.95,.95,.92],.12);
      if (s-ps<200) box(s-ps+8,x,.03,.12,.035,.2,[.95,.93,.8],.9);
    }
  }
  // pustynia: rzadkie krzewy i kaktusy, słupy po prawej
  for (let k=Math.ceil((ps-20)/17); k*17<ps+FAR-30; k++){
    const ds=k*17-ps, r=hash(k), side=hash(k+.5)<.5?-1:1, x=side*(halfAt(k*17)+(side<0?19:5)+hash(k+.25)*26);
    if ((side>0 && nearStation(k*17)) || cityZone(k*17) || tunnelAt(k*17,20) || shibAt(k*17,20) || bridgeAt(k*17,20)) continue;
    if (r<.38) m.slab([.7,-ds-.5,-ds+.5,at(CY,ds)-.1],[.25,-ds-.2,-ds+.2,at(CY,ds)+.35+r],[.19,.21,.12],0,0,at(CX,ds)+x-px);
    else if (r>.9){
      const col=[.14,.24,.15], h=2.4+hash(k+.75)*1.6;
      box(ds,x,h/2,.34,h,.34,col);
      box(ds,x-.4,h*.55,.55,.2,.2,col); box(ds,x-.62,h*.55+.45,.2,.9,.2,col);
      if (r>.95){ box(ds,x+.4,h*.42,.55,.2,.2,col); box(ds,x+.62,h*.42+.35,.2,.7,.2,col); }
    }
  }
  for (let s=Math.ceil((ps-20)/55)*55; s<ps+FAR-20; s+=55){
    if (cityZone(s) || lampZone(s) || tunnelAt(s,30) || shibAt(s,20) || bridgeAt(s,20)) continue;
    const ds=s-ps, x=halfAt(s)+4.2;
    box(ds,x,4.5,.22,9,.22,[.2,.15,.1]); box(ds,x,8.6,1.8,.12,.14,[.2,.15,.1]);
  }
  // druga jezdnia za barierką
  for (let s=first; s<ps+FAR-8; ){
    const ds=s-ps, step=ds>180?12:ds>80?8:4, e=ds+step, h0=halfAt(s), h1=halfAt(s+step);
    strip(ds,e,-(h0+4.4),-(h1+4.4),-(h0+16.2),-(h1+16.2),-.035,[.07,.072,.08]);
    for (const [o,c] of [[4.7,[.9,.9,.86]],[15.8,[.9,.62,.12]]]) strip(ds,e,-(h0+o),-(h1+o),-(h0+o+.16),-(h1+o+.16),-.02,c,.12);
    s+=step;
  }
  for (let s=Math.floor((ps-30)/12)*12; s<ps+240; s+=12) for (const o of [8.35,12.1]){
    const h=halfAt(s); strip(s-ps,s-ps+4,-(h+o),-(h+o),-(h+o+.15),-(h+o+.15),-.02,[.9,.9,.88],.12);
  }
  // drobiazgi: co ok. 200 m strzęp opony, karton, puszka, łata albo żwir — płaskie, nie zmieniają jazdy
  for (let k=Math.floor((ps-20)/90); k*90<ps+200; k++){
    const r=n=>hash(k*5.13+n*1.7); if (r(1)>.45) continue;
    const s0=k*90+r(2)*70, ds=s0-ps; if (ds<-30 || tunnelAt(s0,10)) continue;
    const h=halfAt(s0), kind=r(3)*5|0, x=r(4)<.5 ? (r(5)<.5?-1:1)*(h-.3-r(6)*.5) : (r(6)*2-1)*(h-1);
    const piece=(dx,dz,w,l,a,y,col)=>{ const c=Math.cos(a), q=Math.sin(a), P=(u,v)=>[at(CX,ds+dz)+x+dx+u*c-v*q-px, at(CY,ds+dz)+y, -(ds+dz)+u*q+v*c];
      m.quad(P(-w,-l),P(w,-l*.7),P(w*.6,l),P(-w*.8,l*.8),col); };
    if (kind===0) for (let i=0;i<5;i++) piece((r(7+i)-.5)*.9, i*.55+r(12+i)*.3, .07+r(17+i)*.09, .12+r(22+i)*.2, r(27+i)*6, .02+r(i)*.02, [.012,.012,.014]);
    else if (kind===1) piece(0,0,.28,.2,r(7)*6,.025,[.2,.14,.085]);
    else if (kind===2) piece(0,0,.035,.075,r(7)*6,.04,[.55,.58,.63]);
    else if (kind===3) piece(0,0,.45+r(7)*.4,.9+r(8)*1.4,(r(9)-.5)*.2,.008,[.034,.036,.044]);
    else for (let i=0;i<14;i++) piece((r(7+i)-.5)*.8, (r(21+i)-.5)*1.6, .02+r(i)*.025, .02+r(35+i)*.025, r(i+3)*6, .012, [.17,.17,.18]);
  }
  // latarnie na odcinkach przy zjazdach
  for (let s=Math.ceil((ps-30)/LAMP_STEP)*LAMP_STEP; s<ps+FAR-30; s+=LAMP_STEP){
    if (!lampZone(s) || tunnelAt(s,30)) continue;
    const ds=s-ps, x=halfAt(s)+3.3, L=-(halfAt(s+28)+3.3);
    box(ds,x,4,.18,8,.18,[.28,.3,.36]); box(ds,x-1,8,2.1,.1,.1,[.28,.3,.36]); box(ds,x-2,7.9,.7,.14,.34,[.82,.9,1],1);
    box(ds+28,L,4,.18,8,.18,[.28,.3,.36]); box(ds+28,L+1,8,2.1,.1,.1,[.28,.3,.36]); box(ds+28,L+2,7.9,.7,.14,.34,[.82,.9,1],1);
  }
  // wiadukty nad drogą
  for (let s=Math.ceil((ps-30-1700)/2600)*2600+1700; s<ps+FAR-30; s+=2600){
    if (shibAt(s,40) || bridgeAt(s,40)) continue;
    const ds=s-ps, h=halfAt(s), C=[.2,.2,.22];
    box(ds,0,7.2,h*2+44,1.1,9,C); box(ds,0,8.1,h*2+44,.7,.3,[.27,.27,.29]);
    for (const x of [-(h+3.6),h+3.6,h+19,-(h+19)]) box(ds,x,3.4,.9,6.8,2.2,C);
    for (const x of [-h*.5,h*.5]) box(ds,x,6.6,.9,.08,.4,[.75,.86,1],1);
  }
  // stacje benzynowe po prawej
  for (let s=Math.ceil((ps-60-STATION0)/STATION_GAP)*STATION_GAP+STATION0; s<ps+FAR-30; s+=STATION_GAP){
    const ds=s-ps, h=halfAt(s), x=h+10;
    strip(ds-16,ds+16,h+2.6,h+2.6,h+19,h+19,-.03,[.16,.16,.18]);
    box(ds,x,5.1,9,.5,16,[.75,.1,.12],.35); box(ds,x,4.82,8.4,.06,15.4,[1,.96,.86],1);
    for (const dz of [-5,5]){ box(ds+dz,x,2.4,.35,4.8,.35,[.6,.6,.64]); box(ds+dz,x-1.6,.8,.6,1.6,.9,[.75,.1,.12],.2); box(ds+dz,x-1.92,1.15,.04,.45,.6,[.7,.95,1],.9); }
    box(ds,x+8,2,4,4,13,[.3,.29,.3]); for (let dz=-4.5; dz<=4.5; dz+=3) box(ds+dz,x+5.97,1.7,.05,1.9,2.4,[1,.83,.52],.9);
    box(ds-19,h+4,3.5,.3,7,.3,[.3,.3,.34]); box(ds-19,h+4,7.6,2.4,1.5,.3,[.85,.08,.1],.9); signs.push([ds-19.2,h+4,7.6,'GAS',.13]);
  }
  // bramownice i słupki pod tablice drogowe (same tablice rysuje drawSigns)
  roadSigns=signList(ps);
  for (const q of roadSigns){
    const ds=q.s-ps, h=halfAt(q.s);
    if (q.gantry){
      for (const side of [-1,1]){ box(ds+.3,side*(h+2.9),4.1,.28,8.2,.28,[.36,.38,.42],.12); box(ds+.3,side*(h+2.9)-side*.5,7.9,1,.12,.12,[.36,.38,.42],.12); }
      for (const y of [5.9,8.05]) box(ds+.3,0,y,h*2+6,.14,.14,[.36,.38,.42],.12);
      for (let x=-h-2; x<h+2; x+=2.2) box(ds+.3,x,6.97,.07,2.15,.07,[.3,.32,.36],.1);
      for (let x=-h+1; x<h; x+=3.4) box(ds-.55,x,5.35,.5,.08,.25,[.82,.9,1],1);     // lampki podświetlające
    } else if (q.post){
      for (const dx of q.w>2 ? [-q.w*.32,q.w*.32] : [0]) box(ds+.08,q.x+dx,(q.y-q.h/2)/2,.12,q.y-q.h/2,.12,[.36,.38,.42]);
    }
  }
  // roboty: tablice 400/250/120 m, tarki, strzałki, pachołki
  for (let i=1;i<sections.length;i++){
    const z=sections[i], prev=sections[i-1];
    if (z.n>=prev.n) continue;
    for (const back of [400,250,120]){
      const ds=z.s-back-ps; if (ds<-30||ds>FAR-30) continue;
      for (const side of [-1,1]){
        const x=at(CX,ds)+side*(halfAt(z.s-back)+1.3)-px, y=at(CY,ds)+2.4, z3=-ds;
        m.box(x,y-1.3,z3,.14,2.4,.14,[.4,.4,.44]);
        m.quad([x-1.1,y,z3+.09],[x,y-1.1,z3+.09],[x+1.1,y,z3+.09],[x,y+1.1,z3+.09],[1,.5,.03],.8);
        for (const k of [-.3,.3]) m.quad([x+k+side*.24,y+.44,z3+.12],[x+k-side*.24,y,z3+.12],[x+k+side*.24,y-.44,z3+.12],[x+k+side*.02,y,z3+.12],[.03,.03,.03]);
      }
    }
    for (const back of [150,95]) for (let j=0;j<5;j++){
      const ds=z.s-back+j*1.4-ps; if (ds<-12||ds>200) continue;
      const h=halfAt(z.s-back)-.45;
      strip(ds,ds+.45,-h,-h,h,h,.016,[.85,.72,.25],.1);
    }
    const blink=(time*2.4|0)%2;
    for (const side of [-1,1]){                      // świetlne strzałki na końcu zwężenia
      const ds=z.s+40-ps; if (ds<-12||ds>FAR-30) continue;
      const x=side*(halfAt(z.s+40)+.8);
      box(ds,x,1.9,1.9,1.1,.12,[.05,.05,.06]);
      // grot skierowany do środka jezdni (tam, gdzie trzeba zjechać)
      if (blink) for (const [t,h] of [[-.6,0],[-.3,0],[0,0],[.3,0],[.6,0],[.3,.22],[.3,-.22],[0,.4],[0,-.4]])
        box(ds-.09,x-side*t,1.9+h,.15,.15,.04,[1,.68,.05],1);
    }
    for (let s=z.s-30; s<=z.s+TAPER; s+=7){
      const ds=s-ps; if (ds<-12||ds>FAR-30) continue;
      for (const side of [-1,1]) cone(m, at(CX,ds)+side*(halfAt(s)-.45)-px, at(CY,ds), -ds);
    }
    const end = sections[i+1] ? sections[i+1].s : z.s+600;
    for (let s=z.s+TAPER+14; s<end; s+=18){
      const ds=s-ps; if (ds<-12||ds>FAR-30) continue;
      for (const side of [-1,1]) cone(m, at(CX,ds)+side*(halfAt(s)+.35)-px, at(CY,ds), -ds);
    }
  }
  buildScenery(m,ps,px,box,signs);
  m.upload(gl.DYNAMIC_DRAW);
}
function cone(m,x,y,z){
  m.box(x,y+.03,z,.36,.06,.36,DARK);
  m.slab([.14,z-.14,z+.14,y+.06],[.09,z-.09,z+.09,y+.34],[1,.35,.02],0,.55,x);
  m.slab([.09,z-.09,z+.09,y+.34],[.065,z-.065,z+.065,y+.47],[.95,.95,.95],0,.55,x);
  m.slab([.065,z-.065,z+.065,y+.47],[.02,z-.02,z+.02,y+.72],[1,.35,.02],0,.55,x);
}

/* ---------- noc ---------- */
const env = {top:[.012,.028,.085], hor:[.06,.11,.21], fog:[.05,.07,.115], amb:[.25,.3,.42], sun:[.17,.24,.4], sunSky:[.75,.8,.95],
             sea:[.05,.038,.034], hill:[.022,.02,.035], night:1, density:.0038, glow:1};
/* ---------- ustawienia kamery (klawisz F) ---------- */
const cfg = {sens:1, lean:1, damp:.35, blur:1, glow:1, manual:0, skel:0, assist:.65, vibe:1, rain:.5, weight:.8, fx:1, fov:62, hp:120, high:0, pops:.5};
try{ Object.assign(cfg, JSON.parse(localStorage.getItem('split600.cfg')||'{}')); }catch(e){}

/* ---------- stan gry ---------- */
const STOCK_HP=120, BASE_GEARS=[0,118,157,190,222,256,296], RED_RPM=16500;
let GEARS=BASE_GEARS, POWER=1;                 // POWER: skala prędkości z mocy (opór powietrza rośnie z v², więc Vmax ~ ∛mocy)
function setPower(hp){
  cfg.hp=Math.round(clamp(+hp||STOCK_HP,50,200)); POWER=Math.cbrt(cfg.hp/STOCK_HP); GEARS=BASE_GEARS.map(g=>Math.round(g*POWER));
}
setPower(cfg.hp);
let player, cars, state='menu', stats, mult, popups=[], shake=0, time=0;
let best=0; try{ best=+localStorage.getItem('split600.best')||0; }catch(e){}
const keys={gas:false,brake:false,left:false,right:false,space:false};

function reset(){
  player={beam:cfg.high,s:0,x:0,v:22,ign:0,revving:false,lean:0,leanVel:0,body:0,hold:0,holdDir:0,hang:0,hangVel:0,hv:0,seg:newSeg(),com:0,eps:0,push:0,psi:0,delta:0,phase:0,trace:[],hr:0,hrVel:0,hx:0,hxVel:0,knee:false,scrape:0,t:0,cheat:false,vis:0,head:0,headVel:0,tuck:0,tuckVel:0,look:0,lookVel:0,bar:0,steer:0,pitch:0,pitchVel:0,susp:0,suspVel:0,gear:2,rpm:6000,shift:0,accel:0,vx:0,buffet:0,rough:0,slip:0,gz:0,gzVel:0,wbx:0,wby:0,wbT:0,wtx:0,wty:0,punch:0,punchVel:0,bump:0,bumpVel:0,gasAmt:0,brkAmt:0,fuel:100,wh:0,whv:0,sp:0,spv:0,air:0,airT:0};
  chase=null;
  resetRoad(); extend(FAR+600);
  cars=[]; copT=rnd(35,60);
  if (!TEST) for (let s=60;s<FAR;s+=rnd(38,70)) spawn(s);
  stats={score:0,near:0,split:0,max:0,dist:0,cones:{}};
  mult={speed:1,close:1,style:1,total:1,heat:0,combo:0,comboT:0,hold:0,line:null,cross:[],lastSlot:null,label:''};
  popups=[]; shake=0; sparks=[]; oncoming=[];
}
function spawn(s){
  const n=sections[secAt(s+80)].n;
  const lane=Math.random()*n|0;
  if (cars.some(c=>c.lane===lane && Math.abs(c.s-s)<c.m.len/2+16)) return;
  // nie stawiaj pełnej ściany aut: w każdym miejscu zostaje luka
  if (n>1 && new Set(cars.filter(c=>Math.abs(c.s-s)<12).map(c=>c.lane)).size>=n-1 && n<4) return;
  const type=pickType();
  const v = type==='truck'?rnd(20,24):type==='sport'?rnd(29,38):rnd(23,33);
  cars.push({s,lane,x:(lane-(n-1)/2)*LANE, m:pickModel(type), type, v, want:v, color:PAINT[Math.random()*PAINT.length|0],
    blink:0, blinkT:0, braking:false, next:rnd(3,14), passed:s<player.s, nerve:Math.random(), slowT:0, hornT:0});
}
let copT=45, chase=null;                        // chase: radiowóz, który Cię ściga
function spawnPolice(){
  const p=player, s=p.s+rnd(240,320), n=sections[secAt(s+80)].n, lane=Math.random()*n|0, v=rnd(23,27);
  cars=cars.filter(c=>Math.abs(c.s-s)>30 || c.lane!==lane);
  cars.push({s,lane,x:(lane-(n-1)/2)*LANE, m:pickModel('police'), type:'police', v, want:v, color:[.07,.08,.1],
    blink:0, blinkT:0, braking:false, next:rnd(6,12), passed:false, nerve:0, slowT:0, hornT:0, yieldT:0});
}
/* Pościg: radiowóz jedzie za Tobą (maks. ok. 200 km/h). Uciekasz, gdy odjedziesz na CHASE_ESC metrów; stając przy nim — przegrywasz. */
const CHASE_ESC=400, COP_VMAX=55;
function startChase(c){
  chase=c; c.chase=true; c.slowT=0; c.braking=false; c.blink=0; c.pick=0; c.hold=0;
  popup('POŚCIG! UCIEKAJ','','#ff3b4c'); buzz([80,40,80]);
}
function updateChase(dt){
  const p=player, c=chase, gap=p.s-c.s, n=sections[secAt(c.s+170)].n;
  const free=l=>!cars.some(o=>o!==c && o.lane===l && o.s>c.s-4 && o.s-c.s<22);
  c.pick-=dt;
  if (c.pick<0){ c.pick=.5;
    const mine=clamp(Math.round(p.x/LANE+(n-1)/2),0,n-1);
    const l=[mine,mine-1,mine+1,c.lane,c.lane-1,c.lane+1].find(l=>l>=0 && l<n && free(l));
    if (l!==undefined) c.lane=l;
  }
  c.lane=Math.min(c.lane,n-1);
  c.x+=clamp((c.lane-(n-1)/2)*LANE-c.x, -3.2*dt, 3.2*dt);
  let target=Math.min(COP_VMAX, p.v+10);
  if (gap<10) target=Math.min(target,p.v);
  for (const o of cars){ const d=o.s-c.s-(o.m.len+c.m.len)/2; if (o!==c && d>-1 && d<12 && Math.abs(o.x-c.x)<2) target=Math.min(target,o.v+4); }
  c.braking=target<c.v-4;
  c.v+=clamp(target-c.v, -12*dt, 5.5*dt);
  c.s=Math.min(c.s+c.v*dt, p.s-5);
  c.hold = p.s-c.s<18 && p.v<12 ? c.hold+dt : 0;
  if (p.s-c.s>CHASE_ESC){
    cars=cars.filter(o=>o!==c); chase=null; stats.score+=2000; popup('UCIECZKA!',2000,'#7ee2a0'); copT=rnd(100,210);
  } else if (c.hold>2) return true;
}
function busted(){
  state='over'; chase=null;
  const score=Math.floor(stats.score), record=score>best;
  if (record){ best=score; try{ localStorage.setItem('split600.best',best); }catch(e){} }
  $('why').textContent='Policja Cię zatrzymała.'+(record?' Nowy rekord!':''); $('end').querySelector('h1 b').textContent='ZATRZYMANY';
  $('sum').innerHTML=[['Wynik',score],['Rekord',best],['Dystans',(stats.dist/1000).toFixed(2)+' km']].map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  $('end').hidden=false;
}
function traffic(dt){
  const p=player;
  if (TEST) return;
  if (state==='play' && p.v>12){
    copT-=dt;
    if (copT<0){ copT=rnd(100,210); if (!chase && !cars.some(c=>c.type==='police')) spawnPolice(); }
  }
  const cop=chase||cars.find(c=>c.type==='police');
  if (cop) for (const c of cars){                    // auta przed radiowozem zjeżdżają mu z pasa
    const d=c.s-cop.s; if (c===cop || c.type==='truck' || d<8 || d>60 || c.lane!==cop.lane || c.blinkT>0) continue;
    const n=sections[secAt(c.s+170)].n;
    const l=[c.lane+1,c.lane-1].find(l=>l>=0 && l<n && !cars.some(o=>o!==c && o.lane===l && Math.abs(o.s-c.s)<16) && !(Math.abs(c.s-p.s)<28));
    if (l!==undefined){ c.pending=l; c.blink=l>c.lane?1:-1; c.blinkT=.8; }
  }
  cars=cars.filter(c=>c.chase || (c.s>p.s-90 && c.s<p.s+FAR+80));
  for (const c of cars){
    if (c.chase) continue;
    const n=sections[secAt(c.s+170)].n;
    if (c.lane>n-1){ c.lane=n-1; c.blink=c.x>(c.lane-(n-1)/2)*LANE?-1:1; c.blinkT=1.6; }
    c.next-=dt;
    if (c.next<0 && c.type!=='police'){
      c.next=rnd(3.5,12);
      if (Math.random()<.16 && c.s-p.s>45) c.slowT=rnd(1.2,2.6);        // nagłe przyhamowanie -> fala hamowania
      let l=c.lane+(Math.random()<.5?-1:1);
      // zajeżdżanie: nerwowy kierowca wciska się na Twój pas, ale z kierunkowskazem i zapasem na reakcję
      const ahead=c.s-p.s, closing=p.v-c.v, mine=Math.round(p.x/LANE+(n-1)/2);
      if (state==='play' && c.nerve>.55 && Math.abs(mine-c.lane)===1 && ahead>28 && ahead<70 && (closing<=0 || ahead/closing>2.3)) l=mine;
      const free = l>=0 && l<n && !cars.some(o=>o!==c && o.lane===l && Math.abs(o.s-c.s)<20) && !(Math.abs(c.s-p.s)<28 && c.type!=='sedan') && Math.abs(c.s-p.s)>16;
      if (free && c.type!=='truck'){ c.pending=l; c.blink=l>c.lane?1:-1; c.blinkT=1.1; }
    }
    if (c.blinkT>0){
      c.blinkT-=dt;
      if (c.blinkT<=0 && c.pending!==undefined){ c.lane=Math.min(c.pending,n-1); c.pending=undefined; c.blinkT=1.8; c.moving=true; }
      else if (c.blinkT<=0){ c.blink=0; c.moving=false; }
    }
    const tx=(c.lane-(n-1)/2)*LANE;
    c.x+=clamp(tx-c.x,-1.5*dt,1.5*dt);
    // jazda za poprzedzającym autem
    let gap=1e9, lead=null;
    for (const o of cars){
      if (o===c || o.s<=c.s || Math.abs(o.x-c.x)>2.1) continue;
      const d=o.s-c.s-(o.m.len+c.m.len)/2; if (d<gap){ gap=d; lead=o; }
    }
    let target=c.want;
    if (c.slowT>0){ c.slowT-=dt; target=c.want*.6; }
    if (lead && gap<22) target=Math.min(target, lead.v*clamp((gap-3)/12,0,1.05));
    c.hornT=Math.max(0,c.hornT-dt);
    let brake=7;                                  // kierowca z tyłu widzi motocykl i hamuje z wyprzedzeniem
    if (state!=='menu' && p.s>c.s && Math.abs(p.x-c.x)<c.m.w/2+.9){
      const d=p.s-c.s-c.m.len/2-4, safe=p.v+Math.sqrt(10*Math.max(0,d));
      if (safe<target){
        if (target-safe>5 && d<14 && !c.hornT && c.nerve>.4){ c.hornT=6; sound.horn(c, p); }
        target=safe; brake=11;
      }
    }
    c.braking = target < c.v-.8;
    c.v+=clamp(target-c.v,-brake*dt,2.5*dt);
    c.s+=c.v*dt;
  }
  // dogęszczanie ruchu
  const n=sections[secAt(p.s+300)].n, density=cars.filter(c=>c.s>p.s).length;
  if (density < 2+n) spawn(p.s+rnd(260,FAR));
  if (p.v>12 && p.v<20 && Math.random()<dt*.4) spawn(p.s-rnd(70,85));
}

let lastBuzz=0;
function buzz(ms){ lastBuzz=time; if (cfg.vibe && navigator.vibrate) try{ navigator.vibrate(ms); }catch(e){} }
const gpad={gas:0,brake:0,steer:0,prev:[]}, tilt={on:false,steer:0};
function shiftGear(d){
  const p=player; if (!cfg.manual || state!=='play') return;
  const g=clamp(p.gear+d,1,6); if (g===p.gear) return;
  if (d<0 && p.v*3.6/GEARS[g]*RED_RPM>16400) return;            // za szybko na niższy bieg
  p.gear=g; p.shift=d>0?.11:.06;
  if (d<0) sound.blipAt=sound.ctx?sound.ctx.currentTime:0;
}
const isTouch=()=>matchMedia('(pointer:coarse)').matches;
function pollPad(){
  const list=navigator.getGamepads?navigator.getGamepads():[], gp=[...list].find(g=>g && g.connected);
  if (!gp){ gpad.gas=gpad.brake=gpad.steer=0; return; }
  const val=i=>gp.buttons[i]?gp.buttons[i].value:0, hit=i=>{ const d=val(i)>.5, was=gpad.prev[i]; gpad.prev[i]=d; return d&&!was; };
  const x=gp.axes[0]||0;
  gpad.steer=Math.abs(x)<.12?0:Math.sign(x)*(Math.abs(x)-.12)/.88;
  gpad.gas=val(7)>.04?val(7):0; gpad.brake=val(6)>.04?val(6):0;
  if (hit(5)) shiftGear(1);
  if (hit(4)) shiftGear(-1);
  if (hit(9)){ if (state==='menu'){ if (bike.parts) openGarage(); } else if (state==='garage') ride(); else if (state!=='play' && state!=='load') start(); }
}
addEventListener('deviceorientation',e=>{
  if (!tilt.on || e.beta===null) return;
  const o=(screen.orientation && screen.orientation.angle) || window.orientation || 0;
  const a = o===90 ? e.beta : (o===270||o===-90) ? -e.beta : e.gamma;      // kierownica = obrót telefonu
  tilt.steer=Math.abs(a)<3?0:clamp((a-Math.sign(a)*3)/22,-1,1);
});
function toggleTilt(){
  const set=v=>{ tilt.on=v; tilt.steer=0; $('tilt').textContent='Sterowanie przechyłem telefonu: '+(v?'WŁ.':'WYŁ.'); };
  if (tilt.on) return set(false);
  const D=window.DeviceOrientationEvent;
  if (D && D.requestPermission) D.requestPermission().then(r=>set(r==='granted')).catch(()=>set(false)); else set(true);
}
function popup(text,pts,color){ popups.push({text,pts,color,t:0}); if (popups.length>3) popups.shift(); }
let sparks=[];
function crash(why,hit){
  const p=player;
  state='crash'; shake=1; sound.crash(); sound.scrape(p.v); buzz([120,60,200]);
  p.fall={t:0, side:hit?-Math.sign(hit):(Math.sign(p.vis)||1)}; $('end').querySelector('h1 b').textContent='KRAKSA';
  popups=[]; sparks=[]; startReplay(why,hit);
  const score=Math.floor(stats.score), record=!TEST && score>best;
  if (record){ best=score; try{ localStorage.setItem('split600.best',best); }catch(e){} }
  $('why').textContent=why+(record?' Nowy rekord!':'');
  $('sum').innerHTML=[['Wynik',score],['Rekord',best],['Dystans',(stats.dist/1000).toFixed(2)+' km'],['Maks. prędkość',Math.round(stats.max)+' km/h'],['Close call',stats.near],['Lane split',stats.split]]
    .map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  if (TEST) $('sum').innerHTML=[['Maks. prędkość',Math.round(stats.max)+' km/h'],['Dystans',(stats.dist/1000).toFixed(2)+' km']].map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
}
function updateCrash(dt){ if (rp) replaySim(paused?0:dt); }
/* ---------- powtórka po wypadku: kamera z 3. osoby, motocykl jako bryła, kierowca jako szmaciana lalka ----------
   Układ fizyki: x w prawo, y w górę, z = -(droga od miejsca wypadku). */
let rp=null, replayMesh=null;
const riderMesh=new Mesh(22000);
function loadReplayBike(){
  const UINT=!!gl.getExtension('OES_element_index_uint');
  if (UINT) return fetch('../models/r6/garage.bin?6').then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(buf=>{
    const h=new Uint32Array(buf,0,4), nv=h[0], ni=h[1], dv=new DataView(buf,16), m=new Mesh(nv); m.stockMuffler=h[2]; m.screen=h[3]; m.screenV=[];
    for (let i=0;i<nv;i++){ const o=i*13, d=i*STRIDE;
      for (let k=0;k<3;k++){ m.d[d+k]=dv.getInt16(o+k*2,true)/8000; m.d[d+3+k]=dv.getUint8(o+6+k)/255; m.d[d+7+k]=dv.getInt8(o+9+k)/127; }
      const fl=dv.getUint8(o+12); m.d[d+6]=fl===128||fl===129?0:fl/255; if (fl===129) m.screenV.push(i); if (fl===128) (m.plate||(m.plate=[])).push([i,m.d[d+1],m.d[d+2]]); }
    m.n=nv; m.upload(); m.index(new Uint32Array(buf, 16+Math.ceil(nv*13/4)*4, ni)); replayMesh=m;
  }).catch(e=>{ console.error(e); loadReplayLow(); });
  loadReplayLow();
}
function loadReplayLow(){
  fetch('../models/r6/replay.bin?4').then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(buf=>{
    const n=buf.byteLength/13, dv=new DataView(buf), m=new Mesh(n);
    for (let i=0;i<n;i++){ const o=i*13, d=i*STRIDE;
      for (let k=0;k<3;k++){ m.d[d+k]=dv.getInt16(o+k*2,true)/8000; m.d[d+3+k]=dv.getUint8(o+6+k)/255; m.d[d+7+k]=dv.getInt8(o+9+k)/127; }
      m.d[d+6]=dv.getUint8(o+12)/255; }
    m.n=n; replayMesh=m.upload();
  }).catch(e=>console.error(e));
}
const V3={ add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], mul:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  norm:a=>{ const l=Math.hypot(a[0],a[1],a[2])||1; return [a[0]/l,a[1]/l,a[2]/l]; }, mix:(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)] };
const rot=(R,v)=>[R[0]*v[0]+R[3]*v[1]+R[6]*v[2], R[1]*v[0]+R[4]*v[1]+R[7]*v[2], R[2]*v[0]+R[5]*v[1]+R[8]*v[2]];   // R kolumnami
// punkty obrysu motocykla (względem środka masy, przód = -z)
const HULL=[[0,-.56,-.70],[0,-.56,.69],[0,-.25,-1.0],[0,-.25,1.0],[0,.12,-1.0],[0,.32,.96],[0,.44,0],[0,.6,-.45],[-.39,.33,-.46],[.39,.33,-.46],[-.3,-.3,.2],[.3,-.3,.2],[-.22,-.42,-.15],[.22,-.42,-.15],[-.24,.12,-.55],[.24,.12,-.55]];
// kierowca: 0 głowa, 1 klatka, 2 biodra, 3-4 barki, 5-6 łokcie, 7-8 dłonie, 9-10 biodra L/P, 11-12 kolana, 13-14 stopy
const POSE=[[0,.84,-.36],[0,.62,-.12],[0,.36,.22],[-.21,.64,-.13],[.21,.64,-.13],[-.29,.46,-.29],[.29,.46,-.29],[-.31,.34,-.46],[.31,.34,-.46],[-.12,.34,.25],[.12,.34,.25],[-.25,.08,-.08],[.25,.08,-.08],[-.25,-.28,.18],[.25,-.28,.18]];
const RADII=[.14,.15,.14,.09,.09,.06,.06,.055,.055,.09,.09,.07,.07,.07,.07];
const BONES=[[0,1],[1,2],[1,3],[1,4],[3,4],[3,5],[4,6],[5,7],[6,8],[2,9],[2,10],[9,10],[9,11],[10,12],[11,13],[12,14],[3,2],[4,2],[1,9],[1,10],[0,3],[0,4],[3,9],[4,10]];
const LIMITS=[[0,2,.5],[7,1,.22],[8,1,.22],[13,2,.45],[14,2,.45],[11,12,.16],[13,14,.14]];          // minimalne odległości (żeby się nie składał w kulkę)
function startReplay(why,hit){
  const p=player, v=p.v, side=p.fall.side, hard=smooth((v-12)/45), s0=p.s, x0=p.x;
  const bike={c:[x0,.6,0], v:[side*rnd(.8,2.2)+(hit?side*2:0), .6+hard*rnd(2,4.5), -v*.93],
    w:[-hard*rnd(2,7), side*rnd(.5,3.5)*(.3+hard), -side*(2.2+hard*rnd(0,3.5))], R:[1,0,0, 0,1,0, 0,0,1], touch:false};
  const vr=[side*rnd(.4,1.6), 1.1+hard*rnd(2.6,5.2), -v], spin=[-hard*rnd(2,6)-1, rnd(-2,2), -side*rnd(.5,3)];
  const pts=POSE.map((q,i)=>{ const pos=[x0+q[0], .6+q[1], q[2]], vel=V3.add(vr, V3.cross(spin, V3.sub(q,POSE[2])));
    for (let k=0;k<3;k++) vel[k]+=rnd(-.7,.7)*(.3+hard);
    return {p:pos, q:V3.sub(pos,V3.mul(vel,1/240)), r:RADII[i]}; });
  const bones=BONES.map(([a,b])=>[a,b,Math.hypot(...V3.sub(POSE[a],POSE[b]))]);
  // prędkość i siła uderzenia
  const car=hit!==undefined && cars.find(c=>Math.abs(c.s-p.s)<c.m.len/2+2 && Math.abs(c.x-p.x)<c.m.w/2+1.3);
  const kmh=Math.round(v*3.6), force=car ? Math.max(0,(v-car.v)*3.6)*.55+kmh*.45 : kmh;
  rp={s0, bike, pts, bones, t:0, ts:1, acc:0, why, kmh, rep:crashReport(force,why), focus:[x0,.8,0], eye:null, tgt:null, fov:.8, shot:-1, cam:null, shown:false, side};
  document.body.classList.add('replay');
}
/* Raport po wypadku. Obrażenia według przeglądów badań wypadków motocyklowych (Springer 2024, s00414-024-03250-y; dane MAIDS):
   najczęściej kończyny (piszczel, bark, przedramię, dłoń), miednica przy uderzeniu czołowym w bak, udo przy bocznym,
   głowa i odcinek szyjny najgroźniejsze. Szanse przeżycia i kwoty są uproszczone na potrzeby gry. */
const DEATH=[0,.02,.12,.4,.72,.93];                       // ryzyko śmierci dla progów prędkości poniżej
function crashReport(kmh,why){
  const pick=a=>a[Math.random()*a.length|0];
  const wall=/barierk/.test(why), clip=/Kask|Bark/.test(why), truck=/ciężarówk/.test(why);
  const force=kmh*(truck?1.15:clip?.85:1);
  const band=[45,70,100,140,190].filter(v=>force>=v).length;          // 0..5
  const k=Math.max(0,Math.min(4,[0,1,2,3,4,4][band]+(Math.random()<.1?-1:Math.random()>.9?1:0)));
  const tier=[0,1,2,3,4,4][band];
  const cost=Math.round(rnd(...[[600,3500],[4000,11000],[12000,24000],[34000,44000],[43000,52000]][tier])/100)*100;
  const out={k, cost:cost.toLocaleString('pl-PL')+' zł', bike:['lakier, klamki, podnóżki','owiewki, kierownica, wydech','lagi, koło, rama do sprawdzenia','szkoda całkowita','zostały części na aukcję'][tier]};
  if (Math.random()<DEATH[band]){
    out.k=5; out.hurt=Math.random()<.8?'ŚMIERĆ NA MIEJSCU':'ZGON W SZPITALU';
    out.note=pick(['Ciężki uraz mózgu mimo kasku','Uraz kręgosłupa szyjnego','Rozerwana aorta','Wielonarządowe obrażenia wewnętrzne'].slice(0,band<4?2:4));
    return out;
  }
  const front=['Złamana miednica od uderzenia w bak','Złamane żebra i stłuczone płuco','Pęknięta wątroba'];
  const side=['Złamana kość udowa','Złamana miednica','Zmiażdżona stopa'];
  const limb=[['Zwichnięty kciuk','Stłuczone kolano','Zdarte dłonie'],['Złamany obojczyk','Złamany nadgarstek','Skręcona kostka'],['Złamana piszczel','Złamane przedramię','Zerwane więzadła kolana']];
  const list=[
    [['Tylko siniaki i otarcia',pick(limb[0])],['Wstajesz sam, najbardziej boli duma','Kombinezon zrobił swoje']],
    [[pick(limb[1]),'Wstrząśnienie mózgu'],['4–8 tygodni przerwy','Gips i zwolnienie na 2 miesiące']],
    [[pick(limb[2]),pick(wall?side:front)],['Śruby w kości, pół roku rehabilitacji','3 miesiące bez chodzenia o własnych siłach']],
    [[pick(wall?side:front),pick(['Stłuczenie mózgu','Pęknięta czaszka','Złamany kręgosłup piersiowy'])],['OIOM, potem rok nauki chodzenia','Kilka operacji, trwałe kalectwo możliwe']],
    [pick([['Stracone obie ręce','jedna noga'],['Stracona noga','i ręka'],['Przerwany rdzeń kręgowy','paraliż'],['Ciężki uraz mózgu','i złamana miednica']]),['Do końca życia']]][out.k];
  out.hurt=out.k===4 ? list[0].join(list[0][0]==='Stracone obie ręce'?' i ':list[0][0]==='Przerwany rdzeń kręgowy'?', ':' ') : out.k===0 ? list[0][0] : list[0].join(' · ');
  out.note=out.k===0 ? list[0][1]+' — '+pick(list[1]) : pick(list[1]);
  return out;
}
function stepBike(b,h){
  b.v[1]-=9.81*h;
  for (let i=0;i<3;i++) b.c[i]+=b.v[i]*h;
  const wl=Math.hypot(...b.w);                                    // obrót: każda kolumna macierzy wokół osi ω
  if (wl>1e-4){ const a=V3.mul(b.w,1/wl), co=Math.cos(wl*h), si=Math.sin(wl*h), R=b.R;
    for (let i=0;i<9;i+=3){ const v=[R[i],R[i+1],R[i+2]], cr=V3.cross(a,v), d=V3.dot(a,v)*(1-co); for (let k=0;k<3;k++) R[i+k]=v[k]*co+cr[k]*si+a[k]*d; }
  }
  const invI=3.2; let deep=0; b.touch=false;
  for (const q of HULL){
    const r=rot(b.R,q), y=b.c[1]+r[1]; if (y>0) continue;
    b.touch=true; deep=Math.min(deep,y);
    let vp=V3.add(b.v,V3.cross(b.w,r)); if (vp[1]>=0) continue;
    const e=vp[1]<-2?.28:0, rn=V3.cross(r,[0,1,0]), jn=-(1+e)*vp[1]/(1+invI*V3.dot(rn,rn));
    b.v[1]+=jn; b.w=V3.add(b.w,V3.mul(rn,jn*invI));
    vp=V3.add(b.v,V3.cross(b.w,r));
    const vt=Math.hypot(vp[0],vp[2]); if (vt<.01) continue;
    const t=[-vp[0]/vt,0,-vp[2]/vt], rt=V3.cross(r,t), jt=Math.min(.8*jn, vt/(1+invI*V3.dot(rt,rt)));
    b.v=V3.add(b.v,V3.mul(t,jt)); b.w=V3.add(b.w,V3.mul(rt,jt*invI));
  }
  b.c[1]-=deep;
  b.v[1]=Math.min(b.v[1],3.8); const spin=Math.hypot(...b.w); if (spin>11) b.w=V3.mul(b.w,11/spin);      // bez wystrzałów w niebo
  if (b.touch){ const k=1-1.1*h; b.w=V3.mul(b.w,k); if (Math.hypot(b.v[0],b.v[2])<1.2){ const s=1-3*h; b.v[0]*=s; b.v[2]*=s; b.w=V3.mul(b.w,s); } }
}
function stepRider(h){
  for (const a of rp.pts){
    const p=a.p, vx=p[0]-a.q[0], vy=p[1]-a.q[1], vz=p[2]-a.q[2];
    a.q=p.slice(); p[0]+=vx*.9995; p[1]+=vy*.9995-9.81*h*h; p[2]+=vz*.9995;
  }
  for (let it=0;it<5;it++){
    const fix=(a,b,len,onlyMin)=>{ const A=rp.pts[a].p, B=rp.pts[b].p, d=V3.sub(B,A), l=Math.hypot(...d)||1e-6; if (onlyMin && l>=len) return;
      const k=(l-len)/l*.5; for (let i=0;i<3;i++){ A[i]+=d[i]*k; B[i]-=d[i]*k; } };
    for (const [a,b,l] of rp.bones) fix(a,b,l);
    for (const [a,b,l] of LIMITS) fix(a,b,l,true);
  }
  for (const a of rp.pts) if (a.p[1]<a.r){
    const p=a.p, q=a.q, down=q[1]-p[1]; p[1]=a.r; q[1]=p[1]+Math.min(0,-down*.22);
    const dx=p[0]-q[0], dz=p[2]-q[2], l=Math.hypot(dx,dz), cut=Math.min(l, 6*h*h+Math.max(0,down)*.2);
    if (l>1e-9){ q[0]+=dx/l*cut; q[2]+=dz/l*cut; }
  }
}
function replayBounds(){
  const b=rp.bike, s=rp.s0-b.c[2], h=halfAt(s)-.3;
  if (Math.abs(b.c[0])>h){ b.c[0]=Math.sign(b.c[0])*h; if (b.v[0]*b.c[0]>0) b.v[0]*=-.35; }
  for (const a of rp.pts){ const m=halfAt(rp.s0-a.p[2])-.15; if (Math.abs(a.p[0])>m){ const x=Math.sign(a.p[0])*m; a.q[0]=x+(a.p[0]-a.q[0])*.3; a.p[0]=x; } }
}
function replaySim(dt){
  const p=player, t=(rp.t+=dt);
  rp.ts = t<.12 ? 1 : t<1.9 ? .3 : Math.min(1, .3+(t-1.9)*1.2);        // zwolnione tempo tuż po uderzeniu
  rp.acc+=dt*rp.ts;
  const H=1/240;
  while (rp.acc>=H){
    rp.acc-=H; stepBike(rp.bike,H); stepRider(H); replayBounds();
    const gap=rp.pts[2].p[2]-rp.bike.c[2];                     // o ile motocykl wyprzedza kierowcę; trzymają się w jednym kadrze
    if (gap>5) rp.bike.v[2]*=1-Math.min(3,(gap-5)*.5)*H;
    else if (gap<-5){ const k=Math.min(3,(-gap-5)*.5)*H; for (const a of rp.pts) a.q[2]+=(a.p[2]-a.q[2])*k; }
    const wreck=rp.s0-rp.bike.c[2];
    for (const c of cars){                                   // auta hamują, żeby nie przejechać przez wrak
      const d=c.s-wreck, near=Math.abs(c.x-rp.bike.c[0])<c.m.w/2+1.4;
      if (d<0 && d>-60){ c.braking=true; c.v=Math.max(0,c.v-9*H); if (near && d>-c.m.len/2-7) c.v=0; }
      c.s+=c.v*H;
    }
  }
  const b=rp.bike, sp=Math.hypot(b.v[0],b.v[2]);
  if (b.touch && sp>3) for (let i=0;i<4;i++) if (Math.random()<dt*rp.ts*70)
    sparks.push({s:rp.s0-b.c[2]+rnd(-.8,.8), x:b.c[0]+rnd(-.6,.6), y:.05, vs:sp*rnd(.5,1), vx:rnd(-3,3), vy:rnd(1,4.5), t:rnd(.25,.7)});
  const h=dt*rp.ts;
  for (const q of sparks){ q.t-=h; q.vy-=12*h; q.s+=q.vs*h; q.x+=q.vx*h; q.y+=q.vy*h; if (q.y<.03){ q.y=.03; q.vy*=-.4; } }
  sparks=sparks.filter(q=>q.t>0);
  const f=V3.mix(rp.pts[2].p, b.c, .5); rp.focus=V3.mix(rp.focus, f, 1-Math.exp(-14*dt));
  replayCamera(dt);
  p.v=sp; p.s=rp.s0-rp.focus[2]; p.x=0; extend(p.s+FAR+700); p.fall.t=t;
  if (!rp.shown && t>=8.2) showReport();
}
function replayCamera(dt){
  const f=rp.focus, t=rp.t, d=rp.side, shot=t<2.5?0:t<5?1:2;
  const half=halfAt(rp.s0-f[2])-.6, sep=Math.hypot(...V3.sub(rp.pts[2].p,rp.bike.c));
  let eye, fov, aim=null;
  if (shot===0){ const a=lerp(.55,1.75,smooth(t/2.5)), r=Math.max(lerp(4.2,5.2,t/2.5), sep*.95); eye=[f[0]-d*Math.sin(a)*r, .75+.35*t/2.5, f[2]+Math.cos(a)*r]; fov=.82; }
  else if (shot===1){                                        // kamera z pobocza z długim obiektywem
    if (rp.shot!==1) rp.cam=[-d*half, .5, f[2]-Math.min(30, rp.bike.v[2]*-.9+7)];
    eye=rp.cam; fov=clamp(2*Math.atan(Math.max(2.4,sep*.55/Math.min(1,glc.width/glc.height))/Math.hypot(...V3.sub(f,eye))), .2, 1.1);
  } else {                                                   // z góry: motocykl i kierowca zawsze razem w kadrze
    const q=rp.pts[2].p, B=rp.bike.c, mid=V3.mix(q,B,.5), tall=glc.width<glc.height, u=V3.norm([B[0]-q[0],0,B[2]-q[2]]);
    let n=[u[2],0,-u[0]]; if (n[0]*d>0) n=V3.mul(n,-1);
    const dir=V3.norm(V3.add(tall?u:n, V3.mul(tall?n:u, .2+(t-5)*.07))), dist=Math.max(7, sep*(tall?1.25:.95));
    eye=V3.add(mid,V3.mul(dir,dist)); eye[1]=dist*(tall?.75:.5); fov=.8; aim=[mid[0],.3,mid[2]];
  }
  if (shot===0) eye[0]=clamp(eye[0],-half,half);
  for (const c of cars){                                     // auto między kamerą a kraksą znika z kadru
    c.hide=false;
    for (let k=0;k<=8 && !c.hide;k++){ const q=V3.mix(eye,f,k/10); c.hide=Math.abs(rp.s0-q[2]-c.s)<c.m.len/2+1 && Math.abs(q[0]-c.x)<c.m.w/2+.8 && q[1]<4.2; }
  }
  rp.shot=shot; rp.eye=eye; rp.tgt=aim||[f[0], Math.max(.45,f[1]*.75), f[2]]; rp.fov=fov;
}
const toWorld=q=>{ const ds=rp.s0-q[2]-player.s; return [at(CX,ds)+q[0], at(CY,ds)+q[1], -ds]; };
function lookAt(eye,tgt){
  const f=V3.norm(V3.sub(tgt,eye)), r=V3.norm(V3.cross(f,[0,1,0])), u=V3.cross(r,f);
  return {vm:[r[0],u[0],-f[0],0, r[1],u[1],-f[1],0, r[2],u[2],-f[2],0, -V3.dot(r,eye),-V3.dot(u,eye),V3.dot(f,eye),1], f};
}
function limb(m,a,b,ra,rb,col){                               // ścięty graniastosłup między dwoma punktami
  const z=V3.norm(V3.sub(b,a)), x=V3.norm(V3.cross(z, Math.abs(z[1])<.9?[0,1,0]:[1,0,0])), y=V3.cross(z,x), N=7;
  const n=i=>{ const t=i/N*6.2832; return V3.add(V3.mul(x,Math.cos(t)),V3.mul(y,Math.sin(t))); };
  for (let i=0;i<N;i++){
    const n0=n(i), n1=n(i+1), A0=V3.add(a,V3.mul(n0,ra)), A1=V3.add(a,V3.mul(n1,ra)), B0=V3.add(b,V3.mul(n0,rb)), B1=V3.add(b,V3.mul(n1,rb));
    for (const [P,q] of [[A0,n0],[A1,n1],[B1,n1],[A0,n0],[B1,n1],[B0,n0]]) m.v(P,col,q,0,.4);
    for (const [c,P,Q,nz] of [[V3.sub(a,V3.mul(z,ra*.6)),A1,A0,V3.mul(z,-1)],[V3.add(b,V3.mul(z,rb*.6)),B0,B1,z]]) for (const V of [c,P,Q]) m.v(V,col,nz,0,.4);
  }
}
function ball(m,c,r,colAt){
  const P=(i,j)=>{ const a=i/8*3.1416, b=j/12*6.2832; return [Math.sin(a)*Math.cos(b), Math.cos(a), Math.sin(a)*Math.sin(b)]; };
  for (let i=0;i<8;i++) for (let j=0;j<12;j++){
    const col=colAt(i,j);
    for (const [a,b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]){ const n=P(a,b); m.v(V3.add(c,V3.mul(n,r)),col,n,0,.7); }
  }
}
function buildRider(){
  const m=riderMesh; m.n=0;
  const w=rp.pts.map(a=>toWorld(a.p)), SUIT=hex(HOOD_COL).map(v=>v*.8), RED2=SUIT, BLK=[.62,.63,.65], LEG=[.13,.2,.31];
  const mid=V3.mix(w[1],w[2],.5);
  limb(m,w[2],mid,.14,.13,SUIT); limb(m,mid,w[1],.13,.18,SUIT); limb(m,w[1],V3.mix(w[1],w[0],.45),.14,.06,RED2);
  limb(m,w[3],w[4],.085,.085,RED2); limb(m,w[9],w[10],.1,.1,LEG);
  for (const [sh,el,ha] of [[3,5,7],[4,6,8]]){ limb(m,w[sh],w[el],.075,.055,SUIT); limb(m,w[el],w[ha],.058,.042,SUIT); limb(m,w[ha],V3.add(w[ha],V3.mul(V3.norm(V3.sub(w[ha],w[el])),.11)),.05,.04,hex(cfg.glove)); }
  for (const [hp,kn,ft] of [[9,11,13],[10,12,14]]){ limb(m,w[hp],w[kn],.105,.072,LEG); limb(m,w[kn],w[ft],.075,.055,LEG); limb(m,V3.mix(w[kn],w[ft],.62),w[ft],.074,.07,BLK);
    limb(m,w[kn],V3.mix(w[kn],w[ft],.14),.085,.07,LEG); }
  const hu=V3.norm(V3.sub(w[0],w[1])), hr_=V3.norm(V3.sub(w[4],w[3]));
  const hf=V3.norm(V3.cross(hu,hr_));
  helmet(m,w[0],V3.norm(V3.cross(hu,hf)),hu,hf,1.05);
  m.upload(gl.DYNAMIC_DRAW);
}
const IDENT3=[1,0,0, 0,1,0, 0,0,1];
function drawReplay(){                                        // po drawScene: ten sam program sceny
  gl.useProgram(scene);
  for (const n in A) gl.enableVertexAttribArray(A[n]);
  gl.uniform1f(U.uRoad,0); gl.uniform1f(U.uCar,1); gl.uniform1f(U.uYaw,0); gl.uniform3f(U.uTint,1,1,1); gl.uniform1f(U.uFill,.75);
  if (replayMesh){
    gl.uniform3fv(U.uOff, toWorld(rp.bike.c)); gl.uniformMatrix3fv(U.uRot,false,rp.bike.R); drawShowBike(false);
  }
  gl.uniformMatrix3fv(U.uRot,false,IDENT3); gl.uniform3f(U.uOff,0,0,0); buildRider(); riderMesh.draw();
  gl.uniform1f(U.uFill,0); gl.uniform1f(U.uCar,0);
}
function showReport(){
  rp.shown=true; const r=rp.rep;
  $('sum').insertAdjacentHTML('afterbegin',[['Prędkość wypadku',rp.kmh+' km/h'],['Obrażenia',r.k===5?r.hurt+': '+r.note.toLowerCase():r.hurt],['Naprawa (szacunek)',r.cost]].map(q=>`<tr><td>${q[0]}</td><td>${q[1]}</td></tr>`).join(''));
  $('end').hidden=false;
}
function skipReplay(){ if (rp && state==='crash' && !rp.shown && rp.t>.7){ rp.t=Math.max(rp.t,8.2); showReport(); } }
function stopReplay(){ rp=null; document.body.classList.remove('replay'); }
function replayOverlay(){                                    // filmowe pasy z raportem
  const t=rp.t, r=rp.rep, k=smooth(t/.55), bh=Math.round(clamp(H*.16,78,140)*k);
  if (t<.18){ g.fillStyle=`rgba(255,240,230,${.55*(1-t/.18)})`; g.fillRect(0,0,W,H); }
  g.fillStyle='#000'; g.fillRect(0,0,W,bh); g.fillRect(0,H-bh,W,bh);
  const line=(str,y,size,color,weight=700)=>{ g.font=`${weight} ${size}px system-ui`; const max=W-24; if (g.measureText(str).width>max) size*=max/g.measureText(str).width; text(str,W/2,y,size,color,'center',weight); };
  const u=bh/110, fade=a=>{ g.globalAlpha=clamp((t-a)/.5,0,1); };
  fade(.5); line('PRĘDKOŚĆ WYPADKU', bh*.27, 13*u, '#9aa0b4'); line(rp.kmh+' km/h', bh*.66, 36*u, '#fff', 800); line(rp.why, bh*.88, 13*u, '#ff5563');
  fade(2); line(r.hurt, H-bh+bh*.32, 22*u, r.k>2?'#ff3b4c':r.k>0?'#ffd23f':'#7ee2a0', 800);
  fade(2.7); line(r.note, H-bh+bh*.55, 14*u, '#eef0f8');
  fade(3.5); line('Naprawa: ok. '+r.cost+' ('+r.bike+') · szacunek z gry', H-bh+bh*.82, 13*u, '#9aa0b4');
  g.globalAlpha=1;
  if (!rp.shown && t>.7 && t<8.2) text(isTouch()?'dotknij, aby pominąć':'spacja — pomiń', W-12, bh+18, 11, '#8a90a6', 'right');
}
const stationAt = s => TEST ? -1e9 : Math.round((s-STATION0)/STATION_GAP)*STATION_GAP+STATION0;
function outOfFuel(){
  state='over';
  const score=Math.floor(stats.score), record=score>best;
  if (record){ best=score; try{ localStorage.setItem('split600.best',best); }catch(e){} }
  $('why').textContent='Skończyło się paliwo.'+(record?' Nowy rekord!':''); $('end').querySelector('h1 b').textContent='PUSTY BAK';
  $('sum').innerHTML=[['Wynik',score],['Rekord',best],['Dystans',(stats.dist/1000).toFixed(2)+' km']].map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  $('end').hidden=false;
}
const clock = t => Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
function breakCombo(){ mult.combo=0; mult.comboT=0; mult.heat=0; mult.hold=0; }

function spring(o,key,target,w,z,dt){      // sprężyna z tłumieniem, niezależna od liczby klatek
  const v=key+'Vel'; o[v]+=(w*w*(target-o[key]) - 2*z*w*o[v])*dt; o[key]+=o[v]*dt;
}
const ease = (rate,dt) => 1-Math.exp(-rate*dt);
const ENGINE_BRAKE=[0,1.9,1.6,1.3,1.05,.88,.72];
// przeciążenia, wiatr na kasku, łączenia nawierzchni i świsty mijanych rzeczy
function speedFeel(dt, prev){
  const p=player, crossed=(step,off=0)=>Math.floor((p.s-off)/step)!==Math.floor((prev-off)/step);
  spring(p,'gz', clamp(p.accel/10,-1.8,1), 9, .75, dt);              // 1: głowa w tył przy gazie, w przód przy hamowaniu
  spring(p,'punch', 0, 17, .3, dt);                                   // 3: uderzenie powietrza od mijanego auta
  spring(p,'bump', 0, 24, .32, dt);                                   // 4: łączenia
  p.wbT-=dt;
  if (p.wbT<0){ p.wbT=rnd(.05,.16); p.wtx=rnd(-1,1); p.wty=rnd(-1,1); }  // 2: nieregularne porywy
  p.wbx=lerp(p.wbx,p.wtx,ease(17,dt)); p.wby=lerp(p.wby,p.wty,ease(17,dt));
  if (p.v>10 && crossed(31) && hash(Math.floor(p.s/31)*3.3)>.45){
    const k=.35+hash(Math.floor(p.s/31)*7.7)*.65;
    p.bumpVel-=.22*k*clamp(p.v/30,.4,1); p.suspVel-=.12*k; sound.thump(.12+.2*k*clamp(p.v/60,0,1));
  }
  // 9: świst barierki i filarów
  if (p.v>22){
    const h=halfAt(p.s), side=p.x>0?1:-1, gap=h+2.5-Math.abs(p.x), vol=clamp((p.v-22)/40,0,1);
    if (gap<3.2 && crossed(8)) sound.swish(side, .34*vol*(1-gap/3.4), .09);
    if (lampZone(p.s) && !tunnelAt(p.s,30) && crossed(LAMP_STEP)) sound.swish(1, .26*vol*clamp(1-(h+3.3-p.x)/14,.15,1), .16);
    if (!TEST && (crossed(2600,1700) || crossed(900,350))) sound.swish(side, .5*vol, .3);
  }
}
// Fizyka (wszystkie mapy): motocykl na dwóch punktach styku (rozstaw osi WB), przód skręca, tył idzie po śladzie.
const WB=1.375;
// nastawy autostrady: płytki przechył, biodra prowadzą, kolana przy baku
const TUNE={full:[.3,.45], start:.75, rate:[6,4.5], wn:[8,7], range:[.3,.24], manual:.46, fix:1.6, roll:1.3, rollFast:.8, fast:1, back:.2, hang:.08, hr:[.4,1], hrW:8, move:.45, screen:.8, peek:0, knee:0, hipW:11};
// Kierowca jako „ludzik z kresek”: punkty masy w układzie motocykla (wysokość nad asfaltem, wysunięcie w bok przy pełnym przełożeniu).
// Z nich liczy się wspólny środek ciężkości: przełożone ciało naprawdę przewraca motocykl w tę stronę.
//            nazwa,   kg, wysokość m, w bok m, jak szybko reaguje
const BODY=[['glowa',   6, 1.28, .24, 9],
            ['tulow',  28, 1.05, .15, 6.5],
            ['biodra', 15,  .84, .17, 5.5],
            ['rece',    8, 1.00, .10, 9],
            ['nogi',   14,  .74, .16, 6],
            ['stopy',   6,  .42, .06, 5]];
const BIKE_M=190, BIKE_H=.52, MASS=BODY.reduce((a,b)=>a+b[1],BIKE_M);
const RIDER_H=BODY.reduce((a,b)=>a+b[1]*b[2],BIKE_M*BIKE_H)/MASS;    // wysokość wspólnego środka ciężkości
const newSeg=()=>BODY.map(()=>({y:0,yVel:0}));
function riderBody(p,T,dt){
  let sum=0;
  BODY.forEach(([,m,,y,w],i)=>{ const q=p.seg[i]; spring(q,'y', p.body*y*T.move*(i>=4?T.knee:1), i===2?T.hipW:w, 1, dt); sum+=m*q.y; });
  p.com=sum/MASS; p.eps=Math.atan(p.com/RIDER_H);                  // o tyle „przechylony” jest układ przy pionowym motocyklu
}

function bikePhysics(p,input,dt,brk){
  const T=TUNE, aid=clamp(cfg.assist,0,1);
  // kierowca: ciało narasta z czasem trzymania, przy prędkości wolniej i płycej
  const quickness=smooth((p.v-25)/45), full=lerp(T.full[0],T.full[1],quickness);
  if (Math.abs(input)>.15){
    if (Math.sign(input)!==p.holdDir){ p.holdDir=Math.sign(input); p.hold=0; }
    p.hold=Math.min(full, p.hold+dt*(keys.space?1.4:1));
  } else p.hold=Math.max(0, p.hold-dt*4);
  const want=input*lerp(T.start,1,smooth(p.hold/full)) * lerp(1,T.fast,smooth((p.v-30)/45));
  const rate=(want*p.body<0 ? T.rate[0]*1.25 : Math.abs(want)>Math.abs(p.body) ? lerp(T.rate[0],T.rate[1],quickness) : T.rate[0])*(keys.space?1.35:1);
  p.body+=clamp(want-p.body,-rate*dt,rate*dt);
  spring(p,'hang', p.body, 13, 1, dt);
  riderBody(p, T, dt);
  const hip=p.seg[2].y/(BODY[2][3]*T.move);                     // o przechyle decydują BIODRA
  // asysta (suwak 0-100%): tyle motocykl sam trzyma łuk drogi i sam wraca do jej kierunku
  const k=curv(p.s), v=Math.max(p.v,.1), ahead=0;
  const bendK=c=>c/Math.max(.5,1-c*p.x), kp=bendK(k);
  const hands_off=1-Math.min(1,Math.abs(p.hang)*1.6);
  const neutral=aid*(Math.atan(v*v*bendK(curv(p.s+ahead))/9.81) - clamp(Math.atan(v*T.fix*(p.psi+RIDER_H*p.leanVel/Math.max(v,6))/9.81),-T.back,T.back)*hands_off);   // kierunek „po wyprostowaniu”, żeby nie bujało
  const range=lerp(T.manual, lerp(T.range[0],T.range[1],smooth((p.v-30)/45)), aid);
  const goal=clamp(neutral+hip*range-p.eps, -LEAN_MAX, LEAN_MAX)*clamp((p.v-2)/8,0,1)*(1-.18*brk);
  // kierowca chce takiego przyspieszenia przechyłu; osiąga je WYŁĄCZNIE kierownicą
  const wn=lerp(T.wn[0],T.wn[1],smooth((p.v-10)/55))/Math.sqrt(cfg.weight);
  const roll=T.roll*lerp(1,T.rollFast,quickness);                        // im szybciej, tym ciężej przełożyć (żyroskopy kół)
  const rateCmd=clamp(wn/1.7*(goal-p.lean), -roll, roll);             // ograniczamy tempo przechylania, nie tłumienie
  const wish=clamp(1.7*wn*(rateCmd-p.leanVel), -30, 30);
  const moving=smooth((p.v-3)/6), k_h=9.81/RIDER_H, gl2=9.81*WB/(v*v);
  // ręce: kąt potrzebny, żeby równowaga (wejście: w przeciwną stronę, łuk: prawie prosto, wyjście: w głąb zakrętu)
  const hands=clamp(gl2*(Math.sin(p.lean+p.eps)/Math.cos(p.lean)-wish/(k_h*Math.cos(p.lean))), -.5, .5);
  p.delta+=(lerp(p.steer*.5, hands, moving)-p.delta)*ease(16,dt);       // kierownica ma swoją bezwładność
  // odwrócone wahadło: przednie koło ucieka spod środka ciężkości i to przewraca motocykl
  const fall=k_h*(Math.sin(p.lean+p.eps)-p.delta*Math.cos(p.lean)/gl2);   // grawitacja ciągnie środek ciężkości, koła go łapią
  const acc=lerp(wish, clamp(fall,-32,32), smooth((p.v-7)/7));          // przy chodzonym tempie kierowca balansuje
  p.leanVel+=acc*dt; p.lean+=p.leanVel*dt;
  if (Math.abs(p.lean)>LEAN_MAX){ p.lean=Math.sign(p.lean)*LEAN_MAX; p.leanVel=0; }
  // faza skrętu (do podglądu)
  const push=p.delta-gl2*Math.tan(p.lean+p.eps);                             // ile kierownica odbiega od spokojnej jazdy
  const big=Math.abs(push)>gl2*.07 && moving>.9, rising=p.lean*p.leanVel>0 || Math.abs(p.lean)<.06;
  p.phase=big ? (rising?1:3) : Math.abs(p.lean)>.08 ? 2 : 0;
  p.trace.push(p.delta); if (p.trace.length>360) p.trace.shift();
  // kierowca jako osobna bryła: wzrok idzie pierwszy, biodra za nim, motocykl toczy się pod kaskiem, głowa dogania
  spring(p,'hr', p.lean*T.hr[0], T.hrW, T.hr[1], dt);                    // na autostradzie głowa nie buja się po skręcie
  p.hv=p.hang*T.hang;                                                 // ile zwieszenia widać w kamerze i na motocyklu
  spring(p,'hx', p.hv*.66+p.lean*.14, 5.2, 1, dt);
  // kierunek jazdy wynika z obu kół: kąt przodu i rozstaw osi
  const yawRate=p.v*Math.tan(p.delta)/WB;
  p.psi=clamp(p.psi+(yawRate - p.v*Math.cos(p.psi)*kp)*dt, -1.2, 1.2);
  p.psi-=p.psi*aid*1.8*(1-smooth((p.v-6)/10))*hands_off*dt;          // przy toczeniu się kierowca sam prostuje
  p.vx=p.v*Math.sin(p.psi);
  // nacisk rąk: >0 pcha prawa (koło ucieka w lewo -> motocykl kładzie się w prawo), <0 pcha lewa, 0 w ustalonym łuku
  p.push=lerp(p.push, clamp(-push/(gl2*.3), -1, 1)*moving, ease(14,dt));
  p.bar=lerp(p.bar, clamp(-p.push*.4*moving + p.delta*6*(1-moving*.8), -.6,.6), ease(14,dt));      // kierownica na ekranie idzie za naciskiem (lekko przerysowane)
  for (const q of sparks){ q.t-=dt; q.vy-=12*dt; q.s+=q.vs*dt; q.x+=q.vx*dt; q.y+=q.vy*dt; if (q.y<.03){ q.y=.03; q.vy*=-.4; } }
  sparks=sparks.filter(q=>q.t>0);
}
/* koło i stoppie: kąt uniesienia (rad). Gaz/hamulec napędza, ciężar ściąga; im bliżej punktu równowagi, tym słabiej. */
const WH_MAX=1.15, SP_MAX=.64;
function stunts(p,dt,gas,brk,hard){
  const lift=!!keys.lift, fwd=p.gear<=2 && !p.ign;
  if (lift && gas>.5 && brk<.1 && p.wh===0 && p.sp===0 && p.v>3){
    if (fwd){ p.wh=.02; p.whv=.85; p.suspVel+=.2; }
    else if (!p.liftHint){ popup('KOŁO TYLKO NA 1–2 BIEGU','','#ffd23f'); p.liftHint=true; }
  }
  if (!lift) p.liftHint=false;
  if (p.wh>0){
    const grav=2.6*(1-p.wh/1.08), drive=gas*(lift?3*(fwd?1:.3):clamp(grav*.82,0,1.6)), fall=grav + 7*brk + (hard?7:0);   // sam gaz trzyma i powoli opuszcza, Shift podrywa
    p.whv=(p.whv+(drive-fall)*dt)*Math.exp(-(!lift && p.whv>0 ? 5.5 : 1.4)*dt); p.wh+=p.whv*dt;
    if (p.wh>WH_MAX) return 'Przewrotka na plecy.';
    if (p.wh<=0){ const k=Math.min(1,-p.whv/2); p.suspVel-=.45*k; shake=Math.max(shake,.35*k); if (k>.25){ sound.thump(.25*k); buzz(40); } p.wh=p.whv=0; }
  }
  if (lift && brk>.5 && p.sp===0 && p.wh===0 && p.v>6 && p.v<31){ p.sp=.02; p.spv=.75; }
  if (p.sp>0){
    const drive=(lift?brk:0)*2.5*clamp(p.v/8,0,1), fall=2.4*(1-p.sp/.56);
    p.spv=(p.spv+(drive-fall)*dt)*Math.exp(-1.9*dt); p.sp+=p.spv*dt;
    if (p.sp>SP_MAX) return 'Przelot przez kierownicę.';
    if (p.sp<=0){ const k=Math.min(1,-p.spv/2); p.suspVel+=.3*k; if (k>.3) sound.thump(.2*k); p.sp=p.spv=0; }
  }
}
function update(dt){
  const p=player, kmh=p.v*3.6;
  const gas=p.fuel>0 ? Math.max(keys.gas?1:0, gpad.gas) : 0;          // 0..1
  const brk=Math.max(keys.brake?1:0, gpad.brake), hard=keys.space, braking=brk>.1||hard;
  p.gasAmt=gas; p.brkAmt=brk;
  const hs=smooth((kmh-80)/120);                 // 0 = miasto (do 80), 1 = autostrada (od 200)
  extend(p.s+FAR+700);
  // bieg i obroty
  p.shift=Math.max(0,p.shift-dt);
  p.ign=Math.max(0,p.ign-dt);                                    // trwa odpalanie
  p.revving=!p.ign && gas>.05 && braking && p.v<2;   // przegazówka na postoju
  const rpmNow=()=>p.ign?1400 : p.revving?16500 : Math.max(p.v<8?lerp(1400,7000,gas):1400, p.v*3.6/GEARS[p.gear]*RED_RPM);
  const up=p.wh>.03||p.sp>.03;                                  // w powietrzu automat nie zmienia biegu
  if (!cfg.manual && !up && rpmNow()>15900 && p.gear<6 && !p.revving){ p.gear++; p.shift=.11; }
  else if (!cfg.manual && !up && p.gear>1 && p.v*3.6/GEARS[p.gear-1]*RED_RPM < (braking?13500:9500)){ p.gear--; p.shift=.05; p.suspVel-=.05*(1-hs); sound.blipAt=sound.ctx?sound.ctx.currentTime:0; }
  const want=Math.min(RED_RPM,rpmNow()), slow=p.v<8;           // bez obciążenia wał kręci się z bezwładnością
  p.rpm=lerp(p.rpm, want, ease(slow?(want>p.rpm?6:3.2):18, dt));
  if (p.rpm>16150) p.rpm=16150+260*Math.abs(Math.sin(time*47));  // odcięcie zapłonu
  // gaz, hamulce, opór powietrza, hamowanie silnikiem
  const before=p.v;
  const torque = .62 + .38*smooth((p.rpm-5000)/7000);
  let a = -(.00042*p.v*p.v) - .35;
  if (p.ign||p.revving) a = -.35;
  else if (gas>.05 && !p.shift){
    let pull=Math.min(13, [0,11,9.2,7.4,6,4.8,3.9][p.gear]*POWER*POWER)*torque;      // dłuższe biegi × więcej mocy
    if (cfg.manual){                                     // ręczne biegi: odcięcie na biegu i „muł” z wysokiego biegu
      if (p.v*3.6 >= GEARS[p.gear]*.985) pull=0;
      else if (p.gear>2) pull*=clamp(.25+p.v*3.6/GEARS[p.gear]*1.6,.25,1);
    }
    if (up && p.v*3.6>=GEARS[p.gear]) pull=0;
    a += pull*gas;
  }
  else if (gas<=.05) a -= (.9 + p.rpm/6500)*ENGINE_BRAKE[p.gear];
  a -= 9*brk;
  if (hard) a -= 13;
  // hamowanie ciałem: z dużej prędkości kierowca po chwili prostuje się i łapie powietrze klatką
  p.airT = (brk>.3||hard) && p.v>33 ? p.airT+dt : 0;
  p.air=lerp(p.air, smooth((p.airT-.45)/.7)*smooth((p.v-33)/22), ease(p.airT?5:3,dt));
  a -= .00075*p.v*p.v*p.air;
  p.v=clamp(p.v+a*dt, 0, 82*POWER);
  p.accel=lerp(p.accel,(p.v-before)/dt, ease(9,dt));
  // zawieszenie: nurkowanie przodu i przysiad tyłu, mocniej przy małej prędkości
  spring(p,'susp', clamp(p.accel*lerp(.0058,.0028,hs),-.06,.04) - Math.abs(p.lean)*.022*clamp(p.v/25,0,1), 12, .42, dt);
  spring(p,'pitch', clamp(p.accel*.0024,-.026,.016), 8, .8, dt);            // głowa kierowcy
  // skręt: kierownik najpierw napiera na kierownicę, potem masa się przewala; im szybciej, tym ciężej (żyroskopy)
  const input=clamp((keys.right?1:0)-(keys.left?1:0) + gpad.steer + tilt.steer, -1, 1);
  p.steer+=(input*(1-.7*clamp(p.wh/.15,0,1)-.4*clamp(p.sp/.15,0,1))-p.steer)*ease(10,dt);     // na jednym kole słabo skręca
  bikePhysics(p,input*(1-.7*clamp(p.wh/.15,0,1)),dt,brk);
  const k=curv(p.s);
  const fail=stunts(p,dt,gas,brk,hard); if (fail) return crash(fail);
  p.vis=p.lean;
  spring(p,'head', p.vis, 7.5, .74, dt);         // głowa dogania motocykl
  // za szybę chowa się od ok. 200 km/h; przy hamowaniu głowa idzie w górę, a po chwili tułów jeszcze wyżej
  const fast=smooth((kmh-195)/22);
  const tuckT=braking ? -.35*clamp(p.v/25,0,1) - .9*p.air : p.wh>.05 ? 0 : fast*(gas>.3 ? 1.02 : .85);
  spring(p,'tuck', tuckT, 4.2, .85, dt);
  // wzrok: w zakręt, przy zmianie pasa zerka w tę stronę, na postoju lekko się rozgląda
  const idleLook=p.v<1 ? Math.sin(time*.55)*Math.sin(time*.23)*.07 : 0;
  spring(p,'look', input*TUNE.peek*clamp(p.v/15,0,1) + p.hv*.06 + curv(p.s+10+p.v*.45)*(9+p.v*.4)*.6 + idleLook, 8.5, .72, dt);
  // podmuchy od ciężarówek i lekkie myszkowanie
  let gust=0, air=0;
  for (const c of cars){
    if (c.type!=='truck' && c.type!=='van') continue;
    const ds=c.s-p.s, dx=c.x-p.x, near=clamp(1-Math.abs(ds)/(c.m.len/2+9),0,1)*clamp(1-(Math.abs(dx)-1.5)/3,0,1);
    if (near>0){ const f=near*(c.type==='truck'?1:.45)*Math.pow(p.v/70,2); gust-=Math.sign(dx)*f*1.5; air=Math.max(air,f); }
  }
  p.buffet=lerp(p.buffet,air,ease(10,dt));
  const wander=hs*(Math.sin(time*2.3)*Math.sin(time*3.7+1))*.22;
  p.x+=(p.vx + gust + wander + p.buffet*Math.sin(time*23)*.5)*dt;
  const from=p.s, move=p.v*dt;
  p.s+=move; stats.dist+=move; stats.max=Math.max(stats.max,p.v*3.6);
  // nawierzchnia: tarki przed robotami, pobocze, odblaski na liniach
  let rough=0;
  for (let i=1;i<sections.length;i++){
    const z=sections[i]; if (z.n>=sections[i-1].n) continue;
    for (const back of [150,95]){ const d=p.s-(z.s-back); if (d>0 && d<6.5) rough=1; }
  }
  if (Math.abs(p.x)>halfAt(p.s)-.55) rough=Math.max(rough,.8);
  const n0=sections[secAt(p.s)].n, lx=(p.x+n0*LANE/2)/LANE;
  if (Math.abs(lx-Math.round(lx))*LANE<.12 && (p.s%12)>7.7 && (p.s%12)<8.3) rough=Math.max(rough,.55);
  p.rough=Math.max(rough, p.rough-dt*7);

  traffic(dt);
  if (chase && updateChase(dt)) return busted();
  speedFeel(dt, p.s-move);

  // paliwo: ok. 9 km na baku przy spokojnej jeździe, mniej przy wysokich obrotach
  if (p.fuel>0 && !p.ign && !TEST) p.fuel=Math.max(0, p.fuel - dt*(.06 + gas*(p.rpm/RED_RPM)**2*.9));
  const st=stationAt(p.s);
  p.refuel = p.v<2 && Math.abs(st-p.s)<24 && p.x>halfAt(p.s)-LANE*1.35 && p.fuel<100;
  if (p.refuel) p.fuel=Math.min(100,p.fuel+dt*28);
  if (p.fuel<=0 && p.v<.5 && !p.refuel) return outOfFuel();

  // barierki
  const h=halfAt(p.s);
  if (Math.abs(p.x)>h-.35){
    const side=Math.sign(p.x);
    if (p.vx*side>4.2 && p.v>24) return crash('Uderzenie w barierkę.');
    p.x=side*(h-.35); p.lean*=.6; if (p.psi*side>0) p.psi*=-.25; p.v*=1-dt*.5; shake=.35; breakCombo();
  }
  // pachołki
  for (let i=1;i<sections.length;i++){
    const z=sections[i]; if (z.n>=sections[i-1].n) continue;
    for (let s=z.s-6;s<=z.s+96;s+=6){
      if (Math.abs(s-p.s)>Math.max(.7,move)) continue;
      for (const side of [-1,1]){
        const key=s+':'+side;
        if (!stats.cones[key] && Math.abs(p.x-side*(halfAt(s)-.45))<.5){ stats.cones[key]=1; p.v*=.85; shake=.6; breakCombo(); popup('PACHOŁEK!',-200,'#ff8a1f'); stats.score=Math.max(0,stats.score-200); buzz(80); }
      }
    }
  }
  // auta: kolizje, close call, lane split. Osobne pola: motocykl (nisko) i kierowca (wyżej, przesunięty z przechyłem)
  const riderX=p.x+Math.sin(p.vis)*.72;
  for (const c of cars){
    if (c.chase) continue;
    const ds=c.s-p.s, dx=c.x-p.x;
    const tall=c.type==='truck'||c.type==='van';
    const body=Math.abs(dx)-c.m.w/2-.27, rider=Math.abs(c.x-riderX)-(c.m.w/2-(tall?0:.2))-.27;
    if (Math.abs(ds)<c.m.len/2+.85 && body<0) return crash(c.type==='truck'?'Zderzenie z ciężarówką.':'Zderzenie z autem.',dx);
    if (Math.abs(ds)<c.m.len/2+.2 && rider<0) return crash(c.type==='truck'?'Kask zahaczył o ciężarówkę.':'Bark zahaczył o auto.',dx);
    const gap=Math.min(body,rider);
    if (!c.passed && ds<0){
      c.passed=true;
      const rel=(p.v-c.v)*3.6;
      if (c.type==='police' && !chase && p.v*3.6>130) startChase(c);
      if (gap<1.35 && rel>8){
        const close=clamp(1-gap/1.35,0,1);
        const other=cars.find(o=>o!==c && Math.abs(o.s-p.s)<o.m.len/2+5 && (o.x-p.x)*dx<0 && Math.abs(o.x-p.x)-o.m.w/2-.3<1.6);
        mult.heat=Math.min(4,mult.heat+.5+close*(other?1.3:.8));
        mult.combo++; mult.comboT=4.5;
        const pts=Math.round((60+240*close*close+(other?250:0))*mult.total);
        stats.score+=pts;
        if (c.type==='police' && !c.chase){ stats.score+=500; popup('RADIOWÓZ WYPRZEDZONY',500,'#5ea8ff'); }
        if (other){ stats.split++; popup('LANE SPLIT',pts,'#ff2f43'); }
        else { stats.near++; popup(gap<.4?'O WŁOS!':'CLOSE CALL',pts,gap<.4?'#ffd23f':'#eef0f8'); }
        sound.whoosh(dx<0?-1:1, close);
        p.punchVel += (dx<0?1:-1)*(c.type==='truck'?1.5:c.type==='van'?1:.55)*close*clamp(p.v/45,.2,1.2);
        if (gap<.4) buzz(35);
        if (gap<.45 && c.nerve>.6 && !c.hornT){ c.hornT=6; sound.horn(c, p); }
      }
    } else if (ds>2) c.passed=false;
  }
  // mnożnik
  mult.comboT=Math.max(0,mult.comboT-dt); if (!mult.comboT) mult.combo=0;
  mult.heat=Math.max(0,mult.heat-dt*(mult.comboT?.18:.8));
  const n=lanesAt(p.s), slot=Math.round((p.x+n*LANE/2)/(LANE/2));  // parzyste: linia, nieparzyste: środek pasa
  const off=Math.abs((p.x+n*LANE/2)-slot*LANE/2);
  if (mult.lastSlot!==null && slot!==mult.lastSlot && slot%2===0) mult.cross.push(time);
  mult.lastSlot=slot; mult.cross=mult.cross.filter(t=>time-t<4);
  const steady=off<.55 && Math.abs(p.vx)<2.2;
  if (mult.line!==slot){ mult.line=slot; mult.hold=Math.max(0,mult.hold-1.2); }
  if (steady && p.v>22) mult.hold+=dt; else mult.hold=Math.max(0,mult.hold-dt*2);
  const chaos=mult.cross.length>=3;
  if (chaos) mult.hold=0;
  mult.style = chaos ? .7 : 1+clamp((mult.hold-1)/6,0,1)*(slot%2===0?1:.5);
  mult.label = chaos ? 'CHAOTYCZNY SLALOM' : mult.hold>1 ? (slot%2===0?'JAZDA MIĘDZY PASAMI':'TRZYMASZ PAS') : 'BRAK BONUSU ZA LINIĘ';
  mult.speed = 1+Math.max(0,p.v*3.6-80)/70;
  mult.close = 1+mult.heat*.5;
  mult.total = mult.speed*mult.close*mult.style;
  if (p.v*3.6>50) stats.score+=move*mult.total*.35;
}

/* ---------- dźwięk (Web Audio): silnik syntezowany w kodzie, wiatr i efekty ---------- */
// Numer wersji: podbijać przy KAŻDEJ zmianie (tu, w <title>, na ekranie startowym i w index.html).
const VERSION='0.59';
const AUDIO_FILES = ['start','idle','on_low','on_mid','on_high','off_low','off_mid','off_high','limit'];
/* Rzędowa czwórka: dwa zapłony na obrót. Każdy dźwięk to harmoniczne obrotów wału
   + szum spalania w rytm zapłonów + rezonanse wydechu. Zero nagrań. */
function makeEngine(sr){
  let seed=7; const rand=()=>(seed=(seed*16807)%2147483647)/2147483647*2-1;
  const TON=.68;                                   // wysokość dźwięku (mniej = niżej)
  //       rzędy 2,4,6… to zapłony; połówki i nieparzyste dają warkot
  const ORD=[.5,1,2,3,4,5,6,8,10,12,1.5,2.5,3.5,4.5];
  const reson=(x,freq,q,loop)=>{                    // filtr pasmowy (rezonans rury)
    const w=2*Math.PI*freq/sr, al=Math.sin(w)/(2*q), a0=1+al, b0=al/a0, a1=-2*Math.cos(w)/a0, a2=(1-al)/a0;
    const y=new Float32Array(x.length); let x1=0,x2=0,y1=0,y2=0;
    for (let pass=loop?0:1;pass<2;pass++) for (let i=0;i<x.length;i++){
      const v=b0*(x[i]-x2)-a1*y1-a2*y2; x2=x1; x1=x[i]; y2=y1; y1=v; y[i]=v; }
    return y;
  };
  const finish=(dry,level,loop)=>{                  // rezonanse, lekkie przesterowanie, stała głośność
    const r1=reson(dry,95,2,loop), r2=reson(dry,310,2.5,loop), r3=reson(dry,850,3,loop);
    const y=new Float32Array(dry.length); let e=0;
    for (let i=0;i<y.length;i++){ y[i]=dry[i]*.5+r1[i]*1.5+r2[i]*1.05+r3[i]*.45; e+=y[i]*y[i]; }
    const k=1/(Math.sqrt(e/y.length)+1e-6);
    for (let i=0;i<y.length;i++) y[i]=Math.tanh(y[i]*k*1.5+.18)*level-level*.178;
    return y;
  };
  // jedna próbka silnika dla fazy wału rev (w obrotach)
  const voice=(rev,amps,noise,rough)=>{
    let v=0; for (let k=0;k<ORD.length;k++) if (amps[k]) v+=amps[k]*Math.sin(2*Math.PI*ORD[k]*rev+k*k*1.7);
    const fire=(rev*2)%1, cyl=[1,.82,1.1,.9][Math.floor(rev*2)%4];
    const pulse=Math.exp(-fire*7);
    return v*(1+rough*(cyl-1)*3)*(.78+.44*pulse) + rand()*noise*pulse + (pulse-.14)*rough*2.2*cyl;
  };
  const loop=(rpm,amps,noise,rough)=>{              // całkowita liczba cykli = pętla bez szwu
    const f=rpm*TON, cycles=Math.round(2*f/120), n=Math.round(cycles*120/f*sr), x=new Float32Array(n);
    const wob=Array.from({length:cycles},()=>rand());   // drobna nierówność z cyklu na cykl
    for (let i=0;i<n;i++){
      const c=i/n*cycles, j=Math.floor(c), m=wob[j]+(wob[(j+1)%cycles]-wob[j])*(c-j);
      x[i]=voice(c*2,amps,noise,rough)*(1+m*(.04+rough*.1));
    }
    return finish(x,.5,true);
  };
  const ON=[.22,.4,1,.3,.46,.14,.2,.09,.04,.02,.42,.34,.22,.12], OFF=[.24,.38,.75,.2,.18,.07,.05,.02,0,0,.34,.22,.1,.04];
  const out={
    idle:loop(1400,[.3,.55,.8,.35,.3,.16,.1,.05,.02,0,.5,.35,.2,.1],.9,.6),
    on_low:loop(4500,ON,.6,.3), on_mid:loop(8100,ON,.48,.2), on_high:loop(12900,ON,.4,.14),
    off_low:loop(4500,OFF,.8,.36), off_mid:loop(8100,OFF,.65,.25), off_high:loop(12900,OFF,.5,.18),
  };
  // odcięcie: zapłon przerywany ok. 22 razy na sekundę
  const lim=loop(16500,ON,.5,.05), per=lim.length/44;
  for (let i=0;i<lim.length;i++){ const u=(i%per)/per; lim[i]*=u<.58?1.15:.25+.5*Math.abs(rand())*(u<.7); }
  out.limit=lim;
  // rozrusznik, potem silnik łapie, podbija obroty i opada na wolne
  const n=Math.round(sr*2.3), st=new Float32Array(n), en=new Float32Array(n); let rev=0, ph=0;
  for (let i=0;i<n;i++){
    const t=i/sr;
    if (t<.95){
      const comp=.65+.35*Math.sin(2*Math.PI*9*t); ph+=(190+70*comp)/sr;
      st[i]=(Math.sin(2*Math.PI*ph)*.5+Math.sin(4*Math.PI*ph)*.3+rand()*.25)*comp*Math.min(1,t*30)*Math.min(1,(.95-t)*20)*.22;
    }
    if (t>.8){
      const u=t-.8, rpm=u<.3 ? 900+u/.3*3900 : 1400+3400*Math.exp(-(u-.3)*3.2);
      rev+=rpm*TON/60/sr;
      en[i]=voice(rev,ON,.6,.25)*Math.min(1,u*12)*Math.min(1,(2.3-t)*3);
    }
  }
  const e=finish(en,.5,false); for (let i=0;i<n;i++) e[i]+=st[i];
  out.start=e;
  return out;
}
const BANDS = [['idle',1400],['low',4500],['mid',8100],['high',12900]];   // nazwa pętli, obroty przy odtwarzaniu 1:1
const sound={
  ctx:null, muted:false, load:0, layers:null, buffers:{}, readyAt:0, blipAt:-9,
  init(ctx){
    if (this.ctx){ this.ctx.resume(); return this.loaded; }
    const AC=window.AudioContext||window.webkitAudioContext; if (!AC && !ctx) return;
    const c=this.ctx=ctx||new AC();
    this.master=c.createGain(); this.master.gain.value=this.muted?0:.7; this.master.connect(c.destination);
    this.filter=c.createBiquadFilter(); this.filter.type='lowpass'; this.filter.Q.value=.8;
    this.body=c.createBiquadFilter(); this.body.type='peaking'; this.body.frequency.value=900; this.body.Q.value=.9;
    this.eng=c.createGain(); this.eng.gain.value=0;
    this.tone=c.createBiquadFilter(); this.tone.type='lowshelf'; this.tone.frequency.value=180;
    this.shaper=c.createWaveShaper(); { const k=new Float32Array(1024); for (let i=0;i<1024;i++){ const x=i/511.5-1; k[i]=Math.tanh(x*4)/Math.tanh(4); } this.shaper.curve=k; }
    this.raspF=c.createBiquadFilter(); this.raspF.type='bandpass'; this.raspF.frequency.value=1400; this.raspF.Q.value=.7; this.rasp=c.createGain(); this.rasp.gain.value=0;
    this.filter.connect(this.body); this.body.connect(this.tone); this.tone.connect(this.eng); this.eng.connect(this.master);
    this.body.connect(this.shaper); this.shaper.connect(this.raspF); this.raspF.connect(this.rasp); this.rasp.connect(this.eng);
    this.fx=c.createGain(); this.fx.gain.value=1; this.fx.connect(this.master);
    const buf=c.createBuffer(1,c.sampleRate*2,c.sampleRate), d=buf.getChannelData(0);
    for (let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    this.noise=buf;
    const n=c.createBufferSource(); n.buffer=buf; n.loop=true;
    this.windF=c.createBiquadFilter(); this.windF.type='bandpass'; this.windF.Q.value=.6;
    this.wind=c.createGain(); this.wind.gain.value=0;
    n.connect(this.windF); this.windF.connect(this.wind); this.wind.connect(this.master); n.start();
    this.loaded=Promise.resolve().then(()=>{
      const made=makeEngine(c.sampleRate);
      for (const name of AUDIO_FILES){ const b=c.createBuffer(1,made[name].length,c.sampleRate); b.getChannelData(0).set(made[name]); this.buffers[name]=b; }
      this.layers={};
      for (const name of AUDIO_FILES.slice(1)){
        if (!this.buffers[name]) continue;
        const src=c.createBufferSource(), gn=c.createGain(); src.buffer=this.buffers[name]; src.loop=true; gn.gain.value=0;
        src.connect(gn); gn.connect(this.filter); src.start(); this.layers[name]={src,gn};
      }
    });
    return this.loaded;
  },
  ignition(){                                   // rozrusznik i odpalenie
    if (!this.ctx) return;
    const c=this.ctx;
    const play=()=>{
      if (!this.buffers.start) return;
      if (this.startSrc) try{ this.startSrc.stop(); }catch(e){}
      const s=c.createBufferSource(), gn=c.createGain(); s.buffer=this.buffers.start; gn.gain.value=.9; s.connect(gn); gn.connect(this.master); s.start(); this.startSrc=s;
    };
    this.readyAt=c.currentTime+1.25;
    if (this.buffers.start) play(); else this.loaded.then(play);
  },
  update(on){
    if (!this.ctx) return;
    const t=this.ctx.currentTime, p=player;
    this.windF.frequency.setTargetAtTime((350+p.v*16)*(1-.35*clamp(p.tuck,0,1)),t,.12);
    const tuck=clamp(p.tuck,0,1), wn=Math.pow(p.v/82,2.1)*(1-.5*tuck)*(1+.7*p.air);    // za szybą ciszej, ciałem w wiatr głośniej
    this.wind.gain.setTargetAtTime(on?wn*.9*(1+p.wbx*.25):0,t,.06);
    if (!this.rainG){
      const n=this.ctx.createBufferSource(), hp=this.ctx.createBiquadFilter(), gn=this.ctx.createGain();
      n.buffer=this.noise; n.loop=true; hp.type='highpass'; hp.frequency.value=3200; gn.gain.value=0;
      n.connect(hp); hp.connect(gn); gn.connect(this.master); n.start(0,Math.random()); this.rainG=gn;
    }
    this.rainG.gain.setTargetAtTime(on && !tunnelAt(p.s)?cfg.rain*(.05+p.v/82*.06):0,t,.2);
    if (!this.scrapeG){                                // ślizg kolana po asfalcie
      const n=this.ctx.createBufferSource(), bp=this.ctx.createBiquadFilter(), gn=this.ctx.createGain();
      n.buffer=this.noise; n.loop=true; bp.type='bandpass'; bp.frequency.value=1500; bp.Q.value=1.4; gn.gain.value=0;
      n.connect(bp); bp.connect(gn); gn.connect(this.master); n.start(0,Math.random()); this.scrapeG=gn;
    }
    if (!this.echo){                                   // echo silnika w tunelu
      const d=this.ctx.createDelay(.3), fb=this.ctx.createGain(), wet=this.ctx.createGain();
      d.delayTime.value=.085; fb.gain.value=.5; wet.gain.value=0;
      this.eng.connect(d); this.fx.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(this.master); this.echo=wet;
    }
    this.echo.gain.setTargetAtTime(tunnelAt(p.s)?.75:0,t,.15);
    if (!this.layers) return;
    const running=on && t>=this.readyAt;
    const rpm=clamp(p.rpm,1200,16600), load=p.gasAmt>.05 && !p.shift && !(p.brkAmt>.1) || p.revving;
    const lim=smooth((rpm-15700)/450);
    // dwie sąsiednie pętle przenikają się zależnie od obrotów
    const w={}; BANDS.forEach(b=>w[b[0]]=0);
    let i=0; while (i<BANDS.length-2 && rpm>BANDS[i+1][1]) i++;
    const x=clamp(Math.log(rpm/BANDS[i][1])/Math.log(BANDS[i+1][1]/BANDS[i][1]),0,1);
    w[BANDS[i][0]]=Math.cos(x*Math.PI/2); w[BANDS[i+1][0]]=Math.sin(x*Math.PI/2);
    this.load+=((load?1:0)-this.load)*.18;               // płynne przejście gaz <-> odpuszczenie
    const on1=Math.sin(this.load*Math.PI/2), off1=Math.cos(this.load*Math.PI/2);
    for (const [band,ref] of BANDS){
      const names = band==='idle' ? [['idle',1]] : [['on_'+band,on1],['off_'+band,off1]];
      for (const [name,g1] of names){
        const l=this.layers[name]; if (!l) continue;
        l.gn.gain.setTargetAtTime(w[band]*g1*(1-lim*.8),t,.03);
        l.src.playbackRate.setTargetAtTime(clamp(rpm/ref,.65,1.6),t,.025);
      }
    }
    if (this.layers.limit){
      this.layers.limit.gn.gain.setTargetAtTime(lim,t,.02);
      this.layers.limit.src.playbackRate.setTargetAtTime(1,t,.02);
    }
    // gaz: głośniej i jaśniej; zamknięta przepustnica: ciszej i głucho; zmiana biegu: krótka przerwa
    let vol=(load?.85:.5)*(.6+.4*rpm/RED_RPM);
    if (p.shift) vol*=.35;
    if (t-this.blipAt<.14) vol*=1.35;
    vol*=1-.38*smooth((p.v-35)/45)*(1-.5*clamp(p.tuck,0,1));      // wiatr przykrywa silnik
    const ex=cfg.exhaust|0, EX=[{vol:.85,cut:.72,low:0,rasp:0},{vol:1,cut:1,low:3,rasp:.12},{vol:1.18,cut:1.25,low:6,rasp:.26}][ex];
    this.eng.gain.setTargetAtTime(running?vol*EX.vol:0,t,running?(p.shift?.012:.05):.04);
    this.filter.frequency.setTargetAtTime((load?2200+rpm*.32:800+rpm*.15)*EX.cut,t,.06);
    this.body.gain.setTargetAtTime(load?5:0,t,.08);
    this.tone.gain.setTargetAtTime(EX.low,t,.1);
    this.rasp.gain.setTargetAtTime(running?EX.rasp*(load?1:.4)*(.4+.6*rpm/RED_RPM):0,t,.05);
    // strzały przy zmianie biegu w górę i burble po puszczeniu gazu
    const POP=[.25,.65,1][ex]*cfg.pops;
    if (running && this.lastGear && p.gear>this.lastGear && this.lastRpm>11000 && Math.random()<POP*.45) this.pop(1+(Math.random()<POP*.5), .55+.35*ex/2);
    if (running && this.wasLoad && !load && !p.shift && rpm>6500 && POP>0) this.burbleUntil=t+(.45+.9*POP)*(rpm/RED_RPM+.3);
    if (running && !load && t<(this.burbleUntil||0) && t>(this.nextCrackle||0)){
      const left=(this.burbleUntil-t);
      this.crackle(clamp(left,.15,1)*(.16+.2*ex/2)*(.5+POP*.6));
      this.nextCrackle=t+rnd(.03,.13)*(1.3-POP*.5);
    }
    if (load) this.burbleUntil=0;
    this.wasLoad=load; this.lastGear=p.gear; this.lastRpm=rpm;
  },
  pop(n,v){                                     // strzał: krótki huk z niskim „tąpnięciem”
    const c=this.ctx;
    for (let k=0;k<n;k++){ const t=c.currentTime+.035+k*rnd(.05,.09);
      const s=c.createBufferSource(), f=c.createBiquadFilter(), gn=c.createGain(); s.buffer=this.noise;
      f.type='lowpass'; f.frequency.setValueAtTime(2600,t); f.frequency.exponentialRampToValueAtTime(260,t+.07);
      gn.gain.setValueAtTime(.0001,t); gn.gain.exponentialRampToValueAtTime(v,t+.004); gn.gain.exponentialRampToValueAtTime(.0001,t+.09);
      s.connect(f); f.connect(gn); gn.connect(this.fx); s.start(t,Math.random()); s.stop(t+.1);
      const o=c.createOscillator(), og=c.createGain(); o.frequency.setValueAtTime(95,t); o.frequency.exponentialRampToValueAtTime(40,t+.08);
      og.gain.setValueAtTime(v*.9,t); og.gain.exponentialRampToValueAtTime(.0001,t+.1); o.connect(og); og.connect(this.fx); o.start(t); o.stop(t+.11);
    }
  },
  crackle(v){                                   // trzask z wydechu przy zamkniętym gazie
    const c=this.ctx, t=c.currentTime, d=rnd(.012,.035), s=c.createBufferSource(), f=c.createBiquadFilter(), gn=c.createGain(); s.buffer=this.noise;
    f.type='bandpass'; f.frequency.value=rnd(500,1700); f.Q.value=.9;
    gn.gain.setValueAtTime(.0001,t); gn.gain.exponentialRampToValueAtTime(Math.max(.002,v),t+.003); gn.gain.exponentialRampToValueAtTime(.0001,t+d);
    s.connect(f); f.connect(gn); gn.connect(this.fx); s.start(t,Math.random()); s.stop(t+d+.01);
  },
  jingle(v){
    if (!this.ctx || v<.008) return;
    const c=this.ctx, t=c.currentTime;
    for (const hz of [rnd(3900,4600), rnd(5600,6900)]){
      const o=c.createOscillator(), gn=c.createGain(); o.frequency.value=hz;
      gn.gain.setValueAtTime(v,t); gn.gain.exponentialRampToValueAtTime(.001,t+.09); o.connect(gn); gn.connect(this.master); o.start(t); o.stop(t+.1);
    }
  },
  thump(v){ this.burst(.09,210,60,Math.max(.01,v),0,'lowpass'); },
  swish(side,v,dur){ if (v>.02) this.burst(dur,2600,700,v,side*.85,'bandpass'); },
  burst(dur,from,to,vol,pan,type){
    if (!this.ctx) return;
    const c=this.ctx,t=c.currentTime,n=c.createBufferSource(),f=c.createBiquadFilter(),gn=c.createGain();
    n.buffer=this.noise; f.type=type; f.frequency.setValueAtTime(from,t); f.frequency.exponentialRampToValueAtTime(to,t+dur);
    gn.gain.setValueAtTime(.001,t); gn.gain.exponentialRampToValueAtTime(vol,t+dur*.2); gn.gain.exponentialRampToValueAtTime(.001,t+dur);
    n.connect(f); f.connect(gn);
    if (c.createStereoPanner){ const s=c.createStereoPanner(); s.pan.value=pan; gn.connect(s); s.connect(this.master); } else gn.connect(this.master);
    n.start(t); n.stop(t+dur);
  },
  // cztery „głosy” dla najbliższych aut: silnik, opony, efekt Dopplera
  voices:null,
  traffic(on){
    if (!this.ctx || !this.layers) return;
    const c=this.ctx, t=c.currentTime, p=player;
    if (!this.voices) this.voices=[0,1,2,3].map(()=>{
      const eng=c.createBufferSource(), tyre=c.createBufferSource(), ef=c.createBiquadFilter(), tf=c.createBiquadFilter(), tg=c.createGain(), gn=c.createGain();
      eng.buffer=this.buffers.off_low; eng.loop=true; tyre.buffer=this.noise; tyre.loop=true;
      ef.type='lowpass'; tf.type='bandpass'; tf.Q.value=.7; gn.gain.value=0;
      eng.connect(ef); ef.connect(gn); tyre.connect(tf); tf.connect(tg); tg.connect(gn);
      const pan=c.createStereoPanner?c.createStereoPanner():null;
      if (pan){ gn.connect(pan); pan.connect(this.master); } else gn.connect(this.master);
      eng.start(); tyre.start(0,Math.random());
      return {eng,ef,tf,tg,gn,pan,car:null};
    });
    const near=on ? cars.map(o=>({o,r:Math.hypot(o.s-p.s,o.x-p.x)})).filter(q=>q.r<60).sort((a,b)=>a.r-b.r).slice(0,4) : [];
    for (const v of this.voices) if (v.car && !near.some(q=>q.o===v.car)){ v.car=null; v.gn.gain.setTargetAtTime(0,t,.08); }
    for (const {o,r} of near){
      let v=this.voices.find(v=>v.car===o);
      if (!v){ v=this.voices.find(v=>!v.car); if (!v) continue; v.car=o; v.gn.gain.value=0; }
      const truck=o.type==='truck', sport=o.type==='sport';
      const vr=(o.s-p.s)*(o.v-p.v)/(r+.1), dop=clamp(343/(343+vr*2.2),.75,1.35);   // Doppler lekko podbity
      v.eng.playbackRate.setTargetAtTime((truck?.42:sport?1.05:.68)*(.75+o.v/90)*dop,t,.04);
      v.ef.frequency.setTargetAtTime(truck?320:sport?2200:900,t,.1);
      v.tf.frequency.setTargetAtTime((truck?420:900)*dop,t,.04); v.tg.gain.setTargetAtTime(truck?1.3:.5,t,.1);
      v.gn.gain.setTargetAtTime((truck?.95:sport?.6:.38)/(1+Math.pow(r/(truck?11:6),2)),t,.04);
      if (v.pan) v.pan.pan.setTargetAtTime(clamp((o.x-p.x)/(Math.abs(o.s-p.s)*.5+3),-1,1),t,.04);
    }
  },
  siren(on){
    const c=this.ctx, t=c.currentTime, p=player, cop=on && cars.find(o=>o.type==='police');
    if (!this.sir){
      if (!cop) return;
      const o=c.createOscillator(), o2=c.createOscillator(), lfo=c.createOscillator(), depth=c.createGain(), f=c.createBiquadFilter(), gn=c.createGain();
      o.type='sawtooth'; o2.type='square'; o.frequency.value=1000; o2.frequency.value=1004; lfo.frequency.value=.55; depth.gain.value=380;
      lfo.connect(depth); depth.connect(o.frequency); depth.connect(o2.frequency); f.type='bandpass'; f.frequency.value=1500; f.Q.value=.8;
      o.connect(f); o2.connect(f); f.connect(gn); gn.gain.value=0;
      const pan=c.createStereoPanner?c.createStereoPanner():null;
      if (pan){ gn.connect(pan); pan.connect(this.master); } else gn.connect(this.master);
      o.start(); o2.start(); lfo.start(); this.sir={o,o2,gn,pan};
    }
    const q=this.sir;
    if (!cop){ q.gn.gain.setTargetAtTime(0,t,.1); return; }
    const r=Math.hypot(cop.s-p.s,cop.x-p.x), vr=(cop.s-p.s)*(cop.v-p.v)/(r+.1), dop=clamp(343/(343+vr*2),.8,1.25);
    q.o.detune.setTargetAtTime(1200*Math.log2(dop),t,.05); q.o2.detune.setTargetAtTime(1200*Math.log2(dop),t,.05);
    q.gn.gain.setTargetAtTime(r<300?.2/(1+Math.pow(r/45,2)):0,t,.08);
    if (q.pan) q.pan.pan.setTargetAtTime(clamp((cop.x-p.x)/(Math.abs(cop.s-p.s)*.3+3),-1,1),t,.05);
  },
  horn(car,p){
    if (!this.ctx) return;
    const c=this.ctx, t=c.currentTime, truck=car.type==='truck'||car.type==='van', len=truck?.9:rnd(.25,.6);
    const gn=c.createGain(), f=c.createBiquadFilter(); f.type='lowpass'; f.frequency.value=truck?1100:2600;
    gn.gain.setValueAtTime(.001,t); gn.gain.linearRampToValueAtTime(truck?.22:.15,t+.02);
    gn.gain.setValueAtTime(truck?.22:.15,t+len); gn.gain.linearRampToValueAtTime(.001,t+len+.08);
    for (const hz of truck?[175,220]:[415,523]){ const o=c.createOscillator(); o.type='sawtooth'; o.frequency.value=hz; o.connect(f); o.start(t); o.stop(t+len+.1); }
    f.connect(gn);
    if (c.createStereoPanner){ const s=c.createStereoPanner(); s.pan.value=clamp((car.x-p.x)/5,-.9,.9); gn.connect(s); s.connect(this.master); } else gn.connect(this.master);
  },
  scrape(v){ if (v>5){ this.burst(Math.min(2.4,v/14),5200,500,.5,0,'bandpass'); this.burst(Math.min(2,v/18),900,120,.5,0,'lowpass'); } },
  whoosh(side,close){ this.burst(.32,2200,300,.25+close*.6,side*.8,'bandpass'); },
  crash(){ this.burst(1.1,3000,60,1,0,'lowpass'); this.burst(.35,180,40,1,0,'lowpass'); },
  mute(){ this.muted=!this.muted; if (this.master) this.master.gain.value=this.muted?0:.7; }
};

/* ---------- ekran i kokpit ---------- */
let W,H,pad=0,scale=1;
function resize(){
  W=innerWidth; H=innerHeight;
  const dpr=Math.min(window.devicePixelRatio||1,1.25);
  ui.width=W*dpr; ui.height=H*dpr; g.setTransform(dpr,0,0,dpr,0,0);
  const rs=Math.min(1,1600/W)*scale;
  glc.width=Math.round(W*rs); glc.height=Math.round(H*rs);
  pad=matchMedia('(pointer:coarse)').matches?82:0;
}
/* ---------- motocykl 3D ----------
   Model: "Yamaha YZF-R6 RACE" by dragos12_, CC BY 4.0 (models/r6/CREDITS.txt). */
gl.getExtension('OES_element_index_uint'); gl.getExtension('OES_standard_derivatives');
const bikeProg = program(`
attribute vec3 aPos, aNor; attribute vec2 aUv; attribute vec4 aCol;
uniform mat4 uProj, uView; uniform float uSteer; uniform vec2 uWind;   // x: siła, y: czas
varying vec3 vPos, vNor, vCol; varying vec2 vUv;
const vec3 PIV = vec3(0.,.9,-.56), AX = vec3(0.,.914,.406);
vec3 rot(vec3 v, float a){ return v*cos(a) + cross(AX,v)*sin(a) + AX*dot(AX,v)*(1.-cos(a)); }
void main(){
  float a = uSteer*aCol.a;
  vPos = rot(aPos-PIV, a) + PIV;
  float top = max(aPos.y - 1.0, 0.);             // krawędź szyby drży od pędu powietrza
  vPos.x += sin(uWind.y*47. + aPos.z*23.)*uWind.x*top; vPos.y += sin(uWind.y*61. + aPos.x*31.)*uWind.x*top*.6; vNor = rot(aNor, a); vCol = aCol.rgb; vUv = aUv;
  gl_Position = uProj*uView*vec4(vPos,1.);
}`, `
#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vPos, vNor, vCol; varying vec2 vUv;
uniform sampler2D uBase, uOrm, uNm;
uniform vec3 uEye, uSun, uSunCol, uAmb, uTop, uHor, uGround, uSunSky, uGlare;
uniform vec4 uMat;      // x: tryb, y: chropowatość, z: metal, w: przezroczystość
uniform float uUseOrm, uUseNm;
uniform vec3 uLP[3], uLC[3];    // najbliższe lampy (układ motocykla) i ich kolory
uniform vec4 uPaint, uScreen; uniform float uFinish; uniform vec3 uDash, uSuit;     // uPaint.a: 1 lakier, 2 rękawice
uniform sampler2D uVin; uniform float uVinyl; uniform vec3 uVinA, uVinB, uVinQ;
// malowanie: maska rysowana w 2D, rzutowana z boku (góra tekstury) i z góry (dół); p w układzie modelu garażowego
vec3 vinyl(vec3 base, vec3 p, vec3 n, out float glow){
  float u = (p.z + .9)/1.95, side = step(abs(n.y), abs(n.x) + .2);
  vec2 uvS = vec2(u, (.56 - p.y)*.5), uvT = vec2(u, .5 + (p.x + .4)/.8*.5);
  vec3 m = texture2D(uVin, side > .5 ? uvS : uvT).rgb;
  vec2 uvQ = vec2(p.x > 0. ? .462 - u : u, uvS.y);                 // Q nie może być odbite po prawej stronie
  glow = texture2D(uVin, uvQ).b*side*step(.5, uVinyl);
  if (uVinyl < .5) return base;
  return mix(mix(base, uVinB, m.g), uVinA, m.r);
}
void main(){
  vec4 tx = texture2D(uBase, vUv);
  int mode = int(uMat.x + .5);
  if (mode == 3) { gl_FragColor = vec4(pow(tx.rgb, vec3(.72))*1.05 + .03, 1.); return; }  // lusterko
  vec3 N = normalize(vNor), V = normalize(uEye - vPos);
  if (dot(N,V) < 0.) N = -N;
  if (uUseNm > .5) {
    vec3 dp1 = dFdx(vPos), dp2 = dFdy(vPos); vec2 d1 = dFdx(vUv), d2 = dFdy(vUv);
    vec3 p2 = cross(dp2, N), p1 = cross(N, dp1);
    vec3 T = p2*d1.x + p1*d2.x, B = p2*d1.y + p1*d2.y;
    float m = max(dot(T,T), dot(B,B));
    if (m > 1e-14) { vec3 n = texture2D(uNm, vUv).xyz*2. - 1.; N = normalize(mat3(T/sqrt(m), -B/sqrt(m), N)*n); }
  }
  vec3 alb = tx.rgb*vCol;
  float pm = 0., glow = 0.;
  if (uPaint.a > .5) {
    float lum = dot(alb, vec3(.333));
    if (uPaint.a < 1.5) { pm = 1. - smoothstep(.2, .25, lum); float g0; vec3 pc = vinyl(uPaint.rgb, vPos - vec3(0.,.56,0.), vNor, g0); glow = g0*pm; alb = mix(alb, pc*(.78 + lum*1.6), pm); }
    else if (uPaint.a < 2.5) { float sh = lum < .24 ? clamp(lum/.125, .75, 1.1) : 1.; alb = uSuit*sh; }   // kombinezon: jednolity i gładki
    else if (uPaint.a < 3.5) alb = uPaint.rgb*clamp(lum/.2, .35, 3.2);                       // rękawice: faktura z modelu, kolor z garażu
    if (uPaint.a > 4.5) alb = mix(tx.rgb, uPaint.rgb*.92, smoothstep(.2, .6, lum));      // nadruk na bluzie
    if (pm > .5 && uFinish > 1.5) { vec2 q = vUv*240.; float tw = step(.5, fract((floor(q.x) + floor(q.y))*.25)); alb *= .3 + .55*tw*fract(q.x) + .55*(1. - tw)*fract(q.y); }
  }
  alb *= alb;
  float ao = 1., rough = uMat.y, metal = uMat.z;
  if (uMat.x < .5 && uMat.w < .5) {                 // ziarno skóry na rękawicach i kurtce
    float g1 = fract(sin(dot(floor(vPos*700.), vec3(12.99,78.23,37.72)))*43758.5453);
    alb *= .82 + .36*g1; rough = clamp(rough + (g1-.5)*.25, .25, .9);
  }
  if (uUseOrm > .5) { vec3 o = texture2D(uOrm, vUv).rgb; ao = .35 + .65*o.r; rough = o.g; metal = o.b; }
  if (pm > .5) { rough = uFinish < .5 ? .2 : uFinish < 1.5 ? .72 : .18; metal = 0.; }
  float NV = max(dot(N,V), 0.001), NL = max(dot(N,uSun), 0.);
  vec3 F0 = mix(vec3(.04), alb, metal);
  vec3 F = F0 + (max(vec3(1.-rough), F0) - F0)*pow(1.-NV, 5.);
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uHor, uTop, smoothstep(.05,.7,R.y));
  vec3 envc = mix(uGround, sky, smoothstep(-.12-rough*.4, .06+rough*.4, R.y));
  envc += uSunCol*.5*smoothstep(.5,1.,dot(R, normalize(vec3(-.6,.7,-.3))))*(1.-rough);
  envc += uGlare*smoothstep(.15,.85,dot(R, vec3(0.,.24,-.97)))*(1.-rough*.7);
  envc *= envc;
  float sh = 2./max(rough*rough*rough*rough, .002);
  float spec = pow(max(dot(N, normalize(uSun+V)), 0.), sh)*min(sh*.06, 6.);
  vec3 diff = alb*(1.-metal)*(max(uAmb*uAmb*1.5, vec3(.21,.22,.29)) + uSunCol*NL*1.25 + .025);
  vec3 refl = (envc*F*(1.-rough*.65) + uSunSky*uSunCol*spec*F*NL)*ao;
  if (mode == 1 && uScreen.a >= 0. && vPos.y > .96) {       // przednia szyba: przejrzystość i kolor z garażu
    float o = uScreen.a, a = clamp(o*(uMat.w > .5 ? .8 : .25) + pow(1.-NV,4.)*(.06 + .14*o), 0., .92);
    gl_FragColor = vec4(uScreen.rgb*(.35 + .35*NL)*a + refl*.55*(.4 + .6*o), a); return;
  }
  if (mode == 1) {                         // szyba
    float a = clamp(uMat.w*tx.a*.28 + pow(1.-NV,4.)*.18, 0., .55);
    gl_FragColor = vec4(sqrt(alb*.04)*a + refl*.55, a); return;
  }
  vec3 c = sqrt(diff*ao + refl);
  if (mode == 2) c = tx.rgb*1.08;                        // wyświetlacz świeci własnym światłem
  else c += sqrt(alb)*uDash*.34*exp(-distance(vPos, vec3(-.012,.995,-.645))*13.);   // poświata zegarów na kokpicie
  if (mode != 2) for (int i = 0; i < 3; i++) {
    vec3 Ld = uLP[i] - vPos; float ld = length(Ld); Ld /= ld;
    float lf = 1./(1. + ld*ld*.022);
    float nh = max(dot(N,normalize(Ld+V)),0.);
    c += uLC[i]*lf*(sqrt(alb)*max(dot(N,Ld),0.)*.55 + (pow(nh,60.)*.55 + pow(nh,9.)*.16)*(1.-rough*.6));   // ostry błysk i szeroka poświata
  }
  if (mode == 4) { gl_FragColor = vec4((c*.5 + tx.rgb*.8)*tx.a, tx.a); return; }   // Q na baku lekko świeci
  c = mix(c, uVinQ*1.25, max(smoothstep(.55, .95, glow), glow*.3));
  if (mode != 2) c = c*2.2/(1. + c*1.2);        // jaśniejszy kokpit i ręce: cienie ok. 2x, jasne bez przepalenia
  gl_FragColor = vec4(c, 1.);
}`);
const BA = {}, BU = {};
for (const n of ['aPos','aNor','aUv','aCol']) BA[n] = gl.getAttribLocation(bikeProg, n);
for (const n of ['uWind','uProj','uView','uSteer','uBase','uOrm','uNm','uEye','uSun','uSunCol','uAmb','uTop','uHor','uGround','uSunSky','uGlare','uMat','uUseOrm','uUseNm','uLP','uLC','uPaint','uFinish','uDash','uSuit','uScreen','uVin','uVinyl','uVinA','uVinB','uVinQ']) BU[n] = gl.getUniformLocation(bikeProg, n);
const Q_PATH = new Path2D('M8 15 16 7l5 5-2 2v18l5 5-6 3-10-9zM16 7l9-4 6 6 9 7v17l-9 8-6-4 6-5V17l-9-7-4 2zM23.2 14h1.8v17l-.9 2-.9-2zM12 36l6-5c8 1 12 7 17 10 3 1.5 6 0 8-3-1 7-7 11-13 8-6-3-9-9-18-10z');
const CAM = {jx:0, jy:0};
const GLOVE_COL='#1e2026', HOOD_COL='#1b1c20';
const HEAD_ROLL = .42;            // jaką część przechyłu motocykla przejmuje głowa
const bike = {parts:null, dash:null, dashTex:null, gaugeImg:null};
const canvasOf = (w,h) => Object.assign(document.createElement('canvas'), {width:w, height:h});
function texture(src, mips){
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  const pot = n => (n & (n-1)) === 0, ok = mips && pot(src.width) && pot(src.height);
  if (ok) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, ok ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (!ok) for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ok && an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return t;
}
function drawQ(c, x, y, size, glow){       // czerwone Q wpisane w kwadrat o boku size
  c.save(); c.translate(x - size/2, y - size/2); c.scale(size/48, size/48);
  if (glow){ c.shadowColor='rgba(255,40,60,.7)'; c.shadowBlur=12; }
  c.fillStyle='#e3192d'; c.fill(Q_PATH); c.restore();
}
function relivery(img){     // znaki producenta -> Twoje Q
  const cv = canvasOf(img.width, img.height), c = cv.getContext('2d'), k = img.width/1024;
  c.drawImage(img,0,0); c.scale(k,k);
  const cover = (x,y,w,h,col) => { c.fillStyle=col; c.fillRect(x,y,w,h); };
  cover(600,201,104,29,'#2d2d2d'); drawQ(c,652,215,46);
  cover(258,468,104,48,'#202020'); cover(562,448,118,48,'#202020');
  for (const [x,y] of [[339,204],[405,748]]){ c.fillStyle='#1c1c1c'; c.beginPath(); c.arc(x,y,22,0,7); c.fill(); drawQ(c,x,y,40); }
  return cv;
}
function qDecal(){
  const cv = canvasOf(256,256), c = cv.getContext('2d');
  drawQ(c,128,128,210,true); return cv;
}
/* przednie koło z lagami i błotnikiem (w układzie modelu: y=0 to asfalt); aCol.a=1, więc skręca z kierownicą */
function frontWheel(whiteTex){
  const V=[], I=[], CY=.30, CZ=-.80;
  const vert=(p,n,c)=>{ V.push([p,n,c]); return V.length-1; };
  const grid=(nu,nv,f,col)=>{ const id=[]; for (let i=0;i<=nu;i++){ id.push([]); for (let j=0;j<=nv;j++){ const [p,n]=f(i/nu,j/nv); id[i].push(vert(p,n,col)); } }
    for (let i=0;i<nu;i++) for (let j=0;j<nv;j++) I.push(id[i][j],id[i+1][j],id[i+1][j+1], id[i][j],id[i+1][j+1],id[i][j+1]); };
  const torus=(R,rx,rr,col,a0=0,a1=6.2832)=>grid(48,14,(u,v)=>{ const a=a0+(a1-a0)*u, b=v*6.2832, ca=Math.cos(a), sa=Math.sin(a), cb=Math.cos(b), sb=Math.sin(b);
    return [[sb*rx, CY+sa*(R+cb*rr), CZ+ca*(R+cb*rr)], [sb*.8, sa*cb, ca*cb]]; }, col);
  const rod=(a,b,r,col)=>{ const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], l=Math.hypot(...d), z=d.map(q=>q/l);
    let u=[z[2]*1-z[1]*0, 0, -z[0]]; if (Math.hypot(...u)<.1) u=[0,z[2],-z[1]]; const ul=Math.hypot(...u); u=u.map(q=>q/ul);
    const w=[z[1]*u[2]-z[2]*u[1], z[2]*u[0]-z[0]*u[2], z[0]*u[1]-z[1]*u[0]];
    grid(1,10,(i,j)=>{ const t=j*6.2832, n=[0,1,2].map(k=>u[k]*Math.cos(t)+w[k]*Math.sin(t)); return [[0,1,2].map(k=>a[k]+d[k]*i+n[k]*r), n]; }, col); };
  torus(.24,.062,.06,[22,22,25]);                      // opona: dół dokładnie na y=0
  torus(.175,.045,.012,[70,72,80]);                    // felga
  for (let i=0;i<5;i++){ const a=i/5*6.2832; rod([0,CY,CZ],[0,CY+Math.sin(a)*.175,CZ+Math.cos(a)*.175],.014,[70,72,80]); }
  for (const x of [-.07,.07]) torus(.125,.004,.022,[140,142,150]);                   // (tarcze hamulcowe - środek wspólny z kołem)
  rod([-.11,CY,CZ],[.11,CY,CZ],.022,[120,122,130]);
  for (const x of [-.11,.11]){ rod([x,CY,CZ],[x,.58,-.72],.028,[170,130,50]); rod([x,.58,-.72],[x,.88,-.60],.036,[30,30,34]); }
  torus(.325,.072,.008,[150,20,28],.6,2.5);            // błotnik
  const buf=new ArrayBuffer(V.length*28), dv=new DataView(buf);
  V.forEach(([p,n,c],i)=>{ const o=i*28, l=Math.hypot(...n)||1; p.forEach((q,k)=>dv.setFloat32(o+k*4,q,true)); n.forEach((q,k)=>dv.setInt8(o+12+k,Math.round(q/l*127)));
    dv.setFloat32(o+16,.5,true); dv.setFloat32(o+20,.5,true); c.forEach((q,k)=>dv.setUint8(o+24+k,q)); dv.setUint8(o+27,255); });
  const vb=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,vb); gl.bufferData(gl.ARRAY_BUFFER,buf,gl.STATIC_DRAW);
  const ib=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(I),gl.STATIC_DRAW);
  return {kind:'wheel', vb, ib, n:I.length, base:whiteTex, orm:null, nm:null, mat:[0,.55,0,1]};
}
async function loadGloves(){                     // rękawice „Black Gloves” (volvor, CC BY 4.0), palce zgięte na manetkach
  const dir='../models/gloves/', info=await fetch(dir+'gloves.json?10').then(r=>r.json()), bin=await fetch(dir+'gloves.bin?10').then(r=>r.arrayBuffer());
  const im=n=>new Promise((ok,fail)=>{ const i=new Image(); i.onload=()=>ok(texture(i,true)); i.onerror=fail; i.src=dir+n; });
  const [base,orm,nm]=await Promise.all(['base.jpg','orm.jpg','nm.jpg'].map(im));
  const vb=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,vb); gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(bin,0,info.vn*28),gl.STATIC_DRAW);
  const ib=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(bin,info.vn*28,info.in),gl.STATIC_DRAW);
  const out=[{kind:'glove', vb, ib, n:info.in, base, orm, nm, mat:[0,.6,0,1], look:3}];
  const part=async (mesh,img,look,rough)=>{                // rękawy bluzy i nogi w dżinsach
    const i_=await fetch(dir+mesh+'.json?4').then(r=>r.json()), b=await fetch(dir+mesh+'.bin?4').then(r=>r.arrayBuffer());
    const v=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,v); gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(b,0,i_.vn*28),gl.STATIC_DRAW);
    const x=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,x); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(b,i_.vn*28,i_.in),gl.STATIC_DRAW);
    out.push({kind:'cloth', vb:v, ib:x, n:i_.in, base:await im(img+'?4'), orm:null, nm:null, mat:[0,rough,0,1], look});
  };
  await part('arm_casual','hoodie.jpg',5,.92); await part('legs','jeans.jpg',4,.85);        // 5: bluza z tribalem w kolorze z garażu
  return out;
}
async function loadBike(progress){
  const dir = '../models/r6/';
  const [list, bin] = await Promise.all([
    fetch(dir+'r6.json').then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); }),
    fetch(dir+'r6.bin').then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); })]);
  const names = [...new Set(list.flatMap(c=>[c.base,c.orm,c.nm]).filter(Boolean))];
  let done = 0; const images = {};
  await Promise.all(names.map(n=>new Promise((ok,fail)=>{
    const im = new Image(); im.onload=()=>{ images[n]=im; progress(++done/names.length); ok(); }; im.onerror=fail; im.src=dir+n;
  })));
  const cache = {}, tex = n => cache[n] || (cache[n]=texture(images[n], true));
  const white = canvasOf(1,1); { const c=white.getContext('2d'); c.fillStyle='#fff'; c.fillRect(0,0,1,1); }
  const whiteTex = texture(white), decalTex = texture(qDecal(), true);
  bike.dash = canvasOf(512,512); bike.dashTex = texture(bike.dash);
  bike.wheel = frontWheel(whiteTex);
  bike.parts = list.map(c=>{
    if (c.kind==='gauge'){                       // powiększ tarczę zegarów i unieś ją nad ramkę
      const f=new Float32Array(bin, c.vo, c.vn*7), m=[0,0,0];
      for (let i=0;i<c.vn;i++) for (let k=0;k<3;k++) m[k]+=f[i*7+k]/c.vn;
      for (let i=0;i<c.vn;i++){ for (let k=0;k<3;k++) f[i*7+k]=m[k]+(f[i*7+k]-m[k])*1.38; f[i*7]-=.02; f[i*7+1]+=.042; f[i*7+2]+=.016; }
      bike.gaugeC=[m[0]-.02, m[1]+.042, m[2]+.03];
    }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bin, c.vo, c.vn*28), gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(bin, c.io, c.in), gl.STATIC_DRAW);
    const p = {kind:c.kind, vb, ib, n:c.in, base:whiteTex, orm:null, nm:null, mat:[0,.55,0,1]};
    if (c.logo) p.look=1; if (c.kind==='rider') p.look=2;
    if (c.kind==='solid'){ p.base = c.logo ? texture(relivery(images[c.base]), true) : tex(c.base); p.orm = c.orm && tex(c.orm); p.nm = c.nm && tex(c.nm); }
    else if (c.kind==='glass'){ p.base = tex(c.base); p.mat = [1,.06,0,c.alpha]; }
    else if (c.kind==='gauge'){ bike.gaugeImg = images[c.base]; p.base = bike.dashTex; p.mat=[2,.1,0,1]; }
    else if (c.kind==='decal'){ p.base = decalTex; p.mat=[4,.18,0,1]; }
    else if (c.kind==='rider'){ p.mat=[0,.7,0,1];                       // bez starych dłoni: w ich miejscu rękawice z osobnego modelu
      const P=new Float32Array(bin, c.vo, c.vn*7), ix=new Uint32Array(bin, c.io, c.in), keep=[];
      for (let t=0;t<ix.length;t+=3){
        // przedramiona rysuje model rękawic (dłoń i rękaw w jednym kawałku) — tu zostaje tors i ramiona
        const fore=[0,1,2].some(k=>Math.abs(P[ix[t+k]*7])>.15) && [0,1,2].every(k=>P[ix[t+k]*7+2]<-.035);
        if (!fore) keep.push(ix[t],ix[t+1],ix[t+2]); }
      const vd=new Uint8Array(bin.slice(c.vo, c.vo+c.vn*28));       // ta sama waga skrętu co w rękawach: nic się nie rozjeżdża
      for (let i=0;i<c.vn;i++){ const k=Math.abs(P[i*7])>.15 ? clamp((-.04-P[i*7+2])/.23,0,1) : 0; vd[i*28+27]=Math.round(255*k*k*(3-2*k)); }
      gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, vd, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(keep), gl.STATIC_DRAW); p.n=keep.length; }
    else p.mat=[3,0,0,1];
    return p;
  });
  bike.parts.push(...await loadGloves());
  try{ await loadCars(); }catch(e){ console.error('auta',e); }
}
const TACH=[[0,90],[2000,111],[4000,134],[6000,166],[8000,198],[18000,378]];
const tachAngle = k => { let i=1; while (i<TACH.length-1 && k>TACH[i][0]) i++;
  return lerp(TACH[i-1][1], TACH[i][1], clamp((k-TACH[i-1][0])/(TACH[i][0]-TACH[i-1][0]),0,1))*Math.PI/180; };
let dashFace=null;
function makeDashFace(){                      // nieruchome tło: podświetlona tarcza obrotomierza i ekran LCD
  const cv=canvasOf(512,512), c=cv.getContext('2d'); c.setTransform(.5,0,0,.5,0,0);
  c.fillStyle='#07090d'; c.fillRect(0,0,1024,1024);
  const X=(a,r)=>309-Math.cos(a)*r, Y=(a,r)=>527+Math.sin(a)*r;
  const bg=c.createRadialGradient(309,527,20,309,527,290); const tint=hex(cfg.dashColor).map(v=>v*255), shade=k=>'rgb('+tint.map(v=>v*k|0).join()+')'; bg.addColorStop(0,shade(.22)); bg.addColorStop(.75,shade(.1)); bg.addColorStop(1,'#04060b');
  c.fillStyle=bg; c.beginPath(); c.arc(309,527,292,0,7); c.fill();
  c.shadowColor=c.strokeStyle=cfg.dashColor; c.shadowBlur=26; c.lineWidth=9; c.beginPath(); c.arc(309,527,286,0,7); c.stroke();
  c.lineCap='butt'; c.shadowBlur=14;
  for (let k=0;k<=18000;k+=500){
    const a=tachAngle(k), major=k%2000===0, red=k>=16000;
    c.strokeStyle=c.shadowColor=red?'#ff3b4a':'#eaf6ff'; c.lineWidth=major?11:5;
    c.beginPath(); c.moveTo(X(a,major?224:244),Y(a,major?224:244)); c.lineTo(X(a,270),Y(a,270)); c.stroke();
    if (major){ c.fillStyle=red?'#ff5a66':'#ffffff'; c.font='italic 800 52px system-ui,sans-serif'; c.textAlign='center'; c.textBaseline='middle';
      c.fillText(k/1000, X(a,184), Y(a,184)); }
  }
  c.shadowColor='#ff3b4a'; c.strokeStyle='#ff3b4a'; c.lineWidth=18; c.beginPath();
  for (let k=16000;k<=18000;k+=200){ const a=tachAngle(k); c[k===16000?'moveTo':'lineTo'](X(a,268),Y(a,268)); } c.stroke();
  c.shadowBlur=0; c.fillStyle='#8fb9d6'; c.font='700 30px system-ui,sans-serif'; c.textBaseline='alphabetic'; c.fillText('x1000 r/min',309,440);
  
  // ekran LCD
  c.shadowColor=cfg.dashColor; c.shadowBlur=34; c.fillStyle='rgb('+tint.map(v=>255-(255-v)*.35|0).join()+')'; c.beginPath();
  c.moveTo(590,460); c.lineTo(988,442); c.lineTo(988,640); c.lineTo(712,950); c.lineTo(400,952); c.lineTo(400,826); c.lineTo(590,660); c.closePath(); c.fill();
  return cv;
}
function drawDash(){       // żywe zegary malowane na tarczy modelu
  const c = bike.dash.getContext('2d'), p = player, k = p.rpm;
  if (!dashFace) dashFace=makeDashFace();
  c.setTransform(1,0,0,1,0,0); c.drawImage(dashFace,0,0); c.setTransform(.5,0,0,.5,0,0);
  const a=tachAngle(k + Math.sin(time*67)*Math.sin(time*41)*260*(k/RED_RPM)**2*cfg.fx);   // drżąca wskazówka
  c.lineCap='round'; c.shadowColor='#ff5a1f'; c.shadowBlur=30; c.strokeStyle='#ff6a2a'; c.lineWidth=17;
  c.beginPath(); c.moveTo(309-Math.cos(a)*44,527+Math.sin(a)*-44); c.lineTo(309-Math.cos(a)*262,527+Math.sin(a)*262); c.stroke();
  c.strokeStyle='#fff1e6'; c.lineWidth=5; c.stroke(); c.shadowBlur=0;
  c.fillStyle='#10131a'; c.beginPath(); c.arc(309,527,36,0,7); c.fill(); c.strokeStyle='#cfe9ff'; c.lineWidth=5; c.stroke();
  c.textBaseline='alphabetic'; c.textAlign='center';
  c.fillStyle='#04121a'; c.font='800 164px ui-monospace,monospace'; c.fillText(Math.round(p.v*3.6),764,614,318);
  c.font='800 38px system-ui,sans-serif'; c.fillText('km/h',764,656);
  c.fillRect(640,670,248,5);
  c.font='800 112px ui-monospace,monospace'; c.fillText(p.v<1?'N':p.gear,764,772);
  c.fillStyle='#cfefff'; c.font='700 44px ui-monospace,monospace'; c.fillText((stats.dist/1000).toFixed(2)+' km',764,372);
  for (let i=0;i<10;i++){ c.fillStyle = i < Math.ceil(p.fuel/10) ? (p.fuel<20?'#ff3b4a':'#7fe0ff') : 'rgba(127,224,255,.16)'; c.fillRect(632+i*27,394,20,40); }
  if (k>14200){                              // shift light
    const flash = k>15200 && (time*14|0)%2;
    c.fillStyle = flash?'#fff':'#ff2f43'; c.shadowColor='#ff2f43'; c.shadowBlur=50;
    for (let j=0;j<5;j++){ c.beginPath(); c.arc(616+j*74,250,30,0,7); c.fill(); }
    c.shadowBlur=0;
  }
  gl.bindTexture(gl.TEXTURE_2D, bike.dashTex); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bike.dash);
}
const mul = (a,b) => { const o=new Array(16); for (let c=0;c<4;c++) for (let r=0;r<4;r++) o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3]; return o; };
let dashTick = 0;
function bikeLight(){
  const p=player, found=[];
  const take=(ds,x,y,c,k)=>{                     // ds: ile przed nami; waga rośnie i maleje płynnie, więc refleks „przejeżdża”
    const q=Math.max(0,1-Math.abs(ds-1)/19), w=k*q*q*(3-2*q);
    if (w>.002) found.push([w, x,y,-ds*.6, c[0]*w,c[1]*w,c[2]*w]);
  };
  const each=(step,off,fn)=>{ for (let s=Math.ceil((p.s-20-off)/step)*step+off; s<p.s+22; s+=step) fn(s, s-p.s); };
  if (tunnelAt(p.s)) take(1, -p.x*.4, 3.6, [1,.68,.3], 1.3);
  else {
    each(LAMP_STEP,0,(s,ds)=>{ if (lampZone(s)) take(ds, halfAt(s)+1.3-p.x, 6, COLD, 2.3); });
    each(LAMP_STEP,28,(s,ds)=>{ if (lampZone(s-28)) take(ds, -(halfAt(s)+1.3)-p.x, 6, COLD, 2.3); });
    each(36,0,(s,ds)=>{ if (shibAt(s)) take(ds, halfAt(s)+.6-p.x, 7, [.8,.7,1], 1.6); });
    const st=stationAt(p.s); take((st-p.s)*.6, halfAt(st)+5-p.x, 4, [.85,.92,1], 1.6);
  }
  for (const c of cars) if (c.type==='police'){ const red=(time*4|0)%2; take((c.s-p.s)*.35, c.x-p.x, 2, red?[1,.05,.04]:[.1,.28,1], 1.7); }
  found.sort((a,b)=>b[0]-a[0]);
  const pos=new Float32Array(9).fill(9), col=new Float32Array(9);
  found.slice(0,3).forEach((l,i)=>{ pos.set(l.slice(1,4),i*3); col.set(l.slice(4,7),i*3); });
  gl.uniform3fv(BU.uLP,pos); gl.uniform3fv(BU.uLC,col);
}
/* ---------- kluczyk w stacyjce z zawieszką (fizyka wahadła w układzie motocykla) ---------- */
const AXK=[0,.914,.406], IGN=[0,.928,-.548];                 // oś stacyjki i jej położenie na półce
const HEADK=[IGN[0], IGN[1]+AXK[1]*.045, IGN[2]+AXK[2]*.045];
const SEG=[.016,.018,.018,.040,.040];                        // kółko, dwa ogniwa, tasiemka
const chain={p:null, q:null, lv:0, t:0, ring:0, tw:0, twv:0};
function chainReset(){
  let y=HEADK[1];
  chain.p=[HEADK.slice()]; for (const L of SEG){ y-=L*.7; chain.p.push([HEADK[0], y, chain.p[chain.p.length-1][2]+L*.7]); }
  chain.q=chain.p.map(a=>a.slice()); chain.lv=player.leanVel||0; chain.tw=0; chain.twv=0;
}
function chainStep(dt){
  const p=player, n=SEG.length;
  if (!chain.p || !isFinite(chain.p[n][0]) || !isFinite(chain.tw) || !isFinite(chain.twv)) chainReset();
  const rollAcc=clamp((p.leanVel-chain.lv)/Math.max(dt,.001),-14,14); chain.lv=p.leanVel;
  const steps=Math.max(1,Math.ceil(dt*180)), h=dt/steps;
  for (let k=0;k<steps;k++){
    chain.t+=h; const t=chain.t;
    const low=1-smooth((p.v-2)/10);                          // w szybkim zakręcie kluczyk wisi wzdłuż motocykla
    const wind=Math.pow(p.v/82,2)*(1-.45*clamp(p.tuck,0,1))*15;
    const gust=Math.sin(t*23)*Math.sin(t*37+1)+.6*Math.sin(t*51+2)*Math.sin(t*13);
    const buzz=Math.pow(p.rpm/RED_RPM,2)*(state==='menu'?.3:1);
    const ax=9.81*Math.sin(p.lean)*low - rollAcc*.9 + gust*wind*.55 + Math.sin(t*117)*buzz*3 + p.punch*9;
    const ay=-9.81 + wind*.35 + Math.abs(gust)*wind*.25 + Math.sin(t*131+1)*buzz*4 - p.bumpVel*22;
    const az=clamp(p.accel,-20,12)*.9 + wind*(1+.45*gust);
    for (let i=1;i<=n;i++){
      const a=chain.p[i], b=chain.q[i], drag=i>=n-1?.988:.993;
      const nx=a[0]+(a[0]-b[0])*drag+ax*h*h, ny=a[1]+(a[1]-b[1])*drag+ay*h*h, nz=a[2]+(a[2]-b[2])*drag+az*h*h;
      b[0]=a[0]; b[1]=a[1]; b[2]=a[2]; a[0]=nx; a[1]=ny; a[2]=nz;
    }
    for (let it=0;it<6;it++){
      for (let i=1;i<=n;i++){
        const a=chain.p[i-1], b=chain.p[i], dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2], d=Math.hypot(dx,dy,dz)||1e-6, e=(d-SEG[i-1])/d;
        const wa=i===1?0:.5, wb=i===1?1:.5;
        a[0]+=dx*e*wa; a[1]+=dy*e*wa; a[2]+=dz*e*wa; b[0]-=dx*e*wb; b[1]-=dy*e*wb; b[2]-=dz*e*wb;
      }
      for (let i=1;i<=n;i++){                                 // nie przenika przez górną półkę
        const a=chain.p[i], d=(a[0]-IGN[0])*AXK[0]+(a[1]-IGN[1])*AXK[1]+(a[2]-IGN[2])*AXK[2];
        if (d<.006){ const push=.006-d; a[1]+=AXK[1]*push; a[2]+=AXK[2]*push; const b=chain.q[i]; b[0]+=(a[0]-b[0])*.25; b[2]+=(a[2]-b[2])*.25; }
      }
    }
    // obracanie się tasiemki na wietrze
    chain.twv+=(-chain.tw*30 - chain.twv*2.2 + gust*wind*5 + (chain.p[n][0]-chain.q[n][0])/h*25)*h; chain.tw+=chain.twv*h;
  }
  // brzęczenie przy małej prędkości
  chain.ring-=dt;
  const sp=Math.hypot(chain.p[2][0]-chain.q[2][0], chain.p[2][1]-chain.q[2][1], chain.p[2][2]-chain.q[2][2])/h;
  if (state==='play' && sp>.13 && chain.ring<0 && p.v<30){ chain.ring=rnd(.09,.22); sound.jingle(clamp(sp*.14,0,.07)*(1-p.v/30)); }
}
function drawKey(dt){
  if (!bike.parts || !bike.M || (state==='crash' && player.fall && player.fall.t>.25)) return;
  if (!paused) chainStep(Math.min(dt,.05));
  if (!chain.p) return;
  const M=bike.M, pr=q=>{ const w=M[3]*q[0]+M[7]*q[1]+M[11]*q[2]+M[15];
    return {x:((M[0]*q[0]+M[4]*q[1]+M[8]*q[2]+M[12])/w*.5+.5)*W, y:(.5-(M[1]*q[0]+M[5]*q[1]+M[9]*q[2]+M[13])/w*.5)*H, s:bike.P5*H/2/w, w}; };
  const P=chain.p.map(pr), ign=pr(IGN), hd=pr(HEADK); if (ign.w<=0) return;
  const tun=tunnelAt(player.s), lit=(r,g_,b)=>tun?`rgb(${Math.min(255,r*1.25)|0},${g_*1|0},${b*.7|0})`:`rgb(${r},${g_},${b})`;
  g.save(); g.lineCap='round'; g.lineJoin='round';
  const u=hd.s;                                               // pikseli na metr
  // stacyjka
  g.fillStyle=lit(30,32,38); g.beginPath(); g.ellipse(ign.x,ign.y,u*.019,u*.013,0,0,7); g.fill();
  g.strokeStyle=lit(120,126,140); g.lineWidth=u*.0025; g.stroke();
  // trzonek i główka kluczyka
  g.strokeStyle=lit(150,156,170); g.lineWidth=u*.006; g.beginPath(); g.moveTo(ign.x,ign.y); g.lineTo(hd.x,hd.y); g.stroke();
  g.fillStyle=lit(22,23,28); g.beginPath(); g.ellipse(hd.x,hd.y,u*.015,u*.012,0,0,7); g.fill();
  g.strokeStyle=lit(90,96,110); g.lineWidth=u*.0022; g.stroke();
  // kółko i ogniwa
  g.strokeStyle=lit(175,182,196); g.lineWidth=u*.0028;
  for (let i=0;i<3;i++){
    const a=P[i], b=P[i+1], ang=Math.atan2(b.y-a.y,b.x-a.x), len=Math.hypot(b.x-a.x,b.y-a.y);
    g.beginPath(); g.ellipse((a.x+b.x)/2,(a.y+b.y)/2, Math.max(len/2+u*.002,u*.006), u*(i===0?.008:i===1?.0035:.006), ang, 0, 7); g.stroke();
  }
  // czerwona tasiemka z napisem
  const a=P[3], b=P[4], c=P[5], face=Math.cos(chain.tw), hw=c.s*.016*Math.max(.25,Math.abs(face));
  const nrm=(p0,p1)=>{ const l=Math.hypot(p1.x-p0.x,p1.y-p0.y)||1; return [-(p1.y-p0.y)/l*hw, (p1.x-p0.x)/l*hw]; };
  const n0=nrm(a,b), n1=nrm(a,c), n2=nrm(b,c);
  const kc=hex(cfg.keyColor).map(v=>v*255), pale=kc[0]*.3+kc[1]*.6+kc[2]*.1>150;
  g.fillStyle=face>0?lit(...kc):lit(...kc.map(v=>v*.6));
  g.beginPath(); g.moveTo(a.x+n0[0],a.y+n0[1]); g.lineTo(b.x+n1[0],b.y+n1[1]); g.lineTo(c.x+n2[0],c.y+n2[1]);
  g.lineTo(c.x-n2[0],c.y-n2[1]); g.lineTo(b.x-n1[0],b.y-n1[1]); g.lineTo(a.x-n0[0],a.y-n0[1]); g.closePath(); g.fill();
  g.strokeStyle=pale?lit(60,60,66):lit(...kc.map(v=>v+(255-v)*.55)); g.lineWidth=Math.max(1,u*.0009); g.setLineDash([u*.004,u*.003]); g.stroke(); g.setLineDash([]);
  if (face>.35){
    const ang=Math.atan2(c.y-a.y,c.x-a.x);              // napis przyszyty do tasiemki: zawsze od kółka w dół
    g.translate((a.x+c.x+2*b.x)/4,(a.y+c.y+2*b.y)/4); g.rotate(ang); g.scale(1,face);
    g.fillStyle=pale?lit(20,20,24):lit(245,240,240); let fs=Math.max(7,c.s*.022); g.font=`italic 900 ${fs}px system-ui,sans-serif`;
    const room=Math.hypot(c.x-a.x,c.y-a.y)*.9, wide=g.measureText(cfg.keyText).width; if (wide>room) g.font=`italic 900 ${fs*room/wide}px system-ui,sans-serif`;
    g.textAlign='center'; g.textBaseline='middle'; g.fillText(cfg.keyText,0,0);
  }
  g.restore();
}
/* ---------- nawigacja: telefon na motocyklu i pełna mapa ---------- */
const SECTOR=10400;                                   // tyle drogi mieści jedna mapa
const POI={city:['Miasto','#8f9bb8',150], gas:['Stacja','#4ad07a',300], shib:['Shibuya','#ff4f9a',150], stack:['Węzeł','#c9b48a',260],
  finish:['Meta','#ffffff',0], tun:['Tunel','#f6c316',450], bridge:['Most','#e0603c',200], power:['Linia WN','#7f8796',0]};
function places(from,to){
  if (TEST) return [];
  const out=[], add=(type,first,gap)=>{ for (let q=first+Math.max(0,Math.ceil((from-first)/gap))*gap; q<to; q+=gap) out.push({s:q,type}); };
  add('city',400,2600); add('gas',STATION0,STATION_GAP); add('shib',SHIB0,SPEC_GAP); add('stack',STACK0,SPEC_GAP); add('tun',TUN0,TUN_GAP); add('bridge',BR0,SPEC_GAP);
  return out.sort((a,b)=>a.s-b.s);
}
const metres = d => d<950 ? Math.round(d/50)*50+' m' : (d/1000).toFixed(1)+' km';
const phone=canvasOf(360,180); let phoneT=-1, phoneS=-1, phoneOn=false;      // telefon poziomo na baku
function nextTurn(){                                    // najbliższy zakręt przed nami (dla ostrzeżenia na telefonie)
  const p=player;
  const c=curves.find(c=>Math.abs(c.k)>1/900 && c.e>p.s+10);
  if (!c || c.s-p.s>260 || c.s<p.s) return null;
  return {side:c.k>0?1:-1, d:Math.round((c.s-p.s)/10)*10};
}
function paintPhone(){
  const c=phone.getContext('2d'), p=player, W_=360, H_=180, k=.27;            // px na metr
  const txt=(str,x,y,size,col,align='left',weight=800)=>{ c.font=`${weight} ${size}px system-ui,sans-serif`; c.textAlign=align; c.fillStyle=col; c.fillText(str,x,y); };
  c.fillStyle='#07080b'; c.beginPath(); c.roundRect(0,0,W_,H_,22); c.fill();
  c.save(); c.beginPath(); c.roundRect(6,6,W_-12,H_-12,17); c.clip();
  c.fillStyle='#10141d'; c.fillRect(0,0,W_,H_);
  // lewa część: droga przed nami
  c.save(); c.beginPath(); c.rect(0,0,132,H_); c.clip(); c.fillStyle='#161b26'; c.fillRect(0,0,132,H_);
  const pts=[]; let x=0,y=0,th=0;
  for (let d=0; d<=640; d+=20){ pts.push({d,x:66+x*k,y:146-y*k}); th+=curv(p.s+d)*20; x+=Math.sin(th)*20; y+=Math.cos(th)*20; }
  const line=(w,col)=>{ c.strokeStyle=col; c.lineWidth=w; c.lineCap='round'; c.lineJoin='round'; c.beginPath(); c.moveTo(66,190); for (const q of pts) c.lineTo(q.x,q.y); c.stroke(); };
  line(24,'#3b4356'); line(12,'#2f7bff');
  const near=places(p.s-10,p.s+6000);
  for (const q of near){ const d=q.s-p.s; if (d<0||d>620) continue; const a=pts[Math.round(d/20)];
    c.fillStyle=POI[q.type][1]; c.beginPath(); c.arc(a.x,a.y,9,0,7); c.fill(); c.strokeStyle='#fff'; c.lineWidth=2; c.stroke(); }
  c.translate(66,146); c.fillStyle='#fff'; c.beginPath(); c.moveTo(0,-18); c.lineTo(13,13); c.lineTo(0,6); c.lineTo(-13,13); c.closePath(); c.fill(); c.restore();
  // prawa część: wynik albo czas
  if (TEST){
    txt(Math.round(stats.max)+'',246,108,52,'#fff','center');
    txt('maks. km/h',246,132,18,'#ffd23f','center',700);
    txt('TOR TESTOWY · '+(stats.dist/1000).toFixed(2)+' km',246,160,16,'#9aa0b4','center',700);
  } else {
    txt(Math.floor(stats.score).toLocaleString('pl-PL'),146,100,48,'#fff');
    txt('×'+mult.total.toFixed(1),346,100,32,mult.total>6?'#ff2f43':mult.total>3?'#ffd23f':'#cfd3e0','right');
    txt('REKORD '+Math.max(best,Math.floor(stats.score)).toLocaleString('pl-PL'),146,128,18,'#ffd23f','left',700);
    txt(mult.label||'',146,156,15,mult.style<1?'#ff8a1f':'#5ee7ff','left',700);
  }
  // górny pasek: ostrzeżenie o zakręcie (miga), inaczej następne miejsce
  const turn=nextTurn(), z=sections[secAt(p.s)+1], narrow=!TEST && z && z.s-p.s<350 && z.n<lanesAt(p.s);
  if (turn || narrow){
    const blink=(time*5|0)%2===0;
    c.fillStyle=blink?'#ff1f35':'#6e0d18'; c.fillRect(132,0,W_-132,62);
    if (turn){ txt((turn.side>0?'▶ ':'◀ ')+'ZAKRĘT',262,32,28,'#fff','center',900);
      txt(turn.d?'za '+turn.d+' m':'teraz',262,54,19,'#fff','center',700); }
    else { txt('ZWĘŻENIE',262,32,28,'#fff','center',900); txt(z.n+' pasy · '+metres(z.s-p.s),262,54,19,'#fff','center',700); }
    if (blink){ c.strokeStyle='#ff1f35'; c.lineWidth=14; c.strokeRect(6,6,W_-12,H_-12); }
  } else {
    c.fillStyle='#0d6b3f'; c.fillRect(132,0,W_-132,54);
    const nx=near.find(q=>q.s>p.s);
    txt(nx?'↑ '+metres(nx.s-p.s)+'  '+POI[nx.type][0]:TEST?'TOR':'I-35 N',246,36,22,'#fff','center');
  }
  c.restore();
}
function drawPhone(){
  phoneOn=false;
  if (!bike.parts || !bike.M || (state==='crash' && player.fall && player.fall.t>.25)) return;
  const M=bike.M, pr=q=>{ const w=M[3]*q[0]+M[7]*q[1]+M[11]*q[2]+M[15];
    return w>0 ? [((M[0]*q[0]+M[4]*q[1]+M[8]*q[2]+M[12])/w*.5+.5)*W, (.5-(M[1]*q[0]+M[5]*q[1]+M[9]*q[2]+M[13])/w*.5)*H] : null; };
  if (H>W){ phoneOn=false; return; }                                  // telefon w pionie: bez nawigacji na baku, wynik zostaje u góry
  const C=[.118,.905,-.43], hw=.09, hh=.046, UP=[0,.5,-.87];          // na baku, obok breloka (po prawej), ekranem do kierowcy
  const at_=(u,v)=>pr([C[0]+u*hw, C[1]+v*hh*UP[1], C[2]+v*hh*UP[2]]);
  const tl=at_(-1,1), tr=at_(1,1), bl=at_(-1,-1), br=at_(1,-1);
  if (!tl||!tr||!bl||!br) return;
  const up=Math.max(0, Math.max(bl[1],br[1])-(H-10));               // kierowca schowany za szybą: telefon nie ucieka pod krawędź
  for (const q of [tl,tr,bl,br]) q[1]-=up;
  // czytelny tylko, gdy cały jest na ekranie, dość duży i nie pod przyciskami dotykowymi; inaczej wynik zostaje u góry
  phoneOn=Math.hypot(tr[0]-tl[0],tr[1]-tl[1])>125 && Math.max(bl[1],br[1])<H+4;
  if (time-phoneT>.1 || Math.abs(player.s-phoneS)>25){ paintPhone(); phoneT=time; phoneS=player.s; }
  g.save();
  g.transform((tr[0]-tl[0])/360,(tr[1]-tl[1])/360,(bl[0]-tl[0])/180,(bl[1]-tl[1])/180,tl[0],tl[1]);
  g.fillStyle='rgba(0,0,0,.55)'; g.beginPath(); g.roundRect(-9,-5,378,198,28); g.fill();          // podkładka tankbaga
  g.drawImage(phone,0,0);
  g.fillStyle='#0b0c10'; for (const [x,y] of [[-7,-7],[337,-7],[-7,157],[337,157]]) g.fillRect(x,y,30,30);   // łapki uchwytu
  g.restore();
}
function paintMap(){
  const cv=$('mapCv'), r=cv.getBoundingClientRect(), dpr=Math.min(window.devicePixelRatio||1,2), W_=r.width, H_=r.height;
  cv.width=W_*dpr; cv.height=H_*dpr; const c=cv.getContext('2d'); c.setTransform(dpr,0,0,dpr,0,0);
  const from=Math.floor(player.s/SECTOR)*SECTOR, list=[firstCurve()];
  while (list[list.length-1].e<from+SECTOR) list.push(nextCurve(list[list.length-1]));
  const k_=q=>{ for (const u of list) if (q>=u.s && q<u.e) return u.k*smooth(Math.min(q-u.s,u.e-q)/140); return 0; };
  let th=0,x=0,y=0; for (let q=0;q<from;q+=40) th+=k_(q)*40;
  const pts=[]; th=0;
  for (let q=from;q<=from+SECTOR;q+=40){ pts.push([x,y]); th+=k_(q)*40; x+=Math.sin(th)*40; y+=Math.cos(th)*40; }
  // obrót tak, by trasa biegła z dołu do góry, i dopasowanie do okna
  const end=pts[pts.length-1], a=Math.atan2(end[0],end[1]), ca=Math.cos(a), sa=Math.sin(a);
  const R=pts.map(([u,v])=>[u*ca-v*sa, u*sa+v*ca]);
  const len=R[R.length-1][1], xs=R.map(q=>q[0]), mx=(Math.min(...xs)+Math.max(...xs))/2;
  const sc=Math.min((H_-44)/len, (W_*.3)/Math.max(1,Math.max(...xs)-Math.min(...xs)));
  const sy=(H_-44)/len, P_=q=>{ const i=clamp((q-from)/40,0,R.length-1.001), j=i|0, f_=i-j; return [W_/2+(lerp(R[j][0],R[j+1][0],f_)-mx)*sc, H_-22-lerp(R[j][1],R[j+1][1],f_)*sy]; };
  c.strokeStyle='#1c2230'; c.lineWidth=1; for (let u=20;u<W_;u+=38){ c.beginPath(); c.moveTo(u,0); c.lineTo(u,H_); c.stroke(); } for (let v=20;v<H_;v+=38){ c.beginPath(); c.moveTo(0,v); c.lineTo(W_,v); c.stroke(); }
  const path_=(a_,b_,w,col)=>{ c.strokeStyle=col; c.lineWidth=w; c.lineCap='round'; c.lineJoin='round'; c.beginPath(); for (let q=a_;q<=b_;q+=40){ const u=P_(q); q===a_?c.moveTo(...u):c.lineTo(...u); } c.stroke(); };
  path_(from,from+SECTOR,11,'#3b4356'); path_(from,from+SECTOR,4,'#2f7bff');
  const zone=(first,gap,L,col)=>{ for (let q=first; q<from+SECTOR; q+=gap) if (q>=from) path_(q,Math.min(q+L,from+SECTOR),8,col); };
  if (!TEST){ zone(400,2600,650,'#66718c'); zone(SHIB0,SPEC_GAP,SHIB_LEN,'#ff4f9a'); zone(TUN0,TUN_GAP,TUN_LEN,'#f6c316'); zone(BR0,SPEC_GAP,BR_LEN,'#e0603c'); }
  c.font='600 12px system-ui,sans-serif'; c.textBaseline='middle';
  let side=1, last=[1e9,1e9];
  for (const q of places(from,from+SECTOR)){
    const u=P_(q.s); side=-side; const i=side>0?1:0;
    const ly=Math.min(u[1],last[i]-15); last[i]=ly;
    c.strokeStyle='#4a5266'; c.lineWidth=1; c.beginPath(); c.moveTo(...u); c.lineTo(u[0]+side*26,ly); c.stroke();
    c.fillStyle=POI[q.type][1]; c.beginPath(); c.arc(u[0],u[1],5,0,7); c.fill();
    c.textAlign=side>0?'left':'right'; c.fillStyle='#e6e9f2'; c.fillText(POI[q.type][0]+' · '+((q.s)/1000).toFixed(1)+' km',u[0]+side*30,ly);
  }
  const me=P_(player.s);
  c.fillStyle='rgba(255,47,67,.3)'; c.beginPath(); c.arc(me[0],me[1],13,0,7); c.fill();
  c.fillStyle='#ff2f43'; c.strokeStyle='#fff'; c.lineWidth=2; c.beginPath(); c.arc(me[0],me[1],6.5,0,7); c.fill(); c.stroke();
  c.textAlign='left'; c.fillStyle='#9aa0b4'; c.fillText('Jesteś na '+(player.s/1000).toFixed(2)+' km',10,14);
}
function toggleMap(){
  const open=$('map').hidden;
  if (open && !bike.parts) return;
  $('cfg').hidden=true; $('map').hidden=!open; paused=open;
  for (const k in keys) keys[k]=false;
  document.activeElement.blur();
  if (!open) return;
  const from=Math.floor(player.s/SECTOR)*SECTOR, box=$('tps'), seen=new Set();
  box.textContent='';
  const add=(label,go)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=label; b.onclick=go; box.appendChild(b); };
  add('Start',()=>{ start(); });
  // najbliższe takie miejsce przed nami, a gdy już minięte — pierwsze na tej mapie
  $('map').querySelector('b').textContent=TEST?'MAPA · TOR TESTOWY':'MAPA · I-35 NORTH';
  const all=places(from,from+SECTOR);
  for (const type of ['city','gas','shib','stack','tun','bridge']){
    const list=all.filter(q=>q.type===type), q=list.find(u=>u.s-POI[type][2]>player.s+50) || list[0];
    if (q) add(POI[type][0]+' · '+(q.s/1000).toFixed(1)+' km',()=>teleport(q.s-POI[type][2]));
  }
  paintMap();
}
function teleport(to){
  if (state!=='play') start();
  const p=player;
  Object.assign(p,{cheat:true,t:.01,psi:0,scrape:0,knee:false,body:0,hold:0,holdDir:0,hang:0,hangVel:0,hv:0,seg:newSeg(),com:0,eps:0,push:0,hr:0,hrVel:0,hx:0,hxVel:0,s:to,x:0,delta:0,v:22,gear:3,ign:0,lean:0,leanVel:0,vis:0,steer:0,fuel:100});
  resetRoad(); extend(to+FAR+600);
  cars=[]; if (!TEST) for (let q=to+60;q<to+FAR;q+=rnd(38,70)) spawn(q);
  oncoming=[]; popups=[]; sparks=[]; Object.assign(mult,{combo:0,comboT:0,line:null,cross:[],lastSlot:null});
  $('map').hidden=true; $('cfg').hidden=true; paused=false; document.activeElement.blur();
}
$('mapClose').onclick=$('qMap').onclick=toggleMap;
function drawBike(aspect){
  if (!bike.parts) return;
  if (dashTick++%2===0) drawDash();
  const p = player, portrait = aspect<1;
  // ekran: ile motocykla widać w poziomie (pion telefonu -> większy kąt w pionie)
  const fov = clamp(2*Math.atan(.9/aspect), 1.05, 1.5) + (cfg.fov-62)*.006 + .06*Math.pow(clamp(p.v/82,0,1),2.2);
  const proj = mat(fov,aspect); proj[10]=-1.002; proj[14]=-.04004;       // bliska płaszczyzna 2 cm
  proj[9] = (portrait?.32:-.18) - (pad? pad*2/H : 0) - p.susp*1.3*cfg.sens + p.pitch*.6 + .12*Math.min(1,Math.abs(p.hv));      // w złożeniu motocykl schodzi niżej, żeby było widać drogę
  const sens=cfg.sens, side=Math.sin(p.head)*sens;
  // głowa względem motocykla: w bok do zakrętu, w dół i do przodu przy chowaniu się, w tył przy hamowaniu
  const hang=p.hv*sens;
  const eye=[p.hx*.62*sens-CAM.jx*.35 + FEEL.x*.014, 1.33 - .115*p.tuck*sens - .03*Math.abs(side) + .14*Math.abs(hang) + .05*p.tuck*Math.abs(hang) - CAM.jy*.3 + FEEL.y*.012 + .11*p.air, -.05 - .16*p.tuck*sens*(1-.7*Math.abs(hang)) + .075*Math.abs(hang) + p.gz*.05*cfg.fx + .09*p.air];
  const tilt=.40 - .085*p.tuck*sens - .06*p.air + .07*p.wh - .1*p.sp, ct=Math.cos(tilt), st=Math.sin(tilt);
  const look=[1,0,0,0, 0,ct,st,0, 0,-st,ct,0, 0,0,0,1];                   // spojrzenie w dół
  const by=p.look*.6*sens, cy=Math.cos(by), sy=Math.sin(by);
  const turn=[cy,0,sy,0, 0,1,0,0, -sy,0,cy,0, 0,0,0,1];                   // obrót głowy w zakręt
  const shift=[1,0,0,0, 0,1,0,0, 0,0,1,0, -eye[0],-eye[1],-eye[2],1];
  // na ekranie motocykl jest przechylony o tyle, o ile złożył się bardziej niż głowa
  // kierowca zwieszony obok przejmuje część złożenia: motocykl stoi wyżej i nie sięga owiewką asfaltu
  const ride=state!=='crash' ? clamp(p.vis - .17*Math.sign(p.vis)*Math.min(1,Math.abs(p.hv))*Math.min(1,Math.abs(p.vis)/.4), -.75, .75) : p.vis;
  const a=-(state!=='crash' ? (ride - p.hr*sens)*.9*TUNE.screen : (ride - p.head*.27*sens)*.52)*cfg.lean, c=Math.cos(a), s=Math.sin(a), py=-.55, pz=-.6;
  const roll=[c,s,0,0, -s,c,0,0, 0,0,1,0, s*py, py-c*py, 0,1];
  let vm = mul(roll, mul(look, mul(turn, shift)));
  bike.M=mul(proj,vm); bike.P5=proj[5];
  gl.useProgram(bikeProg); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(BU.uProj,false,proj); gl.uniformMatrix4fv(BU.uView,false,vm);
  const buzzN=Math.sin(time*91)*Math.sin(time*57+1)*Math.pow(p.rpm/RED_RPM,3)*cfg.fx;      // 10: drżenie od obrotów
  gl.uniform1f(BU.uSteer, -p.bar*.3 + FEEL.wob*.03 + buzzN*.0045 + FEEL.x*.008);
  bikeLight();
  const windA=.016*Math.pow(clamp(p.v/82,0,1),3)*(1-cfg.damp) + p.buffet*.012, windT=time%600;
  gl.uniform3fv(BU.uEye,eye); gl.uniform3f(BU.uSun,.35,.85,.39); gl.uniform3fv(BU.uSunCol,env.sun); gl.uniform3fv(BU.uAmb,env.amb);
  gl.uniform3fv(BU.uTop,env.top); gl.uniform3fv(BU.uHor,env.hor); gl.uniform3f(BU.uGround,env.fog[0]*.28,env.fog[1]*.28,env.fog[2]*.28); gl.uniform3fv(BU.uSunSky,env.sunSky);
  let glare=0; for (const c of cars){ const d=c.s-player.s; if (d>0 && d<40) glare+=(c.braking?1:.35)*(1-d/40)*Math.max(0,1-Math.abs(c.x-player.x)/6); }
  glare=Math.min(glare,1); gl.uniform3f(BU.uGlare, .75*glare, .04*glare, .03*glare);
  gl.uniform1i(BU.uBase,0); gl.uniform1i(BU.uOrm,1); gl.uniform1i(BU.uNm,2);
  gl.uniform1f(BU.uFinish,bikeFinish()); bindVinyl(BU); gl.uniform3fv(BU.uDash,hex(cfg.dashColor)); gl.uniform3fv(BU.uSuit,hex(HOOD_COL));
  for (const n in BA) gl.enableVertexAttribArray(BA[n]);
  const draw = q => {
    if (q.kind==='mirrorL' || q.kind==='mirrorR') { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, targets[q.kind==='mirrorL'?0:1].tex); }
    else { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, q.base); }
    if (q.orm){ gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, q.orm); }
    if (q.nm){ gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, q.nm); }
    const pc=q.look===1?hex(bikePaint()):q.look===5?hex(cfg.tribal):q.look>=2?hex(GLOVE_COL):[0,0,0]; gl.uniform4f(BU.uPaint,pc[0],pc[1],pc[2],q.look||0);
    gl.uniform1f(BU.uUseOrm, q.orm?1:0); gl.uniform1f(BU.uUseNm, q.nm?1:0); gl.uniform4fv(BU.uMat, q.mat);
    gl.uniform2f(BU.uWind, q.kind==='glass'?windA:0, windT);       // drży tylko szyba
    if (q.kind==='glass'){ const sc=hex(cfg.screenColor); gl.uniform4f(BU.uScreen,sc[0],sc[1],sc[2],cfg.screenOp/100); } else gl.uniform4f(BU.uScreen,0,0,0,-1);
    gl.bindBuffer(gl.ARRAY_BUFFER, q.vb);
    gl.vertexAttribPointer(BA.aPos,3,gl.FLOAT,false,28,0); gl.vertexAttribPointer(BA.aNor,3,gl.BYTE,true,28,12);
    gl.vertexAttribPointer(BA.aUv,2,gl.FLOAT,false,28,16); gl.vertexAttribPointer(BA.aCol,4,gl.UNSIGNED_BYTE,true,28,24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, q.ib); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0);
  };
  for (const q of bike.parts) if (q.kind!=='glass' && q.kind!=='decal' && !(q.kind==='gauge' && cfg.dashType)) draw(q);
  draw(bike.wheel);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  for (const q of bike.parts) if (q.kind==='decal') draw(q);
  for (const q of bike.parts) if (q.kind==='glass') draw(q);
  gl.depthMask(true); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0);
  for (const n in BA) gl.disableVertexAttribArray(BA[n]);
}
function text(str,x,y,size,color,align='left',weight=700){
  g.font=`${weight} ${size}px system-ui,sans-serif`; g.textAlign=align;
  g.fillStyle='rgba(0,0,0,.6)'; g.fillText(str,x+1.5,y+1.5); g.fillStyle=color; g.fillText(str,x,y);
}
function panel(x,y,w,h){ g.fillStyle='rgba(8,9,14,.55)'; g.beginPath(); if (g.roundRect) g.roundRect(x,y,w,h,10); else g.rect(x,y,w,h); g.fill(); }
function telemetry(x,y){                       // podgląd fizyki: oba koła z góry, przechył od przodu
  const p=player; panel(x,y,138,238);
  text('FIZYKA',x+10,y+17,10,'#9aa0b4');
  const cx=x+36, rear=y+104, front=y+50, a=clamp(p.delta*6,-.7,.7);
  g.strokeStyle='#4a5266'; g.lineWidth=3; g.beginPath(); g.moveTo(cx,rear); g.lineTo(cx,front); g.stroke();
  const wheel=(cy,ang,col)=>{ g.strokeStyle=col; g.lineWidth=7; g.lineCap='round'; g.beginPath(); g.moveTo(cx-Math.sin(ang)*13,cy+Math.cos(ang)*13); g.lineTo(cx+Math.sin(ang)*13,cy-Math.cos(ang)*13); g.stroke(); g.lineCap='butt'; };
  wheel(rear,0,'#6d7388'); wheel(front,a,'#5ee7ff');
  const bx=x+100, by=y+100, L=34, s=Math.sin(p.lean), c=Math.cos(p.lean);
  g.strokeStyle='#4a5266'; g.lineWidth=2; g.beginPath(); g.moveTo(x+70,by); g.lineTo(x+130,by); g.stroke();
  g.strokeStyle='#ff2f43'; g.lineWidth=5; g.beginPath(); g.moveTo(bx,by); g.lineTo(bx+s*L,by-c*L); g.stroke();
  const hx=bx+s*L+p.hang*8, hy=by-c*L+Math.abs(p.hang)*6; g.fillStyle='#fff'; g.beginPath(); g.arc(hx,hy,7,0,7); g.fill();
  text('przód '+(p.delta*180/Math.PI).toFixed(1)+'° (rys. ×6)',x+10,y+128,10,'#5ee7ff');
  text('przechył '+Math.round(p.lean*180/Math.PI)+'°',x+10,y+142,10,'#ff6b78');
  const g_=Math.abs(Math.tan(p.lean)), R=Math.abs(p.delta)>.0008?Math.round(WB/Math.abs(Math.tan(p.delta))):0;
  text('boczne '+g_.toFixed(2)+' g',x+10,y+156,10,'#cfd3e0'); text('promień '+(R&&R<5000?R+' m':'prosto'),x+10,y+170,10,'#cfd3e0');
  text(['prosto','1 · przeciwskręt','2 · trzymanie łuku','3 · prostowanie'][p.phase||0],x+10,y+187,11,['#9aa0b4','#ffd23f','#4ad07a','#ff8a1f'][p.phase||0]);
  // kierownica przez ostatnie 3 s (środek = prosto, w górę = w prawo); skala sama się dopasowuje
  const tr=p.trace||[], mx=Math.max(.0015, ...tr.map(Math.abs)), mid=y+212;
  g.strokeStyle='#4a5266'; g.lineWidth=1; g.beginPath(); g.moveTo(x+10,mid); g.lineTo(x+128,mid); g.stroke();
  g.strokeStyle='#5ee7ff'; g.lineWidth=1.6; g.beginPath(); tr.forEach((d,i)=>{ const u=x+128-(tr.length-1-i)*118/359, w=mid-d/mx*18; i?g.lineTo(u,w):g.moveTo(u,w); }); g.stroke();
  text('±'+(mx*180/Math.PI).toFixed(mx<.01?2:1)+'°',x+128,y+234,9,'#6d7388','right');
}
function skeleton(x,y){                       // widok od tyłu: koło na asfalcie, punkty masy, wspólny środek ciężkości
  const p=player, S=74, ox=x+69, oy=y+138, c=Math.cos(p.lean), s=Math.sin(p.lean);
  panel(x,y,138,170); text('KIEROWCA',x+10,y+17,10,'#9aa0b4');
  const at=(lat,h)=>[ox+(lat*c+h*s)*S, oy+(lat*s-h*c)*S];       // układ motocykla -> ekran
  const line=(a,b,col,w)=>{ g.strokeStyle=col; g.lineWidth=w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
  const dot=(a,r,col)=>{ g.fillStyle=col; g.beginPath(); g.arc(...a,r,0,7); g.fill(); };
  line([x+12,oy],[x+126,oy],'#4a5266',2);
  line(at(0,0),at(0,.62),'#4a5266',9);                           // przednie koło
  const hub=.31, push=Math.abs(p.push)>.3 ? Math.sign(p.push) : 0, F=Math.min(1,Math.abs(p.push));
  for (const side of [-1,1]){ line(at(side*.1,hub),at(side*.1,.86),'#6d7388',2.5); dot(at(side*.09,hub),3.5,'#8b91a5'); }   // widelec i tarcze
  line(at(-.34,.92),at(.34,.92),'#6d7388',3);                    // kierownica
  const Y=p.seg.map(o=>o.y), [hd,ch,hp,ar,lg,ft]=Y, H=i=>BODY[i][2], joint=(lat,h)=>{ const a=at(lat,h); dot(a,2.4,'#e9ecf5'); return a; };
  const head=at(hd,H(0)), neck=at(ch,H(1)+.1), pelvis=at(hp,H(2)), arm={};
  line(neck,pelvis,'#e9ecf5',3); line(head,neck,'#e9ecf5',2);
  for (const side of [-1,1]){
    const bent=push===side ? .28 : .34+(push?.05:0);                 // ręka, która pcha, prostuje łokieć
    const sh=joint(ch+side*.2, 1.13), el=joint(ar+side*bent, 1.0), hand=joint(side*.32, .92); arm[side]=[sh,el,hand];
    line(neck,sh,'#e9ecf5',2); line(sh,el,'#e9ecf5',2); line(el,hand,'#e9ecf5',2);
    const knee=joint(lg+side*.2, H(4)), foot=joint(ft+side*.2, H(5));
    line(pelvis,knee,'#e9ecf5',2.5); line(knee,foot,'#e9ecf5',2.5);
  }
  if (push){                                                      // wektor nacisku: bark -> dłoń -> widelec -> tarcza
    const [sh,el,hand]=arm[push], top=at(push*.1,.86), end=at(push*.09,hub), w=1.5+2.5*F;
    g.lineJoin='round'; g.strokeStyle='#ff8a1f'; g.lineWidth=w; g.beginPath(); g.moveTo(...sh); g.lineTo(...el); g.lineTo(...hand); g.lineTo(...top); g.lineTo(...end); g.stroke();
    const d=Math.atan2(end[1]-top[1], end[0]-top[0]);
    g.fillStyle='#ff8a1f'; g.beginPath(); g.moveTo(end[0]+Math.cos(d)*7,end[1]+Math.sin(d)*7); g.lineTo(end[0]+Math.cos(d+2.5)*7,end[1]+Math.sin(d+2.5)*7); g.lineTo(end[0]+Math.cos(d-2.5)*7,end[1]+Math.sin(d-2.5)*7); g.fill();
  }
  dot(head,6.5,'#fff'); dot(pelvis,4+Math.min(2,Math.abs(hp)*40),'#e9ecf5');
  text(push>0?'pcha PRAWA ▶':push<0?'◀ pcha LEWA':'ręce luźno',x+69,y+30,10,push?'#ff8a1f':'#6d7388','center');
  const com=at(p.com,RIDER_H); line(at(0,0),com,'#ffd23f',1.5); dot(com,4.5,'#ffd23f');
  dot(at(0,0),3.5,'#5ee7ff');                                    // punkt styku opon
  text('środek ciężkości '+(p.com*100).toFixed(1)+' cm w bok',x+69,y+153,9,'#ffd23f','center');
  text('daje '+Math.abs(p.eps*180/Math.PI).toFixed(1)+'° złożenia',x+69,y+165,9,'#ffd23f','center');
}
function hud(){
  const k=clamp(Math.min(W/1000,H/620),.62,1.15);
  g.save();
  g.scale(k,k); const w=W/k;
  if (phoneOn){}
  else if (TEST){ panel(10,10,172,92); text('TOR TESTOWY',22,34,15,'#fff'); text('szer. 39 m · bez ruchu',22,56,11,'#9aa0b4'); text('maks. '+Math.round(stats.max)+' km/h',22,74,11,'#ffd23f'); }
  else {
  panel(10,10,172,92);
  text('WYNIK',22,30,11,'#9aa0b4'); text(Math.floor(stats.score).toLocaleString('pl-PL'),22,56,26,'#fff');
  text('REKORD '+Math.max(best,Math.floor(stats.score)).toLocaleString('pl-PL'),22,74,11,'#ffd23f');
  text('CLOSE '+stats.near+'  ·  SPLIT '+stats.split,22,92,11,'#9aa0b4');
  }
  text('v'+VERSION,22,phoneOn?22:108,10,'#6d7388');
  const p=player;
  if (phoneOn){
    panel(w-148,10,138,44);
    text('PALIWO',w-138,29,9,'#9aa0b4'); g.fillStyle='#23262f'; g.fillRect(w-96,23,74,6);
    g.fillStyle=p.fuel<20?((time*3|0)%2?'#ff2f43':'#ffd23f'):'#5ee7ff'; g.fillRect(w-96,23,74*p.fuel/100,6);
    text('M · F · N'+(sound.muted?' (wyciszone)':''),w-22,46,10,'#6d7388','right');
  } else {
  panel(w-148,10,138,110);
  text('PALIWO',w-138,113,9,'#9aa0b4');
  g.fillStyle='#23262f'; g.fillRect(w-96,107,74,6);
  g.fillStyle=p.fuel<20?((time*3|0)%2?'#ff2f43':'#ffd23f'):'#5ee7ff'; g.fillRect(w-96,107,74*p.fuel/100,6);
  text(Math.round(p.v*3.6)+' km/h',w-22,36,22,'#fff','right');
  text(Math.round(p.rpm/100)*100+' RPM · bieg '+(p.v<1?'N':p.gear),w-22,56,11,'#9aa0b4','right');
  text('MAPA · M   USTAW. · F',w-22,76,11,'#9aa0b4','right');
  text(sound.muted?'DŹWIĘK WYŁ. · N':'DŹWIĘK WŁ. · N',w-22,93,11,'#9aa0b4','right');
  }
  if (!TEST && cfg.skel) skeleton(w-148,128);
  // mnożnik
  const cx=w/2, narrow=w<620, top=narrow?108:10;
  if (TEST){
    telemetry(w-148,128); skeleton(w-148,374);
    popups.forEach((q,j)=>text(q.text,cx,top+40+j*30,20,q.color,'center',800));
    g.restore(); return;
  }
  if (!phoneOn){ panel(cx-135,top,270,82);
  text('×'+mult.total.toFixed(1),cx,top+32,30,mult.total>6?'#ff2f43':mult.total>3?'#ffd23f':'#fff','center',800);
  text(`prędkość ×${mult.speed.toFixed(1)}   bliskość ×${mult.close.toFixed(1)}   styl ×${mult.style.toFixed(1)}`,cx,top+52,11,'#cfd3e0','center',600);
  text(mult.label,cx,top+67,11,mult.style<1?'#ff8a1f':mult.style>1?'#5ee7ff':'#777d8f','center');
  g.fillStyle='#23262f'; g.fillRect(cx-115,top+73,230,4);
  g.fillStyle='#ff2f43'; g.fillRect(cx-115,top+73,230*mult.comboT/4.5,4);
  if (mult.combo>1) text('COMBO '+mult.combo,cx+128,top+20,12,'#ff2f43','right'); }
  // ostrzeżenie o zwężeniu
  const i=secAt(p.s);
  const nx=sections[i+1];
  if (!phoneOn && nx && nx.n<sections[i].n && nx.s-p.s<240)
    text('⚠ ZWĘŻENIE: '+nx.n+(nx.n===1?' PAS':nx.n<5?' PASY':' PASÓW')+' ZA '+Math.ceil((nx.s-p.s)/10)*10+' m',cx,top+110,17,(time*4|0)%2?'#ffd23f':'#fff','center');
  const dst=stationAt(p.s+STATION_GAP/2-30)-p.s;
  const msg = p.refuel ? 'TANKOWANIE '+Math.floor(p.fuel)+'%' : p.fuel>=100 ? '' : (dst<450 && dst>-24 && p.fuel<70) ? (dst>24?'⛽ STACJA ZA '+Math.ceil(dst/10)*10+' m · prawy pas':'⛽ STÓJ NA PRAWYM PASIE') : p.fuel<=0 ? 'BRAK PALIWA' : p.fuel<20 ? 'REZERWA' : '';
  if (msg) text(msg,cx,top+132,15,'#5ee7ff','center');
  popups.forEach((q,j)=>{
    const a=1-clamp((q.t-.7)/.5,0,1); g.globalAlpha=a;
    const y=top+(phoneOn?50:142)+j*40-q.t*14;
    text(q.text,cx,y,22+Math.max(0,.15-q.t)*60,q.color,'center',800);
    if (q.pts) text((q.pts>0?'+':'')+q.pts,cx,y+18,13,'#fff','center');
    g.globalAlpha=1;
  });
  g.restore();
}
let vig=null, vigKey='';
function vignette(){
  if (vigKey!==W+'x'+H){
    vigKey=W+'x'+H; vig=g.createRadialGradient(W/2,H*.45,Math.min(W,H)*.35, W/2,H*.5,Math.hypot(W,H)*.62);
    vig.addColorStop(0,'rgba(0,0,0,0)'); vig.addColorStop(1,'rgba(2,2,6,.55)');
  }
  return vig;
}
const blurProg=program(`
attribute vec2 a; varying vec2 vUv;
void main(){ vUv=a*.5+.5; gl_Position=vec4(a,0.,1.); }`, `
precision mediump float;
uniform sampler2D uTex, uGlowTex; uniform vec2 uCenter; uniform float uAmt, uBloom; varying vec2 vUv;
void main(){
  vec2 d=vUv-uCenter;
  float r=length(d*vec2(1.25,1.));
  float k=uAmt*smoothstep(.08,.62,r);                 // środek ostry, brzegi uciekają
  k*=1.-smoothstep(-.02,.07,d.y);                     // niebo stoi w miejscu
  k+=uAmt*.85*smoothstep(.24,.5,abs(vUv.x-.5));       // krawędzie ekranu rozmazują się mocniej
  vec2 step=d*k/11.;
  vec3 c=vec3(0.);
  for (int i=0;i<12;i++) c+=texture2D(uTex, vUv-step*float(i)).rgb;
  gl_FragColor=vec4(c/12. + texture2D(uGlowTex,vUv).rgb*uBloom, 1.);
}`);
const uBlurTex=gl.getUniformLocation(blurProg,'uTex'),
      uBlurC=gl.getUniformLocation(blurProg,'uCenter'), uBlurAmt=gl.getUniformLocation(blurProg,'uAmt');
const blurTex=gl.createTexture();
gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D,blurTex);
for (const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
for (const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
gl.activeTexture(gl.TEXTURE0);
/* Rozmycie gaussowskie: wagi i przesunięcia z glsl-fast-gaussian-blur (blur9).
   The MIT License (MIT), Copyright (c) 2015 Jam3
   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
   documentation files (the "Software"), to deal in the Software without restriction, including without limitation
   the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
   to permit persons to whom the Software is furnished to do so, subject to the following conditions:
   The above copyright notice and this permission notice shall be included in all copies or substantial portions
   of the Software.
   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
   THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
   CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
   DEALINGS IN THE SOFTWARE. */
const passVS=`attribute vec2 a; varying vec2 vUv; void main(){ vUv=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;
const brightProg=program(passVS,`
precision mediump float; uniform sampler2D uTex; varying vec2 vUv;
void main(){
  vec3 c=texture2D(uTex,vUv).rgb;
  float hi=max(c.r,max(c.g,c.b)), sat=hi-min(c.r,min(c.g,c.b));
  gl_FragColor=vec4(c*smoothstep(.66,1.,hi)*mix(.12,1.,smoothstep(.15,.6,sat)),1.);   // świecą głównie kolorowe światła
}`);
const gaussProg=program(passVS,`
precision mediump float; uniform sampler2D uTex; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec2 o1=vec2(1.3846153846)*uDir, o2=vec2(3.2307692308)*uDir;
  vec3 c=texture2D(uTex,vUv).rgb*.2270270270;
  c+=(texture2D(uTex,vUv+o1).rgb+texture2D(uTex,vUv-o1).rgb)*.3162162162;
  c+=(texture2D(uTex,vUv+o2).rgb+texture2D(uTex,vUv-o2).rgb)*.0702702703;
  gl_FragColor=vec4(c,1.);
}`);
const uGaussDir=gl.getUniformLocation(gaussProg,'uDir'), uGlowTex=gl.getUniformLocation(blurProg,'uGlowTex'), uBloomAmt=gl.getUniformLocation(blurProg,'uBloom');
const bloom={w:0,h:0,t:[0,1].map(()=>({tex:gl.createTexture(), fb:gl.createFramebuffer()}))};
function bloomSize(w,h){
  if (bloom.w===w && bloom.h===h) return;
  bloom.w=w; bloom.h=h; gl.activeTexture(gl.TEXTURE6);
  for (const t of bloom.t){
    gl.bindTexture(gl.TEXTURE_2D,t.tex); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    for (const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.tex,0);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
}
function postFx(cw,ch,lift,yaw){
  const amt=.2*cfg.blur*Math.pow(clamp((player.v-22)/56,0,1),1.3);
  if (amt<.004 && cfg.glow<=0) return;
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D,blurTex);
  gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGB,0,0,cw,ch,0);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  for (let i=0;i<4;i++) gl.disableVertexAttribArray(i);
  gl.bindBuffer(gl.ARRAY_BUFFER,skyBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  if (cfg.glow>0){                       // jasne punkty w 1/4 rozdzielczości, rozmyte w dwóch kierunkach
    const w=Math.max(1,cw>>2), h=Math.max(1,ch>>2);
    bloomSize(w,h); gl.viewport(0,0,w,h); gl.activeTexture(gl.TEXTURE6);
    const pass=(prog,dst,unit)=>{ gl.useProgram(prog); gl.bindFramebuffer(gl.FRAMEBUFFER,bloom.t[dst].fb); gl.uniform1i(gl.getUniformLocation(prog,'uTex'),unit); gl.drawArrays(gl.TRIANGLES,0,3); };
    gl.bindTexture(gl.TEXTURE_2D,null); pass(brightProg,0,5);
    for (const spread of [1,2.2]){
      gl.useProgram(gaussProg);
      gl.bindTexture(gl.TEXTURE_2D,bloom.t[0].tex); gl.uniform2f(uGaussDir,spread/w,0); pass(gaussProg,1,6);
      gl.bindTexture(gl.TEXTURE_2D,bloom.t[1].tex); gl.uniform2f(uGaussDir,0,spread/h); pass(gaussProg,0,6);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.viewport(0,0,cw,ch);
    gl.bindTexture(gl.TEXTURE_2D,bloom.t[0].tex);
  }
  gl.useProgram(blurProg);
  gl.uniform1i(uBlurTex,5); gl.uniform1i(uGlowTex,6); gl.uniform1f(uBloomAmt,.95*cfg.glow);
  gl.uniform2f(uBlurC, clamp(.5-yaw*.5,.3,.7), .5+lift*.5); gl.uniform1f(uBlurAmt,amt);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.activeTexture(gl.TEXTURE0); gl.enable(gl.DEPTH_TEST);
}

let drops=[], rainT=0, rainLast=0;
function drawRain(dt){                         // krople na wizjerze: pęd powietrza rozpycha je na boki i w górę
  if (cfg.rain<=0){ drops=[]; return; }
  const v=state==='play'||state==='crash'?player.v:0, cx=W/2, cy=H*.62, k=Math.min(W,H)/700;
  const dry=tunnelAt(player.s);
  rainT+=dry?0:dt*cfg.rain*(10+v*.35);
  while (rainT>1){ rainT--; if (drops.length<90) drops.push({x:Math.random()*W, y:Math.random()*H*.85, r:(2+Math.random()**3*6)*k, t:0, life:1.2+Math.random()*3}); }
  const wind=Math.max(0,v-14)*.0095;
  for (const d of drops){
    d.t+=dt;
    const dx=d.x-cx, dy=d.y-cy, f=wind*wind*14*(d.r/(3*k));
    const vx=dx*f, vy=dy*f + (v<14 ? d.r*3 : 0);
    d.x+=vx*dt; d.y+=vy*dt;
    const a=Math.min(1,d.t*8)*clamp((d.life-d.t)*2,0,1);
    const tx=clamp(vx*.05,-26*k,26*k), ty=clamp(vy*.05,-26*k,26*k);
    g.lineCap='round';
    g.strokeStyle=`rgba(170,190,225,${.24*a})`; g.lineWidth=d.r*1.6; g.beginPath(); g.moveTo(d.x-tx,d.y-ty); g.lineTo(d.x,d.y); g.stroke();
    g.fillStyle=`rgba(10,12,20,${.28*a})`; g.beginPath(); g.arc(d.x,d.y,d.r,0,6.283); g.fill();
    g.fillStyle=`rgba(225,235,255,${.75*a})`; g.beginPath(); g.arc(d.x-d.r*.25,d.y+d.r*.3,d.r*.42,0,6.283); g.fill();
  }
  drops=drops.filter(d=>d.t<d.life && d.x>-20 && d.x<W+20 && d.y>-20 && d.y<H+20);
  g.strokeStyle=`rgba(175,195,230,${.18*cfg.rain})`; g.lineWidth=1; g.beginPath();       // padający deszcz
  for (let i=0;i<(dry?0:Math.round(70*cfg.rain));i++){
    const x=Math.random()*W, y=Math.random()*H, l=(10+Math.random()*22)*k*(1+v/60);
    const sx=(x-cx)/W*v*.02, sy=1-(v/82)*.4;
    g.moveTo(x,y); g.lineTo(x+sx*l,y+sy*l);
  }
  g.stroke();
}
function speedLines(){
  const sf=clamp((player.v-30)/45,0,1)*cfg.blur;
  if (sf>0){                                   // smugi na skrajach ekranu
    g.lineWidth=2;
    for (let i=0;i<Math.round(16*sf);i++){
      const side=i&1?1:-1, x=W/2+side*W*rnd(.38,.5), y=H*rnd(.2,.72), l=W*rnd(.04,.13)*sf, dy=(y-H*.39)/(W*.45);
      g.strokeStyle=`rgba(${Math.random()<.3?'255,196,120':'200,222,255'},${rnd(.05,.16)*sf})`;
      g.beginPath(); g.moveTo(x,y); g.lineTo(x+side*l,y+dy*l); g.stroke();
    }
  }
  const f=clamp((player.v-45)/34,0,1); if (f<=0) return;
  g.strokeStyle=`rgba(220,235,255,${.13*f})`; g.lineWidth=1.5; g.beginPath();
  const cx=W/2, cy=H*.39, R=Math.hypot(W,H)/2;
  for (let i=0;i<34;i++){
    const a=rnd(.12,3.02), r=R*rnd(.52,.95), l=R*rnd(.06,.16)*f;
    g.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r); g.lineTo(cx+Math.cos(a)*(r+l),cy+Math.sin(a)*(r+l));
  }
  g.stroke();
}

/* ---------- rysowanie 3D ---------- */
function mat(fovy,aspect){ const f=1/Math.tan(fovy/2), n=.3, far=900; return [f/aspect,0,0,0, 0,f,0,0, 0,0,(far+n)/(n-far),-1, 0,0,2*far*n/(n-far),0]; }
function view(roll,pitch,camY,camX=0,yaw=0){
  const c=Math.cos(roll), s=Math.sin(roll), cp=Math.cos(pitch), sp=Math.sin(pitch);
  // V = Rz(roll) * Rx(pitch) * T(0,-camY,0)
  const m=[c,s,0,0, -s*cp,c*cp,sp,0, s*sp,-c*sp,cp,0, 0,0,0,1];
  for (let i=0;i<3;i++) m[12+i]=-camX*m[i]-camY*m[4+i];
  if (yaw){                                        // spojrzenie w głąb zakrętu
    const cy=Math.cos(yaw), sy=Math.sin(yaw);
    for (let i=0;i<3;i++){ const x=m[i], z=m[8+i]; m[i]=x*cy-z*sy; m[8+i]=x*sy+z*cy; }
  }
  return m;
}
function drawSky(aspect,tan,roll,horizon,mir,pitch=0,yaw=0){
  gl.useProgram(sky); gl.depthMask(false);
  for (let i=1;i<4;i++) gl.disableVertexAttribArray(i);
  gl.bindBuffer(gl.ARRAY_BUFFER,skyBuf); gl.enableVertexAttribArray(skyA); gl.vertexAttribPointer(skyA,2,gl.FLOAT,false,0,0);
  gl.uniform3fv(S.uTop,env.top); gl.uniform3fv(S.uHor,env.hor); gl.uniform3fv(S.uFog,env.fog);
  gl.uniform3fv(S.uSea,env.sea); gl.uniform3fv(S.uHill,env.hill);
  gl.uniform1i(S.uStars,3); gl.uniform1i(S.uMoon,4); gl.uniform1f(S.uTime,time%600);
  gl.uniform1f(S.uAspect,aspect); gl.uniform1f(S.uTan,tan); gl.uniform1f(S.uRoll,roll); gl.uniform1f(S.uHorizon,horizon);
  gl.uniform1f(S.uHeading,heading+yaw); gl.uniform1f(S.uPitch,pitch); gl.uniform1f(S.uMir,mir);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.depthMask(true);
}
let heading=0;
/* ---------- tablice drogowe jak w USA ---------- */
const MI=1609.34;
const usDist = m => m<300 ? Math.round(m*3.281/100)*100+' FT' : m<.375*MI ? '1/4 MILE' : m<.625*MI ? '1/2 MILE' : m<.875*MI ? '3/4 MILE' : (Math.round(m/MI*2)/2)+(m<1.25*MI?' MILE':' MILES');
const nextAt = (s,first,gap) => first + Math.max(0,Math.ceil((s-first)/gap))*gap;
const DEST=[['35','Austin',42],['35E','Dallas',96],['45','Houston',128],['10','San Antonio',57],['20','Fort Worth',31],['10','El Paso',219]];
let roadSigns=[];
function signList(ps){
  if (TEST) return [];
  const out=[], end=ps+FAR-30, each=(step,off,fn,ahead=0)=>{ for (let k=Math.ceil((ps-20-off)/step); k*step+off<end+ahead; k++) if (k*step+off>0) fn(k,k*step+off); };
  // bramownice co 900 m: kierunek po lewej, po prawej najbliższe ważne miejsce
  each(900,350,(k,s)=>{
    if (tunnelAt(s,25)) return;
    const h=halfAt(s), d=DEST[k%DEST.length], w=Math.min(6.4,h*.9);
    const tun=nextAt(s,TUN0,TUN_GAP)-s, gas=nextAt(s,STATION0,STATION_GAP)-s;
    const shib=nextAt(s,SHIB0,SPEC_GAP)-s;
    if (shibAt(s,5) || shib<700){
      out.push({s,x:-w/2-.35,y:6.95,w,h:2.5,gantry:true,t:'jp',a:['渋谷','Shibuya',shib<700?usDist(shib):'Exit 3']});
      out.push({s,x:w/2+.35,y:6.95,w,h:2.5,t:'jp',a:['新宿','Shinjuku','4 km']});
      return;
    }
    out.push({s,x:-w/2-.35,y:6.95,w,h:2.5,gantry:true,t:'dest',a:[d[0],d[1],d[2]]});
    out.push({s,x:w/2+.35,y:6.95,w,h:2.5,t:tun<gas?'tunnel':'gas',a:[usDist(Math.max(80,Math.min(tun,gas)))]});
  });
  // przed tunelem: żółte ostrzeżenie; przed stacją: niebieska tablica
  const side=(s,w,h,y,t,a)=>{ if (s>ps-20 && s<end && s>0 && !tunnelAt(s,10)) out.push({s,x:halfAt(s)+3.9+w/2,y,w,h,post:true,t,a}); };
  each(TUN_GAP,TUN0,(k,s)=>{ side(s-420,2.3,2.3,3.1,'warn',['TUNNEL','AHEAD']); side(s-190,2.4,1.5,2.7,'lights',[]); },600);
  each(STATION_GAP,STATION0,(k,s)=>{ side(s-520,3.4,2.2,3.2,'services',[usDist(520)]); },600);
  each(1300,760,(k,s)=>{ if (Math.abs(nextAt(s-60,STATION0,STATION_GAP)-s)>80 && Math.abs(nextAt(s-500,TUN0,TUN_GAP)-s)>100) side(s,1.25,1.6,2.4,'limit',['75']); });
  each(MI,200,(k,s)=>{ side(s,.55,1.25,1.5,'mile',[String(237+k)]); });
  each(95,40,(k,s)=>{ if (shibAt(s,-20) && s>ps-20) out.push({...shibScreen(k,s),t:'screen',a:[String((k+Math.floor(time/6))&3)]}); });
  return out;
}
const signCache=new Map();
function signTexture(q){
  const key=q.t+q.a.join('|')+Math.round(q.w*10)+'x'+Math.round(q.h*10);
  let e=signCache.get(key); if (e) return e;
  const u=q.w<1?220:q.w<3?110:80, cv=canvasOf(Math.round(q.w*u),Math.round(q.h*u)), c=cv.getContext('2d'), W_=cv.width, H_=cv.height;
  const F=(px,wt=700)=>{ c.font=`${wt} ${px}px "Highway Gothic","Overpass",Arial,sans-serif`; };
  const txt=(str,x,y,px,col='#fff',max=W_*.94,wt=700)=>{ F(px,wt); c.fillStyle=col; c.textAlign='center'; c.textBaseline='middle'; c.fillText(str,x,y,max); };
  const board=(bg,fg='#f4f6f4',r=.09)=>{ const rr=Math.min(W_,H_)*r, b=Math.min(W_,H_)*.028;
    c.fillStyle=bg; c.beginPath(); c.roundRect(0,0,W_,H_,rr); c.fill(); c.strokeStyle=fg; c.lineWidth=b; c.beginPath(); c.roundRect(b*1.3,b*1.3,W_-b*2.6,H_-b*2.6,rr*.75); c.stroke(); };
  const shield=(num,x,y,sz)=>{                                  // tarcza Interstate
    const path=()=>{ c.beginPath(); c.moveTo(x-sz*.5,y-sz*.36); c.quadraticCurveTo(x-sz*.56,y+sz*.24,x,y+sz*.52); c.quadraticCurveTo(x+sz*.56,y+sz*.24,x+sz*.5,y-sz*.36);
      c.quadraticCurveTo(x+sz*.3,y-sz*.3,x+sz*.18,y-sz*.44); c.quadraticCurveTo(x,y-sz*.34,x-sz*.18,y-sz*.44); c.quadraticCurveTo(x-sz*.3,y-sz*.3,x-sz*.5,y-sz*.36); c.closePath(); };
    c.save(); path(); c.fillStyle='#1f4f9e'; c.fill(); c.clip(); c.fillStyle='#b9202c'; c.fillRect(x-sz,y-sz,sz*2,sz*.76); c.restore();
    path(); c.strokeStyle='#fff'; c.lineWidth=sz*.045; c.stroke(); txt(num,x,y+sz*.08,sz*.44,'#fff',sz*.8,800);
  };
  const arrow=(x,y,l,ang)=>{ c.save(); c.translate(x,y); c.rotate(ang); c.fillStyle='#fff'; c.beginPath(); c.moveTo(0,l*.5); c.lineTo(-l*.3,l*.08); c.lineTo(-l*.09,l*.08); c.lineTo(-l*.09,-l*.5); c.lineTo(l*.09,-l*.5); c.lineTo(l*.09,l*.08); c.lineTo(l*.3,l*.08); c.closePath(); c.fill(); c.restore(); };
  const green='#046a3b';
  if (q.t==='curve'){ c.translate(W_/2,H_*.5); c.rotate(Math.PI/4); const d=W_*.69; c.fillStyle='#f6c316'; c.beginPath(); c.roundRect(-d/2,-d/2,d,d,d*.07); c.fill(); c.strokeStyle='#111'; c.lineWidth=d*.035; c.strokeRect(-d*.45,-d*.45,d*.9,d*.9); c.setTransform(1,0,0,1,0,0);
    const m_=q.a[0]==='R'?1:-1, x=W_/2; c.strokeStyle='#111'; c.lineWidth=W_*.075; c.lineCap='butt'; c.beginPath(); c.moveTo(x-m_*W_*.1,H_*.6); c.lineTo(x-m_*W_*.1,H_*.46); c.quadraticCurveTo(x-m_*W_*.1,H_*.35,x+m_*W_*.07,H_*.34); c.stroke();
    c.fillStyle='#111'; c.beginPath(); c.moveTo(x+m_*W_*.2,H_*.34); c.lineTo(x+m_*W_*.05,H_*.23); c.lineTo(x+m_*W_*.05,H_*.45); c.fill(); txt(q.a[1]+' MPH',x,H_*.71,H_*.13,'#111',W_*.5,800); }
  else if (q.t==='jp'){ board('#046a3b'); txt(q.a[0],W_*.3,H_*.36,H_*.34); txt(q.a[1],W_*.68,H_*.36,H_*.23,'#fff',W_*.54); txt(q.a[2],W_*.68,H_*.62,H_*.17); arrow(W_*.3,H_*.78,H_*.26,0); arrow(W_*.72,H_*.82,H_*.2,0); }
  else if (q.t==='screen'){ const n=+q.a[0], g_=c.createLinearGradient(0,0,W_,H_); const C=[['#1a0b33','#c2185b'],['#021a2b','#0fa3b1'],['#2b0504','#d9480f'],['#08130a','#1f9d55']][n];
    g_.addColorStop(0,C[0]); g_.addColorStop(1,C[1]); c.fillStyle=g_; c.fillRect(0,0,W_,H_);
    txt(['SPLIT','QUAPOUCH','渋谷の夜','RIDE SAFE'][n],W_/2,H_*.45,H_*.3,'#fff',W_*.9,800); txt(['RIDE THE LINE','quapouch.pl','SHIBUYA NIGHT','LOOK TWICE'][n],W_/2,H_*.75,H_*.13,'#ffe9a8');
    c.fillStyle='rgba(0,0,0,.16)'; for (let y=0;y<H_;y+=4) c.fillRect(0,y,W_,1); }
  else if (q.t==='dest'){ board(green); shield(q.a[0],W_*.15,H_*.3,H_*.36); txt('NORTH',W_*.62,H_*.17,H_*.13); txt(q.a[1],W_*.62,H_*.4,H_*.25,'#fff',W_*.68);
    txt(q.a[2]+' MILES',W_*.62,H_*.62,H_*.15); arrow(W_*.3,H_*.83,H_*.22,0); arrow(W_*.72,H_*.83,H_*.22,0); }
  else if (q.t==='tunnel'){ board(green); txt('Lone Star Tunnel',W_/2,H_*.3,H_*.23); txt(q.a[0],W_/2,H_*.57,H_*.2); txt('HEADLIGHTS ON',W_/2,H_*.82,H_*.13,'#ffd84a'); }
  else if (q.t==='gas'){ board(green); txt('Gas - Food',W_/2,H_*.3,H_*.24); txt(q.a[0],W_*.45,H_*.58,H_*.2); arrow(W_*.83,H_*.6,H_*.3,-Math.PI*.25);
    c.fillStyle='#f4c81e'; c.fillRect(W_*.28,H_*.74,W_*.44,H_*.18); txt('EXIT ONLY',W_/2,H_*.835,H_*.13,'#111'); }
  else if (q.t==='warn'){ c.translate(W_/2,H_/2); c.rotate(Math.PI/4); c.fillStyle='#f6c316'; const d=W_*.68; c.beginPath(); c.roundRect(-d/2,-d/2,d,d,d*.07); c.fill(); c.strokeStyle='#111'; c.lineWidth=d*.03; c.strokeRect(-d*.45,-d*.45,d*.9,d*.9); c.setTransform(1,0,0,1,0,0);
    txt(q.a[0],W_/2,H_*.42,H_*.14,'#111',W_*.72,800); txt(q.a[1],W_/2,H_*.6,H_*.14,'#111',W_*.72,800); }
  else if (q.t==='lights'){ board('#f4f4ef','#111'); txt('TURN ON',W_/2,H_*.32,H_*.26,'#111'); txt('HEADLIGHTS',W_/2,H_*.68,H_*.26,'#111'); }
  else if (q.t==='services'){ board('#17459a'); txt('GAS  FOOD  LODGING',W_/2,H_*.22,H_*.14);
    for (let i=0;i<3;i++){ c.fillStyle='#fff'; c.fillRect(W_*(.1+i*.29),H_*.36,W_*.22,H_*.3); txt(['TEXCO','BIG JOE','STAR'][i],W_*(.21+i*.29),H_*.51,H_*.13,['#c0121f','#a4560d','#4a1d8f'][i],W_*.2,800); }
    txt('NEXT RIGHT  '+q.a[0],W_/2,H_*.82,H_*.13); }
  else if (q.t==='limit'){ board('#f4f4ef','#111'); txt('SPEED',W_/2,H_*.17,H_*.15,'#111'); txt('LIMIT',W_/2,H_*.34,H_*.15,'#111'); txt(q.a[0],W_/2,H_*.68,H_*.42,'#111',W_*.9,800); }
  else { board(green,'#f4f6f4',.14); txt('MILE',W_/2,H_*.2,H_*.15); txt(q.a[0][0],W_/2,H_*.4,H_*.22); txt(q.a[0][1],W_/2,H_*.62,H_*.22); txt(q.a[0][2]||'',W_/2,H_*.84,H_*.22); }
  e=texture(cv,false); signCache.set(key,e);
  if (signCache.size>48){ const old=signCache.keys().next().value; gl.deleteTexture(signCache.get(old)); signCache.delete(old); }
  return e;
}
const signProg=program(`
attribute vec3 aPos; attribute vec2 aUv; uniform mat4 uProj, uView; varying vec2 vUv; varying float vD;
void main(){ vUv=aUv; vD=length(aPos.xz)*.42; gl_Position=uProj*uView*vec4(aPos,1.); }`, `
precision mediump float; uniform sampler2D uTex; uniform vec3 uFog; uniform float uDensity; varying vec2 vUv; varying float vD;
void main(){ vec4 t=texture2D(uTex,vUv); if (t.a<.5) discard;
  float f=1.-exp(-pow(vD*uDensity,2.));
  gl_FragColor=vec4(mix(t.rgb*.8, uFog, clamp(f,0.,1.)),1.); }`);
const SP={pos:gl.getAttribLocation(signProg,'aPos'), uv:gl.getAttribLocation(signProg,'aUv')};
const SU={}; for (const n of ['uProj','uView','uTex','uFog','uDensity']) SU[n]=gl.getUniformLocation(signProg,n);
const signBuf=gl.createBuffer(), signData=new Float32Array(30);
function drawSigns(proj,vm){
  const p=player; if (!roadSigns.length) return;
  gl.useProgram(signProg);
  for (let i=0;i<4;i++) gl.disableVertexAttribArray(i);
  gl.bindBuffer(gl.ARRAY_BUFFER,signBuf); gl.enableVertexAttribArray(SP.pos); gl.enableVertexAttribArray(SP.uv);
  gl.vertexAttribPointer(SP.pos,3,gl.FLOAT,false,20,0); gl.vertexAttribPointer(SP.uv,2,gl.FLOAT,false,20,12);
  gl.uniformMatrix4fv(SU.uProj,false,proj); gl.uniformMatrix4fv(SU.uView,false,vm);
  gl.uniform3fv(SU.uFog,env.fog); gl.uniform1f(SU.uDensity,env.density); gl.uniform1i(SU.uTex,0); gl.activeTexture(gl.TEXTURE0);
  for (const q of roadSigns){
    const ds=q.s-p.s; if (ds<-3 || ds>FAR-35) continue;
    const x=at(CX,ds)+q.x-p.x, y=at(CY,ds)+q.y, z=-ds, a=x-q.w/2, b=x+q.w/2, lo=y-q.h/2, hi=y+q.h/2;
    const [ax,az]=[a,z], [bx,bz]=[b,z];
    signData.set([ax,lo,az,0,1, bx,lo,bz,1,1, bx,hi,bz,1,0, ax,lo,az,0,1, bx,hi,bz,1,0, ax,hi,az,0,0]);
    gl.bindTexture(gl.TEXTURE_2D,signTexture(q));
    gl.bufferData(gl.ARRAY_BUFFER,signData,gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES,0,6);
  }
  gl.disableVertexAttribArray(SP.pos); gl.disableVertexAttribArray(SP.uv);
}
function drawScene(proj,vm,mir){
  gl.useProgram(scene);
  for (const n in A) gl.enableVertexAttribArray(A[n]);
  gl.uniformMatrix4fv(U.uProj,false,proj); gl.uniformMatrix4fv(U.uView,false,vm);
  gl.uniform3f(U.uSun,.4,.82,.41); gl.uniform3fv(U.uSunCol,env.sun); gl.uniform3fv(U.uAmb,env.amb);
  gl.uniform3fv(U.uFog,env.fog); gl.uniform1f(U.uDensity,env.density);
  gl.uniform1f(U.uMir,mir); gl.uniform1f(U.uHead,env.night*1.5); gl.uniform1f(U.uCone,rp?0:1); gl.uniform1f(U.uBeam,player.beam); gl.uniform1f(U.uLaneOff,(sections[secAt(player.s)].n%2)*.5); gl.uniform1f(U.uGlow,env.glow);
  gl.uniform3f(U.uTint,1,1,1); gl.uniform1f(U.uYaw,0); gl.uniform3f(U.uOff,0,0,0); gl.uniformMatrix3fv(U.uRot,false,IDENT3); gl.uniform1f(U.uFill,rp?.2:0);
  gl.uniform1i(U.uAsph,7); gl.uniform1i(U.uCarTex,1); gl.uniform2f(U.uScroll, player.s%2890, player.x); gl.uniform1f(U.uRoad,1); roadMesh.draw(); gl.uniform1f(U.uRoad,0);
  const p=player, blink=(time*2.8|0)%2===0;
  for (const c of cars){
    const ds=c.s-p.s;
    if (ds<-BACK+6 || ds>FAR-30) continue;
    if (mir>0 ? ds<-9 && !rp : ds>2) continue;
    if (rp && c.hide) continue;
    { gl.uniform3f(U.uOff, at(CX,ds)+c.x-p.x, at(CY,ds), -ds);
      gl.uniform1f(U.uYaw, clamp((at(CX,ds+4)-at(CX,ds-4))/8,-.5,.5)); }
    gl.uniform3fv(U.uTint,c.color);
    const M=c.m; gl.uniform1f(U.uCar,1); M.body.draw(); gl.uniform1f(U.uCar,0);
    if (mir>0){
      if (env.night>.1) M.tail.draw();
      if (c.braking) M.brake.draw();
    } else if (env.night>.1) M.head.draw();
    if (c.blink && blink) (c.blink<0?M.left:M.right).draw();
    if (M.red) ((time*4|0)%2 ? M.red : M.blue).draw();
  }
  if (mir>0) for (const o of oncoming){
    const ds=o.s-p.s; if (ds<-12 || ds>FAR-30) continue;
    const M=o.m;
    gl.uniform3f(U.uOff, at(CX,ds)-(halfAt(o.s)+6.5+o.lane*3.75)-p.x, at(CY,ds)-.03, -ds); gl.uniform1f(U.uYaw,Math.PI);
    gl.uniform3fv(U.uTint,o.color); gl.uniform1f(U.uCar,1); M.body.draw(); gl.uniform1f(U.uCar,0); M.head.draw();
  }
}
const wetProg=program(`
attribute vec3 aPos; attribute vec4 aCol; attribute vec2 aUv; uniform mat4 uProj, uView;
varying vec4 vCol; varying vec2 vUv; varying vec3 vP;
void main(){ vCol=aCol; vUv=aUv; vP=aPos; gl_Position=uProj*uView*vec4(aPos,1.); }`, `
precision mediump float; varying vec4 vCol; varying vec2 vUv; varying vec3 vP;
uniform float uShadow, uScroll;
void main(){
  if (uShadow > 1.5) {                     // plama światła
    float k = max(1. - length(vUv), 0.);
    gl_FragColor = vec4(vCol.rgb*vCol.a*k*k, 1.); return;
  }
  if (uShadow > .5) {                      // miękki cień (okluzja) pod nadwoziem
    vec2 q = abs(vUv);
    gl_FragColor = vec4(0.,0.,0., vCol.a*(1.-smoothstep(.45,1.,q.x))*(1.-smoothstep(.6,1.,q.y)));
    return;
  }
  float across = max(1. - abs(vUv.x), 0.);
  float z = mod(uScroll - vP.z, 289.);
  float ripple = .62 + .38*sin(z*5.3 + sin(z*1.7)*3. + vP.x*9.);   // woda łamie odbicie
  float k = across*across*smoothstep(0.,.07,vUv.y)*pow(max(1.-vUv.y,0.),1.6)*ripple;
  gl_FragColor = vec4(vCol.rgb*vCol.a*k, 1.);
}`);
const WA={p:gl.getAttribLocation(wetProg,'aPos'), c:gl.getAttribLocation(wetProg,'aCol'), t:gl.getAttribLocation(wetProg,'aUv')};
const WU={}; for (const n of ['uProj','uView','uShadow','uScroll']) WU[n]=gl.getUniformLocation(wetProg,n);
const wetBuf=gl.createBuffer(), wetData=new Float32Array(9*6*240);
function drawWet(proj,vm){
  const p=player; let n=0;
  const quad4=(P,uv,col,a)=>{ for (const i of [0,1,2,0,2,3]) wetData.set([P[i][0],P[i][1],P[i][2],col[0],col[1],col[2],a,uv[i][0],uv[i][1]], n++*9); };
  const vis=cars.filter(c=>c.s-p.s>-BACK+6 && c.s-p.s<FAR-40 && !(rp && c.hide));
  const pt=(ds,x,y)=>[at(CX,ds)+x-p.x, at(CY,ds)+y, -ds];
  for (const c of vis){                    // cienie
    const ds=c.s-p.s, w=c.m.w/2+.35, l=c.m.len/2+.45;
    quad4([pt(ds-l,c.x-w,.02),pt(ds-l,c.x+w,.02),pt(ds+l,c.x+w,.02),pt(ds+l,c.x-w,.02)], [[-1,-1],[1,-1],[1,1],[-1,1]], [0,0,0], .8);
  }
  const shadows=n;
  for (const c of vis){                    // odbicia: od auta w stronę patrzącego
    const rear=c.s-p.s-c.m.len/2;
    if (rear<-2) continue;
    const len=Math.min(4+rear*.4, 20)*(c.braking?1.25:1);
    const streak=(x,width,col,a)=>{
      const d0=rear-.05, dm=rear-len*.5, d1=rear-len;
      quad4([pt(d0,x-width,.025),pt(d0,x+width,.025),pt(dm,x+width*1.3,.025),pt(dm,x-width*1.3,.025)], [[-1,0],[1,0],[1,.5],[-1,.5]], col, a);
      quad4([pt(dm,x-width*1.3,.025),pt(dm,x+width*1.3,.025),pt(d1,x+width*1.6,.025),pt(d1,x-width*1.6,.025)], [[-1,.5],[1,.5],[1,1],[-1,1]], col, a);
    };
    for (const side of [-1,1]){
      streak(c.x+side*(c.m.w/2-.22), .2, c.braking?[1,.07,.04]:[.85,.03,.03], c.braking?1.1:.6);
      if (c.blink===side && (time*2.8|0)%2===0) streak(c.x+side*(c.m.w/2-.08), .24, [1,.55,.05], .6);
    }
  }
  const streaks=n;
  const pool=(ds,x,w,l,col,a)=>quad4([pt(ds-l,x-w,.03),pt(ds-l,x+w,.03),pt(ds+l,x+w,.03),pt(ds+l,x-w,.03)], [[-1,-1],[1,-1],[1,1],[-1,1]], col, a);
  for (const c of vis) if (c.type==='police') pool(c.s-p.s, c.x+((time*4|0)%2?-1:1), 5, 11, (time*4|0)%2?[1,.08,.06]:[.1,.25,1], .55);
  for (let s=Math.ceil((p.s-20)/LAMP_STEP)*LAMP_STEP; s<p.s+220; s+=LAMP_STEP) if (lampZone(s) && !tunnelAt(s,30)) { pool(s-p.s, halfAt(s)-2, 8, 17, COLD, .3); pool(s+28-p.s, 2-halfAt(s+20), 8, 17, COLD, .3); }
  for (let s=Math.ceil((p.s-20)/36)*36; s<p.s+220; s+=36) if (shibAt(s)) pool(s-p.s, halfAt(s)-.5, 9, 18, [1,.72,.42], .3);
  for (let s=Math.floor((p.s-10)/14)*14; s<p.s+200; s+=14) if (tunnelAt(s) && s>=p.s-20) pool(s-p.s, 0, halfAt(s), 7, [1,.62,.25], .2);
  if (!TEST) for (let s=Math.ceil((p.s-60-STATION0)/STATION_GAP)*STATION_GAP+STATION0; s<p.s+260; s+=STATION_GAP) pool(s-p.s, halfAt(s)+8, 13, 24, [.82,.9,1], .34);
  if (!n) return;
  gl.useProgram(wetProg);
  for (let i=0;i<4;i++) gl.disableVertexAttribArray(i);
  gl.bindBuffer(gl.ARRAY_BUFFER,wetBuf); gl.bufferData(gl.ARRAY_BUFFER,wetData.subarray(0,n*9),gl.DYNAMIC_DRAW);
  for (const [a,size,off] of [[WA.p,3,0],[WA.c,4,12],[WA.t,2,28]]){ gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,size,gl.FLOAT,false,36,off); }
  gl.uniformMatrix4fv(WU.uProj,false,proj); gl.uniformMatrix4fv(WU.uView,false,vm); gl.uniform1f(WU.uScroll,p.s%2890);
  gl.enable(gl.BLEND); gl.depthMask(false);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(WU.uShadow,1); gl.drawArrays(gl.TRIANGLES,0,shadows);
  gl.blendFunc(gl.ONE,gl.ONE); gl.uniform1f(WU.uShadow,0); gl.drawArrays(gl.TRIANGLES,shadows,streaks-shadows);
  gl.uniform1f(WU.uShadow,2); gl.drawArrays(gl.TRIANGLES,streaks,n-streaks);
  for (const a of [WA.p,WA.c,WA.t]) gl.disableVertexAttribArray(a);
  gl.depthMask(true); gl.disable(gl.BLEND);
}
function drawGlows(proj,vm,mirror,vh){
  let n=0; const p=player;
  const add=(x,y,z,col,size)=>{ if (n<512) glowData.set([x,y,z,col[0],col[1],col[2],size], n++*7); };
  if (mirror) for (const c of cars){                    // reflektory aut z tyłu rażą w lusterkach
    let ds=c.s-p.s; if (c.chase) ds=Math.max(ds,-BACK+10); if (ds>-3 || ds<-BACK+6) continue;
    const x=at(CX,ds)+c.x-p.x, y=at(CY,ds)+.72, z=ds+c.m.len/2+.1, near=clamp(1+ds/70,.35,1);
    for (const side of [-1,1]) add(x+side*(c.m.w/2-.34),y,z,[1*near,.95*near,.8*near],2.6);
    if (c.type==='police'){ const red=(time*4|0)%2; add(x+(red?-.36:.36),y+.9,z-c.m.len/2,red?[1,.05,.04]:[.08,.25,1],3.4); }
  }
  if (mirror) for (let s=Math.ceil((p.s-BACK+8)/LAMP_STEP)*LAMP_STEP; s<p.s-6; s+=LAMP_STEP) if (lampZone(s) && !tunnelAt(s,30)){
    const ds=s-p.s; add(at(CX,ds)+halfAt(s)+1.3-p.x, at(CY,ds)+7.75, ds, COLD, 2.6);
  }
  if (!mirror) {
  for (const o of oncoming){                             // reflektory z naprzeciwka
    const ds=o.s-p.s; if (ds<-8 || ds>FAR-30 || tunnelAt(o.s,20) || tunnelAt(p.s)) continue;
    const M=o.m, x=at(CX,ds)-(halfAt(o.s)+6.5+o.lane*3.75)-p.x, y=at(CY,ds)+.7;
    for (const side of [-1,1]) add(x+side*(M.w/2-.34),y,-ds+M.len/2+.1,[.9,.86,.72],1.9);
  }
  for (let s=Math.ceil((p.s-(rp?40:5))/LAMP_STEP)*LAMP_STEP; s<p.s+FAR-30; s+=LAMP_STEP) if (lampZone(s) && !tunnelAt(s,30)){
    const ds=s-p.s; add(at(CX,ds)+halfAt(s)+1.3-p.x, at(CY,ds)+7.75, -ds, COLD, 3.2);
    add(at(CX,ds+28)-(halfAt(s+28)+1.3)-p.x, at(CY,ds+28)+7.75, -ds-28, COLD, 3.4);
  }
  for (const b of beacons) add(b[0],b[1],b[2],b[3],b[4]);
  for (const c of cars) if (c.type==='police'){
    const ds=c.s-p.s; if (ds<(rp?-40:-3) || ds>FAR-30) continue;
    const red=(time*4|0)%2;
    add(at(CX,ds)+c.x+(red?-.36:.36)-p.x, at(CY,ds)+1.62, -ds-.1, red?[1,.05,.04]:[.08,.25,1], 4.6);
  }
  for (const q of sparks){ const ds=q.s-p.s; add(at(CX,ds)+q.x-p.x, at(CY,ds)+q.y, -ds, [1,.62+Math.random()*.25,.2], .16+q.t*.2); }
  for (const c of cars){
    const ds=c.s-p.s; if (ds<(rp?-40:-3) || ds>FAR-30 || (rp && c.hide)) continue;
    const x=at(CX,ds)+c.x-p.x, y=at(CY,ds)+(c.m.ly||(c.type==='truck'?1.1:.85)), z=-ds+(c.m.zr||c.m.len/2)+.08, lx=c.m.lx||c.m.w/2-.22;
    for (const side of [-1,1]){
      add(x+side*lx,y,z,c.braking?[1,.08,.05]:[.55,.02,.02],c.braking?.9:.55);
      if (c.blink===side && (time*2.8|0)%2===0) add(x+side*(lx+.1),y+.02,z,[1,.55,.05],.8);
    }
  }
  }
  if (!n) return;
  gl.useProgram(glow); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); gl.depthMask(false);
  for (let i=0;i<4;i++) gl.disableVertexAttribArray(i);
  gl.bindBuffer(gl.ARRAY_BUFFER,glowBuf); gl.bufferData(gl.ARRAY_BUFFER,glowData.subarray(0,n*7),gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(GL_A.p); gl.vertexAttribPointer(GL_A.p,3,gl.FLOAT,false,28,0);
  gl.enableVertexAttribArray(GL_A.c); gl.vertexAttribPointer(GL_A.c,4,gl.FLOAT,false,28,12);
  gl.uniformMatrix4fv(GL_U.proj,false,proj); gl.uniformMatrix4fv(GL_U.view,false,vm);
  gl.uniform1f(GL_U.px, mirror?(vh||MH)*.85:glc.height*.85);
  gl.drawArrays(gl.POINTS,0,n);
  gl.disableVertexAttribArray(GL_A.p); gl.disableVertexAttribArray(GL_A.c);
  gl.depthMask(true); gl.disable(gl.BLEND);
}
const FEEL={x:0,y:0,roll:0,pitch:0,wob:0,tuck:0};
function computeFeel(){
  const p=player, k=state==='play'||state==='hold'?cfg.fx:0;
  const up=1-.65*clamp(p.tuck,0,1);                                  // za szybą wieje mniej
  const wind=smooth((p.v-48)/28)*(.55+up*.75);
  FEEL.wob=smooth((p.v-73)/7)*Math.sin(time*39)*k;                   // 11: trzepotanie kierownicy
  FEEL.x=(p.wbx*wind*.5 + p.punch*.9 + FEEL.wob*.12)*k;
  FEEL.y=(p.wby*wind*.4 + p.bump*1.2)*k;
  FEEL.roll=(p.wbx*wind*.006 + p.punch*.035 + FEEL.wob*.004)*k;
  FEEL.pitch=(p.wby*wind*.006 + p.bump*.05 + p.gz*.014)*k;
}
/* ---------- garaż i wygląd ---------- */
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const VINYLS=['Brak','Ostrza','Odłamki','Tribal','Wyścigowe'];
const LOOK_DEF={vinyl:0, vinylColor:'#0b0c0f', screenOp:35, screenColor:'#232833', paint:'#1c1d21', finish:0, glove:'#1e2026', helmet:'#111216', keyText:'SPLIT', keyColor:'#c41628', dashColor:'#4fc3ff', dashType:0, tribal:'#e9ebf0', exhaust:1};
for (const k in LOOK_DEF) if (cfg[k]===undefined) cfg[k]=LOOK_DEF[k];
if (!(cfg.vinyl<VINYLS.length)) cfg.vinyl=0;
if (cfg.dashType>1) cfg.dashType=1;
const SW=['#1c1d21','#e9ebf0','#c41628','#ff7a00','#ffd400','#19a35b','#1463ff','#7a2cff'];
// [klucz, etykieta, typ, opcje, widok w garażu]
const LOOK=[
  ['paint','Lakier','color',null,'bike'],
  ['finish','Wykończenie','pick',['Połysk','Mat','Carbon'],'bike'],
  ['vinyl','Malowanie (vinyl)','pick',VINYLS,'bike'],
  ['vinylColor','Kolor vinylu','color',null,'bike'],
  ['screenOp','Szyba – przyciemnienie','range',[0,100],'cockpit'],
  ['screenColor','Kolor szyby','color',null,'cockpit'],
  ['exhaust','Wydech','pick',['Seryjny','Sportowy (lewy i prawy)','Przelotowy (pod ogonem)'],'bike'],
  ['tribal','Kolor tribala na bluzie','color',null,'cockpit'],
  ['helmet','Kask','color',null,'bike'],
  ['dashType','Zegary','pick',['Analogowe','Cyfrowe TFT'],'cockpit'],
  ['dashColor','Podświetlenie zegarów','color',null,'cockpit'],
  ['keyText','Napis na breloku','text',null,'cockpit'],
  ['keyColor','Kolor breloka','color',null,'cockpit'],];
const garage={view:'bike', spin:.9, drag:null};
function applyLook(){ dashFace=null; phoneT=0; tftT=0; }
function lookControls(box){
  for (const [key,label,type,opts,view] of LOOK){
    const row=document.createElement('div'); row.className='opt'; row.dataset.look=key;
    row.innerHTML='<span>'+label+'</span><div></div>'; const d=row.lastChild;
    const set=v=>{ cfg[key]=v; garage.view=view; saveCfg(); applyLook(); syncLook(); };
    if (type==='color'){
      for (const c of SW){ const b=document.createElement('button'); b.type='button'; b.className='sw'; b.style.background=c; b.dataset.v=c; b.setAttribute('aria-label',label+' '+c); b.onclick=()=>set(c); d.appendChild(b); }
      const i=document.createElement('input'); i.type='color'; i.setAttribute('aria-label',label+' – dowolny kolor'); i.oninput=()=>set(i.value); d.appendChild(i);
    } else if (type==='range'){
      const i=document.createElement('input'); i.type='range'; i.min=opts[0]; i.max=opts[1]; i.step=5; i.setAttribute('aria-label',label); i.oninput=()=>set(+i.value); d.appendChild(i);
    } else if (type==='pick'){
      opts.forEach((o,n)=>{ const b=document.createElement('button'); b.type='button'; b.className='pk'; b.textContent=o; b.dataset.v=n; b.onclick=()=>set(n); d.appendChild(b); });
    } else {
      const i=document.createElement('input'); i.type='text'; i.maxLength=8; i.setAttribute('aria-label',label+', do 8 znaków');
      i.oninput=()=>{ const v=i.value.toUpperCase().replace(/[^A-ZĄĆĘŁŃÓŚŹŻ0-9 .!-]/g,'').slice(0,8); i.value=v; set(v); }; d.appendChild(i);
    }
    box.appendChild(row);
  }
}
function syncLook(){
  for (const row of document.querySelectorAll('[data-look]')){
    const v=cfg[row.dataset.look];
    for (const b of row.querySelectorAll('button')) b.classList.toggle('on', String(b.dataset.v)===String(v));
    const i=row.querySelector('input'); if (i && i!==document.activeElement) i.value=v;
  }
}
function openGarage(){
  sound.init(); stopReplay(); reset(); player.v=0; cars=[]; popups=[]; state='garage'; garage.view='bike';
  $('start').hidden=true; $('end').hidden=true; $('cfg').hidden=true; $('garage').hidden=false; document.body.classList.add('garage'); syncLook();
}
function closeGarage(){ $('garage').hidden=true; document.body.classList.remove('garage'); }
// podest: walec z jasnym pierścieniem, liczony raz
const podium=(()=>{ const m=new Mesh(2600), N=56, P=(a,r,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
  for (let i=0;i<N;i++){ const a=i/N*6.2832, b=(i+1)/N*6.2832, n=[Math.cos((a+b)/2),0,Math.sin((a+b)/2)], up=[0,1,0];
    const q=(A,B,C,D,col,nor,em)=>{ for (const v of [A,B,C,A,C,D]) m.v(v,col,nor,em,0); };
    const RING=[[0,.025],[.45,.035],[.8,.06],[1.05,.085],[1.3,.1]];          // miękki cień pod motocyklem
    for (let k=0;k<4;k++){ const [r0,c0]=RING[k], [r1,c1]=RING[k+1], A0=[c0,c0*1.1,c0*1.45], A1=[c1,c1*1.1,c1*1.45];
      for (const [p,c] of [[P(a,r0,.14),A0],[P(a,r1,.14),A1],[P(b,r1,.14),A1],[P(a,r0,.14),A0],[P(b,r1,.14),A1],[P(b,r0,.14),A0]]) m.v(p,c,up,0,0); }
    q(P(a,1.3,.141),P(a,1.38,.141),P(b,1.38,.141),P(b,1.3,.141),[.55,.75,1],up,1);
    q(P(a,1.38,0),P(a,1.38,.14),P(b,1.38,.14),P(b,1.38,0),[.07,.08,.1],n,0);
    q(P(a,1.38,0),P(a,4.5,0),P(b,4.5,0),P(b,1.38,0),[.035,.04,.055],up,0);
  }
  return m.upload(); })();
const PLATE_LOW=[-.135,.022];                             // [y, z]: przy puszce pod ogonem tablica wisi niżej
const plateMesh=(dy,dz)=>{                                // czerwone Q z siatki pikseli, na płaszczyźnie tablicy
  const N=40, cv=canvasOf(N,N), c=cv.getContext('2d'); c.scale(N/48,N/48); const m=new Mesh(N*N*6);
  const C=[0,.2007+dy,.9695+dz], NR=[0,.497,.868], UP=[0,.868,-.497], size=.105;
  for (let j=0;j<N;j++) for (let i=0;i<N;i++){ if (!c.isPointInPath(Q_PATH,(i+.5)*48/N,(j+.5)*48/N)) continue;
    const P=(u,v)=>{ const x=-((i+u)/N-.5)*size, y=(.5-(j+v)/N)*size; return [C[0]+x, C[1]+UP[1]*y+NR[1]*.004, C[2]+UP[2]*y+NR[2]*.004]; };
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) m.v(P(u,v),[2.2,.12,.18],NR,1,0); }
  return m.upload(); };
const PLATES=[plateMesh(0,0), plateMesh(...PLATE_LOW)];
const bikePaint = () => cfg.paint;
const bikeFinish = () => cfg.finish;
const vinylCache={};
function vinylCanvas(id){
  const cv=canvasOf(1024,1024), c=cv.getContext('2d'); c.fillStyle='#000'; c.fillRect(0,0,1024,1024);
  const S=(z,y)=>[(z+.9)/1.95*1024, (.56-y)*512], T=(z,x)=>[(z+.9)/1.95*1024, 512+(x+.4)/.8*512];
  const A='#f00', B='#0f0';
  const poly=(col,pts,map=S)=>{ c.fillStyle=col; c.beginPath(); pts.forEach((q,i)=>c[i?'lineTo':'moveTo'](...map(...q))); c.closePath(); c.fill(); };
  const top=(col,pts)=>{ poly(col,pts,T); poly(col,pts.map(([z,x])=>[z,-x]),T); };     // z góry, symetrycznie
  if (id===1){                                   // ostrza: ząbkowane kły od dołu z przodu ku ogonowi
    poly(B,[[-.82,-.02],[-.3,-.06],[-.42,0],[.05,.05],[-.12,.08],[.5,.28],[.0,.17],[.06,.22],[-.4,.1],[-.3,.16],[-.82,.1]]);
    poly(A,[[-.75,-.36],[-.1,-.3],[-.28,-.22],[.3,-.12],[.02,-.08],[.62,.16],[1.02,.4],[.45,.24],[.55,.34],[-.05,.02],[.06,.0],[-.45,-.1],[-.3,-.16],[-.75,-.2]]);
    poly(A,[[-.86,.06],[-.45,.14],[-.55,.17],[-.2,.3],[-.6,.22],[-.86,.2]]);
    poly(A,[[.4,.3],[1.02,.5],[.95,.56],[.55,.44],[.62,.42]]);
    top(B,[[-.85,.05],[-.3,.16],[-.45,.17],[.1,.2],[-.55,.24]]); top(A,[[-.8,.02],[-.2,.07],[-.4,.09],[.15,.13],[-.5,.15],[-.8,.09]]); top(A,[[.45,.02],[.95,.09],[.7,.1],[1.0,.14],[.55,.1]]);
  } else if (id===2){                            // odłamki: ukośne bloki jak w oklejaniu torowym
    const slash=(col,z,y,w,h,k=.22)=>poly(col,[[z,y],[z+w,y],[z+w+k,y+h],[z+k+w*.45,y+h],[z+k+w*.35,y+h*.7],[z+k*.7,y+h*.7]]);
    slash(B,-.72,-.4,.3,.42); slash(A,-.45,-.4,.16,.55); slash(A,-.22,-.4,.07,.3); slash(B,-.08,-.34,.12,.34); slash(A,.1,-.2,.05,.3);
    slash(A,-.95,-.05,.2,.34,.3); slash(B,-.62,.12,.09,.22); slash(B,.42,.08,.18,.46,.3); slash(A,.66,.08,.14,.46,.3); slash(A,.88,.3,.06,.26);
    for (const [z,y] of [[-.2,.06],[-.02,.14],[.16,.22]]) slash(A,z,y,.05,.05,.04);
    top(A,[[-.82,.02],[-.4,.1],[-.52,.1],[-.25,.18],[-.6,.18],[-.82,.1]]); top(B,[[-.3,.0],[.05,.09],[-.05,.09],[.12,.14],[-.2,.12]]); top(A,[[.5,.0],[.85,.07],[.75,.07],[1.0,.12],[.62,.1]]);
  } else if (id===3){                            // tribal: płomienie z ostrymi końcami
    const flame=(map,col,x0,y0,x1,y1,x2,y2,w)=>{ const P=map(x0,y0), Q=map(x1,y1), R=map(x2,y2); c.fillStyle=col; c.beginPath(); c.moveTo(...P);
      c.quadraticCurveTo(Q[0],Q[1]-w,...R); c.quadraticCurveTo(Q[0],Q[1]+w*.15,...P); c.closePath(); c.fill(); };
    for (const f of [[-.85,-.05,-.4,-.34,.1,-.1,46],[-.6,-.14,-.2,.12,.3,.1,40],[-.35,-.2,.0,-.34,.42,-.02,34],[-.8,.12,-.45,.32,-.05,.14,38],[-.1,.04,.15,-.1,.3,-.2,22],
                     [.3,.14,.6,.44,1.02,.42,40],[.35,.26,.6,.16,.9,.22,26],[.1,.1,.4,.34,.62,.42,20]]) flame(S,A,...f);
    flame(S,B,-.86,.04,-.5,-.14,-.15,.02,22); flame(S,B,.4,.2,.65,.32,.95,.34,18);
    for (const sx of [1,-1]){ flame(T,A,-.86,.03*sx,-.55,.2*sx,-.15,.11*sx,26); flame(T,A,-.55,.08*sx,-.2,.02*sx,.1,.1*sx,18); flame(T,A,.45,.02*sx,.7,.15*sx,1.0,.07*sx,20); }
  } else if (id===4){                            // wyścigowe: ciemny dół, płyta numerowa, lampasy
    poly(A,[[-.9,-.44],[.5,-.44],[.5,-.2],[-.1,-.16],[-.55,-.02],[-.9,0]]);
    poly(B,[[-.9,.02],[-.55,.0],[-.1,-.14],[.5,-.18],[.5,-.15],[-.1,-.1],[-.54,.045],[-.9,.06]]);
    poly(A,[[.3,.12],[1.02,.34],[1.02,.56],[.62,.56]]); poly(B,[[.27,.12],[.3,.12],[.62,.56],[.58,.56]]);
    poly(B,[[-.42,-.02],[-.14,-.06],[-.06,.12],[-.34,.16]]);
    poly(A,[[-.9,-.028],[.4,-.028],[.4,.028],[-.9,.028]],T); top(B,[[-.9,.04],[.4,.04],[.4,.052],[-.9,.052]]); poly(A,[[.45,-.05],[1.02,-.035],[1.02,.035],[.45,.05]],T);

  }
  return cv;
}
function bindVinyl(u){
  const id=cfg.vinyl|0;
  gl.activeTexture(gl.TEXTURE5); if (id){ gl.bindTexture(gl.TEXTURE_2D, vinylCache[id] || (vinylCache[id]=texture(vinylCanvas(id), true))); } gl.activeTexture(gl.TEXTURE0);
  const a=hex(cfg.vinylColor), b=a.map(v=>v*.45+.25), q=[0,0,0];
  gl.uniform1i(u.uVin,5); gl.uniform1f(u.uVinyl,id);
  gl.uniform3fv(u.uVinA, a); gl.uniform3fv(u.uVinB,b); gl.uniform3fv(u.uVinQ,q);
}
function drawShowBike(studio){                       // cały motocykl z lakierem, vinylem, tablicą i wydechem (garaż, powtórka)
  const f=bikeFinish(), m=replayMesh, ex=EXHAUSTS[cfg.exhaust|0];
  gl.uniform3f(U.uTint,1,1,1); gl.uniform1f(U.uCarbon,f===2?1:0); gl.uniform1f(U.uMatte,f===1?1:0);
  if (studio){ gl.uniform1f(U.uStudio,1); gl.uniform1f(U.uHead,1); }
  bindVinyl(U); gl.uniform1f(U.uBikePaint,1); gl.uniform3fv(U.uPaintCol,hex(bikePaint())); m.draw(); gl.uniform1f(U.uBikePaint,0);
  drawPlate(); if (ex) ex.draw();
  if (m.screen){                                  // szyba: półprzezroczysta, w wybranym kolorze
    const col=hex(cfg.screenColor), o=cfg.screenOp/100, key=cfg.screenColor+cfg.screenOp;
    if (m.screenKey!==key){ m.screenKey=key; for (const i of m.screenV) for (let k=0;k<3;k++) m.d[i*STRIDE+3+k]=.03+col[k]*(.35+.45*o); m.upload(); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(U.uFade,.85-.8*o);
    m.drawScreen(); gl.uniform1f(U.uFade,0); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  if (studio){ gl.uniform1f(U.uStudio,0); gl.uniform1f(U.uHead,0); }
  gl.uniform1f(U.uCarbon,0); gl.uniform1f(U.uMatte,0);
}
function drawPlate(){
  const low=(cfg.exhaust|0)===2 ? 1 : 0, m=replayMesh;
  if (m && m.plate && m.plateLow!==low){ m.plateLow=low; for (const [i,y,z] of m.plate){ m.d[i*STRIDE+1]=y+low*PLATE_LOW[0]; m.d[i*STRIDE+2]=z+low*PLATE_LOW[1]; } m.upload(); }
  PLATES[low].draw();
}
/* ---------- wydechy (wygląd): seryjny z modelu, sportowy podwójny, przelotowy pod zadupkiem ---------- */
const EXHAUSTS=(()=>{
  const TI=[.5,.5,.54], DARK=[.045,.045,.05], HOLE=[.008,.008,.01];
  const tube=(m,pts,r,col,sides=14)=>{                   // rura po łamanej, gładkie normalne
    const fr=[]; for (let i=0;i<pts.length;i++){
      const t=V3.norm(V3.sub(pts[Math.min(i+1,pts.length-1)],pts[Math.max(i-1,0)])), up=Math.abs(t[1])<.9?[0,1,0]:[1,0,0];
      const a=V3.norm(V3.cross(t,up)), b=V3.cross(t,a); fr.push([a,b]); }
    const ring=(i,k)=>{ const ang=k/sides*6.2832, [a,b]=fr[i], n=V3.add(V3.mul(a,Math.cos(ang)),V3.mul(b,Math.sin(ang))); return [V3.add(pts[i],V3.mul(n,typeof r==='function'?r(i):r)),n]; };
    for (let i=0;i<pts.length-1;i++) for (let k=0;k<sides;k++)
      for (const [ii,kk] of [[i,k],[i+1,k],[i+1,k+1],[i,k],[i+1,k+1],[i,k+1]]){ const [p,n]=ring(ii,kk); m.v(p,col,n,0,0); }
  };
  const cap=(m,c,dir,r,rim,col,sides=18)=>{               // denko z ciemnym otworem
    const t=V3.norm(dir), up=Math.abs(t[1])<.9?[0,1,0]:[1,0,0], a=V3.norm(V3.cross(t,up)), b=V3.cross(t,a);
    const P=(rr,k)=>V3.add(c,V3.add(V3.mul(a,Math.cos(k/sides*6.2832)*rr),V3.mul(b,Math.sin(k/sides*6.2832)*rr)));
    for (let k=0;k<sides;k++){
      for (const p of [P(r,k),P(r,k+1),P(rim,k+1),P(r,k),P(rim,k+1),P(rim,k)]) m.v(p,col,t,0,0);
      const inner=V3.sub(c,V3.mul(t,.02)); for (const p of [P(rim,k),P(rim,k+1),inner]) m.v(p,HOLE,t,0,0);
    }
  };
  const line=(a,b,n)=>Array.from({length:n+1},(_,i)=>V3.mix(a,b,i/n));
  const curve=(P,n)=>{ const out=[]; for (let s=0;s<P.length-1;s++) for (let i=0;i<n;i++){ const t=i/n, p0=P[Math.max(s-1,0)], p1=P[s], p2=P[s+1], p3=P[Math.min(s+2,P.length-1)];
      out.push([0,1,2].map(k=>.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t))); }
    out.push(P[P.length-1]); return out; };
  // wysoki tłumik: stożek wlotowy, puszka, obejma, karbonowy kołnierz i końcówka
  const can=(m,a,dir,len,r)=>{ const at=t=>V3.add(a,V3.mul(dir,t));
    tube(m,line(at(-.05),a,1),i=>.029+i*(r-.029),TI,20); tube(m,line(a,at(len),8),r,TI,20);
    tube(m,line(at(len*.16),at(len*.22),1),r+.004,DARK,20);
    tube(m,line(at(len),at(len+.02),1),i=>r+.002-i*.006,DARK,20); cap(m,at(len+.02),dir,r-.004,r*.56,DARK,20);
    tube(m,line(at(len+.012),at(len+.055),1),r*.5,TI,16); cap(m,at(len+.055),dir,r*.5,r*.4,TI,16); };
  const OUT=[.10,-.264,.14];                                // wylot kolektora z modelu — stąd idą wszystkie rury
  // sportowy: po jednym tłumiku z prawej i z lewej, wysoko przy zadupku
  const sport=new Mesh(16000);
  for (const sx of [1,-1]){
    const start=[sx*.182,-.17,.36], dir=V3.norm([sx*.06,.44,1]);
    const pts= sx>0 ? [OUT,[.13,-.245,.23],[.165,-.215,.30]] : [OUT,[.05,-.315,.18],[-.06,-.325,.22],[-.14,-.27,.28]];
    pts.push(V3.sub(start,V3.mul(dir,.045)), start);
    tube(sport,curve(pts,8),.029,TI);
    can(sport,start,dir,.34,.053);
  }
  // przelotowy: rura pod wahaczem i przed kołem do góry, owalna puszka pod ogonem (nad tablicą)
  const under=new Mesh(16000);
  tube(under,curve([OUT,[.13,-.21,.23],[.125,-.03,.31],[.11,.14,.40],[.06,.215,.52],[0,.225,.66],[0,.225,.73]],8),.029,TI);
  const oval=(m,rings,col,z0n)=>{ const N=28;               // rings: [z, półoś x, półoś y]; oś wzdłuż z
    const P=(i,k)=>{ const [z,rx,ry]=rings[i], a=k/N*6.2832, c=Math.cos(a), sn=Math.sin(a);
      return [[c*rx, .228+sn*ry, z], V3.norm([c*ry, sn*rx, 0])]; };
    for (let i=0;i<rings.length-1;i++) for (let k=0;k<N;k++)
      for (const [ii,kk] of [[i,k],[i+1,k],[i+1,k+1],[i,k],[i+1,k+1],[i,k+1]]){ const [p,n]=P(ii,kk); m.v(p,col,n,0,0); }
    const [z,rx,ry]=rings[rings.length-1];
    if (z0n) for (let k=0;k<N;k++) for (const q of [[0,.228,z],P(rings.length-1,k)[0],P(rings.length-1,k+1)[0]]) m.v(q,z0n,[0,0,1],0,0);
  };
  oval(under,[[.70,.035,.03],[.76,.082,.048],[.80,.09,.052]],TI);
  oval(under,[[.80,.09,.052],[.945,.092,.053]],DARK);
  oval(under,[[.945,.092,.053],[.97,.103,.061],[1.02,.104,.062],[1.045,.094,.054]],TI,[.34,.34,.37]);
  const tip=[-.036,.228,1.048];
  tube(under,line(tip,V3.add(tip,[0,0,.035]),1),.033,TI,18); cap(under,V3.add(tip,[0,0,.035]),[0,0,1],.033,.025,DARK,18);
  for (const x of [.035,.066]) cap(under,[x,.228,1.049],[0,0,1],.009,.004,DARK,10);          // nity osłony
  for (const sx of [-1,1]) tube(under,line([sx*.045,.18,.99],[sx*.045,.10,1.0],2),.008,DARK,8);   // wsporniki tablicy
  return [null, sport.upload(), under.upload()];
})();
const helmetMesh=new Mesh(14000);
/* ---------- kask wyścigowy: skorupa z wydłużonym tyłem, szczęka, duża szyba, spojler, wloty; liczony raz ---------- */
const HELMET=(()=>{
  const sm=x=>{ x=Math.min(Math.max(x,0),1); return x*x*(3-2*x); };
  const shape=(la,lo)=>{                                   // kierunek -> punkt skorupy (m); x bok, y góra, z przód
    const d=[Math.cos(la)*Math.cos(lo), Math.sin(la), Math.cos(la)*Math.sin(lo)];
    let x=d[0]*.132, y=d[1]*.15, z=d[2]*.158;
    const tail=sm((-d[2]-.15)/.75)*sm((d[1]+.05)/.55); z-=.04*tail; y+=.008*tail;          // wydłużony tył
    const chin=sm((d[2]-.3)/.55)*sm((-d[1]-.1)/.55); z+=.034*chin; y-=.01*chin; x*=1-.22*chin;  // wysunięta szczęka
    const top=sm((d[1]-.55)/.45); x*=1-.06*top;                                             // lekko zwężony czubek
    if (y<-.118) y=-.118+(y+.118)*.35;                                                       // płaski spód
    return [x,y,z];
  };
  const NL=26, NO=52, LA0=-1.02, LA1=1.5708, tris=[];      // [p,n,mat]  mat: 0 skorupa,1 szyba,2 czarne,3 napis
  const grid=[]; for (let i=0;i<=NL;i++){ grid.push([]); for (let j=0;j<=NO;j++) grid[i].push(shape(LA0+(LA1-LA0)*i/NL, j/NO*6.2832)); }
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const nrm=a=>{ const l=Math.hypot(...a)||1; return [a[0]/l,a[1]/l,a[2]/l]; };
  const gn=(i,j)=>{ const a=grid[Math.min(i+1,NL)][j%NO], b=grid[Math.max(i-1,0)][j%NO], c=grid[i][(j+1)%NO], d=grid[i][(j+NO-1)%NO];
    let n=nrm(crs(sub(c,d),sub(a,b))); const p=grid[i][j%NO]; if (n[0]*p[0]+n[1]*(p[1]+.02)+n[2]*p[2]<0) n=n.map(v=>-v); return n; };
  const visorAt=(i,j)=>{ const la=LA0+(LA1-LA0)*i/NL, lo=j/NO*6.2832, z=Math.cos(la)*Math.sin(lo), az=Math.atan2(Math.cos(la)*Math.cos(lo), z);
    return z>.2 && la>-.2 && la<.47 && Math.abs(az)<1.18; };
  for (let i=0;i<NL;i++) for (let j=0;j<NO;j++){
    const ic=i+.5, jc=j+.5, vis=visorAt(ic,jc), edge=!vis && (visorAt(ic+1,jc)||visorAt(ic-1,jc)||visorAt(ic,jc+1)||visorAt(ic,jc-1));
    const la=LA0+(LA1-LA0)*ic/NL, mat=vis?1:(edge||la<-.82)?2:0, k=vis?1.016:edge?1.008:1;
    for (const [a,b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]){ const p=grid[a][b%NO]; tris.push([[p[0]*k,p[1]*k,p[2]*k],gn(a,b),mat]); }
  }
  const surf=(la,lo,off)=>{ const p=shape(la,lo), q=shape(la+.01,lo), r=shape(la,lo+.01); let n=nrm(crs(sub(r,p),sub(q,p))); if (n[0]*p[0]+n[1]*p[1]+n[2]*p[2]<0) n=n.map(v=>-v); return [[p[0]+n[0]*off,p[1]+n[1]*off,p[2]+n[2]*off],n]; };
  const patch=(la,lo,dla,dlo,mat,off=.003)=>{ const P=[surf(la-dla,lo-dlo,off),surf(la-dla,lo+dlo,off),surf(la+dla,lo+dlo,off),surf(la+dla,lo-dlo,off)];
    for (const q of [0,1,2,0,2,3]) tris.push([P[q][0],P[q][1],mat]); };
  const F=Math.PI/2;
  patch(-.55,F,.12,.22,2,.004);                                       // wlot w szczęce
  for (const s of [-1,1]){ const lo=s>0?.2:Math.PI-.2; patch(.16,lo,.07,.06,2,.006); }   // mocowania szyby
  for (const s of [-1,1]){ patch(.55,F+s*1.35,.05,.18,2); }          // boczne wyloty
  // spojler: klin na tyle, przy czubku
  const sp=(x,y,z)=>[x*.132,y*.15,z*.158];
  const W=[[-.46,.5,-1.06],[.46,.5,-1.06],[.5,.6,-1.24],[-.5,.6,-1.24],[-.42,.34,-1.1],[.42,.34,-1.1],[.46,.46,-1.27],[-.46,.46,-1.27]].map(v=>sp(...v));
  for (const [a,b,c,d,n] of [[0,1,2,3,[0,1,-.25]],[4,7,6,5,[0,-1,.2]],[3,2,6,7,[0,.3,-1]],[0,3,7,4,[-1,0,0]],[1,5,6,2,[1,0,0]]])
    for (const q of [a,b,c,a,c,d]) tris.push([W[q],nrm(n),0]);
  // napis QUAPOUCH po obu stronach, czytany od przodu do tyłu jak na kaskach wyścigowych
  const word=['Q','U','A','P','O','U','C','H'], cols=word.length*6-1, span=1.45, step=span/cols, rh=step*1.25;
  const lonOf=(s,ph)=>Math.atan2(Math.cos(ph), s*Math.sin(ph));            // kąt od przodu -> długość geograficzna
  for (const s of [1,-1]) word.forEach((ch,n)=>{ const gl_=FONT[ch]; if (!gl_) return;
    for (let row=0;row<7;row++) for (let k=0;k<5;k++) if (gl_[row]>>(4-k)&1){
      const cc=n*6+k, ph=(c)=>1.05+(s>0?c:cols-c)*step, la=r=>.06-r*rh;
      const P=[surf(la(row),lonOf(s,ph(cc)),.004),surf(la(row),lonOf(s,ph(cc+1)),.004),surf(la(row+1),lonOf(s,ph(cc+1)),.004),surf(la(row+1),lonOf(s,ph(cc)),.004)];
      for (const q of [0,1,2,0,2,3]) tris.push([P[q][0],P[q][1],3]);
    }
  });
  return tris;
})();
function helmet(m,c,r,u,f,size){
  const base=hex(cfg.helmet), red=base[0]>.5 && base[1]<.3, ink=red?[.95,.95,.97]:[.95,.06,.09];
  const MAT=[[base,0,.85],[[.035,.05,.085],.05,.95],[[.025,.025,.03],0,.6],[ink,.3,0]];
  for (const [p,n,k] of HELMET){
    const w=[c[0]+(r[0]*p[0]+u[0]*p[1]+f[0]*p[2])*size, c[1]+(r[1]*p[0]+u[1]*p[1]+f[1]*p[2])*size, c[2]+(r[2]*p[0]+u[2]*p[1]+f[2]*p[2])*size];
    const nn=[r[0]*n[0]+u[0]*n[1]+f[0]*n[2], r[1]*n[0]+u[1]*n[1]+f[1]*n[2], r[2]*n[0]+u[2]*n[1]+f[2]*n[2]];
    const M_=MAT[k]; m.v(w,M_[0],nn,M_[1],M_[2]);
  }
}
function drawGarage(){
  const cw=glc.width, ch=glc.height, aspect=cw/ch, tall=aspect<1;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.disable(gl.SCISSOR_TEST); gl.viewport(0,0,cw,ch);
  gl.clearColor(.018,.024,.042,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.clearColor(0,0,0,1);
  gl.enable(gl.DEPTH_TEST); gl.useProgram(scene);
  for (const n in A) gl.enableVertexAttribArray(A[n]);
  const fov=tall?.95:.72, proj=mat(fov,aspect);
  if (tall) proj[9]=-.46; else proj[8]=Math.min(.45, $('garage').firstElementChild.offsetWidth/W);
  const dist=tall?Math.max(4.4, 1.35/(Math.tan(fov/2)*aspect)):4.1;
  gl.uniformMatrix4fv(U.uProj,false,proj); gl.uniformMatrix4fv(U.uView,false,lookAt([0,1.5,0],[0,.62,-dist]).vm);
  gl.uniform3f(U.uSun,.45,.72,.52); gl.uniform3f(U.uSunCol,.5,.62,.9); gl.uniform3f(U.uAmb,.3,.34,.46);
  gl.uniform3f(U.uFog,.018,.024,.042); gl.uniform1f(U.uDensity,.04); gl.uniform1f(U.uMir,1); gl.uniform1f(U.uHead,0); gl.uniform1f(U.uCone,0);
  gl.uniform1f(U.uGlow,1); gl.uniform1f(U.uYaw,0); gl.uniform1f(U.uRoad,0); gl.uniform1f(U.uCar,0); gl.uniform1f(U.uFill,.55);
  gl.uniform3f(U.uTint,1,1,1); gl.uniformMatrix3fv(U.uRot,false,IDENT3); gl.uniform3f(U.uOff,0,0,-dist); podium.draw();
  if (!garage.drag) garage.spin+=.004;
  const c=Math.cos(garage.spin), s=Math.sin(garage.spin);
  gl.uniform1f(U.uCar,1);
  if (replayMesh){
    gl.uniformMatrix3fv(U.uRot,false,[c,0,-s, 0,1,0, s,0,c]); gl.uniform3f(U.uOff,0,.14+.565,-dist);
    drawShowBike(true);
  }
  // kask na stojaku przed podestem
  helmetMesh.n=0; const hy=.2*Math.sin(garage.spin*.0)+.46, pos=[tall?-.62:-1.02,tall?.36:hy,-dist+(tall?1.5:1.25)], a=.9+Math.sin(time*.5)*.6;
  limb(helmetMesh,[pos[0],0,pos[2]],[pos[0],hy-.22,pos[2]],.05,.04,[.12,.13,.17]);
  helmet(helmetMesh,pos,[Math.cos(a),0,-Math.sin(a)],[0,1,0],[Math.sin(a),0,Math.cos(a)],1.45);
  gl.uniformMatrix3fv(U.uRot,false,IDENT3); gl.uniform3f(U.uOff,0,0,0); helmetMesh.upload(gl.DYNAMIC_DRAW).draw();
  gl.uniform1f(U.uCar,0); gl.uniform1f(U.uFill,0);
  g.clearRect(0,0,W,H);
}
/* ---------- cyfrowe zegary TFT (zamiast analogowych) ---------- */
const tft=canvasOf(480,288); let tftT=0;
function paintTFT(){
  const c=tft.getContext('2d'), p=player, W_=480, H_=288, acc=cfg.dashColor;
  const txt=(str,x,y,size,col,align='left',weight=800,max)=>{ c.font=`${weight} ${size}px system-ui,sans-serif`; c.textAlign=align; c.fillStyle=col; c.fillText(str,x,y,max); };
  c.fillStyle='#05070b'; c.beginPath(); c.roundRect(0,0,W_,H_,26); c.fill();
  c.strokeStyle='#2a2f3b'; c.lineWidth=8; c.stroke();
  // obroty: pasek po łuku jak w nowych BMW
  const rpm=p.rpm+Math.sin(time*67)*120*(p.rpm/RED_RPM)**2, N=45, red=15000;
  for (let i=0;i<N;i++){ const v=(i+1)/N*18000, x=20+i*9.8, h=14+34*Math.pow(i/N,1.6), y=74-28*Math.sin(i/N*1.5);
    c.fillStyle= v<=rpm ? (v>red?'#ff2f43':v>12500?'#ffd23f':acc) : v>red?'rgba(255,47,67,.25)':'rgba(255,255,255,.1)'; c.fillRect(x,y-h*.55,7,h); }
  for (let k=0;k<=18;k+=3) txt(k,20+k/18*(N-1)*9.8+3,98-28*Math.sin(k/18*1.5),15,'#8a93a8','center',700);
  if (p.rpm>14200 && (time*12|0)%2){ c.fillStyle='rgba(255,47,67,.85)'; c.fillRect(10,8,W_-20,8); }
  txt(Math.round(p.v*3.6),150,205,104,'#fff','center',800,190); txt('km/h',150,232,20,acc,'center');
  txt(p.v<1?'N':p.gear,42,190,58,acc,'center'); txt('BIEG',42,213,14,'#8a93a8','center');
  // mapa drogi przed nami
  c.save(); c.beginPath(); c.roundRect(262,104,200,120,14); c.clip(); c.fillStyle='#10151f'; c.fillRect(262,104,200,120);
  const pts=[]; let x=0,y=0,th=0; for (let d=0; d<=520; d+=20){ pts.push({x:362+x*.22,y:200-y*.22,d}); th+=curv(p.s+d)*20; x+=Math.sin(th)*20; y+=Math.cos(th)*20; }
  for (const [w,col] of [[20,'#3b4356'],[9,acc]]){ c.strokeStyle=col; c.lineWidth=w; c.lineCap='round'; c.beginPath(); c.moveTo(362,235); for (const q of pts) c.lineTo(q.x,q.y); c.stroke(); }
  c.fillStyle='#fff'; c.beginPath(); c.moveTo(362,184); c.lineTo(373,210); c.lineTo(362,204); c.lineTo(351,210); c.fill();
  const near=places(p.s-10,p.s+6000), nx=near.find(q=>q.s>p.s), turn=nextTurn();
  if (turn){ c.fillStyle=(time*5|0)%2?'#ff1f35':'#6e0d18'; c.fillRect(262,104,200,30); txt((turn.side>0?'▶ ':'◀ ')+'ZAKRĘT '+(turn.d?turn.d+' m':''),362,126,19,'#fff','center',900,190); }
  else { c.fillStyle='#0d6b3f'; c.fillRect(262,104,200,30); txt(nx?'↑ '+metres(nx.s-p.s)+' '+POI[nx.type][0]:TEST?'TOR':'I-35 N',362,125,18,'#fff','center',800,190); }
  c.restore();
  // dół: wynik, paliwo, dystans, godzina
  c.fillStyle='rgba(255,255,255,.07)'; c.fillRect(12,240,456,2);
  txt(TEST?'MAKS '+Math.round(stats.max):Math.floor(stats.score).toLocaleString('pl-PL'),22,272,27,'#fff');
  if (!TEST) txt('×'+mult.total.toFixed(1),170,272,23,'#ffd23f');
  txt((stats.dist/1000).toFixed(2)+' km',262,270,19,'#cfd3e0','left',700);
  for (let i=0;i<6;i++){ c.fillStyle=i<Math.ceil(p.fuel/100*6)?(p.fuel<20?'#ff3b4a':acc):'rgba(255,255,255,.12)'; c.fillRect(372+i*15,255,11,18); }
}
/* ---------- dodatkowe zegary (według zdjęć, bez logo producentów); każdy ma własne płótno i rozmiar na motocyklu ---------- */
function screenPt(q){                                   // punkt modelu (kokpit) -> piksele ekranu
  const M=bike.M, w=M[3]*q[0]+M[7]*q[1]+M[11]*q[2]+M[15];
  return w>0 ? [((M[0]*q[0]+M[4]*q[1]+M[8]*q[2]+M[12])/w*.5+.5)*W, (.5-(M[1]*q[0]+M[5]*q[1]+M[9]*q[2]+M[13])/w*.5)*H] : null;
}
function drawTFT(){
  if (!cfg.dashType || !bike.gaugeC) return;
  const hw=.098, hh=.059, UP=[0,.8,-.6], C=bike.gaugeC;
  const at_=(u,v)=>screenPt([C[0]+u*hw, C[1]+v*hh*UP[1], C[2]+v*hh*UP[2]]);
  const tl=at_(-1,1), tr=at_(1,1), bl=at_(-1,-1); if (!tl||!tr||!bl) return;
  const cw_=480, ch_=288;
  if (tft.width!==cw_ || tft.height!==ch_){ tft.width=cw_; tft.height=ch_; tftT=0; }
  if (time-tftT>.05 || time<tftT){ paintTFT(); tftT=time; }
  g.save(); g.transform((tr[0]-tl[0])/cw_,(tr[1]-tl[1])/cw_,(bl[0]-tl[0])/ch_,(bl[1]-tl[1])/ch_,tl[0],tl[1]); g.drawImage(tft,0,0); g.restore();
}
const rear={x:0,y:0,w:0,h:0};
function drawRear(cw,ch){                      // lusterko u góry ekranu, tylko w pościgu
  const k=cw/W, narrow=W<H;
  rear.w=Math.round(Math.min(W*(narrow?.74:.36), 460)); rear.h=Math.round(rear.w/3.1);
  rear.x=Math.round((W-rear.w)/2); rear.y=narrow?98:12;
  const vw=Math.round(rear.w*k), vh=Math.round(rear.h*k), vx=Math.round(rear.x*k), vy=ch-Math.round(rear.y*k)-vh;
  gl.enable(gl.SCISSOR_TEST); gl.scissor(vx,vy,vw,vh); gl.viewport(vx,vy,vw,vh); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
  const fy=.34, m=mat(fy,vw/vh), v=view(0,.015,1.5,0,0);
  drawSky(vw/vh,Math.tan(fy/2),0,0,-1);
  drawScene(m,v,-1);
  drawGlows(m,v,true,vh);
  gl.disable(gl.SCISSOR_TEST); gl.viewport(0,0,cw,ch);
}
function rearOverlay(){
  const {x,y,w,h}=rear, d=Math.max(0,player.s-chase.s), k=clamp(d/CHASE_ESC,0,1);
  g.save(); g.lineWidth=5; g.strokeStyle='#05060a'; g.strokeRect(x-2,y-2,w+4,h+4); g.lineWidth=1.5; g.strokeStyle=(time*4|0)%2?'#ff3b4c':'#3d7bff'; g.strokeRect(x-4,y-4,w+8,h+8);
  g.fillStyle='rgba(8,9,14,.8)'; g.fillRect(x-4,y+h+8,w+8,30);
  g.fillStyle='#232838'; g.fillRect(x+6,y+h+28,w-12,6);
  g.fillStyle=k>.7?'#7ee2a0':k>.35?'#ffd23f':'#ff3b4c'; g.fillRect(x+6,y+h+28,(w-12)*k,6);
  text('POLICJA '+Math.round(d)+' m', x+6, y+h+22, 12, '#eef0f8', 'left', 800);
  text('UCIECZKA: '+CHASE_ESC+' m', x+w-6, y+h+22, 12, '#9aa0b4', 'right', 700);
  g.restore();
}
function render(){
  if (state==='menu'){ gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); g.clearRect(0,0,W,H); return; }
  if (state==='garage' && garage.view==='bike') return drawGarage();
  const p=player, cw=glc.width, ch=glc.height;
  const tun=tunnelAt(p.s) ? clamp(Math.min(tunOff(p.s),TUN_LEN-tunOff(p.s))/25,0,1) : 0;
  env.amb=[lerp(.25,.62,tun), lerp(.3,.46,tun), lerp(.42,.33,tun)];
  env.density=.0038 - .0012*p.beam;
  path(p.s); buildRoad(p.s,p.x);
  const aspect=cw/ch;
  // FOV rośnie nieliniowo z prędkością
  const fov=(aspect<1?cfg.fov*1.38:cfg.fov)*Math.PI/180 + .36*Math.pow(clamp(p.v/82,0,1),2) + .05*clamp(p.gz,-1,1)*cfg.fx;     // gaz „rozciąga” obraz
  // horyzont zostaje poziomy; drgania zależą od obrotów, nawierzchni i podmuchów
  const noise=(f,o)=>Math.sin(time*f+o)*Math.sin(time*f*.61+o*2.3);
  const calm=1-cfg.damp;
  const jx=(noise(83,1)*(p.rpm/RED_RPM)**2*.0022 + noise(47,2)*p.rough*.006 + noise(29,3)*p.buffet*.006)*calm;
  const jy=(noise(97,4)*(p.rpm/RED_RPM)**2*.0026 + noise(71,7)*smooth((p.v-40)/40)*.0035 + noise(53,5)*p.rough*.009 + noise(31,6)*p.buffet*.004 + noise(37,8)*p.air*.004)*calm;
  computeFeel();
  p.beam+=(cfg.high-p.beam)*.12;                 // przełącznik z krótkim rozjaśnieniem
  const roll=(shake?rnd(-shake,shake)*.04:0) + p.hr*cfg.sens + jx + FEEL.roll;    // horyzont przechyla się z głową
  const pitch=p.pitch*cfg.sens - .025 - p.wh*.24 + p.sp*.45 - p.air*.025 + jy + FEEL.pitch + (shake?rnd(-shake,shake)*.03:0);
  const headX=p.hx*cfg.sens + FEEL.x*.05;       // głowa schodzi do wnętrza zakrętu
  const yaw=p.look*cfg.sens + p.psi;                // patrzy tam, gdzie celuje motocykl (kierunek z obu kół), plus zerknięcie w zakręt
  const eyeY=1.22 - .17*p.tuck*cfg.sens + .1*Math.abs(p.hv)*cfg.sens + p.wh*.5 + p.sp*.3 + .09*p.air;            // schowany za szybą jest niżej
  CAM.jx=jx; CAM.jy=jy;
  gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,cw,ch); gl.clear(gl.DEPTH_BUFFER_BIT);
  const film=state==='crash' && rp ? lookAt(toWorld(rp.eye), toWorld(rp.tgt)) : null;
  const fovY=film ? (aspect<1?rp.fov*1.35:rp.fov) : fov;
  const tan=Math.tan(fovY/2);
  const lift=film?0:aspect<1?.11:.25;          // horyzont wyżej, żeby auta było widać nad zegarami
  const main=mat(fovY,aspect); main[9]=-lift;
  if (film) drawSky(aspect,tan,0,0,1,-film.f[1]/Math.hypot(film.f[0],film.f[2]),Math.atan2(film.f[0],-film.f[2]));
  else drawSky(aspect,tan,roll,lift,1,Math.tan(pitch),yaw);
  const vm=film ? film.vm : view(roll,pitch,eyeY-.2*(1-Math.cos(p.head)),headX,yaw);
  drawScene(main,vm,1);
  if (film) drawReplay();
  drawSigns(main,vm);
  drawWet(main,vm);
  drawGlows(main,vm);
  postFx(cw,ch,lift,film?0:yaw);
  if (!film) drawBike(aspect);
  const mirrorOn=!film && chase && state==='play';
  if (mirrorOn) drawRear(cw,ch);
  // nakładka 2D
  g.clearRect(0,0,W,H);
  g.save();
  if (!film){
    speedLines();
    drawTFT();
    if (cfg.dashType===1) phoneOn=!!bike.gaugeC && H<=W; else drawPhone();
    drawKey(paused?0:Math.min(.05,time-rainLast));
    drawRain(paused?0:Math.min(.05,time-rainLast)); rainLast=time;
  }
  g.fillStyle=vignette(); g.fillRect(0,0,W,H);
  g.restore();
  if (mirrorOn){ g.clearRect(rear.x,rear.y,rear.w,rear.h); rearOverlay(); }

  if (film) replayOverlay();
  else if (state!=='menu' && state!=='garage') hud();
}

/* ---------- pętla i sterowanie ---------- */
let last=performance.now(), slow=0, frames=0;
function loop(now){
  requestAnimationFrame(loop);
  const real=(now-last)/1000, dt=Math.min(.05,real); last=now;
  if (dt<=0) return;
  time+=dt;
  pollPad();
  if (state==='play' && !paused){ const n=Math.ceil(dt*120-.01)||1; for (let i=0;i<n && state==='play';i++) update(dt/n); }
  else if (state==='menu'){ player.s+=player.v*dt; player.x=0; player.rpm=4000; extend(player.s+FAR+700); traffic(dt); cars=cars.filter(c=>Math.abs(c.s-player.s)>6 || Math.abs(c.x-player.x)>2.5); }
  if (state==='crash') updateCrash(dt);
    if (!paused) updateOncoming(dt);
  heading+=curv(player.s)*player.v*dt*(paused?0:1);
  shake=Math.max(0,shake-dt*1.6);
  popups.forEach(q=>q.t+=dt); popups=popups.filter(q=>q.t<1.2);
  render();
  $('ts').style.display=cfg.manual && isTouch() ? 'flex' : 'none';
  sound.update(state==='play' && player.fuel>0);
  sound.traffic(state==='play' && !paused); if (sound.ctx) sound.siren(state==='play' && !paused);
  // gdy sprzęt nie wyrabia, zmniejsz rozdzielczość 3D
  if (state==='play' && real<.2){ frames++; if (real>1/48) slow++; if (frames>=90){ if (slow>45 && scale>.55){ scale-=.15; resize(); } frames=slow=0; } }
}
let paused=false;
function togglePanel(){
  $('map').hidden=true;
  paused=$('cfg').hidden; $('cfg').hidden=!paused;
  for (const k in keys) keys[k]=false;
  document.activeElement.blur();
}
const saveCfg=()=>{ try{ localStorage.setItem('split600.cfg',JSON.stringify(cfg)); }catch(e){} };
function showPower(){
  $('cfg').querySelector('[name=hp]').value=cfg.hp; $('hpNum').value=cfg.hp;
  $('hpInfo').textContent='Seryjnie '+STOCK_HP+' KM · Vmax ok. '+GEARS[6]+' km/h · biegi do: '+GEARS.slice(1).join(' / ');
}
const applyPower=v=>{ setPower(v); showPower(); saveCfg(); };
$('cfg').querySelector('[name=hp]').oninput=e=>applyPower(e.target.value);
$('hpNum').onchange=e=>applyPower(e.target.value);
showPower();
function showTab(n){
  for (const b of document.querySelectorAll('[data-tab]')) b.classList.toggle('on',+b.dataset.tab===n);
  for (const d of document.querySelectorAll('[data-page]')) d.hidden=+d.dataset.page!==n;
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick=()=>showTab(+b.dataset.tab);
const SWITCHES=['manual','vibe','skel'];
for (const i of document.querySelectorAll('#cfg input[type=range]:not([name=hp])')){
  i.value=cfg[i.name]; const show=()=>{ i.nextElementSibling.textContent=SWITCHES.includes(i.name)?(+i.value?'wł.':'wył.'):(i.name.startsWith('assist')||i.name==='pops')?Math.round(i.value*100)+'%':i.value; }; show();
  i.oninput=()=>{ cfg[i.name]=+i.value; show(); saveCfg(); };
}
function toggleBeam(){ cfg.high=cfg.high?0:1; saveCfg(); $('qBeam').classList.toggle('on',!!cfg.high); popup(cfg.high?'DŁUGIE ŚWIATŁA':'ŚWIATŁA MIJANIA','', '#7fb4ff'); }
$('qBeam').classList.toggle('on',!!cfg.high); $('qBeam').onclick=e=>{ toggleBeam(); e.currentTarget.blur(); };
$('cfgClose').onclick=togglePanel;
$('qCfg').onclick=$('startCfg').onclick=togglePanel;
$('tilt').onclick=toggleTilt;
const TIPS=['F w trakcie jazdy: ustawienia i wygląd','L: długie światła','Shift + gaz: koło · Shift + hamulec: stoppie','Po przekroczeniu 130 km/h obok radiowozu zaczyna się pościg','M: mapa i teleporty','Przeciskanie między autami mnoży punkty','Tankujesz, stając przy stacji na prawym pasie'];
function ride(){                                        // garaż -> ekran ładowania -> mapa
  const L=$('load'), bar=$('loadBar');
  $('loadMap').textContent=TEST?'Tor testowy':'Autostrada · nocny Teksas'; $('loadTip').textContent=TIPS[Math.random()*TIPS.length|0];
  L.classList.remove('out'); L.hidden=false; bar.style.transition='none'; bar.style.width='0';
  closeGarage(); reset(); player.v=0; state='load';
  requestAnimationFrame(()=>{ bar.style.transition='width .9s cubic-bezier(.4,.1,.3,1)'; bar.style.width='100%'; });
  setTimeout(()=>{ start(); render(); L.classList.add('out'); setTimeout(()=>{ L.hidden=true; },420); },950);
}
function showMenu(){ state='menu'; $('end').hidden=true; $('start').hidden=false; stopReplay(); reset(); $('bestHw').textContent=Math.floor(best).toLocaleString('pl-PL'); }
function start(){
  paused=false; $('cfg').hidden=true; $('map').hidden=true; stopReplay(); closeGarage();
  sound.init(); reset(); state='play';
  Object.assign(player,{v:0,gear:1,rpm:1400,ign:1.5}); sound.ignition();
  $('start').hidden=true; $('end').hidden=true; document.activeElement.blur();
}
const MAP={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'space',ShiftLeft:'lift',ShiftRight:'lift'};
addEventListener('keydown',e=>{
  if (e.target.type==='text') return;                                     // wpisywanie napisu na brelok
  if (e.target.id==='hpNum'){ if (e.key==='Enter') e.target.blur(); return; }          // wpisywanie mocy
  const tab=!$('cfg').hidden && /^(Digit|Numpad)([1-6])$/.exec(e.code); if (tab) showTab(+tab[2]);
  if (MAP[e.code]){ keys[MAP[e.code]]=true; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code==='Space' || e.code==='Escape') skipReplay();
  if (e.code==='KeyR' && state!=='menu' && state!=='garage' && state!=='load') start();
  if (e.code==='Enter' && state==='menu' && bike.parts) openGarage();
  else if (e.code==='Enter' && state==='garage') ride();
  if (e.code==='KeyF') togglePanel();
  if (e.code==='KeyM' && state!=='garage') toggleMap();
  if (e.code==='KeyL') toggleBeam();
  if (e.code==='KeyN') sound.mute();
  if (e.code==='Escape' && !$('map').hidden) toggleMap();
  if (e.code==='KeyE') shiftGear(1);
  if (e.code==='KeyQ') shiftGear(-1);
});
addEventListener('keyup',e=>{ if (MAP[e.code]){ keys[MAP[e.code]]=false; e.preventDefault(); } });
addEventListener('blur',()=>{ for (const k in keys) keys[k]=false; });
for (const b of document.querySelectorAll('[data-k]')){
  const set=v=>e=>{ e.preventDefault(); keys[b.dataset.k]=v; };
  b.addEventListener('pointerdown',set(true));
  for (const ev of ['pointerup','pointercancel','pointerleave']) b.addEventListener(ev,set(false));
}
for (const b of document.querySelectorAll('[data-shift]')) b.addEventListener('pointerdown',e=>{ e.preventDefault(); shiftGear(+b.dataset.shift); });
$('go').onclick=openGarage; $('again').onclick=start; $('ride').onclick=ride; $('toGarage').onclick=openGarage;
$('gBack').onclick=()=>{ closeGarage(); showMenu(); };
for (const b of document.querySelectorAll('[data-view]')) b.onclick=()=>{ garage.view=b.dataset.view; b.blur(); };
lookControls($('gOpts')); lookControls($('lookPage')); syncLook();
glc.parentNode.addEventListener('pointerdown',e=>{ if (state==='garage' && e.target.tagName==='CANVAS') garage.drag=e.clientX; });
addEventListener('pointermove',e=>{ if (garage.drag!==null){ garage.spin+=(e.clientX-garage.drag)*.012; garage.drag=e.clientX; } });
addEventListener('pointerup',()=>{ garage.drag=null; }); addEventListener('pointercancel',()=>{ garage.drag=null; });
addEventListener('pointerdown',skipReplay);
function chooseMap(id){
  TEST=id==='test'; try{ localStorage.setItem('split.map',id); }catch(e){}
  for (const b of document.querySelectorAll('[data-map]')) b.classList.toggle('on',b.dataset.map===id);
  signCache.forEach(t=>gl.deleteTexture(t)); signCache.clear(); reset(); player.v=0;
}
for (const b of document.querySelectorAll('[data-map]')) b.onclick=()=>chooseMap(b.dataset.map);
$('toMenu').onclick=showMenu; $('bestHw').textContent=Math.floor(best).toLocaleString('pl-PL');
addEventListener('resize',resize);
player={s:0,x:0,v:0,beam:0}; reset(); resize(); { let id='hw'; try{ id=localStorage.getItem('split.map')||'hw'; }catch(e){} chooseMap(id==='test'?id:'hw'); } requestAnimationFrame(loop);
function loadSky(){
  [['../models/sky/moon.jpg',4]].forEach(([src,unit])=>{
    const set=img=>{ gl.activeTexture(gl.TEXTURE0+unit); const t=texture(img||black); gl.activeTexture(gl.TEXTURE0); };
    const black=canvasOf(2,2); black.getContext('2d').fillRect(0,0,2,2); set();
    const im=new Image(); im.onload=()=>set(im); im.src=src;
  });
}
loadSky(); loadAsphalt();
loadBike(f=>{ $('go').textContent='Ładowanie… '+Math.round(f*100)+'%'; })
  .then(()=>{ $('go').textContent='Garaż i jazda'; $('go').disabled=false; loadReplayBike(); })
  .catch(e=>{ console.error(e); $('go').textContent='Nie udało się wczytać modelu – odśwież stronę'; });
