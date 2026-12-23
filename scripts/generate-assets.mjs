import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';

const root = path.resolve('public');
const materialDefs = {
  grass: [0.3, 0.69, 0.27, 1],
  water: [0.04, 0.52, 0.78, 1],
  sand: [0.83, 0.68, 0.39, 1],
  snow: [0.91, 0.95, 0.98, 1],
  stone: [0.44, 0.49, 0.5, 1],
  rock: [0.35, 0.4, 0.42, 1],
  earth: [0.37, 0.23, 0.13, 1],
  wood: [0.38, 0.23, 0.12, 1],
  leaf: [0.08, 0.43, 0.2, 1],
  leafLight: [0.2, 0.61, 0.27, 1],
  berry: [0.83, 0.12, 0.24, 1],
  gold: [0.92, 0.66, 0.12, 1],
  crystal: [0.29, 0.73, 0.81, 1],
  cloth: [0.72, 0.52, 0.32, 1],
  roof: [0.58, 0.23, 0.15, 1],
  TeamColor: [0.95, 0.95, 0.95, 1],
  snowCap: [0.98, 0.99, 1, 1],
  dark: [0.12, 0.15, 0.15, 1],
  highlight: [1, 0.82, 0.36, 0.72],
  move: [0.12, 0.85, 0.73, 0.62],
  attack: [1, 0.27, 0.28, 0.62],
  cloud: [0.96, 0.98, 1, 0.83]
};

function meshBuilder() {
  const parts = new Map();
  function face(material, points, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const vertices = parts.get(material) ?? { positions: [], normals: [], uvs: [], indices: [] };
    parts.set(material, vertices);
    const triangles = points.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
    for (const triangle of triangles) {
      const [a, b, c] = triangle.map((index) => points[index]);
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const normal = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0]
      ];
      const length = Math.hypot(...normal) || 1;
      const start = vertices.positions.length / 3;
      for (const index of triangle) {
        vertices.positions.push(...points[index]);
        vertices.normals.push(normal[0] / length, normal[1] / length, normal[2] / length);
        vertices.uvs.push(...uv[index]);
      }
      vertices.indices.push(start, start + 1, start + 2);
    }
  }
  function box(material, x, y, z, sx, sy, sz) {
    const x0 = x - sx / 2, x1 = x + sx / 2;
    const y0 = y - sy / 2, y1 = y + sy / 2;
    const z0 = z - sz / 2, z1 = z + sz / 2;
    face(material, [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]]);
    face(material, [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]]);
    face(material, [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]]);
    face(material, [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]]);
    face(material, [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]]);
    face(material, [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]]);
  }
  function cone(material, x, y, z, radius, height, sides = 6, topRadius = 0) {
    const low = [], high = [];
    for (let index = 0; index < sides; index += 1) {
      const angle = index * Math.PI * 2 / sides;
      low.push([x + Math.cos(angle) * radius, y - height / 2, z + Math.sin(angle) * radius]);
      high.push([x + Math.cos(angle) * topRadius, y + height / 2, z + Math.sin(angle) * topRadius]);
    }
    for (let index = 0; index < sides; index += 1) {
      const next = (index + 1) % sides;
      face(material, [low[index], low[next], high[next]]);
      face(material, [low[index], high[next], high[index]]);
      face(material, [[x,y-height/2,z], low[next], low[index]]);
    }
  }
  function cylinder(material, x, y, z, radius, height, sides = 7, topRadius = radius) {
    cone(material, x, y, z, radius, height, sides, topRadius);
  }
  function octa(material, x, y, z, size) {
    const top = [x, y + size, z], bottom = [x, y - size, z];
    const ring = [[x+size,y,z],[x,y,z+size],[x-size,y,z],[x,y,z-size]];
    for (let index = 0; index < 4; index += 1) {
      const next = (index + 1) % 4;
      face(material, [top, ring[index], ring[next]]);
      face(material, [bottom, ring[next], ring[index]]);
    }
  }
  return { parts, face, box, cone, cylinder, octa };
}

function packGlb(builder, name) {
  const materials = [...builder.parts.keys()];
  const binaryParts = [];
  const bufferViews = [];
  const accessors = [];
  const primitives = [];
  let byteOffset = 0;
  function append(data, componentType, type, target, bounds = null) {
    while (byteOffset % 4) { binaryParts.push(Buffer.from([0])); byteOffset += 1; }
    const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const view = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: buffer.byteLength, target });
    binaryParts.push(buffer);
    byteOffset += buffer.byteLength;
    const accessor = { bufferView: view, componentType, count: data.length / (type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : 3), type };
    if (bounds) Object.assign(accessor, bounds);
    accessors.push(accessor);
    return accessors.length - 1;
  }
  for (const [material, data] of builder.parts) {
    const positions = new Float32Array(data.positions);
    const normals = new Float32Array(data.normals);
    const uvs = new Float32Array(data.uvs);
    const indices = new Uint32Array(data.indices);
    const mins = [Infinity, Infinity, Infinity], maxs = [-Infinity, -Infinity, -Infinity];
    for (let index = 0; index < positions.length; index += 3) for (let axis = 0; axis < 3; axis += 1) {
      mins[axis] = Math.min(mins[axis], positions[index + axis]);
      maxs[axis] = Math.max(maxs[axis], positions[index + axis]);
    }
    primitives.push({
      attributes: {
        POSITION: append(positions, 5126, 'VEC3', 34962, { min: mins, max: maxs }),
        NORMAL: append(normals, 5126, 'VEC3', 34962),
        TEXCOORD_0: append(uvs, 5126, 'VEC2', 34962)
      },
      indices: append(indices, 5125, 'SCALAR', 34963),
      material: materials.indexOf(material)
    });
  }
  const gltf = {
    asset: { version: '2.0', generator: 'Kingdoms asset packer' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives }],
    materials: materials.map((material) => ({
      name: material,
      pbrMetallicRoughness: {
        baseColorFactor: materialDefs[material] ?? [0.7, 0.7, 0.7, 1],
        metallicFactor: material === 'gold' ? 0.32 : 0.02,
        roughnessFactor: material === 'gold' ? 0.46 : 0.84
      },
      alphaMode: materialDefs[material]?.[3] < 1 ? 'BLEND' : 'OPAQUE',
      doubleSided: true
    })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: byteOffset }]
  };
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonPadding = (4 - json.length % 4) % 4;
  const paddedJson = Buffer.concat([json, Buffer.alloc(jsonPadding, 0x20)]);
  const binary = Buffer.concat(binaryParts);
  const binPadding = (4 - binary.length % 4) % 4;
  const paddedBinary = Buffer.concat([binary, Buffer.alloc(binPadding)]);
  const totalLength = 12 + 8 + paddedJson.length + 8 + paddedBinary.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(paddedJson.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(paddedBinary.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, paddedJson, binHeader, paddedBinary]);
}

function tileModel(type) {
  const builder = meshBuilder();
  const top = type === 'water' ? 'water' : type === 'mountain' ? 'stone' : 'grass';
  builder.box('earth', 0, 0.12, 0, 0.98, 0.24, 0.98);
  builder.box(top, 0, 0.255, 0, 0.96, 0.05, 0.96);
  if (type === 'mountain') {
    builder.cone('rock', -0.13, 0.65, 0.02, 0.32, 0.78, 5);
    builder.cone('rock', 0.17, 0.57, -0.16, 0.24, 0.61, 5);
    builder.cone('rock', 0.19, 0.55, 0.19, 0.23, 0.58, 5);
    builder.cone('snowCap', -0.13, 0.98, 0.02, 0.15, 0.12, 5);
    builder.cone('snowCap', 0.17, 0.81, -0.16, 0.11, 0.1, 5);
    builder.cone('snowCap', 0.19, 0.8, 0.19, 0.1, 0.1, 5);
  }
  return builder;
}

function treeCluster() {
  const builder = meshBuilder();
  for (let index = 0; index < 7; index += 1) {
    const angle = index * 2.4, x = Math.cos(angle) * (index ? 0.26 : 0);
    const z = Math.sin(angle) * (index ? 0.25 : 0);
    const height = 0.82 + (index % 3) * 0.08;
    builder.cylinder('wood', x, height * 0.2, z, 0.045, height * 0.42, 5, 0.035);
    for (let tier = 0; tier < 3; tier += 1) {
      builder.cone(tier === 1 ? 'leafLight' : 'leaf', x, height * (0.38 + tier * 0.22), z, 0.22 - tier * 0.035, height * 0.47, 6);
    }
  }
  return builder;
}

function orchard() {
  const builder = meshBuilder();
  for (let index = 0; index < 7; index += 1) {
    const angle = index * Math.PI * 2 / 7;
    const x = Math.cos(angle) * 0.25, z = Math.sin(angle) * 0.24;
    builder.octa('leafLight', x, 0.18, z, 0.16);
    for (let berry = 0; berry < 3; berry += 1) {
      const offset = berry * 2.1;
      builder.octa('berry', x + Math.cos(offset) * 0.1, 0.25 + (berry % 2) * 0.03, z + Math.sin(offset) * 0.1, 0.035);
    }
  }
  return builder;
}

function mineProp() {
  const builder = meshBuilder();
  builder.cone('rock', -0.15, 0.24, 0, 0.26, 0.48, 5);
  builder.cone('stone', 0.16, 0.2, 0.06, 0.21, 0.4, 5);
  builder.octa('gold', 0.03, 0.35, -0.11, 0.16);
  builder.octa('crystal', 0.25, 0.39, 0.16, 0.14);
  builder.octa('gold', -0.27, 0.2, -0.2, 0.09);
  return builder;
}

function resourceProp(type) {
  const builder = meshBuilder();
  if (type === 'food') {
    for (let index = 0; index < 5; index += 1) builder.octa(index % 2 ? 'berry' : 'gold', (index - 2) * 0.12, 0.12, (index % 2) * 0.12, 0.08);
  } else if (type === 'wood') {
    for (let index = 0; index < 4; index += 1) builder.cylinder('wood', 0, 0.1 + index * 0.09, (index - 1.5) * 0.12, 0.07, 0.47, 6);
  } else if (type === 'gold') {
    for (let index = 0; index < 5; index += 1) builder.octa('gold', (index % 3 - 1) * 0.17, 0.16 + (index % 2) * 0.13, (Math.floor(index / 3) - 0.5) * 0.2, 0.16);
  } else {
    for (let index = 0; index < 5; index += 1) builder.box('stone', (index % 3 - 1) * 0.16, 0.12, (Math.floor(index / 3) - 0.5) * 0.2, 0.22, 0.22, 0.2);
  }
  return builder;
}

function building(type) {
  const builder = meshBuilder();
  const tintRoof = (x, y, z, radius, height) => builder.cone('TeamColor', x, y, z, radius, height, 4);
  if (type === 'town') {
    builder.box('stone', 0, 0.26, 0, 0.64, 0.5, 0.64);
    builder.box('stone', 0, 0.62, 0, 0.47, 0.27, 0.48);
    tintRoof(0, 0.86, 0, 0.4, 0.28);
    builder.cylinder('stone', 0.23, 0.89, -0.2, 0.13, 0.52, 6, 0.16);
    tintRoof(0.23, 1.24, -0.2, 0.2, 0.26);
    builder.box('wood', 0, 0.16, 0.33, 0.22, 0.3, 0.04);
    builder.box('TeamColor', -0.2, 1.36, -0.22, 0.28, 0.22, 0.035);
    for (const [x,z] of [[-0.25,-0.31],[0.25,-0.31],[-0.31,0.24],[0.31,0.24]]) builder.box('wood', x, 0.27, z, 0.05, 0.48, 0.05);
  } else if (type === 'farm') {
    builder.box('wood', 0, 0.035, 0, 0.75, 0.07, 0.61);
    for (let row = 0; row < 4; row += 1) builder.box(row % 2 ? 'gold' : 'leafLight', 0, 0.1, (row - 1.5) * 0.13, 0.64, 0.07, 0.035);
    builder.cylinder('wood', 0.25, 0.32, -0.2, 0.04, 0.45, 5);
    builder.box('TeamColor', 0.25, 0.49, -0.2, 0.44, 0.055, 0.035);
  } else if (type === 'lumber') {
    for (let index = 0; index < 4; index += 1) builder.cylinder('wood', 0, 0.1 + index * 0.1, (index - 1.5) * 0.13, 0.075, 0.6, 7);
    builder.box('wood', -0.28, 0.22, -0.13, 0.045, 0.42, 0.045);
    tintRoof(-0.1, 0.55, -0.1, 0.32, 0.23);
    builder.box('TeamColor', 0.28, 0.12, 0.22, 0.23, 0.11, 0.18);
  } else if (type === 'mine') {
    builder.box('dark', 0, 0.18, 0.17, 0.44, 0.35, 0.12);
    builder.box('stone', 0, 0.4, 0.17, 0.54, 0.11, 0.19);
    builder.box('TeamColor', 0, 0.47, 0.18, 0.28, 0.045, 0.035);
    builder.cone('rock', -0.21, 0.26, -0.12, 0.26, 0.5, 5);
    builder.octa('gold', 0.24, 0.25, -0.18, 0.15);
    builder.octa('crystal', 0.08, 0.31, -0.26, 0.12);
  } else {
    builder.box('stone', 0, 0.65, 0, 0.62, 0.1, 0.62);
    for (const [x,z] of [[-0.24,-0.24],[0.24,-0.24],[-0.24,0.24],[0.24,0.24]]) builder.cylinder('wood', x, 0.37, z, 0.04, 0.66, 5);
    tintRoof(0, 0.88, 0, 0.38, 0.34);
    builder.cylinder('dark', 0, 0.77, 0, 0.1, 0.1, 6);
    builder.cone('gold', 0, 0.94, 0, 0.09, 0.21, 5);
  }
  return builder;
}

function unit(type) {
  const builder = meshBuilder();
  const boat = type === 'War Canoe';
  if (boat) {
    builder.cone('wood', 0, 0.14, 0, 0.38, 0.28, 5, 0.03);
    builder.box('TeamColor', 0, 0.26, 0, 0.07, 0.45, 0.04);
    builder.cone('cloth', 0.12, 0.36, 0, 0.2, 0.24, 4);
    return builder;
  }
  const mounted = ['knight','Camel Archer','Dread Knight','Sun Lancer','Steppe Lancer','Arcane Rider','Ice Sled'].includes(type);
  if (type === 'Ice Sled') {
    builder.box('wood', 0, 0.13, 0, 0.48, 0.1, 0.36);
    for (const z of [-0.17,0.17]) builder.box('gold', 0, 0.06, z, 0.65, 0.035, 0.035);
  } else if (mounted) {
    builder.octa(type === 'Dread Knight' ? 'dark' : 'wood', -0.02, 0.25, 0, 0.23);
    builder.cylinder('wood', 0.21, 0.36, 0, 0.09, 0.28, 5, 0.06);
    for (const [x,z] of [[-0.16,-0.12],[-0.16,0.12],[0.14,-0.12],[0.14,0.12]]) builder.cylinder('wood', x, 0.11, z, 0.03, 0.22, 4);
  } else {
    builder.cylinder('wood', 0, 0.22, 0, 0.16, 0.38, 6, 0.12);
  }
  const baseY = mounted ? 0.51 : 0.48;
  builder.cylinder('TeamColor', 0, baseY, 0, 0.15, 0.34, 6, 0.11);
  builder.octa('cloth', 0, baseY + 0.28, 0, 0.11);
  builder.cone('TeamColor', 0, baseY + 0.39, 0, 0.13, 0.12, 6);
  builder.box('TeamColor', -0.08, baseY - 0.13, -0.14, 0.24, 0.32, 0.035);
  if (['archer','crossbowman','Longbowman','Chu-Ko-Nu','Camel Archer'].includes(type)) {
    builder.cone('wood', 0.2, 0.34, 0, 0.14, 0.36, 8, 0.14);
    builder.box('wood', 0.2, 0.36, 0, 0.3, 0.035, 0.035);
  } else if (type === 'trebuchet') {
    builder.box('wood', 0, 0.16, 0, 0.45, 0.12, 0.34);
    builder.box('wood', 0.08, 0.5, 0, 0.06, 0.72, 0.07);
    builder.box('gold', 0.13, 0.77, 0, 0.16, 0.11, 0.12);
  } else {
    builder.cylinder(type === 'Legionary' || type === 'warrior' ? 'gold' : 'wood', 0.2, 0.38, 0, 0.025, 0.47, 5);
    builder.box('TeamColor', -0.17, 0.31, 0.04, 0.1, 0.23, 0.045);
  }
  if (type === 'Camel Archer') builder.cone('wood', -0.04, 0.47, 0, 0.1, 0.17, 5);
  return builder;
}

function effect(kind) {
  const builder = meshBuilder();
  const color = kind === 'selection' ? 'highlight' : kind;
  builder.box(color, 0, 0.015, 0, 0.9, 0.025, 0.9);
  return builder;
}

const uniqueUnits = [
  'Legionary','Berserker','Chu-Ko-Nu','Camel Archer','War Canoe','Longbowman',
  'Royal Guard','Dread Knight','Sun Lancer','Warrior Monk','Jaguar Warrior',
  'Steppe Lancer','Ice Sled','Arcane Rider','Chitin Brute'
];
const assets = [
  ...['water','grass','forest','mountain','berry'].map((id) => [`models/tiles/${id}.glb`, () => tileModel(id)]),
  ...[['forest', treeCluster],['orchard', orchard],['mine', mineProp], ...['food','wood','gold','stone'].map((id) => [id, () => resourceProp(id)]), ['fog', () => {
    const builder = meshBuilder();
    builder.octa('cloud', -0.14, 0, 0, 0.26);
    builder.octa('cloud', 0.13, 0.02, 0.04, 0.31);
    builder.octa('cloud', 0, -0.01, -0.17, 0.23);
    return builder;
  }]].map(([id, make]) => [`models/props/${id}.glb`, make]),
  ...['town','farm','lumber','mine','watchtower'].map((id) => [`models/buildings/${id}.glb`, () => building(id)]),
  ...['villager','warrior','archer','crossbowman','knight','trebuchet', ...uniqueUnits].map((id) => [`models/units/${id.toLowerCase().replaceAll(' ','-')}.glb`, () => unit(id)]),
  ...['selection','move','attack'].map((id) => [`models/effects/${id}.glb`, () => effect(id)])
];

async function writeTexture(name, palette) {
  const png = new PNG({ width: 512, height: 512 });
  const cell = 64;
  for (let y = 0; y < png.height; y += 1) for (let x = 0; x < png.width; x += 1) {
    const column = Math.floor(x / cell), row = Math.floor(y / cell);
    const localX = (x % cell) / cell, localY = (y % cell) / cell;
    const upper = (row + column) % 2 === 0 ? localY < localX : localX + localY < 1;
    const color = palette[(row * 7 + column * 3 + Number(upper)) % palette.length];
    const edge = Math.min(x, y, 511 - x, 511 - y);
    const bevel = Math.min(1, 0.66 + edge / 36);
    const facet = 0.9 + ((row * 11 + column * 5 + Number(upper)) % 5) * 0.035;
    const offset = (y * png.width + x) * 4;
    for (let channel = 0; channel < 3; channel += 1) png.data[offset + channel] = Math.round(color[channel] * bevel * facet);
    png.data[offset + 3] = 255;
  }
  await writeFile(path.join(root, 'textures', `${name}.png`), PNG.sync.write(png));
}

await Promise.all([
  mkdir(path.join(root, 'textures'), { recursive: true }),
  ...['tiles','props','buildings','units','effects'].map((folder) => mkdir(path.join(root, 'models', folder), { recursive: true }))
]);
for (const [file, make] of assets) {
  const builder = make();
  await writeFile(path.join(root, file), packGlb(builder, path.basename(file, '.glb')));
}
const palettes = {
  grass: [[137,206,79],[103,190,69],[75,170,60],[163,218,91]],
  water: [[49,194,210],[22,150,195],[10,102,169],[77,214,218]],
  sand: [[239,207,130],[224,181,95],[246,220,157],[214,166,85]],
  snow: [[246,251,255],[219,236,246],[199,222,239],[255,255,255]],
  stone: [[163,177,181],[130,148,154],[191,199,197],[110,127,133]],
  wood: [[165,112,67],[128,80,45],[189,137,85],[106,68,41]],
  berry: [[79,167,75],[39,125,66],[217,45,65],[245,180,70]]
};
for (const [name, palette] of Object.entries(palettes)) await writeTexture(name, palette);
console.log(`Generated ${assets.length} GLB models and ${Object.keys(palettes).length} PNG textures.`);
