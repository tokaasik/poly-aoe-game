import * as THREE from 'three';
import { terrainName } from './gameState.js';
import { getTribe } from './tribes.js';
import { AssetManager } from './assets/AssetManager.js';

function clearGroup(group) {
  while (group.children.length) group.remove(group.children[group.children.length - 1]);
}

export class GameWorld {
  constructor(container, state, assets) {
    this.container = container;
    this.state = state;
    this.assets = assets;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#60a5fa');
    this.scene.fog = new THREE.Fog('#bfdbfe', 24, 56);
    this.center = (state.mapSize - 1) / 2;
    const initialFrustum = state.mapSize * 0.8;
    this.camera = new THREE.OrthographicCamera(-initialFrustum, initialFrustum, initialFrustum / 2, -initialFrustum / 2, 0.1, 100);
    this.target = new THREE.Vector3(0, 0, 0);
    const elevation = Math.tan(THREE.MathUtils.degToRad(35.264));
    this.cameraOffset = new THREE.Vector3(1, elevation, 1).normalize().multiplyScalar(state.mapSize * 1.44);
    this.camera.position.copy(this.target).add(this.cameraOffset);
    this.camera.lookAt(this.target);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.domElement.setAttribute('aria-label', 'Isometric strategy game map');
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.sceneObjects = new Map();
    this.unitPositions = new Map();
    this.mapGroup = new THREE.Group();
    this.scene.add(this.mapGroup);
    this.highlightGroup = new THREE.Group();
    this.scene.add(this.highlightGroup);
    this.damageContainer = document.createElement('div');
    this.damageContainer.className = 'damage-layer';
    container.appendChild(this.damageContainer);
    this.worldBadgeLayer = document.createElement('div');
    this.worldBadgeLayer.className = 'world-badge-layer';
    container.appendChild(this.worldBadgeLayer);
    this.worldBadges = new Map();
    this.buildLighting();
    this.buildGround();
    this.sync();
    this.resize();
    this.animate = this.animate.bind(this);
    this.frame = requestAnimationFrame(this.animate);
  }

  buildLighting() {
    this.scene.add(new THREE.HemisphereLight('#93c5fd', '#4ade80', 1.8));
    const sun = new THREE.DirectionalLight('#fffbeb', 2.2);
    sun.position.set(-8, 18, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0002;
    this.scene.add(sun);
  }

  cloneAsset(path, color) {
    return this.assets.clone(path, color);
  }

  buildGround() {
    for (const tile of this.state.grid.flat()) {
      const group = new THREE.Group();
      group.position.set(tile.x - this.center, 0, tile.z - this.center);
      group.userData.tile = { x: tile.x, z: tile.z };
      this.addTerrain(group, tile);
      this.mapGroup.add(group);
      this.sceneObjects.set(`${tile.x},${tile.z}`, group);
    }
  }

  addTerrain(group, tile) {
    group.userData.terrainType = tile.type;
    const base = this.cloneAsset('props/platform_grass');
    tintModel(base, '#15803d');
    base.scale.multiplyScalar(1.04);
    group.add(base);
    const water = ['water', 'fish'].includes(tile.type);
    const beach = !water && this.state.neighbors(tile.x, tile.z).some((neighbor) => ['water', 'fish'].includes(neighbor.type));
    const ground = beach ? this.cloneAsset('props/platform_beach') : this.cloneAsset(`tiles/${water ? 'water' : 'grass'}`);
    tintModel(ground, water ? '#06b6d4' : beach ? '#fde047' : tile.type === 'forest' ? '#22c55e' : '#4ade80');
    ground.position.y = 0.08;
    ground.scale.multiplyScalar(0.9);
    group.add(ground);
    if (tile.type === 'forest') {
      const treeCount = 2 + Math.floor(tileRandom(tile, 0) * 2);
      const positions = [[-0.22, -0.14], [0.22, -0.14], [0, 0.24]];
      for (let index = 0; index < treeCount; index += 1) {
        const path = (index + Math.floor(tileRandom(tile, 1) * 2)) % 2 === 0
          ? 'props/tree_oak'
          : 'props/tree_pineTallA';
        const tree = this.cloneAsset(path);
        tree.position.set(...positions[index]);
        tree.rotation.y = tileRandom(tile, index + 2) * Math.PI * 2;
        tree.scale.multiplyScalar(0.85 + tileRandom(tile, index + 5) * 0.3);
        group.add(tree);
      }
    } else if (tile.type === 'fruit') {
      group.add(this.cloneAsset('props/orchard'));
    } else if (tile.type === 'game') {
      const stump = this.cloneAsset('props/stump_old');
      stump.position.set(-0.16, 0, -0.12);
      group.add(stump);
      const log = this.cloneAsset('props/log');
      log.position.set(0.18, 0, 0.16);
      log.rotation.y = tileRandom(tile, 8) * Math.PI * 2;
      group.add(log);
    } else if (tile.type === 'crops') {
      group.add(this.cloneAsset('props/crops_wheatStageA'));
    } else if (tile.type === 'ore') {
      const rock = this.cloneAsset('props/rock_smallA');
      rock.rotation.y = tileRandom(tile, 9) * Math.PI * 2;
      group.add(rock);
    } else if (tile.type === 'mountain') {
      for (const [index, path] of ['props/rock_largeA', 'props/stone_tallA', 'props/rock_tallA'].entries()) {
        const peak = this.cloneAsset(path);
        peak.position.set((index - 1) * 0.2, 0, index % 2 ? -0.08 : 0.1);
        peak.rotation.y = tileRandom(tile, index + 9) * Math.PI * 2;
        peak.scale.multiplyScalar(index === 0 ? 0.92 : 0.66);
        group.add(peak);
      }
    }
    group.children.forEach((child) => { child.userData.terrainLayer = true; });
  }

  rebuild() {
    this.scene.remove(this.mapGroup);
    clearGroup(this.mapGroup);
    this.mapGroup = new THREE.Group();
    this.center = (this.state.mapSize - 1) / 2;
    this.scene.add(this.mapGroup);
    this.sceneObjects.clear();
    this.unitPositions.clear();
    this.worldBadges.clear();
    this.target.set(0, 0, 0);
    const elevation = Math.tan(THREE.MathUtils.degToRad(35.264));
    this.cameraOffset.set(1, elevation, 1).normalize().multiplyScalar(this.state.mapSize * 1.44);
    this.camera.position.copy(this.target).add(this.cameraOffset);
    this.camera.lookAt(this.target);
    this.camera.zoom = 1;
    this.buildGround();
    this.resize();
    this.sync();
  }

  updateFog() {
    for (const child of [...this.mapGroup.children]) {
      if (child.userData.fogGroup) {
        this.mapGroup.remove(child);
        clearGroup(child);
      }
    }
    if (!this.state.fogEnabled) return;
    for (const tile of this.state.grid.flat()) {
      if (this.state.isVisible(tile.x, tile.z)) continue;
      const fog = new THREE.Group();
      fog.userData.fogGroup = true;
      const cloudBase = tile.type === 'mountain' || tile.type === 'ore' ? 1.38 : 0.82;
      fog.position.set(tile.x - this.center, cloudBase, tile.z - this.center);
      for (let index = 0; index < 3; index += 1) {
        const cloud = this.cloneAsset('props/fog');
        cloud.position.set((index - 1) * 0.16, index % 2 ? 0.04 : 0, index === 1 ? 0.08 : -0.06);
        cloud.scale.multiplyScalar(0.62 + tileRandom(tile, index + 22) * 0.16);
        fog.add(cloud);
      }
      fog.traverse((part) => { part.userData.tile = { x: tile.x, z: tile.z }; });
      this.mapGroup.add(fog);
    }
  }

  makeBuilding(type, team = 'blue') {
    const tribe = getTribe(this.state.getFaction(team)?.tribeId ?? this.state.tribeId);
    if (type === 'road') {
      const road = this.cloneAsset('props/ground_pathTile');
      road.userData.dynamicBuilding = true;
      return road;
    }
    const modelType = ({ sawmill: 'lumber', forge: 'mine', customs: 'town', port: 'town', temple: 'town', road: 'farm', windmill: 'farm' })[type] ?? type;
    const building = this.cloneAsset(`buildings/${modelType}`, tribe.primary);
    building.userData.dynamicBuilding = true;
    building.visible = true;
    return building;
  }

  makeUnit(unit) {
    const tribe = getTribe(unit.tribeId);
    const assetId = ({
      explorer: 'villager',
      rider: 'knight', defender: 'warrior', swordsman: 'warrior', catapult: 'trebuchet', giant: 'warrior',
      raft: 'war-canoe', scoutship: 'war-canoe', bomber: 'war-canoe', battleship: 'war-canoe'
    })[unit.type] ?? unit.type.toLowerCase().replaceAll(' ', '-');
    const model = this.cloneAsset(`units/${assetId}`, tribe.primary);
    model.userData.unit = unit.id;
    return model;
  }

  sync(event = {}) {
    for (const [key, group] of this.sceneObjects) {
      const [x, z] = key.split(',').map(Number);
      const tile = this.state.getTile(x, z);
      if (group.userData.terrainType !== tile.type) {
        for (const child of [...group.children]) {
          if (child.userData.terrainLayer) {
            group.remove(child);
            clearGroup(child);
          }
        }
        this.addTerrain(group, tile);
      }
      for (const child of [...group.children]) {
        if (child.userData.dynamicBuilding) {
          group.remove(child);
          clearGroup(child);
        }
      }
      if (tile.building) {
        const building = this.makeBuilding(tile.building.type, tile.building.team);
        building.position.y = tile.type === 'mountain' || tile.type === 'ore' ? 0.35 : 0;
        building.visible = this.state.isVisible(x, z) || tile.building.team === 'blue';
        group.add(building);
      }
    }
    for (const child of [...this.mapGroup.children]) {
      if (child.userData.dynamicUnit) {
        this.unitPositions.set(child.userData.unit, child.position.clone());
        this.mapGroup.remove(child);
        clearGroup(child);
      }
    }
    for (const unit of this.state.units) {
      if (unit.team !== 'blue' && !this.state.isVisible(unit.x, unit.z)) continue;
      const tile = this.state.getTile(unit.x, unit.z);
      const model = this.makeUnit(unit);
      const targetPosition = new THREE.Vector3(unit.x - this.center, (tile?.height ?? 0) + 0.08, unit.z - this.center);
      model.position.copy(this.unitPositions.get(unit.id) ?? targetPosition);
      model.userData.moveTarget = targetPosition;
      if (event.type === 'combat' && this.state.selected.x === unit.x && this.state.selected.z === unit.z) {
        const target = this.state.damageEvents[0];
        if (target) {
          model.userData.lungeDirection = new THREE.Vector3(target.x - unit.x, 0, target.z - unit.z).normalize();
          model.userData.lungeAt = performance.now();
        }
      }
      model.userData.dynamicUnit = true;
      model.traverse((part) => { if (part.isMesh) part.userData.tile = { x: unit.x, z: unit.z }; });
      this.mapGroup.add(model);
    }
    this.updateFog();
    this.renderWorldBadges();
    this.drawHighlights();
    this.drawDamage();
  }

  renderWorldBadges() {
    this.worldBadges.clear();
    this.worldBadgeLayer.replaceChildren();
    for (const tile of this.state.grid.flat()) {
      if (tile.building?.type !== 'town' || (!this.state.isVisible(tile.x, tile.z) && tile.building.team !== 'blue')) continue;
      const faction = this.state.getFaction(tile.building.team);
      const tribe = getTribe(faction?.tribeId ?? this.state.tribeId);
      const badge = document.createElement('div');
      badge.className = 'world-badge city-badge';
      badge.innerHTML = '<strong class="badge-name"></strong><span class="badge-level"></span><span class="badge-population"></span>';
      badge.querySelector('.badge-name').textContent = `${tribe.name} City`;
      badge.querySelector('.badge-level').textContent = `Lvl ${tile.building.level}`;
      const population = badge.querySelector('.badge-population');
      const pipCount = tile.building.level + 1;
      population.setAttribute('aria-label', `City population ${tile.building.pips} of ${pipCount}`);
      for (let segment = 0; segment < pipCount; segment += 1) {
        const bar = document.createElement('i');
        bar.className = segment < tile.building.pips ? 'filled' : '';
        population.appendChild(bar);
      }
      this.worldBadgeLayer.appendChild(badge);
      this.worldBadges.set(`city:${tile.x},${tile.z}`, {
        element: badge,
        position: new THREE.Vector3(tile.x - this.center, tile.height + 1.55, tile.z - this.center)
      });
    }
    for (const model of this.mapGroup.children) {
      if (!model.userData.dynamicUnit) continue;
      const unit = this.state.units.find((candidate) => candidate.id === model.userData.unit);
      if (!unit) continue;
      const selected = this.state.getUnitAt(this.state.selected.x, this.state.selected.z);
      const attackable = selected?.team === 'blue'
        && this.state.validAttacks().some((position) => position.x === unit.x && position.z === unit.z);
      const badge = document.createElement('div');
      const spent = unit.moved || unit.attacked;
      badge.className = `world-badge unit-badge ${spent ? 'unit-spent' : 'unit-ready'}`;
      badge.innerHTML = '<span class="unit-hp"></span><span class="unit-status"></span><span class="unit-preview"></span>';
      badge.querySelector('.unit-hp').textContent = `${unit.hp}/${unit.maxHp}`;
      badge.querySelector('.unit-status').textContent = unit.penaltyTurns ? 'Treaty penalty' : spent ? 'Spent' : 'Ready';
      if (attackable) {
        const preview = this.state.damagePreview(selected, unit);
        badge.querySelector('.unit-preview').textContent = `−${preview.dealt} · −${preview.retaliation}`;
        badge.title = `Damage preview: deal ${preview.dealt}, receive ${preview.retaliation}`;
      } else {
        badge.querySelector('.unit-preview').remove();
        badge.title = `${unit.hp} of ${unit.maxHp} HP`;
      }
      this.worldBadgeLayer.appendChild(badge);
      this.worldBadges.set(`unit:${unit.id}`, {
        element: badge,
        object: model,
        offset: new THREE.Vector3(0, 1.12, 0)
      });
    }
    this.updateWorldBadges();
  }

  updateWorldBadges() {
    this.camera.updateMatrixWorld();
    const rect = this.renderer.domElement.getBoundingClientRect();
    const scale = THREE.MathUtils.clamp(this.camera.zoom * 0.88, 0.72, 1.18);
    for (const { element, position, object, offset } of this.worldBadges.values()) {
      const anchor = position ?? object.position.clone().add(offset);
      const projected = anchor.project(this.camera);
      const visible = projected.z >= -1 && projected.z <= 1
        && projected.x >= -1.1 && projected.x <= 1.1
        && projected.y >= -1.1 && projected.y <= 1.1;
      element.hidden = !visible;
      if (!visible) continue;
      element.style.left = `${(projected.x + 1) * rect.width / 2}px`;
      element.style.top = `${(1 - projected.y) * rect.height / 2}px`;
      element.style.setProperty('--badge-scale', scale);
    }
  }

  drawHighlights() {
    clearGroup(this.highlightGroup);
    const { x, z } = this.state.selected;
    const selectedTile = this.state.getTile(x, z);
    if (selectedTile) {
      const frame = this.cloneAsset('effects/selection', '#ffe59a');
      tintModel(frame, '#fef08a');
      frame.position.set(x - this.center, selectedTile.type === 'mountain' ? 0.88 : 0.31, z - this.center);
      this.highlightGroup.add(frame);
    }
    const addHighlight = (pos, kind) => {
      const tile = this.state.getTile(pos.x, pos.z);
      if (!tile || !this.state.isVisible(pos.x, pos.z)) return;
      const highlight = this.cloneAsset(`effects/${kind}`);
      tintModel(highlight, kind === 'move' ? '#22d3ee' : '#ef4444');
      highlight.position.set(pos.x - this.center, tile.type === 'mountain' ? 0.88 : 0.31, pos.z - this.center);
      this.highlightGroup.add(highlight);
    };
    this.state.validMoves().forEach((pos) => addHighlight(pos, 'move'));
    this.state.validAttacks().forEach((pos) => addHighlight(pos, 'attack'));
  }

  drawDamage() {
    this.state.damageEvents.forEach((event) => {
      if (this.damageContainer.querySelector(`[data-damage="${event.id}"]`)) return;
      const node = document.createElement('span');
      node.dataset.damage = String(event.id);
      node.className = 'damage-number';
      node.textContent = `−${event.amount}`;
      const sparks = document.createElement('span');
      sparks.className = 'damage-sparks';
      for (let index = 0; index < 8; index += 1) {
        const spark = document.createElement('i');
        spark.style.setProperty('--spark-angle', `${index * 45}deg`);
        sparks.appendChild(spark);
      }
      node.appendChild(sparks);
      this.damageContainer.appendChild(node);
      const worldPos = new THREE.Vector3(event.x - this.center, (this.state.getTile(event.x, event.z)?.height ?? 0) + 1.25, event.z - this.center).project(this.camera);
      const rect = this.renderer.domElement.getBoundingClientRect();
      node.style.left = `${((worldPos.x + 1) / 2) * rect.width}px`;
      node.style.top = `${((1 - worldPos.y) / 2) * rect.height}px`;
      window.setTimeout(() => node.remove(), 1100);
    });
    this.state.damageEvents.length = 0;
  }

  pick(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const intersections = this.raycaster.intersectObjects(this.scene.children, true);
    for (const hit of intersections) {
      let object = hit.object;
      while (object && !object.userData.tile) object = object.parent;
      if (object?.userData.tile) return object.userData.tile;
    }
    return null;
  }

  pan(dx, dy) {
    const scale = this.camera.top * 2 / this.renderer.domElement.clientHeight;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1);
    right.y = 0;
    up.y = 0;
    right.normalize();
    up.normalize();
    this.target.addScaledVector(right, -dx * scale);
    this.target.addScaledVector(up, dy * scale);
    this.camera.position.copy(this.target).add(this.cameraOffset);
    this.camera.lookAt(this.target);
  }

  zoom(factor) {
    this.camera.zoom = THREE.MathUtils.clamp(this.camera.zoom * factor, 0.72, 2.25);
    this.camera.updateProjectionMatrix();
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const frustumHeight = this.state.mapSize * 0.8;
    this.camera.left = (-frustumHeight * aspect) / 2;
    this.camera.right = (frustumHeight * aspect) / 2;
    this.camera.top = frustumHeight / 2;
    this.camera.bottom = -frustumHeight / 2;
    this.camera.updateProjectionMatrix();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    if (this.renderer.getPixelRatio() !== pixelRatio) this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
  }

  animate() {
    this.frame = requestAnimationFrame(this.animate);
    const now = performance.now();
    for (const unit of this.mapGroup.children) {
      if (!unit.userData.dynamicUnit || !unit.userData.moveTarget) continue;
      unit.position.lerp(unit.userData.moveTarget, 0.14);
      if (unit.userData.lungeDirection) {
        const progress = (now - unit.userData.lungeAt) / 280;
        if (progress < 1) unit.position.addScaledVector(unit.userData.lungeDirection, Math.sin(Math.PI * progress) * 0.22);
        else unit.userData.lungeDirection = null;
      }
      this.unitPositions.set(unit.userData.unit, unit.position.clone());
    }
    this.updateWorldBadges();
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.scene.remove(this.mapGroup);
    this.scene.remove(this.highlightGroup);
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.damageContainer.remove();
    this.worldBadgeLayer.remove();
  }
}

export { terrainName };

function tileRandom(tile, seed) {
  const value = Math.sin((tile.x + 1) * 127.1 + (tile.z + 1) * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function tintModel(model, color) {
  const tint = new THREE.Color(color);
  model.traverse((part) => {
    if (!part.isMesh) return;
    const materials = Array.isArray(part.material) ? part.material : [part.material];
    materials.forEach((material) => {
      if (material.color) material.color.copy(tint);
    });
  });
}
