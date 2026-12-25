export type UserRole = 'student' | 'teacher' | 'admin';
export type UserStatus = 'active' | 'inactive' | 'suspended';
export type CourseStatus = 'active' | 'archived';
export type EnrollmentStatus = 'active' | 'inactive' | 'removed';
export type GameStatus = 'draft' | 'published' | 'archived';
export type OpaqueJson = Record<string, unknown> | unknown[];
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
export type ChallengeStatus = 'active' | 'inactive';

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
  device_name: 'teacher-builder';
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
  per_page: number;
  total: number;
}

export interface ApiResponse<T> {
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorBody {
  code?: string;
  message?: string;
  details?: Record<string, string[]>;
}

export interface ApiErrorResponse {
  error?: ApiErrorBody;
  message?: string;
  errors?: Record<string, string[]>;
}

export interface Course {
  id: number;
  teacher_id: number;
  code: string;
  title: string;
  description: string | null;
  status: CourseStatus;
  created_at: string | null;
  updated_at: string | null;
}

export interface CoursePayload {
  code: string;
  title: string;
  description?: string | null;
}

export interface Enrollment {
  id: number;
  course_id: number;
  student_id: number;
  student_name?: string | null;
  student_email?: string | null;
  status: EnrollmentStatus;
  enrolled_at: string | null;
}

export interface EnrollmentPayload {
  student_id?: number;
  student_email?: string;
}

export interface GameStudentResult {
  id: number;
  session_id: number;
  student_id: number;
  student_name: string;
  student_email: string;
  status: 'active' | 'completed' | 'expired' | 'abandoned';
  total_score: number;
  total_xp: number;
  started_at: string | null;
  completed_at: string | null;
  duration_seconds: number | null;
}

export interface Game {
  id: number;
  course_id: number;
  assigned_course_ids?: number[];
  title: string;
  description: string | null;
  status: GameStatus;
  version: number;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface GamePayload {
  title: string;
  description?: string | null;
}

export interface Room {
  id: number;
  game_id: number;
  name: string;
  description: string | null;
  sort_order: number;
  layout: OpaqueJson | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface RoomPayload {
  name: string;
  description?: string | null;
  sort_order?: number;
  layout?: OpaqueJson | null;
}

export interface GameObject {
  id: number;
  room_id: number;
  type: GameObjectType;
  name: string;
  x: number;
  y: number;
  sort_order: number;
  config: OpaqueJson | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface GameObjectPayload {
  type: GameObjectType;
  name: string;
  x?: number;
  y?: number;
  sort_order?: number;
  config?: OpaqueJson | null;
}

export interface ChallengeAuthor {
  id: number;
  room_id: number;
  game_object_id: number | null;
  type: ChallengeType;
  title: string;
  description: string | null;
  public_config: Record<string, unknown>;
  secret_config: Record<string, unknown>;
  sort_order: number;
  status: ChallengeStatus;
  created_at: string | null;
  updated_at: string | null;
}

export interface ChallengePayload {
  game_object_id?: number | null;
  type: ChallengeType;
  title: string;
  description?: string | null;
  public_config: Record<string, unknown>;
  secret_config: Record<string, unknown>;
  sort_order?: number;
  status?: ChallengeStatus;
}
