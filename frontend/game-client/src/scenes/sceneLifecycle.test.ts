import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runtimeState } from '../services/runtimeState';
import type { LoadedGameBundle } from '../types/api';
import { HudScene } from './HudScene';
import { WorldScene } from './WorldScene';

vi.mock('phaser', () => ({
  default: {
    Scene: class {
      events = new EventEmitter();
      game = { events: new EventEmitter() };
      input = { keyboard: null };
      scene = { isActive: () => true };
      time = { addEvent: () => ({ remove: vi.fn() }) };
      add = {
        text: () => {
          const text = {
            setText: vi.fn(() => text),
            setOrigin: () => text,
            setVisible: () => text,
            setInteractive: () => text,
            on: () => text,
          };
          this.events.once('destroy', () => {
            text.setText.mockImplementation(() => {
              throw new Error('Tried to update destroyed Phaser text');
            });
          });
          return text;
        },
      };
    },
    Scenes: { Events: { SHUTDOWN: 'shutdown', DESTROY: 'destroy' } },
  },
}));

function gameBundle(roomName: string, version: number): LoadedGameBundle {
  return {
    game: {
      id: 1,
      course_id: 1,
      title: 'Escape Room',
      description: null,
      status: 'published',
      version,
      published_at: null,
    },
    rooms: [{
      room: { id: 10, game_id: 1, name: roomName, description: null, sort_order: 1, layout: null },
      objects: [],
      challenges: [],
    }],
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Returning to the game launcher', () => {
  it('loads a republished room after Phaser destroys the previous HUD', ({ onTestFinished }) => {
    runtimeState.setBundle(gameBundle('Original room', 1));
    const oldHud = new HudScene();
    oldHud.create();
    onTestFinished(() => {
      oldHud.events.emit('shutdown');
      runtimeState.reset();
    });

    runtimeState.reset();
    oldHud.events.emit('destroy');

    expect(() => runtimeState.setBundle(gameBundle('Edited room', 2))).not.toThrow();
    const newHud = new HudScene();
    onTestFinished(() => {
      newHud.events.emit('destroy');
    });
    const addText = vi.spyOn(newHud.add, 'text');
    newHud.create();
    expect(addText.mock.results[1]?.value.setText).toHaveBeenCalledWith('Room 1/1: Edited room');
  });

  it('unsubscribes the old world when Phaser destroys it directly', ({ onTestFinished }) => {
    const world = new WorldScene();
    const getRoom = vi.spyOn(runtimeState, 'getCurrentRoomBundle').mockReturnValue(null);
    world.create();
    onTestFinished(() => {
      world.events.emit('shutdown');
      runtimeState.reset();
    });
    expect(getRoom).toHaveBeenCalled();

    world.events.emit('destroy');
    getRoom.mockClear();
    runtimeState.setBundle(gameBundle('Replacement room', 2));

    expect(getRoom).not.toHaveBeenCalled();
  });
});

describe('Game availability during play', () => {
  it.for(['unpublished', 'republished'] as const)(
    'exits an idle game after the teacher has %s it',
    async (status, { onTestFinished }) => {
      vi.useFakeTimers();
      const bundle = gameBundle('Original room', 1);
      const fetchMock = vi.fn()
        .mockRejectedValueOnce(new TypeError('Temporary network error'))
        .mockResolvedValueOnce(status === 'unpublished'
          ? new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 })
          : new Response(JSON.stringify({ data: { ...bundle.game, version: 2 } })));
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(runtimeState, 'getCurrentRoomBundle').mockReturnValue(null);
      runtimeState.setBundle(bundle);

      const world = new WorldScene();
      const exit = vi.fn();
      world.game.events.on('exit-to-launcher', exit);
      world.create();
      onTestFinished(() => {
        world.events.emit('destroy');
        runtimeState.reset();
      });

      await vi.advanceTimersByTimeAsync(5_000);
      expect(exit).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(exit).toHaveBeenCalledExactlyOnceWith('game-unavailable');
      await vi.advanceTimersByTimeAsync(5_000);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );

  it('ignores a closure response from a game the student has already left', async ({ onTestFinished }) => {
    vi.useFakeTimers();
    let finishRequest: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => {
      finishRequest = resolve;
    }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(runtimeState, 'getCurrentRoomBundle').mockReturnValue(null);
    runtimeState.setBundle(gameBundle('Original room', 1));

    const world = new WorldScene();
    const exit = vi.fn();
    world.game.events.on('exit-to-launcher', exit);
    world.create();
    onTestFinished(() => {
      world.events.emit('destroy');
      runtimeState.reset();
    });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    world.events.emit('destroy');
    runtimeState.reset();
    finishRequest?.(new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 }));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(exit).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
