// LENTERA — Archipelago of the Dusk Lanterns.
// An open-world keeper's journey: walk the islands, sail between them, follow
// the golden route, light five shrines and raise the Great Lantern.
// Keyboard + mouse, fully offline, no assets beyond this folder's own code.
import { createRenderer } from './render.js';
import {
  WORLD, QUESTS, SHARDS, VILLAGERS, DOCKS, terrainHeight, isLand, isDeepWater, onBridge,
} from './world.js';
import { startAudio, ambientTick, sfx } from './audio.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const params = new URLSearchParams(location.search);
const shot = params.get('shot'); // deterministic screenshot scenes: cover|foot|boat|map

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function freshState() {
  return {
    phase: 'title', // title | play | won
    paused: false,
    mapOpen: false,
    helpOpen: false,
    shotMode: Boolean(shot),
    time: 0,
    elapsed: 0,
    dayT: 0.62, // late afternoon sliding into dusk
    player: { x: 700, y: 1860, dir: -Math.PI / 2, walk: 0, moving: false },
    boat: { x: DOCKS[0].x, y: DOCKS[0].y, angle: 0.75, speed: 0 },
    mode: 'foot', // foot | boat
    cam: { x: 700, y: 1800, zoom: 1 },
    questIndex: 0,
    lit: [false, false, false, false, false],
    shardsTaken: SHARDS.map(() => false),
    waypoint: null,
    prompt: null,
    toast: null,
    toastT: 0,
    dialog: null,
    dialogT: 0,
    particles: [],
    villagers: VILLAGERS.map((v, i) => ({ ...v, phase: i * 1.93, lineIndex: 0 })),
    won: false,
  };
}
let s = freshState();

function toast(msg) {
  s.toast = msg;
  s.toastT = 3.6;
  statusEl.textContent = msg;
}
function burst(x, y, color, n = 42, power = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * power;
    s.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
      r: 2 + Math.random() * 3.6, color,
      life: 0, maxLife: 0.9 + Math.random() * 0.9,
    });
    s.particles[s.particles.length - 1].life = s.particles[s.particles.length - 1].maxLife;
  }
}

// ---- deterministic screenshot scenes (real game state, posed) -------------
function poseShot(name) {
  s.phase = 'play';
  if (name === 'cover') {
    // Keeper on the Emberwick hill above the village, boat at the dock below,
    // windmill shrine beacon in the distance: map, character, route, task.
    s.phase = 'title';
    s.mode = 'boat';
    s.boat = { x: 1245, y: 1895, angle: -0.55, speed: 130 };
    s.player = { x: 1245, y: 1895, dir: -0.55, walk: 0, moving: false };
    s.cam = { x: 880, y: 1750, zoom: 0.74 };
    s.dayT = 0.78; s.time = 14.2; s.elapsed = 0;
    s.shardsTaken[4] = true;
  } else if (name === 'foot') {
    // On foot at the Tide Temple, shrine just lit, acolyte nearby.
    s.player = { x: 2096, y: 1232, dir: -0.9, walk: 0.7, moving: true };
    s.boat = { x: DOCKS[2].x, y: DOCKS[2].y, angle: -1.2, speed: 0 };
    s.cam = { x: 2160, y: 1080, zoom: 0.95 };
    s.questIndex = 2; s.lit = [true, true, false, false, false];
    s.dayT = 0.34; s.time = 9.6; s.elapsed = 486;
    s.shardsTaken[0] = s.shardsTaken[2] = s.shardsTaken[4] = s.shardsTaken[9] = true;
    burst(2180, 1090, '#ffd166', 30, 110);
  } else if (name === 'boat') {
    // Under full sail at sunset, crossing toward Crystal Hollow past the buoys.
    s.mode = 'boat';
    s.boat = { x: 2430, y: 1470, angle: 0.62, speed: 235 };
    s.player = { x: 2430, y: 1470, dir: 0.62, walk: 0, moving: false };
    s.cam = { x: 2500, y: 1520, zoom: 0.88 };
    s.questIndex = 2; s.lit = [true, true, false, false, false];
    s.dayT = 0.86; s.time = 21.4; s.elapsed = 742;
    s.shardsTaken[0] = s.shardsTaken[2] = s.shardsTaken[4] = s.shardsTaken[6] = s.shardsTaken[9] = true;
    s.waypoint = { x: 2920, y: 1900 };
  } else if (name === 'map') {
    s.player = { x: 1700, y: 1960, dir: 0.4, walk: 0, moving: false };
    s.boat = { x: DOCKS[1].x, y: DOCKS[1].y, angle: 0.4, speed: 0 };
    s.cam = { x: 1700, y: 1960, zoom: 0.9 };
    s.questIndex = 1; s.lit = [true, false, false, false, false];
    s.dayT = 0.55; s.time = 6.8; s.elapsed = 355;
    s.shardsTaken[2] = s.shardsTaken[4] = s.shardsTaken[6] = true;
    s.mapOpen = true;
  }
}
if (shot) poseShot(shot);

// ---- input ------------------------------------------------------------------
const keys = new Set();
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  startAudio();
  if (s.phase === 'title' && (k === 'enter' || k === ' ')) begin();
  else if (s.phase === 'won' && k === 'enter') { s.phase = 'play'; }
  else if (k === 'r' && (s.phase === 'won' || s.won)) { const keepShot = s.shotMode; s = freshState(); s.shotMode = keepShot; begin(); }
  else if (k === 'm') { s.mapOpen = !s.mapOpen; s.helpOpen = false; }
  else if (k === 'h') { s.helpOpen = !s.helpOpen; }
  else if (k === 'escape') { s.mapOpen = false; s.helpOpen = false; }
  else if (k === 'p' && s.phase === 'play') s.paused = !s.paused;
  else if (k === 'e' && s.phase === 'play' && !s.mapOpen) interact();
  else if (k === 'b' && s.phase === 'play' && s.mode === 'foot') callBoat();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointerdown', (e) => {
  startAudio();
  if (s.phase === 'title') { begin(); return; }
  if (s.phase !== 'play') return;
  const { W, H } = renderer.size;
  if (s.mapOpen && s._mapRect) {
    const r = s._mapRect;
    if (e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h) {
      s.waypoint = {
        x: clamp(((e.clientX - r.x) / r.w) * WORLD.w, 0, WORLD.w),
        y: clamp(((e.clientY - r.y) / r.h) * WORLD.h, 0, WORLD.h),
      };
      sfx.waypoint();
      toast('Waypoint set — follow the flag');
    }
    return;
  }
  s.waypoint = {
    x: clamp(s.cam.x + (e.clientX - W / 2) / s.cam.zoom, 0, WORLD.w),
    y: clamp(s.cam.y + (e.clientY - H / 2) / s.cam.zoom, 0, WORLD.h),
  };
  sfx.waypoint();
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  s.cam.zoom = clamp(s.cam.zoom * (e.deltaY < 0 ? 1.09 : 0.92), 0.62, 1.55);
}, { passive: false });

function begin() {
  s.phase = 'play';
  toast('✦ Light the Windmill Shrine — follow the golden route');
}

// ---- interactions -------------------------------------------------------------
function nearestLandPoint(x, y) {
  // Spiral outward until dry land: where a keeper steps ashore.
  for (let r = 20; r < 420; r += 18) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (terrainHeight(px, py) > 0.05) return { x: px, y: py };
    }
  }
  return null;
}
function callBoat() {
  // The lantern boat answers: she appears at the shore nearest the keeper.
  for (let r = 60; r < 900; r += 40) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const px = s.player.x + Math.cos(a) * r, py = s.player.y + Math.sin(a) * r;
      if (isDeepWater(px, py)) {
        s.boat.x = px; s.boat.y = py; s.boat.speed = 0;
        burst(px, py - 10, '#aee9ff', 26, 90);
        toast('Your boat answers the lantern call');
        sfx.board();
        return;
      }
    }
  }
  toast('No open water near enough to call the boat');
}
function interact() {
  const p = s.player;
  const q = QUESTS[s.questIndex];
  if (q && !s.won && Math.hypot(q.x - p.x, q.y - p.y) < 95 && s.mode === 'foot') {
    lightShrine();
    return;
  }
  if (s.mode === 'foot' && Math.hypot(s.boat.x - p.x, s.boat.y - p.y) < 110) {
    s.mode = 'boat';
    p.x = s.boat.x; p.y = s.boat.y;
    toast('Under sail — WASD to steer, SHIFT for full sail, E to step ashore');
    sfx.board();
    return;
  }
  if (s.mode === 'boat') {
    const shore = nearestLandPoint(s.boat.x, s.boat.y);
    if (shore && Math.hypot(shore.x - s.boat.x, shore.y - s.boat.y) < 300) {
      s.mode = 'foot';
      p.x = shore.x; p.y = shore.y; p.moving = false;
      s.boat.speed = 0;
      toast('Ashore — the boat waits where you left her');
      sfx.board();
    } else {
      toast('Too far from shore to step off — sail closer to land');
    }
    return;
  }
  for (const v of s.villagers) {
    if (Math.hypot(v.x - p.x, v.y - p.y) < 95) {
      s.dialog = { name: v.name, line: v.lines[v.lineIndex % v.lines.length] };
      v.lineIndex++;
      s.dialogT = 5.5;
      sfx.talk();
      return;
    }
  }
}
function lightShrine() {
  const i = s.questIndex;
  const q = QUESTS[i];
  s.lit[i] = true;
  burst(q.x, q.y - 24, '#ffd166', 70, 190);
  burst(q.x, q.y - 24, '#ff8c5a', 40, 130);
  if (i === QUESTS.length - 1) {
    s.won = true;
    s.phase = 'won';
    s.dayT = 0.3; // dawn breaks
    sfx.win();
    toast('★ The Great Lantern burns again!');
  } else {
    s.questIndex++;
    sfx.shrine();
    toast(`✦ Shrine lit! Next: ${QUESTS[s.questIndex].title}`);
  }
  statusEl.textContent = `Shrine ${i + 1} of 5 lit.`;
}

// ---- movement -------------------------------------------------------------------
function canWalk(x, y) {
  if (x < 30 || y < 30 || x > WORLD.w - 30 || y > WORLD.h - 30) return false;
  return terrainHeight(x, y) > -0.045 || onBridge(x, y); // wading shallows is fine
}
function canSail(x, y) {
  if (x < 40 || y < 40 || x > WORLD.w - 40 || y > WORLD.h - 40) return false;
  return terrainHeight(x, y) < 0.03;
}
function step(dt) {
  const p = s.player;
  const run = keys.has('shift');
  let mx = 0, my = 0;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  if (keys.has('w') || keys.has('arrowup')) my -= 1;
  if (keys.has('s') || keys.has('arrowdown')) my += 1;

  if (s.mode === 'foot') {
    p.moving = mx !== 0 || my !== 0;
    if (p.moving) {
      const len = Math.hypot(mx, my);
      const speed = run ? 315 : 205;
      const nx = p.x + (mx / len) * speed * dt;
      const ny = p.y + (my / len) * speed * dt;
      if (canWalk(nx, p.y)) p.x = nx;
      if (canWalk(p.x, ny)) p.y = ny;
      p.dir = Math.atan2(my, mx);
      p.walk += dt * (run ? 1.5 : 1);
    }
  } else {
    const b = s.boat;
    if (mx !== 0) b.angle += mx * 1.9 * dt;
    const thrust = my < 0 ? (run ? 300 : 205) : my > 0 ? -80 : 0;
    b.speed += (thrust - b.speed) * Math.min(1, dt * (thrust === 0 ? 0.55 : 1.5));
    if (Math.abs(b.speed) < 2 && thrust === 0) b.speed = 0;
    const nx = b.x + Math.cos(b.angle) * b.speed * dt;
    const ny = b.y + Math.sin(b.angle) * b.speed * dt;
    if (canSail(nx, b.y)) b.x = nx; else b.speed *= 0.4;
    if (canSail(b.x, ny)) b.y = ny; else b.speed *= 0.4;
    p.x = b.x; p.y = b.y; p.dir = b.angle; p.moving = Math.abs(b.speed) > 15;
    if (Math.abs(b.speed) > 130 && Math.random() < 0.5) {
      s.particles.push({
        x: b.x - Math.cos(b.angle) * 46, y: b.y - Math.sin(b.angle) * 46 + 6,
        vx: -Math.cos(b.angle) * 30, vy: 8, r: 3.4, color: 'rgba(255,255,255,0.85)',
        life: 0.7, maxLife: 0.7,
      });
    }
  }

  // star shards
  SHARDS.forEach(([x, y], i) => {
    if (!s.shardsTaken[i] && Math.hypot(x - p.x, y - p.y) < 52) {
      s.shardsTaken[i] = true;
      burst(x, y - 22, '#aee9ff', 30, 120);
      const n = s.shardsTaken.filter(Boolean).length;
      toast(n === SHARDS.length ? '◆ Every star shard found — the sky is whole again!'
        : `◆ Star shard ${n} / ${SHARDS.length}`);
      sfx.shard();
    }
  });
  // waypoint reached
  if (s.waypoint && Math.hypot(s.waypoint.x - p.x, s.waypoint.y - p.y) < 46) {
    s.waypoint = null;
    toast('Waypoint reached');
  }
  // context prompt
  s.prompt = null;
  const q = QUESTS[s.questIndex];
  if (q && !s.won && s.mode === 'foot' && Math.hypot(q.x - p.x, q.y - p.y) < 95) {
    s.prompt = `E — Light the shrine`;
  } else if (s.mode === 'foot' && Math.hypot(s.boat.x - p.x, s.boat.y - p.y) < 110) {
    s.prompt = 'E — Board your sailboat';
  } else if (s.mode === 'boat' && nearestLandPoint(s.boat.x, s.boat.y)) {
    const shore = nearestLandPoint(s.boat.x, s.boat.y);
    if (Math.hypot(shore.x - s.boat.x, shore.y - s.boat.y) < 300) s.prompt = 'E — Step ashore';
  } else if (s.mode === 'foot') {
    for (const v of s.villagers) {
      if (Math.hypot(v.x - p.x, v.y - p.y) < 95) { s.prompt = `E — Talk to ${v.name}`; break; }
    }
  }
}

// ---- main loop ---------------------------------------------------------------------
let last = performance.now();
let shotFrames = 0;
function frame(now) {
  // Screenshot scenes settle after a few frames so headless capture can finish.
  if (!s.shotMode || ++shotFrames < 45) requestAnimationFrame(frame);
  const dt = s.shotMode ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!s.paused && !s.mapOpen && !s.helpOpen) {
    s.time += dt;
    if (s.phase === 'play' || s.phase === 'won') {
      if (!s.won) s.elapsed += dt;
      // the long dusk deepens slowly, then holds; victory brings dawn
      if (!s.won && !s.shotMode) s.dayT = clamp(s.dayT + dt * 0.0016, 0, 0.92);
      step(dt);
      ambientTick(dt, s.mode === 'boat');
    }
    for (const p of s.particles) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 130 * dt; p.vx *= 0.985;
    }
    s.particles = s.particles.filter((p) => p.life > 0);
    if (s.toastT > 0) s.toastT -= dt;
    if (s.dialogT > 0) { s.dialogT -= dt; if (s.dialogT <= 0) s.dialog = null; }
    // camera glides after the keeper (or the boat)
    const tx = s.mode === 'boat' ? s.boat.x : s.player.x;
    const ty = s.mode === 'boat' ? s.boat.y : s.player.y;
    if (s.phase !== 'title' || s.shotMode) {
      const k = s.shotMode ? 1 : Math.min(1, dt * 4.2);
      s.cam.x += (tx - s.cam.x) * (s.shotMode ? 0 : k);
      s.cam.y += (ty - s.cam.y) * (s.shotMode ? 0 : k);
    }
    const { W, H } = renderer.size;
    s.cam.x = clamp(s.cam.x, W / 2 / s.cam.zoom - 220, WORLD.w - W / 2 / s.cam.zoom + 220);
    s.cam.y = clamp(s.cam.y, H / 2 / s.cam.zoom - 220, WORLD.h - H / 2 / s.cam.zoom + 220);
  }
  renderer.draw(s);
}
requestAnimationFrame(frame);

// Exposed for headless smoke tests; harmless in the browser.
window.__lentera = { get state() { return s; }, interact, callBoat, lightShrine, isLand };
