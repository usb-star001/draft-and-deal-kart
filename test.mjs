// Headless play-test: stubs the DOM/canvas, loads game/index.html's script,
// simulates a full race with an autopilot, checks the draft-steal mechanic,
// content counts, and screen-relative input at every view rotation.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const html = readFileSync(new URL('./game/index.html', import.meta.url), 'utf8');
const js = html.match(/<script>([\s\S]*)<\/script>/)[1];
const grad = { addColorStop() {} };
const ctx = new Proxy({}, { get: (t, k) =>
  k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad :
  k === 'measureText' ? () => ({ width: 10 }) : () => {}, set: () => true });
const sandbox = {
  console, URLSearchParams, performance, Math, JSON,
  document: { getElementById: () => ({ getContext: () => ctx, addEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) }) },
  location: { search: '' }, requestAnimationFrame() {}, addEventListener() {},
};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox); vm.runInContext(js, sandbox);
const G = sandbox.__game, S = G.S;
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok', m); };
// content scale
assert(G.TRACKS.length === 24, '24 tracks');
assert(new Set(G.TRACKS.flatMap(t => t.corners)).size >= 200, '216 named corners (unique-ish)');
assert(G.TRACKS.reduce((n, t) => n + t.corners.length, 0) === 216, '216 corners total');
assert(G.DRIVERS.length === 16 && G.ITEMS.length === 12 && G.CUPS.length === 8, '16 drivers, 12 items, 8 cups');
// screen-relative input: world step projected back to screen = key quadrant, all rotations
for (const rot of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2, 0.7]) {
  for (const [key, qx, qy] of [['KeyW', 0, -1], ['KeyS', 0, 1], ['KeyA', -1, 0], ['KeyD', 1, 0]]) {
    const [x, y] = G.keyVector(key, rot);
    const c = Math.cos(-rot), s = Math.sin(-rot);
    const sx = x * c - y * s, sy = x * s + y * c; // inverse-project to screen
    assert(Math.abs(sx - qx) < 1e-9 && Math.abs(sy - qy) < 1e-9, `${key} screen quadrant at rot ${rot.toFixed(2)}`);
  }
}
// full race simulation, autopilot holds W and recentres
G.resetRace(true); S.screen = 'race'; S.keys.KeyW = true;
let steps = 0;
while (S.screen === 'race' && steps < 60 * 600) {
  S.playerX *= 0.92; // autopilot recentring
  G.update(1 / 60); steps++;
}
assert(S.screen === 'results', `race finishes (P${S.finishPos}, ${(steps / 60).toFixed(0)}s sim)`);
assert(S.results.length === 12, '12-kart results');
// draft & deal: sit behind a rival holding an item, meter fills, item is stolen
G.resetRace(true); S.screen = 'race'; S.speed = 99999; S.keys.KeyW = true;
const rival = S.cars[0]; rival.item = G.ITEMS[0];
for (let i = 0; i < 60 * 20 && S.steals === 0; i++) {
  rival.z = (S.pos + 200 * 6) % (200 * 10000); rival.off = S.playerX; rival.total = 1e9;
  S.speed = Math.max(S.speed, 9000); G.update(1 / 60);
}
assert(S.steals >= 1 && S.item && S.item.id === 'chili', 'draft meter steals rival item');
console.log('ALL TESTS PASS');
