import { onMounted, onScopeDispose, type Ref } from 'vue';
import { useRouter, type Router } from 'vue-router';
import { useAuthStore } from '../stores/authStore';

const activeForms = new WeakMap<Router, Set<() => boolean>>();

export function confirmDiscardChanges(router: Router, message: string): boolean {
  const auth = useAuthStore();
  auth.checkExpiry();
  const forms = activeForms.get(router);
  if (!auth.isAuthenticated.value || !forms || ![...forms].some((dirty) => dirty())) return true;
  return window.confirm(message);
}

export function useUnsavedGuard(isDirty: Ref<boolean>): void {
  const router = useRouter();
  const auth = useAuthStore();
  const sessionId = auth.sessionId.value;
  const dirty = () => sessionId !== null && auth.sessionId.value === sessionId && isDirty.value;
  const beforeUnload = (event: BeforeUnloadEvent): void => {
    auth.checkExpiry();
    if (dirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  };

  let forms = activeForms.get(router);
  if (!forms) {
    forms = new Set();
    activeForms.set(router, forms);
  }
  forms.add(dirty);
  onMounted(() => {
    window.addEventListener('beforeunload', beforeUnload);
  });
  onScopeDispose(() => {
    forms.delete(dirty);
    window.removeEventListener('beforeunload', beforeUnload);
  });
}
