<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ApiClientError } from '../api/client';
import { useAuthStore } from '../stores/authStore';

const router = useRouter();
const authStore = useAuthStore();

const email = ref('');
const password = ref('');
const errorMessage = ref<string | null>(authStore.state.sessionMessage);
const fieldErrors = ref<Record<string, string[]>>({});
const isSubmitting = ref(false);

async function handleSubmit(): Promise<void> {
  if (isSubmitting.value) return;
  errorMessage.value = null;
  fieldErrors.value = {};

  if (!email.value.trim() || !password.value) {
    errorMessage.value = 'Email and password are required.';
    return;
  }

  isSubmitting.value = true;
  try {
    await authStore.login(email.value, password.value);
    password.value = '';
    await router.push({ name: 'home' });
  } catch (err) {
    errorMessage.value =
      err instanceof ApiClientError ? err.message : 'Unable to sign in.';
    if (err instanceof ApiClientError && err.status === 422) fieldErrors.value = err.fieldErrors;
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <section class="login-card">
    <h1>EduQuest — Teacher Builder</h1>
    <p v-if="errorMessage" role="alert" class="error-banner">{{ errorMessage }}</p>
    <form @submit.prevent="handleSubmit">
      <label class="field">
        <span>Email</span>
        <input v-model="email" type="email" autocomplete="username" :disabled="isSubmitting" />
        <small v-if="fieldErrors.email">{{ fieldErrors.email[0] }}</small>
      </label>
      <label class="field">
        <span>Password</span>
        <input v-model="password" type="password" autocomplete="current-password" :disabled="isSubmitting" />
        <small v-if="fieldErrors.password">{{ fieldErrors.password[0] }}</small>
      </label>
      <button type="submit" :disabled="isSubmitting">
        {{ isSubmitting ? 'Signing in...' : 'Sign In' }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.login-card {
  max-width: 400px;
  margin: 4rem auto;
  padding: 2rem;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-family: system-ui, sans-serif;
}
.field {
  display: block;
  margin-bottom: 1rem;
}
.field input {
  width: 100%;
  padding: 0.5rem;
  margin-top: 0.25rem;
  box-sizing: border-box;
}
.error-banner {
  padding: 0.6rem;
  background: #fee2e2;
  color: #991b1b;
  border-radius: 4px;
}
</style>
