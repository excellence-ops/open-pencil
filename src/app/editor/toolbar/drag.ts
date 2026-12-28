import { useEventListener } from '@vueuse/core'
import { computed, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'

import type { Rect } from '@open-pencil/scene-graph/primitives'

import { canvasOverlayObstacles } from '@/app/editor/canvas/obstacles'
import type { ToolbarDock } from '@/app/editor/toolbar/dock'
import {
  clearToolbar,
  dockForPlace,
  holdToolbar,
  type ToolbarArea,
  type ToolbarPlace
} from '@/app/editor/toolbar/place'
import { remToPx } from '@/app/shell/root-font-size'

interface ToolbarDragState {
  pointerId: number
  /** Where the pointer took hold, and where the toolbar was then. */
  pointer: ToolbarPlace
  from: ToolbarPlace
  at: ToolbarPlace
  area: ToolbarArea
}

/**
 * Drags the toolbar anywhere over its canvas by its grip. It follows the pointer, held inside the
 * canvas and drawn to the places it docks; let go over other floating UI, it moves to the nearest
 * free place. Escape, or losing the pointer, leaves it where it was.
 */
export function useToolbarDrag(
  toolbar: MaybeRefOrGetter<HTMLElement | null>,
  dock: MaybeRefOrGetter<ToolbarDock>,
  direction: MaybeRefOrGetter<'ltr' | 'rtl'>,
  drop: (dock: ToolbarDock) => void
) {
  const state = shallowRef<ToolbarDragState | null>(null)
  /** Turns distances along x into the reading direction. */
  const sign = computed(() => (toValue(direction) === 'rtl' ? -1 : 1))

  function start(event: PointerEvent) {
    const element = toValue(toolbar)
    const canvas = element?.parentElement?.getBoundingClientRect()
    if (!element || !canvas || event.button !== 0 || !(event.currentTarget instanceof Element)) {
      return
    }
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const box = element.getBoundingClientRect()
    const from = {
      x: sign.value === 1 ? box.left - canvas.left : canvas.right - box.right,
      y: box.top - canvas.top
    }
    state.value = {
      pointerId: event.pointerId,
      pointer: { x: event.clientX, y: event.clientY },
      from,
      at: from,
      area: {
        canvas: { width: canvas.width, height: canvas.height },
        toolbar: { width: box.width, height: box.height },
        rem: remToPx(1)
      }
    }
  }

  function move(event: PointerEvent) {
    const drag = state.value
    if (event.pointerId !== drag?.pointerId) return
    const at = {
      x: drag.from.x + (event.clientX - drag.pointer.x) * sign.value,
      y: drag.from.y + event.clientY - drag.pointer.y
    }
    state.value = { ...drag, at: holdToolbar(at, drag.area) }
  }

  function obstacles(area: ToolbarArea): Rect[] {
    const element = toValue(toolbar)
    return canvasOverlayObstacles(element?.parentElement ?? null, element).map((rect) =>
      sign.value === 1 ? rect : { ...rect, x: area.canvas.width - rect.x - rect.width }
    )
  }

  function end(event: PointerEvent) {
    const drag = state.value
    if (event.pointerId !== drag?.pointerId) return
    state.value = null
    // A press that never moved, as a double-click starts with, leaves the toolbar alone.
    if (drag.at === drag.from) return
    const place = clearToolbar(drag.at, drag.area, obstacles(drag.area))
    drop(dockForPlace(place, drag.area, toValue(dock)))
  }

  function cancel() {
    state.value = null
  }

  useEventListener(
    () => (state.value ? window : null),
    'keydown',
    (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      cancel()
    },
    { capture: true }
  )

  /** Carries the toolbar from its saved place while it is dragged. */
  const style = computed(() => {
    if (!state.value) return undefined
    const { at, from } = state.value
    return { transform: `translate(${(at.x - from.x) * sign.value}px, ${at.y - from.y}px)` }
  })

  return { style, start, move, end, cancel }
}
