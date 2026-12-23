<template>
  <aside
    v-if="open"
    class="nimi-doctor-drawer"
    aria-label="AI Mod Compatibility and Load-Order Doctor"
  >
    <header class="nimi-doctor-drawer__header">
      <div class="nimi-doctor-drawer__title">
        <i class="fas fa-stethoscope"></i>
        <span>AI Mod Doctor</span>
      </div>
      <button
        type="button"
        class="nimi-doctor-drawer__close"
        aria-label="Close AI Mod Doctor"
        @click="$emit('close')"
      >
        <i class="fas fa-times"></i>
      </button>
    </header>

    <div class="nimi-doctor-drawer__body">
      <div class="nimi-doctor-drawer__meta">
        <div>
          <strong>{{ activeGameName }}</strong> · Profile: <code>{{ activeProfileName }}</code>
        </div>
        <div class="nimi-doctor-drawer__counts">
          {{ modEntries.length }} mod(s) ({{ enabledCount }} enabled)
        </div>
      </div>

      <div class="nimi-doctor-drawer__slot-row">
        <span>Model slot</span>
        <nimi-model-pill :slot-id="MOD_DOCTOR_SLOT_ID"></nimi-model-pill>
      </div>

      <form class="nimi-doctor-drawer__form" @submit.prevent="onAnalyze">
        <textarea
          v-model="question"
          rows="3"
          class="textarea is-small"
          placeholder="Ask about missing dependencies, BepInEx load-order conflicts, or disabled prerequisites..."
        ></textarea>
        <button
          type="submit"
          class="button is-small is-info is-fullwidth"
          :disabled="busy || !question.trim()"
        >
          {{ busy ? 'Analyzing profile...' : 'Diagnose Active Profile' }}
        </button>
      </form>

      <div v-if="notice" class="notification is-warning is-light is-size-7 p-2 mt-2">
        {{ notice }}
      </div>

      <div v-if="entries.length > 0" class="nimi-doctor-drawer__history">
        <article
          v-for="entry in entries"
          :key="entry.id"
          class="nimi-doctor-drawer__card"
        >
          <p class="nimi-doctor-drawer__prompt">“{{ entry.question }}”</p>
          <p class="nimi-doctor-drawer__summary">{{ entry.report.summary }}</p>
          <ul v-if="entry.report.findings.length" class="nimi-doctor-drawer__list">
            <li v-for="(item, idx) in entry.report.findings" :key="`f-${idx}`">
              <strong>Finding:</strong> {{ item }}
            </li>
          </ul>
          <ul v-if="entry.report.recommendations.length" class="nimi-doctor-drawer__list">
            <li v-for="(item, idx) in entry.report.recommendations" :key="`r-${idx}`">
              <strong>Fix:</strong> {{ item }}
            </li>
          </ul>
        </article>
      </div>
    </div>
  </aside>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { getStore } from '../providers/generic/store/StoreProvider';
import type { State } from '../store';
import {
  MOD_DOCTOR_SLOT_ID,
  runModDoctorAnalysis,
  type ModDoctorReport,
  type ModSnapshotEntry,
} from '../nimi/mod-doctor';
import { startPassiveNimiLifecycleObserver } from '../nimi/runtime';

interface DoctorHistoryItem {
  readonly id: string;
  readonly question: string;
  readonly report: ModDoctorReport;
}

defineProps<{
  open: boolean;
}>();

defineEmits<{
  (e: 'close'): void;
}>();

const store = getStore<State>();
const question = ref('Check my active profile for missing dependencies, disabled prerequisites, and load-order issues.');
const busy = ref(false);
const notice = ref<string | null>(null);
const entries = ref<DoctorHistoryItem[]>([]);

const activeGameName = computed(() => store.state.activeGame?.displayName || 'No Game Selected');
const activeProfileName = computed(() => {
  try {
    return store.getters['profile/activeProfile']?.getProfileName?.() || 'Default';
  } catch {
    return 'Default';
  }
});

const modEntries = computed<ModSnapshotEntry[]>(() => {
  const rawList = store.state.profile?.modList || [];
  return rawList.map((mod) => ({
    name: mod.getName(),
    version: mod.getVersionNumber().toString(),
    enabled: mod.isEnabled(),
    dependencies: mod.getDependencies(),
  }));
});

const enabledCount = computed(() => modEntries.value.filter((mod) => mod.enabled).length);

let stopObserver: (() => void) | null = null;

onMounted(() => {
  stopObserver = startPassiveNimiLifecycleObserver({
    onSessionReset: () => {
      // Clear account-bound private AI diagnostic history ONLY; local OS mod profiles remain untouched.
      entries.value = [];
      notice.value = null;
    },
  });
});

onBeforeUnmount(() => {
  stopObserver?.();
  stopObserver = null;
});

async function onAnalyze() {
  if (busy.value) return;
  const trimmed = question.value.trim();
  if (!trimmed) return;

  busy.value = true;
  notice.value = null;
  try {
    const result = await runModDoctorAnalysis(trimmed, {
      gameName: activeGameName.value,
      profileName: activeProfileName.value,
      mods: modEntries.value,
    });
    if (result.status === 'ok') {
      entries.value = [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          question: trimmed,
          report: result.report,
        },
        ...entries.value,
      ].slice(0, 10);
    } else if (result.status === 'connection-required') {
      if (!result.prompted) {
        notice.value = 'Connect Nimi in Nimi Center to run AI Mod Doctor diagnostics.';
      }
    } else if (result.status === 'error') {
      notice.value = result.message;
    }
  } finally {
    busy.value = false;
  }
}
</script>

<style lang="scss" scoped>
.nimi-doctor-drawer {
  position: fixed;
  top: 12px;
  right: 12px;
  bottom: 44px;
  width: 360px;
  max-width: calc(100vw - 24px);
  z-index: 40;
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  border: 1px solid var(--border, #3a3f4b);
  background: var(--background, #1d2028);
  color: var(--text, #f0f2f5);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
  overflow: hidden;
}

.nimi-doctor-drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.65rem 0.85rem;
  border-bottom: 1px solid var(--border, #3a3f4b);
  font-weight: 600;
  font-size: 0.9rem;
}

.nimi-doctor-drawer__title {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.nimi-doctor-drawer__close {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0.2rem 0.35rem;
}

.nimi-doctor-drawer__body {
  flex: 1;
  overflow-y: auto;
  padding: 0.75rem 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  font-size: 0.8rem;
}

.nimi-doctor-drawer__meta {
  padding: 0.5rem 0.65rem;
  border-radius: 6px;
  background: rgba(127, 127, 127, 0.12);
}

.nimi-doctor-drawer__counts {
  opacity: 0.8;
  font-size: 0.75rem;
  margin-top: 0.2rem;
}

.nimi-doctor-drawer__slot-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.nimi-doctor-drawer__form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.nimi-doctor-drawer__history {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.nimi-doctor-drawer__card {
  padding: 0.6rem 0.7rem;
  border-radius: 6px;
  border: 1px solid var(--border, #3a3f4b);
  background: rgba(127, 127, 127, 0.08);
}

.nimi-doctor-drawer__prompt {
  opacity: 0.75;
  font-size: 0.75rem;
  margin-bottom: 0.3rem;
}

.nimi-doctor-drawer__summary {
  margin-bottom: 0.4rem;
  line-height: 1.4;
}

.nimi-doctor-drawer__list {
  margin: 0.25rem 0 0 1rem;
  list-style: disc;
  font-size: 0.75rem;
}
</style>
