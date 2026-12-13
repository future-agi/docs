
// Presentation-only focus boundaries shared by search, navigation and the API explorer.
// Suspend lower boundaries while another overlay is open; preserve pre-existing inert states.
if (!window.__containDocsFocus) {
  var docsInertLeases = new Map();
  var docsFocusStack = [];
  function syncDocsInert() {
    var top = docsFocusStack[docsFocusStack.length - 1];
    docsInertLeases.forEach(function(original, el) {
      el.inert = original || !!(top && top.blocked.has(el));
      if (!docsFocusStack.some(function(entry) { return entry.blocked.has(el); })) docsInertLeases.delete(el);
    });
  }
  function containDocsFocus(roots) {
    roots = roots.filter(Boolean);
    var blocked = new Set();
    roots.forEach(function(root) {
      for (var node = root; node && node !== document.body; node = node.parentElement) {
        if (!node.parentElement) break;
        Array.from(node.parentElement.children).forEach(function(sibling) {
          if (roots.some(function(allowed) { return sibling === allowed || sibling.contains(allowed); })) return;
          if (/^(SCRIPT|STYLE|LINK)$/.test(sibling.tagName)) return;
          blocked.add(sibling);
        });
      }
    });
    blocked.forEach(function(el) {
      if (!docsInertLeases.has(el)) docsInertLeases.set(el, el.inert);
    });
    var token = { blocked: blocked };
    docsFocusStack.push(token);
    syncDocsInert();
    var selector = 'a[href], button, input, select, textarea, summary, [tabindex]';
    function items() {
      var all = [];
      roots.forEach(function(root) {
        if (root.matches(selector)) all.push(root);
        all.push.apply(all, root.querySelectorAll(selector));
      });
      return all.filter(function(el) {
        return el.tabIndex >= 0 && !el.disabled && !el.closest('[inert]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
      });
    }
    function top() { return docsFocusStack[docsFocusStack.length - 1] === token; }
    function keydown(e) {
      if (!top() || e.key !== 'Tab') return;
      var list = items();
      if (!list.length) { e.preventDefault(); return; }
      var at = list.indexOf(document.activeElement);
      // Roots can be disjoint (drawer + its header close button), so walk the
      // visible boundary explicitly rather than relying on background DOM order.
      var to = at < 0 ? (e.shiftKey ? list.length - 1 : 0)
        : (at + (e.shiftKey ? -1 : 1) + list.length) % list.length;
      e.preventDefault(); list[to].focus();
    }
    function focusin(e) {
      if (!top() || roots.some(function(root) { return root.contains(e.target); })) return;
      var first = items()[0]; if (first) first.focus();
    }
    document.addEventListener('keydown', keydown, true);
    document.addEventListener('focusin', focusin, true);
    var released = false;
    function release() {
      if (released) return;
      released = true;
      document.removeEventListener('keydown', keydown, true);
      document.removeEventListener('focusin', focusin, true);
      document.removeEventListener('astro:before-swap', release);
      docsFocusStack.splice(docsFocusStack.indexOf(token), 1);
      syncDocsInert();
    }
    document.addEventListener('astro:before-swap', release);
    return release;
  }
  window.__containDocsFocus = containDocsFocus;
  window.__docsFocusDepth = function () { return docsFocusStack.length; };
}

  (function () {
    // ── Mobile drawer (the sidebar slides in below lg) ──
    // While open it is a modal dialog: the page behind is inert and does not
    // scroll (global.css); focus moves into it and back to the menu button.
    var releaseDrawerFocus = null;
    function setDrawerA11y(isOpen) {
      var sidebar = document.getElementById('sidebar');
      if (releaseDrawerFocus) { releaseDrawerFocus(); releaseDrawerFocus = null; }
      if (sidebar) {
        if (isOpen) {
          sidebar.setAttribute('role', 'dialog');
          sidebar.setAttribute('aria-modal', 'true');
          sidebar.setAttribute('aria-owns', 'mobile-menu-button');
        } else {
          sidebar.removeAttribute('role');
          sidebar.removeAttribute('aria-modal');
          sidebar.removeAttribute('aria-owns');
        }
      }
      if (isOpen && sidebar) releaseDrawerFocus = window.__containDocsFocus([sidebar, document.getElementById('mobile-menu-button'), document.getElementById('sidebar-overlay')]);
    }
    function openDrawer() {
      document.documentElement.classList.add('drawer-open');
      var ov = document.getElementById('sidebar-overlay');
      if (ov) ov.classList.remove('hidden');
      var btn = document.getElementById('mobile-menu-button');
      if (btn) { btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-label', 'Close navigation'); }
      setDrawerA11y(true);
      var sidebar = document.getElementById('sidebar');
      var first = sidebar && (sidebar.querySelector('a.sidebar-link[href]') || sidebar.querySelector('a[href], button, summary'));
      if (first) first.focus();
    }
    function closeDrawer(returnFocus) {
      var wasOpen = document.documentElement.classList.contains('drawer-open');
      document.documentElement.classList.remove('drawer-open');
      var ov = document.getElementById('sidebar-overlay');
      if (ov) ov.classList.add('hidden');
      var btn = document.getElementById('mobile-menu-button');
      if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'Open navigation'); }
      setDrawerA11y(false);
      if (wasOpen && returnFocus === true && btn) btn.focus();
    }
    window.__closeDrawer = closeDrawer;

    function setupHeader() {
      closeDrawer(false);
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
        if (e.matches) {
          var menuFocused = document.activeElement === menuBtn;
          closeDrawer(false);
          var first = document.querySelector('#sidebar a.sidebar-link[href]');
          if (menuFocused && first && first.getClientRects().length) first.focus();
        }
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

  })();
