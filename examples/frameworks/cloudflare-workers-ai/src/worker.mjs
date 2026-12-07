// A Cloudflare Worker (ES module) that calls Workers AI through the env.AI
// binding and sends two spans to Future AGI before it returns the Response:
//
//   worker.fetch       the request: method and path only, never the query
//   └ workers_ai.run   one env.AI.run(model, input) call
//
// The export is awaited in the handler's finally, bounded at 2 s. It is not
// handed to ctx.waitUntil. A failed or slow export never changes the HTTP
// status, and missing keys mean no export, not an error.
import {
  EXPORT_TIMEOUT_MS,
  SpanKind,
  StatusCode,
  createRecorder,
  errorType,
  exportWithin,
  exporterFromEnv,
} from "./tracing.mjs";

/** Used when env.WORKERS_AI_MODEL is not set. Check Cloudflare's model catalog before you deploy. */
export const DEFAULT_MODEL = "@cf/meta/llama-3.1-8b-instruct";

/** The Response status when env.AI.run throws. */
export const AI_ERROR_STATUS = 502;

/** The one provider key this recipe sets: gen_ai.provider.name, not gen_ai.system. */
export const PROVIDER_NAME = "cloudflare";

/**
 * Usage counts the result may carry, mapped to the gen_ai.usage.* keys.
 * Only positive integers the result reports are written; a missing count is
 * left out, never written as 0.
 */
const USAGE_FIELDS = [
  ["gen_ai.usage.input_tokens", ["prompt_tokens", "input_tokens"]],
  ["gen_ai.usage.output_tokens", ["completion_tokens", "output_tokens"]],
  ["gen_ai.usage.total_tokens", ["total_tokens"]],
];

export function usageAttributes(result) {
  const usage = result?.usage;
  if (!usage || typeof usage !== "object") return {};
  const attributes = {};
  for (const [key, names] of USAGE_FIELDS) {
    const value = names.map((name) => usage[name]).find((count) => Number.isInteger(count) && count > 0);
    if (value !== undefined) attributes[key] = value;
  }
  return attributes;
}

/**
 * env.AI.run(model, input) inside a workers_ai.run span under `parent`.
 * gen_ai.request.model is the `model` argument as passed. The prompt and the
 * response are recorded only with `captureContent: true`. A thrown error
 * gets error.type (its code or class name); its message is not recorded,
 * because it can repeat the prompt.
 */
export async function tracedRun(env, model, input, recorder, parent, { captureContent = false } = {}) {
  const span = recorder.startSpan("workers_ai.run", {
    kind: SpanKind.CLIENT,
    parent,
    attributes: {
      "gen_ai.request.model": model,
      "gen_ai.provider.name": PROVIDER_NAME,
      "gen_ai.span.kind": "LLM",
    },
  });
  if (captureContent && typeof input?.prompt === "string") span.setAttribute("input.value", input.prompt);
  try {
    const result = await env.AI.run(model, input);
    span.setAttributes(usageAttributes(result));
    if (captureContent && typeof result?.response === "string") span.setAttribute("output.value", result.response);
    return result;
  } catch (error) {
    const type = errorType(error);
    span.setAttribute("error.type", type);
    span.setStatus(StatusCode.ERROR, type);
    throw error;
  } finally {
    span.end();
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

/** GET ?prompt=... or POST {"prompt": "..."}. */
async function readPrompt(request, url) {
  if (request.method === "GET") return url.searchParams.get("prompt") || undefined;
  if (request.method === "POST") {
    try {
      const body = await request.json();
      return typeof body?.prompt === "string" && body.prompt ? body.prompt : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function answer(request, url, env, recorder, root, { captureContent }) {
  const prompt = await readPrompt(request, url);
  if (prompt === undefined) {
    return json({ error: 'send a prompt: GET ?prompt=... or POST {"prompt": "..."}' }, 400);
  }
  const model = typeof env?.WORKERS_AI_MODEL === "string" && env.WORKERS_AI_MODEL.trim()
    ? env.WORKERS_AI_MODEL.trim()
    : DEFAULT_MODEL;
  let result;
  try {
    result = await tracedRun(env, model, { prompt }, recorder, root, { captureContent });
  } catch {
    // The error is on the span as error.type. The client gets a fixed text.
    return json({ error: "model call failed" }, AI_ERROR_STATUS);
  }
  return json(result);
}

function resolveExporter(exporter, env) {
  try {
    return (typeof exporter === "function" ? exporter(env) : exporter) ?? null;
  } catch (error) {
    console.warn(`[futureagi] tracing off: exporter setup failed (${errorType(error)})`);
    return null;
  }
}

/**
 * Build the Worker's handler.
 *
 * - `exporter`: an object with `export(spans, { signal })`, or a function
 *   `(env) => exporter | null`. Default: exporterFromEnv, the fetch-based
 *   OTLP exporter configured from FI_API_KEY, FI_SECRET_KEY, FI_PROJECT_NAME
 *   and FI_BASE_URL.
 * - `exportTimeoutMs`: how long the handler waits for the export (2000).
 * - `captureContent`: record the prompt and response text (false).
 */
export function createHandler({
  exporter = exporterFromEnv,
  exportTimeoutMs = EXPORT_TIMEOUT_MS,
  captureContent = false,
} = {}) {
  return {
    // ctx (waitUntil) is not used: the export is awaited below instead.
    async fetch(request, env, ctx) {
      const recorder = createRecorder();
      const url = new URL(request.url);
      // Method and path only. CF-Connecting-IP and other headers are not read.
      const root = recorder.startSpan("worker.fetch", {
        kind: SpanKind.SERVER,
        attributes: {
          "http.request.method": request.method,
          "url.path": url.pathname,
          "gen_ai.span.kind": "CHAIN",
        },
      });
      let response;
      let thrown;
      try {
        response = await answer(request, url, env, recorder, root, { captureContent });
        return response;
      } catch (error) {
        thrown = error;
        throw error;
      } finally {
        if (response) {
          root.setAttribute("http.response.status_code", response.status);
          if (response.status >= 500) {
            root.setAttribute("error.type", String(response.status));
            root.setStatus(StatusCode.ERROR, String(response.status));
          }
        } else {
          const type = errorType(thrown);
          root.setAttribute("error.type", type);
          root.setStatus(StatusCode.ERROR, type);
        }
        root.end();
        // Awaited before the Response is returned. Never throws.
        await exportWithin(resolveExporter(exporter, env), recorder.finished(), exportTimeoutMs);
      }
    },
  };
}

export default createHandler();
