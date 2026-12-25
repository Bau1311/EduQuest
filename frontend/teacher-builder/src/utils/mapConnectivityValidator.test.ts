import { describe, expect, it } from 'vitest';
import type { ChallengeType, GameObjectType } from '../types/api';
import type { MapTemplate } from '../types/mapTemplate';
import { deepClone } from './deepClone';
import { validateMapCatalog, validateMapTemplate } from './mapConnectivityValidator';

function makeValidTemplate(): MapTemplate {
  return {
    id: 'school-lab-v1',
    name: 'Phòng thí nghiệm trường học',
    description: 'Bản đồ 2 phòng tuyến tính.',
    theme: 'school',
    difficulty: 'easy',
    estimatedMinutes: 15,
    version: '1.0.0',
    startRoomKey: 'room-1',
    endRoomKey: 'room-2',
    orderedChallengeKeys: ['ch-1', 'ch-2'],
    rooms: [
      {
        key: 'room-1',
        name: 'Phòng 1',
        description: 'Phòng xuất phát',
        sortOrder: 1,
        layout: { width: 960, height: 540, spawn_x: 96, spawn_y: 270, requires_previous_room: false },
        objects: [
          {
            key: 'key-lab',
            presetId: 'key-standard',
            type: 'key',
            name: 'Chìa khóa phòng thí nghiệm',
            x: 240,
            y: 240,
            config: { collectible: true, item_key: 'lab_key' },
          },
          {
            key: 'door-1',
            presetId: 'door-locked',
            type: 'door',
            name: 'Cửa sang Phòng 2',
            x: 864,
            y: 270,
            config: { consumes_item: true, unlock_requires: { required_item_key: 'lab_key' } },
          },
        ],
        challenges: [
          {
            key: 'ch-1',
            roomKey: 'room-1',
            linkedObjectKey: 'door-1',
            type: 'item_interaction',
            defaultTitle: 'Mở cửa phòng 1',
            description: 'Dùng chìa khóa mở cửa',
            publicConfig: { prompt: 'Tìm chìa khóa để mở cửa.' },
            hint: 'Kiểm tra bàn thí nghiệm.',
            teacherNote: 'Chọn vật phẩm cần dùng.',
          },
        ],
      },
      {
        key: 'room-2',
        name: 'Phòng 2',
        description: 'Phòng đích',
        sortOrder: 2,
        layout: { width: 960, height: 540, spawn_x: 96, spawn_y: 270, requires_previous_room: true },
        objects: [
          {
            key: 'terminal-exit',
            presetId: 'terminal-quiz',
            type: 'terminal',
            name: 'Máy trạm thoát hiểm',
            x: 720,
            y: 270,
            config: { passable: false },
          },
        ],
        challenges: [
          {
            key: 'ch-2',
            roomKey: 'room-2',
            linkedObjectKey: 'terminal-exit',
            type: 'text_answer',
            defaultTitle: 'Giải mã cuối',
            description: 'Nhập mật mã thoát hiểm',
            publicConfig: { prompt: 'Nhập đáp án cuối cùng.' },
            hint: 'Xem lại dữ kiện ở phòng 1.',
            teacherNote: 'Cập nhật đáp án thật.',
          },
        ],
      },
    ],
    connections: [
      {
        fromRoomKey: 'room-1',
        toRoomKey: 'room-2',
        viaObjectKey: 'door-1',
        conditionType: 'item_key',
        requiredKey: 'lab_key',
      },
    ],
  };
}

describe('mapConnectivityValidator', () => {
  describe('STRUCTURE', () => {
    it('accepts a valid linear 2-room template', () => {
      const result = validateMapTemplate(makeValidTemplate());
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
      expect(result.unverifiable).toEqual([]);
      expect(result.summary.roomCount).toBe(2);
      expect(result.summary.challengeCount).toBe(2);
    });

    it('rejects duplicate template ids in catalog', () => {
      const t1 = makeValidTemplate();
      const t2 = makeValidTemplate();
      const results = validateMapCatalog([t1, t2]);
      expect(results[t1.id]!.valid).toBe(false);
      expect(results[t1.id]!.errors.some((e) => e.code === 'DUPLICATE_TEMPLATE_ID')).toBe(true);
    });

    it('rejects duplicate room keys, object keys, and challenge keys', () => {
      const tpl = makeValidTemplate();
      const dupRoom: MapTemplate = {
        ...tpl,
        rooms: [
          tpl.rooms[0]!,
          { ...tpl.rooms[1]!, key: 'room-1', sortOrder: 2 },
        ],
      };
      expect(validateMapTemplate(dupRoom).errors.some((e) => e.code === 'DUPLICATE_ROOM_KEY')).toBe(true);

      const dupObj: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            objects: [tpl.rooms[0]!.objects[0]!, { ...tpl.rooms[0]!.objects[1]!, key: 'key-lab' }],
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(dupObj).errors.some((e) => e.code === 'DUPLICATE_OBJECT_KEY')).toBe(true);

      const dupCh: MapTemplate = {
        ...tpl,
        rooms: [
          tpl.rooms[0]!,
          {
            ...tpl.rooms[1]!,
            challenges: [{ ...tpl.rooms[1]!.challenges[0]!, key: 'ch-1' }],
          },
        ],
      };
      expect(validateMapTemplate(dupCh).errors.some((e) => e.code === 'DUPLICATE_CHALLENGE_KEY')).toBe(true);
    });

    it('rejects missing startRoomKey, missing endRoomKey, invalid room refs, and invalid linkedObjectKey', () => {
      const tpl = makeValidTemplate();
      const missingStart: MapTemplate = { ...tpl, startRoomKey: 'nope' };
      expect(validateMapTemplate(missingStart).errors.some((e) => e.code === 'MISSING_START_ROOM')).toBe(true);

      const missingEnd: MapTemplate = { ...tpl, endRoomKey: 'nope' };
      expect(validateMapTemplate(missingEnd).errors.some((e) => e.code === 'MISSING_END_ROOM')).toBe(true);

      const badConn: MapTemplate = {
        ...tpl,
        connections: [{ ...tpl.connections[0]!, toRoomKey: 'ghost-room' }],
      };
      expect(validateMapTemplate(badConn).errors.some((e) => e.code === 'INVALID_CONNECTION_TARGET')).toBe(true);

      const badLinked: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            challenges: [{ ...tpl.rooms[0]!.challenges[0]!, linkedObjectKey: 'missing-obj' }],
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(badLinked).errors.some((e) => e.code === 'INVALID_LINKED_OBJECT')).toBe(true);
    });

    it('rejects unsupported GameObjectType and ChallengeType', () => {
      const tpl = makeValidTemplate();
      const badObjType: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            objects: [{ ...tpl.rooms[0]!.objects[0]!, type: 'portal' as GameObjectType }],
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(badObjType).errors.some((e) => e.code === 'UNSUPPORTED_OBJECT_TYPE')).toBe(true);

      const badChType: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            challenges: [{ ...tpl.rooms[0]!.challenges[0]!, type: 'drag_drop' as ChallengeType }],
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(badChType).errors.some((e) => e.code === 'UNSUPPORTED_CHALLENGE_TYPE')).toBe(true);
    });
  });

  describe('CONNECTIVITY', () => {
    it('detects isolated room and unreachable end room', () => {
      const tpl = makeValidTemplate();
      const isolated: MapTemplate = {
        ...tpl,
        connections: [],
      };
      const res = validateMapTemplate(isolated);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.code === 'UNREACHABLE_ROOM' && e.roomKey === 'room-2')).toBe(true);
    });

    it('rejects backward connections, self-loop cycles, and branching', () => {
      const tpl = makeValidTemplate();
      const backward: MapTemplate = {
        ...tpl,
        connections: [
          {
            fromRoomKey: 'room-2',
            toRoomKey: 'room-1',
            viaObjectKey: 'terminal-exit',
            conditionType: 'open',
          },
        ],
      };
      expect(validateMapTemplate(backward).errors.some((e) => e.code === 'BACKWARD_CONNECTION')).toBe(true);

      const cycle: MapTemplate = {
        ...tpl,
        connections: [
          ...tpl.connections,
          {
            fromRoomKey: 'room-2',
            toRoomKey: 'room-2',
            viaObjectKey: 'terminal-exit',
            conditionType: 'open',
          },
        ],
      };
      expect(validateMapTemplate(cycle).errors.some((e) => e.code === 'CONNECTION_SELF_LOOP')).toBe(true);

      const branching: MapTemplate = {
        ...tpl,
        rooms: [
          ...tpl.rooms,
          {
            key: 'room-3',
            name: 'Phòng 3',
            description: 'Nhánh phụ',
            sortOrder: 3,
            layout: { width: 960, height: 540, spawn_x: 96, spawn_y: 270 },
            objects: [],
            challenges: [],
          },
        ],
        connections: [
          ...tpl.connections,
          {
            fromRoomKey: 'room-1',
            toRoomKey: 'room-3',
            viaObjectKey: 'door-1',
            conditionType: 'open',
          },
        ],
      };
      expect(validateMapTemplate(branching).errors.some((e) => e.code === 'UNSUPPORTED_BRANCHING')).toBe(true);
    });
  });

  describe('PROGRESSION', () => {
    it('accepts valid previous_room_cleared progression and rejects first room requiring previous', () => {
      const tpl = makeValidTemplate();
      const prevCleared: MapTemplate = {
        ...tpl,
        connections: [
          {
            fromRoomKey: 'room-1',
            toRoomKey: 'room-2',
            viaObjectKey: 'door-1',
            conditionType: 'previous_room_cleared',
          },
        ],
      };
      expect(validateMapTemplate(prevCleared).valid).toBe(true);

      const firstRequiresPrev: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            layout: { ...tpl.rooms[0]!.layout, requires_previous_room: true },
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(firstRequiresPrev).errors.some((e) => e.code === 'FIRST_ROOM_REQUIRES_PREVIOUS')).toBe(true);
    });

    it('detects missing required key source and key placed in a later inaccessible room', () => {
      const tpl = makeValidTemplate();
      const missingKey: MapTemplate = {
        ...tpl,
        connections: [
          {
            fromRoomKey: 'room-1',
            toRoomKey: 'room-2',
            viaObjectKey: 'door-1',
            conditionType: 'item_key',
            requiredKey: 'nonexistent_key',
          },
        ],
      };
      expect(validateMapTemplate(missingKey).errors.some((e) => e.code === 'MISSING_KEY_SOURCE')).toBe(true);

      const laterKey: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            objects: [tpl.rooms[0]!.objects[1]!],
          },
          {
            ...tpl.rooms[1]!,
            objects: [
              ...tpl.rooms[1]!.objects,
              {
                key: 'key-late',
                type: 'key',
                name: 'Chìa khóa đặt nhầm phòng',
                x: 200,
                y: 200,
                config: { collectible: true, item_key: 'lab_key' },
              },
            ],
          },
        ],
      };
      expect(validateMapTemplate(laterKey).errors.some((e) => e.code === 'KEY_IN_LATER_ROOM')).toBe(true);
    });

    it('marks runtime DB ID unlock_requires dependencies as UNVERIFIABLE', () => {
      const tpl = makeValidTemplate();
      const withRuntimeId: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            objects: [
              tpl.rooms[0]!.objects[0]!,
              {
                ...tpl.rooms[0]!.objects[1]!,
                config: { unlock_requires: { required_item_object_id: 99 } },
              },
            ],
          },
          tpl.rooms[1]!,
        ],
      };
      const res = validateMapTemplate(withRuntimeId);
      expect(res.unverifiable.some((u) => u.code === 'UNVERIFIABLE_RUNTIME_ID_DEPENDENCY')).toBe(true);
    });
  });

  describe('GEOMETRY & SPAWN COLLISION', () => {
    it('rejects invalid room dimensions, spawn outside bounds, and object outside bounds', () => {
      const tpl = makeValidTemplate();
      const badDim: MapTemplate = {
        ...tpl,
        rooms: [
          { ...tpl.rooms[0]!, layout: { width: 200, height: 200, spawn_x: 50, spawn_y: 50 } },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(badDim).errors.some((e) => e.code === 'INVALID_ROOM_DIMENSIONS')).toBe(true);

      const badSpawn: MapTemplate = {
        ...tpl,
        rooms: [
          { ...tpl.rooms[0]!, layout: { width: 960, height: 540, spawn_x: 5, spawn_y: 5 } },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(badSpawn).errors.some((e) => e.code === 'SPAWN_OUT_OF_BOUNDS')).toBe(true);

      const badObjPos: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            objects: [
              { ...tpl.rooms[0]!.objects[0]!, x: 1200, y: 200 },
              tpl.rooms[0]!.objects[1]!,
            ],
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(badObjPos).errors.some((e) => e.code === 'OBJECT_OUT_OF_BOUNDS')).toBe(true);
    });

    it('detects spawn overlap with solid objects while allowing passable objects', () => {
      const tpl = makeValidTemplate();
      const solidOverlap: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            objects: [
              tpl.rooms[0]!.objects[0]!,
              { ...tpl.rooms[0]!.objects[1]!, x: 96, y: 270 }, // door is solid by default
            ],
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(solidOverlap).errors.some((e) => e.code === 'SPAWN_OVERLAPS_SOLID_OBJECT')).toBe(true);

      const passableOverlap: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            objects: [
              { ...tpl.rooms[0]!.objects[0]!, x: 96, y: 270 }, // key is passable by default
              tpl.rooms[0]!.objects[1]!,
              { key: 'decor-1', type: 'prop', name: 'Thảm', x: 96, y: 270, config: { solid: false } },
            ],
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(passableOverlap).valid).toBe(true);
    });
  });

  describe('CHALLENGES', () => {
    it('rejects missing challenge keys, duplicate challenge ordering, and roomKey mismatch', () => {
      const tpl = makeValidTemplate();
      const badOrder: MapTemplate = {
        ...tpl,
        orderedChallengeKeys: ['ch-1', 'ch-1', 'ch-unknown'],
      };
      const res = validateMapTemplate(badOrder);
      expect(res.errors.some((e) => e.code === 'DUPLICATE_CHALLENGE_ORDER')).toBe(true);
      expect(res.errors.some((e) => e.code === 'MISSING_ORDERED_CHALLENGE')).toBe(true);

      const mismatch: MapTemplate = {
        ...tpl,
        rooms: [
          {
            ...tpl.rooms[0]!,
            challenges: [{ ...tpl.rooms[0]!.challenges[0]!, roomKey: 'room-2' }],
          },
          tpl.rooms[1]!,
        ],
      };
      expect(validateMapTemplate(mismatch).errors.some((e) => e.code === 'CHALLENGE_ROOM_MISMATCH')).toBe(true);
    });
  });

  describe('CLONING', () => {
    it('deepClone isolates nested config objects and arrays from original template', () => {
      const original = makeValidTemplate();
      const cloned = deepClone(original);

      expect(cloned).toEqual(original);
      expect(cloned).not.toBe(original);
      expect(cloned.rooms).not.toBe(original.rooms);
      expect(cloned.rooms[0]!.objects[1]!.config).not.toBe(original.rooms[0]!.objects[1]!.config);

      // Mutate cloned nested config and arrays
      const doorConfig = cloned.rooms[0]!.objects[1]!.config as Record<string, unknown>;
      doorConfig.consumes_item = false;
      (doorConfig.unlock_requires as Record<string, unknown>).required_item_key = 'hacked';
      (cloned.orderedChallengeKeys as string[]).push('extra');

      // Original remains untouched
      const origConfig = original.rooms[0]!.objects[1]!.config as Record<string, unknown>;
      expect(origConfig.consumes_item).toBe(true);
      expect((origConfig.unlock_requires as Record<string, unknown>).required_item_key).toBe('lab_key');
      expect(original.orderedChallengeKeys).toEqual(['ch-1', 'ch-2']);
    });
  });
});
