import api from './api.js'

export async function fetchMovies(params = {}, signal) {
  const cleanParams = {}
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      cleanParams[key] = val
    }
  }
  const { data } = await api.get('/api/movies', { params: cleanParams, signal })
  return data
}

export async function fetchMovieById(id, signal) {
  const { data } = await api.get(`/api/movies/${id}`, { signal })
  return data
}

export async function createMovie(payload) {
  const { data } = await api.post('/api/movies', payload)
  return data
}

export async function updateMovie(id, payload) {
  const { data } = await api.patch(`/api/movies/${id}`, payload)
  return data
}

export async function deleteMovie(id) {
  const { data } = await api.delete(`/api/movies/${id}`)
  return data
}
