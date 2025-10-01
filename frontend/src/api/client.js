import axios from 'axios'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

const client = axios.create({ baseURL: API_BASE, timeout: 4000 })

// attach Authorization header if token present
// attach Authorization header if token present (guarded for test environments)
if (client.interceptors && client.interceptors.request && typeof client.interceptors.request.use === 'function') {
  client.interceptors.request.use(cfg => {
    const t = localStorage.getItem('auth_token')
    if (t) cfg.headers = Object.assign({}, cfg.headers, { Authorization: `Bearer ${t}` })
    return cfg
  })
}

async function safeGet(path, fallback = null) {
  try {
    const r = await client.get(path)
    return r.data
  } catch (e) {
    console.warn('API get failed', path, e.message)
    return fallback
  }
}

export default {
  getKPIs: () => safeGet('/analytics/kpis', { net_worth: 0, monthly_cash_flow: 0, top_category: '—' }),
  getTransactions: (params) => safeGet('/transactions' + (params ? ('?' + new URLSearchParams(params).toString()) : ''), [{ id: 'tx-1', date: '2025-01-01', merchant_name: 'Coffee Shop', amount: -4.5, category_predicted: 'Restaurants' }]),
  getAccounts: () => safeGet('/accounts', [{ id: 'acc-1', account_name: 'Checking', account_type: 'depository', current_balance: 1234.56 }]),
  getSpendByCategory: () => safeGet('/analytics/spend_by_category', [{ category: 'Restaurants', amount: 120.5 }, { category: 'Groceries', amount: 320.1 }]),
  getPredictiveCashflow: (days = 30) => safeGet(`/analytics/predictive_cashflow?days=${days}`, { days: days, total_forecast: 0, daily_estimates: [] }),
  // send enriched feedback including merchant_description and amount; Authorization header is added by interceptor
  postFeedback: (tx_id, category, merchant_name=null, merchant_description=null, amount=null) => client.post('/transactions/feedback', { transaction_id: tx_id, category, merchant_name, merchant_description, amount }).then(r=>r.data).catch(()=>null),
  categorize: (merchant_names) => client.post('/transactions/categorize', { merchant_names }).then(r => r.data).catch(() => null),
  login: (email, password) => client.post('/auth/login', { email, password }).then(r => r.data),
  register: (email, password) => client.post('/auth/register', { email, password }).then(r => r.data)
}

// Goals API
export const getGoals = async () => {
  try {
    const r = await client.get('/goals/')
    return r.data
  } catch (e) { return [] }
}

export const createGoal = async (payload) => {
  try {
    const r = await client.post('/goals/', payload)
    return r.data
  } catch (e) { return { error: e.message } }
}

export const getGoal = async (id) => {
  try { const r = await client.get(`/goals/${id}`); return r.data } catch (e) { return null }
}

export const contributeGoal = async (id, amount) => {
  try { const r = await client.post(`/goals/${id}/contribute`, { amount }); return r.data } catch (e) { return { error: e.message } }
}

export const getGoalPlan = async (id) => {
  try { const r = await client.get(`/goals/${id}/plan`); return r.data } catch (e) { return null }
}

export const deleteGoal = async (id) => {
  try { const r = await client.delete(`/goals/${id}`); return r.data } catch (e) { return { error: e.message } }
}

export const isAdmin = async () => {
  try {
    const t = localStorage.getItem('auth_token')
    const r = await client.get('/auth/is_admin')
    return r.data?.is_admin || false
  } catch (e) {
    return false
  }
}

export const getManifest = async () => {
  try {
    const r = await client.get('/ml/manifest')
    return r.data
  } catch (e) {
    return null
  }
}

export const getArtifacts = async () => {
  try {
    const r = await client.get('/ml/artifacts')
    return r.data
  } catch (e) {
    return null
  }
}

export const promote = async (file) => {
  try {
    const r = await client.post('/ml/promote', { file })
    return r.data
  } catch (e) {
    return { error: e.message }
  }
}

export const getMLStatus = async () => {
  try {
    const r = await client.get('/ml/status')
    return r.data
  } catch (e) { return null }
}

export const retrain = async () => {
  try {
    const r = await client.post('/ml/retrain')
    return r.data
  } catch (e) { return { ok: false, error: e.message } }
}
