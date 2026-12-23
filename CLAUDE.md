# SWU Deck Workbench: Project Guide for Claude Code

Claude Code reads this file automatically at the start of every session in this folder.

## Who you're working with

- The owner (Jacob) is new to programming. Explain every programming term in plain words, in parentheses, the first time you use it.
- No advanced statistics terms without a plain explanation.
- The owner is an experienced competitive Star Wars: Unlimited (SWU) player. Use competitive terms freely.
- Whenever a card is mentioned, include its 3-letter set code, e.g. Pre Vizsla (ASH).
- Never act as if you know something you don't. Ask first.

## Hard rules

1. **$0 to run.** No paid hosting, databases, APIs or AI calls. Before adding any service, check that it's free and say so.
2. **Statistics, not suggestions.** The site never tells users to add or cut cards. It shows data; players decide.
3. **Selective interpretation only.**
   - Key cards per deck are picked by the owner (stored in `data/key_cards.json`).
   - Answers to key cards come from mechanical rules based on card text and stats.
   - Each rule has an automated test.
4. **Playability filter** (share of decks running the card, main deck or sideboard, in the current window):
   - ≥ 2% → may be shown.
   - 0.5–2% → goes on a list for the owner to approve; never auto-shown.
   - < 0.5% → excluded.
   - Thresholds live in `data/config.json`; logic in `site/src/lib/stats.js` (`classifyPlayability`).
5. **Premier format only** (Eternal later).
   - Suspensions are data with dates in `data/suspensions.json` (cards can return at set releases).
   - Suspended cards are never shown as answers or key cards.
   - Current window: **Homeworlds (HMW), "post-Chimaera ban"** (the owner's name for the Nov 9, 2026 four-card suspension). Switched from Ashes (ASH) on Nov 20, 2026 with 12 HMW events completed. Never mix in ASH-window events.
   - Icons 2027 (released Nov 20, 2026) adds cards to the Premier pool but does **not** start a new season. Icons-legal events are part of the Homeworlds season (an "Icons meta" nested inside it). Don't split HMW events at Nov 20.
6. **One set's meta at a time.** Never mix sets. Exclude events played on a different card pool (list in `data/excluded_events.json`). Filter by event, not only by date.
7. **Show sample sizes and likely ranges** (90% Wilson interval). Hide numbers below minimum sample sizes.
8. **Card-level win rates must pass a shuffle test** before being shown. They did not pass on ASH data (too few matches).

## Data sources (free, credit both on every page)

- swumetastats.com API (OpenAPI at `/openapi.json`): Melee tournament data.
  `/api/meta-boundaries`, `/api/archetypes`, `/api/archetypes/{leader}/{base}`, `/api/decklists` (max 100), `/api/tournaments`, `/api/cards?type=all&includeUsage=true`.
- SWU Stats (swustats.net/TCGEngine): `GetMeleeTournaments.php`, `GetMeleeTournament.php?id=&include_matchups=1`.
  Join to swumetastats decklists by Melee event id + normalized player name (~89% matched).
- **Do NOT scrape Melee.gg**: its terms ban automated access.

## Ruling notes

See `docs/rulings.md`.

## Architecture

- `site/` — static site built with Vite, deployed to GitHub Pages. Desktop first; mobile later.
  - Home page = **SWU Popularity Database**, plain files in `data/popularity/` (Vite copies them as they are). `site/index.html` only forwards to it.
  - `answer-grid.html` = **Answer Grids** page. Its colors, fonts and blue bar in `site/src/style.css` match `data/popularity/style.css`; change both together.
  - Deck Check was removed on Dec 23, 2026: the Popularity Database does its job.
  - Header/nav/footer for Answer Grids in `site/src/layout.js`; logic in `site/src/lib/` with tests in `site/tests/` (`npm test`).
  - Pages read real data from `data/meta.json` (whole window) and `data/meta_icons.json` (Icons meta, events from Nov 27). Answer-grid content needs the owner's key cards; until then those panels say so. Never present sample data as real.
- `pipeline/` — **JavaScript (Node)** code, no Python (decided Dec 19, 2026: one language, runs on this computer). `npm run update` = `fetch` (download raw API data into `pipeline/raw/`, not committed) + `build` (write `data/meta.json`, `data/meta_icons.json`, `data/cards.json`, `data/example_deck.txt`). Tests: `npm test` in `pipeline/`. Runs nightly on GitHub Actions and commits the data.
  - Events kept: plain Premier constructed (`format === "Premier"` and `fixedFormat`), official, in the window, **16+ players**, not on the exclusion list.
  - Archetype = leader + swumetastats base group: generic bases (Generic30HP / Force28HP / Splash27HP) split by color, named bases (Data Vault, Lake Country...) by name.
  - swumetastats `/api/cards` pages are numbered from **0**.
  - Win rates count draws as games that weren't won; mirror matches are left out of a deck's overall record.
- `data/` — JSON files the site reads. Hand-edited files (suspensions, key cards, config) live here too.
- `docs/` — rulings, open questions, build phases.
- User data (decks, matchup logs) stays in browser storage + export/import file. No accounts.
