// What a fate sounds like.
//
// A few are beds that run for as long as the fate does: wind, rain, a choir.
// The rest are things that happen every so often: a bell, a growl, a clock.
// Like the rest of the cave's sound, all of it is made on the spot.
//
// `kit` is the instrument, from client/audio.js: the context, one shaped tone,
// one shaped burst of noise, a loop of noise, and the places to send them.

const often = (gap, play, wander = 0) => ({ gap, play, wander });

// Scales, in hertz.
const TUNE = [392, 440, 523.3, 440, 392, 329.6, 349.2, 392, 523.3, 587.3, 659.3, 587.3, 523.3, 440, 392, 329.6];
const ORGAN = [[261.6, 523.3], [392, 659.3], [392, 659.3], [246.9, 587.3], [392, 698.5], [392, 698.5], [261.6, 659.3], [392, 784], [392, 784], [220, 698.5], [349.2, 659.3], [392, 587.3]];
const CHIP = [523.3, 659.3, 784, 1046.5, 784, 659.3, 587.3, 698.5];

const loop = ({ kit, out, freq, q = 0.7, type = 'bandpass', gain = 0.3, sway = 0, rate = 0.1 }) => {
  const { ctx } = kit;
  const noise = ctx.createBufferSource();
  noise.buffer = kit.noise;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const level = ctx.createGain();
  level.gain.value = gain;
  noise.connect(filter).connect(level).connect(out);
  const parts = [noise];
  if (sway) {
    const slow = ctx.createOscillator();
    slow.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.value = sway;
    slow.connect(depth).connect(filter.frequency);
    parts.push(slow);
  }
  noise.start(0, Math.random());
  parts[1]?.start();
  return parts;
};

const voices = ({ kit, out, notes, type = 'sine', gain = 0.06, shake = 0, rate = 5 }) => notes.flatMap((freq, i) => {
  const { ctx } = kit;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const level = ctx.createGain();
  level.gain.value = gain;
  osc.connect(level).connect(out);
  osc.start();
  if (!shake) return [osc];
  const slow = ctx.createOscillator();
  slow.frequency.value = rate * (1 + i * 0.07);
  const depth = ctx.createGain();
  depth.gain.value = freq * shake;
  slow.connect(depth).connect(osc.frequency);
  slow.start();
  return [osc, slow];
});

const BEDS = {
  wind: (p) => [...loop({ ...p, freq: 420, q: 1.6, gain: 0.5, sway: 240, rate: 0.17 }), ...loop({ ...p, freq: 900, q: 5, gain: 0.16, sway: 380, rate: 0.11 })],
  rain: (p) => [...loop({ ...p, freq: 5200, q: 0.4, type: 'highpass', gain: 0.07 }), ...loop({ ...p, freq: 900, q: 0.5, gain: 0.11 })],
  sea: (p) => [...loop({ ...p, freq: 320, q: 0.6, type: 'lowpass', gain: 0.5, sway: 190, rate: 0.13 })],
  fire: (p) => loop({ ...p, freq: 240, type: 'lowpass', gain: 0.3, sway: 90, rate: 0.6 }),
  hum: (p) => voices({ ...p, notes: [55, 110.4, 165], type: 'triangle', gain: 0.07 }),
  drone: (p) => voices({ ...p, notes: [43.7, 46.2, 65.4], type: 'sawtooth', gain: 0.035, shake: 0.006, rate: 0.3 }),
  choir: (p) => voices({ ...p, notes: [220, 277.2, 329.6, 440], gain: 0.032, shake: 0.006, rate: 4.6 }),
  dirge: (p) => voices({ ...p, notes: [73.4, 110, 130.8, 174.6], type: 'triangle', gain: 0.075, shake: 0.008, rate: 3.6 }),
  ring: (p) => voices({ ...p, notes: [3950, 3962], gain: 0.02 }),
  radio: (p) => [...loop({ ...p, freq: 2100, q: 1.2, gain: 0.09, sway: 1300, rate: 0.9 }), ...voices({ ...p, notes: [890], gain: 0.008, shake: 0.25, rate: 0.35 })],
  insects: (p) => [...voices({ ...p, notes: [212, 227, 241], type: 'sawtooth', gain: 0.013, shake: 0.05, rate: 9 }), ...loop({ ...p, freq: 6800, q: 9, gain: 0.05, sway: 900, rate: 7 })],
};

const EVENTS = {
  heart: often(0.96, ({ tone }, k) => { tone({ freq: 62, to: 40, gain: 0.55 * k, decay: 0.13, echo: 0.1 }); tone({ freq: 56, to: 36, gain: 0.4 * k, decay: 0.16, delay: 0.22, echo: 0.1 }); }),
  clock: often(1, ({ burst, n }, k) => burst({ freq: n % 2 ? 2300 : 3100, q: 8, gain: 0.34 * k, decay: 0.03, echo: 0.5 })),
  glass: often(1.9, ({ tone }, k) => tone({ freq: [1318, 1568, 1760, 2093, 2637][Math.floor(Math.random() * 5)], gain: 0.05 * k, decay: 1.8, echo: 1 }), 2.4),
  birds: often(1.3, ({ tone }, k) => { const f = 2300 + Math.random() * 1500; for (let i = 0; i < 2 + Math.random() * 4; i += 1) tone({ freq: f, to: f * (1.15 + Math.random() * 0.35), gain: 0.05 * k, attack: 0.01, decay: 0.07, delay: i * 0.11, echo: 0.6 }); }, 2),
  rumble: often(3.4, ({ burst, tone }, k) => { burst({ freq: 110, type: 'lowpass', gain: 0.9 * k, attack: 0.3, decay: 1.8, echo: 0.6 }); tone({ freq: 48, to: 28, gain: 0.35 * k, attack: 0.1, decay: 1.5 }); }, 2.5),
  guns: often(2.6, ({ burst, tone }, k) => { tone({ freq: 74, to: 25, gain: 0.85 * k, decay: 0.9, echo: 0.9 }); burst({ freq: 260, type: 'lowpass', gain: 0.8 * k, decay: 1.3, echo: 1 }); }, 3),
  creak: often(3.2, ({ tone }, k) => tone({ freq: 190 + Math.random() * 90, to: 120, type: 'sawtooth', gain: 0.045 * k, attack: 0.2, decay: 0.7, echo: 0.9 }), 3.5),
  breath: often(2.9, ({ burst }, k) => { burst({ freq: 950, q: 0.9, gain: 0.13 * k, attack: 0.55, decay: 0.5, echo: 0.1 }); burst({ freq: 560, q: 0.8, gain: 0.16 * k, attack: 0.3, decay: 0.95, delay: 1.25, echo: 0.1 }); }),
  growl: often(4.2, ({ tone, burst }, k) => { tone({ freq: 58, to: 41, type: 'sawtooth', gain: 0.17 * k, attack: 0.3, decay: 1.5, echo: 0.6 }); burst({ freq: 190, q: 2, gain: 0.35 * k, attack: 0.25, decay: 1.3 }); }, 4),
  musicbox: often(0.36, ({ tone, n }, k) => { if (n % 8 !== 7) tone({ freq: TUNE[n % TUNE.length] * 2, gain: 0.075 * k, decay: 1.1, echo: 0.8 }); }),
  organ: often(0.24, ({ tone, n }, k) => { const [low, high] = ORGAN[n % ORGAN.length]; tone({ freq: low / 2, type: 'square', gain: 0.03 * k, decay: 0.17, echo: 0.3 }); tone({ freq: high, type: 'square', gain: 0.024 * k, decay: 0.15, echo: 0.3 }); }),
  chip: often(0.17, ({ tone, n }, k) => { if (n % 4 !== 3) tone({ freq: CHIP[(n + Math.floor(n / 16) * 3) % CHIP.length] / 2, type: 'square', gain: 0.022 * k, decay: 0.09, echo: 0.1 }); }),
  bell: often(5.5, ({ tone }, k) => [196, 392, 466.2, 588, 784].forEach((f, i) => tone({ freq: f, gain: (0.15 * k) / (i + 1), decay: 3.6 - i * 0.4, echo: 0.9 }))),
  toll: often(5.5, ({ tone, burst }, k) => { [98, 196, 233.1, 294, 392, 588].forEach((f, i) => tone({ freq: f, gain: (0.34 * k) / (i * 0.8 + 1), decay: 5 - i * 0.5, echo: 1 })); burst({ freq: 900, gain: 0.3 * k, decay: 0.08 }); }),
  ping: often(1.15, ({ tone }, k) => tone({ freq: 1180, to: 1120, gain: 0.085 * k, decay: 0.55, echo: 1.2 })),
  steps: often(0.52, ({ burst, moving }, k) => { if (moving) burst({ freq: 300, q: 0.8, type: 'lowpass', gain: 0.34 * k, decay: 0.09, delay: 0.19, echo: 0.9 }); }),
  rats: often(0.5, ({ tone, burst }, k) => { burst({ freq: 3600, q: 2, gain: 0.07 * k, decay: 0.03 }); if (Math.random() < 0.35) tone({ freq: 3300, to: 4300, gain: 0.035 * k, decay: 0.07 }); }, 0.5),
  bats: often(0.3, ({ burst, tone }, k) => { burst({ freq: 480, q: 0.8, gain: 0.15 * k, decay: 0.05 }); if (Math.random() < 0.3) tone({ freq: 6200, to: 5200, gain: 0.025 * k, decay: 0.05 }); }, 0.15),
  bones: often(1.6, ({ burst }, k) => { for (let i = 0; i < 4; i += 1) burst({ freq: 1500 + Math.random() * 900, q: 9, gain: 0.3 * k, decay: 0.035, delay: i * (0.05 + Math.random() * 0.06), echo: 0.6 }); }, 2),
  coins: often(1.7, ({ tone }, k) => { for (let i = 0; i < 3; i += 1) tone({ freq: 2900 + Math.random() * 1700, type: 'triangle', gain: 0.045 * k, decay: 0.22, delay: i * 0.07, echo: 0.6 }); }, 2),
  scratch: often(0.55, ({ burst }, k) => burst({ freq: 3900, q: 1.4, gain: 0.085 * k, attack: 0.05, decay: 0.16, echo: 0.1 }), 0.4),
  machine: often(0.72, ({ burst, tone, n }, k) => { burst({ freq: n % 2 ? 700 : 1150, q: 3, gain: 0.24 * k, decay: 0.07, echo: 0.6 }); if (n % 2) tone({ freq: 88, to: 62, gain: 0.22 * k, decay: 0.13 }); }),
  mud: often(1.5, ({ burst }, k) => burst({ freq: 230, q: 3, gain: 0.5 * k, attack: 0.07, decay: 0.17, echo: 0.2 }), 1.2),
  boom: often(3.7, ({ tone }, k) => tone({ freq: 52, to: 30, gain: 0.5 * k, attack: 0.03, decay: 1.3, echo: 1 }), 2),
  thud: often(4.6, ({ tone, burst }, k) => { tone({ freq: 92, to: 34, gain: 0.7 * k, decay: 0.4, echo: 1 }); burst({ freq: 420, type: 'lowpass', gain: 0.5 * k, decay: 0.18, echo: 1 }); }, 2),
  whale: often(5.2, ({ tone }, k) => { const f = 90 + Math.random() * 110; tone({ freq: f, to: f * 1.9, gain: 0.17 * k, attack: 0.9, decay: 1.9, echo: 1.2 }); }, 3.5),
  voices: often(1.1, ({ burst }, k) => { for (let i = 0; i < 4; i += 1) burst({ freq: 1500 + Math.random() * 2600, q: 5, gain: 0.11 * k, attack: 0.05, decay: 0.12, delay: i * 0.13 + Math.random() * 0.05, echo: 1 }); }, 1),
  crackle: often(0.28, ({ burst }, k) => burst({ freq: 2600 + Math.random() * 2400, q: 4, gain: 0.16 * k, decay: 0.02 }), 0.4),
};

export const SOUND_PIECES = [...Object.keys(BEDS), ...Object.keys(EVENTS), 'muffle', 'hush', 'repeats', 'pitch', 'boing', 'clank', 'chain'];

export function createFateSound() {
  let hear = {};
  let moving = false;
  let timer = null;
  const beds = new Map();
  const next = {};
  const count = {};

  function tick(kit) {
    const now = kit.ctx.currentTime;
    const wanted = hear.fire ? { ...hear, crackle: hear.fire } : hear;
    for (const name in EVENTS) {
      const k = wanted[name];
      if (!k) { delete next[name]; continue; }
      next[name] ??= now + 0.15;
      if (now < next[name]) continue;
      const { gap, play, wander } = EVENTS[name];
      count[name] = (count[name] ?? 0) + 1;
      play({ tone: kit.tone, burst: kit.burst, n: count[name], moving }, k);
      next[name] = Math.max(next[name] + gap, now) + Math.random() * wander;
    }
    for (const [name, bed] of beds) {
      bed.out.gain.setTargetAtTime(hear[name] ?? 0, now, 0.5);
      if (hear[name]) { bed.gone = null; continue; }
      bed.gone ??= now + 2;
      if (now < bed.gone) continue;
      for (const part of bed.parts) part.stop();
      bed.out.disconnect();
      beds.delete(name);
    }
    for (const name in BEDS) {
      if (!hear[name] || beds.has(name)) continue;
      const out = kit.ctx.createGain();
      out.gain.value = 0;
      out.connect(kit.out);
      beds.set(name, { out, parts: BEDS[name]({ kit, out }), gone: null });
    }
    const { veil, echo, level } = kit;
    veil.frequency.setTargetAtTime(hear.hush ? 1800 - 1520 * hear.hush : hear.muffle ? 5200 * (1 - hear.muffle) ** 2 + 420 : 20000, now, 0.35);
    level.gain.setTargetAtTime(1 - 0.45 * (hear.hush ?? 0), now, 0.3);
    echo.gain.setTargetAtTime(0.62 * (hear.repeats ?? 0), now, 0.3);
    if (!beds.size && !Object.keys(hear).length) { clearInterval(timer); timer = null; }
  }

  return {
    set(next, kit) {
      hear = next;
      if (!kit || timer) return;
      timer = setInterval(() => { if (kit.ctx.state === 'running') tick(kit); }, 60);
    },
    walking(on) { moving = on; },
    get bend() { return 2 ** (hear.pitch ?? 0); },
    get hear() { return hear; },
  };
}
