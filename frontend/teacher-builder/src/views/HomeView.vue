<script setup lang="ts">
interface AppInfo {
  title: string;
  phase: string;
}

const info: AppInfo = {
  title: 'EduQuest Teacher Builder',
  phase: 'Phase 1 — Application Shell',
};
</script>

<template>
  <section class="shell-card">
    <h1>{{ info.title }}</h1>
    <p>{{ info.phase }}</p>
  </section>
</template>

<style scoped>
.shell-card {
  max-width: 640px;
  margin: 3rem auto;
  padding: 2rem;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-family: system-ui, sans-serif;
}
</style>
