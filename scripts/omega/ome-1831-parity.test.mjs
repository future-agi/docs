/**
 * Regression guard for OME-1831 residuals across site-owned Omega pages.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readOmega = (rel) => readFileSync(new URL(`../../src/pages/docs/omega/${rel}`, import.meta.url), "utf8");

test("C0078: typescript-agent.mdx points to Future AGI -> Agent infrastructure -> Deployments Live Logs without Apply filters", () => {
  const ts = readOmega("deploy/typescript-agent.mdx");
  assert.doesNotMatch(ts, /\bIn the Console,\b/);
  assert.doesNotMatch(ts, /Console logs filter time/);
  assert.doesNotMatch(ts, /from the Console is|step-by-step Console walkthrough/);
  assert.match(ts, /Future AGI → Agent infrastructure → Deployments/);
  assert.match(ts, /\*\*Live Logs\*\*/);
});

test("C0108: sql-warehouse-analyst.mdx does not suggest nonexistent python-ml template for DuckDB", () => {
  const sql = readOmega("cookbook/production/sql-warehouse-analyst.mdx");
  assert.doesNotMatch(sql, /template="python-ml"/);
  assert.doesNotMatch(sql, /or template that already includes `duckdb`/);
});

test("C0289: sandboxes-deep-dive.mdx keeps 9 billing GPU tiers distinct from CLI resize --gpu none", () => {
  const sbx = readOmega("guides/sandboxes-deep-dive.mdx");
  assert.doesNotMatch(sbx, /`B200`, and `none`/);
  assert.match(sbx, /Python `Sandbox\.create\(\.\.\., gpu=\.\.\.\)` takes one of the six GPU IDs.*or Python `None`.*never the string `"none"`/);
});

test("C0156: slash-commands.mdx uses canonical V2 plans and customize.mdx cites exact theme.ts lines", () => {
  const slash = readOmega("chat/slash-commands.mdx");
  assert.doesNotMatch(slash, /Free · Pro · Team · Enterprise · BYOC/);
  assert.match(slash, /Developer \$0 · Team \$29\/mo \(\$312\/yr\) · Business \$150\/mo \(\$1,620\/yr\) · Enterprise from \$30K\/yr/);

  const custom = readOmega("chat/customize.mdx");
  assert.match(custom, /theme\.ts:260`/);
  assert.match(custom, /theme\.ts:405`/);
  assert.match(custom, /theme\.ts:279`/);
});

test("C0191: sandboxes.mdx & hosted-sandboxes.mdx distinguish spec e2b/daytona limit from programmatic registerExtendedHostedSandboxProviders()", () => {
  const sandboxes = readOmega("integrations/tools/sandboxes.mdx");
  assert.match(sandboxes, /REMOTE_SANDBOX_PROVIDERS/);
  assert.doesNotMatch(sandboxes, /Managed sandbox services:\*\* Daytona and E2B ship/);
  assert.match(sandboxes, /Managed sandbox services:\*\* Daytona, E2B, Modal and an Omega sandbox server ship/);
  assert.match(sandboxes, /Four managed providers ship: Daytona, E2B, Modal and an Omega sandbox server/);
  assert.match(sandboxes, /spec naming `modal` or `omega` fails schema validation/);

  const hosted = readOmega("integrations/tools/hosted-sandboxes.mdx");
  assert.match(hosted, /REMOTE_SANDBOX_PROVIDERS = \["e2b", "daytona"\]/);
  assert.match(hosted, /Programmatic.*createSandbox|programmatically with `createSandbox/i);
});

test("C0141: use-the-omega-hub.mdx shows the standalone `-- --serve` step", () => {
  const hub = readOmega("how-to/tools/use-the-omega-hub.mdx");
  assert.match(hub, /```bash\nomega hub run cafe-chat-page\n# Pass entry-specific flags \(such as --serve\) after --:\nomega hub run cafe-chat-page -- --serve\n```/);
  assert.match(hub, /passes only the arguments after `--` to the entry/);
});
