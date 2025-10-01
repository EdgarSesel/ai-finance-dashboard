import React, { useEffect, useState } from 'react'
import Papa from 'papaparse'
import { Table, TableHead, TableBody, TableRow, TableCell, Paper, Typography, Button, Stack, Select, MenuItem, TextField, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, Checkbox, FormControlLabel, Snackbar } from '@mui/material'
import SaveIcon from '@mui/icons-material/Save'
import api from '../api/client'

function fetchJson(url, opts){
  return fetch(url, opts).then(r=>r.json()).catch(()=>null)
}

export default function TransactionsPage() {
  const [txs, setTxs] = useState([])
  const [accounts, setAccounts] = useState([])
  const [publicToken, setPublicToken] = useState(null)
  const [accessToken, setAccessToken] = useState(null)

  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [modelManifest, setModelManifest] = useState(null)
  const [modelStatus, setModelStatus] = useState(null)
  const [lastSuggestionConfidence, setLastSuggestionConfidence] = useState(null)
  const [manifestOpen, setManifestOpen] = useState(false)
  const [artifactMap, setArtifactMap] = useState({})
  const [expandedVersion, setExpandedVersion] = useState(null)
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const [consentGiven, setConsentGiven] = useState(() => !!localStorage.getItem('privacy_consent'))
  const [mappingOpen, setMappingOpen] = useState(false)
  const [lastParsed, setLastParsed] = useState(null)
  const [fieldMap, setFieldMap] = useState({ merchant: '', date: '', amount: '' })
  const [pendingFile, setPendingFile] = useState(null)

  const [snackOpen, setSnackOpen] = useState(false)
  const [snackMsg, setSnackMsg] = useState('')
  const [importing, setImporting] = useState(false)
  const [importErrors, setImportErrors] = useState(null)

  useEffect(() => {
    // rely on authenticated API endpoints to return demo data after demo_setup login
    ;(async () => {
      try {
        const d = await (api.getTransactions ? api.getTransactions() : [])
        setTxs(d || [])
      } catch (e) {
        setTxs([])
      }
      try {
        const a = await (api.getAccounts ? api.getAccounts() : [])
        setAccounts(a || [])
      } catch (e) {
        setAccounts([])
      }
      // fetch ML status/manifest proactively
      try {
        const status = api.getMLStatus ? await api.getMLStatus() : null
        if (status) setModelStatus(status)
      } catch (e) {}
      try {
        const mf = api.getManifest ? await api.getManifest() : null
        if (mf) setModelManifest(mf)
      } catch (e) {}
    })()
    const onSuccess = (e) => { setSnackMsg('Import successful'); setSnackOpen(true) }
    const onError = (e) => {
      const detail = e?.detail || {}
      if (detail && detail.errors) {
        setImportErrors(detail)
      } else {
        setSnackMsg('Import failed')
        setSnackOpen(true)
      }
    }
    window.addEventListener('import:success', onSuccess)
    window.addEventListener('import:error', onError)
    return () => { window.removeEventListener('import:success', onSuccess); window.removeEventListener('import:error', onError) }
  }, [])

  const commonCategories = ['Restaurants', 'Groceries', 'Utilities', 'Travel', 'Shopping', 'Income', 'Transport']

  const saveCategory = async (txId, category) => {
    const tx = txs.find(t => t.id === txId)
    // include merchant_description and amount when available
    const merchant_description = tx && tx.merchant_description ? tx.merchant_description : ''
    const amount = tx ? tx.amount : null
    await api.postFeedback(txId, category, tx ? tx.merchant_name : null, merchant_description, amount)
    setTxs(prev => prev.map(t => t.id === txId ? { ...t, category_manual: category } : t))
  }

  const openEditor = (tx) => {
    setEditing({ ...tx })
    setEditorOpen(true)
  }

  const closeEditor = () => {
    setEditorOpen(false)
    setEditing(null)
  }

  const saveFromEditor = async () => {
    if (!editing) return
    await api.postFeedback(editing.id, editing.category_manual || '', editing.merchant_name || '', editing.merchant_description || '', editing.amount)
    setTxs(prev => prev.map(t => t.id === editing.id ? { ...t, category_manual: editing.category_manual, merchant_description: editing.merchant_description, amount: editing.amount } : t))
    closeEditor()
  }

  const link = async () => {
    const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
    const res = await fetchJson(base + '/auth/link')
    setPublicToken(res?.public_token)
  }

  const exchange = async () => {
    const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
    const res = await fetchJson(base + '/auth/exchange', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ public_token: publicToken }) })
    setAccessToken(res?.access_token)
  }

  const fetchAccounts = async () => {
    const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
    const res = await fetchJson(base + `/transactions/accounts?access_token=${accessToken}`)
    setAccounts(res || [])
  }

  return (
      <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>Transactions</Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button variant="outlined" onClick={link}>Simulate Link</Button>
        <Button variant="outlined" onClick={exchange} disabled={!publicToken}>Exchange</Button>
        <Button variant="contained" onClick={fetchAccounts} disabled={!accessToken}>Fetch Accounts</Button>
        <div>
          <input id="csvfile" type="file" accept="text/csv" style={{ display: 'none' }} onChange={async (e) => {
            const f = e.target.files && e.target.files[0]
            if (!f) return
            // require consent before importing
            if (!consentGiven) { setPendingFile(f); setPrivacyOpen(true); return }

            const doParse = (file) => {
              Papa.parse(file, {
                header: true,
                skipEmptyLines: true,
                complete: (res) => {
                  setLastParsed(res.data || [])
                  const headers = (res.meta && res.meta.fields) || []
                  const lower = headers.map(h => (h || '').toLowerCase())
                  setFieldMap({
                    merchant: headers[lower.indexOf('merchant')] || headers[lower.indexOf('description')] || headers[0] || '',
                    date: headers[lower.indexOf('date')] || headers[lower.indexOf('transaction_date')] || headers[1] || '',
                    amount: headers[lower.indexOf('amount')] || headers[lower.indexOf('amt')] || headers[2] || ''
                  })
                  setMappingOpen(true)
                }
              })
            }

            doParse(f)
          }} />
          <label htmlFor="csvfile">
            <Button variant="outlined" component="span">Upload CSV</Button>
          </label>
        </div>
      </Stack>

      <Dialog open={mappingOpen} onClose={() => setMappingOpen(false)}>
        <DialogTitle>Map CSV fields</DialogTitle>
        <DialogContent>
          <Typography variant="body2">Choose which CSV column maps to the merchant, date and amount fields.</Typography>
          {lastParsed && lastParsed.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12 }}>Merchant</div>
                  <Select fullWidth size="small" value={fieldMap.merchant} onChange={(e)=> setFieldMap(f => ({ ...f, merchant: e.target.value }))}>
                    {(Object.keys(lastParsed[0]) || []).map(k => <MenuItem key={k} value={k}>{k}</MenuItem>)}
                  </Select>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12 }}>Date</div>
                  <Select fullWidth size="small" value={fieldMap.date} onChange={(e)=> setFieldMap(f => ({ ...f, date: e.target.value }))}>
                    {(Object.keys(lastParsed[0]) || []).map(k => <MenuItem key={k} value={k}>{k}</MenuItem>)}
                  </Select>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12 }}>Amount</div>
                  <Select fullWidth size="small" value={fieldMap.amount} onChange={(e)=> setFieldMap(f => ({ ...f, amount: e.target.value }))}>
                    {(Object.keys(lastParsed[0]) || []).map(k => <MenuItem key={k} value={k}>{k}</MenuItem>)}
                  </Select>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Preview (first {Math.min(5, lastParsed.length)} rows)</div>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {(Object.keys(lastParsed[0]) || []).slice(0,6).map((h) => <TableCell key={h}>{h}</TableCell>)}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {lastParsed.slice(0,5).map((row, ri) => (
                      <TableRow key={ri}>
                        {(Object.keys(lastParsed[0]) || []).slice(0,6).map((h) => <TableCell key={h + ri}>{row[h]}</TableCell>)}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMappingOpen(false)}>Cancel</Button>
                <Button onClick={async () => {
                  if (!lastParsed) { setMappingOpen(false); return }
                  const parsed = lastParsed.map((row, idx) => ({ id: `csv-${idx}`, date: row[fieldMap.date] || '', merchant_name: row[fieldMap.merchant] || '', amount: row[fieldMap.amount] || '0' }))
                  // optimistic UI update
                  setTxs(prev => [...parsed.map(p=>({ ...p, amount: parseFloat(p.amount || '0')})), ...prev])
                  setMappingOpen(false)
                  // send to backend to persist
                  setImportErrors(null)
                  setImporting(true)
                  try {
                    const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
                    const token = localStorage.getItem('auth_token')
                    const body = { transactions: parsed }
                    const headers = { 'Content-Type': 'application/json' }
                    if (token) headers['Authorization'] = `Bearer ${token}`
                    const resp = await fetch(base + '/transactions/import', { method: 'POST', headers, body: JSON.stringify(body) })
                    const j = await resp.json()
                    if (j) {
                      const results = j.results || []
                      const errors = results.filter(r => r.status === 'error').map(r => ({ row: r.row, field: r.field, message: r.message }))
                      const inserted = results.filter(r => r.status === 'ok' && r.id).map(r => ({ row: r.row, id: r.id }))

                      // Remove invalid optimistic rows from the UI (those with error rows)
                      if (errors.length > 0) {
                        setTxs(prev => prev.filter((t, idx) => !errors.some(e => (`csv-${e.row}`) === t.id)))
                        setImportErrors({ errors })
                      }

                      // Replace optimistic rows with persisted IDs for successful inserts
                      if (inserted.length > 0) {
                        setTxs(prev => prev.map(t => {
                          const match = inserted.find(i => (`csv-${i.row}`) === t.id)
                          if (match) return { ...t, id: match.id }
                          return t
                        }))
                        setSnackMsg(`Imported ${inserted.length} transactions`)
                        setSnackOpen(true)
                      }

                      if (errors.length === 0 && inserted.length === 0) {
                        setSnackMsg('Import failed')
                        setSnackOpen(true)
                      }
                    } else {
                      setSnackMsg('Import failed')
                      setSnackOpen(true)
                    }
                  } catch (e) {
                    setSnackMsg('Import failed: ' + (e.message || 'unknown'))
                    setSnackOpen(true)
                  } finally {
                    setImporting(false)
                  }
                }} variant="contained" disabled={importing}>{importing ? 'Importing…' : 'Import'}</Button>
        </DialogActions>
      </Dialog>

      {/* Validation error dialog */}
      <Dialog open={!!importErrors} onClose={() => setImportErrors(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Import validation errors</DialogTitle>
        <DialogContent>
          <Typography variant="body2">Some rows failed validation. Please fix your CSV columns or correct the data and try again.</Typography>
          <div style={{ marginTop: 12 }}>
            {(importErrors && importErrors.errors || []).map((err, i) => (
              <div key={i} style={{ fontSize: 13, marginBottom: 6 }}>{`Row ${err.row}: ${err.field} — ${err.message}`}</div>
            ))}
          </div>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImportErrors(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={privacyOpen} onClose={() => setPrivacyOpen(false)}>
        <DialogTitle>Privacy & Consent</DialogTitle>
        <DialogContent>
          <Typography variant="body2">We will only use uploaded transaction data to display in your dashboard and to improve categorization when you submit feedback. Data is stored locally for demo purposes. Do you consent to import?</Typography>
          <FormControlLabel control={<Checkbox checked={consentGiven} onChange={(e)=> setConsentGiven(e.target.checked)} />} label="I consent to import and temporary storage" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPrivacyOpen(false)}>Cancel</Button>
          <Button onClick={async () => {
            const consentText = 'User consented to import and temporary storage of CSV transaction data.'
            const token = localStorage.getItem('auth_token')
            if (token) {
              try {
                const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
                await fetch(base + '/privacy/consent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ consent_text: consentText }) })
                setConsentGiven(true)
              } catch (e) {
                // fallback to localStorage on error
                localStorage.setItem('privacy_consent', '1')
                setConsentGiven(true)
              }
            } else {
              localStorage.setItem('privacy_consent', '1')
              setConsentGiven(true)
            }
            setPrivacyOpen(false)
            // resume parse if a pending file was queued
            if (pendingFile) {
              try {
                Papa.parse(pendingFile, {
                  header: true,
                  skipEmptyLines: true,
                  complete: (res) => {
                    setLastParsed(res.data || [])
                    const headers = (res.meta && res.meta.fields) || []
                    const lower = headers.map(h => (h || '').toLowerCase())
                    setFieldMap({
                      merchant: headers[lower.indexOf('merchant')] || headers[lower.indexOf('description')] || headers[0] || '',
                      date: headers[lower.indexOf('date')] || headers[lower.indexOf('transaction_date')] || headers[1] || '',
                      amount: headers[lower.indexOf('amount')] || headers[lower.indexOf('amt')] || headers[2] || ''
                    })
                    setMappingOpen(true)
                    setPendingFile(null)
                  }
                })
              } catch (e) {
                setPendingFile(null)
              }
            }
          }} variant="contained">I consent</Button>
        </DialogActions>
      </Dialog>
      <Typography variant="subtitle1">Linked Accounts</Typography>
      {accounts.map(a => (<Typography key={a.id}>{a.account_name} — ${a.current_balance}</Typography>))}

      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Date</TableCell>
            <TableCell>Merchant</TableCell>
            <TableCell>Amount</TableCell>
            <TableCell>Predicted Category</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {txs.map(tx => (
            <TableRow key={tx.id}>
              <TableCell>{tx.date}</TableCell>
              <TableCell>{tx.merchant_name}</TableCell>
              <TableCell>{tx.amount}</TableCell>
              <TableCell sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: '#666' }}>Predicted: {tx.category_predicted || '—'}</div>
            <div style={{ fontSize: 11, color: '#888' }}>{tx.category_reason ? `Why: ${tx.category_reason}` : ''}</div>
                    <div style={{ marginTop: 6 }}>
                      <Button size="small" variant="outlined" onClick={() => openEditor(tx)}>Edit</Button>
                    </div>
                  <div>
                    <Select size="small" value={tx.category_manual || ''} displayEmpty onChange={(e)=> setTxs(prev => prev.map(t => t.id === tx.id ? { ...t, category_manual: e.target.value } : t))}>
                      <MenuItem value="">(no manual)</MenuItem>
                      {commonCategories.map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                    </Select>
                  </div>
                </div>
                <IconButton size="small" color="primary" onClick={()=> saveCategory(tx.id, tx.category_manual)}>
                  <SaveIcon />
                </IconButton>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Dialog open={editorOpen} onClose={closeEditor} fullWidth maxWidth="sm">
        <DialogTitle>Edit Transaction</DialogTitle>
        {modelManifest && (
            <div style={{ padding: '0 24px 6px 24px', fontSize: 12, color: '#666', cursor: 'pointer' }} onClick={async () => {
            // fetch artifact URLs when opening manifest modal
            const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
            try {
              const resp = await fetch(base + '/ml/artifacts')
              const j = await resp.json()
              const map = {}
              (j.artifacts || []).forEach(a => { const key = a.version || a.file || a.version_name; if (key) map[key] = a })
              setArtifactMap(map)
            } catch (e) {
              // ignore
            }
            try {
              const stat = await api.getMLStatus()
              if (stat) setModelStatus(stat)
            } catch (e) {}
            setManifestOpen(true)
          }}>
            Model: {modelManifest.current_version || modelManifest.get?.('current_version') || 'unknown'} (click for details)
          </div>
        )}

        <Dialog open={manifestOpen} onClose={() => setManifestOpen(false)} fullWidth maxWidth="md">
          <DialogTitle>Model manifest</DialogTitle>
          <DialogContent>
            {modelManifest ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>Current Version</div>
                    <div style={{ fontSize: 13, color: '#333' }}>{modelManifest.current_version || 'unknown'}</div>
                    {modelStatus && modelStatus.current_version && (
                      <div style={{ fontSize: 12, color: '#666' }}>Last trained: {modelStatus.last_trained || modelStatus.created_at || modelStatus.current_version}</div>
                    )}
                  </div>
                  <div>
                    <Button onClick={() => {
                      // download manifest JSON
                      const blob = new Blob([JSON.stringify(modelManifest, null, 2)], { type: 'application/json' })
                      const url = URL.createObjectURL(blob)
                      const a = document.createElement('a')
                      a.href = url
                      a.download = 'manifest.json'
                      document.body.appendChild(a)
                      a.click()
                      a.remove()
                      URL.revokeObjectURL(url)
                    }}>Download manifest</Button>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Versions</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {(modelManifest.versions || []).slice().reverse().map((v, idx) => {
                      const key = v.version || v.file || v.version_name
                      const art = key ? artifactMap[key] : null
                      const expanded = expandedVersion === key
                      return (
                      <div key={idx} style={{ padding: 8, border: '1px solid #eee', borderRadius: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ cursor: 'pointer' }} onClick={() => setExpandedVersion(expanded ? null : key)}>
                            <div style={{ fontSize: 12, fontWeight: 600 }}>{key}</div>
                            <div style={{ fontSize: 12, color: '#666' }}>Created: {v.created_at || v.created || '—'}</div>
                          </div>
                          <div>
                            { art && art.download_url ? (
                              <Button size="small" onClick={() => window.open(art.download_url, '_blank', 'noreferrer')}>Download</Button>
                            ) : (key ? (
                              <Button size="small" onClick={() => {
                                const base = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
                                const url = base + '/ml/models/' + encodeURIComponent(key)
                                window.open(url, '_blank')
                              }}>Download</Button>
                            ) : null)}
                          </div>
                        </div>
                        {expanded && (
                          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed #eee' }}>
                            <div style={{ fontSize: 12 }}>Rows: {v.rows ?? '—'}</div>
                            <div style={{ fontSize: 12 }}>Path: {v.path || v.file || '—'}</div>
                            <div style={{ fontSize: 12 }}>Raw metadata: <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(v, null, 2)}</pre></div>
                          </div>
                        )}
                      </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div>No manifest available</div>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setManifestOpen(false)}>Close</Button>
            <Button onClick={async () => {
              try {
                const r = await api.retrain()
                if (r && (r.status === 'ok' || r.ok === true)) {
                  setSnackMsg('Retrain started')
                  setSnackOpen(true)
                } else {
                  setSnackMsg('Retrain failed')
                  setSnackOpen(true)
                }
              } catch (e) {
                setSnackMsg('Retrain failed')
                setSnackOpen(true)
              }
            }}>Retrain model</Button>
          </DialogActions>
        </Dialog>
        <DialogContent>
          {editing && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 6 }}>
              <TextField label="Merchant" value={editing.merchant_name || ''} onChange={(e) => setEditing(s => ({ ...s, merchant_name: e.target.value }))} fullWidth />
              <TextField label="Amount" type="number" value={editing.amount || 0} onChange={(e) => setEditing(s => ({ ...s, amount: parseFloat(e.target.value) }))} fullWidth />
              <TextField label="Note" value={editing.merchant_description || ''} onChange={(e) => setEditing(s => ({ ...s, merchant_description: e.target.value }))} fullWidth />
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Select value={editing.category_manual || ''} displayEmpty onChange={(e) => setEditing(s => ({ ...s, category_manual: e.target.value }))}>
                  <MenuItem value="">(no manual)</MenuItem>
                  {commonCategories.map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </Select>
                <Button size="small" onClick={async () => {
                  if (!editing || !editing.merchant_name) return
                  const res = await api.categorize([editing.merchant_name])
                  const preds = res?.predictions || []
                  const confs = res?.confidences || []
                  const manifest = res?.manifest || null
                  if (manifest) setModelManifest(manifest)
                  if (preds.length > 0) {
                    const conf = confs.length > 0 ? confs[0] : null
                    setEditing(s => ({ ...s, category_manual: preds[0], category_reason: `Based on merchant "${editing.merchant_name}"${conf != null ? ` (confidence ${(conf*100).toFixed(0)}%)` : ''}` }))
                    setLastSuggestionConfidence(conf)
                  } else {
                    setLastSuggestionConfidence(null)
                  }
                }}>Suggest</Button>
                {lastSuggestionConfidence != null && (
                  <div style={{ fontSize: 12, color: '#666' }}>Confidence: {(lastSuggestionConfidence*100).toFixed(0)}%</div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeEditor}>Cancel</Button>
          <Button variant="contained" onClick={saveFromEditor}>Save</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={snackOpen} autoHideDuration={4000} onClose={() => setSnackOpen(false)} message={snackMsg} />
    </Paper>
  )
}
