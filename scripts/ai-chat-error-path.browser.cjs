// A failed or stopped assistant request must leave the chat usable. The error handler used to call a function that
// only existed inside the response handler, so it threw ("updateStepsSummary is not defined") before it reset the
// input, set up "Try again" or showed "Generation stopped". The chat backend is faked here: no real request leaves.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.DOCS_BASE_URL || 'http://127.0.0.1:4321';

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String((error && error.message) || error)));
    let apiOrigin;
    let chatMode = 'fail';
    let chatRequests = 0;
    let holdRatings = false;
    const held = [];
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(BASE).origin) return route.continue();
      if (apiOrigin && url.origin === apiOrigin && url.pathname.endsWith('/session/init')) {
        const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { token: 'test-token', expiresAt } }) });
      }
      if (apiOrigin && url.origin === apiOrigin && url.pathname.endsWith('/chat')) {
        chatRequests += 1;
        if (chatMode === 'fail') return route.abort('failed');
        if (typeof chatMode === 'object') {
          return route.fulfill({ status: 200, contentType: 'text/event-stream', body: `event: complete\ndata: ${JSON.stringify(chatMode)}\n\n` });
        }
        return undefined; // 'hang': never answered, so the request stays open until the user stops it
      }
      if (apiOrigin && url.origin === apiOrigin && url.pathname.endsWith('/feedback')) {
        if (holdRatings) { held.push(route); return undefined; }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
      }
      return route.abort();
    });

    await page.goto(BASE + '/docs/integrations');
    await page.waitForFunction(() => typeof window.openAiChat === 'function');
    apiOrigin = new URL(await page.evaluate(() => document.getElementById('ai-chat-popup').getAttribute('data-api-url') || 'http://localhost:3005')).origin;
    await page.evaluate(() => { window.loadChatDeps = () => Promise.resolve(); window.openAiChat(); });

    const send = async (text) => {
      await page.fill('#ai-widget-input', text);
      await page.press('#ai-widget-input', 'Enter');
    };
    const waitForRequests = async (count) => {
      for (let i = 0; i < 100 && chatRequests < count; i += 1) await page.waitForTimeout(100);
      assert.equal(chatRequests, count, `expected ${count} chat requests`);
    };
    // The error box, the stop note and the input reset are set in one synchronous error handler, so once the
    // expected number of boxes or notes is on the page the chat is ready for the next message.
    const waitForCount = (selector, count) =>
      page.waitForFunction(([s, n]) => document.querySelectorAll(s).length === n, [selector, count], { timeout: 10_000 });

    // 1. The network fails: the error box offers "Try again", which sends again, and the input still works.
    await send('first question');
    await waitForRequests(1);
    await waitForCount('.ai-error-box', 1);
    assert.deepEqual(pageErrors, []);
    // "Try again" removes the failed answer and sends the question again, which fails again.
    await page.locator('.ai-retry-btn').first().click();
    await waitForRequests(2);
    await waitForCount('.ai-error-box', 1);
    await send('second question');
    await waitForRequests(3);
    await waitForCount('.ai-error-box', 2);
    assert.deepEqual(pageErrors, []);

    // 2. The user stops an answer in progress: "Generation stopped" shows and the next message can be sent.
    chatMode = 'hang';
    await send('third question');
    await waitForRequests(4);
    await page.click('#ai-widget-send');
    await waitForCount('.ai-stopped-note', 1);
    assert.deepEqual(pageErrors, []);
    chatMode = 'fail';
    await send('fourth question');
    await waitForRequests(5);
    assert.deepEqual(pageErrors, []);
    console.log('PASS failed and stopped assistant requests leave the chat usable');

    // 3. A way to a person: under an answer that says the docs do not cover the question, and after a thumbs down. Not
    // under other answers, and the line goes away when the visitor changes their mind.
    const answered = async (count) => {
      await waitForRequests(count);
      await page.waitForFunction(() => document.querySelector('.ai-msg-group:last-of-type .ai-feedback'));
    };
    const lastHelp = page.locator('.ai-msg-group').last().locator('.ai-help-line');
    await waitForCount('.ai-error-box', 3);
    chatMode = { answer: 'The documentation does not cover this.', confidence: 0.2, traceId: 'trace-1' };
    const question = 'Can it make coffee & tea? ';
    const mailOf = async (line) => new URL(await line.locator('a[href^="mailto:"]').getAttribute('href'));
    // The mail takes 500 characters of the question, and the 500th is an emoji
    await send(`${question}${'x'.repeat(499 - question.length)}\u{1F600} and more`);
    await answered(6);
    assert.equal(await lastHelp.count(), 1);
    const mail = await mailOf(lastHelp);
    assert.equal(mail.pathname, 'support@futureagi.com');
    for (const part of [question, 'x\u{1F600}\n', `Page: ${BASE}/docs/integrations`, 'Answer: trace-1']) assert.ok(mail.searchParams.get('body').includes(part), part);
    // "Not documented" stays true when the visitor likes the answer
    await page.locator('.ai-msg-group').last().locator('.ai-feedback-btn').nth(0).click();
    await page.waitForFunction(() => document.querySelector('.ai-msg-group:last-of-type .ai-feedback-status').textContent.startsWith('Thanks'));
    assert.equal(await lastHelp.count(), 1);

    chatMode = { answer: 'Call `register()`.', confidence: 0.9, traceId: 'trace-2' };
    await send('How do I start?');
    await answered(7);
    assert.equal(await lastHelp.count(), 0);
    const thumbs = page.locator('.ai-msg-group').last().locator('.ai-feedback-btn');
    await thumbs.nth(1).click();
    await lastHelp.waitFor({ timeout: 10_000 });
    // The line is still there, and works, in the chat that the next page restores
    await page.reload();
    await page.waitForFunction(() => document.querySelectorAll('.ai-help-line a[href^="mailto:support@futureagi.com"]').length === 2);
    await page.locator('.ai-msg-group').last().locator('.ai-feedback-btn').nth(0).click();
    await lastHelp.waitFor({ state: 'detached', timeout: 10_000 });
    assert.equal(await page.locator('.ai-help-line').count(), 1);

    // The page is left while the thumbs down is still on its way. The mail names the page of the question, not the new one
    holdRatings = true;
    await page.locator('.ai-msg-group').last().locator('.ai-feedback-btn').nth(1).click();
    await page.goto(`${BASE}/docs/faq`);
    await lastHelp.waitFor({ timeout: 10_000 });
    assert.ok((await mailOf(lastHelp)).searchParams.get('body').includes(`Page: ${BASE}/docs/integrations\n`));
    // Changed to helpful, and the page is left again before the reply: the next page shows no line for it
    const lastUp = page.locator('.ai-msg-group').last().locator('.ai-feedback-btn').nth(0);
    await lastUp.click();
    await page.reload();
    await page.waitForFunction(() => [...document.querySelectorAll('.ai-feedback-btn[data-rating="up"]')].at(-1)?.getAttribute('aria-pressed') === 'true');
    assert.equal(await lastHelp.count(), 0);

    // The reply to a rating arrives after a page change inside the site: it must not bring back the chat as it was before
    const lastThumb = (n) => page.locator('.ai-msg-group').last().locator('.ai-feedback-btn').nth(n);
    const ratingsSent = async (count) => {
      for (let i = 0; i < 50 && held.length < count; i += 1) await page.waitForTimeout(100);
      assert.equal(held.length, count);
    };
    const openInside = async (to) => {
      await page.evaluate((href) => {
        window.__sameDocument = true;
        const link = document.createElement('a');
        link.href = href;
        document.querySelector('main').append(link);
        link.click();
      }, to);
      await page.waitForURL(`**${to}`);
      await page.waitForFunction(() => document.querySelectorAll('.ai-feedback').length > 1 && window.__sameDocument);
    };
    held.length = 0;
    await lastThumb(1).click();
    await ratingsSent(1);
    await openInside('/docs/integrations');
    chatMode = { answer: 'The newest answer.', confidence: 0.9, traceId: 'trace-3' };
    await send('And then?');
    await answered(8);
    await held[0].fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => sessionStorage.getItem('ai-chat-messages-html-v2').includes('The newest answer.')));

    // Changed to helpful while the thumbs down is on its way, and then the page is left: the next one shows and sends it
    const accept = (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) }).catch(() => {});
    const refuse = (route) => route.fulfill({ status: 500, body: '{}' }).catch(() => {});
    for (const [leave, lateReply] of [[() => openInside('/docs/faq'), accept], [() => openInside('/docs/integrations'), refuse], [() => page.reload(), accept]]) {
      held.length = 0;
      await lastThumb(1).click();
      await ratingsSent(1);
      await lastThumb(0).click();
      await leave();
      await ratingsSent(2);
      assert.deepEqual(held.map((route) => route.request().postDataJSON().rating), ['down', 'up']);
      const stored = () => page.evaluate(() => ['ai-chat-ratings', 'ai-chat-next-ratings'].map((key) => JSON.parse(sessionStorage.getItem(key))['trace-3']));
      await accept(held[1]);
      await page.waitForFunction(() => [...document.querySelectorAll('.ai-feedback-status')].at(-1)?.textContent.startsWith('Thanks'));
      assert.equal(await lastThumb(0).getAttribute('aria-pressed'), 'true');
      assert.equal(await lastHelp.count(), 0);
      assert.deepEqual(await stored(), ['up', undefined]);
      // A newer choice here, and only then the reply to the first one: the window of the page before sends nothing more
      await lastThumb(1).click();
      await ratingsSent(3);
      await accept(held[2]);
      await lastHelp.waitFor({ timeout: 10_000 });
      await lateReply(held[0]);
      await page.waitForTimeout(500);
      assert.deepEqual(held.map((route) => route.request().postDataJSON().rating), ['down', 'up', 'down']);
      assert.deepEqual(await stored(), ['down', undefined]);
      await lastThumb(0).click();
      await ratingsSent(4);
      await accept(held[3]);
      await lastHelp.waitFor({ state: 'detached', timeout: 10_000 });
    }
    assert.deepEqual(pageErrors, []);
    console.log('PASS answers that do not help offer a way to a person');

    // 4. "Copy page" copies the Markdown version, which also answers at its own address.
    const path = '/docs/integrations/traceai/openai';
    const copier = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
    const tab = await copier.newPage();
    await tab.goto(BASE + path);
    const served = await (await tab.request.get(`${BASE}${path}.md`)).text();
    assert.ok(served.startsWith('# ') && served.includes(`URL: https://docs.futureagi.com${path}\n`) && served.includes('```python'), served.slice(0, 200));
    assert.equal(await tab.locator('link[rel="alternate"][type="text/markdown"]').getAttribute('href'), `${path}.md`);
    await tab.click('#copy-page-btn');
    await tab.waitForFunction(() => document.getElementById('copy-page-label').textContent === 'Copied!');
    assert.equal(await tab.evaluate(() => navigator.clipboard.readText()), served);
    // API pages have the same menu
    const api = '/docs/api/agent-versions/changeagentversion';
    await tab.goto(BASE + api);
    await tab.click('#copy-page-chevron');
    assert.equal(await tab.locator('#copy-page-menu a', { hasText: 'View as Markdown' }).getAttribute('href'), `${api}.md`);
    assert.equal(await tab.locator('#copy-page-menu').isVisible(), true);
    console.log('PASS Copy page copies the Markdown version');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
