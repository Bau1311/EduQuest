import { describe, expect, it } from 'vitest';
import { PLAYER_ANIM_KEYS } from '../assets/assetRegistry';
import { PlayerAnimationStateMachine } from './PlayerAnimationStateMachine';

describe('Phase 10 G2.3: PlayerAnimationStateMachine', () => {
  it('transitions cleanly across all 4 directions for walk and idle', () => {
    const machine = new PlayerAnimationStateMachine();
    expect(machine.getAnimationKey()).toBe(PLAYER_ANIM_KEYS.IDLE_DOWN);

    expect(machine.updateMovement({ x: 1, y: 0 }, false, 100)).toBe(PLAYER_ANIM_KEYS.WALK_RIGHT);
    expect(machine.updateMovement({ x: 0, y: 0 }, false, 120)).toBe(PLAYER_ANIM_KEYS.IDLE_RIGHT);

    expect(machine.updateMovement({ x: -1, y: 0 }, false, 140)).toBe(PLAYER_ANIM_KEYS.WALK_LEFT);
    expect(machine.updateMovement({ x: 0, y: -1 }, false, 160)).toBe(PLAYER_ANIM_KEYS.WALK_UP);
    expect(machine.updateMovement({ x: 0, y: 1 }, false, 180)).toBe(PLAYER_ANIM_KEYS.WALK_DOWN);
    expect(machine.updateMovement({ x: 0, y: 0 }, false, 200)).toBe(PLAYER_ANIM_KEYS.IDLE_DOWN);
  });

  it('handles interact state expiration, movement override, and inputBlocked without getting stuck', () => {
    const machine = new PlayerAnimationStateMachine();
    machine.updateMovement({ x: 0, y: -1 }, false, 100);

    // Enter interact facing up for 200ms (100 -> 300)
    expect(machine.triggerInteract(100, 200)).toBe(PLAYER_ANIM_KEYS.INTERACT_UP);
    expect(machine.updateMovement({ x: 0, y: 0 }, false, 250)).toBe(PLAYER_ANIM_KEYS.INTERACT_UP);

    // Expires cleanly after duration
    expect(machine.updateMovement({ x: 0, y: 0 }, false, 300)).toBe(PLAYER_ANIM_KEYS.IDLE_UP);

    // Movement immediately overrides interact
    expect(machine.triggerInteract(400, 300)).toBe(PLAYER_ANIM_KEYS.INTERACT_UP);
    expect(machine.updateMovement({ x: 1, y: 0 }, false, 450)).toBe(PLAYER_ANIM_KEYS.WALK_RIGHT);

    // Input blocked (pause/modal) forces idle immediately
    expect(machine.triggerInteract(500, 300)).toBe(PLAYER_ANIM_KEYS.INTERACT_RIGHT);
    expect(machine.updateMovement({ x: 0, y: 0 }, true, 520)).toBe(PLAYER_ANIM_KEYS.IDLE_RIGHT);
    expect(machine.getState()).toBe('idle');
  });
});
