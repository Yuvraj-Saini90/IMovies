import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchMovies } from '../../services/movieService.js'
import {
  createShow,
  deleteShow,
  fetchShows,
  fetchTheaters,
  updateShow,
} from '../../services/theaterShowService.js'
import { extractErrorMessage } from '../../services/api.js'
import {
  formatCurrencyPaise,
  formatDateTimeIST,
  localInputToUtcIso,
  toLocalInputValue,
} from '../../utils/formatters.js'
import Loader from '../../components/Loader.jsx'
import ErrorMessage from '../../components/ErrorMessage.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import Pagination from '../../components/Pagination.jsx'
import ConfirmationDialog from '../../components/ConfirmationDialog.jsx'

function getCategoriesForScreen(theater, screenNumber) {
  const scr = (theater?.screens || []).find((s) => Number(s.screenNumber) === Number(screenNumber))
  if (!scr || !Array.isArray(scr.seatLayout)) return ['regular']
  const set = new Set()
  for (const seat of scr.seatLayout) {
    if (seat.category) set.add(String(seat.category).trim().toLowerCase())
  }
  return set.size > 0 ? Array.from(set) : ['regular']
}

export default function AdminShowsPage() {
  const [shows, setShows] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [movies, setMovies] = useState([])
  const [theaters, setTheaters] = useState([])

  const [statusFilter, setStatusFilter] = useState('scheduled')
  const [movieFilter, setMovieFilter] = useState('')
  const [theaterFilter, setTheaterFilter] = useState('')
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [movieId, setMovieId] = useState('')
  const [theaterId, setTheaterId] = useState('')
  const [screenNumber, setScreenNumber] = useState('')
  const [startTimeLocal, setStartTimeLocal] = useState('')
  const [endTimeLocal, setEndTimeLocal] = useState('')
  const [statusValue, setStatusValue] = useState('scheduled')
  const [priceInputsRupees, setPriceInputsRupees] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function loadOptions() {
      try {
        const [mRes, tRes] = await Promise.all([
          fetchMovies({ limit: 100 }, controller.signal),
          fetchTheaters({ limit: 100 }, controller.signal),
        ])
        setMovies(mRes.movies || [])
        setTheaters(tRes.theaters || [])
      } catch {
        // Primary shows load will handle visible network issues if unreachable
      }
    }
    loadOptions()
    return () => controller.abort()
  }, [])

  const loadShows = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      try {
        const data = await fetchShows(
          {
            status: statusFilter,
            movieId: movieFilter || undefined,
            theaterId: theaterFilter || undefined,
            page,
            limit: 10,
          },
          signal
        )
        setShows(data.shows || [])
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 })
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load shows.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [statusFilter, movieFilter, theaterFilter, page]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadShows(controller.signal)
    return () => controller.abort()
  }, [loadShows])

  const selectedTheater = useMemo(
    () => theaters.find((t) => t._id === theaterId) || null,
    [theaters, theaterId]
  )

  const requiredCategories = useMemo(() => {
    if (!selectedTheater || !screenNumber) return Object.keys(priceInputsRupees)
    return getCategoriesForScreen(selectedTheater, screenNumber)
  }, [selectedTheater, screenNumber, priceInputsRupees])

  const syncPriceMapForScreen = (theaterObj, scrNum, existingPaise = null) => {
    const cats = getCategoriesForScreen(theaterObj, scrNum)
    const next = {}
    for (const cat of cats) {
      if (existingPaise && Number.isInteger(existingPaise[cat])) {
        next[cat] = String(existingPaise[cat] / 100)
      } else {
        next[cat] = cat === 'premium' ? '250' : cat === 'recliner' ? '400' : '150'
      }
    }
    setPriceInputsRupees(next)
  }

  const openCreateForm = () => {
    const defaultMovie = movies[0]?._id || ''
    const defaultTheater = theaters[0] || null
    const defaultScreen = defaultTheater?.screens?.[0]?.screenNumber || ''

    setEditingId(null)
    setMovieId(defaultMovie)
    setTheaterId(defaultTheater?._id || '')
    setScreenNumber(defaultScreen ? String(defaultScreen) : '')
    setStartTimeLocal('')
    setEndTimeLocal('')
    setStatusValue('scheduled')
    if (defaultTheater && defaultScreen) {
      syncPriceMapForScreen(defaultTheater, defaultScreen)
    } else {
      setPriceInputsRupees({ regular: '150' })
    }
    setFormError('')
    setActionError('')
    setActionSuccess('')
    setFormOpen(true)
  }

  const openEditForm = (show) => {
    const thId = show.theaterId?._id || show.theaterId
    const thObj = theaters.find((t) => t._id === thId) || show.theaterId
    setEditingId(show._id)
    setMovieId(show.movieId?._id || show.movieId || '')
    setTheaterId(thId || '')
    setScreenNumber(String(show.screenNumber || ''))
    setStartTimeLocal(toLocalInputValue(show.startTime))
    setEndTimeLocal(toLocalInputValue(show.endTime))
    setStatusValue(show.status || 'scheduled')
    syncPriceMapForScreen(thObj, show.screenNumber, show.ticketPrices || {})
    setFormError('')
    setActionError('')
    setActionSuccess('')
    setFormOpen(true)
  }

  const handleStartTimeChange = (value) => {
    setStartTimeLocal(value)
    if (!editingId && value && movieId) {
      const selectedMovie = movies.find((m) => m._id === movieId)
      const start = new Date(value)
      if (selectedMovie?.duration && !Number.isNaN(start.getTime())) {
        const end = new Date(start.getTime() + (selectedMovie.duration + 15) * 60000)
        setEndTimeLocal(toLocalInputValue(end.toISOString()))
      }
    }
  }

  const handleTheaterChange = (nextTheaterId) => {
    setTheaterId(nextTheaterId)
    const thObj = theaters.find((t) => t._id === nextTheaterId) || null
    const firstScr = thObj?.screens?.[0]?.screenNumber || ''
    setScreenNumber(firstScr ? String(firstScr) : '')
    if (thObj && firstScr) {
      syncPriceMapForScreen(thObj, firstScr)
    }
  }

  const handleScreenChange = (nextScr) => {
    setScreenNumber(nextScr)
    if (selectedTheater && nextScr) {
      syncPriceMapForScreen(selectedTheater, nextScr)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')
    setActionError('')
    setActionSuccess('')

    const startIso = localInputToUtcIso(startTimeLocal)
    const endIso = localInputToUtcIso(endTimeLocal)
    if (!startIso || !endIso) {
      setFormError('Valid start and end times are required.')
      return
    }
    if (new Date(endIso) <= new Date(startIso)) {
      setFormError('End time must be after start time.')
      return
    }

    const ticketPrices = {}
    for (const cat of requiredCategories) {
      const rupeeVal = Number(priceInputsRupees[cat])
      if (!Number.isFinite(rupeeVal) || rupeeVal < 0) {
        setFormError(`Please enter a valid non-negative INR ticket price for "${cat}".`)
        return
      }
      ticketPrices[cat] = Math.round(rupeeVal * 100)
    }

    setSubmitting(true)
    try {
      if (editingId) {
        await updateShow(editingId, {
          startTime: startIso,
          endTime: endIso,
          ticketPrices,
          status: statusValue,
        })
        setActionSuccess('Updated show successfully.')
      } else {
        if (!movieId || !theaterId || !screenNumber) {
          setFormError('Movie, theater, and screen are required.')
          setSubmitting(false)
          return
        }
        const res = await createShow({
          movieId,
          theaterId,
          screenNumber: Number(screenNumber),
          startTime: startIso,
          endTime: endIso,
          ticketPrices,
        })
        setActionSuccess(
          `Scheduled show successfully (${res.seatsGenerated || 0} seats generated).`
        )
      }
      setFormOpen(false)
      await loadShows()
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Unable to save show.'))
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
      await deleteShow(deleteTarget._id)
      setActionSuccess('Deleted show and its seats successfully.')
      setDeleteTarget(null)
      await loadShows()
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to delete show.'))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Manage Shows</h1>
          <p className="im-muted small mb-0">
            Schedule showtimes, manage INR category pricing, and generate seats ({pagination.total || 0} found).
          </p>
        </div>
        <button type="button" className="btn btn-sm im-btn-primary" onClick={openCreateForm}>
          + Schedule Show
        </button>
      </div>

      {actionSuccess && (
        <div className="alert alert-success py-2 small" role="status">
          {actionSuccess}
        </div>
      )}
      <ErrorMessage message={actionError} />

      {formOpen && (
        <section className="im-card p-3 p-md-4 mb-4" aria-labelledby="show-form-title">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <h2 id="show-form-title" className="h5 mb-0">
              {editingId ? 'Edit Show' : 'Schedule New Show'}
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
              <div className="col-md-4">
                <label htmlFor="show-movie" className="form-label">
                  Movie
                </label>
                <select
                  id="show-movie"
                  className="form-select"
                  value={movieId}
                  onChange={(e) => setMovieId(e.target.value)}
                  disabled={Boolean(editingId)}
                  required
                >
                  <option value="">Select movie</option>
                  {movies.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.title} ({m.duration}m)
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-4">
                <label htmlFor="show-theater" className="form-label">
                  Theater
                </label>
                <select
                  id="show-theater"
                  className="form-select"
                  value={theaterId}
                  onChange={(e) => handleTheaterChange(e.target.value)}
                  disabled={Boolean(editingId)}
                  required
                >
                  <option value="">Select theater</option>
                  {theaters.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name} ({t.location?.city})
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-4">
                <label htmlFor="show-screen" className="form-label">
                  Screen
                </label>
                <select
                  id="show-screen"
                  className="form-select"
                  value={screenNumber}
                  onChange={(e) => handleScreenChange(e.target.value)}
                  disabled={Boolean(editingId) || !selectedTheater}
                  required
                >
                  <option value="">Select screen</option>
                  {(selectedTheater?.screens || []).map((scr) => (
                    <option key={scr.screenNumber} value={scr.screenNumber}>
                      Screen {scr.screenNumber} — {scr.name} ({scr.totalSeats} seats)
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-4">
                <label htmlFor="show-start" className="form-label">
                  Start Time (Local)
                </label>
                <input
                  id="show-start"
                  type="datetime-local"
                  className="form-control"
                  value={startTimeLocal}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  required
                />
              </div>

              <div className="col-md-4">
                <label htmlFor="show-end" className="form-label">
                  End Time (Local)
                </label>
                <input
                  id="show-end"
                  type="datetime-local"
                  className="form-control"
                  value={endTimeLocal}
                  onChange={(e) => setEndTimeLocal(e.target.value)}
                  required
                />
              </div>

              {editingId && (
                <div className="col-md-4">
                  <label htmlFor="show-status" className="form-label">
                    Status
                  </label>
                  <select
                    id="show-status"
                    className="form-select"
                    value={statusValue}
                    onChange={(e) => setStatusValue(e.target.value)}
                  >
                    <option value="scheduled">scheduled</option>
                    <option value="cancelled">cancelled</option>
                    <option value="completed">completed</option>
                  </select>
                </div>
              )}

              <div className="col-12">
                <p className="form-label mb-2">Ticket Prices by Screen Seat Category (in ₹ INR)</p>
                <div className="row g-2">
                  {requiredCategories.map((cat) => {
                    const paisePreview = Math.round((Number(priceInputsRupees[cat]) || 0) * 100)
                    return (
                      <div key={cat} className="col-sm-6 col-md-4">
                        <div className="p-2 rounded border border-secondary bg-dark">
                          <label htmlFor={`price-${cat}`} className="form-label small text-capitalize mb-1">
                            {cat} Seat Price (₹)
                          </label>
                          <input
                            id={`price-${cat}`}
                            type="number"
                            min={0}
                            step="1"
                            className="form-control form-control-sm mb-1"
                            value={priceInputsRupees[cat] ?? ''}
                            onChange={(e) =>
                              setPriceInputsRupees((prev) => ({ ...prev, [cat]: e.target.value }))
                            }
                            required
                          />
                          <span className="im-muted small">
                            Stored as {paisePreview} paise ({formatCurrencyPaise(paisePreview)})
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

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
                  {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Schedule Show'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      <div className="im-card p-3 mb-3">
        <div className="row g-2">
          <div className="col-md-4">
            <label htmlFor="filter-show-status" className="form-label small im-muted">
              Status
            </label>
            <select
              id="filter-show-status"
              className="form-select form-select-sm"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="scheduled">Scheduled</option>
              <option value="cancelled">Cancelled</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <div className="col-md-4">
            <label htmlFor="filter-show-movie" className="form-label small im-muted">
              Movie
            </label>
            <select
              id="filter-show-movie"
              className="form-select form-select-sm"
              value={movieFilter}
              onChange={(e) => {
                setMovieFilter(e.target.value)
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
            <label htmlFor="filter-show-theater" className="form-label small im-muted">
              Theater
            </label>
            <select
              id="filter-show-theater"
              className="form-select form-select-sm"
              value={theaterFilter}
              onChange={(e) => {
                setTheaterFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All theaters</option>
              {theaters.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading && <Loader message="Loading shows..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadShows()} />}

      {!loading && !error && shows.length === 0 && (
        <EmptyState title="No shows found" description="Try another status or schedule a new show." />
      )}

      {!loading && !error && shows.length > 0 && (
        <div className="im-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Movie</th>
                  <th>Theater &amp; Screen</th>
                  <th>Start &amp; End (IST)</th>
                  <th>Ticket Prices</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shows.map((show) => (
                  <tr key={show._id}>
                    <td className="fw-semibold">{show.movieId?.title || 'Movie'}</td>
                    <td className="small">
                      <div>{show.theaterId?.name || 'Theater'}</div>
                      <div className="im-muted">
                        {show.theaterId?.location?.city} • Screen {show.screenNumber}
                      </div>
                    </td>
                    <td className="small">
                      <div>{formatDateTimeIST(show.startTime)}</div>
                      <div className="im-muted">to {formatDateTimeIST(show.endTime)}</div>
                    </td>
                    <td className="small">
                      {Object.entries(show.ticketPrices || {}).map(([cat, paise]) => (
                        <div key={cat} className="text-capitalize">
                          {cat}: {formatCurrencyPaise(paise)}
                        </div>
                      ))}
                    </td>
                    <td>
                      <span className="badge bg-secondary text-uppercase">{show.status}</span>
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-light"
                          onClick={() => openEditForm(show)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => setDeleteTarget(show)}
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
        title="Delete Show"
        message="Delete this scheduled show and its seat inventory? Shows with locked seats or active bookings cannot be deleted."
        confirmLabel="Delete Show"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
