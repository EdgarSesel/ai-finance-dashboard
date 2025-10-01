import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'

// Temporarily disable StrictMode to help debug double-invocation of effects during development.
// Revert this change after debugging; StrictMode is useful in dev to surface issues.
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
)
