import { describe, expect, it } from 'vitest';
import { getRoomBounds, isObjectSolid } from './CollisionRules';
import type { GameObjectData } from '../types/api';

function makeObj(type: string, config: Record<string, unknown> | null = null): GameObjectData {
  return {
    id: 1,
    room_id: 1,
    type,
    name: 'Test',
    x: 100,
    y: 100,
    sort_order: 1,
    config,
  };
}

describe('Phase 5.2: CollisionRules', () => {
  it('determines solid vs passable objects from validated type mapping', () => {
    expect(isObjectSolid(makeObj('door'))).toBe(true);
    expect(isObjectSolid(makeObj('door', { passable: true }))).toBe(false);
    expect(isObjectSolid(makeObj('npc'))).toBe(true);
    expect(isObjectSolid(makeObj('key'))).toBe(false);
    expect(isObjectSolid(makeObj('note'))).toBe(false);
    expect(isObjectSolid(makeObj('prop'))).toBe(false);
    expect(isObjectSolid(makeObj('prop', { solid: true }))).toBe(true);
    expect(isObjectSolid(makeObj('unknown_type', { solid: true }))).toBe(false);
  });

  it('clamps room bounds safely with sensible defaults', () => {
    expect(getRoomBounds(null)).toEqual({ width: 960, height: 540 });
    expect(getRoomBounds({ width: 100, height: 99999 })).toEqual({ width: 480, height: 4096 });
  });
});
