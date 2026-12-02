import dataclasses

import numpy as np
import pytest

from vitals import MIN_CONFIDENCE_BREATH, MIN_CONFIDENCE_HEART, estimate_vitals

RATE_HZ = 8.0
WINDOW_COUNT = 240
SUBCARRIERS = 16
BREATH_HZ = 0.25
HEART_HZ = 1.2


def timestamps_ms(count, rate_hz=RATE_HZ):
    return np.round(np.arange(count) * 1000.0 / rate_hz).astype(np.int64)


def synthetic_amp(count, rate_hz=RATE_HZ, breath_hz=None, heart_hz=None, noise=0.3, seed=0):
    rng = np.random.default_rng(seed)
    t = np.arange(count) / rate_hz
    amp = 20.0 + noise * rng.standard_normal((count, SUBCARRIERS))
    for k in range(SUBCARRIERS):
        if breath_hz is not None:
            amp[:, k] += rng.uniform(0.5, 1.5) * np.sin(2 * np.pi * breath_hz * t)
        if heart_hz is not None:
            amp[:, k] += rng.uniform(0.2, 0.6) * np.sin(2 * np.pi * heart_hz * t)
    return amp


def test_breath_rate_is_within_one_rpm_for_clean_breathing():
    amp = synthetic_amp(WINDOW_COUNT, breath_hz=BREATH_HZ, seed=1)

    result = estimate_vitals(amp, timestamps_ms(WINDOW_COUNT))

    assert result.breath_rate_bpm == pytest.approx(15.0, abs=1.0)


def test_heart_rate_is_within_three_bpm_with_breathing_in_the_signal():
    amp = synthetic_amp(WINDOW_COUNT, breath_hz=BREATH_HZ, heart_hz=HEART_HZ, seed=2)

    result = estimate_vitals(amp, timestamps_ms(WINDOW_COUNT))

    assert result.heart_rate_bpm == pytest.approx(72.0, abs=3.0)


def test_breath_rate_survives_timestamp_jitter_and_ten_percent_packet_loss():
    rng = np.random.default_rng(3)
    amp = synthetic_amp(WINDOW_COUNT, breath_hz=BREATH_HZ, heart_hz=HEART_HZ, seed=2)
    ts = timestamps_ms(WINDOW_COUNT) + rng.integers(-15, 16, size=WINDOW_COUNT)
    kept = np.sort(rng.choice(WINDOW_COUNT, size=int(WINDOW_COUNT * 0.9), replace=False))

    result = estimate_vitals(amp[kept], ts[kept].astype(np.int64))

    assert result.breath_rate_bpm == pytest.approx(15.0, abs=1.5)


def test_heart_rate_is_null_at_three_hz_with_too_low_status_and_breath_still_estimated():
    count = 90
    amp = synthetic_amp(count, rate_hz=3.0, breath_hz=BREATH_HZ, heart_hz=HEART_HZ, seed=4)

    result = estimate_vitals(amp, timestamps_ms(count, rate_hz=3.0))

    assert result.heart_rate_bpm is None
    assert result.status == "heart_rate_too_low"
    assert result.breath_rate_bpm == pytest.approx(15.0, abs=1.0)


@pytest.mark.parametrize("seed", range(10, 40))
def test_pure_white_noise_stays_below_the_accepted_confidence_thresholds(seed):
    rng = np.random.default_rng(seed)
    amp = rng.standard_normal((WINDOW_COUNT, SUBCARRIERS))

    result = estimate_vitals(amp, timestamps_ms(WINDOW_COUNT))

    assert result.heart_rate_bpm is None or result.heart_confidence < MIN_CONFIDENCE_HEART
    assert result.breath_rate_bpm is None or result.breath_confidence < MIN_CONFIDENCE_BREATH


def test_ten_second_window_is_warming_up_with_null_values():
    count = 80
    amp = synthetic_amp(count, breath_hz=BREATH_HZ, heart_hz=HEART_HZ, seed=5)

    result = estimate_vitals(amp, timestamps_ms(count))

    assert result.status == "warming_up"
    assert result.heart_rate_bpm is None
    assert result.breath_rate_bpm is None


def test_all_zero_timestamps_report_no_timestamps_status():
    amp = synthetic_amp(WINDOW_COUNT, breath_hz=BREATH_HZ, heart_hz=HEART_HZ, seed=6)

    result = estimate_vitals(amp, np.zeros(WINDOW_COUNT, dtype=np.int64))

    assert result.status == "no_timestamps"
    assert result.heart_rate_bpm is None
    assert result.breath_rate_bpm is None


@pytest.mark.parametrize(
    ("breath_hz", "heart_hz", "noise", "seed"),
    [
        (BREATH_HZ, HEART_HZ, 0.3, 20),
        (0.1, 0.8, 1.0, 21),
        (0.5, 2.0, 2.0, 22),
        (None, None, 1.0, 23),
    ],
)
def test_estimates_stay_inside_physiological_bounds_and_confidence_in_unit_interval(breath_hz, heart_hz, noise, seed):
    amp = synthetic_amp(WINDOW_COUNT, breath_hz=breath_hz, heart_hz=heart_hz, noise=noise, seed=seed)

    result = estimate_vitals(amp, timestamps_ms(WINDOW_COUNT))

    if result.heart_rate_bpm is not None:
        assert 40.0 <= result.heart_rate_bpm <= 120.0
    if result.breath_rate_bpm is not None:
        assert 6.0 <= result.breath_rate_bpm <= 30.0
    assert 0.0 <= result.heart_confidence <= 1.0
    assert 0.0 <= result.breath_confidence <= 1.0


def test_same_input_gives_same_output_and_does_not_mutate_arguments():
    amp = synthetic_amp(WINDOW_COUNT, breath_hz=BREATH_HZ, heart_hz=HEART_HZ, seed=7)
    ts = timestamps_ms(WINDOW_COUNT)
    amp_before = amp.copy()
    ts_before = ts.copy()

    first = estimate_vitals(amp, ts)
    second = estimate_vitals(amp, ts)

    assert first == second
    assert np.array_equal(amp, amp_before)
    assert np.array_equal(ts, ts_before)


def test_returned_estimate_is_immutable():
    amp = synthetic_amp(WINDOW_COUNT, breath_hz=BREATH_HZ, seed=8)

    result = estimate_vitals(amp, timestamps_ms(WINDOW_COUNT))

    with pytest.raises(dataclasses.FrozenInstanceError):
        result.status = "changed"
