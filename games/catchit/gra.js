(() => {
'use strict';
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- dane gry ---------- */
const RAR = [
  {k:'z', n:'Zwykła',       c:'#aeb6c0', w:43,  xp:5,   page:'karty.html?r=z&'},
  {k:'n', n:'Niepospolita', c:'#4ade80', w:27,  xp:8,   page:'karty.html?r=n&'},
  {k:'r', n:'Rzadka',       c:'#4aa8ff', w:15,  xp:15,  page:'karty.html?r=r&'},
  {k:'e', n:'Epicka',       c:'#b565ff', w:8.5, xp:30,  page:'karty.html?r=e&'},
  {k:'l', n:'Legendarna',   c:'#f7c948', w:4,   xp:60,  page:'legendarna.html?'},
  {k:'m', n:'Mityczna',     c:'#ff2d55', w:1.8, xp:120, page:'mityczna.html?'},
  {k:'s', n:'Sekretna',     c:'#eef0f6', w:.7,  xp:300, page:'sekretna.html?'}];
const TIER = {n:{n:'', xp:1}, t:{n:'TROFEUM ★★★', xp:1.5}, u:{n:'UNIKAT ★★★★★', xp:2.5}};
const NETS = [
  {id:'konopna',  n:'Konopna',  lvl:1,  c:'#c8a976', luck:1,    big:1,    d:'Zwykła sieć na start'},
  {id:'nylonowa', n:'Nylonowa', lvl:3,  c:'#59c2ff', luck:1,    big:1.5,  d:'Trofea i unikaty ×1,5'},
  {id:'srebrna',  n:'Srebrna',  lvl:5,  c:'#dfe6f0', luck:1.2,  big:1,    d:'Szczęście ×1,2'},
  {id:'rubinowa', n:'Rubinowa', lvl:8,  c:'#ff3d66', luck:1.35, big:1.25, d:'Szczęście ×1,35, trofea ×1,25'},
  {id:'zlota',    n:'Złota',    lvl:12, c:'#ffd34d', luck:1.6,  big:1.5,  d:'Szczęście ×1,6, trofea ×1,5'}];
const SPOTS = [
  {n:'Spokojna woda', m:1,   c:'#9fb4c8', p:34, fx:'calm'},
  {n:'Bąble',         m:1.3, c:'#4ade80', p:28, fx:'bubbles'},
  {n:'Wiry',          m:1.7, c:'#4aa8ff', p:20, fx:'swirl'},
  {n:'Fioletowa toń', m:2.3, c:'#b565ff', p:12, fx:'glint'},
  {n:'Złoty błysk',   m:3.2, c:'#f7c948', p:6,  fx:'glint'}];
const maxXp = lvl => 80 + (lvl - 1) * 50;
const levelLuck = lvl => 1 + .04 * (lvl - 1);

/* ---------- zapis ---------- */
let test = false;
const KEY = () => test ? 'catchit.test' : 'catchit.v1';
const fresh = () => ({lvl:1, xp:0, casts:0, net:'konopna', col:{}, nr:{}});
const mem = {};
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY())); if (s && s.col) return Object.assign(fresh(), s); } catch (e) {}
  return mem[KEY()] || fresh();
}
function save() { mem[KEY()] = S; try { localStorage.setItem(KEY(), JSON.stringify(S)); } catch (e) {} }
let S = load();
const net = () => NETS.find(n => n.id === S.net && n.lvl <= S.lvl) || NETS[0];

/* ---------- losowanie ---------- */
function pick(list, weight) {
  const w = list.map(weight), sum = w.reduce((a, b) => a + b, 0);
  let x = Math.random() * sum;
  for (let i = 0; i < list.length; i++) if ((x -= w[i]) < 0) return list[i];
  return list[list.length - 1];
}
function rollCard(spotLuck, force) {
  const nt = net(), luck = spotLuck * nt.luck * levelLuck(S.lvl) * (test ? +$('tLuck').value : 1);
  let tier = (force && force.tier) || pick(['n','t','u'], t => t === 'n' ? 83 : (t === 't' ? 14 : 3) * nt.big);
  const weight = (r, i) => (i >= 2 ? r.w * luck : r.w) * (tier === 't' && i >= 2 ? 1.5 : 1) * (tier === 'u' && i < 2 ? 0 : 1);
  const r = (force && force.r) || pick(RAR, (r, ) => weight(r, RAR.indexOf(r)));
  const kg = tier === 'u' ? rnd(1.35, 1.5) : tier === 't' ? rnd(.9, 1.34) : clamp(.62 + (Math.random() + Math.random() - 1) * .3, .3, .89);
  return {r:r.k, tier, kg:+kg.toFixed(2)};
}
const rank = c => RAR.findIndex(r => r.k === c.r) * 10 + 'ntu'.indexOf(c.tier);
const info = c => RAR.find(r => r.k === c.r);

function makeCatch(spot) {
  const force = test ? {r:RAR.find(r => r.k === $('tRar').value), tier:$('tTier').value} : null;
  const cards = [];
  for (let i = 0; i < 5; i++) cards.push(rollCard(spot.m, i === 4 ? force : null));
  cards.sort((a, b) => rank(a) - rank(b));
  const now = new Date(), p = n => String(n).padStart(2, '0');
  const d = `${p(now.getDate())}.${p(now.getMonth() + 1)}.${now.getFullYear()}, ${p(now.getHours())}:${p(now.getMinutes())}`;
  let gained = 0;
  for (const c of cards) {
    S.nr[c.r] = (S.nr[c.r] || 0) + 1;
    Object.assign(c, {d, nr:'#' + String(S.nr[c.r]).padStart(4, '0'), net:net().n, p:OKAZ.CH[c.r]});
    const slot = S.col[c.r] || (S.col[c.r] = {count:0, best:{}});
    c.isNew = !slot.best[c.tier];
    slot.count++;
    if (!slot.best[c.tier] || slot.best[c.tier].kg < c.kg) slot.best[c.tier] = {kg:c.kg, d:c.d, nr:c.nr, net:c.net, p:c.p};
    gained += Math.round(info(c).xp * TIER[c.tier].xp);
  }
  const before = S.lvl;
  S.casts++; S.xp += gained;
  while (S.xp >= maxXp(S.lvl) && S.lvl < 30) { S.xp -= maxXp(S.lvl); S.lvl++; }
  save();
  return {cards, gained, up:S.lvl > before};
}

/* ---------- dzwiek (syntezowany) ---------- */
let ac = null, muted = false;
try { muted = localStorage.getItem('catchit.mute') === '1'; } catch (e) {}
function audio() {
  if (muted) return null;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { return null; }
  return ac;
}
function tone(f, dur, type = 'sine', vol = .12, delay = 0, slide) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, freq, vol = .2, delay = 0, q = .8) {
  const a = audio(); if (!a) return;
  const n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.6);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + delay);
}
const CHORD = [523, 659, 784, 1047, 1319, 1568, 2093];
function fanfare(i, tier) {
  for (let j = 0; j <= i; j++) tone(CHORD[j], .45 + i * .08, j % 2 ? 'sine' : 'triangle', .09, j * .07);
  if (i >= 4) { tone(131, 1.4, 'sawtooth', .06); noise(1.2, 6000, .06, .1); }
  if (tier !== 'n') for (let j = 0; j < (tier === 'u' ? 5 : 3); j++) tone(1760 + j * 220, .18, 'sine', .07, .5 + j * .09);
}
const heartbeat = n => { for (let i = 0; i < n; i++) { tone(62, .16, 'sine', .35, i * .62); tone(52, .2, 'sine', .28, i * .62 + .17); } };

/* ---------- lowisko ---------- */
const cv = $('scene'), cx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1, spots = [], phase = 'idle', t0 = 0, target = null, progress = 0, result = null, best = null, parts = [], ripples = [], flash = 0, shown = 0;
const horizon = () => H * .34;
function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
  cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const s of spots) place(s); drawSpots();
}
function place(s) { s.x = s.u * W; s.y = horizon() + s.v * (H - horizon()); }
function newSpots() {
  const cells = [[.24,.2],[.74,.18],[.3,.52],[.72,.55]];
  spots = cells.map(([u, v]) => { const s = Object.assign({}, pick(SPOTS, s => s.p), {u:u + rnd(-.06, .06), v:v + rnd(-.05, .05), seed:rnd(0, 9)}); place(s); return s; });
  drawSpots();
}
function drawSpots() {
  const box = $('spots'); box.textContent = '';
  if (phase !== 'idle') return;
  spots.forEach(s => {
    const b = document.createElement('button'); b.type = 'button';
    b.style.cssText = `left:${s.x}px;top:${s.y + 14}px;--c:${s.c}`;
    b.innerHTML = `<span><b>${s.n}</b>szansa ×${String(s.m).replace('.', ',')}</span>`;
    b.onclick = () => cast(s); box.append(b);
  });
}
function setPhase(p) { phase = p; t0 = performance.now(); }
function cast(s) {
  if (phase !== 'idle') return;
  target = s; progress = 0; shown = 0; setPhase('throw'); drawSpots(); $('hint').textContent = '';
  noise(.6, 900, .12, 0, 2); tone(220, .5, 'sine', .05, 0, 660);
}
function splash(x, y, n, color, force = 1) {
  for (let i = 0; i < n; i++) parts.push({x:x + rnd(-30, 30), y:y + rnd(-6, 6), vx:rnd(-90, 90) * force, vy:rnd(-260, -60) * force, g:520, life:rnd(.5, 1.1), t:0, s:rnd(1.2, 3.6), c:color});
  for (let i = 0; i < 4; i++) ripples.push({x, y, r:8, v:60 + i * 30, t:-i * .14, life:1.3, c:color});
}
function land() {
  setPhase('sink'); splash(target.x, target.y, still ? 10 : 60, '#cfe8ff');
  noise(.7, 700, .35); noise(.5, 2400, .15, .05);
  result = makeCatch(target); best = result.cards[4];
}
function startHaul() {
  setPhase('haul'); $('haul').hidden = false; $('hint').textContent = 'Coś się szarpie! Ciągnij sieć';
  $('haul').style.setProperty('--g', '#e8eef7'); $('haulBar').style.width = '0';
}
// kolor blysku rosnie etapami az do najlepszej karty w sieci
function glowColor() {
  const top = RAR.findIndex(r => r.k === best.r), step = progress < .3 ? 0 : progress < .55 ? 2 : progress < .8 ? 3 : 6;
  return RAR[Math.min(top, step)];
}
function pull(amount) {
  if (phase !== 'haul') return;
  progress = Math.min(1, progress + amount);
  $('haulBar').style.width = progress * 100 + '%';
  const g = glowColor(), i = RAR.indexOf(g);
  $('haul').style.setProperty('--g', g.c);
  if (i > shown) { shown = i; flash = 1; splash(target.x, target.y, 36, g.c, 1.2); tone(CHORD[i], .5, 'triangle', .16); noise(.4, 3000, .15); if (navigator.vibrate) navigator.vibrate(40 + i * 20); }
  else { noise(.18, 500 + progress * 900, .12); splash(target.x + rnd(-20, 20), netPos().y, 6, '#cfe8ff', .5); }
  if (progress >= 1) { setPhase('lift'); $('haul').hidden = true; $('hint').textContent = ''; splash(netPos().x, netPos().y, still ? 10 : 90, info(best).c, 1.5); noise(.9, 1200, .35); }
}
$('pull').onclick = () => pull(.085);
let dragY = null;
$('lake').addEventListener('pointerdown', e => { dragY = e.clientY; });
$('lake').addEventListener('pointermove', e => { if (dragY !== null && dragY - e.clientY > 18) { pull(.05); dragY = e.clientY; } });
addEventListener('pointerup', () => dragY = null);
addEventListener('keydown', e => { if (e.code === 'Space' && phase === 'haul' && e.target !== $('pull')) { e.preventDefault(); pull(.085); } });

const home = () => ({x:W / 2, y:H - 70});
function netPos() {
  const h = home(), k = progress;
  return {x:target.x + (h.x - target.x) * k * .8, y:target.y + (h.y - 50 - target.y) * k * .75};
}
function drawNet(x, y, r, squash, spin, alpha, color) {
  cx.save(); cx.translate(x, y); cx.globalAlpha = alpha; cx.strokeStyle = color; cx.lineWidth = 1.3;
  const N = 14;
  for (let ring = 1; ring <= 4; ring++) {
    cx.beginPath();
    for (let i = 0; i <= N; i++) { const a = i / N * 6.283 + spin, rr = r * ring / 4 * (1 + .05 * Math.sin(a * 3 + spin * 4)); const px = Math.cos(a) * rr, py = Math.sin(a) * rr * squash; i ? cx.quadraticCurveTo(Math.cos(a - .22) * rr * .93, Math.sin(a - .22) * rr * .93 * squash, px, py) : cx.moveTo(px, py); }
    cx.stroke();
  }
  cx.beginPath();
  for (let i = 0; i < N; i++) { const a = i / N * 6.283 + spin; cx.moveTo(0, 0); cx.lineTo(Math.cos(a) * r, Math.sin(a) * r * squash); }
  cx.stroke();
  cx.fillStyle = '#6f7785';
  for (let i = 0; i < N; i++) { const a = i / N * 6.283 + spin; cx.beginPath(); cx.arc(Math.cos(a) * r, Math.sin(a) * r * squash, 2.6, 0, 7); cx.fill(); }
  cx.restore();
}
function background(t) {
  const h = horizon();
  let g = cx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#05080f'); g.addColorStop(.7, '#13233a'); g.addColorStop(1, '#4a3a4e');
  cx.fillStyle = g; cx.fillRect(0, 0, W, h);
  cx.fillStyle = '#fff';
  for (let i = 0; i < 60; i++) { cx.globalAlpha = .25 + .35 * Math.abs(Math.sin(t * .6 + i)); cx.fillRect((i * 137.5) % W, (i * 71.3) % (h * .7), 1.4, 1.4); }
  cx.globalAlpha = 1;
  const mx = W * .78, my = h * .34;
  g = cx.createRadialGradient(mx, my, 4, mx, my, 90); g.addColorStop(0, '#fff6dccc'); g.addColorStop(.2, '#f4e3b044'); g.addColorStop(1, '#0000');
  cx.fillStyle = g; cx.fillRect(mx - 90, my - 90, 180, 180);
  cx.fillStyle = '#f7efd8'; cx.beginPath(); cx.arc(mx, my, 17, 0, 7); cx.fill();
  g = cx.createLinearGradient(0, h, 0, H); g.addColorStop(0, '#1b2b44'); g.addColorStop(.35, '#0c1c2e'); g.addColorStop(1, '#030a12');
  cx.fillStyle = g; cx.fillRect(0, h, W, H - h);
  // cyprysy na brzegu
  cx.fillStyle = '#04080d';
  cx.beginPath(); cx.moveTo(0, h);
  for (let x = 0; x <= W + 12; x += 9) { const edge = Math.pow(Math.abs(x / W - .5) * 2, 2); cx.lineTo(x, h - 8 - edge * 46 - 14 * Math.abs(Math.sin(x * .071) * Math.sin(x * .023 + 2)) - (x % 27 < 9 ? 12 * edge : 0)); }
  cx.lineTo(W, h + 3); cx.lineTo(0, h + 3); cx.fill();
  // odbicie ksiezyca i fale
  for (let i = 0; i < 26; i++) {
    const y = h + 6 + Math.pow(i / 26, 1.4) * (H - h), w = 8 + i * 2.4 + 8 * Math.sin(t * 1.7 + i * 2);
    cx.fillStyle = `rgba(247,230,180,${.32 * (1 - i / 30)})`; cx.fillRect(mx - w / 2 + 7 * Math.sin(t + i), y, w, 1.6);
  }
  cx.strokeStyle = '#7fa8d01c'; cx.lineWidth = 1.2;
  for (let i = 0; i < 34; i++) {
    const y = h + 12 + (i * 53) % Math.max(1, H - h - 20), x = ((i * 191 + t * (6 + i % 5)) % (W + 80)) - 40, w = 16 + (i % 4) * 14;
    cx.beginPath(); cx.moveTo(x, y); cx.quadraticCurveTo(x + w / 2, y - 3, x + w, y); cx.stroke();
  }
}
function drawSpot(s, t, a) {
  cx.save(); cx.translate(s.x, s.y); cx.globalAlpha = a; cx.strokeStyle = s.c; cx.fillStyle = s.c;
  const g = cx.createRadialGradient(0, 0, 2, 0, 0, 46); g.addColorStop(0, s.c + (s.m > 2 ? '77' : '3a')); g.addColorStop(1, s.c + '00');
  cx.save(); cx.scale(1, .42); cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, 46, 0, 7); cx.fill(); cx.restore();
  for (let i = 0; i < 3; i++) { const k = (t * .45 + i / 3 + s.seed) % 1; cx.globalAlpha = a * (1 - k) * .8; cx.beginPath(); cx.ellipse(0, 0, 8 + k * 40, (8 + k * 40) * .36, 0, 0, 7); cx.stroke(); }
  cx.globalAlpha = a;
  if (s.fx === 'bubbles') for (let i = 0; i < 7; i++) { const k = (t * .8 + i * .37) % 1; cx.beginPath(); cx.arc(Math.sin(i * 5) * 20, 6 - k * 26, 1.5 + (i % 3), 0, 7); cx.stroke(); }
  if (s.fx === 'swirl') for (let i = 0; i < 3; i++) { cx.beginPath(); cx.ellipse(0, 0, 12 + i * 9, 5 + i * 3.4, 0, t * 3 + i * 2, t * 3 + i * 2 + 3.6); cx.stroke(); }
  if (s.fx === 'glint') for (let i = 0; i < 4; i++) { const k = Math.max(0, Math.sin(t * 3 + i * 1.9 + s.seed)), x = Math.cos(i * 2.3 + s.seed) * 26, y = Math.sin(i * 3.1) * 9 - 6, z = 7 * k * k; cx.beginPath(); cx.moveTo(x - z, y); cx.lineTo(x, y - z * .2); cx.lineTo(x + z, y); cx.lineTo(x, y + z * .2); cx.closePath(); cx.moveTo(x, y - z); cx.lineTo(x + z * .2, y); cx.lineTo(x, y + z); cx.lineTo(x - z * .2, y); cx.fill(); }
  cx.restore();
}
let last = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (ms - last) / 1000 || 0); last = ms;
  if ($('lake').hidden || !$('open').hidden || !$('view').hidden || !W) return;
  const t = ms / 1000, el = (ms - t0) / 1000, color = net().c;
  background(t);
  if (phase === 'idle') spots.forEach(s => drawSpot(s, t, 1));
  else if (target) drawSpot(target, t, phase === 'haul' ? .5 : .8);
  if (phase === 'throw') {
    const k = Math.min(1, el / (still ? .2 : .95)), e = 1 - Math.pow(1 - k, 2), h = home();
    const x = h.x + (target.x - h.x) * e, y = h.y + (target.y - h.y) * e - Math.sin(k * Math.PI) * H * .28;
    cx.strokeStyle = '#cbb892aa'; cx.beginPath(); cx.moveTo(h.x, H + 10); cx.quadraticCurveTo((h.x + x) / 2, y - 20, x, y); cx.stroke();
    drawNet(x, y, 14 + 56 * Math.sin(k * 1.9), .85 - .45 * k, k * 5, 1, color);
    if (k >= 1) land();
  }
  if (phase === 'sink') {
    const k = Math.min(1, el / (still ? .2 : 1.1));
    drawNet(target.x, target.y + k * 8, 62 - k * 14, .4, 5, 1 - k * .65, color);
    if (k >= 1) startHaul();
  }
  if (phase === 'haul') {
    const p = netPos(), jerk = Math.sin(t * 34) * (2 + progress * 8) * Math.max(0, Math.sin(t * 2.7)), g = glowColor();
    const gr = cx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 70 + progress * 90);
    gr.addColorStop(0, g.c + 'cc'); gr.addColorStop(.4, g.c + '44'); gr.addColorStop(1, g.c + '00');
    cx.globalAlpha = .35 + progress * .5 + .2 * Math.sin(t * (4 + progress * 10)); cx.fillStyle = gr; cx.fillRect(0, 0, W, H); cx.globalAlpha = 1;
    cx.strokeStyle = '#cbb892'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(W / 2, H + 10); cx.quadraticCurveTo((W / 2 + p.x) / 2 + jerk * 2, (H + p.y) / 2, p.x + jerk, p.y); cx.stroke();
    drawNet(p.x + jerk, p.y, 46 + progress * 14, .55 + progress * .2, 5 + Math.sin(t * 3) * .08, .55 + progress * .45, color);
    // cienie ryb w sieci
    for (let i = 0; i < 5; i++) { const a = t * (2 + i * .3) + i * 1.3; cx.save(); cx.translate(p.x + jerk + Math.cos(a) * 22, p.y + Math.sin(a * 1.4) * 10); cx.rotate(Math.sin(a) * .7); cx.fillStyle = '#02060caa'; cx.beginPath(); cx.ellipse(0, 0, 13, 4.5, 0, 0, 7); cx.fill(); cx.beginPath(); cx.moveTo(11, 0); cx.lineTo(20, -5); cx.lineTo(20, 5); cx.fill(); cx.restore(); }
  }
  if (phase === 'lift') {
    const p = netPos(), k = Math.min(1, el / (still ? .2 : .9));
    drawNet(p.x, p.y - k * H * .25, 60 + k * 50, .75, 5 + k * 2, 1 - k * .5, color);
    cx.fillStyle = info(best).c; cx.globalAlpha = k * .85; cx.fillRect(0, 0, W, H); cx.globalAlpha = 1;
    if (k >= 1) { setPhase('done'); openPack(); }
  }
  for (const r of ripples) { r.t += dt; if (r.t < 0) continue; const k = r.t / r.life; cx.strokeStyle = r.c; cx.globalAlpha = Math.max(0, 1 - k) * .7; cx.beginPath(); cx.ellipse(r.x, r.y, r.r + r.v * r.t, (r.r + r.v * r.t) * .36, 0, 0, 7); cx.stroke(); }
  for (const p of parts) { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; cx.globalAlpha = Math.max(0, 1 - p.t / p.life); cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.s, 0, 7); cx.fill(); }
  cx.globalAlpha = 1;
  ripples = ripples.filter(r => r.t < r.life); parts = parts.filter(p => p.t < p.life);
  if (flash > 0) { cx.fillStyle = glowColor().c; cx.globalAlpha = flash * .6; cx.fillRect(0, 0, W, H); cx.globalAlpha = 1; flash -= dt * 2.5; }
}

/* ---------- rewers i obrazy kart ---------- */
function makeBack() {
  const c = document.createElement('canvas'); c.width = 540; c.height = 720; const x = c.getContext('2d');
  let g = x.createRadialGradient(270, 360, 20, 270, 360, 460); g.addColorStop(0, '#17304a'); g.addColorStop(.55, '#0a1524'); g.addColorStop(1, '#04070d');
  x.fillStyle = g; x.fillRect(0, 0, 540, 720);
  x.strokeStyle = '#c9a95a33'; x.lineWidth = 1.4;
  for (let i = -16; i < 30; i++) for (const d of [1, -1]) { x.beginPath(); for (let y = 0; y <= 720; y += 12) { const px = i * 42 + d * y * .72 + 5 * Math.sin(y / 34); y ? x.lineTo(px + (d < 0 ? 540 : 0) - (d < 0 ? 0 : 0), y) : x.moveTo(px + (d < 0 ? 540 : 0), y); } x.stroke(); }
  const gold = x.createLinearGradient(0, 0, 540, 720); gold.addColorStop(0, '#f8e3a0'); gold.addColorStop(.3, '#8d6a22'); gold.addColorStop(.55, '#f3d47c'); gold.addColorStop(.8, '#7a5a1a'); gold.addColorStop(1, '#f8e3a0');
  x.strokeStyle = gold; x.lineWidth = 16; x.beginPath(); x.roundRect(12, 12, 516, 696, 28); x.stroke();
  x.lineWidth = 3; x.beginPath(); x.roundRect(32, 32, 476, 656, 18); x.stroke();
  for (const [a, b] of [[56, 56], [484, 56], [56, 664], [484, 664]]) { x.lineWidth = 3; x.beginPath(); x.arc(a, b, 11, 0, 7); x.stroke(); }
  x.fillStyle = '#060b14'; x.beginPath(); x.arc(270, 330, 148, 0, 7); x.fill();
  for (const [r, w] of [[148, 8], [166, 2], [188, 1.4], [214, 1]]) { x.lineWidth = w; x.beginPath(); x.arc(270, 330, r, 0, 7); x.stroke(); }
  x.save(); x.translate(270 - 108, 330 - 108); x.scale(4.5, 4.5);
  const red = x.createLinearGradient(0, 0, 48, 48); red.addColorStop(0, '#ff3b4b'); red.addColorStop(1, '#b50d1e'); x.fillStyle = red; x.shadowColor = '#ff1f3d'; x.shadowBlur = 30;
  ['M8 15 16 7l5 5-2 2v18l5 5-6 3-10-9z', 'M16 7l9-4 6 6 9 7v17l-9 8-6-4 6-5V17l-9-7-4 2z', 'M23.2 14h1.8v17l-.9 2-.9-2z', 'M12 36l6-5c8 1 12 7 17 10 3 1.5 6 0 8-3-1 7-7 11-13 8-6-3-9-9-18-10z'].forEach(d => x.fill(new Path2D(d)));
  x.restore();
  x.textAlign = 'center'; x.fillStyle = gold; x.font = 'italic 800 68px system-ui, sans-serif'; x.fillText('CATCHIT', 270, 596);
  x.font = '600 19px system-ui, sans-serif'; x.fillText('L O N E   S T A R   L A K E', 270, 634);
  return c.toDataURL('image/jpeg', .9);
}
const BACK = makeBack();
const imgs = {};
function thumb(key) {
  if (!imgs[key]) imgs[key] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `catchit/mini/${key}.webp?v=03`; });
  return imgs[key];
}
async function paint(canvas, c) {
  const [img] = await Promise.all([thumb(c.r + c.tier), OKAZ.ready]);
  const x = canvas.getContext('2d'); x.clearRect(0, 0, canvas.width, canvas.height);
  x.drawImage(img, 0, 0, canvas.width, canvas.height);
  OKAZ.draw(x, canvas.width, c.r, c);
}
function cardCanvas() { const c = document.createElement('canvas'); c.width = 540; c.height = 720; return c; }

/* ---------- efekty przy odslanianiu, kazda rzadkosc po swojemu ---------- */
const fx = $('fx'), f = fx.getContext('2d');
let fp = [], beams = null, fxOn = false, fxLast = 0;
function fxStart(c) {
  const b = $('flip').getBoundingClientRect(), X = b.left + b.width / 2, Y = b.top + b.height / 2, r = info(c), many = still ? 0 : 1;
  fx.width = innerWidth; fx.height = innerHeight;
  const add = o => fp.push(Object.assign({t:0, life:rnd(.9, 1.8), vx:0, vy:0, g:0, rot:rnd(0, 6), vr:rnd(-4, 4), s:rnd(3, 8), c:r.c, x:X, y:Y}, o));
  const burst = (n, speed, o) => { for (let i = 0; i < n * many; i++) { const a = rnd(0, 6.283), v = rnd(speed * .3, speed); add(Object.assign({vx:Math.cos(a) * v, vy:Math.sin(a) * v}, typeof o === 'function' ? o(i) : o)); } };
  beams = null;
  if (c.r === 'z') burst(22, 220, () => ({kind:'drop', c:'#cfe0ee', g:500, s:rnd(2, 4)}));
  if (c.r === 'n') for (let i = 0; i < 46 * many; i++) add({kind:'bubble', x:X + rnd(-b.width * .7, b.width * .7), y:Y + rnd(0, b.height * .7), vy:rnd(-190, -60), s:rnd(3, 11), life:rnd(1.2, 2.4)});
  if (c.r === 'r') for (let i = 0; i < 70 * many; i++) add({kind:'stream', x:-rnd(0, innerWidth), y:Y + rnd(-b.height * .6, b.height * .6), vx:rnd(700, 1300), s:rnd(30, 110), c:i % 3 ? '#4aa8ff' : '#cbe6ff', life:1.6});
  if (c.r === 'e') burst(130, 520, i => ({kind:'flake', c:`hsl(${260 + rnd(-40, 90)},95%,${rnd(60, 80)}%)`, g:120, s:rnd(3, 9), life:rnd(1.2, 2.4)}));
  if (c.r === 'l') { beams = {x:X, y:Y, c:'247,201,72', t:0, life:3.2}; burst(90, 380, () => ({kind:'spark', c:'#ffe38a', g:60, life:rnd(1, 2.5)})); for (let i = 0; i < 4 * many; i++) add({kind:'fly', x:i % 2 ? -40 : innerWidth + 40, y:Y + rnd(-b.height * .5, b.height * .4), vx:(i % 2 ? 1 : -1) * rnd(170, 300), s:rnd(14, 22), life:3.5}); }
  if (c.r === 'm') { beams = {x:X, y:Y, c:'255,30,80', t:0, life:3.4, beat:true}; burst(80, 640, () => ({kind:'shard', c:['#ff2d55', '#ff8598', '#a3002a'][Math.floor(rnd(0, 3))], g:520, s:rnd(7, 20), life:rnd(1.1, 2.2)})); }
  if (c.r === 's') { beams = {x:X, y:Y, c:'235,238,255', t:0, life:4}; burst(120, 300, () => ({kind:'spark', c:'#ffffff', life:rnd(1.5, 3.5), s:rnd(2, 5)})); }
  if (c.tier !== 'n') burst(c.tier === 'u' ? 60 : 34, 460, () => ({kind:'star', c:c.tier === 'u' ? (c.r === 'm' ? '#ff5c7a' : '#ffffff') : '#ffd75e', g:200, s:rnd(5, 12), life:rnd(1, 2)}));
  if (!fxOn) { fxOn = true; fxLast = performance.now(); requestAnimationFrame(fxFrame); }
}
function fxClear() { fp = []; beams = null; f.clearRect(0, 0, fx.width, fx.height); }
function fxFrame(ms) {
  const dt = Math.min(.05, (ms - fxLast) / 1000); fxLast = ms;
  f.clearRect(0, 0, fx.width, fx.height);
  f.globalCompositeOperation = 'lighter';
  if (beams) {
    beams.t += dt; const k = beams.t / beams.life, a = Math.max(0, 1 - k) * (beams.beat ? .45 + .55 * Math.pow(Math.abs(Math.sin(beams.t * 5)), 6) : 1);
    const R = Math.max(fx.width, fx.height);
    for (let i = 0; i < 14; i++) { const an = i / 14 * 6.283 + beams.t * .35; f.fillStyle = `rgba(${beams.c},${.11 * a})`; f.beginPath(); f.moveTo(beams.x, beams.y); f.arc(beams.x, beams.y, R, an, an + .17); f.fill(); }
    const g = f.createRadialGradient(beams.x, beams.y, 40, beams.x, beams.y, R * .6); g.addColorStop(0, `rgba(${beams.c},0)`); g.addColorStop(.35, `rgba(${beams.c},${.14 * a})`); g.addColorStop(1, `rgba(${beams.c},0)`); f.fillStyle = g; f.fillRect(0, 0, fx.width, fx.height);
    if (k >= 1) beams = null;
  }
  for (const p of fp) {
    p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    const a = clamp((1 - p.t / p.life) * 1.6, 0, 1);
    f.save(); f.translate(p.x, p.y); f.globalAlpha = a; f.fillStyle = f.strokeStyle = p.c; f.lineWidth = 1.5;
    if (p.kind === 'bubble') { f.translate(Math.sin(p.t * 5 + p.rot) * 8, 0); f.beginPath(); f.arc(0, 0, p.s, 0, 7); f.stroke(); f.beginPath(); f.arc(-p.s * .3, -p.s * .3, p.s * .2, 0, 7); f.fill(); }
    else if (p.kind === 'stream') { const g = f.createLinearGradient(-p.s, 0, 0, 0); g.addColorStop(0, '#0000'); g.addColorStop(1, p.c); f.strokeStyle = g; f.lineWidth = 2.4; f.beginPath(); f.moveTo(-p.s, Math.sin(p.x / 60) * 6); f.quadraticCurveTo(-p.s / 2, -6, 0, 0); f.stroke(); }
    else if (p.kind === 'flake') { f.rotate(p.rot); f.scale(Math.abs(Math.sin(p.t * 7 + p.rot)) + .15, 1); f.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); }
    else if (p.kind === 'shard') { f.globalCompositeOperation = 'source-over'; f.rotate(p.rot); f.beginPath(); f.moveTo(0, -p.s); f.lineTo(p.s * .5, p.s * .2); f.lineTo(-p.s * .25, p.s * .7); f.closePath(); f.fill(); f.strokeStyle = '#ffd5dd'; f.lineWidth = .8; f.stroke(); }
    else if (p.kind === 'star') { f.rotate(p.rot); f.beginPath(); for (let i = 0; i < 10; i++) { const an = i * Math.PI / 5, l = i % 2 ? p.s * .45 : p.s; f.lineTo(Math.cos(an) * l, Math.sin(an) * l); } f.fill(); }
    else if (p.kind === 'fly') { // wazka jak na karcie legendarnej
      f.translate(0, Math.sin(p.t * 6 + p.rot) * 18); f.scale(Math.sign(p.vx), 1); const s = p.s, flap = .5 + .5 * Math.abs(Math.sin(p.t * 40));
      f.fillStyle = '#fff3c0'; f.globalAlpha = a * .55; for (const [dx, ang] of [[2, -.5], [-6, -.9], [2, .5], [-6, .9]]) { f.save(); f.translate(dx, 0); f.rotate(ang * flap); f.beginPath(); f.ellipse(0, Math.sign(ang) * s * .7, s * .22, s * .75, 0, 0, 7); f.fill(); f.restore(); }
      f.globalAlpha = a; f.strokeStyle = '#f7c948'; f.lineWidth = 3; f.beginPath(); f.moveTo(-s * 1.4, 2); f.lineTo(s * .4, 0); f.stroke(); f.fillStyle = '#ffd75e'; f.beginPath(); f.arc(s * .55, 0, s * .2, 0, 7); f.fill(); }
    else { f.beginPath(); f.arc(0, 0, p.s * (p.kind === 'spark' ? .6 : 1), 0, 7); f.fill(); }
    f.restore();
  }
  f.globalCompositeOperation = 'source-over';
  fp = fp.filter(p => p.t < p.life);
  if (fp.length || beams) requestAnimationFrame(fxFrame); else { fxOn = false; f.clearRect(0, 0, fx.width, fx.height); }
}

/* ---------- odslanianie ---------- */
let idx = 0, state = 'back', timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, still ? Math.min(ms, 120) : ms));
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
const flipBtn = $('flip'), back = flipBtn.querySelector('.back'), front = flipBtn.querySelector('.front');
back.style.backgroundImage = `url(${BACK})`;
function openPack() {
  idx = 0; $('open').hidden = false; $('stage').hidden = false; $('sum').hidden = true;
  result.cards.forEach(c => thumb(c.r + c.tier));
  noise(.5, 1800, .15); showBack();
}
function showBack() {
  clearTimers(); fxClear(); state = 'back';
  const c = result.cards[idx];
  flipBtn.className = ''; flipBtn.querySelector('.inner').style.transition = 'none';
  void flipBtn.offsetWidth; flipBtn.querySelector('.inner').style.transition = '';
  flipBtn.classList.add('enter');
  $('open').classList.remove('dark'); $('open').style.setProperty('--c', '#fff'); flipBtn.style.setProperty('--leak', '#3a5a80');
  $('step').textContent = `KARTA ${idx + 1} / 5`; $('what').textContent = ''; $('zoom').hidden = true;
  $('next').textContent = 'Odkryj'; $('skip').hidden = false;
  paint(front, c);
}
function reveal() {
  if (state !== 'back') return;
  const c = result.cards[idx], r = info(c), i = RAR.indexOf(r);
  if (i >= 4) { // cisza przed mocna karta
    state = 'wait'; flipBtn.style.setProperty('--leak', r.c); flipBtn.classList.add('shake');
    if (i === 6) $('open').classList.add('dark');
    heartbeat(i - 2); $('what').textContent = '…';
    later(flipNow, 600 + (i - 3) * 600);
  } else if (i >= 2) { state = 'wait'; flipBtn.style.setProperty('--leak', r.c); flipBtn.classList.add('shake'); tone(300, .35, 'sine', .07, 0, 900); later(flipNow, 350); }
  else flipNow();
}
function flipNow() {
  const c = result.cards[idx], r = info(c);
  state = 'open';
  flipBtn.className = 'open'; $('open').style.setProperty('--c', r.c);
  noise(.22, 2600, .18);
  later(() => { fxStart(c); fanfare(RAR.indexOf(r), c.tier); if (navigator.vibrate && RAR.indexOf(r) >= 3) navigator.vibrate([60, 40, 120]); }, 260);
  $('what').innerHTML = `${r.n.toUpperCase()}${c.isNew ? ' · NOWA!' : ''}<br>${TIER[c.tier].n || c.kg.toFixed(2) + ' kg'}`;
  $('zoom').hidden = false; $('next').textContent = idx < 4 ? 'Następna' : 'Podsumowanie'; $('skip').hidden = idx === 4;
  // Sekretna sama wyrywa sie z deski
  if (c.r === 's') later(() => view(c), 2600);
}
function advance() {
  if (state === 'back') reveal();
  else if (state === 'open') { if (idx < 4) { idx++; showBack(); } else summary(); }
}
flipBtn.onclick = advance; $('next').onclick = advance;
$('zoom').onclick = () => view(result.cards[idx]);
$('skip').onclick = () => { // przeskakuje slabe karty, mocnych nie da sie przeoczyc
  const j = result.cards.findIndex((c, k) => k > idx - (state === 'back' ? 1 : 0) && RAR.indexOf(info(c)) >= 4);
  if (j >= 0 && !(j === idx && state !== 'back')) { idx = j; showBack(); reveal(); } else summary();
};
function summary() {
  clearTimers(); fxClear(); state = 'sum';
  $('stage').hidden = true; $('sum').hidden = false; $('open').classList.remove('dark');
  const list = $('sumList'); list.textContent = '';
  for (const c of result.cards) {
    const li = document.createElement('li'), b = document.createElement('button'), cc = cardCanvas();
    b.type = 'button'; b.className = 'mini'; b.style.setProperty('--c', info(c).c); b.setAttribute('aria-label', `${info(c).n} ${c.kg.toFixed(2)} kg`);
    b.append(cc); b.onclick = () => view(c); li.append(b); list.append(li); paint(cc, c);
  }
  $('sumXp').textContent = `+${result.gained} XP` + (result.up ? ` · AWANS na poziom ${S.lvl}!` : '');
  if (result.up) { fanfare(4, 'n'); }
  hud();
}
$('again').onclick = () => { $('open').hidden = true; phase = 'idle'; target = null; newSpots(); hint(); resize(); };

/* ---------- podglad z bliska ---------- */
let frameEl = null;
function view(c, name) {
  if (frameEl) return;
  const r = info(c);
  const q = c.kg ? new URLSearchParams({w:c.tier, kg:c.kg, d:c.d, nr:c.nr, p:c.p, net:c.net}).toString() : '';
  frameEl = document.createElement('iframe'); frameEl.title = 'Karta ' + r.n; frameEl.src = 'catchit/' + r.page + q;
  $('viewName').textContent = name || r.n; $('view').append(frameEl); $('view').hidden = false;
  history.pushState({card:1}, '');
}
function closeView() { if (!frameEl) return; frameEl.remove(); frameEl = null; $('view').hidden = true; }
$('viewX').onclick = () => history.back();
addEventListener('popstate', closeView);
addEventListener('keydown', e => { if (e.key === 'Escape' && frameEl) history.back(); });

/* ---------- binder, sieci, poziom ---------- */
function binder() {
  const all = $('showAll').checked, grid = $('grid'); grid.textContent = '';
  let have = 0, variants = 0;
  for (const r of RAR) {
    const slot = S.col[r.k], tiers = slot ? ['u','t','n'].filter(t => slot.best[t]) : [];
    if (slot) have++; variants += tiers.length;
    const li = document.createElement('li'); li.style.setProperty('--c', r.c);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mini';
    const open = (tier) => Object.assign({r:r.k, tier}, slot && slot.best[tier]);
    if (slot || all) {
      const c = tiers.length ? open(tiers[0]) : Object.assign({r:r.k, tier:'n'}, OKAZ.sample(r.k, 'n'));
      const cc = cardCanvas(); b.append(cc); paint(cc, c);
      b.setAttribute('aria-label', 'Obejrzyj kartę ' + r.n);
      b.onclick = () => view(tiers.length ? c : {r:r.k}, r.n);
    } else { b.classList.add('locked'); b.disabled = true; b.style.backgroundImage = `url(${BACK})`; b.setAttribute('aria-label', r.n + ': jeszcze nie złowiona'); }
    li.append(b);
    li.insertAdjacentHTML('beforeend', `<b>${r.n}</b><small>${slot ? 'złowione: ' + slot.count : 'jeszcze nie złowiona'} · szansa ${OKAZ.CH[r.k]}</small>`);
    if (tiers.length > 1) {
      const tags = document.createElement('div'); tags.className = 'tags';
      for (const t of tiers) { const x = document.createElement('button'); x.type = 'button'; x.textContent = {n:'Zwykła ryba', t:'Trofeum', u:'Unikat'}[t]; x.onclick = () => view(open(t), r.n); tags.append(x); }
      li.append(tags);
    }
    grid.append(li);
  }
  $('count').textContent = `Kolekcja ${have}/7 · warianty ${variants}/21 · rzuty: ${S.casts}`;
}
function netsTab() {
  const list = $('netList'); list.textContent = '';
  for (const n of NETS) {
    const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--c', n.c);
    b.disabled = n.lvl > S.lvl; b.setAttribute('aria-pressed', net() === n);
    b.innerHTML = `<i></i><span><strong>${n.n}</strong><small>${n.d}</small><small>${n.lvl > S.lvl ? '🔒 od poziomu ' + n.lvl : net() === n ? 'używana' : 'wybierz'}</small></span>`;
    b.onclick = () => { S.net = n.id; save(); netsTab(); hud(); };
    li.append(b); list.append(li);
  }
}
function hud() {
  $('lvlNum').textContent = 'Poziom ' + S.lvl;
  $('xpBar').style.width = Math.min(100, S.xp / maxXp(S.lvl) * 100) + '%';
  $('luckTxt').textContent = 'szczęście ×' + (levelLuck(S.lvl) * net().luck * (test ? +$('tLuck').value : 1)).toFixed(2).replace('.', ',');
}
const hint = () => { $('hint').textContent = 'Dotknij miejsca, żeby zarzucić sieć'; };
let tab = 'lake';
function show(name) {
  tab = name;
  for (const id of ['lake','binder','nets']) $(id).hidden = id !== name;
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === name);
  if (name === 'binder') binder(); if (name === 'nets') netsTab(); if (name === 'lake') resize();
}
for (const b of $('tabs').children) b.onclick = () => show(b.dataset.tab);
$('showAll').onchange = binder;
const sndLabel = () => { $('snd').textContent = muted ? '🔇' : '🔊'; };
$('snd').onclick = () => { muted = !muted; try { localStorage.setItem('catchit.mute', muted ? '1' : '0'); } catch (e) {} sndLabel(); };

/* ---------- tryb testowy ---------- */
for (const r of RAR) $('tRar').add(new Option(r.n, r.k));
function setTest(on) {
  if (phase !== 'idle' && phase !== 'done') return;
  test = on; S = load(); $('testBar').hidden = !on; $('testBtn').style.background = on ? '#6b5310' : '';
  hud(); newSpots(); show(tab);
}
$('testBtn').onclick = () => setTest(!test);
$('tLuck').onchange = hud;
$('tLvl').onclick = () => { if (S.lvl < 30) S.lvl++; save(); hud(); show(tab); };
$('tReset').onclick = () => { S = fresh(); save(); hud(); show(tab); };

addEventListener('resize', resize);
hud(); sndLabel(); hint(); resize(); newSpots(); requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('test')) setTest(true);
window.CATCHIT = {rollCard, RAR, pull, cast:i => cast(spots[i]), get phase() { return phase; }, get result() { return result; }};
})();
