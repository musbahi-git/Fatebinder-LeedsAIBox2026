// Where the models and their runtime are loaded from.
//
// The hosted page uses public CDNs. A packaged build ships the runtime and the
// small sentence model beside the game and points here at its own copies, so it
// can read an answer with no connection at all.

const CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1';

export function modelSource(config = globalThis.FATEBINDER_CONFIG ?? {}) {
  const base = globalThis.document?.baseURI;
  const absolute = (path) => (path && base ? new URL(path, base).href : path);
  return {
    transformersUrl: absolute(config.TRANSFORMERS_URL) || CDN,
    wasmPath: absolute(config.WASM_PATH) || '',
    // transformers.js only treats a relative path as local.
    localModelPath: config.MODEL_PATH || '',
  };
}

/** Point a freshly imported transformers.js at the right files. */
export function configureRuntime(mod, source, { localModels = false } = {}) {
  if (!mod.env) return;
  const local = Boolean(localModels && source.localModelPath);
  mod.env.allowLocalModels = local;
  if (local) mod.env.localModelPath = source.localModelPath;
  if (source.wasmPath && mod.env.backends?.onnx?.wasm) {
    // Both files by name: given a bare folder the runtime goes looking for a
    // different build of itself.
    mod.env.backends.onnx.wasm.wasmPaths = {
      mjs: `${source.wasmPath}ort-wasm-simd-threaded.asyncify.mjs`,
      wasm: `${source.wasmPath}ort-wasm-simd-threaded.asyncify.wasm`,
    };
  }
}
