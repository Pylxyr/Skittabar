// Miyuki: one original, hand-drawn vector girl. Nothing is a sprite: every part is drawn each frame
// from a smoothed pose rig, so actions blend into each other instead of snapping between frames.
const { invoke } = window.__TAURI__.core, { listen } = window.__TAURI__.event;
const cv = document.getElementById('c'), g = cv.getContext('2d');
const PI = Math.PI, TAU = PI*2;
let W, H, base;
function resize() {
  const d = devicePixelRatio; W = innerWidth; H = innerHeight;
  cv.width = Math.round(W*d); cv.height = Math.round(H*d); base = new DOMMatrix([d, 0, 0, d, 0, 0]);
}
resize();

let save = { taps: 0, love: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem('miyuki'))); } catch {}
setInterval(() => { try { localStorage.setItem('miyuki', JSON.stringify(save)); } catch {} }, 3000);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a)*k;
const rand = (a, b) => a + Math.random()*(b - a);
const ease = u => u < .5 ? 2*u*u : 1 - (2 - 2*u)**2/2;
const ground = () => H - 8;

// ---------- palette ----------
const INK = '#3d3050', SKIN = '#fff2ec', SKIN_SH = '#f3d2c8', HAIR = '#e1e7f4', HAIR_SH = '#aab6d8',
  WHITE = '#fbfcff', ICE = '#a9cdf2', NAVY = '#2e3b6b', GOLD = '#e3b85c', RED = '#d6404f', LEGS = '#333b5e';
const COLORS = ['#ff7aa2', '#ffd76a', '#8fdcff', '#b9f3ff', '#c9a8ff'];

// ---------- drawing helpers ----------
function shape(build, fill, line = 1.5, color = INK) {
  g.beginPath(); build();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) { g.lineWidth = line; g.strokeStyle = color; g.stroke(); }
}
function stroke(build, color, width) { g.beginPath(); build(); g.lineWidth = width; g.strokeStyle = color; g.stroke(); }
function ellipse(x, y, rx, ry, fill, line, rot = 0, color = INK) { shape(() => g.ellipse(x, y, rx, ry, rot, 0, TAU), fill, line, color); }
function grad(y0, y1, a, b) { const k = g.createLinearGradient(0, y0, 0, y1); k.addColorStop(0, a); k.addColorStop(1, b); return k; }
// outlined, round-capped polyline with one width per segment
function limb(pts, widths, color) {
  g.lineCap = g.lineJoin = 'round';
  for (const pass of [0, 1]) for (let i = 1; i < pts.length; i++)
    stroke(() => { g.moveTo(...pts[i-1]); g.lineTo(...pts[i]); }, pass ? color : INK, widths[i-1] + (pass ? 0 : 3));
}
// smooth path through points (midpoint quadratics)
function through(pts) {
  for (let i = 1; i < pts.length - 1; i++)
    g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i+1][0])/2, (pts[i][1] + pts[i+1][1])/2);
  g.lineTo(...pts[pts.length - 1]);
}
// two-bone IK: joint on the side that `pick` scores higher
function ik(ax, ay, bx, by, l1, l2, pick) {
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
  const max = l1 + l2 - .01;
  if (d > max) { bx = ax + dx/d*max; by = ay + dy/d*max; dx = bx - ax; dy = by - ay; d = max; }
  d = Math.max(d, .001);
  const a = Math.acos(clamp((l1*l1 + d*d - l2*l2)/(2*l1*d), -1, 1)), b = Math.atan2(dy, dx);
  const c1 = [ax + Math.cos(b + a)*l1, ay + Math.sin(b + a)*l1], c2 = [ax + Math.cos(b - a)*l1, ay + Math.sin(b - a)*l1];
  return [pick(c1) > pick(c2) ? c1 : c2, [bx, by]];
}
function flake(x, y, r, rot = 0, color = '#eaf7ff') {
  g.save(); g.translate(x, y); g.rotate(rot); g.lineCap = 'round'; g.strokeStyle = color; g.lineWidth = Math.max(1, r/5);
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = k*PI/3, c = Math.cos(a), s = Math.sin(a), m = r*.55;
    g.moveTo(0, 0); g.lineTo(c*r, s*r);
    for (const t of [.6, -.6]) { g.moveTo(c*m, s*m); g.lineTo(c*m + Math.cos(a + t)*r*.32, s*m + Math.sin(a + t)*r*.32); }
  }
  g.stroke(); g.restore();
}

// ---------- hair physics (verlet chains in screen space) ----------
const chain = (n, len) => ({ n, len, p: Array.from({ length: n }, () => ({ x: 0, y: 0, px: 0, py: 0 })), ok: false });
const tail = chain(16, 8), cordA = chain(5, 4.5), cordB = chain(4, 4.5);
function simulate(c, ax, ay, dt, fx, fy) {
  const P = c.p;
  if (!c.ok) { P.forEach((q, i) => { q.x = q.px = ax; q.y = q.py = ay + i*c.len; }); c.ok = true; }
  P[0].x = P[0].px = ax; P[0].y = P[0].py = ay;
  for (let i = 1; i < P.length; i++) {
    const q = P[i], vx = (q.x - q.px)*.86, vy = (q.y - q.py)*.86;
    q.px = q.x; q.py = q.y; q.x += vx + fx*dt*dt; q.y += vy + (2600 + fy)*dt*dt;
    // soft drape: each segment eases toward hanging from the one above it
    const a = P[i-1], rx = a.x + clamp(fx/2600, -.8, .8)*c.len, ry = a.y + c.len*.9;
    q.x += (rx - q.x)*.08; q.y += (ry - q.y)*.08;
  }
  for (let it = 0; it < 4; it++) for (let i = 1; i < P.length; i++) {
    const a = P[i-1], b = P[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, k = (d - c.len)/d;
    b.x -= dx*k; b.y -= dy*k;
  }
}
function strand(c, width, fill, line = 1.1) {
  const P = c.p, L = [], R = [];
  P.forEach((q, i) => {
    const a = P[Math.max(0, i-1)], b = P[Math.min(P.length-1, i+1)], nx = a.y - b.y, ny = b.x - a.x, d = Math.hypot(nx, ny) || 1;
    const w = width(i/(P.length - 1));
    L.push([q.x + nx/d*w, q.y + ny/d*w]); R.push([q.x - nx/d*w, q.y - ny/d*w]);
  });
  shape(() => { g.moveTo(...L[0]); through(L); through([L[L.length-1], R[R.length-1], ...R.reverse()]); g.closePath(); }, fill, line, HAIR_LINE);
}

// ---------- Miyuki ----------
const REST = { hip: 48.5, hx: 0, lean: 0, head: 0, look: .35,
  bx: -2, by: -9, fx: 3, fy: -9,            // hands, torso space (origin at the hips)
  lx: -4, ly: 0, rx: 4.5, ry: 0,             // feet, root space (ly/ry = lift)
  eye: 1, blush: .35, flare: 0, fan: 0, tilt: 0 };
const RATE = { hip: 9, lean: 10, head: 9, flare: 6, fan: 7, eye: 30, blush: 4, look: 6, tilt: 8 };
const me = { x: 300, y: 260, vx: 0, vy: 0, dir: 1, turn: 0, state: 'fall', st: 0, left: 9, dur: 9, air: true,
  ph: 0, pose: { ...REST, eyes: 'open', mouth: 'smile', prop: null }, sq: 0, sqv: 0, sway: 0, rot: 0, spin: 1, dy: 0,
  gx: 0, gy: 0, blink: 2, mvx: 0, mvy: 0, lx: 300, ly: 0, hopping: 0, away: false, flip: 0, airT: 0, peak: 0, resume: null, behind: 0 };

const SEATED = new Set(['sit', 'sleep', 'tea', 'read']);
const AIR = new Set(['fall', 'jump', 'leap']);
const TAPPABLE = new Set(['idle', 'sit', 'look', 'hum', 'cool', 'tap']);
function set(state, secs) {
  if (state === 'tap' && me.state !== 'tap') me.resume = { state: me.state, left: me.left, dur: me.dur, st: me.st };
  if (state === 'held') { me.tx = me.x; me.ty = me.y; }
  me.state = state; me.left = me.dur = secs; me.st = 0;
}
function face(d) { if (d && d !== me.dir) { me.dir = d; me.turn = 1; } }
function launch(state, vx, vy) { set(state, 99); me.air = true; me.vx = vx; me.vy = vy; me.airT = 0; me.peak = me.y; }
const hand = (side, a, reach = .95) => [side*10 + Math.sin(a)*29*reach, -30 + Math.cos(a)*29*reach];

function target(t) {
  const T = { ...REST, eyes: 'open', mouth: 'smile', prop: null }, s = me.state, st = me.st;
  const u = clamp(st/(me.dur || 1), 0, 1), seat = s === 'tap' ? me.resume && SEATED.has(me.resume.state) : SEATED.has(s);
  me.dy = Math.sin(t*2.1)*.6; me.spin = 1; let rot = 0;
  const seiza = () => Object.assign(T, { hip: 21, lx: -13, rx: -9, flare: .7, bx: 3, by: -2, fx: 10, fy: -2 });
  const gait = (speed, stride, lift, swing, reach) => {
    me.ph += speed/(stride*1.5)*(1/60)*me.k60;
    const w = me.ph;
    Object.assign(T, { lx: -4 + Math.sin(w)*stride, ly: Math.max(0, Math.cos(w))*lift, rx: 4.5 - Math.sin(w)*stride, ry: Math.max(0, -Math.cos(w))*lift,
      flare: speed/300, lean: speed/650 });
    [T.bx, T.by] = hand(-1, -.1 - Math.sin(w)*swing, reach); [T.fx, T.fy] = hand(1, .1 + Math.sin(w)*swing, reach);
    me.dy = -Math.abs(Math.cos(w))*(lift*.35);
    return w;
  };
  if (seat) seiza();
  switch (s) {
    case 'idle': T.hx = Math.sin(t*.6)*1.2; T.head = Math.sin(t*.7)*.04; break;
    case 'walk': gait(34, 7, 4, .32, .95); break;
    case 'run': case 'dash': case 'chase': gait(135, 13, 10, .8, .78); T.mouth = 'open'; break;
    case 'umbrella': gait(20, 6, 3, .2, .95); T.prop = 'umbrella'; T.fx = 7; T.fy = -32; break;
    case 'sit': T.head = Math.sin(t*.8)*.06; break;
    case 'sleep': Object.assign(T, { head: .3 + Math.sin(t*.9)*.05, lean: .12, eye: 0, eyes: 'closed', mouth: 'o', blush: .5 }); me.dy = Math.sin(t*.9)*.8; break;
    case 'wave': Object.assign(T, { fx: 21 + Math.sin(st*11)*5, fy: -58, bx: -4, by: -8, head: .1, eyes: 'happy', mouth: 'open', blush: .6 }); break;
    case 'bow': {
      const k = ease(clamp(Math.min(u/.3, (.8 - u)/.25), 0, 1));
      Object.assign(T, { lean: .55*k, head: .25*k, eye: k > .5 ? 0 : 1, eyes: k > .5 ? 'closed' : u > .8 ? 'happy' : 'open', bx: 0, by: -10, fx: 2, fy: -10 });
      break;
    }
    case 'fan': {
      const p = st*2.4, sw = Math.sin(p);
      T.prop = 'fan'; T.fan = 1; T.eye = .75; T.blush = .5;
      [T.fx, T.fy] = hand(1, 1.6 + sw*1.25, .97); [T.bx, T.by] = hand(-1, -1.1 - sw*.5, .9);
      Object.assign(T, { lean: sw*.08, head: -sw*.1, lx: -6 + Math.sin(p*.5)*3, rx: 6 + Math.sin(p*.5)*3, ly: Math.max(0, Math.sin(p))*3, flare: .4 + Math.abs(sw)*.3 });
      if (u > .4 && u < .6) { me.spin = Math.cos((u - .4)/.2*TAU); T.flare = 1; }
      break;
    }
    case 'cool': T.prop = 'fan'; T.fan = 1; T.fx = 15 + Math.sin(t*9)*1.5; T.fy = -38; T.tilt = Math.sin(t*9)*.35; T.eye = .7; T.blush = .55; break;
    case 'twirl': me.spin = Math.cos(ease(u)*TAU*2); Object.assign(T, { bx: -28, by: -36, fx: 28, fy: -36, flare: 1, eyes: 'happy', mouth: 'open' }); me.dy = -Math.sin(u*PI)*7; break;
    case 'stretch':
      if (u < .78) Object.assign(T, { bx: -5, by: -66, fx: 5, fy: -66, hip: 50, ly: 1.5, ry: 1.5, lean: -.06, head: -.08, eye: 0, eyes: 'closed', mouth: u > .2 && u < .6 ? 'yawn' : 'smile' });
      break;
    case 'tap': {
      const down = st < .11 ? 1 : 0, side = me.paw;
      T.gy = .6;
      if (seat) { if (side > 0) { T.fx = 13; T.fy = -6 + down*4; } else { T.bx = 5; T.by = -6 + down*4; } }
      else { T.bx = -6; T.by = -8; T.fx = 17; T.fy = -9 + down*6; if (side < 0) { T.bx = 10; T.by = -9 + down*6; T.fx = 18; T.fy = -6; } }
      if (recent.length > 18) T.eyes = 'happy';
      break;
    }
    case 'happy': Object.assign(T, { bx: -12, by: -47, fx: 13, fy: -47, eyes: 'happy', mouth: 'open', blush: 1, head: Math.sin(st*5)*.12 }); if (u < .6) me.dy = -Math.abs(Math.sin(st*9))*4; break;
    case 'eat': {
      const c = (st % 1.4)/1.4, bite = c < .3;
      Object.assign(T, { prop: 'dango', fx: bite ? 9 : 15, fy: bite ? -43 : -20, mouth: bite ? 'o' : Math.sin(st*14) > 0 ? 'chew' : 'smile', blush: .7, eyes: bite ? 'open' : 'happy' });
      if (!bite) { T.bx = -12; T.by = -45; }
      break;
    }
    case 'tea': {
      const sip = (st % 3.2) < 1.1;
      Object.assign(T, { prop: 'tea', bx: 6, by: sip ? -40 : -19, fx: 12, fy: sip ? -42 : -21, eye: sip ? 0 : .85, eyes: sip ? 'closed' : 'open', blush: .55, head: sip ? -.08 : .04 });
      break;
    }
    case 'read': Object.assign(T, { prop: 'book', bx: 4, by: -18, fx: 16, fy: -18, head: .2, eye: .7, gy: .9 }); break;
    case 'breeze': Object.assign(T, { bx: -16, by: -50, fx: 12, fy: -4, lean: .06, eye: .6, flare: .35 + Math.sin(t*3)*.15, blush: .5 }); break;
    case 'snow': {
      const rel = u > .62;
      Object.assign(T, rel ? { bx: -10, by: -54, fx: 16, fy: -56, eyes: 'happy', mouth: 'open' }
        : { bx: 2, by: -25, fx: 8, fy: -25, eye: .35, gy: .8 });
      break;
    }
    case 'hum': { const p = st*2.6; Object.assign(T, { hx: Math.sin(p)*2.5, lean: Math.sin(p)*.06, head: Math.sin(p + .5)*.13, eyes: 'happy', mouth: Math.sin(p*2) > 0 ? 'o' : 'smile' }); break; }
    case 'look': T.head = Math.sin(st*1.7)*.12; break;
    case 'crouch': case 'land': Object.assign(T, { hip: 39, lean: .12, bx: -20, by: -14, fx: 6, fy: -6, flare: .4 }); break;
    case 'kick': if (u < .7) Object.assign(T, { rx: 16, ry: 11, lean: -.1, bx: -24, by: -30, fx: 22, fy: -26, mouth: 'open' }); break;
    case 'jump': Object.assign(T, { hip: 46, lx: -2, ly: 15, rx: 8, ry: 17, bx: -17, by: -52, fx: 18, fy: -52, eyes: 'happy', mouth: 'open', flare: .8 }); break;
    case 'leap': Object.assign(T, { lx: -15, ly: 9, rx: 14, ry: 5, bx: -24, by: -18, fx: 26, fy: -42, lean: .12, mouth: 'open', flare: .9 }); break;
    case 'fall': Object.assign(T, { bx: -21, by: -52, fx: 21, fy: -52, lx: -9, ly: 3, rx: 9, ry: 6, mouth: 'o', flare: 1 }); break;
    case 'held': {
      const k = Math.sin(t*7);
      Object.assign(T, { bx: -8, by: -60, fx: 8, fy: -60, lx: -3 + k*3, ly: 3 + Math.max(0, k)*7, rx: 4 - k*3, ry: 3 + Math.max(0, -k)*7, mouth: 'o', blush: .8, flare: .6 });
      rot = clamp(-me.mvx/1400, -.5, .5);
      break;
    }
    case 'dizzy': Object.assign(T, { eyes: 'swirl', mouth: 'wavy', bx: -14, by: -2, fx: 15, fy: -2 }); rot = Math.sin(t*7)*.12; break;
  }
  if (me.air && me.flip) rot = clamp(me.airT/.55, 0, 1)*TAU;
  // the poses above are authored on a small grid; map them onto the real proportions
  for (const [k, side] of [['b', -1], ['f', 1]]) { T[k + 'x'] = side*12.5 + (T[k + 'x'] - side*10)*1.55; T[k + 'y'] = -44 + (T[k + 'y'] + 30)*1.55; }
  T.hip *= 1.88; T.lx *= 1.5; T.rx *= 1.5; T.ly *= 2; T.ry *= 2;
  me.rot = lerp(me.rot, rot, me.flip && me.air ? 1 : 1 - Math.exp(-me.dt*10));
  return T;
}

function update(dt, t) {
  me.dt = dt; me.k60 = dt*60; me.st += dt; me.left -= dt;
  if (me.away) return;
  const G = 1500, s = me.state;
  if (s === 'held') {
    me.x = lerp(me.x, me.tx, 1 - Math.exp(-dt*35)); me.y = lerp(me.y, me.ty, 1 - Math.exp(-dt*35));
  } else if (me.air) {
    me.airT += dt; me.vy -= G*dt; me.x += me.vx*dt; me.y += me.vy*dt; me.peak = Math.max(me.peak, me.y);
    const side = me.x < 30 ? 0 : me.x > W - 30 ? 1 : -1;
    if (side >= 0 && !me.hopping) {
      if (screens[side] && Math.abs(me.vx) > 150 && (side ? me.vx > 0 : me.vx < 0)) me.hopping = side ? 1 : -1;
      else { me.vx *= -.6; me.x = clamp(me.x, 30, W - 30); }
    }
    if (me.hopping && (me.x > W + 50 || me.x < -50)) hop(me.hopping);
    if (me.y <= 0 && me.vy <= 0) {
      const hit = -me.vy, high = me.peak > 150 || hit > 900;
      me.y = 0; me.vy = me.vx = 0; me.air = false; me.flip = 0; me.sqv -= hit/420;
      if (me.hopping) { me.hopping = 0; me.x = clamp(me.x, 30, W - 30); set('land', .25); me.next = 'happy'; burst(me.x, ground() - 10, 24, 130, true); }
      else { set('land', .22); me.next = high ? 'dizzy' : 'idle'; if (hit > 400) burst(me.x, ground() - 4, 12, 90); }
    }
  } else {
    me.y = 0;
    const speed = { walk: 34, run: 135, dash: 135, chase: 135, umbrella: 20 }[s];
    if (s === 'chase') { if (!ball.on) set('idle', 1); else { face(Math.sign(ball.x - me.x) || me.dir); if (Math.abs(ball.x - me.x) < 22) set('kick', .45); } }
    if (speed) {
      me.x += me.dir*speed*dt;
      if (s === 'dash' && (me.dir > 0 ? me.x > W - 55 : me.x < 55)) set('crouch', .18);
      else if (me.x < 30 || me.x > W - 30) { me.x = clamp(me.x, 30, W - 30); face(-me.dir); }
    }
    if (s === 'kick' && me.st > .12 && !me.kicked && ball.on && Math.abs(ball.x - me.x) < 40) {
      me.kicked = true; ball.vx = me.dir*rand(260, 460); ball.vy = -rand(300, 520); burst(ball.x, ball.y, 10, 90);
    }
    if (s === 'snow' && me.st > me.dur*.62 && !me.thrown) { me.thrown = true; frost(me.x + me.dir*10, ground() - 150, 22); emit('❄', '#bfe6ff'); }
    if (me.left <= 0) decide();
  }
  if (s === 'sleep' && Math.random() < dt*.7) emit('z', '#9cc3ff');
  if (s === 'hum' && Math.random() < dt*1.2) emit('♪', '#b48cff');
  if (s === 'fan' && Math.random() < dt*8) frost(me.x + me.dir*rand(10, 40), ground() - rand(70, 150), 1);
  // measured velocity, for throws and hair sway
  me.mvx = lerp(me.mvx, (me.x - me.lx)/dt, .3); me.mvy = lerp(me.mvy, (me.ly - me.y)/dt, .3); me.lx = me.x; me.ly = me.y;
  me.sway = lerp(me.sway, clamp(-me.mvx*me.dir/25, -7, 7), 1 - Math.exp(-dt*6));
  me.sqv += (-200*me.sq - 13*me.sqv)*dt; me.sq += me.sqv*dt;
  me.turn = Math.max(0, me.turn - dt/.2);
  if ((me.blink -= dt) < -.13) me.blink = rand(1.5, 5);
  // look at the cursor when it is near, otherwise let the eyes wander
  const hy = ground() - me.y - 170, dx = (mouse.x - me.x)*me.dir, near = Math.hypot(mouse.x - me.x, mouse.y - hy) < 420;
  const gx = near ? clamp(dx/120, -1, 1) : Math.sin(t*.37)*.4, gy = near ? clamp((mouse.y - hy)/120, -1, 1) : 0;
  const look = me.state === 'look' ? Math.sin(me.st*1.7) : gx;
  me.gx = lerp(me.gx, look, 1 - Math.exp(-dt*8)); me.gy = lerp(me.gy, gy, 1 - Math.exp(-dt*8));
  me.behind = near && gx < -.6 && me.state === 'idle' ? me.behind + dt : 0;
  if (me.behind > .7) { face(-me.dir); me.behind = 0; }
  // blend the pose
  const T = target(t), P = me.pose, fast = ['run', 'dash', 'chase', 'tap', 'wave', 'kick'].includes(me.state) ? 34 : 16;
  for (const k in T) {
    if (typeof T[k] !== 'number') { P[k] = T[k]; continue; }
    P[k] = lerp(P[k] ?? T[k], T[k], 1 - Math.exp(-dt*(RATE[k] || (k.length === 2 && 'lr'.includes(k[0]) ? 26 : fast))));
  }
}

function decide() {
  const s = me.state, idle = (performance.now() - lastInput)/1000, night = isNight();
  if (s === 'tap' && me.resume) { const r = me.resume; me.resume = null; if (r.left > 0) { set(r.state, r.dur); me.st = r.st; me.left = r.left; return; } }
  if (s === 'land' || s === 'crouch') {
    if (s === 'crouch') { me.hopping = me.dir; launch('leap', me.dir*320, 560); return; }
    return set(me.next || 'idle', me.next === 'dizzy' ? 2.4 : me.next === 'happy' ? 1.6 : .5), void (me.next === 'happy' && emit('✦', '#ffe27a', 4));
  }
  if (s === 'hopup') return launch('jump', me.dir*rand(0, 70), 470), void (me.flip = Math.random() < .35);
  if (idle > (night ? 25 : 60)) return set(SEATED.has(s) ? 'sleep' : 'sit', SEATED.has(s) ? 30 : 1.2);
  if (ball.on && Math.random() < .35) return set('chase', 4);
  if ((screens[0] || screens[1]) && Math.random() < .05) return startHop(screens[1] && (!screens[0] || Math.random() < .5) ? 1 : -1);
  const act = WEATHER[sky.type].act;
  const moods = art.whole ? MOODS.filter(([k]) => !PROPPED.has(k)) : MOODS;
  const next = act && Math.random() < .45 && !(art.whole && PROPPED.has(act)) ? act : pick(moods);
  set(next, DUR[next] ? DUR[next]() : rand(2, 5));
  me.kicked = me.thrown = false;
  if (Math.random() < .45 && !['fan', 'twirl'].includes(next)) face(-me.dir);
  if (next === 'wave' || next === 'happy') emit('♥', '#ff8fb1');
  if (next === 'hopup') set('crouch', .2), me.state = 'hopup';
}
const PROPPED = new Set(['tea', 'read', 'eat', 'cool', 'umbrella', 'fan']);
const MOODS = [['idle', 3], ['walk', 4], ['sit', 1.2], ['wave', .6], ['bow', .7], ['fan', .8], ['twirl', .7], ['stretch', .5],
  ['tea', .6], ['read', .6], ['snow', .7], ['hopup', .7], ['look', .8], ['cool', .6], ['hum', .7], ['eat', .3]];
const DUR = { idle: () => rand(2, 5), walk: () => rand(3, 7), sit: () => rand(5, 10), wave: () => 1.8, bow: () => 2.2, fan: () => 4.5,
  twirl: () => 1.4, stretch: () => 2.6, tea: () => rand(6, 10), read: () => rand(8, 14), snow: () => 3, hopup: () => .2, look: () => 3.6,
  cool: () => rand(3, 5), hum: () => rand(3, 6), eat: () => 4.2, breeze: () => rand(4, 7), umbrella: () => rand(5, 9) };
function pick(list) { let r = Math.random()*list.reduce((a, [, w]) => a + w, 0); for (const [k, w] of list) if ((r -= w) <= 0) return k; return list[0][0]; }

// ---------- moving between screens ----------
let screens = [false, false];
const refreshScreens = () => invoke('neighbors').then(v => { screens = v; }).catch(() => {});
setInterval(refreshScreens, 4000); refreshScreens();
const rehair = () => { tail.ok = cordA.ok = cordB.ok = false; };
addEventListener('resize', () => { resize(); refreshScreens(); });
function startHop(d) {
  if (me.air || me.state === 'held') return;
  if (!screens[d > 0 ? 1 : 0]) d = -d;
  if (!screens[d > 0 ? 1 : 0]) { emit('?', '#ffffff'); set('look', 2); return; }
  face(d); set('dash', 30); emit('!', '#ffd76a');
}
function hop(d) {
  me.away = true;
  invoke('hop', { dir: d }).catch(() => false).then(ok => setTimeout(() => {
    resize(); refreshScreens(); rehair();
    me.away = false; me.y = 110; me.vy = 300;
    if (ok) { me.x = d > 0 ? -45 : W + 45; me.vx = d*230; }
    else { me.x = d > 0 ? W + 45 : -45; me.vx = -d*230; face(-d); me.hopping = -d; }
    me.lx = me.x; set('leap', 99); me.air = true; me.peak = 0;
  }, 140));
}

// ---------- drawing Miyuki ----------
// Proportions (css px): legs 92, hip to neck 48, neck to crown 40; about 190 tall. Feet at y = 0.
const LINE = 'rgba(70,64,104,.8)', SKIN_LINE = '#c99a90', HAIR_LINE = '#7f8ab5', LASH = '#26213d', LEG_LINE = '#c99a90';
const JACKET = '#bcd5f1', JACKET_SH = '#8fb0dc', BODICE = '#1f2343', SKIRT = '#2e3979', SKIRT_SH = '#212a5e', PINK = '#e57a9c', GLOVE = '#2b2a3c';
function taper(pts, widths, fill, line = LINE, lw = 1) {
  const L = [], R = [];
  pts.forEach((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], nx = a[1] - b[1], ny = b[0] - a[0], d = Math.hypot(nx, ny) || 1;
    L.push([q[0] + nx/d*widths[i], q[1] + ny/d*widths[i]]); R.push([q[0] - nx/d*widths[i], q[1] - ny/d*widths[i]]);
  });
  shape(() => {
    g.moveTo(...L[0]); through(L);
    const e = pts[pts.length - 1], p = pts[pts.length - 2], w = widths[widths.length - 1], d = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1;
    g.quadraticCurveTo(e[0] + (e[0] - p[0])/d*w*1.2, e[1] + (e[1] - p[1])/d*w*1.2, ...R[R.length - 1]);
    through(R.reverse()); g.closePath();
  }, fill, lw, line);
}
function arm(side, hx, hy, shade, showHand = true) {
  const sx = side*12.5, sy = -44, [e, h] = ik(sx, sy, hx, hy, 24, 22, p => p[0]*side + p[1]*.45);
  const wx = lerp(e[0], h[0], .8), wy = lerp(e[1], h[1], .8);
  // white inner sleeve and fingerless glove
  taper([e, [wx, wy]], [3.4, 2.6], shade ? '#e4e8f2' : '#f6f8fc');
  if (showHand) {
    taper([[wx, wy], h], [2.5, 2.2], GLOVE, LASH, .8);
    ellipse(h[0], h[1], 2.5, 2.9, SKIN, .9, Math.atan2(h[1] - e[1], h[0] - e[0]) - PI/2, SKIN_LINE);
    stroke(() => { g.moveTo(...h); g.lineTo(lerp(wx, h[0], .4), lerp(wy, h[1], .4)); }, GLOVE, 3);
  }
  // wide jacket sleeve, open below the elbow
  let nx = -(e[1] - sy), ny = e[0] - sx; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
  if (ny > 0) { nx = -nx; ny = -ny; }
  const drop = 5 + Math.abs(me.sway)*.5, sw = -me.sway*.5*side, ex = e[0] + (e[0] - sx)*.12, ey = e[1] + (e[1] - sy)*.12;
  const cloth = shade ? '#a9c4e8' : JACKET;
  shape(() => {
    g.moveTo(sx + nx*5.5, sy + ny*5.5); g.quadraticCurveTo(lerp(sx, ex, .5) + nx*5.5, lerp(sy, ey, .5) + ny*5.5, ex + nx*6.5, ey + ny*6.5);
    g.lineTo(ex - nx*6.5 + sw, ey - ny*6.5 + drop); g.quadraticCurveTo(lerp(sx, ex, .5) - nx*5, lerp(sy, ey, .5) - ny*5 + drop*.5, sx - nx*5.5, sy - ny*5.5); g.closePath();
  }, grad(sy - 6, ey + drop, '#ffffff', cloth));
  stroke(() => { g.moveTo(ex + nx*6, ey + ny*6); g.lineTo(ex - nx*6 + sw, ey - ny*6 + drop); }, GOLD, 1.2);
  stroke(() => { g.moveTo(lerp(sx, ex, .25), lerp(sy, ey, .25) + 3); g.quadraticCurveTo(lerp(sx, ex, .6) - nx*2, lerp(sy, ey, .6) - ny*2 + 4, ex - nx*5 + sw, ey - ny*5 + drop - 1); }, 'rgba(100,130,190,.35)', .9);
  return h;
}
function leg(side, fx, lift) {
  const hx = me.pose.hx + side*5.5, hy = -me.pose.hip, fy = -lift;
  const [k, f] = ik(hx, hy, fx, fy - 5, 46, 41, p => p[0]);
  const skin = side < 0 ? '#f6ded5' : SKIN;
  taper([[hx, hy], k, f], [6.2, 3.7, 2.4], skin, LEG_LINE);
  stroke(() => { g.moveTo(k[0] - 1.6, k[1] - 2); g.quadraticCurveTo(k[0] - 2.2, k[1], k[0] - 1.4, k[1] + 2); }, 'rgba(200,140,130,.6)', .8);
  // white sock over the lower shin
  const s0 = [lerp(k[0], f[0], .62), lerp(k[1], f[1], .62)];
  taper([s0, f], [3.1, 2.7], side < 0 ? '#e9ecf4' : '#ffffff', '#9aa3c0', .9);
  stroke(() => { g.moveTo(s0[0] - 3, s0[1]); g.lineTo(s0[0] + 3, s0[1]); }, '#c9cfe3', 1.2);
  // sandal with a bow
  g.save(); g.translate(...f); g.rotate(clamp((Math.atan2(f[1] - k[1], f[0] - k[0]) - PI/2)*.4, -.5, .5));
  shape(() => { g.moveTo(-3, -1); g.quadraticCurveTo(-3.4, 4, 0, 4.4); g.lineTo(7.5, 4.4); g.quadraticCurveTo(10, 4, 9, 1.6); g.quadraticCurveTo(5, -1.4, 2.6, -1.6); g.closePath(); }, side < 0 ? '#e9ecf4' : '#ffffff', .9, '#9aa3c0');
  shape(() => g.roundRect(-3.4, 4.2, 13, 2.6, 1.2), '#1d1d2b', 0);
  ellipse(4.2, .9, 1.8, 1.1, '#b9a6e8', .6, -.4, '#6a5aa8'); ellipse(6.8, 1.3, 1.8, 1.1, '#b9a6e8', .6, .4, '#6a5aa8'); ellipse(5.5, 1.1, .8, .8, PINK, 0);
  g.restore();
}
function sidePanels() {
  // sheer light-blue panels hanging behind the skirt
  for (const side of [-1, 1]) {
    const s = me.sway*.8, x = side*14;
    shape(() => { g.moveTo(x - 3*side, -12); g.lineTo(x + 3*side, -12); g.quadraticCurveTo(x + 7*side + s, 14, x + 8*side + s*1.4, 36); g.lineTo(x + 1*side + s*1.4, 33); g.quadraticCurveTo(x - 2*side + s, 12, x - 3*side, -12); },
      'rgba(196,222,248,.6)', .7, 'rgba(110,140,200,.5)');
  }
}
function skirt() {
  const P = me.pose, fl = P.flare, sw = clamp(me.sway*1.1, -9, 9), hem = 33 - fl*5, half = 24 + fl*12;
  const lift = me.air ? clamp(-me.vy/70, -6, 6) : 0, H = hem + lift;
  const edge = k => [lerp(-half, half, k) + sw*(1 - Math.abs(k - .5)), H + Math.sin(k*PI)*4];
  const outline = () => {
    g.moveTo(-9, -17); g.bezierCurveTo(-14, -4, -half*.8 + sw*.4, H*.5, ...edge(0));
    for (let k = 1; k <= 10; k++) { const a = edge((k - .5)/10), b = edge(k/10); g.quadraticCurveTo(a[0], a[1] + 2.4, b[0], b[1]); }
    g.bezierCurveTo(half*.8 + sw*.4, H*.5, 14, -4, 9, -17); g.closePath();
  };
  shape(outline, grad(-17, H + 4, SKIRT, SKIRT_SH), 1, '#141a40');
  g.save(); g.beginPath(); outline(); g.clip();
  for (let k = 1; k < 10; k++) { const b = edge(k/10); stroke(() => { g.moveTo(lerp(-7, 7, k/10), -15); g.quadraticCurveTo(lerp(-12, 12, k/10) + sw*.3, H*.45, b[0], b[1]); }, k % 2 ? 'rgba(10,14,40,.35)' : 'rgba(120,140,220,.25)', 1); }
  for (const [off, w] of [[7, 2], [11.5, 1]]) stroke(() => { const a = edge(0); g.moveTo(a[0], a[1] - off); for (let k = 1; k <= 10; k++) { const b = edge(k/10); g.lineTo(b[0], b[1] - off); } }, GOLD, w);
  for (const [k, y] of [[.25, .55], [.62, .78], [.8, .4]]) { const b = edge(k); for (let i = 0; i < 5; i++) { const a = i*TAU/5; ellipse(b[0] + Math.cos(a)*1.3, lerp(-10, b[1], y) + Math.sin(a)*1.3, 1, .7, '#f3f4fb', 0, a); } }
  g.restore();
}
function torso() {
  // skin at the neckline
  shape(() => { g.moveTo(-6, -47.5); g.lineTo(6, -47.5); g.lineTo(7.5, -38); g.lineTo(-7.5, -38); g.closePath(); }, SKIN, .9, SKIN_LINE);
  // dark fitted bodice
  shape(() => { g.moveTo(-8.6, -15); g.quadraticCurveTo(-10.5, -27, -9.2, -37); g.quadraticCurveTo(-4.5, -40.5, 0, -37.6); g.quadraticCurveTo(4.5, -40.5, 9.2, -37); g.quadraticCurveTo(10.5, -27, 8.6, -15); g.closePath(); }, grad(-40, -15, '#2b3060', BODICE), 1, '#0f1128');
  stroke(() => { g.moveTo(-9, -36.6); g.quadraticCurveTo(-4.5, -40, 0, -37.2); g.quadraticCurveTo(4.5, -40, 9, -36.6); }, GOLD, .9);
  shape(() => { g.moveTo(0, -33); g.lineTo(3.4, -28); g.lineTo(0, -23); g.lineTo(-3.4, -28); g.closePath(); }, null, .9, GOLD);
  ellipse(0, -28, 1.3, 1.3, null, .8, 0, GOLD);
  stroke(() => { g.moveTo(-8, -31); g.quadraticCurveTo(-5, -29, -4.5, -26); g.moveTo(8, -31); g.quadraticCurveTo(5, -29, 4.5, -26); }, 'rgba(120,130,200,.35)', .8);
  // open light-blue jacket over the shoulders, gold edge, navy standing collar
  for (const side of [-1, 1]) {
    shape(() => { g.moveTo(side*6.5, -49); g.quadraticCurveTo(side*13, -48, side*15, -43); g.lineTo(side*12.5, -27); g.quadraticCurveTo(side*10, -28, side*9.2, -36); g.quadraticCurveTo(side*8.5, -43, side*6.5, -49); g.closePath(); }, grad(-49, -27, '#ffffff', JACKET), 1);
    stroke(() => { g.moveTo(side*9.4, -36); g.quadraticCurveTo(side*10.2, -29, side*12.4, -27.4); }, GOLD, 1.1);
    shape(() => { g.moveTo(side*4.6, -52.5); g.lineTo(side*8.6, -50.5); g.lineTo(side*7.2, -46); g.lineTo(side*5, -46.8); g.closePath(); }, '#2d3770', .9, '#141a40');
  }
  // pink cord around the waist with a knot and tassels
  const sw = me.sway*.4;
  stroke(() => { g.moveTo(-9, -16.5); g.quadraticCurveTo(0, -14, 9, -16.5); }, PINK, 1.6);
  for (const d of [-1, 1]) stroke(() => { g.moveTo(.5, -15.5); g.quadraticCurveTo(d*2 + sw, -9, d*1.5 + sw*1.6, -3); }, PINK, 1.3);
  for (const d of [-1, 1]) shape(() => { const x = d*1.5 + sw*1.6; g.moveTo(x - 1.4, -3.5); g.lineTo(x + 1.4, -3.5); g.lineTo(x + 2, 3); g.lineTo(x - 2, 3); g.closePath(); }, PINK, .7, '#a3415f');
  ellipse(-1.8, -15.3, 2.2, 1.5, PINK, .7, -.5, '#a3415f'); ellipse(2.8, -15.3, 2.2, 1.5, PINK, .7, .5, '#a3415f'); ellipse(.5, -15.2, 1.2, 1.2, '#c9557a', 0);
}
function eye(x, y, mirror, P) {
  const open = P.eye*(me.blink < 0 ? 0 : 1), kind = P.eyes;
  g.save(); g.translate(x, y); g.scale(mirror ? -.66 : .74, .74); g.lineCap = g.lineJoin = 'round';
  if (kind === 'happy') stroke(() => { g.moveTo(-5, 1.2); g.quadraticCurveTo(.3, -4.8, 5.8, .6); g.lineTo(7, -.6); }, LASH, 2.2);
  else if (kind === 'swirl') stroke(() => { for (let a = 0; a < 12; a += .3) { const r = a*.4; a ? g.lineTo(Math.cos(a + me.st*8)*r, Math.sin(a + me.st*8)*r) : g.moveTo(0, 0); } }, LASH, 1.3);
  else if (open < .18 || kind === 'closed') {
    stroke(() => { g.moveTo(-5, -.2); g.quadraticCurveTo(.3, 3, 5.8, -.4); g.lineTo(7, -1.6); }, LASH, 2.1);
    stroke(() => { g.moveTo(3.2, 1.4); g.lineTo(4.2, 3); g.moveTo(.6, 2); g.lineTo(1, 3.6); }, LASH, .9);
  } else {
    const h = open, gx = (mirror ? -1 : 1)*me.gx*1.3, gy = clamp(me.gy + (P.gy || 0), -1, 1)*1.1*h;
    const white = () => { g.moveTo(-5.2, -.6); g.bezierCurveTo(-3.6, -5.6*h, 3.4, -6.2*h, 5.9, -2.6*h); g.bezierCurveTo(5.4, 2.6*h, 1.5, 5.4*h, -1.6, 5*h); g.bezierCurveTo(-3.6, 4.6*h, -5, 2*h, -5.2, -.6); };
    g.save(); g.beginPath(); white(); g.fillStyle = '#fdfdff'; g.fill(); g.clip();
    const k = g.createLinearGradient(0, -6, 0, 6); k.addColorStop(0, '#2a3466'); k.addColorStop(.45, '#5b74b8'); k.addColorStop(.8, '#a9c6ee'); k.addColorStop(1, '#dcecff');
    g.beginPath(); g.ellipse(gx + .3, gy + .4, 4.1, 5.4, 0, 0, TAU); g.fillStyle = k; g.fill(); g.lineWidth = .8; g.strokeStyle = '#1c2552'; g.stroke();
    ellipse(gx + .3, gy + .2, 1.8, 2.6, '#151c44', 0);
    g.fillStyle = 'rgba(30,30,70,.3)'; g.beginPath(); g.ellipse(0, -5.4*h, 8, 3.4, 0, 0, TAU); g.fill();
    ellipse(gx + 1.9, gy - 2.1, 1.6, 2, '#fff', 0, .3); ellipse(gx - 1.5, gy + 2.9, .9, .7, 'rgba(255,255,255,.9)', 0);
    g.restore();
    shape(() => { g.moveTo(-5.8, .2); g.bezierCurveTo(-4, -6.4*h, 3.6, -7.2*h, 6.4, -2.9*h); g.lineTo(8, -4.4*h); g.lineTo(6.9, -1.8*h); g.bezierCurveTo(3.4, -5.4*h, -3.4, -4.8*h, -5.8, .2); }, LASH, 0);
    stroke(() => { g.moveTo(1.6, 5.1*h); g.quadraticCurveTo(4.4, 4.2*h, 5.6, 1.6*h); }, 'rgba(60,45,80,.5)', .9);
  }
  g.restore();
}
function head(P, t) {
  const lx = P.look*3 + me.gx*.8, sw = me.sway, bl = lx*.25;
  // back of the hair and neck
  shape(() => { g.moveTo(-14, -26); g.bezierCurveTo(-16, -14, -14, -6, -11, -2); g.quadraticCurveTo(0, -4, 11, -2); g.bezierCurveTo(14, -6, 16, -14, 14, -26); g.closePath(); }, grad(-26, -2, HAIR_SH, '#94a0c8'), 1, HAIR_LINE);
  ellipse(-.5, -26, 15.2, 16, grad(-42, -12, '#f5f7fd', HAIR), 1, 0, HAIR_LINE);
  shape(() => { g.moveTo(-3, -9); g.lineTo(-3.3, 3); g.lineTo(3.3, 3); g.lineTo(3, -9); }, SKIN, .9, SKIN_LINE);
  shape(() => { g.moveTo(-3.1, -8); g.quadraticCurveTo(0, -3.5, 3.1, -8); g.closePath(); }, SKIN_SH, 0);
  stroke(() => { g.moveTo(-3.2, -1.5); g.quadraticCurveTo(0, -.6, 3.2, -1.5); }, GOLD, 1.1);
  ellipse(0, -.4, 1.1, 1.1, GOLD, 0);
  // face
  const face = () => { g.moveTo(-11, -24); g.bezierCurveTo(-11.3, -15, -7, -9, lx*.35, -6.6); g.bezierCurveTo(7, -9, 11.3, -15, 11, -24); g.bezierCurveTo(11, -36, -11, -36, -11, -24); };
  shape(face, SKIN, .9, SKIN_LINE);
  g.save(); g.beginPath(); face(); g.clip();
  g.fillStyle = grad(-30, -21, 'rgba(214,170,170,.5)', 'rgba(214,170,170,0)'); g.fillRect(-12, -32, 24, 11);
  g.restore();
  for (const x of [-6.6, 6.6]) {
    const k = g.createRadialGradient(x + lx, -14, 0, x + lx, -14, 4); k.addColorStop(0, `rgba(255,140,160,${P.blush*.5})`); k.addColorStop(1, 'rgba(255,140,160,0)');
    g.fillStyle = k; g.beginPath(); g.ellipse(x + lx, -14, 4.2, 2.4, 0, 0, TAU); g.fill();
    if (P.blush > .7) stroke(() => { for (let j = -1; j <= 1; j++) { g.moveTo(x + lx + j*1.6 - .4, -13.4); g.lineTo(x + lx + j*1.6 + .4, -14.8); } }, 'rgba(230,100,130,.55)', .6);
  }
  eye(-5.5 + lx, -18.2, true, P); eye(5.5 + lx, -18.2, false, P);
  ellipse(-7.6 + lx, -13.2, .45, .45, '#7a5a66', 0);  // small beauty mark
  stroke(() => { g.moveTo(lx*1.1 + .4, -14.2); g.lineTo(lx*1.1 + .8, -13.3); }, 'rgba(200,130,120,.8)', .7);
  const mx = lx*.95, my = -10.2;
  g.lineCap = 'round';
  switch (P.mouth) {
    case 'open': shape(() => { g.moveTo(mx - 2, my - .5); g.quadraticCurveTo(mx, my + 3.4, mx + 2, my - .5); g.quadraticCurveTo(mx, my + .1, mx - 2, my - .5); }, '#c4506a', .7, '#8e3a50'); break;
    case 'o': ellipse(mx, my + .4, .9, 1.2, '#b44660', .6, 0, '#8e3a50'); break;
    case 'yawn': ellipse(mx, my + .8, 1.7, 2.2, '#b44660', .7, 0, '#8e3a50'); break;
    case 'chew': stroke(() => { g.moveTo(mx - 1.6, my); g.lineTo(mx - .5, my + .6); g.lineTo(mx + .5, my); g.lineTo(mx + 1.6, my + .6); }, '#8e3a50', .8); break;
    case 'wavy': stroke(() => { g.moveTo(mx - 2.4, my); for (let k = 1; k <= 4; k++) g.lineTo(mx - 2.4 + k*1.2, my + (k % 2 ? .8 : 0)); }, '#8e3a50', .8); break;
    default: stroke(() => { g.moveTo(mx - 1.7, my - .2); g.quadraticCurveTo(mx, my + 1.1, mx + 1.7, my - .2); }, '#a04a5e', .85);
  }
  // neat hime-cut fringe: straight across, just above the eyes
  shape(() => {
    g.moveTo(-13.6, -16); g.bezierCurveTo(-16, -35, -9, -42, 0, -42); g.bezierCurveTo(9, -42, 16, -35, 13.6, -16);
    g.lineTo(11.4 + bl, -21.8);
    for (let x = 11.4, k = 0; x > -11.5; x -= 2.85, k++) g.lineTo(x - 2.85 + bl, -22.6 + (k % 2 ? .7 : 0));
    g.lineTo(-13.6, -16); g.closePath();
  }, grad(-42, -22, '#ffffff', HAIR), 1, HAIR_LINE);
  for (const x of [-8, -3.5, 1.5, 6, 9.5]) stroke(() => { g.moveTo(x*.6 + bl, -40); g.quadraticCurveTo(x*.9 + bl, -31, x + bl, -23.5); }, 'rgba(140,152,196,.4)', .7);
  shape(() => { g.moveTo(-10.5, -32.5); g.quadraticCurveTo(0, -37, 10, -32.8); for (let x = 10; x > -10.5; x -= 2.5) g.lineTo(x - 1.25, -31.2 + (Math.round(x) % 2 ? .6 : -.3)); g.closePath(); }, 'rgba(255,255,255,.85)', 0);
  for (const s of [-1, 1]) stroke(() => { g.moveTo(s*2.4 + lx, -24.4); g.quadraticCurveTo(s*5.4 + lx, -25.3, s*8.2 + lx, -24.2); }, 'rgba(120,125,170,.5)', .7);
  // hime side locks with pink cord knots
  for (const side of [-1, 1]) {
    const x0 = side*12.2 + (side > 0 ? bl : 0), s = sw*.5 + Math.sin(t*1.3 + side)*.4;
    taper([[x0, -28], [x0 + side*.5, -16], [x0 + s, -2]], [2.6, 2.8, 2.2], grad(-28, -2, HAIR, HAIR_SH), HAIR_LINE, .9);
    stroke(() => { g.moveTo(x0, -24); g.lineTo(x0 + s*.8, -5); }, 'rgba(255,255,255,.6)', .6);
    const ky = -6, kx = x0 + s*.8;
    ellipse(kx - 1.4, ky, 1.6, 1.1, PINK, .6, -.6, '#a3415f'); ellipse(kx + 1.4, ky, 1.6, 1.1, PINK, .6, .6, '#a3415f');
    stroke(() => { g.moveTo(kx, ky); g.lineTo(kx + s*.3, ky + 5); }, PINK, .9);
    ellipse(kx + s*.3, ky + 6.2, .9, 1.6, '#f3d9e2', .5, 0, '#a3415f');
  }
  // ponytail tie: navy band with a gold edge
  g.save(); g.translate(-11.5, -36); g.rotate(-1.1);
  shape(() => g.roundRect(-3.4, -2.2, 6.8, 4.4, 1.4), '#232a5c', .8, '#121636');
  stroke(() => { g.moveTo(-3.2, -1); g.lineTo(3.2, -1); g.moveTo(-3.2, 1); g.lineTo(3.2, 1); }, GOLD, .6);
  g.restore();
}
function props(P, t, fh) {
  const [fx, fy] = fh;
  if (P.prop === 'fan') {
    const k = P.fan, a = -PI/2 - .2 + (P.tilt || 0) + (me.state === 'fan' ? Math.sin(me.st*2.4)*.6 : -.5), span = .25 + k*1.15;
    g.save(); g.translate(fx, fy); g.rotate(a);
    const gr = g.createRadialGradient(0, 0, 4, 0, 0, 24); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#9cc7f0');
    shape(() => { g.moveTo(0, 0); g.arc(0, 0, 24, -span, span); g.closePath(); }, gr, 1.3);
    for (let r = -span; r <= span + .01; r += span/4) stroke(() => { g.moveTo(0, 0); g.lineTo(Math.cos(r)*23, Math.sin(r)*23); }, 'rgba(46,59,107,.35)', .8);
    stroke(() => g.arc(0, 0, 21.5, -span, span), GOLD, 1.3);
    if (k > .5) flake(14, 0, 4.5, t, NAVY);
    g.restore();
    handDot(fx, fy);
  }
  if (P.prop === 'tea') {
    const cx = (P.bx + fx)/2 + 2, cy = Math.min(P.by, fy) - 2;
    shape(() => { g.moveTo(cx - 7, cy - 4); g.lineTo(cx + 7, cy - 4); g.quadraticCurveTo(cx + 7, cy + 5, cx, cy + 5); g.quadraticCurveTo(cx - 7, cy + 5, cx - 7, cy - 4); }, '#f4efe4', 1.2);
    ellipse(cx, cy - 4, 6.4, 1.6, '#8cbf5a', .8);
    stroke(() => { g.moveTo(cx - 6, cy); g.lineTo(cx + 6, cy); }, NAVY, 1.2);
    for (let k = 0; k < 2; k++) stroke(() => { const o = (t*.8 + k*.5) % 1; g.moveTo(cx - 2 + k*4, cy - 7 - o*10); g.quadraticCurveTo(cx + 2 + k*3, cy - 11 - o*10, cx - 1 + k*4, cy - 16 - o*10); }, `rgba(255,255,255,${.6*(1 - (t*.8 + k*.5) % 1)})`, 1.4);
    handDot(fx, fy);
  }
  if (P.prop === 'book') {
    const cx = (P.bx + fx)/2, cy = (P.by + fy)/2 - 3, flip = (me.st % 4) < .5;
    shape(() => g.roundRect(cx - 12, cy - 7, 24, 13, 2), '#3d6fb0', 1.2);
    shape(() => g.rect(cx - 11, cy - 6.5, 10.5, 11), '#fffaf0', .8); shape(() => g.rect(cx + .5, cy - 6.5, 10.5, 11), '#fffaf0', .8);
    for (let k = 0; k < 3; k++) stroke(() => { g.moveTo(cx - 9, cy - 3 + k*3); g.lineTo(cx - 3, cy - 3 + k*3); g.moveTo(cx + 3, cy - 3 + k*3); g.lineTo(cx + 9, cy - 3 + k*3); }, 'rgba(90,90,120,.45)', .8);
    if (flip) { const w = Math.cos((me.st % 4)/.5*PI)*10.5; shape(() => g.rect(cx, cy - 6.5, w, 11), '#fff', .8); }
    handDot(P.bx, P.by); handDot(fx, fy);
  }
  if (P.prop === 'dango') {
    g.save(); g.translate(fx, fy); g.rotate(-.5);
    stroke(() => { g.moveTo(0, 4); g.lineTo(0, -24); }, '#c99a5b', 1.6);
    const left = (me.st % 4.2) > 2.8 ? 2 : 3;
    ['#f7a8c0', '#fffaf2', '#a8d77e'].slice(3 - left).forEach((c, i) => ellipse(0, -6 - i*6.5, 3.6, 3.4, c, 1.1));
    g.restore(); handDot(fx, fy);
  }
  if (P.prop === 'umbrella') {
    const top = fy - 112, cx = fx - 3;
    stroke(() => { g.moveTo(fx, fy + 4); g.lineTo(cx, top); }, '#7a5236', 2);
    const r = 50;
    shape(() => { g.moveTo(cx - r, top + 14); g.quadraticCurveTo(cx - r*.6, top - 14, cx, top - 16); g.quadraticCurveTo(cx + r*.6, top - 14, cx + r, top + 14);
      for (let k = 8; k > 0; k--) g.quadraticCurveTo(cx - r + (k - .5)*r/4, top + 9, cx - r + (k - 1)*r/4, top + 14); }, grad(top - 16, top + 14, '#eaf4ff', '#8fbbe8'), 1.4);
    for (let k = 1; k < 8; k++) stroke(() => { g.moveTo(cx, top - 16); g.quadraticCurveTo(cx - r + k*r/4, top - 6, cx - r + k*r/4, top + 13); }, 'rgba(46,59,107,.3)', .8);
    stroke(() => { g.moveTo(cx - r + 2, top + 12); g.quadraticCurveTo(cx, top + 6, cx + r - 2, top + 12); }, RED, 1.2);
    ellipse(cx, top - 16, 2, 2, GOLD, .8);
    handDot(fx, fy);
  }
  if (me.state === 'snow' && !me.thrown) {
    const k = clamp(me.st/(me.dur*.62), 0, 1), cx = (P.bx + fx)/2 + 2, cy = (P.by + fy)/2 - 6;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, 6 + k*10); gr.addColorStop(0, 'rgba(230,248,255,.95)'); gr.addColorStop(1, 'rgba(150,210,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 6 + k*10, 0, TAU); g.fill();
    flake(cx, cy, 3 + k*4, t*2, '#ffffff');
  }
}
function drawMiyuki(t) {
  if (me.away) return;
  const P = me.pose, gy = ground();
  g.setTransform(base);
  g.fillStyle = `rgba(20,20,40,${.22*clamp(1 - me.y/200, .2, 1)})`;
  g.beginPath(); g.ellipse(me.x, gy + 1, 22*clamp(1 - me.y/250, .4, 1), 4, 0, 0, TAU); g.fill();
  const turn = 1 - 2*me.turn, sx = me.dir*turn*me.spin*(1 - me.sq*.7), sy = 1 + me.sq;
  const R = new DOMMatrix().translate(me.x, gy - me.y + me.dy).scale(Math.abs(sx) < .05 ? .05*Math.sign(sx || 1) : sx, sy).translate(0, -100).rotate(me.rot*180/PI).translate(0, 100);
  if (art.ready) return drawArt(R, P, t);
  const Tm = R.translate(P.hx, -P.hip).rotate(P.lean*180/PI), Hm = Tm.translate(0, -48).rotate(P.head*180/PI);
  const use = M => g.setTransform(base.multiply(M));
  // ponytail and its ribbon ends (simulated in screen space)
  const anchor = Hm.transformPoint(new DOMPoint(-12, -37)), cord = Hm.transformPoint(new DOMPoint(-12.5, -35));
  const wind = sky.type === 'leaves' || me.state === 'breeze' ? 900 : sky.type === 'sakura' ? 350 : 0;
  simulate(tail, anchor.x, anchor.y, me.dt, -me.dir*650 + wind, 0);
  simulate(cordA, cord.x, cord.y, me.dt, -me.dir*120 + wind*.6, 0);
  simulate(cordB, cord.x + 1.5, cord.y, me.dt, -me.dir*40 + wind*.6, 0);
  g.setTransform(base);
  const pw = u => u < .08 ? lerp(3, 7.5, u/.08) : lerp(7.5, .3, ((u - .08)/.92)**1.25) + Math.sin(u*PI)*2.2;
  strand(tail, pw, HAIR_SH);
  strand(tail, u => pw(u)*.6, HAIR, 0);
  stroke(() => { const P = tail.p; g.moveTo(P[1].x, P[1].y); through(P.slice(1, -4).map(q => [q.x + 1.2, q.y])); }, 'rgba(255,255,255,.75)', 1);
  stroke(() => { const P = tail.p; g.moveTo(P[2].x, P[2].y); through(P.slice(2, -2).map(q => [q.x - 2.2, q.y])); }, 'rgba(125,136,180,.55)', .7);
  for (const c of [cordA, cordB]) {
    stroke(() => { g.moveTo(c.p[0].x, c.p[0].y); through(c.p.map(q => [q.x, q.y])); }, '#232a5c', 2);
    const e = c.p[c.n - 1]; g.fillStyle = GOLD; g.beginPath(); g.ellipse(e.x, e.y + 1.2, 1.2, 2, 0, 0, TAU); g.fill();
  }
  use(Tm); arm(-1, P.bx, P.by, true, P.by > -58); sidePanels();
  use(R); leg(-1, P.lx, P.ly); leg(1, P.rx, P.ry);
  use(Tm); skirt(); torso();
  use(Hm); head(P, t);
  use(Tm);
  if (P.by <= -58) ellipse(P.bx, P.by, 2.5, 2.9, SKIN, .9, 0, SKIN_LINE);
  const fh = arm(1, P.fx, P.fy, false, !P.prop);
  props(P, t, fh);
  g.setTransform(base);
}

// ---------- layered character art (private, loaded from <app data>/avatar) ----------
// Every layer PNG is exported from the same canvas, so they line up as-is. rig.json gives pivot
// points in that canvas's pixels; the pose rig above drives the rotations. See README.
const art = { ready: false, layers: {}, piv: {}, k: 1 };
const ORDER = ['tail', 'back_hair', 'arm_back_upper', 'arm_back_lower', 'leg_back_upper', 'leg_back_lower', 'leg_front_upper', 'leg_front_lower',
  'body', 'skirt', 'torso', 'head', 'eyes', 'mouth', 'bangs', 'lock_left', 'lock_right', 'ornament', 'PROPS', 'arm_front_upper', 'arm_front_lower'];
async function loadArt() {
  const r = await invoke('avatar_rig').catch(() => null);
  if (!r) return;
  try {
    const [text, names] = r, rig = JSON.parse(text), piv = rig.pivots || {};
    if (rig.mode === 'sprite') return await loadSprites(rig, names);
    for (const k of ['ground', 'hip', 'neck']) if (!piv[k]) throw new Error(`rig.json: pivots.${k} is missing`);
    const blobs = {};
    for (const n of names) blobs[n] = new Blob([await invoke('avatar_layer', { name: n })], { type: 'image/png' });
    // figure height: from the ground pivot up to the highest opaque pixel of any layer
    let top = Infinity, w = 0, h = 0;
    for (const n of names) {
      const bm = await createImageBitmap(blobs[n]); w = bm.width; h = bm.height;
      const s = Math.min(1, 256/Math.max(w, h)), c = new OffscreenCanvas(Math.ceil(w*s), Math.ceil(h*s)), x = c.getContext('2d');
      x.drawImage(bm, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 16) { top = Math.min(top, Math.floor((i >> 2)/c.width)/s); break; }
    }
    art.k = (rig.height || 175)/Math.max(1, piv.ground[1] - top);
    const px = art.k*devicePixelRatio*1.25;
    for (const n of names) art.layers[n] = { bm: await createImageBitmap(blobs[n], { resizeWidth: Math.max(1, Math.round(w*px)), resizeHeight: Math.max(1, Math.round(h*px)), resizeQuality: 'high' }), w, h };
    const P = (k, d) => piv[k] || d;
    const len = (a, b) => a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
    Object.assign(art, { rig, piv, debug: !!rig.debug, P, ready: true, whole: rig.mode === 'whole' || !names.some(n => n.startsWith('arm_') || n.startsWith('leg_')),
      u: (piv.ground[1] - piv.hip[1])/91,                                   // canvas px per rig unit, legs
      arm: (len(P('shoulder_front'), P('elbow_front')) + len(P('elbow_front'), P('hand_front'))) || 46*(piv.ground[1] - piv.hip[1])/91,
      leg: (len(P('hip_front'), P('knee_front')) + len(P('knee_front'), P('foot_front'))) || (piv.ground[1] - piv.hip[1]) });
    rehair();
  } catch (e) { console.error(e); emit('?', '#ff9a9a'); }
}
// sprite mode: pre-rendered animation strips (one PNG per animation, frames side by side)
async function loadSprites(rig, names) {
  const [fw, fh] = rig.frame, k = (rig.height || 190)/(rig.figure || fh), px = k*devicePixelRatio*1.25, sheets = {};
  for (const [name, a] of Object.entries(rig.anims || {})) {
    if (!names.includes(name)) continue;
    const blob = new Blob([await invoke('avatar_layer', { name })], { type: 'image/png' });
    const w = Math.max(1, Math.round(fw*px)), h = Math.max(1, Math.round(fh*px));
    sheets[name] = { ...a, w, h, bm: await createImageBitmap(blob, { resizeWidth: w*a.frames, resizeHeight: h, resizeQuality: 'high' }) };
  }
  if (!sheets.idle) throw new Error('sprite mode needs at least idle.png');
  Object.assign(art, { rig, k, sheets, fw, fh, piv: { ground: rig.ground }, sprite: true, whole: true, ready: true, cur: 'idle', f: 0, prev: null, fade: 0 });
}
const SPRITE_OF = { walk: 'walk', run: 'walk', dash: 'walk', chase: 'walk', umbrella: 'walk', breeze: 'walk', kick: 'walk', snow: 'walk',
  wave: 'wave', bow: 'wave', fan: 'fan', cool: 'fan', hum: 'fan', happy: 'happy', twirl: 'happy', tap: 'happy', eat: 'happy', sleep: 'sleep',
  held: 'held', dizzy: 'held', jump: 'air', leap: 'air', fall: 'air' };
function drawSprites(R, P, t) {
  const A = art, S = A.sheets, dt = me.dt || 1/60;
  let want = SPRITE_OF[me.state] || 'idle';
  if (me.air && me.state !== 'held') want = 'air';
  if (!S[want]) want = want === 'held' && S.air ? 'air' : 'idle';
  if (want !== A.cur) { A.prev = { name: A.cur, f: A.f }; A.fade = 1; A.cur = want; A.f = 0; }
  const a = S[A.cur], rate = A.cur === 'walk' ? clamp(Math.abs(me.mvx || 0)/70, .7, 2.6) : 1;
  A.f = (A.f + dt*a.fps*rate) % a.frames;
  A.fade = Math.max(0, A.fade - dt*7);
  // gentle whole-body motion on top of the frames: lean, squash on landing/crouch, breathing
  const squat = clamp((91 - P.hip)/91, 0, .6)*.12, breathe = 1 + Math.sin(t*2.1)*.004, g0 = A.rig.ground;
  const M = R.scale(A.k).rotate(P.lean*.45*180/PI).scale(1 + squat*.4, (1 - squat)*breathe).translate(-g0[0], -g0[1]);
  g.setTransform(base.multiply(M));
  const blit = (sh, f, alpha) => { g.globalAlpha = alpha; g.drawImage(sh.bm, (f | 0)*sh.w, 0, sh.w, sh.h, 0, 0, A.fw, A.fh); };
  if (A.fade > 0 && A.prev && S[A.prev.name]) blit(S[A.prev.name], A.prev.f, 1);
  blit(a, A.f, A.fade > 0 ? 1 - A.fade : 1);
  g.globalAlpha = 1; g.setTransform(base);
}
loadArt();
const handDot = (x, y) => { if (!art.ready) ellipse(x, y, 2.9, 3.4, SKIN, 1, 0, SKIN_LINE); };

function drawArt(R, P, t) {
  const A = art, piv = A.piv, u = A.u, rad = x => x*180/PI;
  const use = M => g.setTransform(base.multiply(M));
  const layer = (name, M) => { const L = A.layers[name]; if (L) { use(M); g.drawImage(L.bm, 0, 0, L.w, L.h); } };
  const rotAbout = (M, p, a) => M.translate(p[0], p[1]).rotate(rad(a)).translate(-p[0], -p[1]);
  const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  // root frame in canvas pixels, feet on the ground pivot
  if (A.sprite) return drawSprites(R, P, t);
  const root = R.scale(A.k).translate(-piv.ground[0], -piv.ground[1]);
  if (A.whole) {
    // one finished illustration: animate the whole figure (lean, sway, bob, breathing, squash)
    const sway = ['walk', 'run', 'dash', 'chase', 'umbrella'].includes(me.state) ? Math.sin(me.ph)*.035 : Math.sin(t*1.1)*.012;
    const squat = clamp((91 - P.hip)/91, 0, .6)*.12, breathe = 1 + Math.sin(t*2.1)*.006;
    const M = root.translate(...piv.ground).rotate(rad(P.lean*.45 + sway + P.head*.15)).scale(1 + squat*.4, (1 - squat)*breathe).translate(-piv.ground[0], -piv.ground[1]);
    // "bend" layers (a ponytail, say) flow with motion and wind: each row shifts more the further it is from the root
    const bend = A.rig.bend || {}, wind = sky.type === 'leaves' || me.state === 'breeze' ? 1 : sky.type === 'sakura' ? .4 : 0;
    me.flow = lerp(me.flow || 0, clamp(-me.mvx*me.dir/110, -1.6, 1.6) - wind + (me.air ? clamp(me.vy/600, -1, 1)*.5 : 0), 1 - Math.exp(-me.dt*4));
    const bent = (name, b) => {
      const L = A.layers[name]; if (!L) return;
      use(M); const k = L.bm.height/L.h, off = b.amount*(me.flow + Math.sin(t*1.5 + b.root[1]*.01)*.3);
      for (let y = Math.max(0, b.root[1] - 2); y < Math.min(L.h, b.root[1] + b.length*1.3); y += 6) {
        const f = clamp((y - b.root[1])/b.length, 0, 1.3)**1.6, dx = off*f + Math.sin(t*2.2 - y*.02)*b.amount*.08*f;
        g.drawImage(L.bm, 0, y*k, L.bm.width, 6*k + 1, dx, y, L.w, 6 + 1/k);
      }
      const top = Math.max(0, b.root[1] - 2); if (top > 0) g.drawImage(L.bm, 0, 0, L.bm.width, top*k, 0, 0, L.w, top);
    };
    for (const n in bend) if (bend[n].behind) bent(n, bend[n]);
    layer('body', M);
    for (const n in bend) if (!bend[n].behind) bent(n, bend[n]);
    // blink, sleep and happy eyes painted over the open eyes of the picture
    const closed = me.blink < 0 || P.eye < .2 || P.eyes === 'closed', happy = P.eyes === 'happy';
    if ((closed || happy) && A.rig.blink) {
      use(M);
      for (const e of A.rig.blink) {
        g.save(); g.translate(e.x, e.y - e.ry*.05); g.scale(1, e.ry*1.4/(e.rx*1.2));
        const sk = g.createRadialGradient(0, 0, 0, 0, 0, e.rx*1.2); sk.addColorStop(0, e.skin); sk.addColorStop(.78, e.skin); sk.addColorStop(1, e.skin + '00');
        g.fillStyle = sk; g.beginPath(); g.arc(0, 0, e.rx*1.2, 0, TAU); g.fill(); g.restore();
        g.strokeStyle = e.lash; g.lineWidth = Math.max(2, e.ry*.32); g.lineCap = 'round'; g.beginPath();
        if (happy) { g.moveTo(e.x - e.rx*.9, e.y + e.ry*.4); g.quadraticCurveTo(e.x, e.y - e.ry*.9, e.x + e.rx*.9, e.y + e.ry*.4); }
        else { g.moveTo(e.x - e.rx*.95, e.y); g.quadraticCurveTo(e.x, e.y + e.ry*.75, e.x + e.rx*.95, e.y); }
        g.stroke();
      }
    }
    if (A.debug) { use(root); g.fillStyle = '#ff3b5c'; for (const k in piv) { g.beginPath(); g.arc(piv[k][0], piv[k][1], 3/A.k, 0, TAU); g.fill(); } }
    g.setTransform(base);
    return;
  }
  const drop = [P.hx*u, (91 - P.hip)*u];
  const TF = rotAbout(root.translate(...drop), piv.hip, P.lean), HF = rotAbout(TF, piv.neck, P.head);
  // a two-bone limb: upper and lower layers rotated to match the IK solution
  function limb(prefix, M, j0, j1, j2, target, pick) {
    const a = A.P(j0), b = A.P(j1), c = A.P(j2), out = {};
    if (!a || !b || !c) { out.M1 = out.M2 = M; out.hand = c || a; return out; }
    const [k, e] = ik(a[0], a[1], target[0], target[1], Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), pick);
    out.M1 = M.translate(...a).rotate(rad(ang(a, k) - ang(a, b))).translate(-a[0], -a[1]);
    out.M2 = M.translate(...k).rotate(rad(ang(k, e) - ang(b, c))).translate(-b[0], -b[1]);
    out.hand = e; return out;
  }
  const armT = (side, hx, hy) => { const s = A.P(side > 0 ? 'shoulder_front' : 'shoulder_back') || piv.neck, f = A.arm/46; return [s[0] + (hx - side*12.5)*f, s[1] + (hy + 44)*f]; };
  const legT = (side, fx, lift) => { const h = A.P(side > 0 ? 'hip_front' : 'hip_back') || piv.hip, f = A.leg/87; return [h[0] + (fx - P.hx - side*5.5)*f, h[1] + (P.hip - lift)*f]; };
  const armB = limb('arm_back', TF, 'shoulder_back', 'elbow_back', 'hand_back', armT(-1, P.bx, P.by), p => -p[0] + p[1]*.45);
  const armF = limb('arm_front', TF, 'shoulder_front', 'elbow_front', 'hand_front', armT(1, P.fx, P.fy), p => p[0] + p[1]*.45);
  const legM = M => M.translate(...drop);
  const legB = limb('leg_back', legM(root), 'hip_back', 'knee_back', 'foot_back', legT(-1, P.lx, P.ly), p => p[0]);
  const legF = limb('leg_front', legM(root), 'hip_front', 'knee_front', 'foot_front', legT(1, P.rx, P.ry), p => p[0]);
  // ponytail follows the simulated chain; side locks follow the sway
  let tailM = HF;
  if (piv.tail) {
    const w = HF.transformPoint(new DOMPoint(...piv.tail));
    simulate(tail, w.x, w.y, me.dt, -me.dir*700 + (sky.type === 'leaves' || me.state === 'breeze' ? 900 : 0), 0);
    const inv = HF.inverse(), a = inv.transformPoint(new DOMPoint(tail.p[0].x, tail.p[0].y)), b = inv.transformPoint(new DOMPoint(tail.p[6].x, tail.p[6].y));
    tailM = rotAbout(HF, piv.tail, -clamp(Math.atan2(b.x - a.x, b.y - a.y), -1.2, 1.2)*.8);
  }
  const lockM = k => piv[k] ? rotAbout(HF, piv[k], clamp(-me.sway*.03 + Math.sin(t*1.3)*.02, -.3, .3)) : HF;
  const skirtM = rotAbout(TF, piv.hip, clamp(-me.sway*.02, -.2, .2)).translate(piv.hip[0], piv.hip[1]).scale(1 + P.flare*.12, 1).translate(-piv.hip[0], -piv.hip[1]);
  const blink = me.blink < 0 || P.eye < .2 || P.eyes === 'closed';
  const eyes = P.eyes === 'happy' && A.layers.eyes_happy ? 'eyes_happy' : blink && A.layers.eyes_closed ? 'eyes_closed' : 'eyes_open';
  const mouth = { open: 'mouth_open', yawn: 'mouth_open', o: 'mouth_o', chew: 'mouth_o' }[P.mouth];
  const frames = { tail: tailM, back_hair: HF, arm_back_upper: armB.M1, arm_back_lower: armB.M2, leg_back_upper: legB.M1, leg_back_lower: legB.M2,
    leg_front_upper: legF.M1, leg_front_lower: legF.M2, body: TF, skirt: skirtM, torso: TF, head: HF, bangs: HF, lock_left: lockM('lock_left'),
    lock_right: lockM('lock_right'), ornament: HF, arm_front_upper: armF.M1, arm_front_lower: armF.M2 };
  for (const n of ORDER) {
    if (n === 'eyes') layer(eyes, HF);
    else if (n === 'mouth') layer(mouth && A.layers[mouth] ? mouth : 'mouth_smile', HF);
    else if (n === 'PROPS' && P.prop && armF.hand) {
      const hip = [piv.hip[0], piv.hip[1]], f = A.arm/46, PF = TF.translate(...hip).scale(f);
      use(PF); props(P, t, [(armF.hand[0] - hip[0])/f, (armF.hand[1] - hip[1])/f]);
    } else if (frames[n]) layer(n, frames[n]);
  }
  if (A.debug) { use(root); g.fillStyle = '#ff3b5c'; for (const k in piv) { g.beginPath(); g.arc(piv[k][0], piv[k][1], 3/A.k, 0, TAU); g.fill(); } }
  g.setTransform(base);
}

// ---------- world: particles, toys, weather ----------
const mouse = { x: -999, y: -999, down: false, right: false };
const bits = [], rings = [];
let lastInput = performance.now(), recent = [], grab = null, combo = 0, star = null;
const isNight = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };
function burst(x, y, n = 40, power = 160, ice = false) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), v = rand(.2, 1)*power;
    bits.push({ x, y, vx: Math.cos(a)*v, vy: Math.sin(a)*v - 40, g: 220, color: ice ? '#d6f0ff' : COLORS[i % 5], t: rand(.6, 1.4), r: rand(1.2, 2.4) });
  }
}
function frost(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), v = rand(10, 90);
    bits.push({ x, y, vx: Math.cos(a)*v, vy: Math.sin(a)*v - 20, g: 25, flake: rand(2.5, 6), rot: rand(0, TAU), vr: rand(-3, 3), t: rand(1, 2.2) });
  }
}
function emit(ch, color, n = 1) {
  for (let i = 0; i < n; i++) bits.push({ x: me.x + rand(-22, 22), y: ground() - me.y - 205 + rand(-8, 8), vx: rand(-8, 8), vy: -32, g: 0, ch, color, t: 1.4 });
}
const ball = { on: false, x: 0, y: 0, vx: 0, vy: 0, left: 20, spin: 0 };
function toys(dt, night) {
  if (!ball.on && (ball.left -= dt) <= 0) Object.assign(ball, { on: true, left: 25, x: rand(100, W - 100), y: 0, vx: rand(-200, 200), vy: 0 });
  if (ball.on) {
    ball.vy += 900*dt; ball.x += ball.vx*dt; ball.y += ball.vy*dt; ball.spin += ball.vx*dt/10;
    if (ball.y > H - 14) { ball.y = H - 14; ball.vy *= -.7; ball.vx *= .98; }
    if (ball.x < 10 || ball.x > W - 10) { ball.vx *= -1; ball.x = clamp(ball.x, 10, W - 10); }
    if (!me.air && Math.abs(me.x - ball.x) < 22 && ball.y > H - 50 && ['idle', 'walk', 'look', 'hum'].includes(me.state)) { face(Math.sign(ball.x - me.x) || me.dir); set('kick', .45); me.kicked = false; }
    if (Math.hypot(mouse.x - ball.x, mouse.y - ball.y) < 18) { ball.vx = (ball.x - mouse.x)*25; ball.vy = -350; }
    if ((ball.left -= dt) <= 0) { ball.on = false; ball.left = rand(30, 70); burst(ball.x, ball.y); }
    g.save(); g.translate(ball.x, ball.y); g.rotate(ball.spin);
    for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#fff' : '#7fb4ea'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 11, k*PI/3, (k + 1)*PI/3); g.fill(); }
    g.lineWidth = 1.4; g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.stroke();
    g.restore();
  }
  if (night && !star && Math.random() < dt/8) star = { x: rand(0, W*.7), y: 5 };
  if (star) {
    star.x += 700*dt; star.y += 120*dt;
    const k = g.createLinearGradient(star.x - 70, star.y - 12, star.x, star.y); k.addColorStop(0, 'rgba(255,247,176,0)'); k.addColorStop(1, '#fff7b0');
    g.strokeStyle = k; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(star.x - 70, star.y - 12); g.lineTo(star.x, star.y); g.stroke();
    if (star.y > 60) star = null;
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; if ((r.a += dt*2.5) > 1) { rings.splice(i, 1); continue; }
    g.strokeStyle = `rgba(200,235,255,${1 - r.a})`; g.lineWidth = 2.5; g.beginPath(); g.arc(r.x, r.y, ease(r.a)*36, 0, TAU); g.stroke();
  }
}
const WEATHER = { rain: { act: 'umbrella', n: 240 }, snow: { act: 'snow', n: 70 }, sakura: { act: 'fan', n: 45 },
  leaves: { act: 'breeze', n: 40 }, fireflies: { act: 'sit', n: 12 }, clear: { n: 0 } };
const sky = { type: 'clear', left: 40, drops: [] };
function weather(type) {
  const kinds = Object.keys(WEATHER).filter(k => k !== sky.type);
  sky.type = type || kinds[Math.random()*kinds.length | 0]; sky.left = 45;
  const { act, n } = WEATHER[sky.type];
  sky.drops = Array.from({ length: Math.round(n*W/1920) }, () => ({ x: Math.random()*W, y: Math.random()*H, v: .6 + Math.random(), r: Math.random()*TAU }));
  const a = art.whole && PROPPED.has(act) ? 'walk' : act;
  if (a && !me.air && me.state !== 'held' && me.state !== 'dash') set(a, DUR[a] ? DUR[a]() : 8);
}
function drawSky(dt, t) {
  const type = sky.type;
  for (const d of sky.drops) {
    const fall = { rain: 380, snow: 30, sakura: 40, leaves: 45, fireflies: 0 }[type];
    d.y += dt*d.v*fall; d.x += dt*d.v*(type === 'leaves' ? 80 : type === 'sakura' ? 35 + Math.sin(t + d.r)*20 : type === 'rain' ? 30 : Math.sin(t + d.v*9)*12);
    d.r += dt*d.v*2;
    if (d.y > H) d.y = -10; if (d.x > W) d.x = 0;
    if (type === 'rain') { g.strokeStyle = 'rgba(170,205,255,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - 2, d.y - 9*d.v); g.stroke(); }
    if (type === 'snow') d.v > 1.3 ? flake(d.x, d.y, 3.5, d.r, 'rgba(255,255,255,.9)') : (g.fillStyle = 'rgba(255,255,255,.85)', g.beginPath(), g.arc(d.x, d.y, 1.8*d.v, 0, TAU), g.fill());
    if (type === 'sakura') { g.save(); g.translate(d.x, d.y); g.rotate(d.r); g.scale(1, Math.sin(d.r*1.7)); g.fillStyle = '#ffc4d6'; g.beginPath(); g.ellipse(0, 0, 4, 2.4, 0, 0, TAU); g.fill(); g.restore(); }
    if (type === 'leaves') { g.save(); g.translate(d.x, d.y); g.rotate(d.r); g.fillStyle = '#8ab84a'; g.beginPath(); g.ellipse(0, 0, 5, 2.2, 0, 0, TAU); g.fill(); g.restore(); }
    if (type === 'fireflies') {
      const a = .5 + .5*Math.sin(t*2 + d.r*5), k = g.createRadialGradient(d.x, d.y, 0, d.x, d.y, 7);
      k.addColorStop(0, `rgba(255,246,140,${a})`); k.addColorStop(1, 'rgba(255,246,140,0)'); g.fillStyle = k; g.beginPath(); g.arc(d.x, d.y, 7, 0, TAU); g.fill();
      d.x += Math.sin(t*.7 + d.r)*dt*10; d.y += Math.cos(t*.9 + d.r)*dt*8;
    }
  }
}

// ---------- input ----------
const hit = () => !me.away && Math.abs(mouse.x - me.x) < 28 && mouse.y < ground() - me.y + 4 && mouse.y > ground() - me.y - 192;
let lastFollow = 0, pets5 = [];
listen('weather', () => weather());
listen('hop', () => startHop(screens[1] || !screens[0] ? 1 : -1));
listen('tick', ({ payload: m }) => {
  const press = m.down && !mouse.down, feed = m.right && !mouse.right, release = !m.down && mouse.down;
  const moved = Math.hypot(m.x - mouse.x, m.y - mouse.y) > 2;
  Object.assign(mouse, { x: m.x, y: m.y, down: m.down, right: m.right });
  const now = performance.now();
  if (m.taps || moved) {
    if (me.state === 'sleep') { set('stretch', 2.6); emit('!', '#ffd76a'); }
    else if (now - lastInput > 60000 && !me.air) { set('wave', 1.8); emit('!', '#ffd76a'); }
    lastInput = now;
  }
  if (press && m.y > 0 && m.x > 0 && m.x < W) rings.push({ x: m.x, y: m.y, a: 0 });
  const over = hit();
  if (press && over) grab = { x: m.x, y: m.y, dx: m.x - me.x, dy: m.y - (ground() - me.y), moved: false };
  if (grab) {
    if (Math.hypot(m.x - grab.x, m.y - grab.y) > 8 && !grab.moved) { grab.moved = true; set('held', 99); me.air = false; me.hopping = 0; }
    if (grab.moved) {
      me.tx = m.x - grab.dx; me.ty = clamp(ground() - (m.y - grab.dy), 0, H - 205);
      // dragged past the edge of this screen: follow the cursor onto the next one
      if ((m.x < -6 || m.x > W + 6) && now - lastFollow > 400) {
        lastFollow = now;
        invoke('follow').then(ok => { if (ok) { rehair(); refreshScreens(); me.x = me.tx = clamp(me.tx, 20, W - 20); } }).catch(() => {});
      }
    }
    if (release) {
      if (grab.moved) launch('fall', clamp(me.mvx, -900, 900), clamp(me.mvy, -200, 750));
      else {
        save.love++; pets5 = [...pets5.filter(x => now - x < 2500), now];
        if (pets5.length >= 4) { pets5 = []; set('twirl', 1.4); emit('♥', '#ff8fb1', 3); }
        else { set('happy', 1.8); emit('♥', '#ff8fb1', 3); }
      }
      grab = null;
    }
  }
  if (feed && over && !me.air) { set(art.whole ? 'happy' : 'eat', art.whole ? 1.8 : 4.2); save.love++; emit('♪', '#ffb86b'); }
  if (m.taps) {
    save.taps += m.taps;
    const was = combo; combo = recent.length > m.taps ? combo + m.taps : m.taps;
    if (Math.floor(combo/100) > Math.floor(was/100)) { for (let i = 0; i < 4; i++) burst(rand(100, W - 100), rand(30, 90), 60, 220); frost(me.x, ground() - 130, 16); }
    for (let i = 0; i < m.taps; i++) recent.push(now);
    if (TAPPABLE.has(me.state) && !me.air) { me.paw = -(me.paw || 1); set('tap', .28); if (recent.length > 18) emit('✦', '#ffd76a'); }
  }
});

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, Math.max(.001, (now - last)/1000)), t = now/1000; last = now;
  recent = recent.filter(x => now - x < 3000);
  g.setTransform(base); g.clearRect(0, 0, W, H);
  if ((sky.left -= dt) <= 0) weather();
  drawSky(dt, t);
  update(dt, t);
  drawMiyuki(t);
  const text = (s, x, y, c, size = 14) => { g.font = `bold ${size}px system-ui`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = INK; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); };
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]; b.t -= dt; b.vy += b.g*dt; b.x += b.vx*dt; b.y += b.vy*dt;
    if (b.t <= 0) { bits.splice(i, 1); continue; }
    g.globalAlpha = clamp(b.t/.4, 0, 1);
    if (b.ch === '❄' || b.flake) flake(b.x, b.y, b.flake || 7, (b.rot += (b.vr || 1)*dt), b.ch ? b.color : '#e6f6ff');
    else if (b.ch) text(b.ch, b.x, b.y, b.color, 16);
    else { g.fillStyle = b.color; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  }
  toys(dt, isNight());
  if (recent.length > 18) text(`${combo} COMBO`, W - 110, 30, COLORS[combo % 5], 22);
  if (hit() && !grab) text(`Miyuki · Lv ${1 + Math.floor(save.love/10)} · ${save.taps} taps`, clamp(me.x, 130, W - 130), Math.max(16, ground() - me.y - 210), '#fff');
  requestAnimationFrame(frame);
}
emit('❄', '#bfe6ff');
requestAnimationFrame(frame);
