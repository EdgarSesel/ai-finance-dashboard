import React, { useState } from 'react'
import { Paper, Typography, TextField, Button, Stack, Alert, Box, Link as MuiLink } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'
import { useNavigate, useLocation } from 'react-router-dom'
import api from '../api/client'

export default function LoginPage() {
  const [email, setEmail] = useState('demo@local')
  const [password, setPassword] = useState('password')
  const [error, setError] = useState(null)
  const nav = useNavigate()
  const location = useLocation()
  // redirect target is passed via location.state.from by Protected component
  const redirectTo = location.state && location.state.from ? location.state.from : '/'

  const submit = async () => {
    try {
  const res = await api.login(email, password)
  localStorage.setItem('auth_token', res.access_token)
  localStorage.setItem('auth_email', email)
  // notify AppBar and other listeners
  window.dispatchEvent(new Event('authchange'))
  nav(redirectTo)
    } catch (e) {
      setError('Login failed')
    }
  }

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
      <Paper sx={{ p: 4, width: '100%', maxWidth: 480 }} elevation={3}>
        <Typography variant="h5" gutterBottom align="center">Login</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2}>
          <TextField fullWidth label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
          <TextField fullWidth label="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} />
          <Button fullWidth variant="contained" onClick={submit}>Sign in</Button>
        </Stack>
        <Box sx={{ mt: 2, textAlign: 'center' }}>
          <MuiLink component={RouterLink} to="/register" state={{ from: redirectTo }} underline="hover">
            Need an account? Register
          </MuiLink>
        </Box>
      </Paper>
    </Box>
  )
}
