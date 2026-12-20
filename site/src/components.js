// Page pieces shared by Deck Check and Answer Grids.
import { h, pct, formatDate } from './lib/dom.js';
import { wilson } from './lib/stats.js';

export function tile(label, value, { small = false, sub = null } = {}) {
  return h(
    'div',
    { class: `tile${small ? ' tile-small' : ''}` },
    h('div', { class: 'tile-label' }, label),
    h('div', { class: 'tile-value' }, value),
    sub ? h('div', { class: 'tile-sub muted small' }, sub) : null,
  );
}

export function rangeBar(p, lo, hi) {
  return h(
    'div',
    { class: 'range', title: `${pct(lo, 0)} – ${pct(hi, 0)}` },
    h('div', { class: 'range-mid' }),
    h('div', { class: 'range-band', style: { left: pct(lo), width: pct(hi - lo) } }),
    h('div', { class: 'range-dot', style: { left: pct(p) } }),
    h('span', { class: 'range-text small muted' }, `${pct(lo, 0)}–${pct(hi, 0)}`),
  );
}

// Win rate counts draws as games that weren't won.
export function winRate(r) {
  return r.games ? r.wins / r.games : 0;
}

export function recordText(r) {
  return `${r.wins}-${r.losses}${r.draws ? `-${r.draws}` : ''}`;
}

export function matchupTable(rows, nameOf, config, { limit = null } = {}) {
  const minGames = config.min_sample_sizes?.games_for_matchup_win_rate ?? null;
  const sorted = [...rows].sort((a, b) => (a.vs === 'other') - (b.vs === 'other') || b.games - a.games);
  const shown = limit ? sorted.slice(0, limit) : sorted;
  return h(
    'table',
    { class: 'table matchups' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Opponent'), h('th', { class: 'num' }, 'Win rate'), h('th', {}, 'Likely range'), h('th', { class: 'num' }, 'Record'), h('th', { class: 'num' }, 'Matches'))),
    h(
      'tbody',
      {},
      shown.map((m) => {
        const tooFew = minGames !== null && m.games < minGames;
        const [lo, hi] = wilson(m.wins, m.games, config.likely_range_confidence);
        return h(
          'tr',
          { class: m.vs === 'other' ? 'other-row' : '' },
          h('td', {}, nameOf(m.vs)),
          h('td', { class: 'num' }, tooFew ? '—' : pct(winRate(m), 0)),
          h('td', {}, tooFew ? h('span', { class: 'muted small' }, 'too few matches') : rangeBar(winRate(m), lo, hi)),
          h('td', { class: 'num muted' }, recordText(m)),
          h('td', { class: 'num' }, m.games),
        );
      }),
    ),
  );
}

export function rangeNote(config) {
  const minGames = config.min_sample_sizes?.games_for_matchup_win_rate ?? null;
  return h(
    'p',
    { class: 'muted small' },
    'Likely range: given this many matches, the true win rate is probably inside the bar (90% Wilson interval). Fewer matches means a wider bar. Draws count as matches not won. ',
    minGames === null ? 'No minimum sample size is set yet, so small samples are shown too: check the bar width.' : `Hidden below ${minGames} matches.`,
  );
}

export function dataNote(meta) {
  const w = meta.window;
  const last = meta.events?.[0]?.date ?? w.end;
  return h(
    'p',
    { class: 'data-note muted small' },
    `${w.label}: ${w.decklists.toLocaleString()} decklists from ${w.events} Premier events (${w.min_players}+ players), ${formatDate(w.start)} to ${formatDate(last)}.`,
  );
}

// Toggle between the whole post-ban window and the Icons-only meta. Keeps the choice in the URL.
export function scopeToggle(current, onChange) {
  const opt = (value, label) =>
    h('button', { class: `seg${current === value ? ' active' : ''}`, 'aria-pressed': String(current === value), onclick: () => onChange(value) }, label);
  return h('div', { class: 'segmented', role: 'group', 'aria-label': 'Data window' }, opt('season', 'Whole window (since Nov 9)'), opt('icons', 'Icons meta (since Nov 27)'));
}

export function currentScope() {
  return new URLSearchParams(location.search).get('scope') === 'icons' ? 'icons' : 'season';
}

export function setScope(scope) {
  const url = new URL(location.href);
  if (scope === 'icons') url.searchParams.set('scope', 'icons');
  else url.searchParams.delete('scope');
  location.href = url.toString();
}

export const metaFileFor = (scope) => (scope === 'icons' ? 'meta_icons.json' : 'meta.json');
