// Builds everything that goes on the store page:
//
//   dist/web            the browser version, ready to zip
//   dist/windows        Fatebinder.exe and what it needs
//   dist/linux          the same for Linux
//
// Usage: node desktop/build.mjs [web] [windows] [linux]   (all by default)
//
// The Windows server is cross-compiled, which needs the x86_64-pc-windows-gnu
// Rust target and the MinGW linker.

import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, cp, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const DIST = path.join(ROOT, 'dist');
const CACHE = path.join(HERE, '.cache');
const ONLINE = 'wss://fatebinder-2066-server.onrender.com';
const { version } = JSON.parse(await readFile(path.join(HERE, 'package.json')));

const wanted = process.argv.slice(2);
const want = (name) => wanted.length === 0 || wanted.includes(name);

// The sentence model that reads answers, pinned so a build is repeatable.
const MODEL = {
  id: 'Xenova/all-MiniLM-L6-v2',
  revision: '751bff37182d3f1213fa05d7196b954e230abad9',
  files: ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'],
};

async function exists(file) {
  try { await stat(file); return true; } catch { return false; }
}

async function fetchModel() {
  const home = path.join(CACHE, MODEL.revision, MODEL.id);
  for (const name of MODEL.files) {
    const file = path.join(home, name);
    if (await exists(file)) continue;
    const response = await fetch(`https://huggingface.co/${MODEL.id}/resolve/${MODEL.revision}/${name}`);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await response.arrayBuffer()));
  }
  return path.join(CACHE, MODEL.revision);
}

/** The game itself: no tests, no tooling, every library on board. */
async function assembleGame(out) {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const shipped = (file) => !/\.test\.mjs$|package\.json$/.test(file);
  await cp(path.join(ROOT, 'index.html'), path.join(out, 'index.html'));
  for (const dir of ['client', 'fate', 'vendor']) {
    await cp(path.join(ROOT, dir), path.join(out, dir), { recursive: true, filter: shipped });
  }
  const runtime = path.join(out, 'vendor', 'transformers');
  await mkdir(runtime, { recursive: true });
  const modules = path.join(HERE, 'node_modules');
  await cp(path.join(modules, '@huggingface/transformers/dist/transformers.min.js'), path.join(runtime, 'transformers.min.js'));
  await cp(path.join(modules, '@huggingface/transformers/LICENSE'), path.join(runtime, 'LICENSE'));
  for (const ext of ['mjs', 'wasm']) {
    const name = `ort-wasm-simd-threaded.asyncify.${ext}`;
    await cp(path.join(modules, 'onnxruntime-web/dist', name), path.join(runtime, name));
  }
  await cp(await fetchModel(), path.join(out, 'vendor', 'models'), { recursive: true });
  await cp(path.join(ROOT, 'LICENSE'), path.join(out, 'LICENSE.txt'));
  await cp(path.join(HERE, 'THIRD-PARTY.txt'), path.join(out, 'THIRD-PARTY.txt'));
  await writeFile(path.join(out, 'client', 'config.js'), `window.FATEBINDER_CONFIG = ${JSON.stringify({
    WS_URL: ONLINE,
    NARRATOR_DEFAULT: false,
    TRANSFORMERS_URL: './vendor/transformers/transformers.min.js',
    WASM_PATH: './vendor/transformers/',
    MODEL_PATH: './vendor/models/',
  }, null, 2)};\n`);
}

function buildServer(target) {
  const args = ['build', '--release', '--locked', '-p', 'fatebinder-server'];
  if (target) args.push('--target', target);
  execFileSync('cargo', args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER: 'x86_64-w64-mingw32-gcc' },
  });
  const name = target?.includes('windows') ? 'fatebinder-server.exe' : 'fatebinder-server';
  return path.join(ROOT, 'target', target ?? '', 'release', name);
}

async function packageDesktop({ platform, folder, serverFile }) {
  const staging = path.join(DIST, '.staging');
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  for (const name of ['main.mjs', 'icon.png']) await cp(path.join(HERE, name), path.join(staging, name));
  const { devDependencies, scripts, ...manifest } = JSON.parse(await readFile(path.join(HERE, 'package.json')));
  await writeFile(path.join(staging, 'package.json'), JSON.stringify(manifest, null, 2));
  await assembleGame(path.join(staging, 'game'));

  const [built] = await packager({
    dir: staging,
    out: path.join(DIST, '.packaged'),
    overwrite: true,
    platform,
    arch: 'x64',
    name: 'Fatebinder',
    executableName: platform === 'win32' ? 'Fatebinder' : 'fatebinder-bin',
    electronVersion: JSON.parse(await readFile(path.join(HERE, 'node_modules/electron/package.json'))).version,
    appVersion: version,
    asar: true,
    prune: false,
    icon: path.join(HERE, 'icon'),
    extraResource: [serverFile],
    win32metadata: { CompanyName: 'Fatebinder', FileDescription: 'Fatebinder', ProductName: 'Fatebinder' },
  });

  const out = path.join(DIST, folder);
  await rm(out, { recursive: true, force: true });
  await rename(built, out);
  // The game is in English, so the other fifty locale files are dead weight.
  const locales = path.join(out, 'locales');
  for (const file of await readdir(locales)) {
    if (!/^en-(US|GB)\.pak$/.test(file)) await rm(path.join(locales, file));
  }
  await cp(path.join(ROOT, 'LICENSE'), path.join(out, 'FATEBINDER-LICENSE.txt'));
  await cp(path.join(HERE, 'THIRD-PARTY.txt'), path.join(out, 'THIRD-PARTY.txt'));

  if (platform === 'linux') {
    await chmod(path.join(out, 'resources', 'fatebinder-server'), 0o755);
    await cp(path.join(HERE, 'fatebinder.sh'), path.join(out, 'fatebinder'));
    await chmod(path.join(out, 'fatebinder'), 0o755);
  }
  await writeFile(path.join(out, '.itch.toml'),
    `[[actions]]\nname = "play"\npath = "${platform === 'win32' ? 'Fatebinder.exe' : 'fatebinder'}"\n`);
  await rm(staging, { recursive: true, force: true });
  await rm(path.join(DIST, '.packaged'), { recursive: true, force: true });
}

async function zip(folder, name) {
  const file = path.join(DIST, name);
  await rm(file, { force: true });
  execFileSync('zip', ['-q', '-r', '-9', '-y', file, '.'], { cwd: path.join(DIST, folder), stdio: 'inherit' });
  const body = await readFile(file);
  const digest = createHash('sha256').update(body).digest('hex');
  console.log(`${name}  ${(body.length / 1e6).toFixed(1)} MB  sha256 ${digest}`);
}

if (want('web')) {
  await assembleGame(path.join(DIST, 'web'));
  await zip('web', `fatebinder-web-${version}.zip`);
}
if (want('windows')) {
  await packageDesktop({ platform: 'win32', folder: 'windows', serverFile: buildServer('x86_64-pc-windows-gnu') });
  await zip('windows', `fatebinder-windows-${version}.zip`);
}
if (want('linux')) {
  await packageDesktop({ platform: 'linux', folder: 'linux', serverFile: buildServer() });
  await zip('linux', `fatebinder-linux-${version}.zip`);
}
