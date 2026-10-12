
  (function () {
    // ── Mobile drawer (the sidebar slides in below lg) ──
    // While open it is a modal dialog: the page behind is inert and does not
    // scroll (global.css); focus moves into it and back to the menu button.
    function setDrawerA11y(isOpen) {
      var sidebar = document.getElementById('sidebar');
      var main = document.querySelector('main');
      if (sidebar) {
        if (isOpen) {
          sidebar.setAttribute('role', 'dialog');
          sidebar.setAttribute('aria-modal', 'true');
        } else {
          sidebar.removeAttribute('role');
          sidebar.removeAttribute('aria-modal');
        }
      }
      if (main) main.inert = !!isOpen;
    }
    function openDrawer() {
      document.documentElement.classList.add('drawer-open');
      var btn = document.getElementById('mobile-menu-button');
      if (btn) btn.setAttribute('aria-expanded', 'true');
      setDrawerA11y(true);
      var first = document.querySelector('#sidebar .drawer-products-summary') || document.querySelector('#sidebar a, #sidebar button');
      if (first) first.focus();
    }
    function closeDrawer(returnFocus) {
      var wasOpen = document.documentElement.classList.contains('drawer-open');
      document.documentElement.classList.remove('drawer-open');
      var btn = document.getElementById('mobile-menu-button');
      if (btn) btn.setAttribute('aria-expanded', 'false');
      setDrawerA11y(false);
      if (wasOpen && returnFocus === true && btn) btn.focus();
    }
    window.__closeDrawer = closeDrawer;

    function setupHeader() {
      // One AbortController per page view: document-level listeners never pile up
      // across client-side navigations (FastNav swaps, view transitions).
      if (window.__headerAC) window.__headerAC.abort();
      var ac = (window.__headerAC = new AbortController());

      // ── Lifecycle menu panel ──
      var menu = document.querySelector('[data-product-menu]');
      if (menu) {
        var trigger = menu.querySelector('[data-product-menu-trigger]');
        var panel = menu.querySelector('[data-product-menu-panel]');
        var open = function () {
          panel.hidden = false;
          trigger.setAttribute('aria-expanded', 'true');
          menu.classList.add('is-open');
          closeDrawer();
        };
        var close = function (focusTrigger) {
          if (panel.hidden) return;
          panel.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
          menu.classList.remove('is-open');
          if (focusTrigger) trigger.focus();
        };
        trigger.addEventListener('click', function (e) {
          e.stopPropagation();
          panel.hidden ? open() : close(false);
        }, { signal: ac.signal });
        document.addEventListener('click', function (e) {
          if (!menu.contains(e.target)) close(false);
        }, { signal: ac.signal });
        document.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') close(true);
        }, { signal: ac.signal });
        panel.addEventListener('click', function (e) {
          if (e.target.closest('a')) close(false);
        }, { signal: ac.signal });
        // Keyboard: tabbing out of the trigger and panel closes the panel. (A
        // null relatedTarget is a click on the panel's padding: keep it open.)
        menu.addEventListener('focusout', function (e) {
          if (e.relatedTarget && !menu.contains(e.relatedTarget)) close(false);
        }, { signal: ac.signal });
      }

      // ── Mobile drawer (the sidebar slides in) ──
      var menuBtn = document.getElementById('mobile-menu-button');
      if (menuBtn) {
        menuBtn.addEventListener('click', function () {
          if (document.documentElement.classList.contains('drawer-open')) closeDrawer(true);
          else openDrawer();
        }, { signal: ac.signal });
      }
      var overlay = document.getElementById('sidebar-overlay');
      if (overlay) overlay.addEventListener('click', function () { closeDrawer(true); }, { signal: ac.signal });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeDrawer(true);
      }, { signal: ac.signal });
      // Growing past lg turns the drawer back into the fixed sidebar.
      var desktop = window.matchMedia('(min-width: 1024px)');
      desktop.addEventListener('change', function (e) {
        if (e.matches) closeDrawer(false);
      }, { signal: ac.signal });

      // ── Search + Ask AI ──
      var bindClick = function (id, fn) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('click', fn, { signal: ac.signal });
      };
      bindClick('search-button', function () { if (typeof openSearchModal === 'function') openSearchModal(); });
      bindClick('mobile-search-btn', function () { closeDrawer(); if (typeof openSearchModal === 'function') openSearchModal(); });
      var askAi = function () { closeDrawer(false); if (typeof window.openAiChat === 'function') window.openAiChat(); };
      bindClick('ask-ai-button', askAi);
      bindClick('mobile-ask-ai-btn', askAi);
    }

    if (!window.__searchShortcutAdded) {
      window.__searchShortcutAdded = true;
      document.addEventListener('keydown', function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
          e.preventDefault();
          if (typeof openSearchModal === 'function') openSearchModal();
          return;
        }
        // "/" opens search too (pages such as Omega troubleshooting tell readers
        // to use it), unless the reader is typing somewhere.
        if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
          var el = document.activeElement;
          var typing = el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
          var modal = document.getElementById('search-modal');
          var searchOpen = modal && modal.style.display === 'flex';
          if (!typing && !searchOpen && typeof openSearchModal === 'function') {
            e.preventDefault();
            openSearchModal();
          }
        }
      });
    }

    setupHeader();
    if (!window.__headerListenersReady) {
      window.__headerListenersReady = true;
      document.addEventListener('astro:page-load', setupHeader);
      document.addEventListener('astro:before-swap', function () { closeDrawer(false); });
    }

    // GitHub star counter for the page's repository: fetches the live count and caches it for an hour. A
    // failure (the API allows 60 unauthenticated requests an hour per IP) is
    // cached too, and leaves only the GitHub icon: no placeholder count.
    function formatStars(count) {
      if (count >= 1000) {
        return (count / 1000).toFixed(count >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
      }
      return String(count);
    }

    async function loadGitHubStars() {
      const targets = document.querySelectorAll('[data-github-stars]');
      if (!targets.length) return;
      // The repository behind this page (see githubRepoFor); each has its own cache.
      const repo = targets[0].closest('[data-github-repo]')?.getAttribute('data-github-repo') || 'future-agi/future-agi';
      const CACHE_KEY = 'gh-stars:' + repo;
      const CACHE_TTL = 60 * 60 * 1000;
      const show = (count) => targets.forEach((el) => {
        const badge = el.closest('[data-github-badge]');
        if (typeof count === 'number' && count > 0) {
          el.textContent = formatStars(count);
          el.hidden = false;
          if (badge) badge.hidden = false;
        } else if (badge) {
          badge.hidden = true;
        }
      });
      try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
          const { count, ts } = JSON.parse(cached);
          if (Date.now() - ts < CACHE_TTL) {
            show(count);
            return;
          }
        }
      } catch {}
      let count = null;
      try {
        const res = await fetch('https://api.github.com/repos/' + repo);
        if (res.ok) count = (await res.json()).stargazers_count || null;
      } catch {}
      show(count);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ count, ts: Date.now() })); } catch {}
    }
    loadGitHubStars();
    if (!window.__ghStarsListener) {
      window.__ghStarsListener = true;
      document.addEventListener('astro:page-load', loadGitHubStars);
    }
  })();
