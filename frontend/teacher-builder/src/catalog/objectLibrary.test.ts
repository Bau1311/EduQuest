import { describe, expect, it } from 'vitest';
import type { GameObjectType } from '../types/api';
import {
  clonePresetConfig,
  filterObjectPresets,
  getObjectPresetById,
  OBJECT_LIBRARY_PRESETS,
} from './objectLibrary';

const VALID_TYPES: readonly GameObjectType[] = [
  'door',
  'chest',
  'key',
  'note',
  'book',
  'switch',
  'npc',
  'terminal',
  'prop',
];

describe('Phase 3: Object Library Presets', () => {
  it('ensures every preset has a unique stable ID and valid GameObjectType', () => {
    const ids = OBJECT_LIBRARY_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const preset of OBJECT_LIBRARY_PRESETS) {
      expect(VALID_TYPES).toContain(preset.type);
      expect(preset.name.trim().length).toBeGreaterThan(0);
      expect(preset.description.trim().length).toBeGreaterThan(0);
    }
    // All 9 GameObjectTypes have at least one preset
    for (const type of VALID_TYPES) {
      expect(OBJECT_LIBRARY_PRESETS.some((p) => p.type === type)).toBe(true);
    }
  });

  it('never includes secret_config or challenge answer keys in preset configs', () => {
    for (const preset of OBJECT_LIBRARY_PRESETS) {
      const serialized = JSON.stringify(preset.defaultConfig ?? {});
      expect(serialized).not.toContain('secret_config');
      expect(serialized).not.toContain('correct_answer');
      expect(serialized).not.toContain('correct_sequence');
    }
  });

  it('clones preset config safely without mutating the source preset', () => {
    const note = getObjectPresetById('note-standard')!;
    const copy = clonePresetConfig(note.defaultConfig) as Record<string, unknown>;
    copy.text = 'Modified text';
    expect((note.defaultConfig as Record<string, unknown>).text).toBe('Nhập nội dung ghi chú tại đây.');
  });

  it('filters presets by search query, type, and category with empty state support', () => {
    expect(filterObjectPresets(OBJECT_LIBRARY_PRESETS, 'kho báu').map((p) => p.id)).toEqual(['chest-treasure']);
    expect(filterObjectPresets(OBJECT_LIBRARY_PRESETS, '', 'key')).toHaveLength(2);
    expect(filterObjectPresets(OBJECT_LIBRARY_PRESETS, '', '', 'decor')).toHaveLength(2);
    expect(filterObjectPresets(OBJECT_LIBRARY_PRESETS, 'không tồn tại xyz')).toEqual([]);
  });
});
