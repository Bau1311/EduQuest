export type UserRole = 'student' | 'teacher' | 'admin';
export type UserStatus = 'active' | 'inactive' | 'suspended';
export type GameStatus = 'draft' | 'published' | 'archived';

export type GameObjectType =
  | 'door'
  | 'chest'
  | 'key'
  | 'note'
  | 'book'
  | 'switch'
  | 'npc'
  | 'terminal'
  | 'prop';

export type ChallengeType =
  | 'multiple_choice'
  | 'text_answer'
  | 'code_cipher'
  | 'sequence_order'
  | 'item_interaction';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  last_login_at: string | null;
}

export interface LoginPayload {
  email: string;
  password: string;
  device_name: 'game-client';
}

export interface LoginResponseData {
  token: string;
  token_type: 'Bearer';
  expires_at: string;
  user: AuthUser;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page?: number;
  total?: number;
}

export interface ApiResponse<T> {
  data: T;
  meta?: PaginationMeta | Record<string, unknown>;
}

export interface ApiPaginatedResponse<T> {
  data: T[];
  meta?: PaginationMeta;
}

export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ApiErrorBody {
  code?: string;
  message?: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  error?: ApiErrorBody;
  message?: string;
}

export interface GameSummary {
  id: number;
  course_id: number;
  title: string;
  description: string | null;
  status: GameStatus;
  version: number;
  published_at: string | null;
}

export interface RoomData {
  id: number;
  game_id: number;
  name: string;
  description: string | null;
  sort_order: number;
  layout: Record<string, unknown> | null;
}

export interface GameObjectData {
  id: number;
  room_id: number;
  type: GameObjectType | string;
  name: string;
  x: number;
  y: number;
  sort_order: number;
  config: Record<string, unknown> | null;
}

export interface ChallengeStudentData {
  id: number;
  room_id: number;
  game_object_id: number | null;
  type: ChallengeType | string;
  title: string;
  description: string | null;
  public_config: Record<string, unknown>;
  sort_order: number;
  status: 'active' | 'inactive';
}

export interface LoadedRoomBundle {
  room: RoomData;
  objects: GameObjectData[];
  challenges: ChallengeStudentData[];
}

export interface LoadedGameBundle {
  game: GameSummary;
  rooms: LoadedRoomBundle[];
}

export interface SessionInventoryItemData {
  id: number;
  game_object_id: number;
  item_key: string;
  name: string;
  quantity: number;
  is_consumed: boolean;
}

export interface SessionUnlockData {
  unlock_type: 'room' | 'object';
  target_id: number;
}

export interface RewardGrantData {
  reward_code: string;
  title: string;
  granted_at: string | null;
}

export interface GameSessionData {
  id: number;
  user_id: number;
  game_id: number;
  current_room_id: number | null;
  status: 'active' | 'completed' | 'abandoned' | 'expired';
  total_score: number;
  total_xp: number;
  started_at: string | null;
  expires_at: string | null;
  completed_at: string | null;
  completed_challenge_ids: number[];
  inventory_items: SessionInventoryItemData[];
  unlocks: SessionUnlockData[];
  rewards: RewardGrantData[];
}

export interface ChallengeSubmitResponseData {
  challenge_id: number;
  is_correct: boolean;
  is_completed: boolean;
  score_awarded: number;
  xp_awarded: number;
  attempts_count: number;
  feedback: string;
  session: GameSessionData;
}
