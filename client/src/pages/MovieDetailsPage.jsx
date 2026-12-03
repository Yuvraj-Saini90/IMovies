import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  FaCalendarAlt,
  FaClock,
  FaExternalLinkAlt,
  FaHeart,
  FaMapMarkerAlt,
  FaRegHeart,
  FaStar,
  FaTrash,
} from 'react-icons/fa'
import { fetchMovieById } from '../services/movieService.js'
import { fetchShows } from '../services/theaterShowService.js'
import {
  addFavorite,
  createReview,
  deleteReview,
  fetchFavorites,
  fetchMovieReviews,
  removeFavorite,
  updateReview,
} from '../services/socialService.js'
import { moderateDeleteReview } from '../services/adminService.js'
import { extractErrorMessage } from '../services/api.js'
import { useAuth } from '../hooks/useAuth.js'
import { useAsyncResource } from '../hooks/useAsyncResource.js'
import posterFallback from '../assets/poster-fallback.svg'
import { resolveMoviePoster } from '../utils/posters.js'
import {
  formatCurrencyPaise,
  formatDateIST,
  formatDuration,
  formatTimeIST,
  getIstDateKey,
  getReleaseStatus,
} from '../utils/formatters.js'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function MovieDetailsPage() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, isAuthenticated, isAdmin } = useAuth()

  const showtimesOnlyFocus = location.pathname.endsWith('/shows')

  const [favBusy, setFavBusy] = useState(false)
  const [failedPosterUrl, setFailedPosterUrl] = useState('')

  const [selectedCity, setSelectedCity] = useState('')
  const [selectedDate, setSelectedDate] = useState('')
  const [selectedTheaterId, setSelectedTheaterId] = useState('')

  const [ratingInput, setRatingInput] = useState(5)
  const [commentInput, setCommentInput] = useState('')
  const [editingReviewId, setEditingReviewId] = useState(null)
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const [reviewError, setReviewError] = useState('')

  const movieDataFetcher = useCallback(async (signal) => {
    const [movieData, showsData, reviewsData] = await Promise.all([
      fetchMovieById(id, signal),
      fetchShows({ movieId: id, status: 'scheduled', limit: 50 }, signal),
      fetchMovieReviews(id, { limit: 20 }, signal),
    ])
    const now = new Date()
    const bookableShows = (showsData.shows || []).filter(
      (show) => show.status === 'scheduled' && new Date(show.endTime) > now
    )
    return {
      movie: movieData.movie,
      shows: bookableShows,
      reviews: reviewsData.reviews || [],
      reviewSummary: reviewsData.summary || { averageRating: null, reviewCount: 0 },
    }
  }, [id])

  const handleMovieDataLoaded = useCallback((loaded) => {
    if (loaded?.shows?.length > 0) {
      setSelectedDate((prev) => prev || getIstDateKey(loaded.shows[0].startTime))
    }
  }, [])

  const {
    data: detailsData,
    loading,
    error,
    refetch: loadMovieData,
    setData: setDetailsData,
  } = useAsyncResource(movieDataFetcher, `movie-details:${id}`, {
    fallbackError: 'Unable to load movie details.',
    onSuccess: handleMovieDataLoaded,
  })

  const movie = detailsData?.movie || null
  const shows = useMemo(() => detailsData?.shows || [], [detailsData])
  const reviews = useMemo(() => detailsData?.reviews || [], [detailsData])
  const reviewSummary = detailsData?.reviewSummary || { averageRating: null, reviewCount: 0 }
  const resolvedPoster = resolveMoviePoster(movie)
  const imgSrc = failedPosterUrl === resolvedPoster ? posterFallback : resolvedPoster

  const favFetcher = useCallback((signal) => fetchFavorites(signal), [])
  const { data: favData, setData: setFavData } = useAsyncResource(favFetcher, `movie-fav:${id}`, {
    enabled: isAuthenticated,
  })

  const isFavorite = useMemo(() => {
    if (!isAuthenticated) return false
    return (favData?.favorites || []).some(
      (fav) => String(fav.movieId?._id || fav.movieId) === String(id)
    )
  }, [isAuthenticated, favData, id])

  const cities = useMemo(() => {
    const set = new Set()
    for (const show of shows) {
      if (show.theaterId?.location?.city) set.add(show.theaterId.location.city)
    }
    return [...set].sort()
  }, [shows])

  const availableDates = useMemo(() => {
    const set = new Set()
    for (const show of shows) {
      if (selectedCity && show.theaterId?.location?.city !== selectedCity) continue
      const dateKey = getIstDateKey(show.startTime)
      if (dateKey) set.add(dateKey)
    }
    return [...set].sort()
  }, [shows, selectedCity])

  const availableTheaters = useMemo(() => {
    const map = new Map()
    for (const show of shows) {
      if (selectedCity && show.theaterId?.location?.city !== selectedCity) continue
      if (selectedDate && getIstDateKey(show.startTime) !== selectedDate) continue
      if (show.theaterId?._id) {
        map.set(show.theaterId._id, show.theaterId)
      }
    }
    return [...map.values()]
  }, [shows, selectedCity, selectedDate])

  const filteredShows = useMemo(() => {
    return shows.filter((show) => {
      if (selectedCity && show.theaterId?.location?.city !== selectedCity) return false
      if (selectedDate && getIstDateKey(show.startTime) !== selectedDate) return false
      if (selectedTheaterId && show.theaterId?._id !== selectedTheaterId) return false
      return true
    })
  }, [shows, selectedCity, selectedDate, selectedTheaterId])

  const groupedByTheater = useMemo(() => {
    const map = new Map()
    for (const show of filteredShows) {
      const theaterId = show.theaterId?._id || 'unknown'
      if (!map.has(theaterId)) {
        map.set(theaterId, { theater: show.theaterId, shows: [] })
      }
      map.get(theaterId).shows.push(show)
    }
    return [...map.values()]
  }, [filteredShows])

  const myExistingReview = useMemo(
    () =>
      user ? reviews.find((rev) => String(rev.userId?._id || rev.userId) === String(user._id)) : null,
    [reviews, user]
  )

  const handleToggleFavorite = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } })
      return
    }
    setFavBusy(true)
    try {
      if (isFavorite) {
        await removeFavorite(id)
        setFavData((prev) => ({
          ...prev,
          favorites: (prev?.favorites || []).filter(
            (fav) => String(fav.movieId?._id || fav.movieId) !== String(id)
          ),
        }))
      } else {
        await addFavorite(id)
        setFavData((prev) => ({
          ...prev,
          favorites: [...(prev?.favorites || []), { movieId: id }],
        }))
      }
    } catch {
      // Keep current state on failure
    } finally {
      setFavBusy(false)
    }
  }

  const refreshReviews = async () => {
    const reviewsData = await fetchMovieReviews(id, { limit: 20 })
    setDetailsData((prev) => ({
      ...prev,
      reviews: reviewsData.reviews || [],
      reviewSummary: reviewsData.summary || { averageRating: null, reviewCount: 0 },
    }))
  }

  const handleReviewSubmit = async (e) => {
    e.preventDefault()
    if (reviewSubmitting) return

    setReviewError('')
    setReviewSubmitting(true)
    try {
      if (editingReviewId) {
        await updateReview(editingReviewId, {
          rating: Number(ratingInput),
          comment: commentInput.trim(),
        })
        setEditingReviewId(null)
      } else {
        await createReview({
          movieId: id,
          rating: Number(ratingInput),
          comment: commentInput.trim(),
        })
      }
      setCommentInput('')
      setRatingInput(5)
      await refreshReviews()
    } catch (err) {
      setReviewError(extractErrorMessage(err, 'Unable to save review.'))
    } finally {
      setReviewSubmitting(false)
    }
  }

  const handleStartEdit = (rev) => {
    setEditingReviewId(rev._id)
    setRatingInput(rev.rating)
    setCommentInput(rev.comment || '')
    setReviewError('')
  }

  const handleDeleteReview = async (revId, asAdmin = false) => {
    setReviewError('')
    try {
      if (asAdmin) {
        await moderateDeleteReview(revId)
      } else {
        await deleteReview(revId)
      }
      if (editingReviewId === revId) {
        setEditingReviewId(null)
        setCommentInput('')
      }
      await refreshReviews()
    } catch (err) {
      setReviewError(extractErrorMessage(err, 'Unable to delete review.'))
    }
  }

  if (loading) return <Loader message="Loading movie and showtimes..." />
  if (error) return <ErrorMessage message={error} onRetry={() => loadMovieData()} />
  if (!movie) return <EmptyState title="Movie not found" />

  const releaseStatus = getReleaseStatus(movie.releaseDate)
  const hasValidTrailer =
    typeof movie.trailerUrl === 'string' &&
    (movie.trailerUrl.startsWith('http://') || movie.trailerUrl.startsWith('https://'))

  return (
    <div className="d-flex flex-column gap-4">
      {!showtimesOnlyFocus && (
        <section className="im-card p-3 p-md-4">
          <div className="row g-4 align-items-start">
            <div className="col-12 col-sm-5 col-md-4 col-lg-3">
              <div className="im-poster-wrap rounded overflow-hidden">
                <img
                  src={imgSrc}
                  alt={`${movie.title} poster`}
                  className="im-poster-img"
                  onError={() => {
                    if (resolvedPoster !== posterFallback) {
                      setFailedPosterUrl(resolvedPoster)
                    }
                  }}
                />
              </div>
            </div>

            <div className="col-12 col-sm-7 col-md-8 col-lg-9">
              <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                {releaseStatus && (
                  <span
                    className={`badge ${
                      releaseStatus === 'Upcoming' ? 'bg-warning text-dark' : 'bg-danger'
                    }`}
                  >
                    {releaseStatus}
                  </span>
                )}
                {movie.certification && (
                  <span className="badge im-badge-genre">{movie.certification}</span>
                )}
                {reviewSummary.averageRating !== null ? (
                  <span className="badge bg-dark border border-warning text-warning d-inline-flex align-items-center gap-1">
                    <FaStar aria-hidden="true" />
                    {reviewSummary.averageRating} / 5 ({reviewSummary.reviewCount})
                  </span>
                ) : (
                  <span className="im-muted small">No customer ratings yet</span>
                )}
              </div>

              <h1 className="h2 mb-2">{movie.title}</h1>
              <p className="im-muted mb-3">
                {(movie.genre || []).join(', ')} • {(movie.language || []).join(', ')} •{' '}
                <FaClock className="me-1" aria-hidden="true" />
                {formatDuration(movie.duration)} • Released {formatDateIST(movie.releaseDate)}
              </p>

              <p className="mb-3">{movie.description}</p>

              <div className="small im-muted mb-4">
                <div>
                  <strong className="text-light">Director:</strong> {movie.director}
                </div>
                {movie.cast?.length > 0 && (
                  <div>
                    <strong className="text-light">Cast:</strong> {movie.cast.join(', ')}
                  </div>
                )}
              </div>

              <div className="d-flex flex-wrap gap-2">
                <a href="#showtimes" className="btn im-btn-primary">
                  Select Showtime
                </a>
                <button
                  type="button"
                  className="btn btn-outline-light d-inline-flex align-items-center gap-2"
                  disabled={favBusy}
                  onClick={handleToggleFavorite}
                >
                  {isFavorite ? (
                    <>
                      <FaHeart className="text-danger" aria-hidden="true" />
                      <span>Saved in Watchlist</span>
                    </>
                  ) : (
                    <>
                      <FaRegHeart aria-hidden="true" />
                      <span>Add to Watchlist</span>
                    </>
                  )}
                </button>
                {hasValidTrailer && (
                  <a
                    href={movie.trailerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline-light d-inline-flex align-items-center gap-2"
                  >
                    <span>Watch Trailer</span>
                    <FaExternalLinkAlt size={12} aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {showtimesOnlyFocus && (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <h1 className="h3 mb-1">{movie.title} — Showtimes</h1>
            <p className="im-muted small mb-0">
              All showtimes are shown in IST (Asia/Kolkata).
            </p>
          </div>
          <Link to={`/movies/${movie._id}`} className="btn btn-sm btn-outline-light">
            Back to Movie Details
          </Link>
        </div>
      )}

      <section id="showtimes" className="im-card p-3 p-md-4">
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-3">
          <h2 className="h4 mb-0">Available Showtimes</h2>
          <span className="im-muted small">Times in Asia/Kolkata (IST)</span>
        </div>

        {shows.length === 0 ? (
          <EmptyState
            title="No upcoming shows scheduled"
            description="There are currently no active showtimes available for this movie."
          />
        ) : (
          <>
            <div className="row g-3 mb-4">
              <div className="col-12 col-md-4">
                <label htmlFor="show-city" className="form-label small">
                  City / Location
                </label>
                <select
                  id="show-city"
                  className="form-select form-select-sm im-select"
                  value={selectedCity}
                  onChange={(e) => {
                    setSelectedCity(e.target.value)
                    setSelectedTheaterId('')
                  }}
                >
                  <option value="">All cities</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-md-4">
                <label htmlFor="show-date" className="form-label small">
                  Date
                </label>
                <select
                  id="show-date"
                  className="form-select form-select-sm im-select"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                >
                  <option value="">All upcoming dates</option>
                  {availableDates.map((d) => (
                    <option key={d} value={d}>
                      {formatDateIST(`${d}T00:00:00+05:30`)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-md-4">
                <label htmlFor="show-theater" className="form-label small">
                  Theater
                </label>
                <select
                  id="show-theater"
                  className="form-select form-select-sm im-select"
                  value={selectedTheaterId}
                  onChange={(e) => setSelectedTheaterId(e.target.value)}
                >
                  <option value="">All theaters</option>
                  {availableTheaters.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {groupedByTheater.length === 0 ? (
              <EmptyState
                title="No shows match your filters"
                description="Try selecting a different date, city, or theater."
              />
            ) : (
              <div className="d-flex flex-column gap-3">
                {groupedByTheater.map(({ theater, shows: theaterShows }) => (
                  <div key={theater?._id} className="p-3 rounded border border-secondary bg-dark bg-opacity-25">
                    <div className="mb-2">
                      <h3 className="h6 mb-1">{theater?.name}</h3>
                      <p className="im-muted small mb-0 d-flex align-items-center gap-1">
                        <FaMapMarkerAlt aria-hidden="true" />
                        {theater?.location?.address}, {theater?.location?.city}, {theater?.location?.state}
                      </p>
                    </div>
                    <div className="d-flex flex-wrap gap-2 mt-3">
                      {theaterShows.map((show) => {
                        const prices = Object.values(show.ticketPrices || {})
                        const minPrice = prices.length ? Math.min(...prices) : 0
                        const maxPrice = prices.length ? Math.max(...prices) : 0
                        return (
                          <Link
                            key={show._id}
                            to={`/shows/${show._id}/seats`}
                            className="btn btn-outline-light text-start px-3 py-2"
                          >
                            <div className="fw-semibold d-flex align-items-center gap-2">
                              <span>{formatTimeIST(show.startTime)}</span>
                              <span className="badge im-badge-genre">Screen {show.screenNumber}</span>
                            </div>
                            <div className="im-muted small">
                              <FaCalendarAlt className="me-1" aria-hidden="true" />
                              {formatDateIST(show.startTime)} •{' '}
                              {minPrice === maxPrice
                                ? formatCurrencyPaise(minPrice)
                                : `${formatCurrencyPaise(minPrice)} – ${formatCurrencyPaise(maxPrice)}`}
                            </div>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {!showtimesOnlyFocus && (
        <section className="im-card p-3 p-md-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <h2 className="h4 mb-0">Customer Reviews</h2>
            {reviewSummary.averageRating !== null && (
              <span className="text-warning fw-semibold">
                Average: {reviewSummary.averageRating} / 5 ({reviewSummary.reviewCount} review(s))
              </span>
            )}
          </div>

          <ErrorMessage message={reviewError} />

          {isAuthenticated ? (
            (!myExistingReview || editingReviewId) && (
              <form onSubmit={handleReviewSubmit} className="p-3 rounded border border-secondary mb-4">
                <h3 className="h6 mb-3">
                  {editingReviewId ? 'Edit Your Review' : 'Write a Review'}
                </h3>
                <div className="row g-3">
                  <div className="col-12 col-sm-4 col-md-3">
                    <label htmlFor="review-rating" className="form-label small">
                      Rating (1 to 5)
                    </label>
                    <select
                      id="review-rating"
                      className="form-select im-select"
                      value={ratingInput}
                      onChange={(e) => setRatingInput(Number(e.target.value))}
                    >
                      {[5, 4, 3, 2, 1].map((val) => (
                        <option key={val} value={val}>
                          {val} Star{val > 1 ? 's' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12 col-sm-8 col-md-9">
                    <label htmlFor="review-comment" className="form-label small">
                      Comment (optional)
                    </label>
                    <textarea
                      id="review-comment"
                      rows={2}
                      maxLength={1000}
                      className="form-control im-input"
                      placeholder="Share your thoughts about this movie..."
                      value={commentInput}
                      onChange={(e) => setCommentInput(e.target.value)}
                    />
                  </div>
                </div>
                <div className="d-flex gap-2 mt-3">
                  <button type="submit" className="btn btn-sm im-btn-primary" disabled={reviewSubmitting}>
                    {reviewSubmitting
                      ? 'Saving...'
                      : editingReviewId
                        ? 'Update Review'
                        : 'Submit Review'}
                  </button>
                  {editingReviewId && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light"
                      onClick={() => {
                        setEditingReviewId(null)
                        setCommentInput('')
                        setRatingInput(5)
                      }}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>
            )
          ) : (
            <p className="im-muted small mb-4">
              <Link to="/login" state={{ from: location }}>
                Sign in
              </Link>{' '}
              to submit a review for this movie.
            </p>
          )}

          {reviews.length === 0 ? (
            <p className="im-muted mb-0">No reviews submitted yet.</p>
          ) : (
            <div className="d-flex flex-column gap-3">
              {reviews.map((rev) => {
                const isOwner = user && String(rev.userId?._id || rev.userId) === String(user._id)
                return (
                  <article key={rev._id} className="p-3 rounded border border-secondary">
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                      <div className="d-flex align-items-center gap-2">
                        <strong>{rev.userId?.name || 'Customer'}</strong>
                        <span className="badge bg-dark border border-warning text-warning">
                          {rev.rating} / 5
                        </span>
                      </div>
                      <span className="im-muted small">{formatDateIST(rev.createdAt)}</span>
                    </div>
                    {rev.comment && <p className="mb-2">{rev.comment}</p>}
                    {(isOwner || isAdmin) && (
                      <div className="d-flex gap-2 mt-2">
                        {isOwner && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-light"
                            onClick={() => handleStartEdit(rev)}
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1"
                          onClick={() => handleDeleteReview(rev._id, !isOwner && isAdmin)}
                        >
                          <FaTrash size={11} aria-hidden="true" />
                          <span>{!isOwner && isAdmin ? 'Moderate Remove' : 'Delete'}</span>
                        </button>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
