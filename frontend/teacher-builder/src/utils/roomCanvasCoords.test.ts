import { describe, expect, it } from 'vitest';
import {
  computeFitTransform,
  DEFAULT_ROOM_HEIGHT,
  DEFAULT_ROOM_WIDTH,
  getRoomDimensions,
  isOutsideRoomBounds,
  screenToRoomCoords,
  snapAndClampCoord,
} from './roomCanvasCoords';

describe('Phase 2: roomCanvasCoords', () => {
  it('resolves room dimensions with Phaser defaults and clamping', () => {
    expect(getRoomDimensions(null)).toEqual({ width: DEFAULT_ROOM_WIDTH, height: DEFAULT_ROOM_HEIGHT });
    expect(getRoomDimensions([])).toEqual({ width: DEFAULT_ROOM_WIDTH, height: DEFAULT_ROOM_HEIGHT });
    expect(getRoomDimensions({ width: 1200, height: 800 })).toEqual({ width: 1200, height: 800 });
    expect(getRoomDimensions({ width: 100, height: 9999 })).toEqual({ width: 480, height: 4096 });
  });

  it('converts screen coordinates using top-left origin with zoom and pan', () => {
    const rect = { left: 100, top: 200 };
    // At zoom=1, pan=(0,0), (150, 260) -> (50, 60) (X right, Y down)
    expect(screenToRoomCoords(150, 260, rect, { zoom: 1, panX: 0, panY: 0 })).toEqual({ x: 50, y: 60 });

    // At zoom=2, pan=(40, 20): (140 + 200, 220 + 100) -> ((240-40)/2=100, (120-20)/2=50)
    expect(screenToRoomCoords(340, 320, rect, { zoom: 2, panX: 40, panY: 20 })).toEqual({ x: 100, y: 50 });

    // At zoom=0.5, pan=(-20, 10): (100+80, 200+60) -> ((80+20)/0.5=200, (60-10)/0.5=100)
    expect(screenToRoomCoords(180, 260, rect, { zoom: 0.5, panX: -20, panY: 10 })).toEqual({ x: 200, y: 100 });
  });

  it('rounds, snaps to grid, and clamps to room bounds', () => {
    const bounds = { width: 960, height: 540 };
    expect(snapAndClampCoord(101.6, 203.2, bounds, false)).toEqual({ x: 102, y: 203 });
    expect(snapAndClampCoord(52, 91, bounds, true, 48)).toEqual({ x: 48, y: 96 });
    expect(snapAndClampCoord(23, 25, bounds, true, 24)).toEqual({ x: 24, y: 24 });
    expect(snapAndClampCoord(-40, 999, bounds, false)).toEqual({ x: 0, y: 540 });
  });

  it('detects legacy out-of-bounds objects without mutating them', () => {
    const bounds = { width: 960, height: 540 };
    expect(isOutsideRoomBounds(120, 240, bounds)).toBe(false);
    expect(isOutsideRoomBounds(-10, 100, bounds)).toBe(true);
    expect(isOutsideRoomBounds(1200, 100, bounds)).toBe(true);
    expect(isOutsideRoomBounds(NaN, 100, bounds)).toBe(true);
  });

  it('computes fit transform centered inside viewport', () => {
    const fit = computeFitTransform(528, 318, { width: 960, height: 540 }, 24);
    expect(fit.zoom).toBe(0.5);
    expect(fit.panX).toBe(24);
    expect(fit.panY).toBe(24);
  });
});
