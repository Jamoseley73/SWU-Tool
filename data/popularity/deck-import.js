// Reads a deck copied from SWUDB ("Copy Melee" or "Copy JSON") and matches it to the names in our data.
// No page code in here, so it can be tested alone.
{
  // Capitals, accents and punctuation can differ between sites, so names are compared without them.
  const plain = (name) => name.normalize("NFD").toLowerCase().replace(/[^a-z0-9|]/g, "");

  // "HMW_7" for a picture named "09010007_EN_...". Pictures from the first sets look like "SWH_01_030_...".
  const numberOf = (entry) => {
    const digits = /01(\d{4})_EN_|^SWH_01_(\d+)_/.exec(entry.image);
    return digits ? `${entry.sets[0]}_${+(digits[1] || digits[2])}` : "";
  };

  const HEADINGS = {
    leader: "leader", leaders: "leader", base: "base",
    maindeck: "main", "main deck": "main", deck: "main", sideboard: "side",
  };

  function readText(text) {
    const parts = { leader: [], base: [], main: [], side: [] };
    let part = "";
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      const heading = HEADINGS[line.toLowerCase().replace(/:$/, "")];
      if (heading) part = heading;
      else if (line && part) {
        const [, count, name] = /^(?:(\d+)\s*x?\s*(?:\|\s*|\s))?(.+)$/i.exec(line);
        parts[part].push({ name: name.replace(/\s+\([A-Z0-9]{2,4}\)$/, "").replace(/\s*\|\s*/g, " | "), count: count ? +count : 1 });
      }
    }
    return parts;
  }

  function readJson(text) {
    let deck;
    try { deck = JSON.parse(text); } catch { return null; }
    const cards = (list) => (Array.isArray(list) ? list : [list]).flatMap((entry) => {
      const id = /^([A-Z0-9]+)_0*(\d+)$/.exec(entry?.id || "");
      return id ? [{ name: entry.id, id: `${id[1]}_${id[2]}`, count: Number(entry.count) || 1 }] : [];
    });
    return { leader: cards(deck?.leader), base: cards(deck?.base), main: cards(deck?.deck), side: cards(deck?.sideboard) };
  }

  // Returns null when the text is not a deck. leader and base are { name, key }, and cards are
  // { name, main, side, key }. key finds the entry in our data, and is null when no Top 8 list has it.
  function readDeck(text, data) {
    const json = text.trim().startsWith("{");
    const parts = json ? readJson(text) : readText(text);
    if (!parts?.leader.length && !parts?.base.length) return null;

    const finder = (entries) => {
      const keys = new Map(entries.map(([key, name, entry]) => [json ? numberOf(entry) : plain(name), key]));
      return (card) => keys.get(json ? card.id : plain(card.name)) ?? null;
    };
    const named = (kind) => finder(Object.entries(kind).map(([name, entry]) => [name, name, entry]));
    const one = (card, find) => (card ? { name: card.name, key: find(card) } : null);

    const cards = new Map();
    for (const part of ["main", "side"]) {
      for (const { name, id, count } of parts[part]) {
        if (!cards.has(name)) cards.set(name, { name, id, main: 0, side: 0 });
        cards.get(name)[part] += count;
      }
    }
    const findCard = finder(data.cards.map((card, i) => [i, card.name, card]));
    return {
      json,
      leader: one(parts.leader[0], named(data.leaders)),
      base: one(parts.base[0], named(data.bases)),
      cards: [...cards.values()].map(({ name, id, main, side }) => ({ name, main, side, key: findCard({ name, id }) })),
    };
  }

  if (typeof module === "object") module.exports = { readDeck };
  else window.SwuDeck = { readDeck };
}
