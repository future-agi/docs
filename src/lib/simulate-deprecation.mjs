// @ts-check
/**
 * One wording for the old Simulate deprecation notice. SimulateDeprecation.astro renders it on the page and
 * llms-full.txt.ts writes the same text as Markdown, so the sunset date and the list of retired features live
 * only here. Public sunset wording is fixed: "no earlier than 1 February 2027".
 */

export const SIMULATE_DEPRECATION_TITLE = 'Simulations are deprecated';

/** @param {(href: string, text: string) => string} link */
function sentences(link) {
  return [
    'Run Simulation and Scenarios, under Simulate in the sidebar, are deprecated and will be removed no earlier than 1 February 2027.',
    `Use ${link('/docs/environments', 'Environments')} and Epochs, also under Simulate, to test your agent before release; they are not affected.`,
    'Replay Sessions (Replay Calls in voice projects) in Observe, simulation from the Prompt Workbench and the simulation test mode in Evaluations are retired along with them and have no replacement.',
  ].join(' ');
}

/** HTML for the page notice. Only fixed text and one fixed internal link, so it is safe for set:html. */
export function simulateDeprecationHtml() {
  return sentences(
    (href, text) => `<a href="${href}" class="text-[var(--color-accent-primary)] underline">${text}</a>`,
  );
}

/** Markdown blockquote for /llms-full.txt, which strips JSX components. */
export function simulateDeprecationMarkdown(site = '') {
  return `\n> **${SIMULATE_DEPRECATION_TITLE}.** ${sentences((href, text) => `[${text}](${site}${href})`)}\n`;
}
