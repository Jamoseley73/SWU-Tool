// Home page: paste-your-deck tool.
import { renderLayout } from '../layout.js';
import { h, loadJson, loadText, todayIso, cardLabel, pct } from '../lib/dom.js';
import { parseDeck, checkDeck, findSuspended } from '../lib/deck.js';
import { wilson } from '../lib/stats.js';
import { findArchetype, nameById, deckName, keyCardsFor } from '../lib/meta.js';
import { tile, matchupTable, rangeNote, dataNote, scopeToggle, currentScope, setScope, metaFileFor, winRate } from '../components.js';

const DRAFT_KEY = 'swu-deck-check-draft';

const { config, suspensions } = await renderLayout('deck');
const scope = currentScope();
const [meta, keyCards] = await Promise.all([loadJson(metaFileFor(scope)), loadJson('key_cards.json')]);
document.getElementById('scope').replaceChildren(scopeToggle(scope, setScope), dataNote(meta));
const nameOf = nameById(meta);

const textarea = document.getElementById('decklist');
const results = document.getElementById('results');

// Remember an unsent draft in this browser only.
try {
  textarea.value = localStorage.getItem(DRAFT_KEY) ?? '';
} catch {}
textarea.addEventListener('input', () => {
  try {
    localStorage.setItem(DRAFT_KEY, textarea.value);
  } catch {}
});

document.getElementById('analyze').addEventListener('click', analyze);
document.getElementById('clear').addEventListener('click', () => {
  textarea.value = '';
  textarea.dispatchEvent(new Event('input'));
  results.replaceChildren(h('div', { class: 'panel empty-state' }, h('h2', {}, 'Results'), h('p', { class: 'muted' }, 'Cleared.')));
});
document.getElementById('example').addEventListener('click', async () => {
  textarea.value = await loadText('example_deck.txt');
  textarea.dispatchEvent(new Event('input'));
  analyze();
});
if (textarea.value.trim()) analyze();

function analyze() {
  const deck = parseDeck(textarea.value);
  results.replaceChildren(...[summaryPanel(deck), suspendedPanel(deck), archetypePanel(deck), exposurePanel()].filter(Boolean));
}

function summaryPanel(deck) {
  const checks = checkDeck(deck);
  const ok = checks.every((c) => c.ok);
  const n = (list) => list.reduce((s, c) => s + c.count, 0);
  return h(
    'div',
    { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h2', {}, 'Deck summary'), h('span', { class: `status ${ok ? 'ok' : 'bad'}` }, ok ? 'Legal' : 'Not legal')),
    h(
      'div',
      { class: 'summary-grid' },
      tile('Leader', deck.leader[0] ? cardLabel(deck.leader[0]) : '—'),
      tile('Base', deck.base[0] ? cardLabel(deck.base[0]) : '—'),
      tile('Main deck', n(deck.main)),
      tile('Sideboard', n(deck.sideboard)),
    ),
    h(
      'ul',
      { class: 'checks' },
      checks.map((c) => h('li', { class: c.ok ? 'ok' : 'bad' }, h('span', { class: 'check-icon' }, c.ok ? '✓' : '✗'), c.label, h('span', { class: 'muted' }, ` · ${c.detail}`))),
    ),
    deck.unreadable.length ? h('p', { class: 'warn small' }, `Couldn't read ${deck.unreadable.length} line(s): `, deck.unreadable.slice(0, 3).join(' | ')) : null,
  );
}

function suspendedPanel(deck) {
  const hits = findSuspended(deck, suspensions, todayIso());
  if (!hits.length) return null;
  return h(
    'div',
    { class: 'panel alert' },
    h('h2', {}, 'Suspended cards in this list'),
    h('ul', {}, hits.map((s) => h('li', {}, `${s.card} (${s.set}) ×${s.count}`, s.nameOnly ? h('span', { class: 'muted' }, ' · matched by name (no set code pasted)') : null))),
  );
}

function archetypePanel(deck) {
  const a = findArchetype(deck, meta);
  if (!a) {
    return h(
      'div',
      { class: 'panel' },
      h('h2', {}, 'Your archetype'),
      h('p', { class: 'muted' }, deck.leader[0] && deck.base[0]
        ? `No archetype with at least ${config.min_decks_for_archetype_page} decks in this window matches this leader and base, so there's not enough data to show its numbers.`
        : 'Add a leader and a base to see how this archetype is doing in the meta.'),
    );
  }
  const r = a.record;
  const [lo, hi] = r.games ? wilson(r.wins, r.games, config.likely_range_confidence) : [0, 0];
  return h(
    'div',
    { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h2', {}, `Your archetype: ${deckName(a)}`), h('a', { href: `./answer-grid.html${scope === 'icons' ? '?scope=icons' : ''}#${a.id}`, class: 'small' }, 'Open full page →')),
    h(
      'div',
      { class: 'summary-grid' },
      tile('Meta share', `${a.meta_share_pct.toFixed(1)}%`, { sub: `${a.decks} decks` }),
      tile('Top 8s', a.top8s, { sub: `${a.event_wins} event wins` }),
      tile('Win rate', r.games ? pct(winRate(r), 0) : '—', { sub: r.games ? `${pct(lo, 0)}–${pct(hi, 0)} likely` : '' }),
      tile('Matches', r.games, { sub: 'mirrors left out' }),
    ),
    h('h3', { class: 'sub-head' }, 'Matchups vs. the top decks'),
    h('div', { class: 'table-scroll tall' }, matchupTable(a.matchups, nameOf, config, { limit: 12 })),
    rangeNote(config),
  );
}

function exposurePanel() {
  const top = meta.decks.slice(0, 10);
  const picked = top.filter((d) => keyCardsFor(keyCards, d.id).length).length;
  return h(
    'div',
    { class: 'panel pending' },
    h('div', { class: 'panel-head' }, h('h2', {}, 'Exposure check & answer finder'), h('span', { class: 'muted small' }, `Key cards picked: ${picked} of ${top.length} top decks`)),
    h('p', { class: 'muted' }, 'Once key cards are picked for the top decks, this shows which of them your list has answers for, and which playable cards (in at least 2% of decks) answer each one.'),
    h('p', { class: 'muted small' }, 'Top decks in this window: ', top.map((d) => deckName(d)).join(' · ')),
  );
}
