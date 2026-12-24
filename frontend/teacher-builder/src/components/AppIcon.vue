<script setup lang="ts">
type Icon = 'overview' | 'courses' | 'games' | 'search' | 'arrow' | 'menu' | 'signout' |
  'plus' | 'draft' | 'published' | 'room' | 'lock';
defineProps<{ name: Icon }>();
</script>

<template>
  <svg class="app-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path v-if="name === 'overview'" d="M3 3h7v7H3zM14 3h7v4h-7zM14 11h7v10h-7zM3 14h7v7H3z"/>
    <path v-else-if="name === 'courses'" d="M5 19V5a2 2 0 0 1 2-2h12v16H7a2 2 0 0 0 0 4h12M8 8h7m-7 4h5"/>
    <path v-else-if="name === 'games'" d="M8 7h8a4 4 0 0 1 3.8 2.8l1.3 4.7a2.5 2.5 0 0 1-4.1 2.6L15 15H9l-2 2.1a2.5 2.5 0 0 1-4.1-2.6l1.3-4.7A4 4 0 0 1 8 7Zm0 3v4m-2-2h4m6-1h.01m2 2h.01"/>
    <path v-else-if="name === 'search'" d="M15.5 15.5 21 21m-3-10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"/>
    <path v-else-if="name === 'arrow'" d="M4 12h15m-6-6 6 6-6 6"/>
    <path v-else-if="name === 'menu'" d="M4 6h16M4 12h16M4 18h16"/>
    <path v-else-if="name === 'signout'" d="M11 4H4v16h7m4-4 4-4-4-4m4 4H9"/>
    <path v-else-if="name === 'plus'" d="M12 5v14M5 12h14"/>
    <path v-else-if="name === 'draft'" d="M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 13h8m-8 4h6"/>
    <path v-else-if="name === 'published'" d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13 0 2.7 2.7L16 9"/>
    <path v-else-if="name === 'room'" d="M4 5h16v14H4zM4 14h8v5m0-14v4"/>
    <path v-else-if="name === 'lock'" d="M6 11h12v10H6zM9 11V7a3 3 0 0 1 6 0v4m-3 4v2"/>
  </svg>
</template>

<style scoped>
.app-icon { width: 1.15rem; height: 1.15rem; flex: none; }
</style>
