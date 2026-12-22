import { ages, technologies, getTechStatus, canAdvanceAge } from './techTree.js';
import { terrainName, costs } from './gameState.js';

const resourceMeta = [
  ['food', '✦', 'Food'],
  ['wood', '♧', 'Wood'],
  ['gold', '◆', 'Gold'],
  ['stone', '⬡', 'Stone']
];

const actionIcons = { farm: '♧', lumber: '⚒', mine: '◆', watchtower: '♜', villager: '♙', warrior: '⚔', archer: '➶', crossbowman: '⌁', knight: '♞', trebuchet: '◈', advance: '↗', move: '⇢', attack: '⚔' };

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
  const toast = document.querySelector('#toast');
  const modal = document.querySelector('#tech-modal');
  const rotateWarning = document.querySelector('#rotate-warning');
  let toastTimer;

  function renderEconomy() {
    economy.innerHTML = resourceMeta.map(([key, icon, label]) => `
      <div class="resource resource-${key}" title="${label}">
        <span class="resource-icon">${icon}</span><span class="resource-value">${state.resources[key]}</span><span class="resource-name">${label}</span>
      </div>`).join('') + `<div class="population"><span class="population-icon">♟</span><span>${state.population.current}<i>/</i>${state.population.max}</span><small>POP</small></div>`;
  }

  function renderActionBar() {
    const tile = state.getSelectedTile();
    if (!tile) return;
    const unit = state.getUnitAt(tile.x, tile.z);
    const building = tile.building;
    const title = building?.type === 'town' ? 'Town Center' : building ? `${state.label(building.type)}` : unit ? state.label(unit.type) : terrainName[tile.type];
    const eyebrow = unit ? `${unit.team === 'blue' ? 'YOUR UNIT' : 'ENEMY UNIT'} · ${unit.hp}/${unit.maxHp} HP` : building?.type === 'town' ? 'YOUR SETTLEMENT' : `${terrainName[tile.type].toUpperCase()} · ${tile.x + 1}, ${tile.z + 1}`;
    const actions = state.actionOptions();
    actionBar.innerHTML = `
      <div class="selection-summary">
        <span class="selection-emblem">${building?.type === 'town' ? '⌂' : unit ? actionIcons[unit.type] || '♟' : '◇'}</span>
        <div><span class="eyebrow">${eyebrow}</span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(state.status)}</small></div>
      </div>
      <div class="action-list">
        ${actions.length ? actions.map((action) => {
          const disabled = action.enabled === false;
          return `<button class="action-button ${action.kind === 'info' ? 'action-info' : ''}" type="button" data-action="${action.id}" ${disabled ? 'disabled' : ''}>
            <span class="action-icon">${actionIcons[action.id] || '✦'}</span><span class="action-copy"><strong>${escapeHtml(action.label)}</strong><small>${escapeHtml(action.detail || formatCost(action.cost))}</small></span>${action.kind === 'info' ? '' : '<span class="action-arrow">›</span>'}
          </button>`;
        }).join('') : '<div class="empty-actions">Explore the map to find a place to build.</div>'}
      </div>`;
    actionBar.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => {
      state.performAction(button.dataset.action);
      showToast(state.status);
    }));
  }

  function renderTree() {
    if (modal.classList.contains('hidden')) return;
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
      return `<button class="tech-node tech-${status}" type="button" data-tech="${tech.id}" style="left:${pos.x}px;top:${pos.y}px" ${status !== 'available' ? 'disabled' : ''}>
        <span class="tech-icon">${tech.icon}</span><span class="tech-copy"><strong>${escapeHtml(tech.name)}</strong><small>${escapeHtml(formatCost(tech.cost))}</small></span><span class="tech-state">${stateLabel}</span><span class="tech-description">${escapeHtml(tech.description)}</span>
      </button>`;
    }).join('');
    modal.innerHTML = `<div class="modal-backdrop" data-close-modal></div>
      <section class="tech-dialog" role="dialog" aria-modal="true" aria-labelledby="tech-title">
        <header class="modal-header"><div><span class="eyebrow">THE PATH TO GREATNESS</span><h2 id="tech-title">Technology Tree</h2><p>Choose your kingdom’s next discovery. Follow the lines to unlock advanced knowledge.</p></div><button class="close-modal" type="button" aria-label="Close technology tree" data-close-modal>×</button></header>
        <div class="tech-legend"><span><i class="legend-ready"></i> Available</span><span><i class="legend-researched"></i> Researched</span><span><i class="legend-locked"></i> Locked</span></div>
        <div class="tech-viewport"><div class="tech-board">
          <svg class="tech-lines" width="1035" height="500" viewBox="0 0 1035 500" aria-hidden="true">${lines}</svg>
          ${ages.map((age, index) => `<div class="age-column" style="left:${index * columnWidth}px"><span class="age-kicker">AGE 0${index + 1}</span><strong>${age}</strong><small>${index === state.ageIndex ? 'CURRENT AGE' : index < state.ageIndex ? 'UNLOCKED' : 'ADVANCE YOUR AGE'}</small></div>`).join('')}
          ${techCards}
        </div></div>
        <footer class="modal-footer"><span><b>${state.researched.size}</b> / ${technologies.length} technologies discovered</span><button class="turn-button compact" type="button" data-advance-age ${canAdvanceAge(state) ? '' : 'disabled'}>Advance to ${ages[Math.min(state.ageIndex + 1, 3)]} <span>↗</span></button></footer>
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

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2600);
  }

  function update() {
    renderEconomy();
    turnNumber.textContent = String(state.turn).padStart(2, '0');
    ageName.textContent = state.age;
    document.querySelector('.age-track i').style.width = `${((state.ageIndex + 1) / ages.length) * 100}%`;
    renderActionBar();
    renderTree();
    world.sync();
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

  document.querySelector('#tech-button').addEventListener('click', openTechTree);
  document.querySelector('#end-turn').addEventListener('click', () => {
    state.collectTurn();
    showToast(state.status);
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.classList.contains('hidden')) closeTechTree();
  });
  const updateOrientation = () => {
    const isMobile = window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    rotateWarning.classList.toggle('visible', isMobile && window.innerHeight > window.innerWidth);
  };
  window.addEventListener('resize', updateOrientation);
  updateOrientation();
  state.subscribe(update);
  update();
  return { showToast, closeTechTree };
}
