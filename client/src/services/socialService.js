import api from './api.js'

export async function fetchFavorites(signal) {
  const { data } = await api.get('/api/favorites', { signal })
  return data
}

export async function addFavorite(movieId) {
  const { data } = await api.post('/api/favorites', { movieId })
  return data
}

export async function removeFavorite(movieId) {
  const { data } = await api.delete(`/api/favorites/${movieId}`)
  return data
}

export async function fetchMovieReviews(movieId, params = {}, signal) {
  const { data } = await api.get(`/api/reviews/movie/${movieId}`, { params, signal })
  return data
}

export async function createReview(payload) {
  const { data } = await api.post('/api/reviews', payload)
  return data
}

export async function updateReview(id, payload) {
  const { data } = await api.patch(`/api/reviews/${id}`, payload)
  return data
}

export async function deleteReview(id) {
  const { data } = await api.delete(`/api/reviews/${id}`)
  return data
}
