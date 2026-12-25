import type { GameObject, GameObjectType } from '../types/api';

export const OBJECT_TYPE_LABELS: Record<GameObjectType, string> = {
  door: 'Door',
  chest: 'Chest',
  key: 'Key',
  note: 'Note',
  book: 'Book',
  switch: 'Switch',
  npc: 'Character',
  terminal: 'Terminal',
  prop: 'Prop',
};

export const OBJECT_COORDINATE_MIN = -10_000;
export const OBJECT_COORDINATE_MAX = 100_000;

export type PositionedObject = Pick<GameObject, 'id' | 'name' | 'type' | 'x' | 'y'>;

export interface ObjectDraft {
  name: string;
  type: GameObjectType;
  x: number | string;
  y: number | string;
  configText: string;
}

export function coordinatesText(object: Pick<PositionedObject, 'x' | 'y'>): string {
  return Number.isFinite(object.x) && Number.isFinite(object.y)
    ? `X ${object.x} · Y ${object.y}`
    : 'Coordinates unavailable';
}
