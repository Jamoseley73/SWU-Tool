import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_popularity as bp

CONFIG = {
    "event_type": "Planetary Qualifier",
    "window_labels": {},
    "excluded_events": [{"id": 3, "reason": "test"}],
    "suspended": [{"name": "Neel | The Cutest Boy", "from": "2026-11-09", "to": "2027-01-10"}],
}
WINDOW = {"setId": "IC27", "label": "Icons 2027", "start": "2026-11-27", "end": None}


def event(id, **changes):
    return {"id": id, "name": f"PQ {id}", "startDate": "2026-12-05T00:00:00Z", "playerCount": 40,
            "meleeId": id * 10, "type": "Planetary Qualifier", "fixedFormat": True, **changes}


def deck(id, tournament=1, standing=1, cards=None):
    return {"id": id, "tournamentId": tournament, "standing": standing,
            "leaderName": "Bossk | Cruel Hunter", "baseName": "Dune Sea",
            "leaderCard": {"aspect": "Command, Villainy", "set": "law"},
            "baseCard": {"aspect": "Vigilance", "set": "law", "baseGroup": "Generic30HP"},
            "cards": cards if cards is not None else [
                {"section": "Leader", "cardName": "Bossk | Cruel Hunter", "count": 1, "card": None},
                {"section": "MainDeck", "cardName": "Open Fire", "count": 2, "card": {"type": "Event", "cost": 3}},
                {"section": "main", "cardName": "Open Fire", "count": 1, "card": None},
                {"section": "Sideboard", "cardName": "Open Fire", "count": 1, "card": None},
            ]}


def build(events, decks, cards=()):
    return bp.build(WINDOW, events, decks, cards, CONFIG, "2026-12-23")


class Events(unittest.TestCase):
    def test_only_pure_premier_planetary_qualifiers_in_the_window(self):
        events = [event(1), event(2, type="Sector Qualifier"), event(3), event(4, fixedFormat=False),
                  event(5, startDate="2026-11-26T00:00:00Z"), event(6, fixedFormat=None)]
        self.assertEqual([e["id"] for e in bp.pick_events(events, CONFIG, "2026-11-27")], [1])

    def test_current_window_ignores_future_ones(self):
        future = {**WINDOW, "setId": "SKY", "start": "2027-02-12"}
        old = {**WINDOW, "setId": "HMW", "start": "2026-11-09"}
        self.assertEqual(bp.current_window([future, WINDOW, old], "2026-12-23")["setId"], "IC27")


class Decks(unittest.TestCase):
    def test_counts_and_sections(self):
        result = build([event(1)], [deck(1)])
        self.assertEqual(result["decks"][0]["main"], [(0, 3)])
        self.assertEqual(result["decks"][0]["side"], [(0, 1)])
        self.assertEqual([c["name"] for c in result["cards"]], ["Open Fire"])

    def test_drops_non_top8_other_events_and_duplicates(self):
        decks = [deck(1), deck(1), deck(2, standing=9), deck(3, standing=None), deck(4, tournament=99)]
        self.assertEqual(len(build([event(1)], decks)["decks"]), 1)

    def test_players_without_a_list_are_counted_not_used(self):
        result = build([event(1)], [deck(1, cards=[])])
        self.assertEqual((result["decks"], result["skippedLists"]), ([], 1))

    def test_reprints_keep_every_set_code(self):
        cards = [{"name": "Open Fire", "set": "sor"}, {"name": "Open Fire", "set": "ic27"}]
        self.assertEqual(build([event(1)], [deck(1)], cards)["cards"][0]["sets"], ["SOR", "IC27"])


class Labels(unittest.TestCase):
    def test_base_group(self):
        self.assertEqual(bp.base_group_label({"aspect": "Vigilance", "baseGroup": "Generic30HP"}), "Vigilance 30 HP")
        self.assertEqual(bp.base_group_label({"aspect": "Command", "baseGroup": "Splash27HP"}), "Command 27 HP Splash")
        self.assertEqual(bp.base_group_label({"aspect": "Cunning", "baseGroup": "Data Vault"}), "Data Vault")
        self.assertIsNone(bp.base_group_label({"aspect": "Command", "baseGroup": None}))

    def test_picture_file_names_are_safe(self):
        self.assertEqual(bp.picture({"imageUrl": "https://x.test//0401_EN_R2 D2%C3_96.png"})["image"], "0401_EN_R2_D2_C3_96.webp")
        self.assertEqual(bp.picture({"imageUrl": None})["image"], "")

    def test_suspension_dates(self):
        name = "Neel | The Cutest Boy"
        self.assertFalse(bp.is_suspended(name, CONFIG, "2026-11-08"))
        self.assertTrue(bp.is_suspended(name, CONFIG, "2026-11-09"))
        self.assertFalse(bp.is_suspended(name, CONFIG, "2027-01-10"))


if __name__ == "__main__":
    unittest.main()
