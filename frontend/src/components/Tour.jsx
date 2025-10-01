import React, { useState } from 'react'
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Box } from '@mui/material'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import EditIcon from '@mui/icons-material/Edit'
import BarChartIcon from '@mui/icons-material/BarChart'
import { useNavigate } from 'react-router-dom'

export default function Tour({ open, onClose }) {
  const [step, setStep] = useState(0)
  const nav = useNavigate()

  const steps = [
    {
      title: 'Welcome to the demo',
      body: `This quick tour will show you how to import data, view transactions, and teach the model with corrections.`,
      action: () => { nav('/transactions') },
      icon: <UploadFileIcon sx={{ fontSize: 64 }} />,
      hint: 'Click Privacy → Export / Import to upload a CSV.'
    },
    {
      title: 'Edit & Suggest',
      body: `Open a transaction, click Suggest to get the model's prediction and confidence, then Save to teach the model.`,
      action: () => { /* focus transactions page */ },
      icon: <EditIcon sx={{ fontSize: 64 }} />,
      hint: 'Click a transaction to open the editor and try Suggest.'
    },
    {
      title: 'Analytics',
      body: `View your top categories and net worth on the Dashboard. Try uploading a CSV to test with your own data.`,
      action: () => { nav('/') },
      icon: <BarChartIcon sx={{ fontSize: 64 }} />,
      hint: 'Open Dashboard to see charts and KPIs.'
    }
  ]

  const next = () => {
    const s = step + 1
    if (s >= steps.length) {
      onClose()
      setStep(0)
    } else {
      setStep(s)
      // run optional action (navigate to right page)
      steps[s].action?.()
    }
  }

  const prev = () => setStep(s => Math.max(0, s - 1))

  if (!open) return null
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{steps[step].title}</DialogTitle>
      <DialogContent sx={{ textAlign: 'center' }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', mb: 2 }}>
          <Box sx={{ animation: 'pulse 1500ms infinite', '@keyframes pulse': {
            '0%': { transform: 'scale(1)' },
            '50%': { transform: 'scale(1.08)' },
            '100%': { transform: 'scale(1)' }
          } }}>{steps[step].icon}</Box>
        </Box>
        <Typography variant="body1" sx={{ mb: 1 }}>{steps[step].body}</Typography>
        <Typography variant="caption" color="text.secondary">{steps[step].hint}</Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={prev} disabled={step===0}>Back</Button>
        <Button onClick={async () => {
          try {
            const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
            const r = await fetch(base + '/auth/demo_setup', { method: 'POST' })
            const j = await r.json()
            if (j.access_token) {
              localStorage.setItem('auth_token', j.access_token)
              window.dispatchEvent(new Event('authchange'))
              nav('/transactions')
            }
          } catch (e) {
            // ignore
          }
          onClose()
        }} color="secondary">Try demo now</Button>
        <Button onClick={next}>{step === steps.length - 1 ? 'Finish' : 'Next'}</Button>
      </DialogActions>
    </Dialog>
  )
}
