// The shape every family of fate is built in.
//
// A family has two poles. Each pole carries its words, the plain statement of
// what it does to the player, the fate its thread runs on to, and `fx`: the
// same thing again as data, which client/fates turns into something felt. `k`
// is how strongly the fate landed, from about a third up to one.

export const TIERS = [
  { value: 0.34, word: 'faint', clause: 'Only just there.' },
  { value: 0.5, word: 'mild', clause: 'Enough to notice.' },
  { value: 0.66, word: 'marked', clause: 'Hard to mistake.' },
  { value: 0.83, word: 'deep', clause: 'Impossible to ignore.' },
  { value: 1.0, word: 'utter', clause: 'Nothing else gets through.' },
];

export const DURATIONS = [
  { seconds: 30, word: 'brief', clause: 'It lifts within half a minute.' },
  { seconds: 60, word: 'lasting', clause: 'It will not lift for a while.' },
];

export const pct = (share) => Math.round(Math.abs(share) * 100);

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Every strength and length a family can land with, two poles by five by two. */
export function withEffects(def) {
  const effects = [];
  for (const pole of def.poles) {
    TIERS.forEach((tier, t) => DURATIONS.forEach((span, d) => {
      effects.push({
        id: `${def.id}:${pole.id}:${t + 1}:${d + 1}`,
        family: def.id,
        pole: pole.id,
        tier: t + 1,
        intensity: tier.value,
        magnitude: def.value(pole.id, tier.value),
        duration: span.seconds,
        name: `${cap(tier.word)} ${pole.label}`,
        note: pole.note,
        tags: def.tags,
      });
    }));
  }
  return { ...def, effects };
}

export function family(id, name, tags, poles, questions) {
  return withEffects({
    id, name, tags, poles,
    value: (_, t) => t,
    questions: questions.map(([q, choices]) => ({ q, choices })),
  });
}
