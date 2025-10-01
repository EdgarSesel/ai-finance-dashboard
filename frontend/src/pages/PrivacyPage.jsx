import React, { useEffect, useState, useRef } from 'react'
import { Typography, Paper, Button, List, ListItem, ListItemText, TextField, Chip, Dialog, DialogTitle, DialogContent, DialogActions, IconButton } from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'

export default function PrivacyPage() {
  const [consents, setConsents] = useState([])
  const [authed, setAuthed] = useState(!!localStorage.getItem('auth_token'))

  useEffect(() => {
    const load = async () => {
      if (!authed) return
      try {
        const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
        const token = localStorage.getItem('auth_token')
        const res = await fetch(base + '/privacy/consent', { headers: { Authorization: `Bearer ${token}` } })
        const j = await res.json()
        setConsents(j.consents || [])
      } catch (e) {
        // ignore
      }
    }
    load()
  }, [authed])

  const [exporting, setExporting] = useState(false)
  const [verifyTokenInput, setVerifyTokenInput] = useState('')
  const [sentToken, setSentToken] = useState(null)
  const [emailVerified, setEmailVerified] = useState(false)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [outboxTokens, setOutboxTokens] = useState([])
    const resendTimerRef = useRef(null)

  useEffect(() => {
    // set emailVerified from local cache if available
    setEmailVerified(!!localStorage.getItem('email_verified'))
  }, [])

  const exportData = async () => {
    if (!authed) return
    setExporting(true)
    try {
      const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
      const token = localStorage.getItem('auth_token')
      const res = await fetch(base + '/privacy/export', { headers: { Authorization: `Bearer ${token}` } })
      if (!res.ok) throw new Error('export failed')
      const j = await res.json()
      const blob = new Blob([JSON.stringify(j, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'ai-finance-data-export.json'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      console.error(e)
      alert('Export failed')
    } finally {
      setExporting(false)
    }
  }

  const sendVerification = async () => {
    try {
      const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
      const token = localStorage.getItem('auth_token')
      const res = await fetch(base + '/auth/send_verification', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ email: (localStorage.getItem('auth_email') || '') }) })
      const j = await res.json()
      if (j.status === 'ok') {
        setVerifyOpen(true)
        // start cooldown (30s)
        setResendCooldown(30)
          // clear any existing timer first
          if (resendTimerRef.current) {
            clearInterval(resendTimerRef.current)
            resendTimerRef.current = null
          }
          resendTimerRef.current = setInterval(() => setResendCooldown(c => { if (c <= 1) { if (resendTimerRef.current) { clearInterval(resendTimerRef.current); resendTimerRef.current = null } return 0 } return c - 1 }), 1000)
        // try to fetch dev outbox (only enabled when server exposes it)
        try {
          const ob = await fetch(base + '/auth/outbox')
          if (ob.ok) {
            const oj = await ob.json()
            setOutboxTokens(oj.tokens || [])
            if ((oj.tokens || []).length > 0) {
              setSentToken(oj.tokens[0].token)
            }
          }
        } catch (e) {
          // ignore outbox failure
        }
      } else {
        alert('Failed to send verification')
      }
    } catch (e) {
      console.error(e)
      alert('Failed to send verification')
    }
  }

  const submitVerification = async () => {
    try {
      const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
      const res = await fetch(base + '/auth/verify_email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: verifyTokenInput }) })
      const j = await res.json()
      if (j.status === 'ok') {
        setEmailVerified(true)
        localStorage.setItem('email_verified', '1')
        setVerifyOpen(false)
        setVerifyTokenInput('')
        alert('Email verified')
      } else {
        alert('Verification failed: ' + (j.detail || JSON.stringify(j)))
      }
    } catch (e) {
      console.error(e)
      alert('Verification error')
    }
  }

    // ensure timer is cleaned up on unmount
    useEffect(() => {
      return () => {
        if (resendTimerRef.current) {
          clearInterval(resendTimerRef.current)
          resendTimerRef.current = null
        }
      }
    }, [])

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h5" gutterBottom>Privacy & Data</Typography>
      <Typography variant="body1" paragraph>
        We only use uploaded transaction data to display on your dashboard and to improve categorization when you submit feedback. For demo users data is stored for convenience and may be reset. You can revoke access by logging out. For production deployments, please follow your organization policies.
      </Typography>

      {authed ? (
        <div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
            <Button variant="contained" onClick={exportData} disabled={exporting}>{exporting ? 'Exporting...' : 'Export my data'}</Button>
            {emailVerified ? <Chip label="Email verified" color="success" /> : <Chip label="Email not verified" color="default" />}
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
            <Button variant="outlined" onClick={sendVerification} disabled={resendCooldown > 0}>{resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Send verification'}</Button>
            <Button variant="contained" onClick={() => setVerifyOpen(true)}>Enter verification token</Button>
          </div>

          <Dialog open={verifyOpen} onClose={() => setVerifyOpen(false)}>
            <DialogTitle>Email verification</DialogTitle>
            <DialogContent>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <TextField size="small" label="Verification token" value={verifyTokenInput} onChange={e => setVerifyTokenInput(e.target.value)} />
                <IconButton onClick={() => { navigator.clipboard && navigator.clipboard.writeText(verifyTokenInput) }} title="Copy token"><ContentCopyIcon /></IconButton>
              </div>
              {sentToken && <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}><Typography variant="caption">(dev) latest token:</Typography><code>{sentToken}</code><IconButton title="Copy token" onClick={() => navigator.clipboard && navigator.clipboard.writeText(sentToken)}><ContentCopyIcon /></IconButton></div>}
              {outboxTokens.length > 0 && <div style={{ marginTop: 8 }}><Typography variant="caption">Outbox (dev):</Typography><List>
                {outboxTokens.map((t, i) => <ListItem key={i}><ListItemText primary={t.email} secondary={t.token} /></ListItem>)}
              </List></div>}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setVerifyOpen(false)}>Close</Button>
              <Button variant="contained" onClick={submitVerification}>Verify</Button>
            </DialogActions>
          </Dialog>
          <Typography variant="h6">Recorded consents</Typography>
          <List>
            {consents.length === 0 && <ListItem><ListItemText primary="No recorded consents" /></ListItem>}
            {consents.map((c, i) => (
              <ListItem key={i}><ListItemText primary={c.consent_text} secondary={c.created_at} /></ListItem>
            ))}
          </List>
        </div>
      ) : (
        <div>
          <Typography variant="body2">Sign in to view recorded consents and manage your data.</Typography>
        </div>
      )}
    </Paper>
  )
}
