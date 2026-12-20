// Step 1: download raw data from swumetastats.com into pipeline/raw/.
// Saves responses untouched so build.js can re-run without hitting the API.
//
// Run from the pipeline/ folder:  npm run fetch
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, RAW_DIR, readJson } from './paths.js';
import { filterEvents } from './events.js';

const BASE = 'https://swumetastats.com';
const USER_AGENT = 'swu-deck-workbench-pipeline/0.2'; // generic name, no personal details
const PAUSE_MS = 400; // be polite to a free service

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(path, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(BASE + path, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      await sleep(PAUSE_MS);
      return body;
    } catch (err) {
      if (i >= tries) throw new Error(`${path}: ${err.message}`);
      await sleep(2000 * i);
    }
  }
}

const save = (file, data) => writeFileSync(file, JSON.stringify(data));
const todayUtc = () => new Date().toISOString().slice(0, 10);

export async function fetchAll() {
  const config = readJson(join(DATA_DIR, 'config.json'));
  const excluded = readJson(join(DATA_DIR, 'excluded_events.json'));
  const start = config.active_window_start;
  const end = config.active_window_end ?? todayUtc();
  const window = `format=Premier&startDate=${start}&endDate=${end}`;
  mkdirSync(join(RAW_DIR, 'events'), { recursive: true });

  // Tournaments in the window, all pages.
  const tournaments = [];
  for (let skip = 0; ; skip += 100) {
    const page = await getJson(`/api/tournaments?${window}&take=100&skip=${skip}`);
    tournaments.push(...page.tournaments);
    if (tournaments.length >= page.totalCount || page.tournaments.length === 0) break;
  }
  save(join(RAW_DIR, 'tournaments.json'), { fetchedAt: new Date().toISOString(), start, end, tournaments });
  console.log(`tournaments: ${tournaments.length} in window ${start} to ${end}`);

  const { kept, dropped } = filterEvents(tournaments, {
    start,
    end,
    minPlayers: config.min_players_per_event ?? 0,
    excludedMeleeIds: new Set(excluded.events.filter((e) => e.melee_id).map((e) => String(e.melee_id))),
  });
  console.log(`events kept: ${kept.length}, dropped: ${dropped.length}`);

  // Per event: decklists and match results. Finished events don't change, so reuse saved copies.
  let downloaded = 0;
  for (const t of kept) {
    const dir = join(RAW_DIR, 'events', String(t.id));
    const file = join(dir, 'event.json');
    if (existsSync(file)) continue;
    mkdirSync(dir, { recursive: true });
    const decklists = [];
    for (let skip = 0; ; skip += 100) {
      const page = await getJson(`/api/decklists?format=Premier&tournamentId=${t.id}&take=100&skip=${skip}`);
      decklists.push(...page.decklists);
      if (decklists.length >= page.totalCount || page.decklists.length === 0) break;
    }
    const matchups = (await getJson(`/api/matchups?${window}&tournamentId=${t.id}`)).matchups;
    save(file, { tournament: t, decklists, matchups });
    downloaded++;
    process.stdout.write(`  ${t.name.slice(0, 60)} (${decklists.length} lists)\n`);
  }
  console.log(`events downloaded this run: ${downloaded}`);

  // Card database (all pages), for set codes, arena, traits and keywords.
  const cards = [];
  for (let page = 0; ; page++) { // pages are numbered from 0
    const r = await getJson(`/api/cards?type=all&format=Premier&page=${page}&pageSize=200`);
    cards.push(...r.cards);
    if (!r.hasMore) break;
  }
  save(join(RAW_DIR, 'cards.json'), { fetchedAt: new Date().toISOString(), cards });
  console.log(`cards: ${cards.length}`);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('fetch.js')) {
  fetchAll().catch((err) => {
    console.error('FETCH FAILED:', err.message);
    process.exit(1);
  });
}
