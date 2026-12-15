import { useCallback, useEffect, useReducer } from 'react'

const STORAGE_KEY = 'align-timer:v1'

const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`)

const emptyState = { timers: [], history: [] }

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyState
    const parsed = JSON.parse(raw)
    return {
      timers: Array.isArray(parsed.timers) ? parsed.timers : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
    }
  } catch {
    return emptyState
  }
}

/** Total elapsed ms for a timer at time `now`. */
export const elapsedOf = (t, now = Date.now()) =>
  t.elapsed + (t.startedAt ? Math.max(0, now - t.startedAt) : 0)

const log = (history, entry) => [{ id: uid(), at: Date.now(), ...entry }, ...history]

/** Pause one running timer, returning the updated timer and its history entry. */
function pauseTimer(t, now, note) {
  const segment = now - t.startedAt
  return {
    timer: { ...t, elapsed: t.elapsed + segment, startedAt: null },
    entry: { timerId: t.id, timerName: t.name, skin: t.skin, type: 'paused', segment, total: t.elapsed + segment, note },
  }
}

function reducer(state, action) {
  const now = Date.now()
  switch (action.type) {
    case 'hydrate':
      return action.state

    case 'add': {
      const timer = { id: uid(), name: action.name, skin: action.skin, elapsed: 0, startedAt: null, createdAt: now }
      return {
        timers: [...state.timers, timer],
        history: log(state.history, { timerId: timer.id, timerName: timer.name, skin: timer.skin, type: 'created' }),
      }
    }

    case 'start': {
      const target = state.timers.find((t) => t.id === action.id)
      if (!target || target.startedAt) return state
      let history = state.history
      const timers = state.timers.map((t) => {
        if (t.id === action.id) return { ...t, startedAt: now }
        if (t.startedAt) {
          // Only one timer may run at a time: auto-pause the others.
          const { timer, entry } = pauseTimer(t, now, `switched to “${target.name}”`)
          history = log(history, entry)
          return timer
        }
        return t
      })
      history = log(history, {
        timerId: target.id,
        timerName: target.name,
        skin: target.skin,
        type: target.elapsed > 0 ? 'resumed' : 'started',
        total: target.elapsed,
      })
      return { timers, history }
    }

    case 'pause': {
      let history = state.history
      const timers = state.timers.map((t) => {
        if (t.id !== action.id || !t.startedAt) return t
        const { timer, entry } = pauseTimer(t, now)
        history = log(history, entry)
        return timer
      })
      return { timers, history }
    }

    case 'reset': {
      let history = state.history
      const timers = state.timers.map((t) => {
        if (t.id !== action.id) return t
        history = log(history, { timerId: t.id, timerName: t.name, skin: t.skin, type: 'reset', total: elapsedOf(t, now) })
        return { ...t, elapsed: 0, startedAt: t.startedAt ? now : null }
      })
      return { timers, history }
    }

    case 'rename': {
      let history = state.history
      const timers = state.timers.map((t) => {
        if (t.id !== action.id || t.name === action.name) return t
        history = log(history, { timerId: t.id, timerName: action.name, skin: t.skin, type: 'renamed', note: `from “${t.name}”` })
        return { ...t, name: action.name }
      })
      return { timers, history }
    }

    case 'remove': {
      const t = state.timers.find((x) => x.id === action.id)
      if (!t) return state
      return {
        timers: state.timers.filter((x) => x.id !== action.id),
        history: log(state.history, { timerId: t.id, timerName: t.name, skin: t.skin, type: 'deleted', total: elapsedOf(t, now) }),
      }
    }

    case 'setSkin':
      return {
        ...state,
        timers: state.timers.map((t) => (t.id === action.id ? { ...t, skin: action.skin } : t)),
      }

    case 'clearHistory':
      return { ...state, history: [] }

    case 'clearAll':
      return emptyState

    default:
      return state
  }
}

export function useTimerStore() {
  const [state, dispatch] = useReducer(reducer, undefined, load)

  // Persist every change so a refresh restores timers (including running ones) and history.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* storage full or unavailable */
    }
  }, [state])

  // Keep multiple open tabs in sync.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) dispatch({ type: 'hydrate', state: load() })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return {
    ...state,
    add: useCallback((name, skin) => dispatch({ type: 'add', name, skin }), []),
    setSkin: useCallback((id, skin) => dispatch({ type: 'setSkin', id, skin }), []),
    start: useCallback((id) => dispatch({ type: 'start', id }), []),
    pause: useCallback((id) => dispatch({ type: 'pause', id }), []),
    reset: useCallback((id) => dispatch({ type: 'reset', id }), []),
    rename: useCallback((id, name) => dispatch({ type: 'rename', id, name }), []),
    remove: useCallback((id) => dispatch({ type: 'remove', id }), []),
    clearHistory: useCallback(() => dispatch({ type: 'clearHistory' }), []),
    clearAll: useCallback(() => dispatch({ type: 'clearAll' }), []),
  }
}
