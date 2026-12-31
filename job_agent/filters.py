"""Plain rules: is a job in the UK, and is it a senior product role?"""
import re

COUNTRY = re.compile(r"\b(uk|gb|united kingdom|great britain|northern ireland|scotland)\b"
                     r"|(?<!new )\bengland\b|(?<!south )\bwales\b", re.I)
# Feeds often give only a town.
TOWNS = re.compile(r"\b(" + "|".join("""
    aberdeen|basingstoke|bath|belfast|birmingham|bournemouth|bracknell|brighton|bristol|cambridge|cardiff|
    chelmsford|cheltenham|coventry|crawley|croydon|derby|dundee|edinburgh|exeter|farnborough|glasgow|
    gloucester|guildford|harlow|ipswich|leeds|leicester|liverpool|london|luton|maidenhead|manchester|
    middlesbrough|milton keynes|newcastle|northampton|norwich|nottingham|oxford|peterborough|plymouth|
    poole|portsmouth|preston|reading|salford|sheffield|slough|solihull|southampton|st albans|stevenage|
    stockport|sunderland|swansea|swindon|uxbridge|warrington|watford|woking|wolverhampton
""".replace("\n", "").replace("    ", "").split("|")) + r")\b|(?<!new )\byork\b", re.I)
# Places abroad that share a name with a British town.
ELSEWHERE = re.compile(r"\b(ontario|canada|australia|nsw|new zealand|usa|us|united states|al|alabama|ct|connecticut|"
                       r"ma|massachusetts|nh|new hampshire|nj|new jersey|oh|ohio|pa|pennsylvania|va|virginia)\b", re.I)

LEADER = r"(head|director|vp|svp|vice president|chief|lead|principal|group)"
SENIOR_PRODUCT = re.compile(
    rf"\b{LEADER}\b[\s,]+(of\s+)?(\w+\s+){{0,2}}product\b"       # Head of Product, Lead AI Product Manager
    rf"|\bproduct\s+(management\s+)?{LEADER}\b"                   # Product Director, Product Lead
    rf"|\bproduct\s+manage(r|ment)\b.*\b(head|director|vp|lead|principal)\b"
    rf"|\bchief product officer\b|\bcpo\b", re.I)
NOT_PRODUCT_MANAGEMENT = re.compile(
    r"\b(design|designer|marketing|events?|counsel|legal|analyst|analytics|engineer|engineering|"
    r"security|operations|support specialist|sales|recruit\w*|scientist|research|writer|content)\b", re.I)


def in_uk(locations: list[str]) -> bool:
    """True if any one listed location is in the UK, including UK remote."""
    for text in locations:
        for place in re.split(r"[;|/]|\bor\b", text or ""):
            if COUNTRY.search(place) or (TOWNS.search(place) and not ELSEWHERE.search(place)):
                return True
    return False


def is_senior_product(title: str) -> bool:
    return bool(SENIOR_PRODUCT.search(title)) and not NOT_PRODUCT_MANAGEMENT.search(title)
