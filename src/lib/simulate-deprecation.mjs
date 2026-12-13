// @ts-check
/**
 * One wording for the old Simulate deprecation notice. SimulateDeprecation.astro renders it on the page and
 * llms-full.txt.ts writes the same text as Markdown, so the sunset date and the list of retired features live
 * only here. Public sunset wording is fixed: "no earlier than 11 December 2026".
 */

export const SIMULATE_DEPRECATION_TITLE = 'Legacy Simulate (Run Simulation and Scenarios) has been removed';

/** @param {(href: string, text: string) => string} link */
function sentences(link) {
  return [
    'Run Simulation and Scenarios, under Simulate in the sidebar, has been removed and replaced by RL Environments.',
    `Use ${link('/docs/environments', 'Environment')} (and Epochs, where your plan includes them), also under Simulate, to test your agent before release; they are not affected.`,
    'Replay Sessions (Replay Calls in voice projects) in Observe and simulation from the Prompt Workbench are retired along with them and have no replacement.',
    'The simulation test mode in Evaluations stays and shows Environment runs; runs from Run Simulation will no longer be listed there.',
  ].join(' ');
}

/** HTML for the page notice. Only fixed text and one fixed internal link, so it is safe for set:html. */
export function simulateDeprecationHtml() {
  return sentences((href, text) => `<a href="${href}">${text}</a>`);
}

/** Markdown blockquote for /llms-full.txt, which strips JSX components. */
export function simulateDeprecationMarkdown(site = '') {
  return `\n> **${SIMULATE_DEPRECATION_TITLE}.** ${sentences((href, text) => `[${text}](${site}${href})`)}\n`;
}
