import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  setDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore'
import { db } from '@/firebase/config'

const MAX_TRIP_BUDGET = 10000000
const MAX_ACTIVITY_COST = 10000000

const TRIP_STATUSES = ['planning', 'confirmed', 'completed']
const ACTIVITY_CATEGORIES = [
  'sightseeing',
  'food',
  'transport',
  'stay',
  'adventure',
  'shopping',
  'mass',
  'other'
]

const toText = (value) => (typeof value === 'string' ? value.trim() : '')

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function normalizeTrip(payload) {
  return {
    title: toText(payload.title).slice(0, 100),
    destination: toText(payload.destination).slice(0, 120),
    startDate: toText(payload.startDate),
    endDate: toText(payload.endDate),
    travelers: Math.min(50, Math.max(1, Math.round(toNumber(payload.travelers, 1)))),
    budget: Math.max(0, toNumber(payload.budget, 0)),
    currency: toText(payload.currency).slice(0, 8) || 'USD',
    status: TRIP_STATUSES.includes(payload.status) ? payload.status : 'planning',
    cover: toText(payload.cover).slice(0, 10) || '✈️',
    notes: toText(payload.notes).slice(0, 1000)
  }
}

function normalizeDay(payload) {
  return {
    date: toText(payload.date),
    title: toText(payload.title).slice(0, 100)
  }
}

function normalizeActivity(payload) {
  return {
    time: toText(payload.time).slice(0, 10),
    title: toText(payload.title).slice(0, 120),
    location: toText(payload.location).slice(0, 120),
    category: ACTIVITY_CATEGORIES.includes(payload.category) ? payload.category : 'other',
    cost: Math.max(0, toNumber(payload.cost, 0)),
    notes: toText(payload.notes).slice(0, 300),
    itemsNeeded: [...new Set((Array.isArray(payload.itemsNeeded) ? payload.itemsNeeded : [])
      .map(toText).filter(Boolean).map((item) => item.slice(0, 100)))].slice(0, 50),
    imageUrl: toText(payload.imageUrl).slice(0, 1500)
  }
}

function normalizeBooking(payload) {
  return {
    activityId: toText(payload.activityId).slice(0, 128),
    dayId: toText(payload.dayId).slice(0, 128),
    dayDate: toText(payload.dayDate),
    dayTitle: toText(payload.dayTitle).slice(0, 100),
    title: toText(payload.title).slice(0, 120),
    category: ACTIVITY_CATEGORIES.includes(payload.category) ? payload.category : 'other',
    plannedCost: Math.max(0, toNumber(payload.plannedCost, 0)),
    realizationCost: Math.max(0, toNumber(payload.realizationCost, 0)),
    currency: toText(payload.currency).slice(0, 8) || 'USD',
    receiptUrl: toText(payload.receiptUrl).slice(0, 1500),
    receiptFileId: toText(payload.receiptFileId).slice(0, 200),
    receiptName: toText(payload.receiptName).slice(0, 200),
    receiptMime: toText(payload.receiptMime).slice(0, 100),
    notes: toText(payload.notes).slice(0, 500),
    createdBy: toText(payload.createdBy).slice(0, 128),
    createdByName: toText(payload.createdByName).slice(0, 60)
  }
}

export const useHolidayStore = defineStore('holiday', () => {
  const trips = ref([])
  const days = ref([])
  const activitiesByDay = ref({})
  const bookingsByActivity = ref({})
  const packingItems = ref([])

  const loading = ref(false)
  const error = ref('')

  let tripsUnbind = null
  let daysUnbind = null
  let bookingsUnbind = null
  let packingUnbind = null
  let initPromise = null
  let activeTripId = null
  const dayUnbinders = new Map()

  function handleError(label, err) {
    console.error(`${label}:`, err)
    error.value = err?.message || `${label} failed.`
  }

  async function persist(operation, label) {
    error.value = ''
    try {
      await operation
      return true
    } catch (err) {
      handleError(label, err)
      return false
    }
  }

  function init() {
    if (tripsUnbind) return Promise.resolve()
    if (initPromise) return initPromise

    loading.value = true
    initPromise = new Promise((resolve) => {
      const q = query(collection(db, 'itineraries'), orderBy('startDate'))
      tripsUnbind = onSnapshot(
        q,
        (snapshot) => {
          trips.value = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
          loading.value = false
          resolve()
        },
        (err) => {
          handleError('Loading trips', err)
          loading.value = false
          resolve()
        }
      )
    })

    return initPromise
  }

  function bindDayActivities(tripId, dayId) {
    if (dayUnbinders.has(dayId)) return
    const q = query(
      collection(db, 'itineraries', tripId, 'days', dayId, 'activities'),
      orderBy('time')
    )
    const unbind = onSnapshot(
      q,
      (snapshot) => {
        activitiesByDay.value = {
          ...activitiesByDay.value,
          [dayId]: snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
        }
      },
      (err) => handleError('Loading activities', err)
    )
    dayUnbinders.set(dayId, unbind)
  }

  function syncDayBindings(tripId, dayDocs) {
    const current = new Set(dayDocs.map((d) => d.id))

    for (const [dayId, unbind] of dayUnbinders) {
      if (current.has(dayId)) continue
      unbind()
      dayUnbinders.delete(dayId)
      const next = { ...activitiesByDay.value }
      delete next[dayId]
      activitiesByDay.value = next
    }

    for (const dayDoc of dayDocs) bindDayActivities(tripId, dayDoc.id)
  }

  function bindBookings(tripId) {
    if (bookingsUnbind) {
      bookingsUnbind()
      bookingsUnbind = null
    }
    bookingsByActivity.value = {}
    const q = query(
      collection(db, 'itineraries', tripId, 'bookings'),
      orderBy('createdAt')
    )
    bookingsUnbind = onSnapshot(
      q,
      (snapshot) => {
        const next = {}
        for (const d of snapshot.docs) next[d.id] = { id: d.id, ...d.data() }
        bookingsByActivity.value = next
      },
      (err) => handleError('Loading bookings', err)
    )
  }

  function bindPackingItems(tripId) {
    if (packingUnbind) packingUnbind()
    const q = query(collection(db, 'itineraries', tripId, 'packingItems'), orderBy('createdAt'))
    packingUnbind = onSnapshot(q, (snapshot) => {
      packingItems.value = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
    }, (err) => handleError('Loading items to bring', err))
  }

  function watchTrip(tripId) {
    clearTrip()
    if (!tripId) return

    activeTripId = tripId
    const q = query(collection(db, 'itineraries', tripId, 'days'), orderBy('date'))
    daysUnbind = onSnapshot(
      q,
      (snapshot) => {
        days.value = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
        syncDayBindings(tripId, days.value)
      },
      (err) => handleError('Loading trip days', err)
    )
    bindBookings(tripId)
    bindPackingItems(tripId)
  }

  function clearTrip() {
    if (daysUnbind) {
      daysUnbind()
      daysUnbind = null
    }
    if (bookingsUnbind) {
      bookingsUnbind()
      bookingsUnbind = null
    }
    if (packingUnbind) { packingUnbind(); packingUnbind = null }
    for (const unbind of dayUnbinders.values()) unbind()
    dayUnbinders.clear()
    days.value = []
    activitiesByDay.value = {}
    bookingsByActivity.value = {}
    packingItems.value = []
    activeTripId = null
  }

  async function addTrip(payload) {
    error.value = ''
    const trip = normalizeTrip(payload)
    if (trip.budget > MAX_TRIP_BUDGET) {
      error.value = `Budget cannot exceed ${MAX_TRIP_BUDGET.toLocaleString()}.`
      return null
    }
    try {
      const ref = await addDoc(collection(db, 'itineraries'), {
        ...trip,
        createdAt: serverTimestamp()
      })
      return ref.id
    } catch (err) {
      handleError('Creating trip', err)
      return null
    }
  }

  function updateTrip(id, payload) {
    const trip = normalizeTrip(payload)
    if (trip.budget > MAX_TRIP_BUDGET) {
      error.value = `Budget cannot exceed ${MAX_TRIP_BUDGET.toLocaleString()}.`
      return Promise.resolve(false)
    }
    return persist(updateDoc(doc(db, 'itineraries', id), trip), 'Updating trip')
  }

  async function removeTrip(id) {
    error.value = ''
    try {
      const daysSnap = await getDocs(collection(db, 'itineraries', id, 'days'))
      for (const dayDoc of daysSnap.docs) {
        const activitiesSnap = await getDocs(
          collection(db, 'itineraries', id, 'days', dayDoc.id, 'activities')
        )
        const batch = writeBatch(db)
        activitiesSnap.docs.forEach((activity) => batch.delete(activity.ref))
        batch.delete(dayDoc.ref)
        await batch.commit()
      }
      await deleteDoc(doc(db, 'itineraries', id))
      if (activeTripId === id) clearTrip()
      return true
    } catch (err) {
      handleError('Deleting trip', err)
      return false
    }
  }

  async function addDay(tripId, payload) {
    error.value = ''
    try {
      const ref = await addDoc(collection(db, 'itineraries', tripId, 'days'), {
        ...normalizeDay(payload),
        createdAt: serverTimestamp()
      })
      return ref.id
    } catch (err) {
      handleError('Adding day', err)
      return null
    }
  }

  function updateDay(tripId, dayId, payload) {
    return persist(
      updateDoc(doc(db, 'itineraries', tripId, 'days', dayId), normalizeDay(payload)),
      'Updating day'
    )
  }

  async function removeDay(tripId, dayId) {
    error.value = ''
    try {
      const activitiesSnap = await getDocs(
        collection(db, 'itineraries', tripId, 'days', dayId, 'activities')
      )
      const batch = writeBatch(db)
      activitiesSnap.docs.forEach((activity) => batch.delete(activity.ref))
      batch.delete(doc(db, 'itineraries', tripId, 'days', dayId))
      await batch.commit()
      return true
    } catch (err) {
      handleError('Deleting day', err)
      return false
    }
  }

  async function addActivity(tripId, dayId, payload) {
    error.value = ''
    const activity = normalizeActivity(payload)
    if (activity.cost > MAX_ACTIVITY_COST) {
      error.value = `Activity cost cannot exceed ${MAX_ACTIVITY_COST.toLocaleString()}.`
      return null
    }
    try {
      const ref = await addDoc(
        collection(db, 'itineraries', tripId, 'days', dayId, 'activities'),
        {
          ...activity,
          createdAt: serverTimestamp()
        }
      )
      return ref.id
    } catch (err) {
      handleError('Adding activity', err)
      return null
    }
  }

  function updateActivity(tripId, dayId, activityId, payload) {
    const activity = normalizeActivity(payload)
    if (activity.cost > MAX_ACTIVITY_COST) {
      error.value = `Activity cost cannot exceed ${MAX_ACTIVITY_COST.toLocaleString()}.`
      return Promise.resolve(false)
    }
    return persist(
      updateDoc(
        doc(db, 'itineraries', tripId, 'days', dayId, 'activities', activityId),
        activity
      ),
      'Updating activity'
    )
  }

  async function removeActivity(tripId, dayId, activityId) {
    await persist(
      deleteDoc(doc(db, 'itineraries', tripId, 'bookings', activityId)),
      'Removing booking'
    )
    return persist(
      deleteDoc(doc(db, 'itineraries', tripId, 'days', dayId, 'activities', activityId)),
      'Removing activity'
    )
  }

  async function saveBooking(tripId, activity, payload) {
    error.value = ''
    const booking = normalizeBooking({ ...payload, activityId: activity.id })
    if (!booking.activityId) {
      error.value = 'Missing itinerary activity.'
      return false
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(booking.dayDate)) {
      error.value = 'The itinerary day date is invalid. Please fix the day date and try again.'
      return false
    }
    if (
      booking.plannedCost > MAX_ACTIVITY_COST ||
      booking.realizationCost > MAX_ACTIVITY_COST
    ) {
      error.value = `Cost cannot exceed ${MAX_ACTIVITY_COST.toLocaleString()}.`
      return false
    }

    const existing = bookingsByActivity.value[booking.activityId]
    const data = {
      ...booking,
      updatedAt: serverTimestamp()
    }

    if (existing) {
      data.createdBy = existing.createdBy || booking.createdBy
      data.createdByName = existing.createdByName || booking.createdByName
      if (existing.createdAt) data.createdAt = existing.createdAt
    } else {
      data.createdAt = serverTimestamp()
    }

    try {
      await setDoc(
        doc(db, 'itineraries', tripId, 'bookings', booking.activityId),
        data
      )
      return true
    } catch (err) {
      handleError('Saving booking', err)
      return false
    }
  }

  function removeBooking(tripId, activityId) {
    return persist(
      deleteDoc(doc(db, 'itineraries', tripId, 'bookings', activityId)),
      'Removing booking'
    )
  }

  async function addPackingItem(tripId, name) {
    const label = toText(name).slice(0, 100)
    if (!label) return null
    try {
      const ref = await addDoc(collection(db, 'itineraries', tripId, 'packingItems'), {
        name: label, checked: false, createdAt: serverTimestamp()
      })
      return ref.id
    } catch (err) { handleError('Adding item to bring', err); return null }
  }

  function updatePackingItem(tripId, itemId, payload) {
    const data = { name: toText(payload.name).slice(0, 100), checked: Boolean(payload.checked) }
    return persist(updateDoc(doc(db, 'itineraries', tripId, 'packingItems', itemId), data), 'Updating item to bring')
  }

  function removePackingItem(tripId, itemId) {
    return persist(deleteDoc(doc(db, 'itineraries', tripId, 'packingItems', itemId)), 'Removing item to bring')
  }

  function setPackingItemChecked(tripId, itemId, name, checked) {
    return persist(setDoc(doc(db, 'itineraries', tripId, 'packingItems', itemId), {
      name: toText(name).slice(0, 100), checked: Boolean(checked), createdAt: serverTimestamp()
    }, { merge: true }), 'Updating item to bring')
  }

  function dispose() {
    if (tripsUnbind) {
      tripsUnbind()
      tripsUnbind = null
    }
    clearTrip()
    trips.value = []
    initPromise = null
    loading.value = false
    error.value = ''
  }

  return {
    trips,
    days,
    activitiesByDay,
    bookingsByActivity,
    packingItems,
    loading,
    error,
    init,
    dispose,
    watchTrip,
    clearTrip,
    addTrip,
    updateTrip,
    removeTrip,
    addDay,
    updateDay,
    removeDay,
    addActivity,
    updateActivity,
    removeActivity,
    saveBooking,
    removeBooking,
    addPackingItem,
    updatePackingItem,
    removePackingItem,
    setPackingItemChecked
  }
})
