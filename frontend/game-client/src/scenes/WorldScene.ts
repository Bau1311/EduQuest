import Phaser from 'phaser';
import { InteractiveObject } from '../entities/InteractiveObject';
import { PlayerController } from '../entities/PlayerController';
import { gameDataService } from '../services/gameDataService';
import { runtimeState } from '../services/runtimeState';
import { InputManager } from '../systems/InputManager';
import {
  cancelPendingInteraction,
  findNearestInteractable,
  triggerObjectInteraction,
} from '../systems/InteractionSystem';
import { defaultRoomLayoutAdapter } from '../world/roomLayoutAdapter';
import { renderRoomSurface, type RoomRenderHandle } from '../world/RoomRenderer';
import { SCENE_KEYS } from './BootScene';

export class WorldScene extends Phaser.Scene {
  private inputManager: InputManager | null = null;
  private player: PlayerController | null = null;
  private roomRenderHandle: RoomRenderHandle | null = null;
  private renderedObjects: InteractiveObject[] = [];
  private currentRenderedRoomId: number | null = null;
  private unsubscribeState: (() => void) | null = null;
  private stopWatchingGame: (() => void) | null = null;

  constructor() {
    super({ key: SCENE_KEYS.WORLD });
  }

  create(): void {
    this.inputManager = new InputManager(this);

    const cleanup = () => {
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      this.cleanup();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);

    if (!this.scene.isActive(SCENE_KEYS.HUD)) {
      this.scene.launch(SCENE_KEYS.HUD);
    }

    try {
      this.renderActiveRoom();
    } catch (err) {
      console.error('Failed to render initial room in WorldScene:', err);
      runtimeState.setError('Unable to render game room. Returning to game list.');
      this.game.events.emit('exit-to-launcher');
      return;
    }

    this.unsubscribeState = runtimeState.subscribe((state) => {
      const activeRoom = runtimeState.getCurrentRoomBundle();
      if (activeRoom && activeRoom.room.id !== this.currentRenderedRoomId) {
        try {
      this.renderActiveRoom();
    } catch (err) {
      console.error('Failed to render initial room in WorldScene:', err);
      runtimeState.setError('Unable to render game room. Returning to game list.');
      this.game.events.emit('exit-to-launcher');
      return;
    }
      }
      if (state.isPaused) {
        this.player?.stop();
      }
    });

    const game = runtimeState.getState().bundle?.game;
    if (game) {
      this.stopWatchingGame = gameDataService.watchAvailability(game, () => {
        this.game.events.emit('exit-to-launcher', 'game-unavailable');
      });
    }
  }

  update(): void {
    if (!this.player || !this.inputManager) {
      return;
    }

    if (this.inputManager.isPauseJustPressed()) {
      const current = runtimeState.getState().isPaused;
      runtimeState.setPaused(!current);
      return;
    }

    const blocked = runtimeState.isInputBlocked();
    this.player.update(this.inputManager.getMovementVector(), blocked);

    if (blocked) {
      return;
    }

    const roomBundle = runtimeState.getCurrentRoomBundle();
    if (!roomBundle) {
      return;
    }

    const nearest = findNearestInteractable(
      this.player.sprite.x,
      this.player.sprite.y,
      roomBundle.objects,
    );
    runtimeState.setNearbyObject(nearest);

    if (nearest && this.inputManager.isInteractJustPressed()) {
      this.player.triggerInteract();
      void triggerObjectInteraction(nearest, roomBundle.challenges);
    }
  }

  private renderActiveRoom(): void {
    this.clearRoomEntities();

    const roomBundle = runtimeState.getCurrentRoomBundle();
    if (!roomBundle) {
      return;
    }

    this.currentRenderedRoomId = roomBundle.room.id;
    const renderModel = defaultRoomLayoutAdapter.normalize(roomBundle.room);
    this.roomRenderHandle = renderRoomSurface(this, renderModel);
    const bounds = this.roomRenderHandle.bounds;

    this.physics.world.setBounds(0, 0, bounds.width, bounds.height);
    this.cameras.main.setBounds(0, 0, bounds.width, bounds.height);

    this.player = new PlayerController(this, renderModel.spawn.x, renderModel.spawn.y);
    this.cameras.main.startFollow(this.player.sprite, true, 0.15, 0.15);

    for (const collisionLayer of this.roomRenderHandle.collisionLayers) {
      this.physics.add.collider(this.player.sprite, collisionLayer);
    }

    const solidGroup = this.physics.add.staticGroup();
    const sortedObjects = [...roomBundle.objects].sort((a, b) => a.sort_order - b.sort_order);

    for (const objData of sortedObjects) {
      const entity = new InteractiveObject(this, objData);
      this.renderedObjects.push(entity);
      if (entity.isSolid) {
        solidGroup.add(entity.sprite);
      }
    }

    this.physics.add.collider(this.player.sprite, solidGroup);
  }

  private clearRoomEntities(): void {
    cancelPendingInteraction();
    this.roomRenderHandle?.destroy();
    this.roomRenderHandle = null;
    for (const obj of this.renderedObjects) {
      obj.destroy();
    }
    this.renderedObjects = [];
    this.player?.destroy();
    this.player = null;
  }

  private cleanup(): void {
    this.stopWatchingGame?.();
    this.stopWatchingGame = null;
    this.unsubscribeState?.();
    this.unsubscribeState = null;
    this.inputManager?.destroy();
    this.inputManager = null;
    this.clearRoomEntities();
  }
}
