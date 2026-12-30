// Lowisko: rzut, splawik, branie i hol. Fizyka w lowsim.js, woda w bg.js.
(() => {
  const IMW = 756, IMH = 1344, F = 900;
  // yh = linia horyzontu na zdjeciu, h = wysokosc oka nad woda, z = [blizej, dalej]
  const SPOTS = {
    b:{n:'Jezioro', yh:405, h:2.1, z:[5, 22], xk:1, mix:{bass:70, sum:15, ara:15}},
    w:{n:'Staw',    yh:352, h:2.3, z:[11, 27], xk:1, mix:{sum:70, bass:20, ara:10}},
    f:{n:'Dżungla', yh:545, h:2.0, z:[9.5, 24], xk:.7, sc:.68, mix:{ara:70, sum:20, bass:10}}};
  const NAMES = {n:'Zwykła ryba', t:'TROFEUM', u:'UNIKAT'}, COL = {n:'#aeb6c0', t:'#f7c948', u:'#7fe3ff'};
  const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = w => { let x = Math.random() * Object.values(w).reduce((a, b) => a + b, 0); for (const k in w) if ((x -= w[k]) < 0) return k; return Object.keys(w)[0]; };
  const imgs = {};
  const img = n => imgs[n] || (imgs[n] = Object.assign(new Image(), {src:`catchit/low/${n}.webp?v=1`}));
  let root, stage, cv, x, W = 0, H = 0, dpr = 1, spot = 'b', open = false, raf = 0, last = 0, T = 0;
  let st = 'aim', hold = false, px0 = 0, py0 = 0, steer = 0, steer0 = 0, aim = 0, power = 0, pt = 0;
  let lure = null, fish = [], biter = null, fight = null, bob = {y:0, v:0}, rope = [], fx = [], msg = '', msgT = 0, msgC = '#fff';
  let wait = 0, nib = 0, window_ = 0, reelT = 0, clickT = 0, creakT = 0, shake = 0, endT = 0, shadowImg = {};
  const SP = () => CATCH.SP;
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  const say = (t, c = '#fff', d = 1.8) => { msg = t; msgC = c; msgT = d; };

  /* ---------- perspektywa ---------- */
  const fit = () => { const k = Math.max(W / IMW, H / IMH); return {k, ox:.5 * (W - IMW * k), oy:.55 * (H - IMH * k)}; };
  function P(wx, wy, wz) {
    const S = SPOTS[spot], {k, ox, oy} = fit();
    return {x:ox + (IMW / 2 + wx * F / wz) * k, y:oy + (S.yh + F * (S.h - wy) / wz) * k, s:F / wz * k};
  }
  const tip = () => {
    const bend = fight ? fight.ten : 0, base = {x:W * (.64 + steer * .22), y:H * .56 + Math.sin(T * 1.3) * 3};
    if (st === 'aim') { base.x += hold ? power * W * .2 : 0; base.y += hold ? power * H * .07 : 0; return base; }
    const t = fight ? P(fight.x, Math.max(0, fight.y), fight.z) : lure && P(lure.x, Math.max(0, lure.y), lure.z);
    if (t && bend) { const dx = t.x - base.x, dy = t.y - base.y, l = Math.hypot(dx, dy) || 1, a = Math.min(1.2, bend) * H * .1; base.x += dx / l * a; base.y += dy / l * a; }
    return base;
  };
  const tipWorld = {x:.5, y:2.2, z:2.6};

  /* ---------- ryby w wodzie (cienie) ---------- */
  function spawn() {
    const S = SPOTS[spot], f = CATCH.forced();
    const sp = f.sp || pick(S.mix), tier = f.tier || pick({n:78, t:18, u:4});
    const z = rand(S.z[0] + 1, S.z[1] - 2);
    return {sp, tier, x:rand(-.3, .3) * z * S.xk, z, a:rand(0, 6.28), v:rand(.25, .6), flee:0, alpha:0};
  }
  const sizeOf = f => ({bass:.75, sum:1.25, ara:1.7}[f.sp]) * ({n:.85, t:1.15, u:1.45}[f.tier]);
  function swim(f, dt) {
    const S = SPOTS[spot]; f.alpha = Math.min(1, f.alpha + dt * .7);
    let sp = f.v;
    if (f.flee > 0) { f.flee -= dt; sp = 4; f.alpha = Math.max(0, f.flee); }
    else if (f === biter && lure) {
      const dx = lure.x - f.x, dz = lure.z - f.z, d = Math.hypot(dx, dz);
      f.a = Math.atan2(dz, dx); sp = d > .7 ? clamp(d * .55, .5, 2.4) : 0;
    } else {
      f.a += rand(-1.4, 1.4) * dt;
      if (Math.abs(f.x) > f.z * .34 * S.xk || f.z < S.z[0] || f.z > S.z[1]) f.a = Math.atan2((S.z[0] + S.z[1]) / 2 - f.z, -f.x);
    }
    f.x += Math.cos(f.a) * sp * dt; f.z += Math.sin(f.a) * sp * dt;
  }
  function shadow(f) {
    const im = img(f.sp); if (!im.complete || !im.width) return;
    let s = shadowImg[f.sp];
    if (!s) {                                  // rozmyta czarna sylwetka (bez ctx.filter, ktorego brak na iOS)
      const small = document.createElement('canvas'); small.width = 56; small.height = Math.round(56 * im.height / im.width);
      const g = small.getContext('2d'); g.drawImage(im, 0, 0, small.width, small.height);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#02100f'; g.fillRect(0, 0, small.width, small.height); s = shadowImg[f.sp] = small;
    }
    const p = P(f.x, 0, f.z), w = sizeOf(f) * p.s * 1.7 * (SPOTS[spot].sc || 1), h = w * .34;
    const heading = Math.cos(f.a) > 0 ? -1 : 1;
    x.save(); x.translate(p.x, p.y + h * .3); x.scale(heading, 1); x.globalAlpha = .62 * f.alpha;
    const n = 8;
    for (let i = 0; i < n; i++) {               // ogon pracuje
      const off = Math.sin(T * (f.flee > 0 ? 22 : 6) - i * .8) * h * .12 * (i / n);
      x.drawImage(s, i * s.width / n, 0, s.width / n + .5, s.height, -w / 2 + i * w / n, -h / 2 + off, w / n + 1, h);
    }
    x.restore();
    if (f.tier === 'u' && Math.random() < .05) fx.push({k:'glint', x:p.x + rand(-w, w) * .4, y:p.y, t:0, life:.7});
  }

  /* ---------- efekty ---------- */
  function ripple(wx, wz, big = 1) { fx.push({k:'ring', wx, wz, t:0, life:1.4 * Math.sqrt(big), big}); }
  function splash(wx, wz, big = 1) {
    const p = P(wx, 0, wz);
    fx.push({k:'splash', x:p.x, y:p.y, s:p.s * big, t:0, life:.55 + big * .1});
    for (let i = 0; i < 14 * big; i++) fx.push({k:'drop', x:p.x + rand(-.2, .2) * p.s * big, y:p.y, vx:rand(-1.1, 1.1) * p.s * big, vy:-rand(1, 3.6) * p.s * Math.sqrt(big), g:9.8 * p.s, floor:p.y + rand(0, .15) * p.s, t:0, life:1.4, r:rand(1, 2.6)});
    ripple(wx, wz, big); setTimeout(() => ripple(wx, wz, big * .7), 180);
    CATCH.noise(.3 + big * .2, 900 + 700 / big, .12 + big * .1, 'lowpass'); CATCH.noise(.25, 3600, .05 * big);
  }
  function effects(dt) {
    fx = fx.filter(e => (e.t += dt) < e.life);
    for (const e of fx) {
      const k = e.t / e.life;
      if (e.k === 'ring') {
        for (let i = 0; i < 2; i++) {
          const r = (.12 + Math.max(0, k - i * .18) * 1.5) * e.big, a = P(e.wx, 0, e.wz), n = P(e.wx, 0, Math.max(1.5, e.wz - r));
          x.strokeStyle = `rgba(225,240,255,${(1 - k) * .55})`; x.lineWidth = Math.max(.7, a.s * .012);
          x.beginPath(); x.ellipse(a.x, a.y, r * a.s, Math.max(1, n.y - a.y), 0, 0, 7); x.stroke();
        }
      } else if (e.k === 'splash') {
        const im = img('splash'); if (!im.width) continue;
        const w = e.s * (.7 + k * 1.1), h = w * 1.1 * (k < .35 ? .4 + k * 2 : 1.1 - (k - .35));
        x.save(); x.globalAlpha = 1 - k * k;
        x.drawImage(im, e.x - w / 2, e.y - h * .72, w, h); x.restore();
      } else if (e.k === 'drop') {
        e.vy += e.g * dt; e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.y > e.floor && e.vy > 0) e.t = e.life;
        x.strokeStyle = 'rgba(230,244,255,.85)'; x.lineWidth = e.r; x.lineCap = 'round';
        x.beginPath(); x.moveTo(e.x, e.y); x.lineTo(e.x - e.vx * .02, e.y - e.vy * .02); x.stroke();
      } else if (e.k === 'glint') {
        const r = Math.sin(k * 3.14) * 7; x.strokeStyle = '#cdf6ff'; x.lineWidth = 1.4;
        x.beginPath(); x.moveTo(e.x - r, e.y); x.lineTo(e.x + r, e.y); x.moveTo(e.x, e.y - r); x.lineTo(e.x, e.y + r); x.stroke();
      }
    }
  }

  /* ---------- zylka (lina Verleta) i wedka ---------- */
  function line(a, b, slack, dt, tension) {
    const N = 16, seg = Math.hypot(b.x - a.x, b.y - a.y) * (1 + slack) / N;
    if (rope.length !== N + 1) rope = Array.from({length:N + 1}, (_, i) => { const t = i / N, q = {x:a.x + (b.x - a.x) * t, y:a.y + (b.y - a.y) * t}; q.ox = q.x; q.oy = q.y; return q; });
    for (let i = 1; i < N; i++) { const q = rope[i], vx = (q.x - q.ox) * .9, vy = (q.y - q.oy) * .9; q.ox = q.x; q.oy = q.y; q.x += vx; q.y += vy + H * 1.3 * dt * dt * Math.min(1, slack * 12); }
    for (let it = 0; it < 14; it++) {
      Object.assign(rope[0], {x:a.x, y:a.y}); Object.assign(rope[N], {x:b.x, y:b.y});
      for (let i = 0; i < N; i++) {
        const p = rope[i], q = rope[i + 1], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, k = (d - seg) / d / 2;
        if (i) { p.x += dx * k; p.y += dy * k; } if (i < N - 1) { q.x -= dx * k; q.y -= dy * k; }
      }
    }
    if (slack < .004) for (let i = 1; i < N; i++) { const t = i / N; rope[i].x = a.x + (b.x - a.x) * t; rope[i].y = a.y + (b.y - a.y) * t + (tension > .9 ? rand(-1, 1) : 0); }
    x.strokeStyle = tension > .95 ? '#ff5a52' : tension > .75 ? '#ffd166' : 'rgba(240,246,255,.85)'; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(a.x, a.y); for (const q of rope) x.lineTo(q.x, q.y); x.stroke();
  }
  function rod(t) {
    const butt = {x:W * (.9 + steer * .04), y:H * 1.04}, mid = {x:butt.x + (W * .64 - butt.x) * .55, y:butt.y + (H * .56 - butt.y) * .62};
    // kontrolny punkt zostaje na osi wedki, czubek ciagnie ryba - stad ugiecie
    const at = u => ({x:(1 - u) ** 2 * butt.x + 2 * (1 - u) * u * mid.x + u * u * t.x, y:(1 - u) ** 2 * butt.y + 2 * (1 - u) * u * mid.y + u * u * t.y});
    x.lineCap = 'round';
    const N = 22;
    for (let i = 0; i < N; i++) {
      const u = i / N, a = at(u), b = at((i + 1) / N), w = W * (.034 * (1 - u) ** 1.5 + .006);
      x.strokeStyle = u < .17 ? '#b98a55' : u < .2 ? '#d9d9de' : '#20242c'; x.lineWidth = u < .17 ? w * 1.35 : w;
      x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
      if (u >= .2) { x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = w * .28; x.beginPath(); x.moveTo(a.x - w * .2, a.y); x.lineTo(b.x - w * .2, b.y); x.stroke(); }
    }
    for (const u of [.34, .55, .74, .9]) { const a = at(u); x.strokeStyle = '#c9ced8'; x.lineWidth = 1.5; x.beginPath(); x.arc(a.x - 2, a.y, 3 * (1 - u) + 1.5, 0, 7); x.stroke(); }
    const r = at(.14), rr = W * .06;                                   // kolowrotek
    const g = x.createRadialGradient(r.x - rr * .8, r.y, 2, r.x - rr * .6, r.y + 4, rr);
    g.addColorStop(0, '#f2f4f8'); g.addColorStop(.5, '#7d8594'); g.addColorStop(1, '#232833');
    x.fillStyle = g; x.beginPath(); x.arc(r.x - rr * .6, r.y + 4, rr * .72, 0, 7); x.fill();
    x.strokeStyle = '#e3192d'; x.lineWidth = 3; x.beginPath(); x.arc(r.x - rr * .6, r.y + 4, rr * .46, 0, 7); x.stroke();
    const ha = reelT * 9, hx = r.x - rr * .6, hy = r.y + 4;
    x.strokeStyle = '#d5d9e2'; x.lineWidth = 4; x.beginPath(); x.moveTo(hx, hy); x.lineTo(hx + Math.cos(ha) * rr * .9, hy + Math.sin(ha) * rr * .9); x.stroke();
    x.fillStyle = '#111'; x.beginPath(); x.arc(hx + Math.cos(ha) * rr * .9, hy + Math.sin(ha) * rr * .9, 5, 0, 7); x.fill();
  }
  function bobber(p, sink) {
    const r = Math.max(5, p.s * .11);
    x.save(); x.beginPath(); x.rect(p.x - r * 2, p.y - r * 6, r * 4, r * 6); x.clip();
    const y = p.y - r * .5 + sink * r * 2.6;
    x.fillStyle = '#f4f4f0'; x.beginPath(); x.arc(p.x, y, r, 0, 7); x.fill();
    x.fillStyle = '#e3192d'; x.beginPath(); x.arc(p.x, y, r, Math.PI, 0); x.fill();
    x.strokeStyle = '#ffcf4a'; x.lineWidth = r * .3; x.beginPath(); x.moveTo(p.x, y - r); x.lineTo(p.x, y - r * 2.4); x.stroke();
    x.restore();
    x.fillStyle = 'rgba(227,25,45,.25)'; x.beginPath(); x.ellipse(p.x, p.y + r * .5, r * .8, r * .3, 0, 0, 7); x.fill();
    return {x:p.x, y:Math.min(p.y, y - r * .6)};
  }
  function jumper(f) {
    const im = img(f.sp); if (!im.width) return;
    const p = P(f.x, f.y, f.z), w = Math.max(W * .28, sizeOf(f) * P(f.x, 0, f.z).s * 2.3), h = w * im.height / im.width;
    const dir = f.vx > 0 || (Math.abs(f.vx) < .3 && f.dir > 0) ? -1 : 1;
    x.save(); x.translate(p.x, p.y - h * .25); x.scale(dir, 1); x.rotate(clamp(f.vy * .12, -.65, .65) + Math.sin(T * 26) * .09);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const off = Math.sin(T * 24 - i * .55) * h * .07 * (i / n) ** 1.5;
      x.drawImage(im, i * im.width / n, 0, im.width / n + 1, im.height, -w / 2 + i * w / n, -h / 2 + off, w / n + 1, h);
    }
    x.restore();
    if (Math.random() < .7) fx.push({k:'drop', x:p.x + rand(-w, w) * .35, y:p.y, vx:rand(-30, 30), vy:rand(-40, 40), g:700, floor:P(f.x, 0, f.z).y, t:0, life:1, r:rand(1, 2.2)});
  }

  /* ---------- HUD na canvasie ---------- */
  function text(t, px, py, size, color = '#fff', weight = 800) {
    x.font = `${weight} ${size}px system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineJoin = 'round'; x.lineWidth = size * .22; x.strokeStyle = 'rgba(0,0,0,.72)'; x.strokeText(t, px, py); x.fillStyle = color; x.fillText(t, px, py);
  }
  function bar(px, py, w, h, v, color, label) {
    x.fillStyle = 'rgba(5,8,14,.7)'; x.beginPath(); x.roundRect(px - 3, py - 3, w + 6, h + 6, h); x.fill();
    x.fillStyle = color; x.beginPath(); x.roundRect(px, py, Math.max(h, w * clamp(v, 0, 1)), h, h / 2); x.fill();
    text(label, px + w / 2, py - 13, 12, '#fff', 700);
  }
  function hud() {
    if (st === 'aim') {
      if (hold) {
        bar(W * .18, H * .78, W * .64, 14, power, power > .85 ? '#ff5a52' : '#4ade80', 'SIŁA RZUTU');
        // podglad toru
        const p = SIM.cast(tipWorld, power, aim); let i = 0;
        while (!SIM.fly(p, 1 / 60) && i++ < 240) if (i % 5 === 0) { const q = P(p.x, p.y, Math.max(2.4, p.z)); x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.arc(q.x, q.y, 2.5, 0, 7); x.fill(); }
        const S = SPOTS[spot], z = clamp(p.z, S.z[0], S.z[1]), lx = clamp(p.x, -z * .36 * S.xk, z * .36 * S.xk), c = P(lx, 0, z), n = P(lx, 0, z - .7);
        x.strokeStyle = '#ffd166'; x.lineWidth = 2.5; x.beginPath(); x.ellipse(c.x, c.y, .7 * c.s, Math.max(3, n.y - c.y), 0, 0, 7); x.stroke();
      } else text('Przytrzymaj, wyceluj palcem i puść', W / 2, H * .8, 15);
    }
    if (st === 'wait') text(biter ? 'Czekaj na branie…' : 'Spławik na wodzie. Przytrzymaj, by zwinąć.', W / 2, H * .82, 14);
    if (st === 'fight') {
      const f = fight;
      bar(W * .1, H * .86, W * .8, 16, f.ten, f.ten > .95 ? '#ff3b30' : f.ten > .75 ? '#ffb020' : f.ten < .18 ? '#6aa8ff' : '#4ade80',
          f.ten > 1 ? 'ZARAZ PĘKNIE!' : f.ten < .13 ? 'LUZ! ZWIJAJ!' : 'NAPIĘCIE ŻYŁKI');
      if (f.over > 0) { x.fillStyle = '#ff3b30'; x.fillRect(W * .1, H * .86 + 20, W * .8 * Math.min(1, f.over / .7), 3); }
      bar(W * .25, H * .93, W * .5, 7, f.stam, '#b565ff', 'SIŁY RYBY');
      text(`${Math.max(0, Math.hypot(f.x, f.z) - f.near).toFixed(1).replace('.', ',')} m`, W / 2, H * .79, 22);
      const tipMsg = f.warn || f.st === 'jump' ? '' : f.st === 'run' ? 'Ucieka! Popuść i kontruj' : f.st === 'side' ? (f.dir > 0 ? '⟵ Ciągnij wędkę w lewo' : 'Ciągnij wędkę w prawo ⟶') : f.st === 'rest' ? 'Odpoczywa. ZWIJAJ!' : 'Szarpie!';
      if (tipMsg) text(tipMsg, W / 2, H * .745, 14, '#ffe9a8');
      if (f.warn) text('SZYKUJE SIĘ DO SKOKU!', W / 2, H * .29, 20, '#ffd166');
      if (f.st === 'jump') text('SKOK! PUŚĆ!', W / 2, H * .29, 34, '#ff5a52');
    }
    if (st === 'bite') { const s = 1 + Math.sin(T * 30) * .08; text('BRANIE! STUKNIJ!', W / 2, H * .3, 30 * s, '#ffd166'); }
    if (msgT > 0) text(msg, W / 2, H * .24, 20, msgC);
  }

  /* ---------- przebieg ---------- */
  function reset() {
    st = 'aim'; lure = null; fight = null; biter = null; rope = []; steer = 0; power = 0; hold = false; endT = 0;
    while (fish.length < 4) fish.push(spawn());
  }
  function doCast() {
    st = 'fly'; lure = SIM.cast(tipWorld, power, aim); rope = []; CATCH.noise(.45, 2400, .12); CATCH.tone(300, .25, .03, 'sine'); buzz(15);
  }
  function landLure() {
    const S = SPOTS[spot];
    lure.z = clamp(lure.z, S.z[0], S.z[1]); lure.x = clamp(lure.x, -lure.z * .36 * S.xk, lure.z * .36 * S.xk); lure.y = 0;
    splash(lure.x, lure.z, .35); st = 'wait'; bob = {y:.8, v:0};
    // najblizsza ryba jest chetna; celny rzut w cien = szybkie branie
    let best = null, bd = 1e9;
    for (const f of fish) { const d = Math.hypot(f.x - lure.x, f.z - lure.z); if (f.flee <= 0 && d < bd) { bd = d; best = f; } }
    biter = null; wait = clamp(1 + bd * .55 + rand(0, 2), 1.2, 8); endT = 0; lure.pick = best; nib = 0;
    if (bd < 1.6) say('Celny rzut!', '#4ade80', 1.2);
  }
  function scare(t) {
    if (biter) { biter.flee = 1; biter.a = Math.atan2(biter.z - lure.z, biter.x - lure.x); }
    biter = null; say(t, '#ff8a80'); st = 'wait'; wait = rand(2.5, 4.5); lure.pick = fish.find(f => f.flee <= 0);
  }
  function strike() {
    const f = biter; st = 'fight';
    fight = SIM.hook(f.sp, f.tier, lure.x, lure.z, SPOTS[spot].z[0] * .9);
    fish.splice(fish.indexOf(f), 1); biter = null; splash(lure.x, lure.z, .8); shake = .35; buzz([40, 30, 60]);
    say('ZACIĘTA!', '#4ade80', 1.1); CATCH.tone(180, .25, .12, 'sawtooth');
  }
  function lose(t) {
    say(t, '#ff8a80', 2.4); buzz(120); CATCH.tone(130, .5, .12, 'sawtooth');
    st = 'lost'; endT = 1.4; fight = null; lure = null; rope = [];
  }
  function landed() {
    const f = fight, [a, b] = SP()[f.sp].kg[f.tier], kg = +rand(a, b).toFixed(f.sp === 'bass' ? 2 : 1);
    splash(f.x, f.z, 1.3); buzz([60, 40, 60, 40, 140]);
    const r = CATCH.finish(f.sp, f.tier, kg); st = 'result'; fight = null; lure = null; rope = [];
    [523, 659, 784, 1047].forEach((n, i) => CATCH.tone(n, .5, .08, 'triangle', i * .11));
    const d = document.createElement('div'); d.id = 'lowRes'; d.style.setProperty('--c', COL[f.tier]);
    d.innerHTML = `<small>${NAMES[f.tier]}${r.record ? ' · 🏅 NOWY REKORD' : ''}</small><img src="${img(f.sp).src}" alt=""><h2>${SP()[f.sp].name}</h2>
      <div class="kg">${String(kg).replace('.', ',')} kg</div><div class="pts">+${r.pts} pkt</div><small>${r.full ? '' : `Po ${CATCH.FULL} połowach dziennie nagroda jest mniejsza`}</small><button type="button">Łów dalej</button>`;
    d.querySelector('button').onclick = () => { d.remove(); day(); reset(); };
    setTimeout(() => { if (open && st === 'result') stage.append(d); }, 650);
  }
  function update(dt) {
    T += dt; msgT -= dt; shake = Math.max(0, shake - dt);
    fish = fish.filter(f => !(f.flee < 0 || (f.flee > 0 && f.flee <= dt)));
    while (fish.length < 4) fish.push(spawn());
    for (const f of fish) swim(f, dt);
    if (st === 'aim' && hold) { pt += dt; power = .5 - .5 * Math.cos(pt * 3.4); }
    if (st === 'fly') {
      for (let i = 0; i < 2; i++) if (SIM.fly(lure, dt / 2)) { landLure(); break; }
    }
    if (st === 'wait' || st === 'bite') {
      const wave = Math.sin(T * 2.1) * .05 + Math.sin(T * 3.7) * .03 - (st === 'bite' ? 1 : 0);
      bob.v += ((wave - bob.y) * 130 - bob.v * 9) * dt; bob.y += bob.v * dt;
      if (Math.random() < dt * 1.2) ripple(lure.x, lure.z, .25);
    }
    if (st === 'wait') {
      if (hold && (endT += dt) > .7) { say('Zwinięte', '#cfd8e6', .8); reset(); return; }
      if (!biter) { if ((wait -= dt) <= 0) { biter = lure.pick && fish.includes(lure.pick) ? lure.pick : fish[0]; nib = Math.floor(rand(0, 4)); wait = rand(.5, 1.1); } }
      else if (Math.hypot(biter.x - lure.x, biter.z - lure.z) < 1) {
        if ((wait -= dt) <= 0) {
          if (nib > 0) { nib--; bob.v -= rand(1.8, 3); ripple(lure.x, lure.z, .5); CATCH.tone(520, .06, .05, 'sine'); buzz(12); wait = rand(.45, 1.3); }
          else { st = 'bite'; window_ = {n:.95, t:.75, u:.6}[biter.tier]; splash(lure.x, lure.z, .5); CATCH.tone(1200, .12, .12, 'square'); CATCH.tone(1600, .16, .12, 'square', .1); buzz([80, 40, 80]); }
        }
      }
    }
    if (st === 'bite' && (window_ -= dt) <= 0) scare('Za późno. Wypluła przynętę');
    if (st === 'fight') {
      const reel = hold, ev = SIM.step(fight, {reel, steer}, dt), f = fight;
      if (reel) reelT += dt * (1.6 - Math.min(1.3, f.ten));
      if (reel && (clickT -= dt) <= 0) { clickT = .05 + f.ten * .08; CATCH.tone(2100 + Math.random() * 300, .012, .025, 'square'); }
      if (!reel && f.st === 'run' && (clickT -= dt) <= 0) { clickT = .035; CATCH.tone(1500, .015, .04, 'square'); reelT -= dt * 2; }
      if (f.ten > .86 && (creakT -= dt) <= 0) { creakT = .16; CATCH.tone(90 + f.ten * 90, .14, .08, 'sawtooth'); buzz(20); shake = .12; }
      for (const e of ev) {
        if (e === 'jump') { splash(f.x, f.z, 1.1); buzz(60); shake = .2; }
        if (e === 'splash') splash(f.x, f.z, 1.2);
        if (e === 'thrash' || e === 'warn') splash(f.x, f.z, .6);
        if (e === 'surge') { say('Zryw przy brzegu!', '#ffd166', 1); splash(f.x, f.z, 1); shake = .25; }
      }
      if (f.y <= 0 && Math.random() < dt * (3 + f.ten * 6)) ripple(f.x, f.z, .5 + f.ten * .5);
      if (f.st === 'run' && f.y <= 0 && Math.random() < dt * 2.5) splash(f.x, f.z, .4);
      if (f.end === 'snap') lose('Żyłka pękła!'); else if (f.end === 'slack') lose('Luz na żyłce. Spięła się'); else if (f.end === 'land') landed();
    }
    if (st === 'lost' && (endT -= dt) <= 0) reset();
  }
  function render(dt) {
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    if (shake > 0) x.translate(rand(-1, 1) * shake * 14, rand(-1, 1) * shake * 14);
    for (const f of fish) shadow(f);
    const a = tip(); let b = null, slack = .05, ten = 0;
    if (fight) {
      const f = fight; ten = f.ten; slack = Math.max(0, .3 - f.ten) * .5;
      if (f.y > 0) { jumper(f); b = P(f.x, f.y, f.z); }
      else {
        shadow({sp:f.sp, tier:f.tier, x:f.x, z:f.z, a:Math.atan2(f.vz, f.vx), alpha:1, flee:f.st === 'run' || f.st === 'thrash' ? 1 : 0});
        b = P(f.x, 0, f.z);
      }
    }
    effects(dt);
    if (lure) {
      if (st === 'fly') { b = P(lure.x, lure.y, Math.max(2.4, lure.z)); slack = .12; bobber({x:b.x, y:b.y + 4, s:b.s * .7}, 0); }
      else if (!fight) { b = bobber(P(lure.x, 0, lure.z), clamp(-bob.y, -.3, 1.2)); slack = st === 'bite' ? 0 : .06; }
    }
    if (st === 'aim') { b = {x:a.x - W * .05, y:a.y + H * .09 + Math.sin(T * 2) * 4}; slack = 0; bobber({x:b.x, y:b.y + 8, s:70}, -.6); }
    if (b) line(a, b, slack, dt, ten);
    rod(a);
    hud();
  }
  function loop(ms) {
    raf = 0; if (!open) return;
    const dt = Math.min(.033, (ms - (last || ms)) / 1000) || .016; last = ms;
    const r = stage.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    if (r.width !== W || r.height !== H || cv.width !== Math.round(r.width * dpr)) { W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); rope = []; }
    update(dt); render(dt);
    raf = requestAnimationFrame(loop);
  }

  /* ---------- sterowanie ---------- */
  function down(px, py) {
    hold = true; px0 = px; py0 = py; steer0 = steer;
    if (st === 'aim') { pt = 0; power = 0; aim = 0; }
    if (st === 'bite') { strike(); }
    else if (st === 'wait') { endT = 0; if (biter && Math.hypot(biter.x - lure.x, biter.z - lure.z) < 1) { scare('Za wcześnie! Spłoszona'); hold = false; } }
  }
  function move(px) {
    if (!hold) return;
    if (st === 'aim') aim = clamp((px - px0) / W * 1.1, -.36, .36);
    if (st === 'fight') steer = clamp(steer0 + (px - px0) / (W * .28), -1, 1);
  }
  function up() { if (!hold) return; hold = false; if (st === 'aim') { if (power > .06) doCast(); } }
  function day() {
    const n = CATCH.day(); root.querySelector('#lowDay').textContent = n < CATCH.FULL ? `Połowy z pełną nagrodą: ${CATCH.FULL - n}/${CATCH.FULL}` : `Dziś złowione: ${n} · nagrody ×¼`;
  }
  function build() {
    root = document.createElement('div'); root.id = 'low'; root.hidden = true;
    root.innerHTML = `<div id="lowStage"><canvas></canvas><div id="lowTop"><div class="row"><button type="button" class="pill" id="lowX">← Wróć</button><span id="lowDay"></span></div><div id="lowSpots"></div></div></div>`;
    document.body.append(root); stage = root.querySelector('#lowStage'); cv = root.querySelector('canvas'); x = cv.getContext('2d');
    for (const id in SPOTS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pill'; b.dataset.id = id; b.textContent = SPOTS[id].n;
      b.onclick = () => { if (st === 'fight' || st === 'result') return; setSpot(id); };
      root.querySelector('#lowSpots').append(b);
    }
    cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {} const r = cv.getBoundingClientRect(); down(e.clientX - r.left, e.clientY - r.top); });
    cv.addEventListener('pointermove', e => move(e.clientX - cv.getBoundingClientRect().left));
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { hold = false; });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    root.querySelector('#lowX').onclick = () => history.back();
    addEventListener('popstate', close);
    addEventListener('keydown', e => {
      if (!open) return;
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) down(W / 2, H / 2); }
      if (st === 'fight' && e.key === 'ArrowLeft') steer = clamp(steer - .34, -1, 1);
      if (st === 'fight' && e.key === 'ArrowRight') steer = clamp(steer + .34, -1, 1);
      if (e.key === 'Escape') history.back();
    });
    addEventListener('keyup', e => { if (open && e.code === 'Space') up(); });
  }
  function setSpot(id) {
    spot = id; fish = []; fx = []; BG.set(id); for (const b of root.querySelectorAll('#lowSpots button')) b.setAttribute('aria-pressed', b.dataset.id === id);
    reset();
  }
  function close() {
    if (!open) return; open = false; cancelAnimationFrame(raf); raf = 0; root.hidden = true; BG.show(false); document.body.style.overflow = '';
    const r = root.querySelector('#lowRes'); if (r) r.remove();
  }
  window.LOW = {
    open() {
      if (!root) build();
      ['bass', 'sum', 'ara', 'splash'].forEach(img);
      open = true; last = 0; root.hidden = false; document.body.style.overflow = 'hidden'; history.pushState({low:1}, '');
      BG.show(true); setSpot(spot); day(); raf = requestAnimationFrame(loop);
    },
    // podglad stanu dla testow automatycznych
    peek:() => ({st, fight:fight && {ten:fight.ten, st:fight.st, dir:fight.dir, warn:fight.warn, stam:fight.stam}})
  };
})();
