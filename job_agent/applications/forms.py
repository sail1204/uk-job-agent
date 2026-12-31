"""Read an application form and sort its questions. Only Greenhouse publishes them.

Nothing here sends anything to an employer: it is a read of a public question list.
"""
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# Questions the person must answer on the form themselves. No agent fills these.
YOURS_ONLY = re.compile(r"consent|privacy|agree|acknowledg|gdpr|confirm (that )?you|terms|declar|certif|signature|"
                        r"gender|ethnic|race\b|racial|disab|veteran|sexual|orientation|religio|pronoun|age range|"
                        r"date of birth|criminal|conviction|transgender|socio", re.I)
# Form field name or label -> profile field. Filled by code, never sent to a model.
CONTACT = {"first_name": "firstName", "last_name": "lastName", "email": "email", "phone": "phone"}
BY_LABEL = [(r"linkedin", "linkedin"), (r"github", "github"), (r"website|portfolio", "website"),
            (r"location \(city\)|current location|city.*(live|based)|where are you (currently )?(based|located)", "city"),
            (r"notice period", "noticePeriod"), (r"salary|compensation expectation", "salary"),
            (r"current (or most recent )?(employer|company)", "employer"),
            (r"current (or most recent )?(job )?title", "jobTitle"),
            (r"sponsor", "needsSponsorship"),
            (r"(right|authori[sz]ed|eligib|permi\w+).{0,20}to work", "rightToWorkUk")]


def greenhouse_ids(job_url: str, company: str) -> tuple[str, str] | None:
    """(board, job number) for a Greenhouse job, whichever site hosts its advert."""
    companies = json.loads((ROOT / "config" / "companies.json").read_text())
    slug = next((c["slug"] for c in companies if c["name"] == company and c["source"] == "greenhouse"), None)
    number = re.search(r"(?:gh_jid=|/jobs/)(\d+)", job_url)
    return (slug, number.group(1)) if slug and number else None


# A UK status says nothing about these places.
ELSEWHERE = re.compile(r"\b(US|USA|EU)\b|(?i:united states|europe|ireland|spain|estonia|germany|france|netherlands|"
                       r"poland|portugal|india|canada|australia|singapore)")


def kind(name: str, label: str, field_type: str, options: list[str] = ()) -> tuple[str, str]:
    """("contact" | "resume" | "profile" | "yours" | "question", profile field)."""
    if name in CONTACT:
        return "contact", CONTACT[name]
    if name.startswith("resume"):
        return "resume", ""
    if YOURS_ONLY.search(label):
        return "yours", ""
    # "Do you require sponsorship?" answered with a list of statuses rather than yes or no.
    if re.search(r"sponsor|right to work|visa|immigration", label, re.I) and not ELSEWHERE.search(label) \
            and any(o.strip().lower() == "citizen" for o in options):
        return "profile", "workStatus"
    for pattern, field in BY_LABEL:
        if re.search(pattern, label, re.I):
            # A UK answer says nothing about the right to work elsewhere.
            if field in ("rightToWorkUk", "needsSponsorship") and not re.search(r"\buk\b|united kingdom|britain", label, re.I):
                return "question", ""
            return "profile", field
    return "question", ""


def parse_form(data: dict) -> list[dict]:
    fields = []
    for q in (data.get("questions") or []) + (data.get("location_questions") or []):
        parts = [f for f in q.get("fields") or [] if f.get("type") != "input_hidden"]
        if not parts:
            continue
        # A résumé or cover letter is offered as a file or as pasted text: one field is enough.
        part = parts[0]
        label = " ".join(re.sub(r"<[^>]+>", " ", q.get("label") or "").split())
        options = [v["label"] for v in part.get("values") or []][:60]
        sort, profile_field = kind(part["name"], label, part.get("type", ""), options)
        fields.append({"key": part["name"], "label": label, "required": bool(q.get("required")), "type": sort,
                       "profile": profile_field, "options": options,
                       "value": "", "source": ""})
    return fields


def fetch_form(board: str, number: str) -> list[dict]:
    url = f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs/{number}?questions=true"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "job-agent"}), timeout=20) as r:
        return parse_form(json.load(r))


def question_key(label: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", label.lower()))[:300]


def fill_known(fields: list[dict], profile: dict, saved: dict[str, str], resume_name: str) -> list[dict]:
    """Fill what is already known: profile fields, saved answers and the résumé."""
    for f in fields:
        if f["type"] == "yours" or f["value"]:
            continue
        answer = saved.get(question_key(f["label"]))
        source = "your saved answer"
        if not answer and f["profile"]:
            answer, source = profile.get(f["profile"]), "your profile"
        if not answer and f["type"] == "resume" and resume_name:
            answer, source = resume_name, "your résumé"
        if answer and f["options"]:  # a choice must be one the form offers
            answer = next((o for o in f["options"] if o.strip().lower() == answer.strip().lower()), None)
        if answer:
            f["value"], f["source"] = answer, source
    return fields


def missing(fields: list[dict]) -> list[str]:
    return [f["label"] for f in fields if f["required"] and not f["value"] and f["type"] != "yours"]
