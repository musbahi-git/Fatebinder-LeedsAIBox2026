// The web: every fate there is, and the threads between them.
//
// It hangs in the pause menu. A fate lights up the first time it has hold of
// you, its thread to the next one shows once both are known, and the whole
// thing is remembered on this machine.

import { FAMILIES, poleByKey } from '../fate/effects.js';

const SVG = 'http://www.w3.org/2000/svg';
const WIDE = 640;
const HIGH = 430;

/**
 * Where every fate hangs: five rings, each fate beside the ones that lead to
 * it. Pure, so it can be tested.
 */
export function layWeb(families = FAMILIES) {
  const next = new Map(families.flatMap((f) => f.poles.map((p) => [`${f.id}:${p.id}`, p.then])));
  const before = new Map([...next.keys()].map((key) => [key, []]));
  for (const [key, to] of next) before.get(to)?.push(key);

  // Hang what leads to a fate straight after it, so most threads are short.
  const order = [];
  const hung = new Set();
  const hang = (key) => {
    if (hung.has(key)) return;
    hung.add(key);
    order.push(key);
    for (const other of before.get(key)) hang(other);
  };
  for (const start of next.keys()) {
    // Follow the thread until it comes back on itself, and begin there.
    const walked = new Set();
    let key = start;
    while (next.has(key) && !walked.has(key) && !hung.has(key)) { walked.add(key); key = next.get(key); }
    hang(walked.has(key) ? key : start);
  }

  const places = new Map();
  order.forEach((key, i) => {
    const angle = (i / order.length) * Math.PI * 2 - Math.PI / 2;
    const ring = 0.34 + 0.64 * (((i * 2) % 5) / 4);
    places.set(key, { x: WIDE / 2 + Math.cos(angle) * ring * (WIDE / 2 - 12), y: HIGH / 2 + Math.sin(angle) * ring * (HIGH / 2 - 12) });
  });
  return { places, threads: [...next].filter(([, to]) => places.has(to)) };
}

const make = (name, attributes) => {
  const el = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
};

export function createWeb(root, store) {
  const known = new Set((Array.isArray(store.read()) ? store.read() : []).filter((key) => poleByKey(key)));
  const total = FAMILIES.length * 2;
  const note = root.querySelector('.web-note');
  const count = root.querySelector('.web-count');
  const dots = new Map();
  const lines = [];

  function tell(key) {
    const pole = poleByKey(key);
    if (!known.has(key)) { note.textContent = 'Not found yet.'; return; }
    const then = poleByKey(pole.then);
    const does = typeof pole.does === 'function' ? pole.does(0.66) : pole.does ?? pole.note;
    note.replaceChildren(
      Object.assign(document.createElement('b'), { textContent: pole.label }),
      ` ${does}${then ? ` It can turn into ${known.has(pole.then) ? then.label : 'something you have not met'}.` : ''}`,
    );
  }

  function draw() {
    const { places, threads } = layWeb();
    const svg = make('svg', { viewBox: `0 0 ${WIDE} ${HIGH}`, role: 'img', 'aria-label': 'The web of fates' });
    for (let ring = 1; ring <= 5; ring += 1) {
      const points = Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return `${(WIDE / 2 + Math.cos(a) * (ring / 5) * (WIDE / 2 - 4)).toFixed(1)},${(HIGH / 2 + Math.sin(a) * (ring / 5) * (HIGH / 2 - 4)).toFixed(1)}`;
      });
      svg.append(make('polygon', { points: points.join(' '), class: 'web-ring' }));
    }
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      svg.append(make('line', { x1: WIDE / 2, y1: HIGH / 2, x2: WIDE / 2 + Math.cos(a) * (WIDE / 2 - 4), y2: HIGH / 2 + Math.sin(a) * (HIGH / 2 - 4), class: 'web-ring' }));
    }
    for (const [from, to] of threads) {
      const a = places.get(from), b = places.get(to);
      const mid = { x: (a.x + b.x) / 2 * 0.82 + WIDE * 0.09, y: (a.y + b.y) / 2 * 0.82 + HIGH * 0.09 };
      const line = make('path', { d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${mid.x.toFixed(1)} ${mid.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`, class: 'web-thread' });
      lines.push({ line, from, to });
      svg.append(line);
    }
    for (const [key, at] of places) {
      const dot = make('circle', { cx: at.x.toFixed(1), cy: at.y.toFixed(1), r: 4, class: 'web-dot' });
      // A wider target than the dot, so a thumb can find it.
      const reach = make('circle', { cx: at.x.toFixed(1), cy: at.y.toFixed(1), r: 10, class: 'web-reach', 'data-fate': key });
      dots.set(key, dot);
      svg.append(dot, reach);
    }
    const pick = (event) => { const key = event.target.dataset?.fate; if (key) tell(key); };
    svg.addEventListener('pointerover', pick);
    svg.addEventListener('pointerdown', pick);
    root.querySelector('.web-map').replaceChildren(svg);
  }

  return {
    found(key) {
      if (known.has(key) || !poleByKey(key)) return false;
      known.add(key);
      store.write([...known]);
      return true;
    },
    get size() { return known.size; },
    /** Bring the picture up to date. `held` is what has hold of you now. */
    show(held = []) {
      if (!dots.size) draw();
      count.textContent = `${known.size} of ${total} fates found`;
      for (const [key, dot] of dots) {
        dot.classList.toggle('known', known.has(key));
        dot.classList.toggle('held', held.includes(key));
      }
      for (const { line, from, to } of lines) line.classList.toggle('known', known.has(from) && known.has(to));
      if (held.length) tell(held[held.length - 1]);
      else note.textContent = known.size ? 'Touch one to see what it did.' : 'Answer the cave and they light up here.';
    },
  };
}
