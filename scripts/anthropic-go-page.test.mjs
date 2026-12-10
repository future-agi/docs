import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { integrations } from '../src/lib/integrations.mjs';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const page = read('src/pages/docs/integrations/traceai/go/anthropic.mdx');
const example = read('examples/traceai/anthropic-go/main.go');
const exampleTest = read('examples/traceai/anthropic-go/main_test.go');
const readme = read('examples/traceai/anthropic-go/README.md');
const workflow = read('.github/workflows/anthropic-go-docs.yml');

const install = 'go get github.com/future-agi/traceAI/go/anthropic@v0.1.0 github.com/anthropics/anthropic-sdk-go@v1.82.0';

// Code lines without blank lines or trailing comments, for in-order comparison.
const codeLines = source => source.split('\n')
  .map(line => line.replace(/\s+\/\/ [^"]*$/, '').trim())
  .filter(line => line && !line.startsWith('//'));

test('Anthropic Go guide is discoverable and installs the released module', () => {
  const entry = integrations.find(({ id }) => id === 'anthropic-go');
  assert.equal(entry?.href, '/docs/integrations/traceai/go/anthropic');
  assert.equal(entry.name, 'Anthropic Go');
  assert.equal(entry.category, 'providers');
  assert.equal(entry.method, 'traceAI SDK');
  assert.equal(entry.logo, 'anthropic');
  assert.ok(page.includes(`${install}\n`), 'page install line');
  assert.ok(readme.includes(`${install}\n`), 'README install line');
  assert.match(page, /`github\.com\/anthropics\/anthropic-sdk-go` v1\.82\.0 or later/);
  assert.match(page, /option\.WithMiddleware\(traceaianthropic\.Middleware\(/);
  assert.match(page, /otlptracehttp\.NoCompression/);
});

test('Anthropic Go guide installs exactly what CI tests', () => {
  const sdks = [...workflow.matchAll(/sdk: \[([^\]]*)\]/g)]
    .flatMap(m => m[1].split(',').map(v => v.trim().replace(/'/g, '')));
  assert.deepEqual(sdks, ['v1.82.0']);
  const ciInstall = workflow.split('\n').map(line => line.trim())
    .find(line => line.startsWith('go get github.com/future-agi/traceAI/go/anthropic@'));
  assert.equal(ciInstall?.replace('${{ matrix.sdk }}', sdks[0]), install);
  assert.match(workflow, /GOPROXY: 'off'/);
  assert.match(workflow, /gofmt -l main\.go main_test\.go/);
  assert.match(workflow, /go test -race/);
});

test('Anthropic Go setup snippets are excerpts of the example program', () => {
  const blocks = [...page.matchAll(/```go\n([\s\S]*?)```/g)].map(m => m[1]);
  assert.ok(blocks.length >= 9, `expected 9 Go snippets, found ${blocks.length}`);
  const lines = codeLines(example);
  for (const block of blocks) {
    let at = 0;
    for (const line of codeLines(block)) {
      at = lines.indexOf(line, at) + 1;
      assert.ok(at > 0, `Snippet line missing from main.go: ${line}`);
    }
  }
});

test('Anthropic Go guide matches the released token, content and span behavior', () => {
  const usageRow = page.split('\n').find(line => line.startsWith('| `gen_ai.usage.input_tokens`'));
  assert.ok(usageRow, 'The guide must explain input token usage');
  assert.match(usageRow, /plus its cache read and cache creation tokens/);
  assert.match(page, /`gen_ai\.usage\.cache_read\.input_tokens`, `gen_ai\.usage\.cache_write\.input_tokens`/);
  assert.match(page, /Uncached input is `gen_ai\.usage\.input_tokens` minus both/);
  assert.match(page, /Content is captured by default/);
  assert.match(page, /The message and text switches alone do not keep content out of `input\.value` and `output\.value`/);
  assert.match(page, /ANTHROPIC_OPEN_TELEMETRY_TRACES_CONTENT_MODE/);
  assert.match(page, /`anthropic\.messages\.create`/);
  // Symbols and claims from other Go guides or earlier drafts that do not apply to this module.
  assert.doesNotMatch(page, /fiotel|WithHTTPClient|[Cc]ontent is off by default|traceaianthropic\.ContextAttributes|SetAttributes|FI_HIDE_ERROR_DETAILS|error\.message|gen_ai\.(?:input|output)\.messages\.\*/);
  // The example test pins the same behavior against a local Messages endpoint.
  assert.match(exampleTest, /"gen_ai\.usage\.input_tokens", 12\+100\+20/);
  assert.match(exampleTest, /"gen_ai\.usage\.cache_read\.input_tokens", 100/);
  assert.match(exampleTest, /"gen_ai\.usage\.cache_write\.input_tokens", 20/);
  assert.match(exampleTest, /httptest\.NewServer/);
  assert.match(exampleTest, /"text\/event-stream"/);
  assert.match(exampleTest, /tracetest\.NewInMemoryExporter/);
  assert.match(exampleTest, /the Anthropic API key is on a span/);
  // Both span modes run, so the middleware's own token and error code is checked,
  // not only the SDK's.
  assert.match(page, /With the SDK's spans off, the middleware sets all of them itself/);
  assert.match(exampleTest, /option\.WithoutOpenTelemetry\(\)/);
  assert.match(exampleTest, /for _, mode := range spanModes \{\n\t\tfor _, privacy := range/);
  assert.match(exampleTest, /func TestAPIErrorIsAnErrorSpanWithoutTheMessage\(t \*testing\.T\) \{\n\tfor _, mode := range spanModes \{/);
});

test('Anthropic Go custom spans carry metadata only', () => {
  assert.doesNotMatch(example, /"input\.value"|"output\.value"|\.SetAttributes\(/);
  assert.match(example, /func runAgent\(/);
  assert.match(example, /func runTool\(/);
  assert.match(example, /agent\.SetStatus\(codes\.Error, "agent failed"\)/);
  assert.match(page, /custom agent and tool spans contain only identity, session and status metadata/);
});

test('Anthropic Go guide and example carry no internal notes', () => {
  for (const text of [page, readme, example, exampleTest]) {
    assert.doesNotMatch(text, /In our test|verified live|Live verification|Tested surface|latest on 20|trace id[s]? `[0-9a-f]{16}|\balpha\b|fixture-validated|run_e2e/i);
    // Work-tracker references.
    assert.doesNotMatch(text, /\b[A-Z]{2,}-\d+\b/);
  }
});
