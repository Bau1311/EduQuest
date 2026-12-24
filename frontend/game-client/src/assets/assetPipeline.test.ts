// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { queueManifestAssets, resolveTextureKey } from './assetLoader';
import {
  ASSET_KEYS,
  getPlayerAnimationKey,
  getTextureKeyForObjectType,
  PLAYER_ANIMATION_DEFINITIONS,
  type AssetManifestEntry,
} from './assetRegistry';
import { generatePlayerSpritesheet, registerPlayerAnimations } from './playerSpriteGenerator';

describe('Phase 10 G2.1 & G2.2: Asset Pipeline & Player Sprites', () => {
  it('maps known object types and falls back safely for unknown types', () => {
    expect(getTextureKeyForObjectType('door')).toBe(ASSET_KEYS.OBJECT_DOOR);
    expect(getTextureKeyForObjectType('terminal')).toBe(ASSET_KEYS.OBJECT_TERMINAL);
    expect(getTextureKeyForObjectType('mystery_relic')).toBe(ASSET_KEYS.OBJECT_FALLBACK);
  });

  it('queues only safe local manifest assets and records loaderror without crashing', () => {
    const loadImage = vi.fn();
    const loadSpritesheet = vi.fn();
    const listeners: Record<string, (file?: { key?: string }) => void> = {};

    const mockScene = {
      textures: { exists: () => false },
      load: {
        image: loadImage,
        spritesheet: loadSpritesheet,
        on: (event: string, cb: (file?: { key?: string }) => void) => {
          listeners[event] = cb;
        },
      },
    } as unknown as import('phaser').Scene;

    const manifest: AssetManifestEntry[] = [
      {
        key: ASSET_KEYS.PLAYER,
        kind: 'spritesheet',
        path: '/assets/sprites/player.png',
        fallbackKey: ASSET_KEYS.OBJECT_FALLBACK,
        frameWidth: 32,
        frameHeight: 32,
      },
      {
        key: ASSET_KEYS.OBJECT_DOOR,
        kind: 'image',
        path: 'https://evil.example/door.png',
        fallbackKey: ASSET_KEYS.OBJECT_FALLBACK,
      },
      {
        key: ASSET_KEYS.OBJECT_KEY,
        kind: 'image',
        path: '/../escape/key.png',
        fallbackKey: ASSET_KEYS.OBJECT_FALLBACK,
      },
    ];

    const report = queueManifestAssets(mockScene, manifest);
    expect(report.queuedKeys).toEqual([ASSET_KEYS.PLAYER]);
    expect(report.failedKeys).toEqual([ASSET_KEYS.OBJECT_DOOR, ASSET_KEYS.OBJECT_KEY]);
    expect(loadSpritesheet).toHaveBeenCalledTimes(1);
    expect(loadImage).not.toHaveBeenCalled();

    listeners.loaderror?.({ key: ASSET_KEYS.PLAYER });
    expect(report.failedKeys).toContain(ASSET_KEYS.PLAYER);
  });

  it('resolves missing texture keys to fallback key', () => {
    const mockScene = {
      textures: {
        exists: (key: string) => key === ASSET_KEYS.OBJECT_FALLBACK,
      },
    } as unknown as import('phaser').Scene;

    expect(resolveTextureKey(mockScene, ASSET_KEYS.OBJECT_DOOR)).toBe(ASSET_KEYS.OBJECT_FALLBACK);
  });

  it('generates procedural player spritesheet and registers all 12 directional animations', () => {
    const createdAnims: string[] = [];
    const registeredTextures = new Set<string>();

    const mockScene = {
      textures: {
        exists: (key: string) => registeredTextures.has(key),
        addSpriteSheet: (key: string) => {
          registeredTextures.add(key);
        },
        get: () => ({ frameTotal: 17 }),
      },
      add: {
        graphics: () => ({
          fillStyle: vi.fn(),
          fillRoundedRect: vi.fn(),
          generateTexture: (key: string) => {
            registeredTextures.add(key);
          },
          destroy: vi.fn(),
        }),
      },
      anims: {
        exists: (key: string) => createdAnims.includes(key),
        generateFrameNumbers: (_key: string, cfg: { frames: number[] }) => cfg.frames,
        create: (cfg: { key: string }) => {
          createdAnims.push(cfg.key);
        },
      },
    } as unknown as import('phaser').Scene;

    expect(generatePlayerSpritesheet(mockScene)).toBe(true);
    const count = registerPlayerAnimations(mockScene);
    expect(count).toBe(PLAYER_ANIMATION_DEFINITIONS.length);
    expect(count).toBe(12);
    expect(createdAnims).toContain(getPlayerAnimationKey('idle', 'down'));
    expect(createdAnims).toContain(getPlayerAnimationKey('walk', 'left'));
    expect(createdAnims).toContain(getPlayerAnimationKey('walk', 'right'));
    expect(createdAnims).toContain(getPlayerAnimationKey('interact', 'up'));
  });
});
