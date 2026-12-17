/**
 * Regression guard for OME-1745 (Docker Compose parity, floor, updater interval,
 * Distributed container count & profiles, telemetry-data volume, and connect-agent CTAs).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readDoc = (rel) => readFileSync(new URL(`../src/pages/docs/${rel}`, import.meta.url), "utf8");
const compose = JSON.parse(readFileSync(new URL("./fixtures/fa-compose-parity.json", import.meta.url), "utf8"));

test("Standalone & Distributed counts and profiles match future-agi docker-compose files", () => {
  assert.equal(compose.standalone.default_services.length, 4);
  assert.ok(compose.standalone.default_services.includes("code-executor"));
  assert.deepEqual(Object.keys(compose.standalone.profiles), ["ml"]);
  assert.equal(compose.distributed.default_services.length, 33);
  assert.equal(compose.distributed.long_running_default.length, 23);
  assert.equal(compose.distributed.oneshot_default.length, 10);

  const overview = readDoc("self-hosting.mdx");
  assert.match(overview, /4 containers: `app`, `postgres`, `clickhouse` and `code-executor`/);
  assert.match(overview, /33, made of 23 services and 10 one-shot setup jobs/);
  assert.match(overview, /#omega-rollout-admission/);

  const install = readDoc("self-hosting/installation.mdx");
  assert.match(install, /33 containers: 23 long-running services and 10 one-shot setup jobs/);
  assert.match(install, /Invite people to collaborate in FutureAGI/);

  const profiles = readDoc("self-hosting/configuration/profiles.mdx");
  assert.match(profiles, /33 containers without a profile: 23 long-running services[\s\S]*10 one-shot setup jobs/);
  assert.match(profiles, /Four profiles add optional services/);
  assert.doesNotMatch(profiles, /COMPOSE_PROFILES=connectors/);

  const quickstart = readDoc("cookbook/self-hosting/docker-compose-quickstart.mdx");
  assert.match(quickstart, /four default Standalone services: `app`, `postgres`, `clickhouse`, and `code-executor`/);
  assert.doesNotMatch(quickstart, /three default (?:Standalone )?services/i);
  assert.doesNotMatch(quickstart, /\bRabbitMQ\b/);
});

test("telemetry-data volume sits under Distributed only", () => {
  assert.ok(!compose.standalone.volumes.includes("telemetry-data"));
  assert.ok(compose.distributed.volumes.includes("telemetry-data"));
  const backups = readDoc("self-hosting/production/backups-restore.mdx");
  const [standaloneSec, distributedSec] = backups.split(/<Tab title="Distributed">/);
  assert.doesNotMatch(standaloneSec, /telemetry-data/);
  assert.match(distributedSec, /futureagi_telemetry-data/);
});

test("Compose version floor, updater check-interval, and no dev operator links", () => {
  for (const rel of [
    "self-hosting/requirements.mdx",
    "self-hosting/automatic-updates.mdx",
    "self-hosting/development.mdx",
    "self-hosting/production/upgrades-rollback.mdx",
    "self-hosting/production/upgrade-with-bin-update.mdx",
    "cookbook/self-hosting/docker-compose-quickstart.mdx",
  ]) {
    const src = readDoc(rel);
    assert.doesNotMatch(src, /v2\.24\+(?!\.2)/, `${rel} must specify v2.24.2+, not v2.24+`);
    assert.doesNotMatch(src, /blob\/dev\//, `${rel} must not link to blob/dev/`);
  }
  assert.doesNotMatch(readDoc("self-hosting/helm.mdx"), /blob\/dev\//);
  assert.match(readDoc("self-hosting/automatic-updates.mdx"), /from 300 to 604800/);
});

test("Connect no-code agents matches FA UI CTAs and both destinations", () => {
  const connect = readDoc("get-started/connect-no-code-agents.mdx");
  assert.match(connect, /\*\*New agent\*\*/);
  assert.match(connect, /\*\*Connect agents\*\*/);
  assert.match(connect, /\*\*Connect agent\*\* on an empty list/);
  assert.doesNotMatch(connect, /\*\*Connect an agent\*\*/);
  assert.match(connect, /\/dashboard\/agents\/connect/);
  assert.match(connect, /\/dashboard\/simulate\/environments\?tab=build/);
});
