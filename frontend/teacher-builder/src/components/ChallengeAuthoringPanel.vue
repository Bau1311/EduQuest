<script setup lang="ts">
import type { ChallengeType } from '../types/api';
import AppIcon from './AppIcon.vue';
import FormField from './FormField.vue';

defineProps<{
  feedback?: { kind: 'loading' | 'error'; message: string };
  fieldErrors?: { title?: string; type?: string; description?: string };
}>();

const challengeTypes = {
  multiple_choice: 'Multiple choice',
  text_answer: 'Text answer',
  code_cipher: 'Code or cipher',
  sequence_order: 'Sequence order',
  item_interaction: 'Item interaction',
} satisfies Record<ChallengeType, string>;
</script>

<template>
  <section class="card challenge-card" aria-labelledby="challenge-authoring-heading" :aria-busy="feedback?.kind === 'loading' || undefined">
    <header class="section-header">
      <div>
        <h2 id="challenge-authoring-heading">Challenges</h2>
        <p class="note">Challenge authoring is unavailable until safe author responses are approved and available.</p>
      </div>
      <span class="challenge-gate"><AppIcon name="lock" /> CR-01 pending</span>
    </header>
    <slot name="navigator" />
    <slot name="feedback">
      <p v-if="feedback" :class="feedback.kind === 'error' ? 'error-banner' : 'meta-text'"
        :role="feedback.kind === 'error' ? 'alert' : 'status'">{{ feedback.message }}</p>
    </slot>
    <details>
      <summary>View metadata fields</summary>
      <slot name="metadata" :types="challengeTypes">
        <fieldset disabled>
          <legend class="visually-hidden">Challenge metadata preview</legend>
          <div class="form-grid">
            <FormField v-slot="{ input }" label="Title" :error="fieldErrors?.title">
              <input v-bind="input" type="text" />
            </FormField>
            <FormField v-slot="{ input }" label="Type" :error="fieldErrors?.type">
              <select v-bind="input">
                <option value="">Select a type</option>
                <option v-for="(label, code) in challengeTypes" :key="code" :value="code">{{ label }}</option>
              </select>
            </FormField>
          </div>
          <FormField v-slot="{ input }" label="Description" :error="fieldErrors?.description">
            <textarea v-bind="input" rows="2" />
          </FormField>
        </fieldset>
      </slot>
    </details>
  </section>
</template>

<style scoped>
.challenge-card .note { margin-top: .4rem; }
.challenge-gate {
  display: inline-flex;
  align-items: center;
  gap: .35rem;
  padding: .3rem .55rem;
  color: var(--warning-ink);
  background: var(--warning-soft);
  border-radius: var(--radius-sm);
  font-size: .78rem;
  font-weight: 650;
}
summary { cursor: pointer; color: var(--accent-hover); font-weight: 650; font-size: .85rem; }
fieldset { margin: .6rem 0 0; padding: .7rem 0 0; border: 0; min-width: 0; }
fieldset .field:last-child { margin-bottom: 0; }
</style>
