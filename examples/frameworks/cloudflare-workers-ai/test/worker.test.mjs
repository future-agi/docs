// Unit tests for the Worker, run with `node --test`. They import the handler
// factory and pass a fake env.AI.run, a fake ctx and a fake exporter, or the
// real fetch exporter against a fake globalThis.fetch. No network, no
// Cloudflare account, no wrangler, no model call. Every key below is a
// placeholder.
import assert from "node:assert/strict";
import { test } from "node:test";
import worker, { AI_ERROR_STATUS, DEFAULT_MODEL, createHandler } from "../src/worker.mjs";
import {
  COLLECTOR_PATH,
  DEFAULT_FI_BASE_URL,
  EXPORT_TIMEOUT_MS,
  StatusCode,
  createFetchExporter,
  readFutureAgiConfig,
} from "../src/tracing.mjs";

const MODEL = "@cf/test/fake-model";
const PROMPT_MARKER = "PROMPT-MARKER-8c2f";
const QUERY_MARKER = "QUERY-MARKER-5d1e";
const IP_MARKER = "203.0.113.77";
const ERROR_MARKER = "ERROR-MARKER-41aa";

const KEYS = {
  FI_API_KEY: "placeholder-fi-api-key",
  FI_SECRET_KEY: "placeholder-fi-secret-key",
  FI_PROJECT_NAME: "workers-ai-test",
};

/** ctx.waitUntil is recorded so the tests can assert it is never relied on. */
function fakeCtx() {
  const waitUntil = [];
  return {
    waitUntil,
    ctx: {
      waitUntil(promise) {
        waitUntil.push(promise);
      },
      passThroughOnException() {},
    },
  };
}

/** A fake env.AI. `outcome` is the result, or an Error to throw. */
function fakeAi(outcome) {
  const calls = [];
  return {
    calls,
    AI: {
      async run(model, input) {
        calls.push({ model, input });
        await new Promise((resolve) => setTimeout(resolve, 1));
        if (outcome instanceof Error) throw outcome;
        return outcome;
      },
    },
  };
}

/** An in-memory exporter that finishes only after `delayMs`. */
function memoryExporter({ delayMs = 25, fail } = {}) {
  const state = { batches: [], finished: 0 };
  state.exporter = {
    async export(spans) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (fail) throw new Error("export failed on purpose");
      state.batches.push(JSON.parse(JSON.stringify(spans)));
      state.finished += 1;
    },
  };
  return state;
}

function ask(query = `prompt=${PROMPT_MARKER}&q=${QUERY_MARKER}`) {
  return new Request(`https://worker.example/ask?${query}`, {
    headers: { "CF-Connecting-IP": IP_MARKER },
  });
}

function split(spans) {
  const roots = spans.filter((span) => !span.parentSpanId);
  const children = spans.filter((span) => span.parentSpanId);
  return { roots, children };
}

function usageKeys(attributes) {
  return Object.keys(attributes).filter((key) => key.startsWith("gen_ai.usage."));
}

/** Replace globalThis.fetch for the duration of `body`, then restore it. */
async function withFakeFetch(fakeFetch, body) {
  const original = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  try {
    return await body();
  } finally {
    globalThis.fetch = original;
  }
}

/** A fake fetch that records each request and answers `respond()`. */
function recordingFetch(respond = () => new Response(null, { status: 200 })) {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push({ url: String(url), init, headers: new Headers(init?.headers) });
    await new Promise((resolve) => setTimeout(resolve, 10));
    return respond();
  };
  return { requests, fetch };
}

test("success: spans are exported before the Response resolves", async () => {
  const sink = memoryExporter({ delayMs: 25 });
  const { AI, calls } = fakeAi({ response: "Paris" });
  const { ctx, waitUntil } = fakeCtx();
  const handler = createHandler({ exporter: sink.exporter });

  const response = await handler.fetch(ask(), { AI, WORKERS_AI_MODEL: MODEL }, ctx);

  // The export finished (after its delay) by the time fetch() resolved.
  assert.equal(sink.finished, 1);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { response: "Paris" });
  assert.deepEqual(waitUntil, []);
  assert.equal(calls.length, 1);
});

test("AI error: spans are exported before the Response, which is the documented error status", async () => {
  const sink = memoryExporter({ delayMs: 25 });
  const failure = Object.assign(new Error(`upstream said ${ERROR_MARKER}`), { name: "InferenceUpstreamError" });
  const { AI } = fakeAi(failure);
  const { ctx, waitUntil } = fakeCtx();
  const handler = createHandler({ exporter: sink.exporter });

  const response = await handler.fetch(ask(), { AI, WORKERS_AI_MODEL: MODEL }, ctx);

  assert.equal(sink.finished, 1);
  assert.equal(response.status, AI_ERROR_STATUS);
  assert.equal(AI_ERROR_STATUS, 502);
  assert.deepEqual(waitUntil, []);
  const body = await response.text();
  assert.ok(!body.includes(ERROR_MARKER), "the error message reaches the client");

  const { roots, children } = split(sink.batches[0]);
  assert.equal(roots.length, 1);
  assert.equal(children.length, 1);
  assert.equal(children[0].name, "workers_ai.run");
  assert.equal(children[0].status.code, StatusCode.ERROR);
  assert.equal(children[0].attributes["error.type"], "InferenceUpstreamError");
  assert.equal(roots[0].status.code, StatusCode.ERROR);
  assert.equal(roots[0].attributes["http.response.status_code"], AI_ERROR_STATUS);
  assert.ok(!JSON.stringify(sink.batches[0]).includes(ERROR_MARKER), "the error message is on a span");
});

test("one root and one AI child; the model id is the argument; provider is gen_ai.provider.name", async () => {
  const sink = memoryExporter();
  const { AI, calls } = fakeAi({ response: "Paris" });
  const handler = createHandler({ exporter: sink.exporter });

  await handler.fetch(ask(), { AI, WORKERS_AI_MODEL: MODEL }, fakeCtx().ctx);

  const spans = sink.batches[0];
  assert.equal(spans.length, 2);
  const { roots, children } = split(spans);
  assert.equal(roots.length, 1);
  assert.equal(children.length, 1);
  const [root] = roots;
  const [child] = children;
  assert.equal(root.name, "worker.fetch");
  assert.equal(child.name, "workers_ai.run");
  assert.equal(child.parentSpanId, root.spanId);
  assert.equal(child.traceId, root.traceId);
  assert.match(root.traceId, /^[0-9a-f]{32}$/);
  assert.match(root.spanId, /^[0-9a-f]{16}$/);

  assert.equal(calls[0].model, MODEL);
  assert.equal(child.attributes["gen_ai.request.model"], calls[0].model);
  assert.equal(child.attributes["gen_ai.provider.name"], "cloudflare");
  assert.equal(child.attributes["gen_ai.system"], undefined);
  assert.equal(root.attributes["gen_ai.provider.name"], undefined);
  assert.ok(BigInt(root.startTimeUnixNano) <= BigInt(root.endTimeUnixNano));
});

test("without WORKERS_AI_MODEL the default model id is passed and recorded", async () => {
  const sink = memoryExporter();
  const { AI, calls } = fakeAi({ response: "Paris" });
  await createHandler({ exporter: sink.exporter }).fetch(ask(), { AI }, fakeCtx().ctx);
  assert.equal(calls[0].model, DEFAULT_MODEL);
  assert.equal(split(sink.batches[0]).children[0].attributes["gen_ai.request.model"], DEFAULT_MODEL);
});

test("usage is omitted when the result has no counts, and never written as zero", async () => {
  for (const result of [
    { response: "Paris" },
    { response: "Paris", usage: {} },
    { response: "Paris", usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } },
    { response: "Paris", usage: { prompt_tokens: "12", completion_tokens: null } },
  ]) {
    const sink = memoryExporter();
    const { AI } = fakeAi(result);
    await createHandler({ exporter: sink.exporter }).fetch(ask(), { AI, WORKERS_AI_MODEL: MODEL }, fakeCtx().ctx);
    for (const span of sink.batches[0]) {
      assert.deepEqual(usageKeys(span.attributes), [], JSON.stringify(result));
    }
  }
});

test("usage is recorded on the AI child when the result includes counts", async () => {
  const sink = memoryExporter();
  const { AI } = fakeAi({
    response: "Paris",
    usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 },
  });
  await createHandler({ exporter: sink.exporter }).fetch(ask(), { AI, WORKERS_AI_MODEL: MODEL }, fakeCtx().ctx);
  const { roots, children } = split(sink.batches[0]);
  assert.equal(children[0].attributes["gen_ai.usage.input_tokens"], 12);
  assert.equal(children[0].attributes["gen_ai.usage.output_tokens"], 5);
  assert.equal(children[0].attributes["gen_ai.usage.total_tokens"], 17);
  assert.deepEqual(usageKeys(roots[0].attributes), []);
});

test("the root has method and path only: no query string, no client IP, no user.id", async () => {
  const sink = memoryExporter();
  const { AI } = fakeAi({ response: "Paris" });
  await createHandler({ exporter: sink.exporter }).fetch(ask(), { AI, WORKERS_AI_MODEL: MODEL }, fakeCtx().ctx);
  const { roots } = split(sink.batches[0]);
  assert.equal(roots[0].attributes["http.request.method"], "GET");
  assert.equal(roots[0].attributes["url.path"], "/ask");
  assert.equal(roots[0].attributes["http.response.status_code"], 200);
  const exported = JSON.stringify(sink.batches[0]);
  for (const fragment of [QUERY_MARKER, "?prompt", "q=", IP_MARKER, "user.id"]) {
    assert.ok(!exported.includes(fragment), fragment);
  }
});

test("prompt and response content are absent by default", async () => {
  const sink = memoryExporter();
  const { AI, calls } = fakeAi({ response: "RESPONSE-MARKER-77b0" });
  await createHandler({ exporter: sink.exporter }).fetch(ask(), { AI, WORKERS_AI_MODEL: MODEL }, fakeCtx().ctx);
  // The prompt did reach the model, so its absence below is meaningful.
  assert.equal(calls[0].input.prompt, PROMPT_MARKER);
  const exported = JSON.stringify(sink.batches[0]);
  for (const fragment of [PROMPT_MARKER, "RESPONSE-MARKER-77b0", "input.value", "output.value"]) {
    assert.ok(!exported.includes(fragment), fragment);
  }
});

test("captureContent opt-in records the prompt and response (proves the absence check can fail)", async () => {
  const sink = memoryExporter();
  const { AI } = fakeAi({ response: "RESPONSE-MARKER-77b0" });
  await createHandler({ exporter: sink.exporter, captureContent: true }).fetch(
    ask(),
    { AI, WORKERS_AI_MODEL: MODEL },
    fakeCtx().ctx,
  );
  const { children } = split(sink.batches[0]);
  assert.equal(children[0].attributes["input.value"], PROMPT_MARKER);
  assert.equal(children[0].attributes["output.value"], "RESPONSE-MARKER-77b0");
});

test("POST JSON prompt works; a request without a prompt gets 400 and a root span only", async () => {
  const sink = memoryExporter();
  const { AI, calls } = fakeAi({ response: "Paris" });
  const handler = createHandler({ exporter: sink.exporter });
  const post = new Request("https://worker.example/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt: PROMPT_MARKER }),
  });
  assert.equal((await handler.fetch(post, { AI, WORKERS_AI_MODEL: MODEL }, fakeCtx().ctx)).status, 200);
  assert.equal(calls[0].input.prompt, PROMPT_MARKER);
  assert.equal(sink.batches[0].length, 2);

  const empty = await handler.fetch(new Request("https://worker.example/ask"), { AI }, fakeCtx().ctx);
  assert.equal(empty.status, 400);
  assert.equal(calls.length, 1);
  assert.deepEqual(sink.batches[1].map((span) => span.name), ["worker.fetch"]);
});

test("unset or incomplete keys: nothing is exported, nothing throws, the status is unchanged", async () => {
  const { requests, fetch } = recordingFetch();
  await withFakeFetch(fetch, async () => {
    for (const env of [
      {},
      { FI_API_KEY: KEYS.FI_API_KEY, FI_PROJECT_NAME: KEYS.FI_PROJECT_NAME },
      { FI_SECRET_KEY: KEYS.FI_SECRET_KEY, FI_PROJECT_NAME: KEYS.FI_PROJECT_NAME },
      { ...KEYS, FI_API_KEY: "   " },
      { ...KEYS, FI_PROJECT_NAME: undefined },
    ]) {
      const { AI } = fakeAi({ response: "Paris" });
      const { ctx, waitUntil } = fakeCtx();
      // The default export: the real env wiring and the real fetch exporter.
      const response = await worker.fetch(ask(), { ...env, AI, WORKERS_AI_MODEL: MODEL }, ctx);
      assert.equal(response.status, 200, JSON.stringify(Object.keys(env)));
      assert.deepEqual(waitUntil, []);

      const failing = fakeAi(new Error("model down"));
      const failed = await worker.fetch(ask(), { ...env, AI: failing.AI, WORKERS_AI_MODEL: MODEL }, fakeCtx().ctx);
      assert.equal(failed.status, AI_ERROR_STATUS);
    }
  });
  assert.equal(requests.length, 0);
});

test("the real fetch exporter sends both auth headers and the project resource, before the Response", async () => {
  let delivered = false;
  const { requests, fetch } = recordingFetch(() => {
    delivered = true;
    return new Response(null, { status: 200 });
  });
  const response = await withFakeFetch(fetch, async () => {
    const { AI } = fakeAi({ response: "Paris", usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } });
    return worker.fetch(
      ask(),
      { ...KEYS, FI_BASE_URL: "https://collector.example/", AI, WORKERS_AI_MODEL: MODEL },
      fakeCtx().ctx,
    );
  });
  assert.equal(delivered, true);
  assert.equal(response.status, 200);
  assert.equal(requests.length, 1);

  const [request] = requests;
  assert.equal(request.url, `https://collector.example${COLLECTOR_PATH}`);
  assert.equal(request.init.method, "POST");
  assert.equal(request.init.redirect, "manual");
  assert.ok(request.init.signal, "the export can be aborted at the bound");
  assert.equal(request.headers.get("x-api-key"), KEYS.FI_API_KEY);
  assert.equal(request.headers.get("x-secret-key"), KEYS.FI_SECRET_KEY);
  assert.equal(request.headers.get("content-type"), "application/json");

  const body = JSON.parse(request.init.body);
  assert.equal(body.resourceSpans.length, 1);
  const resource = Object.fromEntries(
    body.resourceSpans[0].resource.attributes.map(({ key, value }) => [key, value.stringValue]),
  );
  assert.equal(resource.project_name, KEYS.FI_PROJECT_NAME);
  assert.equal(resource.project_type, "observe");

  const spans = body.resourceSpans[0].scopeSpans[0].spans;
  assert.deepEqual(spans.map((span) => span.name).sort(), ["worker.fetch", "workers_ai.run"]);
  const child = spans.find((span) => span.name === "workers_ai.run");
  const childAttributes = Object.fromEntries(child.attributes.map(({ key, value }) => [key, value]));
  assert.deepEqual(childAttributes["gen_ai.request.model"], { stringValue: MODEL });
  assert.deepEqual(childAttributes["gen_ai.provider.name"], { stringValue: "cloudflare" });
  assert.deepEqual(childAttributes["gen_ai.usage.input_tokens"], { intValue: 3 });
  // project_name is a resource attribute, not a span attribute.
  for (const span of spans) {
    assert.ok(!span.attributes.some(({ key }) => key === "project_name"));
  }
  // The keys travel only in their headers.
  for (const fragment of [KEYS.FI_API_KEY, KEYS.FI_SECRET_KEY, QUERY_MARKER, PROMPT_MARKER, IP_MARKER]) {
    assert.ok(!request.init.body.includes(fragment), fragment);
  }
});

test("FI_BASE_URL defaults to the Future AGI API; plaintext and credentialed URLs are refused", async () => {
  assert.equal(readFutureAgiConfig(KEYS).url, `${DEFAULT_FI_BASE_URL}${COLLECTOR_PATH}`);
  assert.equal(readFutureAgiConfig({ ...KEYS, FI_BASE_URL: "http://localhost:8000" }).url, `http://localhost:8000${COLLECTOR_PATH}`);
  for (const base of ["http://collector.example", "https://user:pass@collector.example", "not a url"]) {
    const config = readFutureAgiConfig({ ...KEYS, FI_BASE_URL: base });
    assert.equal(config.ok, false, base);
    assert.ok(!JSON.stringify(config).includes(KEYS.FI_API_KEY), base);
  }
  const { requests, fetch } = recordingFetch();
  await withFakeFetch(fetch, async () => {
    const { AI } = fakeAi({ response: "Paris" });
    const response = await worker.fetch(ask(), { ...KEYS, FI_BASE_URL: "http://collector.example", AI }, fakeCtx().ctx);
    assert.equal(response.status, 200);
  });
  assert.equal(requests.length, 0);
});

test("export failure does not change the status: rejected fetch, non-2xx answer, throwing exporter", async () => {
  const cases = [
    () => Promise.reject(new TypeError("network down")),
    () => new Response("unauthorized", { status: 401 }),
    () => new Response("bad request", { status: 400 }),
    () => new Response(null, { status: 302, headers: { location: "https://elsewhere.example/" } }),
  ];
  for (const respond of cases) {
    const { requests, fetch } = recordingFetch(respond);
    await withFakeFetch(fetch, async () => {
      const ok = await worker.fetch(ask(), { ...KEYS, AI: fakeAi({ response: "Paris" }).AI }, fakeCtx().ctx);
      assert.equal(ok.status, 200);
      const failed = await worker.fetch(ask(), { ...KEYS, AI: fakeAi(new Error("model down")).AI }, fakeCtx().ctx);
      assert.equal(failed.status, AI_ERROR_STATUS);
    });
    assert.equal(requests.length, 2);
  }

  const throwing = {
    export() {
      throw new Error("synchronous exporter bug");
    },
  };
  const { AI } = fakeAi({ response: "Paris" });
  assert.equal((await createHandler({ exporter: throwing }).fetch(ask(), { AI }, fakeCtx().ctx)).status, 200);
  const rejecting = memoryExporter({ delayMs: 5, fail: true });
  assert.equal((await createHandler({ exporter: rejecting.exporter }).fetch(ask(), { AI }, fakeCtx().ctx)).status, 200);
  const factoryBug = () => {
    throw new Error("exporter factory bug");
  };
  assert.equal((await createHandler({ exporter: factoryBug }).fetch(ask(), { AI }, fakeCtx().ctx)).status, 200);
});

test("a 2xx answer that reports rejected spans fails the export; other 2xx bodies count as sent", async () => {
  const config = readFutureAgiConfig(KEYS);
  const answer = (body) => () => new Response(body, { status: 200 });
  const exportWith = (respond) =>
    createFetchExporter(config, { fetch: async () => respond() }).export([]);

  for (const rejectedSpans of [2, "2"]) {
    const body = JSON.stringify({ partialSuccess: { rejectedSpans, errorMessage: "  ingestion paused  " } });
    await assert.rejects(exportWith(answer(body)), { message: "collector rejected 2 spans: ingestion paused" });
  }
  await assert.rejects(
    exportWith(answer(JSON.stringify({ partialSuccess: { rejectedSpans: 1 } }))),
    { message: "collector rejected 1 spans" },
  );
  const long = "x".repeat(500);
  await assert.rejects(
    exportWith(answer(JSON.stringify({ partialSuccess: { rejectedSpans: 3, errorMessage: long } }))),
    { message: `collector rejected 3 spans: ${"x".repeat(200)}` },
  );

  for (const body of [
    null,
    "",
    "not json",
    "null",
    "{}",
    JSON.stringify({ partialSuccess: {} }),
    JSON.stringify({ partialSuccess: { rejectedSpans: 0 } }),
    JSON.stringify({ partialSuccess: { rejectedSpans: "0", errorMessage: "fine" } }),
  ]) {
    await assert.doesNotReject(exportWith(answer(body)), String(body));
  }

  // Through the handler: logged as a failed export, and the status is unchanged.
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (message) => warnings.push(String(message));
  try {
    const { requests, fetch } = recordingFetch(
      answer(JSON.stringify({ partialSuccess: { rejectedSpans: "2", errorMessage: "ingestion paused" } })),
    );
    await withFakeFetch(fetch, async () => {
      const response = await worker.fetch(ask(), { ...KEYS, AI: fakeAi({ response: "Paris" }).AI }, fakeCtx().ctx);
      assert.equal(response.status, 200);
    });
    assert.equal(requests.length, 1);
  } finally {
    console.warn = originalWarn;
  }
  assert.ok(
    warnings.includes("[futureagi] span export failed: Error: collector rejected 2 spans: ingestion paused"),
    JSON.stringify(warnings),
  );
});

test("export timeout does not change the status, and the wait is bounded", async () => {
  assert.equal(EXPORT_TIMEOUT_MS, 2000);
  const timeoutMs = 50;
  let aborted = false;
  const fetches = [
    // Never settles and ignores the abort signal.
    () => new Promise(() => {}),
    // Settles only when the handler aborts it.
    (url, init) =>
      new Promise((resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          aborted = true;
          reject(new DOMException("aborted", "AbortError"));
        });
      }),
  ];
  for (const fakeFetch of fetches) {
    for (const outcome of [{ response: "Paris" }, new Error("model down")]) {
      const started = Date.now();
      const response = await withFakeFetch(fakeFetch, () => {
        const handler = createHandler({ exportTimeoutMs: timeoutMs });
        return handler.fetch(ask(), { ...KEYS, AI: fakeAi(outcome).AI }, fakeCtx().ctx);
      });
      const elapsed = Date.now() - started;
      assert.equal(response.status, outcome instanceof Error ? AI_ERROR_STATUS : 200);
      assert.ok(elapsed >= timeoutMs - 5, `returned after ${elapsed} ms, before the bound`);
      assert.ok(elapsed < 1000, `waited ${elapsed} ms for a ${timeoutMs} ms bound`);
    }
  }
  assert.equal(aborted, true);

  // A fake exporter that never settles is bounded the same way.
  const hanging = { export: () => new Promise(() => {}) };
  const started = Date.now();
  const response = await createHandler({ exporter: hanging, exportTimeoutMs: timeoutMs }).fetch(
    ask(),
    { AI: fakeAi({ response: "Paris" }).AI },
    fakeCtx().ctx,
  );
  assert.equal(response.status, 200);
  assert.ok(Date.now() - started < 1000);
});
