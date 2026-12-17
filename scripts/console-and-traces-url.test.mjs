import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("product/console.mdx documents both self-hosted surfaces without broken quickstart names", () => {
  const src = read("src/pages/docs/product/console.mdx");
  assert.ok(src.includes("X-Api-Key"), "FA gateway snippet uses X-Api-Key");
  assert.ok(src.includes("X-Secret-Key"), "FA gateway snippet uses X-Secret-Key");
  assert.ok(src.includes("createFleetClient"), "TS snippet uses createFleetClient");
  assert.ok(src.includes("from omega_client import FleetClient"), "Python snippet uses omega_client.FleetClient");
  assert.ok(src.includes("event.text"), "Python streaming snippet reads event.text");
  assert.doesNotMatch(src, /event\.delta/, "must not reference nonexistent event.delta");
  assert.doesNotMatch(src, /https:\/\/api\.futureagi\.com\/omega\/api/, "self-hosted snippets must not point at production api.futureagi.com");
});

test("export-formats and self-hosting reference distinguish FI_TRACES_URL from FI_BASE_URL", () => {
  const ef = read("src/pages/docs/observe/reference/export-formats.mdx");
  assert.ok(ef.includes("set FI_TRACES_URL (HTTP trace collector)"), "export-formats llm_summary names FI_TRACES_URL");

  const ref = read("src/pages/docs/self-hosting/configuration/reference.mdx");
  assert.ok(ref.includes("hand out as `FI_TRACES_URL`"), "FI_COLLECTOR_PUBLIC_URL references FI_TRACES_URL");

  const gw = read("src/pages/docs/command-center/quickstart.mdx");
  const matches = gw.match(/openai\/openai\/gpt-4o-mini/g) || [];
  assert.ok(matches.length >= 2, "both LiteLLM gateway blocks explain the OpenRouter double openai/ prefix");
});

test("SDK experiments, datasets, and lifecycle docs cover native run handles and legacy migrations", () => {
  const exp = read("src/pages/docs/sdk/experiments.mdx");
  for (const sym of ["ExperimentRun", "PromptSource", "HttpSource", "A2ASource", "McpToolSource", "VoiceSource", "HarnessSource", "runExperiment"]) {
    assert.ok(exp.includes(sym), `sdk/experiments.mdx mentions ${sym}`);
  }
  const ds = read("src/pages/docs/sdk/datasets.mdx");
  for (const sym of ["wait_for_column", "run_api_column", "rerun_column"]) {
    assert.ok(ds.includes(sym), `sdk/datasets.mdx mentions ${sym}`);
  }
  const lc = read("src/pages/docs/sdk/client-lifecycle.mdx");
  for (const pkg of ["/docs/deprecations", "@agentcc/client", "@traceai/vercel", "futureagi >= 0.8.1"]) {
    assert.ok(lc.includes(pkg), `sdk/client-lifecycle.mdx documents ${pkg}`);
  }
  const dep = read("src/pages/docs/deprecations.mdx");
  for (const pkg of ["agent-opt", "@agentcc/client", "@traceai/vercel", "futureagi >= 0.8.1"]) {
    assert.ok(dep.includes(pkg), `deprecations.mdx documents ${pkg}`);
  }
});
