import * as THREE from 'three';

const SIZE = 512;
const cache = new Map();
const palette = {
  grass: ['#4ade80', '#22c55e'],
  water: ['#22d3ee', '#0284c7'],
  stone: ['#94a3b8', '#cbd5e1'],
  timber: ['#9a6b45', '#c08457'],
  thatch: ['#f2cc72', '#d9a441']
};
const patternForSkin = {
  roman: 'brickwork', viking: 'scales', eastern: 'runes', desert: 'stripes',
  tropical: 'chevrons', forest: 'scales', royal: 'runes', obsidian: 'chevrons',
  sun: 'stripes', monk: 'brickwork', feathered: 'chevrons', steppe: 'stripes',
  ice: 'frost', arcane: 'runes', chitin: 'chitin'
};

function createCanvas() {
  const element = document.createElement('canvas');
  element.width = SIZE;
  element.height = SIZE;
  const context = element.getContext('2d');
  if (!context) throw new Error('Canvas 2D is required for procedural textures.');
  return [element, context];
}

function gradient(context, first, second, vertical = false) {
  const fill = vertical
    ? context.createLinearGradient(0, 0, 0, SIZE)
    : context.createLinearGradient(0, 0, SIZE, SIZE);
  fill.addColorStop(0, first);
  fill.addColorStop(1, second);
  context.fillStyle = fill;
  context.fillRect(0, 0, SIZE, SIZE);
}

function paintCloth(context, bump, primary, accent, skin) {
  gradient(context, primary, primary, true);
  context.fillStyle = accent;
  context.strokeStyle = accent;
  context.lineWidth = 7;
  const pattern = patternForSkin[skin] ?? 'scales';
  if (pattern === 'stripes') {
    for (let x = -SIZE; x < SIZE * 2; x += 64) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + SIZE, SIZE);
      context.stroke();
    }
  } else if (pattern === 'runes') {
    for (let y = 32; y < SIZE; y += 96) for (let x = 32; x < SIZE; x += 96) {
      context.beginPath();
      context.moveTo(x - 15, y - 25);
      context.lineTo(x + 12, y - 2);
      context.lineTo(x - 10, y + 18);
      context.lineTo(x + 17, y + 24);
      context.stroke();
    }
  } else if (pattern === 'brickwork') {
    for (let y = 0; y < SIZE; y += 80) {
      context.strokeRect(0, y, SIZE, 80);
      for (let x = y % 160 ? 0 : 48; x < SIZE; x += 112) context.strokeRect(x, y, 112, 80);
    }
  } else if (pattern === 'frost') {
    for (let y = 48; y < SIZE; y += 96) for (let x = 48; x < SIZE; x += 96) {
      context.beginPath();
      context.moveTo(x, y - 25);
      context.lineTo(x, y + 25);
      context.moveTo(x - 22, y - 13);
      context.lineTo(x + 22, y + 13);
      context.moveTo(x - 22, y + 13);
      context.lineTo(x + 22, y - 13);
      context.stroke();
    }
  } else {
    for (let y = 32; y < SIZE + 48; y += 72) for (let x = 32; x < SIZE + 48; x += 72) {
      context.beginPath();
      if (pattern === 'chitin') {
        context.moveTo(x, y + 22);
        context.lineTo(x + 24, y - 22);
        context.lineTo(x + 48, y + 22);
        context.closePath();
      } else if (pattern === 'chevrons') {
        context.moveTo(x - 20, y - 16);
        context.lineTo(x, y + 4);
        context.lineTo(x + 20, y - 16);
      } else {
        context.arc(x, y, 22, 0, Math.PI);
      }
      context.stroke();
    }
  }
  bump.fillStyle = '#808080';
  bump.fillRect(0, 0, SIZE, SIZE);
  bump.strokeStyle = '#929292';
  bump.lineWidth = 3;
  for (let y = 64; y < SIZE; y += 96) {
    bump.beginPath();
    bump.moveTo(0, y);
    bump.lineTo(SIZE, y);
    bump.stroke();
  }
}

function paintTexture(kind, context, bump, rough, primary, accent, skin) {
  const colors = palette[kind] ?? palette.grass;
  if (kind === 'grass') {
    context.fillStyle = '#22c55e';
    context.fillRect(0, 0, SIZE, 76);
    context.fillStyle = '#4ade80';
    context.fillRect(0, 0, SIZE, 27);
    context.fillStyle = '#92400e';
    context.fillRect(0, 76, SIZE, SIZE - 76);
    context.fillStyle = '#78350f';
    for (let y = 172; y < SIZE; y += 104) context.fillRect(0, y, SIZE, 52);
    context.fillStyle = 'rgba(255, 237, 213, .18)';
    context.fillRect(0, 76, SIZE, 8);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, SIZE, 76);
    bump.fillStyle = '#8a8a8a';
    bump.fillRect(0, 68, SIZE, 8);
    for (let y = 172; y < SIZE; y += 104) {
      bump.fillStyle = '#777';
      bump.fillRect(0, y, SIZE, 2);
    }
  } else if (kind === 'grassTop') {
    gradient(context, colors[0], colors[1], true);
    context.fillStyle = 'rgba(240, 253, 244, .5)';
    for (const [x, y, size] of [[52, 80, 9], [188, 147, 7], [370, 68, 8], [442, 286, 7], [111, 360, 8], [301, 423, 7]]) {
      context.beginPath();
      context.moveTo(x, y + size);
      context.lineTo(x - size, y - size);
      context.lineTo(x, y - size / 2);
      context.lineTo(x + size, y - size);
      context.closePath();
      context.fill();
    }
  } else if (kind === 'water') {
    gradient(context, colors[0], colors[1]);
    context.strokeStyle = 'rgba(224, 252, 254, .36)';
    context.lineWidth = 5;
    for (let row = 0; row < 5; row += 1) {
      const y = 52 + row * 102;
      for (let x = (row % 2) * 54; x < SIZE; x += 132) {
        context.beginPath();
        context.arc(x, y, 24, Math.PI * 1.08, Math.PI * 1.92);
        context.stroke();
      }
    }
    bump.strokeStyle = '#8a8a8a';
    bump.lineWidth = 5;
    for (let y = 60; y < SIZE; y += 102) {
      bump.beginPath();
      bump.arc(72, y, 24, Math.PI * 1.08, Math.PI * 1.92);
      bump.stroke();
    }
  } else if (kind === 'stone') {
    context.fillStyle = '#64748b';
    context.fillRect(0, 0, SIZE, SIZE);
    for (let row = 0; row < 8; row += 1) {
      const y = row * 64;
      const offset = row % 2 ? -48 : 0;
      for (let x = offset; x < SIZE; x += 128) {
        context.fillStyle = (row + Math.floor((x - offset) / 128)) % 2 ? '#94a3b8' : '#a8b4c3';
        context.fillRect(x + 4, y + 4, 120, 56);
        context.fillStyle = 'rgba(255,255,255,.2)';
        context.fillRect(x + 8, y + 8, 112, 4);
        context.fillStyle = 'rgba(51,65,85,.2)';
        context.fillRect(x + 8, y + 49, 112, 5);
      }
    }
    bump.fillStyle = '#828282';
    bump.fillRect(0, 0, SIZE, SIZE);
    bump.fillStyle = '#8b8b8b';
    for (let y = 0; y < SIZE; y += 64) bump.fillRect(0, y, SIZE, 3);
  } else if (kind === 'timber') {
    context.fillStyle = colors[0];
    context.fillRect(0, 0, SIZE, SIZE);
    for (let y = 0; y < SIZE; y += 84) {
      context.fillStyle = y % 168 ? '#a77850' : '#8b603f';
      context.fillRect(0, y + 3, SIZE, 78);
      context.fillStyle = 'rgba(255,255,255,.17)';
      context.fillRect(0, y + 7, SIZE, 3);
      context.fillStyle = 'rgba(68,41,24,.26)';
      context.fillRect(0, y + 75, SIZE, 4);
      for (let x = 40; x < SIZE; x += 128) {
        context.fillStyle = '#64452f';
        context.beginPath();
        context.arc(x, y + 42, 4, 0, Math.PI * 2);
        context.fill();
      }
    }
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, SIZE, SIZE);
    bump.fillStyle = '#858585';
    for (let y = 0; y < SIZE; y += 84) bump.fillRect(0, y + 3, SIZE, 3);
  } else if (kind === 'thatch') {
    gradient(context, colors[0], colors[1], true);
    for (let y = 16; y < SIZE; y += 32) {
      context.strokeStyle = y % 64 ? 'rgba(120, 83, 24, .26)' : 'rgba(255, 247, 204, .42)';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(SIZE, y + 7);
      context.stroke();
    }
  } else {
    paintCloth(context, bump, primary, accent, skin);
  }
  rough.fillStyle = kind === 'water' ? '#d6d6d6' : '#dadada';
  rough.fillRect(0, 0, SIZE, SIZE);
}

function makeTextureSet(kind, primary = '#668b53', accent = '#c9b36e', skin = '') {
  const key = `${kind}:${primary}:${accent}:${skin}`;
  if (cache.has(key)) return cache.get(key);

  const [colorCanvas, color] = createCanvas();
  const [bumpCanvas, bump] = createCanvas();
  const [roughnessCanvas, rough] = createCanvas();
  color.fillStyle = '#808080';
  color.fillRect(0, 0, SIZE, SIZE);
  bump.fillStyle = '#808080';
  bump.fillRect(0, 0, SIZE, SIZE);
  rough.fillStyle = '#dadada';
  rough.fillRect(0, 0, SIZE, SIZE);
  paintTexture(kind, color, bump, rough, primary, accent, skin);

  const createTexture = (image, colorSpace) => {
    const texture = new THREE.CanvasTexture(image);
    texture.colorSpace = colorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
  };
  const set = {
    map: createTexture(colorCanvas, THREE.SRGBColorSpace),
    bumpMap: createTexture(bumpCanvas, THREE.NoColorSpace),
    roughnessMap: createTexture(roughnessCanvas, THREE.NoColorSpace)
  };
  Object.defineProperty(set, 'dispose', {
    enumerable: false,
    value() {
      this.map.dispose();
      this.bumpMap.dispose();
      this.roughnessMap.dispose();
    }
  });
  cache.set(key, set);
  return set;
}

export function getMaterialTextures(kind) {
  return makeTextureSet(kind);
}

export function getFactionTextures(tribe) {
  return makeTextureSet('cloth', tribe.primary, tribe.accent, tribe.skin);
}
