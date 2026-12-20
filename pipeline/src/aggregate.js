// Turns raw events (tournament + decklists + match results) into the numbers
// the site shows. Pure functions: no downloads, no files, easy to test.
import { archetypeKey, baseLabel, slugify, shortName, ASPECT_COLOR } from './archetypes.js';

const up = (s) => (s ? String(s).toUpperCase() : null);
const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

// name -> { set, type, cost, arena, traits, keywords, text, power, hp, unique }
export function indexCards(cards) {
  const byName = new Map();
  for (const c of cards) {
    const prev = byName.get(c.name);
    const sets = new Set([...(prev?.sets ?? []), up(c.set)].filter(Boolean));
    byName.set(c.name, {
      name: c.name,
      set: prev?.set ?? up(c.set),
      sets: [...sets],
      type: c.type,
      cost: c.cost,
      arena: c.arena || null,
      traits: c.trait ? c.trait.split(',').map((t) => t.trim()) : [],
      keywords: c.keywords ? c.keywords.split(',').map((t) => t.trim()).filter(Boolean) : [],
      text: c.frontText || '',
      power: c.power === null || c.power === '' ? null : Number(c.power),
      hp: c.hp ?? null,
      upgrade_power: c.upgradePower ?? null,
      upgrade_hp: c.upgradeHp ?? null,
      unique: !!c.unique,
      aspects: c.aspect ? c.aspect.split(',').map((a) => a.trim()) : [],
    });
  }
  return byName;
}

function deckArchetype(d) {
  const group = d.baseCard?.baseGroup ?? d.baseName;
  const aspect = d.baseCard?.aspect ?? '';
  return {
    key: archetypeKey(d.leaderName, group, aspect),
    leader: { card: d.leaderName, set: up(d.leaderCard?.set) },
    leaderAspects: d.leaderCard?.aspect ? d.leaderCard.aspect.split(',').map((a) => a.trim()) : [],
    baseGroup: group,
    baseAspect: aspect,
    baseCard: { card: d.baseName, set: up(d.baseCard?.set) },
  };
}

function matchArchetype(leader, baseGroup, aspect) {
  return archetypeKey(leader, baseGroup, aspect);
}

// One pass over all events in a window.
export function buildWindow(events, cardIndex, { suspended = new Set(), minDecksForPage = 20 } = {}) {
  const archetypes = new Map();
  const cardDecks = new Map(); // card name -> number of decks running it (main or side)
  let totalDecks = 0;
  const missingCards = new Set();

  const getArch = (a) => {
    if (!archetypes.has(a.key)) {
      archetypes.set(a.key, {
        key: a.key,
        leader: a.leader,
        aspects: [...a.leaderAspects, ...(a.baseAspect ? [a.baseAspect] : [])],
        base_group: a.baseGroup,
        base_aspect: a.baseAspect || null,
        base_label: baseLabel(a.baseGroup, a.baseAspect),
        base_cards: new Map(),
        decks: 0,
        top8s: 0,
        event_wins: 0,
        cards: new Map(),
        shape: { cost: 0, cards: 0, units: 0, events: 0, upgrades: 0, ground: 0, space: 0 },
        vs: new Map(),
      });
    }
    return archetypes.get(a.key);
  };

  for (const ev of events) {
    for (const d of ev.decklists) {
      const a = deckArchetype(d);
      const arch = getArch(a);
      totalDecks++;
      arch.decks++;
      if (d.standing && d.standing <= 8) arch.top8s++;
      if (d.standing === 1) arch.event_wins++;
      arch.base_cards.set(a.baseCard.card, { ...a.baseCard, count: (arch.base_cards.get(a.baseCard.card)?.count ?? 0) + 1 });

      const inDeck = new Map(); // name -> { main, side }
      for (const c of d.cards) {
        if (c.section !== 'MainDeck' && c.section !== 'Sideboard') continue;
        const e = inDeck.get(c.cardName) ?? { main: 0, side: 0 };
        if (c.section === 'MainDeck') e.main += c.count;
        else e.side += c.count;
        inDeck.set(c.cardName, e);

        if (c.section === 'MainDeck') {
          const info = cardIndex.get(c.cardName);
          if (!info) missingCards.add(c.cardName);
          const type = info?.type ?? c.card?.type;
          arch.shape.cards += c.count;
          if (typeof (info?.cost ?? c.card?.cost) === 'number') arch.shape.cost += (info?.cost ?? c.card.cost) * c.count;
          if (type === 'Unit') arch.shape.units += c.count;
          if (type === 'Event') arch.shape.events += c.count;
          if (type === 'Upgrade') arch.shape.upgrades += c.count;
          if (info?.arena === 'Ground') arch.shape.ground += c.count;
          if (info?.arena === 'Space') arch.shape.space += c.count;
        }
      }
      for (const [name, e] of inDeck) {
        cardDecks.set(name, (cardDecks.get(name) ?? 0) + 1);
        const s = arch.cards.get(name) ?? { decks: 0, main_decks: 0, side_decks: 0, main_copies: 0, side_copies: 0 };
        s.decks++;
        if (e.main) { s.main_decks++; s.main_copies += e.main; }
        if (e.side) { s.side_decks++; s.side_copies += e.side; }
        arch.cards.set(name, s);
      }
    }

    // Match results: each match appears once from each player's side; count our side only.
    for (const m of ev.matchups) {
      const me = matchArchetype(m.leader, m.baseGroup, m.aspect);
      const opp = matchArchetype(m.opponentLeader, m.opponentBaseGroup, m.opponentAspect);
      const arch = archetypes.get(me);
      if (!arch) continue; // archetype with no decklist in our data
      const r = arch.vs.get(opp) ?? { wins: 0, losses: 0, draws: 0 };
      r.wins += m.wins;
      r.losses += m.losses;
      r.draws += m.draws;
      arch.vs.set(opp, r);
    }
  }

  const cardInfo = (name) => {
    const i = cardIndex.get(name);
    return { card: name, set: i?.set ?? null, type: i?.type ?? null, cost: i?.cost ?? null };
  };

  const sorted = [...archetypes.values()].sort((a, b) => b.decks - a.decks);
  const idOf = new Map();
  for (const a of sorted) {
    let id = slugify(`${shortName(a.leader.card)}-${a.base_label}`);
    while ([...idOf.values()].includes(id)) id += '-2';
    idOf.set(a.key, id);
  }
  const pageKeys = new Set(sorted.filter((a) => a.decks >= minDecksForPage).map((a) => a.key));

  const summarize = (a) => {
    let wins = 0, losses = 0, draws = 0;
    for (const [opp, r] of a.vs) {
      if (opp === a.key) continue; // mirror matches tell us nothing about the deck
      wins += r.wins; losses += r.losses; draws += r.draws;
    }
    return {
      id: idOf.get(a.key),
      leader: a.leader,
      base: { label: a.base_label, group: a.base_group, aspect: a.base_aspect, color: ASPECT_COLOR[a.base_aspect] ?? null },
      aspects: [...new Set(a.aspects)],
      decks: a.decks,
      meta_share_pct: round((100 * a.decks) / totalDecks, 2),
      top8s: a.top8s,
      event_wins: a.event_wins,
      record: { wins, losses, draws, games: wins + losses + draws },
      has_page: pageKeys.has(a.key),
    };
  };

  const decks = sorted.filter((a) => pageKeys.has(a.key)).map((a) => {
    const n = a.decks;
    const cards = [...a.cards.entries()]
      .map(([name, s]) => ({
        ...cardInfo(name),
        pct_of_lists: round((100 * s.decks) / n),
        main_pct: round((100 * s.main_decks) / n),
        side_pct: round((100 * s.side_decks) / n),
        avg_main_copies: s.main_decks ? round(s.main_copies / s.main_decks, 2) : 0,
        avg_side_copies: s.side_decks ? round(s.side_copies / s.side_decks, 2) : 0,
        suspended: suspended.has(name) || undefined,
      }))
      .sort((x, y) => y.pct_of_lists - x.pct_of_lists || x.card.localeCompare(y.card));

    // Matchups vs other archetypes that have their own page; everything else is "other".
    const vs = new Map();
    for (const [opp, r] of a.vs) {
      if (opp === a.key) continue;
      const id = pageKeys.has(opp) ? idOf.get(opp) : 'other';
      const acc = vs.get(id) ?? { vs: id, wins: 0, losses: 0, draws: 0 };
      acc.wins += r.wins; acc.losses += r.losses; acc.draws += r.draws;
      vs.set(id, acc);
    }
    const mirror = a.vs.get(a.key);

    return {
      ...summarize(a),
      base_cards: [...a.base_cards.values()].sort((x, y) => y.count - x.count),
      shape: {
        lists: n,
        avg_cost: round(a.shape.cost / Math.max(1, a.shape.cards), 2),
        units: round(a.shape.units / n),
        events: round(a.shape.events / n),
        upgrades: round(a.shape.upgrades / n),
        ground_units: round(a.shape.ground / n),
        space_units: round(a.shape.space / n),
        main_cards: round(a.shape.cards / n),
      },
      // Cards in fewer than 2% of this archetype's lists are left out to keep the file small.
      cards: cards
        .filter((c) => c.main_pct >= 2)
        .map(({ side_pct, avg_side_copies, ...c }) => c)
        .sort((x, y) => y.main_pct - x.main_pct || x.card.localeCompare(y.card)),
      sideboard: cards
        .filter((c) => c.side_pct >= 2)
        .map((c) => ({ card: c.card, set: c.set, pct_of_lists: c.side_pct, avg_copies: c.avg_side_copies }))
        .sort((x, y) => y.pct_of_lists - x.pct_of_lists),
      matchups: [...vs.values()].map((r) => ({ ...r, games: r.wins + r.losses + r.draws })).filter((r) => r.games > 0),
      mirror_games: mirror ? mirror.wins + mirror.losses + mirror.draws : 0,
    };
  });

  const playability = [...cardDecks.entries()]
    .map(([name, k]) => ({ ...cardInfo(name), play_pct: round((100 * k) / totalDecks, 2), suspended: suspended.has(name) || undefined }))
    .sort((x, y) => y.play_pct - x.play_pct);

  return {
    total_decks: totalDecks,
    archetype_count: archetypes.size,
    decks,
    all_archetypes: sorted.map(summarize),
    playability,
    missing_cards: [...missingCards],
  };
}
