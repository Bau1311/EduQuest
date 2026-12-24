<script setup lang="ts">
import type { ChallengeType } from '../types/api';
import AppIcon from './AppIcon.vue';

const challengeTypes = {
  multiple_choice: 'Multiple choice',
  text_answer: 'Text answer',
  code_cipher: 'Code or cipher',
  sequence_order: 'Sequence order',
  item_interaction: 'Item interaction',
} satisfies Record<ChallengeType, string>;
</script>

<template>
  <section class="card challenge-card">
    <div class="title-wrap">
      <AppIcon name="lock" />
      <h2>Challenges</h2>
    </div>
    <p class="note">Challenge authoring is unavailable until the API can protect existing answers.</p>
    <details>
      <summary>Authoring fields preview</summary>
      <fieldset disabled>
        <legend class="visually-hidden">Challenge metadata</legend>
        <label class="field"><span>Title</span><input type="text" /></label>
        <label class="field">
          <span>Type</span>
          <select>
            <option v-for="(label, code) in challengeTypes" :key="code" :value="code">{{ label }}</option>
          </select>
        </label>
        <label class="field"><span>Description</span><textarea rows="2" /></label>
      </fieldset>
    </details>
  </section>
</template>

<style scoped>
.challenge-card .note { margin: .6rem 0 .8rem; }
.challenge-card .title-wrap { color: var(--accent-hover); }
summary { cursor: pointer; color: var(--accent-hover); font-weight: 650; font-size: .85rem; }
fieldset { margin: .6rem 0 0; padding: .7rem 0 0; border: 0; min-width: 0; }
fieldset .field:last-child { margin-bottom: 0; }
</style>
