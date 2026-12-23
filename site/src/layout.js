// Header, suspended-cards strip and footer for pages built from site/.
import { h, loadJson, todayIso, formatDate } from './lib/dom.js';
import { activeSuspensions } from './lib/deck.js';

const PAGES = [
  { id: 'popularity', label: 'Popularity Database', href: './popularity/index.html' },
  { id: 'grids', label: 'Answer Grids', href: './answer-grid.html' },
];

// The blue bar matches the one on the Popularity Database page (data/popularity/):
// page title, what the data covers, then links to the other pages.
export async function renderLayout(pageId) {
  const [config, susp] = await Promise.all([loadJson('config.json'), loadJson('suspensions.json')]);
  const suspended = activeSuspensions(susp.suspensions, todayIso());

  const header = h(
    'header',
    { class: 'site-header' },
    h(
      'div',
      { class: 'bar' },
      h('h1', {}, PAGES.find((p) => p.id === pageId).label),
      h('p', {}, `Premier decks, ${config.active_set}, ${config.active_window_label}`),
      h(
        'nav',
        { 'aria-label': 'Main' },
        PAGES.filter((p) => p.id !== pageId).map((p) => h('a', { href: p.href }, p.label)),
      ),
    ),
    h(
      'div',
      { class: 'wrap strip' },
      h(
        'details',
        {},
        h('summary', {}, `Suspended in Premier: ${suspended.length} cards`),
        h(
          'ul',
          { class: 'suspended-list' },
          suspended.map((s) => h('li', {}, `${s.card} (${s.set})`, h('span', { class: 'muted' }, ` since ${formatDate(s.suspended_on)}`))),
        ),
      ),
    ),
  );

  const footer = h(
    'footer',
    { class: 'site-footer' },
    h(
      'div',
      { class: 'wrap' },
      'Tournament data from ',
      h('a', { href: 'https://swumetastats.com', rel: 'noopener' }, 'swumetastats.com'),
      ' and ',
      h('a', { href: 'https://swustats.net', rel: 'noopener' }, 'SWU Stats'),
      '. Statistics, not suggestions: this site shows data; players decide. Unofficial fan tool, not affiliated with Fantasy Flight Games or Lucasfilm.',
    ),
  );

  document.body.prepend(header);
  document.body.append(footer);
  return { config, suspensions: susp.suspensions };
}

export function sampleBanner() {
  return h(
    'div',
    { class: 'sample-banner', role: 'note' },
    h('strong', {}, 'Sample data. '),
    'Cards marked (SMP) and all numbers on this page are made up to preview the layout. Real Homeworlds data comes with the data pipeline.',
  );
}
