// Names, rooms and how long to keep knocking. Plain functions, so the rules
// can be tested without a browser.

/** The cave everyone shares when nobody has named one. */
export const PUBLIC_CAVE = 'the-hollow';

const WAKE_DELAYS = [1500, 2500, 4000, 6000, 8000, 10000, 10000, 12000, 15000, 15000];

/** Milliseconds before the next attempt, or null once it is time to give up. */
export function retryDelay(attempt) {
  return WAKE_DELAYS[attempt] ?? null;
}

export function cleanPlayerName(value) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
}

/** "Ember Hall!" and "ember hall" have to lead to the same place. */
export function cleanCaveName(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
    .replace(/-+$/, '');
}

export function randomPlayerName(random = Math.random) {
  const first = ['Ash', 'Cinder', 'Flint', 'Ember', 'Slate', 'Rust', 'Tallow', 'Marl', 'Soot', 'Quill'];
  return `${first[Math.floor(random() * first.length)]} ${Math.floor(random() * 90) + 10}`;
}

/** A room nobody else can guess their way into. */
export function soloRoom(id = globalThis.crypto.randomUUID()) {
  return `solo-${id.replace(/-/g, '').slice(0, 20)}`;
}

export function roomLabel({ mode, room }) {
  return mode === 'solo' ? 'Alone' : `Cave: ${room.replace(/-/g, ' ')}`;
}
