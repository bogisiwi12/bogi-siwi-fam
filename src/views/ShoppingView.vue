<script setup>
import { useFamilyStore } from '@/stores/familyStore'
import { useAuthStore } from '@/stores/authStore'
import { ref, computed, watch } from 'vue'

const store = useFamilyStore()
const auth = useAuthStore()
const canManage = computed(() => auth.isAdmin || auth.isParent)
const newName = ref('')
const newQty = ref(1)
const newCat = ref('')
const newCategoryName = ref('')

watch(() => store.shoppingCategories, (categories) => {
  if (!categories.some((category) => category.name === newCat.value)) {
    newCat.value = categories[0]?.name || ''
  }
}, { immediate: true })

const remaining = computed(() => store.shoppingProgress.total - store.shoppingProgress.done)
const progress = computed(() =>
  store.shoppingProgress.total
    ? (store.shoppingProgress.done / store.shoppingProgress.total) * 100
    : 0
)

function handleAdd() {
  if (!canManage.value) return
  if (!newName.value.trim() || !newCat.value) return
  store.addShoppingItem(newName.value, newQty.value, newCat.value)
  newName.value = ''
  newQty.value = 1
}

function handleAddCategory() {
  if (!canManage.value || !newCategoryName.value.trim()) return
  const name = newCategoryName.value.trim()
  const result = store.addShoppingCategory(name)
  if (result === false) return
  newCategoryName.value = ''
  newCat.value = name
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 anim-fade-up">
      <div>
        <h1 class="text-2xl lg:text-3xl font-extrabold text-gray-800">Shopping List 🛒</h1>
        <p class="text-gray-500 mt-1">Everything the family needs to buy.</p>
      </div>
      <span class="self-start sm:self-auto inline-flex items-center gap-2 rounded-full bg-white/70 backdrop-blur px-4 py-2 text-xs font-semibold text-blue-600 shadow-sm border border-blue-100">
        <span class="w-2 h-2 rounded-full bg-cyan-400 anim-pulse-ring" />
        {{ remaining }} item{{ remaining === 1 ? '' : 's' }} left
      </span>
    </div>

    <!-- View only notice -->
    <div v-if="!canManage"
         class="rounded-2xl border border-amber-100 bg-amber-50/70 px-4 py-3 text-xs font-semibold text-amber-700 anim-fade-up">
      👀 View only — ask an admin or parent to manage the shopping list.
    </div>

    <!-- Progress -->
    <div class="bg-white/80 backdrop-blur rounded-2xl p-5 shadow-sm border border-blue-50 anim-fade-up" style="--delay: 60ms">
      <div class="flex items-center justify-between mb-2">
        <span class="text-sm font-semibold text-gray-600">Progress</span>
        <span class="text-sm font-bold text-blue-600 tabular-nums">{{ store.shoppingProgress.done }}/{{ store.shoppingProgress.total }}</span>
      </div>
      <div class="bg-gray-100 rounded-full h-3 overflow-hidden">
        <div class="bg-gradient-to-r from-blue-500 via-sky-500 to-cyan-500 h-3 rounded-full transition-all duration-700 ease-out"
             :style="{ width: progress + '%' }" />
      </div>
    </div>

    <!-- Add Item -->
    <div v-if="canManage" class="bg-white/80 backdrop-blur rounded-2xl p-4 shadow-sm border border-blue-50 anim-fade-up" style="--delay: 120ms">
      <div class="flex flex-col sm:flex-row gap-3">
        <input v-model="newName" placeholder="Item name"
               class="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none text-sm transition-all duration-300"
               @keyup.enter="handleAdd" />
        <input v-model="newQty" type="number" min="1"
               class="w-full sm:w-20 px-4 py-2.5 rounded-xl border border-gray-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none text-sm transition-all duration-300" />
        <select v-model="newCat"
                class="px-4 py-2.5 rounded-xl border border-gray-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none text-sm bg-white transition-all duration-300">
          <option v-for="category in store.shoppingCategories" :key="category.id" :value="category.name">
            {{ category.name }}
          </option>
        </select>
        <button :disabled="!newCat || !store.shoppingCategories.length" @click="handleAdd"
                class="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-sm font-semibold shadow-md shadow-blue-200/60 transition-all duration-300 hover:opacity-90 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 active:scale-95">
          Add
        </button>
      </div>
      <div class="mt-3 flex flex-col gap-2 border-t border-gray-100 pt-3 sm:flex-row">
        <input v-model="newCategoryName" maxlength="40" placeholder="New shopping type"
               class="min-w-0 flex-1 rounded-xl border border-gray-200 px-4 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
               @keyup.enter="handleAddCategory" />
        <button type="button" @click="handleAddCategory"
                class="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-100">
          Add type
        </button>
      </div>
      <div v-if="store.shoppingCategories.length" class="mt-2 flex flex-wrap gap-2">
        <span v-for="category in store.shoppingCategories" :key="category.id"
              class="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
          {{ category.name }}
          <button type="button" :aria-label="`Remove ${category.name} type`"
                  class="font-bold text-gray-400 hover:text-red-500"
                  @click="store.removeShoppingCategory(category.id)">×</button>
        </span>
      </div>
    </div>

    <!-- List -->
    <TransitionGroup name="list" tag="div"
                     class="relative bg-white/80 backdrop-blur rounded-2xl shadow-sm border border-blue-50 divide-y divide-gray-50 overflow-hidden">
      <div v-for="item in store.shoppingList" :key="item.id"
           class="group flex items-center gap-4 p-4 hover:bg-gray-50/70 transition-all duration-300"
           :class="item.done ? 'opacity-50' : ''">
        <button v-if="canManage" @click="store.toggleShoppingItem(item.id)"
                class="w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all duration-300 hover:scale-110 active:scale-90"
                :class="item.done ? 'bg-green-500 border-green-500 text-white' : 'border-blue-300 hover:border-blue-500 hover:bg-blue-50'">
          <span v-if="item.done" class="text-xs anim-pop">✓</span>
        </button>
        <span v-else
              class="w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0"
              :class="item.done ? 'bg-green-500 border-green-500 text-white' : 'border-gray-200 bg-gray-50'">
          <span v-if="item.done" class="text-xs">✓</span>
        </span>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium transition-all duration-300" :class="item.done ? 'line-through text-gray-400' : 'text-gray-700'">
            {{ item.name }}
          </p>
          <p class="text-xs text-gray-400">{{ item.category }} · Qty: {{ item.quantity }}</p>
        </div>
        <button v-if="canManage" @click="store.removeShoppingItem(item.id)"
                class="text-xs font-semibold text-red-400 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50 transition-all duration-300 active:scale-90">
          Remove
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
