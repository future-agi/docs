/**
 * Regression guard for OME-1724:
 * - falcon-ai/reference/mcp-tools.mdx matches the shipped 249-tool / 16-group catalog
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

test("MCP tool reference matches the shipped 249-tool, 16-group catalog and Free/Basic/Enterprise limits", () => {
  const catalog = readFixture("mcp-tools-catalog.json");
  const expectedNames = new Set(catalog.tools.map((t) => t.name));
  const expectedGroups = new Set(catalog.tools.map((t) => t.group));
  assert.equal(expectedNames.size, 249);
  assert.equal(expectedGroups.size, 16);

  const mdx = readDoc("pages/docs/falcon-ai/reference/mcp-tools.mdx");
  assert.match(mdx, /All 249 tools of the Future AGI MCP server in 16 groups/);
  assert.match(mdx, /ships 249 tools across 16 default tool groups/);
  assert.match(mdx, /\*\*Free\*\*.*200\/min and 5,000\/day/);
  assert.match(mdx, /\*\*Basic\*\* \(including Basic Yearly\): 200\/min and 10,000\/day/);
  assert.match(mdx, /\*\*Enterprise\*\*.*500\/min and 100,000\/day/);
  assert.doesNotMatch(mdx, /\b92 tools\b/i);
  assert.doesNotMatch(mdx, /\bPro:\s*100\b/);

  const activeSection = mdx.split("## Renamed or removed")[0];
  const docTools = [...activeSection.matchAll(/^\|\s*`([a-z0-9_]+)`\s*\|/gm)].map((m) => m[1]);
  const docSet = new Set(docTools);
  assert.equal(docTools.length, expectedNames.size, "active tool row count must equal catalog size without duplicates");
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
