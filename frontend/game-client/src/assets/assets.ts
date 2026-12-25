import type Phaser from 'phaser';
import { queueManifestAssets, resolveTextureKey } from './assetLoader';
import {
  ASSET_KEYS,
  ASSET_MANIFEST,
  getPlayerAnimationKey,
  getTextureKeyForObjectType,
  PLAYER_ANIM_KEYS,
  PLAYER_ANIMATION_DEFINITIONS,
  type AssetKey,
  type AssetManifestEntry,
  type FacingDirection,
  type PlayerAnimationKey,
  type PlayerAnimationState,
} from './assetRegistry';
import {
  generatePlayerSpritesheet,
  registerPlayerAnimations,
} from './playerSpriteGenerator';

export {
  ASSET_KEYS,
  ASSET_MANIFEST,
  getPlayerAnimationKey,
  getTextureKeyForObjectType,
  PLAYER_ANIM_KEYS,
  PLAYER_ANIMATION_DEFINITIONS,
  queueManifestAssets,
  resolveTextureKey,
  generatePlayerSpritesheet,
  registerPlayerAnimations,
};
export type {
  AssetKey,
  AssetManifestEntry,
  FacingDirection,
  PlayerAnimationKey,
  PlayerAnimationState,
};

const PLACEHOLDER_OBJECT_STYLES: Readonly<
  Record<
    string,
    {
      fill: number;
      accent: number;
      shape: 'door' | 'chest' | 'key' | 'note' | 'terminal' | 'npc' | 'box';
    }
  >
> = {
  [ASSET_KEYS.OBJECT_DOOR]: { fill: 0xb45309, accent: 0xfde047, shape: 'door' },
  [ASSET_KEYS.OBJECT_CHEST]: { fill: 0xca8a04, accent: 0xfef08a, shape: 'chest' },
  [ASSET_KEYS.OBJECT_KEY]: { fill: 0xfacc15, accent: 0xfef9c3, shape: 'key' },
  [ASSET_KEYS.OBJECT_NOTE]: { fill: 0xfef3c7, accent: 0x64748b, shape: 'note' },
  [ASSET_KEYS.OBJECT_BOOK]: { fill: 0x3b82f6, accent: 0xdbeafe, shape: 'note' },
  [ASSET_KEYS.OBJECT_SWITCH]: { fill: 0x06b6d4, accent: 0xe0f2fe, shape: 'box' },
  [ASSET_KEYS.OBJECT_NPC]: { fill: 0x22c55e, accent: 0xfde68a, shape: 'npc' },
  [ASSET_KEYS.OBJECT_TERMINAL]: { fill: 0x6366f1, accent: 0xa5f3fc, shape: 'terminal' },
  [ASSET_KEYS.OBJECT_PROP]: { fill: 0x64748b, accent: 0x94a3b8, shape: 'box' },
  [ASSET_KEYS.OBJECT_FALLBACK]: { fill: 0x475569, accent: 0x94a3b8, shape: 'box' },
  [ASSET_KEYS.TILESET_FALLBACK]: { fill: 0x1e293b, accent: 0x334155, shape: 'box' },
};

export function generatePlaceholderTextures(scene: Phaser.Scene): void {
  // 1. Player pixel-art spritesheet + animations (fallback if external sheet was not loaded)
  generatePlayerSpritesheet(scene);
  registerPlayerAnimations(scene);

  // 2. Object and fallback textures
  if (!scene.textures || !scene.add || typeof scene.add.graphics !== 'function') {
    return;
  }

  for (const [key, style] of Object.entries(PLACEHOLDER_OBJECT_STYLES)) {
    if (scene.textures.exists(key)) {
      continue;
    }

    const g = scene.add.graphics();
    g.fillStyle(style.fill, 1);
    g.fillRoundedRect(1, 1, 30, 30, 4);
    g.lineStyle(2, 0x0f172a, 1);
    g.strokeRoundedRect(1, 1, 30, 30, 4);

    // Distinct pixel-art silhouette accents per object type
    g.fillStyle(style.accent, 1);
    if (style.shape === 'door') {
      g.fillRect(6, 5, 20, 22);
      g.fillStyle(style.fill, 1);
      g.fillRect(8, 7, 16, 18);
      g.fillStyle(style.accent, 1);
      g.fillCircle(21, 16, 2.5);
    } else if (style.shape === 'chest') {
      g.fillRect(3, 13, 26, 3);
      g.fillRect(13, 12, 6, 6);
    } else if (style.shape === 'key') {
      g.fillCircle(11, 16, 5);
      g.fillRect(15, 14, 11, 4);
      g.fillRect(22, 18, 3, 4);
    } else if (style.shape === 'note') {
      g.fillRect(7, 8, 18, 2);
      g.fillRect(7, 14, 18, 2);
      g.fillRect(7, 20, 12, 2);
    } else if (style.shape === 'terminal') {
      g.fillRect(6, 6, 20, 12);
      g.fillRect(8, 21, 16, 4);
    } else if (style.shape === 'npc') {
      g.fillCircle(16, 11, 5);
      g.fillRect(10, 18, 12, 9);
    } else {
      g.fillRect(8, 8, 16, 16);
    }

    g.generateTexture(key, 32, 32);
    g.destroy();
  }
}
