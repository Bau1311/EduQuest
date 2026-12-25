export type AssetKind = 'image' | 'spritesheet' | 'tileset';

export type FacingDirection = 'up' | 'down' | 'left' | 'right';
export type PlayerAnimationState = 'idle' | 'walk' | 'interact';

export const PLAYER_FRAME_WIDTH = 32;
export const PLAYER_FRAME_HEIGHT = 32;
export const PLAYER_SHEET_COLUMNS = 4; // 0: idle, 1: walkA, 2: walkB, 3: interact
export const PLAYER_SHEET_ROWS = 4; // 0: down, 1: left, 2: right, 3: up

export const ASSET_KEYS = {
  PLAYER: 'sprite.player',
  OBJECT_DOOR: 'object.door',
  OBJECT_CHEST: 'object.chest',
  OBJECT_KEY: 'object.key',
  OBJECT_NOTE: 'object.note',
  OBJECT_BOOK: 'object.book',
  OBJECT_SWITCH: 'object.switch',
  OBJECT_NPC: 'object.npc',
  OBJECT_TERMINAL: 'object.terminal',
  OBJECT_PROP: 'object.prop',
  OBJECT_FALLBACK: 'object.fallback',
  TILESET_FALLBACK: 'tileset.fallback',
} as const;

export type AssetKey = (typeof ASSET_KEYS)[keyof typeof ASSET_KEYS];

export const PLAYER_ANIM_KEYS = {
  IDLE_DOWN: 'player.idle.down',
  IDLE_LEFT: 'player.idle.left',
  IDLE_RIGHT: 'player.idle.right',
  IDLE_UP: 'player.idle.up',
  WALK_DOWN: 'player.walk.down',
  WALK_LEFT: 'player.walk.left',
  WALK_RIGHT: 'player.walk.right',
  WALK_UP: 'player.walk.up',
  INTERACT_DOWN: 'player.interact.down',
  INTERACT_LEFT: 'player.interact.left',
  INTERACT_RIGHT: 'player.interact.right',
  INTERACT_UP: 'player.interact.up',
} as const;

export type PlayerAnimationKey = (typeof PLAYER_ANIM_KEYS)[keyof typeof PLAYER_ANIM_KEYS];

export interface BaseAssetDefinition {
  key: AssetKey;
  kind: AssetKind;
  path: string;
  fallbackKey: AssetKey;
}

export interface ImageAssetDefinition extends BaseAssetDefinition {
  kind: 'image' | 'tileset';
}

export interface SpritesheetAssetDefinition extends BaseAssetDefinition {
  kind: 'spritesheet';
  frameWidth: number;
  frameHeight: number;
}

export type AssetManifestEntry = ImageAssetDefinition | SpritesheetAssetDefinition;

export interface AnimationDefinition {
  key: PlayerAnimationKey;
  textureKey: AssetKey;
  frames: readonly number[];
  frameRate: number;
  repeat: number;
}

// Controlled manifest for external production assets served from public/assets/.
// Missing or failed entries automatically fall back to procedural textures without crashing.
export const ASSET_MANIFEST: readonly AssetManifestEntry[] = [];

export const PLAYER_ANIMATION_DEFINITIONS: readonly AnimationDefinition[] = [
  // Row 0: down (frames 0..3)
  { key: PLAYER_ANIM_KEYS.IDLE_DOWN, textureKey: ASSET_KEYS.PLAYER, frames: [0], frameRate: 1, repeat: -1 },
  { key: PLAYER_ANIM_KEYS.WALK_DOWN, textureKey: ASSET_KEYS.PLAYER, frames: [1, 0, 2, 0], frameRate: 8, repeat: -1 },
  { key: PLAYER_ANIM_KEYS.INTERACT_DOWN, textureKey: ASSET_KEYS.PLAYER, frames: [3, 0], frameRate: 8, repeat: 0 },
  // Row 1: left (frames 4..7)
  { key: PLAYER_ANIM_KEYS.IDLE_LEFT, textureKey: ASSET_KEYS.PLAYER, frames: [4], frameRate: 1, repeat: -1 },
  { key: PLAYER_ANIM_KEYS.WALK_LEFT, textureKey: ASSET_KEYS.PLAYER, frames: [5, 4, 6, 4], frameRate: 8, repeat: -1 },
  { key: PLAYER_ANIM_KEYS.INTERACT_LEFT, textureKey: ASSET_KEYS.PLAYER, frames: [7, 4], frameRate: 8, repeat: 0 },
  // Row 2: right (frames 8..11)
  { key: PLAYER_ANIM_KEYS.IDLE_RIGHT, textureKey: ASSET_KEYS.PLAYER, frames: [8], frameRate: 1, repeat: -1 },
  { key: PLAYER_ANIM_KEYS.WALK_RIGHT, textureKey: ASSET_KEYS.PLAYER, frames: [9, 8, 10, 8], frameRate: 8, repeat: -1 },
  { key: PLAYER_ANIM_KEYS.INTERACT_RIGHT, textureKey: ASSET_KEYS.PLAYER, frames: [11, 8], frameRate: 8, repeat: 0 },
  // Row 3: up (frames 12..15)
  { key: PLAYER_ANIM_KEYS.IDLE_UP, textureKey: ASSET_KEYS.PLAYER, frames: [12], frameRate: 1, repeat: -1 },
  { key: PLAYER_ANIM_KEYS.WALK_UP, textureKey: ASSET_KEYS.PLAYER, frames: [13, 12, 14, 12], frameRate: 8, repeat: -1 },
  { key: PLAYER_ANIM_KEYS.INTERACT_UP, textureKey: ASSET_KEYS.PLAYER, frames: [15, 12], frameRate: 8, repeat: 0 },
];

export const OBJECT_TYPE_ASSET_MAP: Readonly<Record<string, AssetKey>> = {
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

export function getTextureKeyForObjectType(type: string): AssetKey {
  return OBJECT_TYPE_ASSET_MAP[type] ?? ASSET_KEYS.OBJECT_FALLBACK;
}

export function getPlayerAnimationKey(
  state: PlayerAnimationState,
  direction: FacingDirection,
): PlayerAnimationKey {
  return `player.${state}.${direction}` as PlayerAnimationKey;
}
