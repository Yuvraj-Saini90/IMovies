import api from './api.js'

export async function fetchShowSeats(showId, signal) {
  const { data } = await api.get(`/api/shows/${showId}/seats`, { signal })
  return data
}

export async function lockShowSeats(showId, seatIds) {
  const { data } = await api.post('/api/seats/lock', { showId, seatIds })
  return data
}

export async function releaseShowSeats(showId, seatIds) {
  const { data } = await api.post('/api/seats/release', { showId, seatIds })
  return data
}

export async function createBooking(showId, seatIds) {
  const { data } = await api.post('/api/bookings', { showId, seatIds })
  return data
}

export async function fetchMyBookings(signal) {
  const { data } = await api.get('/api/bookings', { signal })
  return data
}

export async function fetchBookingById(bookingId, signal) {
  const { data } = await api.get(`/api/bookings/${bookingId}`, { signal })
  return data
}

export async function cancelBooking(bookingId) {
  const { data } = await api.post(`/api/bookings/${bookingId}/cancel`)
  return data
}

export async function fetchPaymentConfig(signal) {
  const { data } = await api.get('/api/payments/config', { signal })
  return data
}

export async function createPaymentOrder(bookingId) {
  const { data } = await api.post('/api/payments/create-order', { bookingId })
  return data
}

export async function completeDemoPayment(payload) {
  const { data } = await api.post('/api/payments/demo/complete', payload)
  return data
}

export async function verifyPayment(payload) {
  const { data } = await api.post('/api/payments/verify', payload)
  return data
}

export async function recordPaymentFailure(payload) {
  const { data } = await api.post('/api/payments/failure', payload)
  return data
}

export async function fetchBookingPayments(bookingId, signal) {
  const { data } = await api.get(`/api/payments/booking/${bookingId}`, { signal })
  return data
}
