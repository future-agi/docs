/**
 * Motion and state for the lifecycle loop (LifecycleLoop.astro).
 *
 * - The comet travels station to station and rests at each one; the failure
 *   pulse runs down the return lane as the comet goes Monitor -> Build, and
 *   Test pings when it arrives.
 * - `data-lit` is where the comet rests. `data-active` is whose panel is open:
 *   in the ring layout it follows the comet (one station every LEG_MS, long
 *   enough to read the panel) until the visitor hovers, focuses or taps a
 *   station; in the card layout it stays put until the visitor picks one, so
 *   nothing below the ring moves by itself. `data-show` (the ring's centre, and
 *   the headline through `data-loop-scope`) follows the open panel, which in the
 *   ring layout is where the comet rests until the visitor engages.
 * - Card or ring: when any panel would not fit inside the ring, `.is-card` puts
 *   the panels below it. Measured with the ring layout forced on, on resize.
 *
 * Runs on every page load (the site uses view transitions) and stops before the
 * page is swapped out. It pauses off-screen, in a hidden tab, behind the pause
 * button, and never runs under prefers-reduced-motion.
 */
type Stage = 'build' | 'test' | 'deploy' | 'monitor';
const STAGES: Stage[] = ['build', 'test', 'deploy', 'monitor'];
const LEG_MS = 7000; // one station to the next, including the rest
const DWELL = 0.76; // share of a leg spent resting at the station
const FIRST_MOVE_MS = 2200; // the first move starts once the ring has drawn itself
let teardown: (() => void) | undefined;

function ease(u: number) {
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function init() {
  const root = document.querySelector<HTMLElement>('[data-loop]');
  if (root?.dataset.loopReady) return;
  teardown?.();
  teardown = undefined;
  if (!root) return;
  root.dataset.loopReady = '1';
  const scope = root.closest<HTMLElement>('[data-loop-scope]');
  const stage = root.querySelector<HTMLElement>('.stage');
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-panel]'));
  const comet = Array.from(root.querySelectorAll<SVGPathElement>('[data-comet] path'));
  const pulse = root.querySelector<SVGPathElement>('[data-pulse]');
  const pauseBtn = root.querySelector<HTMLButtonElement>('[data-loop-pause]');
  const pauseLabel = root.querySelector<HTMLElement>('[data-pause-label]');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const innerShare = Number(root.dataset.inner || 0) / 100;

  let engaged = false; // someone picked a station
  let card = false; // panels sit below the ring
  let paused = false;
  let onScreen = true;
  let raf = 0;
  let last: number | null = null;
  let elapsed = LEG_MS * DWELL - FIRST_MOVE_MS;
  let lastLeg = 0;
  let pingTimer = 0;
  let lit: Stage = (root.dataset.lit as Stage) || 'build';

  const render = () => {
    const active = root.dataset.active as Stage;
    // The card below the ring holds still until someone picks a station, so the
    // ring's centre and the headline show what the card shows.
    const show = engaged || card ? active : lit;
    if (root.dataset.lit !== lit) root.dataset.lit = lit;
    if (root.dataset.show !== show) root.dataset.show = show;
    if (scope && scope.dataset.lit !== show) scope.dataset.lit = show;
  };
  const setActive = (s: Stage) => {
    if (root.dataset.active !== s) root.dataset.active = s;
  };
  const place = (el: SVGPathElement, head: number) => {
    el.style.strokeDashoffset = String(Number(el.dataset.len || 0) - head);
  };

  // Ring or card: does every panel fit inside the ring's free area?
  function layout() {
    if (!stage || !panels.length) return;
    root.classList.remove('is-card');
    const open = panels.find((p) => p.dataset.panel === root.dataset.active) ?? panels[0];
    const ring = getComputedStyle(open).position === 'absolute';
    let fits = ring;
    if (ring) {
      const r = stage.clientWidth * innerShare;
      fits = panels.every((p) => {
        const halfH = p.offsetHeight / 2;
        const halfW = p.offsetWidth * 0.3; // text is centred: the corners stay empty
        return halfH * halfH + halfW * halfW <= r * r;
      });
    }
    card = !fits;
    root.classList.toggle('is-card', card && ring);
    render();
  }

  function frame(ts: number) {
    raf = 0;
    if (last !== null) elapsed += Math.min(ts - last, 200);
    last = ts;
    const t = elapsed % (LEG_MS * 4);
    const leg = Math.floor(t / LEG_MS);
    const u = (t - leg * LEG_MS) / LEG_MS;
    const m = u < DWELL ? 0 : ease((u - DWELL) / (1 - DWELL));
    const head = (leg + m) * 250;
    comet.forEach((p) => place(p, head));
    // The failure pulse runs Monitor -> Test while the comet goes Monitor -> Build.
    if (pulse) {
      const on = leg === 3 && m > 0 && m < 1;
      pulse.style.opacity = on ? '1' : '0';
      place(pulse, on ? m * 1070 : 0);
    }
    if (leg !== lastLeg) {
      if (lastLeg === 3 && leg === 0) {
        root.classList.remove('is-pinged');
        void root.offsetWidth;
        root.classList.add('is-pinged');
        window.clearTimeout(pingTimer);
        pingTimer = window.setTimeout(() => root.classList.remove('is-pinged'), 1400);
      }
      lastLeg = leg;
    }
    lit = STAGES[leg];
    if (!engaged && !card) setActive(lit);
    render();
    schedule();
  }

  function running() {
    return !paused && onScreen && !reduce.matches && !document.hidden;
  }
  function schedule() {
    if (!raf && running()) raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = null;
  }
  function sync() {
    root.classList.toggle('is-paused', paused);
    if (running()) schedule();
    else stop();
  }

  // Picking a station (hover, focus, tap, or a hint elsewhere on the page).
  const engage = () => {
    engaged = true;
    root.classList.add('is-engaged');
  };
  const choose = (s: string | undefined) => {
    if (!s || !STAGES.includes(s as Stage)) return;
    engage();
    setActive(s as Stage);
    render();
  };
  const listeners: [EventTarget, string, EventListener][] = [];
  const on = (el: EventTarget, type: string, fn: EventListener) => {
    el.addEventListener(type, fn);
    listeners.push([el, type, fn]);
  };
  // What was open when the pointer went down: Android focuses a tapped link
  // (which opens its panel) before the click arrives.
  let pointerType = '';
  let activeAtDown: string | undefined;
  root.querySelectorAll<HTMLAnchorElement>('[data-station]').forEach((n) => {
    on(n, 'pointerdown', ((e: PointerEvent) => {
      pointerType = e.pointerType;
      activeAtDown = engaged ? root.dataset.active : undefined;
    }) as EventListener);
    on(n, 'pointerenter', ((e: PointerEvent) => {
      if (e.pointerType === 'mouse') choose(n.dataset.station);
    }) as EventListener);
    on(n, 'focus', () => choose(n.dataset.station));
    // Touch has no hover: the first tap shows the station, the second opens it.
    on(n, 'click', ((e: MouseEvent) => {
      if (pointerType === 'touch' && activeAtDown !== n.dataset.station) {
        e.preventDefault();
        choose(n.dataset.station);
      }
      pointerType = '';
      activeAtDown = undefined;
    }) as EventListener);
  });
  // Focus anywhere in the panels also means someone is reading.
  on(root, 'focusin', () => {
    engage();
    render();
  });
  // Shortcuts elsewhere on the page point at their stage.
  (scope ?? document).querySelectorAll<HTMLElement>('[data-stage-hint]').forEach((el) => {
    const pick = () => choose(el.dataset.stageHint);
    on(el, 'pointerenter', pick);
    on(el, 'focus', pick);
  });

  if (pauseBtn) {
    on(pauseBtn, 'click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-pressed', String(paused));
      if (pauseLabel) pauseLabel.textContent = paused ? 'Play the lifecycle animation' : 'Pause the lifecycle animation';
      sync();
    });
  }
  const io =
    'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => {
          onScreen = entries.some((e) => e.isIntersecting);
          sync();
        })
      : undefined;
  io?.observe(root);
  const ro = 'ResizeObserver' in window && stage ? new ResizeObserver(() => layout()) : undefined;
  if (stage) ro?.observe(stage);
  layout();
  document.fonts?.ready.then(() => layout());
  on(document, 'visibilitychange', () => sync());
  const onMotion = () => sync();
  reduce.addEventListener?.('change', onMotion);

  root.classList.add('is-live');
  sync();

  teardown = () => {
    stop();
    io?.disconnect();
    ro?.disconnect();
    reduce.removeEventListener?.('change', onMotion);
    listeners.forEach(([el, type, fn]) => el.removeEventListener(type, fn));
    window.clearTimeout(pingTimer);
  };
}

init();
document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => {
  teardown?.();
  teardown = undefined;
});
