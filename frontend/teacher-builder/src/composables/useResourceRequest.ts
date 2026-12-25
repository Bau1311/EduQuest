import { computed, onScopeDispose, ref, shallowRef, watch, type ComputedRef } from 'vue';
import { ApiClientError } from '../api/client';
import { useAuthStore } from '../stores/authStore';

interface ResourceScope<Identity> {
  identity: Identity;
  signal: AbortSignal;
}

interface MutationContext<Identity, Data> extends ResourceScope<Identity> {
  data: Data;
}

export function routeId(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function requestMessage(error: unknown, fallback: string): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

export function validationErrors(error: unknown): Record<string, string[]> {
  return error instanceof ApiClientError && error.status === 422 ? error.fieldErrors : {};
}

/** Own the resource snapshot and serialize writes for the current route identity. */
export function useResourceRequest<Identity, Data>(
  identity: ComputedRef<Identity | null>,
  options: {
    load: (identity: Identity, signal: AbortSignal) => Promise<Data>;
    invalidMessage?: string;
    loadMessage: string;
    reset?: () => void;
    loaded?: (data: Data, previous: Data | null) => void;
  },
) {
  const { sessionId } = useAuthStore();
  const owningSession = sessionId.value;
  const data = shallowRef<Data | null>(null);
  const loading = ref(false);
  const loadError = ref<string | null>(null);
  const loadErrorStatus = ref<number | null>(null);
  const accessLost = computed(() => loadErrorStatus.value === 401 ||
    loadErrorStatus.value === 403 || loadErrorStatus.value === 404);
  const pending = ref<string | null>(null);
  const canMutate = computed(() => data.value !== null && !loading.value && !loadError.value && !pending.value);
  let scope: ResourceScope<Identity> | null = null;
  let scopeController: AbortController | undefined;
  let readController: AbortController | undefined;

  async function read(current: ResourceScope<Identity>): Promise<void> {
    readController?.abort();
    const controller = new AbortController();
    readController = controller;
    const isCurrent = () => scope === current && readController === controller;
    loading.value = true;
    loadError.value = null;

    try {
      const result = await options.load(current.identity, controller.signal);
      if (!isCurrent()) return;
      options.loaded?.(result, data.value);
      data.value = result;
      loadErrorStatus.value = null;
    } catch (error) {
      if (isCurrent()) {
        loadError.value = requestMessage(error, options.loadMessage);
        loadErrorStatus.value = error instanceof ApiClientError ? error.status : null;
      }
    } finally {
      controller.abort();
      if (isCurrent()) {
        readController = undefined;
        loading.value = false;
      }
    }
  }

  function reload(): void {
    if (scope && !pending.value) void read(scope);
  }

  async function mutate<Result>(
    action: string,
    execute: (context: MutationContext<Identity, Data>) => Promise<Result>,
    success: (result: Result, snapshot: Data) => void,
    failure: (error: unknown) => void,
    reconcileValidation = false,
  ): Promise<void> {
    if (!scope || data.value === null || !canMutate.value) return;
    const current = scope;
    const snapshot = data.value;
    pending.value = action;

    try {
      const result = await execute({ ...current, data: snapshot });
      if (scope === current) success(result, snapshot);
    } catch (error) {
      if (scope !== current) return;
      failure(error);
      // A failed response or a network error can leave the authoritative state uncertain.
      const rejectedInput = error instanceof ApiClientError && error.status === 422 &&
        (error.code === 'VALIDATION_ERROR' || Object.keys(error.fieldErrors).length > 0);
      const missingSession = error instanceof ApiClientError && error.status === 401;
      if (!missingSession && (!rejectedInput || reconcileValidation)) await read(current);
    } finally {
      if (scope === current) pending.value = null;
    }
  }

  function leaveScope(): void {
    scope = null;
    scopeController?.abort();
    readController?.abort();
    readController = undefined;
  }

  watch([identity, sessionId], ([next, session]) => {
    leaveScope();
    data.value = null;
    pending.value = null;
    loading.value = false;
    loadError.value = null;
    loadErrorStatus.value = null;
    options.reset?.();
    if (session === null || session !== owningSession) return;
    if (next === null) {
      loadError.value = options.invalidMessage ?? null;
      return;
    }
    scopeController = new AbortController();
    scope = { identity: next, signal: scopeController.signal };
    void read(scope);
  }, { immediate: true, flush: 'sync' });

  onScopeDispose(leaveScope);
  return { data, loading, loadError, accessLost, pending, canMutate, reload, mutate };
}
