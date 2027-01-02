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
        "| **11** | **Simulate (Voice, Text, RL Environments, Epochs)** | Active sandbox compute (Standard: $0.0014/vCPU-h + $0.0011/GiB-h) + model credits + Evals |",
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

test("PricingCalculator applies compute allowances and rates by tier and preserves Simulation pricing", () => {
  const calcPath = path.resolve(
    path.dirname(new URL(import.meta.url).pathname),
    "..",
    "src/components/docs/PricingCalculator.astro"
  );
  const source = fs.readFileSync(calcPath, "utf8");
  assert.doesNotMatch(source, /voice_sim_minutes|voiceRate|Voice Sim/i);
  assert.doesNotMatch(source, /\bZDR\b|\bSIEM\b|IP allow-list/i);
  assert.match(source, /SAML SSO, HIPAA BAA, audit-log export, PII masking, custom roles/);

  const metersMatch = source.match(/const METERS = (\[[\s\S]*?\]);/);
  const computeMatch = source.match(/const COMPUTE = (\[[\s\S]*?\]);/);
  const plansMatch = source.match(/const PLANS = (\[[\s\S]*?\]);/);
  const calcMatch = source.match(/function calcMeter\(key, qty, plan, compute\) \{[\s\S]*?\n  \}/);
  assert.ok(metersMatch && computeMatch && plansMatch && calcMatch, "expected METERS, COMPUTE, PLANS, and calcMeter in PricingCalculator.astro");

  const evaluate = new Function(
    `const COMPUTE = ${computeMatch[1]}; const METERS = ${metersMatch[1]}; const PLANS = ${plansMatch[1]}; const values = {}; METERS.forEach((m) => { values[m.key] = m.def; }); ${calcMatch[0]}; return { COMPUTE, METERS, PLANS, calcMeter };`
  );
  const { COMPUTE, METERS, PLANS, calcMeter } = evaluate();
  assert.equal(METERS.length, 12);
  assert.equal(PLANS.length, 4);
  for (const plan of PLANS) {
    assert.equal("voiceRate" in plan, false);
    for (const m of METERS) {
      const res = calcMeter(m.key, m.def, plan, COMPUTE[0]);
      assert.equal(Number.isFinite(res.cost), true);
      assert.equal(res.cost >= 0, true);
    }
  }
  const team = PLANS.find((p) => p.id === "team");
  for (const [id, cpuRate, ramRate, small, large] of [
    ["standard", 0.0014, 0.0011, 0.0072, 0.0144],
    ["performance", 0.0045, 0.0020, 0.0170, 0.0340],
    ["deployment", 0.030, 0.008, 0.092, 0.184],
  ]) {
    const compute = COMPUTE.find(c => c.id === id);
    for (const [vcpus, gib, expected] of [[0, 0, 0], [2, 4, small], [4, 8, large], [1, 0, cpuRate], [0, 1, ramRate]]) {
      const cpu = calcMeter("sandbox_vcpu_hours", 10 + vcpus, team, compute);
      const ram = calcMeter("sandbox_ram_gib_hours", 20 + gib, team, compute);
      assert.equal(cpu.billable, vcpus);
      assert.equal(ram.billable, gib);
      assert.ok(Math.abs(cpu.cost + ram.cost - expected) < 1e-9, id);
    }
  }

  // Text Simulation tiered pricing: <=10M @ $2.00, 10-100M @ $1.50, >100M @ $1.00
  assert.ok(Math.abs(calcMeter("simulate_text_m", 10, team).cost - 20.0) < 1e-9);
  assert.ok(Math.abs(calcMeter("simulate_text_m", 50, team).cost - 80.0) < 1e-9);
  assert.ok(Math.abs(calcMeter("simulate_text_m", 150, team).cost - 205.0) < 1e-9);
});

test("billing pages reflect Pricing V2 truth (Security Pack, one-time Dev allowances, retired Voice Sim, Text Sim, UI labels)", () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const pricing = fs.readFileSync(path.join(root, "src/pages/docs/billing/reference/pricing.mdx"), "utf8");
  const billed = fs.readFileSync(path.join(root, "src/pages/docs/billing/concepts/what-you-are-billed-for.mdx"), "utf8");
  const index = fs.readFileSync(path.join(root, "src/pages/docs/billing/index.mdx"), "utf8");
  const manage = fs.readFileSync(path.join(root, "src/pages/docs/billing/guides/manage-your-plan.mdx"), "utf8");
  const secPack = fs.readFileSync(path.join(root, "src/pages/docs/billing/guides/security-pack.mdx"), "utf8");
  const modelCredits = fs.readFileSync(path.join(root, "src/pages/docs/billing/concepts/model-credits.mdx"), "utf8");
  const usage = fs.readFileSync(path.join(root, "src/pages/docs/admin-settings/usage-summary.mdx"), "utf8");

  for (const [name, content] of [
    ["pricing.mdx", pricing],
    ["what-you-are-billed-for.mdx", billed],
    ["billing/index.mdx", index],
    ["manage-your-plan.mdx", manage],
  ]) {
    assert.doesNotMatch(content, /\$0\.25\/min|\$0\.20\/min/, `${name} must not list retired per-minute Voice Sim rates`);
  }

  for (const [name, content] of [
    ["pricing.mdx", pricing],
    ["manage-your-plan.mdx", manage],
    ["security-pack.mdx", secPack],
  ]) {
    assert.doesNotMatch(content, /IP allow-list|ZDR attestation|SIEM/i, `${name} must not list unbuilt Security Pack features`);
  }

  assert.match(pricing, /Once on Developer, every month on Team and Business/);
  assert.match(pricing, /1 GB\/mo/);
  assert.match(pricing, /Text Simulation[\s\S]{0,80}\$2\.00\/1M[\s\S]{0,40}\$1\.50\/1M[\s\S]{0,40}\$1\.00\/1M/);
  assert.match(billed, /\$2\.00 \/ \$1\.50 \/ \$1\.00 per 1M tokens/);
  assert.doesNotMatch(index, /progress bar/i);
  assert.match(index, /Settings → Usage & Billing/);
  assert.doesNotMatch(modelCredits, /auto_reload_unavailable|Automatic credit reload is disabled/i);
  assert.doesNotMatch(usage, /\*\*Voice & Text Simulation\*\*/);
  assert.match(usage, /unified \*\*Simulation\*\* card/);
});
