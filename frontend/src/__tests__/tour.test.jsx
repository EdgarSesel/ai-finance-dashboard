import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent, screen } from '@testing-library/react'
import Tour from '../components/Tour'
import { MemoryRouter } from 'react-router-dom'
import { waitFor } from '@testing-library/react'

describe('Tour component', () => {
  it('calls demo_login and stores token when Try demo now is clicked', async () => {
    const fakeResp = { access_token: 'demo-token-123' }
    global.fetch = vi.fn(() => Promise.resolve({ json: () => Promise.resolve(fakeResp) }))
    render(<MemoryRouter><Tour open={true} onClose={() => {}} /></MemoryRouter>)
    const btn = await screen.findByText('Try demo now')
    fireEvent.click(btn)
    // wait for fetch and token to be set
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    await waitFor(() => expect(localStorage.getItem('auth_token')).toBe('demo-token-123'))
  })
})
