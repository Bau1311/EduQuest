import { computed, ref } from 'vue';
import type { GameObject, GameObjectType, OpaqueJson } from '../types/api';

export type HistoryEntry =
  | { kind: 'move'; objectId: number; before: { x: number; y: number }; after: { x: number; y: number } }
  | { kind: 'create'; objectId: number; snapshot: { name: string; type: GameObjectType; x: number; y: number; config: OpaqueJson | null } }
  | { kind: 'delete'; objectId: number; snapshot: { name: string; type: GameObjectType; x: number; y: number; config: OpaqueJson | null } };

const MAX_HISTORY = 50;

export function useCanvasHistory() {
  const undoStack = ref<HistoryEntry[]>([]);
  const redoStack = ref<HistoryEntry[]>([]);

  const canUndo = computed(() => undoStack.value.length > 0);
  const canRedo = computed(() => redoStack.value.length > 0);

  function record(entry: HistoryEntry): void {
    undoStack.value.push(entry);
    if (undoStack.value.length > MAX_HISTORY) {
      undoStack.value.shift();
    }
    redoStack.value = [];
  }

  function popUndo(): HistoryEntry | undefined {
    const entry = undoStack.value.pop();
    if (entry) {
      redoStack.value.push(entry);
    }
    return entry;
  }

  function popRedo(): HistoryEntry | undefined {
    const entry = redoStack.value.pop();
    if (entry) {
      undoStack.value.push(entry);
    }
    return entry;
  }

  /**
   * When an object is recreated after undo/redo of a delete/create,
   * remap references from the old server ID to the newly created server ID.
   */
  function replaceObjectId(oldId: number, newId: number): void {
    const remap = (entries: HistoryEntry[]) => {
      for (const entry of entries) {
        if (entry.objectId === oldId) {
          entry.objectId = newId;
        }
      }
    };
    remap(undoStack.value);
    remap(redoStack.value);
  }

  function clear(): void {
    undoStack.value = [];
    redoStack.value = [];
  }

  return {
    canUndo,
    canRedo,
    record,
    popUndo,
    popRedo,
    replaceObjectId,
    clear,
  };
}

export function toObjectSnapshot(object: GameObject) {
  return {
    name: object.name,
    type: object.type,
    x: object.x,
    y: object.y,
    config: object.config ?? null,
  };
}
