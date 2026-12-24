import { describe, expect, it, vi } from 'vitest';
import type { RoomData } from '../types/api';
import {
  defaultRoomLayoutAdapter,
  type NormalizedRoomRenderModel,
} from './roomLayoutAdapter';
import { renderRoomSurface } from './RoomRenderer';

describe('Phase 10 G2.4: RoomLayoutAdapter & RoomRenderer Preparation', () => {
  it('consumes only approved layout fields and always resolves to fallback_grid', () => {
    const room: RoomData = {
      id: 7,
      game_id: 1,
      name: 'Vault',
      description: null,
      sort_order: 1,
      layout: {
        width: 1200,
        height: 800,
        spawn_x: 9999,
        spawn_y: -50,
        requires_previous_room: true,
      },
    };

    const model = defaultRoomLayoutAdapter.normalize(room);
    expect(model.renderMode).toBe('fallback_grid');
    expect(model.tilemapDescriptor).toBeNull();
    expect(model.bounds).toEqual({ width: 1200, height: 800 });
    // Spawn coordinates clamped safely within bounds
    expect(model.spawn.x).toBe(1176);
    expect(model.spawn.y).toBe(24);
  });

  it('renders fallback grid room and disposes cleanly on destroy', () => {
    const gridDestroy = vi.fn();
    const graphicsDestroy = vi.fn();

    const mockScene = {
      add: {
        grid: () => ({
          setDepth: vi.fn(),
          destroy: gridDestroy,
        }),
        graphics: () => ({
          lineStyle: vi.fn(),
          strokeRect: vi.fn(),
          setDepth: vi.fn(),
          destroy: graphicsDestroy,
        }),
      },
    } as unknown as import('phaser').Scene;

    const model = defaultRoomLayoutAdapter.normalize({
      id: 1,
      game_id: 1,
      name: 'Lobby',
      description: null,
      sort_order: 1,
      layout: null,
    });

    const handle = renderRoomSurface(mockScene, model);
    expect(handle.mode).toBe('fallback_grid');
    expect(handle.collisionLayers).toEqual([]);

    handle.destroy();
    expect(gridDestroy).toHaveBeenCalledTimes(1);
    expect(graphicsDestroy).toHaveBeenCalledTimes(1);
  });

  it('supports internal tilemap fixture and falls back to grid when tilemap asset is missing', () => {
    const layerDestroy = vi.fn();
    const tilemapDestroy = vi.fn();
    const setCollisionByExclusion = vi.fn();

    const tilemapScene = {
      cache: { tilemap: { exists: (k: string) => k === 'fixture.map' } },
      textures: { exists: (k: string) => k === 'fixture.tileset' },
      make: {
        tilemap: () => ({
          widthInPixels: 1024,
          heightInPixels: 640,
          addTilesetImage: () => ({ name: 'tiles' }),
          createLayer: (name: string) => ({
            name,
            setDepth: vi.fn(),
            setCollisionByExclusion,
            destroy: layerDestroy,
          }),
          destroy: tilemapDestroy,
        }),
      },
      add: {
        grid: vi.fn(),
      },
    } as unknown as import('phaser').Scene;

    const fixtureModel: NormalizedRoomRenderModel = {
      roomId: 1,
      bounds: { width: 960, height: 540 },
      spawn: { x: 100, y: 100 },
      gridCellSize: 48,
      renderMode: 'tilemap',
      tilemapDescriptor: {
        tilemapKey: 'fixture.map',
        tilesetName: 'tiles',
        tilesetTextureKey: 'fixture.tileset',
        tileSize: 32,
        floorLayerName: 'floor',
        collisionLayerName: 'walls',
      },
    };

    const handle = renderRoomSurface(tilemapScene, fixtureModel);
    expect(handle.mode).toBe('tilemap');
    expect(handle.bounds).toEqual({ width: 1024, height: 640 });
    expect(handle.collisionLayers).toHaveLength(1);
    expect(setCollisionByExclusion).toHaveBeenCalledWith([-1]);

    handle.destroy();
    expect(layerDestroy).toHaveBeenCalledTimes(2);
    expect(tilemapDestroy).toHaveBeenCalledTimes(1);

    // Missing tilemap asset cleanly falls back to fallback_grid
    const fallbackGridDestroy = vi.fn();
    const missingAssetScene = {
      cache: { tilemap: { exists: () => false } },
      textures: { exists: () => false },
      add: {
        grid: () => ({ setDepth: vi.fn(), destroy: fallbackGridDestroy }),
      },
    } as unknown as import('phaser').Scene;

    const fallbackHandle = renderRoomSurface(missingAssetScene, fixtureModel);
    expect(fallbackHandle.mode).toBe('fallback_grid');
    fallbackHandle.destroy();
    expect(fallbackGridDestroy).toHaveBeenCalledTimes(1);
  });
});
