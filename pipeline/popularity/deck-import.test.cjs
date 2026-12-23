// Run with: node --test pipeline/popularity/deck-import.test.cjs
const test = require("node:test");
const assert = require("node:assert");
const { readDeck } = require("../../data/popularity/deck-import.js");

const data = {
  leaders: {
    "Darth Vader | Might of the Empire": { sets: ["HMW"], image: "09010007_EN_Darth_Vader_Leader_x.webp" },
    "Darth Vader | Icon": { sets: ["IC27"], image: "IC_27010001_EN_Darth_Vader_Leader_x.webp" },
  },
  bases: {
    "Origin Tree": { sets: ["HMW"], image: "09010024_EN_Origin_Tree_Base_x.webp" },
    "Chopper Base": { sets: ["SOR"], image: "SWH_01_030_Chopper_Base_Base_x.webp" },
  },
  cards: [
    { name: "Eject", sets: ["JTL"], image: "04010126_EN_Eject_x.webp" },
    { name: "Padmé Amidala | What's Next?", sets: ["HMW"], image: "09010100_EN_Padme_x.webp" },
  ],
};
const MELEE = "Leader\n1 | Darth Vader | Might of the Empire\n\nBase\n1 | Origin Tree\n\nMainDeck\n3 | Eject\n2 | Padme Amidala | What’s Next?\n1 | New Card | Title\n\nSideboard\n1 | Eject";

test("reads SWUDB's Melee copy", () => {
  const deck = readDeck(MELEE, data);
  assert.equal(deck.leader.key, "Darth Vader | Might of the Empire");
  assert.equal(deck.base.key, "Origin Tree");
  assert.deepEqual(deck.cards, [
    { name: "Eject", main: 3, side: 1, key: 0 },
    { name: "Padme Amidala | What’s Next?", main: 2, side: 0, key: 1 },
    { name: "New Card | Title", main: 1, side: 0, key: null },
  ]);
});

test("reads SWUDB's JSON copy", () => {
  const json = (leader, base) => JSON.stringify({ metadata: {}, leader: { id: leader, count: 1 }, base: { id: base, count: 1 }, deck: [{ id: "JTL_126", count: 3 }], sideboard: [{ id: "JTL_126", count: 1 }] });
  const deck = readDeck(json("HMW_007", "HMW_024"), data);
  assert.deepEqual([deck.leader.key, deck.base.key], ["Darth Vader | Might of the Empire", "Origin Tree"]);
  assert.deepEqual(deck.cards, [{ name: "JTL_126", main: 3, side: 1, key: 0 }]);
  const icons = readDeck(json("IC27_001", "SOR_030"), data);
  assert.deepEqual([icons.leader.key, icons.base.key], ["Darth Vader | Icon", "Chopper Base"]);
});

test("tells an unknown leader from text that is not a deck", () => {
  const deck = readDeck("Leader\n1 | Someone New | Title\nBase\n1 | Origin Tree", data);
  assert.deepEqual([deck.leader, deck.base.key], [{ name: "Someone New | Title", key: null }, "Origin Tree"]);
  for (const text of ["", "hello", "{}", "{broken", "https://swudb.com/deck/abc"]) assert.equal(readDeck(text, data), null);
});
