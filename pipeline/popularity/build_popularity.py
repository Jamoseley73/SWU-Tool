"""Collect Top 8 decks from Planetary Qualifiers for the card popularity page.

Reads the free swumetastats.com API and writes data/popularity/data/popularity.js.
Needs Python 3.10 or newer and nothing else.

    python pipeline/popularity/build_popularity.py
"""
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

API = "https://swumetastats.com/api/"
HERE = Path(__file__).resolve().parent
PAGE = HERE.parent.parent / "data" / "popularity"
CONFIG = HERE / "config.json"
OUTPUT = PAGE / "data" / "popularity.js"
PAUSE_SECONDS = 0.5  # be gentle with a free community site


def get(path, **params):
    """Fetch one API address, retrying when the site is briefly unavailable."""
    url = API + path + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"User-Agent": "swu-deck-workbench/0.1"})
    for attempt in range(4):
        time.sleep(PAUSE_SECONDS if attempt == 0 else 2 ** attempt * 2)
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code != 429 and error.code < 500:
                raise
            last_error = error
        except (urllib.error.URLError, TimeoutError) as error:
            last_error = error
    raise last_error


def get_all(path, key, take=100, **params):
    """Fetch every page of a list that uses skip and take."""
    items = []
    while True:
        page = get(path, skip=len(items), take=take, **params)
        items += page[key]
        if not page[key] or len(items) >= page["totalCount"]:
            return items


def get_cards(card_format):
    cards, page = [], 0
    while True:
        result = get("cards", format=card_format, type="all", page=page, pageSize=200)
        cards += result["cards"]
        page += 1
        if not result["hasMore"]:
            return cards


def current_window(boundaries, today):
    """The newest meta window that has already started."""
    started = [b for b in boundaries if b["start"][:10] <= today]
    return max(started, key=lambda b: b["start"])


def pick_events(tournaments, config, window_start):
    """Keep Planetary Qualifiers played as pure Premier inside the window."""
    excluded = {event["id"] for event in config["excluded_events"]}
    return [
        t for t in tournaments
        if t["type"] == config["event_type"]
        and t["fixedFormat"] is True
        and t["id"] not in excluded
        and t["startDate"][:10] >= window_start
    ]


def section_of(name):
    key = name.lower().replace(" ", "")
    if key in ("maindeck", "main"):
        return "main"
    if key in ("sideboard", "side"):
        return "side"
    return None  # leader and base entries


def aspects_of(text):
    return [a.strip() for a in (text or "").split(",") if a.strip()]


def base_group_label(base_card):
    """Bases with the same aspect, HP and kind share a label: 'Splash27HP' on a Command base becomes 'Command 27 HP Splash'."""
    group = (base_card or {}).get("baseGroup")
    if not group:
        return None
    match = re.fullmatch(r"([A-Za-z]+?)(\d+)HP", group)
    if not match:
        return group
    kind, hp = match.groups()
    aspect = " ".join(aspects_of(base_card.get("aspect"))) or "No aspect"
    return f"{aspect} {hp} HP" + ("" if kind == "Generic" else f" {kind}")


def picture(card):
    """The card's picture address, and the file name its small copy is saved under."""
    url = card.get("imageUrl") or ""
    stem = url.rsplit("/", 1)[-1].rsplit(".", 1)[0]
    name = re.sub(r"[^A-Za-z0-9_-]+", "_", stem)
    return {"image": f"{name}.webp" if name else "", "imageUrl": url}


def is_suspended(name, config, today):
    return any(
        s["name"].lower() == name.lower()
        and s["from"] <= today
        and (s["to"] is None or today < s["to"])
        for s in config["suspended"]
    )


def build(window, tournaments, decklists, cards, config, today):
    """Turn API records into the small data set the page needs."""
    events = pick_events(tournaments, config, window["start"][:10])
    event_index = {t["id"]: i for i, t in enumerate(events)}

    info = {}
    for card in cards:
        entry = info.setdefault(card["name"], {"card": card, "sets": []})
        code = (card.get("set") or "").upper()
        if code and code not in entry["sets"]:
            entry["sets"].append(code)

    def sets_for(name, fallback=None):
        sets = info.get(name, {}).get("sets")
        return sets or ([fallback.upper()] if fallback else [])

    def picture_for(name, fallback):
        return picture(info.get(name, {}).get("card") or fallback)

    card_rows, card_index = [], {}
    leaders, bases = {}, {}
    decks, skipped, seen = [], 0, set()

    for deck in decklists:
        event = event_index.get(deck["tournamentId"])
        standing = deck["standing"]
        if event is None or standing is None or not 1 <= standing <= 8 or deck["id"] in seen:
            continue
        seen.add(deck["id"])

        counts = {"main": {}, "side": {}}
        for item in deck["cards"]:
            section = section_of(item["section"])
            if section is None:
                continue
            name = item["cardName"]
            if name not in card_index:
                source = {**info.get(name, {}).get("card", {}), **(item.get("card") or {})}
                card_index[name] = len(card_rows)
                card_rows.append({
                    "name": name,
                    "sets": sets_for(name),
                    "type": source.get("type") or "Unknown",
                    "aspects": aspects_of(source.get("aspect")),
                    "cost": source.get("cost"),
                    **picture_for(name, source),
                    "text": source.get("frontText") or "",
                    "suspended": is_suspended(name, config, today),
                })
            i = card_index[name]
            counts[section][i] = counts[section].get(i, 0) + item["count"]

        if not deck["leaderName"] or not deck["baseName"] or not counts["main"]:
            skipped += 1  # no usable list was published for this player
            continue

        leader_card, base_card = deck.get("leaderCard") or {}, deck.get("baseCard") or {}
        leaders.setdefault(deck["leaderName"], {
            "sets": sets_for(deck["leaderName"], leader_card.get("set")),
            "aspects": aspects_of(leader_card.get("aspect")),
            **picture_for(deck["leaderName"], leader_card),
        })
        bases.setdefault(deck["baseName"], {
            "sets": sets_for(deck["baseName"], base_card.get("set")),
            "aspects": aspects_of(base_card.get("aspect")),
            "group": base_group_label(base_card),
            **picture_for(deck["baseName"], base_card),
        })
        decks.append({
            "event": event,
            "place": standing,
            "leader": deck["leaderName"],
            "base": deck["baseName"],
            "main": sorted(counts["main"].items()),
            "side": sorted(counts["side"].items()),
        })

    return {
        "window": {
            "set": window["setId"],
            "label": config["window_labels"].get(window["setId"], window["label"]),
            "start": window["start"][:10],
        },
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "skippedLists": skipped,
        "events": [
            {"name": t["name"], "date": t["startDate"][:10], "players": t["playerCount"], "meleeId": t["meleeId"]}
            for t in events
        ],
        "leaders": leaders,
        "bases": bases,
        "cards": card_rows,
        "decks": decks,
    }


def main():
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    today = date.today().isoformat()
    card_format = config["format"]

    window = current_window(get("meta-boundaries", format=card_format), today)
    dates = {"format": card_format, "startDate": window["start"][:10], "endDate": today}
    print(f"Window: {window['label']} from {dates['startDate']}")

    tournaments = get_all("tournaments", "tournaments", **dates)
    decklists = get_all("decklists", "decklists", placement="top8", **dates)
    data = build(window, tournaments, decklists, get_cards(card_format), config, today)
    if not data["decks"]:
        raise SystemExit("No Top 8 lists found, so the old data file was left alone.")

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    OUTPUT.write_text(f"window.SWU_DATA={body};\n", encoding="utf-8")

    listed = {d["event"] for d in data["decks"]}
    print(f"{len(data['decks'])} Top 8 lists from {len(listed)} of {len(data['events'])} Planetary Qualifiers")
    print(f"{len(data['cards'])} different cards, {data['skippedLists']} players without a usable list")
    for card in data["cards"]:
        if card["suspended"]:
            print(f"Suspended card found in a list and hidden on the page: {card['name']}")
        if not card["sets"]:
            print(f"No set code found: {card['name']}")


if __name__ == "__main__":
    main()
