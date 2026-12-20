// Answer Grids tab: one top archetype at a time, picked from the left-hand list.
import { renderLayout } from '../layout.js';
import { h, loadJson, cardLabel, pct } from '../lib/dom.js';
import { wilson } from '../lib/stats.js';
import { deckName, nameById, keyCardsFor } from '../lib/meta.js';
import { tile, rangeBar, matchupTable, rangeNote, dataNote, scopeToggle, currentScope, setScope, metaFileFor, winRate, recordText } from '../components.js';

const { config } = await renderLayout('grids');
const scope = currentScope();
const [meta, keyCards] = await Promise.all([loadJson(metaFileFor(scope)), loadJson('key_cards.json')]);

document.getElementById('scope').replaceChildren(scopeToggle(scope, setScope), dataNote(meta));

const decks = meta.decks; // already sorted by number of decks
const nameOf = nameById(meta);
const nav = document.getElementById('deck-nav');
const detail = document.getElementById('deck-detail');
const CARD_LIMIT = 25;

function renderNav(activeId) {
  nav.replaceChildren(
    ...decks.map((d) =>
      h(
        'li',
        {},
        h(
          'a',
          { href: `#${d.id}`, class: d.id === activeId ? 'active' : '' },
          h('span', { class: 'nav-leader' }, d.leader.card.split(' | ')[0]),
          h('span', { class: 'nav-base muted small' }, d.base.label),
          h('span', { class: 'nav-share' }, `${d.meta_share_pct.toFixed(1)}%`),
        ),
      ),
    ),
  );
}

function render() {
  const id = decodeURIComponent(location.hash.slice(1));
  const d = decks.find((x) => x.id === id) ?? decks[0];
  renderNav(d.id);
  detail.replaceChildren(
    headerPanel(d),
    keyCardsPanel(d),
    h('div', { class: 'two-col' }, matchupsPanel(d), h('div', { class: 'stack' }, shapePanel(d), basesPanel(d))),
    h('div', { class: 'two-col even' }, cardsPanel(d), sideboardPanel(d)),
  );
}

function headerPanel(d) {
  const r = d.record;
  const [lo, hi] = r.games ? wilson(r.wins, r.games, config.likely_range_confidence) : [0, 0];
  return h(
    'div',
    { class: 'panel deck-header' },
    h(
      'div',
      {},
      h('h2', { class: 'deck-title' }, cardLabel(d.leader)),
      h('div', { class: 'muted' }, `Base: ${d.base.label}`),
      h('div', { class: 'aspects' }, d.aspects.map((a) => h('span', { class: `aspect aspect-${a.toLowerCase()}` }, a))),
    ),
    h(
      'div',
      { class: 'summary-grid compact' },
      tile('Meta share', `${d.meta_share_pct.toFixed(1)}%`, { sub: `${d.decks} decks` }),
      tile('Top 8s', d.top8s, { sub: `${d.event_wins} event win${d.event_wins === 1 ? '' : 's'}` }),
      tile('Win rate', r.games ? pct(winRate(r), 0) : '—', { sub: r.games ? `${pct(lo, 0)}–${pct(hi, 0)} · ${r.games} matches` : 'no matches' }),
    ),
  );
}

function keyCardsPanel(d) {
  const keys = keyCardsFor(keyCards, d.id);
  if (!keys.length) {
    return h(
      'div',
      { class: 'panel pending' },
      h('div', { class: 'panel-head' }, h('h2', {}, 'Key cards & answer grid'), h('span', { class: 'muted small' }, 'Picked by hand')),
      h('p', { class: 'muted' }, 'Key cards for this deck haven’t been picked yet. Once they are, this panel shows each key card with its reason and a grid of the playable cards that answer it (✓ answers it, ✓* answers it with a condition, S sideboard answer).'),
      h('p', { class: 'muted small' }, 'Deck id: ', h('code', {}, d.id)),
    );
  }
  return h(
    'div',
    { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h2', {}, 'Key cards'), h('span', { class: 'muted small' }, 'Picked by hand')),
    h('ol', { class: 'key-cards' }, keys.map((k) => h('li', {}, h('div', { class: 'key-name' }, cardLabel(k)), h('div', { class: 'muted' }, k.reason)))),
    h('p', { class: 'muted small' }, 'Answer grid coming next: answers are found by mechanical rules on card text and stats.'),
  );
}

function matchupsPanel(d) {
  return h(
    'div',
    { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h2', {}, 'Matchups'), h('span', { class: 'muted small' }, `vs. decks with their own page · mirror: ${d.mirror_games} matches`)),
    h('div', { class: 'table-scroll tall' }, matchupTable(d.matchups, nameOf, config)),
    rangeNote(config),
  );
}

function shapePanel(d) {
  const s = d.shape;
  return h(
    'div',
    { class: 'panel' },
    h('h2', {}, 'Deck shape'),
    h(
      'div',
      { class: 'summary-grid small-tiles' },
      tile('Avg cost', s.avg_cost.toFixed(1), { small: true }),
      tile('Units', s.units, { small: true }),
      tile('Events', s.events, { small: true }),
      tile('Upgrades', s.upgrades, { small: true }),
      tile('Ground', s.ground_units, { small: true }),
      tile('Space', s.space_units, { small: true }),
    ),
    h('p', { class: 'muted small' }, `Average main deck across all ${s.lists} lists (${s.main_cards} cards).`),
  );
}

function basesPanel(d) {
  return h(
    'div',
    { class: 'panel' },
    h('h2', {}, 'Bases played'),
    h(
      'table',
      { class: 'table' },
      h('tbody', {}, d.base_cards.slice(0, 6).map((b) => h('tr', {}, h('td', {}, cardLabel(b)), h('td', { class: 'num' }, `${pct(b.count / d.decks, 0)}`), h('td', { class: 'num muted' }, b.count)))),
    ),
  );
}

function cardsPanel(d) {
  const body = h('tbody');
  const fill = (all) =>
    body.replaceChildren(
      ...(all ? d.cards : d.cards.slice(0, CARD_LIMIT)).map((c) =>
        h('tr', {}, h('td', {}, cardLabel(c)), h('td', { class: 'muted small' }, c.type ?? ''), h('td', { class: 'num' }, `${c.main_pct.toFixed(0)}%`), h('td', { class: 'num' }, c.avg_main_copies.toFixed(1))),
      ),
    );
  fill(false);
  const more = d.cards.length > CARD_LIMIT
    ? h('button', { class: 'btn ghost small-btn', onclick: (e) => { fill(true); e.target.remove(); } }, `Show all ${d.cards.length} cards`)
    : null;
  return h(
    'div',
    { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h2', {}, 'Main deck cards'), h('span', { class: 'muted small' }, '% of lists · avg copies')),
    h('table', { class: 'table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Card'), h('th', {}, 'Type'), h('th', { class: 'num' }, 'Lists'), h('th', { class: 'num' }, 'Copies'))), body),
    more,
  );
}

function sideboardPanel(d) {
  return h(
    'div',
    { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h2', {}, 'Sideboard'), h('span', { class: 'muted small' }, '% of lists · avg copies')),
    h(
      'table',
      { class: 'table' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Card'), h('th', { class: 'num' }, 'Lists'), h('th', { class: 'num' }, 'Copies'))),
      h('tbody', {}, d.sideboard.slice(0, CARD_LIMIT).map((c) => h('tr', {}, h('td', {}, cardLabel(c)), h('td', { class: 'num' }, `${c.pct_of_lists.toFixed(0)}%`), h('td', { class: 'num' }, c.avg_copies.toFixed(1))))),
    ),
  );
}

window.addEventListener('hashchange', render);
render();
