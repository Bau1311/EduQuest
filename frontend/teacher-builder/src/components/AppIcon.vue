<script setup lang="ts">
import type { GameObjectType } from '../types/api';

type Icon = 'overview' | 'courses' | 'games' | 'search' | 'arrow' | 'menu' | 'signout' |
  'plus' | 'draft' | 'published' | 'room' | 'lock' | GameObjectType;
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
    <path v-else-if="name === 'door'" d="M5 21h14M7 21V3h10v18m-3-9h.1"/>
    <path v-else-if="name === 'chest'" d="M3 9h18v10H3zM3 9c0-3 2-4 4-4h10c2 0 4 1 4 4M3 13h18m-10 0v2h2v-2"/>
    <path v-else-if="name === 'key'" d="M4 10a4.5 4.5 0 1 0 8.8 1.5L21 11v3h-3v3h-3v-3h-2.2A4.5 4.5 0 0 0 4 10Z"/>
    <path v-else-if="name === 'note'" d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>
    <path v-else-if="name === 'book'" d="M12 6C9 4 6 4 3 5v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v13"/>
    <path v-else-if="name === 'switch'" d="M7 8h10a4 4 0 1 1 0 8H7a4 4 0 0 1 0-8Zm3 4a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z"/>
    <path v-else-if="name === 'npc'" d="M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-9 13v-2a6 6 0 0 1 12 0v2"/>
    <path v-else-if="name === 'terminal'" d="M3 4h18v13H3zm5 5 2 2-2 2m5 0h3M8 21h8m-4-4v4"/>
    <path v-else-if="name === 'prop'" d="m12 3 8 4v10l-8 4-8-4V7zm-8 4 8 4 8-4m-8 4v10"/>
  </svg>
</template>

<style scoped>
.app-icon { width: 1.15rem; height: 1.15rem; flex: none; }
</style>
