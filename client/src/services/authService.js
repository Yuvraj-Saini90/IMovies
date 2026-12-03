import api from './api.js'

export async function registerUser(payload) {
  const { data } = await api.post('/api/auth/register', payload)
  return data
}

export async function loginUser(payload) {
  const { data } = await api.post('/api/auth/login', payload)
  return data
}

export async function fetchCurrentUser(signal) {
  const { data } = await api.get('/api/auth/me', { signal })
  return data
}

export async function logoutUser() {
  const { data } = await api.post('/api/auth/logout')
  return data
}

export async function fetchProfile(signal) {
  const { data } = await api.get('/api/users/profile', { signal })
  return data
}

export async function updateProfile(payload) {
  const { data } = await api.patch('/api/users/profile', payload)
  return data
}
