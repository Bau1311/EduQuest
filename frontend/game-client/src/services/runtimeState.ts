import type {
  ChallengeStudentData,
  GameObjectData,
  GameSessionData,
  LoadedGameBundle,
  LoadedRoomBundle,
  SessionInventoryItemData,
} from '../types/api';

export interface SessionResultsSnapshot {
  game_title: string | null;
  status: string;
  total_score: number;
  total_xp: number;
  challenges_completed: number;
  challenges_total: number;
  duration_seconds?: number | null;
}

export interface RuntimeUiState {
  bundle: LoadedGameBundle | null;
  session: GameSessionData | null;
  currentRoomIndex: number;
  isPaused: boolean;
  activeChallenge: ChallengeStudentData | null;
  activeObjectNotice: { title: string; message: string } | null;
  nearbyObject: GameObjectData | null;
  inventory: SessionInventoryItemData[];
  selectedInventoryItemId: string | null;
  isInventoryOpen: boolean;
  isQuestLogOpen: boolean;
  actionStatusMessage: string | null;
  completionResults: SessionResultsSnapshot | null;
  errorMessage: string | null;
}

type StateListener = (state: RuntimeUiState) => void;

class RuntimeStateService {
  private state: RuntimeUiState = {
    bundle: null,
    session: null,
    currentRoomIndex: 0,
    isPaused: false,
    activeChallenge: null,
    activeObjectNotice: null,
    nearbyObject: null,
    inventory: [],
    selectedInventoryItemId: null,
    isInventoryOpen: false,
    isQuestLogOpen: false,
    actionStatusMessage: null,
    completionResults: null,
    errorMessage: null,
  };

  private readonly listeners = new Set<StateListener>();

  getState(): RuntimeUiState {
    return this.state;
  }

  getCurrentRoomBundle(): LoadedRoomBundle | null {
    if (!this.state.bundle || this.state.bundle.rooms.length === 0) {
      return null;
    }

    return this.state.bundle.rooms[this.state.currentRoomIndex] ?? null;
  }

  isInputBlocked(): boolean {
    return (
      this.state.isPaused ||
      this.state.activeChallenge !== null ||
      this.state.activeObjectNotice !== null ||
      this.state.isInventoryOpen ||
      this.state.isQuestLogOpen ||
      this.state.completionResults !== null
    );
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setBundle(bundle: LoadedGameBundle | null, session: GameSessionData | null = null): void {
    const resumedRoomIndex =
      bundle && session?.current_room_id != null
        ? bundle.rooms.findIndex((r) => r.room.id === session.current_room_id)
        : -1;

    this.state = {
      ...this.state,
      bundle,
      session,
      currentRoomIndex: resumedRoomIndex >= 0 ? resumedRoomIndex : 0,
      isPaused: false,
      activeChallenge: null,
      activeObjectNotice: null,
      nearbyObject: null,
      inventory: session?.inventory_items ?? [],
      selectedInventoryItemId: null,
      isInventoryOpen: false,
      isQuestLogOpen: false,
      actionStatusMessage: null,
      completionResults: null,
      errorMessage: null,
    };
    this.notify();
  }

  setSession(session: GameSessionData): void {
    this.state = {
      ...this.state,
      session,
      inventory: session.inventory_items ?? [],
    };
    this.notify();
  }

  setRoomIndex(index: number): void {
    if (!this.state.bundle || index < 0 || index >= this.state.bundle.rooms.length) {
      return;
    }
    this.state = {
      ...this.state,
      currentRoomIndex: index,
      nearbyObject: null,
      activeChallenge: null,
      activeObjectNotice: null,
    };
    this.notify();
  }

  setPaused(paused: boolean): void {
    this.state = { ...this.state, isPaused: paused };
    this.notify();
  }

  setNearbyObject(obj: GameObjectData | null): void {
    if (this.state.nearbyObject?.id === obj?.id) {
      return;
    }
    this.state = { ...this.state, nearbyObject: obj };
    this.notify();
  }

  openChallenge(challenge: ChallengeStudentData | null): void {
    this.state = { ...this.state, activeChallenge: challenge };
    this.notify();
  }

  openObjectNotice(notice: { title: string; message: string } | null): void {
    this.state = { ...this.state, activeObjectNotice: notice };
    this.notify();
  }

  setInventoryOpen(open: boolean): void {
    this.state = {
      ...this.state,
      isInventoryOpen: open,
      isQuestLogOpen: open ? false : this.state.isQuestLogOpen,
    };
    this.notify();
  }

  setQuestLogOpen(open: boolean): void {
    this.state = {
      ...this.state,
      isQuestLogOpen: open,
      isInventoryOpen: open ? false : this.state.isInventoryOpen,
    };
    this.notify();
  }

  setActionStatus(message: string | null): void {
    if (this.state.actionStatusMessage === message) {
      return;
    }
    this.state = { ...this.state, actionStatusMessage: message };
    this.notify();
  }

  setCompletionResults(results: SessionResultsSnapshot | null): void {
    this.state = {
      ...this.state,
      completionResults: results,
      isInventoryOpen: false,
      isQuestLogOpen: false,
      activeChallenge: null,
      activeObjectNotice: null,
    };
    this.notify();
  }

  setError(message: string | null): void {
    this.state = { ...this.state, errorMessage: message };
    this.notify();
  }

  reset(): void {
    this.setBundle(null, null);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}

export const runtimeState = new RuntimeStateService();
