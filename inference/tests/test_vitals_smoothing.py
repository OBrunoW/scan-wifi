import pytest

from service import smooth_estimate

MAX_JUMP_BPM_HEART = 10.0


def test_jump_of_thirty_bpm_between_frames_is_limited_to_max_jump():
    history = [72.0, 72.0, 72.0, 72.0, 72.0]

    result = smooth_estimate(history, 102.0, MAX_JUMP_BPM_HEART)

    assert result == pytest.approx(72.0 + MAX_JUMP_BPM_HEART)


def test_downward_jump_is_limited_to_max_jump():
    history = [72.0, 72.0, 72.0, 72.0, 72.0]

    result = smooth_estimate(history, 42.0, MAX_JUMP_BPM_HEART)

    assert result == pytest.approx(72.0 - MAX_JUMP_BPM_HEART)


def test_estimate_within_max_jump_is_kept():
    history = [72.0, 72.0, 72.0, 72.0, 72.0]

    result = smooth_estimate(history, 75.0, MAX_JUMP_BPM_HEART)

    assert result == pytest.approx(75.0)


def test_missing_current_estimate_returns_none():
    history = [72.0, 72.0, 72.0, 72.0, 72.0]

    result = smooth_estimate(history, None, MAX_JUMP_BPM_HEART)

    assert result is None
