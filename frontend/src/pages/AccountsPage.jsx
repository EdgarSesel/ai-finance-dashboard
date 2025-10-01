import React, { useEffect, useState } from 'react'
import { List, ListItem, ListItemText, Typography, Paper } from '@mui/material'
import api from '../api/client'

export default function AccountsPage() {
  const [accounts, setAccounts] = useState([])
  useEffect(() => { api.getAccounts().then(d => setAccounts(d || [])) }, [])

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>Accounts</Typography>
      <List>
        {accounts.map(a => (
          <ListItem key={a.id}>
            <ListItemText primary={a.account_name} secondary={`${a.account_type} — $${a.current_balance}`} />
          </ListItem>
        ))}
      </List>
    </Paper>
  )
}
