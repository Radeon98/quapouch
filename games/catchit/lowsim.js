// Fizyka lowiska (bez grafiki): rzut, lot przynety i hol. Jednostki: metry, sekundy, napiecie 0..1.
(root => {
  const G = 9.81;
  const rand = (a, b) => a + Math.random() * (b - a);
  // --- rzut ---
  function cast(tip, power, aim) {
    const v = 7 + power * 10.5, el = .4;
    return {x:tip.x, y:tip.y, z:tip.z, vx:Math.sin(aim) * Math.cos(el) * v, vy:Math.sin(el) * v, vz:Math.cos(aim) * Math.cos(el) * v};
  }
  function fly(p, dt) {                       // grawitacja + opor powietrza; true = plusk
    const s = Math.hypot(p.vx, p.vy, p.vz), k = .012 * s;
    p.vx -= p.vx * k * dt; p.vz -= p.vz * k * dt; p.vy -= (G + p.vy * k) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    return p.y <= 0;
  }
  // --- hol ---
  const KIND = {                               // sila, szybkosc odjazdu i szanse na zachowania
    bass:{str:.86, speed:2.3, w:{run:3, side:3, rest:3, thrash:2, jump:3}},
    sum: {str:1.00, speed:1.9, w:{run:4, side:2, rest:3, thrash:2, jump:.4}},
    ara: {str:1.04, speed:2.8, w:{run:4, side:2, rest:3, thrash:2, jump:1.8}},
    szcz:{str:.94, speed:3.1, w:{run:5, side:2, rest:3.4, thrash:3, jump:2}},
    marl:{str:1.06, speed:3.3, w:{run:5, side:2, rest:3, thrash:2, jump:3}}};
  const TIER = {n:{str:.82, tire:1.2}, t:{str:1.03, tire:.85}, u:{str:1.19, tire:.66}};
  const PULL = {run:1, side:.66, rest:.2, thrash:.82, jump:.45};
  const DUR = {run:[1.6, 3.2], side:[1.4, 2.8], rest:[1.8, 3.4], thrash:[.9, 1.7], jump:[1.15, 1.15]};
  function hook(sp, tier, x, z, near) {
    return {sp, tier, x, z, near, y:0, vy:0, vx:0, vz:0, stam:1, ten:.4, tv:0, over:0, slack:0,
            st:'side', t:1.4, dir:Math.random() < .5 ? -1 : 1, t0:0, end:null, warn:0};
  }
  function choose(f) {
    const w = Object.assign({}, KIND[f.sp].w);
    if (f.stam < .45) { w.rest *= 2.2; w.run *= .6; w.jump *= .5; }
    if (f.st === 'jump') w.jump = 0;
    if (f.st === 'rest') w.rest *= .3;
    let x = Math.random() * Object.values(w).reduce((a, b) => a + b, 0);
    for (const k in w) if ((x -= w[k]) < 0) return k;
    return 'rest';
  }
  // inp: {reel:bool, steer:-1..1}; zwraca liste zdarzen
  function step(f, inp, dt) {
    const ev = [];
    if (f.end) return ev;
    const K = KIND[f.sp], R = TIER[f.tier];
    f.t -= dt; f.t0 += dt;
    if (f.t <= 0) {
      if (f.warn > 0) { f.warn = 0; f.st = 'jump'; f.t = DUR.jump[0]; f.vy = f.sp === 'ara' ? 4.6 : 5.2; f.y = .01; ev.push('jump'); }
      else {
        let n = choose(f);
        if (n === 'jump') { f.warn = 1; f.st = 'thrash'; f.t = .6; ev.push('warn'); }   // ostrzezenie przed skokiem
        else { f.st = n; f.t = rand(...DUR[n]); if (n === 'side' || Math.random() < .45) f.dir = -f.dir; ev.push(n); }
      }
    }
    const power = K.str * R.str * (.45 + .55 * Math.sqrt(f.stam));
    let pull = PULL[f.st] * power;
    if (f.st === 'thrash') pull *= 1 + .34 * Math.sin(f.t0 * 23);
    const counter = Math.max(0, -inp.steer * f.dir);          // wedka w przeciwna strone niz ryba
    const along = Math.max(0, inp.steer * f.dir);             // wedka za ryba
    // napiecie zylki
    let target = inp.reel ? .24 + pull * .76 : pull * .5;
    target += counter * .05 - along * .07;
    if (f.st === 'jump') target = inp.reel ? 1.25 : .22;
    f.tv += ((target - f.ten) * 90 - f.tv * 13) * dt;          // sprezyna z tlumieniem
    f.ten = Math.max(0, f.ten + f.tv * dt);
    // ruch ryby na tafli
    let d = Math.hypot(f.x, f.z), ux = f.x / d, uz = f.z / d;
    const away = f.st === 'run' ? 1 : f.st === 'side' ? .25 : f.st === 'thrash' ? .15 : 0;
    const out = away * K.speed * power * (inp.reel ? .5 : 1) * (1 - counter * .35);
    const lat = (f.st === 'side' ? 1.9 : f.st === 'run' ? .8 : f.st === 'thrash' ? .5 : .15) * power * (1 - counter * .5) * f.dir;
    const gain = inp.reel && f.st !== 'jump' ? 3.1 * Math.max(.06, 1 - pull * .95) : 0;   // zwijanie
    d = Math.max(f.near * .92, d + (out - gain) * dt);
    let ang = Math.atan2(ux, uz) + lat * dt / d + inp.steer * .5 * dt / d;
    const lim = .42;
    if (Math.abs(ang) > lim) { ang = Math.sign(ang) * lim; f.dir = -Math.sign(ang); }
    d = Math.min(d, 34);
    const nx = Math.sin(ang) * d, nz = Math.cos(ang) * d;
    f.vx = (nx - f.x) / dt; f.vz = (nz - f.z) / dt; f.x = nx; f.z = nz;
    if (f.y > 0 || f.vy > 0) { f.vy -= G * dt; f.y += f.vy * dt; if (f.y <= 0) { f.y = 0; f.vy = 0; ev.push('splash'); if (!inp.reel) f.stam -= .07; } }
    // zmeczenie
    f.stam -= (f.ten * .027 + counter * .018) * R.tire * dt;
    if (f.st === 'rest' && !inp.reel) f.stam += .022 * dt;
    f.stam = Math.max(0, Math.min(1, f.stam));
    // koniec
    f.over = f.ten > 1 ? f.over + dt * (1 + (f.ten - 1) * 4) : Math.max(0, f.over - dt * .8);
    f.slack = f.ten < .13 && f.st !== 'jump' ? f.slack + dt : Math.max(0, f.slack - dt * 2);
    if (f.over > .7) f.end = 'snap';
    else if (f.slack > 2.6) f.end = 'slack';
    else if (d <= f.near + .35) {
      if (f.stam < .34) f.end = 'land';
      else { f.st = 'run'; f.t = rand(1.4, 2.4); ev.push('surge'); }        // za silna przy brzegu: odjazd
    }
    return ev;
  }
  const api = {cast, fly, hook, step, KIND, TIER};
  if (typeof module !== 'undefined') module.exports = api; else root.SIM = api;
})(this);
