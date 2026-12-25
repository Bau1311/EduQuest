import Phaser from 'phaser';
import {
  ASSET_KEYS,
  resolveTextureKey,
  type FacingDirection,
  type PlayerAnimationKey,
  type PlayerAnimationState,
} from '../assets/assets';
import type { MovementVector } from '../systems/InputManager';
import { PlayerAnimationStateMachine } from './PlayerAnimationStateMachine';

export type { FacingDirection };

export class PlayerController {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private readonly scene: Phaser.Scene;
  private readonly speed: number;
  private readonly animationMachine = new PlayerAnimationStateMachine();
  private lastPlayedAnimKey: PlayerAnimationKey | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, speed = 180) {
    this.scene = scene;
    this.speed = speed;
    const textureKey = resolveTextureKey(scene, ASSET_KEYS.PLAYER, ASSET_KEYS.OBJECT_FALLBACK);
    this.sprite = scene.physics.add.sprite(x, y, textureKey);
    this.sprite.setCollideWorldBounds(true);
    this.sprite.setDepth(10);
    this.syncAnimation(this.animationMachine.getAnimationKey());
  }

  getFacing(): FacingDirection {
    return this.animationMachine.getFacing();
  }

  getAnimationState(): PlayerAnimationState {
    return this.animationMachine.getState();
  }

  getCurrentAnimationKey(): PlayerAnimationKey {
    return this.animationMachine.getAnimationKey();
  }

  update(vector: MovementVector, inputBlocked: boolean, nowMs: number = Date.now()): void {
    if (inputBlocked) {
      this.stop();
      return;
    }

    const vx = vector.x * this.speed;
    const vy = vector.y * this.speed;
    this.sprite.setVelocity(vx, vy);

    const nextAnimKey = this.animationMachine.updateMovement(vector, false, nowMs);
    this.syncAnimation(nextAnimKey);
  }

  triggerInteract(nowMs: number = Date.now()): void {
    const nextAnimKey = this.animationMachine.triggerInteract(nowMs);
    this.syncAnimation(nextAnimKey, true);
  }

  stop(): void {
    this.sprite.setVelocity(0, 0);
    const nextAnimKey = this.animationMachine.stop();
    this.syncAnimation(nextAnimKey);
  }

  destroy(): void {
    this.lastPlayedAnimKey = null;
    this.animationMachine.reset();
    this.sprite.destroy();
  }

  private syncAnimation(animKey: PlayerAnimationKey, forceRestart = false): void {
    if (!forceRestart && this.lastPlayedAnimKey === animKey) {
      return;
    }
    if (!this.scene.anims?.exists(animKey) || typeof this.sprite.anims?.play !== 'function') {
      return;
    }
    this.sprite.anims.play(animKey, !forceRestart);
    this.lastPlayedAnimKey = animKey;
  }
}
