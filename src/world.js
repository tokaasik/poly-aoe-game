import * as THREE from 'three';
import { terrainName } from './gameState.js';
import { getTribe } from './tribes.js';

const TILE = 1;
const colors = {
  water: 0x4293b8,
  grass: 0x87bd54,
  forest: 0x5a9b4b,
  mountain: 0x92978d,
  berry: 0x78b34f
};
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
    this.center = (state.mapSize - 1) / 2;
    const initialFrustum = state.mapSize * 0.8;
    this.camera = new THREE.OrthographicCamera(-initialFrustum, initialFrustum, initialFrustum / 2, -initialFrustum / 2, 0.1, 100);
    this.target = new THREE.Vector3(0, 0, 0);
    this.cameraOffset = new THREE.Vector3(20, 20, 20).normalize().multiplyScalar(state.mapSize * 1.44);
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
    this.tribeTextures = new Map();
    this.mapGroup = new THREE.Group();
    this.scene.add(this.mapGroup);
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
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(this.state.mapSize + 8, this.state.mapSize + 8), material(0x91b7a0));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.22;
    ground.receiveShadow = true;
    this.mapGroup.add(ground);
    const terrain = ['water', 'grass', 'forest', 'mountain', 'berry'];
    for (const type of terrain) {
      const mountain = type === 'mountain';
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(TILE * 0.98, mountain ? 0.38 : 0.2, TILE * 0.98),
        material(colors[type]),
        this.state.mapSize * this.state.mapSize
      );
      const entries = [];
      const transform = new THREE.Object3D();
      let index = 0;
      for (const tile of this.state.grid.flat().filter((item) => item.type === type)) {
        transform.position.set(tile.x - this.center, tile.height + (mountain ? 0.18 : -0.1), tile.z - this.center);
        transform.updateMatrix();
        mesh.setMatrixAt(index, transform.matrix);
        entries.push({ x: tile.x, z: tile.z });
        index += 1;
      }
      mesh.count = index;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.userData.tiles = entries;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.tileMeshes.push(mesh);
      this.mapGroup.add(mesh);
    }
    const cloudGeometry = new THREE.SphereGeometry(1, 7, 5);
    const cloudMaterial = new THREE.MeshStandardMaterial({
      color: 0xe4edf2,
      roughness: 1,
      transparent: true,
      opacity: 0.94,
      depthWrite: false
    });
    this.fogMesh = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, this.state.mapSize * this.state.mapSize * 3);
    this.fogMesh.renderOrder = 3;
    this.fogMesh.userData.fog = true;
    this.mapGroup.add(this.fogMesh);
    for (const tile of this.state.grid.flat()) {
      const group = new THREE.Group();
      group.position.set(tile.x - this.center, tile.height, tile.z - this.center);
      group.userData.tile = { x: tile.x, z: tile.z };
      if (tile.type === 'water') this.addWaterDetail(group, tile);
      if (tile.type === 'forest') this.addForest(group, tile);
      if (tile.type === 'mountain') this.addMountain(group, tile);
      if (tile.type === 'berry') this.addBerryBushes(group, tile);
      this.mapGroup.add(group);
      this.sceneObjects.set(`${tile.x},${tile.z}`, group);
    }
  }

  rebuild() {
    this.scene.remove(this.mapGroup);
    disposeObject(this.mapGroup);
    this.mapGroup = new THREE.Group();
    this.center = (this.state.mapSize - 1) / 2;
    this.scene.add(this.mapGroup);
    this.sceneObjects.clear();
    this.tileMeshes = [];
    this.target.set(0, 0, 0);
    this.cameraOffset.set(20, 20, 20).normalize().multiplyScalar(this.state.mapSize * 1.44);
    this.camera.position.copy(this.target).add(this.cameraOffset);
    this.camera.lookAt(this.target);
    this.camera.zoom = 1;
    this.buildGround();
    this.resize();
  }

  updateFog() {
    if (!this.fogMesh) return;
    const transform = new THREE.Object3D();
    let index = 0;
    if (this.state.fogEnabled) {
      for (const tile of this.state.grid.flat()) {
        if (this.state.isVisible(tile.x, tile.z)) continue;
        const seed = (tile.x * 19 + tile.z * 37) % 17;
        const cloudBase = tile.height + (tile.type === 'mountain' ? 1.08 : 0.72);
        for (let part = 0; part < 3; part += 1) {
          const angle = part * Math.PI * 2 / 3 + seed;
          transform.position.set(
            tile.x - this.center + Math.cos(angle) * 0.16,
            cloudBase + (part % 2) * 0.05,
            tile.z - this.center + Math.sin(angle) * 0.16
          );
          const scale = part === 0 ? 0.43 : 0.34;
          transform.scale.set(scale, 0.23, scale);
          transform.rotation.set(0, angle, 0);
          transform.updateMatrix();
          this.fogMesh.setMatrixAt(index, transform.matrix);
          index += 1;
        }
      }
    }
    this.fogMesh.count = index;
    this.fogMesh.instanceMatrix.needsUpdate = true;
    this.fogMesh.computeBoundingSphere();
  }

  tribeTexture(tribe) {
    if (this.tribeTextures.has(tribe.id)) return this.tribeTextures.get(tribe.id);
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is required to create procedural faction textures.');
    ctx.fillStyle = tribe.primary;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = tribe.accent;
    ctx.fillStyle = tribe.accent;
    ctx.lineWidth = 6;
    const pattern = {
      roman: 'brickwork', viking: 'scales', eastern: 'runes', desert: 'stripes',
      tropical: 'camo', forest: 'scales', royal: 'runes', obsidian: 'camo',
      sun: 'stripes', monk: 'brickwork', feathered: 'scales', steppe: 'stripes',
      ice: 'frost', arcane: 'runes', chitin: 'chitin'
    }[tribe.skin];
    if (pattern === 'stripes') {
      for (let x = -128; x < 256; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 128, 128); ctx.stroke(); }
    } else if (pattern === 'scales') {
      for (let y = 12; y < 128; y += 28) {
        for (let x = (y % 2) * 18; x < 128; x += 36) { ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.stroke(); }
      }
    } else if (pattern === 'runes') {
      for (let y = 8; y < 128; y += 28) for (let x = 8; x < 128; x += 28) {
        ctx.beginPath(); ctx.moveTo(x - 6, y - 8); ctx.lineTo(x + 5, y - 2); ctx.lineTo(x - 4, y + 7); ctx.lineTo(x + 7, y + 8); ctx.stroke();
      }
    } else if (pattern === 'brickwork') {
      for (let y = 0; y < 128; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke(); }
      for (let y = 0; y < 128; y += 32) for (let x = (y / 32 % 2) * 16; x < 128; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 32); ctx.stroke();
      }
    } else if (pattern === 'camo') {
      for (let y = 0; y < 128; y += 20) for (let x = 0; x < 128; x += 20) {
        ctx.globalAlpha = ((x * 3 + y * 7) % 9) / 15 + 0.2;
        ctx.beginPath();
        ctx.ellipse(x + 9, y + 9, 9, 6, ((x + y) % 4) * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'frost') {
      for (let y = 12; y < 128; y += 32) for (let x = 12; x < 128; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x, y + 11); ctx.moveTo(x - 10, y - 6); ctx.lineTo(x + 10, y + 6); ctx.moveTo(x - 10, y + 6); ctx.lineTo(x + 10, y - 6); ctx.stroke();
      }
    } else {
      for (let y = 0; y < 144; y += 24) for (let x = (y / 24 % 2) * 12; x < 144; x += 24) {
        ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x + 12, y); ctx.lineTo(x + 24, y + 12); ctx.lineTo(x + 12, y + 24); ctx.closePath(); ctx.stroke();
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.tribeTextures.set(tribe.id, texture);
    return texture;
  }

  addCrest(group, tribe, y, scale = 1) {
    const color = material(tribe.accent, { flatShading: true });
    const style = ['roman', 'viking', 'eastern', 'desert', 'tropical', 'forest', 'royal', 'obsidian', 'sun', 'monk', 'feathered', 'steppe', 'ice', 'arcane', 'chitin'].indexOf(tribe.skin);
    const add = (geometry, x, height, z, rotation = 0) => {
      const crest = new THREE.Mesh(geometry, color);
      crest.position.set(x * scale, y + height * scale, z * scale);
      crest.rotation.z = rotation;
      crest.castShadow = true;
      group.add(crest);
    };
    const cone = (radius, height, x, y, rotation = 0, sides = 5) => add(new THREE.ConeGeometry(radius * scale, height * scale, sides), x, y, 0, rotation);
    if (style === 0) {
      cone(0.055, 0.4, 0, 0.22, -0.18, 5);
      cone(0.08, 0.13, 0, 0.02, 0, 4);
    } else if (style === 1) {
      cone(0.07, 0.32, -0.13, 0.1, 0.55, 4);
      cone(0.07, 0.32, 0.13, 0.1, -0.55, 4);
    } else if (style === 2) {
      [-0.17, 0, 0.17].forEach((x, index) => cone(0.07, 0.32 + (index === 1 ? 0.12 : 0), x, 0.12, (index - 1) * 0.35, 4));
    } else if (style === 3) {
      const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.14 * scale, 0.035 * scale, 5, 10, Math.PI * 1.55), color);
      crescent.position.set(0, y + 0.12 * scale, 0);
      crescent.rotation.set(Math.PI / 2, 0, -Math.PI / 4);
      group.add(crescent);
    } else if (style === 4) {
      [-0.12, 0, 0.12].forEach((x) => cone(0.055, 0.35, x, 0.14, x * 2, 4));
      add(new THREE.SphereGeometry(0.08 * scale, 6, 4), 0, 0.32, 0);
    } else if (style === 5) {
      [-0.12, 0.12].forEach((x) => {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 5, 4), color);
        leaf.position.set(x * scale, y + 0.16 * scale, 0);
        leaf.scale.set(0.65, 1.8, 0.45);
        leaf.rotation.z = x < 0 ? 0.5 : -0.5;
        group.add(leaf);
      });
    } else if (style === 6) {
      add(new THREE.TorusGeometry(0.16 * scale, 0.035 * scale, 5, 10), 0, 0.08, 0);
      [-0.12, 0, 0.12].forEach((x) => cone(0.045, 0.19, x, 0.24, 0, 4));
    } else if (style === 7) {
      [-0.15, 0, 0.15].forEach((x, index) => cone(0.06, 0.3 + (index === 1 ? 0.14 : 0), x, 0.1, x * 2, 4));
    } else if (style === 8) {
      add(new THREE.CylinderGeometry(0.12 * scale, 0.12 * scale, 0.07 * scale, 12), 0, 0.15, 0);
      for (let index = 0; index < 8; index += 1) {
        const angle = index * Math.PI / 4;
        cone(0.025, 0.14, Math.cos(angle) * 0.18, 0.15 + Math.sin(angle) * 0.18, -angle, 4);
      }
    } else if (style === 9) {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.16 * scale, 0.025 * scale, 4, 12), color);
      halo.position.set(0, y + 0.25 * scale, 0);
      halo.rotation.x = Math.PI / 2;
      group.add(halo);
    } else if (style === 10) {
      [-0.13, 0, 0.13].forEach((x, index) => cone(0.055, 0.34 + (index === 1 ? 0.12 : 0), x, 0.14, x * -2, 5));
    } else if (style === 11) {
      const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * scale, 0.04 * scale, 0.55 * scale, 5), color);
      lance.position.set(0.11 * scale, y + 0.2 * scale, 0);
      lance.rotation.z = -0.32;
      group.add(lance);
      cone(0.07, 0.14, 0.2, 0.47, 0, 4);
    } else if (style === 12) {
      [-0.1, 0.1].forEach((x) => add(new THREE.OctahedronGeometry(0.14 * scale), x, 0.12, 0));
    } else if (style === 13) {
      const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.16 * scale, 0.025 * scale, 4, 12), color);
      orbit.position.set(0, y + 0.14 * scale, 0);
      orbit.rotation.set(0.55, 0.2, 0.5);
      group.add(orbit);
      add(new THREE.OctahedronGeometry(0.08 * scale), 0, 0.32, 0);
    } else {
      [-0.14, 0.14].forEach((x) => cone(0.055, 0.26, x, 0.1, x < 0 ? 0.5 : -0.5, 4));
      add(new THREE.IcosahedronGeometry(0.12 * scale, 0), 0, 0.24, 0);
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
    const tribe = getTribe(this.state.getFaction(team)?.tribeId ?? this.state.tribeId);
    const stone = material(type === 'town' ? 0xe9e3ce : type === 'mine' ? 0x6f7776 : 0xd4c7a2);
    const wood = material(0x8f653e);
    const roof = material(0xffffff, { map: this.tribeTexture(tribe) });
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
    this.addCrest(group, tribe, type === 'town' ? 1.25 : 0.68, type === 'town' ? 0.8 : 0.55);
    return group;
  }

  makeUnit(unit) {
    const group = new THREE.Group();
    const tribe = getTribe(unit.tribeId);
    const team = material(tribe.primary);
    const cloth = material(0xffffff, { map: this.tribeTexture(tribe) });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.36, 6), cloth);
    body.position.y = 0.25;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 7, 6), material(0xf0c69c));
    head.position.y = 0.5;
    head.castShadow = true;
    group.add(head);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 5, 0, Math.PI * 2, 0, Math.PI / 2), material(tribe.primary));
    helmet.position.y = 0.55;
    helmet.castShadow = true;
    group.add(helmet);
    this.addCrest(group, tribe, 0.61, 0.42);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.035), material(tribe.accent));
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
    const hp = new THREE.Mesh(new THREE.BoxGeometry(0.38 * Math.max(0, unit.hp / unit.maxHp), 0.025, 0.05), material(unit.team === 'blue' ? 0x6ddd91 : 0xff7972));
    hp.position.set(-0.19 + 0.38 * Math.max(0, unit.hp / unit.maxHp) / 2, 0.8, 0.01);
    group.add(hp);
    group.userData.unit = unit.id;
    return group;
  }

  sync() {
    for (const [key, group] of this.sceneObjects) {
      const [x, z] = key.split(',').map(Number);
      const tile = this.state.getTile(x, z);
      for (const child of [...group.children]) {
        if (child.userData.dynamicBuilding) {
          group.remove(child);
          disposeObject(child);
        }
      }
      if (tile.building) {
        const building = this.makeBuilding(tile.building.type, tile.building.team);
        building.position.y = tile.type === 'mountain' ? 0.35 : 0;
        building.userData.dynamicBuilding = true;
        building.visible = this.state.isVisible(x, z) || tile.building.team === 'blue';
        group.add(building);
      }
    }
    for (const child of [...this.mapGroup.children]) {
      if (child.userData.dynamicUnit) {
        this.mapGroup.remove(child);
        disposeObject(child);
      }
    }
    this.state.units.forEach((unit) => {
      if (unit.team !== 'blue' && !this.state.isVisible(unit.x, unit.z)) return;
      const tile = this.state.getTile(unit.x, unit.z);
      const mesh = this.makeUnit(unit);
      mesh.position.set(unit.x - this.center, (tile?.height ?? 0) + 0.08, unit.z - this.center);
      mesh.userData.dynamicUnit = true;
      mesh.traverse((part) => { if (part.isMesh) part.userData.tile = { x: unit.x, z: unit.z }; });
      this.mapGroup.add(mesh);
    });
    this.updateFog();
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
      frame.position.set(x - this.center, selectedTile.height + 0.12, z - this.center);
      this.highlightGroup.add(frame);
      const cornerGeo = new THREE.BoxGeometry(0.16, 0.035, 0.045);
      for (const [cx, cz, angle] of [[-0.39, -0.39, 0], [0.39, -0.39, Math.PI / 2], [0.39, 0.39, 0], [-0.39, 0.39, Math.PI / 2]]) {
        const corner = new THREE.Mesh(cornerGeo, new THREE.MeshBasicMaterial({ color: 0xffdd82 }));
        corner.position.set(x - this.center + cx, selectedTile.height + 0.14, z - this.center + cz);
        corner.rotation.y = angle;
        this.highlightGroup.add(corner);
      }
    }
    const addHighlight = (pos, color) => {
      const tile = this.state.getTile(pos.x, pos.z);
      if (!tile || !this.state.isVisible(pos.x, pos.z)) return;
      const highlight = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.035, 0.88), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.56 }));
      highlight.position.set(pos.x - this.center, tile.height + 0.14, pos.z - this.center);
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
      if (hit.object.userData.tiles && Number.isInteger(hit.instanceId)) {
        return hit.object.userData.tiles[hit.instanceId];
      }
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
    const frustumHeight = this.state.mapSize * 0.8;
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
    this.tribeTextures.forEach((texture) => texture.dispose());
    this.tribeTextures.clear();
  }
}

export { terrainName };
