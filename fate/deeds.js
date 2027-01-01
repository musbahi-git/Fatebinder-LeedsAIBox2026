// fate/deeds.js — the cave's own list of small tasks.
//
// Each deed is one thing the cave asks of a miner, in order. They are plain
// counters so they work the same in a test and in the browser, and each one
// pays out a piece of gear that changes how the cave plays: a longer reach, a
// brighter lamp, boots that cover ground, or ore that shows through the rock.
//
// The cave speaks in the second person. It is old, it is not cruel, and it
// keeps very careful count.

export const GOAL_TYPES = ['mine', 'ore', 'gem', 'answer', 'depth'];

export const DEEDS = [
  {
    id: 'first-cut',
    title: 'Break ten blocks',
    goal: { type: 'mine', count: 10 },
    line: 'The cave has held its shape a long time. Break ten blocks of it and it will know your hand.',
    done: 'Ten blocks fall away. A pick head rolls out of the rubble, old iron and still sharp. Take it. Reach further than your arms.',
    reward: { id: 'stone-pick', name: 'Stone Pick', gear: { reach: 1.25 } },
  },
  {
    id: 'first-ore',
    title: 'Bring back three ore',
    goal: { type: 'ore', count: 3 },
    line: 'Ore is the cave\'s blood. It will give you three pieces before it asks what you mean to do with them.',
    done: 'The third piece rings against the first two. A wick coils out of the wall, dry and waiting. Light it and the dark steps back a pace.',
    reward: { id: 'cave-wick', name: 'Cave Wick', gear: { lamp: 1.3 } },
  },
  {
    id: 'first-answer',
    title: 'Answer the cave once',
    goal: { type: 'answer', count: 1 },
    line: 'It has been holding a question since before these tunnels. Answer it, and it will show you where it keeps things.',
    done: 'Your answer settles into the rock like a nail. Chalk bleeds through the walls where the ore hides. You will see the seams now, even in the dark.',
    reward: { id: 'chalk-mark', name: 'Chalk Mark', gear: { oreGlow: 1.9 } },
  },
  {
    id: 'thirty-blocks',
    title: 'Break thirty blocks',
    goal: { type: 'mine', count: 30 },
    line: 'Thirty pieces. Not for greed. It wants to see whether you tire.',
    done: 'Your shoulders ache and the cave approves. Boots wait in the rubble, stitched from something that used to walk. They fit.',
    reward: { id: 'deep-boots', name: 'Deep Boots', gear: { speed: 1.08, jump: 1.06 } },
  },
  {
    id: 'first-gem',
    title: 'Free one gem',
    goal: { type: 'gem', count: 1 },
    line: 'Something blue is caught in the wall, and the wall is holding on. Take it gently. Or do not.',
    done: 'The gem comes away with a sound like a held breath. The pick changes weight in your hand, and its edge turns to look at the rock.',
    reward: { id: 'gem-edge', name: 'Gem Edge', gear: { reach: 1.2 } },
  },
  {
    id: 'descend',
    title: 'Go twelve blocks deeper',
    goal: { type: 'depth', count: 12 },
    line: 'Everything it keeps is lower down. Twelve blocks below the mouth the air changes, and so will you.',
    done: 'The tunnel opens its throat and you step into the deeper dark. A lantern hangs from nothing, already lit. You will need this.',
    reward: { id: 'deep-lantern', name: 'Deep Lantern', gear: { lamp: 1.35 } },
  },
  {
    id: 'fifteen-ore',
    title: 'Carry fifteen ore',
    goal: { type: 'ore', count: 15 },
    line: 'Fifteen pieces. Enough to weigh on you. It wants to know whether you still climb.',
    done: 'The ore knocks against your ribs with every step. An iron pick, half buried, rings once as you pass. It was waiting for someone carrying enough to hear it.',
    reward: { id: 'iron-pick', name: 'Iron Pick', gear: { reach: 1.25 } },
  },
  {
    id: 'hundred-blocks',
    title: 'Break a hundred blocks',
    goal: { type: 'mine', count: 100 },
    line: 'A hundred pieces of cave. After that it stops counting you as a visitor.',
    done: 'The hundredth block falls and the tunnel goes quiet in a way it has not before. Ember runs along the pick edge, and the dark leans in to listen.',
    reward: { id: 'ember-pick', name: 'Ember Pick', gear: { reach: 1.3 } },
  },
  {
    id: 'hundred-ore',
    title: 'Bring a hundred ore to the mouth',
    goal: { type: 'ore', count: 100 },
    line: 'A hundred ore and the way out. That was always the bargain. It has not forgotten.',
    done: 'The ore in your hands is heavier than a hundred pieces should be. The cave exhales, and for the first time the tunnel behind you is brighter than the one ahead. Go home.',
    reward: { id: 'heart-of-the-cave', name: 'The Heart of the Cave', gear: {} },
  },
];

const GEAR_KEYS = ['reach', 'lamp', 'speed', 'jump', 'oreGlow'];

export function createProgress() {
  return {
    completed: [],
    counters: { mine: 0, ore: 0, gem: 0, answer: 0, depth: 0 },
  };
}

export function deedById(id) {
  return DEEDS.find((d) => d.id === id) ?? null;
}

export function currentDeed(progress) {
  return DEEDS.find((d) => !progress.completed.includes(d.id)) ?? null;
}

// How far along the current deed is, in the same units the deed counts.
export function progressTowards(progress, deed) {
  if (!deed) return { have: 0, need: 0 };
  const have = progress.counters[deed.goal.type] ?? 0;
  return { have: Math.min(have, deed.goal.count), need: deed.goal.count };
}

export function isComplete(progress, deed) {
  return progress.completed.includes(deed.id);
}

// Feed the cave an event and it will tell you what got finished.
// Returns a new progress object, so callers can keep the old one if they like.
export function noteEvent(progress, event) {
  const next = {
    completed: progress.completed.slice(),
    counters: { ...progress.counters },
  };

  switch (event.type) {
    case 'mine':
      next.counters.mine += event.count ?? 1;
      if (event.block === 'gem') next.counters.gem += event.count ?? 1;
      break;
    case 'ore':
      next.counters.ore = Math.max(next.counters.ore, Math.floor(event.value) || 0);
      break;
    case 'answer':
      next.counters.answer += event.count ?? 1;
      break;
    case 'depth':
      next.counters.depth = Math.max(next.counters.depth, Number(event.value) || 0);
      break;
    default:
      break;
  }

  const completed = [];
  for (const deed of DEEDS) {
    if (next.completed.includes(deed.id)) continue;
    if (progressTowards(next, deed).have >= deed.goal.count) {
      next.completed.push(deed.id);
      completed.push(deed);
    } else {
      // The cave tells its story in order. A later deed waits its turn even if
      // the player has already done the work, then pays out on the next event.
      break;
    }
  }

  return { progress: next, completed };
}

// Everything the earned gear adds up to, as multipliers over the bare-handed
// baseline. Ore glow is brightness of the ore itself, not a multiplier.
export function gearFrom(progress) {
  const gear = { reach: 1, lamp: 1, speed: 1, jump: 1, oreGlow: 1 };
  for (const id of progress.completed) {
    const deed = deedById(id);
    const bonus = deed?.reward?.gear ?? {};
    for (const key of GEAR_KEYS) {
      if (typeof bonus[key] === 'number') gear[key] *= bonus[key];
    }
  }
  return gear;
}

export function rewardNames(progress) {
  return progress.completed
    .map((id) => deedById(id)?.reward?.name)
    .filter(Boolean);
}

// The line the HUD shows under the task, e.g. "4 / 10 blocks".
export function progressLabel(deed, have, need) {
  const unit = {
    mine: 'blocks', ore: 'ore', gem: 'gems', answer: 'answers', depth: 'blocks down',
  }[deed.goal.type] ?? '';
  return `${have} / ${need} ${unit}`;
}
