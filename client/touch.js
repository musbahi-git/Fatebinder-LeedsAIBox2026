// Playing by thumb.
//
// The left side of the screen is a stick that appears wherever the thumb
// lands; pushing it to the rim sprints. The rest of the screen turns the view,
// and a quick tap there strikes once. Buttons hold the pick, jump and crouch.
// Each finger is followed on its own, so walking, looking and digging work
// together.

const STICK_REACH = 52;      // px from where the thumb landed to the rim
const DEAD_ZONE = 0.18;
const SPRINT_AT = 0.94;
const TAP_TIME = 220;        // ms
const TAP_DRIFT = 9;         // px

/** Where a thumb is pushing: forward and side from -1 to 1, and whether to run. */
export function readStick(dx, dy, reach = STICK_REACH) {
  const length = Math.hypot(dx, dy);
  const push = Math.min(1, length / reach);
  if (push < DEAD_ZONE) return { forward: 0, side: 0, sprint: false };
  // "|| 0" turns a negative zero into a plain one.
  return { forward: (-dy / length) * push || 0, side: (dx / length) * push || 0, sprint: push >= SPRINT_AT };
}

/** A short press that hardly moved. */
export function isTap(held, drift) {
  return held <= TAP_TIME && drift <= TAP_DRIFT;
}

/**
 * Wire the overlay up. Every callback is optional to call at any time; the
 * game decides whether it means anything right now.
 */
export function createTouch(root, { onStick, onLook, onTap, onMine, onJump, onCrouch, onMenu }) {
  const knob = root.querySelector('.touch-stick');
  const fingers = new Map();

  const begin = (target, handlers) => {
    target.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse') return;
      // Also stops the browser from sending a made-up mouse click afterwards.
      event.preventDefault();
      target.setPointerCapture(event.pointerId);
      const finger = {
        x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY,
        at: event.timeStamp, drift: 0, handlers,
      };
      fingers.set(event.pointerId, finger);
      handlers.down?.(finger);
    });
    target.addEventListener('pointermove', (event) => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      const dx = event.clientX - finger.x;
      const dy = event.clientY - finger.y;
      finger.x = event.clientX;
      finger.y = event.clientY;
      finger.drift = Math.max(finger.drift, Math.hypot(finger.x - finger.startX, finger.y - finger.startY));
      handlers.move?.(finger, dx, dy);
    });
    for (const type of ['pointerup', 'pointercancel']) {
      target.addEventListener(type, (event) => {
        const finger = fingers.get(event.pointerId);
        if (!finger) return;
        fingers.delete(event.pointerId);
        handlers.up?.(finger, type === 'pointerup' ? event.timeStamp - finger.at : Infinity);
      });
    }
  };

  const button = (name, down, up) => {
    const element = root.querySelector(`[data-touch="${name}"]`);
    begin(element, {
      down: () => { element.classList.add('held'); down(); },
      up: () => { element.classList.remove('held'); up?.(); },
    });
    return element;
  };

  begin(root.querySelector('.touch-walk'), {
    down: (finger) => {
      knob.style.left = `${finger.startX}px`;
      knob.style.top = `${finger.startY}px`;
      knob.classList.add('held');
    },
    move: (finger) => {
      const dx = finger.x - finger.startX;
      const dy = finger.y - finger.startY;
      const scale = Math.min(1, STICK_REACH / Math.max(1, Math.hypot(dx, dy)));
      knob.style.setProperty('--dx', `${dx * scale}px`);
      knob.style.setProperty('--dy', `${dy * scale}px`);
      onStick(readStick(dx, dy));
    },
    up: () => {
      knob.classList.remove('held');
      knob.style.setProperty('--dx', '0px');
      knob.style.setProperty('--dy', '0px');
      onStick(readStick(0, 0));
    },
  });
  begin(root.querySelector('.touch-look'), {
    move: (_finger, dx, dy) => onLook(dx, dy),
    up: (finger, held) => { if (isTap(held, finger.drift)) onTap(); },
  });
  button('mine', () => onMine(true), () => onMine(false));
  button('jump', () => onJump(true), () => onJump(false));
  button('menu', () => {}, onMenu);
  let crouched = false;
  const crouch = button('crouch', () => {
    crouched = !crouched;
    crouch.classList.toggle('on', crouched);
    onCrouch(crouched);
  });

  return {
    /** Let go of everything, as if every finger had lifted. */
    release() {
      for (const finger of fingers.values()) finger.handlers.up?.(finger, Infinity);
      fingers.clear();
      crouched = false;
      crouch.classList.remove('on');
    },
  };
}
