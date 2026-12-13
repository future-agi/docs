import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://docs.futureagi.com';

interface ReleaseEntry {
  title: string;
  slug: string;
  pubDate: string;
  description: string;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseReleaseNotes(): ReleaseEntry[] {
  const filePath = path.resolve('src/pages/docs/release-notes.mdx');
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf-8');
  const sections = raw.split(/^##\s+/m).slice(1);
  const entries: ReleaseEntry[] = [];

  for (const section of sections) {
    const lines = section.split('\n');
    const heading = (lines[0] || '').trim();
    const dateMatch = heading.match(/(\d{4}-\d{2}-\d{2})/);
    if (!dateMatch) continue;
    const isoDate = `${dateMatch[1]}T00:00:00.000Z`;
    const slug = heading
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');
    const bullets = lines
      .slice(1)
      .filter((l) => /^\s*-\s+\*\*/.test(l))
      .map((l) =>
        l
          .replace(/^\s*-\s+/, '')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/\*\*/g, '')
          .trim(),
      );
    const summary = bullets.slice(0, 4).join(' • ') || `Future AGI platform release notes for ${heading}.`;
    entries.push({
      title: `Future AGI Release Notes — ${heading}`,
      slug,
      pubDate: new Date(isoDate).toUTCString(),
      description: summary,
    });
  }
  return entries.slice(0, 50);
}

export const GET: APIRoute = () => {
  const entries = parseReleaseNotes();
  const lastBuildDate = entries[0]?.pubDate ?? new Date('2026-12-13T00:00:00.000Z').toUTCString();

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Future AGI Documentation Release Notes</title>
    <description>Weekly release notes and platform updates for Future AGI and Omega.</description>
    <link>${SITE}/docs/release-notes</link>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml" />
    <language>en</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
${entries.map((entry) => `    <item>
      <title>${escapeXml(entry.title)}</title>
      <link>${SITE}/docs/release-notes#${entry.slug}</link>
      <guid isPermaLink="true">${SITE}/docs/release-notes#${entry.slug}</guid>
      <description>${escapeXml(entry.description)}</description>
      <pubDate>${entry.pubDate}</pubDate>
    </item>`).join('\n')}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
