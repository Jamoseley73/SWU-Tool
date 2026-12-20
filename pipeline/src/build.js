// Step 2: turn pipeline/raw/ into data/meta.json, data/meta_icons.json,
// data/cards.json and data/example_deck.txt for the site.
//
// Run from the pipeline/ folder:  npm run build
import { readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, RAW_DIR, readJson } from './paths.js';
import { filterEvents, isoDay } from './events.js';
import { buildWindow, indexCards } from './aggregate.js';

export function activeSuspendedNames(suspensions, onIso) {
  return new Set(
    suspensions
      .filter((s) => s.suspended_on <= onIso && (s.lifted_on === null || s.lifted_on > onIso))
      .map((s) => s.card),
  );
}

function eventSummary(ev, iconsStart) {
  const t = ev.tournament;
  return {
    melee_id: t.meleeId,
    name: t.name.trim(),
    date: isoDay(t.startDate),
    type: t.type,
    players: t.playerCount,
    decklists: ev.decklists.length,
    country: t.country || null,
    icons: isoDay(t.startDate) >= iconsStart,
  };
}

// The 1st-place list from the largest event, as plain text Deck Check can read.
// No player names.
function exampleDeck(events, cardIndex) {
  const ev = [...events].filter((e) => e.decklists.some((d) => d.standing === 1)).sort((a, b) => b.tournament.playerCount - a.tournament.playerCount)[0];
  if (!ev) return null;
  const d = ev.decklists.find((x) => x.standing === 1);
  const line = (c) => {
    const set = cardIndex.get(c.cardName)?.set;
    return `${c.count} ${c.cardName}${set ? ` (${set})` : ''}`;
  };
  const section = (name) => d.cards.filter((c) => c.section === name).sort((a, b) => a.cardName.localeCompare(b.cardName)).map(line);
  return [
    `# 1st place, ${ev.tournament.name.trim()} (${isoDay(ev.tournament.startDate)}, ${ev.tournament.playerCount} players)`,
    'Leader', ...section('Leader'), '',
    'Base', ...section('Base'), '',
    'Deck', ...section('MainDeck'), '',
    'Sideboard', ...section('Sideboard'), '',
  ].join('\n');
}

export function build() {
  const config = readJson(join(DATA_DIR, 'config.json'));
  const excluded = readJson(join(DATA_DIR, 'excluded_events.json'));
  const suspensions = readJson(join(DATA_DIR, 'suspensions.json')).suspensions;
  const raw = readJson(join(RAW_DIR, 'tournaments.json'));
  const cardIndex = indexCards(readJson(join(RAW_DIR, 'cards.json')).cards);
  const suspended = activeSuspendedNames(suspensions, raw.end);

  const { kept, dropped } = filterEvents(raw.tournaments, {
    start: config.active_window_start,
    end: raw.end,
    minPlayers: config.min_players_per_event ?? 0,
    excludedMeleeIds: new Set(excluded.events.filter((e) => e.melee_id).map((e) => String(e.melee_id))),
  });

  const events = [];
  for (const t of kept) {
    const file = join(RAW_DIR, 'events', String(t.id), 'event.json');
    if (!existsSync(file)) throw new Error(`Missing raw data for event ${t.id} (${t.name}). Run npm run fetch first.`);
    events.push(readJson(file));
  }
  const iconsStart = config.icons_meta_start;
  const opts = { suspended, minDecksForPage: config.min_decks_for_archetype_page ?? 20 };

  const windows = [
    { file: 'meta.json', label: config.active_window_label, start: config.active_window_start, events },
    { file: 'meta_icons.json', label: 'Icons meta', start: iconsStart, events: events.filter((e) => isoDay(e.tournament.startDate) >= iconsStart) },
  ];

  let missing = new Set();
  for (const w of windows) {
    const result = buildWindow(w.events, cardIndex, opts);
    result.missing_cards.forEach((c) => missing.add(c));
    const { missing_cards, playability, ...rest } = result;
    const out = {
      is_sample: false,
      generated_at: new Date().toISOString(),
      source: 'swumetastats.com',
      window: {
        set: config.active_set,
        label: w.label,
        start: w.start,
        end: raw.end,
        min_players: config.min_players_per_event,
        events: w.events.length,
        decklists: result.total_decks,
      },
      ...rest,
      events: w.events.map((e) => eventSummary(e, iconsStart)).sort((a, b) => b.date.localeCompare(a.date)),
    };
    if (w.file === 'meta.json') out.dropped_events = dropped;
    writeFileSync(join(DATA_DIR, w.file), JSON.stringify(out));
    console.log(`${w.file}: ${w.events.length} events, ${result.total_decks} decklists, ${result.archetype_count} archetypes, ${result.decks.length} with pages`);

    if (w.file === 'meta.json') {
      // Every card seen in the window, with what the answer rules will need later.
      const cards = playability.map((p) => {
        const i = cardIndex.get(p.card) ?? {};
        return { ...i, card: p.card, sets: undefined, name: undefined, play_pct: p.play_pct, suspended: p.suspended };
      });
      writeFileSync(join(DATA_DIR, 'cards.json'), JSON.stringify({ generated_at: out.generated_at, window: out.window, cards }));
      console.log(`cards.json: ${cards.length} cards played in the window`);
      const ex = exampleDeck(events, cardIndex);
      if (ex) writeFileSync(join(DATA_DIR, 'example_deck.txt'), ex);
    }
  }
  if (missing.size) console.warn(`WARNING: ${missing.size} card(s) in decklists not found in card database: ${[...missing].slice(0, 10).join('; ')}`);
}

if (process.argv[1]?.endsWith('build.js')) {
  try {
    build();
  } catch (err) {
    console.error('BUILD FAILED:', err.message);
    process.exit(1);
  }
}
