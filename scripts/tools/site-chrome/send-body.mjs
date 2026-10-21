/**
 * site-chrome/send-body.mjs: the A4 check of site-chrome-check.mjs. Try it's Send, on every API
 * endpoint page with a JSON request (POST, PUT, PATCH, DELETE; the two file uploads are A2's), must
 * use the page's method and put on the wire a body that matches the page: every key at every level is
 * one the page documents there or one its sample has (plus the hidden fields), and nothing the reader
 * did not leave out goes missing: a required field, a sample value with no ParamField of its own
 * (value.rating), or an item of a sample array. A page whose sample fills a value, or that has a
 * required field, must get a JSON body at all: add-items and 16 more pages whose body has no required
 * field sent none (the form started empty).
 *
 * Launch-review findings (r4 docs r3 verify2): create-score sent value {} and bulk-create-scores sent
 * scores [] (P3 5c); round 1's send sweep then found bulk-create-scores sending value {} at the top
 * level, read from the item fields written inside the scores field's description.
 */
import { readContractPages } from '../api-contract-check.mjs';
import { compareSentBody } from '../../../src/lib/api/sent-body.mjs';

const PATH_VALUE = '550e8400-e29b-41d4-a716-446655440099';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (v) => !(v === '' || v === null || v === undefined);

/** env: { BASE, check, newPage, REPO } from site-chrome-check.mjs. */
export function sendBodyChecks({ BASE, check, newPage, REPO }) {
  const pages = readContractPages(REPO)
    .filter((p) => /^(POST|PUT|PATCH|DELETE)$/.test(p.method) && !p.request?.multipart)
    .map((p) => ({
      route: '/' + p.rel.replace(/^src\/pages\//, '').replace(/(\/index)?\.mdx?$/, ''),
      method: p.method,
      sample: p.request?.sample?.value ?? null,
      hidden: p.request?.hidden?.value ?? {},
      documented: Object.fromEntries((p.request?.body || []).map((f) => [f.path, { required: f.required }])),
    }));

  /** A4 on one page, at one width and theme. */
  async function sendAt(pg, theme, width) {
    const { ctx, page } = await newPage(theme, width);
    const where = `${pg.route} ${theme} @${width}`;
    try {
      const sent = [];
      await page.route('**/__mock-api/**', async (r) => {
        const req = r.request();
        sent.push({ method: req.method(), type: (await req.allHeaders())['content-type'] || '', body: req.postData() });
        await r.fulfill({ status: 200, contentType: 'application/json', body: '{"status":true,"result":{}}' });
      });
      const res = await page.goto(BASE + pg.route, { waitUntil: 'load', timeout: 120000 });
      check('A4', res && res.status() === 200, `${where}: HTTP ${res?.status()}`);
      const tryBtn = page.locator('.apg-try-btn:visible').first();
      await tryBtn.scrollIntoViewIfNeeded();
      await tryBtn.click();
      await page.locator('#api-explorer:not([inert])').waitFor({ timeout: 10000 });
      await page.evaluate((value) => {
        for (const input of document.querySelectorAll('#api-explorer .apx-path-input')) {
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, PATH_VALUE);
      await page.fill('#apx-url-base', BASE + '/__mock-api');
      await page.click('#apx-send-top');
      await page.waitForFunction(() => !document.getElementById('apx-send-top').disabled, null, { timeout: 5000 }).catch(() => {});
      for (let i = 0; i < 20 && !sent.length; i++) await page.waitForTimeout(100);
      if (sent.length !== 1) { check('A4', false, `${where}: Send made ${sent.length} requests`); return; }
      const [req] = sent;
      check('A4', req.method === pg.method, `${where}: Send used ${req.method}, the page says ${pg.method}`);
      // No body is right only when the page asks for none: its sample fills nothing and no top-level
      // field is required (skip-item's optional exclude). Otherwise Send must send a JSON object.
      const needsBody = Object.values(pg.sample || {}).some(filled)
        || Object.entries(pg.documented).some(([p, f]) => f.required && !p.includes('.'));
      if (!req.body && !needsBody) return;
      let body = null;
      try { body = req.body ? JSON.parse(req.body) : null; } catch {}
      check('A4', /json/.test(req.type) && isObject(body), `${where}: Send did not send a JSON object (${req.type}: ${String(req.body).slice(0, 80)})`);
      if (!isObject(body)) return;
      for (const p of compareSentBody(pg.sample || {}, body, pg.documented, pg.hidden)) check('A4', false, `${where}: ${p}`);
    } catch (e) {
      check('A4', false, `${where}: ${e.message.split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
  }

  return { sendPages: pages, sendAt };
}
