/**
 * The vocabulary that makes a sentence on an API page a claim about the product's user interface
 * (ui-claims.mjs checks what it finds). A UI sentence is one with a UI word or a UI shape below.
 *
 * Launch-review finding (r4 docs r3 verify4, P2; the third round of this class): the detector was a
 * closed list fitted to the verifier's plants, so 12 of 15 new, realistic UI sentences passed ("They
 * show up next to the persona name", "the search box above the persona list", "marked with a red
 * asterisk", "Hover over the label name", "Simulate -> Personas", "the Personas section"). The design
 * changed: the vocabulary is broad on purpose and needs no capitalised name, and a sentence it flags
 * that is not about the UI is listed in the reviewed `notUi` ledger of backend-evidence.json (the
 * exact sentence, its pages and why) instead of the vocabulary being narrowed to fit the pages.
 * Review handles false positives; the vocabulary does not shrink to avoid them.
 *
 * The vocabulary: every component the frontend's component library (MUI) names, in lower case
 * (avatar, badge, banner, breadcrumb, checkbox, chip, dialog, drawer, icon, menu, popover, slider,
 * snackbar, spinner, stepper, switch, tab, text field, toast, toolbar, tooltip, ...), plus screen
 * words (dashboard, page shapes, section, box, editor, bar, grid, widget, wizard, asterisk);
 * presentation verbs (shown, show up, displayed, appears, visible, hidden, highlighted, rendered,
 * drawn, greyed out, pinned, marked with, listed under); interaction verbs (click, tap, press,
 * hover, drag, scroll, pick, navigate, expand, collapse, open in, fill in, type into, see, keyboard
 * keys); spatial phrases (next to, beside, above/below the, at the top, on the left); colour words;
 * a menu path with any arrow ("Simulate -> Personas", "Settings > API Keys").
 *
 * Exempt by shape, and only these: the docs' own collapsible chrome ("Show 9 properties", "Show agent
 * properties") and the field words "display name" and "display label". Left out on purpose, because
 * the API pages use them for API behaviour: select, choose, filter, sort ("selects the next item"),
 * star (a label type; "stars" is in), expanded (an expanded object is the API's nested form; the
 * verb "expand" is in), placeholder (a prompt template variable, `column_placeholders`), list, table,
 * column, row, field, input, header, link, alert, progress, rating, window, under, in.
 */

const ALT = (...words) => words.join('|');

const COMPONENTS = ALT(
  'dashboards?', 'UI', 'user interfaces?', 'interfaces?', 'front[- ]?ends?', 'console(?!\\.\\w)', 'panels?', 'screens?',
  'buttons?', 'button groups?', 'side ?bars?', 'drawers?', 'tabs?', 'menus?', 'web app', 'in-app', 'modals?', 'dialogs?',
  'drop-?downs?', 'check ?box(?:es)?', 'combo ?box(?:es)?', 'toggle[sd]?', 'chips?', 'cards?', 'accordions?', 'avatars?',
  'backdrops?', 'badges?', 'banners?', 'breadcrumbs?', 'data ?grids?', 'pickers?', 'dividers?', 'icons?', 'navbars?',
  'toolbars?', 'bars?', 'grids?', 'popovers?', 'poppers?', 'pop-?ups?', 'radio(?: buttons?)?', 'skeletons?', 'sliders?',
  'snackbars?', 'spinners?', 'steppers?', 'switch(?:es)?', 'text ?(?:box(?:es)?|areas?|fields?)', 'toasts?',
  'tool-?tips?', 'tree ?views?', 'widgets?', 'wizards?', 'asterisks?', 'editors?', 'panes?', 'tiles?',
  'sections?', 'box(?:es)?', 'stars', 'notifications?', 'app\\.futureagi\\.com',
  // Added after the guide-page probe (sample A): words other authors use for screens.
  'navs?', 'surfaces?', 'charts?', 'radars?', 'sparklines?', 'heat-?maps?', '(?:search|multi)-?selects?',
  // Added after sample B was measured (37 of 44 at 6a40b680), from its misses.
  'canvas(?:es)?', 'explorers?', 'builders?',
);

const PRESENTATION = ALT(
  'shown', 'show(?:s|ing)?', 'display(?:s|ed|ing)?', 'appear(?:s|ed|ing)?', 'disappear(?:s|ed|ing)?', '(?:in)?visible',
  'visibility', 'hid(?:e|es|den|ing)', 'highlight(?:s|ed|ing)?', 'render(?:s|ed|ing)?', 'drawn', 'draws?',
  'gr[ae]y(?:ed)?(?: out)?', 'pinned', 'marked (?:with|in|by)', 'listed (?:under|beside|next to|above|below|alongside)',
  'bold', 'italics?', 'underlined', 'blink(?:s|ing)?', 'flash(?:es|ing)?',
);

const INTERACTION = ALT(
  'click(?:s|ed|ing)?', 'right-click', 'double-click', 'tap(?:s|ped|ping)?', 'press(?:es|ed|ing)?', 'hover(?:s|ed|ing)?',
  'drag(?:s|ged|ging)?', 'scroll(?:s|ed|ing)?', 'swipe[sd]?', 'pick(?:s|ed|ing)?', 'navigat\\w*', 'expand(?:s|ing)?',
  'collaps(?:e|es|ed|ing|ible)', 'open(?:s|ed)? (?:in|on|up|inside)', 'fill(?:s|ed)? (?:it |them )?(?:in|out)',
  'type (?:it|them) in', 'type (?:it |them )?into', 'keyboard', 'shortcuts?', 'hotkeys?', 'arrow keys?',
  '(?:Enter|Esc|Escape|Shift|Ctrl|Cmd|Space(?:bar)?) key', 'log(?:ged)? in to', 'sign(?:ed)? in to',
  '(?:cmd|ctrl|alt|shift|meta)\\s*[+/]\\s*\\w+',
);

const SPATIAL = ALT(
  'next to(?! each other)', 'beside', 'alongside', '(?:above|below|underneath) (?:the|each|every|its|their|a|an|your)',
  'at the (?:top|bottom)', 'on the (?:left|right)', '(?:top|bottom|upper|lower)[- ](?:left|right)', 'in the corner',
  'to the (?:left|right) of', 'side by side',
);

const COLOURS = ALT('red', 'yellow', 'green', 'blue', 'orange', 'purple', 'grey', 'gray', 'pink');

export const UI_WORD = new RegExp(String.raw`\b(?:${COMPONENTS}|${PRESENTATION}|${INTERACTION}|${SPATIAL}|${COLOURS})\b`, 'i');

// "see" past a sentence's first word and not inside a cross-reference "(see `personas`)".
const SEE = /(?<!^)(?<!\(\s*)\bsee[sn]?\b/i;

// UI shapes without a UI word (case matters, so these are not /i).
const UI_NOUN = String.raw`(?:page|view|form|toggle|switch|card|tab|screen|panel|table|grid|chip|button|menu|drawer|dialog|modal|picker|selector|wizard|editor|sidebar)s?`;
// A capitalised name before a UI noun: "the Labels page", "the Edit Persona page", "the Personas view".
const NAMED_UI = new RegExp(String.raw`\b((?:[A-Z][\w-]*\s+)*[A-Z][\w-]*)\s+${UI_NOUN}\b`, 'g');
// A sentence's first word is capitalised anyway: "The page this response holds", "One page of
// personas", "Current page number", "The view does not ..." name no screen.
const STARTERS = /^(?:The|A|An|One|Each|Every|This|That|These|Those|Current|Next|Previous|First|Last|Any|No|Its|Their|Your|Our|Which|What|Per|Same|Whole|Full|Single|Supports|Returns|Zero-[\w-]+|One-[\w-]+)$/;
function namedUi(bare) {
  for (const m of bare.matchAll(NAMED_UI)) {
    const words = m[1].split(/\s+/);
    if (m.index === 0 && words.length === 1 && STARTERS.test(words[0])) continue;
    // A data type or acronym is not a screen: "a JSON list", "the UUID list", "The JSON form".
    const name = words.filter((w) => !STARTERS.test(w));
    if (name.length && name.every((w) => /^[A-Z0-9]{2,}s?$/.test(w))) continue;
    return m[0];
  }
  return null;
}

export const UI_SHAPES = [
  // a menu path: "Settings > API Keys", "Profile › Keys", "Simulate -> Personas", "Evaluate => Runs"
  /\b[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*\s*(?:-+>|=+>|>|›|→|»)\s*[A-Z]/,
  // the product itself: "the app", "the Future AGI app", "our app", "in the product"
  /\b(?:the|our|Future AGI|web|mobile|desktop)\s+(?:app|product)\b(?!\s+of\b)/i,
  // "the persona page", "use the settings view", "from the labels screen" (not the next page of results)
  new RegExp(String.raw`\b(?:[Tt]he|[Tt]his|[Tt]hat|[Ee]ach|[Ee]very|[Ii]ts|[Tt]heir|[Yy]our)\s+(?!(?:next|previous|prev|first|last|same|current|following|given|requested|results?|response|whole|entire|final|initial|default|paginated|single|one|other|materialized|database)\b)[a-z][\w-]*(?:\s+[a-z][\w-]*)?\s+(?:page|view|screen|form|tab)s?\b`),
  // "open" before a name: "open Variable Mapping", "Open the Runs" (lower-case "open" threads are a status)
  /\b[Oo]pen(?:s|ing)?\s+(?:the\s+|an?\s+)?[A-Z][a-z]/,
  // Future AGI as a place: "Edit it in Future AGI" (not "Future AGI Cloud", the deployment, or its API)
  /\b(?:in|on|inside|within|from)\s+(?:the\s+)?Future AGI\b(?!\s+(?:Cloud|API|SDK|platform|backend|server|REST)\b)/,
  // a named list after "the": "The Personas list shows" (not "Comma-separated list of", "the JSON list")
  /\b[Tt]he\s+(?![A-Z0-9]{2,}s?\b)[A-Z][a-z][\w-]*(?:\s+[A-Z][\w-]*)*\s+lists?\b/,
  // the settings area of an account: "in your account settings", "workspace settings"
  /\b(?:account|profile|user|workspace|organization|org|team)\s+settings\b/i,
];

// The docs' own chrome: the label of a collapsible group of response fields ("Show 9 properties",
// "Show span entry properties"), when the words between name no UI word themselves.
const CHROME = /^Show ((?:\d+|[a-z][\w-]*)(?: [a-z][\w-]*)*) propert(?:y|ies)$/;
// Field words: a resource's "display name" or a choice's "display label" is data, not a screen.
const FIELD_WORDS = /\bdisplay\s+(?:names?|labels?)\b/gi;

/** The UI word or shape a sentence (code spans masked) names, or null. */
export function uiWordOf(sentence) {
  const chrome = CHROME.exec(sentence.trim());
  if (chrome && !UI_WORD.test(chrome[1]) && !SEE.test(` ${chrome[1]}`)) return null;
  const bare = sentence.replace(FIELD_WORDS, (m) => ' '.repeat(m.length));
  const w = UI_WORD.exec(bare) || SEE.exec(bare);
  if (w) return w[0];
  const named = namedUi(bare);
  if (named) return named.trim();
  for (const re of UI_SHAPES) {
    const m = re.exec(bare);
    if (m) return m[0].trim();
  }
  // "Settings" past the first word (a sentence that starts with it may be a heading or a field name)
  const settings = /\S\s+(Settings)\b/.exec(bare);
  return settings ? settings[1] : null;
}
