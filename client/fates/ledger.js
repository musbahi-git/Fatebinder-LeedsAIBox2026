// Which fates have hold of you, for how long, and what each turns into.
//
// A fate runs its time, says one more thing part of the way through, and then
// either lifts or pulls its thread: the fate it is tied to begins where it
// ended. Nothing here draws or sounds, so the whole chain can be tested.

import { effectsFor, poleByKey, threadFrom, tierByNumber } from '../../fate/effects.js';

const AFTERWORD = 0.4;

const nearestTier = (tier) => Math.min(5, Math.max(1, Math.round(Number(tier)) || 3));

export function createLedger({ most = 4 } = {}) {
  let held = [];
  let count = 0;

  function open({ kind, pole, tier, magnitude, duration, text = '', turn = 0 }, now) {
    const level = nearestTier(tier);
    const known = poleByKey(`${kind}:${pole}`);
    const next = threadFrom({ family: kind, pole, tier: level, turn });
    const fate = {
      id: count += 1,
      kind, pole, tier: level, text, turn,
      key: `${kind}:${pole}`,
      magnitude: Number(magnitude) || 0,
      label: known?.label ?? kind,
      strength: tierByNumber(level).word,
      say: known?.say ?? '',
      from: now,
      until: now + duration * 1000,
      next,
      nextLabel: next ? poleByKey(`${next.family}:${next.pole}`)?.label ?? '' : '',
      said: false,
    };
    // The same fate again starts over rather than piling up, and past a
    // handful at once the oldest gives way.
    held = held.filter((other) => other.key !== fate.key);
    held.push(fate);
    while (held.length > most) held.shift();
    return fate;
  }

  return {
    get list() { return held; },
    get size() { return held.length; },
    add(strike, now) {
      return open({
        kind: strike.kind, pole: strike.pole, tier: strike.tier, magnitude: strike.magnitude,
        duration: Math.max(4, Number(strike.duration) || 30), text: strike.text,
      }, now);
    },
    /** What ended, what those turned into, and what has one more thing to say. */
    tick(now) {
      const ended = held.filter((fate) => now >= fate.until);
      const begun = [];
      const said = [];
      if (ended.length) held = held.filter((fate) => now < fate.until);
      for (const fate of ended) {
        if (!fate.next) continue;
        const { family, pole, tier, duration } = fate.next;
        if (held.some((other) => other.key === `${family}:${pole}`)) continue;
        const effect = effectsFor(family).find((e) => e.pole === pole && e.tier === tier);
        const next = open({ kind: family, pole, tier, magnitude: effect.magnitude, duration, text: fate.text, turn: fate.turn + 1 }, now);
        begun.push({ ...next, effect });
      }
      for (const fate of held) {
        if (fate.said || !fate.say || now < fate.from + (fate.until - fate.from) * AFTERWORD) continue;
        fate.said = true;
        said.push(fate);
      }
      return { ended, begun, said, changed: ended.length > 0 };
    },
    clear() { held = []; },
  };
}
