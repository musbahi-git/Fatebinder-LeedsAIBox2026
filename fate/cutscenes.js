// Cutscenes: the moments when a fate is too large to happen quietly.
//
// A strike carries the family of consequence, its intensity and the reading of
// the answer that caused it. This module turns those into a short, deterministic
// cinematic: which camera move plays, what the cave says over it, and how long
// it holds. No random numbers, so the same answer always stages the same scene
// and the tests can hold it still.

import { poleByKey } from './effects.js';

const SCENES = {
  dark: {
    id: 'dark',
    eyebrow: 'The dark leans in',
    caption: {
      warm: 'The dark comes close and settles, the way a hand does on a shoulder.',
      cold: 'The dark comes close. It has found the shape of what you said.',
      plain: 'The dark comes close, and the tunnel is smaller than it was.',
    },
  },
  motion: {
    id: 'motion',
    eyebrow: 'The floor remembers',
    caption: {
      warm: 'The floor takes your weight and gives it back slowly, as if carrying you.',
      cold: 'The floor tilts. Your body learns what you decided before you do.',
      plain: 'The floor shifts underfoot, and the cave keeps the measure of you.',
    },
  },
  colour: {
    id: 'colour',
    eyebrow: 'Colour without a source',
    caption: {
      warm: 'Colour runs down the walls, warm as a lamp you did not bring.',
      cold: 'Colour bleeds out of the rock, and none of it is yours.',
      plain: 'Colour moves through the stone, looking for somewhere to stay.',
    },
  },
  deep: {
    id: 'deep',
    eyebrow: 'Something answers',
    caption: {
      warm: 'Something under the rock turns over, and makes room for you.',
      cold: 'Something under the rock wakes, and knows where you are standing.',
      plain: 'Something under the rock answers, once, and waits.',
    },
  },
  height: {
    id: 'height',
    eyebrow: 'Seen from above',
    caption: {
      warm: 'From up here you are one small lamp, and it has not gone out.',
      cold: 'From up here you are very small, and so is your reason.',
      plain: 'From up here it is a long way down to where you are standing.',
    },
  },
  circle: {
    id: 'circle',
    eyebrow: 'Something walks around you',
    caption: {
      warm: 'It walks around you once, and seems to like what it finds.',
      cold: 'It walks around you once, slowly, the way a buyer would.',
      plain: 'It walks around you once, and does not say what it is.',
    },
  },
  low: {
    id: 'low',
    eyebrow: 'From the floor',
    caption: {
      warm: 'The ground looks up at you and decides to hold.',
      cold: 'The ground looks up at you. It has held better people.',
      plain: 'The ground looks up at you and takes note of your boots.',
    },
  },
  turn: {
    id: 'turn',
    eyebrow: 'The cave turns',
    caption: {
      warm: 'The whole cave turns in its sleep, gently, with you inside it.',
      cold: 'The whole cave turns to get a better look at you.',
      plain: 'The whole cave turns a little. You are the part that stays still.',
    },
  },
};

// Which kind of scene each family of fate belongs to. Every family in the
// catalogue appears exactly once.
export const FAMILY_SCENE = {
  stride: 'motion',
  spring: 'motion',
  weight: 'motion',
  tremor: 'motion',
  sway: 'motion',
  invert: 'motion',
  reach: 'deep',
  sense: 'deep',
  pulse: 'deep',
  fortune: 'deep',
  vitality: 'deep',
  glitch: 'deep',
  lamp: 'dark',
  gloom: 'dark',
  blur: 'dark',
  vignette: 'dark',
  static: 'dark',
  mirror: 'dark',
  whisper: 'dark',
  fov: 'colour',
  ember: 'colour',
  brine: 'colour',
  moss: 'colour',
  violet: 'colour',
  lucid: 'colour',
  vigil: 'dark',
  secret: 'dark',
  grave: 'dark',
  bell: 'dark',
  haunt: 'dark',
  ash: 'dark',
  sleep: 'dark',
  gale: 'motion',
  footing: 'motion',
  rope: 'motion',
  wings: 'motion',
  drink: 'motion',
  stillness: 'motion',
  laughter: 'motion',
  venom: 'motion',
  crystal: 'colour',
  surface: 'colour',
  joy: 'colour',
  ink: 'colour',
  game: 'colour',
  flood: 'colour',
  rot: 'deep',
  rust: 'deep',
  labour: 'deep',
  heart: 'deep',
  seam: 'deep',
  abyss: 'deep',
  echo: 'deep',
  beast: 'deep',
  stars: 'height',
  thunder: 'height',
  vertigo: 'height',
  absence: 'height',
  swarm: 'height',
  canary: 'height',
  memory: 'height',
  home: 'height',
  company: 'circle',
  kin: 'circle',
  watchers: 'circle',
  judgement: 'circle',
  hunt: 'circle',
  mask: 'circle',
  name: 'circle',
  courage: 'circle',
  temptation: 'circle',
  song: 'circle',
  outside: 'circle',
  frost: 'low',
  garden: 'low',
  collapse: 'low',
  chains: 'low',
  stature: 'low',
  vermin: 'low',
  insect: 'low',
  hunger: 'low',
  hoard: 'low',
  breath: 'low',
  grief: 'low',
  war: 'turn',
  karma: 'turn',
  hands: 'turn',
  rage: 'turn',
  doubt: 'turn',
  regret: 'turn',
  dream: 'turn',
  hours: 'turn',
  obsession: 'turn',
  sin: 'turn',
  machine: 'turn',
  oath: 'turn',
  compass: 'turn',
  door: 'turn',
  chance: 'turn',
  debt: 'turn',
};

const MIN_TIER = 4;

/**
 * Choose the cutscene for a strike, or null when the moment is too small.
 *
 * reading:     output of readAnswer for the answer that caused the strike
 * effect:      { family, tier, ... } from the strike
 * healthAfter: the target's health once the strike has landed
 * fromOther:   true when somebody else's answer caused this
 */
export function cutsceneFor({ reading, effect, healthAfter = 100, fromOther = false } = {}) {
  const family = effect?.family;
  const tier = Number(effect?.tier) || 0;
  if (!family || !FAMILY_SCENE[family]) return null;
  if (tier < MIN_TIER) return null;
  if (Number(healthAfter) <= 0) return null;

  const scene = SCENES[FAMILY_SCENE[family]];
  const register = reading?.register === 'warm' || reading?.register === 'cold'
    ? reading.register
    : 'plain';
  let caption = scene.caption[register];

  // A consequence carried in from someone else's answer should feel like it
  // arrived from outside you, without repeating the narration that follows.
  if (fromOther) caption += ' Someone else put it there.';

  return {
    id: `${scene.id}:${register}${fromOther ? ':other' : ''}`,
    kind: scene.id,
    // What has hold of you, by name, where it has one.
    eyebrow: poleByKey(`${family}:${effect.pole}`)?.label ?? scene.eyebrow,
    caption,
    register,
    fromOther: Boolean(fromOther),
    tier,
    duration: tier >= 5 ? 4300 : 3600,
  };
}
