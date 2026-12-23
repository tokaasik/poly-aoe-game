export const branches = [
  {
    id: 'forestry',
    name: 'Forestry',
    icon: '♧',
    technologies: [
      { id: 'hunting', name: 'Hunting', tier: 1, baseCost: 5, requires: [], description: 'Harvest game and build hunting grounds.' },
      { id: 'forestry', name: 'Forestry', tier: 2, baseCost: 8, requires: ['hunting'], description: 'Build lumber huts and clear forests.' },
      { id: 'mathematics', name: 'Mathematics', tier: 3, baseCost: 12, requires: ['forestry'], description: 'Build sawmills and catapults.' }
    ]
  },
  {
    id: 'riding',
    name: 'Riding',
    icon: '♞',
    technologies: [
      { id: 'riding', name: 'Riding', tier: 1, baseCost: 5, requires: [], description: 'Train riders and build roads.' },
      { id: 'free-spirit', name: 'Free Spirit', tier: 2, baseCost: 8, requires: ['riding'], description: 'Build temples and disband units for Stars.' },
      { id: 'chivalry', name: 'Chivalry', tier: 3, baseCost: 12, requires: ['free-spirit'], description: 'Train knights and burn forests.' }
    ]
  },
  {
    id: 'farming',
    name: 'Farming',
    icon: '♧',
    technologies: [
      { id: 'organization', name: 'Organization', tier: 1, baseCost: 5, requires: [], description: 'Harvest fruit and train defenders.' },
      { id: 'farming', name: 'Farming', tier: 2, baseCost: 8, requires: ['organization'], description: 'Build farms.' },
      { id: 'construction', name: 'Construction', tier: 3, baseCost: 12, requires: ['farming'], description: 'Build windmills and demolish buildings.' }
    ]
  },
  {
    id: 'mining',
    name: 'Mining',
    icon: '◆',
    technologies: [
      { id: 'climbing', name: 'Climbing', tier: 1, baseCost: 5, requires: [], description: 'Move onto mountains and gain a defense bonus.' },
      { id: 'mining', name: 'Mining', tier: 2, baseCost: 8, requires: ['climbing'], description: 'Harvest ore and build mines.' },
      { id: 'smithery', name: 'Smithery', tier: 3, baseCost: 12, requires: ['mining'], description: 'Train swordsmen and build forges.' }
    ]
  },
  {
    id: 'sailing',
    name: 'Sailing',
    icon: '⚓',
    technologies: [
      { id: 'fishing', name: 'Fishing', tier: 1, baseCost: 5, requires: [], description: 'Harvest fish and build ports and rafts.' },
      { id: 'sailing', name: 'Sailing', tier: 2, baseCost: 8, requires: ['fishing'], description: 'Cross oceans and launch scout ships.' },
      { id: 'navigation', name: 'Navigation', tier: 3, baseCost: 12, requires: ['sailing'], description: 'Build customs houses, bombers, and battleships.' }
    ]
  }
];

export const technologies = branches.flatMap((branch) =>
  branch.technologies.map((technology) => ({ ...technology, branch: branch.id, icon: branch.icon }))
);

export function getTechnologies() {
  return technologies;
}

export function getTech(_tribeId, id) {
  return technologies.find((technology) => technology.id === id);
}

export function getTechById(id) {
  return technologies.find((technology) => technology.id === id);
}

export function getTechCost(tech, state, team = 'blue') {
  const cityCount = state.cityCount?.(team) ?? state.cities?.[team] ?? 1;
  return tech.baseCost + cityCount * tech.tier;
}

export function getTechStatus(tech, state) {
  if (state.researched.has(tech.id)) return 'researched';
  const cost = getTechCost(tech, state);
  const available = tech.requires.every((id) => state.researched.has(id))
    && state.resources.stars >= cost;
  return available ? 'available' : 'locked';
}
