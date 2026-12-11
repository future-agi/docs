import type { APIRoute } from 'astro';
import fs from 'fs';
import path from 'path';

const SITE = 'https://docs.futureagi.com';

interface ReleaseEntry {
  title: string;
  href: string;
  description: string;
  pubDate: string;
}

function parseReleaseNotes(): ReleaseEntry[] {
  const releaseNotesPath = path.resolve('src/pages/docs/release-notes.mdx');
  if (!fs.existsSync(releaseNotesPath)) return [];
  const raw = fs.readFileSync(releaseNotesPath, 'utf-8');
  const entries: ReleaseEntry[] = [];
  const sections = raw.split(/^##\s+/m).slice(1);

  for (const section of sections) {
    const lines = section.split('\n');
    const heading = lines[0]?.trim() || '';
    const dateMatch = heading.match(/(\d{4}-\d{2}-\d{2})/);
    if (!dateMatch) continue;
    const isoDate = `${dateMatch[1]}T00:00:00.000Z`;
    const slug = heading
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');
    const summaryLines = lines
      .slice(1)
      .map((l) => l.trim())
      .filter((l) => l.startsWith('- '))
      .slice(0, 3)
      .map((l) => l.replace(/^- /, '').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
    const description =
      summaryLines.join(' · ') || `Future AGI platform release notes for ${heading}.`;

    entries.push({
      title: `Release Notes — ${heading}`,
      href: `/docs/release-notes#${slug}`,
      description,
      pubDate: isoDate,
    });
  }

  // Deterministic ordering by editorial date (newest first)
  entries.sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime());
  return entries.slice(0, 50);
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export const GET: APIRoute = () => {
  const entries = parseReleaseNotes();
  const latestDate = entries[0]?.pubDate || '2026-12-07T00:00:00.000Z';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Future AGI Documentation — Release Notes</title>
    <description>Dated release notes and platform updates for Future AGI.</description>
    <link>${SITE}/docs/release-notes</link>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml" />
    <language>en</language>
    <lastBuildDate>${new Date(latestDate).toUTCString()}</lastBuildDate>
${entries.map((p) => `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${SITE}${p.href}</link>
      <guid isPermaLink="true">${SITE}${p.href}</guid>
      <description>${escapeXml(p.description)}</description>
      <pubDate>${new Date(p.pubDate).toUTCString()}</pubDate>
    </item>`).join('\n')}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
