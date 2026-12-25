import type { GameObjectType, OpaqueJson } from '../types/api';

export type ObjectLibraryCategory = 'access' | 'items' | 'clues' | 'interactive' | 'decor';

export const OBJECT_LIBRARY_CATEGORY_LABELS: Record<ObjectLibraryCategory, string> = {
  access: 'Lối đi & Khóa',
  items: 'Vật phẩm thu thập',
  clues: 'Ghi chú & Tài liệu',
  interactive: 'Thiết bị & Nhân vật',
  decor: 'Trang trí & Vật cản',
};

export interface ObjectPreset {
  readonly id: string;
  readonly name: string;
  readonly type: GameObjectType;
  readonly category: ObjectLibraryCategory;
  readonly description: string;
  readonly challengeHint: string;
  readonly defaultConfig: OpaqueJson | null;
}

export const OBJECT_LIBRARY_PRESETS: readonly ObjectPreset[] = [
  // Lối đi & Khóa
  {
    id: 'door-standard',
    name: 'Cửa thường',
    type: 'door',
    category: 'access',
    description: 'Cửa ngăn cách khu vực trong phòng chơi (mặc định cản đường).',
    challengeHint: 'Có thể gắn thử thách hoặc điều kiện mở khóa.',
    defaultConfig: null,
  },
  {
    id: 'door-locked',
    name: 'Cửa khóa',
    type: 'door',
    category: 'access',
    description: 'Cửa yêu cầu vật phẩm hoặc chìa khóa để mở và tiêu hao vật phẩm.',
    challengeHint: 'Gắn thử thách Tương tác vật phẩm hoặc cấu hình unlock_requires.',
    defaultConfig: { consumes_item: true },
  },
  {
    id: 'door-exit',
    name: 'Cửa thoát hiểm',
    type: 'door',
    category: 'access',
    description: 'Cửa đích của phòng, thường dùng để chuyển phòng hoặc hoàn thành màn.',
    challengeHint: 'Gắn thử thách cuối phòng để mở cửa thoát hiểm.',
    defaultConfig: { consumes_item: true },
  },
  {
    id: 'chest-standard',
    name: 'Rương thường',
    type: 'chest',
    category: 'access',
    description: 'Rương chứa vật phẩm hoặc manh mối khi học sinh tương tác.',
    challengeHint: 'Gắn thử thách Trả lời văn bản hoặc Trắc nghiệm.',
    defaultConfig: null,
  },
  {
    id: 'chest-treasure',
    name: 'Rương kho báu',
    type: 'chest',
    category: 'access',
    description: 'Rương phần thưởng đặt ở cuối nhánh khám phá.',
    challengeHint: 'Gắn thử thách Mật mã hoặc Sắp xếp thứ tự.',
    defaultConfig: { consumes_item: false },
  },
  {
    id: 'chest-locked',
    name: 'Rương bị khóa',
    type: 'chest',
    category: 'access',
    description: 'Rương cần chìa khóa để mở và tiêu hao chìa khóa khi sử dụng.',
    challengeHint: 'Kết hợp với Chìa khóa thu thập trong cùng phòng.',
    defaultConfig: { consumes_item: true },
  },

  // Vật phẩm thu thập
  {
    id: 'key-standard',
    name: 'Chìa khóa thường',
    type: 'key',
    category: 'items',
    description: 'Chìa khóa có thể nhặt vào túi đồ khi học sinh tương tác.',
    challengeHint: 'Dùng làm vật phẩm đầu vào cho thử thách Tương tác vật phẩm.',
    defaultConfig: { collectible: true },
  },
  {
    id: 'key-special',
    name: 'Chìa khóa đặc biệt',
    type: 'key',
    category: 'items',
    description: 'Chìa khóa có mã định danh riêng (special_key) để mở cửa hoặc rương đặc biệt.',
    challengeHint: 'Phù hợp cho màn chơi có nhiều chìa khóa khác nhau.',
    defaultConfig: { collectible: true, item_key: 'special_key' },
  },

  // Ghi chú & Tài liệu
  {
    id: 'note-standard',
    name: 'Ghi chú',
    type: 'note',
    category: 'clues',
    description: 'Mẩu ghi chú hiển thị thông tin hoặc câu hỏi ngắn (đi xuyên qua được).',
    challengeHint: 'Có thể gắn thử thách đọc hiểu hoặc câu hỏi nhanh.',
    defaultConfig: { text: 'Nhập nội dung ghi chú tại đây.' },
  },
  {
    id: 'note-hint',
    name: 'Mảnh giấy gợi ý',
    type: 'note',
    category: 'clues',
    description: 'Ghi chú cung cấp manh mối giải mật mã cho học sinh.',
    challengeHint: 'Đặt gần khu vực có thử thách Mật mã.',
    defaultConfig: { text: 'Gợi ý: Hãy quan sát kỹ các manh mối trong phòng.' },
  },
  {
    id: 'book-knowledge',
    name: 'Sách kiến thức',
    type: 'book',
    category: 'clues',
    description: 'Tài liệu ôn tập kiến thức nền trước khi học sinh trả lời câu hỏi.',
    challengeHint: 'Gắn thử thách Trắc nghiệm kiểm tra kiến thức vừa đọc.',
    defaultConfig: { text: 'Tóm tắt kiến thức trọng tâm.' },
  },
  {
    id: 'book-hint',
    name: 'Sách gợi ý',
    type: 'book',
    category: 'clues',
    description: 'Cuốn sách chứa hướng dẫn từng bước cho thử thách khó.',
    challengeHint: 'Hữu ích cho thử thách Sắp xếp thứ tự.',
    defaultConfig: { text: 'Hướng dẫn gợi ý các bước thực hiện.' },
  },

  // Thiết bị & Nhân vật
  {
    id: 'switch-standard',
    name: 'Công tắc thường',
    type: 'switch',
    category: 'interactive',
    description: 'Công tắc kích hoạt sự kiện hoặc câu hỏi tương tác trong phòng.',
    challengeHint: 'Gắn thử thách Sắp xếp thứ tự hoặc Trả lời ngắn.',
    defaultConfig: null,
  },
  {
    id: 'switch-interactive',
    name: 'Công tắc tương tác',
    type: 'switch',
    category: 'interactive',
    description: 'Công tắc đi xuyên qua được, phù hợp đặt trên sàn hoặc lối đi.',
    challengeHint: 'Gắn thử thách kích hoạt khi học sinh bước tới.',
    defaultConfig: { passable: true },
  },
  {
    id: 'npc-guide',
    name: 'Nhân vật hướng dẫn',
    type: 'npc',
    category: 'interactive',
    description: 'Nhân vật chào đón và hướng dẫn học sinh luật chơi của phòng.',
    challengeHint: 'Đặt gần điểm xuất phát của học sinh.',
    defaultConfig: { text: 'Chào mừng bạn! Hãy khám phá các vật thể trong phòng.' },
  },
  {
    id: 'npc-quest',
    name: 'Nhân vật nhiệm vụ',
    type: 'npc',
    category: 'interactive',
    description: 'Nhân vật giao câu hỏi hoặc thử thách trực tiếp cho học sinh.',
    challengeHint: 'Gắn thử thách Trắc nghiệm hoặc Trả lời văn bản.',
    defaultConfig: { text: 'Hãy giải thử thách của tôi để tiếp tục.' },
  },
  {
    id: 'terminal-standard',
    name: 'Máy tính',
    type: 'terminal',
    category: 'interactive',
    description: 'Máy trạm nhập mã hoặc làm bài kiểm tra (cản đường đi).',
    challengeHint: 'Phù hợp cho thử thách Mật mã hoặc Trắc nghiệm.',
    defaultConfig: null,
  },
  {
    id: 'terminal-puzzle',
    name: 'Thiết bị giải đố',
    type: 'terminal',
    category: 'interactive',
    description: 'Thiết bị chuyên dụng cho câu đố thuật toán hoặc logic.',
    challengeHint: 'Gắn thử thách Code/Cipher hoặc Sequence Order.',
    defaultConfig: { passable: false },
  },

  // Trang trí & Vật cản
  {
    id: 'prop-decor',
    name: 'Đồ trang trí',
    type: 'prop',
    category: 'decor',
    description: 'Vật thể trang trí không gian phòng học (học sinh đi xuyên qua được).',
    challengeHint: 'Không bắt buộc gắn thử thách.',
    defaultConfig: { solid: false },
  },
  {
    id: 'prop-obstacle',
    name: 'Vật cản',
    type: 'prop',
    category: 'decor',
    description: 'Bàn ghế, tường hoặc chướng ngại vật chặn đường di chuyển trong Phaser.',
    challengeHint: 'Dùng để tạo mê cung hoặc chia khu vực trong phòng.',
    defaultConfig: { solid: true },
  },
  {
    id: 'prop-bookshelf',
    name: 'Giá sách cổ',
    type: 'prop',
    category: 'decor',
    description: 'Giá sách lớn chắn lối đi, tạo cảm giác thư viện hoặc thư phòng.',
    challengeHint: 'Đặt làm vách ngăn tự nhiên trong phòng.',
    defaultConfig: { solid: true },
  },
  {
    id: 'prop-lab-table',
    name: 'Bàn thí nghiệm',
    type: 'prop',
    category: 'decor',
    description: 'Bàn dụng cụ khoa học đặt ở trung tâm phòng thí nghiệm.',
    challengeHint: 'Phù hợp trang trí phòng học hoặc phòng thí nghiệm.',
    defaultConfig: { solid: true },
  },
  {
    id: 'key-gold',
    name: 'Chìa khóa Vàng',
    type: 'key',
    category: 'items',
    description: 'Chìa khóa hiếm (gold_key) dùng để mở rương hoặc cửa đặc biệt.',
    challengeHint: 'Gắn item_key: gold_key cho thử thách Tương tác vật phẩm.',
    defaultConfig: { collectible: true, item_key: 'gold_key' },
  },
  {
    id: 'key-card',
    name: 'Thẻ từ truy cập',
    type: 'key',
    category: 'items',
    description: 'Thẻ từ điện tử (access_card) dùng cho phòng thí nghiệm hoặc trạm không gian.',
    challengeHint: 'Kết hợp với Máy quét hoặc Cửa khóa điện tử.',
    defaultConfig: { collectible: true, item_key: 'access_card' },
  },
  {
    id: 'note-map',
    name: 'Bản đồ manh mối',
    type: 'note',
    category: 'clues',
    description: 'Tờ bản đồ ghi chú vị trí vật phẩm ẩn trong phòng.',
    challengeHint: 'Đặt ở đầu phòng để dẫn dắt học sinh.',
    defaultConfig: { text: 'Manh mối: Hãy tìm vật phẩm ẩn gần khu vực trung tâm.' },
  },
  {
    id: 'terminal-scanner',
    name: 'Máy quét bảo mật',
    type: 'terminal',
    category: 'interactive',
    description: 'Thiết bị kiểm tra mã xác thực hoặc thẻ từ truy cập.',
    challengeHint: 'Gắn thử thách Mật mã hoặc Tương tác vật phẩm.',
    defaultConfig: { passable: false },
  },
];

const CUSTOM_PRESETS_STORAGE_KEY = 'eduquest_custom_object_presets';

export function loadCustomObjectPresets(): ObjectPreset[] {
  if (typeof globalThis.localStorage === 'undefined') return [];
  try {
    const raw = globalThis.localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ObjectPreset[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomObjectPreset(preset: ObjectPreset): ObjectPreset[] {
  const existing = loadCustomObjectPresets().filter((p) => p.id !== preset.id);
  const next = [preset, ...existing];
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      globalThis.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

export function removeCustomObjectPreset(id: string): ObjectPreset[] {
  const next = loadCustomObjectPresets().filter((p) => p.id !== id);
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      globalThis.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

export function getObjectPresetById(id: string): ObjectPreset | undefined {
  return OBJECT_LIBRARY_PRESETS.find((preset) => preset.id === id);
}

export function filterObjectPresets(
  presets: readonly ObjectPreset[],
  query: string,
  typeFilter: GameObjectType | '' = '',
  categoryFilter: ObjectLibraryCategory | '' = '',
): ObjectPreset[] {
  const normalized = query.trim().toLowerCase();
  return presets.filter((preset) => {
    if (typeFilter && preset.type !== typeFilter) return false;
    if (categoryFilter && preset.category !== categoryFilter) return false;
    if (!normalized) return true;
    return (
      preset.name.toLowerCase().includes(normalized) ||
      preset.description.toLowerCase().includes(normalized)
    );
  });
}

export function clonePresetConfig(config: OpaqueJson | null): OpaqueJson | null {
  if (config === null) return null;
  return JSON.parse(JSON.stringify(config)) as OpaqueJson;
}
