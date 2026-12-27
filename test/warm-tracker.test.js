const test = require('node:test');
const assert = require('node:assert/strict');
const WarmTracker = require('../warm-tracker');
const make = () => new WarmTracker(320, 240, 2.5);
const person = (x, y = 20, score = .9) => ({ class: 'person', score, bbox: [x, y, 23, 55] });

test('rank all candidates and avoid duplicate or irrelevant warmth', () => {
  const t = make();
  t.update([person(20), person(21), person(22), { ...person(100), class: 'horse' }], 0);
  assert.equal(t.frame(30).length, 1);
  t.update([person(20), person(65), person(120), person(200, 20, .99)], 60);
  assert.deepEqual(t.frame(80).map(d => d.box.x), [200, 20, 65]);
});

test('three new targets displace all three old ones even during fade', () => {
  const t = make();
  t.update([20, 65, 120].map(x => person(x)), 0);
  t.frame(30);
  t.update([180, 230, 275].map(x => person(x, 165)), 180);
  assert.deepEqual(t.frame(190).map(d => d.box.x), [180, 230, 275]);
});

test('large pet confidence dips do not blink or start a weak new track', () => {
  const t = make();
  // Rounded detector output from the six centered Labrador crops.
  const count = [.809, .822, .805, .831, .782, .624].map((score, i) => {
    t.update([{ class: 'dog', score, bbox: [24, 2, 276, 237] }], i * 200);
    return t.frame(i * 200).length;
  });
  assert.deepEqual(count, [0, 1, 1, 1, 1, 1]);
  assert.equal(t.frame(1331).length, 0);
});

test('misses and stalled inference both expire without rendering renewing them', () => {
  const t = make();
  t.update([person(14)], 0);
  t.update([], 200);
  t.update([], 400);
  assert.equal(t.frame(410).length, 1);
  assert.equal(t.frame(530).length, 0);
  t.update([person(30)], 550);
  for (let i = 0; i < 150; i++) t.frame(550 + i * 10);
  assert.equal(t.tracks.length, 0);
  t.update([person(40)], 2200);
  t.clear();
  assert.equal(t.frame(2201).length, 0);
});
