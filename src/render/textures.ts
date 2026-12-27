import * as THREE from 'three';

export interface FacadePbrSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

// High-resolution procedural Japanese architectural facade (albedo + roughness + warm interior night glow)
export function createArchitecturalFacade(
  style: 'office' | 'residential' | 'industrial' | 'ua_glass',
  maxAnisotropy: number
): FacadePbrSet {
  const w = 512;
  const h = 512;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext('2d')!;

  // Matte concrete base roughness (~0.86 -> 220) and zero emission
  rctx.fillStyle = 'rgb(225,225,225)';
  rctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  if (style === 'ua_glass') {
    // Sleek high-contrast steel-and-glass Japanese university curtain wall (U.A. High School)
    ctx.fillStyle = '#e8edf2';
    ctx.fillRect(0, 0, w, h);

    const rows = 10;
    const cols = 8;
    const cw = w / cols;
    const ch = h / rows;

    for (let r = 0; r < rows; r++) {
      // Crisp bright travertine/concrete floor spandrel
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, r * ch, w, ch * 0.24);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, r * ch + ch * 0.24, w, 3);

      for (let c = 0; c < cols; c++) {
        const x = c * cw + 4;
        const y = r * ch + ch * 0.28;
        const ww = cw - 8;
        const wh = ch * 0.68;

        // Deep high-contrast cobalt sky-reflecting glass gradient
        const grad = ctx.createLinearGradient(x, y, x, y + wh);
        grad.addColorStop(0, '#133a63');
        grad.addColorStop(0.42, '#2d74b3');
        grad.addColorStop(0.54, '#0f2d4d');
        grad.addColorStop(1, '#091a2e');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, ww, wh);

        // Subtle interior ceiling/blinds variation
        if ((r * 5 + c * 3) % 4 === 0) {
          ctx.fillStyle = 'rgba(235, 242, 250, 0.14)';
          ctx.fillRect(x + 2, y + 2, ww - 4, wh * 0.45);
        }

        // Low roughness on glass panes (~0.12 -> 32)
        rctx.fillStyle = 'rgb(32,32,32)';
        rctx.fillRect(x, y, ww, wh);

        // Subtle warm classroom glow for selected windows
        if ((r * 7 + c * 11) % 3 === 0) {
          ectx.fillStyle = '#ffd994';
          ectx.fillRect(x + 2, y + 3, ww - 4, wh - 5);
        }
      }
    }
  } else if (style === 'office') {
    // High-contrast Tokyo/Hosu modern skyscraper facade
    ctx.fillStyle = '#bcc4cf';
    ctx.fillRect(0, 0, w, h);

    // Subtle concrete weathering grain
    for (let i = 0; i < 2400; i++) {
      const gx = Math.random() * w;
      const gy = Math.random() * h;
      const shade = 175 + Math.floor((Math.random() - 0.5) * 32);
      ctx.fillStyle = `rgba(${shade},${shade + 4},${shade + 9},0.28)`;
      ctx.fillRect(gx, gy, 2, 2);
    }

    const rows = 12;
    const cols = 8;
    const cw = w / cols;
    const ch = h / rows;

    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = '#5f6978';
      ctx.fillRect(0, r * ch, w, 3);
      for (let c = 0; c < cols; c++) {
        const x = c * cw + 5;
        const y = r * ch + 9;
        const ww = cw - 10;
        const wh = ch - 15;

        const g = ctx.createLinearGradient(x, y, x, y + wh);
        g.addColorStop(0, '#12263d');
        g.addColorStop(0.48, '#234a73');
        g.addColorStop(1, '#0b1826');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, ww, wh);

        // Dark aluminum window frame
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, ww, wh);

        rctx.fillStyle = 'rgb(36,36,36)';
        rctx.fillRect(x, y, ww, wh);

        const hash = (r * 13 + c * 7) % 11;
        if (hash < 4) {
          ectx.fillStyle = hash === 0 ? '#ffe4ad' : '#cfe5ff';
          ectx.fillRect(x + 2, y + 2, ww - 4, wh - 4);
        }
      }
    }
  } else if (style === 'residential') {
    // Crisp high-contrast Japanese apartment block ("Mansion")
    ctx.fillStyle = '#ded8cc';
    ctx.fillRect(0, 0, w, h);

    // Tile grid lines typical of Japanese apartment exteriors
    ctx.strokeStyle = 'rgba(50, 46, 42, 0.22)';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const rows = 8;
    const cols = 4;
    const cw = w / cols;
    const ch = h / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + 10;
        const y = r * ch + 10;
        const bw = cw - 20;
        const bh = ch - 16;

        // Deep recessed balcony shadow for architectural depth
        ctx.fillStyle = '#252a33';
        ctx.fillRect(x, y, bw, bh);

        // Sliding window glass
        ctx.fillStyle = '#142638';
        ctx.fillRect(x + 8, y + 4, bw - 16, bh * 0.62);
        rctx.fillStyle = 'rgb(38,38,38)';
        rctx.fillRect(x + 8, y + 4, bw - 16, bh * 0.62);

        // Bright sunlit concrete balcony parapet slab
        ctx.fillStyle = '#d4cec2';
        ctx.fillRect(x - 2, y + bh * 0.56, bw + 4, bh * 0.44);
        ctx.fillStyle = '#5c5952';
        ctx.fillRect(x - 2, y + bh * 0.54, bw + 4, 4);

        if ((r * 5 + c * 9) % 4 === 0) {
          ectx.fillStyle = '#ffdfa3';
          ectx.fillRect(x + 10, y + 6, bw - 20, bh * 0.44);
        }
      }
    }
  } else {
    // Kamino Ward weathered dark industrial corrugated steel & concrete
    ctx.fillStyle = '#3a414c';
    ctx.fillRect(0, 0, w, h);

    for (let x = 0; x < w; x += 12) {
      ctx.fillStyle = x % 24 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, 0, 6, h);
    }

    // Rust & grime streaks
    for (let i = 0; i < 65; i++) {
      const rx = Math.random() * w;
      const ry = Math.random() * h;
      ctx.fillStyle = 'rgba(110, 68, 46, 0.22)';
      ctx.fillRect(rx, ry, 4 + Math.random() * 14, 18 + Math.random() * 50);
    }

    // Narrow high industrial windows
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const x = c * (w / 6) + 12;
        const y = r * (h / 6) + 28;
        ctx.fillStyle = '#1e2631';
        ctx.fillRect(x, y, 56, 22);
        rctx.fillStyle = 'rgb(60,60,60)';
        rctx.fillRect(x, y, 56, 22);
        if ((r + c) % 4 === 0) {
          ectx.fillStyle = '#ff8a65';
          ectx.fillRect(x + 2, y + 2, 52, 18);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, emissiveMap };
}

// High-detail natural soil/grass/concrete surface detail texture + subtle normal/bump map
export function createGroundTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.7 + Math.random() * 2.4;
    const v = 228 + Math.floor((Math.random() - 0.5) * 38);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, r, r);

    const bv = 128 + Math.floor((Math.random() - 0.5) * 90);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, r, r);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(24, 24);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(24, 24);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

// Realistic weathered Japanese asphalt road texture with center dashed white line
export function createAsphaltRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1c2128';
  ctx.fillRect(0, 0, 256, 256);

  // Fine mineral asphalt speckle
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const s = 26 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${s},${s + 3},${s + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear tracks
  ctx.fillStyle = 'rgba(10,12,16,0.34)';
  ctx.fillRect(46, 0, 34, 256);
  ctx.fillRect(176, 0, 34, 256);

  // Crisp bright white shoulder lines
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillRect(12, 0, 7, 256);
  ctx.fillRect(237, 0, 7, 256);

  // Crisp dashed center highway line
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(123, 16, 10, 96);
  ctx.fillRect(123, 144, 10, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// Crisp Japanese urban stone-paver sidewalk & civic plaza texture
export function createCityPlazaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8cdd4';
  ctx.fillRect(0, 0, size, size);

  // Subtle interlocking urban stone tiles
  const tile = 32;
  for (let row = 0; row < size / tile; row++) {
    for (let col = 0; col < size / tile; col++) {
      const shade = 194 + (((row * 7 + col * 13) % 5) - 2) * 5;
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      const xOff = (row % 2) * (tile / 2);
      ctx.fillRect((col * tile + xOff) % size, row * tile, tile - 2, tile - 2);
    }
  }

  // Subtle grout joints
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.24)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y <= size; y += tile) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  for (let x = 0; x <= size; x += tile) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// Architectural brushed-metal emblem plate for U.A. entrance gate & city signs
export function createArchitecturalSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  textHex: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 192);

  // Subtle brushed metal horizontal sheen
  const sheen = ctx.createLinearGradient(0, 0, 512, 192);
  sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.fillStyle = textHex;
  ctx.font = '700 72px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 82);

  ctx.fillStyle = accentHex;
  ctx.font = '600 26px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
  ctx.fillText(subtitle, 256, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(8, 12, 20, 0.56)');
  grad.addColorStop(0.55, 'rgba(8, 12, 20, 0.22)');
  grad.addColorStop(1, 'rgba(8, 12, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyGradientTexture(
  topHex: string,
  midHex: string,
  horizonHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.42, midHex);
  grad.addColorStop(0.76, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowRingTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.49);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.48, 'rgba(255,255,255,0.88)');
  grad.addColorStop(0.76, 'rgba(255,255,255,0.32)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
