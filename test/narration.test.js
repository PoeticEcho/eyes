const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { lines } = require('../explorer-data.js');
const { createNarrator } = require('../narration.js');

test('every fixed line has a matching recording', () => {
  const dir = join(__dirname, '../voices');
  const files = readdirSync(dir).filter(name => name.endsWith('.mp3'));
  assert.deepEqual(files.sort(), Object.keys(lines).map(id => id + '.mp3').sort());
  for (const file of files) {
    const bytes = readFileSync(join(dir, file));
    assert.ok(bytes.length > 1000 && bytes[0] === 255 && (bytes[1] & 224) === 224, file);
  }
});

function fixture() {
  const settings = { speech: true, recorded: true };
  const spoken = [];
  const audio = {
    hasAttribute() { return !!this.src; },
    removeAttribute() { delete this.src; },
    load() {},
    pause() { this.paused = true; },
    play() {
      this.paused = false;
      return new Promise((resolve, reject) => { this.reject = reject; });
    }
  };
  const host = {
    Audio: function () { return audio; },
    document: { hidden: false },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: {
      getVoices: () => [{ lang: 'en-US', name: 'Koko' }, { lang: 'ko-KR', name: 'Natural' }],
      speak: message => spoken.push(message),
      cancel: () => { spoken.length = 0; }
    }
  };
  return { narrator: createNarrator(host, settings), settings, host, spoken, audio };
}

test('rapid changes and stop invalidate late playback errors', async () => {
  const { narrator, audio, spoken } = fixture();
  narrator.speak(lines['hint-bee'], 'hint-bee');
  const reject = audio.reject;
  narrator.speak(lines['guide-dog'], 'guide-dog');
  reject();
  await Promise.resolve();
  assert.equal(audio.src, 'voices/guide-dog.mp3');
  narrator.stop();
  audio.reject();
  await Promise.resolve();
  assert.equal(audio.paused, true);
  assert.equal(spoken.length, 0);
});

test('failed recording falls back once, using the current Korean line', async () => {
  const { narrator, audio, spoken } = fixture();
  narrator.speak(lines['camera-ai'], 'camera-ai');
  audio.onerror();
  audio.reject();
  await Promise.resolve();
  assert.equal(spoken.length, 1);
  assert.match(spoken[0].text, /에이아이/);
  assert.equal(spoken[0].voice.lang, 'ko-KR');
  narrator.stop();
  assert.equal(spoken.length, 0);
});

test('device preference, scores, mute and hidden tabs', () => {
  const { narrator, audio, host, spoken, settings } = fixture();
  settings.recorded = false;
  narrator.speak(lines.demo, 'demo');
  assert.equal(spoken[0].text, lines.demo.text);
  settings.recorded = true;
  narrator.speak({ text: '38점' });
  assert.equal(spoken[0].text, '38점');
  settings.speech = false;
  narrator.speak(lines.demo, 'demo');
  settings.speech = true;
  host.document.hidden = true;
  narrator.speak(lines.demo, 'demo');
  assert.equal(spoken.length, 0);
  assert.equal(audio.src, undefined);
});
