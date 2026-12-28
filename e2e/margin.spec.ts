import { expect, test, type Page } from '@playwright/test'

async function openSampleRecord(page: Page, name = 'Aarav') {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Know which chapter to open/ })).toBeVisible()
  await page.getByLabel(/Your name/).fill(name)
  await page.getByLabel('Explore with sample data').check()
  await page.getByRole('button', { name: /Open sample record/ }).click()
  await expect(page.locator('.app-shell')).toBeVisible()
  await expect(page.locator('.sample-banner')).toContainText('Sample data is on')
}

async function nav(page: Page, label: string) {
  await page.getByRole('navigation', { name: 'Study' }).getByRole('link', { name: label }).click()
}

test('sample record: edit, delete, chapters, revision and goal switch keep data', async ({ page }) => {
  await openSampleRecord(page)

  // Dashboard reads the sample record and names the student.
  await expect(page.locator('h1')).toContainText('Aarav')
  await expect(page.getByText('This week’s focus')).toBeVisible()
  await expect(page.locator('.lead-note')).toContainText('Physics trails Mathematics by 12 points')

  // Focus action can be ticked and is counted.
  const firstFocus = page.locator('.focus-item').first().getByRole('checkbox')
  await firstFocus.click()
  await expect(firstFocus).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('1 of 3 done')).toBeVisible()

  // Papers list shows all eight sample papers.
  await nav(page, 'Papers')
  await expect(page.getByRole('heading', { name: 'Papers', exact: true })).toBeVisible()
  await expect(page.locator('.paper-row')).toHaveCount(8)

  // Open latest paper, edit its title and score, then confirm on the detail page.
  await page.locator('.paper-row').first().click()
  await expect(page.getByRole('heading', { name: 'JEE Main full mock 1' })).toBeVisible()
  await page.getByRole('link', { name: 'Edit paper' }).click()
  await expect(page.getByRole('heading', { name: 'Edit paper' })).toBeVisible()
  await page.getByLabel('Title', { exact: true }).fill('JEE Main full mock 1 (edited)')
  await page.getByRole('button', { name: 'Save changes' }).first().click()
  await expect(page).toHaveURL(/#\/papers\/sample-paper-08$/)
  await expect(page.getByRole('heading', { name: 'JEE Main full mock 1 (edited)' })).toBeVisible()

  // Delete with confirmation and check the list count drops.
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete paper' }).click()
  await expect(page).toHaveURL(/#\/papers$/)
  await expect(page.locator('.paper-row')).toHaveCount(7)

  // Progress page with a subject filter narrows readings.
  await nav(page, 'Progress')
  await expect(page.getByRole('heading', { name: 'Performance', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Physics', exact: true }).click()
  await expect(page.getByText(/With a subject selected, each paper is scored from that subject/)).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()

  // Syllabus: search, rate a chapter by hand, note, and reset back to auto.
  await nav(page, 'Syllabus')
  await expect(page.getByRole('heading', { name: 'Syllabus' })).toBeVisible()
  await page.getByLabel('Search chapters').fill('Equilibrium')
  await page.getByRole('radio', { name: 'Re-learn (retention)' }).first().click()
  await expect(page.getByText(/set to Re-learn by hand/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset to auto' }).first()).toBeVisible()
  await page.getByRole('button', { name: /Add note for Equilibrium/ }).click()
  await page.getByLabel('Note for Equilibrium').fill('Redo NCERT examples 7.1–7.6 before Sunday.')
  await page.getByRole('button', { name: 'Save note' }).click()
  await expect(page.getByText('Redo NCERT examples 7.1–7.6 before Sunday.')).toBeVisible()
  await page.getByRole('button', { name: 'Reset to auto' }).first().click()
  await expect(page.getByRole('button', { name: 'Reset to auto' })).toHaveCount(0)

  // Revision tab lists the queue and lets a pass be logged.
  await page.getByRole('tab', { name: 'Revision' }).click()
  await expect(page).toHaveURL(/tab=revision/)
  await expect(page.getByRole('heading', { name: 'Overdue' })).toBeVisible()
  const queueBefore = await page.locator('.queue-row').count()
  await page.locator('.queue-row').first().getByRole('button', { name: 'Revised today' }).click()
  await expect(page.locator('.toast-region')).toContainText('revised. Next check')
  await page.locator('.queue-row').first().getByRole('button', { name: 'Mark solid' }).click()
  await expect(page.locator('.queue-row')).toHaveCount(queueBefore - 1)

  // Settings: switch goal, add custom subject and chapter, verify data survives.
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.locator('label.choice-card', { hasText: 'NEET' }).first().click()
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.locator('.toast-region')).toContainText('Profile saved')
  await page.getByLabel('Subject name').fill('Computer Science')
  await page.getByRole('button', { name: 'Add subject' }).click()
  await expect(page.locator('.ruled-list').getByText('Computer Science')).toBeVisible()
  await page.getByLabel('Chapter title').fill('Python basics')
  await page.getByLabel('Subject', { exact: true }).selectOption({ label: 'Computer Science' })
  await page.getByRole('button', { name: 'Add chapter' }).click()
  await expect(page.getByText('Python basics', { exact: true })).toBeVisible()

  // Papers, notes and progress survived the goal switch.
  await nav(page, 'Papers')
  await expect(page.locator('.paper-row')).toHaveCount(7)
  await nav(page, 'Syllabus')
  await page.getByLabel('Search chapters').fill('Equilibrium')
  await expect(page.getByText('Redo NCERT examples 7.1–7.6 before Sunday.')).toBeVisible()

  // Fresh page load keeps the record (IndexedDB persistence).
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Syllabus' })).toBeVisible()
  await page.getByLabel('Search chapters').fill('Equilibrium')
  await expect(page.getByText('Redo NCERT examples 7.1–7.6 before Sunday.')).toBeVisible()
})

test('custom paper: validation, template, save, totals and chapter result', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel(/Your name/).fill('Meera')
  await page.getByRole('button', { name: 'Start tracking' }).click()
  await expect(page.locator('.app-shell')).toBeVisible()

  // Empty dashboard is honest about having no papers.
  await expect(page.getByText('Your record starts with your first paper.')).toBeVisible()
  await page.getByRole('link', { name: 'Log your first paper' }).click()
  await expect(page.getByRole('heading', { name: 'Log a paper' })).toBeVisible()

  // Submitting an empty form surfaces validation errors.
  await page.getByRole('button', { name: 'Save paper' }).first().click()
  await expect(page.locator('.error-banner')).toContainText('Nothing was saved')

  // The weekly paper template (Physics, 30 marks) is preselected.
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Weekly paper')
  await page.getByLabel('Title', { exact: true }).fill('Weekly test: Kinematics')
  await page.getByLabel(/Duration/).fill('45')

  // Fill marks and counts for the first section.
  const firstSection = page.locator('.section-card').first()
  await firstSection.getByLabel('Marks obtained', { exact: true }).fill('24')
  await firstSection.getByLabel('Total questions', { exact: true }).fill('15')
  await firstSection.getByLabel('Attempted', { exact: true }).fill('14')
  await firstSection.getByLabel('Correct', { exact: true }).fill('12')
  await firstSection.getByLabel('Concept gap count').fill('2')

  // Add a chapter result: pick Motion in a Straight Line and score 3/6 with a concept error.
  await firstSection.getByRole('button', { name: 'Add chapter result' }).click()
  await firstSection.getByLabel('Chapter for result 1').selectOption({ label: 'Motion in a Straight Line' })
  await firstSection.getByPlaceholder('Marks').fill('3')
  await firstSection.getByPlaceholder('Max').fill('6')
  await firstSection.getByLabel('Main mistake in this chapter').selectOption('concept')

  // Live totals update before saving.
  await expect(page.locator('.form-total')).toContainText('24 / 30 marks')
  await page.getByRole('button', { name: 'Save paper' }).first().click()
  await expect(page).toHaveURL(/#\/papers\/paper-/)
  await expect(page.getByRole('heading', { name: 'Weekly test: Kinematics' })).toBeVisible()
  await expect(page.locator('.score-hero')).toContainText('24')
  await expect(page.getByText('Motion in a Straight Line')).toBeVisible()
  await expect(page.getByText('Concept gap', { exact: true }).first()).toBeVisible()

  // The chapter is auto-flagged for re-learning in Syllabus.
  await nav(page, 'Syllabus')
  await page.getByLabel('Search chapters').fill('Motion in a Straight Line')
  await expect(page.getByText(/Learning · auto from paper/)).toBeVisible()
  await expect(page.getByText(/Re-learn \(automatic\)/)).toBeVisible()
})

test('backup export and import replaces the record with confirmation', async ({ page }) => {
  await openSampleRecord(page, 'Kabir')
  await page.getByRole('link', { name: 'Settings' }).click()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^margin-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const backupPath = await download.path()
  expect(backupPath).toBeTruthy()

  // Wipe everything and confirm the onboarding screen comes back.
  await page.getByRole('button', { name: 'Erase everything' }).click()
  await page.getByRole('button', { name: 'Erase my record' }).click()
  await expect(page.getByRole('heading', { name: /Know which chapter to open/ })).toBeVisible()

  // Start fresh, import the backup, and inspect the confirmation summary first.
  await page.getByLabel(/Your name/).fill('Fresh')
  await page.getByRole('button', { name: 'Start tracking' }).click()
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.locator('input[type="file"]').setInputFiles(backupPath!)
  const dialog = page.getByRole('dialog', { name: /Replace this browser/ })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('8 papers')
  await expect(dialog).toContainText('106 chapter progress entries')
  await dialog.getByRole('button', { name: 'Import and replace' }).click()
  await expect(page.locator('.toast-region')).toContainText('Backup restored')
  await expect(page.locator('.sidebar .profile-chip')).toContainText('Kabir')

  await nav(page, 'Papers')
  await expect(page.locator('.paper-row')).toHaveCount(8)
})

test('sample data can be cleared from the banner while keeping the profile', async ({ page }) => {
  await openSampleRecord(page, 'Isha')
  await page.getByRole('button', { name: 'Clear sample data' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear sample data' }).click()
  await expect(page.locator('.sample-banner')).toHaveCount(0)
  await expect(page.locator('h1')).toContainText('Isha')
  await expect(page.getByText('Your record starts with your first paper.')).toBeVisible()
  await nav(page, 'Papers')
  await expect(page.locator('.empty-state')).toBeVisible()
})
