package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"sync"
	"testing"

	"github.com/anthropics/anthropic-sdk-go"
	"github.com/anthropics/anthropic-sdk-go/option"
	traceaianthropic "github.com/future-agi/traceAI/go/anthropic"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/sdk/trace/tracetest"
)

// Synthetic values. None of them is a real credential or reaches a network.
const syntheticKey = "sk-ant-synthetic-key-0480"
const privatePrompt = "PRIVATE_PROMPT_480"
const privateAnswer = "PRIVATE_ANSWER_480"
const privateCity = "PRIVATE_CITY_480"
const privateError = "PRIVATE_ERROR_480"
const testModel = "claude-sonnet-5-5"

// The first call asks for get_weather. Its usage has 12 uncached input tokens,
// 100 cache-read tokens and 20 cache-write tokens.
const toolReply = `{"id":"msg_tool","type":"message","role":"assistant","model":"claude-sonnet-5-5","content":[{"type":"tool_use","id":"toolu_480","name":"get_weather","input":{"city":"PRIVATE_CITY_480"}}],"stop_reason":"tool_use","stop_sequence":null,"usage":{"input_tokens":12,"cache_creation_input_tokens":20,"cache_read_input_tokens":100,"output_tokens":22}}`

// The second call answers, as JSON or as server-sent events.
const answerReply = `{"id":"msg_answer","type":"message","role":"assistant","model":"claude-sonnet-5-5","content":[{"type":"text","text":"PRIVATE_ANSWER_480"}],"stop_reason":"end_turn","stop_sequence":null,"usage":{"input_tokens":40,"output_tokens":9}}`

const answerStream = `event: message_start
data: {"type":"message_start","message":{"id":"msg_answer","type":"message","role":"assistant","model":"claude-sonnet-5-5","content":[],"stop_reason":null,"stop_sequence":null,"usage":{"input_tokens":40,"output_tokens":1}}}

event: content_block_start
data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"PRIVATE_ANSWER_480"}}

event: content_block_stop
data: {"type":"content_block_stop","index":0}

event: message_delta
data: {"type":"message_delta","delta":{"stop_reason":"end_turn","stop_sequence":null},"usage":{"output_tokens":9}}

event: message_stop
data: {"type":"message_stop"}

`

const rateLimitReply = `{"type":"error","error":{"type":"rate_limit_error","message":"PRIVATE_ERROR_480"},"request_id":"req_480"}`

var hideSwitches = []string{
	"FI_HIDE_INPUTS", "FI_HIDE_OUTPUTS", "FI_HIDE_INPUT_MESSAGES", "FI_HIDE_OUTPUT_MESSAGES",
	"FI_HIDE_INPUT_TEXT", "FI_HIDE_OUTPUT_TEXT", "FI_HIDE_INPUT_IMAGES", "FI_HIDE_LLM_INVOCATION_PARAMETERS",
}

// privacyEnv sets every FI_HIDE_* switch to false, then the given ones to
// true. The middleware reads them when the client is built.
func privacyEnv(t *testing.T, hidden ...string) {
	t.Helper()
	for _, name := range hideSwitches {
		t.Setenv(name, "false")
	}
	for _, name := range hidden {
		t.Setenv(name, "true")
	}
}

// fakeAPI records what a local Messages endpoint received.
type fakeAPI struct {
	mu     sync.Mutex
	bodies []string
	keys   []string
}

func (f *fakeAPI) record(r *http.Request) int {
	body, _ := io.ReadAll(r.Body)
	f.mu.Lock()
	defer f.mu.Unlock()
	f.bodies = append(f.bodies, string(body))
	f.keys = append(f.keys, r.Header.Get("X-Api-Key"))
	return len(f.bodies)
}

func (f *fakeAPI) snapshot() ([]string, []string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]string(nil), f.bodies...), append([]string(nil), f.keys...)
}

func reply(w http.ResponseWriter, status int, contentType, body string) {
	w.Header().Set("Content-Type", contentType)
	w.WriteHeader(status)
	_, _ = io.WriteString(w, body)
}

// agentServer answers the first Messages call with a tool_use message and the
// second with the answer, as JSON or, for a stream, as server-sent events.
func agentServer(t *testing.T, api *fakeAPI, stream bool) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch n := api.record(r); {
		case n == 1:
			reply(w, http.StatusOK, "application/json", toolReply)
		case stream:
			reply(w, http.StatusOK, "text/event-stream", answerStream)
		default:
			reply(w, http.StatusOK, "application/json", answerReply)
		}
	}))
	t.Cleanup(srv.Close)
	return srv
}

// middlewareScope is the instrumentation scope of the spans that the middleware
// opens itself, the module path.
const middlewareScope = "github.com/future-agi/traceAI/go/anthropic"

// spanMode is how each Messages span comes about. By default anthropic-sdk-go
// opens the span and the middleware adds its attributes to it; the SDK then sets
// the model, the token counts and the error status. With the SDK's spans off,
// the middleware opens the span and sets all of them itself. Every test runs in
// both modes, so the middleware's own token and error code is exercised too.
type spanMode struct {
	name   string
	own    bool
	client func(tp *sdktrace.TracerProvider, url string) anthropic.Client
}

var spanModes = []spanMode{
	{name: "sdk-span", client: testClient},
	{name: "middleware-span", own: true, client: middlewareSpanClient},
}

// testClient is the program's own client, pointed at the local endpoint.
func testClient(tp *sdktrace.TracerProvider, url string) anthropic.Client {
	return newClient(tp, option.WithBaseURL(url), option.WithAPIKey(syntheticKey), option.WithMaxRetries(0))
}

// middlewareSpanClient is newClient with the SDK's spans off.
func middlewareSpanClient(tp *sdktrace.TracerProvider, url string) anthropic.Client {
	return anthropic.NewClient(
		option.WithoutOpenTelemetry(),
		option.WithMiddleware(traceaianthropic.Middleware(traceaianthropic.WithTracerProvider(tp))),
		option.WithBaseURL(url), option.WithAPIKey(syntheticKey), option.WithMaxRetries(0),
	)
}

// checkScope fails unless the span was opened by the component that mode says.
func checkScope(t *testing.T, mode spanMode, span tracetest.SpanStub) {
	t.Helper()
	if scope := span.InstrumentationScope.Name; (scope == middlewareScope) != mode.own {
		t.Errorf("%s opened by %q in mode %s", span.Name, scope, mode.name)
	}
}

func recordingProvider(t *testing.T) (*sdktrace.TracerProvider, *tracetest.InMemoryExporter) {
	t.Helper()
	exporter := tracetest.NewInMemoryExporter()
	provider := sdktrace.NewTracerProvider(sdktrace.WithSyncer(exporter))
	t.Cleanup(func() {
		if err := provider.Shutdown(context.Background()); err != nil {
			t.Error(err)
		}
	})
	return provider, exporter
}

func attrs(span tracetest.SpanStub) map[string]attribute.Value {
	m := make(map[string]attribute.Value, len(span.Attributes))
	for _, kv := range span.Attributes {
		m[string(kv.Key)] = kv.Value
	}
	return m
}

// pairs returns a span's attributes as sorted key=value strings.
func pairs(span tracetest.SpanStub) string {
	var out []string
	for _, kv := range span.Attributes {
		out = append(out, string(kv.Key)+"="+kv.Value.Emit())
	}
	sort.Strings(out)
	return strings.Join(out, " ")
}

func names(spans tracetest.SpanStubs) []string {
	var out []string
	for _, span := range spans {
		out = append(out, span.Name)
	}
	return out
}

func wantInt(t *testing.T, a map[string]attribute.Value, key string, want int64) {
	t.Helper()
	if v, ok := a[key]; !ok || v.AsInt64() != want {
		t.Errorf("%s = %s, want %d", key, v.Emit(), want)
	}
}

// Exercise the real application functions, the released middleware and the
// real SDK against a local Messages endpoint. No network, no credentials, no
// model spend.
func TestAgentRunHasOneLLMSpanPerCall(t *testing.T) {
	for _, mode := range spanModes {
		for _, privacy := range []struct {
			name   string
			hidden []string
		}{
			{name: "default"},
			{name: "hide_inputs_and_outputs", hidden: []string{"FI_HIDE_INPUTS", "FI_HIDE_OUTPUTS"}},
		} {
			for _, stream := range []bool{false, true} {
				t.Run(fmt.Sprintf("%s/%s/stream=%t", mode.name, privacy.name, stream), func(t *testing.T) {
					testAgentRun(t, mode, privacy.hidden, stream)
				})
			}
		}
	}
}

func testAgentRun(t *testing.T, mode spanMode, hiddenSwitches []string, stream bool) {
	privacyEnv(t, hiddenSwitches...)
	hidden := len(hiddenSwitches) > 0
	tp, exporter := recordingProvider(t)
	api := &fakeAPI{}
	client := mode.client(tp, agentServer(t, api, stream).URL)

	ctx := traceaianthropic.ContextWithSessionID(context.Background(), "session-480")
	ctx = traceaianthropic.ContextWithUserID(ctx, "user-480")
	answer, err := runAgent(ctx, client, tp.Tracer("anthropic-go-example"), testModel, privatePrompt, stream)
	if err != nil || answer != privateAnswer {
		t.Fatalf("answer = %q, error = %v", answer, err)
	}

	// The application requests are unchanged by the privacy settings, and the
	// SDK sent the API key, so its absence from the spans below means something.
	bodies, keys := api.snapshot()
	if len(bodies) != 2 || !strings.Contains(bodies[0], privatePrompt) ||
		!strings.Contains(bodies[1], privateCity) || !strings.Contains(bodies[1], "tool_result") {
		t.Fatalf("unexpected application requests: %v", bodies)
	}
	for _, key := range keys {
		if key != syntheticKey {
			t.Fatalf("the server got API key %q", key)
		}
	}

	spans := exporter.GetSpans()
	var agent tracetest.SpanStub
	var llm []tracetest.SpanStub
	for _, span := range spans {
		var want string
		switch span.Name {
		case "anthropic.messages.create":
			llm = append(llm, span)
			continue
		case "weather-agent":
			agent = span
			want = "gen_ai.agent.name=weather-agent gen_ai.operation.name=invoke_agent gen_ai.span.kind=AGENT session.id=session-480 user.id=user-480"
		case "execute_tool get_weather":
			want = "gen_ai.operation.name=execute_tool gen_ai.span.kind=TOOL gen_ai.tool.call.id=toolu_480 gen_ai.tool.name=get_weather session.id=session-480 user.id=user-480"
		default:
			t.Errorf("unexpected span %q", span.Name)
			continue
		}
		// Custom spans carry identity, session and status metadata only.
		if got := pairs(span); got != want {
			t.Errorf("%s attributes = %s, want only %s", span.Name, got, want)
		}
		if span.Status.Code != codes.Unset || len(span.Events) != 0 {
			t.Errorf("%s unexpectedly carries a status or events", span.Name)
		}
	}
	// One LLM span per Messages call, streamed or not.
	if len(spans) != 4 || len(llm) != len(bodies) || !agent.SpanContext.IsValid() || agent.Parent.IsValid() {
		t.Fatalf("got spans %v, want the agent, the tool and one LLM span per call", names(spans))
	}
	for _, span := range spans {
		if span.Name != "weather-agent" && (span.Parent.SpanID() != agent.SpanContext.SpanID() ||
			span.SpanContext.TraceID() != agent.SpanContext.TraceID()) {
			t.Errorf("%s is not a child of the agent", span.Name)
		}
	}

	for _, span := range llm {
		checkScope(t, mode, span)
		a := attrs(span)
		if a["gen_ai.span.kind"].AsString() != "LLM" || a["gen_ai.request.model"].AsString() != testModel {
			t.Errorf("LLM span kind %q, model %q", a["gen_ai.span.kind"].AsString(), a["gen_ai.request.model"].AsString())
		}
		if span.Status.Code == codes.Error {
			t.Errorf("successful call has status %v", span.Status)
		}
		if mode.own {
			// The middleware sets the status code only on a span it opened.
			wantInt(t, a, "http.response.status_code", http.StatusOK)
		}
	}

	// In both modes gen_ai.usage.input_tokens counts every input token, cached or
	// not; the cache-read and cache-write counts stay on their own keys. In the
	// middleware-span mode the middleware sets these counts, in the default mode
	// the SDK does.
	first := attrs(llm[0])
	wantInt(t, first, "gen_ai.usage.input_tokens", 12+100+20)
	wantInt(t, first, "gen_ai.usage.cache_read.input_tokens", 100)
	wantInt(t, first, "gen_ai.usage.cache_write.input_tokens", 20)
	wantInt(t, first, "gen_ai.usage.output_tokens", 22)
	uncached := first["gen_ai.usage.input_tokens"].AsInt64() -
		first["gen_ai.usage.cache_read.input_tokens"].AsInt64() -
		first["gen_ai.usage.cache_write.input_tokens"].AsInt64()
	if uncached != 12 {
		t.Errorf("uncached input tokens = %d, want 12", uncached)
	}
	second := attrs(llm[1])
	wantInt(t, second, "gen_ai.usage.input_tokens", 40)
	wantInt(t, second, "gen_ai.usage.output_tokens", 9)

	// Content is captured by default; FI_HIDE_INPUTS and FI_HIDE_OUTPUTS remove it.
	if hidden {
		if first["input.value"].AsString() != "__REDACTED__" || second["output.value"].AsString() != "__REDACTED__" {
			t.Errorf("input.value = %q, output.value = %q, want __REDACTED__", first["input.value"].AsString(), second["output.value"].AsString())
		}
	} else if !strings.Contains(first["input.value"].AsString(), privatePrompt) ||
		!strings.Contains(second["output.value"].AsString(), privateAnswer) {
		t.Errorf("default content missing: input.value = %q, output.value = %q", first["input.value"].AsString(), second["output.value"].AsString())
	}
	encoded, err := json.Marshal(spans)
	if err != nil {
		t.Fatal(err)
	}
	for _, marker := range []string{privatePrompt, privateAnswer, privateCity} {
		if strings.Contains(string(encoded), marker) == hidden {
			t.Errorf("marker %s exported = %t, want %t", marker, hidden, !hidden)
		}
	}
	if strings.Contains(string(encoded), syntheticKey) {
		t.Error("the Anthropic API key is on a span")
	}
}

func TestAPIErrorIsAnErrorSpanWithoutTheMessage(t *testing.T) {
	for _, mode := range spanModes {
		t.Run(mode.name, func(t *testing.T) {
			testAPIError(t, mode)
		})
	}
}

func testAPIError(t *testing.T, mode spanMode) {
	privacyEnv(t, "FI_HIDE_OUTPUTS")
	tp, exporter := recordingProvider(t)
	api := &fakeAPI{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		api.record(r)
		reply(w, http.StatusTooManyRequests, "application/json", rateLimitReply)
	}))
	t.Cleanup(srv.Close)
	client := mode.client(tp, srv.URL)

	ctx := traceaianthropic.ContextWithSessionID(context.Background(), "session-480")
	_, err := runAgent(ctx, client, tp.Tracer("anthropic-go-example"), testModel, privatePrompt, false)
	var apiErr *anthropic.Error
	if !errors.As(err, &apiErr) || apiErr.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("application error = %v, want the SDK's HTTP 429 error", err)
	}

	spans := exporter.GetSpans()
	if len(spans) != 2 {
		t.Fatalf("got spans %v, want the agent and one failed LLM span", names(spans))
	}
	for _, span := range spans {
		a := attrs(span)
		switch span.Name {
		case "weather-agent":
			if span.Status.Code != codes.Error || span.Status.Description != "agent failed" ||
				a["session.id"].AsString() != "session-480" {
				t.Errorf("agent lost its error status or session: %+v", span)
			}
		case "anthropic.messages.create":
			checkScope(t, mode, span)
			// In the middleware-span mode the middleware sets error.type and the
			// status, in the default mode the SDK does.
			if span.Status.Code != codes.Error || a["error.type"].AsString() != "rate_limit_error" ||
				a["gen_ai.request.model"].AsString() != testModel {
				t.Errorf("LLM span status %v, error.type %q", span.Status, a["error.type"].AsString())
			}
			if mode.own {
				wantInt(t, a, "http.response.status_code", http.StatusTooManyRequests)
			}
			if a["output.value"].AsString() != "__REDACTED__" {
				t.Errorf("output.value = %q, want __REDACTED__", a["output.value"].AsString())
			}
		default:
			t.Errorf("unexpected span %q", span.Name)
		}
	}
	encoded, err := json.Marshal(spans)
	if err != nil {
		t.Fatal(err)
	}
	for _, leak := range []string{privateError, syntheticKey} {
		if strings.Contains(string(encoded), leak) {
			t.Errorf("span carries %q", leak)
		}
	}
}
