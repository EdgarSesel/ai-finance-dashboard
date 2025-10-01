import React, { useRef } from 'react'
import Joyride, { STATUS } from 'react-joyride'
import { Box, Button, Typography } from '@mui/material'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import { useNavigate } from 'react-router-dom'

export default function GuidedTour({ run, onFinish }) {
  const nav = useNavigate()
  // uncontrolled Joyride (let Joyride manage stepIndex internally)
  const navigatingRef = useRef(false)
  const joyrideRef = useRef(null)

  const waitForSelector = (selector, timeout = 2000, interval = 100) => {
    return new Promise((resolve, reject) => {
      const start = Date.now()
      const check = () => {
        try {
          if (!selector || selector === 'body') return resolve(true)
          if (document.querySelector(selector)) return resolve(true)
          if (Date.now() - start > timeout) return reject(new Error('timeout'))
          setTimeout(check, interval)
        } catch (e) {
          return reject(e)
        }
      }
      check()
    })
  }

  const tryDemoNow = async () => {
    try {
      const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
      const r = await fetch(base + '/auth/demo_setup', { method: 'POST' })
      const j = await r.json()
      if (j.access_token) {
        localStorage.setItem('auth_token', j.access_token)
        window.dispatchEvent(new Event('authchange'))
        // navigate to transactions and then advance the tour to the transactions step
        nav('/transactions')
        try {
          await waitForSelector('[data-tour="transactions"]', 2500, 100)
          joyrideRef.current?.next()
        } catch (e) {
          // timeout is non-fatal
        }
      }
    } catch (e) {
      // ignore network errors for demo setup
    }
  }

  const steps = [
    {
      target: 'body',
      placement: 'center',
      content: (
        <Box sx={{ textAlign: 'center' }}>
          <UploadFileIcon sx={{ fontSize: 64, color: 'primary.main' }} />
          <Typography variant="h6" sx={{ mt: 1 }}>Welcome to the demo</Typography>
          <Typography sx={{ mt: 1, mb: 2 }}>This quick tour will show you how to import data, view transactions, and teach the model with corrections.</Typography>
        </Box>
      )
    },
    {
      target: '[data-tour="import"]',
      content: 'Import your CSV here to seed transactions for the demo.',
      placement: 'bottom'
    },
    {
      target: '[data-tour="transactions"]',
      content: 'This is the transactions list. Click any row to edit and suggest a category.',
      placement: 'right'
    },
    {
      target: '[data-tour="dashboard"]',
      content: 'The dashboard shows net worth and top categories.',
      placement: 'left'
    }
  ]

  const routeForTarget = (t) => {
    if (!t) return null
    if (t.includes('data-tour="import"') || t.includes('[data-tour="import"]')) return '/privacy'
    if (t.includes('data-tour="transactions"') || t.includes('[data-tour="transactions"]')) return '/transactions'
    if (t.includes('data-tour="dashboard"') || t.includes('[data-tour="dashboard"]')) return '/'
    return null
  }

  const handleCallback = async (data) => {
    try {
      const { status, index, action, type } = data

      // finish on explicit finished/skipped statuses
      if (status === STATUS.FINISHED || status === STATUS.SKIPPED) {
        onFinish && onFinish()
        return
      }

      // handle explicit close/reset actions (e.g., clicking the X or skip)
      const act = (action || '').toString().toLowerCase()
      const t = (type || '').toString().toLowerCase()
      if (act === 'close' || act === 'reset' || act === 'stop' || t.includes('close') || t.includes('stop') || t.includes('tour:end')) {
        onFinish && onFinish()
        return
      }

      // when a step has just finished showing and the user pressed Next, prepare the next step
      if (t === 'step:after' && typeof index === 'number') {
        const nextIndex = index + 1
        if (nextIndex < steps.length) {
          const nextStep = steps[nextIndex]
          const route = routeForTarget(nextStep.target)
          if (route && window.location.pathname !== route) {
            try {
              navigatingRef.current = true
              nav(route)
              await waitForSelector(nextStep.target, 2500, 100)
            } catch (e) {
              // ignore timeout
            } finally {
              navigatingRef.current = false
            }
          }
        }
      }
    } catch (err) {
      console.error('GuidedTour callback error', err, data)
      onFinish && onFinish()
    }
  }

  return (
    <Joyride
      ref={joyrideRef}
      steps={steps}
      run={run}
      // uncontrolled mode
      continuous={true}
      showSkipButton={true}
      showProgress={true}
      disableScrolling={false}
      scrollToFirstStep={true}
      disableBeacon={true}
      styles={{ options: { zIndex: 10000 } }}
      callback={handleCallback}
    />
  )
}
