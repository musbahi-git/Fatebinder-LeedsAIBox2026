// The desktop build.
//
// A thin window around the same game the browser plays. It starts the game
// server beside itself on a private port, so playing alone needs no connection,
// and it still joins the hosted server for caves shared with other people.

import { app, BrowserWindow, Menu, protocol, shell } from 'electron';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.join(HERE, 'game');
const SCHEME = 'fatebinder';
const HOME = `${SCHEME}://game/index.html`;
const ONLINE = 'wss://fatebinder-2066-server.onrender.com';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.onnx': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
};

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `connect-src 'self' blob: data: ws://127.0.0.1:* ${ONLINE} https://huggingface.co https://*.huggingface.co https://*.hf.co`,
].join('; ');

// A real origin of its own, so settings and the model cache persist and
// modules load the way they do on the web.
protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true },
}]);

// Old drivers are on Chromium's blocklist, which would leave a black window.
// The only page here is the game, so try the driver anyway and draw in software
// if there is nothing better.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

let server = null;
let soloUrl = null;
let window = null;

/** Start the bundled server and resolve with its address, or null. */
function startServer() {
  const name = process.platform === 'win32' ? 'fatebinder-server.exe' : 'fatebinder-server';
  const file = app.isPackaged
    ? path.join(process.resourcesPath, name)
    : path.join(HERE, '..', 'target', 'release', name);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 8000);
    const done = (value) => { clearTimeout(timer); resolve(value); };
    server = spawn(file, [], {
      // Port 0 asks the system for a free one; the server prints which.
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0', EXIT_WITH_PARENT: '1' },
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
    });
    let seen = '';
    let found = false;
    server.stdout.on('data', (chunk) => {
      if (found) return;
      seen += chunk;
      const match = seen.match(/Listening on: (127\.0\.0\.1:\d+)/);
      if (match) { found = true; seen = ''; done(`ws://${match[1]}`); }
    });
    server.on('error', () => done(null));
    server.on('exit', () => { server = null; soloUrl = null; done(null); });
  });
}

function gameConfig() {
  return `window.FATEBINDER_CONFIG = ${JSON.stringify({
    WS_URL: process.env.FATEBINDER_SERVER || ONLINE,
    SOLO_WS_URL: soloUrl ?? undefined,
    DESKTOP: true,
    NARRATOR_DEFAULT: false,
    TRANSFORMERS_URL: './vendor/transformers/transformers.min.js',
    WASM_PATH: './vendor/transformers/',
    MODEL_PATH: './vendor/models/',
  })};\n`;
}

async function serve(request) {
  const { pathname } = new URL(request.url);
  const relative = path.normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '');
  if (relative === path.join('client', 'config.js')) {
    return new Response(gameConfig(), { headers: { 'content-type': TYPES['.js'], 'cache-control': 'no-store' } });
  }
  const file = path.join(GAME, relative);
  if (!file.startsWith(GAME + path.sep)) return new Response('Not found', { status: 404 });
  try {
    const body = await readFile(file);
    const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
    return new Response(body, {
      headers: { 'content-type': type, 'content-length': String(body.length), 'content-security-policy': CSP },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: '#090000',
    title: 'Fatebinder',
    icon: path.join(HERE, 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  window.once('ready-to-show', () => { window.maximize(); window.show(); });
  window.on('closed', () => { window = null; });

  const { webContents } = window;
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
      event.preventDefault();
      window.setFullScreen(!window.isFullScreen());
    }
  });
  webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  webContents.on('will-navigate', (event, url) => { if (url !== HOME) event.preventDefault(); });
  webContents.session.setPermissionRequestHandler((_contents, permission, allow) => {
    allow(permission === 'pointerLock' || permission === 'fullscreen');
  });
  window.loadURL(HOME + (process.env.FATEBINDER_QUERY ?? ''));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  // No menu: its shortcuts would close the window on Ctrl+W mid-sprint.
  Menu.setApplicationMenu(null);
  app.whenReady().then(async () => {
    protocol.handle(SCHEME, serve);
    soloUrl = await startServer();
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('quit', () => server?.kill());
}
