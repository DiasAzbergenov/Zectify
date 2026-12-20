"""The renamed feature switches preserve legacy opt-in and fail closed."""

import pytest

from specguard.settings import live_enabled, local_review_enabled


@pytest.mark.parametrize(
    ("suffix", "check"), [("LIVE", live_enabled), ("LOCAL_REVIEW", local_review_enabled)]
)
@pytest.mark.parametrize(
    ("new", "legacy", "enabled"),
    [
        (None, None, False),
        ("1", None, True),
        (None, "1", True),
        ("1", "1", True),
        ("0", "1", False),
        ("1", "0", False),
        ("0", None, False),
        ("", "1", False),
        ("true", None, False),
        (None, "true", False),
    ],
)
def test_opt_in_aliases(monkeypatch, suffix, check, new, legacy, enabled):
    for name, value in ((f"ZECTIFY_{suffix}", new), (f"SPECGUARD_{suffix}", legacy)):
        if value is None:
            monkeypatch.delenv(name, raising=False)
        else:
            monkeypatch.setenv(name, value)
    assert check() is enabled
