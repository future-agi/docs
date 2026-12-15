// @ts-check
/**
 * One wording for the legacy Simulate notice. SimulateDeprecation.astro renders it on the page and
 * llms-full.txt.ts writes the same text as Markdown, so the removal date and the list of retired features live
 * only here. The date matches the Legacy Simulate entry on /docs/deprecations (removed 12 December 2026).
 */

export const SIMULATE_DEPRECATION_TITLE = 'Legacy: Simulate was removed';

/** @param {(href: string, text: string) => string} link */
function sentences(link) {
  return [
    `Run Simulation and Scenarios were removed from the dashboard on 12 December 2026 (see ${link('/docs/deprecations', 'Deprecations')}). Dashboard availability does not determine whether a legacy API is available.`,
    `Start new tests in ${link('/docs/environments', 'RL Environments')}, and improve an agent from a finished run with ${link('/docs/epoch', 'Epoch')}.`,
    'Replay Sessions (Replay Calls in voice projects) in Observe and simulation from the Prompt Workbench are retired along with them and have no replacement.',
    'The simulation test mode in Evaluations stays and shows Environment runs; runs from Run Simulation will no longer be listed there.',
  ].join(' ');
}

/** HTML for the page notice. Only fixed text and fixed internal links, so it is safe for set:html. */
export function simulateDeprecationHtml() {
  return sentences((href, text) => `<a href="${href}">${text}</a>`);
}

/** Markdown blockquote for /llms-full.txt, which strips JSX components. */
export function simulateDeprecationMarkdown(site = '') {
  return `\n> **${SIMULATE_DEPRECATION_TITLE}.** ${sentences((href, text) => `[${text}](${site}${href})`)}\n`;
}
