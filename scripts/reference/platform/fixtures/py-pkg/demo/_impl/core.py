"""Implementation."""


class Thing(Exception):
    """A thing.

    Args:
        name: The name.
    """

    def __init__(self, name: str, *, strict: bool = False) -> None:
        self.name = name

    async def run(self, count: int = 1) -> "list[Thing]":
        """Run it.

        Args:
            count: How many.

        Returns:
            The things.

        Raises:
            ValueError: When count is negative.
        """
        return []


def helper(x: int) -> int:
    """Double x."""
    return x * 2


def gather(first: str, *items: int, limit: int = 3, **options: str) -> None:
    """Gather items (e.g. numbers) into a batch.

    This paragraph is not part of the summary.
    """


from dataclasses import dataclass, field  # noqa: E402
from typing import ClassVar  # noqa: E402


@dataclass
class Settings:
    """Settings."""

    name: str
    tags: list = field(default_factory=list)
    kind: ClassVar[str] = "settings"
