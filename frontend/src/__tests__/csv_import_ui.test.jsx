import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import TransactionsPage from '../pages/TransactionsPage'

// Mock PapaParse to immediately return two rows (one invalid amount, one valid)
vi.mock('papaparse', () => ({ default: { parse: (file, opts) => {
  const data = [
    { merchant: 'BadRow', date: '2025-01-03', amount: 'not-a-number' },
    { merchant: 'Good Row', date: '2025-01-04', amount: '-12.0' }
  ]
  setTimeout(() => opts && opts.complete && opts.complete({ data, meta: { fields: ['merchant','date','amount'] } }), 0)
  return { data }
} } }))

// mock api client to avoid network calls during mount
vi.mock('../api/client', () => ({ default: { getTransactions: () => Promise.resolve([]), getAccounts: () => Promise.resolve([]) } }))

describe('CSV import UI', () => {
  beforeEach(() => {
    localStorage.setItem('privacy_consent', '1')
  })

  it('disables Import button while request is running and shows validation dialog on server validation errors', async () => {
    // prepare a controllable fetch promise
    let resolveFetch
    const mockResponse = { status: 'ok', inserted: ['import-good-1'], results: [ { row: 0, status: 'error', message: 'amount must be a number', field: 'amount' }, { row: 1, status: 'ok', id: 'import-good-1' } ] }
    global.fetch = vi.fn(() => new Promise((res) => { resolveFetch = () => res({ ok: true, json: () => Promise.resolve(mockResponse) }) }))

    render(<TransactionsPage />)

    // simulate user selecting CSV file
    const file = new File(["merchant,date,amount\nBadRow,2025-01-03,not-a-number\nGood Row,2025-01-04,-12.0"], 'test.csv', { type: 'text/csv' })
    const fileInput = document.querySelector('input[type=file]')
    await fireEvent.change(fileInput, { target: { files: [file] } })

    // mapping dialog should appear and Import button should be present
  const importBtn = await screen.findByRole('button', { name: /^Import$/i })
  expect(importBtn).toBeTruthy()

    // click import; this should trigger fetch and disable the button (showing 'Importing…')
    fireEvent.click(importBtn)

    // the UI sets the button disabled and changes text; check disabled state
  expect(importBtn.disabled).toBe(true)

    // resolve fetch
    await waitFor(() => { resolveFetch() })

    // after response, validation dialog should appear with error details
  const dialogTitle = await screen.findByText(/Import validation errors/i)
  expect(dialogTitle).toBeTruthy()
  const errorRow = await screen.findByText(/Row 0: amount — amount must be a number/i)
  expect(errorRow).toBeTruthy()

    // cleanup
    delete global.fetch
  })
})
