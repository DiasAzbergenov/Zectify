"""Compatibility aliases for the security-sensitive Zectify switches."""

import os


def _opt_in(name: str) -> bool:
    """Enable only when every configured alias is exactly "1".

    Old deployments may use SPECGUARD_*. Conflicting, missing or invalid
    values never enable a wallet endpoint or paid inference.
    """
    values = [os.environ[key] for key in (f"ZECTIFY_{name}", f"SPECGUARD_{name}") if key in os.environ]
    return bool(values) and all(value == "1" for value in values)


def live_enabled() -> bool:
    return _opt_in("LIVE")


def local_review_enabled() -> bool:
    return _opt_in("LOCAL_REVIEW")
