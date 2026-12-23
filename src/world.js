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
    this.scene.add(new THREE.HemisphereLight(0xe8f7ff, 0x8eb45b, 2.4));
    const sun = new THREE.DirectionalLight(0xffedc2, 3.2);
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
    const terrainColors = {
      water: '#22d3ee',
      grass: '#4ade80',
      forest: '#43c76b',
      berry: '#86c65b'
    };
    for (const tile of this.state.grid.flat()) {
      const group = new THREE.Group();
      group.position.set(tile.x - this.center, 0, tile.z - this.center);
      group.userData.tile = { x: tile.x, z: tile.z };
      const ground = this.cloneAsset(`tiles/${tile.type === 'mountain' ? 'grass' : tile.type}`);
      const terrainColor = terrainColors[tile.type];
      if (terrainColor) {
        ground.traverse((part) => {
          if (!part.isMesh) return;
          const materials = Array.isArray(part.material) ? part.material : [part.material];
          materials.forEach((material) => material.color.set(terrainColor));
        });
      }
      group.add(ground);
      if (tile.type === 'forest') {
        for (const [index, path] of ['props/tree_oak', 'props/tree_pineTallA'].entries()) {
          const tree = this.cloneAsset(path);
          tree.position.set(index === 0 ? -0.2 : 0.2, 0, index === 0 ? -0.12 : 0.16);
          tree.rotation.y = ((tile.x * 7 + tile.z * 11 + index * 13) % 6) * Math.PI / 3;
          group.add(tree);
        }
        if ((tile.x * 3 + tile.z * 5) % 3 === 0) {
          const bush = this.cloneAsset('props/plant_bush');
          bush.position.set(0.22, 0, -0.24);
          group.add(bush);
        }
      } else if (tile.type === 'berry') {
        const bushes = this.cloneAsset('props/plant_bushLarge');
        bushes.position.set(0, 0, 0);
        group.add(bushes);
        const flower = this.cloneAsset('props/flower_redA');
        flower.position.set(-0.28, 0, 0.2);
        group.add(flower);
      } else if (tile.type === 'mountain') {
        const peak = this.cloneAsset('props/cliff_large_rock');
        group.add(peak);
        const peakTop = this.cloneAsset('props/cliff_top_rock');
        peakTop.position.y = 0.28;
        group.add(peakTop);
        const rock = this.cloneAsset('props/rock_largeA');
        rock.position.set(0.26, 0, 0.22);
        rock.rotation.y = (tile.x + tile.z) * 0.7;
        group.add(rock);
      } else if ((tile.x * 5 + tile.z * 3) % 11 === 0) {
        const flowerNames = ['props/flower_yellowA', 'props/flower_purpleA', 'props/flower_redA'];
        const flower = this.cloneAsset(flowerNames[(tile.x + tile.z) % flowerNames.length]);
        flower.position.set(0.18, 0, -0.18);
        group.add(flower);
      } else if ((tile.x * 7 + tile.z * 2) % 17 === 0) {
        const rock = this.cloneAsset('props/rock_smallA');
        rock.position.set(-0.18, 0, 0.18);
        group.add(rock);
      }
      this.mapGroup.add(group);
      this.sceneObjects.set(`${tile.x},${tile.z}`, group);
    }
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
      const cloudBase = tile.type === 'mountain' ? 1.38 : 0.82;
      fog.position.set(tile.x - this.center, cloudBase, tile.z - this.center);
      fog.add(this.cloneAsset('props/fog'));
      this.mapGroup.add(fog);
    }
  }

  makeBuilding(type, team = 'blue') {
    const tribe = getTribe(this.state.getFaction(team)?.tribeId ?? this.state.tribeId);
    const building = this.cloneAsset(`buildings/${type}`, tribe.primary);
    building.userData.dynamicBuilding = true;
    building.visible = true;
    return building;
  }

  makeUnit(unit) {
    const tribe = getTribe(unit.tribeId);
    const assetId = unit.type.toLowerCase().replaceAll(' ', '-');
    const model = this.cloneAsset(`units/${assetId}`, tribe.primary);
    model.userData.unit = unit.id;
    return model;
  }

  sync(event = {}) {
    for (const [key, group] of this.sceneObjects) {
      const [x, z] = key.split(',').map(Number);
      const tile = this.state.getTile(x, z);
      for (const child of [...group.children]) {
        if (child.userData.dynamicBuilding) {
          group.remove(child);
          clearGroup(child);
        }
      }
      if (tile.building) {
        const building = this.makeBuilding(tile.building.type, tile.building.team);
        building.position.y = tile.type === 'mountain' ? 0.35 : 0;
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
      const residents = this.state.units.filter((unit) => unit.team === tile.building.team).length;
      const capacity = tile.building.team === 'blue' ? this.state.population.max : 8;
      const badge = document.createElement('div');
      badge.className = 'world-badge city-badge';
      badge.innerHTML = '<strong class="badge-name"></strong><span class="badge-level">★ 1</span><span class="badge-population"></span>';
      badge.querySelector('.badge-name').textContent = `${tribe.name} Keep`;
      const population = badge.querySelector('.badge-population');
      population.setAttribute('aria-label', `Population ${residents} of ${capacity}`);
      for (let segment = 0; segment < 4; segment += 1) {
        const bar = document.createElement('i');
        bar.className = segment < Math.ceil(residents / Math.max(1, capacity / 4)) ? 'filled' : '';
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
      const badge = document.createElement('div');
      const spent = unit.moved || unit.attacked;
      badge.className = `world-badge unit-badge ${spent ? 'unit-spent' : 'unit-ready'}`;
      badge.innerHTML = '<span class="unit-hp"></span><span class="unit-status"></span>';
      badge.querySelector('.unit-hp').textContent = `${unit.hp}/${unit.maxHp}`;
      badge.querySelector('.unit-status').textContent = spent ? 'Spent' : 'Ready';
      badge.title = `${unit.hp} of ${unit.maxHp} HP`;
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
      frame.position.set(x - this.center, selectedTile.type === 'mountain' ? 0.88 : 0.31, z - this.center);
      this.highlightGroup.add(frame);
    }
    const addHighlight = (pos, kind) => {
      const tile = this.state.getTile(pos.x, pos.z);
      if (!tile || !this.state.isVisible(pos.x, pos.z)) return;
      const highlight = this.cloneAsset(`effects/${kind}`);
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
