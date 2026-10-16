/**
 * site-chrome/upload.mjs: the file-upload endpoint checks of site-chrome-check.mjs (A2, A3, and E4
 * after Send on phones). The check ids and what each one asserts are listed in site-chrome-check.mjs.
 */

/** env: { BASE, check, newPage } from site-chrome-check.mjs. */
export function uploadChecks({ BASE, check, newPage }) {
  /**
   * A2: a file-upload endpoint's samples and Send, at one width and theme, opened from its own page.
   * A3 (from set): the same endpoint chosen from the explorer's endpoint list after Try it on the
   * JSON endpoint page `from`; the explorer's sample and Send must be the same as on a direct open.
   */
  async function uploadAt({ route, hidden }, theme, width, { from = null } = {}) {
    const { ctx, page } = await newPage(theme, width);
    const id = from ? 'A3' : 'A2';
    const where = from ? `${route} via the explorer list on ${from} ${theme} @${width}` : `${route} ${theme} @${width}`;
    try {
      const sent = [];
      await page.route('**/__mock-api/**', async (r) => {
        const req = r.request();
        sent.push({ method: req.method(), headers: await req.allHeaders(), body: req.postDataBuffer() });
        await r.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"success"}' });
      });
      // What the page hands fetch(), file bytes included. WebKit's request interception reports a
      // multipart file part with no bytes (the browser does send them), so the file's content is read
      // here and everything else from the intercepted request.
      await page.addInitScript(() => {
        const original = window.fetch;
        window.fetch = function (url, opts) {
          if (opts && opts.body instanceof FormData) {
            window.__sentForm = Promise.all([...opts.body].map(async ([k, v]) => [k, typeof v === 'string' ? v : { name: v.name, text: await v.text() }]));
          }
          return original.apply(this, arguments);
        };
      });
      const res = await page.goto(BASE + (from || route), { waitUntil: 'load', timeout: 120000 });
      check(id, res && res.status() === 200, `${where}: HTTP ${res?.status()}`);
      await page.waitForTimeout(300);
      const tryBtn = page.locator('.apg-try-btn:visible').first();
      if (from) {
        await tryBtn.scrollIntoViewIfNeeded();
        await tryBtn.click();
        await page.waitForTimeout(700);
        await page.click(`#apx-sidebar-list a.apx-sidebar-link[data-href="${route}"]`);
        await page.waitForFunction((r) => location.pathname.replace(/\/$/, '') === r && /explorer=true/.test(location.search), route, { timeout: 10000 });
        await page.waitForFunction(() => !!document.querySelector('#api-explorer .apx-file-input'), null, { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(300);
      } else {
        await pageSamples(page, where, hidden);
        await tryBtn.scrollIntoViewIfNeeded();
        await tryBtn.click();
        await page.waitForTimeout(700);
      }
      await explorerSend(page, { id, where, hidden, sent, width, tryBtn });
    } catch (e) {
      check(id, false, `${where}: ${e.message.split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
  }

  /** A2: the page's own sample, in every language it offers, uploads the file as multipart. */
  async function pageSamples(page, where, hidden) {
    const samples = await page.evaluate(() => {
      const out = {};
      for (const opt of document.querySelectorAll('.api-right .apg-lang-opt')) {
        if (opt.hidden) continue;
        opt.click();
        out[opt.getAttribute('data-lang')] = opt.closest('.apg-card').querySelector('.apg-code-table').textContent;
      }
      return out;
    });
    check('A2', Object.keys(samples).length >= 3, `${where}: the page offers ${Object.keys(samples).join(', ') || 'no'} sample languages`);
    for (const [lang, text] of Object.entries(samples)) {
      check('A2', /data\.csv/.test(text) && !/application\/json|\(binary\)/.test(text) && Object.keys(hidden).every((k) => text.includes(k)),
        `${where}: the page's ${lang} sample does not upload a file as multipart with the hidden fields`);
    }
    check('A2', /-F "file=@data\.csv"/.test(samples.curl || ''), `${where}: the page's cURL sample has no -F file part`);
  }

  /** A2/A3: in the open explorer, Send refuses without the file, then samples and posts the chosen file. */
  async function explorerSend(page, { id, where, hidden, sent, width, tryBtn }) {
    const langs = await page.$$eval('#apx-lang-menu .apx-lang-opt', (els) => els.filter((e) => !e.hidden).map((e) => e.getAttribute('data-lang')));
    check(id, langs.join() === 'curl,python,javascript,go,ruby', `${where}: the explorer offers ${langs.join(', ')} for a file upload`);
    await page.fill('#apx-url-base', BASE + '/__mock-api');
    await page.fill('#apx-apikey-input', 'key-1').catch(async () => { await page.click('#apx-auth-toggle'); await page.fill('#apx-apikey-input', 'key-1'); });
    await page.fill('#apx-secretkey-input', 'secret-1');
    // Send with no file: nothing goes out, and the file field says why.
    await page.click('#apx-send-top');
    await page.waitForTimeout(300);
    const blocked = await page.evaluate(() => ({ label: document.querySelector('#api-explorer .apx-file-label')?.textContent, invalid: !!document.querySelector('#api-explorer .apx-file-upload.apx-input-invalid') }));
    check(id, sent.length === 0 && blocked.invalid && /Choose a file/.test(blocked.label || ''), `${where}: Send without the required file went out or said nothing (${sent.length} sent, ${JSON.stringify(blocked)})`);
    // Choose a file: the sample names it, and Send posts it as multipart.
    await page.setInputFiles('#api-explorer .apx-file-input', { name: 'rows.csv', mimeType: 'text/csv', buffer: Buffer.from('question,answer\nhi,1\n') });
    await page.waitForTimeout(200);
    const code = await page.$eval('#apx-request-code', (el) => el.textContent);
    check(id, /-F "file=@rows\.csv"/.test(code) && !/application\/json/.test(code) && Object.keys(hidden).every((k) => code.includes(k)), `${where}: the explorer's sample does not upload the chosen file (${code.slice(0, 200)})`);
    await page.click('#apx-send-top');
    await page.waitForFunction(() => !document.getElementById('apx-send-top').disabled, null, { timeout: 5000 }).catch(() => {});
    if (width <= 640) {
      await page.waitForTimeout(700); // the smooth scroll to the response
      const v = await page.evaluate(() => {
        const ex = document.getElementById('api-explorer');
        const body = ex.querySelector('.apx-body').getBoundingClientRect();
        const status = ex.querySelector('#apx-resp-status').getBoundingClientRect();
        return { bodyTop: body.top, bodyBottom: body.bottom, statusTop: status.top, statusBottom: status.bottom };
      });
      check('E4', v.statusTop >= v.bodyTop - 0.5 && v.statusBottom <= v.bodyBottom + 0.5, `${where}: after Send the response status is not in view (${JSON.stringify(v)})`);
    }
    const got = sent[0];
    if (!got) check(id, false, `${where}: Send did not reach the server`);
    else {
      const ct = got.headers['content-type'] || '';
      const form = /^multipart\/form-data/.test(ct) ? await new Response(got.body, { headers: { 'content-type': ct } }).formData() : null;
      const file = form?.get('file');
      const handed = new Map((await page.evaluate(() => window.__sentForm || null)) || []);
      const ok = form && got.headers['x-api-key'] === 'key-1' && got.headers['x-secret-key'] === 'secret-1' && !got.headers.authorization
        && file && file.name === 'rows.csv' && handed.get('file')?.text === 'question,answer\nhi,1\n'
        && Object.entries(hidden).every(([k, v]) => form.get(k) === v);
      check(id, !!ok, `${where}: Send did not post the file, the keys and the hidden fields as multipart (${ct}; file ${file?.name}, ${JSON.stringify(handed.get('file'))})`);
    }
    if (width <= 640) {
      // Close and open again: the column starts at the top of the form, not at the last response.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      await tryBtn.scrollIntoViewIfNeeded();
      await tryBtn.click();
      await page.waitForTimeout(700);
      const top = await page.$eval('#api-explorer .apx-body', (el) => el.scrollTop);
      check('E4', top === 0, `${where}: the explorer opened again scrolled to ${top}px, not the top of the form`);
    }
  }

  return { uploadAt };
}
