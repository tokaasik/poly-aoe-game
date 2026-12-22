import { ages, canAdvanceAge, getTechStatus, getTechById } from './techTree.js';

const SIZE = 10;
const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const costs = {
  farm: { food: 15, wood: 10 },
  lumber: { food: 10, wood: 15 },
  mine: { food: 15, wood: 10 },
  watchtower: { wood: 20, stone: 15 },
  villager: { food: 30 },
  warrior: { food: 25, gold: 10 },
  archer: { food: 20, wood: 15 },
  crossbowman: { wood: 45, gold: 25 },
  knight: { food: 40, gold: 30 },
  trebuchet: { wood: 60, gold: 55 }
};
const terrainName = { water: 'Shallow Water', grass: 'Grassland', forest: 'Forest', mountain: 'Mountain', berry: 'Berry Grove' };
const resourceKeys = ['food', 'wood', 'gold', 'stone'];

function createTile(x, z) {
  const edge = x === 0 || z === 0 || x === SIZE - 1 || z === SIZE - 1;
  let type = 'grass';
  if (edge && ((x * 5 + z * 3) % 4 !== 0)) type = 'water';
  else {
    const roll = (x * 13 + z * 7 + x * z * 3) % 17;
    if (roll < 4) type = 'forest';
    else if (roll === 4 || roll === 5) type = 'mountain';
    else if (roll === 7 || roll === 8) type = 'berry';
  }
  if ((x === 2 && z === 5) || (x === 3 && z === 5)) type = 'grass';
  return { x, z, type, height: type === 'mountain' ? 0.72 : type === 'water' ? -0.12 : 0, building: null };
}

export class GameState {
  constructor() {
    this.grid = Array.from({ length: SIZE }, (_, z) => Array.from({ length: SIZE }, (_, x) => createTile(x, z)));
    this.resources = { food: 90, wood: 70, gold: 45, stone: 35 };
    this.population = { current: 2, max: 8 };
    this.ageIndex = 0;
    this.turn = 1;
    this.researched = new Set();
    this.units = [
      { id: 1, type: 'villager', x: 3, z: 5, team: 'blue', hp: 8, maxHp: 8, moved: false, attacked: false },
      { id: 2, type: 'warrior', x: 2, z: 6, team: 'blue', hp: 10, maxHp: 10, moved: false, attacked: false }
    ];
    this.nextUnitId = 3;
    this.selected = { x: 2, z: 5 };
    this.listeners = new Set();
    this.grid[5][2].building = { type: 'town', team: 'blue' };
    this.grid[5][2].terrain = terrainName.grass;
    this.status = 'Welcome to the Greenwold. Your town is ready to grow.';
    this.damageEvents = [];
    this.nextDamageId = 1;
  }

  get age() { return ages[this.ageIndex]; }
  getTile(x, z) { return this.grid[z]?.[x] ?? null; }
  getUnitAt(x, z) { return this.units.find((unit) => unit.x === x && unit.z === z) ?? null; }
  getSelectedTile() { return this.getTile(this.selected.x, this.selected.z); }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }

  notify(type = 'change') {
    const snapshot = { type, state: this };
    this.listeners.forEach((listener) => listener(snapshot));
  }

  select(x, z) {
    if (!this.getTile(x, z)) return;
    const unit = this.getUnitAt(x, z);
    const selectedUnit = this.getUnitAt(this.selected.x, this.selected.z);
    if (selectedUnit?.team === 'blue' && this.validMoves().some((pos) => pos.x === x && pos.z === z) && !unit) {
      this.moveSelected(x, z);
      return;
    }
    if (selectedUnit?.team === 'blue' && unit?.team === 'red' && this.validAttacks().some((pos) => pos.x === x && pos.z === z)) {
      this.attackSelected(unit);
      return;
    }
    this.selected = { x, z };
    this.notify('select');
  }

  validMoves() {
    const unit = this.getUnitAt(this.selected.x, this.selected.z);
    if (!unit || unit.team !== 'blue' || unit.moved) return [];
    const moveRange = this.movementRange(unit);
    const positions = [];
    for (let dx = -moveRange; dx <= moveRange; dx += 1) {
      for (let dz = -moveRange; dz <= moveRange; dz += 1) {
        if (Math.abs(dx) + Math.abs(dz) > moveRange || (!dx && !dz)) continue;
        const x = unit.x + dx;
        const z = unit.z + dz;
        if (this.getTile(x, z) && this.getTile(x, z).type !== 'water' && !this.getUnitAt(x, z)) positions.push({ x, z });
      }
    }
    return positions;
  }

  validAttacks() {
    const unit = this.getUnitAt(this.selected.x, this.selected.z);
    if (!unit || unit.team !== 'blue' || unit.attacked) return [];
    return this.units.filter((other) => other.team === 'red' && Math.abs(unit.x - other.x) + Math.abs(unit.z - other.z) <= this.attackRange(unit)).map(({ x, z }) => ({ x, z }));
  }

  isAdjacent(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === 1; }

  canAfford(cost) {
    return Object.entries(cost).every(([resource, amount]) => this.resources[resource] >= amount);
  }

  spend(cost) {
    if (!this.canAfford(cost)) return false;
    Object.entries(cost).forEach(([resource, amount]) => { this.resources[resource] -= amount; });
    return true;
  }

  actionOptions() {
    const tile = this.getSelectedTile();
    if (!tile) return [];
    const unit = this.getUnitAt(tile.x, tile.z);
    if (unit?.team === 'blue') {
      const actions = [];
      if (this.validMoves().length) actions.push({ id: 'move', label: 'Move', detail: 'Choose a highlighted tile', kind: 'info' });
      if (this.validAttacks().length) actions.push({ id: 'attack', label: 'Attack', detail: 'Choose a highlighted enemy', kind: 'info' });
      if (unit.type === 'villager' && !tile.building) actions.push(...this.buildOptions(tile));
      return actions;
    }
    if (tile.building?.type === 'town') {
      const actions = [
        { id: 'villager', label: 'Train Villager', detail: '30 food · grows population', cost: costs.villager, enabled: this.canAfford(costs.villager) && this.population.current < this.population.max },
        { id: 'warrior', label: 'Train Militia', detail: '25 food · 10 gold', cost: costs.warrior, enabled: this.canAfford(costs.warrior) },
        { id: 'archer', label: 'Train Archer', detail: '20 food · 15 wood', cost: costs.archer, enabled: this.canAfford(costs.archer) },
        { id: 'advance', label: 'Advance Age', detail: this.ageIndex < 3 ? '40 food · 30 gold · 2 technologies' : 'Highest age reached', enabled: canAdvanceAge(this) }
      ];
      if (this.researched.has('knight-training')) actions.push({ id: 'knight', label: 'Train Knight', detail: '40 food · 30 gold', cost: costs.knight, enabled: this.canAfford(costs.knight) });
      if (this.researched.has('crossbowman')) actions.push({ id: 'crossbowman', label: 'Train Crossbowman', detail: '45 wood · 25 gold', cost: costs.crossbowman, enabled: this.canAfford(costs.crossbowman) });
      if (this.researched.has('trebuchet')) actions.push({ id: 'trebuchet', label: 'Train Trebuchet', detail: '60 wood · 55 gold', cost: costs.trebuchet, enabled: this.canAfford(costs.trebuchet) });
      return actions;
    }
    if (tile.building) return [];
    return this.buildOptions(tile);
  }

  buildOptions(tile) {
    const options = [];
    if (tile.type === 'grass' || tile.type === 'berry') options.push({ id: 'farm', label: 'Build Farm', detail: '15 food · 10 wood', cost: costs.farm, enabled: this.canAfford(costs.farm) });
    if (tile.type === 'forest') options.push({ id: 'lumber', label: 'Build Lumber Camp', detail: '10 food · 15 wood', cost: costs.lumber, enabled: this.canAfford(costs.lumber) });
    if (tile.type === 'mountain') options.push({ id: 'mine', label: 'Build Mine', detail: '15 food · 10 wood', cost: costs.mine, enabled: this.canAfford(costs.mine) });
    if (this.researched.has('guard-tower') && tile.type !== 'water') options.push({ id: 'watchtower', label: 'Build Watchtower', detail: '20 wood · 15 stone', cost: costs.watchtower, enabled: this.canAfford(costs.watchtower) });
    return options;
  }

  performAction(id) {
    const tile = this.getSelectedTile();
    const unit = tile && this.getUnitAt(tile.x, tile.z);
    if (id === 'move' || id === 'attack') {
      this.status = id === 'move' ? 'Select a cyan tile to move your unit.' : 'Select an adjacent red tile to attack.';
    } else if (id === 'advance') {
      if (!canAdvanceAge(this)) return this.fail('Research two technologies and gather 40 food and 30 gold first.');
      this.spend({ food: 40, gold: 30 });
      this.ageIndex += 1;
      this.status = `Your kingdom enters the ${this.age}.`;
    } else if (['farm', 'lumber', 'mine', 'watchtower'].includes(id)) {
      if (!tile || tile.building) return this.fail('This tile is already occupied.');
      const validTerrain = id === 'farm' ? ['grass', 'berry'] : id === 'lumber' ? ['forest'] : id === 'mine' ? ['mountain'] : tile.type !== 'water';
      if (!validTerrain) return this.fail('That building cannot be placed on this terrain.');
      if (id === 'watchtower' && !this.researched.has('guard-tower')) return this.fail('Research Guard Tower to unlock watchtowers.');
      if (!this.spend(costs[id])) return this.fail('Not enough resources.');
      tile.building = { type: id, team: 'blue' };
      this.status = `${this.label(id)} built. It will produce resources each turn.`;
    } else if (['villager', 'warrior', 'archer', 'crossbowman', 'knight', 'trebuchet'].includes(id)) {
      if (!tile || tile.building?.type !== 'town') return this.fail('Select your Town Center to train units.');
      if (id === 'knight' && !this.researched.has('knight-training')) return this.fail('Research Knight Training first.');
      if (id === 'crossbowman' && !this.researched.has('crossbowman')) return this.fail('Research Crossbowman first.');
      if (id === 'trebuchet' && !this.researched.has('trebuchet')) return this.fail('Research Trebuchet first.');
      if (id === 'villager' && this.population.current >= this.population.max) return this.fail('Population limit reached.');
      if (!this.spend(costs[id])) return this.fail('Not enough resources.');
      const open = this.findOpenTile(tile);
      if (!open) return this.fail('There is no room to train a unit.');
      const maxHp = this.unitHealth(id);
      this.units.push({ id: this.nextUnitId++, type: id, x: open.x, z: open.z, team: 'blue', hp: maxHp, maxHp, moved: false, attacked: false });
      this.population.current += 1;
      this.status = `${this.label(id)} joins your army.`;
    } else return;
    this.notify('change');
  }

  label(id) { return id.charAt(0).toUpperCase() + id.slice(1).replace('-', ' '); }

  findOpenTile(origin) {
    for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const x = origin.x + dx;
      const z = origin.z + dz;
      if (this.getTile(x, z) && this.getTile(x, z).type !== 'water' && !this.getUnitAt(x, z)) return { x, z };
    }
    return null;
  }

  moveSelected(x, z) {
    const unit = this.getUnitAt(this.selected.x, this.selected.z);
    if (!unit || !this.validMoves().some((pos) => pos.x === x && pos.z === z)) return this.fail('That move is not available.');
    unit.x = x;
    unit.z = z;
    unit.moved = true;
    this.selected = { x, z };
    this.status = `${this.label(unit.type)} moved.`;
    this.notify('change');
  }

  movementRange(unit) {
    return (unit.type === 'knight' ? 2 : 1) + (this.researched.has('town-watch') ? 1 : 0);
  }

  attackRange(unit) {
    if (unit.type === 'trebuchet') return 3;
    if (unit.type === 'crossbowman') return 2;
    if (unit.type === 'archer') return this.researched.has('fletching') ? 2 : 1;
    return 1;
  }

  unitHealth(type) {
    const base = { villager: 8, warrior: 10, archer: 7, crossbowman: 8, knight: 15, trebuchet: 12 }[type] ?? 8;
    if (type === 'villager' && this.researched.has('loom')) return base + 2;
    if (type === 'warrior' && this.researched.has('scale-mail')) return base + 2;
    if (type === 'knight' && this.researched.has('paladin')) return base + 3;
    return base;
  }

  unitDamage(type) {
    const base = { villager: 1, warrior: 2, archer: 2, crossbowman: 3, knight: 3, trebuchet: 4 }[type] ?? 1;
    if (type === 'warrior' && this.researched.has('forging')) return base + 1;
    if (type === 'knight' && this.researched.has('paladin')) return base + 1;
    if (['archer', 'crossbowman', 'trebuchet'].includes(type)) {
      return base + Number(this.researched.has('bodkin-arrow')) + Number(this.researched.has('chemistry'));
    }
    return base;
  }

  attackSelected(target) {
    const attacker = this.getUnitAt(this.selected.x, this.selected.z);
    if (!attacker || !this.validAttacks().some((pos) => pos.x === target.x && pos.z === target.z)) return this.fail('That target is out of range.');
    const damage = this.unitDamage(attacker.type);
    target.hp -= damage;
    attacker.attacked = true;
    this.damageEvents.push({ x: target.x, z: target.z, amount: damage, id: this.nextDamageId++ });
    if (target.hp <= 0) {
      this.units = this.units.filter((unit) => unit !== target);
      if (target.team === 'red') this.resources.gold += 5;
    }
    this.status = `Your ${this.label(attacker.type)} deals ${damage} damage.`;
    this.notify('combat');
  }

  research(id) {
    const tech = getTechById(id);
    if (!tech || getTechStatus(tech, this) !== 'available') return this.fail('This technology is still locked or unaffordable.');
    this.spend(tech.cost);
    this.researched.add(id);
    if (id === 'loom' || id === 'scale-mail' || id === 'paladin') {
      const eligible = id === 'loom' ? 'villager' : id === 'scale-mail' ? 'warrior' : 'knight';
      const bonus = id === 'paladin' ? 3 : 2;
      this.units.filter((unit) => unit.type === eligible).forEach((unit) => {
        unit.maxHp += bonus;
        unit.hp += bonus;
      });
    }
    this.status = `${tech.name} researched: ${tech.description}`;
    this.notify('research');
  }

  collectTurn() {
    const yields = { food: 0, wood: 0, gold: 0, stone: 0 };
    this.grid.flat().forEach((tile) => {
      if (!tile.building) return;
      const type = tile.building.type;
      if (type === 'farm') yields.food += 2 + (this.researched.has('horse-collar') ? 1 : 0) + (this.researched.has('heavy-plow') ? 2 : 0) + (this.researched.has('crop-rotation') ? 2 : 0);
      if (type === 'lumber') yields.wood += 2 + (this.researched.has('double-bit-axe') ? 1 : 0);
      if (type === 'mine') {
        yields.gold += 1 + (this.researched.has('gold-mining') ? 1 : 0);
        yields.stone += 1 + (this.researched.has('stone-mining') ? 1 : 0);
      }
      if (type === 'town') {
        yields.food += 1;
        if (this.researched.has('guilds')) yields.gold += 2;
        if (this.researched.has('fortified-walls')) yields.stone += 1;
      }
      if (this.researched.has('architecture')) {
        if (type === 'farm') yields.food += 1;
        if (type === 'lumber') yields.wood += 1;
        if (type === 'mine') { yields.gold += 1; yields.stone += 1; }
        if (type === 'watchtower') yields.gold += 1;
      }
    });
    if (this.researched.has('wheelbarrow')) Object.keys(yields).forEach((key) => { if (yields[key]) yields[key] += 1; });
    Object.keys(yields).forEach((key) => { this.resources[key] += yields[key]; });
    this.units.forEach((unit) => { unit.moved = false; unit.attacked = false; });
    this.turn += 1;
    let spawned = false;
    if (this.turn % 3 === 0) spawned = this.spawnEnemy();
    this.resolveTowerAttacks();
    if (spawned) this.status = 'An enemy scout appears at the edge of the realm!';
    else this.status = `Turn ${this.turn}: your settlements produced resources.`;
    this.notify('turn');
  }

  spawnEnemy() {
    const candidates = [];
    for (let x = 1; x < SIZE - 1; x += 1) {
      const tile = this.getTile(x, 1);
      if (tile.type !== 'water' && !tile.building && !this.getUnitAt(x, 1)) candidates.push({ x, z: 1 });
    }
    if (!candidates.length) return false;
    const place = candidates[(this.turn * 7) % candidates.length];
    this.units.push({ id: this.nextUnitId++, type: 'warrior', x: place.x, z: place.z, team: 'red', hp: 8, maxHp: 8, damage: 1, moved: false, attacked: false });
    return true;
  }

  resolveTowerAttacks() {
    const towers = this.grid.flat().filter((tile) => tile.building?.type === 'watchtower');
    for (const tower of towers) {
      const range = this.researched.has('murder-holes') ? 4 : 2;
      const target = this.units.find((unit) => unit.team === 'red' && Math.abs(unit.x - tower.x) + Math.abs(unit.z - tower.z) <= range);
      if (!target) continue;
      const damage = 1 + Number(this.researched.has('masonry')) + Number(this.researched.has('murder-holes'));
      target.hp -= damage;
      this.damageEvents.push({ x: target.x, z: target.z, amount: damage, id: this.nextDamageId++ });
      if (target.hp <= 0) {
        this.units = this.units.filter((unit) => unit !== target);
        this.resources.gold += 5;
      }
    }
  }

  fail(message) {
    this.status = message;
    this.notify('status');
  }
}

export { terrainName, resourceKeys, costs };
