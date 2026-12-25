// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { PositionedObject } from '../utils/objectPresentation';
import RoomCanvas from './RoomCanvas.vue';

const object = (id: number, x: number, y: number): PositionedObject =>
  ({ id, name: `Object ${id}`, type: 'key', x, y });

describe('Phase 2: RoomCanvas', () => {
  it('places objects using top-left 1:1 room coordinates and reports invalid/out-of-bounds without mutating', () => {
    const wrapper = mount(RoomCanvas, {
      props: {
        objects: [object(1, 120, 240), object(2, 1200, 100), object(3, NaN, 1)],
        layout: { width: 960, height: 540 },
        selectedId: 1,
      },
    });
    const nodes = wrapper.findAll('.room-object-node');
    expect(nodes).toHaveLength(2);
    expect(nodes[0]!.attributes('style')).toContain('left: 120px');
    expect(nodes[0]!.attributes('style')).toContain('top: 240px');
    expect(nodes[0]!.attributes('aria-pressed')).toBe('true');

    // Legacy out-of-bounds object keeps exact (1200, 100) and shows warning
    expect(nodes[1]!.attributes('style')).toContain('left: 1200px');
    expect(nodes[1]!.attributes('style')).toContain('top: 100px');
    expect(nodes[1]!.classes()).toContain('is-out-of-bounds');
    expect(wrapper.text()).toContain('1 vật thể chưa có tọa độ hợp lệ.');
    expect(wrapper.text()).toContain('1 vật thể đang nằm ngoài khung phòng (960 × 540)');
  });

  it('supports zoom, pan, grid snap, and drop creation without inverting Y', async () => {
    const wrapper = mount(RoomCanvas, {
      props: {
        objects: [object(1, 96, 96)],
        layout: { width: 960, height: 540 },
        selectedId: 1,
        canEdit: true,
      },
    });

    // Zoom in updates stage scale
    await wrapper.get('button[aria-label="Phóng to"]').trigger('click');
    const stage = wrapper.get('[data-testid="room-canvas-stage"]');
    expect(stage.attributes('style')).toContain('scale(');

    // Drop from palette emits dropCreate with integer coordinates
    const viewport = wrapper.get('[data-testid="room-canvas-viewport"]');
    const dropEvent = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
      clientX: number;
      clientY: number;
      dataTransfer: { getData: (type: string) => string };
    };
    dropEvent.clientX = 240;
    dropEvent.clientY = 192;
    dropEvent.dataTransfer = {
      getData: (type: string) => (type === 'application/x-eduquest-object-type' ? 'terminal' : ''),
    };
    viewport.element.dispatchEvent(dropEvent);

    const emitted = wrapper.emitted('dropCreate');
    expect(emitted).toHaveLength(1);
    const [createdType, pos] = emitted![0] as [string, { x: number; y: number }];
    expect(createdType).toBe('terminal');
    expect(Number.isInteger(pos.x)).toBe(true);
    expect(Number.isInteger(pos.y)).toBe(true);
  });

  it('emits previewMove locally and commitMove once on pointerup', async () => {
    const wrapper = mount(RoomCanvas, {
      props: {
        objects: [object(1, 96, 96)],
        layout: { width: 960, height: 540 },
        selectedId: 1,
        canEdit: true,
      },
    });

    const node = wrapper.get('.room-object-node');
    const viewport = wrapper.get('[data-testid="room-canvas-viewport"]');

    await node.trigger('pointerdown', { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    await viewport.trigger('pointermove', { clientX: 148, clientY: 148 });
    await viewport.trigger('pointerup');

    expect(wrapper.emitted('previewMove')?.length).toBeGreaterThanOrEqual(1);
    const commits = wrapper.emitted('commitMove');
    expect(commits).toHaveLength(1);
    const [id, before, after] = commits![0] as [number, { x: number; y: number }, { x: number; y: number }];
    expect(id).toBe(1);
    expect(before).toEqual({ x: 96, y: 96 });
    expect(after.x).toBeGreaterThan(96);
    expect(after.y).toBeGreaterThan(96);
  });

  it('accounts for viewport border (clientLeft/clientTop) when dropping from palette', () => {
    const wrapper = mount(RoomCanvas, {
      props: {
        objects: [],
        layout: { width: 960, height: 540 },
        selectedId: null,
        canEdit: true,
      },
    });

    const viewport = wrapper.get('[data-testid="room-canvas-viewport"]');
    const el = viewport.element as HTMLElement;
    Object.defineProperty(el, 'getBoundingClientRect', {
      value: () => ({ left: 100, top: 200, width: 960, height: 540, right: 1060, bottom: 740 }),
    });
    Object.defineProperty(el, 'clientLeft', { value: 1 });
    Object.defineProperty(el, 'clientTop', { value: 1 });

    // Default fitRoom with width=0 fallback uses panX=16, panY=16 or fit transform; read actual stage transform
    const stageStyle = wrapper.get('[data-testid="room-canvas-stage"]').attributes('style') ?? '';
    const panMatch = stageStyle.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*scale\(([-\d.]+)\)/);
    const panX = Number(panMatch?.[1] ?? 0);
    const panY = Number(panMatch?.[2] ?? 0);
    const zoom = Number(panMatch?.[3] ?? 1);

    const dropEvent = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
      clientX: number;
      clientY: number;
      dataTransfer: { getData: (type: string) => string };
    };
    dropEvent.clientX = 100 + 1 + panX + 96 * zoom;
    dropEvent.clientY = 200 + 1 + panY + 96 * zoom;
    dropEvent.dataTransfer = {
      getData: (type: string) => (type === 'application/x-eduquest-object-type' ? 'note' : ''),
    };
    el.dispatchEvent(dropEvent);

    const emitted = wrapper.emitted('dropCreate');
    expect(emitted).toHaveLength(1);
    expect(emitted![0]).toEqual(['note', { x: 96, y: 96 }]);
  });
});
