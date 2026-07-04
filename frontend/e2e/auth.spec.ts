import { expect, test } from '@playwright/test'
import { PASSWORD, registerViaUi, uniqueEmail } from './helpers'

test('register lands in the task app, signed in with an empty list', async ({ page }) => {
  const email = uniqueEmail('reg')
  await registerViaUi(page, email)

  // Signed in: email + Sign out visible, and a brand-new account has no tasks.
  await expect(page.getByText(email)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(page.getByText('No tasks here yet.')).toBeVisible()
  await expect(page.locator('.task-list')).toHaveCount(0)
})

test('logout returns to the auth screen', async ({ page }) => {
  const email = uniqueEmail('logout')
  await registerViaUi(page, email)

  await page.getByRole('button', { name: 'Sign out' }).click()

  // Back at auth: the login submit button is shown, the app header is gone.
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0)
})

test('login with the wrong password shows a generic error and keeps the email', async ({
  page,
}) => {
  const email = uniqueEmail('wrongpw')
  await registerViaUi(page, email)
  await page.getByRole('button', { name: 'Sign out' }).click()

  // Now on the login screen; submit the right email but a wrong password.
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('totally-wrong-password')
  await page.getByRole('button', { name: 'Sign in' }).click()

  // Generic message (no account-enumeration oracle), shown inline.
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password.')
  // The email field still contains exactly what was typed.
  await expect(page.getByLabel('Email')).toHaveValue(email)
  // Still on the auth screen.
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
})

test('registering an already-used email shows an error and preserves inputs', async ({
  page,
}) => {
  const email = uniqueEmail('dup')
  // First registration succeeds and signs us in; sign out to reach the auth screen.
  await registerViaUi(page, email)
  await page.getByRole('button', { name: 'Sign out' }).click()

  // Try to register the same email again.
  await page.getByRole('button', { name: 'Register' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()

  // An error is surfaced and inputs are not eaten.
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue(email)
  await expect(page.getByLabel('Password')).toHaveValue(PASSWORD)
  // Still on the register screen (not signed in).
  await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible()
})

test('an unauthenticated deep visit shows the auth screen', async ({ page }) => {
  await page.goto('/some/deep/path')

  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0)
})
