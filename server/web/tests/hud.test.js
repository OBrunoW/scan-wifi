import test from 'node:test';
import assert from 'node:assert/strict';
import { FpsMeter, describeStream } from '../js/ui/hud.js';

test('fps meter averages over the window and stream description', () => {
  const meter = new FpsMeter(5000);
  for (let ms = 0; ms <= 10000; ms += 20) meter.tick(ms);
  assert.ok(Math.abs(meter.fps() - 50) < 0.5);
  assert.equal(describeStream(1000, 0, 0), 'sem dados');
  assert.equal(describeStream(10000, 1000, 200), 'parado');
  assert.equal(describeStream(1500, 1000, 200), '200 ms');
});
