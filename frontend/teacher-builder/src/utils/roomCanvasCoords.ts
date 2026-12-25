import type { OpaqueJson } from '../types/api';

export const DEFAULT_ROOM_WIDTH = 960;
export const DEFAULT_ROOM_HEIGHT = 540;
export const DEFAULT_GRID_SIZE = 48;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 2.5;

export interface RoomBounds {
  width: number;
  height: number;
}

export interface CanvasTransform {
  zoom: number;
  panX: number;
  panY: number;
}

/**
 * Resolve room pixel dimensions using the same bounds logic as Phaser's `getRoomBounds`.
 */
export function getRoomDimensions(layout: OpaqueJson | null | undefined): RoomBounds {
  const record =
    layout !== null && typeof layout === 'object' && !Array.isArray(layout)
      ? (layout as Record<string, unknown>)
      : null;
  const rawWidth = typeof record?.width === 'number' && Number.isFinite(record.width)
    ? record.width
    : DEFAULT_ROOM_WIDTH;
  const rawHeight = typeof record?.height === 'number' && Number.isFinite(record.height)
    ? record.height
    : DEFAULT_ROOM_HEIGHT;

  return {
    width: Math.round(Math.max(480, Math.min(4096, rawWidth))),
    height: Math.round(Math.max(360, Math.min(4096, rawHeight))),
  };
}

/**
 * Convert viewport client coordinates to unrounded room pixel coordinates
 * (top-left origin, X right, Y down), accounting for pan and zoom.
 */
export function screenToRoomCoords(
  clientX: number,
  clientY: number,
  viewportRect: Pick<DOMRect, 'left' | 'top'>,
  transform: CanvasTransform,
): { x: number; y: number } {
  const safeZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, transform.zoom));
  return {
    x: (clientX - viewportRect.left - transform.panX) / safeZoom,
    y: (clientY - viewportRect.top - transform.panY) / safeZoom,
  };
}

/**
 * Round to integer room coordinates, optionally snapping to a grid step,
 * and clamp within `[0..width]` x `[0..height]`.
 */
export function snapAndClampCoord(
  rawX: number,
  rawY: number,
  bounds: RoomBounds,
  gridSnap: boolean,
  snapStep = DEFAULT_GRID_SIZE,
): { x: number; y: number } {
  const step = gridSnap && snapStep > 1 ? snapStep : 1;
  const snappedX = Math.round(rawX / step) * step;
  const snappedY = Math.round(rawY / step) * step;

  return {
    x: Math.max(0, Math.min(bounds.width, Math.round(snappedX))),
    y: Math.max(0, Math.min(bounds.height, Math.round(snappedY))),
  };
}

export function isOutsideRoomBounds(x: number, y: number, bounds: RoomBounds): boolean {
  return !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > bounds.width || y < 0 || y > bounds.height;
}

export function computeFitTransform(
  viewportWidth: number,
  viewportHeight: number,
  bounds: RoomBounds,
  padding = 24,
): CanvasTransform {
  if (viewportWidth <= 0 || viewportHeight <= 0) {
    return { zoom: 1, panX: 0, panY: 0 };
  }
  const usableW = Math.max(120, viewportWidth - padding * 2);
  const usableH = Math.max(120, viewportHeight - padding * 2);
  const zoom = Math.max(
    MIN_ZOOM,
    Math.min(1, Math.min(usableW / bounds.width, usableH / bounds.height)),
  );
  const scaledW = bounds.width * zoom;
  const scaledH = bounds.height * zoom;
  return {
    zoom: Number(zoom.toFixed(3)),
    panX: Math.round((viewportWidth - scaledW) / 2),
    panY: Math.round((viewportHeight - scaledH) / 2),
  };
}
