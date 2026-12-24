<script setup lang="ts">
import { watch } from 'vue';
import { RouterView, useRouter } from 'vue-router';
import { useAuthStore } from './stores/authStore';

const router = useRouter();
const authStore = useAuthStore();

watch(
  () => authStore.isAuthenticated.value,
  (authenticated) => {
    if (!authenticated && router.currentRoute.value.meta.requiresAuth !== false) {
      void router.push({ name: 'login' });
    }
  },
);
</script>

<template>
  <main>
    <RouterView />
  </main>
</template>
