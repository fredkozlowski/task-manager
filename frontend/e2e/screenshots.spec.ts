import { expect, test } from '@playwright/test'
import { addTask, registerViaUi, taskRow, uniqueEmail } from './helpers'

const SHOTS_DIR =
  '/private/tmp/claude-501/-Users-fkozlowski-function-health-take-home/' +
  '91482090-d907-4a8f-a446-c424382d894d/scratchpad/shots'

// Captures reference screenshots during a passing run. Each shot waits for a concrete
// UI state before firing, so screenshotting never introduces flakiness.
test('capture reference screenshots', async ({ page }) => {
  // 1) Auth screen (login mode).
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  await page.screenshot({ path: `${SHOTS_DIR}/01-auth-screen.png`, fullPage: true })

  // Sign up and build a list with mixed states: overdue, upcoming, undated, completed.
  await registerViaUi(page, uniqueEmail('shots'))
  await addTask(page, 'Overdue invoice', '2020-01-01')
  await addTask(page, 'Upcoming review', '2030-09-09')
  await addTask(page, 'Loose end')
  await addTask(page, 'Wrapped up', '2029-02-02')

  // Complete one so the list shows a completed row too (click + poll; the refetch
  // remounts the row).
  await taskRow(page, 'Wrapped up').getByRole('checkbox').click()
  await expect(taskRow(page, 'Wrapped up').getByRole('checkbox')).toBeChecked()
  // Confirm the overdue treatment rendered before shooting.
  await expect(taskRow(page, 'Overdue invoice').locator('.task-due-overdue')).toBeVisible()

  // 2) Task list with several tasks in mixed states.
  await page.screenshot({ path: `${SHOTS_DIR}/02-task-list.png`, fullPage: true })

  // 3) Edit form open, pre-populated.
  await taskRow(page, 'Upcoming review').getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
  await page.screenshot({ path: `${SHOTS_DIR}/03-edit-form.png`, fullPage: true })
  await page.getByRole('button', { name: 'Cancel' }).click()

  // 4) Undo toast visible after a delete.
  await taskRow(page, 'Loose end').getByRole('button', { name: 'Delete' }).click()
  const toast = page.getByRole('status').filter({ hasText: 'Deleted' })
  await expect(toast).toBeVisible()
  await page.screenshot({ path: `${SHOTS_DIR}/04-undo-toast.png`, fullPage: true })
})
