import Phaser from 'phaser';

export const ASSET_KEYS = {
  PLAYER: 'placeholder-player',
  OBJECT_DOOR: 'placeholder-door',
  OBJECT_CHEST: 'placeholder-chest',
  OBJECT_KEY: 'placeholder-key',
  OBJECT_NOTE: 'placeholder-note',
  OBJECT_BOOK: 'placeholder-book',
  OBJECT_SWITCH: 'placeholder-switch',
  OBJECT_NPC: 'placeholder-npc',
  OBJECT_TERMINAL: 'placeholder-terminal',
  OBJECT_PROP: 'placeholder-prop',
  OBJECT_FALLBACK: 'placeholder-fallback',
} as const;

export interface AssetManifestEntry {
  key: string;
  path: string;
}

// Controlled manifest for future production spritesheets/images.
export const ASSET_MANIFEST: readonly AssetManifestEntry[] = [];

const PLACEHOLDER_COLORS: Readonly<Record<string, number>> = {
  [ASSET_KEYS.PLAYER]: 0x38bdf8,
  [ASSET_KEYS.OBJECT_DOOR]: 0xd97706,
  [ASSET_KEYS.OBJECT_CHEST]: 0xeab308,
  [ASSET_KEYS.OBJECT_KEY]: 0xfacc15,
  [ASSET_KEYS.OBJECT_NOTE]: 0xfef3c7,
  [ASSET_KEYS.OBJECT_BOOK]: 0x60a5fa,
  [ASSET_KEYS.OBJECT_SWITCH]: 0x22d3ee,
  [ASSET_KEYS.OBJECT_NPC]: 0x4ade80,
  [ASSET_KEYS.OBJECT_TERMINAL]: 0x818cf8,
  [ASSET_KEYS.OBJECT_PROP]: 0x94a3b8,
  [ASSET_KEYS.OBJECT_FALLBACK]: 0x64748b,
};

export function getTextureKeyForObjectType(type: string): string {
  const map: Record<string, string> = {
    door: ASSET_KEYS.OBJECT_DOOR,
    chest: ASSET_KEYS.OBJECT_CHEST,
    key: ASSET_KEYS.OBJECT_KEY,
    note: ASSET_KEYS.OBJECT_NOTE,
    book: ASSET_KEYS.OBJECT_BOOK,
    switch: ASSET_KEYS.OBJECT_SWITCH,
    npc: ASSET_KEYS.OBJECT_NPC,
    terminal: ASSET_KEYS.OBJECT_TERMINAL,
    prop: ASSET_KEYS.OBJECT_PROP,
  };

  return map[type] ?? ASSET_KEYS.OBJECT_FALLBACK;
}

export function generatePlaceholderTextures(scene: Phaser.Scene): void {
  for (const [key, color] of Object.entries(PLACEHOLDER_COLORS)) {
    if (scene.textures.exists(key)) {
      continue;
    }

    const g = scene.add.graphics();
    g.fillStyle(color, 1);
    g.fillRoundedRect(0, 0, 32, 32, 4);
    g.lineStyle(2, 0x0f172a, 1);
    g.strokeRoundedRect(1, 1, 30, 30, 4);
    g.generateTexture(key, 32, 32);
    g.destroy();
  }
}
