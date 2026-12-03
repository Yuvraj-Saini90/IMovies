import api from './api.js'

export async function fetchAdminStats(signal) {
  const { data } = await api.get('/api/admin/stats', { signal })
  return data
}

export async function fetchAdminUsers(params = {}, signal) {
  const { data } = await api.get('/api/admin/users', { params, signal })
  return data
}

export async function fetchAdminBookings(params = {}, signal) {
  const clean = {}
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') clean[k] = v
  }
  const { data } = await api.get('/api/admin/bookings', { params: clean, signal })
  return data
}

export async function fetchAdminPayments(params = {}, signal) {
  const clean = {}
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') clean[k] = v
  }
  const { data } = await api.get('/api/admin/payments', { params: clean, signal })
  return data
}

export async function fetchAdminReviews(params = {}, signal) {
  const clean = {}
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') clean[k] = v
  }
  const { data } = await api.get('/api/admin/reviews', { params: clean, signal })
  return data
}

export async function moderateDeleteReview(reviewId) {
  const { data } = await api.delete(`/api/admin/reviews/${reviewId}`)
  return data
}

export async function refundAdminPayment(paymentId) {
  const { data } = await api.post(`/api/payments/${paymentId}/refund`)
  return data
}
