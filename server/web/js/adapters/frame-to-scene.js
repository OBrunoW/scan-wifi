const DEFAULT_POSTURE = 'standing';
const DEFAULT_CONFIDENCE = 1;

function finiteOr(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function personToScene(person) {
  return {
    x: finiteOr(person?.x, 0),
    y: 0,
    z: finiteOr(person?.y, 0),
    posture: person?.pose || DEFAULT_POSTURE,
    confidence: finiteOr(person?.confidence, DEFAULT_CONFIDENCE),
  };
}

function roomToScene(room) {
  return {
    width: finiteOr(room?.width, 0),
    depth: finiteOr(room?.depth, 0),
  };
}

export function frameToScene(frame) {
  const people = Array.isArray(frame?.people) ? frame.people : [];
  return {
    people: people.map(personToScene),
    room: roomToScene(frame?.room),
  };
}
