import Phaser from 'phaser';

export interface MovementVector {
  x: number;
  y: number;
}

export class InputManager {
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private wasd: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  } | null = null;
  private interactKey: Phaser.Input.Keyboard.Key | null = null;
  private pauseKey: Phaser.Input.Keyboard.Key | null = null;

  constructor(scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard;
    if (!keyboard) {
      return;
    }

    this.cursors = keyboard.createCursorKeys();
    this.wasd = {
      up: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
      down: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
      left: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
      right: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
    };
    this.interactKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, false);
    this.pauseKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC, false);
  }

  getMovementVector(): MovementVector {
    let x = 0;
    let y = 0;

    if (this.cursors?.left.isDown || this.wasd?.left.isDown) {
      x -= 1;
    }
    if (this.cursors?.right.isDown || this.wasd?.right.isDown) {
      x += 1;
    }
    if (this.cursors?.up.isDown || this.wasd?.up.isDown) {
      y -= 1;
    }
    if (this.cursors?.down.isDown || this.wasd?.down.isDown) {
      y += 1;
    }

    if (x !== 0 && y !== 0) {
      const invSqrt2 = Math.SQRT1_2;
      x *= invSqrt2;
      y *= invSqrt2;
    }

    return { x, y };
  }

  isInteractJustPressed(): boolean {
    return this.interactKey ? Phaser.Input.Keyboard.JustDown(this.interactKey) : false;
  }

  isPauseJustPressed(): boolean {
    return this.pauseKey ? Phaser.Input.Keyboard.JustDown(this.pauseKey) : false;
  }

  destroy(): void {
    this.cursors = null;
    this.wasd = null;
    this.interactKey = null;
    this.pauseKey = null;
  }
}
