// client/main.js — Fatebinder browser client
//
// The cave asks; the player answers; the server works out what the answer means
// and a consequence is woven for someone in the room. There is no third-party
// service in the loop.

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { weaveFate } from '../fate/weaver.js';
import { createReader } from '../fate/reader.js';
import { createTouch } from './touch.js';
import { createConduct } from './conduct.js';
import { createPeople } from './people.js';
import {
  createProgress, currentDeed, gearFrom, noteEvent, progressLabel,
  progressTowards, rewardNames,
} from '../fate/deeds.js';
import {
  createBodyState, stepBody, applyImpulse, speedOf, carry, DEFAULTS as GAIT,
} from './physics.js';
import { createFates } from './fates/index.js';
import { createPushMemory, forgetPushes, pushBody } from './fates/push.js';
import { createLedger } from './fates/ledger.js';
import { createFateList } from './fates/list.js';
import { createEyes } from './fates/eyes.js';
import { createWeb } from './web.js';
import { readAnswer } from '../fate/reading.js';
import {
  narrate, witnessNarration, hiddenNarration, shouldTellSource, quoteAnswer, turnNarration,
} from '../fate/voice.js';
import {
  createMinerModel, animateMiner, createPickaxe, animatePickaxe, swingPickaxe, disposeModel,
} from './models.js';
import { createVoxelMaterials } from './blocks.js';
import { castRay, meshChunk, UNKNOWN } from './mesher.js';
import { createPacer } from './pace.js';
import { cutsceneFor } from '../fate/cutscenes.js';
import {
  unlockAudio, setVolume, setVoiceEnabled, playSound, startAmbience, stopAmbience,
  setHeartbeat, speakCave, hushCave, restAudio, audioStatus, setFateSound, setFateWalking,
} from './audio.js';
import {
  PUBLIC_CAVE, cleanCaveName, cleanPlayerName, randomPlayerName, soloRoom, roomLabel, retryDelay,
} from './session.js';

const CFG = window.FATEBINDER_CONFIG ?? {};

// ─────────────────────────────────────────────────────────────
//  GLOBAL STATE
// ─────────────────────────────────────────────────────────────
let ws             = null;
let session        = null;   // { mode, room, url } for the cave we are in, or heading to
let myId           = null;
let myName         = randomPlayerName();
let otherPlayers   = {};
let lastReading    = null;   // how the last answer was understood: model or keywords
const otherVoices  = {};   // the last thing each teammate said to the cave
let chunks         = {};
const CHUNK_SIZE   = 16;

let oreCount        = 0;
// The cave's list of small tasks, and the gear earned from it so far.
let deedProgress    = createProgress();
let gear            = gearFrom(deedProgress);
let spawnY          = null;
let deedClock       = 0;
let dilemmaActive   = false;   // true while fate modal is shown
let currentQuestion = '';       // question text for the active modal
let pendingFateQuestion = null; // question the weaver wrote for the next prompt
let pendingFateChoices  = null; // its answers, if it supplied any
let moralHistory    = [];       // local cache of past questions/answers
let fateChronicle   = [];       // every fate woven this session, in order
let cutsceneActive  = false;    // true while a cinematic holds the screen
let cutsceneSpec    = null;
let cutsceneStarted = 0;
let cutsceneVoice   = '';

// ─────────────────────────────────────────────────────────────
//  THREE.JS SETUP
// ─────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x440000);
scene.fog        = new THREE.Fog(0x440000, 12, 70);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
// A second camera for cutscenes, so a cinematic never fights the body camera.
const cineCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
// A soft key light riding with the cutscene camera, so the body reads against
// the rock instead of turning into a dark slab.
const cineLight = new THREE.PointLight(0xffd9b0, 0, 22, 1.3);
cineLight.position.set(0.95, 1.15, 0.05);
cineCamera.add(cineLight);
scene.add(cineCamera);

function openRenderer() {
  try {
    return new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    // Nothing below can run without it, so say what is wrong before stopping.
    for (const id of ['start-solo', 'start-crew']) document.getElementById(id).disabled = true;
    document.getElementById('start-status').textContent =
      'The cave cannot be drawn here. Turn on hardware acceleration in your browser settings, or update your graphics driver, then try again.';
    throw error;
  }
}

const renderer = openRenderer();
const pacer = createPacer();

// Sharp on a dense screen, without asking a laptop to fill every last pixel.
function drawAt(scale) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * scale);
}
drawAt(1);
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const skyLight = new THREE.HemisphereLight(0xff6600, 0x440000, 1.0);
scene.add(skyLight);
const dirLight = new THREE.DirectionalLight(0xffffff, 0.5);
dirLight.position.set(10, 20, 10);
scene.add(dirLight);

// A lamp on the player, so rock close enough to mine is always readable.
const helmetLight = new THREE.PointLight(0xffd2a1, 1.6, 26, 1.6);
helmetLight.position.set(0.2, 0.1, 0);
camera.add(helmetLight);

// The pick in your hands, replaced whenever a deed pays out a better one.
let pickaxe = createPickaxe([]);
pickaxe.name = 'held-pickaxe';
pickaxe.visible = false;
camera.add(pickaxe);

// The body the cutscenes see. In first person you never see your own miner,
// so this stands in for you whenever the camera steps outside your eyes.
const selfModel = createMinerModel(myName);
selfModel.name = 'self-body';
selfModel.visible = false;
// You know your own name; keep it out of your cutscenes.
if (selfModel.userData.parts.tag) selfModel.userData.parts.tag.visible = false;
scene.add(selfModel);

scene.add(camera);

// What a fate does to where you look from and how much light there is.
const eyes = createEyes({ camera, outside: cineCamera, scene, sky: skyLight, sun: dirLight, lamp: helmetLight });

/** One named slot of this browser's storage, or nothing where that is blocked. */
function storageFor(name) {
  const key = `fatebinder.${name}.v1`;
  return {
    read: () => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    write: (value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
  };
}

// ─────────────────────────────────────────────────────────────
//  PLAYER SETTINGS
//  Kept in localStorage so the cave feels the same on the next visit. Bad or
//  missing values fall back to the defaults rather than breaking the controls.
// ─────────────────────────────────────────────────────────────
const SETTINGS_KEY = 'fatebinder.settings.v1';
const DEFAULT_SETTINGS = {
  sensitivity: 1,
  fov: 75,
  invertY: false,
  volume: 0.8,
  voice: true,
  // Softer shaking, flicker and roll for anyone those make ill.
  calm: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
  name: '',
  cave: '',
};

function clampNumber(value, lo, hi, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return {
      sensitivity: clampNumber(raw.sensitivity, 0.35, 2.2, DEFAULT_SETTINGS.sensitivity),
      fov: clampNumber(raw.fov, 65, 100, DEFAULT_SETTINGS.fov),
      invertY: raw.invertY === true,
      volume: clampNumber(raw.volume, 0, 1, DEFAULT_SETTINGS.volume),
      voice: typeof raw.voice === 'boolean' ? raw.voice : DEFAULT_SETTINGS.voice,
      calm: typeof raw.calm === 'boolean' ? raw.calm : DEFAULT_SETTINGS.calm,
      name: cleanPlayerName(raw.name),
      cave: cleanCaveName(raw.cave),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let settings = loadSettings();

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ }
}

const controls = new PointerLockControls(camera, document.body);
const instructions = document.getElementById('instructions');
const pausePanel = document.getElementById('pause');
let hasStarted = false;
let resumeAfterDilemma = false;
setVolume(settings.volume);
setVoiceEnabled(settings.voice);

// Look is handled here rather than by PointerLockControls so sensitivity and
// inverted pitch are independent, and so a fate can turn the view inside out
// without touching the player's own settings.
const LOOK_BASE = 0.00215;
const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function turnView(dx, dy, base = LOOK_BASE) {
  if (!controls.isLocked || cutsceneActive || dilemmaActive) return false;
  const scale = base * settings.sensitivity * fateMods.sense
    * (fateMods.invertLook ? -1 : 1);
  lookEuler.setFromQuaternion(camera.quaternion);
  lookEuler.y -= dx * scale;
  lookEuler.x -= dy * scale * (settings.invertY ? -1 : 1);
  const limit = Math.PI / 2 - 0.01;
  lookEuler.x = Math.max(-limit, Math.min(limit, lookEuler.x));
  camera.quaternion.setFromEuler(lookEuler);
  return true;
}

document.addEventListener('mousemove', (e) => {
  // PointerLockControls listens too, and must not turn the view as well.
  if (touching || turnView(e.movementX, e.movementY)) e.stopImmediatePropagation();
}, true);

// ─────────────────────────────────────────────────────────────
//  TOUCH
//  Whatever pressed the last button decides: a finger plays by thumb, a mouse
//  plays with the pointer locked. A phone has no pointer to lock, so "locked"
//  there only means the cave is being played.
// ─────────────────────────────────────────────────────────────
const TOUCH_LOOK = 0.0052;
let touching = false;
const stick = { forward: 0, side: 0, sprint: false };

function setTouching(on) {
  touching = on;
  document.body.classList.toggle('touch', on);
  fitInterface();
  document.querySelector('.cutscene-skip').textContent = on ? 'Tap to skip' : 'Any key to skip';
}
// Some Android phones report their glass as a stylus, which fails the usual
// question about a coarse pointer, so one that can be touched is taken at its word.
setTouching(window.matchMedia?.('(hover: none) and (pointer: coarse)').matches === true
  || (/Android/.test(navigator.userAgent) && navigator.maxTouchPoints > 0));

document.addEventListener('pointerdown', (e) => {
  if (!controls.isLocked) setTouching(e.pointerType !== 'mouse');
  else if (touching && cutsceneActive) endCutscene();
}, true);

const lockPointer = controls.lock.bind(controls);
controls.lock = () => {
  if (!touching) { lockPointer(); return; }
  if (controls.isLocked) return;
  controls.isLocked = true;
  controls.dispatchEvent({ type: 'lock' });
};
controls.unlock = () => {
  if (document.pointerLockElement) { document.exitPointerLock(); return; }
  if (!controls.isLocked) return;
  controls.isLocked = false;
  controls.dispatchEvent({ type: 'unlock' });
};

const touch = createTouch(document.getElementById('touch'), {
  onStick: (pushed) => Object.assign(stick, pushed),
  onLook: (dx, dy) => turnView(dx, dy, TOUCH_LOOK),
  onTap: () => mineAtCrosshair(),
  onMine: (held) => (held ? startMining() : stopMining()),
  onJump: (held) => {
    if (held && controls.isLocked) jumpQueued = true;
    jumpHeld = held;
  },
  onCrouch: (on) => { crouchHeld = on; },
  onMenu: () => controls.unlock(),
});

// A phone that locks, or a player who switches app, has walked away. A mouse
// loses its lock by itself when that happens.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && touching) controls.unlock();
  restAudio(document.hidden);
});

function syncSettingsUI() {
  const sens = document.getElementById('set-sens');
  const sensVal = document.getElementById('set-sens-val');
  const fov = document.getElementById('set-fov');
  const fovVal = document.getElementById('set-fov-val');
  const invert = document.getElementById('set-invert');
  if (sens) sens.value = String(settings.sensitivity);
  if (sensVal) sensVal.textContent = settings.sensitivity.toFixed(2);
  if (fov) fov.value = String(settings.fov);
  if (fovVal) fovVal.textContent = `${Math.round(settings.fov)}°`;
  if (invert) invert.checked = settings.invertY;
  const vol = document.getElementById('set-volume');
  if (vol) vol.value = String(settings.volume);
  document.getElementById('set-volume-val').textContent = `${Math.round(settings.volume * 100)}%`;
  document.getElementById('set-voice').checked = settings.voice;
  document.getElementById('set-calm').checked = settings.calm;
}

document.getElementById('set-sens')?.addEventListener('input', (e) => {
  settings.sensitivity = clampNumber(e.target.value, 0.35, 2.2, 1);
  saveSettings();
  syncSettingsUI();
});
document.getElementById('set-fov')?.addEventListener('input', (e) => {
  settings.fov = clampNumber(e.target.value, 65, 100, 75);
  saveSettings();
  syncSettingsUI();
  refreshFateStatics();
});
document.getElementById('set-invert')?.addEventListener('change', (e) => {
  settings.invertY = e.target.checked;
  saveSettings();
});
document.getElementById('set-volume').addEventListener('input', (e) => {
  settings.volume = clampNumber(e.target.value, 0, 1, DEFAULT_SETTINGS.volume);
  setVolume(settings.volume);
  saveSettings();
  syncSettingsUI();
});
document.getElementById('set-volume').addEventListener('change', () => playSound('ore'));
document.getElementById('set-voice').addEventListener('change', (e) => {
  settings.voice = e.target.checked;
  setVoiceEnabled(settings.voice);
  saveSettings();
});
document.getElementById('set-calm').addEventListener('change', (e) => {
  settings.calm = e.target.checked;
  saveSettings();
  recomputeFates();
});
document.getElementById('pause-resume').addEventListener('click', () => controls.lock());
document.getElementById('pause-leave').addEventListener('click', () => leaveCave());
const quitButton = document.getElementById('pause-quit');
quitButton.hidden = CFG.DESKTOP !== true;
quitButton.addEventListener('click', () => window.close());

// ─────────────────────────────────────────────────────────────
//  THE WAY IN
//  Nothing is contacted until somebody chooses a cave. A hosted server sleeps
//  when it is empty and can take a minute to wake, so the start screen says so
//  and lets the player in the moment the rock has arrived.
// ─────────────────────────────────────────────────────────────
const startName = document.getElementById('start-name');
const startCave = document.getElementById('start-cave');
const startStatus = document.getElementById('start-status');
const startButtons = [document.getElementById('start-solo'), document.getElementById('start-crew')];
const startGo = document.getElementById('start-go');
let entering = false;
let enteringSince = 0;
startName.value = settings.name;
startCave.value = settings.cave;

function setEntering(on, message = '') {
  entering = on;
  document.body.classList.toggle('entering', on);
  for (const button of startButtons) button.disabled = on;
  startStatus.textContent = message;
}

async function enterCave(mode) {
  if (entering) return;
  unlockAudio();
  if (mode === 'crew' && !await people.agreed()) return;
  // Browser bars take half the height of a phone on its side. The Android app
  // has none.
  if (touching && !document.fullscreenElement && !CFG.APP) {
    document.documentElement.requestFullscreen?.()
      .then(() => screen.orientation?.lock?.('landscape'))
      .catch(() => { /* not allowed here; it plays fine in a window */ });
  }
  settings.name = cleanPlayerName(startName.value);
  settings.cave = cleanCaveName(startCave.value);
  saveSettings();
  myName = settings.name || myName;

  const alone = mode === 'solo';
  session = {
    mode,
    room: alone ? soloRoom() : (settings.cave || PUBLIC_CAVE),
    url: (alone && CFG.SOLO_WS_URL) || CFG.WS_URL || defaultServerUrl(),
  };
  startGo.hidden = true;
  enteringSince = performance.now();
  setEntering(true, 'Opening the cave.');
  resetRun();
  retries = 0;
  connect();
}

// Called from the render loop once there is ground to stand on.
function caveIsReady() {
  setEntering(false);
  hasStarted = true;
  // Browsers only hand over the mouse shortly after a click. If waking the
  // server took longer than that, ask for one more.
  if (touching || navigator.userActivation?.isActive !== false) controls.lock();
  setTimeout(() => {
    if (controls.isLocked || !session || pausePanel.classList.contains('show')) return;
    startStatus.textContent = 'The cave is open.';
    startGo.hidden = false;
    startGo.focus();
  }, 400);
}

function leaveCave() {
  session = null;
  hasStarted = false;
  const socket = ws;
  ws = null;
  socket?.close();
  resetRun();
  stopAmbience();
  pausePanel.classList.remove('show');
  startGo.hidden = true;
  setEntering(false);
  instructions.style.display = 'flex';
}

/**
 * One step back, for the button every Android phone has. False when there is
 * nowhere further back to go and the app should be put away instead.
 */
window.fatebinderBack = () => {
  if (people.close()) return true;
  if (dilemmaActive) return false;
  if (cutsceneActive) { endCutscene(); return true; }
  if (controls.isLocked) { controls.unlock(); return true; }
  if (pausePanel.classList.contains('show')) { controls.lock(); return true; }
  if (session) { leaveCave(); return true; }
  return false;
};

startButtons[0].addEventListener('click', () => enterCave('solo'));
startButtons[1].addEventListener('click', () => enterCave('crew'));
startGo.addEventListener('click', () => { unlockAudio(); controls.lock(); });
startName.addEventListener('keydown', (e) => { if (e.key === 'Enter') enterCave('solo'); });
startCave.addEventListener('keydown', (e) => { if (e.key === 'Enter') enterCave('crew'); });

controls.addEventListener('lock', () => {
  instructions.style.display = 'none';
  pausePanel.classList.remove('show');
  document.body.classList.add('playing');
  startGo.hidden = true;
  if (pickaxe) pickaxe.visible = spawned && !cutsceneActive;
  startStatus.textContent = '';
  people.close();
  startAmbience();
  // The line can drop while nobody is playing, a phone put away in a pocket
  // most of all. Coming back is the moment to pick it up again.
  if (session && ws?.readyState === WebSocket.CLOSED) { retries = 0; connect(); }
});
controls.addEventListener('unlock', () => {
  document.body.classList.remove('playing');
  touch.release();
  if (pickaxe) pickaxe.visible = false;
  if (cutsceneActive) endCutscene();

  // A fate question unlocks the mouse so it can be answered. That is not a
  // pause, so neither the menu nor the start screen should appear over it.
  if (dilemmaActive) {
    instructions.style.display = 'none';
    pausePanel.classList.remove('show');
    return;
  }
  clearHeldInput();
  if (hasStarted) {
    instructions.style.display = 'none';
    pausePanel.classList.add('show');
    fateWeb.show(ledger.list.map((fate) => fate.key));
    document.getElementById('pause-cave').textContent = session ? roomLabel(session) : '';
    document.getElementById('pause-resume')?.focus();
  } else {
    instructions.style.display = 'flex';
    pausePanel.classList.remove('show');
  }
});

syncSettingsUI();

// ─────────────────────────────────────────────────────────────
//  PROCEDURAL WORLD
// ─────────────────────────────────────────────────────────────
// The server owns the world. 0 = empty, 1 = wall, 2 = ore, 3 = gem.
const VOXEL_MATERIALS = createVoxelMaterials();
const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE;
const BESIDE = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// Chunks whose faces need working out again before they are next drawn.
const staleChunks = new Set();

function voxelAt(bx, by, bz) {
  const cx = Math.floor(bx / CHUNK_SIZE), cy = Math.floor(by / CHUNK_SIZE), cz = Math.floor(bz / CHUNK_SIZE);
  const chunk = chunks[`${cx},${cy},${cz}`];
  if (!chunk?.loaded) return UNKNOWN;
  return chunk.voxels[(bx - cx * CHUNK_SIZE)
    + (by - cy * CHUNK_SIZE) * CHUNK_SIZE
    + (bz - cz * CHUNK_SIZE) * CHUNK_SIZE * CHUNK_SIZE];
}

/** Ore and gems within reach of a point, nearest first. */
function oresNear(at, reach) {
  const found = [];
  for (const key in chunks) {
    const chunk = chunks[key];
    if (!chunk.loaded) continue;
    const ox = chunk.cx * CHUNK_SIZE, oy = chunk.cy * CHUNK_SIZE, oz = chunk.cz * CHUNK_SIZE;
    if (Math.abs(ox + 8 - at.x) > reach + 8 || Math.abs(oy + 8 - at.y) > reach + 8 || Math.abs(oz + 8 - at.z) > reach + 8) continue;
    for (let i = 0; i < CHUNK_VOLUME; i += 1) {
      const type = chunk.voxels[i];
      if (type !== 2 && type !== 3) continue;
      const x = ox + (i % CHUNK_SIZE), y = oy + (Math.floor(i / CHUNK_SIZE) % CHUNK_SIZE), z = oz + Math.floor(i / (CHUNK_SIZE * CHUNK_SIZE));
      const gap = Math.hypot(x - at.x, y - at.y, z - at.z);
      if (gap <= reach) found.push({ x, y, z, type, gap });
    }
  }
  return found.sort((a, b) => a.gap - b.gap);
}

const fates = createFates({ scene, renderer, materials: VOXEL_MATERIALS, solidAt, oresNear });
const fateWeb = createWeb(document.getElementById('web'), storageFor('web'));

class Chunk {
  constructor(cx, cy, cz) {
    this.cx = cx; this.cy = cy; this.cz = cz;
    this.voxels = new Uint8Array(CHUNK_VOLUME);
    this.meshes = [];
    this.requested = false;
    this.loaded = false;
    this.request();
  }

  request() {
    if (this.requested || !ws || ws.readyState !== WebSocket.OPEN) return;
    this.requested = true;
    ws.send(JSON.stringify({
      RequestChunk: { chunk_x: this.cx, chunk_y: this.cy, chunk_z: this.cz },
    }));
  }

  applyData(voxels) {
    this.voxels = Uint8Array.from(voxels);
    this.requested = true;
    this.loaded = true;
    staleChunks.add(this);
    for (const [x, y, z] of BESIDE) this.touch(x, y, z);
  }

  /** The chunk next door draws its own side of the border, so it must look again. */
  touch(x, y, z) {
    const beside = chunks[`${this.cx + x},${this.cy + y},${this.cz + z}`];
    if (beside?.loaded) staleChunks.add(beside);
  }

  buildMesh() {
    this.clearMesh();
    staleChunks.delete(this);
    const origin = [this.cx * CHUNK_SIZE, this.cy * CHUNK_SIZE, this.cz * CHUNK_SIZE];
    const faces = meshChunk(this.voxels, CHUNK_SIZE, origin,
      (x, y, z) => voxelAt(origin[0] + x, origin[1] + y, origin[2] + z));
    for (const [type, data] of faces) {
      if (!VOXEL_MATERIALS[type]) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3, true));
      geometry.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
      geometry.setAttribute('color', new THREE.BufferAttribute(data.color, 3));
      geometry.setIndex(new THREE.BufferAttribute(data.index, 1));
      const mesh = new THREE.Mesh(geometry, VOXEL_MATERIALS[type]);
      // Placed by its middle, so the nearest rock is drawn first and hides the
      // rest before any of it is shaded.
      mesh.position.set(...origin).addScalar(CHUNK_SIZE / 2);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      scene.add(mesh);
      this.meshes.push(mesh);
    }
  }

  clearMesh() {
    for (const mesh of this.meshes) { scene.remove(mesh); mesh.geometry.dispose(); }
    this.meshes = [];
  }

  setVoxel(x, y, z, type) {
    if (x < 0 || y < 0 || z < 0 || x >= CHUNK_SIZE || y >= CHUNK_SIZE || z >= CHUNK_SIZE) return;
    this.voxels[x + y * CHUNK_SIZE + z * CHUNK_SIZE * CHUNK_SIZE] = type;
    staleChunks.add(this);
    const edge = CHUNK_SIZE - 1;
    if (x === 0) this.touch(-1, 0, 0); else if (x === edge) this.touch(1, 0, 0);
    if (y === 0) this.touch(0, -1, 0); else if (y === edge) this.touch(0, 1, 0);
    if (z === 0) this.touch(0, 0, -1); else if (z === edge) this.touch(0, 0, 1);
  }

  forget() {
    this.clearMesh();
    staleChunks.delete(this);
  }
}

/** Redraw changed rock, a little at a time once somebody is looking at it. */
function refreshChunks(limit) {
  for (const chunk of staleChunks) {
    if (limit <= 0) return;
    limit -= 1;
    chunk.buildMesh();
  }
}

let worldCx = NaN, worldCy = NaN, worldCz = NaN;

function updateWorld(force = false) {
  const pcx = Math.floor(camera.position.x / CHUNK_SIZE);
  const pcy = Math.floor(camera.position.y / CHUNK_SIZE);
  const pcz = Math.floor(camera.position.z / CHUNK_SIZE);
  if (!force && pcx === worldCx && pcy === worldCy && pcz === worldCz) return;
  worldCx = pcx; worldCy = pcy; worldCz = pcz;
  const activeChunks = new Set();
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const key = `${pcx + x},${pcy + y},${pcz + z}`;
        activeChunks.add(key);
        if (!chunks[key]) chunks[key] = new Chunk(pcx + x, pcy + y, pcz + z);
        else chunks[key].request();
      }
    }
  }
  for (const key in chunks) {
    if (!activeChunks.has(key)) {
      chunks[key].forget();
      delete chunks[key];
    }
  }
}

function clearChunks() {
  for (const key in chunks) chunks[key].forget();
  chunks = {};
  worldCx = worldCy = worldCz = NaN;
}

function clearCrew() {
  for (const uuid in otherPlayers) {
    scene.remove(otherPlayers[uuid].mesh);
    disposeModel(otherPlayers[uuid].mesh);
  }
  otherPlayers = {};
}

// Back to a worn pick and an untouched cave.
function resetRun() {
  drawAt(pacer.reset());
  clearChunks();
  clearCrew();
  reader.drop();
  settleReport('');
  people.forget();
  lastCaveLine = '';
  for (const key in otherVoices) delete otherVoices[key];
  myId = null;
  spawned = false;
  spawnY = null;
  caveMouth = null;
  body = createBodyState();
  camera.position.set(0, 0, 0);
  oreCount = 0;
  hudOreEl.textContent = 'Ore: 0';
  deedProgress = createProgress();
  clearFates();
  pendingFateQuestion = pendingFateChoices = null;
  moralHistory = [];
  fateChronicle = [];
  caveVoiceQueue.length = 0;
  hushCave();
  clearHeldInput();
  setHealth(100);
  lastServerHealth = 100;
  refreshDeedPanel();
  applyGear();
}

// ─────────────────────────────────────────────────────────────
//  INPUT
// ─────────────────────────────────────────────────────────────
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let jumpQueued = false, jumpHeld = false, sprintHeld = false, crouchHeld = false;
let prevTime = performance.now();

document.addEventListener('keydown', e => {
  if (cutsceneActive) {
    e.preventDefault();
    endCutscene();
    return;
  }
  if (e.code === 'Space' && controls.isLocked) e.preventDefault();
  switch (e.code) {
    case 'ArrowUp':    case 'KeyW': moveForward  = true; break;
    case 'ArrowLeft':  case 'KeyA': moveLeft     = true; break;
    case 'ArrowDown':  case 'KeyS': moveBackward = true; break;
    case 'ArrowRight': case 'KeyD': moveRight    = true; break;
    case 'ShiftLeft':  case 'ShiftRight': sprintHeld = true; break;
    case 'KeyC':       crouchHeld = true; break;
    case 'Space':
      if (controls.isLocked && !e.repeat) jumpQueued = true;
      jumpHeld = true;
      break;
    default: break;
  }
});
document.addEventListener('keyup', e => {
  switch (e.code) {
    case 'ArrowUp':    case 'KeyW': moveForward  = false; break;
    case 'ArrowLeft':  case 'KeyA': moveLeft     = false; break;
    case 'ArrowDown':  case 'KeyS': moveBackward = false; break;
    case 'ArrowRight': case 'KeyD': moveRight    = false; break;
    case 'ShiftLeft':  case 'ShiftRight': sprintHeld = false; break;
    case 'KeyC':       crouchHeld = false; break;
    case 'Space':      jumpHeld = false; break;
    default: break;
  }
});

// ─────────────────────────────────────────────────────────────
//  WEBSOCKET + MESSAGE DISPATCHER
// ─────────────────────────────────────────────────────────────
let retries = 0;
let lastServerHealth = 100;
let lastMoveX = NaN, lastMoveY = NaN, lastMoveZ = NaN;

// The game server listens on port 4000. Match the page's protocol: an https
// page needs wss, a plain http page needs ws. Set WS_URL in client/config.js
// to point somewhere else entirely.
function defaultServerUrl() {
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.hostname}:4000`;
}

const reader = createReader({
  send: (message) => {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(message));
    return true;
  },
});

// ─────────────────────────────────────────────────────────────
//  OTHER PEOPLE
//  The server keeps what a blocked player says and does away from this screen.
//  Their miner and their name are left out here.
// ─────────────────────────────────────────────────────────────
let storage = null;
try { storage = window.localStorage; } catch { /* blocked inside some frames */ }
const conduct = createConduct(storage);
let lastCaveLine = '';
let reportWaiting = null;

function settleReport(reference) {
  const waiting = reportWaiting;
  reportWaiting = null;
  if (!waiting) return;
  clearTimeout(waiting.timer);
  waiting.resolve(reference);
}

function sendReport({ id = null, reason, line = '' }) {
  settleReport('');
  if (ws?.readyState !== WebSocket.OPEN) return Promise.resolve('');
  return new Promise((resolve) => {
    reportWaiting = { resolve, timer: setTimeout(() => settleReport(''), 8000) };
    ws.send(JSON.stringify({ Report: { player_id: id, reason, line } }));
  });
}

function sendBlocks() {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ Block: { tags: conduct.tags() } }));
}

function removeMiner(uuid) {
  scene.remove(otherPlayers[uuid].mesh);
  disposeModel(otherPlayers[uuid].mesh);
  delete otherPlayers[uuid];
}

const people = createPeople({
  panel: document.getElementById('people'),
  rules: document.getElementById('rules'),
  conduct,
  crew: () => {
    const here = Object.entries(otherPlayers).map(([id, p]) => ({
      id, tag: p.tag, name: p.name, said: otherVoices[id]?.answer ?? '',
    }));
    // Somebody who spoke and left can still be reported.
    const gone = Object.values(otherVoices)
      .filter((v) => v.tag && !otherPlayers[v.id] && !conduct.isBlocked(v.tag))
      .map((v) => ({ id: v.id, tag: v.tag, name: v.name, said: v.answer }));
    return [...here, ...gone];
  },
  lastLine: () => lastCaveLine,
  report: sendReport,
  onBlocksChanged: () => {
    for (const uuid in otherPlayers) if (conduct.isBlocked(otherPlayers[uuid].tag)) removeMiner(uuid);
    for (const id in otherVoices) if (conduct.isBlocked(otherVoices[id].tag)) delete otherVoices[id];
    // Either may be quoting them.
    pendingFateQuestion = pendingFateChoices = null;
    sendBlocks();
  },
});
document.getElementById('pause-people').addEventListener('click', () => people.open());

function connect() {
  if (!session) return;
  const target = session;
  const socket = new WebSocket(target.url);
  if (ws) { ws.onclose = null; ws.close(); }
  ws = socket;

  ws.onopen = () => {
    if (ws !== socket) return;
    retries = 0;
    document.getElementById('hud-room').innerText = roomLabel(target);
    ws.send(JSON.stringify({ Join: { room_id: target.room, name: myName, device: conduct.device, was: myId } }));
    sendBlocks();
    lastMoveX = lastMoveY = lastMoveZ = NaN;
    // The room may have changed or closed over while we were away.
    clearChunks();
    clearCrew();
    caveOpenedAt = performance.now();
    updateWorld(true);
  };

  ws.onmessage = (event) => {
    if (ws !== socket) return;
    const msg = JSON.parse(event.data);

    // ── FatePrompt ──────────────────────────────────────────────
    if (msg.FatePrompt) {
      const { question, choices } = msg.FatePrompt;
      // The cave asks what the weaver decided to ask, based on the last answer.
      const asked = pendingFateQuestion || question;
      const answers = pendingFateQuestion ? (pendingFateChoices || choices) : choices;
      pendingFateQuestion = null;
      pendingFateChoices = null;
      currentQuestion = asked;
      showFateModal(asked, answers);
      return;
    }

    if (msg.AnswerRead) {
      reader.receive(msg.AnswerRead);
      return;
    }

    if (msg.ReportReceived) {
      settleReport(msg.ReportReceived.reference);
      return;
    }

    // ── FateStrike (a consequence that lands on one screen) ────
    if (msg.FateStrike) {
      const strike = msg.FateStrike;
      if (strike.target_id === myId) {
        handleFateStrike(strike);
      } else {
        const who = otherPlayers[strike.target_id]?.name || 'another miner';
        showEchoNotification(`${who} takes what the cave made.`);
      }
      return;
    }

    // ── ResolvedFate (the whole story, for the chronicle) ──────
    if (msg.ResolvedFate) {
      const rf = msg.ResolvedFate;
      // The consequence itself arrives as a FateStrike, which carries the
      // exact body change and the words that caused it. This message is for
      // the chronicle and for remembering what other players said.
      if (rf.player_id !== myId) {
        moralHistory.push({
          question:  rf.next_question || sourceQuestion(rf),
          answer:    rf.player_answer,
          title:     rf.title,
          world_note: rf.effect?.world_note ?? '',
          timestamp:  Date.now(),
        });
      }
      // Remember a teammate's words, keyed by the player who actually spoke.
      const sourceId = rf.source_id ?? rf.player_id;
      if (sourceId !== myId && rf.player_answer) {
        otherVoices[sourceId] = {
          id:       sourceId,
          tag:      otherPlayers[sourceId]?.tag ?? '',
          name:     rf.source_name || otherPlayers[sourceId]?.name || 'Another miner',
          answer:   rf.player_answer,
          question: sourceQuestion(rf),
          at:       Date.now(),
        };
      }
      return;
    }

    // ── ChunkData (server terrain) ──────────────────────────────
    if (msg.ChunkData) {
      const cd = msg.ChunkData;
      const [cx, cy, cz] = cd.chunk;
      const key = `${cx},${cy},${cz}`;
      const chunk = chunks[key] ?? (chunks[key] = new Chunk(cx, cy, cz));
      chunk.applyData(cd.voxels);
      return;
    }

    // ── StateSync ───────────────────────────────────────────────
    if (msg.StateSync) {
      const sync = msg.StateSync;
      let crewCount = 0;
      for (const uuid in sync.players) {
        const pData = sync.players[uuid];
        if (uuid !== myId && conduct.isBlocked(pData.tag)) continue;
        crewCount += 1;
        if (uuid === myId) {
          const nextOre = pData.ore_count ?? oreCount;
          if (nextOre !== oreCount) {
            oreCount = nextOre;
            recordDeedEvent({ type: 'ore', value: oreCount });
            hudOreEl.textContent = `Ore: ${oreCount}`;
          }
          // Only follow the server when its own number moves, so a change that
          // is already on screen is never played twice.
          if (pData.health !== undefined && pData.health !== lastServerHealth) {
            lastServerHealth = pData.health;
            if (pData.health !== health) setHealth(pData.health);
          }
          continue;
        }
        // The name is painted on the miner, so a new one means a new miner.
        if (otherPlayers[uuid] && otherPlayers[uuid].name !== pData.name) removeMiner(uuid);
        if (!otherPlayers[uuid]) {
          const mesh = createMinerModel(pData.name);
          mesh.name = `miner:${uuid}`;
          // The server speaks in eye height; the model stands on its feet.
          mesh.position.set(pData.position[0], pData.position[1] - EYE_HEIGHT, pData.position[2]);
          scene.add(mesh);
          otherPlayers[uuid] = {
            mesh,
            targetPos: new THREE.Vector3(pData.position[0], pData.position[1] - EYE_HEIGHT, pData.position[2]),
            heading: 0,
            tag: pData.tag ?? '',
            name: pData.name,
            health: pData.health ?? 100,
            ore: pData.ore_count ?? 0,
          };
        } else {
          const p = otherPlayers[uuid];
          p.targetPos.set(pData.position[0], pData.position[1] - EYE_HEIGHT, pData.position[2]);
          p.name   = pData.name ?? p.name;
          p.health = pData.health ?? p.health;
          p.ore    = pData.ore_count ?? p.ore;
        }
      }
      for (const uuid in otherPlayers) {
        if (!sync.players[uuid]) removeMiner(uuid);
      }
      const crewText = `Crew: ${crewCount}`;
      if (crewText !== lastCrewText) hudCrewEl.textContent = lastCrewText = crewText;

      if (sync.chunk_deltas && sync.chunk_deltas.length > 0) {
        const grouped = new Map();
        for (const d of sync.chunk_deltas) {
          const key = `${d.chunk_x},${d.chunk_y},${d.chunk_z}`;
          (grouped.get(key) ?? (grouped.set(key, []), grouped.get(key))).push(d);
        }
        for (const [key, changes] of grouped.entries()) {
          // Rock still on its way will arrive with these changes already in it.
          const c = chunks[key];
          if (!c?.loaded) continue;
          for (const ch of changes) c.setVoxel(ch.x, ch.y, ch.z, ch.solid ? 1 : 0);
        }
      }
      return;
    }

    // ── Welcome ─────────────────────────────────────────────────
    if (msg.Welcome) {
      myId = msg.Welcome.id;
      body = createBodyState();
      lastServerHealth = 100;
      setHealth(100);
      spawned = false;
      return;
    }

    // ── FateEvent ───────────────────────────────────────────────
    if (msg.FateEvent) {
      const msgDiv = document.getElementById('hud-msg');
      msgDiv.innerText = msg.FateEvent.msg;
      let shakeTime = 0.5;
      const iv = setInterval(() => {
        if (shakeTime <= 0) { clearInterval(iv); setTimeout(() => { msgDiv.innerText = ''; }, 3000); return; }
        camera.position.x += (Math.random() - 0.5) * 0.5;
        camera.position.y += (Math.random() - 0.5) * 0.5;
        camera.position.z += (Math.random() - 0.5) * 0.5;
        shakeTime -= 0.05;
      }, 50);
      return;
    }

    // ── Error ───────────────────────────────────────────────────
    if (msg.Error) {
      console.error('[WS] Server error:', msg.Error);
    }
  };

  ws.onclose = () => {
    if (ws !== socket || session !== target) return;
    reader.drop();
    // A hosted server sleeps when nobody is using it, and every reconnection
    // wakes it again. So only keep trying while somebody is waiting to get in
    // or is actually playing.
    const waiting = entering || controls.isLocked;
    const delay = waiting ? retryDelay(retries) : null;
    if (delay === null) {
      document.getElementById('hud-room').innerText = 'Disconnected';
      if (entering) setEntering(false, 'The cave is not answering. Try again in a moment.');
      return;
    }
    retries += 1;
    document.getElementById('hud-room').innerText = 'Reconnecting';
    setTimeout(() => { if (session === target && ws === socket) connect(); }, delay);
  };
}

// ─────────────────────────────────────────────────────────────
//  FATE MODAL
// ─────────────────────────────────────────────────────────────
function showFateModal(question, choices) {
  dilemmaActive = true;
  playSound('ask');
  miningHeld = false;
  // The mouse has to come back to answer. Remember whether the player was in
  // the cave so the pointer can be returned the moment they submit.
  resumeAfterDilemma = controls.isLocked;
  if (resumeAfterDilemma) controls.unlock();

  const modal      = document.getElementById('fate-modal');
  const questionEl = document.getElementById('fate-question');
  const choicesEl  = document.getElementById('fate-choices');

  questionEl.textContent = question;
  choicesEl.innerHTML = '';

  // Quick-choice buttons pre-fill the textarea
  for (const choice of choices) {
    const btn = document.createElement('button');
    btn.className = 'fate-btn';
    btn.textContent = choice;
    btn.addEventListener('click', () => {
      const answerEl = document.getElementById('fate-answer');
      answerEl.value = choice;
      if (!touching) answerEl.focus();
    });
    choicesEl.appendChild(btn);
  }

  modal.classList.add('show');
  document.getElementById('fate-answer').value = '';
  // On a phone that would throw the keyboard over the question before it has
  // been read.
  if (!touching) document.getElementById('fate-answer').focus();
}

// Submit button from index.html — bound once here so it works even if the
// script module runs before the DOM is fully painted.
document.getElementById('fate-answer').addEventListener('input', (e) => {
  e.target.placeholder = 'Answer in your own words...';
});

// Enter answers, Shift and Enter starts a new line.
document.getElementById('fate-answer').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    document.getElementById('fate-submit').click();
  }
});

document.getElementById('fate-submit').addEventListener('click', async () => {
  if (!dilemmaActive) return;
  const answerEl = document.getElementById('fate-answer');
  const answer = answerEl.value.trim();
  if (!answer) {
    answerEl.placeholder = 'The cave needs an answer first.';
    answerEl.focus();
    return;
  }
  const question = currentQuestion;
  dilemmaActive = false;
  document.getElementById('fate-modal').classList.remove('show');
  if (resumeAfterDilemma) {
    resumeAfterDilemma = false;
    controls.lock();
  }
  await submitFateQuestion(question, answer);
});

function showEchoNotification(text) {
  const n = document.getElementById('echoNotif');
  n.textContent = text;
  n.style.display = 'block';
  setTimeout(() => { n.style.display = 'none'; }, 6000);
}

function hudLog(text) {
  const el = document.getElementById('hud-msg');
  if (el) el.innerText = text;
}

function sourceQuestion(msg) {
  return msg?.source_question || msg?.next_question || '';
}

function clampHealth(value) {
  return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function setHealth(value) {
  const before = health;
  health = clampHealth(value);
  if (before <= 0 && health > 0 && spawned) playSound('rise');
  const hpEl = document.getElementById('hud-hp');
  if (hpEl) hpEl.innerText = `HP: ${health}`;
  if (health <= 0) downedUntil = performance.now() + 4600;
  else downedUntil = 0;
  updateCondition();
}

function updateCondition() {
  const bleed = document.getElementById('bleed-overlay');
  if (bleed) {
    const hurt = health < 55 ? (55 - health) / 55 : 0;
    bleed.style.opacity = String(Math.min(0.72, hurt * 0.85));
  }
  document.body.classList.toggle('downed', health <= 0);
  setHeartbeat(health < 35 && Boolean(session));
}

function queueCaveVoice(text) {
  const clean = String(text ?? '').trim();
  if (!clean) return;
  caveVoiceQueue.push(clean);
  pumpCaveVoice();
}

function pumpCaveVoice() {
  if (caveVoiceBusy || caveVoiceQueue.length === 0) return;
  const card = document.getElementById('cave-voice');
  const textEl = card?.querySelector('.cave-voice-text');
  if (!card || !textEl) return;
  caveVoiceBusy = true;
  const text = caveVoiceQueue.shift();
  lastCaveLine = text;
  textEl.textContent = text;
  card.classList.add('show');
  clearTimeout(caveVoiceTimer);
  const close = () => {
    clearTimeout(caveVoiceTimer);
    card.classList.remove('show');
    caveVoiceBusy = false;
    if (caveVoiceQueue.length) setTimeout(pumpCaveVoice, 420);
  };
  const reading = Math.min(15000, 5600 + text.length * 28);
  const shownAt = performance.now();
  caveVoiceTimer = setTimeout(close, 45000);
  speakCave(text).then((spoken) => {
    if (!caveVoiceBusy || textEl.textContent !== text) return;
    // Spoken lines stay until the voice is done; silent ones get reading time.
    const shown = performance.now() - shownAt;
    clearTimeout(caveVoiceTimer);
    caveVoiceTimer = setTimeout(close, spoken ? Math.max(1400, 4200 - shown) : Math.max(0, reading - shown));
  });
}

// ─────────────────────────────────────────────────────────────
//  CUTSCENES
//  A large fate steps outside your eyes for a moment. The player body is
//  visible, the camera moves, and the cave's telling waits until the scene is
//  over so the words and the picture do not talk over each other.
// ─────────────────────────────────────────────────────────────
function clearHeldInput() {
  moveForward = moveBackward = moveLeft = moveRight = false;
  sprintHeld = false;
  crouchHeld = false;
  jumpHeld = false;
  jumpQueued = false;
}

function playCutscene(spec, voiceLine) {
  if (!spec || cutsceneActive || dilemmaActive || !spawned || health <= 0) {
    queueCaveVoice(voiceLine);
    return;
  }

  cutsceneActive = true;
  cutsceneSpec = spec;
  cutsceneStarted = performance.now();
  cutsceneVoice = voiceLine || '';
  clearHeldInput();

  selfModel.position.set(body.x, body.y - 1.6, body.z);
  selfModel.rotation.y = camera.rotation.y;
  selfModel.visible = true;
  if (pickaxe) pickaxe.visible = false;

  const eyebrow = document.querySelector('#cutscene .cutscene-eyebrow');
  const caption = document.querySelector('#cutscene .cutscene-caption');
  if (eyebrow) eyebrow.textContent = spec.eyebrow;
  if (caption) caption.textContent = spec.caption;
  document.body.classList.add('cutscene');
  cineLight.intensity = 8;
}

const DEEP_DARK = new THREE.Color(0x080000);

/** Let the dark close around the miner. 0 is the cave as it was. */
function closeIn(amount) {
  skyLight.intensity = 1 - 0.85 * amount;
  dirLight.intensity = 0.5 * (1 - 0.9 * amount);
  cineLight.intensity = 8 - 4 * amount;
  cineLight.distance = 22 - 14 * amount;
  scene.background.lerpColors(eyes.air, DEEP_DARK, amount);
  scene.fog.color.copy(scene.background);
  scene.fog.near = 12 - 10 * amount;
  scene.fog.far = 70 - 60 * amount;
}

function endCutscene() {
  if (!cutsceneActive) return;
  cutsceneActive = false;
  cutsceneSpec = null;
  selfModel.visible = false;
  closeIn(0);
  cineLight.intensity = 0;
  refreshFateStatics();
  document.body.classList.remove('cutscene');
  const line = cutsceneVoice;
  cutsceneVoice = '';
  if (line) queueCaveVoice(line);
}

// Walk out from the subject and stop short of the first solid voxel, so a
// cutscene never ends up buried in a wall.
function clearCameraDistance(fx, fy, fz, x, y, z) {
  const dx = x - fx, dy = y - fy, dz = z - fz;
  const want = Math.hypot(dx, dy, dz);
  if (want < 0.001) return { x, y, z };
  const ux = dx / want, uy = dy / want, uz = dz / want;
  let clear = 0;
  for (let d = 0.5; d <= want; d += 0.15) {
    const px = fx + ux * d, py = fy + uy * d, pz = fz + uz * d;
    if (solidAt(Math.round(px), Math.round(py), Math.round(pz))) break;
    clear = d;
  }
  if (clear === 0) return { x: fx + ux * 0.4, y: fy + uy * 0.4, z: fz + uz * 0.4 };
  const d = Math.min(want, Math.max(0.5, clear - 0.25));
  return { x: fx + ux * d, y: fy + uy * d, z: fz + uz * d };
}

function tickCutscene(now) {
  if (!cutsceneActive || !cutsceneSpec) return;
  const spec = cutsceneSpec;
  const elapsed = (now - cutsceneStarted) / 1000;
  const duration = spec.duration / 1000;
  const t = Math.min(1, elapsed / duration);
  const ease = t * t * (3 - 2 * t);

  // The body stands where the eyes are, one eye-height below them.
  const feetY = body.y - 1.6;
  const focusY = feetY + 1.15;
  camera.getWorldDirection(forwardVec);
  forwardVec.y = 0;
  if (forwardVec.lengthSq() < 0.0001) forwardVec.set(0, 0, -1);
  forwardVec.normalize();
  const fx = forwardVec.x, fz = forwardVec.z;
  const rx = -fz, rz = fx;

  let x = 0, y = 0, z = 0, lookY = focusY, roll = 0, fov = 60;

  if (spec.kind === 'dark') {
    const r = 4.0 - 1.1 * ease;
    x = body.x + fx * r + rx * Math.sin(ease * 1.4) * 0.35;
    z = body.z + fz * r + rz * Math.sin(ease * 1.4) * 0.35;
    y = focusY + 0.5 - 0.15 * ease;
    lookY = focusY + 0.05;
    fov = 44 + 6 * ease;
    roll = Math.sin(elapsed * 1.3) * 0.006;
    closeIn(ease);
  } else if (spec.kind === 'motion') {
    const r = 3.4 - 1.1 * ease;
    x = body.x + rx * r + fx * (1.4 - ease * 0.5);
    z = body.z + rz * r + fz * (1.4 - ease * 0.5);
    y = feetY + 0.35 + 0.55 * ease;
    lookY = focusY + 0.35;
    fov = 62 + 6 * ease;
    const shake = Math.sin(elapsed * 34) * 0.045 * (1 - ease);
    x += shake; y += shake * 0.7;
  } else if (spec.kind === 'colour') {
    const angle = 0.7 + ease * 2.6;
    const r = 2.9 - 0.5 * ease;
    x = body.x + Math.cos(angle) * r;
    z = body.z + Math.sin(angle) * r;
    y = focusY + 0.35 + Math.sin(ease * Math.PI) * 0.25;
    fov = 52 + 8 * ease;
    roll = Math.sin(ease * Math.PI * 2) * 0.04;
  } else if (spec.kind === 'height') {
    const r = 1.1 + 1.5 * ease;
    x = body.x - fx * r; z = body.z - fz * r;
    y = focusY + 1.2 + 3.6 * ease;
    fov = 58 + 4 * ease;
    roll = 0.05 * ease;
  } else if (spec.kind === 'circle') {
    const angle = Math.atan2(fz, fx) + 0.5 + ease * 4.6;
    const r = 3.1 - 0.6 * Math.sin(ease * Math.PI);
    x = body.x + Math.cos(angle) * r;
    z = body.z + Math.sin(angle) * r;
    y = focusY + 0.2 + 0.25 * Math.sin(ease * 5);
    fov = 50;
  } else if (spec.kind === 'low') {
    const r = 2.5 - 0.8 * ease;
    x = body.x + fx * r + rx * 0.5; z = body.z + fz * r + rz * 0.5;
    y = feetY + 0.16 + 0.1 * ease;
    lookY = focusY + 0.35 + 0.25 * ease;
    fov = 66 + 8 * ease;
  } else if (spec.kind === 'turn') {
    const r = 3.4 - 0.9 * ease;
    x = body.x + fx * r; z = body.z + fz * r;
    y = focusY + 0.3;
    // Held back a little for anybody who has asked for less of this.
    roll = (settings.calm ? 0.12 : 0.62) * Math.sin(ease * Math.PI) * (spec.fromOther ? -1 : 1);
    fov = 50 + 12 * ease;
  } else {
    // deep: start close behind the shoulder, then pull away into the tunnel.
    const r = 1.8 + 3.4 * ease;
    x = body.x - fx * r + rx * (0.7 + ease * 0.8);
    z = body.z - fz * r + rz * (0.7 + ease * 0.8);
    y = focusY + 0.55 + 0.5 * ease;
    fov = 56 - 6 * ease;
  }

  const cam = clearCameraDistance(body.x, focusY, body.z, x, y, z);
  cineCamera.position.set(cam.x, cam.y, cam.z);
  cineCamera.lookAt(body.x, lookY, body.z);
  cineCamera.rotation.z += roll;
  if (Math.abs(cineCamera.fov - fov) > 0.01) {
    cineCamera.fov = fov;
    cineCamera.updateProjectionMatrix();
  }

  if (elapsed >= duration) endCutscene();
}

function strikeEffect(strike) {
  return {
    id: `${strike.kind}:${strike.pole}:${strike.tier}:${strike.magnitude}`,
    family: strike.kind,
    pole: strike.pole,
    tier: Number(strike.tier) || 3,
    magnitude: Number(strike.magnitude) || 0,
    duration: Number(strike.duration) || 30,
    note: strike.note || '',
  };
}

// A consequence landing on this screen. The client already knows the exact
// body change the server applied, so the cave's telling and the game agree.
function handleFateStrike(strike) {
  applyFateStrike(strike);

  const hpDelta = Number(strike.hp_delta) || 0;
  playSound(hpDelta < 0 ? 'wound' : hpDelta > 0 ? 'mercy' : 'fate');
  const oreMultiplier = Number.isFinite(Number(strike.ore_multiplier))
    ? Number(strike.ore_multiplier) : 1;
  let healthAfter = health;
  if (hpDelta) {
    healthAfter = clampHealth(health + hpDelta);
    setHealth(healthAfter);
  }

  const sourceId = strike.source_id ?? strike.target_id;
  const fromOther = Boolean(sourceId && sourceId !== strike.target_id);
  const sourceAnswer = strike.source_answer || '';
  const effect = strikeEffect(strike);
  const reading = readAnswer(sourceAnswer);
  const seed = `${sourceId}|${sourceAnswer}|${strike.target_id}|${strike.kind}|${strike.pole}|${strike.tier}|${strike.magnitude}`;

  // The cave's own line for that answer, chosen by the server. Without one the
  // authored opening speaks instead. A line spoken to whoever answered ("you
  // kept it all") would be a lie on anybody else's screen.
  const caveLine = String(strike.cave_line ?? '');
  const caveOpening = fromOther && /\byou/i.test(caveLine) ? '' : caveLine;

  let telling = '';
  if (fromOther && shouldTellSource(seed)) {
    telling = witnessNarration({
      sourceName: strike.source_name || otherPlayers[sourceId]?.name || 'Another miner',
      sourceAnswer,
      effect,
      hpDelta,
      oreMultiplier,
      healthAfter,
      seed,
      opening: caveOpening,
    });
  } else if (fromOther) {
    telling = hiddenNarration({ effect, hpDelta, oreMultiplier, healthAfter, seed, opening: caveOpening });
  } else {
    telling = narrate({
      answer: sourceAnswer,
      effect,
      reading,
      hpDelta,
      oreMultiplier,
      seed,
      opening: caveOpening,
    });
  }

  // Big consequences get a scene; the telling waits until it is over. Small
  // ones go straight to the cave's voice, where they belong.
  const cinematic = cutsceneFor({ reading, effect, healthAfter, fromOther });
  if (cinematic) playCutscene(cinematic, telling);
  else queueCaveVoice(telling);

  // A wound is physical: the view kicks and the body is shoved back.
  if (hpDelta < 0) {
    const harm = Math.abs(hpDelta);
    viewShake = Math.max(viewShake, Math.min(1, 0.25 + harm / 24));
    camera.getWorldDirection(forwardVec);
    forwardVec.y = 0;
    if (forwardVec.lengthSq() > 0) forwardVec.normalize();
    const push = Math.min(7, 1.1 + harm * 0.12);
    body = applyImpulse(
      body,
      -forwardVec.x * push,
      Math.min(4.8, 1.1 + harm * 0.06),
      -forwardVec.z * push,
    );
    camera.position.set(body.x, body.y, body.z);
  }
}

// ─────────────────────────────────────────────────────────────
//  THE CAVE'S DEEDS
//  Small tasks, told in order, each one paying out gear. The counters live in
//  fate/deeds.js so the same list can be tested without a browser.
// ─────────────────────────────────────────────────────────────
function refreshDeedPanel() {
  const panel = document.getElementById('deed-panel');
  if (!panel) return;
  const titleEl = panel.querySelector('.deed-title');
  const lineEl  = panel.querySelector('.deed-line');
  const countEl = panel.querySelector('.deed-count');
  const fillEl  = panel.querySelector('.deed-bar-fill');
  const deed    = currentDeed(deedProgress);

  if (!deed) {
    titleEl.textContent = 'Nothing left to ask';
    lineEl.textContent  = 'The cave is quiet. Take the ore and go home.';
    countEl.textContent = '';
    fillEl.style.width  = '100%';
    return;
  }

  const { have, need } = progressTowards(deedProgress, deed);
  titleEl.textContent = deed.title;
  lineEl.textContent  = deed.line;
  countEl.textContent = progressLabel(deed, have, need);
  fillEl.style.width  = `${Math.round((have / need) * 100)}%`;
}

let deedToastBusy = false;
const deedToastQueue = [];

function showDeedToast(deed) {
  deedToastQueue.push(deed);
  pumpDeedToasts();
}

function pumpDeedToasts() {
  if (deedToastBusy || deedToastQueue.length === 0) return;
  const deed = deedToastQueue.shift();
  const toast = document.getElementById('deed-toast');
  if (!toast) return;
  toast.querySelector('.deed-toast-text').textContent = deed.done;
  toast.querySelector('.deed-toast-reward').textContent =
    deed.id === 'hundred-ore' ? 'The cave has nothing left to ask.' : `You earned: ${deed.reward.name}`;
  toast.classList.add('show');
  deedToastBusy = true;
  setTimeout(() => {
    toast.classList.remove('show');
    deedToastBusy = false;
    setTimeout(pumpDeedToasts, 600);
  }, 7500);
}

function refreshOreGlow() {
  const ore = VOXEL_MATERIALS[2];
  const gem = VOXEL_MATERIALS[3];
  if (ore) ore.emissiveIntensity = gear.oreGlow;
  if (gem) gem.emissiveIntensity = gear.oreGlow;
}

function applyGear() {
  gear = gearFrom(deedProgress);
  recomputeFates();
  refreshOreGlow();
  const names = rewardNames(deedProgress);
  const el = document.getElementById('hud-gear');
  if (el) el.innerText = `Gear: ${names.length ? names[names.length - 1] : 'a worn pick'}`;

  // Swap the model in your hands for the pick the new gear describes.
  if (pickaxe) {
    camera.remove(pickaxe);
    disposeModel(pickaxe);
  }
  pickaxe = createPickaxe(names);
  pickaxe.visible = controls.isLocked && spawned && !cutsceneActive;
  camera.add(pickaxe);
}

// Every deed-relevant thing a player does comes through here.
function recordDeedEvent(event) {
  const { progress, completed } = noteEvent(deedProgress, event);
  deedProgress = progress;
  refreshDeedPanel();
  if (completed.length === 0) return;

  playSound('deed');
  for (const deed of completed) {
    hudLog(`The cave marks it done: ${deed.title.toLowerCase()}.`);
    showDeedToast(deed);
  }
  applyGear();
}

// ─────────────────────────────────────────────────────────────
//  FATE WEAVING
// ─────────────────────────────────────────────────────────────
async function submitFateQuestion(question, answer) {

  // Everyone in the room, us included. The fate is going to land on somebody
  // else, so the party has to be accurate about who is still standing.
  const party = [
    { id: myId, name: myName, health, ore: oreCount },
    ...Object.entries(otherPlayers).map(([id, p]) => ({
      id, name: p.name, health: p.health ?? 100, ore: p.ore ?? 0,
    })),
  ];

  let result = null;

  try {
    result = await weaveFate({
      answer,
      question,
      actor:   { id: myId, name: myName },
      party,
      chronicle: fateChronicle,
      others:    Object.values(otherVoices).filter((v) => Date.now() - v.at < 30 * 60 * 1000),
      seed:      myId ?? 'solo',
      read:      reader.read,
    });
  } catch (e) {
    console.error('[FATE] weave failed:', e);
    hudLog('The thread will not take. Answer again.');
    return;
  }

  lastReading = result.meta.source;
  if (result.chronicle) fateChronicle = result.chronicle;
  moralHistory.push({ question, answer, title: result.title, timestamp: Date.now() });

  // Hold the weaver's next question until the cave is ready to ask it.
  pendingFateQuestion = result.next_question ?? null;
  pendingFateChoices  = result.next_choices ?? result.effect?.suggested_choices ?? null;

  // Whoever the engine picked carries the consequence. Alone in the dark, that
  // is us, and the engine says so itself.
  const targetId = result.target.id ?? myId;

  const fateEffect = {
    hp_delta:          result.effect.hp_delta,
    ore_multiplier:    result.effect.ore_multiplier,
    world_note:        result.effect.world_note,
    effect_type:       result.effect.effect_type,
    effect_amount:     0,   // payload rides on the deltas, not a second channel
    suggested_choices: result.effect.suggested_choices,
    local_kind:        result.effect.local_kind ?? '',
    local_pole:        result.effect.local_pole ?? '',
    local_magnitude:   result.effect.local_magnitude ?? 0,
    local_duration:    result.effect.local_duration ?? 0,
    local_tier:        result.effect.local_tier ?? result.meta?.tier ?? 3,
    local_note:        result.effect.local_note ?? result.effect.world_note ?? '',
  };


  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      ResolvedMoralChoice: {
        player_id:       targetId,
        title:           result.title,
        effect:          fateEffect,
        next_question:   result.next_question,
        player_answer:   answer,
        source_id:       myId,
        source_name:     myName,
        source_question: question,
      },
    }));
    recordDeedEvent({ type: 'answer' });
  }

  hudLog(`${result.title} — ${result.target.name ?? 'you'}`);
  // When the fate turns on the speaker, wait for the cave's own telling from
  // the server so the same consequence is not announced twice.
  if (targetId !== myId) {
    showEchoNotification(`${result.title}: ${result.narrative}`);
  }
}

// ─────────────────────────────────────────────────────────────
//  POSITION BROADCAST (~10 Hz)
// ─────────────────────────────────────────────────────────────
setInterval(() => {
  if (ws && ws.readyState === WebSocket.OPEN && controls.isLocked) {
    const p = camera.position;
    if (p.x === lastMoveX && p.y === lastMoveY && p.z === lastMoveZ) return;
    lastMoveX = p.x; lastMoveY = p.y; lastMoveZ = p.z;
    ws.send(JSON.stringify({ Move: { position: [p.x, p.y, p.z], rotation: [0, 0] } }));
  }
}, 100);

// ─────────────────────────────────────────────────────────────
//  MINING
// ─────────────────────────────────────────────────────────────
const particles = [];

const MINE_COLOURS = { rock: 0xcc4400, ore: 0xffc23d, gem: 0x63e6ff };

function createMineParticles(pos, kind = 'rock') {
  const count = kind === 'gem' ? 26 : 20;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3]     = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;
    velocities.push(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5));
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pts = new THREE.Points(geom, new THREE.PointsMaterial({
    color: MINE_COLOURS[kind] ?? MINE_COLOURS.rock,
    size: kind === 'gem' ? 0.24 : 0.2,
  }));
  scene.add(pts);
  particles.push({ mesh: pts, velocities, age: 0 });
}

// True when the middle of the screen is on rock close enough to break. Walks
// the voxel grid instead of raycasting meshes, which is far cheaper per frame.
function voxelInReach() {
  camera.getWorldDirection(forwardVec);
  const from = [body.x, body.y + eyes.lift(body, solidAt), body.z];
  return castRay(from, forwardVec.toArray(), 8 * fateMods.reach * (pushedMods.reach ?? 1), solidAt);
}

let miningHeld = false;
let mineCooldown = 0;
const mineGap = () => 0.2 / (fateMods.mine * fateMods.time * (pushedMods.mine ?? 1));

// Break whatever solid block the middle of the screen is on, if it is close
// enough. Returns true when a block actually came away.
function mineAtCrosshair() {
  if (!controls.isLocked || dilemmaActive || cutsceneActive) return false;
  // The view may have turned since the last frame was drawn.
  camera.updateMatrixWorld();
  const hit = voxelInReach();
  if (!hit) return false;
  const dig = fates.fx.dig;
  swingPickaxe(pickaxe);
  if (dig.miss && Math.random() < dig.miss) {
    playSound('clank');
    hudLog('The pick turns in your hands.');
    return true;
  }
  if (dig.blows) {
    const key = `${hit.x},${hit.y},${hit.z}`;
    blows = blows.key === key ? { key, count: blows.count + 1 } : { key, count: 1 };
    if (blows.count < dig.blows) {
      playSound('clank');
      viewShake = Math.max(viewShake, 0.05);
      createMineParticles(new THREE.Vector3(hit.x, hit.y, hit.z), 'rock');
      return true;
    }
    blows = { key: '', count: 0 };
  }
  const more = alsoBroken(hit, dig);
  breakBlock(hit.x, hit.y, hit.z);
  for (const [x, y, z] of more) breakBlock(x, y, z, true);
  if (fates.fx.push.ledger) pushMemory.mined += 1;
  if (dig.chime) playSound('chime', chimes += 1);
  if (dig.beep) playSound('beep');
  if (fates.fx.push.recoil) {
    const kick = fates.fx.push.recoil;
    body = applyImpulse(body, -forwardVec.x * kick, 1.6 + kick * 0.22, -forwardVec.z * kick);
    viewShake = Math.max(viewShake, 0.35);
  }
  return true;
}

let blows = { key: '', count: 0 };
let chimes = 0;

// The other blocks a fate takes with the one that was struck.
function alsoBroken(hit, dig) {
  const more = [];
  if (dig.blast) {
    const widest = dig.blast > 1 ? 1.5 : 1;
    for (let x = -1; x <= 1; x += 1) for (let y = -1; y <= 1; y += 1) for (let z = -1; z <= 1; z += 1) {
      const far = Math.hypot(x, y, z);
      // Not the ground you are standing on.
      if (far > 0 && far <= widest && hit.y + y > body.y - 2.2 && solidAt(hit.x + x, hit.y + y, hit.z + z)) more.push([hit.x + x, hit.y + y, hit.z + z]);
    }
  }
  const struck = voxelAt(hit.x, hit.y, hit.z);
  if (dig.vein && struck >= 2) {
    const seen = new Set([`${hit.x},${hit.y},${hit.z}`]);
    const edge = [[hit.x, hit.y, hit.z]];
    while (edge.length && more.length < dig.vein) {
      const [x, y, z] = edge.shift();
      for (let i = 0; i < 27 && more.length < dig.vein; i += 1) {
        const at = [x + (i % 3) - 1, y + (Math.floor(i / 3) % 3) - 1, z + Math.floor(i / 9) - 1];
        const type = voxelAt(...at);
        if (seen.has(at.join()) || (type !== 2 && type !== 3)) continue;
        seen.add(at.join());
        edge.push(at);
        more.push(at);
      }
    }
  }
  return more;
}

function breakBlock(gx, gy, gz, quietly = false) {
  const cx = Math.floor(gx / CHUNK_SIZE), cy = Math.floor(gy / CHUNK_SIZE), cz = Math.floor(gz / CHUNK_SIZE);
  const lx = gx - cx * CHUNK_SIZE, ly = gy - cy * CHUNK_SIZE, lz = gz - cz * CHUNK_SIZE;
  const blockType = voxelAt(gx, gy, gz);
  if (!blockType || blockType === UNKNOWN) return;
  chunks[`${cx},${cy},${cz}`].setVoxel(lx, ly, lz, 0);

  const kind = blockType === 3 ? 'gem' : blockType === 2 ? 'ore' : 'rock';
  if (!quietly || kind !== 'rock') playSound(kind);
  recordDeedEvent({ type: 'mine', block: kind });
  createMineParticles(new THREE.Vector3(gx, gy, gz), kind);
  viewShake = Math.max(viewShake, kind === 'gem' ? 0.1 : 0.05);

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      Mine: { chunk_x: cx, chunk_y: cy, chunk_z: cz, x: lx, y: ly, z: lz },
    }));
  }
}

// The first strike always bites immediately; holding on keeps the pick working
// at a steady rhythm instead of asking for a click per block.
function startMining() {
  if (!controls.isLocked || dilemmaActive || cutsceneActive) return;
  miningHeld = true;
  mineCooldown = mineGap();
  mineAtCrosshair();
}
function stopMining() { miningHeld = false; }

document.addEventListener('mousedown', e => {
  if (touching) return;
  if (cutsceneActive) { endCutscene(); return; }
  if (e.button === 0) startMining();
});

document.addEventListener('mouseup', (e) => {
  if (e.button === 0) stopMining();
});
window.addEventListener('blur', stopMining);
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ─────────────────────────────────────────────────────────────
//  WALKING THE WORLD
// ─────────────────────────────────────────────────────────────
const UP            = new THREE.Vector3(0, 1, 0);
const forwardVec    = new THREE.Vector3();
const rightVec      = new THREE.Vector3();
const PLAYER_RADIUS = 0.35;
const EYE_HEIGHT    = 1.6;
let spawned         = false;
let caveMouth       = null;     // where you came in, and where home is
let caveOpenedAt    = 0;
let aimClock        = 0;
let body            = createBodyState();
let viewBob         = 0;
let viewBobX        = 0;
let viewBobY        = 0;
let viewLean        = 0;
let strideGround    = 0;
let landingDip      = 0;
let viewShake       = 0;
let lastCrewText    = '';
let caveVoiceTimer  = null;
let caveVoiceQueue  = [];
let caveVoiceBusy   = false;
let health          = 100;
let downedUntil     = 0;
let downedTilt      = 0;

const crosshairEl = document.getElementById('crosshair');
const hudOreEl = document.getElementById('hud-ore');
const hudCrewEl = document.getElementById('hud-ping');

// The server owns the voxels, so ask it rather than guessing at noise.
function solidAt(bx, by, bz) {
  const size = CHUNK_SIZE;
  const cx = Math.floor(bx / size), cy = Math.floor(by / size), cz = Math.floor(bz / size);
  const chunk = chunks[`${cx},${cy},${cz}`];
  if (!chunk) return false;
  const lx = bx - cx * size, ly = by - cy * size, lz = bz - cz * size;
  return chunk.voxels[lx + ly * size + lz * size * size] >= 1;
}

function chunkLoadedAt(x, y, z) {
  const size = CHUNK_SIZE;
  const chunk = chunks[`${Math.floor(x / size)},${Math.floor(y / size)},${Math.floor(z / size)}`];
  return !!chunk && chunk.loaded;
}

// Nearest patch of open floor with room to stand and step, so nobody starts
// wedged in a pocket of rock. Waits for a decent slice of terrain first, so a
// few early chunks cannot decide where a player begins.
function findSpawn() {
  const all = Object.values(chunks);
  const loaded = all.filter(c => c.loaded);
  // Wait for the whole neighbourhood so the choice does not depend on which
  // chunk arrived first, but not forever if one of them is lost.
  const patience = performance.now() - caveOpenedAt < 5000;
  if (loaded.length < (patience ? Math.max(12, all.length) : 12)) return null;

  const floors = [];
  for (const c of loaded) {
    for (let i = 0; i < c.voxels.length; i++) {
      if (c.voxels[i] < 1) continue;
      const x = i % CHUNK_SIZE, y = Math.floor(i / CHUNK_SIZE) % CHUNK_SIZE, z = Math.floor(i / (CHUNK_SIZE * CHUNK_SIZE));
      const wx = c.cx * CHUNK_SIZE + x, wy = c.cy * CHUNK_SIZE + y, wz = c.cz * CHUNK_SIZE + z;
      if (solidAt(wx, wy + 1, wz) || solidAt(wx, wy + 2, wz)) continue;
      floors.push([wx, wy, wz, wx * wx + wz * wz]);
    }
  }
  if (floors.length === 0) return null;
  floors.sort((a, b) => a[3] - b[3]);
  const fallback = [floors[0][0], floors[0][1] + 2.1, floors[0][2]];

  let best = null, bestScore = -Infinity;
  for (const [wx, wy, wz, far] of floors.slice(0, 400)) {
    let roomy = true;
    for (let dx = -1; dx <= 1 && roomy; dx++)
      for (let dz = -1; dz <= 1 && roomy; dz++)
        for (let dy = 1; dy <= 2 && roomy; dy++)
          if (solidAt(wx + dx, wy + dy, wz + dz)) roomy = false;
    if (!roomy) continue;
    let score = 0;
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dy = 1; dy <= 3; dy++)
          if (!solidAt(wx + dx, wy + dy, wz + dz)) score++;
    // Ground to walk on, a view down the cave, and something to dig in reach.
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        if (solidAt(wx + dx, wy, wz + dz)) score += 1.5;
    const view = openestDirection(wx, wy + 2, wz);
    score += Math.min(view.run, 6) * 7;
    if (view.run >= 3 && view.hit) score += 18;
    score -= Math.sqrt(far) * 0.6;
    if (score > bestScore) { bestScore = score; best = [wx, wy + 2.1, wz]; }
  }
  return best ?? fallback;
}

// Start looking at open cave rather than a wall six inches from your face.
function faceOpenSpace(x, y, z) {
  const { dir, run } = openestDirection(Math.round(x), Math.round(y), Math.round(z));
  if (run > 0) camera.rotation.set(0, Math.atan2(-dir[0], -dir[1]), 0);
}

// The direction with the most open air in front of it, and whether there is
// rock at the far end to walk up to rather than empty dark.
function openestDirection(x, eye, z) {
  let best = { dir: [0, -1], run: -1, hit: false };
  for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) {
    let run = 0, hit = false;
    for (let i = 1; i <= 12; i++) {
      if (solidAt(x + dx * i, eye, z + dz * i) || solidAt(x + dx * i, eye - 1, z + dz * i)) { hit = true; break; }
      run++;
    }
    if (run < 3) hit = false;
    if (Number(hit) * 20 + run > Number(best.hit) * 20 + best.run) best = { dir: [dx, dz], run, hit };
  }
  return best;
}

// Nearest air above a point inside rock.
function liftOut(x, y, z) {
  for (let dy = 0; dy <= 10; dy += 0.25) {
    if (!bodyHits(x, y + dy, z)) return y + dy;
  }
  return y;
}

// True if a body standing at eye height y would overlap rock.
function bodyHits(x, y, z) {
  const minX = Math.round(x - PLAYER_RADIUS), maxX = Math.round(x + PLAYER_RADIUS);
  const minY = Math.round(y - EYE_HEIGHT + 0.05), maxY = Math.round(y + 0.15);
  const minZ = Math.round(z - PLAYER_RADIUS), maxZ = Math.round(z + PLAYER_RADIUS);
  for (let bx = minX; bx <= maxX; bx++)
    for (let by = minY; by <= maxY; by++)
      for (let bz = minZ; bz <= maxZ; bz++)
        if (solidAt(bx, by, bz)) return true;
  return false;
}

// ─────────────────────────────────────────────────────────────
//  FATE CONSEQUENCES
//  The weaver decides which of the 2,000 fates lands on whom. These are the
//  knobs the first families turn: speed, weight, reach, light and sight.
//  Everything else a fate does is data, and client/fates makes it happen.
// ─────────────────────────────────────────────────────────────
function makeFateLayer(id, extra) {
  const el = document.createElement('div');
  el.id = id;
  Object.assign(el.style, {
    position: 'fixed',
    inset: '0',
    pointerEvents: 'none',
    zIndex: '5',
    opacity: '0',
    transition: 'opacity 0.45s ease',
  }, extra || {});
  document.body.appendChild(el);
  return el;
}

const fateTintEl     = makeFateLayer('fate-tint', { mixBlendMode: 'overlay' });
const fateVignetteEl = makeFateLayer('fate-vignette', {
  background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, #000 100%)',
});
const fatePulseEl    = makeFateLayer('fate-pulse', { background: '#000' });
const fateGrainEl    = makeFateLayer('fate-grain', {
  backgroundRepeat: 'repeat',
  opacity: '0',
});
{
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140">'
    + '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/></filter>'
    + '<rect width="140" height="140" filter="url(#n)" opacity="0.55"/></svg>';
  fateGrainEl.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const TINT_COLOURS = {
  ember:  { crimson: '#ff3b1f', amber: '#ffa62b' },
  brine:  { cyan: '#38d6ff', indigo: '#4b5bff' },
  moss:   { jade: '#3ddc84', acid: '#b6ff2e' },
  violet: { violet: '#a35bff', magenta: '#ff3bd0' },
};

const WHISPERS = {
  plead: [
    'Someone asks for water. There is none left.',
    'A voice says your name, then thinks better of it.',
    'Please, it says. Just this once.',
    'Something small is crying two tunnels over.',
  ],
  mock: [
    'Something laughs at the back of the tunnel.',
    'The dark repeats your answer in a bad impression.',
    'It says you were always this honest.',
    'A voice mimics your breathing, slightly wrong.',
  ],
};

function baseFateMods() {
  return {
    speed: 1, jump: 1, gravity: 1, reach: 1, lamp: 1, gloom: 1, fov: 1, sense: 1,
    tremor: 0, tremorAxis: 'lateral', swayRoll: 0, swayPitch: 0,
    invertLook: false, invertStride: false, blur: 0, tint: null,
    vignette: 0, pulse: null, static: 0, mirror: null, whisper: null,
    glitch: 0, lucid: null, grip: 1, mine: 1, time: 1,
  };
}

let fateMods = baseFateMods();
const ledger = createLedger();
const fateList = createFateList(document.getElementById('hud-fates'));
let pushMemory = createPushMemory();
let pushedMods = {};            // what this moment's shoves change, on top
let nextWhisperAt = 0;

function applyFateKnob(kind, pole, mag) {
  switch (kind) {
    case 'stride':   fateMods.speed = mag; break;
    case 'spring':   fateMods.jump = mag; break;
    case 'weight':   fateMods.gravity = mag; break;
    case 'reach':    fateMods.reach = mag; break;
    case 'lamp':     fateMods.lamp = mag; break;
    case 'gloom':    fateMods.gloom = mag; break;
    case 'fov':      fateMods.fov = mag; break;
    case 'sense':    fateMods.sense = mag; break;
    case 'tremor':
      fateMods.tremor = Math.max(fateMods.tremor, mag);
      fateMods.tremorAxis = pole === 'vertical' ? 'vertical' : 'lateral';
      break;
    case 'sway':
      if (pole === 'roll') fateMods.swayRoll = Math.max(fateMods.swayRoll, mag);
      else fateMods.swayPitch = Math.max(fateMods.swayPitch, mag);
      break;
    case 'invert':
      if (pole === 'look') fateMods.invertLook = true;
      else fateMods.invertStride = true;
      break;
    case 'blur':     fateMods.blur = Math.max(fateMods.blur, mag); break;
    case 'ember':
    case 'brine':
    case 'moss':
    case 'violet': {
      const colour = TINT_COLOURS[kind] && TINT_COLOURS[kind][pole];
      if (colour) fateMods.tint = { color: colour, alpha: Math.min(0.5, mag) };
      break;
    }
    case 'vignette': fateMods.vignette = Math.max(fateMods.vignette, mag); break;
    case 'pulse':
      fateMods.pulse = { amp: Math.min(0.55, mag), period: pole === 'heartbeat' ? 2.4 : 0.45 };
      break;
    case 'static':   fateMods.static = Math.max(fateMods.static, mag); break;
    case 'mirror':   fateMods.mirror = pole; break;
    case 'whisper':  fateMods.whisper = pole; break;
    case 'glitch':   fateMods.glitch = Math.max(fateMods.glitch, mag); break;
    case 'lucid':    fateMods.lucid = { type: pole, mul: mag }; break;
    default: break; // vitality and fortune are applied by the server
  }
}

function refreshFateStatics() {
  helmetLight.distance = 26 * Math.max(0.35, fateMods.lamp);
  scene.fog.near = Math.max(3, 12 * fateMods.gloom);
  scene.fog.far = Math.max(20, 70 * fateMods.gloom);
  // A phone held upright sees a thin slice of cave, so it gets a taller one.
  const upright = camera.aspect < 1 ? 1.28 : 1;
  camera.fov = Math.min(118, Math.max(52, settings.fov * fateMods.fov * upright));
  camera.updateProjectionMatrix();
  fates.fit(renderer.domElement.height, camera.fov);
  fateTintEl.style.backgroundColor = fateMods.tint ? fateMods.tint.color : 'transparent';
  fateTintEl.style.opacity = fateMods.tint ? String(fateMods.tint.alpha) : '0';
  fateVignetteEl.style.opacity = String(fateMods.vignette);
  fateGrainEl.style.opacity = String(fateMods.static);
}

function recomputeFates() {
  fateMods = baseFateMods();
  for (const fate of ledger.list) applyFateKnob(fate.kind, fate.pole, fate.magnitude);
  const fx = fates.set(ledger.list, settings.calm);
  for (const name in fx.mods) fateMods[name] = (fateMods[name] ?? 1) * fx.mods[name];
  setFateSound(fx.hear);
  forgetPushes(fx.push, pushMemory);
  pushedMods = {};
  // Earned gear sits under the fates: a bad turn can blunt a good pick, but it
  // cannot take the pick out of your hands.
  fateMods.reach *= gear.reach;
  fateMods.lamp  *= gear.lamp;
  fateMods.speed *= gear.speed;
  fateMods.jump  *= gear.jump;
  // However many pile up, you can still get about and still dig.
  fateMods.speed = Math.min(2.6, Math.max(0.35, fateMods.speed));
  fateMods.jump = Math.min(2.6, Math.max(0.4, fateMods.jump));
  fateMods.gravity = Math.min(2.4, Math.max(0.22, fateMods.gravity));
  fateMods.reach = Math.max(0.3, fateMods.reach);
  if (settings.calm) {
    fateMods.tremor *= 0.15;
    fateMods.swayRoll *= 0.3;
    fateMods.swayPitch *= 0.3;
    fateMods.glitch = 0;
    fateMods.static *= 0.5;
    if (fateMods.pulse) fateMods.pulse = { amp: fateMods.pulse.amp * 0.4, period: 2.4 };
  }
  refreshFateStatics();
}

// The words a fate hangs in the air are the ones that brought it about.
function applyFateStrike(strike) {
  const fate = ledger.add({ ...strike, text: quoteAnswer(strike.source_answer ?? '') }, performance.now());
  fateWeb.found(fate.key);
  recomputeFates();
  hudLog('The cave answers.');
}

function clearFates() {
  ledger.clear();
  pushMemory = createPushMemory();
  eyes.reset();
  recomputeFates();
  fateList.draw([], 0);
}

function tickFates(now) {
  const { begun, said, changed } = ledger.tick(now);
  if (changed) recomputeFates();
  for (const fate of begun) {
    fateWeb.found(fate.key);
    hudLog(`It turns into something else: ${fate.label}.`);
    playSound('thread');
    queueCaveVoice(turnNarration(fate.effect));
  }
  for (const fate of said) hudLog(fate.say);
  fateList.draw(ledger.list, now);
  tickFateWords(now);

  if (fateMods.whisper && now >= nextWhisperAt) {
    const lines = WHISPERS[fateMods.whisper] || WHISPERS.plead;
    hudLog(lines[Math.floor(now / 4200) % lines.length]);
    nextWhisperAt = now + 4200;
  }
}

// ── What a fate does to the writing on the screen ─────────────
const MUDDLE = 'abcdefghijklmnoprstuvwyz';
const muddled = new Map();
let nextMuddleAt = 0;
let nextCallAt = 0;

const muddle = (text, share) => text.replace(/[\p{L}\d]/gu, (letter) => (
  Math.random() < share ? MUDDLE[Math.floor(Math.random() * MUDDLE.length)] : letter));

function tickFateWords(now) {
  const { hud } = fates.fx;
  document.body.classList.toggle('nameless', Boolean(hud.hide));
  if (hud.scramble && now >= nextMuddleAt) {
    nextMuddleAt = now + 260;
    for (const el of document.querySelectorAll('.hud-stat:not(#hud-msg), .hud-fate-name, .deed-title, .deed-line')) {
      const before = muddled.get(el);
      // Somebody wrote to it since, so that is what it really says now.
      const real = before && el.textContent === before.shown ? before.real : el.textContent;
      const shown = muddle(real, 0.75 * hud.scramble);
      muddled.set(el, { real, shown });
      el.textContent = shown;
    }
  } else if (!hud.scramble && muddled.size) {
    for (const [el, { real, shown }] of muddled) if (el.textContent === shown) el.textContent = real;
    muddled.clear();
  }
  if (!hud.called) nextCallAt = 0;
  else if (!nextCallAt) nextCallAt = now + 1500;
  else if (now >= nextCallAt && controls.isLocked) {
    nextCallAt = now + 5200 + Math.random() * 3800;
    hudLog(`${myName}.`);
    playSound('called');
  }
}

let lastCanvasTransform = null;
let lastCanvasFilter = null;

function renderFateVisuals(now) {
  const t = now / 1000;
  let transform = '';
  if (fateMods.tremor > 0) {
    const amp = fateMods.tremor;
    if (fateMods.tremorAxis === 'vertical') {
      transform += `translateY(${Math.sin(t * 41) * amp}px) `;
    } else {
      transform += `translateX(${Math.sin(t * 37) * amp}px) `;
    }
  }
  if (fateMods.swayRoll > 0) transform += `rotate(${Math.sin(t * 1.1) * fateMods.swayRoll}deg) `;
  if (fateMods.swayPitch > 0) transform += `translateY(${Math.sin(t * 1.4) * fateMods.swayPitch * 2}px) `;
  if (downedTilt > 0.01) {
    transform += `rotate(${(downedTilt * 7).toFixed(2)}deg) translateY(${(downedTilt * 42).toFixed(1)}px) `;
  }
  if (Math.abs(viewLean) > 0.01) transform += `rotate(${viewLean.toFixed(2)}deg) `;
  if (Math.abs(viewBobX) + Math.abs(viewBobY) > 0.05) {
    transform += `translate(${viewBobX.toFixed(2)}px, ${(viewBobY + landingDip * 140).toFixed(2)}px) `;
  }
  if (viewShake > 0.01) {
    transform += `translate(${(Math.sin(t * 73) * viewShake * 9).toFixed(2)}px, ${(Math.cos(t * 61) * viewShake * 7).toFixed(2)}px) `;
  }
  if (fateMods.mirror === 'flip') transform += 'scaleX(-1) ';
  if (fateMods.mirror === 'roll') transform += 'rotate(180deg) ';
  if (fateMods.glitch > 0 && Math.sin(t * 23) > 0.965) {
    transform += `translate(${Math.sin(t * 91) * fateMods.glitch * 14}px, ${Math.cos(t * 77) * fateMods.glitch * 8}px) `;
  }
  const nextTransform = transform.trim();
  if (nextTransform !== lastCanvasTransform) {
    renderer.domElement.style.transform = nextTransform;
    lastCanvasTransform = nextTransform;
  }

  let filter = '';
  if (fateMods.blur > 0) filter += `blur(${fateMods.blur}px) `;
  if (fateMods.lucid) {
    filter += fateMods.lucid.type === 'contrast'
      ? `contrast(${fateMods.lucid.mul}) `
      : `saturate(${fateMods.lucid.mul}) `;
  }
  const nextFilter = filter.trim();
  if (nextFilter !== lastCanvasFilter) {
    renderer.domElement.style.filter = nextFilter;
    lastCanvasFilter = nextFilter;
  }

  if (fateMods.pulse) {
    const p = fateMods.pulse;
    fatePulseEl.style.opacity = String(p.amp * (0.5 + 0.5 * Math.sin((t * 2 * Math.PI) / p.period)));
  } else if (fatePulseEl.style.opacity !== '0') {
    fatePulseEl.style.opacity = '0';
  }
}

// ─────────────────────────────────────────────────────────────
//  RENDER LOOP
// ─────────────────────────────────────────────────────────────
function animate(refresh = performance.now()) {
  requestAnimationFrame(animate);
  const playing = controls.isLocked || cutsceneActive;
  if (!pacer.due(refresh, !playing)) return;
  const now = performance.now();
  const gap = now - prevTime;
  const delta = Math.min(gap / 1000, 0.1);
  prevTime = now;
  if (playing && spawned) {
    const softer = pacer.sample(now, gap);
    if (softer) drawAt(softer);
  } else pacer.rest();

  if (session) updateWorld();
  refreshChunks(spawned ? 3 : Infinity);
  tickFates(now);

  mineCooldown = Math.max(0, mineCooldown - delta);
  if (miningHeld && mineCooldown === 0 && !dilemmaActive && !cutsceneActive) {
    if (mineAtCrosshair()) mineCooldown = mineGap();
    else mineCooldown = 0.08;
  }
  if (health <= 0 && downedUntil && now >= downedUntil) {
    setHealth(30);
    queueCaveVoice('The cave lets you up. It expects you to keep going.');
  }
  downedTilt += ((health <= 0 ? 1 : 0) - downedTilt) * Math.min(1, delta * 4.5);
  renderFateVisuals(now);

  if (entering && now - enteringSince > 4000) {
    startStatus.textContent = session?.url === CFG.SOLO_WS_URL
      ? 'Opening the cave.'
      : 'Waking the cave. After a quiet spell this can take a minute.';
  }
  if (session && !spawned) {
    // Wait for the voxels, then take the nearest patch of open floor.
    const spot = findSpawn();
    if (spot) {
      body = createBodyState({ x: spot[0], y: spot[1], z: spot[2], onGround: true });
      camera.position.set(body.x, body.y, body.z);
      if (spawnY === null) { spawnY = spot[1]; caveMouth = { x: spot[0], y: spot[1], z: spot[2] }; }
      faceOpenSpace(spot[0], spot[1], spot[2]);
      viewBob = viewBobX = viewBobY = viewLean = landingDip = 0;
      spawned = true;
      if (entering) caveIsReady();
    }
  }

  if (controls.isLocked && spawned && !cutsceneActive) {
    if (bodyHits(body.x, body.y, body.z)) {
      // Caught inside rock (bad spawn, or terrain arrived late): step out.
      body.y = liftOut(body.x, body.y, body.z);
      body.vx = body.vy = body.vz = 0;
    } else {
      // Movement is a body with weight, not a camera with a cursor: it
      // accelerates, keeps momentum through a jump, slides along walls and
      // steps off ledges with a short grace period to jump back.
      const incapacitated = health <= 0;
      const fwd = incapacitated ? 0 : Number(moveForward) - Number(moveBackward) + stick.forward;
      const strafe = incapacitated ? 0 : Number(moveRight) - Number(moveLeft) + stick.side;
      camera.getWorldDirection(forwardVec);
      forwardVec.y = 0;
      forwardVec.normalize();
      rightVec.crossVectors(forwardVec, UP).normalize();
      let wishX = forwardVec.x * fwd + rightVec.x * strafe;
      let wishZ = forwardVec.z * fwd + rightVec.z * strafe;
      if (fateMods.invertStride) { wishX = -wishX; wishZ = -wishZ; }

      const wanted = {
        wishX, wishZ,
        jump: incapacitated ? false : jumpQueued,
        jumpHeld,
        sprint: (sprintHeld || stick.sprint) && !incapacitated,
        crouch: crouchHeld || incapacitated,
      };
      const moved = stepFated(wanted, delta * fateMods.time, now, incapacitated);
      jumpQueued = false;
      camera.position.set(body.x, body.y, body.z);

      // Landing has weight on the screen as well as in the solver.
      if (moved.jumped) playSound('jump');
      if (moved.landed) {
        playSound('land', moved.fallSpeed / 16);
        landingDip = Math.min(0.16, moved.fallSpeed * 0.009);
        viewShake = Math.max(viewShake, Math.min(0.5, moved.fallSpeed * 0.018));
      }

      // Through a hole in the world: put the player back on solid ground.
      if (body.y < -70) spawned = false;
    }
  } else {
    jumpQueued = false;
  }

  // Head bob follows the ground you are actually covering, and the camera
  // leans into a strafe. Both are small on purpose: you should feel them
  // before you notice them.
  const planar = speedOf(body);
  const bobStrength = Math.min(1, planar / 6) * (body.onGround ? 1 : 0.25);
  viewBob += delta * (2.6 + planar * 0.85);
  // One step per stride of ground actually covered.
  if (controls.isLocked && body.onGround && planar > 0.8) {
    strideGround += planar * delta;
    if (strideGround > (sprintHeld || stick.sprint ? 2.5 : 1.95)) {
      strideGround = 0;
      playSound('step');
      const { stomp } = fates.fx.push;
      if (stomp) { playSound('land', 0.5 * stomp); viewShake = Math.max(viewShake, (settings.calm ? 0.05 : 0.22) * stomp); }
    }
  }
  if (bobStrength > 0.01) {
    viewBobX = Math.cos(viewBob) * 1.35 * bobStrength;
    viewBobY = Math.sin(viewBob * 2) * 1.8 * bobStrength;
  } else {
    viewBobX *= Math.exp(-9 * delta);
    viewBobY *= Math.exp(-9 * delta);
  }
  const wantedLean = -(Number(moveRight) - Number(moveLeft) + stick.side) * Math.min(1, planar / 6) * 1.35;
  viewLean += (wantedLean - viewLean) * Math.min(1, delta * 9);
  landingDip *= Math.exp(-9 * delta);
  viewShake *= Math.exp(-7 * delta);

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += delta;
    if (p.age > 0.5) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      particles.splice(i, 1);
    } else {
      const pos = p.mesh.geometry.attributes.position.array;
      for (let j = 0; j < pos.length; j += 3) {
        pos[j]     += p.velocities[j / 3].x * delta;
        pos[j + 1] += p.velocities[j / 3].y * delta;
        pos[j + 2] += p.velocities[j / 3].z * delta;
        p.velocities[j / 3].y -= 9.8 * delta;
      }
      p.mesh.geometry.attributes.position.needsUpdate = true;
    }
  }

  for (const uuid in otherPlayers) {
    const p = otherPlayers[uuid];
    const dx = p.targetPos.x - p.mesh.position.x;
    const dz = p.targetPos.z - p.mesh.position.z;
    const gap = Math.hypot(dx, dz);
    p.mesh.position.lerp(p.targetPos, 0.2);
    if (gap > 0.06) {
      const wanted = Math.atan2(-dx, -dz);
      let turn = wanted - p.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      p.heading += turn * Math.min(1, delta * 10);
      p.mesh.rotation.y = p.heading;
    }
    animateMiner(p.mesh, delta, gap / Math.max(delta, 0.001));
    // Never let a teammate standing on top of you fill the first-person view.
    const nearX = camera.position.x - p.mesh.position.x;
    const nearZ = camera.position.z - p.mesh.position.z;
    const eyeY = camera.position.y - p.mesh.position.y;
    p.mesh.visible = !(Math.hypot(nearX, nearZ) < 0.6 && eyeY > -0.3 && eyeY < 2.1);
  }

  animatePickaxe(pickaxe, delta, now);
  holdPick(now);
  if (pickaxe) pickaxe.visible = controls.isLocked && spawned && !cutsceneActive && !eyes.outside;
  if (cutsceneActive) animateMiner(selfModel, delta, 0);
  feelFates(now, delta, planar);

  deedClock += delta;
  if (deedClock > 0.5 && spawnY !== null) {
    deedClock = 0;
    const depth = Math.floor(spawnY - camera.position.y);
    if (depth > deedProgress.counters.depth) recordDeedEvent({ type: 'depth', value: depth });
  }

  aimClock += delta;
  if (aimClock > 0.12) {
    aimClock = 0;
    // No reticle over the start screen, and none while a fate is being decided.
    const aiming = controls.isLocked && !dilemmaActive;
    crosshairEl.style.display = controls.isLocked ? 'block' : 'none';
    crosshairEl.classList.toggle('can-mine', aiming && Boolean(voxelInReach()));
  }

  tickCutscene(now);
  fates.draw(now, Math.min(1, planar / 6), () => {
    if (cutsceneActive || !spawned) renderer.render(scene, cutsceneActive ? cineCamera : camera);
    else eyes.look(now, fates.fx, body, eyes.lift(body, solidAt), clearCameraDistance, (eye) => renderer.render(scene, eye));
  });
}

// ─────────────────────────────────────────────────────────────
//  A FATE IN YOUR LEGS
//  The body asks for a step and the fates have their say first: a wind, a
//  rope, a hiccup. client/fates/push.js decides, this carries it out.
// ─────────────────────────────────────────────────────────────
let againstWall = false;
let lifted = false;             // thrown upwards, so nothing cuts the rise short
let doorShutUntil = 0;

const PUSH_SOUNDS = { trip: ['land', 0.3], yank: ['chain'], hiccup: ['hiccup'], creak: ['creak'], hop: ['jump'], rewind: ['whoosh'] };

function stepFated(input, dt, now, helpless) {
  const { push } = fates.fx;
  const world = { bodyHits, loadedAt: chunkLoadedAt };
  let wish = input;
  let pushed = null;
  if (Object.keys(push).length && !helpless) {
    pushed = pushBody(push, pushMemory, body, input, dt, {
      ahead: forwardVec, right: rightVec, home: caveMouth, ore: fates.ores()[0] ?? null, against: againstWall,
    });
    wish = pushed.input;
    const [ix, iy, iz] = pushed.impulse;
    if (ix || iy || iz) {
      const standing = body.onGround && !iy;
      body = applyImpulse(body, ix, iy, iz);
      if (standing) body.onGround = true;
      if (iy > 0) lifted = true;
    }
    if (pushed.hop) body = { ...body, vy: GAIT.jumpSpeed * fateMods.jump, onGround: false };
    if (pushed.climb) body = { ...body, vy: Math.max(body.vy, pushed.climb), onGround: false };
    if (pushed.place && !bodyHits(pushed.place.x, pushed.place.y, pushed.place.z)) moveTo(pushed.place);
    for (const event of pushed.events) {
      if (event.say) hudLog(event.say);
      else if (event === 'skip') skipAhead();
      else if (PUSH_SOUNDS[event]) playSound(...PUSH_SOUNDS[event]);
    }
  }
  pushedMods = pushed?.mods ?? {};
  const grip = fateMods.grip * (pushedMods.grip ?? 1);
  const step = stepBody(body, { ...wish, jumpHeld: wish.jumpHeld || lifted }, dt, world, {
    speed: fateMods.speed * (pushedMods.speed ?? 1),
    jump: fateMods.jump * (pushedMods.jump ?? 1),
    gravity: fateMods.gravity * (pushedMods.gravity ?? 1),
    config: {
      groundAccel: GAIT.groundAccel * grip,
      groundDecel: GAIT.groundDecel * grip,
      maxFall: pushed?.maxFall ?? GAIT.maxFall,
    },
  });
  body = step.state;
  if (pushed?.drift.some(Boolean)) body = carry(body, pushed.drift[0] * dt, pushed.drift[1] * dt, bodyHits);
  againstWall = step.events.hitWall;
  if (body.vy <= 0) lifted = false;

  // Bounce: what you fall with, you get most of back.
  const spring = step.events.landed && push.bounce && !wish.crouch ? step.events.fallSpeed * push.bounce : 0;
  if (spring > 2.4) {
    body = { ...body, vy: Math.min(13, spring), onGround: false };
    lifted = true;
    playSound('boing');
  }
  const doors = fates.doors();
  if (doors.length) walkThrough(doors, now);
  return step.events;
}

function moveTo(spot) {
  body = createBodyState({ x: spot.x, y: spot.y, z: spot.z });
}

/** A few steps further on than you were, with no memory of taking them. */
function skipAhead() {
  for (let far = 6; far >= 2; far -= 0.5) {
    const x = body.x + forwardVec.x * far, z = body.z + forwardVec.z * far;
    for (const up of [0.05, 1.05, -0.95, -1.95, 2.05]) {
      if (bodyHits(x, body.y + up, z) || !bodyHits(x, body.y + up - 1.2, z)) continue;
      moveTo({ x, y: body.y + up, z });
      playSound('whoosh');
      return;
    }
  }
}

/** Into one door and out of another. With only one, back where you started. */
function walkThrough(doors, now) {
  const feet = body.y - EYE_HEIGHT;
  const near = (door) => Math.hypot(door.x - body.x, door.z - body.z) < 0.75 && Math.abs(door.y - feet) < 1.6;
  if (now < doorShutUntil || !doors.some(near)) return;
  const others = doors.filter((door) => !near(door));
  const out = others[Math.floor(Math.random() * others.length)];
  const spot = out ? { x: out.x, y: out.y + EYE_HEIGHT + 0.1, z: out.z } : caveMouth;
  if (!spot) return;
  doorShutUntil = now + 2600;
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0], [0, 0]]) {
    if (bodyHits(spot.x + dx, spot.y, spot.z + dz)) continue;
    moveTo({ x: spot.x + dx, y: spot.y, z: spot.z + dz });
    playSound('creak');
    playSound('whoosh');
    return;
  }
}

// ── In your hands, in your eyes ───────────────────────────────
let nextSwingAt = 0;
const cleanRest = 0.55;         // the scale client/models.js gives the pick

function holdPick(now) {
  if (!pickaxe) return;
  const { held } = fates.fx;
  const t = now / 1000;
  pickaxe.scale.setScalar(cleanRest * (held.size ?? 1));
  if (held.left) { pickaxe.position.x *= -1; pickaxe.rotation.y *= -1; pickaxe.rotation.z *= -1; }
  if (held.loose) {
    const slip = Math.max(0, Math.sin(t * 1.9)) ** 6 * held.loose;
    pickaxe.position.y -= slip * 0.3;
    pickaxe.rotation.z += slip * 1.1;
  }
  if (!held.possessed) return;
  pickaxe.rotation.z += Math.sin(t * 9) * 0.09 * held.possessed;
  if (now >= nextSwingAt && controls.isLocked && !dilemmaActive && !cutsceneActive && health > 0) {
    if (nextSwingAt && !miningHeld && !mineAtCrosshair()) swingPickaxe(pickaxe);
    nextSwingAt = now + 900 + Math.random() * 1400 / held.possessed;
  }
}

const gazeVec = new THREE.Vector3();

function feelFates(now, delta, planar) {
  if (!session || !spawned) return;
  const { fx } = fates;
  camera.getWorldDirection(gazeVec);
  fates.step(delta, now, {
    x: body.x, y: body.y, z: body.z, look: gazeVec, yaw: Math.atan2(-gazeVec.x, -gazeVec.z), speed: planar, ground: body.onGround,
    rope: fx.push.tether ? pushMemory.anchor : null,
  });
  setFateWalking(controls.isLocked && body.onGround && planar > 0.8);
  const felt = eyes.ease(delta, now, fx, { speed: planar });
  if (felt.jolt && controls.isLocked) { viewShake = Math.max(viewShake, felt.jolt * 0.8); playSound('land', felt.jolt); }
  if (felt.thunder) playSound('thunder');
  if (cutsceneActive) return;
  eyes.light(delta, now, fx, 1.6 * fateMods.lamp);
  if (controls.isLocked && !dilemmaActive && (fx.view.drift || fx.view.gaze)) {
    lookEuler.setFromQuaternion(camera.quaternion);
    const slid = eyes.slide(delta, now, fx, lookEuler.x);
    lookEuler.y += slid.yaw;
    lookEuler.x = Math.max(-1.56, Math.min(1.56, lookEuler.x + slid.pitch));
    camera.quaternion.setFromEuler(lookEuler);
  }
  // Watching yourself from behind means there has to be somebody to watch.
  selfModel.visible = eyes.outside;
  if (eyes.outside) {
    selfModel.position.set(body.x, body.y - EYE_HEIGHT, body.z);
    selfModel.rotation.y = Math.atan2(-gazeVec.x, -gazeVec.z);
    animateMiner(selfModel, delta, planar);
  }
}

function fitInterface() {
  const scale = Math.min(window.innerHeight / 820, window.innerWidth / 1300);
  // A phone is held closer, so its panels can be smaller than a monitor's.
  const smallest = touching ? 0.78 : 1;
  document.documentElement.style.setProperty('--ui', clampNumber(scale, smallest, 2.4, 1).toFixed(3));
}
fitInterface();

window.addEventListener('resize', () => {
  fitInterface();
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  refreshFateStatics();
  cineCamera.aspect = aspect;
  cineCamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  drawAt(pacer.scale);
});

refreshDeedPanel();
applyGear();

// A small read-only window into the running game, used by the browser tests
// and useful when diagnosing a live session from the console.
window.__fatebinder = {
  snapshot: () => ({
    id: myId,
    health,
    ore: oreCount,
    body: {
      x: body.x, y: body.y, z: body.z,
      vx: body.vx, vy: body.vy, vz: body.vz,
      onGround: body.onGround,
    },
    activeFates: ledger.size,
    fates: ledger.list.map(({ key, tier, nextLabel }) => ({ key, tier, then: nextLabel })),
    felt: { ...fates.active(), push: Object.keys(fates.fx.push), mods: { ...fateMods } },
    web: fateWeb.size,
    aim: {
      yaw: camera.rotation.y,
      pitch: camera.rotation.x,
      canMine: controls.isLocked && !dilemmaActive && Boolean(voxelInReach()),
    },
    deed: currentDeed(deedProgress)?.id ?? null,
    deedCounters: { ...deedProgress.counters },
    gear: rewardNames(deedProgress),
    downed: health <= 0,
    downedClass: document.body.classList.contains('downed'),
    lastReading,
    cutscene: cutsceneActive ? (cutsceneSpec?.id ?? 'active') : null,
    cutsceneClass: document.body.classList.contains('cutscene'),
    playing: document.body.classList.contains('playing'),
    settings: { ...settings },
    audio: audioStatus(),
    session: session ? { ...session } : null,
    entering,
    models: {
      pickaxeVisible: Boolean(pickaxe?.visible),
      selfVisible: selfModel.visible,
      remote: Object.keys(otherPlayers).length,
    },
  }),
  injectStrike: (strike) => handleFateStrike(strike),
  clearFates: () => clearFates(),
  speak: (text) => queueCaveVoice(text),
  skipCutscene: () => endCutscene(),
  // Turn the view towards a solid line in the cave. Used by the browser test
  // so mining can be exercised through the real click path without depending
  // on where a random cave spawn happens to look.
  aimAtSolid: () => {
    const origin = new THREE.Vector3(body.x, body.y + eyes.lift(body, solidAt), body.z);
    const dir = new THREE.Vector3();
    const limit = 8 * fateMods.reach - 0.2;
    const rockAt = (bx, by, bz) => {
      const size = CHUNK_SIZE;
      const chunk = chunks[`${Math.floor(bx / size)},${Math.floor(by / size)},${Math.floor(bz / size)}`];
      if (!chunk) return false;
      const lx = bx - Math.floor(bx / size) * size;
      const ly = by - Math.floor(by / size) * size;
      const lz = bz - Math.floor(bz / size) * size;
      return chunk.voxels[lx + ly * size + lz * size * size] === 1;
    };
    for (const pitch of [0, -0.35, 0.35, -0.7, 0.7]) {
      for (let step = 0; step < 24; step += 1) {
        const yaw = (step / 24) * Math.PI * 2;
        dir.set(
          Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          -Math.cos(yaw) * Math.cos(pitch),
        ).normalize();
        // The first two blocks on the line must both be plain rock. A held pick
        // then has something to bite without an ore find opening a question.
        let lastRock = null;
        let rocks = 0;
        for (let d = 0.6; d <= limit; d += 0.25) {
          const bx = Math.round(origin.x + dir.x * d);
          const by = Math.round(origin.y + dir.y * d);
          const bz = Math.round(origin.z + dir.z * d);
          const key = `${bx},${by},${bz}`;
          if (key === lastRock || !solidAt(bx, by, bz)) continue;
          if (!rockAt(bx, by, bz)) break;
          lastRock = key;
          rocks += 1;
          if (rocks >= 2) {
            camera.lookAt(origin.x + dir.x * d, origin.y + dir.y * d, origin.z + dir.z * d);
            return true;
          }
        }
      }
    }
    return false;
  },
};

animate();
