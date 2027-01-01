// Who this player has blocked, whether they have agreed to the rules, and the
// number that makes a block last. Kept on this machine, in the page's own
// storage. Plain functions over a storage object, so the rules can be tested
// without a browser.

const KEY = 'fatebinder.conduct.v1';
/** Raise this when the rules change enough that people should see them again. */
export const RULES_VERSION = 1;
const MAX_BLOCKED = 200;

export const REPORT_REASONS = ['Hateful or abusive', 'Sexual', 'Threats or bullying', 'Something else'];

const isTag = (value) => typeof value === 'string' && /^[0-9a-f]{16}$/.test(value);

export function createConduct(storage, newId = () => globalThis.crypto.randomUUID()) {
  let saved = {};
  try { saved = JSON.parse(storage?.getItem(KEY) || '{}') ?? {}; } catch { /* start again */ }
  const state = {
    device: typeof saved.device === 'string' && saved.device.length >= 16 ? saved.device : newId(),
    agreed: Number(saved.agreed) || 0,
    blocked: (Array.isArray(saved.blocked) ? saved.blocked : [])
      .filter((b) => isTag(b?.tag)).slice(-MAX_BLOCKED)
      .map((b) => ({ tag: b.tag, name: String(b.name ?? '').slice(0, 20) || 'Miner' })),
  };
  const save = () => {
    try { storage?.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: lasts for this visit */ }
  };
  save();

  return {
    device: state.device,
    hasAgreed: () => state.agreed >= RULES_VERSION,
    agree() { state.agreed = RULES_VERSION; save(); },
    isBlocked: (tag) => state.blocked.some((b) => b.tag === tag),
    block({ tag, name }) {
      if (!isTag(tag) || state.blocked.some((b) => b.tag === tag)) return;
      state.blocked = [...state.blocked, { tag, name: name || 'Miner' }].slice(-MAX_BLOCKED);
      save();
    },
    unblock(tag) { state.blocked = state.blocked.filter((b) => b.tag !== tag); save(); },
    blocked: () => state.blocked.map((b) => ({ ...b })),
    tags: () => state.blocked.map((b) => b.tag),
  };
}
