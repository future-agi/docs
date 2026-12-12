/** asciicast v2 reading for the player. */
import { stripAnsi } from './ansi.mjs';

export function parseCast(text) {
  const lines = String(text).split('\n').filter((line) => line.trim() !== '');
  if (lines.length === 0) throw new Error('empty recording');
  const header = JSON.parse(lines[0]);
  if (header.version !== 2) throw new Error('not asciicast v2');
  const events = lines.slice(1).map((line) => JSON.parse(line)).filter((event) => event[1] === 'o');
  return { header, events };
}

/** Text shown at `seconds` (events at or before it). */
export const textAt = (events, seconds) => events.filter((event) => event[0] <= seconds).map((event) => event[2]).join('');
export const fullText = (events) => events.map((event) => event[2]).join('');
export const duration = (events) => (events.length === 0 ? 0 : events[events.length - 1][0]);

/** The last `count` non-empty lines of a recording, escapes stripped, CRLF as LF. */
export function lastLines(text, count = 8) {
  const lines = stripAnsi(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').map((line) => line.replace(/\s+$/, '')).filter((line) => line !== '');
  return lines.slice(-count);
}

/**
 * Playback timeline: each event's text is split into lines, shown `gap` seconds apart (a steady typing rhythm,
 * so a capture whose events share one timestamp still plays line by line). The recording's own gaps are kept
 * when longer. The whole replay lasts at least `min` and at most `max` seconds. Returns [{ at, text }].
 */
export function timeline(events, { gap = 0.14, min = 2.5, max = 14 } = {}) {
  const out = [];
  let at = 0;
  let previous = 0;
  for (const [t, , text] of events) {
    const parts = String(text).match(/[^\n]*\n|[^\n]+$/g) ?? [String(text)];
    parts.forEach((part, i) => {
      at += Math.max(gap, i === 0 ? t - previous : 0);
      out.push({ at, text: part });
    });
    previous = t;
  }
  const scale = at > 0 && at < min ? min / at : at > max ? max / at : 1;
  return out.map((frame) => ({ at: frame.at * scale, text: frame.text }));
}
