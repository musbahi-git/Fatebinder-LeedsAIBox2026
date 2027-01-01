// Who else is in the cave, with a way to report or block each of them, and the
// rules people agree to before they meet anybody.

import { REPORT_REASONS } from './conduct.js';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function button(text, onClick, className = 'pause-btn') {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/**
 * crew()       people here now or heard lately: [{ id, tag, name, said }]
 * lastLine()   the last thing the cave said, or ''
 * report(what) send { id, reason, line }; resolves to a reference, or ''
 */
export function createPeople({ panel, rules, conduct, crew, lastLine, report, onBlocksChanged }) {
  const list = panel.querySelector('.people-list');
  const notes = new Map();   // what to say under a row once something has been done
  let asking = null;         // the row whose report is being written
  let answerRules = null;

  const visible = (node) => node.classList.contains('show');

  function row({ key, name, said, actions }) {
    const box = el('div', 'people-row');
    box.dataset.key = key;
    box.append(el('div', 'people-name', name));
    if (said) box.append(el('div', 'people-said', said));
    const note = notes.get(key);
    if (note) { const said = el('div', 'people-note', note); said.setAttribute('role', 'status'); box.append(said); }
    const buttons = el('div', 'people-actions');
    buttons.append(...actions);
    if (actions.length) box.append(buttons);
    return box;
  }

  function reasons(key, what) {
    return [
      ...REPORT_REASONS.map((reason) => button(reason, async () => {
        asking = null;
        notes.set(key, 'Sending your report.');
        draw();
        const reference = await report({ ...what, reason });
        notes.set(key, reference
          ? `Reported. Reference ${reference}.`
          : 'That did not send. You may have reported this already, or lost the connection.');
        draw();
      })),
      button('Cancel', () => { asking = null; draw(); }),
    ];
  }

  function draw() {
    if (!visible(panel)) return;
    list.replaceChildren();
    const people = crew();
    if (!people.length) list.append(el('p', 'setting-note', 'Nobody else is in this cave.'));
    for (const person of people) {
      const key = person.id;
      const reported = notes.has(key);
      list.append(row({
        key,
        name: person.name,
        said: person.said ? `Last said: "${person.said}"` : '',
        actions: asking === key ? reasons(key, { id: person.id }) : [
          ...(reported ? [] : [button('Report', () => { asking = key; draw(); })]),
          button('Block', () => {
            conduct.block({ tag: person.tag, name: person.name });
            onBlocksChanged();
            draw();
          }),
        ],
      }));
    }

    const line = lastLine();
    if (line) {
      const key = `cave:${line}`;
      list.append(row({
        key,
        name: 'The cave',
        said: `Last said: "${line}"`,
        actions: asking === key ? reasons(key, { line })
          : notes.has(key) ? [] : [button('Report', () => { asking = key; draw(); })],
      }));
    }

    const blocked = conduct.blocked();
    if (blocked.length) {
      list.append(el('div', 'people-heading', 'Blocked'));
      for (const person of blocked) {
        list.append(row({
          key: person.tag,
          name: person.name,
          said: '',
          actions: [button('Unblock', () => { conduct.unblock(person.tag); onBlocksChanged(); draw(); })],
        }));
      }
    }
  }

  function settleRules(agreed) {
    if (!visible(rules)) return;
    rules.classList.remove('show');
    if (agreed) conduct.agree();
    answerRules?.(agreed);
    answerRules = null;
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && api.close()) e.stopPropagation();
  }, true);
  panel.querySelector('.people-close').addEventListener('click', () => api.close());
  rules.querySelector('.rules-agree').addEventListener('click', () => settleRules(true));
  rules.querySelector('.rules-decline').addEventListener('click', () => settleRules(false));

  const api = {
    open() { asking = null; panel.classList.add('show'); draw(); panel.querySelector('.people-close').focus(); },
    /** Close whichever of the two is showing. False when neither was. */
    close() {
      if (visible(rules)) { settleRules(false); return true; }
      if (!visible(panel)) return false;
      panel.classList.remove('show');
      return true;
    },
    refresh: draw,
    forget() { notes.clear(); asking = null; api.close(); },
    /** True once the rules have been agreed to, now or on an earlier visit. */
    agreed() {
      if (conduct.hasAgreed()) return Promise.resolve(true);
      rules.classList.add('show');
      rules.querySelector('.rules-agree').focus();
      return new Promise((resolve) => { answerRules = resolve; });
    },
  };
  return api;
}
