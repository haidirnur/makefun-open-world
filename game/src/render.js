// LENTERA — renderer. Pre-renders the archipelago terrain once, then draws the
// living world each frame: water, shores, forests, villages, landmarks, the
// keeper, her sailboat, quest beacons, HUD, minimap and the parchment map.
import {
  WORLD, LANDMARKS, QUESTS, ROUTE, DOCKS, SHARDS, VILLAGERS, TREES, ROCKS,
  FLOWERS, HOUSES, BUOYS, SHEEP, BRIDGE, terrainHeight, fbm, mulberry,
} from './world.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function mixColor(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// Colour ramp by height: shallow lagoon -> sand -> meadow -> forest -> rock -> peak.
const RAMP = [
  [-0.16, [64, 170, 178]], [-0.05, [110, 205, 190]], [0.0, [238, 220, 168]],
  [0.05, [240, 222, 160]], [0.1, [168, 205, 120]], [0.28, [116, 182, 96]],
  [0.45, [78, 150, 84]], [0.62, [66, 124, 78]], [0.78, [128, 122, 104]],
  [0.95, [150, 140, 128]], [1.12, [232, 228, 220]],
];
function rampColor(h, moist) {
  for (let i = 1; i < RAMP.length; i++) {
    if (h <= RAMP[i][0]) {
      const [h0, c0] = RAMP[i - 1], [h1, c1] = RAMP[i];
      let c = mixColor(c0, c1, clamp((h - h0) / (h1 - h0), 0, 1));
      if (h > 0.08 && h < 0.7) { // meadow variation: dry gold <-> deep green
        c = mixColor(c, moist > 0.5 ? [52, 128, 70] : [178, 190, 96], Math.abs(moist - 0.5) * 0.55);
      }
      return c;
    }
  }
  return RAMP[RAMP.length - 1][1];
}

// Height grid shared by terrain + minimap pre-renders.
const GRID_STEP = 10;
const GW = Math.floor(WORLD.w / GRID_STEP) + 1;
const GH = Math.floor(WORLD.h / GRID_STEP) + 1;
const heightGrid = new Float32Array(GW * GH);
for (let j = 0; j < GH; j++) {
  for (let i = 0; i < GW; i++) heightGrid[j * GW + i] = terrainHeight(i * GRID_STEP, j * GRID_STEP);
}
function gridHeight(x, y) {
  const gx = clamp(x / GRID_STEP, 0, GW - 1.001), gy = clamp(y / GRID_STEP, 0, GH - 1.001);
  const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
  const a = heightGrid[j * GW + i], b = heightGrid[j * GW + i + 1];
  const c = heightGrid[(j + 1) * GW + i], d = heightGrid[(j + 1) * GW + i + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function buildTerrainCanvas() {
  const scale = 0.5;
  const cv = document.createElement('canvas');
  cv.width = WORLD.w * scale; cv.height = WORLD.h * scale;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(cv.width, cv.height);
  const data = img.data;
  for (let py = 0; py < cv.height; py++) {
    const wy = py / scale;
    for (let px = 0; px < cv.width; px++) {
      const wx = px / scale;
      const h = gridHeight(wx, wy);
      const o = (py * cv.width + px) * 4;
      if (h < -0.17) { data[o + 3] = 0; continue; } // deep water: animated layer shows through
      const moist = fbm(wx / 420 + 90, wy / 420 + 90);
      let c = rampColor(h, moist);
      // soft hill shading from the east-west slope
      const slope = gridHeight(wx + 14, wy) - h;
      const shade = clamp(1 - slope * 2.6, 0.78, 1.16);
      // speckled texture so meadows and sand never look flat
      const speck = 0.94 + fbm(wx / 26, wy / 26) * 0.12;
      c = [c[0] * shade * speck, c[1] * shade * speck, c[2] * shade * speck];
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2];
      data[o + 3] = h < -0.05 ? 235 : 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Dirt paths along the land stretches of the golden route.
  ctx.fillStyle = 'rgba(214,182,128,0.85)';
  for (let s = 0; s < ROUTE.length - 1; s++) {
    const [x1, y1] = ROUTE[s], [x2, y2] = ROUTE[s + 1];
    const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 9);
    for (let i = 0; i <= steps; i++) {
      const x = lerp(x1, x2, i / steps), y = lerp(y1, y2, i / steps);
      if (gridHeight(x, y) > 0.04) {
        ctx.beginPath();
        ctx.ellipse(x * scale, y * scale, 13 * scale + 4, 9 * scale + 3, 0, 0, TAU);
        ctx.fill();
      }
    }
  }
  return cv;
}

function buildMinimapCanvas() {
  const cv = document.createElement('canvas');
  cv.width = 360; cv.height = 260;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(360, 260);
  for (let py = 0; py < 260; py++) {
    for (let px = 0; px < 360; px++) {
      const h = gridHeight(px * 10, py * 10);
      const o = (py * 360 + px) * 4;
      const c = h < 0 ? mixColor([24, 92, 122], [46, 140, 160], clamp((h + 0.45) / 0.45, 0, 1))
        : rampColor(h, 0.55);
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// Animated water sparkles + drifting cloud shadows, seeded once.
const sparkles = [];
{
  const rnd = mulberry(998877);
  for (let i = 0; i < 520; i++) {
    const x = rnd() * WORLD.w, y = rnd() * WORLD.h;
    if (terrainHeight(x, y) < -0.04) sparkles.push({ x, y, p: rnd() * TAU, s: 0.6 + rnd() });
  }
}
const clouds = [];
{
  const rnd = mulberry(445566);
  for (let i = 0; i < 26; i++) clouds.push({ x: rnd() * WORLD.w, y: rnd() * WORLD.h, r: 180 + rnd() * 320, v: 4 + rnd() * 7 });
}
const fireflies = [];
{
  const rnd = mulberry(112233);
  for (let i = 0; i < 90; i++) fireflies.push({ x: rnd() * WORLD.w, y: rnd() * WORLD.h, p: rnd() * TAU });
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const terrain = buildTerrainCanvas();
  const minimapBase = buildMinimapCanvas();
  let W = 1280, H = 720;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- small drawing helpers ----------------------------------------------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(x, y, w, h, alpha = 0.78) {
    roundRect(x, y, w, h, 14);
    ctx.fillStyle = `rgba(16,26,38,${alpha})`; ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function text(str, x, y, size, color, align = 'left', weight = '600', font = 'system-ui, sans-serif') {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  function wrap(str, x, y, maxW, size, color, lineH = size * 1.35, align = 'left') {
    ctx.font = `500 ${size}px system-ui, sans-serif`;
    const words = str.split(' ');
    let line = '', yy = y;
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word;
      if (ctx.measureText(trial).width > maxW && line) {
        text(line, x, yy, size, color, align, '500'); yy += lineH; line = word;
      } else line = trial;
    }
    if (line) text(line, x, yy, size, color, align, '500');
    return yy + lineH;
  }
  function shadow(x, y, rx, ry, a = 0.28) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fillStyle = `rgba(10,30,25,${a})`; ctx.fill();
  }

  // ---- world pieces ---------------------------------------------------------
  function drawTree(t, time) {
    const sway = Math.sin(time * 0.9 + t.phase) * 1.6;
    shadow(t.x + 7, t.y + 4, 20 * t.s, 7 * t.s, 0.22);
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5 * t.s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + sway * 0.4, t.y - 20 * t.s); ctx.stroke();
    if (t.kind === 'pine') {
      const greens = ['#2e6b4f', '#357a57', '#3f8a5f'];
      for (let i = 0; i < 3; i++) {
        const wdt = (30 - i * 7) * t.s, top = t.y - (34 + i * 17) * t.s;
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.moveTo(t.x + sway - wdt / 2, top + 24 * t.s);
        ctx.lineTo(t.x + sway, top);
        ctx.lineTo(t.x + sway + wdt / 2, top + 24 * t.s);
        ctx.closePath(); ctx.fill();
      }
    } else if (t.kind === 'palm') {
      ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 4.5 * t.s;
      ctx.beginPath(); ctx.moveTo(t.x, t.y);
      ctx.quadraticCurveTo(t.x + 8 * t.s, t.y - 26 * t.s, t.x + 16 * t.s + sway, t.y - 42 * t.s); ctx.stroke();
      const cx = t.x + 16 * t.s + sway, cy = t.y - 42 * t.s;
      ctx.strokeStyle = '#3d9b63'; ctx.lineWidth = 4 * t.s;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + t.phase;
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(cx + Math.cos(a) * 22 * t.s, cy + Math.sin(a) * 10 * t.s - 9 * t.s,
          cx + Math.cos(a) * 34 * t.s, cy + Math.sin(a) * 16 * t.s + 7 * t.s);
        ctx.stroke();
      }
      ctx.fillStyle = '#c98a2d';
      ctx.beginPath(); ctx.arc(cx - 4, cy + 5, 4 * t.s, 0, TAU); ctx.arc(cx + 5, cy + 6, 4 * t.s, 0, TAU); ctx.fill();
    } else {
      const base = mixColor([58, 142, 74], [120, 176, 72], t.hue);
      const blobs = [[0, -38, 24], [-17, -27, 17], [17, -27, 18], [0, -24, 19]];
      for (const [dx, dy, r] of blobs) {
        ctx.fillStyle = css(mixColor(base, [30, 90, 50], 0.25));
        ctx.beginPath(); ctx.arc(t.x + dx * t.s + sway, t.y + dy * t.s + 3, r * t.s, 0, TAU); ctx.fill();
      }
      for (const [dx, dy, r] of blobs) {
        ctx.fillStyle = css(base);
        ctx.beginPath(); ctx.arc(t.x + dx * t.s + sway, t.y + dy * t.s, r * t.s, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,235,170,0.35)';
      ctx.beginPath(); ctx.arc(t.x - 8 * t.s + sway, t.y - 46 * t.s, 10 * t.s, 0, TAU); ctx.fill();
      if (t.hue > 0.72) { // fruit tree
        ctx.fillStyle = '#e4572e';
        for (let i = 0; i < 6; i++) {
          const a = t.phase + i * 1.05;
          ctx.beginPath();
          ctx.arc(t.x + Math.cos(a) * 17 * t.s + sway, t.y - 32 * t.s + Math.sin(a) * 12 * t.s, 3.2 * t.s, 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  function drawHouse(hs, dusk) {
    const { x, y, style } = hs;
    shadow(x + 8, y + 16, 44, 13, 0.25);
    if (style === 3) { // market stall with striped awning
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(x - 34, y - 6, 68, 24);
      ctx.fillStyle = '#a9713f'; ctx.fillRect(x - 34, y - 6, 68, 6);
      const cols = ['#e4572e', '#f4f1de', '#2a9d8f', '#f4f1de'];
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = cols[(i + hs.seed) % 4];
        ctx.beginPath();
        ctx.moveTo(x - 42 + i * 10.5, y - 34); ctx.lineTo(x - 31.5 + i * 10.5, y - 34);
        ctx.lineTo(x - 28 + i * 10.5, y - 8); ctx.lineTo(x - 45 + i * 10.5, y - 8);
        ctx.closePath(); ctx.fill();
      }
      const goods = ['#ffd166', '#ef6f9c', '#7bc950', '#e4572e'];
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = goods[(i + hs.seed) % 4];
        ctx.beginPath(); ctx.arc(x - 26 + (i % 5) * 13, y + 4 + Math.floor(i / 5) * 9, 5, 0, TAU); ctx.fill();
      }
      return;
    }
    const walls = ['#f2e3c6', '#e8d8b8', '#dfe8dd'][style];
    const roofs = ['#b8573f', '#3f7d8c', '#7d5ba6'][style];
    ctx.fillStyle = walls; ctx.fillRect(x - 34, y - 26, 68, 44);
    ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(x - 34, y + 8, 68, 10);
    ctx.fillStyle = roofs;
    ctx.beginPath();
    ctx.moveTo(x - 44, y - 24); ctx.lineTo(x, y - 58); ctx.lineTo(x + 44, y - 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.moveTo(x, y - 58); ctx.lineTo(x + 44, y - 24); ctx.lineTo(x + 8, y - 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x - 8, y - 8, 16, 26); // door
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x + 4, y + 5, 2.2, 0, TAU); ctx.fill();
    const winGlow = dusk > 0.45 ? '#ffd98a' : '#9fc6d8';
    ctx.fillStyle = winGlow;
    ctx.fillRect(x - 28, y - 16, 13, 13); ctx.fillRect(x + 15, y - 16, 13, 13);
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 2;
    ctx.strokeRect(x - 28, y - 16, 13, 13); ctx.strokeRect(x + 15, y - 16, 13, 13);
    ctx.fillStyle = '#8a8d91'; ctx.fillRect(x + 18, y - 52, 10, 20); // chimney
  }

  function drawLandmark(lm, time, dusk, lit) {
    const { x, y } = lm;
    if (lm.kind === 'windmill') {
      shadow(x + 10, y + 34, 52, 15);
      ctx.fillStyle = '#e8dcc0';
      ctx.beginPath(); ctx.moveTo(x - 30, y + 36); ctx.lineTo(x - 17, y - 74);
      ctx.lineTo(x + 17, y - 74); ctx.lineTo(x + 30, y + 36); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      ctx.beginPath(); ctx.moveTo(x + 4, y - 74); ctx.lineTo(x + 17, y - 74);
      ctx.lineTo(x + 30, y + 36); ctx.lineTo(x + 8, y + 36); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b8573f';
      ctx.beginPath(); ctx.moveTo(x - 24, y - 72); ctx.lineTo(x, y - 104); ctx.lineTo(x + 24, y - 72); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x - 9, y + 6, 18, 30);
      ctx.fillStyle = dusk > 0.45 ? '#ffd98a' : '#9fc6d8'; ctx.fillRect(x - 7, y - 46, 14, 16);
      const rot = time * 0.55;
      for (let i = 0; i < 4; i++) {
        const a = rot + (i * Math.PI) / 2;
        ctx.save(); ctx.translate(x, y - 66); ctx.rotate(a);
        ctx.fillStyle = '#f4ead2';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, -14); ctx.lineTo(11, -78); ctx.lineTo(1, -78); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#6b4a2f'; ctx.beginPath(); ctx.arc(x, y - 66, 7, 0, TAU); ctx.fill();
    } else if (lm.kind === 'observatory') {
      shadow(x + 10, y + 30, 56, 15);
      ctx.fillStyle = '#cfd6e4'; ctx.fillRect(x - 38, y - 34, 76, 66);
      ctx.fillStyle = '#aeb9cf'; ctx.fillRect(x + 12, y - 34, 26, 66);
      ctx.fillStyle = '#5b6fb8';
      ctx.beginPath(); ctx.arc(x, y - 34, 42, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(x - 14, y - 52, 16, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(x + 6, y - 62); ctx.rotate(-0.62);
      ctx.fillStyle = '#d9a441'; ctx.fillRect(0, -7, 74, 14);
      ctx.fillStyle = '#8a5a1d'; ctx.fillRect(62, -9, 12, 18);
      ctx.restore();
      ctx.fillStyle = '#43507a'; ctx.fillRect(x - 10, y - 2, 20, 34);
      ctx.fillStyle = '#ffd98a';
      for (const dx of [-26, 22]) { ctx.beginPath(); ctx.arc(x + dx, y - 14, 6, 0, TAU); ctx.fill(); }
    } else if (lm.kind === 'temple') {
      shadow(x + 12, y + 40, 92, 18);
      for (let i = 0; i < 3; i++) { // stepped stone platform
        ctx.fillStyle = ['#9db3ad', '#aebfb8', '#bfcec6'][i];
        const wdt = 190 - i * 34;
        ctx.fillRect(x - wdt / 2, y + 22 - i * 13, wdt, 15);
      }
      for (const dx of [-64, -32, 0, 32, 64]) { // columns
        ctx.fillStyle = '#e6e2d2'; ctx.fillRect(x + dx - 7, y - 66, 14, 82);
        ctx.fillStyle = 'rgba(0,0,0,0.1)'; ctx.fillRect(x + dx + 2, y - 66, 5, 82);
        ctx.fillStyle = '#2a9d8f'; ctx.fillRect(x + dx - 9, y - 74, 18, 9);
      }
      ctx.fillStyle = '#1f7a6d'; // sweeping roof
      ctx.beginPath();
      ctx.moveTo(x - 104, y - 70); ctx.quadraticCurveTo(x, y - 118, x + 104, y - 70);
      ctx.quadraticCurveTo(x, y - 88, x - 104, y - 70); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 104, 8, 0, TAU); ctx.fill();
      // hanging lanterns
      for (const dx of [-80, -40, 40, 80]) {
        const sway = Math.sin(time * 1.4 + dx) * 3;
        ctx.strokeStyle = 'rgba(60,40,20,0.7)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x + dx, y - 76); ctx.lineTo(x + dx + sway, y - 56); ctx.stroke();
        ctx.fillStyle = lit ? '#ffb703' : '#c9b48a';
        ctx.beginPath(); ctx.ellipse(x + dx + sway, y - 48, 7, 9, 0, 0, TAU); ctx.fill();
      }
    } else if (lm.kind === 'crystal') {
      shadow(x, y + 26, 84, 16, 0.2);
      const shards = [[-52, 0, 62, '#7dd7e8'], [-24, 6, 96, '#a78bfa'], [6, 2, 124, '#67e8f9'],
        [38, 8, 80, '#c4b5fd'], [64, 12, 52, '#7dd7e8'], [-2, 16, 58, '#e0aaff']];
      for (const [dx, dy, hgt, col] of shards) {
        const pulse = 0.85 + Math.sin(time * 2 + dx) * 0.15;
        ctx.fillStyle = col; ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(x + dx - 15, y + 24 + dy); ctx.lineTo(x + dx - 4, y + 24 + dy - hgt * pulse);
        ctx.lineTo(x + dx + 12, y + 24 + dy - hgt * 0.62); ctx.lineTo(x + dx + 16, y + 24 + dy);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.moveTo(x + dx - 4, y + 24 + dy - hgt * pulse); ctx.lineTo(x + dx + 3, y + 24 + dy - hgt * 0.4);
        ctx.lineTo(x + dx - 6, y + 24 + dy - hgt * 0.35); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (lm.kind === 'lighthouse') {
      shadow(x + 10, y + 36, 44, 13);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#f4f1de' : '#d64541';
        const wTop = 21 - i * 1.6, wBot = 23 - i * 1.6, yy = y + 36 - i * 27;
        ctx.beginPath();
        ctx.moveTo(x - wBot, yy); ctx.lineTo(x - wTop, yy - 27);
        ctx.lineTo(x + wTop, yy - 27); ctx.lineTo(x + wBot, yy); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#37474f'; ctx.fillRect(x - 17, y - 112, 34, 14);
      const beam = 0.25 + dusk * 0.75;
      ctx.save(); ctx.translate(x, y - 118); ctx.rotate(Math.sin(time * 0.45) * 0.5 - 0.15);
      const grad = ctx.createLinearGradient(0, 0, 330, 0);
      grad.addColorStop(0, `rgba(255,236,170,${0.5 * beam})`);
      grad.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(330, -42); ctx.lineTo(330, 42); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(x, y - 118, 11, 0, TAU); ctx.fill();
      ctx.fillStyle = '#37474f';
      ctx.beginPath(); ctx.moveTo(x - 19, y - 126); ctx.lineTo(x, y - 148); ctx.lineTo(x + 19, y - 126); ctx.closePath(); ctx.fill();
    } else if (lm.kind === 'great') {
      shadow(x + 14, y + 52, 96, 20);
      ctx.fillStyle = '#8d8577'; // stone terrace + pillars
      ctx.fillRect(x - 92, y + 34, 184, 20);
      for (const dx of [-78, 78]) {
        ctx.fillStyle = '#a39a88'; ctx.fillRect(x + dx - 11, y - 88, 22, 126);
        ctx.fillStyle = '#c9bfa8'; ctx.fillRect(x + dx - 15, y - 98, 30, 12);
      }
      ctx.strokeStyle = '#5d5344'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x - 78, y - 92);
      ctx.quadraticCurveTo(x, y - 66, x + 78, y - 92); ctx.stroke();
      // the great paper lantern itself
      const glow = lit ? 1 : 0.25 + Math.sin(time * 1.6) * 0.06;
      const lg = ctx.createRadialGradient(x, y - 26, 8, x, y - 26, 150);
      lg.addColorStop(0, `rgba(255,190,80,${0.55 * glow})`);
      lg.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x, y - 26, 150, 0, TAU); ctx.fill();
      ctx.fillStyle = lit ? '#ffb703' : '#d8c9a3';
      ctx.beginPath(); ctx.ellipse(x, y - 26, 56, 66, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(146,90,20,0.65)'; ctx.lineWidth = 2.4;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath(); ctx.ellipse(x, y - 26, Math.abs(i) * 15 + 4, 66, 0, 0, TAU); ctx.stroke();
      }
      ctx.fillStyle = '#8a5a1d'; ctx.fillRect(x - 20, y - 98, 40, 10); ctx.fillRect(x - 20, y + 38, 40, 10);
      ctx.fillStyle = '#b8573f'; // tassel
      ctx.fillRect(x - 3, y + 48, 6, 26);
      text('★', x, y - 26, 34, 'rgba(122,62,10,0.8)', 'center', '700', 'Georgia, serif');
    } else if (lm.kind === 'harbor') {
      // crates, barrels, a crane and moored rowboats dress the harbor
      for (const [dx, dy] of [[-70, 30], [-44, 38], [58, 34], [84, 26]]) {
        ctx.fillStyle = '#a9713f'; ctx.fillRect(x + dx - 13, y + dy - 13, 26, 26);
        ctx.strokeStyle = '#7c4f27'; ctx.lineWidth = 2; ctx.strokeRect(x + dx - 13, y + dy - 13, 26, 26);
        ctx.beginPath(); ctx.moveTo(x + dx - 13, y + dy - 13); ctx.lineTo(x + dx + 13, y + dy + 13); ctx.stroke();
      }
      for (const [dx, dy] of [[-92, 44], [104, 42], [30, 48]]) {
        ctx.fillStyle = '#7c4f27';
        ctx.beginPath(); ctx.ellipse(x + dx, y + dy, 11, 14, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#4e3013'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x + dx, y + dy - 5, 11, 4, 0, 0, Math.PI); ctx.stroke();
      }
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + 96, y + 30); ctx.lineTo(x + 96, y - 84); ctx.lineTo(x + 168, y - 60); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 160, y - 62); ctx.lineTo(x + 160, y - 22); ctx.stroke();
      ctx.fillStyle = '#a9713f'; ctx.fillRect(x + 146, y - 22, 28, 24);
    } else if (lm.kind === 'village') {
      // village well + bunting between two poles
      shadow(x, y + 16, 34, 10);
      ctx.fillStyle = '#9a958a'; ctx.beginPath(); ctx.ellipse(x, y + 8, 26, 15, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2e6f8e'; ctx.beginPath(); ctx.ellipse(x, y + 5, 19, 10, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x - 24, y + 10); ctx.lineTo(x - 24, y - 40);
      ctx.moveTo(x + 24, y + 10); ctx.lineTo(x + 24, y - 40); ctx.stroke();
      ctx.fillStyle = '#b8573f';
      ctx.beginPath(); ctx.moveTo(x - 34, y - 38); ctx.lineTo(x, y - 62); ctx.lineTo(x + 34, y - 38); ctx.closePath(); ctx.fill();
      const cols = ['#e4572e', '#ffd166', '#2a9d8f', '#ef6f9c', '#7d5ba6'];
      for (const dir of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const t = i / 6;
          const bx = x + dir * (30 + t * 120);
          const by = y - 44 + Math.sin(t * Math.PI) * 16 + t * 6;
          ctx.fillStyle = cols[i % 5];
          ctx.beginPath(); ctx.moveTo(bx - 7, by); ctx.lineTo(bx + 7, by); ctx.lineTo(bx, by + 13); ctx.closePath(); ctx.fill();
        }
      }
    } else if (lm.kind === 'market') {
      // central market fountain of light: pole lanterns + rug
      ctx.fillStyle = 'rgba(184,87,63,0.5)';
      ctx.beginPath(); ctx.ellipse(x, y + 22, 96, 34, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y + 22, 82, 27, 0, 0, TAU); ctx.stroke();
      for (const dx of [-88, 88]) {
        ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x + dx, y + 26); ctx.lineTo(x + dx, y - 66); ctx.stroke();
        ctx.fillStyle = '#ffb703';
        ctx.beginPath(); ctx.ellipse(x + dx, y - 74, 10, 13, 0, 0, TAU); ctx.fill();
      }
    }
  }

  function drawShrine(q, lit, active, time) {
    const { x, y } = q;
    shadow(x, y + 12, 30, 9);
    ctx.fillStyle = '#8d8577'; ctx.fillRect(x - 20, y + 2, 40, 12);
    ctx.fillStyle = '#a39a88'; ctx.fillRect(x - 13, y - 26, 26, 30);
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath(); ctx.moveTo(x - 24, y - 24); ctx.lineTo(x, y - 44); ctx.lineTo(x + 24, y - 24); ctx.closePath(); ctx.fill();
    if (lit || active) {
      const glow = lit ? 0.85 : 0.4 + Math.sin(time * 3) * 0.15;
      const g = ctx.createRadialGradient(x, y - 12, 4, x, y - 12, 74);
      g.addColorStop(0, `rgba(255,200,90,${0.6 * glow})`); g.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 12, 74, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = lit ? '#ffcf5c' : '#5d5344';
    ctx.beginPath(); ctx.ellipse(x, y - 12, 9, 12, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#4e4234'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y - 12, 9, 12, 0, 0, TAU); ctx.stroke();
    if (active) { // beacon pillar so the objective reads across the water
      const grad = ctx.createLinearGradient(0, y - 340, 0, y);
      grad.addColorStop(0, 'rgba(255,209,102,0)');
      grad.addColorStop(1, 'rgba(255,209,102,0.4)');
      ctx.fillStyle = grad; ctx.fillRect(x - 13, y - 340, 26, 340);
      const bob = Math.sin(time * 2.4) * 6;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.moveTo(x, y - 84 + bob); ctx.lineTo(x - 13, y - 108 + bob);
      ctx.lineTo(x + 13, y - 108 + bob); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y + 14, 44 + Math.sin(time * 2.4) * 5, 14, 0, 0, TAU); ctx.stroke();
    }
  }

  function drawKeeper(p, time, dusk, scale = 1) {
    const bob = p.moving ? Math.abs(Math.sin(p.walk * 9)) * 3.4 : Math.sin(time * 1.8) * 0.8;
    const flip = Math.cos(p.dir) < 0 ? -1 : 1;
    shadow(p.x, p.y + 4, 17, 6, 0.32);
    ctx.save(); ctx.translate(p.x, p.y - bob); ctx.scale(flip * scale, scale);
    // legs
    ctx.strokeStyle = '#37474f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    const stride = p.moving ? Math.sin(p.walk * 9) * 9 : 0;
    ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(-3 + stride, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(4 - stride, 0); ctx.stroke();
    // teal cloak
    ctx.fillStyle = '#1f7a6d';
    ctx.beginPath();
    ctx.moveTo(-13, 2); ctx.quadraticCurveTo(-16, -30, -6, -42);
    ctx.quadraticCurveTo(4, -48, 11, -40); ctx.quadraticCurveTo(16, -22, 12, 2);
    ctx.quadraticCurveTo(0, 7, -13, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(-6, -42); ctx.quadraticCurveTo(2, -46, 8, -40);
    ctx.quadraticCurveTo(2, -24, -4, -6); ctx.quadraticCurveTo(-9, -24, -6, -42); ctx.fill();
    // orange scarf streaming behind
    ctx.fillStyle = '#e4572e';
    const wave = Math.sin(time * 5 + p.walk * 4) * 3;
    ctx.beginPath();
    ctx.moveTo(-4, -40); ctx.quadraticCurveTo(-24, -38 + wave, -34, -28 + wave);
    ctx.quadraticCurveTo(-20, -26, -6, -30); ctx.closePath(); ctx.fill();
    // head + hood
    ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(2, -50, 10, 0, TAU); ctx.fill();
    ctx.fillStyle = '#155e52';
    ctx.beginPath(); ctx.arc(0, -53, 12.5, Math.PI * 0.95, Math.PI * 2.05); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-12, -52); ctx.lineTo(2, -70); ctx.lineTo(13, -52);
    ctx.quadraticCurveTo(0, -60, -12, -52); ctx.fill();
    ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.arc(7, -50, 1.8, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(239,111,156,0.55)'; ctx.beginPath(); ctx.arc(9, -45, 3, 0, TAU); ctx.fill();
    // arm holding the lantern out front
    ctx.strokeStyle = '#1f7a6d'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(7, -34); ctx.quadraticCurveTo(18, -28, 22, -18); ctx.stroke();
    ctx.restore();
    // lantern (unflipped, swings with the walk)
    const lx = p.x + flip * 24 * scale, ly = p.y - 16 * scale - bob + Math.sin(time * 3.1 + p.walk * 3) * 2;
    const glowR = 68 + dusk * 82;
    const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, glowR);
    g.addColorStop(0, `rgba(255,205,100,${0.34 + dusk * 0.24})`);
    g.addColorStop(1, 'rgba(255,205,100,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, glowR, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5d3a17'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(p.x + flip * 20, p.y - 22 - bob); ctx.lineTo(lx, ly - 12); ctx.stroke();
    ctx.fillStyle = '#ffcf5c';
    ctx.beginPath(); ctx.ellipse(lx, ly, 8, 11, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(lx, ly, 8, 11, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lx - 8, ly); ctx.lineTo(lx + 8, ly); ctx.stroke();
    ctx.fillStyle = '#8a5a1d'; ctx.fillRect(lx - 5, ly - 15, 10, 4);
  }

  function drawBoat(b, time, aboard) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle);
    // wake
    if (b.speed > 12) {
      for (let i = 0; i < 4; i++) {
        const wx = -52 - i * (16 + Math.abs(b.speed) * 0.09);
        ctx.fillStyle = `rgba(255,255,255,${0.34 - i * 0.075})`;
        ctx.beginPath();
        ctx.ellipse(wx, 0, 17 + i * 7, 6 + i * 3.4, 0, 0, TAU);
        ctx.fill();
      }
    }
    shadow(4, 8, 52, 15, 0.2);
    // hull
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath();
    ctx.moveTo(-46, -15); ctx.quadraticCurveTo(30, -21, 58, 0);
    ctx.quadraticCurveTo(30, 21, -46, 15); ctx.quadraticCurveTo(-56, 0, -46, -15);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a9713f';
    ctx.beginPath();
    ctx.moveTo(-40, -11); ctx.quadraticCurveTo(28, -16, 50, 0);
    ctx.quadraticCurveTo(28, 16, -40, 11); ctx.quadraticCurveTo(-48, 0, -40, -11);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,25,0.6)'; ctx.lineWidth = 2;
    for (const off of [-6, 0, 6]) {
      ctx.beginPath(); ctx.moveTo(-42, off); ctx.quadraticCurveTo(10, off * 1.5, 48, 0); ctx.stroke();
    }
    ctx.restore();
    // Mast and sail stay upright (like the keeper) while the hull turns.
    const billow = 12 + Math.sin(time * 2.2) * 3 + Math.abs(b.speed) * 0.04;
    const lean = Math.cos(b.angle) >= 0 ? 1 : -1;
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.x + 2, b.y - 2); ctx.lineTo(b.x + 2, b.y - 104); ctx.stroke();
    ctx.fillStyle = '#f7efdb';
    ctx.beginPath();
    ctx.moveTo(b.x + 4, b.y - 102);
    ctx.quadraticCurveTo(b.x + 4 + lean * (billow + 62), b.y - 56, b.x + 4 + lean * 54, b.y - 16);
    ctx.lineTo(b.x + 4, b.y - 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(146,90,20,0.45)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(b.x + 4, b.y - 102);
    ctx.quadraticCurveTo(b.x + 4 + lean * (billow + 44), b.y - 82, b.x + 4 + lean * 34, b.y - 66);
    ctx.lineTo(b.x + 4, b.y - 66); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(b.x + 4, b.y - 44);
    ctx.quadraticCurveTo(b.x + 4 + lean * (billow + 52), b.y - 32, b.x + 4 + lean * 54, b.y - 16);
    ctx.lineTo(b.x + 4, b.y - 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(b.x + 4 + lean * (billow * 0.55 + 20), b.y - 56, 7, 9.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(b.x + 4 + lean * (billow * 0.55 + 20), b.y - 56, 7, 9.5, 0, 0, TAU); ctx.stroke();
    // pennant at the masthead
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath();
    ctx.moveTo(b.x + 2, b.y - 104); ctx.lineTo(b.x + 2 + lean * 26, b.y - 97 + Math.sin(time * 6) * 2);
    ctx.lineTo(b.x + 2, b.y - 90); ctx.closePath(); ctx.fill();
    if (!aboard) {
      ctx.strokeStyle = 'rgba(255,209,102,0.75)'; ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 7]); ctx.lineDashOffset = -time * 22;
      ctx.beginPath(); ctx.ellipse(b.x, b.y, 66, 30, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawVillager(v, time) {
    const x = v.x + Math.sin(time * 0.22 + v.phase) * 26;
    const y = v.y + Math.cos(time * 0.17 + v.phase) * 14;
    shadow(x, y + 3, 14, 5, 0.3);
    ctx.fillStyle = v.color;
    ctx.beginPath();
    ctx.moveTo(x - 11, y + 2); ctx.quadraticCurveTo(x - 12, y - 26, x, y - 34);
    ctx.quadraticCurveTo(x + 12, y - 26, x + 11, y + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(x, y - 42, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4e342e';
    ctx.beginPath(); ctx.arc(x, y - 46, 9.5, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#263238';
    ctx.beginPath(); ctx.arc(x - 3, y - 42, 1.5, 0, TAU); ctx.arc(x + 3, y - 42, 1.5, 0, TAU); ctx.fill();
    text(v.name, x, y - 62, 12.5, 'rgba(255,248,225,0.95)', 'center', '700');
  }

  function drawWorld(s) {
    const { cam, time, dayT } = s;
    const dusk = clamp((dayT - 0.55) / 0.35, 0, 1); // 0 = morning, 1 = deep dusk
    // water base
    const waterTop = mixColor([38, 132, 168], [34, 74, 118], dusk);
    const waterBot = mixColor([18, 92, 132], [16, 44, 84], dusk);
    const wg = ctx.createLinearGradient(0, 0, 0, H);
    wg.addColorStop(0, css(waterTop)); wg.addColorStop(1, css(waterBot));
    ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    const view = {
      x0: cam.x - W / 2 / cam.zoom - 160, x1: cam.x + W / 2 / cam.zoom + 160,
      y0: cam.y - H / 2 / cam.zoom - 200, y1: cam.y + H / 2 / cam.zoom + 160,
    };
    const inView = (x, y, m = 0) => x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;

    // water sparkles + wavelets
    ctx.strokeStyle = `rgba(255,255,255,${0.34 - dusk * 0.1})`; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (const sp of sparkles) {
      if (!inView(sp.x, sp.y)) continue;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.3 + sp.p));
      ctx.globalAlpha = a;
      const len = 13 * sp.s;
      ctx.beginPath();
      ctx.moveTo(sp.x - len / 2, sp.y);
      ctx.quadraticCurveTo(sp.x, sp.y - 3.4, sp.x + len / 2, sp.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.drawImage(terrain, 0, 0, WORLD.w, WORLD.h);

    // golden route: dashed line across land and sea alike
    ctx.strokeStyle = 'rgba(255,190,64,0.92)'; ctx.lineWidth = 4.4;
    ctx.setLineDash([13, 10]); ctx.lineDashOffset = -time * 26;
    ctx.beginPath();
    ROUTE.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd166';
    for (const [x, y] of ROUTE) { ctx.beginPath(); ctx.arc(x, y, 4.6, 0, TAU); ctx.fill(); }

    // bridge deck + rails
    {
      const { x1, y1, x2, y2 } = BRIDGE;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const len = Math.hypot(x2 - x1, y2 - y1);
      ctx.save(); ctx.translate(x1, y1); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(20,50,60,0.35)'; ctx.fillRect(0, -14, len, 34);
      ctx.fillStyle = '#a9713f'; ctx.fillRect(0, -19, len, 38);
      ctx.strokeStyle = 'rgba(90,55,25,0.55)'; ctx.lineWidth = 2;
      for (let x = 6; x < len; x += 17) { ctx.beginPath(); ctx.moveTo(x, -19); ctx.lineTo(x, 19); ctx.stroke(); }
      ctx.fillStyle = '#7c4f27'; ctx.fillRect(0, -24, len, 6); ctx.fillRect(0, 18, len, 6);
      for (let x = 10; x < len; x += 42) {
        ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x, -27, 6, 12); ctx.fillRect(x, 15, 6, 12);
      }
      ctx.restore();
    }
    // docks: plank piers reaching into the water
    for (const d of DOCKS) {
      if (!inView(d.x, d.y, 120)) continue;
      ctx.save(); ctx.translate(d.x, d.y);
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(-42, -13, 84, 26);
      ctx.strokeStyle = 'rgba(90,55,25,0.6)'; ctx.lineWidth = 2;
      for (let x = -36; x < 42; x += 13) { ctx.beginPath(); ctx.moveTo(x, -13); ctx.lineTo(x, 13); ctx.stroke(); }
      ctx.fillStyle = '#6b4a2f';
      for (const [px, py] of [[-38, -16], [34, -16], [-38, 10], [34, 10]]) ctx.fillRect(px, py, 7, 7);
      ctx.fillStyle = '#ffcf5c'; ctx.beginPath(); ctx.ellipse(40, -20, 5.5, 7.5, 0, 0, TAU); ctx.fill();
      ctx.restore();
      text(d.name, d.x, d.y + 30, 12, 'rgba(255,248,225,0.85)', 'center', '600');
    }
    // buoys bobbing along the sailing route
    for (const [x, y] of BUOYS) {
      if (!inView(x, y)) continue;
      const bob = Math.sin(time * 1.8 + x * 0.01) * 3;
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(x, y + 6, 17, 6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d64541';
      ctx.beginPath(); ctx.moveTo(x - 9, y + 4 + bob); ctx.lineTo(x, y - 20 + bob); ctx.lineTo(x + 9, y + 4 + bob); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 22 + bob, 4.4, 0, TAU); ctx.fill();
    }
    // flowers + rocks on the ground layer
    for (const f of FLOWERS) {
      if (!inView(f.x, f.y)) continue;
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.arc(f.x, f.y, 3.1 * f.s, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(f.x, f.y, 1.3 * f.s, 0, TAU); ctx.fill();
    }

    // ---- y-sorted entities -------------------------------------------------
    const ents = [];
    for (const t of TREES) if (inView(t.x, t.y, 90)) ents.push({ y: t.y, draw: () => drawTree(t, time) });
    for (const r of ROCKS) if (inView(r.x, r.y, 60)) ents.push({
      y: r.y + 6,
      draw: () => {
        ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.rot); ctx.scale(r.s, r.s);
        ctx.fillStyle = r.inWater ? '#7d8b8f' : '#96907f';
        ctx.beginPath();
        ctx.moveTo(-16, 8); ctx.lineTo(-9, -10); ctx.lineTo(4, -15); ctx.lineTo(16, -4); ctx.lineTo(14, 9);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath(); ctx.moveTo(-9, -10); ctx.lineTo(4, -15); ctx.lineTo(8, -3); ctx.lineTo(-4, -1); ctx.closePath(); ctx.fill();
        ctx.restore();
      },
    });
    for (const hs of HOUSES) if (inView(hs.x, hs.y, 120)) ents.push({ y: hs.y + 18, draw: () => drawHouse(hs, dusk) });
    for (const lm of LANDMARKS) {
      if (!inView(lm.x, lm.y, 260)) continue;
      const lit = lm.kind === 'great' ? s.lit[4] : lm.kind === 'temple' ? s.lit[1] : true;
      ents.push({ y: lm.y + 40, draw: () => drawLandmark(lm, time, dusk, lit) });
    }
    QUESTS.forEach((q, i) => {
      if (inView(q.x, q.y, 380)) {
        ents.push({ y: q.y + 14, draw: () => drawShrine(q, s.lit[i], i === s.questIndex && !s.won, time) });
      }
    });
    SHARDS.forEach(([x, y], i) => {
      if (s.shardsTaken[i] || !inView(x, y, 80)) return;
      ents.push({
        y: y + 10,
        draw: () => {
          const bob = Math.sin(time * 2.2 + i * 1.7) * 5;
          const g = ctx.createRadialGradient(x, y - 22 + bob, 2, x, y - 22 + bob, 42);
          g.addColorStop(0, 'rgba(150,225,255,0.65)'); g.addColorStop(1, 'rgba(150,225,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 22 + bob, 42, 0, TAU); ctx.fill();
          ctx.fillStyle = '#aee9ff';
          ctx.save(); ctx.translate(x, y - 22 + bob); ctx.rotate(Math.sin(time * 1.6 + i) * 0.35);
          ctx.beginPath();
          ctx.moveTo(0, -17); ctx.lineTo(5, -5); ctx.lineTo(17, 0); ctx.lineTo(5, 5);
          ctx.lineTo(0, 17); ctx.lineTo(-5, 5); ctx.lineTo(-17, 0); ctx.lineTo(-5, -5);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, TAU); ctx.fill();
          ctx.restore();
          shadow(x, y + 8, 13, 4, 0.2);
        },
      });
    });
    for (const sh of SHEEP) if (inView(sh.x, sh.y, 60)) ents.push({
      y: sh.y + 6,
      draw: () => {
        const graze = Math.sin(time * 0.7 + sh.phase) > 0.2 ? 5 : 0;
        shadow(sh.x, sh.y + 6, 17, 5, 0.22);
        ctx.fillStyle = '#f4f1de';
        for (const [dx, dy, r] of [[-9, -8, 9], [0, -12, 11], [9, -8, 9]]) {
          ctx.beginPath(); ctx.arc(sh.x + dx, sh.y + dy, r, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = '#4e342e';
        ctx.beginPath(); ctx.ellipse(sh.x + 15, sh.y - 8 + graze, 6, 5, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sh.x - 7, sh.y); ctx.lineTo(sh.x - 7, sh.y + 7);
        ctx.moveTo(sh.x + 7, sh.y); ctx.lineTo(sh.x + 7, sh.y + 7); ctx.stroke();
      },
    });
    s.villagers.forEach((v) => {
      if (inView(v.x, v.y, 90)) ents.push({ y: v.y + 4, draw: () => drawVillager(v, time) });
    });
    ents.push({ y: s.boat.y + 16, draw: () => drawBoat(s.boat, time, s.mode === 'boat') });
    if (s.mode === 'foot') ents.push({ y: s.player.y + 6, draw: () => drawKeeper(s.player, time, dusk) });
    else ents.push({
      y: s.boat.y + 20,
      draw: () => drawKeeper({ ...s.player, x: s.boat.x - Math.cos(s.boat.angle) * 26, y: s.boat.y - Math.sin(s.boat.angle) * 18 - 2, moving: false }, time, dusk, 0.82),
    });
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) e.draw();
    // celebration / interaction particles
    for (const p of s.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;


    // landmark name plates
    for (const lm of LANDMARKS) {
      if (!inView(lm.x, lm.y, 200)) continue;
      const label = `${lm.icon} ${lm.name}`;
      ctx.font = '700 15px Georgia, serif';
      const wdt = ctx.measureText(label).width + 22;
      const ly = lm.y - (lm.kind === 'great' ? 150 : lm.kind === 'lighthouse' ? 168 : 122);
      roundRect(lm.x - wdt / 2, ly - 14, wdt, 28, 14);
      ctx.fillStyle = 'rgba(16,26,38,0.66)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
      text(label, lm.x, ly + 1, 15, '#ffe9b8', 'center', '700', 'Georgia, serif');
    }
    // custom waypoint pin
    if (s.waypoint) {
      const { x, y } = s.waypoint;
      const bob = Math.sin(time * 3) * 4;
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 44 + bob); ctx.stroke();
      ctx.fillStyle = '#e4572e';
      ctx.beginPath(); ctx.moveTo(x, y - 44 + bob); ctx.lineTo(x + 26, y - 36 + bob); ctx.lineTo(x, y - 27 + bob); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, y + 3, 16, 6, 0, 0, TAU);
      ctx.strokeStyle = 'rgba(255,209,102,0.8)'; ctx.stroke();
    }
    // cloud shadows drifting over everything
    ctx.fillStyle = 'rgba(18,42,58,0.13)';
    for (const c of clouds) {
      const cx = ((c.x + time * c.v) % (WORLD.w + 700)) - 350;
      if (!inView(cx, c.y, c.r)) continue;
      ctx.beginPath(); ctx.ellipse(cx, c.y, c.r, c.r * 0.42, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + c.r * 0.4, c.y + 20, c.r * 0.6, c.r * 0.3, 0, 0, TAU); ctx.fill();
    }
    // fireflies at dusk
    if (dusk > 0.35) {
      for (const f of fireflies) {
        if (!inView(f.x, f.y)) continue;
        const fx = f.x + Math.sin(time * 0.6 + f.p) * 30;
        const fy = f.y + Math.cos(time * 0.8 + f.p * 2) * 18;
        ctx.globalAlpha = (0.35 + 0.65 * Math.abs(Math.sin(time * 1.7 + f.p))) * dusk;
        ctx.fillStyle = '#ffe98a';
        ctx.beginPath(); ctx.arc(fx, fy, 2.6, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // warm dusk grade + vignette
    if (dusk > 0.02) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, `rgba(255,140,66,${0.16 * dusk})`);
      grad.addColorStop(0.55, `rgba(190,80,90,${0.07 * dusk})`);
      grad.addColorStop(1, `rgba(30,30,80,${0.2 * dusk})`);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    }
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,16,28,0.34)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    return dusk;
  }

  function drawMinimap(s, x, y, w, h, big = false) {
    const sx = w / WORLD.w, sy = h / WORLD.h;
    ctx.save();
    roundRect(x, y, w, h, big ? 18 : 14); ctx.clip();
    ctx.drawImage(minimapBase, x, y, w, h);
    // route
    ctx.strokeStyle = 'rgba(255,190,64,0.95)'; ctx.lineWidth = big ? 3.4 : 2.2;
    ctx.setLineDash([7, 5]); ctx.lineDashOffset = -s.time * 14;
    ctx.beginPath();
    ROUTE.forEach(([rx, ry], i) => {
      const px = x + rx * sx, py = y + ry * sy;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.setLineDash([]);
    // landmarks
    for (const lm of LANDMARKS) {
      const px = x + lm.x * sx, py = y + lm.y * sy;
      ctx.fillStyle = 'rgba(16,26,38,0.82)';
      ctx.beginPath(); ctx.arc(px, py, big ? 11 : 7.5, 0, TAU); ctx.fill();
      text(lm.icon, px, py + 0.5, big ? 12 : 9, '#ffd166', 'center', '700');
      if (big) {
        ctx.font = '700 13.5px Georgia, serif';
        const tw = ctx.measureText(lm.name).width;
        roundRect(px - tw / 2 - 6, py + 13, tw + 12, 20, 9);
        ctx.fillStyle = 'rgba(16,26,38,0.72)'; ctx.fill();
        text(lm.name, px, py + 23.5, 13.5, '#ffe9b8', 'center', '700', 'Georgia, serif');
      }
    }
    // shards remaining
    ctx.fillStyle = '#aee9ff';
    SHARDS.forEach(([shx, shy], i) => {
      if (s.shardsTaken[i]) return;
      ctx.beginPath(); ctx.arc(x + shx * sx, y + shy * sy, big ? 3.4 : 2.2, 0, TAU); ctx.fill();
    });
    // active objective pulse
    const q = QUESTS[s.questIndex];
    if (q && !s.won) {
      const px = x + q.x * sx, py = y + q.y * sy;
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(px, py, (big ? 15 : 10) + Math.sin(s.time * 3.4) * 3, 0, TAU); ctx.stroke();
      text('★', px, py - (big ? 22 : 15), big ? 19 : 14, '#ffd166', 'center', '700');
    }
    if (s.waypoint) {
      const wx = x + s.waypoint.x * sx, wy = y + s.waypoint.y * sy;
      ctx.fillStyle = '#ff8c5a';
      ctx.beginPath(); ctx.moveTo(wx, wy - 12); ctx.lineTo(wx + 11, wy - 7); ctx.lineTo(wx, wy - 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ff8c5a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(wx, wy - 12); ctx.lineTo(wx, wy + 3); ctx.stroke();
    }
    // boat + player
    { // little sailboat glyph
      const bx = x + s.boat.x * sx, by = y + s.boat.y * sy, bs = big ? 1.25 : 0.95;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(bx, by - 10 * bs); ctx.lineTo(bx + 8 * bs, by + 3 * bs); ctx.lineTo(bx, by + 3 * bs); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e4572e';
      ctx.beginPath(); ctx.moveTo(bx - 8 * bs, by + 5 * bs); ctx.lineTo(bx + 9 * bs, by + 5 * bs); ctx.lineTo(bx + 5 * bs, by + 10 * bs); ctx.lineTo(bx - 5 * bs, by + 10 * bs); ctx.closePath(); ctx.fill();
    }
    const px = x + s.player.x * sx, py = y + s.player.y * sy;
    ctx.save(); ctx.translate(px, py); ctx.rotate(s.player.dir + Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, big ? -11 : -8); ctx.lineTo(big ? 7 : 5, big ? 8 : 6);
    ctx.lineTo(0, big ? 4 : 3); ctx.lineTo(big ? -7 : -5, big ? 8 : 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b8573f'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
    ctx.restore();
    roundRect(x, y, w, h, big ? 18 : 14);
    ctx.strokeStyle = 'rgba(255,209,102,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  }

  function drawHUD(s) {
    const q = QUESTS[s.questIndex];
    // quest panel, top-left
    panel(18, 18, 372, s.won ? 104 : 138);
    text('✦ THE LANTERN ROUTE', 38, 42, 13, '#ffd166', 'left', '800');
    text(`${s.lit.filter(Boolean).length} / 5 shrines lit`, 370, 42, 13, '#bfe3dd', 'right', '700');
    if (s.won) {
      text('The Great Lantern burns again!', 38, 72, 19, '#ffffff', 'left', '800', 'Georgia, serif');
      wrap('Dawn is coming back to the archipelago. Roam freely, keeper.', 38, 98, 330, 14.5, '#d7e6ea');
    } else if (q) {
      text(q.title, 38, 72, 20, '#ffffff', 'left', '800', 'Georgia, serif');
      wrap(q.text, 38, 99, 332, 14.5, '#d7e6ea', 19);
      const dist = Math.round(Math.hypot(q.x - s.player.x, q.y - s.player.y) / 5);
      const ang = Math.atan2(q.y - s.player.y, q.x - s.player.x);
      ctx.save(); ctx.translate(352, 122); ctx.rotate(ang);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fill();
      ctx.restore();
      text(`${dist} m`, 330, 122, 14, '#ffd166', 'right', '800');
    }
    // shrine progress dots
    QUESTS.forEach((qq, i) => {
      ctx.fillStyle = s.lit[i] ? '#ffb703' : 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.arc(44 + i * 24, 140, 6.5, 0, TAU); ctx.fill();
      if (i === s.questIndex && !s.won) {
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(44 + i * 24, 140, 10, 0, TAU); ctx.stroke();
      }
    });

    // minimap, top-right
    drawMinimap(s, W - 274, 18, 256, 185);
    text('M — full map', W - 146, 222, 12.5, 'rgba(255,248,225,0.9)', 'center', '700');

    // compass strip, top-centre (hidden behind the title)
    if (s.phase !== 'title') {
    const cw = 300, cx = W / 2 - cw / 2;
    panel(cx, 18, cw, 34, 0.55);
    const heading = ((s.player.dir * 180) / Math.PI + 450) % 360;
    const points = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
    for (const [deg, label] of points) {
      let rel = ((deg - heading + 540) % 360) - 180;
      if (Math.abs(rel) > 80) continue;
      const px = W / 2 + rel * 1.7;
      text(label, px, 36, label.length === 1 ? 15 : 12, label === 'N' ? '#ffd166' : '#d7e6ea', 'center', '800');
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(W / 2, 20); ctx.lineTo(W / 2 - 6, 12); ctx.lineTo(W / 2 + 6, 12); ctx.closePath(); ctx.fill();
    }

    // bottom-left: shards + mode + clock
    panel(18, H - 76, 330, 58, 0.72);
    const shardCount = s.shardsTaken.filter(Boolean).length;
    text(`◆ Star shards  ${shardCount} / ${SHARDS.length}`, 38, H - 58, 16, '#aee9ff', 'left', '800');
    const modeLabel = s.mode === 'boat' ? 'Sailing — SHIFT for full sail' : 'On foot — SHIFT to run';
    text(modeLabel, 38, H - 34, 14, '#ffe9b8', 'left', '700');
    const mins = Math.floor(s.elapsed / 60), secs = Math.floor(s.elapsed % 60);
    text(`${mins}:${String(secs).padStart(2, '0')}`, 328, H - 58, 15, '#d7e6ea', 'right', '700');

    // bottom-right controls
    panel(W - 348, H - 76, 330, 58, 0.6);
    text('WASD move · E interact / board · B call boat', W - 183, H - 58, 13.5, '#e8f2f2', 'center', '700');
    text('M map · Click set waypoint · Wheel zoom · H help', W - 183, H - 34, 13.5, '#bcd4d8', 'center', '600');

    // interact prompt
    if (s.prompt) {
      ctx.font = '800 17px system-ui, sans-serif';
      const wdt = ctx.measureText(s.prompt).width + 44;
      panel(W / 2 - wdt / 2, H - 142, wdt, 42, 0.85);
      text(s.prompt, W / 2, H - 120, 17, '#ffe9b8', 'center', '800');
    }
    // toast
    if (s.toast && s.toastT > 0) {
      const a = clamp(s.toastT, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = '800 21px Georgia, serif';
      const wdt = ctx.measureText(s.toast).width + 56;
      panel(W / 2 - wdt / 2, 74, wdt, 48, 0.88);
      text(s.toast, W / 2, 99, 21, '#ffd166', 'center', '800', 'Georgia, serif');
      ctx.globalAlpha = 1;
    }
    // villager dialog
    if (s.dialog) {
      panel(W / 2 - 330, H - 232, 660, 76, 0.9);
      text(s.dialog.name, W / 2 - 306, H - 206, 15, '#ffd166', 'left', '800');
      wrap(`“${s.dialog.line}”`, W / 2 - 306, H - 180, 612, 16.5, '#f2f6f4', 21);
    }
  }

  function drawMapOverlay(s) {
    ctx.fillStyle = 'rgba(10,18,30,0.88)'; ctx.fillRect(0, 0, W, H);
    const mw = Math.min(W - 430, 880, (H - 150) * (WORLD.w / WORLD.h)), mh = mw * (WORLD.h / WORLD.w);
    const mx = 34, my = (H - mh) / 2;
    // parchment frame
    roundRect(mx - 16, my - 16, mw + 32, mh + 32, 22);
    ctx.fillStyle = '#e9d9ae'; ctx.fill();
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3; ctx.stroke();
    drawMinimap(s, mx, my, mw, mh, true);
    text('✦  ARCHIPELAGO OF THE DUSK LANTERNS  ✦', mx + mw / 2, my - 38, 21, '#ffe9b8', 'center', '800', 'Georgia, serif');
    // right column: quest log + legend
    const rx = mx + mw + 48, rw = W - rx - 30;
    panel(rx, my - 16, rw, mh + 32, 0.88);
    text('THE LANTERN ROUTE', rx + 24, my + 18, 16, '#ffd166', 'left', '800');
    let yy = my + 52;
    QUESTS.forEach((q, i) => {
      const done = s.lit[i], active = i === s.questIndex && !s.won;
      text(done ? '☑' : active ? '★' : '☐', rx + 26, yy, 17, done ? '#7bc950' : '#ffd166', 'left', '800');
      text(q.title, rx + 54, yy, 15.5, done ? '#9fb8ad' : '#ffffff', 'left', '700');
      yy += 24;
      yy = wrap(q.text, rx + 54, yy, rw - 76, 12.5, '#bcd4d8', 16) + 9;
    });
    yy += 6;
    text('LEGEND', rx + 24, yy, 14, '#ffd166', 'left', '800'); yy += 28;
    const legend = [
      ['- - -', '#ffbe40', 'Golden route (roads & sailing lane)'],
      ['★', '#ffd166', 'Current objective'],
      ['◆', '#aee9ff', `Star shard (${s.shardsTaken.filter(Boolean).length}/${SHARDS.length} found)`],
      ['△', '#ffffff', 'Your sailboat — B calls her to shore'],
      ['▶', '#ff8c5a', 'Your waypoint (click the map)'],
    ];
    for (const [icon, col, label] of legend) {
      text(icon, rx + 30, yy, 15, col, 'center', '800');
      text(label, rx + 56, yy, 13.5, '#e8f2f2', 'left', '600');
      yy += 26;
    }
    text('Click map: set waypoint · M / Esc: close', rx + rw / 2, my + mh - 8, 13, '#9fb8ad', 'center', '700');
    s._mapRect = { x: mx, y: my, w: mw, h: mh };
  }

  function drawTitle(s) {
    // Cover / start overlay: the living world stays visible behind it.
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(10,20,36,0.42)');
    grad.addColorStop(0.45, 'rgba(10,20,36,0)');
    grad.addColorStop(1, 'rgba(10,20,36,0.5)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    text('✦  L E N T E R A  ✦', W / 2, 92, 64, '#ffe9b8', 'center', '800', 'Georgia, serif');
    text('Archipelago of the Dusk Lanterns', W / 2, 140, 25, '#ffffff', 'center', '600', 'Georgia, serif');
    text('Cross the islands on foot and by sailboat. Light the five shrines. Bring back the dawn.',
      W / 2, 174, 17, '#ffe9b8', 'center', '600');
    if (!s.shotMode) {
      const pulse = 0.75 + Math.sin(s.time * 2.6) * 0.25;
      ctx.globalAlpha = pulse;
      panel(W / 2 - 210, H - 196, 420, 52, 0.88);
      text('Press ENTER or click to begin', W / 2, H - 169, 20, '#ffd166', 'center', '800');
      ctx.globalAlpha = 1;
    }
  }

  function drawHelp(s) {
    ctx.fillStyle = 'rgba(10,18,30,0.66)'; ctx.fillRect(0, 0, W, H);
    const wdt = 640, hgt = 470, x = W / 2 - wdt / 2, y = H / 2 - hgt / 2;
    panel(x, y, wdt, hgt, 0.94);
    text('HOW TO PLAY', W / 2, y + 44, 26, '#ffd166', 'center', '800', 'Georgia, serif');
    const rows = [
      ['W A S D / Arrows', 'Walk, or steer & sail your boat'],
      ['SHIFT', 'Run on foot · full sail at sea'],
      ['E', 'Light a shrine · board / leave boat · talk'],
      ['B', 'Call your boat to the nearest shore'],
      ['M', 'Parchment map with the golden route'],
      ['Mouse click', 'Set a waypoint flag (world or map)'],
      ['Mouse wheel', 'Zoom the camera'],
      ['H · P · R', 'Help · pause · restart after victory'],
    ];
    let yy = y + 96;
    for (const [key, desc] of rows) {
      text(key, x + 44, yy, 16, '#ffd166', 'left', '800');
      text(desc, x + 250, yy, 16, '#e8f2f2', 'left', '600');
      yy += 36;
    }
    wrap('Follow the golden route and the beacon of light. Five shrines wait across the ' +
      'archipelago; sixteen star shards are hidden for keepers who wander. There is no ' +
      'timer and no way to lose — only dusk, and the road out of it.',
      x + 44, yy + 8, wdt - 88, 15, '#bcd4d8', 21);
    text('H or Esc to close', W / 2, y + hgt - 30, 14, '#9fb8ad', 'center', '700');
  }

  function drawWin(s) {
    ctx.fillStyle = 'rgba(16,24,44,0.45)'; ctx.fillRect(0, 0, W, H);
    const wdt = 660, hgt = 380, x = W / 2 - wdt / 2, y = H / 2 - hgt / 2;
    panel(x, y, wdt, hgt, 0.94);
    text('★', W / 2, y + 62, 44, '#ffb703', 'center', '800');
    text('THE GREAT LANTERN BURNS', W / 2, y + 118, 33, '#ffe9b8', 'center', '800', 'Georgia, serif');
    wrap('One by one the shrines answered, and the long dusk let go of the archipelago. ' +
      'Fishing boats will find their way home tonight because a keeper walked, sailed, ' +
      'and carried the flame the whole golden route.',
      x + 56, y + 162, wdt - 112, 16.5, '#e8f2f2', 23, 'left');
    const mins = Math.floor(s.elapsed / 60), secs = Math.floor(s.elapsed % 60);
    text(`◆ Star shards  ${s.shardsTaken.filter(Boolean).length} / ${SHARDS.length}      ⏱  ${mins}:${String(secs).padStart(2, '0')}`,
      W / 2, y + 282, 18, '#aee9ff', 'center', '800');
    text('ENTER — keep roaming the dawn      R — new journey', W / 2, y + 330, 16, '#ffd166', 'center', '800');
  }

  function draw(s) {
    drawWorld(s);
    if (s.mapOpen) drawMapOverlay(s); else drawHUD(s);
    if (s.helpOpen) drawHelp(s);
    if (s.phase === 'title') drawTitle(s);
    if (s.phase === 'won') drawWin(s);
    if (s.paused && s.phase === 'play') {
      ctx.fillStyle = 'rgba(10,18,30,0.5)'; ctx.fillRect(0, 0, W, H);
      text('PAUSED', W / 2, H / 2, 42, '#ffe9b8', 'center', '800', 'Georgia, serif');
      text('P to resume', W / 2, H / 2 + 44, 17, '#d7e6ea', 'center', '700');
    }
  }

  return { draw, get size() { return { W, H }; } };
}
