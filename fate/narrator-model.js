// The local narrator model and the exact build this project loads.
//
// The weights live on Hugging Face and are pinned to a commit, so a later
// upload cannot change what the game runs. The quantised build is about 1.1GB;
// the browser caches it after the first load, and it is only fetched after the
// player has started a game. The narrator worker is the only place that touches
// it, and it does so off the main thread.

export const NARRATOR_MODEL = Object.freeze({
  id: 'onnx-community/Llama-3.2-1B-Instruct-ONNX',
  revision: '82ac69368916173bad498ad390290faab92d4fb0',
  dtype: 'q4f16',
  parameters: '1B',
  downloadBytes: 1089755422,
  page: 'https://huggingface.co/onnx-community/Llama-3.2-1B-Instruct-ONNX',
});

export const TRANSFORMERS_URL =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1';

// One short spoken line. The system prompt carries the cave's voice, so the
// model only has to write a single sentence in it.
export const GENERATION_OPTIONS = Object.freeze({
  max_new_tokens: 36,
  do_sample: true,
  temperature: 0.8,
  top_p: 0.9,
  repetition_penalty: 1.1,
});

// The model is asked for one line at a time. Kept beside the options so the
// worker and the tests agree on the shape of a request.
export const NARRATOR_SYSTEM_PROMPT = [
  'You are the voice of a deep, ancient cave speaking to a miner who is alone in the dark.',
  'You are cold, patient and cruel.',
  'You speak in second person, present tense, in short hard sentences.',
  'You never explain, never comfort, never break character, and never mention numbers, health, games or rules.',
  'You answer with one sentence and nothing else.',
].join(' ');
