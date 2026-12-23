// Run with: node --test pipeline/popularity/stats.test.cjs
const test = require("node:test");
const assert = require("node:assert");
const S = require("../../data/popularity/stats.js");

const data = {
  events: [{ players: 40 }, { players: 10 }],
  leaders: { A: { aspects: ["Command", "Villainy"] }, B: { aspects: ["Command", "Heroism"] } },
  bases: {
    "Dune Sea": { group: "Vigilance 30 HP", aspects: ["Vigilance"] },
    Freetown: { group: "Vigilance 30 HP", aspects: ["Vigilance"] },
    Special: { group: null, aspects: [] },
  },
  decks: [
    { event: 0, leader: "A", base: "Dune Sea", main: [[0, 3], [1, 1]], side: [[1, 2]] },
    { event: 0, leader: "A", base: "Freetown", main: [[0, 2]], side: [] },
    { event: 1, leader: "B", base: "Special", main: [[1, 3]], side: [[0, 1]] },
  ],
};

test("filters by leader, base group, single base and event size", () => {
  assert.equal(S.filterDecks(data, {}).length, 3);
  assert.equal(S.filterDecks(data, { leader: "A" }).length, 2);
  assert.equal(S.filterDecks(data, { base: "group:Vigilance 30 HP" }).length, 2);
  assert.equal(S.filterDecks(data, { base: "base:Freetown" }).length, 1);
  assert.equal(S.filterDecks(data, { minPlayers: 16 }).length, 2);
});

test("aspects are matched against leader and base together", () => {
  assert.equal(S.filterDecks(data, { aspects: ["Command"] }).length, 3);
  assert.equal(S.filterDecks(data, { aspects: ["Vigilance", "Villainy"] }).length, 2);
  assert.equal(S.filterDecks(data, { aspects: ["Heroism", "Villainy"] }).length, 0);
});

test("cards fit when all their aspects are chosen, or any of them in wider mode", () => {
  const both = { aspects: ["Vigilance", "Villainy"] };
  assert.equal(S.cardFits(both, ["Vigilance"]), false);
  assert.equal(S.cardFits(both, ["Vigilance"], true), true);
  assert.equal(S.cardFits(both, ["Vigilance", "Villainy", "Command"]), true);
  assert.equal(S.cardFits(both, ["Command"], true), false);
  assert.equal(S.cardFits({ aspects: [] }, ["Command"]), true);
});

test("share counts lists, average counts copies in lists that run the card", () => {
  const row = S.cardUsage(data.decks, "main").find((r) => r.card === 0);
  assert.equal(row.lists, 2);
  assert.equal(row.share, 2 / 3);
  assert.equal(row.average, 2.5);
  assert.deepEqual(row.spread, { 2: 1, 3: 1 });
});

test("main plus sideboard adds copies but counts each list once", () => {
  const row = S.cardUsage(data.decks, "both").find((r) => r.card === 1);
  assert.equal(row.lists, 2);
  assert.deepEqual(row.spread, { 3: 2 });
});

test("leaders for a card", () => {
  assert.deepEqual(S.leadersFor(data.decks, 0, "main"), [{ leader: "A", lists: 2, total: 2 }]);
});
