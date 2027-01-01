// The line to the model that reads answers.
//
// The model lives on the game server, so the same page works on anything with
// a browser: nothing to download and nothing for the player's machine to run.
// A question goes out on the game's own socket with a number on it and the
// reply comes back with the same number. Every path ends: no socket, a lost
// socket or a slow reply all resolve to null, and the weaver falls back to
// keywords.

const PATIENCE_MS = 5000;

export function createReader({ send, patience = PATIENCE_MS }) {
  const waiting = new Map();
  let lastId = 0;

  const settle = (id, value) => {
    const entry = waiting.get(id);
    if (!entry) return;
    waiting.delete(id);
    clearTimeout(entry.timer);
    entry.resolve(value);
  };

  return {
    /** What a text means, as { families, poles }, or null. Never rejects. */
    read(text) {
      return new Promise((resolve) => {
        const id = (lastId += 1);
        waiting.set(id, { resolve, timer: setTimeout(() => settle(id, null), patience) });
        if (!send({ ReadAnswer: { id, text } })) settle(id, null);
      });
    },
    /** Hand over an AnswerRead message from the server. */
    receive({ id, families, poles }) {
      settle(id, { families: families ?? {}, poles: poles ?? {} });
    },
    /** The socket is gone; nothing still waiting is going to be answered. */
    drop() {
      for (const id of [...waiting.keys()]) settle(id, null);
    },
  };
}
