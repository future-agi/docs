// Browser walk of the changed API pages: each page in Chromium, Firefox and WebKit at 1280 and 390,
// light and dark. Per view: no page or console error, no horizontal overflow, the method badge, the
// page's error codes rendered, Try it opened, path parameters filled, the base pointed at a local
// mock, Send recorded (method, path, body keys) and no request to api.futureagi.com.
// usage: node walk.mjs <playwright dir> <site url> <out json> <screens dir>
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [PW_DIR, SITE, OUT, SHOTS] = process.argv.slice(2);
const { chromium, firefox, webkit } = createRequire(path.join(PW_DIR, 'package.json'))('playwright');

const PAGES = [
  { path: 'annotations/scores/create-score', method: 'POST', send: '/model-hub/scores/', codes: ['400', '404', '409'], text: 'that score is updated instead' },
  { path: 'annotations/scores/bulk-create-scores', method: 'POST', send: '/model-hub/scores/bulk/', codes: ['400'], text: 'observation_span' },
  { path: 'annotations/scores/delete-score', method: 'DELETE', send: '/model-hub/scores/', codes: ['400'], text: 'soft-delete', path_params: { id: '550e8400-e29b-41d4-a716-446655440000' } },
  { path: 'personas/createpersona', method: 'POST', send: '/simulate/api/personas/create/', codes: ['400'], text: '13-17' },
  { path: 'personas/updatepersona', method: 'PATCH', send: '/simulate/api/personas/', codes: ['403', '404'], text: 'does not check the values', path_params: { persona_id: '550e8400-e29b-41d4-a716-446655440020' } },
  { path: 'run-tests/createruntest', method: 'POST', send: '/simulate/run-tests/create/', codes: ['402', '403'], text: 'Your plan does not include voice simulation' },
  { path: 'run-tests/executeruntest', method: 'POST', send: '/simulate/run-tests/', codes: ['402', '403'], text: 'Your plan does not include voice simulation', path_params: { run_test_id: '550e8400-e29b-41d4-a716-446655440030' } },
  { path: 'run-tests/reruntestexecutions', method: 'POST', send: '/simulate/run-tests/', codes: ['402', '403'], text: 'Your plan does not include voice simulation', path_params: { run_test_id: '550e8400-e29b-41d4-a716-446655440030' } },
  { path: 'test-executions/reruncalls', method: 'POST', send: '/simulate/test-execution/', codes: ['402', '403'], text: 'Your plan does not include voice simulation', path_params: { test_execution_id: '550e8400-e29b-41d4-a716-446655440031' } },
  { path: 'dataset-evals/add-dataset-eval', method: 'POST', send: '/model-hub/', codes: ['402'], text: 'Turing or Protect model', path_params: { dataset_id: '550e8400-e29b-41d4-a716-446655440041' } },
  { path: 'dataset-evals/edit-and-run-eval', method: 'POST', send: '/model-hub/', codes: ['402'], text: 'Turing or Protect model', path_params: { dataset_id: '550e8400-e29b-41d4-a716-446655440041', eval_id: '550e8400-e29b-41d4-a716-446655440042' } },
  { path: 'agent-definitions/fetchassistantfromprovider', method: 'POST', send: '/simulate/api/agent-definition-operations/fetch_assistant_from_provider/', codes: ['400'], text: 'bland' },
  { path: 'annotations/labels/update-label', method: 'PUT', send: '/model-hub/annotations-labels/', codes: [], text: 'cannot be changed after creation', path_params: { id: '550e8400-e29b-41d4-a716-446655440043' } },
];

// A mock API: records every request and answers 200 {"status": true, "result": {}} with CORS.
const seen = [];
const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (req.method !== 'OPTIONS') seen.push({ method: req.method, url: req.url, body, contentType: req.headers['content-type'] || '' });
    res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
    res.end(req.method === 'OPTIONS' ? '' : '{"status": true, "result": {}}');
  });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const MOCK = `http://127.0.0.1:${mock.address().port}`;

const results = [];
const engines = { chromium, firefox, webkit };
for (const [name, engine] of Object.entries(engines)) {
  const browser = await engine.launch({ headless: true });
  for (const width of [1280, 390]) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
      for (const pg of PAGES) {
        const page = await context.newPage();
        const errors = [];
        const external = [];
        page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
        page.on('request', (r) => { if (/api\.futureagi\.com/.test(r.url())) external.push(r.url()); });
        const r = { engine: name, width, scheme, page: pg.path, problems: [] };
        try {
          const resp = await page.goto(`${SITE}/docs/api/${pg.path}`, { waitUntil: 'load' });
          if (resp.status() !== 200) r.problems.push(`status ${resp.status()}`);
          const body = await page.locator('body').innerText();
          if (!body.includes(pg.text)) r.problems.push(`text missing: ${pg.text}`);
          for (const code of pg.codes) if (!new RegExp(`\\b${code}\\b`).test(body)) r.problems.push(`error code ${code} not shown`);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (overflow > 1) r.problems.push(`horizontal overflow ${overflow}px`);
          const badge = await page.evaluate((m) => [...document.querySelectorAll('main *')].some((el) => el.children.length === 0 && el.textContent.trim() === m), pg.method);
          if (!badge) r.problems.push(`no ${pg.method} badge`);
          if (scheme === 'light' && name === 'chromium') await page.screenshot({ path: path.join(SHOTS, `${pg.path.replace(/\//g, '_')}-${width}.png`) });
          // Try it: open, fill path parameters, point the base at the mock, send.
          const tryIt = page.getByRole('button', { name: /try it/i }).first();
          if (await tryIt.count()) {
            await tryIt.click();
            await page.locator('#api-explorer:not([inert])').waitFor({ timeout: 5000 });
            await page.waitForTimeout(300);
            for (const [key, value] of Object.entries(pg.path_params || {})) {
              const input = page.locator(`#api-explorer .apx-path-input[data-key="${key}"]`).first();
              if (await input.count()) await input.fill(value);
              else r.problems.push(`no input for path parameter ${key}`);
            }
            await page.locator('#api-explorer:not([inert])').waitFor({ timeout: 5000 });
            const base = page.locator('#apx-url-base');
            if (await base.count()) {
              await base.fill(MOCK);
              const before = seen.length;
              await page.locator('#apx-send-top').click();
              await page.waitForTimeout(800);
              const sent = seen.slice(before);
              if (!sent.length) r.problems.push('Send made no request to the mock');
              else {
                r.sent = { method: sent[0].method, url: sent[0].url, keys: (() => { try { return Object.keys(JSON.parse(sent[0].body || '{}')); } catch { return sent[0].contentType; } })() };
                if (sent[0].method !== pg.method) r.problems.push(`Send used ${sent[0].method}`);
                const endpoint = await page.locator('.apg[data-endpoint]').first().getAttribute('data-endpoint');
                const expected = endpoint.replace(/\{([^}]+)\}/g, (_, k) => (pg.path_params || {})[k] ?? `{${k}}`);
                if (sent[0].url.split('?')[0] !== expected) r.problems.push(`Send went to ${sent[0].url}, expected ${expected}`);
                if (/\{[^}]+\}/.test(decodeURIComponent(sent[0].url))) r.problems.push(`unfilled placeholder in ${sent[0].url}`);
                if (Array.isArray(r.sent.keys) && r.sent.keys.some((k) => /[a-z][A-Z]/.test(k))) r.problems.push(`camelCase body key ${r.sent.keys}`);
              }
            } else r.tryIt = 'no base URL field';
          } else r.tryIt = 'no Try it button';
        } catch (e) {
          r.problems.push(`exception: ${e.message.split('\n')[0]}`);
        }
        if (errors.length) r.problems.push(...errors.slice(0, 3));
        if (external.length) r.problems.push(`request to api.futureagi.com: ${external[0]}`);
        results.push(r);
        await page.close();
      }
      await context.close();
    }
  }
  await browser.close();
}
mock.close();
const failed = results.filter((r) => r.problems.length);
fs.writeFileSync(OUT, JSON.stringify({ site: SITE, views: results.length, failed: failed.length, results }, null, 1));
console.log(`${results.length} views, ${failed.length} with problems`);
for (const r of failed.slice(0, 30)) console.log(`${r.engine} ${r.width} ${r.scheme} ${r.page}: ${r.problems.join(' | ')}`);
const noTry = results.filter((r) => r.tryIt);
if (noTry.length) console.log(`Try it not exercised on ${noTry.length} views: ${[...new Set(noTry.map((r) => `${r.page} (${r.tryIt})`))].join(', ')}`);
process.exit(failed.length ? 1 : 0);
