// Models for the things the cave puts in front of you.
//
// Everything here is built from primitives at runtime. There are no downloaded
// assets to fail, no licences to track, and nothing to load before the first
// frame. The shapes are deliberately low and blocky so they sit in a voxel
// world without looking pasted on.

import * as THREE from 'three';

const SKIN = 0xd7a06f;
const CLOTH = 0x6d3a26;
const CLOTH_DARK = 0x3c2119;
const IRON = 0x8f98a3;
const IRON_DARK = 0x4a5058;
const LAMP = 0xffd9a1;
const GEM = 0x63e6ff;

function lambert(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, ...extra });
}

function box(w, h, d, material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

/**
 * A miner, roughly one and a half blocks tall, with a helmet lamp and a name
 * above their head. Returned as a group; userData.parts holds the limbs so the
 * walk cycle can move them.
 */
export function createMinerModel(name = 'Miner') {
  const group = new THREE.Group();
  const cloth = lambert(CLOTH);
  const dark = lambert(CLOTH_DARK);
  const skin = lambert(SKIN);
  const metal = lambert(IRON_DARK);

  const torso = box(0.66, 0.82, 0.38, cloth);
  torso.position.y = 1.03;
  group.add(torso);

  const belt = box(0.7, 0.12, 0.42, dark);
  belt.position.y = 0.66;
  group.add(belt);

  const head = box(0.46, 0.42, 0.44, skin);
  head.position.y = 1.64;
  group.add(head);

  // Two quiet eyes, so a close cutscene shot has a face to read.
  for (const side of [-1, 1]) {
    const eye = box(0.08, 0.07, 0.03, lambert(0x1a1210));
    eye.position.set(side * 0.11, 1.68, -0.225);
    group.add(eye);
  }

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2),
    lambert(0x2c2d33),
  );
  helmet.position.y = 1.78;
  helmet.scale.y = 0.78;
  group.add(helmet);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 12), lambert(0x222329));
  brim.position.y = 1.78;
  group.add(brim);

  const lamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8),
    lambert(LAMP, { emissive: 0xffa53d, emissiveIntensity: 1.4 }),
  );
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, 1.88, -0.345);
  group.add(lamp);

  const armL = new THREE.Group();
  const armR = new THREE.Group();
  for (const [pivot, side] of [[armL, -1], [armR, 1]]) {
    const arm = box(0.17, 0.68, 0.19, cloth);
    arm.position.y = -0.29;
    const hand = box(0.16, 0.15, 0.18, skin);
    hand.position.y = -0.67;
    pivot.add(arm, hand);
    pivot.position.set(side * 0.46, 1.35, 0);
    group.add(pivot);
  }

  const legL = new THREE.Group();
  const legR = new THREE.Group();
  for (const [pivot, side] of [[legL, -1], [legR, 1]]) {
    const leg = box(0.22, 0.62, 0.25, dark);
    leg.position.y = -0.31;
    const boot = box(0.25, 0.16, 0.33, metal);
    boot.position.set(0, -0.65, -0.04);
    pivot.add(leg, boot);
    pivot.position.set(side * 0.18, 0.64, 0);
    group.add(pivot);
  }

  // A soft disc under the feet keeps other players readable against dark rock.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  let tag = null;
  if (typeof document !== 'undefined') {
    tag = makeNameTag(name);
    tag.position.y = 2.22;
    group.add(tag);
  }

  group.userData.parts = { head, armL, armR, legL, legR, lamp, tag };
  group.name = `miner:${name}`;
  group.userData.phase = Math.random() * Math.PI * 2;
  group.userData.speed = 0;

  return group;
}

function makeNameTag(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = '600 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(18, 14, 220, 36);
  ctx.fillStyle = '#ffd9a8';
  ctx.fillText(String(name || 'Miner').slice(0, 18), 128, 33);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthWrite: false,
  }));
  sprite.scale.set(0.95, 0.24, 1);
  return sprite;
}

/** Swing the limbs of a miner. speed is in blocks per second. */
export function animateMiner(model, dt, speed = 0) {
  const parts = model?.userData?.parts;
  if (!parts) return;
  const moving = Math.min(1, speed / 4.5);
  model.userData.phase += dt * (2.2 + Math.min(speed, 9) * 1.5);
  const phase = model.userData.phase;
  const amp = moving * 0.62;
  parts.legL.rotation.x = Math.sin(phase) * amp;
  parts.legR.rotation.x = -Math.sin(phase) * amp;
  parts.armL.rotation.x = -Math.sin(phase) * amp * 0.8;
  parts.armR.rotation.x = Math.sin(phase) * amp * 0.8;
  parts.head.rotation.y = Math.sin(phase * 0.31) * 0.08 * (1 - moving);
  model.userData.speed = speed;
}

/**
 * The pick in the player's hands. The head gets heavier and brighter as the
 * deeds pay out, so earned gear is visible without opening a menu.
 */
export function createPickaxe(gearNames = []) {
  const group = new THREE.Group();
  const tier = Math.min(3, Array.isArray(gearNames) ? gearNames.length : 0);

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.045, 0.92, 8),
    lambert(0x6b4226),
  );
  handle.position.y = -0.18;
  group.add(handle);

  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.26, 8),
    lambert(0x2a1a12),
  );
  grip.position.y = -0.55;
  group.add(grip);

  const headMat = tier >= 3
    ? lambert(0xffd27a, { emissive: 0x6b3c00, emissiveIntensity: 0.45 })
    : tier === 2
      ? lambert(0xb9c6d4)
      : lambert(IRON);
  const head = box(0.4 - tier * 0.03, 0.13, 0.14, headMat);
  head.position.y = 0.3;
  group.add(head);

  for (const side of [-1, 1]) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 4), headMat);
    spike.rotation.z = side * -Math.PI / 2;
    spike.position.set(side * 0.32, 0.3, 0);
    group.add(spike);
  }

  // A hand and a cuff, so the pick is held rather than floating.
  const hand = box(0.14, 0.16, 0.15, lambert(SKIN));
  hand.position.set(0.01, -0.49, 0.01);
  group.add(hand);
  const cuff = box(0.19, 0.3, 0.19, lambert(CLOTH_DARK));
  cuff.position.set(0.03, -0.72, 0.04);
  group.add(cuff);

  if (tier >= 2) {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      lambert(GEM, { emissive: 0x1d7d92, emissiveIntensity: 0.8 }),
    );
    gem.position.set(-0.16, 0.33, 0.11);
    group.add(gem);
  }

  group.traverse((child) => { child.frustumCulled = false; });
  group.scale.setScalar(0.55);
  group.userData.restRotation = new THREE.Euler(-0.24, 0.4, 0.38);
  group.userData.swing = 0;
  return group;
}

/** Start a swing; the render loop eases it back to rest. */
export function swingPickaxe(pickaxe) {
  if (pickaxe) pickaxe.userData.swing = Math.min(1, (pickaxe.userData.swing || 0) + 1);
}

/** Advance a pickaxe swing and apply it to the model's rotation. */
export function animatePickaxe(pickaxe, dt, now = 0) {
  if (!pickaxe) return;
  const swing = Math.max(0, (pickaxe.userData.swing || 0) - dt * 5.2);
  pickaxe.userData.swing = swing;
  const rest = pickaxe.userData.restRotation;
  const idle = Math.sin(now * 0.0016) * 0.012;
  pickaxe.rotation.set(
    rest.x - swing * 1.35,
    rest.y + swing * 0.28,
    rest.z + idle + swing * 0.18,
  );
  pickaxe.position.set(0.46, -0.42 + swing * 0.05, -0.62 + swing * 0.08);
}

/** Free the GPU resources of a generated model. */
export function disposeModel(root) {
  if (!root) return;
  root.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (mat.map) mat.map.dispose();
        mat.dispose();
      }
    }
  });
}
