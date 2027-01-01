// Writes the texts the server compares answers with, taken from the catalogue.
// Run it after editing a fate family, then rebuild the vectors:
//
//   node scripts/model-texts.mjs
//   cargo run --release -p fatebinder-server --example embed
import { writeFile } from 'node:fs/promises';
import { meaningTexts } from '../fate/weaver.js';

const rows = meaningTexts().map((row) => `  ${JSON.stringify(row)}`);
await writeFile(new URL('../server/model/meanings.json', import.meta.url), `[\n${rows.join(',\n')}\n]\n`);
console.log(`${rows.length} meanings`);
