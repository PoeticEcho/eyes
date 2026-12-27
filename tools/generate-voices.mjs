// Run with the typhoon-lab tools/tts-api server on localhost.
import { mkdir, writeFile } from 'node:fs/promises';
import data from '../explorer-data.js';

const dir = new URL('../voices/', import.meta.url);
await mkdir(dir, { recursive: true });
const ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(data.lines);
for (const id of ids) {
  if (!Object.hasOwn(data.lines, id)) throw new Error('Unknown line ' + id);
  const response = await fetch('http://127.0.0.1:' + (process.env.TTS_PORT || 8787) + '/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data.lines[id])
  });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/mpeg')) {
    throw new Error(id + ' ' + response.status + ' ' + await response.text());
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length) throw new Error('Empty recording ' + id);
  await writeFile(new URL(id + '.mp3', dir), bytes);
  console.log(id, bytes.length);
}
