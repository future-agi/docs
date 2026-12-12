/**
 * site-chrome/chrome.mjs: the search, menu, Reference drawer and 404 checks of site-chrome-check.mjs
 * (S1, M1, L1, T1, N1). The check ids and what each one asserts are listed in site-chrome-check.mjs.
 */

/** env: { BASE, check, newPage } from site-chrome-check.mjs. */
export function chromeChecks({ BASE, check, newPage }) {
  /** S1: the search scope buttons on one kind of page; focus returns to the header's search button. */
  async function searchScopeAt(route, theme, width, { slowWidgets = false } = {}) {
    const { ctx, page } = await newPage(theme, width);
    const where = `search on ${route} ${theme} @${width}${slowWidgets ? ' (pressed before the widgets loaded)' : ''}`;
    try {
      // Reference pages load the search modal after the page (reference-ui.js). slowWidgets holds that
      // fragment back so the reader's press comes first: the modal opens when it arrives, and focus
      // still goes back to the button on close (Safari does not focus a clicked button).
      if (slowWidgets) await page.route('**/reference/-/widgets/', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
      await page.goto(BASE + route, { waitUntil: slowWidgets ? 'domcontentloaded' : 'load', timeout: 120000 });
      await page.waitForTimeout(slowWidgets ? 100 : 300);
      const opener = page.locator('#search-button:visible, #mobile-search-btn:visible, [data-404-search]:visible').first();
      const viaButton = (await opener.count()) > 0;
      // Reference pages add the modal after the page; wait for it so the typing check tests focus.
      if (!slowWidgets) await page.waitForFunction(() => typeof window.openSearchModal === 'function', null, { timeout: 10000 }).catch(() => {});
      if (viaButton) await opener.click(); else await page.evaluate(() => window.openSearchModal());
      // Keys typed the moment search opens land in the box (r3: it took focus 50 ms late and the
      // first letters were lost). Not when the modal itself is still loading (slowWidgets).
      const typeNow = viaButton && !slowWidgets;
      if (typeNow) await page.keyboard.type('ev');
      await page.waitForFunction(() => document.getElementById('search-modal')?.style.display === 'flex', null, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(300);
      if (typeNow) {
        const typed = await page.evaluate(() => document.getElementById('search-input')?.value ?? null);
        check('S1', typed === 'ev', `${where}: keys typed as search opened were lost (the box holds ${JSON.stringify(typed)})`);
      }
      const r = await page.evaluate(() => {
        const g = document.querySelector('#search-modal .search-scope');
        const on = g?.querySelector('button[aria-pressed="true"]');
        const off = g?.querySelector('button[aria-pressed="false"]:not([hidden])');
        if (!g || !on || !off) return null;
        const a = getComputedStyle(on), b = getComputedStyle(off), gs = getComputedStyle(g);
        return { display: gs.display, padLeft: parseFloat(gs.paddingLeft), radius: parseFloat(a.borderTopLeftRadius), padX: parseFloat(a.paddingLeft), onBg: a.backgroundColor, offBg: b.backgroundColor, offBorder: parseFloat(b.borderTopWidth) };
      });
      check('S1', !!r && r.display === 'flex' && r.padLeft >= 8 && r.radius >= 8 && r.padX >= 6 && r.offBorder >= 1 && r.onBg !== r.offBg && !/rgba\(0, 0, 0, 0\)|transparent/.test(r.onBg),
        `${where}: the scope buttons are not styled pills with the selected one filled (${JSON.stringify(r)})`);
      await page.keyboard.press('Escape');
      if (viaButton) {
        // Focus must land on a shown control outside the closed modal; give the layout up to 2 s to
        // settle (WebKit at 1024 changes layout as the modal's hidden scrollbar comes back).
        const landed = () => { const a = document.activeElement; return !!a && a !== document.body && a.getClientRects().length > 0 && !document.getElementById('search-modal')?.contains(a); };
        await page.waitForFunction(landed, null, { timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(1300); // past the modal's last settle pass: focus must stay put
        const focus = await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return 'body'; const name = a.id || (a.getAttribute('data-404-search') !== null && '[data-404-search]') || a.className; return a.getClientRects().length && !document.getElementById('search-modal')?.contains(a) ? name : `hidden ${name}`; });
        check('S1', focus !== 'body' && !focus.startsWith('hidden '), `${where}: focus went to ${focus === 'body' ? '<body>' : focus} after closing search`);
      }
    } catch (e) {
      check('S1', false, `${where}: ${e.message.split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
  }

  /** M1 at one width and theme; L1 on Hub and Reference from 1024 up. */
  async function menuAt(theme, width) {
    const { ctx, page } = await newPage(theme, width);
    try {
      for (const route of ['/docs/omega/chat', '/hub', '/reference']) {
        const where = `${route} ${theme} @${width}`;
        await page.goto(BASE + route, { waitUntil: 'load', timeout: 120000 });
        await page.waitForTimeout(250);
        if (width >= 1024 && route !== '/docs/omega/chat') {
          const label = await page.evaluate(() => [...document.querySelectorAll('[data-product-menu-trigger] .product-menu-label')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()).join(' '));
          check('L1', label && label !== 'Home', `${where}: the menu button reads "${label}"`);
        }
        await page.locator('[data-product-menu-trigger]').first().click();
        await page.waitForFunction(() => { const p = document.getElementById('product-menu-panel'); return p && !p.hidden && p.querySelectorAll('a').length > 0; }, null, { timeout: 15000 });
        await page.waitForTimeout(150);
        const r = await page.evaluate(() => { const p = document.getElementById('product-menu-panel').getBoundingClientRect(); return { left: p.left, right: p.right, vw: document.documentElement.clientWidth }; });
        check('M1', r.left >= -0.5 && r.right <= r.vw + 0.5, `${where}: the menu panel spans ${Math.round(r.left)} to ${Math.round(r.right)} in a ${r.vw}px viewport`);
        await page.keyboard.press('Escape');
      }
    } catch (e) {
      check('M1', false, `${theme} @${width}: ${e.message.split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
  }

  /** T1: below 768 px the header has no theme button; the Reference drawer carries one, and it works. */
  async function referenceThemeAt(theme) {
    const { ctx, page } = await newPage(theme, 390);
    try {
      await page.goto(BASE + '/reference/typescript', { waitUntil: 'load', timeout: 120000 });
      await page.locator('#mobile-menu-button').click();
      await page.waitForTimeout(400);
      const toggle = page.locator('#sidebar [data-theme-toggle]');
      check('T1', await toggle.isVisible(), `${theme} @390: no theme toggle in the Reference drawer`);
      const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      await toggle.click();
      await page.waitForTimeout(200);
      const after = await page.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), stored: localStorage.getItem('theme') }));
      check('T1', before === theme && after.theme !== before && after.stored === after.theme, `${theme} @390: the drawer toggle did not switch the theme (${before} -> ${JSON.stringify(after)})`);
    } catch (e) {
      check('T1', false, `${theme} @390: ${e.message.split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
  }

  async function notFound(theme) {
    const { ctx, page } = await newPage(theme, 1280);
    try {
      const res = await page.goto(BASE + '/this-page-does-not-exist', { waitUntil: 'load' });
      const r = await page.evaluate(() => {
        const box = document.getElementById('site-404');
        return { h1: box?.querySelector('h1')?.textContent.trim(), paras: box ? [...box.querySelectorAll('p')].map((p) => p.textContent.trim()) : [], search: !!box?.querySelector('[data-404-search]'), home: !!box?.querySelector('a[href="/"]'), header: !!document.getElementById('site-header') };
      });
      check('N1', res.status() === 404, `${theme}: HTTP ${res.status()} for an unknown address`);
      check('N1', r.h1 === 'Page not found' && r.paras.filter((p) => p !== '404').length === 1 && r.search && r.home && r.header, `${theme}: the 404 page is not one sentence with search and home (${JSON.stringify(r)})`);
    } finally {
      await ctx.close();
    }
  }

  return { searchScopeAt, menuAt, referenceThemeAt, notFound };
}
