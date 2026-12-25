import { describe, expect, it } from 'vitest';
import type { ChallengeType, GameObjectType } from '../types/api';
import { validateMapCatalog, validateMapTemplate } from '../utils/mapConnectivityValidator';
import { cloneMapTemplate, getMapTemplateById, MAP_TEMPLATES } from './mapTemplates';
import { getObjectPresetById } from './objectLibrary';

const EXPECTED_IDS = [
  'school-secret-library',
  'forest-ancient-cave',
  'mystery-secret-house',
  'history-ancient-temple',
  'science-space-station',
] as const;

const EXPECTED_ROOM_COUNTS: Record<(typeof EXPECTED_IDS)[number], number> = {
  'school-secret-library': 2,
  'forest-ancient-cave': 2,
  'mystery-secret-house': 3,
  'history-ancient-temple': 2,
  'science-space-station': 3,
};

const EXPECTED_CHALLENGE_COUNTS: Record<(typeof EXPECTED_IDS)[number], number> = {
  'school-secret-library': 3,
  'forest-ancient-cave': 3,
  'mystery-secret-house': 4,
  'history-ancient-temple': 3,
  'science-space-station': 4,
};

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

describe('mapTemplates catalog (Phase 5.2)', () => {
  it('contains exactly 5 unique templates covering all 5 themes with Vietnamese metadata', () => {
    expect(MAP_TEMPLATES).toHaveLength(5);
    const ids = MAP_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(5);
    for (const expectedId of EXPECTED_IDS) {
      expect(getMapTemplateById(expectedId)).toBeDefined();
    }

    const themes = new Set(MAP_TEMPLATES.map((t) => t.theme));
    expect(themes).toEqual(new Set(['school', 'adventure', 'mystery', 'history', 'science']));

    for (const tpl of MAP_TEMPLATES) {
      expect(tpl.name.trim().length).toBeGreaterThan(0);
      expect(tpl.description.trim().length).toBeGreaterThan(0);
      expect(tpl.version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it('has expected room counts, valid layouts, and deterministic sortOrder', () => {
    for (const tpl of MAP_TEMPLATES) {
      const id = tpl.id as (typeof EXPECTED_IDS)[number];
      expect(tpl.rooms).toHaveLength(EXPECTED_ROOM_COUNTS[id]);

      const orders = tpl.rooms.map((r) => r.sortOrder);
      expect(new Set(orders).size).toBe(tpl.rooms.length);
      expect(orders).toEqual([...orders].sort((a, b) => a - b));
    }
  });

  it('uses only supported GameObject types, valid Object Library presets, and no unsupported fields', () => {
    for (const tpl of MAP_TEMPLATES) {
      for (const room of tpl.rooms) {
        expect('background' in room.layout).toBe(false);
        for (const obj of room.objects) {
          expect(VALID_OBJECT_TYPES.has(obj.type)).toBe(true);
          if (obj.presetId) {
            const preset = getObjectPresetById(obj.presetId);
            expect(preset).toBeDefined();
            expect(preset?.type).toBe(obj.type);
          }
        }
      }
    }
  });

  it('has expected challenge slot counts and never exposes secret answers in publicConfig', () => {
    for (const tpl of MAP_TEMPLATES) {
      const id = tpl.id as (typeof EXPECTED_IDS)[number];
      const allChallenges = tpl.rooms.flatMap((r) => r.challenges);
      expect(allChallenges).toHaveLength(EXPECTED_CHALLENGE_COUNTS[id]);

      for (const ch of allChallenges) {
        expect(VALID_CHALLENGE_TYPES.has(ch.type)).toBe(true);
        expect('secret_config' in ch).toBe(false);
        expect('correct_answer' in ch.publicConfig).toBe(false);
        expect('correct_sequence' in ch.publicConfig).toBe(false);
        expect('required_item_key' in ch.publicConfig).toBe(false);
      }
    }
  });

  it('passes mapConnectivityValidator for every template with zero errors, warnings, or unverifiable issues', () => {
    const catalogResults = validateMapCatalog(MAP_TEMPLATES);
    for (const tpl of MAP_TEMPLATES) {
      const single = validateMapTemplate(tpl);
      expect(single.valid).toBe(true);
      expect(single.errors).toEqual([]);
      expect(single.warnings).toEqual([]);
      expect(single.unverifiable).toEqual([]);

      const catalogEntry = catalogResults[tpl.id]!;
      expect(catalogEntry.valid).toBe(true);
      expect(catalogEntry.errors).toEqual([]);
    }
  });

  it('clones templates with complete isolation of nested objects, arrays, and publicConfig', () => {
    const original = getMapTemplateById('mystery-secret-house')!;
    const cloned = cloneMapTemplate(original);

    expect(cloned).toEqual(original);
    expect(cloned).not.toBe(original);

    const doorConfig = cloned.rooms[1]!.objects.find((o) => o.key === 'study-door')!.config as Record<string, unknown>;
    doorConfig.consumes_item = false;
    (doorConfig.unlock_requires as Record<string, unknown>).required_item_key = 'tampered';
    (cloned.rooms[0]!.challenges[0]!.publicConfig as Record<string, unknown>).prompt = 'Modified';
    (cloned.rooms as unknown[]).push({ key: 'extra' });

    const origDoorConfig = original.rooms[1]!.objects.find((o) => o.key === 'study-door')!.config as Record<string, unknown>;
    expect(origDoorConfig.consumes_item).toBe(true);
    expect((origDoorConfig.unlock_requires as Record<string, unknown>).required_item_key).toBe('chamber_key');
    expect(original.rooms[0]!.challenges[0]!.publicConfig.prompt).not.toBe('Modified');
    expect(original.rooms).toHaveLength(3);
  });
});
