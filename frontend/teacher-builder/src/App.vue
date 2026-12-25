<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import { useAuthStore } from './stores/authStore';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const { isAuthenticated, sessionId, checkExpiry } = authStore;

watch(() => route.path, () => {
  if (isAuthenticated.value) document.getElementById('workspace-content')?.focus();
}, { flush: 'post' });

watch(
  isAuthenticated,
  (authenticated) => {
    if (!authenticated && router.currentRoute.value.meta.requiresAuth !== false) {
      void router.replace({ name: 'login' });
    }
  },
);

onMounted(() => {
  window.addEventListener('focus', checkExpiry);
  document.addEventListener('visibilitychange', checkExpiry);
});
onUnmounted(() => {
  window.removeEventListener('focus', checkExpiry);
  document.removeEventListener('visibilitychange', checkExpiry);
});
</script>

<template>
  <div>
    <RouterView
      v-if="route.meta.requiresAuth === false || isAuthenticated"
      :key="sessionId ?? 'public'"
    />
  </div>
</template>
