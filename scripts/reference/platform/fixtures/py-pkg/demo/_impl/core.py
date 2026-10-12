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
