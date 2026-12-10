// Run the published Cohere guide's JS/TS blocks without vendor credentials or calls.
// Cohere requests are answered in-process; traces go to a loopback receiver.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const page = fs.readFileSync(path.join(root, "src/pages/docs/integrations/providers/cohere.mdx"), "utf8");
const code = [...page.matchAll(/^```typescript JS\/TS\n([\s\S]*?)^```/gm)].map((m) => m[1]).join("\n");
assert.ok(code.includes("manuallyInstrument(Cohere)"), "The guide's JS/TS blocks were not found");

const MODEL = "synthetic-command-model";
const ANSWER = "Semantic search matches meaning, not only words.";
const exports = [];
const receiver = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    let body = Buffer.concat(chunks);
    if (req.headers["content-encoding"] === "gzip") body = zlib.gunzipSync(body);
    exports.push({ path: req.url, headers: req.headers, body });
    res.writeHead(200, { "content-type": "application/x-protobuf" });
    res.end();
  });
});
await new Promise((resolve) => receiver.listen(0, "127.0.0.1", resolve));

for (const name of Object.keys(process.env)) if (/^(FI_|OTEL_|CO_|COHERE_)/.test(name)) delete process.env[name];
Object.assign(process.env, {
  FI_BASE_URL: `http://127.0.0.1:${receiver.address().port}`,
  FI_API_KEY: "your-futureagi-api-key",
  FI_SECRET_KEY: "your-futureagi-secret-key",
  COHERE_API_KEY: "synthetic-cohere-key",
  COHERE_MODEL: MODEL,
});

const providerCalls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return realFetch(input, init);
  assert.equal(url.origin, "https://api.cohere.com", `Unexpected request to ${url}`);
  const body = JSON.parse(init.body);
  providerCalls.push({ path: url.pathname, body });
  assert.equal(url.pathname, "/v2/chat");
  return new Response(JSON.stringify({
    id: "c1",
    finish_reason: "COMPLETE",
    message: { role: "assistant", content: [{ type: "text", text: ANSWER }] },
    usage: { billed_units: { input_tokens: 7, output_tokens: 9 }, tokens: { input_tokens: 7, output_tokens: 9 } },
  }), { status: 200, headers: { "content-type": "application/json" } });
};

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
}

assert.ok(logs.includes(ANSWER), "The guide did not print the model answer");
assert.equal(providerCalls.length, 1);
assert.equal(providerCalls[0].body.model, MODEL);
assert.ok(exports.length >= 1, "No trace export reached the loopback receiver");
const payload = Buffer.concat(exports.map((e) => e.body)).toString("latin1");
for (const e of exports) {
  assert.equal(e.path, "/tracer/v1/traces");
  assert.equal(e.headers["x-api-key"], "your-futureagi-api-key");
  assert.equal(e.headers["x-secret-key"], "your-futureagi-secret-key");
}
for (const expected of ["Cohere Chat", "cohere_project", "cohere", MODEL]) {
  assert.ok(payload.includes(expected), `Export is missing ${expected}`);
}
assert.ok(!payload.includes("synthetic-cohere-key"), "The provider key was exported");
log("Cohere JS/TS guide: exported", exports.length, "request(s) to the loopback receiver");
