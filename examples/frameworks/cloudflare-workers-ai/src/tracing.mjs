// Future AGI tracing for a Cloudflare Worker that calls Workers AI through the
// env.AI binding. This is a recipe, not a package: it has no dependencies and
// uses no Node built-ins, only what the Workers runtime provides (fetch,
// AbortController, crypto.getRandomValues, setTimeout).
//
// Spans are recorded per request in memory and sent as one OTLP/JSON request
// with fetch. The handler awaits that request, bounded by EXPORT_TIMEOUT_MS,
// before it returns the Response. Nothing is batched or delayed.

/** Resource attribute names, and the project type of an Observe project. */
export const PROJECT_NAME = "project_name";
export const PROJECT_TYPE = "project_type";
export const PROJECT_TYPE_OBSERVE = "observe";

/** Same default and path as @traceai/fi-core's HTTP exporter. */
export const DEFAULT_FI_BASE_URL = "https://api.futureagi.com";
export const COLLECTOR_PATH = "/tracer/v1/traces";

/** How long the handler waits for the export before it answers anyway. */
export const EXPORT_TIMEOUT_MS = 2000;

/** Instrumentation scope name on the exported spans. */
export const SCOPE_NAME = "cloudflare-workers-ai-recipe";

/** OTLP span kinds and status codes (opentelemetry-proto trace.proto). */
export const SpanKind = Object.freeze({ INTERNAL: 1, SERVER: 2, CLIENT: 3 });
export const StatusCode = Object.freeze({ UNSET: 0, OK: 1, ERROR: 2 });

function randomHex(bytes) {
  const buffer = new Uint8Array(bytes);
  // An all-zero trace or span id is invalid in OTLP.
  do {
    crypto.getRandomValues(buffer);
  } while (buffer.every((byte) => byte === 0));
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Date.now() in milliseconds, as the OTLP nanosecond string. In Workers the
// clock only advances across I/O, so a span that does no I/O has zero length.
function nowUnixNano() {
  return String(BigInt(Date.now()) * 1000000n);
}

/** One span, kept in memory until the request's export. */
class RecordedSpan {
  constructor({ name, kind, traceId, parentSpanId, attributes }) {
    this.name = name;
    this.kind = kind;
    this.traceId = traceId;
    this.spanId = randomHex(8);
    this.parentSpanId = parentSpanId;
    this.startTimeUnixNano = nowUnixNano();
    this.endTimeUnixNano = undefined;
    this.attributes = {};
    this.status = { code: StatusCode.UNSET };
    this.ended = false;
    this.setAttributes(attributes);
  }

  /** undefined and null are dropped, never written as empty values. */
  setAttribute(key, value) {
    if (!this.ended && value !== undefined && value !== null) this.attributes[key] = value;
    return this;
  }

  setAttributes(attributes) {
    for (const [key, value] of Object.entries(attributes ?? {})) this.setAttribute(key, value);
    return this;
  }

  setStatus(code, message) {
    if (!this.ended) this.status = message ? { code, message } : { code };
    return this;
  }

  end() {
    if (!this.ended) {
      this.endTimeUnixNano = nowUnixNano();
      this.ended = true;
    }
  }
}

/**
 * A per-request span recorder. Create one per fetch() call: a Worker isolate
 * serves many requests, so nothing here is kept at module scope.
 */
export function createRecorder() {
  const spans = [];
  return {
    startSpan(name, { kind = SpanKind.INTERNAL, parent, attributes } = {}) {
      const span = new RecordedSpan({
        name,
        kind,
        traceId: parent?.traceId ?? randomHex(16),
        parentSpanId: parent?.spanId,
        attributes,
      });
      spans.push(span);
      return span;
    },
    /** The spans that have ended, in start order. */
    finished() {
      return spans.filter((span) => span.ended);
    },
  };
}

/** A provider error code, else the error's class name. Never its message. */
export function errorType(error) {
  const code = error?.code;
  if ((typeof code === "string" && code) || (typeof code === "number" && Number.isFinite(code))) {
    return String(code);
  }
  const name = error?.name;
  return typeof name === "string" && name ? name : "Error";
}

function anyValue(value) {
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { boolValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value) ? { intValue: value } : { doubleValue: value };
  }
  return { stringValue: String(value) };
}

function keyValues(attributes) {
  return Object.entries(attributes ?? {})
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => ({ key, value: anyValue(value) }));
}

function otlpSpan(span) {
  return {
    traceId: span.traceId,
    spanId: span.spanId,
    ...(span.parentSpanId ? { parentSpanId: span.parentSpanId } : {}),
    name: span.name,
    kind: span.kind,
    startTimeUnixNano: span.startTimeUnixNano,
    endTimeUnixNano: span.endTimeUnixNano ?? span.startTimeUnixNano,
    attributes: keyValues(span.attributes),
    status: span.status.message
      ? { code: span.status.code, message: span.status.message }
      : { code: span.status.code },
  };
}

/**
 * The OTLP/JSON ExportTraceServiceRequest for `spans` under one resource.
 * OTLP/JSON with Content-Type application/json is what @traceai/fi-core's
 * HTTP exporter sends to the same collector path.
 */
export function toOtlpJson(spans, resourceAttributes) {
  return {
    resourceSpans: [
      {
        resource: { attributes: keyValues(resourceAttributes) },
        scopeSpans: [{ scope: { name: SCOPE_NAME }, spans: spans.map(otlpSpan) }],
      },
    ],
  };
}

function text(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Export settings from the Worker's env, or `{ ok: false, reason }`.
 *
 * - FI_API_KEY and FI_SECRET_KEY: both, or no export. One key alone is an
 *   incomplete pair (the same rule as @traceai/fi-core) and is not sent.
 * - FI_PROJECT_NAME: the project_name resource attribute. This exporter sends
 *   no project header, so a missing name means no export, not a guess.
 * - FI_BASE_URL: optional base origin, default https://api.futureagi.com.
 *   The keys go only over https (or to a loopback host for local testing).
 *
 * The project comes from env only, never from a request header: one Worker,
 * one key pair, one project. Key values never appear in a reason.
 */
export function readFutureAgiConfig(env) {
  const apiKey = text(env?.FI_API_KEY);
  const secretKey = text(env?.FI_SECRET_KEY);
  if (!apiKey || !secretKey) {
    return {
      ok: false,
      reason: apiKey || secretKey
        ? `incomplete key pair: ${apiKey ? "FI_SECRET_KEY" : "FI_API_KEY"} is not set`
        : "FI_API_KEY and FI_SECRET_KEY are not set",
    };
  }
  const projectName = text(env?.FI_PROJECT_NAME);
  if (!projectName) return { ok: false, reason: "FI_PROJECT_NAME is not set" };
  let url;
  try {
    url = new URL(`${(text(env?.FI_BASE_URL) ?? DEFAULT_FI_BASE_URL).replace(/\/+$/, "")}${COLLECTOR_PATH}`);
  } catch {
    return { ok: false, reason: "FI_BASE_URL is not a valid URL" };
  }
  if (url.username || url.password) return { ok: false, reason: "FI_BASE_URL must not carry credentials" };
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname))) {
    return { ok: false, reason: "FI_BASE_URL must be https" };
  }
  return {
    ok: true,
    url: url.toString(),
    apiKey,
    secretKey,
    resourceAttributes: {
      [PROJECT_NAME]: projectName,
      [PROJECT_TYPE]: PROJECT_TYPE_OBSERVE,
      "service.name": projectName,
    },
  };
}

/** Longest collector message copied into a warning. */
const MAX_REJECTION_MESSAGE = 200;

/**
 * The OTLP partial success in a 2xx answer: `{ count, message }` when the
 * collector reports partialSuccess.rejectedSpans above 0, else undefined. A
 * 2xx answer can drop spans and say so only there. An empty, non-JSON or
 * unreadable answer reports no rejection. rejectedSpans is an int64, so
 * OTLP/JSON may write it as a string.
 */
async function rejectedSpans(response) {
  let body;
  try {
    body = JSON.parse(await response.text());
  } catch {
    return undefined;
  }
  const partial = body?.partialSuccess;
  const count = Number(partial?.rejectedSpans ?? 0);
  if (!Number.isInteger(count) || count <= 0) return undefined;
  const message = typeof partial.errorMessage === "string"
    ? partial.errorMessage.trim().slice(0, MAX_REJECTION_MESSAGE)
    : "";
  return { count, message };
}

/**
 * An exporter that POSTs OTLP/JSON with fetch. export() rejects when the
 * request fails, the collector does not answer 2xx, or a 2xx answer reports
 * rejected spans; the handler catches that, so a failed export never changes
 * the Response.
 *
 * `options.fetch` replaces the global fetch (tests). Without it the global
 * fetch is looked up on each export and called as globalThis.fetch(...).
 */
export function createFetchExporter({ url, apiKey, secretKey, resourceAttributes }, options = {}) {
  return {
    async export(spans, { signal } = {}) {
      const init = {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Api-Key": apiKey,
          "X-Secret-Key": secretKey,
        },
        body: JSON.stringify(toOtlpJson(spans, resourceAttributes)),
        // A redirect is not followed, so the keys go only to the configured host.
        redirect: "manual",
        ...(signal ? { signal } : {}),
      };
      const response = options.fetch ? await options.fetch(url, init) : await globalThis.fetch(url, init);
      if (!response.ok) {
        try {
          // The answer is not read: release it.
          await response.body?.cancel();
        } catch {
          // Nothing to release.
        }
        throw new Error(`collector answered ${response.status}`);
      }
      const rejected = await rejectedSpans(response);
      if (rejected) {
        const detail = rejected.message ? `: ${rejected.message}` : "";
        throw new Error(`collector rejected ${rejected.count} spans${detail}`);
      }
    },
  };
}

const warned = new Set();
function warnOnce(message) {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`[futureagi] ${message}`);
}

/**
 * The default exporter: built from env on each request, or null (no export,
 * no throw) when the keys or the project name are missing.
 */
export function exporterFromEnv(env, options = {}) {
  const config = readFutureAgiConfig(env);
  if (!config.ok) {
    warnOnce(`tracing off: ${config.reason}`);
    return null;
  }
  return createFetchExporter(config, options);
}

function describe(error) {
  const name = typeof error?.name === "string" ? error.name : "Error";
  const message = typeof error?.message === "string" ? error.message : "";
  return message ? `${name}: ${message}` : name;
}

/**
 * Export `spans`, waiting at most `timeoutMs`. Never throws and never
 * rejects. On timeout the request is aborted through the signal; an exporter
 * that ignores the signal is simply no longer awaited.
 * Returns "sent", "failed", "timeout" or "skipped".
 */
export async function exportWithin(exporter, spans, timeoutMs = EXPORT_TIMEOUT_MS) {
  if (!exporter || spans.length === 0) return "skipped";
  const controller = new AbortController();
  let timer;
  const timedOut = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve("timeout");
    }, timeoutMs);
  });
  const sent = (async () => exporter.export(spans, { signal: controller.signal }))().then(
    () => "sent",
    (error) => {
      if (!controller.signal.aborted) console.warn(`[futureagi] span export failed: ${describe(error)}`);
      return "failed";
    },
  );
  try {
    const outcome = await Promise.race([sent, timedOut]);
    if (outcome === "timeout") {
      console.warn(`[futureagi] span export not finished after ${timeoutMs} ms; not waiting`);
    }
    return outcome;
  } finally {
    clearTimeout(timer);
  }
}
