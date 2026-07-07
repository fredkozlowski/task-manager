import { expect, test } from '@playwright/test'
import { addTask, registerViaUi, taskRow, uniqueEmail } from './helpers'

// Due dates are calendar dates: yyyy-MM-dd strings end to end, never parsed into a
// Date. So the date a user picks must render identically at UTC+14 and UTC-11 — the
// two extremes where an instant-based implementation ("2030-05-05" → UTC midnight →
// local rendering) shifts by a day. Overdue detection compares against the *local*
// today string, so it must also hold at both extremes.
for (const timezoneId of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
  test.describe(`in ${timezoneId}`, () => {
    test.use({ timezoneId })

    test('due dates render as the calendar date entered, unshifted', async ({ page }) => {
      await registerViaUi(page, uniqueEmail('tz'))

      await addTask(page, 'Future timezone probe', '2030-05-05')
      await expect(
        taskRow(page, 'Future timezone probe').getByText('Due May 5, 2030'),
      ).toBeVisible()

      await addTask(page, 'Past timezone probe', '2020-01-01')
      await expect(
        taskRow(page, 'Past timezone probe').getByText('Overdue · Jan 1, 2020'),
      ).toBeVisible()
    })
  })
}
