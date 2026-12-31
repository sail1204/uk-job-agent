"""Job title comes first in any ranking. The same tiers as web/lib/title-rank.ts."""
import re

NOT_PRODUCT_MANAGEMENT = re.compile(
    r"\b(control|design|designer|marketing|counsel|legal|analyst|analytics|engineer|engineering|security|operations|"
    r"sales|scientist|tax)\b", re.I)
TIERS = [re.compile(p, re.I) for p in (
    r"\b(s?vp|vice president)\b[\s,]*(of )?product\b|\bchief product\b|\bcpo\b",
    r"\bhead of (\w+ ){0,2}product\b|\bproduct (management )?director\b|\bdirector,? (of )?(\w+ )?product\b",
    r"\b(lead|principal|group)\b.*\bproduct (manager|management|owner|lead)\b|\bproduct lead\b",
    r"\bproduct (manager|management|owner)\b")]


def title_rank(title: str) -> int:
    if NOT_PRODUCT_MANAGEMENT.search(title):
        return 0
    return next((len(TIERS) - i for i, pattern in enumerate(TIERS) if pattern.search(title)), 0)
