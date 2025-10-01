import React, { useState, useEffect } from 'react'
import DevErrorBoundary from './components/DevErrorBoundary'
import { Routes, Route, Link, Navigate, useLocation } from 'react-router-dom'
import { AppBar, Toolbar, Typography, Button, Container, Snackbar, Alert, IconButton } from '@mui/material'
import { Box } from '@mui/material'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import LoginIcon from '@mui/icons-material/Login'
import DashboardPage from './pages/DashboardPage'
import TransactionsPage from './pages/TransactionsPage'
import AccountsPage from './pages/AccountsPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import AdminPage from './pages/AdminPage'
import PrivacyPage from './pages/PrivacyPage'
import GoalsPage from './pages/GoalsPage'
import { isAdmin } from './api/client'
import { useNavigate } from 'react-router-dom'
// legacy Tour modal removed in favor of GuidedTour
import GuidedTour from './components/GuidedTour'

function Protected({ children }) {
  const token = localStorage.getItem('auth_token')
  const loc = useLocation()
  if (!token) {
    // router-safe redirect to login and keep the attempted path in state
    return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  }
  return children
}

export default function App() {
  const [authed, setAuthed] = useState(!!localStorage.getItem('auth_token'))
  const [is_admin, setIsAdmin] = useState(false)

  useEffect(() => {
    const onAuth = () => {
      const v = !!localStorage.getItem('auth_token')
      console.log('[App] authchange -> authed=', v)
      setAuthed(v)
    }
    // check admin status when auth changes
    const checkAdmin = async () => {
      const a = await isAdmin()
      setIsAdmin(!!a)
    }
    checkAdmin()
    window.addEventListener('authchange', onAuth)
    // cross-tab sync: listen for storage changes to auth_token from other tabs
    const onStorage = (e) => {
      if (e.key === 'auth_token') {
        // e.oldValue and e.newValue allow us to detect sign-in vs sign-out
        if (!e.oldValue && e.newValue) {
          // signed in in another tab
          setSnackbar({ open: true, severity: 'info', message: 'Signed in in another tab' })
        } else if (e.oldValue && !e.newValue) {
          // signed out in another tab
          setSnackbar({ open: true, severity: 'warning', message: 'Signed out in another tab' })
        }
        onAuth()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('authchange', onAuth)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'info' })
  const [tourOpen, setTourOpen] = useState(false)
  const [tourRun, setTourRun] = useState(false)
  const handleCloseSnackbar = () => setSnackbar(s => ({ ...s, open: false }))
  const handleReload = () => window.location.reload()
  const handleGotoLogin = () => { window.location.href = '/login' }

  const logout = async () => {
    const t = localStorage.getItem('auth_token')
    try {
      await fetch((import.meta.env.VITE_API_BASE || 'http://localhost:8000') + '/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${t}` } })
    } catch (e) {
      // ignore
    }
    localStorage.removeItem('auth_token')
    window.dispatchEvent(new Event('authchange'))
    window.location.href = '/'
  }

  return (
    <DevErrorBoundary>
    <div>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            AI Finance Dashboard
          </Typography>
          <Button color="inherit" component={Link} to="/" data-tour="dashboard">Dashboard</Button>
          {/* Try demo button - seeds demo workspace and opens quick tour */}
          <Button color="secondary" variant="contained" onClick={() => { setTourOpen(true); setTourRun(true) }} sx={{ mr: 2 }}>Try demo</Button>
          <Button color="inherit" component={Link} to="/transactions" data-tour="transactions">Transactions</Button>
          <Button color="inherit" component={Link} to="/goals">Goals</Button>
          <Button color="inherit" component={Link} to="/accounts">Accounts</Button>
          <Button color="inherit" component={Link} to="/privacy" data-tour="import">Privacy</Button>
          {is_admin && <Button color="inherit" component={Link} to="/admin">Admin</Button>}
          {!authed && <Button color="inherit" component={Link} to="/login">Login</Button>}
          {!authed && <Button color="inherit" component={Link} to="/register">Register</Button>}
          {authed && <Button color="inherit" onClick={logout}>Logout</Button>}
        </Toolbar>
      </AppBar>
      <Container sx={{ mt: 3 }}>
        <Routes>
          <Route path="/" element={<Protected><DashboardPage /></Protected>} />
          <Route path="/transactions" element={<Protected><TransactionsPage /></Protected>} />
          <Route path="/accounts" element={<Protected><AccountsPage /></Protected>} />
          <Route path="/privacy" element={<Protected><PrivacyPage /></Protected>} />
          <Route path="/goals" element={<Protected><GoalsPage /></Protected>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<React.Suspense fallback={<div>Loading...</div>}><RegisterPage /></React.Suspense>} />
          <Route path="/admin" element={<Protected><AdminPage /></Protected>} />
        </Routes>
      </Container>
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        action={
          snackbar.severity === 'info' ? (
            <IconButton size="small" aria-label="reload" color="inherit" onClick={handleReload}>
              <RestartAltIcon fontSize="small" />
            </IconButton>
          ) : snackbar.severity === 'warning' ? (
            <IconButton size="small" aria-label="sign-in" color="inherit" onClick={handleGotoLogin}>
              <LoginIcon fontSize="small" />
            </IconButton>
          ) : null
        }
      >
        <Alert onClose={handleCloseSnackbar} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
  {/* legacy modal removed; use GuidedTour for interactive tour */}
  {/* Interactive guided tour (react-joyride) */}
  <GuidedTour run={tourRun} onFinish={() => { setTourRun(false); setTourOpen(false); }} />
    </div>
    </DevErrorBoundary>
  )
}
