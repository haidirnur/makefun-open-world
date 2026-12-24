// LENTERA — tiny synthesized soundscape (WebAudio, no audio files, offline).
// A soft pentatonic pad drifts under gentle wave noise; chimes answer actions.
// Audio only starts after the first user gesture, as browsers require.

let ctx = null;
let master = null;
let padTimer = 0;

const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  startWaves();
}

function tone(freq, { type = 'sine', gain = 0.12, attack = 0.02, decay = 1.2, when = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + attack + decay + 0.1);
}

function startWaves() {
  // Looping filtered noise, slowly breathing like surf on a beach.
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02; // brown-ish
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 520;
  const g = ctx.createGain(); g.gain.value = 0.055;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.03;
  lfo.connect(lfoGain); lfoGain.connect(g.gain);
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(); lfo.start();
}

// Called once per frame with elapsed seconds; occasionally floats a pad note.
export function ambientTick(dt, sailing) {
  if (!ctx) return;
  padTimer -= dt;
  if (padTimer <= 0) {
    padTimer = 3.4 + Math.random() * 3.2;
    const base = SCALE[Math.floor(Math.random() * 4)];
    tone(base, { type: 'triangle', gain: 0.045, attack: 1.4, decay: 4.2 });
    tone(base * 1.5, { type: 'sine', gain: 0.028, attack: 1.8, decay: 4.6, when: 0.4 });
    if (sailing && Math.random() < 0.5) {
      tone(SCALE[4 + Math.floor(Math.random() * 4)], { gain: 0.03, decay: 1.6, when: 1.1 });
    }
  }
}

export const sfx = {
  shard() { tone(1318.5, { gain: 0.1, decay: 0.7 }); tone(1760, { gain: 0.08, decay: 0.9, when: 0.09 }); },
  shrine() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone(f, { type: 'triangle', gain: 0.11, decay: 1.8, when: i * 0.14 }));
  },
  board() { tone(392, { type: 'triangle', gain: 0.09, decay: 0.5 }); tone(587.33, { gain: 0.07, decay: 0.7, when: 0.1 }); },
  talk() { tone(659.25, { gain: 0.05, decay: 0.35 }); },
  waypoint() { tone(880, { gain: 0.06, decay: 0.45 }); },
  win() {
    [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone(f, { type: 'triangle', gain: 0.12, decay: 2.6, when: i * 0.19 }));
  },
};
