import type { Page } from '@playwright/test'

import { expect, test as base } from '#tests/e2e/fixtures'
import { CanvasHelper } from '#tests/helpers/canvas'
import { boardDriver } from '#tests/helpers/canvas/board-driver'

const test = base.extend<{ editor: Page }>({
  editor: async ({ page }, use) => {
    await page.goto('/?test')
    await new CanvasHelper(page).waitForInit()
    await use(page)
  }
})

const toolbar = (page: Page) => page.getByTestId('toolbar')

async function boxOf(page: Page, id: string) {
  const box = await page.getByTestId(id).boundingBox()
  if (!box) throw new Error(`${id} is not laid out`)
  return box
}

/** Holds the toolbar's grip and moves it, leaving it held. */
async function holdAndMove(page: Page, x: number, y: number) {
  const grip = await boxOf(page, 'toolbar-grip')
  const from = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + x, from.y + y, { steps: 5 })
}

test('the toolbar stays wherever its grip drops it', async ({ editor }) => {
  const start = await boxOf(editor, 'toolbar')
  await holdAndMove(editor, -90, -260)
  const held = await boxOf(editor, 'toolbar')
  await editor.mouse.up()

  const dropped = await boxOf(editor, 'toolbar')
  expect(dropped.x).toBeCloseTo(start.x - 90, 0)
  expect(dropped.y).toBeCloseTo(start.y - 260, 0)
  expect(dropped.x).toBeCloseTo(held.x, 0)
  expect(dropped.y).toBeCloseTo(held.y, 0)
  // Dragging never turns it.
  await expect(toolbar(editor)).toHaveAttribute('aria-orientation', 'horizontal')

  await editor.reload()
  await new CanvasHelper(editor).waitForInit()
  const reopened = await boxOf(editor, 'toolbar')
  expect(reopened.x).toBeCloseTo(dropped.x, 0)
  expect(reopened.y).toBeCloseTo(dropped.y, 0)

  // A smaller window keeps it in view, and the first size brings it back.
  await editor.setViewportSize({ width: 1000, height: 500 })
  await expect(toolbar(editor)).toBeInViewport({ ratio: 1 })
  await editor.setViewportSize({ width: 1280, height: 800 })
  await expect
    .poll(async () => Math.round((await boxOf(editor, 'toolbar')).y))
    .toBe(Math.round(dropped.y))
})

test('the toolbar docks near an edge and turns only from its menu', async ({ editor }) => {
  await holdAndMove(editor, 0, -2000)
  await editor.mouse.up()
  await expect(editor.locator('[data-side="top"][data-align="center"]')).toBeVisible()

  await holdAndMove(editor, 60, 200)
  await editor.mouse.up()
  await toolbar(editor).click({ button: 'right' })
  const position = editor.getByRole('group', { name: 'Position' })
  await expect(position.getByRole('menuitemradio', { checked: true })).toHaveCount(0)
  await position.getByRole('menuitemradio', { name: 'Left', exact: true }).click()
  await expect(toolbar(editor)).toHaveAttribute('aria-orientation', 'vertical')

  await holdAndMove(editor, 300, 40)
  await editor.mouse.up()
  await expect(toolbar(editor)).toHaveAttribute('aria-orientation', 'vertical')

  await editor.getByTestId('toolbar-grip').dblclick()
  await expect(editor.locator('[data-side="bottom"][data-align="center"]')).toBeVisible()
})

test('Escape puts a dragged toolbar back', async ({ editor }) => {
  const start = await boxOf(editor, 'toolbar')
  await holdAndMove(editor, -90, -260)
  await editor.keyboard.press('Escape')
  await editor.mouse.up()
  expect(await boxOf(editor, 'toolbar')).toEqual(start)
})

test("a board's toolbar moves by its grip too", async ({ editor }) => {
  await boardDriver(() => editor).open()
  const before = await boxOf(editor, 'toolbar')
  await holdAndMove(editor, -150, -200)
  await editor.mouse.up()
  await expect
    .poll(async () => {
      const now = await boxOf(editor, 'toolbar')
      return [Math.round(now.x - before.x), Math.round(now.y - before.y)]
    })
    .toEqual([-150, -200])
})
