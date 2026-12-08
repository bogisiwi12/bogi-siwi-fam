<script setup>
import { useFamilyStore } from '@/stores/familyStore'
import { useAuthStore } from '@/stores/authStore'
import { computed, ref, watch } from 'vue'

const store = useFamilyStore()
const auth = useAuthStore()

function localDateString(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const selectedDate = ref(localDateString())
const bibleReference = ref('')
const scripture = ref('')
const reflection = ref('')
const saving = ref(false)
const myReflection = computed(() => store.dailyReflections.find((entry) =>
  entry.authorId === auth.user?.uid && entry.date === selectedDate.value
))
const otherReflections = computed(() => store.dailyReflections
  .filter((entry) => entry.date === selectedDate.value && entry.authorId !== auth.user?.uid)
  .sort((a, b) => a.authorName.localeCompare(b.authorName)))
const recentReflections = computed(() => [...store.dailyReflections]
  .sort((a, b) => b.date.localeCompare(a.date) || b.authorName.localeCompare(a.authorName))
  .slice(0, 12))

watch(myReflection, (entry) => {
  bibleReference.value = entry?.bibleReference || ''
  scripture.value = entry?.scripture || ''
  reflection.value = entry?.reflection || ''
}, { immediate: true })

async function saveReflection() {
  if (!auth.isAuthenticated || saving.value || !bibleReference.value.trim() || !scripture.value.trim() || !reflection.value.trim()) return
  saving.value = true
  try {
    await store.saveDailyReflection(
      selectedDate.value,
      bibleReference.value,
      scripture.value,
      reflection.value
    )
  } finally {
    saving.value = false
  }
}

function formatDate(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  })
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between anim-fade-up">
      <div>
        <h1 class="text-2xl font-extrabold text-gray-800 lg:text-3xl">Daily Reflection 📖</h1>
        <p class="mt-1 text-gray-500">Pause with Scripture and reflect on your day.</p>
      </div>
      <label class="text-xs font-semibold text-gray-500">
        Reflection date
        <input v-model="selectedDate" type="date" :max="localDateString()"
               class="mt-1 block rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
      </label>
    </div>

    <div v-if="!auth.isAuthenticated"
         class="rounded-2xl border border-amber-100 bg-amber-50/70 px-4 py-3 text-sm font-medium text-amber-700">
      Sign in to write and read your family’s daily reflections.
    </div>

    <div v-if="store.error"
         class="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
      {{ store.error }}
    </div>

    <form v-if="auth.isAuthenticated" class="space-y-4 rounded-2xl border border-blue-100 bg-white/90 p-5 shadow-sm sm:p-6" @submit.prevent="saveReflection">
      <div>
        <h2 class="font-bold text-gray-800">{{ myReflection ? 'Your reflection' : selectedDate === localDateString() ? 'Write today’s reflection' : 'Write a reflection' }}</h2>
        <p class="mt-1 text-xs text-gray-400">{{ formatDate(selectedDate) }} · Shared with your family</p>
      </div>

      <div>
        <label for="reflection-reference" class="mb-1.5 block text-xs font-semibold text-gray-600">Bible passage</label>
        <input id="reflection-reference" v-model="bibleReference" maxlength="100" required placeholder="For example, Psalm 23:1–4"
               class="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
      </div>

      <div>
        <label for="reflection-scripture" class="mb-1.5 block text-xs font-semibold text-gray-600">Verse or passage</label>
        <textarea id="reflection-scripture" v-model="scripture" maxlength="3000" required rows="3" placeholder="Write or paste the verse that stood out to you..."
                  class="w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-sm leading-relaxed outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
      </div>

      <div>
        <label for="reflection-notes" class="mb-1.5 block text-xs font-semibold text-gray-600">Reflection on your day</label>
        <textarea id="reflection-notes" v-model="reflection" maxlength="5000" required rows="5" placeholder="What happened today? What did this passage help you notice, feel, or learn?"
                  class="w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-sm leading-relaxed outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
      </div>

      <div class="flex justify-end">
        <button type="submit" :disabled="saving || !bibleReference.trim() || !scripture.trim() || !reflection.trim()"
                class="rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-200/60 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
          {{ saving ? 'Saving…' : myReflection ? 'Update reflection' : 'Save reflection' }}
        </button>
      </div>
    </form>

    <section v-if="auth.isAuthenticated" class="space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="font-bold text-gray-800">Family reflections · {{ formatDate(selectedDate) }}</h2>
        <span class="text-xs text-gray-400">{{ otherReflections.length + (myReflection ? 1 : 0) }} entries</span>
      </div>
      <article v-if="myReflection" class="rounded-2xl border border-cyan-100 bg-cyan-50/50 p-4 sm:p-5">
        <p class="text-xs font-bold uppercase tracking-wide text-cyan-700">You · {{ myReflection.bibleReference }}</p>
        <blockquote class="mt-2 border-l-2 border-cyan-300 pl-3 text-sm italic leading-relaxed text-gray-600">{{ myReflection.scripture }}</blockquote>
        <p class="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{{ myReflection.reflection }}</p>
      </article>
      <article v-for="entry in otherReflections" :key="entry.id" class="rounded-2xl border border-blue-50 bg-white/80 p-4 sm:p-5">
        <p class="text-xs font-bold uppercase tracking-wide text-blue-600">{{ entry.authorName }} · {{ entry.bibleReference }}</p>
        <blockquote class="mt-2 border-l-2 border-blue-200 pl-3 text-sm italic leading-relaxed text-gray-600">{{ entry.scripture }}</blockquote>
        <p class="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{{ entry.reflection }}</p>
      </article>
      <div v-if="!myReflection && !otherReflections.length" class="rounded-2xl border border-dashed border-blue-200 bg-white/60 px-6 py-8 text-center text-sm text-gray-400">
        No reflections for this day yet. Add yours above.
      </div>
    </section>

    <section v-if="auth.isAuthenticated && recentReflections.length" class="space-y-3">
      <h2 class="font-bold text-gray-800">Recent reflections</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <button v-for="entry in recentReflections" :key="entry.id" type="button" @click="selectedDate = entry.date"
                class="rounded-2xl border border-blue-50 bg-white/80 p-4 text-left transition hover:border-blue-200 hover:bg-blue-50/40">
          <span class="block text-xs font-semibold text-gray-400">{{ formatDate(entry.date) }} · {{ entry.authorName }}</span>
          <span class="mt-1 block text-sm font-bold text-blue-700">{{ entry.bibleReference }}</span>
          <span class="mt-1 line-clamp-2 block text-sm text-gray-600">{{ entry.reflection }}</span>
        </button>
      </div>
    </section>
  </div>
</template>
