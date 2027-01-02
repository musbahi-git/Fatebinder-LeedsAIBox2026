// Several fates can have hold of somebody at once. This adds them up.
//
// Multipliers multiply, anything with a strength keeps its strongest, and
// colours and words belong to whichever came last. Pure, so it can be tested.

import { poleByKey, TIERS } from '../../fate/effects.js';

const LIMITS = {
  speed: [0.35, 2.4], jump: [0.35, 2.4], gravity: [0.25, 2.2], grip: [0.05, 5], mine: [0.35, 5], time: [0.45, 1.8],
  reach: [0.15, 3], lamp: [0.08, 3.5], gloom: [0.3, 2.6], fov: [0.6, 1.4], sense: [0.25, 2],
};

// What is left of a strength for somebody who has asked for less of it.
const CALM = {
  view: { shake: 0.15, jolt: 0.2, tilt: 0.3, dolly: 0.25, drift: 0.4, gaze: 0.5, nod: 0.4 },
  light: { flicker: 0, flash: 0 },
  see: { slice: 0.15, throb: 0.3, swirl: 0.3, hue: 0.35, hum: 0, double: 0.5, ripple: 0.4, glare: 0.5, shock: 0.3, lapse: 0.5, kaleido: 0.5, rift: 0.6, film: 0.4, negative: 0.7, pinch: 0.5 },
  rock: { wave: 0.3, breathe: 0.35 },
};

export function emptyFx() {
  return { mods: {}, push: {}, see: {}, rock: {}, air: {}, props: {}, beings: {}, hear: {}, view: {}, light: {}, held: {}, dig: {}, hud: {}, world: {}, words: 0, text: '' };
}

/**
 * @param fates [{ kind, pole, tier, text }] oldest first
 * @param calm  the player's "less shaking and flicker" setting
 */
export function mergeFx(fates, calm = false) {
  const all = emptyFx();
  for (const fate of fates) {
    const k = TIERS[Math.min(5, Math.max(1, Math.round(fate.tier) || 3)) - 1].value;
    const fx = poleByKey(`${fate.kind}:${fate.pole}`)?.fx?.(k);
    if (!fx) continue;
    for (const [group, values] of Object.entries(fx)) {
      if (group === 'words') {
        all.words = Math.max(all.words, values);
        all.text = fate.text || all.text;
        continue;
      }
      for (const [name, value] of Object.entries(values)) {
        const before = all[group][name];
        if (group === 'mods' || name === 'size') all[group][name] = (before ?? 1) * value;
        else if (typeof value === 'string' || before === undefined || Math.abs(value) > Math.abs(before)) all[group][name] = value;
      }
    }
  }
  for (const [name, [least, most]] of Object.entries(LIMITS)) {
    if (all.mods[name] !== undefined) all.mods[name] = Math.min(most, Math.max(least, all.mods[name]));
  }
  if (calm) {
    for (const [group, parts] of Object.entries(CALM)) {
      for (const name in parts) if (typeof all[group][name] === 'number') all[group][name] *= parts[name];
    }
  }
  return all;
}
