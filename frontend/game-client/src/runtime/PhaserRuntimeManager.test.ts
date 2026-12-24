// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

const destroyMock = vi.fn();
const setMock = vi.fn();

vi.mock('phaser', () => {
  class MockGame {
    registry = { set: setMock };
    destroy = destroyMock;
    scene = { isActive: () => false, start: vi.fn(), stop: vi.fn() };
  }
  return {
    default: {
      AUTO: 0,
      Scale: { FIT: 1, CENTER_BOTH: 1 },
      Game: MockGame,
      Scene: class {},
    },
  };
});

import { PhaserRuntimeManager } from './PhaserRuntimeManager';

describe('Phase 5.1: PhaserRuntimeManager', () => {
  it('prevents duplicate Phaser instances and destroys cleanly on exit', () => {
    const manager = new PhaserRuntimeManager();
    expect(manager.isRunning()).toBe(false);

    manager.start('game-root', 10);
    expect(manager.isRunning()).toBe(true);
    expect(manager.getActiveGameId()).toBe(10);

    // Starting a second game destroys the previous instance first
    manager.start('game-root', 20);
    expect(destroyMock).toHaveBeenCalledTimes(1);
    expect(manager.getActiveGameId()).toBe(20);

    manager.destroy();
    expect(destroyMock).toHaveBeenCalledTimes(2);
    expect(manager.isRunning()).toBe(false);
    expect(manager.getActiveGameId()).toBeNull();
  });
});
