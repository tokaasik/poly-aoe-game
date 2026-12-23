import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TextureLoader } from 'three';
import { tribes } from '../tribes.js';

const modelPaths = [
  ...['water', 'grass', 'forest', 'mountain', 'berry'].map((id) => `tiles/${id}`),
  ...['forest', 'orchard', 'mine', 'food', 'wood', 'gold', 'stone', 'fog'].map((id) => `props/${id}`),
  ...['town', 'farm', 'lumber', 'mine', 'watchtower'].map((id) => `buildings/${id}`),
  ...['villager', 'warrior', 'archer', 'crossbowman', 'knight', 'trebuchet', ...tribes.map((tribe) => tribe.uniqueUnit.toLowerCase().replaceAll(' ', '-'))]
    .map((id) => `units/${id}`),
  ...['selection', 'move', 'attack'].map((id) => `effects/${id}`)
];
const textureNames = ['grass', 'water', 'sand', 'snow', 'stone', 'wood', 'berry'];
const textureForMaterial = {
  grass: 'grass', water: 'water', sand: 'sand', snow: 'snow',
  stone: 'stone', rock: 'stone', earth: 'sand', wood: 'wood',
  leaf: 'grass', leafLight: 'grass', berry: 'berry'
};

export class AssetManager {
  constructor(models, textures) {
    this.models = models;
    this.textures = textures;
  }

  static async load() {
    const gltfLoader = new GLTFLoader();
    const textureLoader = new TextureLoader();
    const [models, textures] = await Promise.all([
      Promise.all(modelPaths.map(async (path) => {
        const gltf = await gltfLoader.loadAsync(`/models/${path}.glb`);
        return [path, gltf.scene];
      })),
      Promise.all(textureNames.map(async (name) => {
        const texture = await textureLoader.loadAsync(`/textures/${name}.png`);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.magFilter = THREE.NearestFilter;
        texture.needsUpdate = true;
        return [name, texture];
      }))
    ]);
    const manager = new AssetManager(new Map(models), new Map(textures));
    manager.prepareModels();
    return manager;
  }

  prepareModels() {
    for (const [path, model] of [...this.models]) {
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const horizontalScale = Math.min(1, 0.94 / Math.max(size.x, size.z, 0.001));
      model.scale.multiplyScalar(horizontalScale);
      model.position.set(-center.x * horizontalScale, -bounds.min.y * horizontalScale, -center.z * horizontalScale);
      model.updateMatrixWorld(true);
      model.traverse((part) => {
        if (!part.isMesh) return;
        part.castShadow = true;
        part.receiveShadow = true;
        const materials = Array.isArray(part.material) ? part.material : [part.material];
        for (const material of materials) {
          const textureName = textureForMaterial[material.name];
          if (textureName) {
            material.map = this.textures.get(textureName);
            material.needsUpdate = true;
          }
        }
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
