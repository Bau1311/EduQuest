<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ApiClientError } from '../api/client';
import FormField from '../components/FormField.vue';
import { vi } from '../i18n';
import { useAuthStore } from '../stores/authStore';

const router = useRouter();
const authStore = useAuthStore();

const email = ref('');
const password = ref('');
const errorMessage = ref<string | null>(authStore.state.sessionMessage);
const fieldErrors = ref<Record<string, string[]>>({});
const isSubmitting = ref(false);
const showPassword = ref(false);

async function handleSubmit(): Promise<void> {
  if (isSubmitting.value) return;
  errorMessage.value = null;
  fieldErrors.value = {};

  if (!email.value.trim() || !password.value) {
    fieldErrors.value = {
      email: !email.value.trim() ? [vi.auth.enterEmail] : [],
      password: !password.value ? [vi.auth.enterPassword] : [],
    };
    return;
  }

  isSubmitting.value = true;
  try {
    await authStore.login(email.value, password.value);
    password.value = '';
    await router.push({ name: 'home' });
  } catch (err) {
    errorMessage.value =
      err instanceof ApiClientError ? err.message : vi.auth.unableToSignIn;
    if (err instanceof ApiClientError && err.status === 422) fieldErrors.value = err.fieldErrors;
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <main class="login-page">
  <section class="login-card" aria-labelledby="login-title">
    <div class="login-brand"><span aria-hidden="true">E</span> {{ vi.brand.loginTitle }}</div>
    <h1 id="login-title">{{ vi.auth.signInHeading }}</h1>
    <p class="subtitle">{{ vi.auth.signInSubtitle }}</p>
    <p v-if="errorMessage" role="alert" class="error-banner">{{ errorMessage }}</p>
    <form @submit.prevent="handleSubmit">
      <FormField v-slot="{ input }" :label="vi.auth.email" :error="fieldErrors.email?.[0]">
        <input v-bind="input" v-model="email" type="email" autocomplete="username" :disabled="isSubmitting" />
      </FormField>
      <FormField v-slot="{ input }" :label="vi.auth.password" :error="fieldErrors.password?.[0]">
        <div class="password-control">
          <input v-bind="input" v-model="password" :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password" :disabled="isSubmitting" />
          <button type="button" class="btn-secondary" :disabled="isSubmitting"
            :aria-label="showPassword ? vi.auth.hidePassword : vi.auth.showPassword" @click="showPassword = !showPassword">
            {{ showPassword ? vi.auth.hide : vi.auth.show }}
          </button>
        </div>
      </FormField>
      <button type="submit" class="btn-primary" :disabled="isSubmitting">
        {{ isSubmitting ? vi.auth.signingIn : vi.auth.signIn }}
      </button>
    </form>
  </section>
  </main>
</template>

<style scoped>
.login-page {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: radial-gradient(ellipse at 12% 12%, #e7e0ff 0%, transparent 48%), var(--page);
}
.login-card {
  width: min(100%, 27rem);
  padding: clamp(1.15rem, 4vw, 2rem);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: 0 14px 60px #24234b10;
}
.login-brand { display: flex; align-items: center; gap: .65rem; font-weight: 650; margin-bottom: 1.65rem; }
.login-brand span { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: .65rem; background: var(--accent); color: white; }
.login-card form { margin-top: 1.4rem; }
.login-card form button[type="submit"] { width: 100%; }
.password-control { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-2); }
</style>
