import type Phaser from 'phaser';
import type {
  InternalTilemapDescriptor,
  NormalizedRoomRenderModel,
  RoomRenderMode,
} from './roomLayoutAdapter';

export interface RoomRenderHandle {
  readonly mode: RoomRenderMode;
  readonly bounds: { width: number; height: number };
  readonly collisionLayers: Phaser.Tilemaps.TilemapLayer[];
  destroy(): void;
}

function renderFallbackGridRoom(
  scene: Phaser.Scene,
  model: NormalizedRoomRenderModel,
): RoomRenderHandle {
  const { width, height } = model.bounds;
  const disposables: Array<{ destroy: () => void }> = [];

  const floor = scene.add.grid(
    width / 2,
    height / 2,
    width,
    height,
    model.gridCellSize,
    model.gridCellSize,
    0x1e293b,
    1,
    0x334155,
    0.35,
  );
  floor.setDepth(0);
  disposables.push(floor);

  if (typeof scene.add.graphics === 'function') {
    const border = scene.add.graphics();
    border.lineStyle(4, 0x475569, 0.9);
    border.strokeRect(2, 2, width - 4, height - 4);
    border.setDepth(1);
    disposables.push(border);
  }

  return {
    mode: 'fallback_grid',
    bounds: model.bounds,
    collisionLayers: [],
    destroy(): void {
      for (const item of disposables) {
        item.destroy();
      }
      disposables.length = 0;
    },
  };
}

function tryRenderTilemapRoom(
  scene: Phaser.Scene,
  model: NormalizedRoomRenderModel,
  descriptor: InternalTilemapDescriptor,
): RoomRenderHandle | null {
  if (
    !scene.make ||
    typeof scene.make.tilemap !== 'function' ||
    !scene.cache?.tilemap?.exists(descriptor.tilemapKey) ||
    !scene.textures?.exists(descriptor.tilesetTextureKey)
  ) {
    return null;
  }

  let tilemap: Phaser.Tilemaps.Tilemap | null = null;
  try {
    tilemap = scene.make.tilemap({ key: descriptor.tilemapKey });
    const tileset = tilemap.addTilesetImage(
      descriptor.tilesetName,
      descriptor.tilesetTextureKey,
    );
    if (!tileset) {
      tilemap.destroy();
      return null;
    }

    const createdLayers: Phaser.Tilemaps.TilemapLayer[] = [];
    const collisionLayers: Phaser.Tilemaps.TilemapLayer[] = [];

    if (descriptor.floorLayerName) {
      const floorLayer = tilemap.createLayer(descriptor.floorLayerName, tileset, 0, 0);
      if (floorLayer) {
        floorLayer.setDepth(0);
        createdLayers.push(floorLayer);
      }
    }

    if (descriptor.collisionLayerName) {
      const collisionLayer = tilemap.createLayer(descriptor.collisionLayerName, tileset, 0, 0);
      if (collisionLayer) {
        collisionLayer.setDepth(2);
        collisionLayer.setCollisionByExclusion([-1]);
        createdLayers.push(collisionLayer);
        collisionLayers.push(collisionLayer);
      }
    }

    if (createdLayers.length === 0) {
      tilemap.destroy();
      return null;
    }

    const bounds = {
      width: Math.max(model.bounds.width, tilemap.widthInPixels || 0),
      height: Math.max(model.bounds.height, tilemap.heightInPixels || 0),
    };

    const activeTilemap = tilemap;
    return {
      mode: 'tilemap',
      bounds,
      collisionLayers,
      destroy(): void {
        for (const layer of createdLayers) {
          layer.destroy();
        }
        activeTilemap.destroy();
      },
    };
  } catch {
    tilemap?.destroy();
    return null;
  }
}

export function renderRoomSurface(
  scene: Phaser.Scene,
  model: NormalizedRoomRenderModel,
): RoomRenderHandle {
  if (model.renderMode === 'tilemap' && model.tilemapDescriptor !== null) {
    const tilemapHandle = tryRenderTilemapRoom(scene, model, model.tilemapDescriptor);
    if (tilemapHandle !== null) {
      return tilemapHandle;
    }
  }

  return renderFallbackGridRoom(scene, model);
}
