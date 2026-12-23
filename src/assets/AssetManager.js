import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const modelPaths = [
  ...['water', 'grass'].map((id) => `tiles/${id}`),
  'props/fog',
  ...[
    'tree_oak', 'tree_pineTallA', 'rock_largeA', 'rock_tallA', 'stone_tallA',
    'rock_smallA', 'stump_old', 'log', 'orchard', 'crops_wheatStageA',
    'platform_grass', 'platform_beach', 'ground_pathTile'
  ].map((id) => `props/${id}`),
  ...['town', 'farm', 'lumber', 'mine'].map((id) => `buildings/${id}`),
  ...['villager', 'warrior', 'archer', 'knight', 'trebuchet', 'war-canoe']
    .map((id) => `units/${id}`),
  ...['selection', 'move', 'attack'].map((id) => `effects/${id}`)
];
const propWidths = new Map([
  ['props/tree_oak', 0.82], ['props/tree_pineTallA', 0.58],
  ['props/rock_largeA', 0.68],
  ['props/rock_tallA', 0.62], ['props/stone_tallA', 0.62], ['props/rock_smallA', 0.36],
  ['props/stump_old', 0.42], ['props/log', 0.52], ['props/orchard', 0.64],
  ['props/crops_wheatStageA', 0.48],
  ['props/platform_grass', 0.98], ['props/platform_beach', 0.98], ['props/ground_pathTile', 0.94]
]);

export class AssetManager {
  constructor(models) {
    this.models = models;
  }

  static async load(onProgress) {
    const manager = new THREE.LoadingManager();
    manager.onProgress = (url, loaded, total) => onProgress?.({ url, loaded, total, progress: loaded / total });
    const gltfLoader = new GLTFLoader(manager);
    const models = await Promise.all(modelPaths.map(async (path) => {
      const gltf = await gltfLoader.loadAsync(`/models/${path}.glb`);
      return [path, gltf.scene];
    }));
    const assets = new AssetManager(new Map(models));
    assets.prepareModels();
    return assets;
  }

  prepareModels() {
    for (const [path, model] of [...this.models]) {
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const propWidth = propWidths.get(path);
      const horizontalScale = propWidth
        ? Math.min(propWidth / Math.max(size.x, size.z, 0.001), 1.8)
        : Math.min(1, 0.94 / Math.max(size.x, size.z, 0.001));
      model.scale.multiplyScalar(horizontalScale);
      model.position.set(-center.x * horizontalScale, -bounds.min.y * horizontalScale, -center.z * horizontalScale);
      model.updateMatrixWorld(true);
      model.traverse((part) => {
        if (!part.isMesh) return;
        part.castShadow = true;
        part.receiveShadow = true;
      });
      const pivot = new THREE.Group();
      pivot.add(model);
      this.models.set(path, pivot);
    }
  }

  clone(path, teamColor) {
    const original = this.models.get(path);
    if (!original) throw new Error(`Missing 3D asset: ${path}`);
    const model = original.clone(true);
    model.traverse((part) => {
      if (!part.isMesh) return;
      part.castShadow = true;
      part.receiveShadow = true;
      const cloneMaterial = (source) => {
        const material = source.clone();
        if (material.name === 'TeamColor' && teamColor) material.color.set(teamColor);
        return material;
      };
      part.material = Array.isArray(part.material)
        ? part.material.map(cloneMaterial)
        : cloneMaterial(part.material);
    });
    return model;
  }
}
