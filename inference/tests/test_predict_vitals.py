from unittest import mock

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from service import InferenceService

with mock.patch.object(InferenceService, "__init__", return_value=None):
    import main
from schemas import PersonOut, PredictResponse


class LegacyPredictResponse(BaseModel):
    persons: list[dict]
    calibrated: bool
    source: str
    device: str


PREDICT_BODY = {"packets": [{"seq": 1, "amp": [10.0, 11.0], "phase": [0.0, 0.0], "node_id": "1", "ts_ms": 1000}]}


@pytest.fixture
def predict_calls(monkeypatch):
    response = PredictResponse(
        persons=[PersonOut(id=1, posture="standing", x=0.5, y=1.0, z=2.0, confidence=0.8)],
        calibrated=False,
        source="heuristic",
        device="cpu",
    )
    calls = []

    def fake_predict(packets, room, packets2=None, stereo=False):
        calls.append(len(packets))
        return response

    monkeypatch.setattr(main.svc, "predict", fake_predict)
    return calls


def test_predict_without_vitals_history_keeps_current_fields(predict_calls):
    client = TestClient(main.app)

    response = client.post("/predict", json=PREDICT_BODY)

    assert response.status_code == 200
    body = response.json()
    assert body["persons"] == [
        {"id": 1, "posture": "standing", "profile": "adult", "x": 0.5, "y": 1.0, "z": 2.0, "confidence": 0.8}
    ]
    assert body["calibrated"] is False
    assert body["source"] == "heuristic"
    assert body["device"] == "cpu"
    assert body.get("vitals") is None
    assert predict_calls == [1]


def test_predict_response_validates_against_legacy_model(predict_calls):
    client = TestClient(main.app)

    response = client.post("/predict", json=PREDICT_BODY)

    legacy = LegacyPredictResponse.model_validate(response.json())
    assert legacy.calibrated is False
    assert legacy.source == "heuristic"
    assert legacy.device == "cpu"
    assert len(legacy.persons) == 1


def test_predict_rejects_empty_packets_without_calling_service(predict_calls):
    client = TestClient(main.app)

    response = client.post("/predict", json={"packets": []})

    assert response.status_code == 422
    assert predict_calls == []
