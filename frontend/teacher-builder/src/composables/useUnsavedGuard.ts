import { onBeforeUnmount, onMounted, type Ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';

export function useUnsavedGuard(isDirty: Ref<boolean>): void {
  const beforeUnload = (event: BeforeUnloadEvent): void => {
    if (isDirty.value) {
      event.preventDefault();
      event.returnValue = '';
    }
  };

  onMounted(() => {
    window.addEventListener('beforeunload', beforeUnload);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', beforeUnload);
  });

  onBeforeRouteLeave(() => {
    if (!isDirty.value) {
      return true;
    }

    return window.confirm('You have unsaved changes. Leave this page without saving?');
  });
}
