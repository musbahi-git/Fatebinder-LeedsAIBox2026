// The fates that have hold of you, listed with the time each has left and what
// it is about to turn into.

export function createFateList(root) {
  const rows = new Map();

  function row(fate) {
    const el = document.createElement('div');
    el.className = 'hud-fate';
    const name = document.createElement('div');
    name.className = 'hud-fate-name';
    name.textContent = fate.label;
    const left = document.createElement('div');
    left.className = 'hud-fate-left';
    const bar = document.createElement('i');
    left.append(bar);
    el.append(name, left);
    if (fate.nextLabel) {
      const then = document.createElement('div');
      then.className = 'hud-fate-then';
      then.textContent = `then ${fate.nextLabel}`;
      el.append(then);
    }
    root.append(el);
    return { el, bar, shown: '' };
  }

  return {
    draw(fates, now) {
      const here = new Set(fates.map((fate) => fate.id));
      for (const [id, { el }] of rows) if (!here.has(id)) { el.remove(); rows.delete(id); }
      for (const fate of fates) {
        if (!rows.has(fate.id)) rows.set(fate.id, row(fate));
        const each = rows.get(fate.id);
        const share = Math.max(0, (fate.until - now) / (fate.until - fate.from)).toFixed(2);
        if (each.shown === share) continue;
        each.shown = share;
        each.bar.style.transform = `scaleX(${share})`;
      }
    },
  };
}
