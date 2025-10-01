import React, { useEffect, useState } from 'react'
import { Box, Typography, Button, TextField, Card, CardContent, Grid, Dialog, DialogTitle, DialogContent, DialogActions, FormControl, InputLabel, Select, MenuItem } from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import { getGoals, createGoal, contributeGoal, getGoalPlan, deleteGoal } from '../api/client'

export default function GoalsPage() {
  const [goals, setGoals] = useState([])
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [endDate, setEndDate] = useState('')
  const [selectedPlan, setSelectedPlan] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [nameError, setNameError] = useState('')
  const [targetError, setTargetError] = useState('')
  const MAX_NAME_LEN = 50
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)

  const load = async () => {
    const g = await getGoals()
    setGoals(g || [])
  }
  useEffect(() => { load() }, [])

  const handleCreate = async () => {
    // basic client-side validation
    let ok = true
    setNameError(''); setTargetError('')
  if (!name || name.trim().length === 0) { setNameError('Name is required'); ok = false }
  if (name && name.length > MAX_NAME_LEN) { setNameError(`Name too long (max ${MAX_NAME_LEN} chars)`); ok = false }
    const t = parseFloat(target)
    if (isNaN(t) || t <= 0) { setTargetError('Enter a valid positive number'); ok = false }
    if (t > 10000000) { setTargetError('Target too large'); ok = false }
    if (!ok) return
    const payload = { name, target_amount: parseFloat(target) }
    if (endDate) payload.end_date = endDate
    await createGoal(payload)
    setName(''); setTarget(''); setEndDate('')
    setPage(1)
    await load()
  }

  const handleContribute = async (id) => {
    const amt = parseFloat(prompt('Contribution amount (e.g. 100)'))
    if (!amt) return
    await contributeGoal(id, amt)
    load()
  }

  const confirmDelete = (id) => setDeleteTarget(id)

  const doDelete = async () => {
    if (!deleteTarget) return
    await deleteGoal(deleteTarget)
    setDeleteTarget(null)
    // reload and ensure page is valid
    await load()
    const total = Math.max(0, (await getGoals()).length)
    const lastPage = Math.max(1, Math.ceil(total / pageSize))
    if (page > lastPage) setPage(lastPage)
  }

  const showPlan = async (id) => {
    // toggle: if already open for this goal, close it
    if (selectedPlan && String(selectedPlan.goal_id) === String(id)) { setSelectedPlan(null); return }
    const p = await getGoalPlan(id)
    if (p) setSelectedPlan(p)
  }

  // closePlan removed; use Show/Hide button to toggle plans

  const fmt = (v) => {
    if (v === null || v === undefined) return '$0'
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(v)
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ mb: 2 }}>Smart Goals</Typography>
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
              <Grid item>
                <TextField
                  label="Name"
                  value={name}
                  onChange={e=>{
                    const v = e.target.value
                    setName(v)
                    if (nameError) setNameError('')
                    if (v && v.length > MAX_NAME_LEN) setNameError(`Name too long (max ${MAX_NAME_LEN} chars)`)
                  }}
                  error={!!nameError}
                  helperText={nameError}
                />
              </Grid>
              <Grid item>
                <TextField
                  label="Target amount"
                  value={target}
                  onChange={e=>{
                    const v = e.target.value
                    setTarget(v)
                    // live-validate target so the Create button re-enables after correction
                    if (!v || v.trim() === '') { setTargetError(''); return }
                    const t = parseFloat(v)
                    if (isNaN(t) || t <= 0) setTargetError('Enter a valid positive number')
                    else if (t > 10000000) setTargetError('Target too large')
                    else if (targetError) setTargetError('')
                  }}
                  error={!!targetError}
                  helperText={targetError}
                  inputProps={{ inputMode: 'numeric', pattern: '[0-9]*' }}
                />
              </Grid>
            <Grid item>
              <TextField
                label="End date (optional)"
                type="date"
                value={endDate}
                onChange={e=>setEndDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item>
              <Button variant="contained" onClick={handleCreate} disabled={!(name && name.trim().length>0 && target && !nameError && !targetError)}>Create Goal</Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* pagination controls */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Box>
          <Button size="small" disabled={page <= 1} onClick={() => { setSelectedPlan(null); setPage(p => Math.max(1, p - 1)) }}>Prev</Button>
          <Button size="small" disabled={page >= Math.ceil(goals.length / pageSize)} onClick={() => { setSelectedPlan(null); setPage(p => Math.min(Math.ceil(goals.length / pageSize), p + 1)) }}>Next</Button>
          <Typography variant="caption" sx={{ ml: 2 }}>
            {goals.length === 0 ? 'No goals' : `Page ${page} of ${Math.max(1, Math.ceil(goals.length / pageSize))}`}
            {goals.length > 0 && (
              <> — showing {((page - 1) * pageSize) + 1}–{Math.min(page * pageSize, goals.length)} of {goals.length}</>
            )}
          </Typography>
        </Box>
        <FormControl size="small" sx={{ minWidth: 120 }}>
          <InputLabel id="page-size-label">Page size</InputLabel>
          <Select labelId="page-size-label" value={pageSize} label="Page size" onChange={e => { setSelectedPlan(null); setPageSize(parseInt(e.target.value)); setPage(1) }}>
            <MenuItem value={5}>5</MenuItem>
            <MenuItem value={10}>10</MenuItem>
            <MenuItem value={20}>20</MenuItem>
          </Select>
        </FormControl>
      </Box>

      <Grid container spacing={2}>
        {goals.slice((page - 1) * pageSize, page * pageSize).map(g => (
          <Grid item key={g.id} xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6">{g.name}</Typography>
                <Typography>Target: {fmt(g.target_amount)}</Typography>
                <Typography>Saved: {fmt(g.saved_amount || 0)}</Typography>
                {g.end_date && <Typography>End date: {g.end_date}</Typography>}
                <Box sx={{ mt: 1 }}>
                  <Button size="small" onClick={() => handleContribute(g.id)}>Contribute</Button>
                  <Button size="small" onClick={() => showPlan(g.id)}>{(selectedPlan && String(selectedPlan.goal_id) === String(g.id)) ? 'Hide Plan' : 'Show Plan'}</Button>
                  <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={() => confirmDelete(g.id)}>Delete</Button>
                </Box>

                {/* Inline plan for this goal */}
                {selectedPlan && String(selectedPlan.goal_id) === String(g.id) && (
                  <Card sx={{ mt: 2, backgroundColor: 'background.paper' }}>
                    <CardContent>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Typography variant="subtitle1" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Plan for {selectedPlan.goal_name}</Typography>
                      </Box>
                      <Typography>Monthly required: {fmt(selectedPlan.monthly_required)}</Typography>
                      <Typography>Remaining: {fmt(selectedPlan.remaining)}</Typography>
                      <Box sx={{ mt: 1 }}>
                        <Typography variant="subtitle2">Suggestions:</Typography>
                        {(selectedPlan.suggestions || []).map((s, i) => (
                          <Typography key={i}>- {s.category}: cut {fmt(s.suggested_cut_amount)} ({s.suggested_cut_pct}%)</Typography>
                        ))}
                      </Box>
                    </CardContent>
                  </Card>
                )}

              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* top-level plan removed; plans are shown inline under each goal now */}
      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete goal</DialogTitle>
        <DialogContent>
          <Typography>Do you really want to delete this goal? This action cannot be undone.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button color="error" onClick={doDelete}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
