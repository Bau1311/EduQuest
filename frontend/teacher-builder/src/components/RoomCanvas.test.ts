// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import type { PositionedObject } from '../utils/objectPresentation';
import RoomCanvas from './RoomCanvas.vue';

const object = (id: number, x: number, y: number): PositionedObject =>
  ({ id, name: `Object ${id}`, type: 'key', x, y });

it('keeps boundary markers finite and reports coordinates it cannot plot', () => {
  const wrapper = mount(RoomCanvas, {
    props: {
      objects: [object(1, -1e308, 1e308), object(2, 1e308, -1e308), object(3, NaN, 1)],
      selectedId: 1,
    },
  });
  const markers = wrapper.findAll('.object-marker');
  expect(markers).toHaveLength(2);
  expect(markers[0]!.attributes('style')).toContain('left: 0%');
  expect(markers[1]!.attributes('style')).toContain('left: 100%');
  expect(markers[0]!.attributes('aria-pressed')).toBe('true');
  expect(wrapper.text()).toContain('1 vật thể chưa có tọa độ hợp lệ.');
});

it('limits markers for a large collection while retaining the controls for every grouped object', async () => {
  const objects = Array.from({ length: 620 }, (_, index) => object(index + 1, index, 0));
  const wrapper = mount(RoomCanvas, { props: { objects, selectedId: 620 } });
  expect(wrapper.findAll('.object-marker').length).toBeLessThan(50);
  expect(wrapper.get('.plot-selection').text()).toContain('Object 620');
  expect(wrapper.get('.position-group').text()).toContain('vật thể gần nhau');
  const selected = wrapper.get('.position-option[aria-pressed="true"]');
  await selected.trigger('click');
  expect(wrapper.emitted('select')).toEqual([[620]]);
  expect(wrapper.text()).toContain('620 vật thể đã hiển thị');
});
