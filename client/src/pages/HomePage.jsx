import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FaSearch, FaTicketAlt } from 'react-icons/fa'
import { fetchMovies } from '../services/movieService.js'
import { addFavorite, fetchFavorites, removeFavorite } from '../services/socialService.js'
import { extractErrorMessage } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'
import posterFallback from '../assets/poster-fallback.svg'
import { formatDateIST, formatDuration } from '../utils/formatters.js'
import MovieCard from '../components/MovieCard.jsx'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function HomePage() {
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()

  const [movies, setMovies] = useState([])
  const [favoriteIds, setFavoriteIds] = useState(new Set())
  const [favoriteBusyId, setFavoriteBusyId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [heroImgSrc, setHeroImgSrc] = useState(posterFallback)

  const loadCatalog = useCallback(async (signal) => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchMovies({ limit: 24, sortBy: 'releaseDate', order: 'desc' }, signal)
      setMovies(data.movies || [])
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to load movies right now.')
      if (msg) setError(msg)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadCatalog(controller.signal)
    return () => controller.abort()
  }, [loadCatalog])

  useEffect(() => {
    if (!isAuthenticated) {
      setFavoriteIds(new Set())
      return
    }
    const controller = new AbortController()
    fetchFavorites(controller.signal)
      .then((data) => {
        const ids = new Set((data.favorites || []).map((fav) => String(fav.movieId?._id || fav.movieId)))
        setFavoriteIds(ids)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [isAuthenticated])

  const [nowTs] = useState(() => Date.now())
  const nowShowing = useMemo(
    () => movies.filter((m) => new Date(m.releaseDate).getTime() <= nowTs),
    [movies, nowTs]
  )
  const upcomingMovies = useMemo(
    () => movies.filter((m) => new Date(m.releaseDate).getTime() > nowTs),
    [movies, nowTs]
  )
  const featuredMovie = nowShowing[0] || movies[0] || null

  useEffect(() => {
    setHeroImgSrc(featuredMovie?.posterUrl || posterFallback)
  }, [featuredMovie])

  const genres = useMemo(() => {
    const set = new Set()
    for (const m of movies) {
      for (const g of m.genre || []) set.add(g)
    }
    return [...set].sort()
  }, [movies])

  const languages = useMemo(() => {
    const set = new Set()
    for (const m of movies) {
      for (const l of m.language || []) set.add(l)
    }
    return [...set].sort()
  }, [movies])

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    const trimmed = searchQuery.trim()
    navigate(trimmed ? `/movies?search=${encodeURIComponent(trimmed)}` : '/movies')
  }

  const handleToggleFavorite = async (movieId) => {
    if (!isAuthenticated) {
      navigate('/login')
      return
    }
    setFavoriteBusyId(movieId)
    try {
      if (favoriteIds.has(movieId)) {
        await removeFavorite(movieId)
        setFavoriteIds((prev) => {
          const next = new Set(prev)
          next.delete(movieId)
          return next
        })
      } else {
        await addFavorite(movieId)
        setFavoriteIds((prev) => new Set(prev).add(movieId))
      }
    } catch {
      // Errors surface silently or on dedicated watchlist page
    } finally {
      setFavoriteBusyId(null)
    }
  }

  return (
    <div className="d-flex flex-column gap-4">
      <section className="im-hero p-4 p-lg-5">
        <div className="row align-items-center g-4">
          <div className="col-lg-8">
            <p className="text-danger fw-semibold small text-uppercase mb-2">
              IMovies — Movie ticket booking made simple.
            </p>
            {featuredMovie ? (
              <>
                <h1 className="display-6 fw-bold mb-2">{featuredMovie.title}</h1>
                <p className="im-muted mb-3">
                  {(featuredMovie.genre || []).join(', ')} • {(featuredMovie.language || []).join(', ')} •{' '}
                  {formatDuration(featuredMovie.duration)}
                </p>
                <p className="mb-4" style={{ maxWidth: '62ch' }}>
                  {featuredMovie.description}
                </p>
                <div className="d-flex flex-wrap gap-2 mb-4">
                  <Link
                    to={`/movies/${featuredMovie._id}/shows`}
                    className="btn im-btn-primary d-inline-flex align-items-center gap-2"
                  >
                    <FaTicketAlt aria-hidden="true" />
                    Book Tickets
                  </Link>
                  <Link to="/movies" className="btn btn-outline-light">
                    Browse All Movies
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h1 className="display-6 fw-bold mb-2">Book Cinema Tickets with Real-Time Seats</h1>
                <p className="im-muted mb-4">
                  Browse movies, pick your preferred theater and showtime, and reserve seats seamlessly.
                </p>
              </>
            )}

            <form onSubmit={handleSearchSubmit} className="d-flex gap-2" style={{ maxWidth: '480px' }}>
              <label htmlFor="home-search" className="visually-hidden">
                Search movies by title
              </label>
              <input
                id="home-search"
                type="search"
                className="form-control im-input"
                placeholder="Search movies by title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button type="submit" className="btn btn-outline-light d-inline-flex align-items-center gap-2">
                <FaSearch aria-hidden="true" />
                <span>Search</span>
              </button>
            </form>
          </div>

          {featuredMovie && (
            <div className="col-lg-4 d-none d-lg-flex justify-content-end">
              <div className="im-poster-wrap rounded overflow-hidden border border-secondary" style={{ width: '220px' }}>
                <img
                  src={heroImgSrc}
                  alt={`${featuredMovie.title} featured poster`}
                  className="im-poster-img"
                  onError={() => {
                    if (heroImgSrc !== posterFallback) setHeroImgSrc(posterFallback)
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {(genres.length > 0 || languages.length > 0) && (
        <section aria-label="Browse by genre and language" className="im-card p-3">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="im-muted small fw-semibold me-1">Genres:</span>
            {genres.map((genre) => (
              <Link
                key={genre}
                to={`/movies?genre=${encodeURIComponent(genre)}`}
                className="badge im-badge-genre text-decoration-none px-3 py-2"
              >
                {genre}
              </Link>
            ))}
            <span className="im-muted small fw-semibold ms-lg-3 me-1">Languages:</span>
            {languages.map((lang) => (
              <Link
                key={lang}
                to={`/movies?language=${encodeURIComponent(lang)}`}
                className="badge im-badge-genre text-decoration-none px-3 py-2"
              >
                {lang}
              </Link>
            ))}
          </div>
        </section>
      )}

      {loading && <Loader message="Loading movies..." />}
      {!loading && error && (
        <ErrorMessage
          message={error}
          onRetry={() => loadCatalog()}
        />
      )}

      {!loading && !error && movies.length === 0 && (
        <EmptyState
          title="No movies available yet"
          description="Check back soon for new listings and upcoming releases."
        />
      )}

      {!loading && !error && nowShowing.length > 0 && (
        <section>
          <div className="d-flex align-items-center justify-content-between mb-3">
            <h2 className="h4 mb-0">Now Showing</h2>
            <Link to="/movies" className="small">
              See all
            </Link>
          </div>
          <div className="row g-3 g-md-4">
            {nowShowing.map((movie) => (
              <div key={movie._id} className="col-12 col-sm-6 col-md-4 col-lg-3">
                <MovieCard
                  movie={movie}
                  isFavorite={favoriteIds.has(String(movie._id))}
                  favoriteBusy={favoriteBusyId === movie._id}
                  onToggleFavorite={isAuthenticated ? handleToggleFavorite : undefined}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {!loading && !error && upcomingMovies.length > 0 && (
        <section>
          <div className="d-flex align-items-center justify-content-between mb-3">
            <h2 className="h4 mb-0">Upcoming Movies</h2>
            <span className="im-muted small">Releasing soon</span>
          </div>
          <div className="row g-3 g-md-4">
            {upcomingMovies.map((movie) => (
              <div key={movie._id} className="col-12 col-sm-6 col-md-4 col-lg-3">
                <MovieCard
                  movie={movie}
                  isFavorite={favoriteIds.has(String(movie._id))}
                  favoriteBusy={favoriteBusyId === movie._id}
                  onToggleFavorite={isAuthenticated ? handleToggleFavorite : undefined}
                />
                <p className="im-muted small mt-1 mb-0">
                  Release: {formatDateIST(movie.releaseDate)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
