import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAnsi, stripAnsi } from './ansi.mjs';
import { duration, lastLines, parseCast, timeline } from './cast.mjs';

test('ansi spans', () => {
  assert.deepEqual(parseAnsi('a\x1b[1;32mb\x1b[0mc'), [{ text: 'a' }, { text: 'b', bold: true, fg: 'green' }, { text: 'c' }]);
  assert.equal(stripAnsi('\x1b[31mred\x1b[0m'), 'red');
});
test('cast parse, last lines, timeline', () => {
  const { events } = parseCast('{"version":2,"width":80,"height":5}\n[0.1,"o","one\\r\\ntwo\\r\\n"]\n[0.3,"o","three\\r\\n"]\n[0.4,"i","x"]');
  assert.equal(events.length, 2);
  assert.equal(duration(events), 0.3);
  assert.deepEqual(lastLines(events.map((x) => x[2]).join(''), 2), ['two', 'three']);
  const frames = timeline(events);
  assert.ok(frames[1].at > frames[0].at && frames[frames.length - 1].at >= 2.5);
  assert.throws(() => parseCast('{"version":1}'));
});
test('timeline splits one big event into steady lines', () => {
  const frames = timeline([[0.7, 'o', 'a\nb\nc\nd\n']]);
  assert.equal(frames.length, 4);
  assert.ok(frames.every((f, i) => i === 0 || f.at > frames[i - 1].at));
  assert.equal(frames.map((f) => f.text).join(''), 'a\nb\nc\nd\n');
});
