import * as THREE from 'three';
import { terrainName } from './gameState.js';

const TILE = 1;
const colors = {
  water: 0x4293b8,
  grass: 0x87bd54,
  forest: 0x5a9b4b,
  mountain: 0x92978d,
  berry: 0x78b34f
};
const teamColors = { blue: 0x4b9cf4, red: 0xe95d57 };

function material(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...extra });
}

function disposeObject(object) {
  object.traverse((part) => {
    if (!part.isMesh) return;
    part.geometry.dispose();
    if (Array.isArray(part.material)) part.material.forEach((item) => item.dispose());
    else part.material.dispose();
  });
}

export class GameWorld {
  constructor(container, state) {
    this.container = container;
    this.state = state;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#bfe1dd');
    this.scene.fog = new THREE.Fog('#bfe1dd', 18, 42);
    this.camera = new THREE.OrthographicCamera(-7, 7, 4, -4, 0.1, 100);
    this.target = new THREE.Vector3(0, 0, 0);
    this.cameraOffset = new THREE.Vector3(20, 20, 20).normalize().multiplyScalar(23);
    this.camera.position.copy(this.target).add(this.cameraOffset);
    this.camera.lookAt(this.target);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.setAttribute('aria-label', 'Isometric strategy game map');
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.tileMeshes = [];
    this.sceneObjects = new Map();
    this.highlightGroup = new THREE.Group();
    this.scene.add(this.highlightGroup);
    this.damageContainer = document.createElement('div');
    this.damageContainer.className = 'damage-layer';
    container.appendChild(this.damageContainer);
    this.buildLighting();
    this.buildGround();
    this.sync();
    this.resize();
    this.animate = this.animate.bind(this);
    this.frame = requestAnimationFrame(this.animate);
  }

  buildLighting() {
    const hemisphere = new THREE.HemisphereLight(0xe9fbff, 0x658154, 2.05);
    this.scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xfff3cf, 3.2);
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

  buildGround() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), material(0x91b7a0));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.22;
    ground.receiveShadow = true;
    this.scene.add(ground);
    for (const tile of this.state.grid.flat()) {
      const group = new THREE.Group();
      group.position.set(tile.x - 4.5, tile.height, tile.z - 4.5);
      group.userData.tile = { x: tile.x, z: tile.z };
      const base = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.98, tile.type === 'mountain' ? 0.38 : 0.2, TILE * 0.98), material(colors[tile.type]));
      base.position.y = tile.type === 'mountain' ? 0.18 : -0.1;
      base.receiveShadow = true;
      base.castShadow = true;
      base.userData.tile = group.userData.tile;
      group.add(base);
      this.tileMeshes.push(base);
      if (tile.type === 'water') this.addWaterDetail(group, tile);
      if (tile.type === 'forest') this.addForest(group, tile);
      if (tile.type === 'mountain') this.addMountain(group, tile);
      if (tile.type === 'berry') this.addBerryBushes(group, tile);
      this.scene.add(group);
      this.sceneObjects.set(`${tile.x},${tile.z}`, group);
    }
  }

  addWaterDetail(group, tile) {
    const glint = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.025, 0.055), material(0x9ed9e2, { roughness: 0.3 }));
    glint.position.set(((tile.x + tile.z) % 3 - 1) * 0.13, 0.02, 0.12);
    group.add(glint);
    const second = glint.clone();
    second.scale.setScalar(0.6);
    second.position.set(-0.15, 0.02, -0.2);
    group.add(second);
  }

  addForest(group, tile) {
    const count = 2 + ((tile.x + tile.z) % 2);
    for (let index = 0; index < count; index += 1) {
      const x = ((index * 7 + tile.x) % 3 - 1) * 0.22;
      const z = ((index * 5 + tile.z) % 3 - 1) * 0.22;
      const height = 0.58 + ((index + tile.x) % 2) * 0.15;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, height * 0.58, 5), material(0x795b3d));
      trunk.position.set(x, 0.13 + height * 0.29, z);
      trunk.castShadow = true;
      group.add(trunk);
      const pine = new THREE.Mesh(new THREE.ConeGeometry(0.24, height * 0.85, 5), material(index % 2 ? 0x2f7450 : 0x39845a));
      pine.position.set(x, 0.15 + height * 0.76, z);
      pine.castShadow = true;
      group.add(pine);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.17, height * 0.58, 5), material(0x4c9b63));
      top.position.set(x, 0.2 + height * 0.97, z);
      top.castShadow = true;
      group.add(top);
    }
  }

  addMountain(group, tile) {
    const rock = new THREE.Mesh(new THREE.ConeGeometry(0.43, 0.9, 5, 1), material(0x969b95, { flatShading: true }));
    rock.position.set(0.02, 0.72, -0.02);
    rock.rotation.y = ((tile.x + tile.z) % 5) * 0.31;
    rock.castShadow = true;
    group.add(rock);
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.04), material((tile.x + tile.z) % 2 ? 0xe3b84f : 0xb5c5c1, { emissive: 0x38250a, emissiveIntensity: 0.12 }));
    vein.position.set(0.12, 0.56, 0.2);
    vein.rotation.z = -0.48;
    group.add(vein);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 5), material(0xb4b9ae));
    peak.position.set(-0.18, 1.01, -0.1);
    peak.castShadow = true;
    group.add(peak);
  }

  addBerryBushes(group, tile) {
    for (let index = 0; index < 3; index += 1) {
      const x = (index - 1) * 0.22;
      const z = index % 2 ? 0.14 : -0.1;
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), material(0x3f914d, { flatShading: true }));
      bush.position.set(x, 0.12, z);
      bush.castShadow = true;
      group.add(bush);
      for (const [bx, bz] of [[-0.06, 0.02], [0.05, -0.03]]) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), material(0xe84e54));
        berry.position.set(x + bx, 0.2, z + bz);
        group.add(berry);
      }
    }
  }

  makeBuilding(type, team = 'blue') {
    const group = new THREE.Group();
    const stone = material(type === 'town' ? 0xe9e3ce : type === 'mine' ? 0x6f7776 : 0xd4c7a2);
    const wood = material(0x8f653e);
    const roof = material(teamColors[team] ?? teamColors.blue);
    if (type === 'town') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.58), stone);
      body.position.y = 0.25;
      body.castShadow = true;
      group.add(body);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.34, 0.43), stone);
      upper.position.y = 0.62;
      upper.castShadow = true;
      group.add(upper);
      const roofShape = new THREE.Mesh(new THREE.ConeGeometry(0.39, 0.42, 4), roof);
      roofShape.position.y = 0.98;
      roofShape.rotation.y = Math.PI / 4;
      roofShape.castShadow = true;
      group.add(roofShape);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.5, 6), stone);
      tower.position.set(0.2, 0.91, -0.18);
      tower.castShadow = true;
      group.add(tower);
      const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.28, 5), roof);
      towerRoof.position.set(0.2, 1.3, -0.18);
      towerRoof.castShadow = true;
      group.add(towerRoof);
    } else if (type === 'farm') {
      const plot = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.54), material(0x805a37));
      plot.position.y = 0.03;
      group.add(plot);
      for (let row = 0; row < 3; row += 1) {
        const crop = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.06, 0.055), material(row % 2 ? 0xb4ce69 : 0x9cbd54));
        crop.position.set(0, 0.1, (row - 1) * 0.16);
        group.add(crop);
      }
    } else if (type === 'lumber') {
      for (let index = 0; index < 3; index += 1) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 7), wood);
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 0.12 + index * 0.12, (index - 1) * 0.13);
        group.add(log);
      }
      const awning = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.25, 4), roof);
      awning.position.set(-0.12, 0.55, -0.1);
      awning.rotation.y = Math.PI / 4;
      group.add(awning);
    } else if (type === 'mine') {
      const entrance = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.13), material(0x343c3b));
      entrance.position.set(0, 0.16, 0.1);
      group.add(entrance);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.2), material(0x898e89));
      lintel.position.set(0, 0.37, 0.1);
      group.add(lintel);
      const ore = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), material(0xe0ba55, { emissive: 0x503809, emissiveIntensity: 0.18 }));
      ore.position.set(0.25, 0.2, -0.2);
      group.add(ore);
    } else {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.72, 6), wood);
      post.position.y = 0.36;
      group.add(post);
      const roofPart = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.36, 4), roof);
      roofPart.position.y = 0.84;
      roofPart.rotation.y = Math.PI / 4;
      group.add(roofPart);
    }
    return group;
  }

  makeUnit(unit) {
    const group = new THREE.Group();
    const team = material(teamColors[unit.team] ?? teamColors.blue);
    const cloth = material(unit.type === 'villager' ? 0xe9d4a7 : unit.type === 'archer' ? 0x3d8660 : 0x7e6754);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.36, 6), cloth);
    body.position.y = 0.25;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 7, 6), material(0xf0c69c));
    head.position.y = 0.5;
    head.castShadow = true;
    group.add(head);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.035), team);
    shield.position.set(-0.16, 0.28, 0.02);
    group.add(shield);
    if (unit.type === 'archer' || unit.type === 'crossbowman') {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 5, 8, Math.PI), material(0x805638));
      bow.position.set(0.18, 0.34, 0);
      bow.rotation.z = Math.PI / 2;
      group.add(bow);
      if (unit.type === 'crossbowman') {
        const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.04, 0.045), material(0x876342));
        crossbar.position.set(0.2, 0.38, 0);
        group.add(crossbar);
      }
    } else if (unit.type === 'trebuchet') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.28), material(0x8d623b));
      frame.position.set(0, 0.1, 0);
      group.add(frame);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.65, 0.07), material(0x795135));
      arm.position.set(0.05, 0.45, 0);
      arm.rotation.z = -0.28;
      group.add(arm);
    } else if (unit.type === 'knight') {
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 5), material(0xe7d16e));
      plume.position.set(0, 0.68, 0);
      group.add(plume);
    } else {
      const weapon = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.48, 5), material(0x715038));
      weapon.position.set(0.19, 0.38, 0.02);
      weapon.rotation.z = -0.35;
      group.add(weapon);
    }
    const hpBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.04), material(0x3b4344));
    hpBack.position.set(0, 0.79, 0);
    group.add(hpBack);
    const hp = new THREE.Mesh(new THREE.BoxGeometry(0.38 * Math.max(0, unit.hp / unit.maxHp), 0.025, 0.05), material(unit.team === 'red' ? 0xff7972 : 0x6ddd91));
    hp.position.set(-0.19 + 0.38 * Math.max(0, unit.hp / unit.maxHp) / 2, 0.8, 0.01);
    group.add(hp);
    group.userData.unit = unit.id;
    return group;
  }

  sync() {
    for (const [key, group] of this.sceneObjects) {
      const [x, z] = key.split(',').map(Number);
      const tile = this.state.getTile(x, z);
      for (const child of [...group.children].slice(1)) {
        if (child.userData.dynamicBuilding) {
          group.remove(child);
          disposeObject(child);
        }
      }
      if (tile.building) {
        const building = this.makeBuilding(tile.building.type, tile.building.team);
        building.position.y = tile.type === 'mountain' ? 0.35 : 0;
        building.userData.dynamicBuilding = true;
        group.add(building);
      }
    }
    for (const child of [...this.scene.children]) {
      if (child.userData.dynamicUnit) {
        this.scene.remove(child);
        disposeObject(child);
      }
    }
    this.state.units.forEach((unit) => {
      const tile = this.state.getTile(unit.x, unit.z);
      const mesh = this.makeUnit(unit);
      mesh.position.set(unit.x - 4.5, (tile?.height ?? 0) + 0.08, unit.z - 4.5);
      mesh.userData.dynamicUnit = true;
      mesh.traverse((part) => { if (part.isMesh) part.userData.tile = { x: unit.x, z: unit.z }; });
      this.scene.add(mesh);
    });
    this.drawHighlights();
    this.drawDamage();
  }

  drawHighlights() {
    this.highlightGroup.children.forEach(disposeObject);
    this.highlightGroup.clear();
    const { x, z } = this.state.selected;
    const selectedTile = this.state.getTile(x, z);
    if (selectedTile) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.025, 0.96), new THREE.MeshBasicMaterial({ color: 0xffe59a }));
      frame.position.set(x - 4.5, selectedTile.height + 0.12, z - 4.5);
      this.highlightGroup.add(frame);
      const cornerGeo = new THREE.BoxGeometry(0.16, 0.035, 0.045);
      for (const [cx, cz, angle] of [[-0.39, -0.39, 0], [0.39, -0.39, Math.PI / 2], [0.39, 0.39, 0], [-0.39, 0.39, Math.PI / 2]]) {
        const corner = new THREE.Mesh(cornerGeo, new THREE.MeshBasicMaterial({ color: 0xffdd82 }));
        corner.position.set(x - 4.5 + cx, selectedTile.height + 0.14, z - 4.5 + cz);
        corner.rotation.y = angle;
        this.highlightGroup.add(corner);
      }
    }
    const addHighlight = (pos, color) => {
      const tile = this.state.getTile(pos.x, pos.z);
      const highlight = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.035, 0.88), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.56 }));
      highlight.position.set(pos.x - 4.5, tile.height + 0.14, pos.z - 4.5);
      this.highlightGroup.add(highlight);
    };
    this.state.validMoves().forEach((pos) => addHighlight(pos, 0x55e6d0));
    this.state.validAttacks().forEach((pos) => addHighlight(pos, 0xff5e61));
  }

  drawDamage() {
    this.state.damageEvents.forEach((event) => {
      if (this.damageContainer.querySelector(`[data-damage="${event.id}"]`)) return;
      const node = document.createElement('span');
      node.dataset.damage = String(event.id);
      node.className = 'damage-number';
      node.textContent = `−${event.amount}`;
      this.damageContainer.appendChild(node);
      const worldPos = new THREE.Vector3(event.x - 4.5, (this.state.getTile(event.x, event.z)?.height ?? 0) + 1.25, event.z - 4.5).project(this.camera);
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
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    const frustumHeight = 8.2;
    this.camera.left = (-frustumHeight * aspect) / 2;
    this.camera.right = (frustumHeight * aspect) / 2;
    this.camera.top = frustumHeight / 2;
    this.camera.bottom = -frustumHeight / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  animate() {
    this.frame = requestAnimationFrame(this.animate);
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.scene.traverse((object) => {
      if (object.isMesh) {
        object.geometry.dispose();
        if (Array.isArray(object.material)) object.material.forEach((item) => item.dispose());
        else object.material.dispose();
      }
    });
    this.renderer.dispose();
  }
}

export { terrainName };
