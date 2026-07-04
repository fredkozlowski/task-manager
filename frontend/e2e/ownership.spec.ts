import { expect, test } from '@playwright/test'
import { addTask, registerViaUi, uniqueEmail } from './helpers'

// Task queries are always user-scoped and foreign/missing rows return 404 (never 403),
// so there is no existence oracle. Two isolated browser contexts prove the isolation.
test('user B never sees user A tasks and cannot mutate them (404)', async ({ browser }) => {
  const contextA = await browser.newContext()
  const contextB = await browser.newContext()
  const pageA = await contextA.newPage()
  const pageB = await contextB.newPage()

  try {
    // User A registers and creates two tasks.
    const emailA = uniqueEmail('owner-a')
    await registerViaUi(pageA, emailA)
    await addTask(pageA, 'A private task one', '2030-05-05')
    await addTask(pageA, 'A private task two')

    // Read A's real task ids from A's own session (A's cookies ride A's request context).
    // Relative path resolves against the config baseURL, which Playwright merges into
    // each context's request context.
    const listRes = await contextA.request.get('/api/tasks?status=all&sort=dueDate')
    expect(listRes.ok()).toBeTruthy()
    const aTasks = (await listRes.json()) as { id: number; title: string }[]
    expect(aTasks.length).toBe(2)
    const aTaskIds = aTasks.map((t) => t.id)

    // User B registers and sees an empty list — never A's tasks.
    const emailB = uniqueEmail('owner-b')
    await registerViaUi(pageB, emailB)
    await expect(pageB.getByText('No tasks here yet.')).toBeVisible()
    await expect(pageB.getByText('A private task one')).toHaveCount(0)
    await expect(pageB.getByText('A private task two')).toHaveCount(0)

    // B's direct API calls against A's task ids (riding B's cookies) return 404.
    for (const id of aTaskIds) {
      const putRes = await contextB.request.put(`/api/tasks/${id}`, {
        data: { title: 'hijacked', dueDate: null, isCompleted: true },
      })
      expect(putRes.status()).toBe(404)

      const delRes = await contextB.request.delete(`/api/tasks/${id}`)
      expect(delRes.status()).toBe(404)
    }

    // A's tasks are untouched from A's side.
    const recheck = await contextA.request.get('/api/tasks?status=all&sort=dueDate')
    const aTasksAfter = (await recheck.json()) as { id: number }[]
    expect(aTasksAfter.length).toBe(2)
  } finally {
    await contextA.close()
    await contextB.close()
  }
})
