import { ages, getTechnologies, getTechStatus, canAdvanceAge, getUniqueTechs } from './techTree.js';
import { terrainName, costs } from './gameState.js';
import { getTribe, tribes } from './tribes.js';
import { createAudio } from './audio.js';

const resourceMeta = [
  ['food', '<path d="M12 21V9m0 4C7 13 5 9 5 5c4 0 7 2 7 7Zm0 2c0-5 3-8 7-8 0 4-1 8-7 8Z"/>', 'Food'],
  ['wood', '<path d="M5 5h14v5H5zM5 14h14v5H5zM8 5v5m8-5v5M8 14v5m8-5v5"/>', 'Wood'],
  ['gold', '<circle cx="12" cy="12" r="8"/><path d="M14.8 9.2c-.7-.7-1.7-1-2.8-1-1.5 0-2.5.7-2.5 1.8 0 2.8 5.2 1.1 5.2 4 0 1.1-1 1.9-2.6 1.9-1.2 0-2.3-.4-3.1-1.2M12 6.5v11"/>', 'Gold'],
  ['stone', '<path d="m4 8 4-3h8l4 3-4 3H8L4 8Zm0 7 4-3h8l4 3-4 4H8l-4-4Z"/>', 'Stone']
];

const actionIcons = { farm: '♧', lumber: '⚒', mine: '◆', watchtower: '♜', villager: '♙', warrior: '⚔', archer: '➶', crossbowman: '⌁', knight: '♞', trebuchet: '◈', unique: '✦', advance: '↗', move: '⇢', attack: '⚔' };
const resourceIcon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const uiIcon = (name) => {
  const paths = {
    swords: '<path d="m5 4 14 14M7 3l3 3-4 4-3-3Zm10 10 4 4-4 4-4-4Z"/><path d="m19 4-8 8"/>',
    peace: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18m0-9-6.4-6.4M12 12l6.4 6.4"/>',
    age: '<path d="M4 19h16M6 16l6-11 6 11M9 12h6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    turn: '<path d="M4 12h15m-6-6 6 6-6 6"/>'
  };
  return `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function formatCost(cost = {}) {
  return Object.entries(cost).map(([key, value]) => `${value} ${key}`).join(' · ');
}

export function createUI(state, world) {
  const economy = document.querySelector('#economy');
  const turnNumber = document.querySelector('#turn-number');
  const ageName = document.querySelector('#age-name');
  const actionBar = document.querySelector('#bottom-hud');
  const topPopulation = document.querySelector('#top-population');
  const toast = document.querySelector('#toast');
  const modal = document.querySelector('#tech-modal');
  const setupModal = document.querySelector('#setup-modal');
  const diplomacyModal = document.querySelector('#diplomacy-modal');
  const peaceModal = document.querySelector('#peace-modal');
  const rotateWarning = document.querySelector('#rotate-warning');
  const audio = createAudio(document.querySelector('#sound-button'));
  let toastTimer;
  let drawerRevealed = false;

  function getIncome() {
    const income = { food: 0, wood: 0, gold: 0, stone: 0 };
    const researched = state.researched;
    const uniqueYield = state.tribeTechEffect({ team: 'blue' }, 'yield');
    state.grid.flat().forEach((tile) => {
      if (tile.building?.team !== 'blue') return;
      const type = tile.building.type;
      if (type === 'farm') income.food += 2 + Number(researched.has('horse-collar')) + 2 * Number(researched.has('heavy-plow')) + 2 * Number(researched.has('crop-rotation'));
      if (type === 'lumber') income.wood += 2 + Number(researched.has('double-bit-axe'));
      if (type === 'mine') {
        income.gold += 1 + Number(researched.has('gold-mining'));
        income.stone += 1 + Number(researched.has('stone-mining'));
      }
      if (type === 'town') {
        income.food += 1;
        if (researched.has('guilds')) income.gold += 2;
        if (researched.has('fortified-walls')) income.stone += 1;
      }
      if (researched.has('architecture')) {
        if (type === 'farm') income.food += 1;
        if (type === 'lumber') income.wood += 1;
        if (type === 'mine') { income.gold += 1; income.stone += 1; }
        if (type === 'watchtower') income.gold += 1;
      }
      if (type === 'town') {
        income.food += uniqueYield.food ?? 0;
        income.gold += uniqueYield.gold ?? 0;
      }
      if (type === 'lumber') income.wood += uniqueYield.wood ?? 0;
    });
    if (researched.has('wheelbarrow')) Object.keys(income).forEach((key) => { if (income[key]) income[key] += 1; });
    return income;
  }

  function renderEconomy() {
    const income = getIncome();
    economy.innerHTML = resourceMeta.map(([key, icon, label]) => `
      <div class="resource resource-${key}" title="${label}: ${state.resources[key]} (+${income[key]} per turn)">
        <span class="resource-icon">${resourceIcon(icon)}</span><span class="resource-value">${state.resources[key]}</span><span class="resource-meta"><span class="resource-name">${label}</span><small>+${income[key]} / turn</small></span>
      </div>`).join('');
    topPopulation.innerHTML = `<span class="population-icon">${resourceIcon('<circle cx="12" cy="8" r="3"/><path d="M6 20c0-3.2 2.2-5 6-5s6 1.8 6 5"/>')}</span><strong>${state.population.current}<i>/</i>${state.population.max}</strong><small>POP</small>`;
  }

  function renderActionBar() {
    const tile = state.getSelectedTile();
    actionBar.classList.toggle('drawer-open', drawerRevealed && Boolean(tile));
    actionBar.setAttribute('aria-hidden', String(!drawerRevealed || !tile));
    if (!tile || !drawerRevealed) {
      actionBar.innerHTML = '';
      return;
    }
    const unit = state.getUnitAt(tile.x, tile.z);
    const building = tile.building;
    const title = building?.type === 'town' ? 'Town Center' : building ? `${state.label(building.type)}` : unit ? state.label(unit.type) : terrainName[tile.type];
    const eyebrow = unit ? `${unit.team === 'blue' ? 'YOUR UNIT' : 'ENEMY UNIT'} · ${unit.hp}/${unit.maxHp} HP` : building?.type === 'town' ? 'YOUR SETTLEMENT' : `${terrainName[tile.type].toUpperCase()} · ${tile.x + 1}, ${tile.z + 1}`;
    const actions = state.actionOptions();
    actionBar.innerHTML = `
      <div class="selection-summary">
        <span class="selection-emblem">${building?.type === 'town' ? '⌂' : unit ? actionIcons[unit.type] || '♟' : '◇'}</span>
        <div><span class="eyebrow">${eyebrow}</span><strong>${escapeHtml(title)}</strong></div>
      </div>
      <div class="action-list">
        ${actions.length ? actions.map((action) => {
          const disabled = action.enabled === false;
          return `<button class="action-button ${action.kind === 'info' ? 'action-info' : ''}" type="button" data-action="${action.id}" ${disabled ? 'disabled' : ''}>
            <span class="action-icon">${actionIcons[action.id] || '✦'}</span><span class="action-copy"><strong>${escapeHtml(action.label)}</strong><span class="cost-pills">${Object.entries(action.cost ?? {}).map(([resource, amount]) => `<i class="cost-${resource}">${amount} ${resource}</i>`).join('') || `<i class="cost-hint">${escapeHtml(action.detail || 'Select on map')}</i>`}</span></span>
          </button>`;
        }).join('') : '<div class="empty-actions">Explore the map to find a place to build.</div>'}
      </div>`;
    actionBar.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => {
      state.performAction(button.dataset.action);
      audio.play(button.dataset.action === 'advance' ? 'age' : button.dataset.action === 'attack' ? 'attack' : 'resource');
      showToast(state.status);
    }));
  }

  function renderTree() {
    if (modal.classList.contains('hidden')) return;
    const technologies = getTechnologies(state.tribeId);
    const scroll = modal.querySelector('.tech-viewport')?.scrollLeft ?? 0;
    const positions = new Map();
    const columnWidth = 232;
    const nodeHeight = 65;
    technologies.forEach((tech, index) => {
      const sameAge = technologies.filter((item) => item.age === tech.age);
      const row = sameAge.findIndex((item) => item.id === tech.id);
      positions.set(tech.id, { x: tech.age * columnWidth + 110, y: row * nodeHeight + 106 });
    });
    const lines = technologies.flatMap((tech) => tech.requires.map((required) => {
      const start = positions.get(required);
      const end = positions.get(tech.id);
      return `<path d="M ${start.x + 69} ${start.y + 23} C ${start.x + 112} ${start.y + 23}, ${end.x - 22} ${end.y + 23}, ${end.x} ${end.y + 23}" />`;
    })).join('');
    const techCards = technologies.map((tech) => {
      const status = getTechStatus(tech, state);
      const pos = positions.get(tech.id);
      const stateLabel = status === 'researched' ? 'RESEARCHED' : status === 'available' ? 'READY' : 'LOCKED';
      return `<button class="tech-node tech-${status} ${tech.unique ? 'tech-unique' : ''}" type="button" data-tech="${tech.id}" style="left:${pos.x}px;top:${pos.y}px" ${status !== 'available' ? 'disabled' : ''}>
        <span class="tech-icon">${tech.icon}</span><span class="tech-copy"><strong>${escapeHtml(tech.name)}</strong><small>${escapeHtml(formatCost(tech.cost))}</small></span><span class="tech-state">${stateLabel}</span><span class="tech-description">${escapeHtml(tech.description)}</span>
      </button>`;
    }).join('');
    modal.innerHTML = `<div class="modal-backdrop" data-close-modal></div>
      <section class="tech-dialog" role="dialog" aria-modal="true" aria-labelledby="tech-title">
        <header class="modal-header"><div><span class="eyebrow">${escapeHtml(state.tribe.name)} · TRIBAL KNOWLEDGE</span><h2 id="tech-title">Technology Tree</h2><p>Research shared discoveries and your six gold-highlighted tribal technologies.</p></div><button class="close-modal" type="button" aria-label="Close technology tree" data-close-modal>×</button></header>
        <div class="tech-legend"><span><i class="legend-ready"></i> Available</span><span><i class="legend-researched"></i> Researched</span><span><i class="legend-locked"></i> Locked</span><span><i class="legend-unique"></i> ${escapeHtml(state.tribe.name)} unique</span></div>
        <div class="tech-viewport"><div class="tech-board">
          <svg class="tech-lines" width="1035" height="660" viewBox="0 0 1035 660" aria-hidden="true">${lines}</svg>
          ${ages.map((age, index) => `<div class="age-column" style="left:${index * columnWidth}px"><span class="age-kicker">AGE 0${index + 1}</span><strong>${age}</strong><small>${index === state.ageIndex ? 'CURRENT AGE' : index < state.ageIndex ? 'UNLOCKED' : 'ADVANCE YOUR AGE'}</small></div>`).join('')}
          ${techCards}
        </div></div>
        <footer class="modal-footer"><span><b>${state.researched.size}</b> / ${technologies.length} technologies discovered</span><button class="turn-button compact" type="button" data-advance-age ${canAdvanceAge(state) ? '' : 'disabled'}>Advance to ${ages[Math.min(state.ageIndex + 1, 3)]} ${uiIcon('age')}</button></footer>
      </section>`;
    modal.querySelector('.tech-viewport').scrollLeft = scroll;
    modal.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', closeTechTree));
    modal.querySelectorAll('[data-tech]').forEach((button) => button.addEventListener('click', () => {
      state.research(button.dataset.tech);
      showToast(state.status);
    }));
    modal.querySelector('[data-advance-age]')?.addEventListener('click', () => {
      if (!canAdvanceAge(state)) return showToast('Research two technologies in this age, then gather 40 food and 30 gold.');
      state.performAction('advance');
      showToast(state.status);
    });
  }

  function renderTribePreview(tribe) {
    return `<div class="tribe-colors"><i style="--swatch:${tribe.primary}"></i><i style="--swatch:${tribe.accent}"></i></div>
      <div><strong>${escapeHtml(tribe.name)}</strong><small>${escapeHtml(tribe.uniqueUnit)} · ${escapeHtml(tribe.personality)}</small></div>
      <div class="tribe-tech-preview">${getUniqueTechs(tribe.id).map((tech) => `<span>${escapeHtml(tech.name)}</span>`).join('')}</div>`;
  }

  function renderSetup() {
    const selected = getTribe(document.querySelector('#setup-tribe')?.value ?? state.tribeId);
    const size = Number(document.querySelector('#map-size')?.value ?? state.mapSize);
    const aiCount = Number(document.querySelector('#ai-count')?.value ?? 2);
    const fog = document.querySelector('#fog-mode')?.checked ?? state.fogEnabled;
    setupModal.innerHTML = `<div class="modal-backdrop"></div>
      <section class="setup-dialog" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        <header class="modal-header setup-hero"><div><span class="eyebrow">A NEW REALM AWAITS</span><h2 id="setup-title">Your story starts here</h2><p>Choose a people to lead, then shape a bright new kingdom together.</p></div><span class="setup-sun" aria-hidden="true">✦</span></header>
        <form id="setup-form" class="setup-content">
          <label class="setup-field setup-tribe"><span>Playable tribe</span><select id="setup-tribe">${tribes.map((tribe) => `<option value="${tribe.id}" ${tribe.id === selected.id ? 'selected' : ''}>${tribe.name} · ${tribe.uniqueUnit}</option>`).join('')}</select></label>
          <div class="tribe-preview" id="tribe-preview">${renderTribePreview(selected)}</div>
          <label class="setup-field setup-map"><span>Map size <b id="map-size-label">${size} × ${size}</b></span><input id="map-size" type="range" min="12" max="25" value="${size}"></label>
          <div class="setup-field setup-visibility"><span>Visibility</span><div class="visibility-options">
            <label><input id="fog-mode" type="checkbox" ${fog ? 'checked' : ''}> Fog of War</label>
            <small>Unexplored tiles stay hidden; friendly units and towns reveal nearby land.</small>
          </div></div>
          <label class="setup-field setup-rivals"><span>AI rivals</span><select id="ai-count">${[1, 2, 3].map((count) => `<option value="${count}" ${count === aiCount ? 'selected' : ''}>${count} ${count === 1 ? 'tribe' : 'tribes'}</option>`).join('')}</select><small>Rivals begin in distant map corners.</small></label>
          <button class="turn-button setup-start" type="submit">Begin your campaign <span>↗</span></button>
        </form>
      </section>`;
    const tribeSelect = setupModal.querySelector('#setup-tribe');
    const sizeInput = setupModal.querySelector('#map-size');
    tribeSelect.addEventListener('change', () => {
      setupModal.querySelector('#tribe-preview').innerHTML = renderTribePreview(getTribe(tribeSelect.value));
    });
    sizeInput.addEventListener('input', () => { setupModal.querySelector('#map-size-label').textContent = `${sizeInput.value} × ${sizeInput.value}`; });
    setupModal.querySelector('#setup-form').addEventListener('submit', (event) => {
      event.preventDefault();
      state.startNewGame({
        tribeId: tribeSelect.value,
        mapSize: sizeInput.value,
        fog: setupModal.querySelector('#fog-mode').checked,
        aiCount: setupModal.querySelector('#ai-count').value
      });
      setupModal.classList.add('hidden');
      setupModal.setAttribute('aria-hidden', 'true');
    });
  }

  function renderDiplomacy() {
    if (diplomacyModal.classList.contains('hidden')) return;
    const rivals = state.factions.filter((faction) => faction.ai);
    diplomacyModal.innerHTML = `<div class="modal-backdrop" data-close-diplomacy></div>
      <section class="diplomacy-dialog" role="dialog" aria-modal="true" aria-labelledby="diplomacy-title">
        <header class="modal-header"><div><span class="eyebrow">THE COUNCIL OF NATIONS</span><h2 id="diplomacy-title">Diplomacy</h2><p>Relations last for at least five turns after a treaty is signed.</p></div><button class="close-modal" type="button" aria-label="Close diplomacy" data-close-diplomacy>×</button></header>
        <div class="diplomacy-list">${rivals.map((rival) => {
          const tribe = getTribe(rival.tribeId);
          const relation = state.getRelation('blue', rival.id);
          const power = state.militaryPower(rival.id);
          const atWar = relation.status === 'war';
          const treatyActive = relation.status === 'peace' && state.turn < relation.peaceUntilTurn;
          return `<article class="diplomacy-card"><div class="diplomacy-tribe"><i style="--swatch:${tribe.primary}"></i><div><strong>${escapeHtml(tribe.name)}</strong><small>${escapeHtml(tribe.uniqueUnit)} · opinion ${relation.opinion}</small></div></div>
            <span class="relation relation-${relation.status}">${relation.status}</span>            <span class="military-power">${uiIcon('swords')} ${power}</span>
            <div class="diplomacy-actions">${atWar
              ? `<label class="tribute-field">Gold tribute <input type="number" min="0" max="50" step="5" value="0" data-tribute="${rival.id}"></label><button class="hud-button" data-offer-peace="${rival.id}">Offer Peace</button>`
              : `<button class="hud-button" data-declare-war="${rival.id}" ${treatyActive ? 'disabled title="Peace treaty is active"' : ''}>Declare War</button>`}
            </div></article>`;
        }).join('')}</div>
      </section>`;
    diplomacyModal.querySelectorAll('[data-close-diplomacy]').forEach((button) => button.addEventListener('click', closeDiplomacy));
    diplomacyModal.querySelectorAll('[data-declare-war]').forEach((button) => button.addEventListener('click', () => state.declareWar(button.dataset.declareWar)));
    diplomacyModal.querySelectorAll('[data-offer-peace]').forEach((button) => button.addEventListener('click', () => {
      const team = button.dataset.offerPeace;
      state.offerPeace(team, diplomacyModal.querySelector(`[data-tribute="${team}"]`).value);
    }));
  }

  function renderPeaceOffer() {
    const offer = state.pendingPeaceOffer;
    if (!offer) {
      peaceModal.classList.add('hidden');
      peaceModal.setAttribute('aria-hidden', 'true');
      return;
    }
    const tribe = getTribe(state.getFaction(offer.team).tribeId);
    peaceModal.innerHTML = `<div class="modal-backdrop"></div><section class="peace-dialog" role="dialog" aria-modal="true" aria-labelledby="peace-title">
      <span class="peace-emblem">${uiIcon('peace')}</span><span class="eyebrow">A MESSENGER HAS ARRIVED</span><h2 id="peace-title">${escapeHtml(tribe.name)} proposes peace</h2>
      <p>Their envoys offer <strong>${offer.tribute} gold</strong> for a treaty lasting at least five turns.</p>
      <div class="peace-actions"><button class="hud-button" data-reject-peace>Reject and continue the war</button><button class="turn-button" data-accept-peace>Accept treaty</button></div>
    </section>`;
    peaceModal.classList.remove('hidden');
    peaceModal.setAttribute('aria-hidden', 'false');
    peaceModal.querySelector('[data-accept-peace]').addEventListener('click', () => state.resolvePeaceOffer(true));
    peaceModal.querySelector('[data-reject-peace]').addEventListener('click', () => state.resolvePeaceOffer(false));
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2600);
  }

  function update(event = {}) {
    if (event.type === 'select') drawerRevealed = true;
    renderEconomy();
    turnNumber.textContent = String(state.turn).padStart(2, '0');
    document.querySelector('#turn-label').textContent = String(state.turn).padStart(2, '0');
    ageName.textContent = state.age;
    document.querySelector('.age-track i').style.width = `${((state.ageIndex + 1) / ages.length) * 100}%`;
    const endTurn = document.querySelector('#end-turn');
    const activeUnits = state.units.filter((unit) => unit.team === 'blue');
    endTurn.classList.toggle('turn-ready', activeUnits.length > 0 && activeUnits.every((unit) => unit.moved || unit.attacked));
    renderActionBar();
    if (event.type === 'new-game') world.rebuild();
    renderTree();
    renderDiplomacy();
    renderPeaceOffer();
    world.sync(event);
    if (event.type === 'combat') audio.play('attack');
    else if (event.type === 'diplomacy' || event.type === 'peace-offer') audio.play('diplomacy');
    else if (event.type === 'turn') audio.play('resource');
    else if (event.type === 'change' && /\bmoved\.$/i.test(state.status)) audio.play('move');
    if (state.status) showToast(state.status);
  }

  function openTechTree() {
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    renderTree();
    modal.querySelector('.close-modal')?.focus();
  }

  function closeTechTree() {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    document.querySelector('#tech-button').focus();
  }

  function openDiplomacy() {
    diplomacyModal.classList.remove('hidden');
    diplomacyModal.setAttribute('aria-hidden', 'false');
    renderDiplomacy();
    diplomacyModal.querySelector('.close-modal')?.focus();
  }

  function closeDiplomacy() {
    diplomacyModal.classList.add('hidden');
    diplomacyModal.setAttribute('aria-hidden', 'true');
    document.querySelector('#diplomacy-button').focus();
  }

  function openSetup() {
    setupModal.classList.remove('hidden');
    setupModal.setAttribute('aria-hidden', 'false');
    renderSetup();
  }

  document.querySelector('#tech-button').addEventListener('click', openTechTree);
  document.querySelector('#diplomacy-button').addEventListener('click', openDiplomacy);
  document.querySelector('#new-game-button').addEventListener('click', openSetup);
  document.querySelector('#end-turn').addEventListener('click', () => {
    state.collectTurn();
    showToast(state.status);
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.classList.contains('hidden')) closeTechTree();
    if (event.key === 'Escape' && !diplomacyModal.classList.contains('hidden')) closeDiplomacy();
  });
  const updateOrientation = () => {
    const isMobile = window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    rotateWarning.classList.toggle('visible', isMobile && window.innerHeight > window.innerWidth);
  };
  window.addEventListener('resize', updateOrientation);
  updateOrientation();
  state.subscribe(update);
  renderSetup();
  update();
  return { showToast, closeTechTree };
}
