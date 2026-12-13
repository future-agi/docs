// A minimal DOM for running src/scripts/reference-ui.js in node: elements with
// attributes, children, closest / querySelectorAll on simple selectors.
export class El {
  constructor(tag, attrs = {}, kids = []) { this.tagName = tag.toUpperCase(); this.attrs = { ...attrs }; this.children = kids; this.parentElement = null; for (const k of kids) k.parentElement = this; }
  get hidden() { return 'hidden' in this.attrs; } // reflects the attribute, as in the DOM
  set hidden(v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; }
  getAttribute(n) { return n in this.attrs ? String(this.attrs[n]) : null; }
  hasAttribute(n) { return n in this.attrs; }
  setAttribute(n, v) { this.attrs[n] = String(v); }
  get classList() { return { contains: (c) => (this.attrs.class || '').split(/\s+/).includes(c) }; }
  focus() { El.focused = this; }
  set className(v) { this.attrs.class = v; }
  prepend(k) { k.parentElement = this; this.children.unshift(k); }
  matches(sel) {
    return sel.split(',').some((one) => {
      const m = one.trim().match(/^([a-z]+)?((?:[.#][\w-]+|\[[\w-]+\])*)$/i);
      if (!m) return false;
      if (m[1] && m[1].toUpperCase() !== this.tagName) return false;
      return (m[2].match(/[.#][\w-]+|\[[\w-]+\]/g) || []).every((p) => (p[0] === '.' ? this.classList.contains(p.slice(1)) : p[0] === '#' ? this.attrs.id === p.slice(1) : this.hasAttribute(p.slice(1, -1))));
    });
  }
  closest(sel) { for (let e = this; e; e = e.parentElement) if (e.matches(sel)) return e; return null; }
  querySelectorAll(sel) { const out = []; const walk = (e) => { for (const k of e.children) { if (k.matches(sel)) out.push(k); walk(k); } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
