import Phaser from 'phaser';
import {
  ASSET_KEYS,
  getTextureKeyForObjectType,
  resolveTextureKey,
} from '../assets/assets';
import { isObjectSolid } from '../systems/CollisionRules';
import type { GameObjectData } from '../types/api';

export class InteractiveObject {
  readonly data: GameObjectData;
  readonly sprite: Phaser.Physics.Arcade.Image;
  readonly label: Phaser.GameObjects.Text;
  readonly isSolid: boolean;
  readonly isFallback: boolean;

  constructor(scene: Phaser.Scene, data: GameObjectData) {
    this.data = data;
    const preferredKey = getTextureKeyForObjectType(data.type);
    const textureKey = resolveTextureKey(scene, preferredKey, ASSET_KEYS.OBJECT_FALLBACK);
    this.isFallback = textureKey === ASSET_KEYS.OBJECT_FALLBACK;
    this.isSolid = isObjectSolid(data);

    const safeX = Number.isFinite(data.x) ? data.x : 120;
    const safeY = Number.isFinite(data.y) ? data.y : 120;

    this.sprite = scene.physics.add.staticImage(safeX, safeY, textureKey);
    this.sprite.setDepth(5);
    this.label = scene.add
      .text(safeX, safeY - 24, data.name, {
        fontSize: '12px',
        color: '#e2e8f0',
        backgroundColor: '#0f172a',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(6);
  }

  destroy(): void {
    this.sprite.destroy();
    this.label.destroy();
  }
}
