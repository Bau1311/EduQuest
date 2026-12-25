<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { confirmDiscardChanges } from '../composables/useUnsavedGuard';
import { vi } from '../i18n';
import { useAuthStore } from '../stores/authStore';
import AppIcon from './AppIcon.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const user = computed(() => authStore.state.user);
const canAuthor = computed(() => authStore.hasRole(['teacher', 'admin']));
const menuOpen = ref(false);
const menuButton = ref<HTMLButtonElement | null>(null);
const sections = [
  { name: 'home', label: vi.nav.overview, icon: 'overview', routes: ['home'] },
  { name: 'courses', label: vi.nav.courses, icon: 'courses', routes: ['courses', 'course-detail'] },
  { name: 'templates', label: 'Thư viện mẫu', icon: 'draft', routes: ['templates'] },
  { name: 'maps', label: 'Thư viện bản đồ', icon: 'room', routes: ['maps'] },
  { name: 'games', label: vi.nav.games, icon: 'games', routes: ['games', 'game-workspace', 'room-editor', 'game-preview'] },
] as const;
const currentSection = computed(() => sections.find((section) =>
  section.routes.some((name) => name === route.name),
));
const initials = computed(() => (user.value?.name ?? '').trim().split(/\s+/)
  .filter(Boolean).slice(0, 2).map((name) => name.charAt(0).toUpperCase()).join(''));

watch(() => route.path, () => { menuOpen.value = false; });

function closeMenu(): void {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  menuButton.value?.focus();
}

async function handleLogout(): Promise<void> {
  if (!confirmDiscardChanges(router, vi.nav.signOutConfirm)) return;
  await authStore.logout();
}
</script>

<template>
  <div class="app-layout" @keydown.esc="closeMenu">
    <a class="skip-link" href="#workspace-content">{{ vi.common.skipToContent }}</a>

    <header class="topbar">
      <button v-if="canAuthor" ref="menuButton" type="button" class="icon-button menu-toggle"
        :aria-label="vi.nav.workspaceNavigation" aria-controls="workspace-navigation" :aria-expanded="menuOpen"
        @click="menuOpen = !menuOpen">
        <AppIcon name="menu" />
      </button>
      <p class="topbar-title">{{ currentSection?.label ?? vi.brand.subtitle }}</p>
      <div class="account">
        <span v-if="initials" class="avatar" aria-hidden="true">{{ initials }}</span>
        <div v-if="user" class="account-label">
          <strong>{{ user.name }}</strong>
          <span>{{ vi.roles[user.role] ?? user.role }}</span>
        </div>
        <button type="button" class="icon-button" :aria-label="vi.nav.signOut" :title="vi.nav.signOut" @click="handleLogout">
          <AppIcon name="signout" />
        </button>
      </div>
    </header>

    <aside id="workspace-navigation" class="sidebar" :class="{ 'menu-open': menuOpen }">
      <RouterLink to="/" class="brand">
        <span class="brand-mark" aria-hidden="true">E</span>
        <span><strong>{{ vi.brand.name }}</strong><small>{{ vi.brand.subtitle }}</small></span>
      </RouterLink>
      <nav v-if="canAuthor" :aria-label="vi.nav.workspace">
        <RouterLink v-for="item in sections" :key="item.name" :to="{ name: item.name }"
          class="nav-link" :class="{ 'is-current': currentSection?.name === item.name }"
          :aria-current="route.name === item.name ? 'page' : currentSection?.name === item.name ? 'location' : undefined">
          <AppIcon :name="item.icon" />
          {{ item.label }}
        </RouterLink>
      </nav>
    </aside>

    <main id="workspace-content" class="workspace-content" tabindex="-1">
      <slot />
    </main>
  </div>
</template>

<style scoped>
.app-layout {
  display: grid;
  min-height: 100dvh;
  grid-template-columns: 14rem minmax(0, 1fr);
  grid-template-rows: 4.4rem 1fr;
  grid-template-areas: "side header" "side content";
}
.skip-link {
  position: fixed;
  left: 1rem;
  top: 1rem;
  z-index: 20;
  color: white;
  background: var(--accent);
  border-radius: var(--radius-sm);
  padding: .65rem 1rem;
  transform: translateY(-180%);
}
.skip-link:focus { transform: none; }
.topbar {
  grid-area: header;
  display: flex;
  align-items: center;
  gap: .75rem;
  padding: 0 clamp(1rem, 3vw, 2rem);
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}
.topbar-title { color: var(--muted); font-size: .875rem; font-weight: 650; }
.account { display: flex; align-items: center; gap: .7rem; margin-left: auto; }
.account-label { display: grid; font-size: .85rem; line-height: 1.2; }
.account-label span { color: var(--muted); margin-top: .2rem; text-transform: capitalize; }
.avatar {
  width: 2.15rem;
  height: 2.15rem;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--accent-hover);
  background: var(--accent-soft);
  font-size: .75rem;
  font-weight: 750;
}
.sidebar { grid-area: side; padding: 1.4rem .88rem; background: var(--rail); color: white; }
.brand {
  display: flex;
  align-items: center;
  gap: .65rem;
  padding: 0 .45rem;
  margin-bottom: 2.3rem;
  color: white;
  text-decoration: none;
  line-height: 1.25;
}
.brand strong { display: block; font-size: 1.16rem; letter-spacing: -.035em; }
.brand small { color: var(--rail-muted); font-size: .73rem; }
.brand-mark {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: .72rem;
  color: white;
  background: #6354ee;
  font-weight: 800;
  font-size: 1.25rem;
}
.sidebar nav { display: grid; gap: .35rem; }
.nav-link {
  display: flex;
  align-items: center;
  gap: .72rem;
  min-height: 2.75rem;
  padding: .6rem .75rem;
  border-radius: var(--radius-sm);
  border-left: 2px solid transparent;
  text-decoration: none;
  color: var(--rail-muted);
  font-weight: 650;
  font-size: .9rem;
}
.nav-link:hover, .nav-link.is-current { background: #2b2948; color: white; }
.nav-link.is-current { border-left-color: #a096ff; }
.sidebar :focus-visible { outline-color: #b6afff; }
.workspace-content {
  grid-area: content;
  width: 100%;
  max-width: 92rem;
  margin-inline: auto;
  padding: clamp(1rem, 3vw, 2rem);
}
.menu-toggle { display: none; }
@media (max-width: 760px) {
  .app-layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 3.75rem auto 1fr;
    grid-template-areas: "header" "side" "content";
  }
  .menu-toggle { display: inline-flex; }
  .sidebar { display: none; padding: .75rem 1rem; }
  .sidebar.menu-open { display: block; }
  .brand { margin-bottom: .75rem; }
  .account-label { display: none; }
}
</style>
