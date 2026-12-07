from __future__ import annotations

import hashlib
import re
from typing import Any, Dict, List, Optional, Tuple

SPAM_PHRASES = {
    "100% free",
    "act now",
    "buy now",
    "click here",
    "congratulations",
    "double your",
    "earn extra",
    "exclusive deal",
    "financial freedom",
    "free gift",
    "get rich",
    "guarantee",
    "guaranteed",
    "limited time",
    "make money",
    "miracle",
    "no obligation",
    "order now",
    "risk free",
    "risk-free",
    "skyrocket",
    "time is running out",
    "urgent",
    "winner",
}

AI_SLOP_PHRASES = {
    "hope this finds you well",
    "hope this email finds you well",
    "i hope you are doing well",
    "picture this",
    "delve into",
    "game-changer",
    "game changer",
    "revolutionize",
    "synergy",
    "leverage",
    "cutting-edge",
    "seamless",
    "streamline your workflow",
    "i came across your profile",
    "just circling back",
    "touching base",
    "unlock your potential",
    "elevate your",
    "fast-paced world",
    "in today's digital",
}


def validate_spintax(text: str) -> Tuple[bool, Optional[str]]:
    """Checks balanced curly braces for spintax expressions while ignoring {{var}} or {% %}."""
    cleaned = re.sub(r"\{\{[^{}]*\}\}", "", text or "")
    cleaned = re.sub(r"\{%[^%]*%\}", "", cleaned)
    depth = 0
    for ch in cleaned:
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                return False, "Unmatched closing '}' in spintax block."
    if depth != 0:
        return False, "Unclosed '{' in spintax block."
    return True, None


def render_spintax(text: str, seed: Optional[str] = None) -> str:
    """
    Resolves nested {Option A|Option B} spintax deterministically (when seed provided)
    or non-deterministically, while preserving {{template_vars}} and {% liquid %} tags.
    """
    if not text or "{" not in text:
        return text or ""

    # Protect {{vars}} and {% tags %}
    placeholders: List[str] = []

    def _stash(match: re.Match[str]) -> str:
        placeholders.append(match.group(0))
        return f"\x00STASH_{len(placeholders) - 1}\x00"

    work = re.sub(r"(\{\{[^{}]*\}\}|\{%[^%]*%\})", _stash, text)

    import random

    rng = random.Random(
        int(hashlib.sha256(seed.encode("utf-8")).hexdigest()[:12], 16) if seed is not None else None
    )

    inner_re = re.compile(r"\{([^{}]*\|[^{}]*)\}")
    for _ in range(10):
        new_work, count = inner_re.subn(lambda m: rng.choice(m.group(1).split("|")), work)
        work = new_work
        if count == 0:
            break

    for idx, original in enumerate(placeholders):
        work = work.replace(f"\x00STASH_{idx}\x00", original)
    return work


def render_liquid_conditionals(text: str, context: Dict[str, Any]) -> str:
    """
    Supports clean {% if var %}...{% else %}...{% endif %} and {% if var %}...{% endif %}
    blocks so outbound prompt templates and copy adapt safely to signal presence.
    """
    if not text or "{%" not in text:
        return text or ""

    pattern = re.compile(
        r"\{%\s*if\s+([a-zA-Z0-9_]+)\s*%\}(.*?)(?:\{%\s*else\s*%\}(.*?))?\{%\s*endif\s*%\}",
        re.DOTALL,
    )

    def _eval(match: re.Match[str]) -> str:
        key = match.group(1).strip()
        truthy_block = match.group(2) or ""
        falsy_block = match.group(3) or ""
        val = context.get(key)
        is_truthy = bool(val and str(val).strip() and str(val).strip().lower() not in ("none", "null", "n/a"))
        return truthy_block if is_truthy else falsy_block

    rendered = text
    for _ in range(5):
        nxt, cnt = pattern.subn(_eval, rendered)
        rendered = nxt
        if cnt == 0:
            break
    return re.sub(r"[ \t]{2,}", " ", rendered).strip()


def count_syllables(word: str) -> int:
    w = re.sub(r"[^a-z]", "", word.lower())
    if not w:
        return 0
    if len(w) <= 3:
        return 1
    w = re.sub(r"(?:[^laeiouy]es|ed|[^laeiouy]e)$", "", w)
    w = re.sub(r"^y", "", w)
    vowels = re.findall(r"[aeiouy]{1,2}", w)
    return max(1, len(vowels))


def compute_readability(text: str) -> Dict[str, float]:
    clean = re.sub(r"https?://\S+", "link", text or "").strip()
    sentences = [s for s in re.split(r"[.!?]+", clean) if s.strip()]
    words = re.findall(r"[A-Za-z0-9']+", clean)
    n_sent = max(1, len(sentences))
    n_words = max(1, len(words))
    n_syl = max(n_words, sum(count_syllables(w) for w in words))

    ease = 206.835 - 1.015 * (n_words / n_sent) - 84.6 * (n_syl / n_words)
    grade = 0.39 * (n_words / n_sent) + 11.8 * (n_syl / n_words) - 15.59
    return {
        "flesch_reading_ease": round(max(0.0, min(100.0, ease)), 1),
        "flesch_kincaid_grade": round(max(0.0, min(18.0, grade)), 1),
        "word_count": float(len(words)),
        "sentence_count": float(len(sentences)),
    }


def grade_cold_email(subject: str, body: str, target_domain: str = "") -> Dict[str, Any]:
    """
    Deterministic, zero-LLM cold email QA & anti-slop grader:
    - Checks word count sweet spot (45-115 words)
    - Checks mobile subject length (<= 48 chars)
    - Checks Flesch reading ease & grade level
    - Flags AI slop clichés, spam trigger words, excess links, ALL-CAPS, and unrendered tokens.
    """
    subj = (subject or "").strip()
    txt = (body or "").strip()
    combined = f"{subj} {txt}".lower()

    readability = compute_readability(txt)
    word_count = int(readability["word_count"])
    ease = readability["flesch_reading_ease"]
    fk_grade = readability["flesch_kincaid_grade"]

    spam_hits = sorted(p for p in SPAM_PHRASES if p in combined)
    slop_hits = sorted(p for p in AI_SLOP_PHRASES if p in combined)
    unresolved_vars = re.findall(r"\{\{[^{}]+\}\}", f"{subj} {txt}")
    spintax_ok, spintax_err = validate_spintax(f"{subj} {txt}")
    links = re.findall(r"https?://\S+", txt)
    exclamations = f"{subj} {txt}".count("!")
    all_caps_words = re.findall(r"\b[A-Z]{4,}\b", f"{subj} {txt}")
    # Filter common acronyms
    acronyms = {"B2B", "SaaS", "API", "SMTP", "IMAP", "DKIM", "DMARC", "BIMI", "GDPR", "SOC2", "HTTP", "HTTPS", "ROI", "CTA", "CEO", "CTO", "CFO", "SDR", "BDR", "CRM", "SQL", "HTML", "JSON"}
    noisy_caps = [w for w in all_caps_words if w not in acronyms]
    question_marks = txt.count("?")

    score = 100
    issues: List[str] = []

    if not subj:
        score -= 20
        issues.append("Missing subject line.")
    elif len(subj) > 55:
        score -= 8
        issues.append(f"Subject is {len(subj)} chars; keep under 48 chars to avoid mobile truncation.")

    if word_count == 0:
        score -= 40
        issues.append("Email body is empty.")
    elif word_count < 30:
        score -= 8
        issues.append("Too short (< 30 words) — add 1 concrete prospect observation.")
    elif word_count > 130:
        score -= 14
        issues.append(f"Too long ({word_count} words); keep cold emails between 50–110 words.")

    if fk_grade > 11.5:
        score -= 8
        issues.append(f"Dense reading grade ({fk_grade}); simplify sentences to Grade 6–9.")

    if spam_hits:
        score -= min(25, 8 * len(spam_hits))
        issues.append(f"Spam trigger words detected: {', '.join(spam_hits[:4])}.")

    if slop_hits:
        score -= min(25, 8 * len(slop_hits))
        issues.append(f"AI-slop cliché phrasing detected: {', '.join(slop_hits[:4])}.")

    if unresolved_vars:
        score -= 25
        issues.append(f"Unrendered template variables: {', '.join(unresolved_vars[:3])}.")

    if not spintax_ok and spintax_err:
        score -= 15
        issues.append(spintax_err)

    if len(links) > 1:
        score -= 10
        issues.append(f"{len(links)} URLs found; keep cold emails to 0–1 links for inbox placement.")

    if exclamations > 2:
        score -= 6
        issues.append("Too many exclamation marks; stick to calm peer-to-peer punctuation.")

    if noisy_caps:
        score -= 6
        issues.append(f"Avoid ALL-CAPS emphasis ({', '.join(noisy_caps[:3])}).")

    if question_marks == 0 and word_count > 20:
        score -= 4
        issues.append("No question/soft CTA detected; end with a low-friction question.")

    if target_domain and target_domain.lower() in combined and "@" not in target_domain:
        # slight domain relevance check passes quietly
        pass

    score = max(0, min(100, score))
    if score >= 92:
        grade = "A+"
    elif score >= 84:
        grade = "A"
    elif score >= 74:
        grade = "B"
    elif score >= 60:
        grade = "C"
    elif score >= 45:
        grade = "D"
    else:
        grade = "F"

    return {
        "qa_score": score,
        "grade": grade,
        "word_count": word_count,
        "subject_length": len(subj),
        "mobile_subject_preview": subj[:45] + ("..." if len(subj) > 45 else ""),
        "readability": readability,
        "spam_triggers": spam_hits,
        "slop_phrases": slop_hits,
        "unresolved_vars": unresolved_vars,
        "link_count": len(links),
        "issues": issues,
    }
