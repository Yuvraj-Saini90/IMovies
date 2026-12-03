import { useCallback, useEffect, useState } from 'react'
import posterFallback from '../../assets/poster-fallback.svg'
import {
  createMovie,
  deleteMovie,
  fetchMovies,
  updateMovie,
} from '../../services/movieService.js'
import { extractErrorMessage } from '../../services/api.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import { formatDateIST, formatDuration } from '../../utils/formatters.js'
import Loader from '../../components/Loader.jsx'
import ErrorMessage from '../../components/ErrorMessage.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import Pagination from '../../components/Pagination.jsx'
import ConfirmationDialog from '../../components/ConfirmationDialog.jsx'

const EMPTY_FORM = {
  title: '',
  description: '',
  genre: '',
  language: '',
  duration: '120',
  cast: '',
  director: '',
  certification: 'UA',
  releaseDate: '',
  posterUrl: '',
  trailerUrl: '',
}

function parseCommaList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function toDateInput(value) {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toISOString().slice(0, 10)
}

export default function AdminMoviesPage() {
  const [movies, setMovies] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadMovies = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      try {
        const data = await fetchMovies(
          { search: debouncedSearch || undefined, page, limit: 10 },
          signal
        )
        setMovies(data.movies || [])
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 })
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load movies.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [debouncedSearch, page]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadMovies(controller.signal)
    return () => controller.abort()
  }, [loadMovies])

  const openCreateForm = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormError('')
    setActionError('')
    setActionSuccess('')
    setFormOpen(true)
  }

  const openEditForm = (movie) => {
    setEditingId(movie._id)
    setForm({
      title: movie.title || '',
      description: movie.description || '',
      genre: (movie.genre || []).join(', '),
      language: (movie.language || []).join(', '),
      duration: String(movie.duration || 120),
      cast: (movie.cast || []).join(', '),
      director: movie.director || '',
      certification: movie.certification || 'UA',
      releaseDate: toDateInput(movie.releaseDate),
      posterUrl: movie.posterUrl || '',
      trailerUrl: movie.trailerUrl || '',
    })
    setFormError('')
    setActionError('')
    setActionSuccess('')
    setFormOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')
    setActionError('')
    setActionSuccess('')

    const genres = parseCommaList(form.genre)
    const languages = parseCommaList(form.language)
    const duration = Number(form.duration)

    if (!form.title.trim() || !form.description.trim() || !form.director.trim()) {
      setFormError('Title, description, and director are required.')
      return
    }
    if (genres.length === 0 || languages.length === 0) {
      setFormError('Please provide at least one genre and one language (comma-separated).')
      return
    }
    if (!Number.isInteger(duration) || duration < 1) {
      setFormError('Duration must be a whole number of minutes greater than 0.')
      return
    }
    if (!form.releaseDate || !form.posterUrl.trim()) {
      setFormError('Release date and poster URL are required.')
      return
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      genre: genres,
      language: languages,
      duration,
      cast: parseCommaList(form.cast),
      director: form.director.trim(),
      certification: form.certification.trim().toUpperCase(),
      releaseDate: new Date(`${form.releaseDate}T00:00:00.000Z`).toISOString(),
      posterUrl: form.posterUrl.trim(),
      trailerUrl: form.trailerUrl.trim() ? form.trailerUrl.trim() : null,
    }

    setSubmitting(true)
    try {
      if (editingId) {
        await updateMovie(editingId, payload)
        setActionSuccess(`Updated movie "${payload.title}".`)
      } else {
        await createMovie(payload)
        setActionSuccess(`Created movie "${payload.title}".`)
      }
      setFormOpen(false)
      await loadMovies()
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Unable to save movie.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setActionError('')
    setActionSuccess('')
    try {
      await deleteMovie(deleteTarget._id)
      setActionSuccess(`Deleted movie "${deleteTarget.title}".`)
      setDeleteTarget(null)
      await loadMovies()
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to delete movie.'))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Manage Movies</h1>
          <p className="im-muted small mb-0">
            Add, edit, or delete catalog movies ({pagination.total || 0} total).
          </p>
        </div>
        <button type="button" className="btn btn-sm im-btn-primary" onClick={openCreateForm}>
          + Add Movie
        </button>
      </div>

      {actionSuccess && (
        <div className="alert alert-success py-2 small" role="status">
          {actionSuccess}
        </div>
      )}
      <ErrorMessage message={actionError} />

      {formOpen && (
        <section className="im-card p-3 p-md-4 mb-4" aria-labelledby="movie-form-title">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <h2 id="movie-form-title" className="h5 mb-0">
              {editingId ? 'Edit Movie' : 'Add New Movie'}
            </h2>
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              onClick={() => setFormOpen(false)}
              disabled={submitting}
            >
              Close
            </button>
          </div>

          <ErrorMessage message={formError} />

          <form onSubmit={handleSubmit} noValidate>
            <div className="row g-3">
              <div className="col-md-6">
                <label htmlFor="movie-title" className="form-label">
                  Title
                </label>
                <input
                  id="movie-title"
                  type="text"
                  className="form-control"
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  required
                />
              </div>

              <div className="col-md-3">
                <label htmlFor="movie-duration" className="form-label">
                  Duration (minutes)
                </label>
                <input
                  id="movie-duration"
                  type="number"
                  min={1}
                  step={1}
                  className="form-control"
                  value={form.duration}
                  onChange={(e) => setForm((prev) => ({ ...prev, duration: e.target.value }))}
                  required
                />
              </div>

              <div className="col-md-3">
                <label htmlFor="movie-cert" className="form-label">
                  Certification
                </label>
                <input
                  id="movie-cert"
                  type="text"
                  maxLength={20}
                  className="form-control"
                  placeholder="U, UA, A, PG-13"
                  value={form.certification}
                  onChange={(e) => setForm((prev) => ({ ...prev, certification: e.target.value }))}
                  required
                />
              </div>

              <div className="col-12">
                <label htmlFor="movie-description" className="form-label">
                  Description
                </label>
                <textarea
                  id="movie-description"
                  rows={3}
                  maxLength={2000}
                  className="form-control"
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  required
                />
              </div>

              <div className="col-md-6">
                <label htmlFor="movie-genre" className="form-label">
                  Genres (comma-separated)
                </label>
                <input
                  id="movie-genre"
                  type="text"
                  className="form-control"
                  placeholder="Action, Sci-Fi, Drama"
                  value={form.genre}
                  onChange={(e) => setForm((prev) => ({ ...prev, genre: e.target.value }))}
                  required
                />
              </div>

              <div className="col-md-6">
                <label htmlFor="movie-language" className="form-label">
                  Languages (comma-separated)
                </label>
                <input
                  id="movie-language"
                  type="text"
                  className="form-control"
                  placeholder="English, Hindi"
                  value={form.language}
                  onChange={(e) => setForm((prev) => ({ ...prev, language: e.target.value }))}
                  required
                />
              </div>

              <div className="col-md-4">
                <label htmlFor="movie-director" className="form-label">
                  Director
                </label>
                <input
                  id="movie-director"
                  type="text"
                  className="form-control"
                  value={form.director}
                  onChange={(e) => setForm((prev) => ({ ...prev, director: e.target.value }))}
                  required
                />
              </div>

              <div className="col-md-5">
                <label htmlFor="movie-cast" className="form-label">
                  Cast (comma-separated)
                </label>
                <input
                  id="movie-cast"
                  type="text"
                  className="form-control"
                  placeholder="Actor One, Actor Two"
                  value={form.cast}
                  onChange={(e) => setForm((prev) => ({ ...prev, cast: e.target.value }))}
                />
              </div>

              <div className="col-md-3">
                <label htmlFor="movie-release" className="form-label">
                  Release Date
                </label>
                <input
                  id="movie-release"
                  type="date"
                  className="form-control"
                  value={form.releaseDate}
                  onChange={(e) => setForm((prev) => ({ ...prev, releaseDate: e.target.value }))}
                  required
                />
              </div>

              <div className="col-md-6">
                <label htmlFor="movie-poster" className="form-label">
                  Poster URL (http/https)
                </label>
                <input
                  id="movie-poster"
                  type="url"
                  className="form-control"
                  placeholder="https://example.com/posters/movie.jpg"
                  value={form.posterUrl}
                  onChange={(e) => setForm((prev) => ({ ...prev, posterUrl: e.target.value }))}
                  required
                />
              </div>

              <div className="col-md-6">
                <label htmlFor="movie-trailer" className="form-label">
                  Trailer URL (optional)
                </label>
                <input
                  id="movie-trailer"
                  type="url"
                  className="form-control"
                  placeholder="https://example.com/trailers/movie"
                  value={form.trailerUrl}
                  onChange={(e) => setForm((prev) => ({ ...prev, trailerUrl: e.target.value }))}
                />
              </div>

              {form.posterUrl.trim() && (
                <div className="col-12">
                  <p className="im-muted small mb-1">Poster Preview:</p>
                  <img
                    src={form.posterUrl}
                    alt="Movie poster preview"
                    className="rounded border border-secondary"
                    style={{ width: '90px', height: '130px', objectFit: 'cover' }}
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = posterFallback
                    }}
                  />
                </div>
              )}

              <div className="col-12 d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-outline-light"
                  onClick={() => setFormOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn im-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Movie'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      <div className="im-card p-3 mb-3">
        <label htmlFor="admin-movie-search" className="form-label small im-muted">
          Search movies
        </label>
        <input
          id="admin-movie-search"
          type="search"
          className="form-control"
          placeholder="Filter by title or description..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
      </div>

      {loading && <Loader message="Loading movies..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadMovies()} />}

      {!loading && !error && movies.length === 0 && (
        <EmptyState title="No movies found" description="Try another search query or add a movie." />
      )}

      {!loading && !error && movies.length > 0 && (
        <div className="im-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Movie</th>
                  <th>Genres &amp; Languages</th>
                  <th>Duration</th>
                  <th>Release Date</th>
                  <th>Rating</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {movies.map((movie) => (
                  <tr key={movie._id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <img
                          src={movie.posterUrl || posterFallback}
                          alt=""
                          style={{ width: '40px', height: '58px', objectFit: 'cover' }}
                          className="rounded flex-shrink-0"
                          onError={(e) => {
                            e.currentTarget.onerror = null
                            e.currentTarget.src = posterFallback
                          }}
                        />
                        <div>
                          <div className="fw-semibold">{movie.title}</div>
                          <div className="im-muted small">
                            {movie.certification} • Dir. {movie.director}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="small">
                      <div>{(movie.genre || []).join(', ')}</div>
                      <div className="im-muted">{(movie.language || []).join(', ')}</div>
                    </td>
                    <td className="small">{formatDuration(movie.duration)}</td>
                    <td className="small">{formatDateIST(movie.releaseDate)}</td>
                    <td className="small">
                      {movie.reviewCount > 0 ? `${movie.averageRating}/5 (${movie.reviewCount})` : 'No reviews'}
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-light"
                          onClick={() => openEditForm(movie)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => setDeleteTarget(movie)}
                        >
                          Delete
                        </button>
                      </div>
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
        title="Delete Movie"
        message={`Delete "${deleteTarget?.title || ''}"? Movies with scheduled shows cannot be deleted.`}
        confirmLabel="Delete Movie"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
