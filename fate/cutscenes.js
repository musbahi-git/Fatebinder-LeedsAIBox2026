// Cutscenes: the moments when a fate is too large to happen quietly.
//
// A strike carries the family of consequence, its intensity and the reading of
// the answer that caused it. This module turns those into a short, deterministic
// cinematic: which camera move plays, what the cave says over it, and how long
// it holds. No random numbers, so the same answer always stages the same scene
// and the tests can hold it still.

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
    eyebrow: scene.eyebrow,
    caption,
    register,
    fromOther: Boolean(fromOther),
    tier,
    duration: tier >= 5 ? 4300 : 3600,
  };
}
