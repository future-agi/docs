/**
 * Whether the body Try it's Send put on the wire matches its page: every key at every level is one
 * the page documents there or one its sample has (plus the hidden fields, at the top level), every
 * list keeps its sample's items, every number and boolean keeps its type, and nothing the reader did
 * not leave out goes missing: a required field, or a sample value with no ParamField of its own (the
 * keys of a free-form object such as value.rating), which the explorer shows rather than offers in
 * its optional picker. An optional documented field may be left out: it starts in the picker.
 *
 * site-chrome/send-body.mjs (check A4) runs it on what every API page's Send sends in a browser.
 * Launch-review findings (r4 docs r3 verify2): create-score sent value {} and bulk-create-scores sent
 * scores [] (P3 5c); bulk-create-scores then sent a top-level value {} read from its item fields.
 */
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (v) => !(v === '' || v === null || v === undefined);

/**
 * compareSentBody(sample, sent, documented, hidden) -> problems (strings).
 *   documented  { 'dotted.path': { required } }: the page's body ParamFields; a list's item fields
 *               are under the list's own path (scores.label_id).
 */
export function compareSentBody(sample, sent, documented = {}, hidden = {}) {
  const problems = [];
  const walk = (where, s, v) => {
    const name = where || 'the body';
    if (Array.isArray(s)) {
      if (!Array.isArray(v)) { problems.push(`${name} is ${JSON.stringify(v)}, not a list`); return; }
      if (v.length !== s.length) problems.push(`${name}: the sample has ${s.length} item(s), Send sent ${v.length}`);
      s.forEach((item, i) => { if (i < v.length) walk(where, item, v[i]); });
      return;
    }
    if (!isObject(s)) {
      if ((typeof s === 'number' || typeof s === 'boolean') && typeof v !== typeof s) problems.push(`${name} is ${JSON.stringify(v)}, the sample's ${typeof s} is ${JSON.stringify(s)}`);
      return;
    }
    if (!isObject(v)) { problems.push(`${name} is ${JSON.stringify(v)}, not an object`); return; }
    const at = (k) => (where ? `${where}.${k}` : k);
    for (const [k, sv] of Object.entries(s)) {
      const meta = documented[at(k)];
      if (k in v) walk(at(k), sv, v[k]);
      else if (meta ? meta.required : filled(sv)) problems.push(`Send left out ${at(k)}`);
    }
    for (const k of Object.keys(v)) {
      if (k in s || documented[at(k)] || (!where && k in hidden)) continue;
      problems.push(`Send added ${at(k)}, which the page does not document there`);
    }
  };
  walk('', sample ?? {}, sent ?? {});
  return problems;
}
