const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('./app-harness');

test('Contacts portrait is a bundled image with an accessible navigation label and vector fallback', () => {
  const app = createApp();
  const html = app.hooks.renderDashboard();
  const tile = html.match(/<button[^>]*aria-label="Contacts"[\s\S]*?<\/button>/)?.[0];
  assert.ok(tile, 'Contacts remains a named button');
  assert.match(tile, /data-view="contacts"/);
  assert.match(tile, /aria-hidden="true"/);
  const portrait = tile.match(/<image[^>]+href="([^"]+)"/);
  assert.ok(portrait, 'generated portrait is displayed over the existing SVG fallback');
  assert.ok(!/^https?:/.test(portrait[1]), 'viewing Contacts does not call an image service');
  const asset = fs.readFileSync(path.join(__dirname, '..', portrait[1]));
  assert.equal(asset.subarray(0, 4).toString(), 'RIFF');
  assert.equal(asset.subarray(8, 12).toString(), 'WEBP');
  assert.ok(asset.length < 100_000, 'portrait remains a small dashboard asset');
  assert.match(tile, /ci-contact-head/);
});

test('Goals and Loans keep their navigation destinations and decorative illustration boundaries', () => {
  const html = createApp().hooks.renderDashboard();
  for (const [label, view] of [['Goals', 'goals'], ['Loans', 'lending']]) {
    const tile = html.match(new RegExp(`<button[^>]*aria-label="${label}"[\\s\\S]*?<\\/button>`))?.[0];
    assert.ok(tile, `${label} remains visible in Command Center`);
    assert.match(tile, new RegExp(`data-view="${view}"`));
    assert.match(tile, /command-illustration[^>]*aria-hidden="true"/);
  }
});

test('a failed portrait hides only its image so the underlying drawing can remain visible', () => {
  const app = createApp();
  const attrs = new Map();
  const target = { matches: selector => selector === 'image.ci-contact-portrait', setAttribute: (key,value) => attrs.set(key,value) };
  for (const listener of app.listeners.error || []) listener({ target });
  assert.equal(attrs.get('visibility'), 'hidden');
  const unrelated = new Map();
  for (const listener of app.listeners.error || []) listener({ target: { matches: () => false, setAttribute: (key,value) => unrelated.set(key,value) } });
  assert.equal(unrelated.size, 0, 'unrelated errors/images are untouched');
});

test('pointer entry replays a finite icon once, but movement inside and reduced motion do not', () => {
  const app = createApp();
  const animation = { currentTime: 5000, playState: 'finished', play() { this.playState = 'running'; } };
  const inside = {};
  const illustration = { getAnimations: () => [animation] };
  const tile = { contains: target => target === inside, querySelector: () => illustration };
  const target = { closest: () => tile };
  for (const listener of app.listeners.pointerover || []) listener({ target, relatedTarget: null });
  assert.equal(animation.currentTime, 0);
  assert.equal(animation.playState, 'running');
  animation.currentTime = 1600;
  for (const listener of app.listeners.pointerover || []) listener({ target, relatedTarget: inside });
  assert.equal(animation.currentTime, 1600, 'moving among the icon and its label does not restart it');
  app.sandbox.window.matchMedia = () => ({ matches: true });
  for (const listener of app.listeners.pointerover || []) listener({ target, relatedTarget: null });
  assert.equal(animation.currentTime, 1600, 'reduced motion prevents replay');
});
