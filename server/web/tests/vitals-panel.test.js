import test from 'node:test';
import assert from 'node:assert/strict';
import { describeVitals } from '../js/ui/vitals-panel.js';

test('missing vitals shows no reading', () => {
  assert.deepEqual(describeVitals(undefined), { breath: '—', heart: '—', status: 'sem leitura' });
});

test('null heart rate shows dash and rounds breath', () => {
  const view = describeVitals({ heart_rate_bpm: null, breath_rate_bpm: 15.6, status: 'ok' });
  assert.equal(view.heart, '—');
  assert.equal(view.breath, '16');
});

test('status labels are translated', () => {
  assert.equal(describeVitals({ status: 'warming_up' }).status, 'aquecendo');
  assert.equal(describeVitals({ status: 'no_signal' }).status, 'sem sinal');
});

test('heart_rate_too_low hides heart rate', () => {
  const view = describeVitals({ heart_rate_bpm: 40, breath_rate_bpm: 12, status: 'heart_rate_too_low' });
  assert.equal(view.heart, '—');
  assert.equal(view.breath, '12');
});
