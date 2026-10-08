/** Browser helpers shared by the hub pages: tabs, copy buttons, the cast player and card previews. */
import { parseAnsi } from './ansi.mjs';
import { fullText, lastLines, parseCast, timeline } from './cast.mjs';

export function initCopy(root = document) {
  root.querySelectorAll('[data-copy]').forEach((button) => {
    if (button.dataset.bound) return;
    button.dataset.bound = '1';
    button.addEventListener('click', async () => {
      const source = button.dataset.copy;
      const isFile = source.startsWith('#');
      // File and manifest copies are byte-for-byte; only inline commands are trimmed.
      const text = isFile ? document.querySelector(source)?.textContent ?? '' : source.trim();
      try { await navigator.clipboard.writeText(text); } catch {
        const area = Object.assign(document.createElement('textarea'), { value: text });
        document.body.append(area); area.select(); document.execCommand('copy'); area.remove();
      }
      const label = button.querySelector('[data-label]') ?? button;
      const before = label.dataset.original ?? label.textContent;
      label.dataset.original = before;
      label.textContent = 'Copied';
      button.setAttribute('data-copied', '');
      setTimeout(() => { label.textContent = before; button.removeAttribute('data-copied'); }, 1600);
    });
  });
}

/** role=tablist groups: <div data-tabs><div role=tablist><button role=tab aria-controls=ID>…</div><div role=tabpanel id=ID>… */
export function initTabs(root = document) {
  root.querySelectorAll('[data-tabs]').forEach((group) => {
    const tabs = [...group.querySelectorAll(':scope > [role=tablist] > [role=tab]')];
    const select = (tab, focus) => {
      tabs.forEach((other) => {
        const on = other === tab;
        other.setAttribute('aria-selected', String(on));
        other.tabIndex = on ? 0 : -1;
        const panel = group.querySelector(`#${other.getAttribute('aria-controls')}`);
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', (event) => {
        const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (move) { event.preventDefault(); select(tabs[(index + move + tabs.length) % tabs.length], true); }
        if (event.key === 'Home') { event.preventDefault(); select(tabs[0], true); }
        if (event.key === 'End') { event.preventDefault(); select(tabs[tabs.length - 1], true); }
      });
    });
  });
}

const COLORS = { black: '#6e7681', red: '#ff7b72', green: '#7ee787', yellow: '#e3b341', blue: '#79c0ff', magenta: '#d2a8ff', cyan: '#56d4dd', white: '#e6edf3' };
export function paint(target, text) {
  target.textContent = '';
  for (const span of parseAnsi(text.replace(/\r\n/g, '\n').replace(/\r/g, ''))) {
    const node = document.createElement('span');
    node.textContent = span.text;
    const color = span.fg?.replace('bright-', '');
    if (color) node.style.color = COLORS[color];
    if (span.bold) node.style.fontWeight = '700';
    if (span.dim) node.style.opacity = '.7';
    if (span.italic) node.style.fontStyle = 'italic';
    if (span.underline) node.style.textDecoration = 'underline';
    target.append(node);
  }
}

/** The animated replay of a recording. Nothing here is a live run; reduced motion shows the final frame. */
export async function initCast(player) {
  const screen = player.querySelector('[data-screen]');
  const play = player.querySelector('[data-play]');
  const speed = player.querySelector('[data-speed]');
  const skip = player.querySelector('[data-skip]');
  const restart = player.querySelector('[data-restart]');
  const copy = player.querySelector('[data-copytext]');
  let frames = [];
  let events = [];
  try {
    const response = await fetch(player.dataset.cast);
    ({ events } = parseCast(await response.text()));
    frames = timeline(events);
  } catch {
    screen.textContent = 'The recording could not be loaded.';
    return;
  }
  const final = fullText(events);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let index = 0, rate = 1, timer = null, playing = false;
  const shown = () => frames.slice(0, index).map((frame) => frame.text).join('');
  const draw = () => { paint(screen, shown()); screen.scrollTop = screen.scrollHeight; };
  const setPlaying = (on) => { playing = on; play.textContent = on ? 'Pause' : (index >= frames.length ? 'Replay' : 'Play'); play.setAttribute('aria-pressed', String(on)); };
  const tick = () => {
    if (!playing) return;
    if (index >= frames.length) return setPlaying(false);
    index += 1; draw();
    if (index >= frames.length) return setPlaying(false);
    timer = setTimeout(tick, ((frames[index].at - frames[index - 1].at) * 1000) / rate);
  };
  const start = () => { if (index >= frames.length) index = 0; draw(); setPlaying(true); timer = setTimeout(tick, 250 / rate); };
  const stop = () => { clearTimeout(timer); setPlaying(false); };
  play.addEventListener('click', () => (playing ? stop() : start()));
  speed.addEventListener('click', () => { rate = rate === 1 ? 2 : 1; speed.textContent = `${rate}x`; speed.setAttribute('aria-label', `Playback speed ${rate}x`); });
  skip.addEventListener('click', () => { stop(); index = frames.length; draw(); setPlaying(false); });
  restart.addEventListener('click', () => { stop(); index = 0; start(); });
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(lastLines(final, 10_000).join('\n')); } catch {}
    copy.textContent = 'Copied'; setTimeout(() => (copy.textContent = 'Copy text'), 1600);
  });
  if (reduce) { index = frames.length; draw(); setPlaying(false); return; }
  paint(screen, '');
  new IntersectionObserver((items, observer) => { if (items.some((item) => item.isIntersecting)) { observer.disconnect(); start(); } }).observe(player);
}

/** Hover/focus on a card cover types the last lines of the recording over it (fine pointers, motion allowed). */
export function initCardPreviews(root = document) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('[data-preview-cast]').forEach((cover) => {
    let loaded = null, typing = null;
    const term = cover.querySelector('[data-preview]');
    const show = async () => {
      if (!loaded) loaded = fetch(cover.dataset.previewCast).then((r) => r.text()).then((t) => lastLines(fullText(parseCast(t).events), 8)).catch(() => []);
      const lines = await loaded;
      if (lines.length === 0) return;
      term.hidden = false;
      let i = 0;
      term.textContent = '';
      clearInterval(typing);
      typing = setInterval(() => { term.textContent = lines.slice(0, ++i).join('\n'); if (i >= lines.length) clearInterval(typing); }, 120);
    };
    const hide = () => { clearInterval(typing); term.hidden = true; };
    const card = cover.closest('[data-card]');
    card.addEventListener('pointerenter', show);
    card.addEventListener('focusin', show);
    card.addEventListener('pointerleave', hide);
    card.addEventListener('focusout', hide);
  });
}
