import { useCallback, useState } from 'react'
import { fetchAdminReviews, moderateDeleteReview } from '../../services/adminService.js'
import { fetchMovies } from '../../services/movieService.js'
import { extractErrorMessage } from '../../services/api.js'
import { useAsyncResource } from '../../hooks/useAsyncResource.js'
import { formatDateTimeIST } from '../../utils/formatters.js'
import Loader from '../../components/Loader.jsx'
import ErrorMessage from '../../components/ErrorMessage.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import Pagination from '../../components/Pagination.jsx'
import ConfirmationDialog from '../../components/ConfirmationDialog.jsx'

export default function AdminReviewsPage() {
  const [movieId, setMovieId] = useState('')
  const [rating, setRating] = useState('')
  const [page, setPage] = useState(1)

  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const moviesFetcher = useCallback((signal) => fetchMovies({ limit: 100 }, signal), [])
  const { data: moviesData } = useAsyncResource(moviesFetcher, 'admin-review-movie-options')
  const movies = moviesData?.movies || []

  const reviewsFetcher = useCallback(
    (signal) =>
      fetchAdminReviews(
        {
          movieId: movieId || undefined,
          rating: rating || undefined,
          page,
          limit: 10,
        },
        signal
      ),
    [movieId, rating, page]
  )

  const {
    data: reviewsData,
    loading,
    error,
    refetch: loadReviews,
  } = useAsyncResource(reviewsFetcher, `admin-reviews:${movieId}:${rating}:${page}`, {
    fallbackError: 'Unable to load reviews.',
  })

  const reviews = reviewsData?.reviews || []
  const pagination = reviewsData?.pagination || { page: 1, totalPages: 1, total: 0 }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setActionError('')
    setActionSuccess('')
    try {
      await moderateDeleteReview(deleteTarget._id)
      setActionSuccess('Review removed successfully.')
      setDeleteTarget(null)
      await loadReviews()
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to moderate review.'))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="mb-3">
        <h1 className="h3 mb-1">Review Moderation</h1>
        <p className="im-muted small mb-0">
          Inspect user reviews and moderate inappropriate content ({pagination.total || 0} total).
        </p>
      </div>

      {actionSuccess && (
        <div className="alert alert-success py-2 small" role="status">
          {actionSuccess}
        </div>
      )}
      <ErrorMessage message={actionError} />

      <div className="im-card p-3 mb-3">
        <div className="row g-2">
          <div className="col-md-8">
            <label htmlFor="admin-review-movie" className="form-label small im-muted">
              Filter by Movie
            </label>
            <select
              id="admin-review-movie"
              className="form-select form-select-sm"
              value={movieId}
              onChange={(e) => {
                setMovieId(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All movies</option>
              {movies.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-4">
            <label htmlFor="admin-review-rating" className="form-label small im-muted">
              Filter by Rating
            </label>
            <select
              id="admin-review-rating"
              className="form-select form-select-sm"
              value={rating}
              onChange={(e) => {
                setRating(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All ratings</option>
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={String(r)}>
                  {r} Star{r > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading && <Loader message="Loading reviews..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadReviews()} />}

      {!loading && !error && reviews.length === 0 && (
        <EmptyState title="No reviews found" description="No user reviews match the selected filters." />
      )}

      {!loading && !error && reviews.length > 0 && (
        <div className="im-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Movie</th>
                  <th>Author</th>
                  <th>Rating</th>
                  <th>Comment</th>
                  <th>Posted (IST)</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((review) => (
                  <tr key={review._id}>
                    <td className="small fw-semibold">{review.movieId?.title || 'Movie'}</td>
                    <td className="small">
                      <div>{review.userId?.name || 'User'}</div>
                      <div className="im-muted">{review.userId?.email}</div>
                    </td>
                    <td className="small">{review.rating} / 5</td>
                    <td className="small">{review.comment || 'No written comment'}</td>
                    <td className="small">{formatDateTimeIST(review.createdAt)}</td>
                    <td className="text-end">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => setDeleteTarget(review)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination page={pagination.page} totalPages={pagination.totalPages} onPageChange={setPage} />

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Remove Review"
        message={`Remove review by "${deleteTarget?.userId?.name || 'this user'}" for "${
          deleteTarget?.movieId?.title || 'this movie'
        }"?`}
        confirmLabel="Remove Review"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
