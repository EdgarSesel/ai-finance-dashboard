import { describe, it, expect, vi } from 'vitest'
import axios from 'axios'

// mock axios.create to return an instance with post method
vi.mock('axios', () => {
  return {
    default: {
      create: () => ({
        post: (path, payload) => Promise.resolve({ data: { predictions: ['Restaurants'], confidences: [0.86], manifest: { current_version: 'categorizer-20250101T000000Z-abc123' } } })
      }),
      interceptors: { request: { use: () => {} } }
    }
  }
})

import client from '../api/client'

describe('api client categorize', () => {
  it('returns predictions, confidences and manifest', async () => {
    const res = await client.categorize(['Coffee Shop'])
    expect(res).toBeTruthy()
    expect(res.predictions[0]).toBe('Restaurants')
    expect(res.confidences[0]).toBeCloseTo(0.86)
    expect(res.manifest.current_version).toContain('categorizer-')
  })
})
