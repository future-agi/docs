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
        return undefined; // 'hang': never answered, so the request stays open until the user stops it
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
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
