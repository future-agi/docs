"""Everything that differs between the OpenAI-compatible provider examples.

The tests, the stand-in and migration_app.py are the same in every provider folder; only this file
changes. Values are taken from the docs page and from the traceAI release named in the page.
"""

SLUG = "fireworks"  # src/pages/docs/integrations/providers/<SLUG>.mdx
# The base URL exactly as written in the page's Python recipe.
BASE_URL = "https://api.fireworks.ai/inference/v1"
# How the tests reach the local stand-in without editing the host:
#   "proxy": the recipe's https URL becomes http://<same host>, and HTTP_PROXY points at the
#            stand-in, so traceAI sees the real host while no request leaves the machine.
#   "env":   the recipe reads its base URL from BASE_URL_ENV; the test points it at the stand-in.
ROUTE = "proxy"
BASE_URL_ENV = None
# gen_ai.provider.name that traceAI-openai records for BASE_URL.
PROVIDER_LABEL = "fireworks"
# The host:port an HTTPS client dials for BASE_URL (None when the recipe uses a local server).
CONNECT_TARGET = "api.fireworks.ai:443"
KEY_ENV = "FIREWORKS_API_KEY"
MODEL_ENV = "FIREWORKS_MODEL"
# The provider-specific instrumentor the page's migration section covers.
LEGACY_PACKAGE = "traceAI-fireworks"
LEGACY_MODULE = "traceai_fireworks"
LEGACY_CLASS = "FireworksInstrumentor"
# Whether the recipe labels its client with traceai_openai.set_client_provider.
SET_CLIENT_PROVIDER = False


def legacy_kwargs(stand_in_hostport):
    """Constructor arguments for the legacy instrumentor in the migration test."""
    return {}
