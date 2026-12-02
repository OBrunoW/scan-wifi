from __future__ import annotations

from dataclasses import dataclass

import numpy as np

HEART_BAND_HZ = (0.8, 2.0)
BREATH_BAND_HZ = (0.1, 0.5)
MIN_RATE_FOR_HEART_HZ = 4.0
MIN_RATE_FOR_BREATH_HZ = 1.0
MIN_WINDOW_BREATH_S = 15.0
MIN_WINDOW_HEART_S = 20.0
MIN_CONFIDENCE_BREATH = 0.85
MIN_CONFIDENCE_HEART = 0.50
MAX_JUMP_BPM_HEART = 10.0
MAX_JUMP_BPM_BREATH = 5.0
SUBCARRIERS_KEPT = 8
MAX_RESAMPLE_HZ = 10.0
NYQUIST_MARGIN = 0.9
MIN_BAND_WIDTH_HZ = 0.2
BAND_TAPER_HZ = 0.05
SPECTRUM_RESOLUTION_HZ = 0.005
PEAK_HALF_WIDTH_HZ = 0.1
HARMONIC_TOLERANCE_HZ = 0.05
HARMONIC_CONFIDENCE_FACTOR = 0.5
MAX_HARMONIC_ORDER = 4
SECONDS_PER_MINUTE = 60.0
MS_PER_SECOND = 1000.0

STATUS_OK = "ok"
STATUS_WARMING_UP = "warming_up"
STATUS_HEART_RATE_TOO_LOW = "heart_rate_too_low"
STATUS_NO_TIMESTAMPS = "no_timestamps"
STATUS_NO_SIGNAL = "no_signal"


@dataclass(frozen=True)
class VitalsEstimate:
    heart_rate_bpm: float | None
    heart_confidence: float
    breath_rate_bpm: float | None
    breath_confidence: float
    effective_rate_hz: float
    window_s: float
    status: str


@dataclass(frozen=True)
class _Peak:
    frequency_hz: float
    confidence: float


def _empty_estimate(status: str, effective_rate_hz: float = 0.0, window_s: float = 0.0) -> VitalsEstimate:
    return VitalsEstimate(
        heart_rate_bpm=None,
        heart_confidence=0.0,
        breath_rate_bpm=None,
        breath_confidence=0.0,
        effective_rate_hz=effective_rate_hz,
        window_s=window_s,
        status=status,
    )


def _has_valid_timestamps(ts_ms: np.ndarray) -> bool:
    if ts_ms.size < 2:
        return False
    return bool(np.all(np.diff(ts_ms) > 0))


def _reduce_subcarriers(amp: np.ndarray) -> np.ndarray | None:
    finite_columns = np.all(np.isfinite(amp), axis=0)
    variance = np.where(finite_columns, np.var(amp, axis=0), 0.0)
    usable = np.flatnonzero(variance > 0.0)
    if usable.size == 0:
        return None
    top = usable[np.argsort(variance[usable])[::-1][:SUBCARRIERS_KEPT]]
    selected = amp[:, top]
    centered = selected - selected.mean(axis=0)
    _, _, components = np.linalg.svd(centered, full_matrices=False)
    return centered @ components[0]


def _resample_uniform(series: np.ndarray, ts_ms: np.ndarray, rate_hz: float) -> np.ndarray:
    step_ms = MS_PER_SECOND / rate_hz
    grid = np.arange(ts_ms[0], ts_ms[-1] + step_ms * 0.5, step_ms)
    grid = grid[grid <= ts_ms[-1]]
    return np.interp(grid, ts_ms, series)


def _detrend(series: np.ndarray) -> np.ndarray:
    positions = np.arange(series.size, dtype=np.float64)
    slope, intercept = np.polyfit(positions, series, 1)
    return series - (slope * positions + intercept)


def _band_mask(frequencies: np.ndarray, low_hz: float, high_hz: float) -> np.ndarray:
    rise_phase = np.clip((frequencies - (low_hz - BAND_TAPER_HZ)) / BAND_TAPER_HZ, 0.0, 1.0)
    fall_phase = np.clip((frequencies - high_hz) / BAND_TAPER_HZ, 0.0, 1.0)
    rise = 0.5 * (1.0 - np.cos(np.pi * rise_phase))
    fall = 0.5 * (1.0 + np.cos(np.pi * fall_phase))
    return rise * fall


def _bandpass(series: np.ndarray, rate_hz: float, low_hz: float, high_hz: float) -> np.ndarray:
    spectrum = np.fft.rfft(series)
    frequencies = np.fft.rfftfreq(series.size, 1.0 / rate_hz)
    return np.fft.irfft(spectrum * _band_mask(frequencies, low_hz, high_hz), n=series.size)


def _parabolic_offset(power: np.ndarray, index: int) -> float:
    if index <= 0 or index >= power.size - 1:
        return 0.0
    left, center, right = power[index - 1], power[index], power[index + 1]
    denominator = left - 2.0 * center + right
    if denominator == 0.0:
        return 0.0
    return float(np.clip(0.5 * (left - right) / denominator, -0.5, 0.5))


def _dominant_peak(series: np.ndarray, rate_hz: float, band_hz: tuple[float, float]) -> _Peak | None:
    nyquist_limit = NYQUIST_MARGIN * rate_hz / 2.0
    low_hz = band_hz[0]
    high_hz = min(band_hz[1], nyquist_limit)
    if high_hz - low_hz < MIN_BAND_WIDTH_HZ:
        return None
    filtered = _bandpass(series, rate_hz, low_hz, high_hz)
    window = np.hanning(filtered.size)
    size = max(filtered.size, int(np.ceil(rate_hz / SPECTRUM_RESOLUTION_HZ)))
    power = np.abs(np.fft.rfft(filtered * window, size)) ** 2
    frequencies = np.fft.rfftfreq(size, 1.0 / rate_hz)
    in_band = (frequencies >= low_hz) & (frequencies <= high_hz)
    band_indices = np.flatnonzero(in_band)
    band_energy = float(power[band_indices].sum())
    if band_indices.size == 0 or band_energy <= 0.0:
        return None
    peak_index = int(band_indices[np.argmax(power[band_indices])])
    resolution = frequencies[1] - frequencies[0]
    peak_hz = float(frequencies[peak_index] + _parabolic_offset(power, peak_index) * resolution)
    peak_hz = float(np.clip(peak_hz, low_hz, high_hz))
    near_peak = in_band & (np.abs(frequencies - peak_hz) <= PEAK_HALF_WIDTH_HZ)
    energy_ratio = float(power[near_peak].sum()) / band_energy
    flat_ratio = float(near_peak.sum()) / float(band_indices.size)
    if flat_ratio >= 1.0:
        return _Peak(peak_hz, 0.0)
    confidence = (energy_ratio - flat_ratio) / (1.0 - flat_ratio)
    return _Peak(peak_hz, float(np.clip(confidence, 0.0, 1.0)))


def _is_breath_harmonic(heart_hz: float, breath_hz: float) -> bool:
    for order in range(2, MAX_HARMONIC_ORDER + 1):
        if abs(heart_hz - order * breath_hz) < HARMONIC_TOLERANCE_HZ:
            return True
    return False


def _estimate_breath(series: np.ndarray, rate_hz: float) -> _Peak | None:
    return _dominant_peak(series, rate_hz, BREATH_BAND_HZ)


def _estimate_heart(series: np.ndarray, rate_hz: float, breath: _Peak | None) -> _Peak | None:
    peak = _dominant_peak(series, rate_hz, HEART_BAND_HZ)
    if peak is None or breath is None:
        return peak
    if _is_breath_harmonic(peak.frequency_hz, breath.frequency_hz):
        return _Peak(peak.frequency_hz, peak.confidence * HARMONIC_CONFIDENCE_FACTOR)
    return peak


def _accepted(peak: _Peak | None, minimum_confidence: float) -> _Peak | None:
    if peak is None or peak.confidence < minimum_confidence:
        return None
    return peak


def _to_bpm(peak: _Peak | None) -> float | None:
    if peak is None:
        return None
    return peak.frequency_hz * SECONDS_PER_MINUTE


def _confidence(peak: _Peak | None) -> float:
    if peak is None:
        return 0.0
    return peak.confidence


def _select_window(amp: np.ndarray, ts_ms: np.ndarray, window_s: float) -> tuple[np.ndarray, np.ndarray]:
    keep = ts_ms >= ts_ms[-1] - window_s * MS_PER_SECOND
    return amp[keep], ts_ms[keep]


def estimate_vitals(amp: np.ndarray, ts_ms: np.ndarray, window_s: float = 30.0) -> VitalsEstimate:
    amp = np.asarray(amp, dtype=np.float64)
    ts_ms = np.asarray(ts_ms, dtype=np.float64)
    if amp.ndim != 2 or ts_ms.ndim != 1 or amp.shape[0] != ts_ms.shape[0]:
        raise ValueError("amp must be (n, subcarriers) and ts_ms must be (n,)")
    if ts_ms.size < 2:
        return _empty_estimate(STATUS_WARMING_UP)
    if not _has_valid_timestamps(ts_ms):
        return _empty_estimate(STATUS_NO_TIMESTAMPS)

    amp, ts_ms = _select_window(amp, ts_ms, window_s)
    covered_s = float((ts_ms[-1] - ts_ms[0]) / MS_PER_SECOND)
    if ts_ms.size < 2 or covered_s < MIN_WINDOW_BREATH_S:
        return _empty_estimate(STATUS_WARMING_UP, window_s=covered_s)

    effective_rate_hz = (ts_ms.size - 1) / covered_s
    if effective_rate_hz < MIN_RATE_FOR_BREATH_HZ:
        return _empty_estimate(STATUS_NO_SIGNAL, effective_rate_hz, covered_s)

    reduced = _reduce_subcarriers(amp)
    if reduced is None:
        return _empty_estimate(STATUS_NO_SIGNAL, effective_rate_hz, covered_s)

    resample_hz = min(effective_rate_hz, MAX_RESAMPLE_HZ)
    series = _detrend(_resample_uniform(reduced, ts_ms, resample_hz))

    breath = _estimate_breath(series, resample_hz)
    heart_allowed = effective_rate_hz >= MIN_RATE_FOR_HEART_HZ and covered_s >= MIN_WINDOW_HEART_S
    heart = _accepted(_estimate_heart(series, resample_hz, breath), MIN_CONFIDENCE_HEART) if heart_allowed else None
    breath = _accepted(breath, MIN_CONFIDENCE_BREATH)

    return VitalsEstimate(
        heart_rate_bpm=_to_bpm(heart),
        heart_confidence=_confidence(heart),
        breath_rate_bpm=_to_bpm(breath),
        breath_confidence=_confidence(breath),
        effective_rate_hz=float(effective_rate_hz),
        window_s=covered_s,
        status=_resolve_status(effective_rate_hz, covered_s, breath),
    )


def _resolve_status(effective_rate_hz: float, covered_s: float, breath: _Peak | None) -> str:
    if effective_rate_hz < MIN_RATE_FOR_HEART_HZ:
        return STATUS_HEART_RATE_TOO_LOW
    if breath is None:
        return STATUS_NO_SIGNAL
    if covered_s < MIN_WINDOW_HEART_S:
        return STATUS_WARMING_UP
    return STATUS_OK
