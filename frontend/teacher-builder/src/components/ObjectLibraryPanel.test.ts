// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ObjectLibraryPanel from './ObjectLibraryPanel.vue';

describe('Phase 3: ObjectLibraryPanel', () => {
  it('filters presets by search query, category, and type and shows empty state', async () => {
    const wrapper = mount(ObjectLibraryPanel);
    expect(wrapper.findAll('.preset-card').length).toBeGreaterThanOrEqual(18);

    // Search by name
    await wrapper.get('input[aria-label="Tìm kiếm vật thể mẫu"]').setValue('kho báu');
    expect(wrapper.findAll('.preset-card')).toHaveLength(1);
    expect(wrapper.text()).toContain('Rương kho báu');

    // Empty state + clear filters
    await wrapper.get('input[aria-label="Tìm kiếm vật thể mẫu"]').setValue('không có kết quả nào');
    expect(wrapper.findAll('.preset-card')).toHaveLength(0);
    expect(wrapper.text()).toContain('Không tìm thấy vật thể mẫu phù hợp.');
    await wrapper.findAll('button').find((b) => b.text() === 'Xóa bộ lọc')!.trigger('click');
    expect(wrapper.findAll('.preset-card').length).toBeGreaterThanOrEqual(18);

    // Filter by category and type
    await wrapper.get('select[aria-label="Lọc theo nhóm vật thể"]').setValue('decor');
    expect(wrapper.findAll('.preset-card')).toHaveLength(4);
    await wrapper.get('select[aria-label="Lọc theo nhóm vật thể"]').setValue('');
    await wrapper.get('select[aria-label="Lọc theo loại vật thể mẫu"]').setValue('key');
    expect(wrapper.findAll('.preset-card')).toHaveLength(4);
  });

  it('emits addPreset on quick-add click and dragStartPreset on dragstart', async () => {
    const wrapper = mount(ObjectLibraryPanel);
    await wrapper.get('button[aria-label="Thêm nhanh Cửa khóa"]').trigger('click');
    const added = wrapper.emitted('addPreset');
    expect(added).toHaveLength(1);
    expect((added![0]![0] as { id: string }).id).toBe('door-locked');

    const card = wrapper.findAll('.preset-card').find((c) => c.text().includes('Cửa khóa'))!;
    await card.trigger('dragstart');
    expect(wrapper.emitted('dragStartPreset')).toHaveLength(1);
  });
});
