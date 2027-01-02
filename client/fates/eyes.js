// What a fate does to the eyes: where they sit, how they wander, and how much
// light they get.
//
// The player's own head (the camera the mouse turns) is never left changed.
// Each frame is posed, drawn and put back, so nothing here can pile up.

import * as THREE from 'three';

const toward = (now, to, dt, rate = 3) => now + (to - now) * Math.min(1, dt * rate);

export function createEyes({ camera, outside, scene, sky, sun, lamp }) {
  const plainAir = scene.background.clone();
  const plainLamp = lamp.color.clone();
  const air = plainAir.clone();
  const wantAir = new THREE.Color();
  const wantLamp = new THREE.Color();
  const pale = new THREE.Color(0xbcd0ff);
  const held = { eye: 0, tilt: 0, dolly: 0, nod: 0, apart: 0, dim: 0, flicker: 0, moving: 0, pace: 0 };
  const place = new THREE.Vector3();
  const turned = new THREE.Quaternion();
  const extra = new THREE.Quaternion();
  const lean = new THREE.Euler(0, 0, 0, 'YXZ');
  const ahead = new THREE.Vector3();
  let joltAt = 0;
  let flashAt = 0;
  let thunderAt = 0;
  let flash = 0;

  return {
    /** The colour the far dark is now, for a cutscene to start from. */
    air,
    /** How far above the usual place the eyes are, never inside the rock. */
    lift(body, solidAt) {
      let up = held.eye;
      while (up > 0.05 && solidAt(Math.round(body.x), Math.round(body.y + up + 0.2), Math.round(body.z))) up -= 0.1;
      return Math.abs(up) < 0.01 ? 0 : up;
    },
    /** How far the gaze slides by itself this frame, as { yaw, pitch }. */
    slide(dt, now, { view }, pitch) {
      const t = now / 1000;
      const out = { yaw: 0, pitch: 0 };
      if (view.drift) {
        out.yaw = view.drift * dt * (0.5 * Math.sin(t * 0.61) + 0.35 * Math.sin(t * 1.73));
        out.pitch = view.drift * dt * 0.22 * Math.sin(t * 0.94);
      }
      // Something wants you to look down, or up, and pulls less once you do.
      if (view.gaze) out.pitch += view.gaze * dt * 1.5 * Math.min(1, Math.abs(Math.sign(view.gaze) * 0.95 - pitch));
      return out;
    },
    /** Ease everything along. Returns what should be felt or heard this frame. */
    ease(dt, now, { view, light }, { speed }) {
      for (const name of ['eye', 'tilt', 'dolly', 'nod', 'apart']) held[name] = toward(held[name], view[name] ?? 0, dt, 2.4);
      for (const name of ['dim', 'flicker', 'moving']) held[name] = toward(held[name], light[name] ?? 0, dt, 2);
      held.pace = toward(held.pace, Math.min(1, speed / 5), dt, 4);
      const felt = { jolt: 0, thunder: false };
      if (!view.jolt) joltAt = 0;
      else if (!joltAt) joltAt = now + 700;
      else if (now >= joltAt) { felt.jolt = view.jolt; joltAt = now + 1700 + Math.random() * 2600; }
      if (!light.flash) { flashAt = 0; thunderAt = 0; }
      else if (!flashAt) flashAt = now + 900;
      else if (now >= flashAt) {
        flash = 1;
        flashAt = now + light.flash * 1000 * (0.6 + Math.random() * 0.9);
        thunderAt = now + 180 + Math.random() * 900;
      }
      if (thunderAt && now >= thunderAt) { felt.thunder = true; thunderAt = 0; }
      flash *= Math.exp(-7 * dt);
      return felt;
    },
    /** Light the cave. `bright` is the lamp as gear and older fates leave it. */
    light(dt, now, { light }, bright) {
      const t = now / 1000;
      wantAir.copy(light.sky ? wantAir.set(light.sky) : plainAir);
      air.lerp(wantAir, Math.min(1, dt * 2));
      lamp.color.lerp(light.lamp ? wantLamp.set(light.lamp) : plainLamp, Math.min(1, dt * 2));
      const shown = 1 - held.dim;
      sky.intensity = Math.max(0.04, shown) + flash * 3.2;
      sun.intensity = 0.5 * Math.max(0.05, shown) + flash * 2;
      scene.background.copy(air).multiplyScalar(Math.max(0.08, Math.min(1, shown))).lerp(pale, Math.min(0.75, flash * 0.7));
      scene.fog.color.copy(scene.background);
      const gutter = 0.5 + 0.5 * Math.sin(t * 31) * Math.sin(t * 17.3 + 1);
      const out = Math.sin(t * 2.3) + Math.sin(t * 5.1) > 1.55 ? 0.9 : 0;
      lamp.intensity = bright * (1 - held.flicker * Math.max(out, gutter * 0.5))
        * (held.moving > 0 ? 1 + held.moving * held.pace : 1 + held.moving * held.pace * 0.9);
    },
    /** Pose the head, hand it to whoever draws, and put it back. */
    look(now, { view }, body, lift, clear, render) {
      const t = now / 1000;
      place.copy(camera.position);
      turned.copy(camera.quaternion);
      const { fov } = camera;
      camera.position.set(body.x, body.y + lift, body.z);

      const shake = view.shake ?? 0;
      const nod = held.nod ? held.nod * Math.max(0, Math.sin(t * 0.85)) ** 4 : 0;
      lean.set(
        -0.5 * nod + shake * 0.05 * Math.sin(t * 43),
        shake * 0.05 * Math.sin(t * 37 + 1),
        THREE.MathUtils.degToRad(held.tilt) * Math.sin(t * 0.9) + 0.1 * nod,
      );
      if (lean.x || lean.y || lean.z) camera.quaternion.multiply(extra.setFromEuler(lean));
      if (Math.abs(held.dolly) > 0.002) {
        camera.fov = Math.min(125, fov * (1 + held.dolly * (0.55 * Math.sin(t * 1.1) + 0.8 * held.pace)));
        camera.updateProjectionMatrix();
      }

      if (held.apart > 0.25) {
        camera.getWorldDirection(ahead);
        const back = held.apart;
        const at = clear(body.x, body.y, body.z,
          body.x - ahead.x * back - ahead.z * back * 0.28, body.y - ahead.y * back * 0.6 + back * 0.2, body.z - ahead.z * back + ahead.x * back * 0.28);
        outside.position.set(at.x, at.y, at.z);
        outside.lookAt(body.x + ahead.x * 6, body.y + ahead.y * 6, body.z + ahead.z * 6);
        outside.fov = camera.fov;
        outside.updateProjectionMatrix();
        render(outside);
      } else render(camera);

      camera.position.copy(place);
      camera.quaternion.copy(turned);
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
    /** True while the eyes are somewhere behind the body. */
    get outside() { return held.apart > 0.25; },
    reset() {
      for (const name in held) held[name] = 0;
      joltAt = flashAt = thunderAt = flash = 0;
      air.copy(plainAir);
      lamp.color.copy(plainLamp);
    },
  };
}
