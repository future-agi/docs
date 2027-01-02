/**
 * Regression guard for MCP tools and Falcon AI docs parity:
 * - falcon-ai/reference/mcp-tools.mdx matches the shipped 278-tool / 17-group catalog
 * - falcon-ai/concepts/skills.mdx matches the 9 shipped built-in skills (without retired Localize Errors)
 * - use-the-mcp-server.mdx, MCPIDETabs.astro, Protect, and Dataset docs avoid retired labels/counts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readDoc = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const readFixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

const REMOVED_SIM_TOOLS = [
  "create_agent_version",
  "create_scenario",
  "create_simulation_test",
  "get_scenario",
  "get_simulation_test",
  "get_test_execution",
  "get_test_execution_analytics",
  "list_scenarios",
  "list_simulation_tests",
  "run_simulation",
  "update_scenario",
];

test("MCP tool reference matches the shipped 278-tool, 17-group catalog and Cloud rate limits", () => {
  const catalog = readFixture("mcp-tools-catalog.json");
  const expectedNames = new Set(catalog.tools.map((t) => t.name));
  const expectedGroups = new Set(catalog.tools.map((t) => t.group));
  assert.equal(expectedNames.size, 278);
  assert.equal(expectedGroups.size, 17);

  const mdx = readDoc("pages/docs/falcon-ai/reference/mcp-tools.mdx");
  assert.match(mdx, /self-hosted OSS and self-hosted Enterprise deployments are uncapped/);
  assert.match(mdx, /`free`.*200\/min and 5,000\/day/);
  assert.match(mdx, /`basic` \/ `basic_yearly`: 200\/min and 10,000\/day/);
  assert.match(mdx, /Enterprise plan or `custom` tier: 500\/min and 100,000\/day/);
  assert.match(mdx, /00:00 UTC/);
  assert.doesNotMatch(mdx, /\b92 tools\b/i);
  assert.doesNotMatch(mdx, /\bPro:\s*100\b/);

  const metaTools = new Set(["search_tools", "run_read_tool", "run_write_tool"]);
  const activePart = mdx.split("## Tools that aren't listed")[0];
  const hiddenPart = (mdx.split("## Tools that aren't listed")[1] || "").split("## ")[0];
  const listedTools = [...activePart.matchAll(/^\|\s*`([a-z0-9_]+)`\s*\|/gm)]
    .map((m) => m[1])
    .filter((n) => !metaTools.has(n));
  const hiddenTools = [...hiddenPart.matchAll(/^\|\s*([^|\n]+)\s*\|/gm)]
    .flatMap((m) => [...m[1].matchAll(/`([a-z0-9_]+)`/g)].map((k) => k[1]));
  assert.equal(listedTools.length, 269, "listed catalog tool count must be 269");
  assert.equal(hiddenTools.length, 9, "hidden catalog tool count must be 9");
  const docTools = [...listedTools, ...hiddenTools];
  const docSet = new Set(docTools);
  assert.equal(docTools.length, expectedNames.size, "listed + hidden tool row count must equal catalog size without duplicates");
  assert.deepEqual([...expectedNames].filter((n) => !docSet.has(n)), [], "catalog tools missing from mcp-tools.mdx");
  assert.deepEqual([...docSet].filter((n) => !expectedNames.has(n)), [], "undocumented/nonexistent tools in mcp-tools.mdx");
  for (const removed of REMOVED_SIM_TOOLS) {
    assert.ok(!docSet.has(removed), `removed tool ${removed} must not appear in active tool tables`);
  }

  const guide = readDoc("pages/docs/falcon-ai/guides/use-the-mcp-server.mdx");
  assert.doesNotMatch(guide, /\b92 tools\b/i);
});

test("MCPIDETabs omits legacy VS Code settings.json and bare Claude Desktop config", () => {
  const tabs = readDoc("components/MCPIDETabs.astro") + readDoc("lib/mcp-ide-tabs.mjs");
  assert.doesNotMatch(tabs, /\.vscode\/settings\.json/);
  assert.doesNotMatch(tabs, /"mcp\.servers"/);
  assert.doesNotMatch(tabs, /claude_desktop_config\.json/);
  assert.match(tabs, /vscode:mcp\/install/);
});

test("Falcon AI built-in skills list matches the 9 shipped skills and excludes Localize Errors", () => {
  const { skills } = readFixture("falcon-builtin-skills.json");
  const expectedNames = skills.map((s) => s.name);
  assert.equal(expectedNames.length, 9);

  const mdx = readDoc("pages/docs/falcon-ai/concepts/skills.mdx");
  assert.doesNotMatch(mdx, /Localize Errors/i);
  const section = mdx.split("## What ships built in")[1].split("## Why it matters")[0];
  const bullets = [...section.matchAll(/^- ([^\n(]+?)(?:\s*\([^)]*\))?$/gm)].map((m) => m[1].trim());
  assert.deepEqual(bullets.sort(), [...expectedNames].sort());
});

test("Protect Analytics, Feedback, and Test result labels match shipped UI", () => {
  const review = readDoc("pages/docs/protect/guides/review-guardrail-activity.mdx");
  for (const banned of ["Trigger Rate", "Avg Latency", "Guardrail Triggers Over Time", "Top Triggered Rules", "Submit Feedback"]) {
    assert.ok(!review.includes(banned), `stale Protect label ${banned} must stay removed`);
  }
  for (const required of ["Requests", "Matched", "Rule blocks", "Rule warnings", "Matches over time", "Rules by matches", "Was this match right?", "False positive", "Save review"]) {
    assert.ok(review.includes(required), `missing Protect label ${required}`);
  }
  const trouble = readDoc("pages/docs/protect/troubleshooting/guardrail-changes-not-taking-effect.mdx");
  for (const chip of ["Blocked (403)", "Warned (200)", "Logged (200)", "Triggered (200)", "Passed (200)", "Error"]) {
    assert.ok(trouble.includes(chip), `missing Test tab chip ${chip}`);
  }
});

test("Dataset chooser & management match shipped 8 doors and versions/saved views", () => {
  const create = readDoc("pages/docs/dataset/guides/create-a-dataset.mdx");
  assert.doesNotMatch(create, /not a tile in this chooser/i);
  for (const door of ["Add data using SDK", "Upload a file", "From production traces", "Start with a blank grid", "Copy from another dataset", "Task suite", "Hugging Face", "Generate synthetic rows"]) {
    assert.ok(create.includes(door), `missing dataset chooser door: ${door}`);
  }
  const manage = readDoc("pages/docs/dataset/guides/manage-datasets.mdx");
  assert.doesNotMatch(manage, /Frozen snapshots/i);
  assert.ok(manage.includes("## Dataset versions and saved views"));
  assert.ok(manage.includes("Save version"));
  assert.ok(manage.includes("Back to latest"));
});
