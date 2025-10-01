import React, { useEffect, useState } from 'react'
import { Paper, Typography, Button, Divider, Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Snackbar, Alert } from '@mui/material'
import api, { getManifest, getArtifacts, promote } from '../api/client'

export default function AdminPage(){
  const [manifest, setManifest] = useState(null)
  const [artifacts, setArtifacts] = useState(null)
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [snack, setSnack] = useState({ open: false, message: '', severity: 'info' })
  const [audit, setAudit] = useState([])

  useEffect(() => { fetchAll() }, [])

  const fetchAll = async () => {
    setLoading(true)
    const m = await getManifest()
    setManifest(m)
    const a = await getArtifacts()
    setArtifacts(a)
    // fetch audit logs for admin view
    try {
      const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
      const token = localStorage.getItem('auth_token')
      const res = await fetch(base + '/admin/audit', { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      if (res.ok) {
        const j = await res.json()
        setAudit(j.audit || [])
      }
    } catch (e) {
      // ignore
    }
    try{
      const s = await api.get('/ml/status')
    }catch(e){}
    setLoading(false)
  }

  const doPromote = async (file) => {
    const res = await promote(file)
    if (res && res.status === 'ok') {
      setSnack({ open: true, message: 'Promoted ' + res.promoted, severity: 'success' })
      // refresh
      fetchAll()
    } else {
      setSnack({ open: true, message: 'Error promoting: ' + JSON.stringify(res), severity: 'error' })
    }
  }

  return (
    <>
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6">Admin — Model registry</Typography>
      <Typography variant="body2" sx={{ mt: 1 }}>Use this page to inspect manifest and promote model versions to the stable pointer.</Typography>
      <Divider sx={{ my: 2 }} />
      <div>
        <Typography variant="subtitle1">Manifest</Typography>
        <pre style={{ whiteSpace: 'pre-wrap' }}>{manifest ? JSON.stringify(manifest, null, 2) : 'no manifest'}</pre>
      </div>
      <div>
        <Typography variant="subtitle1">Audit log</Typography>
        <div style={{ maxHeight: 220, overflow: 'auto', border: '1px solid #eee', padding: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr><th style={{ textAlign: 'left' }}>When</th><th style={{ textAlign: 'left' }}>Action</th><th style={{ textAlign: 'left' }}>Details</th></tr>
            </thead>
            <tbody>
              {audit.length === 0 && <tr><td colSpan={3}>No audit entries</td></tr>}
              {audit.map(a => (
                <tr key={a.id}><td style={{ padding: 6 }}>{a.created_at}</td><td style={{ padding: 6 }}>{a.action}</td><td style={{ padding: 6 }}>{a.details}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Divider sx={{ my: 2 }} />
      <div>
        <Typography variant="subtitle1">Artifacts</Typography>
        <pre style={{ whiteSpace: 'pre-wrap' }}>{artifacts ? JSON.stringify(artifacts, null, 2) : 'no artifacts'}</pre>
      </div>
      <Divider sx={{ my: 2 }} />
      <div>
        <Typography variant="subtitle1">Operations</Typography>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <Button variant="contained" onClick={() => fetchAll()}>Refresh</Button>
          <Button variant="outlined" color="error" onClick={() => setConfirmOpen(true)}>Reset demo</Button>
        </div>
      </div>
    </Paper>
    <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
      <DialogTitle>Reset demo workspace</DialogTitle>
      <DialogContent>
        <DialogContentText>
          This will delete demo accounts and transactions, then reseed the demo workspace. This action is intended for local development.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
        <Button color="error" onClick={async () => {
          setConfirmOpen(false)
          try {
            const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
            const res = await fetch(base + '/auth/demo_reset?key=dev-reset', { method: 'POST' })
            if (!res.ok) {
              const j = await res.json().catch(() => ({}))
              setSnack({ open: true, message: 'Reset failed: ' + (j.detail || res.statusText), severity: 'error' })
            } else {
              setSnack({ open: true, message: 'Demo workspace reset successfully', severity: 'success' })
              fetchAll()
            }
          } catch (e) {
            setSnack({ open: true, message: 'Reset failed: ' + e.message, severity: 'error' })
          }
        }}>Reset</Button>
      </DialogActions>
    </Dialog>
    <Snackbar open={snack.open} autoHideDuration={4000} onClose={() => setSnack(s => ({ ...s, open: false }))}>
      <Alert onClose={() => setSnack(s => ({ ...s, open: false }))} severity={snack.severity} sx={{ width: '100%' }}>
        {snack.message}
      </Alert>
    </Snackbar>
    </>
  )
}
