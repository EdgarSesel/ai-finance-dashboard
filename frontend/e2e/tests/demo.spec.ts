import { test, expect } from '@playwright/test'

test('try demo seeds workspace and shows demo transactions', async ({ page, baseURL, request }) => {
  // call backend demo_setup to ensure demo data and get token
  const apiBase = process.env.PLAYWRIGHT_BACKEND || (baseURL?.replace(/:\/\/[^/]+/,'http://localhost:8000') || 'http://localhost:8000')
  const r = await request.post(apiBase + '/auth/demo_setup')
  const j = await r.json()
  const token = j.access_token

  // set token in localStorage before visiting the app so the app is authenticated immediately
  await page.addInitScript((t) => { localStorage.setItem('auth_token', t) }, token)

  await page.goto(baseURL || '/')

  // navigate to transactions page
  await page.click('text=Transactions')
  await page.waitForURL('**/transactions', { timeout: 10000 })

  // Assert that demo transaction merchant names are visible
  await expect(page.locator('text=Coffee Shop')).toBeVisible({ timeout: 5000 })
  await expect(page.locator('text=Grocery Mart')).toBeVisible({ timeout: 5000 })
})
