import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterEvents } from '../src/events.js';
import { archetypeKey, baseLabel } from '../src/archetypes.js';
import { buildWindow, indexCards } from '../src/aggregate.js';
import { activeSuspendedNames } from '../src/build.js';

const t = (o) => ({ id: 1, meleeId: 100, name: 'PQ', startDate: '2026-11-15T10:00:00Z', format: 'Premier', fixedFormat: true, playerCount: 32, status: 'Ended', ...o });

test('event filter: format, window, size, exclusion list', () => {
  const { kept, dropped } = filterEvents(
    [
      t({ id: 1 }),
      t({ id: 2, format: 'Premier, Draft', fixedFormat: false }),
      t({ id: 3, startDate: '2026-11-08T23:00:00Z' }), // day before the ban
      t({ id: 4, playerCount: 15 }),
      t({ id: 5, meleeId: 999 }),
      t({ id: 6, playerCount: 16 }), // exactly the minimum is kept
    ],
    { start: '2026-11-09', end: '2026-12-31', minPlayers: 16, excludedMeleeIds: new Set(['999']) },
  );
  assert.deepEqual(kept.map((x) => x.id), [1, 6]);
  assert.deepEqual(dropped.map((x) => x.reason), [
    'format: Premier, Draft (not fixed format)',
    'outside window',
    'under 16 players',
    'on exclusion list',
  ]);
});

test('archetypes: generic bases group by color, named bases by name', () => {
  assert.equal(archetypeKey('Krennic', 'Generic30HP', 'Vigilance'), archetypeKey('Krennic', 'Generic30HP', 'Vigilance'));
  assert.notEqual(archetypeKey('Krennic', 'Generic30HP', 'Vigilance'), archetypeKey('Krennic', 'Generic30HP', 'Command'));
  assert.notEqual(archetypeKey('Krennic', 'Generic30HP', 'Vigilance'), archetypeKey('Krennic', 'Force28HP', 'Vigilance'));
  assert.equal(archetypeKey('Boba', 'Data Vault', 'Command'), archetypeKey('Boba', 'Data Vault', ''));
  assert.equal(baseLabel('Generic30HP', 'Vigilance'), 'Blue (30 HP)');
  assert.equal(baseLabel('Force28HP', 'Cunning'), 'Yellow (Force 28 HP)');
  assert.equal(baseLabel('Lake Country', ''), 'Lake Country');
});

// --- A tiny made-up event: 4 decks, 2 archetypes, 3 matches. ---
const cardIndex = indexCards([
  { name: 'Unit A', set: 'hmw', type: 'Unit', cost: 2, arena: 'Ground', trait: '', keywords: '', frontText: '', power: '2', hp: 2 },
  { name: 'Ship B', set: 'law', type: 'Unit', cost: 4, arena: 'Space', trait: '', keywords: '', frontText: '', power: '3', hp: 4 },
  { name: 'Event C', set: 'sec', type: 'Event', cost: 1, arena: '', trait: '', keywords: '', frontText: '', power: null, hp: null },
]);
const deck = (leader, baseGroup, aspect, standing, cards) => ({
  leaderName: leader,
  baseName: baseGroup === 'Generic30HP' ? 'Some Base' : baseGroup,
  leaderCard: { aspect: 'Command, Villainy', set: 'law' },
  baseCard: { baseGroup, aspect, set: 'hmw' },
  standing,
  cards: cards.map(([count, section, cardName]) => ({ count, section, cardName })),
});
const event = {
  tournament: t({}),
  decklists: [
    deck('Krennic', 'Generic30HP', 'Vigilance', 1, [[3, 'MainDeck', 'Unit A'], [3, 'MainDeck', 'Ship B'], [2, 'Sideboard', 'Event C']]),
    deck('Krennic', 'Generic30HP', 'Vigilance', 5, [[3, 'MainDeck', 'Unit A'], [1, 'MainDeck', 'Event C']]),
    deck('Krennic', 'Generic30HP', 'Vigilance', 12, [[2, 'MainDeck', 'Unit A']]),
    deck('Boba', 'Data Vault', 'Command', 2, [[3, 'MainDeck', 'Event C']]),
  ],
  // Each match appears once from each side.
  matchups: [
    { leader: 'Krennic', baseGroup: 'Generic30HP', aspect: 'Vigilance', opponentLeader: 'Boba', opponentBaseGroup: 'Data Vault', opponentAspect: 'Command', wins: 2, losses: 1, draws: 0 },
    { leader: 'Boba', baseGroup: 'Data Vault', aspect: 'Command', opponentLeader: 'Krennic', opponentBaseGroup: 'Generic30HP', opponentAspect: 'Vigilance', wins: 1, losses: 2, draws: 0 },
    { leader: 'Krennic', baseGroup: 'Generic30HP', aspect: 'Vigilance', opponentLeader: 'Krennic', opponentBaseGroup: 'Generic30HP', opponentAspect: 'Vigilance', wins: 1, losses: 1, draws: 0 },
  ],
};

test('meta share, Top 8s, event wins', () => {
  const w = buildWindow([event], cardIndex, { minDecksForPage: 1 });
  assert.equal(w.total_decks, 4);
  const [krennic, boba] = w.decks;
  assert.equal(krennic.base.label, 'Blue (30 HP)');
  assert.equal(krennic.decks, 3);
  assert.equal(krennic.meta_share_pct, 75);
  assert.equal(krennic.top8s, 2);
  assert.equal(krennic.event_wins, 1);
  assert.equal(boba.meta_share_pct, 25);
});

test('records leave out mirror matches and count each match once', () => {
  const [krennic, boba] = buildWindow([event], cardIndex, { minDecksForPage: 1 }).decks;
  assert.deepEqual(krennic.record, { wins: 2, losses: 1, draws: 0, games: 3 });
  assert.deepEqual(boba.record, { wins: 1, losses: 2, draws: 0, games: 3 });
  assert.equal(krennic.mirror_games, 2);
  assert.deepEqual(krennic.matchups, [{ vs: boba.id, wins: 2, losses: 1, draws: 0, games: 3 }]);
});

test('card rates within an archetype, and sideboard kept separate', () => {
  const [krennic] = buildWindow([event], cardIndex, { minDecksForPage: 1 }).decks;
  const unitA = krennic.cards.find((c) => c.card === 'Unit A');
  assert.equal(unitA.main_pct, 100);
  assert.equal(unitA.avg_main_copies, 2.67);
  assert.equal(unitA.set, 'HMW');
  const eventC = krennic.cards.find((c) => c.card === 'Event C');
  assert.equal(eventC.main_pct, 33.3);
  assert.deepEqual(krennic.sideboard, [{ card: 'Event C', set: 'SEC', pct_of_lists: 33.3, avg_copies: 2 }]);
});

test('playability counts a deck once whether the card is main, side or both', () => {
  const { playability } = buildWindow([event], cardIndex, { minDecksForPage: 1 });
  const pct = Object.fromEntries(playability.map((p) => [p.card, p.play_pct]));
  assert.equal(pct['Unit A'], 75); // 3 of 4 decks
  assert.equal(pct['Event C'], 75); // deck 1 (side), deck 2 (main), Boba (main)
  assert.equal(pct['Ship B'], 25);
});

test('deck shape averages per list', () => {
  const [krennic] = buildWindow([event], cardIndex, { minDecksForPage: 1 }).decks;
  // main-deck cards: deck1 6, deck2 4, deck3 2 = 12 over 3 lists
  assert.equal(krennic.shape.main_cards, 4);
  assert.equal(krennic.shape.space_units, 1);
  assert.equal(krennic.shape.ground_units, 2.7);
});

test('archetypes under the page threshold are summarized only', () => {
  const w = buildWindow([event], cardIndex, { minDecksForPage: 2 });
  assert.equal(w.decks.length, 1);
  assert.equal(w.all_archetypes.length, 2);
  assert.equal(w.all_archetypes[1].has_page, false);
});

test('suspensions are active from their date until lifted', () => {
  const s = [
    { card: 'Chimaera', set: 'ASH', suspended_on: '2026-11-09', lifted_on: null },
    { card: 'Old Card', set: 'SOR', suspended_on: '2025-01-01', lifted_on: '2026-03-13' },
  ];
  assert.deepEqual([...activeSuspendedNames(s, '2026-12-01')], ['Chimaera']);
  assert.deepEqual([...activeSuspendedNames(s, '2026-11-08')], []);
});
