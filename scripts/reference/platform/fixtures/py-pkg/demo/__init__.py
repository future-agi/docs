"""Demo package."""
from ._impl.core import Settings, Thing, gather, helper

__all__ = ["Thing", "helper", "LIMIT", "MODES", "gather", "Settings"]

LIMIT: int = 5

MODES = ("push", "pull")
