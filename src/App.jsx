import { useEffect, useRef, useState } from 'react'
import { elapsedOf, useTimerStore } from './useTimerStore'
import { SKINS, nextSkin, skinIndex, skinOf } from './skins'

const pad = (n) => String(n).padStart(2, '0')

function formatDuration(ms) {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

function formatShort(ms) {
  const total = Math.round(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h) return `${h}h ${m}m`
  if (m) return `${m}m ${s}s`
  return `${s}s`
}

const formatClock = (ts) =>
  new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })

/** Re-render on an interval while `active` is true. */
function useNow(active) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [active])
  return active ? now : Date.now()
}

const THEME_KEY = 'align-timer:theme'

/** Light/dark theme: saved choice, else the system preference. Applied as a class on <html>. */
function useTheme() {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#111111' : '#f1ede2')
    try { localStorage.setItem(THEME_KEY, theme) } catch { /* ignore */ }
  }, [theme])
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))]
}

/* ---------- Pixel bits ---------- */
function Sprite({ skin, className = '', light = '#fff', ink = 'var(--color-jet)' }) {
  return (
    <svg viewBox="0 0 12 12" className={`pixelated ${className}`} aria-hidden="true">
      <path d={skin.paths.ink} fill={ink} />
      <path d={skin.paths.hi} fill={light} />
    </svg>
  )
}

/** Blocky icons drawn on a 7×7 pixel grid to match the sprites. */
const PIXEL_ICONS = {
  play: ['XX.....', 'XXXX...', 'XXXXXX.', 'XXXXXXX', 'XXXXXX.', 'XXXX...', 'XX.....'],
  pause: ['XX...XX', 'XX...XX', 'XX...XX', 'XX...XX', 'XX...XX', 'XX...XX', 'XX...XX'],
  reset: ['.XXXXX.', 'XX...XX', 'X......', 'X......', 'X...XXX', 'XX...XX', '.XXXXXX'],
  trash: ['..XXX..', 'XXXXXXX', '.X.X.X.', '.X.X.X.', '.X.X.X.', '.X.X.X.', '.XXXXX.'],
  plus: ['..XXX..', '..XXX..', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '..XXX..', '..XXX..'],
  sun: ['...X...', '.X...X.', '..XXX..', 'X.XXX.X', '..XXX..', '.X...X.', '...X...'],
  moon: ['..XXXX.', '.XXX...', 'XXX....', 'XXX....', 'XXX....', '.XXX...', '..XXXX.'],
}
const ICON_PATHS = Object.fromEntries(
  Object.entries(PIXEL_ICONS).map(([k, rows]) => [
    k,
    rows.flatMap((r, y) => [...r].map((c, x) => (c === 'X' ? `M${x} ${y}h1v1h-1z` : ''))).join(''),
  ]),
)
function PixelIcon({ name, className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 7 7" className={`pixelated shrink-0 ${className}`} aria-hidden="true">
      <path d={ICON_PATHS[name]} fill="currentColor" />
    </svg>
  )
}

function Tag({ children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 border-2 border-ink px-1.5 py-0.5 font-pixel text-[11px] leading-none uppercase ${className}`}>
      {children}
    </span>
  )
}

/* ---------- Add timer form ---------- */
function AddTimerForm({ onAdd, timers }) {
  const [name, setName] = useState('')
  const skinIdx = nextSkin(timers)
  const skin = SKINS[skinIdx]
  const submit = (e) => {
    e.preventDefault()
    onAdd(name.trim() || `Timer ${timers.length + 1}`, skinIdx)
    setName('')
  }
  return (
    <form onSubmit={submit} className="flex gap-3">
      <label className="brut-input flex min-w-0 flex-1 items-center gap-3 bg-surface px-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center border-2 border-ink" style={{ background: skin.bg }} title={`Next up: ${skin.name} ${skin.sprite}`}>
          <Sprite skin={skin} className="h-6 w-6" />
        </span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="NAME IT — e.g. Deep work"
          maxLength={60}
          size={1}
          className="w-full min-w-0 flex-1 bg-transparent py-3 text-base font-bold outline-none placeholder:font-normal placeholder:text-ink/40"
        />
      </label>
      <button
        type="submit"
        className="brut-btn flex shrink-0 items-center gap-2 bg-ink px-4 py-3 font-display text-sm uppercase tracking-wide text-paper sm:px-5"
      >
        <PixelIcon name="plus" className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Add timer</span>
        <span className="sm:hidden">Add</span>
      </button>
    </form>
  )
}

/* ---------- Timer card ---------- */
function TimerCard({ timer, now, onStart, onPause, onRequestReset, onRequestDelete, onRename, onSkin }) {
  const running = Boolean(timer.startedAt)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(timer.name)
  const inputRef = useRef(null)
  const idx = skinIndex(timer)
  const skin = SKINS[idx]

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  const commitRename = () => {
    const name = draft.trim()
    if (name) onRename(timer.id, name)
    else setDraft(timer.name)
    setEditing(false)
  }

  const status = running ? 'Running' : timer.elapsed > 0 ? 'Paused' : 'Ready'

  return (
    <article
      className={`brut anim-pop relative flex flex-col overflow-hidden transition-[transform,box-shadow] duration-100 ${
        running ? '-translate-x-1 -translate-y-1 !shadow-[10px_10px_0_var(--color-ink)]' : ''
      }`}
      style={{ backgroundColor: skin.bg }}
    >
      {/* Tiled pixel-character wallpaper */}
      <div
        className={`pointer-events-none absolute inset-0 ${running ? 'anim-tiles' : ''}`}
        style={{ backgroundImage: skin.tile, backgroundSize: '64px 64px' }}
        aria-hidden="true"
      />

      {/* Title strip */}
      <header className="keep-light relative flex items-center justify-between gap-2 border-b-3 border-ink bg-ink px-3 py-2 text-paper">
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            maxLength={60}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') { setDraft(timer.name); setEditing(false) }
            }}
            className="min-w-0 flex-1 border-2 border-paper bg-transparent px-2 py-0.5 font-display text-base uppercase text-paper outline-none"
          />
        ) : (
          <button
            onClick={() => { setDraft(timer.name); setEditing(true) }}
            className="group min-w-0 text-left"
            title="Click to rename"
          >
            <h2 className="truncate font-display text-base uppercase tracking-wide group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4 sm:text-lg">
              {timer.name}
            </h2>
          </button>
        )}
        <Tag className={`shrink-0 ${running ? 'border-paper bg-paper text-ink' : 'border-paper/50 text-paper/80'}`}>
          <span className={`h-2 w-2 ${running ? 'anim-blink bg-red-600' : 'bg-paper/60'}`} aria-hidden="true" />
          {status}
        </Tag>
      </header>

      {/* Body: time + character */}
      <div className="keep-light relative flex items-end justify-between gap-3 px-4 pt-4 pb-3">
        <div className="min-w-0">
          <p className="font-pixel text-[11px] uppercase opacity-70">
            {skin.sprite} · {running ? 'on the clock' : 'elapsed'}
          </p>
          <div className="font-mono text-[clamp(2.25rem,8vw,3.25rem)] leading-none font-bold tracking-tighter tabular-nums sm:text-[clamp(2.25rem,4.2vw,3.25rem)]">
            {formatDuration(elapsedOf(timer, now))}
          </div>
        </div>
        <button
          onClick={() => onSkin(timer.id, (idx + 1) % SKINS.length)}
          className="group relative shrink-0"
          title="Swap character"
          aria-label="Swap character"
        >
          <Sprite
            skin={skin}
            className={`h-20 w-20 drop-shadow-[3px_3px_0_rgb(0_0_0/0.25)] transition-transform group-hover:-rotate-6 group-active:scale-90 sm:h-24 sm:w-24 ${running ? 'anim-hop' : ''}`}
          />
        </button>
      </div>

      {/* Controls */}
      <div className="keep-light relative flex items-stretch gap-2 px-4 pb-4">
        <button
          onClick={() => (running ? onPause(timer.id) : onStart(timer.id))}
          className={`brut-btn flex flex-1 items-center justify-center gap-2 py-3 font-display text-sm uppercase tracking-wider ${
            running ? 'bg-surface text-ink' : 'bg-ink text-paper'
          }`}
        >
          <PixelIcon name={running ? 'pause' : 'play'} className="h-3.5 w-3.5" />
          {running ? 'Pause' : timer.elapsed > 0 ? 'Resume' : 'Start'}
        </button>
        <button
          onClick={() => onRequestReset(timer.id)}
          disabled={!running && timer.elapsed === 0}
          aria-label="Reset"
          title="Reset"
          className="brut-btn bg-surface px-3.5 text-ink"
        >
          <PixelIcon name="reset" />
        </button>
        <button
          onClick={() => onRequestDelete(timer.id)}
          aria-label="Delete"
          title="Delete"
          className="brut-btn px-3.5 bg-surface text-ink hover:bg-red-100"
        >
          <PixelIcon name="trash" />
        </button>
      </div>
    </article>
  )
}

/* ---------- History ---------- */
const EVENT_STYLE = {
  created: { label: 'New', cls: 'bg-surface' },
  started: { label: 'Start', cls: 'bg-ink text-paper' },
  resumed: { label: 'Resume', cls: 'bg-ink text-paper' },
  paused: { label: 'Pause', cls: 'bg-yellow-300' },
  reset: { label: 'Reset', cls: 'bg-violet-300' },
  renamed: { label: 'Rename', cls: 'bg-surface' },
  deleted: { label: 'Delete', cls: 'bg-red-600 text-white' },
}

function HistoryPanel({ history, timers, onRequestClear }) {
  const timerById = new Map(timers.map((t) => [t.id, t]))

  return (
    <section className="brut flex flex-col bg-surface lg:max-h-[calc(100dvh-10rem)]">
      <div className="flex items-center justify-between border-b-3 border-ink bg-ink px-4 py-2.5 text-paper">
        <h2 className="font-display text-lg uppercase tracking-wide">
          Log <span className="ml-1 font-pixel text-xs text-paper/60">[{history.length}]</span>
        </h2>
        {history.length > 0 && (
          <button
            onClick={onRequestClear}
            className="border-2 border-paper/50 px-2 py-0.5 font-pixel text-[11px] uppercase text-paper/80 transition hover:border-paper hover:text-paper"
          >
            Clear
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <div className="flex gap-2 opacity-30">
            {SKINS.slice(0, 3).map((s) => <Sprite key={s.sprite} skin={s} ink="var(--color-ink)" light="transparent" className="h-8 w-8" />)}
          </div>
          <p className="font-pixel text-xs uppercase">No activity yet</p>
          <p className="text-xs text-ink/50">Starts, pauses and switches get logged here.</p>
        </div>
      ) : (
        <ol className="divide-y-2 divide-ink/10 overflow-y-auto">
          {history.map((h) => {
            const style = EVENT_STYLE[h.type] ?? EVENT_STYLE.renamed
            const skin = skinOf(h.skin != null ? h : timerById.get(h.timerId) ?? h)
            return (
              <li key={h.id} className="flex gap-3 px-3 py-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center border-2 border-ink" style={{ background: skin.bg }}>
                  <Sprite skin={skin} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-2 text-sm">
                      <Tag className={`shrink-0 ${style.cls}`}>{style.label}</Tag>
                      <span className="truncate font-bold">{h.timerName}</span>
                    </p>
                    <time className="shrink-0 text-[11px] tabular-nums text-ink/50">{formatClock(h.at)}</time>
                  </div>
                  {(h.segment != null || h.note || (h.total != null && h.type !== 'started')) && (
                    <p className="mt-1 text-xs text-ink/60">
                      {h.segment != null && <>+{formatShort(h.segment)} this run</>}
                      {h.segment != null && h.total != null && ' · '}
                      {h.total != null && h.type !== 'started' && <>total {formatDuration(h.total)}</>}
                      {h.note && <span className="block truncate sm:inline">{(h.segment != null || h.total != null) && <span className="hidden sm:inline"> · </span>}{h.note}</span>}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

/* ---------- Confirm dialog ---------- */
/**
 * Brutalist confirmation modal on the native <dialog> (focus trap, Esc to cancel, top layer).
 * `request` is { kind: 'reset' | 'delete' | 'clear', id? }; null closes it.
 */
function ConfirmDialog({ request, timers, historyCount, now, onConfirm, onClose }) {
  const ref = useRef(null)
  const last = useRef(request)
  if (request) last.current = request // keep content on screen while closing
  const req = request ?? last.current
  const timer = req?.id ? timers.find((t) => t.id === req.id) : null
  const gone = Boolean(request?.id) && !timer // e.g. deleted from another tab

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (request && !gone && !d.open) d.showModal()
    if ((!request || gone) && d.open) d.close()
  }, [request, gone])

  if (!req) return <dialog ref={ref} />

  const skin = timer ? skinOf(timer) : null
  const time = timer ? formatDuration(elapsedOf(timer, now)) : ''
  const copy = {
    reset: {
      title: 'Reset timer?',
      body: timer?.startedAt
        ? <>It keeps running, starting again from zero. The <b>{time}</b> on it now is cleared.</>
        : <>It goes back to 00:00:00. The <b>{time}</b> on it now is cleared.</>,
      action: 'Reset',
      icon: 'reset',
      danger: false,
    },
    delete: {
      title: 'Delete timer?',
      body: <>The timer and its <b>{time}</b> are removed for good. Its past log entries stay.</>,
      action: 'Delete',
      icon: 'trash',
      danger: true,
    },
    clear: {
      title: 'Clear the log?',
      body: <>All <b>{historyCount}</b> log {historyCount === 1 ? 'entry is' : 'entries are'} removed for good. Your timers aren't touched.</>,
      action: 'Clear log',
      icon: 'trash',
      danger: true,
    },
  }[req.kind]

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()} // backdrop click
      aria-labelledby="confirm-title"
      className="brut m-auto w-[min(26rem,calc(100vw-2rem))] max-w-none overflow-visible bg-surface p-0 text-ink backdrop:bg-black/60 backdrop:backdrop-blur-[2px]"
    >
      <div className="anim-pop">
        <div
          className="keep-light relative flex items-center gap-3 overflow-hidden border-b-3 border-ink px-4 py-3"
          style={{ backgroundColor: skin?.bg ?? (copy.danger ? '#ff6b6b' : '#ffe14d') }}
        >
          {skin && (
            <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: skin.tile, backgroundSize: '64px 64px' }} aria-hidden="true" />
          )}
          <span className="relative grid h-12 w-12 shrink-0 place-items-center border-3 border-ink bg-surface">
            {skin ? <Sprite skin={skin} className="h-9 w-9" /> : <PixelIcon name={copy.icon} className="h-6 w-6" />}
          </span>
          <div className="relative min-w-0">
            <h2 id="confirm-title" className="font-display text-xl leading-tight uppercase">{copy.title}</h2>
            {timer && <p className="truncate font-pixel text-xs uppercase">{timer.name}</p>}
          </div>
        </div>

        <p className="px-4 py-4 text-sm leading-relaxed">{copy.body}</p>

        <form method="dialog" className="flex gap-3 px-4 pb-4">
          <button autoFocus value="cancel" className="brut-btn flex-1 bg-surface py-3 font-display text-sm uppercase tracking-wider">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => { onConfirm(req); ref.current?.close() }}
            className={`brut-btn flex flex-1 items-center justify-center gap-2 py-3 font-display text-sm uppercase tracking-wider ${
              copy.danger ? 'bg-red-600 text-white' : 'bg-ink text-paper'
            }`}
          >
            <PixelIcon name={copy.icon} className="h-3.5 w-3.5" />
            {copy.action}
          </button>
        </form>
      </div>
    </dialog>
  )
}

/* ---------- Now-tracking marquee ---------- */
function Marquee({ timer, now }) {
  const skin = skinOf(timer)
  const chunk = (
    <span className="flex shrink-0 items-center gap-4 pr-4">
      <Sprite skin={skin} ink={skin.bg} light="var(--color-jet)" className="h-5 w-5" />
      <span>Now tracking</span>
      <span style={{ color: skin.bg }}>{timer.name}</span>
      <span className="tabular-nums">{formatDuration(elapsedOf(timer, now))}</span>
      <span aria-hidden="true">✦</span>
    </span>
  )
  return (
    <div className="mb-6 overflow-hidden border-3 border-ink bg-jet py-2 font-pixel text-sm uppercase text-cream" role="status">
      <div className="anim-marquee flex w-max">
        {Array.from({ length: 8 }, (_, i) => <span key={i} className="contents">{chunk}</span>)}
      </div>
    </div>
  )
}

function ThemeToggle({ theme, onToggle }) {
  const dark = theme === 'dark'
  return (
    <button
      onClick={onToggle}
      className="brut-btn flex shrink-0 items-center gap-2 bg-surface px-2.5 py-1.5 font-pixel text-xs uppercase"
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
      title={dark ? 'Light mode' : 'Dark mode'}
    >
      <PixelIcon name={dark ? 'sun' : 'moon'} className="h-3.5 w-3.5" />
      {dark ? 'Light' : 'Dark'}
    </button>
  )
}

/* ---------- App ---------- */
export default function App() {
  const store = useTimerStore()
  const { timers, history } = store
  const running = timers.find((t) => t.startedAt)
  const now = useNow(Boolean(running))
  const [tab, setTab] = useState('timers')
  const [theme, toggleTheme] = useTheme()
  const [pending, setPending] = useState(null) // confirmation request for the dialog
  const confirmAction = (req) => {
    if (req.kind === 'reset') store.reset(req.id)
    else if (req.kind === 'delete') store.remove(req.id)
    else if (req.kind === 'clear') store.clearHistory()
  }

  const totalMs = timers.reduce((sum, t) => sum + elapsedOf(t, now), 0)

  useEffect(() => {
    document.title = running ? `${formatDuration(elapsedOf(running, now))} · ${running.name}` : 'Align Timer'
  }, [running, now])

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
      <header className="py-5 sm:py-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="min-w-0 truncate font-pixel text-[11px] uppercase tracking-widest text-ink/60 sm:text-xs">
            {running ? <span className="anim-blink text-red-600">●</span> : '○'} {running ? 'Rec' : 'Idle'}
            <span className="hidden min-[380px]:inline"> — one timer at a time</span>
          </p>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          {/* "ALIGN/TIMER" is ~7.33em wide in Archivo Black: size it to fit the viewport on one line. */}
          <h1 className="font-display text-[length:min(calc((100vw-3rem)*0.1316),5.5rem)] leading-[0.85] whitespace-nowrap uppercase">
            Align<span className="text-transparent [-webkit-text-stroke:1.5px_var(--color-ink)] sm:[-webkit-text-stroke:2px_var(--color-ink)]">/</span>Timer
          </h1>
          <div className="brut flex w-full items-center justify-between gap-4 bg-[#c6f432] px-4 py-2 text-jet lg:block lg:w-auto lg:text-right">
            <p className="font-pixel text-[11px] uppercase">Total tracked</p>
            <p className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">{formatDuration(totalMs)}</p>
          </div>
        </div>
      </header>

      {running && <Marquee timer={running} now={now} />}

      {/* Mobile / tablet tab switcher */}
      <div className="brut mb-5 grid grid-cols-2 bg-surface lg:hidden">
        {['timers', 'history'].map((t, i) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`py-2.5 font-display text-sm uppercase tracking-wide transition ${i === 1 ? 'border-l-3 border-ink' : ''} ${
              tab === t ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/5'
            }`}
          >
            {t === 'history' ? 'Log' : 'Timers'}{' '}
            <span className="font-pixel text-xs opacity-70">[{t === 'timers' ? timers.length : history.length}]</span>
          </button>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <main className={`min-w-0 flex-col gap-6 ${tab === 'timers' ? 'flex' : 'hidden'} lg:flex`}>
          <AddTimerForm onAdd={store.add} timers={timers} />

          {timers.length === 0 ? (
            <div className="flex flex-col items-center gap-5 border-3 border-dashed border-ink bg-surface/60 px-6 py-14 text-center">
              <div className="flex flex-wrap justify-center gap-2">
                {SKINS.map((s) => (
                  <span key={s.sprite} className="grid h-12 w-12 place-items-center border-2 border-ink" style={{ background: s.bg }}>
                    <Sprite skin={s} className="h-8 w-8" />
                  </span>
                ))}
              </div>
              <div>
                <p className="font-display text-2xl uppercase">No timers yet</p>
                <p className="mt-1 text-sm text-ink/60">Add one above. Each gets its own color and pixel buddy.</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {timers.map((t) => (
                <TimerCard
                  key={t.id}
                  timer={t}
                  now={now}
                  onStart={store.start}
                  onPause={store.pause}
                  onRequestReset={(id) => setPending({ kind: 'reset', id })}
                  onRequestDelete={(id) => setPending({ kind: 'delete', id })}
                  onRename={store.rename}
                  onSkin={store.setSkin}
                />
              ))}
            </div>
          )}
        </main>

        <aside className={`min-w-0 ${tab === 'history' ? 'block' : 'hidden'} lg:sticky lg:top-6 lg:block`}>
          <HistoryPanel history={history} timers={timers} onRequestClear={() => setPending({ kind: 'clear' })} />
        </aside>
      </div>

      <ConfirmDialog
        request={pending}
        timers={timers}
        historyCount={history.length}
        now={now}
        onConfirm={confirmAction}
        onClose={() => setPending(null)}
      />
    </div>
  )
}
