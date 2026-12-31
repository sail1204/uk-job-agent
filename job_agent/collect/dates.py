"""Turn each source's posting date into one form."""
from datetime import datetime, timezone

FORMATS = ["%d/%m/%Y", "%a %b %d %H:%M:%S %Z %Y"]  # Reed, SuccessFactors


def day(value) -> str | None:
    """A date as "2026-12-30T00:00:00Z", or None if there is none we understand."""
    if isinstance(value, (int, float)):  # Lever counts milliseconds
        return f"{datetime.fromtimestamp(value / 1000, timezone.utc):%Y-%m-%d}T00:00:00Z"
    text = (value or "").strip()
    try:
        return f"{datetime.fromisoformat(text[:10]):%Y-%m-%d}T00:00:00Z"
    except ValueError:
        pass
    for pattern in FORMATS:
        try:
            return f"{datetime.strptime(text, pattern):%Y-%m-%d}T00:00:00Z"
        except ValueError:
            pass
    return None
