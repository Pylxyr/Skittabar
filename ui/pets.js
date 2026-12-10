// name, body, belly, ears, extra. All original characters.
const CAST = [
 ['Hazel','#e0a52e','#f7d37a','girl','beret'],
 ['Cinder','#e8743b','#ffe0b0','fox','flame'], ['Nim','#8fc7ee','#eef8ff','none','hat'],
 ['Pip','#7fd1a4','#e5fff0','none','leaf'], ['Mochi','#f3a9c4','#fff0f5','bunny','bow'],
 ['Boulder','#c9a25a','#f1e0b5','round','horn'], ['Zappa','#9b7be0','#e9dfff','fox','antenna'],
 ['Bubbles','#4fb3c9','#d5f6ff','round','antenna'], ['Sprout','#8ab84a','#eef6c8','bunny','leaf'],
 ['Duke','#6b6f8a','#d8daea','round','hat'], ['Solara','#f6d04d','#fff7cf','fox','crown'],
 ['Kumo','#c9cbe0','#ffffff','bunny','antenna'], ['Pudding','#f2c879','#8a4b22','round','bow'],
 ['Fern','#5f9e6e','#d9f2d0','fox','leaf'], ['Ink','#4b4668','#b9b2e0','none','hat'], ['Tofu','#efe9dc','#fffdf5','round','horn']];
const BASE = CAST.length;
const cv = document.getElementById('c'), g = cv.getContext('2d');
let W, H;
function resize() {
  const d = devicePixelRatio; W = innerWidth; H = innerHeight;
  cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingEnabled = false;
}
addEventListener('resize', resize); resize();

let save = { taps: 0, love: {} };
try { Object.assign(save, JSON.parse(localStorage.getItem('skitta'))); } catch {}
setInterval(() => { try { localStorage.setItem('skitta', JSON.stringify(save)); } catch {} }, 3000);
const unlocked = () => Math.min(BASE, 1 + (save.taps >= 100) + Math.floor(save.taps / 400));
const nextAt = n => n === 1 ? 100 : (n - 1) * 400;

const off = document.createElement('canvas'); off.width = off.height = 48;
const o = off.getContext('2d', { willReadFrequently: true });
const dot = (x, y, w, h, c) => { o.fillStyle = c; o.fillRect(Math.round(x), Math.round(y), w, h); };
const shade = c => '#' + [1,3,5].map(i => Math.round(parseInt(c.slice(i, i+2), 16) * .78).toString(16).padStart(2,'0')).join('');
function oval(cx, cy, rx, ry, c) {
  const s = shade(c);
  for (let y = Math.floor(cy-ry); y <= cy+ry; y++) for (let x = Math.floor(cx-rx); x <= cx+rx; x++) {
    const dx = (x-cx)/rx, dy = (y-cy)/ry;
    if (dx*dx + dy*dy <= 1) dot(x, y, 1, 1, dx*.5 + dy > .55 ? s : c);
  }
}
function sprite(p, t) {
  const [, body, belly, ears, extra] = CAST[p.i], s = p.state;
  const f = Math.floor(t * 8) % 2, asleep = s === 'sleep', sit = asleep || s === 'sit';
  const bob = s === 'walk' || s === 'dance' ? f : Math.sin(t*3 + p.i) > .6 ? 1 : 0;
  const y = (sit ? 4 : 0) + bob;
  o.clearRect(0, 0, 48, 48);
  const wind = s === 'breeze' ? 3 + f : 0, ink = '#2b1d2e', skin = '#ffd9bd', hair = '#9a4a32';
  if (ears === 'girl') {
    oval(24 - wind, 22+y, 13, 12, hair);
    for (const [x, k] of [[20, f], [28, 1-f]]) { const up = s === 'walk' || s === 'breeze' ? k*2 : 0; if (!sit) { dot(x-1, 40-up, 3, 4, skin); dot(x-2, 44-up, 5, 2, '#6b3b2a'); } }
    oval(24, 40+y*.5, 10, 3, '#3f7d5c'); oval(24, 34+y*.6, 8, 7, body); dot(22, 31+y, 5, 2, belly);
    for (const d of [-1, 1]) {
      const up = s === 'wave' && d > 0 || s === 'held' || s === 'happy', hy = up ? 27+y+f*2 : 36+y + (s === 'tap' && p.paw === d ? 4 : 0);
      oval(24 + d*(up ? 13 : 9), hy, 2, 2, skin);
    }
    oval(24, 18+y, 13, 11, hair); oval(24, 22+y, 10, 8, skin);
    for (let x = 15; x < 34; x += 4) oval(x, 15+y + (x % 8 ? 1 : 0), 3, 3, hair);
    for (const d of [-1, 1]) { oval(24 + d*11 - wind, 24+y, 3, 4, hair); }
  } else {
  oval(10 + (s === 'dance' ? f*2 : Math.sin(t*4)), 34+y/2, 6, 4, body);           // tail
  if (!sit) { oval(18, 43 - (s === 'walk' && f)*2, 4, 3, body); oval(30, 43 - (s === 'walk' && !f)*2, 4, 3, body); }
  oval(24, 35+y*.6, 11, 9, body); oval(24, 37+y*.6, 7, 6, belly);
  for (const d of [-1, 1]) {
    if (ears === 'fox') for (let k = 0; k < 9; k++) dot(24 + d*10 - k/2, 6+y+k, k+1, 1, body);
    if (ears === 'bunny') oval(24 + d*7, 9+y, 3, 9, body);
    if (ears === 'round') oval(24 + d*11, 12+y, 5, 5, body);
    let hy = 36 + y, hx = 24 + d*11;
    if (s === 'tap' && p.paw === d) hy += 5;
    if ((s === 'wave' && d > 0) || s === 'held' || s === 'happy') { hy = 27 + y + f*2; hx += d*3; }
    oval(hx, hy, 3, 3, body);
  }
  oval(24, 20+y, 14, 12, body); oval(24, 25+y, 9, 6, belly);
  }
  const look = Math.max(-2, Math.min(2, (mouse.x - p.x - 48) / 60)) * p.dir;
  for (const x of [18, 28]) {
    if (asleep || Math.sin(t*1.7 + p.i*2) > .98) dot(x, 21+y, 4, 1, '#2b1d2e');
    else if (s === 'happy' || s === 'eat' || s === 'tea') { dot(x, 21+y, 1, 1, '#2b1d2e'); dot(x+1, 20+y, 2, 1, '#2b1d2e'); dot(x+3, 21+y, 1, 1, '#2b1d2e'); }
    else if (s === 'dizzy') for (let k = 0; k < 4; k++) { dot(x+k, 19+y+k, 1, 1, '#2b1d2e'); dot(x+3-k, 19+y+k, 1, 1, '#2b1d2e'); }
    else { dot(x+look, 19+y, 3, 5, '#2b1d2e'); dot(x+look, 19+y, 1, 2, '#fff'); }
  }
  dot(15, 25+y, 3, 2, '#ff8f9c'); dot(31, 25+y, 3, 2, '#ff8f9c');
  const open = (s === 'eat' && f) || s === 'held' || s === 'dance';
  dot(23, 26+y, 3, open ? 3 : 1, '#2b1d2e');
  if (extra === 'flame') { oval(24, 7+y+f, 3, 5, '#ff5a36'); oval(24, 9+y+f, 1, 2, '#ffd23f'); }
  if (extra === 'hat') { oval(24, 10+y, 12, 2, '#4a3b8f'); for (let k = 0; k < 9; k++) dot(23-k/2, 1+y+k, k+2, 1, '#6050b0'); }
  if (extra === 'leaf') { dot(24, 4+y, 1, 5, '#3d7a38'); oval(28, 4+y+f, 4, 2, '#6fcf5a'); }
  if (extra === 'bow') { oval(29, 9+y, 3, 3, '#e8436f'); oval(36, 10+y, 3, 3, '#e8436f'); dot(32, 8+y, 2, 4, '#a81f48'); }
  if (extra === 'horn') for (let k = 0; k < 7; k++) dot(24-k/2, 2+y+k, k+1, 1, '#fff1c9');
  if (extra === 'antenna') { dot(24, 3+y, 1, 6, '#444'); oval(24, 3+y, 2, 2, f ? '#fff36b' : '#ff7bd5'); }
  if (extra === 'crown') { dot(18, 7+y, 13, 4, '#ffb300'); for (const x of [18, 24, 29]) dot(x, 3+y, 2, 4, '#ffb300'); }
  if (ears === 'girl') for (const x of [17, 27]) { dot(x, 18+y, 6, 1, '#c9a24a'); dot(x, 24+y, 6, 1, '#c9a24a'); dot(x-1, 19+y, 1, 5, '#c9a24a'); dot(x+6, 19+y, 1, 5, '#c9a24a'); }
  if (extra === 'beret') { oval(22, 8+y, 11, 4, '#1f8a8a'); dot(22, 2+y, 2, 3, '#1f8a8a'); }
  if (s === 'eat') oval(24, 32+y, 4, 3, '#b5651d');
  if (s === 'tea') { const lift = Math.sin(t*1.5) > .3 ? 4 : 0; dot(20, 32+y-lift, 9, 6, '#f4f1ea'); dot(21, 32+y-lift, 7, 2, '#7fae4a'); dot(29, 33+y-lift, 2, 3, '#f4f1ea'); }
  if (s === 'read') { dot(15, 32+y, 18, 9, '#b8453f'); dot(17, 33+y, 6, 6, '#fff6df'); dot(25, 33+y, 6, 6, '#fff6df'); }
  if (s === 'umbrella') { for (let k = 0; k < 9; k++) dot(24 - (7+k*2), 1+k, 15+k*4, 1, k % 3 ? '#d8453f' : '#f07a62'); dot(37, 10, 1, 26, '#5a3a2a'); }
  const img = o.getImageData(0, 0, 48, 48), d = img.data, a = d.slice();
  for (let i = 0; i < d.length; i += 4) if (!a[i+3] && [4, -4, 192, -192].some(k => a[i+k+3]))
    d.set([43, 29, 46, 255], i);
  o.putImageData(img, 0, 0);
}

const mouse = { x: -999, y: -999, down: false, right: false };
const pets = [], bits = [];
let lastInput = performance.now(), recent = [], grab = null, turn = 0;
const floor = () => H - 92;
const set = (p, state, secs) => { p.state = state; p.left = secs; };
const emit = (p, ch, color, n = 1) => { for (let i = 0; i < n; i++) bits.push({ x: p.x + 30 + Math.random()*36, y: p.y + 10 + Math.random()*20, ch, color, t: 1.4 }); };
function spawn() {
  let n;
  while ((n = pets.filter(q => !q.sheets).length) < unlocked()) {
    const p = { i: n, x: 40 + Math.random()*(W-180), y: -96, vy: 0, dir: 1, paw: 1 };
    set(p, 'fall', 9); pets.push(p);
  }
}
const hit = () => [...pets].reverse().find(p => mouse.x > p.x+12 && mouse.x < p.x+84 && mouse.y > p.y+8 && mouse.y < p.y+94);

window.__TAURI__.core.invoke('packs').then(async list => {
  for (const [name, files] of list) {
    const sheets = {};
    for (const k in files) try { sheets[k] = await createImageBitmap(new Blob([new Uint8Array(files[k])], { type: 'image/png' })); } catch {}
    if (!sheets.idle) continue;
    CAST.push([name]);
    const p = { i: CAST.length - 1, sheets, x: Math.random()*(W-100), y: -96, vy: 0, dir: 1, paw: 1 };
    set(p, 'fall', 9); pets.push(p);
  }
});

const WEATHER = { rain: ['umbrella', '|', '#8ec5ff', 260], snow: ['tea', '*', '#ffffff', 40], leaves: ['breeze', '🍃', '#8ab84a', 60], fireflies: ['idle', '•', '#fff36b', 8], clear: [] };
const sky = { type: 'clear', left: 40, drops: [] };
function weather(type) {
  const kinds = Object.keys(WEATHER).filter(k => k !== sky.type);
  sky.type = type || kinds[Math.random()*kinds.length | 0]; sky.left = 45;
  const [act, , , n = 0] = WEATHER[sky.type];
  sky.drops = Array.from({ length: Math.round(n * W / 1920) }, () => ({ x: Math.random()*W, y: Math.random()*H, v: .6 + Math.random() }));
  if (act) pets.forEach(p => { if (!['held','fall'].includes(p.state)) set(p, act, 8 + Math.random()*8); });
}
window.__TAURI__.event.listen('weather', () => weather());

window.__TAURI__.event.listen('tick', ({ payload: m }) => {
  const press = m.down && !mouse.down, feed = m.right && !mouse.right, release = !m.down && mouse.down;
  const moved = Math.hypot(m.x - mouse.x, m.y - mouse.y) > 2;
  Object.assign(mouse, { x: m.x, y: m.y, down: m.down, right: m.right });
  const now = performance.now();
  if (m.taps || moved) {
    if (now - lastInput > 60000) pets.forEach(p => { set(p, 'wave', 2); emit(p, '!', '#ffd23f'); });
    lastInput = now;
  }
  const p = hit();
  if (press && p) grab = { p, x: m.x, y: m.y, dx: m.x - p.x, dy: m.y - p.y, moved: false };
  if (grab) {
    if (Math.hypot(m.x - grab.x, m.y - grab.y) > 8) grab.moved = true;
    if (grab.moved) { set(grab.p, 'held', 9); grab.p.x = m.x - grab.dx; grab.p.y = Math.min(floor(), m.y - grab.dy); }
    if (release) {
      if (grab.moved) { set(grab.p, 'fall', 9); grab.p.vy = 0; grab.p.high = floor() - grab.p.y > 50; }
      else { save.love[grab.p.i] = (save.love[grab.p.i] || 0) + 1; set(grab.p, 'happy', 2); emit(grab.p, '♥', '#ff5d8f', 4); }
      grab = null;
    }
  }
  if (feed && p) { set(p, 'eat', 3); save.love[p.i] = (save.love[p.i] || 0) + 1; }
  if (m.taps) {
    const before = unlocked();
    save.taps += m.taps;
    for (let i = 0; i < m.taps; i++) recent.push(now);
    const free = pets.filter(q => !['held','fall','eat','happy','dizzy','tea','umbrella','breeze','read'].includes(q.state));
    if (free.length) { const q = free[turn++ % free.length]; set(q, 'tap', .35); q.paw *= -1; if (recent.length > 18) emit(q, '✦', '#ffb300'); }
    if (unlocked() > before) { spawn(); pets.forEach(q => { set(q, 'dance', 4); emit(q, '✦', '#ffe566', 5); }); }
  }
});

let last = performance.now();
function frame(now) {
  // 30 fps is plenty for pixel art and halves drawing work
  if (now - last < 32) return requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - last) / 1000), t = now / 1000; last = now;
  recent = recent.filter(x => now - x < 3000);
  const idle = (now - lastInput) / 1000, hour = new Date().getHours(), night = hour >= 22 || hour < 6;
  g.clearRect(0, 0, W, H);
  if ((sky.left -= dt) <= 0) weather();
  const [act, mark, tint] = WEATHER[sky.type];
  g.font = '12px system-ui'; g.fillStyle = tint || '#fff';
  for (const d of sky.drops) {
    d.y += dt*d.v*(sky.type === 'rain' ? 260 : sky.type === 'fireflies' ? 0 : 35);
    d.x += dt*d.v*(sky.type === 'leaves' ? 70 : Math.sin(t + d.v*9)*12);
    if (d.y > H) d.y = 0; if (d.x > W) d.x = 0;
    g.fillText(mark, d.x, d.y);
  }
  for (const p of pets) {
    p.left -= dt;
    if (p.state === 'fall') {
      p.vy += 900*dt; p.y += p.vy*dt;
      if (p.y >= floor()) { p.y = floor(); p.vy = 0; set(p, p.high ? 'dizzy' : 'idle', p.high ? 2.5 : 1); p.high = false; }
    } else if (p.state !== 'held') {
      p.y = floor();
      if (['walk','breeze','umbrella'].includes(p.state)) { p.x += p.dir*(p.state === 'breeze' ? 55 : 30)*dt; if (p.x < 0 || p.x > W-96) { p.dir *= -1; p.x = Math.max(0, Math.min(W-96, p.x)); } }
      if (idle > (night ? 25 : 60)) { if (p.state !== 'sleep') set(p, 'sleep', 5); else p.left = 5; if (Math.random() < dt*.7) emit(p, 'z', '#8fb8ff'); }
      else if (p.left <= 0) {
        const next = act && Math.random() < .5 ? act : ['idle','walk','walk','sit','wave','dance','tea','read','breeze'][Math.random()*9 | 0];
        set(p, next, 2 + Math.random()*4); if (Math.random() < .5) p.dir *= -1;
        if (next === 'dance') emit(p, '♪', '#b48cff', 3);
        if (pets.some(q => q !== p && Math.abs(q.x - p.x) < 70)) emit(p, '♥', '#ff9ab8');
      }
    }
    g.save(); g.translate(p.x + 48, p.y);
    if (p.sheets) {
      const img = p.sheets[p.state] || p.sheets.idle, size = img.height;
      const k = Math.floor(t*8) % Math.max(1, Math.floor(img.width / size));
      g.scale(p.dir, 1); g.drawImage(img, k*size, 0, size, size, -48, 0, 96, 96);
    } else { sprite(p, t); g.scale(p.dir*2, 2); g.drawImage(off, -24, 0); }
    g.restore();
  }
  const text = (s, x, y, c, size = 14) => { g.font = `bold ${size}px system-ui`; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#2b1d2e'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); };
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]; b.t -= dt; b.y -= 30*dt;
    if (b.t <= 0) bits.splice(i, 1); else text(b.ch, b.x, b.y, b.color, 16);
  }
  const h = hit();
  if (h) {
    const n = pets.filter(q => !q.sheets).length, left = n < BASE ? ` · next friend in ${Math.max(0, nextAt(n) - save.taps)} taps` : '';
    text(`${CAST[h.i][0]} · Lv ${1 + Math.floor((save.love[h.i] || 0)/10)}${left}`, Math.max(130, Math.min(W-130, h.x+48)), Math.max(16, h.y), '#fff');
  }
  requestAnimationFrame(frame);
}
spawn(); requestAnimationFrame(frame);
