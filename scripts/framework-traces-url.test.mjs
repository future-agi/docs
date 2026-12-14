import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function extractFences(mdx) {
  const fences = [];
  const re = /```([a-zA-Z0-9_-]*)([^\n]*)\n([\s\S]*?)\n```/g;
  let m;
  while ((m = re.exec(mdx)) !== null) {
    fences.push({ lang: m[1].toLowerCase(), meta: m[2].trim(), body: m[3] });
  }
  return fences;
}

function assertTracesUrlPrecedence(code, label) {
  const tracesIdx = code.indexOf('FI_TRACES_URL');
  const baseIdx = code.indexOf('FI_BASE_URL');
  assert.ok(tracesIdx !== -1, `${label}: exporter code must read FI_TRACES_URL`);
  if (baseIdx !== -1) {
    assert.ok(
      tracesIdx < baseIdx,
      `${label}: exporter code must check FI_TRACES_URL before FI_BASE_URL (found at ${tracesIdx} vs ${baseIdx})`,
    );
  }
}

function resolveSpringPlaceholder(template, env) {
  // Resolves nested Spring Boot placeholders like ${FI_TRACES_URL:${FI_BASE_URL:https://api.futureagi.com}}/tracer/v1/traces
  let out = template;
  for (let i = 0; i < 8 && out.includes('${'); i++) {
    out = out.replace(/\$\{([A-Z0-9_]+)(?::([^{}]*))?\}/g, (_, key, def) => {
      const val = env[key];
      if (val !== undefined && val !== '') return val;
      if (def !== undefined) return def;
      throw new Error(`Unresolved placeholder: ${key}`);
    });
  }
  return out;
}

function resolvePythonHelperEndpoint(relPath, env) {
  // Extracts the exact base_url resolution expression from the companion Python helper and evaluates it in Python
  const src = read(relPath);
  const match = src.match(/base_url\s*=\s*\([\s\S]*?\)\.rstrip\("\/"\)/);
  assert.ok(match, `${relPath}: could not locate base_url resolution expression`);
  const script = [
    'import os, json',
    'base_url = None',
    match[0],
    'print(f"{base_url}/tracer/v1/traces")',
  ].join('\n');
  return execFileSync('python3', ['-c', script], {
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
  }).trim();
}

function resolveJsHelperEndpoint(relPath, env) {
  const src = read(relPath);
  const match = src.match(/const\s+(?:baseUrl|tracesOrigin)\s*=\s*([\s\S]*?\.replace\(\/\\\/\+\$\/,\s*""\));/);
  assert.ok(match, `${relPath}: could not locate baseUrl resolution expression`);
  const script = `const base = ${match[1]}; console.log(base + '/tracer/v1/traces');`;
  return execFileSync(process.execPath, ['-e', script], {
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
  }).trim();
}

function resolveKotlinConfigEndpoint(relPath, env) {
  const src = read(relPath);
  const fnMatch = src.match(/fun fromEnv\([\s\S]*?\n\s*\)/);
  assert.ok(fnMatch, `${relPath}: could not locate Config.fromEnv`);
  const body = fnMatch[0];
  assertTracesUrlPrecedence(body, `${relPath} Config.fromEnv`);
  const defaultMatch = src.match(/const val DEFAULT_BASE_URL = "([^"]+)"/);
  assert.ok(defaultMatch, `${relPath}: missing DEFAULT_BASE_URL`);
  const order = [...body.matchAll(/env\("(FI_(?:TRACES|BASE)_URL)"\)/g)].map((m) => m[1]);
  assert.deepEqual(order, ['FI_TRACES_URL', 'FI_BASE_URL'], `${relPath}: Config.fromEnv must check FI_TRACES_URL then FI_BASE_URL`);
  const chosen = order.map((k) => env[k]?.trim()).find(Boolean) || defaultMatch[1];
  return `${chosen.replace(/\/+$/, '')}/tracer/v1/traces`;
}

test('Env-block vs exporter mismatch lint: every framework page mentioning FI_TRACES_URL honors it in its exporter or >=1.5.0 traceAI pin', () => {
  const dir = path.join(ROOT, 'src/pages/docs/integrations/frameworks');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mdx')).sort();
  let checked = 0;

  for (const file of files) {
    const rel = `src/pages/docs/integrations/frameworks/${file}`;
    const mdx = read(rel);
    const fences = extractFences(mdx);
    const envFences = fences.filter((f) => ['bash', 'sh', 'shell'].includes(f.lang) && f.body.includes('FI_TRACES_URL'));
    if (!envFences.length) continue;
    checked++;

    // Pages that delegate to traceAI register() must pin fi-instrumentation-otel>=1.5.0 (Python) or @traceai/fi-core>=1.4.0 (JS/TS)
    const usesTraceAiPy = fences.some((f) => f.lang === 'python' && /from\s+fi_instrumentation\s+import[^\n]*\bregister\b/.test(f.body));
    const usesTraceAiJs = fences.some((f) => ['js', 'ts', 'mjs', 'javascript', 'typescript'].includes(f.lang) && /from\s+["']@traceai\/fi-core["']/.test(f.body));
    const usesTraceAiRegister = usesTraceAiPy || usesTraceAiJs;
    const exporterFences = fences.filter((f) =>
      !['bash', 'sh', 'shell', 'text', ''].includes(f.lang)
      && (f.body.includes('/tracer/v1/traces') || f.body.includes('FI_BASE_URL') || f.body.includes('FI_TRACES_URL')),
    );

    if (usesTraceAiPy && exporterFences.length === 0) {
      const pipFence = fences.find((f) => ['bash', 'sh', 'shell'].includes(f.lang) && f.body.includes('fi-instrumentation-otel'));
      assert.ok(pipFence, `${rel}: traceAI recipe must pin fi-instrumentation-otel`);
      const m = pipFence.body.match(/fi-instrumentation-otel>=([0-9]+)\.([0-9]+)\.([0-9]+)/);
      assert.ok(m, `${rel}: traceAI recipe must specify fi-instrumentation-otel>=1.5.0`);
      const [maj, min] = [Number(m[1]), Number(m[2])];
      assert.ok(maj > 1 || (maj === 1 && min >= 5), `${rel}: fi-instrumentation-otel floor ${m[0]} predates FI_TRACES_URL (1.5.0)`);
    } else if (usesTraceAiJs) {
      assert.match(mdx, /@traceai\/fi-core[@"]?\s*(?:1\.[4-9]|[2-9]\.)/, `${rel}: @traceai/fi-core must be >=1.4.0 for FI_TRACES_URL`);
    } else if (exporterFences.length > 0) {
      const combinedExporter = exporterFences.map((f) => f.body).join('\n');
      assertTracesUrlPrecedence(combinedExporter, rel);
    }
  }
  assert.ok(checked >= 6, `expected at least 6 framework pages with FI_TRACES_URL env blocks, found ${checked}`);
});

test('Companion examples resolve 3 cases (FI_TRACES_URL+FI_BASE_URL, FI_BASE_URL only, neither) directly from source', () => {
  const A = 'http://127.0.0.1:19431';
  const B = 'http://127.0.0.1:19432';
  const CLOUD = 'https://api.futureagi.com/tracer/v1/traces';

  const resolvers = [
    ['graphite', (env) => resolvePythonHelperEndpoint('examples/frameworks/graphite/futureagi_grafi.py', env)],
    ['mirascope', (env) => resolvePythonHelperEndpoint('examples/frameworks/mirascope/futureagi_tracing.py', env)],
    ['apollo-graphql', (env) => resolveJsHelperEndpoint('examples/frameworks/apollo-graphql/instrumentation.mjs', env)],
    ['koog', (env) => resolveKotlinConfigEndpoint('examples/frameworks/koog/src/main/kotlin/ai/futureagi/examples/koog/FutureAgiTelemetry.kt', env)],
    ['embabel', (env) => {
      const yml = read('examples/frameworks/embabel/src/main/resources/application.yml');
      const m = yml.match(/endpoint:\s*([^\n#]+)/);
      assert.ok(m, 'embabel application.yml must set OTLP endpoint');
      return resolveSpringPlaceholder(m[1].trim(), env);
    }],
  ];

  for (const [name, resolve] of resolvers) {
    const aInput = name === 'embabel' ? A : `${A}/`;
    const bInput = name === 'embabel' ? B : `${B}/`;
    assert.equal(resolve({ FI_TRACES_URL: aInput, FI_BASE_URL: B }), `${A}/tracer/v1/traces`, `${name}: FI_TRACES_URL must override FI_BASE_URL`);
    assert.equal(resolve({ FI_BASE_URL: bInput }), `${B}/tracer/v1/traces`, `${name}: FI_BASE_URL must work when FI_TRACES_URL is unset`);
    assert.equal(resolve({}), CLOUD, `${name}: default must resolve to Future AGI Cloud`);
  }
});

test('Open Agent Spec companion requirements.txt and page both require fi-instrumentation-otel >= 1.5.0', () => {
  const oasPage = read('src/pages/docs/integrations/frameworks/open-agent-spec.mdx');
  assert.match(oasPage, /fi-instrumentation-otel>=1\.5\.0/);
  assert.doesNotMatch(oasPage, /fi-instrumentation-otel>=1\.2\.2/);

  const reqs = read('examples/frameworks/open-agent-spec/requirements.txt');
  const pin = reqs.match(/^fi-instrumentation-otel(?:==|>=)([0-9]+)\.([0-9]+)\.([0-9]+)/m);
  assert.ok(pin, 'examples/frameworks/open-agent-spec/requirements.txt must pin fi-instrumentation-otel');
  const [maj, min] = [Number(pin[1]), Number(pin[2])];
  assert.ok(maj > 1 || (maj === 1 && min >= 5), `open-agent-spec requirements.txt pin ${pin[0]} predates FI_TRACES_URL (1.5.0)`);
});

test('Page and companion verbatim parity and READMEs (no stale port 14338 or FI_BASE_URL-only docstrings)', () => {
  // Graphite docstring & code parity
  const gPage = read('src/pages/docs/integrations/frameworks/graphite.mdx');
  const gPy = read('examples/frameworks/graphite/futureagi_grafi.py');
  assert.ok(gPy.includes('<FI_TRACES_URL or FI_BASE_URL>/tracer/v1/traces'), 'graphite helper docstring must match page');
  assert.ok(gPage.includes('<FI_TRACES_URL or FI_BASE_URL>/tracer/v1/traces'), 'graphite page docstring must name FI_TRACES_URL');

  // Mirascope verbatim helper parity
  const mPage = read('src/pages/docs/integrations/frameworks/mirascope.mdx');
  const mPy = read('examples/frameworks/mirascope/futureagi_tracing.py');
  const mBlock = mPage.match(/```python title="futureagi_tracing\.py"\n([\s\S]*?)\n```/);
  assert.ok(mBlock, 'mirascope page must contain futureagi_tracing.py block');
  assert.equal(mBlock[1].trim(), mPy.trim(), 'mirascope page helper must match companion futureagi_tracing.py verbatim');

  // Embabel YAML parity
  const ePage = read('src/pages/docs/integrations/frameworks/embabel.mdx');
  const eYml = read('examples/frameworks/embabel/src/main/resources/application.yml');
  const expectedEndpoint = 'endpoint: ${FI_TRACES_URL:${FI_BASE_URL:https://api.futureagi.com}}/tracer/v1/traces';
  assert.ok(ePage.includes(expectedEndpoint), 'embabel page must use nested FI_TRACES_URL/FI_BASE_URL default');
  assert.ok(eYml.includes(expectedEndpoint), 'embabel companion application.yml must match page endpoint');

  // READMEs document FI_TRACES_URL and never reference retired port 14338
  for (const readme of [
    'examples/frameworks/graphite/README.md',
    'examples/frameworks/mirascope/README.md',
    'examples/frameworks/koog/README.md',
    'examples/frameworks/embabel/README.md',
    'examples/frameworks/apollo-graphql/README.md',
  ]) {
    const text = read(readme);
    assert.ok(text.includes('FI_TRACES_URL'), `${readme} must document FI_TRACES_URL`);
    assert.doesNotMatch(text, /\b14338\b/, `${readme} must not reference retired port 14338`);
  }
});
