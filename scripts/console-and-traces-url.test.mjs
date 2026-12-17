import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("product/console.mdx documents both self-hosted surfaces without broken quickstart names", () => {
  const src = read("src/pages/docs/product/console.mdx");
  assert.ok(src.includes("X-Api-Key"), "FA gateway snippet uses X-Api-Key");
  assert.ok(src.includes("X-Secret-Key"), "FA gateway snippet uses X-Secret-Key");
  assert.ok(src.includes(`"input":`), "cURL workspace conversation body uses string input field");
  assert.doesNotMatch(src, /"message":/, "cURL workspace conversation body must not use nonexistent message field");
  assert.ok(src.includes("createFleetClient"), "TS snippet uses createFleetClient");
  assert.ok(src.includes(`fleet.invoke(\n      "workspace-agent",\n      "Summarize the runs from today",`), "TS fleet.invoke passes a string prompt");
  assert.ok(src.includes("from omega_client import FleetClient"), "Python snippet uses omega_client.FleetClient");
  assert.ok(src.includes("client.stream("), "Python streaming snippet uses client.stream");
  assert.doesNotMatch(src, /client\.stream_invoke/, "must not reference nonexistent client.stream_invoke");
  assert.ok(src.includes("event.text"), "Python streaming snippet reads event.text");
  assert.doesNotMatch(src, /event\.delta/, "must not reference nonexistent event.delta");
  assert.ok(src.includes("start runs under `/workspace/*`"), "scope table uses start runs wording");
  assert.doesNotMatch(src, /create workspace runs/, "scope table avoids implying POST /workspace/runs");
  assert.doesNotMatch(src, /https:\/\/api\.futureagi\.com\/omega\/api/, "self-hosted snippets must not point at production api.futureagi.com");

  const bashBlocks = [...src.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.ok(bashBlocks.length >= 2, "product/console.mdx includes bash snippets");
  for (const [i, block] of bashBlocks.entries()) {
    assert.doesNotThrow(
      () => execFileSync("bash", ["-n"], { input: block, stdio: ["pipe", "pipe", "pipe"] }),
      `bash snippet #${i + 1} in product/console.mdx must pass bash -n`,
    );
  }
});

test("export-formats and self-hosting reference distinguish FI_TRACES_URL from FI_BASE_URL", () => {
  const ef = read("src/pages/docs/observe/reference/export-formats.mdx");
  assert.ok(ef.includes("set FI_TRACES_URL (HTTP trace collector)"), "export-formats llm_summary names FI_TRACES_URL");

  const ref = read("src/pages/docs/self-hosting/configuration/reference.mdx");
  assert.ok(ref.includes("hand out as `FI_TRACES_URL`"), "FI_COLLECTOR_PUBLIC_URL references FI_TRACES_URL");

  const gw = read("src/pages/docs/command-center/quickstart.mdx");
  const matches = gw.match(/openai\/openai\/gpt-4o-mini/g) || [];
  assert.ok(matches.length >= 2, "both LiteLLM gateway blocks explain the double openai/ prefix for OpenRouter gateway routes");
});

test("SDK experiments, datasets, and lifecycle docs cover verified run handles and legacy migrations", () => {
  const exp = read("src/pages/docs/sdk/experiments.mdx");
  for (const sym of [
    "ExperimentRun",
    "PromptSource",
    "HttpSource",
    "A2ASource",
    "McpToolSource",
    "VoiceSource",
    "HarnessSource",
    "evaluations=[",
    "evaluations: [",
    "file_path=",
    "create_trace_run",
    "run_evaluations",
    "python -m fi.experiments run",
  ]) {
    assert.ok(exp.includes(sym), `sdk/experiments.mdx mentions ${sym}`);
  }
  for (const bad of [/\bevals\s*=/, /\bevals\s*:/, /format="csv"/, /filePath:/, /\brunExperiment\b/, /\brun_on_traces\b/, /\brunOnTraces\b/, /\brescore\b/]) {
    assert.doesNotMatch(exp, bad, `sdk/experiments.mdx must not match ${bad}`);
  }

  const ds = read("src/pages/docs/sdk/datasets.mdx");
  for (const sym of ["wait_for_column", "run_api_column", "rerun_column", "client.evals.run("]) {
    assert.ok(ds.includes(sym), `sdk/datasets.mdx mentions ${sym}`);
  }
  assert.doesNotMatch(ds, /runOnDataset/, "sdk/datasets.mdx must not reference nonexistent client.evals.runOnDataset");
  assert.doesNotMatch(ds, /evaluate_rows\(\.\.\.\)/, "sdk/datasets.mdx must not list evaluate_rows under wait=True");

  const lc = read("src/pages/docs/sdk/client-lifecycle.mdx");
  for (const pkg of ["/docs/deprecations", "fi.gateway", "@agentcc/client", "@traceai/vercel", "futureagi >= 0.8.1", "platform"]) {
    assert.ok(lc.includes(pkg), `sdk/client-lifecycle.mdx documents ${pkg}`);
  }
  assert.doesNotMatch(lc, /@future-agi\/sdk\/gateway/, "sdk/client-lifecycle.mdx must not claim unexported @future-agi/sdk/gateway");

  const dep = read("src/pages/docs/deprecations.mdx");
  for (const pkg of ["agent-opt", "fi.gateway", "@agentcc/client", "@traceai/vercel", "futureagi >= 0.8.1", "platform"]) {
    assert.ok(dep.includes(pkg), `deprecations.mdx documents ${pkg}`);
  }
  assert.doesNotMatch(dep, /@future-agi\/sdk\/gateway/, "deprecations.mdx must not claim unexported @future-agi/sdk/gateway");
});
