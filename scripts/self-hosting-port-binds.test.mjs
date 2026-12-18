import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// Pins the self-hosting docs to the published compose files (future-agi docker-compose.yml and
// docker-compose.distributed.yml on main): the UI, API and LLM gateway ports listen on all interfaces,
// the Temporal and PeerDB UIs on 127.0.0.1, and there is no *_BIND or PEERDB_UI_PASSWORD setting.
// Update this test together with the docs when the compose files gain those settings.
const root = new URL("../src/pages/docs/self-hosting/", import.meta.url);
const pages = readdirSync(root, { recursive: true })
  .filter((f) => String(f).endsWith(".mdx"))
  .map((f) => [String(f), readFileSync(new URL(String(f), root), "utf8")]);

test("self-hosting pages name no bind variables the compose files lack", () => {
  const hits = pages.flatMap(([f, src]) =>
    [...src.matchAll(/\b(BACKEND_BIND|PEERDB_BIND|TEMPORAL_BIND)\b/g)].map((m) => `${f}: ${m[1]}`));
  assert.deepEqual(hits, []);
});

test("the API port is documented as listening on all interfaces", () => {
  const page = (p) => pages.find(([f]) => f === p)[1];
  assert.match(page("requirements.mdx"), /^\| API \| `8000` \| `0\.0\.0\.0` \|/m);
  assert.match(page("configuration/reference.mdx"), /the rest \(`FRONTEND_PORT`, `BACKEND_PORT` and\s+`AGENTCC_GATEWAY_PORT`\) listen on all interfaces/);
  assert.match(page("production/security-tls.mdx"), /\| Standalone \| UI `3000`, API `8000`, LLM gateway `8090` \|/);
});

test("Temporal and PeerDB UIs are not described as listening on every interface", () => {
  const system = pages.find(([f]) => f === "configuration/system.mdx")[1];
  assert.doesNotMatch(system, /Temporal UI[^\n]*listen on every interface/);
  assert.match(system, /published on `127\.0\.0\.1` only/);
});
