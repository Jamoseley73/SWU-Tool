# Build phases

- [x] **0. Setup** — folder layout, project guide, data files for suspensions/config.
- [~] **1. Hello-world deployed** — pushed to Jamoseley73/SWU-Tool; goes live once the repo is public and Pages is on.
- [ ] **2. Data pipeline + tests** — fetch HMW (post-Chimaera ban) data from swumetastats + SWU Stats, clean, filter by event, write `data/*.json`.
- [ ] **3. Answer grids for all top decks** — layout shell built with sample data (Answer Grids tab).
- [ ] **4. Paste-your-deck** — layout shell built on the home page (Deck Check): parser + legality checks are real; exposure/answer finder use sample data.
- [ ] **5. Matchup log + side plan sheet** — stored in the browser, export/import file.
- [ ] **6. Launch prep** — methodology page, error-report link, free analytics, credits, mobile layout.

## Decisions log

- **Nov 20, 2026:** Switched the active window from Ashes (ASH, post-Cad ban) to Homeworlds (HMW, post-Chimaera ban). 12 HMW events completed at the time.
- **Nov 20, 2026:** Home page = Deck Check (paste-your-deck). Answer Grids is its own tab. Desktop first, mobile later.

- **Dec 5, 2026:** Icons 2027 adds cards to Premier but is not a new season. Icons events stay inside the HMW window (no split at Nov 20).
- **Dec 5, 2026:** Minimum sample sizes deferred: no cap for now; revisit later in the season.
- **Dec 5, 2026:** Answer-grid symbols, using Claude's best judgment (the original definition was unavailable): ✓ = answers it cleanly, ✓* = answers it with a condition (e.g. needs a setup or only in some board states), S = sideboard answer. Can be changed later.
- **Dec 5, 2026:** Oct 6 GC Last Chance Qualifier stays excluded (pre-ban), but it's already outside the HMW window, so its Melee id isn't needed.

## Open questions for the owner

5. **Decklist formats** to accept in Deck Check: currently plain text (`3 Card Name`, with Leader/Base/Deck/Sideboard headers). Which exports do players actually paste (SWUDB, Melee, Karabast, other)?
6. **Deck legality checks** used in Deck Check — please confirm for Premier: 1 leader, 1 base, at least 50 main-deck cards, at most 10 sideboard cards, at most 3 copies of a card across main deck + sideboard.
