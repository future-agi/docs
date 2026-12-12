/** Static 404 help is not evidence that a reference exists or will appear later. */
export function hubMissingLinks(pathname, appBase) {
  const match = /^\/hub\/([a-z][a-z0-9-]{1,39})\/([a-z][a-z0-9-]{1,39})\/?$/.exec(pathname);
  if (!match || ['publishers', 'submit', 'makers'].includes(match[1])) return null;
  let app = null;
  try {
    const base = new URL(appBase);
    if (base.protocol === 'https:' && !base.username && !base.password && !base.search && !base.hash) app = `${String(base).replace(/\/+$/, '')}/${match[1]}/${match[2]}`;
  } catch {}
  return { search: `/hub?q=${encodeURIComponent(match[2])}`, app };
}
