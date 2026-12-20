// Helpers for the real meta data (data/meta.json). Pure functions.

const norm = (s) => s.trim().toLowerCase();

// Which archetype (with its own page) a pasted deck belongs to:
// same leader, and a base card that lists of that archetype have used.
export function findArchetype(deck, meta) {
  const leader = deck.leader[0]?.card;
  const base = deck.base[0]?.card;
  if (!leader || !base) return null;
  return (
    meta.decks.find(
      (d) => norm(d.leader.card) === norm(leader) && d.base_cards.some((b) => norm(b.card) === norm(base)),
    ) ?? null
  );
}

export const deckName = (d) => `${d.leader.card.split(' | ')[0]} · ${d.base.label}`;

export function nameById(meta) {
  const map = new Map(meta.decks.map((d) => [d.id, deckName(d)]));
  return (id) => (id === 'other' ? 'All other decks' : map.get(id) ?? id);
}

// Key cards the owner picked for an archetype (data/key_cards.json), by archetype id.
export function keyCardsFor(keyCards, deckId) {
  return keyCards.decks.find((d) => d.id === deckId)?.key_cards ?? [];
}
