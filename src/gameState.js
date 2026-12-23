import { getTechStatus, getTech, getTechnologies, getTechCost } from './techTree.js';
import { getTribe, tribes } from './tribes.js';

const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const costs = {
  farm: { stars: 4 }, lumber: { stars: 4 }, mine: { stars: 5 }, windmill: { stars: 5 },
  sawmill: { stars: 6 }, forge: { stars: 5 }, port: { stars: 5 }, customs: { stars: 6 }, temple: { stars: 5 },
  road: { stars: 2 }, warrior: { stars: 3 }, rider: { stars: 4 }, defender: { stars: 3 },
  archer: { stars: 4 }, swordsman: { stars: 5 }, catapult: { stars: 6 }, knight: { stars: 6 },
  giant: { stars: 0 }, raft: { stars: 3 }, scoutship: { stars: 5 }, bomber: { stars: 7 }, battleship: { stars: 8 }
};
const terrainName = {
  water: 'Ocean', grass: 'Grassland', forest: 'Forest', mountain: 'Mountain',
  fruit: 'Fruit Grove', game: 'Game', fish: 'Fish', crops: 'Crops', ore: 'Ore'
};
const resourceKeys = ['stars'];

function createTile(x, z, size) {
  const edge = x === 0 || z === 0 || x === size - 1 || z === size - 1;
  const roll = (x * 13 + z * 7 + x * z * 3 + ((x + 11) * (z + 5)) % 19) % 31;
  let type = roll < 5 ? 'forest' : roll < 8 ? 'mountain' : roll < 11 ? 'fruit'
    : roll < 14 ? 'game' : roll < 17 ? 'crops' : roll < 19 ? 'ore' : 'grass';
  if (edge && ((x * 5 + z * 3) % 4 !== 0)) type = (x + z) % 5 === 0 ? 'fish' : 'water';
  return { x, z, type, height: type === 'mountain' || type === 'ore' ? 0.72 : type === 'water' || type === 'fish' ? -0.12 : 0, building: null, pips: 0 };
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
    this.factions = [{ id: 'blue', tribeId: this.tribeId, ai: false, resources: null, researched: null, home: null }];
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
        resources: { stars: 12 },
        researched: new Set(),
        home: rivalSlots[index]
      });
    }
    this.resources = { stars: 12 + (this.tribe.bonus.startingStars ?? 0) };
    this.population = { current: 2 + (this.tribe.bonus.startingPopulation ?? 0), max: 8 };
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
      this.grid[rival.home.z][rival.home.x].building = { type: 'town', team: rival.id, level: 1, pips: 0 };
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
    this.grid[home.z][home.x].building = { type: 'town', team: 'blue', level: 1, pips: 0, capital: true };
    this.units.unshift(
      this.createUnit('villager', home.x + 1, home.z, 'blue', this.tribeId),
      this.createUnit('warrior', home.x, home.z - 1, 'blue', this.tribeId)
    );
    this.status = 'Choose your first steps. Your town is ready to grow.';
    this.pendingPeaceOffer = null;
    this.pendingCityReward = null;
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
    return { id: this.nextUnitId++, type, x, z, team, tribeId, hp, maxHp: hp, moved: false, attacked: false, penaltyTurns: 0 };
  }

  getTile(x, z) { return this.grid[z]?.[x] ?? null; }
  neighbors(x, z) { return dirs.map(([dx, dz]) => this.getTile(x + dx, z + dz)).filter(Boolean); }
  getUnitAt(x, z) { return this.units.find((unit) => unit.x === x && unit.z === z) ?? null; }
  getSelectedTile() { return this.getTile(this.selected.x, this.selected.z); }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  getFaction(team) { return this.factions.find((faction) => faction.id === team); }
  tribeFor(team) { return getTribe(this.getFaction(team)?.tribeId ?? this.tribeId); }
  researchFor(team) { return this.getFaction(team)?.researched ?? this.researched; }
  cityCount(team = 'blue') {
    return this.grid.flat().filter((tile) => tile.building?.type === 'town' && tile.building.team === team).length;
  }
  get score() {
    return this.grid.flat().reduce((score, tile) => score + (tile.building?.type === 'town' && tile.building.team === 'blue' ? tile.building.level * 100 : 0), 0)
      + this.units.filter((unit) => unit.team === 'blue').length * 10
      + this.researched.size * 20;
  }
  cityIncome(team = 'blue') {
    const faction = this.getFaction(team);
    const bonus = getTribe(faction?.tribeId ?? this.tribeId).bonus;
    return this.grid.flat().reduce((income, tile) => {
      const city = tile.building;
      if (city?.type !== 'town' || city.team !== team) return income;
      income += city.level + 1 + Number(Boolean(city.capital)) + (bonus.cityIncome ?? 0);
      return income;
    }, 0);
  }
  militaryPower(team) {
    return this.units.filter((unit) => unit.team === team && unit.type !== 'villager')
      .reduce((score, unit) => score + unit.hp + this.unitDamage(unit.type, team) * 2, 0);
  }
  setRelation(teamA, teamB, status, opinion = 0, peaceUntilTurn = 0) {
    if (!this.relations[teamA]) this.relations[teamA] = {};
    if (!this.relations[teamB]) this.relations[teamB] = {};
    const previous = this.relations[teamA][teamB] ?? {};
    const relation = { ...previous, status, opinion, peaceUntilTurn };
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
        ...this.grid.flat().filter((tile) => tile.building?.team === 'blue').map((tile) => ({
          x: tile.x, z: tile.z, type: 'building', team: 'blue', radiusBonus: tile.building.borderGrowth ? 2 : 0
        })),
        ...this.factions.filter((faction) => faction.ai && this.getRelation('blue', faction.id).embassy)
          .flatMap((faction) => this.units.filter((unit) => unit.team === faction.id))
      ];
      this.factions.filter((faction) => faction.ai && this.getRelation('blue', faction.id).embassy).forEach((faction) => {
        this.grid.flat().filter((tile) => tile.building?.team === faction.id)
          .forEach((tile) => sources.push({ x: tile.x, z: tile.z, type: 'building', team: faction.id }));
      });
      for (const source of sources) {
        const radius = (this.getTile(source.x, source.z)?.type === 'mountain' ? 3 : 2)
          + Number(this.tribeFor(source.team).bonus.vision ?? 0) + (source.radiusBonus ?? 0)
          + (source.type === 'explorer' ? 2 : 0);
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
    for (const faction of this.factions.filter((candidate) => candidate.ai)) {
      if (this.grid.flat().some((tile) => this.isVisible(tile.x, tile.z)
        && (tile.building?.team === faction.id || this.units.some((unit) => unit.team === faction.id && unit.x === tile.x && unit.z === tile.z)))) {
        const relation = this.getRelation('blue', faction.id);
        relation.met = true;
        this.getRelation(faction.id, 'blue').met = true;
      }
    }
  }

  isVisible(x, z) { return !this.fogEnabled || this.visibleTiles?.has(`${x},${z}`) === true; }

  unitStats(type, tribeId = this.tribeId) {
    if (type === 'unique') return { hp: 12, damage: 3, range: 1, movement: 1 };
    return {
      villager: { hp: 8, damage: 1, range: 1, movement: 1 },
      explorer: { hp: 8, damage: 1, range: 1, movement: 3 },
      warrior: { hp: 10, damage: 2, range: 1, movement: 1 },
      rider: { hp: 10, damage: 2, range: 1, movement: 2 },
      defender: { hp: 15, damage: 2, range: 1, movement: 1 },
      archer: { hp: 7, damage: 2, range: 2, movement: 1 },
      swordsman: { hp: 15, damage: 3, range: 1, movement: 1 },
      catapult: { hp: 8, damage: 4, range: 3, movement: 1 },
      knight: { hp: 15, damage: 3, range: 1, movement: 2 },
      giant: { hp: 40, damage: 5, range: 1, movement: 1 },
      raft: { hp: 8, damage: 1, range: 1, movement: 2 },
      scoutship: { hp: 10, damage: 2, range: 2, movement: 3 },
      bomber: { hp: 12, damage: 4, range: 2, movement: 3 },
      battleship: { hp: 20, damage: 5, range: 2, movement: 3 }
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
    if (!unit || unit.team !== 'blue' || unit.penaltyTurns > 0
      || (unit.moved && !(unit.type === 'rider' && unit.escapeAvailable))) return [];
    const moveRange = this.movementRange(unit);
    const naval = ['raft', 'scoutship', 'bomber', 'battleship'].includes(unit.type);
    const positions = [];
    for (let dx = -moveRange; dx <= moveRange; dx += 1) {
      for (let dz = -moveRange; dz <= moveRange; dz += 1) {
        if (Math.abs(dx) + Math.abs(dz) > moveRange || (!dx && !dz)) continue;
        const x = unit.x + dx;
        const z = unit.z + dz;
        const destination = this.getTile(x, z);
        const mountainAllowed = this.researchFor(unit.team).has('climbing');
        const water = destination?.type === 'water' || destination?.type === 'fish';
        if (destination && !this.getUnitAt(x, z)
          && (naval ? water : !water && (destination.type !== 'mountain' && destination.type !== 'ore' || mountainAllowed))) positions.push({ x, z });
      }
    }
    return positions;
  }

  validAttacks() {
    const unit = this.getUnitAt(this.selected.x, this.selected.z);
    if (!unit || unit.team !== 'blue' || unit.attacked || unit.penaltyTurns > 0) return [];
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
      if (this.validAttacks().length) actions.push({ id: 'attack', label: 'Attack', detail: `Damage ${this.unitDamage(unit.type)} · select a red target`, kind: 'info' });
      if (this.researched.has('free-spirit')) actions.push({ id: 'disband', label: 'Disband Unit', detail: 'Gain 2 ★', cost: {}, enabled: true });
      if (unit.type === 'villager') {
        if (!tile.building) actions.push(...this.buildOptions(tile));
        actions.push(...this.harvestOptions(tile));
      }
      return actions;
    }
    if (tile.building?.type === 'port' && tile.building.team === 'blue') {
      const actions = [];
      if (this.researched.has('fishing')) actions.push({ id: 'raft', label: 'Launch Raft', cost: costs.raft, enabled: this.canAfford(costs.raft) && this.population.current < this.population.max });
      if (this.researched.has('sailing')) actions.push({ id: 'scoutship', label: 'Build Scout Ship', cost: costs.scoutship, enabled: this.canAfford(costs.scoutship) && this.population.current < this.population.max });
      if (this.researched.has('navigation')) actions.push(
        { id: 'bomber', label: 'Build Bomber', cost: costs.bomber, enabled: this.canAfford(costs.bomber) && this.population.current < this.population.max },
        { id: 'battleship', label: 'Build Battleship', cost: costs.battleship, enabled: this.canAfford(costs.battleship) && this.population.current < this.population.max }
      );
      return actions;
    }
    if (tile.building?.type === 'town' && tile.building.team === 'blue') {
      const actions = [
        { id: 'warrior', label: 'Train Warrior', detail: 'Front-line unit', cost: costs.warrior, enabled: this.canAfford(costs.warrior) && this.population.current < this.population.max }
      ];
      if (this.researched.has('riding')) actions.push({ id: 'rider', label: 'Train Rider', detail: 'Fast cavalry with Escape', cost: costs.rider, enabled: this.canAfford(costs.rider) && this.population.current < this.population.max });
      if (this.researched.has('organization')) actions.push({ id: 'defender', label: 'Train Defender', detail: 'Armored protector', cost: costs.defender, enabled: this.canAfford(costs.defender) && this.population.current < this.population.max });
      if (this.researched.has('farming')) actions.push({ id: 'archer', label: 'Train Archer', detail: 'Ranged attack', cost: costs.archer, enabled: this.canAfford(costs.archer) && this.population.current < this.population.max });
      if (this.researched.has('smithery')) actions.push({ id: 'swordsman', label: 'Train Swordsman', detail: 'Heavy infantry', cost: costs.swordsman, enabled: this.canAfford(costs.swordsman) && this.population.current < this.population.max });
      if (this.researched.has('mathematics')) actions.push({ id: 'catapult', label: 'Train Catapult', detail: 'Long-range siege', cost: costs.catapult, enabled: this.canAfford(costs.catapult) && this.population.current < this.population.max });
      if (this.researched.has('chivalry')) actions.push({ id: 'knight', label: 'Train Knight', detail: 'Persist chain-attacks', cost: costs.knight, enabled: this.canAfford(costs.knight) && this.population.current < this.population.max });
      if (tile.building.level >= 5) actions.push({ id: 'giant', label: 'Train Giant', detail: 'Super-unit', cost: costs.giant, enabled: this.population.current < this.population.max });
      if (this.researched.has('fishing')) actions.push({ id: 'raft', label: 'Launch Raft', detail: 'Basic naval unit', cost: costs.raft, enabled: this.canAfford(costs.raft) && this.population.current < this.population.max });
      if (this.researched.has('sailing')) actions.push({ id: 'scoutship', label: 'Build Scout Ship', detail: 'Fast ocean scout', cost: costs.scoutship, enabled: this.canAfford(costs.scoutship) && this.population.current < this.population.max });
      if (this.researched.has('navigation')) actions.push(
        { id: 'bomber', label: 'Build Bomber', detail: 'Naval ranged unit', cost: costs.bomber, enabled: this.canAfford(costs.bomber) && this.population.current < this.population.max },
        { id: 'battleship', label: 'Build Battleship', detail: 'Heavy naval unit', cost: costs.battleship, enabled: this.canAfford(costs.battleship) && this.population.current < this.population.max }
      );
      actions.unshift({ id: 'city-level', label: `Level ${tile.building.level} City`, detail: `${tile.building.pips}/${tile.building.level + 1} population pips`, kind: 'info', enabled: false });
      return actions;
    }
    if (tile.building?.team === 'blue' && tile.building.type !== 'town' && this.researched.has('construction')) {
      return [{ id: 'demolish', label: 'Demolish Building', detail: 'Clear this building', enabled: true }];
    }
    if (tile.building) return [];
    return [...this.buildOptions(tile), ...this.harvestOptions(tile)];
  }

  buildOptions(tile) {
    const options = [];
    if (['grass', 'crops'].includes(tile.type) && this.researched.has('farming')) options.push({ id: 'farm', label: 'Build Farm', cost: costs.farm, enabled: this.canAfford(costs.farm) });
    if (tile.type === 'forest' && this.researched.has('forestry')) options.push({ id: 'lumber', label: 'Build Lumber Hut', cost: costs.lumber, enabled: this.canAfford(costs.lumber) });
    if (tile.type === 'ore' && this.researched.has('mining')) options.push({ id: 'mine', label: 'Build Mine', cost: costs.mine, enabled: this.canAfford(costs.mine) });
    if (tile.type === 'grass' && this.researched.has('construction')) options.push({ id: 'windmill', label: 'Build Windmill', cost: costs.windmill, enabled: this.canAfford(costs.windmill) });
    if (tile.type === 'forest' && this.researched.has('mathematics')) options.push({ id: 'sawmill', label: 'Build Sawmill', cost: costs.sawmill, enabled: this.canAfford(costs.sawmill) });
    if (tile.type === 'mountain' && this.researched.has('smithery')) options.push({ id: 'forge', label: 'Build Forge', cost: costs.forge, enabled: this.canAfford(costs.forge) });
    if (['water', 'fish'].includes(tile.type) && this.researched.has('fishing')) options.push({ id: 'port', label: 'Build Port', cost: costs.port, enabled: this.canAfford(costs.port) });
    if (['water', 'fish'].includes(tile.type) && this.researched.has('navigation')) options.push({ id: 'customs', label: 'Build Customs House', cost: costs.customs, enabled: this.canAfford(costs.customs) });
    if (tile.type === 'grass' && this.researched.has('free-spirit')) options.push({ id: 'temple', label: 'Build Temple', cost: costs.temple, enabled: this.canAfford(costs.temple) });
    if (!['water', 'fish', 'mountain', 'ore', 'forest'].includes(tile.type) && this.researched.has('riding')) options.push({ id: 'road', label: 'Build Road', cost: costs.road, enabled: this.canAfford(costs.road) });
    if (tile.type === 'forest' && this.researched.has('chivalry')) options.push({ id: 'burn-forest', label: 'Burn Forest', detail: 'Clear woodland for 2 ★', enabled: true });
    return options;
  }

  harvestOptions(tile) {
    if (tile.building || ['water', 'fish'].includes(tile.type) && !this.researched.has('fishing')) return [];
    const resources = {
      fruit: ['Harvest Fruit', 2, 'organization'],
      game: ['Hunt Game', 3, 'hunting'],
      fish: ['Harvest Fish', 2, 'fishing'],
      crops: ['Harvest Crops', 3, 'organization'],
      ore: ['Mine Ore', 5, 'mining'],
      forest: ['Harvest Timber', 4, 'forestry']
    };
    const resource = resources[tile.type];
    if (!resource || !this.researched.has(resource[2])) return [];
    const price = Math.max(1, resource[1] - Number(this.tribe.bonus.harvestCost ?? 0));
    const hasWorker = this.units.some((unit) => unit.team === 'blue' && unit.type === 'villager'
      && Math.abs(unit.x - tile.x) + Math.abs(unit.z - tile.z) <= 1);
    return [{
      id: `harvest-${tile.type}`,
      label: resource[0],
      detail: hasWorker ? `${price} ★ · +1 city population` : 'Move a villager beside this resource',
      cost: { stars: price },
      enabled: hasWorker && this.canAfford({ stars: price })
    }];
  }

  performAction(id) {
    const tile = this.getSelectedTile();
    const unit = tile && this.getUnitAt(tile.x, tile.z);
    if (id === 'move' || id === 'attack') {
      this.status = id === 'move' ? 'Select a highlighted tile to move your unit.' : 'Select a highlighted enemy tile to attack.';
    } else if (id === 'burn-forest') {
      if (tile?.type !== 'forest' || !this.researched.has('chivalry')) return this.fail('Chivalry is required to burn forests.');
      tile.type = 'grass';
      this.resources.stars += 2;
      this.status = 'Forest burned; 2 Stars recovered.';
    } else if (id === 'demolish') {
      if (!tile?.building || tile.building.team !== 'blue' || tile.building.type === 'town' || !this.researched.has('construction')) {
        return this.fail('Construction is required to demolish this building.');
      }
      tile.building = null;
      this.status = 'Building demolished.';
    } else if (id === 'disband') {
      if (!unit || unit.team !== 'blue' || !this.researched.has('free-spirit')) return this.fail('Free Spirit is required to disband units.');
      this.units = this.units.filter((candidate) => candidate !== unit);
      this.resources.stars += 2;
      this.population.current = Math.max(0, this.population.current - 1);
      this.status = `${this.label(unit.type)} disbanded for 2 Stars.`;
    } else if (id.startsWith('harvest-')) {
      if (!tile || !this.harvestOptions(tile).some((option) => option.id === id)) return this.fail('This resource is not ready to harvest.');
      const worker = this.units.find((candidate) => candidate.team === 'blue' && candidate.type === 'villager'
        && Math.abs(candidate.x - tile.x) + Math.abs(candidate.z - tile.z) <= 1);
      if (!worker) return this.fail('Move a villager beside this resource to harvest it.');
      const option = this.harvestOptions(tile).find((candidate) => candidate.id === id);
      if (!this.spend(option.cost)) return this.fail('Not enough Stars.');
      this.harvestResource(tile);
    } else if (['farm', 'lumber', 'mine', 'windmill', 'sawmill', 'forge', 'port', 'customs', 'temple', 'road'].includes(id)) {
      if (!tile || tile.building) return this.fail('This tile is already occupied.');
      if (!this.buildOptions(tile).some((option) => option.id === id)) return this.fail('Research the matching technology and choose valid terrain first.');
      if (!this.spend(costs[id])) return this.fail('Not enough Stars.');
      tile.building = { type: id, team: 'blue' };
      this.status = `${this.label(id)} built.`;
    } else if (['warrior', 'rider', 'defender', 'archer', 'swordsman', 'catapult', 'knight', 'giant', 'raft', 'scoutship', 'bomber', 'battleship'].includes(id)) {
      const naval = ['raft', 'scoutship', 'bomber', 'battleship'].includes(id);
      const launchPoint = naval && tile?.building?.type === 'port';
      if (!tile || !(tile.building?.type === 'town' || launchPoint) || tile.building.team !== 'blue') return this.fail('Select a city or port to train units.');
      const requiredTech = { rider: 'riding', defender: 'organization', archer: 'farming', swordsman: 'smithery',
        catapult: 'mathematics', knight: 'chivalry', raft: 'fishing', scoutship: 'sailing',
        bomber: 'navigation', battleship: 'navigation' }[id];
      if (requiredTech && !this.researched.has(requiredTech)) return this.fail(`Research ${this.label(requiredTech)} first.`);
      if (id === 'giant' && tile.building.level < 5) return this.fail('Reach City Level 5 to train a Giant.');
      if (this.population.current >= this.population.max) return this.fail('Population capacity reached; choose a Population city reward.');
      const open = naval ? this.findOpenWaterTile(tile) : this.findOpenTile(tile);
      if (!open) return this.fail(naval ? 'Build beside open water to launch a ship.' : 'There is no room to train a unit.');
      if (!this.spend(costs[id])) return this.fail('Not enough Stars.');
      const type = id;
      this.units.push(this.createUnit(type, open.x, open.z, 'blue', this.tribeId));
      this.population.current += 1;
      this.status = `${this.label(type)} joins your army.`;
    } else return;
    this.updateVisibility();
    this.notify('change');
  }

  harvestResource(tile) {
    const city = this.grid.flat()
      .filter((candidate) => candidate.building?.type === 'town' && candidate.building.team === 'blue')
      .sort((a, b) => (Math.abs(a.x - tile.x) + Math.abs(a.z - tile.z)) - (Math.abs(b.x - tile.x) + Math.abs(b.z - tile.z)))[0];
    if (!city) return this.fail('Found a city before harvesting resources.');
    const resourceType = tile.type;
    tile.type = resourceType === 'fish' ? 'water' : 'grass';
    tile.height = 0;
    this.resources.stars += this.tribe.bonus.harvestStars ?? 0;
    this.grantPopulation(city, 1);
    this.status = `${terrainName[resourceType]} harvested.`;
  }

  grantPopulation(tile, amount) {
    const city = tile.building;
    if (!city || city.type !== 'town') return;
    city.pips = (city.pips ?? 0) + amount;
    while (city.pips >= city.level + 1) {
      city.pips -= city.level + 1;
      city.level += 1;
      this.pendingCityReward = { x: tile.x, z: tile.z, level: city.level };
    }
    if (this.pendingCityReward) this.notify('city-level');
  }

  resolveCityReward(reward) {
    const pending = this.pendingCityReward;
    if (!pending) return;
    const tile = this.getTile(pending.x, pending.z);
    if (!tile?.building || tile.building.team !== 'blue') return this.fail('The city reward is no longer available.');
    const city = tile.building;
    if (reward === 'stars') this.resources.stars += 5;
    else if (reward === 'explorer') {
      const open = this.findOpenTile(tile);
      if (open) {
        this.units.push(this.createUnit('explorer', open.x, open.z, 'blue', this.tribeId));
        this.population.current += 1;
      }
      else this.resources.stars += 5;
    } else if (reward === 'wall') city.wall = true;
    else if (reward === 'resources') this.resources.stars += 3;
    else if (reward === 'border') city.borderGrowth = true;
    else if (reward === 'population') this.population.max += 2;
    else if (reward === 'giant' && city.level >= 5) {
      const open = this.findOpenTile(tile);
      if (open) {
        this.units.push(this.createUnit('giant', open.x, open.z, 'blue', this.tribeId));
        this.population.current += 1;
      }
      else return this.fail('There is no room for the Giant.');
    }
    this.pendingCityReward = null;
    this.status = `${this.label(reward)} chosen for your Level ${city.level} city.`;
    this.updateVisibility();
    this.notify('change');
  }

  label(id) { return id.charAt(0).toUpperCase() + id.slice(1).replace('-', ' '); }

  findOpenTile(origin) {
    for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const x = origin.x + dx;
      const z = origin.z + dz;
      if (this.getTile(x, z) && !['water', 'fish', 'mountain', 'ore'].includes(this.getTile(x, z).type) && !this.getUnitAt(x, z)) return { x, z };
    }
    return null;
  }

  findOpenWaterTile(origin) {
    for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const x = origin.x + dx;
      const z = origin.z + dz;
      if (['water', 'fish'].includes(this.getTile(x, z)?.type) && !this.getUnitAt(x, z)) return { x, z };
    }
    return null;
  }

  moveSelected(x, z) {
    const unit = this.getUnitAt(this.selected.x, this.selected.z);
    if (!unit || !this.validMoves().some((pos) => pos.x === x && pos.z === z)) return this.fail('That move is not available.');
    unit.x = x;
    unit.z = z;
    unit.moved = true;
    unit.escapeAvailable = false;
    this.selected = { x, z };
    this.updateVisibility();
    this.status = `${this.label(unit.type)} moved.`;
    this.notify('change');
  }

  movementRange(unit) {
    const stats = this.unitStats(unit.type, unit.tribeId);
    const tribal = this.tribeFor(unit.team).bonus;
    const forestBonus = this.getTile(unit.x, unit.z)?.type === 'forest' ? tribal.forestMovement ?? 0 : 0;
    return stats.movement + (unit.type === 'rider' ? tribal.riderMovement ?? 0 : 0) + forestBonus;
  }

  attackRange(unit) {
    const researched = this.researchFor(unit.team);
    if (unit.type === 'catapult' || unit.type === 'bomber') return 3;
    if (['archer', 'scoutship', 'battleship'].includes(unit.type)) return 2;
    return this.unitStats(unit.type, unit.tribeId).range;
  }

  unitHealth(type, team = 'blue') {
    const base = this.unitStats(type, this.tribeFor(team).id).hp;
    return base + (type === 'defender' ? 2 : 0);
  }

  unitDamage(type, team = 'blue') {
    return this.unitStats(type, this.tribeFor(team).id).damage + Number(this.tribeFor(team).bonus.unitDamage ?? 0);
  }

  damagePreview(attacker, target) {
    const dealt = this.incomingDamage(attacker, target);
    return {
      dealt,
      retaliation: target.hp > dealt
        && Math.abs(attacker.x - target.x) + Math.abs(attacker.z - target.z) <= this.attackRange(target)
        ? this.incomingDamage(target, attacker)
        : 0
    };
  }

  incomingDamage(attacker, target) {
    const tile = this.getTile(target.x, target.z);
    const cityWall = tile?.building?.wall || this.neighbors(target.x, target.z)
      .some((neighbor) => neighbor.building?.type === 'town' && neighbor.building.team === target.team && neighbor.building.wall);
    const defense = Number(this.tribeFor(target.team).bonus.defense ?? 0)
      + Number((tile?.type === 'mountain' || tile?.type === 'ore') && this.researchFor(target.team).has('climbing'))
      + Number(Boolean(cityWall));
    return Math.max(1, this.unitDamage(attacker.type, attacker.team) - defense);
  }

  attackSelected(target) {
    const attacker = this.getUnitAt(this.selected.x, this.selected.z);
    if (!attacker || !this.validAttacks().some((pos) => pos.x === target.x && pos.z === target.z)) return this.fail('That target is out of range.');
    const damage = this.incomingDamage(attacker, target);
    target.hp -= damage;
    attacker.attacked = true;
    this.damageEvents.push({ x: target.x, z: target.z, amount: damage, id: this.nextDamageId++ });
    const defeated = target.hp <= 0;
    if (defeated) {
      this.units = this.units.filter((unit) => unit !== target);
      if (target.team !== 'blue') this.resources.stars += 5;
      if (attacker.type === 'knight') {
        attacker.attacked = false;
        attacker.moved = false;
      }
    }
    let retaliation = 0;
    if (!defeated && Math.abs(attacker.x - target.x) + Math.abs(attacker.z - target.z) <= this.attackRange(target)) {
      retaliation = this.incomingDamage(target, attacker);
      attacker.hp -= retaliation;
      this.damageEvents.push({ x: attacker.x, z: attacker.z, amount: retaliation, id: this.nextDamageId++ });
      if (attacker.hp <= 0) this.units = this.units.filter((unit) => unit !== attacker);
    }
    if (attacker.type === 'rider') attacker.escapeAvailable = true;
    this.status = `Your ${this.label(attacker.type)} deals ${damage}${retaliation ? ` damage and takes ${retaliation}` : ''}.`;
    this.notify('combat');
  }

  research(id) {
    const tech = getTech(this.tribeId, id);
    if (!tech || getTechStatus(tech, this) !== 'available') return this.fail('This technology is still locked or unaffordable.');
    this.spend({ stars: getTechCost(tech, this) });
    this.researched.add(id);
    this.status = `${tech.name} researched: ${tech.description}`;
    this.notify('research');
  }

  collectTurn() {
    if (this.pendingPeaceOffer) return this.fail('Resolve the peace treaty offer before ending the turn.');
    if (this.pendingCityReward) return this.fail('Choose your city reward before ending the turn.');
    this.collectFactionYields('blue');
    this.factions.filter((faction) => faction.ai).forEach((faction) => this.collectFactionYields(faction.id));
    this.turn += 1;
    this.units.forEach((unit) => {
      unit.moved = false;
      unit.attacked = false;
      unit.escapeAvailable = false;
      unit.penaltyTurns = Math.max(0, unit.penaltyTurns - 1);
    });
    this.aiTurnQueue = this.factions.filter((faction) => faction.ai).map((faction) => faction.id);
    this.runAITurns();
  }

  collectFactionYields(team) {
    const faction = this.getFaction(team);
    const resources = faction.ai ? faction.resources : this.resources;
    resources.stars += this.factionIncome(team);
  }

  factionIncome(team = 'blue') {
    const tribeBonus = this.tribeFor(team).bonus;
    let income = this.cityIncome(team);
    this.grid.flat().forEach((tile) => {
      const building = tile.building;
      if (building?.team !== team) return;
      if (building.type === 'mine') income += 1;
      if (building.type === 'lumber' || building.type === 'sawmill') income += 1 + (tribeBonus.forestIncome ?? 0);
      if (building.type === 'temple') income += 1 + (tribeBonus.templeIncome ?? 0);
      if (building.type === 'customs') income += 2 + (tribeBonus.portIncome ?? 0);
      if (building.type === 'port') income += 1 + (tribeBonus.portIncome ?? 0);
      if (building.type === 'farm' || building.type === 'windmill' || building.type === 'forge') income += 1;
    });
    if (this.hasConnectedTradeRoute(team)) income += 1 + (tribeBonus.roadIncome ?? 0);
    income += this.factions.filter((faction) => faction.ai && this.getRelation(team, faction.id).embassy)
      .reduce((total, faction) => total + 1 + (tribeBonus.embassyIncome ?? 0), 0);
    if (team !== 'blue' && this.getRelation(team, 'blue').embassy) income += 1 + (tribeBonus.embassyIncome ?? 0);
    return income;
  }

  hasConnectedTradeRoute(team) {
    const endpoints = this.grid.flat().filter((tile) => tile.building?.team === team
      && ['town', 'port', 'customs'].includes(tile.building.type));
    const roads = new Set(this.grid.flat().filter((tile) => tile.building?.type === 'road' && tile.building.team === team)
      .map((tile) => `${tile.x},${tile.z}`));
    for (const origin of endpoints) {
      const queue = this.neighbors(origin.x, origin.z)
        .filter((tile) => roads.has(`${tile.x},${tile.z}`)).map((tile) => [tile.x, tile.z]);
      const visited = new Set(queue.map(([x, z]) => `${x},${z}`));
      while (queue.length) {
        const [x, z] = queue.shift();
        for (const neighbor of this.neighbors(x, z)) {
          if (neighbor.building?.team === team && ['town', 'port', 'customs'].includes(neighbor.building.type) && neighbor !== origin) return true;
          const key = `${neighbor.x},${neighbor.z}`;
          if (roads.has(key) && !visited.has(key)) {
            visited.add(key);
            queue.push([neighbor.x, neighbor.z]);
          }
        }
      }
    }
    return false;
  }

  declareWar(team) {
    const faction = this.getFaction(team);
    if (!faction?.ai) return this.fail('Choose a rival tribe to declare war on.');
    const relation = this.getRelation('blue', team);
    if (relation.status === 'peace' && this.turn < relation.peaceUntilTurn) {
      this.units.filter((unit) => unit.team === 'blue').forEach((unit) => { unit.penaltyTurns = 2; });
    }
    this.setRelation('blue', team, 'war', relation.opinion - 15);
    this.status = `War declared on ${this.tribeFor(team).name}.`;
    this.notify('diplomacy');
  }

  offerPeace(team, tribute = 0) {
    const faction = this.getFaction(team);
    const relation = this.getRelation('blue', team);
    const amount = Math.max(0, Math.min(50, Number(tribute) || 0));
    if (!faction?.ai || !relation.met || relation.status === 'peace') return this.fail('Meet a rival before offering them a treaty.');
    if (!this.spend({ stars: amount })) return this.fail('You do not have enough Stars for that tribute.');
    faction.resources.stars += amount;
    this.setRelation('blue', team, 'peace', relation.opinion + 15, this.turn + 5);
    this.status = `${this.tribeFor(team).name} accepts your peace treaty.`;
    this.notify('diplomacy');
  }

  establishEmbassy(team) {
    const faction = this.getFaction(team);
    const relation = this.getRelation('blue', team);
    if (!faction?.ai || !relation.met || relation.status === 'war') return this.fail('Embassies require a known, peaceful rival.');
    if (relation.embassy) return this.fail('An embassy is already established.');
    if (!this.spend({ stars: 5 })) return this.fail('An embassy costs 5 Stars.');
    relation.embassy = true;
    this.getRelation(team, 'blue').embassy = true;
    relation.opinion += 10;
    this.getRelation(team, 'blue').opinion += 10;
    this.updateVisibility();
    this.status = `Embassy established with ${this.tribeFor(team).name}: shared vision and +${1 + (this.tribe.bonus.embassyIncome ?? 0)} ★/turn.`;
    this.notify('diplomacy');
  }

  resolvePeaceOffer(accept) {
    const offer = this.pendingPeaceOffer;
    if (!offer) return;
    const relation = this.getRelation('blue', offer.team);
    if (accept) {
      this.setRelation('blue', offer.team, 'peace', relation.opinion + 20, this.turn + 5);
      this.resources.stars += offer.tribute;
      this.status = `Peace with ${this.tribeFor(offer.team).name}; received ${offer.tribute} Stars.`;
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
      this.status = `${tribe.name} proposes peace and offers ${this.pendingPeaceOffer.tribute} Stars.`;
      this.notify('peace-offer');
      return;
    }
    this.updateVisibility();
    this.status = `Turn ${this.turn}: your cities produced ${this.factionIncome('blue')} ★.`;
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
      this.pendingPeaceOffer = { team: faction.id, tribute: Math.min(15, faction.resources.stars), turn: this.turn };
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
    const availableState = {
      researched: faction.researched,
      resources: faction.resources,
      cityCount: () => this.cityCount(faction.id)
    };
    const available = getTechnologies(faction.tribeId).filter((tech) => getTechStatus(tech, availableState) === 'available');
    available.sort((a, b) => a.tier - b.tier || a.baseCost - b.baseCost);
    const tech = available[0];
    if (tech) {
      faction.resources.stars -= getTechCost(tech, this, faction.id);
      faction.researched.add(tech.id);
    }
  }

  aiBuild(faction) {
    const worker = this.units.find((unit) => unit.team === faction.id && unit.type === 'villager');
    if (!worker) return;
    const choices = [
      ['farm', ['grass', 'crops'], costs.farm, 'farming'],
      ['lumber', ['forest'], costs.lumber, 'forestry'],
      ['mine', ['ore'], costs.mine, 'mining']
    ];
    for (const [type, terrain, cost, requiredTech] of choices) {
      if (!faction.researched.has(requiredTech)) continue;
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
    if (faction.researched.has('riding')) costsByType.push({ type: 'rider', cost: costs.rider });
    costsByType.push({ type: 'warrior', cost: costs.warrior });
    const choice = costsByType.find(({ cost }) => Object.entries(cost).every(([key, value]) => faction.resources[key] >= value));
    const open = choice && this.findOpenTile(town);
    if (!open) return;
    Object.entries(choice.cost).forEach(([key, value]) => { faction.resources[key] -= value; });
    this.units.push(this.createUnit(choice.type, open.x, open.z, faction.id, faction.tribeId));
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
      const ranged = ['archer', 'catapult', 'scoutship', 'bomber', 'battleship'].includes(unit.type);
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
    const damage = this.incomingDamage(attacker, target);
    target.hp -= damage;
    attacker.attacked = true;
    this.damageEvents.push({ x: target.x, z: target.z, amount: damage, id: this.nextDamageId++ });
    if (target.hp <= 0) {
      this.units = this.units.filter((unit) => unit !== target);
      if (target.team === 'blue') this.resources.stars += 5;
    } else if (Math.abs(attacker.x - target.x) + Math.abs(attacker.z - target.z) <= this.attackRange(target)) {
      const retaliation = this.incomingDamage(target, attacker);
      attacker.hp -= retaliation;
      this.damageEvents.push({ x: attacker.x, z: attacker.z, amount: retaliation, id: this.nextDamageId++ });
      if (attacker.hp <= 0) this.units = this.units.filter((unit) => unit !== attacker);
    }
  }

  fail(message) {
    this.status = message;
    this.notify('status');
  }
}

export { terrainName, resourceKeys, costs };
