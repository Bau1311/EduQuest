import Phaser from 'phaser';
import { InteractiveObject } from '../entities/InteractiveObject';
import { PlayerController } from '../entities/PlayerController';
import { runtimeState } from '../services/runtimeState';
import { getRoomBounds } from '../systems/CollisionRules';
import { InputManager } from '../systems/InputManager';
import { findNearestInteractable, triggerObjectInteraction } from '../systems/InteractionSystem';
import { SCENE_KEYS } from './BootScene';

export class WorldScene extends Phaser.Scene {
  private inputManager: InputManager | null = null;
  private player: PlayerController | null = null;
  private renderedObjects: InteractiveObject[] = [];
  private currentRenderedRoomId: number | null = null;
  private unsubscribeState: (() => void) | null = null;

  constructor() {
    super({ key: SCENE_KEYS.WORLD });
  }

  create(): void {
    this.inputManager = new InputManager(this);

    if (!this.scene.isActive(SCENE_KEYS.HUD)) {
      this.scene.launch(SCENE_KEYS.HUD);
    }

    this.renderActiveRoom();

    this.unsubscribeState = runtimeState.subscribe((state) => {
      const activeRoom = runtimeState.getCurrentRoomBundle();
      if (activeRoom && activeRoom.room.id !== this.currentRenderedRoomId) {
        this.renderActiveRoom();
      }
      if (state.isPaused) {
        this.player?.stop();
      }
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cleanup();
    });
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
    const bounds = getRoomBounds(roomBundle.room.layout);

    this.physics.world.setBounds(0, 0, bounds.width, bounds.height);
    this.cameras.main.setBounds(0, 0, bounds.width, bounds.height);

    const floor = this.add.grid(
      bounds.width / 2,
      bounds.height / 2,
      bounds.width,
      bounds.height,
      48,
      48,
      0x1e293b,
      1,
      0x334155,
      0.35,
    );
    floor.setDepth(0);

    const spawnX =
      typeof roomBundle.room.layout?.spawn_x === 'number'
        ? roomBundle.room.layout.spawn_x
        : Math.min(120, bounds.width / 2);
    const spawnY =
      typeof roomBundle.room.layout?.spawn_y === 'number'
        ? roomBundle.room.layout.spawn_y
        : Math.min(120, bounds.height / 2);

    this.player = new PlayerController(this, spawnX, spawnY);
    this.cameras.main.startFollow(this.player.sprite, true, 0.15, 0.15);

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
    for (const obj of this.renderedObjects) {
      obj.destroy();
    }
    this.renderedObjects = [];
    this.player?.destroy();
    this.player = null;
  }

  private cleanup(): void {
    this.unsubscribeState?.();
    this.unsubscribeState = null;
    this.inputManager?.destroy();
    this.inputManager = null;
    this.clearRoomEntities();
  }
}
