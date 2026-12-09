"""Run the cookbook page's Python blocks as one script.

Usage: python -I run_page.py default|private

``default`` runs the page as written. ``private`` replaces the first setup block
with the page's TraceConfig setup block, as the page tells readers to do.
"""

import re
import sys
from pathlib import Path

PAGE = (
    Path(__file__).resolve().parents[3]
    / "src/pages/docs/cookbook/quickstart/rag-retrieval-tracing.mdx"
)


def page_script(variant: str) -> str:
    blocks = re.findall(
        r"```python\n(.*?)```", PAGE.read_text(encoding="utf-8"), re.DOTALL
    )
    setup = [block for block in blocks if "register(" in block and "TraceConfig(" not in block]
    private_setup = [block for block in blocks if "TraceConfig(" in block]
    body = [block for block in blocks if "register(" not in block]
    assert len(setup) == 1, "expected one default setup block"
    assert len(private_setup) == 1, "expected one TraceConfig setup block"
    assert len(body) == 2, "expected the indexing and answering blocks"
    chosen = private_setup[0] if variant == "private" else setup[0]
    return "\n".join([chosen, *body])


def main() -> None:
    variant = sys.argv[1]
    assert variant in ("default", "private"), variant
    namespace = {"__name__": "__main__"}
    try:
        exec(compile(page_script(variant), str(PAGE), "exec"), namespace)  # noqa: S102
    finally:
        provider = namespace.get("trace_provider")
        if provider is not None:
            provider.shutdown()


if __name__ == "__main__":
    main()
