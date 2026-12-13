/**
 * The API landing page (src/pages/docs/api/index.mdx) is not an endpoint, but its authentication,
 * rate-limit and error-envelope claims are public API claims; api-contract-check.mjs runs these.
 */
import { authOf } from './backend-views.mjs';

export function checkLandingSource(source, where = 'src/pages/docs/api/index.mdx', views = null) {
  const problems = [];
  if (/all\s+api\s+endpoints\s+require\s+authentication/i.test(source)) {
    problems.push(`${where}: claims every endpoint requires API keys`);
  }
  const health = Object.values(views?.pages || {}).find((entry) => entry.endpoint === '/health/' && entry.method === 'GET');
  if (health && !authOf(health).required && !/health.*does not require/i.test(source)) {
    problems.push(`${where}: does not disclose that GET /health/ is public`);
  }
  if (/X-RateLimit-(?:Limit|Remaining|Reset)/i.test(source)) {
    problems.push(`${where}: claims X-RateLimit headers that the backend does not guarantee`);
  }
  if (/result\.code\s*(?:of|is)\s*[`"]?RATE_LIMITED/i.test(source)) {
    problems.push(`${where}: claims API-key 429 result.code RATE_LIMITED, but dataset quota refusals use top-level code rate_limited and a string result`);
  }
  if (/rate[- ]limit(?:er|ed|ing)?[\s\S]{0,160}(?:includes?|returns?|adds?|has)\s+(?:an?\s+)?Retry-After/i.test(source)) {
    problems.push(`${where}: applies the session rate-limit Retry-After response to API-key requests`);
  }
  // Ruling 138 item 3 (verify3 of r3, P3): custom_exception_handler returns DRF's None for an exception
  // that is no APIException, DRF re-raises it, and Django answers with its HTML server error. A page
  // that says errors use a JSON envelope says so for the errors the API raises, and warns of the HTML 500.
  if (/JSON envelope/i.test(source)) {
    if (/errors\s+(?:generated\s+by\s+the\s+platform|from\s+the\s+(?:platform|API))\s+use\s+a\s+JSON\s+envelope/i.test(source) || !/errors\s+the\s+API\s+raises\s+use\s+a\s+JSON\s+envelope/i.test(source)) problems.push(`${where}: says every error uses the JSON envelope; only the errors the API raises do (an exception that is no APIException reaches Django's HTML 500)`);
    if (!/HTML\s+`?500`?[^.]*content\s+type/i.test(source)) problems.push(`${where}: does not warn that an unexpected server error can return an HTML 500, so a client checks the content type before parsing JSON`);
  }
  if (/"error"\s*:\s*\{/i.test(source)) problems.push(`${where}: documents error as an object, but the backend envelope sends a string`);
  if (!/"error"\s*:\s*"/i.test(source)) problems.push(`${where}: does not document the backend error string field`);
  if (!/"status"\s*:\s*false/i.test(source) || !/"result"\s*:/i.test(source)) {
    problems.push(`${where}: error example does not show the backend status/result envelope`);
  }
  return problems;
}
