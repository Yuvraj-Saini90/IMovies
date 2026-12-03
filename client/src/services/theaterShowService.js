import api from './api.js'

export async function fetchTheaters(params = {}, signal) {
  const { data } = await api.get('/api/theaters', { params, signal })
  return data
}

export async function fetchTheaterById(id, signal) {
  const { data } = await api.get(`/api/theaters/${id}`, { signal })
  return data
}

export async function createTheater(payload) {
  const { data } = await api.post('/api/theaters', payload)
  return data
}

export async function updateTheater(id, payload) {
  const { data } = await api.patch(`/api/theaters/${id}`, payload)
  return data
}

export async function deleteTheater(id) {
  const { data } = await api.delete(`/api/theaters/${id}`)
  return data
}

export async function fetchShows(params = {}, signal) {
  const cleanParams = {}
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      cleanParams[key] = val
    }
  }
  const { data } = await api.get('/api/shows', { params: cleanParams, signal })
  return data
}

export async function fetchShowById(id, signal) {
  const { data } = await api.get(`/api/shows/${id}`, { signal })
  return data
}

export async function createShow(payload) {
  const { data } = await api.post('/api/shows', payload)
  return data
}

export async function updateShow(id, payload) {
  const { data } = await api.patch(`/api/shows/${id}`, payload)
  return data
}

export async function deleteShow(id) {
  const { data } = await api.delete(`/api/shows/${id}`)
  return data
}
