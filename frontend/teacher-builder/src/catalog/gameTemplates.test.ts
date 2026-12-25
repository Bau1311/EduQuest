import { describe, expect, it } from 'vitest';
import type { ChallengeType, GameObjectType } from '../types/api';
import {
  cloneTemplate,
  countTemplateStats,
  filterGameTemplates,
  GAME_TEMPLATES,
  getGameTemplateById,
} from './gameTemplates';

const VALID_OBJECT_TYPES: readonly GameObjectType[] = [
  'door', 'chest', 'key', 'note', 'book', 'switch', 'npc', 'terminal', 'prop',
];

const VALID_CHALLENGE_TYPES: readonly ChallengeType[] = [
  'multiple_choice', 'text_answer', 'code_cipher', 'sequence_order', 'item_interaction',
];

describe('Phase 4: Game Templates Catalog', () => {
  it('ensures unique template IDs and valid room/object/challenge structure', () => {
    expect(GAME_TEMPLATES.length).toBeGreaterThanOrEqual(5);
    const ids = GAME_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const template of GAME_TEMPLATES) {
      expect(template.rooms.length).toBeGreaterThanOrEqual(2);
      const stats = countTemplateStats(template);
      expect(stats.objects).toBeGreaterThan(0);
      expect(stats.challenges).toBeGreaterThan(0);

      for (const room of template.rooms) {
        for (const obj of room.objects) {
          expect(VALID_OBJECT_TYPES).toContain(obj.type);
          expect(Number.isInteger(obj.x)).toBe(true);
          expect(Number.isInteger(obj.y)).toBe(true);
        }
        for (const ch of room.challenges) {
          expect(VALID_CHALLENGE_TYPES).toContain(ch.type);
        }
      }
    }
  });

  it('never contains secret_config or correct answers in template definitions', () => {
    const serialized = JSON.stringify(GAME_TEMPLATES);
    expect(serialized).not.toContain('secret_config');
    expect(serialized).not.toContain('correct_answer');
    expect(serialized).not.toContain('correct_sequence');
  });

  it('clones template independently without mutating original', () => {
    const original = getGameTemplateById('escape-mystery')!;
    const copy = cloneTemplate(original);
    (copy.rooms[0]!.objects[0] as { name: string }).name = 'Modified Name';
    expect(original.rooms[0]!.objects[0]!.name).toBe('Mảnh giấy gợi ý');
  });

  it('filters templates by query, topic, and difficulty with empty state', () => {
    expect(filterGameTemplates(GAME_TEMPLATES, 'mật mã').map((t) => t.id)).toEqual(['cipher-challenge']);
    expect(filterGameTemplates(GAME_TEMPLATES, '', 'Tin học & Logic')).toHaveLength(1);
    expect(filterGameTemplates(GAME_TEMPLATES, '', '', '', 'hard')).toHaveLength(1);
    expect(filterGameTemplates(GAME_TEMPLATES, 'không tồn tại xyz')).toEqual([]);
  });
});
