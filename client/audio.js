// Everything you hear in the cave.
//
// All of it is synthesised with Web Audio when it is needed, so there are no
// sound files to download or license. The cave's spoken voice uses whichever
// speech voices the player's own system has, slowed down and pitched low. A
// machine with no voices, or no audio at all, plays the same game in silence.

import { createFateSound } from './fates/sound.js';

let ctx = null;
let master = null;
let kit = null;               // what the fates play on, once there is sound
const fateSound = createFateSound();
let wet = null;
let ambience = null;
let noiseBuffer = null;
let volume = 0.8;
let voiceOn = true;
let dripTimer = null;
let heartTimer = null;
let speechToken = 0;

const played = {};   // how often each sound has fired, for the browser tests

function count(name) { played[name] = (played[name] ?? 0) + 1; }

function makeNoise(seconds) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// A long, dark tail. Two decorrelated channels of decaying noise read as a
// large stone room without needing a recorded impulse.
function makeCaveImpulse(seconds = 2.6) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) {
    const data = buffer.getChannelData(c);
    let low = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      low += ((Math.random() * 2 - 1) - low) * (0.42 - 0.34 * t);
      data[i] = low * (1 - t) ** 3.2;
    }
  }
  return buffer;
}

/** Browsers only allow sound after a click, so the start buttons call this. */
export function unlockAudio() {
  if (!ctx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    try { ctx = new AudioCtor(); } catch { return false; }
    master = ctx.createGain();
    master.gain.value = volume;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 8;
    // Everything passes through a veil a fate can draw, and a fate can also
    // make it all come back again.
    const veil = ctx.createBiquadFilter();
    veil.type = 'lowpass';
    veil.frequency.value = 20000;
    const level = ctx.createGain();
    const echo = ctx.createGain();
    echo.gain.value = 0;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.38;
    master.connect(veil).connect(level).connect(limiter).connect(ctx.destination);
    level.connect(echo).connect(delay).connect(echo);
    delay.connect(limiter);

    const reverb = ctx.createConvolver();
    reverb.buffer = makeCaveImpulse();
    wet = ctx.createGain();
    wet.gain.value = 0.55;
    wet.connect(reverb).connect(master);
    noiseBuffer = makeNoise(2);
    kit = { ctx, tone, burst, noise: makeNoise(5), out: master, veil, echo, level };
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return true;
}

export function setVolume(value) {
  volume = Math.min(1, Math.max(0, Number(value) || 0));
  if (master) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
}

export function setVoiceEnabled(on) {
  voiceOn = Boolean(on);
  if (!voiceOn) hushCave();
}

function ready() { return Boolean(ctx) && ctx.state === 'running' && volume > 0; }

// One shaped sound: a source through a gain envelope, sent dry and to the cave.
function envelope(gain, attack, decay, at, echo = 0.5) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(master);
  if (echo > 0) {
    const send = ctx.createGain();
    send.gain.value = echo;
    g.connect(send).connect(wet);
  }
  return g;
}

function tone({ freq, to = freq, type = 'sine', gain = 0.2, attack = 0.004, decay = 0.3, delay = 0, echo = 0.5 }) {
  const at = ctx.currentTime + delay;
  const bend = fateSound.bend;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq * bend, at);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to * bend), at + attack + decay);
  osc.connect(envelope(gain, attack, decay, at, echo));
  osc.start(at);
  osc.stop(at + attack + decay + 0.05);
}

function burst({ freq, q = 1, type = 'bandpass', gain = 0.3, attack = 0.002, decay = 0.1, delay = 0, echo = 0.4 }) {
  const at = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq * fateSound.bend;
  filter.Q.value = q;
  src.connect(filter).connect(envelope(gain, attack, decay, at, echo));
  src.start(at, Math.random() * 1.5);
  src.stop(at + attack + decay + 0.05);
}

const vary = (value, amount = 0.08) => value * (1 + (Math.random() * 2 - 1) * amount);

const SOUNDS = {
  rock() {
    burst({ freq: vary(1500, 0.2), q: 0.9, gain: 0.34, decay: 0.07 });
    burst({ freq: vary(320, 0.15), q: 0.7, gain: 0.5, decay: 0.16 });
    tone({ freq: vary(120), to: 48, gain: 0.34, decay: 0.14 });
  },
  ore() {
    SOUNDS.rock();
    for (const [i, f] of [1244, 1661, 2489].entries()) {
      tone({ freq: vary(f, 0.01), type: 'triangle', gain: 0.085 / (i + 1), decay: 0.55, delay: 0.02 + i * 0.045 });
    }
  },
  gem() {
    SOUNDS.rock();
    for (const [i, f] of [880, 1318.5, 1760, 2637].entries()) {
      tone({ freq: f, gain: 0.1 / (i * 0.6 + 1), decay: 1.5, delay: 0.03 + i * 0.07, echo: 0.9 });
    }
  },
  step() {
    burst({ freq: vary(420, 0.25), q: 0.8, type: 'lowpass', gain: 0.17, decay: 0.08, echo: 0.25 });
    burst({ freq: vary(2600, 0.3), q: 1.4, gain: 0.025, decay: 0.05, echo: 0.2 });
  },
  jump() { burst({ freq: 700, q: 0.6, type: 'lowpass', gain: 0.12, attack: 0.02, decay: 0.12, echo: 0.2 }); },
  land(strength = 0.4) {
    const s = Math.min(1, Math.max(0.15, strength));
    tone({ freq: 95, to: 38, gain: 0.5 * s, decay: 0.2 });
    burst({ freq: 380, type: 'lowpass', gain: 0.42 * s, decay: 0.15 });
  },
  ask() {
    tone({ freq: 73.4, type: 'triangle', gain: 0.3, attack: 0.5, decay: 2.4, echo: 1 });
    tone({ freq: 110, type: 'sine', gain: 0.18, attack: 0.9, decay: 2.2, echo: 1 });
    tone({ freq: 77.8, type: 'sine', gain: 0.16, attack: 1.2, decay: 2.2, echo: 1 });
  },
  mercy() {
    for (const [i, f] of [196, 246.9, 293.7, 392].entries()) {
      tone({ freq: f, gain: 0.13, attack: 0.12, decay: 1.9, delay: i * 0.11, echo: 0.9 });
    }
  },
  fate() {
    tone({ freq: 164.8, to: 61.7, type: 'sawtooth', gain: 0.1, attack: 0.05, decay: 1.5, echo: 0.9 });
    tone({ freq: 82.4, to: 41, gain: 0.34, attack: 0.02, decay: 1.7, echo: 0.8 });
    burst({ freq: 240, type: 'lowpass', gain: 0.3, attack: 0.3, decay: 1.2, echo: 0.9 });
  },
  wound() {
    tone({ freq: 68, to: 30, gain: 0.75, decay: 0.55 });
    burst({ freq: 900, q: 0.5, gain: 0.36, decay: 0.22 });
    tone({ freq: 207.7, to: 98, type: 'sawtooth', gain: 0.09, attack: 0.02, decay: 0.9, echo: 0.9 });
  },
  deed() {
    for (const [i, f] of [220, 277.2, 329.6, 440, 554.4].entries()) {
      tone({ freq: f, type: 'triangle', gain: 0.12, attack: 0.02, decay: 1.5, delay: i * 0.13, echo: 0.8 });
    }
  },
  rise() { tone({ freq: 82.4, to: 164.8, gain: 0.26, attack: 0.3, decay: 1.1, echo: 0.8 }); },
  drip() {
    const f = vary(1150, 0.35);
    tone({ freq: f, to: f * 1.5, gain: 0.05 + Math.random() * 0.05, decay: 0.07, echo: 1.6 });
  },
  clank() {
    tone({ freq: vary(1900, 0.1), type: 'square', gain: 0.05, decay: 0.12 });
    burst({ freq: vary(3200, 0.2), q: 5, gain: 0.3, decay: 0.05 });
  },
  chain() {
    for (let i = 0; i < 5; i += 1) burst({ freq: vary(2700, 0.3), q: 8, gain: 0.2, decay: 0.04, delay: i * 0.045 });
  },
  creak() { tone({ freq: vary(210, 0.3), to: 120, type: 'sawtooth', gain: 0.06, attack: 0.14, decay: 0.5, echo: 0.9 }); },
  boing() { tone({ freq: 150, to: 430, type: 'triangle', gain: 0.24, attack: 0.01, decay: 0.3, echo: 0.3 }); },
  hiccup() { tone({ freq: 300, to: 760, type: 'triangle', gain: 0.24, attack: 0.01, decay: 0.09, echo: 0.3 }); },
  whoosh() { burst({ freq: 800, q: 0.7, gain: 0.34, attack: 0.16, decay: 0.3, echo: 0.9 }); tone({ freq: 620, to: 130, gain: 0.1, attack: 0.02, decay: 0.4, echo: 0.9 }); },
  beep() { tone({ freq: 660, to: 990, type: 'square', gain: 0.055, decay: 0.09, echo: 0.1 }); },
  chime(step = 0) { tone({ freq: [523.3, 587.3, 659.3, 784, 880, 1046.5][step % 6], gain: 0.14, decay: 0.9, echo: 0.9 }); },
  thunder() {
    burst({ freq: 1400, q: 0.4, gain: 0.5, decay: 0.16, echo: 1 });
    burst({ freq: 130, type: 'lowpass', gain: 1, attack: 0.05, decay: 2.6, delay: 0.14, echo: 1 });
  },
  called() {
    for (const [i, f] of [330, 262, 294].entries()) tone({ freq: f, to: f * 0.94, type: 'triangle', gain: 0.07, attack: 0.09, decay: 0.38, delay: i * 0.3, echo: 1.6 });
  },
  thread() {
    for (const [i, f] of [277.2, 311.1, 415.3].entries()) tone({ freq: f, to: f * 1.5, gain: 0.1, attack: 0.05, decay: 0.9, delay: i * 0.08, echo: 1 });
  },
  heart() {
    tone({ freq: 62, to: 40, gain: 0.55, decay: 0.13, echo: 0.1 });
    tone({ freq: 56, to: 36, gain: 0.4, decay: 0.16, delay: 0.24, echo: 0.1 });
  },
};

export function playSound(name, ...args) {
  count(name);
  if (!ready() || !SOUNDS[name]) return;
  try { SOUNDS[name](...args); } catch { /* a missed sound is not worth a broken frame */ }
}

/** Everything the fates in force want heard, as { name: strength }. */
export function setFateSound(hear) { fateSound.set(hear, kit); }
export function setFateWalking(on) { fateSound.walking(on); }

/** The bed of the cave: slow air, a low beating drone, and water somewhere. */
export function startAmbience() {
  if (!ctx || ambience) return;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, ctx.currentTime);
  out.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 4);
  out.connect(master);

  const air = ctx.createBufferSource();
  air.buffer = makeNoise(6);
  air.loop = true;
  const airFilter = ctx.createBiquadFilter();
  airFilter.type = 'lowpass';
  airFilter.frequency.value = 210;
  const airGain = ctx.createGain();
  airGain.gain.value = 0.16;
  air.connect(airFilter).connect(airGain).connect(out);

  const drift = ctx.createOscillator();
  drift.frequency.value = 0.045;
  const driftDepth = ctx.createGain();
  driftDepth.gain.value = 90;
  drift.connect(driftDepth).connect(airFilter.frequency);

  const nodes = [air, drift];
  for (const [freq, gain] of [[41.2, 0.15], [41.63, 0.15], [61.9, 0.055]]) {
    const osc = ctx.createOscillator();
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    osc.connect(g).connect(out);
    nodes.push(osc);
  }
  for (const node of nodes) node.start();
  ambience = { out, nodes };

  const drip = () => {
    if (document.visibilityState === 'visible') playSound('drip');
    dripTimer = setTimeout(drip, 2600 + Math.random() * 8200);
  };
  dripTimer = setTimeout(drip, 3000);
}

export function stopAmbience() {
  clearTimeout(dripTimer);
  setHeartbeat(false);
  hushCave();
  if (!ambience) return;
  const { out, nodes } = ambience;
  ambience = null;
  out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
  setTimeout(() => { for (const node of nodes) node.stop(); out.disconnect(); }, 1500);
}

/** A heartbeat while the player is badly hurt. */
export function setHeartbeat(on) {
  if (!on) { clearInterval(heartTimer); heartTimer = null; return; }
  if (heartTimer) return;
  playSound('heart');
  heartTimer = setInterval(() => playSound('heart'), 1050);
}

// ── The cave's voice ───────────────────────────────────────────────────────

const PREFERRED_VOICES = [
  /ryan/i, /thomas/i, /george/i, /daniel/i, /uk english male/i, /oliver/i,
  /guy/i, /christopher/i, /david/i, /mark/i, /james/i, /fred/i,
];

function pickVoice() {
  const voices = window.speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
  // A voice on this machine starts at once and is not cut off part way through.
  const pool = voices.some((v) => v.localService) ? voices.filter((v) => v.localService) : voices;
  for (const wanted of PREFERRED_VOICES) {
    const match = pool.find((v) => wanted.test(v.name));
    if (match) return match;
  }
  return pool.find((v) => /en[-_]GB/i.test(v.lang)) ?? pool[0] ?? null;
}

// The Android app lends the game the phone's own voice, which the web view it
// runs in cannot reach by itself. It calls back with the number it was given.
const phoneVoice = window.FatebinderVoice;
let phoneSaying = null;

function settlePhone(id, spoken) {
  if (phoneSaying?.id !== id) return;
  const { resolve, guard } = phoneSaying;
  phoneSaying = null;
  clearTimeout(guard);
  if (ambience) ambience.out.gain.setTargetAtTime(0.5, ctx.currentTime, 0.8);
  resolve(spoken);
}
if (phoneVoice) window.fatebinderSpoken = settlePhone;

function speakByPhone(text) {
  hushCave();
  const id = speechToken;
  if (ambience) ambience.out.gain.setTargetAtTime(0.22, ctx.currentTime, 0.3);
  return new Promise((resolve) => {
    phoneSaying = { id, resolve, guard: setTimeout(() => settlePhone(id, false), 44_000) };
    phoneVoice.speak(id, text, Math.min(1, volume * 1.1));
  });
}

/** Silence everything while nobody is looking, and pick it up again after. */
export function restAudio(resting) {
  if (resting) hushCave();
  if (!ctx) return;
  (resting ? ctx.suspend() : ctx.resume()).catch(() => {});
}

export function hushCave() {
  if (phoneSaying) { phoneVoice.stop(); settlePhone(phoneSaying.id, false); }
  speechToken += 1;
  try { window.speechSynthesis?.cancel(); } catch { /* no speech on this system */ }
  if (ambience) ambience.out.gain.setTargetAtTime(0.5, ctx.currentTime, 0.4);
}

/**
 * Say a line aloud. Resolves true once it has been spoken, or false straight
 * away when there is no voice to say it with, so the caller can fall back to
 * reading time. Sentences are queued one by one because some engines stop
 * after about fifteen seconds of a single utterance.
 */
export function speakCave(text) {
  count('speak');
  if (phoneVoice) return voiceOn && volume > 0 && text ? speakByPhone(String(text)) : Promise.resolve(false);
  const synth = window.speechSynthesis;
  if (!voiceOn || volume <= 0 || !synth || typeof SpeechSynthesisUtterance === 'undefined') return Promise.resolve(false);
  const voice = pickVoice();
  if (!voice) return Promise.resolve(false);
  hushCave();
  const token = speechToken;
  const parts = String(text).match(/[^.!?]+[.!?]*["'”’]?\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  if (!parts.length) return Promise.resolve(false);
  if (ambience) ambience.out.gain.setTargetAtTime(0.22, ctx.currentTime, 0.3);

  return new Promise((resolve) => {
    let started = false;
    const finish = (spoken) => {
      if (token === speechToken && ambience) ambience.out.gain.setTargetAtTime(0.5, ctx.currentTime, 0.8);
      clearTimeout(guard);
      resolve(spoken);
    };
    // An engine that never starts should not leave the card waiting for it.
    const guard = setTimeout(() => { if (!started) finish(false); }, 2500);
    parts.forEach((part, i) => {
      const line = new SpeechSynthesisUtterance(part);
      line.voice = voice;
      line.lang = voice.lang;
      line.pitch = 0.35;
      line.rate = 0.84;
      line.volume = Math.min(1, volume * 1.1);
      line.onstart = () => { started = true; };
      line.onerror = () => finish(started);
      if (i === parts.length - 1) line.onend = () => finish(true);
      synth.speak(line);
    });
  });
}

export function audioStatus() {
  return {
    state: ctx?.state ?? 'locked',
    ambience: Boolean(ambience),
    volume,
    voiceOn,
    played: { ...played },
    fate: Object.keys(fateSound.hear),
  };
}

// Chrome fills the voice list in the background; asking early starts that.
try { window.speechSynthesis?.getVoices(); } catch { /* no speech on this system */ }
