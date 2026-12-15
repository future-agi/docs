/**
 * Regression guard for OME-1967: the self-hosted Deployments engine guide must supply a serve runtime
 * built from an Omega checkout. A runtime an installed omega builds inlines the core, so the
 * Deployments sample project (and every TypeScript deployment) never goes live on it.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const install = readFileSync(new URL("../src/pages/docs/self-hosting/installation.mdx", import.meta.url), "utf8");
const section = install.split("## Provision the dedicated Deployments engine")[1]?.split("\n## ")[0] ?? "";

test("the deploy engine section loads a checkout-built serve runtime before admission", () => {
  assert.ok(section.length > 0, "the Provision the dedicated Deployments engine section exists");
  const load = section.indexOf("**Load the serve runtime image into the deploy engine**");
  const admit = section.indexOf("**Admit Deployments for your organization**");
  assert.ok(load > 0 && admit > load, "the runtime step comes before admission");
  assert.match(section, /OMEGA_WORKSPACE_DEPLOY_RUNTIME_IMAGE/);
  assert.match(section, /`omega-serve-runtime:local`/);
  assert.match(section, /\/docs\/omega\/get-started\/installation#clone-and-build/);
  assert.match(section, /omega deploy --local-docker --rebuild-runtime/);
  assert.match(section, /installed from npm, npx, Homebrew or `install\.sh`/);
  assert.match(section, /org\.omega\.runtime\.source/);
  assert.match(section, /prints `checkout`/);
  assert.match(section, /docker save omega-serve-runtime:local \|/);
  assert.match(section, /docker load/);
});

test("the steps are numbered in order and verification deploys the sample as it is", () => {
  const steps = [...section.matchAll(/^(\d+)\. \*\*/gm)].map((match) => Number(match[1]));
  assert.deepEqual(steps, [1, 2, 3, 4, 5]);
  assert.match(section, /deploy the sample project the New deployment page offers, as it is: it must go live/);
});

test("the guide names no third-party-held npm scope", () => {
  assert.doesNotMatch(section, /@omega\//);
});
