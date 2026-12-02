package bridge

import (
	"encoding/json"
	"testing"
	"time"
)

func floatPtr(v float64) *float64 { return &v }

func TestInferPredictRespDecodesVitalsBlock(t *testing.T) {
	body := `{"persons":[],"calibrated":true,"source":"cnn","device":"cuda",` +
		`"vitals":{"heart_rate_bpm":null,"heart_confidence":0.1,"breath_rate_bpm":15.0,` +
		`"breath_confidence":0.8,"effective_rate_hz":20,"window_s":30,"status":"ok"}}`

	var resp InferPredictResp
	if err := json.Unmarshal([]byte(body), &resp); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if resp.Vitals == nil {
		t.Fatal("Vitals is nil, want decoded block")
	}
	if resp.Vitals.HeartRateBPM != nil {
		t.Errorf("HeartRateBPM = %v, want nil", *resp.Vitals.HeartRateBPM)
	}
	if resp.Vitals.BreathRateBPM == nil || *resp.Vitals.BreathRateBPM != 15.0 {
		t.Errorf("BreathRateBPM = %v, want 15.0", resp.Vitals.BreathRateBPM)
	}
	if resp.Vitals.Status != "ok" {
		t.Errorf("Status = %q, want %q", resp.Vitals.Status, "ok")
	}
	if resp.Source != "cnn" {
		t.Errorf("Source = %q, want %q", resp.Source, "cnn")
	}
}

func TestInferPredictRespHeartRateNullability(t *testing.T) {
	cases := []struct {
		name string
		body string
		want *float64
	}{
		{"null heart rate stays nil", `{"vitals":{"heart_rate_bpm":null}}`, nil},
		{"missing heart rate stays nil", `{"vitals":{"status":"warming_up"}}`, nil},
		{"numeric heart rate is kept", `{"vitals":{"heart_rate_bpm":72.5}}`, floatPtr(72.5)},
		{"zero heart rate is not nil", `{"vitals":{"heart_rate_bpm":0}}`, floatPtr(0)},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var resp InferPredictResp
			if err := json.Unmarshal([]byte(tc.body), &resp); err != nil {
				t.Fatalf("unmarshal: %v", err)
			}
			if resp.Vitals == nil {
				t.Fatal("Vitals is nil, want decoded block")
			}
			got := resp.Vitals.HeartRateBPM
			if (got == nil) != (tc.want == nil) {
				t.Fatalf("HeartRateBPM = %v, want %v", got, tc.want)
			}
			if got != nil && *got != *tc.want {
				t.Errorf("HeartRateBPM = %v, want %v", *got, *tc.want)
			}
		})
	}
}

func TestInferPredictRespWithoutVitalsLeavesNil(t *testing.T) {
	cases := []struct {
		name string
		body string
	}{
		{"no vitals key", `{"persons":[],"calibrated":false,"source":"cnn"}`},
		{"null vitals", `{"persons":[],"vitals":null}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var resp InferPredictResp
			if err := json.Unmarshal([]byte(tc.body), &resp); err != nil {
				t.Fatalf("unmarshal: %v", err)
			}
			if resp.Vitals != nil {
				t.Errorf("Vitals = %+v, want nil", *resp.Vitals)
			}
		})
	}
}

func TestFrameSerializesVitalsKeyOnlyWhenSet(t *testing.T) {
	cases := []struct {
		name    string
		vitals  *InferVitals
		wantKey bool
	}{
		{"vitals set emits key", &InferVitals{BreathRateBPM: floatPtr(15), Status: "ok"}, true},
		{"vitals nil omits key", nil, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			raw, err := json.Marshal(Frame{Vitals: tc.vitals})
			if err != nil {
				t.Fatalf("marshal: %v", err)
			}
			var fields map[string]json.RawMessage
			if err := json.Unmarshal(raw, &fields); err != nil {
				t.Fatalf("unmarshal fields: %v", err)
			}
			_, present := fields["vitals"]
			if present != tc.wantKey {
				t.Errorf("vitals key present = %v, want %v; json = %s", present, tc.wantKey, raw)
			}
		})
	}
}

func TestPublishUDPStatusCopiesVitalsWithoutDependingOnSource(t *testing.T) {
	cases := []struct {
		name       string
		ml         *InferenceClient
		wantVitals bool
	}{
		{
			name:       "response without source still carries vitals",
			ml:         &InferenceClient{last: InferPredictResp{Vitals: &InferVitals{Status: "ok"}}, ok: true, lastOKAt: time.Now()},
			wantVitals: true,
		},
		{
			name:       "response with source carries vitals",
			ml:         &InferenceClient{last: InferPredictResp{Source: "cnn", Vitals: &InferVitals{Status: "ok"}}, ok: true, lastOKAt: time.Now()},
			wantVitals: true,
		},
		{
			name:       "stale response drops vitals",
			ml:         &InferenceClient{last: InferPredictResp{Source: "cnn", Vitals: &InferVitals{Status: "ok"}}, ok: false, lastOKAt: time.Now()},
			wantVitals: false,
		},
		{
			name:       "no inference client leaves vitals nil",
			ml:         nil,
			wantVitals: false,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			hub := NewHub()
			p := &Processor{hub: hub, ml: tc.ml}
			p.publishUDPStatus()
			got := hub.latest.Vitals != nil
			if got != tc.wantVitals {
				t.Errorf("Frame.Vitals set = %v, want %v", got, tc.wantVitals)
			}
		})
	}
}
