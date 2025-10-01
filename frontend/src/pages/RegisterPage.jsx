import React, { useState } from 'react'
import { Paper, Typography, TextField, Button, Stack, Alert, Box, Link as MuiLink } from '@mui/material'
import { useNavigate, useLocation, Link as RouterLink } from 'react-router-dom'
import api from '../api/client'

export default function RegisterPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const nav = useNavigate()
  const location = useLocation()
  const redirectTo = location.state && location.state.from ? location.state.from : '/'

  const submit = async () => {
    try {
      const res = await api.register(email, password)
      // some backends return token on register; if present, use it
      if (res && res.access_token) {
        localStorage.setItem('auth_token', res.access_token)
        localStorage.setItem('auth_email', email)
        window.dispatchEvent(new Event('authchange'))
        nav(redirectTo)
      } else {
        // if no token, navigate to login to continue
        nav('/login')
      }
    } catch (e) {
      setError('Registration failed')
    }
  }

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
      <Paper sx={{ p: 4, width: '100%', maxWidth: 480 }} elevation={3}>
        <Typography variant="h5" gutterBottom align="center">Register</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2}>
          <TextField fullWidth label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
          <TextField fullWidth label="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} />
          <Button fullWidth variant="contained" onClick={submit}>Create account</Button>
        </Stack>
        <Box sx={{ mt: 2, textAlign: 'center' }}>
          <MuiLink component={RouterLink} to="/login" state={{ from: redirectTo }} underline="hover">
            Already have an account? Sign in
          </MuiLink>
        </Box>
      </Paper>
    </Box>
  )
}
