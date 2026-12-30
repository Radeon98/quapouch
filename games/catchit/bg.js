// Zywe tla lowisk: zdjecie + maska (R = woda, G = niebo / mgla) + animacja na WebGL
(() => {
  const cv = document.createElement('canvas'); cv.id = 'bg'; cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const gl = cv.getContext('webgl', {antialias:false});
  if (!gl) { window.BG = {set(){}, show(){}}; return; }
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const ID = {w:0, b:1, f:2, h:3, k:4};
  const F = `precision highp float;
uniform sampler2D art,mask;uniform float T,S,flash;uniform vec2 res;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return .55*n(p)+.3*n(p*2.03)+.15*n(p*4.11);}
const vec2 IM=vec2(756.,1344.);
float lamp(vec2 P,vec2 c,float r,float seed){float fl=.72+.28*fbm(vec2(T*5.+seed,seed));return exp(-dot(P-c,P-c)/(r*r))*fl;}
vec2 swirl(vec2 P,float a){vec2 c=vec2(372.,640.),R=vec2(250.,110.);vec2 d=(P-c)/R;float l=length(d),w=max(0.,1.-l);
  float an=a*w*1.6,s=sin(an),co=cos(an);return c+vec2(d.x*co-d.y*s,d.x*s+d.y*co)*R;}
// swietliki / drobinki kurzu
float motes(vec2 P,float cell,float speed,float size,float seed){vec2 q=P/cell;q.y+=T*speed;vec2 i=floor(q),f=fract(q)-.5;
  vec2 o=vec2(h(i+seed),h(i+seed+3.1))-.5;o+=.18*vec2(sin(T*.9+h(i)*6.3),cos(T*.7+h(i+1.)*6.3));
  float tw=.5+.5*sin(T*(1.2+h(i+7.))+h(i+5.)*6.3);float d=length(f-o*.6)*cell;
  return exp(-d*d/(size*size))*tw*step(.55,h(i+seed+9.));}
void main(){
  // kadrowanie jak background-size:cover
  vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
  float k=max(res.x/IM.x,res.y/IM.y);
  vec2 P=(px-vec2(.5,.55)*(res-IM*k))/k;
  vec2 uv=P/IM;
  vec3 m=texture2D(mask,uv).rgb;float water=m.r,sky=m.g;
  float depth=clamp((P.y-380.)/600.,.08,1.);
  float speed=S==3.?2.6:1.;
  vec2 d=vec2(sin(P.y/(3.+9.*depth)+T*1.7*speed+fbm(P*.02+T*.3)*5.),
              sin(P.x/(14.+20.*depth)-T*1.3*speed+fbm(P*.015-T*.2)*6.))*vec2(5.,3.)*depth*(S==3.?2.4:1.);
  vec3 c=texture2D(art,(P+d*water)/IM).rgb;
  if(S==3.&&water>.01){   // wir: dwie fazy, zeby krecil sie bez konca
    float a=fract(T*.22),b=fract(T*.22+.5),wa=1.-abs(a*2.-1.);
    vec3 v1=texture2D(art,(swirl(P,a*1.9-.95)+d)/IM).rgb,v2=texture2D(art,(swirl(P,b*1.9-.95)+d)/IM).rgb;
    float in_=smoothstep(1.,.7,length((P-vec2(372.,640.))/vec2(250.,110.)));
    c=mix(c,mix(v2,v1,wa),in_*water);
  }
  // blyski na wodzie
  float g=pow(n(vec2(P.x*.09+T*.6,P.y*.45-T*1.4)),14.)*smoothstep(.3,.8,dot(c,vec3(.33)));
  c+=water*g*(S==4.?3.:1.3)*vec3(1.,.97,.9);
  if(S<1.5){   // poranna mgla
    float fog=fbm(vec2(P.x*.006-T*.07,P.y*.02+T*.02))*fbm(vec2(P.x*.011+T*.05,P.y*.012));
    float band=exp(-pow((P.y-(S==0.?400.:420.))/(S==0.?110.:60.),2.));
    c=mix(c,vec3(.82,.86,.9),clamp(fog*band*(S==0.?2.1:1.6),0.,.75));
  }
  if(S==0.){ // muchy wodne / pylki
    c+=vec3(1.,.95,.75)*motes(P,70.,.12,1.8,1.)*.55*smoothstep(900.,500.,P.y);
  }
  if(S==2.){
    c+=vec3(1.,.55,.15)*(lamp(P,vec2(618.,462.),34.,1.)*.9+lamp(P,vec2(618.,465.),150.,1.)*.22);
    c+=vec3(1.,.6,.2)*lamp(P,vec2(600.,1150.),110.,1.)*.07;
    float z=smoothstep(880.,760.,P.y);
    c+=vec3(.75,1.,.3)*(motes(P,95.,.05,3.2,4.)+motes(P,95.,.05,12.,4.)*.3)*z;
    float fog=fbm(vec2(P.x*.007+T*.05,P.y*.02));c=mix(c,vec3(.55,.66,.6),fog*fog*exp(-pow((P.y-590.)/45.,2.))*.6);
  }
  if(S==3.){
    float cloud=fbm(vec2(P.x*.006+T*.12,P.y*.012));
    c*=1.+sky*(cloud-.5)*.35;
    float bright=smoothstep(.55,.95,dot(c,vec3(.33)));
    c+=flash*(sky*(vec3(.22,.14,.42)+bright*.9)+vec3(.1,.08,.18)+water*g*2.);
    vec2 r=vec2(P.x+P.y*.18,P.y);
    float rain=0.;for(int i=0;i<2;i++){float fi=float(i);vec2 q=vec2(r.x/(7.+fi*5.),r.y/(70.+fi*40.)-T*(9.-fi*2.));
      vec2 id=floor(q),f=fract(q);rain+=step(.86,h(id+fi*17.))*smoothstep(.16,.0,abs(f.x-.5))*smoothstep(0.,.3,f.y)*smoothstep(1.,.5,f.y);}
    c+=vec3(.62,.66,.85)*rain*(.2+flash*.3);
  }
  if(S==4.){
    c+=vec3(1.,.62,.22)*(lamp(P,vec2(120.,272.),28.,2.)*.55+lamp(P,vec2(120.,285.),130.,2.)*.2
                       +lamp(P,vec2(355.,335.),26.,9.)*.55+lamp(P,vec2(355.,345.),120.,9.)*.2);
    float pulse=.85+.15*sin(T*.6);
    c+=vec3(1.,.75,.4)*exp(-dot(P-vec2(690.,430.),P-vec2(690.,430.))/32000.)*.18*pulse;
    // promien slonca z okna i kurz w nim
    vec2 q=P-vec2(690.,430.);float along=dot(q,vec2(-.6,.8)),across=dot(q,vec2(.8,.6));
    float beam=exp(-pow(across/(60.+along*.22),2.))*smoothstep(0.,120.,along)*smoothstep(800.,200.,along);
    c+=vec3(1.,.82,.5)*beam*(.1+.05*fbm(vec2(across*.03,T*.25)));
    c+=vec3(1.,.9,.65)*(motes(P,38.,.06,1.5,2.)+motes(P,61.,-.04,2.,8.))*beam*1.6;
  }
  // przyciemnienie pod przyciskami
  float y=px.y/res.y;
  c*=mix(.82,1.,smoothstep(0.,.18,y))*(1.-.18*smoothstep(.84,1.,y));
  gl_FragColor=vec4(c,1.);
}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, F)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n), uT = U('T'), uS = U('S'), uR = U('res'), uF = U('flash');
  gl.uniform1i(U('art'), 0); gl.uniform1i(U('mask'), 1);
  const tex = img => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); return t; };
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const cache = {};
  const get = id => cache[id] = cache[id] || Promise.all([load(`catchit/bg/${id}.webp?v=1`), load(`catchit/bg/${id}m.webp?v=1`)])
    .then(([a, m]) => { gl.activeTexture(gl.TEXTURE0); const A = tex(a); gl.activeTexture(gl.TEXTURE1); return {A, M:tex(m)}; })
    .catch(e => { delete cache[id]; throw e; });
  let want = null, cur = null, visible = false, raf = 0, last = 0, next = 2, strike = -9;
  function size() {
    const k = Math.min(1, 1100 / Math.max(cv.clientHeight, 1));   // mniej pikseli = plynniej na telefonie
    const w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
  }
  function draw(ms) {
    size();
    const T = still ? 3 : ms / 1000;
    if (T > next) { strike = T; next = T + 2.5 + Math.random() * 5; }
    const a = T - strike, flash = still ? 0 : Math.max(0, Math.exp(-a * 9) + (a > .18 ? .7 * Math.exp(-(a - .18) * 7) : 0));
    gl.uniform1f(uT, T % 1000); gl.uniform1f(uS, ID[cur.id]); gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uF, flash);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cur.A);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cur.M);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(ms) {
    raf = 0; if (!visible || !cur) return;
    if (ms - last > 32) { last = ms; draw(ms); }          // ok. 30 klatek
    if (!still) raf = requestAnimationFrame(loop);
  }
  const run = () => { if (!raf && visible && cur) { last = 0; raf = requestAnimationFrame(loop); } };
  addEventListener('resize', run);
  window.BG = {
    set(id) {
      if (want === id) return; want = id; cv.style.opacity = 0;
      get(id).then(t => setTimeout(() => { if (want !== id) return; cur = {id, A:t.A, M:t.M}; next = 0; run(); cv.style.opacity = visible ? 1 : 0; }, cur ? 250 : 0)).catch(() => {});
    },
    show(on) { visible = on; cv.style.opacity = on && cur ? 1 : 0; if (on) run(); }
  };
})();
