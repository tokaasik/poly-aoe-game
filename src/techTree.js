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

const tribalDiscoveries = {
  imperia: ['Road Legions', 'Civic Granaries', 'Pilum Forging', 'Marching Cohorts', 'Imperial Roads', 'Legionary Standards'],
  nordheim: ['Fjord Lore', 'Longhouse Stores', 'Raven Axes', 'Shieldwall Drill', 'Storm Raiders', 'Berserker Oath'],
  dynastia: ['Jade Census', 'Silk Granaries', 'Repeating Bows', 'Layered Defenses', 'Dragon Kilns', 'Chu-Ko-Nu Corps'],
  dunesfolk: ['Caravan Routes', 'Oasis Gardens', 'Sun-Baked Arrows', 'Desert Convoys', 'Mirage Tactics', 'Camel Archer Corps'],
  atollia: ['Reef Harvesting', 'Tidal Gardens', 'Coral Blades', 'Outrigger Craft', 'Monsoon Charts', 'War Canoe Fleet'],
  sherwood: ['Greenwood Lore', 'Forest Commons', 'Yew Bows', 'Hidden Paths', 'Living Ramparts', 'Longbow Companies'],
  aurelia: ['Courtly Ledgers', 'Royal Orchards', 'Gilded Blades', 'Noble Retinues', 'Crown Diplomacy', 'Royal Guard Charter'],
  ashlands: ['Cinder Forges', 'Ashen Stores', 'Obsidian Edges', 'Dread March', 'Blackened Plate', 'Dread Knight Order'],
  savanna: ['Sunward Trails', 'Golden Harvest', 'Solar Lances', 'Open Plains', 'Radiant Standards', 'Sun Lancer Cohorts'],
  monastery: ['Quiet Contemplation', 'Temple Gardens', 'Iron Discipline', 'Pilgrim Roads', 'Sacred Resolve', 'Warrior Vows'],
  quetzal: ['Feathered Scouts', 'Jungle Terraces', 'Jade Macuahuitl', 'Jaguar Paths', 'Eagle Drums', 'Jaguar Warrior Rite'],
  silkroad: ['Waystation Ledgers', 'Steppe Pastures', 'Lancer Saddles', 'Caravan Guard', 'Silk Diplomacy', 'Steppe Lancer Corps'],
  frostborn: ['Glacier Mapping', 'Winter Stores', 'Ice-Honed Steel', 'Frostbound Routes', 'Aurora Wards', 'Ice Sled Teams'],
  sylvan: ['Leyline Gathering', 'Blooming Groves', 'Arcane Bolts', 'Wisp Paths', 'Astral Harness', 'Arcane Rider Pact'],
  mycelia: ['Spore Cultivation', 'Mycelial Beds', 'Chitin Blades', 'Rooted Bulwarks', 'Living Carapace', 'Chitin Brute Brood']
};

const tribalEffects = [
  { yield: { food: 1 }, description: 'Settlements yield +1 food each turn.' },
  { yield: { wood: 1 }, description: 'Lumber Camps yield +1 wood each turn.' },
  { damage: 1, description: 'Tribal fighters deal +1 damage.' },
  { health: 2, description: 'Tribal fighters gain +2 maximum health.' },
  { yield: { gold: 1 }, description: 'Town Centers yield +1 gold each turn.' },
  { damage: 1, description: 'Unlock the tribe’s signature unit at the Town Center; tribal units deal +1 damage.' }
];

const uniqueIcons = ['✦', '♧', '⚔', '▤', '◆', '♞'];
const uniqueCosts = [
  { food: 20 }, { wood: 25 }, { gold: 25 }, { food: 35, wood: 20 }, { gold: 45, stone: 20 }, { food: 50, gold: 45 }
];

export function getUniqueTechs(tribeId) {
  const names = tribalDiscoveries[tribeId] ?? tribalDiscoveries.imperia;
  return names.map((name, index) => {
    const id = `${tribeId}-${index + 1}`;
    const effect = tribalEffects[index];
    return {
      id,
      name,
      icon: uniqueIcons[index],
      age: [0, 1, 1, 2, 3, 3][index],
      cost: uniqueCosts[index],
      requires: index === 0
        ? ['loom']
        : index === 1
          ? [`${tribeId}-1`, 'wheelbarrow']
          : index === 2
            ? [`${tribeId}-2`, 'forging']
            : index === 3
              ? [`${tribeId}-3`, 'crossbowman']
              : index === 4
                ? [`${tribeId}-4`, 'chemistry']
                : [`${tribeId}-5`, 'paladin'],
      description: effect.description,
      unique: true,
      effect: { ...effect, uniqueUnit: index === 5 }
    };
  });
}

export function getTechnologies(tribeId) {
  return [...technologies, ...getUniqueTechs(tribeId)];
}

export function getTech(tribeId, id) {
  return getTechnologies(tribeId).find((tech) => tech.id === id);
}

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
  const researchedThisAge = getTechnologies(state.tribeId).filter((tech) => tech.age === state.ageIndex && state.researched.has(tech.id)).length;
  return researchedThisAge >= 2 && state.resources.food >= 40 && state.resources.gold >= 30;
}
