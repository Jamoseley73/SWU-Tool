// How decks are grouped into archetypes: leader + base group.
// swumetastats groups generic bases by HP type and color ("Generic30HP" +
// Vigilance), and keeps named bases (Data Vault, Lake Country...) by name.

export const ASPECT_COLOR = {
  Vigilance: 'Blue',
  Command: 'Green',
  Aggression: 'Red',
  Cunning: 'Yellow',
};

const GENERIC_GROUPS = {
  Generic30HP: '30 HP',
  Force28HP: 'Force 28 HP',
  Splash27HP: 'Splash 27 HP',
};

export const isGenericGroup = (group) => Object.hasOwn(GENERIC_GROUPS, group);

// The base aspect only matters for generic groups; named bases are one card.
export function archetypeKey(leaderName, baseGroup, baseAspect) {
  const base = isGenericGroup(baseGroup) ? `${baseGroup}:${baseAspect || 'None'}` : baseGroup;
  return `${leaderName}||${base}`;
}

// e.g. "Blue (30 HP)", "Yellow (Force 28 HP)", "Data Vault"
export function baseLabel(baseGroup, baseAspect) {
  if (!isGenericGroup(baseGroup)) return baseGroup;
  const color = ASPECT_COLOR[baseAspect] ?? (baseAspect || 'No aspect');
  return `${color} (${GENERIC_GROUPS[baseGroup]})`;
}

// Short, URL-safe id for an archetype, stable between runs.
export function slugify(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Leader cards are named "Name | Subtitle"; the short name is the part before " | ".
export const shortName = (cardName) => cardName.split(' | ')[0];
