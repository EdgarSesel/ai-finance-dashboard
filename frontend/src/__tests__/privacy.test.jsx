import React from 'react'
import { beforeEach, afterEach, test, vi, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import PrivacyPage from '../pages/PrivacyPage'

beforeEach(() => {
  // make test environment authed
  localStorage.setItem('auth_token', 'fake-token')
})

afterEach(() => {
  localStorage.removeItem('auth_token')
  vi.restoreAllMocks()
})

test('displays recorded consents when authenticated', async () => {
  const fakeConsents = { consents: [ { consent_text: 'I agree to demo', created_at: '2025-01-01T00:00:00Z' } ] }
  global.fetch = vi.fn(() => Promise.resolve({ json: () => Promise.resolve(fakeConsents) }))

  render(<PrivacyPage />)

  await waitFor(() => expect(global.fetch).toHaveBeenCalled())

  expect(screen.getByText('Recorded consents')).toBeTruthy()
  expect(screen.getByText('I agree to demo')).toBeTruthy()
})
