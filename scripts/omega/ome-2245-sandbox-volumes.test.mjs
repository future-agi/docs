/**
 * Regression guard for OME-2245: no deployment serves shared sandbox volumes, so the
 * site-owned sandbox pages must not promise them, and the sandbox guide says so plainly.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readOmega = (rel) => readFileSync(new URL(`../../src/pages/docs/omega/${rel}`, import.meta.url), "utf8");

const SANDBOX_PAGES = [
  "guides/sandboxes-deep-dive.mdx",
  "get-started/migrate/index.mdx",
  "get-started/migrate/from-modal-e2b-daytona-sandbox.mdx",
];

for (const rel of SANDBOX_PAGES) {
  test(`${rel} does not offer persistent volumes as a sandbox feature`, () => {
    assert.doesNotMatch(readOmega(rel), /persistent volumes/i);
  });
}

test("sandboxes-deep-dive.mdx says shared volumes are not available yet", () => {
  const sbx = readOmega("guides/sandboxes-deep-dive.mdx");
  assert.match(sbx, /Shared volumes are not available yet: no released deployment serves the `\/workspace\/sandboxes\/volumes` endpoints/);
  assert.doesNotMatch(sbx, /volume_create\(/);
});
