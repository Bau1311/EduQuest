<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { confirmDiscardChanges } from '../composables/useUnsavedGuard';
import { useAuthStore } from '../stores/authStore';

const router = useRouter();
const authStore = useAuthStore();

const user = computed(() => authStore.state.user);
const canAccessTeacherTools = computed(() => authStore.hasRole(['teacher', 'admin']));
const canAccessAdminTools = computed(() => authStore.hasRole(['admin']));

async function handleLogout(): Promise<void> {
  if (!confirmDiscardChanges(router, 'Sign out and discard your unsaved changes?')) return;
  await authStore.logout();
}
</script>

<template>
  <section class="shell-card">
    <header class="header">
      <div>
        <h1>EduQuest Teacher Builder</h1>
        <p v-if="user">Signed in as {{ user.name }} ({{ user.role }})</p>
      </div>
      <button type="button" @click="handleLogout">Sign Out</button>
    </header>

    <nav aria-label="Role Navigation" class="nav-links">
      <span v-if="canAccessTeacherTools" data-testid="nav-teacher">Authoring Workspace</span>
      <span v-if="canAccessAdminTools" data-testid="nav-admin">User Administration</span>
      <span v-if="!canAccessTeacherTools" data-testid="nav-restricted">
        Student accounts do not have Teacher Builder authoring access.
      </span>
    </nav>
  </section>
</template>

<style scoped>
.shell-card {
  max-width: 720px;
  margin: 3rem auto;
  padding: 2rem;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-family: system-ui, sans-serif;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.nav-links {
  display: flex;
  gap: 1rem;
  margin-top: 1.5rem;
}
</style>
