import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelBooking, fetchMyBookings } from '../services/bookingPaymentService.js'
import { extractErrorMessage } from '../services/api.js'
import {
  formatCurrencyPaise,
  formatDateIST,
  formatTimeIST,
} from '../utils/formatters.js'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ConfirmationDialog from '../components/ConfirmationDialog.jsx'

export default function BookingsPage() {
  const [bookings, setBookings] = useState([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelling, setCancelling] = useState(false)
  const [actionError, setActionError] = useState('')

  const loadBookings = useCallback(async (signal) => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchMyBookings(signal)
      setBookings(data.bookings || [])
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to load your bookings.')
      if (msg) setError(msg)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadBookings(controller.signal)
    return () => controller.abort()
  }, [loadBookings])

  const [nowTs] = useState(() => Date.now())

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'all') return bookings
    if (statusFilter === 'upcoming') {
      return bookings.filter(
        (b) =>
          (b.status === 'confirmed' || b.status === 'pending') &&
          b.showId?.startTime &&
          new Date(b.showId.startTime).getTime() > nowTs
      )
    }
    return bookings.filter((b) => b.status === statusFilter)
  }, [bookings, statusFilter, nowTs])

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setCancelling(true)
    setActionError('')
    try {
      await cancelBooking(cancelTarget._id)
      setCancelTarget(null)
      await loadBookings()
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to cancel booking.'))
      setCancelTarget(null)
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">My Bookings</h1>
          <p className="im-muted small mb-0">View upcoming reservations, past bookings, and payment status.</p>
        </div>

        <div className="d-flex flex-wrap gap-2">
          {[
            { key: 'all', label: 'All' },
            { key: 'upcoming', label: 'Upcoming' },
            { key: 'pending', label: 'Pending' },
            { key: 'confirmed', label: 'Confirmed' },
            { key: 'cancelled', label: 'Cancelled' },
            { key: 'expired', label: 'Expired' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`btn btn-sm ${statusFilter === tab.key ? 'im-btn-primary' : 'btn-outline-light'}`}
              onClick={() => setStatusFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <ErrorMessage message={actionError} />

      {loading && <Loader message="Loading your bookings..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadBookings()} />}

      {!loading && !error && filteredBookings.length === 0 && (
        <EmptyState
          title="No bookings found"
          description="You do not have any bookings matching this filter."
          action={
            <Link to="/movies" className="btn btn-sm im-btn-primary">
              Browse Movies
            </Link>
          }
        />
      )}

      {!loading && !error && filteredBookings.length > 0 && (
        <div className="d-flex flex-column gap-3">
          {filteredBookings.map((booking) => {
            const show = booking.showId
            const canCancel =
              booking.status === 'pending' ||
              (booking.status === 'confirmed' && show?.startTime && new Date(show.startTime).getTime() > nowTs)

            return (
              <article key={booking._id} className="im-card p-3 p-md-4">
                <div className="d-flex flex-column flex-md-row justify-content-between gap-3">
                  <div>
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                      <h2 className="h5 mb-0">{show?.movieId?.title || 'Movie'}</h2>
                      <span className="badge bg-secondary text-uppercase">{booking.status}</span>
                      <span className="badge bg-dark border border-secondary text-uppercase">
                        Payment: {booking.paymentStatus}
                      </span>
                    </div>
                    <p className="im-muted small mb-1">
                      Ref: {booking.bookingReference} • {show?.theaterId?.name} ({show?.theaterId?.location?.city}) • Screen {show?.screenNumber}
                    </p>
                    <p className="small mb-1">
                      Showtime: {formatDateIST(show?.startTime)} at {formatTimeIST(show?.startTime)} (IST)
                    </p>
                    <p className="small mb-0">
                      Seats: {(booking.seatIds || []).map((s) => s.seatNumber).join(', ')} • Total:{' '}
                      <strong>{formatCurrencyPaise(booking.totalAmount)}</strong>
                    </p>
                  </div>

                  <div className="d-flex flex-wrap align-items-start gap-2">
                    <Link to={`/bookings/${booking._id}`} className="btn btn-sm btn-outline-light">
                      Details
                    </Link>
                    {booking.status === 'pending' && (
                      <Link to={`/checkout/${booking._id}`} className="btn btn-sm im-btn-primary">
                        Checkout
                      </Link>
                    )}
                    {booking.status === 'confirmed' && booking.paymentStatus === 'paid' && (
                      <Link to={`/bookings/${booking._id}/confirmation`} className="btn btn-sm im-btn-primary">
                        Ticket
                      </Link>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => setCancelTarget(booking)}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(cancelTarget)}
        title="Cancel Booking"
        message={
          cancelTarget?.status === 'confirmed'
            ? `Cancel confirmed booking ${cancelTarget?.bookingReference}? Your seats will be released and any refund will remain refund_pending until gateway confirmation.`
            : `Cancel pending reservation ${cancelTarget?.bookingReference}?`
        }
        confirmLabel="Yes, Cancel"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  )
}
