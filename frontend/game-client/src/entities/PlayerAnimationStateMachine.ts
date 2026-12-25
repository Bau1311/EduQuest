import {
  getPlayerAnimationKey,
  type FacingDirection,
  type PlayerAnimationKey,
  type PlayerAnimationState,
} from '../assets/assetRegistry';
import type { MovementVector } from '../systems/InputManager';

export const DEFAULT_INTERACT_ANIMATION_MS = 260;

export class PlayerAnimationStateMachine {
  private state: PlayerAnimationState = 'idle';
  private facing: FacingDirection = 'down';
  private interactUntilMs: number | null = null;

  getState(): PlayerAnimationState {
    return this.state;
  }

  getFacing(): FacingDirection {
    return this.facing;
  }

  getAnimationKey(): PlayerAnimationKey {
    return getPlayerAnimationKey(this.state, this.facing);
  }

  updateMovement(
    vector: MovementVector,
    inputBlocked: boolean,
    nowMs: number = Date.now(),
  ): PlayerAnimationKey {
    if (inputBlocked) {
      this.interactUntilMs = null;
      this.state = 'idle';
      return this.getAnimationKey();
    }

    const moving = vector.x !== 0 || vector.y !== 0;
    if (moving) {
      if (Math.abs(vector.x) > Math.abs(vector.y)) {
        this.facing = vector.x < 0 ? 'left' : 'right';
      } else if (vector.y !== 0) {
        this.facing = vector.y < 0 ? 'up' : 'down';
      }

      this.interactUntilMs = null;
      this.state = 'walk';
      return this.getAnimationKey();
    }

    if (this.state === 'interact' && this.interactUntilMs !== null) {
      if (nowMs < this.interactUntilMs) {
        return this.getAnimationKey();
      }
      this.interactUntilMs = null;
    }

    this.state = 'idle';
    return this.getAnimationKey();
  }

  triggerInteract(
    nowMs: number = Date.now(),
    durationMs: number = DEFAULT_INTERACT_ANIMATION_MS,
  ): PlayerAnimationKey {
    this.state = 'interact';
    this.interactUntilMs = nowMs + Math.max(1, durationMs);
    return this.getAnimationKey();
  }

  stop(): PlayerAnimationKey {
    this.interactUntilMs = null;
    this.state = 'idle';
    return this.getAnimationKey();
  }

  reset(): void {
    this.state = 'idle';
    this.facing = 'down';
    this.interactUntilMs = null;
  }
}
