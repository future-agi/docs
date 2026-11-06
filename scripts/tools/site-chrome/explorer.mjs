/**
 * site-chrome/explorer.mjs: the API "Try it" explorer checks of site-chrome-check.mjs (E1, E2, E3,
 * E4 and A1). The check ids and what each one asserts are listed in site-chrome-check.mjs.
 */

/** env: { BASE, API_PAGES, check, newPage, axeOn } from site-chrome-check.mjs. */
export function explorerChecks({ BASE, API_PAGES, check, newPage, axeOn }) {
  const SAMPLE_OK = (text) => /X-Api-Key/.test(text) && /X-Secret-Key/.test(text) && !/Bearer|Authorization/.test(text);

  /** E1, E2, A1 on one API page at one width and theme. */
  async function explorerAt(route, theme, width, { axe, languages }) {
    const { ctx, page } = await newPage(theme, width);
    const where = `${route} ${theme} @${width}`;
    try {
      const res = await page.goto(BASE + route, { waitUntil: 'load', timeout: 120000 });
      check('E1', res && res.status() === 200, `${where}: HTTP ${res?.status()}`);
      await page.waitForTimeout(300);
      // A1: the page's own sample, in each of its languages.
      const pageLangs = await page.$$eval('.apg-right-panel .apg-lang-opt, .api-right .apg-lang-opt', (els) => els.map((e) => e.getAttribute('data-lang')));
      check('A1', !pageLangs.includes('fi-sdk'), `${where}: the page's language menu offers FI SDK`);
      if (languages) {
        for (const lang of pageLangs) {
          const text = await page.evaluate((lang) => {
            const opt = document.querySelector(`.api-right .apg-lang-opt[data-lang="${lang}"]`) || document.querySelector(`.apg-lang-opt[data-lang="${lang}"]`);
            opt?.click();
            const card = opt?.closest('.apg-card');
            return card?.querySelector('.apg-code-table')?.textContent ?? '';
          }, lang);
          check('A1', SAMPLE_OK(text), `${where}: the page's ${lang} sample does not send X-Api-Key + X-Secret-Key only`);
        }
      }
      // Open the explorer with the visible "Try it" button, as a reader does.
      const tryBtn = page.locator('.apg-try-btn:visible').first();
      await tryBtn.scrollIntoViewIfNeeded();
      await tryBtn.click();
      await page.waitForTimeout(700); // the 0.3 s slide, then focus
      const m = await page.evaluate(() => {
        const ex = document.getElementById('api-explorer');
        const header = document.getElementById('site-header').getBoundingClientRect();
        const box = (sel) => { const el = ex.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height, hit: !!hit && (hit === el || el.contains(hit)), hitWhat: hit ? (hit.closest('#site-header') ? '#site-header' : `${hit.tagName.toLowerCase()}.${String(hit.className).split(' ')[0]}`) : 'nothing' }; };
        const topbar = ex.querySelector('.apx-topbar').getBoundingClientRect();
        const body = ex.querySelector('.apx-body').getBoundingClientRect();
        // The first visible heading of the form must sit under the toolbar.
        const heading = [...ex.querySelectorAll('.apx-section-title')].find((h) => h.offsetParent !== null);
        const code = ex.querySelector('#apx-request-code')?.textContent ?? '';
        return {
          open: ex.classList.contains('apx-open'), exTop: ex.getBoundingClientRect().top, headerBottom: header.bottom,
          send: box('#apx-send-top'), close: box('#apx-close'), topbarBottom: topbar.bottom, bodyTop: body.top,
          headingTop: heading ? heading.getBoundingClientRect().top : null,
          sideways: Math.max(ex.scrollWidth - ex.clientWidth, ex.querySelector('.apx-topbar-inner').scrollWidth - ex.querySelector('.apx-topbar-inner').clientWidth),
          pageSideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          focus: document.activeElement?.id || document.activeElement?.className || '', code,
          langs: [...ex.querySelectorAll('.apx-lang-opt')].map((e) => e.getAttribute('data-lang')), vw: innerWidth,
          // E4: the form, the request and the response panes, and whether each scrolls on its own.
          panes: ['.apx-body', '.apx-left', '.apx-right', '.apx-panel:not(.apx-panel-resp) .apx-code-wrap'].map((sel) => {
            const el = ex.querySelector(sel); const cs = getComputedStyle(el);
            return { sel, overflowY: cs.overflowY, extra: el.scrollHeight - el.clientHeight };
          })
        };
      });
      check('E1', m.open, `${where}: Try it did not open the explorer`);
      check('E1', m.exTop >= m.headerBottom - 0.5, `${where}: the explorer starts at ${Math.round(m.exTop)}, under the header's bottom ${Math.round(m.headerBottom)}`);
      for (const [name, b] of [['Send', m.send], ['Close', m.close]]) {
        check('E1', b && b.hit, `${where}: ${name} is covered (elementFromPoint at its centre is ${b?.hitWhat})`);
        check('E1', b && b.left >= 0 && b.right <= m.vw + 0.5 && b.w >= 24 && b.h >= 24, `${where}: ${name} is off screen or under 24 px (${JSON.stringify(b)})`);
      }
      check('E1', m.topbarBottom <= m.bodyTop + 0.5, `${where}: the toolbar (bottom ${Math.round(m.topbarBottom)}) overlaps the form (top ${Math.round(m.bodyTop)})`);
      if (m.headingTop !== null) check('E1', m.headingTop >= m.topbarBottom, `${where}: a form heading (top ${Math.round(m.headingTop)}) is under the toolbar (bottom ${Math.round(m.topbarBottom)})`);
      check('E1', m.sideways <= 0 && m.pageSideways <= 0, `${where}: sideways scroll (explorer ${m.sideways}px, page ${m.pageSideways}px)`);
      check('E1', m.focus === 'apx-send-top', `${where}: focus is on "${m.focus}", not the Send button, after opening`);
      if (width <= 640) {
        // Phones: the explorer is one scrolling column; the form, the request and the right pane do not
        // scroll on their own (a short form pane cut the "Request body" heading at its edge).
        const [body, ...inner] = m.panes;
        check('E4', /auto|scroll/.test(body.overflowY), `${where}: the explorer body does not scroll as one column (${JSON.stringify(body)})`);
        for (const p of inner) check('E4', p.extra <= 1, `${where}: ${p.sel} is its own scroll region on a phone (${JSON.stringify(p)})`);
      }
      check('A1', SAMPLE_OK(m.code), `${where}: the explorer's cURL sample does not send X-Api-Key + X-Secret-Key only`);
      check('A1', !m.langs.includes('fi-sdk'), `${where}: the explorer offers FI SDK`);
      if (languages) {
        for (const lang of m.langs) {
          const text = await page.evaluate((lang) => {
            document.getElementById('apx-lang-btn').click();
            document.querySelector(`.apx-lang-opt[data-lang="${lang}"]`).click();
            return document.getElementById('apx-request-code').textContent;
          }, lang);
          check('A1', SAMPLE_OK(text), `${where}: the explorer's ${lang} sample does not send X-Api-Key + X-Secret-Key only`);
        }
      }
      if (axe) {
        // The opened states too: the key fields, the language menu.
        await page.evaluate(() => { document.getElementById('apx-auth-toggle')?.click(); });
        await page.waitForTimeout(100);
        for (const v of await axeOn(page, '#api-explorer')) check('E2', false, `${where}: ${v}`);
        await page.evaluate(() => { document.getElementById('apx-lang-btn')?.click(); });
        await page.waitForTimeout(100);
        for (const v of await axeOn(page, '#api-explorer')) check('E2', false, `${where} (language menu open): ${v}`);
        await page.keyboard.press('Escape'); // closes the explorer (the menu closes with it)
      } else {
        await page.keyboard.press('Escape');
      }
      // The drawer hides at the end of its 0.3 s slide; give a busy machine up to 3 s.
      await page.waitForFunction(() => getComputedStyle(document.getElementById('api-explorer')).visibility === 'hidden', null, { timeout: 3000 }).catch(() => {});
      const closed = await page.evaluate(() => {
        const ex = document.getElementById('api-explorer');
        return { open: ex.classList.contains('apx-open'), visibility: getComputedStyle(ex).visibility, inert: ex.inert, focus: document.activeElement?.className || '' };
      });
      check('E1', !closed.open && closed.visibility === 'hidden' && closed.inert, `${where}: after Escape the explorer is still reachable (${JSON.stringify(closed)})`);
      check('E1', /apg-try-btn/.test(closed.focus), `${where}: focus did not return to Try it (it is on "${closed.focus}")`);
      // Close with the button.
      await tryBtn.click();
      await page.waitForTimeout(700);
      await page.locator('#apx-close').click();
      await page.waitForTimeout(500);
      check('E1', await page.evaluate(() => !document.getElementById('api-explorer').classList.contains('apx-open')), `${where}: the Close button did not close the explorer`);
    } catch (e) {
      check('E1', false, `${where}: ${e.message.split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
  }

  /** E3: a shared link with ?explorer=true opens the explorer on load, usable, and Escape closes it. */
  async function deepLinkAt(theme, width) {
    const { ctx, page } = await newPage(theme, width);
    const where = `?explorer=true ${theme} @${width}`;
    try {
      await page.goto(BASE + API_PAGES[0] + '/?explorer=true', { waitUntil: 'load', timeout: 120000 });
      await page.waitForFunction(() => document.getElementById('api-explorer')?.classList.contains('apx-open'), null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(700);
      const m = await page.evaluate(() => {
        const ex = document.getElementById('api-explorer');
        const send = document.getElementById('apx-send-top').getBoundingClientRect();
        const hit = document.elementFromPoint(send.left + send.width / 2, send.top + send.height / 2);
        return { open: ex.classList.contains('apx-open'), inert: ex.inert, visibility: getComputedStyle(ex).visibility, sendHit: !!hit && (hit.id === 'apx-send-top' || !!hit.closest('#apx-send-top')), path: document.getElementById('apx-url-path').textContent };
      });
      check('E3', m.open && !m.inert && m.visibility === 'visible' && m.sendHit && m.path.length > 0, `${where}: the explorer did not open usable from the link (${JSON.stringify(m)})`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      const after = await page.evaluate(() => ({ open: document.getElementById('api-explorer').classList.contains('apx-open'), search: location.search }));
      check('E3', !after.open && !/explorer=true/.test(after.search), `${where}: Escape left it open or the address still opens it (${JSON.stringify(after)})`);
    } catch (e) {
      check('E3', false, `${where}: ${e.message.split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
  }

  return { explorerAt, deepLinkAt };
}
