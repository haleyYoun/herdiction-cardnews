"""Generate one herdiction card-news deck (content.json) with Claude.

Usage: python src/generate.py monday|wednesday|friday [--date YYYY-MM-DD]
Writes posts/<date>/content.json and caption.txt. <date> is the upload day.
"""
import argparse
import datetime as dt
import glob
import json
import os
import sys
from zoneinfo import ZoneInfo

import anthropic

MODEL = "claude-opus-5-5"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KST = ZoneInfo("Asia/Seoul")
client = anthropic.Anthropic()

VOICE = """You write for @herdiction, a Korean Instagram account that teaches trendy, natural English to
Korean women in their 20s-30s ("english for the girlies"). Tagline: "trends, translated. no gatekeeping."

Voice rules:
- Korean text is casual 반말, warm and witty, like a smart friend in a group chat. Short sentences. ㅋㅋ and
  emoji are fine but sparing. Never textbook tone, never 존댓말.
- English examples must sound like real native speakers texting in 2026: lowercase is fine, abbreviations
  like bc / ngl / fr only when natural. No cringe, no outdated slang.
- Every English line gets a natural Korean translation (not word-for-word).
- IPA in slashes, plus a Korean pronunciation guide like 게잇ㅌ-킵.
- Inline emphasis: wrap 1-3 words in *single asterisks* for pink italic (English headlines only), and
  **double asterisks** for pink bold (numbers or the key word inside Korean text or chat bubbles).
- Keep text short enough to fit an Instagram card: obey the length limits given.
- Facts must be accurate. Do not invent quotes from real, named people or real accounts.
"""

DAY_BRIEF = {
    "wednesday": "Daily, natural everyday English: one theme (a mood, a season, a situation like texting, "
    "dating, cafe, weather, feelings) and 4 expressions or words that fit it, ranked or contrasted so the "
    "reader learns the nuance between them. Situations should feel like real life in Korea right now "
    f"(season: {{season}}).",
    "friday": "Business / work English for young professionals: one workplace theme (Slack messages, "
    "meetings, emails, pushing back politely, asking for help, small talk with a foreign boss) and 4 "
    "expressions that make someone sound fluent and confident at work. Show the awkward Korean-English "
    "version vs the natural one in the tip where useful. Chat bubbles are Slack/Teams-style messages.",
}


def season_of(d: dt.date) -> str:
    return {12: "winter", 1: "winter", 2: "winter", 3: "spring", 4: "spring", 5: "spring",
            6: "summer", 7: "summer", 8: "summer"}.get(d.month, "autumn")


def history(limit: int = 30) -> str:
    seen = []
    for path in sorted(glob.glob(os.path.join(ROOT, "posts", "*", "content.json")))[-limit:]:
        try:
            c = json.load(open(path, encoding="utf-8"))
            seen.append(f"- {os.path.basename(os.path.dirname(path))} ({c.get('day')}): {', '.join(c.get('keywords', []))}")
        except Exception:
            pass
    return "\n".join(seen) or "(none yet)"


def S(props: dict, required=None) -> dict:
    return {"type": "object", "properties": props, "required": required or list(props), "additionalProperties": False}


STR = {"type": "string"}
def ARR(item): return {"type": "array", "items": item}

BUBBLE = S({"side": {"type": "string", "enum": ["left", "right"]}, "en": STR, "ko": STR})

MONDAY_SCHEMA = S({
    "keywords": ARR(STR),
    "source_name": STR, "source_url": STR,
    "cover": S({"headline_en": STR, "sub_ko": STR, "big_word": STR}),
    "trend": S({"banner": STR, "title_en": STR, "body_ko": STR,
                "quote": S({"name": STR, "handle": STR, "text_en": STR, "text_ko": STR})}),
    "word": S({"word": STR, "pos": STR, "ipa": STR, "pron_ko": STR, "meaning_ko": STR, "nuance_ko": STR, "definition_en": STR}),
    "context": S({"bubbles": ARR(BUBBLE), "notes": ARR(STR)}),
    "nuance": S({"left": STR, "right": STR, "body_ko": STR, "example_en": STR, "example_ko": STR}),
    "bonus": S({"title_en": STR, "items": ARR(S({"term": STR, "desc_ko": STR, "nuance_ko": STR, "example_en": STR, "example_ko": STR}))}),
    "takeaway": S({"line_en": STR, "line_ko": STR}),
    "save": S({"line_en": STR, "line_ko": STR}),
    "caption": STR, "hashtags": ARR(STR),
})

WEEKDAY_SCHEMA = S({
    "keywords": ARR(STR),
    "title_en": STR, "sub_ko": STR,
    "expressions": ARR(S({"word": STR, "ko_short": STR, "ipa": STR, "pron_ko": STR, "meaning_ko": STR,
                          "chip_sub": STR, "bubbles": ARR(BUBBLE), "tip_ko": STR})),
    "list_label": STR, "list_title_en": STR, "list_rows_ko": ARR(STR), "list_footer_ko": STR,
    "outro_big": STR, "outro_line_ko": STR,
    "caption": STR, "hashtags": ARR(STR),
})

MONDAY_LIMITS = """Length limits (hard): cover.headline_en <= 70 chars with one *emphasis*; cover.sub_ko <= 30 chars;
cover.big_word = the key word/phrase in its viral form, 1-2 words, <= 11 chars, may end with ? or !;
trend.banner = 2-5 word ALL CAPS hook; trend.title_en <= 45 chars with one *emphasis*;
trend.body_ko 3-4 sentences, <= 170 chars, put key numbers in **bold**;
trend.quote = one representative reaction from the internet: generic name (e.g. "the group chat",
"film twitter", "every office worker") and a handle like "@internet · 2d", never a real person;
text_en <= 110 chars, the key word in **bold**;
word.meaning_ko <= 18 chars; word.nuance_ko <= 40 chars; word.definition_en <= 80 chars;
context.bubbles exactly 3 (left, right, left), each en <= 60 chars, use the word in **bold** once;
context.notes exactly 3 short slang/grammar notes (<= 40 chars each, format "term: 설명");
nuance.left/right: two short phrases (<= 14 chars each) contrasting what the word is NOT vs IS;
nuance.body_ko <= 110 chars; nuance.example_en <= 40 chars;
bonus.title_en <= 32 chars ("words all over *the discourse*" style); bonus.items exactly 2 other related
trendy words/phrases, desc_ko <= 45 chars, nuance_ko <= 30, example_en <= 45;
takeaway.line_en <= 40 chars, a punchy moral using the word; save.line_en <= 50 chars with *emphasis*,
save.line_ko <= 30 chars.
caption: Korean, 1-2 lines hook + one line crediting the source ("출처: <source_name>"), no hashtags.
hashtags: 12-15 tags mixing Korean (#영어공부 #영어표현 #트렌드영어) and topic tags, without '#'.
keywords: the main word plus the 2 bonus terms."""

WEEKDAY_LIMITS = """Length limits (hard): title_en 1-3 words (like "Heat forecast"), <= 16 chars;
sub_ko <= 26 chars, a hook question; expressions exactly 4. For each: word <= 12 chars (1-2 words);
ko_short <= 14 chars; meaning_ko <= 20 chars; chip_sub = tiny context label like "seoul · now" or
"slack · 9:12am" (<= 16 chars); bubbles exactly 2 (left then right), en <= 70 chars, ko natural;
the expression appears in the right bubble; tip_ko 2 lines separated by \\n, <= 70 chars total,
with the key idea in **bold**.
list_label: tiny ALL CAPS label like "SUMMER HEAT · 4 WORDS"; list_title_en: 3-4 lowercase words on two lines
separated by \\n (like "so which\\none is it"); list_rows_ko exactly 4, one per expression in order, each a
<= 18 char Korean situation ("땀이 안 멈추면"); list_footer_ko <= 22 chars, a save/screenshot nudge.
outro_big: the boring basic word/phrase people overuse instead (like "it's hot"), <= 9 chars.
outro_line_ko: 2 lines separated by \\n, <= 60 chars total.
caption: Korean, 2-3 short lines with a mood hook, no hashtags. hashtags: 12-15 tags without '#'.
keywords: the 4 expressions."""


def call(**kw):
    """Streaming call with server-side refusal fallback; continues paused server-tool turns."""
    messages = kw.pop("messages")
    container = None
    for _ in range(6):
        extra = {"container": container} if container else {}
        with client.beta.messages.stream(
            model=MODEL, max_tokens=32000, messages=messages,
            thinking={"type": "adaptive"},
            betas=["server-side-fallback-2026-07-01"], fallbacks="default",
            **extra, **kw,
        ) as stream:
            msg = stream.get_final_message()
        if getattr(msg, "container", None):
            container = msg.container.id
        if msg.stop_reason == "pause_turn":
            messages = messages + [{"role": "assistant", "content": msg.content}]
            continue
        if msg.stop_reason == "refusal":
            sys.exit(f"Claude declined the request: {msg.stop_details}")
        return msg
    sys.exit("server tool turn did not finish")


def text_of(msg) -> str:
    return "".join(b.text for b in msg.content if b.type == "text")


def research_news(today: dt.date) -> str:
    prompt = f"""Today is {today.isoformat()} (Korea). Find the single hottest English-speaking internet / pop-culture
news story or viral discourse of the past 7 days that young Korean women would care about (celebrities,
movies, music, fashion, beauty, tech, viral TikTok/X discourse). It must come with a fun, current English
slang word or expression that people are actually using about it (like "gatekeep", "delulu", "aura farming").
Avoid politics, tragedies, crime, and anything already covered:
{history()}

Use web search. Verify the key facts and numbers in at least 2 reputable sources.
Reply with a research brief in English: the story, 3-5 verified facts with numbers, the main slang word and
how people use it about this story, 2 more related trendy words, and the best source name + URL."""
    msg = call(messages=[{"role": "user", "content": prompt}],
               tools=[{"type": "web_search_20260318", "name": "web_search", "max_uses": 8}],
               output_config={"effort": "high"})
    return text_of(msg)


def structured(prompt: str, schema: dict) -> dict:
    msg = call(messages=[{"role": "user", "content": prompt}],
               output_config={"effort": "high", "format": {"type": "json_schema", "schema": schema}})
    return json.loads(text_of(msg))


def monday(today: dt.date) -> dict:
    brief = research_news(today)
    c = structured(f"""{VOICE}
Make this Monday's "hot news + word" carousel from the research brief below. Use only facts from the brief.

RESEARCH BRIEF:
{brief}

{MONDAY_LIMITS}""", MONDAY_SCHEMA)
    slides = [
        {"type": "cover", **c["cover"]},
        {"type": "trend", **c["trend"]},
        {"type": "word", **c["word"]},
        {"type": "context", **c["context"]},
        {"type": "nuance", **c["nuance"]},
        {"type": "bonus", **c["bonus"]},
        {"type": "takeaway", **c["takeaway"]},
        {"type": "save", **c["save"]},
    ]
    return {**c, "slides": slides}


def weekday(day: str, today: dt.date) -> dict:
    c = structured(f"""{VOICE}
Make this {day.capitalize()}'s carousel. {DAY_BRIEF[day].format(season=season_of(today))}
Today is {today.isoformat()}. Do not repeat these past keywords:
{history()}

{WEEKDAY_LIMITS}""", WEEKDAY_SCHEMA)
    ex = c["expressions"][:4]
    slides = [{"type": "title", "title_en": c["title_en"], "sub_ko": c["sub_ko"],
               "items": [{"word": e["word"], "ko": e["ko_short"]} for e in ex]}]
    slides += [{"type": "expression", "chip_title": e["word"].upper(), **e} for e in ex]
    slides.append({"type": "list", "label": c["list_label"], "title_en": c["list_title_en"],
                   "rows": [{"ko": k, "word": e["word"], "pron_ko": e["pron_ko"]}
                            for k, e in zip(c["list_rows_ko"], ex)],
                   "footer_ko": c["list_footer_ko"]})
    slides.append({"type": "outro", "big": c["outro_big"], "line_ko": c["outro_line_ko"]})
    return {**c, "slides": slides}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("day", choices=["monday", "wednesday", "friday"])
    ap.add_argument("--date", help="upload date YYYY-MM-DD (default: tomorrow in KST)")
    a = ap.parse_args()
    upload = dt.date.fromisoformat(a.date) if a.date else (dt.datetime.now(KST) + dt.timedelta(days=1)).date()
    today = dt.datetime.now(KST).date()
    content = monday(today) if a.day == "monday" else weekday(a.day, today)
    content.update(day=a.day, date=upload.isoformat(), model=MODEL)
    out = os.path.join(ROOT, "posts", upload.isoformat())
    os.makedirs(out, exist_ok=True)
    json.dump(content, open(os.path.join(out, "content.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    tags = " ".join("#" + t.lstrip("#").replace(" ", "") for t in content.get("hashtags", []))
    with open(os.path.join(out, "caption.txt"), "w", encoding="utf-8") as f:
        f.write(content["caption"].strip() + "\n\n" + tags + "\n")
    print(out)


if __name__ == "__main__":
    main()
