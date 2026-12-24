<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { confirmDiscardChanges } from '../composables/useUnsavedGuard';
import { useAuthStore } from '../stores/authStore';

const router = useRouter();
const authStore = useAuthStore();

const user = computed(() => authStore.state.user);

async function handleLogout(): Promise<void> {
  if (!confirmDiscardChanges(router, 'Sign out and discard your unsaved changes?')) return;
  await authStore.logout();
}
</script>

<template>
  <div class="layout">
    <header class="topbar">
      <div class="topbar-left">
        <RouterLink to="/" class="brand">EduQuest Teacher Builder</RouterLink>
      </div>
      <div class="topbar-right">
        <span v-if="user" class="user-pill">{{ user.name }} ({{ user.role }})</span>
        <button type="button" class="btn-outline" @click="handleLogout">Sign Out</button>
      </div>
    </header>
    <main class="container">
      <slot />
    </main>
  </div>
</template>

<style scoped>
.layout {
  min-height: 100vh;
  background: #f8fafc;
  color: #0f172a;
  font-family: system-ui, -apple-system, sans-serif;
}
.topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.85rem 1.5rem;
  background: #0f172a;
  color: #f8fafc;
}
.brand {
  color: #f8fafc;
  font-weight: 700;
  font-size: 1.05rem;
  text-decoration: none;
}
.topbar-right {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}
.user-pill {
  font-size: 0.875rem;
  color: #cbd5e1;
}
.btn-outline {
  padding: 0.4rem 0.8rem;
  border: 1px solid #475569;
  background: transparent;
  color: #f8fafc;
  border-radius: 6px;
  cursor: pointer;
}
.container {
  max-width: 1120px;
  margin: 0 auto;
  padding: 1.5rem;
}
</style>
