<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { disableNetwork, enableNetwork } from 'firebase/firestore'
import { RouterView, RouterLink, useRoute, useRouter } from 'vue-router'
import { db } from '@/firebase/config'
import { useFamilyStore } from '@/stores/familyStore'
import { useAuthStore } from '@/stores/authStore'
import { useNotificationStore } from '@/stores/notificationStore'
import UserAvatar from '@/components/UserAvatar.vue'
import FinanceActivityToasts from '@/components/FinanceActivityToasts.vue'
import ThreeBackdrop from '@/components/ThreeBackdrop.vue'

const store = useFamilyStore()
const auth = useAuthStore()
const notifications = useNotificationStore()
const route = useRoute()
const router = useRouter()

const isPublic = computed(() => !!route.meta.public)

const allNavItems = [
  { path: '/', label: 'Dashboard', shortLabel: 'Home', icon: '🏠' },
  { path: '/members', label: 'Members & Rules', shortLabel: 'Members', icon: '👨‍👩‍👧‍👦' },
  { path: '/tasks', label: 'Daily Reflection', shortLabel: 'Reflection', icon: '📖' },
  { path: '/shopping', label: 'Shopping', shortLabel: 'Shopping', icon: '🛒' },
  {
    path: '/holiday',
    label: 'Holiday Planner',
    shortLabel: 'Holiday',
    icon: '✈️',
    children: [
      {
        path: '/holiday/bookings',
        label: 'Booking Transactions',
        shortLabel: 'Bookings',
        icon: '🧾'
      },
      {
        path: '/holiday/items',
        label: 'Items to bring',
        shortLabel: 'Items',
        icon: String.fromCodePoint(0x1f392)
      }
    ]
  },
  {
    path: '/finance',
    label: 'Finance',
    shortLabel: 'Finance',
    icon: '💰',
    financeView: true,
    children: [
      {
        path: '/finance/summary',
        label: 'Summary & Charts',
        shortLabel: 'Summary',
        icon: '📊',
        financeView: true
      },
      {
        path: '/finance/entries',
        label: 'Goals & Debts',
        shortLabel: 'Goals',
        icon: '🎯',
        managerOnly: true
      },
      {
        path: '/finance/backup',
        label: 'Backup & Export',
        shortLabel: 'Backup',
        icon: '📤',
        managerOnly: true
      }
    ]
  },
  {
    path: '/users',
    label: 'User Management',
    shortLabel: 'Users',
    icon: '🛡️',
    adminOnly: true
  }
]

const navItems = computed(() =>
  allNavItems
    .filter((item) => {
      if (item.adminOnly && !auth.isAdmin) return false
      if (item.managerOnly && !auth.isAdmin && !auth.isParent) return false
      if (item.financeView && !auth.canViewFinance) return false
      return true
    })
    .map((item) =>
      item.children
        ? {
            ...item,
            children: item.children.filter((child) => {
              if (child.adminOnly && !auth.isAdmin) return false
              if (child.managerOnly && !auth.isAdmin && !auth.isParent) return false
              if (child.financeView && !auth.canViewFinance) return false
              return true
            })
          }
        : item
    )
    .filter((item) => !item.children || item.children.length)
)

function isNavActive(item) {
  if (route.path === item.path) return true
  return Boolean(item.children?.some((child) => route.path === child.path))
}

function hasMobileChildren(item) {
  return Boolean(item.children?.length)
}

function handleMobileNavClick(event, item) {
  if (!hasMobileChildren(item)) {
    expandedMobileNav.value = null
    return
  }

  if (expandedMobileNav.value !== item.path) {
    event.preventDefault()
    expandedMobileNav.value = item.path
    return
  }

  expandedMobileNav.value = null
}

const expandedMobileItem = computed(
  () => navItems.value.find((item) => item.path === expandedMobileNav.value) || null
)

const mobileNav = ref(null)
const mobileBottomNav = ref(null)
const expandedMobileNav = ref(null)
const FIRESTORE_REFRESH_THRESHOLD = 30_000
let hiddenAt = null
let reconnectingFirestore = false
let lastFirestoreReconnectAt = 0

function centerActiveMobileNav() {
  const container = mobileNav.value
  if (!container) return
  const active = container.querySelector('[aria-current="page"]')
  if (!active) return
  container.scrollTo({
    left: active.offsetLeft - (container.clientWidth - active.clientWidth) / 2,
    behavior: 'smooth'
  })
}

async function reconnectFirestore() {
  const now = Date.now()
  if (reconnectingFirestore || now - lastFirestoreReconnectAt < 5_000) return

  reconnectingFirestore = true
  lastFirestoreReconnectAt = now
  try {
    await disableNetwork(db)
    await enableNetwork(db)
  } catch (error) {
    console.error('Failed to refresh Firestore after resuming the app:', error)
  } finally {
    reconnectingFirestore = false
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    hiddenAt = Date.now()
    return
  }

  if (hiddenAt === null) return
  const wasHiddenLongEnough = Date.now() - hiddenAt >= FIRESTORE_REFRESH_THRESHOLD
  hiddenAt = null
  if (wasHiddenLongEnough) void reconnectFirestore()
}

function handlePageShow(event) {
  if (!event.persisted) return
  hiddenAt = null
  void reconnectFirestore()
}

function handleDocumentClick(event) {
  if (!expandedMobileNav.value) return
  const nav = mobileBottomNav.value
  if (nav && !nav.contains(event.target)) expandedMobileNav.value = null
}

onMounted(() => {
  centerActiveMobileNav()
  document.addEventListener('visibilitychange', handleVisibilityChange)
  document.addEventListener('click', handleDocumentClick)
  window.addEventListener('pageshow', handlePageShow)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  document.removeEventListener('click', handleDocumentClick)
  window.removeEventListener('pageshow', handlePageShow)
})

watch(
  () => route.path,
  async () => {
    expandedMobileNav.value = null
    await nextTick()
    centerActiveMobileNav()
  }
)

watch(
  () => auth.isAuthenticated,
  (value, previous) => {
    if (value && !previous) {
      store.dispose()
      store.init()
    }
  }
)

watch(
  () => [auth.isAuthenticated, auth.canManageRules, auth.user?.uid],
  ([authenticated, canManage, uid]) => {
    if (authenticated && canManage && uid) {
      notifications.subscribe({ uid })
    } else {
      notifications.unsubscribe()
    }
  },
  { immediate: true }
)

async function handleLogout() {
  store.dispose()
  await notifications.disablePush(auth.user?.uid)
  notifications.unsubscribe()
  await auth.logout()
  router.push({ name: 'dashboard' })
}
</script>

<template>
  <div class="relative min-h-screen overflow-x-hidden bg-gradient-to-br from-blue-50 via-white to-cyan-50 font-family-display">
    <!-- Ambient background -->
    <div class="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <ThreeBackdrop />
      <div class="absolute -top-32 -left-24 h-80 w-80 rounded-full bg-blue-300/30 blur-3xl" />
      <div class="absolute top-1/3 -right-28 h-96 w-96 rounded-full bg-cyan-300/25 blur-3xl" />
      <div class="absolute -bottom-24 left-1/3 h-80 w-80 rounded-full bg-sky-200/30 blur-3xl" />
    </div>

    <!-- Auth pages (no app shell) -->
    <div v-if="isPublic" class="relative z-10">
      <RouterView />
    </div>

    <div v-else class="relative z-10">
      <!-- Mobile Header -->
      <header class="lg:hidden bg-white/70 backdrop-blur-xl border-b border-blue-100/70 sticky top-0 z-50 shadow-sm shadow-blue-100/40">
        <div class="flex items-center justify-between px-4 py-3">
          <h1 class="text-gradient text-xl font-extrabold tracking-tight">Bogi-Siwi Fam</h1>
          <div class="flex items-center gap-2">
            <template v-if="auth.isAuthenticated">
              <div class="flex items-center gap-2 rounded-full bg-blue-50/80 py-1 pl-1 pr-2">
                <UserAvatar
                  :src="auth.profile?.photoURL || auth.user?.photoURL || ''"
                  :name="auth.displayName"
                  :seed="auth.user?.uid || auth.displayName"
                  class="h-7 w-7"
                />
                <span class="max-w-[90px] truncate text-xs font-semibold text-gray-600">{{ auth.displayName }}</span>
              </div>
              <button @click="handleLogout" title="Sign out"
                      class="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 active:scale-90">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </template>
            <RouterLink v-else to="/login"
                        class="rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm shadow-blue-200/70 transition-all hover:opacity-90 active:scale-95">
              Sign in
            </RouterLink>
          </div>
        </div>
      </header>

      <div class="flex">
        <!-- Desktop Sidebar -->
        <aside class="hidden lg:flex flex-col w-64 min-h-screen bg-white/60 backdrop-blur-xl border-r border-blue-100/70 p-6 sticky top-0">
          <h1 class="text-gradient text-2xl font-extrabold tracking-tight mb-2">Bogi-Siwi Fam</h1>
          <p class="text-xs text-gray-400 mb-8">Family Management Hub</p>

          <nav class="flex-1 space-y-1.5 overflow-y-auto pr-1" aria-label="Main navigation">
            <template v-for="(item, i) in navItems" :key="item.path">
              <RouterLink :to="item.path"
                class="group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-300 anim-fade-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 focus-visible:ring-offset-2"
                :style="{ '--delay': `${i * 60}ms` }"
                :class="isNavActive(item)
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-lg shadow-blue-200/70'
                  : 'text-gray-600 hover:bg-blue-50 hover:text-blue-600'">
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg transition-all duration-300"
                  :class="isNavActive(item)
                    ? 'bg-white/20 scale-105'
                    : 'bg-blue-50/80 group-hover:bg-blue-100 group-hover:scale-105'">
                  {{ item.icon }}
                </span>
                <span class="flex-1 truncate">{{ item.label }}</span>
                <span v-if="isNavActive(item)"
                  class="h-1.5 w-1.5 rounded-full bg-white/90 anim-pop" />
              </RouterLink>

              <div v-if="item.children && item.children.length" class="ml-5 space-y-1 border-l-2 border-blue-100 pl-3">
                <RouterLink v-for="child in item.children" :key="child.path" :to="child.path"
                  class="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                  :class="route.path === child.path
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-gray-500 hover:bg-blue-50/70 hover:text-blue-600'">
                  <span class="text-sm">{{ child.icon }}</span>
                  <span class="flex-1 truncate">{{ child.label }}</span>
                  <span v-if="route.path === child.path"
                    class="h-1.5 w-1.5 rounded-full bg-blue-500" />
                </RouterLink>
              </div>
            </template>
          </nav>

          <div class="mt-auto space-y-4 border-t border-gray-100 pt-6">
            <div v-if="auth.isAuthenticated" class="flex items-center gap-3 rounded-xl bg-blue-50/70 p-3">
              <UserAvatar
                :src="auth.profile?.photoURL || auth.user?.photoURL || ''"
                :name="auth.displayName"
                :seed="auth.user?.uid || auth.displayName"
                class="h-9 w-9"
              />
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold text-gray-700">{{ auth.displayName }}</p>
                <p class="text-[11px] capitalize text-gray-400">{{ auth.role }}</p>
              </div>
              <button @click="handleLogout" title="Sign out"
                      class="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 active:scale-90">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </div>

            <div v-else class="rounded-xl bg-blue-50/70 p-3 text-center">
              <p class="text-xs font-semibold text-gray-600">Viewing as guest</p>
              <p class="mt-0.5 text-[11px] text-gray-400">Sign in to make changes.</p>
              <RouterLink to="/login"
                          class="mt-2 flex items-center justify-center rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-200/70 transition-all hover:opacity-90 active:scale-95">
                Sign in
              </RouterLink>
            </div>

            <div>
              <div class="flex -space-x-2 mb-3">
                <div v-for="m in store.members" :key="m.id"
                     class="w-9 h-9 rounded-full border-2 border-white flex items-center justify-center text-sm shadow-sm transition-transform duration-300 hover:scale-110 hover:z-10"
                     :style="{ backgroundColor: m.color + '20' }"
                     :title="m.name">
                  {{ m.avatar }}
                </div>
              </div>
              <p class="text-xs text-gray-400">{{ store.members.length }} family members</p>
            </div>
          </div>
        </aside>

        <!-- Main Content -->
        <main class="flex-1 min-w-0 pb-24 lg:pb-8">
          <div class="w-full max-w-7xl mx-auto px-4 py-6 lg:py-8">
            <div v-if="auth.isGuest"
                 class="mb-4 flex flex-col gap-2 rounded-2xl border border-blue-100/70 bg-blue-50/70 px-4 py-3 text-xs font-medium text-blue-700 sm:flex-row sm:items-center sm:justify-between">
              <span>👀 You're viewing as a guest — read-only access. Sign in to make changes.</span>
              <RouterLink to="/login"
                          class="self-start rounded-lg bg-white px-3 py-1.5 font-semibold text-blue-600 shadow-sm transition-all hover:bg-blue-100 active:scale-95 sm:self-auto">
                Sign in
              </RouterLink>
            </div>
            <RouterView v-slot="{ Component, route: currentRoute }">
              <Transition name="page" mode="out-in">
                <component :is="Component" :key="currentRoute.path" />
              </Transition>
            </RouterView>
          </div>
        </main>
      </div>

      <!-- Mobile Bottom Nav -->
      <nav ref="mobileBottomNav" class="lg:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-blue-100/70 bg-white/85 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_-12px_rgba(37,99,235,0.25)] backdrop-blur-xl"
        aria-label="Main navigation">
        <div
          v-if="expandedMobileItem"
          class="border-b border-blue-100/70 px-3 py-2"
        >
          <div class="flex items-center justify-center gap-2">
            <RouterLink
              v-for="child in expandedMobileItem.children"
              :key="child.path"
              :to="child.path"
              class="flex min-w-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
              :class="route.path === child.path
                ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-sm shadow-blue-200/70'
                : 'bg-blue-50/80 text-gray-600 hover:bg-blue-100 hover:text-blue-600'"
              @click="expandedMobileNav = null"
            >
              <span class="text-sm">{{ child.icon }}</span>
              <span class="truncate">{{ child.shortLabel || child.label }}</span>
            </RouterLink>
          </div>
        </div>

        <div ref="mobileNav"
          class="flex min-w-full snap-x snap-mandatory items-stretch justify-around gap-0.5 overflow-x-auto px-1.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <RouterLink v-for="item in navItems" :key="item.path" :to="item.path"
            class="group relative flex min-w-[40px] flex-1 basis-0 snap-center flex-col items-center gap-0.5 rounded-2xl px-1 py-2 text-[9px] font-semibold leading-tight transition-all duration-300 min-[380px]:text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
            :class="isNavActive(item) ? 'text-blue-600' : 'text-gray-400 hover:text-blue-500'"
            @click="handleMobileNavClick($event, item)"
          >
            <span class="absolute inset-0 rounded-2xl transition-all duration-300"
              :class="isNavActive(item) || expandedMobileNav === item.path
                ? 'bg-gradient-to-b from-blue-50 to-cyan-50 shadow-sm ring-1 ring-blue-100'
                : 'bg-transparent group-hover:bg-blue-50/70'" />
            <span v-if="isNavActive(item)"
              class="absolute -top-0.5 h-1 w-6 rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 shadow-sm" />
            <span class="relative text-base transition-transform duration-300 min-[380px]:text-lg"
              :class="isNavActive(item) || expandedMobileNav === item.path ? 'scale-110' : 'group-hover:scale-105'">{{ item.icon }}</span>
            <span class="relative w-full truncate text-center">{{ item.shortLabel }}</span>
            <span
              v-if="hasMobileChildren(item)"
              class="relative text-[8px] leading-none transition-transform duration-200"
              :class="expandedMobileNav === item.path ? 'rotate-180 text-blue-500' : 'text-gray-300'"
            >▾</span>
          </RouterLink>
        </div>
      </nav>
    </div>

    <FinanceActivityToasts v-if="auth.isAuthenticated && auth.canManageRules" />
  </div>
</template>
