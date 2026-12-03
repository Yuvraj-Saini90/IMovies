import { useCallback, useEffect, useState } from 'react'
import { fetchAdminBookings } from '../../services/adminService.js'
import { extractErrorMessage } from '../../services/api.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import { formatCurrencyPaise, formatDateTimeIST } from '../../utils/formatters.js'
import Loader from '../../components/Loader.jsx'
import ErrorMessage from '../../components/ErrorMessage.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import Pagination from '../../components/Pagination.jsx'

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadBookings = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      try {
        const data = await fetchAdminBookings(
          {
            search: debouncedSearch || undefined,
            status: status || undefined,
            page,
            limit: 10,
          },
          signal
        )
        setBookings(data.bookings || [])
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 })
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load bookings.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [debouncedSearch, status, page]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadBookings(controller.signal)
    return () => controller.abort()
  }, [loadBookings])

  return (
    <div>
      <div className="mb-3">
        <h1 className="h3 mb-1">All Bookings</h1>
        <p className="im-muted small mb-0">
          Review customer reservations and ticket statuses ({pagination.total || 0} total).
        </p>
      </div>

      <div className="im-card p-3 mb-3">
        <div className="row g-2">
          <div className="col-md-8">
            <label htmlFor="admin-booking-search" className="form-label small im-muted">
              Search by booking reference, customer name, or email
            </label>
            <input
              id="admin-booking-search"
              type="search"
              className="form-control form-control-sm"
              placeholder="e.g. IMV-... or user email"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <div className="col-md-4">
            <label htmlFor="admin-booking-status" className="form-label small im-muted">
              Status
            </label>
            <select
              id="admin-booking-status"
              className="form-select form-select-sm"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All statuses</option>
              <option value="pending">pending</option>
              <option value="confirmed">confirmed</option>
              <option value="cancelled">cancelled</option>
              <option value="expired">expired</option>
            </select>
          </div>
        </div>
      </div>

      {loading && <Loader message="Loading bookings..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadBookings()} />}

      {!loading && !error && bookings.length === 0 && (
        <EmptyState title="No bookings found" description="No bookings match the selected filters." />
      )}

      {!loading && !error && bookings.length > 0 && (
        <div className="im-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Customer</th>
                  <th>Movie &amp; Show</th>
                  <th>Seats</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking._id}>
                    <td className="small fw-semibold">
                      <div>{booking.bookingReference}</div>
                      <div className="im-muted">{formatDateTimeIST(booking.createdAt)}</div>
                    </td>
                    <td className="small">
                      <div>{booking.userId?.name || 'User'}</div>
                      <div className="im-muted">{booking.userId?.email}</div>
                    </td>
                    <td className="small">
                      <div>{booking.showId?.movieId?.title || 'Movie'}</div>
                      <div className="im-muted">
                        {booking.showId?.theaterId?.name} • {formatDateTimeIST(booking.showId?.startTime)}
                      </div>
                    </td>
                    <td className="small">
                      {(booking.seatIds || []).map((s) => s.seatNumber).join(', ') || '—'}
                    </td>
                    <td className="small fw-semibold">{formatCurrencyPaise(booking.totalAmount)}</td>
                    <td className="small">
                      <span className="badge bg-secondary text-uppercase me-1">{booking.status}</span>
                      <span className="badge bg-dark border border-secondary text-uppercase">
                        {booking.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination page={pagination.page} totalPages={pagination.totalPages} onPageChange={setPage} />
    </div>
  )
}
