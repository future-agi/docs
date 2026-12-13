// Command example runs a small weather agent on the Anthropic Go SDK
// (github.com/anthropics/anthropic-sdk-go) and traces it to Future AGI with
// traceaianthropic.
//
//	export FI_API_KEY=... FI_SECRET_KEY=... FI_PROJECT_NAME=my-service ANTHROPIC_API_KEY=...
//	go run . -stream -fail
//
// One run is one trace: an agent span, an LLM span that asks for a tool, the
// tool span, and an LLM span for the final answer. -fail adds one call to a
// model that does not exist, to show an ERROR span.
//
// The exporter is the stock OpenTelemetry OTLP/HTTP exporter: Future AGI needs
// the X-Api-Key and X-Secret-Key headers, the project_name resource attribute,
// and an uncompressed body.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/anthropics/anthropic-sdk-go"
	"github.com/anthropics/anthropic-sdk-go/option"
	traceaianthropic "github.com/future-agi/traceAI/go/anthropic"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/trace"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

// newTracerProvider sends spans to Future AGI over OTLP/HTTP: the full traces
// URL, both auth headers, no gzip (the collector rejects it), and the
// project_name / project_type resource attributes. It adds no host, process or
// OS resource detector, so no host name, user name or local path is exported.
func newTracerProvider(ctx context.Context) (*sdktrace.TracerProvider, error) {
	apiKey, secretKey := os.Getenv("FI_API_KEY"), os.Getenv("FI_SECRET_KEY")
	project := os.Getenv("FI_PROJECT_NAME")
	if apiKey == "" || secretKey == "" || project == "" {
		return nil, errors.New("set FI_API_KEY, FI_SECRET_KEY and FI_PROJECT_NAME")
	}
	base := strings.TrimRight(envOr("FI_TRACES_URL", envOr("FI_BASE_URL", "https://api.futureagi.com")), "/")

	exp, err := otlptracehttp.New(ctx,
		otlptracehttp.WithEndpointURL(base+"/tracer/v1/traces"),
		otlptracehttp.WithHeaders(map[string]string{
			"X-Api-Key":    apiKey,
			"X-Secret-Key": secretKey,
		}),
		otlptracehttp.WithCompression(otlptracehttp.NoCompression),
	)
	if err != nil {
		return nil, err
	}
	res, err := resource.Merge(resource.Default(), resource.NewSchemaless(
		attribute.String("project_name", project),
		attribute.String("project_type", "observe"),
		attribute.String("service.name", project),
	))
	if err != nil {
		return nil, err
	}
	return sdktrace.NewTracerProvider(
		sdktrace.WithResource(res),
		sdktrace.WithBatcher(exp),
	), nil
}

// shutdown flushes every queued span. A span that is only queued when the
// process exits is lost.
func shutdown(tp *sdktrace.TracerProvider) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := tp.Shutdown(ctx); err != nil {
		fmt.Fprintln(os.Stderr, "trace export:", err)
	}
}

// newClient builds the Anthropic client with the traceAI middleware. The SDK
// opens one span per Messages call through tp, and the middleware adds the
// Future AGI attributes to that span. opts adds any other client option.
func newClient(tp *sdktrace.TracerProvider, opts ...option.RequestOption) anthropic.Client {
	opts = append([]option.RequestOption{
		option.WithTracerProvider(tp),
		option.WithMiddleware(traceaianthropic.Middleware(traceaianthropic.WithTracerProvider(tp))),
	}, opts...)
	return anthropic.NewClient(opts...)
}

func run() error {
	model := flag.String("model", "claude-sonnet-5-5", "Claude model")
	question := flag.String("question", "What is the weather in Paris right now? Answer in one sentence.", "user question")
	stream := flag.Bool("stream", false, "stream the final answer")
	fail := flag.Bool("fail", false, "also call a model that does not exist, to show an ERROR span")
	session := flag.String("session", fmt.Sprintf("anthropic-go-example-%d", time.Now().Unix()), "session id")
	flag.Parse()

	ctx := context.Background()

	// 1. Exporter and provider.
	tp, err := newTracerProvider(ctx)
	if err != nil {
		return err
	}
	// 2. Flush before exit.
	defer shutdown(tp)

	// 3. The Anthropic client with the traceAI middleware. The SDK reads
	//    ANTHROPIC_API_KEY (and ANTHROPIC_BASE_URL) as usual.
	client := newClient(tp)

	tracer := tp.Tracer("anthropic-go-example")
	sessionCtx := traceaianthropic.ContextWithSessionID(ctx, *session)
	answer, err := runAgent(sessionCtx, client, tracer, *model, *question, *stream)
	if err != nil {
		return err
	}
	fmt.Println("answer:", answer)

	if *fail {
		// A separate trace in the same session.
		_, err := client.Messages.New(sessionCtx, anthropic.MessageNewParams{
			Model:     "no-such-model",
			MaxTokens: 16,
			Messages:  []anthropic.MessageParam{anthropic.NewUserMessage(anthropic.NewTextBlock(*question))},
		})
		var apiErr *anthropic.Error
		if errors.As(err, &apiErr) {
			fmt.Printf("expected failure: HTTP %d\n", apiErr.StatusCode)
		} else {
			fmt.Printf("expected failure, got: %v\n", err)
		}
	}
	return nil
}

// Custom spans carry identity, session and status metadata only. Content is
// recorded only by the middleware, which applies its FI_HIDE_* switches.
func runAgent(sessionCtx context.Context, client anthropic.Client, tracer trace.Tracer,
	model, question string, stream bool) (string, error) {
	ctx, agent := tracer.Start(sessionCtx, "weather-agent", trace.WithAttributes(
		attribute.String("gen_ai.span.kind", "AGENT"),
		attribute.String("gen_ai.operation.name", "invoke_agent"),
		attribute.String("gen_ai.agent.name", "weather-agent"),
	), trace.WithAttributes(contextAttributes(sessionCtx)...))
	defer agent.End()
	fmt.Printf("trace_id=%s\n", agent.SpanContext().TraceID())

	answer, err := askWithTool(ctx, client, tracer, model, question, stream)
	if err != nil {
		agent.SetStatus(codes.Error, "agent failed")
	}
	return answer, err
}

// contextAttributes copies the session and user ids that the traceaianthropic
// context helpers put on ctx onto a span of your own.
func contextAttributes(ctx context.Context) []attribute.KeyValue {
	var attrs []attribute.KeyValue
	if id, ok := traceaianthropic.SessionIDFromContext(ctx); ok {
		attrs = append(attrs, attribute.String("session.id", id))
	}
	if id, ok := traceaianthropic.UserIDFromContext(ctx); ok {
		attrs = append(attrs, attribute.String("user.id", id))
	}
	return attrs
}

var weatherTool = anthropic.ToolParam{
	Name:        "get_weather",
	Description: anthropic.String("Current weather for a city"),
	InputSchema: anthropic.ToolInputSchemaParam{
		Properties: map[string]any{"city": map[string]any{"type": "string"}},
		Required:   []string{"city"},
	},
}

func askWithTool(ctx context.Context, client anthropic.Client, tracer trace.Tracer,
	model, question string, stream bool) (string, error) {
	params := anthropic.MessageNewParams{
		Model:     anthropic.Model(model),
		MaxTokens: 512,
		System:    []anthropic.TextBlockParam{{Text: "You are a weather assistant. Always call get_weather before answering."}},
		Messages:  []anthropic.MessageParam{anthropic.NewUserMessage(anthropic.NewTextBlock(question))},
		Tools:     []anthropic.ToolUnionParam{{OfTool: &weatherTool}},
	}

	first, err := client.Messages.New(ctx, params)
	if err != nil {
		return "", err
	}
	// Send the model's turn back, then one tool result per tool call.
	params.Messages = append(params.Messages, first.ToParam())
	var results []anthropic.ContentBlockParamUnion
	for _, block := range first.Content {
		if tu, ok := block.AsAny().(anthropic.ToolUseBlock); ok {
			results = append(results, anthropic.NewToolResultBlock(tu.ID, runTool(ctx, tracer, tu), false))
		}
	}
	if len(results) == 0 {
		return text(first.Content), nil
	}
	params.Messages = append(params.Messages, anthropic.NewUserMessage(results...))

	if !stream {
		final, err := client.Messages.New(ctx, params)
		if err != nil {
			return "", err
		}
		return text(final.Content), nil
	}

	s := client.Messages.NewStreaming(ctx, params)
	defer s.Close()
	var final anthropic.Message
	for s.Next() {
		if err := final.Accumulate(s.Current()); err != nil {
			return "", err
		}
	}
	if err := s.Err(); err != nil {
		return "", err
	}
	return text(final.Content), nil
}

// runTool executes the tool locally inside its own span. The middleware spans
// the model calls; your tool code is yours to span.
func runTool(ctx context.Context, tracer trace.Tracer, tu anthropic.ToolUseBlock) string {
	_, span := tracer.Start(ctx, "execute_tool "+tu.Name, trace.WithAttributes(
		attribute.String("gen_ai.span.kind", "TOOL"),
		attribute.String("gen_ai.operation.name", "execute_tool"),
		attribute.String("gen_ai.tool.name", tu.Name),
		attribute.String("gen_ai.tool.call.id", tu.ID),
	), trace.WithAttributes(contextAttributes(ctx)...))
	defer span.End()

	var args struct {
		City string `json:"city"`
	}
	_ = json.Unmarshal(tu.Input, &args)
	out, _ := json.Marshal(map[string]any{"city": args.City, "temperature_c": 21, "conditions": "sunny"})
	return string(out)
}

func text(blocks []anthropic.ContentBlockUnion) string {
	var b strings.Builder
	for _, block := range blocks {
		if block.Type == "text" {
			b.WriteString(block.Text)
		}
	}
	return b.String()
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
