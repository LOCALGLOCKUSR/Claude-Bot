// Original 16x16 pixel creatures, described as data.
export const BODIES = {
  blob: ['', '', '', '.....######.....', '...##########...', '..############..', '..############..', '.##############.', '.##############.', '.##############.', '################', '################', '################', '.##############.'],
  robot: ['.......##.......', '.......##.......', '..############..', '..############..', '..############..', '################', '################', '################', '..############..', '..############..', '..############..', '..############..', '...##########...'],
  ghost: ['', '.....######.....', '...##########...', '..############..', '..############..', '..############..', '..############..', '..############..', '..############..', '..############..', '..############..', '..############..', '..##.###.###.##.', '..#...#...#...#.'],
  mushroom: ['', '.....######.....', '...##########...', '..############..', '.##############.', '################', '################', '################', '....########....', '....########....', '....########....', '....########....', '...##########...'],
} as const

type Rect = readonly [number, number, number, number]
export const EYES: Record<'round' | 'lines' | 'big' | 'visor', Rect[]> = {
  round: [[4, 7, 2, 2], [10, 7, 2, 2]],
  lines: [[4, 8, 3, 1], [9, 8, 3, 1]],
  big: [[4, 6, 2, 3], [10, 6, 2, 3]],
  visor: [[4, 7, 8, 2]],
}
export const MOUTHS: Record<'smile' | 'flat' | 'open', Rect[]> = {
  smile: [[6, 10, 1, 1], [7, 11, 2, 1], [9, 10, 1, 1]],
  flat: [[6, 11, 4, 1]],
  open: [[7, 10, 2, 2]],
}
export const ACCESSORIES: Record<'none' | 'antenna' | 'crown' | 'headset', Rect[]> = {
  none: [],
  antenna: [[8, 0, 1, 2], [9, 0, 2, 1]],
  crown: [[5, 1, 6, 2], [5, 0, 1, 1], [7, 0, 2, 1], [10, 0, 1, 1]],
  headset: [[3, 2, 10, 1], [1, 5, 2, 4], [13, 5, 2, 4], [2, 3, 1, 2], [13, 3, 1, 2]],
}
export const COLORS = ['#4ADE80', '#B49CFF', '#FFB066', '#67D8EF', '#FF8FB1'] as const

export interface Avatar {
  body: keyof typeof BODIES
  eyes: keyof typeof EYES
  mouth: keyof typeof MOUTHS
  accessory: keyof typeof ACCESSORIES
  color: (typeof COLORS)[number]
}
export const DEFAULT_AVATAR: Avatar = { body: 'blob', eyes: 'round', mouth: 'smile', accessory: 'antenna', color: '#4ADE80' }

export function bodyPath(rows: readonly string[]): string {
  return rows
    .map((row, y) => [...row.matchAll(/#+/g)].map((m) => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`).join(''))
    .join('')
}
export function rectPath(rects: readonly Rect[]): string {
  return rects.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h-${w}z`).join('')
}
