import { ages, canAdvanceAge, getTechStatus, getTech, getTechnologies } from './techTree.js';
import { getTribe, tribes } from './tribes.js';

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
  trebuchet: { wood: 60, gold: 55 },
  unique: { food: 50, gold: 45 }
};
const terrainName = { water: 'Shallow Water', grass: 'Grassland', forest: 'Forest', mountain: 'Mountain', berry: 'Berry Grove' };
const resourceKeys = ['food', 'wood', 'gold', 'stone'];

function createTile(x, z, size) {
  const edge = x === 0 || z === 0 || x === size - 1 || z === size - 1;
  const roll = (x * 13 + z * 7 + x * z * 3 + ((x + 11) * (z + 5)) % 19) % 23;
  let type = roll < 5 ? 'forest' : roll < 8 ? 'mountain' : roll < 11 ? 'berry' : 'grass';
  if (edge && ((x * 5 + z * 3) % 4 !== 0)) type = 'water';
  return { x, z, type, height: type === 'mountain' ? 0.72 : type === 'water' ? -0.12 : 0, building: null };
}

export class GameState {
  constructor(options = {}) {
    this.listeners = new Set();
    this.damageEvents = [];
    this.nextDamageId = 1;
    this.started = false;
    this.startNewGame(options);
  }

  startNewGame({ mapSize = 16, fog = true, aiCount = 2, tribeId = 'imperia' } = {}) {
    this.mapSize = Math.max(12, Math.min(25, Number(mapSize) || 16));
    this.fogEnabled = Boolean(fog);
    this.tribeId = getTribe(tribeId).id;
    this.tribe = getTribe(this.tribeId);
    this.grid = Array.from({ length: this.mapSize }, (_, z) => Array.from({ length: this.mapSize }, (_, x) => createTile(x, z, this.mapSize)));
    this.factions = [{ id: 'blue', tribeId: this.tribeId, ai: false, resources: null, researched: null, ageIndex: 0, home: null }];
    const rivalSlots = [
      { x: this.mapSize - 3, z: 2 },
      { x: this.mapSize - 3, z: this.mapSize - 3 },
      { x: 2, z: 2 }
    ];
    const rivalTribes = tribes.filter((tribe) => tribe.id !== this.tribeId);
    const aiCountClamped = Math.max(1, Math.min(3, Number(aiCount) || 1));
    for (let index = 0; index < aiCountClamped; index += 1) {
      this.factions.push({
        id: `rival-${index + 1}`,
        tribeId: rivalTribes[(index * 3 + tribes.findIndex((tribe) => tribe.id === this.tribeId)) % rivalTribes.length].id,
        ai: true,
        resources: { food: 65, wood: 50, gold: 35, stone: 25 },
        researched: new Set(),
        ageIndex: 0,
        home: rivalSlots[index]
      });
    }
    this.resources = { food: 90, wood: 70, gold: 45, stone: 35 };
    this.population = { current: 2, max: 8 };
    this.ageIndex = 0;
    this.turn = 1;
    this.researched = new Set();
    this.units = [];
    this.nextUnitId = 1;
    this.selected = { x: 2, z: this.mapSize - 3 };
    this.relations = {};
    this.factions.forEach((faction) => { this.relations[faction.id] = {}; });
    for (let index = 1; index < this.factions.length; index += 1) {
      const rival = this.factions[index];
      this.setRelation('blue', rival.id, 'neutral', 0);
      this.makeStartingGround(rival.home.x, rival.home.z);
      this.grid[rival.home.z][rival.home.x].building = { type: 'town', team: rival.id };
      this.units.push(this.createUnit('villager', rival.home.x - 1, rival.home.z, rival.id, rival.tribeId));
      this.units.push(this.createUnit('warrior', rival.home.x, rival.home.z + 1, rival.id, rival.tribeId));
    }
    for (let left = 0; left < this.factions.length; left += 1) {
      for (let right = left + 1; right < this.factions.length; right += 1) {
        this.setRelation(this.factions[left].id, this.factions[right].id, 'neutral', 0);
      }
    }
    const home = this.selected;
    this.makeStartingGround(home.x, home.z);
    this.grid[home.z][home.x].building = { type: 'town', team: 'blue' };
    this.units.unshift(
      this.createUnit('villager', home.x + 1, home.z, 'blue', this.tribeId),
      this.createUnit('warrior', home.x, home.z - 1, 'blue', this.tribeId)
    );
    this.status = 'Choose your first steps. Your town is ready to grow.';
    this.pendingPeaceOffer = null;
    this.aiTurnQueue = [];
    this.started = true;
    this.updateVisibility();
    this.damageEvents = [];
    this.nextDamageId = 1;
    this.notify('new-game');
  }

  makeStartingGround(x, z) {
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const tile = this.getTile(x + dx, z + dz);
        if (tile) {
          tile.type = 'grass';
          tile.height = 0;
        }
      }
    }
  }

  createUnit(type, x, z, team, tribeId) {
    const hp = this.unitStats(type, tribeId).hp;
    return { id: this.nextUnitId++, type, x, z, team, tribeId, hp, maxHp: hp, moved: false, attacked: false };
  }

  get age() { return ages[this.ageIndex]; }
  getTile(x, z) { return this.grid[z]?.[x] ?? null; }
  getUnitAt(x, z) { return this.units.find((unit) => unit.x === x && unit.z === z) ?? null; }
  getSelectedTile() { return this.getTile(this.selected.x, this.selected.z); }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  getFaction(team) { return this.factions.find((faction) => faction.id === team); }
  tribeFor(team) { return getTribe(this.getFaction(team)?.tribeId ?? this.tribeId); }
  researchFor(team) { return this.getFaction(team)?.researched ?? this.researched; }
  militaryPower(team) {
    return this.units.filter((unit) => unit.team === team && unit.type !== 'villager')
      .reduce((score, unit) => score + unit.hp + this.unitDamage(unit.type, team) * 2, 0);
  }
  tribeTechEffect(unit, effect) {
    const faction = this.getFaction(unit.team);
    if (!faction) return 0;
    const effects = [1, 2, 3, 4, 5, 6].map((index) => {
      const tech = getTech(faction.tribeId, `${faction.tribeId}-${index}`);
      return this.researchFor(unit.team).has(tech.id) ? tech.effect[effect] : null;
    }).filter(Boolean);
    if (effect === 'yield') {
      return effects.reduce((total, yieldEffect) => {
        Object.entries(yieldEffect).forEach(([key, value]) => { total[key] = (total[key] ?? 0) + value; });
        return total;
      }, {});
    }
    return effects.reduce((total, value) => total + value, 0);
  }

  setRelation(teamA, teamB, status, opinion = 0, peaceUntilTurn = 0) {
    if (!this.relations[teamA]) this.relations[teamA] = {};
    if (!this.relations[teamB]) this.relations[teamB] = {};
    const relation = { status, opinion, peaceUntilTurn };
    this.relations[teamA][teamB] = relation;
    this.relations[teamB][teamA] = { ...relation };
  }

  getRelation(teamA, teamB) {
    return this.relations[teamA]?.[teamB] ?? { status: 'neutral', opinion: 0, peaceUntilTurn: 0 };
  }

  areEnemies(teamA, teamB) {
    return teamA !== teamB && this.getRelation(teamA, teamB).status === 'war';
  }

  updateVisibility() {
    const visible = new Set();
    if (!this.fogEnabled) {
      this.grid.flat().forEach((tile) => visible.add(`${tile.x},${tile.z}`));
    } else {
      const sources = [
        ...this.units.filter((unit) => unit.team === 'blue'),
        ...this.grid.flat().filter((tile) => tile.building?.team === 'blue').map((tile) => ({ x: tile.x, z: tile.z, type: 'building' }))
      ];
      for (const source of sources) {
        const radius = this.getTile(source.x, source.z)?.type === 'mountain' ? 3 : 2;
        for (let dz = -3; dz <= 3; dz += 1) {
          for (let dx = -3; dx <= 3; dx += 1) {
            const tile = this.getTile(source.x + dx, source.z + dz);
            if (!tile) continue;
            const distance = Math.max(Math.abs(dx), Math.abs(dz));
            if (distance <= radius) visible.add(`${tile.x},${tile.z}`);
          }
        }
      }
    }
    this.visibleTiles = visible;
  }

  isVisible(x, z) { return !this.fogEnabled || this.visibleTiles?.has(`${x},${z}`) === true; }

  unitStats(type, tribeId = this.tribeId) {
    if (type === 'unique') return { hp: 12, damage: 3, range: 1, movement: 1 };
    return {
      villager: { hp: 8, damage: 1, range: 1, movement: 1 },
      warrior: { hp: 10, damage: 2, range: 1, movement: 1 },
      archer: { hp: 7, damage: 2, range: 1, movement: 1 },
      crossbowman: { hp: 8, damage: 3, range: 2, movement: 1 },
      knight: { hp: 15, damage: 3, range: 1, movement: 2 },
      trebuchet: { hp: 12, damage: 4, range: 3, movement: 1 }
    }[type] ?? (tribeId ? { hp: 12, damage: 3, range: 1, movement: 1 } : { hp: 8, damage: 1, range: 1, movement: 1 });
  }

  notify(type = 'change') {
    const snapshot = { type, state: this };
    this.listeners.forEach((listener) => listener(snapshot));
  }

  select(x, z) {
    if (!this.getTile(x, z) || !this.isVisible(x, z)) return;
    const unit = this.getUnitAt(x, z);
    const selectedUnit = this.getUnitAt(this.selected.x, this.selected.z);
    if (selectedUnit?.team === 'blue' && this.validMoves().some((pos) => pos.x === x && pos.z === z) && !unit) {
      this.moveSelected(x, z);
      return;
    }
    if (selectedUnit?.team === 'blue' && unit && this.areEnemies(selectedUnit.team, unit.team) && this.validAttacks().some((pos) => pos.x === x && pos.z === z)) {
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
    return this.units.filter((other) => this.areEnemies(unit.team, other.team) && this.isVisible(other.x, other.z) && Math.abs(unit.x - other.x) + Math.abs(unit.z - other.z) <= this.attackRange(unit)).map(({ x, z }) => ({ x, z }));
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
    if (tile.building?.type === 'town' && tile.building.team === 'blue') {
      const actions = [
        { id: 'villager', label: 'Train Villager', detail: '30 food · grows population', cost: costs.villager, enabled: this.canAfford(costs.villager) && this.population.current < this.population.max },
        { id: 'warrior', label: 'Train Militia', detail: '25 food · 10 gold', cost: costs.warrior, enabled: this.canAfford(costs.warrior) },
        { id: 'archer', label: 'Train Archer', detail: '20 food · 15 wood', cost: costs.archer, enabled: this.canAfford(costs.archer) },
        { id: 'advance', label: 'Advance Age', detail: this.ageIndex < 3 ? '40 food · 30 gold · 2 technologies' : 'Highest age reached', enabled: canAdvanceAge(this) }
      ];
      if (this.researched.has('knight-training')) actions.push({ id: 'knight', label: 'Train Knight', detail: '40 food · 30 gold', cost: costs.knight, enabled: this.canAfford(costs.knight) });
      if (this.researched.has('crossbowman')) actions.push({ id: 'crossbowman', label: 'Train Crossbowman', detail: '45 wood · 25 gold', cost: costs.crossbowman, enabled: this.canAfford(costs.crossbowman) });
      if (this.researched.has('trebuchet')) actions.push({ id: 'trebuchet', label: 'Train Trebuchet', detail: '60 wood · 55 gold', cost: costs.trebuchet, enabled: this.canAfford(costs.trebuchet) });
      if (this.researched.has(`${this.tribeId}-6`)) actions.push({ id: 'unique', label: `Train ${this.tribe.uniqueUnit}`, detail: '50 food · 45 gold · tribal champion', cost: costs.unique, enabled: this.canAfford(costs.unique) });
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
      this.status = id === 'move' ? 'Select a highlighted tile to move your unit.' : 'Select a highlighted enemy tile to attack.';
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
    } else if (['villager', 'warrior', 'archer', 'crossbowman', 'knight', 'trebuchet', 'unique'].includes(id)) {
      if (!tile || tile.building?.type !== 'town' || tile.building.team !== 'blue') return this.fail('Select your Town Center to train units.');
      if (id === 'knight' && !this.researched.has('knight-training')) return this.fail('Research Knight Training first.');
      if (id === 'crossbowman' && !this.researched.has('crossbowman')) return this.fail('Research Crossbowman first.');
      if (id === 'trebuchet' && !this.researched.has('trebuchet')) return this.fail('Research Trebuchet first.');
      if (id === 'unique' && !this.researched.has(`${this.tribeId}-6`)) return this.fail('Research your tribe’s final unique technology first.');
      if (id === 'villager' && this.population.current >= this.population.max) return this.fail('Population limit reached.');
      if (!this.spend(costs[id])) return this.fail('Not enough resources.');
      const open = this.findOpenTile(tile);
      if (!open) return this.fail('There is no room to train a unit.');
      const type = id === 'unique' ? this.tribe.uniqueUnit : id;
      this.units.push(this.createUnit(type, open.x, open.z, 'blue', this.tribeId));
      this.population.current += 1;
      this.status = `${this.label(type)} joins your army.`;
    } else return;
    this.updateVisibility();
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
    this.updateVisibility();
    this.status = `${this.label(unit.type)} moved.`;
    this.notify('change');
  }

  movementRange(unit) {
    const tribalBonus = this.tribeTechEffect(unit, 'movement');
    const researched = this.researchFor(unit.team);
    return (unit.type === 'knight' || unit.type === this.tribeFor(unit.team).uniqueUnit ? 2 : 1) + Number(researched.has('town-watch')) + tribalBonus;
  }

  attackRange(unit) {
    const researched = this.researchFor(unit.team);
    if (unit.type === 'trebuchet') return 3;
    if (unit.type === 'crossbowman') return 2;
    if (unit.type === 'archer') return researched.has('fletching') ? 2 : 1;
    return this.unitStats(unit.type, unit.tribeId).range;
  }

  unitHealth(type, team = 'blue') {
    const base = this.unitStats(type, this.tribeFor(team).id).hp;
    const researched = this.researchFor(team);
    const standardBonus = type === 'villager' && researched.has('loom') ? 2
      : type === 'warrior' && researched.has('scale-mail') ? 2
        : type === 'knight' && researched.has('paladin') ? 3 : 0;
    return base + standardBonus + this.tribeTechEffect({ team }, 'health');
  }

  unitDamage(type, team = 'blue') {
    const base = this.unitStats(type, this.tribeFor(team).id).damage;
    const researched = this.researchFor(team);
    let damage = base + this.tribeTechEffect({ team }, 'damage');
    if (type === 'warrior' && researched.has('forging')) damage += 1;
    if (type === 'knight' && researched.has('paladin')) damage += 1;
    if (['archer', 'crossbowman', 'trebuchet'].includes(type)) {
      damage += Number(researched.has('bodkin-arrow')) + Number(researched.has('chemistry'));
    }
    return damage;
  }

  attackSelected(target) {
    const attacker = this.getUnitAt(this.selected.x, this.selected.z);
    if (!attacker || !this.validAttacks().some((pos) => pos.x === target.x && pos.z === target.z)) return this.fail('That target is out of range.');
    const damage = this.unitDamage(attacker.type, attacker.team);
    target.hp -= damage;
    attacker.attacked = true;
    this.damageEvents.push({ x: target.x, z: target.z, amount: damage, id: this.nextDamageId++ });
    if (target.hp <= 0) {
      this.units = this.units.filter((unit) => unit !== target);
      if (target.team !== 'blue') this.resources.gold += 5;
    }
    this.status = `Your ${this.label(attacker.type)} deals ${damage} damage.`;
    this.notify('combat');
  }

  research(id) {
    const tech = getTech(this.tribeId, id);
    if (!tech || getTechStatus(tech, this) !== 'available') return this.fail('This technology is still locked or unaffordable.');
    this.spend(tech.cost);
    this.researched.add(id);
    if (id === 'loom' || id === 'scale-mail' || id === 'paladin') {
      const eligible = id === 'loom' ? 'villager' : id === 'scale-mail' ? 'warrior' : 'knight';
      const bonus = id === 'paladin' ? 3 : 2;
      this.units.filter((unit) => unit.team === 'blue' && unit.type === eligible).forEach((unit) => {
        unit.maxHp += bonus;
        unit.hp += bonus;
      });
    }
    if (tech.unique && tech.effect.health) {
      this.units.filter((unit) => unit.team === 'blue').forEach((unit) => {
        unit.maxHp += tech.effect.health;
        unit.hp += tech.effect.health;
      });
    }
    this.status = `${tech.name} researched: ${tech.description}`;
    this.notify('research');
  }

  collectTurn() {
    if (this.pendingPeaceOffer) return this.fail('Resolve the peace treaty offer before ending the turn.');
    this.collectFactionYields('blue');
    this.factions.filter((faction) => faction.ai).forEach((faction) => this.collectFactionYields(faction.id));
    this.units.forEach((unit) => { unit.moved = false; unit.attacked = false; });
    this.turn += 1;
    this.aiTurnQueue = this.factions.filter((faction) => faction.ai).map((faction) => faction.id);
    this.runAITurns();
  }

  collectFactionYields(team) {
    const faction = this.getFaction(team);
    const researched = this.researchFor(team);
    const yields = { food: 0, wood: 0, gold: 0, stone: 0 };
    this.grid.flat().forEach((tile) => {
      if (tile.building?.team !== team) return;
      const type = tile.building.type;
      if (type === 'farm') yields.food += 2 + Number(researched.has('horse-collar')) + 2 * Number(researched.has('heavy-plow')) + 2 * Number(researched.has('crop-rotation'));
      if (type === 'lumber') yields.wood += 2 + Number(researched.has('double-bit-axe'));
      if (type === 'mine') {
        yields.gold += 1 + Number(researched.has('gold-mining'));
        yields.stone += 1 + Number(researched.has('stone-mining'));
      }
      if (type === 'town') {
        yields.food += 1;
        if (researched.has('guilds')) yields.gold += 2;
        if (researched.has('fortified-walls')) yields.stone += 1;
      }
      if (researched.has('architecture')) {
        if (type === 'farm') yields.food += 1;
        if (type === 'lumber') yields.wood += 1;
        if (type === 'mine') { yields.gold += 1; yields.stone += 1; }
        if (type === 'watchtower') yields.gold += 1;
      }
      const uniqueYield = this.tribeTechEffect({ team }, 'yield');
      if (type === 'town') yields.food += uniqueYield.food ?? 0;
      if (type === 'lumber') yields.wood += uniqueYield.wood ?? 0;
      if (type === 'town') yields.gold += uniqueYield.gold ?? 0;
    });
    if (researched.has('wheelbarrow')) Object.keys(yields).forEach((key) => { if (yields[key]) yields[key] += 1; });
    const resources = faction.ai ? faction.resources : this.resources;
    Object.keys(yields).forEach((key) => { resources[key] += yields[key]; });
  }

  declareWar(team) {
    const faction = this.getFaction(team);
    if (!faction?.ai) return this.fail('Choose a rival tribe to declare war on.');
    this.setRelation('blue', team, 'war', this.getRelation('blue', team).opinion - 15);
    this.status = `War declared on ${this.tribeFor(team).name}.`;
    this.notify('diplomacy');
  }

  offerPeace(team, tribute = 0) {
    const faction = this.getFaction(team);
    const relation = this.getRelation('blue', team);
    const amount = Math.max(0, Math.min(50, Number(tribute) || 0));
    if (!faction?.ai || relation.status !== 'war') return this.fail('Peace can only be offered to a rival at war.');
    if (!this.spend({ gold: amount })) return this.fail('You do not have enough gold for that tribute.');
    faction.resources.gold += amount;
    this.setRelation('blue', team, 'peace', relation.opinion + 15, this.turn + 5);
    this.status = `${this.tribeFor(team).name} accepts your peace offer.`;
    this.notify('diplomacy');
  }

  resolvePeaceOffer(accept) {
    const offer = this.pendingPeaceOffer;
    if (!offer) return;
    const relation = this.getRelation('blue', offer.team);
    if (accept) {
      this.setRelation('blue', offer.team, 'peace', relation.opinion + 20, this.turn + 5);
      this.resources.gold += offer.tribute;
      this.status = `Peace with ${this.tribeFor(offer.team).name}; received ${offer.tribute} gold.`;
    } else {
      this.setRelation('blue', offer.team, 'war', relation.opinion - 15);
      this.getRelation('blue', offer.team).lastOfferTurn = this.turn;
      this.getRelation(offer.team, 'blue').lastOfferTurn = this.turn;
      this.status = `${this.tribeFor(offer.team).name}'s peace offer was rejected.`;
    }
    this.pendingPeaceOffer = null;
    this.notify('diplomacy');
    this.runAITurns();
  }

  runAITurns() {
    while (this.aiTurnQueue.length && !this.pendingPeaceOffer) {
      const faction = this.getFaction(this.aiTurnQueue.shift());
      if (faction) this.runAiTurn(faction);
    }
    if (this.pendingPeaceOffer) {
      const tribe = this.tribeFor(this.pendingPeaceOffer.team);
      this.status = `${tribe.name} proposes peace and offers ${this.pendingPeaceOffer.tribute} gold.`;
      this.notify('peace-offer');
      return;
    }
    this.resolveTowerAttacks();
    this.updateVisibility();
    this.status = `Turn ${this.turn}: your settlements produced resources.`;
    this.notify('turn');
  }

  runAiTurn(faction) {
    const tribe = getTribe(faction.tribeId);
    const relation = this.getRelation('blue', faction.id);
    const enemyUnits = this.units.filter((unit) => unit.team === 'blue' && unit.type !== 'villager');
    const ownUnits = this.units.filter((unit) => unit.team === faction.id && unit.type !== 'villager');
    const outnumbered = ownUnits.length < enemyUnits.length;
    const losing = this.militaryPower(faction.id) < this.militaryPower('blue');
    const rejectedThisTurn = relation.lastOfferTurn === this.turn;
    if (relation.status === 'neutral' && this.turn >= 3
      && (tribe.personality === 'aggressive' || (tribe.personality === 'expansionist' && this.turn >= 5))
      && !outnumbered) {
      this.setRelation('blue', faction.id, 'war', relation.opinion - 10);
    }
    if (relation.status === 'war' && !rejectedThisTurn
      && (outnumbered || losing || tribe.personality === 'diplomat' || tribe.personality === 'peaceful')) {
      this.pendingPeaceOffer = { team: faction.id, tribute: Math.min(15, faction.resources.gold), turn: this.turn };
      this.aiTurnQueue.unshift(faction.id);
      return;
    }
    if (relation.status === 'peace' && this.turn >= relation.peaceUntilTurn && tribe.personality === 'aggressive') {
      this.setRelation('blue', faction.id, 'war', relation.opinion - 10);
    }
    this.aiResearch(faction);
    this.aiBuild(faction);
    this.aiTrain(faction);
    this.aiActUnits(faction);
  }

  aiResearch(faction) {
    const availableState = { ageIndex: faction.ageIndex, researched: faction.researched, resources: faction.resources };
    const available = getTechnologies(faction.tribeId).filter((tech) => getTechStatus(tech, availableState) === 'available');
    available.sort((a, b) => a.age - b.age || Number(b.unique) - Number(a.unique));
    const tech = available[0];
    if (tech) {
      Object.entries(tech.cost).forEach(([resource, amount]) => { faction.resources[resource] -= amount; });
      faction.researched.add(tech.id);
      const eligible = tech.id === 'loom' ? ['villager']
        : tech.id === 'scale-mail' ? ['warrior']
          : tech.id === 'paladin' ? ['knight'] : null;
      const bonus = tech.id === 'paladin' ? 3 : eligible ? 2 : tech.effect.health ?? 0;
      if (bonus) {
        this.units.filter((unit) => unit.team === faction.id && (!eligible || eligible.includes(unit.type)))
          .forEach((unit) => { unit.maxHp += bonus; unit.hp += bonus; });
      }
    }
    if (faction.ageIndex < 3) {
      const state = { ageIndex: faction.ageIndex, researched: faction.researched, resources: faction.resources };
      if (canAdvanceAge(state)) {
        faction.resources.food -= 40;
        faction.resources.gold -= 30;
        faction.ageIndex += 1;
      }
    }
  }

  aiBuild(faction) {
    const worker = this.units.find((unit) => unit.team === faction.id && unit.type === 'villager');
    if (!worker) return;
    const choices = [
      ['farm', ['grass', 'berry'], { food: 15, wood: 10 }],
      ['lumber', ['forest'], { food: 10, wood: 15 }],
      ['mine', ['mountain'], { food: 15, wood: 10 }]
    ];
    for (const [type, terrain, cost] of choices) {
      if (!Object.entries(cost).every(([key, value]) => faction.resources[key] >= value)) continue;
      const tile = this.grid.flat().find((candidate) => terrain.includes(candidate.type)
        && !candidate.building && !this.getUnitAt(candidate.x, candidate.z)
        && Math.abs(candidate.x - worker.x) + Math.abs(candidate.z - worker.z) <= 2);
      if (!tile) continue;
      Object.entries(cost).forEach(([key, value]) => { faction.resources[key] -= value; });
      tile.building = { type, team: faction.id };
      return;
    }
  }

  aiTrain(faction) {
    const army = this.units.filter((unit) => unit.team === faction.id);
    if (army.length >= 8) return;
    const town = this.grid.flat().find((tile) => tile.building?.type === 'town' && tile.building.team === faction.id);
    if (!town) return;
    const costsByType = [];
    if (faction.researched.has(`${faction.tribeId}-6`)) costsByType.push({ type: 'unique', cost: costs.unique });
    costsByType.push({ type: 'archer', cost: costs.archer }, { type: 'warrior', cost: costs.warrior });
    const choice = costsByType.find(({ cost }) => Object.entries(cost).every(([key, value]) => faction.resources[key] >= value));
    const open = choice && this.findOpenTile(town);
    if (!open) return;
    Object.entries(choice.cost).forEach(([key, value]) => { faction.resources[key] -= value; });
    const type = choice.type === 'unique' ? getTribe(faction.tribeId).uniqueUnit : choice.type;
    this.units.push(this.createUnit(type, open.x, open.z, faction.id, faction.tribeId));
  }

  aiActUnits(faction) {
    for (const unit of this.units.filter((candidate) => candidate.team === faction.id)) {
      const enemies = this.units.filter((candidate) => this.areEnemies(faction.id, candidate.team));
      const town = this.grid.flat().find((tile) => tile.building?.type === 'town' && tile.building.team === faction.id);
      if (unit.hp < unit.maxHp * 0.45 && town && Math.abs(unit.x - town.x) + Math.abs(unit.z - town.z) <= 1) unit.hp = Math.min(unit.maxHp, unit.hp + 3);
      if (unit.hp < unit.maxHp * 0.45 && town && !unit.moved) {
        const retreat = dirs.map(([dx, dz]) => ({ x: unit.x + dx, z: unit.z + dz }))
          .filter((pos) => this.getTile(pos.x, pos.z)?.type !== 'water' && !this.getUnitAt(pos.x, pos.z))
          .sort((a, b) => (
            Math.abs(a.x - town.x) + Math.abs(a.z - town.z)
          ) - (Math.abs(unit.x - town.x) + Math.abs(unit.z - town.z)))[0];
        if (retreat) {
          unit.x = retreat.x;
          unit.z = retreat.z;
          unit.moved = true;
          continue;
        }
      }
      if (this.getRelation(faction.id, 'blue').status === 'war' && enemies.length && !unit.attacked) {
        const target = enemies.filter((enemy) => Math.abs(unit.x - enemy.x) + Math.abs(unit.z - enemy.z) <= this.attackRange(unit))
          .sort((a, b) => a.hp - b.hp)[0];
        if (target) {
          this.aiAttack(unit, target);
          continue;
        }
      }
      if (unit.moved || !enemies.length || this.getRelation(faction.id, 'blue').status !== 'war') continue;
      const ranged = ['archer', 'crossbowman', 'trebuchet'].includes(unit.type);
      const target = enemies.slice().sort((a, b) => (
        Math.abs(unit.x - a.x) + Math.abs(unit.z - a.z)
      ) - (Math.abs(unit.x - b.x) + Math.abs(unit.z - b.z)))[0];
      const moves = dirs.map(([dx, dz]) => ({ x: unit.x + dx, z: unit.z + dz }))
        .filter((pos) => this.getTile(pos.x, pos.z)?.type !== 'water' && !this.getUnitAt(pos.x, pos.z));
      moves.sort((a, b) => {
        const da = Math.abs(a.x - target.x) + Math.abs(a.z - target.z);
        const db = Math.abs(b.x - target.x) + Math.abs(b.z - target.z);
        return ranged ? Math.abs(da - 3) - Math.abs(db - 3) : da - db;
      });
      if (moves[0]) {
        unit.x = moves[0].x;
        unit.z = moves[0].z;
        unit.moved = true;
      }
    }
  }

  aiAttack(attacker, target) {
    const damage = this.unitDamage(attacker.type, attacker.team);
    target.hp -= damage;
    attacker.attacked = true;
    this.damageEvents.push({ x: target.x, z: target.z, amount: damage, id: this.nextDamageId++ });
    if (target.hp <= 0) {
      this.units = this.units.filter((unit) => unit !== target);
      if (target.team === 'blue') this.resources.gold += 5;
    }
  }

  resolveTowerAttacks() {
    const towers = this.grid.flat().filter((tile) => tile.building?.type === 'watchtower');
    for (const tower of towers) {
      const team = tower.building.team;
      const researched = this.researchFor(team);
      const range = researched.has('murder-holes') ? 4 : 2;
      const target = this.units.filter((unit) => this.areEnemies(team, unit.team)
        && Math.abs(unit.x - tower.x) + Math.abs(unit.z - tower.z) <= range).sort((a, b) => a.hp - b.hp)[0];
      if (!target) continue;
      const damage = 1 + Number(researched.has('masonry')) + Number(researched.has('murder-holes'));
      target.hp -= damage;
      this.damageEvents.push({ x: target.x, z: target.z, amount: damage, id: this.nextDamageId++ });
      if (target.hp <= 0) this.units = this.units.filter((unit) => unit !== target);
    }
  }

  fail(message) {
    this.status = message;
    this.notify('status');
  }
}

export { terrainName, resourceKeys, costs };
