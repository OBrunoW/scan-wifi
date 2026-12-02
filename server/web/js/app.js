import { num } from './core/util.js';
import { createMock, parseMockQuery } from './data/mock-people.js';
import { connectWS } from './ws/connection.js';
import { createHud } from './ui/hud.js';
import { createVitalsPanel } from './ui/vitals-panel.js';
import { createScene } from './scene/index.js';
import { frameToScene } from './adapters/frame-to-scene.js';

const wrap = document.getElementById('canvas-wrap');
const udpStatus = document.getElementById('udp-status');
const csiRate = document.getElementById('csi-rate');
const roomSizeEl = document.getElementById('room-size');
const peopleCountEl = document.getElementById('people-count');
const wsStatus = document.getElementById('ws-status');
const mlStatus = document.getElementById('ml-status');

const MOCK_INTERVAL_MS = 200;

let mlSeenAt = 0;

const scene = createScene(wrap);
const hud = createHud(document.getElementById('hud'));
const vitalsPanel = createVitalsPanel(document.getElementById('vitals-panel'));

const SCALE_LABEL = { measured: 'escala: medida', estimated: 'escala: estimada' };
const GEOMETRY_LABEL = { triangle: 'geometria: triângulo', default_angle: 'geometria: ângulo padrão' };

function describeMap(r) {
  const parts = ['auto'];
  if (SCALE_LABEL[r.map_scale]) parts.push(SCALE_LABEL[r.map_scale]);
  if (GEOMETRY_LABEL[r.map_geometry]) parts.push(GEOMETRY_LABEL[r.map_geometry]);
  return parts.join(' · ');
}

function applyStatus(msg) {
  const nowMs = Date.now();
  hud.onStreamFrame(nowMs, Array.isArray(msg.people) ? msg.people.length : 0);
  if (msg.room) roomSizeEl.textContent = describeMap(msg.room);
  vitalsPanel.update(msg.vitals);
  scene.update(frameToScene(msg));

  const people = Array.isArray(msg.people) ? msg.people : [];
  const nodes = num(msg.udp_nodes);
  const live = Array.isArray(msg.udp_live) ? msg.udp_live.map(String) : [];
  if (nodes > 0 && live.length > 0) {
    udpStatus.textContent = `ok:${live.length}`;
    udpStatus.className = 'text-emerald-300';
  } else {
    udpStatus.textContent = 'down';
    udpStatus.className = 'text-amber-300';
  }
  csiRate.textContent = num(msg.csi_rate).toFixed(1);
  peopleCountEl.textContent = String(num(msg.count, people.length));
  if (msg.ml_source) {
    mlSeenAt = nowMs;
  }
  const mlOk = nowMs - mlSeenAt < 2500;
  mlStatus.textContent = mlOk ? 'ok' : 'down';
  mlStatus.className = mlOk
    ? 'border-l border-white/10 px-2 py-2 text-emerald-300'
    : 'border-l border-white/10 px-2 py-2 text-amber-300';
}

function startWebSocket() {
  connectWS({
    onOpen: () => {
      wsStatus.textContent = 'ok';
      wsStatus.className = 'border-l border-white/10 px-2 py-2 text-emerald-300';
    },
    onClose: () => {
      wsStatus.textContent = 'down';
      wsStatus.className = 'border-l border-white/10 px-2 py-2 text-amber-300';
    },
    onMessage: applyStatus,
  });
}

function startMock(options) {
  const mock = createMock(options);
  wsStatus.textContent = 'mock';
  wsStatus.className = 'border-l border-white/10 px-2 py-2 text-amber-300';
  const push = () => applyStatus(mock.frame(Date.now()));
  push();
  setInterval(push, MOCK_INTERVAL_MS);
}

hud.tick(Date.now());
setInterval(() => hud.tick(Date.now()), 250);

const mockOptions = parseMockQuery(window.location.search);
if (mockOptions) startMock(mockOptions);
else startWebSocket();
