import type { Rect, Size } from '@open-pencil/scene-graph/primitives'
import {
  toolbarOrientation,
  type ToolbarAlign,
  type ToolbarOrientation
} from '@open-pencil/vue/primitives/Toolbar'

import type { ToolbarDock } from '@/app/editor/toolbar/dock'

/** The canvas edges the toolbar keeps off, in rem: `src/theme/toolbar.ts` docks it as far in. */
export const TOOLBAR_START_INSET_REM = 2
export const TOOLBAR_END_INSET_REM = 1

/** A place over the canvas, from its top starting corner. */
export interface ToolbarPlace {
  x: number
  y: number
}

/** How near a docked place pulls the toolbar in, and the gap it keeps from other floating UI. */
const SNAP_DISTANCE_PX = 12
const OBSTACLE_GAP_PX = 8

/**
 * Where a dragged toolbar can go, in CSS pixels from the canvas's top starting corner. Boxes are
 * mirrored in a right-to-left interface before they get here.
 */
export interface ToolbarArea {
  canvas: Size
  toolbar: Size
  /** The pixels one rem takes. */
  rem: number
}

/** The first, middle and last place along one axis. */
function stops(canvas: number, toolbar: number, rem: number): Record<ToolbarAlign, number> {
  const start = TOOLBAR_START_INSET_REM * rem
  const end = Math.max(start, canvas - TOOLBAR_END_INSET_REM * rem - toolbar)
  return { start, center: Math.min(end, Math.max(start, (canvas - toolbar) / 2)), end }
}

function areaStops({ canvas, toolbar, rem }: ToolbarArea) {
  return {
    x: stops(canvas.width, toolbar.width, rem),
    y: stops(canvas.height, toolbar.height, rem)
  }
}

function snap(value: number, axis: Record<ToolbarAlign, number>): number {
  const held = Math.min(axis.end, Math.max(axis.start, value))
  const near = [axis.start, axis.center, axis.end].find(
    (stop) => Math.abs(stop - held) <= SNAP_DISTANCE_PX
  )
  return near ?? held
}

/** Keeps a dragged toolbar inside the canvas and pulls it to an edge or the middle when near. */
export function holdToolbar(at: ToolbarPlace, area: ToolbarArea): ToolbarPlace {
  const axes = areaStops(area)
  return { x: snap(at.x, axes.x), y: snap(at.y, axes.y) }
}

function meets(a: Rect, b: Rect, gap: number): boolean {
  return (
    a.x < b.x + b.width + gap &&
    b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap &&
    b.y < a.y + a.height + gap
  )
}

/** The nearest place that covers no other floating UI, or the same one when there is no room. */
export function clearToolbar(
  at: ToolbarPlace,
  area: ToolbarArea,
  obstacles: readonly Rect[]
): ToolbarPlace {
  const free = (place: ToolbarPlace) =>
    !obstacles.some((obstacle) => meets({ ...place, ...area.toolbar }, obstacle, OBSTACLE_GAP_PX))
  if (free(at)) return at
  const { x, y } = areaStops(area)
  const { width, height } = area.toolbar
  const xs = [at.x, x.start, x.end]
  const ys = [at.y, y.start, y.end]
  for (const obstacle of obstacles) {
    xs.push(obstacle.x - width - OBSTACLE_GAP_PX, obstacle.x + obstacle.width + OBSTACLE_GAP_PX)
    ys.push(obstacle.y - height - OBSTACLE_GAP_PX, obstacle.y + obstacle.height + OBSTACLE_GAP_PX)
  }
  const distance = (place: ToolbarPlace) => Math.hypot(place.x - at.x, place.y - at.y)
  return (
    xs
      .flatMap((left) => ys.map((top) => ({ x: left, y: top })))
      .filter(
        (place) => place.x >= x.start && place.x <= x.end && place.y >= y.start && place.y <= y.end
      )
      .filter(free)
      .toSorted((a, b) => distance(a) - distance(b))
      .at(0) ?? at
  )
}

function stopAt(value: number, axis: Record<ToolbarAlign, number>): ToolbarAlign | null {
  const aligns: readonly ToolbarAlign[] = ['start', 'center', 'end']
  return aligns.find((align) => Math.abs(axis[align] - value) < 1) ?? null
}

const share = (value: number, axis: Record<ToolbarAlign, number>) =>
  axis.end > axis.start ? (value - axis.start) / (axis.end - axis.start) : 0

/**
 * The dock to save for a place: the ordinary dock when it is one, else the place as a share of
 * the room, so it stays inside the canvas at any window size. Dragging never turns the toolbar:
 * its orientation belongs to the side picked in the menu or Settings.
 */
export function dockForPlace(at: ToolbarPlace, area: ToolbarArea, dock: ToolbarDock): ToolbarDock {
  const axes = areaStops(area)
  const along: { x: ToolbarAlign | null; y: ToolbarAlign | null } = {
    x: stopAt(at.x, axes.x),
    y: stopAt(at.y, axes.y)
  }
  const orientation: ToolbarOrientation = toolbarOrientation(dock.side)
  if (orientation === 'horizontal' && along.x) {
    if (along.y === 'start') return { side: 'top', align: along.x, at: null }
    if (along.y === 'end') return { side: 'bottom', align: along.x, at: null }
  }
  if (orientation === 'vertical' && along.y) {
    if (along.x === 'start') return { side: 'left', align: along.y, at: null }
    if (along.x === 'end') return { side: 'right', align: along.y, at: null }
  }
  return { ...dock, at: { x: share(at.x, axes.x), y: share(at.y, axes.y) } }
}

/** Places a toolbar at its share of the room, with no measuring, so CSS keeps it there. */
export function freePlaceStyle(at: ToolbarPlace, direction: 'ltr' | 'rtl') {
  const inset = (part: number) =>
    `calc(${TOOLBAR_START_INSET_REM}rem + (100% - ${TOOLBAR_START_INSET_REM + TOOLBAR_END_INSET_REM}rem) * ${part})`
  const x = (direction === 'rtl' ? 1 : -1) * at.x * 100
  return {
    insetInlineStart: inset(at.x),
    top: inset(at.y),
    translate: `${x}% ${-at.y * 100}%`
  }
}
