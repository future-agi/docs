import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { lintPricingCopy } from "./check-pricing-copy.mjs";

function withTempTree(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pricing-copy-"));
  try {
    for (const [rel, content] of Object.entries(files)) {
      const full = path.join(dir, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
    }
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("lintPricingCopy passes on the repository src tree", () => {
  const violations = lintPricingCopy();
  assert.deepEqual(violations, []);
});

test("lintPricingCopy allows canonical Simulate copy and scoped AI Gateway 0% markup", () => {
  withTempTree(
    {
      "src/pages/docs/billing/reference/pricing.mdx": [
        "---",
        "description: \"Future AGI Pricing: AI Gateway (0% markup), Simulate, Evals\"",
        "---",
        "| **4** | **AI Gateway (Direct Model Usage)** | 0.0% markup on BYOK & Managed Model Credits |",
        "| **11** | **Simulate (Voice, Text, RL Environments, Epochs)** | Active sandbox compute ($0.048/vCPU-hr + $0.015/GiB-hr) + model credits + Evals |",
        "| **All-Surface** | Applies across Sandboxes, Simulate, Observe. | Direct AI Gateway Managed Model Credits (0% markup) sit outside the minimum. |",
      ].join("\n"),
    },
    (dir) => {
      assert.deepEqual(lintPricingCopy(dir), []);
    }
  );
});

test("lintPricingCopy fails on unapproved multiplier, zero-markup, and at-cost claims for Simulate/RL/Epochs", () => {
  withTempTree(
    {
      "src/pages/docs/billing/bad.mdx": [
        "RL Environments (1.2× model usage) & Epochs: sandbox + 1.2× managed RL environment model usage.",
        "Simulate RL Environments bill at 1.2x model usage.",
        "Epochs run with 0% markup on model calls.",
        "Simulate environments include 0.0% markup pass-through.",
        "RL environments are billed at cost for model tokens.",
        "Simulate RL envs carry a 20% markup.",
      ].join("\n"),
    },
    (dir) => {
      const violations = lintPricingCopy(dir);
      assert.equal(violations.length, 6);
    }
  );
});

test("lintPricingCopy catches cross-column table rows, multi-sentence/heading+bullet context, and markup variants", () => {
  withTempTree(
    {
      "src/pages/docs/billing/bypasses.mdx": [
        "| **11** | **Simulate (RL Environments)** | Sandbox compute | 0% model markup |",
        "| **12** | **Epochs** | Managed runs | 1.20x model usage |",
        "Simulate runs execute in sandboxes. Model tokens pass through at 0% upstream markup.",
        "RL environments use **0%** markup for managed models.",
        "Simulate RL envs use 20.0% markup on upstream tokens.",
        "",
        "## Simulate & RL Environments",
        "- Model calls run at 0% markup on managed providers.",
        "- AI Gateway direct model usage remains at 0% markup.",
      ].join("\n"),
    },
    (dir) => {
      const violations = lintPricingCopy(dir);
      assert.equal(violations.length, 6);
      assert.deepEqual(
        violations.map((v) => v.line),
        [1, 2, 3, 4, 5, 8]
      );
    }
  );
});

test("lintPricingCopy flags RL/Epoch multiplier and at-cost claims but not version strings or AI Gateway BYOK pass-through", () => {
  withTempTree(
    {
      "src/pages/docs/billing/sample.mdx": [
        "RL environments charge 1.2× provider list price.",
        "Epochs add a 20% markup on model tokens.",
      ].join("\n"),
      "src/pages/docs/self-hosting/helm.mdx": [
        "Temporal 1.2x server over plain gRPC.",
        "Compression is 31.2× smaller.",
      ].join("\n"),
      "src/pages/docs/billing/bad.mdx": "RL environments bill model credits with 0% markup at-cost.\n",
      "src/pages/docs/billing/good.mdx": [
        "AI Gateway BYOK routing carries 0% pass-through markup.",
        "RL environments bill sandbox minutes + model credits.",
      ].join("\n"),
    },
    (dir) => {
      const got = lintPricingCopy(dir).map((v) => `${v.file}:${v.line}`).sort();
      assert.deepEqual(got, [
        "src/pages/docs/billing/bad.mdx:1",
        "src/pages/docs/billing/sample.mdx:1",
        "src/pages/docs/billing/sample.mdx:2",
      ]);
    }
  );
});
