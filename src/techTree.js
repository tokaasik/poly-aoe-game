export const ages = ['Dark Age', 'Feudal Age', 'Castle Age', 'Imperial Age'];

export const technologies = [
  { id: 'loom', name: 'Loom', icon: '◈', age: 0, cost: { gold: 20 }, requires: [], description: 'Villagers gain +2 health.' },
  { id: 'double-bit-axe', name: 'Double-Bit Axe', icon: '⚒', age: 0, cost: { wood: 25 }, requires: [], description: 'Lumber Camps yield +1 wood.' },
  { id: 'horse-collar', name: 'Horse Collar', icon: '♧', age: 0, cost: { food: 25 }, requires: [], description: 'Farms yield +1 food.' },
  { id: 'forging', name: 'Forging', icon: '⚔', age: 0, cost: { gold: 25 }, requires: ['loom'], description: 'Warriors deal +1 damage.' },
  { id: 'fletching', name: 'Fletching', icon: '➶', age: 0, cost: { wood: 20, gold: 10 }, requires: [], description: 'Archers gain +1 attack range.' },
  { id: 'masonry', name: 'Masonry', icon: '▦', age: 0, cost: { stone: 25 }, requires: [], description: 'Watchtowers deal +1 damage.' },
  { id: 'wheelbarrow', name: 'Wheelbarrow', icon: '▰', age: 1, cost: { food: 35, wood: 20 }, requires: ['horse-collar', 'double-bit-axe'], description: 'All resource yields increase by 1.' },
  { id: 'scale-mail', name: 'Scale Mail', icon: '▤', age: 1, cost: { gold: 25, stone: 20 }, requires: ['forging'], description: 'Warriors gain +2 health.' },
  { id: 'crossbowman', name: 'Crossbowman', icon: '➶', age: 1, cost: { wood: 35, gold: 25 }, requires: ['fletching'], description: 'Unlock the Crossbowman unit.' },
  { id: 'guard-tower', name: 'Guard Tower', icon: '♜', age: 1, cost: { wood: 25, stone: 30 }, requires: ['masonry'], description: 'Unlock Watchtowers.' },
  { id: 'gold-mining', name: 'Gold Mining', icon: '◆', age: 1, cost: { food: 25, wood: 25 }, requires: ['wheelbarrow'], description: 'Mines yield +1 gold.' },
  { id: 'town-watch', name: 'Town Watch', icon: '◉', age: 1, cost: { food: 30 }, requires: ['loom'], description: 'Units gain +1 movement range.' },
  { id: 'bodkin-arrow', name: 'Bodkin Arrow', icon: '➶', age: 2, cost: { wood: 40, gold: 40 }, requires: ['crossbowman'], description: 'Archers deal +1 damage.' },
  { id: 'murder-holes', name: 'Murder Holes', icon: '▧', age: 2, cost: { stone: 45, gold: 25 }, requires: ['guard-tower'], description: 'Watchtowers gain +2 range and +1 damage.' },
  { id: 'heavy-plow', name: 'Heavy Plow', icon: '♧', age: 2, cost: { food: 40, wood: 35 }, requires: ['wheelbarrow'], description: 'Farms yield +2 food.' },
  { id: 'knight-training', name: 'Knight Training', icon: '♞', age: 2, cost: { food: 50, gold: 40 }, requires: ['scale-mail'], description: 'Unlock the Knight unit.' },
  { id: 'stone-mining', name: 'Stone Mining', icon: '⬡', age: 2, cost: { food: 30, wood: 30 }, requires: ['gold-mining'], description: 'Mines yield +1 stone.' },
  { id: 'fortified-walls', name: 'Fortified Walls', icon: '▥', age: 2, cost: { stone: 50 }, requires: ['masonry', 'murder-holes'], description: 'Town Centers also yield +1 stone.' },
  { id: 'chemistry', name: 'Chemistry', icon: '⚗', age: 3, cost: { gold: 65, stone: 30 }, requires: ['bodkin-arrow'], description: 'All ranged units deal +1 damage.' },
  { id: 'paladin', name: 'Paladin', icon: '♞', age: 3, cost: { food: 65, gold: 65 }, requires: ['knight-training'], description: 'Knights gain +3 health and attack.' },
  { id: 'trebuchet', name: 'Trebuchet', icon: '⌁', age: 3, cost: { wood: 60, gold: 55 }, requires: ['murder-holes', 'stone-mining'], description: 'Unlock powerful siege engines.' },
  { id: 'crop-rotation', name: 'Crop Rotation', icon: '❋', age: 3, cost: { food: 65, wood: 35 }, requires: ['heavy-plow'], description: 'Farms yield +2 food.' },
  { id: 'architecture', name: 'Architecture', icon: '⌂', age: 3, cost: { stone: 65, wood: 40 }, requires: ['fortified-walls'], description: 'Buildings yield +1 resource each turn.' },
  { id: 'guilds', name: 'Guilds', icon: '♧', age: 3, cost: { gold: 60, food: 35 }, requires: ['gold-mining', 'town-watch'], description: 'Town Centers yield +2 gold.' }
];

export function getTechStatus(tech, state) {
  if (state.researched.has(tech.id)) return 'researched';
  const available = tech.age <= state.ageIndex
    && tech.requires.every((id) => state.researched.has(id))
    && Object.entries(tech.cost).every(([resource, amount]) => state.resources[resource] >= amount);
  return available ? 'available' : 'locked';
}

export function getTechById(id) {
  return technologies.find((tech) => tech.id === id);
}

export function canAdvanceAge(state) {
  if (state.ageIndex >= ages.length - 1) return false;
  const researchedThisAge = technologies.filter((tech) => tech.age === state.ageIndex && state.researched.has(tech.id)).length;
  return researchedThisAge >= 2 && state.resources.food >= 40 && state.resources.gold >= 30;
}
