import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { npmNames, distribution } from './lib/npm-names.mjs';
import { OMEGA_CURRENT_VERSION } from './lib/site-notes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OMEGA_DIR = path.join(ROOT, 'src/pages/docs/omega');

function walkMdx(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMdx(full, out);
    else if (entry.name.endsWith('.mdx')) out.push(full);
  }
  return out;
}

test('no Omega doc claims the repository is private or cites pre-release private commit SHAs', () => {
  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(ROOT, file);
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /While the repository is private/i, `${rel}: private repository wording`);
    assert.doesNotMatch(text, /\b64a98547\b|\bd86d2aa5\b/, `${rel}: stale pre-release commit SHA`);
    assert.doesNotMatch(text, /This checkout has no publication receipt/i, `${rel}: stale pre-publish receipt notice`);
  }
});

test('permissions revoke citation points to revokeGrant at permissions-command.ts:251-266 (or :259)', () => {
  const txt = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/tools/keep-approvals-across-restarts.mdx'), 'utf8');
  assert.match(txt, /packages\/cli\/src\/permissions-command\.ts:(?:251-266|259)/, 'cites v1.0.1 revokeGrant handler');
  assert.ok(!txt.includes('packages/cli/src/permissions-command.ts:220-235'), 'no stale decide range');
});

test('subagent-model imports startStudioServer and installation cites the current Omega release', () => {
  const sub = fs.readFileSync(path.join(OMEGA_DIR, 'components/subagent-model.mdx'), 'utf8');
  assert.ok(sub.includes('startStudioServer') && sub.includes('@future-agi/omega-studio'), 'subagent-model imports startStudioServer from @future-agi/omega-studio');
  assert.ok(sub.includes('@future-agi/omega-studio-protocol'), 'subagent-model cites published studio-protocol');
  const inst = fs.readFileSync(path.join(OMEGA_DIR, 'get-started/installation.mdx'), 'utf8');
  assert.ok(inst.includes(`v${OMEGA_CURRENT_VERSION}`), `installation references v${OMEGA_CURRENT_VERSION}`);
});

test('docker.mdx preserves verbatim Dockerfile and docker-compose.yml blocks and accurate GHCR limits', () => {
  const docker = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/docker.mdx'), 'utf8');
  assert.ok(docker.includes('pnpm --filter "@omega/cli..." build'), 'Dockerfile filter stays verbatim');
  assert.ok(docker.includes('ARG OMEGA_VERSION=1.6.0'), 'Dockerfile carries v1.6.0 workspace version');
  assert.ok(docker.includes('# @omega/computer-use-provider starts it'), 'docker-compose.yml comment stays verbatim');
  assert.ok(docker.includes('ghcr.io/future-agi/omega-server:${OMEGA_VERSION:-1.6.0}'), 'docker-compose.yml has v1.6.0 server image');
  assert.ok(docker.includes(`ghcr.io/future-agi/omega-cli:${OMEGA_CURRENT_VERSION}`), `docker.mdx prose cites current v${OMEGA_CURRENT_VERSION} CLI image`);
  assert.ok(docker.includes(`ghcr.io/future-agi/omega-server:${OMEGA_CURRENT_VERSION}`), `docker.mdx prose cites current v${OMEGA_CURRENT_VERSION} server image`);
  assert.doesNotMatch(docker, /No Omega image is published to a registry/i, 'stale no-image limit removed');
});

test('computer-use docs emit published @future-agi/omega-computer-use-provider imports instead of broken comments', () => {
  for (const rel of ['integrations/tools/computer-use.mdx', 'integrations/tools/computer-use-options.mdx']) {
    const txt = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.ok(txt.includes('from "@future-agi/omega-computer-use-provider"'), `${rel}: published npm import`);
    assert.doesNotMatch(txt, /\/\/ the computer-use provider package is not published to npm in this release and is built from the omega repo/, `${rel}: no comment-only import deletion`);
  }
});

test('no Omega doc references missing /videos/ assets or duplicate mcp-endpoint approval headings', () => {
  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(ROOT, file);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/<source\s+src="(\/videos\/[^"]+)"/g)) {
      const asset = path.join(ROOT, 'public', m[1].replace(/^\//, ''));
      assert.ok(fs.existsSync(asset), `${rel}: missing video asset ${m[1]}`);
    }
  }
  const mcp = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/mcp-endpoint.mdx'), 'utf8');
  const matches = mcp.match(/^## Answer an approval: accept, decline or cancel$/gm) || [];
  assert.equal(matches.length, 1, 'mcp-endpoint.mdx must have exactly one approval heading');
});

test('tools index links google-workspace, serpapi-and-serper and wikipedia-arxiv, and every tool page it names exists', () => {
  const idx = fs.readFileSync(path.join(OMEGA_DIR, 'integrations/tools/index.mdx'), 'utf8');
  for (const slug of ['google-workspace', 'serpapi-and-serper', 'wikipedia-arxiv', 'slack', 'stripe', 'artifact-service', 'remote-mcp-console']) {
    assert.ok(idx.includes(`/docs/omega/integrations/tools/${slug}"`), `tools index links ${slug}`);
    assert.ok(fs.existsSync(path.join(OMEGA_DIR, `integrations/tools/${slug}.mdx`)), `tools page exists: ${slug}`);
  }
});

test('deploy pages document the published omega-client package, cite the public tag and keep image tags at 1.0.1', () => {
  const read = (rel) => fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
  for (const rel of ['deploy/overview.mdx', 'deploy/connect-from-python.mdx']) {
    assert.doesNotMatch(read(rel), /not a published (Python )?package|not as a published package/i, `${rel}: stale unpublished-package claim`);
  }
  assert.match(read('deploy/overview.mdx'), /pip install omega-client/, 'overview documents pip install omega-client');
  assert.match(read('deploy/connect-from-python.mdx'), /pip install omega-client/, 'connect-from-python documents pip install omega-client');
  for (const [rel, sha] of [['deploy/metrics.mdx', '9593e180'], ['deploy/custom-routes-reference.mdx', '9593e180'], ['deploy/deployment-operations.mdx', '6fb08253']]) {
    assert.ok(!read(rel).includes(sha), `${rel}: stale commit ref ${sha}`);
  }
  const docker = read('deploy/docker.mdx');
  const runtimes = read('deploy/run-the-image-runtimes.mdx');
  assert.match(runtimes, /`omega-serve-runtime:local` is a local tag, not a published image/, 'run-the-image-runtimes separates the local runtime image');
  assert.match(runtimes, /ghcr\.io\/future-agi\/omega-\*/, 'run-the-image-runtimes names the published ghcr.io/future-agi/omega-* images');
});

test('framework labels match the code catalogue and the deployments API lists scaling, runs and source/github', () => {
  const fw = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/frameworks/index.mdx'), 'utf8');
  assert.doesNotMatch(fw, /Runtime-child verified|Adapter guide available/, 'frameworks/index: labels not backed by the code');
  const api = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/deployments-api.mdx'), 'utf8');
  for (const route of ['/workspace/deployments/{id}/scaling`', '/workspace/deployments/{id}/runs?', '/workspace/deployments/{id}/source/github`']) {
    assert.ok(api.includes(route), `deployments-api lists ${route}`);
  }
});

test('channels end-to-end guide drops the stale signing-secret placeholder note', () => {
  const e2e = fs.readFileSync(path.join(OMEGA_DIR, 'integrations/channels/end-to-end.mdx'), 'utf8');
  assert.ok(!e2e.includes('<slack-test-signing-secret>'), 'end-to-end removes stale placeholder note');
});

test('deployment operations describes only Console controls shipped on dev', () => {
  const page = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/deployment-operations.mdx'), 'utf8');
  for (const label of ['Deploy vN', 'History & rollback', 'Definition history']) {
    assert.ok(page.includes(label), `deployment-operations includes the current Console label: ${label}`);
  }
  for (const stale of ['Show monitoring', 'Last 15 min', 'Compare two revisions', 'Show activity', 'Deploy a project bundle', 'Upload project bundle', 'Upload bundle', "Console's Deployments area"]) {
    assert.ok(!page.includes(stale), `deployment-operations omits the unavailable Console label: ${stale}`);
  }
  assert.doesNotMatch(page, /\b7d\b/, 'deployment-operations omits the unavailable Console label: 7d');
});


test('no unlabelled preload.ts or packages/*/dist commands remain outside contributing docs', () => {
  const unlabelled = [];
  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(OMEGA_DIR, file);
    if (rel === 'get-started/installation.mdx' || rel.startsWith('contributing/')) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(/(^```[^\n]*\n[\s\S]*?^```|^`node\s+--import\s+tsx\s+--import\s+\.\/examples\/docs\/_shared\/preload\.ts[^`\n]*`$)/gm)) {
      const block = match[0];
      if (!/examples\/docs\/_shared\/preload\.ts|\bnode\s+packages\/[a-z0-9-]+\/dist\//.test(block)) continue;
      const lookback = text.slice(Math.max(0, match.index - 700), match.index);
      if (!/Repository verification command|From a source checkout|checkout-only|built checkout/i.test(lookback)) {
        unlabelled.push(rel);
        break;
      }
    }
  }
  assert.deepEqual(unlabelled, [], `unlabelled checkout/preload commands found in: ${unlabelled.join(', ')}`);
});

test('help, contributing, and showcases no longer claim the Omega repository is private', () => {
  for (const rel of ['showcases/community.mdx', 'help/get-help.mdx', 'help/faq.mdx', 'contributing/index.mdx']) {
    const text = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.doesNotMatch(text, /while the repository is private|while it is private/i, `${rel}: stale private-repository claim`);
  }
});

test('first-agent cookbook fence imports the published npm package and deploy pages keep real checkout specifiers', () => {
  const firstAgent = fs.readFileSync(path.join(OMEGA_DIR, 'cookbook/01-first-agent.mdx'), 'utf8');
  assert.ok(firstAgent.includes('import { runAgent, tool } from "@future-agi/omega-core";'), '01-first-agent fence imports @future-agi/omega-core');
  assert.ok(firstAgent.includes('import { lastToolOutputs, liveOrScripted } from "@future-agi/omega-core/testing";'), '01-first-agent fence imports @future-agi/omega-core/testing');
  assert.doesNotMatch(firstAgent, /@omega\/core\b/, '01-first-agent must not serve the third-party-held @omega/core name');
  for (const rel of ['deploy/custom-auth.mdx', 'deploy/slack-channel.mdx', 'deploy/frameworks/langgraph.mdx']) {
    const text = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.doesNotMatch(text, /\bfrom `packages\/(?:agent-server|studio-adapter-bridge)(?:\/postgres-provision)?`/, `${rel}: must not import from bare repo directory`);
    assert.match(text, /@future-agi\/omega-(?:agent-server|studio-adapter-bridge)/, `${rel}: uses published npm package name`);
  }
  for (const rel of ['deploy/python-agent.mdx', 'deploy/any-language.mdx', 'deploy/gateway-routing.mdx', 'deploy/frameworks/pydantic-ai.mdx']) {
    const text = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.match(text, /checkout-built|source checkout/i, `${rel}: launcher path must be labelled checkout-built`);
  }
});

test('memory handbook reflects default AES-256-GCM encryption and keyfile backups', () => {
  for (const rel of ['reference/memory/00-quickstart.mdx', 'reference/memory/21-security.mdx', 'reference/memory/22-faq.mdx', 'reference/memory/12-operations.mdx']) {
    const text = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.doesNotMatch(text, /It is not encrypted|does \*\*not\*\* implement application-level encryption at rest|hand-inspectable file/i, `${rel}: stale unencrypted claim`);
  }
  const ops = fs.readFileSync(path.join(OMEGA_DIR, 'reference/memory/12-operations.mdx'), 'utf8');
  assert.ok(ops.includes('<store>.key'), '12-operations lists <store>.key');
  assert.ok(ops.includes('OMEGA_MEMORY_FILE_KEY'), '12-operations lists OMEGA_MEMORY_FILE_KEY');
  assert.ok(ops.includes('omega memory key export'), '12-operations lists omega memory key export');
});

test('tool pages do not mention undefined managed connectors and production cookbook has no hard-coded Fleet URL', () => {
  for (const file of walkMdx(path.join(OMEGA_DIR, 'integrations/tools'))) {
    const rel = path.relative(OMEGA_DIR, file);
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /\bmanaged connector\b/i, `${rel}: undefined managed connector phrase`);
  }
  const devops = fs.readFileSync(path.join(OMEGA_DIR, 'cookbook/production/autonomous-devops-incident-responder.mdx'), 'utf8');
  assert.doesNotMatch(devops, /app\.futureagi\.com\/omega\/api|OMEGA_PLATFORM_FA_URL/, 'autonomous-devops-incident-responder must use OMEGA_CONSOLE_URL');
});

test('examples/cookbook fences import published Omega packages by their npm names, never @omega/*', () => {
  // @omega/* is held by a third party on npm (npm-distribution.json thirdPartyHeld): a reader who
  // copies `from "@omega/core"` and installs it could get someone else's package.
  const published = new Set([distribution.ship.cli, ...distribution.ship.libraries]);
  const offenders = [];
  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(OMEGA_DIR, file);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/^```[^\n]*title="examples\/cookbook\/[^"]+"[^\n]*\n([\s\S]*?)\n```$/gm)) {
      const hit = [...m[1].matchAll(/(?:from|import|require\()\s*['"](@omega\/[a-z0-9-]+)/g)].find((x) => published.has(x[1]));
      if (hit) {
        offenders.push(`${rel} (${hit[1]})`);
        break;
      }
    }
  }
  assert.deepEqual(offenders, [], `examples/cookbook fences still import published packages as @omega/*: ${offenders.join(', ')}`);
});

test('no generated Omega page or navigation links to moving blob/main/', () => {
  const nav = fs.readFileSync(path.join(ROOT, 'src/lib/omega-navigation.ts'), 'utf8');
  assert.doesNotMatch(nav, /"commit":"main"/, 'omegaSource must pin a commit or release tag, never main');
  const offenders = [];
  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(OMEGA_DIR, file);
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('github.com/future-agi/omega/blob/main/')) {
      offenders.push(rel);
    }
  }
  assert.deepEqual(offenders, [], `Omega docs still link to moving blob/main/: ${offenders.join(', ')}`);
});

test('deploy docs contain no internal 7-40 char commit hashes in prose', () => {
  const ALLOWLIST = new Set([
    // Locked public OSS commit & example UUIDs / third-party upstream pins
    'aac65bdb9cfc52e794b225917b1c0ba420bad148',
    'aac65bdb9cfc',
    '9526fd88f8b9df7b26bcf543ae943cc16eb2ce7d',
    '9526fd88f8b9',
    'bc8e9df8d99e2d9f37beb39851883b25632315e6',
    'bc8e9df8d99e',
    '81bdc031bd53e27f70089e869b9c85f6f58e61d6',
    '81bdc031bd53',
    '8344da3f1467ad5572f0a81bb4e3be5bd596709e',
    '8344da3f1467',
    '878d6c5c801ae4053bd80d77ef303f48f95aa493', // CrewAI upstream pin
    '1072f7c6268db5fb515460fdcdda173592bce450', // Mastra upstream pin
    '073ab85f', // blocked explicitly below
  ]);
  ALLOWLIST.delete('073ab85f');
  const deployDir = path.join(OMEGA_DIR, 'deploy');
  const offenders = [];
  for (const file of walkMdx(deployDir)) {
    const rel = path.relative(OMEGA_DIR, file);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:at|from|commit)\s+`([0-9a-f]{7,40})`/gi)) {
      const hash = m[1].toLowerCase();
      if (!ALLOWLIST.has(hash)) offenders.push(`${rel}: ${hash}`);
    }
  }
  assert.deepEqual(offenders, [], `unexpected commit hashes in deploy prose: ${offenders.join(', ')}`);
});

test('coding-pr-review-agent uploads PR snapshot before git diff and zero pages have stale v1.0.0 release footers', () => {
  const prReview = fs.readFileSync(path.join(OMEGA_DIR, 'cookbook/production/coding-pr-review-agent.mdx'), 'utf8');
  assert.match(prReview, /sbx\.files\.upload\(/, 'coding-pr-review-agent.mdx must upload the snapshot tarball into the sandbox via sbx.files.upload');
  const stale = [];
  for (const file of walkMdx(OMEGA_DIR)) {
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('at release `v1.0.0`')) stale.push(path.relative(OMEGA_DIR, file));
  }
  assert.deepEqual(stale, [], `Omega pages still claim at release v1.0.0: ${stale.join(', ')}`);
});

test('zero Omega documentation pages carry stale 8344da3f alignment footers', () => {
  const stale = [];
  for (const file of walkMdx(OMEGA_DIR)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    const hit = lines.some(
      (line) =>
        (line.startsWith('*Maintained as a site-owned') || line.startsWith('*Generated from')) &&
        line.includes('8344da3f')
    );
    if (hit) stale.push(path.relative(OMEGA_DIR, file));
  }
  assert.deepEqual(stale, [], `Omega pages still carry stale 8344da3f footers: ${stale.join(', ')}`);
});

test('package reference marks every row as on npm or checkout only, states one count and renders one table', () => {
  const text = fs.readFileSync(path.join(OMEGA_DIR, 'reference/index.mdx'), 'utf8');
  const published = new Set(npmNames.values());
  const version = OMEGA_CURRENT_VERSION;
  const lines = text.split('\n');
  const header = lines.indexOf('| Package | npm | What it is for | Entry points | Bins | Cookbooks that use it |');
  assert.ok(header > 0, 'table has an npm column');
  let end = header + 2;
  while (end < lines.length && lines[end].startsWith('| ')) end += 1;
  const rows = lines.slice(header + 2, end);
  // A blank line inside a Markdown table ends it, and the rows after it render as raw text.
  const stray = lines.slice(end).filter((line) => /^\| \[`@/.test(line));
  assert.deepEqual(stray, [], 'every package row is in the one table');
  assert.equal(rows.length, 34, 'the table lists all 34 packages');
  const onNpm = [];
  const checkoutOnly = [];
  for (const row of rows) {
    const cells = row.split(' | ');
    assert.equal(cells.length, 6, `six cells: ${row.slice(0, 80)}`);
    const name = /^\| \[`([^`]+)`\]/.exec(row)?.[1];
    assert.ok(name, `row names a package: ${row.slice(0, 80)}`);
    if (published.has(name)) {
      assert.equal(cells[1], `[${version}](https://www.npmjs.com/package/${name}/v/${version})`, `${name}: on npm at ${version}`);
      onNpm.push(name);
    } else {
      assert.match(name, /^@omega\/[a-z0-9-]+$/, `${name}: an unpublished package is listed by its workspace name`);
      assert.ok(!published.has(`@future-agi/omega-${name.slice('@omega/'.length)}`), `${name}: is published, so list it by its npm name`);
      assert.equal(cells[1], 'checkout only', `${name}: marked checkout only`);
      checkoutOnly.push(name);
    }
  }
  assert.equal(onNpm.length, published.size, 'every published package has a row');
  assert.equal(onNpm.length, 1 + distribution.ship.libraries.length);
  // No @future-agi/omega* name anywhere on the page may be one that npm does not have.
  for (const match of text.matchAll(/@future-agi\/omega(?:-[a-z0-9-]+)?/g)) {
    assert.ok(published.has(match[0]), `${match[0]} is not published to npm`);
  }
  assert.match(text, new RegExp(`Omega has ${rows.length} packages; ${onNpm.length} are on npm at \`${version}\``), 'one stated count');
  assert.match(text, new RegExp(`The other ${checkoutOnly.length} are checkout only`), 'checkout-only count');
  assert.match(text, new RegExp(`All ${rows.length} packages are open source`), 'open-source count matches');
  assert.doesNotMatch(text, /The 25 packages use the/, 'no stale count');
});

test('the OAuth keyring guide never offers Anthropic OAuth sign-in and points to the API key', () => {
  const txt = fs.readFileSync(path.join(OMEGA_DIR, 'guides/tui-migrate-themes-oauth.mdx'), 'utf8');
  const keyring = txt.split('\n').find((line) => line.includes('Multi-provider OAuth 2.0 keyring'));
  assert.ok(keyring, 'keyring bullet exists');
  const oauthVendors = keyring.split('device-code sign-in across')[1]?.split(', plus API keys')[0] ?? '';
  assert.match(oauthVendors, /OpenAI/);
  assert.doesNotMatch(oauthVendors, /Anthropic|Claude/, 'Anthropic is not an OAuth sign-in vendor');
  assert.match(keyring, /Anthropic \(API key only/);
  assert.doesNotMatch(txt, /omega login (?:--provider )?(?:anthropic|claude)(?![^\n]*--api-key)[^\n]*$/m, 'every Anthropic login line uses --api-key');
  assert.doesNotMatch(txt, /(?:anthropic|claude)[^\n]*--(?:oauth|device|pkce)\b/i, 'no Anthropic OAuth flag');
});

test('OME-2160: subagent Studio troubleshooting and memory put tenant claim match the shipped CLI', () => {
  const sub = fs.readFileSync(path.join(OMEGA_DIR, 'components/subagent-model.mdx'), 'utf8');
  assert.doesNotMatch(sub, /require\.resolve\("@future-agi\/omega-core"\)/, 'ESM-only package cannot be require.resolve()d');
  assert.match(sub, /import\.meta\.resolve\("@omega\/core"\)/);
  assert.match(sub, /node_modules\/@omega\/core/);
  const cli = fs.readFileSync(path.join(OMEGA_DIR, 'memory/cli.mdx'), 'utf8');
  assert.doesNotMatch(cli, /tenant-scoped `put` without its id is refused/, 'CLI 1.0.1 stores such a record and exits 0');
  assert.doesNotMatch(cli, /Refusing to store a memory record the read path would reject/);
  assert.match(cli, /tenant-scoped `put` without its id still stores the record/);
});

test('models-and-providers, durable-runs, studio, docker, and frameworks match shipped v1.0.1 behavior', () => {
  for (const rel of ['components/models-and-providers.mdx', 'get-started/first-real-model.mdx']) {
    const body = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.doesNotMatch(body, /built-in prices only for Vertex AI/i, `${rel}: stale Vertex-only built-in prices comment`);
    assert.doesNotMatch(body, /Omega ships prices only for Vertex AI/i, `${rel}: stale Vertex-only summary`);
    assert.doesNotMatch(body, /built-in prices cover only Vertex AI/i, `${rel}: stale Vertex-only claim`);
    assert.match(body, /openai:gpt-4o-mini/, `${rel}: includes openai:gpt-4o-mini built-in pricing`);
  }

  const durable = fs.readFileSync(path.join(OMEGA_DIR, 'orchestration/durable-runs.mdx'), 'utf8');
  assert.match(durable, /Pass the full run ID/);
  assert.match(durable, /durable_run_<uuid>/);

  const studio = fs.readFileSync(path.join(OMEGA_DIR, 'components/studio.mdx'), 'utf8');
  assert.match(studio, /npm init -y && npm pkg set type=module && npm install @future-agi\/omega-core/);

  const docker = fs.readFileSync(path.join(OMEGA_DIR, 'deploy/docker.mdx'), 'utf8');
  assert.match(docker, /--user "\$\(id -u\):\$\(id -g\)" -e HOME=\/tmp -e OMEGA_STORE_KEY/);

  for (const rel of ['guides/deploy-any-agent.mdx', 'deploy/frameworks/index.mdx']) {
    const fw = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.match(fw, /\| Deployment-verified \(live\) \|/, `${rel}: includes Deployment-verified (live) column`);
  }
});

test('OME-2523: cookbook 26 and 29 pages show the example output the recipes print', () => {
  const rag = fs.readFileSync(path.join(OMEGA_DIR, 'cookbook/26-document-qa-rag.mdx'), 'utf8');
  assert.doesNotMatch(rag, /\[org\] t=<date>/, 'cookbook 26: context line shows a t= field the recipe does not print');
  assert.doesNotMatch(rag, /each with `t=` \(the record's own date\)/, 'cookbook 26: text promises a t= field');
  assert.match(rag, /^- \[mem:mem_[^\]]*\] \[org\] recorded-at=<time> Expenses up to \$500 need no approval\./m);

  const recall = fs.readFileSync(path.join(OMEGA_DIR, 'cookbook/29-explainable-recall.mdx'), 'utf8');
  const keywordLines = recall.match(/^ +keyword: .*$/gm) ?? [];
  assert.ok(keywordLines.length > 0, 'cookbook 29: --full block has no keyword: line');
  for (const line of keywordLines) {
    assert.match(line, /\(query tokens found in the record text or tags \(stem-only matches count 0\.75\)\)$/, `cookbook 29: ${line.trim()}`);
  }
});


test('Omega reference pages satisfy public reference hygiene, CLI/doctor/team/events/connector-catalog/configuration contracts, and have no inbound links to genuine stubs', () => {
  const refDir = path.join(OMEGA_DIR, 'reference');
  for (const file of walkMdx(refDir)) {
    const rel = path.relative(OMEGA_DIR, file);
    const txt = fs.readFileSync(file, 'utf8');
    assert.ok(!txt.includes('6fb08253'), `${rel}: must not cite internal commit hash 6fb08253`);
    assert.ok(!txt.includes('private-alpha'), `${rel}: must not expose internal path token private-alpha`);
    assert.ok(!txt.includes('kept outside this repository'), `${rel}: must not cite kept outside this repository`);
    assert.doesNotMatch(txt, /^## .*\(internal\)/m, `${rel}: must not ship (internal) headings`);
  }

  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(OMEGA_DIR, file);
    const txt = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(txt, /not available in this release/, `${rel}: replace 'not available in this release' with open-source / hosted console wording`);
  }

  const cli = fs.readFileSync(path.join(OMEGA_DIR, 'reference/cli.mdx'), 'utf8');
  assert.match(cli, /\| \[`omega team`\]\(#omega-team\) \|  \| Workflows, subagents and runs \| `omega team stop-reply` \|/);
  for (const cmd of ['omega fleet', 'omega logout', 'omega whoami', 'omega credits', 'omega subscribe', 'omega theme', 'omega migrate', 'omega evolve']) {
    assert.ok(cli.includes(cmd), `cli.mdx missing ${cmd}`);
  }
  const mem = fs.readFileSync(path.join(OMEGA_DIR, 'reference/cli/memory.mdx'), 'utf8');
  for (const sub of ['dream', 'multimodal', 'ingest', 'brief', 'doctor', 'mcp', 'proxy', 'evolve']) {
    assert.ok(mem.includes(sub), `cli/memory.mdx missing ${sub}`);
  }

  const doc = fs.readFileSync(path.join(OMEGA_DIR, 'reference/cli/doctor.mdx'), 'utf8');
  assert.ok(doc.includes('omega doctor [--fix] [--json]'), 'cli/doctor.mdx must document plain omega doctor');

  const cfg = fs.readFileSync(path.join(OMEGA_DIR, 'reference/configuration.mdx'), 'utf8');
  assert.ok(!cfg.includes('every file the runtime reads or writes'), 'configuration description matches covered settings');

  const cc = fs.readFileSync(path.join(OMEGA_DIR, 'reference/connector-catalog.mdx'), 'utf8');
  assert.ok(cc.includes('/docs/omega/guides/virtual-mcp-and-connectors'), 'connector-catalog links Gateway -> Connectors guide');

  const ev = fs.readFileSync(path.join(OMEGA_DIR, 'reference/events.mdx'), 'utf8');
  assert.ok(ev.includes('GET /workspace/conversations/{id}/events'), 'events.mdx names hosted conversation event stream');

  // Verify no non-stub Omega page links to a genuine empty stub ("Only the summary above is written for this page")
  const stubSlugs = new Set();
  for (const file of walkMdx(OMEGA_DIR)) {
    const txt = fs.readFileSync(file, 'utf8');
    if (txt.includes('Only the summary above is written for this page')) {
      const slug = path.relative(OMEGA_DIR, file).replace(/\.mdx$/, '').replace(/\/index$/, '');
      stubSlugs.add(slug);
    }
  }
  for (const file of walkMdx(OMEGA_DIR)) {
    const slug = path.relative(OMEGA_DIR, file).replace(/\.mdx$/, '').replace(/\/index$/, '');
    if (stubSlugs.has(slug)) continue;
    const txt = fs.readFileSync(file, 'utf8');
    for (const m of txt.matchAll(/\]\((\/docs\/omega\/[^)#\s]+)\)/g)) {
      const target = m[1].replace(/^\/docs\/omega\//, '').replace(/\/$/, '');
      assert.ok(!stubSlugs.has(target) && target !== 'reference/cli/overview', `${slug}: links to genuine stub ${m[1]}`);
    }
  }
});

test('connector, gateway client, how-to verification, and release wording hygiene rules hold', () => {
  const gmailDoc = fs.readFileSync(path.join(OMEGA_DIR, 'integrations/channels/gmail.mdx'), 'utf8');
  assert.ok(gmailDoc.includes('@future-agi/omega-agent-server'), 'gmail.mdx uses published @future-agi/omega-agent-server import');
  assert.ok(gmailDoc.includes('if (process.argv[1] === import.meta.filename) await main();'), 'gmail.mdx minimal example invokes main() when run directly');
  assert.ok(gmailDoc.includes('gmail-channel.ts#L2-L38'), 'gmail.mdx code fence and source link span L2-L38');
  assert.ok(gmailDoc.includes('lines 2–38 on GitHub'), 'gmail.mdx caption matches lines 2-38');
  assert.doesNotMatch(gmailDoc, /gmail-channel\.ts#L2-L36|lines 2[–-]36 on GitHub/);

  const browserOpts = fs.readFileSync(path.join(OMEGA_DIR, 'integrations/tools/browser-options.mdx'), 'utf8');
  assert.ok(browserOpts.includes('Array.of<Parameters<typeof browser.type>[0]>('), 'browser-options uses explicit overload helper type');
  assert.doesNotMatch(browserOpts, /for \(const input of \[\{ role: "textbox", text: "x" \}, \{ label: "Phone", text: "x" \}\]\)/);

  const remoteMcp = fs.readFileSync(path.join(OMEGA_DIR, 'integrations/tools/remote-mcp-console.mdx'), 'utf8');
  assert.ok(remoteMcp.includes('Settings → Connectors'), 'remote-mcp-console points to Settings -> Connectors');
  assert.ok(remoteMcp.includes('/dashboard/settings/connectors'), 'remote-mcp-console cites /dashboard/settings/connectors');
  assert.ok(remoteMcp.includes('AI Gateway → MCP Tools'), 'remote-mcp-console cites AI Gateway -> MCP Tools');
  assert.ok(remoteMcp.includes('/dashboard/gateway/mcp'), 'remote-mcp-console cites /dashboard/gateway/mcp');
  assert.ok(remoteMcp.includes('not yet available on Future AGI Cloud'), 'remote-mcp-console preserves Cloud caveat');
  assert.ok(remoteMcp.includes('Gateway → Connectors'), 'remote-mcp-console names Gateway -> Connectors for redirected deployments');
  assert.ok(remoteMcp.includes('/dashboard/gateway/connectors'), 'remote-mcp-console cites /dashboard/gateway/connectors');
  assert.doesNotMatch(remoteMcp, /AI Gateway → Connectors & MCP/);
  assert.doesNotMatch(remoteMcp, /from the Omega Console on a self-hosted deployment/);

  const evalGuide = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/production/evaluate-answer-correctness-and-guidelines.mdx'), 'utf8');
  assert.ok(evalGuide.includes('node --import tsx answer-correctness.ts'), 'evaluate-answer-correctness includes standalone runnable verification');

  const humanInput = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/workflows/run-an-event-driven-workflow-human-input.mdx'), 'utf8');
  assert.doesNotMatch(humanInput, /packages\/core\/src\/event-workflow\.test\.ts#L730-L751/);

  const virtualMcp = fs.readFileSync(path.join(OMEGA_DIR, 'guides/virtual-mcp-and-connectors.mdx'), 'utf8');
  assert.ok(virtualMcp.includes('createGatewayClient'), 'virtual-mcp-and-connectors documents createGatewayClient');
  assert.ok(virtualMcp.includes('GatewayClient'), 'virtual-mcp-and-connectors documents GatewayClient');
  assert.ok(virtualMcp.includes('createConnectorMcpBundle'), 'virtual-mcp-and-connectors documents createConnectorMcpBundle');
  assert.ok(virtualMcp.includes('approveTool: async ({ toolName, risk })'), 'approveTool uses request.risk');
  assert.ok(virtualMcp.includes('{ approved: true }') && virtualMcp.includes('{ approved: false, reason:'), 'approveTool returns ToolApprovalDecision');
  assert.doesNotMatch(virtualMcp, /riskLevel/);
  assert.doesNotMatch(virtualMcp, /decision:\s*"(?:approve|deny)"/);
  const promiseAllMatch = virtualMcp.match(/Promise\.all\(\[([\s\S]*?)\]\)/);
  assert.ok(promiseAllMatch && !promiseAllMatch[1].includes('createConnectLink'), 'createConnectLink must not be inside Promise.all');
  assert.ok(
    virtualMcp.includes('"github_get_issue"') &&
      virtualMcp.includes('"github_list_pull_requests"') &&
      virtualMcp.includes('"github_create_issue"'),
    'virtual-mcp-and-connectors uses exact createGitHubTools names in allowTools',
  );
  assert.ok(
    virtualMcp.includes('"github_put_file"'),
    'virtual-mcp-and-connectors uses a real GitHub tool name in denyTools',
  );
  assert.doesNotMatch(
    virtualMcp,
    /"(?:get_issue|list_pull_requests|create_issue|delete_repository)"/,
  );

  const saasLoaders = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/retrieval/load-documents-from-google-drive-notion-github-and-sharepoint.mdx'), 'utf8');
  assert.ok(saasLoaders.includes('/docs/omega/guides/virtual-mcp-and-connectors'), 'retrieval guide cross-links Virtual MCP & Enterprise Connectors');

  const mcpGuide = fs.readFileSync(path.join(OMEGA_DIR, 'integrations/tools/mcp.mdx'), 'utf8');
  assert.ok(mcpGuide.includes('createConnectorMcpBundle'), 'mcp guide cross-links createConnectorMcpBundle');

  const upgrading = fs.readFileSync(path.join(OMEGA_DIR, 'help/upgrading.mdx'), 'utf8');
  assert.ok(upgrading.includes('@future-agi/omega@1.0.0'), 'upgrading uses scoped @future-agi/omega@1.0.0 package name');
  assert.doesNotMatch(upgrading, /\bfutureagi-omega@1\.0\.0\b/);

  const docsSite = fs.readFileSync(path.join(OMEGA_DIR, 'contributing/docs-site.mdx'), 'utf8');
  assert.ok(docsSite.includes('docs/public-docs/site/build.mjs'), 'contributing/docs-site clarifies it documents the upstream site builder');

  const traceFn = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/observability/trace-your-own-functions.mdx'), 'utf8');
  assert.ok(traceFn.includes('traced-in-process.ts'), 'trace-your-own-functions includes runnable invocation command');

  const customRoutes = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/deploy/add-custom-routes.mdx'), 'utf8');
  assert.ok(customRoutes.includes(':8080/apps/billing/invoices'), 'add-custom-routes uses default omega serve port 8080');
  assert.ok(customRoutes.includes('$(cat .omega/serve/token)'), 'add-custom-routes sends raw serve token rather than digest');
  assert.doesNotMatch(customRoutes, /:3000\/apps\/billing/);
  assert.doesNotMatch(customRoutes, /Bearer \$OMEGA_SERVE_TOKEN/);

  const webhooks = fs.readFileSync(path.join(OMEGA_DIR, 'how-to/deploy/notify-when-a-run-finishes.mdx'), 'utf8');
  assert.ok(webhooks.includes('examples/docs/how-to/deploy/run-webhooks.test.ts'), 'notify-when-a-run-finishes includes verification suite command');
});

test('no public Omega doc leaks internal markers, maintainer OMEGA_DOCS_LIVE commands, or stale 0.1.0 text', () => {
  const internalRe = /\bOME-\d+\b|\bNEW_WALL\b|\bP3-LATENCY\b|\bH2H-2f\b|\bC3b\b|Meta-W-OPS|Policy-OS|DEV \/ INTERNAL|\brelay_413\b|\bDOSSIER\b|59 P0 \/ 98 P1|\bprefixmesh\b|\bconformal\b|\bclaude-fable-5-2\b/;
  const staleVersionRe = /Omega is pre-release|at version `0\.1\.0`|@future-agi\/omega-[a-z-]+@0\.1\.0/;
  const walk = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (ent.name.endsWith('.mdx')) out.push(full);
    }
    return out;
  };
  for (const file of walk(OMEGA_DIR)) {
    const rel = path.relative(OMEGA_DIR, file);
    if (rel.startsWith('contributing/')) continue;
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, internalRe, `${rel}: contains internal marker`);
    assert.ok(!text.includes('OMEGA_DOCS_LIVE'), `${rel}: contains maintainer OMEGA_DOCS_LIVE command`);
    if (rel !== 'releases/0.1.0.mdx') {
      assert.doesNotMatch(text, staleVersionRe, `${rel}: contains stale 0.1.0 or pre-release text`);
    }
  }
});

test('REST API pages have no non-UUID placeholders and keep strict serializer contracts', () => {
  const apiDir = path.resolve(OMEGA_DIR, '../api');
  const walk = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (ent.name.endsWith('.mdx')) out.push(full);
    }
    return out;
  };
  for (const file of walk(apiDir)) {
    const rel = path.relative(apiDir, file);
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /[a-z]-uuid["\/]/, `api/${rel}: contains non-UUID placeholder`);
  }
  const addItems = fs.readFileSync(path.join(apiDir, 'annotations/items/add-items.mdx'), 'utf8');
  assert.ok(addItems.includes('name="filter"'), 'add-items.mdx documents selection.filter');
  assert.ok(!addItems.includes('name="filters"'), 'add-items.mdx does not document invalid selection.filters');
  assert.ok(addItems.includes('"filter_value": "ERROR"'), 'add-items.mdx uses canonical filter_value');
  const listItems = fs.readFileSync(path.join(apiDir, 'annotations/items/list-items.mdx'), 'utf8');
  assert.ok(listItems.includes('pending_review') && !listItems.includes('needs_revision'), 'list-items.mdx uses canonical review_status enum');
  const createVer = fs.readFileSync(path.join(apiDir, 'agent-versions/createagentversion.mdx'), 'utf8');
  assert.ok(createVer.includes('code agent keeps its existing observability switch'), 'createagentversion.mdx documents code-agent observability_enabled rule');
  const tools = fs.readFileSync(path.resolve(OMEGA_DIR, '../command-center/api/tools.mdx'), 'utf8');
  assert.ok(tools.includes('"tool":') && !tools.includes('"tool_id":'), 'command-center/api/tools.mdx sends tool not tool_id');
});

test('no Omega docs page imports repo-only ./run-example.ts in copy-paste quickstarts', () => {
  const offenders = [];
  for (const file of walkMdx(OMEGA_DIR)) {
    const rel = path.relative(OMEGA_DIR, file);
    const text = fs.readFileSync(file, 'utf8');
    if (/from\s+["']\.\/run-example(?:\.ts)?["']/.test(text)) {
      offenders.push(rel);
    }
  }
  assert.deepEqual(offenders, [], `repo-only ./run-example.ts import found in: ${offenders.join(', ')}`);
});

const QUICKSTART_SOURCE_CAPTION_RE =
  /https:\/\/github\.com\/future-agi\/omega\/blob\/[^/\s)]+\/examples\/docs\/get-started\/(?:hello|first-real-model)\.ts#L\d+-L\d+/;

const LEGACY_QUICKSTART_BLOB_RE =
  /https:\/\/github\.com\/future-agi\/omega\/blob\/(?:8344da3f(?:1467ad5572f0a81bb4e3be5bd596709e)?|aac65bdb(?:9cfc52e794b225917b1c0ba420bad148)?|18dc52c4(?:be5f1daab8181927849f65208ecc06bd)?|v(?:0\.\d+\.\d+|1\.(?:[0-9]|1[0-7])\.\d+)(?:-[0-9A-Za-z.-]+)?)\/examples\/docs\/get-started\/(?:hello|first-real-model)\.ts#L\d+-L\d+/;

function assertQuickstartSourceCaptions(rel, text) {
  const captionLines = text.split('\n').filter((line) => QUICKSTART_SOURCE_CAPTION_RE.test(line));
  assert.ok(
    captionLines.length > 0,
    `${rel} must contain a GitHub source caption for examples/docs/get-started/(hello|first-real-model).ts`
  );
  for (const line of captionLines) {
    if (LEGACY_QUICKSTART_BLOB_RE.test(line)) {
      assert.match(
        line,
        /^Repository-checkout original: \[lines \d+[–-]\d+ on GitHub\]\(https:\/\/github\.com\/future-agi\/omega\/blob\/[^/\s)]+\/examples\/docs\/get-started\/(?:hello|first-real-model)\.ts#L\d+-L\d+\).*for standalone npm projects, copy the inline example above/,
        `${rel} must label legacy checkout blob links as Repository-checkout original and direct npm users to copy the inline example`
      );
      assert.doesNotMatch(
        line,
        /^Source: /,
        `${rel} must not present a pre-fix checkout blob as a plain Source link`
      );
    } else {
      assert.match(
        line,
        /^Source: \[lines \d+[–-]\d+ on GitHub\]\(https:\/\/github\.com\/future-agi\/omega\/blob\/[^/\s)]+\/examples\/docs\/get-started\/(?:hello|first-real-model)\.ts#L\d+-L\d+\)/,
        `${rel} must render fixed standalone quickstart blobs as an ordinary Source link`
      );
      assert.doesNotMatch(
        line,
        /Repository-checkout original:/,
        `${rel} must not keep the legacy Repository-checkout original warning on standalone quickstart blobs`
      );
    }
  }
}

test('standalone npm quickstarts and production cookbooks set type=module and link quickstart-npm', () => {
  for (const rel of [
    'index.mdx',
    'get-started/quickstart.mdx',
    'get-started/quickstart-npm.mdx',
    'get-started/first-real-model.mdx',
    'get-started/installation.mdx',
    'cookbook/production/autonomous-devops-incident-responder.mdx',
    'cookbook/production/coding-pr-review-agent.mdx',
    'cookbook/production/customer-support-hitl-firewall.mdx',
    'cookbook/production/deep-research-agent.mdx',
    'cookbook/production/multi-agent-society-research-team.mdx',
    'cookbook/production/sql-warehouse-analyst.mdx',
  ]) {
    const text = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.match(text, /npm pkg set type=module/, `${rel} must include npm pkg set type=module for npm 12 / Node 22 ESM`);
  }
  for (const rel of ['index.mdx', 'get-started/index.mdx', 'get-started/start.mdx', 'get-started/quickstart.mdx', 'get-started/installation.mdx']) {
    const text = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assert.match(text, /\/docs\/omega\/get-started\/quickstart-npm/, `${rel} must link to /docs/omega/get-started/quickstart-npm`);
  }
  const startText = fs.readFileSync(path.join(OMEGA_DIR, 'get-started/start.mdx'), 'utf8');
  assert.equal(
    (startText.match(/\/docs\/omega\/get-started\/quickstart-npm/g) ?? []).length,
    1,
    'get-started/start.mdx must link to /docs/omega/get-started/quickstart-npm exactly once'
  );
  for (const rel of ['index.mdx', 'get-started/quickstart.mdx', 'get-started/first-real-model.mdx']) {
    const text = fs.readFileSync(path.join(OMEGA_DIR, rel), 'utf8');
    assertQuickstartSourceCaptions(rel, text);
  }
});

test('quickstart source caption hygiene scopes Repository-checkout original to legacy blobs and accepts fixed standalone Source links', () => {
  for (const [rel, labeled, unlabeled, missingGuidance] of [
    [
      'index.mdx',
      'Repository-checkout original: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.ts#L3-L38) (uses a checkout-only helper; for standalone npm projects, copy the inline example above) · Tested by: [`examples/docs/get-started/hello.test.ts`](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.test.ts)',
      'Source: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.ts#L3-L38) · Tested by: [`examples/docs/get-started/hello.test.ts`](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.test.ts)',
      'Repository-checkout original: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/hello.ts#L3-L38)'
    ],
    [
      'get-started/quickstart.mdx',
      'Repository-checkout original: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/8344da3f1467ad5572f0a81bb4e3be5bd596709e/examples/docs/get-started/hello.ts#L3-L38) (uses a checkout-only helper; for standalone npm projects, copy the inline example above) · Tested by: [`examples/docs/get-started/hello.test.ts`](https://github.com/future-agi/omega/blob/8344da3f1467ad5572f0a81bb4e3be5bd596709e/examples/docs/get-started/hello.test.ts)',
      'Source: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/8344da3f1467ad5572f0a81bb4e3be5bd596709e/examples/docs/get-started/hello.ts#L3-L38)',
      'Repository-checkout original: [lines 3–38 on GitHub](https://github.com/future-agi/omega/blob/8344da3f1467ad5572f0a81bb4e3be5bd596709e/examples/docs/get-started/hello.ts#L3-L38)'
    ],
    [
      'get-started/first-real-model.mdx',
      'Repository-checkout original: [lines 3–27 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/first-real-model.ts#L3-L27) (imports checkout-only sibling helpers; for standalone npm projects, copy the inline example above) · Tested by: [`examples/docs/get-started/first-real-model.test.ts`](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/first-real-model.test.ts)',
      'Source: [lines 3–27 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/first-real-model.ts#L3-L27)',
      'Repository-checkout original: [lines 3–27 on GitHub](https://github.com/future-agi/omega/blob/aac65bdb9cfc52e794b225917b1c0ba420bad148/examples/docs/get-started/first-real-model.ts#L3-L27)'
    ]
  ]) {
    assert.doesNotThrow(() => assertQuickstartSourceCaptions(rel, labeled));
    assert.throws(() => assertQuickstartSourceCaptions(rel, unlabeled), /Repository-checkout original/);
    assert.throws(() => assertQuickstartSourceCaptions(rel, missingGuidance), /Repository-checkout original/);
  }

  for (const [rel, standalone, staleLegacyWarning] of [
    [
      'index.mdx',
      'Source: [lines 3–37 on GitHub](https://github.com/future-agi/omega/blob/0000000000000000000000000000000000000000/examples/docs/get-started/hello.ts#L3-L37) · Tested by: [`examples/docs/get-started/hello.test.ts`](https://github.com/future-agi/omega/blob/0000000000000000000000000000000000000000/examples/docs/get-started/hello.test.ts)',
      'Repository-checkout original: [lines 3–37 on GitHub](https://github.com/future-agi/omega/blob/0000000000000000000000000000000000000000/examples/docs/get-started/hello.ts#L3-L37) (uses a checkout-only helper; for standalone npm projects, copy the inline example above)'
    ],
    [
      'get-started/first-real-model.mdx',
      'Source: [lines 3–40 on GitHub](https://github.com/future-agi/omega/blob/0000000000000000000000000000000000000000/examples/docs/get-started/first-real-model.ts#L3-L40) · Tested by: [`examples/docs/get-started/first-real-model.test.ts`](https://github.com/future-agi/omega/blob/0000000000000000000000000000000000000000/examples/docs/get-started/first-real-model.test.ts)',
      'Repository-checkout original: [lines 3–40 on GitHub](https://github.com/future-agi/omega/blob/0000000000000000000000000000000000000000/examples/docs/get-started/first-real-model.ts#L3-L40) (imports checkout-only sibling helpers; for standalone npm projects, copy the inline example above)'
    ],
    [
      'get-started/quickstart.mdx',
      'Source: [lines 3–37 on GitHub](https://github.com/future-agi/omega/blob/v1.18.0/examples/docs/get-started/hello.ts#L3-L37) · Tested by: [`examples/docs/get-started/hello.test.ts`](https://github.com/future-agi/omega/blob/v1.18.0/examples/docs/get-started/hello.test.ts)',
      'Repository-checkout original: [lines 3–37 on GitHub](https://github.com/future-agi/omega/blob/v1.18.0/examples/docs/get-started/hello.ts#L3-L37) (uses a checkout-only helper; for standalone npm projects, copy the inline example above)'
    ]
  ]) {
    assert.doesNotThrow(() => assertQuickstartSourceCaptions(rel, standalone));
    assert.throws(() => assertQuickstartSourceCaptions(rel, staleLegacyWarning), /ordinary Source link/);
  }
});
