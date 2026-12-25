import type { ChallengeType, GameObjectType, OpaqueJson } from './api';

export type MapTemplateTheme = 'school' | 'adventure' | 'mystery' | 'history' | 'science';
export type MapTemplateDifficulty = 'easy' | 'medium' | 'hard';
export type MapConnectionConditionType = 'open' | 'previous_room_cleared' | 'item_key';

export interface MapTemplateObject {
  readonly key: string;
  readonly presetId?: string;
  readonly type: GameObjectType;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly config: OpaqueJson | null;
}

export interface MapTemplateChallengeSlot {
  readonly key: string;
  readonly roomKey: string;
  readonly linkedObjectKey?: string;
  readonly type: ChallengeType;
  readonly defaultTitle: string;
  readonly description: string;
  readonly publicConfig: Record<string, unknown>;
  readonly hint: string;
  readonly teacherNote: string;
}

export interface MapTemplateRoomLayout extends Record<string, unknown> {
  readonly width: number;
  readonly height: number;
  readonly spawn_x: number;
  readonly spawn_y: number;
  readonly requires_previous_room?: boolean;
}

export interface MapTemplateRoom {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly sortOrder: number;
  readonly layout: MapTemplateRoomLayout;
  readonly objects: readonly MapTemplateObject[];
  readonly challenges: readonly MapTemplateChallengeSlot[];
}

export interface MapTemplateConnection {
  readonly fromRoomKey: string;
  readonly toRoomKey: string;
  readonly viaObjectKey: string;
  readonly conditionType: MapConnectionConditionType;
  readonly requiredKey?: string;
}

export interface MapTemplate {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly theme: MapTemplateTheme;
  readonly difficulty: MapTemplateDifficulty;
  readonly estimatedMinutes: number;
  readonly version: string;
  readonly rooms: readonly MapTemplateRoom[];
  readonly connections: readonly MapTemplateConnection[];
  readonly startRoomKey: string;
  readonly endRoomKey: string;
  readonly orderedChallengeKeys: readonly string[];
}

export type MapValidationSeverity = 'ERROR' | 'WARNING' | 'UNVERIFIABLE';

export interface MapValidationIssue {
  readonly code: string;
  readonly severity: MapValidationSeverity;
  readonly message: string;
  readonly roomKey?: string;
  readonly objectKey?: string;
  readonly challengeKey?: string;
}

export interface MapValidationSummary {
  readonly roomCount: number;
  readonly connectionCount: number;
  readonly objectCount: number;
  readonly challengeCount: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly unverifiableCount: number;
}

export interface MapValidationResult {
  readonly valid: boolean;
  readonly errors: readonly MapValidationIssue[];
  readonly warnings: readonly MapValidationIssue[];
  readonly unverifiable: readonly MapValidationIssue[];
  readonly summary: MapValidationSummary;
}
