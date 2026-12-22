import * as THREE from 'three';

const SIZE = 512;
const cache = new Map();
const patternForSkin = {
  roman: 'brickwork', viking: 'scales', eastern: 'runes', desert: 'stripes',
  tropical: 'camo', forest: 'scales', royal: 'runes', obsidian: 'camo',
  sun: 'stripes', monk: 'brickwork', feathered: 'scales', steppe: 'stripes',
  ice: 'frost', arcane: 'runes', chitin: 'chitin'
};

function canvas() {
  const element = document.createElement('canvas');
  element.width = SIZE;
  element.height = SIZE;
  const context = element.getContext('2d');
  if (!context) throw new Error('Canvas 2D is required for procedural textures.');
  return [element, context];
}

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function makeTextureSet(kind, primary = '#668b53', accent = '#c9b36e', skin = '') {
  const key = `${kind}:${primary}:${accent}:${skin}`;
  if (cache.has(key)) return cache.get(key);

  const [colorCanvas, ctx] = canvas();
  const [bumpCanvas, bump] = canvas();
  const [roughnessCanvas, rough] = canvas();
  const random = seeded([...key].reduce((sum, char) => sum + char.charCodeAt(0), 0));
  const fills = {
    grass: ['#759e4e', '#8eb75d', '#547a42'],
    grassTop: ['#759e4e', '#8eb75d', '#547a42'],
    water: ['#287f98', '#48a7b0', '#195d79'],
    stone: ['#85877b', '#a7a392', '#5f625c'],
    timber: ['#795338', '#a4774d', '#503a2b'],
    thatch: ['#b7954a', '#d6ba69', '#8d7138'],
    cloth: [primary, accent, '#f2dba1']
  };
  const palette = fills[kind] ?? fills.grass;
  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, SIZE, SIZE);
  bump.fillStyle = '#777';
  bump.fillRect(0, 0, SIZE, SIZE);
  rough.fillStyle = kind === 'water' ? '#454545' : '#d0d0d0';
  rough.fillRect(0, 0, SIZE, SIZE);

  if (kind === 'grass' || kind === 'grassTop') {
    const soilY = 335;
    if (kind === 'grass') {
      const strata = ['#76533a', '#9a7049', '#624a39'];
      ctx.fillStyle = '#425f38';
      ctx.fillRect(0, soilY, SIZE, SIZE - soilY);
      bump.fillStyle = '#444';
      bump.fillRect(0, soilY, SIZE, SIZE - soilY);
      for (let layer = 0; layer < 5; layer += 1) {
        const y = soilY + layer * 37;
        ctx.fillStyle = strata[layer % strata.length];
        bump.fillStyle = ['#777', '#999', '#555'][layer % 3];
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= SIZE; x += 64) ctx.lineTo(x, y + (random() - 0.5) * 18);
        ctx.lineTo(SIZE, SIZE);
        ctx.lineTo(0, SIZE);
        ctx.fill();
      }
    }
    for (let i = 0; i < 1700; i += 1) {
      const x = random() * SIZE;
      const y = random() * soilY;
      const color = palette[Math.floor(random() * palette.length)];
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.28 + random() * 0.48;
      ctx.lineWidth = 1 + random() * 2;
      ctx.beginPath();
      ctx.moveTo(x, y + 5);
      ctx.lineTo(x + (random() - 0.5) * 8, y - 2 - random() * 9);
      ctx.stroke();
      bump.strokeStyle = random() > 0.5 ? '#aaa' : '#555';
      bump.beginPath();
      bump.moveTo(x, y + 5);
      bump.lineTo(x + 2, y - 8);
      bump.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 28; i += 1) {
      const x = random() * SIZE;
      const y = random() * (soilY - 15);
      ctx.fillStyle = i % 2 ? '#f5d777' : '#e78b79';
      ctx.beginPath();
      ctx.arc(x, y, 2 + random() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'water') {
    const gradient = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    gradient.addColorStop(0, '#59b9b8');
    gradient.addColorStop(0.5, '#287f9d');
    gradient.addColorStop(1, '#1b6483');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let y = 12; y < SIZE; y += 28) {
      ctx.strokeStyle = y % 3 ? 'rgba(193,242,220,.28)' : 'rgba(227,249,216,.48)';
      ctx.lineWidth = y % 3 ? 2 : 4;
      for (let x = random() * 30; x < SIZE; x += 64 + random() * 45) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 17, y - 8, x + 34, y);
        ctx.quadraticCurveTo(x + 50, y + 8, x + 64, y);
        ctx.stroke();
      }
    }
    const foam = ctx.createRadialGradient(0, 0, 8, 0, 0, 115);
    foam.addColorStop(0, 'rgba(240,255,227,.23)');
    foam.addColorStop(1, 'rgba(240,255,227,0)');
    ctx.fillStyle = foam;
    ctx.fillRect(0, 0, SIZE, SIZE);
    rough.fillStyle = '#303030';
    rough.fillRect(0, 0, SIZE, SIZE);
    for (let y = 0; y < SIZE; y += 15) {
      rough.fillStyle = y % 3 ? '#626262' : '#171717';
      rough.fillRect(0, y, SIZE, 2);
    }
  } else if (kind === 'stone') {
    ctx.fillStyle = '#554f45';
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let row = 0; row < 8; row += 1) {
      const y = row * 64;
      let x = row % 2 ? -42 : 0;
      while (x < SIZE) {
        const width = 72 + random() * 35;
        const shade = palette[Math.floor(random() * palette.length)];
        ctx.fillStyle = shade;
        ctx.fillRect(x + 3, y + 3, width - 6, 58);
        ctx.fillStyle = 'rgba(255,255,255,.12)';
        ctx.fillRect(x + 5, y + 5, width - 10, 3);
        ctx.fillStyle = 'rgba(25,24,21,.18)';
        ctx.fillRect(x + 5, y + 52, width - 10, 4);
        bump.fillStyle = '#777';
        bump.fillRect(x + 3, y + 3, width - 6, 58);
        bump.fillStyle = '#333';
        bump.fillRect(x, y, width, 4);
        rough.fillStyle = '#b8b8b8';
        rough.fillRect(x + 3, y + 3, width - 6, 58);
        x += width;
      }
    }
  } else if (kind === 'timber' || kind === 'thatch') {
    for (let y = 0; y < SIZE; y += kind === 'timber' ? 70 : 20) {
      const height = kind === 'timber' ? 66 : 16;
      ctx.fillStyle = palette[Math.floor(random() * palette.length)];
      ctx.fillRect(0, y + 2, SIZE, height);
      bump.fillStyle = kind === 'timber' ? '#898989' : '#777';
      bump.fillRect(0, y + 2, SIZE, height);
      rough.fillStyle = kind === 'thatch' ? '#dedede' : '#b0b0b0';
      rough.fillRect(0, y + 2, SIZE, height);
      for (let line = 0; line < (kind === 'timber' ? 9 : 4); line += 1) {
        const yy = y + 7 + line * (kind === 'timber' ? 7 : 4);
        ctx.strokeStyle = kind === 'timber' ? 'rgba(42,27,18,.33)' : 'rgba(80,56,20,.4)';
        ctx.lineWidth = line % 3 ? 1 : 2;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.bezierCurveTo(120, yy - 3, 300, yy + 3, SIZE, yy - 1);
        ctx.stroke();
      }
      if (kind === 'timber') {
        for (let x = 22; x < SIZE; x += 96) {
          ctx.fillStyle = '#302c29';
          ctx.beginPath();
          ctx.arc(x, y + 34, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#dbb977';
          ctx.beginPath();
          ctx.arc(x - 1, y + 33, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else {
    const pattern = patternForSkin[skin] ?? 'scales';
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = 5;
    if (pattern === 'stripes') {
      for (let x = -SIZE; x < SIZE * 2; x += 48) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + SIZE, SIZE); ctx.stroke();
      }
    } else if (pattern === 'runes') {
      for (let y = 18; y < SIZE; y += 64) for (let x = 18; x < SIZE; x += 64) {
        ctx.beginPath(); ctx.moveTo(x - 10, y - 18); ctx.lineTo(x + 8, y - 3); ctx.lineTo(x - 7, y + 15); ctx.lineTo(x + 12, y + 18); ctx.stroke();
      }
    } else if (pattern === 'brickwork') {
      for (let y = 0; y < SIZE; y += 64) {
        ctx.strokeRect(0, y, SIZE, 64);
        for (let x = y % 128 ? 0 : 48; x < SIZE; x += 96) ctx.strokeRect(x, y, 96, 64);
      }
    } else if (pattern === 'frost') {
      for (let y = 32; y < SIZE; y += 80) for (let x = 32; x < SIZE; x += 80) {
        ctx.beginPath(); ctx.moveTo(x, y - 23); ctx.lineTo(x, y + 23); ctx.moveTo(x - 20, y - 12); ctx.lineTo(x + 20, y + 12); ctx.moveTo(x - 20, y + 12); ctx.lineTo(x + 20, y - 12); ctx.stroke();
      }
    } else {
      for (let y = 24; y < SIZE + 40; y += 52) for (let x = (y % 2) * 24; x < SIZE + 40; x += 48) {
        ctx.beginPath();
        if (pattern === 'chitin') {
          ctx.moveTo(x, y + 22); ctx.lineTo(x + 22, y - 18); ctx.lineTo(x + 44, y + 22); ctx.closePath();
        } else {
          ctx.arc(x, y, 18, 0, Math.PI);
        }
        ctx.stroke();
      }
    }
    bump.fillStyle = '#626262';
    bump.fillRect(0, 0, SIZE, SIZE);
    bump.strokeStyle = '#b0b0b0';
    bump.lineWidth = 7;
    bump.drawImage(colorCanvas, 0, 0);
    rough.fillStyle = '#c0c0c0';
    rough.fillRect(0, 0, SIZE, SIZE);
  }

  if (kind !== 'cloth') {
    for (let i = 0; i < 1200; i += 1) {
      const x = random() * SIZE;
      const y = random() * SIZE;
      ctx.fillStyle = random() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(15,20,15,.08)';
      ctx.fillRect(x, y, 1 + random() * 3, 1 + random() * 3);
    }
  }
  const texture = (image, colorSpace) => {
    const result = new THREE.CanvasTexture(image);
    result.colorSpace = colorSpace;
    result.wrapS = result.wrapT = THREE.RepeatWrapping;
    result.repeat.set(1, 1);
    result.anisotropy = 8;
    result.needsUpdate = true;
    return result;
  };
  const set = {
    map: texture(colorCanvas, THREE.SRGBColorSpace),
    bumpMap: texture(bumpCanvas, THREE.NoColorSpace),
    roughnessMap: texture(roughnessCanvas, THREE.NoColorSpace)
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
