import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useFamilyStore } from '@/stores/familyStore'
import DashboardView from '@/views/DashboardView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/AuthView.vue'),
      meta: { public: true }
    },
    { path: '/', name: 'dashboard', component: DashboardView },
    { path: '/members', name: 'members', component: () => import('@/views/MembersView.vue') },
    { path: '/tasks', name: 'tasks', component: () => import('@/views/TasksView.vue') },
    { path: '/shopping', name: 'shopping', component: () => import('@/views/ShoppingView.vue') },
    {
      path: '/holiday',
      name: 'holiday',
      component: () => import('@/views/HolidayPlannerView.vue')
    },
    {
      path: '/holiday/bookings',
      name: 'holiday-bookings',
      component: () => import('@/views/HolidayBookingsView.vue')
    },
    {
      path: '/holiday/items',
      name: 'holiday-items',
      component: () => import('@/views/HolidayItemsView.vue')
    },
    {
      path: '/finance',
      name: 'finance',
      component: () => import('@/views/FinanceView.vue'),
      meta: { requiresFinanceView: true }
    },
    {
      path: '/finance/summary',
      name: 'finance-summary',
      component: () => import('@/views/FinanceSummaryView.vue'),
      meta: { requiresFinanceView: true }
    },
    {
      path: '/finance/entries',
      name: 'finance-entries',
      component: () => import('@/views/FinanceEntriesView.vue'),
      meta: { requiresManager: true }
    },
    {
      path: '/finance/backup',
      name: 'finance-backup',
      component: () => import('@/views/FinanceBackupView.vue'),
      meta: { requiresManager: true }
    },
    {
      path: '/users',
      name: 'users',
      component: () => import('@/views/UsersView.vue'),
      meta: { requiresAdmin: true }
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  if (!authStore.initialized) {
    await authStore.init()
  }

  if (to.meta.public) {
    if (authStore.isAuthenticated) return { name: 'dashboard' }
    return true
  }

  if (to.meta.requiresAdmin && !authStore.isAdmin) {
    return { name: 'dashboard' }
  }

  if (to.meta.requiresManager && !authStore.isAdmin && !authStore.isParent) {
    return { name: 'dashboard' }
  }

  if (to.meta.requiresFinanceView && !authStore.canViewFinance) {
    return { name: 'dashboard' }
  }

  const familyStore = useFamilyStore()
  await familyStore.init()

  return true
})

export default router
