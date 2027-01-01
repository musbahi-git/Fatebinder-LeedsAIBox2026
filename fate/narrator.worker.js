// The model lives here, away from the render loop.
//
// A Web Worker keeps token generation off the main thread, so a slow laptop
// can finish a sentence without dropping a frame. The worker loads the pinned
// ONNX build from Hugging Face, caches it in the browser, and answers one
// request at a time.

import { NARRATOR_MODEL, GENERATION_OPTIONS } from './narrator-model.js';
import { modelSource, configureRuntime } from './model-source.js';

let generatorPromise = null;
let chain = Promise.resolve();
let source = modelSource({});
let lastProgress = 0;

function post(message) {
  self.postMessage(message);
}

async function getGenerator() {
  if (!generatorPromise) {
    generatorPromise = (async () => {
      const mod = await import(source.transformersUrl);
      configureRuntime(mod, source);
      if (mod.env) mod.env.useBrowserCache = true;
      return mod.pipeline('text-generation', NARRATOR_MODEL.id, {
        dtype: NARRATOR_MODEL.dtype,
        revision: NARRATOR_MODEL.revision,
        progress_callback: (p) => {
          const loaded = Number(p?.loaded) || 0;
          if (p?.status !== 'progress' || loaded < 1e6) return;
          const progress = Math.min(1, loaded / NARRATOR_MODEL.downloadBytes);
          if (progress - lastProgress < 0.01) return;
          lastProgress = progress;
          post({ type: 'progress', progress });
        },
      });
    })().catch((err) => {
      generatorPromise = null;
      throw err;
    });
  }
  return generatorPromise;
}

async function warm() {
  await getGenerator();
  post({ type: 'ready' });
}

// The pipeline returns the whole chat for a chat-style request. The line is the
// content of the last assistant turn; older builds return a plain string.
function replyText(output) {
  const first = Array.isArray(output) ? output[0]?.generated_text : output;
  if (typeof first === 'string') return first;
  if (Array.isArray(first)) {
    for (let i = first.length - 1; i >= 0; i -= 1) {
      const message = first[i];
      if (message && message.role === 'assistant' && typeof message.content === 'string') {
        return message.content;
      }
    }
  }
  return '';
}

async function generate(id, messages, options) {
  try {
    const generator = await getGenerator();
    const output = await generator(messages, {
      ...GENERATION_OPTIONS,
      ...(options && typeof options === 'object' ? options : {}),
    });
    post({ type: 'result', id, text: replyText(output) });
  } catch (err) {
    post({ type: 'error', id, message: String(err && err.message ? err.message : err) });
  }
}

self.onmessage = (event) => {
  const msg = event.data ?? {};
  if (msg.type === 'warm') {
    if (msg.source) source = msg.source;
    chain = chain.then(warm).catch((err) => {
      post({ type: 'fatal', message: String(err && err.message ? err.message : err) });
    });
    return;
  }
  if (msg.type === 'generate') {
    chain = chain.then(() => generate(msg.id, msg.messages, msg.options));
  }
};
