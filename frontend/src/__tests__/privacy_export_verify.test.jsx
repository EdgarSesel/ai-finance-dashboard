import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, afterEach, test, vi, expect } from 'vitest'
import PrivacyPage from '../pages/PrivacyPage'

// simple fetch mock helper
const originalFetch = global.fetch

beforeEach(() => {
  localStorage.clear()
  // make tests authenticated so export/verification UI appears
  localStorage.setItem('auth_token', 'fake-token')
  localStorage.setItem('auth_email', 'dev@example.com')
  global.fetch = vi.fn((url, opts) => {
    if (url.endsWith('/privacy/export')) {
      return Promise.resolve({ ok: true, json: async () => ({ transactions: [{ id: 1 }], feedback: [] }) })
    }
    if (url.endsWith('/auth/send_verification')) {
      return Promise.resolve({ ok: true, json: async () => ({ status: 'ok' }) })
    }
    if (url.endsWith('/auth/outbox')) {
      return Promise.resolve({ ok: true, json: async () => ({ tokens: [{ email: 'dev@example.com', token: 'dev-token-123' }] }) })
    }
    if (url.endsWith('/auth/verify_email')) {
      return Promise.resolve({ ok: true, json: async () => ({ status: 'ok' }) })
    }
    return Promise.resolve({ ok: false, status: 404, json: async () => ({}) })
  })
  // mock alert and URL helpers
  global.alert = vi.fn()
  URL.createObjectURL = vi.fn(() => 'blob://1')
  URL.revokeObjectURL = vi.fn()
  // prevent jsdom navigation from a.click()
  HTMLAnchorElement.prototype.click = vi.fn()
})

afterEach(() => {
  global.fetch = originalFetch
  vi.resetAllMocks()
  // restore possible overwritten globals
  delete global.alert
})

test('export button calls export endpoint and triggers download', async () => {
  render(<PrivacyPage />)
  const btn = screen.getByText(/Export my data/i)
  fireEvent.click(btn)

  await waitFor(() => expect(global.fetch).toHaveBeenCalled())
  // ensure one of the fetch calls was to /privacy/export
  expect(global.fetch.mock.calls.some(c => /\/privacy\/export$/.test(c[0]))).toBeTruthy()
})

test('verification flow opens modal, shows dev token and verifies', async () => {
  // mock clipboard
  const writeText = vi.fn(() => Promise.resolve())
  Object.assign(navigator, { clipboard: { writeText } })

  render(<PrivacyPage />)
  const all = screen.getAllByText(/Send verification/i)
  const sendButton = all[0]
  fireEvent.click(sendButton)

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/send_verification$/), expect.any(Object)))

  // open modal - choose first if multiple
  const enterBtns = screen.getAllByText(/Enter verification token/i)
  const enterBtn = enterBtns[0]
  fireEvent.click(enterBtn)

  // wait for outbox token to appear (may render in multiple places)
  await waitFor(() => expect(screen.getAllByText(/dev-token-123/).length).toBeGreaterThan(0))

  const copyIcons = screen.getAllByTitle('Copy token')
  fireEvent.click(copyIcons[0])
  await waitFor(() => expect(writeText).toHaveBeenCalled())

  const verifyBtn = screen.getByText(/^Verify$/i)
  fireEvent.click(verifyBtn)

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/verify_email$/), expect.any(Object)))
  // after verify localStorage flag should be set
  expect(localStorage.getItem('email_verified')).toBe('1')
})
