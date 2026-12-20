import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDeck } from '../src/lib/deck.js';
import { findArchetype, nameById, keyCardsFor, deckName } from '../src/lib/meta.js';

const meta = {
  decks: [
    { id: 'krennic-blue-30-hp', leader: { card: 'Director Krennic | Amidst My Achievement' }, base: { label: 'Blue (30 HP)' }, base_cards: [{ card: 'Great Grass Plains' }, { card: 'Dune Sea' }] },
    { id: 'krennic-data-vault', leader: { card: 'Director Krennic | Amidst My Achievement' }, base: { label: 'Data Vault' }, base_cards: [{ card: 'Data Vault' }] },
  ],
};

test('finds the archetype by leader and a base its lists have used', () => {
  const d = parseDeck('Leader\n1 Director Krennic | Amidst My Achievement (LAW)\nBase\n1 dune sea (HMW)');
  assert.equal(findArchetype(d, meta).id, 'krennic-blue-30-hp');
  const v = parseDeck('Leader\nDirector Krennic | Amidst My Achievement\nBase\nData Vault');
  assert.equal(findArchetype(v, meta).id, 'krennic-data-vault');
});

test('no match without leader/base or for an unseen base', () => {
  assert.equal(findArchetype(parseDeck('Deck\n3 Something'), meta), null);
  assert.equal(findArchetype(parseDeck('Leader\nDirector Krennic | Amidst My Achievement\nBase\nUnknown Base'), meta), null);
});

test('names and key cards by id', () => {
  const nameOf = nameById(meta);
  assert.equal(nameOf('krennic-blue-30-hp'), 'Director Krennic · Blue (30 HP)');
  assert.equal(nameOf('other'), 'All other decks');
  assert.deepEqual(keyCardsFor({ decks: [] }, 'krennic-blue-30-hp'), []);
});

test('real meta.json: the example deck finds its archetype', () => {
  const real = JSON.parse(readFileSync(new URL('../../data/meta.json', import.meta.url)));
  const ex = parseDeck(readFileSync(new URL('../../data/example_deck.txt', import.meta.url), 'utf8'));
  const a = findArchetype(ex, real);
  assert.ok(a, 'example deck should match an archetype with a page');
  assert.ok(deckName(a).length > 0);
  assert.equal(real.is_sample, false);
});
