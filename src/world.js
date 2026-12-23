import * as THREE from 'three';
import { terrainName } from './gameState.js';
import { getTribe } from './tribes.js';
import { getFactionTextures, getMaterialTextures } from './textures.js';

const TILE = 1;
function material(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.85, metalness: 0.02, flatShading: true, ...extra
  });
}

function texturedMaterial(color, kind, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    ...getMaterialTextures(kind),
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
    bumpScale: 0.008,
    ...extra
  });
}

function disposeObject(object) {
  object.traverse((part) => {
    if (!part.isMesh && !part.isLineSegments) return;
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
    this.scene.background = new THREE.Color('#38bdf8');
    this.scene.fog = new THREE.Fog('#7dd3fc', 24, 56);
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
    this.unitPositions = new Map();
    this.tribeTextures = new Map();
    this.waterTexture = getMaterialTextures('water').map;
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
    const hemisphere = new THREE.HemisphereLight(0xe0f2fe, 0x65a77a, 1.9);
    this.scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xfffdf7, 2.7);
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
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(this.state.mapSize + 8, this.state.mapSize + 8), texturedMaterial(0xffffff, 'water'));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.42;
    ground.receiveShadow = true;
    this.mapGroup.add(ground);
    const terrain = ['water', 'grass', 'forest', 'mountain', 'berry'];
    for (const type of terrain) {
      const mountain = type === 'mountain';
      const water = type === 'water';
      const surface = water ? texturedMaterial(0xffffff, 'water', { transparent: true, opacity: 0.94, depthWrite: false }) :
        mountain ? texturedMaterial(0xffffff, 'stone') :
          texturedMaterial(0xffffff, 'grassTop');
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(TILE * 0.98, mountain ? 0.38 : water ? 0.12 : 0.32, TILE * 0.98),
        water || mountain ? surface : [
          texturedMaterial(0xffffff, 'grass'),
          texturedMaterial(0xffffff, 'grass'),
          surface,
          texturedMaterial(0xffffff, 'grass'),
          texturedMaterial(0xffffff, 'grass'),
          texturedMaterial(0xffffff, 'grass')
        ],
        this.state.mapSize * this.state.mapSize
      );
      const entries = [];
      const transform = new THREE.Object3D();
      let index = 0;
      for (const tile of this.state.grid.flat().filter((item) => item.type === type)) {
        const depthOffset = mountain ? 0.18 : water ? -0.06 : -0.16;
        transform.position.set(tile.x - this.center, tile.height + depthOffset, tile.z - this.center);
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
    const capShape = new THREE.Shape();
    capShape.moveTo(-0.45, -0.45);
    capShape.lineTo(0.45, -0.45);
    capShape.lineTo(0.45, 0.45);
    capShape.lineTo(-0.45, 0.45);
    capShape.closePath();
    const capGeometry = new THREE.ExtrudeGeometry(capShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.014,
      bevelThickness: 0.01
    });
    capGeometry.rotateX(-Math.PI / 2);
    capGeometry.translate(0, -0.0175, 0);
    const landCaps = new THREE.InstancedMesh(
      capGeometry,
      texturedMaterial(0xffffff, 'grassTop'),
      this.state.mapSize * this.state.mapSize
    );
    const capTransform = new THREE.Object3D();
    let capIndex = 0;
    for (const tile of this.state.grid.flat()) {
      if (!['grass', 'forest', 'berry'].includes(tile.type)) continue;
      capTransform.position.set(tile.x - this.center, tile.height + 0.025, tile.z - this.center);
      capTransform.updateMatrix();
      landCaps.setMatrixAt(capIndex, capTransform.matrix);
      capIndex += 1;
    }
    landCaps.count = capIndex;
    landCaps.instanceMatrix.needsUpdate = true;
    landCaps.castShadow = true;
    landCaps.receiveShadow = true;
    this.mapGroup.add(landCaps);
    const cloudGeometry = new THREE.SphereGeometry(1, 7, 5);
    const cloudMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.02,
      flatShading: true,
      transparent: true,
      opacity: 0.68,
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
    this.unitPositions.clear();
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
          this.fogMesh.setColorAt(index, new THREE.Color(part === 1 ? '#e2e8f0' : '#ffffff'));
          index += 1;
        }
      }
    }
    this.fogMesh.count = index;
    this.fogMesh.instanceMatrix.needsUpdate = true;
    if (this.fogMesh.instanceColor) this.fogMesh.instanceColor.needsUpdate = true;
    this.fogMesh.computeBoundingSphere();
  }

  tribeTexture(tribe) {
    if (!this.tribeTextures.has(tribe.id)) this.tribeTextures.set(tribe.id, getFactionTextures(tribe));
    return this.tribeTextures.get(tribe.id);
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
    for (const [dx, dz, rotation] of [[1, 0, 0], [-1, 0, 0], [0, 1, Math.PI / 2], [0, -1, Math.PI / 2]]) {
      const neighbor = this.state.getTile(tile.x + dx, tile.z + dz);
      if (!neighbor || neighbor.type === 'water') continue;
      const foamMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff, transparent: true, opacity: 0.8, roughness: 0.85,
        metalness: 0.02, flatShading: true, depthWrite: false
      });
      const foam = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.012, 0.035), foamMaterial);
      foam.position.set(dx * 0.34, 0.025, dz * 0.34);
      foam.rotation.y = rotation;
      group.add(foam);
    }
    const glint = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.025, 0.055), material(0x67e8f9));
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
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, height * 0.58, 5), material(0x8b5e3c));
      trunk.position.set(x, 0.13 + height * 0.29, z);
      trunk.castShadow = true;
      group.add(trunk);
      if ((index + tile.z) % 2 === 0) {
        for (let tier = 0; tier < 3; tier += 1) {
          const pine = new THREE.Mesh(new THREE.ConeGeometry(0.23 - tier * 0.035, height * 0.48, 5), material(0x15803d));
          pine.position.set(x, 0.17 + height * (0.42 + tier * 0.25), z);
          pine.castShadow = true;
          group.add(pine);
        }
      } else {
        const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), material(0x16a34a));
        leaves.position.set(x, 0.48 + height * 0.56, z);
        leaves.scale.set(1, 0.82, 0.92);
        leaves.castShadow = true;
        group.add(leaves);
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), material(0x22c55e));
        crown.position.set(x + 0.07, 0.64 + height * 0.56, z - 0.04);
        group.add(crown);
      }
    }
  }

  addMountain(group, tile) {
    const rock = new THREE.Mesh(new THREE.ConeGeometry(0.43, 0.9, 5, 1), material(0x94a3b8));
    rock.position.set(0.02, 0.72, -0.02);
    rock.rotation.y = ((tile.x + tile.z) % 5) * 0.31;
    rock.castShadow = true;
    group.add(rock);
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.04), material(0xfbbf24, { emissive: 0x8a5a12, emissiveIntensity: 0.08 }));
    vein.position.set(0.12, 0.56, 0.2);
    vein.rotation.z = -0.48;
    group.add(vein);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 5), material(0xf8fafc));
    peak.position.set(-0.18, 1.01, -0.1);
    peak.castShadow = true;
    group.add(peak);
  }

  addBerryBushes(group, tile) {
    for (let index = 0; index < 3; index += 1) {
      const x = (index - 1) * 0.22;
      const z = index % 2 ? 0.14 : -0.1;
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), material(0x16a34a));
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
    const stone = texturedMaterial(type === 'town' ? 0xe9e3ce : type === 'mine' ? 0x6f7776 : 0xd4c7a2, 'stone');
    const wood = texturedMaterial(0x8f653e, 'timber');
    const roof = new THREE.MeshStandardMaterial({
      color: 0xffffff, ...this.tribeTexture(tribe), roughness: 0.85, metalness: 0.02, flatShading: true, bumpScale: 0.008
    });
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
      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.035), material(0x4b3325));
      gate.position.set(0, 0.16, 0.3);
      group.add(gate);
      for (const x of [-0.18, 0.18]) {
        const window = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.025), new THREE.MeshStandardMaterial({
          color: 0xffe7a3, emissive: 0xffb84d, emissiveIntensity: 0.32,
          roughness: 0.85, metalness: 0.02, flatShading: true
        }));
        window.position.set(x, 0.58, 0.22);
        group.add(window);
      }
      for (const [x, z] of [[-0.25, -0.31], [0.25, -0.31], [-0.31, 0.24], [0.31, 0.24]]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.055), wood);
        beam.position.set(x, 0.28, z);
        group.add(beam);
      }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.55, 5), material(0x6f4c30));
      pole.position.set(-0.27, 1.34, -0.22);
      group.add(pole);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.23, 3, 2), roof);
      banner.position.set(-0.13, 1.45, -0.22);
      banner.userData.banner = true;
      group.add(banner);
    } else if (type === 'farm') {
      const plot = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.54), wood);
      plot.position.y = 0.03;
      group.add(plot);
      for (let row = 0; row < 3; row += 1) {
        const crop = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.08, 0.055), material(row % 2 ? 0xe4c969 : 0xc8a848));
        crop.position.set(0, 0.11, (row - 1) * 0.16);
        group.add(crop);
      }
      const millPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.48, 5), wood);
      millPost.position.set(0.25, 0.3, -0.2);
      group.add(millPost);
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.025), roof);
      sail.position.set(0.25, 0.48, -0.2);
      sail.userData.windmill = true;
      group.add(sail);
    } else if (type === 'lumber') {
      for (let index = 0; index < 3; index += 1) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 7), wood);
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 0.12 + index * 0.12, (index - 1) * 0.13);
        group.add(log);
      }
      const awning = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.25, 4), texturedMaterial(0xffffff, 'thatch'));
      awning.position.set(-0.12, 0.55, -0.1);
      awning.rotation.y = Math.PI / 4;
      group.add(awning);
      const shelterPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.38, 5), wood);
      shelterPost.position.set(-0.34, 0.2, -0.08);
      group.add(shelterPost);
      const choppingBlock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.16), wood);
      choppingBlock.position.set(0.27, 0.08, 0.18);
      group.add(choppingBlock);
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
      const platform = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), stone);
      platform.position.y = 0.66;
      group.add(platform);
      for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.67, 5), wood);
        post.position.set(x, 0.35, z);
        group.add(post);
      }
      const roofPart = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.36, 4), roof);
      roofPart.position.y = 0.84;
      roofPart.rotation.y = Math.PI / 4;
      group.add(roofPart);
      const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.12, 6), material(0x514233));
      brazier.position.y = 0.77;
      group.add(brazier);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.19, 5), new THREE.MeshStandardMaterial({
        color: 0xffd166, emissive: 0xff8a24, emissiveIntensity: 0.55,
        roughness: 0.85, metalness: 0.02, flatShading: true
      }));
      flame.position.y = 0.91;
      flame.userData.flame = true;
      group.add(flame);
    }
    this.addCrest(group, tribe, type === 'town' ? 1.25 : 0.68, type === 'town' ? 0.8 : 0.55);
    group.children.filter((part) => part.isMesh).forEach((part) => {
      part.geometry.computeBoundingSphere();
      if (part.geometry.boundingSphere.radius <= 0.2) return;
      const edges = new THREE.EdgesGeometry(part.geometry, 32);
      const lines = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({
        color: 0xffedc3, transparent: true, opacity: 0.16, depthWrite: false
      }));
      part.add(lines);
    });
    group.traverse((part) => {
      if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; }
    });
    return group;
  }

  makeUnit(unit) {
    const group = new THREE.Group();
    const tribe = getTribe(unit.tribeId);
    const cloth = new THREE.MeshStandardMaterial({
      color: 0xffffff, ...this.tribeTexture(tribe), roughness: 0.85, metalness: 0.02, flatShading: true, bumpScale: 0.008
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.36, 6), cloth);
    const mounted = unit.type === 'knight' || ['Camel Archer', 'Ice Sled', 'Arcane Rider', 'Steppe Lancer', 'Sun Lancer'].includes(unit.type);
    if (mounted) {
      if (unit.type === 'Ice Sled') {
        const runners = texturedMaterial(0x8eb5bf, 'timber');
        for (const z of [-0.15, 0.15]) {
          const runner = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.035, 0.035), runners);
          runner.position.set(-0.04, 0.08, z);
          group.add(runner);
        }
        const sled = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.29), cloth);
        sled.position.set(-0.04, 0.19, 0);
        group.add(sled);
        for (const x of [-0.2, 0.15]) {
          const support = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.12, 0.035), wood);
          support.position.set(x, 0.13, 0);
          group.add(support);
        }
      } else {
        const mountMaterial = texturedMaterial(0x98704d, 'timber');
        const mount = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 5), mountMaterial);
        mount.scale.set(1.45, 0.8, 0.85);
        mount.position.set(-0.02, 0.27, 0);
        mount.castShadow = true;
        group.add(mount);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.28, 5), mountMaterial);
        neck.position.set(0.2, 0.4, 0);
        neck.rotation.z = -0.3;
        group.add(neck);
        if (unit.type === 'Camel Archer') {
          const hump = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.17, 5), mountMaterial);
          hump.position.set(-0.08, 0.43, 0);
          group.add(hump);
        }
        for (const [x, z] of [[-0.16, -0.1], [-0.16, 0.1], [0.13, -0.1], [0.13, 0.1]]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.22, 4), material(0x765537));
          leg.position.set(x, 0.12, z);
          group.add(leg);
        }
      }
    }
    body.position.y = mounted ? 0.53 : 0.25;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 7, 6), material(0xf0c69c));
    head.position.y = mounted ? 0.78 : 0.5;
    head.castShadow = true;
    group.add(head);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 5, 0, Math.PI * 2, 0, Math.PI / 2), material(tribe.primary));
    helmet.position.y = mounted ? 0.83 : 0.55;
    helmet.castShadow = true;
    group.add(helmet);
    this.addCrest(group, tribe, mounted ? 0.89 : 0.61, 0.42);
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.33), cloth);
    cape.position.set(-0.08, mounted ? 0.51 : 0.28, -0.14);
    cape.rotation.x = -0.12;
    group.add(cape);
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
    hpBack.position.set(0, mounted ? 1.13 : 0.79, 0);
    group.add(hpBack);
    const hp = new THREE.Mesh(new THREE.BoxGeometry(0.38 * Math.max(0, unit.hp / unit.maxHp), 0.025, 0.05), material(unit.team === 'blue' ? 0x6ddd91 : 0xff7972));
    hp.position.set(-0.19 + 0.38 * Math.max(0, unit.hp / unit.maxHp) / 2, mounted ? 1.14 : 0.8, 0.01);
    group.add(hp);
    group.userData.unit = unit.id;
    return group;
  }

  sync(event = {}) {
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
        this.unitPositions.set(child.userData.unit, child.position.clone());
        this.mapGroup.remove(child);
        disposeObject(child);
      }
    }
    this.state.units.forEach((unit) => {
      if (unit.team !== 'blue' && !this.state.isVisible(unit.x, unit.z)) return;
      const tile = this.state.getTile(unit.x, unit.z);
      const mesh = this.makeUnit(unit);
      const targetPosition = new THREE.Vector3(unit.x - this.center, (tile?.height ?? 0) + 0.08, unit.z - this.center);
      mesh.position.copy(this.unitPositions.get(unit.id) ?? targetPosition);
      mesh.userData.moveTarget = targetPosition;
      if (event.type === 'combat' && this.state.selected.x === unit.x && this.state.selected.z === unit.z) {
        const target = this.state.damageEvents[0];
        if (target) {
          mesh.userData.lungeDirection = new THREE.Vector3(target.x - unit.x, 0, target.z - unit.z).normalize();
          mesh.userData.lungeAt = performance.now();
        }
      }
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
    const time = now * 0.001;
    this.waterTexture.offset.set(time * 0.008, time * 0.004);
    this.fogMesh.position.set(Math.sin(time * 0.08) * 0.08, 0, Math.cos(time * 0.06) * 0.06);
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
    for (const group of this.sceneObjects.values()) {
      for (const building of group.children) {
        if (!building.userData.dynamicBuilding) continue;
        building.traverse((part) => {
          if (part.userData.banner) part.rotation.y = Math.sin(time * 2 + group.position.x) * 0.12;
          if (part.userData.windmill) part.rotation.z = time * 1.7;
          if (part.userData.flame) {
            const flicker = 1 + Math.sin(time * 17 + group.position.z) * 0.14;
            part.scale.set(flicker, flicker, flicker);
          }
        });
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.scene.traverse((object) => {
      if (object.isMesh || object.isLineSegments) {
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
