import type Phaser from 'phaser';
import {
  ASSET_KEYS,
  PLAYER_ANIMATION_DEFINITIONS,
  PLAYER_FRAME_HEIGHT,
  PLAYER_FRAME_WIDTH,
  PLAYER_SHEET_COLUMNS,
  PLAYER_SHEET_ROWS,
  type FacingDirection,
} from './assetRegistry';

const DIRECTIONS_BY_ROW: readonly FacingDirection[] = ['down', 'left', 'right', 'up'];

type FramePose = 'idle' | 'walkA' | 'walkB' | 'interact';
const POSES_BY_COL: readonly FramePose[] = ['idle', 'walkA', 'walkB', 'interact'];

function drawPixelRect(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(ox + x, oy + y, w, h);
}

function drawPlayerFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  direction: FacingDirection,
  pose: FramePose,
): void {
  // Ground shadow
  drawPixelRect(ctx, ox, oy, 8, 27, 16, 3, 'rgba(15, 23, 42, 0.45)');

  const bobY = pose === 'walkA' || pose === 'walkB' ? -1 : 0;
  const leftLegY = pose === 'walkA' ? 22 : pose === 'walkB' ? 24 : 23;
  const rightLegY = pose === 'walkA' ? 24 : pose === 'walkB' ? 22 : 23;

  // Boots / Legs
  drawPixelRect(ctx, ox, oy, 10, leftLegY, 4, 5, '#1e293b');
  drawPixelRect(ctx, ox, oy, 18, rightLegY, 4, 5, '#1e293b');

  // Tunic / Torso
  drawPixelRect(ctx, ox, oy, 9, 13 + bobY, 14, 10, '#2563eb');
  // Belt / Trim
  drawPixelRect(ctx, ox, oy, 9, 20 + bobY, 14, 2, '#f59e0b');
  // Tunic highlight
  drawPixelRect(ctx, ox, oy, 11, 14 + bobY, 10, 4, '#3b82f6');

  // Arms
  const leftArmY = pose === 'interact' ? 10 : pose === 'walkA' ? 15 : 14 + bobY;
  const rightArmY = pose === 'interact' ? 10 : pose === 'walkB' ? 15 : 14 + bobY;
  drawPixelRect(ctx, ox, oy, 6, leftArmY, 3, 7, '#1d4ed8');
  drawPixelRect(ctx, ox, oy, 23, rightArmY, 3, 7, '#1d4ed8');
  // Hands
  drawPixelRect(ctx, ox, oy, 6, leftArmY + 5, 3, 2, '#fde68a');
  drawPixelRect(ctx, ox, oy, 23, rightArmY + 5, 3, 2, '#fde68a');

  // Head
  drawPixelRect(ctx, ox, oy, 10, 4 + bobY, 12, 9, '#fde68a');
  // Hair cap
  drawPixelRect(ctx, ox, oy, 9, 2 + bobY, 14, 4, '#0f172a');
  drawPixelRect(ctx, ox, oy, 9, 4 + bobY, 2, 4, '#0f172a');
  drawPixelRect(ctx, ox, oy, 21, 4 + bobY, 2, 4, '#0f172a');

  // Directional face details
  if (direction === 'down') {
    drawPixelRect(ctx, ox, oy, 12, 8 + bobY, 2, 2, '#0f172a');
    drawPixelRect(ctx, ox, oy, 18, 8 + bobY, 2, 2, '#0f172a');
  } else if (direction === 'left') {
    drawPixelRect(ctx, ox, oy, 11, 8 + bobY, 2, 2, '#0f172a');
    drawPixelRect(ctx, ox, oy, 19, 4 + bobY, 3, 6, '#0f172a');
  } else if (direction === 'right') {
    drawPixelRect(ctx, ox, oy, 19, 8 + bobY, 2, 2, '#0f172a');
    drawPixelRect(ctx, ox, oy, 10, 4 + bobY, 3, 6, '#0f172a');
  } else {
    // Facing up: back of hair + backpack
    drawPixelRect(ctx, ox, oy, 10, 5 + bobY, 12, 7, '#0f172a');
    drawPixelRect(ctx, ox, oy, 11, 14 + bobY, 10, 6, '#92400e');
  }

  // Interaction sparkle indicator
  if (pose === 'interact') {
    drawPixelRect(ctx, ox, oy, 25, 4, 3, 3, '#fde047');
    drawPixelRect(ctx, ox, oy, 26, 2, 1, 7, '#fef08a');
    drawPixelRect(ctx, ox, oy, 23, 5, 7, 1, '#fef08a');
  }
}

export function generatePlayerSpritesheet(scene: Phaser.Scene): boolean {
  if (!scene.textures || scene.textures.exists(ASSET_KEYS.PLAYER)) {
    return false;
  }

  const sheetWidth = PLAYER_FRAME_WIDTH * PLAYER_SHEET_COLUMNS;
  const sheetHeight = PLAYER_FRAME_HEIGHT * PLAYER_SHEET_ROWS;

  if (typeof document !== 'undefined' && typeof scene.textures.addSpriteSheet === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = sheetWidth;
    canvas.height = sheetHeight;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, sheetWidth, sheetHeight);

      for (let row = 0; row < DIRECTIONS_BY_ROW.length; row += 1) {
        const direction = DIRECTIONS_BY_ROW[row]!;
        for (let col = 0; col < POSES_BY_COL.length; col += 1) {
          const pose = POSES_BY_COL[col]!;
          drawPlayerFrame(
            ctx,
            col * PLAYER_FRAME_WIDTH,
            row * PLAYER_FRAME_HEIGHT,
            direction,
            pose,
          );
        }
      }

      scene.textures.addSpriteSheet(
        ASSET_KEYS.PLAYER,
        canvas as unknown as HTMLImageElement,
        {
          frameWidth: PLAYER_FRAME_WIDTH,
          frameHeight: PLAYER_FRAME_HEIGHT,
        },
      );
      return true;
    }
  }

  // Safe fallback if HTMLCanvasElement 2D context is unavailable
  if (scene.add && typeof scene.add.graphics === 'function') {
    const g = scene.add.graphics();
    g.fillStyle(0x38bdf8, 1);
    g.fillRoundedRect(0, 0, PLAYER_FRAME_WIDTH, PLAYER_FRAME_HEIGHT, 4);
    g.generateTexture(ASSET_KEYS.PLAYER, PLAYER_FRAME_WIDTH, PLAYER_FRAME_HEIGHT);
    g.destroy();
    return true;
  }

  return false;
}

export function registerPlayerAnimations(scene: Phaser.Scene): number {
  if (!scene.anims || !scene.textures?.exists(ASSET_KEYS.PLAYER)) {
    return 0;
  }

  const texture = scene.textures.get(ASSET_KEYS.PLAYER);
  const frameTotal = typeof texture?.frameTotal === 'number' ? texture.frameTotal : 0;
  // Require at least 16 frames (plus __BASE) to create multi-frame directional animations.
  if (frameTotal < PLAYER_SHEET_COLUMNS * PLAYER_SHEET_ROWS) {
    return 0;
  }

  let registered = 0;
  for (const def of PLAYER_ANIMATION_DEFINITIONS) {
    if (scene.anims.exists(def.key)) {
      continue;
    }

    scene.anims.create({
      key: def.key,
      frames: scene.anims.generateFrameNumbers(def.textureKey, {
        frames: [...def.frames],
      }),
      frameRate: def.frameRate,
      repeat: def.repeat,
    });
    registered += 1;
  }

  return registered;
}
