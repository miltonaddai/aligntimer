/**
 * Original 12×12 pixel characters. Legend: X = ink, o = highlight, . = empty.
 * Each skin pairs a character with a card color.
 */
const SPRITES = {
  cat: [
    '............',
    '.X........X.',
    '.XX......XX.',
    '.XXXXXXXXXX.',
    'XXXXXXXXXXXX',
    'XXoXXXXXXoXX',
    'XXoXXXXXXoXX',
    'XXXXXooXXXXX',
    'XXXXXXXXXXXX',
    '.XXXXXXXXXX.',
    '..XX....XX..',
    '............',
  ],
  bot: [
    '.....XX.....',
    '.....XX.....',
    '..XXXXXXXX..',
    '..XXXXXXXX..',
    '.XXooXXooXX.',
    '.XXooXXooXX.',
    '.XXXXXXXXXX.',
    '.XXoXoXoXXX.',
    '..XXXXXXXX..',
    '...XX..XX...',
    '..XXX..XXX..',
    '............',
  ],
  slime: [
    '............',
    '............',
    '.....XX.....',
    '....XXXX....',
    '...XXXXXX...',
    '..XXXXXXXX..',
    '.XXoXXXXoXX.',
    '.XXoXXXXoXX.',
    'XXXXXXXXXXXX',
    'XXXXXooXXXXX',
    'XXXXXXXXXXXX',
    '.XXXXXXXXXX.',
  ],
  frog: [
    '............',
    '.XXX....XXX.',
    'XXoXX..XXoXX',
    'XXXXXXXXXXXX',
    'XXXXXXXXXXXX',
    'XoXXXXXXXXoX',
    'XXooooooooXX',
    '.XXXXXXXXXX.',
    'XXXXXXXXXXXX',
    'XX.XX..XX.XX',
    '............',
    '............',
  ],
  owl: [
    '..X......X..',
    '..XXXXXXXX..',
    '.XXXXXXXXXX.',
    '.XoooXXoooX.',
    '.XoXoXXoXoX.',
    '.XoooXXoooX.',
    '.XXXXooXXXX.',
    '.XXXXXXXXXX.',
    '.XXoXXXXoXX.',
    '..XXXXXXXX..',
    '...X....X...',
    '............',
  ],
  rocket: [
    '.....XX.....',
    '....XXXX....',
    '....XXXX....',
    '...XXooXX...',
    '...XXooXX...',
    '...XXXXXX...',
    '...XXXXXX...',
    '..XXXXXXXX..',
    '.XXXXXXXXXX.',
    '.XX.XXXX.XX.',
    '.....oo.....',
    '....o..o....',
  ],
  bunny: [
    '..XX....XX..',
    '..XX....XX..',
    '..XX....XX..',
    '..XXX..XXX..',
    '.XXXXXXXXXX.',
    '.XXoXXXXoXX.',
    '.XXXXXXXXXX.',
    '.XXXXooXXXX.',
    '..XXXXXXXX..',
    '.XXXXXXXXXX.',
    '.XXXXXXXXXX.',
    '..XX....XX..',
  ],
  crab: [
    '............',
    'XX........XX',
    'X.X......X.X',
    'XXX......XXX',
    '.X..XXXX..X.',
    '..XXXXXXXX..',
    '.XXoXXXXoXX.',
    'XXXXXXXXXXXX',
    '.XXXXXXXXXX.',
    'X.XX....XX.X',
    'X..X....X..X',
    '............',
  ],
}

/** Turn a grid into two SVG path strings (ink + highlight), one 1×1 square per pixel. */
function toPaths(grid, ox = 0, oy = 0) {
  let ink = ''
  let hi = ''
  grid.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const d = `M${x + ox} ${y + oy}h1v1h-1z`
      if (ch === 'X') ink += d
      else if (ch === 'o') hi += d
    }),
  )
  return { ink, hi }
}

/** A tiling background: two faint copies of the sprite, staggered in a 32×32 cell. */
function toTile(grid) {
  const a = toPaths(grid, 2, 2)
  const b = toPaths(grid, 18, 18)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><path fill="#000" fill-opacity=".09" d="${a.ink}${b.ink}"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

const PALETTE = [
  { name: 'Lime', bg: '#c6f432', sprite: 'cat' },
  { name: 'Pink', bg: '#ff7ad9', sprite: 'bot' },
  { name: 'Cyan', bg: '#5ce1ff', sprite: 'slime' },
  { name: 'Orange', bg: '#ff9248', sprite: 'frog' },
  { name: 'Yellow', bg: '#ffe14d', sprite: 'owl' },
  { name: 'Violet', bg: '#b49bff', sprite: 'rocket' },
  { name: 'Coral', bg: '#ff6b6b', sprite: 'bunny' },
  { name: 'Mint', bg: '#6dffb4', sprite: 'crab' },
]

export const SKINS = PALETTE.map((p) => ({
  ...p,
  paths: toPaths(SPRITES[p.sprite]),
  tile: toTile(SPRITES[p.sprite]),
}))

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

/** Skin index for a timer (or history entry); older data without a skin gets a stable one from its id. */
export const skinIndex = (obj) =>
  Number.isInteger(obj?.skin) ? obj.skin % SKINS.length : hash(obj?.timerId ?? obj?.id ?? '') % SKINS.length

export const skinOf = (obj) => SKINS[skinIndex(obj)]

/** First skin not used by any current timer, so new timers look distinct. */
export function nextSkin(timers) {
  const used = new Set(timers.map(skinIndex))
  for (let i = 0; i < SKINS.length; i++) if (!used.has(i)) return i
  return timers.length % SKINS.length
}
