#!/usr/bin/env python3
"""
Builds per-language vocabulary packs (/public/vocab/<lang>.json) with 2,300+ verified
dictionary entries per language from open linguistic datasets:
  - SMenigat/thousand-most-common-words (all 15 languages + Urdu alignment)
  - hermitdave/FrequencyWords (2018 50k natural corpus frequencies)
  - FreeDict TEI dictionaries (streamed via ET.iterparse so memory stays <50MB)
  - MDBG CC-CEDICT (Chinese Simplified + Pinyin + English)
  - Garfieldnate Kengdic (Korean Hangul + English)
  - Kaikki Urdu Wiktionary dump (English -> Urdu dictionary lookup)

Usage:
  python3 scripts/generate_vocab_packs.py --prep-only
  python3 scripts/generate_vocab_packs.py --langs de fr ar
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import lzma
import os
import re
import sys
import tarfile
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = Path("/tmp/lm_dict_cache")
OUT_DIR = ROOT / "public" / "vocab"
TARGET_COUNT = 2300

ALL_LANGS = [
    "de", "fr", "ar", "es", "it", "pt", "nl", "tr",
    "ja", "ko", "ru", "zh", "sv", "no", "pl",
]

FW_CODES = {
    "de": "de", "fr": "fr", "ar": "ar", "es": "es", "it": "it",
    "pt": "pt", "nl": "nl", "tr": "tr", "ja": "ja", "ko": "ko",
    "ru": "ru", "zh": "zh_cn", "sv": "sv", "no": "no", "pl": "pl",
}

FREEDICT_PAIRS: Dict[str, List[Tuple[str, bool]]] = {
    # (pair_name, is_inverted_eng_to_target)
    "de": [("deu-eng", False)],
    "fr": [("fra-eng", False), ("eng-fra", True)],
    "ar": [("ara-eng", False)],
    "es": [("spa-eng", False), ("eng-spa", True)],
    "it": [("ita-eng", False)],
    "pt": [("por-eng", False)],
    "nl": [("nld-eng", False)],
    "tr": [("tur-eng", False), ("eng-tur", True)],
    "ja": [("jpn-eng", False)],
    "ru": [("rus-eng", False)],
    "sv": [("swe-eng", False), ("eng-swe", True)],
    "no": [("eng-nor", True)],
    "pl": [("pol-eng", False), ("eng-pol", True)],
}

UA = "LinguaMasterBuilder/2.1 (+educational-offline-academy)"


def fetch_cached(url: str, filename: str, timeout: int = 90) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    dest = CACHE_DIR / filename
    if dest.exists() and dest.stat().st_size > 100:
        return dest
    print(f"Downloading {url} -> {dest.name} ...", flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
    dest.write_bytes(data)
    return dest


def strip_ns(tag: str) -> str:
    if "}" in tag:
        return tag.split("}", 1)[1]
    return tag


def clean_text(s: Optional[str]) -> str:
    if not s:
        return ""
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"<[^>]+>", "", s).strip()
    return s


def is_clean_target_word(lang: str, word: str) -> bool:
    if not word:
        return False
    w = word.strip()
    if len(w) > 48:
        return False
    if any(ch in w for ch in "<>[]{}|\\/@#$%^*_+=~`0123456789"):
        return False
    if re.search(r"https?://|www\.", w, re.I):
        return False

    # Script isolation rules
    if lang == "ar":
        if not re.search(r"[\u0600-\u06FF]", w):
            return False
        if re.search(r"[A-Za-z\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]", w):
            return False
        return len(w) >= 2
    if lang == "ru":
        if not re.search(r"[\u0400-\u04FF]", w):
            return False
        if re.search(r"[A-Za-z\u0600-\u06FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]", w):
            return False
        return len(w) >= 2 or w.lower() in {"я", "в", "и", "к", "о", "с", "у", "а"}
    if lang == "ja":
        if not re.search(r"[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]", w):
            return False
        if re.search(r"[A-Za-z\u0600-\u06FF\u0400-\u04FF\uAC00-\uD7AF]", w):
            return False
        return len(w) >= 1
    if lang == "ko":
        if not re.search(r"[\uAC00-\uD7AF]", w):
            return False
        if re.search(r"[A-Za-z\u0600-\u06FF\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF]", w):
            return False
        return len(w) >= 1
    if lang == "zh":
        if not re.search(r"[\u4E00-\u9FFF]", w):
            return False
        if re.search(r"[A-Za-z\u0600-\u06FF\u0400-\u04FF\u3040-\u30FF\uAC00-\uD7AF]", w):
            return False
        return 1 <= len(w) <= 6

    # Latin-script European languages + Turkish: reject non-Latin scripts
    if re.search(r"[\u0600-\u06FF\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]", w):
        return False
    # Must contain at least 2 letters unless known single-letter function word
    if len(w) == 1 and w.lower() not in {"a", "o", "e", "y", "i", "à", "é", "å", "u", "w", "z"}:
        return False
    if not re.search(r"[A-Za-zÀ-ÖØ-öø-ÿĀ-žİıŞşĞğÇçÖöÜüŁłŚśŹźŻżĆćŃńĄąĘę]", w):
        return False
    # Reject obvious noisy abbreviations ending with dot or pure uppercase acronyms >= 3
    if w.endswith(".") or (len(w) >= 3 and w.isupper()):
        return False
    return True


def is_clean_english_gloss(gloss: str) -> bool:
    if not gloss:
        return False
    g = gloss.strip()
    if len(g) < 1 or len(g) > 90:
        return False
    if re.search(r"[\u0600-\u06FF\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]", g):
        return False
    if any(bad in g.lower() for bad in [
        "surname", "given name", "proper noun", "placename", "abbreviation of",
        "alternative spelling of", "alt. form", "obsolete form", "see also",
    ]):
        return False
    return bool(re.search(r"[A-Za-z]", g))


TOPIC_RULES = [
    ("Time & Numbers", r"\b(time|day|week|month|year|hour|minute|second|today|tomorrow|yesterday|morning|evening|night|number|zero|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|clock|early|late|always|never|often|soon)\b"),
    ("People & Family", r"\b(person|people|man|woman|child|children|boy|girl|family|mother|father|parent|brother|sister|friend|husband|wife|son|daughter|baby|human|neighbor|guest|teacher|student|doctor)\b"),
    ("Food & Dining", r"\b(food|water|bread|milk|coffee|tea|meat|fish|fruit|apple|egg|cheese|rice|sugar|salt|eat|drink|cook|meal|breakfast|lunch|dinner|restaurant|cup|glass|hungry|thirsty|sweet|fresh)\b"),
    ("Travel & Transport", r"\b(travel|trip|train|bus|car|plane|airport|station|ticket|road|street|city|country|hotel|map|passport|drive|walk|go|come|arrive|leave|left|right|north|south|east|west|bridge|port)\b"),
    ("Work & Study", r"\b(work|job|office|company|business|study|school|university|book|read|write|learn|exam|lesson|language|word|question|answer|letter|paper|computer|meeting|project|salary|career|law)\b"),
    ("Home & Living", r"\b(house|home|room|door|window|table|chair|bed|kitchen|garden|floor|wall|key|light|clean|open|close|live|stay|sleep|clothes|shirt|shoe|bag|buy|pay|price|money|shop)\b"),
    ("Health & Body", r"\b(body|head|hand|eye|ear|mouth|heart|blood|leg|arm|face|health|sick|pain|medicine|hospital|doctor|feel|tired|strong|healthy|breath|life|alive)\b"),
    ("Nature & Weather", r"\b(sun|moon|star|sky|rain|snow|wind|weather|water|sea|river|mountain|tree|flower|plant|animal|dog|cat|bird|fire|earth|world|cold|hot|warm|green|blue|red|white|black)\b"),
    ("Society & Culture", r"\b(music|art|film|history|culture|peace|war|government|state|law|king|church|religion|holiday|party|game|sport|news|media|freedom|right|community|public)\b"),
]


def classify_topic(english: str, pos: str) -> str:
    low = english.lower()
    for topic, pattern in TOPIC_RULES:
        if re.search(pattern, low):
            return topic
    p = pos.lower()
    if any(k in p for k in ["conj", "prep", "pron", "art", "part", "adv", "interj", "num"]):
        return "Grammar & Connectors"
    if "verb" in p or low.startswith("to "):
        return "Actions & Verbs"
    if "adj" in p:
        return "Descriptions & Qualities"
    return "Everyday Vocabulary"


def normalize_pos(raw_pos: str, english: str) -> str:
    p = raw_pos.strip().lower()
    if p in {"n", "noun", "subst", "nom", "s", "rzecz"} or "noun" in p:
        return "Noun"
    if p in {"v", "vb", "verb", "vt", "vi", "vti"} or "verb" in p or english.lower().startswith("to "):
        return "Verb"
    if p in {"adj", "a", "przym"} or "adj" in p:
        return "Adjective"
    if p in {"adv", "przysł"} or "adv" in p:
        return "Adverb"
    if p in {"prep", "prp"}:
        return "Preposition"
    if p in {"conj", "c"}:
        return "Conjunction"
    if p in {"pron", "pr"}:
        return "Pronoun"
    if p in {"num", "card"}:
        return "Number"
    if p in {"interj", "int"}:
        return "Expression"
    return "Vocabulary"


def compute_similarity(target: str, english: str, lang: str) -> str:
    if lang in {"ar", "ru", "ja", "ko", "zh"}:
        return "Low"
    t = re.sub(r"[^a-z]", "", target.lower())
    e = re.sub(r"[^a-z]", "", english.lower().split(",")[0].split(";")[0])
    if len(t) >= 3 and len(e) >= 3:
        if t == e or (t[:4] == e[:4] and abs(len(t) - len(e)) <= 3):
            return "High"
        if t[:3] == e[:3]:
            return "Medium"
    return "Low"


def build_urdu_lookup() -> Tuple[Dict[str, str], Dict[int, str]]:
    """
    Returns:
      - eng_to_ur: dictionary mapping lowercase clean English glosses -> Urdu script meaning
      - rank_to_ur: SMenigat 1..1000 rank -> Urdu script word
    Cache stored at /tmp/lm_dict_cache/ur_lookup.json for instant reloads.
    """
    ur_cache = CACHE_DIR / "ur_lookup.json"
    sm_ur_path = fetch_cached(
        "https://raw.githubusercontent.com/SMenigat/thousand-most-common-words/master/words/ur.json",
        "sm_ur.json",
    )
    sm_data = json.loads(sm_ur_path.read_text(encoding="utf-8"))
    rank_to_ur: Dict[int, str] = {}
    sm_eng_to_ur: Dict[str, str] = {}
    for row in sm_data.get("words", []):
        rank = int(row.get("rank", 0))
        ur_w = clean_text(row.get("targetWord"))
        en_w = clean_text(row.get("englishWord")).lower()
        if rank and ur_w:
            rank_to_ur[rank] = ur_w
        if en_w and ur_w and en_w not in sm_eng_to_ur:
            sm_eng_to_ur[en_w] = ur_w

    if ur_cache.exists() and ur_cache.stat().st_size > 10000:
        eng_to_ur = json.loads(ur_cache.read_text(encoding="utf-8"))
        eng_to_ur.update(sm_eng_to_ur)
        return eng_to_ur, rank_to_ur

    kaikki_path = fetch_cached(
        "https://kaikki.org/dictionary/Urdu/kaikki.org-dictionary-Urdu.jsonl",
        "kaikki_ur.jsonl",
        timeout=120,
    )
    eng_to_ur: Dict[str, str] = {}
    with open(kaikki_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                obj = json.loads(line)
            except Exception:
                continue
            word = clean_text(obj.get("word"))
            if not word or not re.search(r"[\u0600-\u06FF]", word):
                continue
            # Keep clean single/two-word Urdu headwords
            if len(word) > 40:
                continue
            for sense in obj.get("senses", []):
                for gloss in sense.get("glosses", []):
                    # Split glosses on semicolon/comma and strip parens
                    cleaned = re.sub(r"\([^)]*\)", "", gloss).strip()
                    for part in re.split(r"[;,]", cleaned):
                        key = part.strip().lower()
                        if 2 <= len(key) <= 35 and re.match(r"^[a-z][a-z\s'-]+$", key):
                            if key not in eng_to_ur:
                                eng_to_ur[key] = word
                            # Also map bare verb without leading "to "
                            if key.startswith("to "):
                                bare = key[3:].strip()
                                if bare and bare not in eng_to_ur:
                                    eng_to_ur[bare] = word

    # Add curated essential Urdu glosses for top function words & A1 vocabulary
    curated_ur = {
        "as": "جیسا / کے طور پر", "the": "ال / وہ", "a": "ایک", "an": "ایک", "and": "اور",
        "or": "یا", "but": "لیکن", "if": "اگر", "because": "کیونکہ", "so": "اس لیے / تو",
        "in": "میں", "on": "پر", "at": "پر / میں", "to": "کو / کی طرف", "from": "سے",
        "by": "کے ذریعے / پاس", "with": "کے ساتھ", "without": "کے بغیر", "for": "کے لیے",
        "of": "کا / کے / کی", "about": "کے بارے میں", "between": "درمیان", "through": "کے ذریعے",
        "i": "میں", "me": "مجھے", "my": "میرا / میری", "you": "آپ / تم", "your": "آپ کا / تمہارا",
        "he": "وہ (مذکر)", "him": "اسے (مذکر)", "his": "اس کا (مذکر)",
        "she": "وہ (مؤنث)", "her": "اس کا / اسے (مؤنث)", "it": "یہ / وہ", "its": "اس کا",
        "we": "ہم", "us": "ہمیں", "our": "ہمارا", "they": "وہ سب", "them": "انہیں", "their": "ان کا",
        "this": "یہ", "that": "وہ", "these": "یہ سب", "those": "وہ سب",
        "here": "یہاں", "there": "وہاں", "where": "کہاں", "when": "کب", "who": "کون",
        "what": "کیا", "which": "کون سا", "why": "کیوں", "how": "کیسے",
        "all": "سب", "some": "کچھ", "many": "بہت سے", "much": "بہت", "more": "مزید", "most": "سب سے زیادہ",
        "yes": "ہاں", "no": "نہیں", "not": "نہیں", "hello": "سلام", "goodbye": "خدا حافظ",
        "please": "براہ کرم", "thank you": "شکریہ", "thanks": "شکریہ", "sorry": "معاف کیجیے",
        "is": "ہے", "are": "ہیں", "was": "تھا", "were": "تھے", "be": "ہونا", "been": "رہا",
        "have": "رکھنا / پاس ہونا", "has": "رکھتا ہے", "had": "رکھتا تھا",
        "do": "کرنا", "does": "کرتا ہے", "did": "کیا",
        "will": "گا / کرے گا", "would": "کرتا", "can": "سکتا ہے", "could": "سکتا تھا",
        "may": "شاید / سکتا ہے", "should": "چاہیے", "must": "لازمی / ضروری",
        "say": "کہنا", "tell": "بتانا", "ask": "پوچھنا", "answer": "جواب دینا",
        "go": "جانا", "come": "آنا", "leave": "نکلنا / چھوڑنا", "arrive": "پہنچنا",
        "see": "دیکھنا", "look": "دیکھنا", "hear": "سننا", "listen": "سننا",
        "know": "جاننا", "think": "سوچنا", "understand": "سمجھنا", "remember": "یاد رکھنا",
        "want": "چاہنا", "need": "ضرورت ہونا", "like": "پسند کرنا", "love": "محبت کرنا",
        "make": "بنانا", "use": "استعمال کرنا", "find": "تلاش کرنا / پانا", "give": "دینا", "take": "لینا",
        "people": "لوگ", "person": "شخص", "man": "آدمی", "woman": "عورت", "child": "بچہ",
        "family": "خاندان", "friend": "دوست", "mother": "ماں", "father": "باپ",
        "water": "پانی", "food": "کھانا", "bread": "روٹی", "coffee": "کافی", "tea": "چائے",
        "house": "گھر", "home": "گھر", "room": "کمرہ", "book": "کتاب", "school": "اسکول",
        "university": "یونیورسٹی", "work": "کام", "job": "نوکری", "city": "شہر", "country": "ملک",
        "world": "دنیا", "day": "دن", "night": "رات", "morning": "صبح", "evening": "شام",
        "today": "آج", "tomorrow": "کل (آنے والا)", "yesterday": "کل (گزرا ہوا)",
        "time": "وقت", "hour": "گھنٹہ", "week": "ہفتہ", "month": "مہینہ", "year": "سال",
        "money": "پیسہ", "name": "نام", "word": "لفظ", "language": "زبان", "way": "راستہ / طریقہ",
        "good": "اچھا", "bad": "برا", "big": "بڑا", "small": "چھوٹا", "new": "نیا", "old": "پرانا",
        "long": "لمبا", "short": "چھوٹا / مختصر", "high": "اونچا", "low": "نیچا",
        "eat": "کھانا", "drink": "پینا", "speak": "بولنا", "read": "پڑھنا", "write": "لکھنا",
        "learn": "سیکھنا", "sleep": "سونا", "live": "رہنا / جینا", "help": "مدد کرنا",
        "one": "ایک", "two": "دو", "three": "تین", "four": "چار", "five": "پانچ",
    }
    eng_to_ur.update(curated_ur)
    ur_cache.write_text(json.dumps(eng_to_ur, ensure_ascii=False), encoding="utf-8")
    eng_to_ur.update(sm_eng_to_ur)
    print(f"Urdu lookup ready: {len(eng_to_ur)} English->Urdu entries", flush=True)
    return eng_to_ur, rank_to_ur


def lookup_urdu(eng: str, eng_to_ur: Dict[str, str], sm_rank_ur: Optional[str] = None) -> str:
    # Note: Do NOT use rank alignment across languages; always translate via English gloss.
    candidates = []
    raw_clean = re.sub(r"\([^)]*\)", "", eng).strip().lower()
    for part in re.split(r"[;,/]", raw_clean):
        p = part.strip()
        if p:
            candidates.append(p)
            if p.startswith("to "):
                candidates.append(p[3:].strip())
    for c in candidates:
        if c in eng_to_ur:
            return eng_to_ur[c]
    # Try matching first significant English token
    first_chunk = candidates[0] if candidates else ""
    words = [w for w in first_chunk.split() if len(w) > 2]
    for w in words[:2]:
        if w in eng_to_ur:
            return eng_to_ur[w]
    primary = eng.split(";")[0].split(",")[0].strip()
    return f"انگریزی مفہوم: {primary}"


def load_frequency_map(lang: str) -> Dict[str, int]:
    fw_code = FW_CODES[lang]
    path: Optional[Path] = None
    for year in ("2018", "2016"):
        url = f"https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/{year}/{fw_code}/{fw_code}_50k.txt"
        try:
            path = fetch_cached(url, f"fw_{lang}_50k.txt")
            break
        except Exception:
            continue
    if path is None:
        print(f"  Notice: FrequencyWords unavailable for {lang}; using dictionary & SMenigat ordering.", flush=True)
        return {}
    ranks: Dict[str, int] = {}
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        for idx, line in enumerate(f, start=1):
            parts = line.strip().split()
            if not parts:
                continue
            w = parts[0].strip().lower()
            if w and w not in ranks:
                ranks[w] = idx
    return ranks


ENGLISH_FUNCTION_LEAKS = {
    "i", "the", "a", "an", "and", "or", "but", "as", "is", "are", "was", "were",
    "be", "been", "to", "of", "on", "at", "by", "for", "with", "from", "this",
    "that", "he", "she", "it", "we", "they", "his", "her", "their", "our", "your",
    "have", "has", "had", "do", "does", "did", "will", "would", "can", "could",
}


def load_smenigat_words(lang: str, rank_to_ur: Dict[int, str]) -> List[dict]:
    url = f"https://raw.githubusercontent.com/SMenigat/thousand-most-common-words/master/words/{lang}.json"
    path = fetch_cached(url, f"sm_{lang}.json")
    data = json.loads(path.read_text(encoding="utf-8"))
    out = []
    for row in data.get("words", []):
        rank = int(row.get("rank", 999))
        target = clean_text(row.get("targetWord"))
        english = clean_text(row.get("englishWord"))
        # Skip rows where machine-translated SMenigat left the English word untranslated
        if target.lower() == english.lower() and english.lower() in ENGLISH_FUNCTION_LEAKS:
            continue
        # Reject capital English pronoun 'I' inside Latin target words unless genuine lowercase particle
        if target == "I":
            continue
        if is_clean_target_word(lang, target) and is_clean_english_gloss(english):
            out.append({
                "word": target,
                "english": english,
                "ur_hint": None,
                "ipa": "",
                "pos": "Vocabulary",
                "gender": "",
                "sm_rank": rank,
            })
    return out


def get_freedict_index() -> dict:
    path = fetch_cached("https://freedict.org/freedict-database.json", "freedict_db.json")
    return json.loads(path.read_text(encoding="utf-8"))


def find_freedict_src_url(index: list, pair_name: str) -> Optional[str]:
    for entry in index:
        if entry.get("name") == pair_name:
            for rel in entry.get("releases", []):
                if rel.get("platform") == "src":
                    return rel.get("URL")
    return None


def parse_freedict_pair_streaming(lang: str, pair_name: str, inverted: bool, index: list) -> List[dict]:
    url = find_freedict_src_url(index, pair_name)
    if not url:
        print(f"  Warning: FreeDict src missing for {pair_name}", flush=True)
        return []
    archive_path = fetch_cached(url, f"fd_{pair_name}.tar.xz", timeout=180)
    results: List[dict] = []

    with lzma.open(archive_path, "rb") as xz_f:
        with tarfile.open(fileobj=xz_f, mode="r|*") as tf:
            for member in tf:
                if not member.name.endswith(".tei"):
                    continue
                tei_stream = tf.extractfile(member)
                if tei_stream is None:
                    continue
                # Stream-parse TEI XML with ET.iterparse and clear every <entry> immediately!
                for event, elem in ET.iterparse(tei_stream, events=("end",)):
                    if strip_ns(elem.tag) != "entry":
                        continue
                    try:
                        # Extract <form>/<orth> and <pron>
                        orth = ""
                        pron = ""
                        reading_kana = ""
                        pos_raw = ""
                        gen_raw = ""
                        quotes: List[str] = []

                        for child in elem:
                            ctag = strip_ns(child.tag)
                            if ctag == "form":
                                ftype = child.attrib.get("type", "")
                                if ftype == "r_ele":
                                    for sub in child:
                                        if strip_ns(sub.tag) == "orth" and sub.text and not reading_kana:
                                            reading_kana = clean_text(sub.text)
                                else:
                                    for sub in child:
                                        stag = strip_ns(sub.tag)
                                        if stag == "orth" and sub.text and not orth:
                                            orth = clean_text(sub.text)
                                        elif stag == "pron" and sub.text and not pron:
                                            pron = clean_text(sub.text)
                            elif ctag == "gramGrp":
                                for sub in child:
                                    stag = strip_ns(sub.tag)
                                    if stag == "pos" and sub.text and not pos_raw:
                                        pos_raw = clean_text(sub.text)
                                    elif stag == "gen" and sub.text and not gen_raw:
                                        gen_raw = clean_text(sub.text)
                            elif ctag == "sense":
                                for sub in child.iter():
                                    stag = strip_ns(sub.tag)
                                    if stag == "quote" and sub.text:
                                        q = clean_text(sub.text)
                                        if q:
                                            quotes.append(q)
                                    elif stag == "note" and sub.attrib.get("type") == "pos" and sub.text and not pos_raw:
                                        pos_raw = clean_text(sub.text)
                                    elif stag == "pos" and sub.text and not pos_raw:
                                        pos_raw = clean_text(sub.text)
                                    elif stag == "gen" and sub.text and not gen_raw:
                                        gen_raw = clean_text(sub.text)

                        # Skip proper nouns
                        if pos_raw.lower() in {"pn", "propn", "proper noun", "n.pr."}:
                            continue

                        if not orth or not quotes:
                            continue

                        if inverted:
                            # Headword is English, quotes are target-language translations.
                            # NEVER copy English pron IPA onto target-language words!
                            eng_gloss = orth
                            if not is_clean_english_gloss(eng_gloss):
                                continue
                            for q in quotes[:2]:
                                for sub_q in re.split(r"[;,]", q):
                                    cand = clean_text(re.sub(r"\([^)]*\)", "", sub_q))
                                    if is_clean_target_word(lang, cand):
                                        results.append({
                                            "word": cand,
                                            "english": eng_gloss,
                                            "ipa": "",
                                            "pos": pos_raw or "Vocabulary",
                                            "gender": "",
                                        })
                        else:
                            # Headword is target language
                            if not is_clean_target_word(lang, orth):
                                continue
                            clean_quotes = [
                                q for q in quotes if is_clean_english_gloss(q)
                            ]
                            if not clean_quotes:
                                continue
                            eng_gloss = "; ".join(clean_quotes[:2])
                            results.append({
                                "word": orth,
                                "english": eng_gloss,
                                "ipa": reading_kana if (lang == "ja" and reading_kana) else pron,
                                "pos": pos_raw or "Vocabulary",
                                "gender": gen_raw,
                            })
                    finally:
                        elem.clear()
                break
    print(f"  Parsed FreeDict {pair_name}: {len(results)} candidate records", flush=True)
    return results


def parse_cedict() -> List[dict]:
    path = fetch_cached(
        "https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz",
        "cedict.txt.gz",
        timeout=120,
    )
    results: List[dict] = []
    # Tone marks converter from numbered pinyin
    tone_map = {
        "a": "āáǎàa", "e": "ēéěèe", "i": "īíǐìi",
        "o": "ōóǒòo", "u": "ūúǔùu", "v": "ǖǘǚǜü",
    }

    def num_to_tone(syll: str) -> str:
        m = re.match(r"^([a-zA-Z:]+)([1-5])$", syll.replace("u:", "v"))
        if not m:
            return syll.replace("u:", "ü")
        base, tone = m.group(1).lower(), int(m.group(2))
        if tone == 5:
            return base.replace("v", "ü")
        idx_vowel = -1
        for ch in ["a", "e"]:
            if ch in base:
                idx_vowel = base.index(ch)
                break
        if idx_vowel == -1 and "ou" in base:
            idx_vowel = base.index("o")
        if idx_vowel == -1:
            for i in range(len(base) - 1, -1, -1):
                if base[i] in tone_map:
                    idx_vowel = i
                    break
        if idx_vowel == -1:
            return base.replace("v", "ü")
        vch = base[idx_vowel]
        toned = tone_map[vch][tone - 1]
        return (base[:idx_vowel] + toned + base[idx_vowel + 1:]).replace("v", "ü")

    with gzip.open(path, "rt", encoding="utf-8", errors="ignore") as f:
        for line in f:
            if not line or line.startswith("#"):
                continue
            m = re.match(r"^\S+\s+(\S+)\s+\[([^\]]+)\]\s+/(.+)/\s*$", line.strip())
            if not m:
                continue
            simp, raw_py, defs = m.group(1), m.group(2), m.group(3)
            if not is_clean_target_word("zh", simp):
                continue
            def_parts = [d.strip() for d in defs.split("/") if d.strip()]
            # Skip proper names / surnames / variants
            clean_defs = [
                re.sub(r"CL:[^;]+", "", d).strip()
                for d in def_parts
                if not re.match(r"^(surname|variant of|old variant|see |used in )", d, re.I)
            ]
            clean_defs = [d for d in clean_defs if is_clean_english_gloss(d)]
            if not clean_defs:
                continue
            pinyin = " ".join(num_to_tone(s) for s in raw_py.split())
            results.append({
                "word": simp,
                "english": "; ".join(clean_defs[:2]),
                "ipa": pinyin,
                "pos": "Vocabulary",
                "gender": "",
            })
    print(f"  Parsed CC-CEDICT zh: {len(results)} candidate records", flush=True)
    return results


def parse_kengdic() -> List[dict]:
    path = fetch_cached(
        "https://raw.githubusercontent.com/garfieldnate/kengdic/master/kengdic.tsv",
        "kengdic.tsv",
        timeout=120,
    )
    results: List[dict] = []
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        header = f.readline()
        for line in f:
            cols = line.rstrip("\n").split("\t")
            if len(cols) < 4:
                continue
            surface = clean_text(cols[1])
            gloss = clean_text(cols[3])
            level_raw = clean_text(cols[4]) if len(cols) > 4 else ""
            if not is_clean_target_word("ko", surface) or not is_clean_english_gloss(gloss):
                continue
            if gloss.lower().startswith(("cf.", "see ")):
                continue
            results.append({
                "word": surface,
                "english": gloss,
                "ipa": "",
                "pos": "Vocabulary",
                "gender": "",
                "k_level": level_raw,
            })
    print(f"  Parsed Kengdic ko: {len(results)} candidate records", flush=True)
    return results


def build_language_pack(lang: str, fd_index: list, eng_to_ur: Dict[str, str], rank_to_ur: Dict[int, str]) -> int:
    print(f"\n=== Building pack for [{lang}] ===", flush=True)
    fw_ranks = load_frequency_map(lang)
    sm_items = load_smenigat_words(lang, rank_to_ur)

    dict_items: List[dict] = []
    if lang == "zh":
        dict_items.extend(parse_cedict())
    elif lang == "ko":
        dict_items.extend(parse_kengdic())

    for pair_name, inverted in FREEDICT_PAIRS.get(lang, []):
        dict_items.extend(parse_freedict_pair_streaming(lang, pair_name, inverted, fd_index))

    # Build lookup of best dictionary metadata by lowercased target word
    dict_by_word: Dict[str, List[dict]] = {}
    for item in dict_items:
        key = item["word"].strip().lower()
        dict_by_word.setdefault(key, []).append(item)

    merged_candidates: List[dict] = []
    seen_words: set = set()

    # Priority 1: SMenigat top 1000 words enriched with dictionary IPA/POS/gender + corpus freq
    for sm in sm_items:
        w_key = sm["word"].strip().lower()
        if w_key in seen_words:
            continue
        seen_words.add(w_key)
        d_matches = dict_by_word.get(w_key, [])
        ipa = next((m["ipa"] for m in d_matches if m.get("ipa")), "")
        pos = next((m["pos"] for m in d_matches if m.get("pos") and m["pos"] != "Vocabulary"), sm["pos"])
        gender = next((m["gender"] for m in d_matches if m.get("gender")), "")
        fw_rank = fw_ranks.get(w_key, sm["sm_rank"] * 4)
        merged_candidates.append({
            "word": sm["word"],
            "english": sm["english"],
            "ur_hint": sm.get("ur_hint"),
            "ipa": ipa,
            "pos": pos,
            "gender": gender,
            "sort_score": (0, min(sm["sm_rank"], fw_rank), len(sm["word"])),
            "freq_rank": fw_rank,
        })

    # Priority 2: High-frequency dictionary words present in FrequencyWords corpus
    freq_dict_entries: List[dict] = []
    other_dict_entries: List[dict] = []
    for w_key, matches in dict_by_word.items():
        if w_key in seen_words:
            continue
        best = max(matches, key=lambda m: (1 if m.get("ipa") else 0, 1 if m.get("gender") else 0, -len(m["english"])))
        fw_rank = fw_ranks.get(w_key)
        rec = {
            "word": best["word"],
            "english": best["english"],
            "ur_hint": None,
            "ipa": best.get("ipa", ""),
            "pos": best.get("pos", "Vocabulary"),
            "gender": best.get("gender", ""),
            "freq_rank": fw_rank if fw_rank is not None else 25000 + len(best["word"]) * 100,
        }
        if fw_rank is not None:
            rec["sort_score"] = (1, fw_rank, len(best["word"]))
            freq_dict_entries.append(rec)
        else:
            # Prefer clean single/short words with IPA or shorter glosses
            rec["sort_score"] = (2, 0 if best.get("ipa") else 1, len(best["word"]), len(best["english"]))
            other_dict_entries.append(rec)

    freq_dict_entries.sort(key=lambda x: x["sort_score"])
    other_dict_entries.sort(key=lambda x: x["sort_score"])

    merged_candidates.extend(freq_dict_entries)
    if len(merged_candidates) < TARGET_COUNT + 400:
        merged_candidates.extend(other_dict_entries)

    # Final deduplication (unique word lowercase & clean glosses)
    final_entries: List[dict] = []
    used_keys: set = set()
    for idx_cand, cand in enumerate(merged_candidates):
        w = cand["word"].strip()
        wl = w.lower()
        if wl in used_keys:
            continue
        if not is_clean_target_word(lang, w):
            continue
        eng = clean_text(cand["english"])
        if not is_clean_english_gloss(eng):
            continue
        used_keys.add(wl)

        n_idx = len(final_entries)
        if n_idx < 600:
            cefr = "A1"
            diff = "Core"
        elif n_idx < 1200:
            cefr = "A2"
            diff = "Core"
        elif n_idx < 1800:
            cefr = "B1"
            diff = "Intermediate"
        else:
            cefr = "B2"
            diff = "Advanced"

        pos = normalize_pos(cand.get("pos", "Vocabulary"), eng)
        topic = classify_topic(eng, pos)
        gender = cand.get("gender") or None
        ur = lookup_urdu(eng, eng_to_ur, cand.get("ur_hint"))
        ipa = cand.get("ipa", "")

        entry = {
            "id": f"{lang}-pack-{n_idx + 1:04d}",
            "languageId": lang,
            "word": w,
            "meaningEn": eng,
            "meaningUr": ur,
            "pronunciation": ipa if ipa else w,
            "ipa": ipa,
            "partOfSpeech": pos,
            "cefrLevel": cefr,
            "topic": topic,
            "difficulty": diff,
            "similarityToEnglish": compute_similarity(w, eng, lang),
            "frequencyRank": n_idx + 1,
            "exampleSentence": "",
            "exampleTranslationEn": "",
            "exampleTranslationUr": "",
            "synonyms": [],
            "antonyms": [],
            "relatedWords": [],
            "commonMistakeEn": "",
            "commonMistakeUr": "",
        }
        if gender:
            entry["gender"] = gender
        final_entries.append(entry)
        if len(final_entries) >= TARGET_COUNT:
            break

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_file = OUT_DIR / f"{lang}.json"
    payload = {
        "schemaVersion": 2,
        "languageId": lang,
        "count": len(final_entries),
        "sources": [
            "SMenigat/thousand-most-common-words",
            "hermitdave/FrequencyWords",
            "Kaikki Urdu Dictionary",
            "CC-CEDICT" if lang == "zh" else ("Kengdic" if lang == "ko" else "FreeDict TEI"),
        ],
        "vocabulary": final_entries,
    }
    out_file.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = out_file.stat().st_size // 1024
    print(f"  Saved {out_file.name}: {len(final_entries)} entries ({size_kb} KB)", flush=True)
    return len(final_entries)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--prep-only", action="store_true", help="Pre-cache shared Urdu lookup and FreeDict index only")
    parser.add_argument("--langs", nargs="+", default=ALL_LANGS, help="Language IDs to generate")
    args = parser.parse_args()

    fd_index = get_freedict_index()
    eng_to_ur, rank_to_ur = build_urdu_lookup()

    if args.prep_only:
        print("Prep cache complete.", flush=True)
        return 0

    for lang in args.langs:
        if lang not in ALL_LANGS:
            print(f"Skipping unknown lang {lang}", file=sys.stderr)
            continue
        count = build_language_pack(lang, fd_index, eng_to_ur, rank_to_ur)
        if count < 2000:
            print(f"ERROR: {lang} produced only {count} (<2000) words!", file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
