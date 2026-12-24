import { describe, expect, it, vi } from 'vitest';

const setVelocityMock = vi.fn();
const setCollideWorldBoundsMock = vi.fn();
const setDepthMock = vi.fn();
const destroySpriteMock = vi.fn();

vi.mock('phaser', () => ({
  default: {
    Scene: class {},
  },
}));

import { PlayerController } from './PlayerController';

function makeMockScene() {
  return {
    physics: {
      add: {
        sprite: () => ({
          setVelocity: setVelocityMock,
          setCollideWorldBounds: setCollideWorldBoundsMock,
          setDepth: setDepthMock,
          destroy: destroySpriteMock,
        }),
      },
    },
  } as unknown as import('phaser').Scene;
}

describe('Phase 5.2: PlayerController', () => {
  it('moves, updates facing direction, stops when paused/blocked, and cleans up', () => {
    setVelocityMock.mockReset();
    const player = new PlayerController(makeMockScene(), 100, 100, 200);

    player.update({ x: 1, y: 0 }, false);
    expect(setVelocityMock).toHaveBeenLastCalledWith(200, 0);
    expect(player.getFacing()).toBe('right');

    player.update({ x: 0, y: -1 }, false);
    expect(setVelocityMock).toHaveBeenLastCalledWith(0, -200);
    expect(player.getFacing()).toBe('up');

    // Input blocked (pause or modal active) stops player
    player.update({ x: 1, y: 0 }, true);
    expect(setVelocityMock).toHaveBeenLastCalledWith(0, 0);

    player.destroy();
    expect(destroySpriteMock).toHaveBeenCalledTimes(1);
  });
});
