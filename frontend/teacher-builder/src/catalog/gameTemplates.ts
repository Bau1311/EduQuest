import type { ChallengeType, GameObjectType, OpaqueJson } from '../types/api';
import { clonePresetConfig, getObjectPresetById } from './objectLibrary';

export type TemplateCategory = 'escape_room' | 'adventure' | 'puzzle' | 'story' | 'treasure_hunt';
export type TemplateDifficulty = 'easy' | 'medium' | 'hard';

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  escape_room: 'Phòng thoát hiểm',
  adventure: 'Khám phá theo chặng',
  puzzle: 'Giải mã logic',
  story: 'Phiêu lưu nhân vật',
  treasure_hunt: 'Truy tìm kho báu',
};

export const TEMPLATE_DIFFICULTY_LABELS: Record<TemplateDifficulty, string> = {
  easy: 'Cơ bản',
  medium: 'Trung bình',
  hard: 'Nâng cao',
};

export interface TemplateObjectSpec {
  readonly key: string;
  readonly presetId?: string;
  readonly type: GameObjectType;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly config: OpaqueJson | null;
}

export interface TemplateChallengeSpec {
  readonly key: string;
  readonly type: ChallengeType;
  readonly title: string;
  readonly description: string;
  readonly linkedObjectKey?: string;
  readonly requiredObjectKey?: string;
  readonly publicConfig: Record<string, unknown>;
  readonly teacherNote: string;
}

export interface TemplateRoomSpec {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly layout: Record<string, unknown>;
  readonly objects: readonly TemplateObjectSpec[];
  readonly challenges: readonly TemplateChallengeSpec[];
}

export interface GameTemplate {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly topic: string;
  readonly category: TemplateCategory;
  readonly difficulty: TemplateDifficulty;
  readonly estimatedMinutes: number;
  readonly learningObjectives: readonly string[];
  readonly teacherGuide: string;
  readonly customizableParts: readonly string[];
  readonly rooms: readonly TemplateRoomSpec[];
}

function presetConfig(presetId: string): OpaqueJson | null {
  const preset = getObjectPresetById(presetId);
  return preset ? clonePresetConfig(preset.defaultConfig) : null;
}

export const GAME_TEMPLATES: readonly GameTemplate[] = [
  {
    id: 'escape-mystery',
    title: 'Phòng thoát hiểm bí ẩn',
    description: 'Học sinh tìm manh mối, thu thập chìa khóa, giải câu đố và mở cửa thoát hiểm qua 2 phòng.',
    topic: 'Tổng hợp & Tư duy',
    category: 'escape_room',
    difficulty: 'medium',
    estimatedMinutes: 20,
    learningObjectives: [
      'Đọc hiểu gợi ý và liên kết thông tin giữa các vật thể.',
      'Giải câu hỏi kiến thức để mở khóa chặng tiếp theo.',
      'Vận dụng vật phẩm thu thập được để hoàn thành mục tiêu cuối.',
    ],
    teacherGuide: 'Sau khi tạo mẫu, hãy vào từng phòng để chỉnh sửa nội dung câu hỏi và thiết lập đáp án bí mật cho 3 thử thách.',
    customizableParts: ['Tên và mô tả trò chơi', 'Vị trí vật thể trên bản đồ 2D', 'Câu hỏi và đáp án thử thách'],
    rooms: [
      {
        key: 'room-1',
        name: 'Phòng Khởi Đầu',
        description: 'Tìm mảnh giấy gợi ý, nhặt chìa khóa và giải câu đố đầu tiên.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270 },
        objects: [
          { key: 'r1-note', presetId: 'note-hint', type: 'note', name: 'Mảnh giấy gợi ý', x: 240, y: 192, config: presetConfig('note-hint') },
          { key: 'r1-key', presetId: 'key-standard', type: 'key', name: 'Chìa khóa Bạc', x: 432, y: 192, config: presetConfig('key-standard') },
          { key: 'r1-term', presetId: 'terminal-puzzle', type: 'terminal', name: 'Thiết bị giải đố', x: 624, y: 288, config: presetConfig('terminal-puzzle') },
        ],
        challenges: [
          {
            key: 'r1-c1',
            type: 'text_answer',
            title: 'Câu hỏi mở màn',
            description: 'Đọc gợi ý trên mảnh giấy và nhập câu trả lời đúng.',
            linkedObjectKey: 'r1-note',
            publicConfig: { prompt: 'Nhập từ khóa chính của bài học hôm nay:' },
            teacherNote: 'Thiết lập đáp án văn bản trong Trình chỉnh sửa thử thách.',
          },
          {
            key: 'r1-c2',
            type: 'multiple_choice',
            title: 'Kiểm tra tại máy trạm',
            description: 'Chọn đáp án chính xác để mở đường sang phòng tiếp theo.',
            linkedObjectKey: 'r1-term',
            publicConfig: { prompt: 'Chọn phương án đúng:', options: ['Phương án A', 'Phương án B', 'Phương án C'] },
            teacherNote: 'Cập nhật nội dung các lựa chọn và chọn đáp án đúng.',
          },
        ],
      },
      {
        key: 'room-2',
        name: 'Phòng Bí Mật',
        description: 'Dùng chìa khóa đã thu thập để mở cửa thoát hiểm.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270, requires_previous_room: true },
        objects: [
          { key: 'r2-door', presetId: 'door-exit', type: 'door', name: 'Cửa thoát hiểm', x: 768, y: 288, config: presetConfig('door-exit') },
        ],
        challenges: [
          {
            key: 'r2-c1',
            type: 'item_interaction',
            title: 'Mở cửa thoát hiểm',
            description: 'Sử dụng Chìa khóa Bạc đã nhặt ở Phòng Khởi Đầu.',
            linkedObjectKey: 'r2-door',
            requiredObjectKey: 'r1-key',
            publicConfig: { prompt: 'Dùng Chìa khóa Bạc để mở cửa thoát hiểm.' },
            teacherNote: 'Đã liên kết sẵn với Chìa khóa Bạc; có thể đổi vật phẩm yêu cầu nếu muốn.',
          },
        ],
      },
    ],
  },
  {
    id: 'knowledge-journey',
    title: 'Hành trình khám phá kiến thức',
    description: 'Trò chơi gồm 3 trạm tuần tự giúp học sinh ôn tập kiến thức theo từng mức độ.',
    topic: 'Khoa học & Công nghệ',
    category: 'adventure',
    difficulty: 'easy',
    estimatedMinutes: 15,
    learningObjectives: [
      'Ôn tập lý thuyết qua tài liệu đặt sẵn trong phòng.',
      'Hoàn thành câu hỏi trắc nghiệm và sắp xếp quy trình.',
    ],
    teacherGuide: 'Mẫu phù hợp cho bài ôn tập cuối chương với 3 chặng ngắn gọn, dễ tùy chỉnh.',
    customizableParts: ['Nội dung sách kiến thức', 'Các bước sắp xếp thứ tự', 'Số lượng và bố cục vật thể'],
    rooms: [
      {
        key: 'stage-1',
        name: 'Trạm 1: Khởi động',
        description: 'Đọc sách kiến thức và trả lời câu hỏi trắc nghiệm.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270 },
        objects: [
          { key: 's1-book', presetId: 'book-knowledge', type: 'book', name: 'Sách kiến thức', x: 288, y: 240, config: presetConfig('book-knowledge') },
          { key: 's1-term', presetId: 'terminal-standard', type: 'terminal', name: 'Máy tính Trạm 1', x: 576, y: 240, config: presetConfig('terminal-standard') },
        ],
        challenges: [
          {
            key: 's1-c1',
            type: 'multiple_choice',
            title: 'Khởi động kiến thức',
            description: 'Trả lời câu hỏi dựa trên nội dung trong Sách kiến thức.',
            linkedObjectKey: 's1-term',
            publicConfig: { prompt: 'Khái niệm nào sau đây là đúng?', options: ['Lựa chọn 1', 'Lựa chọn 2', 'Lựa chọn 3'] },
            teacherNote: 'Nhập nội dung câu hỏi và đáp án đúng trước khi xuất bản.',
          },
        ],
      },
      {
        key: 'stage-2',
        name: 'Trạm 2: Thực hành',
        description: 'Kích hoạt công tắc và sắp xếp đúng thứ tự các bước.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270, requires_previous_room: true },
        objects: [
          { key: 's2-switch', presetId: 'switch-interactive', type: 'switch', name: 'Công tắc quy trình', x: 480, y: 288, config: presetConfig('switch-interactive') },
        ],
        challenges: [
          {
            key: 's2-c1',
            type: 'sequence_order',
            title: 'Sắp xếp quy trình chuẩn',
            description: 'Sắp xếp các bước theo đúng trình tự thực hiện.',
            linkedObjectKey: 's2-switch',
            publicConfig: { prompt: 'Sắp xếp các bước từ đầu đến cuối:', items: ['Bước 2', 'Bước 1', 'Bước 3'] },
            teacherNote: 'Cập nhật danh sách bước và thứ tự đúng ở cấu hình đáp án.',
          },
        ],
      },
      {
        key: 'stage-3',
        name: 'Trạm 3: Về đích',
        description: 'Trả lời câu hỏi tổng kết tại cửa đích.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270, requires_previous_room: true },
        objects: [
          { key: 's3-door', presetId: 'door-standard', type: 'door', name: 'Cửa về đích', x: 768, y: 270, config: presetConfig('door-standard') },
        ],
        challenges: [
          {
            key: 's3-c1',
            type: 'text_answer',
            title: 'Câu hỏi tổng kết',
            description: 'Nhập câu trả lời ngắn để hoàn thành hành trình.',
            linkedObjectKey: 's3-door',
            publicConfig: { prompt: 'Viết kết luận ngắn gọn cho bài học:' },
            teacherNote: 'Cập nhật đáp án chấp nhận trước khi xuất bản.',
          },
        ],
      },
    ],
  },
  {
    id: 'cipher-challenge',
    title: 'Thử thách giải mã',
    description: 'Tập trung vào tư duy logic với ghi chú mật mã, thiết bị giải đố và khóa số.',
    topic: 'Tin học & Logic',
    category: 'puzzle',
    difficulty: 'hard',
    estimatedMinutes: 25,
    learningObjectives: [
      'Phân tích dữ liệu mã hóa từ ghi chú và sách gợi ý.',
      'Giải bài toán logic theo từng bước có thứ tự.',
    ],
    teacherGuide: 'Thích hợp cho môn Tin học hoặc Toán học; hãy điều chỉnh chuỗi mã hóa và đáp án tương ứng.',
    customizableParts: ['Chuỗi mật mã hiển thị', 'Đáp án mật mã', 'Thứ tự các bước giải'],
    rooms: [
      {
        key: 'cipher-1',
        name: 'Phòng Mật Mã',
        description: 'Thu thập manh mối và giải mã khóa số đầu tiên.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270 },
        objects: [
          { key: 'c1-note', presetId: 'note-standard', type: 'note', name: 'Bảng mã hóa', x: 240, y: 192, config: presetConfig('note-standard') },
          { key: 'c1-book', presetId: 'book-hint', type: 'book', name: 'Sách quy tắc giải mã', x: 432, y: 336, config: presetConfig('book-hint') },
          { key: 'c1-term', presetId: 'terminal-puzzle', type: 'terminal', name: 'Máy giải mã', x: 672, y: 240, config: presetConfig('terminal-puzzle') },
        ],
        challenges: [
          {
            key: 'c1-ch1',
            type: 'code_cipher',
            title: 'Giải mã thông điệp',
            description: 'Dùng quy tắc trong sách để giải đoạn mã.',
            linkedObjectKey: 'c1-term',
            publicConfig: { prompt: 'Nhập kết quả sau khi giải mã:', cipher_text: 'EDU-2026' },
            teacherNote: 'Thiết lập đáp án giải mã chính xác.',
          },
          {
            key: 'c1-ch2',
            type: 'sequence_order',
            title: 'Thứ tự thuật toán',
            description: 'Sắp xếp các bước giải thuật theo đúng logic.',
            linkedObjectKey: 'c1-book',
            publicConfig: { prompt: 'Chọn thứ tự đúng của thuật toán:', items: ['Xử lý', 'Đầu vào', 'Đầu ra'] },
            teacherNote: 'Cập nhật thứ tự đúng (ví dụ: Đầu vào -> Xử lý -> Đầu ra).',
          },
        ],
      },
      {
        key: 'cipher-2',
        name: 'Trung Tâm Điều Khiển',
        description: 'Nhập mật mã cuối cùng để mở cửa hệ thống.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270, requires_previous_room: true },
        objects: [
          { key: 'c2-door', presetId: 'door-locked', type: 'door', name: 'Cửa trung tâm', x: 720, y: 270, config: presetConfig('door-locked') },
        ],
        challenges: [
          {
            key: 'c2-ch1',
            type: 'code_cipher',
            title: 'Mật mã hệ thống',
            description: 'Nhập mã bảo mật cuối cùng.',
            linkedObjectKey: 'c2-door',
            publicConfig: { prompt: 'Nhập mật mã gồm 6 ký tự:' },
            teacherNote: 'Thiết lập mật mã đúng trước khi xuất bản.',
          },
        ],
      },
    ],
  },
  {
    id: 'npc-adventure',
    title: 'Cuộc phiêu lưu cùng nhân vật',
    description: 'Học sinh trò chuyện với nhân vật hướng dẫn, nhận nhiệm vụ, tìm chìa khóa đặc biệt và mở rương.',
    topic: 'Ngữ văn & Xã hội',
    category: 'story',
    difficulty: 'easy',
    estimatedMinutes: 15,
    learningObjectives: [
      'Khám phá cốt truyện thông qua tương tác với nhân vật.',
      'Hoàn thành nhiệm vụ để mở khóa phần thưởng.',
    ],
    teacherGuide: 'Giáo viên có thể sửa lời thoại trong cấu hình JSON của Nhân vật và câu hỏi của nhiệm vụ.',
    customizableParts: ['Lời thoại nhân vật', 'Câu hỏi nhiệm vụ', 'Vật phẩm phần thưởng'],
    rooms: [
      {
        key: 'story-1',
        name: 'Sảnh Nhập Môn',
        description: 'Gặp nhân vật hướng dẫn và nhận nhiệm vụ đầu tiên.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270 },
        objects: [
          { key: 'st1-guide', presetId: 'npc-guide', type: 'npc', name: 'Người dẫn đường', x: 288, y: 240, config: presetConfig('npc-guide') },
          { key: 'st1-quest', presetId: 'npc-quest', type: 'npc', name: 'Thủ thư', x: 576, y: 240, config: presetConfig('npc-quest') },
        ],
        challenges: [
          {
            key: 'st1-c1',
            type: 'multiple_choice',
            title: 'Nhiệm vụ của Người dẫn đường',
            description: 'Trả lời câu hỏi để hiểu bối cảnh câu chuyện.',
            linkedObjectKey: 'st1-guide',
            publicConfig: { prompt: 'Nhân vật chính cần tìm gì?', options: ['Chìa khóa cổ', 'Bản đồ', 'La bàn'] },
            teacherNote: 'Điều chỉnh câu hỏi và đáp án theo bài học.',
          },
          {
            key: 'st1-c2',
            type: 'text_answer',
            title: 'Thử thách của Thủ thư',
            description: 'Trả lời câu hỏi của Thủ thư để nhận chỉ dẫn.',
            linkedObjectKey: 'st1-quest',
            publicConfig: { prompt: 'Nhập tên tác giả hoặc nhân vật liên quan:' },
            teacherNote: 'Thiết lập đáp án văn bản phù hợp.',
          },
        ],
      },
      {
        key: 'story-2',
        name: 'Thư Viện Cổ',
        description: 'Tìm chìa khóa đặc biệt và mở rương cổ.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270, requires_previous_room: true },
        objects: [
          { key: 'st2-key', presetId: 'key-special', type: 'key', name: 'Chìa khóa Thư viện', x: 336, y: 192, config: presetConfig('key-special') },
          { key: 'st2-chest', presetId: 'chest-locked', type: 'chest', name: 'Rương cổ thư', x: 672, y: 288, config: presetConfig('chest-locked') },
        ],
        challenges: [
          {
            key: 'st2-c1',
            type: 'item_interaction',
            title: 'Mở rương cổ thư',
            description: 'Dùng Chìa khóa Thư viện để mở rương.',
            linkedObjectKey: 'st2-chest',
            requiredObjectKey: 'st2-key',
            publicConfig: { prompt: 'Dùng Chìa khóa Thư viện để mở Rương cổ thư.' },
            teacherNote: 'Đã liên kết với Chìa khóa Thư viện.',
          },
        ],
      },
    ],
  },
  {
    id: 'treasure-hunt',
    title: 'Kho báu tri thức',
    description: 'Tìm kiếm vật phẩm ẩn trong mê cung vật cản, giải câu hỏi củng cố và mở rương kho báu.',
    topic: 'Toán học & Khoa học',
    category: 'treasure_hunt',
    difficulty: 'medium',
    estimatedMinutes: 20,
    learningObjectives: [
      'Di chuyển vượt vật cản để tìm các điểm tương tác.',
      'Vận dụng kiến thức trả lời câu hỏi để mở rương kho báu.',
    ],
    teacherGuide: 'Bạn có thể kéo thêm vật cản hoặc sắp xếp lại mê cung trực tiếp trên bản đồ phòng.',
    customizableParts: ['Bố cục vật cản trong phòng', 'Câu hỏi trắc nghiệm và tự luận', 'Vị trí rương kho báu'],
    rooms: [
      {
        key: 'hunt-1',
        name: 'Bản Đồ Kho Báu',
        description: 'Vượt vật cản để đọc manh mối và lấy chìa khóa.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270 },
        objects: [
          { key: 'h1-wall', presetId: 'prop-obstacle', type: 'prop', name: 'Vật cản đá', x: 384, y: 240, config: presetConfig('prop-obstacle') },
          { key: 'h1-note', presetId: 'note-hint', type: 'note', name: 'Bản đồ chỉ dẫn', x: 240, y: 144, config: presetConfig('note-hint') },
          { key: 'h1-key', presetId: 'key-standard', type: 'key', name: 'Chìa khóa Vàng', x: 672, y: 144, config: presetConfig('key-standard') },
        ],
        challenges: [
          {
            key: 'h1-c1',
            type: 'text_answer',
            title: 'Giải mã tọa độ',
            description: 'Trả lời câu hỏi trên bản đồ chỉ dẫn.',
            linkedObjectKey: 'h1-note',
            publicConfig: { prompt: 'Tính kết quả phép toán gợi ý:' },
            teacherNote: 'Nhập phép toán vào câu hỏi và đáp án số vào cấu hình đáp án.',
          },
        ],
      },
      {
        key: 'hunt-2',
        name: 'Hầm Kho Báu',
        description: 'Trả lời câu hỏi kiểm tra và mở rương kho báu.',
        layout: { width: 960, height: 540, spawn_x: 120, spawn_y: 270, requires_previous_room: true },
        objects: [
          { key: 'h2-chest-1', presetId: 'chest-standard', type: 'chest', name: 'Rương phụ', x: 384, y: 288, config: presetConfig('chest-standard') },
          { key: 'h2-treasure', presetId: 'chest-treasure', type: 'chest', name: 'Rương Kho Báu', x: 720, y: 288, config: presetConfig('chest-treasure') },
        ],
        challenges: [
          {
            key: 'h2-c1',
            type: 'multiple_choice',
            title: 'Câu hỏi kiểm tra nhanh',
            description: 'Mở rương phụ để củng cố kiến thức.',
            linkedObjectKey: 'h2-chest-1',
            publicConfig: { prompt: 'Chọn đáp án đúng:', options: ['10', '20', '30'] },
            teacherNote: 'Cập nhật lựa chọn và đáp án đúng.',
          },
          {
            key: 'h2-c2',
            type: 'item_interaction',
            title: 'Mở Rương Kho Báu',
            description: 'Dùng Chìa khóa Vàng đã tìm thấy ở Phòng 1.',
            linkedObjectKey: 'h2-treasure',
            requiredObjectKey: 'h1-key',
            publicConfig: { prompt: 'Sử dụng Chìa khóa Vàng để mở Rương Kho Báu.' },
            teacherNote: 'Đã liên kết sẵn với Chìa khóa Vàng.',
          },
        ],
      },
    ],
  },
];

export function countTemplateStats(template: GameTemplate): {
  rooms: number;
  objects: number;
  challenges: number;
} {
  let objects = 0;
  let challenges = 0;
  for (const room of template.rooms) {
    objects += room.objects.length;
    challenges += room.challenges.length;
  }
  return { rooms: template.rooms.length, objects, challenges };
}

export function getGameTemplateById(id: string): GameTemplate | undefined {
  return GAME_TEMPLATES.find((template) => template.id === id);
}

export function filterGameTemplates(
  templates: readonly GameTemplate[],
  query: string,
  topicFilter = '',
  categoryFilter: TemplateCategory | '' = '',
  difficultyFilter: TemplateDifficulty | '' = '',
): GameTemplate[] {
  const normalized = query.trim().toLowerCase();
  return templates.filter((template) => {
    if (topicFilter && template.topic !== topicFilter) return false;
    if (categoryFilter && template.category !== categoryFilter) return false;
    if (difficultyFilter && template.difficulty !== difficultyFilter) return false;
    if (!normalized) return true;
    return (
      template.title.toLowerCase().includes(normalized) ||
      template.description.toLowerCase().includes(normalized) ||
      template.topic.toLowerCase().includes(normalized)
    );
  });
}

export function cloneTemplate(template: GameTemplate): GameTemplate {
  return JSON.parse(JSON.stringify(template)) as GameTemplate;
}
