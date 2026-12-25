import type { GameObjectType, OpaqueJson } from '../types/api';

export interface PaletteObjectItem {
  type: GameObjectType;
  label: string;
  defaultName: string;
  defaultConfig: OpaqueJson | null;
}

export const ROOM_PALETTE_ITEMS: readonly PaletteObjectItem[] = [
  { type: 'note', label: 'Ghi chú', defaultName: 'Ghi chú mới', defaultConfig: { text: '' } },
  { type: 'terminal', label: 'Máy tính', defaultName: 'Máy trạm mới', defaultConfig: null },
  { type: 'door', label: 'Cửa', defaultName: 'Cửa mới', defaultConfig: null },
  { type: 'key', label: 'Chìa khóa', defaultName: 'Chìa khóa mới', defaultConfig: { collectible: true } },
  { type: 'chest', label: 'Rương', defaultName: 'Rương mới', defaultConfig: null },
  { type: 'book', label: 'Sách', defaultName: 'Sách mới', defaultConfig: null },
  { type: 'switch', label: 'Công tắc', defaultName: 'Công tắc mới', defaultConfig: null },
  { type: 'npc', label: 'Nhân vật', defaultName: 'Nhân vật mới', defaultConfig: null },
  { type: 'prop', label: 'Vật thể trang trí', defaultName: 'Đồ trang trí', defaultConfig: null },
];
