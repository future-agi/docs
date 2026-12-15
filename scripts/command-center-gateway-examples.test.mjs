import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const page = (path) =>
  readFileSync(new URL(`../src/pages/docs/command-center/${path}`, import.meta.url), "utf8");

// Returns the body of the first fenced block with this info string after `marker`.
function block(source, marker, info) {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `marker not found: ${marker}`);
  const open = "```" + info + "\n";
  const from = source.indexOf(open, start);
  assert.ok(from >= 0, `no ${info} block after: ${marker}`);
  const end = source.indexOf("\n```", from + open.length);
  return source.slice(from + open.length, end + 1);
}

test("headers.mdx run-budget curl loop sends valid JSON with every header", () => {
  const loop = block(
    page("api/headers.mdx"),
    "#### Example: group two requests into one run",
    "bash",
  );
  // Stub curl (never reaches the network): print each -H value and the -d
  // body on its own tagged line, then an end-of-call marker.
  const stub = `curl() {
  while [ $# -gt 0 ]; do
    case "$1" in
      -H) printf 'H\\t%s\\n' "$2"; shift 2 ;;
      -d) printf 'D\\t%s\\n' "$2"; shift 2 ;;
      *) shift ;;
    esac
  done
  printf 'END\\n'
}
`;
  const run = spawnSync("bash", ["-c", stub + loop], {
    encoding: "utf8",
    env: { ...process.env, FI_GATEWAY_KEY: "test-key" },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, "");
  const calls = [];
  let call = { headers: [], body: undefined };
  for (const line of run.stdout.split("\n").filter(Boolean)) {
    if (line === "END") {
      calls.push(call);
      call = { headers: [], body: undefined };
    } else if (line.startsWith("H\t")) {
      call.headers.push(line.slice(2));
    } else if (line.startsWith("D\t")) {
      call.body = line.slice(2);
    } else {
      assert.fail(`unexpected stub output: ${line}`);
    }
  }
  assert.deepEqual(
    calls.map((call) => JSON.parse(call.body)),
    ["Plan refund policy check", "Draft customer reply"].map((step) => ({
      model: "auto",
      messages: [{ role: "user", content: step }],
    })),
  );
  for (const call of calls) {
    assert.deepEqual(call.headers, [
      "Authorization: Bearer test-key",
      "x-agentcc-run-id: run_01JFQ8Y9W2M3X4N5P6Q7R8S9T0",
      "x-agentcc-budget-scope: run_01JFQ8Y9W2M3X4N5P6Q7R8S9T0",
      "x-agentcc-budget-usd: 0.25",
      "Content-Type: application/json",
    ]);
  }
});

test("native-protocols.mdx google-genai example targets the /v1beta routes", () => {
  const source = page("api/native-protocols.mdx");
  const python = block(source, "## Native Google GenAI API", "python Python");
  assert.match(python, /genai\.Client\(/);
  assert.match(python, /"api_version": "v1beta"/);
  assert.match(python, /"base_url": "https:\/\/gateway\.futureagi\.com"/);
  assert.doesNotMatch(source, /may not attach `x-goog-api-key`/);
});

test("mcp-a2a.mdx tool examples read the session id from initialize", () => {
  const source = page("features/mcp-a2a.mdx");
  const init = "Start by initializing a session:";
  const tools = "### Listing and calling tools";
  assert.match(block(source, init, "python Python"), /^init_response = requests\.post\(/m);
  assert.match(block(source, init, "typescript TypeScript"), /^const initResponse = await fetch\(/m);

  const python = block(source, tools, "python Python");
  const ts = block(source, tools, "typescript TypeScript");
  assert.match(python, /^session_id = init_response\.headers\["Mcp-Session-Id"\]$/m);
  assert.match(ts, /^const sessionId = initResponse\.headers\.get\("mcp-session-id"\);$/m);
  for (const code of [python, ts]) {
    assert.doesNotMatch(code, /your-session-id-from-initialize/);
  }
});

test("command-center Python examples use fi.gateway from futureagi, not the standalone agentcc package", () => {
  const root = new URL("../src/pages/docs/command-center/", import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((f) => String(f).endsWith(".mdx"));
  const offenders = [];
  for (const f of files) {
    const src = readFileSync(new URL(String(f), root), "utf8");
    src.split("\n").forEach((line, i) => {
      if (/^\s*(from agentcc(\.\w+)* import|import agentcc\b)/.test(line) || /pip install agentcc\b/.test(line)) {
        offenders.push(`${f}:${i + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(offenders, [], `pages still teach the standalone agentcc package:\n${offenders.join("\n")}`);
});

test("connect-your-agent describes the Ruby install from a traceAI checkout", () => {
  const src = readFileSync(
    new URL("../src/pages/docs/environments/guides/connect-your-agent.mdx", import.meta.url),
    "utf8",
  );
  assert.match(src, /Java, Go, \.NET or Ruby\./);
  assert.match(src, /gem 'traceai-auto', path: '\/path\/to\/traceAI\/ruby', require: false/);
  assert.match(src, /isn't on RubyGems yet/);
  assert.ok(!/does not work yet/.test(src));
  assert.ok(!/manual OpenTelemetry OTLP\/HTTP export instead/.test(src));
});
