import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchFavorites, removeFavorite } from '../services/socialService.js'
import { extractErrorMessage } from '../services/api.js'
import MovieCard from '../components/MovieCard.jsx'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function FavoritesPage() {
  const [favorites, setFavorites] = useState([])
  const [busyMovieId, setBusyMovieId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadFavorites = useCallback(async (signal) => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchFavorites(signal)
      setFavorites(data.favorites || [])
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to load your watchlist.')
      if (msg) setError(msg)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadFavorites(controller.signal)
    return () => controller.abort()
  }, [loadFavorites])

  const handleRemoveFavorite = async (movieId) => {
    setBusyMovieId(movieId)
    setError('')
    try {
      await removeFavorite(movieId)
      setFavorites((prev) => prev.filter((item) => String(item.movieId?._id || item.movieId) !== String(movieId)))
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to remove movie from watchlist.'))
    } finally {
      setBusyMovieId(null)
    }
  }

  return (
    <div>
      <div className="mb-3">
        <h1 className="h3 mb-1">My Watchlist</h1>
        <p className="im-muted small mb-0">Saved movies you plan to watch.</p>
      </div>

      {loading && <Loader message="Loading your watchlist..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadFavorites()} />}

      {!loading && !error && favorites.length === 0 && (
        <EmptyState
          title="Your watchlist is empty"
          description="Save movies from listings or movie detail pages to access them quickly here."
          action={
            <Link to="/movies" className="btn btn-sm im-btn-primary">
              Browse Movies
            </Link>
          }
        />
      )}

      {!loading && !error && favorites.length > 0 && (
        <div className="row g-3 g-md-4">
          {favorites.map((item) => {
            const movie = item.movieId
            if (!movie?._id) return null
            return (
              <div key={item._id} className="col-12 col-sm-6 col-md-4 col-lg-3">
                <MovieCard
                  movie={movie}
                  isFavorite
                  favoriteBusy={busyMovieId === movie._id}
                  onToggleFavorite={handleRemoveFavorite}
                />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
