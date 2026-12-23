// The counting rules for the card popularity page. No page code in here, so it can be tested alone.
const SwuStats = {
  // base is "" (any), "group:Vigilance 30 HP" or "base:Dune Sea"
  filterDecks(data, { leader = "", base = "", aspects = [], minPlayers = 0 }) {
    return data.decks.filter((deck) => {
      if (leader && deck.leader !== leader) return false;
      if (aspects.length) {
        const has = [...data.leaders[deck.leader].aspects, ...data.bases[deck.base].aspects];
        if (!aspects.every((aspect) => has.includes(aspect))) return false;
      }
      if (base.startsWith("group:") && data.bases[deck.base].group !== base.slice(6)) return false;
      if (base.startsWith("base:") && deck.base !== base.slice(5)) return false;
      return (data.events[deck.event].players || 0) >= minPlayers;
    });
  },

  // Does a card belong to the chosen aspects? Normally every aspect on the card must be chosen, so a deck
  // with those aspects plays it without a penalty. "wider" also lets in cards that need another aspect.
  // Cards with no aspect always fit.
  cardFits(card, aspects, wider = false) {
    if (!aspects.length || !card.aspects.length) return true;
    const chosen = (aspect) => aspects.includes(aspect);
    return wider ? card.aspects.some(chosen) : card.aspects.every(chosen);
  },

  // section is "main", "side" or "both". Copies are added together for "both".
  copiesIn(deck, section) {
    const copies = new Map();
    for (const part of section === "both" ? ["main", "side"] : [section]) {
      for (const [card, count] of deck[part]) copies.set(card, (copies.get(card) || 0) + count);
    }
    return copies;
  },

  // One row per card: how many lists run it, the share of lists, and the copies those lists run.
  cardUsage(decks, section) {
    const rows = new Map();
    for (const deck of decks) {
      for (const [card, count] of SwuStats.copiesIn(deck, section)) {
        if (!rows.has(card)) rows.set(card, { card, lists: 0, copies: 0, spread: {} });
        const row = rows.get(card);
        row.lists += 1;
        row.copies += count;
        row.spread[count] = (row.spread[count] || 0) + 1;
      }
    }
    return [...rows.values()].map((row) => ({
      ...row,
      share: row.lists / decks.length,
      average: row.copies / row.lists,
    }));
  },

  // For one card: each leader's lists, and how many of them run it.
  leadersFor(decks, card, section) {
    const leaders = new Map();
    for (const deck of decks) {
      if (!leaders.has(deck.leader)) leaders.set(deck.leader, { leader: deck.leader, lists: 0, total: 0 });
      const row = leaders.get(deck.leader);
      row.total += 1;
      if (SwuStats.copiesIn(deck, section).has(card)) row.lists += 1;
    }
    return [...leaders.values()].filter((row) => row.lists).sort((a, b) => b.lists - a.lists || a.total - b.total);
  },
};
if (typeof module !== "undefined") module.exports = SwuStats;
