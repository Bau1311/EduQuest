import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assets';
import type { MovementVector } from '../systems/InputManager';

export type FacingDirection = 'up' | 'down' | 'left' | 'right';

export class PlayerController {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private readonly speed: number;
  private facing: FacingDirection = 'down';

  constructor(scene: Phaser.Scene, x: number, y: number, speed = 180) {
    this.speed = speed;
    this.sprite = scene.physics.add.sprite(x, y, ASSET_KEYS.PLAYER);
    this.sprite.setCollideWorldBounds(true);
    this.sprite.setDepth(10);
  }

  getFacing(): FacingDirection {
    return this.facing;
  }

  update(vector: MovementVector, inputBlocked: boolean): void {
    if (inputBlocked) {
      this.stop();
      return;
    }

    const vx = vector.x * this.speed;
    const vy = vector.y * this.speed;
    this.sprite.setVelocity(vx, vy);

    if (Math.abs(vector.x) > Math.abs(vector.y)) {
      this.facing = vector.x < 0 ? 'left' : 'right';
    } else if (vector.y !== 0) {
      this.facing = vector.y < 0 ? 'up' : 'down';
    }
  }

  stop(): void {
    this.sprite.setVelocity(0, 0);
  }

  destroy(): void {
    this.sprite.destroy();
  }
}
