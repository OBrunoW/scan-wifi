import test from 'node:test';
import assert from 'node:assert/strict';
import { frameToScene } from '../js/adapters/frame-to-scene.js';

test('null people becomes an empty list', () => {
  const state = frameToScene({ people: null, count: 0, room: { width: 5, depth: 4 } });
  assert.deepEqual(state.people, []);
  assert.deepEqual(state.room, { width: 5, depth: 4 });
});

test('person fields map to scene coordinates', () => {
  const state = frameToScene({
    people: [{ id: 1, x: 1.5, y: -0.5, pose: 'lying', confidence: 0.7 }],
    room: { width: 5, depth: 4 },
  });
  assert.deepEqual(state.people, [{ x: 1.5, y: 0, z: -0.5, posture: 'lying', confidence: 0.7 }]);
});

test('person without pose and confidence gets defaults', () => {
  const state = frameToScene({ people: [{ x: 1, y: 2 }] });
  assert.equal(state.people[0].posture, 'standing');
  assert.equal(state.people[0].confidence, 1);
});

test('missing room becomes zero size', () => {
  assert.deepEqual(frameToScene({ people: [] }).room, { width: 0, depth: 0 });
  assert.deepEqual(frameToScene(null), { people: [], room: { width: 0, depth: 0 } });
});

test('does not mutate the frame', () => {
  const frame = { people: [{ x: 1, y: 2, pose: 'sitting' }], room: { width: 3, depth: 3 } };
  const snapshot = structuredClone(frame);
  frameToScene(frame);
  assert.deepEqual(frame, snapshot);
});
