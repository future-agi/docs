// The docs page shows these files in full. Fail when the page and the tested files drift apart.
// Run with `node --test test/page.test.mjs` from this directory. Reads files only: no network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const here = (p) => new URL(p, import.meta.url);
const page = readFileSync(here("../../../../src/pages/docs/integrations/frameworks/cloudflare-workers-ai.mdx"), "utf8");

function block(title) {
  const m = new RegExp("```[a-z]+ title=\"" + title.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "\"\\n([\\s\\S]*?)\\n```").exec(page);
  assert.ok(m, `page has a code block titled ${title}`);
  return m[1];
}

for (const file of ["wrangler.toml", "src/worker.mjs", "src/tracing.mjs"]) {
  test(`page block ${file} equals the example file`, () => {
    const example = readFileSync(here(`../${file}`), "utf8").replace(/\n$/, "");
    assert.equal(block(file), example);
  });
}

test("the page names the spans, the provider key and the failure status the Worker uses", () => {
  for (const t of [
    "`worker.fetch`", "`workers_ai.run`", "`gen_ai.request.model`", "`gen_ai.provider.name=cloudflare`",
    "`502`", "`X-Api-Key`", "`X-Secret-Key`", "`project_type=observe`", "captureContent: true",
  ]) {
    assert.ok(page.includes(t), t);
  }
});

test("the page documents the awaited flush, not waitUntil, and rules out the native destination", () => {
  assert.match(page, /awaited before the `Response` is returned/);
  assert.match(page, /does not use `ctx\.waitUntil`/);
  assert.ok(page.includes("https://developers.cloudflare.com/workers/observability/exporting-opentelemetry-data/"));
  assert.ok(page.includes("2026-10-04"));
  assert.match(page, /no setup steps for that path/);
});

test("the page links the example directory", () => {
  assert.ok(page.includes("https://github.com/future-agi/docs/tree/main/examples/frameworks/cloudflare-workers-ai"));
});

test("no draft API names, internal status or key-looking literal on the page", () => {
  assert.doesNotMatch(page, /createExporter|forceFlush|BatchSpanProcessor|HTTP protobuf/);
  assert.doesNotMatch(page, /\balpha\b|not tested|untested|unverified/i);
  assert.doesNotMatch(page, /\b(sk-[A-Za-z0-9]{10,}|[0-9a-f]{40,})\b/);
});
