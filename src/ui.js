import { branches, getTechnologies, getTechStatus, getTechCost } from './techTree.js';
import { terrainName, costs } from './gameState.js';
import { getTribe, tribes } from './tribes.js';
import { createAudio } from './audio.js';

const resourceMeta = [
  ['stars', '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>', 'Stars']
];

const actionIcons = { farm: '♧', lumber: '⚒', mine: '◆', windmill: '✣', sawmill: '⚒', forge: '⚒', port: '⚓', customs: '⚓', temple: '⌂', road: '⇢', villager: '♙', warrior: '⚔', rider: '♞', defender: '▣', archer: '➶', swordsman: '⚔', catapult: '◈', knight: '♞', giant: '♟', raft: '⌁', scoutship: '⚓', bomber: '✈', battleship: '⚓', move: '⇢', attack: '⚔' };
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

export function createUI(state, world) {
  const economy = document.querySelector('#economy');
  const actionBar = document.querySelector('#bottom-hud');
  const toast = document.querySelector('#toast');
  const modal = document.querySelector('#tech-modal');
  const setupModal = document.querySelector('#setup-modal');
  const diplomacyModal = document.querySelector('#diplomacy-modal');
  const peaceModal = document.querySelector('#peace-modal');
  const cityRewardModal = document.querySelector('#city-reward-modal');
  const rotateWarning = document.querySelector('#rotate-warning');
  const audio = createAudio(document.querySelector('#sound-button'));
  let toastTimer;
  let drawerRevealed = false;

  function getIncome() {
    return { stars: state.factionIncome('blue') };
  }

  function renderEconomy() {
    const income = getIncome();
    economy.innerHTML = resourceMeta.map(([key, icon, label]) => `
      <div class="resource resource-${key}" title="${label}: ${state.resources[key]} (+${income[key]} per turn)">
        <span class="resource-icon">${resourceIcon(icon)}</span><span class="resource-value">${state.resources[key]} <small>+${income[key]}</small></span><span class="resource-meta"><span class="resource-name">★</span></span>
      </div>`).join('');
    document.querySelector('#score-value').textContent = String(state.score);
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
        <div><span class="eyebrow">${eyebrow}</span><strong>${escapeHtml(title)}${building?.type === 'town' ? ` · Lvl ${building.level}` : ''}</strong></div>
      </div>
      <div class="action-list">
        ${actions.length ? actions.map((action) => {
          const disabled = action.enabled === false;
          return `<button class="action-button ${action.kind === 'info' ? 'action-info' : ''}" type="button" data-action="${action.id}" title="${escapeHtml(action.detail ?? '')}" ${disabled ? 'disabled' : ''}>
            <span class="action-icon">${actionIcons[action.id] || '✦'}</span><span class="action-copy"><strong>${escapeHtml(action.label)}</strong><span class="cost-pills">${Object.entries(action.cost ?? {}).map(([resource, amount]) => `<i class="cost-${resource}">${amount} ${resource === 'stars' ? '★' : resource}</i>`).join('') || `<i class="cost-hint">${escapeHtml(action.detail || 'Select on map')}</i>`}</span></span>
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
    const technologies = getTechnologies();
    const scroll = modal.querySelector('.tech-viewport')?.scrollLeft ?? 0;
    const positions = new Map();
    const columnWidth = 218;
    branches.forEach((branch, index) => {
      branch.technologies.forEach((tech) => {
        positions.set(tech.id, { x: index * columnWidth + 12, y: (tech.tier - 1) * 90 + 86 });
      });
    });
    const lines = technologies.flatMap((tech) => tech.requires.map((required) => {
      const start = positions.get(required);
      const end = positions.get(tech.id);
      return `<path d="M ${start.x + 95} ${start.y + 54} C ${start.x + 95} ${start.y + 73}, ${end.x + 95} ${end.y - 18}, ${end.x + 95} ${end.y}" />`;
    })).join('');
    const techCards = technologies.map((tech) => {
      const status = getTechStatus(tech, state);
      const pos = positions.get(tech.id);
      const stateLabel = status === 'researched' ? 'RESEARCHED' : status === 'available' ? 'READY' : 'LOCKED';
      return `<button class="tech-node tech-${status}" type="button" data-tech="${tech.id}" style="left:${pos.x}px;top:${pos.y}px" ${status !== 'available' ? 'disabled' : ''}>
        <span class="tech-icon">${tech.icon}</span><span class="tech-copy"><strong>${escapeHtml(tech.name)}</strong><small>${getTechCost(tech, state)} ★</small></span><span class="tech-state">${stateLabel}</span><span class="tech-description">${escapeHtml(tech.description)}</span>
      </button>`;
    }).join('');
    modal.innerHTML = `<div class="modal-backdrop" data-close-modal></div>
      <section class="tech-dialog" role="dialog" aria-modal="true" aria-labelledby="tech-title">
        <header class="modal-header"><div><span class="eyebrow">${escapeHtml(state.tribe.name)} · ${escapeHtml(state.tribe.passive)}</span><h2 id="tech-title">Technology Tree</h2><p>Five branches, three tiers each. Research costs scale with your city count.</p></div><button class="close-modal" type="button" aria-label="Close technology tree" data-close-modal>×</button></header>
        <div class="tech-legend"><span><i class="legend-ready"></i> Available</span><span><i class="legend-researched"></i> Researched</span><span><i class="legend-locked"></i> Locked</span><span>Base cost + cities × tier</span></div>
        <div class="tech-viewport"><div class="tech-board">
          <svg class="tech-lines" width="1120" height="360" viewBox="0 0 1120 360" aria-hidden="true">${lines}</svg>
          ${branches.map((branch, index) => `<div class="age-column branch-column" style="left:${index * columnWidth}px"><span class="age-kicker">${branch.icon} BRANCH</span><strong>${escapeHtml(branch.name)}</strong><small>TIER 1 → 3</small></div>`).join('')}
          ${techCards}
        </div></div>
        <footer class="modal-footer"><span><b>${state.researched.size}</b> / ${technologies.length} technologies researched · ${state.cityCount()} cities</span><span><b>${state.resources.stars} ★</b> available</span></footer>
      </section>`;
    modal.querySelector('.tech-viewport').scrollLeft = scroll;
    modal.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', closeTechTree));
    modal.querySelectorAll('[data-tech]').forEach((button) => button.addEventListener('click', () => {
      state.research(button.dataset.tech);
      showToast(state.status);
    }));
  }

  function renderTribePreview(tribe) {
    return `<div class="tribe-colors"><i style="--swatch:${tribe.primary}"></i><i style="--swatch:${tribe.accent}"></i></div>
      <div><strong>${escapeHtml(tribe.name)}</strong><small>${escapeHtml(tribe.uniqueUnit)} · ${escapeHtml(tribe.personality)}</small></div>
      <div class="tribe-tech-preview"><span>${escapeHtml(tribe.passive)} · ${escapeHtml(Object.entries(tribe.bonus).map(([key, value]) => `${key} +${value}`).join(', '))}</span></div>`;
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
    const rivals = state.factions.filter((faction) => faction.ai && state.getRelation('blue', faction.id).met);
    diplomacyModal.innerHTML = `<div class="modal-backdrop" data-close-diplomacy></div>
      <section class="diplomacy-dialog" role="dialog" aria-modal="true" aria-labelledby="diplomacy-title">
        <header class="modal-header"><div><span class="eyebrow">THE COUNCIL OF NATIONS</span><h2 id="diplomacy-title">Diplomacy</h2><p>Meet rivals to negotiate peace and establish embassies.</p></div><button class="close-modal" type="button" aria-label="Close diplomacy" data-close-diplomacy>×</button></header>
        <div class="diplomacy-list">${rivals.length ? rivals.map((rival) => {
          const tribe = getTribe(rival.tribeId);
          const relation = state.getRelation('blue', rival.id);
          const power = state.militaryPower(rival.id);
          const atWar = relation.status === 'war';
          const treatyActive = relation.status === 'peace' && state.turn < relation.peaceUntilTurn;
          const attitude = atWar || relation.opinion <= -10 ? 'Hostile'
            : relation.embassy || relation.opinion >= 10 ? 'Friendly' : 'Neutral';
          return `<article class="diplomacy-card"><div class="diplomacy-tribe"><i style="--swatch:${tribe.primary}"></i><div><strong>${escapeHtml(tribe.name)}</strong><small>${escapeHtml(tribe.uniqueUnit)} · opinion ${relation.opinion}</small></div></div>
            <span class="relation relation-${attitude.toLowerCase()}">${attitude}</span><span class="military-power">${uiIcon('swords')} ${power}</span>
            <div class="diplomacy-actions">${!atWar
              ? `<button class="hud-button" data-declare-war="${rival.id}">${treatyActive ? 'Break Treaty' : 'Declare War'}</button>` : ''}
              ${!atWar && !relation.embassy && !treatyActive
                ? `<button class="hud-button" data-embassy="${rival.id}">Embassy · 5 ★</button>` : ''}
              ${!atWar && relation.embassy ? `<small>Embassy · +${1 + (state.tribe.bonus.embassyIncome ?? 0)} ★/turn</small>` : ''}
              ${!atWar && !treatyActive
                ? `<label class="tribute-field">Offer <input type="number" min="0" max="50" step="1" value="0" data-tribute="${rival.id}"> ★</label><button class="hud-button" data-offer-peace="${rival.id}">Offer Peace</button>` : ''}
              ${atWar ? `<label class="tribute-field">Star tribute <input type="number" min="0" max="50" step="5" value="0" data-tribute="${rival.id}"></label><button class="hud-button" data-offer-peace="${rival.id}">Offer Peace</button>` : ''}
            </div></article>`;
        }).join('') : '<p class="empty-actions">No rival has been encountered yet. Explore to reveal nearby tribes.</p>'}</div>
      </section>`;
    diplomacyModal.querySelectorAll('[data-close-diplomacy]').forEach((button) => button.addEventListener('click', closeDiplomacy));
    diplomacyModal.querySelectorAll('[data-declare-war]').forEach((button) => button.addEventListener('click', () => state.declareWar(button.dataset.declareWar)));
    diplomacyModal.querySelectorAll('[data-embassy]').forEach((button) => button.addEventListener('click', () => state.establishEmbassy(button.dataset.embassy)));
    diplomacyModal.querySelectorAll('[data-offer-peace]').forEach((button) => button.addEventListener('click', () => {
      const team = button.dataset.offerPeace;
      state.offerPeace(team, diplomacyModal.querySelector(`[data-tribute="${team}"]`).value);
    }));
  }

  function renderCityReward() {
    const reward = state.pendingCityReward;
    if (!reward) {
      cityRewardModal.classList.add('hidden');
      cityRewardModal.setAttribute('aria-hidden', 'true');
      return;
    }
    const choices = reward.level >= 5
      ? [['giant', 'Train a Giant', 'A 40 HP super-unit joins your army.'], ['stars', '+5 Stars', 'Add five Stars to your treasury.']]
      : reward.level % 3 === 1
        ? [['stars', '+5 Stars', 'Add five Stars to your treasury.'], ['explorer', 'Explorer', 'Reveal new land with a scout unit.']]
        : reward.level % 3 === 2
          ? [['wall', 'City Wall', 'Give this city a defensive wall.'], ['resources', '+3 Stars', 'Receive a small resource bonus.']]
          : [['border', 'Border Growth', 'Reveal the land around this city.'], ['population', 'Population', 'Increase your population capacity.']];
    cityRewardModal.innerHTML = `<div class="modal-backdrop"></div><section class="peace-dialog reward-dialog" role="dialog" aria-modal="true" aria-labelledby="reward-title">
      <span class="eyebrow">CITY LEVEL ${reward.level}</span><h2 id="reward-title">Choose a City Reward</h2>
      <div class="peace-actions">${choices.map(([id, title, detail]) => `<button class="hud-button reward-choice" type="button" data-city-reward="${id}"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(detail)}</small></button>`).join('')}</div>
    </section>`;
    cityRewardModal.classList.remove('hidden');
    cityRewardModal.setAttribute('aria-hidden', 'false');
    cityRewardModal.querySelectorAll('[data-city-reward]').forEach((button) => button.addEventListener('click', () => {
      state.resolveCityReward(button.dataset.cityReward);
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
      <p>Their envoys offer <strong>${offer.tribute} Stars</strong> for a treaty lasting at least five turns.</p>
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
    document.querySelector('#turn-label').textContent = String(state.turn).padStart(2, '0');
    const endTurn = document.querySelector('#end-turn');
    const activeUnits = state.units.filter((unit) => unit.team === 'blue');
    endTurn.classList.toggle('turn-ready', activeUnits.length > 0 && activeUnits.every((unit) => unit.moved || unit.attacked));
    renderActionBar();
    if (event.type === 'new-game') world.rebuild();
    renderTree();
    renderDiplomacy();
    renderPeaceOffer();
    renderCityReward();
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
