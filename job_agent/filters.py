"""Plain rules: is a job near London, and is it a senior product role?"""
import re

NEARBY = ["london", "reading", "slough", "cambridge", "oxford", "guildford", "croydon",
          "watford", "st albans", "uxbridge", "woking", "maidenhead"]
UK_REMOTE = re.compile(r"\bremote\b.*\b(uk|united kingdom|england)\b|\b(uk|united kingdom|england)\b.*\bremote\b", re.I)
# Places that share a name with a town near London.
ELSEWHERE = re.compile(r"\b(ontario|canada|usa|us|united states|ma|massachusetts|oh|ohio|pa|new zealand)\b", re.I)

LEADER = r"(head|director|vp|svp|vice president|chief|lead|principal|group)"
SENIOR_PRODUCT = re.compile(
    rf"\b{LEADER}\b[\s,]+(of\s+)?(\w+\s+){{0,2}}product\b"       # Head of Product, Lead AI Product Manager
    rf"|\bproduct\s+(management\s+)?{LEADER}\b"                   # Product Director, Product Lead
    rf"|\bproduct\s+manage(r|ment)\b.*\b(head|director|vp|lead|principal)\b"
    rf"|\bchief product officer\b|\bcpo\b", re.I)
NOT_PRODUCT_MANAGEMENT = re.compile(
    r"\b(design|designer|marketing|events?|counsel|legal|analyst|analytics|engineer|engineering|"
    r"security|operations|support specialist|sales|recruit\w*|scientist|research|writer|content)\b", re.I)


def near_london(locations: list[str]) -> bool:
    """True if any one listed location is London, a nearby town, or remote within the UK."""
    for text in locations:
        for place in re.split(r"[;|/]|\bor\b", text or ""):
            if UK_REMOTE.search(place):
                return True
            low = place.lower()
            if any(re.search(rf"\b{t}\b", low) for t in NEARBY) and not ELSEWHERE.search(place):
                return True
    return False


def is_senior_product(title: str) -> bool:
    return bool(SENIOR_PRODUCT.search(title)) and not NOT_PRODUCT_MANAGEMENT.search(title)
