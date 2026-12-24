// LENTERA — world definition: a hand-placed archipelago, deterministic terrain,
// named landmarks, the golden lantern route, shrines, docks, shards and villagers.
// Everything is generated from fixed seeds: the same world on every load, offline.

export const WORLD = { w: 3600, h: 2600 };

// ---- deterministic random -------------------------------------------------
export function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash2 = (x, y) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y) {
  return valueNoise(x, y) * 0.55 + valueNoise(x * 2.13 + 7.3, y * 2.13 + 3.1) * 0.3
    + valueNoise(x * 4.7 + 13.7, y * 4.7 + 9.2) * 0.15;
}

// ---- islands ---------------------------------------------------------------
// Each island is a soft gaussian hill; overlapping hills merge into one landmass.
export const ISLANDS = [
  { x: 700, y: 1780, r: 640, h: 1.02, name: 'Emberwick Isle' },
  { x: 480, y: 1520, r: 380, h: 0.72 },
  { x: 980, y: 2050, r: 420, h: 0.78 },
  { x: 1280, y: 980, r: 540, h: 0.98, name: 'Windmill Hill' },
  { x: 1080, y: 760, r: 340, h: 0.7 },
  { x: 560, y: 580, r: 500, h: 0.92, name: 'Starwatch Isle' },
  { x: 1700, y: 1980, r: 580, h: 0.9, name: 'Gullhaven' },
  { x: 1980, y: 2220, r: 360, h: 0.66 },
  { x: 2180, y: 1080, r: 600, h: 1.0, name: 'Tide Temple Isle' },
  { x: 2440, y: 860, r: 340, h: 0.68 },
  { x: 2820, y: 1820, r: 640, h: 1.06, name: 'Crystal Hollow' },
  { x: 2620, y: 2050, r: 380, h: 0.7 },
  { x: 3080, y: 640, r: 720, h: 1.55, name: 'Mount Aurum' },
  { x: 3300, y: 980, r: 380, h: 0.8 },
  // decorative islets and mangrove specks
  { x: 300, y: 2380, r: 200, h: 0.55 }, { x: 1250, y: 2400, r: 170, h: 0.5 },
  { x: 2350, y: 2400, r: 210, h: 0.55 }, { x: 3350, y: 2250, r: 240, h: 0.6 },
  { x: 1750, y: 420, r: 230, h: 0.58 }, { x: 2050, y: 560, r: 150, h: 0.48 },
  { x: 150, y: 1050, r: 180, h: 0.52 }, { x: 3450, y: 1500, r: 190, h: 0.55 },
];

export function terrainHeight(x, y) {
  let h = -0.42;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dy = y - isl.y;
    const d2 = dx * dx + dy * dy;
    const rr = isl.r * isl.r;
    if (d2 < rr * 4) h += isl.h * Math.exp(-d2 / (rr * 0.22));
  }
  h += (fbm(x / 340, y / 340) - 0.5) * 0.34;
  h += (fbm(x / 90 + 40, y / 90 + 40) - 0.5) * 0.07;
  return h;
}
export const isLand = (x, y) => terrainHeight(x, y) > 0.015;
export const isDeepWater = (x, y) => terrainHeight(x, y) < -0.06;

// A wooden bridge joins Emberwick to Windmill Hill; walkable along its line.
export const BRIDGE = { x1: 905, y1: 1435, x2: 1120, y2: 1210, width: 46 };
export function onBridge(x, y) {
  const { x1, y1, x2, y2, width } = BRIDGE;
  const vx = x2 - x1, vy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * vx + (y - y1) * vy) / (vx * vx + vy * vy)));
  const px = x1 + vx * t, py = y1 + vy * t;
  return Math.hypot(x - px, y - py) < width;
}

// ---- landmarks, shrines, docks ---------------------------------------------
export const LANDMARKS = [
  { id: 'emberwick', name: 'Emberwick Village', x: 700, y: 1800, kind: 'village', icon: '⌂' },
  { id: 'windmill', name: 'Windmill Hill', x: 1280, y: 930, kind: 'windmill', icon: '✦' },
  { id: 'observatory', name: 'Starwatch Observatory', x: 560, y: 540, kind: 'observatory', icon: '☾' },
  { id: 'gullhaven', name: 'Gullhaven Harbor', x: 1700, y: 1960, kind: 'harbor', icon: '⚓' },
  { id: 'temple', name: 'Tide Temple', x: 2180, y: 1030, kind: 'temple', icon: '♆' },
  { id: 'market', name: 'Sunspill Market', x: 2720, y: 1720, kind: 'market', icon: '✿' },
  { id: 'crystal', name: 'Crystal Hollow', x: 2920, y: 1960, kind: 'crystal', icon: '◆' },
  { id: 'lighthouse', name: 'Gullwing Lighthouse', x: 3300, y: 1000, kind: 'lighthouse', icon: '☀' },
  { id: 'great', name: 'The Great Lantern', x: 3080, y: 600, kind: 'great', icon: '★' },
];

// The quest chain: light each shrine in order, following the golden route.
export const QUESTS = [
  { id: 'windmill', title: 'Light the Windmill Shrine', x: 1280, y: 1010,
    text: 'Cross the old bridge north-east and wake the shrine below the windmill.' },
  { id: 'temple', title: 'Sail to the Tide Temple', x: 2180, y: 1120,
    text: 'Board your sailboat at Gullhaven Harbor, follow the buoys, and light the temple shrine.' },
  { id: 'crystal', title: 'Wake the Crystal Hollow', x: 2920, y: 1900,
    text: 'Sail south-east past Sunspill Market. The crystals remember every keeper.' },
  { id: 'market', title: 'Bless Sunspill Market', x: 2720, y: 1780,
    text: 'Carry the flame back through the market stalls before the stalls close at dusk.' },
  { id: 'great', title: 'Raise the Great Lantern', x: 3080, y: 660,
    text: 'Climb Mount Aurum and set the gathered flame in the Great Lantern. End the long dusk.' },
];

// Golden route drawn on the world, the minimap and the parchment map.
export const ROUTE = [
  [700, 1800], [820, 1600], [905, 1435], [1120, 1210], [1280, 1010],
  [1420, 1330], [1560, 1700], [1700, 1960], [1760, 2130], [1960, 1980],
  [2070, 1620], [2140, 1300], [2180, 1120], [2380, 1400], [2560, 1660],
  [2720, 1780], [2920, 1900], [2860, 1580], [2960, 1200], [3040, 880], [3080, 660],
];

// Docks sit exactly on the shoreline: walk outward from the island centre
// until the terrain dips under water, then step a little further out.
function shorePoint(cx, cy, angle, out = 46) {
  for (let d = 40; d < 1000; d += 8) {
    const x = cx + Math.cos(angle) * d, y = cy + Math.sin(angle) * d;
    if (terrainHeight(x, y) < 0.0) {
      return { x: Math.round(x + Math.cos(angle) * out), y: Math.round(y + Math.sin(angle) * out) };
    }
  }
  return { x: cx, y: cy };
}
export const DOCKS = [
  { ...shorePoint(700, 1800, 0.75), name: 'Emberwick Dock' },
  { ...shorePoint(1700, 1960, 1.25), name: 'Gullhaven Dock' },
  { ...shorePoint(2180, 1080, 1.65), name: 'Temple Landing' },
  { ...shorePoint(2720, 1720, 3.0), name: 'Market Pier' },
  { ...shorePoint(3080, 640, 1.85), name: 'Aurum Foot Pier' },
];

// Star shards: optional collectibles scattered at pretty, out-of-the-way spots.
export const SHARDS = [
  [560, 470], [430, 700], [1080, 760], [1450, 1080], [480, 1520], [980, 2100],
  [1700, 1820], [1980, 2240], [2440, 850], [2050, 1250], [2620, 2080], [2980, 2000],
  [3300, 1080], [3220, 760], [300, 2380], [1750, 420],
];

export const VILLAGERS = [
  { x: 640, y: 1760, name: 'Old Tam', color: '#b8573f',
    lines: ['Keeper! The dusk has lasted three days. Light the shrines, will you?',
      'Your boat waits at Gullhaven. Press B and she will come to any dock.'] },
  { x: 760, y: 1860, name: 'Mira the Baker', color: '#3f7d8c',
    lines: ['Star shards fell everywhere when the Great Lantern went out.',
      'Sixteen of them, I counted. Bring them home, keeper.'] },
  { x: 1680, y: 1900, name: 'Captain Ruo', color: '#5b6fb8',
    lines: ['Fair wind east, keeper. The buoys mark the safe water.',
      'Hold SHIFT under sail and she will fly.'] },
  { x: 2700, y: 1680, name: 'Saffra of Sunspill', color: '#c98a2d',
    lines: ['Spices, silk, and one slightly used prophecy!',
      'The crystals south of here hum when a keeper is near.'] },
  { x: 2140, y: 1180, name: 'Temple Acolyte Lin', color: '#7d5ba6',
    lines: ['The tide shrine sleeps. Your lantern can wake it.',
      'We kept the steps swept for you.'] },
];

// ---- scattered nature & buildings (seeded, stable) --------------------------
export const HOUSES = [
  // Emberwick Village
  [600, 1700, 0], [800, 1700, 1], [560, 1850, 2], [840, 1860, 0], [700, 1930, 1], [620, 1960, 2],
  // Gullhaven Harbor
  [1600, 1880, 1], [1810, 1890, 0], [1580, 2030, 2], [1830, 2040, 1],
  // Sunspill Market stalls (drawn as awning stalls)
  [2630, 1660, 3], [2810, 1660, 3], [2630, 1800, 3], [2810, 1810, 3],
  // a lone fisher cottage and a hill hut
  [2050, 1240, 2], [1200, 1120, 0],
].map(([x, y, style], i) => ({ x, y, style, seed: i * 37 + 11 }));

function scatter(count, seed, accept) {
  const rnd = mulberry(seed);
  const out = [];
  let guard = count * 40;
  while (out.length < count && guard-- > 0) {
    const x = 60 + rnd() * (WORLD.w - 120);
    const y = 60 + rnd() * (WORLD.h - 120);
    const h = terrainHeight(x, y);
    const item = accept(x, y, h, rnd);
    if (item) out.push(item);
  }
  return out;
}
const nearLandmark = (x, y, d) => LANDMARKS.some((l) => Math.hypot(l.x - x, l.y - y) < d);

const routeSamples = [];
for (let i = 0; i < ROUTE.length - 1; i++) {
  const [x1, y1] = ROUTE[i], [x2, y2] = ROUTE[i + 1];
  const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 40);
  for (let j = 0; j <= steps; j++) routeSamples.push([x1 + (x2 - x1) * j / steps, y1 + (y2 - y1) * j / steps]);
}
const nearRoute = (x, y, d) => routeSamples.some(([rx, ry]) => Math.hypot(rx - x, ry - y) < d);
const nearHouse = (x, y, d) => HOUSES.some((hs) => Math.hypot(hs.x - x, hs.y - y) < d);

export const TREES = scatter(980, 1234567, (x, y, h, rnd) => {
  if (h < 0.05 || h > 0.85 || nearLandmark(x, y, 155) || nearHouse(x, y, 88) || nearRoute(x, y, 48) || onBridge(x, y)) return null;
  const moist = fbm(x / 500 + 90, y / 500 + 90);
  if (rnd() > 0.35 + moist * 0.75) return null;
  const kind = h < 0.14 && rnd() < 0.55 ? 'palm' : (h > 0.5 || rnd() < 0.42 ? 'pine' : 'round');
  return { x, y, kind, s: 0.75 + rnd() * 0.65, hue: rnd(), phase: rnd() * 6.28 };
});
export const ROCKS = scatter(240, 7654321, (x, y, h, rnd) => {
  if (h < -0.12 || h > 1.1 || nearLandmark(x, y, 70)) return null;
  return { x, y, s: 0.5 + rnd() * 1.1, rot: rnd() * 6.28, inWater: h < 0.02 };
});
export const FLOWERS = scatter(700, 2468135, (x, y, h, rnd) => {
  if (h < 0.06 || h > 0.6) return null;
  return { x, y, c: ['#ffd166', '#ef6f9c', '#f4f1de', '#9b7ede'][Math.floor(rnd() * 4)], s: 0.7 + rnd() * 0.8 };
});

export const BUOYS = [
  [1860, 2050], [1980, 1880], [2050, 1680], [2100, 1480], [2300, 1330],
  [2450, 1500], [2540, 1620], [2880, 1420], [2940, 1280],
];
export const SHEEP = scatter(26, 1357911, (x, y, h, rnd) => {
  if (h < 0.1 || h > 0.55 || nearLandmark(x, y, 130)) return null;
  return { x, y, phase: rnd() * 6.28, dir: rnd() * 6.28 };
});
