import * as THREE from 'three';
import type { CustomAppearance } from '../sim/types';

export interface FaceSpec {
  skin: string;
  eyeColor: string;
  eyeStyle?: 'normal' | 'allmight' | 'sharp' | 'big' | 'tired' | 'frog' | 'cat' | 'mirio' | 'blackSclera' | 'glow' | 'maskSlit';
  rightEyeColor?: string;
  brows?: string;
  mouth?: 'smile' | 'grin' | 'smirk' | 'serious' | 'shark' | 'fang' | 'frog' | 'lipstick' | 'none';
  freckles?: boolean;
  blush?: boolean;
  scar?: 'todoroki' | 'kirishima' | 'dabi' | 'shigaraki' | 'nezu' | 'muscular' | 'custom_eye' | 'custom_burn';
  mask?:
    | 'bakugo'
    | 'shoji'
    | 'midnight'
    | 'edgeshot'
    | 'mt_lady'
    | 'fat_gum'
    | 'stain'
    | 'twice'
    | 'compress'
    | 'afo'
    | 'overhaul'
    | 'kamui'
    | 'best_jeanist'
    | 'custom_domino'
    | 'custom_visor'
    | 'custom_half';
  glasses?: 'iida' | 'mic' | 'hawks' | 'gran_torino' | 'round';
  beard?: 'endeavor' | 'stubble' | 'mic';
  eyebags?: boolean;
  accentColor?: string;
}

const faceTexCache = new Map<string, THREE.CanvasTexture>();

export const ICONIC_FACE_SPECS: Record<string, FaceSpec> = {
  // === CLASS 1-A (ALL 20) ===
  deku: { skin: '#f5ccb0', eyeColor: '#16a34a', eyeStyle: 'big', brows: '#14532d', mouth: 'smile', freckles: true },
  bakugo: { skin: '#f6d2b8', eyeColor: '#dc2626', eyeStyle: 'sharp', brows: '#ca8a04', mouth: 'smirk', mask: 'bakugo' },
  todoroki: { skin: '#f7d8c4', eyeColor: '#0284c7', rightEyeColor: '#475569', eyeStyle: 'sharp', brows: '#991b1b', mouth: 'serious', scar: 'todoroki' },
  uraraka: { skin: '#f7d1ba', eyeColor: '#78350f', eyeStyle: 'big', brows: '#78350f', mouth: 'smile', blush: true },
  iida: { skin: '#f3cbb2', eyeColor: '#1e3a8a', eyeStyle: 'sharp', brows: '#1e3a8a', mouth: 'serious', glasses: 'iida' },
  tsuyu: { skin: '#f4d2ba', eyeColor: '#111827', eyeStyle: 'frog', brows: '#14532d', mouth: 'frog', blush: true },
  kirishima: { skin: '#f1c2a0', eyeColor: '#dc2626', eyeStyle: 'sharp', brows: '#b91c1c', mouth: 'shark', scar: 'kirishima' },
  momo: { skin: '#f8d8c6', eyeColor: '#1e293b', eyeStyle: 'sharp', brows: '#0f172a', mouth: 'smile' },
  tokoyami: { skin: '#171923', eyeColor: '#ef4444', eyeStyle: 'glow', mouth: 'none' },
  kaminari: { skin: '#f5ceb2', eyeColor: '#d97706', eyeStyle: 'normal', brows: '#ca8a04', mouth: 'grin' },
  jiro: { skin: '#f6d6c2', eyeColor: '#1e1b4b', eyeStyle: 'tired', brows: '#312e81', mouth: 'smirk', blush: true },
  mina: { skin: '#f49ac2', eyeColor: '#facc15', eyeStyle: 'blackSclera', brows: '#ec4899', mouth: 'grin' },
  mineta: { skin: '#f5ccb0', eyeColor: '#111827', eyeStyle: 'big', brows: '#581c87', mouth: 'smirk' },
  sero: { skin: '#f1c4a2', eyeColor: '#1e293b', eyeStyle: 'normal', brows: '#0f172a', mouth: 'grin' },
  shoji: { skin: '#e8c4ad', eyeColor: '#475569', eyeStyle: 'sharp', brows: '#cbd5e1', mouth: 'none', mask: 'shoji' },
  ojiro: { skin: '#f4ccb0', eyeColor: '#334155', eyeStyle: 'normal', brows: '#ca8a04', mouth: 'smile' },
  aoyama: { skin: '#f8d8c4', eyeColor: '#4f46e5', eyeStyle: 'big', brows: '#eab308', mouth: 'grin' },
  sato: { skin: '#eab994', eyeColor: '#1e293b', eyeStyle: 'normal', brows: '#451a03', mouth: 'serious' },
  koda: { skin: '#e3b285', eyeColor: '#1e293b', eyeStyle: 'normal', brows: '#92400e', mouth: 'smile' },
  hagakure: { skin: '#e0f2fe', eyeColor: '#38bdf8', eyeStyle: 'normal', mouth: 'none' },

  // === U.A. FACULTY, BIG 3 & PRO HEROES ===
  all_might: { skin: '#f2c19c', eyeColor: '#38bdf8', eyeStyle: 'allmight', brows: '#eab308', mouth: 'grin' },
  aizawa: { skin: '#ecc8b0', eyeColor: '#111827', eyeStyle: 'tired', brows: '#0f172a', mouth: 'serious', eyebags: true, beard: 'stubble' },
  present_mic: { skin: '#f4c9a8', eyeColor: '#16a34a', eyeStyle: 'normal', brows: '#eab308', mouth: 'grin', glasses: 'mic', beard: 'mic' },
  midnight: { skin: '#f8d8c6', eyeColor: '#0284c7', eyeStyle: 'sharp', brows: '#1e1b4b', mouth: 'lipstick', mask: 'midnight' },
  nezu: { skin: '#f8fafc', eyeColor: '#0f172a', eyeStyle: 'big', mouth: 'smile', scar: 'nezu' },
  mirio: { skin: '#f3c5a2', eyeColor: '#2563eb', eyeStyle: 'mirio', brows: '#ca8a04', mouth: 'grin' },
  tamaki: { skin: '#f2cfba', eyeColor: '#312e81', eyeStyle: 'tired', brows: '#1e1b4b', mouth: 'serious' },
  nejire: { skin: '#f8d5c2', eyeColor: '#3b82f6', eyeStyle: 'big', brows: '#60a5fa', mouth: 'smile', blush: true },
  shinso: { skin: '#eed0bc', eyeColor: '#7c3aed', eyeStyle: 'tired', brows: '#6d28d9', mouth: 'serious', eyebags: true },
  eri: { skin: '#f9ded0', eyeColor: '#dc2626', eyeStyle: 'big', brows: '#cbd5e1', mouth: 'smile', blush: true },
  endeavor: { skin: '#eab48e', eyeColor: '#06b6d4', eyeStyle: 'sharp', brows: '#dc2626', mouth: 'serious', beard: 'endeavor' },
  hawks: { skin: '#f2c7a4', eyeColor: '#d97706', eyeStyle: 'sharp', brows: '#b45309', mouth: 'smirk', glasses: 'hawks' },
  best_jeanist: { skin: '#f5d2bc', eyeColor: '#15803d', eyeStyle: 'sharp', brows: '#eab308', mouth: 'none', mask: 'best_jeanist' },
  edgeshot: { skin: '#f0ccb4', eyeColor: '#334155', eyeStyle: 'sharp', brows: '#cbd5e1', mouth: 'none', mask: 'edgeshot' },
  mirko: { skin: '#c68a5c', eyeColor: '#dc2626', eyeStyle: 'sharp', brows: '#f8fafc', mouth: 'grin' },
  fat_gum: { skin: '#f3c6a5', eyeColor: '#0f172a', eyeStyle: 'normal', brows: '#eab308', mouth: 'grin', mask: 'fat_gum' },
  mt_lady: { skin: '#f7d2ba', eyeColor: '#9333ea', eyeStyle: 'big', brows: '#eab308', mouth: 'smile', mask: 'mt_lady' },
  kamui_woods: { skin: '#854d0e', eyeColor: '#f8fafc', eyeStyle: 'maskSlit', mouth: 'none', mask: 'kamui' },
  gran_torino: { skin: '#e8c1a2', eyeColor: '#1e293b', eyeStyle: 'normal', brows: '#cbd5e1', mouth: 'smirk', glasses: 'gran_torino' },

  // === VILLAINS ===
  shigaraki: { skin: '#d8d0cb', eyeColor: '#dc2626', eyeStyle: 'tired', brows: '#94a3b8', mouth: 'smirk', scar: 'shigaraki', eyebags: true },
  afo: { skin: '#111827', eyeColor: '#ef4444', eyeStyle: 'maskSlit', mouth: 'none', mask: 'afo' },
  dabi: { skin: '#e5d4ca', eyeColor: '#06b6d4', eyeStyle: 'sharp', brows: '#18181b', mouth: 'smirk', scar: 'dabi' },
  toga: { skin: '#f7d5c0', eyeColor: '#eab308', eyeStyle: 'cat', brows: '#ca8a04', mouth: 'fang', blush: true },
  twice: { skin: '#1f2937', eyeColor: '#f8fafc', eyeStyle: 'maskSlit', mouth: 'none', mask: 'twice' },
  compress: { skin: '#f8fafc', eyeColor: '#0f172a', eyeStyle: 'normal', mouth: 'smile', mask: 'compress' },
  spinner: { skin: '#4d7c0f', eyeColor: '#facc15', eyeStyle: 'cat', brows: '#365314', mouth: 'shark' },
  kurogiri: { skin: '#1e1b4b', eyeColor: '#facc15', eyeStyle: 'glow', mouth: 'none' },
  gigantomachia: { skin: '#8d5b3c', eyeColor: '#facc15', eyeStyle: 'sharp', brows: '#451a03', mouth: 'shark' },
  stain: { skin: '#d6c2b4', eyeColor: '#dc2626', eyeStyle: 'sharp', mouth: 'shark', mask: 'stain' },
  overhaul: { skin: '#f1cfb8', eyeColor: '#d97706', eyeStyle: 'sharp', brows: '#451a03', mouth: 'none', mask: 'overhaul' },
  redestro: { skin: '#ecc6ac', eyeColor: '#1e293b', eyeStyle: 'sharp', brows: '#78350f', mouth: 'smirk', eyebags: true },
  muscular: { skin: '#eab790', eyeColor: '#0284c7', eyeStyle: 'sharp', brows: '#ca8a04', mouth: 'grin', scar: 'muscular' },
  nagant: { skin: '#f6d2be', eyeColor: '#4338ca', eyeStyle: 'sharp', brows: '#312e81', mouth: 'serious' },
};

function drawFaceCanvas(spec: FaceSpec): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Base skin fill
  ctx.fillStyle = spec.skin;
  ctx.fillRect(0, 0, 128, 128);

  // Soft low-poly cheek shading
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.fillRect(0, 96, 128, 32);

  // Special full-face masks
  if (spec.mask === 'afo') {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, 128, 128);
    // Metallic skull breathing grille
    ctx.fillStyle = '#334155';
    ctx.fillRect(24, 72, 80, 44);
    ctx.fillStyle = '#94a3b8';
    for (let x = 30; x <= 92; x += 12) ctx.fillRect(x, 78, 6, 32);
    // Sinister glowing visor slits
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(22, 46, 32, 8);
    ctx.fillRect(74, 46, 32, 8);
    return c;
  }

  if (spec.mask === 'twice') {
    // Iconic split half-black / half-grey mask with white eye patches
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = '#475569';
    ctx.fillRect(64, 0, 64, 128);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(64, 128);
    ctx.stroke();
    // White spider-like angular eye lenses
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(18, 46); ctx.lineTo(54, 54); ctx.lineTo(44, 68); ctx.lineTo(22, 62); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(110, 46); ctx.lineTo(74, 54); ctx.lineTo(84, 68); ctx.lineTo(106, 62); ctx.closePath(); ctx.fill();
    return c;
  }

  if (spec.mask === 'compress') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(40, 52, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(88, 52, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 72, 26, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
    return c;
  }

  if (spec.mask === 'kamui') {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(58, 12, 12, 104);
    ctx.fillRect(14, 50, 100, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, 48, 26, 10);
    ctx.fillRect(78, 48, 26, 10);
    return c;
  }

  // Domino / Hero eye masks
  if (spec.mask === 'bakugo') {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 34, 128, 36);
  } else if (spec.mask === 'midnight') {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(8, 38, 112, 28);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(14, 42, 42, 20);
    ctx.fillRect(72, 42, 42, 20);
  } else if (spec.mask === 'mt_lady') {
    ctx.fillStyle = '#7e22ce';
    ctx.fillRect(6, 36, 116, 30);
  } else if (spec.mask === 'fat_gum') {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(8, 38, 112, 26);
  } else if (spec.mask === 'stain') {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 32, 128, 36);
  } else if (spec.mask === 'custom_domino') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(4, 34);
    ctx.lineTo(124, 34);
    ctx.lineTo(118, 68);
    ctx.lineTo(72, 62);
    ctx.lineTo(64, 70);
    ctx.lineTo(56, 62);
    ctx.lineTo(10, 68);
    ctx.closePath();
    ctx.fill();
  }

  // Scars (behind eyes/mouth)
  if (spec.scar === 'todoroki' || spec.scar === 'custom_burn') {
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.ellipse(92, 46, 28, 24, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.ellipse(90, 48, 20, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.scar === 'custom_eye') {
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(76, 24);
    ctx.lineTo(104, 78);
    ctx.stroke();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(77, 25);
    ctx.lineTo(103, 77);
    ctx.stroke();
  } else if (spec.scar === 'dabi') {
    // Purple stapled burn patches under eyes and across lower jaw
    ctx.fillStyle = '#581c87';
    ctx.fillRect(14, 64, 38, 16);
    ctx.fillRect(76, 64, 38, 16);
    ctx.fillRect(10, 92, 108, 36);
    ctx.fillStyle = '#cbd5e1';
    for (let x = 22; x <= 106; x += 20) {
      ctx.fillRect(x, 89, 5, 10);
    }
    ctx.fillRect(28, 61, 4, 8);
    ctx.fillRect(96, 61, 4, 8);
  } else if (spec.scar === 'shigaraki') {
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(24, 62); ctx.lineTo(34, 78);
    ctx.moveTo(96, 64); ctx.lineTo(106, 80);
    ctx.stroke();
  } else if (spec.scar === 'nezu') {
    ctx.strokeStyle = '#be123c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(32, 30); ctx.lineTo(44, 72);
    ctx.stroke();
  } else if (spec.scar === 'kirishima') {
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(34, 32); ctx.lineTo(42, 48);
    ctx.stroke();
  } else if (spec.scar === 'muscular') {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(74, 34, 38, 34);
  }

  // Eyebags
  if (spec.eyebags) {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.35)';
    ctx.fillRect(22, 65, 30, 6);
    ctx.fillRect(76, 65, 30, 6);
  }

  // Eyes
  const drawEye = (cx: number, cy: number, color: string) => {
    const st = spec.eyeStyle ?? 'normal';
    if (st === 'allmight') {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(cx - 19, cy - 12, 38, 22);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 1, 2.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (st === 'glow') {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 13, 6, cx < 64 ? 0.25 : -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (st === 'mirio') {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 7, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (st === 'frog') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(cx, cy + 1, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx - 4, cy - 4, 4, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (st === 'blackSclera') {
      ctx.fillStyle = '#09090b';
      ctx.beginPath(); ctx.ellipse(cx, cy, 14, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx - 2, cy - 2, 2.5, 0, Math.PI * 2); ctx.fill();
      return;
    }

    const rX = st === 'big' ? 14 : 12;
    const rY = st === 'big' ? 13 : st === 'tired' ? 8 : st === 'sharp' ? 9 : 10;
    // Sclera
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rX, rY, 0, 0, Math.PI * 2);
    ctx.fill();
    // Iris
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy + 1, Math.min(rX, rY) * 0.78, 0, Math.PI * 2);
    ctx.fill();
    // Pupil
    ctx.fillStyle = '#0f172a';
    if (st === 'cat') {
      ctx.fillRect(cx - 2, cy - 6, 4, 13);
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Specular highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 3.5, cy - 3, 2.8, 0, Math.PI * 2);
    ctx.fill();
    // Upper lash line
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, rX, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  };

  drawEye(38, 52, spec.rightEyeColor ?? spec.eyeColor);
  drawEye(90, 52, spec.eyeColor);

  // Eyebrows
  if (spec.brows) {
    ctx.strokeStyle = spec.brows;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    const fierce = spec.eyeStyle === 'sharp' || spec.eyeStyle === 'allmight';
    ctx.beginPath();
    ctx.moveTo(22, fierce ? 34 : 36);
    ctx.lineTo(52, fierce ? 40 : 34);
    ctx.moveTo(106, fierce ? 34 : 36);
    ctx.lineTo(76, fierce ? 40 : 34);
    ctx.stroke();
  }

  // Glasses / Visors
  if (spec.mask === 'custom_visor') {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(6, 36, 116, 32);
    ctx.fillStyle = spec.accentColor ?? '#38bdf8';
    ctx.fillRect(12, 42, 104, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(18, 45, 38, 5);
  } else if (spec.glasses === 'iida' || spec.glasses === 'round') {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(20, 40, 36, 24);
    ctx.strokeRect(72, 40, 36, 24);
    ctx.beginPath(); ctx.moveTo(56, 50); ctx.lineTo(72, 50); ctx.stroke();
  } else if (spec.glasses === 'mic' || spec.glasses === 'hawks' || spec.glasses === 'gran_torino') {
    ctx.fillStyle = spec.glasses === 'mic' ? 'rgba(249,115,22,0.68)' : 'rgba(250,204,21,0.58)';
    ctx.fillRect(16, 40, 42, 22);
    ctx.fillRect(70, 40, 42, 22);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 40, 42, 22);
    ctx.strokeRect(70, 40, 42, 22);
    ctx.beginPath(); ctx.moveTo(58, 49); ctx.lineTo(70, 49); ctx.stroke();
  }

  // Freckles & Blush
  if (spec.freckles) {
    ctx.fillStyle = '#854d0e';
    for (const [fx, fy] of [[24, 72], [32, 76], [28, 82], [20, 78], [104, 72], [96, 76], [100, 82], [108, 78]]) {
      ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (spec.blush) {
    ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
    ctx.beginPath(); ctx.ellipse(24, 72, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(104, 72, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Beards / Flame masks
  if (spec.beard === 'endeavor') {
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 76, 128, 52);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(16, 86, 96, 12);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 26, 128, 14);
  } else if (spec.beard === 'stubble') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.fillRect(30, 96, 68, 24);
  } else if (spec.beard === 'mic') {
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(42, 78, 44, 6);
  }

  // Lower-face masks
  if (spec.mask === 'custom_half') {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 74, 128, 54);
    ctx.fillStyle = spec.accentColor ?? '#64748b';
    ctx.fillRect(28, 84, 72, 28);
    ctx.fillStyle = '#09090b';
    for (let x = 36; x <= 86; x += 12) ctx.fillRect(x, 89, 5, 18);
    return c;
  } else if (spec.mask === 'shoji') {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 74, 128, 54);
    return c;
  } else if (spec.mask === 'edgeshot') {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 72, 128, 56);
    return c;
  } else if (spec.mask === 'best_jeanist') {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 70, 128, 58);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(52, 86, 24, 8);
    return c;
  } else if (spec.mask === 'overhaul') {
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(14, 74, 100, 54);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 78, 92, 46);
    return c;
  }

  // Mouths
  const m = spec.mouth ?? 'smile';
  if (m === 'grin') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(34, 86, 60, 20, 8);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(36, 96); ctx.lineTo(92, 96); ctx.stroke();
  } else if (m === 'shark' || m === 'fang') {
    ctx.fillStyle = '#991b1b';
    ctx.beginPath(); ctx.roundRect(38, 86, 52, 18, 6); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let x = 42; x <= 80; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, 86); ctx.lineTo(x + 5, 95); ctx.lineTo(x + 10, 86);
      ctx.fill();
    }
  } else if (m === 'smile') {
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(64, 84, 16, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  } else if (m === 'smirk') {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(46, 96);
    ctx.quadraticCurveTo(68, 98, 86, 86);
    ctx.stroke();
  } else if (m === 'frog') {
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(32, 92);
    ctx.quadraticCurveTo(64, 102, 96, 92);
    ctx.stroke();
  } else if (m === 'lipstick') {
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.ellipse(64, 94, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (m === 'serious') {
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(48, 95);
    ctx.lineTo(80, 95);
    ctx.stroke();
  }

  return c;
}

export function getIconicFaceTexture(iconicId: string): { tex: THREE.CanvasTexture; skin: string } {
  const spec: FaceSpec = ICONIC_FACE_SPECS[iconicId] ?? {
    skin: '#f4ccb0',
    eyeColor: '#1e293b',
    mouth: 'smile',
  };
  const key = `ic_${iconicId}`;
  let tex = faceTexCache.get(key);
  if (!tex) {
    tex = new THREE.CanvasTexture(drawFaceCanvas(spec));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    faceTexCache.set(key, tex);
  }
  return { tex, skin: spec.skin };
}

export function getCustomFaceTexture(
  app: CustomAppearance,
  isVillain: boolean
): { tex: THREE.CanvasTexture; skin: string } {
  const skin = app.skinTone || '#f4ccb0';
  const eyeColor = app.eyeColor || app.auraColor || '#38bdf8';
  const rightEyeColor = app.rightEyeColor || eyeColor;
  const eyeStyle = app.eyeStyle || (isVillain ? 'sharp' : 'normal');
  const mouth = app.mouthStyle || (isVillain ? 'smirk' : 'grin');
  const acc = app.faceAccessory || 'none';
  const brows = app.hairColor || '#1e293b';
  const accent = app.auraColor || '#38bdf8';

  const key = `cust_${skin}_${eyeColor}_${rightEyeColor}_${eyeStyle}_${mouth}_${acc}_${brows}_${accent}`;
  let tex = faceTexCache.get(key);
  if (!tex) {
    // Keep cache bounded so interactive color-picker dragging never leaks GPU textures
    if (faceTexCache.size > 160) {
      const firstKey = faceTexCache.keys().next().value;
      if (firstKey && firstKey.startsWith('cust_')) {
        faceTexCache.get(firstKey)?.dispose();
        faceTexCache.delete(firstKey);
      }
    }
    const spec: FaceSpec = {
      skin,
      eyeColor,
      rightEyeColor,
      eyeStyle,
      brows,
      mouth,
      accentColor: accent,
      freckles: acc === 'freckles',
      glasses: acc === 'glasses' ? 'iida' : undefined,
      scar: acc === 'scar_eye' ? 'custom_eye' : acc === 'scar_burn' ? 'custom_burn' : undefined,
      mask:
        acc === 'domino_mask'
          ? 'custom_domino'
          : acc === 'visor'
          ? 'custom_visor'
          : acc === 'half_mask'
          ? 'custom_half'
          : undefined,
    };
    tex = new THREE.CanvasTexture(drawFaceCanvas(spec));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    faceTexCache.set(key, tex);
  }
  return { tex, skin };
}

// Neutral alpha-transparent friendly eyes/brows/mouth overlay for instanced faceted 3D civilians (works with ANY per-instance skin tone!)
let civilianFaceOverlayTex: THREE.CanvasTexture | null = null;
export function getCivilianFaceTexture(): THREE.CanvasTexture {
  if (civilianFaceOverlayTex) return civilianFaceOverlayTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  // White base so per-instance skin tint multiplies cleanly!
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);

  // Friendly stylized low-poly eyes (just like the "塵世" screenshots!)
  for (const cx of [38, 90]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(cx, 54, 11, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(cx, 54, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx - 2.2, 51.5, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx - 12, 38); ctx.lineTo(cx + 12, 38); ctx.stroke();
  }
  // Gentle smile
  ctx.strokeStyle = '#573728';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 82, 13, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  civilianFaceOverlayTex = new THREE.CanvasTexture(c);
  civilianFaceOverlayTex.colorSpace = THREE.SRGBColorSpace;
  civilianFaceOverlayTex.needsUpdate = true;
  return civilianFaceOverlayTex;
}
