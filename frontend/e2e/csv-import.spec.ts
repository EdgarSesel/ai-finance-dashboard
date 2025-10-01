import { test, expect } from '@playwright/test'
import path from 'path'

test('CSV import shows validation dialog and persists good row', async ({ page, request }) => {
  // Get demo token from backend demo_setup endpoint
  const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:8000'
  const demoResp = await request.post(base + '/auth/demo_setup')
  const demoJson = await demoResp.json()
  const token = demoJson?.access_token || demoJson?.token || null
  if (!token) throw new Error('demo token not returned')

  // Seed localStorage with auth token before navigation
  await page.addInitScript((t) => { window.localStorage.setItem('auth_token', t) }, token)

  await page.goto('/')

  // Prepare CSV file with one bad and one good row
  const csvPath = path.resolve(__dirname, 'fixtures', 'small.csv')

  // attach file to hidden input
  const fileInput = await page.locator('input[type=file]')
  await fileInput.setInputFiles(csvPath)

  // Wait for mapping dialog to appear and click Import
  const importBtn = page.locator('button', { hasText: 'Import' })
  await expect(importBtn).toBeVisible()
  await importBtn.click()

  // Wait for validation dialog to appear
  const dialog = page.locator('text=Import validation errors')
  await expect(dialog).toBeVisible()

  // Ensure the error row text is present
  await expect(page.locator('text=Row 0')).toBeVisible()

  // Also ensure the good row shows in the transactions table
  await expect(page.locator('text=Good Row')).toBeVisible()
})
