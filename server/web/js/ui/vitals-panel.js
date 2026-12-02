const EMPTY = '—';

const STATUS_LABELS = {
  warming_up: 'aquecendo',
  no_signal: 'sem sinal',
  heart_rate_too_low: 'batimento baixo',
};

function formatRate(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return EMPTY;
  return String(Math.round(Number(value)));
}

export function describeVitals(vitals) {
  if (!vitals || typeof vitals !== 'object') {
    return { breath: EMPTY, heart: EMPTY, status: 'sem leitura' };
  }
  const status = String(vitals.status || '');
  const heartHidden = status === 'heart_rate_too_low';
  return {
    breath: formatRate(vitals.breath_rate_bpm),
    heart: heartHidden ? EMPTY : formatRate(vitals.heart_rate_bpm),
    status: STATUS_LABELS[status] || '',
  };
}

export function createVitalsPanel(root) {
  const breath = root.querySelector('[data-vitals="breath"]');
  const heart = root.querySelector('[data-vitals="heart"]');
  const status = root.querySelector('[data-vitals="status"]');
  return {
    update(vitals) {
      const view = describeVitals(vitals);
      breath.textContent = view.breath;
      heart.textContent = view.heart;
      status.textContent = view.status;
    },
  };
}
