import type { ChallengeStudentData, GameObjectData, LoadedGameBundle, LoadedRoomBundle } from '../types/api';

export interface TemporaryInventoryItem {
  id: string;
  name: string;
  sourceObjectId: number;
  description: string;
}

export interface RuntimeUiState {
  bundle: LoadedGameBundle | null;
  currentRoomIndex: number;
  isPaused: boolean;
  activeChallenge: ChallengeStudentData | null;
  activeObjectNotice: { title: string; message: string } | null;
  nearbyObject: GameObjectData | null;
  inventory: TemporaryInventoryItem[];
  selectedInventoryItemId: string | null;
  isInventoryOpen: boolean;
  errorMessage: string | null;
}

type StateListener = (state: RuntimeUiState) => void;

class RuntimeStateService {
  private state: RuntimeUiState = {
    bundle: null,
    currentRoomIndex: 0,
    isPaused: false,
    activeChallenge: null,
    activeObjectNotice: null,
    nearbyObject: null,
    inventory: [],
    selectedInventoryItemId: null,
    isInventoryOpen: false,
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
      this.state.isInventoryOpen
    );
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setBundle(bundle: LoadedGameBundle | null): void {
    this.state = {
      ...this.state,
      bundle,
      currentRoomIndex: 0,
      isPaused: false,
      activeChallenge: null,
      activeObjectNotice: null,
      nearbyObject: null,
      inventory: [],
      selectedInventoryItemId: null,
      isInventoryOpen: false,
      errorMessage: null,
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
    this.state = { ...this.state, isInventoryOpen: open };
    this.notify();
  }

  addTemporaryItem(item: TemporaryInventoryItem): void {
    if (this.state.inventory.some((i) => i.id === item.id)) {
      return;
    }
    this.state = {
      ...this.state,
      inventory: [...this.state.inventory, item],
    };
    this.notify();
  }

  selectInventoryItem(id: string | null): void {
    this.state = { ...this.state, selectedInventoryItemId: id };
    this.notify();
  }

  setError(message: string | null): void {
    this.state = { ...this.state, errorMessage: message };
    this.notify();
  }

  reset(): void {
    this.setBundle(null);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}

export const runtimeState = new RuntimeStateService();
