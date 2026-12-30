// Przetwornia: trzy etapy na rybe (ostatni to krojenie na zamowienie). Rysowane na canvasie 390x700.
(() => {
  const W = 390, H = 700, CY = 330;
  const NAME = {luski:'Łuski', filet:'Filet', skora:'Skóra', osci:'Ości', krojenie:'Krojenie'};
  const HINT = {luski:'Skrob od ogona do głowy ⟶', filet:'Poprowadź nóż po przerywanej linii', skora:'Ciągnij w lewo równym tempem',
    osci:'Wyciągaj ość w stronę, w którą wskazuje', krojenie:'Przeciągnij z góry na dół, żeby ciąć'};
  const FISH = {bass:{n:'Bass', w:340, g:300}, sum:{n:'Sum', w:352, g:600}, ara:{n:'Arapaima', w:366, g:900}};
  const UP = {
    noz:{n:'Nóż', d:'Wybacza zejścia z linii', p:[150, 400, 900]},
    skrobak:{n:'Skrobak', d:'Szerszy pas łusek', p:[100, 300, 700]},
    peseta:{n:'Pęseta', d:'Ości rzadziej się łamią', p:[100, 300, 700]},
    deska:{n:'Deska', d:'Cięcie samo ciągnie do równej porcji', p:[200, 500, 1000]},
    lada:{n:'Lada chłodnicza', d:'+1 pkt napiwku', p:[300, 800, 1500]}};
  const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pickN = (a, n) => a.map(v => [Math.random(), v]).sort((p, q) => p[0] - q[0]).slice(0, n).map(p => p[1]);
  const imgs = {};
  const img = n => imgs[n] || (imgs[n] = Object.assign(new Image(), {src:`catchit/proc/${n}.webp?v=1`}));
  // 6 rang po 3 stopnie (stopien = poziom); ostatnia ranga rosnie dalej
  const RANKS = [
    {n:'Pomocnik', c:'#b98a5a', gets:'bass i proste zamówienia'},
    {n:'Czeladnik', c:'#e08a3c', gets:'sum i ściąganie z niego skóry'},
    {n:'Filetownik', c:'#cfd6e4', gets:'zamówienia na czas z premią'},
    {n:'Kucharz', c:'#f7c948', gets:'arapaima'},
    {n:'Mistrz noża', c:'#ff4d6d', gets:'porcje o dokładnej wadze'},
    {n:'Arcymistrz', c:'#7ee8ff', gets:'diamentowa deska'}];
  const rank = l => { const i = Math.min(5, Math.floor((l - 1) / 3)); return {i, ...RANKS[i], step:i < 5 ? (l - 1) % 3 + 1 : l - 15}; };
  const roman = n => ['I', 'II', 'III'][n - 1] || String(n);
  const title = l => `${rank(l).n} ${roman(rank(l).step)}`;
  function badge(i, step, size) {
    const c = RANKS[i].c, stars = Math.min(3, step);
    const shape = i < 2 ? '<circle cx="50" cy="46" r="36"/>' : i < 4 ? '<path d="M50 8 84 20V48Q82 72 50 86 18 72 16 48V20Z"/>' : '<path d="M50 5 62 18 80 16 80 34 93 46 80 58 80 76 62 74 50 87 38 74 20 76 20 58 7 46 20 34 20 16 38 18Z"/>';
    const knives = '<g transform="translate(50 45)" fill="#eef1f8" stroke="#1d2129" stroke-width="1.5">' + (i % 2 ? [-32, 32] : [28]).map(a => `<g transform="rotate(${a})"><path d="M-5 6Q-7 -16 4 -27L5 6Z"/><rect x="-5" y="6" width="11" height="17" rx="3" fill="#3a2a1d"/></g>`).join('') + '</g>';
    const st = Array.from({length:3}, (_, s) => `<text x="${28 + s * 22}" y="${s === 1 ? 99 : 96}" text-anchor="middle" font-size="19" fill="${s < stars ? c : '#39415a'}">★</text>`).join('');
    return `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 100 102" aria-hidden="true"><g fill="#121826" stroke="${c}" stroke-width="6" stroke-linejoin="round">${shape}</g>${knives}${st}</svg>`;
  }
  window.BUTCHER_RANK = {rank, title};
  let root, cv, x, k = 1, dpr = 1, open = false, raf = 0, last = 0, T = 0;
  let gen = 0, sp = 'bass', order, stages = [], si = 0, S, scores = [], parts = [], down = false, px = 0, py = 0, pt = 0, busy = false, t0 = 0, note = '', noteT = 0;
  const up = id => PROC.state().up[id] || 0;
  const say = (t, d = 1.4) => { note = t; noteT = d; };
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

  /* ---------- zamowienie i ryba ---------- */
  function newOrder() {
    const lv = PROC.level().l, avail = ['bass']; if (lv >= 4) avail.push('sum'); if (lv >= 10) avail.push('ara');
    sp = PROC.forced() || avail[Math.floor(Math.random() * avail.length)];
    const kinds = [{n:3, t:'3 równe steki'}, {n:4, t:'4 równe porcje'}, {n:6, t:'cienkie plastry na carpaccio'}, {n:2, t:'2 duże porcje na grilla'}];
    const o = kinds[Math.floor(Math.random() * kinds.length)], g = FISH[sp].g;
    order = {n:o.n, total:g, each:g / o.n, exact:lv >= 13, timed:lv >= 7 && Math.random() < .35};
    order.text = `${o.t} · ${FISH[sp].n.toLowerCase()}` + (order.exact ? `, po ${Math.round(order.each)} g` : '');
    order.tol = (order.exact ? .045 : .08);              // ulamek porcji
    const pool = ['luski', 'filet', 'skora', 'osci'].filter(s => !(sp === 'sum' && s === 'luski'));
    const two = pickN(pool, 2);
    stages = pool.filter(s => two.includes(s)).concat('krojenie');
    si = 0; scores = []; gen++; t0 = performance.now(); start();
  }
  function start() {
    parts = []; down = false; busy = false; S = {};
    const st = stages[si];
    if (st === 'luski') setupScales();
    if (st === 'filet') S = {pts:[], prog:0, dev:0, n:0, path:u => ({x:322 - u * 264, y:CY - 18 + Math.sin(u * 3.14) * -16 + u * 14})};
    if (st === 'skora') S = {prog:0, good:0, all:0, tears:0, speed:0, cool:0};
    if (st === 'osci') S = {bones:Array.from({length:6}, (_, i) => ({x:92 + i * 42 + rand(-7, 7), y:CY + rand(-16, 18), a:-Math.PI / 2 + rand(-.85, .85), pull:0, st:0})), cur:null};
    if (st === 'krojenie') S = {cuts:[]};
    ui();
  }
  function setupScales() {
    const im = img(sp); if (!im.complete || !im.width) { im.onload = () => { if (open && stages[si] === 'luski') setupScales(); }; S = {cells:[], total:1, dmg:0, marks:[]}; return; }
    const w = FISH[sp].w, h = w * im.height / im.width, x0 = (W - w) / 2, y0 = CY - h / 2;
    const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h);
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); const a = g.getImageData(0, 0, c.width, c.height).data;
    const step = sp === 'ara' ? 17 : 11, cells = [];
    for (let row = 0, yy = step / 2; yy < c.height; yy += step * .8, row++)
      for (let xx = step / 2 + (row % 2) * step / 2; xx < c.width; xx += step) {
        const u = xx / c.width, al = a[((yy | 0) * c.width + (xx | 0)) * 4 + 3];
        if (al > 235 && u > .2 && u < .7) cells.push({x:x0 + xx, y:y0 + yy, r:step * .58, hp:sp === 'ara' ? 2 : 1, hit:0});
      }
    S = {cells, total:cells.reduce((s, c) => s + c.hp, 0) || 1, dmg:0, marks:[]};
  }
  const cleaned = () => !S.cells.length ? 0 : 1 - S.cells.reduce((s, c) => s + c.hp, 0) / S.total;
  // ksztalt fileta: wysokosc w punkcie u (0 = ogon, 1 = przy glowie)
  const half = u => 16 + 46 * Math.sin(clamp(u, 0, 1) * 2.5 + .25) ** 1.2;
  const FX0 = 34, FX1 = 356;
  const area = (a, b) => { let s = 0; for (let i = 0; i < 40; i++) { const xx = a + (b - a) * (i + .5) / 40; s += half((xx - FX0) / (FX1 - FX0)) * (b - a) / 40; } return s; };
  const grams = (a, b) => order.total * area(a, b) / area(FX0, FX1);
  const portions = () => { const c = [FX0, ...S.cuts.slice().sort((a, b) => a - b), FX1]; return c.slice(1).map((v, i) => grams(c[i], v)); };
  function idealCuts() {
    const out = []; let g = 1;
    for (let xx = FX0; xx < FX1 && g < order.n; xx += .5) if (grams(FX0, xx) >= g * order.each) { out.push(xx); g++; }
    return out;
  }

  /* ---------- koniec etapu i ryby ---------- */
  function next(score, label) {
    if (busy) return; busy = true; down = false; scores.push({s:clamp(score, 0, 1), label});
    say(score >= .95 ? 'Idealnie!' : score >= .7 ? 'Dobra robota' : 'Niedokładnie', 1);
    PROC.tone(score >= .7 ? 880 : 220, .2, .08, 'triangle'); if (score >= .95) PROC.tone(1320, .3, .08, 'triangle', .1);
    ui();
    const g = gen; setTimeout(() => { if (!open || g !== gen) return; if (si + 1 < stages.length) { si++; start(); } else finish(); }, 1000);
  }
  function finish() {
    const avg = scores.reduce((a, s) => a + s.s, 0) / scores.length;
    const grade = avg >= .95 ? 2 : avg >= .7 ? 1 : 0, cut = scores[scores.length - 1];
    const secs = (performance.now() - t0) / 1000;
    const r = PROC.finish({grade, tip:cut.s >= .95, fast:order.timed && secs <= 40 && grade > 0});
    if (grade === 2) { buzz([60, 40, 120]); [523, 659, 784, 1047].forEach((f, i) => PROC.tone(f, .4, .08, 'triangle', i * .1)); }
    result(grade, r);
  }
  function result(grade, r) {
    const col = ['#ff8a80', '#4aa8ff', '#4ade80'][grade], d = document.createElement('div'); d.className = 'prSheet';
    d.innerHTML = `<div class="card" style="--c:${col}"><div class="stamp">${['ZEPSUTA', 'DOBRZE', 'IDEALNIE'][grade]}</div>
      <img src="${img(sp).src}" alt=""><div class="st">${scores.map(s => `<span>${s.label}</span>`).join('')}</div>
      <div class="pts">+${r.pts} pkt</div><small>${r.parts.join(' · ') || 'Bez zapłaty'} · +${r.xp} XP</small></div>
      <div class="shopbox"></div><button type="button" class="go">Następna ryba</button>`;
    d.querySelector('.go').onclick = () => { d.remove(); newOrder(); };
    shop(d.querySelector('.shopbox'));
    root.querySelector('.prStage').append(d);
    if (r.rankUp !== null) promote(r.rankUp);
  }
  function promote(i) {
    const d = document.createElement('div'), R = RANKS[i]; d.className = 'prRank'; d.style.setProperty('--c', R.c);
    d.innerHTML = `<small>NOWA RANGA</small><div class="rays"></div>${badge(i, 1, 190)}<h2>${R.n}</h2><p>Odblokowane: <b>${R.gets}</b></p><p>🎁 Darmowa skrzynka Wędkarska</p><button type="button">Dalej</button>`;
    d.querySelector('button').onclick = () => d.remove();
    root.querySelector('.prStage').append(d);
    [392, 523, 659, 784, 1047, 1319].forEach((f, n) => PROC.tone(f, .5, .08, 'triangle', n * .12)); buzz([80, 60, 80, 60, 200]);
  }
  function shop(box) {
    const lv = PROC.level(), pts = PROC.pts();
    const r = rank(lv.l), nx = RANKS[r.i + 1];
    box.innerHTML = `<div class="lv" style="--c:${r.c}">${badge(r.i, r.step, 66)}<div><b>${title(lv.l)}</b><span>${lv.x} / ${lv.need} XP</span><i><u style="width:${lv.x / lv.need * 100}%"></u></i>
      <small>${nx ? `${nx.n}: ${nx.gets}` : 'Najwyższa ranga'}</small></div></div>
      <div class="ladder">${RANKS.map((R, i) => `<div class="${i === r.i ? 'now' : i > r.i ? 'locked' : ''}">${badge(i, i < r.i ? 3 : i === r.i ? r.step : 0, 48)}<small>${R.n}</small></div>`).join('')}</div>
      ${PROC.isTest() ? '<button type="button" class="testUp">🧪 Test: następny stopień</button>' : ''}` +
      Object.entries(UP).map(([id, u]) => { const l = up(id); return `<div class="up"><div><b>${u.n} <em>${'★'.repeat(l)}${'☆'.repeat(3 - l)}</em></b><small>${u.d}</small></div>
        <button type="button" data-id="${id}" ${l >= 3 || pts < u.p[l] ? 'disabled' : ''}>${l >= 3 ? 'Maks.' : u.p[l] + ' pkt'}</button></div>`; }).join('');
    const tu = box.querySelector('.testUp');
    if (tu) tu.onclick = () => { const up = PROC.testStep(); shop(box); ui(); if (up !== null) promote(up); };
    for (const b of box.querySelectorAll('button[data-id]')) b.onclick = () => { if (PROC.buy(b.dataset.id, UP[b.dataset.id].p)) { PROC.tone(988, .2, .08, 'triangle'); shop(box); ui(); } };
  }
  function openShop() {
    if (root.querySelector('.prSheet')) return;
    const d = document.createElement('div'); d.className = 'prSheet';
    d.innerHTML = '<div class="shopbox"></div><button type="button" class="go">Wróć do deski</button>';
    d.querySelector('.go').onclick = () => d.remove(); shop(d.querySelector('.shopbox')); root.querySelector('.prStage').append(d);
  }

  /* ---------- sterowanie ---------- */
  function press(mx, my) {
    if (busy || root.querySelector('.prSheet')) return;
    down = true; px = mx; py = my; pt = performance.now();
    const st = stages[si];
    if (st === 'filet') { const a = S.path(S.prog); if (Math.hypot(mx - a.x, my - a.y) > 34) { down = false; say(S.prog ? 'Zacznij tam, gdzie skończyłeś' : 'Zacznij od kółka przy głowie'); } }
    if (st === 'osci') S.cur = S.bones.filter(b => !b.st).map(b => [Math.hypot(mx - b.x - Math.cos(b.a) * 16, my - b.y - Math.sin(b.a) * 16), b]).filter(p => p[0] < 30).sort((a, b) => a[0] - b[0]).map(p => p[1])[0] || null;
    if (st === 'krojenie') S.sx = mx, S.sy = my;
  }
  function drag(mx, my) {
    if (!down || busy) return;
    const now = performance.now(), dt = Math.max(8, now - pt) / 1000, dx = mx - px, dy = my - py, v = Math.hypot(dx, dy) / dt, st = stages[si];
    if (st === 'luski') {
      const R = 17 + up('skrobak') * 4;
      if (dx > .5 && v > 1600) { S.dmg = Math.min(1, S.dmg + dt * 1.4); if (S.cells.some(c => Math.hypot(c.x - mx, c.y - my) < 30)) { S.marks.push({x:mx, y:my, a:Math.atan2(dy, dx)}); if (noteT <= 0) say('Za mocno! Rwiesz skórę'); buzz(20); } }
      let got = 0;
      if (dx > .5) for (let i = 0; i <= 6; i++) {                  // tylko pod wlos (od ogona do glowy)
        const sx = px + dx * i / 6, sy = py + dy * i / 6;
        for (const c of S.cells) if (c.hp > 0 && c.hit !== pt && Math.hypot(c.x - sx, c.y - sy) < R) {
          c.hp--; c.hit = now; got++;
          if (parts.length < 90) parts.push({x:c.x, y:c.y, vx:rand(-40, 140), vy:rand(-220, -60), a:rand(0, 6), t:0, stay:Math.random() < .3});
        }
      }
      if (got && Math.random() < .5) PROC.noise(.05, rand(2500, 4200), .09);
      if (cleaned() >= .97) next(1 - S.dmg * .6, `Łuski 100%`);
    }
    if (st === 'filet') {
      let best = S.prog, bd = 1e9;
      for (let u = S.prog; u <= Math.min(1, S.prog + .16); u += .008) { const a = S.path(u), d = Math.hypot(mx - a.x, my - a.y); if (d < bd) { bd = d; best = u; } }
      if (bd < 46) { if (best > S.prog) { S.dev += bd; S.n++; S.prog = best; S.pts.push({x:mx, y:my}); if (Math.random() < .3) PROC.noise(.04, 1600, .08); } }
      else { down = false; say('Nóż zjechał z linii'); S.dev += 30; S.n++; }
      if (S.prog >= .975) { const tol = 7 * (1 + .25 * up('noz')), mean = S.dev / S.n; next(1 - Math.max(0, mean - tol) / 16, mean <= tol ? 'Filet czysty' : 'Filet poszarpany'); }
    }
    if (st === 'skora' && dx < 0) {
      S.speed += ((-dx / dt) - S.speed) * .3;
      const hi = 230 * (1 + .12 * up('noz')), lo = 60;
      S.prog = Math.min(1, S.prog - dx / 270); S.all += -dx; if (S.speed >= lo && S.speed <= hi) S.good += -dx;
      if (S.speed > hi * 1.5 && (S.cool -= dt) <= 0) { S.tears++; S.cool = .35; say('Skóra się rwie!'); PROC.noise(.15, 900, .2, 'lowpass'); buzz(30); }
      else if (Math.random() < .25) PROC.noise(.05, 700, .06);
      if (S.prog >= 1) next(Math.min(1, S.good / S.all / .85) - S.tears * .12, S.tears ? 'Skóra porwana' : 'Skóra cała');
    }
    if (st === 'osci' && S.cur) {
      const b = S.cur, ux = Math.cos(b.a), uy = Math.sin(b.a), along = dx * ux + dy * uy, side = Math.abs(dx * uy - dy * ux);
      b.strain = Math.max(0, (b.strain || 0) + side - Math.max(0, along) * (.5 + .2 * up('peseta')));
      b.pull = Math.max(0, b.pull + along);
      if (b.strain > 14 * (1 + .35 * up('peseta'))) { b.st = 2; S.cur = null; say('Ość się złamała'); PROC.tone(180, .15, .12, 'square'); buzz(40); }
      else if (b.pull > 44) { b.st = 1; S.cur = null; PROC.tone(1500, .08, .08, 'sine'); buzz(12); }
      if (S.bones.every(b => b.st)) { const ok = S.bones.filter(b => b.st === 1).length; next(ok === 6 ? 1 : ok / 6 - .05, `Ości ${ok}/6`); }
    }
    px = mx; py = my; pt = now;
  }
  function release(mx, my) {
    if (!down) return; down = false; const st = stages[si];
    if (st === 'osci' && S.cur) { S.cur.pull = 0; S.cur.strain = 0; S.cur = null; }
    if (st === 'krojenie' && my - S.sy > 70 && Math.abs(mx - S.sx) < 60) {
      let cx = (mx + S.sx) / 2;
      if (cx < FX0 + 12 || cx > FX1 - 12 || S.cuts.some(c => Math.abs(c - cx) < 14)) { say('Tu się nie da ciąć'); return; }
      const near = idealCuts().reduce((a, b) => Math.abs(b - cx) < Math.abs(a - cx) ? b : a, 1e9);
      if (Math.abs(near - cx) < 30) cx += (near - cx) * .17 * up('deska');
      S.cuts.push(cx); PROC.noise(.12, 1100, .2, 'lowpass'); buzz(18);
      if (S.cuts.length === order.n - 1) {
        const p = portions(), diff = Math.max(...p) - Math.min(...p);
        const err = order.exact ? Math.max(...p.map(g => Math.abs(g - order.each))) / order.each : diff / order.each;
        S.done = true; S.diff = diff;
        next(1 - Math.max(0, err - order.tol) / .35, `Porcje: różnica ${Math.round(diff)} g`);
      }
    }
  }

  /* ---------- rysowanie ---------- */
  function text(t, cx, cy, size, color = '#fff', weight = 800) {
    x.font = `${weight} ${size}px system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = size * .24; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(t, cx, cy); x.fillStyle = color; x.fillText(t, cx, cy);
  }
  function meter(y, label, v, color, right) {
    x.fillStyle = 'rgba(5,8,14,.75)'; x.beginPath(); x.roundRect(34, y - 3, W - 68, 18, 9); x.fill();
    x.fillStyle = color; x.beginPath(); x.roundRect(37, y, Math.max(12, (W - 74) * clamp(v, 0, 1)), 12, 6); x.fill();
    x.textAlign = 'left'; x.font = '700 13px system-ui'; x.fillStyle = '#eef0f8'; x.fillText(label, 36, y - 12);
    if (right) { x.textAlign = 'right'; x.fillText(right, W - 36, y - 12); }
  }
  function filletPath(a, b) {
    x.beginPath();
    for (let i = 0; i <= 30; i++) { const xx = a + (b - a) * i / 30, h = half((xx - FX0) / (FX1 - FX0)); i ? x.lineTo(xx, CY - h) : x.moveTo(xx, CY - h); }
    for (let i = 30; i >= 0; i--) { const xx = a + (b - a) * i / 30, h = half((xx - FX0) / (FX1 - FX0)); x.lineTo(xx, CY + h * .9); }
    x.closePath();
  }
  function meat(a, b) {
    x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 14; x.shadowOffsetY = 9;
    const g = x.createLinearGradient(0, CY - 70, 0, CY + 60); g.addColorStop(0, '#f7d9ca'); g.addColorStop(.5, sp === 'ara' ? '#efb9a4' : '#f1cbbb'); g.addColorStop(1, '#d99a88');
    filletPath(a, b); x.fillStyle = g; x.fill(); x.restore();
    x.save(); filletPath(a, b); x.clip();
    x.strokeStyle = 'rgba(255,246,240,.8)'; x.lineWidth = 2.6;
    for (let xx = FX0 + 18; xx < FX1; xx += 24) { x.beginPath(); x.moveTo(xx, CY - 70); x.quadraticCurveTo(xx + 30, CY, xx, CY + 66); x.stroke(); }
    x.strokeStyle = 'rgba(190,100,85,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(FX0, CY + 2); x.quadraticCurveTo(W / 2, CY - 8, FX1, CY + 4); x.stroke();
    x.restore();
  }
  function knife(kx, ky, ang) {
    x.save(); x.translate(kx, ky); x.rotate(ang); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 8; x.shadowOffsetY = 5;
    const g = x.createLinearGradient(-8, 0, 8, 0); g.addColorStop(0, '#8b93a1'); g.addColorStop(.5, '#f4f6fa'); g.addColorStop(1, '#aeb5c2');
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(14, -22, 9, -66); x.lineTo(-7, -66); x.lineTo(-7, -16); x.closePath(); x.fill();
    x.fillStyle = '#1d2129'; x.beginPath(); x.roundRect(-9, -134, 19, 70, 8); x.fill();
    x.shadowColor = 'transparent'; x.fillStyle = '#c9ced8'; for (const yy of [-116, -86]) { x.beginPath(); x.arc(.5, yy, 3, 0, 7); x.fill(); }
    x.restore();
  }
  function board() {
    const w = img('wood'); x.save(); x.shadowColor = '#000'; x.shadowBlur = 24; x.shadowOffsetY = 12; x.beginPath(); x.roundRect(10, 150, W - 20, 370, 24); x.fillStyle = '#5a3d25'; x.fill(); x.restore();
    x.save(); x.beginPath(); x.roundRect(10, 150, W - 20, 370, 24); x.clip(); if (w.width) x.drawImage(w, 0, (w.height - 560) / 2, w.width, 560, 10, 150, W - 20, 370);
    const r = rank(PROC.level().l); if (r.i > 0) { x.strokeStyle = r.c; x.lineWidth = 6 + r.i * 2; x.shadowColor = r.c; x.shadowBlur = r.i > 3 ? 18 : 0; x.beginPath(); x.roundRect(10, 150, W - 20, 370, 24); x.stroke(); }
    x.restore();
  }
  function fishImg(alpha = 1) {
    const im = img(sp); if (!im.width) return; const w = FISH[sp].w, h = w * im.height / im.width;
    x.save(); x.globalAlpha = alpha; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 10; x.shadowOffsetY = 8; x.drawImage(im, (W - w) / 2, CY - h / 2, w, h); x.restore();
  }
  function draw(dt) {
    x.setTransform(k * dpr, 0, 0, k * dpr, 0, 0); x.clearRect(0, 0, W, H); board();
    const st = stages[si];
    if (st === 'luski') {
      fishImg();
      for (const c of S.cells) if (c.hp > 0) {
        x.fillStyle = c.hp > 1 ? 'rgba(232,238,205,.62)' : 'rgba(226,236,196,.42)'; x.strokeStyle = 'rgba(70,82,50,.75)'; x.lineWidth = 1;
        x.beginPath(); x.ellipse(c.x, c.y, c.r, c.r * .8, 0, Math.PI * .55, Math.PI * 1.45); x.fill(); x.stroke();
      }
      x.strokeStyle = 'rgba(255,255,255,.65)'; x.lineWidth = 1.5;
      for (const m of S.marks.slice(-25)) { x.beginPath(); x.moveTo(m.x, m.y); x.lineTo(m.x - Math.cos(m.a) * 22, m.y - Math.sin(m.a) * 22); x.stroke(); }
      if (down) {                                                       // skrobak pod palcem
        x.save(); x.translate(px, py); x.rotate(-.35); const R = 17 + up('skrobak') * 4;
        x.fillStyle = '#7a4a24'; x.beginPath(); x.roundRect(8, -9, 92, 18, 9); x.fill();
        x.fillStyle = '#cfd4de'; x.strokeStyle = '#5b6270'; x.lineWidth = 1.5; x.beginPath(); x.roundRect(-10, -R, 20, R * 2, 5); x.fill(); x.stroke();
        for (let yy = -R + 3; yy < R; yy += 6) { x.beginPath(); x.moveTo(-10, yy); x.lineTo(-15, yy + 3); x.lineTo(-10, yy + 6); x.stroke(); }
        x.restore();
      }
      meter(572, 'Oskrobane', cleaned(), '#4ade80', Math.round(cleaned() * 100) + '%');
      meter(618, 'Stan skóry', 1 - S.dmg, S.dmg > .4 ? '#ff5a52' : S.dmg > .08 ? '#ffd166' : '#4ade80', S.dmg > .4 ? 'poszarpana' : S.dmg > .08 ? 'draśnięta' : 'cała');
    }
    if (st === 'filet') {
      fishImg();
      x.setLineDash([9, 8]); x.strokeStyle = '#ffd166'; x.lineWidth = 4; x.beginPath();
      for (let u = S.prog; u <= 1.001; u += .02) { const a = S.path(u); u === S.prog ? x.moveTo(a.x, a.y) : x.lineTo(a.x, a.y); } x.stroke(); x.setLineDash([]);
      x.strokeStyle = '#fbe3d8'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); S.pts.forEach((p, i) => i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)); x.stroke();
      const a = S.path(S.prog); if (!down) { x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(a.x, a.y, 14 + Math.sin(T * 6) * 3, 0, 7); x.stroke(); }
      knife(down ? px : a.x, down ? py : a.y, .75);
      meter(590, 'Cięcie', S.prog, '#4ade80', Math.round(S.prog * 100) + '%');
    }
    if (st === 'skora') {
      meat(FX0, FX1);
      const edge = FX1 - (FX1 - FX0) * S.prog;                          // skora zostaje po lewej od noza
      if (edge > FX0 + 2) {
        x.save(); filletPath(FX0, edge); x.clip(); x.fillStyle = sp === 'sum' ? '#3d3a34' : sp === 'ara' ? '#4b4a38' : '#55603c'; x.fillRect(0, CY - 90, W, 180);
        x.fillStyle = sp === 'ara' ? 'rgba(150,40,35,.55)' : 'rgba(0,0,0,.3)';
        for (let i = 0; i < 80; i++) { x.beginPath(); x.arc(FX0 + (i * 47) % 320, CY - 55 + (i * 29) % 100, sp === 'sum' ? 2.4 : 6, 0, 7); x.fill(); }
        x.restore();
      }
      knife(edge, CY + 44, .16);
      const hi = 230 * (1 + .12 * up('noz')), max = hi * 1.6;
      x.fillStyle = '#1b2130'; x.beginPath(); x.roundRect(36, 590, W - 72, 16, 8); x.fill();
      x.fillStyle = '#1f7a45'; x.fillRect(36 + (W - 72) * 60 / max, 590, (W - 72) * (hi - 60) / max, 16);
      x.fillStyle = '#fff'; x.beginPath(); x.roundRect(36 + (W - 78) * clamp((down ? S.speed : 0) / max, 0, 1), 585, 6, 26, 3); x.fill();
      text('Tempo noża', W / 2, 570, 13); x.font = '600 12px system-ui'; x.fillStyle = '#aab0c4'; x.textAlign = 'left'; x.fillText('za wolno', 36, 624); x.textAlign = 'right'; x.fillText('za szybko', W - 36, 624);
    }
    if (st === 'osci') {
      meat(FX0, FX1);
      for (const b of S.bones) {
        const ux = Math.cos(b.a), uy = Math.sin(b.a), p = b.st === 1 ? 44 : b.pull, bx = b.x + ux * p, by = b.y + uy * p;
        x.lineCap = 'round';
        if (b.st === 1) continue;
        x.fillStyle = 'rgba(140,60,50,.55)'; x.beginPath(); x.ellipse(b.x, b.y, 7, 3.5, 0, 0, 7); x.fill();
        x.strokeStyle = b.st === 2 ? '#9a7f6a' : '#fffaf0'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + ux * (b.st === 2 ? 9 : 24), by + uy * (b.st === 2 ? 9 : 24)); x.stroke();
        if (!b.st) { x.strokeStyle = '#ffd166'; x.lineWidth = 2; const ex = b.x + ux * 52, ey = b.y + uy * 52; x.beginPath(); x.moveTo(ex - Math.cos(b.a - .6) * 9, ey - Math.sin(b.a - .6) * 9); x.lineTo(ex, ey); x.lineTo(ex - Math.cos(b.a + .6) * 9, ey - Math.sin(b.a + .6) * 9); x.stroke(); }
        if (b === S.cur) {                                              // peseta
          x.strokeStyle = '#cfd4de'; x.lineWidth = 5; for (const s of [-.14, .14]) { x.beginPath(); x.moveTo(bx + ux * 14, by + uy * 14); x.lineTo(bx + Math.cos(b.a + s) * 100, by + Math.sin(b.a + s) * 100); x.stroke(); }
        }
      }
      const left = S.bones.filter(b => !b.st).length; meter(590, 'Ości', (6 - left) / 6, '#4ade80', `zostało ${left}`);
    }
    if (st === 'krojenie') {
      const c = [FX0, ...S.cuts.slice().sort((a, b) => a - b), FX1], p = portions();
      for (let i = 0; i < c.length - 1; i++) {
        const off = (i - (c.length - 2) / 2) * 7; x.save(); x.translate(off, 0); meat(c[i] + 1, c[i + 1] - 1); x.restore();
        if (S.cuts.length) text(Math.round(p[i]) + ' g', (c[i] + c[i + 1]) / 2 + off, CY + 92 + (order.n > 4 && i % 2 ? 20 : 0), order.n > 4 ? 14 : 17);
      }
      if (down && Math.abs(px - S.sx) < 60) knife(px, py, 0);
      meter(590, `Cięcia ${S.cuts.length}/${order.n - 1}`, S.cuts.length / (order.n - 1), '#4ade80', order.exact ? `cel: ${Math.round(order.each)} g` : `razem ${order.total} g`);
    }
    // luski w locie i te, ktore zostaly na desce
    for (const p of parts) {
      if (!(p.stay && p.t > .55)) { p.t += dt; p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += dt * 9; }
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = '#dfe9c8'; x.strokeStyle = '#7d8a5c'; x.beginPath(); x.ellipse(0, 0, 5, 3.4, 0, 0, 7); x.fill(); x.stroke(); x.restore();
    }
    parts = parts.filter(p => p.stay || p.t < 1.1);
    text(HINT[st], W / 2, 538, 14);
    if (noteT > 0) text(note, W / 2, 176, 24, '#ffd166');
    // ogranicznik czasu
    if (order.timed) { const s = Math.max(0, 40 - (performance.now() - t0) / 1000); text(s > 0 ? `⏱ ${Math.ceil(s)} s po premię` : '⏱ po czasie', W / 2, 660, 15, s > 10 ? '#eef0f8' : '#ff8a80'); }
    else text(`Seria idealnych: ${PROC.state().streak % 5} z 5 do premii`, W / 2, 668, 12, '#aab0c4', 600);
  }
  function ui() {
    if (!root) return;
    root.querySelector('#prPts').textContent = PROC.pts() + ' pkt';
    const lv = PROC.level(); root.querySelector('#prLv').innerHTML = `<span style="color:${rank(lv.l).c}">${title(lv.l)}</span> · ${lv.x}/${lv.need} XP`;
    root.querySelector('#prOrder').innerHTML = `<small>ZAMÓWIENIE${order.timed ? ' · NA CZAS' : ''}</small><b>${order.text}</b>`;
    root.querySelector('#prSteps').innerHTML = stages.map((s, i) => `<span class="${i === si ? 'now' : i < si ? 'done' : ''}">${i + 1}. ${NAME[s]}</span>`).join('');
  }
  function size() {
    const box = root.querySelector('.prStage'), top = root.querySelector('.prTop').offsetHeight;
    k = Math.min(box.clientWidth / W, (box.clientHeight - top + 120) / H); dpr = Math.min(2, devicePixelRatio || 1);
    cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px'; cv.style.marginTop = -130 * k + 'px';
    const w = Math.round(W * k * dpr), h = Math.round(H * k * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  }
  function loop(ms) {
    raf = 0; if (!open) return;
    const dt = Math.min(.033, (ms - (last || ms)) / 1000) || .016; last = ms; T += dt; noteT -= dt;
    size(); draw(dt); raf = requestAnimationFrame(loop);
  }
  function build() {
    root = document.createElement('div'); root.id = 'proc'; root.hidden = true;
    root.innerHTML = `<div class="prStage"><div class="prTop"><div class="row"><button type="button" class="pill" id="prX">← Wróć</button><div><b class="title">PRZETWÓRNIA</b><small id="prLv"></small></div><span class="pill" id="prPts"></span></div>
      <div class="row"><div id="prOrder"></div><button type="button" class="pill" id="prShop">🛠 Ulepsz</button></div><div id="prSteps"></div></div><canvas></canvas></div>`;
    document.body.append(root); cv = root.querySelector('canvas'); x = cv.getContext('2d');
    const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {} press(...at(e)); });
    cv.addEventListener('pointermove', e => drag(...at(e)));
    cv.addEventListener('pointerup', e => release(...at(e))); cv.addEventListener('pointercancel', () => { down = false; });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    root.querySelector('#prX').onclick = () => history.back();
    root.querySelector('#prShop').onclick = openShop;
    addEventListener('popstate', e => { if (open && !(e.state && e.state.proc)) close(); });
    addEventListener('keydown', e => { if (open && e.key === 'Escape') history.back(); });
  }
  function close() { open = false; cancelAnimationFrame(raf); raf = 0; root.hidden = true; document.body.style.overflow = ''; const d = root.querySelector('.prSheet'); if (d) d.remove(); }
  window.PRZ = {
    open() {
      if (!root) build();
      ['bass', 'sum', 'ara', 'wood'].forEach(img);
      open = true; last = 0; root.hidden = false; document.body.style.overflow = 'hidden'; history.pushState({proc:1}, '');
      newOrder(); raf = requestAnimationFrame(loop);
    },
    // podglad stanu dla testow automatycznych (wspolrzedne w przestrzeni 390x700)
    peek:() => ({stage:stages[si], busy, sp, scores:scores.map(s => s.s), k,
      cells:S.cells && S.cells.filter(c => c.hp > 0).map(c => [c.x, c.y]),
      path:S.path && [...Array(41)].map((_, i) => S.path(i / 40)), bones:S.bones && S.bones.filter(b => !b.st).map(b => ({x:b.x, y:b.y, a:b.a})),
      cuts:stages[si] === 'krojenie' ? idealCuts() : null, sheet:!!(root && root.querySelector('.prSheet'))})
  };
})();
