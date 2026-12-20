// Which tournaments count (hard rule 6: filter by event, not only by date).

export function isoDay(dateText) {
  return String(dateText).slice(0, 10);
}

// Keep an event only if it is:
//  - plain Premier constructed (not "Premier, Draft" or other formats)
//  - inside the window (by start date)
//  - at least minPlayers
//  - not on the hand-kept exclusion list
// Returns { kept, dropped } where dropped says why each event was left out.
export function filterEvents(tournaments, { start, end = null, minPlayers = 0, excludedMeleeIds = new Set() }) {
  const kept = [];
  const dropped = [];
  for (const t of tournaments) {
    const day = isoDay(t.startDate);
    let reason = null;
    if (t.format !== 'Premier' || t.fixedFormat !== true) reason = `format: ${t.format}${t.fixedFormat ? '' : ' (not fixed format)'}`;
    else if (day < start || (end && day > end)) reason = 'outside window';
    else if (excludedMeleeIds.has(String(t.meleeId))) reason = 'on exclusion list';
    else if ((t.playerCount ?? 0) < minPlayers) reason = `under ${minPlayers} players`;
    else if (t.status && t.status !== 'Ended') reason = `status: ${t.status}`;
    if (reason) dropped.push({ meleeId: t.meleeId, name: t.name, date: day, players: t.playerCount, reason });
    else kept.push(t);
  }
  return { kept, dropped };
}
