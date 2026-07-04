import { expect, test } from '@playwright/test'
import {
  addTask,
  editForm,
  registerViaUi,
  taskRow,
  taskTitles,
  uniqueEmail,
} from './helpers'

// Every test gets its own fresh account so state never leaks between tests.
test.beforeEach(async ({ page }) => {
  await registerViaUi(page, uniqueEmail('tasks'))
})

test('creating a task with a due date shows it immediately', async ({ page }) => {
  await addTask(page, 'Draft the quarterly report', '2030-01-15')

  const row = taskRow(page, 'Draft the quarterly report')
  await expect(row).toBeVisible()
  await expect(row.getByText(/Due Jan 15, 2030/)).toBeVisible()
})

test('creating a task without a due date shows it immediately', async ({ page }) => {
  await addTask(page, 'Undated errand')

  const row = taskRow(page, 'Undated errand')
  await expect(row).toBeVisible()
  // No due-date treatment on an undated task.
  await expect(row.locator('.task-due')).toHaveCount(0)
})

test('an empty-title submit is blocked and the form is not cleared', async ({ page }) => {
  const titleInput = page.getByLabel('Task', { exact: true })
  // Whitespace-only title: rejected client-side, input preserved.
  await titleInput.fill('   ')
  await page.getByRole('button', { name: 'Add task' }).click()

  await expect(page.getByRole('alert')).toHaveText('Title is required.')
  await expect(titleInput).toHaveValue('   ')
  // No task row was created.
  await expect(page.locator('.task-list')).toHaveCount(0)
})

test('editing a task pre-populates the form and saving updates the row', async ({ page }) => {
  await addTask(page, 'Original title', '2030-03-03')

  const row = taskRow(page, 'Original title')
  await row.getByRole('button', { name: 'Edit' }).click()

  // The edit form is pre-populated with the current values (scoped to the edit form
  // so its labels don't collide with the identical add-form labels).
  const form = editForm(page)
  const titleInput = form.getByLabel('Task', { exact: true })
  const dueInput = form.getByLabel('Due date')
  await expect(titleInput).toHaveValue('Original title')
  await expect(dueInput).toHaveValue('2030-03-03')

  // Change the title and save.
  await titleInput.fill('Renamed title')
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(taskRow(page, 'Renamed title')).toBeVisible()
  await expect(page.getByText('Original title')).toHaveCount(0)
})

test('completing a task via the checkbox removes it from the Active filter', async ({
  page,
}) => {
  await addTask(page, 'Task to complete')

  // Switch to the Active filter first.
  await page.getByRole('tab', { name: 'Active' }).click()
  const row = taskRow(page, 'Task to complete')
  await expect(row).toBeVisible()

  // Complete it: with a refetch on the Active filter it sinks out of view. (A plain
  // click, not check(): the row is removed by the refetch, so check()'s post-click
  // "is it now checked?" assertion would race against the unmount.)
  await row.getByRole('checkbox').click()
  await expect(taskRow(page, 'Task to complete')).toHaveCount(0)

  // It reappears under the Completed filter, marked done.
  await page.getByRole('tab', { name: 'Completed' }).click()
  const completed = taskRow(page, 'Task to complete')
  await expect(completed).toBeVisible()
  await expect(completed.getByRole('checkbox')).toBeChecked()
})

test('the filter tabs All / Active / Completed behave', async ({ page }) => {
  await addTask(page, 'Active alpha')
  await addTask(page, 'Completed beta')

  // Complete "beta" (click, then poll the remounted checkbox for the settled state).
  await taskRow(page, 'Completed beta').getByRole('checkbox').click()
  await expect(taskRow(page, 'Completed beta').getByRole('checkbox')).toBeChecked()

  // All: both present.
  await page.getByRole('tab', { name: 'All' }).click()
  await expect(taskRow(page, 'Active alpha')).toBeVisible()
  await expect(taskRow(page, 'Completed beta')).toBeVisible()

  // Active: only the incomplete one.
  await page.getByRole('tab', { name: 'Active' }).click()
  await expect(taskRow(page, 'Active alpha')).toBeVisible()
  await expect(taskRow(page, 'Completed beta')).toHaveCount(0)

  // Completed: only the completed one.
  await page.getByRole('tab', { name: 'Completed' }).click()
  await expect(taskRow(page, 'Completed beta')).toBeVisible()
  await expect(taskRow(page, 'Active alpha')).toHaveCount(0)
})

test('the sort control switches between due-date and created ordering', async ({ page }) => {
  // Created first, earlier due date.
  await addTask(page, 'Sortapple', '2027-01-01')
  // Created second, later due date.
  await addTask(page, 'Sortberry', '2030-01-01')

  // Due date (default): ascending by due date → apple then berry.
  await page.getByLabel('Sort by').selectOption('dueDate')
  await expect
    .poll(async () => taskTitles(page))
    .toEqual(['Sortapple', 'Sortberry'])

  // Created: newest first → berry then apple.
  await page.getByLabel('Sort by').selectOption('createdAt')
  await expect
    .poll(async () => taskTitles(page))
    .toEqual(['Sortberry', 'Sortapple'])
})

test('deleting a task shows an undo toast and Undo brings it back', async ({ page }) => {
  await addTask(page, 'Deletable task')

  await taskRow(page, 'Deletable task').getByRole('button', { name: 'Delete' }).click()

  // Row gone, undo toast up.
  await expect(taskRow(page, 'Deletable task')).toHaveCount(0)
  const toast = page.getByRole('status').filter({ hasText: 'Deleted' })
  await expect(toast).toBeVisible()

  // Undo restores it.
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(taskRow(page, 'Deletable task')).toBeVisible()
})

test('letting the undo toast auto-expire keeps the task deleted', async ({ page }) => {
  await addTask(page, 'Permanently gone')

  await taskRow(page, 'Permanently gone').getByRole('button', { name: 'Delete' }).click()

  const toast = page.getByRole('status').filter({ hasText: 'Deleted' })
  await expect(toast).toBeVisible()
  // Let the ~5s cosmetic timer expire on its own (bounded wait on the toast hiding).
  await expect(toast).toBeHidden({ timeout: 8000 })

  // After a reload the task is still gone (the delete was committed server-side).
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(page.getByText('Permanently gone')).toHaveCount(0)
})
