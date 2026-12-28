import { describe, expect, test } from 'bun:test'

import type { ToolbarDock } from '@/app/editor/toolbar/dock'
import { clearToolbar, dockForPlace, holdToolbar } from '@/app/editor/toolbar/place'

const area = {
  canvas: { width: 1200, height: 800 },
  toolbar: { width: 360, height: 40 },
  rem: 16
}
const upright = { ...area, toolbar: { width: 40, height: 360 } }
const bottom: ToolbarDock = { side: 'bottom', align: 'center', at: null }
const left: ToolbarDock = { side: 'left', align: 'center', at: null }

describe('holdToolbar', () => {
  test('leaves the toolbar wherever it is dragged', () => {
    expect(holdToolbar({ x: 200, y: 300 }, area)).toEqual({ x: 200, y: 300 })
  })

  test('keeps it inside the canvas', () => {
    expect(holdToolbar({ x: -500, y: 5000 }, area)).toEqual({ x: 32, y: 744 })
  })

  test('draws it to an edge or the middle when it is near', () => {
    expect(holdToolbar({ x: 411, y: 735 }, area)).toEqual({ x: 420, y: 744 })
    expect(holdToolbar({ x: 400, y: 725 }, area)).toEqual({ x: 400, y: 725 })
  })
})

describe('clearToolbar', () => {
  test('moves the toolbar off other floating UI, by the shortest way', () => {
    const minimap = { x: 1000, y: 600, width: 160, height: 120 }
    expect(clearToolbar({ x: 800, y: 580 }, area, [minimap])).toEqual({ x: 800, y: 552 })
    expect(clearToolbar({ x: 200, y: 580 }, area, [minimap])).toEqual({ x: 200, y: 580 })
  })

  test('stays put when nothing is free', () => {
    const everything = { x: 0, y: 0, width: 1200, height: 800 }
    expect(clearToolbar({ x: 200, y: 300 }, area, [everything])).toEqual({ x: 200, y: 300 })
  })
})

describe('dockForPlace', () => {
  test('docks at the edges its direction allows', () => {
    expect(dockForPlace({ x: 32, y: 32 }, area, bottom)).toEqual({
      side: 'top',
      align: 'start',
      at: null
    })
    expect(dockForPlace({ x: 1144, y: 424 }, upright, left)).toEqual({
      side: 'right',
      align: 'end',
      at: null
    })
  })

  test('keeps any other place as a share of the room, without turning the toolbar', () => {
    expect(dockForPlace({ x: 32, y: 388 }, area, bottom)).toEqual({
      ...bottom,
      at: { x: 0, y: 0.5 }
    })
    expect(dockForPlace({ x: 588, y: 32 }, upright, left)).toEqual({
      ...left,
      at: { x: 0.5, y: 0 }
    })
  })
})
