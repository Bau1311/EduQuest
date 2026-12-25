import type { ChallengeType, GameObjectType } from '../types/api';
import type {
  MapTemplate,
  MapTemplateObject,
  MapTemplateRoom,
  MapValidationIssue,
  MapValidationResult,
} from '../types/mapTemplate';

const VALID_OBJECT_TYPES: ReadonlySet<GameObjectType> = new Set([
  'door',
  'chest',
  'key',
  'note',
  'book',
  'switch',
  'npc',
  'terminal',
  'prop',
]);

const VALID_CHALLENGE_TYPES: ReadonlySet<ChallengeType> = new Set([
  'multiple_choice',
  'text_answer',
  'code_cipher',
  'sequence_order',
  'item_interaction',
]);

const SOLID_BY_DEFAULT: ReadonlySet<string> = new Set(['door', 'chest', 'npc', 'terminal']);
const PASSABLE_BY_DEFAULT: ReadonlySet<string> = new Set(['key', 'note', 'book', 'switch']);

const MIN_ROOM_WIDTH = 480;
const MAX_ROOM_WIDTH = 4096;
const MIN_ROOM_HEIGHT = 360;
const MAX_ROOM_HEIGHT = 4096;
const SPAWN_MARGIN = 24;
const SOLID_OVERLAP_RADIUS = 24;
const SOLID_NEAR_RADIUS = 48;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Mirrors `CollisionRules.isObjectSolid` in Phaser Game Client.
 */
export function isTemplateObjectSolid(obj: Pick<MapTemplateObject, 'type' | 'config'>): boolean {
  const cfg = isPlainRecord(obj.config) ? obj.config : null;
  if (SOLID_BY_DEFAULT.has(obj.type)) {
    return cfg?.passable !== true;
  }
  if (PASSABLE_BY_DEFAULT.has(obj.type)) {
    return false;
  }
  if (obj.type === 'prop') {
    return cfg?.solid === true;
  }
  return false;
}

function isCollectibleObject(obj: MapTemplateObject): boolean {
  if (obj.type === 'key') {
    return true;
  }
  return isPlainRecord(obj.config) && obj.config.collectible === true;
}

function getObjectItemKey(obj: MapTemplateObject): string | null {
  if (!isPlainRecord(obj.config)) {
    return null;
  }
  return typeof obj.config.item_key === 'string' && obj.config.item_key.trim() !== ''
    ? obj.config.item_key
    : null;
}

export function validateMapTemplate(
  template: MapTemplate,
  existingCatalogIds: readonly string[] = [],
): MapValidationResult {
  const errors: MapValidationIssue[] = [];
  const warnings: MapValidationIssue[] = [];
  const unverifiable: MapValidationIssue[] = [];

  const pushIssue = (issue: MapValidationIssue): void => {
    if (issue.severity === 'ERROR') errors.push(issue);
    else if (issue.severity === 'WARNING') warnings.push(issue);
    else unverifiable.push(issue);
  };

  // A. Structural: Template ID uniqueness
  if (!template.id.trim()) {
    pushIssue({
      code: 'EMPTY_TEMPLATE_ID',
      severity: 'ERROR',
      message: 'Map template id must not be empty.',
    });
  } else if (existingCatalogIds.includes(template.id)) {
    pushIssue({
      code: 'DUPLICATE_TEMPLATE_ID',
      severity: 'ERROR',
      message: `Duplicate map template id "${template.id}".`,
    });
  }

  const roomMap = new Map<string, MapTemplateRoom>();
  const objectMapByRoom = new Map<string, Map<string, MapTemplateObject>>();
  const challengeMap = new Map<string, { roomKey: string; type: ChallengeType }>();
  const sortOrders = new Set<number>();

  let totalObjects = 0;
  let totalChallenges = 0;

  for (const room of template.rooms) {
    if (roomMap.has(room.key)) {
      pushIssue({
        code: 'DUPLICATE_ROOM_KEY',
        severity: 'ERROR',
        message: `Duplicate room key "${room.key}".`,
        roomKey: room.key,
      });
    } else {
      roomMap.set(room.key, room);
    }

    // B. Room order uniqueness & validity
    if (!Number.isInteger(room.sortOrder) || room.sortOrder < 1) {
      pushIssue({
        code: 'INVALID_SORT_ORDER',
        severity: 'ERROR',
        message: `Room "${room.key}" has invalid sortOrder ${room.sortOrder}.`,
        roomKey: room.key,
      });
    } else if (sortOrders.has(room.sortOrder)) {
      pushIssue({
        code: 'DUPLICATE_SORT_ORDER',
        severity: 'ERROR',
        message: `Duplicate sortOrder ${room.sortOrder} on room "${room.key}".`,
        roomKey: room.key,
      });
    } else {
      sortOrders.add(room.sortOrder);
    }

    // Objects in room
    const objMap = new Map<string, MapTemplateObject>();
    objectMapByRoom.set(room.key, objMap);
    for (const obj of room.objects) {
      totalObjects += 1;
      if (objMap.has(obj.key)) {
        pushIssue({
          code: 'DUPLICATE_OBJECT_KEY',
          severity: 'ERROR',
          message: `Duplicate object key "${obj.key}" in room "${room.key}".`,
          roomKey: room.key,
          objectKey: obj.key,
        });
      } else {
        objMap.set(obj.key, obj);
      }

      if (!VALID_OBJECT_TYPES.has(obj.type)) {
        pushIssue({
          code: 'UNSUPPORTED_OBJECT_TYPE',
          severity: 'ERROR',
          message: `Unsupported object type "${String(obj.type)}" on "${obj.key}".`,
          roomKey: room.key,
          objectKey: obj.key,
        });
      }
    }

    // E. Room bounds & F. Spawn collision
    const { width, height, spawn_x, spawn_y } = room.layout;
    const validWidth = Number.isFinite(width) && width >= MIN_ROOM_WIDTH && width <= MAX_ROOM_WIDTH;
    const validHeight = Number.isFinite(height) && height >= MIN_ROOM_HEIGHT && height <= MAX_ROOM_HEIGHT;
    if (!validWidth || !validHeight) {
      pushIssue({
        code: 'INVALID_ROOM_DIMENSIONS',
        severity: 'ERROR',
        message: `Room "${room.key}" dimensions (${width}x${height}) must be within ${MIN_ROOM_WIDTH}..${MAX_ROOM_WIDTH} x ${MIN_ROOM_HEIGHT}..${MAX_ROOM_HEIGHT}.`,
        roomKey: room.key,
      });
    } else {
      const validSpawn =
        Number.isFinite(spawn_x) &&
        Number.isFinite(spawn_y) &&
        spawn_x >= SPAWN_MARGIN &&
        spawn_x <= width - SPAWN_MARGIN &&
        spawn_y >= SPAWN_MARGIN &&
        spawn_y <= height - SPAWN_MARGIN;

      if (!validSpawn) {
        pushIssue({
          code: 'SPAWN_OUT_OF_BOUNDS',
          severity: 'ERROR',
          message: `Spawn (${spawn_x}, ${spawn_y}) is outside valid bounds of room "${room.key}".`,
          roomKey: room.key,
        });
      }

      for (const obj of room.objects) {
        if (!Number.isFinite(obj.x) || !Number.isFinite(obj.y) || obj.x < 0 || obj.x > width || obj.y < 0 || obj.y > height) {
          pushIssue({
            code: 'OBJECT_OUT_OF_BOUNDS',
            severity: 'ERROR',
            message: `Object "${obj.key}" at (${obj.x}, ${obj.y}) is outside room "${room.key}" (${width}x${height}).`,
            roomKey: room.key,
            objectKey: obj.key,
          });
        }

        if (validSpawn && isTemplateObjectSolid(obj)) {
          const dist = Math.hypot(obj.x - spawn_x, obj.y - spawn_y);
          if (dist < SOLID_OVERLAP_RADIUS) {
            pushIssue({
              code: 'SPAWN_OVERLAPS_SOLID_OBJECT',
              severity: 'ERROR',
              message: `Spawn overlaps solid object "${obj.key}" in room "${room.key}".`,
              roomKey: room.key,
              objectKey: obj.key,
            });
          } else if (dist < SOLID_NEAR_RADIUS) {
            pushIssue({
              code: 'SPAWN_NEAR_SOLID_OBJECT',
              severity: 'WARNING',
              message: `Spawn is within ${SOLID_NEAR_RADIUS}px of solid object "${obj.key}"; exact Phaser hitbox is resolved at runtime.`,
              roomKey: room.key,
              objectKey: obj.key,
            });
          }
        }
      }
    }

    // G. Challenges in room
    for (const ch of room.challenges) {
      totalChallenges += 1;
      if (challengeMap.has(ch.key)) {
        pushIssue({
          code: 'DUPLICATE_CHALLENGE_KEY',
          severity: 'ERROR',
          message: `Duplicate challenge key "${ch.key}".`,
          roomKey: room.key,
          challengeKey: ch.key,
        });
      } else {
        challengeMap.set(ch.key, { roomKey: room.key, type: ch.type });
      }

      if (ch.roomKey !== room.key) {
        pushIssue({
          code: 'CHALLENGE_ROOM_MISMATCH',
          severity: 'ERROR',
          message: `Challenge "${ch.key}" declares roomKey "${ch.roomKey}" inside room "${room.key}".`,
          roomKey: room.key,
          challengeKey: ch.key,
        });
      }

      if (!VALID_CHALLENGE_TYPES.has(ch.type)) {
        pushIssue({
          code: 'UNSUPPORTED_CHALLENGE_TYPE',
          severity: 'ERROR',
          message: `Unsupported challenge type "${String(ch.type)}" on "${ch.key}".`,
          roomKey: room.key,
          challengeKey: ch.key,
        });
      }

      if (ch.linkedObjectKey !== undefined && !objMap.has(ch.linkedObjectKey)) {
        pushIssue({
          code: 'INVALID_LINKED_OBJECT',
          severity: 'ERROR',
          message: `Challenge "${ch.key}" references missing object "${ch.linkedObjectKey}" in room "${room.key}".`,
          roomKey: room.key,
          objectKey: ch.linkedObjectKey,
          challengeKey: ch.key,
        });
      }
    }
  }

  // Start / End Room existence
  if (!roomMap.has(template.startRoomKey)) {
    pushIssue({
      code: 'MISSING_START_ROOM',
      severity: 'ERROR',
      message: `Start room "${template.startRoomKey}" does not exist.`,
      roomKey: template.startRoomKey,
    });
  }
  if (!roomMap.has(template.endRoomKey)) {
    pushIssue({
      code: 'MISSING_END_ROOM',
      severity: 'ERROR',
      message: `End room "${template.endRoomKey}" does not exist.`,
      roomKey: template.endRoomKey,
    });
  }

  // B. Connections: structure, linear order, branching, cycles & D. Progression
  const adjacency = new Map<string, string[]>();
  const outgoingCount = new Map<string, number>();
  const incomingCount = new Map<string, number>();

  for (const conn of template.connections) {
    const fromRoom = roomMap.get(conn.fromRoomKey);
    const toRoom = roomMap.get(conn.toRoomKey);

    if (!fromRoom) {
      pushIssue({
        code: 'INVALID_CONNECTION_SOURCE',
        severity: 'ERROR',
        message: `Connection references missing source room "${conn.fromRoomKey}".`,
        roomKey: conn.fromRoomKey,
      });
      continue;
    }
    if (!toRoom) {
      pushIssue({
        code: 'INVALID_CONNECTION_TARGET',
        severity: 'ERROR',
        message: `Connection references missing target room "${conn.toRoomKey}".`,
        roomKey: conn.toRoomKey,
      });
      continue;
    }

    const fromObjects = objectMapByRoom.get(fromRoom.key);
    const viaObject = fromObjects?.get(conn.viaObjectKey);
    if (!viaObject) {
      pushIssue({
        code: 'INVALID_CONNECTION_OBJECT',
        severity: 'ERROR',
        message: `Connection via object "${conn.viaObjectKey}" not found in room "${fromRoom.key}".`,
        roomKey: fromRoom.key,
        objectKey: conn.viaObjectKey,
      });
    } else if (isPlainRecord(viaObject.config) && isPlainRecord(viaObject.config.unlock_requires)) {
      const req = viaObject.config.unlock_requires;
      if (req.required_item_object_id !== undefined || req.required_challenge_id !== undefined) {
        pushIssue({
          code: 'UNVERIFIABLE_RUNTIME_ID_DEPENDENCY',
          severity: 'UNVERIFIABLE',
          message: `Object "${viaObject.key}" uses runtime database ID in unlock_requires, which cannot be statically verified in a template.`,
          roomKey: fromRoom.key,
          objectKey: viaObject.key,
        });
      }
    }

    if (fromRoom.key === toRoom.key) {
      pushIssue({
        code: 'CONNECTION_SELF_LOOP',
        severity: 'ERROR',
        message: `Room "${fromRoom.key}" cannot connect to itself.`,
        roomKey: fromRoom.key,
      });
      continue;
    }

    if (toRoom.sortOrder < fromRoom.sortOrder) {
      pushIssue({
        code: 'BACKWARD_CONNECTION',
        severity: 'ERROR',
        message: `Backward connection from "${fromRoom.key}" (sortOrder ${fromRoom.sortOrder}) to "${toRoom.key}" (sortOrder ${toRoom.sortOrder}).`,
        roomKey: fromRoom.key,
      });
      continue;
    }

    const out = (outgoingCount.get(fromRoom.key) ?? 0) + 1;
    const inc = (incomingCount.get(toRoom.key) ?? 0) + 1;
    outgoingCount.set(fromRoom.key, out);
    incomingCount.set(toRoom.key, inc);
    if (out > 1 || inc > 1) {
      pushIssue({
        code: 'UNSUPPORTED_BRANCHING',
        severity: 'ERROR',
        message: `Branching/merging connection at "${out > 1 ? fromRoom.key : toRoom.key}" is not supported in linear MVP progression.`,
        roomKey: out > 1 ? fromRoom.key : toRoom.key,
      });
    }

    const list = adjacency.get(fromRoom.key) ?? [];
    list.push(toRoom.key);
    adjacency.set(fromRoom.key, list);

    // D. Progression checks
    if (conn.conditionType === 'previous_room_cleared' && toRoom.sortOrder <= fromRoom.sortOrder) {
      pushIssue({
        code: 'INVALID_PROGRESSION_ORDER',
        severity: 'ERROR',
        message: `previous_room_cleared requires "${toRoom.key}" to have a higher sortOrder than "${fromRoom.key}".`,
        roomKey: toRoom.key,
      });
    }

    if (conn.conditionType === 'item_key') {
      const requiredKey = conn.requiredKey?.trim();
      if (!requiredKey) {
        pushIssue({
          code: 'MISSING_REQUIRED_KEY_NAME',
          severity: 'ERROR',
          message: `Connection from "${fromRoom.key}" to "${toRoom.key}" with conditionType "item_key" must specify requiredKey.`,
          roomKey: fromRoom.key,
        });
      } else {
        const keySources: MapTemplateRoom[] = [];
        for (const r of template.rooms) {
          for (const o of r.objects) {
            if (isCollectibleObject(o) && getObjectItemKey(o) === requiredKey) {
              keySources.push(r);
            }
          }
        }
        if (keySources.length === 0) {
          pushIssue({
            code: 'MISSING_KEY_SOURCE',
            severity: 'ERROR',
            message: `No collectible object with item_key "${requiredKey}" exists for connection "${fromRoom.key}" -> "${toRoom.key}".`,
            roomKey: fromRoom.key,
          });
        } else if (!keySources.some((src) => src.sortOrder <= fromRoom.sortOrder)) {
          pushIssue({
            code: 'KEY_IN_LATER_ROOM',
            severity: 'ERROR',
            message: `Required item_key "${requiredKey}" is only placed in a later room after "${fromRoom.key}".`,
            roomKey: fromRoom.key,
          });
        }
      }
    }
  }

  // D. Check rooms with `requires_previous_room`
  const orderedRooms = [...template.rooms].sort((a, b) => a.sortOrder - b.sortOrder);
  if (orderedRooms[0]?.layout.requires_previous_room === true) {
    pushIssue({
      code: 'FIRST_ROOM_REQUIRES_PREVIOUS',
      severity: 'ERROR',
      message: `First room "${orderedRooms[0].key}" cannot set requires_previous_room=true.`,
      roomKey: orderedRooms[0].key,
    });
  }

  // C. Reachability via BFS from startRoomKey
  const reachable = new Set<string>();
  if (roomMap.has(template.startRoomKey)) {
    const queue: string[] = [template.startRoomKey];
    reachable.add(template.startRoomKey);
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const next of adjacency.get(current) ?? []) {
        if (!reachable.has(next)) {
          reachable.add(next);
          queue.push(next);
        }
      }
    }

    for (const room of template.rooms) {
      if (!reachable.has(room.key)) {
        pushIssue({
          code: 'UNREACHABLE_ROOM',
          severity: 'ERROR',
          message: `Room "${room.key}" is not reachable from startRoomKey "${template.startRoomKey}".`,
          roomKey: room.key,
        });
      }
    }
  }

  // G. Challenge ordering validation
  const seenOrder = new Set<string>();
  for (const chKey of template.orderedChallengeKeys) {
    if (seenOrder.has(chKey)) {
      pushIssue({
        code: 'DUPLICATE_CHALLENGE_ORDER',
        severity: 'ERROR',
        message: `Challenge "${chKey}" appears more than once in orderedChallengeKeys.`,
        challengeKey: chKey,
      });
    } else {
      seenOrder.add(chKey);
    }

    if (!challengeMap.has(chKey)) {
      pushIssue({
        code: 'MISSING_ORDERED_CHALLENGE',
        severity: 'ERROR',
        message: `orderedChallengeKeys references unknown challenge "${chKey}".`,
        challengeKey: chKey,
      });
    }
  }

  for (const chKey of challengeMap.keys()) {
    if (!seenOrder.has(chKey)) {
      pushIssue({
        code: 'UNORDERED_CHALLENGE_SLOT',
        severity: 'WARNING',
        message: `Challenge slot "${chKey}" is not listed in orderedChallengeKeys.`,
        challengeKey: chKey,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    unverifiable,
    summary: {
      roomCount: template.rooms.length,
      connectionCount: template.connections.length,
      objectCount: totalObjects,
      challengeCount: totalChallenges,
      errorCount: errors.length,
      warningCount: warnings.length,
      unverifiableCount: unverifiable.length,
    },
  };
}

export function validateMapCatalog(
  templates: readonly MapTemplate[],
): Record<string, MapValidationResult> {
  const results: Record<string, MapValidationResult> = {};
  const seenIds: string[] = [];
  for (const tpl of templates) {
    results[tpl.id] = validateMapTemplate(tpl, seenIds);
    seenIds.push(tpl.id);
  }
  return results;
}
