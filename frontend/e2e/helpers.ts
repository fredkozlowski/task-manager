import { expect, type Page } from '@playwright/test'

/**
 * A fresh, collision-proof email per call. Timestamp keeps runs from colliding with
 * seeded/prior data; the random suffix keeps parallel workers within one run apart.
 */
export function uniqueEmail(tag = 'a'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `e2e-${Date.now()}-${rand}-${tag}@example.com`
}

export const PASSWORD = 'password123'

/** Register a brand-new user through the auth UI and wait until the task app is shown. */
export async function registerViaUi(page: Page, email: string, password = PASSWORD) {
  await page.goto('/')
  // Switch from the default login mode to register.
  await page.getByRole('button', { name: 'Register' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  // Landed in the app signed in: the header shows the email + a Sign out button.
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(page.getByText(email)).toBeVisible()
}

/** Create a task via the add form and wait for the row to appear (refetch settled). */
export async function addTask(page: Page, title: string, dueDate?: string) {
  await page.getByLabel('Task', { exact: true }).fill(title)
  if (dueDate !== undefined) {
    await page.getByLabel('Due date').fill(dueDate)
  }
  await page.getByRole('button', { name: 'Add task' }).click()
  await expect(taskRow(page, title)).toBeVisible()
}

/** The <li> row for a given task title. */
export function taskRow(page: Page, title: string) {
  return page.getByRole('listitem').filter({ hasText: title })
}

/** Ordered list of task titles currently rendered. */
export async function taskTitles(page: Page): Promise<string[]> {
  return page.locator('.task-list .task-title').allInnerTexts()
}

/**
 * The currently-open inline edit form. Scoping here disambiguates its "Task" / "Due
 * date" labels from the identical labels on the always-present add form.
 */
export function editForm(page: Page) {
  return page.locator('form.task-edit')
}
