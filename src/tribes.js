export const tribes = [
  { id: 'imperia', name: 'Imperia', skin: 'roman', primary: '#dc2626', accent: '#fbbf24', uniqueUnit: 'Legionary', personality: 'expansionist', passive: 'Civic Pride', bonus: { cityIncome: 1 } },
  { id: 'nordheim', name: 'Nordheim', skin: 'viking', primary: '#1e293b', accent: '#38bdf8', uniqueUnit: 'Berserker', personality: 'aggressive', passive: 'Bounty of the Wild', bonus: { harvestStars: 1 } },
  { id: 'dynastia', name: 'Dynastia', skin: 'eastern', primary: '#e11d48', accent: '#fde047', uniqueUnit: 'Chu-Ko-Nu', personality: 'defensive', passive: 'Imperial Census', bonus: { startingPopulation: 1 } },
  { id: 'dunesfolk', name: 'Dunesfolk', skin: 'desert', primary: '#f59e0b', accent: '#fef3c7', uniqueUnit: 'Camel Archer', personality: 'opportunist', passive: 'Caravan Wealth', bonus: { startingStars: 4 } },
  { id: 'atollia', name: 'Atollia', skin: 'tropical', primary: '#10b981', accent: '#06b6d4', uniqueUnit: 'War Canoe', personality: 'peaceful', passive: 'Tidal Trade', bonus: { portIncome: 1 } },
  { id: 'sherwood', name: 'Sherwood', skin: 'forest', primary: '#65a30d', accent: '#a16207', uniqueUnit: 'Longbowman', personality: 'defensive', passive: 'Forest Stewardship', bonus: { forestIncome: 1 } },
  { id: 'aurelia', name: 'Aurelia', skin: 'royal', primary: '#7e22ce', accent: '#facc15', uniqueUnit: 'Royal Guard', personality: 'diplomat', passive: 'Golden Charter', bonus: { embassyIncome: 2 } },
  { id: 'ashlands', name: 'Ashlands', skin: 'obsidian', primary: '#18181b', accent: '#ef4444', uniqueUnit: 'Dread Knight', personality: 'aggressive', passive: 'Forged in Ash', bonus: { unitDamage: 1 } },
  { id: 'savanna', name: 'Savanna', skin: 'sun', primary: '#ea580c', accent: '#fef08a', uniqueUnit: 'Sun Lancer', personality: 'expansionist', passive: 'Open-country Riders', bonus: { riderMovement: 1 } },
  { id: 'monastery', name: 'Monastery', skin: 'monk', primary: '#0d9488', accent: '#f43f5e', uniqueUnit: 'Warrior Monk', personality: 'peaceful', passive: 'Pilgrim Offerings', bonus: { templeIncome: 1 } },
  { id: 'quetzal', name: 'Quetzal', skin: 'feathered', primary: '#15803d', accent: '#facc15', uniqueUnit: 'Jaguar Warrior', personality: 'aggressive', passive: 'Jungle Paths', bonus: { forestMovement: 1 } },
  { id: 'silkroad', name: 'Silkroad', skin: 'steppe', primary: '#991b1b', accent: '#fb923c', uniqueUnit: 'Steppe Lancer', personality: 'diplomat', passive: 'Silk-road Commerce', bonus: { roadIncome: 1 } },
  { id: 'frostborn', name: 'Frostborn', skin: 'ice', primary: '#0284c7', accent: '#e0f2fe', uniqueUnit: 'Ice Sled', personality: 'defensive', passive: 'Winter Stronghold', bonus: { defense: 1 } },
  { id: 'sylvan', name: 'Sylvan', skin: 'arcane', primary: '#ec4899', accent: '#a855f7', uniqueUnit: 'Arcane Rider', personality: 'opportunist', passive: 'Far-seeing Groves', bonus: { vision: 1 } },
  { id: 'mycelia', name: 'Mycelia', skin: 'chitin', primary: '#84cc16', accent: '#4d7c0f', uniqueUnit: 'Chitin Brute', personality: 'aggressive', passive: 'Mycelial Renewal', bonus: { harvestCost: 1 } }
];

export function getTribe(id) {
  return tribes.find((tribe) => tribe.id === id) ?? tribes[0];
}
