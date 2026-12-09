package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws/protocol/eventstream"
	collector "go.opentelemetry.io/proto/otlp/collector/trace/v1"
	tracepb "go.opentelemetry.io/proto/otlp/trace/v1"
	"google.golang.org/protobuf/proto"
)

const (
	syntheticModel = "us.anthropic.claude-synthetic-v1:0"
	syncAnswer     = `{"output":{"message":{"role":"assistant","content":[{"text":"Skycast"}]}},"stopReason":"end_turn","usage":{"inputTokens":12,"outputTokens":3,"totalTokens":15},"metrics":{"latencyMs":1}}`
)

// frame writes one AWS event-stream message, as the Bedrock Runtime service does.
func frame(w io.Writer, typ, payload string) error {
	var h eventstream.Headers
	h.Set(":message-type", eventstream.StringValue("event"))
	h.Set(":event-type", eventstream.StringValue(typ))
	h.Set(":content-type", eventstream.StringValue("application/json"))
	return eventstream.NewEncoder().Encode(w, eventstream.Message{Headers: h, Payload: []byte(payload)})
}

func streamAnswer(w io.Writer) error {
	for _, ev := range [][2]string{
		{"messageStart", `{"role":"assistant"}`},
		{"contentBlockDelta", `{"contentBlockIndex":0,"delta":{"text":"Sky"}}`},
		{"contentBlockDelta", `{"contentBlockIndex":0,"delta":{"text":"cast"}}`},
		{"contentBlockStop", `{"contentBlockIndex":0}`},
		{"messageStop", `{"stopReason":"end_turn"}`},
		{"metadata", `{"usage":{"inputTokens":12,"outputTokens":3,"totalTokens":15},"metrics":{"latencyMs":2}}`},
	} {
		if err := frame(w, ev[0], ev[1]); err != nil {
			return err
		}
	}
	return nil
}

// The page shows the whole program; it must be this file, byte for byte.
func TestPageShowsThisProgram(t *testing.T) {
	page := os.Getenv("BEDROCK_PAGE")
	if page == "" {
		t.Skip("BEDROCK_PAGE is not set")
	}
	doc, err := os.ReadFile(page)
	if err != nil {
		t.Fatal(err)
	}
	program, err := os.ReadFile("main.go")
	if err != nil {
		t.Fatal(err)
	}
	blocks := regexp.MustCompile("(?s)```go\n(.*?)```").FindAllStringSubmatch(string(doc), -1)
	if len(blocks) != 1 {
		t.Fatalf("want one go block on the page, got %d", len(blocks))
	}
	if blocks[0][1] != string(program) {
		t.Fatal("the go block on the page differs from main.go")
	}
	for _, want := range []string{
		"go get github.com/future-agi/traceAI/go/bedrock@v0.1.1",
		"go run .",
	} {
		if !strings.Contains(string(doc), want) {
			t.Errorf("page is missing %q", want)
		}
	}
}

// Run the program against a loopback Bedrock Runtime stand-in and a loopback
// OTLP receiver. The real AWS SDK signs, sends and decodes every request.
func TestProgramExportsOneSpanPerCall(t *testing.T) {
	var paths []string
	var mu sync.Mutex
	aws := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		paths = append(paths, r.URL.Path)
		mu.Unlock()
		if !strings.HasPrefix(r.Header.Get("Authorization"), "AWS4-HMAC-SHA256") {
			t.Error("the request is not signed")
		}
		if strings.HasSuffix(r.URL.Path, "/converse-stream") {
			w.Header().Set("Content-Type", "application/vnd.amazon.eventstream")
			time.Sleep(50 * time.Millisecond)
			if err := streamAnswer(w); err != nil {
				t.Error(err)
			}
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, syncAnswer)
	}))
	defer aws.Close()

	var spans []*tracepb.Span
	var bodies []string
	receiver := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/tracer/v1/traces" {
			t.Errorf("unexpected export %s %s", r.Method, r.URL.Path)
		}
		if r.Header.Get("X-Api-Key") != "synthetic-fi-api" || r.Header.Get("X-Secret-Key") != "synthetic-fi-secret" {
			t.Error("Future AGI keys are not sent as headers")
		}
		if r.Header.Get("Content-Encoding") != "" {
			t.Error("the export is compressed")
		}
		b, err := io.ReadAll(r.Body)
		if err != nil {
			t.Error(err)
			return
		}
		var req collector.ExportTraceServiceRequest
		if err := proto.Unmarshal(b, &req); err != nil {
			t.Error(err)
			return
		}
		mu.Lock()
		defer mu.Unlock()
		bodies = append(bodies, string(b))
		for _, rs := range req.ResourceSpans {
			resource := map[string]string{}
			for _, a := range rs.Resource.Attributes {
				resource[a.Key] = a.Value.GetStringValue()
			}
			if resource["project_name"] != "bedrock-go" || resource["project_type"] != "observe" {
				t.Errorf("resource attributes: %v", resource)
			}
			for _, scope := range rs.ScopeSpans {
				spans = append(spans, scope.Spans...)
			}
		}
		w.Header().Set("Content-Type", "application/x-protobuf")
	}))
	defer receiver.Close()

	temp := t.TempDir()
	for name, value := range map[string]string{
		"AWS_CONFIG_FILE":                    filepath.Join(temp, "config"),
		"AWS_SHARED_CREDENTIALS_FILE":        filepath.Join(temp, "credentials"),
		"AWS_EC2_METADATA_DISABLED":          "true",
		"AWS_ACCESS_KEY_ID":                  "synthetic-access",
		"AWS_SECRET_ACCESS_KEY":              "synthetic-secret",
		"AWS_REGION":                         "us-east-1",
		"AWS_ENDPOINT_URL_BEDROCK_RUNTIME":   aws.URL,
		"BEDROCK_MODEL_ID":                   syntheticModel,
		"FI_API_KEY":                         "synthetic-fi-api",
		"FI_SECRET_KEY":                      "synthetic-fi-secret",
		"OTEL_EXPORTER_OTLP_TRACES_ENDPOINT": receiver.URL + "/tracer/v1/traces",
	} {
		t.Setenv(name, value)
	}

	if err := run(); err != nil {
		t.Fatal(err)
	}

	mu.Lock()
	defer mu.Unlock()
	if len(paths) != 2 || !strings.HasSuffix(paths[0], "/converse") || !strings.HasSuffix(paths[1], "/converse-stream") {
		t.Fatalf("Bedrock Runtime requests: %v", paths)
	}
	names := map[string]bool{}
	for _, s := range spans {
		names[s.Name] = true
		text := map[string]string{}
		ints := map[string]int64{}
		content := ""
		for _, a := range s.Attributes {
			text[a.Key] = a.Value.GetStringValue()
			ints[a.Key] = a.Value.GetIntValue()
			content += a.Value.GetStringValue() + "\n"
		}
		if text["gen_ai.span.kind"] != "LLM" || text["gen_ai.provider.name"] != "aws.bedrock" {
			t.Errorf("%s: span kind or provider: %v", s.Name, text)
		}
		if text["gen_ai.request.model"] != syntheticModel || text["session.id"] != "weather-session" {
			t.Errorf("%s: model or session: %v", s.Name, text)
		}
		if ints["gen_ai.usage.input_tokens"] != 12 || ints["gen_ai.usage.output_tokens"] != 3 || ints["gen_ai.usage.total_tokens"] != 15 {
			t.Errorf("%s: token counts: %v", s.Name, ints)
		}
		if !strings.Contains(content, "Suggest a short name for a weather app.") || !strings.Contains(content, "Skycast") {
			t.Errorf("%s: prompt or answer not captured", s.Name)
		}
		if s.EndTimeUnixNano <= s.StartTimeUnixNano {
			t.Errorf("%s: invalid lifetime", s.Name)
		}
	}
	if len(spans) != 2 || !names["bedrock.Converse"] || !names["bedrock.ConverseStream"] {
		t.Fatalf("want bedrock.Converse and bedrock.ConverseStream, got %v", names)
	}
	for _, secret := range []string{"synthetic-access", "synthetic-secret", "synthetic-fi-api", "synthetic-fi-secret"} {
		for _, b := range bodies {
			if strings.Contains(b, secret) {
				t.Error("a credential reached the exported spans")
			}
		}
	}
}
