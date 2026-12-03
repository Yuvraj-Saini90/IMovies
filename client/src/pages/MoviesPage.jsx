import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchMovies } from '../services/movieService.js'
import { addFavorite, fetchFavorites, removeFavorite } from '../services/socialService.js'
import { extractErrorMessage } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useDebounce } from '../hooks/useDebounce.js'
import MovieCard from '../components/MovieCard.jsx'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Pagination from '../components/Pagination.jsx'

export default function MoviesPage() {
  const { isAuthenticated } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState(() => searchParams.get('search') || '')
  const [genre, setGenre] = useState(() => searchParams.get('genre') || '')
  const [language, setLanguage] = useState(() => searchParams.get('language') || '')
  const [location, setLocation] = useState(() => searchParams.get('location') || '')
  const [releaseFrom, setReleaseFrom] = useState(() => searchParams.get('releaseFrom') || '')
  const [releaseTo, setReleaseTo] = useState(() => searchParams.get('releaseTo') || '')
  const [minRating, setMinRating] = useState(() => searchParams.get('minRating') || '')
  const [sortBy, setSortBy] = useState(() => searchParams.get('sortBy') || 'releaseDate')
  const [order, setOrder] = useState(() => searchParams.get('order') || 'desc')
  const [page, setPage] = useState(() => Number(searchParams.get('page')) || 1)

  const debouncedSearch = useDebounce(search, 350)
  const debouncedLocation = useDebounce(location, 350)

  const [movies, setMovies] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 })
  const [favoriteIds, setFavoriteIds] = useState(new Set())
  const [favoriteBusyId, setFavoriteBusyId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadMovies = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      const params = {
        search: debouncedSearch.trim(),
        genre: genre.trim(),
        language: language.trim(),
        location: debouncedLocation.trim(),
        releaseFrom,
        releaseTo,
        minRating,
        sortBy,
        order,
        page,
        limit: 12,
      }

      try {
        const data = await fetchMovies(params, signal)
        setMovies(data.movies || [])
        setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 })
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load movies.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [debouncedSearch, genre, language, debouncedLocation, releaseFrom, releaseTo, minRating, sortBy, order, page]
  )

  useEffect(() => {
    const nextParams = {}
    if (debouncedSearch.trim()) nextParams.search = debouncedSearch.trim()
    if (genre.trim()) nextParams.genre = genre.trim()
    if (language.trim()) nextParams.language = language.trim()
    if (debouncedLocation.trim()) nextParams.location = debouncedLocation.trim()
    if (releaseFrom) nextParams.releaseFrom = releaseFrom
    if (releaseTo) nextParams.releaseTo = releaseTo
    if (minRating) nextParams.minRating = minRating
    if (sortBy !== 'releaseDate') nextParams.sortBy = sortBy
    if (order !== 'desc') nextParams.order = order
    if (page > 1) nextParams.page = String(page)
    setSearchParams(nextParams, { replace: true })
  }, [
    debouncedSearch,
    genre,
    language,
    debouncedLocation,
    releaseFrom,
    releaseTo,
    minRating,
    sortBy,
    order,
    page,
    setSearchParams,
  ])

  useEffect(() => {
    const controller = new AbortController()
    loadMovies(controller.signal)
    return () => controller.abort()
  }, [loadMovies])

  useEffect(() => {
    if (!isAuthenticated) {
      setFavoriteIds(new Set())
      return
    }
    const controller = new AbortController()
    fetchFavorites(controller.signal)
      .then((data) => {
        setFavoriteIds(new Set((data.favorites || []).map((f) => String(f.movieId?._id || f.movieId))))
      })
      .catch(() => {})
    return () => controller.abort()
  }, [isAuthenticated])

  const handleToggleFavorite = async (movieId) => {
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
      // Ignore transient toggle errors here
    } finally {
      setFavoriteBusyId(null)
    }
  }

  const handleResetFilters = () => {
    setSearch('')
    setGenre('')
    setLanguage('')
    setLocation('')
    setReleaseFrom('')
    setReleaseTo('')
    setMinRating('')
    setSortBy('releaseDate')
    setOrder('desc')
    setPage(1)
  }

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Browse Movies</h1>
          <p className="im-muted small mb-0">
            Search and filter by genre, language, city, release date, or customer rating.
          </p>
        </div>
        <span className="im-muted small">{pagination.total} movie(s) found</span>
      </div>

      <section className="im-card p-3 p-md-4 mb-4" aria-label="Movie filters">
        <div className="row g-3">
          <div className="col-12 col-md-4">
            <label htmlFor="filter-search" className="form-label small">
              Title Search
            </label>
            <input
              id="filter-search"
              type="search"
              className="form-control form-control-sm im-input"
              placeholder="Search movie title..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <div className="col-6 col-md-2">
            <label htmlFor="filter-genre" className="form-label small">
              Genre
            </label>
            <input
              id="filter-genre"
              type="text"
              className="form-control form-control-sm im-input"
              placeholder="e.g. Sci-Fi"
              value={genre}
              onChange={(e) => {
                setGenre(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <div className="col-6 col-md-2">
            <label htmlFor="filter-language" className="form-label small">
              Language
            </label>
            <input
              id="filter-language"
              type="text"
              className="form-control form-control-sm im-input"
              placeholder="e.g. Hindi"
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <div className="col-6 col-md-2">
            <label htmlFor="filter-location" className="form-label small">
              Theater City
            </label>
            <input
              id="filter-location"
              type="text"
              className="form-control form-control-sm im-input"
              placeholder="e.g. Hyderabad"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <div className="col-6 col-md-2">
            <label htmlFor="filter-rating" className="form-label small">
              Min Rating
            </label>
            <select
              id="filter-rating"
              className="form-select form-select-sm im-select"
              value={minRating}
              onChange={(e) => {
                setMinRating(e.target.value)
                setPage(1)
              }}
            >
              <option value="">Any rating</option>
              <option value="4">4+ stars</option>
              <option value="3">3+ stars</option>
              <option value="2">2+ stars</option>
              <option value="1">1+ stars</option>
            </select>
          </div>

          <div className="col-6 col-md-3">
            <label htmlFor="filter-from" className="form-label small">
              Released From
            </label>
            <input
              id="filter-from"
              type="date"
              className="form-control form-control-sm im-input"
              value={releaseFrom}
              onChange={(e) => {
                setReleaseFrom(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <div className="col-6 col-md-3">
            <label htmlFor="filter-to" className="form-label small">
              Released To
            </label>
            <input
              id="filter-to"
              type="date"
              className="form-control form-control-sm im-input"
              value={releaseTo}
              onChange={(e) => {
                setReleaseTo(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <div className="col-6 col-md-2">
            <label htmlFor="filter-sort" className="form-label small">
              Sort By
            </label>
            <select
              id="filter-sort"
              className="form-select form-select-sm im-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value)
                setPage(1)
              }}
            >
              <option value="releaseDate">Release Date</option>
              <option value="title">Title</option>
              <option value="averageRating">Rating</option>
              <option value="createdAt">Recently Added</option>
            </select>
          </div>

          <div className="col-6 col-md-2">
            <label htmlFor="filter-order" className="form-label small">
              Order
            </label>
            <select
              id="filter-order"
              className="form-select form-select-sm im-select"
              value={order}
              onChange={(e) => {
                setOrder(e.target.value)
                setPage(1)
              }}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>

          <div className="col-12 col-md-2 d-flex align-items-end">
            <button type="button" className="btn btn-sm btn-outline-light w-100" onClick={handleResetFilters}>
              Clear Filters
            </button>
          </div>
        </div>
      </section>

      {loading && <Loader message="Searching movies..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadMovies()} />}

      {!loading && !error && movies.length === 0 && (
        <EmptyState
          title="No matching movies found"
          description="Try adjusting your search query, genre, language, or location filter."
          action={
            <button type="button" className="btn btn-sm im-btn-primary" onClick={handleResetFilters}>
              Reset Filters
            </button>
          }
        />
      )}

      {!loading && !error && movies.length > 0 && (
        <>
          <div className="row g-3 g-md-4">
            {movies.map((movie) => (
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
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </>
      )}
    </div>
  )
}
