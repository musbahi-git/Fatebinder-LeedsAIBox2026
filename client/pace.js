// Keeps the game from working harder than it needs to.
//
// Drawing 140 frames a second heats a laptop until it slows itself down, and
// then everything stutters. A fast screen gets every other refresh instead,
// menus tick over slowly, and a machine that still cannot keep up gets a softer
// picture rather than a slower one.

const PLAYING_GAP = 10.5;    // ms: 60 on a 60 or 120 Hz screen, 72 on 144 Hz
const RESTING_GAP = 90;
const SLOW_FRAME = 24;       // below about 42 frames a second
const WINDOW = 1500;
const SETTLE = 3000;
const WORTH_IT = 0.85;       // a softer picture has to save this much time to stay
export const STEPS = [1, 0.8, 0.65, 0.5];

export function createPacer() {
  let last = -Infinity;
  let step = 0;
  let gaps = [];
  let since = null;
  let holdUntil = null;
  let before = null;         // how slow it was at the last step, while that is on trial
  let settled = false;

  const change = (to, now) => {
    step = to;
    holdUntil = now + SETTLE / 2;
    return STEPS[step];
  };

  return {
    /** Whether this screen refresh is worth a frame. */
    due(now, resting) {
      if (now - last < (resting ? RESTING_GAP : PLAYING_GAP)) return false;
      last = now;
      return true;
    },
    /**
     * Record a frame while somebody is playing. Returns a new scale for the
     * picture when it has been slow for a while, and null otherwise.
     */
    sample(now, gap) {
      holdUntil ??= now + SETTLE;
      if (now < holdUntil || settled) return null;
      since ??= now;
      gaps.push(gap);
      if (now - since < WINDOW) return null;
      const middle = gaps.sort((a, b) => a - b)[gaps.length >> 1];
      gaps = [];
      since = null;
      if (before !== null && middle > before * WORTH_IT) {
        // The picture was not what was slow, so give it back and leave it be.
        settled = true;
        return change(step - 1, now);
      }
      before = null;
      if (middle <= SLOW_FRAME || step === STEPS.length - 1) return null;
      before = middle;
      return change(step + 1, now);
    },
    /** Time away from the game says nothing about how fast it runs. */
    rest() { gaps = []; since = null; },
    reset() {
      step = 0; gaps = []; since = null; holdUntil = null; before = null; settled = false;
      return STEPS[0];
    },
    get scale() { return STEPS[step]; },
  };
}
