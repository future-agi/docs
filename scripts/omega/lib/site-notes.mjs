// Normalize the pricing summary in the hosted provider package reference.
const RATES = 'Standard (default): $0.0014/vCPU-h + $0.0011/GiB-h; Performance (dedicated): $0.0045/vCPU-h + $0.0020/GiB-h; GPU extra';
const PREVIOUS = /\$0\.(?:048|030?)\/vCPU-h \+ \$0\.(?:015|008)\/GiB-h RAM \+ GPU/g;

export function applySiteNotes(slug, text, stats) {
  if (slug !== 'reference/packages/sandbox-hosted-provider') return text;
  const updated = text.replace(PREVIOUS, () => RATES);
  if (updated !== text) stats?.siteNotes.applied.push(slug);
  return updated;
}
