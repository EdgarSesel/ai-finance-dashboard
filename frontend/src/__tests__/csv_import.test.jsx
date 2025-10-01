import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, fireEvent, screen } from '@testing-library/react'
import TransactionsPage from '../pages/TransactionsPage'

// mock PapaParse (provide default export)
vi.mock('papaparse', () => ({ default: { parse: (file, opts) => {
  const data = [{ merchant: 'Coffee', date: '2025-01-01', amount: '4.5' }]
  // call complete async to mimic real Papa.parse
  setTimeout(() => opts && opts.complete && opts.complete({ data, meta: { fields: ['merchant','date','amount'] } }), 0)
  return { data }
} } }))

// mock api client to avoid network calls during mount (provide default export)
vi.mock('../api/client', () => ({ default: { getTransactions: () => Promise.resolve([]), getAccounts: () => Promise.resolve([]) } }))

describe('CSV import', () => {
  beforeEach(() => { localStorage.setItem('privacy_consent', '1') })
  it('parses CSV and opens mapping and imports rows', async () => {
    render(<TransactionsPage />)
    const file = new File(["merchant,date,amount\nCoffee,2025-01-01,4.5"], 'test.csv', { type: 'text/csv' })
    const fileInput = document.querySelector('input[type=file]')
    await fireEvent.change(fileInput, { target: { files: [file] } })
    // mapping dialog should appear -- find Import button
    const importBtn = await screen.findByText('Import')
    fireEvent.click(importBtn)
    // check that transactions table contains imported merchant
    const merchant = await screen.findByText('Coffee')
    expect(merchant).toBeTruthy()
  })
})
