import React, { useEffect, useState } from 'react'
import { Grid, Card, CardContent, Typography, CircularProgress, MenuItem, Select, FormControl, InputLabel } from '@mui/material'
import api from '../api/client'
import SpendingChart from '../components/SpendingChart'
import Sparkline from '../components/Sparkline'
import { useNavigate } from 'react-router-dom'

export default function DashboardPage() {
  const [kpis, setKpis] = useState(null)
  const [spendByCategory, setSpendByCategory] = useState([])
  const [predictive, setPredictive] = useState(null)
  const [horizon, setHorizon] = useState(30)
  const nav = useNavigate()
  useEffect(() => {
    // run both calls in a single async IIFE to avoid ASI pitfalls
    (async () => {
      const k = await api.getKPIs()
      setKpis(k)
      // fetch /analytics/spend_by_category if available; otherwise build from KPIs demo
      const d = await api.getSpendByCategory()
      setSpendByCategory(d || [])
      // predictive cashflow
      const p = await api.getPredictiveCashflow(horizon)
      setPredictive(p)
    })()
  }, [])

  useEffect(() => {
    // refetch predictive when horizon changes
    let mounted = true
    ;(async () => {
      const p = await api.getPredictiveCashflow(horizon)
      if (mounted) setPredictive(p)
    })()
    return () => { mounted = false }
  }, [horizon])

  if (!kpis) return <CircularProgress />

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={4}>
        <Card>
          <CardContent>
            <Typography color="textSecondary" gutterBottom>Net Worth</Typography>
            <Typography variant="h5">${kpis.net_worth}</Typography>
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12} md={4}>
        <Card>
          <CardContent>
            <Typography color="textSecondary" gutterBottom>Monthly Cash Flow</Typography>
            <Typography variant="h5">${kpis.monthly_cash_flow}</Typography>
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12} md={4}>
        <Card>
          <CardContent>
            <Typography color="textSecondary" gutterBottom>Predictive</Typography>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <Typography variant="h5">${predictive ? predictive.total_forecast : '—'}</Typography>
                <Typography color="textSecondary" variant="caption">Estimated net cash flow over next {horizon} days</Typography>
              </div>
              <div style={{ textAlign: 'right' }}>
                <FormControl size="small">
                  <InputLabel id="horizon-label">Horizon</InputLabel>
                  <Select labelId="horizon-label" value={horizon} label="Horizon" onChange={(e)=>setHorizon(Number(e.target.value))}>
                    <MenuItem value={7}>7d</MenuItem>
                    <MenuItem value={30}>30d</MenuItem>
                    <MenuItem value={90}>90d</MenuItem>
                  </Select>
                </FormControl>
              </div>
            </div>
            <div style={{ marginTop: 8 }}>
              <Sparkline data={(predictive && predictive.daily_estimates) ? predictive.daily_estimates.map(d=>d.estimate) : []} />
            </div>
          </CardContent>
        </Card>
      </Grid>
      
      <Grid item xs={12} md={4}>
        <Card>
          <CardContent>
            <Typography color="textSecondary" gutterBottom>Top Spending Category</Typography>
            <Typography variant="h5">{kpis.top_category}</Typography>
            <div style={{ marginTop: 12 }}>
              <SpendingChart data={spendByCategory} onBarClick={(d)=>{ if(d && d.category) nav(`/transactions?category=${encodeURIComponent(d.category)}`) }} />
            </div>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  )
}
