import { createMemoryHistory, createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '../stores/authStore';
import type { UserRole } from '../types/api';
import CourseDetailView from '../views/CourseDetailView.vue';
import DashboardView from '../views/DashboardView.vue';
import GamePreviewView from '../views/GamePreviewView.vue';
import GameWorkspaceView from '../views/GameWorkspaceView.vue';
import LoginView from '../views/LoginView.vue';
import RoomEditorView from '../views/RoomEditorView.vue';

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: LoginView,
    meta: { requiresAuth: false },
  },
  {
    path: '/',
    name: 'home',
    component: DashboardView,
    meta: { requiresAuth: true },
  },
  {
    path: '/courses/:courseId',
    name: 'course-detail',
    component: CourseDetailView,
    meta: { requiresAuth: true, roles: ['teacher', 'admin'] satisfies UserRole[] },
  },
  {
    path: '/games/:gameId',
    name: 'game-workspace',
    component: GameWorkspaceView,
    meta: { requiresAuth: true, roles: ['teacher', 'admin'] satisfies UserRole[] },
  },
  {
    path: '/games/:gameId/preview',
    name: 'game-preview',
    component: GamePreviewView,
    meta: { requiresAuth: true, roles: ['teacher', 'admin'] satisfies UserRole[] },
  },
  {
    path: '/games/:gameId/rooms/:roomId',
    name: 'room-editor',
    component: RoomEditorView,
    meta: { requiresAuth: true, roles: ['teacher', 'admin'] satisfies UserRole[] },
  },
];

export function createAppRouter(useMemory = false) {
  const appRouter = createRouter({
    history: useMemory ? createMemoryHistory() : createWebHistory(),
    routes,
  });

  appRouter.beforeEach((to) => {
    const authStore = useAuthStore();
    const requiresAuth = to.meta.requiresAuth !== false;

    if (requiresAuth && !authStore.isAuthenticated.value) {
      return { name: 'login' };
    }

    if (to.name === 'login' && authStore.isAuthenticated.value) {
      return { name: 'home' };
    }

    const allowedRoles = to.meta.roles as UserRole[] | undefined;
    if (allowedRoles && !authStore.hasRole(allowedRoles)) {
      return { name: 'home' };
    }

    return true;
  });

  return appRouter;
}

export const router = createAppRouter(false);
