// Run the published Cerebras guide's JS/TS blocks without vendor credentials or calls.
// A loopback server stands in for the Cerebras API; traces go to a loopback receiver.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const page = fs.readFileSync(path.join(root, "src/pages/docs/integrations/providers/cerebras.mdx"), "utf8");
const code = [...page.matchAll(/^```typescript JS\/TS\n([\s\S]*?)^```/gm)].map((m) => m[1]).join("\n");
assert.ok(code.includes("manuallyInstrument(cerebrasModule)"), "The guide's JS/TS blocks were not found");

const MODEL = "synthetic-cerebras-model";
const ANSWER = "One very large chip runs the whole model.";

function serve(handler) {
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => handler(req, res, Buffer.concat(chunks)));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const exports = [];
const receiver = await serve((req, res, body) => {
  if (req.headers["content-encoding"] === "gzip") body = zlib.gunzipSync(body);
  exports.push({ path: req.url, headers: req.headers, body });
  res.writeHead(200, { "content-type": "application/x-protobuf" });
  res.end();
});

const providerCalls = [];
const cerebras = await serve((req, res, body) => {
  providerCalls.push({ method: req.method, path: req.url, auth: req.headers.authorization, body: body.length ? JSON.parse(body) : null });
  res.writeHead(200, { "content-type": "application/json" });
  if (req.url === "/v1/tcp_warming") return res.end("{}");
  assert.equal(req.url, "/v1/chat/completions");
  res.end(JSON.stringify({
    id: "c1", object: "chat.completion", created: 1, model: MODEL, system_fingerprint: "fp",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: ANSWER } }],
    usage: { prompt_tokens: 6, completion_tokens: 10, total_tokens: 16 },
    time_info: { queue_time: 0.25, prompt_time: 0.5, completion_time: 0.75, total_time: 1.5, created: 1 },
  }));
});

for (const name of Object.keys(process.env)) if (/^(FI_|OTEL_|CEREBRAS_)/.test(name)) delete process.env[name];
Object.assign(process.env, {
  FI_BASE_URL: `http://127.0.0.1:${receiver.address().port}`,
  FI_API_KEY: "your-futureagi-api-key",
  FI_SECRET_KEY: "your-futureagi-secret-key",
  CEREBRAS_BASE_URL: `http://127.0.0.1:${cerebras.address().port}`,
  CEREBRAS_API_KEY: "synthetic-cerebras-key",
  CEREBRAS_MODEL: MODEL,
});

const generated = path.join(here, "page.generated.mjs");
fs.writeFileSync(generated, code);
const logs = [];
const log = console.log;
console.log = (...args) => logs.push(args.join(" "));
try {
  await import(pathToFileURL(generated).href);
} finally {
  console.log = log;
  fs.rmSync(generated, { force: true });
  receiver.close();
  cerebras.close();
}

assert.ok(logs.includes(ANSWER), "The guide did not print the model answer");
const chat = providerCalls.filter((c) => c.path === "/v1/chat/completions");
assert.equal(chat.length, 1);
assert.equal(chat[0].body.model, MODEL);
assert.ok(exports.length >= 1, "No trace export reached the loopback receiver");
for (const e of exports) {
  assert.equal(e.path, "/tracer/v1/traces");
  assert.equal(e.headers["x-api-key"], "your-futureagi-api-key");
  assert.equal(e.headers["x-secret-key"], "your-futureagi-secret-key");
}
const payload = Buffer.concat(exports.map((e) => e.body)).toString("latin1");
for (const expected of ["Cerebras Chat Completions", "cerebras_project", "cerebras", MODEL, "cerebras.total_time"]) {
  assert.ok(payload.includes(expected), `Export is missing ${expected}`);
}
assert.ok(!payload.includes("synthetic-cerebras-key"), "The provider key was exported");
log("Cerebras JS/TS guide: exported", exports.length, "request(s) to the loopback receiver");
