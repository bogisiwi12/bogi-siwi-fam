<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHolidayStore } from '@/stores/holidayStore'
import { useAuthStore } from '@/stores/authStore'

const store = useHolidayStore()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const selectedTripId = ref('')
const newItem = ref('')
const canManage = computed(() => auth.isAdmin || auth.isParent)
const selectedTrip = computed(() => store.trips.find((trip) => trip.id === selectedTripId.value) || null)
const autoItems = computed(() => {
  const seen = new Map()
  for (const [dayId, activities] of Object.entries(store.activitiesByDay)) {
    const day = store.days.find((entry) => entry.id === dayId)
    for (const activity of activities) {
      for (const name of activity.itemsNeeded || []) {
        const key = name.trim().toLocaleLowerCase()
        if (!key) continue
        if (!seen.has(key)) seen.set(key, { name: name.trim(), source: activity.title, date: day?.date || '' })
        else {
          const current = seen.get(key)
          if (!current.source.includes(activity.title)) current.source += `, ${activity.title}`
        }
      }
    }
  }
  return [...seen.entries()].map(([key, data]) => ({
    ...data,
    id: `auto_${encodeURIComponent(key).replaceAll('%', '_').slice(0, 90)}`,
    checked: Boolean(store.packingItems.find((item) => item.id === `auto_${encodeURIComponent(key).replaceAll('%', '_').slice(0, 90)}`)?.checked)
  }))
})
const customItems = computed(() => store.packingItems.filter((item) => !item.id.startsWith('auto_')))
const completedCount = computed(() => autoItems.value.filter((item) => item.checked).length + customItems.value.filter((item) => item.checked).length)
const totalCount = computed(() => autoItems.value.length + customItems.value.length)

function chooseTrip(id) {
  selectedTripId.value = id
  if (id) {
    store.watchTrip(id)
    router.replace({ query: { trip: id } })
  } else {
    store.clearTrip()
    router.replace({ query: {} })
  }
}

function toggleAuto(item, checked) {
  return store.setPackingItemChecked(selectedTripId.value, item.id, item.name, checked)
}

function toggleCustom(item, checked) {
  return store.updatePackingItem(selectedTripId.value, item.id, { name: item.name, checked })
}

async function addItem() {
  if (!canManage.value || !newItem.value.trim() || !selectedTripId.value) return
  const id = await store.addPackingItem(selectedTripId.value, newItem.value)
  if (id) newItem.value = ''
}

onMounted(async () => {
  await store.init()
  const requested = route.query.trip
  const initial = typeof requested === 'string' && store.trips.some((trip) => trip.id === requested)
    ? requested
    : ''
  if (initial) chooseTrip(initial)
})
watch(selectedTripId, (id) => { if (id) store.watchTrip(id) })
onUnmounted(() => store.clearTrip())
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <header>
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-blue-500">Holiday planner</p>
      <h1 class="mt-1 text-2xl font-extrabold text-gray-800 lg:text-3xl">Items to bring 🎒</h1>
      <p class="mt-1 text-gray-500">Choose a trip to see your packing checklist. Activity needs appear here automatically.</p>
    </header>

    <section class="rounded-3xl border border-blue-100 bg-white/85 p-5 shadow-sm sm:p-6">
      <label for="trip-select" class="text-xs font-bold uppercase tracking-wide text-gray-400">Choose a trip</label>
      <select id="trip-select" :value="selectedTripId" class="mt-2 w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" @change="chooseTrip($event.target.value)">
        <option value="">Select a trip…</option>
        <option v-for="trip in store.trips" :key="trip.id" :value="trip.id">{{ trip.cover || '✈️' }} {{ trip.title }} · {{ trip.destination }}</option>
      </select>
    </section>

    <template v-if="selectedTrip">
      <section class="rounded-3xl border border-blue-100 bg-white/85 p-5 shadow-sm sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div><h2 class="text-xl font-extrabold text-gray-800">{{ selectedTrip.title }}</h2><p class="mt-1 text-sm text-gray-500">📍 {{ selectedTrip.destination }}</p></div>
          <span class="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-600">{{ completedCount }} / {{ totalCount }} packed</span>
        </div>

        <div v-if="canManage" class="mt-5 flex gap-2">
          <input v-model="newItem" maxlength="100" class="min-w-0 flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" placeholder="Add an item for this trip" @keyup.enter="addItem" />
          <button type="button" class="rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-50" :disabled="!newItem.trim()" @click="addItem">Add</button>
        </div>

        <div class="mt-6">
          <div class="mb-2 flex items-center justify-between"><h3 class="text-sm font-extrabold text-gray-700">From itinerary</h3><span class="text-xs text-gray-400">Auto-filled from activity needs</span></div>
          <div v-if="autoItems.length" class="divide-y divide-gray-100 rounded-2xl border border-gray-100">
            <label v-for="item in autoItems" :key="item.id" class="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-blue-50/40">
              <input type="checkbox" class="mt-1 h-4 w-4 rounded border-gray-300 text-blue-500 focus:ring-blue-400" :checked="item.checked" @change="toggleAuto(item, $event.target.checked)" />
              <span class="min-w-0 flex-1"><span class="block text-sm font-semibold" :class="item.checked ? 'text-gray-400 line-through' : 'text-gray-700'">{{ item.name }}</span><span class="mt-0.5 block text-xs text-gray-400">{{ item.source }}<template v-if="item.date"> · {{ item.date }}</template></span></span>
              <span class="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-600">Itinerary</span>
            </label>
          </div>
          <p v-else class="rounded-2xl bg-gray-50 px-4 py-5 text-center text-sm text-gray-400">No activity items yet. Add “Items needed” to an itinerary activity to fill this list.</p>
        </div>

        <div class="mt-6">
          <h3 class="mb-2 text-sm font-extrabold text-gray-700">My items</h3>
          <div v-if="customItems.length" class="divide-y divide-gray-100 rounded-2xl border border-gray-100">
            <div v-for="item in customItems" :key="item.id" class="flex items-center gap-3 px-4 py-3">
              <input type="checkbox" class="h-4 w-4 rounded border-gray-300 text-blue-500 focus:ring-blue-400" :checked="item.checked" @change="toggleCustom(item, $event.target.checked)" />
              <span class="flex-1 text-sm font-semibold" :class="item.checked ? 'text-gray-400 line-through' : 'text-gray-700'">{{ item.name }}</span>
              <button v-if="canManage" type="button" class="rounded-lg px-2 py-1 text-xs font-semibold text-red-400 hover:bg-red-50 hover:text-red-600" @click="store.removePackingItem(selectedTripId, item.id)">Remove</button>
            </div>
          </div>
          <p v-else class="text-sm text-gray-400">No personal items added to this trip.</p>
        </div>
      </section>
    </template>
    <p v-else-if="!store.loading && !store.trips.length" class="rounded-3xl bg-white/80 p-8 text-center text-sm text-gray-500">No trips yet. Create a trip in Holiday Planner first.</p>
    <p v-if="store.error" class="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">{{ store.error }}</p>
  </div>
</template>
