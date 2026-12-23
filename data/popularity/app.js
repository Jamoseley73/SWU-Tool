{
  const data = window.SWU_DATA;
  const $ = (id) => document.getElementById(id);
  const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const percent = (share) => (share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`);
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const day = (iso) => new Date(`${iso}T12:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  // "Bossk | Cruel Hunter" from sets ["LAW"] reads as "Bossk, Cruel Hunter (LAW)"
  const label = (name, sets) => name.replace(" | ", ", ") + (sets.length ? ` (${sets.join(", ")})` : "");
  const cardLabel = (card) => label(card.name, card.sets);
  const leaderLabel = (name) => label(name, data.leaders[name].sets);

  const PAGE = 60;
  // aspects is a comma-separated list. Leader and aspects are alternatives: picking one clears the other.
  const choice = { leader: "", base: "", aspects: "", wider: "" };
  const ASPECTS = ["Vigilance", "Command", "Aggression", "Cunning", "Heroism", "Villainy"];
  const chosenAspects = () => choice.aspects.split(",").filter(Boolean);
  const andList = (words) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]);
  const FILTERS = ["leader", "base", "search", "section", "type", "cost", "share", "players", "sort", "aspects", "wider"];
  const STORE = "swu-popularity-choices";
  const valueOf = (id) => (id in choice ? choice[id] : $(id).value);
  let shown = PAGE;

  // The deck copied from SWUDB, as SwuDeck.readDeck returns it, or null. view is "in", "out" or "all".
  const DECK_STORE = "swu-popularity-deck";
  const HOW = "On SWUDB, open your deck, tap Export deck, then Copy Melee.";
  let deck = null;
  let deckText = "";
  let view = "all";

  const tally = (items) => {
    const counts = new Map();
    for (const item of items) if (item) counts.set(item, (counts.get(item) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const option = (value, text) => `<option value="${esc(value)}">${esc(text)}</option>`;

  // A card picture. The name underneath shows if the picture is missing.
  const pic = (item, name, flat, alt = "") =>
    `<span class="pic${flat ? " flat" : ""}"><span aria-hidden="true">${esc(name)}</span>${item.image ? `<img src="images/${esc(item.image)}" alt="${esc(alt)}" loading="lazy">` : ""}</span>`;
  const leaderPic = (name) => pic(data.leaders[name], leaderLabel(name), true);
  const basePic = (name) => pic(data.bases[name], baseLabel(name), true);
  const baseLabel = (name) => label(name, data.bases[name].sets);

  const minPlayers = () => +$("players").value;
  const leaderTally = () => tally(SwuStats.filterDecks(data, { minPlayers: minPlayers() }).map((d) => d.leader));
  const baseTally = () => tally(SwuStats.filterDecks(data, { leader: choice.leader, aspects: chosenAspects(), minPlayers: minPlayers() }).map((d) => d.base));

  // Kinds of base that more than one base belongs to, such as "Vigilance 30 HP".
  const SHARED = new Set(data ? tally(Object.values(data.bases).map((b) => b.group)).filter(([, n]) => n > 1).map(([g]) => g) : []);

  // Base groups, each with its list count and the most played base in it for the picture.
  function groupTally() {
    const groups = new Map();
    for (const [base, n] of baseTally()) {
      const name = data.bases[base].group;
      if (!name) continue;
      if (!groups.has(name)) groups.set(name, { name, lists: 0, top: base });
      groups.get(name).lists += n;
    }
    return [...groups.values()].filter((g) => SHARED.has(g.name)).sort((a, b) => b.lists - a.lists);
  }

  // Go back to "any" when a choice has no lists left, such as after changing the leader.
  function dropEmptyChoices() {
    if (choice.leader && !leaderTally().some(([name]) => name === choice.leader)) choice.leader = "";
    const { base } = choice;
    if (base && !baseTally().some(([name]) => base === `base:${name}` || base === `group:${data.bases[name].group}`)) choice.base = "";
  }

  function drawChoices() {
    const empty = (text) => `<span class="pic flat empty"><span>${text}</span></span>`;
    const button = (picture, kind, name) => `${picture}<span>${kind}<b>${esc(name)}</b></span>`;
    $("leader").innerHTML = choice.leader
      ? button(leaderPic(choice.leader), "Leader", leaderLabel(choice.leader))
      : button(empty("Choose"), "Leader", "Any leader");
    const [kind, name] = [choice.base.slice(0, choice.base.indexOf(":")), choice.base.slice(choice.base.indexOf(":") + 1)];
    const top = baseTally().find(([base]) => data.bases[base].group === name);
    $("base").innerHTML = kind === "base" ? button(basePic(name), "Base", baseLabel(name))
      : kind === "group" ? button(basePic(top[0]), "Base", `Any ${name}`)
      : button(empty("Choose"), "Base", "Any base");
  }

  function drawAspects() {
    const chosen = chosenAspects();
    $("aspects").innerHTML = ASPECTS.map((aspect) => {
      const on = chosen.includes(aspect);
      // An aspect that no Top 8 list combines with the ones already chosen can't be added.
      const possible = on || SwuStats.filterDecks(data, { aspects: [...chosen, aspect], minPlayers: minPlayers() }).length > 0;
      return `<button type="button" data-aspect="${aspect}" aria-pressed="${on}"${possible ? "" : " disabled"}><img src="icons/${aspect}.webp" alt="">${aspect}</button>`;
    }).join("");
    $("widerbox").hidden = !chosen.length;
    $("wider").checked = Boolean(choice.wider);
  }

  function openBox(title, html) {
    $("boxtitle").textContent = title;
    $("boxbody").innerHTML = html;
    if (!$("box").open) $("box").showModal();
    $("box").scrollTop = 0;
  }

  const tile = (kind, value, picture, name, text) =>
    `<button type="button" data-kind="${kind}" data-value="${esc(value)}" aria-pressed="${choice[kind] === value}" aria-label="${esc(`${name}, ${text}`)}">${picture}${esc(text)}</button>`;
  const anyTile = (kind) => `<button type="button" class="any" data-kind="${kind}" data-value="">Any ${kind}</button>`;

  function pickLeader() {
    openBox("Pick a leader", `${anyTile("leader")}<div class="tiles">${leaderTally()
      .map(([name, n]) => tile("leader", name, leaderPic(name), leaderLabel(name), plural(n, "list"))).join("")}</div>`);
  }

  function pickBase() {
    const groups = groupTally();
    openBox("Pick a base", `${anyTile("base")}
      ${groups.length ? `<h3>Same aspect and HP</h3><div class="tiles">${groups
        .map((g) => tile("base", `group:${g.name}`, basePic(g.top), `Any ${g.name}`, `Any ${g.name}: ${plural(g.lists, "list")}`)).join("")}</div>` : ""}
      <h3>One exact base</h3><div class="tiles">${baseTally()
        .map(([name, n]) => tile("base", `base:${name}`, basePic(name), baseLabel(name), plural(n, "list"))).join("")}</div>`);
  }

  // Every aspect on the deck's leader and base, or "" when we don't know one of them.
  function deckAspects() {
    if (!deck?.leader?.key || !deck.base?.key) return "";
    const has = [...data.leaders[deck.leader.key].aspects, ...data.bases[deck.base.key].aspects];
    return ASPECTS.filter((aspect) => has.includes(aspect)).join(",");
  }

  function compareWithDeck() {
    choice.leader = deck.leader?.key || "";
    choice.base = deck.base?.key ? `base:${deck.base.key}` : "";
    choice.aspects = "";
    choice.wider = "";
  }

  function compareWithAspects() {
    choice.leader = "";
    choice.base = "";
    choice.aspects = deckAspects();
    choice.wider = "";
  }

  function drawDeck() {
    $("deckbar").hidden = $("removedeck").hidden = !deck;
    if (!deck) return;
    for (const button of $("views").children) button.setAttribute("aria-pressed", button.dataset.view === view);
    const aspects = deckAspects();
    $("scopes").hidden = !aspects;
    const byAspect = !choice.leader && !choice.base && choice.aspects === aspects;
    const byDeck = choice.leader === deck.leader?.key && choice.base === pairedBase();
    const [first, second] = $("scopes").children;
    first.textContent = pairedBase() ? "This leader and base" : "This leader";
    first.setAttribute("aria-pressed", byDeck);
    second.setAttribute("aria-pressed", byAspect);
  }

  // The deck's base as a choice, or "" when no list pairs it with the deck's leader.
  function pairedBase() {
    const base = deck.base?.key ? `base:${deck.base.key}` : "";
    return base && SwuStats.filterDecks(data, { leader: deck.leader?.key || "", base, minPlayers: minPlayers() }).length ? base : "";
  }

  const copiesText = (card) => [card.main && `${card.main} main`, card.side && `${card.side} side`].filter(Boolean).join(", ");

  // Returns true when the text was a deck.
  function useDeck(text) {
    const read = SwuDeck.readDeck(text, data);
    if (!read) return false;
    deck = read;
    deckText = text;
    view = "in";
    compareWithDeck();
    $("pastebox").hidden = true;
    $("paste").value = "";
    const sum = (part) => deck.cards.reduce((n, card) => n + card[part], 0);
    const notes = [`Read ${sum("main")} main deck and ${sum("side")} sideboard cards.`];
    if (deck.json && (!deck.leader?.key || !deck.base?.key || deck.cards.some((card) => card.key === null))) {
      notes.push("Some card numbers didn't match our data. Copy Melee uses names and matches more cards.");
    } else {
      const unknown = [deck.leader, deck.base].filter((card) => card && !card.key).map((card) => card.name.replace(" | ", ", "));
      if (unknown.length) notes.push(`No Top 8 lists use ${unknown.join(" or ")}.`);
      else if (deck.leader && deck.base && !pairedBase()) notes.push(`No Top 8 lists pair this leader with ${deck.base.name}, so any base is shown.`);
    }
    $("deckstatus").textContent = notes.join(" ");
    refresh();
    $("deckbar").scrollIntoView({ block: "start" });
    return true;
  }

  function removeDeck() {
    deck = null;
    view = "all";
    $("deckstatus").textContent = HOW;
  }

  // One row per card in the deck, including the ones that no list here runs.
  function deckRows(usage) {
    const used = new Map(usage.map((row) => [row.card, row]));
    return deck.cards.filter((card) => card.key !== null)
      .map((card) => used.get(card.key) || { card: card.key, lists: 0, copies: 0, spread: {}, share: 0, average: 0 });
  }

  // mine is for a card in the deck, which shows even when it is suspended or outside the chosen aspects.
  function matches(card, mine = false) {
    const words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean);
    const text = `${card.name} ${card.sets.join(" ")} ${card.text}`.toLowerCase();
    const chosen = chosenAspects();
    const cost = $("cost").value;
    return (mine || (!card.suspended && SwuStats.cardFits(card, chosen, Boolean(choice.wider))))
      && words.every((word) => text.includes(word))
      && (!$("type").value || card.type === $("type").value)
      && (!cost || (cost === "7+" ? card.cost >= 7 : card.cost === +cost));
  }

  const SORTS = {
    share: (a, b) => b.lists - a.lists || b.average - a.average,
    average: (a, b) => b.average - a.average || b.lists - a.lists,
    cost: (a, b) => (data.cards[a.card].cost ?? 99) - (data.cards[b.card].cost ?? 99) || b.lists - a.lists,
    name: () => 0,
  };

  const bar = (share) => `<span class="bar"><i style="width:${share * 100}%"></i></span>`;

  function cardTile(row, total) {
    const card = data.cards[row.card];
    const mine = deck?.cards.find((c) => c.key === row.card);
    const own = mine ? `Yours: ${copiesText(mine)}${card.suspended ? " (suspended)" : ""}` : "";
    const summary = `${cardLabel(card)}, in ${percent(row.share)} of lists${own ? `. ${own}` : ""}`;
    return `<li><button type="button" data-card="${row.card}" aria-label="${esc(summary)}">
      ${pic(card, cardLabel(card), false)}
      <span class="cap"><b>${percent(row.share)}</b>${row.lists ? `<strong>${row.average.toFixed(1)} per deck</strong>` : ""}</span>
      ${bar(row.share)}<span class="lists">${row.lists} of ${plural(total, "list")}</span>
      ${own ? `<span class="mine">${own}</span>` : ""}
    </button></li>`;
  }

  function openCard(row, decks) {
    const card = data.cards[row.card];
    const copies = Object.entries(row.spread).map(([n, lists]) =>
      `<tr><td>${n === "1" ? "1 copy" : `${n} copies`}</td><td>${plural(lists, "list")}</td><td>${percent(lists / row.lists)}</td></tr><tr class="barrow"><td colspan="3">${bar(lists / row.lists)}</td></tr>`).join("");
    const leaders = choice.leader ? [] : SwuStats.leadersFor(decks, row.card, $("section").value).slice(0, 12);
    openBox(cardLabel(card), `<div class="detail">
      ${pic(card, cardLabel(card), false, `${cardLabel(card)}. ${card.text}`)}
      <div>
        <h3>In ${row.lists} of ${plural(decks.length, "list")} (${percent(row.share)})</h3><table>${copies}</table>
        ${leaders.length ? `<h3>Leaders running it</h3><div class="runs">${leaders.map((l) =>
          `<div>${pic(data.leaders[l.leader], leaderLabel(l.leader), true, leaderLabel(l.leader))}${bar(l.lists / l.total)}${l.lists} of ${plural(l.total, "list")}</div>`).join("")}</div>` : ""}
      </div></div>`);
  }

  function render() {
    const { leader, base } = choice;
    const section = $("section").value;
    const decks = SwuStats.filterDecks(data, { leader, base, aspects: chosenAspects(), minPlayers: minPlayers() });
    const events = new Set(decks.map((d) => d.event)).size;

    $("small").hidden = decks.length >= 10;
    $("small").textContent = decks.length
      ? `Small sample: one list moves a percentage by ${Math.round(100 / decks.length)} points.`
      : "No Top 8 lists match these choices.";

    const own = new Set(deck?.cards.map((card) => card.key));
    const usage = SwuStats.cardUsage(decks, section);
    const rows = (view === "in" ? deckRows(usage) : view === "out" ? usage.filter((row) => !own.has(row.card)) : usage)
      .filter((row) => row.share >= +$("share").value && matches(data.cards[row.card], view === "in"))
      .sort((a, b) => SORTS[$("sort").value](a, b) || data.cards[a.card].name.localeCompare(data.cards[b.card].name));
    const chosen = chosenAspects();
    const scope = `${plural(decks.length, "Top 8 list")}${chosen.length ? ` with ${andList(chosen)}` : ""} from ${plural(events, "event")}`;
    const what = { in: " from your deck", out: " not in your deck", all: "" }[view];
    $("count").innerHTML = `<b>${rows.length ? plural(rows.length, view === "all" ? "card" : "different card") + what : "No cards found"}</b>${{ in: ", compared with", out: ", from", all: " in" }[view]} ${esc(scope)}`;
    const absent = view === "in" ? deck.cards.filter((card) => card.key === null) : [];
    $("absent").hidden = !absent.length;
    $("absent").textContent = `${deck?.json ? "Not matched to our data" : "Not in any Top 8 list"}: ${absent.map((card) => `${card.name.replace(" | ", ", ")} (${copiesText(card)})`).join("; ")}.`;
    const active = ["section", "type", "cost", "share", "players"].filter((id) => $(id).selectedIndex > 0).length;
    $("active").textContent = active ? ` (${active} on)` : "";
    $("cards").innerHTML = rows.slice(0, shown).map((row) => cardTile(row, decks.length)).join("");
    $("more").hidden = rows.length <= shown;

    const byCard = new Map(rows.map((row) => [row.card, row]));
    $("cards").onclick = (event) => {
      const button = event.target.closest("button");
      if (button) openCard(byCard.get(+button.dataset.card), decks);
    };
  }

  function refresh() {
    dropEmptyChoices();
    drawChoices();
    drawAspects();
    drawDeck();
    shown = PAGE;
    render();
    try { localStorage.setItem(STORE, JSON.stringify(FILTERS.map(valueOf)));
      if (deck) localStorage.setItem(DECK_STORE, JSON.stringify({ text: deckText, view }));
      else localStorage.removeItem(DECK_STORE);
    } catch { /* storage is optional */ }
  }

  function start() {
    if (!data) {
      $("count").textContent = "The tournament data has not been collected yet. Run pipeline/popularity/build_popularity.py first.";
      return;
    }
    const last = data.events.reduce((a, e) => (e.date > a ? e.date : a), data.window.start);
    $("scope").textContent = `Planetary Qualifier Top 8 decks, ${data.window.label}, ${day(data.window.start)} to ${day(last)}`;
    const missing = data.skippedLists ? ` ${plural(data.skippedLists, "Top 8 player")} had no usable list and ${data.skippedLists === 1 ? "is" : "are"} not counted.` : "";
    $("notes").textContent = `Data collected ${new Date(data.updated).toLocaleString()}. Sector Qualifiers, events with a Draft portion and suspended cards are left out.${missing} Reprinted cards show the set they were first printed in. In very small events most players make the Top 8. The event size filter leaves those out.`;
    $("type").innerHTML = option("", "Any") + tally(data.cards.map((c) => c.type)).map(([t]) => option(t, t)).join("");
    try {
      const saved = JSON.parse(localStorage.getItem(STORE)) || [];
      FILTERS.forEach((id, i) => {
        if (saved[i] === undefined) return;
        if (id in choice) choice[id] = saved[i];
        else $(id).value = saved[i];
        if ($(id).selectedIndex < 0) $(id).selectedIndex = 0;
      });
    } catch { /* storage is optional */ }
    $("deckstatus").textContent = HOW;
    try {
      // The deck is kept as text and read again, because card positions change when the data is updated.
      const saved = JSON.parse(localStorage.getItem(DECK_STORE));
      deck = saved && SwuDeck.readDeck(saved.text, data);
      if (deck) {
        deckText = saved.text;
        view = ["in", "out", "all"].includes(saved.view) ? saved.view : "in";
        $("deckstatus").textContent = "Showing the deck you copied last. Copy it again after you change it.";
      }
    } catch { /* storage is optional */ }
    refresh();

    $("filterbox").open = matchMedia("(min-width: 761px)").matches;
    for (const id of FILTERS) if (!(id in choice)) $(id).addEventListener("input", refresh);
    $("leader").addEventListener("click", pickLeader);
    $("base").addEventListener("click", pickBase);
    $("aspects").addEventListener("click", (event) => {
      const aspect = event.target.closest("button")?.dataset.aspect;
      if (!aspect) return;
      const chosen = chosenAspects();
      choice.aspects = ASPECTS.filter((a) => (a === aspect ? !chosen.includes(a) : chosen.includes(a))).join(",");
      choice.leader = "";
      refresh();
      $("aspects").querySelector(`[data-aspect=${aspect}]`).focus();
    });
    $("usedeck").addEventListener("click", async () => {
      let text = "";
      // Some browsers, and a page opened by double click, don't allow reading what was copied.
      try { text = await navigator.clipboard.readText(); } catch { /* the paste box covers this */ }
      if (text && useDeck(text)) return;
      $("deckstatus").textContent = text ? `What you copied isn't a SWUDB deck. ${HOW}` : HOW;
      $("pastebox").hidden = false;
      $("paste").focus();
    });
    $("paste").addEventListener("input", () => {
      const text = $("paste").value;
      if (text.trim() && !useDeck(text)) $("deckstatus").textContent = `That doesn't look like a SWUDB deck. ${HOW}`;
    });
    $("removedeck").addEventListener("click", () => { removeDeck(); refresh(); $("usedeck").focus(); });
    $("views").addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      view = button.dataset.view;
      refresh();
    });
    $("scopes").addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.scope === "deck") compareWithDeck();
      else compareWithAspects();
      refresh();
    });
    $("wider").addEventListener("change", () => { choice.wider = $("wider").checked ? "1" : ""; refresh(); });
    $("close").addEventListener("click", () => $("box").close());
    $("box").addEventListener("click", (event) => {
      if (event.target === $("box")) $("box").close(); // a tap outside the box
      const button = event.target.closest("[data-kind]");
      if (!button) return;
      choice[button.dataset.kind] = button.dataset.value;
      if (choice.leader) choice.aspects = "";
      $("box").close();
      refresh();
    });
    // A picture that fails to load is removed, which leaves the card's name showing.
    document.addEventListener("error", (event) => { if (event.target.tagName === "IMG") event.target.remove(); }, true);
    $("more").addEventListener("click", () => { shown += PAGE; render(); });
    $("clear").addEventListener("click", () => {
      $("search").value = "";
      for (const id of FILTERS) if ($(id).tagName === "SELECT") $(id).selectedIndex = 0;
      for (const id in choice) choice[id] = "";
      removeDeck();
      refresh();
    });
  }
  start();
}
