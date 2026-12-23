# SWU Popularity Database

Pick a leader or a set of aspects, add a base, then search the cards that Top 8 decks at Planetary Qualifiers are running.

- **The page:** `data/popularity/`. Open `index.html` there in a browser. The site build copies everything in `data/` as it is, so the published page is at `/popularity/`.
- **Compare your own deck:** on SWUDB, open your deck, use Export deck, then Copy Melee. On our page, use **Use copied deck**. The deck stays in your browser.
- **Update the data:** `python pipeline/popularity/build_popularity.py` (needs Python 3.10 or newer).
- **Get pictures for new cards:** `python pipeline/popularity/fetch_images.py` (needs Pillow, a free picture library: `pip install Pillow`).
- **Run the tests** (small programs that check the counting rules still work): `python -m unittest discover -s pipeline/popularity` and `node --test pipeline/popularity/stats.test.cjs pipeline/popularity/deck-import.test.cjs`.
- **Suspended cards and events to leave out:** `config.json` in this folder.

Data and aspect icons: [swumetastats.com](https://swumetastats.com). Card pictures: the official Star Wars: Unlimited card database.
