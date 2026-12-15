// Static guard (OME-1742): Observe alert monitors deliver only Email, Slack and
// Webhook. PagerDuty is connected under AI Gateway > Connectors, and there is no
// Dynatrace sender, so the alert pages must not offer them as monitor channels.
// The Omega integration page must document the FI_TRACES_URL -> FI_BASE_URL ->
// Cloud trace-endpoint precedence.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../pages/docs/${rel}`, import.meta.url), 'utf8');

for (const rel of [
  'observe/guides/setup-alerts.mdx',
  'observe/features/alerts.mdx',
  'cookbook/quickstart/monitoring-alerts.mdx',
]) {
  test(`${rel} lists only the three monitor channels`, () => {
    const page = read(rel);
    assert.doesNotMatch(page, /five (supported )?(monitor )?channels/i);
    assert.doesNotMatch(page, /Webhook, PagerDuty, and Dynatrace/i);
    assert.doesNotMatch(page, /directly from Observe monitors/i);
    assert.doesNotMatch(page, /pagerduty_routing_key|dynatrace_(url|token|api)/i);
    assert.doesNotMatch(page, /also supports \*\*(Dynatrace|PagerDuty)\*\*/i);
    assert.match(page, /\*\*Webhook\*\*/);
  });
}

test('pagerduty.mdx does not promise delivery from Observe monitors', () => {
  const page = read('integrations/export/pagerduty.mdx');
  assert.doesNotMatch(page, /pagerduty_routing_key/);
  assert.doesNotMatch(page, /Future AGI sends an Events API v2 payload/i);
  assert.doesNotMatch(page, /PATCH \/tracer\/alerts\/<alert-id>\//);
  assert.doesNotMatch(page, /^description: "Route Future AGI Observe alert monitors/m);
  assert.match(page, /^description: .*AI Gateway > Connectors/m);
});

test('omega.mdx documents the trace endpoint precedence', () => {
  const page = read('integrations/omega.mdx');
  assert.match(page, /`FI_TRACES_URL`, then `FI_BASE_URL`, then Future AGI Cloud/);
  assert.match(page, /^\| `FI_TRACES_URL` \|/m);
  assert.match(page, /^\| `FI_BASE_URL` \|/m);
  assert.doesNotMatch(page, /Without `FI_TRACES_URL`, traces go to Future AGI Cloud/);
  assert.doesNotMatch(page, /to `<FI_BASE_URL>\/tracer\/v1\/traces`/);
});
